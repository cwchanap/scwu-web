import { expect, test, type Page } from '@playwright/test';

// HPA-1219: a local two-player VS through the shipped title and select with a
// test-side standard-pad snapshot. The snapshot is installed before boot in
// the page's own navigator.getGamepads, so the scene polls it like a real pad;
// there is no game hook or test-only API. Rules (edges, queues, boundaries)
// stay in the Vitest suite (input.test.ts, select.test.ts, scene.test.ts).

interface PadState {
  buttons: number[];
  axes: number[];
}
interface FakePads {
  __fakePads: (PadState | null)[];
}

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

// The title's first press opens its menu, the down press moves to VS single
// and the next button chooses it. A press that lands while the title is still
// loading T2 is dropped, so a failed attempt reloads and retries the whole
// journey until the match announces the joined round.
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
    // The title screens still sit over the boot practice match (Ryuko vs
    // Zoma); its 490 is the marker that no new match has started yet.
    const idle = await opponent.textContent();
    expect(idle).toBe('490');
    for (const key of ['g', 's', 'g']) {
      await page.keyboard.press(key, { delay: 60 });
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(800);
    // A fresh 2P attack joins VS single; it cannot confirm either side.
    await tapPad(page, 1, [2]);
    await page.waitForTimeout(1500);
    expect(await opponent.textContent()).toBe(idle);
    // Player 1 picks Ryuko with its own key. The 2P seat must still be
    // undecided, so the select cannot close: if the joining press had
    // confirmed 2P this wait would start the new match (510).
    await page.keyboard.press('g');
    await page.waitForTimeout(2500);
    expect(await opponent.textContent()).toBe(idle);
    // Only this second fresh 2P press picks 2P and lets the match start.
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
