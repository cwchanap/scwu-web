import { readFileSync } from 'node:fs';
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';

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
    if (!match || match.fighters.length < 36) return null;
    const [, first, next] = match.fighters;
    return {
      ticks: match.roundTicks,
      fightTick: match.fightTick,
      first: first.who,
      next: next.who,
      nextPresent: next.present,
    };
  });

test('CHAOS keeps fighting while a reinforcement pack is held', async ({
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
  const bosses = new Set(['zenka', 'alpha', 'shinz', 'dora']);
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
      if (who && !held && !bosses.has(who)) {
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
    await expect(health).toContainText('Enemies left: 34');
    await expect.poll(() => held).not.toBe('');
    await expect
      .poll(async () => {
        const battle = await readBattle(page);
        return !!battle && battle.ticks > battle.fightTick;
      })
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
    await expect(health).toContainText(/Enemies left: 3[0-3]/);
    const afterKo = (await readBattle(page))!;
    await expect
      .poll(async () => (await readBattle(page))?.ticks ?? 0)
      .toBeGreaterThan(afterKo.ticks + 150);
    expect((await readBattle(page))?.nextPresent).toBe(false);

    release();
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
