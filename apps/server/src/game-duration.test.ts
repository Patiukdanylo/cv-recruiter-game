import { describe, expect, it } from 'vitest';
import { bossIntroMs, MAX_GAME_MS, PLUS5_MS, timeFor } from '@cv/shared';
import { loadContent } from './content.js';

/** Time a player needs to read the feedback and tap Next, per card. */
const FEEDBACK_MS = 3_000;
/** Leaderboard between two rounds, before the host starts the next one. */
const BREAK_MS = 12_000;

describe('game duration', () => {
  it('worst case (every card runs to its limit) is at most 8 minutes', () => {
    const file = loadContent();
    const kind = new Map(file.cards.map((c) => [c.id, c.kind]));
    let total = PLUS5_MS;
    for (const round of file.rounds) {
      total += bossIntroMs(round.boss) + BREAK_MS;
      for (const id of round.cards) total += timeFor(kind.get(id)!) + FEEDBACK_MS;
    }
    expect(total).toBeLessThanOrEqual(MAX_GAME_MS);
  });
});
