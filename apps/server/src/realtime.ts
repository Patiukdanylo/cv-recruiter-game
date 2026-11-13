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

/** Player list to the host (names) and count to players, batched during a join burst. */
export function sendPlayers(ctx: Ctx, room: Room) {
  const emit = () => {
    room.playersBroadcast.timer = undefined;
    room.playersBroadcast.lastSentAt = Date.now();
    const players = ctx.game.roomPlayers(room);
    ctx.io.to(hostChannel(room.code)).emit(EV.roomPlayers, players);
    ctx.io.to(roomChannel(room.code)).emit(EV.roomPlayers, { count: players.count, names: [] });
  };
  if (room.playersBroadcast.timer) return;
  const wait = LIMITS.playersIntervalMs - (Date.now() - room.playersBroadcast.lastSentAt);
  if (wait <= 0) emit();
  else room.playersBroadcast.timer = setTimeout(emit, wait);
}

/** Seats, characters and laptop screens for the 3D table, to everyone, at most every 300 ms. */
export function sendTable(ctx: Ctx, room: Room) {
  const emit = () => {
    room.tableBroadcast.timer = undefined;
    room.tableBroadcast.lastSentAt = Date.now();
    ctx.io.to(roomChannel(room.code)).to(hostChannel(room.code)).emit(EV.roomTable, ctx.game.table(room));
  };
  if (room.tableBroadcast.timer) return;
  const wait = TABLE_INTERVAL_MS - (Date.now() - room.tableBroadcast.lastSentAt);
  if (wait <= 0) emit();
  else room.tableBroadcast.timer = setTimeout(emit, wait);
}
const TABLE_INTERVAL_MS = 300;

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

function emitGameEnded(ctx: Ctx, room: Room) {
  for (const p of room.players.values()) {
    if (p.socketId) ctx.io.to(p.socketId).emit(EV.gameEnded, { results: ctx.game.results(room, p) });
  }
  ctx.io.to(hostChannel(room.code)).emit(EV.gameEnded, ctx.game.hostFinal(room));
  sendRanking(ctx, room, true);
  sendTable(ctx, room);
}

/** The host ends the whole game now. */
export function endGame(ctx: Ctx, room: Room) {
  if (room.status === 'ended') return;
  ctx.game.end(room, ctx.now());
  emitGameEnded(ctx, room);
}

/** Closes the current round: a summary to each player and the board to the host, or the final after round 3. */
export function finishRound(ctx: Ctx, room: Room) {
  if (room.status !== 'round') return;
  const over = ctx.game.closeRound(room, ctx.now());
  if (over) return emitGameEnded(ctx, room);
  for (const p of room.players.values()) {
    if (p.socketId) ctx.io.to(p.socketId).emit(EV.roundEnded, { summary: ctx.game.summary(room, p) });
  }
  ctx.io.to(hostChannel(room.code)).emit(EV.roundEnded, { board: ctx.game.board(room), state: hostState(ctx, room) });
  sendRanking(ctx, room, true);
  sendTable(ctx, room);
}

/** Ends the round as soon as nobody is still playing it. */
export function maybeFinishRound(ctx: Ctx, room: Room) {
  if (ctx.game.allRoundDone(room, ctx.now())) finishRound(ctx, room);
}

export function announceRound(ctx: Ctx, room: Room) {
  const payload = { roundInfo: ctx.game.roundInfo(room.round), startedAt: room.roundStartedAt };
  ctx.io.to(roomChannel(room.code)).to(hostChannel(room.code)).emit(EV.roundStarted, payload);
  sendRanking(ctx, room, true);
  sendTable(ctx, room);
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
    roundInfo: room.status === 'lobby' ? undefined : ctx.game.roundInfo(room.round),
    roundStartedAt: room.roundStartedAt,
    startedAt: room.startedAt,
    serverNow: ctx.now(),
    board: room.status === 'break' ? ctx.game.board(room) : undefined,
    final: room.status === 'ended' ? ctx.game.hostFinal(room) : undefined,
    table: ctx.game.table(room),
  };
}
