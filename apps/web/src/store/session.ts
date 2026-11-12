import { create } from 'zustand';
import { load, remove, save } from '../lib/storage';

export type PlayerSession = { code: string; token: string; name: string };
export type HostSession = { code: string; hostToken: string };

const PLAYER_KEY = 'cvr.player';
const HOST_KEY = 'cvr.host';

type SessionState = {
  player: PlayerSession | null;
  host: HostSession | null;
  setPlayer: (s: PlayerSession | null) => void;
  setHost: (s: HostSession | null) => void;
};

export const useSession = create<SessionState>((set) => ({
  player: load<PlayerSession>(PLAYER_KEY),
  host: load<HostSession>(HOST_KEY),
  setPlayer: (player) => {
    if (player) save(PLAYER_KEY, player);
    else remove(PLAYER_KEY);
    set({ player });
  },
  setHost: (host) => {
    if (host) save(HOST_KEY, host);
    else remove(HOST_KEY);
    set({ host });
  },
}));
