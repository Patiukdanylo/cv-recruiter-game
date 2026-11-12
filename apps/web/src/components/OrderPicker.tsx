import { useEffect, useState } from 'react';
import type { AnswerResult, PublicCard } from '@cv/shared';
import { PrimaryButton } from './PrimaryButton';

type Props = {
  card: PublicCard;
  locked: boolean;
  result?: AnswerResult;
  onSubmit: (order: number[]) => void;
};

/** Tap the rows in order (numbered badges), undo, then lock in. After answering, shows the right order. */
export function OrderPicker({ card, locked, result, onSubmit }: Props) {
  const [picked, setPicked] = useState<number[]>([]);
  useEffect(() => setPicked([]), [card.id]);
  const n = card.rows.length;
  const tap = (i: number) => {
    if (locked || picked.includes(i)) return;
    const next = [...picked, i];
    setPicked(next);
  };

  // After the answer: each row's right position, and whether the player had it there.
  const mine = result?.order ?? picked;
  const right = result?.correctOrder;
  return (
    <div className="flex flex-col gap-2">
      <ol className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Items to put in order">
        {card.rows.map((row, i) => {
          const pos = mine.indexOf(i);
          const rightPos = right?.indexOf(i) ?? -1;
          const ok = right ? pos === rightPos : undefined;
          const cls = right ? (ok ? 'right' : 'wrong') : pos >= 0 ? 'picked' : '';
          return (
            <li key={i}>
              <button
                type="button"
                data-testid="order-item"
                className={`ans order-item ${cls}`}
                disabled={locked && !right}
                aria-disabled={locked || pos >= 0}
                onClick={() => tap(i)}
              >
                <span className="key" aria-hidden="true">
                  {right ? rightPos + 1 : pos >= 0 ? pos + 1 : '·'}
                </span>
                <span className="text-[14px] font-semibold">
                  {row.label && <b className="label block">{row.label}</b>}
                  {row.text}
                  <span className="sr-only">
                    {right ? `, belongs at ${rightPos + 1}` : pos >= 0 ? `, placed ${pos + 1}` : ''}
                  </span>
                </span>
                {right && pos >= 0 && !ok && (
                  <span className="tabular ml-auto text-[12px] font-bold text-bad" aria-hidden="true">
                    you: {pos + 1}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
      {!result && (
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <button
            type="button"
            className="ghost !min-h-[52px] !px-4 !text-[15px]"
            onClick={() => setPicked((p) => p.slice(0, -1))}
            disabled={locked || picked.length === 0}
          >
            Undo
          </button>
          <PrimaryButton
            data-testid="lock-order"
            onClick={() => onSubmit(picked)}
            disabled={locked || picked.length < n}
          >
            {picked.length < n ? `Tap ${n - picked.length} more` : 'Lock in order'}
          </PrimaryButton>
        </div>
      )}
    </div>
  );
}
