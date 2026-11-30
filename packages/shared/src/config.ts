// Every game number lives here (docs/01-product.md §7, docs/04-architecture.md).
/** Rounds come from cards.json (sizes may differ); the leaderboard shows between rounds. */
export const ROUNDS_MIN = 3;
export const ROUNDS_MAX = 6;
export const ROUND_CARDS_MIN = 3;
export const ROUND_CARDS_MAX = 10;
/** Reference limit for the speed bonus when no card limit is given (cards use TIME_BY_KIND). */
export const TIME_PER_CARD_MS = 20_000;
/** Short on purpose: a whole game must fit in 8 minutes (see game-duration.test.ts). */
export const TIME_BY_KIND = {
  choice: 12_000,
  tapLine: 12_000,
  tapWord: 12_000,
  compare: 12_000,
  verdict: 15_000,
  rewrite: 15_000,
  count: 18_000,
  order: 18_000,
  /** The AI screener needs a moment to watch the scan. */
  ats: 18_000,
  /** The finale: a whole CV to read. */
  hire: 20_000,
} as const;
/** The longest a whole game may take, with every card running to its limit. */
export const MAX_GAME_MS = 480_000;
/** Upper bound for how long the boss talks at the start of a round (clients skip it on resume). */
export const BOSS_INTRO_MS = 8_000;
/** How long one boss line stays up: time to read it at a relaxed pace. */
export const bossLineMs = (text: string) => Math.min(7_500, Math.max(3_000, 1_400 + text.length * 60));
/** The whole boss intro for a round: a short walk-in, then every line. */
export const bossIntroMs = (lines: readonly string[]) =>
  Math.min(BOSS_INTRO_MS, 1_200 + lines.reduce((sum, l) => sum + bossLineMs(l), 0));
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

/** Badge photos: small JPEG data URLs, kept in memory only and deleted when the game ends. */
export const PHOTO_MAX_CHARS = 90_000;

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
