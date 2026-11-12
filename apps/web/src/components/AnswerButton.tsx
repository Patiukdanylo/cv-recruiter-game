import type { ReactNode } from 'react';

export type AnswerState = 'default' | 'right' | 'wrong' | 'dim' | 'cut';

type Props = {
  keyLabel: string;
  state: AnswerState;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
  /** Points that float up from a correct pick. */
  float?: number;
  /** Highlighted while the paper is dragged towards this button. */
  hint?: boolean;
  className?: string;
};

const stateText: Partial<Record<AnswerState, string>> = {
  right: 'correct answer',
  wrong: 'your answer, wrong',
  cut: 'removed by 50/50',
};

export function AnswerButton({ keyLabel, state, disabled, onClick, children, float, hint, className = '' }: Props) {
  const key = state === 'right' ? '✓' : state === 'wrong' ? '✕' : keyLabel;
  const extra = stateText[state];
  return (
    <button
      type="button"
      data-testid="answer"
      className={`ans ${state === 'default' ? '' : state} ${hint ? 'hint' : ''} ${className}`}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="key" aria-hidden="true">
        {key}
      </span>
      <span>
        {children}
        {extra && <span className="sr-only">, {extra}</span>}
      </span>
      {float !== undefined && (
        <span className="fly" aria-hidden="true">
          +{float}
        </span>
      )}
    </button>
  );
}
