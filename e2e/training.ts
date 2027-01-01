import { expect, type Locator, type Page } from '@playwright/test';
import { settleFrames } from './pad';

// Shared browser helpers (HPA-1223): the arena-ready wait, real key
// cadence, canvas sampling and the readable Game status section
// (App.svelte's sr-only roster). Route-specific assertions stay in
// their specs; these only read public status and drive real input.

// The Menu button enabled (or the arena error shown) once the boot pack
// landed; a missing arena is named by the error overlay, never waited
// out silently.
export const expectArenaReady = async (page: Page, timeout = 60_000) => {
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
    timeout,
  });
  await expect(failed).toBeHidden();
  // Title state 2 spends its first tick loading T2, so a press landing
  // there is discarded and shifts every later title key by one: settle
  // two frames after ready so the first title key dismisses T2 instead.
  await settleFrames(page);
};

// Hold each real key across several recovered 10 ms ticks so presses
// landing on one tick do not merge (smoke/mode-select cadence).
export const pressKey = async (page: Page, key: string) => {
  await page.keyboard.press(key, { delay: 50 });
  await page.waitForTimeout(90);
};

// VS single. Wait for the select screen before sending either player's
// inputs, then check the live seats independently of the health meters.
export const pickPracticeFighters = async (
  page: Page,
  picks: readonly (string | (() => Promise<unknown>))[],
) => {
  await expectArenaReady(page);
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
  for (const pick of picks) {
    if (typeof pick === 'string') await pressKey(page, pick);
    else await pick();
  }
  return waitForStatus(
    page,
    (s) =>
      s.screen === 'battle' &&
      s.loading === false &&
      s.seats.length >= 2 &&
      s.seats[0]?.state === 'present',
    30_000,
    'the practice battle never showed live seats',
  );
};

export const bootIntoBattle = async (page: Page) => {
  const menu = page.getByRole('button', { name: 'Menu' });
  const health = page.locator('[aria-label="Match health"]');
  // Both cursors start on RYUKO.
  await pickPracticeFighters(page, ['g', 'g']);
  await expect(health).toContainText('510 510', { timeout: 10_000 });
  return { menu, dialog: page.getByRole('dialog', { name: 'Menu' }), health };
};

export interface SceneRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Mean luminance and gold/cyan pixel counts of canvas rects in
// 960x720 scene pixels, through the composited page screenshot —
// canvas.toDataURL is blank for this WebGL context. Visual thresholds
// stay with the specs that sample. The cyan count also reports its
// horizontal extent: cyanLeft/cyanRight are the counted pixels' min
// and max x in the same scene convention as the rects, both null when
// no pixel counts as cyan. Beside cyan, arrow counts the normal arrow
// fill alone (the cyan test's #7fe3ff clause): the CPU's near-white
// effects pass the gale clause and never this one, so the wind spec's
// absence checks read it.
export const sampleScene = async (
  page: Page,
  rects: Record<string, SceneRect>,
) => {
  const canvas = page.locator('.arena canvas');
  const box = (await canvas.boundingBox())!;
  const shot = await page.screenshot();
  return page.evaluate(
    async ({ data, rects, box, ratio }) => {
      const img = new Image();
      img.src = data;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const out: Record<
        string,
        {
          lum: number;
          gold: number;
          cyan: number;
          arrow: number;
          cyanLeft: number | null;
          cyanRight: number | null;
        }
      > = {};
      for (const [name, rect] of Object.entries(rects)) {
        const x = Math.round((box.x + (rect.x / 960) * box.width) * ratio);
        const y = Math.round((box.y + (rect.y / 720) * box.height) * ratio);
        const w = Math.max(1, Math.round((rect.w / 960) * box.width * ratio));
        const h = Math.max(1, Math.round((rect.h / 720) * box.height * ratio));
        const d = ctx.getImageData(x, y, w, h).data;
        // Device-pixel x back to the rect's scene convention (the inverse
        // of the mapping above).
        const sceneX = (px: number) =>
          ((x + px) / ratio - box.x) * (960 / box.width);
        let lum = 0,
          gold = 0,
          cyan = 0,
          arrow = 0,
          cyanLeft = -1,
          cyanRight = -1;
        for (let i = 0; i < d.length; i += 4) {
          lum += d[i] + d[i + 1] + d[i + 2];
          if (
            d[i] > 200 &&
            d[i + 1] > 150 &&
            d[i + 1] < 240 &&
            d[i + 2] < 160 &&
            d[i] - d[i + 2] > 70
          )
            gold++;
          // The wind arrow's fills (hud.ts): #7fe3ff normal, #e0fbff in a
          // gale. Each channel within 16 of either target — tight enough
          // that the default stage's sky behind the arrow (~(150,210,250),
          // measured) misses on its red/green — so the count stays the
          // arrow's solid glyph pixels.
          if (
            (Math.abs(d[i] - 127) < 16 &&
              Math.abs(d[i + 1] - 227) < 16 &&
              Math.abs(d[i + 2] - 255) < 16) ||
            (Math.abs(d[i] - 224) < 16 &&
              Math.abs(d[i + 1] - 251) < 16 &&
              Math.abs(d[i + 2] - 255) < 16)
          ) {
            cyan++;
            const px = ((i / 4) % w) | 0;
            if (cyanLeft < 0 || px < cyanLeft) cyanLeft = px;
            if (px > cyanRight) cyanRight = px;
          }
          // The normal fill's clause alone (the cyan test's first): a
          // near-white effect is within 16 of the gale's #e0fbff but its
          // red is far from 127, so arrow stays the arrow's own glyphs.
          if (
            Math.abs(d[i] - 127) < 16 &&
            Math.abs(d[i + 1] - 227) < 16 &&
            Math.abs(d[i + 2] - 255) < 16
          )
            arrow++;
        }
        out[name] = {
          lum: lum / (3 * (d.length / 4)),
          gold,
          cyan,
          arrow,
          cyanLeft: cyan > 0 ? sceneX(cyanLeft) : null,
          cyanRight: cyan > 0 ? sceneX(cyanRight) : null,
        };
      }
      return out;
    },
    {
      data: 'data:image/png;base64,' + shot.toString('base64'),
      rects,
      box,
      ratio: await page.evaluate(() => devicePixelRatio),
    },
  );
};

export const sceneLuminance = async (page: Page, rect: SceneRect) =>
  (await sampleScene(page, { r: rect })).r.lum;

// Left board brighter than right when positive: the sign-board probe
// the select screens' pixel checks share.
export const sceneBoardDiff = async (
  page: Page,
  left: SceneRect,
  right: SceneRect,
) => {
  const s = await sampleScene(page, { left, right });
  return s.left.lum - s.right.lum;
};

// One roster row of the readable status: fighter asset key from
// data-fighter (pachelo, not PAC-HELO), side, life and state text.
export interface SeatRow {
  key: string;
  side: string;
  hp: number;
  maxHp: number;
  state: string;
}

// A single DOM read of the public status: screen/choice/loading/seat
// wait, the ordered seat rows, the enemy counter and the 1P action
// and health meters. Absent fields stay undefined (no live battle).
export interface GameStatusSnapshot {
  screen?: string;
  choice?: string;
  loading?: boolean;
  seatWait?: boolean;
  seats: SeatRow[];
  enemiesLeft?: number;
  action?: string;
  roundLive: boolean;
  playerHp: number;
  opponentHp: number;
  playerMax: number;
  opponentMax: number;
  healthText: string;
}

// The one browser-evaluated status parser, shared by the single
// snapshot read and runPunchLoop's timed loop: Playwright serializes
// page functions by source, so the loop revives this same function's
// source in-page per call — no copy to keep in sync, no persistent
// test hook and no production API. It touches only the public DOM.
const readStatusInBrowser = (): GameStatusSnapshot => {
  const section = document.querySelector('[aria-label="Game status"]');
  let screen: string | undefined;
  let choice: string | undefined;
  let loading: boolean | undefined;
  let seatWait: boolean | undefined;
  for (const span of section?.querySelectorAll('span') ?? []) {
    const text = span.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    if (text.startsWith('Screen: ')) screen = text.slice('Screen: '.length);
    else if (text.startsWith('Choice: '))
      choice = text.slice('Choice: '.length);
    else if (text.startsWith('Loading: '))
      loading = text.slice('Loading: '.length) === 'true';
    else if (text.startsWith('Seat wait: '))
      seatWait = text.slice('Seat wait: '.length) === 'true';
  }
  const seats = [...(section?.querySelectorAll('li') ?? [])].map((li) => {
    const m = /:\s*(\w+),\s*(-?\d+)\/(-?\d+),\s*(\w+)/.exec(
      li.textContent?.replace(/\s+/g, ' ') ?? '',
    );
    return {
      key: li.getAttribute('data-fighter') ?? '',
      side: m?.[1] ?? '',
      hp: Number(m?.[2]),
      maxHp: Number(m?.[3]),
      state: m?.[4] ?? '',
    };
  });
  const health = document.querySelector('[aria-label="Match health"]');
  const healthText = health?.textContent ?? '';
  let action: string | undefined;
  for (const span of health?.querySelectorAll('span') ?? []) {
    const text = span.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    if (text.startsWith('Action:'))
      action = text.slice('Action:'.length).trim() || undefined;
  }
  const meter = (label: string) => {
    const el = document.querySelector(`[aria-label="${label}"]`);
    return {
      value: Number(el?.textContent?.trim() ?? NaN),
      max: Number(el?.getAttribute('aria-valuemax') ?? NaN),
    };
  };
  const player = meter('Player health');
  const opponent = meter('Opponent health');
  const enemies = /Enemies left: (\d+)/.exec(healthText);
  return {
    screen,
    choice,
    loading,
    seatWait,
    seats,
    enemiesLeft: enemies ? Number(enemies[1]) : undefined,
    action,
    roundLive: /\bRound: live\b/.test(healthText),
    playerHp: player.value,
    opponentHp: opponent.value,
    playerMax: player.max,
    opponentMax: opponent.max,
    healthText,
  };
};

export const readGameStatus = async (page: Page): Promise<GameStatusSnapshot> =>
  page.evaluate(readStatusInBrowser);

// One-line diagnostics for bounded-wait failures: the last observed
// screen and seats, as positions are the roster's identity.
export const formatGameStatus = (s: GameStatusSnapshot) =>
  `screen=${s.screen ?? '?'} choice=${s.choice ?? '-'} loading=${s.loading} ` +
  `seatWait=${s.seatWait} enemies=${s.enemiesLeft ?? '-'} ` +
  `action=${s.action ?? '-'} seats=[${s.seats
    .map((r, i) => `${i}:${r.key}/${r.side}/${r.state}/${r.hp}/${r.maxHp}`)
    .join(' ')}]`;

// Poll the readable status until the predicate holds, bounded by the
// caller's deadline; a timeout names the last observed screen/seats.
export const waitForStatus = async (
  page: Page,
  until: (s: GameStatusSnapshot) => boolean,
  timeoutMs: number,
  label: string,
): Promise<GameStatusSnapshot> => {
  const deadline = Date.now() + timeoutMs;
  let last = await readGameStatus(page);
  while (!until(last)) {
    if (Date.now() >= deadline)
      throw new Error(`${label} (last: ${formatGameStatus(last)})`);
    await page.waitForTimeout(100);
    last = await readGameStatus(page);
  }
  return last;
};

// Skip a story demo (confirm pulses) until the battle itself is up,
// read from public status under one bounded deadline: pulses go only
// while the demo shows and nothing is loading (never on a selector,
// never into a loading screen, where the scene drops them), and the
// return waits for a loaded battle with live seats — the player seat
// present and a hostile present. Pad-count assertions stay with the
// journeys that test the controls themselves.
export const skipDemoToBattle = async (
  page: Page,
  timeoutMs = 90_000,
): Promise<GameStatusSnapshot> => {
  const deadline = Date.now() + timeoutMs;
  let last = await readGameStatus(page);
  while (Date.now() < deadline) {
    if (
      last.screen === 'battle' &&
      last.loading === false &&
      last.seats.length >= 2 &&
      last.seats[0]?.state === 'present' &&
      last.seats.some((r) => r.side === 'hostile' && r.state === 'present')
    )
      return last;
    if (
      last.screen === 'story demo' &&
      last.loading === false &&
      last.choice === undefined
    )
      await pressKey(page, 'g');
    else await page.waitForTimeout(150);
    last = await readGameStatus(page);
  }
  throw new Error(
    `demo skip never reached a loaded battle (last: ${formatGameStatus(last)})`,
  );
};

// HPA-771's acceptance journey, driven only by the shipped Menu: TRAINING as
// 1P (one roster step back from Ryuko), the default Zoma in 2P, Vs. CPU and
// cheats off. No debug hook and no injected achievement event.
export interface TrainingArena {
  health: Locator;
  player: Locator;
  opponent: Locator;
}

// The Opponent stepper (HPA-1220): the ◀/▶ row on the Match tab, showing
// the current choice's label. Its buttons are named for screen readers.
export const opponentValue = (dialog: Locator) => dialog.locator('.oppvalue');

// The ordinary values in cycle order (menu.ts's OPPONENT_CHOICES labels).
const OPPONENT_LABELS = [
  'Stand',
  'Guard',
  'Crouch guard',
  'Air guard',
  'Attack',
  'Jump in',
  'CPU partner',
  'Vs. CPU',
] as const;

// Step the Opponent row to a label in the shorter direction (Previous when
// that is fewer presses, Next otherwise; from Vs. 2P either button first
// lands on an ordinary end value): the ordinary values cycle Stand →
// Guard → … → Vs. CPU → Stand, and a step that changes the mode (Vs. 2P,
// or into/out of Vs. CPU) restarts the match, so each press waits for the
// displayed value to actually change before the next — a press racing the
// restart would step past the pick.
export const setOpponent = async (
  dialog: Locator,
  target: string,
): Promise<void> => {
  const value = opponentValue(dialog);
  const shown = async () => (await value.textContent())?.trim();
  const at = OPPONENT_LABELS.indexOf(
    target as (typeof OPPONENT_LABELS)[number],
  );
  const first = await shown();
  if (first === target) return;
  const from = OPPONENT_LABELS.indexOf(
    first as (typeof OPPONENT_LABELS)[number],
  );
  const count = OPPONENT_LABELS.length;
  // Distances along the cycle; from Vs. 2P (not ordinary), Next reaches
  // index 0 in one press and Previous the last index in one.
  const nextSteps = from < 0 ? at + 1 : (at - from + count) % count;
  const prevSteps = from < 0 ? count - at : (from - at + count) % count;
  const usePrevious = at >= 0 && prevSteps < nextSteps;
  const total = at < 0 ? 9 : usePrevious ? prevSteps : nextSteps;
  const button = usePrevious ? 'Previous opponent' : 'Next opponent';
  for (let steps = 0; steps < total; steps++) {
    const before = await shown();
    if (before === target) return;
    await dialog.getByRole('button', { name: button }).click();
    await expect.poll(shown, { timeout: 30_000 }).not.toBe(before);
  }
  if ((await shown()) !== target)
    throw new Error(
      `Opponent stepper never showed ${target} (last: ${await shown()})`,
    );
};

export const startTrainingVsCpu = async (
  page: Page,
): Promise<TrainingArena> => {
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu' });
  await expectArenaReady(page);
  await menu.click();
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  await expect(dialog).toBeVisible();
  // The boot screen is still the title, where the fighter cards are
  // disabled. Picking Vs. CPU leaves it for the match, and the cards then
  // enable; the fighter pick keeps that requested mode.
  await setOpponent(dialog, 'Vs. CPU');
  await expect(opponentValue(dialog)).toHaveText('Vs. CPU');
  const previous = dialog.getByRole('button', { name: 'Previous 1P fighter' });
  await expect(previous).toBeEnabled({ timeout: 90_000 });
  await previous.click();
  const seats = dialog.locator('.card .pickname');
  await expect(seats.nth(0)).toHaveText('TRAINING');
  await expect(seats.nth(1)).toHaveText('Zoma');
  await expect(opponentValue(dialog)).toHaveText('Vs. CPU');
  await dialog.getByRole('button', { name: 'Cheats', exact: true }).click();
  await expect(dialog.getByLabel('Cheat mode')).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Match', exact: true }).click();
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();

  const health = page.locator('[aria-label="Match health"]');
  const player = page.getByLabel('Player health');
  const opponent = page.getByLabel('Opponent health');
  await expect(player).toHaveText('500', { timeout: 30_000 });
  await expect(opponent).toHaveText('490');
  // Practice reports an unlimited clock; the Vs. CPU reset's own round has
  // a counted one, and only then is its intro the one being stepped.
  await expect(health).not.toContainText('Time: Unlimited');
  await expect(health).toContainText(/Time: \d+/);
  return { health, player, opponent };
};

// The in-page idle punch loop, shared by the Vs. CPU journey and the
// CHAOS reinforcement drive: the page dispatches real keydown/keyup
// events at a fixed 25 ms cadence whenever the 1P reports idle, so the
// presses do not spend Playwright round trips while a CPU pressures
// the player. No debug hook and no adaptive opponent logic: the
// caller supplies only the stop descriptor read from public status.
export interface PunchSeatWaitStop {
  pendingIndex: number;
  pendingKey: string;
  watchedIndex: number;
  watchedKey: string;
}

export interface PunchLoopOptions {
  deadlineMs: number;
  punchKey?: string;
  punchCode?: string;
  walkKey?: string;
  walkCode?: string;
  // Vs. CPU only: arm the first press on a live round (full meters,
  // counted clock, fight phase, empty result announcement) and stop
  // on either meter emptying; a missing announcement region rejects.
  requireLiveRound?: boolean;
  // CHAOS only: arm the first press on roundLive alone (no Vs. CPU
  // clock/meter gates), so a seat-wait stop reached on CPU attrition
  // before any live-round player attack cannot pass as a drive.
  gateOnRoundLive?: boolean;
  recordFirstPress?: boolean;
  // Pause dispatch while any seat wait holds; resume as it clears.
  pauseOnSeatWait?: boolean;
  stopOnSeatWait?: PunchSeatWaitStop;
  // Stop as soon as any hostile seat reads down/out: a real defeat
  // has entered the roster (the counter must then show the drop).
  stopOnDefeat?: boolean;
}

export interface PunchLoopResult {
  player: number;
  opponent: number;
  firstPressRoundActive?: boolean;
  timedOut: boolean;
  presses: number;
  actionsSeen: string[];
  snapshot: GameStatusSnapshot;
}

export const runPunchLoop = async (
  page: Page,
  options: PunchLoopOptions,
): Promise<PunchLoopResult> => {
  const readerSource = readStatusInBrowser.toString();
  return page.evaluate(
    (opts) => {
      const punchKey = opts.punchKey ?? 'g';
      const punchCode = opts.punchCode ?? 'KeyG';
      // The shared status parser (readStatusInBrowser), revived from
      // its source for this call only — see its declaration.
      const read = new Function(
        `return (${opts.readerSource})`,
      )() as () => GameStatusSnapshot;
      return new Promise<PunchLoopResult>((resolve, reject) => {
        const start = Date.now();
        const health = () => read().healthText;
        const roundActive = () => /\bRound: live\b/.test(health());
        // The winner announcement must exist and be empty for a live
        // Vs. CPU round. A missing region rejects instead of waiting
        // out the deadline, so the journey names the regression.
        const winnerRegion = () =>
          document.querySelector(
            '[aria-label="SCWU training match"] .sr-only[aria-live="polite"]',
          );
        const roundLive = (region: Element, snap: GameStatusSnapshot) =>
          snap.roundLive &&
          snap.playerHp === snap.playerMax &&
          snap.opponentHp === snap.opponentMax &&
          /Time: \d+/.test(snap.healthText) &&
          (region.textContent ?? '').trim() === '';
        // Record the live phase at the first punch keydown the loop
        // dispatches; the caller asserts it was already live.
        let firstPressRoundActive: boolean | undefined;
        const onKeyDown = (event: KeyboardEvent) => {
          if (event.code !== punchCode || firstPressRoundActive !== undefined)
            return;
          firstPressRoundActive = roundActive();
          window.removeEventListener('keydown', onKeyDown, true);
        };
        const stopListening = () =>
          window.removeEventListener('keydown', onKeyDown, true);
        if (opts.recordFirstPress)
          window.addEventListener('keydown', onKeyDown, true);
        const pressPunch = () => {
          window.dispatchEvent(
            new KeyboardEvent('keydown', { key: punchKey, code: punchCode }),
          );
          window.dispatchEvent(
            new KeyboardEvent('keyup', { key: punchKey, code: punchCode }),
          );
        };
        let walkDown = false;
        const setWalk = (down: boolean) => {
          if (!opts.walkCode || down === walkDown) return;
          walkDown = down;
          window.dispatchEvent(
            new KeyboardEvent(down ? 'keydown' : 'keyup', {
              key: opts.walkKey ?? 'd',
              code: opts.walkCode,
            }),
          );
        };
        let pressed = false;
        let presses = 0;
        const actionsSeen = new Set<string>();
        const finish = (snap: GameStatusSnapshot, timedOut: boolean) => {
          stopListening();
          setWalk(false);
          resolve({
            player: snap.playerHp,
            opponent: snap.opponentHp,
            firstPressRoundActive,
            timedOut,
            presses,
            actionsSeen: [...actionsSeen],
            snapshot: snap,
          });
        };
        const seatWaitMet = (snap: GameStatusSnapshot) => {
          const stop = opts.stopOnSeatWait;
          if (!stop || snap.seatWait !== true) return false;
          const pending = snap.seats[stop.pendingIndex];
          const watched = snap.seats[stop.watchedIndex];
          return (
            pending?.key === stop.pendingKey &&
            pending.state === 'pending' &&
            watched?.key === stop.watchedKey &&
            (watched.state === 'down' ||
              watched.state === 'out' ||
              watched.hp < Math.trunc((watched.maxHp * 30) / 100))
          );
        };
        const tick = () => {
          const snap = read();
          if (snap.action) actionsSeen.add(snap.action);
          let region: Element | null = null;
          if (opts.requireLiveRound) {
            region = winnerRegion();
            if (!region) {
              stopListening();
              setWalk(false);
              reject(
                new Error('the round-result announcement region is missing'),
              );
              return;
            }
          }
          if (
            seatWaitMet(snap) ||
            (opts.stopOnDefeat &&
              snap.seats.some(
                (r) =>
                  r.side === 'hostile' &&
                  (r.state === 'down' || r.state === 'out'),
              ))
          ) {
            finish(snap, false);
            return;
          }
          if (
            opts.requireLiveRound &&
            (snap.opponentHp === 0 || snap.playerHp === 0)
          ) {
            finish(snap, false);
            return;
          }
          if (Date.now() - start > opts.deadlineMs) {
            finish(snap, true);
            return;
          }
          if (opts.pauseOnSeatWait && snap.seatWait) {
            setWalk(false);
          } else if (snap.action === 'idle') {
            const gate =
              pressed ||
              (!opts.requireLiveRound &&
                (!opts.gateOnRoundLive || snap.roundLive)) ||
              (opts.requireLiveRound &&
                region !== null &&
                roundLive(region, snap));
            if (gate) {
              setWalk(true);
              pressPunch();
              presses++;
              pressed = true;
            } else setWalk(false);
          } else setWalk(false);
          setTimeout(tick, 25);
        };
        tick();
      });
    },
    { ...options, readerSource },
  );
};

// One P-HP from idle costs Zoma 100 (60 under his low-life cut).
export const winRoundWithPunch = async (page: Page) => {
  const result = await runPunchLoop(page, {
    deadlineMs: 120_000,
    punchKey: 'g',
    punchCode: 'KeyG',
    requireLiveRound: true,
    recordFirstPress: true,
  });
  if (result.firstPressRoundActive !== true)
    throw new Error(
      `TRAINING’s first P-HP press landed before the round was live (${String(
        result.firstPressRoundActive,
      )})`,
    );
  if (result.opponent !== 0)
    throw new Error(
      `TRAINING’s P-HP did not empty Zoma (player ${result.player}, opponent ${result.opponent})`,
    );
};

export interface FactBody {
  events: { type: string; perfect?: boolean; mode?: string }[];
}

export const factBody = (request: { postDataJSON: () => unknown }): FactBody =>
  request.postDataJSON() as FactBody;

// A fact batch the server may earn from: a perfect round or a whole match.
// The UI tests still own only rendering, but the fixture they return must be
// attached to a request that is actually eligible.
export const qualifyingFact = (body: FactBody) =>
  body.events.some(
    ({ type, perfect }) =>
      type === 'match-won' || (type === 'round-won' && perfect === true),
  );

// Record every toast display occurrence from before the first fact request.
// The card stays mounted as the queue advances, so a run of identical labels
// has no DOM change to observe: the recorder keeps the first/last display
// timestamps too, and the test asserts the queue drains after exactly the
// two 4-second intervals rather than trusting the collapsed label list.
export const recordToasts = async (page: Page) => {
  await page.addInitScript(() => {
    const state = { labels: [] as string[], first: 0, empty: 0 };
    (
      window as unknown as { __achievementToasts?: typeof state }
    ).__achievementToasts = state;
    let shown = false;
    const read = () => {
      const toast = document.querySelector('.achievement-toast');
      const label = toast?.querySelector('strong')?.textContent?.trim();
      if (toast && label) {
        if (!shown) {
          state.labels.push(label);
          shown = true;
          if (!state.first) state.first = Date.now();
        } else if (state.labels.at(-1) !== label) {
          state.labels.push(label);
        }
      } else if (shown) {
        shown = false;
        if (state.first && !state.empty) state.empty = Date.now();
      }
    };
    const observe = () => {
      new MutationObserver(read).observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      read();
    };
    if (document.documentElement) observe();
    else addEventListener('DOMContentLoaded', observe);
  });
  return {
    labels: () =>
      page.evaluate(
        () =>
          (window as unknown as { __achievementToasts?: { labels: string[] } })
            .__achievementToasts?.labels ?? [],
      ),
    span: () =>
      page.evaluate(() => {
        const state = (
          window as unknown as {
            __achievementToasts?: { first: number; empty: number };
          }
        ).__achievementToasts;
        return state && state.first && state.empty
          ? state.empty - state.first
          : 0;
      }),
  };
};

// The scene reports match-won only when the whole required run is won; the
// request body carries it, so a listener can end the round loop without
// assuming how many rounds the CPU's damage left.
export const watchMatchWon = (page: Page) => {
  let body: FactBody | null = null;
  page.on('request', (request) => {
    if (!request.url().endsWith('/api/achievements')) return;
    try {
      const next = factBody(request);
      if (next.events.some(({ type }) => type === 'match-won')) body = next;
    } catch {
      // Not a JSON fact batch; no match result.
    }
  });
  return () => body;
};

// One round is already KO'd; play the required remaining rounds until the
// match-won batch arrives. A wait for the next round's full life also ends
// when that batch does, so a match that finished early does not wait on a
// reseat that will never happen.
export const playRemainingRounds = async (
  page: Page,
  arena: TrainingArena,
  done: () => boolean,
) => {
  while (!done()) {
    await expect
      .poll(
        async () =>
          done() || Number(await arena.opponent.textContent()) === 490,
        { timeout: 60_000 },
      )
      .toBe(true);
    if (done()) break;
    await winRoundWithPunch(page);
  }
  await expect.poll(done, { timeout: 60_000 }).toBe(true);
};
