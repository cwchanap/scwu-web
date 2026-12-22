import { expect, test, type Page } from '@playwright/test';
import { settleFrames } from '../pad';
import {
  expectArenaReady,
  pressKey,
  skipDemoToBattle,
  waitForStatus,
} from '../training';

// Two forms on one select cell (HPA-1082): Z-MEGA's cell 31 also holds
// SHIN-Z, and EX flips between them. The select screen's own rules are
// select.test.ts's; here only that the production bundle flips, picks and
// shows the second form, by keys and by the touch pad.

// Cell 31, column 7 of row 3, from Ryuko's cell 0, where the cursor starts.
const TO_Z_MEGA = ['a', 's', 's', 's'];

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
