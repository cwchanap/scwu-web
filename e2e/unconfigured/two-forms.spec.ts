import { expect, test, type Page } from '@playwright/test';
import { settleFrames } from '../pad';
import {
  expectArenaReady,
  pressKey,
  skipDemoToBattle,
  waitForStatus,
} from '../training';

// EX flips 3-TIMES to 5-TIMES on cell 29 and Z-MEGA to SHIN-Z on cell 31.
// Exercise both the keyboard and touch pad in the production bundle.

// From Ryuko's cell 0, wrap left to column 7 and move down to row 3.
const TO_Z_MEGA = ['a', 's', 's', 's'];
const TO_3_TIMES = [...TO_Z_MEGA, 'a', 'a'];

// The title's menu to a select screen: a button skips T2, `keys` choose the
// menu item.
const openSelect = async (page: Page, keys: string[]) => {
  await page.goto('/');
  await expectArenaReady(page);
  for (const key of ['g', ...keys]) await pressKey(page, key);
  await waitForStatus(
    page,
    (s) => s.screen === 'character select' && s.loading === false,
    30_000,
    'the title never reached the character select',
  );
  // open() reports the select before tick 1 rests its cursor.
  await settleFrames(page);
};

const player = (page: Page) =>
  page.getByRole('meter', { name: 'Player health' });

test('EX flips Z-MEGA to SHIN-Z in VS single, and he is picked', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openSelect(page, ['s', 'g']);
  // SHIN-Z, then the CPU's seat on the Ryuko its cursor rests on.
  for (const key of [...TO_Z_MEGA, 'e', 'g', 'g']) await pressKey(page, key);
  await expect(player(page)).toHaveAttribute('aria-valuemax', '800', {
    timeout: 30_000,
  });
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(
    page.getByRole('dialog').getByText('SHIN-Z', { exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('the arena announces 5-TIMES controls in VS and Ryuko’s on entering Story', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openSelect(page, ['s', 'g']);
  for (const key of [...TO_3_TIMES, 'e', 'g', 'g']) await pressKey(page, key);
  await expect(player(page)).toHaveAttribute('aria-valuemax', '400', {
    timeout: 30_000,
  });
  await expect(page.getByRole('application')).toHaveAccessibleName(
    /K for SKY CLEAVER.*F for RED WAKE, E for CATCH UP/,
  );

  // The opening gap on Sport Court is in range of RED WAKE.
  const opponent = page.getByRole('meter', { name: 'Opponent health' });
  await expect(page.locator('[aria-label="Match health"]')).toContainText(
    'Action: idle',
    { timeout: 20_000 },
  );
  await pressKey(page, 'f');
  await expect(opponent).toHaveText('460');

  // Story picks leave the VS menu pair intact. Keep this session alive.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page
    .getByRole('button', { name: 'Character select', exact: true })
    .click();
  const shown = (screen: string) =>
    waitForStatus(
      page,
      (s) => s.screen === screen && !s.loading,
      30_000,
      `never reached ${screen}`,
    );
  await shown('character select');
  await pressKey(page, 'Escape');
  await shown('title');
  // Skip T2 and move up from the remembered VS choice to Story.
  for (const key of ['g', 'w', 'g']) await pressKey(page, key);
  await shown('character select');
  await settleFrames(page);
  await pressKey(page, 'g');
  await shown('mode select');
  await pressKey(page, 'Enter');
  await shown('route select');
  await pressKey(page, 'Enter');
  const battle = await skipDemoToBattle(page);
  expect(battle.seats[0].key).toBe('ryuko');
  await expect(page.getByRole('application')).toHaveAccessibleName(
    /F for IORI/,
  );
  expect(errors).toEqual([]);
});

test('story mode flips to SHIN-Z and fights as him', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openSelect(page, ['g']);
  for (const key of [...TO_Z_MEGA, 'e', 'g']) await pressKey(page, key);
  await waitForStatus(
    page,
    (s) => s.screen === 'mode select' && s.choice === 'story' && !s.loading,
    30_000,
    'SHIN-Z’s pick never opened the mode select',
  );
  await pressKey(page, 'Enter');
  await skipDemoToBattle(page);
  await expect(player(page)).toHaveAttribute('aria-valuemax', '800');
  expect(errors).toEqual([]);
});

test.describe('by touch', () => {
  test.use({ hasTouch: true });

  test('the pad offers Form only over a two-form cell', async ({ page }) => {
    await openSelect(page, ['s', 'g']);
    const form = page.getByRole('button', { name: 'Form', exact: true });
    await expect(form).toBeHidden();
    for (const key of TO_Z_MEGA) await pressKey(page, key);
    await form.tap();
    await settleFrames(page);
    // Held (back to Z-MEGA) while the cursor leaves the cell, the button goes
    // with it and lets go, so the next tap still flips: to SHIN-Z.
    await form.hover();
    await page.mouse.down();
    await settleFrames(page);
    await pressKey(page, 'a');
    await expect(form).toBeHidden();
    await page.mouse.up();
    await pressKey(page, 'd');
    await form.tap();
    await settleFrames(page);
    // A side decided has no form to flip.
    await pressKey(page, 'g');
    await expect(form).toBeHidden();
    await pressKey(page, 'g');
    await expect(player(page)).toHaveAttribute('aria-valuemax', '800', {
      timeout: 30_000,
    });
  });
});

test('the guide switches to 5-TIMES’s wake and supers and back to 3-TIMES', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/instructions.html#times');
  const forms = page.getByRole('navigation', { name: 'Form' });
  await forms.getByRole('link', { name: '5-TIMES' }).click();
  await expect(page).toHaveURL(/#fivetimes$/);
  await expect(
    page.getByText(/Press EX on 3-TIMES to pick the commander/),
  ).toBeVisible();
  await expect(page.getByText(/CATCH UP and FIVE! call copies/)).toContainText(
    'NO SUPER',
  );
  const moves = [
    'THE WAKE',
    'CATCH UP',
    'FIVE TIMES FASTER',
    'SKY CLEAVER',
    'FIVEFOLD REBIRTH',
    'PIN 5',
    'SB',
    'FIVE-POINT COMET',
  ];
  for (const name of moves)
    await expect(page.getByRole('cell', { name, exact: true })).toBeVisible();

  await forms.getByRole('link', { name: '3-TIMES' }).click();
  await expect(page).toHaveURL(/#times$/);
  await expect(
    page.getByRole('heading', { name: '3-TIMES', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('cell', { name: 'THE WAKE' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the guide switches between a cell’s two forms', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/instructions.html#zmega');
  const forms = page.getByRole('navigation', { name: 'Form' });
  await expect(forms.getByRole('link', { name: 'Z-MEGA' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await forms.getByRole('link', { name: 'SHIN-Z' }).click();
  await expect(page).toHaveURL(/#shinz$/);
  await expect(
    page.getByRole('heading', { name: 'SHIN-Z', exact: true }),
  ).toBeVisible();
  await expect(forms.getByRole('link', { name: 'SHIN-Z' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  // The grid's cell 31 shows the form whose page is open.
  const grid = page.getByRole('navigation', { name: 'Fighters' });
  await expect(grid.getByRole('link', { name: 'SHIN-Z' })).toHaveAttribute(
    'style',
    /--x: 182; --y: 213/,
  );
  await expect(grid.getByRole('link', { name: 'Z-MEGA' })).toHaveCount(0);
  expect(errors).toEqual([]);
});
