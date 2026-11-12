import { expect, test, type Page } from '@playwright/test';

const ROUNDS = 3;
const PER_ROUND = 8;

async function join(page: Page, code: string, name: string) {
  await page.goto(`/?code=${code}&no3d`);
  await page.getByTestId('name').fill(name);
  await page.getByTestId('join').click();
  await expect(page.getByText(`You're in, ${name}.`)).toBeVisible();
}

/** Answer one card of any kind: order cards tap every item then lock in, others take the first option. */
const shot = new Set<string>();
async function answerCard(page: Page, name: string) {
  const order = page.getByTestId('lock-order');
  const answer = page.locator('[data-testid=answer]:enabled').first();
  await expect(order.or(answer).first()).toBeVisible();
  await page.waitForTimeout(150);
  // One phone screenshot per new card kind (first player only).
  if (name === 'Mila') {
    for (const [kind, sel] of [
      ['compare', '.paper-pick'],
      ['order', '[data-testid=lock-order]'],
      ['count', '.count-btn'],
    ] as const) {
      if (!shot.has(kind) && (await page.locator(sel).count()) > 0) {
        shot.add(kind);
        await page.screenshot({ path: `e2e/out/card-${kind}.png`, fullPage: true });
      }
    }
  }
  if (await order.isVisible()) {
    const items = page.getByTestId('order-item');
    for (let k = 0; k < (await items.count()); k++) await items.nth(k).click();
    await order.click();
  } else {
    await answer.click();
  }
  await page.getByTestId('next').click();
}

async function playRound(page: Page, name: string) {
  for (let i = 0; i < PER_ROUND; i++) await answerCard(page, name);
}

test('host + 2 players play 3 rounds with breaks', async ({ browser }) => {
  test.setTimeout(240_000);
  const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const host = await hostCtx.newPage();
  await host.goto('/host?no3d');
  const code = (await host.getByTestId('room-code').textContent())!.trim();
  expect(code).toMatch(/^[A-Z0-9]{4}$/);

  const players = await Promise.all(
    ['Mila', 'Jonas'].map(async (name) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      await join(page, code, name);
      return page;
    }),
  );
  await expect(host.getByText('2 players joined')).toBeVisible();
  await host.getByTestId('start').click();
  await expect(host.getByTestId('finished')).toHaveText('0 of 2 done');

  for (let r = 0; r < ROUNDS; r++) {
    await Promise.all(players.map((p, k) => playRound(p, k === 0 ? 'Mila' : 'Jonas')));
    if (r === ROUNDS - 1) break;
    // Everyone done → the break: board on the projector, summary on phones.
    await expect(host.getByTestId('round-board')).toBeVisible({ timeout: 10_000 });
    await expect(host.getByTestId('hardest')).toBeVisible();
    for (const p of players) {
      await expect(p.getByTestId('round-summary')).toBeVisible();
      await expect(p.getByTestId('round-next')).toContainText('Next:');
    }
    if (r === 0) {
      await host.screenshot({ path: 'e2e/out/host-break.png' });
      await players[0]!.screenshot({ path: 'e2e/out/player-summary.png', fullPage: true });
    }
    await host.getByTestId('next-round').click();
    await expect(host.getByTestId('finished')).toHaveText('0 of 2 done');
  }

  // The game ends by itself after the last round.
  await expect(host.getByTestId('podium')).toBeVisible({ timeout: 10_000 });
  await expect(host.getByRole('region', { name: 'Most missed concepts' })).toBeVisible();
  for (const p of players) await expect(p.getByRole('region', { name: 'Your result' })).toBeVisible();
  await players[0]!.waitForTimeout(1200); // let the score count-up finish
  await host.screenshot({ path: 'e2e/out/host-final.png' });
  await players[0]!.screenshot({ path: 'e2e/out/player-results.png', fullPage: true });
});
