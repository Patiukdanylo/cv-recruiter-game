import { useEffect } from 'react';
import { EV, type HostFinal, type HostState, type Ranking, type RoomPlayers } from '@cv/shared';
import { HostCorner } from '../components/HostCorner';
import { HostFinalView } from '../components/HostFinalView';
import { HostLive } from '../components/HostLive';
import { request, socket } from '../lib/socket';
import { useHost } from '../store/host';
import { useSession } from '../store/session';
import { useUi } from '../store/ui';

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
    const onEnded = (final: HostFinal) => host().set({ final, status: 'ended' });
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on(EV.roomPlayers, onPlayers);
    socket.on(EV.roomRanking, onRanking);
    socket.on(EV.gameEnded, onEnded);
    if (socket.connected) void resumeOrCreate();
    else socket.connect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off(EV.roomPlayers, onPlayers);
      socket.off(EV.roomRanking, onRanking);
      socket.off(EV.gameEnded, onEnded);
    };
  }, []);

  // Feed the 3D wall screen and the camera.
  useEffect(() => {
    const ui = useUi.getState();
    ui.set({ hostFinal: h.status === 'ended' });
    if (!h.ready) return;
    if (h.status === 'lobby') {
      const host = h.joinUrl.replace(/^https?:\/\//, '').replace(/\/\?code=.*$/, '');
      ui.set({ wall: { kind: 'join', joinLine: `Join at ${host} · code ${h.code}` } });
    } else {
      ui.set({
        wall: {
          kind: 'ranking',
          subtitle: `${h.ranking?.finished ?? 0} of ${h.ranking?.playerCount ?? h.players.count} players finished`,
          rows: (h.ranking?.top5 ?? []).map((r) => ({ ...r, me: false })),
        },
      });
    }
  }, [h.ready, h.status, h.ranking, h.code, h.joinUrl, h.players.count]);

  const newGame = async () => {
    useSession.getState().setHost(null);
    useHost.getState().set({ final: undefined, ranking: undefined, players: { count: 0, names: [] } });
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
      {h.ready && h.status === 'live' && (
        <HostLive
          ranking={h.ranking}
          startedAtLocal={h.startedAtLocal}
          onEnd={() => void hostAction(EV.hostEnd)}
          busy={h.busy}
          showTop5={room3d === 'off'}
        />
      )}
      {h.ready && h.status === 'ended' && h.final && (
        <HostFinalView final={h.final} onNewGame={() => void newGame()} busy={h.busy} />
      )}
    </>
  );
}
