import { expect, test } from '@playwright/test';

// TOPPA (HPA-1265) in the production bundle: picked on the select screen's
// seat 43 for practice, her own pack loads (440 life, no console errors),
// and her standing punch lands on Ryuko. Her moves' rules are the Vitest
// suite's (toppa.test.ts, exporter.test.ts); here only the browser path.
test('TOPPA is seated, loads and lands a punch in practice', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');

  // As shuwa.spec.ts boots: G, S, G skip T2 and pick VS single. The 1P
  // cursor leaves Ryuko's cell up, wrapping to the bottom row, and three
  // right reach seat 43; G picks her, G seats Ryuko in 2P. Her 440 life
  // (Ryuko's 510 is the other seat) is the sign her own data loaded.
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  const health = page.locator('[aria-label="Match health"]');
  await expect(async () => {
    await page.reload();
    await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
      timeout: 30_000,
    });
    for (const key of ['g', 's', 'g', 'w', 'd', 'd', 'd', 'g', 'g']) {
      await page.keyboard.press(key, { delay: 50 });
      await page.waitForTimeout(90);
    }
    await expect(health).toContainText('440 510', { timeout: 10_000 });
  }).toPass({ timeout: 60_000 });
  const player = page.getByRole('meter', { name: 'Player health' });
  const opponent = page.getByRole('meter', { name: 'Opponent health' });
  await expect(player).toHaveText('440');
  await expect(opponent).toHaveText('510');
  await expect(failed).toBeHidden();
  await menu.click();
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  await expect(dialog.locator('.card .pickname').nth(0)).toHaveText('TOPPA');
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();

  // A basic hit: she walks in (her tap is short) and punches until Ryuko's
  // life drops. A press the game drops is pressed again rather than failing.
  await expect(health).toContainText('Action: idle', { timeout: 20_000 });
  await expect(async () => {
    await page.keyboard.down('d');
    await page.waitForTimeout(400);
    await page.keyboard.up('d');
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('g');
      await page.waitForTimeout(150);
    }
    await expect
      .poll(async () => Number(await opponent.textContent()), {
        timeout: 1_000,
      })
      .toBeLessThan(510);
  }).toPass({ timeout: 20_000 });
  await page.screenshot({ path: test.info().outputPath('toppa-hit.png') });
  expect(errors).toEqual([]);
});
