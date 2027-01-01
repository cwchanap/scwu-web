import { expect, test, type Page } from '@playwright/test';
import { settleFrames } from '../pad';
import {
  expectArenaReady,
  formatGameStatus,
  pressKey,
  readGameStatus,
  runPunchLoop,
  sceneBoardDiff,
  sceneLuminance,
  skipDemoToBattle,
  waitForStatus,
  type GameStatusSnapshot,
  type SceneRect,
} from '../training';

// HPA-1223: the delayed-reinforcement regression reads the game's
// accessible status (screens, seat rows, the seat-wait hold) and
// drives the verified bounded input sequence — walk right, punch
// whenever idle, the same sequence br-chaos-battle.test.ts pins in
// Vitest — with only Chung's pack held at the network gate. No scene
// reads or writes: Kiki falls to real punches at x100 player damage.
const MODE_LEFT: SceneRect = { x: 160, y: 320, w: 180, h: 140 };
const MODE_RIGHT: SceneRect = { x: 620, y: 320, w: 180, h: 140 };
const HEADER: SceneRect = { x: 440, y: 65, w: 80, h: 65 };
const B4_CHAOS: SceneRect = { x: 505, y: 310, w: 130, h: 80 };
const B4_ANOTHER: SceneRect = { x: 325, y: 310, w: 130, h: 80 };
const VIEW = { timeout: 15_000 };

const enterChaos = async (page: Page, beforeConfirm?: () => void) => {
  // One navigation, discovered by public status: the title's presses
  // land on the character select (or straight on the mode select when
  // the pick's closing wait already ran), each step waited on its
  // screen/choice; the board pixels stay independent visual asserts.
  await expectArenaReady(page);
  await pressKey(page, 'g');
  await pressKey(page, 'g');
  const onSelect = await waitForStatus(
    page,
    (s) =>
      (s.screen === 'character select' || s.screen === 'mode select') &&
      s.loading === false,
    30_000,
    'the title never reached a select screen',
  );
  if (onSelect.screen === 'character select') {
    // open() reports the select before tick 1 rests its cursor: settle
    // two frames so this pick chooses instead of being spent resting.
    await settleFrames(page);
    await pressKey(page, 'g');
  }
  await waitForStatus(
    page,
    (s) =>
      s.screen === 'mode select' && s.choice === 'story' && s.loading === false,
    30_000,
    'Ryuko’s pick never opened the mode select',
  );
  await expect
    .poll(() => sceneLuminance(page, MODE_LEFT), VIEW)
    .toBeGreaterThan(170);
  await expect
    .poll(() => sceneBoardDiff(page, MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(40);
  await pressKey(page, 'd');
  await waitForStatus(
    page,
    (s) =>
      s.screen === 'mode select' && s.choice === 'br' && s.loading === false,
    15_000,
    'the mode step never showed Choice: br',
  );
  await expect
    .poll(() => sceneBoardDiff(page, MODE_RIGHT, MODE_LEFT), VIEW)
    .toBeGreaterThan(30);
  await pressKey(page, 'Enter');
  await waitForStatus(
    page,
    (s) =>
      s.screen === 'route select' &&
      s.choice === 'br-zero' &&
      s.loading === false,
    15_000,
    'the mode confirm never opened the route select on br-zero',
  );
  await expect
    .poll(() => sceneLuminance(page, HEADER), VIEW)
    .toBeGreaterThan(160);
  await pressKey(page, 'd');
  await waitForStatus(
    page,
    (s) =>
      s.screen === 'route select' &&
      s.choice === 'br-another' &&
      s.loading === false,
    15_000,
    'the route step never showed Choice: br-another',
  );
  await expect
    .poll(() => sceneBoardDiff(page, B4_ANOTHER, B4_CHAOS), VIEW)
    .toBeGreaterThan(30);
  await pressKey(page, 'd');
  await waitForStatus(
    page,
    (s) =>
      s.screen === 'route select' &&
      s.choice === 'br-chaos' &&
      s.loading === false,
    15_000,
    'the route step never showed Choice: br-chaos',
  );
  await expect
    .poll(() => sceneBoardDiff(page, B4_CHAOS, B4_ANOTHER), VIEW)
    .toBeGreaterThan(30);
  beforeConfirm?.();
  await pressKey(page, 'Enter');
};

// Dispatch the verified inputs under the hold for at least the probe
// span, then take the after-read: a real hold keeps wait, pending
// seat, health, action, roster and count frozen under input.
const probeWithInput = async (
  page: Page,
  ms = 500,
): Promise<GameStatusSnapshot> => {
  const end = Date.now() + ms;
  await page.keyboard.down('d');
  try {
    while (Date.now() < end) {
      await page.keyboard.press('g', { delay: 50 });
      await page.waitForTimeout(60);
    }
  } finally {
    await page.keyboard.up('d');
  }
  return readGameStatus(page);
};

test('CHAOS pauses while a due reinforcement pack is held, then resumes', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const startedAt = Date.now();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem(
      'scwu.cheats',
      JSON.stringify({
        enabled: true,
        playerHpMultiplier: 100,
        playerDamageMultiplier: 100,
      }),
    );
  });

  // Hold the selected pair lane's second fighter after the initial batch.
  const pending = new Set<string>();
  let confirm = false;
  let openingFinished = false;
  let sawStage = false;
  let held = '';
  const bossLane = new Set([
    'zaku',
    'pachelo',
    'golf',
    'asura',
    'rario',
    'ttro',
    'astroman',
    'zmega',
    'zenka',
    'alpha',
    'shinz',
    'dora',
    'delta',
    'fivetimes',
    'saiba',
  ]);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/packs/*.bin', async (route) => {
    const url = route.request().url();
    if (!confirm || !/\/(stage|fighter)-/.test(url)) return route.continue();
    if (!openingFinished) {
      pending.add(url);
      sawStage ||= /\/stage-thunderbell\.bin(?:[?#]|$)/.test(url);
    } else {
      const who = /\/fighter-([a-z0-9-]+)\.bin/.exec(url)?.[1];
      if (who && !held && !bossLane.has(who)) {
        held = who;
        await gate;
      }
    }
    return route.continue();
  });
  page.on('requestfinished', (request) => {
    if (pending.delete(request.url()) && sawStage && pending.size === 0)
      openingFinished = true;
  });

  try {
    // Seed 13 opens on Thunder Bell with KIKI and CHUNG (HPA-1072).
    await page.goto('/?seed=13');
    await enterChaos(page, () => {
      confirm = true;
    });
    await skipDemoToBattle(page);
    await expect.poll(() => held, { timeout: 30_000 }).not.toBe('');
    expect(held).toBe('chung');
    const opening = await waitForStatus(
      page,
      (s) =>
        s.screen === 'battle' && s.seats.length === 51 && s.enemiesLeft === 49,
      30_000,
      'CHAOS never showed the live battle with 49 enemies',
    );
    expect(opening.seats[0]).toMatchObject({
      key: 'ryuko',
      side: 'player',
      state: 'present',
    });
    expect(opening.seats[1]).toMatchObject({
      key: 'kiki',
      side: 'hostile',
      state: 'present',
    });
    expect(opening.seats[2]).toMatchObject({
      key: 'chung',
      side: 'hostile',
      state: 'pending',
    });
    expect(held).toBe(opening.seats[2].key);
    // Kiki's row carries her native life; the trigger mark below is
    // computed from it (no enemy-HP cheat scales it).
    expect(opening.seats[1].maxHp).toBe(490);
    const lineup = opening.seats.map((s) => s.key);
    test.info().annotations.push({
      type: 'chaos-lineup-seed13',
      description: lineup.join(','),
    });
    console.log(`CHAOS seed=13 lineup (${lineup.length}): ${lineup.join(',')}`);

    // The drive starts only on a live round (roundLive alone — no
    // Vs. CPU clock/meter gates), and the loop re-checks it before
    // its first punch, so the hold below can only be reached by a
    // live-round player attack, never by CPU attrition alone.
    await waitForStatus(
      page,
      (s) => s.screen === 'battle' && s.roundLive,
      30_000,
      'the CHAOS round never went live',
    );
    // The verified sequence drives Kiki down (or below her mark)
    // under one deadline. Transient boss-lane waits pause the loop
    // and resume as they clear; only the pair-lane hold stops it.
    const drive = await runPunchLoop(page, {
      deadlineMs: 120_000,
      punchKey: 'g',
      punchCode: 'KeyG',
      walkKey: 'd',
      walkCode: 'KeyD',
      gateOnRoundLive: true,
      pauseOnSeatWait: true,
      stopOnSeatWait: {
        pendingIndex: 2,
        pendingKey: 'chung',
        watchedIndex: 1,
        watchedKey: 'kiki',
      },
    });
    if (drive.timedOut)
      throw new Error(
        `CHAOS pair wait never held after ${drive.presses} punches (last: ${formatGameStatus(drive.snapshot)})`,
      );
    // Dispatched keys prove nothing (an ignored press still counts, and
    // the boss lane can drop Kiki alone): the 1P public Action text the
    // loop recorded must show Ryuko's punch (source action 178).
    expect(
      drive.actionsSeen.some((a) => /^action 178(\+|$)/.test(a)),
      `CHAOS drive never showed Ryuko punching (actions=${drive.actionsSeen.join('|')}; last: ${formatGameStatus(drive.snapshot)})`,
    ).toBe(true);
    const frozen = drive.snapshot;
    console.log(
      `CHAOS drive: ${drive.presses} punches; actions=${drive.actionsSeen.join('|')}; kiki ${frozen.seats[1].state} ${frozen.seats[1].hp}/${frozen.seats[1].maxHp}; boss ${frozen.seats[33].key} ${frozen.seats[33].state} ${frozen.seats[33].hp}/${frozen.seats[33].maxHp}; enemies ${frozen.enemiesLeft}`,
    );
    const mark = Math.trunc((frozen.seats[1].maxHp * 30) / 100);
    expect(frozen.seatWait).toBe(true);
    expect(frozen.seats[2]).toMatchObject({ key: 'chung', state: 'pending' });
    expect(frozen.seats[1].key).toBe('kiki');
    expect(
      frozen.seats[1].state === 'down' ||
        frozen.seats[1].state === 'out' ||
        frozen.seats[1].hp < mark,
    ).toBe(true);

    const probed = await probeWithInput(page);
    expect(probed.seatWait).toBe(true);
    expect(probed.seats[2]).toMatchObject({ key: 'chung', state: 'pending' });
    expect(probed.seats).toEqual(frozen.seats);
    expect(probed.action).toBe(frozen.action);
    expect(probed.playerHp).toBe(frozen.playerHp);
    expect(probed.enemiesLeft).toBe(frozen.enemiesLeft);

    release();
    const resumed = await waitForStatus(
      page,
      (s) => s.seatWait === false && s.seats[2]?.state === 'present',
      30_000,
      'the seat wait never cleared and Chung never entered after release',
    );
    expect(resumed.seats[1].key).toBe('kiki');
    expect(resumed.seats.map((s) => s.key)).toEqual(lineup);

    // Renewed play is a changed action or changed HP on a still-live
    // battle snapshot — a roster-state change alone (down→out) never
    // proves it. Retirement and seat identity stay the separate
    // assertions above (Chung present, Kiki's seat, the lineup).
    await waitForStatus(
      page,
      (s) =>
        s.screen === 'battle' &&
        s.loading === false &&
        (s.action !== frozen.action ||
          s.seats.some((r, i) => r.hp !== frozen.seats[i]?.hp)),
      30_000,
      'no renewed action or damage after Chung entered',
    );

    // The counter must reflect an actual defeat during the run,
    // independently of what triggered entry. If Kiki crossed her
    // mark alive (entry preceded any KO), no hostile is down/out
    // yet: keep driving the verified inputs under the remaining
    // 180 s budget until a real defeat lands, then assert the drop.
    const hasDefeat = (s: GameStatusSnapshot) =>
      s.seats.some(
        (r) =>
          r.side === 'hostile' && (r.state === 'down' || r.state === 'out'),
      );
    const beforeFinal = await readGameStatus(page);
    if (!hasDefeat(beforeFinal)) {
      console.log(
        'CHAOS: no defeat yet after entry; continuing drive until a hostile falls',
      );
      const remainingMs = 180_000 - (Date.now() - startedAt) - 15_000;
      if (remainingMs <= 0)
        throw new Error(
          `no budget left to drive to a defeat (last: ${formatGameStatus(beforeFinal)})`,
        );
      const drive2 = await runPunchLoop(page, {
        deadlineMs: remainingMs,
        punchKey: 'g',
        punchCode: 'KeyG',
        walkKey: 'd',
        walkCode: 'KeyD',
        gateOnRoundLive: true,
        pauseOnSeatWait: true,
        stopOnDefeat: true,
      });
      console.log(
        `CHAOS defeat drive: ${drive2.presses} punches; actions=${drive2.actionsSeen.join('|')}`,
      );
      if (drive2.timedOut)
        throw new Error(
          `no hostile defeat before the deadline (last: ${formatGameStatus(drive2.snapshot)})`,
        );
    }

    // One DOM read: the counter against every hostile row still in
    // play (pending or present; down/out are defeats). No summons
    // joined this run, and a defeat must have landed by now.
    const final = await readGameStatus(page);
    const hostileAlive = final.seats.filter(
      (r) =>
        r.side === 'hostile' &&
        (r.state === 'pending' || r.state === 'present'),
    ).length;
    expect(final.enemiesLeft).toBe(hostileAlive);
    expect(final.enemiesLeft).toBeLessThan(49);
    expect(hasDefeat(final)).toBe(true);
    expect(final.seats.map((s) => s.key)).toEqual(lineup);
    expect(final.seats[1].key).toBe('kiki');
    expect(errors).toEqual([]);
  } finally {
    release();
  }
});
