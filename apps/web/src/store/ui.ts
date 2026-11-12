import { create } from 'zustand';

export type Tier = 'high' | 'medium' | 'low';

export type WallRow = { name: string; score: number; me: boolean; delta?: number };
/** What the wall screen in the 3D room shows. */
export type WallData =
  | { kind: 'join'; joinLine: string }
  | { kind: 'ranking'; title?: string; subtitle: string; rows: WallRow[] };

type UiState = {
  panelHidden: boolean;
  /** 'off' when WebGL is missing, failed, or too slow: the CSS gradient shows instead. */
  room3d: 'on' | 'off';
  tier: Tier;
  role: 'player' | 'host';
  hostFinal: boolean;
  connection: 'online' | 'reconnecting';
  wall: WallData;
  /** Time of day in the room: 0 morning, 1 sunset, 2 dusk (fractions blend). */
  mood: number;
  /** Where the camera looks: the meeting table, or the wall screen (host lobby and breaks). */
  focus: 'room' | 'wall';
  /** Last answer, for a green/red glow in the room. */
  flash?: { ok: boolean; at: number };
  /** Set to a new value to drop confetti. */
  celebrate: number;
  set: (patch: Partial<Omit<UiState, 'set'>>) => void;
};

export const useUi = create<UiState>((set) => ({
  panelHidden: false,
  room3d: 'on',
  tier: typeof window !== 'undefined' && window.innerWidth <= 760 ? 'medium' : 'high',
  role: 'player',
  hostFinal: false,
  connection: 'online',
  wall: { kind: 'ranking', subtitle: 'Waiting for candidates', rows: [] },
  mood: 0,
  focus: 'room',
  celebrate: 0,
  set: (patch) => set(patch),
}));

// Dev only: lets screenshot scripts set the mood / focus without playing a game.
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __ui: typeof useUi }).__ui = useUi;
