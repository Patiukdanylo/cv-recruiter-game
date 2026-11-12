import { create } from 'zustand';
import type { HostFinal, HostState, Ranking, RoomPlayers, RoomStatus } from '@cv/shared';

type HostStore = {
  ready: boolean;
  code: string;
  status: RoomStatus;
  joinUrl: string;
  players: RoomPlayers;
  ranking?: Ranking;
  total: number;
  /** Local Date.now() at which the game started (server clock offset removed). */
  startedAtLocal?: number;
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
  total: 12,
  busy: false,
  set: (patch) => set(patch),
  apply: (s) =>
    set({
      ready: true,
      code: s.code,
      status: s.status,
      joinUrl: s.joinUrl ?? `${window.location.origin}/?code=${s.code}`,
      players: s.players,
      ranking: s.ranking,
      total: s.total,
      startedAtLocal: s.startedAt ? Date.now() - (s.serverNow - s.startedAt) : undefined,
      final: s.final,
      error: undefined,
    }),
}));
