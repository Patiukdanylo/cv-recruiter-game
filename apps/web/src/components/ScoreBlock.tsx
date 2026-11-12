type Props = { score: number; streak: number };

export function ScoreBlock({ score, streak }: Props) {
  return (
    <div className="text-right">
      <div className="label">Score</div>
      <div className="tabular text-[30px] font-extrabold leading-none tracking-[-.02em] text-accent">{score}</div>
      {streak >= 2 && (
        <div className="mt-1 inline-flex items-center rounded-full bg-text px-2 py-0.5 text-[11px] font-extrabold text-white">
          ×{streak} streak
        </div>
      )}
    </div>
  );
}
