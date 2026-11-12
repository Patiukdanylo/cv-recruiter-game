import type { AnswerState } from './AnswerButton';

type Props = {
  options: string[];
  stateFor: (i: number) => AnswerState;
  locked: boolean;
  onPick: (i: number) => void;
  float?: { index: number; points: number };
};

/** A row of big number buttons ("How many red flags?"). */
export function CountButtons({ options, stateFor, locked, onPick, float }: Props) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((o, i) => {
        const state = stateFor(i);
        return (
          <button
            key={i}
            type="button"
            data-testid="answer"
            className={`ans count-btn ${state === 'default' ? '' : state}`}
            disabled={locked || state === 'cut'}
            onClick={() => onPick(i)}
            aria-label={`${o}${state === 'right' ? ', correct answer' : state === 'wrong' ? ', your answer, wrong' : ''}`}
          >
            <span className="tabular text-[26px] font-extrabold">{o}</span>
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
