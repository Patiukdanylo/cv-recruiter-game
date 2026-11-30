import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { AnswerResult, PublicCard } from '@cv/shared';
import { PrimaryButton } from './PrimaryButton';

type Props = {
  card: PublicCard;
  locked: boolean;
  result?: AnswerResult;
  onSubmit: (order: number[]) => void;
};

type Slots = (number | null)[];
type Drag = { item: number; x0: number; y0: number; dx: number; dy: number };

const DRAG_PX = 8;
const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

/** Drag the items into the numbered slots (or tap: tray item takes the next free slot, placed item goes back). */
export function OrderPicker({ card, locked, result, onSubmit }: Props) {
  const n = card.rows.length;
  const [slots, setSlots] = useState<Slots>(() => Array(n).fill(null));
  const [drag, setDrag] = useState<Drag | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const moved = useRef(false);
  useEffect(() => setSlots(Array(n).fill(null)), [card.id, n]);

  const tray = card.rows.map((_, i) => i).filter((i) => !slots.includes(i));
  const full = tray.length === 0;

  const place = (item: number, to: number | 'tray') =>
    setSlots((cur) => {
      const next = [...cur];
      const from = next.indexOf(item);
      if (from >= 0) next[from] = null;
      if (to !== 'tray') {
        const occupant = next[to] ?? null;
        next[to] = item;
        if (from >= 0) next[from] = occupant;
      }
      return next;
    });
  const tap = (item: number) => {
    if (slots.includes(item)) return place(item, 'tray');
    const free = slots.indexOf(null);
    if (free >= 0) place(item, free);
  };
  const targetAt = (e: PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-slot],[data-tray]');
    if (!el) return null;
    return el.dataset.slot !== undefined ? el.dataset.slot : 'tray';
  };

  const handlers = (item: number) =>
    locked
      ? {}
      : {
          onPointerDown: (e: PointerEvent<HTMLElement>) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            moved.current = false;
            setDrag({ item, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 });
          },
          onPointerMove: (e: PointerEvent<HTMLElement>) => {
            if (!drag) return;
            const dx = e.clientX - drag.x0;
            const dy = e.clientY - drag.y0;
            if (Math.hypot(dx, dy) > DRAG_PX) moved.current = true;
            setDrag({ ...drag, dx, dy });
            if (moved.current) setOver(targetAt(e));
          },
          onPointerUp: (e: PointerEvent<HTMLElement>) => {
            if (drag && moved.current) {
              const t = targetAt(e);
              if (t === 'tray') place(item, 'tray');
              else if (t !== null) place(item, Number(t));
            }
            setDrag(null);
            setOver(null);
          },
          onPointerCancel: () => {
            moved.current = false;
            setDrag(null);
            setOver(null);
          },
          onClick: () => {
            // A real drag already placed the item; a keyboard click or a tap lands here.
            if (moved.current) moved.current = false;
            else tap(item);
          },
        };

  const itemButton = (item: number, testid: string, extra = '') => {
    const row = card.rows[item]!;
    const dragging = drag?.item === item && moved.current;
    return (
      <button
        type="button"
        data-testid={testid}
        className={`ans order-item ${extra} ${dragging ? 'dragging' : ''}`}
        style={dragging ? { transform: `translate(${drag!.dx}px, ${drag!.dy}px)`, pointerEvents: 'none' } : undefined}
        disabled={locked}
        {...handlers(item)}
      >
        <span className="text-[14px] font-semibold">
          {row.label && <b className="label block">{row.label}</b>}
          {row.text}
        </span>
      </button>
    );
  };

  // After the answer: each row's right position, and whether the player had it there.
  if (result) {
    const mine = result.order ?? [];
    const right = result.correctOrder;
    return (
      <ol className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Right order">
        {card.rows.map((row, i) => {
          const pos = mine.indexOf(i);
          const rightPos = right?.indexOf(i) ?? -1;
          const ok = right ? pos === rightPos : undefined;
          return (
            <li key={i}>
              <div className={`ans order-item ${right ? (ok ? 'right' : 'wrong') : ''}`}>
                <span className="key" aria-hidden="true">
                  {rightPos + 1}
                </span>
                <span className="text-[14px] font-semibold">
                  {row.label && <b className="label block">{row.label}</b>}
                  {row.text}
                  <span className="sr-only">{`, belongs at ${rightPos + 1}`}</span>
                </span>
                {right && pos >= 0 && !ok && (
                  <span className="tabular ml-auto text-[12px] font-bold text-bad" aria-hidden="true">
                    you: {pos + 1}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <ol className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Order slots, best first">
        {slots.map((item, k) => (
          <li key={k} data-slot={k} className={`order-slot ${item !== null ? 'filled' : ''} ${over === String(k) ? 'over' : ''}`}>
            <span className="key" aria-hidden="true">
              {k + 1}
            </span>
            {item !== null ? (
              itemButton(item, 'placed-item', 'picked')
            ) : (
              <span className="order-empty">{ORDINAL[k] ?? k + 1} place: drag an item here</span>
            )}
          </li>
        ))}
      </ol>
      <div
        data-tray
        className={`order-tray ${over === 'tray' ? 'over' : ''}`}
        aria-label="Items not placed yet"
      >
        {tray.map((i) => (
          <div key={i}>{itemButton(i, 'order-item')}</div>
        ))}
        {full && <span className="order-empty">All placed. Drag an item back here to change it.</span>}
      </div>
      <PrimaryButton data-testid="lock-order" onClick={() => onSubmit(slots as number[])} disabled={locked || !full}>
        {full ? 'Lock in order' : `Place ${tray.length} more`}
      </PrimaryButton>
    </div>
  );
}
