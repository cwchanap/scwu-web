import { expect, test, type Page } from '@playwright/test';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
const MODE_LEFT: Rect = { x: 160, y: 320, w: 180, h: 140 };
const MODE_RIGHT: Rect = { x: 620, y: 320, w: 180, h: 140 };
const HEADER: Rect = { x: 440, y: 65, w: 80, h: 65 };
const B4_CHAOS: Rect = { x: 505, y: 310, w: 130, h: 80 };
const B4_ANOTHER: Rect = { x: 325, y: 310, w: 130, h: 80 };
const VIEW = { timeout: 15_000 };
// Hold each real key across several recovered 10 ms ticks.
const press = async (page: Page, key: string) => {
  await page.keyboard.press(key, { delay: 50 });
  await page.waitForTimeout(90);
};

// Mean luminance of a canvas rect through the composited page screenshot,
// the same probe shape as mode-select.spec.ts.
const sample = async (page: Page, rects: Record<string, Rect>) => {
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
      const out: Record<string, { lum: number; gold: number }> = {};
      for (const [name, rect] of Object.entries(rects)) {
        const x = Math.round((box.x + (rect.x / 960) * box.width) * ratio);
        const y = Math.round((box.y + (rect.y / 720) * box.height) * ratio);
        const w = Math.max(1, Math.round((rect.w / 960) * box.width * ratio));
        const h = Math.max(1, Math.round((rect.h / 720) * box.height * ratio));
        const d = ctx.getImageData(x, y, w, h).data;
        let lum = 0,
          gold = 0;
        for (let i = 0; i < d.length; i += 4) {
          lum += d[i] + d[i + 1] + d[i + 2];
          if (d[i] > 240 && d[i + 1] > 180 && d[i + 1] < 230 && d[i + 2] < 120)
            gold++;
        }
        out[name] = { lum: lum / (3 * (d.length / 4)), gold };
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
const lum = async (page: Page, rect: Rect) =>
  (await sample(page, { r: rect })).r.lum;
const boards = async (page: Page, left: Rect, right: Rect) => {
  const s = await sample(page, { left, right });
  return s.left.lum - s.right.lum;
};
const enterChaos = async (page: Page, beforeConfirm?: () => void) => {
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
    timeout: 60_000,
  });
  await expect(failed).toBeHidden();
  let attempts = 0;
  await expect(async () => {
    if (attempts++) {
      await page.reload();
      await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
        timeout: 30_000,
      });
      await expect(failed).toBeHidden();
    }
    for (const key of ['g', 'g', 'g']) await press(page, key);
    await expect.poll(() => lum(page, MODE_LEFT), VIEW).toBeGreaterThan(170);
    await expect
      .poll(() => boards(page, MODE_LEFT, MODE_RIGHT), VIEW)
      .toBeGreaterThan(40);
  }).toPass({ timeout: 90_000 });
  await press(page, 'd');
  await expect
    .poll(() => boards(page, MODE_RIGHT, MODE_LEFT), VIEW)
    .toBeGreaterThan(30);
  await press(page, 'Enter');
  await expect.poll(() => lum(page, HEADER), VIEW).toBeGreaterThan(160);
  await press(page, 'd');
  await expect
    .poll(() => boards(page, B4_ANOTHER, B4_CHAOS), VIEW)
    .toBeGreaterThan(30);
  await press(page, 'd');
  await expect
    .poll(() => boards(page, B4_CHAOS, B4_ANOTHER), VIEW)
    .toBeGreaterThan(30);
  beforeConfirm?.();
  await press(page, 'Enter');
};

const skipToBattle = async (page: Page) => {
  const pad = page.locator('.touch-controls button');
  const deadline = Date.now() + 90_000;
  while ((await pad.count()) <= 8 && Date.now() < deadline) {
    await press(page, 'g');
    try {
      // Bounded condition wait: it returns as soon as the arena's own pad
      // appears, and a timeout only means this skip press was dropped while
      // the demo or packs were still loading.
      await expect.poll(() => pad.count(), { timeout: 500 }).toBeGreaterThan(8);
    } catch {
      // Send the next real key press.
    }
  }
  await expect.poll(() => pad.count(), { timeout: 30_000 }).toBeGreaterThan(8);
};

type ChaosScene = {
  match: {
    roundTicks: number;
    fightTick: number;
    fighters: { who: string; hp: number; present: boolean }[];
  };
};

const readBattle = (page: Page) =>
  page.evaluate(() => {
    const scene = (globalThis as { __scwuScene?: ChaosScene }).__scwuScene;
    const match = scene?.match;
    if (!match || match.fighters.length < 44) return null;
    const [, first, next] = match.fighters;
    return {
      ticks: match.roundTicks,
      fightTick: match.fightTick,
      first: first.who,
      next: next.who,
      nextPresent: next.present,
    };
  });

test('CHAOS pauses while a due reinforcement pack is held, then resumes', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem(
      'scwu.cheats',
      JSON.stringify({ enabled: true, playerHpMultiplier: 100 }),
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
  ]);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/packs/*.bin', async (route) => {
    const url = route.request().url();
    if (!confirm || !/\/(stage|fighter)-/.test(url)) return route.continue();
    if (!openingFinished) {
      pending.add(url);
      sawStage ||= url.endsWith('/stage-brboss.bin');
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
    await page.goto('/');
    await enterChaos(page, () => {
      confirm = true;
    });
    await skipToBattle(page);
    const health = page.locator('[aria-label="Match health"]');
    await expect(health).toContainText('Enemies left: 42');
    await expect.poll(() => held).not.toBe('');
    await expect
      .poll(
        async () => {
          const battle = await readBattle(page);
          return !!battle && battle.ticks > battle.fightTick;
        },
        { timeout: 15_000 },
      )
      .toBe(true);
    const opening = (await readBattle(page))!;
    expect(opening.next).toBe(held);
    expect(opening.nextPresent).toBe(false);

    // Drive the KO deterministically. The loader, clock and entry all run in
    // the real scene, with the reinforcement's network request still held.
    await page.evaluate(() => {
      const scene = (globalThis as { __scwuScene?: ChaosScene }).__scwuScene!;
      scene.match.fighters[1].hp = 0;
    });
    await page.waitForTimeout(200);
    const frozen = (await readBattle(page))!;
    const frozenHealth = await health.textContent();
    await page.waitForTimeout(500);
    expect((await readBattle(page))?.ticks).toBe(frozen.ticks);
    expect((await readBattle(page))?.nextPresent).toBe(false);
    expect(await health.textContent()).toBe(frozenHealth);

    release();
    await expect(health).toContainText(/Enemies left: (?:4[01]|3[89])/);
    await expect
      .poll(async () => (await readBattle(page))?.ticks ?? 0, {
        timeout: 30_000,
      })
      .toBeGreaterThan(frozen.ticks);
    await expect
      .poll(async () => (await readBattle(page))?.nextPresent, {
        timeout: 30_000,
      })
      .toBe(true);
    expect((await readBattle(page))?.first).toBe(opening.first);
    expect(errors).toEqual([]);
  } finally {
    release();
  }
});
