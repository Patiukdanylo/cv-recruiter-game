import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { AnswerResult, CardPayload } from '@cv/shared';
import { AtsScan } from '../components/AtsScan';
import { HireCv } from '../components/HireCv';
import { sfx } from '../lib/sound';
import { AnswerButton, type AnswerState } from '../components/AnswerButton';
import { ComparePapers } from '../components/ComparePapers';
import { CountButtons } from '../components/CountButtons';
import { OrderPicker } from '../components/OrderPicker';
import { DocumentCard } from '../components/DocumentCard';
import { PowerUp } from '../components/PowerUp';
import { ProgressSteps } from '../components/ProgressSteps';
import { ScoreBlock } from '../components/ScoreBlock';
import { TapLine } from '../components/TapLine';
import { TapWord } from '../components/TapWord';
import { TimerRing } from '../components/TimerRing';
import { VerdictButtons } from '../components/VerdictButtons';

type Props = {
  card: CardPayload;
  rounds: number;
  deadline: number;
  removed: number[];
  result?: AnswerResult;
  history: boolean[];
  score: number;
  streak: number;
  powerUps: { plus5: number; fifty: number };
  busy: boolean;
  onAnswer: (choice: number | null, order?: number[]) => void;
  onPowerUp: (type: 'plus5' | 'fifty') => void;
};

const SWIPE_COMMIT_PX = 90;

/** P3: HUD, the document, the question, answers and power-ups. */
export function CardScreen(p: Props) {
  const { card: payload, result } = p;
  const card = payload.card;
  const locked = !!result || p.busy;
  const [msLeft, setMsLeft] = useState(() => Math.max(0, p.deadline - performance.now()));
  const sentTimeout = useRef(false);

  // Display timer; the server is the real clock. At 0 we tell the server once.
  useEffect(() => {
    sentTimeout.current = false;
  }, [card.id]);
  const lastTickSec = useRef(-1);
  useEffect(() => {
    if (result) return;
    const tick = () => {
      const left = Math.max(0, p.deadline - performance.now());
      setMsLeft(left);
      const sec = Math.ceil(left / 1000);
      if (sec <= 5 && sec > 0 && sec !== lastTickSec.current) {
        lastTickSec.current = sec;
        sfx.tick();
      }
      if (left <= 0 && !sentTimeout.current) {
        sentTimeout.current = true;
        p.onAnswer(null);
      }
    };
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.deadline, result, card.id]);

  useEffect(() => {
    if (result) (result.correct ? sfx.right : sfx.wrong)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.cardId]);

  const stateFor = (i: number): AnswerState => {
    if (result) {
      if (i === result.correctChoice) return 'right';
      if (i === result.choice) return 'wrong';
      return 'dim';
    }
    return p.removed.includes(i) ? 'cut' : 'default';
  };
  const float = result?.correct && result.choice !== null ? { index: result.choice, points: result.points } : undefined;
  const pick = (i: number) => {
    if (!locked && !p.removed.includes(i)) p.onAnswer(i);
  };

  // Keyboard: 1–4 or A–D answer; arrows for Reject / Invite.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (locked || e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      let i = -1;
      if (/^[1-9]$/.test(k)) i = Number(k) - 1;
      else if (/^[a-d]$/.test(k) && card.kind !== 'tapWord') i = k.charCodeAt(0) - 97;
      else if ((card.kind === 'verdict' || card.kind === 'hire') && k === 'arrowleft') i = 0;
      else if ((card.kind === 'verdict' || card.kind === 'hire') && k === 'arrowright') i = 1;
      if (i >= 0 && i < answerCountPublic()) {
        e.preventDefault();
        pick(i);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const answerCountPublic = () =>
    card.kind === 'order'
      ? 0
      : card.kind === 'tapWord'
        ? (card.rows[card.wordRow ?? 0]?.text.split(' ').length ?? 0)
        : card.kind === 'tapLine'
          ? card.rows.length
          : (card.options?.length ?? 0);

  // Verdict: drag the paper left (Reject) or right (Invite).
  const [drag, setDrag] = useState<{ x0: number; dx: number } | null>(null);
  const dragHandlers =
    card.kind === 'verdict' && !locked
      ? {
          onPointerDown: (e: PointerEvent<HTMLElement>) => {
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            setDrag({ x0: e.clientX, dx: 0 });
          },
          onPointerMove: (e: PointerEvent<HTMLElement>) =>
            setDrag((d) => (d ? { ...d, dx: e.clientX - d.x0 } : d)),
          onPointerUp: () => {
            if (drag && Math.abs(drag.dx) > SWIPE_COMMIT_PX) pick(drag.dx < 0 ? 0 : 1);
            setDrag(null);
          },
          onPointerCancel: () => setDrag(null),
        }
      : {};
  const dx = drag?.dx ?? 0;
  const hint: 0 | 1 | null = Math.abs(dx) > 30 ? (dx < 0 ? 0 : 1) : null;

  // Mirrors the server's fiftyAllowed (it has the full card; we only have the public one).
  const fiftyAllowed =
    ['choice', 'rewrite', 'count', 'tapLine', 'ats'].includes(card.kind) &&
    (card.kind === 'tapLine' ? card.rows.length : (card.options?.length ?? 0)) >= 3;
  const roundStart = payload.index - payload.roundIndex;
  const roundHistory = p.history.slice(roundStart, roundStart + payload.roundSize);

  return (
    <>
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3.5">
        <TimerRing msLeft={result ? 0 : msLeft} limitMs={payload.timeLimitMs + payload.extraMs} />
        <ProgressSteps
          round={payload.round}
          rounds={Math.max(p.rounds, payload.round + 1)}
          index={payload.roundIndex}
          perRound={payload.roundSize}
          history={roundHistory}
          boss={payload.boss}
        />
        <ScoreBlock score={p.score} streak={p.streak} />
      </div>

      {card.kind === 'ats' ? (
        <AtsScan key={card.id} card={card} />
      ) : card.kind === 'hire' ? (
        <HireCv key={card.id} card={card} face={payload.face} />
      ) : (
      <DocumentCard
        key={card.id}
        card={card}
        flags={result?.flags}
        style={drag ? { transform: `translateX(${dx}px) rotate(${dx * 0.015}deg)`, animation: 'none' } : undefined}
        {...dragHandlers}
        rows={
          card.kind === 'tapLine' ? (
            <TapLine card={card} stateFor={stateFor} locked={locked} onPick={pick} float={float} />
          ) : card.kind === 'tapWord' ? (
            <TapWord
              card={card}
              locked={locked}
              onPick={pick}
              reveal={result ? { correct: result.correctChoice, picked: result.choice, fix: result.fix } : undefined}
            />
          ) : card.kind === 'order' ? (
            <></>
          ) : undefined
        }
      />
      )}

      <h2 className="m-0 mt-0.5 text-[18px] font-extrabold leading-[1.25] tracking-[-.015em] [text-wrap:balance]">
        {card.prompt}
      </h2>

      {(card.kind === 'choice' || card.kind === 'rewrite' || card.kind === 'ats') && (
        <div className="flex flex-col gap-2">
          {(card.options ?? []).map((o, i) => (
            <AnswerButton
              key={i}
              keyLabel={'ABCD'[i] ?? String(i + 1)}
              state={stateFor(i)}
              disabled={locked || stateFor(i) === 'cut'}
              onClick={() => pick(i)}
              float={float?.index === i ? float.points : undefined}
            >
              {o}
            </AnswerButton>
          ))}
        </div>
      )}
      {card.kind === 'compare' && (
        <ComparePapers options={card.options ?? []} stateFor={stateFor} locked={locked} onPick={pick} float={float} />
      )}
      {card.kind === 'count' && (
        <CountButtons options={card.options ?? []} stateFor={stateFor} locked={locked} onPick={pick} float={float} />
      )}
      {card.kind === 'order' && (
        <OrderPicker card={card} locked={locked} result={result} onSubmit={(order) => p.onAnswer(null, order)} />
      )}
      {card.kind === 'verdict' && (
        <VerdictButtons stateFor={stateFor} locked={locked} onPick={pick} hint={hint} float={float} />
      )}
      {card.kind === 'hire' && (
        <VerdictButtons
          stateFor={stateFor}
          locked={locked}
          onPick={pick}
          hint={null}
          float={float}
          labels={['Reject', 'Hire']}
        />
      )}

      <div className="grid grid-cols-2 gap-2">
        <PowerUp
          label="+5 s"
          left={p.powerUps.plus5}
          disabled={locked || p.powerUps.plus5 < 1}
          onClick={() => p.onPowerUp('plus5')}
        />
        <PowerUp
          label="50/50"
          left={p.powerUps.fifty}
          disabled={locked || p.powerUps.fifty < 1 || !fiftyAllowed || p.removed.length > 0}
          onClick={() => p.onPowerUp('fifty')}
        />
      </div>
    </>
  );
}
