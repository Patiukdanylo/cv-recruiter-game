import { useEffect, useState } from 'react';
import { TALK_SECONDS } from '@cv/shared';

type Props = { text: string; large?: boolean };

/** The 30-second pair challenge with a visible countdown. */
export function TalkItOut({ text, large = false }: Props) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (left === null || left <= 0) return;
    const id = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);

  const label = left === null ? `Start ${TALK_SECONDS} s` : left > 0 ? `${left} s left` : 'Time. Swap and read.';
  return (
    <section className={`flex flex-col gap-3 rounded-[18px] bg-paper ${large ? 'p-7' : 'p-4'}`}>
      <h2 className={`m-0 font-extrabold tracking-[-.01em] ${large ? 'text-[34px]' : 'text-[20px]'}`}>Talk it out</h2>
      <p className={`m-0 ${large ? 'text-[26px] font-semibold leading-[1.35]' : 'text-[15px]'}`}>{text}</p>
      {!large && (
        <button
          type="button"
          className="pw tabular"
          onClick={() => setLeft(TALK_SECONDS)}
          disabled={left !== null && left > 0}
          aria-live="polite"
        >
          {label}
        </button>
      )}
    </section>
  );
}
