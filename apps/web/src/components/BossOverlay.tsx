import { useEffect, useRef, useState } from 'react';
import { bossIntroMs, bossLineMs } from '@cv/shared';
import { reducedMotion } from '../lib/motion';
import { sfx, yap } from '../lib/sound';

type Props = {
  title: string;
  round: number;
  rounds: number;
  lines: string[];
  /** Called once: after the whole intro (bossIntroMs), or when "Got it, start" is pressed. */
  onDone: () => void;
  /** Projector: bigger type, no buttons (the host has nothing to skip to). */
  big?: boolean;
};

const CHAR_MS = 34;
const WALK_IN_MS = 1_200;

/**
 * The boss walks in and explains the round in a speech bubble. Each line types out and stays up long enough
 * to read (bossLineMs); earlier lines stay visible, dimmed. Players can tap the bubble for the next line.
 */
export function BossOverlay({ title, round, rounds, lines, onDone, big = false }: Props) {
  const still = reducedMotion();
  const [line, setLine] = useState(still ? lines.length - 1 : -1);
  const [chars, setChars] = useState(still ? Infinity : 0);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    sfx.door();
    onDone();
  };

  useEffect(() => {
    sfx.door();
    const total = setTimeout(finish, bossIntroMs(lines));
    const first = still ? undefined : setTimeout(() => setLine(0), WALK_IN_MS);
    return () => {
      clearTimeout(total);
      if (first) clearTimeout(first);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Type the current line, yap it, hold it, then the next one.
  useEffect(() => {
    if (line < 0) return;
    const text = lines[line] ?? '';
    yap(text);
    if (still) return;
    setChars(0);
    let n = 0;
    const id = setInterval(() => {
      n += 1;
      setChars(n);
      if (n >= text.length) clearInterval(id);
    }, CHAR_MS);
    const next = line < lines.length - 1 ? setTimeout(() => setLine((l) => l + 1), bossLineMs(text)) : undefined;
    return () => {
      clearInterval(id);
      if (next) clearTimeout(next);
    };
  }, [line, lines, still]);

  const current = lines[line] ?? '';
  const typing = line >= 0 && chars < current.length;
  /** Tap: finish typing the line, or go to the next one. */
  const advance = () => {
    if (big) return;
    if (typing) setChars(Infinity);
    else if (line < lines.length - 1) setLine((l) => l + 1);
  };

  return (
    <div className={`boss-wrap ${big ? 'big' : ''}`} role="dialog" aria-label={`Round ${round + 1}: ${title}`}>
      <div className="boss-bubble" aria-live="polite" onClick={advance}>
        <div className="boss-head">
          <span className="boss-badge" aria-hidden="true">
            HT
          </span>
          <span className="min-w-0">
            <span className="boss-name">Head of Talent</span>
            <span className="boss-round">
              Round {round + 1} of {rounds} · {title}
            </span>
          </span>
        </div>
        <div className="boss-lines">
          {line < 0 && <p className="boss-line">…</p>}
          {lines.slice(0, line + 1).map((l, i) => (
            <p key={i} className={`boss-line ${i < line ? 'past' : ''}`}>
              {i === line ? l.slice(0, chars) : l}
              {i === line && typing && <span className="boss-caret" aria-hidden="true" />}
            </p>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="flex gap-1.5" aria-hidden="true">
            {lines.map((_, i) => (
              <span key={i} className={`boss-dot ${i <= line ? 'on' : ''}`} />
            ))}
          </div>
          {!big && (
            <div className="flex items-center gap-2">
              {line < lines.length - 1 && (
                <button
                  type="button"
                  className="ghost"
                  onClick={(e) => {
                    e.stopPropagation();
                    advance();
                  }}
                >
                  Next
                </button>
              )}
              <button
                type="button"
                className="boss-go"
                onClick={(e) => {
                  e.stopPropagation();
                  finish();
                }}
                data-testid="boss-skip"
              >
                Got it, start
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
