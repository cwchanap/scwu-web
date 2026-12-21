import { expect, test } from '@playwright/test';
import { en } from '../../src/i18n/en';
import { ja } from '../../src/i18n/ja';
import { zhHant } from '../../src/i18n/zh-hant';
import { USER, json, offlineGuard } from './stubs';

// HPA-901: the profile page opens in the saved or browser language, its
// dates follow it, and Google's sign-in button is drawn again in it.
test.use({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });

test('the profile page reads the Japanese browser, dates and all, and its picker switches it', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await offlineGuard(page);
  await page.route('**/api/me', (route) =>
    route.fulfill(
      json({
        user: {
          ...USER,
          unlocks: [{ id: 'first-win', unlockedAt: '2026-12-02T02:30:00Z' }],
        },
      }),
    ),
  );
  // The button is Google's own; no sign-in is needed here.
  await page.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: 'window.google = { accounts: { id: { initialize() {}, renderButton() {} } } };',
    }),
  );

  await page.goto('/profile.html');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page).toHaveTitle(ja.profile.title);
  await expect(
    page.getByRole('button', { name: ja.profile.signOut }),
  ).toBeVisible();
  await expect(page.getByText(ja.profile.signedInWithGoogle)).toBeVisible();
  await expect(page.getByText('12 件中 1 件獲得')).toBeVisible();
  const date = page.locator('.badges.latest .status');
  await expect(date).toHaveText('2026年12月2日');
  await expect(page.getByText(ja.achievements['first-win'].name)).toBeVisible();

  // Each picker button is named in its own script, whatever the language.
  const pick = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await expect(
    page.getByRole('group', { name: ja.match.language }),
  ).toBeVisible();
  await expect(pick('日本語')).toHaveAttribute('aria-pressed', 'true');
  await pick('English').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(
    page.getByRole('button', { name: en.profile.signOut }),
  ).toBeVisible();
  await expect(date).toHaveText('December 2, 2026');
  await expect(page).toHaveTitle(en.profile.title);

  await pick('繁體中文').click();
  await expect(page.getByText(zhHant.profile.signedInWithGoogle)).toBeVisible();
  await expect(date).toHaveText('2026年12月2日');
  expect(errors).toEqual([]);
});

test('Google’s sign-in button is drawn again in the chosen language', async ({
  page,
}) => {
  await offlineGuard(page);
  await page.route('**/api/me', (route) => route.fulfill(json({ user: null })));
  await page.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.__gisLocales = [];
window.google = { accounts: { id: {
  initialize() {},
  renderButton(el, options) { window.__gisLocales.push(options.locale); },
} } };`,
    }),
  );

  await page.goto('/profile.html');
  const locales = () =>
    page.evaluate(
      () => (window as unknown as { __gisLocales: string[] }).__gisLocales,
    );
  await expect.poll(locales).toEqual(['ja']);
  const pick = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await pick('繁體中文').click();
  await expect.poll(locales).toEqual(['ja', 'zh_TW']);
  await pick('English').click();
  await expect.poll(locales).toEqual(['ja', 'zh_TW', 'en']);
});
