import { TIME_PER_CARD_MS } from '@cv/shared';

type Props = { msLeft: number };

const R = 27;
const C = 2 * Math.PI * R;

/** 64 px countdown ring. Turns red under 5 s and announces it once. */
export function TimerRing({ msLeft }: Props) {
  const secs = Math.max(0, Math.ceil(msLeft / 1000));
  const low = msLeft < 5000;
  const frac = Math.max(0, Math.min(1, msLeft / TIME_PER_CARD_MS));
  return (
    <div className="relative h-16 w-16" role="timer" aria-label={`${secs} seconds left`}>
      <svg viewBox="0 0 64 64" aria-hidden="true" className="h-full w-full -rotate-90">
        <circle cx="32" cy="32" r={R} fill="none" strokeWidth="6" stroke="rgba(15,22,38,.08)" />
        <circle
          cx="32"
          cy="32"
          r={R}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          stroke={low ? 'var(--bad)' : 'var(--accent)'}
          strokeDasharray={C}
          strokeDashoffset={C * (1 - frac)}
          style={{ transition: 'stroke .3s' }}
        />
      </svg>
      <div
        aria-hidden="true"
        className={`tabular absolute inset-0 grid place-items-center text-[20px] font-extrabold ${low ? 'text-bad' : ''}`}
      >
        {secs}
      </div>
      <span className="sr-only" aria-live="assertive">
        {low && secs === 5 ? '5 seconds' : ''}
      </span>
    </div>
  );
}
