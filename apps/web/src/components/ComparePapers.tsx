import type { AnswerState } from './AnswerButton';

type Props = {
  options: string[];
  stateFor: (i: number) => AnswerState;
  locked: boolean;
  onPick: (i: number) => void;
  float?: { index: number; points: number };
};

/** Two mini papers side by side: tap the version that goes on the CV. */
export function ComparePapers({ options, stateFor, locked, onPick, float }: Props) {
  return (
    <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Pick version A or B">
      {options.map((text, i) => {
        const state = stateFor(i);
        const mark = state === 'right' ? '✓' : state === 'wrong' ? '✕' : 'AB'[i];
        return (
          <button
            key={i}
            type="button"
            data-testid="answer"
            className={`paper-pick ${state === 'default' ? '' : state}`}
            disabled={locked}
            onClick={() => onPick(i)}
          >
            <span className="paper-pick-key" aria-hidden="true">
              {mark}
            </span>
            <span className="paper-pick-lines" aria-hidden="true">
              <i />
              <i />
            </span>
            <span className="text-[14px] font-semibold leading-[1.35]">
              <span className="sr-only">Version {'AB'[i]}: </span>
              {text}
            </span>
            {float?.index === i && (
              <span className="fly" aria-hidden="true">
                +{float.points}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
