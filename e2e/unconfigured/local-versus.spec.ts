import { expect, test, type Page } from '@playwright/test';

// HPA-1219: a local two-player VS through the shipped screens with a
// test-side standard-pad snapshot. The snapshot is installed before boot in
// the page's own navigator.getGamepads, so the scene polls it like a real pad.
// The select's decision state has no shipped DOM; it is read through the E2E
// bundle's existing `__scwuScene` surface (the same one br-chaos-refill uses;
// `__SCWU_E2E__` is defined only for these bundles, so production has no such
// global). Rules (edges, queues, boundaries) stay in the Vitest suite
// (input.test.ts, select.test.ts, scene.test.ts).

interface PadState {
  buttons: number[];
  axes: number[];
}
interface FakePads {
  __fakePads: (PadState | null)[];
}

// The select screen's decision state through the E2E bundle's existing scene
// surface (`__scwuScene`, published only when __SCWU_E2E__ is defined; the
// br-chaos-refill spec reads the same object). Production builds define no
// such global, and the shipped select screen exposes no decision DOM.
interface SelectState {
  joined: boolean;
  decided: boolean[];
  hover: number[];
  tick: number;
}
interface E2EScene {
  select?: {
    joined?: boolean;
    decided?: boolean[];
    hover?: number[];
    tick?: number;
  };
}

const selectState = (page: Page) =>
  page.evaluate(() => {
    const scene = (globalThis as typeof globalThis & { __scwuScene?: E2EScene })
      .__scwuScene;
    const select = scene?.select;
    if (
      !select ||
      typeof select.joined !== 'boolean' ||
      !Array.isArray(select.decided) ||
      !Array.isArray(select.hover) ||
      typeof select.tick !== 'number'
    )
      return null;
    return {
      joined: select.joined,
      decided: [...select.decided],
      hover: [...select.hover],
      tick: select.tick,
    } satisfies SelectState;
  });

// The E2E bundle publishes its scene in `__scwuScene` only while a match
// updates; the select screen has no decision DOM. A short practice match
// first makes that existing surface available, then the Menu's Character
// select opens the same VS single form the title does.
const sceneReady = (page: Page) =>
  page.evaluate(
    () =>
      !!(globalThis as typeof globalThis & { __scwuScene?: E2EScene })
        .__scwuScene,
  );

const installPads = (page: Page) =>
  page.addInitScript(() => {
    const slots: ({ buttons: number[]; axes: number[] } | null)[] = [
      null,
      null,
    ];
    (
      window as unknown as {
        __fakePads: ({ buttons: number[]; axes: number[] } | null)[];
      }
    ).__fakePads = slots;
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () =>
        slots.map((pad, index) =>
          pad
            ? {
                index,
                id: `fake-pad-${index}`,
                connected: true,
                mapping: 'standard',
                buttons: Array.from({ length: 17 }, (_, button) => ({
                  pressed: pad.buttons.includes(button),
                  touched: pad.buttons.includes(button),
                  value: pad.buttons.includes(button) ? 1 : 0,
                })),
                axes: pad.axes,
              }
            : null,
        ),
    });
  });

const setPad = (
  page: Page,
  slot: number,
  state: { buttons?: number[]; axes?: number[] } | null,
) =>
  page.evaluate(
    ({ slot, state }) => {
      const pads = (window as unknown as FakePads).__fakePads;
      pads[slot] = state
        ? { buttons: state.buttons ?? [], axes: state.axes ?? [0, 0] }
        : null;
    },
    { slot, state },
  );

// Hold long enough for a frame poll at this VM's low frame rate, then release
// so the next press is a fresh edge. X (2) is the standard punch button.
const tapPad = async (page: Page, slot: number, buttons: number[]) => {
  await setPad(page, slot, { buttons });
  await page.waitForTimeout(300);
  await setPad(page, slot, { buttons: [] });
  await page.waitForTimeout(150);
};

const waitReady = async (page: Page) => {
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
    timeout: 90_000,
  });
  await expect(failed).toBeHidden();
};

// A short practice match first publishes the E2E bundle's existing scene
// surface (`__scwuScene`); the Menu's Character select then opens the same VS
// single select the title does. A press that lands while the title is still
// loading T2 is dropped, so a failed attempt reloads and retries the journey.
const toJoinedMatch = async (page: Page) => {
  const health = page.locator('[aria-label="Match health"]');
  const opponent = page.getByLabel('Opponent health');
  await expect(async () => {
    await page.reload();
    await waitReady(page);
    // Connect both slots neutral first: a pad first sampled with a button
    // held seeds it blocked, so the join press must follow a poll.
    await setPad(page, 0, { buttons: [] });
    await setPad(page, 1, { buttons: [] });
    await page.waitForTimeout(500);
    // Title press, down to VS, both picks: a Ryuko/Ryuko practice match.
    for (const key of ['g', 's', 'g', 'g', 'g']) {
      await page.keyboard.press(key, { delay: 60 });
      await page.waitForTimeout(150);
    }
    await expect.poll(() => sceneReady(page), { timeout: 30_000 }).toBe(true);
    // Menu → Character select is the VS single select without leaving the
    // practice match first; the scene surface survives the screen change.
    await page.getByRole('button', { name: 'Menu' }).click();
    const dialog = page.getByRole('dialog', { name: 'Menu' });
    await expect(dialog).toBeVisible();
    await dialog
      .getByRole('button', { name: 'Character select', exact: true })
      .click();
    await expect(dialog).toBeHidden();
    // Tick 1 places both cursors; wait for the select to have stepped.
    await expect
      .poll(async () => (await selectState(page))?.tick ?? 0, {
        timeout: 20_000,
      })
      .toBeGreaterThan(1);
    await tapPad(page, 1, [2]);
    // The joining press may not confirm either side: wait for the join,
    // then read the decision array directly (both sides undecided).
    await expect
      .poll(async () => (await selectState(page))?.joined, { timeout: 10_000 })
      .toBe(true);
    expect((await selectState(page))?.decided).toEqual([false, false]);
    // Player 1 picks Ryuko with its own key. The 2P seat must still be
    // undecided once the 1P pick registers: a joining press that had
    // confirmed 2P would leave decided [true, true] here.
    await page.keyboard.press('g');
    await expect
      .poll(async () => (await selectState(page))?.decided[0], {
        timeout: 10_000,
      })
      .toBe(true);
    expect((await selectState(page))?.decided).toEqual([true, false]);
    // Only this second fresh 2P press picks 2P and lets the match start.
    // Its own decision is not re-read: the select closes into the match as
    // soon as both sides are decided, so the started match is the condition
    // (the two undecided checks above are the join assertions).
    await tapPad(page, 1, [2]);
    await expect(opponent).toHaveText('510', { timeout: 30_000 });
    await expect(health).toContainText('Versus: 2P');
  }).toPass({ timeout: 120_000 });
  return health;
};

test('joins a local VS with Pad 2 and both sides play', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await installPads(page);
  await page.goto('/');
  await waitReady(page);
  const health = await toJoinedMatch(page);

  // The join is reported before the Vs. CPU match finishes loading.
  await expect(page.getByLabel('Player health')).toHaveText('510', {
    timeout: 60_000,
  });
  await expect(page.getByLabel('Opponent health')).toHaveText('510');

  // The Menu names the joined side and greys out practice-only settings.
  await page.getByRole('button', { name: 'Menu' }).click();
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  await expect(dialog).toBeVisible();
  const opponent = dialog.getByLabel('Opponent');
  await expect(opponent).toHaveValue('versus');
  await expect(opponent.locator('option[value="versus"]')).toBeDisabled();
  await expect(dialog.getByLabel('Max stock')).toBeDisabled();
  await expect(dialog.getByLabel('Low health')).toBeDisabled();
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();

  // Outlast the Vs. CPU intro, then let the idle 2P stand: no CPU attacks.
  await expect(health).toContainText('Round: live', { timeout: 90_000 });
  await page.waitForTimeout(1500);
  expect(await page.getByLabel('Player health').textContent()).toBe('510');

  // 1P keyboard walks in and punches the 2P seat.
  const opponentHp = page.getByLabel('Opponent health');
  for (let i = 0; i < 8; i++) {
    await page.keyboard.down('d');
    await page.waitForTimeout(300);
    await page.keyboard.up('d');
    await page.keyboard.press('g');
    await page.waitForTimeout(450);
    if (Number(await opponentHp.textContent()) < 510) break;
  }
  await expect
    .poll(async () => Number(await opponentHp.textContent()), {
      timeout: 20_000,
    })
    .toBeLessThan(510);

  // Pad 2 attacks the 1P seat: the second human's own word, not the CPU's.
  const playerHp = page.getByLabel('Player health');
  await setPad(page, 1, { buttons: [14] });
  await page.waitForTimeout(600);
  await setPad(page, 1, { buttons: [] });
  await page.waitForTimeout(150);
  for (let i = 0; i < 6; i++) {
    await tapPad(page, 1, [2]);
    if (Number(await playerHp.textContent()) < 510) break;
  }
  await expect
    .poll(async () => Number(await playerHp.textContent()), { timeout: 20_000 })
    .toBeLessThan(510);
  await expect(health).toContainText('Versus: 2P');
  expect(errors).toEqual([]);
});
