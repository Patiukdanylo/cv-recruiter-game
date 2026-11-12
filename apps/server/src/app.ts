import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';

const webDist = fileURLToPath(new URL('../../web/dist', import.meta.url));

export function createApp() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer);

  app.get('/health', (_req, res) => {
    res.json({ ok: true, rooms: 0 });
  });

  if (process.env.NODE_ENV === 'production' && existsSync(webDist)) {
    app.use(express.static(webDist));
    // Client routes (/play, /host) fall back to the SPA.
    app.get('*', (_req, res) => res.sendFile('index.html', { root: webDist }));
  }

  return { app, httpServer, io };
}
