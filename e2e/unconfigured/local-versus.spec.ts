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
  __fakePadSamples: number[];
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

// A seat's arena x through the same existing scene surface (the round's
// debug object also carries `match.fighters`, as br-chaos-refill reads).
const fighterX = (page: Page, seat: number) =>
  page.evaluate((seat) => {
    const scene = (
      globalThis as typeof globalThis & {
        __scwuScene?: {
          match?: { fighters?: { x?: number }[] };
        };
      }
    ).__scwuScene;
    return scene?.match?.fighters?.[seat]?.x ?? null;
  }, seat);

// Whether the live match is the joined one with both meters full: the
// picked pair is arbitrary in the two-pad journey (each pad's arrow moved
// its cursor), so the round's own maxima are read instead of a fixed 510.
// `match.versus` tells the joined match from the practice match still under
// its load, which also reports full meters.
const metersFull = (page: Page) =>
  page.evaluate(() => {
    const joined = !!(
      globalThis as typeof globalThis & {
        __scwuScene?: { match?: { versus?: boolean } };
      }
    ).__scwuScene?.match?.versus;
    return (
      joined &&
      ['Player health', 'Opponent health'].every((label) => {
        const meter = document.querySelector(`[aria-label="${label}"]`);
        return (
          !!meter &&
          meter.getAttribute('aria-valuenow') ===
            meter.getAttribute('aria-valuemax')
        );
      })
    );
  });

const installPads = (page: Page) =>
  page.addInitScript(() => {
    const slots: ({ buttons: number[]; axes: number[] } | null)[] = [
      null,
      null,
    ];
    const samples = [0, 0];
    (
      window as unknown as {
        __fakePads: ({ buttons: number[]; axes: number[] } | null)[];
        __fakePadSamples: number[];
      }
    ).__fakePads = slots;
    (window as unknown as { __fakePadSamples: number[] }).__fakePadSamples =
      samples;
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => {
        samples[0]++;
        samples[1]++;
        return slots.map((pad, index) =>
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
        );
      },
    });
  });

const setPad = (
  page: Page,
  slot: number,
  state: { buttons?: number[]; axes?: number[] } | null,
) =>
  page.evaluate(
    ({ slot, state }) => {
      const fake = window as unknown as FakePads;
      fake.__fakePads[slot] = state
        ? { buttons: state.buttons ?? [], axes: state.axes ?? [0, 0] }
        : null;
      return fake.__fakePadSamples[slot]!;
    },
    { slot, state },
  );

// Wait for the app to sample the pressed level, then the released one, so a
// skipped frame cannot swallow the tap or merge it into the next press.
const tapPad = async (page: Page, slot: number, buttons: number[]) => {
  const pressed = await setPad(page, slot, { buttons });
  await expect
    .poll(
      () =>
        page.evaluate(
          (slot) => (window as unknown as FakePads).__fakePadSamples[slot],
          slot,
        ),
      { timeout: 10_000 },
    )
    .toBeGreaterThan(pressed);
  const released = await setPad(page, slot, { buttons: [] });
  await expect
    .poll(
      () =>
        page.evaluate(
          (slot) => (window as unknown as FakePads).__fakePadSamples[slot],
          slot,
        ),
      { timeout: 10_000 },
    )
    .toBeGreaterThan(released);
};

// Hold a pad's direction until the app's own frame samples it and the given
// condition sees the effect, then release: a whole 300 ms tap can fall between
// two frames at this VM's low frame rate and never be polled.
const holdUntil = async (
  page: Page,
  slot: number,
  buttons: number[],
  until: () => Promise<boolean>,
) => {
  await setPad(page, slot, { buttons });
  await expect.poll(until, { timeout: 10_000 }).toBe(true);
  await setPad(page, slot, { buttons: [] });
};

// Two of the app's own frames: the select spends a direction pressed in the
// tick right after a held horizontal (0x414770), so a pad arrow following key
// presses in the same frame would read as the same held axis and do nothing.
const settleFrames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );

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
// single select the title does, and a fresh Pad 2 X joins it. A press that
// lands while the title is still loading T2 is dropped, so the caller
// reloads and retries the journey.
const toJoinedSelect = async (page: Page) => {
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
};

const toJoinedMatch = async (page: Page) => {
  const health = page.locator('[aria-label="Match health"]');
  const opponent = page.getByLabel('Opponent health');
  await expect(async () => {
    await toJoinedSelect(page);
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
  await expect(page.getByRole('application')).toHaveAttribute(
    'aria-label',
    /Player 2 uses the arrow keys/,
  );

  // The loaded round seats both humans at full life (the helper waited for
  // the opponent's meter, which the load sets last).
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

// HPA-1219: the same joined VS with both pads active, one seat each. Pad 2's
// arrows move only the joined 2P cursor, each pad picks its own side, and in
// the live round each pad moves and punches its own fighter (the first test
// drives 1P from the keyboard and Pad 2 alone).
test('drives the joined local VS with both pads, one seat each', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await installPads(page);
  await page.goto('/');
  await waitReady(page);

  const health = page.locator('[aria-label="Match health"]');
  const opponentHp = page.getByLabel('Opponent health');
  await expect(async () => {
    await toJoinedSelect(page);
    const before = (await selectState(page))!;
    // The real keyboard arrows are 2P's own keys once joined: they move
    // only the 2P cursor, never the 1P one. (The pad checks follow.)
    await page.keyboard.press('ArrowRight');
    await expect
      .poll(
        async () => {
          const hover = (await selectState(page))?.hover[1];
          return hover !== undefined && hover >= 0 && hover !== before.hover[1];
        },
        { timeout: 10_000 },
      )
      .toBe(true);
    const arrowed = (await selectState(page))!;
    expect(arrowed.hover[0]).toBe(before.hover[0]);
    await expect
      .poll(
        async () => {
          const state = await selectState(page);
          return (
            state?.hover[1] === arrowed.hover[1] && state.tick > arrowed.tick
          );
        },
        { timeout: 10_000 },
      )
      .toBe(true);
    await page.keyboard.press('ArrowLeft');
    await expect
      .poll(async () => (await selectState(page))?.hover[1] ?? -1, {
        timeout: 10_000,
      })
      .toBe(before.hover[1]);
    expect((await selectState(page))!.hover[0]).toBe(before.hover[0]);
    await settleFrames(page);
    // Pad 2's arrow moves only the joined 2P cursor; the 1P one stays.
    await holdUntil(
      page,
      1,
      [15],
      async () =>
        ((await selectState(page))?.hover[1] ?? -1) !== before.hover[1],
    );
    await settleFrames(page);
    const two = (await selectState(page))!;
    expect(two.hover[1]).not.toBe(before.hover[1]);
    expect(two.hover[0]).toBe(before.hover[0]);
    // Pad 1's own arrow moves only its cursor.
    await holdUntil(
      page,
      0,
      [15],
      async () => ((await selectState(page))?.hover[0] ?? -1) !== two.hover[0],
    );
    const one = (await selectState(page))!;
    expect(one.hover[0]).not.toBe(two.hover[0]);
    expect(one.hover[1]).toBe(two.hover[1]);
    // Each pad picks its own side: Pad 1's pick leaves 2P undecided.
    await tapPad(page, 0, [2]);
    await expect
      .poll(async () => (await selectState(page))?.decided[0], {
        timeout: 10_000,
      })
      .toBe(true);
    expect((await selectState(page))?.decided).toEqual([true, false]);
    // Pad 2's own pick starts the round, both humans seated at the picked
    // pair's own full life.
    await tapPad(page, 1, [2]);
    await expect(health).toContainText('Versus: 2P', { timeout: 60_000 });
    await expect.poll(() => metersFull(page), { timeout: 60_000 }).toBe(true);
  }).toPass({ timeout: 150_000 });

  // Outlast the walk-in, then prove each seat reads only its own pad: Pad 2
  // walks right, away from the 1P seat, which must not move. The live match
  // must be the joined one, not the practice match under its load.
  await page.waitForFunction(
    () => {
      const scene = (
        globalThis as typeof globalThis & {
          __scwuScene?: { match?: { versus?: boolean } };
        }
      ).__scwuScene;
      return (
        !!scene?.match?.versus &&
        (document
          .querySelector('[aria-label="Match health"]')
          ?.textContent.includes('Round: live') ??
          false)
      );
    },
    null,
    { timeout: 90_000 },
  );
  await page.waitForTimeout(1500);
  const playerHp = page.getByLabel('Player health');
  const opponentMax = Number(await opponentHp.getAttribute('aria-valuemax'));
  const playerMax = Number(await playerHp.getAttribute('aria-valuemax'));
  const [one, two] = [await fighterX(page, 0), await fighterX(page, 1)];
  expect(one).not.toBeNull();
  expect(two).not.toBeNull();
  // The real keyboard arrows are 2P's keys in the live round too: ArrowRight
  // walks only the 2P seat and ArrowLeft walks it back, 1P never moving.
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => fighterX(page, 1), { timeout: 10_000 })
    .toBeGreaterThan(two!);
  expect(await fighterX(page, 0)).toBe(one);
  const walked = (await fighterX(page, 1))!;
  await page.keyboard.press('ArrowLeft');
  await expect
    .poll(() => fighterX(page, 1), { timeout: 10_000 })
    .toBeLessThan(walked);
  expect(await fighterX(page, 0)).toBe(one);
  // Pad 2's D-pad walks it right as well; only its own seat moves.
  const beforePad = (await fighterX(page, 1))!;
  await holdUntil(
    page,
    1,
    [15],
    async () => ((await fighterX(page, 1)) ?? beforePad) > beforePad,
  );
  await expect
    .poll(() => fighterX(page, 1), { timeout: 10_000 })
    .toBeGreaterThan(beforePad);
  expect(await fighterX(page, 0)).toBe(one);

  // Pad 1 walks in and punches the 2P seat.
  for (let i = 0; i < 10; i++) {
    await setPad(page, 0, { buttons: [15] });
    await page.waitForTimeout(400);
    await setPad(page, 0, { buttons: [] });
    await page.waitForTimeout(150);
    await tapPad(page, 0, [2]);
    if (Number(await opponentHp.textContent()) < opponentMax) break;
  }
  await expect
    .poll(async () => Number(await opponentHp.textContent()), {
      timeout: 20_000,
    })
    .toBeLessThan(opponentMax);

  // Pad 2 walks back left and punches the 1P seat: the second human's own
  // word, not the CPU's.
  for (let i = 0; i < 10; i++) {
    await setPad(page, 1, { buttons: [14] });
    await page.waitForTimeout(400);
    await setPad(page, 1, { buttons: [] });
    await page.waitForTimeout(150);
    await tapPad(page, 1, [2]);
    if (Number(await playerHp.textContent()) < playerMax) break;
  }
  await expect
    .poll(async () => Number(await playerHp.textContent()), { timeout: 20_000 })
    .toBeLessThan(playerMax);
  await expect(health).toContainText('Versus: 2P');
  expect(errors).toEqual([]);
});
