import { useEffect, useState } from 'react';
import type { Ranking, RoundInfo } from '@cv/shared';

type Props = {
  ranking?: Ranking;
  roundInfo?: RoundInfo;
  roundStartedAtLocal?: number;
  onEndRound: () => void;
  onEnd: () => void;
  busy: boolean;
  /** Show the top 5 here too when the 3D wall screen is off. */
  showTop5: boolean;
};

const mmss = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** H2: round title, finished count with a bar, round time, End round / End game. */
export function HostLive({ ranking, roundInfo, roundStartedAtLocal, onEndRound, onEnd, busy, showTop5 }: Props) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const done = ranking?.finished ?? 0;
  const count = ranking?.playerCount ?? 0;
  const last = roundInfo ? roundInfo.round === roundInfo.rounds - 1 : false;
  return (
    <aside data-side-panel className="fixed right-5 top-5 z-[2] flex w-[380px] flex-col gap-3" aria-label="Round in progress">
      <div className="glass-card flex flex-col gap-3 p-5">
        {roundInfo && (
          <div>
            <div className="label">
              Round {roundInfo.round + 1} of {roundInfo.rounds}
            </div>
            <div className="text-[24px] font-extrabold leading-tight tracking-[-.02em]">{roundInfo.title}</div>
          </div>
        )}
        <div className="tabular text-[28px] font-extrabold leading-none" aria-live="polite" data-testid="finished">
          {done} of {count} done
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-500"
            style={{ width: `${count ? (100 * done) / count : 0}%` }}
          />
        </div>
        <div className="tabular text-[15px] font-semibold text-muted">
          Round time {roundStartedAtLocal ? mmss(now - roundStartedAtLocal) : '0:00'}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className="ghost !min-h-[48px] !text-[15px]"
            onClick={onEndRound}
            disabled={busy}
            data-testid="end-round"
          >
            {last ? 'Finish game' : 'End round'}
          </button>
          <button type="button" className="ghost !min-h-[48px] !text-[15px] !text-muted" onClick={onEnd} disabled={busy}>
            End game
          </button>
        </div>
      </div>
      {showTop5 && ranking && (
        <ol className="glass-card m-0 flex list-none flex-col gap-2 p-5" aria-label="Live ranking">
          <li className="label">Live ranking</li>
          {ranking.top5.map((r, i) => (
            <li key={r.name} className="tabular grid grid-cols-[28px_1fr_auto] gap-2 text-[18px] font-bold">
              <span>{i + 1}</span>
              <span>{r.name}</span>
              <span>{r.score}</span>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
