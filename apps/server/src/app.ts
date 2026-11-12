import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import express from 'express';
import { Server } from 'socket.io';
import { LIMITS, type CardFile } from '@cv/shared';
import { Game } from './game';
import { registerHost } from './handlers/host';
import { registerPlayer } from './handlers/player';
import type { Ctx, GameSocket } from './realtime';
import { RoomStore, type Clock } from './rooms';

const webDist = fileURLToPath(new URL('../../web/dist', import.meta.url));

export type AppOptions = {
  content: CardFile;
  now?: Clock;
  random?: () => number;
  publicUrl?: string;
  rateLimit?: number;
};

export function createApp({
  content,
  now = Date.now,
  random,
  publicUrl,
  rateLimit = LIMITS.eventsPerSecond,
}: AppOptions) {
  const app = express();
  app.disable('x-powered-by');
  app.use(compression());
  const httpServer = createServer(app);
  const io = new Server(httpServer, { serveClient: false });
  const store = new RoomStore(now);
  const ctx: Ctx = { io, store, game: new Game(content, random), now, publicUrl, rateLimit };

  io.on('connection', (socket) => {
    registerHost(ctx, socket as GameSocket);
    registerPlayer(ctx, socket as GameSocket);
  });

  app.get('/health', (_req, res) => {
    res.json({ ok: true, rooms: store.size, memMb: Math.round(process.memoryUsage().rss / 1e6) });
  });

  if (process.env.NODE_ENV === 'production' && existsSync(webDist)) {
    // Hashed bundles never change; index.html must always be fresh.
    app.use('/assets', express.static(`${webDist}/assets`, { immutable: true, maxAge: '1y' }));
    app.use(express.static(webDist, { index: false, maxAge: '1h' }));
    // Client routes (/, /play, /host) fall back to the SPA.
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile('index.html', { root: webDist });
    });
  }

  const close = () => {
    store.stop();
    io.close();
  };
  return { app, httpServer, io, store, close };
}
