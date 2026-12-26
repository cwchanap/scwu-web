import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { setOpponent } from '../training';

// TOPPA (HPA-1265, HPA-1267) in the production bundle: picked on the select
// screen's seat 43 for practice, her own pack loads (440 life, no console
// errors), her standing punch lands on Ryuko and her BORE opens a hole on the
// stage. Her moves' rules are the Vitest suite's (toppa.test.ts,
// toppa-skills.test.ts, toppa-combos.test.ts, toppa-supers.test.ts,
// exporter.test.ts); here only the browser path: the seat and a colour scheme
// of hers on the select screen (HPA-1269), her voice and sounds heard from the
// browser, her guide page, and the Menu's Vs. CPU with her as the opponent.

// The e2e bundle's scene hook reads her marks and holds the cutaway for a screenshot.
type E2EScene = {
  scene: { pause(): void; resume(): void };
  match: {
    fighters: {
      marks: { x: number }[];
      branch: number | string | null;
      age: number;
    }[];
    effects: { clip: number | string; mark?: unknown }[];
  };
};
const scene = (page: Page) =>
  page.evaluate(() => {
    const { match } = (
      globalThis as typeof globalThis & { __scwuScene?: E2EScene }
    ).__scwuScene!;
    return {
      marks: match.fighters[0].marks.map((mark) => mark.x),
      holes: match.effects.filter((effect) => effect.mark).length,
    };
  });

// Her sounds (HPA-1269) heard from the browser with no hook in the game, as
// shuwa.spec.ts hears his: Phaser starts each sound as a Web Audio buffer
// source, so an init script records the length of every buffer started, and a
// clip is heard when one of its length (which decoding keeps) was. seconds()
// reads that length from the committed WAV; which clip plays where is the
// Vitest suite's (toppa.test.ts). The lengths picked below are no other
// sound's of Ryuko's or CHUNG's within 2 ms.
const seconds = (clip: string) => {
  const wav = readFileSync(
    new URL(`../../art/toppa/game/sound/${clip}.wav`, import.meta.url),
  );
  for (let at = 12; at + 8 <= wav.length; at += 8 + wav.readUInt32LE(at + 4))
    if (wav.toString('ascii', at, at + 4) === 'data')
      return wav.readUInt32LE(at + 4) / wav.readUInt32LE(28);
  throw new Error(`${clip}.wav has no data chunk`);
};
const heard = (page: Page, clip: string) =>
  page.evaluate(
    (length) =>
      (window as unknown as { played: number[] }).played.filter(
        (played) => Math.abs(played - length) < 0.002,
      ).length,
    seconds(clip),
  );

// Counts the pixels of the composited page that are one of `colours`. Reading
// the WebGL canvas directly races Phaser's frame and can read a blank buffer
// even while the scene is visibly drawn, so decode a browser screenshot back
// inside the page instead.
const pixelsOf = async (page: Page, colours: number[]) => {
  const shot = await page.screenshot();
  return page.evaluate(
    async ({ shot, colours }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${shot}`;
      await image.decode();
      const copy = document.createElement('canvas');
      [copy.width, copy.height] = [image.width, image.height];
      const context = copy.getContext('2d', {
        willReadFrequently: true,
      })!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, copy.width, copy.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4)
        if (
          colours.includes((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])
        )
          count++;
      return count;
    },
    { shot: shot.toString('base64'), colours },
  );
};

// Her jacket's mid and dark colours in two of her eight schemes (the rows of
// CHUNG's 304098 and 182060 in `art/toppa/game/ui/palettes.json`): Desert (the
// fifth) and Safety orange (the second). No stage or fighter in these journeys
// has them, so a count above zero is her scheme and zero is another's. The
// select screen's buttons are the palettes (K picks the second, J the fifth),
// and G, which every journey here seats Ryuko with, turns a 1P who took G on
// to the next: her fourth scheme, Night shift, becomes the fifth, Desert.
const DESERT = [0xa08048, 0x685028];
const ORANGE = [0xc85810, 0x803800];

// Boots into practice as TOPPA against Ryuko and returns what the journeys
// read, with the console's errors collected. `pick` is the select screen's
// button that picks her, which sets her colour scheme (above).
async function bootToppa(page: Page, pick = 'g') {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.addInitScript(() => {
    const played: number[] = [];
    (window as unknown as { played: number[] }).played = played;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (
      ...args: Parameters<typeof start>
    ) {
      if (this.buffer) played.push(this.buffer.duration);
      return start.apply(this, args);
    };
  });
  await page.goto('/');

  // As shuwa.spec.ts boots: G, S, G skip T2 and pick VS single. The 1P
  // cursor leaves Ryuko's cell up, wrapping to the bottom row, and three
  // right reach seat 43; `pick` picks her (G unless asked otherwise), G seats
  // Ryuko in 2P. Her 440 life
  // (Ryuko's 510 is the other seat) is the sign her own data loaded.
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  const health = page.locator('[aria-label="Match health"]');
  await expect(async () => {
    await page.reload();
    await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
      timeout: 30_000,
    });
    for (const key of ['g', 's', 'g', 'w', 'd', 'd', 'd', 'hover', pick, 'g']) {
      if (key === 'hover')
        // A screenshot artifact only, not a check: the cursor on her cell.
        // select.test.ts covers her portrait and name.
        await page.screenshot({
          path: test.info().outputPath('toppa-select.png'),
        });
      else await page.keyboard.press(key, { delay: 50 });
      await page.waitForTimeout(90);
    }
    await expect(health).toContainText('440 510', { timeout: 10_000 });
  }).toPass({ timeout: 60_000 });
  const player = page.getByRole('meter', { name: 'Player health' });
  const opponent = page.getByRole('meter', { name: 'Opponent health' });
  await expect(player).toHaveText('440');
  await expect(opponent).toHaveText('510');
  await expect(failed).toBeHidden();
  await menu.click();
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  await expect(dialog.locator('.card .pickname').nth(0)).toHaveText('TOPPA');
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();
  await expect(health).toContainText('Action: idle', { timeout: 20_000 });
  return { errors, health, opponent };
}

test('TOPPA is seated, loads and lands a punch in practice', async ({
  page,
}) => {
  const { errors, health, opponent } = await bootToppa(page);

  // G took the fourth scheme, which Ryuko's G turned on to the fifth, Desert.
  await expect(health).toContainText('Action: idle', { timeout: 20_000 });
  expect(await pixelsOf(page, DESERT), 'Desert').toBeGreaterThan(0);
  expect(await pixelsOf(page, ORANGE), 'not Safety orange').toBe(0);

  // A basic hit: she walks in (her tap is short) and punches until Ryuko's
  // life drops. A press the game drops is pressed again rather than failing.
  await expect(async () => {
    await page.keyboard.down('d');
    await page.waitForTimeout(400);
    await page.keyboard.up('d');
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('g');
      await page.waitForTimeout(150);
    }
    await expect
      .poll(async () => Number(await opponent.textContent()), {
        timeout: 1_000,
      })
      .toBeLessThan(510);
  }).toPass({ timeout: 20_000 });
  await page.screenshot({ path: test.info().outputPath('toppa-hit.png') });
  expect(errors).toEqual([]);
});

// Types keys the way a player's hands do, but counted in the match's ticks
// (`[keys, ticks]`, held in turn), not in milliseconds: how many ticks the
// browser runs in a second depends on the machine, and a motion has to be
// typed inside its command's window of ticks. The events go to the window, as
// the keyboard's do, and are fired from inside the match's own step, right
// after the tick that ends each span, so a span lasts exactly its ticks: a
// timer outside the step only gets a turn between frames, and a loaded runner
// plays a dozen ticks a frame, which would stretch a 2-tick release to 12 and
// the whole motion past its 24-tick window.
const type = (page: Page, steps: [string[], number][]) =>
  page.evaluate(
    (steps) =>
      new Promise<void>((resolve) => {
        const { match } = (
          globalThis as typeof globalThis & {
            __scwuScene?: { match: { step: (...args: unknown[]) => unknown } };
          }
        ).__scwuScene!;
        const step = match.step;
        const held = new Set<string>();
        const fire = (type: string, code: string) =>
          window.dispatchEvent(
            new KeyboardEvent(type, { code, bubbles: true }),
          );
        const hold = (keys: string[]) => {
          for (const code of [...held])
            if (!keys.includes(code)) {
              fire('keyup', code);
              held.delete(code);
            }
          for (const code of keys)
            if (!held.has(code)) {
              fire('keydown', code);
              held.add(code);
            }
        };
        let at = 0;
        let left = steps[0][1];
        hold(steps[0][0]);
        match.step = function (this: unknown, ...args: unknown[]) {
          const result = step.apply(this, args);
          // The tick that ran read the keys of span `at`.
          if (--left <= 0) {
            if (++at < steps.length) {
              hold(steps[at][0]);
              left = steps[at][1];
            } else {
              hold([]);
              delete (match as { step?: unknown }).step;
              resolve();
            }
          }
          return result;
        };
      }),
    steps,
  );

// A skill of hers in the browser build (HPA-1267): BORE, down, down, G, digs a
// hole where she stands, which the stage then draws as the effect objects of
// the mark. A press the game drops is typed again rather than failing, and the
// waits are long because a loaded runner plays few frames a second: a hole
// that comes late may be followed by a second, from the press typed again
// meanwhile. (The motion itself is typed tick by tick, above: with frames a
// tenth of a second long, as CI's were, it is only recognised that way.)
test('TOPPA bores a hole, which the stage draws', async ({ page }) => {
  const { errors } = await bootToppa(page);
  expect(await scene(page)).toEqual({ marks: [], holes: 0 });
  await expect(async () => {
    // Down, let go, down, then G, in 20 ticks.
    await type(page, [
      [['KeyS'], 4],
      [[], 2],
      [['KeyS'], 4],
      [['KeyS', 'KeyG'], 8],
    ]);
    await expect
      .poll(async () => (await scene(page)).marks.length, {
        timeout: 4_000,
      })
      .toBeGreaterThan(0);
  }).toPass({ timeout: 45_000 });
  // The hole is on her side of the stage, drawn as the mark's effect objects
  // (the two layers of its rim, so a fighter standing on it shows inside).
  const { marks, holes } = await scene(page);
  expect(marks.length).toBeGreaterThan(0);
  expect(marks.length).toBeLessThanOrEqual(2);
  expect(holes).toBe(marks.length * 2);
  await page.screenshot({ path: test.info().outputPath('toppa-bore.png') });
  expect(errors).toEqual([]);
});

// Steps a seat until its card names the fighter. Each step resets the match
// and the buttons stay disabled while it loads, so the click itself waits; the
// bound is the roster (47 with the authored), which the step wraps.
const stepTo = async (seat: Locator, step: Locator, name: string) => {
  for (let i = 0; i < 50 && (await seat.textContent()) !== name; i++)
    await step.click();
  await expect(seat).toHaveText(name);
};

test('TOPPA wears the scheme picked for her and is heard', async ({ page }) => {
  const { errors, health } = await bootToppa(page, 'k');
  await expect(health).toContainText('Action: idle', { timeout: 20_000 });

  // K picked the second scheme, Safety orange, not the first test's Desert:
  // its jacket shows on the canvas and the Desert's does not.
  expect(await pixelsOf(page, ORANGE), 'Safety orange').toBeGreaterThan(0);
  expect(await pixelsOf(page, DESERT), 'not Desert').toBe(0);

  // Her voice and sounds, counted from before each press so an earlier one
  // cannot pass: G is WRENCH TAP, which shouts "Hah!" (`voice-light`).
  const shouted = await heard(page, 'voice-light');
  await expect(async () => {
    await page.keyboard.press('g');
    await expect
      .poll(() => heard(page, 'voice-light'), { timeout: 1_000 })
      .toBeGreaterThan(shouted);
  }).toPass({ timeout: 15_000 });

  // And BORE, down, down, G, which plays her boring crunch (`bore`), typed
  // tick by tick, as the test below does.
  await expect(health).toContainText('Action: idle', { timeout: 20_000 });
  const bored = await heard(page, 'bore');
  await expect(async () => {
    await type(page, [
      [['KeyS'], 4],
      [[], 2],
      [['KeyS'], 4],
      [['KeyS', 'KeyG'], 8],
    ]);
    await expect
      .poll(() => heard(page, 'bore'), { timeout: 4_000 })
      .toBeGreaterThan(bored);
  }).toPass({ timeout: 45_000 });
  await page.screenshot({ path: test.info().outputPath('toppa-orange.png') });
  expect(errors).toEqual([]);
});

test('guide opens her page with her specials and supers', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/instructions.html');
  const link = page.getByRole('link', { name: 'TOPPA', exact: true });
  await expect(link).toBeVisible();
  await link.click();
  await expect(link).toHaveAttribute('aria-current', 'page');
  await expect(
    page.getByRole('heading', { name: 'TOPPA', exact: true }),
  ).toBeVisible();
  const row = (name: string) =>
    page.getByRole('row').filter({
      has: page.getByRole('cell', { name, exact: true }),
    });
  for (const [name, input] of [
    ['BORE', '↓↓G'],
    ['DRILL · PACK · BLAST', '↓→G→G→G'],
    ['GIGA DRILL', '↓→↓→G'],
    ['SPIRAL ON', 'E or ↓→↓→H'],
    ['HEAVEN PIERCER', '↓←↓←G'],
  ])
    await expect(row(name).locator('.input'), name).toHaveText(input);
  await expect(row('HEAVEN PIERCER').locator('.cost')).toHaveText('3 stocks');
  await expect(row('HEAVEN PIERCER').locator('.pips .on')).toHaveCount(3);
  await expect(page.getByText('still to come')).toBeHidden();
  await page.screenshot({ path: test.info().outputPath('toppa-guide.png') });
  await row('HEAVEN PIERCER').scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('toppa-supers.png') });
  expect(errors).toEqual([]);
});

// Vs. CPU through the Menu's own controls with TOPPA the CPU opponent in 2P
// and Ryuko in 1P. Only what any CPU fighter shows: her life, the round
// clock running and no errors. What she does is the CPU table's (Vitest).
test('TOPPA is the Vs. CPU opponent', async ({ page }) => {
  // Two matches and network-loaded art leave little of the suite's 90 s
  // under CI's parallel workers.
  test.setTimeout(150_000);
  const { errors, health } = await bootToppa(page);
  const player = page.getByRole('meter', { name: 'Player health' });
  const opponent = page.getByRole('meter', { name: 'Opponent health' });
  const failed = page.getByText('Couldn’t enter the arena.');
  await page.getByRole('button', { name: 'Menu' }).click();
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  const seats = dialog.locator('.card .pickname');

  // Life reads per seat, so 510 then 440 shows the pair went the right way.
  await setOpponent(dialog, 'Vs. CPU');
  await stepTo(
    seats.nth(0),
    dialog.getByRole('button', { name: 'Next 1P fighter' }),
    'Ryuko',
  );
  await stepTo(
    seats.nth(1),
    dialog.getByRole('button', { name: 'Previous 2P fighter' }),
    'TOPPA',
  );
  await page.screenshot({ path: test.info().outputPath('toppa-menu.png') });
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();
  await expect(opponent).toHaveText('440', { timeout: 30_000 });
  await expect(player).toHaveText('510');
  await expect(failed).toBeHidden();

  // The match plays on: the round clock, which starts after the intro,
  // counts down with no input from either side.
  const clock = async () =>
    Number(/Time: (\d+)/.exec((await health.textContent()) ?? '')?.[1]);
  const start = await clock();
  await expect.poll(clock, { timeout: 30_000 }).toBeLessThan(start);
  await page.screenshot({ path: test.info().outputPath('toppa-vs-cpu.png') });
  await expect(failed).toBeHidden();
  expect(errors).toEqual([]);
});

test('HEAVEN PIERCER catches, cuts to space and returns to the stage', async ({
  page,
}) => {
  const { errors, opponent } = await bootToppa(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  const menu = page.getByRole('dialog', { name: 'Menu' });
  await menu.getByLabel('Max stock').check();
  await menu.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(page.locator('[aria-label="Match health"]')).toContainText(
    'Round: live',
  );
  await type(page, [
    [[], 25],
    [['KeyD'], 160],
    [[], 12],
  ]);
  const calls = ['cast', 'catch', 'path', 'dig', 'shout', 'salute'];
  const callCounts = () =>
    Promise.all(calls.map((name) => heard(page, 'voice-piercer-' + name)));
  const initial = await callCounts();
  const before = await heard(page, 'drill-giant');
  await type(page, [
    [['KeyS'], 3],
    [['KeyA'], 3],
    [['KeyS'], 3],
    [['KeyA'], 2],
    [['KeyA', 'KeyG'], 2],
  ]);
  // Space lasts only from tick 167 to 229. Watch each frame in the browser
  // and pause Phaser there so a slow CI screenshot still sees the helix.
  const paused = await page.waitForFunction(
    () => {
      const { match, scene } = (
        globalThis as typeof globalThis & { __scwuScene: E2EScene }
      ).__scwuScene;
      const toppa = match.fighters[0];
      if (toppa.branch !== 16202 || toppa.age < 167 || toppa.age >= 230) return;
      scene.pause();
      return scene;
    },
    undefined,
    { timeout: 10000 },
  );
  const helix = [0x60ffc9, 0x19c48f];
  try {
    await expect.poll(() => pixelsOf(page, helix)).toBeGreaterThan(10);
    await page.screenshot({ path: test.info().outputPath('piercer.png') });
  } finally {
    await paused.evaluate((scene) => {
      scene!.resume();
    });
  }
  await expect(opponent).toHaveText('330', { timeout: 10000 });
  await expect.poll(() => pixelsOf(page, helix)).toBe(0);
  await expect
    .poll(() => heard(page, 'drill-giant'), { timeout: 10000 })
    .toBeGreaterThan(before);
  await expect.poll(callCounts).toEqual(initial.map((n) => n + 1));
  expect(errors).toEqual([]);
});
