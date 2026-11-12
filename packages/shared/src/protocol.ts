import { z } from 'zod';
import type { PublicCard } from './cards';

/** Socket.IO event names (docs/04-architecture.md §4). */
export const EV = {
  hostCreate: 'host:create',
  hostResume: 'host:resume',
  hostStart: 'host:start',
  /** Close the current round now (stragglers' open cards become time-outs). */
  hostEndRound: 'host:endRound',
  /** Start the next round from the break. */
  hostNextRound: 'host:nextRound',
  hostEnd: 'host:end',
  playerJoin: 'player:join',
  playerResume: 'player:resume',
  playerNextCard: 'player:nextCard',
  playerAnswer: 'player:answer',
  playerPowerUp: 'player:powerUp',
  playerResults: 'player:results',
  roomPlayers: 'room:players',
  roundStarted: 'round:started',
  roundEnded: 'round:ended',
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
    /** order cards: row indices in the order the player put them. */
    order: z.array(z.number().int().min(0).max(9)).max(10).optional(),
  }),
  playerPowerUp: z.object({ type: z.enum(['plus5', 'fifty']) }),
};

/** lobby → round → break → round → … → ended */
export type RoomStatus = 'lobby' | 'round' | 'break' | 'ended';
export type PowerUps = { plus5: number; fifty: number };
export type PowerUpType = 'plus5' | 'fifty';

export type AckOk<T> = { ok: true } & T;
export type AckErr = { ok: false; error: string };
export type Ack<T = object> = AckOk<T> | AckErr;

export type RoundInfo = {
  /** 0-based. */
  round: number;
  rounds: number;
  title: string;
  subtitle: string;
  cardsInRound: number;
};

export type CardPayload = {
  card: PublicCard;
  /** Index in the whole deck. */
  index: number;
  total: number;
  /** Index inside the round (0..7). */
  roundIndex: number;
  round: number;
  /** The last card of a round: double points. */
  boss: boolean;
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
  /** order cards: what the player sent and the right order. */
  order?: number[];
  correctOrder?: number[];
  /** count cards: the flagged rows. */
  flags?: number[];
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
  /** Last card of the round. */
  roundLast: boolean;
  /** Last card of the game. */
  last: boolean;
};

export type ResultRow = {
  cardId: string;
  round: number;
  concepts: number[];
  conceptName: string;
  takeaway: string;
  correct: boolean;
  answered: boolean;
  points: number;
};

export type LeaderRow = { name: string; score: number; isMe: boolean; rank: number; delta?: number };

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
  /** Fastest correct answer in ms, if any. */
  fastestMs?: number;
};

export type RankingEntry = { name: string; score: number };
export type Ranking = {
  top5: RankingEntry[];
  /** Players done with the current round. */
  finished: number;
  playerCount: number;
  round: number;
};
export type RoomPlayers = { count: number; names: string[] };

/** A player's view of the break between rounds (also shown while waiting for others). */
export type RoundSummary = {
  round: number;
  rounds: number;
  title: string;
  roundScore: number;
  roundCorrect: number;
  roundTotal: number;
  score: number;
  rank: number;
  /** Positive = climbed this many places this round. */
  delta: number;
  playerCount: number;
  top5: LeaderRow[];
  me?: LeaderRow;
  nextTitle?: string;
};

export type HardestCard = {
  cardId: string;
  candidate: string;
  prompt: string;
  conceptName: string;
  takeaway: string;
  pctCorrect: number;
};

/** The projector's view of the break. */
export type HostRoundBoard = {
  round: number;
  rounds: number;
  title: string;
  nextTitle?: string;
  leaders: (RankingEntry & { rank: number; delta: number })[];
  /** % of answers in this round that were right. */
  accuracy: number;
  hardest?: HardestCard;
  /** The player who climbed most this round. */
  climber?: { name: string; delta: number };
  playerCount: number;
};

export type MostMissed = { concept: number; name: string; pctCorrect: number };
export type HostFinal = {
  podium: RankingEntry[];
  mostMissed: MostMissed[];
  talk: string;
  playerCount: number;
  accuracy: number;
  answers: number;
};

export type PlayerState = {
  status: RoomStatus;
  name: string;
  playerCount: number;
  total: number;
  roundInfo?: RoundInfo;
  score: number;
  streak: number;
  /** One entry per card up to the current one (index = deck index); skipped cards are false. */
  history: boolean[];
  powerUps: PowerUps;
  ranking: Ranking;
  /** The card on screen, not answered yet. */
  current?: CardPayload;
  /** The card just answered, waiting for "Next candidate". */
  lastCard?: CardPayload;
  lastResult?: AnswerResult;
  /** Done with this round (waiting for others, or in the break). */
  summary?: RoundSummary;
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
  roundInfo?: RoundInfo;
  roundStartedAt?: number;
  startedAt?: number;
  serverNow: number;
  board?: HostRoundBoard;
  final?: HostFinal;
};

export type JoinAck = { playerId: string; token: string; status: RoomStatus; playerCount: number };
/** waiting: this round is done for you; the summary arrives with round:ended. */
export type NextCardAck = CardPayload | { done: true } | { waiting: true; summary: RoundSummary };
export type PowerUpAck = { extraMs?: number; removed?: number[]; powerUps: PowerUps };
