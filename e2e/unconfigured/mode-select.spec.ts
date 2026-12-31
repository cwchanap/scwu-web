import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { bytesOf, parsePack } from '../../src/game/packData';
import { settleFrames } from '../pad';
import {
  expectArenaReady,
  formatGameStatus,
  pressKey,
  readGameStatus,
  skipDemoToBattle,
  waitForStatus,
} from '../training';

// The quick mode select (HPA-765): SINGLE's story pick opens the authored
// two-step selector — STORY/B.R. sign boards, then the mode's routes — and a
// confirmed route starts in the original's demos and battles. A boss's STORY
// sign still confirms on that first step, starting her story; her B.R. now
// opens the route step too (HPA-1251), three boards — ANOTHER, CHAOS,
// LONG — where a regular fighter's offers four, CHAOS third and LONG behind it.
// The boards
// draw only on the canvas, so beyond the DOM health/pad signals this spec
// samples scene pixels: a sign board's region is white-bright when lit
// (full alpha), far dimmer when tinted, and the route step's small
// header sign lights a band that is plain dim backdrop on the mode step.
// Independent of Google auth — the unconfigured bundle is used.
test.use({ hasTouch: true });

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
// The inner — always opaque — area of each sign's drawn box in the 960×720
// scene's pixels (select.ts signRow/HEADER_SPOT at any pick's scale):
// the mode step's two boards keep HPA-765's 300/660 spots at 0.8×/0.85×
// hanging at top 250, a two-board STORY route step the same spots at top
// 285, a boss B.R. route step's three boards centred 240/480/720 there,
// and a regular B.R. route step's four boards spread their centres
// 210/390/570/750 at ≈0.37×/≈0.42× (HPA-770) — so the third board is
// CHAOS and the fourth LONG. The mode's smaller header sits at
// (414..546, 40..144).
const MODE_LEFT: Rect = { x: 160, y: 320, w: 180, h: 140 };
const MODE_RIGHT: Rect = { x: 620, y: 320, w: 180, h: 140 };
const ROUTE_LEFT: Rect = { x: 160, y: 390, w: 180, h: 130 };
const ROUTE_RIGHT: Rect = { x: 620, y: 390, w: 180, h: 130 };
const B4_ZERO: Rect = { x: 145, y: 310, w: 130, h: 80 };
const B4_ANOTHER: Rect = { x: 325, y: 310, w: 130, h: 80 };
const B4_CHAOS: Rect = { x: 505, y: 310, w: 130, h: 80 };
const B4_LONG: Rect = { x: 685, y: 310, w: 130, h: 80 };
const HEADER: Rect = { x: 440, y: 65, w: 80, h: 65 };
// The CHAOS counter's canvas tag: centred at (480, 156) under the timer,
// below DELTA's shards (hud.ts). Strict gold pixels in this band
// are the rendered text, not the sr-only status.
const ENEMIES_TAG: Rect = { x: 390, y: 140, w: 180, h: 32 };
// The full bobbing bounds of KGT action 84's 29×26 image 170.
const ROW4: Record<'a' | 'b' | 'c' | 'd', Rect> = {
  a: { x: 162, y: 218, w: 56, h: 55 },
  b: { x: 342, y: 218, w: 56, h: 55 },
  c: { x: 522, y: 218, w: 56, h: 55 },
  d: { x: 702, y: 218, w: 56, h: 55 },
};
const ROW3: Record<'a' | 'b' | 'c', Rect> = {
  a: { x: 192, y: 218, w: 56, h: 55 },
  b: { x: 432, y: 218, w: 56, h: 55 },
  c: { x: 672, y: 218, w: 56, h: 55 },
};
const B3_ANOTHER: Rect = { x: 175, y: 310, w: 130, h: 80 };
const B3_CHAOS: Rect = { x: 415, y: 310, w: 130, h: 80 };
const B3_LONG: Rect = { x: 655, y: 310, w: 130, h: 80 };
// The LONG partner's trace on the fight's canvas: his story life bar
// (Match.lifeBars — the seat's 0x1 flag, owner 26 Nov 2026), a pure-green
// strip under his feet that no hostile draws (the Enemy HP bars option is
// off) and no selector or demo screen shows. At the opening he stands on
// the floor, so the strip rides the row at scene y ≈ 637–650; the band
// spans the whole width, since the intro's camera moves it sideways. The
// boss route seats no partner, so its band stays clear.
const BAR: Rect = { x: 0, y: 625, w: 960, h: 40 };
// The share of the band's pixels the full bar covers is ≈ 0.023; a capture
// counts as showing it above a quarter of that.
const BAR_SEEN = 0.005;
const nativeStats = (who: string) =>
  JSON.parse(
    readFileSync(
      `src/game/generated/${who === 'ryuko' ? 'assets' : who}.json`,
      'utf8',
    ),
  ) as { life: number };
// A board lighting means a whole screen chain ran — several opens and the
// picked select's hundred-tick wait — so the pixel polls share the slack
// the route check already gives confirmRoute, not the five-second default.
const VIEW = { timeout: 15_000 };

// Every case opens its own fresh page — the selector's remembered mode is
// the default STORY and the select cursor starts on Ryuko's cell — over
// this shared boot wait, DOM signals and canvas pixel probes. boot()
// re-runs the wait after a reload, which drops the session's selector
// memory and cursor for a second boss on the same page.
const openArena = async (page: Page, path = '/') => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  const canvas = page.locator('.arena canvas');
  const menu = page.getByRole('button', { name: 'Menu' });
  let cursor = '';
  const boot = async () => {
    const bootPack = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.endsWith('/packs/boot.bin'),
      { timeout: 60_000 },
    );
    await page.goto(path);
    const response = await bootPack;
    expect(response.ok()).toBe(true);
    const pack = parsePack(Uint8Array.from(await response.body()).buffer);
    const glyph = pack.images['ui-170'];
    if (!glyph) throw new Error('boot pack lacks the ui-170 cursor');
    cursor = Buffer.from(bytesOf(pack, glyph)).toString('base64');
    await expectArenaReady(page);
  };
  await boot();
  // While a select screen is up the pad is the eight select controls —
  // the four directions and the four palette-picking buttons (HPA-765
  // review); a battle shows the fighter's own (Ryuko has more).
  const pad = page.locator('.touch-controls button');
  const player = page.getByLabel('Player health');
  const opponent = page.getByLabel('Opponent health');
  const health = page.locator('[aria-label="Match health"]');

  // Presses 90 ms apart: keys landing on one 10 ms tick merge, so each key
  // gets ticks of its own (training.ts's pressKey).
  const press = async (key: string) => pressKey(page, key);

  // Bounded readable-status wait for a screen (and its highlighted
  // choice, when a ModeSelect is up); failures name the last status.
  const shown = async (screen: string, choice?: string) => {
    const status = await waitForStatus(
      page,
      (st) =>
        st.screen === screen &&
        (choice === undefined || st.choice === choice) &&
        st.loading === false,
      30_000,
      `never showed ${screen}${choice ? ` / ${choice}` : ''}`,
    );
    // The character select reports from open(), before tick 1 rests its
    // cursor: settle two frames so the next press chooses, not rests.
    if (screen === 'character select') await settleFrames(page);
    return status;
  };

  // Mean r/g/b/luminance of a scene-pixel rect, sampled from a composited
  // screenshot — canvas.toDataURL is blank for this WebGL context, but the
  // page screenshot composites it (device pixels: scale by the ratio).
  // An optional clip (one rect covering all given ones) composites only
  // that region — the ally watch uses it to fit many more samples into
  // the fight's first second under runner load.
  const sample = async (rects: Record<string, Rect>, clip?: Rect) => {
    const box = await canvas.boundingBox();
    if (!box) throw new Error('mode-select canvas is not visible');
    const shot = clip
      ? await page.screenshot({
          clip: {
            x: box.x + (clip.x / 960) * box.width,
            y: box.y + (clip.y / 720) * box.height,
            width: (clip.w / 960) * box.width,
            height: (clip.h / 720) * box.height,
          },
        })
      : await page.screenshot();
    // Where the image starts, in page CSS pixels (0 for a full capture,
    // the clip's own corner otherwise) — rect positions subtract it.
    const origin = clip
      ? {
          x: box.x + (clip.x / 960) * box.width,
          y: box.y + (clip.y / 720) * box.height,
        }
      : { x: 0, y: 0 };
    return page.evaluate(
      async ({ data, rects, box, origin, ratio }) => {
        const img = new Image();
        img.src = data;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        if (!ctx) throw new Error('screen canvas is unavailable');
        ctx.drawImage(img, 0, 0);
        const out: Record<
          string,
          {
            r: number;
            g: number;
            b: number;
            lum: number;
            blue: number;
            red: number;
            gold: number;
          }
        > = {};
        for (const [name, rect] of Object.entries(rects)) {
          const x = Math.round(
            (box.x + (rect.x / 960) * box.width - origin.x) * ratio,
          );
          const y = Math.round(
            (box.y + (rect.y / 720) * box.height - origin.y) * ratio,
          );
          const w = Math.max(1, Math.round((rect.w / 960) * box.width * ratio));
          const h = Math.max(
            1,
            Math.round((rect.h / 720) * box.height * ratio),
          );
          const d = ctx.getImageData(x, y, w, h).data;
          let r = 0,
            g = 0,
            b = 0,
            blue = 0,
            red = 0,
            gold = 0;
          for (let i = 0; i < d.length; i += 4) {
            r += d[i];
            g += d[i + 1];
            b += d[i + 2];
            if (d[i + 2] - d[i] > 40) blue++;
            if (d[i] > 180 && d[i + 1] < 80 && d[i + 2] < 80) red++;
            // hud.ts's authored tag fill is #ffd24a; the count is of
            // pixels, not a share, because the text strokes occupy a small
            // fixed band. Antialiasing still leaves many exact-fill pixels.
            if (
              d[i] > 240 &&
              d[i + 1] > 180 &&
              d[i + 1] < 230 &&
              d[i + 2] < 120
            )
              gold++;
          }
          const n = d.length / 4;
          out[name] = {
            r: r / n,
            g: g / n,
            b: b / n,
            lum: (r + g + b) / (3 * n),
            blue: blue / n,
            red: red / n,
            gold,
          };
        }
        return out;
      },
      {
        data: 'data:image/png;base64,' + shot.toString('base64'),
        rects,
        box,
        origin,
        ratio: await page.evaluate(() => devicePixelRatio),
      },
    );
  };
  const lum = async (name: string, rect: Rect) =>
    (await sample({ [name]: rect }))[name].lum;
  const redShare = async (name: string, rect: Rect) =>
    (await sample({ [name]: rect }))[name].red;
  const counterGold = async () => (await sample({ tag: ENEMIES_TAG })).tag.gold;
  // lit minus dim luminance across the two boards, in one screenshot.
  const boards = async (left: Rect, right: Rect) => {
    const s = await sample({ left, right });
    return s.left.lum - s.right.lum;
  };
  // Match opaque pixels of the actual cursor glyph, not backdrop brightness.
  const routeCursorOver = async (bands: Record<string, Rect>, pick: string) => {
    const box = await canvas.boundingBox();
    if (!box) throw new Error('mode-select canvas is not visible');
    const shot = await page.screenshot();
    return page.evaluate(
      async ({ data, glyph, box, bounds, ratio }) => {
        const image = async (src: string) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          return img;
        };
        const screen = await image('data:image/png;base64,' + data);
        const raw = await image('data:image/png;base64,' + glyph);
        const c = document.createElement('canvas');
        c.width = screen.width;
        c.height = screen.height;
        const ctx = c.getContext('2d');
        if (!ctx) throw new Error('screen canvas is unavailable');
        ctx.drawImage(screen, 0, 0);
        const x = Math.round((box.x + (bounds.x / 960) * box.width) * ratio);
        const y = Math.round((box.y + (bounds.y / 720) * box.height) * ratio);
        const w = Math.round((bounds.w / 960) * box.width * ratio);
        const h = Math.round((bounds.h / 720) * box.height * ratio);
        const pixels = ctx.getImageData(x, y, w, h).data;
        const template = document.createElement('canvas');
        template.width = Math.round((raw.width / 640) * box.width * ratio);
        template.height = Math.round((raw.height / 640) * box.width * ratio);
        const t = template.getContext('2d');
        if (!t) throw new Error('cursor template canvas is unavailable');
        t.imageSmoothingEnabled = false;
        t.drawImage(raw, 0, 0, template.width, template.height);
        const ink = t.getImageData(0, 0, template.width, template.height).data;
        let best = 0;
        for (let oy = 0; oy <= h - template.height; oy++)
          for (let ox = 0; ox <= w - template.width; ox++) {
            let hits = 0;
            let total = 0;
            for (let ty = 1; ty < template.height - 1; ty += 2)
              for (let tx = 1; tx < template.width - 1; tx += 2) {
                const ti = (ty * template.width + tx) * 4;
                if (ink[ti + 3] !== 255) continue;
                const si = ((oy + ty) * w + ox + tx) * 4;
                total++;
                if (
                  Math.abs(ink[ti] - pixels[si]) < 20 &&
                  Math.abs(ink[ti + 1] - pixels[si + 1]) < 20 &&
                  Math.abs(ink[ti + 2] - pixels[si + 2]) < 20
                )
                  hits++;
              }
            if (total) best = Math.max(best, (100 * hits) / total);
          }
        return best;
      },
      {
        data: shot.toString('base64'),
        glyph: cursor,
        box,
        bounds: bands[pick],
        ratio: await page.evaluate(() => devicePixelRatio),
      },
    );
  };
  const cursorOver = (side: 'l' | 'r') =>
    routeCursorOver(
      {
        l: { x: 252, y: 183, w: 56, h: 55 },
        r: { x: 612, y: 183, w: 56, h: 55 },
      },
      side,
    );

  // A canvas tap at a 960×720 game point — the same conversion Phaser's
  // Scale.FIT applies to a real touch. Callers observe the resulting board.
  const tap = async (gx: number, gy: number) => {
    const box = (await canvas.boundingBox())!;
    await page.touchscreen.tap(
      box.x + (gx / 960) * box.width,
      box.y + (gy / 720) * box.height,
    );
  };

  // A route-confirming key or tap must leave the selector on its own:
  // the readable status drops its Choice the moment ModeSelect is gone,
  // proven with no skip input — a dropped Enter or tap, or an input that
  // only moved the highlight, leaves the Choice up. Otherwise
  // skipToBattle's 'g' could mask the miss. The route's own pack request
  // stays a parallel proof (HPA-1251): a confirmed route starts loading
  // its stage and fighters, while a dropped input queues neither. The
  // generated routes' first battle queues up to fourteen fighter packs
  // over R2 — a load whose decode jams the page, so the status poll's own
  // calls can stall past its window while the battle comes up; the
  // request event reaches the test process with no page round-trip, so
  // the race lets it win from inside a stalled read. A route whose
  // players are all resident queues no pack either, but it begins at
  // once, and the status poll catches it on a next read. Boot and demo
  // packs are not route proof and do not count.
  const confirmRoute = async (send: () => Promise<void>, retry = false) => {
    const loaded = page
      .waitForRequest(
        (req) => /\/packs\/(fighter|stage)-[^/]+\.bin/.test(req.url()),
        {
          timeout: 30_000,
        },
      )
      // A route whose players are all resident fires no request: its
      // timeout must not out-race the status poll — only a seen pack cuts
      // it short, so a rejection stays pending.
      .catch(() => new Promise<never>(() => {}));
    // Bounded async confirmation: every send (retries included) is
    // awaited before the next status read, so a retry can neither
    // overlap the next send nor the input after this returns, and a
    // failed send rejects here instead of vanishing. Retries fire
    // only while confirmation is unobserved and the selector still
    // shows with nothing loading — once loading starts or the Choice
    // drops, the loop only polls for the exit.
    let done = false;
    let inFlight: Promise<void> | null = null;
    const sendTracked = async () => {
      const pending = send();
      inFlight = pending;
      try {
        await pending;
      } finally {
        if (inFlight === pending) inFlight = null;
      }
    };
    const confirmation = (async () => {
      await sendTracked();
      const deadline = Date.now() + 30_000;
      let last = await readGameStatus(page);
      while (!done && Date.now() < deadline) {
        if (last.choice === undefined) return;
        const retryNow =
          retry &&
          last.loading === false &&
          (last.screen === 'mode select' || last.screen === 'route select');
        if (retryNow) await sendTracked();
        if (done) return;
        await page.waitForTimeout(100);
        if (done) return;
        last = await readGameStatus(page);
      }
      if (!done)
        throw new Error(
          `route confirm never left the selector (last: ${formatGameStatus(last)})`,
        );
    })();
    // The race below still receives a rejection; this only keeps a
    // failure that lands after the shortcut won from going unhandled.
    confirmation.catch(() => {});
    // The network shortcut still wins from inside a stalled status
    // read; it only returns once any in-flight send has settled, so
    // no retry is left running behind the caller's next input.
    const shortcut = loaded.then(async () => {
      done = true;
      await inFlight;
    });
    try {
      await Promise.race([confirmation, shortcut]);
    } finally {
      done = true;
    }
  };
  // A boss's STORY confirm starts her story itself, so the route step's
  // small header sign must never light. The band is read dark before the
  // confirm and stays guarded on every poll while the readable status
  // still shows a ModeSelect. Header and left board share one screenshot, so
  // the demo opening between the status and pixel reads cannot false-fail; a
  // buggy route step lights the band and holds its own boards lit over the
  // left one's spot, so it fails the check without reaching the exit.
  // Demo-skip presses wait for the Choice to drop — the selector's own exit
  // signal.
  const confirmDirect = async (send: () => Promise<void>) => {
    expect(await lum('h', HEADER), 'boss header before confirm').toBeLessThan(
      160,
    );
    const deadline = Date.now() + 120_000;
    let demoLoaded = false;
    const onResponse = (res: { url(): string; ok(): boolean }) => {
      if (res.url().includes('demo-3.bin') && res.ok()) demoLoaded = true;
    };
    page.on('response', onResponse);
    try {
      await send();
      let exited = false;
      while (Date.now() < deadline) {
        const st = await readGameStatus(page);
        expect(st.screen, 'boss STORY never opened the route step').not.toBe(
          'route select',
        );
        if (demoLoaded || st.choice === undefined) {
          exited = true;
          break;
        }
        const s = await sample({ h: HEADER, l: MODE_LEFT });
        if (demoLoaded || s.l.lum <= 170) {
          exited = true;
          break;
        }
        expect(s.h.lum, 'boss header while the mode boards draw').toBeLessThan(
          160,
        );
        await page.waitForTimeout(150);
      }
      expect(exited, 'mode boards leave after a boss STORY confirm').toBe(true);
      await expect
        .poll(() => lum('l', MODE_LEFT), VIEW)
        .toBeLessThanOrEqual(170);
    } finally {
      page.off('response', onResponse);
    }
  };
  // The tail of the partner capture: from before the confirm through the
  // route's opening demo, skipToBattle and the opening window. Page
  // screenshots are serialized behind the route's pack decode and can miss
  // the opening outright under runner load, so the watch instead listens
  // to the compositor's CDP screencast and decodes its frames after the
  // fact. Before the battle pad flips, the ring keeps the last 15 seconds
  // (sampled at every other frame) so even a multi-second pad-detection lag
  // keeps the opening; once the flip is marked, eviction pauses until the
  // required post-flip frames arrive.
  const watchAlly = async () => {
    const frames: { t: number; bar: number }[] = [];
    const shots: {
      t: number;
      data: string;
      width: number;
      height: number;
    }[] = [];
    let frozen = false;
    // Each frame carries its ms from the watch's start, so a failure dump
    // reads the capture's own timeline against the flip the body marks:
    // an opening the watch never reached shows as a gap, not a missing
    // ally.
    const t0 = Date.now();
    const cdp = await page.context().newCDPSession(page);
    cdp.on('Page.screencastFrame', (frame) => {
      const t = Date.now() - t0;
      shots.push({
        t,
        data: frame.data,
        width: frame.metadata.deviceWidth,
        height: frame.metadata.deviceHeight,
      });
      if (!frozen)
        while (shots.length && t - shots[0]!.t > 15_000) shots.shift();
      void cdp
        .send('Page.screencastFrameAck', { sessionId: frame.sessionId })
        .catch(() => {});
    });
    await cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 80,
      maxWidth: 800,
      maxHeight: 450,
      everyNthFrame: 2,
      sendLastFrame: true,
    });
    const measure = async () => {
      const batch = shots.splice(0);
      if (!batch.length) return;
      const box = await canvas.boundingBox();
      if (!box) return;
      const measured = await page.evaluate(
        async ({ shots, rect, box }) => {
          const out: { t: number; bar: number }[] = [];
          for (const shot of shots) {
            const img = new Image();
            img.src = 'data:image/jpeg;base64,' + shot.data;
            await img.decode();
            const c = document.createElement('canvas');
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            const ctx = c.getContext('2d')!;
            ctx.drawImage(img, 0, 0);
            const scaleX = img.naturalWidth / shot.width;
            const scaleY = img.naturalHeight / shot.height;
            const band = (rect: Rect) => {
              const x = Math.round(
                (box.x + (rect.x / 960) * box.width) * scaleX,
              );
              const y = Math.round(
                (box.y + (rect.y / 720) * box.height) * scaleY,
              );
              const w = Math.max(
                1,
                Math.round((rect.w / 960) * box.width * scaleX),
              );
              const h = Math.max(
                1,
                Math.round((rect.h / 720) * box.height * scaleY),
              );
              // The bar's pure green (0x00ff00), with JPEG slack.
              const d = ctx.getImageData(x, y, w, h).data;
              let green = 0;
              for (let i = 0; i < d.length; i += 4)
                if (d[i + 1] > 180 && d[i] < 90 && d[i + 2] < 90) green++;
              return green / (d.length / 4);
            };
            out.push({ t: shot.t, bar: band(rect) });
          }
          return out;
        },
        { shots: batch, rect: BAR, box },
      );
      frames.push(...measured);
    };
    return {
      frames,
      markFlip: () => {
        frozen = true;
        return Date.now() - t0;
      },
      waitForBar: async (flip: number) => {
        await expect
          .poll(
            async () => {
              await measure();
              return frames.some((f) => f.t >= flip && f.bar > BAR_SEEN);
            },
            { timeout: 20_000 },
          )
          .toBe(true);
      },
      waitForFrames: async (flip: number, count: number) => {
        await expect
          .poll(() => shots.filter((f) => f.t >= flip).length, {
            timeout: 20_000,
          })
          .toBeGreaterThanOrEqual(count);
      },
      stop: async () => {
        await cdp.send('Page.stopScreencast').catch(() => {});
        await cdp.detach().catch(() => {});
        await measure();
      },
    };
  };

  // A route's opening demo skips on a fresh button once armed; keep
  // pressing until the battle's own pad shows (training.ts). The window
  // must outlast the whole load — confirmRoute can return at the first
  // pack request, and the scene drops every key sent before it finishes.
  const skipToBattle = async () => skipDemoToBattle(page);

  // From a live story battle back to the selector: Menu's Character select
  // opens the VS form, Escape the title, then SINGLE → the pick again.
  const backToModeSelect = async () => {
    await menu.click();
    const dialog = page.getByRole('dialog', { name: 'Menu' });
    // The Opponent stepper is fixed in Story (HPA-1220): it shows Story
    // mode with both step buttons disabled, and cannot be stepped away.
    await expect(dialog.locator('.oppvalue')).toHaveText('Story mode');
    await expect(
      dialog.getByRole('button', { name: 'Next opponent' }),
    ).toBeDisabled();
    await expect(
      dialog.getByRole('button', { name: 'Previous opponent' }),
    ).toBeDisabled();
    await dialog
      .getByRole('button', { name: 'Character select', exact: true })
      .click();
    await expect(dialog).toBeHidden();
    await press('Escape');
    await press('g');
    await press('g');
    await press('g');
    await shown('mode select');
  };

  return {
    errors,
    boot,
    menu,
    pad,
    player,
    opponent,
    health,
    press,
    sample,
    lum,
    redShare,
    counterGold,
    boards,
    cursorOver,
    routeCursorOver,
    tap,
    confirmRoute,
    confirmDirect,
    shown,
    skipToBattle,
    backToModeSelect,
    watchAlly,
  };
};

test('mode select: two-step routes by keyboard, Enter, Escape and taps', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const {
    errors,
    pad,
    player,
    opponent,
    health,
    press,
    lum,
    boards,
    tap,
    confirmRoute,
    shown,
    skipToBattle,
    backToModeSelect,
  } = await openArena(page);

  // SINGLE → Ryuko: T2's press, the menu's SINGLE and the 1P cursor's own
  // cell open the selector, STORY MODE lit and B.R. MODE dimmed.
  await press('g');
  await press('g');
  await press('g');
  await shown('mode select', 'story');
  await expect.poll(() => lum('l', MODE_LEFT), VIEW).toBeGreaterThan(170);
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(40);
  // The select pad keeps every button the screens' word reads: each of
  // G/H/K/J picks its palette on the character select, not just G
  // confirming (HPA-765 review).
  await expect(pad).toHaveCount(8);
  for (const name of ['Punch', 'Kick', 'Hit Up', 'Throw'])
    await expect(
      page.locator('.touch-controls').getByRole('button', { name }),
    ).toBeVisible();

  // Escape on the mode step returns to the select screen; picking again
  // reopens the selector the same way. A failed Escape would leave the
  // selector up — the 'g' would confirm STORY and the next checks would
  // meet a lit header and, later, ROUTE 1's battle (500, not 200/470).
  await press('Escape');
  await shown('character select');
  await press('g');
  await shown('mode select', 'story');
  await expect.poll(() => lum('l', MODE_LEFT), VIEW).toBeGreaterThan(170);
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(40);

  // Enter confirms STORY MODE; the route step heads its boards with the
  // mode's small sign, lighting a band the mode step leaves dark.
  await press('Enter');
  await shown('route select', 'story-easy');
  await expect.poll(() => lum('h', HEADER), VIEW).toBeGreaterThan(160);
  await press('d');
  await shown('route select', 'story-hard');
  await expect
    .poll(() => boards(ROUTE_RIGHT, ROUTE_LEFT), VIEW)
    .toBeGreaterThan(30);

  // Escape on the route step comes back to the modes — STORY lit again —
  // and the pick flips to B.R. MODE. If the Escape had done nothing the
  // same keys would land ROUTE 1's battle (500), not B.R. ZERO's (200).
  await press('Escape');
  await shown('mode select', 'story');
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(30);
  await press('d');
  await shown('mode select', 'br');
  await expect
    .poll(() => boards(MODE_RIGHT, MODE_LEFT), VIEW)
    .toBeGreaterThan(30);
  await press('Enter');
  await shown('route select', 'br-zero');
  await expect.poll(() => lum('h', HEADER), VIEW).toBeGreaterThan(160);
  // B.R.'s routes rest on ZERO, ANOTHER dimmed.
  await confirmRoute(() => press('Enter'));
  await skipToBattle();
  // B.R. ZERO's opening brawl seats ZAKU first (200) and runs untimed.
  await expect(player).toHaveAttribute('aria-valuemax', '510');
  await expect(opponent).toHaveAttribute('aria-valuemax', '200', {
    timeout: 30_000,
  });
  await expect(health).toContainText('Time: Unlimited');

  // Session memory: the selector reopens on the last mode, B.R. lit —
  // and a B.R. remembered while STORY's route still defaults to ROUTE 1.
  await backToModeSelect();
  await shown('mode select', 'br');
  await expect
    .poll(() => boards(MODE_RIGHT, MODE_LEFT), VIEW)
    .toBeGreaterThan(30);
  // Back to STORY; ROUTE 2 (Hard) reaches the Sakuya duel (470), a timed
  // battle — a lapsed memory would land ROUTE 1's KAY duel (500) instead.
  await press('a');
  await shown('mode select', 'story');
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(30);
  await press('Enter');
  await shown('route select', 'story-easy');
  await expect.poll(() => lum('h', HEADER), VIEW).toBeGreaterThan(160);
  await press('d');
  await shown('route select', 'story-hard');
  await expect
    .poll(() => boards(ROUTE_RIGHT, ROUTE_LEFT), VIEW)
    .toBeGreaterThan(30);
  await confirmRoute(() => press('Enter'));
  await skipToBattle();
  await expect(player).toHaveAttribute('aria-valuemax', '510');
  await expect(opponent).toHaveAttribute('aria-valuemax', '470', {
    timeout: 30_000,
  });
  await expect(health).toContainText(/Time: \d/);

  // Direct canvas taps: a tap in the boards' gap is ignored, a tap on a
  // sign picks and confirms it like a button — B.R. then B.R. ANOTHER.
  await backToModeSelect();
  await shown('mode select', 'story');
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(30);
  // The gap tap lands ignored, proven before the next tap: STORY stays
  // lit over dimmed B.R. and no route header lights — a mistaken pick or
  // confirm would have flipped the boards or lit the header band.
  await tap(480, 394);
  // A no-change assertion must read a frame rendered after the tap, not
  // the still-visible frame from before Phaser handled the pointer.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error('no post-tap frame')),
          10_000,
        );
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            clearTimeout(timeout);
            resolve();
          }),
        );
      }),
  );
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(30);
  expect(await lum('h', HEADER)).toBeLessThan(160);
  // And the readable status agrees: still the mode step, STORY picked.
  expect((await readGameStatus(page)).choice).toBe('story');
  await tap(720, 300);
  await shown('route select', 'br-zero');
  await expect.poll(() => lum('h', HEADER), VIEW).toBeGreaterThan(160);
  // Four boards now (HPA-770): ANOTHER is the second, its box centred on
  // 390 at top 285 — CHAOS and LONG stand behind it.
  await confirmRoute(() => tap(390, 350), true);
  await skipToBattle();
  // B.R. ANOTHER's brawl seats G SUNEO first (500) out of the approved
  // lineup table, also untimed.
  await expect(player).toHaveAttribute('aria-valuemax', '510');
  await expect(opponent).toHaveAttribute('aria-valuemax', '500', {
    timeout: 30_000,
  });
  await expect(health).toContainText('Time: Unlimited');

  expect(errors).toEqual([]);
});

// CHAOS is the regular step's third sign (HPA-770). Its confirm — before
// any skip input — loads demo 23 alone: the red DANGER!! HERE COMES NEW
// CHALLENGER screen, no dialogue or boss-roll demo. The battle then opens
// on Summer Shore (seed 10), formerly exclusive to LONG, with its own
// theme. The canvas and accessible status both count 49 enemies for Ryuko.
test('regular B.R.: the third CHAOS sign enters demo 23 and Summer Shore with its theme and counter', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const {
    errors,
    player,
    health,
    press,
    lum,
    redShare,
    counterGold,
    boards,
    routeCursorOver,
    tap,
    confirmRoute,
    shown,
    skipToBattle,
  } = await openArena(page, '/?seed=10');

  await press('g');
  await press('g');
  await press('g');
  await shown('mode select', 'story');
  await expect.poll(() => lum('l', MODE_LEFT), VIEW).toBeGreaterThan(170);
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(40);
  await press('d');
  await shown('mode select', 'br');
  await expect
    .poll(() => boards(MODE_RIGHT, MODE_LEFT), VIEW)
    .toBeGreaterThan(30);
  await press('Enter');
  await shown('route select', 'br-zero');
  await expect.poll(() => lum('h', HEADER), VIEW).toBeGreaterThan(160);
  await press('d');
  await shown('route select', 'br-another');
  await expect
    .poll(() => boards(B4_ANOTHER, B4_CHAOS), VIEW)
    .toBeGreaterThan(30);
  await expect.poll(() => routeCursorOver(ROW4, 'b'), VIEW).toBeGreaterThan(70);
  expect(await routeCursorOver(ROW4, 'c')).toBeLessThan(70);

  const demos: string[] = [];
  page.on('request', (request) => {
    const index = /\/packs\/demo-(\d+)\.bin/.exec(request.url())?.[1];
    if (index) demos.push(index);
  });
  const stage = page.waitForResponse('**/packs/stage-beach.bin');
  const theme = page.waitForResponse('**/sounds/beach.mp3');
  const demo23 = page.waitForResponse('**/packs/demo-23.bin', {
    timeout: 30_000,
  });
  await confirmRoute(() => tap(570, 350), true);

  // The confirmation's own screen, before the first skip key: demo 23's
  // strict red DANGER frame. No other story-demo pack may load in between.
  await demo23;
  await expect
    .poll(() => redShare('danger', { x: 0, y: 0, w: 960, h: 720 }), VIEW)
    .toBeGreaterThan(0.005);
  expect(demos).toEqual(['23']);

  await skipToBattle();
  expect((await stage).ok()).toBe(true);
  expect((await theme).ok()).toBe(true);
  expect(demos).toEqual(['23']);
  await expect(player).toHaveAttribute('aria-valuemax', '510');
  await expect(health).toContainText('Enemies left: 49', { timeout: 30_000 });
  const chaos = await waitForStatus(
    page,
    (st) =>
      st.screen === 'battle' &&
      st.seats.filter((r) => r.side === 'hostile').length === 49,
    30_000,
    'CHAOS never showed 49 hostile seat rows',
  );
  expect(chaos.seats[0]).toMatchObject({ key: 'ryuko', side: 'player' });
  // CHAOS still seats its prefetched partner: one ally row (Zoma).
  expect(
    chaos.seats.filter((r) => r.side === 'ally').map((r) => r.key),
  ).toEqual(['zoma']);
  await expect.poll(() => counterGold(), VIEW).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

// The regular B.R. route step offers four signs (HPA-770): B.R. ZERO,
// ANOTHER, CHAOS and LONG. The keyboard walk lights each
// board under its arrow, wrapping at both ends, and a tap on LONG's drawn
// box starts the twelve-enemy brawl — the touch route start on the fourth
// sign (the remembered tap then starts ANOTHER). LONG opens on its HERE
// COMES NEW CHALLENGER demo (24); the brawl's first-tick Z-MEGA partner
// draws his story life bar, probed at the fight's first seconds; the DOM
// meters hold the initial fighter and first enemy, with no CHAOS counter.
test('regular B.R.: four signs walk and wrap to a tapped LONG, then a remembered tap to ANOTHER', async ({
  page,
}) => {
  test.setTimeout(300_000);
  // Seed 10 lands LONG on Summer Shore and seats SWW first: the counter
  // check below samples the stage, and Expo Skybridge's lamp arms are gold.
  const {
    errors,
    player,
    opponent,
    health,
    press,
    lum,
    counterGold,
    boards,
    routeCursorOver,
    tap,
    confirmRoute,
    shown,
    skipToBattle,
    backToModeSelect,
    watchAlly,
  } = await openArena(page, '/?seed=10');

  // Title → SINGLE → Ryuko's cell opens the selector; once STORY MODE
  // has drawn (the pick's own closing wait runs first — keys before it
  // are cleared), right to B.R. and Enter opens its four-sign route
  // step, ZERO picked over ANOTHER.
  await press('g');
  await press('g');
  await press('g');
  await shown('mode select', 'story');
  await expect.poll(() => lum('l', MODE_LEFT), VIEW).toBeGreaterThan(170);
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(40);
  await press('d');
  await shown('mode select', 'br');
  await expect
    .poll(() => boards(MODE_RIGHT, MODE_LEFT), VIEW)
    .toBeGreaterThan(30);
  await press('Enter');
  await shown('route select', 'br-zero');
  await expect.poll(() => lum('h', HEADER), VIEW).toBeGreaterThan(160);
  await expect
    .poll(() => boards(B4_ZERO, B4_ANOTHER), VIEW)
    .toBeGreaterThan(30);
  await expect.poll(() => routeCursorOver(ROW4, 'a'), VIEW).toBeGreaterThan(70);

  // Right three times walks ANOTHER, CHAOS then LONG, each board lighting
  // under the arrow as the previous dims; one more right wraps to ZERO
  // and left wraps back to LONG — the row's two ends.
  await press('d');
  await shown('route select', 'br-another');
  await expect
    .poll(() => boards(B4_ANOTHER, B4_ZERO), VIEW)
    .toBeGreaterThan(30);
  await expect.poll(() => routeCursorOver(ROW4, 'b'), VIEW).toBeGreaterThan(70);
  await press('d');
  await shown('route select', 'br-chaos');
  await expect
    .poll(() => boards(B4_CHAOS, B4_ANOTHER), VIEW)
    .toBeGreaterThan(30);
  await expect.poll(() => routeCursorOver(ROW4, 'c'), VIEW).toBeGreaterThan(70);
  await press('d');
  await shown('route select', 'br-long');
  await expect.poll(() => boards(B4_LONG, B4_CHAOS), VIEW).toBeGreaterThan(30);
  await expect.poll(() => routeCursorOver(ROW4, 'd'), VIEW).toBeGreaterThan(70);
  await press('d');
  await shown('route select', 'br-zero');
  await expect.poll(() => boards(B4_ZERO, B4_LONG), VIEW).toBeGreaterThan(30);
  await expect.poll(() => routeCursorOver(ROW4, 'a'), VIEW).toBeGreaterThan(70);
  await press('a');
  await shown('route select', 'br-long');
  await expect.poll(() => boards(B4_LONG, B4_ZERO), VIEW).toBeGreaterThan(30);
  await expect.poll(() => routeCursorOver(ROW4, 'd'), VIEW).toBeGreaterThan(70);

  // LONG confirmed by touch: a tap on its drawn box — the board's
  // centre at 750, the spot the walk's arrow sits over — picks and
  // confirms it like a button. The keyboard confirm of a remembered
  // regular LONG stays in the next test. The twelve-enemy brawl on a
  // stage of the shared B.R. pool: SWW first (460), untimed — Ryuko's 510 bar
  // beside it.
  // The partner's own initial trace: the screencast watch starts before
  // the confirming tap and keeps
  // the demo and the opening however long the pack load and pad flip
  // take. Only the partner's life bar paints the band's pure green, so a
  // missing partner can't fake the probe. No combat loop, no production
  // API.
  const tail = await watchAlly();
  let flip: number;
  try {
    await confirmRoute(() => tap(750, 350));
    const opening = await skipToBattle();
    // The opening snapshot seats both allies: Zoma pending on Ryuko's
    // desperation mark, Z-MEGA in from the first tick. Read it here, at
    // the pad flip, not after the bar capture below: combat has moved
    // on by then, Zoma may have entered too, and a late-entering
    // Z-MEGA would pass unnoticed.
    const openingAllies = opening.seats.filter((r) => r.side === 'ally');
    expect(openingAllies.map((r) => [r.key, r.state])).toEqual([
      ['zoma', 'pending'],
      ['zmega', 'present'],
    ]);
    // skipToBattle returns at the pad flip — the fight's first rendered
    // frame: pause eviction and wait for the partner bar in a captured frame.
    flip = tail.markFlip();
    await tail.waitForBar(flip);
  } finally {
    await tail.stop();
  }
  const seen = tail.frames;
  expect(
    seen.some((f) => f.t >= flip && f.bar > BAR_SEEN),
    `partner bar in ${seen.length} captured frames (tail ms, flip at ${flip}): ${JSON.stringify(seen)}`,
  ).toBe(true);
  await expect(player).toHaveAttribute('aria-valuemax', '510');
  await expect(opponent).toHaveAttribute('aria-valuemax', '460', {
    timeout: 30_000,
  });
  await expect(health).toContainText('Time: Unlimited');
  // LONG is not CHAOS: neither the sr-only status nor the canvas tag
  // announces an enemies-left count.
  await expect(health).not.toContainText('Enemies left:');
  expect(await counterGold()).toBe(0);

  // Session memory: the selector reopens on B.R., whose route step
  // remembers LONG — lit, arrow over it. The reopen rides the pick's
  // closing wait, which clears input, so the wait for it is action-free:
  // the lit B.R. board's own brightness (a character grid never reads
  // that bright — the mode step only) tells the step is up and taking
  // input, and ONE Enter then opens the route step. A tap on the middle
  // board confirms ANOTHER through the same geometry the walk used.
  await backToModeSelect();
  await shown('mode select', 'br');
  await expect.poll(() => lum('r', MODE_RIGHT), VIEW).toBeGreaterThan(170);
  await press('Enter');
  await shown('route select', 'br-long');
  await expect.poll(() => lum('h', HEADER), VIEW).toBeGreaterThan(160);
  await expect.poll(() => boards(B4_LONG, B4_CHAOS), VIEW).toBeGreaterThan(30);
  await expect.poll(() => routeCursorOver(ROW4, 'd'), VIEW).toBeGreaterThan(70);
  await confirmRoute(() => tap(390, 350));
  await skipToBattle();
  // B.R. ANOTHER's brawl seats G SUNEO first (500), also untimed.
  await expect(player).toHaveAttribute('aria-valuemax', '510');
  await expect(opponent).toHaveAttribute('aria-valuemax', '500', {
    timeout: 30_000,
  });
  await expect(health).toContainText('Time: Unlimited');

  expect(errors).toEqual([]);
});

// The seventeenth pair (HPA-1072): SHUWA, on the select screen's seat 42,
// opens the story-mode selector like any regular fighter. His Chii signs
// read his own life (480), so each lands on its own route: B.R. ZERO's
// brawl seats ZAKU first (200), not ANOTHER's, with TOPPA as his partner,
// and ANOTHER then starts his own approved first stage (SOU first).
test('pair 17: SHUWA is picked in story mode, and each B.R. sign reaches its own route', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const {
    errors,
    player,
    opponent,
    health,
    press,
    lum,
    boards,
    confirmRoute,
    shown,
    skipToBattle,
    backToModeSelect,
  } = await openArena(page);

  // Title → SINGLE → the grid: up from Ryuko's cell wraps to the bottom
  // row and two rights reach seat 42, whose pick opens the selector (a
  // seat without a story would refuse it).
  await press('g');
  await press('g');
  await shown('character select');
  for (const key of ['w', 'd', 'd']) await press(key);
  await press('g');
  await shown('mode select', 'story');
  await expect.poll(() => lum('l', MODE_LEFT), VIEW).toBeGreaterThan(170);
  await press('d');
  await shown('mode select', 'br');
  await expect
    .poll(() => boards(MODE_RIGHT, MODE_LEFT), VIEW)
    .toBeGreaterThan(30);
  await press('Enter');
  await shown('route select', 'br-zero');
  await expect.poll(() => lum('h', HEADER), VIEW).toBeGreaterThan(160);
  await confirmRoute(() => press('Enter'));
  await skipToBattle();
  await expect(player).toHaveAttribute('aria-valuemax', '480');
  await expect(opponent).toHaveAttribute('aria-valuemax', '200', {
    timeout: 30_000,
  });
  await expect(health).toContainText('Time: Unlimited');
  const zero = await waitForStatus(
    page,
    (st) => st.screen === 'battle' && st.seats.length > 2,
    30_000,
    'B.R. ZERO never showed its seats',
  );
  expect(zero.seats[0]).toMatchObject({ key: 'shuwa', side: 'player' });
  expect(zero.seats[1]).toMatchObject({ key: 'zaku', side: 'hostile' });
  expect(zero.seats.filter((r) => r.side === 'ally').map((r) => r.key)).toEqual(
    ['toppa'],
  );

  // The selector reopens on B.R. with ZERO remembered; right to ANOTHER.
  await backToModeSelect();
  await shown('mode select', 'br');
  await expect.poll(() => lum('r', MODE_RIGHT), VIEW).toBeGreaterThan(170);
  await press('Enter');
  await shown('route select', 'br-zero');
  await press('d');
  await shown('route select', 'br-another');
  await expect
    .poll(() => boards(B4_ANOTHER, B4_ZERO), VIEW)
    .toBeGreaterThan(30);
  await confirmRoute(() => press('Enter'));
  await skipToBattle();
  await expect(player).toHaveAttribute('aria-valuemax', '480');
  await expect(opponent).toHaveAttribute(
    'aria-valuemax',
    String(nativeStats('sou').life),
    { timeout: 30_000 },
  );
  await expect(health).toContainText('Time: Unlimited');
  const another = await waitForStatus(
    page,
    (st) => st.screen === 'battle' && st.seats.length > 2,
    30_000,
    'B.R. ANOTHER never showed its seats',
  );
  expect(another.seats[0]).toMatchObject({ key: 'shuwa', side: 'player' });
  expect(another.seats[1]).toMatchObject({ key: 'sou', side: 'hostile' });
  expect(
    another.seats.filter((r) => r.side === 'ally').map((r) => r.key),
  ).toEqual(['toppa']);
  expect(errors).toEqual([]);
});

// Remembered routes ride value, not index (HPA-1251): a regular LONG
// remembered on the four-sign step resolves to the boss route step's own
// third board instead of an out-of-range index. Confirming there starts
// the boss's 34-enemy LONG.
test('regular→boss: the remembered LONG lands on the boss route step', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const {
    errors,
    player,
    opponent,
    health,
    press,
    lum,
    boards,
    routeCursorOver,
    tap,
    confirmRoute,
    shown,
    skipToBattle,
    backToModeSelect,
    watchAlly,
  } = await openArena(page, '/?seed=6');

  // Ryuko's B.R. route step: three rights to LONG, Enter starts it —
  // the keyboard confirm (the previous test taps the same sign). The
  // opening pair is SWW and GIGI in seeded entering order, untimed.
  // STORY draws first; the pick's closing wait clears earlier keys.
  await press('g');
  await press('g');
  await press('g');
  await shown('mode select', 'story');
  await expect.poll(() => lum('l', MODE_LEFT), VIEW).toBeGreaterThan(170);
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(40);
  await press('d');
  await shown('mode select', 'br');
  await expect
    .poll(() => boards(MODE_RIGHT, MODE_LEFT), VIEW)
    .toBeGreaterThan(30);
  await press('Enter');
  await shown('route select', 'br-zero');
  await expect.poll(() => lum('h', HEADER), VIEW).toBeGreaterThan(160);
  await press('d');
  await press('d');
  await press('d');
  await shown('route select', 'br-long');
  await expect.poll(() => boards(B4_LONG, B4_CHAOS), VIEW).toBeGreaterThan(30);
  // Seed 6 brings LONG to Z Carrier Deck, formerly exclusive to CHAOS.
  const stage = page.waitForResponse('**/packs/stage-deck.bin');
  const theme = page.waitForResponse('**/sounds/deck.mp3');
  await confirmRoute(() => press('Enter'));
  const regularLong = await skipToBattle();
  expect((await stage).ok()).toBe(true);
  expect((await theme).ok()).toBe(true);
  const openingHostiles = regularLong.seats.filter((r) => r.side === 'hostile');
  expect(
    openingHostiles
      .slice(0, 2)
      .map((r) => r.key)
      .sort(),
  ).toEqual(['gigi', 'sww']);
  await expect(opponent).toHaveAttribute(
    'aria-valuemax',
    String(nativeStats(openingHostiles[0]!.key).life),
    { timeout: 30_000 },
  );

  // Back out and pick ZENKA on the same session — the selector reopens
  // on Ryuko's mode step with B.R. still lit (the remembered mode; the
  // poll also waits out the pick's own hundred-tick closing wait before
  // anything else is pressed); Escape to the grid and walk to ZENKA
  // (cell 6,3), whose pick opens the boss selector on the same session.
  await backToModeSelect();
  await shown('mode select', 'br');
  await expect
    .poll(() => boards(MODE_RIGHT, MODE_LEFT), VIEW)
    .toBeGreaterThan(30);
  await press('Escape');
  await shown('character select');
  for (const key of ['d', 'd', 'd', 'd', 'd', 'd', 's', 's', 's'])
    await press(key);
  await press('g');
  // ZENKA's selector opens on the remembered B.R. — its lit board's own
  // brightness is the action-free readiness check (a character grid never
  // reads that bright, and while it holds the pick's closing wait may
  // still be draining input), so the ONE Enter below always lands on the
  // mode step. Her route step then opens on the remembered LONG.
  await shown('mode select', 'br');
  await expect.poll(() => lum('r', MODE_RIGHT), VIEW).toBeGreaterThan(170);
  await press('Enter');
  await shown('route select', 'br-long');
  await expect.poll(() => lum('h', HEADER), VIEW).toBeGreaterThan(160);
  // The boss step resolves the remembered LONG onto its own third
  // board — lit under the arrow, ANOTHER dimmed beside it.
  await expect
    .poll(() => boards(B3_LONG, B3_ANOTHER), VIEW)
    .toBeGreaterThan(30);
  await expect.poll(() => routeCursorOver(ROW3, 'c'), VIEW).toBeGreaterThan(70);

  // A tap on LONG's drawn box — the right board's centre at 720,
  // the spot the arrow sits over — confirms it: the boss step's touch
  // route start (keyboard confirms CHAOS in ZENKA's boss test; SHIN-Z
  // uses a tap for ANOTHER). ZENKA's LONG brawl seats 34 regular enemies
  // at native stats and is untimed. The opening has no partner bar.
  const tail = await watchAlly();
  let flip: number;
  try {
    await confirmRoute(() => tap(720, 400));
    await skipToBattle();
    flip = tail.markFlip();
    await tail.waitForFrames(flip, 30);
  } finally {
    await tail.stop();
  }
  const opening = tail.frames.filter((f) => f.t >= flip);
  expect(
    opening.length > 0 && opening.every((f) => f.bar <= BAR_SEEN),
    `no partner bar in ${opening.length} opening frames (tail ms, flip at ${flip}): ${JSON.stringify(tail.frames)}`,
  ).toBe(true);
  await expect(player).toHaveAttribute('aria-valuemax', '480');
  // The boss LONG roster from readable status: ZENKA plus 34 scheduled
  // hostile rows, no ally, no CHAOS count — and the opening opponent's
  // meter maximum is her native life (stocks/EN/tough stay in
  // br-another.test.ts, which pins every seat native and tough-free).
  const bossLong = await waitForStatus(
    page,
    (st) => st.screen === 'battle' && st.seats.length === 35,
    30_000,
    'boss LONG never showed 35 seat rows',
  );
  expect(bossLong.seats[0]).toMatchObject({
    key: 'zenka',
    side: 'player',
    state: 'present',
  });
  const hostiles = bossLong.seats.slice(1);
  expect(hostiles).toHaveLength(34);
  expect(hostiles.every((r) => r.side === 'hostile')).toBe(true);
  expect(bossLong.seats.some((r) => r.side === 'ally')).toBe(false);
  expect(bossLong.enemiesLeft).toBeUndefined();
  const exported = nativeStats(hostiles[0].key);
  // Native maximum only: the opening hostile's current HP is
  // time-dependent by the time this read lands, so it proves nothing.
  expect(hostiles[0].maxHp).toBe(exported.life);
  await expect(opponent).toHaveAttribute(
    'aria-valuemax',
    String(exported.life),
    {
      timeout: 30_000,
    },
  );
  await expect(health).toContainText('Time: Unlimited');
  expect(errors).toEqual([]);
});

// The first four bosses (HPA-858) joined the selector with a direct B.R. start;
// HPA-1251 keeps their STORY confirm on the first step — while the
// selector is up after it the route step's header band must stay the mode
// step's dark backdrop, and it is not read once the arena renders — and
// routes her B.R. through the three-sign step like any fighter's.
test('bosses: B.R. MODE opens the three-sign route step, CHAOS starts partnerless without their mirror', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const {
    errors,
    player,
    opponent,
    health,
    press,
    lum,
    boards,
    cursorOver,
    tap,
    confirmRoute,
    shown,
    skipToBattle,
  } = await openArena(page);

  // Title → SINGLE → the grid: six rights and three downs put the cursor
  // on ZENKA (cell 6,3), whose pick opens the selector like any fighter's.
  await press('g');
  await press('g');
  for (const key of ['d', 'd', 'd', 'd', 'd', 'd', 's', 's', 's'])
    await press(key);
  await press('g');
  await shown('mode select', 'story');
  // STORY lit left over the dimmed B.R. board, the 1P cursor over it.
  await expect.poll(() => lum('l', MODE_LEFT), VIEW).toBeGreaterThan(170);
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(40);
  await expect.poll(() => cursorOver('l'), VIEW).toBeGreaterThan(70);

  // A tap on the B.R. sign picks and confirms it, and the confirm opens
  // the boss route step (HPA-1251): three boards — ANOTHER picked,
  // CHAOS and LONG dimmed — under the lit mode header. One right moves
  // to CHAOS; its lit middle board and Enter then confirm it.
  await tap(720, 300);
  await shown('route select', 'boss-br');
  await expect.poll(() => lum('h', HEADER), VIEW).toBeGreaterThan(160);
  await expect
    .poll(() => boards(B3_ANOTHER, B3_LONG), VIEW)
    .toBeGreaterThan(30);
  await press('d');
  await shown('route select', 'br-chaos');
  await expect
    .poll(() => boards(B3_CHAOS, B3_ANOTHER), VIEW)
    .toBeGreaterThan(30);
  await confirmRoute(() => press('Enter'));
  const bossChaos = await skipToBattle();

  // ZENKA's CHAOS seats her and 50 ordinary-life hostiles: all seventeen
  // pairs, the prelude and the other six bosses, with no partner and
  // no ZENKA mirror. The accessible count is the whole remaining lane.
  expect(bossChaos.seats[0]).toMatchObject({
    key: 'zenka',
    side: 'player',
    state: 'present',
  });
  const hostiles = bossChaos.seats.slice(1);
  expect(bossChaos.seats).toHaveLength(51);
  expect(hostiles).toHaveLength(50);
  expect(hostiles.every((r) => r.side === 'hostile')).toBe(true);
  expect(bossChaos.seats.some((r) => r.side === 'ally')).toBe(false);
  expect(hostiles.map((r) => r.key)).not.toContain('zenka');
  for (const boss of ['alpha', 'shinz', 'dora', 'delta', 'fivetimes', 'saiba'])
    expect(hostiles.filter((r) => r.key === boss)).toHaveLength(1);
  for (const [key, hp] of [
    ['saiba', 520],
    ['fivetimes', 400],
    ['delta', 500],
  ] as const)
    expect(hostiles.find((r) => r.key === key)?.maxHp, key).toBe(hp);
  expect(bossChaos.enemiesLeft).toBe(50);
  const exported = nativeStats(hostiles[0].key);
  expect(hostiles[0].maxHp).toBe(exported.life);

  await expect(player).toBeVisible();
  await expect(opponent).toBeVisible();
  await expect(player).toHaveAttribute('aria-valuemax', '480');
  await expect(opponent).toHaveAttribute(
    'aria-valuemax',
    String(exported.life),
    { timeout: 30_000 },
  );
  await expect(health).toContainText('Time: Unlimited');
  expect(errors).toEqual([]);
});

test('bosses: STORY MODE keeps the boss’s own story at native seats', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const {
    errors,
    player,
    opponent,
    health,
    press,
    lum,
    boards,
    cursorOver,
    confirmDirect,
    shown,
    skipToBattle,
  } = await openArena(page);

  // Title → SINGLE → ALPHA (cell 0,4): four downs, then her pick.
  await press('g');
  await press('g');
  for (const key of ['s', 's', 's', 's']) await press(key);
  await press('g');
  await shown('mode select', 'story');
  await expect.poll(() => lum('l', MODE_LEFT), VIEW).toBeGreaterThan(170);
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(40);

  // Set the pick explicitly instead of trusting the fresh-page default —
  // right to B.R., back to STORY, lit again — then Enter confirms. The
  // cursor bob follows each flip; a boss's STORY confirm starts her story
  // itself; skipToBattle then only skips the story's own opening demo.
  await press('d');
  await shown('mode select', 'br');
  await expect
    .poll(() => boards(MODE_RIGHT, MODE_LEFT), VIEW)
    .toBeGreaterThan(30);
  await expect.poll(() => cursorOver('r'), VIEW).toBeGreaterThan(70);
  await press('a');
  await shown('mode select', 'story');
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(30);
  await expect.poll(() => cursorOver('l'), VIEW).toBeGreaterThan(70);
  // confirmDirect proves the selector left for her demo with the route
  // band never lit before skipToBattle sends its first demo-skip press —
  // a buggy route step would still be up with its band lit, and those
  // presses would confirm its default route into the same duel.
  await confirmDirect(() => press('Enter'));
  await skipToBattle();

  // Her own story opens on YO at native 480 — the boss route would seat
  // the drawn stage-1 pairs at twice native — and the duel is timed,
  // where a boss B.R. stage reads Unlimited.
  await expect(player).toHaveAttribute(
    'aria-valuemax',
    String(nativeStats('alpha').life),
  );
  await expect(opponent).toHaveAttribute('aria-valuemax', '480', {
    timeout: 30_000,
  });
  await expect(health).toContainText(/Time: \d/);
  expect(errors).toEqual([]);
});

// The other two bosses take the same automated choices — SHIN-Z's B.R.
// through his three-sign route step to ANOTHER (by tap, the touch route
// start), DoraEmon straight into his own story — each to its expected
// battle HUD.
test('bosses: SHIN-Z routes to B.R. ANOTHER, DoraEmon his own story', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const {
    errors,
    boot,
    player,
    opponent,
    health,
    press,
    lum,
    boards,
    tap,
    confirmDirect,
    confirmRoute,
    shown,
    skipToBattle,
  } = await openArena(page);

  // Title → SINGLE → SHIN-Z, on Z-MEGA's cell (7,3): one left (wrapping),
  // three downs, EX to flip, pick.
  await press('g');
  await press('g');
  for (const key of ['a', 's', 's', 's', 'e']) await press(key);
  await press('g');
  await shown('mode select', 'story');
  await expect.poll(() => lum('l', MODE_LEFT), VIEW).toBeGreaterThan(170);
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(40);

  // B.R. opens his three-sign route step (HPA-1251), then a tap on
  // ANOTHER's drawn box confirms it — the touch route start — and the
  // route's stage 1 seats SHIN-Z native (800) over the drawn pair's
  // first fighter feng at twice her native 470 — 940 — the donor
  // header's time 0 running untimed.
  await tap(720, 300);
  await shown('route select', 'boss-br');
  await expect.poll(() => lum('h', HEADER), VIEW).toBeGreaterThan(160);
  await expect
    .poll(() => boards(B3_ANOTHER, B3_LONG), VIEW)
    .toBeGreaterThan(30);
  await confirmRoute(() => tap(240, 400));
  await skipToBattle();
  await expect(player).toBeVisible();
  await expect(opponent).toBeVisible();
  await expect(player).toHaveAttribute('aria-valuemax', '800');
  await expect(opponent).toHaveAttribute('aria-valuemax', '940', {
    timeout: 30_000,
  });
  await expect(health).toContainText('Time: Unlimited');

  // DoraEmon on a fresh session — the reload drops the first leg's
  // selector memory and cursor with the page load. Title → SINGLE →
  // his cell (5,5): five rights, five downs, pick.
  await boot();
  await press('g');
  await press('g');
  for (const key of ['d', 'd', 'd', 'd', 'd', 's', 's', 's', 's', 's'])
    await press(key);
  await press('g');
  await shown('mode select', 'story');
  await expect.poll(() => lum('l', MODE_LEFT), VIEW).toBeGreaterThan(170);
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(40);

  // Set the pick explicitly instead of trusting the fresh-page default —
  // right to B.R., back to STORY, lit again — then Enter confirms.
  await press('d');
  await shown('mode select', 'br');
  await expect
    .poll(() => boards(MODE_RIGHT, MODE_LEFT), VIEW)
    .toBeGreaterThan(30);
  await press('a');
  await shown('mode select', 'story');
  await expect
    .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
    .toBeGreaterThan(30);

  // STORY confirmed straight to his story's opening demo — the selector
  // proven gone before the demo-skip presses — and his own story opens
  // on GIANT at native 550 over DoraEmon's native 600, timed, where a
  // boss B.R. stage would seat doubles and read Unlimited.
  await confirmDirect(() => press('Enter'));
  await skipToBattle();
  await expect(player).toHaveAttribute('aria-valuemax', '600');
  await expect(opponent).toHaveAttribute('aria-valuemax', '550', {
    timeout: 30_000,
  });
  await expect(health).toContainText(/Time: \d/);
  expect(errors).toEqual([]);
});

const authoredBossKeys = {
  saiba: ['w', 'w', 'd'],
  fivetimes: ['a', 'a', 'a', 's', 's', 's', 'e'],
  delta: ['d', 'd', 'd', 'd', 's', 's', 's', 's', 's'],
};
const pickAuthoredBoss = async (
  page: Page,
  who: keyof typeof authoredBossKeys,
) => {
  const arena = await openArena(page);
  const { press, shown } = arena;
  await press('g');
  await press('g');
  await shown('character select');
  for (const key of authoredBossKeys[who]) await press(key);
  await press('g');
  await shown('mode select', 'story');
  return arena;
};

for (const [who, rival] of [
  ['saiba', 'fivetimes'],
  ['fivetimes', 'saiba'],
] as const) {
  test(`bosses: ${who} starts STORY against CPU ${rival}`, async ({ page }) => {
    const { errors, press, skipToBattle, player } = await pickAuthoredBoss(
      page,
      who,
    );
    await press('Enter');
    const battle = await skipToBattle();
    expect(battle.seats).toMatchObject([
      {
        key: who,
        side: 'player',
        state: 'present',
        maxHp: nativeStats(who).life,
      },
      {
        key: rival,
        side: 'hostile',
        state: 'present',
        maxHp: nativeStats(rival).life,
      },
    ]);
    await expect
      .poll(async () => Number(await player.textContent()), {
        timeout: 30_000,
      })
      .toBeLessThan(nativeStats(who).life);
    await page.screenshot({ path: test.info().outputPath(`${who}-story.png`) });
    expect(errors).toEqual([]);
  });
}

// Each boss keeps their native life against the three doubled pairs.
for (const [who, name, hp] of [
  ['delta', 'DELTA', 500],
  ['saiba', 'SAIBA', 520],
  ['fivetimes', '5-TIMES', 400],
] as const) {
  test(`bosses: ${name} takes B.R. MODE into ANOTHER against doubled pairs`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const {
      errors,
      player,
      opponent,
      health,
      press,
      boards,
      confirmRoute,
      shown,
      skipToBattle,
    } = await pickAuthoredBoss(page, who);
    await expect
      .poll(() => boards(MODE_LEFT, MODE_RIGHT), VIEW)
      .toBeGreaterThan(40);

    // Right to B.R. and Enter: the three-sign route step, ANOTHER picked.
    await press('d');
    await shown('mode select', 'br');
    await press('Enter');
    await shown('route select', 'boss-br');
    await confirmRoute(() => press('Enter'));
    const battle = await skipToBattle();

    expect(battle.seats[0]).toMatchObject({
      key: who,
      maxHp: hp,
      side: 'player',
      state: 'present',
    });
    const hostiles = battle.seats.slice(1);
    expect(hostiles).toHaveLength(6);
    expect(hostiles.every((r) => r.side === 'hostile')).toBe(true);
    const doubled = 2 * nativeStats(hostiles[0].key).life;
    expect(hostiles[0].maxHp).toBe(doubled);
    await expect(player).toHaveAttribute('aria-valuemax', String(hp));
    await expect(opponent).toHaveAttribute('aria-valuemax', String(doubled), {
      timeout: 30_000,
    });
    await expect(health).toContainText('Time: Unlimited');
    await page.screenshot({
      path: test.info().outputPath(`${who}-another.png`),
    });
    expect(errors).toEqual([]);
  });
}
