import type { RankingEntry } from '@cv/shared';

const initials = (name: string) =>
  name
    .split(/[\s-]+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** Top 3 as columns 2nd, 1st, 3rd. Columns rise, staggered 0.1 s (the final screen's one celebration). */
export function Podium({ podium }: { podium: RankingEntry[] }) {
  const order = [1, 0, 2];
  const heights = ['h-[150px]', 'h-[200px]', 'h-[120px]'];
  return (
    <ol className="m-0 grid list-none grid-cols-3 items-end gap-3 p-0" aria-label="Podium">
      {order.map((rank, col) => {
        const p = podium[rank];
        if (!p) return <li key={col} aria-hidden="true" />;
        return (
          <li
            key={col}
            className="rise flex flex-col items-center gap-2"
            style={{ animationDelay: `${col * 0.1}s` }}
            aria-label={`Place ${rank + 1}: ${p.name}, ${p.score} points`}
          >
            <div
              className={`grid h-16 w-16 place-items-center rounded-full text-[22px] font-extrabold text-white ${
                rank === 0 ? 'bg-accent' : 'bg-text'
              }`}
              aria-hidden="true"
            >
              {initials(p.name)}
            </div>
            <div className="text-center text-[20px] font-extrabold leading-tight">{p.name}</div>
            <div
              className={`tabular flex w-full flex-col items-center justify-start rounded-t-[18px] bg-paper pt-3 shadow-doc ${heights[col]}`}
            >
              <span className="text-[34px] font-extrabold leading-none">{rank + 1}</span>
              <span className="mt-1 text-[18px] font-bold text-accent">{p.score}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
