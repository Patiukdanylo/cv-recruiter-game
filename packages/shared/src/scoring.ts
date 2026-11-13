import { POINTS, TIME_PER_CARD_MS } from './config';

export type ScoreInput = {
  correct: boolean;
  /** Time left on the card when the answer arrived (can include +5 s). */
  msLeft: number;
  /** Streak before this answer. */
  streakBefore: number;
  boss: boolean;
  /** The card's time limit (cards differ by kind). */
  limitMs?: number;
  /** Dress-code multiplier from the player's outfit (0.85–1.10). */
  dress?: number;
};

export type ScoreOutput = { points: number; streak: number };

/** 10 points per streak step after the first, capped at 5 steps. `streak` includes this answer. */
export function streakBonus(streak: number): number {
  return POINTS.streakStep * Math.min(Math.max(streak - 1, 0), POINTS.streakCap);
}

/** Up to 50 points for speed. Time bought with +5 s never pushes it past the maximum. */
export function speedBonus(msLeft: number, limitMs: number = TIME_PER_CARD_MS): number {
  const ms = Math.min(Math.max(msLeft, 0), limitMs);
  return Math.round((POINTS.speed * ms) / limitMs);
}

/** Correct: (100 + speed + streak bonus) × boss ×2 × dress code. Wrong or time-out: 0 points, streak back to 0. */
export function scoreAnswer({ correct, msLeft, streakBefore, boss, limitMs, dress = 1 }: ScoreInput): ScoreOutput {
  if (!correct) return { points: 0, streak: 0 };
  const streak = streakBefore + 1;
  const points = POINTS.base + speedBonus(msLeft, limitMs) + streakBonus(streak);
  return { points: Math.round((boss ? points * POINTS.bossMultiplier : points) * dress), streak };
}
