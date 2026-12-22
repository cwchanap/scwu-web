import { expect, test } from '@playwright/test';
import { en } from '../../src/i18n/en';
import { ja } from '../../src/i18n/ja';
import { zhHant } from '../../src/i18n/zh-hant';
import guideJa from '../../src/instructions/moves.ja';
import guideZhHant from '../../src/instructions/moves.zh-hant';
import { settleFrames } from '../pad';
import { pressKey } from '../training';

// HPA-901: a Japanese browser opens the game in 日本語, the Menu's Language
// row switches it to 繁體中文 at once with the match untouched, and the guide
// and profile pages open in the saved choice, with a picker of their own.
// The texts are read from the dictionaries, so a rewording changes no locator.
test.use({ locale: 'ja-JP' });

test('a Japanese browser reads 日本語, switches to 繁體中文 in the Menu and carries it to the guide', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page).toHaveTitle(ja.app.title);
  const menuButton = (text: typeof ja) =>
    page.getByRole('button', { name: text.app.menuButton, exact: true });
  const failed = page.getByText(ja.app.errorTitle);
  const ready = menuButton(ja).and(page.locator(':enabled'));
  await expect(ready.or(failed)).toBeVisible({ timeout: 60_000 });
  await expect(failed).toBeHidden();

  // Through the title menu to Ryuko vs Ryuko (smoke.spec's walk), retried
  // from a reload until the life meters announce the battle.
  const health = (text: typeof ja) =>
    page.locator(`[aria-label="${text.app.status.matchHealth}"]`);
  await expect(async () => {
    await page.reload();
    await expect(ready).toBeVisible({ timeout: 30_000 });
    await settleFrames(page);
    for (const key of ['g', 's', 'g', 'g', 'g']) await pressKey(page, key);
    await expect(health(ja)).toContainText('510 510', { timeout: 10_000 });
  }).toPass({ timeout: 60_000 });

  // The Menu in Japanese, its Language row under Music.
  await menuButton(ja).click();
  let dialog = page.getByRole('dialog', { name: ja.menu.dialog, exact: true });
  await expect(dialog).toBeVisible();
  for (const tab of [ja.menu.tabs.cheats, ja.menu.tabs.controls])
    await expect(
      dialog.getByRole('button', { name: tab, exact: true }),
    ).toBeVisible();
  await expect(dialog.getByText(ja.match.language)).toBeVisible();
  await expect(dialog.getByText(ja.match.music)).toBeVisible();
  await expect(dialog.getByText('日本語', { exact: true })).toBeVisible();

  // ▶ on the Language row: every Menu string changes at once.
  await dialog.getByRole('button', { name: ja.match.nextLanguage }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant');
  dialog = page.getByRole('dialog', { name: zhHant.menu.dialog, exact: true });
  await expect(dialog).toBeVisible();
  for (const tab of [zhHant.menu.tabs.cheats, zhHant.menu.tabs.controls])
    await expect(
      dialog.getByRole('button', { name: tab, exact: true }),
    ).toBeVisible();
  await expect(dialog.getByText(zhHant.match.language)).toBeVisible();
  await expect(dialog.getByText('繁體中文', { exact: true })).toBeVisible();
  await expect(dialog.getByText(ja.match.language)).toBeHidden();

  // The keyboard walks there too: ↓ from Music lands on the Language row,
  // → wraps on to English and ← comes back to 繁體中文.
  await dialog.getByRole('checkbox', { name: zhHant.match.music }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(
    dialog.getByRole('button', { name: zhHant.match.previousLanguage }),
  ).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(
    page.getByRole('dialog', { name: en.menu.dialog, exact: true }),
  ).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant');
  dialog = page.getByRole('dialog', { name: zhHant.menu.dialog, exact: true });

  // Cheats rows are read in the new language too, not only the tab names.
  await dialog
    .getByRole('button', { name: zhHant.menu.tabs.cheats, exact: true })
    .click();
  await expect(
    dialog.getByLabel(zhHant.cheats.rows.playerDamageMultiplier.label, {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    dialog.getByLabel(en.cheats.rows.playerDamageMultiplier.label, {
      exact: true,
    }),
  ).toBeHidden();
  // So are the Controls rows, with the hint text under an action's name.
  await dialog
    .getByRole('button', { name: zhHant.menu.tabs.controls, exact: true })
    .click();
  await expect(
    dialog.getByText(zhHant.actions.punch, { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText(zhHant.controls.actionHints.jump),
  ).toBeVisible();

  // The match is the same one: still Ryuko vs Ryuko, and it plays on.
  await expect(health(zhHant)).toContainText('510 510');
  await dialog.getByRole('button', { name: zhHant.menu.back }).click();
  await expect(dialog).toBeHidden();
  await page.keyboard.down('d');
  await expect(health(zhHant)).toContainText(
    new RegExp(zhHant.app.status.action.replace('{action}', '(back)?walk')),
  );
  await page.keyboard.up('d');

  // The guide opens in the saved choice, and its picker switches it.
  await menuButton(zhHant).click();
  const popup = page.context().waitForEvent('page');
  await page
    .getByRole('dialog', { name: zhHant.menu.dialog, exact: true })
    .getByRole('link', { name: zhHant.menu.tabs.moves, exact: true })
    .click();
  const guide = await popup;
  await expect(guide).toHaveURL(/instructions\.html/);
  await expect(guide.locator('html')).toHaveAttribute('lang', 'zh-Hant');
  await expect(guide).toHaveTitle(zhHant.guide.title);
  await expect(
    guide.getByRole('link', { name: zhHant.page.back }),
  ).toBeVisible();
  await expect(guide.getByText(zhHant.guide.motionNote)).toBeVisible();
  await expect(
    guide
      .getByRole('columnheader', { name: zhHant.guide.columns.move })
      .first(),
  ).toBeAttached();
  // Each button is named in its own script, whatever the page's language.
  await expect(
    guide.getByRole('group', { name: zhHant.match.language }),
  ).toBeVisible();
  const pick = (name: string) =>
    guide.getByRole('button', { name, exact: true });
  await expect(pick('繁體中文')).toHaveAttribute('aria-pressed', 'true');
  await expect(pick('English')).toHaveAttribute('aria-pressed', 'false');
  await expect(pick('日本語')).toHaveAttribute('aria-pressed', 'false');
  // The guide's own text too (HPA-902): Ryuko's page and the first shared row,
  // swapped at once by the picker. A translation's tags are markup, not text.
  const role = guide.locator('.role');
  await expect(role).toHaveText(guideZhHant.fighters.ryuko!.role);
  const { desc } = guideZhHant.shared['How to play']!['Character select']!;
  await expect(guide.locator('td.desc').first()).toHaveText(
    desc.replace(/<[^>]+>/g, ''),
  );
  await pick('日本語').click();
  await expect(role).toHaveText(guideJa.fighters.ryuko!.role);

  await pick('English').click();
  // Ryuko's role in moves.ts, which Playwright's loader can't import.
  await expect(role).toHaveText('Getter pilot');
  await expect(guide.locator('html')).toHaveAttribute('lang', 'en');
  await expect(guide.getByRole('link', { name: en.page.back })).toBeVisible();
  await expect(guide.getByText(en.guide.motionNote)).toBeVisible();
  await expect(pick('English')).toHaveAttribute('aria-pressed', 'true');
  // The game tab, Menu still open behind it, follows without a reload (a
  // reload would restart the match).
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(
    page.getByRole('dialog', { name: en.menu.dialog, exact: true }),
  ).toBeVisible();
  await expect(health(en)).toContainText('510 510');

  // The choice is saved for every page: a reload keeps it, the profile page
  // opens in it and its picker switches it too.
  await guide.reload();
  await expect(guide.getByRole('link', { name: en.page.back })).toBeVisible();
  await guide.goto('/profile.html');
  await expect(guide.getByText(en.profile.notSignedIn)).toBeVisible();
  await expect(guide).toHaveTitle(en.profile.title);
  await pick('日本語').click();
  await expect(guide.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(guide.getByText(ja.profile.notSignedIn)).toBeVisible();
  await expect(guide).toHaveTitle(ja.profile.title);
  await pick('English').click();
  await guide.close();

  // And a fresh load of the game reads it too: English.
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(menuButton(en)).toBeVisible();
  expect(errors).toEqual([]);
});
