import { useEffect, useMemo, useState } from 'react';
import type { HostRoundBoard } from '@cv/shared';
import { reducedMotion } from '../lib/motion';
import { sfx } from '../lib/sound';
import { AvatarPortrait } from './AvatarPortrait';
import { Delta } from './Leaderboard';

const ROW_H = 58;
const START_MS = 700;
const RUN_MS = 1600;
const MEDAL = ['#E8B84A', '#B8C0CC', '#C98A5A'];

type Leader = HostRoundBoard['leaders'][number];

/** Who passed whom this round, for the ticker under the board. */
function overtakes(leaders: Leader[]): string[] {
  const out: string[] = [];
  for (const a of leaders)
    for (const b of leaders)
      if (a.prevRank > b.prevRank && a.rank < b.rank) out.push(`${a.name} overtakes ${b.name}`);
  return out.slice(0, 6);
}

/**
 * Between rounds on the projector: rows start in last round's order with last round's scores, then race to
 * the new order while the scores count up.
 */
export function LeaderboardRace({ board }: { board: HostRoundBoard }) {
  const still = reducedMotion();
  const [t, setT] = useState(still ? 1 : 0);
  const leaders = board.leaders;
  const n = leaders.length;
  // Players new to the list start from the bottom.
  const prevSlot = useMemo(() => {
    const order = [...leaders].sort((a, b) => a.prevRank - b.prevRank || b.prevScore - a.prevScore);
    return new Map(order.map((l, i) => [l.name, i]));
  }, [leaders]);
  const passes = useMemo(() => overtakes(leaders), [leaders]);

  useEffect(() => {
    if (still) return;
    setT(0);
    let raf = 0;
    let start = 0;
    const wait = setTimeout(() => {
      sfx.whoosh();
      if (passes.length) setTimeout(() => sfx.overtake(), RUN_MS * 0.45);
      const step = (now: number) => {
        if (!start) start = now;
        const k = Math.min(1, (now - start) / RUN_MS);
        setT(k);
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, START_MS);
    return () => {
      clearTimeout(wait);
      cancelAnimationFrame(raf);
    };
  }, [board, still, passes.length]);

  const ease = (k: number) => 1 - Math.pow(1 - k, 3);
  const e = ease(t);
  return (
    <div className="flex flex-col gap-3">
      <ol
        className="relative m-0 list-none p-0"
        style={{ height: n * ROW_H }}
        aria-label="Leaderboard"
      >
        {leaders.map((r, i) => {
          const from = prevSlot.get(r.name) ?? i;
          const y = (from + (i - from) * e) * ROW_H;
          const score = Math.round(r.prevScore + (r.score - r.prevScore) * e);
          const medal = t >= 1 && i < 3 ? MEDAL[i] : undefined;
          return (
            <li
              key={r.name}
              className="race-row tabular absolute inset-x-0 grid grid-cols-[44px_44px_1fr_auto] items-center gap-3 rounded-[16px] bg-paper px-4 text-[24px] font-extrabold"
              style={{ transform: `translateY(${y}px)`, height: ROW_H - 8, zIndex: n - i }}
            >
              <span
                className="grid h-9 w-9 place-items-center rounded-full text-[18px]"
                style={medal ? { background: medal, color: '#fff' } : { color: 'var(--muted)' }}
              >
                {t >= 1 ? r.rank : from + 1}
              </span>
              <span className="grid h-10 w-10 place-items-center overflow-hidden rounded-full bg-[#eef1f6]">
                {r.avatar ? <AvatarPortrait avatar={r.avatar} size={40} bust /> : null}
              </span>
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate">{r.name}</span>
                {r.streak >= 3 && <span className="streak-chip">{r.streak} in a row</span>}
              </span>
              <span className="flex items-center gap-3">
                {t >= 1 && <Delta delta={r.delta} />}
                {score}
              </span>
            </li>
          );
        })}
      </ol>
      {passes.length > 0 && t >= 1 && (
        <div className="race-ticker" aria-live="polite">
          {passes.map((p) => (
            <span key={p}>{p}</span>
          ))}
        </div>
      )}
    </div>
  );
}
