import { expect, test, type Page } from '@playwright/test';

// TOPPA (HPA-1265, HPA-1267) in the production bundle: picked on the select
// screen's seat 43 for practice, her own pack loads (440 life, no console
// errors), her standing punch lands on Ryuko and her BORE opens a hole on the
// stage. Her moves' rules are the Vitest suite's (toppa.test.ts,
// toppa-skills.test.ts, toppa-combos.test.ts, toppa-supers.test.ts,
// exporter.test.ts); here only the browser path.

// The e2e bundle's hook on the running scene (scene.ts, __SCWU_E2E__): her
// marks and the effect objects of the match.
type E2EScene = {
  match: {
    fighters: { marks: { x: number }[] }[];
    effects: { clip: number | string; mark?: unknown }[];
  };
};
const scene = (page: Page) =>
  page.evaluate(() => {
    const { match } = (
      globalThis as typeof globalThis & { __scwuScene?: E2EScene }
    ).__scwuScene!;
    return {
      marks: match.fighters[0].marks.map((mark) => mark.x),
      holes: match.effects.filter((effect) => effect.mark).length,
    };
  });

// Boots into practice as TOPPA against Ryuko and returns what the journeys
// read, with the console's errors collected.
async function bootToppa(page: Page) {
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
  await expect(health).toContainText('Action: idle', { timeout: 20_000 });
  return { errors, health, opponent };
}

test('TOPPA is seated, loads and lands a punch in practice', async ({
  page,
}) => {
  const { errors, opponent } = await bootToppa(page);

  // A basic hit: she walks in (her tap is short) and punches until Ryuko's
  // life drops. A press the game drops is pressed again rather than failing.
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

// Types keys the way a player's hands do, but counted in the match's ticks
// (`[keys, ticks]`, held in turn), not in milliseconds: how many ticks the
// browser runs in a second depends on the machine, and a motion has to be
// typed inside its command's window of ticks. The events go to the window, as
// the keyboard's do, and are fired from inside the match's own step, right
// after the tick that ends each span, so a span lasts exactly its ticks: a
// timer outside the step only gets a turn between frames, and a loaded runner
// plays a dozen ticks a frame, which would stretch a 2-tick release to 12 and
// the whole motion past its 24-tick window.
const type = (page: Page, steps: [string[], number][]) =>
  page.evaluate(
    (steps) =>
      new Promise<void>((resolve) => {
        const { match } = (
          globalThis as typeof globalThis & {
            __scwuScene?: { match: { step: (...args: unknown[]) => unknown } };
          }
        ).__scwuScene!;
        const step = match.step;
        const held = new Set<string>();
        const fire = (type: string, code: string) =>
          window.dispatchEvent(
            new KeyboardEvent(type, { code, bubbles: true }),
          );
        const hold = (keys: string[]) => {
          for (const code of [...held])
            if (!keys.includes(code)) {
              fire('keyup', code);
              held.delete(code);
            }
          for (const code of keys)
            if (!held.has(code)) {
              fire('keydown', code);
              held.add(code);
            }
        };
        let at = 0;
        let left = steps[0][1];
        hold(steps[0][0]);
        match.step = function (this: unknown, ...args: unknown[]) {
          const result = step.apply(this, args);
          // The tick that ran read the keys of span `at`.
          if (--left <= 0) {
            if (++at < steps.length) {
              hold(steps[at][0]);
              left = steps[at][1];
            } else {
              hold([]);
              delete (match as { step?: unknown }).step;
              resolve();
            }
          }
          return result;
        };
      }),
    steps,
  );

// A skill of hers in the browser build (HPA-1267): BORE, down, down, G, digs a
// hole where she stands, which the stage then draws as the effect objects of
// the mark. A press the game drops is typed again rather than failing, and the
// waits are long because a loaded runner plays few frames a second: a hole
// that comes late may be followed by a second, from the press typed again
// meanwhile. (The motion itself is typed tick by tick, above: with frames a
// tenth of a second long, as CI's were, it is only recognised that way.)
test('TOPPA bores a hole, which the stage draws', async ({ page }) => {
  const { errors } = await bootToppa(page);
  expect(await scene(page)).toEqual({ marks: [], holes: 0 });
  await expect(async () => {
    // Down, let go, down, then G, in 20 ticks.
    await type(page, [
      [['KeyS'], 4],
      [[], 2],
      [['KeyS'], 4],
      [['KeyS', 'KeyG'], 8],
    ]);
    await expect
      .poll(async () => (await scene(page)).marks.length, {
        timeout: 4_000,
      })
      .toBeGreaterThan(0);
  }).toPass({ timeout: 45_000 });
  // The hole is on her side of the stage, drawn as the mark's effect objects
  // (the two layers of its rim, so a fighter standing on it shows inside).
  const { marks, holes } = await scene(page);
  expect(marks.length).toBeGreaterThan(0);
  expect(marks.length).toBeLessThanOrEqual(2);
  expect(holes).toBe(marks.length * 2);
  await page.screenshot({ path: test.info().outputPath('toppa-bore.png') });
  expect(errors).toEqual([]);
});
