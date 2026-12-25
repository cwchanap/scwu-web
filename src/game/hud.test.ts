import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type Phaser from 'phaser';
import { CHARACTERS } from './characters';
import type { MoveMemory } from './characters';
import { DEFAULT_CHEATS } from './cheats';
import { itWithArt } from './testing';
import ui from './generated/ui.json';
import {
  createHud,
  faceImage,
  gaugeCrop,
  gaugeImage,
  DRESS_TICK,
  FIGHT_TICK,
  koFrame,
  KO_TICKS,
  letteringSounds,
  NEXT_ROUND_TICKS,
  roundEndTick,
  ROUND_END_TICKS,
  healthCrop,
  stockTexture,
  screenDepth,
} from './hud';
import { Match } from './match';
import { memoryBurn, memoryRecall, moveLabel } from './rules/memory';
import { phaseBegin } from './rules/phase';
import { scenarioOf } from './story';
import type { Battle } from './story';
import { brChaosBattle } from './br-chaos';

// A stand-in Phaser scene for createHud: every image, rectangle and text
// records the texture, text, position, crop and visibility the HUD sets on
// it. `lifeBars`, `stocks`, `underPower` and `tag` follow createHud's
// construction order (hud.ts), as do the cheat marks, highlights and cut
// texts.
const hudScene = () => {
  const sprite = () => {
    const s = {
      texture: '',
      text: '',
      x: 0,
      y: 0,
      visible: true,
      crop: { x: 0, width: 0 },
      depth: 0,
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
      // A text is squeezed to fit its place (the shards' names).
      scaleX: 1,
      scaleY: 1,
      setScale(scaleX: number, scaleY = scaleX) {
        this.scaleX = scaleX;
        this.scaleY = scaleY;
        return this;
      },
      setDepth(depth: number) {
        this.depth = depth;
        return s;
      },
      // A text's colour as Phaser keeps it, and how often it is set, each
      // time drawing the text again.
      style: { color: '' },
      colorSets: 0,
      setColor(color: string) {
        this.style.color = color;
        this.colorSets++;
        return this;
      },
      // A text's drawn width as a monospace font draws it: 7.2 px a letter, 12
      // for a CJK one, and 3 for the stroke.
      get width() {
        return [...this.text].reduce(
          (sum, c) => sum + (c.charCodeAt(0) > 0x2e7f ? 12 : 7.2),
          3,
        );
      },
      // A rectangle's object alpha, as the wind's streaks set it each update.
      alpha: 1,
      setAlpha(alpha: number) {
        this.alpha = alpha;
        return this;
      },
      // A rectangle's fill alpha as it was created (Phaser renders the fill
      // alpha times the object alpha): the wind's streaks must create opaque
      // for the update's setAlpha to be the whole rendered opacity.
      fillAlpha: 1,
      // A rectangle's drawn size, as the wind's streaks set it each update.
      size: { width: 0, height: 0 },
      setSize(width: number, height: number) {
        this.size = { width, height };
        return this;
      },
      // A text's stroke, as the wind's arrow sets it each update — and how
      // often, each set drawing the text again like a colour does.
      stroke: { color: '', thickness: 0 },
      strokeSets: 0,
      setStroke(color: string, thickness: number) {
        this.stroke = { color, thickness };
        this.strokeSets++;
        return this;
      },
      setBlendMode: () => s,
      setFlipX: () => s,
      // A name plate's drawn size (hud.ts places the read-out by it).
      displayWidth: 0,
      displayHeight: 0,
    };
    return s;
  };
  const images: ReturnType<typeof sprite>[] = [];
  const rects: ReturnType<typeof sprite>[] = [];
  const texts: ReturnType<typeof sprite>[] = [];
  const scene = {
    add: {
      image: (x = 0, y = 0) => {
        const s = sprite();
        s.x = x;
        s.y = y;
        images.push(s);
        return s;
      },
      rectangle: (
        x = 0,
        y = 0,
        width = 0,
        height = 0,
        _fillColor: number,
        fillAlpha = 1,
      ) => {
        const s = sprite();
        s.x = x;
        s.y = y;
        s.size = { width, height };
        s.fillAlpha = fillAlpha;
        rects.push(s);
        return s;
      },
      text: (
        x = 0,
        y = 0,
        text = '',
        style?: { color?: string; stroke?: string; strokeThickness?: number },
      ) => {
        const s = sprite();
        s.x = x;
        s.y = y;
        s.text = text;
        s.style.color = style?.color ?? '';
        s.stroke = {
          color: style?.stroke ?? '',
          thickness: style?.strokeThickness ?? 0,
        };
        texts.push(s);
        return s;
      },
    },
    // The read-out's pips draw their textures once (hud.ts pipTexture).
    textures: { exists: () => true },
  };
  return {
    as: scene as unknown as Phaser.Scene,
    // createHud's own layout: the life bars (6th/7th image) and the stock
    // counters (23rd/24th).
    lifeBars: () => [images[5], images[6]],
    stocks: () => [images[22], images[23]],
    // The UNDER PW glow (2nd/3rd image), the cheat line's markers and
    // highlights, and the CHEAT tag plus the two Damage cut texts. The
    // CHAOS enemies-left counter is the fourth text.
    underPower: () => [images[1], images[2]],
    marks: () => [rects[0], rects[1]],
    glows: () => [rects[2], rects[3]],
    // The read-out's backing strips come after those, as one is first needed.
    backs: () => rects.slice(16),
    tag: () => texts[0],
    cuts: () => [texts[1], texts[2]],
    counter: () => texts[3],
    // The wind's arrow (the text after the CHAOS counter) and its 12
    // streaks (the rectangles after the glows) (HPA-1050).
    windTag: () => texts[4],
    streaks: () => rects.slice(4, 16),
    // The name plates (12th/13th image), and every image made so far: the
    // read-out's pips come after the rest, as a fighter first needs them.
    names: () => [images[11], images[12]],
    images: () => [...images],
    // Every text made so far: the shards' names come after the four above.
    texts: () => [...texts],
  };
};

// HPA-1080: 5-TIMES's wake pips and ×5 stand on a dark, see-through strip
// clear of his name; no other read-out has one.
it.each([0, 1])('backs 5-TIMES’s wake read-out alone, side %i', (side) => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  for (const name of hud.names())
    Object.assign(name, { displayWidth: 100, displayHeight: 20 });
  const sides: ['fivetimes', 'shuwa'] | ['shuwa', 'fivetimes'] = side
    ? ['shuwa', 'fivetimes']
    : ['fivetimes', 'shuwa'];
  const before = hud.images().length;
  update(new Match('practice', false, 0, sides), undefined);
  const [back, ...others] = hud.backs();
  expect(others).toEqual([]);
  expect(back.visible).toBe(true);

  const plate = hud.names()[side];
  const tag = hud.texts().find((text) => text.text === '×5')!;
  // His five diamonds, on his side of the screen, over the strip.
  const pips = hud
    .images()
    .slice(before)
    .filter((pip) => pip.visible && pip.x > 480 === !!side);
  expect(pips).toHaveLength(5);
  const top = back.y;
  const edge = plate.x + (side ? plate.displayWidth : 0);
  const width = (back as unknown as { size: { width: number } }).size.width;
  // It starts below the name, reaches past the first pip at the plate's face
  // edge and past the far end of the tag, and lies under the pips.
  expect(top).toBeGreaterThan(plate.y + plate.displayHeight);
  expect(back.x).toBe(side ? edge + 3 : edge - 3);
  const end = back.x + (side ? -width : width);
  const tagEnd = tag.x + (side ? -tag.width : tag.width);
  expect(side ? end < tagEnd : end > tagEnd).toBe(true);
  // 1P's row ends short of the nearest round mark, drawn from x 171.
  if (!side) expect(end).toBeLessThanOrEqual(171.5 * 1.5);
  for (const pip of pips) {
    expect(pip.y).toBeGreaterThan(top);
    expect(pip.depth).toBeGreaterThan(back.depth);
  }

  // Another fighter in the slot: the strip goes with the diamonds.
  update(new Match('practice', false, 0, ['ryuko', 'ryuko']), undefined);
  expect(back.visible).toBe(false);
});

it('draws the Damage cut labels over the face strips and names', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const match = new Match('cpu', true);
  match.useCheats({ ...DEFAULT_CHEATS, enabled: true });
  update(match, match.enemiesRemaining);
  expect(hud.cuts().map((cut) => cut.depth)).toEqual([
    screenDepth(0x1a),
    screenDepth(0x1a),
  ]);
});

// HPA-1011: DELTA has one HUD face, his helmet: the face the HUD asks for is
// one of his three images 2000 to 2002 (the spec makes them one drawing), whatever
// the face counter says, in his BLASTER as before it. The face is no part of
// him: his tint and swaps are the scene's and the HUD draws it plain.
it("asks for DELTA's one HUD face, in BLASTER as before it", () => {
  const hud = hudScene();
  const keys = new Set<string>();
  const update = createHud(
    hud.as,
    (key) => key,
    (who, image) => {
      const key = `${who}-${image}`;
      if (who === 'delta') keys.add(key);
      return key;
    },
  );
  const match = new Match('practice', false, 0, ['delta', 'ryuko']);
  const seen = (ticks: number[]) => {
    for (const tick of ticks) {
      match.fighters[0].face = tick;
      update(match, undefined);
    }
    return [...keys].filter((key) => /-(2000|2001|2002)$/.test(key)).sort();
  };
  const before = seen([-1, 0, 40, 80, 120, 159, 160]);
  expect(before).toEqual(['delta-2000', 'delta-2001', 'delta-2002']);
  phaseBegin(match.fighters[0], false);
  expect(match.fighters[0].phase?.on).toBe(true);
  keys.clear();
  expect(seen([-1, 0, 40, 80, 120, 159, 160])).toEqual(before);
});

it('hides the previous rival’s name without requesting a blank TRAINING name', () => {
  const hud = hudScene();
  const keys: string[] = [];
  const update = createHud(
    hud.as,
    (key) => key,
    (who, image) => {
      const key = `${who}-${image}`;
      keys.push(key);
      return key;
    },
  );
  update(new Match('practice', false, 0, ['ryuko', 'chung']), undefined);
  expect(hud.names()[1]).toMatchObject({ visible: true, texture: 'chung-375' });
  update(new Match('practice', false, 0, ['ryuko', 'training']), undefined);
  expect(hud.names()[1].visible).toBe(false);
  expect(keys.filter((key) => key.startsWith('training-'))).toEqual([
    'training-2001',
  ]);
});

it('shows the CHEAT tag only for a battle whose effective cheats are on', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const native = new Match('cpu', true);
  update(native, native.enemiesRemaining);
  expect(hud.tag().visible).toBe(false);
  const cheated = new Match('cpu', true);
  cheated.useCheats({ ...DEFAULT_CHEATS, enabled: true });
  update(cheated, cheated.enemiesRemaining);
  expect(hud.tag().visible).toBe(true);
  update(native, native.enemiesRemaining);
  expect(hud.tag().visible).toBe(false);
});

it('shows the CHEAT tag from a mid-match summon alone (HPA-972)', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const match = new Match('cpu', true);
  update(match, match.enemiesRemaining);
  expect(hud.tag().visible).toBe(false);
  // A summon into a battle whose snapshot is still disabled marks it.
  match.summon('zoma', -1, DEFAULT_CHEATS);
  update(match, match.enemiesRemaining);
  expect(hud.tag().visible).toBe(true);
  // The next battle's native match clears it again.
  const cpu = new Match('cpu', true);
  update(cpu, cpu.enemiesRemaining);
  expect(hud.tag().visible).toBe(false);
});

// Authored (HPA-770): the canvas ENEMIES LEFT counter rides the CHAOS
// route's derived count alone — hidden off the route, counting the KOs
// as they fall, zero still shown.
it('shows ENEMIES LEFT only on the CHAOS route, counting KOs down to zero', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const native = new Match('cpu', true);
  update(native, native.enemiesRemaining);
  expect(hud.counter().visible).toBe(false);
  const chaos = Match.story(
    'ryuko',
    brChaosBattle('ryuko', 7),
    0,
    undefined,
    undefined,
    true,
  );
  update(chaos, chaos.enemiesRemaining);
  expect(hud.counter().visible).toBe(true);
  expect(hud.counter().text).toBe('ENEMIES LEFT: 47');
  expect(hud.counter().depth).toBe(screenDepth(0x19));
  // The mockup's spot: centred under the timer, its centre near
  // (480, 108) on the 960×720 canvas — below the CHEAT tag's line (66).
  expect(hud.counter().x).toBe(480);
  expect(hud.counter().y).toBe(108);
  expect(hud.counter().y).toBeGreaterThan(hud.tag().y);
  // An actual KO drops the count. Waiting enemies are still counted.
  const one = chaos.fighters[0]!;
  const first = chaos.fighters[1]!;
  first.hp = 0;
  first.caught = one;
  (
    chaos as unknown as { knockOut(f: unknown, wasOut: boolean): void }
  ).knockOut(first, false);
  chaos.step();
  update(chaos, chaos.enemiesRemaining);
  expect(hud.counter().text).toBe('ENEMIES LEFT: 46');
  for (const f of chaos.enemiesOfOne) f.downed = true;
  update(chaos, chaos.enemiesRemaining);
  expect(hud.counter().visible).toBe(true);
  expect(hud.counter().text).toBe('ENEMIES LEFT: 0');
  // Off the route it goes away again.
  update(native, native.enemiesRemaining);
  expect(hud.counter().visible).toBe(false);
});

// Authored (HPA-1356): SHUWA's clock lamps sit in the read-out slot, 3 game
// pixels under his name plate, 9 × 9 each and 3 apart, from the plate's
// face-side edge: rightward for 1P, leftward for 2P. A fighter without a
// lamp shows none.
it("lines a lamp fighter's read-out up under its name plate, mirrored for 2P", () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  // SHUWA's plate: 91 × 20 at 0.7 of the 1.5× art scale.
  for (const plate of hud.names())
    Object.assign(plate, { displayWidth: 91 * 1.05, displayHeight: 20 * 1.05 });
  const built = hud.images().length;
  const match = new Match('practice', false, 0, ['shuwa', 'shuwa']);
  match.fighters[0].clock = 400;
  update(match, undefined);
  const pips = () =>
    hud
      .images()
      .slice(built)
      .map((pip) => [pip.texture, +pip.x.toFixed(2), pip.y, pip.visible]);
  const [left, right, top] = [106 * 1.5, 474 * 1.5 + 91 * 1.05, 55 * 1.5];
  expect(pips()).toEqual([
    // 1P, a minute gone: the lamp furthest from his face is dark.
    ['hud-pip-lit', left, top, true],
    ['hud-pip-lit', left + 18, top, true],
    ['hud-pip-dark', left + 36, top, true],
    // 2P, full and still.
    ['hud-pip-lit', +(right - 13.5).toFixed(2), top, true],
    ['hud-pip-lit', +(right - 31.5).toFixed(2), top, true],
    ['hud-pip-lit', +(right - 49.5).toFixed(2), top, true],
  ]);
  expect(hud.images()[built].depth).toBe(screenDepth(0x19));
  // RYUKO has no lamp: her side's pips hide.
  update(new Match('practice', false, 0, ['ryuko', 'shuwa']), undefined);
  expect(pips().map(([, , , visible]) => visible)).toEqual([
    false,
    false,
    false,
    true,
    true,
    true,
  ]);
});

// Authored (HPA-1009): DELTA's shards sit in the same slot, 8 game pixels
// under his name plate, 16 × 24 each and 40 apart, a name under each, from the
// plate's face-side edge: leftward from the right side's, rightward from the
// left's. Only his HUD has them, and no other fighter's changes.
it("lines DELTA's row of shards up under his name plate, mirrored for the left", () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  for (const plate of hud.names())
    Object.assign(plate, { displayWidth: 91 * 1.05, displayHeight: 20 * 1.05 });
  const built = [hud.images().length, 5];
  const match = new Match('practice', false, 0, ['delta', 'delta']);
  const [one, two] = match.fighters;
  // 1P has met PUNCH twice and KICK once; 2P is empty.
  one.memory = {
    slots: [
      { who: 'ryuko', entry: 19, count: 2, met: 2 },
      { who: 'ryuko', entry: 20, count: 1, met: 1 },
    ],
    met: 2,
    burnt: 0,
    recall: 0,
  };
  update(match, undefined);
  const shards = () =>
    hud
      .images()
      .slice(built[0])
      .map((s) => [s.texture, +s.x.toFixed(2), +s.y.toFixed(2), s.visible]);
  const names = () =>
    hud
      .texts()
      .slice(built[1])
      .map((t) => [t.text, +t.x.toFixed(2), +t.y.toFixed(2), t.visible]);
  const [left, right] = [106 * 1.5, 474 * 1.5 + 91 * 1.05];
  // The centre of the nth shard: 8 in from the plate's edge, then 40 each.
  const at = (side: number, n: number) =>
    +(side ? right - (8 + 40 * n) * 1.5 : left + (8 + 40 * n) * 1.5).toFixed(2);
  const [y, nameY] = [38 * 1.5 + 21 + 20 * 1.5, 38 * 1.5 + 21 + 33 * 1.5];
  expect(shards()).toEqual([
    ['hud-shard-learned', at(0, 0), y, true],
    ['hud-shard-seen', at(0, 1), y, true],
    ['hud-shard-empty', at(0, 2), y, true],
    ['hud-shard-empty', at(1, 0), y, true],
    ['hud-shard-empty', at(1, 1), y, true],
    ['hud-shard-empty', at(1, 2), y, true],
  ]);
  expect(names()).toEqual([
    ['PUNCH', at(0, 0), nameY, true],
    ['KICK', at(0, 1), nameY, true],
    ['', at(0, 2), nameY, false],
    ['', at(1, 0), nameY, false],
    ['', at(1, 1), nameY, false],
    ['', at(1, 2), nameY, false],
  ]);
  // A learned move's name is white, a seen one's pale green.
  expect(hud.texts()[built[1]].style.color).toBe('#ffffff');
  expect(hud.texts()[built[1] + 1].style.color).toBe('#cfe9d6');
  expect(hud.images()[built[0]].depth).toBe(screenDepth(0x19));
  // The five states, from the page's hooks: burnt (every shard he holds), then
  // full recall (every shard of the row, ALL under each).
  memoryBurn(one);
  memoryRecall(two, 3);
  update(match, undefined);
  expect(shards().map(([texture]) => texture)).toEqual([
    'hud-shard-burnt',
    'hud-shard-burnt',
    'hud-shard-empty',
    'hud-shard-full',
    'hud-shard-full',
    'hud-shard-full',
  ]);
  expect(names().map(([text]) => text)).toEqual([
    '',
    '',
    '',
    'ALL',
    'ALL',
    'ALL',
  ]);
  // Another fighter on the side takes the row away.
  update(new Match('practice', false, 0, ['ryuko', 'delta']), undefined);
  expect(shards().map(([, , , visible]) => visible)).toEqual([
    false,
    false,
    false,
    true,
    true,
    true,
  ]);
});

// A full recall lights as many shards as it counts, from his face: the far end
// goes out first, as the mockup has it (the two lit shards are the two by his
// face), and the later ticket that sets it only counts it down.
it('lights the full recall’s count of shards from his face, the far end going out first', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const built = hud.images().length;
  const match = new Match('practice', false, 0, ['delta', 'delta']);
  const [left, right] = match.fighters;
  const row = (start: number) =>
    hud
      .images()
      .slice(built + start, built + start + 3)
      .map((s) => [s.texture, s.x] as const);
  for (const [lit, textures] of [
    [3, ['full', 'full', 'full']],
    [2, ['full', 'full', 'empty']],
    [1, ['full', 'empty', 'empty']],
    [0, ['empty', 'empty', 'empty']],
  ] as const) {
    memoryRecall(left, lit);
    memoryRecall(right, lit);
    update(match, undefined);
    const [one, two] = [row(0), row(3)];
    const names = hud.texts().slice(5);
    for (const side of [one, two])
      expect(side.map(([texture]) => texture)).toEqual(
        textures.map((state) => `hud-shard-${state}`),
      );
    expect(names.map((t) => t.text)).toEqual(
      textures.concat(textures).map((state) => (state === 'full' ? 'ALL' : '')),
    );
    // The lit ones are nearest his face: leftmost on the left plate, rightmost
    // on the right one.
    if (lit && lit < 3) {
      expect(Math.max(...one.slice(0, lit).map(([, x]) => x))).toBeLessThan(
        one[lit][1],
      );
      expect(Math.min(...two.slice(0, lit).map(([, x]) => x))).toBeGreaterThan(
        two[lit][1],
      );
    }
  }
});

// The CJK names (DORA's, and the cast's commands) are twice as wide a letter:
// a name wider than the 60 canvas px between two shards is scaled down to fit
// it with a gap, so no two names touch whatever the fighter; a Latin one stays
// full size.
it('fits a name wider than its place, so that no two names touch', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const built = hud.texts().length;
  const match = new Match('practice', false, 0, ['delta', 'ryuko']);
  // DORA's 覇神極突貫 H, ZOMA's コマンド 1 and RYUKO's MUSASHI, side by side.
  const moves = [
    ['dora', 4],
    ['zoma', 2],
    ['ryuko', 3],
  ] as const;
  match.fighters[0].memory = {
    slots: moves.map(([who, entry], met) => ({ who, entry, count: 1, met })),
    met: 3,
    burnt: 0,
    recall: 0,
  };
  update(match, undefined);
  const names = hud.texts().slice(built, built + 3);
  expect(names.map((t) => t.text)).toEqual(
    moves.map(([who, entry]) => moveLabel(who, entry)),
  );
  expect(names[0].text).toBe('覇神極突貫 H');
  // Squeezed to the room less the gap (56 px) where they are wider, not where
  // they fit, and as tall as ever.
  expect(names.map((t) => +t.scaleX.toFixed(2))).toEqual([0.72, 0.86, 1]);
  expect(names.map((t) => t.scaleY)).toEqual([1, 1, 1]);
  const wide = names.map((t) => t.width * t.scaleX);
  for (let i = 1; i < names.length; i++)
    expect(60 - (wide[i - 1] + wide[i]) / 2).toBeGreaterThanOrEqual(4 - 1e-9);
});

// Phaser draws a text again whenever its colour is set, so the HUD sets it when
// it changes: seen is pale green and learned white.
it('sets a shard name’s colour only when it changes', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const built = hud.texts().length;
  const match = new Match('practice', false, 0, ['delta', 'ryuko']);
  const [f] = match.fighters;
  f.memory = {
    slots: [{ who: 'ryuko', entry: 19, count: 1, met: 1 }],
    met: 1,
    burnt: 0,
    recall: 0,
  };
  const name = () => hud.texts()[built];
  for (let t = 0; t < 5; t++) update(match, undefined);
  expect([name().style.color, name().colorSets]).toEqual(['#cfe9d6', 1]);
  f.memory.slots[0].count = 2;
  for (let t = 0; t < 5; t++) update(match, undefined);
  expect([name().style.color, name().colorSets]).toEqual(['#ffffff', 2]);
});

it('holds five shards where the spec has five slots, 40 game pixels apart', () => {
  const own = CHARACTERS.delta as { memory?: MoveMemory };
  const three = own.memory;
  own.memory = { ...three!, slots: 5 };
  try {
    const hud = hudScene();
    const update = createHud(hud.as, (key) => key);
    const built = hud.images().length;
    update(new Match('practice', false, 0, ['delta', 'ryuko']), undefined);
    const xs = hud
      .images()
      .slice(built)
      .map((s) => s.x);
    expect(xs).toHaveLength(5);
    expect(xs.slice(1).map((x, i) => +(x - xs[i]).toFixed(2))).toEqual(
      Array(4).fill(60),
    );
  } finally {
    own.memory = three;
  }
});

it('adds nothing to any other fighter’s HUD', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const [images, texts] = [hud.images().length, hud.texts().length];
  for (const who of ['ryuko', 'kiki', 'giant'] as const) {
    update(new Match('practice', false, 0, [who, who]), undefined);
    update(new Match('cpu', true), undefined);
  }
  expect(hud.images().length).toBe(images);
  expect(hud.texts().length).toBe(texts);
  // SHUWA's lamps still sit in the slot, and no shard beside them.
  update(new Match('practice', false, 0, ['shuwa', 'shuwa']), undefined);
  expect(hud.images().slice(images).length).toBe(6);
  expect(
    hud
      .images()
      .slice(images)
      .every((s) => s.texture.startsWith('hud-pip-')),
  ).toBe(true);
  expect(hud.texts().length).toBe(texts);
});

it('draws each shard state once, at the screen’s scale', () => {
  const hud = hudScene();
  const made = new Map<string, { size: number[]; calls: string[] }>();
  (hud.as as unknown as { textures: unknown }).textures = {
    exists: (key: string) => made.has(key),
    createCanvas: (key: string, width: number, height: number) => {
      const calls: string[] = [];
      // A context that records what it is told, and has no pixels of its own.
      const context = new Proxy(
        { fillStyle: '', strokeStyle: '', lineWidth: 0 },
        {
          get: (target, name: string) =>
            name in target
              ? target[name as keyof typeof target]
              : (...args: unknown[]) =>
                  name === 'createRadialGradient'
                    ? { addColorStop: () => {} }
                    : void calls.push(`${name}(${args.join(',')})`),
        },
      );
      made.set(key, { size: [width, height], calls });
      return { context, refresh: () => {} };
    },
  };
  const update = createHud(hud.as, (key) => key);
  const match = new Match('practice', false, 0, ['delta', 'delta']);
  const [one, two] = match.fighters;
  one.memory = {
    slots: [
      { who: 'ryuko', entry: 19, count: 2, met: 2 },
      { who: 'ryuko', entry: 20, count: 1, met: 1 },
    ],
    met: 2,
    burnt: 0,
    recall: 0,
  };
  update(match, undefined);
  memoryBurn(one);
  memoryRecall(two, 3);
  update(match, undefined);
  update(match, undefined);
  expect([...made.keys()].sort()).toEqual([
    'hud-shard-burnt',
    'hud-shard-empty',
    'hud-shard-full',
    'hud-shard-learned',
    'hud-shard-seen',
  ]);
  // 34 game pixels square at 1.5×, drawn once each: a diamond 16 × 24 about
  // the middle (25.5, 25.5), and a glow only the lit states have.
  for (const [key, { size, calls }] of made) {
    expect(size).toEqual([51, 51]);
    expect(calls, key).toContain('moveTo(0,-12)');
    expect(calls, key).toContain('lineTo(8,0)');
    expect(calls.includes('arc(0,0,17,0,6.283185307179586)'), key).toBe(
      key.endsWith('learned') || key.endsWith('full'),
    );
  }
  // The seen shard's edge is dashed, the burnt one's cracked.
  expect(made.get('hud-shard-seen')!.calls).toContain('setLineDash(3,2)');
  expect(made.get('hud-shard-burnt')!.calls).toContain('lineTo(0,-1)');
});

it('draws each pip state once, 9 × 9 in its own colours', () => {
  const hud = hudScene();
  // A canvas per texture, recording the colour of each pixel filled.
  const made = new Map<
    string,
    { size: number[]; pixels: Map<string, string> }
  >();
  (hud.as as unknown as { textures: unknown }).textures = {
    exists: (key: string) => made.has(key),
    createCanvas: (key: string, width: number, height: number) => {
      const pixels = new Map<string, string>();
      const context = {
        fillStyle: '',
        fillRect: (x: number, y: number) =>
          void pixels.set(`${x},${y}`, context.fillStyle),
      };
      made.set(key, { size: [width, height], pixels });
      return { context, refresh: () => {} };
    },
  };
  const update = createHud(hud.as, (key) => key);
  const match = new Match('practice', false, 0, ['shuwa', 'ryuko']);
  match.fighters[0].clock = 400;
  update(match, undefined);
  update(match, undefined);
  expect([...made.keys()]).toEqual(['hud-pip-lit', 'hud-pip-dark']);
  const lit = made.get('hud-pip-lit')!;
  const dark = made.get('hud-pip-dark')!;
  expect(lit.size).toEqual([9, 9]);
  // A round lamp: its body in the chest lamp's blue, or the dark grey, and
  // its corners left clear.
  expect([lit.pixels.get('4,4'), dark.pixels.get('4,4')]).toEqual([
    '#1870d8',
    '#3c424e',
  ]);
  expect(lit.pixels.has('0,0')).toBe(false);
  expect(lit.pixels.size).toBe(69);
});

it('crops the HUD life bar by the battle’s effective maximum', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const cheated = new Match('cpu', true);
  cheated.useCheats({
    ...DEFAULT_CHEATS,
    enabled: true,
    playerHpMultiplier: 2,
    enemyHpMultiplier: 2,
  });
  update(cheated, cheated.enemiesRemaining);
  // Both bars full at their scaled maxima: 1020/1020 each.
  expect(hud.lifeBars().map((bar) => bar.crop)).toEqual([
    { x: 0, width: 254 },
    { x: 0, width: 254 },
  ]);
  // Half life shows half the bar against the doubled maximum, not none.
  cheated.fighters[0].hp = 510;
  update(cheated, cheated.enemiesRemaining);
  expect(hud.lifeBars()[0].crop).toEqual({ x: 127, width: 127 });
});

it('keeps the native UNDER PW glow with cheats off', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const match = new Match('cpu', true);
  update(match, match.enemiesRemaining);
  expect(hud.underPower().map((bar) => bar.visible)).toEqual([true, true]);
  expect(hud.marks().map((mark) => mark.visible)).toEqual([false, false]);
  expect(hud.glows().map((glow) => glow.visible)).toEqual([false, false]);
  expect(hud.cuts().map((cut) => cut.visible)).toEqual([false, false]);
});

it('freezes the absent rival’s glow across a blink boundary', () => {
  const hud = hudScene();
  // A tint stub that marks every tinted key, so the blink reads off the
  // recorded textures.
  const update = createHud(hud.as, (key) => `${key}·`);
  // A story round before its enemy sits: the 2P side has no fighter.
  const first = scenarioOf('ryuko')[0] as Battle;
  const match = Match.story('ryuko', first, 0);
  expect(match.rival).toBeNull();
  update(match, match.enemiesRemaining);
  // The layout keeps the strip drawn with no enemy (0x40de7f), but its
  // blink only runs where a fighter does — the absent texture stays put.
  const [one, two] = hud.underPower();
  expect([one.visible, two.visible]).toEqual([true, true]);
  expect(one.texture).toBe('ui-135');
  expect(two.texture).toBe('');
  match.ticks = 15;
  update(match, match.enemiesRemaining);
  expect(one.texture).toBe('ui-135·');
  expect(two.texture).toBe('');
  match.ticks = 30;
  update(match, match.enemiesRemaining);
  expect(one.texture).toBe('ui-135');
  expect(two.texture).toBe('');
});

it('hides the fixed glow under cheats and marks the real line (10%–60%)', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const match = new Match('cpu', true);
  match.useCheats({ ...DEFAULT_CHEATS, enabled: true, lowHpLine: 60 });
  update(match, match.enemiesRemaining);
  expect(hud.underPower().map((bar) => bar.visible)).toEqual([false, false]);
  // 1P's bar keeps its right columns: the 60% mark (306 of 510) sits at
  // 22 + 254·(1 − 306/510) in source pixels, at the 1.5× HUD scale.
  const [one] = match.fighters;
  expect(hud.marks()[0].x).toBeCloseTo(
    (22 + 254 - (254 * match.lifeLineMark(one)) / 510) * 1.5,
  );
  expect(hud.marks().map((mark) => mark.visible)).toEqual([true, true]);
  // Full HP stays above the line: no highlight yet.
  expect(hud.glows().map((glow) => glow.visible)).toEqual([false, false]);
  expect(hud.cuts()[0].text).toBe('Damage cut: 40%');
  // At the line the 1P side lights up; the rival at full HP stays dark.
  one.hp = 306;
  update(match, match.enemiesRemaining);
  expect(hud.glows().map((glow) => glow.visible)).toEqual([true, false]);
  // One point above the line it goes out again.
  one.hp = 307;
  update(match, match.enemiesRemaining);
  expect(hud.glows()[0].visible).toBe(false);
  // The 10% line reads 51 of 510: the marker sits just inside the bar.
  const low = new Match('cpu', true);
  low.useCheats({ ...DEFAULT_CHEATS, enabled: true, lowHpLine: 10 });
  low.fighters[0].hp = 51;
  update(low, low.enemiesRemaining);
  expect(hud.glows()[0].visible).toBe(true);
  low.fighters[0].hp = 52;
  update(low, low.enemiesRemaining);
  expect(hud.glows()[0].visible).toBe(false);
  // A dead fighter's strip draws no line, and a native battle restores
  // the fixed glow.
  one.hp = 0;
  update(match, match.enemiesRemaining);
  expect(hud.marks()[0].visible).toBe(false);
  expect(hud.cuts()[0].visible).toBe(false);
  const cpu = new Match('cpu', true);
  update(cpu, cpu.enemiesRemaining);
  expect(hud.underPower()[0].visible).toBe(true);
  expect(hud.marks()[0].visible).toBe(false);
});

it('keeps the low-HP line visible on a living fighter whose bar crops to 0 wide', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const match = new Match('cpu', true);
  match.useCheats({ ...DEFAULT_CHEATS, enabled: true, lowHpLine: 10 });
  // 2 of 510 rounds the fill to floor(254·2/510) = 0 — the strip draws
  // nothing natively, but the fighter is alive: the line, highlight and
  // cut stay.
  match.fighters[0].hp = 2;
  update(match, match.enemiesRemaining);
  expect(hud.marks()[0].visible).toBe(true);
  expect(hud.glows()[0].visible).toBe(true);
  expect(hud.cuts()[0].visible).toBe(true);
  // A dead fighter keeps every part hidden.
  match.fighters[0].hp = 0;
  update(match, match.enemiesRemaining);
  expect(hud.marks()[0].visible).toBe(false);
  expect(hud.glows()[0].visible).toBe(false);
  expect(hud.cuts()[0].visible).toBe(false);
});

it('keeps the low-HP highlight independent of a 0× Damage cut', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const match = new Match('cpu', true);
  match.useCheats({
    ...DEFAULT_CHEATS,
    enabled: true,
    playerDamageCutMultiplier: 0,
    lowHpLine: 60,
  });
  match.fighters[0].hp = 100;
  update(match, match.enemiesRemaining);
  expect(hud.glows()[0].visible).toBe(true);
  expect(hud.cuts()[0].visible).toBe(true);
  expect(hud.cuts()[0].text).toBe('Damage cut: 0%');
});

it('shows each side its own Damage cut', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const uncapped = new Match('practice', false, 0, ['ryuko', 'alpha']);
  uncapped.useCheats({ ...DEFAULT_CHEATS, enabled: true, lowHpLine: 100 });
  update(uncapped, uncapped.enemiesRemaining);
  // Ryuko keeps 60% of a loss, ALPHA her native 45%: at the 100% line
  // both sides light up with their own number.
  expect(hud.cuts()[0].text).toBe('Damage cut: 40%');
  expect(hud.cuts()[1].text).toBe('Damage cut: 55%');
  expect(hud.glows().map((glow) => glow.visible)).toEqual([true, true]);

  const capped = new Match('practice', false, 0, ['ryuko', 'alpha']);
  capped.useCheats({
    ...DEFAULT_CHEATS,
    enabled: true,
    lowHpLine: 100,
    playerDamageCutCap: 20,
    enemyDamageCutCap: 30,
  });
  update(capped, capped.enemiesRemaining);
  // At the 100% line both sides light up with their own side's cap.
  expect(hud.cuts()[0].text).toBe('Damage cut: 20%');
  expect(hud.cuts()[1].text).toBe('Damage cut: 30%');
  expect(hud.glows().map((glow) => glow.visible)).toEqual([true, true]);
});

it('rounds a fractional Damage cut label to tenths', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const match = new Match('cpu', true);
  match.useCheats({
    ...DEFAULT_CHEATS,
    enabled: true,
    playerDamageCutCap: 14.4,
  });
  update(match, match.enemiesRemaining);
  expect(hud.cuts()[0].text).toBe('Damage cut: 14.4%');
});

it('draws the stock count from the source 0–6 digits and the authored 7–10 art', () => {
  for (const index of [17, 18, 19, 20, 21, 22, 23])
    expect(ui.images.some((image) => image.index === index)).toBe(true);
  // The source word ends at 600 (six stocks); 700–1000 are HPA-971's authored
  // digits, shipped in the boot pack as en-7 … en-10.
  expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(stockTexture)).toEqual([
    'ui-17',
    'ui-18',
    'ui-19',
    'ui-20',
    'ui-21',
    'ui-22',
    'ui-23',
    'en-7',
    'en-8',
    'en-9',
    'en-10',
  ]);
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const match = new Match('cpu', true);
  for (let stock = 0; stock <= 10; stock++) {
    match.fighters[0].stock = stock;
    update(match, match.enemiesRemaining);
    expect(hud.stocks()[0].texture).toBe(stockTexture(stock));
    expect(hud.stocks()[0].visible).toBe(true);
  }
});

it('plays the recovered KO displays through the squash-out before showing rematch', () => {
  expect(KO_TICKS).toBe(166);
  expect(koFrame(0)?.image).toBe(97);
  expect(koFrame(11)?.image).toBe(98);
  expect(koFrame(100)?.image).toBe(101);
  expect(koFrame(165)?.image).toBe(110);
  expect(koFrame(166)).toBeUndefined();
  const match = new Match();
  match.fighters[1].hp = 0;
  // The KO, state 300, then the result state, which spawns KO.
  for (let i = 0; i < 3; i++) match.step();
  for (let i = 0; i < KO_TICKS; i++) match.step();
  expect(match.resultReady).toBe(false);
  for (let i = KO_TICKS; i < ROUND_END_TICKS; i++) match.step();
  expect(match.resultReady).toBe(true);
});

it("keeps each life bar's inner columns, truncating, without stretching the gradient", () => {
  expect(healthCrop(255, false)).toEqual({ x: 127, width: 127 });
  expect(healthCrop(255, true)).toEqual({ x: 0, width: 127 });
  expect(healthCrop(0, true)).toEqual({ x: 0, width: 0 });
  expect(healthCrop(510, false)).toEqual({ x: 0, width: 254 });
  // 2 × 254 / 510 truncates to 0 (0x40ddcd).
  expect(healthCrop(2, false)).toEqual({ x: 254, width: 0 });
  // UNDER PW's 74 pixels show once Ryuko's bar is under them: 148 life.
  expect(healthCrop(149, false).width).toBe(74);
  expect(healthCrop(148, false).width).toBe(73);
});

it('anchors power bars at their inner ends and cycles the recovered shimmer', () => {
  expect(gaugeCrop(0)).toEqual({ x: 126, width: 0 });
  expect(gaugeCrop(40)).toEqual({ x: 76, width: 50 });
  expect(gaugeCrop(99)).toEqual({ x: 2, width: 124 });
  expect([0, 49, 50, 55, 84, 85].map(gaugeImage)).toEqual([
    31, 31, 32, 33, 38, 31,
  ]);
  for (const index of [17, 18, 19, 20, 31, 38, 135])
    expect(ui.images.some((image) => image.index === index)).toBe(true);
});

itWithArt(
  'exports every HUD and lettering texture at its original dimensions',
  () => {
    for (const image of ui.images) {
      const png = readFileSync(
        new URL(`../../public/assets/${image.filename}`, import.meta.url),
      );
      expect(png.subarray(1, 4).toString()).toBe('PNG');
      expect(png.readUInt32BE(16)).toBe(image.width);
      expect(png.readUInt32BE(20)).toBe(image.height);
    }
    const { logo, rounds, fight, transition, vs } = ui.calls;
    for (const { frames } of [
      ui.ko,
      logo,
      ...rounds,
      fight,
      transition,
      ...vs.first,
      ...vs.later,
      ...vs.team,
    ])
      for (const frame of frames) {
        expect(ui.images.some((image) => image.index === frame.image)).toBe(
          true,
        );
        expect(frame.duration).toBeGreaterThan(0);
      }
  },
);

it("cycles Ryuko's HUD face in EX mode (action 70, PCs 712–730)", () => {
  expect(
    [-1, 0, 39, 40, 80, 120, 159, 160].map((face) => faceImage(face)),
  ).toEqual([2001, 2002, 2002, 2001, 2000, 2001, 2001, 2002]);
});

it("voices the KO lettering's 'KO' (KGT sound 1, PC 180) for every result", () => {
  expect(koFrame(31)?.pc).toBe(181);
  for (const timeUp of [false, true]) {
    const match = new Match('cpu');
    if (timeUp) match.ticks = 5999;
    else match.fighters[1].hp = 1;
    match.fighters[0].x = match.fighters[1].x - 130;
    for (let tick = 0; !match.winner; tick++) match.step({ punch: tick === 0 });
    const heard: number[] = [];
    while (match.endingTicks < 40) {
      match.step();
      if (letteringSounds(match).length) heard.push(match.endingTicks);
    }
    // At its age 31, its first step being the tick after its spawn.
    expect(heard).toEqual([32]);
  }
});

it('calls the Vs. CPU round: DRESS 1, then SHOW TIME and control', () => {
  expect([DRESS_TICK, FIGHT_TICK]).toEqual([351, 631]);
  const match = new Match('cpu', true);
  const heard: [number, number[]][] = [];
  while (match.roundTicks <= FIGHT_TICK) {
    match.step({ punch: true });
    const sounds = letteringSounds(match);
    if (sounds.length) heard.push([match.roundTicks, sounds]);
  }
  // 15 plays 7 and 3 ('ROUND1'); 25 plays 2 ('FIGHT') and 8, each on its
  // first step, the tick after it spawns.
  expect(heard).toEqual([
    [352, [7, 3]],
    [632, [2, 8]],
  ]);
  // And the select screen's decided cursors' 9 (KGT PCs 555, 591), the
  // title cursor's 10 (KGT PC 498) and VS L's 12 (KGT PC 863).
  expect(ui.sounds.map((s) => s.index)).toEqual([
    1, 2, 3, 4, 5, 7, 8, 9, 10, 12,
  ]);
});

it("waits out the results, then calls round 2 with 'DRESS 2' (KGT 16, sound 4)", () => {
  expect([
    roundEndTick('player', false),
    roundEndTick('opponent', true),
    roundEndTick('draw', false),
    NEXT_ROUND_TICKS,
  ]).toEqual([651, 652, 301, 51]);
  const match = new Match('cpu', true);
  while (match.roundTicks < FIGHT_TICK) match.step();
  match.fighters[1].hp = 0;
  match.step();
  const heard: [number, number[]][] = [];
  while (match.round === 1 || match.roundTicks <= DRESS_TICK) {
    match.step();
    const sounds = letteringSounds(match);
    if (sounds.length) heard.push([match.round, sounds]);
  }
  // KO (26) voices 1 at age 31; the transition (116) is silent.
  expect(heard).toEqual([
    [1, [1]],
    [2, [7, 4]],
  ]);
});

it("opens a VS round with KGT 13's VS splash, then demo black (117)", () => {
  // VS L, VS R, V and S where 13 spawns them (PCs 82–85), at z 0x7b.
  const { first, later } = ui.calls.vs;
  expect(
    first.map(({ z, frames: [frame] }) => [z, frame.image, frame.dx, frame.dy]),
  ).toEqual([
    [0x7b, 191, 0, 0],
    [0x7b, 192, 206, 0],
    [0x7b, 193, 300, 140],
    [0x7b, 194, 270, 280],
  ]);
  // The halves hold 150 ticks, then slide apart over 23; V and S fade out
  // by 10 and 20 of 32 (PCs 934, 936) over their last 10.
  expect(first.map(({ frames }) => frames.at(-1)!.dx)).toEqual([
    -440, 646, 300, 270,
  ]);
  expect(
    first[2].frames
      .slice(-3)
      .map((frame) => ('fade' in frame ? frame.fade : 0)),
  ).toEqual([0, 10, 20]);
  // V and S flash in: op 0x23 adds 32, 20, then 10 to each channel over
  // their first 40 ticks (PCs 916–922).
  for (const { frames } of first.slice(2))
    expect(
      frames
        .slice(0, 4)
        .map((frame) => [frame.duration, 'tint' in frame ? frame.tint : null]),
    ).toEqual([
      [30, [32, 32, 32]],
      [5, [20, 20, 20]],
      [5, [10, 10, 10]],
      [50, null],
    ]);
  // From round 2 the logo holds 110 ticks, then wipes away over 39.
  expect(later.map(({ z, frames }) => [z, frames[0].image])).toEqual([
    [0x7f, 182],
  ]);
  const match = new Match('cpu', true, 0, ['ryuko', 'zoma'], 'court', true);
  const heard: [number, number, number[]][] = [];
  while (match.round === 1 || match.roundTicks < DRESS_TICK) {
    if (match.round === 1 && match.roundTicks === FIGHT_TICK)
      match.fighters[1].hp = 0;
    match.step();
    const sounds = letteringSounds(match);
    if (sounds.length) heard.push([match.round, match.roundTicks, sounds]);
  }
  // VS L's slide plays 12 in round 1 only, at its age 150 from its first
  // step at tick 2; demo black is silent.
  expect(heard.filter(([, , sounds]) => sounds.includes(12))).toEqual([
    [1, 152, [12]],
  ]);
});

it('opens every VS multi round with the VS splash, and between rounds slides VS L and VS R in (120, 121)', () => {
  // KGT 14's TEAM VS path (PC 102) spawns them from the screen's edges
  // (PCs 110–111); they meet where the splash stands 23 ticks in and hold.
  const { first, team } = ui.calls.vs;
  expect(
    team.map(({ z, loop, frames }) => [
      z,
      loop,
      frames[0].image,
      frames[0].dx,
      frames.at(-1)!.dx,
      frames.reduce((ticks, frame) => ticks + frame.duration, 0),
    ]),
  ).toEqual([
    [0x7f, 7, 191, -440, 0, 28],
    [0x7f, 7, 192, 646, first[1].frames[0].dx, 28],
  ]);
  const match = Match.team(
    [
      ['ryuko', 'zoma', 'kiki'],
      ['zoma', 'kiki', 'chung'],
    ],
    'court',
  );
  const heard: [number, number, number[]][] = [];
  while (match.round === 1 || match.roundTicks < DRESS_TICK) {
    if (match.round === 1 && match.roundTicks === FIGHT_TICK)
      match.fighters[1].hp = 0;
    match.step();
    const sounds = letteringSounds(match);
    if (sounds.length)
      heard.push([
        match.round,
        match.winner ? match.endingTicks - match.roundEnd : match.roundTicks,
        sounds,
      ]);
  }
  // VS L's slide plays 12 each round, and 120 as it meets VS R, its first
  // step two ticks after state 900 spawns KGT 14.
  expect(heard.filter(([, , sounds]) => sounds.includes(12))).toEqual([
    [1, 152, [12]],
    [1, 25, [12]],
    [2, 152, [12]],
  ]);
});

it('slides VS L and VS R in after the last round too, then ends the match (states 900, 902)', () => {
  const match = Match.team(
    [
      ['ryuko', 'zoma', 'kiki'],
      ['zoma', 'kiki', 'chung'],
    ],
    'court',
  );
  const heard: number[][] = [];
  while (!match.resultReady) {
    if (match.roundTicks === FIGHT_TICK) match.fighters[1].hp = 0;
    match.step();
    if (match.winner && letteringSounds(match).includes(12))
      heard.push([match.round, match.endingTicks - match.roundEnd]);
  }
  expect(heard).toEqual([
    [1, 25],
    [2, 25],
    [3, 25],
  ]);
  expect(match.endingTicks - match.roundEnd).toBe(NEXT_ROUND_TICKS);
});

// Authored (HPA-1050): the wind's HUD read-out (rules/wind.ts windShown).
// The arrow sits under the clock beside the CHEAT tag; the 12 streaks drift
// down the play area from match.ticks, seed i*83, lane y 40 + i*48, length
// 40 + (i % 4) * 12, wrapping over the 960-wide canvas from a length left
// of it.
it('hides the wind arrow and streaks while the wind is off', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const match = new Match('practice', false, 0, ['ryuko', 'chung']);
  update(match, match.enemiesRemaining);
  expect(hud.windTag().visible).toBe(false);
  expect(hud.windTag().text).toBe('');
  expect(hud.streaks().map((streak) => streak.visible)).toEqual(
    Array(12).fill(false),
  );
  // The colour and the stroke draw the text again, and creation already
  // applied both: neither wind-off update re-sets them.
  update(match, match.enemiesRemaining);
  expect(hud.windTag().colorSets).toBe(0);
  expect(hud.windTag().strokeSets).toBe(0);
});

it('sets the arrow colour and stroke once per change as the wind turns', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const match = new Match('practice', false, 0, ['ryuko', 'chung']);
  update(match, match.enemiesRemaining);
  // Creation already applied the wind-off colour and stroke.
  expect([hud.windTag().colorSets, hud.windTag().strokeSets]).toEqual([0, 0]);
  update(match, match.enemiesRemaining);
  // A second identical update re-sets neither.
  expect([hud.windTag().colorSets, hud.windTag().strokeSets]).toEqual([0, 0]);
  match.wind = { dir: 1, gale: false };
  update(match, match.enemiesRemaining);
  // Off → right: the same colour and thickness, so still nothing new.
  expect([hud.windTag().colorSets, hud.windTag().strokeSets]).toEqual([0, 0]);
  match.wind = { dir: 1, gale: true };
  update(match, match.enemiesRemaining);
  // Right → gale right: the change sets each once, colour and thickness.
  expect([hud.windTag().colorSets, hud.windTag().strokeSets]).toEqual([1, 1]);
  expect(hud.windTag().style.color).toBe('#e0fbff');
  expect(hud.windTag().stroke.thickness).toBe(5);
});

it('shows WIND ▶ for a right wind, streaks drifting right', () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const match = new Match('practice', false, 0, ['ryuko', 'chung']);
  match.wind = { dir: 1, gale: false };
  match.ticks = 100;
  update(match, match.enemiesRemaining);
  expect(hud.windTag().visible).toBe(true);
  expect(hud.windTag().text).toBe('WIND ▶');
  expect(hud.windTag().style.color).toBe('#7fe3ff');
  expect(hud.windTag().stroke.thickness).toBe(3);
  hud.streaks().forEach((streak, i) => {
    expect(streak.visible).toBe(true);
    expect(streak.alpha).toBe(0.15);
    expect(streak.fillAlpha).toBe(1);
    // The rendered opacity: Phaser multiplies the fill alpha by the object
    // alpha, so an opaque creation leaves the update's 0.15 as all of it.
    expect(streak.fillAlpha * streak.alpha).toBe(0.15);
    expect(streak.size.height).toBe(2);
    const len = 40 + (i % 4) * 12;
    const span = 960 + len;
    // The wrap runs from a length left of the canvas, so the streak
    // slides in and out whole.
    expect(streak.x).toBe(((((i * 83 + 100 * 6) % span) + span) % span) - len);
    expect(streak.y).toBe(40 + i * 48);
  });
  // The streaks move with the ticks: a second update at a later tick places
  // each streak at the formula's value for that tick.
  match.ticks = 300;
  update(match, match.enemiesRemaining);
  hud.streaks().forEach((streak, i) => {
    const len = 40 + (i % 4) * 12;
    const span = 960 + len;
    expect(streak.x).toBe(((((i * 83 + 300 * 6) % span) + span) % span) - len);
  });
  // And the arrow's colour and stroke are set only on a change: creation
  // already applied them, and neither update at the same wind re-set them.
  expect(hud.windTag().colorSets).toBe(0);
  expect(hud.windTag().strokeSets).toBe(0);
});

it("shows WIND ◀◀ with the thicker stroke in a gale, streaks at the gale's alpha", () => {
  const hud = hudScene();
  const update = createHud(hud.as, (key) => key);
  const match = new Match('practice', false, 0, ['ryuko', 'chung']);
  match.wind = { dir: -1, gale: true };
  match.ticks = 100;
  update(match, match.enemiesRemaining);
  expect(hud.windTag().visible).toBe(true);
  expect(hud.windTag().text).toBe('WIND ◀◀');
  expect(hud.windTag().style.color).toBe('#e0fbff');
  expect(hud.windTag().stroke.thickness).toBe(5);
  hud.streaks().forEach((streak, i) => {
    expect(streak.visible).toBe(true);
    expect(streak.alpha).toBe(0.3);
    expect(streak.fillAlpha).toBe(1);
    // The rendered opacity: Phaser multiplies the fill alpha by the object
    // alpha, so an opaque creation leaves the update's 0.3 as all of it.
    expect(streak.fillAlpha * streak.alpha).toBe(0.3);
    expect(streak.size.height).toBe(3);
    const len = 40 + (i % 4) * 12;
    const span = 960 + len;
    expect(streak.x).toBe(((((i * 83 - 100 * 12) % span) + span) % span) - len);
    expect(streak.y).toBe(40 + i * 48);
  });
  // The streaks move with the ticks: a second update at a later tick places
  // each streak at the formula's value for that tick (left wind wraps).
  match.ticks = 300;
  update(match, match.enemiesRemaining);
  hud.streaks().forEach((streak, i) => {
    const len = 40 + (i % 4) * 12;
    const span = 960 + len;
    expect(streak.x).toBe(((((i * 83 - 300 * 12) % span) + span) % span) - len);
  });
  // The gale's colour and stroke were each set once, by the first update;
  // the second at the same wind re-set neither.
  expect(hud.windTag().colorSets).toBe(1);
  expect(hud.windTag().strokeSets).toBe(1);
});
