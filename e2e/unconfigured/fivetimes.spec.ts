import { expect, test } from '@playwright/test';
import { pickPracticeFighters, pressKey } from '../training';

test('5-TIMES loads through EX and hits with RED WAKE and SKY CLEAVER in practice', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  // Wrap left to 3-TIMES's column, go down to his tile and flip it with EX.
  const battle = await pickPracticeFighters(page, [
    'a',
    'a',
    'a',
    's',
    's',
    's',
    'e',
    'g',
    'g',
  ]);
  expect(battle.seats[0].key).toBe('fivetimes');
  const health = page.locator('[aria-label="Match health"]');
  await expect(health).toContainText('400 510');
  await expect(health).toContainText('Action: idle', { timeout: 20_000 });
  const opponent = page.getByRole('meter', { name: 'Opponent health' });
  // Each dash closes the gap. Stop on the first axe hit.
  await expect(async () => {
    await pressKey(page, 'f');
    await expect(opponent).toHaveText('460', { timeout: 1_500 });
  }).toPass({ timeout: 20_000 });
  await page.screenshot({ path: test.info().outputPath('red-wake.png') });
  // Walk back into range for a stock-free launcher.
  await expect(async () => {
    await page.keyboard.down('d');
    await page.waitForTimeout(400);
    await page.keyboard.up('d');
    await pressKey(page, 'k');
    await expect(opponent).toHaveText('425', { timeout: 1_500 });
  }).toPass({ timeout: 20_000 });
  await page.screenshot({ path: test.info().outputPath('sky-cleaver.png') });
  expect(errors).toEqual([]);
});
