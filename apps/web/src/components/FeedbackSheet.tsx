import { useEffect, useRef } from 'react';
import type { AnswerResult } from '@cv/shared';
import { PrimaryButton } from './PrimaryButton';

type Props = { result?: AnswerResult; open: boolean; onNext: () => void; busy: boolean };

/** Slides up after each answer: result, concept, points, streak, the rule, and Next. */
export function FeedbackSheet({ result, open, onNext, busy }: Props) {
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) nextRef.current?.focus({ preventScroll: true });
  }, [open]);

  const ok = result?.correct ?? false;
  const title = !result ? '' : result.timedOut ? "Time's up" : ok ? 'Good call' : 'Not this one';
  const color = ok ? 'var(--good)' : 'var(--bad)';
  return (
    <div
      className={`sheet ${open ? 'on' : ''}`}
      role="dialog"
      aria-modal="false"
      aria-labelledby="fb-title"
      aria-describedby="fb-why"
    >
      {result && (
        <>
          <div className="flex items-center gap-3">
            <div
              className="grid h-11 w-11 flex-none place-items-center rounded-[14px] text-[20px] font-extrabold text-white"
              style={{ background: color }}
              aria-hidden="true"
            >
              {ok ? '✓' : '✕'}
            </div>
            <div>
              <div id="fb-title" className="text-[20px] font-extrabold tracking-[-.01em]" style={{ color }}>
                {title}
              </div>
              <div className="text-[12px] font-semibold text-muted">{result.conceptName}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-[14px] bg-[rgba(15,22,38,.04)] px-3 py-2">
              <div className="label">Points</div>
              <div className="tabular text-[24px] font-extrabold text-accent">+{result.points}</div>
            </div>
            <div className="rounded-[14px] bg-[rgba(15,22,38,.04)] px-3 py-2">
              <div className="label">Streak</div>
              <div className="tabular text-[24px] font-extrabold">×{result.streak}</div>
            </div>
          </div>
          <p id="fb-why" className="m-0 text-[15px]">
            {result.takeaway}
          </p>
          <PrimaryButton ref={nextRef} onClick={onNext} disabled={busy} data-testid="next">
            {result.last ? 'See my results' : result.roundLast ? 'See the round score' : 'Next candidate'}
          </PrimaryButton>
        </>
      )}
    </div>
  );
}
