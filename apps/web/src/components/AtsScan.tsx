import { useEffect, useState } from 'react';
import type { PublicCard } from '@cv/shared';
import { reducedMotion } from '../lib/motion';
import { sfx } from '../lib/sound';

const GLYPHS = '#$%&@?!*~^';
/** What a confused parser makes of icons and columns. */
const scramble = (text: string, seed: number) =>
  text
    .split('')
    .map((ch, i) => (ch === ' ' || (i * 7 + seed) % 3 === 0 ? ch : GLYPHS[(i * 13 + seed) % GLYPHS.length]))
    .join('');

const ROW_MS = 650;

/** The AI screener reading a CV: a scan beam over each row, lost / garbled rows, keyword chips, a match score. */
export function AtsScan({ card }: { card: PublicCard }) {
  const ats = card.ats!;
  const still = reducedMotion();
  const [row, setRow] = useState(still ? card.rows.length : -1);
  const [score, setScore] = useState(still ? ats.score : 0);
  const done = row >= card.rows.length;

  useEffect(() => {
    if (still) return;
    setRow(-1);
    setScore(0);
    let r = -1;
    const id = setInterval(() => {
      r += 1;
      setRow(r);
      if (r < card.rows.length) sfx.tick();
      if (r >= card.rows.length) clearInterval(id);
    }, ROW_MS);
    return () => clearInterval(id);
  }, [card.id, card.rows.length, still]);

  // Count the score up once the scan is done.
  useEffect(() => {
    if (!done || still) return;
    let v = 0;
    const id = setInterval(() => {
      v = Math.min(ats.score, v + Math.max(1, Math.ceil(ats.score / 18)));
      setScore(v);
      if (v >= ats.score) {
        clearInterval(id);
        if (ats.score < 40) sfx.wrong();
        else sfx.pop();
      }
    }, 40);
    return () => clearInterval(id);
  }, [done, ats.score, still]);

  const tone = score < 40 ? 'text-bad' : score < 70 ? 'text-[#B7791F]' : 'text-good';
  return (
    <article className="doc ats" aria-label={`AI screener scanning ${card.candidate.name}'s CV for ${ats.job}`}>
      <div className="label flex justify-between gap-2.5">
        <span>HireBot 3000 · CV screener</span>
        <span>{done ? 'Scan complete' : 'Scanning…'}</span>
      </div>
      <h3 className="m-0 text-[19px] font-extrabold leading-[1.2] tracking-[-.01em]">{card.candidate.name}</h3>
      <div className="-mt-1.5 text-[13px] text-muted">Applying for: {card.candidate.applyingFor}</div>
      <div className="flex flex-col gap-1.5">
        {card.rows.map((r, i) => {
          const state = ats.read[i] ?? 'ok';
          const seen = i < row || done;
          const active = i === row && !done;
          return (
            <div key={i} className={`ats-row ${active ? 'active' : ''} ${seen ? `seen ${state}` : ''}`}>
              {r.label && <b className="label mb-0.5 block">{r.label}</b>}
              <span>{seen && state === 'garbled' ? scramble(r.text, i + 3) : r.text}</span>
              {seen && state !== 'ok' && (
                <span className="ats-tag">{state === 'lost' ? 'not read' : 'garbled'}</span>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-col gap-1.5 border-t border-line pt-2">
        <div className="label">Keywords from the job ad</div>
        <div className="flex flex-wrap gap-1.5">
          {ats.keywords.map((k) => {
            const hit = done && ats.found.includes(k);
            return (
              <span key={k} className={`kw ${done ? (hit ? 'hit' : 'miss') : ''}`}>
                {done ? (hit ? '✓ ' : '✕ ') : ''}
                {k}
              </span>
            );
          })}
        </div>
      </div>
      <div className="flex items-center justify-between rounded-[12px] bg-[#0f1626] px-3.5 py-2 text-white">
        <span className="text-[13px] font-bold uppercase tracking-[.08em] text-[#8B95A8]">Match score</span>
        <span className={`tabular text-[30px] font-extrabold ${done ? tone.replace('text-bad', 'text-[#FF6B6B]').replace('text-good', 'text-[#3FD08C]') : 'text-white'}`}>
          {score}%
        </span>
      </div>
      <p className="m-0 text-[11px] text-muted">A made-up screener for this game. Real ones differ, but they read text the same way.</p>
    </article>
  );
}
