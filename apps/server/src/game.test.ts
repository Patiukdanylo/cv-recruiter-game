import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startTestServer, waitFor } from './testkit';

let env: Awaited<ReturnType<typeof startTestServer>>;
beforeEach(async () => {
  env = await startTestServer();
});
afterEach(() => env.stop());

async function lobbyWith(names: string[]) {
  const host = await env.client();
  const room = await env.call(host, 'host:create');
  expect(room.ok).toBe(true);
  const players = [];
  for (const name of names) {
    const s = await env.client();
    const joined = await env.call(s, 'player:join', { code: room.code, name });
    expect(joined.ok).toBe(true);
    players.push({ s, ...joined });
  }
  return { host, room, players };
}

describe('game over sockets', () => {
  it('GET /health returns ok', async () => {
    const res = await fetch(`${env.url}/health`);
    expect(await res.json()).toMatchObject({ ok: true });
  });

  it('plays 3 rounds for 2 players with a break board between them', async () => {
    const { host, room, players } = await lobbyWith(['Mila', 'Daan']);
    expect(room.joinUrl).toBe(`http://class.test/?code=${room.code}`);
    const [mila, daan] = players;

    const started = waitFor<{ roundInfo: { round: number; title: string } }>(mila!.s, 'round:started');
    expect((await env.call(host, 'host:start', room)).ok).toBe(true);
    expect((await started).roundInfo).toMatchObject({ round: 0, title: 'First screening' });

    const hostEnded = waitFor<{ podium: { name: string }[]; mostMissed: unknown[]; accuracy: number }>(host, 'game:ended');
    const milaEnded = waitFor<{ results: { rank: number } }>(mila!.s, 'game:ended');

    for (let r = 0; r < 3; r++) {
      const hostBreak = waitFor<{ board: { round: number; leaders: { name: string }[]; hardest?: unknown } }>(
        host,
        'round:ended',
      );
      const milaBreak = waitFor<{ summary: { round: number; roundCorrect: number; rank: number } }>(
        mila!.s,
        'round:ended',
      );
      for (let i = r * 8; i < r * 8 + 8; i++) {
        for (const [p, right] of [
          [mila!, true],
          [daan!, i % 2 === 0],
        ] as const) {
          const next = await env.call(p.s, 'player:nextCard');
          expect(next.ok).toBe(true);
          expect(next.index).toBe(i);
          expect(next.round).toBe(r);
          expect(next.roundIndex).toBe(i - r * 8);
          expect(next.boss).toBe(i % 8 === 7);
          expect(next.card).not.toHaveProperty('answer');
          expect(next.card).not.toHaveProperty('order');
          expect(JSON.stringify(next.card)).not.toContain('"flag"');
          env.clock.t += 2000;
          const res = await env.call(p.s, 'player:answer', env.answerFor(next.card.id, right));
          expect(res.ok).toBe(true);
          expect(res.result.correct).toBe(right);
          expect(res.result.roundLast).toBe(i % 8 === 7);
        }
        // Mila waits for Daan at the end of the round.
        if (i % 8 === 7 && r < 2) {
          const wait = await env.call(mila!.s, 'player:nextCard');
          expect(wait).toMatchObject({ ok: true, waiting: true });
        }
      }
      if (r < 2) {
        const board = (await hostBreak).board;
        expect(board.round).toBe(r);
        expect(board.leaders.map((l) => l.name)).toEqual(['Mila', 'Daan']);
        expect(board.hardest).toBeDefined();
        expect((await milaBreak).summary).toMatchObject({ round: r, roundCorrect: 8, rank: 1 });
        expect((await env.call(mila!.s, 'player:nextCard')).waiting).toBe(true);
        expect((await env.call(host, 'host:nextRound', room)).status).toBe('round');
      }
    }

    const final = await hostEnded;
    expect((await env.call(mila!.s, 'player:nextCard')).done).toBe(true);
    const results = await env.call(mila!.s, 'player:results');
    expect(results.results).toMatchObject({ correctCount: 24, total: 24, rank: 1, playerCount: 2 });
    expect(results.results.missedConcepts).toEqual([]);

    expect(final.podium.map((p) => p.name)).toEqual(['Mila', 'Daan']);
    expect(final.mostMissed).toHaveLength(3);
    expect(final.accuracy).toBe(75);
    expect((await milaEnded).results.rank).toBe(1);
  });

  it('host:endRound skips unplayed cards and the next round starts at its first card', async () => {
    const { host, room, players } = await lobbyWith(['Mila']);
    await env.call(host, 'host:start', room);
    const p = players[0]!;
    const first = await env.call(p.s, 'player:nextCard');
    await env.call(p.s, 'player:answer', env.answerFor(first.card.id));
    await env.call(p.s, 'player:nextCard');
    const ended = waitFor<{ summary: { roundCorrect: number } }>(p.s, 'round:ended');
    expect((await env.call(host, 'host:endRound', room)).status).toBe('break');
    expect((await ended).summary.roundCorrect).toBe(1);
    expect((await env.call(host, 'host:nextRound', room)).roundInfo.round).toBe(1);
    const next = await env.call(p.s, 'player:nextCard');
    expect(next).toMatchObject({ index: 8, round: 1, roundIndex: 0 });
    const state = await env.call(p.s, 'player:resume', { code: room.code, token: p.token });
    expect(state.history).toEqual([true, ...Array(7).fill(false)]);
  });

  it('a late joiner starts at the current round', async () => {
    const { host, room, players } = await lobbyWith(['Mila']);
    await env.call(host, 'host:start', room);
    await env.call(host, 'host:endRound', room);
    await env.call(host, 'host:nextRound', room);
    const late = await env.client();
    expect((await env.call(late, 'player:join', { code: room.code, name: 'Sam' })).status).toBe('round');
    expect(await env.call(late, 'player:nextCard')).toMatchObject({ index: 8, round: 1 });
    expect(players).toHaveLength(1);
  });

  it('orders: right only when the whole order matches', async () => {
    const { host, room, players } = await lobbyWith(['Mila']);
    await env.call(host, 'host:start', room);
    const p = players[0]!;
    for (;;) {
      const next = await env.call(p.s, 'player:nextCard');
      if (next.card.kind !== 'order') {
        await env.call(p.s, 'player:answer', env.answerFor(next.card.id));
        continue;
      }
      expect((await env.call(p.s, 'player:answer', { cardId: next.card.id, choice: null, order: [0, 0, 1, 2] })).error).toBe(
        'Put every item in order first.',
      );
      const res = await env.call(p.s, 'player:answer', env.answerFor(next.card.id, false));
      expect(res.result).toMatchObject({ correct: false, timedOut: false });
      expect(res.result.correctOrder).toHaveLength(next.card.rows.length);
      break;
    }
  });

  it('counts a late answer as a time-out', async () => {
    const { host, room, players } = await lobbyWith(['Mila']);
    await env.call(host, 'host:start', room);
    const p = players[0]!;
    const next = await env.call(p.s, 'player:nextCard');
    env.clock.t += 20_000 + 301;
    const res = await env.call(p.s, 'player:answer', {
      cardId: next.card.id,
      choice: env.answerOf(next.card.id),
    });
    expect(res.result).toMatchObject({ timedOut: true, correct: false, points: 0 });
  });

  it('accepts an answer inside the 300 ms grace', async () => {
    const { host, room, players } = await lobbyWith(['Mila']);
    await env.call(host, 'host:start', room);
    const p = players[0]!;
    const next = await env.call(p.s, 'player:nextCard');
    env.clock.t += 20_200;
    const res = await env.call(p.s, 'player:answer', {
      cardId: next.card.id,
      choice: env.answerOf(next.card.id),
    });
    expect(res.result).toMatchObject({ timedOut: false, correct: true, points: 100 });
  });

  it('rejects a second answer to the same card', async () => {
    const { host, room, players } = await lobbyWith(['Mila']);
    await env.call(host, 'host:start', room);
    const p = players[0]!;
    const next = await env.call(p.s, 'player:nextCard');
    const payload = { cardId: next.card.id, choice: 0 };
    expect((await env.call(p.s, 'player:answer', payload)).ok).toBe(true);
    expect(await env.call(p.s, 'player:answer', payload)).toEqual({
      ok: false,
      error: 'This card is already answered.',
    });
  });

  it('keeps names unique per room, ignoring case', async () => {
    const { room } = await lobbyWith(['Mila']);
    const s = await env.client();
    expect(await env.call(s, 'player:join', { code: room.code, name: '  mila ' })).toEqual({
      ok: false,
      error: 'That name is taken in this room. Add your last initial.',
    });
    expect((await env.call(s, 'player:join', { code: room.code, name: 'Mila K' })).ok).toBe(true);
  });

  it('rejects unknown rooms and bad names in plain words', async () => {
    const { room } = await lobbyWith([]);
    const s = await env.client();
    expect((await env.call(s, 'player:join', { code: 'ZZZZ', name: 'Mila' })).error).toBe(
      'No room with this code. Check the projector.',
    );
    expect((await env.call(s, 'player:join', { code: room.code, name: 'x1' })).ok).toBe(false);
    expect((await env.call(s, 'player:join', { code: room.code, name: 'Fuckface' })).error).toBe(
      'Please pick a different name.',
    );
  });

  it('resumes mid-card with the right time left', async () => {
    const { host, room, players } = await lobbyWith(['Mila']);
    await env.call(host, 'host:start', room);
    const p = players[0]!;
    for (let i = 0; i < 2; i++) {
      const next = await env.call(p.s, 'player:nextCard');
      await env.call(p.s, 'player:answer', { cardId: next.card.id, choice: 0 });
    }
    const third = await env.call(p.s, 'player:nextCard');
    env.clock.t += 7_000;
    p.s.disconnect();

    const again = await env.client();
    const state = await env.call(again, 'player:resume', { code: room.code, token: p.token });
    expect(state.ok).toBe(true);
    expect(state.current.index).toBe(2);
    expect(state.current.card.id).toBe(third.card.id);
    expect(state.current.msLeft).toBe(13_000);
    expect(state.history).toHaveLength(2);
  });

  it('applies +5 s once and shows the feedback again after a refresh', async () => {
    const { host, room, players } = await lobbyWith(['Mila']);
    await env.call(host, 'host:start', room);
    const p = players[0]!;
    const next = await env.call(p.s, 'player:nextCard');
    expect(await env.call(p.s, 'player:powerUp', { type: 'plus5' })).toMatchObject({ ok: true, extraMs: 5000 });
    expect((await env.call(p.s, 'player:powerUp', { type: 'plus5' })).ok).toBe(false);
    env.clock.t += 24_000;
    const res = await env.call(p.s, 'player:answer', { cardId: next.card.id, choice: env.answerOf(next.card.id) });
    expect(res.result.timedOut).toBe(false);

    const state = await env.call(p.s, 'player:resume', { code: room.code, token: p.token });
    expect(state.lastResult.cardId).toBe(next.card.id);
    expect(state.lastCard.index).toBe(0);
  });

  it('gives unfinished players their results when the host ends early', async () => {
    const { host, room, players } = await lobbyWith(['Mila']);
    await env.call(host, 'host:start', room);
    const p = players[0]!;
    const next = await env.call(p.s, 'player:nextCard');
    await env.call(p.s, 'player:answer', { cardId: next.card.id, choice: env.answerOf(next.card.id) });
    const ended = waitFor<{ results: { rows: { answered: boolean }[]; correctCount: number } }>(p.s, 'game:ended');
    await env.call(host, 'host:end', room);
    const { results } = await ended;
    expect(results.correctCount).toBe(1);
    expect(results.rows.filter((r) => r.answered)).toHaveLength(1);
    expect(results.rows).toHaveLength(24);
  });

  it('answers "done" (not an error) to a next-card call after the game ended', async () => {
    const { host, room, players } = await lobbyWith(['Mila']);
    await env.call(host, 'host:start', room);
    await env.call(host, 'host:end', room);
    const next = await env.call(players[0]!.s, 'player:nextCard');
    expect(next).toEqual({ ok: true, done: true });
  });
});

describe('rate limit', () => {
  it('refuses more than 10 events per second from one socket', async () => {
    const strict = await import('./app').then(async ({ createApp }) => {
      const { loadContent } = await import('./content');
      return createApp({ content: loadContent() });
    });
    await new Promise<void>((r) => strict.httpServer.listen(0, r));
    const { io: connect } = await import('socket.io-client');
    const port = (strict.httpServer.address() as import('node:net').AddressInfo).port;
    const s = connect(`http://localhost:${port}`, { transports: ['websocket'] });
    const replies = await Promise.all(
      Array.from({ length: 12 }, () => s.timeout(2000).emitWithAck('player:join', { code: 'ZZZZ', name: 'A' })),
    );
    expect(replies.filter((r) => r.error === 'Slow down a little and try again.')).toHaveLength(2);
    s.disconnect();
    strict.close();
    strict.httpServer.close();
  });
});
