import type { Server, Socket } from 'socket.io';
import type { ZodType } from 'zod';
import { EV, LIMITS, type Ack, type HostState } from '@cv/shared';
import { Game, GameError } from './game';
import type { Clock, Room, RoomStore } from './rooms';

export type SocketData = { role?: 'host' | 'player'; code?: string; playerId?: string };
export type GameSocket = Socket<Record<string, never>, Record<string, never>, Record<string, never>, SocketData>;

export type Ctx = {
  io: Server;
  store: RoomStore;
  game: Game;
  now: Clock;
  publicUrl?: string;
  /** Events per second per socket (docs: 10). */
  rateLimit: number;
};

export const roomChannel = (code: string) => `room:${code}`;
export const hostChannel = (code: string) => `host:${code}`;

type AckFn = (res: Ack<object>) => void;

/** Registers one event: rate limit, zod validation, readable errors in the ack. */
export function on<S extends ZodType>(
  ctx: Ctx,
  socket: Socket,
  event: string,
  schema: S,
  fn: (payload: S['_output']) => object | Promise<object>,
) {
  socket.on(event, async (raw: unknown, ack?: unknown) => {
    const reply: AckFn = typeof ack === 'function' ? (ack as AckFn) : () => {};
    if (!allow(socket, ctx.rateLimit)) return reply({ ok: false, error: 'Slow down a little and try again.' });
    const parsed = schema.safeParse(raw ?? {});
    if (!parsed.success) {
      socket.emit(EV.error, { event, error: 'Invalid request.' });
      return reply({ ok: false, error: 'Invalid request.' });
    }
    try {
      reply({ ok: true, ...(await fn(parsed.data)) });
    } catch (err) {
      if (err instanceof GameError) return reply({ ok: false, error: err.message });
      console.error(`[${event}]`, err);
      reply({ ok: false, error: 'Something went wrong on the server. Try again.' });
    }
  });
}

const buckets = new WeakMap<Socket, { windowStart: number; count: number }>();
function allow(socket: Socket, limit: number): boolean {
  const t = Date.now();
  const b = buckets.get(socket) ?? { windowStart: t, count: 0 };
  if (t - b.windowStart >= 1000) {
    b.windowStart = t;
    b.count = 0;
  }
  b.count += 1;
  buckets.set(socket, b);
  return b.count <= limit;
}

export function requireRoom(ctx: Ctx, code: string): Room {
  const room = ctx.store.get(code);
  if (!room) throw new GameError('No room with this code. Check the projector.');
  return room;
}

export function sendPlayers(ctx: Ctx, room: Room) {
  const players = ctx.game.roomPlayers(room);
  ctx.io.to(hostChannel(room.code)).emit(EV.roomPlayers, players);
  ctx.io.to(roomChannel(room.code)).emit(EV.roomPlayers, { count: players.count, names: [] });
}

/** Ranking broadcast to players and host, at most once per second per room. */
export function sendRanking(ctx: Ctx, room: Room, force = false) {
  const emit = () => {
    room.ranking.timer = undefined;
    room.ranking.lastSentAt = Date.now();
    const ranking = ctx.game.ranking(room);
    ctx.io.to(roomChannel(room.code)).to(hostChannel(room.code)).emit(EV.roomRanking, ranking);
  };
  if (force) {
    clearTimeout(room.ranking.timer);
    return emit();
  }
  if (room.ranking.timer) return;
  const wait = LIMITS.rankingIntervalMs - (Date.now() - room.ranking.lastSentAt);
  if (wait <= 0) emit();
  else room.ranking.timer = setTimeout(emit, wait);
}

export function endGame(ctx: Ctx, room: Room) {
  if (room.status === 'ended') return;
  ctx.game.end(room, ctx.now());
  for (const p of room.players.values()) {
    if (p.socketId) ctx.io.to(p.socketId).emit(EV.gameEnded, { results: ctx.game.results(room, p) });
  }
  ctx.io.to(hostChannel(room.code)).emit(EV.gameEnded, ctx.game.hostFinal(room));
  sendRanking(ctx, room, true);
}

export function hostState(ctx: Ctx, room: Room): HostState {
  return {
    code: room.code,
    hostToken: room.hostToken,
    status: room.status,
    joinUrl: ctx.publicUrl ? `${ctx.publicUrl.replace(/\/$/, '')}/?code=${room.code}` : null,
    players: ctx.game.roomPlayers(room),
    ranking: ctx.game.ranking(room),
    total: room.deck.length,
    startedAt: room.startedAt,
    serverNow: ctx.now(),
    final: room.status === 'ended' ? ctx.game.hostFinal(room) : undefined,
  };
}
