import { expect, test } from '@playwright/test';
import { pickPracticeFighters, sampleScene, type SceneRect } from '../training';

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

  // Wrap up to the bottom row, then up and right to seat 33.
  const menu = page.getByRole('button', { name: 'Menu' });
  const health = page.locator('[aria-label="Match health"]');
  const battle = await pickPracticeFighters(page, ['w', 'w', 'd', 'g', 'g']);
  expect(battle.seats[0].key).toBe('saiba');
  await expect(health).toContainText('520 510');
  const opponent = page.getByRole('meter', { name: 'Opponent health' });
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
