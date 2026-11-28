import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// The production generated export's own life value; the test cannot import
// characters.ts because Playwright's runner does not apply the app's JSON
// import attributes. The random replacement's key chooses the file.
const lifeOf = (who: string): number => {
  const file = who === 'ryuko' ? 'assets' : who;
  return JSON.parse(readFileSync(`src/game/generated/${file}.json`, 'utf8'))
    .life;
};

// HPA-770's short browser refill check: production Cheats, the production
// pack loader, one real network-held lookahead pack, accessible GameStatus
// and canvas probes. Exact lane ordering, residency bounds and the full
// gauntlet are deterministic Vitest territory; this is the representative
// browser pass, not a long victory run.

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
const BOSSES = new Set(['zenka', 'alpha', 'shinz', 'dora']);

const press = async (page: Page, key: string) => {
  await page.keyboard.press(key);
  // Controls landing on one 10 ms tick merge; this is input cadence, not a
  // synchronization sleep.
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
const counterGold = async (page: Page) =>
  (await sample(page, { tag: { x: 390, y: 92, w: 180, h: 32 } })).tag.gold;

const enterChaos = async (page: Page) => {
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
    timeout: 60_000,
  });
  await expect(failed).toBeHidden();
  for (const key of ['g', 'g', 'g']) await press(page, key);
  await expect.poll(() => lum(page, MODE_LEFT), VIEW).toBeGreaterThan(170);
  await expect
    .poll(() => boards(page, MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(40);
  await press(page, 'd');
  await expect
    .poll(() => boards(page, MODE_RIGHT, MODE_LEFT), VIEW)
    .toBeGreaterThan(30);
  await press(page, 'Enter');
  await expect.poll(() => lum(page, HEADER), VIEW).toBeGreaterThan(160);
  await press(page, 'd');
  await press(page, 'd');
  await expect
    .poll(() => boards(page, B4_CHAOS, B4_ANOTHER), VIEW)
    .toBeGreaterThan(30);
  await press(page, 'Enter');
};

const skipToBattle = async (page: Page) => {
  const pad = page.locator('.touch-controls button');
  const deadline = Date.now() + 90_000;
  while ((await pad.count()) <= 8 && Date.now() < deadline) {
    await page.keyboard.press('g');
    await page.waitForTimeout(300);
  }
  await expect.poll(() => pad.count(), { timeout: 30_000 }).toBeGreaterThan(8);
};

// Ryuko's production ↓↘→+P axe command in keyboard cadence. Directional
// commands are relative to the side she faces, so callers alternate the
// physical side in the chaotic melee instead of assuming it.
const throwAxe = async (page: Page, side: 'a' | 'd') => {
  await page.keyboard.down('s');
  await page.waitForTimeout(40);
  await page.keyboard.down(side);
  await page.waitForTimeout(40);
  await page.keyboard.up('s');
  await page.waitForTimeout(40);
  await page.keyboard.press('g');
  await page.waitForTimeout(40);
  await page.keyboard.up(side);
};

const enemiesLeft = async (page: Page) => {
  const text =
    (await page.locator('[aria-label="Match health"]').textContent()) ?? '';
  return Number(/Enemies left: (\d+)/.exec(text)?.[1] ?? Number.NaN);
};

const canvasDigest = async (page: Page) =>
  createHash('sha256')
    .update(await page.locator('.arena canvas').screenshot())
    .digest('hex');

// The seated-residency stall is a rendered condition: with the fixed clock
// gated, even the idle programs stop, so consecutive compositor frames are
// byte-identical. During the live brawl at least one of the four CPUs or
// the player animation moves within this window.
const arenaStalled = async (page: Page) => {
  const first = await canvasDigest(page);
  for (let i = 0; i < 24; i++) {
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(resolve)),
    );
    if ((await canvasDigest(page)) !== first) return false;
  }
  return true;
};

test('CHAOS refills through a held lookahead pack after a real KO', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  // Production Cheats through their persisted schema: enough life to keep
  // the representative fight alive and enough damage for a fast actual KO.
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

  // The first six fighter-pack requests seat the CHAOS battle itself (1P,
  // four opening lane occupants and the ally). Later non-boss requests are
  // pair-lane lookahead; bosses name the other lane. Delay exactly that
  // first unseated pair head, whoever the random lineup drew.
  let fighterRequests = 0;
  let delayedWho = '';
  let nextPairWho = '';
  let releaseLookahead!: () => void;
  let delayedResponse: Promise<import('@playwright/test').Response> | undefined;
  const lookaheadGate = new Promise<void>((resolve) => {
    releaseLookahead = resolve;
  });
  await page.route('**/packs/fighter-*.bin', async (route) => {
    const who =
      /\/packs\/fighter-([a-z0-9-]+)\.bin/.exec(route.request().url())?.[1] ??
      '';
    fighterRequests++;
    if (fighterRequests <= 6) return route.continue();
    if (!delayedWho && !BOSSES.has(who)) {
      delayedWho = who;
      delayedResponse = page.waitForResponse(`**/packs/fighter-${who}.bin`, {
        timeout: 30_000,
      });
      await lookaheadGate;
      return route.continue();
    }
    if (delayedWho && who !== delayedWho && !BOSSES.has(who) && !nextPairWho)
      nextPairWho = who;
    return route.continue();
  });

  await page.goto('/');
  await enterChaos(page);
  await skipToBattle(page);
  const health = page.locator('[aria-label="Match health"]');
  const opponent = page.getByLabel('Opponent health');
  await expect(health).toContainText('Enemies left: 34', { timeout: 30_000 });
  expect(delayedWho, 'pair-lane lookahead pack requested').not.toBe('');
  expect(fighterRequests).toBeGreaterThanOrEqual(8);

  // The lookahead is still pending, yet the live arena accepts input and
  // advances — the non-blocking prefetch rule.
  await page.keyboard.down('d');
  await expect(health).toContainText(/Action: (?!idle)/);
  await page.keyboard.up('d');

  // Drive real combat with Ryuko's single-key IORI. Each poll is bounded;
  // the randomCPU brawl is not assumed to fall in any fixed order.
  let count = 34;
  for (let i = 0; i < 14 && count === 34; i++) {
    await throwAxe(page, i % 2 ? 'a' : 'd');
    try {
      await expect
        .poll(() => enemiesLeft(page), { timeout: 1_000 })
        .toBeLessThan(34);
    } catch {
      // No hit landed yet; press again.
    }
    count = await enemiesLeft(page);
  }
  expect(count, 'a real KO drops the count').toBeLessThan(34);

  // The pair replacement seats while its lookahead is still held: the
  // fixed-step gate stalls rendering. The count must already have fallen —
  // refill itself must not move it.
  await expect.poll(() => arenaStalled(page), { timeout: 20_000 }).toBe(true);
  const stalledCount = await enemiesLeft(page);
  expect(stalledCount).toBe(count);

  // The refill exposes the lane's next head on the real network. Then the
  // explicit gate releases the delayed pack; assert the actual response.
  await expect.poll(() => nextPairWho, { timeout: 10_000 }).not.toBe('');
  expect(nextPairWho).not.toBe(delayedWho);
  releaseLookahead();
  const response = await delayedResponse!;
  expect(response.ok()).toBe(true);
  expect((await response.body()).byteLength).toBeGreaterThan(1_000);
  await expect
    .poll(() => enemiesLeft(page), { timeout: 5_000 })
    .toBe(stalledCount);

  // Keep fighting with production input. When the rendered replacement is
  // struck, the story HUD's rival meter takes its exact native maximum;
  // the canvas counter remains rendered through it. The fighter is random,
  // so the expected maximum comes from the production character table.
  const replacementMax = lifeOf(delayedWho);
  const before = await canvasDigest(page);
  for (let i = 0; i < 24; i++) {
    await throwAxe(page, i % 2 ? 'a' : 'd');
    if (
      (await opponent.getAttribute('aria-valuemax')) === String(replacementMax)
    )
      break;
  }
  await expect(opponent).toHaveAttribute(
    'aria-valuemax',
    String(replacementMax),
    { timeout: 20_000 },
  );
  expect(await canvasDigest(page)).not.toBe(before);
  await expect.poll(() => counterGold(page), VIEW).toBeGreaterThan(20);
  await expect(health).toContainText(`Enemies left: ${stalledCount}`);
  expect(errors).toEqual([]);
});
