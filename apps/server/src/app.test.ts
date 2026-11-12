import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createApp } from './app';
import { loadContent } from './content';

const { httpServer, io } = createApp();
let base = '';

beforeAll(async () => {
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  base = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
});
afterAll(() => io.close());

it('GET /health returns ok', async () => {
  const res = await fetch(`${base}/health`);
  expect(await res.json()).toMatchObject({ ok: true });
});

it('loads the real question bank', () => {
  expect(loadContent().cards.length).toBeGreaterThan(0);
});
