import type { RoundInfo } from '@cv/shared';

/** A big title card for a few seconds when a round starts (projector). */
export function RoundIntro({ info }: { info: RoundInfo }) {
  return (
    <div className="round-intro fixed inset-0 z-[4] grid place-items-center" role="status" aria-live="polite">
      <div className="glass-card flex flex-col items-center gap-2 px-14 py-10 text-center">
        <div className="label !text-[16px]">
          Round {info.round + 1} of {info.rounds}
        </div>
        <div className="text-[64px] font-extrabold leading-none tracking-[-.03em]">{info.title}</div>
        <div className="text-[22px] font-semibold text-muted">{info.subtitle}</div>
      </div>
    </div>
  );
}
