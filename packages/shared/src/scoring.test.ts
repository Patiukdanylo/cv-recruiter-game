import { describe, expect, it } from 'vitest';
import { scoreAnswer, speedBonus, streakBonus } from './scoring';

const base = { correct: true, msLeft: 0, streakBefore: 0, boss: false };

describe('scoreAnswer', () => {
  it('matches the worked example: 14.8 s left, streak 3 → 157', () => {
    expect(scoreAnswer({ ...base, msLeft: 14_800, streakBefore: 2 })).toEqual({ points: 157, streak: 3 });
  });

  it('wrong answer scores 0 and resets the streak', () => {
    expect(scoreAnswer({ ...base, correct: false, msLeft: 19_000, streakBefore: 4 })).toEqual({
      points: 0,
      streak: 0,
    });
  });

  it('time-out (0 ms left, not correct) scores 0', () => {
    expect(scoreAnswer({ ...base, correct: false })).toEqual({ points: 0, streak: 0 });
  });

  it('gives the full speed bonus at 20 s and none at 0 s', () => {
    expect(scoreAnswer({ ...base, msLeft: 20_000 }).points).toBe(150);
    expect(scoreAnswer({ ...base, msLeft: 0 }).points).toBe(100);
  });

  it('caps the streak bonus at 50', () => {
    expect(streakBonus(1)).toBe(0);
    expect(streakBonus(6)).toBe(50);
    expect(streakBonus(12)).toBe(50);
    expect(scoreAnswer({ ...base, streakBefore: 11 }).points).toBe(150);
  });

  it('doubles the boss card', () => {
    expect(scoreAnswer({ ...base, msLeft: 14_800, streakBefore: 2, boss: true }).points).toBe(314);
  });

  it('never gives more than 50 speed points, even with +5 s', () => {
    expect(speedBonus(25_000)).toBe(50);
    expect(speedBonus(-200)).toBe(0);
  });
});

describe('speed bonus with longer cards', () => {
  it('scales to the card time limit', () => {
    expect(speedBonus(15_000, 30_000)).toBe(25);
    expect(speedBonus(30_000, 30_000)).toBe(50);
  });

  it('applies the dress-code multiplier to correct answers only', () => {
    const base = scoreAnswer({ correct: true, msLeft: 0, streakBefore: 0, boss: false });
    expect(scoreAnswer({ correct: true, msLeft: 0, streakBefore: 0, boss: false, dress: 0.85 }).points).toBe(
      Math.round(base.points * 0.85),
    );
    expect(scoreAnswer({ correct: false, msLeft: 0, streakBefore: 0, boss: false, dress: 1.1 }).points).toBe(0);
  });
});
