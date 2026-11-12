import type { PublicCard } from '@cv/shared';
import { AnswerButton, type AnswerState } from './AnswerButton';

type Props = {
  card: PublicCard;
  stateFor: (i: number) => AnswerState;
  locked: boolean;
  onPick: (i: number) => void;
  float?: { index: number; points: number };
};

/** The document rows as tappable buttons, numbered 1–4. */
export function TapLine({ card, stateFor, locked, onPick, float }: Props) {
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-2">
      {card.rows.map((row, i) => (
        <AnswerButton
          key={i}
          keyLabel={String(i + 1)}
          state={stateFor(i)}
          disabled={locked || stateFor(i) === 'cut'}
          onClick={() => onPick(i)}
          float={float?.index === i ? float.points : undefined}
          className="!min-h-[56px] !text-[14px] !font-medium"
        >
          {row.label && <b className="label block">{row.label}</b>}
          {row.text}
        </AnswerButton>
      ))}
    </div>
  );
}
