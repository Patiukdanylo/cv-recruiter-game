import { useEffect, useState } from 'react';
import type { Ranking } from '@cv/shared';

type Props = {
  ranking?: Ranking;
  startedAtLocal?: number;
  onEnd: () => void;
  busy: boolean;
  /** Show the top 5 here too when the 3D wall screen is off. */
  showTop5: boolean;
};

const mmss = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** H2: finished count, elapsed time, End game. */
export function HostLive({ ranking, startedAtLocal, onEnd, busy, showTop5 }: Props) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <aside className="fixed right-5 top-5 z-[2] flex w-[360px] flex-col gap-3" aria-label="Game in progress">
      <div className="glass-card flex flex-col gap-3 p-5">
        <div className="tabular text-[28px] font-extrabold leading-none" aria-live="polite" data-testid="finished">
          {ranking?.finished ?? 0} of {ranking?.playerCount ?? 0} finished
        </div>
        <div className="tabular text-[15px] font-semibold text-muted">
          Elapsed {startedAtLocal ? mmss(now - startedAtLocal) : '0:00'}
        </div>
        <button type="button" className="ghost !min-h-[48px] !text-[15px]" onClick={onEnd} disabled={busy}>
          End game
        </button>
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
