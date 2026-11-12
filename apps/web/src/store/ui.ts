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
  set: (patch) => set(patch),
}));
