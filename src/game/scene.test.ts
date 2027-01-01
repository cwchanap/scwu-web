import { readdirSync, readFileSync } from 'node:fs';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type Phaser from 'phaser';
import {
  CHARACTERS,
  lifeOf,
  STAGES,
  stocksOf,
  swapsOf,
  wakeOf,
} from './characters';
import type { PhaseSpec, Stage, Who } from './characters';
import { DEFAULT_CHEATS } from './cheats';
import type { CheatOptions } from './cheats';
import { WIND_OFF } from './wind';
import { type SkillEffects, olderCount } from './skillEffects';
import { createHud, depthOf } from './hud';
import { assign, defaultControls, toBindings } from './input';
import type { InputStream } from './input';
import { armourOf, ART_SCALE } from './characters';
import { animationDuration, animationFrame } from './animations';
import type { ObjectKey } from './animations';
import { fighterPose, FIGHTER_Z } from './matchActors';
import { GROUND, WIDTH } from './matchWorld';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import {
  MODE_SELECT_SIGN_KEYS,
  MODE_SELECT_SIGNS,
  parsePack,
  selectAssets,
} from './packs';
import {
  BOSSES,
  CharacterSelect,
  Continue,
  ModeSelect,
  ROSTER,
  routeBoards,
  StoryDemo,
  Title,
} from './select';
import type { Demo } from './select';
import { scenarioOf, Story, TAKES } from './story';
import type { Battle, Route } from './story';
import {
  bossBrAnotherStages,
  brAnotherStages,
  brLongBattle,
} from './br-another';
import { brChaosBattle } from './br-chaos';
import { parseSeed } from './runSeed';
import ui from './generated/ui.json';
import type { GameStatus } from './scene';
import type { AchievementFact } from '../achievements/rules';
import { PackFile } from './packLoader';
import { wakeLeave } from './rules/wake';
import { itWithArt, made, scriptsOf, spawn } from './testing';
import { placement } from './standing';
import {
  GENERATED_PALETTE_BASE,
  GENERATED_PALETTE_COUNT,
  generatedColor,
  generatedPalette,
} from './palettes';

// scene.ts imports Phaser at runtime, which a browser-only module; phaserStub.ts
// holds the surfaces the pause, reset and pack paths driven here touch.
vi.mock('phaser', async () => ({
  default: (await import('./phaserStub')).default,
}));

import phaserStub from './phaserStub';
import {
  deltaAccent,
  deltaImages,
  inCrashFlight,
  skyBreakPose,
} from './deltaEffects';
import { recallBegin } from './rules/memory';
import { TrainingScene } from './scene';

// Tests share globals between files (isolate: false), so every stubbed one
// is restored after each test.
afterEach(() => vi.unstubAllGlobals());

// A TrainingScene mid-match (no screen) with the systems a Phaser boot
// injects stubbed; `load.once(COMPLETE)` captures the callback so a test
// finishes a fighter's load when it chooses.
const boot = (onMenu?: () => void, seed?: number) => {
  const statuses: GameStatus[] = [];
  const scene = new TrainingScene(
    (status) => statuses.push(status),
    onMenu,
    undefined,
    seed,
  );
  const view = scene as unknown as {
    ready: boolean;
    loading: boolean;
    select: unknown;
    players: Set<Who>;
    matchOver(): void;
    blur(): void;
    [key: string]: unknown;
  };
  const completes: (() => void)[] = [];
  const loadErrors: ((file: { key: string }) => void)[] = [];
  const fileCompletes: ((key: string, type: string) => void)[] = [];
  type Listener = {
    (file: { key: string }): void;
    (key: string, type: string): void;
    (): void;
  };
  const shutdowns: (() => void)[] = [];
  // Every sound instance the manager was asked to remove.
  const removedSounds: unknown[] = [];
  // The packs the scene queued (boot, stage, fighter and demo), in order.
  const files: PackFile[] = [];
  // Each canvas copy's target key and tagged source texture key.
  const canvasCopies: { key: string; sourceKey?: string }[] = [];
  let cached = false;
  // The resident texture keys a finished fighter pack leaves behind — the
  // first non-select image per fighter, what residentPack probes. A real
  // textures.remove drops them, so an evicted fighter reads non-resident
  // and queues its pack again rather than trusting art that is gone.
  const resident = new Set<string>();
  const residentKey = (who: Who) => {
    const { images } = CHARACTERS[who];
    const select = selectAssets[who];
    const signs = new Set(MODE_SELECT_SIGNS[who] ?? []);
    const rest = images.filter(
      (image) => !select.images.has(image.index) && !signs.has(image.index),
    );
    return `${who}-${rest[0]!.index}`;
  };
  const silent = {
    play: () => {},
    stop: () => {},
    pause: () => {},
    setVolume: () => {},
  };
  const sound = {
    pauseAll: () => {},
    resumeAll: () => {},
    stopAll: () => {},
    removeByKey: () => {},
    remove: (voice: unknown) => removedSounds.push(voice),
    get: () => silent,
    add: () => silent,
  };
  const audio = {
    exists: (): boolean => false,
    remove: () => {},
  };
  // A chainable game object: every setter returns the object itself, enough
  // for the draw loop to run for real (poses, depths, life bars). Text and
  // position setters record what they were given, so a test can read back
  // drawLifeBars' pooled Damage cut labels.
  const object = () => {
    const o: {
      texture: string;
      text: string;
      x: number;
      y: number;
      visible: boolean;
      [key: string]: unknown;
    } = { texture: '', text: '', x: 0, y: 0, visible: true };
    for (const method of [
      'setTexture',
      'setText',
      'setVisible',
      'setCrop',
      'setX',
      'setPosition',
      'setScrollFactor',
      'setOrigin',
      'setScale',
      'setRotation',
      'setDepth',
      'setAlpha',
      'setColor',
      'setStroke',
      'setBlendMode',
      'setFlip',
      'setFlipX',
      'clear',
      'fillStyle',
      'fillRect',
      'fillTriangle',
      'beginPath',
      'moveTo',
      'lineTo',
      'closePath',
      'fillPath',
      'lineStyle',
      'strokeEllipse',
    ])
      o[method] = (...args: unknown[]) => {
        if (method === 'setTexture' && typeof args[0] === 'string')
          o.texture = args[0];
        if (method === 'setTexture') {
          o.frame = args[1];
          const portrait = /^(saiba|delta)-419/.exec(o.texture);
          if (portrait)
            o.width = CHARACTERS[portrait[1] as Who].images.find(
              (image) => image.index === 419,
            )?.width;
        }
        if (method === 'setFlip') o.flipX = args[0];
        if (method === 'setScale') {
          o.scale = args[0];
          o.scaleY = args[1] ?? args[0];
        }
        if (method === 'setDepth') o.depth = args[0];
        if (method === 'setBlendMode') o.blendMode = args[0];
        if (method === 'setText' && typeof args[0] === 'string')
          o.text = args[0];
        if (method === 'setAlpha') o.alpha = args[0];
        if (method === 'setVisible') o.visible = !!args[0];
        if (method === 'setAlpha') o.alpha = args[0];
        // What the object is cropped to, as setCrop was last called: nothing
        // for a bare call, which clears the crop.
        if (method === 'setCrop') {
          o.crop = args.length ? args : undefined;
          o.isCropped = !!args.length;
        }
        if (method === 'setFlip') o.flip = args;
        if (method === 'setRotation') o.rotation = args[0];
        if (method === 'setPosition') {
          o.x = args[0] as number;
          o.y = args[1] as number;
        }
        if (method === 'setOrigin') {
          o.originX = args[0] as number;
          o.originY = (args[1] ?? args[0]) as number;
        }
        return o;
      };
    return o;
  };
  Object.assign(view, {
    // WebGL unless a test boots the Canvas renderer (Phaser's AUTO picks
    // WebGL where the browser has it).
    game: { renderer: { type: phaserStub.WEBGL } },
    sound,
    load: {
      spritesheet: () => {},
      audio: () => {},
      addFile: (file: PackFile) => files.push(file),
      on: (event: string, done: Listener) => {
        if (event === 'loaderror') loadErrors.push(done);
        if (event === 'filecomplete') fileCompletes.push(done);
      },
      off: (event: string, done: Listener) => {
        if (event === 'loaderror') {
          const index = loadErrors.indexOf(done);
          if (index >= 0) loadErrors.splice(index, 1);
        } else if (event === 'filecomplete') {
          const index = fileCompletes.indexOf(done);
          if (index >= 0) fileCompletes.splice(index, 1);
        } else {
          const index = completes.indexOf(done);
          if (index >= 0) completes.splice(index, 1);
        }
      },
      once: (_event: string, done: () => void) => void completes.push(done),
      start: () => {},
    },
    textures: {
      exists: (key: string) =>
        (cached && !key.startsWith('demo')) || resident.has(key),
      get: (key: string) => ({
        has: () => true,
        add: () => {},
        getSourceImage: () => ({ width: 1, height: 1, key }),
      }),
      // A one-pixel canvas with the CanvasTexture API the palette and tint
      // paths really use: getData sized to the region, putData chainable
      // into refresh, both round-tripping the pixels they are given.
      createCanvas: (key: string, width = 1, height = 1) => {
        const pixels = new Uint8ClampedArray(width * height * 4);
        const canvas = {
          width,
          height,
          context: {
            drawImage: (source: { key?: string }) =>
              void canvasCopies.push({ key, sourceKey: source.key }),
            putImageData: () => {},
          },
          getData: (x: number, y: number, w: number, h: number) => ({
            data: pixels.slice(0, w * h * 4),
            width: w,
            height: h,
          }),
          putData: (data: { data: Uint8ClampedArray }) => {
            pixels.set(data.data.subarray(0, pixels.length));
            return canvas;
          },
          setSize: () => {},
          update: () => {},
          refresh: () => canvas,
          remove: () => {},
        };
        return canvas;
      },
      getTextureKeys: () => [...resident],
      remove: (key: string) => void resident.delete(key),
    },
    children: { list: [] },
    cache: { audio },
    add: {
      image: () => object(),
      ellipse: () => object(),
      rectangle: () => object(),
      text: () => object(),
      graphics: () => object(),
    },
    cameras: {
      main: {
        scrollX: 0,
        setScroll(x: number) {
          this.scrollX = x;
        },
      },
    },
    events: {
      once: (_event: string, done: () => void) => void shutdowns.push(done),
      off: (_event: string, done: () => void) => {
        const at = shutdowns.indexOf(done);
        if (at >= 0) shutdowns.splice(at, 1);
      },
    },
  });
  view.ready = true;
  view.select = null;
  return {
    scene,
    view,
    statuses,
    completes,
    loadErrors,
    shutdowns,
    removedSounds,
    sound,
    audio,
    files,
    canvasCopies,
    // The real preload, against the stubs: registers the loaderror handler
    // the way a Phaser boot does and queues the boot and stage packs.
    preload: () => scene.preload(),
    // Every player's art already in, so a match change starts at once.
    artIn: () => {
      cached = true;
      view.players = new Set(Object.keys(CHARACTERS) as Who[]);
    },
    // The fighters' own packs decoded into the caches (resident textures)
    // without seating anyone: what a finished pack load leaves behind.
    packIn: () => {
      for (const who of Object.keys(CHARACTERS) as Who[])
        resident.add(residentKey(who));
    },
    finishLoad: () => {
      for (const done of completes.splice(0)) done();
    },
    finishFile: (key: string, type = 'pack') => {
      for (const done of [...fileCompletes]) done(key, type);
    },
    failFile: (key: string) => {
      for (const done of [...loadErrors]) done({ key });
    },
  };
};

it.each(['saiba', 'delta'] as const)(
  'frames each fighter’s own VS portrait and zooms on the speaking side (%s first)',
  (first) => {
    vi.stubGlobal('HTMLElement', class {});
    vi.stubGlobal('HTMLButtonElement', class {});
    const { scene, view, artIn } = boot();
    artIn();
    scene.reset('practice');
    const m = new Match(
      'cpu',
      true,
      0,
      [first, first === 'delta' ? 'saiba' : 'delta'],
      'greek',
      true,
    );
    (view.begin as (match: Match, paused: boolean) => void)(m, true);
    const draw = (tick: number) => {
      while (m.roundTicks < tick) m.step({}, {});
      scene.update(0, 10);
      expect(view.error).toBeFalsy();
      return view.effectSprites as {
        texture: string;
        crop?: number[];
        scale: number;
        flipX: boolean;
      }[];
    };
    const portraits = (tick: number) => {
      const sprites = draw(tick);
      return [54, 55].map((clip, seat) => {
        const sprite = sprites[m.effects.findIndex((e) => e.clip === clip)];
        expect(sprite.texture).toContain(m.fighters[seat].who + '-419');
        expect(sprite.flipX).toBe(seat === 1);
        expect(sprite.crop![2] * sprite.scale).toBeCloseTo(218 * ART_SCALE, -1);
        return sprite.scale;
      });
    };
    const left = portraits(39);
    const right = portraits(129);
    expect(left[0]).toBeGreaterThan(right[0]);
    expect(right[1]).toBeGreaterThan(left[1]);
    const sprites = draw(230);
    for (const [i] of m.effects.entries())
      expect(sprites[i].crop).toBeUndefined();
  },
);

describe('SAIBA and DELTA skills', () => {
  // Record one frame at a time in source pixels, including both graphics layers.
  function skillFrames(who: 'saiba' | 'delta', facing: 1 | -1 = 1) {
    const { scene, view, artIn } = boot();
    artIn();
    const match = new Match('practice', false, 3, [who, 'ryuko']);
    const [f, other] = match.fighters;
    f.x = 320 * ART_SCALE;
    f.facing = facing;
    const fx = view.skillEffects as SkillEffects;
    const ink = scene.add.graphics();
    vi.spyOn(scene.add, 'graphics').mockReturnValue(ink);
    const lights = vi.spyOn(fx, 'light');
    const shade = vi.spyOn(fx, 'shadeStage');
    const rings = vi.spyOn(ink, 'strokeEllipse');
    const strokes = vi.spyOn(ink, 'fillTriangle');
    const draw = () => {
      lights.mockClear();
      shade.mockClear();
      rings.mockClear();
      strokes.mockClear();
      const sprites = match.effects.map(() => {
        const sprite = scene.add.image(0, 0, 'skill');
        Object.assign(sprite, {
          x: 660,
          y: -210,
          displayWidth: 120,
          displayHeight: 60,
        });
        return sprite;
      });
      fx.draw(match, sprites);
      return {
        lights: lights.mock.calls.map(([, x, y]) => [x, y]),
        shade: shade.mock.calls[0]?.[0],
        rings: [...rings.mock.calls],
        strokes: [...strokes.mock.calls],
        sprite: sprites[0],
      };
    };
    const move = (branch: number, age: number) => {
      Object.assign(f, { action: 'script', branch, age });
      return draw();
    };
    const shot = (clip: number, age: number) => {
      const e = spawn(match, 0, clip, { x: 720, y: -180, facing });
      e.age = age;
      match.effects = [e];
      return draw();
    };
    return { match, f, other, move, shot, draw };
  }

  it('keeps heavy recoil shards behind DELTA and clears them on rapid hits', () => {
    const { f, draw } = skillFrames('delta');
    Object.assign(f, { action: 'hitHeavy', age: 2 });
    const shards = draw().strokes;
    expect(shards.length).toBeGreaterThan(0);
    expect(shards.every(([x]) => x < f.x / ART_SCALE)).toBe(true);
    f.action = 'hitRapid';
    expect(draw().strokes).toHaveLength(0);
  });

  it('lights SAIBA’s front foot only during the push off the floor', () => {
    const { f, draw } = skillFrames('saiba', -1);
    f.action = 'getUp';
    for (const age of [6, 7, 18, 19]) {
      f.age = age;
      expect(draw().lights).toEqual(age === 7 || age === 18 ? [[250, -1]] : []);
    }
  });

  it('closes KURO and SHIRO from opposite heights and trails CYFLASH behind the shot', () => {
    const { shot } = skillFrames('saiba');
    for (const [clip, dir] of [
      [19112, 1],
      [19113, -1],
    ]) {
      const [, y, , , , tail] = shot(clip, 4).strokes[0];
      expect((tail - y) * dir).toBeGreaterThan(0);
    }
    const rings = shot(19120, 14).rings;
    expect(rings.map(([x]) => x)).toEqual([464, 448, 432]);
    expect(shot(19115, 2).rings[0].slice(0, 2)).toEqual([480, -3]);
    expect(shot(19131, 8).rings[0][2]).toBeGreaterThan(
      shot(19131, 0).rings[0][2],
    );
  });

  it('keeps the firebird centred as it flaps and ends the dive trail with the flight', () => {
    const { move, shot } = skillFrames('saiba');
    expect(move(19033, 35).strokes.length).toBeGreaterThan(0);
    expect(move(19033, 36).strokes).toHaveLength(0);
    const wings = shot(19123, 0).sprite;
    const flap = shot(19123, 4).sprite;
    expect(flap.scale).toBeGreaterThan(wings.scale);
    expect(flap).toMatchObject({ x: wings.x, y: wings.y });
  });

  it('lights the opening CROSS GUARD poses before the blades lock', () => {
    const { move } = skillFrames('delta');
    for (const [age, x, y] of [
      [0, 312, -76],
      [4, 316, -88],
      [12, 324, -100],
    ])
      expect(move(17064, age).lights).toContainEqual([x, y]);
  });

  it.each([1, -1] as const)(
    'aims both tips at the distant FULL RECALL attacker facing %i',
    (facing) => {
      const { f, other, move } = skillFrames('delta', facing);
      recallBegin(f, false);
      recallBegin(f, true);
      f.memory!.riposteTarget = other;
      other.x = f.x + facing * 800 * ART_SCALE;
      const tip = other.x / ART_SCALE;
      expect(move(17065, 0).lights).toEqual(
        expect.arrayContaining([
          [tip, -148],
          [tip, -133],
        ]),
      );
      expect(move(17065, 4).lights).toContainEqual([320 + 88 * facing, -164]);
      expect(move(17065, 12).lights).toContainEqual([320, -114]);
      expect(move(17065, 17).lights).not.toContainEqual([320, -114]);
    },
  );

  it.each([1, -1] as const)(
    'tracks the raised SKY BREAK lance, held target and dive facing %i',
    (facing) => {
      const { move } = skillFrames('delta', facing);
      expect(move(17180, 0).rings[0].slice(0, 2)).toEqual([320, -4]);
      for (const [t, dx, y] of [
        [25, 48, -208],
        [30, 50, -208],
        [40, 42, -232],
        [48, 36, -288],
      ])
        expect(move(17180, t).lights).toContainEqual([320 + facing * dx, y]);
      expect(move(17180, 60).strokes).toHaveLength(0);
      const grip = 320 + facing * 95;
      expect(move(17181, 0).lights).toContainEqual([grip, -116]);
      expect(move(17181, 24).lights).toContainEqual([320 + facing * 121, -120]);
      expect(move(17181, 56).lights.some(([, y]) => y > -60)).toBe(true);
      expect(move(17181, 70).lights).toContainEqual([grip, -208]);
      expect(move(17181, 116).lights.every(([, y]) => y < -170)).toBe(true);
      for (const hit of [157, 207, 257]) {
        expect(move(17181, hit - 1).lights).not.toContainEqual([grip, -236]);
        const frame = move(17181, hit);
        expect(frame.lights).toContainEqual([grip, -236]);
        // At contact Delta crosses the grip. The seven trails should start
        // under his body and run opposite the direction of this pass.
        const direction = hit === 207 ? -facing : facing;
        for (const [x1, , x2, , tip] of frame.strokes.slice(0, 7)) {
          expect(Math.abs((x1 + x2) / 2 - grip)).toBeLessThan(30);
          expect((tip - grip) * direction).toBeLessThan(0);
        }
      }
      expect(move(17181, 390).lights).toContainEqual([320 - facing * 54, -232]);
      expect(move(17181, 422).lights).toContainEqual([320 + facing * 135, -68]);
      const end = move(17181, 480);
      expect(end.shade).toBeUndefined();
      expect(end.strokes).toHaveLength(0);
    },
  );

  it('reverses the thrust for BACK and lights both sides at ROUND contact', () => {
    const { move } = skillFrames('delta');
    expect(move(17020, 8).lights).toContainEqual([467, -86]);
    const [x, , , , tip] = move(17022, 6).strokes[0];
    expect(tip).toBeLessThan(x);
    for (const [branch, age] of [
      [17022, 10],
      [17023, 0],
    ])
      expect(move(branch, age).lights).toContainEqual([190, -128]);
    expect(move(17024, 14).lights.map(([x]) => x)).toEqual([475, 199]);
    expect(move(17024, 28).lights).toHaveLength(0);
  });

  it('pulls PAYBACK into the lance before the dash and trails the hit', () => {
    const { move } = skillFrames('delta');
    const start = move(17140, 0);
    const ready = move(17140, 39);
    expect(ready.rings[0][2]).toBeLessThan(start.rings[0][2]);
    expect(move(17140, 40).strokes).toHaveLength(0);
    const wake = move(17141, 0).strokes;
    expect(wake.length).toBeGreaterThan(0);
    expect(wake.every(([x, , , , tip]) => tip < x)).toBe(true);
  });

  it('reverses the CRASH INTRUDE wake on the return and scatters shards above the floor', () => {
    const { move, shot } = skillFrames('delta');
    for (const [branch, start, dir] of [
      [17030, 75, 1],
      [17031, 51, -1],
    ]) {
      expect(move(branch, start - 1).strokes).toHaveLength(0);
      const [x, , , , tip] = move(branch, start + 5).strokes[0];
      expect((x - tip) * dir).toBeGreaterThan(0);
      expect(move(branch, start + 16).strokes).toHaveLength(0);
    }
    expect(shot(17056, 7).strokes.some(([, y]) => y < -40)).toBe(true);
  });

  it('keeps SAIBA’s landing marker on the floor and expands the seal after ADVENT', () => {
    const { move } = skillFrames('saiba');
    expect(move(19020, 14).strokes.length).toBeGreaterThan(0);
    expect(move(19020, 30).strokes).toHaveLength(0);
    expect(move(19020, 54).strokes.length).toBeGreaterThan(0);
    const ring = move(19020, 75).rings[0];
    expect(ring.slice(0, 2)).toEqual([320, -4]);
    expect(move(19020, 90).rings[0][2]).toBeGreaterThan(ring[2]);
    expect(move(19020, 105).rings).toHaveLength(0);
  });

  it('raises SANCTUS pillars from the floor and draws the target over SAIBA before release', () => {
    const { shot } = skillFrames('saiba');
    const widths = [19152, 19153, 19154].map((clip) => {
      const ring = shot(clip, 5).rings[0];
      expect(ring.slice(0, 2)).toEqual([480, -4]);
      return ring[2];
    });
    expect(widths[0]).toBeLessThan(widths[1]);
    expect(widths[1]).toBeLessThan(widths[2]);
    const { move } = skillFrames('saiba');
    for (const [t, dx] of [
      [138, 84],
      [150, 55],
      [156, 0],
    ])
      expect(move(19051, t).lights).toContainEqual([320 + dx, -225]);
    expect(move(19051, 161).lights).toContainEqual([320, -238]);
    expect(move(19051, 188).shade).toBe(0);
  });

  it.each([1, -1] as const)(
    'keeps COSMO NOVA below the HUD and centred on the live shot facing %i',
    (dir) => {
      const { move, shot } = skillFrames('saiba', dir);
      const centre = [320 + dir * 128, -266];
      expect(move(19045, 50).lights).toContainEqual(centre);
      expect(GROUND + (centre[1] - 75) * ART_SCALE).toBeGreaterThan(90);
      expect(move(19045, 100).lights).toHaveLength(0);
      const charge = shot(19142, 0);
      const active = shot(19142, 14);
      expect(charge.sprite.depth).toBe(depthOf(16, 0));
      expect(active.sprite.depth).not.toBe(depthOf(16, 0));
      for (const [t, scale] of [
        [0, 0.66],
        [7, 0.83],
        [14, 1],
        [21, 1],
      ]) {
        const fraction = Math.max(0, 1 - t / 14);
        const x = 480 + dir * 128 * fraction,
          y = -120 + 99 * fraction;
        const { sprite, lights } = shot(19142, t);
        expect(sprite.scale).toBeCloseTo(scale * ART_SCALE);
        expect(sprite).toMatchObject({ x: x * ART_SCALE, y: y * ART_SCALE });
        expect(lights).toContainEqual([x, y]);
      }
    },
  );

  it('opens OVERSHADOW only while armed and trails feathers on a successful vault', () => {
    const { move } = skillFrames('saiba', -1);
    expect(move(19025, 0).rings[0].slice(0, 2)).toEqual([256, -128]);
    expect(move(19025, 39).lights).toHaveLength(1);
    expect(move(19025, 40).rings).toHaveLength(0);
    expect(move(19026, 8).strokes.length).toBeGreaterThan(0);
    expect(move(19027, 5).lights).toContainEqual([226, -112]);
  });

  it('builds fire around the AKASHIC seal and clears it on early release', () => {
    const { move, shot } = skillFrames('saiba');
    expect(move(19031, 60).strokes).not.toEqual(move(19031, 30).strokes);
    expect(move(19032, 0).rings).toHaveLength(0);
    expect(shot(19122, 110).sprite.scale).toBeGreaterThan(
      shot(19122, 90).sprite.scale,
    );
  });

  it.each([1, -1] as const)(
    'crosses the blades at the actual hit through CROSS GUARD’s pause facing %i',
    (facing) => {
      const { scene, view, artIn } = boot();
      artIn();
      const match = new Match('practice', false, 3, ['delta', 'saiba']);
      const f = match.fighters[0];
      Object.assign(f, { action: 'script', branch: 17064, facing, age: 23 });
      const fx = view.skillEffects as SkillEffects;
      const shade = vi.spyOn(fx, 'shadeStage');
      const light = vi.spyOn(fx, 'light');
      const ink = scene.add.graphics();
      const points = vi.spyOn(ink, 'lineTo');
      vi.spyOn(scene.add, 'graphics').mockReturnValue(ink);
      fx.draw(match, []);
      expect(shade).toHaveBeenCalledOnce();
      f.age++;
      fx.draw(match, []);
      expect(shade).toHaveBeenCalledOnce();
      expect(points).not.toHaveBeenCalled();

      f.branch = 17065;
      f.age = 0;
      const [trail] = deltaImages(f);
      expect((trail.x - f.x) * facing).toBeLessThan(0);
      expect(trail.pose).toBe(animationFrame(17064, 12, 'delta'));
      const spark = spawn(match, 0, 340, { x: 720, y: -180, facing });
      Object.assign(spark, {
        impact: 340,
        originBranch: 17065,
        spark: { kind: 67, blocked: false },
      });
      match.effects = [spark];
      const sprite = scene.add.image(0, 0, 'spark');
      const draw = (age: number) => {
        spark.age = age;
        points.mockClear();
        light.mockClear();
        fx.draw(match, [sprite]);
        return [...points.mock.calls];
      };
      const opening = draw(0);
      expect(opening.length).toBeGreaterThan(0);
      const crossed = draw(8);
      expect(crossed).not.toEqual(opening);
      expect(light.mock.calls.some(([, x, y]) => x === 480 && y === -120)).toBe(
        true,
      );
      for (const sign of [1, -1])
        expect(
          crossed.some(
            ([x, y]) => (x - 480) * facing > 100 && (y + 120) * sign > 60,
          ),
        ).toBe(true);
      f.age = 8;
      expect(deltaImages(f)).toEqual([]);
      expect(draw(21)).toHaveLength(0);
      expect(light.mock.calls.map(([, x, y]) => [x, y])).toEqual([
        [f.x / ART_SCALE + 113 * facing, -230],
        [f.x / ART_SCALE - 92 * facing, -102],
      ]);
    },
  );

  it.each([
    [0, 371, 17110],
    [0, 371, 17170],
    [0, 371, 17180],
    [1, 371, 19030],
    [1, 374, 19050],
  ] as const)(
    'fades the cast with the flash for seat %i, clip %i, skill %i',
    (owner, clip, branch) => {
      const { scene, view, artIn } = boot();
      artIn();
      const match = new Match('practice', false, 3, ['delta', 'saiba']);
      const fx = view.skillEffects as SkillEffects;
      const shade = vi.spyOn(fx, 'shadeStage');
      const sprite = scene.add.image(0, 0, 'cast');
      const flash = spawn(match, owner, clip, { x: 0, y: 0 });
      flash.originBranch = branch;
      match.effects = [flash];
      for (const age of [5, 37, 46]) {
        flash.age = age;
        fx.draw(match, [sprite]);
      }
      expect(shade.mock.calls).toEqual([[0.94], [0.47]]);
    },
  );

  it('tracks all three SKY BREAK passes and clears the trail on landing', () => {
    const f = new Match('practice', false, 3, ['delta', 'saiba']).fighters[0];
    Object.assign(f, { action: 'script', branch: 17181 });
    const at = (t: number) =>
      skyBreakPose(animationFrame(17181, t, 'delta'), t);
    for (const t of [157, 207, 257]) {
      f.age = t;
      const pose = at(t);
      expect(pose.flip_x).toBe(t === 207);
      expect(Math.sign(at(t + 1).dx - at(t - 1).dx)).toBe(t === 207 ? -1 : 1);
      expect(deltaImages(f).map((p) => p.pose)).toEqual([at(t - 6), at(t - 3)]);
    }
    // He takes off, hovers behind the target, then dives forward.
    expect(at(128).dy).toBeLessThan(at(116).dy);
    for (const t of [286, 310, 350])
      expect(at(t).dx).toBeLessThan(animationFrame(17181, t, 'delta').dx);
    expect(at(421).dx).toBeGreaterThan(at(390).dx);
    expect(at(421).dy).toBeGreaterThan(at(390).dy);
    f.age = 422;
    expect(deltaImages(f)).toEqual([]);
    expect(at(422).dy).toBe(0);
  });

  it.each([1, -1] as const)(
    'trails the crossing lance only until the backward stab facing %i',
    (facing) => {
      const f = new Match('practice', false, 3, ['delta', 'saiba']).fighters[0];
      Object.assign(f, {
        action: 'script',
        facing,
        branch: 17022,
        age: 6,
        vx: facing * 36,
      });
      expect(deltaImages(f).map((p) => p.x)).toEqual([
        f.x - 4 * f.vx,
        f.x - 2 * f.vx,
      ]);
      f.age = 10;
      expect(deltaImages(f)).toEqual([]);
    },
  );

  it.each([1, -1] as const)(
    'keeps the VOLTEKKA light on the crystal as Delta changes poses facing %i',
    (facing) => {
      const { scene, view, artIn } = boot();
      artIn();
      const match = new Match('practice', false, 3, ['delta', 'ryuko']);
      const f = match.fighters[0];
      const fx = view.skillEffects as SkillEffects;
      const light = vi.spyOn(fx, 'light');
      const sprite = scene.add.image(0, 0, 'beam');
      f.facing = facing;
      f.action = 'script';
      f.x = 320 * ART_SCALE;
      for (const [branch, age, clip, dx, dy] of [
        // On a first-tick guard the muzzle isn't visible yet.
        [17110, 0, 0, 3, -113],
        [17110, 29, 17111, 3, -113],
        [17160, 89, 0, 12, -227],
        [17160, 90, 0, 4, -205],
        [17160, 208, 17161, 16, -289],
        [17160, 209, 17161, 8, -246],
      ]) {
        f.branch = branch;
        f.age = age;
        match.effects = [];
        if (clip) {
          const e = spawn(match, 0, clip, {
            x: f.x,
            y: -125 * ART_SCALE,
            facing,
          });
          e.age = 1;
          match.effects = [e];
        }
        light.mockClear();
        fx.draw(match, [sprite.setVisible(true)]);
        const x = 320 + (facing === 1 ? dx : -dx - 1);
        expect(
          light.mock.calls.some(
            ([frame, px, py]) => frame === 8 && px === x && py === dy,
          ),
        ).toBe(true);
      }
    },
  );

  it.each([1, -1] as const)(
    'reaches the far wall with Blaster facing %i and holds the fan during hit-stop',
    (facing) => {
      const { scene, view, artIn } = boot();
      artIn();
      const match = new Match('practice', false, 3, ['delta', 'ryuko']);
      const f = match.fighters[0];
      f.x = match.cameraX + (facing === 1 ? 50 : WIDTH - 50);
      f.action = 'script';
      f.branch = 17160;
      f.facing = facing;
      f.age = 170;
      const rays = spawn(match, 0, 17161, {
        x: f.x,
        y: -195 * ART_SCALE,
        facing,
      });
      match.effects = [rays];
      rays.age = 0;
      const lines = scene.add.graphics();
      const bands = vi.spyOn(lines, 'fillTriangle');
      vi.spyOn(scene.add, 'graphics').mockReturnValueOnce(lines);
      const fx = view.skillEffects as SkillEffects;
      const original = scene.add.image(0, 0, 'rays');
      const frame = () => {
        bands.mockClear();
        fx.draw(match, [original.setVisible(true)]);
        return [...bands.mock.calls];
      };
      const first = frame();
      expect(original.visible).toBe(false);
      expect(lines.depth).toBeGreaterThan(depthOf(15, 0));
      expect(lines.depth).toBeLessThan(depthOf(18, 0));
      const far = match.cameraX + (facing === 1 ? WIDTH : 0);
      expect(
        first.some(([, , x, , x2]) =>
          [x, x2].some((px) => (px * ART_SCALE - far) * facing >= 0),
        ),
      ).toBe(true);
      // No downward spoke through the safe spot under his feet.
      const centre = f.x / ART_SCALE;
      const origin = () => {
        const [x1, y1, x2, y2] = frame()[0];
        return [(x1 + x2) / 2, (y1 + y2) / 2];
      };
      const base = Math.trunc(centre);
      expect(origin()).toEqual([base + (facing === 1 ? 16 : -17), -289]);
      expect(
        first.some(([, , , , x, y]) => y > 0 && Math.abs(x - centre) < 97),
      ).toBe(false);
      f.age += 13;
      expect(frame()).toEqual(first);
      f.age = 209;
      expect(origin()).toEqual([base + (facing === 1 ? 8 : -9), -246]);
      f.age = 183;
      rays.age += 13;
      expect(frame()).not.toEqual(first);
      match.effects = [];
      expect(frame()).toHaveLength(0);
    },
  );

  it.each([
    ...[19120, 19142, 19033].map((origin) => ['saiba', origin, 344] as const),
    ...[17030, 17060, 17110, 17140, 17160].map(
      (origin) => ['delta', origin, 340] as const,
    ),
  ])(
    'anchors %s impact bursts from %i to the first unblocked spark',
    (who, origin, impact) => {
      const { match, f, draw } = skillFrames(who);
      if (origin === 17160)
        Object.assign(f, { action: 'script', branch: origin, age: 175 });
      const spark = spawn(match, 0, impact, { x: 720, y: -180 });
      Object.assign(spark, {
        age: 4,
        impact,
        originBranch: origin,
        spark: { kind: 1, blocked: false },
      });
      match.effects = [spark];
      expect(draw().rings[0].slice(0, 2)).toEqual([480, -120]);
      spark.spark!.blocked = true;
      expect(draw().rings).toHaveLength(0);
      spark.spark!.blocked = false;
      spark.clip = 347;
      expect(draw().rings).toHaveLength(0);
    },
  );

  it('orbits during FULL RECALL even before the five-second timer starts', () => {
    const { scene, view, artIn } = boot();
    artIn();
    const match = new Match('practice', false, 3, ['delta', 'saiba']);
    const f = match.fighters[0];
    f.branch = 17130;
    recallBegin(f, false);
    const lines = scene.add.graphics();
    const shards = vi.spyOn(lines, 'fillTriangle');
    vi.spyOn(scene.add, 'graphics').mockReturnValue(lines);
    const draw = () => {
      shards.mockClear();
      (view.skillEffects as SkillEffects).draw(match, []);
      return [...shards.mock.calls];
    };
    const cast = draw();
    expect(cast.length).toBeGreaterThan(0);
    f.age += 12;
    expect(draw()).not.toEqual(cast);
    recallBegin(f, true);
    f.branch = null;
    const orbit = draw();
    f.age++;
    expect(draw()).toEqual(orbit);
    f.memory!.full!.ticks--;
    expect(draw()).not.toEqual(orbit);
  });

  it('keeps both CRASH INTRUDE echoes on the authored path until the pass ends', () => {
    const f = new Match('practice', false, 3, ['delta', 'saiba']).fighters[0];
    for (const [branch, start] of [
      [17030, 75],
      [17031, 51],
    ]) {
      f.branch = branch;
      f.age = start + 4;
      expect(deltaImages(f).map((s) => s.pose.dx)).toEqual(
        [2, 3].map((i) => animationFrame(branch, start + i, 'delta').dx),
      );
      f.age = start + 16;
      expect(deltaImages(f)).toHaveLength(0);
    }
  });
});

describe('DELTA visual feedback', () => {
  it('keeps the landing rings below the HUD and clears them when the entrance ends', () => {
    const { scene, view, artIn } = boot();
    artIn();
    const fx = view.skillEffects as SkillEffects;
    const match = new Match('cpu', true, 0, ['delta', 'ryuko']);
    const lines = scene.add.graphics();
    const rings = vi.spyOn(lines, 'strokeEllipse');
    const clear = vi.spyOn(lines, 'clear');
    vi.spyOn(scene.add, 'graphics').mockReturnValue(lines);
    const f = match.fighters[0];
    while (match.roundTicks < 133) match.step({}, {});
    fx.draw(match, []);
    expect(lines).toMatchObject({ x: 0, y: GROUND, scale: ART_SCALE });
    expect(rings.mock.calls[0].slice(0, 2)).toEqual([f.x / ART_SCALE, 0]);
    expect(lines.depth).toBe(depthOf(14, 1));
    while (match.roundTicks < 250) match.step({}, {});
    fx.draw(match, []);
    expect(clear).toHaveBeenCalledOnce();
    expect(rings).toHaveBeenCalledTimes(2);
  });

  it.each([0, 1] as const)(
    'shows the Blaster aura only on planted CRASH INTRUDE poses, seat %i',
    (side) => {
      const match = new Match(
        'practice',
        false,
        3,
        side ? ['ryuko', 'delta'] : ['delta', 'ryuko'],
      );
      const f = match.fighters[side];
      for (const [branch, landing] of [
        [17030, 125],
        [17031, 101],
        [17032, 65],
        [17033, 14],
      ]) {
        f.action = 'script';
        f.branch = branch;
        for (const age of [0, 12, landing - 1, landing]) {
          f.age = age;
          expect(inCrashFlight(f)).toBe(
            age < landing && !(branch === 17030 && age === 0),
          );
        }
      }
    },
  );

  it.each([false, true])(
    'reserves the big JOIN star for clean hits (guard %s)',
    (guard) => {
      const m = new Match('practice', false, 3, ['delta', 'ryuko']);
      const [f, other] = m.fighters;
      other.x = f.x + 120;
      for (let t = 0; t <= 69; t++)
        m.step(
          t === 0
            ? { command: 6 }
            : t === 14 || t === 50
              ? { punch: true }
              : {},
          { guard },
        );
      expect(m.effects.some((e) => e.clip === 17074)).toBe(true);
      const stars = m.effects.filter((e) => deltaAccent(e));
      expect(stars.map((e) => e.clip)).toEqual(guard ? [] : [340]);
    },
  );

  it.each([0, 1] as const)(
    'rotates only the low sweep toward the floor, seat %i',
    (side) => {
      const m = new Match(
        'practice',
        false,
        3,
        side ? ['ryuko', 'delta'] : ['delta', 'ryuko'],
      );
      const f = m.fighters[side];
      for (let t = 0; t <= 19; t++) {
        const input = t === 0 ? { command: 11 } : {};
        if (side) m.step({}, input);
        else m.step(input, {});
      }
      const trail = m.effects.find((e) => e.clip === 17075)!;
      const arc = deltaAccent(trail)!;
      expect(arc.angle).toBe((f.facing * Math.PI) / 2);
      expect(arc.y).toBeLessThan(0);
      expect(deltaAccent({ ...trail, originBranch: 17010 })).toBeUndefined();
    },
  );

  const voltekka = (m: Match) => {
    vi.stubGlobal('HTMLElement', class {});
    vi.stubGlobal('HTMLButtonElement', class {});
    const { scene, view, artIn } = boot();
    artIn();
    scene.reset('practice');
    for (const p of m.packFighters) view.players.add(p.who);
    (view.begin as (match: Match, paused: boolean) => void)(m, true);
    const f = m.fighters[0];
    f.phase = {
      due: false,
      safe: false,
      on: true,
      age: 0,
      fade: 0,
      wait: 0,
      table: null,
    };
    f.stock = 3;
    const draw = () => {
      scene.update(0, 10);
      expect(view.error).toBeFalsy();
      const sprites = view.effectSprites as Phaser.GameObjects.Image[];
      return m.effects.flatMap((e, i) =>
        sprites[i].visible ? [{ e, sprite: sprites[i] }] : [],
      );
    };
    return { scene, draw };
  };

  it('raises the whole hit count above SAIBA during the second punch', () => {
    const m = new Match('practice', false, 3, ['delta', 'saiba']);
    const [delta, saiba] = m.fighters;
    saiba.x = delta.x + 115;
    const { draw } = voltekka(m);
    for (let t = 0; t < 44; t++) m.step({ punch: t === 0 || t === 14 }, {});
    const group = draw().filter(({ e }) => e.glyphOf?.victim === saiba);
    expect(group).toHaveLength(2);
    for (const { sprite } of group)
      expect(sprite.y).toBeLessThan(GROUND - 240 * ART_SCALE);
  });

  it('shows a single 25-hit label when 5-TIMES’s copies finish', () => {
    const m = new Match('practice', false, 3, ['fivetimes', 'ryuko']);
    const [one, two] = m.fighters;
    two.x = one.x + 160;
    for (let t = 0; t < 240 && one.hits < 25; t++)
      m.step(
        t ? { kick: [21, 48, 75, 106].includes(t) } : { blackRush: true },
        {},
      );
    expect(one.hits).toBe(25);
    // Allow the counter to spawn and display its digits.
    m.step({}, {});
    m.step({}, {});
    const glyphs = m.effects.filter(
      (e) => e.glyphOf?.victim === two && e.age >= 0,
    );
    const visible = glyphs.filter((e) => !olderCount(e, m.effects));
    const { label, digits } = ui.combo;
    expect(visible.map((e) => e.clip).sort()).toEqual(
      [label, digits[2], digits[5]].sort(),
    );
  });

  it('fades the repeated Voltekka sparks before the next pulse, keeping the finish and guard bright', () => {
    for (const guard of [false, true]) {
      const m = new Match('practice', false, 3, ['delta', 'ryuko']);
      const { draw } = voltekka(m);
      const [f, target] = m.fighters;
      target.x = f.x + 300;
      const alpha = (clip: number) =>
        draw().find(({ e }) => e.clip === clip)?.sprite.alpha;
      for (let t = 0; t <= (guard ? 181 : 298); t++) {
        m.step(t ? {} : { command: 4 }, { guard });
        if (t === 181 && guard) expect(alpha(370)).toBe(1);
        if (guard) continue;
        if (t === 171) expect(alpha(406)).toBeGreaterThan(0.5);
        if (t === 181) expect(alpha(347)).toBeLessThan(0.5);
        if (t === 174) {
          expect(alpha(406)).toBeLessThan(0.25);
          // The rotating rays now replace the fixed-size sheet.
          expect(m.effects.some((e) => e.clip === 17161)).toBe(true);
          expect(alpha(17161)).toBeUndefined();
        }
        if (t === 298) expect(alpha(340)).toBe(1);
      }
    }
  });

  it.each([-1, 1])(
    'draws separate 30-hit counts for two B.R. opponents at the screen edge (direction %i)',
    (direction) => {
      const battle = structuredClone(brChaosBattle('delta', 1));
      // Two identical fighters must still get independent counts.
      for (const slot of battle.slots)
        if (slot) slot.player = ROSTER.indexOf('ryuko');
      const m = Match.story('delta', battle, 1, undefined, undefined, true);
      while (m.roundTicks < m.fightTick) m.step({}, {});
      // Keep both targets still without removing the CPU that rolls spark variants.
      Object.assign(m, { driven: () => false });
      const { scene, draw } = voltekka(m);
      const f = m.fighters[0];
      const targets = m.enemiesOfOne.filter((r) => r.shown);
      expect(targets).toHaveLength(2);
      f.x = direction === 1 ? m.stageWidth * ART_SCALE - 520 : 520;
      targets[0].x = f.x + direction * 260;
      targets[1].x = f.x + direction * 390;
      const { label, digits } = ui.combo;
      for (let t = 0; t <= 308; t++) {
        m.step(t ? {} : { command: 4 }, {});
        // At 298 the previous count still exists. By 308 the lettering has
        // switched to additive blending in the original script.
        if (t !== 298 && t !== 308) continue;
        const visible = draw();
        const rows = targets.map((victim) => {
          const group = visible.filter(({ e }) => e.glyphOf?.victim === victim);
          expect(group.map(({ e }) => e.clip).sort()).toEqual(
            [label, digits[3], digits[0]].sort(),
          );
          for (const { e, sprite } of group) {
            expect(sprite.blendMode).toBe(phaserStub.BlendModes.NORMAL);
            // The final impact shakes the camera off the match's aim.
            const x = sprite.x - scene.cameras.main.scrollX;
            expect(x).toBeGreaterThanOrEqual(0);
            expect(
              x + animationFrame(e.clip, e.age, 'kgt').width * ART_SCALE,
            ).toBeLessThanOrEqual(WIDTH);
          }
          return group.find(({ e }) => e.clip === label)!.sprite.y;
        });
        if (direction === 1)
          expect(Math.abs(rows[1] - rows[0])).toBeGreaterThanOrEqual(
            21 * ART_SCALE,
          );
      }
    },
  );
});

describe('5-TIMES skill effects', () => {
  it('hands a late SKY CLEAVER hit to the crescent without restarting the trail', () => {
    const { scene, view, artIn } = boot();
    artIn();
    const fx = view.skillEffects as SkillEffects;
    const match = new Match('practice', false, 3, ['fivetimes', 'ryuko']);
    const [five, target] = match.fighters;
    target.x = five.x + 345;
    const added = vi.spyOn(scene.add, 'image');
    const arc = scene.add.graphics();
    vi.spyOn(scene.add, 'graphics').mockReturnValue(arc);
    const edge = vi.spyOn(arc, 'lineTo');
    const draw = () => {
      fx.draw(
        match,
        match.effects.map(() => scene.add.image(0, 0, 'original')),
      );
      return added.mock.results
        .map((r) => r.value)
        .filter((s) => s.visible && s.frame === 5);
    };
    // Ryuko walks into the box near the end of its active window.
    for (let t = 0; t <= 16; t++)
      match.step({ hitUp: t === 0 }, { left: true });
    expect([five.branch, five.age]).toEqual([18110, 16]);
    const trail = draw();
    expect(trail.length).toBeGreaterThan(0);
    const tip = Math.min(...trail.map((s) => s.y));
    match.step({}, {});
    expect(five.branch).toBe(18111);
    expect(draw()).toHaveLength(0);
    expect(edge.mock.calls.some(([, y]) => y <= tip)).toBe(true);
  });

  it.each([1, -1] as const)(
    'draws one SKY CLEAVER burst at a clean hit facing %i and none on guard or miss',
    (d) => {
      const { scene, view, artIn } = boot();
      artIn();
      const fx = view.skillEffects as SkillEffects;
      const added = vi.spyOn(scene.add, 'image');
      const arc = scene.add.graphics();
      vi.spyOn(scene.add, 'graphics').mockReturnValue(arc);
      const edge = vi.spyOn(arc, 'lineTo');
      const clear = vi.spyOn(arc, 'clear');
      for (const result of ['hit', 'guard', 'miss']) {
        const side = d === 1 ? 0 : 1;
        const match = new Match(
          'practice',
          false,
          3,
          side ? ['ryuko', 'fivetimes'] : ['fivetimes', 'ryuko'],
        );
        const five = match.fighters[side];
        match.fighters[1 - side].x =
          five.x + d * (result === 'miss' ? 460 : 150);
        const step = (hitUp = false) => {
          const guard = result === 'guard';
          if (side) match.step({ guard }, { hitUp });
          else match.step({ hitUp }, { guard });
        };
        const draw = () => {
          edge.mockClear();
          clear.mockClear();
          fx.draw(
            match,
            match.effects.map(() =>
              scene.add.image(0, 0, 'original').setVisible(true),
            ),
          );
          return added.mock.results
            .map((r) => r.value)
            .filter((s) => s.visible && s.frame === 9);
        };
        for (let t = 0; t < 12; t++) step(t === 0);
        const rings = draw();
        if (result !== 'hit') {
          expect(edge).not.toHaveBeenCalled();
          expect(rings).toHaveLength(0);
          continue;
        }
        const spark = match.effects.find(
          (e) => e.spark && e.clip === e.impact,
        )!;
        expect(rings).toHaveLength(1);
        expect(rings[0].x).toBeCloseTo(spark.x);
        expect(rings[0].y).toBeCloseTo(GROUND + spark.y);
        expect(
          edge.mock.calls.some(([x]) => d * (x - five.x) > 160 * ART_SCALE),
        ).toBe(true);
        const radius = rings[0].scaleY;
        for (let t = 0; t < 7; t++) step();
        expect(five.hitStop).toBeGreaterThan(0);
        expect(draw()[0].scaleY).toBeGreaterThan(radius);
        for (let t = 0; t < 15; t++) step();
        expect(draw()).toHaveLength(0);
        // The crescent outlasts the contact spark and passes overhead as
        // the victim lifts off. The next idle frame clears it completely.
        for (let t = 0; t < 14; t++) step();
        draw();
        expect(
          edge.mock.calls.some(([, y]) => y < GROUND - 300 * ART_SCALE),
        ).toBe(true);
        for (let t = 0; t < 32; t++) step();
        draw();
        expect(clear).toHaveBeenCalled();
        expect(edge).not.toHaveBeenCalled();
      }
    },
  );

  it('fades the SKY CLEAVER crescent through the high jump and air G', () => {
    const { scene, view, artIn } = boot();
    artIn();
    const fx = view.skillEffects as SkillEffects;
    const match = new Match('practice', false, 3, ['fivetimes', 'ryuko']);
    const [five, target] = match.fighters;
    target.x = five.x + 150;
    const arc = scene.add.graphics();
    vi.spyOn(scene.add, 'graphics').mockReturnValue(arc);
    const edge = vi.spyOn(arc, 'lineTo');
    const shade = vi.spyOn(scene.add, 'rectangle');
    let previous = 1;
    for (let t = 0; t <= 61; t++) {
      match.step({ hitUp: t === 0, jump: t === 30, punch: t === 54 }, {});
      if (t === 48) expect(five.branch).toBe(6);
      if (t === 55) expect(five.branch).toBe(214);
      if (t < 42) continue;
      edge.mockClear();
      fx.draw(
        match,
        match.effects.map(() =>
          scene.add.image(0, 0, 'original').setVisible(true),
        ),
      );
      const alpha = shade.mock.results[0].value.alpha;
      expect(edge.mock.calls.length > 0, `tick ${t}`).toBe(t < 61);
      expect(alpha).toBeLessThan(previous);
      previous = alpha;
    }
    expect(previous).toBe(0);
  });

  it('dims stacked SB flashes and sparks without dimming a PIN 5 explosion', () => {
    const { scene, view, artIn } = boot();
    artIn();
    const match = new Match('practice', false, 3, ['fivetimes', 'ryuko']);
    const at = { x: 600, y: -100 };
    const effects = [324, 275, 324].map((clip) => spawn(match, 0, clip, at));
    effects[0].originBranch = 238;
    effects[1].originBranch = 240;
    effects[1].spark = { kind: 4, blocked: false };
    effects[2].originBranch = 18080;
    match.effects = effects;
    const sprites = effects.map((e) => {
      e.age = 5;
      return scene.add.image(0, 0, 'original').setAlpha(1);
    });
    (view.skillEffects as SkillEffects).draw(match, sprites);
    expect(sprites[0].alpha).toBeLessThan(0.25);
    expect(sprites[1].alpha).toBeLessThan(0.25);
    expect(sprites[2].alpha).toBe(1);
  });

  it('traces the five-point star during the KO stop and clears the wave after release', () => {
    const { scene, view, artIn } = boot();
    artIn();
    const fx = view.skillEffects as SkillEffects;
    const match = new Match('practice', false, 3, ['fivetimes', 'ryuko']);
    const [five, victim] = match.fighters;
    const original = scene.add.image(0, 0, 'original');
    const added = vi.spyOn(scene.add, 'image');
    const visible = () =>
      added.mock.results.map((r) => r.value).filter((s) => s.visible);
    five.branch = 18091;
    five.age = 70;
    five.grabbed = victim;
    victim.hp = 0;
    match.endingTicks = 25;
    match.effects = [];
    fx.draw(match, []);
    expect(visible().filter((s) => s.frame === 5)).toHaveLength(5);
    five.age = 77;
    const wave = spawn(match, 0, 18112, { x: 560, y: 0 });
    match.effects = [wave];
    wave.age = 5;
    fx.draw(match, [original.setVisible(true)]);
    const edges = visible()
      .filter((s) => s.frame === 11)
      .map((s) => s.x);
    expect(edges[0]).toBeCloseTo(wave.x - WIDTH / 2);
    expect(edges[1]).toBeCloseTo(wave.x + WIDTH / 2);
    expect(visible().some((s) => s.frame === 5)).toBe(false);
    match.effects = [];
    fx.draw(match, []);
    expect(visible()).toHaveLength(0);
  });
});

describe('SHUWA and TOPPA skill effects', () => {
  it('keeps the original beam and drill when the optional sheet fails', () => {
    const { scene, view, preload, failFile } = boot();
    preload();
    failFile('skill-effects');
    expect(view.error).toBe('');
    const match = new Match('practice', false, 3, ['shuwa', 'toppa']);
    match.effects = [
      spawn(match, 0, 273, { x: 500, y: -163 }),
      spawn(match, 0, 16001, { x: 500, y: -163 }),
      spawn(match, 1, 16108, { x: 920, y: -276 }),
    ];
    const originals = match.effects.map((effect) => {
      effect.age = 9;
      return scene.add.image(0, 0, 'original').setVisible(true);
    });
    const added = vi.spyOn(scene.add, 'image');
    (view.skillEffects as SkillEffects).draw(match, originals);
    expect(originals.every((sprite) => sprite.visible)).toBe(true);
    expect(added).not.toHaveBeenCalled();
    failFile('boot');
    expect(view.error).toContain('Could not load boot');
  });

  it.each([1, -1] as const)(
    'draws DRILL contact at the overlap facing %i, with a separate guard and no spark on a miss',
    (d) => {
      const { scene, view, artIn } = boot();
      artIn();
      const fx = view.skillEffects as SkillEffects;
      const added = vi.spyOn(scene.add, 'image');
      const side = d === 1 ? 0 : 1;
      for (const result of ['hit', 'guard', 'miss']) {
        const match = new Match(
          'practice',
          false,
          3,
          side ? ['ryuko', 'toppa'] : ['toppa', 'ryuko'],
        );
        const f = match.fighters[side];
        match.fighters[1 - side].x = f.x + d * (result === 'miss' ? 460 : 150);
        const forward = d === 1 ? { right: true } : { left: true };
        const guard = result === 'guard' ? forward : {};
        const step = (keys: Input) =>
          side ? match.step(guard, keys) : match.step(keys, guard);
        for (const keys of [
          { crouch: true },
          forward,
          { ...forward, punch: true },
        ]) {
          step(keys);
          step(keys);
        }
        expect(f.branch).toBe(16030);
        for (let i = 0; i < 13; i++) step({});
        const sparks = match.effects.filter((e) => e.spark);
        const originals = match.effects.map(() =>
          scene.add.image(0, 0, 'original').setVisible(true),
        );
        fx.draw(match, originals);
        const lights = added.mock.results
          .map((r) => r.value as Phaser.GameObjects.Image)
          .filter((i) => i.visible && String(i.texture) === 'skill-effects');
        if (result === 'miss') {
          expect(sparks).toHaveLength(0);
          expect(lights).toHaveLength(0);
          continue;
        }
        const [spark] = sparks;
        expect(spark).toMatchObject({
          originBranch: 16030,
          spark: { blocked: result === 'guard' },
        });
        expect(sparks.length).toBe(result === 'guard' ? 1 : 2);
        expect(
          sparks.every((e) => !originals[match.effects.indexOf(e)].visible),
        ).toBe(true);
        expect(lights[0]).toMatchObject({
          frame: result === 'guard' ? 7 : 10,
          x: spark.x,
          y: GROUND + spark.y,
        });
        if (result === 'hit')
          expect((lights[2].x - spark.x) * d).toBeGreaterThan(0);
      }
    },
  );

  it.each([1, -1] as const)(
    'keeps DRILL TOSS full size from wind-up through the fall facing %i',
    (d) => {
      const { scene, view, artIn } = boot();
      artIn();
      const fx = view.skillEffects as SkillEffects;
      const match = new Match('practice', false, 3, ['toppa', 'ryuko']);
      const f = match.fighters[0];
      const added = vi.spyOn(scene.add, 'image');
      const draw = () => {
        const sprites = match.effects.map(() =>
          scene.add.image(0, 0, 'original').setVisible(true),
        );
        fx.draw(match, sprites);
        const bits = added.mock.results
          .map((r) => r.value as Phaser.GameObjects.Image)
          .filter(
            (i) =>
              i.visible &&
              String(i.texture) === 'skill-effects' &&
              Number(i.frame) < 3,
          );
        return { sprites, bits };
      };
      const size = {
        scale: (76 * ART_SCALE) / 320,
        scaleY: (40 * ART_SCALE) / 160,
        flipX: d < 0,
      };
      Object.assign(f, { branch: 16080, age: 10, facing: d });
      expect(draw().bits).toMatchObject([
        { ...size, x: f.x - d * 51 * ART_SCALE },
      ]);
      f.age = 16;
      expect(draw().bits).toMatchObject([
        { ...size, x: f.x + d * 74 * ART_SCALE },
      ]);
      f.age++;
      const shot = spawn(match, 0, 16081, { x: 600, y: -159, facing: d });
      match.effects = [shot];
      for (const clip of [16081, 16074]) {
        Object.assign(shot, { clip, age: 4 });
        const { sprites, bits } = draw();
        expect(sprites[0].visible).toBe(false);
        expect(bits).toMatchObject([
          { ...size, x: shot.x + d * 24 * ART_SCALE, y: GROUND + shot.y },
        ]);
      }
      // A loose bit from a stuck charge still uses its small original sprite.
      shot.originBranch = 16030;
      const loose = draw();
      expect(loose.sprites[0].visible).toBe(true);
      expect(loose.bits).toHaveLength(0);
    },
  );

  it.each([
    [16030, 10, 82],
    [16050, 10, 55],
    [16052, 12, 82],
  ])(
    'ends the wind-up flash when strike %i becomes active',
    (branch, active, height) => {
      const { scene, view, artIn } = boot();
      artIn();
      const fx = view.skillEffects as SkillEffects;
      const match = new Match('practice', false, 3, ['toppa', 'ryuko']);
      const f = match.fighters[0];
      Object.assign(f, { branch, age: active - 1 });
      match.effects = [];
      const added = vi.spyOn(scene.add, 'image');
      fx.draw(match, []);
      const flash = added.mock.results[0].value as Phaser.GameObjects.Image;
      expect(flash).toMatchObject({
        frame: 9,
        y: GROUND - height * ART_SCALE,
        visible: true,
      });
      f.age++;
      fx.draw(match, []);
      expect(flash.visible).toBe(false);
    },
  );

  it('anchors the opening burst to the rim and lets it clear during the plant stop', () => {
    const { scene, view, artIn } = boot();
    artIn();
    const fx = view.skillEffects as SkillEffects;
    const match = new Match('practice', false, 3, ['toppa', 'ryuko']);
    Object.assign(match.fighters[0], { branch: 16061, age: 0, x: 600 });
    const rim = spawn(match, 0, 16010, { x: 778, y: 0 });
    match.effects = [rim];
    const original = scene.add.image(0, 0, 'original').setVisible(true);
    const added = vi.spyOn(scene.add, 'image');
    rim.age = 0;
    fx.draw(match, [original]);
    const burst = added.mock.results[1].value as Phaser.GameObjects.Image;
    expect(burst).toMatchObject({
      frame: 11,
      x: 778,
      y: GROUND,
      visible: true,
    });
    rim.age = 22;
    fx.draw(match, [original]);
    expect(burst.visible).toBe(false);
    expect(original.visible).toBe(true);
  });

  it('keeps the raised drill on the hands until the pose changes and separates the launch from the rapid sparks', () => {
    const { scene, view, artIn } = boot();
    artIn();
    const fx = view.skillEffects as SkillEffects;
    const match = new Match('practice', false, 3, ['toppa', 'ryuko']);
    const [f, other] = match.fighters;
    f.stock = 1;
    other.x = f.x + 150;
    for (const key of [
      { crouch: true },
      { right: true },
      { crouch: true },
      { right: true },
      { right: true, punch: true },
    ]) {
      match.step(key, {});
      match.step(key, {});
    }
    expect(f.branch).toBe(16100);
    const added = vi.spyOn(scene.add, 'image');
    const draw = () => {
      fx.draw(
        match,
        match.effects.map(() =>
          scene.add.image(0, 0, 'original').setVisible(true),
        ),
      );
      return added.mock.results
        .map((r) => r.value as Phaser.GameObjects.Image)
        .filter((i) => i.visible && String(i.texture) === 'skill-effects');
    };
    expect(draw()[1].y).toBeCloseTo(GROUND - 190 * ART_SCALE);
    for (let i = 0; i < 55 && f.age < 54; i++) match.step({}, {});
    expect(f.age).toBe(54);
    expect(draw()[1].x).toBeCloseTo(f.x);
    match.step({}, {});
    expect(draw()[1].x).toBeCloseTo(f.x + 107 * ART_SCALE);
    // Both strikes use the same inherited flash. Only the last hit gets a ring.
    for (const hit of [1, 9]) {
      for (let i = 0; i < 40 && f.hits < hit; i++) match.step({}, {});
      expect(f.hits).toBe(hit);
      match.step({}, {});
      const spark = match.effects.find(
        (e) => e.spark && e.age === 0 && e.clip === e.impact,
      )!;
      expect(spark).toMatchObject({
        originBranch: 16106,
        spark: { kind: hit === 1 ? 6 : 4 },
      });
      const atHit = draw().filter(
        (i) => i.x === spark.x && i.y === GROUND + spark.y,
      );
      expect(atHit.map((i) => i.frame)).toEqual(hit === 1 ? [10] : [10, 9]);
    }
  });

  it('keeps the drill behind the victim, mirrors it and releases it on interruption', () => {
    const { scene, view, artIn } = boot();
    artIn();
    const fx = view.skillEffects as SkillEffects;
    const match = new Match('practice', false, 3, ['shuwa', 'toppa']);
    const drill = spawn(match, 1, 16108, { x: 920, y: -276, facing: -1 });
    drill.age = 9;
    match.effects = [drill];
    const original = scene.add.image(0, 0, 'original');
    const added = vi.spyOn(scene.add, 'image');
    fx.draw(match, [original]);
    const images = added.mock.results.map(
      (r) => r.value as Phaser.GameObjects.Image,
    );
    const bit = images.find((i) => Number(i.frame) === 0)!;
    expect(original.visible).toBe(false);
    expect(bit.flipX).toBe(true);
    expect(bit.x).toBeLessThan(drill.x);
    expect(bit.depth).toBeLessThan(depthOf(FIGHTER_Z - 1, 0));
    match.effects.length = 0;
    fx.draw(match, []);
    expect(images.every((i) => !i.visible)).toBe(true);
  });

  it("draws SHUWA's charge, super and impact accents from his own clock", () => {
    const { scene, view, artIn } = boot();
    artIn();
    const fx = view.skillEffects as SkillEffects;
    const match = new Match('practice', false, 3, ['shuwa', 'toppa']);
    match.effects = [];
    const shuwa = match.fighters[0];
    const added = vi.spyOn(scene.add, 'image');
    const states: [ObjectKey, number][] = [
      [264, 20],
      [278, 90],
      [13229, 20],
      [13229, 60],
      [11278, 20],
      [16011, 20],
      [16011, 40],
      [14347, 35],
      ['14347+32', 5],
      [292, 10],
      [15007, 30],
    ];
    for (const [branch, age] of states) {
      shuwa.branch = branch;
      shuwa.age = age;
      fx.draw(match, []);
    }
    const images = added.mock.results.map(
      (r) => r.value as Phaser.GameObjects.Image,
    );
    expect(images.length).toBeGreaterThan(0);
    expect(images.some((i) => i.visible)).toBe(true);
    expect(images.some((i) => Number(i.frame) === 7)).toBe(true);
    expect(images.some((i) => Number(i.frame) === 11)).toBe(true);
  });

  it.each([
    [15006, 344, 8],
    [15007, 343, 10],
  ])(
    'anchors the giant impact for %i to its spark, then clears it',
    (move, clip, frame) => {
      const { scene, view, artIn } = boot();
      artIn();
      const fx = view.skillEffects as SkillEffects;
      const match = new Match('practice', false, 3, ['shuwa', 'toppa']);
      const shuwa = match.fighters[0];
      shuwa.branch = move;
      const hit = spawn(match, 0, clip, { x: 624, y: -102, facing: -1 });
      shuwa.branch = null;
      hit.age = 6;
      match.effects = [hit];
      const original = scene.add.image(0, 0, 'original');
      const added = vi.spyOn(scene.add, 'image');
      fx.draw(match, [original]);
      const images = added.mock.results.map(
        (r) => r.value as Phaser.GameObjects.Image,
      );
      expect(images[0]).toMatchObject({
        frame,
        x: hit.x,
        y: GROUND + hit.y,
        visible: true,
      });
      expect(original.visible).toBe(true);
      // Guard sparks also carry the move, but never show its hit burst.
      hit.clip = 370;
      fx.draw(match, [original]);
      expect(images.every((i) => !i.visible)).toBe(true);
      hit.clip = clip;
      hit.originBranch = undefined;
      fx.draw(match, [original]);
      expect(images.every((i) => !i.visible)).toBe(true);
    },
  );

  it("draws TOPPA's drill wind-up, fuse marks and impact accents", () => {
    const { scene, view, artIn } = boot();
    artIn();
    const fx = view.skillEffects as SkillEffects;
    const match = new Match('practice', false, 3, ['shuwa', 'toppa']);
    match.effects = [];
    const toppa = match.fighters[1];
    const added = vi.spyOn(scene.add, 'image');
    toppa.branch = 16100;
    toppa.age = 20;
    fx.draw(match, []);
    toppa.branch = 16001;
    toppa.age = 0;
    toppa.marks = [{ x: 500 }, { x: 700 }];
    toppa.fuse = { ticks: 50, action: 16114, offset: 0, z: 80, super: false };
    fx.draw(match, []);
    toppa.fuse = null;
    toppa.marks = [];
    const states: [ObjectKey, number][] = [
      [16150, 10],
      [16152, 10],
      [16061, 5],
      [16131, 5],
      [222, 45],
    ];
    for (const [branch, age] of states) {
      toppa.branch = branch;
      toppa.age = age;
      fx.draw(match, []);
    }
    const images = added.mock.results.map(
      (r) => r.value as Phaser.GameObjects.Image,
    );
    expect(images.length).toBeGreaterThan(0);
    expect(images.some((i) => Number(i.frame) === 9)).toBe(true);
    expect(images.some((i) => Number(i.frame) === 11)).toBe(true);
  });

  it("draws SHUWA's object accents and hides the beam's source sprites", () => {
    const { scene, view, artIn } = boot();
    artIn();
    const fx = view.skillEffects as SkillEffects;
    const match = new Match('practice', false, 3, ['shuwa', 'toppa']);
    match.effects = [271, 233, 227].map((clip) => {
      const effect = spawn(match, 0, clip, { x: 600, y: -100 });
      effect.age = 5;
      return effect;
    });
    const originals = match.effects.map(() =>
      scene.add.image(0, 0, 'original'),
    );
    const added = vi.spyOn(scene.add, 'image');
    fx.draw(match, originals);
    const images = added.mock.results.map(
      (r) => r.value as Phaser.GameObjects.Image,
    );
    expect(originals[0].visible).toBe(false);
    expect(originals.slice(1).every((sprite) => sprite.visible)).toBe(true);
    expect(images.length).toBeGreaterThan(0);
    expect(images.some((i) => Number(i.frame) === 7)).toBe(true);
  });

  it("draws TOPPA's object accents and hides her replaced effect sprites", () => {
    const { scene, view, artIn } = boot();
    artIn();
    const fx = view.skillEffects as SkillEffects;
    const match = new Match('practice', false, 3, ['shuwa', 'toppa']);
    const clips: [number, number][] = [
      [16105, 5],
      [16106, 9],
      [16107, 9],
      [16108, 9],
      [16070, 5],
      [16071, 5],
      [16072, 5],
      [16073, 5],
      [16122, 5],
      [16015, 5],
      [16014, 5],
      [16016, 5],
      [16114, 10],
      [16160, 5],
    ];
    match.effects = clips.map(([clip, age]) => {
      const effect = spawn(match, 1, clip, { x: 700, y: -100 });
      effect.age = age;
      return effect;
    });
    const originals = match.effects.map(() =>
      scene.add.image(0, 0, 'original'),
    );
    const added = vi.spyOn(scene.add, 'image');
    fx.draw(match, originals);
    const images = added.mock.results.map(
      (r) => r.value as Phaser.GameObjects.Image,
    );
    expect(originals.slice(0, 4).every((sprite) => !sprite.visible)).toBe(true);
    expect(originals.slice(4).every((sprite) => sprite.visible)).toBe(true);
    expect(images.length).toBeGreaterThan(0);
    expect(images.some((i) => Number(i.frame) === 9)).toBe(true);
    expect(images.some((i) => Number(i.frame) === 11)).toBe(true);
  });

  it.each([1, -1] as const)(
    'draws both beams across the view from an offscreen muzzle facing %i',
    (facing) => {
      const { scene, view, artIn } = boot();
      artIn();
      const fx = view.skillEffects as SkillEffects;
      const match = new Match('practice', false, 3, ['shuwa', 'ryuko']);
      const edge = match.cameraX + (facing > 0 ? WIDTH : 0);
      const x = edge - facing * (WIDTH + 450);
      const original = scene.add.image(0, 0, 'original');
      const added = vi.spyOn(scene.add, 'image');
      const lines = scene.add.graphics();
      const bands = vi.spyOn(lines, 'fillRect');
      vi.spyOn(scene.add, 'graphics').mockReturnValue(lines);
      for (const clip of [16001, 273]) {
        const beam = spawn(match, 0, clip, { x, y: -163, facing });
        beam.age = 6;
        match.effects = [beam];
        fx.draw(match, [original.setVisible(true)]);
        const core = added.mock.results[0].value;
        const tip = core.x + facing * 160 * core.scale;
        expect((tip - edge) * facing, String(clip)).toBeGreaterThanOrEqual(0);
      }
      const [start, , width] = bands.mock.calls[0];
      expect((start + width - edge) * facing).toBeGreaterThanOrEqual(0);
    },
  );

  it('mirrors FLASH BEAM, follows the lamp and clears the charge on interruption', () => {
    const { scene, view, artIn } = boot();
    artIn();
    const fx = view.skillEffects as SkillEffects;
    const match = new Match('practice', false, 3, ['shuwa', 'toppa']);
    const shuwa = match.fighters[0];
    const beam = spawn(match, 0, 16001, { x: 600, y: -163, facing: -1 });
    const original = scene.add.image(0, 0, 'original');
    const added = vi.spyOn(scene.add, 'image');
    match.effects = [beam];
    for (const [age, clock, frame, alpha] of [
      [6, 0, 4, 1],
      [13, 800, 5, 1],
      [20, 1200, 3, 0.7],
    ]) {
      shuwa.clock = clock;
      beam.age = age;
      fx.draw(match, [original.setVisible(true)]);
      expect(original.visible).toBe(false);
      const core = added.mock.results[0].value;
      expect(core).toMatchObject({ frame, flipX: true, alpha });
      expect(core.x).toBeLessThan(beam.x);
    }
    match.effects = [];
    shuwa.branch = 16000;
    shuwa.age = 53;
    fx.draw(match, []);
    expect(added.mock.results.some((r) => r.value.visible)).toBe(true);
    shuwa.branch = null;
    fx.draw(match, []);
    expect(added.mock.results.every((r) => !r.value.visible)).toBe(true);
  });

  it.each([264, 16000])(
    'keeps only the newest rapid combo count and fades rapid hit sparks for %i',
    (branch) => {
      const { scene, view, artIn } = boot();
      artIn();
      const fx = view.skillEffects as SkillEffects;
      const match = new Match('practice', false, 3, ['shuwa', 'toppa']);
      match.fighters[0].branch = branch;
      const counts = [12, 8, -1, 5, 4].map((age) => {
        const effect = spawn(match, 0, 273, { x: 600, y: -100 });
        effect.who = 'kgt';
        effect.clip = ui.combo.label;
        effect.age = age;
        return effect;
      });
      counts[3].screen = true;
      match.effects = counts;
      const countSprites = counts.map(() => scene.add.image(0, 0, 'original'));
      countSprites[4].visible = false;
      fx.draw(match, countSprites);
      expect(countSprites[0].visible).toBe(false);
      expect(countSprites[1].y).toBe(-96 * ART_SCALE);

      const spark = spawn(match, 0, 233, { x: 600, y: -100 });
      spark.z = 92;
      spark.age = 10;
      const orphan = spawn(match, 0, 233, { x: 600, y: -100 });
      orphan.owner = 99;
      match.effects = [spark, orphan];
      const sparkSprites = match.effects.map(() =>
        scene.add.image(0, 0, 'original'),
      );
      sparkSprites[0].alpha = 1;
      fx.draw(match, sparkSprites);
      expect(sparkSprites[0].alpha).toBeCloseTo(0.6 - 10 / 24);
    },
  );

  it('keeps SPECIUM RAY behind the victim and restores the stage on interruption', () => {
    const { scene, view, artIn } = boot();
    artIn();
    const fx = view.skillEffects as SkillEffects;
    const match = new Match('practice', false, 3, ['shuwa', 'toppa']);
    const shuwa = match.fighters[0];
    const backdrop = vi.spyOn(scene.add, 'rectangle');
    const lines = scene.add.graphics();
    const bands = vi.spyOn(lines, 'fillRect');
    const clear = vi.spyOn(lines, 'clear');
    vi.spyOn(scene.add, 'graphics').mockReturnValue(lines);
    shuwa.branch = 264;
    shuwa.age = 95;
    match.effects = [];
    fx.draw(match, []);
    const shade = backdrop.mock.results[0].value;
    expect(shade.visible).toBe(true);
    expect(shade.depth).toBeGreaterThan(depthOf(12, 0));
    expect(shade.depth).toBeLessThan(depthOf(15, 0));

    shuwa.age = 110;
    const beam = spawn(match, 0, 273, { x: 500, y: -163, facing: -1 });
    const sprite = scene.add.image(0, 0, 'original');
    match.effects = [beam];
    const widthAt = (age: number) => {
      bands.mockClear();
      beam.age = age;
      fx.draw(match, [sprite.setVisible(true)]);
      const [, , length, width] = bands.mock.calls[0];
      expect(length).toBeLessThan(0);
      return width;
    };
    const sustained = widthAt(90);
    expect(lines.depth).toBeLessThan(depthOf(FIGHTER_Z - 1, 0));
    expect(widthAt(0)).toBeGreaterThan(sustained);
    expect(widthAt(190)).toBeGreaterThan(sustained);
    expect(widthAt(215)).toBeLessThan(sustained);

    clear.mockClear();
    shuwa.branch = null;
    match.effects = [];
    fx.draw(match, []);
    expect(clear).toHaveBeenCalledOnce();
    expect(shade.visible).toBe(false);
    expect(backdrop).toHaveBeenCalledOnce();
  });

  it('holds the beam frame on a stopped clock and keeps its originating variant', () => {
    const { scene, view, artIn } = boot();
    artIn();
    const fx = view.skillEffects as SkillEffects;
    const match = new Match('practice', false, 3, ['shuwa', 'toppa']);
    const shuwa = match.fighters[0];
    shuwa.branch = 264;
    shuwa.age = 110;
    const beam = spawn(match, 0, 273, { x: 500, y: -163 });
    beam.age = 15;
    match.effects = [beam];
    const original = scene.add.image(0, 0, 'original');
    const added = vi.spyOn(scene.add, 'image');
    const draw = () => fx.draw(match, [original.setVisible(true)]);
    draw();
    const core = added.mock.results[0].value;
    const count = added.mock.calls.length;
    expect(core.frame).toBe(4);
    draw();
    expect(core.frame).toBe(4);
    shuwa.branch = 278;
    draw();
    expect(core.frame).toBe(4);
    const low = spawn(match, 0, 273, { x: 500, y: -163 });
    low.age = 15;
    match.effects = [low];
    fx.clear();
    draw();
    expect(core.frame).toBe(6);
    expect(added).toHaveBeenCalledTimes(count);
    low.age = 230;
    fx.clear();
    draw();
    expect(core.visible).toBe(false);
    const chained = match.spawnObject(low, 0, {
      flags: 5,
      action: 233,
      offset: 0,
      x: 0,
      y: 0,
      slot: 0,
      z: 0,
    });
    expect(chained?.originBranch).toBe(278);
    fx.clear();
    expect(core.visible).toBe(false);
  });
});

// A generated B.R. route's opening loading screen (a story demo): its
// pack load lands, the demo shows with the given index, and once it ends
// the scene runs the story on to the route's battle.
const passRouteDemo = async (
  view: { select: unknown; [key: string]: unknown },
  completes: unknown[],
  finishLoad: () => void,
  index: number,
) => {
  await vi.waitFor(() => expect(completes).toHaveLength(1));
  finishLoad();
  const demo = view.select as StoryDemo;
  expect(demo).toBeInstanceOf(StoryDemo);
  expect(demo.index).toBe(index);
  demo.done = true;
  stepSelect(view);
};

it.each(['shuwa', 'toppa'] as const)(
  'splits a simultaneous %s mirror greeting and restores solo volume',
  (who) => {
    const { scene, view, sound, audio } = boot();
    const match = new Match('cpu', true, 0, [who, who], 'court', true);
    scene.match = match;
    const play = vi.fn();
    sound.add = () => ({
      play,
      stop: () => {},
      pause: () => {},
      setVolume: () => {},
    });
    audio.exists = () => true;
    const playSounds = () => (view.playMatchSounds as () => void)();
    for (let tick = 0; tick < 400; tick++) {
      match.step({});
      if (match.sounds.some(({ owner }) => owner >= 0)) break;
    }
    expect(match.sounds.map(({ owner }) => owner)).toEqual([0, 1]);
    playSounds();
    expect(play.mock.calls).toEqual([[{ volume: 0.5 }], [{ volume: 0.5 }]]);
    match.sounds.pop();
    playSounds();
    expect(play).toHaveBeenLastCalledWith({ volume: 1 });
  },
);

it('mixes authored voices above effects and only interrupts the same fighter’s last line', () => {
  const { view, sound } = boot();
  const added = new Map<
    string,
    { volume: number; stop: ReturnType<typeof vi.fn>; isPlaying: boolean }
  >();
  Object.assign(sound, {
    add(key: string, { volume }: { volume: number }) {
      const instance = {
        volume,
        stop: vi.fn(),
        play: vi.fn(),
        isPlaying: true,
      };
      added.set(key, instance);
      return instance;
    },
  });
  const play = (key: string, owner = 0) =>
    (view.play as (key: string, owner: number) => void)(key, owner);
  play('shuwa-sound-12');
  play('toppa-sound-9', 1);
  play('shuwa-sound-39');
  play('toppa-sound-30', 1);
  play('ryuko-sound-39');
  expect([...added.values()].map((s) => s.volume)).toEqual([
    1, 1, 0.35, 0.35, 1,
  ]);
  const first = added.get('shuwa-sound-12')!;
  const second = added.get('toppa-sound-9')!;
  expect(first.stop).toHaveBeenCalledTimes(1);
  play('shuwa-sound-16');
  expect(first.stop).toHaveBeenCalledTimes(2);
  expect(second.stop).toHaveBeenCalledTimes(1);
  play('toppa-sound-25', 1);
  const reaction = added.get('toppa-sound-25')!;
  expect(reaction.volume).toBe(0.8);
  play('toppa-sound-25', 1);
  expect(reaction.stop).toHaveBeenCalledTimes(1);
  reaction.isPlaying = false;
  play('toppa-sound-25', 1);
  expect(reaction.stop).toHaveBeenCalledTimes(2);
  expect(second.stop).toHaveBeenCalledTimes(2);
  expect(added.get('shuwa-sound-16')?.volume).toBe(1);
  play('shuwa-sound-15');
  expect(added.get('shuwa-sound-15')?.volume).toBe(0.8);
  const [firstFlinch, secondFlinch] = CHARACTERS.toppa.hitImpact!.flinches;
  play(`toppa-sound-${firstFlinch}`, 1);
  play(`toppa-sound-${secondFlinch}`, 1);
  expect(added.has(`toppa-sound-${secondFlinch}`)).toBe(false);
  added.get(`toppa-sound-${firstFlinch}`)!.isPlaying = false;
  play(`toppa-sound-${secondFlinch}`, 1);
  expect(added.get(`toppa-sound-${secondFlinch}`)?.volume).toBe(0.8);
  play('toppa-sound-27', 1);
  expect(added.get('toppa-sound-27')?.volume).toBe(1);
});

it('plays a sound its fighter’s spec gives a volume at the mix times that volume, his voice at the mix, and RYUKO’s sounds as they are', () => {
  const { view, sound } = boot();
  const added = new Map<string, number>();
  Object.assign(sound, {
    add(key: string, { volume }: { volume: number }) {
      added.set(key, volume);
      return { stop: vi.fn(), play: vi.fn(), isPlaying: false };
    },
  });
  const play = (key: string) => (view.play as (key: string) => void)(key);
  // DELTA's lance clips (HPA-1011), and the sounds he has no volume for: a
  // sound of RYUKO's he keeps and the memory's catch (his effects, since he
  // has a voice), his lines and his reactions.
  const volumes = CHARACTERS.delta.soundVolumes!;
  expect(Object.keys(volumes).length).toBeGreaterThan(0);
  for (const index of Object.keys(volumes)) play(`delta-sound-${index}`);
  play('delta-sound-7');
  play(`delta-sound-${CHARACTERS.delta.memory!.clang}`);
  play('delta-sound-6');
  play('delta-sound-14');
  play('ryuko-sound-37');
  expect(Object.fromEntries(added)).toEqual({
    ...Object.fromEntries(
      Object.entries(volumes).map(([index, volume]) => [
        `delta-sound-${index}`,
        0.35 * volume,
      ]),
    ),
    'delta-sound-7': 0.35,
    [`delta-sound-${CHARACTERS.delta.memory!.clang}`]: 0.35,
    'delta-sound-6': 1,
    'delta-sound-14': 0.8,
    'ryuko-sound-37': 1,
  });
});

it('plays a sound an event gives a gain at that volume, told each time, and a voice one as its fighter’s line (HPA-1081)', () => {
  const { scene, view, sound, audio } = boot();
  const added = new Map<
    string,
    {
      volume: number;
      play: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
    }
  >();
  Object.assign(sound, {
    add(key: string, { volume }: { volume: number }) {
      const instance = {
        volume,
        play: vi.fn(),
        stop: vi.fn(),
        isPlaying: true,
      };
      added.set(key, instance);
      return instance;
    },
  });
  audio.exists = () => true;
  scene.match = new Match('practice', false, 0, ['fivetimes', 'ryuko']);
  const tick = (...sounds: Match['sounds']) => {
    scene.match.sounds = sounds;
    (view.playMatchSounds as () => void)();
  };
  const recall = CHARACTERS.fivetimes.wake!.sounds!.return;
  const [one, three, back] = [8, 3, recall].map((i) => `fivetimes-sound-${i}`);
  tick({ owner: 0, index: 8, gain: 0.32, voice: true });
  expect(added.get(one)!.play).toHaveBeenLastCalledWith({ volume: 0.32 });
  // The next line stops the last; an effect stops neither.
  const stops = added.get(one)!.stop.mock.calls.length;
  tick({ owner: 0, index: recall, gain: 0.5 });
  expect(added.get(back)!.play).toHaveBeenLastCalledWith({ volume: 0.5 });
  expect(added.get(one)!.stop).toHaveBeenCalledTimes(stops);
  tick({ owner: 0, index: 3, gain: 0.35, voice: true });
  expect(added.get(one)!.stop).toHaveBeenCalledTimes(stops + 1);
  expect(added.get(three)!.play).toHaveBeenLastCalledWith({ volume: 0.35 });
  // A cached sound is told its volume again, its own without a gain.
  tick({ owner: 0, index: recall, gain: 1 });
  expect(added.get(back)!.play).toHaveBeenLastCalledWith({ volume: 1 });
  // The same number played unmarked is another voice, at its own level as
  // before, and no line: it stops none. The marked one is cached apart.
  const marked = added.get(one)!;
  const cuts = added.get(three)!.stop.mock.calls.length;
  tick({ owner: 0, index: 8 });
  const unmarked = added.get(one)!;
  expect(unmarked).not.toBe(marked);
  expect(unmarked.volume).toBe(1);
  expect(unmarked.play).toHaveBeenLastCalledWith({ volume: 1 });
  expect(added.get(three)!.stop).toHaveBeenCalledTimes(cuts);
  tick({ owner: 0, index: 8, gain: 0.32, voice: true });
  expect(marked.play).toHaveBeenCalledTimes(2);
  expect(unmarked.play).toHaveBeenCalledOnce();
  // A mirror's lines in one tick share the gain; the unmarked one does not.
  scene.match = new Match('practice', false, 0, ['fivetimes', 'fivetimes']);
  tick(
    { owner: 0, index: 8, gain: 0.32, voice: true },
    { owner: 1, index: 8, gain: 0.32, voice: true },
    { owner: 1, index: 3 },
  );
  expect(marked.play).toHaveBeenLastCalledWith({ volume: 0.16 });
  expect(added.get(three)!.play).toHaveBeenLastCalledWith({ volume: 1 });
  // Both entrances hit the floor in sync. Each copy plays at half gain.
  for (const fighter of scene.match.fighters) fighter.branch = 18130;
  tick(
    { owner: 0, index: 20001, gain: 0.68 },
    { owner: 1, index: 20001, gain: 0.68 },
  );
  const voices = view.voices as typeof added;
  const left = voices.get('0:fivetimes-sound-20001')!;
  const right = voices.get('1:fivetimes-sound-20001')!;
  expect(left.play).toHaveBeenCalledExactlyOnceWith({ volume: 0.34 });
  expect(right.play).toHaveBeenCalledExactlyOnceWith({ volume: 0.34 });
  tick({ owner: 1, index: 20001, gain: 0.68 });
  expect(left.play).toHaveBeenCalledOnce();
  expect(right.play).toHaveBeenNthCalledWith(2, { volume: 0.68 });
  // A gain multiplies the volume the spec gives the clip (DELTA's thrust).
  scene.match = new Match('practice', false, 0, ['delta', 'ryuko']);
  tick({ owner: 0, index: 20000, gain: 0.5 });
  const thrust = added.get('delta-sound-20000')!;
  expect(thrust.volume).toBeCloseTo(0.35 * 0.7, 9);
  const [[{ volume }]] = thrust.play.mock.calls as [[{ volume: number }]];
  expect(volume).toBeCloseTo(0.35 * 0.7 * 0.5, 9);
});

it('boosts calls, ducks other sounds until the last speaker finishes and restores cached outputs', () => {
  const { scene, view, sound, audio, artIn } = boot();
  artIn();
  const gains: ReturnType<typeof vi.fn>[] = [];
  const gainNodes: { disconnect: ReturnType<typeof vi.fn> }[] = [];
  const shapers: {
    curve?: Float32Array;
    disconnect: ReturnType<typeof vi.fn>;
  }[] = [];
  const node = () => ({
    connect: vi.fn((to: unknown) => to),
    disconnect: vi.fn(),
  });
  const destination = {
    context: {
      currentTime: 7,
      createGain() {
        const setTargetAtTime = vi.fn();
        gains.push(setTargetAtTime);
        const gain = { ...node(), gain: { value: 1, setTargetAtTime } };
        gainNodes.push(gain);
        return gain;
      },
      createWaveShaper() {
        const shaper = { ...node(), curve: undefined };
        shapers.push(shaper);
        return shaper;
      },
    },
  };
  const output = node();
  const outputs = new Map<string, ReturnType<typeof node>>();
  const playing = new Map<string, boolean>();
  Object.assign(sound, {
    destination,
    add: (key: string) => {
      const volumeNode = key.startsWith('chung-') ? output : node();
      outputs.set(key, volumeNode);
      return {
        key,
        volumeNode,
        get isPlaying() {
          return playing.get(key);
        },
        stop: () => playing.set(key, false),
        play: () => playing.set(key, true),
      };
    },
  });
  audio.exists = () => true;
  const tick = () => (view.playMatchSounds as () => void)();
  const reset = () => (view.resetIdle as () => void)();
  scene.match = new Match('practice', false, 0, ['ryuko', 'chung']);
  scene.match.sounds = [{ owner: 1, index: 26 }];
  reset();
  tick();
  expect(output.disconnect).not.toHaveBeenCalled();
  scene.match = new Match('practice', false, 0, ['shuwa', 'toppa']);
  reset();
  expect(output.disconnect).toHaveBeenCalledOnce();
  const [voice, ceiling] = shapers.map((s) => s.curve!);
  expect(voice[2560]).toBeGreaterThan(0.38); // +0.25 input
  expect(ceiling[2304]).toBeCloseTo(0.5); // +0.5 summed input
  expect(Math.max(...ceiling)).toBeLessThanOrEqual(0.95);
  expect(Math.min(...ceiling)).toBeGreaterThanOrEqual(-0.95);
  scene.match.sounds = [
    { owner: 0, index: 12 },
    { owner: 1, index: 9 },
  ];
  tick();
  expect(outputs.get('shuwa-sound-12')!.connect).toHaveBeenCalledWith(
    shapers[0],
  );
  expect(gains[0]).toHaveBeenCalledWith(0.75, 7, 0.012);
  expect(gains[1]).toHaveBeenCalledWith(0.5, 7, 0.012);
  playing.set('shuwa-sound-12', false);
  scene.match.sounds = [];
  tick();
  expect(gains[1]).toHaveBeenCalledOnce();
  scene.match.sounds = [{ owner: 1, index: 25 }];
  tick();
  expect(gains[1]).toHaveBeenLastCalledWith(1, 7, 0.045);
  scene.match.sounds = [{ owner: 0, index: 12 }];
  tick();
  expect(gains[1]).toHaveBeenLastCalledWith(0.5, 7, 0.012);
  playing.set('shuwa-sound-12', false);
  scene.match.sounds = [];
  const hold = vi.spyOn(scene.match, 'packHold').mockReturnValue(true);
  (view.update as (time: number, delta: number) => void)(0, 10);
  expect(gains[1]).toHaveBeenLastCalledWith(1, 7, 0.045);
  hold.mockRestore();
  // 5-TIMES's own sounds that are no line duck with the effects, as a voiced
  // fighter's do, not with the opponent's (HPA-1081).
  scene.match = new Match('practice', false, 0, ['fivetimes', 'ryuko']);
  reset();
  scene.match.sounds = [
    { owner: 0, index: 20001, gain: 0.5 },
    { owner: 1, index: 9 },
  ];
  tick();
  expect(outputs.get('fivetimes-sound-20001')!.connect).toHaveBeenCalledWith(
    gainNodes[0],
  );
  expect(outputs.get('ryuko-sound-9')!.connect).toHaveBeenCalledWith(
    gainNodes[1],
  );
  // The number played unmarked is one of his effects, and ducks nothing.
  scene.match.sounds = [{ owner: 0, index: 8 }];
  tick();
  expect(outputs.get('fivetimes-sound-8')!.connect).toHaveBeenCalledWith(
    gainNodes[0],
  );
  expect(gains[1]).toHaveBeenLastCalledWith(1, 7, 0.045);
  // A line his event marks goes into the sum, past the lines' lift, so it keeps
  // its gain; it ducks the rest as any line.
  scene.match.sounds = [{ owner: 0, index: 8, gain: 0.32, voice: true }];
  tick();
  expect(outputs.get('fivetimes-sound-8')!.connect).toHaveBeenCalledWith(
    gainNodes[3],
  );
  expect(gains[1]).toHaveBeenLastCalledWith(0.5, 7, 0.012);
  playing.set('fivetimes-sound-8', false);
  scene.match.sounds = [];
  tick();
  expect(gains[1]).toHaveBeenLastCalledWith(1, 7, 0.045);
  // A lethal VOLTEKKA lands while the attack call is still playing.
  // The victim has priority in either seat, including on a double KO.
  scene.match = new Match('practice', false, 0, ['delta', 'saiba']);
  reset();
  scene.match.sounds = [
    { owner: 0, index: 20015 },
    { owner: 1, index: 16 },
  ];
  tick();
  expect(outputs.get('delta-sound-20015')!.connect).toHaveBeenCalledWith(
    shapers[0],
  );
  expect(outputs.get('saiba-sound-16')!.connect).toHaveBeenCalledWith(
    shapers[2],
  );
  expect(gains[3]).toHaveBeenLastCalledWith(0.28, 7, 0.012);
  expect(gains[0]).toHaveBeenLastCalledWith(0.52, 7, 0.012);
  scene.match.sounds = [{ owner: 0, index: 16 }];
  tick();
  expect(outputs.get('delta-sound-16')!.connect).toHaveBeenCalledWith(
    shapers[2],
  );
  scene.match.sounds = [];
  playing.set('saiba-sound-16', false);
  tick();
  expect(gains[3]).toHaveBeenCalledOnce();
  playing.set('delta-sound-16', false);
  tick();
  expect(gains[3]).toHaveBeenLastCalledWith(1, 7, 0.08);
  expect(gains[0]).toHaveBeenLastCalledWith(1, 7, 0.045);
  scene.match = new Match('practice', false, 0, ['ryuko', 'chung']);
  reset();
  expect(output.connect).toHaveBeenLastCalledWith(destination);
  for (const mixed of [...gainNodes, ...shapers])
    expect(mixed.disconnect).toHaveBeenCalledOnce();
  view.select = new CharacterSelect();
  scene.match = new Match('practice', false, 0, ['shuwa', 'toppa']);
  reset();
  expect(shapers).toHaveLength(3);
  view.select = null;
});

it('restores the stage mix when the same court track plays without an authored fighter', () => {
  const { view, scene, sound, audio } = boot();
  const play = vi.fn();
  sound.get = () => ({
    play,
    stop: () => {},
    pause: () => {},
    setVolume: () => {},
  });
  audio.exists = () => true;
  view.cue = STAGES.court.sounds[0];
  for (const who of [
    'toppa',
    'shuwa',
    'ryuko',
    'delta',
    'fivetimes',
  ] as const) {
    scene.match = new Match('practice', false, 0, ['chung', who]);
    (view.playMusic as () => void)();
    expect(play).toHaveBeenLastCalledWith({
      volume: who === 'ryuko' ? 1 : 0.25,
    });
  }
});

it('retunes the playing stage track as a voiced summon enters and leaves', () => {
  const { view, scene, sound, audio } = boot();
  const play = vi.fn();
  const setVolume = vi.fn();
  sound.get = () => ({ play, stop: () => {}, pause: () => {}, setVolume });
  audio.exists = () => true;
  const match = new Match('practice', false, 0, ['ryuko', 'chung'], 'court');
  scene.match = match;
  view.cue = STAGES.court.sounds[0];
  (view.playMusic as () => void)();
  expect(play).toHaveBeenLastCalledWith({ volume: 1 });

  const summoned = match.summon('toppa', 1)!;
  (view.installSeat as (index: number, f: Fighter) => void)(
    match.fighters.indexOf(summoned),
    summoned,
  );
  expect(setVolume).toHaveBeenLastCalledWith(0.25);
  expect(play).toHaveBeenCalledTimes(1);

  (match as unknown as { nextRound(): void }).nextRound();
  (view.resetIdle as () => void)();
  expect(setVolume).toHaveBeenLastCalledWith(1);
  expect(play).toHaveBeenCalledTimes(1);
});

// The Escape and R keydowns, and one screen step through the scene's
// dispatcher.
const esc = (view: { [key: string]: unknown }) =>
  (view.keydown as (e: unknown) => void)({
    code: 'Escape',
    repeat: false,
    target: {},
    preventDefault: () => {},
  });
const r = (view: { [key: string]: unknown }) =>
  (view.keydown as (e: unknown) => void)({
    code: 'KeyR',
    repeat: false,
    target: {},
    preventDefault: () => {},
  });
const stepSelect = (view: { [key: string]: unknown }) =>
  (view.stepSelect as (input: object) => void)({});
// One keydown/keyup through the scene's own listeners, and the tick's
// controls they produce.
const keys = (view: { [key: string]: unknown }) => ({
  down: (
    code: string,
    target: object = {},
    repeat = false,
    modifiers: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {},
  ) => {
    let prevented = false;
    (view.keydown as (e: unknown) => void)({
      code,
      repeat,
      target,
      ...modifiers,
      preventDefault: () => void (prevented = true),
    });
    return prevented;
  },
  up: (code: string) => (view.keyup as (e: unknown) => void)({ code }),
});
const controls = (view: { [key: string]: unknown }) =>
  [...(view.controls as () => Set<string>)()].sort();
// A standard-mapping pad snapshot for the scene's own poll (HPA-1219), and
// the navigator stub whose getGamepads returns the given native slots.
const pad = (pressed: number[], index: number, id?: string) => ({
  index,
  mapping: 'standard',
  ...(id !== undefined ? { id } : {}),
  buttons: Array.from({ length: 17 }, (_, button) => ({
    pressed: pressed.includes(button),
  })),
  axes: [0, 0],
});
const pads = (slots: (ReturnType<typeof pad> | null)[]) =>
  vi.stubGlobal('navigator', { getGamepads: () => slots });
const poll = (view: { [key: string]: unknown }) =>
  (view.pollInput as () => void)();
// After a boundary: the pad's still-held punch reads neutral, then a release
// and fresh press plays.
const expectPadBlockedUntilRepress = (
  view: { [key: string]: unknown },
  slots: ReturnType<typeof pad>[],
) => {
  poll(view);
  expect(controls(view)).toEqual([]);
  slots[0] = pad([], 0);
  poll(view);
  slots[0] = pad([2], 0);
  poll(view);
  expect(controls(view)).toEqual(['punch']);
};

it('keeps the pause a match was under when the menu changes the fighter', () => {
  const { scene, artIn } = boot();
  artIn();
  scene.togglePause();
  scene.setModal(true);
  scene.setFighter('zoma');
  // The reset inside the dialog holds the pause it found.
  expect(scene.paused).toBe(true);
  scene.setModal(false);
  expect(scene.paused).toBe(true);
});

it('keeps the pause for a fighter whose art is still loading when the menu closes', () => {
  const { scene, view, finishLoad } = boot();
  scene.togglePause();
  scene.setModal(true);
  scene.setFighter('zoma');
  expect(view.loading).toBe(true);
  scene.setModal(false);
  finishLoad();
  expect(view.loading).toBe(false);
  expect(scene.paused).toBe(true);
});

it('leaves an unpaused match unpaused across a menu change', () => {
  const { scene, artIn } = boot();
  artIn();
  scene.setModal(true);
  scene.setFighter('zoma');
  scene.setModal(false);
  expect(scene.paused).toBe(false);
});

it('restores the pause when the menu closes without changing anything', () => {
  const { scene } = boot();
  scene.togglePause();
  scene.setModal(true);
  scene.setModal(false);
  expect(scene.paused).toBe(true);
});

it('lets a menu reset unpause, as before', () => {
  const { scene, artIn } = boot();
  artIn();
  scene.togglePause();
  scene.reset('practice');
  expect(scene.paused).toBe(false);
});

it('applies the practice wind now, gates it outside free practice, and carries it across resets', () => {
  const { scene, view, artIn } = boot();
  artIn();
  const windy = { ...scene.match.practice, wind: 'galeLeft' as const };
  scene.setPractice(windy);
  expect(scene.match.mode).toBe('practice');
  expect(scene.match.wind).toEqual({ dir: -1, gale: true });
  // A practice reset begins a fresh match with the standing wind.
  scene.reset('practice');
  expect(scene.match.mode).toBe('practice');
  expect(scene.match.wind).toEqual({ dir: -1, gale: true });
  // Vs. CPU reads the same practice settings and stays windless.
  scene.reset('cpu');
  expect(scene.match.mode).toBe('cpu');
  expect(scene.match.versus).toBe(false);
  expect(scene.match.wind).toEqual(WIND_OFF);
  // So does a direct change while that match is live.
  scene.setPractice(windy);
  expect(scene.match.wind).toEqual(WIND_OFF);
  // A local VS joins as a CPU-mode round with no CPU in the second seat.
  view.joined = true;
  scene.reset('cpu');
  expect(scene.match.versus).toBe(true);
  expect(scene.match.wind).toEqual(WIND_OFF);
  scene.setPractice(windy);
  expect(scene.match.wind).toEqual(WIND_OFF);
});

it('opens the character select unpaused, dropping the held pause', () => {
  const { scene, view } = boot();
  scene.togglePause();
  scene.setModal(true);
  scene.openSelect();
  scene.setModal(false);
  expect(view.select).toBeInstanceOf(CharacterSelect);
  expect(scene.paused).toBe(false);
});

it('keeps a pause taken while the dialog is up', () => {
  const { scene, view } = boot();
  scene.setModal(true);
  view.blur();
  scene.setModal(false);
  expect(scene.paused).toBe(true);
});

it('drops a menu reset still loading when the character select opens', () => {
  const { scene, view, finishLoad } = boot();
  scene.togglePause();
  scene.setModal(true);
  scene.setFighter('zoma');
  expect(view.loading).toBe(true);
  scene.openSelect();
  scene.setModal(false);
  finishLoad();
  expect(view.select).toBeInstanceOf(CharacterSelect);
  expect(view.loading).toBe(false);
  expect(scene.paused).toBe(false);
});

it('keeps a pause taken while a reset is still loading', () => {
  const { scene, view, finishLoad } = boot();
  scene.setModal(true);
  scene.setFighter('zoma');
  view.blur();
  scene.setModal(false);
  finishLoad();
  expect(scene.paused).toBe(true);
});

it('keeps a resume pressed while a menu reset is still loading', () => {
  const { scene, finishLoad } = boot();
  scene.togglePause();
  scene.setModal(true);
  scene.setFighter('zoma');
  scene.setModal(false);
  scene.togglePause();
  finishLoad();
  expect(scene.paused).toBe(false);
});

it('opens the title when Escape is pressed on the character select', () => {
  vi.stubGlobal('HTMLElement', class {});
  const { scene, view } = boot();
  scene.openSelect();
  expect(view.select).toBeInstanceOf(CharacterSelect);
  (view.keydown as (e: unknown) => void)({
    code: 'Escape',
    repeat: false,
    target: {},
    preventDefault: () => {},
  });
  expect(view.select).toBeInstanceOf(Title);
});

// HPA-1219: the 2P join is session state on the scene (joined), mirrored
// from the VS select before it starts anything and carried across R and the
// post-match return; the title and story/TEAM VS entry end it.
it('keeps a joined VS select across R and ends it at the title', () => {
  vi.stubGlobal('HTMLElement', class {});
  const { view } = boot();
  view.select = new CharacterSelect();
  (view.stepSelect as (one: object, two?: object) => void)({}, { punch: true });
  expect(view.joined).toBe(true);
  expect((view.select as CharacterSelect).joined).toBe(true);
  // R recreates the select with both independent cursors still joined.
  r(view);
  expect((view.select as CharacterSelect).joined).toBe(true);
  // The title ends the session, so its VS entry opens unjoined.
  esc(view);
  expect(view.select).toBeInstanceOf(Title);
  expect(view.joined).toBe(false);
  (view.select as Title).done = 'vs';
  stepSelect(view);
  expect(view.select).toBeInstanceOf(CharacterSelect);
  expect((view.select as CharacterSelect).joined).toBe(false);
  // R over that unjoined select recreates an unjoined one too.
  r(view);
  expect((view.select as CharacterSelect).joined).toBe(false);
});

// HPA-1082: the form chip's cap, in the select the scene is showing.
it('caps the form chip for whoever pressed last, and for each side once 2P joins', () => {
  const { scene, view } = boot();
  const [one, two] = view.inputs as [InputStream, InputStream];
  const cap = view.exCap as (side: number) => string | null;
  view.select = new CharacterSelect();
  expect(cap(0)).toBe('E');
  // Both players' controls drive the one cursor of an unjoined select.
  two.key('Quote', true);
  expect(cap(0)).toBe("'");
  two.pad(pad([], 1));
  two.pad(pad([4], 1));
  expect(cap(0)).toBe('LB');
  one.key('KeyE', true);
  expect(cap(0)).toBe('E');
  view.select = new CharacterSelect(undefined, false, null, true);
  expect([cap(0), cap(1)]).toEqual(['E', 'LB']);
  // With no pad left for 2P, the key is the way in.
  const config = structuredClone(defaultControls());
  config[1].slot = null;
  scene.setModal(true);
  scene.setBindings(toBindings(config));
  expect(cap(1)).toBe("'");
});

it('returns a joined VS to a joined select after the match, never an unjoined one', () => {
  const { view } = boot();
  view.joined = true;
  (view.matchOver as () => void)();
  expect((view.select as CharacterSelect).joined).toBe(true);
  view.joined = false;
  (view.matchOver as () => void)();
  expect((view.select as CharacterSelect).joined).toBe(false);
});

it('clears the join when TEAM VS or story opens, before their loads land', async () => {
  const { view, completes, finishLoad } = boot();
  view.joined = true;
  (view.openTeamSelect as () => void)();
  expect(view.joined).toBe(false);
  expect(view.loading).toBe(true);
  await vi.waitFor(() => expect(completes).toHaveLength(1));
  finishLoad();
  const team = view.select as CharacterSelect;
  expect(team).toBeInstanceOf(CharacterSelect);
  expect(team.joined).toBe(false);
  // Story's own select entry is unjoined as well.
  view.joined = true;
  view.select = new Title();
  (view.select as Title).done = 'story';
  stepSelect(view);
  expect((view.select as CharacterSelect).story).toBe(true);
  expect(view.joined).toBe(false);
});

it('ends the join at an explicit opponent mode change, not on an ordinary reset', () => {
  const { scene, view } = boot();
  // The Menu's Opponent pick goes through setOpponentMode when it changes
  // the mode: the 2P seat leaves, so the next VS select opens solo.
  view.joined = true;
  (view.setOpponentMode as (mode: string) => void)('cpu');
  expect(view.joined).toBe(false);
  scene.openSelect();
  expect((view.select as CharacterSelect).joined).toBe(false);
  // R, the fighter/opponent cards and the stage reset ordinarily and keep
  // the seat.
  view.joined = true;
  (view.reset as (mode: string) => void)('cpu');
  expect(view.joined).toBe(true);
  scene.openSelect();
  expect((view.select as CharacterSelect).joined).toBe(true);
});

it('leaves the menu’s practice and CPU exits unjoined', () => {
  const { scene, view, artIn } = boot();
  artIn();
  for (const mode of ['practice', 'cpu'] as const) {
    view.joined = true;
    scene.setOpponentMode(mode);
    expect(view.joined).toBe(false);
    expect(scene.match.mode).toBe(mode);
    expect(scene.match.versus).toBe(false);
  }
});

// HPA-1219: a joined VS is a real two-human round — Match.versus, forced to
// the CPU mode's rounds, each seat on its own word.
it('starts a joined select as a local CPU-mode round with both seats human', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const { scene, view, artIn } = boot();
  artIn();
  view.select = new CharacterSelect();
  (view.stepSelect as (one: Input, two?: Input) => void)({}, { punch: true });
  expect(view.joined).toBe(true);
  (view.select as CharacterSelect).done = ['ryuko', 'zoma'];
  stepSelect(view);
  expect(view.select).toBeNull();
  expect(scene.match.mode).toBe('cpu');
  expect(scene.match.versus).toBe(true);
  // The select's own VS entry, not a menu CPU match: the walk-in and the
  // select's globals.
  expect(scene.match.vs).toBe(true);
  // Each player's own word reaches its seat; the other's does not.
  const calls: [Input, Input | undefined][] = [];
  const step = scene.match.step.bind(scene.match);
  scene.match.step = (one = {}, two) => {
    calls.push([one, two]);
    step(one, two);
  };
  const key = keys(view);
  key.down('KeyG'); // 1P's punch
  key.down('Period'); // 2P's kick
  (view.update as (t: number, d: number) => void)(0, 250);
  const both = calls.find(([one, two]) => one.punch && two?.kick);
  expect(both).toBeDefined();
  expect(both![1]).not.toHaveProperty('punch');
});

it('starts a joined initial practice select’s stage change as a local round', () => {
  const { scene, view, artIn } = boot();
  artIn();
  view.joined = true;
  view.select = new CharacterSelect();
  // No select screen chose the pair, so no walk-in globals; the mode still
  // resolves to a real round with the 2P human seated.
  scene.setStage('park');
  expect(view.select).toBeNull();
  expect(scene.match.mode).toBe('cpu');
  expect(scene.match.versus).toBe(true);
});

it('drops a previous TEAM VS roster when 2P joins the VS single select', () => {
  const { scene, view, artIn } = boot();
  artIn();
  (view as unknown as { teams: unknown }).teams = [
    [
      { who: 'ryuko', palette: 0 },
      { who: 'zoma', palette: 0 },
      { who: 'kiki', palette: 0 },
    ],
    [
      { who: 'chung', palette: 0 },
      { who: 'amiro', palette: 0 },
      { who: 'giant', palette: 0 },
    ],
  ];
  scene.reset('cpu');
  expect(scene.match.teams).not.toBeNull();
  scene.setStage('park');
  expect(scene.match.teams).not.toBeNull();
  scene.openSelect();
  (view.stepSelect as (one: Input, two?: Input) => void)({}, { punch: true });
  expect(view.joined).toBe(true);
  scene.setStage('court');
  expect(scene.match.teams).toBeNull();
  expect(scene.match.mode).toBe('cpu');
  expect(scene.match.versus).toBe(true);
});

it('keeps the join through R, the fighter and opponent cards, and the stage', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const { scene, view, artIn } = boot();
  artIn();
  const local = () => {
    expect(view.joined).toBe(true);
    expect(scene.match.versus).toBe(true);
  };
  view.joined = true;
  scene.reset('cpu');
  local();
  scene.setFighter('zoma');
  local();
  scene.setOpponent('kiki');
  local();
  scene.setStage('park');
  local();
  r(view);
  local();
});

it('reports the loading match’s versus over a still-visible joined select', () => {
  const { view, statuses, finishFile } = boot();
  (view.report as () => void)();
  expect(statuses.at(-1)?.versus).toBe(false);
  // A select still up reports the session's join...
  view.joined = true;
  view.select = new CharacterSelect();
  (view.report as () => void)();
  expect(statuses.at(-1)?.versus).toBe(true);
  // ...until a match loads over it: its own snapshot wins.
  type WhenReady = (m: Match, then: () => void) => void;
  (view.whenReady as WhenReady)(
    new Match('cpu', true, 0, ['ryuko', 'zoma']),
    () => {},
  );
  expect(statuses.at(-1)?.versus).toBe(false);
  // A newer local request supersedes it, and a stale load's files landing
  // change nothing.
  (view.whenReady as WhenReady)(
    new Match(
      'cpu',
      true,
      0,
      ['ryuko', 'kiki'],
      'park',
      false,
      null,
      undefined,
      undefined,
      undefined,
      true,
    ),
    () => {},
  );
  expect(statuses.at(-1)?.versus).toBe(true);
  finishFile('stage-court');
  finishFile('fighter-zoma');
  finishFile('fighter-ryuko');
  (view.report as () => void)();
  expect(statuses.at(-1)?.versus).toBe(true);
});

it('publishes seats only for the live match, clears them stale, and dedups unchanged reports', () => {
  const { scene, view, statuses } = boot();
  const report = (events?: AchievementFact[]) =>
    (view.report as (events?: AchievementFact[]) => void)(events);
  report();
  expect(statuses.at(-1)).toMatchObject({
    screen: 'battle',
    loading: false,
    seatWait: false,
  });
  expect(statuses.at(-1)?.seats?.map((seat) => seat.key)).toEqual([
    'ryuko',
    'zoma',
  ]);
  expect(statuses.at(-1)?.choice).toBeUndefined();
  // An unchanged snapshot is not republished, seats and all.
  const delivered = statuses.length;
  report();
  expect(statuses).toHaveLength(delivered);
  // A fact batch still delivers once, and is never replayed.
  const fact: AchievementFact = { type: 'round-won', perfect: true };
  report([fact]);
  expect(statuses).toHaveLength(delivered + 1);
  expect(statuses.at(-1)?.achievementEvents).toEqual([fact]);
  report();
  expect(statuses).toHaveLength(delivered + 1);

  // A superseding match on the wire hides the seats and the wait.
  type WhenReady = (m: Match, then: () => void) => void;
  (view.whenReady as WhenReady)(
    new Match('cpu', false, 0, ['ryuko', 'kiki'], 'park'),
    () => {},
  );
  expect(statuses.at(-1)).toMatchObject({ loading: true });
  expect(statuses.at(-1)?.seats).toBeUndefined();
  expect(statuses.at(-1)?.seatWait).toBeUndefined();

  // A screen over the match clears them too, naming its own screen.
  scene.openSelect();
  expect(statuses.at(-1)).toMatchObject({
    screen: 'character select',
    loading: false,
  });
  expect(statuses.at(-1)?.seats).toBeUndefined();
  expect(statuses.at(-1)?.seatWait).toBeUndefined();

  // Back on the live match they return.
  view.select = null;
  view.wanted = undefined;
  report();
  expect(statuses.at(-1)?.screen).toBe('battle');
  expect(statuses.at(-1)?.seats).toHaveLength(2);
});

it('steps solo play as one merged word with no second seat', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const { scene, view, artIn } = boot();
  artIn();
  scene.reset('practice');
  const calls: [Input, Input | undefined][] = [];
  const step = scene.match.step.bind(scene.match);
  scene.match.step = (one = {}, two) => {
    calls.push([one, two]);
    step(one, two);
  };
  const key = keys(view);
  key.down('Comma'); // 2P's punch plays the solo match
  (view.update as (t: number, d: number) => void)(0, 250);
  expect(calls.length).toBeGreaterThan(0);
  expect(calls.every(([, two]) => two === undefined)).toBe(true);
  expect(calls.some(([one]) => one.punch)).toBe(true);
});

it('hands a lone Pad 2 attack to the VS select and joins on it', () => {
  const { view } = boot();
  view.select = new CharacterSelect();
  pads([null, pad([], 1)]);
  poll(view); // connects neutral
  pads([null, pad([2], 1)]);
  poll(view);
  const words = (view.readInputs as () => [Input, Input])();
  expect(words[0]).toEqual({});
  (view.stepSelect as (one: Input, two?: Input) => void)(...words);
  expect((view.select as CharacterSelect).joined).toBe(true);
});

it('still pauses on Escape during a match', () => {
  vi.stubGlobal('HTMLElement', class {});
  const { scene, view } = boot();
  (view.keydown as (e: unknown) => void)({
    code: 'Escape',
    repeat: false,
    target: {},
    preventDefault: () => {},
  });
  expect(scene.paused).toBe(true);
});

// HPA-1219 baseline pins: the input extraction and local VS must keep these.
it('queues two quick taps as two fresh edges, a low tick apart', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const { view } = boot();
  const key = keys(view);
  // Both presses land before a tick: the counted queue must not merge them
  // into one hold.
  key.down('KeyG');
  key.up('KeyG');
  key.down('KeyG');
  key.up('KeyG');
  expect(controls(view)).toEqual(['punch']);
  // The second press waits for a tick with the bit low (lastNow).
  expect(controls(view)).toEqual([]);
  expect(controls(view)).toEqual(['punch']);
  expect(controls(view)).toEqual([]);
});

it('ignores game keys in editable fields and on a focused button', () => {
  class Element {}
  class Button {}
  vi.stubGlobal('HTMLElement', Element);
  vi.stubGlobal('HTMLButtonElement', Button);
  const { view } = boot();
  const key = keys(view);
  for (const tagName of ['INPUT', 'SELECT', 'TEXTAREA']) {
    const field = Object.assign(new Element(), { tagName });
    expect(key.down('KeyG', field)).toBe(false);
    expect(controls(view)).toEqual([]);
  }
  // A focused button keeps its keys for its own activation; the scene
  // neither prevents nor queues them.
  const button = Object.assign(new Button(), { tagName: 'BUTTON' });
  expect(key.down('KeyG', button)).toBe(false);
  expect(controls(view)).toEqual([]);
  // Outside those targets a bound key is prevented and queued.
  expect(key.down('KeyG')).toBe(true);
  expect(controls(view)).toEqual(['punch']);
});

it('leaves browser shortcuts out of the game inputs', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const { view } = boot();
  const key = keys(view);
  expect(key.down('KeyL', {}, false, { ctrlKey: true })).toBe(false);
  expect(key.down('Slash', {}, false, { metaKey: true })).toBe(false);
  expect(key.down('KeyG', {}, false, { altKey: true })).toBe(false);
  expect(controls(view)).toEqual([]);
  // The same keys without a browser modifier still play.
  expect(key.down('KeyL')).toBe(true);
  expect(controls(view)).toEqual(['iori']);
});

it('leaves Enter to a focused button on the mode select', () => {
  class Element {}
  class Button {}
  vi.stubGlobal('HTMLElement', Element);
  vi.stubGlobal('HTMLButtonElement', Button);
  const { view } = boot();
  const key = keys(view);
  const background = new CharacterSelect([[0, 0]], true);
  background.done = ['ryuko', 'ryuko'];
  view.select = new ModeSelect(background);
  // Enter has its own guard there: a focused DOM button keeps it for its
  // own activation, so the scene neither prevents it nor queues punch.
  const button = Object.assign(new Button(), { tagName: 'BUTTON' });
  expect(key.down('Enter', button)).toBe(false);
  expect(controls(view)).toEqual([]);
  // On the canvas the same key is the mode select's confirm (punch).
  expect(key.down('Enter')).toBe(true);
  expect(controls(view)).toEqual(['punch']);
});

it('drops queued presses and held keys at the pause and menu boundaries', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const { scene, view } = boot();
  const key = keys(view);
  // A press queued before the pause is dropped by the pause itself.
  key.down('KeyG');
  scene.togglePause();
  expect(controls(view)).toEqual([]);
  // A key pressed while paused is not a press, and resuming drops it too:
  // it needs a fresh keydown.
  key.down('KeyH');
  scene.togglePause();
  expect(controls(view)).toEqual([]);
  key.up('KeyH');
  // A queued tap is dropped when the Menu opens, before any close.
  key.down('KeyJ');
  key.up('KeyJ');
  scene.setModal(true);
  expect(controls(view)).toEqual([]);
  // A key pressed while the Menu is up is not a press, and closing drops
  // it too.
  key.down('KeyD');
  scene.setModal(false);
  expect(controls(view)).toEqual([]);
  key.up('KeyD');
  // The key held across the pause still needs its release.
  key.up('KeyG');
  key.down('KeyG');
  expect(controls(view)).toEqual(['punch']);
});

// HPA-1219: the scene's own pad polling, system edges and their boundaries.
it('merges both pads’ and 2P’s keys into the one solo word', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const { view } = boot();
  pads([pad([], 0), pad([], 1)]);
  poll(view); // both pads connect neutral
  pads([pad([2], 0), pad([0], 1)]);
  poll(view);
  // Pad 1's punch and Pad 2's kick both play the solo match.
  expect(controls(view)).toEqual(['kick', 'punch']);
  const key = keys(view);
  key.down('Comma'); // 2P's punch, already held by Pad 2
  expect(controls(view)).toEqual(['kick', 'punch']);
  key.down('ArrowRight'); // 2P's right
  expect(controls(view)).toEqual(['kick', 'punch', 'right']);
});

it('seeds a connected or reconnected pad without a synthetic press', () => {
  const { view } = boot();
  const slots: (ReturnType<typeof pad> | null)[] = [pad([2], 0)];
  pads(slots);
  // Connected with punch already held: no press until it is neutral again.
  poll(view);
  expect(controls(view)).toEqual([]);
  slots[0] = pad([2], 0);
  poll(view);
  expect(controls(view)).toEqual([]);
  slots[0] = pad([], 0);
  poll(view);
  slots[0] = pad([2], 0);
  poll(view);
  expect(controls(view)).toEqual(['punch']);
  // Reconnecting with the attack still held is not a press either.
  slots[0] = null;
  poll(view);
  expect(controls(view)).toEqual([]);
  slots[0] = pad([2], 0);
  poll(view);
  expect(controls(view)).toEqual([]);
});

it('ignores pad system buttons behind a runtime error overlay', () => {
  const menu = vi.fn();
  const { scene, view } = boot(menu);
  const slots = [pad([], 0), null];
  pads(slots);
  poll(view);
  view.error = 'boom';
  scene.paused = true;
  slots[0] = pad([9], 0);
  poll(view);
  expect(menu).not.toHaveBeenCalled();
  slots[0] = pad([], 0);
  poll(view);
  slots[0] = pad([8], 0);
  poll(view);
  expect(menu).not.toHaveBeenCalled();
  expect(scene.paused).toBe(true);
});

it('discards a gameplay press made while loading and keeps it blocked', () => {
  const { view } = boot();
  const slots = [pad([], 0)];
  pads(slots);
  poll(view);
  view.loading = true;
  slots[0] = pad([2], 0);
  poll(view);
  view.loading = false;
  expect(controls(view)).toEqual([]);
  // Still held after the load: neutral until released.
  poll(view);
  expect(controls(view)).toEqual([]);
  slots[0] = pad([], 0);
  poll(view);
  slots[0] = pad([2], 0);
  poll(view);
  expect(controls(view)).toEqual(['punch']);
});

it('keeps Start pressed as a loading match begins, while seeding its gameplay input', () => {
  const menu = vi.fn();
  const { scene, view, packIn, finishFile } = boot(menu);
  const slots = [pad([], 0)];
  pads(slots);
  packIn();
  poll(view);
  scene.reset('cpu');
  expect(view.loading).toBe(true);
  poll(view);
  slots[0] = pad([2, 9], 0);
  finishFile('stage-court');
  expect(view.loading).toBe(false);
  poll(view);
  expect(menu).toHaveBeenCalledTimes(1);
  expect(controls(view)).toEqual([]);
  slots[0] = pad([], 0);
  poll(view);
  slots[0] = pad([2], 0);
  poll(view);
  expect(controls(view)).toEqual(['punch']);
  slots[0] = pad([], 0);
  poll(view);
  slots[0] = pad([9], 0);
  poll(view);
  expect(menu).toHaveBeenCalledTimes(2);
});

it('keeps View pressed as a loading match begins', () => {
  const { scene, view, packIn, finishFile } = boot();
  const slots = [pad([], 0)];
  pads(slots);
  packIn();
  poll(view);
  scene.reset('cpu');
  expect(view.loading).toBe(true);
  poll(view);
  slots[0] = pad([8], 0);
  finishFile('stage-court');
  expect(view.loading).toBe(false);
  expect(scene.paused).toBe(false);
  poll(view);
  expect(scene.paused).toBe(true);
});

it('blocks a pad attack held across a pause, and presses made during it', () => {
  const { scene, view } = boot();
  pads([pad([], 0)]);
  poll(view);
  pads([pad([2], 0)]);
  poll(view);
  expect(controls(view)).toEqual(['punch']);
  scene.togglePause();
  expect(controls(view)).toEqual([]);
  poll(view); // still held
  expect(controls(view)).toEqual([]);
  scene.togglePause();
  poll(view);
  expect(controls(view)).toEqual([]);
  pads([pad([], 0)]);
  poll(view);
  pads([pad([2], 0)]);
  poll(view);
  expect(controls(view)).toEqual(['punch']);
});

it('blocks a pad press that crosses after the last paused poll', () => {
  const { scene, view } = boot();
  const slots = [pad([], 0)];
  pads(slots);
  poll(view);
  scene.togglePause();
  poll(view); // the last suspended sample is still neutral
  slots[0] = pad([2], 0); // crosses before resume, unseen by a frame poll
  scene.togglePause();
  expectPadBlockedUntilRepress(view, slots);
});

it('blocks a pad press that crosses after the last Menu poll', () => {
  const { scene, view } = boot();
  const slots = [pad([], 0)];
  pads(slots);
  poll(view);
  scene.setModal(true);
  poll(view); // the last suspended sample is still neutral
  slots[0] = pad([2], 0); // crosses before the DOM close, unseen by a frame poll
  scene.setModal(false);
  expectPadBlockedUntilRepress(view, slots);
});

it('blocks a pad press that crosses after the last mode-select loading poll', () => {
  const { view, finishLoad } = boot();
  const loaded = new Set<string>();
  view.textures = {
    exists: (key: string) => loaded.has(key),
    get: () => ({ has: () => true, add: () => {} }),
    getTextureKeys: () => [...loaded],
    remove: (key: string) => void loaded.delete(key),
  };
  const select = new CharacterSelect(undefined, true);
  view.select = select;
  select.done = ['ryuko', 'ryuko'];
  const slots = [pad([], 0)];
  pads(slots);
  poll(view);
  stepSelect(view);
  expect(view.loading).toBe(true);
  poll(view); // the last loading sample is still neutral
  slots[0] = pad([2], 0); // crosses before the pack finishes, unseen by it
  for (const key of MODE_SELECT_SIGN_KEYS) loaded.add(key);
  finishLoad();
  expect(view.select).toBeInstanceOf(ModeSelect);
  expectPadBlockedUntilRepress(view, slots);
});

it('blocks a pad press that crosses after the last demo loading poll', async () => {
  const { view, files, finishFile } = boot();
  const slots = [pad([], 0)];
  pads(slots);
  poll(view);
  (view.openDemo as (index: number, make: (demo: Demo) => Continue) => void)(
    9,
    (demo) => new Continue(demo),
  );
  await vi.waitFor(() =>
    expect(files.map((file) => file.key)).toContain('demo-9'),
  );
  expect(view.loading).toBe(true);
  poll(view); // the last loading sample is still neutral
  slots[0] = pad([2], 0); // crosses before the pack finishes, unseen by it
  finishFile('demo-9');
  expect(view.select).toBeInstanceOf(Continue);
  expectPadBlockedUntilRepress(view, slots);
});

it('toggles the menu on Start, and a held Start never retoggles it', () => {
  const menu = vi.fn();
  const { scene, view } = boot(menu);
  menu.mockImplementation(() => scene.setModal(view.modal !== true));
  const slots = [pad([], 0)];
  pads(slots);
  poll(view); // the pad connects neutral
  slots[0] = pad([9], 0);
  poll(view);
  expect(menu).toHaveBeenCalledTimes(1);
  expect(view.modal).toBe(true);
  // Held across later frames and the App's own close: no second edge.
  poll(view);
  expect(menu).toHaveBeenCalledTimes(1);
  scene.setModal(false);
  poll(view);
  expect(menu).toHaveBeenCalledTimes(1);
  // Released and pressed afresh toggles once more.
  slots[0] = pad([], 0);
  poll(view);
  slots[0] = pad([9], 0);
  poll(view);
  expect(menu).toHaveBeenCalledTimes(2);
  expect(view.modal).toBe(true);
});

it('does not take Start’s edge before the arena is ready', () => {
  const menu = vi.fn();
  const { view } = boot(menu);
  const slots = [pad([], 0)];
  pads(slots);
  view.ready = false;
  poll(view);
  slots[0] = pad([9], 0);
  poll(view);
  expect(menu).not.toHaveBeenCalled();
  // The edge was spent before readiness: it does not replay.
  view.ready = true;
  poll(view);
  expect(menu).not.toHaveBeenCalled();
});

it('blocks the attack sampled beside a Start that closes the Menu', () => {
  const menu = vi.fn();
  const { scene, view } = boot(menu);
  menu.mockImplementation(() => scene.setModal(view.modal !== true));
  const slots = [pad([], 0)];
  pads(slots);
  poll(view);
  scene.setModal(true);
  slots[0] = pad([9, 2], 0); // Start (closes) and punch in one sample
  poll(view);
  expect(menu).toHaveBeenCalledTimes(1);
  expect(view.modal).toBe(false);
  expect(controls(view)).toEqual([]);
  // Still held after the close: no resumed attack either.
  poll(view);
  expect(controls(view)).toEqual([]);
  slots[0] = pad([], 0);
  poll(view);
  slots[0] = pad([2], 0);
  poll(view);
  expect(controls(view)).toEqual(['punch']);
});

it('closes the Menu on View, and follows Escape otherwise', () => {
  const menu = vi.fn();
  const { scene, view } = boot(menu);
  menu.mockImplementation(() => scene.setModal(false));
  const slots = [pad([], 0)];
  pads(slots);
  poll(view);
  scene.setModal(true);
  slots[0] = pad([8], 0);
  poll(view);
  expect(menu).toHaveBeenCalledTimes(1);
  expect(view.modal).toBe(false);
  // Not open: View is Esc, and on the select it returns to the title.
  slots[0] = pad([], 0);
  poll(view);
  scene.openSelect();
  slots[0] = pad([8], 0);
  poll(view);
  expect(view.select).toBeInstanceOf(Title);
  // And in a match it pauses, like Esc.
  slots[0] = pad([], 0);
  poll(view);
  view.select = null;
  slots[0] = pad([8], 0);
  poll(view);
  expect(scene.paused).toBe(true);
});

it('drops a same-frame View when Start closes the Menu over a joined select', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const menu = vi.fn();
  const { scene, view } = boot(menu);
  menu.mockImplementation(() => scene.setModal(view.modal !== true));
  view.select = new CharacterSelect(undefined, false, null, true);
  scene.setModal(true);
  const slots = [pad([], 0), pad([], 1)];
  pads(slots);
  poll(view); // both pads connect neutral
  slots[0] = pad([9], 0); // Start on Pad 1
  slots[1] = pad([8], 1); // View on Pad 2, same sample
  poll(view);
  // One action a frame with Start's priority: the Menu closes and the View
  // is spent, not read against the state Start left.
  expect(menu).toHaveBeenCalledTimes(1);
  expect(view.modal).toBe(false);
  expect(view.select).toBeInstanceOf(CharacterSelect);
  expect((view.select as CharacterSelect).joined).toBe(true);
  // Held through the next frame, the View is no fresh edge either.
  poll(view);
  expect(menu).toHaveBeenCalledTimes(1);
  expect(view.select).toBeInstanceOf(CharacterSelect);
});

// HPA-1220: live rebinding replaces both streams, modal only, and a key or
// pad held through the change stays neutral until released and pressed
// afresh — repeats cannot arm a fresh stream.
it('plays a rebound key at once and leaves its old code neutral', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const { scene, view } = boot();
  const key = keys(view);
  const config = assign(
    defaultControls(),
    0,
    { device: 'keyboard', action: 'punch' },
    'KeyZ',
  ).config;
  // The setter is modal-only: outside the Menu it refuses, live bindings
  // unchanged.
  expect(() => scene.setBindings(toBindings(config))).toThrow();
  key.down('KeyZ');
  expect(controls(view)).toEqual([]);
  key.up('KeyZ');
  scene.setModal(true);
  scene.setBindings(toBindings(config));
  scene.setModal(false);
  // The old code binds nothing; the rebound code is the arena's now.
  expect(key.down('KeyG')).toBe(false);
  expect(controls(view)).toEqual([]);
  expect(key.down('KeyZ')).toBe(true);
  expect(controls(view)).toEqual(['punch']);
});

it('keeps a key held through capture, rebind and close neutral until a fresh press', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const { scene, view } = boot();
  const key = keys(view);
  expect(() => scene.sealMenuCapture()).toThrow();
  // 1P's old punch key is held as the Menu opens; the capture seal blocks it.
  key.down('KeyG');
  scene.setModal(true);
  scene.sealMenuCapture();
  // The dialog consumes the capturing KeyZ keydown; App then rebinds and
  // seals the capture's exit.
  const config = assign(
    defaultControls(),
    0,
    { device: 'keyboard', action: 'punch' },
    'KeyZ',
  ).config;
  scene.setBindings(toBindings(config));
  scene.sealMenuCapture();
  // The still-held capturing key's repeats arm nothing, in or out of the Menu.
  key.down('KeyZ', {}, true);
  expect(controls(view)).toEqual([]);
  scene.setModal(false);
  key.down('KeyZ', {}, true);
  expect(controls(view)).toEqual([]);
  key.up('KeyG');
  key.up('KeyZ');
  key.down('KeyZ');
  expect(controls(view)).toEqual(['punch']);
});

it('keeps a pad held through slot swap, None and reassignment neutral until a fresh press from the new slot', () => {
  const { scene, view } = boot();
  const slots = [pad([], 0), pad([], 1)];
  pads(slots);
  poll(view); // both pads connect neutral
  slots[0] = pad([2], 0);
  poll(view);
  expect(controls(view)).toEqual(['punch']);
  scene.setModal(true);
  scene.sealMenuCapture();
  // Native slot 1's punch is held before any reassignment — and both pads'
  // punches stay held through the swap, None, reassignment and close.
  slots[1] = pad([2], 1);
  poll(view);
  expect(controls(view)).toEqual([]);
  // 1P's slot swaps to native 1 (2P's becomes None), then to None, then back
  // to 1 — the held slot-1 punch is the newly assigned pad's own source.
  const swapped = assign(defaultControls(), 0, { device: 'slot' }, 1).config;
  scene.setBindings(toBindings(swapped));
  poll(view);
  expect(controls(view)).toEqual([]);
  const none = assign(swapped, 0, { device: 'slot' }, null).config;
  scene.setBindings(toBindings(none));
  poll(view);
  expect(controls(view)).toEqual([]);
  const back = assign(none, 0, { device: 'slot' }, 1).config;
  scene.setBindings(toBindings(back));
  poll(view);
  expect(controls(view)).toEqual([]);
  scene.sealMenuCapture();
  scene.setModal(false);
  // Still held through the close: neutral until released.
  poll(view);
  expect(controls(view)).toEqual([]);
  // Released, a fresh press from the newly assigned native slot plays; the
  // held Pad 1 punch beside it never did.
  slots[1] = pad([], 1);
  poll(view);
  expect(controls(view)).toEqual([]);
  slots[1] = pad([2], 1);
  poll(view);
  expect(controls(view)).toEqual(['punch']);
});

it('keeps a transferred pad’s stick in its release band blocked for the receiving player', () => {
  const { scene, view } = boot();
  const slots = [pad([], 0), pad([], 1)];
  pads(slots);
  poll(view); // both pads connect neutral
  // Pad 2's stick crosses to Right for 2P, then the Menu boundary blocks
  // it and it eases into the release band (0.4: above release, below press).
  slots[1] = { ...pad([], 1), axes: [0.6, 0] };
  poll(view);
  scene.setModal(true);
  scene.sealMenuCapture();
  slots[1] = { ...pad([], 1), axes: [0.4, 0] };
  poll(view);
  // Pad 2 moves to 1P (2P left on None) while the stick sits at 0.4: the
  // receiving stream inherits the tracker's held stick, blocked.
  const swapped = assign(defaultControls(), 0, { device: 'slot' }, 1).config;
  scene.setBindings(toBindings(swapped));
  poll(view);
  scene.setModal(false);
  // Back at the press point it is still the same hold, not a fresh press.
  slots[1] = { ...pad([], 1), axes: [0.5, 0] };
  poll(view);
  expect(controls(view)).toEqual([]);
  // Below the release threshold it unblocks; a fresh crossing presses.
  slots[1] = { ...pad([], 1), axes: [0.3, 0] };
  poll(view);
  slots[1] = { ...pad([], 1), axes: [0.5, 0] };
  poll(view);
  expect(controls(view)).toEqual(['right']);
});

it('does not dispatch a replacement pad’s first edges beside its identity report while the result stands', () => {
  const menu = vi.fn();
  const { scene, view } = boot(menu);
  const slots = [pad([], 0, 'old pad'), null];
  pads(slots);
  poll(view); // the old pad connects neutral and reports
  scene.setModal(true);
  // The round has ended (the fields the resultReady getter reads): a blur
  // boundary-samples a replacement pad without reporting its identity.
  const finished = scene.match as unknown as {
    calls: boolean;
    winner: string | null;
    wins: number[];
    endingTicks: number;
    roundEnd: number;
  };
  finished.calls = true;
  finished.winner = 'opponent';
  finished.wins = [3, 0];
  finished.endingTicks = finished.roundEnd + 999;
  expect(scene.match.resultReady).toBe(true);
  slots[0] = pad([], 0, 'new pad');
  view.blur();
  // A fresh press on the replacement dispatches in the same poll that first
  // reports its identity: it must not reach the Menu, where a capture it
  // could bind is only cancelled after that dispatch.
  slots[0] = pad([2], 0, 'new pad');
  poll(view);
  expect(menu).not.toHaveBeenCalled();
  // Released and pressed afresh on the same (now reported) device, it flows.
  slots[0] = pad([], 0, 'new pad');
  poll(view);
  slots[0] = pad([2], 0, 'new pad');
  poll(view);
  expect(menu).toHaveBeenCalledWith([{ slot: 0, kind: 'button', button: 2 }]);
});

// HPA-1220 seams: a raw edge crossing just before a modal boundary is
// discarded (its held level retained), while an ordinary clear keeps a
// pending Start/View for the next poll; pad metadata reports inside
// pollInput even while loading.
it('discards a View or B crossing just before a modal open or close, retaining its level', () => {
  const menu = vi.fn();
  const { scene, view } = boot(menu);
  menu.mockImplementation(() => scene.setModal(view.modal !== true));
  const slots = [pad([], 0), pad([], 1)];
  pads(slots);
  poll(view); // both pads connect neutral
  // View crosses after the last poll, just before the Menu opens: the open's
  // boundary sample finds it and setModal discards it.
  slots[0] = pad([8], 0);
  scene.setModal(true);
  poll(view);
  expect(menu).not.toHaveBeenCalled();
  expect(view.modal).toBe(true);
  // Held across later frames it is no fresh edge either.
  poll(view);
  expect(menu).not.toHaveBeenCalled();
  // Released and pressed afresh while modal, View closes as before.
  slots[0] = pad([], 0);
  poll(view);
  slots[0] = pad([8], 0);
  poll(view);
  expect(menu).toHaveBeenCalledTimes(1);
  expect(view.modal).toBe(false);
  // B crosses just before a close: discarded with the close's boundary, and
  // its held level does not fire when the Menu reopens over it.
  slots[0] = pad([], 0);
  poll(view);
  scene.setModal(true);
  poll(view);
  slots[0] = pad([1], 0);
  scene.setModal(false);
  poll(view);
  expect(menu).toHaveBeenCalledTimes(1);
  expect(view.modal).toBe(false);
  scene.setModal(true);
  poll(view);
  expect(menu).toHaveBeenCalledTimes(1);
  expect(view.modal).toBe(true);
  // Released and pressed afresh while modal, B reaches the Menu callback.
  slots[0] = pad([], 0);
  poll(view);
  slots[0] = pad([1], 0);
  poll(view);
  expect(menu).toHaveBeenCalledTimes(2);
  expect(view.modal).toBe(false);
  // View crosses just before a close too: it must not escape the screen the
  // close exposed, and its held level stays spent until released.
  slots[0] = pad([], 0);
  poll(view);
  scene.setModal(true);
  slots[0] = pad([8], 0);
  scene.setModal(false);
  poll(view);
  expect(menu).toHaveBeenCalledTimes(2);
  expect(scene.paused).toBe(false);
  poll(view);
  expect(scene.paused).toBe(false);
  // Released and pressed afresh outside the modal, View is Esc again.
  slots[0] = pad([], 0);
  poll(view);
  slots[0] = pad([8], 0);
  poll(view);
  expect(scene.paused).toBe(true);
});

it('reports pad metadata changes during loading, including one first sampled at a clear', () => {
  const { scene, view, statuses } = boot();
  const slots: (ReturnType<typeof pad> | null)[] = [
    pad([], 0, 'Pad A'),
    pad([], 1, ''),
  ];
  pads(slots);
  view.loading = true;
  poll(view);
  expect(statuses.at(-1)?.padIds).toEqual(['Pad A', '']);
  const reported = statuses.length;
  poll(view);
  expect(statuses).toHaveLength(reported);
  // A change first seen by a boundary sample is not reported there...
  slots[0] = pad([], 0, 'Pad B');
  scene.clearInput();
  expect(statuses.at(-1)?.padIds).toEqual(['Pad A', '']);
  expect(statuses).toHaveLength(reported);
  // ...but the next poll reports it, still loading.
  poll(view);
  expect(statuses.at(-1)?.padIds).toEqual(['Pad B', '']);
  slots[0] = null;
  slots[1] = null;
  poll(view);
  expect(statuses.at(-1)?.padIds).toEqual([null, null]);
});

it('corrects pad metadata a boundary report published ahead of the last poll', () => {
  const { scene, view, statuses } = boot();
  const slots = [pad([], 0, 'Pad A'), null];
  pads(slots);
  poll(view); // last polled tuple: Pad A
  expect(statuses.at(-1)?.padIds).toEqual(['Pad A', null]);
  // A boundary sample sees Pad B and setModal's report publishes it, ahead
  // of any poll.
  slots[0] = pad([], 0, 'Pad B');
  scene.setModal(true);
  expect(statuses.at(-1)?.padIds).toEqual(['Pad B', null]);
  const reported = statuses.length;
  // The pad reads Pad A again at the next poll: the comparison is against
  // the published B, so a correction is sent and the UI leaves B.
  slots[0] = pad([], 0, 'Pad A');
  poll(view);
  expect(statuses).toHaveLength(reported + 1);
  expect(statuses.at(-1)?.padIds).toEqual(['Pad A', null]);
});

it('treats a denied getGamepads as empty slots, still ticking the keyboard, but surfaces any other fault', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  vi.stubGlobal('navigator', {
    getGamepads: () => {
      throw new DOMException('Blocked by permissions policy', 'SecurityError');
    },
  });
  const { scene, view, artIn } = boot();
  artIn();
  const calls: Input[] = [];
  const step = scene.match.step.bind(scene.match);
  scene.match.step = (one = {}, two) => {
    calls.push(one);
    step(one, two);
  };
  keys(view).down('KeyG');
  expect(() =>
    (view.update as (t: number, d: number) => void)(0, 250),
  ).not.toThrow();
  expect(calls.some((one) => one.punch)).toBe(true);
  // Only that denial reads as neutral pads; a wrapper's own fault is a bug
  // and reaches update's error path instead of silently disabling both pads.
  vi.stubGlobal('navigator', {
    getGamepads: () => {
      throw new TypeError('pad wrapper broke');
    },
  });
  (view.update as (t: number, d: number) => void)(0, 250);
  expect(view.error).toBe('pad wrapper broke');
});

it('drops a lost focus’s keys and touch, but a fresh keydown re-arms', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const { view } = boot();
  const key = keys(view);
  key.down('KeyG');
  expect(controls(view)).toEqual(['punch']);
  view.blur();
  expect(controls(view)).toEqual([]);
  // The key's own repeat after the window returns is not a fresh press...
  key.down('KeyG', {}, true);
  expect(controls(view)).toEqual([]);
  // ...the next real keydown is, its release having been lost outside.
  key.down('KeyG');
  expect(controls(view)).toEqual(['punch']);
  // A touch whose release was lost outside can press again too.
  (view.control as (control: string, down: boolean) => void)('kick', true);
  expect(controls(view)).toEqual(['kick', 'punch']);
  view.blur();
  expect(controls(view)).toEqual([]);
  (view.control as (control: string, down: boolean) => void)('kick', true);
  expect(controls(view)).toEqual(['kick']);
});

it('keeps a pad’s held attack neutral after a focus loss', () => {
  const { scene, view } = boot();
  pads([pad([], 0)]);
  poll(view);
  pads([pad([2], 0)]);
  poll(view);
  expect(controls(view)).toEqual(['punch']);
  view.blur();
  expect(controls(view)).toEqual([]);
  // The player returns and resumes: the pad is polled, so its still-held
  // button stays neutral until released.
  scene.togglePause();
  poll(view);
  expect(controls(view)).toEqual([]);
  pads([pad([], 0)]);
  poll(view);
  pads([pad([2], 0)]);
  poll(view);
  expect(controls(view)).toEqual(['punch']);
});

it('starts the title’s VS pick in free practice until an Opponent choice asks for Vs. CPU', () => {
  const { scene, view, artIn } = boot();
  artIn();
  view.select = new Title();
  (view.select as Title).done = 'vs';
  stepSelect(view);
  const select = view.select as CharacterSelect;
  expect(select).toBeInstanceOf(CharacterSelect);
  select.done = ['kiki', 'zoma'];
  stepSelect(view);
  // The title's VS inherits the live mode (initially practice): its pair
  // is a free-practice match, not a CPU one (HPA-1219 baseline).
  expect(view.select).toBeNull();
  expect(scene.match.mode).toBe('practice');
  expect(scene.match.vs).toBe(false);
  // The Menu's Vs. CPU choice is the explicit CPU entry.
  scene.reset('cpu');
  expect(scene.match.mode).toBe('cpu');
});

it('opens a pick of DELTA on his home stage, Space Night, as the 1P or the 2P, and leaves the Menu’s stage for every other match (HPA-1011)', () => {
  const { scene, view, artIn, statuses } = boot();
  artIn();
  const pick = (pair: [Who, Who], select = new CharacterSelect()) => {
    scene.openSelect();
    view.select = select;
    select.done = pair;
    stepSelect(view);
    expect(view.select).toBeNull();
  };
  // The Menu's stage is Sport Court, then Street Night, until it is changed.
  expect(scene.match.stage).toBe('court');
  scene.setStage('streetnight');
  pick(['delta', 'ryuko']);
  expect(scene.match.stage).toBe('spacenight');
  expect(statuses.at(-1)!.stage).toBe('spacenight');
  // His match restarts on it (R), and the 2P's pick (the Vs. CPU opponent) is
  // on it too.
  scene.reset('cpu');
  expect(scene.match.stage).toBe('spacenight');
  pick(['ryuko', 'delta']);
  expect(scene.match.stage).toBe('spacenight');
  // A pair with no home stage plays on the Menu's, which his pick left alone.
  pick(['ryuko', 'zoma']);
  expect(scene.match.stage).toBe('streetnight');
  expect(statuses.at(-1)!.stage).toBe('streetnight');
  // So does TEAM VS, whose roster the select seats.
  pick(['delta', 'ryuko']);
  expect(scene.match.stage).toBe('spacenight');
  let roster = [[{ who: 'ryuko', palette: 0 }], [{ who: 'zoma', palette: 0 }]];
  class Team extends CharacterSelect {
    override get teams() {
      return roster as CharacterSelect['teams'];
    }
  }
  const team = () =>
    new Team(undefined, false, { objects: [], actions: [] } as unknown as Demo);
  pick(['ryuko', 'zoma'], team());
  expect(scene.match.teams).not.toBeNull();
  expect(scene.match.stage).toBe('streetnight');
  // A TEAM VS whose first members are DELTA and RYUKO plays on the Menu's stage
  // too: the home stage is the VS single and practice pick's, not TEAM VS's.
  roster = [[{ who: 'delta', palette: 0 }], [{ who: 'ryuko', palette: 0 }]];
  pick(['delta', 'ryuko'], team());
  expect(scene.match.teams).not.toBeNull();
  expect(scene.match.stage).toBe('streetnight');
  expect(statuses.at(-1)!.stage).toBe('streetnight');
  // A change of the Menu's own, while his match runs, wins over his home: a
  // fighter or opponent card plays on the Menu's stage, and a new stage plays
  // and is the Menu's from then on.
  pick(['delta', 'ryuko']);
  scene.setOpponent('zoma');
  expect(scene.match.stage).toBe('streetnight');
  pick(['delta', 'ryuko']);
  scene.setFighter('kiki');
  expect(scene.match.stage).toBe('streetnight');
  pick(['delta', 'ryuko']);
  scene.setStage('court');
  expect(scene.match.stage).toBe('court');
  expect(statuses.at(-1)!.stage).toBe('court');
  pick(['ryuko', 'zoma']);
  expect(scene.match.stage).toBe('court');
});

it('shows the Menu’s stage, not DELTA’s home stage, once a story or B.R. run starts after his pick (HPA-1011)', () => {
  vi.stubGlobal('HTMLElement', class {});
  const { scene, view, artIn, statuses } = boot();
  artIn();
  const pickDelta = () => {
    scene.openSelect();
    const select = new CharacterSelect();
    view.select = select;
    select.done = ['delta', 'ryuko'];
    stepSelect(view);
    expect(statuses.at(-1)!.stage).toBe('spacenight');
  };
  const report = () => (view.report as () => void)();
  scene.setStage('streetnight');
  // A story run: the Menu's Stage card is back to its own choice.
  pickDelta();
  const story = new CharacterSelect(undefined, true);
  view.select = story;
  story.done = ['golf', 'golf'];
  stepSelect(view);
  report();
  expect(statuses.at(-1)!.stage).toBe('streetnight');
  // A B.R. run (the mode select's route) does the same.
  pickDelta();
  const boss = new CharacterSelect(undefined, true);
  const textures = view.textures as { exists: (key: string) => boolean };
  const origExists = textures.exists;
  textures.exists = () => true;
  view.select = boss;
  boss.done = ['rario', 'rario'];
  stepSelect(view);
  textures.exists = origExists;
  const mode = view.select as ModeSelect;
  mode.stage = 1;
  mode.done = 'br-another';
  stepSelect(view);
  report();
  expect(statuses.at(-1)!.stage).toBe('streetnight');
  // The Menu's choice itself was never touched.
  expect(view.stage).toBe('streetnight');
});

it('starts the pair a select picked after Escape left a story, not the battle it left', () => {
  vi.stubGlobal('HTMLElement', class {});
  const { scene, view, artIn } = boot();
  artIn();
  // A story battle running: the match's mode is 'story'.
  const story = new Story('ryuko');
  const first = story.next();
  if (first.kind !== 'battle') throw new Error('expected a battle');
  view.story = story;
  view.match = Match.story('ryuko', first.battle, 0);
  expect(scene.match.mode).toBe('story');
  // Menu → Character select, then Escape back to the title.
  scene.openSelect();
  esc(view);
  expect(view.select).toBeInstanceOf(Title);
  // VS on the title opens the select screen; both picks complete it.
  (view.select as Title).done = 'vs';
  stepSelect(view);
  const select = view.select as CharacterSelect;
  expect(select).toBeInstanceOf(CharacterSelect);
  select.done = ['kiki', 'zoma'];
  stepSelect(view);
  // The match starts in free practice with the pair, not in the story.
  expect(view.select).toBeNull();
  expect(scene.match.mode).toBe('practice');
  expect(scene.match.battle).toBeNull();
  expect(scene.match.fighters.map((f) => f.who)).toEqual(['kiki', 'zoma']);
});

it('cancels a story demo still loading when Escape returns to the title', async () => {
  vi.stubGlobal('HTMLElement', class {});
  const { view, finishLoad } = boot();
  // GOLF's story select confirmed: his opening demo (6) starts loading
  // while the select screen stays. A still-excluded non-boss story, since
  // the bosses open the mode select instead (HPA-858).
  const select = new CharacterSelect(undefined, true);
  view.select = select;
  select.done = ['golf', 'golf'];
  stepSelect(view);
  expect(view.loading).toBe(true);
  // Escape opens the title before the demo's module lands.
  esc(view);
  expect(view.select).toBeInstanceOf(Title);
  await vi.dynamicImportSettled();
  await new Promise((resolve) => setTimeout(resolve));
  finishLoad();
  expect(view.select).toBeInstanceOf(Title);
});

it('drops a story demo whose art lands after Escape to the title', async () => {
  vi.stubGlobal('HTMLElement', class {});
  const { view, completes, finishLoad } = boot();
  const select = new CharacterSelect(undefined, true);
  view.select = select;
  select.done = ['golf', 'golf'];
  stepSelect(view);
  // The demo's module landed and its art is loading; then Escape.
  await vi.waitFor(() => expect(completes).toHaveLength(1));
  esc(view);
  expect(view.select).toBeInstanceOf(Title);
  finishLoad();
  expect(view.select).toBeInstanceOf(Title);
});

it('opens a story demo once its records and art finish loading', async () => {
  const { view, completes, finishLoad } = boot();
  const select = new CharacterSelect(undefined, true);
  view.select = select;
  select.done = ['golf', 'golf'];
  stepSelect(view);
  await vi.waitFor(() => expect(completes).toHaveLength(1));
  finishLoad();
  expect(view.select).toBeInstanceOf(StoryDemo);
  expect(view.loading).toBe(false);
});

it('keeps the finished select up until the match it chose begins', () => {
  const { scene, view, packIn, finishLoad } = boot();
  const select = new CharacterSelect();
  view.select = select;
  select.done = ['kiki', 'zoma'];
  stepSelect(view);
  // The pair's art loads while the finished screen stays; dropping it
  // early would leave the old match's frozen frame up through the load.
  expect(view.select).toBe(select);
  expect(view.loading).toBe(true);
  packIn();
  finishLoad();
  expect(view.select).toBeNull();
  expect(scene.match.mode).toBe('practice');
  expect(scene.match.fighters.map((f) => f.who)).toEqual(['kiki', 'zoma']);
});

it('returns to the title on R while a lost story’s continue loads', async () => {
  vi.stubGlobal('HTMLElement', class {});
  const { view, finishLoad } = boot();
  // A story battle lost: matchOver's Continue screen is still loading with
  // no screen up yet.
  const story = new Story('ryuko');
  const first = story.next();
  if (first.kind !== 'battle') throw new Error('expected a battle');
  view.story = story;
  view.match = Match.story('ryuko', { ...first.battle, flags: 1 }, 0);
  (view.matchOver as () => void)();
  expect(view.loading).toBe(true);
  // R must not replay the finished battle; the title is the way back.
  r(view);
  expect(view.select).toBeInstanceOf(Title);
  await vi.dynamicImportSettled();
  await new Promise((resolve) => setTimeout(resolve));
  finishLoad();
  expect(view.select).toBeInstanceOf(Title);
});

it('starts free practice on a stage picked over a finished story, not the battle left', () => {
  const { scene, view, artIn } = boot();
  artIn();
  const story = new Story('ryuko');
  const first = story.next();
  if (first.kind !== 'battle') throw new Error('expected a battle');
  view.story = story;
  view.match = Match.story('ryuko', first.battle, 0);
  // The battle was left for the select screen; the session is over, so a
  // Menu pick can't restart it. A generated scheme left in the displayed
  // palettes resets too, while the fixed picks stay.
  view.palettes = [GENERATED_PALETTE_BASE, 3];
  scene.openSelect();
  scene.setStage('park');
  expect(scene.match.mode).toBe('practice');
  expect(scene.match.battle).toBeNull();
  expect((view.palettes as number[]).slice(0, 2)).toEqual([0, 3]);
});

it('drops a playing story demo once a menu pick’s match begins', async () => {
  const { scene, view, completes, packIn, finishLoad } = boot();
  const select = new CharacterSelect(undefined, true);
  view.select = select;
  select.done = ['golf', 'golf'];
  stepSelect(view);
  await vi.waitFor(() => expect(completes).toHaveLength(1));
  packIn();
  finishLoad();
  expect(view.select).toBeInstanceOf(StoryDemo);
  // Vs. CPU in the Menu: the demo stays through the load, then goes with
  // the match start so the story runner can't replace it after.
  scene.reset('cpu');
  expect(view.select).toBeInstanceOf(StoryDemo);
  expect(view.loading).toBe(true);
  finishLoad();
  expect(view.select).toBeNull();
  expect(scene.match.mode).toBe('cpu');
});

it('reports the requested match’s mode while it loads', () => {
  const { scene, statuses } = boot();
  scene.reset('cpu');
  expect(statuses.at(-1)?.mode).toBe('cpu');
  expect(scene.match.mode).toBe('practice');
});

it('keeps the requested mode when a pick lands mid-load', () => {
  const { scene, view, packIn, finishLoad } = boot();
  scene.reset('cpu');
  expect(view.loading).toBe(true);
  // A quick follow-up joins the pending Vs. CPU — the practice match it
  // replaces would drop the request back to practice.
  scene.setStage('park');
  packIn();
  finishLoad();
  expect(scene.match.mode).toBe('cpu');
  expect(scene.match.stage).toBe('park');
});

it('keeps the requested mode when a fighter pick lands mid-load', () => {
  const { scene, packIn, finishLoad } = boot();
  scene.reset('cpu');
  scene.setFighter('kiki');
  packIn();
  finishLoad();
  expect(scene.match.mode).toBe('cpu');
  expect(scene.match.fighters.map((f) => f.who)).toEqual(['kiki', 'zoma']);
});

it('leaves the next story battle alone on R while it loads', () => {
  vi.stubGlobal('HTMLElement', class {});
  const { view, completes } = boot();
  const story = new Story('ryuko');
  const first = story.next();
  if (first.kind !== 'battle') throw new Error('expected a battle');
  view.story = story;
  view.match = Match.story('ryuko', first.battle, 0);
  // Its successor is mid-load: replaying the finished battle would skip it.
  const pending = Match.story('ryuko', { ...first.battle }, 0);
  view.wanted = pending;
  r(view);
  expect(view.wanted).toBe(pending);
  expect(completes).toHaveLength(0);
});

it('starts a menu reset over a finished select, not the screen it replays', () => {
  const { scene, view, artIn } = boot();
  artIn();
  // GOLF's story select confirmed: his opening demo starts loading while
  // the finished screen stays.
  const select = new CharacterSelect(undefined, true);
  view.select = select;
  select.done = ['golf', 'golf'];
  stepSelect(view);
  expect(view.loading).toBe(true);
  // Vs. CPU picked in the Menu: the demo load drops and the finished select
  // goes with it, so closing the Menu can't replay the story pick.
  scene.reset('cpu');
  expect(view.select).toBeNull();
  expect(view.loading).toBe(false);
  expect(scene.match.mode).toBe('cpu');
});

it('reports free practice once a finished story is left behind', () => {
  vi.stubGlobal('HTMLElement', class {});
  const { scene, view, statuses } = boot();
  const story = new Story('ryuko');
  const first = story.next();
  if (first.kind !== 'battle') throw new Error('expected a battle');
  view.story = story;
  view.match = Match.story('ryuko', first.battle, 0);
  // The battle kept under a screen that ends the session reports the mode
  // a reset resolves 'story' to, not the finished match's own.
  scene.openSelect();
  expect(statuses.at(-1)?.mode).toBe('practice');
  esc(view);
  expect(view.select).toBeInstanceOf(Title);
  expect(statuses.at(-1)?.mode).toBe('practice');
});

it('keeps reporting story on the story’s own screens and while a battle loads', () => {
  const { scene, view, statuses } = boot();
  const story = new Story('ryuko');
  const first = story.next();
  if (first.kind !== 'battle') throw new Error('expected a battle');
  view.story = story;
  view.match = Match.story('ryuko', first.battle, 0);
  // The story's 1P select steps back into the runner: session alive.
  view.select = new CharacterSelect(undefined, true);
  (view.report as () => void)();
  expect(statuses.at(-1)?.mode).toBe('story');
  // A story match loading behind any screen reports its own mode.
  scene.openSelect();
  view.wanted = Match.story('ryuko', first.battle, 0);
  (view.report as () => void)();
  expect(statuses.at(-1)?.mode).toBe('story');
});

it('keeps reporting story while a lost battle’s continue screen is up', async () => {
  const { view, statuses, completes, finishLoad } = boot();
  const story = new Story('ryuko');
  const first = story.next();
  if (first.kind !== 'battle') throw new Error('expected a battle');
  view.story = story;
  view.match = Match.story('ryuko', { ...first.battle, flags: 1 }, 0);
  (view.matchOver as () => void)();
  await vi.waitFor(() => expect(completes).toHaveLength(1));
  finishLoad();
  expect(view.select).toBeInstanceOf(Continue);
  expect(statuses.at(-1)?.mode).toBe('story');
});

it('replays a lost staged battle through Continue on the story’s own held array', async () => {
  const { scene, view, completes, finishLoad, artIn } = boot();
  artIn();
  const textures = view.textures as { exists: (key: string) => boolean };
  const origExists = textures.exists;
  textures.exists = () => true;
  const select = new CharacterSelect(undefined, true);
  view.select = select;
  select.done = ['rario', 'rario'];
  stepSelect(view);
  textures.exists = origExists;
  const mode = view.select as ModeSelect;
  mode.stage = 1;
  mode.done = 'br-another';
  stepSelect(view);
  const story = view.story as Story;
  const held = view.storyHeld as number[];
  story.next();
  story.next();
  const next = story.next();
  if (next.kind !== 'battle') throw new Error('expected a battle');
  (view.runStory as (n: typeof next) => void)(next);
  const first = scene.match;
  expect(first.battle).toBe(next.battle);
  expect(first.held).toBe(held);
  expect(held).toHaveLength(8);
  expect(first.stage).toBe('sakuranight');
  const lineup = first.fighters.map((f) => f.who);
  expect(lineup).toHaveLength(8);
  const one = first.fighters[0];
  one.hp = 1;
  for (let i = 0; i < 200 && !first.fighters[7]?.present; i++) first.step();
  expect(first.fighters[7]?.present).toBe(true);
  expect(held[7]).toBeGreaterThanOrEqual(0);
  one.hp = 0;
  for (let i = 0; i < 1000 && !first.resultReady; i++) first.step();
  expect(first.matchWinner).toBe('opponent');
  const carried = [...held];
  const palettes = first.palettes;
  (view.matchOver as () => void)();
  await vi.waitFor(() => expect(completes).toHaveLength(1));
  finishLoad();
  expect(view.select).toBeInstanceOf(Continue);
  stepSelect(view);
  (view.stepSelect as (input: object) => void)({ kick: true });
  const second = scene.match;
  expect(second).not.toBe(first);
  expect(second.battle).toBe(next.battle);
  expect(second.held).toBe(held);
  expect(second.stage).toBe('sakuranight');
  expect(second.fighters.map((f) => f.who)).toEqual(lineup);
  expect(second.palettes).toEqual(palettes);
  expect(held).toEqual(carried);
  expect(story.step).toBe(47);
});

it('reports music on by default and follows setMusic', () => {
  const { scene, view, statuses } = boot();
  (view.report as () => void)();
  expect(statuses.at(-1)?.music).toBe(true);
  scene.setMusic(false);
  expect(statuses.at(-1)?.music).toBe(false);
});

it('reports music while a screen is open', () => {
  const { scene, statuses } = boot();
  scene.openSelect();
  scene.setMusic(false);
  expect(statuses.at(-1)?.music).toBe(false);
});

it('a fighter evicted by unloadPlayers is queued as a pack again', () => {
  const { scene, view, files, packIn, finishLoad } = boot();
  scene.setFighter('kiki');
  packIn();
  finishLoad();
  // Ryuko's match starts without Kiki, so its start drops her (unloadPlayers).
  scene.setFighter('ryuko');
  finishLoad();
  expect(view.players.has('kiki')).toBe(false);
  // Kiki's next match queues her pack again.
  scene.setFighter('kiki');
  expect(files.at(-1)).toBeInstanceOf(PackFile);
  expect(files.at(-1)?.key).toBe('fighter-kiki');
});

it('reclaims stale generated recolours at a match boundary', () => {
  const { view, artIn } = boot();
  artIn();
  const battle = brLongBattle('ryuko');
  const match = Match.story('ryuko', battle, 11, [], undefined, true);
  for (let i = 1; i < match.fighters.length; i++)
    (match as unknown as { takeSeat(i: number): void }).takeSeat(i);
  const needed = match.held.find(
    (palette) => palette >= GENERATED_PALETTE_BASE,
  )!;
  const stale = Array.from(
    { length: GENERATED_PALETTE_COUNT },
    (_, scheme) => GENERATED_PALETTE_BASE + scheme,
  ).find((palette) => !match.held.includes(palette))!;
  const image = CHARACTERS.ryuko.images.find((entry) => !entry.own)!.index;
  const shuwaImage = [...selectAssets.shuwa.images][0]!;
  const keys = new Set([
    `ryuko-${image}`,
    `ryuko-${image}@1`,
    `ryuko-${image}@${needed}`,
    `ryuko-${image}@${needed}:10,20,30`,
    `ryuko-${image}@${stale}`,
    `ryuko-${image}@${stale}:10,20,30`,
    `shuwa-${shuwaImage}@${needed}`,
  ]);
  const removed: string[] = [];
  const textures = view.textures as {
    getTextureKeys(): string[];
    remove(key: string): void;
  };
  textures.getTextureKeys = () => [...keys];
  textures.remove = (key) => {
    removed.push(key);
    keys.delete(key);
  };

  (view.whenReady as (match: Match, then: () => void) => void).call(
    view,
    match,
    () => {},
  );

  expect(keys.has(`ryuko-${image}`)).toBe(true);
  expect(keys.has(`ryuko-${image}@1`)).toBe(true);
  expect(keys.has(`ryuko-${image}@${needed}`)).toBe(true);
  expect(keys.has(`ryuko-${image}@${needed}:10,20,30`)).toBe(true);
  expect(removed).toEqual(
    expect.arrayContaining([
      `ryuko-${image}@${stale}`,
      `ryuko-${image}@${stale}:10,20,30`,
      `shuwa-${shuwaImage}@${needed}`,
    ]),
  );
});

it("the first match queues the boot stage's pack as already resident", () => {
  const { scene, view, files } = boot();
  // preload loaded the boot stage's art (court), so its first texture is in.
  const first = `court-${STAGES.court.images[0].index}`;
  (view.textures as { exists(key: string): boolean }).exists = (key) =>
    key === first;
  scene.reset('practice');
  const pack = files.find((file) => file.key === 'stage-court');
  expect(pack).toBeInstanceOf(PackFile);
  expect(pack?.hasCacheConflict()).toBe(true);
});

it('a demo with no files queues no pack and still opens', async () => {
  const { view, files } = boot();
  // Demo 29 exports no images or sounds.
  (view.openDemo as (index: number, make: (demo: Demo) => StoryDemo) => void)(
    29,
    (demo) => new StoryDemo(29, demo),
  );
  await vi.waitFor(() => expect(view.select).toBeInstanceOf(StoryDemo));
  expect(files).toHaveLength(0);
  expect(view.select).toBeInstanceOf(StoryDemo);
  expect(view.loading).toBe(false);
});

// The packs on disk, by name (the .bin files, as packs.test.ts reads them).
const PACKS = new URL('../../public/assets/packs/', import.meta.url);
const packNames = () =>
  readdirSync(PACKS)
    .filter((name) => name.endsWith('.bin'))
    .map((name) => name.slice(0, -'.bin'.length));
// A pack's cache keys, its images and sounds, read from its own header.
const packKeys = (name: string) => {
  const pack = parsePack(
    new Uint8Array(readFileSync(new URL(`${name}.bin`, PACKS))).buffer,
  );
  return [...Object.keys(pack.images), ...Object.keys(pack.sounds)];
};
// Each generated demo's data, to know which demos have a pack.
const demos = import.meta.glob<{
  default: { images: unknown[]; sounds: unknown[] };
}>('./generated/demos/*.json', { eager: true });

itWithArt(
  'queues every pack on disk, and each pack resident only once its own keys are cached',
  async () => {
    const { view, files } = boot();
    // The cache holds boot's keys, then each pack's as it is added.
    const cached = new Set(packKeys('boot'));
    (view.textures as { exists(key: string): boolean }).exists = (key) =>
      cached.has(key);
    const audio = (view.cache as { audio: { exists(key: string): boolean } })
      .audio;
    audio.exists = (key) => cached.has(key);
    for (const who of Object.keys(CHARACTERS) as Who[])
      (view.loadPlayer as (who: Who) => void)(who);
    for (const stage of Object.keys(STAGES) as Stage[])
      (view.loadStage as (stage: Stage) => void)(stage);
    // Each demo's file lands before the next, since a newer openDemo
    // supersedes a pending one.
    for (const [path, { default: demo }] of Object.entries(demos)) {
      if (!demo.images.length && !demo.sounds.length) continue;
      const n = Number(path.replace(/^.*\/|\.json$/g, ''));
      (
        view.openDemo as (
          index: number,
          make: (demo: Demo) => StoryDemo,
        ) => void
      )(n, (d) => new StoryDemo(n, d));
      await vi.waitFor(() => expect(files.at(-1)?.key).toBe(`demo-${n}`));
    }
    const doneSelect = new CharacterSelect(undefined, true);
    doneSelect.done = ['ryuko', 'ryuko'];
    (view.openModeSelect as (select: CharacterSelect) => void)(doneSelect);
    expect(files.map((file) => file.key).sort()).toEqual(
      packNames()
        .filter((name) => name !== 'boot')
        .sort(),
    );
    for (const file of files) {
      expect(file.hasCacheConflict(), file.key).toBe(false);
      for (const key of packKeys(file.key)) cached.add(key);
      expect(file.hasCacheConflict(), file.key).toBe(true);
    }
  },
);

it('preload queues the stage pack, then boot, and boot is resident once its text is in', () => {
  const { scene, view, files } = boot();
  scene.preload();
  const stage = view.stage as Stage;
  expect(files.map((file) => file.key)).toEqual([`stage-${stage}`, 'boot']);
  const bootFile = files.find((file) => file.key === 'boot');
  expect(bootFile?.hasCacheConflict()).toBe(false);
  (view.textures as { exists(key: string): boolean }).exists = (key) =>
    key === 'text';
  expect(bootFile?.hasCacheConflict()).toBe(true);
});

// HPA-767's cheats in the scene: the pending values, the begin snapshot and
// the run's cheated mark.
describe('cheats (HPA-767)', () => {
  const cheats = (fields: Partial<CheatOptions> = {}): CheatOptions => ({
    ...DEFAULT_CHEATS,
    ...fields,
  });

  it('seats the pending cheats as the battle’s snapshot at begin only', () => {
    const { scene, artIn } = boot();
    artIn();
    scene.setCheats(cheats({ enabled: true, playerHpMultiplier: 2 }));
    // The match a reset replaces stays native until its begin.
    expect(scene.match.cheats.enabled).toBe(false);
    expect(scene.match.fighters[0].maxHp).toBe(510);
    scene.reset('practice');
    expect(scene.match.cheats.enabled).toBe(true);
    expect(scene.match.fighters[0].maxHp).toBe(1020);
    expect(scene.match.fighters[0].hp).toBe(1020);
    expect(scene.match.fighters[1].maxHp).toBe(490);
    // A switch flipped after begin cannot change the begun battle.
    scene.setCheats(cheats());
    expect(scene.match.cheats.enabled).toBe(true);
    expect(scene.match.fighters[0].maxHp).toBe(1020);
  });

  it('applies a switch changed during a pending load to the upcoming battle', () => {
    const { scene, packIn, finishLoad } = boot();
    scene.reset('practice');
    scene.setCheats(cheats({ enabled: true, playerHpMultiplier: 3 }));
    packIn();
    finishLoad();
    expect(scene.match.cheats.playerHpMultiplier).toBe(3);
    expect(scene.match.fighters[0].maxHp).toBe(1530);
  });

  it('reads the No-partner reseating’s palettes at begin, paused start included', () => {
    const { scene, view } = boot();
    // The B.R. ANOTHER stage-2 battle seats its donated ally last, so the
    // No-partner reseat drops the highest native seat — the seating the
    // displayed palettes must read after the snapshot installs.
    const battle = brAnotherStages('masa').stage2!;
    const match = Match.story('masa', battle, 0, undefined, undefined, true);
    scene.setCheats({ ...DEFAULT_CHEATS, enabled: true, brNoPartner: true });
    (view.begin as (m: Match, paused?: boolean) => void)(match, true);
    expect(match.cheats.brNoPartner).toBe(true);
    const shown = view as unknown as { palettes: number[] };
    expect(shown.palettes).toEqual(match.palettes);
    expect(shown.palettes).toHaveLength(match.fighters.length);
    expect(match.fighters.length).toBeLessThan(battle.slots.length + 1);
    // The battle began paused and stays paused.
    expect(scene.paused).toBe(true);
  });

  it('marks a cheated run and resets it on a new non-story match', () => {
    const { scene, artIn, statuses } = boot();
    artIn();
    scene.setCheats(cheats({ enabled: true }));
    scene.reset('practice');
    expect(statuses.at(-1)?.cheated).toBe(true);
    // A clean match afterwards starts a fresh, unmarked run.
    scene.setCheats(cheats());
    scene.reset('practice');
    expect(statuses.at(-1)?.cheated).toBe(false);
  });

  it('ORs every story battle into the run mark and keeps it through the title', () => {
    const { scene, view, artIn, statuses } = boot();
    artIn();
    const story = new Story('ryuko');
    const battles: Battle[] = [];
    for (
      let next = story.next(510, 0);
      battles.length < 2;
      next = story.next(510, 0)
    ) {
      if (next.kind === 'battle') battles.push(next.battle);
      else if (next.kind === 'title') throw new Error('route ended early');
    }
    // A cheated battle marks the route...
    scene.setCheats(cheats({ enabled: true }));
    (view.begin as (match: Match) => void)(Match.story('ryuko', battles[0], 0));
    expect(statuses.at(-1)?.cheated).toBe(true);
    // ...and a later clean battle does not clear the mark.
    scene.setCheats(cheats());
    (view.begin as (match: Match) => void)(Match.story('ryuko', battles[1], 0));
    expect(scene.match.cheats.enabled).toBe(false);
    expect(statuses.at(-1)?.cheated).toBe(true);
    // The title keeps the finished route's mark for HPA-771 to read.
    (view.openTitle as () => void)();
    expect(view.select).toBeInstanceOf(Title);
    expect(statuses.at(-1)?.cheated).toBe(true);
  });

  it('resets the run mark when a story route is picked', async () => {
    const { scene, view, artIn, statuses, completes, finishLoad } = boot();
    artIn();
    scene.setCheats(cheats({ enabled: true }));
    scene.reset('practice');
    expect(statuses.at(-1)?.cheated).toBe(true);
    // Picking a story route starts a fresh run, clean while cheats are
    // off. An eligible pick (Ryuko's) goes through the mode select first
    // (HPA-765); the pick alone keeps the old run's mark.
    scene.setCheats(cheats());
    const select = new CharacterSelect(undefined, true);
    view.select = select;
    select.done = ['ryuko', 'ryuko'];
    stepSelect(view);
    const mode = view.select as ModeSelect;
    expect(mode).toBeInstanceOf(ModeSelect);
    expect(statuses.at(-1)?.cheated).toBe(true);
    mode.stage = 1;
    mode.done = 'br-zero';
    stepSelect(view);
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    finishLoad();
    expect(view.select).toBeInstanceOf(StoryDemo);
    expect(statuses.at(-1)?.cheated).toBe(false);
  });

  it('reports life and hp at the effective maximum', () => {
    const { scene, artIn, statuses } = boot();
    artIn();
    scene.setCheats(
      cheats({ enabled: true, playerHpMultiplier: 2, enemyHpMultiplier: 2 }),
    );
    scene.reset('practice');
    expect(statuses.at(-1)?.hp).toEqual([1020, 980]);
    expect(statuses.at(-1)?.life).toEqual([1020, 980]);
  });

  it('divides the world life bars by the effective maximum', () => {
    const { view, artIn } = boot();
    artIn();
    // A graphics recorder for drawLifeBars, and an anything-image for the
    // digit pool it grows.
    const drawn: {
      color: number;
      x: number;
      y: number;
      w: number;
      h: number;
    }[] = [];
    let color = 0;
    const graphics = {
      clear: () => {},
      fillStyle: (next: number) => (color = next),
      fillRect: (x: number, y: number, w: number, h: number) =>
        void drawn.push({ color, x, y, w, h }),
      setScrollFactor: () => graphics,
      setDepth: () => graphics,
    };
    const anySprite = new Proxy(
      {},
      {
        get: (_target, prop) => (prop === 'then' ? undefined : () => anySprite),
      },
    ) as unknown as Phaser.GameObjects.Image;
    view.add = {
      graphics: () => graphics,
      image: () => anySprite,
      text: () => anySprite,
    };
    // Ryuko's first story battle, its slot-0 seat (fighters[1]: the 1P's
    // own slot is null) given a life bar.
    const first = scenarioOf('ryuko')[0] as Battle;
    const match = Match.story(
      'ryuko',
      {
        ...first,
        slots: [
          { ...first.slots[0]!, flags: 1 },
          null,
          null,
          null,
          null,
          null,
          null,
        ],
      },
      0,
    );
    match.useCheats(cheats({ enabled: true, enemyHpMultiplier: 2 }));
    while (!match.lifeBars.length) match.step();
    const bar = match.lifeBars[0];
    bar.hp = 200;
    view.match = match;
    (view.drawLifeBars as () => void)();
    const backing = drawn.find((r) => r.color === 0 && r.h === 15)!;
    const green = drawn.find((r) => r.color === 0x00ff00)!;
    // The green row is 25 of the bar's 50 source pixels — half life against
    // the doubled maximum, where the native maximum would fill all 50
    // (1.5× art scale, ±1px for the two rounded edges).
    expect(green.h).toBe(12);
    expect(backing.w - green.w).toBeGreaterThanOrEqual(37);
    expect(backing.w - green.w).toBeLessThanOrEqual(38);
  });

  it('marks the arena bars from Match under cheats', () => {
    const { view, artIn } = boot();
    artIn();
    // drawLifeBars' graphics recorder, and the pooled cut labels it grows.
    const drawn: {
      color: number;
      alpha: number;
      x: number;
      y: number;
      w: number;
      h: number;
    }[] = [];
    let color = 0;
    let alpha = 1;
    const graphics = {
      clear: () => {},
      fillStyle: (next: number, fade?: number) => {
        color = next;
        alpha = fade ?? 1;
      },
      fillRect: (x: number, y: number, w: number, h: number) =>
        void drawn.push({ color, alpha, x, y, w, h }),
      setScrollFactor: () => graphics,
      setDepth: () => graphics,
    };
    const anySprite = new Proxy(
      {},
      {
        get: (_target, prop) => (prop === 'then' ? undefined : () => anySprite),
      },
    ) as unknown as Phaser.GameObjects.Image;
    const texts: {
      text: string;
      x: number;
      y: number;
      width: number;
      height: number;
      visible: boolean;
    }[] = [];
    const text = () => {
      const t = {
        text: '',
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        visible: false,
        setText: (value: string) => {
          t.text = value;
          // Phaser's Text measures itself on setText; monospace at a
          // glance — the production clamp reads these.
          t.width = value.length * 8;
          t.height = 16;
          return t;
        },
        setPosition: (x: number, y: number) => {
          t.x = x;
          t.y = y;
          return t;
        },
        setVisible: (v: boolean) => {
          t.visible = v;
          return t;
        },
        setOrigin: () => t,
        setScrollFactor: () => t,
        setDepth: () => t,
      };
      texts.push(t);
      return t;
    };
    view.add = { graphics: () => graphics, image: () => anySprite, text };
    // Ryuko's first story battle, its slot-0 seat (fighters[1]) given a
    // life bar over the enemy seats' ×2 bar.
    const first = scenarioOf('ryuko')[0] as Battle;
    const match = Match.story(
      'ryuko',
      {
        ...first,
        slots: [
          { ...first.slots[0]!, flags: 1 },
          null,
          null,
          null,
          null,
          null,
          null,
        ],
      },
      0,
    );
    match.useCheats(
      cheats({ enabled: true, enemyHpMultiplier: 2, enemyDamageCutCap: 14.4 }),
    );
    while (!match.lifeBars.length) match.step();
    const bar = match.lifeBars[0];
    // The seat's ×2 bar: the native 30% line reads 120 of 400, and the
    // 14.4% cap exercises a fractional label there.
    bar.hp = 120;
    view.match = match;
    (view.drawLifeBars as () => void)();
    const tick = drawn.find((r) => r.color === 0xffd24a)!;
    const wash = drawn.find((r) => r.color === 0xff3020)!;
    expect(tick).toBeDefined();
    expect(wash).toBeDefined();
    expect(wash.alpha).toBe(0.4);
    // The gold tick stands at the mark's share of the 50-pixel bar (±1px
    // of edge rounding), the wash over the life row.
    const left = Math.round(
      (Math.trunc(bar.bar.x / ART_SCALE) - 25) * ART_SCALE - match.cameraX,
    );
    const markShare = (50 * match.lifeLineMark(bar)) / bar.maxHp;
    expect(
      Math.abs(tick.x + tick.w / 2 - (left + markShare * ART_SCALE)),
    ).toBeLessThanOrEqual(2);
    const cut = texts[0]!;
    expect(cut.visible).toBe(true);
    expect(cut.text).toBe('Damage cut: 14.4%');
    // The whole label sits inside the canvas, its right and bottom edges
    // included (the label's origin is its top-left corner).
    expect(cut.x).toBeGreaterThanOrEqual(0);
    expect(cut.x + cut.width).toBeLessThanOrEqual(960);
    expect(cut.y).toBeGreaterThanOrEqual(0);
    expect(cut.y + cut.height).toBeLessThanOrEqual(720);
    // One point above the line the wash clears; the tick and label stay.
    drawn.length = 0;
    bar.hp = 121;
    (view.drawLifeBars as () => void)();
    expect(drawn.some((r) => r.color === 0xff3020)).toBe(false);
    expect(drawn.some((r) => r.color === 0xffd24a)).toBe(true);
    expect(texts[0]!.text).toBe('Damage cut: 14.4%');
    // A bar far past the canvas still clamps its whole label inside
    // [0,960] × [0,720]; its gold tick follows the bar off-canvas rather
    // than lying at the edge.
    drawn.length = 0;
    bar.bar.x = 9000;
    bar.bar.y = 1000;
    bar.hp = 120;
    (view.drawLifeBars as () => void)();
    const far = texts[texts.length - 1]!;
    expect(far.visible).toBe(true);
    expect(far.x).toBeGreaterThanOrEqual(0);
    expect(far.x).toBeLessThan(960);
    expect(far.x + far.width).toBeLessThanOrEqual(960);
    expect(far.y).toBeGreaterThanOrEqual(0);
    expect(far.y + far.height).toBeLessThanOrEqual(720);
    const farTick = drawn.find((r) => r.color === 0xffd24a)!;
    expect(farTick).toBeDefined();
    expect(farTick.x).toBeGreaterThanOrEqual(960);
    // One far off the canvas's left clamps the label's left edge at 0.
    bar.bar.x = -5000;
    (view.drawLifeBars as () => void)();
    const farLeft = texts[texts.length - 1]!;
    expect(farLeft.x).toBe(0);
    expect(farLeft.x + farLeft.width).toBeLessThanOrEqual(960);
  });

  it('hides an arena label when its bar leaves and grows the pool for a summon', () => {
    const { view, artIn } = boot();
    artIn();
    const drawn: {
      color: number;
      alpha: number;
      x: number;
      y: number;
      w: number;
      h: number;
    }[] = [];
    let color = 0;
    let alpha = 1;
    const graphics = {
      clear: () => {},
      fillStyle: (next: number, fade?: number) => {
        color = next;
        alpha = fade ?? 1;
      },
      fillRect: (x: number, y: number, w: number, h: number) =>
        void drawn.push({ color, alpha, x, y, w, h }),
      setScrollFactor: () => graphics,
      setDepth: () => graphics,
    };
    const anySprite = new Proxy(
      {},
      {
        get: (_target, prop) => (prop === 'then' ? undefined : () => anySprite),
      },
    ) as unknown as Phaser.GameObjects.Image;
    const texts: { text: string; x: number; y: number; visible: boolean }[] =
      [];
    const text = () => {
      const t = {
        text: '',
        x: 0,
        y: 0,
        visible: false,
        setText: (value: string) => {
          t.text = value;
          return t;
        },
        setPosition: (x: number, y: number) => {
          t.x = x;
          t.y = y;
          return t;
        },
        setVisible: (v: boolean) => {
          t.visible = v;
          return t;
        },
        setOrigin: () => t,
        setScrollFactor: () => t,
        setDepth: () => t,
      };
      texts.push(t);
      return t;
    };
    view.add = { graphics: () => graphics, image: () => anySprite, text };
    const match = new Match('cpu', true);
    match.useCheats(
      cheats({
        enabled: true,
        lowHpLine: 100,
        playerDamageCutMultiplier: 0,
        enemyDamageCutMultiplier: 0,
      }),
    );
    match.practice = { ...match.practice, enemyBars: true };
    view.match = match;
    (view.drawLifeBars as () => void)();
    // The Enemy HP bars option adds the hostile rival's bar (a Vs. match
    // seats the 1P without the bar bit), with its label under the 100%
    // line — and at Damage cut ×0 the wash still lights, reading 0%.
    expect(match.lifeBars.length).toBe(1);
    expect(texts).toHaveLength(1);
    expect(texts[0]!.visible).toBe(true);
    expect(texts[0]!.text).toBe('Damage cut: 0%');
    const wash = drawn.find((r) => r.color === 0xff3020)!;
    expect(wash).toBeDefined();
    expect(wash.alpha).toBe(0.4);
    // Enemy HP bars off: the bar leaves the visible set and its label
    // hides on the redraw.
    match.practice = { ...match.practice, enemyBars: false };
    (view.drawLifeBars as () => void)();
    expect(match.lifeBars.length).toBe(0);
    expect(texts).toHaveLength(1);
    expect(texts[0]!.visible).toBe(false);
    // A dead fighter's bar leaves too, and living again brings the label
    // back.
    match.practice = { ...match.practice, enemyBars: true };
    match.fighters[1]!.hp = 0;
    (view.drawLifeBars as () => void)();
    expect(match.lifeBars.length).toBe(0);
    expect(texts[0]!.visible).toBe(false);
    match.fighters[1]!.hp = 1;
    (view.drawLifeBars as () => void)();
    expect(match.lifeBars.length).toBe(1);
    expect(texts[0]!.visible).toBe(true);
    // A late summon joins with its own bar: the pool grows one label for
    // it, and it reads the same Match-derived cut.
    match.summon('zoma', 1);
    (view.drawLifeBars as () => void)();
    expect(match.lifeBars.length).toBe(2);
    expect(texts).toHaveLength(2);
    expect(texts[1]!.visible).toBe(true);
    expect(texts[1]!.text).toBe('Damage cut: 0%');
    // And the pool never shrinks: a later draw only hides spare labels —
    // with the bars option off the summon's is the one bar left, and its
    // label takes the first pool slot, rewritten from the same Match
    // accessors.
    match.practice = { ...match.practice, enemyBars: false };
    (view.drawLifeBars as () => void)();
    expect(match.lifeBars.map((f) => f.who)).toEqual(['zoma']);
    expect(texts).toHaveLength(2);
    expect(texts.filter((t) => t.visible)).toHaveLength(1);
    expect(texts[0]!.visible).toBe(true);
    expect(texts[0]!.text).toBe('Damage cut: 0%');
  });

  it('shows a rival in both renderers the same line and cut', () => {
    const { view, artIn } = boot();
    artIn();
    const drawn: { color: number; alpha: number }[] = [];
    let color = 0;
    let alpha = 1;
    const graphics = {
      clear: () => {},
      fillStyle: (next: number, fade?: number) => {
        color = next;
        alpha = fade ?? 1;
      },
      fillRect: () => void drawn.push({ color, alpha }),
      setScrollFactor: () => graphics,
      setDepth: () => graphics,
    };
    const anySprite = new Proxy(
      {},
      {
        get: (_target, prop) => (prop === 'then' ? undefined : () => anySprite),
      },
    ) as unknown as Phaser.GameObjects.Image;
    const arena: { text: string; visible: boolean }[] = [];
    view.add = {
      graphics: () => graphics,
      image: () => anySprite,
      text: () => {
        const t = {
          text: '',
          x: 0,
          y: 0,
          visible: false,
          setText: (value: string) => {
            t.text = value;
            return t;
          },
          setPosition: () => t,
          setVisible: (v: boolean) => {
            t.visible = v;
            return t;
          },
          setOrigin: () => t,
          setScrollFactor: () => t,
          setDepth: () => t,
        };
        arena.push(t);
        return t;
      },
    };
    // The HUD's own recorders, in createHud's construction order.
    const make = () => {
      const s = {
        texture: '',
        text: '',
        x: 0,
        y: 0,
        visible: true,
        crop: { x: 0, width: 0 },
        setTexture(texture: string) {
          this.texture = texture;
          return this;
        },
        setText(text: string) {
          this.text = text;
          return this;
        },
        setVisible(visible: boolean) {
          this.visible = visible;
          return this;
        },
        setCrop(x: number, _y: number, width: number) {
          this.crop = { x, width };
          return this;
        },
        setX(x: number) {
          this.x = x;
          return this;
        },
        setPosition(x: number, y: number) {
          this.x = x;
          this.y = y;
          return this;
        },
        setScrollFactor: () => s,
        setOrigin: () => s,
        setScale: () => s,
        setDepth: () => s,
        setAlpha: () => s,
        setColor: () => s,
        setStroke: () => s,
        setBlendMode: () => s,
        setFlipX: () => s,
      };
      return s;
    };
    const images: ReturnType<typeof make>[] = [];
    const rects: ReturnType<typeof make>[] = [];
    const hudTexts: ReturnType<typeof make>[] = [];
    const hud = {
      as: {
        add: {
          image: () => {
            const s = make();
            images.push(s);
            return s;
          },
          rectangle: () => {
            const s = make();
            rects.push(s);
            return s;
          },
          text: () => {
            const s = make();
            hudTexts.push(s);
            return s;
          },
        },
      } as unknown as Phaser.Scene,
      // createHud's order: the marks first, then the highlights and the
      // CHEAT tag's cut texts.
      glows: () => [rects[2]!, rects[3]!],
      cuts: () => [hudTexts[1]!, hudTexts[2]!],
    };
    const updateHud = createHud(hud.as, (key) => key);
    const match = new Match('practice', false, 0, ['ryuko', 'alpha']);
    match.useCheats(cheats({ enabled: true, lowHpLine: 60 }));
    match.practice = { ...match.practice, enemyBars: true };
    const rival = match.fighters[1]!;
    view.match = match;
    (view.drawLifeBars as () => void)();
    updateHud(match, match.enemiesRemaining);
    // Both renderers read the rival's own cut — ALPHA's native 45% — and
    // at full HP neither highlights. The arena's one bar is the rival's
    // (the 1P seats without the bar bit in a Vs. match).
    const rivalLabel = arena[0]!;
    expect(match.lifeBars.map((f) => f.who)).toEqual(['alpha']);
    expect(rivalLabel.visible).toBe(true);
    expect(rivalLabel.text).toBe('Damage cut: 55%');
    expect(hud.cuts()[1].text).toBe(rivalLabel.text);
    expect(hud.glows()[1].visible).toBe(false);
    expect(drawn.some((r) => r.color === 0xff3020)).toBe(false);
    // At the line both highlight together, still reading the same cut.
    rival.hp = match.lifeLineMark(rival);
    drawn.length = 0;
    (view.drawLifeBars as () => void)();
    updateHud(match, match.enemiesRemaining);
    expect(hud.glows()[1].visible).toBe(true);
    expect(drawn.some((r) => r.color === 0xff3020)).toBe(true);
    expect(hud.cuts()[1].text).toBe(rivalLabel.text);
    // 1P's strip reads its own, different cut.
    expect(hud.cuts()[0].text).toBe('Damage cut: 40%');
  });

  it('leaves the arena bars native with cheats off', () => {
    const { view, artIn } = boot();
    artIn();
    const drawn: { color: number }[] = [];
    let color = 0;
    const graphics = {
      clear: () => {},
      fillStyle: (next: number) => (color = next),
      fillRect: () => void drawn.push({ color }),
      setScrollFactor: () => graphics,
      setDepth: () => graphics,
    };
    const anySprite = new Proxy(
      {},
      {
        get: (_target, prop) => (prop === 'then' ? undefined : () => anySprite),
      },
    ) as unknown as Phaser.GameObjects.Image;
    const texts: unknown[] = [];
    view.add = {
      graphics: () => graphics,
      image: () => anySprite,
      text: () => {
        const t = {};
        texts.push(t);
        return t;
      },
    };
    const first = scenarioOf('ryuko')[0] as Battle;
    const match = Match.story(
      'ryuko',
      {
        ...first,
        slots: [
          { ...first.slots[0]!, flags: 1 },
          null,
          null,
          null,
          null,
          null,
          null,
        ],
      },
      0,
    );
    while (!match.lifeBars.length) match.step();
    view.match = match;
    (view.drawLifeBars as () => void)();
    expect(
      drawn.some((r) => r.color === 0xffd24a || r.color === 0xff3020),
    ).toBe(false);
    expect(texts).toHaveLength(0);
  });

  it('reads the story route from the 1P’s native-equivalent life', async () => {
    // The runner’s jump values (Ryuko’s 162, 163 and 250) are native life:
    // matchOver converts the 1P’s ending life back to native units before
    // handing it to Story.next, so a scaled maximum keeps all four route
    // choices — including the tightly spaced 162/163 pair — where reading
    // the scaled life directly collapses them (HPA-767).
    const native = (life: number) => {
      const story = new Story('ryuko');
      story.next();
      const next = story.next(life, 0);
      return next.kind === 'battle'
        ? { kind: next.kind, battle: next.battle }
        : next;
    };
    const route = async (multiplier: number, hp: number) => {
      const { view, artIn, completes, finishLoad } = boot();
      artIn();
      const story = new Story('ryuko');
      const first = story.next();
      if (first.kind !== 'battle') throw new Error('expected a battle');
      view.story = story;
      const match = Match.story('ryuko', first.battle, 0);
      match.useCheats(
        cheats({ enabled: true, playerHpMultiplier: multiplier }),
      );
      match.wins = [1, 0];
      match.fighters[0].hp = hp;
      view.match = match;
      (view.matchOver as () => void)();
      if (view.wanted)
        return {
          kind: 'battle' as const,
          battle: (view.wanted as Match).battle,
        };
      await vi.waitFor(() => expect(completes).toHaveLength(1));
      finishLoad();
      return { kind: 'demo' as const, demo: (view.select as StoryDemo).index };
    };
    // ×4 (maximum 2040): 648 and 640 scaled read as native 162 and 160 —
    // the tight pair's lower edge and the route below it; 656 and 1000 land
    // in the middle and top bands.
    expect(await route(4, 648)).toEqual(native(162));
    expect(await route(4, 640)).toEqual(native(160));
    expect(await route(4, 656)).toEqual(native(164));
    expect(await route(4, 1000)).toEqual(native(250));
    // ×2 (maximum 1020): 325 reads as native 162, and 500 keeps the full-
    // life route.
    expect(await route(2, 325)).toEqual(native(162));
    expect(await route(2, 300)).toEqual(native(150));
    expect(await route(2, 500)).toEqual(native(250));
  });

  it('gives the idle interpreter the seat’s life, maxima and Low HP line before its first tick', () => {
    const { scene, view, artIn } = boot();
    artIn();
    scene.setCheats(
      cheats({ enabled: true, playerHpMultiplier: 2, lowHpLine: 100 }),
    );
    scene.setFighter('sou');
    // begin seated the fighters and set every seat's lifeLine before
    // resetIdle ticked their idle programs, so SOU's first-tick op 0x11
    // check (PC 8) already sees the 100% line on both seats.
    const [vm, opponentVm] = view.idle as {
      life: number;
      lifeMax: number;
      lifeNative: number;
      lifeLine: number;
      events: { image: number }[];
      tick(): void;
    }[];
    expect(vm.life).toBe(960);
    expect(vm.lifeMax).toBe(960);
    expect(vm.lifeNative).toBe(lifeOf('sou'));
    expect(vm.lifeLine).toBe(100);
    expect(opponentVm.lifeLine).toBe(100);
    for (let t = 0; t < 40; t++) vm.tick();
    expect(vm.events.some((e) => e.image === 360)).toBe(true);
  });
});

// HPA-765's quick mode select: the two-step menu an eligible story pick
// opens over the finished select, and its route start through the runner.
describe('mode select (HPA-765)', () => {
  const openMode = (view: { [key: string]: unknown }) => {
    const textures = view.textures as { exists: (key: string) => boolean };
    const origExists = textures.exists;
    textures.exists = () => true;
    const select = new CharacterSelect(undefined, true);
    view.select = select;
    select.done = ['ryuko', 'ryuko'];
    stepSelect(view);
    textures.exists = origExists;
    return view.select as ModeSelect;
  };

  it('lands each press of a burst without merging, and drops presses across open()', () => {
    // Under stalls whole presses queue between ticks: two 'g' taps queued
    // ahead of a frame on an armed ModeSelect must pick the mode and then
    // the route across ticks — a press is a count, not a bit level.
    vi.stubGlobal('HTMLElement', class {});
    vi.stubGlobal('HTMLButtonElement', class {});
    const { view, finishLoad } = boot();
    view.drawSelect = () => {};
    const silent = { play() {}, stop() {}, pause() {} };
    (view.sound as { get: () => unknown }).get = () => silent;
    (view.sound as { add: () => unknown }).add = () => silent;
    (view as { play?: () => void }).play = () => {};
    const down = (code: string) =>
      (view.keydown as (e: unknown) => void)({
        code,
        repeat: false,
        target: {},
        preventDefault: () => {},
      });
    const up = (code: string) => (view.keyup as (e: unknown) => void)({ code });
    const frame = () => (view.update as (t: number, d: number) => void)(0, 10);

    // Pressing before a screen transition opens must not leak onto the
    // new screen's first tick: open() clears queued presses.
    view.select = new Title();
    frame();
    down('KeyG');
    up('KeyG');
    (view.open as (s: unknown) => void)(new CharacterSelect(undefined, true));
    expect(controls(view)).toEqual([]);
    frame();
    expect((view.select as CharacterSelect).decided).toEqual([false, false]);

    // On an armed ModeSelect, two queued 'g' presses step mode then route
    // across released ticks rather than collapsing into one hold.
    const mode = openMode(view);
    frame(); // arm tick
    down('KeyG');
    up('KeyG');
    down('KeyG');
    up('KeyG');
    for (let i = 0; i < 20 && !mode.done; i++) frame();
    expect(mode.done).toBeTruthy();
    finishLoad();
  });

  it('takes a held pad’s repeated downs as one press, not a burst', () => {
    // A focused pad button's keydown fires on every auto-repeat, each a
    // control(..., true) with no up between. Counted, they would pulse a
    // fresh edge apiece and walk the mode pick straight through the route
    // step — a down still held is the same press.
    const { view } = boot();
    view.drawSelect = () => {};
    const silent = { play() {}, stop() {}, pause() {} };
    (view.sound as { get: () => unknown }).get = () => silent;
    (view.sound as { add: () => unknown }).add = () => silent;
    const mode = openMode(view);
    const frame = () => (view.update as (t: number, d: number) => void)(0, 10);
    const press = () =>
      (view.control as (control: string, down: boolean) => void)('punch', true);
    frame(); // the arm tick: the pick's button can't also choose
    for (let i = 0; i < 20; i++) {
      press();
      frame();
    }
    // The one real edge picks the mode; the held level latches the route
    // step, which phantom presses would have confirmed too.
    expect(mode.stage).toBe(1);
    expect(mode.done).toBeNull();
  });

  it('opens the selector on an eligible story pick instead of the sign battle', () => {
    const { view } = boot();
    const mode = openMode(view);
    expect(mode).toBeInstanceOf(ModeSelect);
    expect(mode.background.done).toEqual(['ryuko', 'ryuko']);
    // No Chii match is started and no demo loads yet.
    expect(view.loading).toBe(false);
    expect(view.wanted).toBeUndefined();
    expect(view.story).toBeNull();
    expect(mode.globals).toBe(view.globals);
  });

  it('keeps an excluded story on its direct start', () => {
    const { view } = boot();
    // GOLF opens no mode select and starts his story directly (HPA-858:
    // only the 34 regular Chii openers and the bosses take the
    // selector).
    const select = new CharacterSelect(undefined, true);
    view.select = select;
    select.done = ['golf', 'golf'];
    stepSelect(view);
    expect(view.select).toBe(select);
    expect(view.loading).toBe(true);
  });

  it('reads a pick key still down at the transition as held, not fresh on its repeat', () => {
    // open() clears held input; before the fix, a pick key still down
    // armed the selector on an empty tick and its next keyboard repeat
    // repopulated held — the held press then looked fresh and confirmed
    // the mode without the key ever coming up (HPA-765 review).
    vi.stubGlobal('HTMLElement', class {});
    vi.stubGlobal('HTMLButtonElement', class {});
    const { view, artIn } = boot();
    artIn();
    // The frames below need no drawing; the menu's art has its own test.
    view.drawSelect = () => {};
    const down = (code: string, repeat = false) =>
      (view.keydown as (e: unknown) => void)({
        code,
        repeat,
        target: {},
        preventDefault: () => {},
      });
    const up = (code: string) => (view.keyup as (e: unknown) => void)({ code });
    const frame = () => (view.update as (t: number, d: number) => void)(0, 10);

    // The pick press (G = punch) — and a direction — still down as the
    // pick's done lands: the selector opens inside this frame.
    down('KeyG');
    down('ArrowRight');
    const select = new CharacterSelect(undefined, true);
    view.select = select;
    select.done = ['ryuko', 'ryuko'];
    frame();
    const mode = view.select as ModeSelect;
    expect(mode).toBeInstanceOf(ModeSelect);
    const start = mode.choice;

    // The arm frame, then the held keys' repeats with no release: held
    // input is not fresh — it can neither confirm nor move.
    frame();
    down('KeyG', true);
    frame();
    down('ArrowRight', true);
    frame();
    frame();
    expect(mode.stage).toBe(0);
    expect(mode.choice).toBe(start);
    expect(mode.done).toBeNull();

    // A real release and a fresh press confirm the mode.
    up('KeyG');
    up('ArrowRight');
    frame();
    down('KeyG');
    frame();
    expect(mode.stage).toBe(1);
    expect(mode.done).toBeNull();
  });

  it('enters the picked route through the runner with the life its take left', async () => {
    const { view, completes, finishLoad } = boot();
    const mode = openMode(view);
    mode.stage = 1;
    mode.done = 'story-easy';
    stepSelect(view);
    expect(view.loading).toBe(true);
    const story = view.story as Story;
    expect(story.who).toBe('ryuko');
    // Ryuko easy: the runner lands on step 4's demo, the 1P at the native
    // life the skipped Chii battle would have left (510 − 1 − 100).
    expect(story.step).toBe(4);
    expect(view.storyLife).toBe(lifeOf('ryuko') - 1 - 100);
    expect(view.storyLost).toBe(0);
    expect(view.storyHeld).toEqual(mode.background.drawn);
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    finishLoad();
    expect(view.select).toBeInstanceOf(StoryDemo);
  });

  it('resets the run’s cheated mark at the route pick, not the fighter pick', () => {
    const { scene, view, statuses, artIn } = boot();
    artIn();
    scene.setCheats({ ...DEFAULT_CHEATS, enabled: true });
    scene.reset('practice');
    expect(statuses.at(-1)?.cheated).toBe(true);
    scene.setCheats({ ...DEFAULT_CHEATS });
    const mode = openMode(view);
    // The fighter pick alone keeps the old run's mark.
    expect(statuses.at(-1)?.cheated).toBe(true);
    mode.stage = 1;
    mode.done = 'br-zero';
    stepSelect(view);
    (view.report as () => void)();
    expect(statuses.at(-1)?.cheated).toBe(false);
  });

  it('reports story mode without an extra choosingMode flag while selecting', () => {
    const { view, statuses } = boot();
    const story = new Story('ryuko');
    const first = story.next();
    if (first.kind !== 'battle') throw new Error('expected a battle');
    view.story = story;
    view.match = Match.story('ryuko', first.battle, 0);
    openMode(view);
    const last = statuses.at(-1)!;
    expect(last).toMatchObject({
      selecting: true,
      mode: 'story',
    });
    expect('choosingMode' in last).toBe(false);
  });

  it('Escape on the mode step reopens the story select; Escape on the route step steps back', () => {
    vi.stubGlobal('HTMLElement', class {});
    const { view } = boot();
    const mode = openMode(view);
    mode.stage = 1;
    esc(view);
    expect(view.select).toBe(mode);
    expect(mode.stage).toBe(0);
    esc(view);
    const select = view.select as CharacterSelect;
    expect(select).toBeInstanceOf(CharacterSelect);
    expect(select.story).toBe(true);
  });

  it('drops the outgoing select’s queued taps when its selector opens over it', () => {
    vi.stubGlobal('HTMLElement', class {});
    vi.stubGlobal('HTMLButtonElement', class {});
    const { view } = boot();
    view.drawSelect = () => {};
    const silent = { play() {}, stop() {}, pause() {} };
    (view.sound as { get: () => unknown }).get = () => silent;
    (view.sound as { add: () => unknown }).add = () => silent;
    const key = keys(view);
    const frame = () => (view.update as (t: number, d: number) => void)(0, 10);
    // The select's two quick taps queue before the selector opens over it.
    key.down('KeyG');
    key.up('KeyG');
    key.down('KeyG');
    key.up('KeyG');
    const mode = openMode(view);
    // The overlay keeps the select's art and track, not its presses: no tap
    // survives to arm or confirm the mode step.
    expect(controls(view)).toEqual([]);
    frame();
    frame();
    expect(mode.done).toBeNull();
    expect(mode.stage).toBe(0);
  });

  it('Escape after the route pick cancels the start still loading', async () => {
    vi.stubGlobal('HTMLElement', class {});
    const { view, finishLoad, statuses } = boot();
    const mode = openMode(view);
    mode.stage = 1;
    mode.done = 'story-easy';
    stepSelect(view);
    expect(view.loading).toBe(true);
    // No cheat value needs restoring (HPA-1223): the cancellation still
    // reports at once, with the mode sign and cleared loading.
    view.cheatedBeforeRoute = undefined;
    const reported = statuses.length;
    esc(view);
    expect(view.loading).toBe(false);
    expect(view.select).toBe(mode);
    expect(mode.stage).toBe(0);
    expect(mode.done).toBeNull();
    expect(statuses.length).toBeGreaterThan(reported);
    expect(statuses.at(-1)).toMatchObject({
      screen: 'mode select',
      loading: false,
      choice: mode.highlighted,
    });
    expect(statuses.at(-1)?.seats).toBeUndefined();
    // The demo's module and art land cancelled: the menu stays, and the
    // late completion reports nothing that reopens the route.
    await vi.dynamicImportSettled();
    await new Promise((resolve) => setTimeout(resolve));
    finishLoad();
    expect(view.select).toBe(mode);
    expect(statuses.at(-1)?.loading).toBe(false);
  });

  it('blocks an attack sampled with the View that cancels a route load', async () => {
    vi.stubGlobal('HTMLElement', class {});
    const { view, finishLoad } = boot();
    const mode = openMode(view);
    mode.stage = 1;
    mode.done = 'story-easy';
    stepSelect(view);
    expect(view.loading).toBe(true);
    // A connected pad holds punch in the very sample that presses View.
    pads([pad([], 0), null]);
    poll(view);
    pads([pad([2, 8], 0), null]);
    poll(view);
    // View cancelled the load; the sampled attack is not carried out of it.
    expect(view.loading).toBe(false);
    expect(view.select).toBe(mode);
    expect(mode.done).toBeNull();
    expect(controls(view)).toEqual([]);
    // Still held: neutral until released, then a fresh press is the attack.
    poll(view);
    expect(controls(view)).toEqual([]);
    pads([pad([], 0), null]);
    poll(view);
    pads([pad([2], 0), null]);
    poll(view);
    expect(controls(view)).toEqual(['punch']);
    await vi.dynamicImportSettled();
    await new Promise((resolve) => setTimeout(resolve));
    finishLoad();
    expect(view.select).toBe(mode);
  });

  it('drops a key sampled beside the Escape that cancels a route load', async () => {
    vi.stubGlobal('HTMLElement', class {});
    vi.stubGlobal('HTMLButtonElement', class {});
    const { view, finishLoad } = boot();
    const mode = openMode(view);
    mode.stage = 1;
    mode.done = 'story-easy';
    stepSelect(view);
    expect(view.loading).toBe(true);
    // The key lands between polls, then Esc cancels the start in the same
    // frame's keydown: the press goes with the cancelled load.
    keys(view).down('KeyG');
    esc(view);
    expect(view.loading).toBe(false);
    expect(controls(view)).toEqual([]);
    await vi.dynamicImportSettled();
    await new Promise((resolve) => setTimeout(resolve));
    finishLoad();
    expect(view.select).toBe(mode);
  });

  it('R on the selector returns to the title', () => {
    vi.stubGlobal('HTMLElement', class {});
    const { view } = boot();
    openMode(view);
    r(view);
    expect(view.select).toBeInstanceOf(Title);
  });

  it('Enter feeds a select press only while the selector is up', () => {
    vi.stubGlobal('HTMLElement', class {});
    vi.stubGlobal('HTMLButtonElement', class {});
    const { scene, view } = boot();
    const enter = () =>
      (view.keydown as (e: unknown) => void)({
        code: 'Enter',
        repeat: false,
        target: {},
        preventDefault: () => {},
      });
    scene.openSelect();
    enter();
    expect(controls(view)).toEqual([]);
    openMode(view);
    enter();
    expect(controls(view)).toEqual(['punch']);
  });

  it('leaves a focused button’s Enter — or one already taken — to the DOM', () => {
    // Tab → Menu → Enter must activate Menu, not confirm the route:
    // the keydown's preventDefault cancels a button's native activation
    // and its punch lands on the selector the same tick (HPA-765 final
    // review). The paused selector's Resume button is the same case.
    vi.stubGlobal('HTMLElement', class {});
    class Button extends (globalThis.HTMLElement as new () => object) {}
    vi.stubGlobal('HTMLButtonElement', Button);
    const { view } = boot();
    openMode(view);
    const down = (target: object, defaultPrevented = false) => {
      let prevented = 0;
      (view.keydown as (e: unknown) => void)({
        code: 'Enter',
        repeat: false,
        target,
        defaultPrevented,
        preventDefault: () => void prevented++,
      });
      return prevented;
    };
    // A focused DOM button keeps Enter's default action and feeds no
    // canvas punch; an event a handler already took is left alone too.
    expect(down(new Button())).toBe(0);
    expect(controls(view)).toEqual([]);
    expect(down({}, true)).toBe(0);
    expect(controls(view)).toEqual([]);
    // The canvas's own Enter still confirms.
    expect(down({})).toBe(1);
    expect(controls(view)).toEqual(['punch']);
  });

  it('keeps the finished select’s track running across the overlay without stopping or restarting it', () => {
    const { view } = boot();
    const stopAll = vi.fn();
    (view.sound as { stopAll: () => void }).stopAll = stopAll;
    const track = { stop: vi.fn(), play: vi.fn(), pause: () => {} };
    view.selectTrack = track;
    openMode(view);
    expect(view.selectTrack).toBe(track);
    expect(stopAll).not.toHaveBeenCalled();
    expect(track.stop).not.toHaveBeenCalled();
    expect(track.play).not.toHaveBeenCalled();
  });

  it('draws the selector’s player objects in the finished select’s palettes', () => {
    const { view } = boot();
    const mode = openMode(view);
    const background = mode.background;
    // Seat 0's palette (3, J), kept on the finished select.
    background.drawn[0] = 3;
    const textures = view.textures as { exists(key: string): boolean };
    textures.exists = (key) => key === 'ryuko-1@3';
    const calls: (string | undefined)[] = [];
    const sprite = new Proxy(
      {},
      {
        get: (_target, prop) => {
          if (prop === 'then') return undefined;
          return (value?: unknown) => {
            if (prop === 'setTexture') calls.push(value as string);
            return sprite;
          };
        },
      },
    ) as unknown as Phaser.GameObjects.Image;
    const o = {
      container: 'ryuko',
      action: 0,
      pc: 0,
      timer: Infinity,
      frame: {
        pc: 0,
        image: 1,
        duration: 0,
        dx: 0,
        dy: 0,
        flip_x: false,
        flip_y: false,
        ignore_facing: false,
        packed_image: 1,
        extra_bytes: '',
      },
      displayed: true,
      x: 100,
      y: 200,
      vx: 0,
      vy: 0,
      ax: 0,
      ay: 0,
      facing: 1 as const,
      z: 0x50,
      color: { mode: 0, r: 0, g: 0, b: 0, fade: 0 },
      locals: {},
      alive: true,
      born: 0,
      owner: 0,
      single: null,
      call: null,
    };
    (
      view.drawSelectObject as (
        sprite: Phaser.GameObjects.Image,
        o: unknown,
        index: number,
      ) => void
    )(sprite, o, 0);
    // Seat 0's palette (3, J) lives on the background's drawn: the object
    // takes its recoloured texture from there, not a palette of its own.
    expect(calls).toContain('ryuko-1@3');

    // A sign board object has owner -1; drawing it must use palette 0, not
    // look up drawn[-1] -> NaN.
    calls.length = 0;
    textures.exists = (key) => key === 'zaku-8001';
    (
      view.drawSelectObject as (
        sprite: Phaser.GameObjects.Image,
        o: unknown,
        index: number,
      ) => void
    )(
      sprite,
      {
        ...o,
        container: 'zaku',
        owner: -1,
        frame: { ...o.frame, image: 8001 },
      },
      1,
    );
    expect(calls).toEqual(['zaku-8001']);
  });

  it('caches SAIBA’s fitted idle and blink even on the default palette', () => {
    const { view, canvasCopies } = boot();
    // The blink is painted at the idle drawing’s source resolution.
    const { width, height } = CHARACTERS.saiba.images.find(
      (i) => i.index === 4,
    )!;
    Object.assign(view.textures as object, {
      get: (key: string) => ({
        getSourceImage: () => ({ key, width, height }),
      }),
    });
    const recolor = view.recolored as (
      image: number,
      who: Who,
      palette: number,
    ) => string;
    for (const image of [3, 4]) {
      const key = recolor.call(view, image, 'saiba', 0);
      expect(key).toBe(`saiba-${image}@0`);
      expect(canvasCopies).toContainEqual({ key, sourceKey: `saiba-${image}` });
    }
    expect(recolor.call(view, 4, 'saiba', 1)).toBe('saiba-4@1');
  });

  it('cuts SAIBA’s En300 halves from the same fitted hit texture', () => {
    const { view } = boot();
    const drawImage = vi.fn();
    const textures = view.textures as Phaser.Textures.TextureManager;
    const create = textures.createCanvas;
    Object.assign(textures, {
      get: (key: string) => ({
        getSourceImage: () => {
          const image = Number(key.split('-')[1].split('@')[0]);
          const size = CHARACTERS.saiba.images.find((i) => i.index === image)!;
          return { key, width: size.width, height: size.height };
        },
      }),
      createCanvas: (key: string, w: number, h: number) => {
        const canvas = create(key, w, h)!;
        canvas.context.drawImage = drawImage;
        return canvas;
      },
    });
    const recolor = view.recolored as (
      image: number,
      who: Who,
      palette: number,
    ) => string;
    for (const palette of [0, 2]) {
      for (const [image, offset] of [
        [421, 0],
        [363, -132],
      ]) {
        recolor.call(view, image, 'saiba', palette);
        expect(drawImage).toHaveBeenLastCalledWith(
          expect.objectContaining({ key: `saiba-47@${palette}` }),
          offset,
          0,
        );
      }
    }
  });

  it('paints fixed and generated palettes through the recolour cache', () => {
    const { view } = boot();
    type Canvas = {
      putData(data: { data: Uint8ClampedArray }): Canvas;
      getData(
        x: number,
        y: number,
        w: number,
        h: number,
      ): {
        data: Uint8ClampedArray;
      };
    };
    const textures = view.textures as {
      exists(key: string): boolean;
      createCanvas(key: string, width: number, height: number): Canvas;
    };
    textures.exists = () => false;
    const source = CHARACTERS.ryuko.palettes[0]![0]!;
    const made = new Map<string, Canvas>();
    const createCanvas = textures.createCanvas;
    textures.createCanvas = (key, width, height) => {
      const canvas = createCanvas(key, width, height).putData({
        data: new Uint8ClampedArray([
          source >> 16,
          (source >> 8) & 255,
          source & 255,
          255,
        ]),
      });
      made.set(key, canvas);
      return canvas;
    };
    const image = CHARACTERS.ryuko.images.find((i) => !i.own)!.index;
    const palette = generatedPalette(11, 2);
    const key = (
      view.recolored as (image: number, who: Who, palette: number) => string
    ).call(view, image, 'ryuko', palette);
    expect(key).toBe(`ryuko-${image}@${palette}`);
    const generated = generatedColor(source, palette);
    expect([...made.get(key)!.getData(0, 0, 1, 1).data]).toEqual([
      generated >> 16,
      (generated >> 8) & 255,
      generated & 255,
      255,
    ]);

    const fixedKey = (
      view.recolored as (image: number, who: Who, palette: number) => string
    ).call(view, image, 'ryuko', 1);
    expect(fixedKey).toBe(`ryuko-${image}@1`);
    const fixed = CHARACTERS.ryuko.palettes[0]![1]!;
    expect([...made.get(fixedKey)!.getData(0, 0, 1, 1).data]).toEqual([
      fixed >> 16,
      (fixed >> 8) & 255,
      fixed & 255,
      255,
    ]);
  });

  it('colours SHUWA’s torn, guard and recoil seams with the suit outline', () => {
    const { view } = boot();
    const textures = view.textures as Phaser.Textures.TextureManager;
    const create = textures.createCanvas;
    // The first brown borders the suit. The last belongs to the lantern
    // except on the torn En300 drawing, where every edge belongs to the suit.
    const edges = [0x782808, 0x906018, 0x580810, 0xa81018, 0x906018];
    const rgba = (c: number) => [c >> 16, (c >> 8) & 255, c & 255, 255];
    let rendered: Phaser.Textures.CanvasTexture;
    textures.get = () =>
      ({
        getSourceImage: () => ({ width: edges.length, height: 1 }),
      }) as Phaser.Textures.Texture;
    textures.createCanvas = (key, w, h) => {
      rendered = create(key, w, h)!;
      return rendered.putData(
        {
          data: new Uint8ClampedArray(edges.flatMap(rgba)),
        } as ImageData,
        0,
        0,
      );
    };
    const recolor = view.recolored as (
      image: number,
      who: Who,
      palette: number,
    ) => string;
    for (let palette = 1; palette <= GENERATED_PALETTE_BASE; palette++) {
      const mapped = (color: number) =>
        palette === GENERATED_PALETTE_BASE
          ? generatedColor(color, palette)
          : CHARACTERS.shuwa.palettes.find(([c]) => c === color)![palette];
      const outline = rgba(mapped(edges[0]));
      recolor.call(view, 421, 'shuwa', palette);
      expect([...rendered!.getData(0, 0, edges.length, 1).data]).toEqual(
        edges.flatMap(() => outline),
      );
      for (const image of [7000, 7001, 7002, 7010, 7011, 7012, 7013]) {
        recolor.call(view, image, 'shuwa', palette);
        expect([...rendered!.getData(0, 0, edges.length, 1).data]).toEqual([
          ...outline,
          ...outline,
          ...edges.slice(2).flatMap((c) => rgba(mapped(c))),
        ]);
      }
    }
  });

  it("paints SHUWA's drawings in his chest lamp's colour swap (HPA-1356)", () => {
    const { view } = boot();
    type Canvas = {
      putData(data: { data: Uint8ClampedArray }): Canvas;
      getData(
        x: number,
        y: number,
        w: number,
        h: number,
      ): {
        data: Uint8ClampedArray;
      };
    };
    const textures = view.textures as {
      exists(key: string): boolean;
      createCanvas(key: string, width: number, height: number): Canvas;
    };
    textures.exists = () => false;
    // Each drawing a single pixel of the lamp's light blue.
    const made = new Map<string, Canvas>();
    const createCanvas = textures.createCanvas;
    textures.createCanvas = (key, width, height) => {
      const canvas = createCanvas(key, width, height).putData({
        data: new Uint8ClampedArray([0x68, 0xc8, 0xf8, 255]),
      });
      made.set(key, canvas);
      return canvas;
    };
    const recolored = (image: number, who: Who, swap?: string) =>
      (
        view.recolored as (
          image: number,
          who: Who,
          palette: number,
          swap?: string,
        ) => string
      ).call(view, image, who, 0, swap);
    const pixel = (key: string) => [...made.get(key)!.getData(0, 0, 1, 1).data];
    const swaps = swapsOf('shuwa')!;
    const drawing = swaps.images[0];
    expect(recolored(drawing, 'shuwa', 'red')).toBe(`shuwa-${drawing}@red`);
    expect(pixel(`shuwa-${drawing}@red`)).toEqual([0xf8, 0x80, 0x88, 255]);
    expect(recolored(drawing, 'shuwa', 'dark')).toBe(`shuwa-${drawing}@dark`);
    expect(pixel(`shuwa-${drawing}@dark`)).toEqual([0x56, 0x5e, 0x6c, 255]);
    // No swap, an image of RYUKO's he keeps, a set he lacks, or a fighter
    // without swaps: the plain texture.
    const hers = CHARACTERS.shuwa.images.find(
      ({ index }) => !swaps.images.includes(index),
    )!.index;
    expect([
      recolored(drawing, 'shuwa'),
      recolored(hers, 'shuwa', 'dark'),
      recolored(drawing, 'shuwa', 'gold'),
      recolored(1, 'ryuko', 'dark'),
    ]).toEqual([
      `shuwa-${drawing}`,
      `shuwa-${hers}`,
      `shuwa-${drawing}`,
      'ryuko-1',
    ]);
  });

  it("paints TOPPA's body drawings in her red lenses' colour swap and her effects in none (HPA-1267)", () => {
    const { view } = boot();
    type Canvas = {
      putData(data: { data: Uint8ClampedArray }): Canvas;
      getData(
        x: number,
        y: number,
        w: number,
        h: number,
      ): {
        data: Uint8ClampedArray;
      };
    };
    const textures = view.textures as {
      exists(key: string): boolean;
      createCanvas(key: string, width: number, height: number): Canvas;
    };
    textures.exists = () => false;
    // Each drawing a pixel of the light lens, which the test paints over to
    // the dark lens and to a colour that is none of her lenses'.
    let paint = [0x78, 0xd8, 0xf0];
    const made = new Map<string, Canvas>();
    const createCanvas = textures.createCanvas;
    textures.createCanvas = (key, width, height) => {
      const canvas = createCanvas(key, width, height).putData({
        data: new Uint8ClampedArray([...paint, 255]),
      });
      made.set(key, canvas);
      return canvas;
    };
    const recolored = (image: number, who: Who, swap?: string) =>
      (
        view.recolored as (
          image: number,
          who: Who,
          palette: number,
          swap?: string,
        ) => string
      ).call(view, image, who, 0, swap);
    const pixel = (key: string) => [...made.get(key)!.getData(0, 0, 1, 1).data];
    const swaps = swapsOf('toppa')!;
    expect(swaps.state).toBe('spiral');
    // A body drawing of hers: her one lens colour, then the other, red.
    const [drawing, other, plain] = swaps.images;
    expect(recolored(drawing, 'toppa', 'spiral')).toBe(
      `toppa-${drawing}@spiral`,
    );
    expect(pixel(`toppa-${drawing}@spiral`)).toEqual([0xe8, 0x20, 0x30, 255]);
    paint = [0x28, 0x90, 0xc0];
    recolored(other, 'toppa', 'spiral');
    expect(pixel(`toppa-${other}@spiral`)).toEqual([0xa8, 0x10, 0x20, 255]);
    // Any other colour is left as it is.
    paint = [0x20, 0x40, 0x60];
    recolored(plain, 'toppa', 'spiral');
    expect(pixel(`toppa-${plain}@spiral`)).toEqual([0x20, 0x40, 0x60, 255]);
    // No swap, or an effect of hers (the aura, the drills: her own colours
    // whatever she wears): the plain texture.
    const effect = CHARACTERS.toppa.images.find(
      ({ index }) => index >= 20000 && !swaps.images.includes(index),
    )!.index;
    expect([
      recolored(drawing, 'toppa'),
      recolored(effect, 'toppa', 'spiral'),
      recolored(drawing, 'toppa', 'dark'),
    ]).toEqual([`toppa-${drawing}`, `toppa-${effect}`, `toppa-${drawing}`]);
  });

  it("paints DELTA's crystals and vents in the swap on top of each of his eight schemes and the generated ones, and his suit in the scheme (HPA-1011)", () => {
    const { view } = boot();
    type Canvas = {
      context: { drawImage(source: { key?: string }): void };
      putData(data: { data: Uint8ClampedArray }): Canvas;
      getData(
        x: number,
        y: number,
        w: number,
        h: number,
      ): {
        data: Uint8ClampedArray;
      };
    };
    const textures = view.textures as {
      exists(key: string): boolean;
      createCanvas(key: string, width: number, height: number): Canvas;
    };
    textures.exists = () => false;
    // Each drawing one pixel of `paint`. A canvas made from another (the
    // swap's, from the scheme's) takes that one's pixel, as drawImage copies it.
    let paint = 0;
    const rgba = (color: number) =>
      new Uint8ClampedArray([
        color >> 16,
        (color >> 8) & 255,
        color & 255,
        255,
      ]);
    const made = new Map<string, Canvas>();
    const createCanvas = textures.createCanvas;
    textures.createCanvas = (key, width, height) => {
      const canvas = createCanvas(key, width, height);
      canvas.putData({ data: rgba(paint) });
      const draw = canvas.context.drawImage;
      canvas.context.drawImage = (source) => {
        draw(source);
        const from = source.key ? made.get(source.key) : undefined;
        if (from) canvas.putData({ data: from.getData(0, 0, 1, 1).data });
      };
      made.set(key, canvas);
      return canvas;
    };
    const wear = (color: number, palette: number, swap?: string) => {
      paint = color;
      const drawing = swapsOf('delta')!.images[0];
      const key = (
        view.recolored as (
          image: number,
          who: Who,
          palette: number,
          swap?: string,
        ) => string
      ).call(view, drawing, 'delta', palette, swap);
      const [r, g, b] = made.has(key)
        ? made.get(key)!.getData(0, 0, 1, 1).data
        : rgba(color);
      return (r << 16) | (g << 8) | b;
    };
    const { colors } = swapsOf('delta')!;
    const { palettes } = CHARACTERS.delta;
    const swapOf = (swap: string, color: number) =>
      colors[swap].find(([from]) => from === color)?.[1] ?? color;
    // His suit's red (c82030) is the first colour a scheme moves.
    const suit = palettes.find((row) => row[0] === 0xc82030)!;
    // Authored (owner, 25 Dec 2026): a gauntlet's CPU seats wear the
    // generated schemes too, past the eight.
    for (
      let scheme = 0;
      scheme < GENERATED_PALETTE_BASE + GENERATED_PALETTE_COUNT;
      scheme++
    ) {
      const worn =
        scheme < GENERATED_PALETTE_BASE
          ? suit[scheme]
          : generatedColor(0xc82030, scheme);
      // Plain: the scheme alone paints the suit and leaves the crystals.
      expect(wear(0xc82030, scheme)).toBe(worn);
      for (const key of Object.values(colors).flat())
        expect(wear(key[0], scheme), `plain ${scheme}`).toBe(key[0]);
      for (const swap of Object.keys(colors)) {
        // The swap finds each key as the scheme left it, and leaves the suit
        // as the scheme painted it: the tell reads, and BLASTER's vents are
        // lit, in every scheme.
        for (const [key] of colors[swap])
          expect(wear(key, scheme, swap), `${swap} scheme ${scheme}`).toBe(
            swapOf(swap, key),
          );
        expect(wear(0xc82030, scheme, swap), `${swap} suit ${scheme}`).toBe(
          worn,
        );
      }
    }
  });

  it('omits the select demo’s closing action 13 overlay while ModeSelect draws', () => {
    const { view } = boot();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = () => true;
    const node = (): Record<string, unknown> => {
      const self: Record<string, unknown> = {
        setOrigin: () => self,
        setScrollFactor: () => self,
        setDepth: () => self,
        setVisible: () => self,
        setScale: () => self,
      };
      return self;
    };
    view.add = { rectangle: node, image: node };
    const select = new CharacterSelect(undefined, true);
    select.step();
    select.step({ punch: true });
    while (!select.done) select.step();
    const overlay = select.objects.find(
      (o) => o.container === 'select' && o.action === 13,
    );
    expect(overlay?.alive && overlay.frame).toBeTruthy();
    view.select = select;
    stepSelect(view);
    const mode = view.select as ModeSelect;
    expect(mode).toBeInstanceOf(ModeSelect);
    mode.step();
    const drawn: { container: string; action: number }[] = [];
    view.drawSelectObject = (
      _sprite: unknown,
      o: { container: string; action: number },
    ) => {
      drawn.push({ container: o.container, action: o.action });
    };
    (view.drawSelect as () => void)();
    expect(drawn.some((o) => o.container === 'select' && o.action === 13)).toBe(
      false,
    );
    expect(drawn.some((o) => o.container === 'select')).toBe(true);
    expect(drawn.some((o) => o.container === 'zaku')).toBe(true);
  });

  it('confirms a canvas tap on a board into the same route entry as a key', async () => {
    const { view } = boot();
    const mode = openMode(view);
    mode.step();
    const tap = (x: number, y: number) =>
      (view.tap as (x: number, y: number) => void)(x, y);
    // The left board on each step — STORY, then ROUTE 1 — in the canvas's
    // game pixels lands the same 'story-easy' the button presses land.
    tap(242, 394);
    expect(mode.stage).toBe(1);
    for (let i = 0; i < 15; i++) mode.step();
    tap(242, 469);
    expect(mode.done).toBe('story-easy');
    stepSelect(view);
    const story = view.story as Story;
    expect(story.step).toBe(4);
    expect(view.storyLife).toBe(lifeOf('ryuko') - 1 - 100);
    await vi.dynamicImportSettled();
  });

  it('reads a canvas tap on the lit board’s drawn box, not a stale rect', () => {
    const { view } = boot();
    const mode = openMode(view);
    mode.step();
    mode.choice = 1;
    mode.step();
    const tap = (x: number, y: number) =>
      (view.tap as (x: number, y: number) => void)(x, y);
    // With B.R. lit its board's left edge lies between these two
    // coordinates, so a tap outside it picks nothing.
    tap(494, 394);
    expect(mode.stage).toBe(0);
    // The board's own drawn edge picks it.
    tap(495, 394);
    expect(mode.stage).toBe(1);
    expect(
      (
        mode.objects.filter(
          (o) => o.alive && o.frame && o.container !== 'kgt',
        )[0].frame as { image: number }
      ).image,
    ).toBe(8006);
  });

  it('ignores canvas taps while the selector is frozen or a load is on', () => {
    const { scene, view } = boot();
    const mode = openMode(view);
    mode.step();
    const tap = (x: number, y: number) =>
      (view.tap as (x: number, y: number) => void)(x, y);
    view.paused = true;
    tap(242, 394);
    view.paused = false;
    scene.setModal(true);
    tap(242, 394);
    scene.setModal(false);
    view.loading = true;
    tap(242, 394);
    view.loading = false;
    expect(mode.stage).toBe(0);
    // Live again, the same tap picks.
    tap(242, 394);
    expect(mode.stage).toBe(1);
  });

  it('drops the selector for a menu reset instead of leaving a stale one', () => {
    const { scene, view, artIn } = boot();
    artIn();
    openMode(view);
    scene.reset('cpu');
    expect(view.select).toBeNull();
    expect(scene.match.mode).toBe('cpu');
  });

  it('guards ModeSelect Escape against frozen state and unrelated loads', () => {
    vi.stubGlobal('HTMLElement', class {});
    const { scene, view } = boot();
    const mode = openMode(view);
    mode.stage = 1;

    // Paused without a modal: Escape unpauses rather than stepping back.
    view.paused = true;
    esc(view);
    expect(view.paused).toBe(false);
    expect(mode.stage).toBe(1);

    // Modal open: Escape does nothing at all.
    scene.setModal(true);
    esc(view);
    expect(view.select).toBe(mode);
    expect(mode.stage).toBe(1);
    scene.setModal(false);

    // An unrelated load in flight on stage 1 is left untouched by Escape.
    const unrelated = { kind: 'practice' };
    view.wanted = unrelated;
    view.loading = true;
    esc(view);
    expect(view.wanted).toBe(unrelated);
    expect(view.loading).toBe(true);
    expect(mode.stage).toBe(1);
  });

  it('keeps a control high while held by another key or touch input', () => {
    vi.stubGlobal('HTMLElement', class {});
    vi.stubGlobal('HTMLButtonElement', class {});
    const { view } = boot();
    const down = (code: string) =>
      (view.keydown as (e: unknown) => void)({
        code,
        repeat: false,
        target: {},
        preventDefault: () => {},
      });
    const up = (code: string) => (view.keyup as (e: unknown) => void)({ code });
    const read = () => (view.controls as () => Set<string>)();

    // Hold ArrowLeft across tick 1, then release & re-tap ArrowLeft while
    // KeyA holds the same 'left' control: because 'left' is still held,
    // consuming/deferring the queued press must not force it low.
    down('ArrowLeft');
    expect(read().has('left')).toBe(true);
    up('ArrowLeft');
    down('KeyA');
    down('ArrowLeft');
    expect(read().has('left')).toBe(true);
    up('KeyA');
    expect(read().has('left')).toBe(true);

    // Touch button held while key queues a press stays continuous too.
    (view.clearInput as () => void)();
    (view.control as (c: string, d: boolean) => void)('left', true);
    expect(read().has('left')).toBe(true);
    down('KeyA');
    up('KeyA');
    down('KeyA');
    expect(read().has('left')).toBe(true);
  });

  it('loads mode-select.bin on demand and unloads its sign textures on leave', () => {
    const { view, files, finishLoad } = boot();
    const loaded = new Set<string>();
    const removed: string[] = [];
    view.textures = {
      exists: (k: string) => loaded.has(k),
      get: () => ({ has: () => true, add: () => {} }),
      getTextureKeys: () => [...loaded],
      remove: (k: string) => {
        loaded.delete(k);
        removed.push(k);
      },
    };
    const select = new CharacterSelect(undefined, true);
    view.select = select;
    select.done = ['ryuko', 'ryuko'];
    stepSelect(view);

    // Sign textures were not resident, so mode-select pack loads on demand.
    expect(view.select).toBe(select);
    expect(view.loading).toBe(true);
    expect(files.some((f) => f.key === 'mode-select')).toBe(true);

    for (const k of MODE_SELECT_SIGN_KEYS) loaded.add(k);
    finishLoad();
    expect(view.loading).toBe(false);
    expect(view.select).toBeInstanceOf(ModeSelect);

    // Returning to title unloads every sign texture.
    (view.openTitle as () => void)();
    expect(removed).toEqual([...MODE_SELECT_SIGN_KEYS]);
    expect(loaded.size).toBe(0);
  });

  it('reports character select loading through update() while the sign pack loads, then mode select clear', () => {
    const { view, statuses, finishLoad } = boot();
    view.drawSelect = () => {};
    const loaded = new Set<string>();
    (view.textures as { exists: (key: string) => boolean }).exists = (key) =>
      loaded.has(key);
    const select = new CharacterSelect(undefined, true);
    view.select = select;
    select.done = ['ryuko', 'ryuko'];
    (view.update as (t: number, d: number) => void)(0, 10);

    // The frame that starts the request already reports it: character
    // select still up, loading, no choice or seats yet.
    expect(view.select).toBe(select);
    expect(view.loading).toBe(true);
    expect(statuses.at(-1)).toMatchObject({
      screen: 'character select',
      loading: true,
    });
    expect(statuses.at(-1)?.choice).toBeUndefined();
    expect(statuses.at(-1)?.seats).toBeUndefined();

    for (const key of MODE_SELECT_SIGN_KEYS) loaded.add(key);
    finishLoad();
    const mode = view.select as ModeSelect;
    expect(mode).toBeInstanceOf(ModeSelect);
    expect(statuses.at(-1)).toMatchObject({
      screen: 'mode select',
      loading: false,
      choice: mode.highlighted,
    });
  });
});

// HPA-858: the bosses join the selector, and each of their signs
// starts its own story path — STORY their default story, B.R. the
// generated route a new Story owns.
describe('mode select (HPA-858 bosses)', () => {
  // A finished story select whose pick is the given fighter, with the
  // selector's sign pack resident, for the menu to sit over.
  const openBossPick = (view: { [key: string]: unknown }, who: Who) => {
    const textures = view.textures as { exists: (key: string) => boolean };
    const origExists = textures.exists;
    textures.exists = () => true;
    const select = new CharacterSelect(undefined, true);
    view.select = select;
    select.done = [who, who];
    stepSelect(view);
    textures.exists = origExists;
    return view.select as ModeSelect;
  };

  it('opens the selector for each boss instead of a direct start', () => {
    const { view } = boot();
    for (const who of BOSSES) {
      const mode = openBossPick(view, who);
      expect(mode).toBeInstanceOf(ModeSelect);
      expect(mode.background.done).toEqual([who, who]);
      // No story starts and no demo loads until a sign confirms.
      expect(view.story).toBeNull();
      expect(view.loading).toBe(false);
      expect(view.wanted).toBeUndefined();
    }
  });

  it('STORY starts each boss’s own default story, on its opening demo', async () => {
    const { view, completes, finishLoad } = boot();
    for (const who of BOSSES) {
      const mode = openBossPick(view, who);
      mode.done = 'story';
      stepSelect(view);
      const story = view.story as Story;
      // The fighter's default story: no route.
      expect(story.who).toBe(who);
      expect(story.route).toBeNull();
      expect(story.br).toBe(false);
      // Each opens on its own demo 3.
      expect(story.step).toBe(0);
      await vi.waitFor(() => expect(completes).toHaveLength(1));
      finishLoad();
      expect(view.select).toBeInstanceOf(StoryDemo);
      expect((view.select as StoryDemo).index).toBe(3);
      completes.length = 0;
    }
  });

  it('B.R. starts a boss on the generated route a new Story owns, marked B.R.', async () => {
    const { scene, view, artIn, statuses, completes, finishLoad } = boot();
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = (key) => !key.startsWith('demo');
    const mode = openBossPick(view, 'shinz');
    mode.done = 'boss-br';
    stepSelect(view);
    const story = view.story as Story;
    expect(story.route).toBe('boss-br');
    expect(story.br).toBe(true);
    // The generated route starts on its own first step: no routeLife take
    // (the generated path has no Chii-sign jumps) — ANOTHER's stage-1
    // loading screen, demo 4, as every fighter's ANOTHER opens.
    expect(story.step).toBe(0);
    expect(view.storyLife).toBe(0);
    expect(view.storyLost).toBe(0);
    await passRouteDemo(view, completes, finishLoad, 4);
    // The battle is on, marked B.R., on Sakura Street with the 1P and its
    // six enemies.
    expect(story.step).toBe(1);
    expect(view.select).toBeNull();
    expect(scene.match.br).toBe(true);
    expect(scene.match.battle).toEqual(bossBrAnotherStages('shinz').stage1);
    expect(scene.match.stage).toBe('sakura');
    expect(scene.match.fighters[0].who).toBe('shinz');
    expect(scene.match.fighters).toHaveLength(7);
    // The route's own hardening seats without cheats: every enemy at the
    // route's ×2 with five stocks, and the run stays unmarked.
    expect(scene.match.cheats).toEqual(DEFAULT_CHEATS);
    expect(statuses.at(-1)?.cheated).toBe(false);
    for (const f of scene.match.fighters.slice(1))
      expect(f, f.who).toMatchObject({
        hp: 2 * lifeOf(f.who),
        maxHp: 2 * lifeOf(f.who),
        maxStock: 5,
      });
  });

  it('marks an ordinary fighter’s B.R. ZERO route B.R. too', async () => {
    const { scene, view, artIn, completes, finishLoad } = boot();
    artIn();
    const mode = openBossPick(view, 'ryuko');
    mode.stage = 1;
    mode.done = 'br-zero';
    stepSelect(view);
    const story = view.story as Story;
    expect(story.route).toBe('br-zero');
    // Ryuko br-zero: the runner lands on step 47's demo, then the route's
    // battle follows marked B.R.
    expect(view.storyLife).toBe(lifeOf('ryuko') - 1 - TAKES['br-zero']);
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    finishLoad();
    const demo = view.select as StoryDemo;
    expect(demo).toBeInstanceOf(StoryDemo);
    demo.done = true;
    stepSelect(view);
    expect(view.select).toBeNull();
    expect(scene.match.br).toBe(true);
    expect(scene.match.fighters[0].who).toBe('ryuko');
  });

  it('keeps an ordinary route’s battles unmarked', async () => {
    const { scene, view, artIn, completes, finishLoad } = boot();
    artIn();
    const mode = openBossPick(view, 'ryuko');
    mode.stage = 1;
    mode.done = 'story-easy';
    stepSelect(view);
    const story = view.story as Story;
    expect(story.route).toBe('story-easy');
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    finishLoad();
    const demo = view.select as StoryDemo;
    demo.done = true;
    stepSelect(view);
    expect(scene.match.br).toBe(false);
  });

  it('practice matches stay unmarked', () => {
    const { scene, artIn } = boot();
    artIn();
    scene.reset('practice');
    expect(scene.match.br).toBe(false);
  });

  it('Escape over a stage-0 boss confirmation cancels the pending battle load and restores the cheated mark', async () => {
    vi.stubGlobal('HTMLElement', class {});
    const { scene, view, artIn, statuses, finishLoad } = boot();
    artIn();
    scene.setCheats({ ...DEFAULT_CHEATS, enabled: true });
    scene.reset('practice');
    expect(statuses.at(-1)?.cheated).toBe(true);
    scene.setCheats({ ...DEFAULT_CHEATS });

    const mode = openBossPick(view, 'shinz');
    mode.done = 'boss-br';
    stepSelect(view);
    // The route's opening demo loads while the selector stays up.
    expect(view.loading).toBe(true);
    expect(view.select).toBe(mode);
    esc(view);
    // The cancelled pick steps back to the mode sign, still at stage 0,
    // and keeps the previous run's cheated mark since no new run started.
    expect(view.loading).toBe(false);
    expect(view.select).toBe(mode);
    expect(mode.stage).toBe(0);
    expect(mode.done).toBeNull();
    expect(statuses.at(-1)?.cheated).toBe(true);
    // The load lands cancelled: no battle starts, the pick is not replayed.
    finishLoad();
    expect(view.select).toBe(mode);
    expect(view.wanted).toBeUndefined();
    expect(scene.match.mode).toBe('practice');
    expect(statuses.at(-1)?.cheated).toBe(true);
  });

  it('Escape over a regular route load restores the cheated mark too', () => {
    vi.stubGlobal('HTMLElement', class {});
    const { scene, view, artIn, statuses, finishLoad } = boot();
    artIn();
    scene.setCheats({ ...DEFAULT_CHEATS, enabled: true });
    scene.reset('practice');
    expect(statuses.at(-1)?.cheated).toBe(true);
    scene.setCheats({ ...DEFAULT_CHEATS });

    const mode = openBossPick(view, 'ryuko');
    mode.stage = 1;
    mode.done = 'br-zero';
    stepSelect(view);
    expect(view.loading).toBe(true);
    esc(view);
    expect(view.loading).toBe(false);
    expect(statuses.at(-1)?.cheated).toBe(true);
    finishLoad();
    expect(statuses.at(-1)?.cheated).toBe(true);
  });
});

// HPA-1251: the generated B.R. LONG route through the selector — the real
// select → scene → Story → Match path keeps the route marker, Story.br and
// the HPA-972 no-partner behavior.
describe('mode select (HPA-1251 LONG route)', () => {
  // A finished story select whose pick is the given fighter, with the
  // selector's sign pack resident, for the menu to sit over.
  const openPick = (view: { [key: string]: unknown }, who: Who) => {
    const textures = view.textures as { exists: (key: string) => boolean };
    const origExists = textures.exists;
    textures.exists = () => true;
    const select = new CharacterSelect(undefined, true);
    view.select = select;
    select.done = [who, who];
    stepSelect(view);
    textures.exists = origExists;
    return view.select as ModeSelect;
  };
  // Keyboard to B.R.'s route step and onto the given route's board,
  // wherever the step's count seats it (HPA-770 seats four for a regular):
  // each press waits a release tick first — a press is a fresh edge — and
  // the walk wraps so any remembered cursor lands there.
  const confirmRoute = (mode: ModeSelect, route: Route) => {
    mode.step(); // the arm tick
    mode.choice = 1;
    mode.step({});
    mode.step({ punch: true });
    expect(mode.stage).toBe(1);
    const boards = routeBoards(mode.who, 'br');
    const index = boards.findIndex((board) => board.route === route);
    expect(index).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < 8 && mode.choice !== index; i++) {
      mode.step({});
      mode.step({ right: true });
    }
    expect(mode.choice).toBe(index);
    mode.step({});
    mode.step({ punch: true });
  };
  // The sign's drawn box, read off its object as the sprite draws it.
  const boxOf = (o: { x: number; y: number; scale?: number }) => {
    const s = o.scale ?? 1;
    return {
      x: (o.x - 130) * 1.5,
      y: (o.y - 204) * 1.5,
      w: 390 * s,
      h: 306 * s,
    };
  };

  it('carries a keyboard LONG pick through its loading screen into a B.R. match with its Z-MEGA ally', async () => {
    // Seed 6 picks Z Carrier Deck from the shared B.R. pool.
    const { scene, view, artIn, completes, finishLoad } = boot(undefined, 6);
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = (key) => !key.startsWith('demo');
    const mode = openPick(view, 'ryuko');
    confirmRoute(mode, 'br-long');
    expect(mode.done).toBe('br-long');
    stepSelect(view);
    const story = view.story as Story;
    // The generated route a fresh Story owns, marked B.R. from the pick.
    expect(story.who).toBe('ryuko');
    expect(story.route).toBe('br-long');
    expect(story.br).toBe(true);
    // It starts on its own first step — no routeLife take, no Chii-sign
    // jumps: the HERE COMES A NEW CHALLENGER screen, demo 24.
    expect(story.step).toBe(0);
    expect(view.storyLife).toBe(0);
    expect(view.storyLost).toBe(0);
    await passRouteDemo(view, completes, finishLoad, 24);
    // The route's battle is on: the seed's stage, marked B.R., with the 1P,
    // its twelve enemies, the delayed usual companion and the first-tick
    // Z-MEGA ally (15 seats).
    expect(view.select).toBeNull();
    expect(scene.match.br).toBe(true);
    expect(scene.match.battle).toEqual(brLongBattle('ryuko', 6));
    expect(scene.match.stage).toBe('deck');
    expect(scene.match.fighters).toHaveLength(15);
    const partner = scene.match.fighters.at(-1)!;
    expect(partner.who).toBe('zmega');
    expect(partner.present).toBe(true);
    // Once the fight is on, Z-MEGA draws the partner's life bar.
    while (scene.match.roundTicks <= scene.match.fightTick) scene.match.step();
    expect(scene.match.lifeBars).toEqual([partner]);
  });

  it('a lost LONG battle runs the scene’s Continue into an identical retry, the route kept', async () => {
    const { scene, view, artIn, completes, finishLoad } = boot(undefined, 6);
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = (key) => !key.startsWith('demo');
    const mode = openPick(view, 'ryuko');
    confirmRoute(mode, 'br-long');
    stepSelect(view);
    const story = view.story as Story;
    expect(story.route).toBe('br-long');
    await passRouteDemo(view, completes, finishLoad, 24);
    const first = scene.match;
    // The 1P falls: the battle's Continue flag (bit 0) opens the screen.
    first.fighters[0]!.hp = 0;
    for (let i = 0; i < 4000 && !first.resultReady; i++) first.step();
    const palettes = first.palettes;
    (view.matchOver as () => void)();
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    finishLoad();
    expect(view.select).toBeInstanceOf(Continue);
    // YES replays the same battle through the runner, still on the route
    // — not its loading screen.
    stepSelect(view); // the arm tick
    (view.stepSelect as (input: object) => void)({ kick: true });
    const second = scene.match;
    expect(second).not.toBe(first);
    expect(view.select).toBeNull();
    expect(second.battle).toEqual(brLongBattle('ryuko', 6));
    // The seed's stage too (HPA-1236): seed 6's Z Carrier Deck again.
    expect(second.stage).toBe('deck');
    expect(second.fighters).toHaveLength(15);
    expect(second.fighters.at(-1)?.who).toBe('zmega');
    expect(second.palettes).toEqual(palettes);
    expect(story.route).toBe('br-long');
  });

  it('the HPA-972 no-partner cheat drops the allies from the LONG match', async () => {
    const { scene, view, artIn, completes, finishLoad } = boot();
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = (key) => !key.startsWith('demo');
    scene.setCheats({ ...DEFAULT_CHEATS, enabled: true, brNoPartner: true });
    const mode = openPick(view, 'ryuko');
    confirmRoute(mode, 'br-long');
    stepSelect(view);
    const story = view.story as Story;
    expect(story.route).toBe('br-long');
    expect(story.br).toBe(true);
    await passRouteDemo(view, completes, finishLoad, 24);
    expect(scene.match.br).toBe(true);
    expect(scene.match.fighters).toHaveLength(13);
    expect(scene.match.fighters.map((f) => f.who)).not.toContain('zmega');
  });

  it('a boss’s LONG pick starts the generated route a fresh Story owns', async () => {
    const { scene, view, artIn, completes, finishLoad } = boot();
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = (key) => !key.startsWith('demo');
    const mode = openPick(view, 'shinz');
    confirmRoute(mode, 'br-long');
    expect(mode.done).toBe('br-long');
    const random = vi.spyOn(Math, 'random').mockReturnValueOnce(7 / 2 ** 32);
    stepSelect(view);
    random.mockRestore();
    const story = view.story as Story;
    expect(story.route).toBe('br-long');
    expect(story.br).toBe(true);
    // A boss's LONG opens on the same loading screen.
    await passRouteDemo(view, completes, finishLoad, 24);
    expect(scene.match.br).toBe(true);
    expect(scene.match.battle).toEqual(brLongBattle('shinz', 7));
    expect(scene.match.fighters).toHaveLength(35);
    expect(scene.match.enemiesOfOne).toHaveLength(34);
    const first = scene.match.fighters[1];
    expect(first).toMatchObject({
      maxHp: lifeOf(first.who),
      maxStock: stocksOf(first.who),
    });
  });

  it('a lost boss LONG retries the exact same seeded lineup from Continue', async () => {
    const { scene, view, artIn, completes, finishLoad } = boot();
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = (key) => !key.startsWith('demo');
    const mode = openPick(view, 'zenka');
    confirmRoute(mode, 'br-long');
    const random = vi.spyOn(Math, 'random').mockReturnValueOnce(7 / 2 ** 32);
    stepSelect(view);
    random.mockRestore();
    const story = view.story as Story;
    await passRouteDemo(view, completes, finishLoad, 24);
    const first = scene.match;
    expect(first.battle).toEqual(brLongBattle('zenka', 7));
    const lineup = first.battle!.slots.map((slot) => slot!.player);

    first.fighters[0]!.hp = 0;
    for (let i = 0; i < 4000 && !first.resultReady; i++) first.step();
    (view.matchOver as () => void)();
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    finishLoad();
    expect(view.select).toBeInstanceOf(Continue);
    stepSelect(view); // the arm tick
    (view.stepSelect as (input: object) => void)({ kick: true });

    const second = scene.match;
    expect(second).not.toBe(first);
    expect(view.select).toBeNull();
    expect(second.battle).toBe(first.battle);
    expect(second.battle!.slots.map((slot) => slot!.player)).toEqual(lineup);
    expect(second.fighters).toHaveLength(35);
    expect(story.route).toBe('br-long');
  });

  it('a tap on the LONG board starts the route (touch)', async () => {
    const { scene, view, artIn, completes, finishLoad } = boot();
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = (key) => !key.startsWith('demo');
    const mode = openPick(view, 'ryuko');
    mode.step(); // the arm tick
    mode.choice = 1;
    mode.step({});
    mode.step({ punch: true }); // B.R.'s four boards
    const long = (
      mode.objects.filter(
        (o) => o.alive && o.frame && o.container !== 'kgt',
      ) as { x: number; y: number; scale?: number }[]
    ).map(boxOf)[
      routeBoards('ryuko', 'br').findIndex((board) => board.route === 'br-long')
    ];
    expect(mode.tap(long.x + 1, long.y + 1)).toBe(true);
    expect(mode.done).toBe('br-long');
    stepSelect(view);
    const story = view.story as Story;
    expect(story.route).toBe('br-long');
    expect(story.br).toBe(true);
    await passRouteDemo(view, completes, finishLoad, 24);
    expect(scene.match.br).toBe(true);
  });

  it('Escape backs the boss B.R. route step out and cancels its start', () => {
    vi.stubGlobal('HTMLElement', class {});
    const { scene, view, artIn, statuses, finishLoad } = boot();
    artIn();
    scene.setCheats({ ...DEFAULT_CHEATS, enabled: true });
    scene.reset('practice');
    expect(statuses.at(-1)?.cheated).toBe(true);
    scene.setCheats({ ...DEFAULT_CHEATS });
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = () => true;
    const mode = openPick(view, 'zenka');
    mode.step();
    mode.choice = 1;
    mode.step({});
    mode.step({ punch: true });
    expect([mode.stage, mode.done]).toEqual([1, null]);
    esc(view);
    expect([mode.stage, mode.done, mode.choice]).toEqual([0, null, 1]);
    // The same sign reopens the route step; confirm the generated
    // ANOTHER route there, then cancel it while loading.
    mode.step({});
    mode.step({ punch: true });
    expect([mode.stage, mode.done]).toEqual([1, null]);
    mode.choice = 0;
    mode.step({});
    mode.step({ punch: true });
    expect(mode.done).toBe('boss-br');
    stepSelect(view);
    expect(view.loading).toBe(true);
    esc(view);
    expect(view.loading).toBe(false);
    expect(view.select).toBe(mode);
    expect(mode.stage).toBe(0);
    expect(mode.done).toBeNull();
    expect(statuses.at(-1)?.cheated).toBe(true);
    finishLoad();
    expect(view.select).toBe(mode);
    expect(view.wanted).toBeUndefined();
  });
});

// HPA-770: the generated B.R. CHAOS route through the selector — the real
// select → scene → Story → Match path on the interim playable lineup.
describe('mode select (HPA-770 CHAOS route)', () => {
  // A finished story select whose pick is the given fighter, with the
  // selector's sign pack resident, for the menu to sit over.
  const openPick = (view: { [key: string]: unknown }, who: Who) => {
    const textures = view.textures as { exists: (key: string) => boolean };
    const origExists = textures.exists;
    textures.exists = () => true;
    const select = new CharacterSelect(undefined, true);
    view.select = select;
    select.done = [who, who];
    stepSelect(view);
    textures.exists = origExists;
    return view.select as ModeSelect;
  };
  const confirmRoute = (mode: ModeSelect, route: Route) => {
    mode.step(); // the arm tick
    mode.choice = 1;
    mode.step({});
    mode.step({ punch: true });
    expect(mode.stage).toBe(1);
    const boards = routeBoards(mode.who, 'br');
    const index = boards.findIndex((board) => board.route === route);
    expect(index).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < 8 && mode.choice !== index; i++) {
      mode.step({});
      mode.step({ right: true });
    }
    expect(mode.choice).toBe(index);
    mode.step({});
    mode.step({ punch: true });
  };

  it('carries a keyboard CHAOS pick through demo 23 into a B.R. match on its seeded stage', async () => {
    // Seed 6 picks Z Carrier Deck from the shared B.R. pool.
    const { scene, view, artIn, completes, finishLoad } = boot(undefined, 6);
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = (key) => !key.startsWith('demo');
    const mode = openPick(view, 'ryuko');
    confirmRoute(mode, 'br-chaos');
    expect(mode.done).toBe('br-chaos');
    stepSelect(view);
    const story = view.story as Story;
    // The generated route a fresh Story owns, marked B.R. from the pick.
    expect(story.who).toBe('ryuko');
    expect(story.route).toBe('br-chaos');
    expect(story.br).toBe(true);
    // It starts on its own first step — no routeLife take, no Chii-sign
    // jumps: the red DANGER!! HERE COMES NEW CHALLENGER screen, demo 23.
    expect(story.step).toBe(0);
    expect(view.storyLife).toBe(0);
    expect(view.storyLost).toBe(0);
    await passRouteDemo(view, completes, finishLoad, 23);
    // The interim battle is on: Z Carrier Deck, marked B.R., the 1P, both
    // lane openers, their waiting successors and the waiting mate.
    expect(view.select).toBeNull();
    expect(scene.match.br).toBe(true);
    expect(scene.match.stage).toBe('deck');
    expect(scene.match.stageWidth).toBe(1920);
    expect(scene.match.battle?.type).toBe(1);
    expect(scene.match.battle?.rounds).toBe(1);
    expect(scene.match.battle?.time).toBe(0);
    expect(scene.match.fighters).toHaveLength(51);
    expect(scene.match.fighters[0]!.who).toBe('ryuko');
    expect(
      scene.match.fighters.flatMap((f, i) => (f.present ? [i] : [])),
    ).toEqual([0, 1, 33]);
    // Native stats on the route: no boss toughness, no cheat snapshot.
    expect(scene.match.cheats).toEqual(DEFAULT_CHEATS);
    for (const f of scene.match.fighters.slice(1))
      expect(f, f.who).toMatchObject({ maxHp: lifeOf(f.who) });
  });

  it('carries a boss CHAOS pick into a partnerless battle without their mirror', async () => {
    const { scene, view, artIn, completes, finishLoad } = boot(undefined, 5);
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = (key) => !key.startsWith('demo');
    const mode = openPick(view, 'zenka');
    confirmRoute(mode, 'br-chaos');
    expect(mode.done).toBe('br-chaos');
    stepSelect(view);
    const story = view.story as Story;
    expect(story.who).toBe('zenka');
    expect(story.route).toBe('br-chaos');
    expect(story.br).toBe(true);
    await passRouteDemo(view, completes, finishLoad, 23);

    expect(scene.match.br).toBe(true);
    expect(scene.match.battle).toEqual(brChaosBattle('zenka', 5));
    expect(scene.match.fighters).toHaveLength(51);
    expect(scene.match.enemiesOfOne).toHaveLength(50);
    expect(scene.match.fighters.slice(1).map((f) => f.who)).not.toContain(
      'zenka',
    );
    expect(
      scene.match.fighters.some((f, i) => i > 0 && !scene.match.hostile(0, i)),
    ).toBe(false);
    expect(
      scene.match.fighters.filter(
        (f, i) => i > 0 && (BOSSES as readonly Who[]).includes(f.who),
      ),
    ).toHaveLength(BOSSES.length - 1);
    const bossLane = scene.match.battle!.chaos!.pairCount + 1;
    expect(bossLane).toBe(35);
    expect(
      scene.match.fighters.flatMap((f, i) => (f.present ? [i] : [])),
    ).toEqual([0, 1, bossLane]);
  });

  it('a lost CHAOS battle runs Continue into the identical immutable lineup', async () => {
    const { scene, view, artIn, completes, finishLoad, statuses } = boot();
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = (key) => !key.startsWith('demo');
    const mode = openPick(view, 'ryuko');
    confirmRoute(mode, 'br-chaos');
    stepSelect(view);
    const story = view.story as Story;
    expect(story.route).toBe('br-chaos');
    await passRouteDemo(view, completes, finishLoad, 23);
    const first = scene.match;
    // The live battle announces its full derived count.
    expect(statuses.at(-1)?.enemiesRemaining).toBe(49);
    const originalLineup = first.fighters.map((f) => f.who);
    const one = first.fighters[0]!;
    const foe = first.fighters[1]!;
    const successor = first.fighters[2]!;
    foe.hp = 0;
    foe.caught = one;
    (first as unknown as { knockOut(f: unknown): void }).knockOut(foe);
    for (let t = 0; t < 120 && !successor.present; t++) first.step();
    expect(first.fighters[1]).toBe(foe);
    expect(successor.present).toBe(true);
    expect(first.enemiesRemaining).toBe(48);
    (view.report as () => void)();
    expect(statuses.at(-1)?.enemiesRemaining).toBe(48);
    // The 1P falls at 0 life: the battle's Continue flag (bit 0) opens
    // the screen.
    one.hp = 0;
    for (let i = 0; i < 4000 && !first.resultReady; i++) first.step();
    const palettes = first.palettes;
    (view.matchOver as () => void)();
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    finishLoad();
    expect(view.select).toBeInstanceOf(Continue);
    // The finished battle kept behind the screen announces nothing.
    expect(statuses.at(-1)?.enemiesRemaining).toBeUndefined();
    // YES replays the same immutable lineup — the very battle object the
    // Story built once — still on the route, not its loading screen.
    stepSelect(view); // the arm tick
    (view.stepSelect as (input: object) => void)({ kick: true });
    const second = scene.match;
    expect(second).not.toBe(first);
    expect(view.select).toBeNull();
    expect(second.battle).toBe(first.battle);
    expect(second.fighters).toHaveLength(51);
    expect(story.route).toBe('br-chaos');
    expect(second.fighters.map((f) => f.who)).toEqual(originalLineup);
    expect(second.palettes).toEqual(palettes);
    expect(second.fighters[1]!.hp).toBe(second.fighters[1]!.maxHp);
    expect(second.fighters[2]!.present).toBe(false);
    expect(second.enemiesRemaining).toBe(49);
    expect(second.fighters[0]!.hp).toBe(second.fighters[0]!.maxHp);
    expect(statuses.at(-1)?.enemiesRemaining).toBe(49);
  });

  it('a lost CHAOS battle’s Continue NO exits to the title with the count gone', async () => {
    const { scene, view, artIn, completes, finishLoad, statuses } = boot();
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = (key) => !key.startsWith('demo');
    const mode = openPick(view, 'ryuko');
    confirmRoute(mode, 'br-chaos');
    stepSelect(view);
    await passRouteDemo(view, completes, finishLoad, 23);
    const first = scene.match;
    expect(statuses.at(-1)?.enemiesRemaining).toBe(49);
    first.fighters[0]!.hp = 0;
    for (let i = 0; i < 4000 && !first.resultReady; i++) first.step();
    (view.matchOver as () => void)();
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    finishLoad();
    expect(view.select).toBeInstanceOf(Continue);
    // NO through the screen's own controls: a direction moves the cursor
    // to it, a button confirms, and the title takes over — the lost
    // match stays behind it, its count announced nowhere.
    stepSelect(view); // the arm tick
    (view.stepSelect as (input: object) => void)({ right: true });
    stepSelect(view); // released: the screen's latch clears for the press
    (view.stepSelect as (input: object) => void)({ kick: true });
    expect(view.select).toBeInstanceOf(Title);
    expect(scene.match).toBe(first);
    expect(statuses.at(-1)?.enemiesRemaining).toBeUndefined();
  });

  it('a fresh CHAOS selection builds a new Story with the route’s own seed', async () => {
    const { view, artIn } = boot();
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = () => true;
    const mode = openPick(view, 'ryuko');
    confirmRoute(mode, 'br-chaos');
    stepSelect(view);
    const first = view.story as Story;
    expect(first.route).toBe('br-chaos');
    // Picking the route again makes a new Story, its own seeded lineup —
    // not a shared global scenario.
    const second = openPick(view, 'ryuko');
    confirmRoute(second, 'br-chaos');
    stepSelect(view);
    const story = view.story as Story;
    expect(story).not.toBe(first);
    expect(story.route).toBe('br-chaos');
    expect(story.step).toBe(0);
  });

  it('draws one run seed for CHAOS and LONG picks', () => {
    const spy = vi.spyOn(Math, 'random');
    try {
      for (const [who, route, draws] of [
        // An ordinary LONG run draws one too, for its stage (HPA-1236).
        ['ryuko', 'br-long', 1],
        ['ryuko', 'br-chaos', 1],
        ['shinz', 'br-long', 1],
      ] as const) {
        const { view, artIn } = boot();
        artIn();
        const textures = view.textures as { exists: (key: string) => boolean };
        textures.exists = () => true;
        const mode = openPick(view, who);
        confirmRoute(mode, route);
        expect(mode.done).toBe(route);
        // The synchronous dispatch alone: the demo's own seed draws after
        // its load, outside this window.
        spy.mockClear();
        stepSelect(view);
        expect(spy, `${who} ${route}`).toHaveBeenCalledTimes(draws);
        spy.mockClear();
      }
    } finally {
      spy.mockRestore();
    }
  });

  it('seeds each fresh CHAOS pick from the draw at pick time', () => {
    const spy = vi.spyOn(Math, 'random');
    try {
      const { view, artIn } = boot();
      artIn();
      const textures = view.textures as { exists: (key: string) => boolean };
      textures.exists = () => true;
      // A constant draw pins the seed exactly: floor(c × 2³²) with c a
      // small dyadic is exact, so the pick's whole window seeds 7, then
      // the fresh pick's seeds 8.
      const lineups: number[][] = [];
      for (const seed of [7, 8]) {
        spy.mockImplementation(() => seed / 2 ** 32);
        const mode = openPick(view, 'ryuko');
        confirmRoute(mode, 'br-chaos');
        stepSelect(view);
        const story = view.story as Story;
        expect(story.route).toBe('br-chaos');
        // The demo step is consumed; the next read is the seeded battle.
        const next = story.next();
        if (next.kind !== 'battle') throw new Error('expected the battle');
        expect(next.battle, `seed ${seed}`).toEqual(
          brChaosBattle('ryuko', seed),
        );
        lineups.push(next.battle.slots.map((s) => s!.player));
      }
      // Own seed per pick: the two controlled lineups differ.
      expect(lineups[0]).not.toEqual(lineups[1]);
    } finally {
      spy.mockRestore();
    }
  });

  // HPA-1223: a supplied seed (zero included — nullish, never truthy)
  // replaces every scene draw; an omitted or invalid parse
  // (parseSeed undefined) keeps the one-draw-per-site fallback.
  it('uses seed 0 for the boot match and ordinary and team resets without drawing', () => {
    const spy = vi.spyOn(Math, 'random');
    try {
      const { scene, view, artIn } = boot(undefined, 0);
      expect(spy).not.toHaveBeenCalled();
      expect(scene.match.seed).toBe(0);
      artIn();
      scene.reset('practice');
      expect(spy).not.toHaveBeenCalled();
      expect(scene.match).toMatchObject({ mode: 'practice', seed: 0 });
      scene.reset('cpu');
      expect(spy).not.toHaveBeenCalled();
      expect(scene.match).toMatchObject({ mode: 'cpu', seed: 0 });
      (view as unknown as { teams: unknown }).teams = [
        [{ who: 'ryuko', palette: 0 }],
        [{ who: 'kiki', palette: 0 }],
      ];
      scene.reset('cpu');
      expect(spy).not.toHaveBeenCalled();
      expect(scene.match.seed).toBe(0);
      expect(scene.match.teams).not.toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  it('draws in order for omitted and invalid seeds at boot and reset', () => {
    const spy = vi.spyOn(Math, 'random');
    let draws = 0;
    spy.mockImplementation(() => ++draws / 2 ** 32);
    try {
      const omitted = boot();
      expect(omitted.scene.match.seed).toBe(1);
      const invalid = boot(undefined, parseSeed('?seed=-1'));
      expect(invalid.scene.match.seed).toBe(2);
      omitted.artIn();
      omitted.scene.reset('practice');
      expect(omitted.scene.match.seed).toBe(3);
      expect(draws).toBe(3);
      expect(spy).toHaveBeenCalledTimes(3);
    } finally {
      spy.mockRestore();
    }
  });

  it('seeds the CHAOS demo, battle and Continue retry with 7 and never draws', async () => {
    const { scene, view, artIn, completes, finishLoad } = boot(undefined, 7);
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = (key) => !key.startsWith('demo');
    const spy = vi.spyOn(Math, 'random');
    try {
      const mode = openPick(view, 'ryuko');
      confirmRoute(mode, 'br-chaos');
      spy.mockClear();
      stepSelect(view);
      expect(spy).not.toHaveBeenCalled();
      const story = view.story as Story;
      expect(story.route).toBe('br-chaos');
      await vi.waitFor(() => expect(completes).toHaveLength(1));
      spy.mockClear();
      finishLoad();
      const demo = view.select as StoryDemo;
      expect(demo).toBeInstanceOf(StoryDemo);
      expect((demo as unknown as { seed: number }).seed).toBe(7);
      expect(spy).not.toHaveBeenCalled();
      demo.done = true;
      stepSelect(view);
      expect(spy).not.toHaveBeenCalled();
      const first = scene.match;
      expect(first.battle).toEqual(brChaosBattle('ryuko', 7));
      expect(first.seed).toBe(7);
      // Continue replays the same Story steps: the same battle object
      // reseeded with the run seed, still without a draw.
      first.fighters[0]!.hp = 0;
      for (let i = 0; i < 4000 && !first.resultReady; i++) first.step();
      (view.matchOver as () => void)();
      await vi.waitFor(() => expect(completes).toHaveLength(1));
      finishLoad();
      expect(view.select).toBeInstanceOf(Continue);
      spy.mockClear();
      stepSelect(view); // the arm tick
      (view.stepSelect as (input: object) => void)({ kick: true });
      expect(spy).not.toHaveBeenCalled();
      const second = scene.match;
      expect(second).not.toBe(first);
      expect(second.battle).toBe(first.battle);
      expect(second.battle).toEqual(brChaosBattle('ryuko', 7));
      expect(second.seed).toBe(7);
      expect(story.route).toBe('br-chaos');
    } finally {
      spy.mockRestore();
    }
  });

  it('seeds the boss LONG demo and battle with 7 and never draws', async () => {
    const { scene, view, artIn, completes, finishLoad } = boot(undefined, 7);
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = (key) => !key.startsWith('demo');
    const spy = vi.spyOn(Math, 'random');
    try {
      const mode = openPick(view, 'shinz');
      confirmRoute(mode, 'br-long');
      expect(mode.done).toBe('br-long');
      spy.mockClear();
      stepSelect(view);
      expect(spy).not.toHaveBeenCalled();
      expect((view.story as Story).route).toBe('br-long');
      await vi.waitFor(() => expect(completes).toHaveLength(1));
      spy.mockClear();
      finishLoad();
      const demo = view.select as StoryDemo;
      expect(demo).toBeInstanceOf(StoryDemo);
      expect((demo as unknown as { seed: number }).seed).toBe(7);
      expect(spy).not.toHaveBeenCalled();
      demo.done = true;
      stepSelect(view);
      expect(spy).not.toHaveBeenCalled();
      expect(scene.match.battle).toEqual(brLongBattle('shinz', 7));
      expect(scene.match.seed).toBe(7);
      expect(scene.match.enemiesOfOne).toHaveLength(34);
    } finally {
      spy.mockRestore();
    }
  });

  it('seeds an ordinary route demo without a lineup draw', async () => {
    const { view, artIn, completes, finishLoad } = boot(undefined, 7);
    artIn();
    const textures = view.textures as { exists: (key: string) => boolean };
    textures.exists = (key) => !key.startsWith('demo');
    const spy = vi.spyOn(Math, 'random');
    try {
      const mode = openPick(view, 'ryuko');
      mode.stage = 1;
      mode.done = 'story-easy';
      spy.mockClear();
      stepSelect(view);
      expect(spy).not.toHaveBeenCalled();
      expect((view.story as Story).route).toBe('story-easy');
      await vi.waitFor(() => expect(completes).toHaveLength(1));
      spy.mockClear();
      finishLoad();
      const demo = view.select as StoryDemo;
      expect(demo).toBeInstanceOf(StoryDemo);
      expect((demo as unknown as { seed: number }).seed).toBe(7);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('seeds an ordinary story demo through the plain Story pick', async () => {
    const { view, artIn, completes, finishLoad } = boot(undefined, 7);
    artIn();
    const spy = vi.spyOn(Math, 'random');
    try {
      const select = new CharacterSelect(undefined, true);
      view.select = select;
      select.done = ['golf', 'golf'];
      spy.mockClear();
      stepSelect(view);
      expect(spy).not.toHaveBeenCalled();
      expect((view.story as Story).route).toBeNull();
      await vi.waitFor(() => expect(completes).toHaveLength(1));
      spy.mockClear();
      finishLoad();
      const demo = view.select as StoryDemo;
      expect(demo).toBeInstanceOf(StoryDemo);
      expect((demo as unknown as { seed: number }).seed).toBe(7);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});

describe('scene planted fighter (HPA-1267)', () => {
  const draw = (renderer = phaserStub.WEBGL) => {
    const { scene, view, artIn } = boot();
    artIn();
    scene.setModal(false);
    Object.assign(view, { game: { renderer: { type: renderer } } });
    const sprites = (
      scene as unknown as {
        sprites: {
          x: number;
          y: number;
          crop?: number[];
          flip?: boolean[];
          visible: boolean;
        }[];
      }
    ).sprites;
    const update = () => (view.update as (t: number, d: number) => void)(0, 10);
    return { scene, sprites, update };
  };

  it('draws a planted fighter sunk to half its height and cut off at the floor line', () => {
    const { scene, sprites, update } = draw();
    const [, victim] = scene.match.fighters;
    update();
    const standing = { y: sprites[1].y, crop: sprites[1].crop };
    expect(standing.crop).toBeUndefined();
    // Planted the way the match plants him: the drawing is half a body lower
    // and only what is above the floor is shown.
    (
      scene.match as unknown as {
        stun(f: Fighter, look: 'planted' | 'dazed', ticks: number): void;
      }
    ).stun(victim, 'planted', 0);
    expect(victim.action).toBe('planted');
    update();
    const pose = fighterPose(victim);
    const sink = Math.round(pose.height * 0.5);
    expect(sink).toBeGreaterThan(0);
    const drawn = placement(
      pose,
      pose.width,
      pose.height,
      victim.x / ART_SCALE,
      GROUND / ART_SCALE,
      victim.facing === -1,
    );
    expect(sprites[1].y).toBeCloseTo((drawn.top + sink) * ART_SCALE, 3);
    const [x, y, width, height] = sprites[1].crop!;
    expect([x, y, width]).toEqual([0, 0, pose.width]);
    // What is left is the part above the floor: the pose's height less the
    // sunk part, the drawing's bottom edge standing at the floor.
    expect(height).toBeCloseTo(GROUND / ART_SCALE - drawn.top - sink, 3);
    expect(height).toBeGreaterThan(0);
    expect(height).toBeLessThan(pose.height);
    // The other fighter is drawn whole as before.
    expect(sprites[0].crop).toBeUndefined();
    // Standing up again lifts the cut.
    for (let t = 0; t < 120 && victim.action === 'planted'; t++) update();
    expect(victim.action).not.toBe('planted');
    update();
    expect(sprites[1].crop).toBeUndefined();
    expect(sprites[1].y).toBeCloseTo(standing.y, 3);
  });

  // Phaser's Canvas renderer mirrors a cropped, flipped image twice, so the
  // drawing lands a pose width right of where it was placed (HPA-1269): one
  // frame off the hole the fighter is planted in. WebGL has no such offset,
  // and neither has a fighter facing right. The stub has no renderer: the
  // shift is what the scene places the sprite by, worked out from Phaser's
  // CanvasRenderer.batchSprite (see docs/evidence.md).
  const planted = (renderer: number, index: number) => {
    const { scene, sprites, update } = draw(renderer);
    const victim = scene.match.fighters[index];
    (
      scene.match as unknown as {
        stun(f: Fighter, look: 'planted' | 'dazed', ticks: number): void;
      }
    ).stun(victim, 'planted', 0);
    update();
    const pose = fighterPose(victim);
    const drawn = placement(
      pose,
      pose.width,
      pose.height,
      victim.x / ART_SCALE,
      GROUND / ART_SCALE,
      victim.facing === -1,
    );
    return { sprite: sprites[index], drawn, pose };
  };

  it('draws a sunk fighter facing left a pose width back on the Canvas renderer', () => {
    const { sprite, drawn, pose } = planted(phaserStub.CANVAS, 1);
    expect(drawn.flip_x).toBe(true);
    expect(sprite.flip).toEqual([true, false]);
    expect(sprite.crop).toBeDefined();
    expect(sprite.x).toBeCloseTo((drawn.left - pose.width) * ART_SCALE, 3);
  });

  it('draws a sunk fighter facing left in its place on WebGL', () => {
    const { sprite, drawn } = planted(phaserStub.WEBGL, 1);
    expect(sprite.flip).toEqual([true, false]);
    expect(sprite.x).toBeCloseTo(drawn.left * ART_SCALE, 3);
  });

  it('draws a sunk fighter facing right in its place on the Canvas renderer', () => {
    const { sprite, drawn } = planted(phaserStub.CANVAS, 0);
    expect(drawn.flip_x).toBe(false);
    expect(sprite.crop).toBeDefined();
    expect(sprite.x).toBeCloseTo(drawn.left * ART_SCALE, 3);
  });
});

describe('scene summon (HPA-972)', () => {
  const idleOf = (scene: TrainingScene, index: number) =>
    (scene as unknown as { idle: { frame: unknown; seed: number }[] }).idle[
      index
    ];
  const state = (scene: TrainingScene) =>
    scene as unknown as {
      idle: unknown[];
      idling: boolean[];
      palettes: number[];
      players: Set<Who>;
      sprites: { texture: string; visible: boolean }[];
      modal: boolean;
      summonRequest: unknown;
      pendingCheats: CheatOptions;
    };

  it('spawns a resident fighter at once, extending the scene arrays', async () => {
    const { scene, artIn } = boot();
    artIn();
    scene.setModal(true);
    await scene.summon('golf', 1);
    const view = state(scene);
    expect(scene.match.fighters).toHaveLength(3);
    expect(scene.match.fighters[2]!.who).toBe('golf');
    expect(view.idle).toHaveLength(3);
    expect(view.idling).toEqual([true, true, false]);
    // The new VM already ticked: it holds a frame for the draw loop.
    expect(idleOf(scene, 2).frame).toBeTruthy();
    // A non-story battle's summon draws with palette 0.
    expect(view.palettes).toHaveLength(3);
    expect(view.palettes[2]).toBe(0);
    expect(view.players.has('golf')).toBe(true);
    expect(view.sprites).toHaveLength(3);
    // The modal held for the summon stays held; the dialog close lifts it.
    expect(view.modal).toBe(true);
  });

  it('waits for the fighter pack, then registers the player and spawns', async () => {
    const { scene, view, files, finishLoad, packIn } = boot();
    const pending = scene.summon('golf', 1);
    // The pack queued and the fight held while it loads.
    expect(files.some((file) => file.key === 'fighter-golf')).toBe(true);
    expect(view.loading).toBe(false);
    expect(state(scene).players.has('golf')).toBe(false);
    expect(state(scene).idle).toHaveLength(2);
    let done = false;
    void pending.then(() => {
      done = true;
    });
    packIn();
    finishLoad();
    await pending;
    expect(done).toBe(true);
    const summoned = state(scene);
    expect(summoned.players.has('golf')).toBe(true);
    expect(scene.match.fighters).toHaveLength(3);
    expect(summoned.idle).toHaveLength(3);
    expect(summoned.idling).toEqual([true, true, false]);
    expect(summoned.palettes[2]).toBe(0);
    expect(summoned.sprites).toHaveLength(3);
  });

  it('renders the idle summon on the next unfrozen frame', async () => {
    const { scene, view, artIn } = boot();
    artIn();
    await scene.summon('golf', 1);
    scene.setModal(false);
    // A full unfrozen update: the draw loop reads every fighter's pose, so
    // a missing idle VM would crash here.
    (view.update as (t: number, d: number) => void)(0, 10);
    expect((scene as unknown as { error: string }).error).toBe('');
    const sprite = state(scene).sprites[2]!;
    expect(sprite.visible).toBe(true);
    expect(sprite.texture).toMatch(/^golf-/);
  });

  it('rejects without freezing when there is no live match to join', async () => {
    const { scene, view } = boot();
    view.ready = false;
    await expect(scene.summon('golf', 1)).rejects.toThrow('ready');
    expect(state(scene).modal).toBe(false);
    view.ready = true;
    view.select = new Title();
    await expect(scene.summon('golf', 1)).rejects.toThrow('match');
    view.select = null;
    view.loading = true;
    await expect(scene.summon('golf', 1)).rejects.toThrow('match');
    view.loading = false;
    // A full arena never opens the modal either.
    const filler = { who: 'golf' } as Fighter;
    for (let i = 0; i < 8; i++) scene.match.fighters.push(filler);
    await expect(scene.summon('golf', 1)).rejects.toThrow('full');
    expect(state(scene).modal).toBe(false);
    expect(scene.match.fighters).toHaveLength(10);
    // A finished match takes no summon either: its result transition has
    // run out (the fields the resultReady getter reads).
    while (scene.match.fighters.length > 2) scene.match.fighters.pop();
    const finished = scene.match as unknown as {
      calls: boolean;
      winner: string | null;
      wins: number[];
      endingTicks: number;
      roundEnd: number;
    };
    finished.calls = true;
    finished.winner = 'opponent';
    finished.wins = [3, 0];
    finished.endingTicks = finished.roundEnd + 999;
    expect(scene.match.resultReady).toBe(true);
    await expect(scene.summon('golf', 1)).rejects.toThrow('match');
  });

  it('fails the summon alone when its pack fails, match intact', async () => {
    const { scene, view, loadErrors, finishLoad, preload } = boot();
    preload();
    const pending = scene.summon('golf', 1);
    let failed: unknown = null;
    pending.catch((error: unknown) => {
      failed = error;
    });
    // The summon's own pack errors — every other load still poisons the
    // scene, so the handler keys on the pack's key.
    expect(loadErrors.length).toBeGreaterThan(0);
    loadErrors[0]!({ key: 'golf-419' });
    await Promise.resolve();
    expect(failed).toBeTruthy();
    const view_ = state(scene);
    expect(view_.summonRequest).toBeUndefined();
    // The scene is unharmed: no error, the match and its arrays untouched.
    expect((scene as unknown as { error: string }).error).toBe('');
    expect(scene.match.fighters).toHaveLength(2);
    expect(view_.idle).toHaveLength(2);
    expect((view as { error?: string }).error ?? '').toBe('');
    // A later COMPLETE (a match load) spawns nothing.
    finishLoad();
    expect(scene.match.fighters).toHaveLength(2);
  });

  it('fails the scene as before when an unrelated load errors', () => {
    const { scene, loadErrors, preload } = boot();
    preload();
    expect(loadErrors).toHaveLength(1);
    loadErrors[0]!({ key: 'court-3' });
    expect((scene as unknown as { error: string }).error).toContain('court-3');
  });

  it('cancels a summon when the dialog closes, restoring the pause', async () => {
    const { scene, finishLoad } = boot();
    scene.togglePause();
    scene.setModal(true);
    const pending = scene.summon('golf', 1);
    scene.setModal(false);
    // The pre-existing pause comes back with the modal; the request's
    // await still settles with its pack — the load's COMPLETE rejects it
    // 'moved on' and spawns nothing.
    expect(scene.paused).toBe(true);
    finishLoad();
    await expect(pending).rejects.toThrow('moved on');
    expect(scene.match.fighters).toHaveLength(2);
  });

  it('tracks a cancelled summon’s finished pack and frees it at the next match', async () => {
    const { scene, view, finishLoad, packIn } = boot();
    scene.setModal(true);
    const pending = scene.summon('golf', 1);
    scene.setModal(false);
    // The pack's late completion decoded its art: no spawn, the request
    // settles 'moved on', and the resident fighter joins the loaded
    // players so the caches stay accountable.
    packIn();
    finishLoad();
    await expect(pending).rejects.toThrow('moved on');
    const state_ = state(scene);
    expect(state_.players.has('golf')).toBe(true);
    expect(scene.match.fighters).toHaveLength(2);
    // A second summon of the same fighter finds it resident at once.
    scene.setModal(true);
    await scene.summon('golf', 1);
    expect(scene.match.fighters).toHaveLength(3);
    scene.setModal(false);
    // The next match that doesn't seat golf frees the adopted art: the
    // unload runs through the same cache cleanup a native player takes.
    const removed: string[] = [];
    (view.cache as { audio: { remove: (key: string) => void } }).audio.remove =
      (key: string) => void removed.push(key);
    scene.setFighter('zoma');
    finishLoad();
    expect(state(scene).players.has('golf')).toBe(false);
    expect(removed.some((key) => key.startsWith('golf-sound-'))).toBe(true);
    expect(scene.match.fighters).toHaveLength(2);
  });

  it('a cancelled summon failing later leaves the scene intact', async () => {
    const { scene, loadErrors, finishLoad, preload } = boot();
    preload();
    scene.togglePause();
    scene.setModal(true);
    const pending = scene.summon('golf', 1);
    scene.setModal(false);
    // The cancelled pack is still outstanding; its failure settles the
    // request with the load's own error and must not poison the
    // preserved match with the global scene error.
    loadErrors[0]!({ key: 'golf-419' });
    await expect(pending).rejects.toThrow('Could not load golf');
    await Promise.resolve();
    expect((scene as unknown as { error: string }).error).toBe('');
    expect(scene.match.fighters).toHaveLength(2);
    expect(scene.paused).toBe(true);
    // A later COMPLETE spawns nothing either.
    finishLoad();
    expect(scene.match.fighters).toHaveLength(2);
    // Tracking settles with the pack: a fresh summon still owns its own
    // failure alone, and an unrelated key still fails the scene.
    const second = scene.summon('golf', 1);
    loadErrors[0]!({ key: 'golf-401' });
    await expect(second).rejects.toThrow('Could not load golf');
    expect((scene as unknown as { error: string }).error).toBe('');
    loadErrors[0]!({ key: 'court-3' });
    expect((scene as unknown as { error: string }).error).toContain('court-3');
  });

  it('leaves a stale summon unmatched when the match was replaced', async () => {
    const { scene, view, finishLoad } = boot();
    const pending = scene.summon('golf', 1);
    // A reset inside the dialog (or any pick) swaps the match while the
    // pack loads.
    scene.match = new Match('cpu', true);
    finishLoad();
    await expect(pending).rejects.toThrow('moved on');
    expect(scene.match.fighters).toHaveLength(2);
    expect(state(scene).idle).toHaveLength(2);
    expect(view.loading).toBe(false);
  });

  it('rejects an in-flight summon when the scene shuts down', async () => {
    const { scene, shutdowns } = boot();
    const pending = scene.summon('golf', 1);
    for (const done of [...shutdowns]) done();
    await expect(pending).rejects.toThrow('shut down');
    expect(scene.match.fighters).toHaveLength(2);
  });

  it('settles a cancelled summon’s outstanding pack on shutdown', async () => {
    const { scene, shutdowns } = boot();
    scene.setModal(true);
    const pending = scene.summon('golf', 1);
    scene.setModal(false);
    // The cancel dropped the request's own hook and armed the scene's
    // sweep for the still-outstanding pack — its await's last settler
    // now that the loader's listeners die with the scene (HPA-972
    // review: the Menu's confirm otherwise waited on it forever).
    expect(shutdowns).toHaveLength(1);
    for (const done of [...shutdowns]) done();
    await expect(pending).rejects.toThrow('shut down');
    expect(scene.match.fighters).toHaveLength(2);
  });

  it('settles each summon’s shutdown hook, leaving none behind', async () => {
    const { scene, shutdowns, finishLoad } = boot();
    scene.setModal(true);
    const pending = scene.summon('golf', 1);
    expect(shutdowns).toHaveLength(1);
    // A cancel takes its hook off with it, arming the scene's sweep for
    // the outstanding pack; the await still settles when its pack's load
    // does — or when another summon supersedes it.
    scene.setModal(false);
    expect(shutdowns).toHaveLength(1);
    // The next summon adds its own hook beside the armed sweep; summoning
    // the same fighter supersedes the cancelled one's outstanding load
    // and settles its await there.
    scene.setModal(true);
    const second = scene.summon('golf', 1);
    expect(shutdowns).toHaveLength(2);
    await expect(pending).rejects.toThrow('took over the load');
    // A cancel while the pack is still loading drops that hook, leaving
    // the armed sweep, and the pack's late completion settles the second
    // request's own.
    scene.setModal(false);
    expect(shutdowns).toHaveLength(1);
    const settled = expect(second).rejects.toThrow('moved on');
    finishLoad();
    await settled;
    expect(shutdowns).toHaveLength(1);
    expect(scene.match.fighters).toHaveLength(2);
  });

  it('summons with the pending cheats after a mid-battle enable', async () => {
    const { scene, artIn } = boot();
    artIn();
    // The battle's snapshot stays native: setCheats only holds the next
    // battle's values — the explicit summon reads them now.
    scene.setCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      enemyHpMultiplier: 3,
    });
    await scene.summon('zoma', -1);
    expect(scene.match.cheats.enabled).toBe(false);
    expect(scene.match.fighters[2]!.maxHp).toBe(lifeOf('zoma') * 3);
    // With the snapshot already enabled, it — not the pending edit — wins.
    const { scene: second, artIn: artIn2 } = boot();
    artIn2();
    second.match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      enemyHpMultiplier: 2,
    });
    second.setCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      enemyHpMultiplier: 3,
    });
    await second.summon('zoma', -1);
    expect(second.match.fighters[2]!.maxHp).toBe(lifeOf('zoma') * 2);
    // A disabled pending set leaves the new fighter native.
    const { scene: third, artIn: artIn3 } = boot();
    artIn3();
    third.setCheats({ ...DEFAULT_CHEATS });
    await third.summon('zoma', -1);
    expect(third.match.fighters[2]!.maxHp).toBe(lifeOf('zoma'));
    expect(third.match.fighters[2]!.maxStock).toBe(
      third.match.fighters[1]!.maxStock,
    );
  });

  it('marks the run cheated and reports it the moment the summon lands', async () => {
    const { scene, artIn, statuses } = boot();
    artIn();
    await scene.summon('golf', 1);
    // The modal's opening report ran before the summon, the landing one
    // after: the run's cheated mark flips between them.
    expect(statuses[0]?.cheated).toBe(false);
    expect(statuses.at(-1)?.cheated).toBe(true);
    expect(scene.match.cheated).toBe(true);
  });

  it('gives a story summon the story palette', async () => {
    const { scene, artIn } = boot();
    artIn();
    const battle = scenarioOf('rario').find((step) => step.type === 1);
    expect(battle?.type).toBe(1);
    scene.match = Match.story('rario', battle as Battle);
    // begin() would have synced the seats' palettes; mirror it.
    (state(scene) as unknown as { palettes: number[] }).palettes = [
      ...scene.match.palettes,
    ];
    await scene.summon('shinz', 1);
    const view = state(scene);
    const index = scene.match.fighters.length - 1;
    expect(scene.match.fighters[index]!.who).toBe('shinz');
    expect(scene.match.battle).toBeTruthy();
    expect(view.palettes[index]).toBe(scene.match.palettes[index]);
    expect(view.palettes[index]).toBeGreaterThanOrEqual(0);
  });

  it('refuses a second summon while one loads', async () => {
    const { scene, finishLoad, packIn } = boot();
    const first = scene.summon('golf', 1);
    await expect(scene.summon('zoma', -1)).rejects.toThrow('already');
    packIn();
    finishLoad();
    await first;
    expect(scene.match.fighters.map((f) => f.who)).toContain('golf');
  });

  it('settles a failed summon’s shutdown hook with the request', async () => {
    const { scene, shutdowns, loadErrors, preload } = boot();
    preload();
    scene.setModal(true);
    const pending = scene.summon('golf', 1);
    expect(shutdowns).toHaveLength(1);
    loadErrors[0]!({ key: 'golf-419' });
    await expect(pending).rejects.toThrow('Could not load golf');
    // The rejection settles the request like a cancel does — without it
    // the dead hook would reject every later summon on shutdown.
    expect(shutdowns).toHaveLength(0);
  });

  it('fails the scene when a pack a cancelled summon shared errors', async () => {
    const { scene, loadErrors, finishLoad, preload } = boot();
    preload();
    state(scene).players.add('ryuko');
    scene.setModal(true);
    const pending = scene.summon('golf', 1);
    scene.setModal(false);
    // The pick's match load re-queues the same pack while the cancelled
    // summon's copy is still outstanding; the summon claims the error —
    // settling its own await with it — but nothing decoded, so the match
    // must not begin on the absent art.
    scene.setOpponent('golf');
    loadErrors[0]!({ key: 'golf-419' });
    await expect(pending).rejects.toThrow('Could not load golf');
    finishLoad();
    // The scene fails at the error itself — the incoming match needs the
    // pack — not only when the load completes without it.
    expect((scene as unknown as { error: string }).error).toContain('golf-419');
    expect(scene.match.fighters.map((f) => f.who)).not.toContain('golf');
  });

  it('adopts a pack that finished after the match left its summon', async () => {
    const { scene, packIn, finishLoad } = boot();
    const pending = scene.summon('golf', 1);
    scene.match = new Match('cpu', true);
    packIn();
    finishLoad();
    await expect(pending).rejects.toThrow('moved on');
    // The decode landed, so the fighter joins the loaded players — the
    // next match change's unload can account for its art.
    expect(state(scene).players.has('golf')).toBe(true);
    expect(scene.match.fighters).toHaveLength(2);
  });

  it('writes a summon’s palette at its index, past a stale tail', async () => {
    const { scene, artIn } = boot();
    artIn();
    const view = state(scene);
    // A story reset can leave the held array longer than the roster; a
    // push would append past the summon and leave the stale entry at its
    // slot.
    view.palettes.push(99);
    await scene.summon('golf', 1);
    expect(view.palettes).toHaveLength(3);
    expect(view.palettes[2]).toBe(0);
  });
});

// HPA-770 task 2: the loaderror ownership evaluation reads the incoming
// match while one loads — a superseded load's late fate never poisons it.
describe('superseded match loads (HPA-770)', () => {
  it('swallows a late error for a pack only the superseded match needed', () => {
    const { scene, view, loadErrors, preload } = boot();
    preload();
    // Golf's match load in flight when Zaku's supersedes it: the error the
    // first load still sends reads the incoming match, which never seats
    // golf.
    scene.setOpponent('golf');
    expect(view.loading).toBe(true);
    scene.setOpponent('zaku');
    loadErrors[0]!({ key: 'fighter-golf' });
    expect((view as { error?: string }).error ?? '').toBe('');
    // One the incoming match does seat still fails the scene at once.
    loadErrors[0]!({ key: 'fighter-zaku' });
    expect((scene as unknown as { error: string }).error).toContain(
      'fighter-zaku',
    );
  });

  it('a superseded load’s late completion neither begins nor blocks the incoming match', () => {
    const { scene, view, files, completes, preload } = boot();
    preload();
    scene.setOpponent('golf');
    const first = files.length;
    scene.setOpponent('zaku');
    // Both loads' completions fire in order — the stub wires no selective
    // batch — the stale one returns on the wanted check, the live one
    // begins the incoming match.
    expect(files.length).toBeGreaterThan(first);
    (view.players as Set<Who>).add('ryuko');
    (view.players as Set<Who>).add('zaku');
    for (const done of completes.splice(0)) done();
    expect(scene.match.fighters.map((f) => f.who)).toContain('zaku');
    expect(scene.match.fighters.map((f) => f.who)).not.toContain('golf');
    expect((view as { error?: string }).error ?? '').toBe('');
    expect(view.loading).toBe(false);
  });
});

describe('CHAOS pack loading', () => {
  const chaosBoot = () => {
    const b = boot();
    b.preload();
    const mine = new Set<string>();
    const restImageKeysOf = (who: Who) => {
      const { images } = CHARACTERS[who];
      const select = selectAssets[who];
      const signs = new Set(MODE_SELECT_SIGNS[who] ?? []);
      return images
        .filter(
          (image) => !select.images.has(image.index) && !signs.has(image.index),
        )
        .map((image) => `${who}-${image.index}`);
    };
    const residentKeyOf = (who: Who) => restImageKeysOf(who)[0]!;
    const textures = b.view.textures as {
      exists: (key: string) => boolean;
      get: (key: string) => unknown;
      getTextureKeys: () => string[];
      remove: (key: string) => void;
    };
    textures.exists = (key) => mine.has(key);
    // The sweep reads the live keys through getTextureKeys: the cache this
    // harness bounds is `mine`, so a swept pack's keys really leave it.
    textures.getTextureKeys = () => [...mine];
    textures.remove = (key) => void mine.delete(key);
    // Every texture body actually read and every voice actually added, so a
    // test can prove the not-resident waiting seat is never drawn nor
    // sounded — exists() probes are the gate's own residency checks, not
    // pack access, and stay untracked.
    const accessed: string[] = [];
    const get = textures.get;
    textures.get = (key: string) => {
      accessed.push(key);
      return get(key);
    };
    const sound = b.view.sound as { add: (key: string) => unknown };
    const add = sound.add;
    sound.add = (key: string) => {
      accessed.push(key);
      return add(key);
    };
    const players = b.view.players as Set<Who>;
    const admit = (who: Who) => {
      for (const key of restImageKeysOf(who)) mine.add(key);
      players.add(who);
    };
    // The pack decoded into the caches without the players-set adoption —
    // what the wire landing before the completion check runs leaves.
    const land = (who: Who) => {
      for (const key of restImageKeysOf(who)) mine.add(key);
    };
    const evict = (who: Who) => {
      for (const key of restImageKeysOf(who)) mine.delete(key);
      players.delete(who);
    };
    const begin = (
      who: Who = 'ryuko',
      seed = 7,
      battle = brChaosBattle(who, seed),
    ) => {
      const match = Match.story(who, battle, 0, undefined, undefined, true);
      for (const f of match.packFighters) admit(f.who);
      (b.view.begin as (m: Match, paused?: boolean) => void)(match, false);
      return match;
    };
    // The harness's window never really blurs, but paused state from any
    // edge interferes with fixed-step driving: pin it per update.
    const upd = (delta = 10) => {
      (b.view as unknown as { paused: boolean }).paused = false;
      b.scene.update(0, delta);
    };
    // A CHAOS opening driven the production way — whenReady loads the
    // seated packs, its completion begins the match, and begin's prefetch
    // puts the lane heads on the wire. The caller lands the seated packs
    // and finishes the load.
    const openWhenReady = (who: Who = 'ryuko', seed = 7) => {
      const match = Match.story(
        who,
        brChaosBattle(who, seed),
        0,
        undefined,
        undefined,
        true,
      );
      (b.view.whenReady as (m: Match, then: () => void) => void)(match, () =>
        (b.view.begin as (m: Match, paused?: boolean) => void)(match, false),
      );
      return match;
    };
    // A boss LONG opening driven the same production way, for the
    // single-lane streaming path.
    const openLongWhenReady = (who: Who = 'zenka', seed = 7) => {
      const match = Match.story(
        who,
        brLongBattle(who, seed),
        0,
        undefined,
        undefined,
        true,
      );
      (b.view.whenReady as (m: Match, then: () => void) => void)(match, () =>
        (b.view.begin as (m: Match, paused?: boolean) => void)(match, false),
      );
      return match;
    };
    // A versus match started through whenReady too — the superseding
    // load of the round-2 scenarios.
    const startVs = (whos: [Who, Who]) => {
      const match = new Match('cpu', true, 0, whos, 'court');
      (b.view.whenReady as (m: Match, then: () => void) => void)(match, () =>
        (b.view.begin as (m: Match, paused?: boolean) => void)(match, false),
      );
      return match;
    };
    return {
      ...b,
      mine,
      admit,
      land,
      evict,
      begin,
      upd,
      accessed,
      restImageKeysOf,
      keyOf: residentKeyOf,
      openWhenReady,
      openLongWhenReady,
      startVs,
    };
  };
  // A seed whose first opening pair is KIKI's (seat 2), which the two tests
  // below spawn the Black of; the pool's seeded order moves with its pairs.
  const kikiOpens = () => {
    let seed = 0;
    while (brChaosBattle('ryuko', seed).slots[0]!.player !== 2) seed++;
    return seed;
  };
  // Every non-training fighter now has a seat, but only those already
  // needed or next in line have a pack loaded.
  const unloaded = (match: Match, except: Who) => {
    const who = ROSTER.find(
      (candidate) =>
        candidate &&
        candidate !== except &&
        !match.lookahead.includes(candidate) &&
        !match.packFighters.some((f) => f.who === candidate),
    );
    if (!who) throw new Error('expected an unloaded fighter');
    return who;
  };
  const unrelated = (match: Match) => {
    const who = ROSTER.find(
      (candidate) =>
        candidate && !match.fighters.some((f) => f.who === candidate),
    );
    if (!who) throw new Error('expected an unrelated fighter');
    return who;
  };

  it('keeps retired audio for an in-flight summon and clears it on adoption', async () => {
    const b = chaosBoot();
    const match = b.begin();
    const who = unrelated(match);
    const key = `${who}-sound-4`;
    const retired = b.view.retiredSounds as Set<string>;
    retired.add(key);
    const cachedAudio = new Set([key]);
    const removedAudio: string[] = [];
    const audio = (
      b.view.cache as {
        audio: { exists(key: string): boolean; remove(key: string): void };
      }
    ).audio;
    audio.exists = (audioKey) => cachedAudio.has(audioKey);
    audio.remove = (audioKey) => {
      removedAudio.push(audioKey);
      cachedAudio.delete(audioKey);
    };
    const pending = b.scene.summon(who, 1);
    b.upd();
    expect(removedAudio).not.toContain(key);
    b.land(who);
    b.finishFile(`fighter-${who}`);
    await expect(pending).resolves.toBeUndefined();
    expect(retired.has(key)).toBe(false);
  });

  it('whenReady keeps retired audio for an in-flight summon load', async () => {
    const b = chaosBoot();
    const match = b.begin();
    const summoned = unrelated(match);
    const opponent = unloaded(match, summoned);
    const key = `${summoned}-sound-4`;
    (b.view.retiredSounds as Set<string>).add(key);
    const removedAudio: string[] = [];
    (b.view.cache as { audio: { remove(key: string): void } }).audio.remove = (
      audioKey,
    ) => removedAudio.push(audioKey);
    const pending = b.scene.summon(summoned, 1);
    b.mine.add(`court-${STAGES.court.images[0]!.index}`);
    const next = b.startVs(['ryuko', opponent]);
    b.land(opponent);
    b.finishFile(`fighter-${opponent}`);
    expect(b.scene.match).toBe(next);
    expect(removedAudio).not.toContain(key);
    b.land(summoned);
    b.finishFile(`fighter-${summoned}`);
    await expect(pending).rejects.toThrow('moved on');
  });

  it('seats a different uncached summon before an unrelated head finishes', async () => {
    const b = chaosBoot();
    const match = b.begin();
    const head = match.lookahead[0]!;
    const who = unrelated(match);
    const pending = b.scene.summon(who, 1);
    expect(b.files.map((file) => file.key)).toContain(`fighter-${who}`);
    let finished = false;
    void pending.then(() => {
      finished = true;
    });
    b.land(who);
    b.finishFile(`fighter-${who}`);
    await Promise.resolve();
    expect(finished).toBe(true);
    await expect(pending).resolves.toBeUndefined();
    expect(match.fighters.at(-1)?.who).toBe(who);
    expect(b.mine.has(b.keyOf(head))).toBe(false);
    expect(b.completes).toHaveLength(1);
  });

  it('opens Continue when its own demo finishes before an unrelated head', async () => {
    const b = chaosBoot();
    const match = b.begin();
    const head = match.lookahead[0]!;
    match.fighters[0]!.hp = 0;
    for (let i = 0; i < 4000 && !match.resultReady; i++) match.step();
    expect(match.resultReady).toBe(true);
    b.view.matchOver();
    await vi.waitFor(() =>
      expect(b.files.map((file) => file.key)).toContain('demo-9'),
    );
    b.finishFile('demo-9');
    expect(b.view.select).toBeInstanceOf(Continue);
    expect(b.view.loading).toBe(false);
    expect(b.mine.has(b.keyOf(head))).toBe(false);
  });

  it('uploads only drawn lookahead frames and releases unused sources with the fighter', () => {
    const b = chaosBoot();
    // Install the scene's real HUD callbacks, including the lazy portrait.
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('document', new EventTarget());
    Object.assign(b.scene.events, { on: vi.fn() });
    Object.assign(b.scene, {
      game: { canvas: { setAttribute: vi.fn() } },
      input: { on: vi.fn() },
    });
    b.scene.create();
    const match = b.begin();
    const [, first, next] = match.fighters;
    const { who } = next;
    const file = b.files.find((file) => file.key === `fighter-${who}`)!;
    const keys = b.restImageKeysOf(who);
    const added: string[] = [];
    Object.assign(b.scene.textures, {
      addImage(key: string) {
        added.push(key);
        b.mine.add(key);
      },
    });
    file.data = {
      images: new Map(keys.map((key) => [key, { key }])),
      sounds: new Map(),
    };
    file.addToCache();
    b.finishFile(file.key);
    expect(file.hasCacheConflict()).toBe(true);
    expect(b.view.players.has(who)).toBe(true);
    expect(added).toEqual([]);

    for (let i = 0; i <= match.fightTick; i++) b.upd();
    first.hp = 1;
    b.upd();
    expect(next.present).toBe(true);
    for (let i = 0; i < 100 && !added.length; i++) b.upd();
    expect(added.length).toBeGreaterThan(0);
    expect(added.length).toBeLessThan(keys.length);
    const portrait = `${who}-2001`;
    expect(added).not.toContain(portrait);
    match.enemy = 2;
    b.upd(0);
    expect(added).toContain(portrait);
    const uploads = added.length;
    b.upd(0);
    expect(added).toHaveLength(uploads);

    b.mine.add(`court-${STAGES.court.images[0]!.index}`);
    b.startVs(['ryuko', first.who]);
    expect(file.hasCacheConflict()).toBe(false);
    expect(added.some((key) => b.mine.has(key))).toBe(false);
  });

  it('clears streamed images on scene shutdown', () => {
    const b = chaosBoot();
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('document', new EventTarget());
    Object.assign(b.scene.events, { on: vi.fn() });
    Object.assign(b.scene, {
      game: { canvas: { setAttribute: vi.fn() } },
      input: { on: vi.fn() },
    });
    b.scene.create();
    const streamed = b.view.streamedImages as Map<unknown, unknown>;
    const view = b.view as unknown as { residentPack(who: Who): boolean };
    streamed.set('golf', new Map());
    expect(view.residentPack('golf')).toBe(true);

    for (const done of [...b.shutdowns]) done();
    expect(streamed.size).toBe(0);
    expect(view.residentPack('golf')).toBe(false);
  });

  it('pauses fixed steps while a due successor pack loads, then resumes', () => {
    const b = chaosBoot();
    const match = b.begin();
    const [one, first, waiting] = match.fighters;
    const [pairHead, bossHead] = match.lookahead;
    expect(
      b.files
        .filter((file) => file.key.startsWith('fighter-'))
        .map((file) => file.key),
    ).toEqual([`fighter-${pairHead}`, `fighter-${bossHead}`]);
    for (let i = 0; i <= match.fightTick; i++) b.upd();
    first!.hp = 0;
    first!.caught = one!;
    (
      match as unknown as { knockOut(f: Fighter, wasOut: boolean): void }
    ).knockOut(first!, false);

    const before = match.roundTicks;
    for (let i = 0; i < 160; i++) b.upd(20);
    expect(match.roundTicks).toBe(before);
    expect(waiting!.present).toBe(false);
    // The hold publishes as seatWait over the live roster: the downed
    // opener and its pending successor keep their seats.
    expect(b.statuses.at(-1)).toMatchObject({
      screen: 'battle',
      seatWait: true,
    });
    expect(b.statuses.at(-1)?.seats?.slice(0, 3)).toEqual([
      expect.objectContaining({ key: one!.who, state: 'present' }),
      expect.objectContaining({ key: first!.who, state: 'down' }),
      expect.objectContaining({ key: waiting!.who, state: 'pending' }),
    ]);
    expect(b.accessed.some((key) => key.startsWith(`${pairHead}-`))).toBe(
      false,
    );
    expect(
      b.files.filter((file) => file.key === `fighter-${pairHead}`),
    ).toHaveLength(1);
    expect(match.corpses).toHaveLength(0);

    b.land(waiting!.who);
    b.finishFile(`fighter-${waiting!.who}`);
    b.upd();
    expect(match.roundTicks).toBe(before + 1);
    expect(waiting!.present).toBe(true);
    expect(b.statuses.at(-1)?.seatWait).toBe(false);
    expect(b.statuses.at(-1)?.seats?.[2]).toMatchObject({
      key: waiting!.who,
      state: 'present',
    });
    for (let i = 0; i < 500 && !match.corpses.length; i++) b.upd();
    expect(match.enemiesRemaining).toBe(48);
    expect(match.corpses[0]?.fighter).toBe(first);
    expect(b.view.corpseTextures).toEqual([expect.stringMatching(/^corpse-/)]);
    expect(b.canvasCopies).toContainEqual({
      key: expect.stringMatching(/^corpse-/),
      sourceKey: expect.stringMatching(new RegExp(`^${first!.who}-`)),
    });
    // Black and OP super Charge loop for the whole battle. Their blank
    // displays can keep stepping without retaining the fallen fighter's art.
    expect(match.effects.some((effect) => effect.owner === 1)).toBe(true);
    expect(b.mine.has(b.keyOf(first!.who))).toBe(false);
    expect(match.fighters[1]).toBe(first);
    expect(match.fighters[2]).toBe(waiting);
    expect(b.mine.has(b.keyOf(bossHead!))).toBe(false);
  });

  it('streams boss LONG through one lane, holding and resuming for its next pack', () => {
    const b = chaosBoot();
    const match = b.openLongWhenReady('zenka', 7);
    const [one, first, waiting] = match.fighters;
    expect(match.packFighters).toEqual([one, first]);
    expect(match.lookahead).toEqual([waiting!.who]);
    expect(b.view.loading).toBe(true);
    const fighterFiles = () =>
      b.files
        .filter((file) => file.key.startsWith('fighter-'))
        .map((file) => file.key);
    expect(fighterFiles()).toEqual([
      `fighter-${one!.who}`,
      `fighter-${first!.who}`,
    ]);

    b.mine.add(`${match.stage}-${STAGES[match.stage].images[0]!.index}`);
    for (const f of match.packFighters) {
      b.land(f.who);
      b.finishFile(`fighter-${f.who}`);
    }
    b.finishFile(`stage-${match.stage}`);
    b.finishLoad();
    expect(b.scene.match).toBe(match);
    expect(b.view.loading).toBe(false);
    expect(fighterFiles()).toEqual([
      `fighter-${one!.who}`,
      `fighter-${first!.who}`,
      `fighter-${waiting!.who}`,
    ]);

    for (let i = 0; i <= match.fightTick; i++) b.upd();
    first!.hp = 0;
    first!.caught = one!;
    (
      match as unknown as { knockOut(f: Fighter, wasOut: boolean): void }
    ).knockOut(first!, false);
    const before = match.roundTicks;
    for (let i = 0; i < 160; i++) b.upd(20);
    expect(match.roundTicks).toBe(before);
    expect(waiting!.present).toBe(false);
    expect(b.accessed.some((key) => key.startsWith(`${waiting!.who}-`))).toBe(
      false,
    );

    b.land(waiting!.who);
    b.finishFile(`fighter-${waiting!.who}`);
    b.upd();
    expect(match.roundTicks).toBe(before + 1);
    expect(waiting!.present).toBe(true);
    for (let i = 0; i < 500 && !match.corpses.length; i++) b.upd();
    expect(match.corpses[0]?.fighter).toBe(first);
    expect(b.view.corpseTextures).toEqual([expect.stringMatching(/^corpse-/)]);
    expect(b.canvasCopies).toContainEqual({
      key: expect.stringMatching(/^corpse-/),
      sourceKey: expect.stringMatching(new RegExp(`^${first!.who}-`)),
    });
    match.effects = match.effects.filter((effect) => effect.owner !== 1);
    b.upd();
    expect(b.mine.has(b.keyOf(first!.who))).toBe(false);
    expect(b.mine.has(b.keyOf(waiting!.who))).toBe(true);
  });

  it('clears buffered fixed steps on the first held tick', () => {
    const b = chaosBoot();
    const match = b.begin();
    const [one, first] = match.fighters;
    for (let i = 0; i <= match.fightTick; i++) b.upd();
    first!.hp = 0;
    first!.caught = one!;
    (
      match as unknown as { knockOut(f: Fighter, wasOut: boolean): void }
    ).knockOut(first!, false);
    const holds = vi.spyOn(match, 'packHold');
    b.upd(25);
    expect(holds).toHaveBeenCalledTimes(1);
  });

  it('starts a different uncached match before an unrelated head finishes', () => {
    const b = chaosBoot();
    const old = b.begin();
    const head = old.lookahead[0]!;
    const who = unrelated(old);
    b.mine.add(`court-${STAGES.court.images[0]!.index}`);
    const next = b.startVs(['ryuko', who]);
    expect(b.view.loading).toBe(true);
    b.land(who);
    b.finishFile(`fighter-${who}`);
    expect(b.scene.match === next).toBe(true);
    expect(b.view.loading).toBe(false);
    expect(b.mine.has(b.keyOf(head))).toBe(false);
    b.loadErrors[0]!({ key: `fighter-${head}` });
    expect(b.view.error).toBeFalsy();
  });

  it('a stale match completion cannot release its successor or leak its pack', () => {
    const b = chaosBoot();
    const old = b.begin();
    const first = unrelated(old);
    const second = unloaded(old, first);
    b.mine.add(`court-${STAGES.court.images[0]!.index}`);
    b.startVs(['ryuko', first]);
    const next = b.startVs(['ryuko', second]);
    b.land(first);
    b.finishFile(`fighter-${first}`);
    expect(b.scene.match === old).toBe(true);
    expect(b.view.loading).toBe(true);
    b.land(second);
    b.finishFile(`fighter-${second}`);
    expect(b.scene.match === next).toBe(true);
    expect(b.view.loading).toBe(false);
    expect(b.mine.has(b.keyOf(first))).toBe(false);
    expect(b.mine.has(b.keyOf(old.lookahead[0]!))).toBe(false);
  });

  it('evicts a partially landed superseded pack while keeping the shared pack', () => {
    const b = chaosBoot();
    const old = b.begin();
    const first = unrelated(old);
    const shared = unloaded(old, first);
    b.mine.add(`court-${STAGES.court.images[0]!.index}`);
    b.startVs([first, shared]);
    b.land(first);
    b.finishFile(`fighter-${first}`);
    const next = b.startVs(['ryuko', shared]);
    expect(b.completes).toHaveLength(2);
    b.land(shared);
    b.finishFile(`fighter-${shared}`);
    expect(b.scene.match).toBe(next);
    expect(b.mine.has(b.keyOf(first))).toBe(false);
    expect(b.mine.has(b.keyOf(shared))).toBe(true);
    expect(b.completes).toHaveLength(1);
  });

  it('evicts a late superseded pack without evicting its shared successor', () => {
    const b = chaosBoot();
    const old = b.begin();
    const shared = unrelated(old);
    const held = unloaded(old, shared);
    b.mine.add(`court-${STAGES.court.images[0]!.index}`);
    b.startVs([shared, held]);
    b.land(shared);
    b.finishFile(`fighter-${shared}`);
    const next = b.startVs(['ryuko', shared]);
    expect(b.scene.match).toBe(next);
    expect(b.completes).toHaveLength(1);
    expect(b.mine.has(b.keyOf(shared))).toBe(true);
    b.land(held);
    b.finishFile(`fighter-${held}`);
    expect(b.scene.match).toBe(next);
    expect(b.mine.has(b.keyOf(held))).toBe(false);
    expect(b.mine.has(b.keyOf(shared))).toBe(true);
    expect(b.view.error).toBeFalsy();
  });

  it('adopts a landed lookahead before another held head and sweeps it on a new match', () => {
    const b = chaosBoot();
    const old = b.begin();
    const [landed, held] = old.lookahead;
    expect(landed).toBeDefined();
    expect(held).toBeDefined();
    b.land(landed!);
    b.finishFile(`fighter-${landed}`);
    expect((b.view.players as Set<Who>).has(landed!)).toBe(true);
    expect(b.mine.has(b.keyOf(held!))).toBe(false);
    const nextWho = unrelated(old);
    b.admit(nextWho);
    b.mine.add(`court-${STAGES.court.images[0]!.index}`);
    const next = b.startVs(['ryuko', nextWho]);
    expect(b.scene.match).toBe(next);
    expect(b.mine.has(b.keyOf(landed!))).toBe(false);
    b.land(held!);
    b.finishFile(`fighter-${held}`);
    expect(b.mine.has(b.keyOf(held!))).toBe(false);
    expect(b.scene.match).toBe(next);
  });

  it('keeps mode-select signs when a superseded fighter pack lands', () => {
    const b = chaosBoot();
    const battle = structuredClone(brChaosBattle('ryuko', 7));
    for (const slot of battle.slots)
      if (slot!.player === ROSTER.indexOf('zaku'))
        slot!.player = ROSTER.indexOf('training');
    const old = b.begin('ryuko', 7, battle);
    const who = 'zaku';
    b.mine.add(`court-${STAGES.court.images[0]!.index}`);
    b.startVs(['ryuko', who]);
    const next = b.startVs(['ryuko', old.fighters[1]!.who]);
    const sign = `${who}-8005`;
    b.mine.add(sign);
    b.land(who);
    b.finishFile(`fighter-${who}`);
    expect(b.scene.match).toBe(next);
    expect(b.mine.has(b.keyOf(who))).toBe(false);
    expect(b.mine.has(sign)).toBe(true);
  });

  it('waits for every required pack, not just the first foreground file', () => {
    const b = chaosBoot();
    const old = b.begin();
    const first = unrelated(old);
    const second = unloaded(old, first);
    b.mine.add(`court-${STAGES.court.images[0]!.index}`);
    const next = b.startVs([first, second]);
    b.land(first);
    b.finishFile(`fighter-${first}`);
    expect(b.view.loading).toBe(true);
    expect(b.scene.match === old).toBe(true);
    b.land(second);
    b.finishFile(`fighter-${second}`);
    expect(b.scene.match === next).toBe(true);
    expect(b.view.loading).toBe(false);
  });

  it('backs off a failed lookahead pack before retrying it', () => {
    const b = chaosBoot();
    const match = b.begin();
    const head = match.lookahead[0]!;
    const queued = () =>
      b.files.filter((file) => file.key === `fighter-${head}`).length;
    expect(queued()).toBe(1);
    b.failFile(`fighter-${head}`);
    b.finishLoad();
    expect(b.view.error).toBeFalsy();
    b.upd();
    expect(queued()).toBe(1);
    b.view.frame = 60;
    b.upd();
    expect(queued()).toBe(2);
  });

  it('stops retrying an exhausted lookahead and errors once it blocks the fight', () => {
    const b = chaosBoot();
    const match = b.begin();
    const [, first] = match.fighters;
    const head = match.lookahead[0]!;
    const queued = () =>
      b.files.filter((file) => file.key === `fighter-${head}`).length;
    for (let attempt = 1; attempt <= 3; attempt++) {
      b.failFile(`fighter-${head}`);
      b.finishLoad();
      expect(b.view.error).toBeFalsy();
      b.view.frame = attempt * 300;
      b.upd();
    }
    expect(queued()).toBe(3);
    b.view.frame = 1000;
    b.upd();
    expect(queued()).toBe(3);
    expect(b.view.error).toBeFalsy();

    first!.hp = 0;
    b.upd();
    expect(b.view.error).toBe(
      `Could not load fighter-${head}. Run bun run assets, then reload.`,
    );
  });

  it('does not blame a parked lookahead while another due pack blocks the fight', () => {
    const b = chaosBoot();
    const match = b.begin();
    const [, first] = match.fighters;
    const [pairHead, bossHead] = match.lookahead;
    b.finishLoad();
    (
      b.view.lookaheadFailures as Map<Who, { count: number; retryAt: number }>
    ).set(bossHead!, { count: 3, retryAt: 0 });
    first!.hp = 0;

    b.upd();
    expect(b.view.error).toBeFalsy();
    expect(b.files.map((file) => file.key)).toContain(`fighter-${pairHead}`);
  });

  it('clears lookahead failures when a match begins', () => {
    const b = chaosBoot();
    const match = b.begin();
    const head = match.lookahead[0]!;
    b.failFile(`fighter-${head}`);
    b.finishLoad();
    const failures = b.view.lookaheadFailures as Map<Who, unknown>;
    expect(failures.size).toBe(1);

    b.begin();
    expect(failures.size).toBe(0);
  });

  it('drops a one-shot key press across a held pack', () => {
    vi.stubGlobal('HTMLElement', class {});
    vi.stubGlobal('HTMLButtonElement', class {});
    const b = chaosBoot();
    const match = b.begin();
    const [, first] = match.fighters;
    for (let i = 0; i <= match.fightTick; i++) b.upd();
    first!.hp = 0;
    (b.view.keydown as (e: unknown) => void)({
      code: 'KeyG',
      repeat: false,
      target: {},
      preventDefault: () => {},
    });

    b.upd();
    expect(controls(b.view)).toEqual([]);
    b.upd();
    expect(controls(b.view)).toEqual([]);
  });

  it('rejects a failed foreground summon without waiting for the head', async () => {
    const b = chaosBoot();
    const match = b.begin();
    const who = unrelated(match);
    const pending = b.scene.summon(who, 1);
    b.failFile(`fighter-${who}`);
    await expect(pending).rejects.toThrow(`Could not load ${who}`);
    expect(match.fighters.some((f) => f.who === who)).toBe(false);
    expect(b.view.error).toBeFalsy();
    expect(b.completes).toHaveLength(1);
  });

  it('a superseded summon sharing a pack cannot remove its successor', async () => {
    const b = chaosBoot();
    const match = b.begin();
    const who = unrelated(match);
    const first = b.scene.summon(who, 1);
    b.scene.setModal(false);
    const second = b.scene.summon(who, -1);
    await expect(first).rejects.toThrow('took over');
    expect(b.completes).toHaveLength(2);
    b.land(who);
    b.finishFile(`fighter-${who}`);
    await expect(second).resolves.toBeUndefined();
    expect(match.fighters.filter((f) => f.who === who)).toHaveLength(1);
    expect(b.completes).toHaveLength(1);
  });

  it('adopts a cancelled summon landing for reuse after its dialog closed', async () => {
    const b = chaosBoot();
    const match = b.begin();
    const who = unrelated(match);
    const pending = b.scene.summon(who, 1);
    b.scene.setModal(false);
    b.land(who);
    b.finishFile(`fighter-${who}`);
    await expect(pending).rejects.toThrow('moved on');
    expect(b.mine.has(b.keyOf(who))).toBe(true);
    expect(match.fighters.some((f) => f.who === who)).toBe(false);
    const queued = b.files.length;
    await expect(b.scene.summon(who, 1)).resolves.toBeUndefined();
    expect(b.files).toHaveLength(queued);
    expect(match.fighters.some((f) => f.who === who)).toBe(true);
  });

  it('keeps a cancelled summon pack shared with an incoming match', async () => {
    const b = chaosBoot();
    const old = b.begin();
    const who = unrelated(old);
    const pending = b.scene.summon(who, 1);
    b.scene.setModal(false);
    b.mine.add(`court-${STAGES.court.images[0]!.index}`);
    const next = b.startVs(['ryuko', who]);
    b.land(who);
    b.finishFile(`fighter-${who}`);
    await expect(pending).rejects.toThrow('moved on');
    expect(b.scene.match).toBe(next);
    expect(b.mine.has(b.keyOf(who))).toBe(true);
    expect(b.view.error).toBeFalsy();
  });

  it('starts stage music as soon as its audio finishes, ahead of the head', () => {
    const b = chaosBoot();
    const match = b.begin();
    const cue = STAGES[match.stage].sounds[0];
    expect(cue).toBeDefined();
    const key = `${match.stage}-sound-${cue.index}`;
    let resident = false;
    let played = 0;
    b.audio.exists = () => resident;
    b.sound.get = () => ({
      play: () => played++,
      stop: () => {},
      pause: () => {},
      setVolume: () => {},
    });
    b.view.cue = cue;
    b.scene.setMusic(true);
    expect(played).toBe(0);
    resident = true;
    b.finishFile(key, 'audio');
    expect(played).toBe(1);
    expect(b.mine.has(b.keyOf(match.lookahead[0]!))).toBe(false);
  });

  it('detaches a superseded music waiter without waiting for the head', () => {
    const b = chaosBoot();
    const match = b.begin();
    const cue = STAGES[match.stage].sounds[0];
    expect(cue).toBeDefined();
    const key = `${match.stage}-sound-${cue.index}`;
    let resident = false;
    let played = 0;
    b.audio.exists = () => resident;
    b.sound.get = () => ({
      play: () => played++,
      stop: () => {},
      pause: () => {},
      setVolume: () => {},
    });
    b.view.cue = cue;
    b.scene.setMusic(true);
    expect(b.completes).toHaveLength(2);
    b.scene.setMusic(false);
    expect(b.completes).toHaveLength(1);
    resident = true;
    b.finishFile(key, 'audio');
    expect(played).toBe(0);
    b.scene.setMusic(true);
    expect(played).toBe(1);
    expect(b.mine.has(b.keyOf(match.lookahead[0]!))).toBe(false);
  });

  it('drops and blocks a pad attack made while a due pack holds the fight', () => {
    const b = chaosBoot();
    const match = b.begin();
    const [, first, waiting] = match.fighters;
    const who = waiting!.who;
    // The pad is already connected, so its later press is no reconnect seed.
    pads([pad([], 0), null]);
    b.upd();
    first!.hp = 0;
    const gatedAt = match.roundTicks;
    b.upd();
    expect(match.roundTicks).toBe(gatedAt);
    // Punch held while the pack is missing: no press may queue for the
    // first tick back.
    pads([pad([2], 0), null]);
    b.upd();
    expect(controls(b.view)).toEqual([]);
    b.upd();
    expect(controls(b.view)).toEqual([]);
    // The pack lands between frames: the resumed frame is a boundary too.
    // Spy the word the resumed tick actually steps.
    const words: string[][] = [];
    const control = b.view as unknown as { controls: () => Set<string> };
    const original = control.controls.bind(b.view);
    control.controls = () => {
      const word = original();
      words.push([...word]);
      return word;
    };
    b.admit(who);
    b.finishLoad();
    b.upd();
    expect(match.roundTicks).toBeGreaterThan(gatedAt);
    expect(words).toEqual([[]]);
    // Still held: neutral until released, then a fresh press attacks.
    pads([pad([], 0), null]);
    poll(b.view);
    pads([pad([2], 0), null]);
    poll(b.view);
    expect(controls(b.view)).toEqual(['punch']);
  });

  it('keeps the pack wait across a pause or Menu and drops its attack', () => {
    const b = chaosBoot();
    const match = b.begin();
    const [, first, waiting] = match.fighters;
    const who = waiting!.who;
    const scene = b.scene as unknown as {
      togglePause: () => void;
      setModal: (open: boolean) => void;
    };
    pads([pad([], 0), null]);
    b.upd();
    first!.hp = 0;
    const gatedAt = match.roundTicks;
    b.upd();
    expect(match.roundTicks).toBe(gatedAt);
    // Pause and the Menu clear gameplay input, but the pack is still
    // missing: both boundaries must leave the wait armed.
    scene.togglePause();
    scene.togglePause();
    scene.setModal(true);
    scene.setModal(false);
    expect(controls(b.view)).toEqual([]);
    // Press while the pack is still missing, then let it land before the
    // next update: neither the poll nor the resumed tick may accept it.
    pads([pad([2], 0), null]);
    const words: string[][] = [];
    const control = b.view as unknown as { controls: () => Set<string> };
    const original = control.controls.bind(b.view);
    control.controls = () => {
      const word = original();
      words.push([...word]);
      return word;
    };
    b.admit(who);
    b.finishLoad();
    b.upd();
    expect(match.roundTicks).toBeGreaterThan(gatedAt);
    expect(words).toEqual([[]]);
    // The wait is over; the held press stays neutral until released.
    pads([pad([], 0), null]);
    poll(b.view);
    pads([pad([2], 0), null]);
    poll(b.view);
    expect(controls(b.view)).toEqual(['punch']);
  });

  it('keeps a retired sound while its voice is paused', () => {
    const b = chaosBoot();
    const match = b.begin();
    const who = unrelated(match);
    const key = `${who}-sound-4`;
    (b.view.retiredSounds as Set<string>).add(key);
    const voice = { isPlaying: false, isPaused: true, stop: () => {} };
    (
      b.view.voices as Map<
        string,
        { isPlaying: boolean; isPaused: boolean; stop: () => void }
      >
    ).set(`1:${key}`, voice);
    const removedAudio: string[] = [];
    (b.view.cache as { audio: { remove(key: string): void } }).audio.remove = (
      audioKey,
    ) => removedAudio.push(audioKey);
    b.upd();
    expect(removedAudio).not.toContain(key);
    voice.isPaused = false;
    b.upd();
    expect(removedAudio).toContain(key);
  });

  it('force-cleans a busy retired sound on the shutdown sweep', () => {
    const b = chaosBoot();
    const match = b.begin();
    const who = unrelated(match);
    const key = `${who}-sound-4`;
    (b.view.retiredSounds as Set<string>).add(key);
    (
      b.view.voices as Map<
        string,
        { isPlaying: boolean; isPaused: boolean; stop: () => void }
      >
    ).set(`1:${key}`, { isPlaying: true, isPaused: false, stop: () => {} });
    const removedAudio: string[] = [];
    (b.view.cache as { audio: { remove(key: string): void } }).audio.remove = (
      audioKey,
    ) => removedAudio.push(audioKey);
    b.upd();
    expect(removedAudio).not.toContain(key);
    (
      b.view as unknown as {
        sweepRetiredSounds(keep: Set<Who>, force: boolean): void;
      }
    ).sweepRetiredSounds(new Set(), true);
    expect(removedAudio).toContain(key);
  });

  it('whenReady keeps needed retired sounds and sweeps unneeded ones', () => {
    const b = chaosBoot();
    const preview = Match.story(
      'ryuko',
      brChaosBattle('ryuko', 7),
      0,
      undefined,
      undefined,
      true,
    );
    const neededWho = preview.lookahead[0]!;
    b.admit(neededWho);
    const match = b.openWhenReady();
    expect(match.lookahead[0]).toBe(neededWho);
    const unneededWho = unrelated(match);
    const neededKey = `${neededWho}-sound-4`;
    const unneededKey = `${unneededWho}-sound-4`;
    const retired = b.view.retiredSounds as Set<string>;
    retired.add(neededKey);
    retired.add(unneededKey);
    const removedAudio: string[] = [];
    (b.view.cache as { audio: { remove(key: string): void } }).audio.remove = (
      audioKey,
    ) => removedAudio.push(audioKey);
    b.mine.add(`${match.stage}-${STAGES[match.stage].images[0]!.index}`);
    for (const who of new Set(match.fighters.map((f) => f.who))) {
      b.land(who);
      b.finishFile(`fighter-${who}`);
    }
    b.finishFile(`stage-${match.stage}`);
    expect(removedAudio).not.toContain(neededKey);
    expect(removedAudio).toContain(unneededKey);
  });

  const retire = (match: Match, fighter: (typeof match.fighters)[number]) => {
    fighter.present = false;
    match.corpses.push({
      fighter,
      palette: 0,
      order: match.fighters.indexOf(fighter) - 0.5,
      color: { ...fighter.color },
    });
  };

  it('releases a follower charge that stays in its blank family', () => {
    const b = chaosBoot();
    const match = b.begin();
    const owner = 1;
    const fighter = match.fighters[owner]!;
    const { charge } = CHARACTERS[fighter.who];
    match.effects = [];
    const sensor = spawn(match, owner, charge, {
      x: fighter.x,
      y: fighter.y,
    });
    sensor.follow = { parent: fighter, x: 0, y: 0 };
    retire(match, fighter);
    b.upd(0);
    expect(b.mine.has(b.keyOf(fighter.who))).toBe(false);
  });

  it.each([
    ['onHit', { onHit: 1 }],
    ['onGuard', { onGuard: 1 }],
    ['onClash', { onClash: 1 }],
    ['onLand', { onLand: 1 }],
    ['onSet', { onSet: 1 }],
    ['onClose', { onClose: 1 }],
    ['resume', { resume: { clip: 1, t: 0, skip: 0 } }],
    ['mark', { mark: { x: 0 } }],
  ] as const)(
    'keeps a follower charge pack while %s is armed',
    (_field, state) => {
      const b = chaosBoot();
      const match = b.begin();
      const owner = 1;
      const fighter = match.fighters[owner]!;
      const { charge } = CHARACTERS[fighter.who];
      match.effects = [];
      const sensor = spawn(match, owner, charge, {
        x: fighter.x,
        y: fighter.y,
      });
      sensor.follow = { parent: fighter, x: 0, y: 0 };
      Object.assign(sensor, state);
      retire(match, fighter);
      b.upd(0);
      expect(b.mine.has(b.keyOf(fighter.who))).toBe(true);
    },
  );

  it.each(['cue sound', 'jump away'] as const)(
    'keeps a charge pack while its blank script can still %s',
    (risk) => {
      const b = chaosBoot();
      const match = b.begin();
      const owner = 1;
      const fighter = match.fighters[owner]!;
      const { charge } = CHARACTERS[fighter.who];
      const key = `${charge}+99` as `${number}+${number}`;
      const scripts = scriptsOf(fighter.who);
      scripts[key] = structuredClone(scripts[String(charge)]);
      if (risk === 'cue sound')
        scripts[key].events.push({ t: 0, op: 'sound', index: 1 });
      else {
        scripts[key].end = 'jump';
        scripts[key].next = charge + 1000;
      }
      try {
        match.effects = [];
        const sensor = spawn(match, owner, charge, {
          x: fighter.x,
          y: fighter.y,
        });
        sensor.clip = key;
        sensor.follow = { parent: fighter, x: 0, y: 0 };
        retire(match, fighter);
        b.upd(0);
        expect(b.mine.has(b.keyOf(fighter.who))).toBe(true);
      } finally {
        delete scripts[key];
      }
    },
  );

  it('checks a test jump’s charge branch before releasing an opening loop', () => {
    const b = chaosBoot();
    const match = b.begin('ryuko', kikiOpens());
    const kiki = match.fighters.find((f) => f.who === 'kiki')!;
    const owner = match.fighters.indexOf(kiki);
    const { charge } = CHARACTERS.kiki;
    const clip = 42; // Kiki's opening-spawned Black.
    const key = `${charge}+99` as `${number}+${number}`;
    const scripts = scriptsOf('kiki');
    const opening = scripts[String(clip)];
    scripts[key] = structuredClone(scripts[String(charge)]);
    scripts[key].events.push({ t: 0, op: 'sound', index: 1 });
    scripts[String(clip)] = structuredClone(opening);
    scripts[String(clip)].events.push({
      t: 0,
      op: 'test',
      selector: 0x8f,
      compare: 2,
      value: 99,
      action: charge,
      offset: 99,
    });
    try {
      match.effects = [];
      const black = spawn(match, owner, clip, { x: kiki.x, y: kiki.y });
      black.age = 0;
      retire(match, kiki);
      b.upd(0);
      expect(b.mine.has(b.keyOf('kiki'))).toBe(true);
    } finally {
      scripts[String(clip)] = opening;
      delete scripts[key];
    }
  });

  it('keeps a blank opening object that can still switch to a visible display', () => {
    const b = chaosBoot();
    const match = b.begin();
    const owner = match.fighters.findIndex((f) => f.who === 'zaku');
    const fighter = match.fighters[owner];
    b.admit(match.fighters[owner + 1].who);
    for (let i = 0; i <= match.fightTick; i++) b.upd();
    const panel = match.effects.find(
      (effect) => effect.owner === owner && effect.clip === 55,
    )!;
    expect(panel).toBeDefined();
    Object.assign(fighter, {
      hp: 0,
      downed: true,
      action: 'koLand',
      branch: null,
      age: animationDuration('koLand', fighter.who),
      hitStop: 0,
    });
    b.upd();
    expect(match.corpses[0]?.fighter).toBe(fighter);
    // ZAKU's Black branches from its blank loop to image 1011 (PC 467)
    // when its variable 13 is set. The owner's retirement doesn't stop it.
    fighter.variables[13] = 100;
    b.upd();
    expect(panel.clip).toBe('55+4');
    expect(b.mine.has('zaku-1011')).toBe(true);
  });

  it('keeps art for a queued display change and for an object with no exported opening', () => {
    const b = chaosBoot();
    const match = b.begin('ryuko', kikiOpens());
    const kiki = match.fighters[1];
    const dora = match.fighters.find((f) => f.who === 'dora')!;
    b.admit(dora.who);
    for (const fighter of [kiki, dora]) {
      fighter.present = false;
      match.corpses.push({
        fighter,
        palette: 0,
        order: match.fighters.indexOf(fighter) - 0.5,
        color: { ...fighter.color },
      });
    }
    // Kiki's normally blank Black has a handler waiting for the next tick.
    const black = spawn(match, 1, 42, kiki);
    black.age = 0;
    black.pending = CHARACTERS.kiki.charge;
    spawn(match, match.fighters.indexOf(dora), CHARACTERS.dora.charge, dora);
    b.upd(0);
    expect(b.mine.has(b.keyOf(kiki.who))).toBe(true);
    expect(b.mine.has(b.keyOf(dora.who))).toBe(true);
    black.pending = undefined;
    b.upd(0);
    expect(b.mine.has(b.keyOf(kiki.who))).toBe(false);
    expect(b.mine.has(b.keyOf(dora.who))).toBe(true);
  });

  it('keeps a corpse pack while its object is in flight, then sweeps it when clear', () => {
    const b = chaosBoot();
    const match = b.begin();
    const [, first, waiting] = match.fighters;
    b.admit(waiting!.who);
    spawn(match, 1, CHARACTERS[first!.who].charge, {
      x: first!.x,
      y: first!.y,
    });
    Object.assign(first!, {
      hp: 0,
      downed: true,
      y: 0,
      vx: 0,
      vy: 0,
      ax: 0,
      gravity: 0,
      moving: 0,
      action: 'koLand',
      branch: null,
      age: animationDuration('koLand', first!.who),
      hitStop: 0,
    });
    b.upd();
    expect(match.corpses[0]?.fighter).toBe(first);
    expect(match.effects.some((effect) => effect.owner === 1)).toBe(true);
    expect(b.mine.has(b.keyOf(first!.who))).toBe(true);

    match.effects = match.effects.filter((effect) => effect.owner !== 1);
    b.upd();
    expect(b.mine.has(b.keyOf(first!.who))).toBe(false);
  });

  it('skips a corpse snapshot whose source pack is already gone', () => {
    const b = chaosBoot();
    const match = b.begin();
    const donor = match.fighters[1]!;
    Object.assign(donor, {
      hp: 0,
      y: 0,
      vy: 0,
      action: 'koLand',
      branch: null,
      age: animationDuration('koLand', donor.who),
    });
    match.corpses.push({
      fighter: donor,
      palette: 0,
      order: 0.5,
      color: { ...donor.color },
      poseDirty: true,
    });
    const textures = b.view.textures as {
      get: (key: string) => unknown;
    };
    const get = textures.get;
    textures.get = (key: string) => {
      if (!b.mine.has(key)) throw new Error(`missing ${key}`);
      return get(key);
    };
    b.mine.clear();
    expect(
      (b.view as unknown as { snapshotCorpses(): boolean }).snapshotCorpses(),
    ).toBe(true);
    expect(match.corpses[0]!.poseDirty).toBe(false);
    expect(
      (b.view.corpseTextures as (string | null | undefined)[])[0],
    ).toBeNull();
  });

  it('places a held corpse by its holder’s facing', () => {
    const b = chaosBoot();
    const match = b.begin();
    const donor = match.fighters[1]!;
    const holder = match.fighters[0]!;
    donor.held = { pose: 1, flags: 0, x: 0, y: 0, holder };
    donor.facing = 1;
    donor.y = -100;
    donor.vx = donor.vy = donor.ax = 0;
    donor.hitStop = -1;
    match.corpses.push({
      fighter: donor,
      palette: 0,
      order: 0.5,
      color: { ...donor.color },
    });
    const held = CHARACTERS[donor.who].held[1]!;
    b.mine.add(`${donor.who}-${held.image}`);
    holder.facing = 1;
    b.upd();
    const sprite = (
      b.view.corpseSprites as { x: number; flipX?: boolean; flip_x?: boolean }[]
    )[0]!;
    const right = { ...sprite };
    holder.facing = -1;
    b.upd();
    expect(sprite.x - right.x).toBeCloseTo(
      (-2 * held.dx - held.width) * 1.5,
      3,
    );
  });

  it('skips already destroyed corpse sprites when clearing snapshots at shutdown', () => {
    const b = chaosBoot();
    const match = b.begin();
    const donor = match.fighters[1]!;
    Object.assign(donor, {
      hp: 0,
      y: 0,
      vy: 0,
      action: 'koLand',
      branch: null,
      age: animationDuration('koLand', donor.who),
    });
    match.corpses.push({
      fighter: donor,
      palette: 0,
      order: 0.5,
      color: { ...donor.color },
    });
    b.upd();
    const sprite = (
      b.view.corpseSprites as {
        scene?: unknown;
        setTexture(key: string): unknown;
      }[]
    )[0]!;
    Object.defineProperty(sprite, 'scene', { value: undefined });
    sprite.setTexture = () => {
      throw new Error('destroyed');
    };
    expect(() =>
      (
        b.view as unknown as { clearCorpseTextures(): void }
      ).clearCorpseTextures(),
    ).not.toThrow();
    expect(b.view.corpseTextures).toEqual([]);
  });

  it('never snapshots a corpse whose frozen display is blank', () => {
    const b = chaosBoot();
    const match = b.begin();
    const donor = match.fighters[1]!;
    Object.assign(donor, {
      who: 'sean',
      action: 'draw',
      age: 1000,
      branch: 0,
    });
    match.corpses.push({
      fighter: donor,
      palette: 0,
      order: 0.5,
      color: { ...donor.color },
    });
    b.upd();
    const textures = b.view.corpseTextures as (string | undefined)[];
    const sprites = b.view.corpseSprites as { visible: boolean }[];
    const shadows = b.view.corpseShadows as { visible: boolean }[];
    expect(textures[0]).toBeNull();
    expect(sprites[0]!.visible).toBe(false);
    expect(shadows[0]!.visible).toBe(false);
  });

  it('a VS multi round change is not a refill: the reserve members’ packs stay resident', () => {
    const b = chaosBoot();
    // Player team ryuko/zoma, opponent zaku/golf — every member's pack
    // resident, as whenReady seats them. Round 1 opens ryuko against zaku.
    for (const who of ['ryuko', 'zoma', 'zaku', 'golf'] as Who[]) b.admit(who);
    const match = Match.team(
      [
        ['ryuko', 'zoma'],
        ['zaku', 'golf'],
      ],
      'court',
    );
    (b.view.begin as (m: Match, paused?: boolean) => void)(match, false);
    const players = b.view.players as Set<Who>;
    expect(players.has('zoma')).toBe(true);
    // The 1P takes round 1: round 2 seats ryuko against golf, zoma still
    // waiting in the reserve.
    match.fighters[1]!.hp = 0;
    const { round } = match;
    for (let n = 0; n < 2000 && match.round === round; n++) b.upd(50);
    expect(match.round).toBe(round + 1);
    expect(match.fighters[1]!.who).toBe('golf');
    // The reseat is the round's own — resetIdle's — never a refill sweep:
    // the reserve member whenReady preloaded keeps its pack.
    expect(players.has('zoma')).toBe(true);
    expect(players.has('ryuko')).toBe(true);
    expect(players.has('golf')).toBe(true);
  });

  // HPA-770 task 3: GameStatus.enemiesRemaining announces the same
  // derived count the canvas counter shows — only while its CHAOS battle
  // is the live one.
  it('reports enemiesRemaining while its CHAOS battle is live, falling on each KO', () => {
    const b = chaosBoot();
    const match = b.begin();
    expect(b.statuses.at(-1)?.enemiesRemaining).toBe(49);
    // A real KO drops the announced count.
    const one = match.fighters[0]!;
    const first = match.fighters[1]!;
    first.hp = 0;
    first.caught = one;
    (
      match as unknown as { knockOut(f: unknown, wasOut: boolean): void }
    ).knockOut(first, false);
    match.step({});
    (b.view.report as () => void)();
    expect(b.statuses.at(-1)?.enemiesRemaining).toBe(48);
  });

  it('reports zero, then hides the count over a screen or a newer load', () => {
    const b = chaosBoot();
    const match = b.begin();
    for (const f of match.enemiesOfOne) f.downed = true;
    (b.view.report as () => void)();
    expect(b.statuses.at(-1)?.enemiesRemaining).toBe(0);
    // Any screen over the old match — title, select, demo or continue —
    // hides the count with it.
    b.view.select = new Title();
    (b.view.report as () => void)();
    expect(b.statuses.at(-1)?.enemiesRemaining).toBeUndefined();
    // Live again but a newer match loading: the old battle's count is
    // not the requested one's to show.
    b.view.select = null;
    b.view.wanted = new Match('cpu', true);
    (b.view.report as () => void)();
    expect(b.statuses.at(-1)?.enemiesRemaining).toBeUndefined();
  });

  it('reports no enemiesRemaining off the CHAOS route', () => {
    const b = chaosBoot();
    (b.view.begin as (m: Match, paused?: boolean) => void)(
      new Match('cpu', true),
      false,
    );
    expect(b.statuses.at(-1)?.enemiesRemaining).toBeUndefined();
  });

  // HPA-770 task 3 review: the canvas ENEMIES LEFT tag and the status
  // announcement read the same gated count — a transition hides both at
  // once, not just the sr-only one. Installs a real createHud on the
  // stub scene and collects the texts it makes; the enemies tag is the
  // fourth, after CHEAT and the two Damage cut labels. `tinted` records
  // the texture passes a full redraw makes — a transition must stay
  // empty, since a stale frame's redraw can substitute missing textures.
  const withHud = (b: ReturnType<typeof chaosBoot>) => {
    const texts: { text: string; visible: boolean }[] = [];
    const tinted: string[] = [];
    const add = b.view.add as {
      text: () => { text: string; visible: boolean };
    };
    const makeText = add.text;
    add.text = () => {
      const o = makeText();
      texts.push(o);
      return o;
    };
    (b.view as { updateHud?: unknown }).updateHud = createHud(
      b.scene as unknown as Phaser.Scene,
      (key: string) => {
        tinted.push(key);
        return key;
      },
    );
    return { counter: () => texts[3]!, tinted };
  };

  it('hides the canvas counter with the status while the lost battle’s continue loads', async () => {
    const b = chaosBoot();
    const { counter, tinted } = withHud(b);
    const match = b.begin();
    b.upd();
    expect(counter().visible).toBe(true);
    expect(counter().text).toBe('ENEMIES LEFT: 49');
    expect(b.statuses.at(-1)?.enemiesRemaining).toBe(49);
    tinted.length = 0;
    // The 1P falls: matchOver's Continue load is itself the transition —
    // both outputs are gone before the screen even exists.
    match.fighters[0]!.hp = 0;
    for (let i = 0; i < 4000 && !match.resultReady; i++) match.step();
    // Completions the battle's own loads registered stay pending — the
    // screen's is the next one.
    const pending = b.completes.length;
    (b.view.matchOver as () => void)();
    expect(counter().visible).toBe(false);
    expect(b.statuses.at(-1)?.enemiesRemaining).toBeUndefined();
    // Only the counter updated: no native HUD redraw on the dead frame.
    expect(tinted).toEqual([]);
    await vi.waitFor(() => expect(b.completes.length).toBeGreaterThan(pending));
    b.finishLoad();
    expect(b.view.select).toBeInstanceOf(Continue);
    b.upd();
    expect(counter().visible).toBe(false);
    expect(b.statuses.at(-1)?.enemiesRemaining).toBeUndefined();
  });

  it('hides the canvas counter with the status when a screen opens over the battle', () => {
    const b = chaosBoot();
    const { counter, tinted } = withHud(b);
    b.begin();
    b.upd();
    expect(counter().visible).toBe(true);
    expect(counter().text).toBe('ENEMIES LEFT: 49');
    tinted.length = 0;
    (b.view.openTitle as () => void)();
    expect(counter().visible).toBe(false);
    expect(b.statuses.at(-1)?.enemiesRemaining).toBeUndefined();
    // Only the counter updated: the outgoing HUD keeps its drawn frame.
    expect(tinted).toEqual([]);
  });

  it('detaches pooled corpse sprites before clearing their snapshots on a restart', () => {
    const b = chaosBoot();
    const match = b.begin();
    const first = match.fighters[1]!;
    Object.assign(first, {
      hp: 0,
      downed: true,
      y: 0,
      vx: 0,
      vy: 0,
      ax: 0,
      gravity: 0,
      moving: 0,
      action: 'koLand',
      branch: null,
      age: animationDuration('koLand', first.who),
      hitStop: 0,
    });
    (
      match as unknown as { settleStreamedCorpses(): void }
    ).settleStreamedCorpses();
    expect(match.corpses[0]?.fighter).toBe(first);
    b.upd();
    const sprites = b.view.corpseSprites as {
      texture: string;
      visible: boolean;
    }[];
    expect(sprites[0]!.texture).toMatch(/^corpse-/);

    const restart = Match.story(
      'ryuko',
      brChaosBattle('ryuko', 7),
      0,
      undefined,
      undefined,
      true,
    );
    for (const f of restart.packFighters) b.admit(f.who);
    (b.view.begin as (m: Match, paused?: boolean) => void)(restart, false);
    expect(sprites[0]!.texture).toBe('__DEFAULT');
    expect(sprites[0]!.visible).toBe(false);
    expect(b.view.corpseTextures).toEqual([]);
  });

  it('fails the scene for a seated fighter’s pack error but never a stale prefetch', () => {
    const b = chaosBoot();
    const match = b.begin();
    const seated = match.fighters[1]!.who;
    const error = b.loadErrors[0]!;
    const [head] = match.lookahead;
    expect(head).toBeDefined();
    expect(b.files.map((file) => file.key)).toContain(`fighter-${head}`);
    expect(match.packFighters.some((f) => f.who === head)).toBe(false);
    error({ key: `fighter-${head}` });
    expect(b.view.error).toBeFalsy();
    error({ key: `fighter-${unrelated(match)}` });
    expect(b.view.error).toBeFalsy();
    error({ key: `fighter-${seated}` });
    expect(b.view.error).toBeTruthy();
  });

  it('ignores an outgoing seated fighter pack error after Character select opens', () => {
    const b = chaosBoot();
    const match = b.begin();
    const seated = match.fighters[1]!.who;
    const error = b.loadErrors[0]!;
    (b.view.open as (screen: unknown) => void)(new CharacterSelect());
    expect(b.view.select).toBeInstanceOf(CharacterSelect);
    error({ key: `fighter-${seated}` });
    expect((b.view as unknown as { error: string }).error).toBeFalsy();
    const select = b.view.select as unknown as { tick: number };
    const before = select.tick;
    b.upd(20);
    expect(select.tick).toBeGreaterThan(before);
  });

  it('fails the scene when a summon-owned pack the seated match needs fails', async () => {
    const b = chaosBoot();
    const match = b.begin();
    const who = match.fighters[1]!.who;
    b.evict(who);
    const pending = b.scene.summon(who, 1);
    let failed: unknown = null;
    void pending.catch((error: unknown) => {
      failed = error;
    });
    b.loadErrors[0]!({ key: `fighter-${who}` });
    await Promise.resolve();
    expect(failed).toBeTruthy();
    expect((b.view as unknown as { error: string }).error).toContain(
      'Run bun run assets',
    );
  });

  // A CHAOS opening through whenReady, then a synchronous supersession
  // while the lane heads are still on the wire.
  const supersedeInFlightHeads = (b: ReturnType<typeof chaosBoot>) => {
    const chaos = b.openWhenReady();
    expect(b.view.loading).toBe(true);
    for (const f of chaos.packFighters) b.land(f.who);
    b.finishLoad();
    expect(b.view.loading).toBeFalsy();
    expect(b.scene.match).toBe(chaos);
    const heads = [...chaos.lookahead];
    expect(heads).toHaveLength(2);
    for (const head of heads)
      expect(b.files.map((file) => file.key)).toContain(`fighter-${head}`);
    expect(b.completes).toHaveLength(1);
    b.admit('zaku');
    b.mine.add(`court-${STAGES.court.images[0]!.index}`);
    const vs = b.startVs(['ryuko', 'zaku']);
    expect(b.scene.match).toBe(vs);
    expect(b.view.loading).toBeFalsy();
    expect((b.view as unknown as { error: string }).error).toBeFalsy();
    return { chaos, heads, vs };
  };

  it('adopts a superseded head that lands late, so the next sweep bounds cache residency', () => {
    const b = chaosBoot();
    const { heads } = supersedeInFlightHeads(b);
    const players = b.view.players as Set<Who>;
    for (const head of heads) b.land(head);
    b.finishLoad();
    for (const head of heads) expect(players.has(head)).toBe(true);
    expect(b.scene.match.fighters.map((f) => f.who)).toEqual(['ryuko', 'zaku']);
    expect(b.view.loading).toBeFalsy();
    expect((b.view as unknown as { error: string }).error).toBeFalsy();
    b.admit('golf');
    b.startVs(['ryuko', 'golf']);
    for (const head of heads) {
      expect(players.has(head)).toBe(false);
      expect(b.mine.has(b.keyOf(head))).toBe(false);
    }
  });

  it('a superseded head’s late error leaves the new match and loading state intact', () => {
    const b = chaosBoot();
    const { heads, vs } = supersedeInFlightHeads(b);
    b.loadErrors[0]!({ key: `fighter-${heads[0]}` });
    expect((b.view as unknown as { error: string }).error).toBeFalsy();
    expect(b.scene.match).toBe(vs);
    expect(b.view.loading).toBeFalsy();
    b.finishLoad();
    expect((b.view.players as Set<Who>).has(heads[0]!)).toBe(false);
    expect((b.view as unknown as { error: string }).error).toBeFalsy();
  });

  it('hides the canvas counter with the status while a newer match loads', () => {
    const b = chaosBoot();
    const { counter, tinted } = withHud(b);
    b.begin();
    b.upd();
    expect(counter().visible).toBe(true);
    tinted.length = 0;
    // The request alone ends the old match's count — its frozen frame may
    // stay through the load, but neither output does.
    b.startVs(['ryuko', 'zaku']);
    expect(counter().visible).toBe(false);
    expect(b.statuses.at(-1)?.enemiesRemaining).toBeUndefined();
    // Only the counter updated: no native HUD redraw on the dead frame.
    expect(tinted).toEqual([]);
    b.upd();
    expect(counter().visible).toBe(false);
  });
});

// HPA-771: the scene drains each step's facts inside the fixed-step callback
// and gates them once at the boundary. These drive the real update loop and
// the real onStatus callback; no matchOver stub stands in for a battle.
describe('achievement fact delivery (HPA-771)', () => {
  type View = {
    update(t: number, d: number): void;
    begin(match: Match, paused?: boolean): void;
    report(events?: unknown[]): void;
    matchOver(): void;
    openTitle(): void;
    [key: string]: unknown;
  };
  const frame = (view: View, delta = 250) => view.update(0, delta);
  const events = (statuses: GameStatus[]) =>
    statuses.flatMap((status) => status.achievementEvents ?? []);
  // Drives frames until `done`, or gives up after enough 250 ms frames
  // (25 fixed ticks apiece) for a story intro and result.
  const run = (view: View, done: () => boolean, frames = 240) => {
    for (let i = 0; i < frames && !done(); i++) frame(view);
  };
  // Wraps onStatus to record each batch's tick, the match that delivered it
  // and its round tick, so a test can prove when it landed. `tickOf`
  // defaults to the match's own counter; a test that needs the exact fixed
  // step passes countSteps' counter.
  const record = (
    scene: { match: Match },
    view: View,
    tickOf: () => number = () => scene.match.ticks,
  ) => {
    const deliveries: {
      type: string;
      tick: number;
      roundTicks: number;
      match: Match;
    }[] = [];
    const onStatus = (view as unknown as { onStatus: (s: GameStatus) => void })
      .onStatus;
    (view as unknown as { onStatus: (s: GameStatus) => void }).onStatus = (
      status,
    ) => {
      for (const e of status.achievementEvents ?? [])
        deliveries.push({
          type: e.type,
          tick: tickOf(),
          roundTicks: scene.match.roundTicks,
          match: scene.match,
        });
      onStatus(status);
    };
    return deliveries;
  };
  // Wraps the real Match.step to count fixed steps and record the step that
  // committed the round-won fact, so a delivery can be checked against the
  // exact tick that produced it — not merely its frame.
  const countSteps = (match: Match) => {
    const steps = { count: 0, roundAt: -1 };
    const step = match.step.bind(match);
    match.step = (...args: Parameters<Match['step']>) => {
      steps.count++;
      step(...args);
      if (
        (match as unknown as { facts: AchievementFact[] }).facts.some(
          (f) => f.type === 'round-won',
        )
      )
        steps.roundAt = steps.count;
    };
    return steps;
  };
  // 250 ms frames until `done`, recording each frame's round-tick span.
  const drive = (scene: { match: Match }, view: View, done: () => boolean) => {
    const spans: { start: number; end: number }[] = [];
    for (let i = 0; i < 240 && !done(); i++) {
      const start = scene.match.roundTicks;
      frame(view);
      spans.push({ start, end: scene.match.roundTicks });
    }
    return spans;
  };
  // A battle won by leaving the CPU's side downed, which the round
  // controller reads at its result; a story's hostile seats exclude its 1P
  // and allies, a Vs. match's fighters[1] is its only opponent.
  const downEnemies = (match: Match) => {
    const foes = match.battle ? match.enemiesOfOne : match.fighters.slice(1);
    for (const f of foes) Object.assign(f, { hp: 0, downed: true });
  };
  // The story's battle steps in order, and the index of its last one.
  const lastBattle = (story: Story) => {
    const steps: number[] = [];
    let next = story.next();
    while (next.kind !== 'title') {
      if (next.kind === 'battle') steps.push(story.step);
      next = story.next();
    }
    story.step = steps.at(-1)!;
    return steps.at(-1)!;
  };
  const battleAt = (story: Story, step: number) => {
    story.step = step - 1;
    const next = story.next();
    if (next.kind !== 'battle') throw new Error('expected a battle');
    return next.battle;
  };

  it('reports a batch once, unchanged snapshot or not, and never replays it', () => {
    const { view, statuses } = boot();
    const v = view as unknown as View;
    const fact = { type: 'round-won', perfect: true };
    v.report([fact]);
    expect(statuses.at(-1)?.achievementEvents).toEqual([fact]);
    const delivered = statuses.length;
    // The ordinary snapshot is unchanged; no report follows it.
    v.report();
    expect(statuses).toHaveLength(delivered);
    // A new batch still reaches App with nothing else changed.
    v.report([fact]);
    expect(statuses).toHaveLength(delivered + 1);
    expect(statuses.at(-1)?.achievementEvents).toEqual([fact]);
    // And it is not cached for the next ordinary report.
    v.report();
    expect(statuses).toHaveLength(delivered + 1);
  });

  it('drains each tick in the fixed step and drops a practice round', () => {
    const { scene, view, statuses, artIn } = boot();
    artIn();
    scene.setMusic(false);
    const v = view as unknown as View;
    // Free practice's round win is a fact at the match, no fact at the gate.
    downEnemies(scene.match);
    run(v, () => !!view.select || scene.match.resultReady);
    expect(scene.match.winner).toBe('player');
    expect(events(statuses)).toEqual([]);
  });

  it('delivers a story win’s round and battle facts from real ticks', async () => {
    const { scene, view, statuses, artIn, completes, finishLoad } = boot();
    artIn();
    scene.setMusic(false);
    const v = view as unknown as View;
    const story = new Story('ryuko');
    const first = story.next();
    if (first.kind !== 'battle') throw new Error('expected a battle');
    view.story = story;
    const match = Match.story('ryuko', first.battle, 0);
    v.begin(match);
    const steps = countSteps(match);
    const deliveries = record(scene, v, () => steps.count);
    downEnemies(match);
    const spans = drive(scene, v, () => !!view.demoRequest || !!view.select);
    const round = deliveries.find((d) => d.type === 'round-won')!;
    const battle = deliveries.find((d) => d.type === 'battle-won')!;
    // The round fact reached onStatus on the very fixed step that committed
    // it — not at end of frame or the next tick — inside a frame that ran
    // several fixed ticks, before the battle's own batch.
    expect(round.tick).toBe(steps.roundAt);
    expect(steps.roundAt).toBeGreaterThan(0);
    expect(round.match).toBe(match);
    expect(round.roundTicks).toBeLessThan(battle.roundTicks);
    const span = spans.find(
      (s) => round.roundTicks >= s.start && round.roundTicks <= s.end,
    )!;
    expect(span.end - span.start).toBeGreaterThan(1);
    expect(events(statuses)).toEqual([
      { type: 'round-won', perfect: true },
      { type: 'battle-won' },
    ]);
    // The story runs on to its ending demo; let its pack land.
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    finishLoad();
    expect(view.select).toBeInstanceOf(StoryDemo);
  });

  it('emits the br-another enemy fact from the last stage’s downed Dora', async () => {
    const { scene, view, statuses, artIn, completes, finishLoad } = boot();
    artIn();
    scene.setMusic(false);
    const v = view as unknown as View;
    const story = new Story('ryuko', 'br-another');
    const step = lastBattle(story);
    const battle = battleAt(story, step);
    expect(
      battle.slots.some((slot) => slot?.player === ROSTER.indexOf('dora')),
    ).toBe(true);
    view.story = story;
    const match = Match.story('ryuko', battle, 0, undefined, undefined, true);
    v.begin(match);
    downEnemies(match);
    expect(match.enemiesOfOne.some((f) => f.who === 'dora' && f.downed)).toBe(
      true,
    );
    run(v, () => !!view.demoRequest || !!view.select);
    expect(events(statuses)).toEqual([
      { type: 'round-won', perfect: true },
      { type: 'battle-won' },
      { type: 'enemy-defeated', who: 'dora', route: 'br-another' },
    ]);
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    finishLoad();
    // The ending demo plays before the type-4 end, so no route fact yet.
    expect(events(statuses).some((e) => e.type === 'route-finished')).toBe(
      false,
    );
  });

  it('emits and ends a boss’s br-another route at its stage-3 win', () => {
    for (const boss of BOSSES) {
      const { scene, view, statuses, artIn } = boot();
      artIn();
      scene.setMusic(false);
      const v = view as unknown as View;
      const story = new Story(boss, 'boss-br');
      const step = lastBattle(story);
      const battle = battleAt(story, step);
      view.story = story;
      const match = Match.story(boss, battle, 0, undefined, undefined, true);
      v.begin(match);
      downEnemies(match);
      // Every boss's stage 3 seats Dora, and DoraEmon's own route seats his
      // hostile mirror.
      expect(match.enemiesOfOne.some((f) => f.who === 'dora')).toBe(true);
      run(v, () => !!view.select);
      expect(view.select, boss).toBeInstanceOf(Title);
      expect(events(statuses), boss).toEqual([
        { type: 'round-won', perfect: true },
        { type: 'battle-won' },
        { type: 'enemy-defeated', who: 'dora', route: 'br-another' },
        { type: 'route-finished', who: boss, route: 'boss-br' },
      ]);
    }
  });

  it('counts a revived Dora and a time-up win, but not a standing Dora', () => {
    // A downed Dora whose KO restored life is still downed.
    const revived = boot();
    revived.artIn();
    const rv = revived.view as unknown as View;
    const rStory = new Story('zenka', 'boss-br');
    const rStep = lastBattle(rStory);
    const rBattle = battleAt(rStory, rStep);
    revived.view.story = rStory;
    const rMatch = Match.story('zenka', rBattle, 0, undefined, undefined, true);
    rv.begin(rMatch);
    downEnemies(rMatch);
    const dora = rMatch.enemiesOfOne.find((f) => f.who === 'dora')!;
    dora.hp = 1;
    expect(dora.downed).toBe(true);
    run(rv, () => !!revived.view.select);
    expect(
      events(revived.statuses).some((e) => e.type === 'enemy-defeated'),
    ).toBe(true);

    // A time-up win on points: a standing Dora earns nothing, a downed one
    // still does.
    for (const standing of [true, false]) {
      const { scene, view, statuses, artIn } = boot();
      artIn();
      scene.setMusic(false);
      const v = view as unknown as View;
      const story = new Story('zenka', 'boss-br');
      const step = lastBattle(story);
      const battle = battleAt(story, step);
      view.story = story;
      const match = Match.story(
        'zenka',
        { ...battle, time: 1 },
        0,
        undefined,
        undefined,
        true,
      );
      v.begin(match);
      match.ticks = 100;
      match.fighters[0].points = 100;
      const dora = match.enemiesOfOne.find((f) => f.who === 'dora')!;
      if (!standing) Object.assign(dora, { hp: 0, downed: true });
      run(v, () => !!view.select);
      expect(match.matchWinner, String(standing)).toBe('player');
      const enemy = events(statuses).filter((e) => e.type === 'enemy-defeated');
      expect(enemy, String(standing)).toEqual(
        standing
          ? []
          : [{ type: 'enemy-defeated', who: 'dora', route: 'br-another' }],
      );
    }
  });

  it('keeps a lost br-another battle factless and never finishes its route', async () => {
    const { scene, view, statuses, artIn, completes, finishLoad } = boot();
    artIn();
    scene.setMusic(false);
    const v = view as unknown as View;
    const story = new Story('ryuko', 'br-another');
    const step = lastBattle(story);
    const battle = battleAt(story, step);
    view.story = story;
    // No Continue screen: the runner moves on to its ending demo.
    const match = Match.story(
      'ryuko',
      { ...battle, flags: 0 },
      0,
      undefined,
      undefined,
      true,
    );
    v.begin(match);
    Object.assign(match.fighters[0], { hp: 0, downed: true });
    run(v, () => !!view.demoRequest || !!view.select);
    expect(match.matchWinner).toBe('opponent');
    expect(events(statuses)).toEqual([]);
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    finishLoad();
    const demo = view.select as StoryDemo;
    demo.done = true;
    stepSelect(view);
    expect(view.select).toBeInstanceOf(Title);
    expect(events(statuses)).toEqual([]);
  });

  it('emits route-finished once at the normal end, after the final demo', async () => {
    const { scene, view, statuses, artIn, completes, finishLoad } = boot();
    artIn();
    scene.setMusic(false);
    const v = view as unknown as View;
    const story = new Story('ryuko', 'br-another');
    const step = lastBattle(story);
    const battle = battleAt(story, step);
    view.story = story;
    const match = Match.story('ryuko', battle, 0, undefined, undefined, true);
    v.begin(match);
    downEnemies(match);
    run(v, () => !!view.demoRequest || !!view.select);
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    finishLoad();
    const demo = view.select as StoryDemo;
    expect(demo.index).toBe(25);
    demo.done = true;
    stepSelect(view);
    expect(view.select).toBeInstanceOf(Title);
    expect(events(statuses)).toEqual([
      { type: 'round-won', perfect: true },
      { type: 'battle-won' },
      { type: 'enemy-defeated', who: 'dora', route: 'br-another' },
      { type: 'route-finished', who: 'ryuko', route: 'br-another' },
    ]);
    // No later report replays it.
    const delivered = statuses.length;
    v.report();
    expect(statuses).toHaveLength(delivered);
  });

  it('finishes the CHAOS route at its own type-4 end', () => {
    const { scene, view, statuses, artIn } = boot();
    artIn();
    scene.setMusic(false);
    const v = view as unknown as View;
    const story = new Story('ryuko', 'br-chaos', 7);
    expect(story.next()).toEqual({ kind: 'demo', demo: 23 });
    const next = story.next();
    if (next.kind !== 'battle') throw new Error('expected a battle');
    view.story = story;
    const match = Match.story(
      'ryuko',
      next.battle,
      0,
      undefined,
      undefined,
      true,
    );
    v.begin(match);
    downEnemies(match);
    run(v, () => !!view.select);
    expect(view.select).toBeInstanceOf(Title);
    expect(events(statuses)).toEqual([
      { type: 'round-won', perfect: true },
      { type: 'battle-won' },
      { type: 'route-finished', who: 'ryuko', route: 'br-chaos' },
    ]);
  });

  it('never finishes an abandoned route or an invalid end', async () => {
    // A won last battle, then the title opened over its ending demo: the
    // route is abandoned before its type-4 end.
    const abandoned = boot();
    abandoned.artIn();
    abandoned.scene.setMusic(false);
    const av = abandoned.view as unknown as View;
    const aStory = new Story('ryuko', 'br-another');
    const aStep = lastBattle(aStory);
    const aBattle = battleAt(aStory, aStep);
    abandoned.view.story = aStory;
    const aMatch = Match.story('ryuko', aBattle, 0, undefined, undefined, true);
    av.begin(aMatch);
    downEnemies(aMatch);
    run(av, () => !!abandoned.view.demoRequest || !!abandoned.view.select);
    await vi.waitFor(() => expect(abandoned.completes).toHaveLength(1));
    abandoned.finishLoad();
    expect(abandoned.view.select).toBeInstanceOf(StoryDemo);
    av.openTitle();
    expect(abandoned.view.select).toBeInstanceOf(Title);
    expect(
      events(abandoned.statuses).some((e) => e.type === 'route-finished'),
    ).toBe(false);

    // A plain title (type 0, missing or out of range) is no completion.
    const invalid = boot();
    invalid.artIn();
    const iv = invalid.view as unknown as View;
    const iStory = new Story('ryuko', 'boss-br');
    const iStep = lastBattle(iStory);
    const iBattle = battleAt(iStory, iStep);
    invalid.view.story = iStory;
    const iMatch = Match.story('ryuko', iBattle, 0, undefined, undefined, true);
    iv.begin(iMatch);
    downEnemies(iMatch);
    (iStory as unknown as { next: () => unknown }).next = () => ({
      kind: 'title',
    });
    run(iv, () => !!invalid.view.select);
    expect(invalid.view.select).toBeInstanceOf(Title);
    expect(events(invalid.statuses)).toEqual([
      { type: 'round-won', perfect: true },
      { type: 'battle-won' },
      { type: 'enemy-defeated', who: 'dora', route: 'br-another' },
    ]);
  });

  it('gates a cheated live battle, a summon and an earlier cheated battle', async () => {
    // A battle begun with cheats on stays cheated after the toggle turns
    // them off: its snapshot is frozen at begin.
    const cheated = boot();
    cheated.artIn();
    cheated.scene.setMusic(false);
    const cv = cheated.view as unknown as View;
    cheated.scene.setCheats({ ...DEFAULT_CHEATS, enabled: true });
    const story = new Story('ryuko');
    const first = story.next();
    if (first.kind !== 'battle') throw new Error('expected a battle');
    cheated.view.story = story;
    const match = Match.story('ryuko', first.battle, 0);
    cv.begin(match);
    cheated.scene.setCheats({ ...DEFAULT_CHEATS });
    downEnemies(match);
    run(cv, () => !!cheated.view.demoRequest || !!cheated.view.select);
    expect(events(cheated.statuses)).toEqual([]);
    await vi.waitFor(() => expect(cheated.completes).toHaveLength(1));
    cheated.finishLoad();

    // A summon marks the battle cheated for the rest of its run.
    const summoned = boot();
    summoned.artIn();
    summoned.scene.setMusic(false);
    const sv = summoned.view as unknown as View;
    const sStory = new Story('ryuko');
    const sFirst = sStory.next();
    if (sFirst.kind !== 'battle') throw new Error('expected a battle');
    summoned.view.story = sStory;
    const sMatch = Match.story('ryuko', sFirst.battle, 0);
    sv.begin(sMatch);
    await summoned.scene.summon('golf', 1);
    summoned.scene.setModal(false);
    expect(sMatch.cheated).toBe(true);
    downEnemies(sMatch);
    run(sv, () => !!summoned.view.demoRequest || !!summoned.view.select);
    expect(events(summoned.statuses)).toEqual([]);
    await vi.waitFor(() => expect(summoned.completes).toHaveLength(1));
    summoned.finishLoad();

    // An earlier cheated battle suppresses a later clean one: the run's
    // mark is sticky.
    const earlier = boot();
    earlier.artIn();
    earlier.scene.setMusic(false);
    const ev = earlier.view as unknown as View;
    const eStory = new Story('ryuko', 'boss-br');
    const eStep = lastBattle(eStory);
    const eBattle = battleAt(eStory, eStep);
    earlier.view.story = eStory;
    const eMatch = Match.story('ryuko', eBattle, 0, undefined, undefined, true);
    ev.begin(eMatch);
    (earlier.view as unknown as { runCheated: boolean }).runCheated = true;
    downEnemies(eMatch);
    run(ev, () => !!earlier.view.select);
    expect(events(earlier.statuses)).toEqual([]);
  });

  it('starts a clean new run after a cheated one and emits its facts', () => {
    const { scene, view, statuses, artIn } = boot();
    artIn();
    scene.setMusic(false);
    const v = view as unknown as View;
    scene.setCheats({ ...DEFAULT_CHEATS, enabled: true });
    scene.reset('cpu');
    expect(statuses.at(-1)?.cheated).toBe(true);
    // The pending switch off starts a clean match, which resets the run's
    // mark; its own round win is clean.
    scene.setCheats({ ...DEFAULT_CHEATS });
    scene.reset('cpu');
    expect(statuses.at(-1)?.cheated).toBe(false);
    downEnemies(scene.match);
    run(v, () => scene.match.round !== 1);
    expect(events(statuses).filter((e) => e.type === 'round-won')).toEqual([
      { type: 'round-won', perfect: true },
    ]);
  });

  it('preserves the cheat mark across a Continue retry', async () => {
    const { scene, view, statuses, artIn, completes, finishLoad } = boot();
    artIn();
    scene.setMusic(false);
    const v = view as unknown as View;
    const story = new Story('ryuko');
    const first = story.next();
    if (first.kind !== 'battle') throw new Error('expected a battle');
    view.story = story;
    const match = Match.story('ryuko', { ...first.battle, flags: 1 }, 0);
    v.begin(match);
    // A cheated start, then a loss opens the Continue screen.
    (view as unknown as { runCheated: boolean }).runCheated = true;
    Object.assign(match.fighters[0], { hp: 0, downed: true });
    run(v, () => !!view.demoRequest || !!view.select);
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    finishLoad();
    const cont = view.select as Continue;
    expect(cont).toBeInstanceOf(Continue);
    cont.done = 'yes';
    stepSelect(view);
    // The retry is a fresh, clean match; the run's mark is not.
    const retried = scene.match;
    expect(retried).not.toBe(match);
    expect(retried.cheats.enabled).toBe(false);
    expect((view as unknown as { runCheated: boolean }).runCheated).toBe(true);
    downEnemies(retried);
    run(v, () => !!view.demoRequest || !!view.select);
    expect(events(statuses)).toEqual([]);
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    finishLoad();
  });

  it('keeps a clean Battle 1’s facts when the next battle turns cheated', () => {
    const { scene, view, statuses, artIn } = boot();
    artIn();
    scene.setMusic(false);
    const v = view as unknown as View;
    // The pending switch turns on only after Battle 1 began clean.
    const story = new Story('ryuko', 'br-another');
    const step = lastBattle(story);
    const battle = battleAt(story, step);
    view.story = story;
    const first = Match.story('ryuko', battle, 0, undefined, undefined, true);
    v.begin(first);
    scene.setCheats({ ...DEFAULT_CHEATS, enabled: true });
    // No native story step is battle → battle: only the hand-off is
    // stubbed, and it still advances the real Story to its own ending.
    const next = brAnotherStages('ryuko').stage1;
    const realNext = story.next.bind(story);
    let handed = false;
    let delegated = 0;
    (
      story as unknown as {
        next: (life?: number, lost?: number) => unknown;
      }
    ).next = (life, lost) => {
      if (!handed) {
        handed = true;
        realNext(life, lost);
        return { kind: 'battle', battle: next };
      }
      delegated++;
      return realNext(life, lost);
    };
    const steps = countSteps(first);
    const deliveries = record(scene, v, () => steps.count);
    downEnemies(first);
    const spans = drive(scene, v, () => scene.match !== first);
    // Battle 1's round, battle and enemy facts each reached App once,
    // while Battle 1 was still the delivering match.
    const battle1 = deliveries.filter((d) => d.match === first);
    expect(battle1.map((d) => d.type)).toEqual([
      'round-won',
      'battle-won',
      'enemy-defeated',
    ]);
    const round = battle1[0];
    expect(round.tick).toBe(steps.roundAt);
    expect(steps.roundAt).toBeGreaterThan(0);
    const span = spans.find(
      (s) => round.roundTicks >= s.start && round.roundTicks <= s.end,
    )!;
    expect(span.end - span.start).toBeGreaterThan(1);
    // Battle 2 replaced Battle 1 synchronously and is cheated.
    const second = scene.match;
    expect(second).not.toBe(first);
    expect(second.cheats.enabled).toBe(true);
    // Battle 2 really wins and reaches the real Story's type-4 ending.
    downEnemies(second);
    drive(scene, v, () => !!view.select);
    expect(second.winner).toBe('player');
    expect(second.matchWinner).toBe('player');
    expect(second.resultReady).toBe(true);
    expect(view.select).toBeInstanceOf(Title);
    expect(delegated).toBe(1);
    // Battle 2's facts, and its gated route-finished, are suppressed.
    expect(events(statuses)).toEqual([
      { type: 'round-won', perfect: true },
      { type: 'battle-won' },
      { type: 'enemy-defeated', who: 'dora', route: 'br-another' },
    ]);
  });

  it('gates a local human VS’s round and match facts (HPA-1219)', () => {
    const { scene, view, statuses, artIn } = boot();
    artIn();
    scene.setMusic(false);
    const v = view as unknown as View;
    // A joined VS is a real match — the CPU mode's rounds, the same round
    // facts at the match — but not a qualifying CPU or team win, and its
    // perfect round earns nothing either.
    (view as unknown as { joined: boolean }).joined = true;
    scene.reset('cpu');
    const match = scene.match;
    expect(match.versus).toBe(true);
    expect(match.mode).toBe('cpu');
    for (let round = 1; round <= match.rounds; round++) {
      downEnemies(match);
      run(v, () => match.round !== round || !!view.select);
    }
    run(v, () => !!view.select);
    expect(match.matchWinner).toBe('player');
    expect(events(statuses)).toEqual([]);
  });

  it('emits match-won for a clean Vs. CPU run and its mode for TEAM VS', async () => {
    // A real Vs. CPU run, the CPU's side left downed each round.
    const cpu = boot();
    cpu.artIn();
    cpu.scene.setMusic(false);
    const cv = cpu.view as unknown as View;
    cpu.scene.setCheats({ ...DEFAULT_CHEATS });
    cpu.scene.reset('cpu');
    expect(cpu.scene.match.mode).toBe('cpu');
    for (let round = 1; round <= cpu.scene.match.rounds; round++) {
      downEnemies(cpu.scene.match);
      run(cv, () => cpu.scene.match.round !== round || !!cpu.view.select);
    }
    run(cv, () => !!cpu.view.select);
    expect(cpu.view.select).toBeInstanceOf(CharacterSelect);
    expect(events(cpu.statuses).filter((e) => e.type === 'match-won')).toEqual([
      { type: 'match-won', mode: 'cpu' },
    ]);
    expect(
      events(cpu.statuses).filter((e) => e.type === 'round-won'),
    ).toHaveLength(cpu.scene.match.rounds);

    // TEAM VS reports its own mode; the select's teams drive the match.
    const team = boot();
    team.artIn();
    team.scene.setMusic(false);
    const tv = team.view as unknown as View;
    (team.view as unknown as { teams: unknown }).teams = [
      [
        { who: 'ryuko', palette: 0 },
        { who: 'zoma', palette: 0 },
      ],
      [
        { who: 'ryuko', palette: 0 },
        { who: 'kiki', palette: 0 },
      ],
    ];
    team.scene.reset('cpu');
    expect(team.scene.match.teams).not.toBeNull();
    for (let round = 1; round <= team.scene.match.rounds; round++) {
      downEnemies(team.scene.match);
      run(
        tv,
        () =>
          team.scene.match.round !== round ||
          !!team.view.select ||
          !!team.view.demoRequest,
      );
    }
    // TEAM VS's own select opens once its demo loads.
    await vi.waitFor(() => expect(team.completes).toHaveLength(1));
    team.finishLoad();
    expect(team.view.select).toBeInstanceOf(CharacterSelect);
    expect(events(team.statuses).filter((e) => e.type === 'match-won')).toEqual(
      [{ type: 'match-won', mode: 'team' }],
    );
  });
});

it('keeps DELTA’s BLASTER armour on both get-up reaction drawings', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const { scene, view, artIn } = boot();
  artIn();
  scene.reset('practice');
  view.match = new Match('practice', false, 3, ['delta', 'ryuko']);
  const f = scene.match.fighters[0];
  view.paused = true;
  f.action = 'getUp';
  f.armour = 1;
  for (const age of [11, 21, 22, 29]) {
    f.age = age;
    scene.update(0, 10);
    // The reaction holds the planted pose through tick 21.
    const plain = animationFrame('getUp', age < 22 ? 12 : 24, 'delta').image;
    const twin = armourOf('delta')!.twins[plain][0];
    const sprite = (view.sprites as Phaser.GameObjects.Image[])[0];
    expect(sprite.texture).toContain('delta-' + twin);
  }
});

it('draws an armour flash over its fighter and hides it under a screen', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const { scene, view, artIn } = boot();
  artIn();
  scene.reset('practice');
  view.match = new Match('cpu', true, 0, ['delta', 'ryuko']);
  const f = scene.match.fighters[0];
  f.armourFlash = { on: true, age: 0, x: 10, y: -120 };
  // Paused: the frame draws without a tick ageing or ending the flash.
  (view as unknown as { paused: boolean }).paused = true;
  const draw = () => (view.update as (t: number, d: number) => void)(0, 10);
  draw();
  const flashes = view.flashSprites as { visible: boolean }[];
  expect(flashes[0].visible).toBe(true);
  expect(flashes[1].visible).toBe(false);
  // A screen opened mid-flash never shows it.
  view.select = new CharacterSelect();
  draw();
  expect(flashes.every((sprite) => !sprite.visible)).toBe(true);
});

// HPA-1080: 5-TIMES's wake: the afterimages that wait, then, called, each with a
// streak behind it pointing the way it dashes.
it('draws a wake’s still afterimages, and a streak behind each once it is called', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const { scene, view, artIn } = boot();
  artIn();
  scene.reset('practice');
  const match = new Match('practice', true, 0, ['fivetimes', 'ryuko']);
  while (match.roundTicks <= match.fightTick) match.step({}, {});
  view.match = match;
  (view as unknown as { paused: boolean }).paused = true;
  const update = () => (view.update as (t: number, d: number) => void)(0, 10);
  const shown = (name: string) =>
    (
      view[name] as {
        visible: boolean;
        alpha: number;
        x: number;
        rotation?: number;
      }[]
    ).filter((sprite) => sprite.visible);
  const [f] = match.fighters;
  // One on the floor behind him, one in the air ahead, half faded.
  f.x = 400;
  wakeLeave(f, false, 0);
  Object.assign(f, { x: 1400, y: -200 });
  wakeLeave(f, false, 0);
  Object.assign(f, { x: 900, y: 0 });
  const [, late] = f.wake.waiting;
  late.left = wakeOf('fivetimes')!.fade / 2;
  update();
  const waiting = shown('trailSprites');
  expect(waiting).toHaveLength(2);
  expect(waiting[1].alpha).toBeCloseTo(waiting[0].alpha / 2, 5);
  expect(shown('streakSprites')).toHaveLength(0);

  // Called: the nearer sets off first, each streak on its own one's line.
  late.left = 400;
  match.step({ ex: true }, {});
  const dashes = () => match.effects.filter((e) => e.dash);
  for (let t = 0; t < 60 && dashes().length < 2; t++) match.step({}, {});
  expect(dashes().some((e) => !e.dash!.launched)).toBe(true);
  update();
  for (let t = 0; t < 8 && !dashes().every((e) => e.dash!.launched); t++)
    match.step({}, {});
  update();
  const streaks = shown('streakSprites');
  expect(streaks).toHaveLength(2);
  const angles = streaks.map((sprite) => sprite.rotation!);
  expect(angles).toContain(0);
  // The other comes down from the right.
  const down = angles.find((angle) => angle !== 0)!;
  expect(down).toBeGreaterThan(Math.PI / 2);
  expect(down).toBeLessThan(Math.PI);

  // A screen opened now hides them; the match behind it draws them again.
  view.select = new CharacterSelect();
  update();
  expect(shown('streakSprites')).toHaveLength(0);
  view.select = null;
  update();
  expect(shown('streakSprites')).toHaveLength(2);

  // Arrived: nothing of them is drawn.
  for (let t = 0; t < 80; t++) match.step({}, {});
  update();
  expect(shown('streakSprites')).toHaveLength(0);
});

describe('scene phase aura and dazed stars (HPA-1010)', () => {
  // RYUKO, given a phase with an aura of its own (only this test's, with an
  // object that draws a blank), paused so a frame draws without a tick.
  const AURA = 99061;
  beforeAll(() => {
    const aura = made('ryuko', [6, 6], [], 0);
    // A drawing that shows: the first of RYUKO's that is not blank.
    const drawing = Object.values(scriptsOf('ryuko'))
      .flatMap((script) => script.frames)
      .find((frame) => frame.image > 0)!;
    for (const frame of aura.frames)
      Object.assign(frame, {
        image: drawing.image,
        packed_image: drawing.packed_image,
        width: drawing.width,
        height: drawing.height,
      });
    scriptsOf('ryuko')[AURA] = aura;
    (CHARACTERS.ryuko as { phase?: PhaseSpec }).phase = {
      at: 200,
      move: AURA,
      stocks: 3,
      tint: { mode: 0, r: -5, g: 4, b: -5, fade: 0 },
      aura: AURA,
      guard: false,
      walk: 350,
      armour: false,
    };
  });
  afterAll(() => {
    delete (CHARACTERS.ryuko as { phase?: PhaseSpec }).phase;
    delete scriptsOf('ryuko')[AURA];
  });
  const draw = () => {
    vi.stubGlobal('HTMLElement', class {});
    vi.stubGlobal('HTMLButtonElement', class {});
    const { scene, view, artIn } = boot();
    artIn();
    scene.reset('practice');
    const match = new Match('practice', true, 0, ['ryuko', 'ryuko']);
    while (match.roundTicks <= match.fightTick) match.step({}, {});
    view.match = match;
    (view as unknown as { paused: boolean }).paused = true;
    const update = () => (view.update as (t: number, d: number) => void)(0, 10);
    const pool = (name: string) =>
      view[name] as {
        visible: boolean;
        alpha: number;
        x: number;
        y: number;
        scale: number;
      }[];
    return { scene, view, update, pool };
  };

  it('draws a fighter’s aura behind him while his phase is on, and fades it as it ends', () => {
    const { scene, view, update, pool } = draw();
    const [f] = scene.match.fighters;
    update();
    expect(pool('auraSprites').every((s) => !s.visible)).toBe(true);
    f.phase = {
      due: false,
      safe: false,
      on: true,
      age: 0,
      fade: 0,
      wait: 0,
      table: null,
    };
    update();
    const auras = pool('auraSprites');
    expect(auras[0].visible).toBe(true);
    expect(auras[0].alpha).toBe(1);
    expect(auras[1].visible).toBe(false);
    // As the round is decided it fades.
    f.phase = { ...f.phase, on: false, fade: 15 };
    update();
    expect(auras[0].visible).toBe(true);
    expect(auras[0].alpha).toBeCloseTo(0.5, 5);
    f.phase = { ...f.phase, fade: 0 };
    update();
    expect(auras[0].visible).toBe(false);
    // A screen opened over it never shows it, as it stands on the frame before.
    f.phase = { ...f.phase, on: true };
    update();
    expect(auras[0].visible).toBe(true);
    view.select = new CharacterSelect();
    update();
    expect(pool('auraSprites').every((s) => !s.visible)).toBe(true);
  });

  it.each([0, 1])('shows DELTA’s own portrait on VS card %i', (owner) => {
    const { view, update, pool } = draw();
    const m = new Match('practice', false, 3, ['delta', 'delta']);
    view.match = m;
    const card = spawn(m, owner, 54 + owner, {
      x: owner ? 640 : 0,
      y: owner ? 450 : 270,
      facing: owner ? -1 : 1,
    });
    card.screen = true;
    card.age = 40;
    update();
    expect(pool('effectSprites')[m.effects.indexOf(card)]).toMatchObject({
      visible: true,
      texture: 'delta-419',
      flipX: owner === 1,
    });
  });

  it('keeps the lamp on SHUWA’s torn En300 suit in sync with his clock', () => {
    const { view, update, pool } = draw();
    const m = new Match('practice', false, 3, ['shuwa', 'zenka']);
    view.match = m;
    const [shuwa] = m.fighters;
    Object.assign(shuwa, { action: 'script', branch: 101, age: 230 });
    const suit = spawn(m, 0, 102, shuwa);
    suit.age = 0;
    for (const [clock, ticks, suffix] of [
      [800, 0, '@red'],
      [800, 25, ''],
      [1200, 50, '@dark'],
    ] as const) {
      shuwa.clock = clock;
      m.ticks = ticks;
      update();
      expect(pool('effectSprites')[m.effects.indexOf(suit)]).toMatchObject({
        texture: `shuwa-421${suffix}`,
      });
    }
  });

  it('joins both halves of SAIBA at her body scale in En300', () => {
    const { view, update, pool } = draw();
    const m = new Match('practice', false, 3, ['saiba', 'zenka']);
    view.match = m;
    const [saiba] = m.fighters;
    // At the cut, before the two motion records move the pieces apart.
    Object.assign(saiba, { action: 'script', branch: 101, age: 230 });
    const left = spawn(m, 0, 102, saiba);
    left.age = 0;
    update();
    const body = pool('sprites')[0];
    const part = pool('effectSprites')[m.effects.indexOf(left)];
    expect(part).toMatchObject({ visible: true, y: body.y, scale: body.scale });
    expect(part.x + 132 * part.scale).toBeCloseTo(body.x);
  });

  it.each(['back', 'air'])(
    'scales SAIBA’s %s dash trail with her body and restores full size for object trails',
    (dash) => {
      const { view, update, pool } = draw();
      const m = new Match('practice', false, 3, ['saiba', 'ryuko']);
      view.match = m;
      const [f] = m.fighters;
      if (dash === 'air') {
        m.step({ jump: true }, {});
        for (let t = 1; t < 15; t++) m.step({}, {});
        m.step({ dash: true, right: true }, {});
      } else m.step({ dash: true, left: true }, {});
      update();
      const { x, y, scale } = pool('sprites')[0];
      m.step({}, {});
      update();
      const ghost = pool('trailSprites')[0];
      expect(ghost).toMatchObject({ visible: true, x, y, scale });

      // Reuse the same pooled sprite for an object owned by SAIBA.
      const cat = spawn(m, 0, 19110, { x: f.x, y: 0 });
      cat.trail = f.trail;
      f.trail = null;
      update();
      expect(ghost).toMatchObject({ visible: true, scale: ART_SCALE });
    },
  );

  it.each([0, 1])(
    'keeps the gale halo over SAIBA’s crown in seat %i',
    (seat) => {
      const { view, update, pool } = draw();
      for (const dash of [true, false]) {
        const match = new Match(
          'practice',
          false,
          3,
          seat ? ['ryuko', 'saiba'] : ['saiba', 'ryuko'],
        );
        view.match = match;
        const f = match.fighters[seat];
        f.gale = match.wind.gale = true;
        const input = dash ? { dash: true } : { hitUp: true };
        match.step(...(seat ? [{}, input] : [input, {}]));
        if (!dash) for (let i = 0; i < 20; i++) match.step({}, {});
        update();
        const ring = pool('starSprites')[seat];
        const body = pool('sprites')[seat];
        expect(ring.visible).toBe(true);
        // The halo is about 62 by 17 source pixels. Dash leans 77 px
        // ahead of her feet. Hit Up raises the sword 92 px above her.
        const scale = (ART_SCALE * 203) / 234;
        const x = f.x + f.facing * (dash ? 77 : -7) * scale;
        const y = body.y + (dash ? 1 : 92) * scale - 10 * ART_SCALE;
        expect(Math.abs(ring.x + 31 * ART_SCALE - x)).toBeLessThan(5);
        expect(Math.abs(ring.y + 9 * ART_SCALE - y)).toBeLessThan(4);
      }
    },
  );

  it('draws a dazed fighter’s stars over his head, and none on a planted or free one', () => {
    const { scene, update, pool } = draw();
    const [, victim] = scene.match.fighters;
    const stun = (look: 'planted' | 'dazed') =>
      (
        scene.match as unknown as {
          stun(
            f: Fighter,
            look: string,
            ticks: number,
            stars?: { who: Who; clip: number },
          ): void;
        }
      ).stun(
        victim,
        look,
        0,
        look === 'dazed' ? { who: 'ryuko', clip: AURA } : undefined,
      );
    update();
    expect(pool('starSprites').every((s) => !s.visible)).toBe(true);
    stun('planted');
    update();
    expect(pool('starSprites').every((s) => !s.visible)).toBe(true);
    // Standing up again, then dazed.
    for (let t = 0; t < 120 && victim.action === 'planted'; t++)
      scene.match.step({}, {});
    // The lock-out of the rule: a daze 3 s after a plant waits.
    for (let t = 0; t < 300; t++) scene.match.step({}, {});
    stun('dazed');
    expect(victim.action).toBe('dazed');
    update();
    const stars = pool('starSprites');
    const sprites = (
      scene as unknown as { sprites: { y: number; crop?: number[] }[] }
    ).sprites;
    expect(stars[1].visible).toBe(true);
    expect(stars[0].visible).toBe(false);
    // Over his head, and the fighter whole: a dazed fighter is not sunk.
    expect(sprites[1].crop).toBeUndefined();
    expect(stars[1].y).toBeLessThan(sprites[1].y);
    // A screen opened over them (Character select from the Menu) hides them as
    // it does the aura and the flash, whatever they showed the frame before.
    (scene as unknown as { select: unknown }).select = new CharacterSelect();
    update();
    expect(pool('starSprites').every((s) => !s.visible)).toBe(true);
  });

  it('hides the names a move flashes when a screen opens, and draws them again in the next match', () => {
    const { scene, view, update, pool } = draw();
    const [f] = scene.match.fighters;
    f.memory = {
      slots: [{ who: 'ryuko', entry: 19, count: 2, met: 1 }],
      met: 1,
      burnt: 0,
      recall: 0,
      names: [{ label: 'PUNCH', x: f.x, y: -300, left: 40 }],
    };
    update();
    const texts = pool('nameTexts');
    expect(texts[0].visible).toBe(true);
    view.select = new CharacterSelect();
    update();
    expect(pool('nameTexts').every((t) => !t.visible)).toBe(true);
    // Back on a battle frame, the pool draws as ever.
    view.select = null;
    update();
    expect(pool('nameTexts')[0].visible).toBe(true);
  });
});
