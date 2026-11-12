type Props = {
  /** 0-based round, number of rounds, and the card's index inside the round. */
  round: number;
  rounds: number;
  index: number;
  perRound: number;
  /** Right/wrong for the cards of this round so far. */
  history: boolean[];
  boss: boolean;
};

/** "Round 2 of 3 · Card 3 of 8" and one segment per card of the round. */
export function ProgressSteps({ round, rounds, index, perRound, history, boss }: Props) {
  return (
    <div>
      <div className="label flex items-center gap-1.5">
        <span>
          Round {round + 1}/{rounds} · Card {Math.min(index + 1, perRound)} of {perRound}
        </span>
        {boss && (
          <span className="rounded-[6px] bg-accent px-1.5 py-px text-[10px] font-extrabold tracking-[.06em] text-white">
            ×2 FINAL CALL
          </span>
        )}
      </div>
      <div className="mt-1.5 flex gap-[5px]" aria-hidden="true">
        {Array.from({ length: perRound }, (_, k) => {
          const done = history[k];
          const bg =
            done === true ? 'bg-good' : done === false ? 'bg-bad' : k === index ? 'bg-accent' : 'bg-line';
          const last = k === perRound - 1 ? 'flex-[1.6]' : 'flex-1';
          return <i key={k} className={`h-1.5 ${last} rounded-[6px] transition-colors duration-300 ${bg}`} />;
        })}
      </div>
    </div>
  );
}
