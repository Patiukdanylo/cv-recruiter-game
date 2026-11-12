import type { Results } from '@cv/shared';
import { Leaderboard } from '../components/Leaderboard';
import { ResultsHero } from '../components/ResultsHero';
import { TakeawayRow } from '../components/TakeawayRow';
import { TalkItOut } from '../components/TalkItOut';

const H = ({ children }: { children: string }) => (
  <h2 className="m-0 mt-1 text-[13px] font-bold uppercase tracking-[.08em] text-muted">{children}</h2>
);

/** P5: total, what to remember, concepts to revisit, pair challenge, top 5. */
export function ResultsScreen({ results }: { results: Results }) {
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
      <H>What to remember</H>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {results.rows.map((r) => (
          <TakeawayRow key={r.cardId} row={r} />
        ))}
      </ul>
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
    </>
  );
}
