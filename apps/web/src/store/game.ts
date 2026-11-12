import { create } from 'zustand';
import {
  EV,
  type AnswerResult,
  type CardPayload,
  type JoinAck,
  type NextCardAck,
  type PlayerState,
  type PowerUpAck,
  type PowerUps,
  type Ranking,
  type Results,
} from '@cv/shared';
import { request } from '../lib/socket';
import { useSession } from './session';

export type Phase = 'connecting' | 'lobby' | 'card' | 'results' | 'lost';

type GameState = {
  phase: Phase;
  name: string;
  playerCount: number;
  total: number;
  score: number;
  streak: number;
  history: boolean[];
  powerUps: PowerUps;
  card?: CardPayload;
  /** performance.now() time at which the current card runs out. */
  deadline: number;
  removed: number[];
  result?: AnswerResult;
  busy: boolean;
  results?: Results;
  ranking?: Ranking;
  /** Plain-words problem shown in the panel. */
  notice?: string;

  applyState: (s: PlayerState) => void;
  join: (code: string, name: string) => Promise<string | null>;
  resume: () => Promise<void>;
  nextCard: () => Promise<void>;
  answer: (choice: number | null) => Promise<void>;
  powerUp: (type: 'plus5' | 'fifty') => Promise<void>;
  loadResults: () => Promise<void>;
  set: (patch: Partial<GameState>) => void;
};

const fresh = {
  phase: 'connecting' as Phase,
  name: '',
  playerCount: 0,
  total: 12,
  score: 0,
  streak: 0,
  history: [] as boolean[],
  powerUps: { plus5: 1, fifty: 1 },
  card: undefined,
  deadline: 0,
  removed: [] as number[],
  result: undefined,
  busy: false,
  results: undefined,
  notice: undefined,
};

const withCard = (card: CardPayload) => ({
  card,
  deadline: performance.now() + card.msLeft,
  removed: card.removed,
  powerUps: card.powerUps,
  result: undefined,
  phase: 'card' as Phase,
});

export const useGame = create<GameState>((set, get) => ({
  ...fresh,
  set: (patch) => set(patch),

  applyState: (s) => {
    const base = {
      name: s.name,
      playerCount: s.playerCount,
      total: s.total,
      score: s.score,
      streak: s.streak,
      history: s.history,
      powerUps: s.powerUps,
      ranking: s.ranking,
      notice: undefined,
    };
    if (s.status === 'ended' && s.results) return set({ ...base, phase: 'results', results: s.results });
    if (s.status === 'lobby') return set({ ...base, phase: 'lobby' });
    if (s.current) return set({ ...base, ...withCard(s.current) });
    if (s.lastCard && s.lastResult)
      return set({ ...base, card: s.lastCard, deadline: 0, removed: [], result: s.lastResult, phase: 'card' });
    set(base);
    if (s.history.length >= s.total) void get().loadResults();
    else void get().nextCard();
  },

  join: async (code, name) => {
    const res = await request<JoinAck & { name: string }>(EV.playerJoin, { code, name });
    if (!res.ok) return res.error;
    useSession.getState().setPlayer({ code: code.toUpperCase(), token: res.token, name: res.name });
    set({ ...fresh, name: res.name, playerCount: res.playerCount, phase: 'connecting' });
    return null;
  },

  resume: async () => {
    const session = useSession.getState().player;
    if (!session) return set({ phase: 'lost', notice: undefined });
    const res = await request<PlayerState>(EV.playerResume, { code: session.code, token: session.token });
    if (!res.ok) {
      if (/server|connection/i.test(res.error)) return set({ notice: res.error });
      useSession.getState().setPlayer(null);
      return set({ ...fresh, phase: 'lost', notice: res.error });
    }
    get().applyState(res);
  },

  nextCard: async () => {
    if (get().busy) return;
    set({ busy: true });
    const res = await request<NextCardAck>(EV.playerNextCard);
    set({ busy: false });
    if (!res.ok) return set({ notice: res.error });
    if ('done' in res) return get().loadResults();
    set({ ...withCard(res), notice: undefined });
  },

  answer: async (choice) => {
    const { card, result, busy } = get();
    if (!card || result || busy) return;
    set({ busy: true });
    const res = await request<{ result: AnswerResult }>(EV.playerAnswer, { cardId: card.card.id, choice });
    set({ busy: false });
    if (!res.ok) {
      // The server already closed this card (e.g. after a reconnect): fetch the real state.
      if (/already answered/.test(res.error)) return get().resume();
      return set({ notice: res.error });
    }
    const r = res.result;
    set((s) => ({
      result: r,
      score: r.score,
      streak: r.streak,
      history: [...s.history, r.correct],
      notice: undefined,
    }));
  },

  powerUp: async (type) => {
    const res = await request<PowerUpAck>(EV.playerPowerUp, { type });
    if (!res.ok) return set({ notice: res.error });
    set((s) => ({
      powerUps: res.powerUps,
      deadline: res.extraMs ? s.deadline + 5000 : s.deadline,
      removed: res.removed ?? s.removed,
      notice: undefined,
    }));
  },

  loadResults: async () => {
    const res = await request<{ results: Results }>(EV.playerResults);
    if (!res.ok) return set({ notice: res.error });
    set({ phase: 'results', results: res.results, result: undefined, card: undefined });
  },
}));
