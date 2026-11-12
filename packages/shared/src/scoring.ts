import { POINTS, TIME_PER_CARD_MS } from './config';

export type ScoreInput = {
  correct: boolean;
  /** Time left on the card when the answer arrived (can include +5 s). */
  msLeft: number;
  /** Streak before this answer. */
  streakBefore: number;
  boss: boolean;
};

export type ScoreOutput = { points: number; streak: number };

/** 10 points per streak step after the first, capped at 5 steps. `streak` includes this answer. */
export function streakBonus(streak: number): number {
  return POINTS.streakStep * Math.min(Math.max(streak - 1, 0), POINTS.streakCap);
}

/** Up to 50 points for speed. Time bought with +5 s never pushes it past the maximum. */
export function speedBonus(msLeft: number): number {
  const ms = Math.min(Math.max(msLeft, 0), TIME_PER_CARD_MS);
  return Math.round((POINTS.speed * ms) / TIME_PER_CARD_MS);
}

/** Correct: 100 + speed + streak bonus (boss ×2). Wrong or time-out: 0 points, streak back to 0. */
export function scoreAnswer({ correct, msLeft, streakBefore, boss }: ScoreInput): ScoreOutput {
  if (!correct) return { points: 0, streak: 0 };
  const streak = streakBefore + 1;
  const points = POINTS.base + speedBonus(msLeft) + streakBonus(streak);
  return { points: boss ? points * POINTS.bossMultiplier : points, streak };
}
