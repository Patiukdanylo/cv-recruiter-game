import { create } from 'zustand';
import type { Avatar, Table } from '@cv/shared';

export type Tier = 'high' | 'medium' | 'low';

export type WallRow = { name: string; score: number; me: boolean; delta?: number; avatar?: Avatar };
/** What the hanging screens above the table show. */
export type WallData =
  | { kind: 'join'; joinLine: string; code: string }
  | { kind: 'ranking'; title?: string; subtitle: string; rows: WallRow[] };

/**
 * Camera: overview (projector, orbiting the table), wardrobe (player lobby, looking at your own character),
 * seat (first person at your place at the table).
 */
export type CamMode = 'overview' | 'wardrobe' | 'seat';
/** Where a seated player looks: own laptop, a neighbour's laptop, the board above the table. */
export type Look = 'laptop' | 'left' | 'right' | 'board';

/** Boss walks in and talks (round start), or the top 3 jump onto the podium (game end). */
export type Cutscene =
  | { kind: 'boss'; lines: string[]; title: string; round: number; at: number }
  | { kind: 'podium'; names: string[]; at: number };

type UiState = {
  panelHidden: boolean;
  /** 'off' when WebGL is missing, failed, or too slow: the CSS gradient shows instead. */
  room3d: 'on' | 'off';
  tier: Tier;
  role: 'player' | 'host';
  hostFinal: boolean;
  connection: 'online' | 'reconnecting';
  wall: WallData;
  /** Time of day in the room: 0 morning, 1 sunset, 2 night (fractions blend). */
  mood: number;
  cam: CamMode;
  look: Look;
  /** Everyone at the table (from room:table). */
  table?: Table;
  /** This player's seat and character as being edited right now (shown live before it is saved). */
  mySeat: number | null;
  myAvatar?: Avatar;
  cutscene: Cutscene | null;
  /** Last answer, for a green/red glow in the room. */
  flash?: { ok: boolean; at: number };
  /** Set to a new value to drop confetti. */
  celebrate: number;
  muted: boolean;
  set: (patch: Partial<Omit<UiState, 'set'>>) => void;
};

const storedMute = () => {
  try {
    return localStorage.getItem('cv-muted') === '1';
  } catch {
    return false;
  }
};

export const useUi = create<UiState>((set) => ({
  panelHidden: false,
  // Only the host sees the 3D hall; a player's first page load is already flat (RoleSync covers in-app navigation).
  room3d: typeof window !== 'undefined' && window.location.pathname.startsWith('/host') ? 'on' : 'off',
  tier: typeof window !== 'undefined' && window.innerWidth <= 760 ? 'medium' : 'high',
  role: 'player',
  hostFinal: false,
  connection: 'online',
  wall: { kind: 'ranking', subtitle: 'Waiting for candidates', rows: [] },
  mood: 0,
  cam: 'overview',
  look: 'laptop',
  table: undefined,
  mySeat: null,
  myAvatar: undefined,
  cutscene: null,
  celebrate: 0,
  muted: typeof window !== 'undefined' ? storedMute() : false,
  set: (patch) => set(patch),
}));

// Dev only: lets screenshot scripts set the mood / camera without playing a game.
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __ui: typeof useUi }).__ui = useUi;
