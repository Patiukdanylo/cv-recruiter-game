import { expect, test, type Page } from '@playwright/test';

const DECK = 12;

async function join(page: Page, code: string, name: string) {
  await page.goto(`/?code=${code}&no3d`);
  await page.getByTestId('name').fill(name);
  await page.getByTestId('join').click();
  await expect(page.getByText(`You're in, ${name}.`)).toBeVisible();
}

/** Answer every card with the first enabled option, then continue. */
async function playAll(page: Page) {
  for (let i = 0; i < DECK; i++) {
    const answer = page.locator('[data-testid=answer]:enabled').first();
    await answer.click();
    await page.getByTestId('next').click();
  }
  await expect(page.getByRole('region', { name: 'Your result' })).toBeVisible({ timeout: 10_000 });
}

test('host + 2 players play a full game', async ({ browser }) => {
  test.setTimeout(120_000);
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
  await expect(host.getByTestId('finished')).toHaveText('0 of 2 finished');

  await Promise.all(players.map(playAll));

  // The game ends by itself once everyone has finished.
  await expect(host.getByTestId('podium')).toBeVisible({ timeout: 10_000 });
  await expect(host.getByRole('region', { name: 'Most missed concepts' })).toBeVisible();
  await players[0]!.waitForTimeout(1200); // let the score count-up finish
  await host.screenshot({ path: 'e2e/out/host-final.png' });
  await players[0]!.screenshot({ path: 'e2e/out/player-results.png', fullPage: true });
});
