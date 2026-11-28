import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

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

// Hold each real key across several recovered 10 ms ticks.
const press = async (page: Page, key: string) => {
  await page.keyboard.press(key, { delay: 50 });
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

// Compare actual body art from the released pack with the composited canvas,
// anywhere in the arena, in either facing or one of the production palettes.
// Neither the rival HUD nor a shared HP maximum identifies a seat.
// shortcut: samples entrance, neutral and reaction art; add attack frames if
// a replacement never presents one of those poses in browser runs.
const bodySprites = (who: string, pack: Buffer) => {
  const data: {
    start: number;
    clips: Record<string, { image: number }[]>;
    scripts: Record<string, { frames: { image: number }[] }>;
    images: { index: number; own: boolean }[];
    palettes: number[][];
  } = JSON.parse(readFileSync(`src/game/generated/${who}.json`, 'utf8'));
  const end = 4 + pack.readUInt32LE(0);
  const header: { images: Record<string, [number, number]> } = JSON.parse(
    pack.subarray(4, end).toString(),
  );
  const ids = [
    ...new Set(
      [
        ...data.clips.idle,
        ...data.clips.walk,
        ...['jump', 'hit', 'airHit', 'ko', 'down'].flatMap((name) =>
          (data.clips[name] ?? []).slice(0, 2),
        ),
        ...(data.scripts[data.start]?.frames ?? []),
      ].map((frame) => frame.image),
    ),
  ];
  const sprites = ids.flatMap((image) => {
    const range = header.images[`${who}-${image}`];
    if (!range) return [];
    const [offset, length] = range;
    return [
      {
        image,
        own: !!data.images.find((item) => item.index === image)?.own,
        png: pack
          .subarray(end + offset, end + offset + length)
          .toString('base64'),
      },
    ];
  });
  return { sprites, palettes: data.palettes };
};

const bodyScore = async (
  page: Page,
  shot: Buffer,
  art: ReturnType<typeof bodySprites>,
) => {
  return page.evaluate(
    async ({ data, sprites, palettes }) => {
      const load = async (src: string) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return img;
      };
      const screen = await load(data);
      const sc = document.createElement('canvas');
      sc.width = screen.naturalWidth;
      sc.height = screen.naturalHeight;
      const sctx = sc.getContext('2d')!;
      sctx.drawImage(screen, 0, 0);
      const screenData = sctx.getImageData(0, 0, sc.width, sc.height).data;
      const color = (pixels: Uint8ClampedArray, i: number) =>
        (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
      const positions = new Map<number, number[]>();
      for (let y = Math.floor(sc.height * 0.18); y < sc.height; y++) {
        for (let x = 0; x < sc.width; x++) {
          const key = color(screenData, (y * sc.width + x) * 4);
          const found = positions.get(key);
          if (found) found.push(y * sc.width + x);
          else positions.set(key, [y * sc.width + x]);
        }
      }
      let best = { score: 0, image: 0, points: 0 };
      for (const sprite of sprites) {
        const raw = await load('data:image/png;base64,' + sprite.png);
        const source = document.createElement('canvas');
        source.width = raw.width;
        source.height = raw.height;
        const sourceCtx = source.getContext('2d')!;
        sourceCtx.drawImage(raw, 0, 0);
        const original = sourceCtx.getImageData(0, 0, raw.width, raw.height);
        const ec = document.createElement('canvas');
        ec.width = Math.ceil((raw.width * sc.width) / 640);
        ec.height = Math.ceil((raw.height * sc.width) / 640);
        if (ec.width > sc.width || ec.height > sc.height) continue;
        const ectx = ec.getContext('2d')!;
        ectx.imageSmoothingEnabled = false;
        for (let palette = 0; palette < (sprite.own ? 1 : 8); palette++) {
          const colors = new Map(palettes.map((row) => [row[0], row[palette]]));
          const recolored = new ImageData(
            new Uint8ClampedArray(original.data),
            raw.width,
            raw.height,
          );
          for (let i = 0; i < recolored.data.length; i += 4) {
            const replacement = colors.get(color(recolored.data, i));
            if (!recolored.data[i + 3] || replacement === undefined) continue;
            recolored.data[i] = replacement >> 16;
            recolored.data[i + 1] = (replacement >> 8) & 255;
            recolored.data[i + 2] = replacement & 255;
            if (!replacement) recolored.data[i + 3] = 0;
          }
          sourceCtx.putImageData(recolored, 0, 0);
          for (const flip of [false, true]) {
            ectx.resetTransform();
            ectx.clearRect(0, 0, ec.width, ec.height);
            const zoom = sc.width / 640;
            if (flip) {
              ectx.translate(raw.width * zoom, 0);
              ectx.scale(-1, 1);
            }
            ectx.drawImage(source, 0, 0, raw.width * zoom, raw.height * zoom);
            const pixels = ectx.getImageData(0, 0, ec.width, ec.height).data;
            const points: { x: number; y: number; key: number }[] = [];
            for (let y = 2; y < ec.height - 2; y += 6) {
              for (let x = 2; x < ec.width - 2; x += 6) {
                const i = (y * ec.width + x) * 4;
                const key = color(pixels, i);
                if (
                  pixels[i + 3] !== 255 ||
                  color(pixels, i - 4) !== key ||
                  color(pixels, i + 4) !== key ||
                  color(pixels, i - ec.width * 4) !== key ||
                  color(pixels, i + ec.width * 4) !== key
                )
                  continue;
                points.push({ x, y, key });
              }
            }
            if (points.length < 20) continue;
            if (!best.points)
              best = { score: 0, image: sprite.image, points: points.length };
            const anchors = points.filter((point) => {
              const count = positions.get(point.key)?.length ?? 0;
              return count > 0 && count <= 2_000;
            });
            anchors.sort(
              (a, b) =>
                (positions.get(a.key)?.length ?? 0) -
                (positions.get(b.key)?.length ?? 0),
            );
            const samples = points.filter(
              (_, i) => i % Math.ceil(points.length / 100) === 0,
            );
            const anchorColors = new Set<number>();
            for (const anchor of anchors) {
              if (anchorColors.has(anchor.key)) continue;
              anchorColors.add(anchor.key);
              if (anchorColors.size > 5) break;
              for (const pos of positions.get(anchor.key) ?? []) {
                const left = (pos % sc.width) - anchor.x;
                const top = Math.floor(pos / sc.width) - anchor.y;
                let hits = 0;
                let visible = 0;
                for (const point of samples) {
                  const x = left + point.x;
                  const y = top + point.y;
                  if (x < 0 || x >= sc.width || y < 0 || y >= sc.height)
                    continue;
                  visible++;
                  if (color(screenData, (y * sc.width + x) * 4) === point.key)
                    hits++;
                  if (visible === 20 && hits < 2) break;
                }
                if (visible < samples.length / 2 || visible < 40) continue;
                const score = hits / visible;
                if (score >= 0.7) {
                  const matchedColors = new Set<number>();
                  for (const point of samples) {
                    const x = left + point.x;
                    const y = top + point.y;
                    if (
                      x >= 0 &&
                      x < sc.width &&
                      y >= 0 &&
                      y < sc.height &&
                      color(screenData, (y * sc.width + x) * 4) === point.key
                    )
                      matchedColors.add(point.key);
                  }
                  if (matchedColors.size < 4) continue;
                }
                if (score > best.score)
                  best = { score, image: sprite.image, points: visible };
                if (score >= 0.7) return best;
              }
            }
          }
        }
      }
      return best;
    },
    {
      data: 'data:image/png;base64,' + shot.toString('base64'),
      ...art,
    },
  );
};

const enterChaos = async (page: Page, beforeConfirm?: () => void) => {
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

// A deliberate movement hold. This defines how long the physical key is
// down; it is not a wait for a resulting game state.
const holdKey = async (page: Page, key: string, ms: number) => {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
};

// The motion steps need separate ticks; the side is relative to facing.
const beam = async (page: Page, side: 'a' | 'd') => {
  for (const key of ['s', side, 's']) await holdKey(page, key, 40);
  await page.keyboard.down(side);
  await page.waitForTimeout(40);
  await press(page, 'g');
  await page.keyboard.up(side);
};

const enemiesLeft = async (page: Page) => {
  const text =
    (await page.locator('[aria-label="Match health"]').textContent()) ?? '';
  return Number(/Enemies left: (\d+)/.exec(text)?.[1] ?? Number.NaN);
};

test('CHAOS refills through a held lookahead pack after a real KO', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  const consoleErrors: string[] = [];
  const textureConsoleErrors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error') consoleErrors.push(text);
    if (/texture/i.test(text) && ['error', 'warning'].includes(message.type()))
      textureConsoleErrors.push(`${message.type()}: ${text}`);
  });

  // Production Cheats through their persisted schema: enough life to keep
  // the representative fight alive and enough damage for a fast actual KO.
  await page.addInitScript(() => {
    localStorage.setItem(
      'scwu.cheats',
      JSON.stringify({
        enabled: true,
        playerHpMultiplier: 100,
        playerDamageMultiplier: 100,
        unlimitedEn: true,
      }),
    );
  });

  // Initial battle seating is one synchronous loader batch in production:
  // whenReady queues the stage and missing seated fighters in one batch;
  // begin() can prefetch only after that batch completes. Track the actual
  // in-flight requests rather than assuming how many packs were resident.
  let chaosConfirming = false;
  let initialLoadStarted = false;
  let initialLoadSealed = false;
  const seatingPending = new Set<import('@playwright/test').Request>();
  const seatingRequests: string[] = [];
  const packKind = (url: string) =>
    /\/packs\/(fighter|stage)-[^/]+\.bin/.test(url);
  page.on('request', (request) => {
    if (!chaosConfirming || initialLoadSealed || !packKind(request.url()))
      return;
    initialLoadStarted = true;
    seatingPending.add(request);
    const who = /\/packs\/fighter-([a-z0-9-]+)\.bin/.exec(request.url())?.[1];
    if (who) seatingRequests.push(who);
  });
  page.on('requestfinished', (request) => {
    if (
      chaosConfirming &&
      initialLoadStarted &&
      !initialLoadSealed &&
      seatingPending.delete(request) &&
      seatingPending.size === 0
    )
      initialLoadSealed = true;
  });

  // After that seating batch, non-boss requests are pair-lane lookahead;
  // bosses name the other lane. Delay exactly the first unseated pair head,
  // whoever the random lineup drew.
  let delayedWho = '';
  let nextPairWho = '';
  const laterPairHeads: string[] = [];
  let delayedFinished = false;
  page.on('requestfinished', (request) => {
    if (request.url().endsWith(`/packs/fighter-${delayedWho}.bin`))
      delayedFinished = true;
  });
  let releaseLookahead!: () => void;
  const lookaheadGate = new Promise<void>((resolve) => {
    releaseLookahead = resolve;
  });
  await page.route('**/packs/fighter-*.bin', async (route) => {
    const who =
      /\/packs\/fighter-([a-z0-9-]+)\.bin/.exec(route.request().url())?.[1] ??
      '';
    if (!chaosConfirming || !initialLoadSealed) return route.continue();
    if (!delayedWho && !BOSSES.has(who)) {
      delayedWho = who;
      await lookaheadGate;
      return route.continue();
    }
    if (delayedWho && who !== delayedWho && !BOSSES.has(who)) {
      laterPairHeads.push(who);
      if (!nextPairWho) nextPairWho = who;
    }
    return route.continue();
  });

  await page.goto('/');
  await enterChaos(page, () => {
    chaosConfirming = true;
  });
  await skipToBattle(page);
  const health = page.locator('[aria-label="Match health"]');
  await expect(health).toContainText('Enemies left: 34', { timeout: 30_000 });
  expect(delayedWho, 'pair-lane lookahead pack requested').not.toBe('');
  expect(initialLoadStarted).toBe(true);
  expect(seatingPending.size).toBe(0);

  // Browser network-start timestamps protect the checkpoint from delayed
  // route callbacks in the Playwright worker.
  const cdp = await page.context().newCDPSession(page);
  const requestStarts = new Map<string, number>();
  cdp.on('Network.requestWillBeSent', (event) => {
    const who = /\/packs\/fighter-([a-z0-9-]+)\.bin/.exec(
      event.request.url,
    )?.[1];
    if (who) requestStarts.set(who, event.wallTime * 1_000);
  });
  await cdp.send('Network.enable');

  // The lookahead is still pending, yet the live arena accepts input and
  // advances — the non-blocking prefetch rule. Wait out the fixed entrance
  // first, then prove a held direction reaches the recovered walk action;
  // the earlier non-idle entrance alone would not prove input was accepted.
  let walked = false;
  for (let i = 0; i < 8 && !walked; i++) {
    try {
      await expect(health).toContainText(/Action: (idle|(back)?walk)/, {
        timeout: 3_000,
      });
      await page.keyboard.down('d');
      await expect(health).toContainText(/Action: (back)?walk/, {
        timeout: 700,
      });
      walked = true;
    } catch {
      // A CPU can hit the player out of the entrance; retry the real input
      // in the next controllable window rather than weakening the proof.
    } finally {
      await page.keyboard.up('d');
    }
  }
  expect(walked, 'held direction reaches walk while lookahead loads').toBe(
    true,
  );
  expect(delayedFinished, 'lookahead is still on the network').toBe(false);

  const menu = page.getByRole('button', { name: 'Menu' });
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  let beforeRefill = { count: 34, at: 0 };
  const checkpointKo = async () => {
    const count = await enemiesLeft(page);
    if (!(count < beforeRefill.count)) return;
    expect(nextPairWho, 'KO observed before the held pair head is seated').toBe(
      '',
    );
    // Freeze through a rendered frame: a refill whose next-head request was
    // already queued must be exposed before this checkpoint is accepted.
    await menu.click();
    await expect(dialog).toBeVisible();
    await page.locator('.arena canvas').screenshot();
    expect(nextPairWho, 'no next pair head while KO checkpoint is paused').toBe(
      '',
    );
    expect(delayedFinished).toBe(false);
    beforeRefill = await health.evaluate((node) => ({
      count: Number(/Enemies left: (\d+)/.exec(node.textContent ?? '')?.[1]),
      at: Date.now(),
    }));
    expect(beforeRefill.count, 'a real KO drops the count').toBeLessThan(34);
    await dialog.getByRole('button', { name: '◂ Back to game' }).click();
    await expect(dialog).toBeHidden();
  };

  // Move into the melee and use IORI or the ranged beam. Either lane can KO
  // first, and either side can become forward during the fight.
  await checkpointKo();
  for (let i = 0; i < 40 && !nextPairWho; i++) {
    await holdKey(page, i % 6 < 3 ? 'd' : 'a', 450);
    await checkpointKo();
    try {
      await expect
        .poll(
          async () => {
            const text = (await health.textContent()) ?? '';
            const count = Number(/Enemies left: (\d+)/.exec(text)?.[1]);
            return (
              !!nextPairWho ||
              count < beforeRefill.count ||
              /Action: (idle|(back)?walk)/.test(text)
            );
          },
          { timeout: 2_000 },
        )
        .toBe(true);
    } catch {
      // Reactions can temporarily prevent a command from starting.
      await checkpointKo();
      continue;
    }
    await checkpointKo();
    if (nextPairWho) break;
    if (i % 2) await press(page, 'f');
    else await beam(page, i % 4 ? 'a' : 'd');
    await checkpointKo();
    try {
      await expect
        .poll(
          async () =>
            !!nextPairWho || (await enemiesLeft(page)) < beforeRefill.count,
          { timeout: 500 },
        )
        .toBe(true);
    } catch {
      // No pair refill yet; continue the fight.
    }
    await checkpointKo();
  }
  expect(nextPairWho, 'next pair head requested after a refill').not.toBe('');
  expect(nextPairWho).not.toBe(delayedWho);
  await expect
    .poll(() => requestStarts.get(nextPairWho) ?? 0, { timeout: 10_000 })
    .toBeGreaterThan(0);
  const nextStart = requestStarts.get(nextPairWho)!;
  // Capture a rendered frame after the request, so the status published at
  // the end of that simulation frame has reached the accessible DOM.
  const beforeRelease = await page.locator('.arena canvas').screenshot();
  await cdp.detach();
  expect(
    beforeRefill.count,
    'a KO was observed while the held pack was still unseated',
  ).toBeLessThan(34);
  expect(
    beforeRefill.at,
    'KO checkpoint precedes next pair request',
  ).toBeLessThan(nextStart);
  const refillCount = await enemiesLeft(page);
  console.log(
    `seated requests: ${seatingRequests.join(', ')}; held: ${delayedWho}; next pair head: ${nextPairWho}; enemies: ${beforeRefill.count} -> ${refillCount}`,
  );
  expect(refillCount, 'the refill does not consume another enemy').toBe(
    beforeRefill.count,
  );

  // Keep the fight paused through delivery, so unrelated CPU KOs cannot
  // change the count while the response and its production decoding land.
  await menu.click();
  await expect(dialog).toBeVisible();
  const responsePromise = page.waitForResponse(
    `**/packs/fighter-${delayedWho}.bin`,
    { timeout: 30_000 },
  );
  releaseLookahead();
  const response = await responsePromise;
  expect(response.ok()).toBe(true);
  const pack = await response.body();
  expect(pack.byteLength).toBeGreaterThan(1_000);
  const art = bodySprites(delayedWho, pack);
  expect(art.sprites.length).toBeGreaterThan(0);
  const absent = await bodyScore(page, beforeRelease, art);
  expect(absent.score, 'replacement body absent before release').toBeLessThan(
    0.7,
  );
  expect(await enemiesLeft(page)).toBe(refillCount);
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();

  // A newly seated native can wait for its lane mate. Continue the real
  // fight, then observe without attacking after each KO so the entrant
  // cannot immediately be knocked out before its body is sampled.
  let body = { score: 0, image: 0, points: 0 };
  let observedCount = refillCount;
  let observeUntil = Date.now() + 3_500;
  for (let i = 0; i < 40; i++) {
    const sample = await bodyScore(
      page,
      await page.locator('.arena canvas').screenshot(),
      art,
    );
    if (sample.score > body.score) body = sample;
    if (body.score >= 0.7) break;
    const currentCount = await enemiesLeft(page);
    if (currentCount < observedCount) {
      observedCount = currentCount;
      observeUntil = Date.now() + 3_500;
    }
    if (Date.now() < observeUntil) continue;
    await holdKey(page, i % 6 < 3 ? 'd' : 'a', 450);
    try {
      await expect(health).toContainText(/Action: (idle|(back)?walk)/, {
        timeout: 2_000,
      });
    } catch {
      continue;
    }
    if (i % 2) await press(page, 'f');
    else await beam(page, i % 4 ? 'a' : 'd');
  }
  expect(
    body.score,
    `rendered ${delayedWho} body probe: ${JSON.stringify(body)}; later pair heads: ${laterPairHeads.join(', ')}; enemies: ${await enemiesLeft(page)}`,
  ).toBeGreaterThanOrEqual(0.7);
  console.log(
    `rendered ${delayedWho}: ${JSON.stringify(body)}; later pair heads: ${laterPairHeads.join(', ')}; enemies: ${await enemiesLeft(page)}`,
  );
  await expect.poll(() => counterGold(page), VIEW).toBeGreaterThan(20);
  expect(await enemiesLeft(page)).toBeLessThanOrEqual(refillCount);
  expect(errors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(textureConsoleErrors).toEqual([]);
});
