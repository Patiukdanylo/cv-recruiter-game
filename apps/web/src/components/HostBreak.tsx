import type { HostRoundBoard } from '@cv/shared';
import { Delta } from './Leaderboard';
import { PrimaryButton } from './PrimaryButton';

type Props = { board: HostRoundBoard; onNext: () => void; onEnd: () => void; busy: boolean };

/** H2b, between rounds on the projector: leaderboard with ▲ climbs, room accuracy, the card most got wrong. */
export function HostBreak({ board, onNext, onEnd, busy }: Props) {
  return (
    <main
      className="glass-card fixed inset-5 z-[2] grid grid-cols-1 gap-7 overflow-y-auto p-7 lg:grid-cols-[1.1fr_1fr]"
      aria-label={`Round ${board.round + 1} results`}
      data-testid="round-board"
    >
      <section className="flex flex-col gap-4">
        <div>
          <div className="label">
            Round {board.round + 1} of {board.rounds} done · {board.playerCount} recruiters
          </div>
          <h1 className="m-0 text-[40px] font-extrabold leading-tight tracking-[-.02em]">{board.title}</h1>
        </div>
        <ol className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Leaderboard">
          {board.leaders.map((r, i) => (
            <li
              key={r.name}
              className="board-row tabular grid grid-cols-[44px_1fr_auto] items-center gap-3 rounded-[16px] bg-paper px-4 py-2.5 text-[24px] font-extrabold"
              style={{ animationDelay: `${i * 70}ms` }}
            >
              <span className={i < 3 ? 'text-accent' : 'text-muted'}>{r.rank}</span>
              <span className="truncate">{r.name}</span>
              <span className="flex items-center gap-3">
                <Delta delta={r.delta} />
                {r.score}
              </span>
            </li>
          ))}
        </ol>
      </section>
      <section className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-[16px] bg-paper px-4 py-3">
            <div className="label">Room accuracy</div>
            <div className="tabular text-[44px] font-extrabold leading-none">{board.accuracy}%</div>
          </div>
          <div className="rounded-[16px] bg-paper px-4 py-3">
            <div className="label">Biggest climber</div>
            {board.climber ? (
              <div className="flex items-baseline gap-2 text-[26px] font-extrabold leading-tight">
                <span className="truncate">{board.climber.name}</span>
                <Delta delta={board.climber.delta} />
              </div>
            ) : (
              <div className="text-[18px] font-bold text-muted">Nobody moved</div>
            )}
          </div>
        </div>
        {board.hardest && (
          <div className="flex flex-col gap-2 rounded-[16px] bg-paper px-5 py-4" data-testid="hardest">
            <div className="label">Hardest call · {board.hardest.pctCorrect}% got it right</div>
            <div className="text-[15px] font-bold text-muted">
              {board.hardest.candidate} · {board.hardest.conceptName}
            </div>
            <div className="text-[22px] font-extrabold leading-snug">{board.hardest.prompt}</div>
            <p className="m-0 text-[20px] leading-snug">{board.hardest.takeaway}</p>
          </div>
        )}
        <div className="mt-auto grid grid-cols-[1fr_auto] gap-2">
          <PrimaryButton onClick={onNext} disabled={busy} data-testid="next-round">
            {board.nextTitle ? `Start round ${board.round + 2}: ${board.nextTitle}` : 'Show final results'}
          </PrimaryButton>
          <button type="button" className="ghost !min-h-[56px] !px-5 !text-[15px]" onClick={onEnd} disabled={busy}>
            End game
          </button>
        </div>
      </section>
    </main>
  );
}
