import type { MostMissed as Missed } from '@cv/shared';

/** The 3 concepts with the lowest % of the room correct. */
export function MostMissed({ rows }: { rows: Missed[] }) {
  return (
    <section className="flex flex-col gap-3" aria-label="Most missed concepts">
      <h2 className="label m-0 !text-[13px]">Most missed</h2>
      <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
        {rows.map((r) => (
          <li key={r.concept} className="flex flex-col gap-1.5 rounded-[14px] bg-paper px-4 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[20px] font-extrabold">{r.name}</span>
              <span className="tabular whitespace-nowrap text-[16px] font-bold text-muted">
                {r.pctCorrect}% correct
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <div className="h-full rounded-full bg-bad" style={{ width: `${100 - r.pctCorrect}%` }} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
