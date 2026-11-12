type Props = { index: number; total: number; history: boolean[] };

/** "Card 3 of 12" and one segment per card: correct, wrong, current, upcoming. */
export function ProgressSteps({ index, total, history }: Props) {
  return (
    <div>
      <div className="label">
        Card {Math.min(index + 1, total)} of {total}
      </div>
      <div className="mt-1.5 flex gap-[5px]" aria-hidden="true">
        {Array.from({ length: total }, (_, k) => {
          const done = history[k];
          const bg =
            done === true ? 'bg-good' : done === false ? 'bg-bad' : k === index ? 'bg-accent' : 'bg-line';
          return <i key={k} className={`h-1.5 flex-1 rounded-[6px] transition-colors duration-300 ${bg}`} />;
        })}
      </div>
    </div>
  );
}
