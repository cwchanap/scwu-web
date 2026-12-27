import { expect, test } from '@playwright/test';
import { sampleScene, type SceneRect } from '../training';

// SAIBA (HPA-1051) in the production bundle: picked on the select screen's
// seat 33 for practice, her own pack loads (520 life, no console errors), the
// wind she brings shows its HUD arrow with the Menu's Wind row Off, and her
// cut lands on Ryuko. Her moves and the wind's rules are the Vitest suite's
// (saiba.test.ts, rules/wind.test.ts, exporter.test.ts).

// The arrow's rectangle under the clock, as wind.spec.ts reads it.
const WIND_ARROW: SceneRect = { x: 420, y: 80, w: 120, h: 16 };

test('SAIBA is seated, brings the wind and lands a cut in practice', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');

  // As toppa.spec.ts boots: G, S, G skip T2 and pick VS single. The 1P cursor
  // leaves Ryuko's cell up, wrapping to the bottom row, up once more and one
  // right to seat 33; G picks her, G seats Ryuko in 2P. Her 520 life (Ryuko's
  // 510 is the other seat) is the sign her own data loaded.
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  const health = page.locator('[aria-label="Match health"]');
  await expect(async () => {
    await page.reload();
    await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
      timeout: 30_000,
    });
    for (const key of ['g', 's', 'g', 'w', 'w', 'd', 'g', 'g']) {
      await page.keyboard.press(key, { delay: 50 });
      await page.waitForTimeout(90);
    }
    await expect(health).toContainText('520 510', { timeout: 10_000 });
  }).toPass({ timeout: 60_000 });
  const opponent = page.getByRole('meter', { name: 'Opponent health' });
  await expect(failed).toBeHidden();
  await expect(health).toContainText('Action: idle', { timeout: 20_000 });

  await menu.click();
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  await expect(dialog.locator('.card .pickname').nth(0)).toHaveText('SAIBA');
  // The pick opened on her home stage.
  await expect(dialog.locator('.card.stage .pickname')).toHaveText('Greek');
  await dialog.getByRole('button', { name: 'Match', exact: true }).click();
  await expect(dialog.locator('[data-wind-value]')).toHaveText('Off');
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();

  // Her wind, behind her on the 1P side: the arrow no Off row draws.
  expect(
    (await sampleScene(page, { arrow: WIND_ARROW })).arrow.arrow,
  ).toBeGreaterThan(60);

  // A basic hit: she walks in and cuts until Ryuko's life drops. A press the
  // game drops is pressed again rather than failing.
  await expect(async () => {
    await page.keyboard.down('d');
    await page.waitForTimeout(400);
    await page.keyboard.up('d');
    await page.keyboard.press('g', { delay: 50 });
    await expect
      .poll(async () => Number(await opponent.textContent()), {
        timeout: 1_000,
      })
      .toBeLessThan(510);
  }).toPass({ timeout: 20_000 });
  await page.screenshot({ path: test.info().outputPath('saiba-hit.png') });
  expect(errors).toEqual([]);
});
