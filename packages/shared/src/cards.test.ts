import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseCardFile } from './cards';
import { DECK_SIZE } from './config';

const cardsPath = fileURLToPath(new URL('../../../docs/content/cards.json', import.meta.url));
const raw = () => JSON.parse(readFileSync(cardsPath, 'utf8'));

describe('cards.json', () => {
  it('passes the schema', () => {
    expect(() => parseCardFile(raw())).not.toThrow();
  });

  it('has a full default deck of existing cards ending with a verdict card', () => {
    const file = parseCardFile(raw());
    const byId = new Map(file.cards.map((c) => [c.id, c]));
    expect(file.defaultDeck).toHaveLength(DECK_SIZE);
    expect(file.defaultDeck.every((id) => byId.has(id))).toBe(true);
    expect(byId.get(file.defaultDeck.at(-1)!)?.kind).toBe('verdict');
  });

  it('rejects an answer out of range', () => {
    const file = raw();
    file.cards[0].answer = 9;
    expect(() => parseCardFile(file)).toThrow(/out of range/);
  });

  it('rejects a deck with an unknown card', () => {
    const file = raw();
    file.defaultDeck[0] = 'cv-does-not-exist';
    expect(() => parseCardFile(file)).toThrow(/unknown card/);
  });
});
