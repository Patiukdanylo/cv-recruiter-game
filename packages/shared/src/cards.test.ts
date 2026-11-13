import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { deckOf, parseCardFile, roundOffsets, toPublicCard } from './cards';

const cardsPath = fileURLToPath(new URL('../../../docs/content/cards.json', import.meta.url));
const raw = () => JSON.parse(readFileSync(cardsPath, 'utf8'));

describe('cards.json', () => {
  it('passes the schema', () => {
    expect(() => parseCardFile(raw())).not.toThrow();
  });

  it('has 5 rounds: 3 classic, the AI screener, and the hire-or-reject finale', () => {
    const file = parseCardFile(raw());
    const byId = new Map(file.cards.map((c) => [c.id, c]));
    expect(file.rounds).toHaveLength(5);
    const offsets = roundOffsets(file);
    expect(offsets.at(-1)).toBe(deckOf(file).length);
    expect(file.rounds[3]!.cards.every((id) => byId.get(id)!.kind === 'ats')).toBe(true);
    expect(file.rounds[4]!.cards.every((id) => byId.get(id)!.kind === 'hire')).toBe(true);
    for (const r of file.rounds.slice(0, 3)) expect(byId.get(r.cards.at(-1)!)?.kind).toBe('verdict');
  });

  it('covers all 16 concepts and every card kind', () => {
    const file = parseCardFile(raw());
    const byId = new Map(file.cards.map((c) => [c.id, c]));
    const deck = deckOf(file).map((id) => byId.get(id)!);
    expect(new Set(deck.flatMap((c) => c.concepts)).size).toBe(16);
    expect(new Set(deck.map((c) => c.kind)).size).toBe(10);
  });

  it('never leaks answers, order, flags or fixes to players', () => {
    for (const card of parseCardFile(raw()).cards) {
      const json = JSON.stringify(toPublicCard(card));
      expect(json).not.toMatch(/"(answer|order|flag|fix|takeaway)":/);
    }
  });

  it('rejects an answer out of range', () => {
    const file = raw();
    file.cards[0].answer = 9;
    expect(() => parseCardFile(file)).toThrow(/out of range/);
  });

  it('rejects a round with an unknown card', () => {
    const file = raw();
    file.rounds[0].cards[0] = 'cv-does-not-exist';
    expect(() => parseCardFile(file)).toThrow(/unknown card/);
  });

  it('checks that a count card answer matches its flags', () => {
    const file = raw();
    const card = file.cards.find((c: { kind: string }) => c.kind === 'count');
    card.answer = 0;
    expect(() => parseCardFile(file)).toThrow(/flags/);
  });

  it('checks that an order card lists every row once', () => {
    const file = raw();
    const card = file.cards.find((c: { kind: string }) => c.kind === 'order');
    card.order = [0, 0, 1, 2];
    expect(() => parseCardFile(file)).toThrow(/every row index/);
  });
});
