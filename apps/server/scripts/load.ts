/**
 * Load test: 1 host + N players dress up, sit down and play every round against a running server.
 * Usage: pnpm load [url] [players]  (runs apps/server/scripts/load.ts)   (defaults: http://localhost:3001, 40)
 */
import { randomAvatar } from '@cv/shared';
import { io, type Socket } from 'socket.io-client';

const URL = process.argv[2] ?? 'http://localhost:3001';
const N = Number(process.argv[3] ?? 40);
const NAMES = ['Mila', 'Jonas', 'Sara', 'Noah', 'Lina', 'Daan', 'Emma', 'Finn', 'Yara', 'Lars'];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const connect = () =>
  new Promise<Socket>((resolve, reject) => {
    const s = io(URL, { transports: ['websocket'], forceNew: true });
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
const call = (s: Socket, ev: string, payload: object = {}): Promise<Any> => s.timeout(5000).emitWithAck(ev, payload);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const latencies: number[] = [];
const timed = async (s: Socket, ev: string, payload: object = {}) => {
  const t0 = performance.now();
  const res = await call(s, ev, payload);
  latencies.push(performance.now() - t0);
  if (!res.ok) throw new Error(`${ev}: ${res.error}`);
  return res;
};

async function main() {
  const host = await connect();
  const room = await call(host, 'host:create');
  if (!room.ok) throw new Error(room.error);
  console.log(`room ${room.code}, ${N} players → ${URL}`);

  const players = await Promise.all(
    Array.from({ length: N }, async (_, i) => {
      const s = await connect();
      await timed(s, 'player:join', { code: room.code, name: `${NAMES[i % NAMES.length]} ${String.fromCharCode(65 + Math.floor(i / 10))}` });
      await timed(s, 'player:avatar', { avatar: randomAvatar(), sit: true });
      return s;
    }),
  );
  let tables = 0;
  host.on('room:table', () => (tables += 1));
  const ended = new Promise<Any>((r) => host.once('game:ended', r));
  // The host starts the next round 1 s after each break begins.
  host.on('round:ended', async () => {
    await sleep(1000);
    await timed(host, 'host:nextRound', { code: room.code, hostToken: room.hostToken });
  });
  await timed(host, 'host:start', { code: room.code, hostToken: room.hostToken });

  const t0 = performance.now();
  await Promise.all(
    players.map(async (s) => {
      let round = 0;
      let over = false;
      s.on('round:started', (e: Any) => (round = e.roundInfo.round));
      s.once('game:ended', () => (over = true));
      let played = -1;
      for (;;) {
        await sleep(300 + Math.random() * 1500); // reading time
        const next = await timed(s, 'player:nextCard');
        if (next.done) break;
        if (next.waiting) {
          played = next.summary.round;
          while (round <= played && !over) await sleep(100);
          continue;
        }
        const n = next.card.rows.length;
        const answer =
          next.card.kind === 'order'
            ? { choice: null, order: Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - 0.5) }
            : { choice: Math.random() < 0.5 ? 0 : 1 };
        await timed(s, 'player:answer', { cardId: next.card.id, ...answer });
      }
    }),
  );
  const final = await Promise.race([ended, sleep(5000).then(() => null)]);
  const sorted = [...latencies].sort((a, b) => a - b);
  const pct = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]!.toFixed(1);
  console.log(`game took ${((performance.now() - t0) / 1000).toFixed(1)} s, ${latencies.length} requests`);
  console.log(`room:table broadcasts to the host: ${tables} (throttled)`);
  console.log(`ack latency ms  p50 ${pct(50)}  p95 ${pct(95)}  max ${pct(100)}`);
  console.log(final ? `game ended ✓ podium: ${final.podium.map((p: Any) => `${p.name} ${p.score}`).join(', ')}` : '✗ game:ended not received');
  [host, ...players].forEach((s) => s.disconnect());
  process.exit(final ? 0 : 1);
}

main().catch((e) => {
  console.error('✗', e);
  process.exit(1);
});
