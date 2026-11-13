import { z } from 'zod';
import { ROUND_CARDS_MAX, ROUND_CARDS_MIN, ROUNDS_MAX, ROUNDS_MIN, TIME_BY_KIND } from './config';

export const cardKinds = [
  'choice',
  'tapLine',
  'tapWord',
  'verdict',
  'compare',
  'rewrite',
  'order',
  'count',
  'ats',
  'hire',
] as const;
export type CardKind = (typeof cardKinds)[number];

const rowSchema = z.object({
  label: z.string().optional(),
  text: z.string().min(1),
  highlight: z.boolean().nullable().optional(),
  /** count cards only: this row is a red flag (never sent before answering). */
  flag: z.boolean().optional(),
});

/** ats cards: what the AI screener does with each row, shown as a live scan. */
const atsSchema = z.object({
  job: z.string().min(1),
  /** Keywords from the job ad. */
  keywords: z.array(z.string().min(1)).min(2).max(8),
  /** Keywords the screener found in the text it could read. */
  found: z.array(z.string()),
  /** Per row: read fine, lost (text in an image or a column it skips), garbled (icons, fancy layout). */
  read: z.array(z.enum(['ok', 'lost', 'garbled'])),
  /** The match score the screener gives, 0–100. */
  score: z.number().int().min(0).max(100),
});

/** hire cards: a whole fictional CV for the finale. */
const fullCvSchema = z.object({
  headline: z.string().min(1),
  contact: z.string().min(1),
  profile: z.string().min(1),
  experience: z
    .array(z.object({ title: z.string(), place: z.string(), when: z.string(), bullets: z.array(z.string()).max(4) }))
    .min(1)
    .max(3),
  education: z.array(z.string()).min(1).max(3),
  skills: z.string().min(1),
  extras: z.string().optional(),
});

export const cardSchema = z.object({
  id: z.string().regex(/^(cv|cl|app|ats|hire)-[a-z0-9-]+$/, 'kebab-case id starting with cv-, cl-, app-, ats- or hire-'),
  kind: z.enum(cardKinds),
  docType: z.enum(['cv', 'coverLetter', 'application']),
  section: z.string().min(1),
  candidate: z.object({ name: z.string().min(1), applyingFor: z.string().min(1) }),
  must: z.string().optional(),
  rows: z.array(rowSchema).max(6),
  ats: atsSchema.optional(),
  cv: fullCvSchema.optional(),
  prompt: z.string().min(1),
  options: z.array(z.string().min(1)).min(2).max(4).optional(),
  /** Option, row or word index. order cards: always 0 (the answer is `order`). */
  answer: z.number().int().min(0),
  /** order cards: the row indices in the right order. */
  order: z.array(z.number().int().min(0)).optional(),
  wordRow: z.number().int().min(0).optional(),
  fix: z.string().optional(),
  concepts: z.array(z.number().int()).min(1).max(2),
  takeaway: z.string().min(1),
});

export type Card = z.infer<typeof cardSchema>;
export type PublicRow = Omit<Card['rows'][number], 'flag'>;
/** What a player receives before answering: no answer, order, flags, takeaway or fix. */
export type PublicCard = Omit<Card, 'answer' | 'takeaway' | 'fix' | 'order' | 'rows'> & { rows: PublicRow[] };

export function toPublicCard(card: Card): PublicCard {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { answer, takeaway, fix, order, rows, ...rest } = card;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return { ...rest, rows: rows.map(({ flag, ...r }) => r) };
}

export const timeFor = (kind: CardKind): number => TIME_BY_KIND[kind];

/** Number of things a player can pick on this card (order cards: number of items). */
export function answerCount(card: Pick<Card, 'kind' | 'options' | 'rows' | 'wordRow'>): number {
  switch (card.kind) {
    case 'choice':
    case 'verdict':
    case 'compare':
    case 'rewrite':
    case 'count':
    case 'ats':
    case 'hire':
      return card.options?.length ?? 0;
    case 'tapLine':
    case 'order':
      return card.rows.length;
    case 'tapWord':
      return card.rows[card.wordRow ?? -1]?.text.split(' ').length ?? 0;
  }
}

/** 50/50 needs at least 3 options and a single right answer. */
export const fiftyAllowed = (card: Pick<Card, 'kind' | 'options' | 'rows' | 'wordRow'>): boolean =>
  (['choice', 'rewrite', 'count', 'tapLine', 'ats'] as CardKind[]).includes(card.kind) && answerCount(card) >= 3;

const roundSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().min(1),
  /** What the boss says when he walks in at the start of the round. */
  boss: z.array(z.string().min(1)).min(1).max(4),
  cards: z.array(z.string()),
});

export const cardFileSchema = z
  .object({
    version: z.literal(2),
    concepts: z.array(z.object({ id: z.number().int(), name: z.string().min(1) })).min(1),
    talk: z.string().min(1),
    rounds: z.array(roundSchema),
    cards: z.array(cardSchema).min(1),
  })
  .superRefine((file, ctx) => {
    const conceptIds = new Set(file.concepts.map((c) => c.id));
    const byId = new Map<string, Card>();

    file.cards.forEach((card, i) => {
      const at = (msg: string) => ctx.addIssue({ code: 'custom', path: ['cards', i], message: `${card.id}: ${msg}` });
      if (byId.has(card.id)) at('duplicate id');
      byId.set(card.id, card);
      const opts = card.options;
      const hasOptions = ['choice', 'verdict', 'compare', 'rewrite', 'count', 'ats', 'hire'].includes(card.kind);
      if (card.kind !== 'hire' && card.rows.length < 1) at('needs at least one row');
      if (card.kind === 'hire') {
        if (!card.cv) at('hire cards need a full cv');
        if (opts?.join() !== 'Reject,Hire') at('hire options must be exactly ["Reject", "Hire"]');
      } else if (card.cv) at('only hire cards have a full cv');
      if (card.kind === 'ats') {
        if (!card.ats) at('ats cards need the ats scan');
        else if (card.ats.read.length !== card.rows.length) at('ats.read needs one entry per row');
        else if (card.ats.found.some((k) => !card.ats!.keywords.includes(k))) at('ats.found must be keywords');
      } else if (card.ats) at('only ats cards have an ats scan');

      if (hasOptions && !opts) at(`${card.kind} cards need options`);
      if (!hasOptions && opts) at(`${card.kind} cards have no options`);
      if (card.kind === 'verdict' && opts?.join() !== 'Reject,Invite')
        at('verdict options must be exactly ["Reject", "Invite"]');
      if (card.kind === 'compare' && opts?.length !== 2) at('compare cards have exactly 2 options');
      if (card.kind === 'rewrite' && (opts?.length ?? 0) < 3) at('rewrite cards need 3–4 options');
      if (card.kind === 'tapWord' && (card.wordRow === undefined || !card.fix)) at('tapWord cards need wordRow and fix');
      if (card.kind !== 'tapWord' && (card.wordRow !== undefined || card.fix !== undefined))
        at('only tapWord cards have wordRow and fix');
      if (card.kind === 'order') {
        const o = card.order ?? [];
        const isPerm = o.length === card.rows.length && [...o].sort((a, b) => a - b).every((v, k) => v === k);
        if (!isPerm) at('order must list every row index exactly once');
        if (card.rows.length < 3) at('order cards need 3–5 rows');
        if (card.answer !== 0) at('order cards use answer 0');
        if (o.every((v, k) => v === k)) at('rows are already in the right order');
      } else if (card.order) at('only order cards have order');
      const flags = card.rows.filter((r) => r.flag).length;
      if (card.kind === 'count') {
        if (!opts?.every((o) => /^\d+$/.test(o))) at('count options must be numbers');
        if (opts && Number(opts[card.answer]) !== flags) at(`answer says ${opts[card.answer]} flags, rows have ${flags}`);
      } else if (flags) at('only count cards have flagged rows');
      if (card.kind !== 'order' && card.answer >= answerCount(card)) at(`answer ${card.answer} is out of range`);
      card.concepts.forEach((c) => conceptIds.has(c) || at(`unknown concept ${c}`));
    });

    const issue = (message: string) => ctx.addIssue({ code: 'custom', path: ['rounds'], message });
    if (file.rounds.length < ROUNDS_MIN || file.rounds.length > ROUNDS_MAX)
      issue(`there must be ${ROUNDS_MIN}–${ROUNDS_MAX} rounds`);
    const seen = new Set<string>();
    file.rounds.forEach((round, r) => {
      if (round.cards.length < ROUND_CARDS_MIN || round.cards.length > ROUND_CARDS_MAX)
        issue(`round ${r + 1} must have ${ROUND_CARDS_MIN}–${ROUND_CARDS_MAX} cards`);
      round.cards.forEach((id) => {
        if (!byId.has(id)) issue(`unknown card ${id}`);
        if (seen.has(id)) issue(`card ${id} is used twice`);
        seen.add(id);
      });
      const last = byId.get(round.cards.at(-1) ?? '');
      if (last && !['verdict', 'hire', 'ats'].includes(last.kind))
        issue(`round ${r + 1} must end with a verdict, hire or ats card`);
    });
  });

export type CardFile = z.infer<typeof cardFileSchema>;

/** The full deck: all rounds' cards in play order. */
export const deckOf = (file: Pick<CardFile, 'rounds'>): string[] => file.rounds.flatMap((r) => r.cards);

/** Deck index where each round starts, plus the deck length at the end: [0, 8, 16, …, total]. */
export const roundOffsets = (file: Pick<CardFile, 'rounds'>): number[] =>
  file.rounds.reduce<number[]>((acc, r) => [...acc, acc.at(-1)! + r.cards.length], [0]);

/** Validates parsed cards.json; throws a readable error listing every problem. */
export function parseCardFile(data: unknown): CardFile {
  const result = cardFileSchema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `- ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`cards.json is invalid:\n${issues}`);
  }
  return result.data;
}
