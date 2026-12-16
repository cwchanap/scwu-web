import { expect, test, type Page } from '@playwright/test';
import { settleFrames } from '../pad';
import { SUMMONABLE } from '../roster';
import {
  expectArenaReady,
  pressKey,
  sampleScene,
  waitForStatus,
} from '../training';

// HPA-972's summon journey the repeatable suite must never lose: both
// sides summon through the real pack loader, the close restores the
// frozen fight, and the Enemy HP bars checkbox stays a session option —
// saved cheats persist, it does not. The summoned fighters' rules and
// bars are covered by the Vitest suite (vs.test.ts, cheat-rules.test.ts);
// the HUD draws them on the canvas, which the browser-MCP screenshots
// in the task report show. The canvas CHEAT badge itself is asserted here
// as pixels (cheatBadgeGold) — the sr-only GameStatus announcement alone
// cannot prove the HUD draws it.

// Into a practice battle, as the smoke journeys: buttons skip T2, pick
// VS single, both cursors rest on Ryuko and start.
const bootIntoBattle = async (page: Page) => {
  const menu = page.getByRole('button', { name: 'Menu' });
  await expectArenaReady(page);
  const health = page.locator('[aria-label="Match health"]');
  // One navigation, discovered by public status: skip T2, down to VS
  // single and choose it, wait on the character select, then both
  // cursors rest on Ryuko and start. The life meters stay an
  // independent health assertion on the battle.
  for (const key of ['g', 's', 'g']) await pressKey(page, key);
  await waitForStatus(
    page,
    (s) => s.screen === 'character select' && s.loading === false,
    30_000,
    'VS single never opened the character select',
  );
  // open() reports the select before its first tick rests a cursor
  // (select.ts tick 1): a press in that gap is spent resting, so let
  // Phaser's update run two frames before either side picks.
  await settleFrames(page);
  for (const key of ['g', 'g']) await pressKey(page, key);
  await waitForStatus(
    page,
    (s) =>
      s.screen === 'battle' &&
      s.loading === false &&
      s.seats.length >= 2 &&
      s.seats[0]?.state === 'present',
    30_000,
    'the practice battle never showed live seats',
  );
  await expect(health).toContainText('510 510', { timeout: 10_000 });
  return { menu, dialog: page.getByRole('dialog', { name: 'Menu' }), health };
};

// One present seat row by key and side, at full native life — the
// readable roster's proof a summon landed where the dialog said.
const summonedSeat = async (page: Page, key: string, side: string) =>
  waitForStatus(
    page,
    (st) =>
      st.screen === 'battle' &&
      st.seats.some(
        (r) =>
          r.key === key &&
          r.side === side &&
          r.state === 'present' &&
          r.hp === r.maxHp &&
          r.hp > 0,
      ),
    30_000,
    `no present full-life ${side} seat for ${key}`,
  );

// The authored canvas CHEAT badge (hud.ts): gold italic text centred at
// (480, 66) of the 960×720 scene, a region the HUD's other art — timer box
// and digits above it, win marks and bars beside it — never reaches. Its
// #ffd24a fill is counted from a composited page screenshot (canvas
// .toDataURL is blank for this WebGL context), scaled through the canvas's
// box and devicePixelRatio as mode-select.spec.ts samples. Verified empty
// (0 gold pixels) through the VS splash and letterings and full (≈190)
// once the badge draws, so the count splits hard: 0 hidden, >20 shown.
const CHEAT_BADGE = { x: 445, y: 50, w: 70, h: 32 };
const cheatBadgeGold = async (page: Page) =>
  (await sampleScene(page, { badge: CHEAT_BADGE })).badge.gold;

test('summons an enemy and a partner, then the fight resumes', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  const { menu, dialog, health } = await bootIntoBattle(page);

  // Cheats on first, so the localStorage key set is settled before the
  // session-option comparison below.
  await menu.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cheats' }).click();
  await dialog.getByLabel('Cheat mode').check();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('scwu.cheats')))
    .not.toBeNull();

  // The Enemy HP bars checkbox is a live session option (HPA-972): it
  // joins no saved JSON — toggling it writes nothing, and a reload
  // drops it while the cheats persist.
  await dialog.getByRole('button', { name: 'Match', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Enemy HP bars' }).check();
  const keys = await page.evaluate(() => Object.keys(localStorage).sort());
  expect(keys).toContain('scwu.cheats');

  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();
  await page.keyboard.press('Control+Backquote');
  await expect(dialog).toBeVisible();
  const tiles = dialog.getByRole('option');
  await expect(tiles).toHaveCount(SUMMONABLE);

  // The summon view opens on the enemy side with the cursor on Ryuko
  // and focus on her tile, so an immediate Enter would confirm her —
  // the pick still goes by pointer here: a tile click loads her pack
  // and joins her against 1P.
  await expect(dialog.getByRole('button', { name: 'Enemy' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(tiles.nth(0)).toBeFocused();
  await tiles.nth(0).click();
  await expect(dialog.locator('.note')).toContainText(
    'Ryuko joined the fight.',
    { timeout: 30_000 },
  );
  // The roster agrees: a second hostile Ryuko beside the CPU's own,
  // at full life (the boot opponent is the first hostile Ryuko).
  const afterEnemy = await waitForStatus(
    page,
    (st) =>
      st.screen === 'battle' &&
      st.seats.filter(
        (r) =>
          r.key === 'ryuko' &&
          r.side === 'hostile' &&
          r.state === 'present' &&
          r.hp === r.maxHp,
      ).length >= 2,
    30_000,
    'no second hostile Ryuko seat after the summon',
  );
  expect(afterEnemy.seats[0]).toMatchObject({ key: 'ryuko', side: 'player' });

  // Partner side: ↓ from the side button returns focus to the remembered
  // tile (Ryuko's, just summoned), and one → moves the cursor onto Zoma,
  // whose pack loads from the same pack store on its way in beside 1P.
  await dialog.getByRole('button', { name: 'Partner' }).click();
  await page.keyboard.press('ArrowDown');
  await expect(tiles.nth(0)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(tiles.nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(dialog.locator('.note')).toContainText(
    'Zoma joined the fight.',
    { timeout: 30_000 },
  );
  const afterPartner = await summonedSeat(page, 'zoma', 'ally');
  expect(afterPartner.seats[0]).toMatchObject({ key: 'ryuko', side: 'player' });

  // And a second enemy, SHUWA (HPA-1304): the authored fighter's pack
  // comes from the same store as the source roster's.
  await dialog.getByRole('button', { name: 'Enemy' }).click();
  await dialog.getByRole('option', { name: 'SHUWA', exact: true }).click();
  await expect(dialog.locator('.note')).toContainText(
    'SHUWA joined the fight.',
    { timeout: 30_000 },
  );
  const afterShuwa = await summonedSeat(page, 'shuwa', 'hostile');
  expect(afterShuwa.seats.map((r) => r.key)).toEqual([
    'ryuko',
    'ryuko',
    'ryuko',
    'zoma',
    'shuwa',
  ]);

  // Esc closes; the modal pause lifts with it, focus returns to the
  // arena and the fight plays on — a held direction walks.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('.arena canvas')).toBeFocused();
  await expect(page.getByRole('button', { name: 'Resume match' })).toBeHidden();
  // The opponent, Ryuko and SHUWA now all fight 1P, so a hit or a knockdown
  // can hold 1P past a short window (CI saw get up, launch, knockdown, get
  // up and a heavy hit in 5 s). Keep the direction held and give the walk
  // the time a few knockdowns take, as the CHAOS tests wait out
  // CPU hits: the walk still proves the fight plays on under real input.
  await page.keyboard.down('d');
  await expect(health).toContainText(/Action: (back)?walk/, {
    timeout: 25_000,
  });
  await page.keyboard.up('d');

  // A reload keeps the saved cheats but not the session's Enemy HP
  // bars pick, and wrote no other key.
  await page.reload();
  const { menu: reloaded, dialog: reopened } = await bootIntoBattle(page);
  await reloaded.click();
  await expect(reopened).toBeVisible();
  await expect(
    reopened.getByRole('checkbox', { name: 'Enemy HP bars' }),
  ).not.toBeChecked();
  expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual(
    keys,
  );
  const cheats = await page.evaluate(() => localStorage.getItem('scwu.cheats'));
  expect(JSON.parse(cheats!).enabled).toBe(true);
  expect(errors).toEqual([]);
});

test('the first summon marks the run cheated at once and the CPU fights', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  const { menu, dialog, health } = await bootIntoBattle(page);

  // Cheat mode on while a battle runs stays pending: nothing announces a
  // cheated run yet.
  await menu.click();
  await dialog.getByRole('button', { name: 'Cheats' }).click();
  await dialog.getByLabel('Cheat mode').check();
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();
  await expect(health).not.toContainText('Cheat mode is on for this run.');
  // The canvas agrees in pixels: the CHEAT badge stays hidden while the
  // switch is only pending — a badge wired to the pending switch instead
  // of match.cheated would already draw here.
  await expect.poll(() => cheatBadgeGold(page)).toBe(0);

  await page.keyboard.press('Control+Backquote');
  await expect(dialog).toBeVisible();
  // Ryuko's pack is already resident: the summon lands at once.
  await dialog.getByRole('option').nth(0).click();
  await expect(dialog.locator('.note')).toContainText(
    'Ryuko joined the fight.',
    { timeout: 30_000 },
  );
  // GameStatus.cheated flips the moment the summon lands, with the
  // canvas HUD's CHEAT badge drawing from the same mark.
  await expect(health).toContainText('Cheat mode is on for this run.');
  // The boot CPU is already a hostile Ryuko at full life (the dialog
  // pauses the fight), so presence alone proves nothing here: require
  // the second hostile Ryuko row, as the first summon test does.
  const afterSummon = await waitForStatus(
    page,
    (st) =>
      st.screen === 'battle' &&
      st.seats.filter(
        (r) =>
          r.key === 'ryuko' &&
          r.side === 'hostile' &&
          r.state === 'present' &&
          r.hp === r.maxHp,
      ).length >= 2,
    30_000,
    'no second hostile Ryuko seat after the summon',
  );
  expect(afterSummon.seats[0]).toMatchObject({ key: 'ryuko', side: 'player' });

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('.arena canvas')).toBeFocused();
  // And the badge itself draws from the same mark: the summon's gold CHEAT
  // tag under the timer, not only the sr-only announcement.
  await expect.poll(() => cheatBadgeGold(page)).toBeGreaterThan(20);
  // The summoned CPU plays: one of the two standing fighters loses life
  // to it without any input.
  const meters = [
    page.getByRole('meter', { name: 'Player health' }),
    page.getByRole('meter', { name: 'Opponent health' }),
  ];
  await expect
    .poll(
      async () =>
        Math.min(
          ...(await Promise.all(
            meters.map(async (m) =>
              Number((await m.getAttribute('aria-valuenow')) ?? 510),
            ),
          )),
        ),
      { timeout: 45_000 },
    )
    .toBeLessThan(510);
  expect(errors).toEqual([]);
});

test('Escape during a slow pack load cancels without a late spawn', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  // Zoma's pack, held back so the dialog is mid-load while the keys are
  // tried. No artificial hooks: the delay is the network's, the rest is
  // the production build's own UI. A gate the test releases holds it —
  // never a fixed sleep a slow worker's steps can outlast.
  let loaded = 0;
  let releasePack!: () => void;
  const packGate = new Promise<void>((resolve) => {
    releasePack = resolve;
  });
  await page.route('**/packs/fighter-zoma.bin', async (route) => {
    await packGate;
    loaded++;
    await route.continue();
  });
  const { menu, dialog, health } = await bootIntoBattle(page);

  await menu.click();
  await dialog.getByRole('button', { name: 'Cheats' }).click();
  await dialog.getByLabel('Cheat mode').check();
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await page.keyboard.press('Control+Backquote');
  await expect(dialog).toBeVisible();
  // Watch the pack's delivery itself: `loaded` counts the route's release,
  // which still leaves the response and the app's load unsettled — the
  // request's own rejection note below is the settle the assertions read.
  const packReceived = page.waitForResponse('**/packs/fighter-zoma.bin');
  await dialog.getByRole('option').nth(1).click();
  await expect(dialog.locator('.note')).toContainText('Loading Zoma…');

  // The dialog holds focus through the load, so Esc stays the dialog's:
  // it closes, cancelling the summon and restoring the pause state.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('.arena canvas')).toBeFocused();
  await page.keyboard.press('p');
  await expect(
    page.getByRole('button', { name: 'Resume match' }),
  ).toBeVisible();
  await page.keyboard.press('p');
  await expect(page.getByRole('button', { name: 'Resume match' })).toBeHidden();
  await page.keyboard.down('d');
  await expect(health).toContainText(/Action: (back)?walk/);
  await page.keyboard.up('d');

  // The delayed response lands after the cancel: adopted, not spawned —
  // the run still reads uncheated. The app's own settle signal is the
  // cancelled request's rejection note, which the load's COMPLETE handler
  // writes only after the pack's decode and cache adds have run, so the
  // no-spawn assert cannot outrun a late spawn. The closed dialog drops
  // its role, so the note's own element is polled, not the dialog's.
  releasePack();
  await packReceived;
  await expect
    .poll(() => page.locator('.note').textContent(), { timeout: 30_000 })
    .toContain('The match moved on before the fighter loaded.');
  await expect.poll(() => loaded).toBe(1);
  await expect(health).not.toContainText('Cheat mode is on for this run.');
  // Adopted, not spawned: the roster is still the boot pair, no Zoma row.
  const afterCancel = await waitForStatus(
    page,
    (st) => st.screen === 'battle' && st.seats.length === 2,
    30_000,
    'battle seats never settled after the canceled summon',
  );
  expect(afterCancel.seats.map((r) => r.key)).toEqual(['ryuko', 'ryuko']);
  expect(afterCancel.seats.some((r) => r.key === 'zoma')).toBe(false);
  // A fresh summon of the same fighter joins at once off the adopted
  // pack — no second download — and only now marks the run cheated.
  await page.keyboard.press('Control+Backquote');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('option').nth(1).click();
  await expect(dialog.locator('.note')).toContainText(
    'Zoma joined the fight.',
    { timeout: 10_000 },
  );
  expect(loaded).toBe(1);
  await expect(health).toContainText('Cheat mode is on for this run.');
  const afterRepicks = await summonedSeat(page, 'zoma', 'hostile');
  expect(afterRepicks.seats.filter((r) => r.key === 'zoma')).toHaveLength(1);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});

test('a re-pick while its pack is still landing keeps the loading note', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  // Zoma's pack held back so the cancel and the re-pick both land while
  // it is still in flight — a gate the test releases, never a fixed
  // sleep: a slow worker's steps between the picks can outlast 3 s and
  // land the pack before the re-pick's loading note is read.
  let releasePack!: () => void;
  const packGate = new Promise<void>((resolve) => {
    releasePack = resolve;
  });
  await page.route('**/packs/fighter-zoma.bin', async (route) => {
    await packGate;
    await route.continue();
  });
  const { menu, dialog } = await bootIntoBattle(page);

  await menu.click();
  await dialog.getByRole('button', { name: 'Cheats' }).click();
  await dialog.getByLabel('Cheat mode').check();
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await page.keyboard.press('Control+Backquote');
  await dialog.getByRole('option').nth(1).click();
  await expect(dialog.locator('.note')).toContainText('Loading Zoma…');

  // Escape cancels the request, not the pack. Reopening and picking the
  // same fighter supersedes the first request — whose rejection must not
  // overwrite this one's loading note nor re-enable the grid mid-load
  // (HPA-972 review: a superseded confirm's late settle clobbered both).
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.keyboard.press('Control+Backquote');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('option').nth(1).click();
  // The superseded request's rejection lands on a microtask behind the
  // click, so a beat later the live note and the disabled grid are the
  // state that proves it never wrote.
  await page.waitForTimeout(300);
  await expect(dialog.locator('.note')).toContainText('Loading Zoma…');
  await expect(dialog.getByRole('option').first()).toBeDisabled();
  // The in-flight pack serves the re-pick too: it still joins.
  releasePack();
  await expect(dialog.locator('.note')).toContainText(
    'Zoma joined the fight.',
    { timeout: 30_000 },
  );
  const afterRepicks = await summonedSeat(page, 'zoma', 'hostile');
  expect(afterRepicks.seats.filter((r) => r.key === 'zoma')).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('a summon settled after reopening writes nothing into the new visit', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  // Zoma's pack gated so the close and the reopen both land mid-load;
  // the first confirm's settle after the release is the stale write the
  // reopened visit must ignore (HPA-972 review: the generation now opens
  // with the dialog, so a prior visit's late outcome can write no note
  // nor pull focus off the highlighted tile).
  let releasePack!: () => void;
  const packGate = new Promise<void>((resolve) => {
    releasePack = resolve;
  });
  await page.route('**/packs/fighter-zoma.bin', async (route) => {
    await packGate;
    await route.continue();
  });
  const { menu, dialog } = await bootIntoBattle(page);

  await menu.click();
  await dialog.getByRole('button', { name: 'Cheats' }).click();
  await dialog.getByLabel('Cheat mode').check();
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await page.keyboard.press('Control+Backquote');
  await dialog.getByRole('option').nth(1).click();
  await expect(dialog.locator('.note')).toContainText('Loading Zoma…');

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.keyboard.press('Control+Backquote');
  await expect(dialog).toBeVisible();
  const tiles = dialog.getByRole('option');
  await expect(tiles.nth(0)).toBeFocused();

  // The first visit's confirm settles on a microtask behind the pack's
  // release: its 'moved on' rejection belongs to that visit, so the new
  // one keeps its empty note and the first tile's focus. A suppressed
  // settle writes nothing else to wait on, so the settle stamp is the
  // signal — it lands however long the pack's decode takes.
  const packReceived = page.waitForResponse('**/packs/fighter-zoma.bin');
  releasePack();
  await packReceived;
  await expect(dialog.locator('.note')).toHaveAttribute(
    'data-summon-settles',
    '1',
  );
  await expect(dialog.locator('.note')).toContainText(
    'Pick a fighter to join the enemy side.',
  );
  await expect(tiles.nth(0)).toBeFocused();
  // Nor into the roster: the stale settle spawned nobody.
  const afterReopen = await waitForStatus(
    page,
    (st) => st.screen === 'battle' && st.seats.length === 2,
    30_000,
    'battle seats never settled after the reopened visit',
  );
  expect(afterReopen.seats.some((r) => r.key === 'zoma')).toBe(false);
  expect(errors).toEqual([]);
});

test.describe('at a phone size', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('summon works by touch', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/');
    // Entering the battle needs the keyboard journeys; the menu and the
    // summon grid themselves run on taps here.
    const { menu, dialog, health } = await bootIntoBattle(page);

    await menu.tap();
    await expect(dialog).toBeVisible();
    // At ≤700px the rail is the horizontal tab row.
    await dialog.getByRole('button', { name: 'Cheats' }).tap();
    await dialog.getByLabel('Cheat mode').tap();
    await expect(dialog.getByLabel('Cheat mode')).toBeChecked();
    await dialog.getByRole('button', { name: 'Match', exact: true }).tap();
    await dialog.getByRole('checkbox', { name: 'Enemy HP bars' }).tap();
    await expect(
      dialog.getByRole('checkbox', { name: 'Enemy HP bars' }),
    ).toBeChecked();
    await dialog.getByRole('button', { name: '◂ Back to game' }).tap();
    await expect(dialog).toBeHidden();

    await page.keyboard.press('Control+Backquote');
    await expect(dialog).toBeVisible();
    const tiles = dialog.getByRole('option');
    await expect(tiles).toHaveCount(SUMMONABLE);
    // A tap on a tile picks and confirms it: Zoma loads his pack and joins
    // the enemy side (the view's default).
    await tiles.nth(1).tap();
    await expect(dialog.locator('.note')).toContainText(
      'Zoma joined the fight.',
      { timeout: 30_000 },
    );
    // The other side takes its tap too: Ryuko beside 1P.
    await dialog.getByRole('button', { name: 'Partner' }).tap();
    await tiles.nth(0).tap();
    await expect(dialog.locator('.note')).toContainText(
      'Ryuko joined the fight.',
      { timeout: 30_000 },
    );
    await summonedSeat(page, 'zoma', 'hostile');
    await summonedSeat(page, 'ryuko', 'ally');

    await dialog.getByRole('button', { name: '◂ Back to game' }).tap();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.arena canvas')).toBeFocused();
    await expect(
      page.getByRole('button', { name: 'Resume match' }),
    ).toBeHidden();
    await page.keyboard.down('d');
    await expect(health).toContainText(/Action: (back)?walk/);
    await page.keyboard.up('d');
    expect(errors).toEqual([]);
  });
});
