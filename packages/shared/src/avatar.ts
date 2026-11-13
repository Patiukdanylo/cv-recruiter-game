import { z } from 'zod';

/** Everything a player can pick for their character. Indices into the palettes below. */
export const SKINS = ['#F6D3B3', '#E8B48A', '#C98E5F', '#9A6440', '#6B4329'] as const;
export const HAIR_COLORS = ['#2B2118', '#5A3A22', '#B07A3C', '#E3C27A', '#C2442D', '#7A8AA0'] as const;
export const CLOTH_COLORS = ['#2D5BFF', '#1B1C1F', '#F2F1EE', '#3FA36B', '#C2442D', '#8B5CF6', '#E9A23B', '#6E8399'] as const;

export const HAIR_STYLES = ['bald', 'buzz', 'short', 'quiff', 'bob', 'bun', 'long', 'curly'] as const;
export const TOPS = ['tshirt', 'hoodie', 'polo', 'shirt', 'blazer'] as const;
export const BOTTOMS = ['shorts', 'joggers', 'jeans', 'chinos', 'trousers'] as const;
export const EXTRAS = ['none', 'glasses', 'tie', 'cap', 'headphones', 'sunglasses'] as const;
export const FACES = ['smile', 'grin', 'focused', 'surprised'] as const;

export type HairStyle = (typeof HAIR_STYLES)[number];
export type Top = (typeof TOPS)[number];
export type Bottom = (typeof BOTTOMS)[number];
export type Extra = (typeof EXTRAS)[number];
export type Face = (typeof FACES)[number];

export const avatarSchema = z.object({
  skin: z.number().int().min(0).max(SKINS.length - 1),
  hair: z.enum(HAIR_STYLES),
  hairColor: z.number().int().min(0).max(HAIR_COLORS.length - 1),
  top: z.enum(TOPS),
  topColor: z.number().int().min(0).max(CLOTH_COLORS.length - 1),
  bottom: z.enum(BOTTOMS),
  bottomColor: z.number().int().min(0).max(CLOTH_COLORS.length - 1),
  extra: z.enum(EXTRAS),
  face: z.enum(FACES),
});
export type Avatar = z.infer<typeof avatarSchema>;

/** What a student is "wearing" before they touch anything: the classic lecture-hall outfit. */
export const DEFAULT_AVATAR: Avatar = {
  skin: 1,
  hair: 'short',
  hairColor: 1,
  top: 'tshirt',
  topColor: 0,
  bottom: 'shorts',
  bottomColor: 7,
  extra: 'none',
  face: 'smile',
};

/** A random but valid character (bots, players who never open the wardrobe). */
export function randomAvatar(rnd: () => number = Math.random): Avatar {
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)]!;
  return {
    skin: Math.floor(rnd() * SKINS.length),
    hair: pick(HAIR_STYLES),
    hairColor: Math.floor(rnd() * HAIR_COLORS.length),
    top: pick(TOPS),
    topColor: Math.floor(rnd() * CLOTH_COLORS.length),
    bottom: pick(BOTTOMS),
    bottomColor: Math.floor(rnd() * CLOTH_COLORS.length),
    extra: pick(EXTRAS),
    face: pick(FACES),
  };
}

/** Interview dress code: each piece moves the score multiplier a little (first impressions count). */
const DRESS: Record<string, number> = {
  tshirt: -1,
  hoodie: -1,
  polo: 0,
  shirt: 1,
  blazer: 2,
  shorts: -2,
  joggers: -1,
  jeans: 0,
  chinos: 1,
  trousers: 1,
  none: 0,
  glasses: 0,
  tie: 1,
  cap: -1,
  headphones: -1,
  sunglasses: -1,
};

/** Sum of the outfit's dress points, clamped to -3..+2. */
export function dressPoints(a: Pick<Avatar, 'top' | 'bottom' | 'extra'>): number {
  const sum = (DRESS[a.top] ?? 0) + (DRESS[a.bottom] ?? 0) + (DRESS[a.extra] ?? 0);
  return Math.max(-3, Math.min(2, sum));
}

/** Points multiplier from the outfit: ×0.85 (beach day) … ×1.10 (sharp). */
export function dressMultiplier(a: Pick<Avatar, 'top' | 'bottom' | 'extra'>): number {
  return Math.round((1 + 0.05 * dressPoints(a)) * 100) / 100;
}

/** One-line verdict on the outfit, shown in the wardrobe. */
export function dressVerdict(a: Pick<Avatar, 'top' | 'bottom' | 'extra'>): string {
  const p = dressPoints(a);
  if (a.bottom === 'shorts' && a.top === 'tshirt') return 'Shorts and a t-shirt to an interview? Bold. HR noticed.';
  if (p <= -3) return 'Did you come straight from the gym?';
  if (p < 0) return 'A bit casual for a first impression.';
  if (p === 0) return 'Smart casual. Safe choice.';
  if (p === 1) return 'Sharp. The recruiter nods.';
  return 'Dressed for the job you want. Top marks.';
}

export const LABELS: Record<string, string> = {
  bald: 'Bald',
  buzz: 'Buzz',
  short: 'Short',
  quiff: 'Quiff',
  bob: 'Bob',
  bun: 'Bun',
  long: 'Long',
  curly: 'Curly',
  tshirt: 'T-shirt',
  hoodie: 'Hoodie',
  polo: 'Polo',
  shirt: 'Shirt',
  blazer: 'Blazer',
  shorts: 'Shorts',
  joggers: 'Joggers',
  jeans: 'Jeans',
  chinos: 'Chinos',
  trousers: 'Suit trousers',
  none: 'Nothing',
  glasses: 'Glasses',
  tie: 'Tie',
  cap: 'Cap',
  headphones: 'Headphones',
  sunglasses: 'Sunglasses',
  smile: 'Smile',
  grin: 'Grin',
  focused: 'Focused',
  surprised: 'Surprised',
};
