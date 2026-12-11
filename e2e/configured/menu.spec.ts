import { expect, test } from '@playwright/test';
import { USER, json } from './stubs';
import {
  factBody,
  playRemainingRounds,
  qualifyingFact,
  recordToasts,
  startTrainingVsCpu,
  watchMatchWon,
  winRoundWithPunch,
  type FactBody,
} from '../training';

test('configured menu reads /api/me on each open', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let user: unknown = { ...USER, avatarUrl: '/avatar.png' };
  let meStatus = 200;
  let meCalls = 0;
  let gisCalls = 0;
  await page.route('**/api/me', (route) => {
    meCalls += 1;
    return route.fulfill(json({ user }, meStatus));
  });
  await page.route('**/avatar.png', (route) =>
    route.fulfill({
      contentType: 'image/png',
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      ),
    }),
  );
  await page.route('https://accounts.google.com/**', (route) => {
    gisCalls += 1;
    return route.abort();
  });

  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
    timeout: 60_000,
  });
  await expect(failed).toBeHidden();
  expect(meCalls).toBe(0);

  await menu.click();
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  const profile = dialog.getByRole('link', { name: 'Profile ↗' });
  await expect(profile).toBeVisible();
  await expect(profile).toHaveAttribute('href', 'profile.html');
  await expect(profile).toHaveAttribute('target', '_blank');
  await expect(profile).toHaveAttribute('rel', 'noopener');
  const row = profile.locator('..');
  await expect(row).toContainText('Ryuko');
  await expect(row.locator('img')).toHaveAttribute('src', /avatar\.png$/);
  await expect.poll(() => meCalls).toBe(1);

  // A failed read keeps the verified identity rather than signing it out.
  meStatus = 503;
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();
  await menu.click();
  await expect(dialog).toBeVisible();
  await expect(row).toContainText('Ryuko');
  await expect.poll(() => meCalls).toBe(2);

  meStatus = 200;
  user = null;
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();
  await menu.click();
  await expect(dialog).toBeVisible();
  await expect(row).toContainText('Not signed in');
  await expect(row.locator('img')).toHaveCount(0);
  await expect.poll(() => meCalls).toBe(3);
  expect(gisCalls).toBe(0);
  expect(errors).toEqual([]);
});

test('cheats settings live in the menu, persist and leave identity alone', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let meCalls = 0;
  await page.route('**/api/me', (route) => {
    meCalls += 1;
    return route.fulfill(json({ user: USER }));
  });

  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
    timeout: 60_000,
  });
  await expect(failed).toBeHidden();

  // The Cheats tab (HPA-767, HPA-972): a master switch, the values it
  // keeps but disables while off, and the hint that nothing applies
  // mid-battle.
  await menu.click();
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cheats' }).click();
  const cheatSwitch = dialog.getByLabel('Cheat mode');
  await expect(cheatSwitch).toBeVisible();
  await expect(cheatSwitch).not.toBeChecked();
  for (const name of [
    'HP ×',
    'Enemy HP ×',
    'Damage ×',
    'Player damage cut ×',
    'Player damage cut cap',
    'Enemy damage cut ×',
    'Enemy damage cut cap',
    'Max EN',
    'Unlimited EN',
  ]) {
    await expect(dialog.getByLabel(name, { exact: true })).toBeDisabled();
  }
  await expect(
    dialog.getByText('Changes apply from the next match or battle.'),
  ).toBeVisible();

  await cheatSwitch.check();
  for (const name of [
    'HP ×',
    'Enemy HP ×',
    'Damage ×',
    'Player damage cut ×',
    'Player damage cut cap',
    'Enemy damage cut ×',
    'Enemy damage cut cap',
    'Max EN',
    'Unlimited EN',
  ]) {
    await expect(dialog.getByLabel(name, { exact: true })).toBeEnabled();
  }
  const enemyHp = dialog.getByLabel('Enemy HP ×', { exact: true });
  await enemyHp.fill('2');
  await enemyHp.blur();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('scwu.cheats')))
    .toBe(
      JSON.stringify({
        enabled: true,
        playerHpMultiplier: 1,
        playerMaxEn: 300,
        unlimitedEn: false,
        enemyHpMultiplier: 2,
        playerDamageMultiplier: 1,
        partnerHpMultiplier: 1,
        enemyStocksMultiplier: 1,
        lowHpLine: 30,
        playerDamageCutMultiplier: 1,
        playerDamageCutCap: 99.9,
        enemyDamageCutMultiplier: 1,
        enemyDamageCutCap: 99.9,
        lowHpSupers: false,
        brNoPartner: false,
        brHpPerKill: null,
        brEnPerKill: null,
      }),
    );

  // An out-of-range entry normalizes to the bound and the field shows the
  // clamped value, not the raw entry: 150 over a held 5 reads back 100.
  const playerHp = dialog.getByLabel('HP ×', { exact: true });
  await playerHp.fill('5');
  await playerHp.blur();
  await playerHp.fill('150');
  await playerHp.blur();
  await expect(playerHp).toHaveValue('100');
  // Clearing the field keeps the held value instead of saving the default.
  await playerHp.fill('');
  await playerHp.blur();
  await expect(playerHp).toHaveValue('100');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('scwu.cheats')))
    .toBe(
      JSON.stringify({
        enabled: true,
        playerHpMultiplier: 100,
        playerMaxEn: 300,
        unlimitedEn: false,
        enemyHpMultiplier: 2,
        playerDamageMultiplier: 1,
        partnerHpMultiplier: 1,
        enemyStocksMultiplier: 1,
        lowHpLine: 30,
        playerDamageCutMultiplier: 1,
        playerDamageCutCap: 99.9,
        enemyDamageCutMultiplier: 1,
        enemyDamageCutCap: 99.9,
        lowHpSupers: false,
        brNoPartner: false,
        brHpPerKill: null,
        brEnPerKill: null,
      }),
    );
  // Reset it for the assertions below.
  await playerHp.fill('1');
  await playerHp.blur();

  // The fractional cap normalizes typed tenths, steps whole percent with
  // its arrow buttons, clamps at 99.9 and persists a non-default tenth.
  const damageCutCap = dialog.getByLabel('Player damage cut cap', {
    exact: true,
  });
  await damageCutCap.fill('14.44');
  await damageCutCap.blur();
  await expect(damageCutCap).toHaveValue('14.4');
  await dialog
    .getByRole('button', { name: 'Decrease Player damage cut cap' })
    .click();
  await expect(damageCutCap).toHaveValue('13.4');
  await damageCutCap.fill('100');
  await damageCutCap.blur();
  await expect(damageCutCap).toHaveValue('99.9');
  await damageCutCap.fill('14.44');
  await damageCutCap.blur();
  await expect(damageCutCap).toHaveValue('14.4');
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem('scwu.cheats') ?? '{}')
            .playerDamageCutCap,
      ),
    )
    .toBe(14.4);

  const enemyDamageCutCap = dialog.getByLabel('Enemy damage cut cap', {
    exact: true,
  });
  await enemyDamageCutCap.fill('55.55');
  await enemyDamageCutCap.blur();
  await expect(enemyDamageCutCap).toHaveValue('55.6');
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem('scwu.cheats') ?? '{}')
            .enemyDamageCutCap,
      ),
    )
    .toBe(55.6);

  // Left/right arrows inside a stepper's number input move the caret
  // without stepping the stored value or discarding uncommitted text.
  await playerHp.focus();
  await playerHp.fill('25');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  await expect(playerHp).toHaveValue('25');
  await playerHp.fill('1');
  await playerHp.blur();

  // Max EN shows the actual stock-digit art (HPA-971's en/7–10): each
  // authored digit decodes in the browser, not merely a 200 over HTTP.
  const maxEn = dialog.getByLabel('Max EN', { exact: true });
  for (const en of [700, 800, 900, 1000]) {
    await maxEn.fill(String(en));
    await maxEn.blur();
    const digit = dialog.locator(`img.digit[alt="${en} EN"]`);
    await expect(digit).toHaveCount(1);
    // Decoded pixels, not a 200 over HTTP: the bitmap is really there.
    await expect
      .poll(
        () => digit.evaluate((img) => (img as HTMLImageElement).naturalWidth),
        { timeout: 15_000 },
      )
      .toBeGreaterThan(0);
    await expect(digit).toHaveJSProperty('complete', true);
  }
  // Put the default back before the persistence assertions.
  await maxEn.fill('300');
  await maxEn.blur();

  // Keys stay contained to the dialog: a leaked Escape would pause, an R
  // reset; the close still behaves and nothing errors.
  await dialog.getByRole('button', { name: '◂ Back to game' }).focus();
  await page.keyboard.press('r');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // The Profile row reads /api/me as before, untouched by the new block.
  await menu.click();
  await expect(dialog).toBeVisible();
  const profile = dialog.getByRole('link', { name: 'Profile ↗' });
  const row = profile.locator('..');
  await expect(row).toContainText('Ryuko');
  await expect.poll(() => meCalls).toBe(2);
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();

  // A reload restores the saved cheats; the identity still reads the same.
  await page.reload();
  await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
    timeout: 60_000,
  });
  await expect(failed).toBeHidden();
  await menu.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cheats' }).click();
  await expect(cheatSwitch).toBeChecked();
  await expect(dialog.getByLabel('Enemy HP ×', { exact: true })).toHaveValue(
    '2',
  );
  await expect(
    dialog.getByLabel('Player damage cut cap', { exact: true }),
  ).toHaveValue('14.4');
  await expect(
    dialog.getByLabel('Enemy damage cut cap', { exact: true }),
  ).toHaveValue('55.6');
  await expect(row).toContainText('Ryuko');
  await expect.poll(() => meCalls).toBe(3);
  expect(errors).toEqual([]);
});

test('Reset all returns the cheats to their defaults (HPA-972)', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/me', (route) => route.fulfill(json({ user: USER })));

  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
    timeout: 60_000,
  });
  await expect(failed).toBeHidden();

  await menu.click();
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cheats' }).click();
  const cheatSwitch = dialog.getByLabel('Cheat mode');
  await cheatSwitch.check();
  const hp = dialog.getByLabel('HP ×', { exact: true });
  await hp.fill('5');
  await hp.blur();
  const enemyHp = dialog.getByLabel('Enemy HP ×', { exact: true });
  await enemyHp.fill('150');
  await enemyHp.blur();
  const damageCutCap = dialog.getByLabel('Player damage cut cap', {
    exact: true,
  });
  await damageCutCap.fill('14.44');
  await damageCutCap.blur();
  const enemyDamageCutCap = dialog.getByLabel('Enemy damage cut cap', {
    exact: true,
  });
  await enemyDamageCutCap.fill('55.5');
  await enemyDamageCutCap.blur();
  // The out-of-range entry clamped to its bound counts as changed too.
  await expect(enemyHp).toHaveValue('100');
  await expect(damageCutCap).toHaveValue('14.4');
  await expect(dialog.getByText('4 changed')).toBeVisible();

  await dialog.getByRole('button', { name: 'Reset all' }).click();
  await expect(cheatSwitch).not.toBeChecked();
  await expect(hp).toHaveValue('1');
  await expect(enemyHp).toHaveValue('1');
  await expect(damageCutCap).toHaveValue('99.9');
  await expect(enemyDamageCutCap).toHaveValue('99.9');
  await expect(hp).toBeDisabled();
  await expect(enemyHp).toBeDisabled();
  await expect(damageCutCap).toBeDisabled();
  await expect(enemyDamageCutCap).toBeDisabled();
  await expect(dialog.getByText('changed')).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('scwu.cheats')))
    .toBe(
      JSON.stringify({
        enabled: false,
        playerHpMultiplier: 1,
        playerMaxEn: 300,
        unlimitedEn: false,
        enemyHpMultiplier: 1,
        playerDamageMultiplier: 1,
        partnerHpMultiplier: 1,
        enemyStocksMultiplier: 1,
        lowHpLine: 30,
        playerDamageCutMultiplier: 1,
        playerDamageCutCap: 99.9,
        enemyDamageCutMultiplier: 1,
        enemyDamageCutCap: 99.9,
        lowHpSupers: false,
        brNoPartner: false,
        brHpPerKill: null,
        brEnPerKill: null,
      }),
    );
  expect(errors).toEqual([]);
});

test('the menu shows signed-in achievement progress and never invents one', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let user: unknown = {
    ...USER,
    unlocks: [
      { id: 'first-win', unlockedAt: '2026-12-01T00:00:00Z' },
      { id: 'perfect', unlockedAt: '2026-12-02T00:00:00Z' },
      { id: 'cpu-win', unlockedAt: '2026-12-03T00:00:00Z' },
    ],
  };
  let meStatus = 200;
  await page.route('**/api/me', (route) =>
    route.fulfill(json({ user }, meStatus)),
  );

  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
    timeout: 60_000,
  });
  await expect(failed).toBeHidden();

  await menu.click();
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  await expect(dialog).toBeVisible();
  const row = dialog.getByRole('link', { name: 'Profile ↗' }).locator('..');
  await expect(row).toContainText('Ryuko');
  await expect(row.getByText('3 / 12 achievements')).toBeVisible();

  // A failed read keeps the verified identity's count.
  meStatus = 503;
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();
  await menu.click();
  await expect(dialog).toBeVisible();
  await expect(row).toContainText('Ryuko');
  await expect(row.getByText('3 / 12 achievements')).toBeVisible();

  // An authoritative signed-out answer drops the count rather than showing
  // a fake 0 / 12.
  meStatus = 200;
  user = null;
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();
  await menu.click();
  await expect(dialog).toBeVisible();
  await expect(row).toContainText('Not signed in');
  await expect(row.getByText(/\/ 12 achievements/)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a stale signed-out menu identity does not suppress achievement posts', async ({
  page,
}) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/me', (route) => route.fulfill(json({ user: null })));
  await page.route('**/api/achievements', (route) =>
    route.fulfill(json({ error: 'unauthorized' }, 401)),
  );

  // startTrainingVsCpu opens Menu while this answer is signed out, caching
  // that identity. The credentialed POST itself is the session check, so
  // that snapshot cannot suppress a fact batch after the cookie changes.
  await startTrainingVsCpu(page);

  const posts: FactBody[] = [];
  page.on('request', (request) => {
    if (
      request.url().endsWith('/api/achievements') &&
      request.method() === 'POST'
    )
      posts.push(factBody(request));
  });
  await winRoundWithPunch(page);
  await expect.poll(() => posts.length, { timeout: 5_000 }).toBe(1);
  expect(posts[0]?.events).toMatchObject([{ type: 'round-won' }]);
  expect(errors).toEqual([]);
});

test('a qualifying POST queues one toast per returned UI row, in order', async ({
  page,
}) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/me', (route) => route.fulfill(json({ user: USER })));

  // A UI-only queue fixture: the backend suites own which fact earns which
  // row. The route returns these two rows once, and only for an eligible
  // batch (a perfect round or a whole match), so a damaged round cannot own
  // the toast.
  const UI_QUEUE_FIXTURE = [
    { id: 'first-win', unlockedAt: '2026-12-03T00:00:00Z' },
    { id: 'perfect', unlockedAt: '2026-12-03T00:00:00Z' },
  ];
  const methods: string[] = [];
  const posts: FactBody[] = [];
  let uiResponses = 0;
  let releaseUi!: () => void;
  const uiFired = new Promise<void>((resolve) => (releaseUi = resolve));
  await page.route('**/api/achievements', (route) => {
    const request = route.request();
    methods.push(request.method());
    const body = factBody(request);
    posts.push(body);
    if (uiResponses === 0 && qualifyingFact(body)) {
      uiResponses += 1;
      releaseUi();
      return route.fulfill(json({ newlyUnlocked: UI_QUEUE_FIXTURE }));
    }
    return route.fulfill(json({ newlyUnlocked: [] }));
  });

  const toasts = await recordToasts(page);
  const arena = await startTrainingVsCpu(page);
  const matchWon = watchMatchWon(page);
  const toast = page.locator('.achievement-toast');
  const final = page.waitForResponse((response) => {
    if (
      !response.url().endsWith('/api/achievements') ||
      response.request().method() !== 'POST'
    )
      return false;
    try {
      return factBody(response.request()).events.some(
        ({ type }) => type === 'match-won',
      );
    } catch {
      return false;
    }
  });
  const firstPosted = page.waitForRequest('**/api/achievements');

  const drive = (async () => {
    await winRoundWithPunch(page);
    // The first real batch is the round fact; a perfect one is eligible, a
    // damaged one is not, and the route gate decides which POST owns the
    // two-row UI fixture.
    expect(factBody(await firstPosted).events).toMatchObject([
      { type: 'round-won' },
    ]);
    await playRemainingRounds(page, arena, () => matchWon() !== null);
    await final;
  })();

  await uiFired;
  await expect(toast).toBeVisible({ timeout: 15_000 });
  await page.screenshot({
    path: test.info().outputPath('achievement-toast.png'),
  });
  await drive;

  // The region stays mounted; the queue drains after both returned rows.
  await expect(toast).toHaveCount(0, { timeout: 15_000 });
  expect(await toasts.labels()).toEqual(['First Blood', 'Perfect']);
  // The card stays mounted across the queue, so labels alone cannot show a
  // repeated display. Two rows = two 4-second intervals (8s); any single
  // repeated display adds one interval and reaches 12s, so the bound stays
  // below that.
  expect(await toasts.span()).toBeGreaterThanOrEqual(6_500);
  expect(await toasts.span()).toBeLessThan(11_500);
  expect(methods.every((method) => method === 'POST')).toBe(true);
  expect(posts.some(qualifyingFact)).toBe(true);
  expect(uiResponses).toBe(1);
  expect(matchWon()!.events).toEqual([{ type: 'match-won', mode: 'cpu' }]);
  expect(errors).toEqual([]);
});

test('a 401 achievement post shows no toast and leaves the match running', async ({
  page,
}) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/me', (route) => route.fulfill(json({ user: USER })));
  const methods: string[] = [];
  const posts: FactBody[] = [];
  await page.route('**/api/achievements', (route) => {
    methods.push(route.request().method());
    posts.push(factBody(route.request()));
    return route.fulfill(json({ error: 'unauthorized' }, 401));
  });

  const toasts = await recordToasts(page);
  const arena = await startTrainingVsCpu(page);
  const matchWon = watchMatchWon(page);
  const final = page.waitForResponse((response) => {
    if (
      !response.url().endsWith('/api/achievements') ||
      response.request().method() !== 'POST'
    )
      return false;
    try {
      return factBody(response.request()).events.some(
        ({ type }) => type === 'match-won',
      );
    } catch {
      return false;
    }
  });

  await winRoundWithPunch(page);
  await playRemainingRounds(page, arena, () => matchWon() !== null);
  await final;

  // Every real batch reached the server and every 401 was discarded. The
  // recorder watched from before the first request through the final
  // response, so a transient or repeated badge would be in this list.
  await expect(page.locator('.achievement-toast')).toHaveCount(0, {
    timeout: 15_000,
  });
  expect(await toasts.labels()).toEqual([]);
  expect(await toasts.span()).toBe(0);
  expect(methods.every((method) => method === 'POST')).toBe(true);
  expect(posts.some(qualifyingFact)).toBe(true);
  expect(posts.length).toBeGreaterThanOrEqual(4);
  expect(errors).toEqual([]);
});

test('external links stay suppressed while a binding capture listens', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/me', (route) => route.fulfill(json({ user: USER })));

  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
    timeout: 60_000,
  });
  await expect(failed).toBeHidden();
  await menu.click();
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  await expect(dialog).toBeVisible();
  const profile = dialog.getByRole('link', { name: 'Profile ↗' });
  const moveList = dialog.getByRole('link', { name: 'Move list ↗' });
  await expect(profile).toBeVisible();
  await expect(moveList).toBeVisible();

  // While a Controls capture listens, a middle-click on either external
  // link opens nothing and the capture still waits (auxclick, not just
  // click, is suppressed — HPA-1220 fix round 2).
  await dialog.getByRole('button', { name: 'Controls', exact: true }).click();
  const cell = dialog.locator(
    '[data-bind-cell="keyboard"][data-action="kick"]',
  );
  await cell.click();
  await expect(cell).toHaveText('Press a key…');
  const pages = page.context().pages().length;
  await profile.click({ button: 'middle' });
  await moveList.click({ button: 'middle' });
  await page.waitForTimeout(500);
  expect(page.context().pages().length).toBe(pages);
  await expect(dialog).toBeVisible();
  await expect(cell).toHaveText('Press a key…');

  // Esc cancels the capture; both links open normally again (middle-click
  // and left-click).
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(cell).not.toHaveText('Press a key…');
  // A middle-click opens its tab through the browser UI rather than a
  // renderer popup, so the new page is read off the context's page list.
  const openPopup = async (
    link: typeof profile,
    activate: () => Promise<void>,
    urlPart: string,
  ) => {
    const beforePages = page.context().pages();
    await activate();
    await expect
      .poll(() => page.context().pages().length, { timeout: 15_000 })
      .toBeGreaterThan(beforePages.length);
    const popup = page
      .context()
      .pages()
      .find((p) => !beforePages.includes(p))!;
    await expect.poll(() => popup.url()).toContain(urlPart);
    await popup.close();
    await expect(link).toBeVisible();
  };
  await openPopup(
    profile,
    () => profile.click({ button: 'middle' }),
    'profile.html',
  );
  await openPopup(moveList, () => moveList.click(), 'instructions.html');
  expect(errors).toEqual([]);
});

test('the toast keeps a long title and stays off the fight on short layouts', async ({
  page,
}) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/me', (route) => route.fulfill(json({ user: USER })));
  // Layout-only fixture: this test owns the card's geometry, not which fact
  // earns a row; the qualifying-POST test above and the backend suites own
  // eligibility.
  await page.route('**/api/achievements', (route) =>
    route.fulfill(
      json({
        newlyUnlocked: [{ id: 'br-chaos', unlockedAt: '2026-12-03T00:00:00Z' }],
      }),
    ),
  );

  const measure = () =>
    page.evaluate(() => {
      const box = (selector: string) => {
        const element = document.querySelector(selector);
        if (!element) throw new Error(`missing ${selector}`);
        const rect = element.getBoundingClientRect();
        return {
          top: rect.top,
          bottom: rect.bottom,
          left: rect.left,
          right: rect.right,
          width: rect.width,
          height: rect.height,
        };
      };
      return {
        canvas: box('.arena canvas'),
        card: box('.achievement-toast'),
      };
    });
  const overlaps = (
    card: { top: number; bottom: number; left: number; right: number },
    canvas: { top: number; bottom: number; left: number; right: number },
  ) =>
    card.left < canvas.right &&
    card.right > canvas.left &&
    card.top < canvas.bottom &&
    card.bottom > canvas.top;
  const inViewport = (
    card: { top: number; bottom: number; left: number; right: number },
    width: number,
    height: number,
  ) =>
    card.left >= 0 &&
    card.top >= 0 &&
    card.right <= width &&
    card.bottom <= height;
  const toast = page.locator('.achievement-toast');

  await page.setViewportSize({ width: 568, height: 320 });
  const arena = await startTrainingVsCpu(page);
  const first = page.waitForRequest('**/api/achievements');
  await winRoundWithPunch(page);
  await first;
  await expect(toast).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('achievement-toast-568x320.png'),
  });
  const narrow = await measure();
  expect(
    await toast
      .locator('.toast-copy strong')
      .evaluate((element) => element.scrollWidth <= element.clientWidth),
    'Last One Standing is not ellipsized',
  ).toBe(true);
  // The side letterbox holds the card, so none of the fight is covered.
  expect(overlaps(narrow.card, narrow.canvas)).toBe(false);
  expect(inViewport(narrow.card, 568, 320)).toBe(true);

  // A second round at 390x280 leaves a 142px canvas; its side letterbox is
  // narrower, but still holds the card off the fight.
  await expect(arena.opponent).toHaveText('490', { timeout: 60_000 });
  await page.setViewportSize({ width: 390, height: 280 });
  const second = page.waitForRequest('**/api/achievements');
  await winRoundWithPunch(page);
  await second;
  await expect(toast).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('achievement-toast-390x280.png'),
  });
  const tiny = await measure();
  expect(tiny.canvas.height).toBeLessThan(148);
  expect(overlaps(tiny.card, tiny.canvas)).toBe(false);
  expect(inViewport(tiny.card, 390, 280)).toBe(true);
  await expect(toast.locator('.toast-copy strong')).toHaveText(
    'Last One Standing',
  );

  // 390x300 leaves about 87px a side, below the old 96px side cutoff. The
  // narrowed side card still fits off the fight instead of falling back to
  // the full-width band across it.
  await expect(arena.opponent).toHaveText('490', { timeout: 60_000 });
  await page.setViewportSize({ width: 390, height: 300 });
  const third = page.waitForRequest('**/api/achievements');
  await winRoundWithPunch(page);
  await third;
  await expect(toast).toBeVisible();
  // Assert while the 4-second card is up; the match ends on this round, so a
  // later match-won toast is not guaranteed to fill the gap.
  await expect(toast.locator('.toast-copy strong')).toHaveText(
    'Last One Standing',
  );
  const below = await measure();
  // The measured side gap itself, not the canvas height, proves this size is
  // below the old 96px cutoff (390 - 216px canvas = 87px per side).
  const sideGap = Math.min(below.canvas.left, 390 - below.canvas.right);
  expect(sideGap).toBeGreaterThanOrEqual(64);
  expect(sideGap).toBeLessThan(96);
  expect(overlaps(below.card, below.canvas)).toBe(false);
  expect(inViewport(below.card, 390, 300)).toBe(true);
  await page.screenshot({
    path: test.info().outputPath('achievement-toast-390x300.png'),
  });
  expect(errors).toEqual([]);
});
