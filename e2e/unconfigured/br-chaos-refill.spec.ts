import { readFileSync } from 'node:fs';
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';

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
const CAPTURE = {
  everyNthFrame: 60,
  windowFrames: 2,
  totalBytes: 48 * 1024 * 1024,
  maxFrames: 180,
};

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
const counterGold = async (page: Page) =>
  (await sample(page, { tag: { x: 390, y: 92, w: 180, h: 32 } })).tag.gold;

// Compare released-pack body art with actual rendered frames, in either
// facing and every production palette, rather than relying on the rival HUD.
type BodyData = {
  start: number;
  clips: Record<string, { image: number; dx: number; width: number }[]>;
  scripts: Record<
    string,
    {
      frames: { image: number; dx: number; width: number }[];
      events: {
        op: string;
        action?: number;
        offset?: number;
        r?: number;
        g?: number;
        b?: number;
      }[];
    }
  >;
  images: { index: number; own: boolean }[];
  palettes: number[][];
  idle: { records: number[][] };
};
type Tint = [number, number, number];
const bodyImages = (data: BodyData) => {
  const images = new Map<number, Map<string, Tint>>();
  const add = (image: number, tints: Tint[] = []) => {
    if (!images.has(image)) images.set(image, new Map([['0,0,0', [0, 0, 0]]]));
    const colors = images.get(image)!;
    for (const tint of tints) colors.set(tint.join(','), tint);
  };
  for (const frame of Object.values(data.clips).flat()) add(frame.image);
  for (const record of data.idle.records)
    if (record[0] === 0x0c) add((record[3] | (record[4] << 8)) & 8191);
  // Intro checks can branch to another body script; spawn scripts are effects.
  const pending = [String(data.start)];
  const seen = new Set<string>();
  while (pending.length) {
    const key = pending.pop()!;
    if (seen.has(key)) continue;
    seen.add(key);
    const script = data.scripts[key];
    if (!script) continue;
    const tints: Tint[] = script.events.flatMap((event) =>
      event.op === 'color' &&
      event.r !== undefined &&
      event.g !== undefined &&
      event.b !== undefined
        ? [[event.r, event.g, event.b]]
        : [],
    );
    for (const frame of script.frames) add(frame.image, tints);
    for (const event of script.events) {
      if (
        (event.op !== 'test' && event.op !== 'random') ||
        event.action === undefined
      )
        continue;
      pending.push(
        event.offset ? `${event.action}+${event.offset}` : String(event.action),
      );
    }
  }
  return images;
};

const bodySprites = (who: string, pack: Buffer, extraImages: number[] = []) => {
  const data: BodyData = JSON.parse(
    readFileSync(
      `src/game/generated/${who === 'ryuko' ? 'assets' : who}.json`,
      'utf8',
    ),
  );
  const end = 4 + pack.readUInt32LE(0);
  const header: { images: Record<string, [number, number]> } = JSON.parse(
    pack.subarray(4, end).toString(),
  );
  const images = bodyImages(data);
  for (const image of extraImages)
    if (!images.has(image)) images.set(image, new Map([['0,0,0', [0, 0, 0]]]));
  const sprites = [...images].flatMap(([image, tints]) => {
    const range = header.images[`${who}-${image}`];
    const metadata = data.images.find((item) => item.index === image);
    // Own-palette images can be shared effects rather than fighter identity.
    if (!range || !metadata || metadata.own) return [];
    const [offset, length] = range;
    return [
      {
        image,
        tints: [...tints.values()],
        png: pack
          .subarray(end + offset, end + offset + length)
          .toString('base64'),
      },
    ];
  });
  return { sprites, palettes: data.palettes };
};

// Decode and recolor once in an isolated browser page, never on the running
// game's renderer. The returned handle keeps templates there across frames.
const prepareBody = async (
  page: Page,
  art: ReturnType<typeof bodySprites>,
  width: number,
) =>
  page.evaluateHandle(
    async ({ sprites, palettes, width }) => {
      const load = async (src: string) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return img;
      };
      const color = (pixels: Uint8ClampedArray, i: number) =>
        (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
      const templates: {
        image: number;
        points: { x: number; y: number; key: number }[];
        minX: number;
        maxX: number;
        minY: number;
        maxY: number;
      }[] = [];
      for (const sprite of sprites) {
        const raw = await load('data:image/png;base64,' + sprite.png);
        const source = document.createElement('canvas');
        source.width = raw.width;
        source.height = raw.height;
        const sourceCtx = source.getContext('2d')!;
        sourceCtx.drawImage(raw, 0, 0);
        const original = sourceCtx.getImageData(0, 0, raw.width, raw.height);
        const ec = document.createElement('canvas');
        ec.width = Math.ceil((raw.width * width) / 640);
        ec.height = Math.ceil((raw.height * width) / 640);
        if (ec.width > width || ec.height > (width * 720) / 960) continue;
        const ectx = ec.getContext('2d')!;
        ectx.imageSmoothingEnabled = false;
        for (let palette = 0; palette < 8; palette++) {
          const colors = new Map(palettes.map((row) => [row[0], row[palette]]));
          const recolored = new ImageData(
            new Uint8ClampedArray(original.data),
            raw.width,
            raw.height,
          );
          if (palette)
            for (let i = 0; i < recolored.data.length; i += 4) {
              const replacement = colors.get(color(recolored.data, i));
              if (!recolored.data[i + 3] || replacement === undefined) continue;
              recolored.data[i] = replacement >> 16;
              recolored.data[i + 1] = (replacement >> 8) & 255;
              recolored.data[i + 2] = replacement & 255;
              if (!replacement) recolored.data[i + 3] = 0;
            }
          for (const tint of sprite.tints) {
            const tinted = new ImageData(
              new Uint8ClampedArray(recolored.data),
              raw.width,
              raw.height,
            );
            if (tint.some((channel) => channel !== 0))
              for (let i = 0; i < tinted.data.length; i += 4)
                for (let channel = 0; channel < 3; channel++) {
                  const value = Math.min(
                    31,
                    Math.max(
                      0,
                      (tinted.data[i + channel] >> 3) + tint[channel],
                    ),
                  );
                  tinted.data[i + channel] = (value << 3) | (value >> 2);
                }
            sourceCtx.putImageData(tinted, 0, 0);
            for (const flip of [false, true]) {
              ectx.resetTransform();
              ectx.clearRect(0, 0, ec.width, ec.height);
              const zoom = width / 640;
              if (flip) {
                ectx.translate(raw.width * zoom, 0);
                ectx.scale(-1, 1);
              }
              ectx.drawImage(source, 0, 0, raw.width * zoom, raw.height * zoom);
              const pixels = ectx.getImageData(0, 0, ec.width, ec.height).data;
              const points: { x: number; y: number; key: number }[] = [];
              for (let y = 2; y < ec.height - 2; y += 3) {
                for (let x = 2; x < ec.width - 2; x += 3) {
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
              const samples = points.filter(
                (_, i) => i % Math.ceil(points.length / 100) === 0,
              );
              templates.push({
                image: sprite.image,
                points: Array.from({ length: 4 }, (_, group) =>
                  samples.filter((_, i) => i % 4 === group),
                ).flat(),
                minX: Math.min(...samples.map((p) => p.x)),
                maxX: Math.max(...samples.map((p) => p.x)),
                minY: Math.min(...samples.map((p) => p.y)),
                maxY: Math.max(...samples.map((p) => p.y)),
              });
            }
          }
        }
      }
      return {
        templates,
        colors: new Set(templates.flatMap((t) => t.points.map((p) => p.key))),
        width,
      };
    },
    { ...art, width },
  );

const bodyScore = async (
  page: Page,
  frame: { data: string; width: number; height: number },
  box: { x: number; y: number; width: number; height: number },
  templates: Awaited<ReturnType<typeof prepareBody>>,
) =>
  page.evaluate(
    async ({ frame, box, prepared }) => {
      const bytes = Uint8Array.from(atob(frame.data), (char) =>
        char.charCodeAt(0),
      );
      const screen = await createImageBitmap(
        new Blob([bytes], { type: 'image/png' }),
      );
      const scaleX = screen.width / frame.width;
      const scaleY = screen.height / frame.height;
      const canvas = document.createElement('canvas');
      canvas.width = prepared.width;
      canvas.height = Math.round((box.height / box.width) * prepared.width);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('body frame canvas is unavailable');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        screen,
        Math.round(box.x * scaleX),
        Math.round(box.y * scaleY),
        Math.round(box.width * scaleX),
        Math.round(box.height * scaleY),
        0,
        0,
        canvas.width,
        canvas.height,
      );
      screen.close();
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const color = (i: number) =>
        (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
      const positions = new Map<number, number[]>();
      for (let y = Math.floor(canvas.height * 0.18); y < canvas.height; y++)
        for (let x = 0; x < canvas.width; x++) {
          const key = color((y * canvas.width + x) * 4);
          if (!prepared.colors.has(key)) continue;
          const found = positions.get(key);
          if (found) {
            if (found.length <= 2_000) found.push(y * canvas.width + x);
          } else positions.set(key, [y * canvas.width + x]);
        }
      let best = { score: 0, image: 0, points: 0 };
      for (const template of prepared.templates) {
        const anchors = template.points
          .filter((point) => {
            const count = positions.get(point.key)?.length ?? 0;
            return count > 0 && count <= 2_000;
          })
          .sort(
            (a, b) =>
              (positions.get(a.key)?.length ?? 0) -
              (positions.get(b.key)?.length ?? 0),
          );
        const anchorColors = new Set<number>();
        for (const anchor of anchors) {
          if (anchorColors.has(anchor.key)) continue;
          anchorColors.add(anchor.key);
          if (anchorColors.size > 5) break;
          for (const pos of positions.get(anchor.key) ?? []) {
            const left = (pos % canvas.width) - anchor.x;
            const top = Math.floor(pos / canvas.width) - anchor.y;
            let roughHits = 0;
            let roughVisible = 0;
            for (const point of template.points) {
              const x = left + point.x;
              const y = top + point.y;
              if (x < 0 || x >= canvas.width || y < 0 || y >= canvas.height)
                continue;
              roughVisible++;
              if (color((y * canvas.width + x) * 4) === point.key) roughHits++;
              if (roughVisible === 20 && roughHits < 2) break;
            }
            if (roughVisible < 30 || roughHits < 20) continue;
            const hits = [0, 0, 0, 0, 0];
            const visible = [0, 0, 0, 0, 0];
            const matchedColors = Array.from(
              { length: 5 },
              () => new Set<number>(),
            );
            for (const point of template.points) {
              const x = left + point.x;
              const y = top + point.y;
              if (x < 0 || x >= canvas.width || y < 0 || y >= canvas.height)
                continue;
              const groups = [
                true,
                point.y <=
                  template.minY + (template.maxY - template.minY) * 0.65,
                point.y >=
                  template.maxY - (template.maxY - template.minY) * 0.65,
                point.x <=
                  template.minX + (template.maxX - template.minX) * 0.65,
                point.x >=
                  template.maxX - (template.maxX - template.minX) * 0.65,
              ];
              const matched = color((y * canvas.width + x) * 4) === point.key;
              for (let group = 0; group < groups.length; group++) {
                if (!groups[group]) continue;
                visible[group]++;
                if (matched) {
                  hits[group]++;
                  matchedColors[group].add(point.key);
                }
              }
              if (visible[0] === 20 && hits[0] < 2) break;
            }
            for (let group = 0; group < visible.length; group++) {
              const partial = group !== 0;
              if (
                visible[group] < (partial ? 30 : 40) ||
                hits[group] < (partial ? 25 : 20) ||
                matchedColors[group].size < (partial ? 6 : 4)
              )
                continue;
              const score = hits[group] / visible[group];
              if (partial && score < 0.8) continue;
              if (score > best.score)
                best = {
                  score,
                  image: template.image,
                  points: visible[group],
                };
              if (score >= 0.7) return best;
            }
          }
        }
      }
      return best;
    },
    { frame, box, prepared: templates },
  );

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

const loadFighterPack = async (request: APIRequestContext, who: string) => {
  const version: { version: string } = JSON.parse(
    readFileSync('src/game/generated/assets-version.json', 'utf8'),
  );
  const base = process.env.VITE_ASSET_BASE
    ? `${process.env.VITE_ASSET_BASE.replace(/\/+$/, '')}/${version.version}/`
    : '/assets/';
  const response = await request.get(`${base}packs/fighter-${who}.bin`);
  expect(response.ok(), `published ${who} pack`).toBe(true);
  return response.body();
};

const packedImage = (pack: Buffer, key: string) => {
  const end = 4 + pack.readUInt32LE(0);
  const header: { images: Record<string, [number, number]> } = JSON.parse(
    pack.subarray(4, end).toString(),
  );
  const range = header.images[key];
  if (!range) throw new Error(`missing packed image ${key}`);
  return pack.subarray(end + range[0], end + range[0] + range[1]);
};

const bodyCalibrationFrame = async (page: Page, png: string) =>
  page.evaluate(async (sprite) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + sprite;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 720;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#284264';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, 240, 240, image.width * 1.5, image.height * 1.5);
    return canvas.toDataURL().split(',')[1];
  }, png);

const calibrationScore = async (
  page: Page,
  png: string,
  templates: Awaited<ReturnType<typeof prepareBody>>,
) =>
  bodyScore(
    page,
    { data: await bodyCalibrationFrame(page, png), width: 960, height: 720 },
    { x: 0, y: 0, width: 960, height: 720 },
    templates,
  );

test('capture cadence budgets for a representative 30-second native wait', () => {
  // One immediate frame and a 60 Hz compositor, with the observed OGI PNG
  // memory size rounded up, for thirty one-second capture windows.
  const frames = 30 * (1 + Math.ceil(60 / CAPTURE.everyNthFrame));
  expect(frames * 620_000).toBeLessThan(CAPTURE.totalBytes);
  expect(frames).toBeLessThan(CAPTURE.maxFrames);
});

test('OGI branched entrance and AMIRO body images are available to the matcher', () => {
  const ogi: BodyData = JSON.parse(
    readFileSync('src/game/generated/ogi.json', 'utf8'),
  );
  const images = bodyImages(ogi);
  expect(ogi.scripts['37'].frames.map((frame) => frame.image)).toContain(618);
  expect([...images.keys()]).toContain(618);
  expect([...images.get(618)!.values()]).toEqual(
    expect.arrayContaining([
      [0, 0, 0],
      [10, 5, 5],
      [8, 2, 2],
    ]),
  );
  for (let image = 618; image <= 625; image++) {
    const item = ogi.images.find((entry) => entry.index === image);
    expect(images.has(image)).toBe(true);
    expect(item).toBeDefined();
    expect(item?.own).not.toBe(true);
  }
  const amiro: BodyData = JSON.parse(
    readFileSync('src/game/generated/amiro.json', 'utf8'),
  );
  expect(bodyImages(amiro).has(113)).toBe(true);
  const amiroBody = amiro.images.find((item) => item.index === 113);
  expect(amiroBody).toBeDefined();
  expect(amiroBody?.own).not.toBe(true);
});

test('a mate’s shared published pose cannot identify the held fighter', async ({
  page,
  request,
}) => {
  for (const who of ['masa', 'times']) {
    const data: BodyData = JSON.parse(
      readFileSync(`src/game/generated/${who}.json`, 'utf8'),
    );
    expect(bodyImages(data).has(264)).toBe(true);
    expect(data.images.find((item) => item.index === 264)?.own).toBe(true);
  }
  const masaPack = await loadFighterPack(request, 'masa');
  const masa = bodySprites('masa', masaPack);
  const timesPack = await loadFighterPack(request, 'times');
  const timesShared = packedImage(timesPack, 'times-264');
  expect(timesShared.equals(packedImage(masaPack, 'masa-264'))).toBe(true);
  const templates = await prepareBody(page, masa, 480);
  const body = masa.sprites.find((sprite) => sprite.image === 116);
  expect(body).toBeDefined();
  if (!body) throw new Error('MASA body 116 missing');
  const positive = await calibrationScore(page, body.png, templates);
  expect(positive.score, 'MASA body calibration').toBeGreaterThanOrEqual(0.7);
  const negative = await calibrationScore(
    page,
    timesShared.toString('base64'),
    templates,
  );
  console.log(
    `MASA body calibration: ${JSON.stringify(positive)}; TIMES 264: ${JSON.stringify(negative)}`,
  );
  expect(
    negative.score,
    `TIMES 264 misidentified as MASA: ${JSON.stringify(negative)}`,
  ).toBeLessThan(0.7);
  expect(masa.sprites.map((sprite) => sprite.image)).not.toContain(264);
  await templates.dispose();
});

test('RYUKO metadata alias keeps body art but not blank sentinels', async ({
  page,
  request,
}) => {
  const pack = await loadFighterPack(request, 'ryuko');
  const art = bodySprites('ryuko', pack);
  const images = art.sprites.map((sprite) => sprite.image);
  expect(images).toEqual(expect.arrayContaining([0, 1, 8191]));
  const templates = await prepareBody(page, art, 480);
  const info = await templates.evaluate(({ templates }) => ({
    images: [...new Set(templates.map((template) => template.image))],
    counts: templates.map((template) => template.points.length),
  }));
  expect(info.images).toContain(1);
  expect(info.images).not.toContain(0);
  expect(info.images).not.toContain(8191);
  expect(Math.min(...info.counts)).toBeGreaterThanOrEqual(20);
  const body = art.sprites.find((sprite) => sprite.image === 1);
  if (!body) throw new Error('RYUKO body 1 missing');
  const positive = await calibrationScore(page, body.png, templates);
  console.log(`RYUKO body calibration: ${JSON.stringify(positive)}`);
  expect(positive.score, 'RYUKO body calibration').toBeGreaterThanOrEqual(0.7);
  await templates.dispose();
});

test('CHAOS refills through a held lookahead pack after a real KO', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(720_000);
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
      if (!laterPairHeads.includes(who)) laterPairHeads.push(who);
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

  // Record the first real accessible KO count drop (< 34) on the exact DOM
  // mutation so a 120-tick (1.2 s) refill firing between polling steps cannot
  // hide the pre-refill KO timestamp.
  await page.evaluate(() => {
    const status = document.querySelector(
      '[aria-label="Match health"] [role="status"]',
    );
    if (!status) throw new Error('missing Enemies left status');
    const holder = window as unknown as {
      __firstChaosKo?: { count: number; at: number };
    };
    delete holder.__firstChaosKo;
    const record = () => {
      if (holder.__firstChaosKo) return;
      const count = Number(
        /Enemies left: (\d+)/.exec(status.textContent ?? '')?.[1],
      );
      if (count < 34) {
        holder.__firstChaosKo = { count, at: Date.now() };
        observer.disconnect();
      }
    };
    const observer = new MutationObserver(record);
    observer.observe(status, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    record();
  });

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
  // and opening calls, then prove a held direction reaches the recovered walk
  // action; the earlier non-idle entrance alone would not prove input was
  // accepted.
  let walked = false;
  const walkDeadline = Date.now() + 25_000;
  while (Date.now() < walkDeadline && !walked) {
    try {
      await expect(health).toContainText(/Action: (idle|(back)?walk)/, {
        timeout: 5_000,
      });
      await page.keyboard.down('d');
      await expect(health).toContainText(/Action: (back)?walk/, {
        timeout: 1_500,
      });
      walked = true;
    } catch {
      // Opening calls or a CPU hit can delay control; retry real input in
      // the next controllable window rather than weakening the proof.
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
    if (beforeRefill.at || nextPairWho) return;
    const count = await enemiesLeft(page);
    if (!(count < beforeRefill.count)) return;
    // Freeze through a rendered frame: a refill whose next-head request was
    // already queued must be exposed before this checkpoint is accepted.
    await menu.click();
    await expect(dialog).toBeVisible();
    await page.locator('.arena canvas').screenshot();
    if (nextPairWho) {
      await dialog.getByRole('button', { name: '◂ Back to game' }).click();
      await expect(dialog).toBeHidden();
      return;
    }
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
  const beforeRelease = await page.screenshot();
  await cdp.detach();
  if (!beforeRefill.at) {
    const observed = await page.evaluate(
      () =>
        (
          window as unknown as {
            __firstChaosKo?: { count: number; at: number };
          }
        ).__firstChaosKo ?? null,
    );
    if (observed) beforeRefill = observed;
  }
  expect(delayedFinished, 'lookahead is still on the network at refill').toBe(
    false,
  );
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
  expect(
    refillCount,
    'count cannot increase across the refill',
  ).toBeLessThanOrEqual(beforeRefill.count);
  await expect.poll(() => counterGold(page), VIEW).toBeGreaterThan(20);

  // Keep the fight paused through delivery, so unrelated CPU KOs cannot
  // change the count while the response and its production decoding land.
  await menu.click();
  await expect(dialog).toBeVisible();
  const pausedCount = await enemiesLeft(page);
  expect(pausedCount).toBeLessThanOrEqual(refillCount);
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
  const box = await page.locator('.arena canvas').boundingBox();
  const viewport = page.viewportSize();
  const browser = page.context().browser();
  expect(box).not.toBeNull();
  expect(viewport).not.toBeNull();
  expect(browser).not.toBeNull();
  if (!box || !viewport || !browser)
    throw new Error('missing browser geometry');
  const matcher = await browser.newPage();
  const templates = await prepareBody(matcher, art, Math.round(box.width / 2));
  const templateInfo = await templates.evaluate(({ templates, colors }) => ({
    count: templates.length,
    colors: colors.size,
    image: templates[0]?.image,
    images: [...new Set(templates.map((template) => template.image))],
  }));
  const calibration = art.sprites.find(
    (sprite) => sprite.image === templateInfo.image,
  );
  if (!calibration) throw new Error('no matchable body template');
  const calibrationFrame = (sprite: string, tint: Tint) =>
    matcher.evaluate(
      async ({ sprite, tint, width, height }) => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + sprite;
        await image.decode();
        const source = document.createElement('canvas');
        source.width = image.width;
        source.height = image.height;
        const sourceCtx = source.getContext('2d')!;
        sourceCtx.drawImage(image, 0, 0);
        if (tint.some((channel) => channel !== 0)) {
          const pixels = sourceCtx.getImageData(
            0,
            0,
            image.width,
            image.height,
          );
          for (let i = 0; i < pixels.data.length; i += 4)
            for (let channel = 0; channel < 3; channel++) {
              const value = Math.min(
                31,
                Math.max(0, (pixels.data[i + channel] >> 3) + tint[channel]),
              );
              pixels.data[i + channel] = (value << 3) | (value >> 2);
            }
          sourceCtx.putImageData(pixels, 0, 0);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('body calibration canvas is unavailable');
        ctx.fillStyle = '#284264';
        ctx.fillRect(0, 0, width, height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
          source,
          Math.round(width / 4),
          Math.round(height / 3),
          (image.width * width) / 640,
          (image.height * width) / 640,
        );
        return canvas.toDataURL().split(',')[1];
      },
      {
        sprite,
        tint,
        width: Math.round(box.width),
        height: Math.round(box.height),
      },
    );
  const calibrationScore = await bodyScore(
    matcher,
    {
      data: await calibrationFrame(calibration.png, [0, 0, 0]),
      width: Math.round(box.width),
      height: Math.round(box.height),
    },
    { x: 0, y: 0, width: box.width, height: box.height },
    templates,
  );
  expect(
    calibrationScore.score,
    'body matcher calibration',
  ).toBeGreaterThanOrEqual(0.7);
  // Fully black fades do not carry enough colors to establish identity.
  const tinted = art.sprites
    .filter((sprite) => templateInfo.images.includes(sprite.image))
    .flatMap((sprite) =>
      sprite.tints
        .filter((tint) => tint.some((channel) => channel > 0))
        .map((tint) => ({ sprite, tint })),
    )[0];
  if (tinted) {
    const score = await bodyScore(
      matcher,
      {
        data: await calibrationFrame(tinted.sprite.png, tinted.tint),
        width: Math.round(box.width),
        height: Math.round(box.height),
      },
      { x: 0, y: 0, width: box.width, height: box.height },
      templates,
    );
    expect(
      score.score,
      `body matcher tinted calibration: ${JSON.stringify(tinted.tint)}`,
    ).toBeGreaterThanOrEqual(0.7);
  }
  const absent = await bodyScore(
    matcher,
    {
      data: beforeRelease.toString('base64'),
      width: viewport.width,
      height: viewport.height,
    },
    box,
    templates,
  );
  expect(absent.score, 'replacement body absent before release').toBeLessThan(
    0.7,
  );
  expect(await enemiesLeft(page)).toBe(pausedCount);
  await page.bringToFront();

  // The refill can wait on its mate; sparse windows preserve the byte budget
  // until it actually enters rather than recording only the earlier fight.
  // Short capture windows start before resume and each input opportunity.
  // Matching runs on the isolated page only after the production menu has
  // paused the fight, so it cannot steal frames from the game thread.
  const capture = await page.context().newCDPSession(page);
  const windowBytes = 5 * 1024 * 1024;
  const totalBytes = CAPTURE.totalBytes;
  const maxFrames = CAPTURE.maxFrames;
  let bytes = 0;
  let frameCount = 0;
  let body = { score: 0, image: 0, points: 0 };
  // The held fighter's clear frame can take about twenty sweep windows to come
  // into view, and a slow runner fits only one window per 10 to 30 s: a 90 s
  // limit ended the search first. Frame and byte caps still bound the work.
  const deadline = Date.now() + 420_000;
  for (
    let i = 0;
    Date.now() < deadline &&
    bytes < totalBytes &&
    frameCount < maxFrames &&
    body.score < 0.7;
    i++
  ) {
    const frames: { data: string; width: number; height: number }[] = [];
    let retained = 0;
    let full = false;
    let stopped: Promise<unknown> | undefined;
    const onFrame = (frame: {
      data: string;
      metadata: { deviceWidth: number; deviceHeight: number };
      sessionId: number;
    }) => {
      // A conservative UTF-16 bound for the base64 string in the runner.
      const size = frame.data.length * 2;
      bytes += size;
      frameCount++;
      if (
        retained + size <= windowBytes &&
        bytes <= totalBytes &&
        frameCount <= maxFrames
      ) {
        frames.push({
          data: frame.data,
          width: frame.metadata.deviceWidth,
          height: frame.metadata.deviceHeight,
        });
        retained += size;
      } else {
        full = true;
        stopped ??= capture.send('Page.stopScreencast');
      }
      void capture
        .send('Page.screencastFrameAck', { sessionId: frame.sessionId })
        .catch(() => {});
    };
    capture.on('Page.screencastFrame', onFrame);
    await capture.send('Page.startScreencast', {
      format: 'png',
      everyNthFrame: CAPTURE.everyNthFrame,
      maxWidth: Math.round(viewport.width / 2),
      maxHeight: Math.round(viewport.height / 2),
      sendLastFrame: true,
    });
    await dialog.getByRole('button', { name: '◂ Back to game' }).click();
    await expect(dialog).toBeHidden();
    if (i) {
      // Sweep both spawn sides into view without obscuring them with a super.
      await holdKey(page, (i - 1) % 12 < 6 ? 'd' : 'a', 900);
      let controllable = true;
      try {
        await expect(health).toContainText(/Action: (idle|(back)?walk)/, {
          timeout: 1_200,
        });
      } catch {
        // A reaction can temporarily prevent a command from starting.
        controllable = false;
      }
      if (controllable && i % 6 === 0) await press(page, 'g');
    }
    try {
      await expect
        .poll(() => frames.length >= CAPTURE.windowFrames || full, {
          timeout: 1_600,
          intervals: [50],
        })
        .toBe(true);
    } catch {
      // A quiet compositor may produce fewer frames within this window.
    }
    await menu.click();
    await expect(dialog).toBeVisible();
    await (stopped ?? capture.send('Page.stopScreencast'));
    capture.off('Page.screencastFrame', onFrame);
    for (const frame of frames) {
      const result = await bodyScore(matcher, frame, box, templates);
      frame.data = '';
      if (result.score > body.score) body = result;
      if (body.score >= 0.7) break;
    }
    for (const frame of frames) frame.data = '';
  }
  await capture.detach();
  expect(frameCount, 'bounded real rendered frames').toBeGreaterThan(0);
  expect(
    body.score,
    `rendered ${delayedWho} body probe: ${JSON.stringify(body)}; absent: ${JSON.stringify(absent)}; templates: ${JSON.stringify(templateInfo)}; frames: ${frameCount}; bytes: ${bytes}; later pair heads: ${laterPairHeads.join(', ')}; enemies: ${pausedCount}`,
  ).toBeGreaterThanOrEqual(0.7);
  type DebugFighter = {
    who: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    hitStop: number;
    action: string;
    age: number;
    facing: number;
    hp: number;
    present: boolean;
    downed: boolean;
    shown: boolean;
    branch: unknown;
    copy: unknown;
    held: unknown;
    trail: unknown;
    color: {
      mode: number;
      r: number;
      g: number;
      b: number;
      fade: number;
    };
    fader: unknown;
    variables: Record<number, number>;
  };
  type ChaosDebug = {
    cameraX: number;
    corpses: {
      who: string;
      x: number;
      action: string;
      seat: number;
      texture: boolean;
      visible: boolean;
      sourcePackResident: boolean;
      left: number;
      right: number;
    }[];
    fighters: {
      who: string;
      x: number;
      action: string;
      present: boolean;
      downed: boolean;
      left: number;
      right: number;
    }[];
  };
  type E2EScene = {
    match: {
      cameraX: number;
      camera: { x: number; y: number };
      effects: unknown[];
      step(...args: unknown[]): void;
      corpses: {
        fighter: DebugFighter;
        order: number;
      }[];
      fighters: DebugFighter[];
    };
    corpseTextures: (string | null | undefined)[];
    corpseSprites: { x: number; displayWidth: number; visible: boolean }[];
    sprites: { x: number; displayWidth: number }[];
    shake: Record<'x' | 'y', { offset: number; left: number }>;
    residentPack(who: string): boolean;
  };
  const readChaos = async () =>
    page.evaluate(() => {
      const scene = (
        globalThis as typeof globalThis & { __scwuScene?: E2EScene }
      ).__scwuScene;
      if (!scene) return undefined;
      const cameraX = scene.match.cameraX;
      return {
        cameraX,
        corpses: scene.match.corpses.map((corpse, index) => {
          const fighter = corpse.fighter;
          const sprite = scene.corpseSprites[index];
          const left = (sprite?.x ?? 0) - cameraX;
          return {
            who: fighter.who,
            x: fighter.x,
            action: fighter.action,
            seat: corpse.order + 0.5,
            texture: typeof scene.corpseTextures[index] === 'string',
            visible: sprite?.visible ?? false,
            sourcePackResident: scene.residentPack(fighter.who),
            left,
            right: left + (sprite?.displayWidth ?? 0),
          };
        }),
        fighters: scene.match.fighters.map((fighter, index) => {
          const sprite = scene.sprites[index];
          const left = (sprite?.x ?? 0) - cameraX;
          return {
            who: fighter.who,
            x: fighter.x,
            action: fighter.action,
            present: fighter.present,
            downed: fighter.downed,
            left,
            right: left + (sprite?.displayWidth ?? 0),
          };
        }),
      } satisfies ChaosDebug;
    });
  // The verified incoming fighter can itself be recycled while its bounded
  // pixel scan runs. Resume the fight and wait for any settled swept corpse
  // with a living successor, then freeze and arrange that pair atomically.
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();
  let staged:
    | {
        corpseIndex: number;
        seat: number;
        corpseWho: string;
        replacementWho: string;
      }
    | undefined;
  let lastChaos: ChaosDebug | undefined;
  const evidenceDeadline = Date.now() + 15_000;
  while (!staged && Date.now() < evidenceDeadline) {
    staged = await page.evaluate(() => {
      const scene = (
        globalThis as typeof globalThis & { __scwuScene?: E2EScene }
      ).__scwuScene;
      if (!scene) return undefined;
      const corpseIndex = scene.match.corpses.findIndex((entry, index) => {
        const fighter = entry.fighter;
        const replacement = scene.match.fighters[Math.round(entry.order + 0.5)];
        return (
          fighter.y === 0 &&
          fighter.vy === 0 &&
          fighter.action === 'koLand' &&
          typeof scene.corpseTextures[index] === 'string' &&
          (scene.corpseSprites[index]?.visible ?? false) &&
          !scene.residentPack(fighter.who) &&
          replacement?.present &&
          replacement.shown &&
          replacement.hp > 0 &&
          !replacement.downed
        );
      });
      if (corpseIndex < 0) return undefined;
      const corpse = scene.match.corpses[corpseIndex]!;
      const seat = Math.round(corpse.order + 0.5);
      const replacement = scene.match.fighters[seat]!;
      scene.match.step = () => {};
      scene.shake.x.offset = scene.shake.y.offset = 0;
      scene.shake.x.left = scene.shake.y.left = 0;
      const base = scene.match.cameraX;
      scene.match.camera = { x: base / 1.5, y: 600 };
      corpse.fighter.x = base + 270;
      corpse.fighter.y = 0;
      corpse.fighter.vx = 0;
      corpse.fighter.vy = 0;
      scene.match.corpses.forEach((entry, index) => {
        if (index !== corpseIndex) entry.fighter.x = base + 2000 + index * 100;
      });
      scene.match.fighters.forEach((fighter, index) => {
        fighter.x =
          fighter === replacement ? base + 720 : base + 2000 + index * 100;
        fighter.y = 0;
        fighter.vx = 0;
        fighter.vy = 0;
        fighter.hitStop = 10_000;
      });
      replacement.action = 'walk';
      replacement.age = 0;
      replacement.branch = null;
      replacement.copy = null;
      replacement.held = null;
      replacement.trail = null;
      replacement.fader = null;
      replacement.variables = {};
      replacement.color = { mode: 0, r: 0, g: 0, b: 0, fade: 0 };
      scene.match.effects = [];
      return {
        corpseIndex,
        seat,
        corpseWho: corpse.fighter.who,
        replacementWho: replacement.who,
      };
    });
    if (!staged) {
      lastChaos = await readChaos();
      await page.waitForTimeout(100);
    }
  }
  if (!staged)
    throw new Error(
      `missing settled swept corpse with a living successor: ${JSON.stringify(lastChaos)}`,
    );
  const corpseIndex = staged.corpseIndex;
  const victimCorpse = { who: staged.corpseWho, seat: staged.seat };

  // Match the victim's exact exported KO-down frame. The pack bytes come
  // through the test request context, so sweeping the live renderer's
  // original pack cannot make this comparison vacuous.
  const corpseData: BodyData = JSON.parse(
    readFileSync(`src/game/generated/${victimCorpse.who}.json`, 'utf8'),
  );
  // ZIRO settles through his exported KO-down timeline, whose flattened
  // terminal is the lying frame; everyone else uses the shared down clip.
  const finalFrame =
    victimCorpse.who === 'ziro'
      ? corpseData.scripts['70']?.frames.at(-1)
      : corpseData.clips.down.at(-1);
  expect(finalFrame).toBeDefined();
  if (!finalFrame) throw new Error('missing exported corpse terminal frame');
  const finalImage = finalFrame.image;
  const corpsePack = await loadFighterPack(request, victimCorpse.who);
  const corpseArt = bodySprites(victimCorpse.who, corpsePack, [finalImage!]);
  corpseArt.sprites = corpseArt.sprites.filter(
    (sprite) => sprite.image === finalImage,
  );
  expect(corpseArt.sprites.length).toBeGreaterThan(0);
  const corpseTemplates = await prepareBody(
    matcher,
    corpseArt,
    Math.round(box.width / 2),
  );

  // The replacement is frozen in the first exported walk pose, making its
  // expected art independent of the pose the live fight happened to be in.
  const replacementData: BodyData = JSON.parse(
    readFileSync(`src/game/generated/${staged.replacementWho}.json`, 'utf8'),
  );
  const replacementFrame = replacementData.clips.walk[0];
  expect(replacementFrame).toBeDefined();
  if (!replacementFrame)
    throw new Error('missing exported replacement walk frame');
  const replacementImage = replacementFrame.image;
  const replacementPack = await loadFighterPack(request, staged.replacementWho);
  const replacementArt = bodySprites(staged.replacementWho, replacementPack, [
    replacementImage!,
  ]);
  replacementArt.sprites = replacementArt.sprites.filter(
    (sprite) => sprite.image === replacementImage,
  );
  expect(replacementArt.sprites.length).toBeGreaterThan(0);
  const replacementTemplates = await prepareBody(
    matcher,
    replacementArt,
    Math.round(box.width / 2),
  );

  // Fit even the widest exported poses inside the frozen camera view. The
  // anchors use the same right-facing placement equation as the renderer;
  // its integer truncation can only move the result slightly farther left.
  expect(
    await page.evaluate(
      ({ corpseIndex, seat, corpseFrame, replacementFrame }) => {
        const scene = (
          globalThis as typeof globalThis & { __scwuScene?: E2EScene }
        ).__scwuScene;
        if (!scene) return false;
        const corpse = scene.match.corpses[corpseIndex];
        const replacement = scene.match.fighters[seat];
        if (!corpse || !replacement) return false;
        const scale = 1.5;
        const base = scene.match.cameraX;
        const place = (
          fighter: DebugFighter,
          frame: { dx: number; width: number },
          left: number,
        ) => {
          fighter.facing = 1;
          fighter.x =
            base + left - (frame.dx - Math.floor(frame.width / 2)) * scale;
        };
        place(corpse.fighter, corpseFrame, 20);
        place(
          replacement,
          replacementFrame,
          940 - replacementFrame.width * scale,
        );
        return true;
      },
      {
        corpseIndex,
        seat: staged.seat,
        corpseFrame: finalFrame,
        replacementFrame,
      },
    ),
  ).toBe(true);

  // The frozen simulation cannot move the story camera during staging. Wait
  // until rendering catches up and both complete display bounds fit the view.
  const inFrame = (body: { left: number; right: number }) =>
    body.left >= 0 && body.right <= 960;
  await expect
    .poll(
      async () => {
        const debug = await readChaos();
        const corpse = debug?.corpses[corpseIndex];
        const replacement = debug?.fighters[staged.seat];
        return (
          !!corpse && !!replacement && inFrame(corpse) && inFrame(replacement)
        );
      },
      { timeout: 5_000, intervals: [50] },
    )
    .toBe(true);
  const center = (body: { left: number; right: number }) =>
    (body.left + body.right) / 2;
  const visualPositions = (debug: ChaosDebug) => {
    const corpse = debug.corpses[corpseIndex]!;
    const replacement = debug.fighters[Math.round(corpse.seat)]!;
    return {
      corpse: center(corpse),
      replacement: center(replacement),
    };
  };
  // Capture through the same half-size compositor path as the replacement
  // probe; a full-resolution page screenshot is nearest-neighbour
  // downscaled inside bodyScore and can drop the thin body colors.
  const evidenceCapture = await page.context().newCDPSession(page);
  const evidenceFrames: { data: string; width: number; height: number }[] = [];
  const onEvidenceFrame = (frame: {
    data: string;
    metadata: { deviceWidth: number; deviceHeight: number };
    sessionId: number;
  }) => {
    evidenceFrames.push({
      data: frame.data,
      width: frame.metadata.deviceWidth,
      height: frame.metadata.deviceHeight,
    });
    void evidenceCapture
      .send('Page.screencastFrameAck', { sessionId: frame.sessionId })
      .catch(() => {});
  };
  evidenceCapture.on('Page.screencastFrame', onEvidenceFrame);
  await evidenceCapture.send('Page.startScreencast', {
    format: 'png',
    everyNthFrame: 1,
    maxWidth: Math.round(viewport.width / 2),
    maxHeight: Math.round(viewport.height / 2),
    sendLastFrame: true,
  });
  await expect
    .poll(() => evidenceFrames.length, { timeout: 5_000 })
    .toBeGreaterThan(0);
  await evidenceCapture.send('Page.stopScreencast');
  evidenceCapture.off('Page.screencastFrame', onEvidenceFrame);
  await evidenceCapture.detach();
  const visualFrame = evidenceFrames.at(-1);
  if (!visualFrame) throw new Error('missing corpse evidence frame');
  await testInfo.attach('post-refill-corpse-and-replacement.png', {
    body: Buffer.from(visualFrame.data, 'base64'),
    contentType: 'image/png',
  });
  await menu.click();
  await expect(dialog).toBeVisible();
  const visualChaos = await readChaos();
  if (!visualChaos) throw new Error('missing CHAOS debug state');
  const finalCount = await enemiesLeft(page);
  const positions = visualPositions(visualChaos);
  const finalCorpseBody = visualChaos.corpses[corpseIndex]!;
  const finalReplacementBody =
    visualChaos.fighters[Math.round(finalCorpseBody.seat)]!;
  expect(
    inFrame(finalCorpseBody) && inFrame(finalReplacementBody),
    `corpse/replacement camera positions: ${JSON.stringify(positions)}`,
  ).toBe(true);
  console.log(
    `corpse visual state: positions=${JSON.stringify(positions)}; corpse=${JSON.stringify(visualChaos.corpses[corpseIndex])}; seat=${JSON.stringify(visualChaos.fighters[Math.round(visualChaos.corpses[corpseIndex]!.seat)])}; corpses=${JSON.stringify(visualChaos.corpses)}`,
  );
  const sweptCorpseSeat = Math.round(visualChaos.corpses[corpseIndex]!.seat);
  const replacementState = visualChaos.fighters[sweptCorpseSeat];
  expect(
    replacementState?.present &&
      !replacementState.downed &&
      inFrame(finalReplacementBody),
    `active replacement visible in evidence frame: ${JSON.stringify(replacementState)} at ${positions.replacement}`,
  ).toBe(true);

  const corpseBody = await bodyScore(
    matcher,
    visualFrame,
    box,
    corpseTemplates,
  );
  await corpseTemplates.dispose();
  const replacementBody = await bodyScore(
    matcher,
    visualFrame,
    box,
    replacementTemplates,
  );
  await replacementTemplates.dispose();
  const sweptCorpse = visualChaos.corpses[corpseIndex]!;
  expect(
    sweptCorpse.texture &&
      sweptCorpse.visible &&
      !sweptCorpse.sourcePackResident,
    `corpse texture after its source pack sweep: ${JSON.stringify(sweptCorpse)}`,
  ).toBe(true);
  expect(sweptCorpse.action).toBe('koLand');
  expect(
    corpseBody.score,
    `rendered ${victimCorpse.who} corpse probe: ${JSON.stringify(corpseBody)}`,
  ).toBeGreaterThanOrEqual(0.7);
  expect(
    replacementBody.score,
    `rendered ${staged.replacementWho} replacement probe: ${JSON.stringify(replacementBody)}`,
  ).toBeGreaterThanOrEqual(0.7);
  await templates.dispose();
  await matcher.close();
  console.log(
    `rendered ${delayedWho}: ${JSON.stringify(body)}; frames: ${frameCount}; bytes: ${bytes}; later pair heads: ${laterPairHeads.join(', ')}; enemies: ${finalCount}`,
  );
  expect(finalCount).toBeLessThanOrEqual(pausedCount);
  expect(await enemiesLeft(page)).toBe(finalCount);
  expect(errors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(textureConsoleErrors).toEqual([]);
});
