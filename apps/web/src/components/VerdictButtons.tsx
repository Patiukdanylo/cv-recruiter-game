import { AnswerButton, type AnswerState } from './AnswerButton';

type Props = {
  stateFor: (i: number) => AnswerState;
  locked: boolean;
  onPick: (i: number) => void;
  /** Which side the paper is being dragged to. */
  hint: 0 | 1 | null;
  float?: { index: number; points: number };
  labels?: readonly [string, string];
};

/** Reject (left) / Invite (right). The paper can also be swiped. */
export function VerdictButtons({ stateFor, locked, onPick, hint, float, labels = ['Reject', 'Invite'] }: Props) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {labels.map((label, i) => (
        <AnswerButton
          key={label}
          keyLabel={i === 0 ? '←' : '→'}
          state={stateFor(i)}
          disabled={locked}
          onClick={() => onPick(i)}
          hint={hint === i}
          float={float?.index === i ? float.points : undefined}
        >
          {label}
        </AnswerButton>
      ))}
    </div>
  );
}
