import { useEffect, useState } from 'react';
import {
  EV,
  type HostFinal,
  type HostRoundBoard,
  type HostState,
  type Ranking,
  type RoomPlayers,
  type RoundInfo,
} from '@cv/shared';
import { HostBreak } from '../components/HostBreak';
import { HostCorner } from '../components/HostCorner';
import { HostFinalView } from '../components/HostFinalView';
import { HostLive } from '../components/HostLive';
import { RoundIntro } from '../components/RoundIntro';
import { request, socket } from '../lib/socket';
import { useHost } from '../store/host';
import { useSession } from '../store/session';
import { useUi } from '../store/ui';

const INTRO_MS = 3200;

async function createRoom() {
  const res = await request<HostState>(EV.hostCreate);
  if (!res.ok) return useHost.getState().set({ error: res.error });
  useSession.getState().setHost({ code: res.code, hostToken: res.hostToken });
  useHost.getState().apply(res);
}

async function resumeOrCreate() {
  const session = useSession.getState().host;
  if (session) {
    const res = await request<HostState>(EV.hostResume, session);
    if (res.ok) return useHost.getState().apply(res);
    useSession.getState().setHost(null);
  }
  await createRoom();
}

async function hostAction(event: string) {
  const session = useSession.getState().host;
  if (!session) return;
  const h = useHost.getState();
  h.set({ busy: true });
  const res = await request<HostState>(event, session);
  h.set({ busy: false });
  if (res.ok) h.apply(res);
  else h.set({ error: res.error });
}

/** /host: lobby → live → final, on the projector. */
export function Host() {
  const h = useHost();
  const room3d = useUi((s) => s.room3d);
  // Re-render when the round intro should disappear.
  const [, tick] = useState(0);
  const showIntro = h.status === 'round' && h.introUntil > Date.now();
  useEffect(() => {
    if (!showIntro) return;
    const id = setTimeout(() => tick((n) => n + 1), h.introUntil - Date.now() + 20);
    return () => clearTimeout(id);
  }, [showIntro, h.introUntil]);

  useEffect(() => {
    const ui = useUi.getState;
    const host = useHost.getState;
    const onConnect = () => {
      ui().set({ connection: 'online' });
      void resumeOrCreate();
    };
    const onDisconnect = () => ui().set({ connection: 'reconnecting' });
    const onPlayers = (players: RoomPlayers) => host().set({ players });
    const onRanking = (ranking: Ranking) => host().set({ ranking });
    const onEnded = (final: HostFinal) => host().set({ final, status: 'ended', board: undefined });
    const onRoundStarted = ({ roundInfo }: { roundInfo: RoundInfo }) =>
      host().set({
        roundInfo,
        status: 'round',
        board: undefined,
        roundStartedAtLocal: Date.now(),
        introUntil: Date.now() + INTRO_MS,
      });
    const onRoundEnded = ({ board }: { board: HostRoundBoard }) => host().set({ board, status: 'break' });
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on(EV.roomPlayers, onPlayers);
    socket.on(EV.roomRanking, onRanking);
    socket.on(EV.gameEnded, onEnded);
    socket.on(EV.roundStarted, onRoundStarted);
    socket.on(EV.roundEnded, onRoundEnded);
    if (socket.connected) void resumeOrCreate();
    else socket.connect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off(EV.roomPlayers, onPlayers);
      socket.off(EV.roomRanking, onRanking);
      socket.off(EV.gameEnded, onEnded);
      socket.off(EV.roundStarted, onRoundStarted);
      socket.off(EV.roundEnded, onRoundEnded);
    };
  }, []);

  // Feed the 3D wall screen and the camera.
  useEffect(() => {
    const ui = useUi.getState();
    ui.set({
      hostFinal: h.status === 'ended',
      focus: h.status === 'lobby' || h.status === 'break' ? 'wall' : 'room',
      mood:
        h.status === 'ended'
          ? 2
          : h.status === 'lobby'
            ? 0
            : (h.roundInfo?.round ?? 0) + (h.status === 'break' ? 0.5 : 0),
    });
    if (!h.ready) return;
    if (h.status === 'lobby') {
      const host = h.joinUrl.replace(/^https?:\/\//, '').replace(/\/\?code=.*$/, '');
      ui.set({ wall: { kind: 'join', joinLine: `Join at ${host} · code ${h.code}` } });
    } else if (h.status === 'break' && h.board) {
      ui.set({
        wall: {
          kind: 'ranking',
          title: `Round ${h.board.round + 1} results`,
          subtitle: h.board.nextTitle ? `Next up: ${h.board.nextTitle}` : 'Final round next',
          rows: h.board.leaders.map((r) => ({ name: r.name, score: r.score, me: false, delta: r.delta })),
        },
      });
    } else {
      ui.set({
        wall: {
          kind: 'ranking',
          title: h.roundInfo ? `Round ${h.roundInfo.round + 1} · ${h.roundInfo.title}` : 'Live ranking',
          subtitle: `${h.ranking?.finished ?? 0} of ${h.ranking?.playerCount ?? h.players.count} done with this round`,
          rows: (h.ranking?.top5 ?? []).map((r) => ({ ...r, me: false })),
        },
      });
    }
  }, [h.ready, h.status, h.ranking, h.code, h.joinUrl, h.players.count, h.board, h.roundInfo]);

  // Confetti once when the final appears.
  useEffect(() => {
    if (h.status === 'ended' && h.final) useUi.getState().set({ celebrate: performance.now() });
  }, [h.status, h.final]);

  const newGame = async () => {
    useSession.getState().setHost(null);
    useHost.getState().set({
      final: undefined,
      board: undefined,
      roundInfo: undefined,
      ranking: undefined,
      players: { count: 0, names: [] },
    });
    await createRoom();
  };

  return (
    <>
      {h.error && (
        <p
          role="alert"
          className="fixed left-5 top-5 z-[3] m-0 rounded-[14px] bg-bad-tint px-4 py-3 text-[16px] font-semibold text-bad"
        >
          {h.error}
        </p>
      )}
      {!h.ready && !h.error && (
        <p className="glass-card fixed right-5 top-5 z-[2] m-0 p-5 font-semibold">Opening a room…</p>
      )}
      {h.ready && h.status === 'lobby' && (
        <HostCorner
          joinUrl={h.joinUrl}
          code={h.code}
          count={h.players.count}
          names={h.players.names}
          onStart={() => void hostAction(EV.hostStart)}
          busy={h.busy}
        />
      )}
      {h.ready && h.status === 'round' && (
        <HostLive
          ranking={h.ranking}
          roundInfo={h.roundInfo}
          roundStartedAtLocal={h.roundStartedAtLocal}
          onEndRound={() => void hostAction(EV.hostEndRound)}
          onEnd={() => void hostAction(EV.hostEnd)}
          busy={h.busy}
          showTop5={room3d === 'off'}
        />
      )}
      {h.ready && h.status === 'break' && h.board && (
        <HostBreak
          board={h.board}
          onNext={() => void hostAction(EV.hostNextRound)}
          onEnd={() => void hostAction(EV.hostEnd)}
          busy={h.busy}
        />
      )}
      {showIntro && h.roundInfo && <RoundIntro info={h.roundInfo} />}
      {h.ready && h.status === 'ended' && h.final && (
        <HostFinalView final={h.final} onNewGame={() => void newGame()} busy={h.busy} />
      )}
    </>
  );
}
