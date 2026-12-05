import { expect, test } from '@playwright/test';
import { USER, json, offlineGuard, stubGis } from './stubs';

test('failed sign-out keeps the identity and offers a retry', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  let signedIn = true;
  let networkDown = false;
  await offlineGuard(page);
  await page.route('**/api/me', (route) => {
    if (networkDown) return route.abort();
    return route.fulfill(json({ user: signedIn ? USER : null }));
  });
  await page.route('**/api/auth/signout', (route) => {
    if (networkDown) return route.abort();
    signedIn = false;
    return route.fulfill(json({ user: null }));
  });
  await stubGis(page);

  await page.goto('/profile.html');
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await expect(page.getByText('Ryuko').first()).toBeVisible();
  await expect(page.getByText('Signed in with', { exact: true })).toBeVisible();

  networkDown = true;
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByText('Sign-out failed — try again.')).toBeVisible();
  await expect(page.getByText('Ryuko').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();

  networkDown = false;
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByText('Not signed in')).toBeVisible();
  await expect(
    page.getByText('Sign-out failed — try again.'),
  ).not.toBeVisible();
  expect(errors).toEqual([]);
});

test('a failed refresh after a successful sign-in keeps the exchanged identity', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  let meCalls = 0;
  await offlineGuard(page);
  await page.route('**/api/me', (route) => {
    meCalls += 1;
    if (meCalls === 1) return route.fulfill(json({ user: null }));
    return route.abort();
  });
  let googleCalls = 0;
  let releaseExchange: () => void = () => {};
  const exchangeGate = new Promise<void>((resolve) => {
    releaseExchange = resolve;
  });
  await page.route('**/api/auth/google', async (route) => {
    googleCalls += 1;
    await exchangeGate;
    return route.fulfill(json({ user: USER }));
  });
  await stubGis(page);

  await page.goto('/profile.html');
  const signIn = page.getByRole('button', { name: 'Sign in with Google' });
  await expect(signIn).toBeVisible();
  await expect.poll(() => meCalls).toBe(1);

  await signIn.click();
  await signIn.click();
  await page.waitForTimeout(500);
  releaseExchange();

  await expect(page.getByText('Ryuko').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await expect(
    page.getByText("Couldn't refresh your sign-in — try again."),
  ).toBeVisible();
  expect(googleCalls).toBe(1);
  expect(errors).toEqual([]);
});

test('an authoritative signed-out refresh clears the exchanged identity', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  // The exchange succeeds but the session cookie never sticks, so /api/me
  // answers a signed-out body — not a failed read. The page must show the
  // sign-in button again rather than a phantom profile.
  await offlineGuard(page);
  await page.route('**/api/me', (route) => route.fulfill(json({ user: null })));
  await page.route('**/api/auth/google', (route) =>
    route.fulfill(json({ user: USER })),
  );
  await stubGis(page);

  await page.goto('/profile.html');
  const signIn = page.getByRole('button', { name: 'Sign in with Google' });
  await expect(signIn).toBeVisible();

  await signIn.click();
  await expect(page.getByText('Not signed in').first()).toBeVisible();
  await expect(signIn).toBeVisible();
  await expect(
    page.getByText("Couldn't refresh your sign-in — try again."),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('a delayed read cannot overwrite a newer sign-in', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  const meReleases = new Map<number, () => void>();
  const meUser = new Map<number, unknown>();
  let meCalls = 0;
  await offlineGuard(page);
  await page.route('**/api/me', async (route) => {
    const call = ++meCalls;
    await new Promise<void>((resolve) => meReleases.set(call, resolve));
    return route.fulfill(json({ user: meUser.get(call) ?? null }));
  });
  const answerMe = async (call: number, user: unknown) => {
    meUser.set(call, user);
    await expect.poll(() => meReleases.has(call)).toBe(true);
    meReleases.get(call)!();
  };
  let releaseSignout: () => void = () => {};
  const signoutGate = new Promise<void>((resolve) => {
    releaseSignout = resolve;
  });
  await page.route('**/api/auth/signout', async (route) => {
    await signoutGate;
    return route.fulfill(json({ user: null }));
  });
  await page.route('**/api/auth/google', (route) =>
    route.fulfill(json({ user: USER })),
  );
  await stubGis(page);

  await page.goto('/profile.html');
  await answerMe(1, USER);
  const signOut = page.getByRole('button', { name: 'Sign out' });
  await expect(signOut).toBeVisible();
  await expect(page.getByText('Ryuko').first()).toBeVisible();

  await signOut.click();
  await expect(signOut).toBeDisabled();
  releaseSignout();
  await expect(page.getByText('Not signed in')).toBeVisible();

  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await answerMe(3, USER);
  await expect(page.getByText('Ryuko').first()).toBeVisible();
  await expect(signOut).toBeVisible();

  const staleResponse = page.waitForResponse('**/api/me');
  await answerMe(2, { ...USER, name: 'Stale identity' });
  await staleResponse;
  await expect(page.getByText('Ryuko').first()).toBeVisible();
  await expect(signOut).toBeVisible();
  await expect(page.getByText('Stale identity')).not.toBeVisible();
  expect(errors).toEqual([]);
});

// The HPA-771 reference states: four earned of twelve, mixed dates, the
// latest three on Profile (date desc, id tie-break) and the full grid on the
// hash-only Achievements view. The reference mockup's copy differs in a few
// places; the plan pins the hierarchy and data, which this asserts.
const UNLOCKS = [
  { id: 'perfect', unlockedAt: '2026-12-02T09:30:00+01:00' },
  { id: 'first-win', unlockedAt: '2026-12-02T08:45:00Z' },
  { id: 'cpu-win', unlockedAt: '2026-12-02T08:45:00Z' },
  { id: 'br-another', unlockedAt: '2026-11-30T09:30:00Z' },
];

const readable = (page: import('@playwright/test').Page, iso: string) =>
  page.evaluate(
    (value) =>
      new Date(value).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
    iso,
  );

const gridColumns = (page: import('@playwright/test').Page) =>
  page
    .locator('ul.badges:not(.latest)')
    .evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(' ').length,
    );

const latestColumns = (page: import('@playwright/test').Page) =>
  page
    .locator('ul.badges.latest')
    .evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(' ').length,
    );

test.describe('local dates and empty achievement copy', () => {
  test.use({ locale: 'en-US', timezoneId: 'America/New_York' });

  test('formats earned dates in the viewer’s local day', async ({ page }) => {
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
    await stubGis(page);

    await page.goto('/profile.html');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await expect(page.locator('.badges.latest .status')).toHaveText(
      'December 1, 2026',
    );
  });

  test('names a match or story battle in the zero-progress empty state', async ({
    page,
  }) => {
    await page.route('**/api/me', (route) =>
      route.fulfill(json({ user: USER })),
    );
    await stubGis(page);

    await page.goto('/profile.html');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await expect(page.locator('p.empty').first()).toHaveText(
      'Win a match or story battle to earn your first achievement.',
    );
  });
});

test('profile and achievements stay hash-only with mixed progress and dates', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let meCalls = 0;
  await page.route('**/api/me', (route) => {
    meCalls += 1;
    return route.fulfill(json({ user: { ...USER, unlocks: UNLOCKS } }));
  });
  await stubGis(page);

  await page.goto('/profile.html');
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  expect(meCalls).toBe(1);

  const nav = page.getByRole('navigation', { name: 'Profile' });
  const profile = nav.getByRole('link', { name: 'Profile' });
  const achievements = nav.getByRole('link', { name: 'Achievements' });
  await expect(profile).toHaveAttribute('aria-current', 'page');
  await expect(achievements).not.toHaveAttribute('aria-current', 'page');
  await expect(achievements).toContainText('4 / 12');
  await expect(
    page.getByRole('heading', { name: 'Profile', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Signed in with', { exact: true })).toBeVisible();
  await expect(page.locator('.card .who')).toHaveText('Ryuko');
  await expect(page.locator('.card .provider')).toHaveText(
    'Signed in with Google',
  );
  await expect(page.getByText('4 of 12 earned')).toBeVisible();
  const bar = page.getByRole('progressbar', { name: 'Achievements earned' });
  await expect(bar).toHaveAttribute('aria-valuenow', '4');
  await expect(bar).toHaveAttribute('aria-valuemax', '12');
  await expect(bar.locator('span')).toHaveAttribute('style', /width: 33%/);

  // Latest three, newest first; equal instants settle by achievement id.
  // The mixed offset makes string ordering disagree with time ordering.
  const latest = page.locator('.badges.latest .badge');
  await expect(latest).toHaveCount(3);
  await expect(latest.nth(0)).toHaveCSS('flex-direction', 'row');
  await expect(latest.nth(0).locator('.criterion')).toHaveText(
    'Win a non-team Vs. CPU match',
  );
  const badge = await latest.nth(0).locator('img').boundingBox();
  const meta = await latest.nth(0).locator('.meta').boundingBox();
  expect(badge).not.toBeNull();
  expect(meta).not.toBeNull();
  expect(badge!.x + badge!.width).toBeLessThanOrEqual(meta!.x + 1);
  await expect(latest.locator('strong')).toHaveText([
    'CPU Slayer',
    'First Blood',
    'Perfect',
  ]);
  await expect(latest.nth(0).locator('.status')).toHaveText(
    await readable(page, '2026-12-02T08:45:00Z'),
  );
  await expect(latest.nth(1).locator('.status')).toHaveText(
    await readable(page, '2026-12-02T08:45:00Z'),
  );
  await expect(latest.nth(2).locator('.status')).toHaveText(
    await readable(page, '2026-12-02T09:30:00+01:00'),
  );
  await expect(
    page.getByRole('link', { name: 'See all achievements' }),
  ).toHaveAttribute('href', '#achievements');

  // A document marker survives: hash navigation neither reloads nor reads
  // the identity again.
  await page.evaluate(() => {
    (window as Window & { profilePage?: string }).profilePage = 'same';
  });
  await achievements.click();
  await expect(page).toHaveURL(/\/profile\.html#achievements$/);
  expect(
    await page.evaluate(
      () => (window as Window & { profilePage?: string }).profilePage,
    ),
  ).toBe('same');
  expect(meCalls).toBe(1);
  await expect(achievements).toHaveAttribute('aria-current', 'page');
  await expect(profile).not.toHaveAttribute('aria-current', 'page');
  // The count tag joins the heading, after this test was written.
  const subpageHeading = page.getByRole('heading', { name: /Achievements/ });
  await expect(subpageHeading).toBeVisible();
  await expect(subpageHeading).toContainText('4 of 12 unlocked');
  await expect(page.getByText('4 of 12 earned')).toBeVisible();

  // The full twelve in the mockup's 4+4+4 desktop grid: four earned with
  // readable local dates, eight locked and dimmed with the locked badge.
  await expect.poll(() => gridColumns(page)).toBe(4);
  const grid = page.locator('.badges .badge');
  await expect(grid).toHaveCount(12);
  await expect(page.locator('.badges .badge.locked')).toHaveCount(8);
  await expect(page.locator('.badges .badge:not(.locked)')).toHaveCount(4);
  const card = (label: string) =>
    grid.filter({ has: page.getByText(label, { exact: true }) });
  await expect(card('Perfect').locator('.status')).toHaveText(
    await readable(page, '2026-12-02T09:30:00Z'),
  );
  await expect(card('Perfect').locator('img')).toHaveAttribute(
    'src',
    /perfect\.png$/,
  );
  await expect(card('Completionist').locator('.status')).toHaveText('Locked');
  await expect(card('Completionist').locator('img')).toHaveAttribute(
    'src',
    /locked\.png$/,
  );
  // Each badge names its earning condition from the shared catalog.
  await expect(card('Completionist').locator('.criterion')).toHaveText(
    'Clear all five routes with one fighter',
  );
  await expect(card('Regular').locator('.criterion')).toHaveText(
    'Clear a qualifying route with ten distinct fighters',
  );
  await page.screenshot({
    path: test.info().outputPath('achievements-mixed.png'),
    fullPage: true,
  });

  // Browser history walks the same document and never re-reads.
  await page.goBack();
  await expect(page).toHaveURL(/\/profile\.html$/);
  await expect(profile).toHaveAttribute('aria-current', 'page');
  expect(meCalls).toBe(1);
  await page.goForward();
  await expect(page).toHaveURL(/\/profile\.html#achievements$/);
  await expect(achievements).toHaveAttribute('aria-current', 'page');
  expect(meCalls).toBe(1);
  expect(errors).toEqual([]);
});

test('at 900px the latest cards drop to two columns and keep text inside', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/me', (route) =>
    route.fulfill(json({ user: { ...USER, unlocks: UNLOCKS } })),
  );
  await stubGis(page);

  await page.setViewportSize({ width: 900, height: 720 });
  await page.goto('/profile.html');
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();

  // Three 168px cards would leave 40px for text here, and a long month
  // (e.g. "September") then spills past the card edge. Two columns keep the
  // text inside each card even though the page itself never scrolls.
  const latest = page.locator('.badges.latest .badge');
  await expect(latest).toHaveCount(3);
  expect(await latestColumns(page)).toBe(2);
  const spill = await latest.evaluateAll((cards) =>
    cards.map((card) => {
      const meta = card.querySelector('.meta')!;
      return (
        meta.getBoundingClientRect().left +
        meta.scrollWidth -
        card.getBoundingClientRect().right
      );
    }),
  );
  expect(spill.filter((over) => over > 0)).toEqual([]);
  expect(errors).toEqual([]);
});

test('See all achievements lands a narrow view on the heading', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let meCalls = 0;
  await page.route('**/api/me', (route) => {
    meCalls += 1;
    return route.fulfill(json({ user: { ...USER, unlocks: UNLOCKS } }));
  });
  await stubGis(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/profile.html');
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await expect(page.getByText('4 of 12 earned')).toBeVisible();
  expect(meCalls).toBe(1);

  await page.evaluate(() => {
    (window as Window & { seeAllPage?: string }).seeAllPage = 'same';
  });
  // The link sits below the fold: a hash-only activation keeps the document
  // (and the old scroll position) unless the new view is moved into place.
  const seeAll = page.getByRole('link', { name: 'See all achievements' });
  await seeAll.scrollIntoViewIfNeeded();
  await seeAll.focus();
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/\/profile\.html#achievements$/);
  expect(
    await page.evaluate(
      () => (window as Window & { seeAllPage?: string }).seeAllPage,
    ),
  ).toBe('same');
  expect(meCalls).toBe(1);
  await expect(page.getByText('4 of 12 earned')).toBeVisible();
  // The new view's heading is in view and focused, not above the viewport
  // with focus on BODY.
  const heading = page.getByRole('heading', {
    level: 2,
    name: /Achievements/,
  });
  await expect(heading).toBeFocused();
  const box = await heading.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  // Narrow keeps its two columns.
  expect(await gridColumns(page)).toBe(2);
  expect(errors).toEqual([]);
});

test('a signed-out achievements hash shows the locked preview, Profile current', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/me', (route) => route.fulfill(json({ user: null })));
  await stubGis(page);

  await page.goto('/profile.html#achievements');
  await expect(page.getByText('Not signed in').first()).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Profile' });
  await expect(nav.getByRole('link', { name: 'Profile' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(nav.getByRole('link', { name: 'Achievements' })).toHaveCount(0);
  const disabled = nav.locator('.disabled');
  await expect(disabled).toHaveText('Achievements');
  await expect(disabled).toHaveAttribute('aria-disabled', 'true');
  await expect(disabled).not.toContainText('/ 12');
  await expect(
    page.getByText('Sign in to start earning achievements.'),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /Achievements/ }),
  ).toContainText('sign in to earn');
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(page.locator('.badges.locked .badge')).toHaveCount(12);
  await expect(
    page.locator('.badges.locked .badge img[src$="locked.png"]'),
  ).toHaveCount(12);
  await expect(
    page.locator('.badges.locked .badge').filter({ hasText: 'Locked' }),
  ).toHaveCount(12);
  await expect(page.locator('.badges.locked .criterion')).toHaveCount(12);
  await page.screenshot({
    path: test.info().outputPath('signed-out-achievements.png'),
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test('the profile cheat banner follows the saved switch and storage events', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() =>
    localStorage.setItem('scwu.cheats', JSON.stringify({ enabled: true })),
  );
  await page.route('**/api/me', (route) =>
    route.fulfill(json({ user: { ...USER, unlocks: UNLOCKS } })),
  );
  await stubGis(page);

  await page.goto('/profile.html#achievements');
  const banner = page.getByRole('note');
  await expect(banner).toContainText('Cheat mode is on');
  await expect(page.getByText('4 of 12 earned')).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('cheat-banner-achievements.png'),
    fullPage: true,
  });

  const setCheats = (value: unknown, key: string | null = 'scwu.cheats') =>
    page.evaluate(
      ({ value, key }) => {
        if (value === null) localStorage.removeItem('scwu.cheats');
        else localStorage.setItem('scwu.cheats', JSON.stringify(value));
        window.dispatchEvent(new StorageEvent('storage', { key }));
      },
      { value, key },
    );

  await setCheats({ enabled: false });
  await expect(banner).toHaveCount(0);
  // A clear (key null) re-reads, so the banner returns with cheats on.
  await setCheats({ enabled: true }, null);
  await expect(banner).toBeVisible();
  await setCheats(null, null);
  await expect(banner).toHaveCount(0);
  // An unrelated storage key never re-reads: store the opposite value, then
  // announce only that key, and the banner keeps its last read.
  await setCheats({ enabled: true });
  await expect(banner).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem('scwu.cheats', JSON.stringify({ enabled: false }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'other.key' }));
  });
  await expect(banner).toBeVisible();
  expect(errors).toEqual([]);
});
