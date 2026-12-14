import { expect, test, type Page } from '@playwright/test';

// DELTA (HPA-1008) in the production bundle: picked on the select screen's
// seat 44 for practice, his own pack loads (500 life, no console errors), his
// standing punch lands on Ryuko and the armour he wears while he fights goes
// on with his first attack and off again after it. His moves' and the armour
// rule's checks are the Vitest suite's (delta.test.ts, rules/armour.test.ts,
// exporter.test.ts); here only the browser path.

// The e2e bundle's hook on the running scene (scene.ts, __SCWU_E2E__): his
// armour value and the flash he shows with it (the fighter's own state, which
// the screen draws; it is no object of the match's).
type E2EScene = {
  match: {
    fighters: { armour: number; armourFlash: { on: boolean } | null }[];
  };
};
const scene = (page: Page) =>
  page.evaluate(() => {
    const { match } = (
      globalThis as typeof globalThis & { __scwuScene?: E2EScene }
    ).__scwuScene!;
    const { armour, armourFlash } = match.fighters[0];
    return {
      armour,
      flash: armourFlash ? (armourFlash.on ? 'on' : 'off') : null,
    };
  });

// Boots into practice as DELTA against Ryuko, with the console's errors
// collected.
async function bootDelta(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');

  // As toppa.spec.ts boots: G, S, G skip T2 and pick VS single. The 1P cursor
  // leaves Ryuko's cell up, wrapping to the bottom row, and four right reach
  // seat 44; G picks him, G seats Ryuko in 2P. His 500 life (Ryuko's 510 is
  // the other seat) is the sign his own data loaded.
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  const health = page.locator('[aria-label="Match health"]');
  await expect(async () => {
    await page.reload();
    await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
      timeout: 30_000,
    });
    for (const key of ['g', 's', 'g', 'w', 'd', 'd', 'd', 'd', 'g', 'g']) {
      await page.keyboard.press(key, { delay: 50 });
      await page.waitForTimeout(90);
    }
    await expect(health).toContainText('500 510', { timeout: 10_000 });
  }).toPass({ timeout: 60_000 });
  const player = page.getByRole('meter', { name: 'Player health' });
  const opponent = page.getByRole('meter', { name: 'Opponent health' });
  await expect(player).toHaveText('500');
  await expect(opponent).toHaveText('510');
  await expect(failed).toBeHidden();
  await menu.click();
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  await expect(dialog.locator('.card .pickname').nth(0)).toHaveText('DELTA');
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();
  await expect(health).toContainText('Action: idle', { timeout: 20_000 });
  return { errors, health, opponent };
}

test('DELTA is seated, loads and lands a punch in practice', async ({
  page,
}) => {
  const { errors, opponent } = await bootDelta(page);

  // A basic hit: he walks in and thrusts until Ryuko's life drops. A press
  // the game drops is pressed again rather than failing.
  await expect(async () => {
    await page.keyboard.down('d');
    await page.waitForTimeout(300);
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
  await page.screenshot({ path: test.info().outputPath('delta-hit.png') });
  expect(errors).toEqual([]);
});

test('DELTA’s armour goes on with his first attack and off again after it', async ({
  page,
}) => {
  const { errors } = await bootDelta(page);
  expect(await scene(page)).toEqual({ armour: 0, flash: null });
  // Each flash he plays, noted after every tick the match steps: a loaded
  // runner plays a dozen ticks a frame, so a timer between frames could miss
  // a nine-tick flash whole.
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(globalThis, { __flashes: seen });
    const { match } = (
      globalThis as typeof globalThis & {
        __scwuScene?: E2EScene & {
          match: { step: (...args: unknown[]) => unknown };
        };
      }
    ).__scwuScene!;
    const step = match.step;
    match.step = function (this: unknown, ...args: unknown[]) {
      const result = step.apply(this, args);
      const { armourFlash } = match.fighters[0];
      const way = armourFlash ? (armourFlash.on ? 'on' : 'off') : null;
      if (way && seen.at(-1) !== way) seen.push(way);
      return result;
    };
  });
  // A press the game drops is pressed again: the first thrust puts the armour
  // on with its flash (set-1 to 3), which the screen draws over his chest.
  await expect(async () => {
    await page.keyboard.press('g');
    await expect
      .poll(async () => (await scene(page)).armour, { timeout: 1_000 })
      .toBeGreaterThan(0);
  }).toPass({ timeout: 20_000 });
  await page.screenshot({ path: test.info().outputPath('delta-armour.png') });
  // It goes off on its own, 40 ticks after his last armoured drawing.
  await expect
    .poll(async () => (await scene(page)).armour, { timeout: 15_000 })
    .toBe(0);
  await page.screenshot({ path: test.info().outputPath('delta-plain.png') });
  // The flash went on with the armour and played backward as it went off.
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (globalThis as typeof globalThis & { __flashes: string[] })
              .__flashes,
        ),
      { timeout: 2_000 },
    )
    .toEqual(['on', 'off']);
  expect(errors).toEqual([]);
});
