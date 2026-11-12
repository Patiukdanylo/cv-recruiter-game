import { useEffect, useState } from 'react';
import { reducedMotion } from '../lib/motion';

type Props = { score: number; correct: number; total: number; bestStreak: number; rank: number; playerCount: number };

/** Dark hero card; the total counts up in 0.9 s (the one celebration on this screen). */
export function ResultsHero({ score, correct, total, bestStreak, rank, playerCount }: Props) {
  const [shown, setShown] = useState(reducedMotion() ? score : 0);
  useEffect(() => {
    if (reducedMotion()) return setShown(score);
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 900);
      setShown(Math.round(score * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [score]);

  return (
    <section className="flex flex-col gap-1.5 rounded-[22px] bg-text p-5 text-white" aria-label="Your result">
      <div className="text-[11px] font-bold uppercase tracking-[.08em] opacity-70">
        Shift complete · rank #{rank} of {playerCount}
      </div>
      <div className="tabular text-[64px] font-extrabold leading-none tracking-[-.03em]" aria-hidden="true">
        {shown}
      </div>
      <div className="sr-only" aria-live="polite">
        {score} points
      </div>
      <div className="flex flex-wrap gap-4 font-bold">
        <span>
          {correct} of {total} right
        </span>
        <span>Best streak ×{bestStreak}</span>
      </div>
    </section>
  );
}
