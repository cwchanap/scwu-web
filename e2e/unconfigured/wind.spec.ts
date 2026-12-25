import { expect, test, type Locator, type Page } from '@playwright/test';
import { WIND_SETTINGS } from '../../src/game/wind';
import { en } from '../../src/i18n/en';
import { ja } from '../../src/i18n/ja';
import {
  bootIntoBattle,
  sampleScene,
  startTrainingVsCpu,
  type SceneRect,
} from '../training';

// HPA-1050's e2e acceptance: the Menu's practice-only Wind row, the HUD
// arrow's pixels, the device save and the practice-only gate — through
// the page and player input only, no scene access and no test flags.

// The arrow's rectangle under the clock (hud.ts): the 15px italic bold
// tag centred at canvas (480, 87) between the CHEAT tag above (source
// y 44) and the B.R. CHAOS counter below (source y 104, which none of
// these battles shows). Wide enough for "WIND ◀◀" with its stroke; the
// sampleScene cyan count is tight (16 a channel) so the stage sky behind
// the arrow misses it and the count stays the arrow's solid glyphs.
const WIND_ARROW: SceneRect = { x: 420, y: 80, w: 120, h: 16 };

// The cyan margins, measured through this boot path: with the wind off
// the rect holds none of the arrow's colours (exactly 0), "WIND ▶" fills
// ≈150, a gale ≈200; the mean luminance repeats exactly, and the gale's
// brighter fill lifts it by ≈2.2.
const SHOWN_MIN = 60;

const arrowSample = async (page: Page) =>
  (await sampleScene(page, { arrow: WIND_ARROW })).arrow;

// The cyan pixels' horizontal extent (scene px). Both samples carry cyan
// (their counts are asserted first), so neither end is null.
const extent = (s: { cyanLeft: number | null; cyanRight: number | null }) =>
  s.cyanRight! - s.cyanLeft!;

// The arrow absent from the rect: every read counts exactly zero of the
// normal fill — `arrow`, the #7fe3ff clause alone, not `cyan`. In a live
// Vs. CPU round the CPU's near-white effects pass the gale fill's
// tolerance (a near-white pixel is within 16 of #e0fbff; measured: one
// read saw ~85 "cyan" pixels for a frame) and never the normal fill's,
// whose red channel 127 is far from any near-white. Two zero reads a
// second apart show the arrow absent; a burst spoils at most one of them.
const arrowAbsent = async (page: Page) => {
  let quiet = 0;
  const deadline = Date.now() + 12_000;
  while (quiet < 2 && Date.now() < deadline) {
    quiet = (await arrowSample(page)).arrow === 0 ? quiet + 1 : 0;
    await page.waitForTimeout(800);
  }
  expect(quiet).toBe(2);
};

// The Menu over the paused arena, on its Match tab.
const openMatchTab = async (menu: Locator, dialog: Locator) => {
  await menu.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Match', exact: true }).click();
};

const closeMenu = async (dialog: Locator) => {
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();
};

// Steps the row with ▶ until the value reads `label`; the row starts
// at Off, so a full cycle reaches anything.
const stepWindTo = async (dialog: Locator, label: string) => {
  const value = dialog.locator('[data-wind-value]');
  const next = dialog.getByRole('button', { name: 'Next wind' });
  for (let steps = 0; steps < WIND_SETTINGS.length; steps++) {
    await next.click();
    if ((await value.textContent()) === label) return;
  }
  throw new Error(`the wind never reached ${label}`);
};

test('the Wind row steps through its five values and wraps both ways', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto('/');
  const { menu, dialog } = await bootIntoBattle(page);
  await openMatchTab(menu, dialog);
  const value = dialog.locator('[data-wind-value]');
  const previous = dialog.getByRole('button', { name: 'Previous wind' });
  const next = dialog.getByRole('button', { name: 'Next wind' });
  await expect(value).toHaveText('Off');
  await expect(value).toHaveId('wind-value');
  await expect(value).toHaveAttribute('aria-live', 'polite');
  await expect(previous).toHaveAttribute('aria-describedby', 'wind-value');
  await expect(next).toHaveAttribute('aria-describedby', 'wind-value');
  for (const label of ['Right', 'Left', 'Gale right', 'Gale left']) {
    await next.click();
    await expect(value).toHaveText(label);
  }
  await next.click(); // Gale left wraps to Off
  await expect(value).toHaveText('Off');
  await next.focus();
  await page.keyboard.press('ArrowLeft'); // ← wraps to the other end
  await expect(value).toHaveText('Gale left');
});

test('the Wind row follows a language switch while the Menu is open', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto('/');
  const { menu, dialog } = await bootIntoBattle(page);
  await openMatchTab(menu, dialog);
  await stepWindTo(dialog, 'Right');
  await dialog.getByRole('button', { name: en.match.nextLanguage }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  const jaDialog = page.getByRole('dialog', {
    name: ja.menu.dialog,
    exact: true,
  });
  await expect(jaDialog.locator('[data-wind-value]')).toHaveText(
    ja.match.windValues.right,
  );
  await expect(
    jaDialog.getByText(ja.match.wind, { exact: true }),
  ).toBeVisible();
  // The whole Japanese sentence, placeholders filled: an English note
  // kept after the switch, or an unfilled {placeholder}, would fail here.
  const note = jaDialog.locator('.windnote');
  await expect(note).toHaveText(
    ja.match.windNotes.right
      .replace('{walk}', '20')
      .replace('{drift}', '60')
      .replace('{withIt}', '1.5')
      .replace('{intoIt}', '0.5'),
  );
  expect(await note.textContent()).not.toContain('{');
  await jaDialog.getByRole('button', { name: ja.match.nextWind }).click();
  await expect(jaDialog.locator('[data-wind-value]')).toHaveText(
    ja.match.windValues.left,
  );
});

test('the HUD arrow draws only with the wind and brightens in a gale', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto('/');
  const { menu, dialog } = await bootIntoBattle(page);
  const value = dialog.locator('[data-wind-value]');
  const next = dialog.getByRole('button', { name: 'Next wind' });

  // Off: the arrow and the streaks hide together.
  await openMatchTab(menu, dialog);
  await expect(value).toHaveText('Off');
  await closeMenu(dialog);
  const off = await arrowSample(page);
  expect(off.cyan).toBe(0);
  expect(off.arrow).toBe(0);

  // Right: the arrow shows under the clock.
  await openMatchTab(menu, dialog);
  await next.click();
  await expect(value).toHaveText('Right');
  await closeMenu(dialog);
  const right = await arrowSample(page);
  expect(right.cyan).toBeGreaterThan(SHOWN_MIN);
  // The normal fill alone must also clear SHOWN_MIN: an arrow count that
  // saw nothing would make the absence check below pass vacuously.
  expect(right.arrow).toBeGreaterThan(SHOWN_MIN);

  // Gale right: doubled arrows, brighter fill, thicker stroke.
  await openMatchTab(menu, dialog);
  await next.click(); // Right → Left
  await expect(value).toHaveText('Left');
  await next.click(); // Left → Gale right
  await expect(value).toHaveText('Gale right');
  await closeMenu(dialog);
  const gale = await arrowSample(page);
  expect(gale.cyan).toBeGreaterThan(right.cyan);
  expect(gale.lum).toBeGreaterThan(right.lum);
  // And wider: the doubled arrow reaches further across the rect.
  expect(extent(gale)).toBeGreaterThan(extent(right));
});

test('the saved wind plays before the Menu opens, and the Menu shows it', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto('/');
  const { menu, dialog } = await bootIntoBattle(page);
  await openMatchTab(menu, dialog);
  const value = dialog.locator('[data-wind-value]');
  const next = dialog.getByRole('button', { name: 'Next wind' });
  for (let steps = 0; steps < 4; steps++) await next.click(); // Off → Gale left
  await expect(value).toHaveText('Gale left');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('scwu.wind')))
    .toBe('galeLeft');
  await closeMenu(dialog);

  // Playwright's per-test context keeps localStorage across a reload;
  // only a new test starts without it.
  await page.reload();
  const booted = await bootIntoBattle(page);
  // Before opening the Menu: the saved wind is already in play.
  expect((await arrowSample(page)).cyan).toBeGreaterThan(SHOWN_MIN);
  await openMatchTab(booted.menu, booted.dialog);
  await expect(booted.dialog.locator('[data-wind-value]')).toHaveText(
    'Gale left',
  );
});

test('the wind row and its arrow are free practice only', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  const { menu, dialog } = await bootIntoBattle(page);
  await openMatchTab(menu, dialog);
  const value = dialog.locator('[data-wind-value]');
  const next = dialog.getByRole('button', { name: 'Next wind' });
  // Right explicitly, so the absence check below cannot pass because the
  // wind was off already.
  await next.click();
  await expect(value).toHaveText('Right');
  await closeMenu(dialog);
  expect((await arrowSample(page)).cyan).toBeGreaterThan(SHOWN_MIN);

  // Vs. CPU: the practice-only row greys out beside Max stock, and the
  // arrow hides from the HUD.
  const arena = await startTrainingVsCpu(page);
  await expect(arena.health).toContainText('Round: live', { timeout: 90_000 });
  await arrowAbsent(page);

  const cpuMenu = page.getByRole('button', { name: 'Menu' });
  await cpuMenu.click();
  const cpuDialog = page.getByRole('dialog', { name: 'Menu' });
  await expect(cpuDialog).toBeVisible();
  await cpuDialog.getByRole('button', { name: 'Match', exact: true }).click();
  // The setting survives the mode switch: the row still reads the Right
  // set above while its steppers are disabled, so the zero reads above
  // prove the gate suppresses an enabled setting, not an off one.
  await expect(cpuDialog.locator('[data-wind-value]')).toHaveText('Right');
  await expect(
    cpuDialog.getByRole('button', { name: 'Next wind' }),
  ).toBeDisabled();
  await expect(
    cpuDialog.getByRole('button', { name: 'Previous wind' }),
  ).toBeDisabled();
  await expect(cpuDialog.getByLabel('Max stock')).toBeDisabled();
  await closeMenu(cpuDialog);
});

// The card on a phone (HPA-1050): the four-column wind row reserves more
// than a 375 px viewport has before its note, so the narrow widths drop
// the note to a second row and keep the label, the value and both
// steppers inside the card.
// The card's assertions, per language: stepping the row Off → Right →
// Gale right with that language's ▶ name, both steppers in view and the
// note on its own row — measured with Gale right, whose note is the
// longest.
const expectPhoneCard = async (
  dialog: Locator,
  text: {
    off: string;
    right: string;
    galeRight: string;
    nextWind: string;
    previousWind: string;
  },
) => {
  const value = dialog.locator('[data-wind-value]');
  const next = dialog.getByRole('button', { name: text.nextWind });
  const prev = dialog.getByRole('button', { name: text.previousWind });
  await expect(value).toHaveText(text.off);
  // One ▶ press steps Off → Right; two more reach Gale right, the
  // longest note the card must hold: the Off note is short enough to
  // hide a clipped one.
  await next.click();
  await expect(value).toHaveText(text.right);
  await next.click();
  await next.click();
  await expect(value).toHaveText(text.galeRight);
  // The card is the Match tab's last row, below the phone's fold: the
  // scroll brings it in, and both steppers must then sit in the
  // viewport — a card that still overflowed horizontally would push
  // them out past 375 px and fail here.
  await next.scrollIntoViewIfNeeded();
  await expect(next).toBeInViewport();
  await expect(prev).toBeInViewport();
  // The fix's shape: the note dropped to its own row and everything
  // stays inside the card — the four-column row crushed the note into
  // a sliver beside the value instead.
  const card = dialog.locator('.card.wind');
  const layout = await card.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const within = (sel: string) => {
      const b = el.querySelector(sel)!.getBoundingClientRect();
      return b.right <= box.right && b.left >= box.left;
    };
    const note = el.querySelector('.windnote')!.getBoundingClientRect();
    const val = el.querySelector('.val')!.getBoundingClientRect();
    return {
      noteBelow: note.top >= val.bottom,
      noteInside: within('.windnote'),
      stepInside: within('.step'),
      // The note really has room: not crushed to a sliver beside the
      // value (the old row gave it about 12 px here).
      noteWide: note.width > 200,
    };
  });
  expect(layout).toEqual({
    noteBelow: true,
    noteInside: true,
    stepInside: true,
    noteWide: true,
  });
};

test.describe('the Wind card on a phone', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test('keeps the value and both steppers in view', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/');
    const { menu, dialog } = await bootIntoBattle(page);
    await openMatchTab(menu, dialog);
    await expectPhoneCard(dialog, {
      off: en.match.windValues.off,
      right: en.match.windValues.right,
      galeRight: en.match.windValues.galeRight,
      nextWind: en.match.nextWind,
      previousWind: en.match.previousWind,
    });
  });

  test('keeps them in view in 日本語 too', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/');
    const { menu, dialog } = await bootIntoBattle(page);
    await openMatchTab(menu, dialog);
    await dialog.getByRole('button', { name: en.match.nextLanguage }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
    const jaDialog = page.getByRole('dialog', {
      name: ja.menu.dialog,
      exact: true,
    });
    await expect(jaDialog).toBeVisible();
    await expectPhoneCard(jaDialog, {
      off: ja.match.windValues.off,
      right: ja.match.windValues.right,
      galeRight: ja.match.windValues.galeRight,
      nextWind: ja.match.nextWind,
      previousWind: ja.match.previousWind,
    });
  });
});
