import { EV, LIMITS, schemas } from '@cv/shared';
import { GameError, STRAGGLER_GRACE_MS } from '../game';
import { checkName } from '../names';
import type { Player, Room } from '../rooms';
import {
  maybeFinishRound,
  on,
  requireRoom,
  roomChannel,
  sendPlayers,
  sendRanking,
  sendTable,
  type Ctx,
  type GameSocket,
} from '../realtime';

export function registerPlayer(ctx: Ctx, socket: GameSocket) {
  const attach = (room: Room, player: Player) => {
    player.socketId = socket.id;
    player.connected = true;
    player.disconnectedAt = undefined;
    socket.data = { role: 'player', code: room.code, playerId: player.id };
    void socket.join(roomChannel(room.code));
  };

  const me = (): { room: Room; player: Player } => {
    const { code, playerId } = socket.data;
    const room = code ? ctx.store.get(code) : undefined;
    const player = playerId ? room?.players.get(playerId) : undefined;
    if (!room || !player) throw new GameError('You are not in a game. Join again with the room code.');
    return { room, player };
  };

  on(ctx, socket, EV.playerJoin, schemas.playerJoin, ({ code, name }) => {
    const room = requireRoom(ctx, code);
    if (room.status === 'ended') throw new GameError('This game has ended. Ask your teacher for the new code.');
    if (room.players.size >= LIMITS.playersPerRoom)
      throw new GameError(`This room is full (${LIMITS.playersPerRoom} players). Ask your teacher.`);
    const checked = checkName(name);
    if (!checked.ok) throw new GameError(checked.error);
    const taken = [...room.players.values()].some(
      (p) => p.name.toLowerCase() === checked.name.toLowerCase(),
    );
    if (taken) throw new GameError('That name is taken in this room. Add your last initial.');

    const player = ctx.store.addPlayer(room, checked.name);
    ctx.game.placeLateJoiner(room, player);
    attach(room, player);
    sendPlayers(ctx, room);
    sendTable(ctx, room);
    if (room.status !== 'lobby') sendRanking(ctx, room);
    return {
      playerId: player.id,
      token: player.token,
      name: player.name,
      status: room.status,
      playerCount: room.players.size,
      seat: player.seat,
    };
  });

  on(ctx, socket, EV.playerResume, schemas.playerResume, ({ code, token }) => {
    const room = requireRoom(ctx, code);
    const player = ctx.store.findPlayerByToken(room, token);
    if (!player) throw new GameError('We lost your seat in this game. Join again with the room code.');
    attach(room, player);
    sendTable(ctx, room);
    return { ...ctx.game.playerState(room, player, ctx.now()), table: ctx.game.table(room) };
  });

  on(ctx, socket, EV.playerAvatar, schemas.playerAvatar, ({ avatar, sit }) => {
    const { room, player } = me();
    ctx.game.setAvatar(room, player, avatar, sit);
    sendTable(ctx, room);
    return { avatar: player.avatar, seated: player.seated };
  });

  on(ctx, socket, EV.playerPhoto, schemas.playerPhoto, ({ photo }) => {
    const { room, player } = me();
    ctx.game.setPhoto(room, player, photo);
    return { hasPhoto: !!player.photo };
  });

  on(ctx, socket, EV.playerNextCard, schemas.empty, () => {
    const { room, player } = me();
    const next = ctx.game.nextCard(room, player, ctx.now());
    // An auto-closed time-out may have been this player's last card of the round.
    if ('waiting' in next) maybeFinishRound(ctx, room);
    sendTable(ctx, room);
    return next;
  });

  on(ctx, socket, EV.playerAnswer, schemas.playerAnswer, ({ cardId, choice, order }) => {
    const { room, player } = me();
    const result = ctx.game.answer(room, player, cardId, choice, order, ctx.now());
    sendRanking(ctx, room);
    sendTable(ctx, room);
    // After the ack, so the last player sees their feedback before the summary arrives.
    if (result.roundLast) setTimeout(() => maybeFinishRound(ctx, room), 0);
    return { result };
  });

  on(ctx, socket, EV.playerPowerUp, schemas.playerPowerUp, ({ type }) => {
    const { room, player } = me();
    return ctx.game.powerUp(room, player, type, ctx.now());
  });

  on(ctx, socket, EV.playerResults, schemas.empty, () => {
    const { room, player } = me();
    if (room.status !== 'ended' && player.cardIndex < room.deck.length)
      throw new GameError('Finish your cards first.');
    return { results: ctx.game.results(room, player) };
  });

  socket.on('disconnect', () => {
    const { code, playerId } = socket.data;
    const player = playerId && code ? ctx.store.get(code)?.players.get(playerId) : undefined;
    if (!player || player.socketId !== socket.id) return;
    player.connected = false;
    player.disconnectedAt = ctx.now();
    const room = ctx.store.get(code!)!;
    sendTable(ctx, room);
    // A player who left for good shouldn't hold up the round.
    setTimeout(() => maybeFinishRound(ctx, room), STRAGGLER_GRACE_MS + 100).unref?.();
  });
}
