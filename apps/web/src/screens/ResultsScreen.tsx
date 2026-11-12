import type { Results } from '@cv/shared';
import { Leaderboard } from '../components/Leaderboard';
import { ResultsHero } from '../components/ResultsHero';
import { TakeawayRow } from '../components/TakeawayRow';
import { TalkItOut } from '../components/TalkItOut';

const H = ({ children }: { children: string }) => (
  <h2 className="m-0 mt-1 text-[13px] font-bold uppercase tracking-[.08em] text-muted">{children}</h2>
);

/** P5: total, what you missed first, concepts to revisit, pair challenge, top 5. */
export function ResultsScreen({ results }: { results: Results }) {
  const missed = results.rows.filter((r) => !r.correct && r.answered);
  const rest = results.rows.filter((r) => r.correct || !r.answered);
  return (
    <>
      <ResultsHero
        score={results.score}
        correct={results.correctCount}
        total={results.total}
        bestStreak={results.bestStreak}
        rank={results.rank}
        playerCount={results.playerCount}
      />
      {results.fastestMs !== undefined && (
        <p className="m-0 text-center text-[13px] font-semibold text-muted">
          Fastest right call: {(results.fastestMs / 1000).toFixed(1)} s
        </p>
      )}
      {missed.length > 0 ? (
        <>
          <H>What you missed</H>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {missed.map((r) => (
              <TakeawayRow key={r.cardId} row={r} />
            ))}
          </ul>
        </>
      ) : (
        <p className="m-0 rounded-[14px] bg-good-tint px-3 py-2.5 text-[15px] font-bold text-good">
          No wrong calls. Hire this recruiter.
        </p>
      )}
      {results.missedConcepts.length > 0 && (
        <>
          <H>Revisit before you apply</H>
          <p className="m-0 rounded-[14px] bg-paper px-3 py-2.5 text-[14px] font-semibold">
            {results.missedConcepts.join(' · ')}
          </p>
        </>
      )}
      <TalkItOut text={results.talk} />
      <H>Leaderboard</H>
      <Leaderboard rows={results.top5} me={results.me} />
      <details className="rounded-[14px] bg-paper px-3 py-2.5">
        <summary className="cursor-pointer text-[14px] font-bold">The other {rest.length} takeaways</summary>
        <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
          {rest.map((r) => (
            <TakeawayRow key={r.cardId} row={r} />
          ))}
        </ul>
      </details>
    </>
  );
}
