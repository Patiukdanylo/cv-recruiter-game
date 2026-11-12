import type { PublicCard } from '@cv/shared';
import { DocRow } from './DocumentCard';

type Props = {
  card: PublicCard;
  /** After answering: the right word index, the picked one, and the fix. */
  reveal?: { correct: number; picked: number | null; fix?: string };
  locked: boolean;
  onPick: (i: number) => void;
};

/** The marked row split into word buttons; the other rows stay plain text. */
export function TapWord({ card, reveal, locked, onPick }: Props) {
  const wordRow = card.wordRow ?? 0;
  return (
    <>
      {card.rows.map((row, r) =>
        r !== wordRow ? (
          <DocRow key={r} label={row.label}>
            {row.text}
          </DocRow>
        ) : (
          <DocRow key={r} label={row.label}>
            <span className="flex flex-wrap items-center">
              {row.text.split(' ').map((word, i) => {
                const right = reveal?.correct === i;
                const wrong = reveal?.picked === i && !right;
                return (
                  <button
                    key={i}
                    type="button"
                    data-testid="answer"
                    className={`word ${right ? 'right' : ''} ${wrong ? 'wrong' : ''}`}
                    disabled={locked}
                    onClick={() => onPick(i)}
                    aria-label={right && reveal?.fix ? `${word}, should be ${reveal.fix}` : word}
                  >
                    {right && reveal?.fix ? `${word} → ${reveal.fix}` : word}
                  </button>
                );
              })}
            </span>
          </DocRow>
        ),
      )}
    </>
  );
}
