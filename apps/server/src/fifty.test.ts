import { describe, expect, it } from 'vitest';
import { answerCount, fiftyAllowed } from '@cv/shared';
import { loadContent } from './content';
import { Game } from './game';
import { RoomStore } from './rooms';

describe('50/50', () => {
  const content = loadContent();
  const eligible = content.cards.filter(fiftyAllowed);

  it('never removes the correct answer and leaves exactly 2', () => {
    expect(eligible.length).toBeGreaterThan(0);
    for (let seed = 0; seed < 200; seed++) {
      let s = seed + 1;
      const random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const game = new Game(content, random);
      for (const card of eligible) {
        const store = new RoomStore(() => 0);
        const room = store.create([card.id])!;
        room.status = 'round';
        const player = store.addPlayer(room, 'Mila');
        game.nextCard(room, player, 0);
        const { removed } = game.powerUp(room, player, 'fifty', 0);
        expect(removed).not.toContain(card.answer);
        expect(answerCount(card) - removed!.length).toBe(2);
      }
    }
  });

  it('is refused on verdict, tapWord, compare and order cards', () => {
    const game = new Game(content);
    const refused = content.cards.filter((c) => !fiftyAllowed(c));
    for (const kind of ['verdict', 'tapWord', 'compare', 'order']) expect(refused.map((c) => c.kind)).toContain(kind);
    for (const card of refused) {
      const store = new RoomStore(() => 0);
      const room = store.create([card.id])!;
      room.status = 'round';
      const player = store.addPlayer(room, 'Mila');
      game.nextCard(room, player, 0);
      expect(() => game.powerUp(room, player, 'fifty', 0)).toThrow(/50\/50/);
    }
  });
});
