import type { LeaderRow } from '@cv/shared';

type Props = { rows: LeaderRow[]; me?: LeaderRow };

/** ▲ 3 / ▼ 1 next to a score: places gained or lost this round. */
export function Delta({ delta }: { delta?: number }) {
  if (!delta) return null;
  const up = delta > 0;
  return (
    <span
      className={`tabular text-[12px] font-extrabold ${up ? 'text-good' : 'text-bad'}`}
      aria-label={`${up ? 'up' : 'down'} ${Math.abs(delta)} this round`}
    >
      {up ? '▲' : '▼'}
      {Math.abs(delta)}
    </span>
  );
}

function Row({ row }: { row: LeaderRow }) {
  return (
    <li
      className={`tabular grid grid-cols-[32px_1fr_auto] items-center gap-2 rounded-[14px] bg-paper px-3 py-2.5 font-bold ${
        row.isMe ? 'text-accent outline outline-2 outline-accent' : ''
      }`}
    >
      <span>{row.rank}</span>
      <span>
        {row.name}
        {row.isMe && <span className="font-semibold"> (you)</span>}
      </span>
      <span className="flex items-center gap-2">
        <Delta delta={row.delta} />
        {row.score}
      </span>
    </li>
  );
}

/** Top 5; the player's own row is highlighted, or added below when outside the top 5. */
export function Leaderboard({ rows, me }: Props) {
  return (
    <ol className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Leaderboard">
      {rows.map((r) => (
        <Row key={r.name} row={r} />
      ))}
      {me && (
        <>
          <li aria-hidden="true" className="text-center font-bold text-muted">
            ⋯
          </li>
          <Row row={me} />
        </>
      )}
    </ol>
  );
}
