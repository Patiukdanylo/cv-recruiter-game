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

  it('plays a full game for 2 players', async () => {
    const { host, room, players } = await lobbyWith(['Mila', 'Daan']);
    expect(room.joinUrl).toBe(`http://class.test/?code=${room.code}`);
    const [mila, daan] = players;

    const started = waitFor(mila!.s, 'game:started');
    expect((await env.call(host, 'host:start', room)).ok).toBe(true);
    expect(await started).toEqual({ total: 12 });

    const hostEnded = waitFor<{ podium: { name: string }[]; mostMissed: unknown[] }>(host, 'game:ended');
    const milaEnded = waitFor<{ results: { rank: number } }>(mila!.s, 'game:ended');

    for (let i = 0; i < 12; i++) {
      for (const [p, right] of [
        [mila!, true],
        [daan!, i % 2 === 0],
      ] as const) {
        const next = await env.call(p.s, 'player:nextCard');
        expect(next.ok).toBe(true);
        expect(next.index).toBe(i);
        expect(next.card).not.toHaveProperty('answer');
        expect(next.card).not.toHaveProperty('takeaway');
        const correctChoice = env.answerOf(next.card.id);
        const choice = right ? correctChoice : correctChoice === 0 ? 1 : 0;
        env.clock.t += 2000;
        const res = await env.call(p.s, 'player:answer', { cardId: next.card.id, choice });
        expect(res.ok).toBe(true);
        expect(res.result.correct).toBe(right);
        expect(res.result.correctChoice).toBe(correctChoice);
      }
    }

    expect((await env.call(mila!.s, 'player:nextCard')).done).toBe(true);
    const results = await env.call(mila!.s, 'player:results');
    expect(results.results).toMatchObject({ correctCount: 12, total: 12, rank: 1, playerCount: 2 });
    expect(results.results.missedConcepts).toEqual([]);

    const final = await hostEnded;
    expect(final.podium.map((p) => p.name)).toEqual(['Mila', 'Daan']);
    expect(final.mostMissed).toHaveLength(3);
    expect((await milaEnded).results.rank).toBe(1);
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
    expect(results.rows).toHaveLength(12);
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
