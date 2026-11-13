import { z } from 'zod';
import { avatarSchema, type Avatar } from './avatar';
import type { PublicCard } from './cards';
import { PHOTO_MAX_CHARS } from './config';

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
  /** Lobby: save the character; sit = walk to your seat. */
  playerAvatar: 'player:avatar',
  /** Lobby: the opt-in badge photo (null deletes it). */
  playerPhoto: 'player:photo',
  /** Seats, characters and what is on each laptop screen, for the 3D table. */
  roomTable: 'room:table',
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
  playerAvatar: z.object({ avatar: avatarSchema, sit: z.boolean() }),
  playerPhoto: z.object({
    photo: z
      .string()
      .max(PHOTO_MAX_CHARS)
      .regex(/^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/)
      .nullable(),
  }),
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
  /** Deck index of the round's first card. */
  startIndex: number;
  /** What the boss says when he walks in. */
  boss: string[];
};

/** The face pasted on a hire card: a classmate's opt-in badge photo, or their character. */
export type CandidateFace = { photo?: string; avatar: Avatar };

/** What a laptop screen at the table shows (neighbours can peek). */
export type DeskState = {
  cardIndex: number;
  state: 'idle' | 'thinking' | 'answered';
  /** The option picked on the current card, once answered (null: timed out or an order card). */
  pick?: number | null;
};

export type Seat = {
  seat: number;
  name: string;
  avatar: Avatar;
  /** Walked to the table (players still in the wardrobe are standing at the door). */
  seated: boolean;
  score: number;
  streak: number;
  connected: boolean;
  desk: DeskState;
};
export type Table = { seats: Seat[] };

export type CardPayload = {
  card: PublicCard;
  /** Index in the whole deck. */
  index: number;
  total: number;
  /** Index inside the round (0..roundSize-1). */
  roundIndex: number;
  roundSize: number;
  round: number;
  /** hire cards only. */
  face?: CandidateFace;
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

export type LeaderRow = { name: string; score: number; isMe: boolean; rank: number; delta?: number; avatar?: Avatar };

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

export type RankingEntry = { name: string; score: number; avatar?: Avatar };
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
  /** Ranked now, with where each player stood when the round started (for the overtaking animation). */
  leaders: (RankingEntry & { rank: number; delta: number; prevScore: number; prevRank: number; streak: number })[];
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
  seat: number;
  avatar: Avatar;
  seated: boolean;
  hasPhoto: boolean;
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
  table?: Table;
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
  table: Table;
};

export type JoinAck = { playerId: string; token: string; status: RoomStatus; playerCount: number; seat: number };
/** waiting: this round is done for you; the summary arrives with round:ended. */
export type NextCardAck = CardPayload | { done: true } | { waiting: true; summary: RoundSummary };
export type PowerUpAck = { extraMs?: number; removed?: number[]; powerUps: PowerUps };
