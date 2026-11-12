import { z } from 'zod';
import type { PublicCard } from './cards';

/** Socket.IO event names (docs/04-architecture.md §4). */
export const EV = {
  hostCreate: 'host:create',
  hostResume: 'host:resume',
  hostStart: 'host:start',
  hostEnd: 'host:end',
  playerJoin: 'player:join',
  playerResume: 'player:resume',
  playerNextCard: 'player:nextCard',
  playerAnswer: 'player:answer',
  playerPowerUp: 'player:powerUp',
  playerResults: 'player:results',
  roomPlayers: 'room:players',
  gameStarted: 'game:started',
  roomRanking: 'room:ranking',
  gameEnded: 'game:ended',
  error: 'error',
} as const;

const roomCode = z.string().trim().toUpperCase().length(4);
const token = z.string().min(10).max(64);

export const schemas = {
  empty: z.object({}).strip(),
  hostAuth: z.object({ code: roomCode, hostToken: token }),
  playerJoin: z.object({ code: roomCode, name: z.string().max(60) }),
  playerResume: z.object({ code: roomCode, token }),
  playerAnswer: z.object({
    cardId: z.string().max(80),
    choice: z.number().int().min(0).max(200).nullable(),
  }),
  playerPowerUp: z.object({ type: z.enum(['plus5', 'fifty']) }),
};

export type RoomStatus = 'lobby' | 'live' | 'ended';
export type PowerUps = { plus5: number; fifty: number };
export type PowerUpType = 'plus5' | 'fifty';

export type AckOk<T> = { ok: true } & T;
export type AckErr = { ok: false; error: string };
export type Ack<T = object> = AckOk<T> | AckErr;

export type CardPayload = {
  card: PublicCard;
  index: number;
  total: number;
  timeLimitMs: number;
  /** Server-measured time left when this payload was sent. */
  msLeft: number;
  extraMs: number;
  removed: number[];
  powerUps: PowerUps;
};

export type AnswerResult = {
  cardId: string;
  choice: number | null;
  correct: boolean;
  correctChoice: number;
  points: number;
  streak: number;
  score: number;
  takeaway: string;
  concepts: number[];
  /** Concept names, for display ("Tailoring for each application"). */
  conceptName: string;
  timedOut: boolean;
  /** tapWord only: the corrected word. */
  fix?: string;
  last: boolean;
};

export type ResultRow = {
  cardId: string;
  concepts: number[];
  conceptName: string;
  takeaway: string;
  correct: boolean;
  answered: boolean;
  points: number;
};

export type LeaderRow = { name: string; score: number; isMe: boolean; rank: number };

export type Results = {
  score: number;
  correctCount: number;
  total: number;
  bestStreak: number;
  rank: number;
  playerCount: number;
  rows: ResultRow[];
  missedConcepts: string[];
  top5: LeaderRow[];
  /** Set when the player is not in the top 5. */
  me?: LeaderRow;
  talk: string;
};

export type RankingEntry = { name: string; score: number };
export type Ranking = { top5: RankingEntry[]; finished: number; playerCount: number };
export type RoomPlayers = { count: number; names: string[] };

export type MostMissed = { concept: number; name: string; pctCorrect: number };
export type HostFinal = {
  podium: RankingEntry[];
  mostMissed: MostMissed[];
  talk: string;
  playerCount: number;
};

export type PlayerState = {
  status: RoomStatus;
  name: string;
  playerCount: number;
  total: number;
  score: number;
  streak: number;
  /** One entry per answered card: correct or not. */
  history: boolean[];
  powerUps: PowerUps;
  ranking: Ranking;
  /** The card on screen, not answered yet. */
  current?: CardPayload;
  /** The card just answered, waiting for "Next candidate". */
  lastCard?: CardPayload;
  lastResult?: AnswerResult;
  results?: Results;
};

export type HostState = {
  code: string;
  hostToken: string;
  status: RoomStatus;
  joinUrl: string | null;
  players: RoomPlayers;
  ranking: Ranking;
  total: number;
  startedAt?: number;
  serverNow: number;
  final?: HostFinal;
};

export type JoinAck = { playerId: string; token: string; status: RoomStatus; playerCount: number };
export type NextCardAck = CardPayload | { done: true };
export type PowerUpAck = { extraMs?: number; removed?: number[]; powerUps: PowerUps };
