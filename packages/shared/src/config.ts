// Every game number lives here (docs/01-product.md §7, docs/04-architecture.md).
export const DECK_SIZE = 12;
export const TIME_PER_CARD_MS = 20_000;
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
} as const;

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 4;
