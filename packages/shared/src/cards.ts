import { z } from 'zod';
import { DECK_SIZE } from './config';

export const cardKinds = ['choice', 'tapLine', 'tapWord', 'verdict'] as const;

const rowSchema = z.object({
  label: z.string().optional(),
  text: z.string().min(1),
  highlight: z.boolean().nullable().optional(),
});

export const cardSchema = z.object({
  id: z.string().regex(/^(cv|cl|app)-[a-z0-9-]+$/, 'kebab-case id starting with cv-, cl- or app-'),
  kind: z.enum(cardKinds),
  docType: z.enum(['cv', 'coverLetter', 'application']),
  section: z.string().min(1),
  candidate: z.object({ name: z.string().min(1), applyingFor: z.string().min(1) }),
  must: z.string().optional(),
  rows: z.array(rowSchema).min(1).max(4),
  prompt: z.string().min(1),
  options: z.array(z.string().min(1)).min(2).max(4).optional(),
  answer: z.number().int().min(0),
  wordRow: z.number().int().min(0).optional(),
  fix: z.string().optional(),
  concepts: z.array(z.number().int()).min(1).max(2),
  takeaway: z.string().min(1),
});

export type Card = z.infer<typeof cardSchema>;
/** What a player receives before answering: no answer, no takeaway. */
export type PublicCard = Omit<Card, 'answer' | 'takeaway' | 'fix'>;

/** Number of things a player can pick on this card. */
export function answerCount(card: Card): number {
  switch (card.kind) {
    case 'choice':
    case 'verdict':
      return card.options?.length ?? 0;
    case 'tapLine':
      return card.rows.length;
    case 'tapWord':
      return card.rows[card.wordRow ?? -1]?.text.split(' ').length ?? 0;
  }
}

export const cardFileSchema = z
  .object({
    version: z.literal(1),
    concepts: z.array(z.object({ id: z.number().int(), name: z.string().min(1) })).min(1),
    talk: z.string().min(1),
    defaultDeck: z.array(z.string()),
    cards: z.array(cardSchema).min(1),
  })
  .superRefine((file, ctx) => {
    const conceptIds = new Set(file.concepts.map((c) => c.id));
    const cardIds = new Set<string>();

    file.cards.forEach((card, i) => {
      const at = (msg: string) =>
        ctx.addIssue({ code: 'custom', path: ['cards', i], message: `${card.id}: ${msg}` });
      if (cardIds.has(card.id)) at('duplicate id');
      cardIds.add(card.id);

      if (card.kind === 'choice' && !card.options) at('choice cards need options');
      if (card.kind === 'verdict' && card.options?.join() !== 'Reject,Invite')
        at('verdict options must be exactly ["Reject", "Invite"]');
      if ((card.kind === 'tapLine' || card.kind === 'tapWord') && card.options)
        at('tap cards have no options');
      if (card.kind === 'tapWord' && (card.wordRow === undefined || !card.fix))
        at('tapWord cards need wordRow and fix');
      if (card.kind !== 'tapWord' && (card.wordRow !== undefined || card.fix !== undefined))
        at('only tapWord cards have wordRow and fix');
      if (card.answer >= answerCount(card)) at(`answer ${card.answer} is out of range`);
      card.concepts.forEach((c) => conceptIds.has(c) || at(`unknown concept ${c}`));
    });

    if (file.defaultDeck.length !== DECK_SIZE)
      ctx.addIssue({
        code: 'custom',
        path: ['defaultDeck'],
        message: `deck must have ${DECK_SIZE} cards`,
      });
    if (new Set(file.defaultDeck).size !== file.defaultDeck.length)
      ctx.addIssue({ code: 'custom', path: ['defaultDeck'], message: 'deck has duplicate ids' });
    file.defaultDeck.forEach((id) => {
      if (!cardIds.has(id))
        ctx.addIssue({ code: 'custom', path: ['defaultDeck'], message: `unknown card ${id}` });
    });
  });

export type CardFile = z.infer<typeof cardFileSchema>;

/** Validates parsed cards.json; throws a readable error listing every problem. */
export function parseCardFile(data: unknown): CardFile {
  const result = cardFileSchema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `- ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`cards.json is invalid:\n${issues}`);
  }
  return result.data;
}
