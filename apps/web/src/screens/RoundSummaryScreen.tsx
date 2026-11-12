import type { Ranking, RoundSummary } from '@cv/shared';
import { Delta, Leaderboard } from '../components/Leaderboard';

type Props = {
  summary: RoundSummary;
  /** The whole room is in the break; otherwise others are still playing. */
  roundOver: boolean;
  ranking?: Ranking;
};

/** Between rounds: round score, place (▲ climbed), top 5 and what comes next. */
export function RoundSummaryScreen({ summary: s, roundOver, ranking }: Props) {
  const waitingFor = ranking ? Math.max(0, ranking.playerCount - ranking.finished) : 0;
  return (
    <section className="flex flex-col gap-3.5" aria-labelledby="round-title" data-testid="round-summary">
      <div>
        <div className="label">
          Round {s.round + 1} of {s.rounds} done
        </div>
        <h1 id="round-title" className="m-0 text-[24px] font-extrabold tracking-[-.02em]">
          {s.title}
        </h1>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="This round" value={`+${s.roundScore}`} accent />
        <Stat label="Right" value={`${s.roundCorrect}/${s.roundTotal}`} />
        <div className="rounded-[14px] bg-paper px-3 py-2.5">
          <div className="label">Place</div>
          <div className="tabular flex items-baseline gap-1.5 text-[24px] font-extrabold">
            #{s.rank}
            <Delta delta={s.delta} />
          </div>
        </div>
      </div>
      <Leaderboard rows={s.top5} me={s.me} />
      <p
        className="m-0 rounded-[14px] bg-paper px-3 py-3 text-center text-[15px] font-semibold"
        aria-live="polite"
        data-testid="round-next"
      >
        {!roundOver
          ? `Waiting for ${waitingFor || 'the last'} ${waitingFor === 1 ? 'recruiter' : 'recruiters'} to finish…`
          : s.nextTitle
            ? `Next: ${s.nextTitle}. Look at the projector, your teacher starts it.`
            : 'That was the last round.'}
      </p>
    </section>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-[14px] bg-paper px-3 py-2.5">
      <div className="label">{label}</div>
      <div className={`tabular text-[24px] font-extrabold ${accent ? 'text-accent' : ''}`}>{value}</div>
    </div>
  );
}
