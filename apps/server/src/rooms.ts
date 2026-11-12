import { customAlphabet, nanoid } from 'nanoid';
import { CODE_ALPHABET, CODE_LENGTH, LIMITS, POWER_UPS, type RoomStatus } from '@cv/shared';

export type Clock = () => number;

export type Answer = {
  cardId: string;
  choice: number | null;
  correct: boolean;
  points: number;
  msTaken: number;
  timedOut: boolean;
};

export type Current = { cardId: string; sentAt: number; extraMs: number; removed: number[] };

export type Player = {
  id: string;
  token: string;
  name: string;
  socketId?: string;
  connected: boolean;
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
  createdAt: number;
  lastEventAt: number;
  startedAt?: number;
  endedAt?: number;
  players: Map<string, Player>;
  ranking: { timer?: ReturnType<typeof setTimeout>; lastSentAt: number };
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
      createdAt: t,
      lastEventAt: t,
      players: new Map(),
      ranking: { lastSentAt: 0 },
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
    for (const room of this.rooms.values()) clearTimeout(room.ranking.timer);
  }
}
