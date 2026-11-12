import { create } from 'zustand';
import type { HostFinal, HostRoundBoard, HostState, Ranking, RoomPlayers, RoomStatus, RoundInfo } from '@cv/shared';

type HostStore = {
  ready: boolean;
  code: string;
  status: RoomStatus;
  joinUrl: string;
  players: RoomPlayers;
  ranking?: Ranking;
  total: number;
  roundInfo?: RoundInfo;
  /** Local Date.now() at which the game / the current round started (server clock offset removed). */
  startedAtLocal?: number;
  roundStartedAtLocal?: number;
  /** Show the big "Round 2" title card until this local time. */
  introUntil: number;
  board?: HostRoundBoard;
  final?: HostFinal;
  error?: string;
  busy: boolean;
  apply: (s: HostState) => void;
  set: (patch: Partial<HostStore>) => void;
};

export const useHost = create<HostStore>((set) => ({
  ready: false,
  code: '',
  status: 'lobby',
  joinUrl: '',
  players: { count: 0, names: [] },
  total: 24,
  introUntil: 0,
  busy: false,
  set: (patch) => set(patch),
  apply: (s) => {
    const local = (t?: number) => (t ? Date.now() - (s.serverNow - t) : undefined);
    set({
      ready: true,
      code: s.code,
      status: s.status,
      joinUrl: s.joinUrl ?? `${window.location.origin}/?code=${s.code}`,
      players: s.players,
      ranking: s.ranking,
      total: s.total,
      roundInfo: s.roundInfo,
      startedAtLocal: local(s.startedAt),
      roundStartedAtLocal: local(s.roundStartedAt),
      board: s.board,
      final: s.final,
      error: undefined,
    });
  },
}));
