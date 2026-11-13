import { networkInterfaces } from 'node:os';
import { createApp } from './app';
import { loadContent } from './content';

/** In dev, phones on the same Wi-Fi reach Vite on the laptop's LAN address. */
function lanUrl(port: number): string | undefined {
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal)
        return `${process.env.DEV_HTTPS === '1' ? 'https' : 'http'}://${net.address}:${port}`;
    }
  }
  return undefined;
}

const content = loadContent();
const port = Number(process.env.PORT ?? 3001);
const publicUrl =
  process.env.PUBLIC_URL ?? (process.env.NODE_ENV === 'production' ? undefined : lanUrl(5173));
const { httpServer, store, close } = createApp({ content, publicUrl });
store.startSweeping();

httpServer.listen(port, () => {
  console.log(`CV Recruiter server on :${port} (${content.cards.length} cards loaded)`);
  if (publicUrl) console.log(`Join link base: ${publicUrl}`);
});

// Render sends SIGTERM on a redeploy: stop cleanly instead of dropping sockets mid-write.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    close();
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
