import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  connectNeutral,
  holdUntil,
  installPads,
  padSamples,
  setPad,
  settleFrames,
  tapPad,
} from '../pad';
import { SUMMONABLE } from '../roster';
import { opponentValue } from '../training';

// HPA-1220 browser journeys for the Controls tab and live rebinding: the
// keyboard rebind-and-move path, the fix-round journeys (preferred column
// across fixed Move rows, a stale close vs a new capture, middle-click
// suppression while listening) and the stubbed-pad paths (navigation,
// cheats, controller capture, held-B close, summon). Ownership/validation
// permutations stay in the Vitest suite (input.test.ts, menu.test.ts).

const waitReady = async (page: Page) => {
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
    timeout: 90_000,
  });
  await expect(failed).toBeHidden();
};

// The select screen's tick through the E2E bundle's existing `__scwuScene`
// surface (the one local-versus.spec.ts reads; production defines no such
// global). It exists only after a match has run — on a fresh title the
// frame wait below stands in.
const selectTick = (page: Page) =>
  page.evaluate(() => {
    const select = (
      globalThis as typeof globalThis & {
        __scwuScene?: { select?: { tick?: number } };
      }
    ).__scwuScene?.select;
    return typeof select?.tick === 'number' ? select.tick : null;
  });

// The match's own tick counter (br-chaos.spec.ts reads the same field):
// progress measured in simulation ticks, immune to wall-clock dilation.
const matchTicks = (page: Page) =>
  page.evaluate(() => {
    const match = (
      globalThis as typeof globalThis & {
        __scwuScene?: { match?: { roundTicks?: number } };
      }
    ).__scwuScene?.match;
    return typeof match?.roundTicks === 'number' ? match.roundTicks : null;
  });

// Wait until the app has stepped since now: a select-tick advance when the
// surface is there, else two rendered frames. Either way the wait ends on
// the app's own cadence, never a wall-clock guess.
const awaitAppStep = async (page: Page) => {
  const before = await selectTick(page);
  if (before === null) {
    await settleFrames(page);
    return;
  }
  await expect
    .poll(
      async () => {
        const tick = await selectTick(page);
        return tick === null || tick > before;
      },
      { timeout: 10_000 },
    )
    .toBe(true);
};

const waitFrames = async (page: Page, frames: number) => {
  for (let i = 0; i < frames; i++) await settleFrames(page);
};

// --- Screen-state gates for the title screens ---
// The title/select screens publish no DOM state (the E2E scene surface
// exists only once a match has run), so consumption there is read off the
// canvas the way mode-select.spec.ts and summon.spec.ts sample it: decoded
// screenshots, compared in the page. T2's attract frame is static, which
// makes it an exact oracle: still 0% differing pixels, its skip 2.15%.
const canvasShot = (page: Page) => page.screenshot();

// Percent of pixels differing between `before` and a fresh screenshot.
const shotDiffPct = async (page: Page, before: Buffer) => {
  const now = await page.screenshot();
  return page.evaluate(
    async ({ da, db }) => {
      const load = async (src: string) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, c.width, c.height).data;
      };
      const [pa, pb] = await Promise.all([load(da), load(db)]);
      const n = Math.min(pa.length, pb.length);
      let d = 0;
      for (let i = 0; i < n; i += 4)
        if (
          Math.abs(pa[i] - pb[i]) > 16 ||
          Math.abs(pa[i + 1] - pb[i + 1]) > 16 ||
          Math.abs(pa[i + 2] - pb[i + 2]) > 16
        )
          d++;
      return (d / (n / 4)) * 100;
    },
    {
      da: 'data:image/png;base64,' + before.toString('base64'),
      db: 'data:image/png;base64,' + now.toString('base64'),
    },
  );
};

// Mean RGB sum of the title menu's first item rect (960x720 scene coords;
// TITLE.items in the exported ui data, scaled 1.5x). The menu cursor sits
// on it at place 0 (~600-616 sampled) and leaves it on place 1 (~548).
const titleItem0Lum = async (page: Page) => {
  const box = (await page.locator('.arena canvas').boundingBox())!;
  const shot = await page.screenshot();
  return page.evaluate(
    async ({ data, box, ratio }) => {
      const img = new Image();
      img.src = data;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const x = Math.round((box.x + (320 / 960) * box.width) * ratio);
      const y = Math.round((box.y + (572 / 720) * box.height) * ratio);
      const w = Math.max(1, Math.round((240 / 960) * box.width * ratio));
      const h = Math.max(1, Math.round((16 / 720) * box.height * ratio));
      const d = ctx.getImageData(x, y, w, h).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
      return Math.round(sum / (d.length / 4));
    },
    {
      data: 'data:image/png;base64,' + shot.toString('base64'),
      box,
      ratio: await page.evaluate(() => devicePixelRatio),
    },
  );
};

// A press consumed under observation: hold the key until the named screen
// predicate first holds, then release and poll until the screen is quiet
// again — the title/select latch ignores pressed edges while any key is
// down (`select.ts` Title control), so the next press starts from a
// released, settled screen. Every phase fails loudly on its own timeout.
const pressGated = async (
  page: Page,
  key: string,
  gate: () => Promise<boolean>,
  quiet: () => Promise<boolean>,
) => {
  await page.keyboard.down(key);
  await expect.poll(gate, { timeout: 15_000, intervals: [300] }).toBe(true);
  await page.keyboard.up(key);
  await expect.poll(quiet, { timeout: 15_000, intervals: [300] }).toBe(true);
};

// Into a practice battle, as the smoke journeys: a button skips T2, down
// picks VS single, both cursors rest on Ryuko and start. Each press is
// hold → observe effect → release → observe quiet, gated on screen state
// (T2-skip pixel diff, menu-cursor luminance, select-sheet diff); the two
// select picks have no observable before the match loads, so each is
// held until the match's own meters answer it.
const enterPractice = async (page: Page) => {
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  const health = page.locator('[aria-label="Match health"]');
  await page.reload();
  await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
    timeout: 30_000,
  });
  await expect(failed).toBeHidden();
  const t2Shot = await canvasShot(page);
  await pressGated(
    page,
    'g',
    async () => (await shotDiffPct(page, t2Shot)) > 0.5,
    async () => (await shotDiffPct(page, t2Shot)) > 0.5,
  );
  await pressGated(
    page,
    's',
    async () => (await titleItem0Lum(page)) < 575,
    async () => (await titleItem0Lum(page)) < 575,
  );
  const menuShot = await canvasShot(page);
  await pressGated(
    page,
    'g',
    async () => (await shotDiffPct(page, menuShot)) > 10,
    async () => (await shotDiffPct(page, menuShot)) > 10,
  );
  // The picks, each consumed under observation: the first pick decides
  // 1P (any button chooses, `select.ts:535`) and hands off to 2P with the
  // held edge spent, so the same hold cannot decide 2P — release, then a
  // fresh press decides it. The match meters answer jointly; each phase
  // is gated on its own observable (sheet diff for 1P, meters for 2P).
  const sheetShot = await canvasShot(page);
  await page.keyboard.down('g');
  await expect
    .poll(async () => (await shotDiffPct(page, sheetShot)) > 0.5, {
      timeout: 15_000,
      intervals: [300],
    })
    .toBe(true);
  await page.keyboard.up('g');
  await expect
    .poll(async () => (await shotDiffPct(page, sheetShot)) > 0.5, {
      timeout: 15_000,
      intervals: [300],
    })
    .toBe(true);
  await page.keyboard.down('g');
  await expect(health).toContainText('510 510', { timeout: 30_000 });
  await page.keyboard.up('g');
  await expect(health).toContainText('Round: live', { timeout: 90_000 });
  return { menu, health, dialog: page.getByRole('dialog', { name: 'Menu' }) };
};

const openControls = async (page: Page) => {
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Controls', exact: true }).click();
  await expect(dialog.locator('section[aria-label="Controls"]')).toBeVisible();
  return dialog;
};

const bindCell = (dialog: Locator, action: string, device: string) =>
  dialog.locator(`[data-bind-cell="${device}"][data-action="${action}"]`);

const focusedLabel = (page: Page) =>
  page.evaluate(
    () => document.activeElement?.getAttribute('aria-label') ?? null,
  );

const actionOf = (healthText: string | null) =>
  /Action:\s*([^\n]*)/.exec(healthText ?? '')?.[1]?.trim();

// Hold a key across rendered frames and read the reported Action: a bound
// movement key leaves idle well within them, an unbound one never does.
const holdKeyAction = async (page: Page, key: string) => {
  await page.keyboard.down(key);
  await waitFrames(page, 6); // twelve rendered frames, held
  const action = actionOf(
    await page.locator('[aria-label="Match health"]').textContent(),
  );
  await page.keyboard.up(key);
  await awaitAppStep(page);
  return action;
};

test('a rebound movement key drives the match, survives reload, resets', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await waitReady(page);
  const { health } = await enterPractice(page);
  await expect(health).toContainText('Action: idle');

  // Rebind 1P Right: KeyD → KeyC through the Controls tab.
  const dialog = await openControls(page);
  const rightCell = bindCell(dialog, 'right', 'keyboard');
  await expect(rightCell).toHaveAttribute('aria-label', '1P Right keyboard: D');
  await rightCell.click();
  await expect(rightCell).toHaveText('Press a key…');
  await page.keyboard.press('c');
  await expect(rightCell).toHaveAttribute('aria-label', '1P Right keyboard: C');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = localStorage.getItem('scwu.controls');
        return raw ? JSON.parse(raw)[0].keys.right : null;
      }),
    )
    .toBe('KeyC');
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();

  // The new key moves, the old one is neutral.
  await expect(health).toContainText('Action: idle');
  await page.keyboard.down('c');
  await expect(health).toContainText(/Action: (back)?walk/);
  await page.keyboard.up('c');
  await expect(health).toContainText('Action: idle');
  expect(await holdKeyAction(page, 'd')).toBe('idle');

  // A reload keeps the binding active from the first screen — proven on
  // the title itself, reached directly after the reload (no match first,
  // no Menu visit): on T2's static attract frame the old D must not skip
  // it (0% pixel diff), H (kick, untouched) skips it, the rebound C
  // (Right moves the title cursor down, 0x40830b) drops the first item's
  // luminance as the cursor leaves it for VS single, and confirming
  // there lands the select sheet; two picks then start the match. A
  // binding applied only at match start fails every gate here.
  await page.reload();
  await waitReady(page);
  const t2Shot = await canvasShot(page);
  await page.keyboard.down('d');
  await settleFrames(page);
  await page.keyboard.up('d');
  await settleFrames(page);
  expect(await shotDiffPct(page, t2Shot)).toBe(0);
  await pressGated(
    page,
    'h',
    async () => (await shotDiffPct(page, t2Shot)) > 0.5,
    async () => (await shotDiffPct(page, t2Shot)) > 0.5,
  );
  await pressGated(
    page,
    'c',
    async () => (await titleItem0Lum(page)) < 575,
    async () => (await titleItem0Lum(page)) < 575,
  );
  const menuShot = await canvasShot(page);
  await pressGated(
    page,
    'g',
    async () => (await shotDiffPct(page, menuShot)) > 10,
    async () => (await shotDiffPct(page, menuShot)) > 10,
  );
  // Both picks consumed under observation (see enterPractice's comment):
  // held G decides 1P (sheet diff), release, fresh G decides 2P (meters).
  const sheetShot = await canvasShot(page);
  await page.keyboard.down('g');
  await expect
    .poll(async () => (await shotDiffPct(page, sheetShot)) > 0.5, {
      timeout: 15_000,
      intervals: [300],
    })
    .toBe(true);
  await page.keyboard.up('g');
  await expect
    .poll(async () => (await shotDiffPct(page, sheetShot)) > 0.5, {
      timeout: 15_000,
      intervals: [300],
    })
    .toBe(true);
  await page.keyboard.down('g');
  await expect(health).toContainText('510 510', { timeout: 30_000 });
  await page.keyboard.up('g');
  await expect(health).toContainText('Round: live', { timeout: 90_000 });
  await expect(health).toContainText('Action: idle');
  await page.keyboard.down('c');
  await expect(health).toContainText(/Action: (back)?walk/);
  await page.keyboard.up('c');
  await expect(health).toContainText('Action: idle');
  expect(await holdKeyAction(page, 'd')).toBe('idle');

  // Reset 1P restores the default cohort.
  const resetDialog = await openControls(page);
  await resetDialog
    .getByRole('button', { name: 'Reset 1P to defaults' })
    .click();
  await expect(bindCell(resetDialog, 'right', 'keyboard')).toHaveAttribute(
    'aria-label',
    '1P Right keyboard: D',
  );
  await resetDialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(resetDialog).toBeHidden();
  await expect(health).toContainText('Action: idle');
  await page.keyboard.down('d');
  await expect(health).toContainText(/Action: (back)?walk/);
  await page.keyboard.up('d');
  await expect(health).toContainText('Action: idle');
  expect(await holdKeyAction(page, 'c')).toBe('idle');
  expect(errors).toEqual([]);
});

test('the preferred binding column crosses fixed Move rows and returns', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await installPads(page);
  await page.goto('/');
  await waitReady(page);
  await connectNeutral(page, 0);
  const dialog = await openControls(page);
  const punchPad = bindCell(dialog, 'punch', 'pad');
  // Controller cells take focus only with the pad connected.
  await expect(punchPad).toBeEnabled({ timeout: 15_000 });

  await bindCell(dialog, 'punch', 'keyboard').focus();
  expect(await focusedLabel(page)).toBe('1P Punch keyboard: G');
  await page.keyboard.press('ArrowRight');
  expect(await focusedLabel(page)).toBe('1P Punch controller: X');
  // ↑ onto a fixed Move row: the controller cell cannot take focus, so the
  // keyboard cell is focused instead…
  await page.keyboard.press('ArrowUp');
  expect(await focusedLabel(page)).toBe('1P Down keyboard: S');
  await page.keyboard.press('ArrowUp');
  expect(await focusedLabel(page)).toBe('1P Up keyboard: W');
  await page.keyboard.press('ArrowDown');
  expect(await focusedLabel(page)).toBe('1P Down keyboard: S');
  // …and ↓ back to the Attack row restores the preferred Controller cell.
  await page.keyboard.press('ArrowDown');
  expect(await focusedLabel(page)).toBe('1P Punch controller: X');
  expect(errors).toEqual([]);
});

test('a stale close after reopen cannot cancel the new capture', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await waitReady(page);
  const dialog = await openControls(page);
  const rightCell = bindCell(dialog, 'right', 'keyboard');
  const kickCell = bindCell(dialog, 'kick', 'keyboard');
  await rightCell.click();
  await expect(rightCell).toHaveText('Press a key…');

  // Replay the race in one turn, as smoke's stale-close test does: cancel
  // the first capture, close (queueing the close event), reopen at once,
  // and start a second capture before the queued close fires. The stale
  // close must be dropped whole — capture and seal included.
  await page.evaluate(() => {
    const d = document.querySelector<HTMLDialogElement>('dialog.menu')!;
    const cell = (action: string) =>
      d.querySelector<HTMLElement>(
        `[data-bind-cell="keyboard"][data-action="${action}"]`,
      )!;
    cell('right').click(); // cancel the first capture
    d.close();
    d.showModal();
    cell('kick').click(); // the new visit's capture
  });
  // Let the queued close task and a few rendered frames pass it by.
  await waitFrames(page, 2);
  await expect(dialog).toBeVisible();
  await expect(kickCell).toHaveText('Press a key…');

  // It still listens: a fresh key assigns.
  await page.keyboard.press('c');
  await expect(kickCell).toHaveAttribute('aria-label', '1P Kick keyboard: C');
  expect(errors).toEqual([]);
});

test('middle-clicking Move list while listening opens nothing, then works', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await waitReady(page);
  const dialog = await openControls(page);
  const cell = bindCell(dialog, 'kick', 'keyboard');
  await cell.click();
  await expect(cell).toHaveText('Press a key…');
  const moveList = dialog.getByRole('link', { name: 'Move list ↗' });

  // While listening, a middle-click is suppressed: no tab, the capture
  // still waits.
  const pages = page.context().pages().length;
  await moveList.click({ button: 'middle' });
  await waitFrames(page, 2);
  expect(page.context().pages().length).toBe(pages);
  await expect(dialog).toBeVisible();
  await expect(cell).toHaveText('Press a key…');

  // Esc cancels the capture (not the dialog); the link works again by
  // middle-click, left-click and Enter alike.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(cell).not.toHaveText('Press a key…');
  // A middle-click opens its tab through the browser UI rather than a
  // renderer popup, so the new page is read off the context's page list.
  for (const activate of [
    () => moveList.click({ button: 'middle' }),
    () => moveList.click(),
    async () => {
      await moveList.focus();
      await page.keyboard.press('Enter');
    },
  ]) {
    const beforePages = page.context().pages();
    await activate();
    await expect
      .poll(() => page.context().pages().length, { timeout: 15_000 })
      .toBeGreaterThan(beforePages.length);
    const popup = page
      .context()
      .pages()
      .find((p) => !beforePages.includes(p))!;
    await expect.poll(() => popup.url()).toContain('instructions.html');
    await popup.close();
  }
  expect(errors).toEqual([]);
});

test('pad Start, tabs, D-pad/stick, A and cheats incl. a nullable row', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await installPads(page);
  await page.goto('/');
  await waitReady(page);
  await connectNeutral(page, 0);
  const dialog = page.getByRole('dialog', { name: 'Menu' });

  // Start opens; RB/LB cycle Match → Cheats → Controls → Match → (LB back).
  await tapPad(page, 0, [9]);
  await expect(dialog).toBeVisible();
  const section = (name: string) =>
    dialog.locator(`section[aria-label="${name}"]`);
  await tapPad(page, 0, [5]); // RB
  await expect(section('Cheats')).toBeVisible();
  await tapPad(page, 0, [5]);
  await expect(section('Controls')).toBeVisible();
  await tapPad(page, 0, [5]); // wraps to Match
  await expect(section('Match')).toBeVisible();
  await tapPad(page, 0, [4]); // LB wraps back to Controls
  await expect(section('Controls')).toBeVisible();
  await tapPad(page, 0, [4]); // LB again steps back to Cheats
  await expect(section('Cheats')).toBeVisible();
  await tapPad(page, 0, [5]);
  await tapPad(page, 0, [5]);
  await expect(section('Match')).toBeVisible();

  // D-pad ↓ from the bare dialog focuses the first row (Opponent); D-pad →
  // steps it, and the stick ← steps it back.
  await tapPad(page, 0, [13]);
  await expect(
    dialog.getByRole('button', { name: 'Previous opponent' }),
  ).toBeFocused();
  await tapPad(page, 0, [15]);
  await expect(opponentValue(dialog)).toHaveText('Guard');
  await holdUntil(
    page,
    0,
    [],
    async () => (await opponentValue(dialog).textContent())?.trim() === 'Stand',
    [-1, 0],
  );

  // RB to Cheats; ↓ focuses Cheat mode; A toggles it on.
  await tapPad(page, 0, [5]);
  await expect(section('Cheats')).toBeVisible();
  await tapPad(page, 0, [13]);
  expect(
    await page.evaluate(
      () =>
        document.activeElement?.closest('label')?.textContent?.trim() ?? null,
    ),
  ).toBe('Cheat mode');
  await tapPad(page, 0, [0]);
  await expect(dialog.getByLabel('Cheat mode')).toBeChecked();

  // ↓ past Reset all to HP ×; → steps it to 2.
  await tapPad(page, 0, [13]);
  expect(
    await page.evaluate(() => document.activeElement?.textContent?.trim()),
  ).toBe('Reset all');
  await tapPad(page, 0, [13]);
  await expect(
    dialog.getByRole('button', { name: 'Decrease HP ×' }),
  ).toBeFocused();
  await tapPad(page, 0, [15]);
  await expect(dialog.getByLabel('HP ×', { exact: true })).toHaveValue('2');

  // Walk to the nullable B.R. row and step it: null → 0 → 50 → 0 → null.
  const hpPerKill = dialog.getByLabel('HP per kill', { exact: true });
  for (let i = 0; i < 30; i++) {
    const field = await page.evaluate(
      () =>
        document.activeElement?.closest<HTMLElement>('[data-cheat-field]')
          ?.dataset.cheatField ?? null,
    );
    if (field === 'brHpPerKill') break;
    await tapPad(page, 0, [13]);
  }
  await expect(hpPerKill).toBeFocused();
  await tapPad(page, 0, [15]);
  await expect(hpPerKill).toHaveValue('0');
  await tapPad(page, 0, [15]);
  await expect(hpPerKill).toHaveValue('50');
  await tapPad(page, 0, [14]);
  await expect(hpPerKill).toHaveValue('0');
  await tapPad(page, 0, [14]);
  await expect(hpPerKill).toHaveValue('');
  expect(errors).toEqual([]);
});

test('pad controller capture: View cancels, D-pad refuses, conflict rebinds', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await installPads(page);
  await page.goto('/');
  await waitReady(page);
  await enterPractice(page);
  // enterPractice reloads, which resets the stub's slots: connect neutral
  // only now, or the first held button seeds as blocked on (re)connect.
  await connectNeutral(page, 0);
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  await tapPad(page, 0, [9]); // Start opens
  await expect(dialog).toBeVisible();
  await tapPad(page, 0, [5]); // RB → Cheats
  await tapPad(page, 0, [5]); // RB → Controls
  await expect(dialog.locator('section[aria-label="Controls"]')).toBeVisible();

  const punchPad = bindCell(dialog, 'punch', 'pad');
  const hitUpPad = bindCell(dialog, 'hitUp', 'pad');
  await expect(punchPad).toBeEnabled({ timeout: 15_000 });
  // Walk ↓ to the Punch row's keyboard cell, → onto its controller cell.
  for (let i = 0; i < 12; i++) {
    if ((await focusedLabel(page)) === '1P Punch keyboard: G') break;
    await tapPad(page, 0, [13]);
  }
  expect(await focusedLabel(page)).toBe('1P Punch keyboard: G');
  await tapPad(page, 0, [15]);
  expect(await focusedLabel(page)).toBe('1P Punch controller: X');

  // A starts the controller capture; View cancels it unchanged.
  await tapPad(page, 0, [0]);
  await expect(punchPad).toHaveText('Press a button…');
  await tapPad(page, 0, [8]);
  await expect(punchPad).toHaveAttribute(
    'aria-label',
    '1P Punch controller: X',
  );

  // A again, then a D-pad press: refused by name, nothing assigned.
  await tapPad(page, 0, [0]);
  await expect(punchPad).toHaveText('Press a button…');
  await tapPad(page, 0, [15]);
  await expect(dialog.locator('.note')).toContainText(
    "can't be bound to an attack",
    { timeout: 15_000 },
  );
  await expect(punchPad).toHaveAttribute(
    'aria-label',
    '1P Punch controller: X',
  );

  // A once more; Y (Hit Up's button) assigns to Punch and displaces Hit Up.
  await tapPad(page, 0, [0]);
  await expect(punchPad).toHaveText('Press a button…');
  await tapPad(page, 0, [3]);
  await expect(punchPad).toHaveAttribute(
    'aria-label',
    '1P Punch controller: Y',
  );
  await expect(hitUpPad).toHaveAttribute(
    'aria-label',
    '1P Hit Up controller: not set',
  );
  await expect(dialog.locator('.note')).toContainText(
    'moved to Punch from 1P Hit Up',
  );

  // B closes; the rebound button drives gameplay from a fresh press.
  await tapPad(page, 0, [1]);
  await expect(dialog).toBeHidden();
  const opponentHp = page.getByLabel('Opponent health');
  const health = page.locator('[aria-label="Match health"]');
  // Walk right until the reported Action is walk-shaped — loudly, no
  // swallow-and-release: if walking never arrives the test fails here —
  // then punch with the rebound button.
  const punchWithY = async () => {
    for (let i = 0; i < 10; i++) {
      await page.keyboard.down('d');
      await expect
        .poll(async () => actionOf(await health.textContent()) ?? '', {
          timeout: 10_000,
        })
        .toMatch(/^(back)?walk/);
      await page.keyboard.up('d');
      await tapPad(page, 0, [3]);
      if (Number(await opponentHp.textContent()) < 510) return;
    }
  };
  await punchWithY();
  await expect
    .poll(async () => Number(await opponentHp.textContent()), {
      timeout: 20_000,
    })
    .toBeLessThan(510);

  // …and after a reload, from the first load's bindings — proven on the
  // title and select sheet directly after the reload (no match first).
  // T2's skip proves nothing about which action a button carries (any
  // pressed control skips it, `select.ts` Title), so the Punch-specific
  // proof is one screen later: `CharacterSelect.choose` takes any button
  // but records `buttonIndex(pressed)` as the seat's palette
  // (`select.ts:535`), and Y as Hit Up sits at bit 5 while Punch's
  // palette is bit 7 — the decided 1P face repaints in the palette it
  // was picked with. Faster and input-independent: hold X (Punch's old
  // button, now unbound) and Y reaches the sheet with no decision at
  // all; hold Y (the rebound Punch) and the decision lands immediately —
  // the same held Y as Hit Up would need the sheet's 100-tick wait
  // plus a second seat's pick before any palette shows.
  await page.reload();
  await waitReady(page);
  await connectNeutral(page, 0);
  const t2Shot = await canvasShot(page);
  await tapPad(page, 0, [2]); // X: now unbound — T2's static frame exact
  await settleFrames(page);
  expect(await shotDiffPct(page, t2Shot)).toBe(0);
  await tapPad(page, 0, [3]); // Y: skips T2 (any control would)
  await expect
    .poll(async () => (await shotDiffPct(page, t2Shot)) > 0.5, {
      timeout: 15_000,
      intervals: [300],
    })
    .toBe(true);
  await tapPad(page, 0, [13]); // D-pad down (fixed): cursor to VS single
  await expect
    .poll(async () => (await titleItem0Lum(page)) < 575, {
      timeout: 15_000,
      intervals: [300],
    })
    .toBe(true);
  const menuShot = await canvasShot(page);
  await tapPad(page, 0, [3]); // Y confirms VS single
  await expect
    .poll(async () => (await shotDiffPct(page, menuShot)) > 10, {
      timeout: 15_000,
      intervals: [300],
    })
    .toBe(true);
  const sheetShot = await canvasShot(page);
  await tapPad(page, 0, [2]); // X on the sheet: still bound to nothing
  await settleFrames(page);
  // Sheet idle drift (cursor bob) measured ~0.6–1.7% over seconds; a
  // decision repaints ~13% at once — the negative bound sits between.
  expect(await shotDiffPct(page, sheetShot)).toBeLessThan(3);
  // Y held decides 1P (Punch's palette, `select.ts:535`); the handoff
  // spends the held edge, so release, then a fresh Y decides 2P.
  await setPad(page, 0, { buttons: [3] });
  await expect
    .poll(async () => (await shotDiffPct(page, sheetShot)) > 0.5, {
      timeout: 15_000,
      intervals: [300],
    })
    .toBe(true);
  await setPad(page, 0, { buttons: [] });
  await expect
    .poll(async () => (await shotDiffPct(page, sheetShot)) > 0.5, {
      timeout: 15_000,
      intervals: [300],
    })
    .toBe(true);
  await tapPad(page, 0, [3]); // pick 2P
  await expect(health).toContainText('510 510', { timeout: 30_000 });
  await expect(health).toContainText('Round: live', { timeout: 90_000 });
  await punchWithY();
  await expect
    .poll(async () => Number(await opponentHp.textContent()), {
      timeout: 20_000,
    })
    .toBeLessThan(510);
  expect(errors).toEqual([]);
});

test('closing with B held attacks only after release and a fresh press', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await installPads(page);
  await page.goto('/');
  await waitReady(page);
  const { menu, health } = await enterPractice(page);
  await connectNeutral(page, 0); // after enterPractice's reload (see above)
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  await expect(health).toContainText('Action: idle');

  // Record any Action leaving idle from now on — a leaked held B would
  // throw the moment the modal's seal lifts.
  const moved = await health.evaluateHandle((el) => {
    const seen = { yes: false };
    new MutationObserver(() => {
      seen.yes ||= !el.textContent?.includes('Action: idle');
    }).observe(el, { subtree: true, childList: true, characterData: true });
    return seen;
  });

  await menu.click();
  await expect(dialog).toBeVisible();
  const before = await padSamples(page, 0);
  await setPad(page, 0, { buttons: [1] }); // B, held…
  await expect
    .poll(() => padSamples(page, 0), { timeout: 10_000 })
    .toBeGreaterThan(before);
  await expect(dialog).toBeHidden({ timeout: 15_000 }); // …closes the Menu
  // Hold B down for a bounded span of actual match ticks (280 = 2.8 s of
  // game time, however slow the host's wall clock runs), still no throw.
  const heldFrom = (await matchTicks(page)) ?? 0;
  await expect
    .poll(async () => (await matchTicks(page)) ?? 0, {
      timeout: 30_000,
    })
    .toBeGreaterThan(heldFrom + 280);
  expect(await moved.evaluate((s) => s.yes), 'no throw while B is held').toBe(
    false,
  );

  const released = await setPad(page, 0, { buttons: [] });
  await expect
    .poll(() => padSamples(page, 0), { timeout: 10_000 })
    .toBeGreaterThan(released);
  const releasedAt = (await matchTicks(page)) ?? 0;
  await expect
    .poll(async () => (await matchTicks(page)) ?? 0, {
      timeout: 30_000,
    })
    .toBeGreaterThan(releasedAt + 120);
  expect(
    await moved.evaluate((s) => s.yes),
    'release alone presses nothing',
  ).toBe(false);

  await tapPad(page, 0, [1]); // fresh press: B is Throw
  await expect
    .poll(() => moved.evaluate((s) => s.yes), { timeout: 10_000 })
    .toBe(true);
  expect(errors).toEqual([]);
});

test('pad navigates Summon side and grid, then confirms', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await installPads(page);
  await page.goto('/');
  await waitReady(page);
  const { menu } = await enterPractice(page);
  await connectNeutral(page, 0); // after enterPractice's reload (see above)
  const dialog = page.getByRole('dialog', { name: 'Menu' });

  await menu.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cheats' }).click();
  await dialog.getByLabel('Cheat mode').check();
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();
  await page.keyboard.press('Control+Backquote');
  await expect(dialog).toBeVisible();
  const tiles = dialog.getByRole('option');
  await expect(tiles).toHaveCount(SUMMONABLE);

  // → walks the grid to Zoma; ↑ from the top row focuses the Enemy side
  // with the cursor remembered; → on the side selects Partner; ↓ returns
  // to the remembered tile; A confirms him.
  await tapPad(page, 0, [15]);
  await expect(tiles.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(tiles.nth(1)).toBeFocused();
  await tapPad(page, 0, [12]);
  await expect(dialog.getByRole('button', { name: 'Enemy' })).toBeFocused();
  await expect(tiles.nth(1)).toHaveAttribute('aria-selected', 'true');
  await tapPad(page, 0, [15]);
  await expect(dialog.getByRole('button', { name: 'Partner' })).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Partner' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(tiles.nth(1)).toHaveAttribute('aria-selected', 'true');
  await tapPad(page, 0, [13]);
  await expect(tiles.nth(1)).toBeFocused();
  await tapPad(page, 0, [0]);
  await expect(dialog.locator('.note')).toContainText(
    'Zoma joined the fight.',
    {
      timeout: 30_000,
    },
  );
  expect(errors).toEqual([]);
});
