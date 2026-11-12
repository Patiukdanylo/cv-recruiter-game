/* global window, document */
// Screenshots of the 3D room per mood and focus (dev server must run). node e2e/shots.mjs
import { chromium } from '@playwright/test';
const out = process.argv[2] ?? 'e2e/out';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('console', (m) => m.text().startsWith('[3d]') && console.log(m.text()));
await page.goto('http://localhost:5173/host');
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/3d-host-lobby.png` });
const set = (patch) => page.evaluate((p) => window.__ui.getState().set(p), patch);
for (const [name, patch] of [
  ['round1', { focus: 'room', mood: 0 }],
  ['round2', { focus: 'room', mood: 1 }],
  ['round3', { focus: 'room', mood: 2 }],
]) {
  await page.evaluate(() => document.querySelector('aside')?.remove());
  await set(patch);
  await page.waitForTimeout(name === 'round1' ? 2600 : 4600);
  await page.screenshot({ path: `${out}/3d-${name}.png` });
}
await set({ celebrate: performance.now() });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/3d-confetti.png` });
await browser.close();
