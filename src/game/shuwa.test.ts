import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ART_SCALE,
  CHARACTERS,
  formOf,
  lifeOf,
  perStockOf,
} from './characters';
import type { Who } from './characters';
import { entriesOf, KEYS } from './commands';
import { CPU_CONTROLS, CPU_LEVEL, CPU_TABLES, CpuVM } from './cpu';
import { exMode, FIGHTER_Z, fighterPose } from './matchActors';
import { LIFE } from './matchWorld';
import { Match } from './match';
import type { Effect, Fighter, Input } from './matchTypes';
import { animationDuration, script } from './animations';
import { bytesOf, parsePack } from './packs';
import { lampState } from './rules/clock';
import { colorSwap, drawnPose, readout } from './rules/index';
import { WIND } from './wind';
import type { Wind } from './wind';
import {
  enter,
  itWithArt,
  named,
  objects,
  playing,
  pose,
  RYUKO,
} from './testing';

// SHUWA (authored: art/shuwa/game) plays RYUKO's export with his drawings,
// his command table and his own basic attacks (moves.json). His lamp's clock has its own tests
// (rules/clock.test.ts). `who` on side
// `side` (0 on the left facing right, 1 on the right facing left), `gap`
// from a standing `opponent` (RYUKO), with three stocks.
function duel(who: Who, side = 0, gap = 130, opponent: Who = 'ryuko') {
  const match = new Match(
    'practice',
    false,
    3,
    side ? [opponent, who] : [who, opponent],
  );
  const f = match.fighters[side];
  const other = match.fighters[1 - side];
  other.x = f.x + gap * f.facing;
  f.stock = 3;
  const step = (mine: Input = {}, theirs: Input = {}) =>
    side ? match.step(theirs, mine) : match.step(mine, theirs);
  return { match, f, other, step };
}

// His own drawings and effects are the images he publishes under shuwa/
// (HPA-1308 recolours his drawings, so `own` no longer marks them all).
const OWN = new Set(
  CHARACTERS.shuwa.images
    .filter((i) => i.filename.startsWith('shuwa/'))
    .map(({ index }) => index),
);
// Runs `input` for `ticks` from `hp` life, RYUKO pressing `theirs`: when each
// action began, the ticks RYUKO lost life on and how much, the stocks left,
// the hits and touches (hit or blocked) he landed and, for SHUWA, any image
// he showed that is not his own (0 and 8191 show nothing).
function run(
  who: Who,
  input: (t: number) => Input,
  { side = 0, gap = 130, ticks = 1500, hp = 0, theirs = {} as Input } = {},
) {
  const { f, other, step } = duel(who, side, gap);
  if (hp) f.hp = hp;
  const path: [number, unknown][] = [];
  const struck: number[] = [];
  const foreign = new Set<number>();
  let contacts = 0;
  for (let t = 0; t < ticks; t++) {
    const before = other.hp;
    const paused = f.hitStop;
    step(input(t), theirs);
    if (path.at(-1)?.[1] !== playing(f)) path.push([t, playing(f)]);
    if (other.hp !== before) struck.push(t);
    if (f.hitStop && !paused) contacts++;
    const { image } = fighterPose(f);
    if (who === 'shuwa' && image && image !== 8191 && !OWN.has(image))
      foreign.add(image);
  }
  return {
    path,
    struck,
    damage: LIFE - other.hp,
    stock: f.stock,
    hits: f.hits,
    contacts,
    foreign: [...foreign],
  };
}

// Motions as commands.test's perform(): each token held two ticks from tick
// 2, f toward the opponent, with an optional button ('b+P').
function motion(text: string, side = 0) {
  const [forward, back] = side
    ? [{ left: true }, { right: true }]
    : [{ right: true }, { left: true }];
  const keys: Record<string, Input> = {
    d: { crouch: true },
    f: forward,
    b: back,
    df: { crouch: true, ...forward },
    n: {},
  };
  const tokens = text.split(' ');
  return (t: number): Input => {
    const token = tokens[(t - 2) >> 1];
    if (t < 2 || !token) return {};
    const [direction, button] = token.split('+');
    return { ...keys[direction], punch: button === 'P', kick: button === 'K' };
  };
}
const firstMove = (path: [number, unknown][]) =>
  path.find(([, action]) => typeof action === 'number')?.[1];

describe('SHUWA (authored, donor RYUKO)', () => {
  it("takes spec.json's 480 life, three stocks, chip 20 and 35% desperation cut", () => {
    expect(lifeOf('shuwa')).toBe(480);
    expect(CHARACTERS.shuwa).toMatchObject({
      stocks: 3,
      chip: 20,
      scale: 65,
    });
    expect(duel('shuwa').f).toMatchObject({ who: 'shuwa', hp: 480 });
  });

  it("keeps RYUKO's numbering with his entries; the rest are inert", () => {
    const names = entriesOf('shuwa').map(({ name }) => name);
    expect(names.slice(0, 9)).toEqual([
      'ULTRA SWING',
      'THREE MINUTES',
      'GIANT STEP',
      'SPECIUM RAY',
      'FLASH BEAM',
      'ULTRA SLASH',
      'SWING',
      'SHUWATCH',
      'SPECIUM',
    ]);
    expect(names.slice(14, 16)).toEqual(['ULTRA CATCH', 'RECHARGE']);
    expect(entriesOf('shuwa')[21]).toMatchObject({
      air: 0,
      near: 0,
      far: 0,
      crouch: 0,
      steps: [0x2000],
    });
    // HPA-1356 took out ULTRA SWING (1) and SWING (7), RYUKO's grabs: their
    // entries keep the motions, enter nothing and swallow them where her
    // grabs played.
    for (const entry of [1, 7])
      expect(entriesOf('shuwa')[entry - 1]).toMatchObject({
        air: 0,
        near: 0,
        far: 0,
        crouch: 0,
        swallows: ['near', 'far'],
      });
    // His keys: Ryuko's where his moves keep her numbers, ULTRA CATCH on F (her
    // IORI key) and RECHARGE on E (her EX key).
    expect(KEYS.shuwa).toEqual([
      ['getterBeam', 4],
      ['musashi', 3],
      ['megaBeam', 2],
      ['drill', 8],
      ['iori', 15],
      ['axe', 6],
      ['ex', 16],
      ['dash', 13],
    ]);
  });

  // HPA-1359: his ten basic attacks are moves of his own (moves.json), each
  // one hit for the ticket's damage, from idle facing either way. A whiff
  // plays the ticket's length (10 ms ticks); the hit lands within the
  // drawing's reach plus the move's travel (the jab's 88 px and its 12 px
  // lunge, the helmet's 102, the sweep's boot; the boot's 148) and RYUKO's
  // half width, about 35 px, and not 15 px past it.
  const crouching = (button: 'punch' | 'kick') => (t: number) => ({
    crouch: t < 3,
    [button]: t === 2,
  });
  it.each([
    ['LANTERN JAB', (t: number) => ({ punch: t === 0 }), 0, 178, 27, 10, 200],
    ['BOOT', (t: number) => ({ kick: t === 0 }), 0, 186, 27, 8, 270],
    ['HELMET BUTT', crouching('punch'), 2, 185, 49, 30, 200],
    ['SWEEP', crouching('kick'), 2, 194, 53, 30, 200],
  ] as const)(
    'plays %s from idle: its length, one hit for its damage, its reach',
    (_name, input, start, action, length, damage, reach) => {
      for (const side of [0, 1]) {
        const whiff = run('shuwa', input, { side, gap: 400, ticks: 100 });
        expect(whiff.path).toContainEqual([start, action]);
        expect(whiff.path).toContainEqual([start + length, 'idle']);
        expect(whiff.struck).toEqual([]);
        const hit = run('shuwa', input, { side, gap: reach, ticks: 100 });
        expect(hit).toMatchObject({ damage, hits: 1, contacts: 1 });
        expect(hit.struck).toHaveLength(1);
        expect(hit.foreign).toEqual([]);
        const beyond = run('shuwa', input, {
          side,
          gap: reach + 15,
          ticks: 100,
        });
        expect(beyond.damage).toBe(0);
      }
    },
  );

  // In the air, as he falls past a standing RYUKO (pressed 26 ticks after
  // the jump): one hit each, then the held last frame until the landing.
  it.each([
    ['DIVING CHOP', 'punch', 182, 15],
    ['FLYING KICK', 'kick', 191, 12],
  ] as const)('plays %s in the air for %s', (_name, button, action, damage) => {
    const input = (t: number) => ({ jump: t === 0, [button]: t === 26 });
    for (const side of [0, 1]) {
      const air = run('shuwa', input, { side, ticks: 120 });
      expect(air.path.map(([, a]) => a)).toEqual([
        'takeoff',
        'jump',
        action,
        'land',
        'idle',
      ]);
      expect(air).toMatchObject({ damage, hits: 1, foreign: [] });
    }
  });

  // DIVING CHOP brings its own forward fall (the art ticket's reach table:
  // dive-2 reaches 72 source px and the dive adds about 30): from a neutral
  // jump, which has no travel of its own, it carries him 30 source px (45 web
  // px) forward while it strikes and lands when a plain jump does, so it
  // reaches RYUKO 200 web px away, which it could not without the lunge.
  it.each([0, 1])(
    'gives DIVING CHOP its forward fall from a neutral jump (side %i)',
    (side) => {
      const fall = (button?: 'punch') => {
        const { f, step } = duel('shuwa', side, 600);
        const x = f.x;
        let landed = 0;
        for (let t = 0; t < 120 && !landed; t++) {
          step({ jump: t === 0, ...(button && { [button]: t === 26 }) });
          if (playing(f) === 'land') landed = t;
        }
        return { travel: ((f.x - x) * f.facing) / 1.5, landed };
      };
      const jump = fall();
      const dive = fall('punch');
      expect(jump.travel).toBeCloseTo(0, 6);
      expect(dive.travel).toBeCloseTo(30, 1);
      expect(dive.landed).toBe(jump.landed);
      const reach = (gap: number) =>
        run('shuwa', (t) => ({ jump: t === 0, punch: t === 26 }), {
          side,
          gap,
          ticks: 120,
        }).damage;
      expect(reach(200)).toBe(15);
      expect(reach(215)).toBe(0);
    },
  );

  // The chains stay the cast's: a press while a standing punch or kick hits
  // or is blocked takes the next step, up to three, and G and H cross. His
  // steps take their own time: punch 2 at 27, punch 3 at 67 (FLYING RAM,
  // which on a hit drops out of its flight where it struck, 181+100),
  // kick 2 at 26, kick 3 at 65 (DROP KICK).
  it.each([0, 1])(
    'chains his own punches and kicks three steps on a hit (side %i)',
    (side) => {
      const presses =
        (button: 'punch' | 'kick', more = button) =>
        (t: number) =>
          t === 0 ? { [button]: true } : { [more]: [10, 50].includes(t) };
      expect(
        run('shuwa', presses('punch'), { side, ticks: 200 }),
      ).toMatchObject({
        path: [
          [0, RYUKO.punch],
          [9, RYUKO.punchHit],
          [27, RYUKO.punch2],
          [67, RYUKO.punch3],
          [98, '181+100'],
          [137, 'idle'],
        ],
        damage: 10 + 15 + 35,
        hits: 3,
        foreign: [],
      });
      expect(run('shuwa', presses('kick'), { side, ticks: 200 })).toMatchObject(
        {
          path: [
            [0, RYUKO.kick],
            [8, RYUKO.kickHit],
            [26, RYUKO.kick2],
            [65, RYUKO.kick3],
            [148, 'idle'],
          ],
          damage: 8 + 20 + 30,
          hits: 3,
          foreign: [],
        },
      );
      const crossed = run('shuwa', presses('kick', 'punch'), { side });
      expect(crossed.path.slice(0, 4).map(([, action]) => action)).toEqual([
        RYUKO.kick,
        RYUKO.kickHit,
        RYUKO.punch2,
        RYUKO.punch3,
      ]);
    },
  );

  it.each([0, 1])(
    'chains them on a block too, each step touching once (side %i)',
    (side) => {
      const guard = { guard: true };
      for (const button of ['punch', 'kick'] as const) {
        const blocked = run(
          'shuwa',
          (t) => ({ [button]: [0, 10, 50].includes(t) }),
          { side, ticks: 200, theirs: guard },
        );
        const steps =
          button === 'punch'
            ? [RYUKO.punch, RYUKO.punchHit, RYUKO.punch2, RYUKO.punch3]
            : [RYUKO.kick, RYUKO.kickHit, RYUKO.kick2, RYUKO.kick3];
        expect(blocked.path.map(([, action]) => action)).toEqual([
          ...steps,
          'idle',
        ]);
        expect(blocked).toMatchObject({ damage: 0, hits: 0, contacts: 3 });
      }
    },
  );

  // As RYUKO's: a connected punch or kick cancels into a skill once its
  // contact pause ends; a whiff takes it only when the attack is over.
  it.each([
    ['punch', 'axe', 226],
    ['kick', 'drill', 11278],
  ] as const)(
    'cancels a connected %s into his %s (%i)',
    (button, key, skill) => {
      const input = (t: number) => ({ [button]: t === 0, [key]: t === 12 });
      for (const side of [0, 1]) {
        const hit = run('shuwa', input, { side, ticks: 60 });
        const at = hit.path.find(([, action]) => action === skill)?.[0];
        expect(at).toBeLessThan(27);
        const whiff = run('shuwa', input, { side, gap: 400, ticks: 60 });
        expect(whiff.path).toContainEqual([27, skill]);
      }
    },
  );

  it('keeps none of the drawings his old punches and kicks showed', () => {
    const gone = [
      'p1-32',
      'p1-34',
      'p3-35',
      'p3-36',
      'p3-39',
      'p4-38',
      'p4-41',
      'p4-42',
      'ap-54',
      'ap-55',
      'ap-56',
      'cp-90',
      'cp-92',
      'cp-93',
      'k3-75',
      'k3-76',
      'k3-77',
      'k3-78',
      'k4-79',
      'k4-80',
      'k4-81',
      'k4-82',
      'k4-83',
    ];
    const game = 'art/shuwa/game';
    const anchors = JSON.parse(readFileSync(`${game}/anchors.json`, 'utf8'));
    const spec = readFileSync(`${game}/spec.json`, 'utf8');
    const drawings = readdirSync(`${game}/drawings`);
    for (const name of gone) {
      expect(anchors).not.toHaveProperty(name);
      expect(drawings).not.toContain(`${name}.png`);
      expect(spec).not.toContain(`"${name}"`);
    }
    // His held pose and the wind-up of ULTRA SLASH and SPECIUM stay.
    expect(drawings).toEqual(
      expect.arrayContaining(['p1-33.png', 'p3-10.png']),
    );
  });

  it('launches with Hit Up for 15 and chases on up held', () => {
    const chase = run('shuwa', (t) => ({ hitUp: t === 0, jump: t >= 2 }), {
      ticks: 60,
    });
    expect(chase).toMatchObject({
      path: [
        [0, RYUKO.hitUp],
        [16, RYUKO.hitUpRecover],
        [54, RYUKO.hitUpJump],
      ],
      damage: 15,
    });
  });

  it('catches with Chuck for 30', () => {
    const chuck = run('shuwa', (t) => ({ throw: t === 0 }), { gap: 80 });
    expect(chuck).toMatchObject({
      path: [
        [0, RYUKO.grab],
        [8, RYUKO.throw],
        [213, 'idle'],
      ],
      damage: 30,
    });
  });

  // SPECIUM RAY is her G BEAM (264), on her timeline, with her damage and
  // stock cost (1). ULTRA SLASH (226) is his own (HPA-1360, below), and so is
  // THREE MINUTES since HPA-1357, which no longer plays her beam (the giant,
  // below).
  it.each([['getterBeam', 'SPECIUM RAY', [264], 100, 2]] as const)(
    '%s plays %s on her frames, hitting RYUKO from three stocks',
    (key, _name, path, damage, stock) => {
      const input = (t: number) => ({ [key]: t === 2 });
      const his = run('shuwa', input, { gap: 200 });
      expect(his.path.slice(1, -1).map(([, action]) => action)).toEqual(path);
      expect(his).toMatchObject({ damage, stock, foreign: [] });
      expect(his).toEqual(run('ryuko', input, { gap: 200 }));
    },
  );

  // Her low-life form, which his script keeps (op 0x11, PC of 264), its
  // mark moved from her 153 of 510 to his 144 of 480: 30%.
  it.each([
    ['getterBeam', 'SPECIUM RAY', 'G BEAM EVIL', 200, 264, [278], 120],
  ] as const)(
    '%s turns %s into her %s at 144 life or less, his drawings throughout',
    (key, _name, _form, gap, normal, path, damage) => {
      const input = (t: number) => ({ [key]: t === 2 });
      const low = run('shuwa', input, { gap, hp: 144 });
      expect(low.path.slice(1).map(([, action]) => action)).toEqual([
        ...path,
        'idle',
      ]);
      expect(low).toMatchObject({ damage, foreign: [] });
      expect(firstMove(run('shuwa', input, { gap, hp: 145 }).path)).toBe(
        normal,
      );
    },
  );

  // The ticket's inputs pressed in full from idle, facing either way:
  // SPECIUM RAY's and THREE MINUTES' end in a bare G or K, but the scan
  // takes the first entry that matches.
  it.each([
    ['d b b+P', 'ULTRA SLASH', 200, 226],
    ['d b d b b+K', 'FLASH BEAM', 200, 16000],
    ['d f d f f+P', 'SPECIUM RAY', 200, 264],
    ['d f d f f+K', 'THREE MINUTES', 200, 292],
    ['d f f+P', 'SPECIUM', 200, 231],
    ['f d df df+P', 'SHUWATCH', 200, 11278],
    ['d f f+K', 'ULTRA CATCH', 200, 16010],
    ['d n d d+P', 'RECHARGE', 200, 13229],
    ['f d b f f+P', 'GIANT STEP', 250, 14347],
  ] as const)('enters %s as %s', (text, _name, gap, action) => {
    for (const side of [0, 1]) {
      const { path } = run('shuwa', motion(text, side), {
        side,
        gap,
        ticks: 30,
      });
      expect(firstMove(path)).toBe(action);
    }
  });

  it("matches ZOMA's G Beam hit timing, base damage and recovery", () => {
    const at = { gap: 400, ticks: 200 };
    const zoma = run('zoma', motion('d f d f f+K'), at);
    const shuwa = run('shuwa', motion('d b d b b+K'), at);
    expect(zoma.damage).toBe(60);
    expect(shuwa.damage).toBe(zoma.damage);
    expect(shuwa.struck).toEqual(zoma.struck);
    expect(shuwa.path.at(-1)).toEqual(zoma.path.at(-1));
  });

  it.each([
    [null, 20, 169],
    [800, 26, 980],
    [1200, 16, 1200],
  ] as const)(
    'fires FLASH BEAM with zero stock at clock %s',
    (clock, damage, after) => {
      for (const side of [0, 1]) {
        const { f, other, step } = duel('shuwa', side, 600);
        f.stock = 0;
        f.clock = clock;
        const keys = motion('d b d b b+K', side);
        const hits = [];
        for (let t = 0; t < 180; t++) {
          const before = other.hp;
          step(keys(t));
          if (before !== other.hp) hits.push(before - other.hp);
        }
        expect(hits).toEqual([damage, damage, damage]);
        expect(playing(f)).toBe('idle');
        expect(f.clock).toBe(after);
      }
    },
  );

  it('allows guarding each FLASH BEAM pulse and taking only chip damage', () => {
    const guard = run('shuwa', motion('d b d b b+K'), {
      gap: 500,
      ticks: 180,
      theirs: { right: true },
    });
    expect(guard.struck).toHaveLength(3);
    expect(guard.damage).toBe(12);
  });

  // HPA-1356 took out SWING (←↓→H) and ULTRA SWING (→↓←→↓←G), RYUKO's
  // grabs: their full motions do nothing, near or far, though they end in
  // ULTRA CATCH's ↓→H and ULTRA SLASH's ↓←G, which still play on their own. RYUKO keeps
  // her DST on that motion, and her DST and CGA keys do nothing for him.
  // The third presses H once he stands again: used up, the held H plays no
  // kick on the next tick either.
  it.each([
    ['b d f f+K', 'd f f+K', 'ULTRA CATCH', 16010],
    ['f d b f d b b+P', 'd b b+P', 'ULTRA SLASH', 226],
    ['b d f n n n n f+K', 'd f f+K', 'ULTRA CATCH', 16010],
  ] as const)(
    'does nothing for %s, yet %s still plays %s',
    (removed, inner, _name, action) => {
      for (const side of [0, 1])
        for (const gap of [130, 400]) {
          const at = { side, gap, ticks: 60 };
          expect(firstMove(run('shuwa', motion(removed, side), at).path)).toBe(
            undefined,
          );
          expect(firstMove(run('shuwa', motion(inner, side), at).path)).toBe(
            action,
          );
        }
    },
  );

  it("leaves RYUKO's DST on ←↓→H; his DST and CGA keys do nothing", () => {
    for (const side of [0, 1])
      expect(
        firstMove(
          run('ryuko', motion('b d f f+K', side), { side, ticks: 30 }).path,
        ),
      ).toBe(214);
    for (const key of ['dst', 'changeAttack'] as const)
      expect(
        run('shuwa', (t) => ({ [key]: t === 2 }), { ticks: 30 }).path,
      ).toEqual([[0, 'idle']]);
  });

  // His keys for the new moves: DRILL's for SHUWATCH, MUSASHI's for GIANT
  // STEP (a stock), IORI's (F) for ULTRA CATCH and EX's (E) for RECHARGE.
  it.each([
    ['drill', 'SHUWATCH', 11278, 3],
    ['musashi', 'GIANT STEP', 14347, 2],
    ['iori', 'ULTRA CATCH', 16010, 3],
    ['ex', 'RECHARGE', 13229, 3],
  ] as const)('enters %s as %s', (key, _name, action, stock) => {
    const his = run('shuwa', (t) => ({ [key]: t === 2 }), {
      gap: 250,
      ticks: 300,
    });
    expect(firstMove(his.path)).toBe(action);
    expect(his).toMatchObject({ stock, foreign: [] });
  });

  // REMU's GOLD HAND dove about 536 px on a diagonal, past the opponent;
  // spec.json's patches make it a rise and a straight stamp about 250 px
  // ahead, its box at the sole, for 100 (export_authored graft patch).
  it('stamps with GIANT STEP ahead of him for 100, never past RYUKO', () => {
    for (const side of [0, 1])
      for (const [gap, damage] of [
        [120, 100],
        [250, 100],
        [360, 100],
        [480, 0],
      ] as const) {
        const { f, other, step } = duel('shuwa', side, gap);
        const start = f.x;
        let passed = false;
        for (let t = 0; t < 300; t++) {
          step({ musashi: t === 2 });
          passed ||= (other.x - f.x) * f.facing < 0;
        }
        expect([LIFE - other.hp, f.stock, passed]).toEqual([damage, 2, false]);
        // A miss lands him about 250 px ahead.
        if (!damage) expect((f.x - start) * f.facing).toBeGreaterThan(200);
      }
  });

  it("rises with SHUWATCH from a jump too (DoraEmon's Sky Rise 280)", () => {
    const { path } = run('shuwa', (t) => ({ jump: t === 0, drill: t === 20 }), {
      ticks: 200,
    });
    expect(path.map(([, action]) => action)).toEqual([
      'takeoff',
      'jump',
      11280,
      'land',
      'turn',
      'idle',
    ]);
  });

  it.each([0, 1])(
    'lifts a guarding opponent and slams once on side %i',
    (side) => {
      const { f, other, step } = duel('shuwa', side, 230);
      f.stock = 0;
      for (let t = 0; t < 240; t++) {
        step({ iori: t === 0 }, { guard: true });
        if (t === 15) expect(playing(f)).toBe(16011);
        if (t === 29) {
          expect(other.held?.pose).toBe(5);
          expect(other.y).toBe(-400.5);
        }
        if (t === 52) expect(other.hp).toBe(LIFE);
        if (t === 53) expect(other.hp).toBe(LIFE - 40);
        if (t === 55) expect(other.action).toBe('slamBounce');
        if (t === 83) expect(playing(f)).toBe('idle');
      }
      expect([playing(f), other.held, other.hp, f.stock, f.clock]).toEqual([
        'idle',
        null,
        LIFE - 40,
        0,
        239,
      ]);
    },
  );

  it.each([
    ['toppa', 26],
    ['chung', 42],
    ['ryuko', 0],
  ] as const)('rests %s on his hands throughout ULTRA CATCH', (who, drop) => {
    for (const side of [0, 1]) {
      const { other, step } = duel('shuwa', side, 230, who);
      for (let t = 0; t <= 55; t++) {
        step({ iori: t === 0 });
        const pose = fighterPose(other);
        const offset = t >= 26 && t < 49 ? drop : 0;
        expect(drawnPose(other, pose).dy).toBe(pose.dy + offset);
      }
      expect(other.action).toBe('slamBounce');
    }
  });

  it('reaches past Chuck but leaves a missed catch open for 34 ticks', () => {
    const grab = (t: number) => ({ iori: t === 0 });
    expect(
      run('shuwa', grab, {
        gap: 270,
        ticks: 100,
        theirs: { guard: true, crouch: true },
      }).damage,
    ).toBe(40);
    expect(run('shuwa', grab, { gap: 280, ticks: 100 })).toMatchObject({
      path: [
        [0, 16010],
        [52, 'idle'],
      ],
      damage: 0,
    });
    expect(
      run('shuwa', (t) => ({ throw: t === 0 }), { gap: 270, ticks: 100 })
        .damage,
    ).toBe(0);
  });

  it('loses the reach to a faster jab', () => {
    const { f, other, step } = duel('shuwa', 0, 150);
    for (let t = 0; t < 100; t++) step({ iori: t === 0 }, { punch: t === 0 });
    expect(f.hp).toBeLessThan(480);
    expect([other.hp, other.held, playing(f)]).toEqual([LIFE, null, 'idle']);
  });

  it('misses a jumper and recovers without reflecting an incoming axe', () => {
    for (const theirs of [{ jump: true }, { axe: true }]) {
      const { f, other, step } = duel('shuwa', 0, theirs.jump ? 150 : 460);
      for (let t = 0; t < 200; t++)
        step({ iori: t === 0 }, t === 0 ? theirs : {});
      expect([playing(f), other.hp]).toEqual(['idle', LIFE]);
      if (theirs.axe) expect(f.hp).toBeLessThan(480);
    }
  });

  // Her intros' op 0x16s jump to Chage Character (37) while down is held,
  // which sets variable 0 to 10, her EX mode; his export cuts them
  // (cutInputs). Vs. CPU's intro (30 into 32) and VS single's (30 + 9 into
  // 33), against RYUKO's.
  it.each([false, true])(
    'never enters EX mode, down held through the intro (VS single %s)',
    (vs) => {
      for (const who of ['shuwa', 'ryuko'] as const) {
        const match = new Match('cpu', true, 0, [who, 'ryuko'], 'court', vs);
        const f = match.fighters[0];
        const path = new Set<unknown>();
        for (let t = 0; t < 700; t++) {
          match.step({ crouch: true });
          path.add(playing(f));
        }
        const ex = who === 'ryuko';
        expect(path.has(vs ? 33 : 32)).toBe(true);
        expect([path.has(37), f.variables[0] ?? 0, exMode(f)]).toEqual([
          ex,
          ex ? 10 : 0,
          ex,
        ]);
      }
    },
  );

  it('counters a blocked punch with Hit Up, spending a stock (174)', () => {
    // As match.test's recovered guard counter: punch 1 blocked at tick 7,
    // block 149's age-8 check reading the press at tick 19.
    const match = new Match('practice', false, 0, ['ryuko', 'shuwa']);
    const [f, target] = match.fighters;
    target.x = f.x + 130;
    target.stock = 1;
    const seen = new Set<string>();
    for (let tick = 0; tick < 120; tick++) {
      match.step(
        { punch: tick === 0 },
        { guard: tick <= 7, hitUp: tick === 19 },
      );
      seen.add(named(target));
      if (named(target) === 'counterHit' && !seen.has('start'))
        seen.add('start').add(`at ${tick}`);
    }
    expect(seen.has('at 26')).toBe(true);
    expect(target).toMatchObject({ stock: 0, power: 4, hits: 1 });
    expect(f.hp).toBe(LIFE - 12);
  });

  it('plays Vs. CPU rounds from his CPU table, never a move he lacks', () => {
    // RYUKO's moves his new entries replaced: MUSASHI (GIANT STEP), DRILL
    // (SHUWATCH), IORI and CPU IORI (ULTRA CATCH) and EX (RECHARGE); and the
    // grabs he lost (HPA-1356), DST (214, 220 far) and CGA (319).
    const lacks = [
      RYUKO.dst,
      220,
      RYUKO.changeAttack,
      RYUKO.musashi,
      RYUKO.blackRush,
      RYUKO.drill,
      RYUKO.airDrill,
      RYUKO.iori,
      RYUKO.exChange,
      RYUKO.cpuIori,
    ];
    const moves = new Set<unknown>();
    // Seeds whose rounds reach every move of his table: ULTRA SLASH from
    // mid range (200 to 450), SPECIUM from far (400 to 700).
    for (const seed of [6, 12, 17, 5]) {
      const match = new Match('cpu', false, seed, ['ryuko', 'shuwa']);
      const shuwa: Fighter = match.fighters[1];
      for (let t = 0; t < 8000 && !match.resultReady; t++) {
        match.step({});
        if (shuwa.action === 'script') moves.add(shuwa.branch);
      }
      expect(match.resultReady).toBe(true);
    }
    expect([...moves]).toEqual(
      expect.arrayContaining([
        RYUKO.axeThrow,
        RYUKO.hitUp,
        // SPECIUM, SHUWATCH and ULTRA CATCH. GIANT STEP (14347), a
        // rare entry, has a test of its own below.
        RYUKO.exFire,
        11278,
        16010,
        16011,
        13229,
        16000,
      ]),
    );
    expect(lacks.filter((action) => moves.has(action))).toEqual([]);
  });

  it('stamps with GIANT STEP from mid range for one stock, and never without it (SCWU-81)', () => {
    // His GIANT STEP entry alone, against RYUKO standing 230 source pixels
    // away, the far end of its range.
    const rows = CPU_TABLES.shuwa.filter((e) => e.steps[0].command === 3);
    expect(rows).toEqual([
      {
        flags: 0,
        probability: 12,
        min: 60,
        max: 230,
        steps: [{ direction: 0, command: 3, duration: 1 }],
        stocks: 1,
      },
    ]);
    const run = (stock: number) => {
      const match = new Match('cpu', false, 1, ['ryuko', 'shuwa']);
      match.cpu = new CpuVM(rows, CPU_LEVEL, 1, CPU_CONTROLS.shuwa);
      const [ryuko, shuwa] = match.fighters;
      while (match.roundTicks <= match.fightTick) match.step({});
      ryuko.x = shuwa.x - 345;
      shuwa.stock = stock;
      const played = new Set<unknown>();
      for (let t = 0; t < 2000 && !played.has(14347); t++) {
        match.step({});
        played.add(playing(shuwa));
      }
      return { played, stock: shuwa.stock };
    };
    const paid = run(1);
    expect([paid.played.has(14347), paid.stock]).toEqual([true, 0]);
    const broke = run(0);
    expect([broke.played.has(14347), broke.played.has(251)]).toEqual([
      false,
      false,
    ]);
  });

  it('never presses THREE MINUTES below three stocks (no NO SUPER), and still fires SPECIUM RAY from fewer (HPA-1114)', () => {
    // The CPU's entries for THREE MINUTES (three stocks) wait until he holds
    // three, so a press never plays NO SUPER (251); SPECIUM RAY (263 to 265, by its
    // form) costs one and goes when he has it. Seeded rounds with his stocks
    // held at two: the giant never starts, the beam does.
    const played = new Set<unknown>();
    for (const seed of [3, 5, 10, 13]) {
      const match = new Match('cpu', false, seed, ['ryuko', 'shuwa']);
      const shuwa: Fighter = match.fighters[1];
      shuwa.stock = 2;
      for (let t = 0; t < 8000 && !match.resultReady; t++) {
        shuwa.stock = Math.min(shuwa.stock, 2);
        match.step({});
        played.add(playing(shuwa));
      }
    }
    expect(played.has(292)).toBe(false);
    // A THREE MINUTES press without three stocks plays 251 (the refused
    // super, NO SUPER) on its first tick, so 292 alone shows nothing either
    // way: without the gate his CPU presses it and 251 plays.
    expect(played.has(251)).toBe(false);
    expect([263, 264, 265].some((action) => played.has(action))).toBe(true);
  });
});

// HPA-1114: the kick chain connects wherever BOOT does. BOOT slides a
// standing victim back about 84 pixels as it hits, which put them out of
// KNEE LIFT's reach from about 150 pixels out and left DROP KICK (the chain's
// next press) no hit to follow: 8 and 30 where the chain was meant to deal 8,
// 20 and 30. The knee steps in from its first tick now. The punch chain, whose
// jab pushes less, was whole all along and is as it was.
describe("SHUWA's kick chain (HPA-1114)", () => {
  // The chain mashed from `gap` away, the button pressed three ticks in every
  // ten, as a player taps through a chain: the damage of each hit, the ticks
  // he stood past the opponent (on the side he is not facing), which the
  // knee's long step must never bring about, and how near he came to them
  // (anchor to anchor, along his facing). `corner` carries the pair to the
  // stage's end behind the opponent first, so they cannot slide back from the
  // blows.
  function mash(
    button: 'punch' | 'kick',
    gap: number,
    { side = 0, theirs = {} as Input, corner = false } = {},
  ) {
    const { match, f, other, step } = duel('shuwa', side, gap);
    if (corner)
      // In stages, as the view pans to the pair (as "his front leg" does):
      // the opponent ends at the stage's end, 75 from the left or the right.
      for (const far of [1000, 1300, 1600, match.stageWidth * ART_SCALE - 75]) {
        other.x = side ? match.stageWidth * ART_SCALE - far : far;
        f.x = other.x - gap * f.facing;
        for (let t = 0; t < 60; t++) step();
      }
    const dealt: number[] = [];
    const crossed: number[] = [];
    let nearest = Infinity;
    let hp = other.hp;
    for (let t = 0; t < 260; t++) {
      step({ [button]: t % 10 < 3 }, theirs);
      if (other.hp < hp) dealt.push(hp - other.hp);
      hp = other.hp;
      if (Math.sign(other.x - f.x) !== f.facing) crossed.push(t);
      nearest = Math.min(nearest, (other.x - f.x) * f.facing);
    }
    return { dealt, crossed, nearest, other, match };
  }
  const chain = (...args: Parameters<typeof mash>) => mash(...args).dealt;

  it('lands BOOT, KNEE LIFT and DROP KICK, 8, 20 and 30, wherever BOOT hits a standing opponent', () => {
    // From close in to BOOT's farthest reach (278 pixels: at 280 it misses,
    // below), from either side.
    for (const side of [0, 1])
      for (const gap of [100, 120, 150, 170, 190, 210, 230, 250, 270, 278]) {
        const { dealt, crossed } = mash('kick', gap, { side });
        expect(dealt, `side ${side}, gap ${gap}`).toEqual([8, 20, 30]);
        // ... and he is never past them for it, on any tick of the chain.
        expect(crossed, `side ${side}, gap ${gap}`).toEqual([]);
      }
  });

  it('does not step through an opponent backed into the corner: the chain lands and he stays on his side', () => {
    // The knee steps in 161 source pixels (241 arena) from its first tick,
    // and a victim with nowhere to slide to cannot give way to it: the body
    // boxes' push has to stop it short of them. Gaps as the others here
    // (arena pixels, set before the pair settles: the closest are pushed a
    // little apart by their bodies), the opponent at the stage's end
    // either side, the sign of who is in front checked on every tick. The
    // push holds him out at any step, so the sign alone cannot fail; how near
    // he comes can: 87 pixels at the nearest in the chain, and a step far
    // past the ticket's presses him into them (43 to 46 at 2.6 times the speed).
    // 80 is a tripwire under today's 87, not a physical limit: a faster knee
    // (vx 1600, 77) trips it.
    for (const side of [0, 1])
      for (const gap of [60, 150, 250, 278]) {
        const { dealt, crossed, nearest, other, match } = mash('kick', gap, {
          side,
          corner: true,
        });
        const name = `side ${side}, gap ${gap}`;
        expect(other.x, name).toBe(
          side ? 75 : (match.stageWidth - 50) * ART_SCALE,
        );
        expect(dealt, name).toEqual([8, 20, 30]);
        expect(crossed, name).toEqual([]);
        expect(nearest, name).toBeGreaterThan(80);
      }
  });

  it('has no chain to land past BOOT: out of its reach the whole chain misses', () => {
    for (const gap of [280, 300])
      expect(chain('kick', gap), `gap ${gap}`).toEqual([]);
  });

  it('follows a crouching opponent too, as far as BOOT reaches them', () => {
    for (const gap of [100, 150, 200, 250, 269])
      expect(
        chain('kick', gap, { theirs: { crouch: true } }),
        `gap ${gap}`,
      ).toEqual([8, 20, 30]);
  });

  it("leaves the punch chain as it was: 10, 15 and 35 from close in to the jab's reach", () => {
    for (const side of [0, 1])
      for (const gap of [100, 140, 180, 220, 260, 280])
        expect(
          chain('punch', gap, { side }),
          `side ${side}, gap ${gap}`,
        ).toEqual([10, 15, 35]);
  });

  it("leaves RYUKO's own kick chain as hers: it still drops out where BOOT's does not", () => {
    const hers = (gap: number) => {
      const { other, step } = duel('ryuko', 0, gap);
      const dealt: number[] = [];
      let hp = other.hp;
      for (let t = 0; t < 260; t++) {
        step({ kick: t % 10 < 3 });
        if (other.hp < hp) dealt.push(hp - other.hp);
        hp = other.hp;
      }
      return dealt;
    };
    // Her kicks 8, 20 and eight hits of 4 close in, then 8 and the eight.
    expect(hers(150)).toEqual([8, 20, 4, 4, 4, 4, 4, 4, 4, 4]);
    expect(hers(260)).toEqual([8, 4, 4, 4, 4, 4, 4, 4, 4]);
  });

  it('steps in about 161 source pixels from its first tick, to reach the farthest BOOT hit', () => {
    // The chain itself, from BOOT's farthest hit (278), so the knee is
    // entered in a step as play enters it and moves on that first tick.
    // The step is 14 ticks of 11.5 pixels (ticks 0 to 13), stopped at tick
    // 14: it was 10 ticks of 6, from tick 4, 60. RYUKO slides out of its way
    // until the knee meets her.
    const { f, other, step } = duel('shuwa', 1, 278);
    const path: number[] = [];
    const dealt: number[] = [];
    let x = f.x;
    let hp = other.hp;
    for (let t = 0; t < 120; t++) {
      const before = f.x;
      const was = playing(f);
      step({ kick: t % 10 < 3 });
      if (other.hp < hp) dealt.push(hp - other.hp);
      hp = other.hp;
      if (playing(f) !== RYUKO.kick2) continue;
      if (was !== RYUKO.kick2) x = before;
      if (path.length < 16) path.push(((f.x - x) / 1.5) * f.facing);
    }
    expect(dealt).toEqual([8, 20, 30]);
    expect(path[0]).toBeCloseTo(11.5, 1);
    expect(path[12]).toBeCloseTo(149.5, 0);
    expect(path[13]).toBeCloseTo(161, 0);
    expect(path[15]).toBe(path[13]);
    // His body to the knee: the box's numbers are the ticket's, unchanged.
    const box = script(RYUKO.kick2, 'shuwa').events.find(
      (e) => e.op === 'box' && e.w,
    );
    expect(box).toMatchObject({ x: 22, y: -100, w: 26, h: 30, damage: 20 });
  });
});

// HPA-1360: ULTRA SLASH (↓←G) is his own move (moves.json 226, 227 and
// 227+100), in place of RING, RYUKO's Spinning Axe. It sends a saw ring that
// drifts at chest height, slower than any shot of the cast; whatever it meets
// takes five hits of 6, each to be guarded, and a miss fades about two thirds
// of the screen out. The ring has a slot of its own (1), so one is out at a
// time and SPECIUM's (6) stays free.
describe('ULTRA SLASH (HPA-1360)', () => {
  // SHUWA presses `mine` with `opponent` (RYUKO) `gap` away pressing
  // `theirs`: the ring's x each tick it is out, the ticks the opponent lost
  // life (a guard's chip too), their x on each, what they played, the most
  // rings out at once, the ticks SHUWA stood stopped and the first tick he
  // stood idle again.
  function slash(
    theirs: (t: number) => Input = () => ({}),
    {
      gap = 250,
      ticks = 300,
      mine = (t: number): Input => ({ axe: t === 2 }),
      opponent = 'ryuko' as Who,
    } = {},
  ) {
    const { match, f, other } = duel('shuwa', 0, gap, opponent);
    const ring: number[] = [];
    const struck: number[] = [];
    const at: number[] = [];
    const path: unknown[] = [];
    let [rings, stopped, free] = [0, 0, -1];
    for (let t = 0; t < ticks; t++) {
      const hp = other.hp;
      match.step(mine(t), theirs(t));
      if (f.hitStop) stopped++;
      if (free < 0 && t > 2 && playing(f) === 'idle') free = t;
      const out = objects(match, 227, 0);
      rings = Math.max(rings, out.length);
      if (out.length) ring.push(out[0].x);
      if (other.hp !== hp) {
        struck.push(t);
        at.push(other.x);
      }
      if (path.at(-1) !== playing(other)) path.push(playing(other));
    }
    return { match, f, ring, struck, at, path, rings, stopped, free };
  }

  it('drifts slower than any shot of the cast, under a quarter of her axe', () => {
    // 200 a tick in the source's hundredths: 2 px, 3 on the web stage.
    const { ring } = slash(() => ({}), { gap: 900 });
    for (let t = 1; t < ring.length - 1; t++)
      expect(ring[t] - ring[t - 1]).toBeCloseTo(2.998, 3);
    // Their op 0x01 speeds: RYUKO's Spinning Axe, then Z-MEGA's Fire BALL,
    // RARIO's HADO, SAKUYA's FIRE, ZOMA's sun ball, Giant's base ball,
    // SAKUYA's LOW FIRE and OGI's FIRE K, a shell that bounces along.
    const speed = (who: Who, key: number) =>
      script(key, who).events.find((e) => e.op === 'motion' && e.vx)!;
    expect(speed('shuwa', 227)).toMatchObject({ vx: 200 });
    expect(speed('ryuko', 227)).toMatchObject({ vx: 900 });
    for (const [who, key] of [
      ['zmega', 202],
      ['rario', 164],
      ['sakuya', 261],
      ['zoma', 272],
      ['giant', 249],
      ['sakuya', 269],
      ['ogi', 235],
    ] as const)
      expect(
        (speed(who, key) as { vx: number }).vx,
        `${who} ${key}`,
      ).toBeGreaterThan(200);
  });

  // HPA-1050: the ring is a shot like any other. One run reads it from the
  // spawn at age −1 (entry 0, before its first motion tick) and each tick
  // after — an entry only exists while the ring is in match.effects — with
  // whether it still carries its box.
  //
  // The round start pins the pair at most 810 apart, which puts RYUKO
  // inside the ×1.5 ring's pass at ~tick 150, so she jumps over it, as 'is
  // cleared by a jump over it' does: airborne from tick 132 past the fade
  // at 191, every run unhit, and each fades on its own 177 ticks.
  function ringRun(wind: Wind | undefined) {
    const { match, step } = duel('shuwa', 0, 900);
    if (wind) match.wind = { ...wind };
    step({}, {});
    step({ axe: true }, {});
    const ring: { x: number; boxed: boolean }[] = [];
    for (let t = 0; t < 220; t++) {
      step({}, { jump: t === 131 });
      const r = objects(match, 227, 0)[0];
      if (r)
        ring.push({
          x: r.x,
          boxed: r.box !== null || r.boxes.some((b) => b != null),
        });
    }
    return ring;
  }

  it('rides a normal wind, 1.5× its step downwind and 0.5× into it, from its spawn', () => {
    const off = ringRun(undefined);
    const step = off[1].x - off[0].x;
    expect(step).toBeCloseTo(2.998, 3);
    expect(off).toHaveLength(177);
    // Its bare motion: the same step every tick, nothing in the way.
    for (let t = 1; t < off.length; t++)
      expect(off[t].x - off[t - 1].x).toBeCloseTo(step, 3);
    for (const [dir, share] of [
      [1, 1.5],
      [-1, 0.5],
    ] as const) {
      const xs = ringRun({ dir, gale: false });
      expect(xs).toHaveLength(off.length);
      // The spawn itself, before any motion, is where it was.
      expect(xs[0].x).toBe(off[0].x);
      for (let t = 1; t < xs.length; t++)
        // While the ring carries its box the wind carries it at its share;
        // once the script clears the box at age 168 it is spent, and the
        // rule leaves it to its bare motion.
        expect(xs[t].x - xs[t - 1].x).toBeCloseTo(
          xs[t].boxed ? step * share : step,
          3,
        );
    }
  });

  it('holds still through a super’s freeze in a gale, and rides on at ×2 once it ends', () => {
    const bare = ringRun(undefined)[1].x - ringRun(undefined)[0].x;
    const { match } = duel('shuwa', 0, 1200);
    match.wind = { dir: 1, gale: true };
    const ring = () => objects(match, 227, 0)[0];
    match.step({}, {});
    match.step({ axe: true }, {});
    for (let t = 0; t < 20 && !ring(); t++) match.step({}, {});
    for (let t = 0; t < 20; t++) match.step({}, {});
    expect(ring()).toBeDefined();
    const held = ring()!.x;
    // The freeze a super's global 6 drives: the held ring keeps its place
    // exactly — a held shot has no box and no motion for the wind to push.
    match.freeze = 20;
    while (match.freeze) {
      match.step({}, {});
      expect(ring()!.x).toBe(held);
    }
    // From where it held it rides on at the gale's ×2.
    const after = ring()!.x;
    match.step({}, {});
    expect(ring()!.x - after).toBeCloseTo(bare * 2, 3);
  });

  it('stalls, falls and is taken by the floor in a headwind gale', () => {
    const up = (ringRun(undefined)[1].x - ringRun(undefined)[0].x) / 2;
    const { match } = duel('shuwa', 0, 1200);
    match.wind = { dir: -1, gale: true };
    match.step({}, {});
    match.step({ axe: true }, {});
    let ring: Effect | undefined;
    let spawnX = NaN;
    const xs: number[] = [];
    const ys: number[] = [];
    const falls: number[] = [];
    // Its own motion too (the ring flies flat, so none): the floor crossing
    // is the object's vy and gravity plus the wind fall's.
    const owns: number[] = [];
    const out: boolean[] = [];
    for (let t = 0; t < 220; t++) {
      match.step({}, {});
      if (!ring) {
        ring = objects(match, 227, 0)[0];
        if (ring) spawnX = ring.x; // age −1
        continue;
      }
      const here = match.effects.includes(ring);
      out.push(here);
      if (!here) continue;
      xs.push(ring.x);
      ys.push(ring.y);
      falls.push(ring.wind?.fall ?? 0);
      owns.push(ring.vy + ring.gravity);
    }
    expect(spawnX).not.toBeNaN();
    // Into the wind it gains the same half-step every tick — still her way,
    // slowed — until its travel passes WIND.stall; that tick's step is the
    // stall's, and x stops once 150 px (to the tick's overshoot) from the
    // spawn, never gaining again. The stall takes hold on that very tick:
    // the fall starts on it, so the removal comes one tick sooner than a
    // next-tick stall would have it.
    const n = Math.ceil(WIND.stall / up);
    expect(xs.length).toBeGreaterThan(n);
    for (let t = 0; t < n; t++) {
      const before = t ? xs[t - 1] : spawnX;
      expect(xs[t] - before).toBeCloseTo(up, 3);
    }
    expect(xs[n - 1]).toBeCloseTo(spawnX + n * up, 3);
    for (let t = n; t < xs.length; t++) expect(xs[t]).toBe(xs[t - 1]);
    // The same ring object — not just some clip 227 — still in
    // match.effects every tick up to the one before its removal, and gone
    // on that very next tick.
    const last = out.lastIndexOf(true);
    expect(last).toBeGreaterThan(n);
    expect(out.indexOf(false)).toBe(last + 1);
    // It falls the while — the wind's fall growing every stalled tick —
    // short of the floor every tick it is still out, and its last observed
    // y is still above the floor with the very next step (its own vy and
    // gravity plus its own fall and WIND.fall, the rule's own arithmetic:
    // moveObjects moves it, then the rule) carrying it past 0: the removal
    // is the floor's, at the crossing.
    const lastY = ys.at(-1)!;
    expect(lastY).toBeLessThan(0);
    expect(
      lastY + (owns.at(-1)! + (falls.at(-1)! + WIND.fall)),
    ).toBeGreaterThanOrEqual(0);
    for (const y of ys.slice(n - 1)) expect(y).toBeLessThan(0);
    // The fall starts on the threshold tick itself (n − 1, the last
    // half-step's): WIND.fall on it, WIND.fall × (t − n + 2) on stalled
    // tick t. The ring flies flat, so each y step is exactly that fall —
    // a hover, or any other step, fails here.
    for (let t = n - 1; t < falls.length; t++)
      expect(falls[t]).toBeCloseTo(WIND.fall * (t - n + 2), 3);
    for (let t = n - 1; t < ys.length; t++)
      expect(ys[t] - ys[t - 1]).toBeCloseTo(WIND.fall * (t - n + 2), 3);
  });

  it('a super’s freeze holds a falling stalled ring still, and it falls on from there', () => {
    const { match } = duel('shuwa', 0, 1200);
    match.wind = { dir: -1, gale: true };
    const ring = () => objects(match, 227, 0)[0];
    match.step({}, {});
    match.step({ axe: true }, {});
    for (let t = 0; t < 20 && !ring(); t++) match.step({}, {});
    // Bounded, so a rule that never stalls fails here instead of hanging
    // the worker.
    for (let t = 0; t < 220 && !ring()?.wind?.stalled; t++) match.step({}, {});
    expect(ring()?.wind?.stalled).toBe(true);
    const held = ring()!;
    // A few ticks of fall first, so the freeze holds a real fall.
    for (let t = 0; t < 5; t++) match.step({}, {});
    const falling = [held.x, held.y];
    expect(held.wind!.fall).toBeGreaterThan(0);
    match.freeze = 20;
    while (match.freeze) {
      match.step({}, {});
      expect([held.x, held.y]).toEqual(falling);
    }
    // The fall resumes from where it held, and the floor takes it.
    match.step({}, {});
    expect(held.y).toBeGreaterThan(falling[1]);
    expect(held.wind!.fall).toBeGreaterThan(0);
    // Bounded too, so a rule that never drops it fails here instead of
    // hanging: the object match.effects loses is this ring, gone the very
    // tick its fall crosses the floor.
    let gone = -1;
    for (let t = 0; t < 120 && gone < 0; t++) {
      match.step({}, {});
      if (!match.effects.includes(held)) gone = t;
    }
    expect(gone).toBeGreaterThan(0);
    expect(objects(match, 227, 0)).toEqual([]);
  });

  it('grinds five hits of 6 into a standing RYUKO, 30 in all', () => {
    for (const gap of [150, 250, 450]) {
      const { struck, match } = slash(() => ({}), { gap });
      expect(struck, `${gap}`).toHaveLength(5);
      // Its first hit, then one a turn of the ring: the grind strikes at its
      // ages 12, 24, 36 and 48, and its age 0 is the tick after contact.
      expect(struck.slice(1).map((t, i) => t - struck[i])).toEqual([
        13, 12, 12, 12,
      ]);
      expect(LIFE - match.fighters[1].hp).toBe(30);
      expect(objects(match, 227, 0)).toEqual([]);
    }
  });

  it('holds a guarding RYUKO in place: every hit guarded, for chip only', () => {
    const hit = slash();
    for (const crouch of [false, true]) {
      const { struck, at, path, match, stopped, free } = slash(() => ({
        guard: true,
        crouch,
      }));
      // Chip: 20% of 6 a hit, each guarded in place.
      expect(struck).toHaveLength(5);
      expect(LIFE - match.fighters[1].hp).toBe(5);
      expect(new Set(at).size).toBe(1);
      // She guards the five in one time-stop guard (168, crouching 170),
      // which stops no one: a block stop (159, 161) stopped SHUWA 10 ticks
      // a hit, wherever he was, so he could not walk in behind the ring.
      expect(path).toEqual(
        crouch
          ? ['crouchGuard', 'crouchTimeStopGuard', 'crouchGuard']
          : ['guard', 'timeStopGuard', 'guard'],
      );
      expect(stopped).toBe(0);
      expect(free).toBe(hit.free);
    }
  });

  it('is cleared by a jump over it', () => {
    // RYUKO 350 away jumps forward as it comes: it passes under her.
    const toward = (t: number): Input => ({
      jump: t === 20,
      left: t >= 20 && t < 23,
    });
    const { struck, path, ring } = slash(toward, { gap: 350 });
    expect(path).toEqual(expect.arrayContaining(['jump', 'land']));
    expect(struck).toEqual([]);
    // It flew on to its end.
    expect(ring.length).toBeGreaterThan(170);
  });

  it('fades about two thirds of the screen out when it meets nothing', () => {
    const { f, ring, rings } = slash(() => ({}), { gap: 900 });
    expect(rings).toBe(1);
    // About 1.8 s; its centre (63 px ahead of its point) ends about 640 of
    // the screen's 960 px ahead of him.
    expect(ring.length).toBe(177);
    const reach = (ring.at(-1)! + 63 * 1.5 - f.x) / 960;
    expect(reach).toBeGreaterThan(0.62);
    expect(reach).toBeLessThan(0.7);
  });

  it('keeps one ring out: a second press stands (225) and throws nothing', () => {
    const twice = (t: number): Input => ({ axe: t === 2 || t === 80 });
    expect(slash(() => ({}), { gap: 900, mine: twice }).rings).toBe(1);
    const { path } = run('shuwa', twice, { gap: 900, ticks: 120 });
    expect(path.map(([, action]) => action)).toEqual([
      'idle',
      226,
      'idle',
      225,
      'idle',
    ]);
  });

  it('lets SPECIUM fire through its ring while it is out', () => {
    // ULTRA SLASH, then SPECIUM (↓→G) as he stands again, RYUKO 500 away:
    // his shot flies through his ring and strikes first (30), then the ring
    // grinds her (30).
    const specium = motion('d f f+P');
    const mine = (t: number): Input => ({ axe: t === 2, ...specium(t - 58) });
    const { struck, path, match } = slash(() => ({}), { gap: 500, mine });
    const his = run('shuwa', mine, { gap: 500, ticks: 300 }).path;
    expect(his.map(([, action]) => action)).toEqual([
      'idle',
      226,
      'idle',
      'crouchEnter',
      231,
      'idle',
    ]);
    expect(path).toEqual(['idle', 'hitHeavy', 'hitRapid', 'idle']);
    expect(struck).toHaveLength(6);
    expect(LIFE - match.fighters[1].hp).toBe(60);
  });

  it("holds still through a super's freeze, hers or his, striking no one", () => {
    // RYUKO's G BEAM as the ring nears her, then his own SPECIUM RAY: the
    // freeze (global 6, 75 ticks) holds the ring where it was, as it holds
    // the cast's shots. Drifting on, it cut her super off and struck her
    // while his freeze held her still.
    const getterBeamAt = (at: number) => (t: number) => ({
      getterBeam: t === at,
    });
    const none = () => ({});
    for (const [mine, theirs] of [
      [(t: number): Input => ({ axe: t === 2 }), getterBeamAt(70)],
      [(t: number): Input => ({ axe: t === 2, ...getterBeamAt(75)(t) }), none],
    ]) {
      const { match, f, other } = duel('shuwa', 0, 500);
      other.stock = 3;
      const held: number[] = [];
      for (let t = 0; t < 160; t++) {
        const life = [f.hp, other.hp];
        match.step(mine(t), theirs(t));
        if (!match.freeze) continue;
        held.push(objects(match, 227, 0)[0].x);
        expect([f.hp, other.hp]).toEqual(life);
      }
      expect(held.length).toBeGreaterThan(60);
      expect(new Set(held).size).toBe(1);
      // It flies on afterwards.
      expect(objects(match, 227, 0)[0].x).toBeGreaterThan(held[0]);
    }
  });

  it('holds from the tick a later-stepping super starts the freeze', () => {
    // A hit leaves the striker above the fighters' priority and its victim
    // below (hitTest's meet), so the ring, at FIGHTER_Z, steps before RYUKO
    // and her G BEAM starts the freeze after its step: it holds through that
    // tick's contact and motion passes all the same.
    const { match, f, other } = duel('shuwa', 0, 500);
    other.stock = 3;
    const ring = () => objects(match, 227, 0)[0];
    let started = -1;
    for (let t = 0; t < 100; t++) {
      [f.z, other.z] = [FIGHTER_Z - 1, FIGHTER_Z + 1];
      const before = [ring()?.x, f.hp, other.hp];
      match.step({ axe: t === 2 }, { getterBeam: t === 70 });
      if (started < 0 && match.freeze) {
        started = t;
        expect(ring().z).toBeLessThan(other.z);
        expect([ring().x, f.hp, other.hp]).toEqual(before);
      }
    }
    expect(started).toBe(70);
  });

  it('keeps a grind it queued until the freeze ends', () => {
    // A freeze that starts as the ring strikes: the grind it queued waits
    // with it, rather than entering and drifting on for a tick.
    const { match, other } = duel('shuwa', 0, 250);
    const ring = () => objects(match, 227, 0)[0];
    for (let t = 0; t < 100 && ring()?.pending === undefined; t++)
      match.step({ axe: t === 2 }, {});
    expect(ring().pending).toBeDefined();
    const x = ring().x;
    match.freeze = 20;
    while (match.freeze) {
      match.step({}, {});
      expect([ring().x, ring().pending]).toEqual([x, expect.anything()]);
    }
    match.step({}, {});
    expect(ring().pending).toBeUndefined();
    expect(ring().x).toBeGreaterThan(x);
    for (let t = 0; t < 150; t++) match.step({}, {});
    expect(LIFE - other.hp).toBe(30);
  });

  it("stops RYUKO's G BEAM once her freeze ends, and grinds her", () => {
    // Pinned (HPA-1360 review): beams are shots to the ring too.
    // Unopposed the beam lands all 20 hits (100); against the ring it lands
    // four, ends on it, and the ring grinds her in her super, 7 (20% more
    // against an attacking pose) and four of 6.
    for (const [ring, lost] of [
      [true, [20, 31]],
      [false, [100, 0]],
    ] as const) {
      const { match, f, other } = duel('shuwa', 0, 500);
      other.stock = 3;
      const life = [f.hp, other.hp];
      for (let t = 0; t < 400; t++)
        match.step({ axe: ring && t === 2 }, { getterBeam: t === 70 });
      expect([life[0] - f.hp, life[1] - other.hp]).toEqual(lost);
    }
  });

  it("flies through ALEX's REFLACT and grinds him", () => {
    const opponent = 'alex';
    // Pinned (HPA-1360 review): a reflector raised 400 away as the ring
    // nears meets its body and plays its catch, whose return shot breaks on
    // the ring as any shot does and never reaches him. The ring flies on as
    // if nothing had caught it and grinds the catcher: 7 (20% more against
    // the catch's attacking pose) and four of 6.
    const reflect = (t: number): Input => ({ iori: t === 30 });
    const plain = slash(() => ({}), { gap: 400, opponent });
    const { match, f, path, ring, struck } = slash(reflect, {
      gap: 400,
      opponent,
    });
    expect(path).toEqual(['idle', 261, 267, 'hitRapid', 'idle']);
    expect(f.hp).toBe(lifeOf('shuwa'));
    expect(ring).toEqual(plain.ring);
    expect(struck).toEqual(plain.struck);
    expect(struck).toHaveLength(5);
    expect(lifeOf(opponent) - match.fighters[1].hp).toBe(31);
  });

  it("breaks an opponent's shot and flies on", () => {
    // Its bodies are RYUKO's axe's, which her axe's own box meets: her axe
    // breaks into its impact (230), and the ring, which has no box there,
    // flies on unbroken.
    const { match } = duel('shuwa', 0, 700);
    let broke = -1;
    for (let t = 0; t < 70; t++) {
      match.step({ axe: t === 2 }, { axe: t === 2 });
      if (broke < 0 && objects(match, 230, 1).length) broke = t;
    }
    expect(broke).toBeGreaterThan(0);
    expect(objects(match, 227, 0)).toHaveLength(1);
    expect(objects(match, 227, 1)).toHaveLength(0);
  });

  it('plays from ↓←G in a VS single match', () => {
    // 2P stands still, 340 px away where the round seats them.
    const match = new Match('cpu', true, 0, ['shuwa', 'ryuko'], 'court', true);
    while (match.roundTicks <= match.fightTick) match.step({}, {});
    const [f, other] = match.fighters;
    const input = motion('d b b+P');
    const seen = new Set<unknown>();
    for (let t = 0; t < 300; t++) {
      match.step(input(t), {});
      seen.add(playing(f));
    }
    expect(seen.has(226)).toBe(true);
    expect(LIFE - other.hp).toBe(30);
  });

  it('is thrown by a CPU SHUWA from mid range, who walks in behind the ring', () => {
    const match = new Match('cpu', false, 17, ['ryuko', 'shuwa']);
    const [ryuko, shuwa] = match.fighters;
    const ranges: number[] = [];
    let behind = 0;
    for (let t = 0; t < 8000 && !match.resultReady; t++) {
      const was = playing(shuwa);
      match.step({});
      if (playing(shuwa) === 226 && was !== 226)
        ranges.push(Math.abs(shuwa.x - ryuko.x) / 1.5);
      const [ring] = objects(match, 227, 1);
      // He walks toward RYUKO (left) with his ring between them.
      if (ring && shuwa.action === 'walk' && ring.x < shuwa.x) behind++;
    }
    expect(ranges.length).toBeGreaterThan(3);
    for (const range of ranges) {
      expect(range).toBeGreaterThanOrEqual(200);
      expect(range).toBeLessThanOrEqual(450);
    }
    expect(behind).toBeGreaterThan(100);
  });
});

describe("SHUWA's voice and sounds (HPA-1307)", () => {
  const spec = JSON.parse(
    readFileSync(
      new URL('../../art/shuwa/game/spec.json', import.meta.url),
      'utf8',
    ),
  ) as {
    sounds: Record<string, string>;
    cues: { clip: string }[];
    lamp: { beep: string };
    hitImpact: { flinches: string[] };
  };
  const SOUNDS = new URL('../../art/shuwa/game/sound/', import.meta.url);
  // The clip behind each of his sounds: spec.sounds' own numbers, then the
  // cues' and the lamp's clips from OWN_SOUNDS (20000) on, in the order the
  // exporter meets them (a cue of a clip spec.sounds maps plays its number).
  const names = new Map<number, string>(
    Object.entries(spec.sounds).map(([index, clip]) => [
      Number(index),
      clip.replace('.wav', ''),
    ]),
  );
  const mapped = new Set(Object.values(spec.sounds));
  [
    ...new Set([
      ...spec.cues.map((c) => c.clip),
      spec.lamp.beep,
      ...spec.hitImpact.flinches,
    ]),
  ]
    .filter((clip) => !mapped.has(clip))
    .forEach((clip, n) => names.set(20000 + n, clip.replace('.wav', '')));
  // What he sounds like through `ticks`: the clip of each cue of his, or
  // `#<n>` for one of RYUKO's or a donor's that he keeps.
  function heard(
    mine: (t: number) => Input,
    theirs: (t: number) => Input = () => ({}),
    { gap = 130, ticks = 400, hp = 0, other = 0 } = {},
  ) {
    const { match, f, step, other: them } = duel('shuwa', 0, gap);
    if (hp) f.hp = hp;
    if (other) them.hp = other;
    const played: string[] = [];
    for (let t = 0; t < ticks; t++) {
      step(mine(t), theirs(t));
      for (const { owner, index } of match.sounds)
        if (owner === 0) played.push(names.get(index) ?? `#${index}`);
    }
    return played;
  }
  const at = (t: number, input: Input) => (now: number) =>
    now === t ? input : {};

  itWithArt('packs every clip byte for byte under its number', () => {
    // The tests below trust `names`; this is the one that the pack a player
    // downloads holds the committed WAV behind each number (two clips copied
    // under each other's names would pass them all).
    const file = new URL(
      '../../public/assets/packs/fighter-shuwa.bin',
      import.meta.url,
    );
    const pack = parsePack(new Uint8Array(readFileSync(file)).buffer);
    for (const [index, clip] of names) {
      const range = pack.sounds[`shuwa-sound-${index}`];
      expect(range, `sound ${index} (${clip})`).toBeDefined();
      expect(
        Buffer.from(bytesOf(pack, range)).equals(
          readFileSync(new URL(`${clip}.wav`, SOUNDS)),
        ),
        `sound ${index} is ${clip}.wav`,
      ).toBe(true);
    }
  });

  // Only his own clips, in the order they play: the rest are RYUKO's or a
  // donor's sounds he keeps (`#<n>`).
  const his = (played: string[]) => played.filter((s) => !s.startsWith('#'));

  it('publishes every active clip and leaves the three retired reflector clips out', () => {
    const clips = readdirSync(SOUNDS).map((file) => file.replace('.wav', ''));
    const retired = ['barrier-rise', 'barrier-reflect', 'voice-jp-barrier'];
    expect([...new Set(names.values())].sort()).toEqual(
      clips.filter((clip) => !retired.includes(clip)).sort(),
    );
    const published = new Map(
      CHARACTERS.shuwa.sounds.map((s) => [s.index, s.filename]),
    );
    for (const index of names.keys())
      expect(published.get(index), `${index}`).toBe(
        `sounds/shuwa-${index}.wav`,
      );
  });

  it.each([
    ['ULTRA SLASH', at(2, { axe: true }), {}, ['ring-spin', 'voice-jp-ring']],
    [
      'SPECIUM',
      motion('d f f+P'),
      { gap: 300 },
      ['specium-shot', 'voice-jp-specium'],
    ],
    [
      'FLASH BEAM',
      motion('d b d b b+K'),
      { gap: 300, ticks: 150 },
      ['voice-jp-flash-beam', 'specium-shot'],
    ],
    [
      'SPECIUM RAY',
      at(2, { getterBeam: true }),
      { gap: 200, ticks: 300 },
      ['transform', 'voice-jp-specium-ray', 'specium-ray'],
    ],
    [
      'THREE MINUTES',
      at(2, { megaBeam: true }),
      // The flash, his shout as the fist goes up, and the stamp as he stands
      // a giant (HPA-1357), before the clock's red minute, which beeps.
      { gap: 200, ticks: 790 },
      ['transform', 'voice-jp-three-minutes', 'giant-stomp'],
    ],
    [
      'GIANT STEP',
      at(2, { musashi: true }),
      { gap: 250, ticks: 300 },
      ['transform', 'voice-jp-giant-step', 'giant-fall', 'giant-stomp'],
    ],
    [
      'SHUWATCH',
      at(2, { drill: true }),
      { ticks: 120 },
      ['voice-jp-shuwatch', 'shuwatch-takeoff'],
    ],
    [
      'RECHARGE',
      at(2, { ex: true }),
      { ticks: 120 },
      ['voice-jp-recharge', 'recharge-hum'],
    ],
    [
      'CHUCK',
      at(2, { throw: true }),
      { gap: 80, ticks: 250 },
      ['voice-jp-chuck', 'chuck-whoosh'],
    ],
    ['Hit Up', at(2, { hitUp: true }), { ticks: 100 }, ['voice-light']],
  ] as const)('sounds like his own on %s', (_, mine, options, expected) => {
    expect(his(heard(mine, undefined, options))).toEqual(expected);
  });

  it('reserves the shout and stomp for a successful ULTRA CATCH', () => {
    const grab = at(2, { iori: true });
    expect(his(heard(grab, undefined, { gap: 400 }))).toEqual(['chuck-whoosh']);
    expect(his(heard(grab))).toEqual([
      'chuck-whoosh',
      'voice-heavy',
      'giant-stomp',
    ]);
  });

  it('shouts "Too soft" as his Hit Up counter starts (174)', () => {
    // The scenario of the counter test above, listening to him: the sparkle
    // that opens RYUKO's counter, then his line.
    const match = new Match('practice', false, 0, ['ryuko', 'shuwa']);
    const [f, target] = match.fighters;
    target.x = f.x + 130;
    target.stock = 1;
    const heard: (string | undefined)[] = [];
    for (let tick = 0; tick < 120; tick++) {
      match.step(
        { punch: tick === 0 },
        { guard: tick <= 7, hitUp: tick === 19 },
      );
      for (const { owner, index } of match.sounds)
        if (owner === 1) heard.push(names.get(index));
    }
    expect(heard.filter(Boolean)).toEqual([
      'transform',
      'voice-jp-counter-hit',
    ]);
  });

  it('grunts when hit, cries when knocked down or KOd, speaks when he wins', () => {
    // RYUKO's three-punch chain lands three light hits (her punch 3 hits
    // twice) and one heavy: a yelp on each light hit, the grunt on the heavy.
    const punches = (t: number) => ({ punch: [20, 40, 60].includes(t) });
    expect(his(heard(() => ({}), punches, { gap: 80, ticks: 200 }))).toEqual([
      'voice-flinch',
      'lantern-rattle',
      'voice-flinch-alt',
      'lantern-rattle',
      'voice-flinch',
      'lantern-rattle',
      'voice-hit',
      'knee-clunk',
    ]);
    expect(
      his(heard(() => ({}), punches, { gap: 80, ticks: 200, hp: 5 })),
    ).toEqual(['voice-ko', 'lantern-rattle']);
    // The light reactions RYUKO's clips play nothing on (the whole cast is
    // silent there): his yelp, a clip cue on each one's first frame.
    for (const action of ['hit', 'airHit', 'jumpHit']) {
      const { match, f, step } = duel('shuwa');
      pose(match, f, action, 0);
      step({});
      expect(
        match.sounds
          .filter((s) => s.owner === 0)
          .map((s) => names.get(s.index)),
        action,
      ).toEqual(['voice-flinch']);
    }
    // The launched falls RYUKO's clips play her cry on, and the upward launch
    // they leave silent (his cue plays the same cry, sound 15, there).
    for (const action of ['twist', 'twistSide', 'launchDown', 'launchUp']) {
      const { match, f, step } = duel('shuwa');
      pose(match, f, action, 0);
      step({});
      expect(
        match.sounds
          .filter((s) => s.owner === 0)
          .map((s) => names.get(s.index)),
        action,
      ).toEqual(['voice-knockdown']);
    }
    const match = new Match('cpu', true, 1, ['shuwa', 'ryuko']);
    while (match.roundTicks <= match.fightTick) match.step();
    match.fighters[1].hp = 0;
    const won: (string | undefined)[] = [];
    for (let t = 0; t < 500; t++) {
      match.step();
      for (const { owner, index } of match.sounds)
        if (owner === 0) won.push(names.get(index));
    }
    expect(won).toEqual(['voice-win']);
  });

  it('beeps as his lamp turns red, once a blink, and not above the line', () => {
    expect(
      his(
        heard(
          () => ({}),
          () => ({}),
          { hp: 144, ticks: 150 },
        ),
      ),
    ).toEqual(['lamp-beep', 'lamp-beep', 'lamp-beep']);
    expect(
      heard(
        () => ({}),
        () => ({}),
        { hp: 145, ticks: 150 },
      ),
    ).toEqual([]);
    // RYUKO has no lamp.
    const { match, f } = duel('ryuko');
    f.hp = 144;
    const beeps = [];
    for (let t = 0; t < 150; t++) {
      match.step();
      beeps.push(...match.sounds.filter((s) => s.owner === 0));
    }
    expect(beeps).toEqual([]);
  });
});

// HPA-1357: THREE MINUTES is the giant (moves.json 292 and 15001 to 15008,
// spec.json `form`, rules/giant.ts). Three stocks grow him into a giant who
// fights on the stage for one full clock; the beam is gone.
describe('THREE MINUTES, the giant (HPA-1357)', () => {
  const form = formOf('shuwa')!;
  const MINUTE = 400;
  const CLOCK = 3 * MINUTE;
  const GROW = animationDuration(form.grow, 'shuwa');
  const SHRINK = animationDuration(form.shrink, 'shuwa');
  const STEPS = new Set<unknown>([
    form.stance,
    ...form.walk,
    ...form.back,
    form.punch,
    form.kick,
  ]);
  // ↓→↓→H, read toward the opponent.
  const GROW_KEYS = 'd f d f f+K';

  // SHUWA, with `gap` to a standing `opponent`, pressing ↓→↓→H and stepping
  // until the form starts (the step it starts in is the last one run).
  function grown(
    gap = 300,
    { opponent = 'ryuko' as Who, side = 0, hp = 0, stock = 3 } = {},
  ) {
    const duelled = duel('shuwa', side, gap, opponent);
    const { f, step } = duelled;
    if (hp) f.hp = hp;
    f.stock = stock;
    const keys = motion(GROW_KEYS, side);
    let t = 0;
    while (f.form === null && t < 300) step(keys(t++));
    return duelled;
  }
  // Steps `ticks` with `mine` (as of the tick), counting who lost life when.
  function play(
    { f, other, step }: ReturnType<typeof duel>,
    mine: (t: number) => Input = () => ({}),
    ticks = 100,
    theirs: (t: number) => Input = () => ({}),
  ) {
    const path: [number, unknown][] = [];
    const lost: [number, number][] = [];
    for (let t = 0; t < ticks; t++) {
      const [hp, mine_] = [other.hp, f.hp];
      step(mine(t), theirs(t));
      if (path.at(-1)?.[1] !== playing(f)) path.push([t, playing(f)]);
      if (other.hp !== hp) lost.push([t, hp - other.hp]);
      if (f.hp !== mine_) lost.push([t, mine_ - f.hp]);
    }
    return { path, lost };
  }
  const hold = (input: Input) => () => input;

  describe('growing', () => {
    it('raises his fist, flashes the screen and stands a giant 75 ticks after ↓→↓→H', () => {
      const { match, f, other, step } = duel('shuwa', 0, 300);
      const keys = motion(GROW_KEYS);
      const seen: [number, unknown, number | null][] = [];
      let entered = -1;
      let held = 0;
      for (let t = 0; t < 120; t++) {
        step(keys(t));
        if (playing(f) === form.grow && entered < 0) entered = t;
        if (entered >= 0 && seen.at(-1)?.[1] !== playing(f))
          seen.push([t, playing(f), f.form]);
        if (t === entered + 40) held = other.hitStop;
        if (t === entered + 11)
          expect(objects(match, 374, 0), 'the flash').toHaveLength(1);
      }
      // The press enters THREE MINUTES; 75 ticks on its timeline runs out
      // into the giant's stance, as a giant, with the stocks spent and the
      // clock started over, the opponent held through it.
      expect(GROW).toBe(75);
      expect(seen).toEqual([
        [entered, form.grow, null],
        [entered + GROW, form.stance, 0],
      ]);
      expect([f.stock, f.clock]).toEqual([0, expect.any(Number)]);
      expect(held).toBeGreaterThan(0);
      expect(other.hitStop).toBe(0);
      // His fist goes up first (p-fistup, image 326), then the giant's
      // growing pose.
      const frames = script(form.grow, 'shuwa').frames;
      expect(frames.map((fr) => fr.image)).toEqual([326, expect.any(Number)]);
    });

    it('starts the form with a lit lamp: the clock at 0, three lamps lit', () => {
      const { match, f } = grown();
      expect([f.form, f.clock, f.stock, playing(f)]).toEqual([
        0,
        0,
        0,
        form.stance,
      ]);
      expect(lampState(match, f)).toBe('lit');
      expect(readout(match, f)?.pips).toEqual(['lit', 'lit', 'lit']);
    });

    it('relights a lamp that was red when he pressed', () => {
      const duelled = duel('shuwa', 0, 300);
      duelled.f.stock = 3;
      duelled.f.clock = 2 * MINUTE + 10;
      duelled.step();
      const keys = motion(GROW_KEYS);
      for (let t = 0; t < 200 && duelled.f.form === null; t++)
        duelled.step(keys(t));
      expect([duelled.f.form, duelled.f.clock]).toEqual([0, 0]);
      expect(readout(duelled.match, duelled.f)?.pips).toEqual([
        'lit',
        'lit',
        'lit',
      ]);
    });

    it('grows in a Vs. CPU match from VS single, and from either side', () => {
      const match = new Match(
        'cpu',
        true,
        0,
        ['shuwa', 'ryuko'],
        'court',
        true,
      );
      while (match.roundTicks <= match.fightTick) match.step({}, {});
      const [f] = match.fighters;
      f.stock = 3;
      const keys = motion(GROW_KEYS);
      let t = 0;
      while (f.form === null && t < 300) match.step(keys(t++), {});
      expect([f.form, f.stock, playing(f)]).toEqual([0, 0, form.stance]);
      for (const side of [0, 1]) {
        const { f: g } = grown(300, { side });
        expect([side, g.form, g.facing]).toEqual([side, 0, side ? -1 : 1]);
      }
    });

    it('needs all three stocks: with two it plays NO SUPER and stays small', () => {
      for (const stock of [0, 1, 2]) {
        const duelled = duel('shuwa', 0, 300);
        duelled.f.stock = stock;
        const keys = motion(GROW_KEYS);
        const path = new Set<unknown>();
        for (let t = 0; t < 200; t++) {
          duelled.step(keys(t));
          path.add(playing(duelled.f));
        }
        expect(path.has(form.grow), `${stock} stocks`).toBe(false);
        expect(path.has(251), `${stock} stocks`).toBe(true);
        expect([duelled.f.form, duelled.f.stock]).toEqual([null, stock]);
      }
    });

    it('grows even from a dark lamp, paying all three stocks', () => {
      const duelled = duel('shuwa', 0, 300);
      duelled.f.stock = 3;
      duelled.f.clock = CLOCK;
      duelled.step();
      const keys = motion(GROW_KEYS);
      const path = new Set<unknown>();
      for (let t = 0; t < 200; t++) {
        duelled.step(keys(t));
        path.add(playing(duelled.f));
      }
      expect(path.has(13229)).toBe(false);
      expect(path.has(form.grow)).toBe(true);
      expect(duelled.f.form).not.toBeNull();
      expect(duelled.f.stock).toBe(0);
    });

    it('is the only way in: the beam is gone', () => {
      const { path } = run('shuwa', (t) => ({ megaBeam: t === 2 }), {
        gap: 200,
        ticks: 400,
      });
      expect(path.map(([, action]) => action)).toEqual([
        'idle',
        form.grow,
        form.stance,
      ]);
      // And nothing the grow spawns or hands to is the beam (RYUKO's 293 and
      // 294): only the flash (374).
      const reached = Object.values(script(form.grow, 'shuwa').events).flatMap(
        (e) => (e.op === 'handler' || e.op === 'spawn' ? [e.action] : []),
      );
      expect(reached).toEqual([374]);
    });
  });

  describe('moving', () => {
    it('walks slowly and shakes the screen on every step', () => {
      const duelled = grown(600);
      const { match, f } = duelled;
      const start = f.x;
      let shakes = 0;
      let quake = match.quake;
      const path: unknown[] = [];
      for (let t = 0; t < 120; t++) {
        duelled.step({ right: true });
        if (match.quake !== quake && match.quake.y) shakes++;
        quake = match.quake;
        if (path.at(-1) !== playing(f)) path.push(playing(f));
      }
      // Two steps of 30 ticks make a second; each moves 20 ticks at raw 150.
      const perTick = (150 * 655 * 1.5) / 65536;
      expect(f.x - start).toBeCloseTo(4 * 20 * perTick, 1);
      expect(shakes).toBe(4);
      expect(path).toEqual([
        form.walk[1],
        form.walk[0],
        form.walk[1],
        form.walk[0],
      ]);
      // The worker walks twice as fast and more.
      const small = duel('shuwa', 0, 600);
      const x = small.f.x;
      for (let t = 0; t < 120; t++) small.step({ right: true });
      expect(small.f.x - x).toBeGreaterThan(2 * (f.x - start));
      // Still, he makes no shake.
      const still = grown();
      quake = still.match.quake;
      for (let t = 0; t < 120; t++) {
        still.step({});
        expect(still.match.quake.y).toBe(quake.y);
      }
    });

    it('walks back more slowly, and keeps facing the opponent', () => {
      const duelled = grown();
      const { f } = duelled;
      const start = f.x;
      for (let t = 0; t < 120; t++) duelled.step({ left: true });
      const perTick = (110 * 655 * 1.5) / 65536;
      expect(start - f.x).toBeCloseTo(4 * 20 * perTick, 1);
      expect(f.facing).toBe(1);
      const { path } = play(duelled, hold({ left: true }), 60);
      expect(
        path.map(([, p]) => p).every((p) => form.back.includes(p as number)),
      ).toBe(true);
    });

    it('turns toward the opponent when it passes him', () => {
      const duelled = grown();
      const { f, other } = duelled;
      other.x = f.x - 300;
      for (let t = 0; t < 60; t++) duelled.step({});
      expect(f.facing).toBe(-1);
    });

    it('cannot jump, dash, crouch, guard or use a skill', () => {
      const keys: Input[] = [
        { jump: true },
        { crouch: true },
        { guard: true },
        { dash: true },
        { right: true, dash: true },
        { megaBeam: true },
        { getterBeam: true },
        { musashi: true },
        { drill: true },
        { iori: true },
        { axe: true },
        { ex: true },
        { throw: true },
        { hitUp: true },
      ];
      for (const input of keys) {
        const duelled = grown();
        const { f } = duelled;
        const { path } = play(duelled, hold(input), 200);
        for (const [, action] of path)
          expect(STEPS.has(action), `${JSON.stringify(input)}: ${action}`).toBe(
            true,
          );
        expect([f.form !== null, f.y, f.stock]).toEqual([true, 0, 0]);
      }
      // A tap of the jump key through the double-tap windows too.
      const duelled = grown();
      const { path } = play(
        duelled,
        (t) => ({ jump: t % 2 === 0, right: t % 3 === 0 }),
        200,
      );
      expect(path.every(([, action]) => STEPS.has(action))).toBe(true);
    });
  });

  // HPA-1114: the giant's one body box stopped 57 source pixels in front of his
  // feet, short of the front foot that ends at 113, so a standing opponent
  // walked or pushed into him stood about 55 pixels inside his leg. His
  // second box is the front leg, from the feet to the toe, which pushes as
  // his body does and can be hit too (kind 3, the standing body's), so the
  // opponent stops at the toe and every blow that reaches the toe reaches
  // them.
  describe('his front leg (HPA-1114)', () => {
    // The giant walks at a standing `opponent` for `ticks` and keeps pressing
    // on: the gap in source pixels once the push has settled.
    function walkedInto(
      opponent: Who,
      { side = 0, ticks = 250, near = 300 } = {},
    ) {
      const duelled = grown(near, { opponent, side });
      const { f, other, step } = duelled;
      for (let t = 0; t < ticks; t++)
        step(side ? { left: true } : { right: true });
      return { ...duelled, gap: Math.abs(other.x - f.x) / 1.5 };
    }
    const LEGS = ['ryuko', 'chung', 'kay', 'sin', 'giant', 'ogi'] as const;

    it('has the leg as a second body box, from his feet to his toe', () => {
      const [body, leg, ...more] =
        script(form.stance, 'shuwa').frames[0].body ?? [];
      expect(more).toEqual([]);
      expect(body).toMatchObject({ x: -2, y: -147, w: 59, h: 163 });
      // A body box is its centre and half sizes, so the leg's centre 58 in
      // front of the feet and 32 above them, 56 wide and 48 tall each way,
      // spans x 2 to 114 and y -80 to 16 from them. Kind 3 pushes and is
      // hurt, as the body's; it reaches the toe (the stance's drawing ends
      // 113 pixels in front of the anchor), from 80 above the floor, the
      // shin, to a little under it.
      expect(leg).toMatchObject({ x: 58, y: -32, w: 56, h: 48, kind: 3 });
      expect([leg.x - leg.w, leg.x + leg.w]).toEqual([2, 114]);
      expect([leg.y - leg.h, leg.y + leg.h]).toEqual([-80, 16]);
    });

    it('stops a standing opponent at his front foot, not inside his leg', () => {
      // RYUKO stood 91.6 source pixels out before: inside the leg, the toe
      // 113 from his feet. Her body reaches 36 in front of her, so the toe
      // and she meet at 149 (148.6).
      const { gap } = walkedInto('ryuko');
      expect(gap).toBeGreaterThan(146);
      expect(gap).toBeLessThan(151);
    });

    it('stops every fighter of the cast out past the toe, from either side', () => {
      const gaps: Record<string, number> = {};
      for (const who of Object.keys(CHARACTERS) as Who[])
        if (who !== 'shuwa' && who !== 'training')
          for (const side of [0, 1])
            gaps[`${who} ${side}`] = walkedInto(who, { side, near: 260 }).gap;
      // Past the toe by the width of whoever stands there (their body's front
      // edge, 26 to 55 pixels); none inside his leg (the old stop was 55
      // pixels nearer) and none held off by more than the widest body.
      for (const [name, gap] of Object.entries(gaps)) {
        expect(gap, name).toBeGreaterThan(138);
        expect(gap, name).toBeLessThan(172);
      }
      expect(Object.keys(gaps).length).toBeGreaterThan(80);
    });

    it('still lets the chop and the stomp hit an opponent standing at his foot', () => {
      for (const who of LEGS) {
        const chop = walkedInto(who);
        const chopped = play(chop, (t) => ({ punch: t === 0 }), 40);
        expect(chopped.lost.length, `${who} chop`).toBe(1);
        expect(chopped.lost[0][1], `${who} chop`).toBeGreaterThan(0);
        const stomp = walkedInto(who);
        const stomped = play(stomp, (t) => ({ kick: t === 0 }), 40);
        expect(stomped.lost.length, `${who} stomp`).toBe(1);
        expect(stomped.lost[0][1], `${who} stomp`).toBeGreaterThan(0);
      }
      // RYUKO takes the blows' own 60 and 80.
      const hit = (key: 'punch' | 'kick') => {
        const duelled = walkedInto('ryuko');
        return play(duelled, (t) => ({ [key]: t === 0 }), 40).lost;
      };
      expect(hit('punch')).toEqual([[22, 60]]);
      expect(hit('kick')).toEqual([[26, 80]]);
    });

    it('still takes the blows that reached his body at the old stop, up to the shin', () => {
      // The life the giant loses to `who` mashing G or H (3 ticks pressed in
      // every 10, 100 ticks), standing or crouching, at his toe. At a leg
      // box 56 above the floor these three stopped landing there (their hit
      // boxes' bottoms sit 78, 68 and 79 above the floor, over the box);
      // 80 is the lowest top that brings them back, as at the old stop.
      const mashed = (
        who: Who,
        side: number,
        key: 'punch' | 'kick',
        crouch: boolean,
      ) => {
        const duelled = walkedInto(who, { side });
        const { lost } = play(
          duelled,
          () => ({}),
          100,
          (t) => ({ [key]: t % 10 < 3, crouch }),
        );
        return lost.reduce((life, [, damage]) => life + damage, 0);
      };
      for (const side of [0, 1]) {
        expect(mashed('erus', side, 'punch', true), `ERUS ${side}`).toBe(48);
        expect(mashed('suneo', side, 'punch', true), `SUNEO ${side}`).toBe(72);
      }
      // LIZARD's standing H, the giant on the right.
      expect(mashed('lizard', 1, 'kick', false)).toBe(38);
    });

    it('stops at the toe against a wall too, and does not walk through the opponent', () => {
      for (const side of [0, 1]) {
        // The opponent backed into the stage's end in front of him (the view
        // pans to the pair, so they are moved there in stages), the giant
        // walking at them for good: both stay in the stage and the giant
        // keeps his distance, not stepping through or pushing them out.
        const duelled = grown(300, { side });
        const { match, f, other, step } = duelled;
        const end = match.stageWidth * ART_SCALE;
        for (const [near, far] of [
          [700, 1000],
          [1000, 1300],
          [1300, 1600],
          [end - 375, end - 75],
        ]) {
          f.x = side ? end - near : near;
          other.x = side ? end - far : far;
          for (let t = 0; t < 60; t++) step();
        }
        expect(other.x).toBe(side ? 75 : end - 75);
        for (let t = 0; t < 300; t++)
          step(side ? { left: true } : { right: true });
        const gap = Math.abs(other.x - f.x) / 1.5;
        expect(gap, `side ${side}`).toBeGreaterThan(146);
        expect(gap, `side ${side}`).toBeLessThan(151);
        expect(other.x).toBe(side ? 75 : end - 75);
        expect(Math.sign(other.x - f.x)).toBe(f.facing);
        expect(f.form).toBe(0);
      }
    });
  });

  describe('the chop (G) and the stomp (H)', () => {
    // The opponent at `y` above the floor in a jump, still, when a blow's box
    // is about to open, with the blow `key` entered `age` ticks in.
    function strike(
      key: number,
      age: number,
      gap: number,
      other: Partial<Fighter> = {},
    ) {
      // Grow facing forward first. Starting with a target behind him
      // would reverse the motion and cast FLASH BEAM.
      const duelled = grown(Math.abs(gap));
      expect(duelled.f.form).not.toBeNull();
      if (gap < 0) duelled.other.x = 2 * duelled.f.x - duelled.other.x;
      enter(duelled.match, duelled.f, key, age);
      Object.assign(duelled.other, other);
      const before = duelled.other.hp;
      duelled.step();
      return { ...duelled, lost: before - duelled.other.hp };
    }
    const BOX = (key: number) =>
      script(key, 'shuwa').events.find((e) => e.op === 'box' && e.w);

    it.each([
      [form.punch, 22, 344],
      [form.kick, 26, 343],
    ])(
      'distinguishes the impact of %i from a guard spark',
      (move, tick, clip) => {
        const contact = (gap: number, guard: boolean) => {
          const duel = grown(gap);
          play(
            duel,
            (t) => ({
              punch: !t && move === form.punch,
              kick: !t && move === form.kick,
            }),
            tick + 1,
            () => ({ guard }),
          );
          return duel.match.effects.find((e) => e.z === 0x5d && e.owner === 0);
        };
        expect(contact(150, false)).toMatchObject({ clip, originBranch: move });
        expect(contact(150, true)).toMatchObject({
          clip: 370,
          originBranch: move,
        });
        expect(contact(600, false)).toBeUndefined();
      },
    );

    it('swings 62 ticks, striking at tick 22 for 60 and knocking the opponent away', () => {
      const duelled = grown(150);
      const { f, other } = duelled;
      const { path, lost } = play(duelled, (t) => ({ punch: t === 0 }), 400);
      expect(animationDuration(form.punch, 'shuwa')).toBe(62);
      // The hit stops him 13 ticks, as it does any striker.
      expect(path.slice(0, 2)).toEqual([
        [0, form.punch],
        [62 + 13, form.stance],
      ]);
      const miss = play(grown(600), (t) => ({ punch: t === 0 }), 100);
      expect(miss.path.slice(0, 2)).toEqual([
        [0, form.punch],
        [62, form.stance],
      ]);
      expect(lost).toEqual([[22, 60]]);
      expect(other.hp).toBe(LIFE - 60);
      expect(f.form).toBe(0);
      // Hit at 23 into launchAway, then down on the floor.
      const seen = new Set<unknown>();
      const again = grown(150);
      for (let t = 0; t < 250; t++) {
        again.step({ punch: t === 0 });
        seen.add(playing(again.other));
      }
      expect([...seen]).toEqual(['idle', 'launchAway', 'knockdown', 'getUp']);
    });

    it('covers the space in front of him, from the floor to his head', () => {
      // The swing sweeps in front of him: from inside his body (it spans -61
      // to 57 source pixels from his feet) to the tip of the arm, 161 on his
      // drawing, and from the floor to about his head (the swing's drawing is
      // 307 tall, his stance 350).
      const box = BOX(form.punch);
      expect(box).toMatchObject({ x: 80, y: -160, w: 95, h: 170, damage: 60 });
      for (const y of [0, -100, -200, -300])
        for (const gap of [90, 150, 250]) {
          const { lost } = strike(form.punch, 21, gap, {
            action: 'jump',
            y: y * 1.5,
            vy: 0,
            gravity: 0,
          } as Partial<Fighter>);
          expect(lost, `y ${y}, gap ${gap}`).toBe(60);
        }
    });

    it('misses behind him, above his head, past his reach and on the floor', () => {
      // Behind him, near or far, on the floor and in a jump.
      for (const gap of [-60, -150, -300])
        for (const y of [0, -150]) {
          const { lost } = strike(form.punch, 21, gap, {
            action: 'jump',
            y: y * 1.5,
            vy: 0,
            gravity: 0,
          } as Partial<Fighter>);
          expect(lost, `behind: y ${y}, gap ${gap}`).toBe(0);
        }
      // Well over his head, though a jump can go that high.
      expect(
        strike(form.punch, 21, 150, {
          action: 'jump',
          y: -500 * 1.5,
          vy: 0,
          gravity: 0,
        } as Partial<Fighter>).lost,
      ).toBe(0);
      expect(strike(form.punch, 21, 330).lost).toBe(0);
      expect(
        strike(form.punch, 21, 300, { action: 'knockdown', age: 0 }).lost,
      ).toBe(0);
    });

    it('stamps the foot just ahead in 74 ticks, for 80, knocking the opponent down', () => {
      const duelled = grown(150);
      const { other } = duelled;
      const { path, lost } = play(duelled, (t) => ({ kick: t === 0 }), 400);
      expect(animationDuration(form.kick, 'shuwa')).toBe(74);
      // The hit stops him 15 ticks.
      expect(path.slice(0, 2)).toEqual([
        [0, form.kick],
        [74 + 15, form.stance],
      ]);
      const miss = play(grown(600), (t) => ({ kick: t === 0 }), 100);
      expect(miss.path.slice(0, 2)).toEqual([
        [0, form.kick],
        [74, form.stance],
      ]);
      expect(lost).toEqual([[26, 80]]);
      expect(other.hp).toBe(LIFE - 80);
      const seen = new Set<unknown>();
      const again = grown(150);
      for (let t = 0; t < 300; t++) {
        again.step({ kick: t === 0 });
        seen.add(playing(again.other));
      }
      expect([...seen]).toEqual([
        'idle',
        'launchDown',
        'slamBounce',
        'bounceDown',
        'getUp',
      ]);
      // Not out of reach: the foot comes down just ahead.
      expect(strike(form.kick, 25, 240).lost).toBe(80);
      expect(strike(form.kick, 25, 290).lost).toBe(0);
    });

    it('hits a fighter lying on the floor, which nothing else of his reaches', () => {
      // Lying after a fall, or after the stomp's own bounce.
      for (const action of ['knockdown', 'bounceDown'] as const)
        for (const gap of [100, 200, 300]) {
          const duelled = strike(form.kick, 25, gap, { action, age: 0 });
          const { lost, other } = duelled;
          expect(lost, `${action}, gap ${gap}`).toBe(80);
          duelled.step();
          expect(playing(other), action).toBe('launchDown');
        }
      // Her own attacks never reach a body on the floor: his box does,
      // because it reaches below it.
      const lying = BOX(form.kick);
      expect(lying).toMatchObject({ y: -40, h: 106 });
    });

    it('is worth the three-stock beam in three or four blows', () => {
      // The beam THREE MINUTES played until HPA-1357, RYUKO's own on her
      // timeline (the SHUWA test of it, 240, is gone with the move): 240 to a
      // standing RYUKO, from three stocks. A giant who lands three stomps or
      // four chops deals as much, and one who lands any three or four of
      // them between 180 and 320.
      const beam = run('ryuko', (t) => ({ megaBeam: t === 2 }), { gap: 200 });
      expect([beam.damage, beam.stock]).toEqual([240, 0]);
      const blows = (key: number) =>
        script(key, 'shuwa').events.find((e) => e.op === 'box' && e.w);
      const [chop, stomp] = [form.punch, form.kick].map(blows);
      expect([chop, stomp].map((b) => b?.op === 'box' && b.damage)).toEqual([
        60, 80,
      ]);
      expect([4 * 60, 3 * 80]).toEqual([beam.damage, beam.damage]);
      expect(3 * 60).toBeLessThan(beam.damage);
      expect(4 * 80).toBeGreaterThan(beam.damage);
    });
  });

  describe('taking hits', () => {
    it("takes a basic attack's damage with no flinch, the striker stopped as usual", () => {
      const duelled = grown(130);
      const { f, other } = duelled;
      const { path, lost } = play(duelled, hold({}), 120, (t) => ({
        punch: t % 40 === 0,
      }));
      expect(lost.length).toBeGreaterThan(0);
      // Hit by LANTERN JAB (RYUKO's punch 1, 10 at 120% taken), whatever he
      // does: never a reaction, a reeling mark, a turn or a hit count.
      expect(lost[0][1]).toBe(12);
      expect(path.every(([, action]) => STEPS.has(action))).toBe(true);
      expect([f.form !== null, f.reaction, f.pending, f.struck]).toEqual([
        true,
        0,
        null,
        0,
      ]);
      expect(f.hp).toBe(480 - lost.reduce((sum, [, hp]) => sum + hp, 0));
      expect(other.hp).toBe(LIFE);
    });

    it('stops the striker as a hit stops it, and gives it its power', () => {
      const duelled = grown(130);
      const { f, other, step } = duelled;
      const power = other.power + other.stock * 100;
      let stop = 0;
      for (let t = 0; t < 30; t++) {
        const hp = f.hp;
        step({}, { punch: t === 0 });
        if (f.hp !== hp) stop = other.hitStop;
      }
      expect(stop).toBeGreaterThan(0);
      expect(f.hitStop).toBe(0);
      expect(other.power + other.stock * 100).toBeGreaterThan(power);
    });

    it("keeps his own blow's stop when a shot hits him in it", () => {
      // His chop hits at tick 22 and stops him 13 ticks. RYUKO's axe, thrown
      // at tick 6 from 250 away, reaches him at tick 23, inside it: his front
      // leg (HPA-1114) is the first of his boxes it meets, as it was tick 25
      // when his one box was short of it. He takes
      // no reaction, so the hit does not clear his stop: the chop runs out 13
      // ticks late, as it does when nothing hits him. (The chop deals 72, not
      // 60, to a RYUKO who is throwing: her body takes 120% then.)
      const duelled = grown(250);
      const { path, lost } = play(
        duelled,
        (t) => ({ punch: t === 0 }),
        100,
        (t) => ({ axe: t === 6 }),
      );
      expect(lost).toEqual([
        [22, 72],
        [23, 36],
      ]);
      expect(path.slice(0, 2)).toEqual([
        [0, form.punch],
        [62 + 13, form.stance],
      ]);
    });

    // RYUKO's box (damage 1) naming `response` meets him from in front (or
    // from behind), the meters of both at nothing and his life at `hp` before
    // it: the two fighters three ticks later, with what the worker's reaction
    // gives as it is entered (enterPending) and the giant, who takes none, at
    // the hit.
    function struckBy(
      giant: boolean,
      response: number,
      hp = 0,
      behind = false,
      stop = 0,
    ) {
      const { match, f, other, step } = giant
        ? grown(130)
        : duel('shuwa', 0, 130);
      enter(match, other, RYUKO.hitUp, 0);
      if (behind) {
        // Mid-swing, so that he does not turn to the other on his own.
        if (giant) enter(match, f, form.punch, 5);
        Object.assign(other, { x: f.x - 130, facing: 1 });
      }
      Object.assign(f, { stock: 0, power: 0, hitStop: stop });
      if (hp) f.hp = hp;
      Object.assign(other, {
        stock: 0,
        power: 0,
        box: { x: 0, y: -50, w: 300, h: 100, damage: 1, kind: 4 },
        responses: Array(8).fill(response),
      });
      for (let t = 0; t < 3; t++) step();
      return [f, other];
    }
    const powered = (giant: boolean, response: number) =>
      struckBy(giant, response).map(
        (p) => p.stock * perStockOf(p.who) + p.power,
      );
    it.each([
      ['a basic hit', 1, [3, 2]],
      ['an air hit, whose own timeline it reads', 2, [3, 2]],
      ['a heavy hit', 3, [5, 3]],
      ["RARIO's 1UP, a strike played from his own timeline", 67, [100, 0]],
    ])(
      "credits his meter and the striker's as the worker's, for %s",
      (_name, response, gain) => {
        expect(powered(false, response)).toEqual(gain);
        expect(powered(true, response)).toEqual(gain);
      },
    );

    // RARIO's mushrooms play from his own timeline, which gives or takes life
    // as it does the worker's: the grow's 31, YARA's 29 and the 1UP's 50, each
    // besides the box's 1.
    it.each([
      ["RARIO's grow", 65, 300 - 1 + 31],
      ["RARIO's YARA", 66, 300 - 1 - 29],
      ["RARIO's 1UP", 67, 300 - 1 + 50],
    ])(
      "takes the life of %s as the worker's own timeline gives it",
      (_name, response, hp) => {
        for (const giant of [true, false])
          expect(struckBy(giant, response, 300)[0].hp, `${giant}`).toBe(hp);
      },
    );

    // The fall turns him to the striker, here behind him, as any KO does.
    it.each([true, false])(
      'falls to a mushroom that takes the last of his life, the form ending, facing a striker behind him (giant: %s)',
      (giant) => {
        const [f] = struckBy(giant, 66, 3, true);
        expect([f.hp, f.downed, f.form, f.facing]).toEqual([0, true, null, -1]);
      },
    );

    // A standing giant keeps his own blow's pause (his chop's 13 ticks) when
    // hit; killed by the mushroom he does not wait it out, as a box-lethal hit.
    it("does not wait out his own blow's pause when a mushroom kills him", () => {
      const [f] = struckBy(true, 66, 3, true, 13);
      expect([f.hp, f.downed, f.hitStop]).toEqual([0, true, 0]);
    });

    it("keeps his own blow's pause when a mushroom leaves him alive", () => {
      const [f] = struckBy(true, 66, 300, true, 13);
      expect(f.hitStop).toBeGreaterThan(0);
    });

    it('takes a shot too, without flinching', () => {
      const duelled = grown(500);
      const { f } = duelled;
      const { path, lost } = play(duelled, hold({}), 200, (t) => ({
        axe: t === 0,
      }));
      expect(lost.length).toBeGreaterThan(0);
      expect(path.every(([, action]) => STEPS.has(action))).toBe(true);
      expect(f.form).not.toBeNull();
    });

    it('keeps facing where he faces when a box with no damage meets him', () => {
      // A box with no damage and no response still meets its victim and
      // turns it to the striker (0x40f527); mid-swing, with RYUKO behind him,
      // he as a giant does not turn, as the worker does.
      for (const giant of [true, false]) {
        const duelled = giant ? grown(150) : duel('shuwa', 0, 150);
        const { match, f, other, step } = duelled;
        if (giant) enter(match, f, form.punch, 5);
        other.x = f.x - 100;
        other.facing = 1;
        enter(match, other, RYUKO.hitUp, 0);
        Object.assign(other, {
          box: { x: 0, y: -50, w: 300, h: 100, damage: 0, kind: 4 },
          responses: [0, 0, 0, 0, 0, 0],
        });
        step();
        expect([giant, f.facing, other.connected]).toEqual([
          giant,
          giant ? 1 : -1,
          true,
        ]);
      }
    });

    it('cannot guard: a hit he would block lands whole', () => {
      const { f, other, step } = grown(130);
      const hp = f.hp;
      for (let t = 0; t < 40; t++)
        step({ guard: true, crouch: true }, { punch: t === 0 });
      expect(f.hp).toBeLessThan(hp);
      expect(other.hp).toBe(LIFE);
    });
  });

  describe('grabs', () => {
    // `opponent` grabs from 80 away with its throw key, against his giant and
    // against SHUWA as he is: whether he was ever held, what it lost.
    function grab(opponent: Who, giant: boolean) {
      const duelled = giant
        ? grown(80, { opponent })
        : duel('shuwa', 0, 80, opponent);
      const { f, other, step } = duelled;
      const held = new Set<unknown>();
      const path = new Set<unknown>();
      for (let t = 0; t < 300; t++) {
        step({}, { throw: t < 2 });
        held.add(f.action);
        path.add(playing(other));
      }
      return { held: held.has('superHeld'), path: [...path], f, other };
    }

    it.each(['ryuko', 'giant', 'alex', 'shuwa'] as const)(
      'a grab by %s whiffs on him, though it holds SHUWA as he is',
      (opponent) => {
        const small = grab(opponent, false);
        expect(small.held, 'the grab connects').toBe(true);
        const big = grab(opponent, true);
        expect(big.held).toBe(false);
        expect(big.f.form).not.toBeNull();
        expect(big.f.hp).toBe(480);
        expect(big.path).not.toEqual(small.path);
      },
    );

    // ZENKA's En300 is a super whose grab names no hold but Clothes off
    // (response 46), which a victim plays from its own timeline: SHUWA as he
    // is takes the box's 1 at tick 407, is stripped from 408 and loses
    // Clothes off's 260 at 958 (PC 1265); the giant is never struck, and keeps
    // his form.
    it("whiffs ZENKA's En300, which strips him as he is", () => {
      const strip = (giant: boolean) => {
        const duelled = giant
          ? grown(200, { opponent: 'zenka' })
          : duel('shuwa', 0, 200, 'zenka');
        const { f, other, step } = duelled;
        other.stock = 3;
        const path = new Set<unknown>();
        for (let t = 0; t < 1100; t++) {
          step({}, { changeAttack: t === 0 });
          path.add(playing(f));
        }
        return { f, other, path: [...path] };
      };
      const small = strip(false);
      expect(small.path, 'the grab connects').toContain(101);
      expect(small.f.hp).toBe(480 - 261);
      const big = strip(true);
      expect(big.other.stock, 'En300 was played').toBe(0);
      expect(big.path).not.toContain(101);
      expect([big.f.hp, big.f.form !== null]).toEqual([480, true]);
    });

    it('whiffs his own Chuck: the throw recovery plays out', () => {
      const big = grab('shuwa', true);
      expect(big.path).toContain(RYUKO.grab);
      expect(big.path).not.toContain(RYUKO.throw);
    });

    // Some moves hit with an ordinary response and then hold the target from
    // the hit's handler (ops 0x07 and 0x14): RYUKO's air drill (208, into its
    // spin) and the throws of Z-MEGA (245) and SHIN-Z (219), entered as they
    // are (a super's command would end his form with its first hit, and he
    // would be held as the worker). Not a grab, but it held him, and went on
    // to the damage of its throw. Each plays out `played` on the worker and
    // takes `thrown` from him; on the giant only the hit lands (`hit`, the
    // box's damage at the 120% he takes) and the move ends in the hold.
    const HANDLERS = [
      {
        name: "RYUKO's air drill",
        opponent: 'ryuko',
        key: RYUKO.airDrill,
        age: 22,
        y: -300,
        hit: 24,
        thrown: 30,
        throws: [208, '209+12', '209+42', '210+12', '211+12', 212, 'idle'],
        // Airborne, he falls and lands.
        ends: [208, '209+12', 'jump', 'land', 'idle'],
      },
      {
        name: "Z-MEGA's throw",
        opponent: 'zmega',
        key: 245,
        age: 0,
        y: 0,
        hit: 1,
        thrown: 41,
        throws: [245, 246, 247, 'idle'],
        ends: [245, 'idle'],
      },
      {
        name: "SHIN-Z's throw",
        opponent: 'shinz',
        key: 219,
        age: 0,
        y: 0,
        hit: 1,
        thrown: 46,
        throws: [219, 220, 221, 'idle'],
        ends: [219, 'idle'],
      },
    ] as {
      name: string;
      opponent: Who;
      key: number;
      age: number;
      y: number;
      hit: number;
      thrown: number;
      throws: unknown[];
      ends: unknown[];
    }[];
    // `opponent` plays `key` from `age` against SHUWA, 150 away, a giant or as
    // he is: whether he was ever held, what he lost and when, and what the
    // opponent and he played, in turn.
    function handled(
      { opponent, key, age, y }: (typeof HANDLERS)[number],
      giant: boolean,
    ) {
      const duelled = giant
        ? grown(150, { opponent })
        : duel('shuwa', 0, 150, opponent);
      const { match, f, other, step } = duelled;
      Object.assign(other, { y, vy: 0, gravity: 0, stock: 3 });
      enter(match, other, key, age);
      const lost: number[] = [];
      const played: unknown[] = [];
      const stood = new Set<unknown>();
      let held = false;
      for (let t = 0; t < 400; t++) {
        const hp = f.hp;
        step();
        if (f.hp !== hp) lost.push(hp - f.hp);
        if (played.at(-1) !== playing(other)) played.push(playing(other));
        stood.add(playing(f));
        held ||= f.action === 'superHeld' || f.held !== null;
      }
      return { f, other, lost, played, stood, held };
    }

    it.each(HANDLERS)(
      "is not held by $name: only the hit's damage lands, and its move ends",
      (row) => {
        const { f, other, lost, played, stood, held } = handled(row, true);
        expect(held).toBe(false);
        expect([...stood].every((action) => STEPS.has(action))).toBe(true);
        expect(f.form).not.toBeNull();
        // The hit's own, and none of the throw's: its holds never took him,
        // and its move ended where its hold would have.
        expect(lost).toEqual([row.hit]);
        expect(played).toEqual(row.ends);
        // It is on its feet in neutral, as a move that ran out.
        expect([other.action, other.y]).toEqual(['idle', 0]);
      },
    );

    it.each(HANDLERS)(
      'still throws SHUWA as he is with $name, for the same damage',
      (row) => {
        const { lost, played, held } = handled(row, false);
        expect(held).toBe(true);
        expect(played).toEqual(row.throws);
        expect(lost.reduce((sum, hp) => sum + hp, 0)).toBe(row.thrown);
      },
    );
  });

  describe('supers', () => {
    // RYUKO presses G BEAM at his giant from 300 away, in EX mode or not
    // (its EX variant is 331, a script with no super level of its own): what
    // he played and whether he was a giant, from the press.
    function beamed(ex: boolean) {
      const duelled = grown(300);
      const { f, other, step } = duelled;
      other.stock = 3;
      if (ex) other.variables[0] = 10;
      const log: [number, unknown, number | null, number][] = [];
      const played = new Set<unknown>();
      for (let t = 0; t < 300; t++) {
        step({}, { getterBeam: t === 0 });
        played.add(playing(other));
        if (log.at(-1)?.[1] !== playing(f) || log.at(-1)?.[2] !== f.form)
          log.push([t, playing(f), f.form, f.hp]);
      }
      return { log, played, f };
    }

    it.each([
      ['G BEAM', false, 264],
      ['G BEAM in EX mode, which plays 331', true, 331],
    ])("ends the form on a super's hit, RYUKO's %s", (_name, ex, key) => {
      const { log, played, f } = beamed(ex);
      // It is the variant that plays in EX mode, and he was a giant until it
      // landed.
      expect(played.has(key)).toBe(true);
      expect(f.form).toBeNull();
      // He stood through the flash and the first of its hits, then it ended.
      const at = log.findIndex(([, , form]) => form === null);
      expect(at).toBeGreaterThan(0);
      expect(log[at][3]).toBeLessThan(480);
      // The hit ended the form as it landed, and the next tick he plays its
      // reaction in his own body, whatever the opponent's guard.
      expect(STEPS.has(log[at + 1][1])).toBe(false);
      expect(log.slice(at).every(([, , form]) => form === null)).toBe(true);
    });

    it("does not end on a shot or a basic attack, or on another giant's blow", () => {
      const duelled = grown(500);
      const { f } = duelled;
      play(duelled, hold({}), 200, (t) => ({ axe: t === 0, punch: t === 100 }));
      expect(f.form).not.toBeNull();
      // His own grow was a super, but its mark went as the form began: a
      // blow of a giant is none, to another giant.
      const giants = grown(150, { opponent: 'shuwa' });
      expect(giants.f.super).toBe(false);
      const { f: a, other: b } = giants;
      enter(giants.match, b, form.stance, 1);
      Object.assign(b, { form: 0, clock: 0 });
      const { lost } = play(giants, (t) => ({ punch: t === 0 }), 100);
      // 60 at the 120% he takes.
      expect(lost).toEqual([[22, 72]]);
      expect([a.form, b.form]).toEqual([0, 0]);
    });
  });

  describe('ending', () => {
    it('lasts one full clock, 1200 ticks, then shrinks with the lamp dark', () => {
      const duelled = grown(600);
      const { match, f, step } = duelled;
      let ticks = 0;
      const lamps = new Set<string | undefined>();
      while (f.form !== null && ticks < CLOCK + 100) {
        step();
        ticks++;
        if (f.form !== null) lamps.add(lampState(match, f));
      }
      expect(ticks).toBe(CLOCK);
      // Lit, then red through the last minute: dark only as it ends.
      expect([...lamps].sort()).toEqual(['lit', 'red']);
      expect(f.clock).toBe(CLOCK);
      // The shrink plays, then he is in idle in his own body, the lamp dark.
      expect(playing(f)).toBe(form.shrink);
      expect(lampState(match, f)).toBe('dark');
      expect(colorSwap(match, f)).toBe('dark');
      for (let t = 0; t < SHRINK + 5; t++) step();
      expect([playing(f), f.form]).toEqual(['idle', null]);
      // The worker can cast as soon as he finishes shrinking.
      step({ iori: true });
      expect(playing(f)).toBe(16010);
    });

    it('is as small after it: a worker who flinches and walks', () => {
      const duelled = grown(130);
      const { f } = duelled;
      for (let t = 0; f.form !== null && t < CLOCK + 100; t++)
        duelled.step({}, {});
      expect(f.form).toBeNull();
      for (let t = 0; t < SHRINK + 5; t++)
        duelled.step({}, { punch: t === 20 });
      expect(f.hp).toBeLessThan(480);
      const x = f.x;
      for (let t = 0; t < 30; t++) duelled.step({ left: true }, {});
      expect(x - f.x).toBeGreaterThan(30);
    });

    it('still ends after one clock at 30% life or less, then follows the 30% rule', () => {
      const duelled = grown(600, { hp: 100 });
      const { match, f, step } = duelled;
      expect(lampState(match, f)).toBe('red');
      let ticks = 0;
      while (f.form !== null && ticks < CLOCK + 100) {
        step();
        ticks++;
      }
      expect(ticks).toBe(CLOCK);
      expect(playing(f)).toBe(form.shrink);
      // The low-life override keeps the lamp red as he shrinks.
      expect(lampState(match, f)).toBe('red');
      for (let t = 0; t < SHRINK + 5; t++) step();
      step({ axe: true });
      expect(playing(f)).toBe(226);
    });

    it('ends on a KO: he falls as the worker, not as a giant', () => {
      const duelled = grown(130, { hp: 3 });
      const { f, step } = duelled;
      const path: unknown[] = [];
      for (let t = 0; t < 120; t++) {
        step({}, { punch: t === 0 });
        if (path.at(-1) !== playing(f)) path.push(playing(f));
      }
      expect(f.form).toBeNull();
      expect(f.hp).toBe(0);
      expect(path[0]).toBe(form.stance);
      expect(path.slice(1).some((p) => STEPS.has(p))).toBe(false);
      expect(path).toContain('down');
    });

    // A Vs. CPU round (VS single) in which 1P has grown, the opponent
    // standing `gap` away.
    function round(gap = 150) {
      const match = new Match(
        'cpu',
        true,
        0,
        ['shuwa', 'ryuko'],
        'court',
        true,
      );
      while (match.roundTicks <= match.fightTick) match.step({}, {});
      const [f, other] = match.fighters;
      f.stock = 3;
      other.x = f.x + gap;
      const keys = motion(GROW_KEYS);
      let t = 0;
      while (f.form === null && t < 300) match.step(keys(t++), {});
      return { match, f, other };
    }

    it("shrinks before the win pose when the round ends on him: the opponent's KO", () => {
      const { match, f, other } = round();
      other.hp = 1;
      const log: [number, unknown, number | null][] = [];
      let decided = -1;
      for (let t = 0; t < 400; t++) {
        match.step({ punch: t === 0 }, {});
        if (match.winner && decided < 0) decided = t;
        if (log.at(-1)?.[1] !== playing(f)) log.push([t, playing(f), f.form]);
      }
      expect(match.winner).toBe('player');
      const shrink = log.findIndex(([, action]) => action === form.shrink);
      const win = log.findIndex(([, action]) => action === 'win');
      expect(shrink).toBeGreaterThan(0);
      expect(win).toBeGreaterThan(shrink);
      // He shrank as the round was decided, played the shrink out, then won.
      expect(log[shrink][2]).toBeNull();
      expect(log[shrink][0]).toBeGreaterThanOrEqual(decided);
      expect(log[win][0] - log[shrink][0]).toBe(SHRINK);
      expect(f.form).toBeNull();
    });

    it('never stands as the giant when the round ends during the grow', () => {
      // Time runs out as the grow starts: he goes from the grow's pose to
      // the shrink, then the pose, with no tick as a giant and the clock not
      // started over.
      const match = new Match(
        'cpu',
        true,
        0,
        ['shuwa', 'ryuko'],
        'court',
        true,
      );
      while (match.roundTicks <= match.fightTick) match.step({}, {});
      const [f, other] = match.fighters;
      f.stock = 3;
      other.x = f.x + 600;
      const keys = motion(GROW_KEYS);
      const log: [number, unknown, number | null][] = [];
      let grew = -1;
      for (let t = 0; t < 400; t++) {
        match.step(keys(t), {});
        if (playing(f) === form.grow && grew < 0) {
          grew = t;
          (match as unknown as { ticks: number }).ticks = 5950;
        }
        if (log.at(-1)?.[1] !== playing(f)) log.push([t, playing(f), f.form]);
      }
      const played = log.map(([, action]) => action);
      const at = played.indexOf(form.grow);
      expect(match.winner).toBe('draw');
      expect(played.slice(at, at + 2)).toEqual([form.grow, form.shrink]);
      expect(['win', 'draw', 'lose']).toContain(played[at + 2]);
      expect(log.every(([, , formed]) => formed === null)).toBe(true);
      expect(log.some(([, action]) => STEPS.has(action))).toBe(false);
    });

    it('shrinks before the pose when time runs out on him', () => {
      const { match, f } = round(600);
      (match as unknown as { ticks: number }).ticks = 5950;
      const log: unknown[] = [];
      for (let t = 0; t < 200; t++) {
        match.step({}, {});
        if (log.at(-1) !== playing(f)) log.push(playing(f));
      }
      expect(match.winner).toBe('draw');
      expect(log.indexOf(form.shrink)).toBeGreaterThan(-1);
      expect(log.indexOf(form.shrink)).toBeLessThan(
        log.findIndex((p) => p === 'win' || p === 'draw' || p === 'lose'),
      );
      expect(f.form).toBeNull();
    });
  });

  describe('on screen', () => {
    // The source screen's floor is at y 424 and the HUD ends at y 67, so a
    // drawing stands at most 357 source pixels above its anchor, the floor
    // under his feet, if his head is to stay under the bars.
    const HEAD = 424 - 67;
    const art = (name: string) =>
      JSON.parse(
        readFileSync(
          new URL(`../../art/shuwa/game/${name}.json`, import.meta.url),
          'utf8',
        ),
      );
    const anchors = art('anchors') as Record<
      string,
      { anchor: [number, number]; size: [number, number] }
    >;
    const moves = art('moves').moves as Record<
      string,
      { frames: { draw: string; at?: [number, number] }[] }
    >;
    const keys = [
      form.grow,
      form.stance,
      ...form.walk,
      ...form.back,
      form.punch,
      form.kick,
      form.shrink,
    ];

    it("never covers the HUD with his head: every drawing but the grow pose's fist", () => {
      const checked = new Set<string>();
      for (const key of keys) {
        const drawn = moves[String(key)].frames;
        const frames = script(key, 'shuwa').frames;
        expect(frames).toHaveLength(drawn.length);
        frames.forEach((frame, n) => {
          const { draw } = drawn[n];
          checked.add(draw);
          // A frame's top above the floor under him, from the exported data
          // (its height less the offset down) and from the drawing's anchor.
          const top = frame.height - frame.dy;
          expect(top, `${key} ${draw}`).toBe(
            anchors[draw].anchor[1] - (drawn[n].at?.[1] ?? 0),
          );
          // `giant-grow` raises a fist past the bars: the ticket accepts it.
          if (draw !== 'giant-grow')
            expect(top, `${key} ${draw}`).toBeLessThanOrEqual(HEAD);
        });
      }
      expect([...checked].sort()).toEqual([
        'giant-chop-1',
        'giant-chop-2',
        'giant-chop-3',
        'giant-grow',
        'giant-stance',
        'giant-stomp-1',
        'giant-stomp-2',
        'giant-walk-1',
        'giant-walk-2',
        'p-fistup',
      ]);
      expect(anchors['giant-grow'].anchor[1]).toBeGreaterThan(HEAD);
      // His stance stands nearly the height of the room: the giant, about 1.6
      // times his height (the hero's stance, 227 above its anchor).
      expect(
        anchors['giant-stance'].anchor[1] / anchors['idle-a'].anchor[1],
      ).toBeCloseTo(1.54, 2);
      expect(anchors['giant-stance'].anchor[1]).toBeGreaterThan(HEAD - 10);
    });

    it("has a body of his own height: the worker's, 1.6 times over", () => {
      const [giant] = script(form.stance, 'shuwa').frames[0].body ?? [];
      const [worker] = script(178, 'shuwa').frames[0].body ?? [];
      expect(giant.h / worker.h).toBeCloseTo(1.6, 1);
      expect(giant.w / worker.w).toBeCloseTo(1.6, 1);
      expect(giant.y / worker.y).toBeCloseTo(1.6, 1);
    });

    it('shows the clock on his chest lamp and under his name plate while he stands', () => {
      const duelled = grown(600);
      const { match, f, step } = duelled;
      const seen: [number, string[] | undefined, string | undefined][] = [];
      let last = '';
      for (let t = 0; f.form !== null && t < CLOCK + 100; t++) {
        step();
        const pips = readout(match, f)?.pips ?? [];
        const swap = colorSwap(match, f);
        // The red minute blinks, so read lit for a blue and red for a red.
        const now = pips.map((p) => (p === 'red' ? 'lit' : p)).join(' ');
        if (now !== last) seen.push([f.clock!, pips, swap]);
        last = now;
      }
      expect(f.form).toBeNull();
      expect(
        seen.map(([clock, pips]) => [
          clock,
          pips!.filter((p) => p === 'dark').length,
        ]),
      ).toEqual([
        [1, 0],
        [MINUTE, 1],
        [2 * MINUTE, 2],
        // The lamp goes dark on the last step, as he shrinks.
        [3 * MINUTE, 3],
      ]);
      // And a blink and a swap in the last minute, none before it.
      const red = grown(600);
      red.f.clock = 2 * MINUTE;
      const swaps = new Set<string | undefined>();
      for (let t = 0; t < 120; t++) {
        red.step();
        swaps.add(colorSwap(red.match, red.f));
      }
      expect(swaps).toEqual(new Set(['red', undefined]));
      const lit = grown(600);
      for (let t = 0; t < 120; t++) {
        lit.step();
        expect(colorSwap(lit.match, lit.f)).toBeUndefined();
      }
    });
  });

  describe('as a CPU', () => {
    // CPU SHUWA (2P) against RYUKO standing still (1P), from three stocks.
    // His table picks THREE MINUTES at random, so which seed grows him, and
    // when, is the table's and the seed's; the form's own play does not wait
    // for the pick (`inForm`).
    function cpu(seed = 13) {
      const match = new Match('cpu', false, seed, ['ryuko', 'shuwa']);
      const [ryuko, shuwa] = match.fighters;
      shuwa.stock = 3;
      return { match, ryuko, shuwa };
    }
    // The CPU in the form from the start: the grow entered directly and run
    // out (no table pick), the clock then started over.
    function inForm() {
      const duelled = cpu();
      const { match, shuwa } = duelled;
      enter(match, shuwa, form.grow);
      for (let t = 0; t < 2 * GROW && shuwa.form === null; t++) match.step({});
      expect(shuwa.form).toBe(0);
      return duelled;
    }

    it('uses THREE MINUTES from three stocks and a lit lamp', () => {
      // Seeded: this seed's table presses it at about tick 220, and the window
      // is 3000, so a change that moves the roll only moves the seed.
      const { match, shuwa } = cpu(13);
      const path = new Set<unknown>();
      let grew = -1;
      for (let t = 0; t < 3000 && grew < 0; t++) {
        match.step({});
        path.add(playing(shuwa));
        if (shuwa.form !== null) grew = t;
      }
      expect(grew).toBeGreaterThan(0);
      expect(path.has(form.grow)).toBe(true);
      expect(shuwa.stock).toBeLessThan(3);
    });

    it('grows in a Vs. CPU round of his own, banking the stocks for it (HPA-1114)', () => {
      // Two CPUs, as the sweep that measured his CPU did: the match drives
      // only the 2P seat, so 1P takes a CPU of its own on the opponent's
      // table. Seeded (a round of asura, who sits on the left, grows him);
      // nothing is set up for it, so the stocks he spends are the ones he has
      // banked, from three, by being hit and by hitting. GIANT STEP (SCWU-81)
      // spends one now and then, so not every seed banks three.
      const seed = 16;
      const match = new Match(
        'cpu',
        true,
        seed,
        ['asura', 'shuwa'],
        'court',
        true,
      );
      const inner = match as unknown as {
        cpus: CpuVM[];
        cpuDriven: boolean;
        driven(f: Fighter): boolean;
      };
      inner.cpus[0] = new CpuVM(
        CPU_TABLES.asura,
        CPU_LEVEL,
        seed + 101,
        CPU_CONTROLS.asura,
      );
      inner.cpus[0].shared = inner.cpus[1];
      inner.driven = (f) =>
        inner.cpuDriven && Boolean(inner.cpus[match.fighters.indexOf(f)]);
      const shuwa = match.fighters[1];
      let banked = 0;
      let grew = -1;
      for (let t = 0; t < 8000 && grew < 0 && match.winner === null; t++) {
        match.step({});
        banked = Math.max(banked, shuwa.stock);
        if (playing(shuwa) === form.grow) grew = t;
      }
      expect(grew).toBeGreaterThan(0);
      expect(banked).toBe(3);
      // The grow spent them and the form follows it.
      for (let t = 0; t < GROW + 5; t++) match.step({});
      expect(shuwa.stock).toBe(0);
      expect(shuwa.form).not.toBeNull();
    });

    it('walks at the opponent and chops, then ends after one clock', () => {
      const { match, ryuko, shuwa } = inForm();
      const gap = Math.abs(ryuko.x - shuwa.x);
      const path: [number, unknown][] = [];
      let closest = gap;
      let ticks = 0;
      while (shuwa.form !== null && ticks < CLOCK + 100) {
        match.step({});
        if (path.at(-1)?.[1] !== playing(shuwa))
          path.push([ticks, playing(shuwa)]);
        closest = Math.min(closest, Math.abs(ryuko.x - shuwa.x));
        ticks++;
      }
      // He walks up to RYUKO and swings the chop at least once, hurting him
      // (whether he also stomps is the lie of the floor, which the chop's
      // launch decides); only form scripts, never a skill; one clock.
      const played = path.map(([, action]) => action);
      expect(closest).toBeLessThan(gap);
      expect(
        played.some((action) => form.walk.includes(action as number)),
      ).toBe(true);
      expect(played).toContain(form.punch);
      expect(
        played.every((action) => STEPS.has(action) || action === form.shrink),
      ).toBe(true);
      expect(ryuko.hp).toBeLessThan(LIFE);
      expect(ticks).toBe(CLOCK);
    });

    it('stomps an opponent lying in front of him', () => {
      const { match, ryuko, shuwa } = inForm();
      Object.assign(ryuko, { action: 'knockdown', age: 0 });
      ryuko.x = shuwa.x - 120;
      const before = ryuko.hp;
      const path = new Set<unknown>();
      for (let t = 0; t < 40; t++) {
        match.step({});
        path.add(playing(shuwa));
      }
      expect(path.has(form.kick)).toBe(true);
      expect(path.has(form.punch)).toBe(false);
      expect(before - ryuko.hp).toBeGreaterThanOrEqual(80);
    });
  });
});
