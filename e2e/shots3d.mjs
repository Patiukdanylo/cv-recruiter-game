// 3D screenshots of the new flow: wardrobe, first-person seat, neighbour peek, boss intro, host table.
// Dev server must run. node e2e/shots3d.mjs
import { chromium } from '@playwright/test';
const out = process.argv[2] ?? 'e2e/out';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const log = (m) => m.text().startsWith('[3d]') && console.log(m.text());

const host = await browser.newPage({ viewport: { width: 1440, height: 900 } });
host.on('console', log);
await host.goto('http://localhost:5173/host');
const code = (await host.getByTestId('room-code').textContent()).trim();

// Background players (no 3D) so the table has neighbours.
const extras = ['Jonas', 'Sara', 'Ahmed', 'Lotte'];
for (const [i, name] of extras.entries()) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(`http://localhost:5173/?code=${code}&no3d`);
  await p.getByTestId('name').fill(name);
  await p.getByTestId('join').click();
  await p.getByTestId('take-seat').waitFor();
  if (i % 2 === 0) await p.getByRole('button', { name: 'Surprise me' }).click();
  await p.getByTestId('take-seat').click();
}

const me = await browser.newPage({ viewport: { width: 1440, height: 900 } });
me.on('console', log);
await me.goto(`http://localhost:5173/?code=${code}`);
await me.getByTestId('name').fill('Mila');
await me.getByTestId('join').click();
await me.getByTestId('take-seat').waitFor();
await me.waitForTimeout(3000);
await me.screenshot({ path: `${out}/3d-wardrobe-shorts.png` });
await me.getByRole('button', { name: 'Blazer' }).click();
await me.getByRole('button', { name: 'Chinos' }).click().catch(() => {});
await me.waitForTimeout(800);
await me.screenshot({ path: `${out}/3d-wardrobe-blazer.png` });
await me.getByTestId('take-seat').click();
await me.waitForTimeout(4500);
await me.screenshot({ path: `${out}/3d-seat.png` });
await me.keyboard.press('q');
await me.waitForTimeout(1600);
await me.screenshot({ path: `${out}/3d-peek-left.png` });
await me.keyboard.press('w');
await me.waitForTimeout(1600);
await me.screenshot({ path: `${out}/3d-look-board.png` });
await me.keyboard.press('s');

await host.waitForTimeout(1500);
await host.screenshot({ path: `${out}/3d-host-table.png` });
await host.getByTestId('start').click();
await host.waitForTimeout(3500);
await host.screenshot({ path: `${out}/3d-host-boss.png` });
await me.waitForTimeout(500);
await me.screenshot({ path: `${out}/3d-player-boss.png` });
await me.getByTestId('boss-skip').click();
await me.waitForTimeout(2500);
await me.screenshot({ path: `${out}/3d-player-card.png` });
await browser.close();
