import { EV, schemas } from '@cv/shared';
import { GameError } from '../game';
import {
  endGame,
  hostChannel,
  hostState,
  on,
  requireRoom,
  sendRanking,
  roomChannel,
  type Ctx,
  type GameSocket,
} from '../realtime';

export function registerHost(ctx: Ctx, socket: GameSocket) {
  const auth = (code: string, hostToken: string) => {
    const room = requireRoom(ctx, code);
    if (room.hostToken !== hostToken) throw new GameError('You are not the host of this room.');
    socket.data = { role: 'host', code: room.code };
    void socket.join(hostChannel(room.code));
    return room;
  };

  on(ctx, socket, EV.hostCreate, schemas.empty, () => {
    const room = ctx.store.create(ctx.game.content.defaultDeck);
    if (!room) throw new GameError('The server is full. Try again in a few minutes.');
    socket.data = { role: 'host', code: room.code };
    void socket.join(hostChannel(room.code));
    return hostState(ctx, room);
  });

  on(ctx, socket, EV.hostResume, schemas.hostAuth, ({ code, hostToken }) =>
    hostState(ctx, auth(code, hostToken)),
  );

  on(ctx, socket, EV.hostStart, schemas.hostAuth, ({ code, hostToken }) => {
    const room = auth(code, hostToken);
    if (room.status !== 'lobby') throw new GameError('The game has already started.');
    if (room.players.size < 1) throw new GameError('Wait for at least one player.');
    room.status = 'live';
    room.startedAt = ctx.now();
    ctx.io.to(roomChannel(room.code)).emit(EV.gameStarted, { total: room.deck.length });
    sendRanking(ctx, room, true);
    return hostState(ctx, room);
  });

  on(ctx, socket, EV.hostEnd, schemas.hostAuth, ({ code, hostToken }) => {
    const room = auth(code, hostToken);
    endGame(ctx, room);
    return hostState(ctx, room);
  });
}
