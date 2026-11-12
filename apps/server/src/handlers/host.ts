import { EV, deckOf, schemas } from '@cv/shared';
import { GameError } from '../game';
import {
  announceRound,
  endGame,
  finishRound,
  hostChannel,
  hostState,
  on,
  requireRoom,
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
    const room = ctx.store.create(deckOf(ctx.game.content));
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
    ctx.game.start(room, ctx.now());
    announceRound(ctx, room);
    return hostState(ctx, room);
  });

  on(ctx, socket, EV.hostEndRound, schemas.hostAuth, ({ code, hostToken }) => {
    const room = auth(code, hostToken);
    if (room.status !== 'round') throw new GameError('No round is running.');
    finishRound(ctx, room);
    return hostState(ctx, room);
  });

  on(ctx, socket, EV.hostNextRound, schemas.hostAuth, ({ code, hostToken }) => {
    const room = auth(code, hostToken);
    ctx.game.nextRound(room, ctx.now());
    announceRound(ctx, room);
    return hostState(ctx, room);
  });

  on(ctx, socket, EV.hostEnd, schemas.hostAuth, ({ code, hostToken }) => {
    const room = auth(code, hostToken);
    endGame(ctx, room);
    return hostState(ctx, room);
  });
}
