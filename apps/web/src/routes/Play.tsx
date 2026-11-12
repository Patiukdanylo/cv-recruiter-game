import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { EV, type Ranking, type Results, type RoomPlayers, type RoundInfo, type RoundSummary } from '@cv/shared';
import { FeedbackSheet } from '../components/FeedbackSheet';
import { GlassPanel } from '../components/GlassPanel';
import { Notice } from '../components/Notice';
import { reducedMotion } from '../lib/motion';
import { socket } from '../lib/socket';
import { CardScreen } from '../screens/CardScreen';
import { Lobby } from '../screens/Lobby';
import { ResultsScreen } from '../screens/ResultsScreen';
import { RoundSummaryScreen } from '../screens/RoundSummaryScreen';
import { buzz } from '../lib/haptics';
import { useGame } from '../store/game';
import { useUi } from '../store/ui';

/** /play: lobby → cards → results, driven by the server. */
export function Play() {
  const g = useGame();
  const [sheetOpen, setSheetOpen] = useState(false);
  const pendingResults = useRef<Results | null>(null);

  // Socket wiring and resume after refresh / reconnect.
  useEffect(() => {
    const game = useGame.getState;
    const ui = useUi.getState;
    const onConnect = () => {
      ui().set({ connection: 'online' });
      void game().resume();
    };
    const onDisconnect = () => ui().set({ connection: 'reconnecting' });
    const onRoundStarted = ({ roundInfo }: { roundInfo: RoundInfo }) => {
      const s = game();
      s.set({ roundInfo, roundOver: false });
      // Mid-card players keep their card; everyone else gets the first card of the round.
      if (s.phase === 'card' && !s.result) return;
      buzz([30, 60, 30]);
      void s.nextCard();
    };
    const onRoundEnded = ({ summary }: { summary: RoundSummary }) => {
      const s = game();
      // Someone still reading the feedback of their last card sees the summary with their next tap.
      if (s.phase === 'card' && s.result) return s.set({ roundOver: true });
      s.set({ roundOver: true, phase: 'summary', summary, card: undefined, result: undefined });
    };
    const onPlayers = (p: RoomPlayers) => game().set({ playerCount: p.count });
    const onRanking = (ranking: Ranking) => {
      game().set({ ranking, playerCount: ranking.playerCount });
      if (game().phase === 'results' && game().results) void game().loadResults();
    };
    const onEnded = ({ results }: { results: Results }) => {
      const s = game();
      // Let the player read the feedback first; results come with their next tap.
      if (s.phase === 'card' && s.result) pendingResults.current = results;
      else s.set({ phase: 'results', results, card: undefined, result: undefined });
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on(EV.roundStarted, onRoundStarted);
    socket.on(EV.roundEnded, onRoundEnded);
    socket.on(EV.roomPlayers, onPlayers);
    socket.on(EV.roomRanking, onRanking);
    socket.on(EV.gameEnded, onEnded);
    if (socket.connected) void game().resume();
    else socket.connect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off(EV.roundStarted, onRoundStarted);
      socket.off(EV.roundEnded, onRoundEnded);
      socket.off(EV.roomPlayers, onPlayers);
      socket.off(EV.roomRanking, onRanking);
      socket.off(EV.gameEnded, onEnded);
    };
  }, []);

  // Feedback sheet: after a correct answer wait for the "+points" float, after a wrong one open quickly.
  const resultId = g.result ? `${g.result.cardId}` : '';
  useEffect(() => {
    if (!g.result) return setSheetOpen(false);
    buzz(g.result.correct ? 25 : [60, 40, 60]);
    useUi.getState().set({ flash: { ok: g.result.correct, at: performance.now() } });
    if (reducedMotion()) return setSheetOpen(true);
    const id = setTimeout(() => setSheetOpen(true), g.result.correct ? 450 : 150);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultId]);

  // New card or results: scroll the panel back to the top.
  const viewKey = g.phase === 'card' ? g.card?.card.id : `${g.phase}-${g.summary?.round ?? ''}`;
  useEffect(() => {
    document.getElementById('panel-scroll')?.scrollTo({ top: 0 });
  }, [viewKey]);

  // The room's light follows the rounds: morning, sunset, dusk.
  useEffect(() => {
    const r = g.roundInfo?.round ?? 0;
    const mood =
      g.phase === 'results' ? 2 : g.phase === 'lobby' ? 0 : r + (g.phase === 'summary' && g.roundOver ? 0.5 : 0);
    useUi.getState().set({ mood, focus: 'room' });
  }, [g.phase, g.roundInfo, g.roundOver]);
  useEffect(() => {
    if (g.phase === 'results') useUi.getState().set({ celebrate: performance.now() });
  }, [g.phase]);

  // The wall screen in the 3D room shows the live ranking.
  useEffect(() => {
    useUi.getState().set({
      wall: {
        kind: 'ranking',
        subtitle: g.roundInfo
          ? `Round ${g.roundInfo.round + 1} of ${g.roundInfo.rounds} · ${g.roundInfo.title}`
          : `${g.playerCount} recruiters in the room`,
        rows: (g.ranking?.top5 ?? []).map((r) => ({ ...r, me: r.name === g.name })),
      },
    });
  }, [g.ranking, g.roundInfo, g.playerCount, g.name]);

  const onNext = () => {
    if (pendingResults.current) {
      const results = pendingResults.current;
      pendingResults.current = null;
      return g.set({ phase: 'results', results, card: undefined, result: undefined });
    }
    if (g.result?.last) void g.loadResults();
    else void g.nextCard();
  };

  const sheet =
    g.phase === 'card' ? (
      <FeedbackSheet result={g.result} open={sheetOpen && !!g.result} onNext={onNext} busy={g.busy} />
    ) : undefined;

  return (
    <GlassPanel label="CV Recruiter quiz" sheet={sheet}>
      <Notice text={g.notice} />
      {g.phase === 'connecting' && <p className="m-0 font-semibold text-muted">Connecting…</p>}
      {g.phase === 'lost' && (
        <section className="flex flex-col gap-3.5">
          <h1 className="m-0 text-[20px] font-extrabold">You're not in a game</h1>
          <Link to="/" className="primary grid place-items-center no-underline">
            Join a game
          </Link>
        </section>
      )}
      {g.phase === 'lobby' && <Lobby name={g.name} playerCount={g.playerCount} />}
      {g.phase === 'card' && g.card && (
        <CardScreen
          card={g.card}
          deadline={g.deadline}
          removed={g.removed}
          result={g.result}
          history={g.history}
          score={g.score}
          streak={g.streak}
          powerUps={g.powerUps}
          busy={g.busy}
          onAnswer={(c, order) => void g.answer(c, order)}
          onPowerUp={(t) => void g.powerUp(t)}
        />
      )}
      {g.phase === 'summary' && g.summary && (
        <RoundSummaryScreen summary={g.summary} roundOver={g.roundOver} ranking={g.ranking} />
      )}
      {g.phase === 'results' && g.results && <ResultsScreen results={g.results} />}
    </GlassPanel>
  );
}
