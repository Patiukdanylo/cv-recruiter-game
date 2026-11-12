import type { ResultRow } from '@cv/shared';

export function TakeawayRow({ row }: { row: ResultRow }) {
  const mark = row.correct ? '✓' : '✕';
  const status = row.correct ? 'Right' : row.answered ? 'Wrong' : 'Not answered';
  return (
    <li className="grid grid-cols-[28px_1fr_auto] items-start gap-2.5 rounded-[14px] bg-paper px-3 py-2.5">
      <div
        className="grid h-7 w-7 place-items-center rounded-[9px] font-extrabold text-white"
        style={{ background: row.correct ? 'var(--good)' : 'var(--bad)' }}
        aria-hidden="true"
      >
        {mark}
      </div>
      <div>
        <div className="text-[11px] font-bold uppercase tracking-[.06em] text-muted">
          <span className="sr-only">{status}: </span>
          {row.conceptName}
          {!row.answered && ' · not answered'}
        </div>
        <div className="text-[14px] leading-[1.4]">{row.takeaway}</div>
      </div>
      <div className="tabular font-extrabold">{row.points ? `+${row.points}` : '0'}</div>
    </li>
  );
}
