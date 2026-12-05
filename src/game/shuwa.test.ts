import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHARACTERS, lifeOf } from './characters';
import type { Who } from './characters';
import { entriesOf, KEYS } from './commands';
import { exMode, FIGHTER_Z, fighterPose, LIFE, Match } from './match';
import type { Fighter, Input } from './match';
import { script } from './animations';
import { bytesOf, parsePack } from './packs';
import { itWithArt, named, objects, playing, pose, RYUKO } from './testing';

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
  const step = (mine: Input, theirs: Input = {}) =>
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
  it("takes spec.json's 480 life, three stocks and chip 20", () => {
    expect(lifeOf('shuwa')).toBe(480);
    expect(CHARACTERS.shuwa).toMatchObject({ stocks: 3, chip: 20 });
    expect(duel('shuwa').f).toMatchObject({ who: 'shuwa', hp: 480 });
  });

  it("keeps RYUKO's numbering with his entries; the rest are inert", () => {
    const names = entriesOf('shuwa').map(({ name }) => name);
    expect(names.slice(0, 9)).toEqual([
      'ULTRA SWING',
      'THREE MINUTES',
      'GIANT STEP',
      'SPECIUM RAY',
      '--------',
      'ULTRA SLASH',
      'SWING',
      'SHUWATCH',
      'SPECIUM',
    ]);
    expect(names.slice(14, 16)).toEqual(['BARRIER', 'RECHARGE']);
    for (const entry of [5, 22])
      expect(entriesOf('shuwa')[entry - 1]).toMatchObject({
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
    // His keys: Ryuko's where his moves keep her numbers, BARRIER on F (her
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

  // Each super by its key, on RYUKO's timeline: SPECIUM RAY is her G BEAM
  // (264) and THREE MINUTES her B G (292), with her damage and stock costs
  // (1, 3). ULTRA SLASH (226) is his own (HPA-1360, below).
  it.each([
    ['getterBeam', 'SPECIUM RAY', [264], 100, 2],
    ['megaBeam', 'THREE MINUTES', [292, 294], 240, 0],
  ] as const)(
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
    ['d f d f f+P', 'SPECIUM RAY', 200, 264],
    ['d f d f f+K', 'THREE MINUTES', 200, 292],
    // HPA-1305's: SPECIUM is her EX Fire (231), the others grafted
    // (export_authored graft: DoraEmon's 278, ALEX's 261, ZOMA's 229, REMU's
    // 347 at 11000, 12000, 13000 and 14000 on).
    ['d f f+P', 'SPECIUM', 200, 231],
    ['f d df df+P', 'SHUWATCH', 200, 11278],
    ['d f f+K', 'BARRIER', 200, 12261],
    ['d n d d+P', 'RECHARGE', 200, 13229],
    ['d b d b b+K', 'GIANT STEP', 250, 14347],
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

  // HPA-1356 took out SWING (←↓→H) and ULTRA SWING (→↓←→↓←G), RYUKO's
  // grabs: their full motions do nothing, near or far, though they end in
  // BARRIER's ↓→H and ULTRA SLASH's ↓←G, which still play on their own. RYUKO keeps
  // her DST on that motion, and her DST and CGA keys do nothing for him.
  // The third presses H once he stands again: used up, the held H plays no
  // kick on the next tick either.
  it.each([
    ['b d f f+K', 'd f f+K', 'BARRIER', 12261],
    ['f d b f d b b+P', 'd b b+P', 'ULTRA SLASH', 226],
    ['b d f n n n n f+K', 'd f f+K', 'BARRIER', 12261],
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
  // STEP (a stock), IORI's (F) for BARRIER and EX's (E) for RECHARGE.
  it.each([
    ['drill', 'SHUWATCH', 11278, 3],
    ['musashi', 'GIANT STEP', 14347, 2],
    ['iori', 'BARRIER', 12261, 3],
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

  it("sends RYUKO's Spinning Axe back with BARRIER (ALEX's REFLACT 261)", () => {
    // Her axe (227) thrown from 300 away meets the wall at tick 25: he turns
    // it (12267) into his own shot (12269), which knocks her down.
    const { match, f, other } = duel('shuwa', 0, 300);
    const path = new Set<unknown>();
    const shots = new Set<unknown>();
    for (let t = 0; t < 300; t++) {
      match.step({ iori: t === 2 }, { axe: t === 0 });
      path.add(playing(f));
      for (const e of objects(match, 12269, 0)) shots.add(e.clip);
    }
    expect([...path]).toEqual(['idle', 12261, 12267]);
    expect(shots.size).toBeGreaterThan(0);
    expect(f.hp).toBe(480);
    expect(other.hp).toBeLessThan(LIFE);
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
    // (SHUWATCH), IORI and CPU IORI (BARRIER) and EX (RECHARGE); and the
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
    for (const seed of [5, 17]) {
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
        // HPA-1305's SPECIUM, SHUWATCH, BARRIER and GIANT STEP.
        RYUKO.exFire,
        11278,
        12261,
        14347,
        // RECHARGE, which he has no CPU entry for: a press that found his
        // lamp dark (HPA-1356).
        13229,
      ]),
    );
    expect(lacks.filter((action) => moves.has(action))).toEqual([]);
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

  it.each([
    ["ALEX's REFLACT", 'alex', 261, 267],
    ["an opposing SHUWA's BARRIER", 'shuwa', 12261, 12267],
  ] as const)(
    'is caught by %s, but flies on and grinds the catcher',
    (_, who, raise, caught) => {
      // Pinned (HPA-1360 review): a reflector raised 400 away as the ring
      // nears meets its body and plays its catch, whose return shot breaks on
      // the ring as any shot does and never reaches him. The ring flies on as
      // if nothing had caught it and grinds the catcher: 7 (20% more against
      // the catch's attacking pose) and four of 6.
      const reflect = (t: number): Input => ({ iori: t === 30 });
      const plain = slash(() => ({}), { gap: 400, opponent: who });
      const { match, f, path, ring, struck } = slash(reflect, {
        gap: 400,
        opponent: who,
      });
      expect(path).toEqual(['idle', raise, caught, 'hitRapid', 'idle']);
      expect(f.hp).toBe(480);
      expect(ring).toEqual(plain.ring);
      expect(struck).toEqual(plain.struck);
      expect(struck).toHaveLength(5);
      expect(lifeOf(who) - match.fighters[1].hp).toBe(31);
    },
  );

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
  };
  const SOUNDS = new URL('../../art/shuwa/game/sound/', import.meta.url);
  const clips = readdirSync(SOUNDS).map((file) => file.replace('.wav', ''));
  // The clip behind each of his sounds: spec.sounds' own numbers, then the
  // cues' and the lamp's clips from OWN_SOUNDS (20000) on, in the order the
  // exporter meets them.
  const names = new Map<number, string>(
    Object.entries(spec.sounds).map(([index, clip]) => [
      Number(index),
      clip.replace('.wav', ''),
    ]),
  );
  [...new Set([...spec.cues.map((c) => c.clip), spec.lamp.beep])].forEach(
    (clip, n) => names.set(20000 + n, clip.replace('.wav', '')),
  );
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

  it('has every clip behind one of his sounds, published as his own', () => {
    expect([...new Set(names.values())].sort()).toEqual(clips.sort());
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
      ['specium-shot', 'voice-shuwa'],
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
      // Before its clock's red minute, which beeps.
      { gap: 200, ticks: 790 },
      ['transform', 'voice-jp-three-minutes', 'three-minutes-beam'],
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

  it('raises BARRIER and rings when it deflects a hit', () => {
    const played = heard(at(2, { iori: true }), at(0, { axe: true }), {
      gap: 300,
      ticks: 300,
    });
    expect(his(played)).toEqual([
      'barrier-rise',
      'barrier-reflect',
      'voice-jp-barrier',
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
    const punches = (t: number) => ({ punch: [20, 40, 60].includes(t) });
    expect(his(heard(() => ({}), punches, { gap: 80, ticks: 200 }))).toEqual([
      'voice-hit',
    ]);
    expect(
      his(heard(() => ({}), punches, { gap: 80, ticks: 200, hp: 5 })),
    ).toEqual(['voice-ko']);
    // The launched falls RYUKO's clips play her cry on.
    for (const action of ['twist', 'twistSide', 'launchDown']) {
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
