import { expect, test } from '@playwright/test';
import { USER, json } from './stubs';
import {
  factBody,
  playRemainingRounds,
  startTrainingVsCpu,
  watchMatchWon,
  winRoundWithPunch,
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
    'Damage cut cap',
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
    'Damage cut cap',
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
        damageCutMultiplier: 1,
        damageCutCap: 99.9,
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
        damageCutMultiplier: 1,
        damageCutCap: 99.9,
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
  const damageCutCap = dialog.getByLabel('Damage cut cap', { exact: true });
  await damageCutCap.fill('14.44');
  await damageCutCap.blur();
  await expect(damageCutCap).toHaveValue('14.4');
  await dialog.getByRole('button', { name: 'Decrease Damage cut cap' }).click();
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
          JSON.parse(localStorage.getItem('scwu.cheats') ?? '{}').damageCutCap,
      ),
    )
    .toBe(14.4);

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
    dialog.getByLabel('Damage cut cap', { exact: true }),
  ).toHaveValue('14.4');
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
  const damageCutCap = dialog.getByLabel('Damage cut cap', { exact: true });
  await damageCutCap.fill('14.44');
  await damageCutCap.blur();
  // The out-of-range entry clamped to its bound counts as changed too.
  await expect(enemyHp).toHaveValue('100');
  await expect(damageCutCap).toHaveValue('14.4');
  await expect(dialog.getByText('3 changed')).toBeVisible();

  await dialog.getByRole('button', { name: 'Reset all' }).click();
  await expect(cheatSwitch).not.toBeChecked();
  await expect(hp).toHaveValue('1');
  await expect(enemyHp).toHaveValue('1');
  await expect(damageCutCap).toHaveValue('99.9');
  await expect(hp).toBeDisabled();
  await expect(enemyHp).toBeDisabled();
  await expect(damageCutCap).toBeDisabled();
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
        damageCutMultiplier: 1,
        damageCutCap: 99.9,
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

test('a clean round posts its real facts and queues one toast per returned row', async ({
  page,
}) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/me', (route) => route.fulfill(json({ user: USER })));
  const posts: unknown[] = [];
  await page.route('**/api/achievements', (route) => {
    posts.push(route.request().postDataJSON());
    return route.fulfill(
      json(
        posts.length === 1
          ? {
              newlyUnlocked: [
                { id: 'first-win', unlockedAt: '2026-12-03T00:00:00Z' },
                { id: 'perfect', unlockedAt: '2026-12-03T00:00:00Z' },
              ],
            }
          : { newlyUnlocked: [] },
      ),
    );
  });

  const arena = await startTrainingVsCpu(page);
  const matchWon = watchMatchWon(page);
  const posted = page.waitForRequest('**/api/achievements');
  await winRoundWithPunch(page);
  const request = await posted;

  // The game emitted its own round fact; nothing was injected. Zoma may
  // have landed a hit, so perfect can be either way here.
  expect(factBody(request).events).toMatchObject([{ type: 'round-won' }]);

  // One badge per returned row, in arrival order, and none repeated. The
  // round result and the next intro hold the arena well past both.
  const toast = page.locator('.achievement-toast');
  await expect(toast).toBeVisible();
  await expect(toast.locator('strong')).toHaveText('First Blood');
  await expect(toast.locator('img')).toHaveAttribute('src', /first-win\.png$/);
  await page.screenshot({
    path: test.info().outputPath('achievement-toast.png'),
  });

  await expect(toast.locator('strong')).toHaveText('Perfect', {
    timeout: 10_000,
  });
  await expect(toast.locator('img')).toHaveAttribute('src', /perfect\.png$/);
  await expect(toast).toHaveCount(0, { timeout: 10_000 });

  // A damaged round is not a qualifying fact, so the journey finishes the
  // required rounds: the real match-won reaches the server too, and the
  // later responses (empty) queue no duplicate badge.
  await playRemainingRounds(page, arena, () => matchWon() !== null);
  expect(matchWon()!.events).toEqual([{ type: 'match-won', mode: 'cpu' }]);
  expect(
    posts
      .flatMap((body) => (body as { events: { type: string }[] }).events)
      .some(({ type }) => type === 'match-won'),
  ).toBe(true);
  await expect(toast).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a 401 achievement post shows no toast and leaves the match running', async ({
  page,
}) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/me', (route) => route.fulfill(json({ user: USER })));
  const posts: unknown[] = [];
  await page.route('**/api/achievements', (route) => {
    posts.push(route.request().postDataJSON());
    return route.fulfill(json({ error: 'unauthorized' }, 401));
  });

  const arena = await startTrainingVsCpu(page);
  const matchWon = watchMatchWon(page);
  await winRoundWithPunch(page);
  await playRemainingRounds(page, arena, () => matchWon() !== null);
  expect(matchWon()!.events).toEqual([{ type: 'match-won', mode: 'cpu' }]);

  // Every real batch reached the server and every 401 was discarded: no
  // toast, no duplicate, and the match ran to its end.
  await expect(page.locator('.achievement-toast')).toHaveCount(0);
  expect(posts.length).toBeGreaterThanOrEqual(4);
  expect(errors).toEqual([]);
});
