import { customAlphabet, nanoid } from 'nanoid';
import { CODE_ALPHABET, CODE_LENGTH, DEFAULT_AVATAR, LIMITS, POWER_UPS, type Avatar, type RoomStatus } from '@cv/shared';

export type Clock = () => number;

export type Answer = {
  cardId: string;
  round: number;
  choice: number | null;
  order?: number[];
  /** Not played: the round closed before the player got to this card. */
  skipped?: boolean;
  correct: boolean;
  points: number;
  msTaken: number;
  timedOut: boolean;
};

export type Current = {
  cardId: string;
  sentAt: number;
  extraMs: number;
  removed: number[];
  /** hire cards: whose face is on the CV (a player id). */
  faceOf?: string;
};

export type Player = {
  id: string;
  token: string;
  name: string;
  /** Place at the table (0-based, stable for the whole game). */
  seat: number;
  avatar: Avatar;
  seated: boolean;
  /** Opt-in badge photo (JPEG data URL). Memory only; deleted when the game ends. */
  photo?: string;
  /** Faces already shown to this player on hire cards (so the same friend doesn't come up twice). */
  facesSeen: string[];
  socketId?: string;
  connected: boolean;
  disconnectedAt?: number;
  /** Next card to play (0..deck.length). */
  cardIndex: number;
  current?: Current;
  /** True between answering and asking for the next card (feedback sheet is open). */
  awaitingNext: boolean;
  answers: Answer[];
  score: number;
  streak: number;
  bestStreak: number;
  powerUps: { plus5: number; fifty: number };
  joinedAt: number;
  finishedAt?: number;
};

export type Room = {
  code: string;
  hostToken: string;
  status: RoomStatus;
  deck: string[];
  /** Current round (0-based); meaningful once the game has started. */
  round: number;
  roundStartedAt?: number;
  /** Ranks at the start of the current round, for "▲ 3" on the leaderboard. */
  roundRanks: Map<string, number>;
  /** Scores at the start of the current round, for the overtaking animation. */
  roundScores: Map<string, number>;
  createdAt: number;
  lastEventAt: number;
  startedAt?: number;
  endedAt?: number;
  players: Map<string, Player>;
  ranking: { timer?: ReturnType<typeof setTimeout>; lastSentAt: number };
  playersBroadcast: { timer?: ReturnType<typeof setTimeout>; lastSentAt: number };
  tableBroadcast: { timer?: ReturnType<typeof setTimeout>; lastSentAt: number };
};

const makeCode = customAlphabet(CODE_ALPHABET, CODE_LENGTH);

export class RoomStore {
  private rooms = new Map<string, Room>();
  private sweeper?: ReturnType<typeof setInterval>;

  constructor(private now: Clock) {}

  get size() {
    return this.rooms.size;
  }

  create(deck: string[]): Room | null {
    if (this.rooms.size >= LIMITS.rooms) this.sweep();
    if (this.rooms.size >= LIMITS.rooms) return null;
    let code = makeCode();
    while (this.rooms.has(code)) code = makeCode();
    const t = this.now();
    const room: Room = {
      code,
      hostToken: nanoid(24),
      status: 'lobby',
      deck: [...deck],
      round: 0,
      roundRanks: new Map(),
      roundScores: new Map(),
      createdAt: t,
      lastEventAt: t,
      players: new Map(),
      ranking: { lastSentAt: 0 },
      playersBroadcast: { lastSentAt: 0 },
      tableBroadcast: { lastSentAt: 0 },
    };
    this.rooms.set(code, room);
    return room;
  }

  get(code: string): Room | undefined {
    const room = this.rooms.get(code.trim().toUpperCase());
    if (room) room.lastEventAt = this.now();
    return room;
  }

  addPlayer(room: Room, name: string): Player {
    const player: Player = {
      id: nanoid(10),
      token: nanoid(24),
      name,
      seat: this.freeSeat(room),
      avatar: { ...DEFAULT_AVATAR },
      seated: false,
      facesSeen: [],
      connected: false,
      cardIndex: 0,
      awaitingNext: false,
      answers: [],
      score: 0,
      streak: 0,
      bestStreak: 0,
      powerUps: { ...POWER_UPS },
      joinedAt: this.now(),
    };
    room.players.set(player.id, player);
    return player;
  }

  /** Lowest seat number nobody has. */
  private freeSeat(room: Room): number {
    const taken = new Set([...room.players.values()].map((p) => p.seat));
    let seat = 0;
    while (taken.has(seat)) seat += 1;
    return seat;
  }

  findPlayerByToken(room: Room, token: string): Player | undefined {
    for (const p of room.players.values()) if (p.token === token) return p;
    return undefined;
  }

  /** Deletes rooms 2 h after creation or 30 min after their last event. */
  sweep() {
    const t = this.now();
    for (const [code, room] of this.rooms) {
      if (t - room.createdAt > LIMITS.roomMaxAgeMs || t - room.lastEventAt > LIMITS.roomIdleMs) {
        clearTimeout(room.ranking.timer);
        clearTimeout(room.playersBroadcast.timer);
        clearTimeout(room.tableBroadcast.timer);
        this.rooms.delete(code);
      }
    }
  }

  startSweeping(everyMs = 60_000) {
    this.sweeper = setInterval(() => this.sweep(), everyMs);
    this.sweeper.unref?.();
  }

  stop() {
    clearInterval(this.sweeper);
    for (const room of this.rooms.values()) {
      clearTimeout(room.ranking.timer);
      clearTimeout(room.playersBroadcast.timer);
      clearTimeout(room.tableBroadcast.timer);
    }
  }
}
