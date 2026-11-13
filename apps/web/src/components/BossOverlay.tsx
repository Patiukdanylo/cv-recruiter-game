import { useEffect, useRef, useState } from 'react';
import { BOSS_INTRO_MS } from '@cv/shared';
import { reducedMotion } from '../lib/motion';
import { sfx, yap } from '../lib/sound';

type Props = {
  title: string;
  round: number;
  rounds: number;
  lines: string[];
  /** Called once: after BOSS_INTRO_MS, or when Skip is pressed. */
  onDone: () => void;
  /** Projector: bigger type, no Skip (the host has nothing to skip to). */
  big?: boolean;
};

const CHAR_MS = 28;

/** The boss walks in and "yaps" the round explanation in a speech bubble, line by line. */
export function BossOverlay({ title, round, rounds, lines, onDone, big = false }: Props) {
  const [line, setLine] = useState(0);
  const [chars, setChars] = useState(reducedMotion() ? Infinity : 0);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    sfx.door();
    onDone();
  };

  useEffect(() => {
    sfx.door();
    const id = setTimeout(finish, BOSS_INTRO_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Type each line, yap it, then move to the next one; split the time evenly between lines.
  useEffect(() => {
    const text = lines[line] ?? '';
    yap(text);
    if (reducedMotion()) return;
    setChars(0);
    let n = 0;
    const id = setInterval(() => {
      n += 1;
      setChars(n);
      if (n >= text.length) clearInterval(id);
    }, CHAR_MS);
    const per = Math.max(1800, (BOSS_INTRO_MS - 1200) / Math.max(1, lines.length));
    const next = line < lines.length - 1 ? setTimeout(() => setLine((l) => l + 1), per) : undefined;
    return () => {
      clearInterval(id);
      if (next) clearTimeout(next);
    };
  }, [line, lines]);

  const text = lines[line] ?? '';
  return (
    <div className={`boss-wrap ${big ? 'big' : ''}`} role="dialog" aria-label={`Round ${round + 1}: ${title}`}>
      <div className="boss-bubble" aria-live="polite">
        <div className="label mb-1 flex justify-between gap-3">
          <span>The boss · Round {round + 1} of {rounds}</span>
          <span>{title}</span>
        </div>
        <p className="m-0">{text.slice(0, chars)}</p>
        <div className="mt-2 flex items-center justify-between gap-3">
          <div className="flex gap-1" aria-hidden="true">
            {lines.map((_, i) => (
              <span key={i} className={`boss-dot ${i <= line ? 'on' : ''}`} />
            ))}
          </div>
          {!big && (
            <button type="button" className="ghost" onClick={finish} data-testid="boss-skip">
              Got it, start
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
