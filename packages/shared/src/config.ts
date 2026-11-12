// Every game number lives here (docs/01-product.md §7, docs/04-architecture.md).
/** 3 rounds of 8 cards; the leaderboard shows between rounds. */
export const ROUNDS = 3;
export const CARDS_PER_ROUND = 8;
export const DECK_SIZE = ROUNDS * CARDS_PER_ROUND;
/** Default time per card; some kinds need longer to read (see TIME_BY_KIND). */
export const TIME_PER_CARD_MS = 20_000;
export const TIME_BY_KIND = {
  choice: 20_000,
  tapLine: 20_000,
  tapWord: 20_000,
  compare: 20_000,
  verdict: 25_000,
  rewrite: 25_000,
  count: 30_000,
  order: 30_000,
} as const;
/** Network grace before a late answer counts as a time-out. */
export const GRACE_MS = 300;
/** The server closes an unanswered card this long after its deadline. */
export const AUTO_CLOSE_MS = 1_500;
export const PLUS5_MS = 5_000;
/** Seconds of the "Talk it out" pair challenge. */
export const TALK_SECONDS = 30;

export const POINTS = {
  base: 100,
  speed: 50,
  streakStep: 10,
  streakCap: 5,
  bossMultiplier: 2,
} as const;

export const POWER_UPS = { plus5: 1, fifty: 1 } as const;

export const LIMITS = {
  playersPerRoom: 60,
  rooms: 200,
  nameMax: 14,
  eventsPerSecond: 10,
  roomMaxAgeMs: 2 * 60 * 60 * 1000,
  roomIdleMs: 30 * 60 * 1000,
  rankingIntervalMs: 1_000,
  hostNamesVisible: 40,
  /** Player-count broadcasts during a join burst are batched this long. */
  playersIntervalMs: 250,
} as const;

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 4;
