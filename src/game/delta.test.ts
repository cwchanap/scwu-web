import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { script } from './animations';
import type { ObjectKey } from './animations';
import { authoredOf } from './authored';
import { brChaosBattle } from './br-chaos';
import { armourOf, CHARACTERS, lifeOf, responsesOf } from './characters';
import type { Who } from './characters';
import { entriesOf, KEYS } from './commands';
import { CPU_CONTROLS, CPU_LEVEL, CPU_TABLES, CpuVM } from './cpu';
import { exMode, fighterPose } from './matchActors';
import { blocks, guards, skips } from './matchReactions';
import { LIFE } from './matchWorld';
import { Match } from './match';
import type { Fighter, Input, Trail } from './matchTypes';
import { armourPose } from './rules/armour';
import { guardWalkUp } from './rules/guardwalk';
import type { ArmourFlash } from './rules/armour';
import { ROSTER } from './select';
import { enter, playing, RYUKO } from './testing';

// DELTA (authored: art/delta/game) plays RYUKO's export with his drawings,
// RYUKO's sounds and his own basic attacks (moves.json, a lance and a pry
// bar), and the armour he wears while he fights (rules/armour.ts, HPA-1008,
// last in this file). `who` on side `side` (0 on the left facing right, 1 on the
// right facing left), `gap` web px from a standing `opponent` (RYUKO), with
// three stocks.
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

// His own drawings and effects are the images he publishes under delta/; he
// shows nothing of RYUKO's.
const OWN = new Set(
  CHARACTERS.delta.images
    .filter((i) => i.filename.startsWith('delta/'))
    .map(({ index }) => index),
);
const foreignOf = (images: (number | undefined)[]) => [
  ...new Set(
    images.filter((i): i is number => !!i && i !== 8191 && !OWN.has(i)),
  ),
];

// Runs `input` for `ticks`, RYUKO pressing `theirs`: when each action began,
// the ticks RYUKO lost life on and how much, the damage, the hits and
// touches (hit or blocked) he landed and any image he showed that is not his
// own (0 and 8191 show nothing).
function run(
  input: (t: number) => Input,
  { side = 0, gap = 130, ticks = 300, theirs = {} as Input } = {},
) {
  const { f, other, step } = duel('delta', side, gap);
  const path: [number, unknown][] = [];
  const struck: [number, number][] = [];
  const foreign = new Set<number>();
  let contacts = 0;
  const x0 = f.x;
  for (let t = 0; t < ticks; t++) {
    const before = other.hp;
    const paused = f.hitStop;
    step(input(t), theirs);
    if (path.at(-1)?.[1] !== playing(f)) path.push([t, playing(f)]);
    if (other.hp !== before) struck.push([t, before - other.hp]);
    if (f.hitStop && !paused) contacts++;
    for (const image of foreignOf([fighterPose(f).image])) foreign.add(image);
  }
  return {
    path,
    struck,
    damage: LIFE - other.hp,
    hits: f.hits,
    contacts,
    foreign: [...foreign],
    // How far he moved along his facing, in source px.
    travel: ((f.x - x0) * f.facing) / 1.5,
  };
}
const actions = (path: [number, unknown][]) => path.map(([, action]) => action);

// A move entered as a command does, `gap` from RYUKO and left to play with no
// press: how long it plays before he stands, the ticks and damage of its
// hits.
function play(
  key: number,
  gap: number,
  side = 0,
  ticks = 120,
  theirs: Input = {},
) {
  const { match, f, other, step } = duel('delta', side, gap);
  enter(match, f, key);
  let length = -1;
  const struck: [number, number][] = [];
  for (let t = 0; t < ticks; t++) {
    const before = other.hp;
    step({}, theirs);
    if (length < 0 && playing(f) === 'idle') length = t + 1;
    if (other.hp !== before) struck.push([t, before - other.hp]);
  }
  return { length, struck, damage: LIFE - other.hp, hits: f.hits };
}

// A crouching press: down held from the start, the button on tick 2.
const crouching =
  (button: 'punch' | 'kick') =>
  (t: number): Input => ({
    crouch: t < 3,
    [button]: t === 2,
  });

// Buttons pressed at `at`, one each: each of the chains' gates reads the
// presses made since its step began (never the one that began it), so the
// punches are pressed at 0, 14 and 50, the kicks at 0, 10 and 40.
const PUNCHES = [0, 14, 50];
const KICKS = [0, 10, 40];
const presses =
  (at: number[], ...buttons: ('punch' | 'kick')[]) =>
  (t: number): Input => {
    const i = at.indexOf(t);
    return i >= 0 && buttons[i] ? { [buttons[i]]: true } : {};
  };
const punches = (...buttons: ('punch' | 'kick')[]) =>
  presses(PUNCHES, ...buttons);
const kicks = (...buttons: ('punch' | 'kick')[]) => presses(KICKS, ...buttons);

// The chain's steps (the first, second and third punch and kick), not the
// stages that follow a contact (179, 187).
const CHAIN = new Set([178, 180, 181, 186, 188, 189]);
type Press = [number, 'punch' | 'kick'];
// The steps `presses` play on a standing RYUKO 130 away (who holds `theirs`),
// in order. After the `away`th contact RYUKO is moved out of reach, so the
// steps after it miss.
function chain(
  pressed: Press[],
  { theirs = {} as Input, away = Infinity, ticks = 260 } = {},
) {
  const { f, other, step } = duel('delta');
  const played: number[] = [];
  let contacts = 0;
  for (let t = 0; t < ticks; t++) {
    const input: Input = {};
    for (const [at, button] of pressed) if (at === t) input[button] = true;
    const paused = f.hitStop;
    step(input, theirs);
    if (f.hitStop && !paused && ++contacts === away)
      other.x = f.x + 900 * f.facing;
    const action = playing(f);
    if (
      typeof action === 'number' &&
      CHAIN.has(action) &&
      played.at(-1) !== action
    )
      played.push(action);
  }
  return played;
}

// How a chain's steps touch RYUKO standing 130 away (who holds `theirs`): for
// each contact the tick it lands on and how many ticks it pauses him (a hit's
// or a block's, from that tick on).
function touches(pressed: Press[], theirs: Input = {}, ticks = 200) {
  const { f, step } = duel('delta');
  const found: { tick: number; stop: number }[] = [];
  for (let t = 0; t < ticks; t++) {
    const input: Input = {};
    for (const [at, button] of pressed) if (at === t) input[button] = true;
    const paused = f.hitStop;
    step(input, theirs);
    if (f.hitStop > 0 && !(paused > 0)) found.push({ tick: t, stop: 0 });
    if (f.hitStop > 0) found.at(-1)!.stop++;
  }
  return found;
}

// What RYUKO plays on a side's path, in order.
function victim(input: (t: number) => Input, ticks = 400) {
  const { other, step } = duel('delta');
  const path: string[] = [];
  for (let t = 0; t < ticks; t++) {
    step(input(t));
    const action = String(playing(other));
    if (path.at(-1) !== action) path.push(action);
  }
  return path;
}

describe('DELTA (authored, donor RYUKO)', () => {
  it("takes spec.json's 550 life, five stocks, chip 40 and 80% desperation cut, and seat 44", () => {
    expect(lifeOf('delta')).toBe(550);
    expect(CHARACTERS.delta).toMatchObject({ stocks: 5, chip: 40, scale: 20 });
    expect(duel('delta').f).toMatchObject({ who: 'delta', hp: 550 });
    expect(authoredOf('delta')).toMatchObject({
      name: 'DELTA',
      seat: 44,
      donor: 'ryuko',
      modes: ['single', 'story'],
      lowLifeSupers: [],
    });
  });

  it("keeps RYUKO's numbering with his entries; the rest of the specials are inert", () => {
    const entries = entriesOf('delta');
    const names = entries.map(({ name }) => name);
    const blank = '--------';
    // His lance skills (HPA-1009: LUNGE, PASS, CRASH INTRUDE and LANCE WALL,
    // on RYUKO's skill, skill and EX rows), his supers (HPA-1010: VOLTEKKA,
    // FLASHBACK, FULL RECALL and BLASTER VOLTEKKA, on the first four rows, as TOPPA's), his
    // jump 2 (10 to 12), dashes (13, 14), Hit Up (VAULT), Chuck (PRY), P and K.
    // HPA-1010's ECHO is on the fifth row, with the supers.
    expect([5, 8, 14, 15].map((entry) => names[entry])).toEqual([
      'LUNGE',
      'PASS',
      'CRASH INTRUDE',
      'LANCE WALL',
    ]);
    expect(names.slice(0, 5)).toEqual([
      'VOLTEKKA',
      'FLASHBACK',
      'FULL RECALL',
      'BLASTER VOLTEKKA',
      'ECHO',
    ]);
    expect(names.slice(9, 14)).toEqual([
      'Jump 2',
      'Jump 2 F',
      'Jump 2 B',
      'DASH F',
      'DASH B',
    ]);
    expect(names.slice(16, 20)).toEqual(['VAULT', 'PRY', 'P', 'K']);
    expect(names.slice(6, 8)).toEqual(['REAP', 'ROUND']);
    // Everything else is gone: RYUKO's other skills and supers and the rows
    // after K.
    for (const entry of [20, 21, 22]) {
      expect(names[entry], `entry ${entry}`).toBe(blank);
      expect(entries[entry]).toMatchObject({
        air: 0,
        near: 0,
        far: 0,
        crouch: 0,
        steps: [0x2000],
      });
    }
    // His keys are CRASH INTRUDE's (F), LANCE WALL's (E, held) and the dash's.
    expect(KEYS.delta).toEqual([
      ['iori', 15],
      ['ex', 16],
      ['dash', 13],
    ]);
  });

  it('answers hits as RYUKO does: his reaction tables, his launch speed', () => {
    expect(responsesOf('delta')).toEqual(responsesOf('ryuko'));
    // His victim actions pair with themselves (RYUKO's own).
    const twins = Object.entries(CHARACTERS.delta.twins);
    expect(twins.length).toBeGreaterThan(40);
    expect(twins.filter(([action, twin]) => +action !== twin)).toEqual([]);
  });

  // His intros' op 0x16s jump to Chage Character (37) while down is held,
  // which sets variable 0 to 10, RYUKO's EX mode; his export cuts them
  // (cutInputs). Vs. CPU's intro (30 into 32) and VS single's (30 + 9 into
  // 33), against RYUKO's.
  it.each([false, true])(
    'never enters EX mode, down held through the intro (VS single %s)',
    (vs) => {
      for (const who of ['delta', 'ryuko'] as const) {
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

  it('walks 230 a second (2.3 source px a tick) and dashes the donor’s hop', () => {
    const { f, step } = duel('delta', 0, 600);
    const x0 = f.x;
    for (let t = 0; t < 60; t++) step({ right: true });
    expect((f.x - x0) / 1.5 / 0.6).toBeCloseTo(230, 0);
    // Dash F and the back dash are RYUKO's (13 into 15 to land).
    expect(actions(run((t) => ({ dash: t === 0 }), { gap: 600 }).path)).toEqual(
      [13, 15, 'idle'],
    );
    expect(
      actions(
        run((t) => ({ dash: t === 0, left: t < 2 }), { gap: 600, ticks: 80 })
          .path,
      ),
    ).toEqual([14, 15, 'idle']);
  });

  // His twelve basic attacks are moves of his own (moves.json), each one hit
  // for the ticket's damage, from idle facing either way. A whiff plays the
  // move's length (10 ms ticks) and the first hit lands at its tick; the hit
  // reaches as far as the lance's or the boot's tip, with the move's own
  // travel and RYUKO's half width, and not 15 px past it.
  it.each([
    // [name, input, start, action, length, first hit's tick, damage, reach]
    ['THRUST', (t: number) => ({ punch: t === 0 }), 0, 178, 38, 10, 22, 293],
    ['LOW CUT', (t: number) => ({ kick: t === 0 }), 0, 186, 23, 4, 10, 214],
    ['BUTT-END JAB', crouching('punch'), 2, 185, 28, 10, 20, 257],
    ['LOW SWEEP', crouching('kick'), 2, 194, 27, 7, 24, 253],
    ['VAULT', (t: number) => ({ hitUp: t === 0 }), 0, 200, 67, 6, 15, 275],
    ['PRY', (t: number) => ({ throw: t === 0 }), 0, 196, 47, 40, 36, 211],
  ] as const)(
    'plays %s from idle: its length, its first hit for its damage, its reach',
    (_name, input, start, action, length, tick, damage, reach) => {
      for (const side of [0, 1]) {
        const whiff = run(input, { side, gap: 600, ticks: 120 });
        expect(whiff.path).toContainEqual([start, action]);
        expect(whiff.path).toContainEqual([start + length, 'idle']);
        expect(whiff.struck).toEqual([]);
        const hit = run(input, { side, gap: 100, ticks: 150 });
        expect(hit.struck[0]).toEqual([tick, damage]);
        expect(hit.foreign).toEqual([]);
        expect(run(input, { side, gap: reach, ticks: 150 }).damage).toBe(
          damage,
        );
        expect(run(input, { side, gap: reach + 15 }).damage).toBe(0);
      }
    },
  );

  // A hit box reaches the tip of the weapon its drawing shows (the farthest
  // point of the lance's blade, the boot's lance, the blades' ends: source px
  // from his anchor, measured on the drawings), and so does the body extension
  // HIGH CUT shows with it. SCISSOR's blades cross, but only the front one
  // hits (its rear tip, (-48, 32), is checked not to, below).
  it.each([
    ['HIGH CUT', [188], [[92, -181]]],
    ['LOW SWEEP', [194], [[129, -60]]],
    ['DOWNWARD THRUST', [182, 183, 184], [[1, 58]]],
    ['SCISSOR', [191, 192, 193], [[48, 31]]],
  ] as const)(
    'reaches the tips of %s with its hit box',
    (_name, keys, tips) => {
      for (const key of keys) {
        const { events, frames } = script(key as unknown as ObjectKey, 'delta');
        const boxes = events.flatMap((e) =>
          e.op === 'box' && e.w ? [[e.x, e.y, e.w, e.h]] : [],
        );
        // Its extension too (kind 2), where it shows one.
        const reach = frames.flatMap((f) =>
          (f.body ?? [])
            .filter((b) => b.kind === 2)
            .map((b) => [b.x, b.y, b.w, b.h]),
        );
        expect(boxes, `${key}`).toHaveLength(1);
        for (const [tx, ty] of tips)
          for (const [x, y, w, h] of key === 188 ? [...boxes, ...reach] : boxes)
            expect(
              [Math.abs(tx - x) <= w, Math.abs(ty - y) <= h],
              `${key}: (${tx}, ${ty}) in ${[x, y, w, h]}`,
            ).toEqual([true, true]);
      }
    },
  );

  // The chain's later steps, entered as the gates enter them (a whiff's
  // length: a hit adds its contact pause): the lance's tip again for each.
  it.each([
    ['OTHER TIP', 180, 38, 9, 22, 338],
    ['OVERHEAD SLAM', 181, 54, 15, 36, 308],
    ['HIGH CUT', 188, 24, 4, 10, 194],
    ['SMALL JOIN', 189, 26, 5, 16, 197],
  ] as const)(
    'plays %s: its length, its hit for its damage, its reach',
    (_name, key, length, tick, damage, reach) => {
      for (const side of [0, 1]) {
        expect(play(key, 600, side)).toMatchObject({ length, damage: 0 });
        expect(play(key, 110, side)).toMatchObject({
          struck: [[tick, damage]],
          hits: 1,
        });
        expect(play(key, reach, side).damage).toBe(damage);
        expect(play(key, reach + 15, side).damage).toBe(0);
      }
    },
  );

  // In the air, as he falls past a standing RYUKO: one hit each, then the
  // held last frame until the landing. Pressed 26 ticks after the jump.
  it.each([
    ['DOWNWARD THRUST', 'punch', 182, 16, 42, 166],
    ['SCISSOR', 'kick', 191, 14, 38, 181],
  ] as const)(
    'plays %s in the air: one hit within its reach',
    (_name, button, action, damage, tick, reach) => {
      const input = (t: number) => ({ jump: t === 0, [button]: t === 26 });
      for (const side of [0, 1]) {
        const air = run(input, { side, gap: 100, ticks: 150 });
        expect(actions(air.path)).toEqual([
          'takeoff',
          'jump',
          action,
          'land',
          'idle',
        ]);
        expect(air).toMatchObject({
          struck: [[tick, damage]],
          hits: 1,
          foreign: [],
        });
        expect(run(input, { side, gap: reach, ticks: 150 }).damage).toBe(
          damage,
        );
        expect(run(input, { side, gap: reach + 15, ticks: 150 }).damage).toBe(
          0,
        );
      }
    },
  );

  // His air attacks need all three variants (neutral, an air dash's and a
  // double jump's: 182/183/184 and 191/192/193), as the cast's do. Pressed
  // after the second jump or the dash (tick 14).
  it.each([
    ['DOWNWARD THRUST after a neutral jump', 'punch', 182, 16],
    ['DOWNWARD THRUST after a double jump', 'punch', 184, 16],
    ['DOWNWARD THRUST after an air dash', 'punch', 183, 0],
    ['SCISSOR after a neutral jump', 'kick', 191, 14],
    ['SCISSOR after a double jump', 'kick', 193, 14],
    ['SCISSOR after an air dash', 'kick', 192, 0],
  ] as const)('plays %s', (name, button, action, damage) => {
    const input = (t: number): Input => ({
      jump: t === 0 || (name.includes('double') && t === 14),
      dash: name.includes('dash') && t === 14,
      [button]: t === 40,
    });
    for (const side of [0, 1]) {
      // The air dash carries him past RYUKO at this gap, so both air attacks
      // miss: DOWNWARD THRUST's lance is in front of him, and SCISSOR's rear
      // blade, which once caught her behind him, is drawn but does not hit.
      const air = run(input, { side, gap: 100, ticks: 170 });
      expect(actions(air.path)).toContain(action);
      expect(air).toMatchObject({ damage, foreign: [] });
    }
  });

  // SCISSOR's rear blade is drawn and does not hit, as the cast's air kicks do
  // not hit behind them (and its push follows his facing, so a victim it struck
  // behind him was pulled after him). His air dash carries him over RYUKO, who
  // stays on his side of it, behind him by the time he kicks: she is neither hit
  // nor moved (she only turns to face him), from any gap the dash passes her
  // from.
  it('hits nothing behind him with SCISSOR: the rear blade is only drawn', () => {
    for (const side of [0, 1])
      for (const gap of [60, 100, 140]) {
        const { f, other, step } = duel('delta', side, gap);
        let struck = -1;
        let behind = 0;
        const stood = new Set<unknown>();
        let moved = 0;
        for (let t = 0; t < 150; t++) {
          const x = other.x;
          step({ jump: t === 0, dash: t === 14, kick: t === 40 });
          if (f.action === 'script' && f.branch === 192) {
            if ((other.x - f.x) * f.facing < 0) behind++;
            moved += Math.abs(other.x - x);
          }
          stood.add(playing(other));
          if (other.hp < LIFE && struck < 0) struck = t;
        }
        const label = `side ${side}, gap ${gap}`;
        expect(behind, label).toBeGreaterThan(10);
        expect(
          [
            struck,
            moved,
            [...stood].filter((a) => a !== 'idle' && a !== 'turn'),
          ],
          label,
        ).toEqual([-1, 0, []]);
      }
  });

  it('double jumps (10 to 12) and air dashes (16) as RYUKO does', () => {
    const jumps = run((t) => ({ jump: t === 0 || t === 14 }), { gap: 600 });
    expect(actions(jumps.path)).toEqual([
      'takeoff',
      'jump',
      RYUKO.doubleJump,
      'land',
      'idle',
    ]);
    const dash = run((t) => ({ jump: t === 0, dash: t === 14 }), {
      gap: 600,
    });
    expect(actions(dash.path)).toContain(RYUKO.airDash);
    expect(jumps.foreign).toEqual([]);
    expect(dash.foreign).toEqual([]);
  });

  // The chains stay the cast's: a press while a standing punch or kick hits
  // or is blocked takes the next step, up to three, and P and K cross. A hit's
  // pause adds to the steps' times.
  it.each([0, 1])(
    'chains his punches and kicks three steps on a hit (side %i)',
    (side) => {
      expect(run(punches('punch', 'punch', 'punch'), { side })).toMatchObject({
        path: [
          [0, 178],
          [11, 179],
          [27, 180],
          [38, '180+100'],
          [53, 181],
          [122, 'idle'],
        ],
        // 22, 22 and the slam's 36.
        struck: [
          [10, 22],
          [37, 22],
          [69, 36],
        ],
        damage: 22 + 22 + 36,
        hits: 3,
        foreign: [],
      });
      expect(run(kicks('kick', 'kick', 'kick'), { side })).toMatchObject({
        path: [
          [0, 186],
          [5, 187],
          [20, 188],
          [26, '188+100'],
          [45, 189],
          [86, 'idle'],
        ],
        // 10, 10 and SMALL JOIN's 16.
        struck: [
          [4, 10],
          [25, 10],
          [51, 16],
        ],
        damage: 10 + 10 + 16,
        hits: 3,
        foreign: [],
      });
      const crossed = [
        [
          punches('punch', 'kick', 'kick'),
          [178, 179, 188, '188+100', 189],
          22 + 10 + 16,
        ],
        [
          kicks('kick', 'punch', 'punch'),
          [186, 187, 180, '180+100', 181],
          10 + 22 + 36,
        ],
      ] as const;
      for (const [input, steps, damage] of crossed) {
        const chained = run(input, { side });
        expect(actions(chained.path)).toEqual([...steps, 'idle']);
        expect(chained.damage).toBe(damage);
      }
    },
  );

  it.each([0, 1])(
    'chains them on a block too, each step touching once (side %i)',
    (side) => {
      const guard = { guard: true };
      // Each step that touches is followed by its contact stage (the second
      // steps' are 180+100 and 188+100): one touch for each of the first
      // two steps, and the third's.
      for (const [input, steps, touches] of [
        [
          punches('punch', 'punch', 'punch'),
          [178, 179, 180, '180+100', 181],
          3,
        ],
        [kicks('kick', 'kick', 'kick'), [186, 187, 188, '188+100', 189], 3],
        [punches('punch', 'kick', 'kick'), [178, 179, 188, '188+100'], 2],
      ] as const) {
        const blocked = run(input, { side, theirs: guard });
        expect(actions(blocked.path)).toEqual([...steps, 'idle']);
        expect(blocked).toMatchObject({ damage: 0, hits: 0 });
        expect(blocked.contacts).toBe(touches);
      }
    },
  );

  // One press plays one step: LOW CUT and THRUST go into their contact stages
  // (187, 179) and stand, on a hit or a block, whichever side, and the stage's
  // gate does not take the press that began the move for a press of its own.
  // (LOW CUT once rolled into HIGH CUT by itself.)
  it.each([0, 1])('plays one step for one press (side %i)', (side) => {
    for (const [button, steps, damage] of [
      ['punch', [178, 179], 22],
      ['kick', [186, 187], 10],
    ] as const) {
      for (const [theirs, dealt] of [
        [{}, damage],
        [{ guard: true }, 0],
      ] as const) {
        const one = run(presses([0], button), { side, theirs });
        expect(
          actions(one.path),
          `${button} ${JSON.stringify(theirs)}`,
        ).toEqual([...steps, 'idle']);
        expect(one).toMatchObject({ damage: dealt, contacts: 1 });
      }
    }
  });

  // Each press is the step's: dropping any one ends the chain a step earlier,
  // and a press made before the step began (the one that began the one before)
  // does not count for it. The gates' windows (moves.json) are the longest that
  // read no earlier press.
  it('needs a fresh press for each step, on a hit and on a block', () => {
    const cases = [
      [PUNCHES, 'punch', [178, 179, 180, 181]],
      [KICKS, 'kick', [186, 187, 188, 189]],
    ] as const;
    for (const theirs of [{}, { guard: true }]) {
      for (const [at, button, steps] of cases) {
        const press = (...kept: number[]): Press[] =>
          kept.map((t) => [at[t], button]);
        // Presses 0, 1 and 2 play the three steps; without the last, two, and
        // without the second (or without the first) the first step alone.
        expect(chain(press(0, 1, 2), { theirs })).toEqual(
          steps.filter((s) => CHAIN.has(s)),
        );
        expect(chain(press(0, 1), { theirs })).toEqual(
          steps.filter((s) => CHAIN.has(s)).slice(0, 2),
        );
        expect(chain(press(0, 2), { theirs })).toEqual(
          steps.filter((s) => CHAIN.has(s)).slice(0, 1),
        );
        expect(chain(press(1, 2), { theirs })).toEqual(
          steps.filter((s) => CHAIN.has(s)).slice(0, 1),
        );
      }
    }
  });

  // No press history plays more steps than it has presses: two presses (each
  // button, any tick up to 70 after the first) play at most two steps, hit,
  // blocked, or with RYUKO out of reach from the first or the second contact on
  // (the steps then miss), so a press a gate reads is never read twice by the
  // next step's gate either.
  it.each([
    ['a hit', {}, Infinity],
    ['a block', { guard: true }, Infinity],
    ['a crouching block', { guard: true, crouch: true }, Infinity],
    ['a miss after the first contact', {}, 1],
    ['a miss after the second contact', {}, 2],
  ] as const)(
    'never plays a step more than it has presses: %s',
    (_name, theirs, away) => {
      for (const first of ['punch', 'kick'] as const) {
        expect(chain([[0, first]], { theirs, away })).toHaveLength(1);
        for (const second of ['punch', 'kick'] as const)
          for (let q = 1; q <= 70; q++) {
            const played = chain(
              [
                [0, first],
                [q, second],
              ],
              { theirs, away },
            );
            expect(
              played.length,
              `${first} at 0, ${second} at ${q}: ${played}`,
            ).toBeLessThanOrEqual(2);
          }
      }
    },
  );

  // The second step has a contact stage of its own for the third's gate
  // (180+100, 188+100), entered at the contact as the first step enters 179 and
  // 187, so the press is read from the tick the strike lands. A gate inside
  // the strike read only the tail of the pause (HIGH CUT's: on a hit the last
  // 9 ticks of 14, on a block 9 of 9 from the sixth, and a press as it landed
  // did nothing).
  it.each([
    ['punches', 'punch', PUNCHES, [178, 180, 181]],
    ['kicks', 'kick', KICKS, [186, 188, 189]],
  ] as const)(
    'plays the third step from a press on the second step’s contact tick and on each tick of its pause: %s',
    (_name, button, at, steps) => {
      for (const theirs of [{}, { guard: true }]) {
        const pressed: Press[] = [
          [0, button],
          [at[1], button],
        ];
        const { tick, stop } = touches(pressed, theirs)[1];
        expect(stop, JSON.stringify(theirs)).toBeGreaterThanOrEqual(10);
        // From the contact tick to the tick after the last of its pause.
        for (let t = tick; t <= tick + stop; t++)
          expect(
            chain([...pressed, [t, button]], { theirs }),
            `${JSON.stringify(theirs)}: press ${t - tick} on from the contact (tick ${tick})`,
          ).toEqual(steps);
      }
    },
  );

  // A second step that misses never enters its stage: its own gate, at the end
  // of the strike, reads the third press as it always did (the presses that
  // play the third step, counted from the first: 22 to 30 for kicks and 29 to
  // 43 for punches).
  it('keeps the second step’s own gate for a miss', () => {
    for (const [button, steps, second, from, to] of [
      ['punch', [178, 180, 181], PUNCHES[1], 29, 43],
      ['kick', [186, 188, 189], KICKS[1], 22, 30],
    ] as const) {
      for (let t = from - 2; t <= to + 2; t++)
        expect(
          chain(
            [
              [0, button],
              [second, button],
              [t, button],
            ],
            { away: 1 },
          ),
          `${button} at ${t}`,
        ).toEqual(t >= from && t <= to ? steps : steps.slice(0, 2));
    }
  });

  // A second step that misses hands over to the third at its own gate, which
  // leaves the third's strike with no contact handler: it hit ones armed for
  // the second step's contact stage (180+100, 188+100), which plays its gate
  // again, so a masher got the third step twice. RYUKO stands where the second
  // step passes over (the slam's lower box, the join's, reach him past the
  // tip's, the cut's).
  it.each([
    ['punches', 'punch', 180, 346, [180, 181, 'idle'], 36],
    ['kicks', 'kick', 188, 196, [188, 189, 'idle'], 16],
  ] as const)(
    'plays the third step once when the second misses and it lands, for a press on every other tick: %s',
    (_name, button, second, gap, steps, damage) => {
      const { match, f, other, step } = duel('delta', 0, gap);
      enter(match, f, second);
      const played: unknown[] = [];
      for (let t = 0; t < 120; t++) {
        step({ [button]: t < 40 && t % 2 === 0 });
        if (played.at(-1) !== playing(f)) played.push(playing(f));
      }
      expect(played).toEqual(steps);
      expect(LIFE - other.hp).toBe(damage);
    },
  );

  it('ends each chain on its third step: no fourth step', () => {
    // Presses all through OVERHEAD SLAM and SMALL JOIN (and a hit's pause)
    // start nothing.
    const slam = run((t) => ({ punch: [0, 14, 50, 70, 80].includes(t) }));
    expect(actions(slam.path)).toEqual([178, 179, 180, '180+100', 181, 'idle']);
    const join = run((t) => ({ kick: [0, 10, 40, 55, 65].includes(t) }));
    expect(actions(join.path)).toEqual([186, 187, 188, '188+100', 189, 'idle']);
  });

  // The slam launches him down at RYUKO's feet; the sweep and VAULT knock
  // down; the rest of his hits stand the opponent up again.
  it('knocks down with OVERHEAD SLAM, LOW SWEEP, VAULT and PRY only', () => {
    expect(victim(punches('punch', 'punch', 'punch'))).toEqual([
      'idle',
      'hit',
      'launchDown',
      'slamBounce',
      'bounceDown',
      'getUp',
      'idle',
    ]);
    expect(victim(crouching('kick'))).toEqual([
      'idle',
      'sweep',
      'knockdown',
      'getUp',
      'idle',
    ]);
    expect(victim((t) => ({ hitUp: t === 0 }))).toEqual([
      'idle',
      'launchUp',
      'knockdown',
      'getUp',
      'idle',
    ]);
    expect(victim((t) => ({ throw: t === 0 }))).toEqual(
      expect.arrayContaining(['superHeld', 'launchDown', 'getUp']),
    );
    // The rest stand RYUKO up again: LOW CUT's two and SMALL JOIN, THRUST,
    // and the jab's heavy hit.
    for (const input of [
      (t: number) => ({ punch: t === 0 }),
      kicks('kick', 'kick', 'kick'),
      crouching('punch'),
    ])
      expect(victim(input)).not.toContain('knockdown');
    expect(victim(crouching('punch'))).toEqual(['idle', 'hitHeavy', 'idle']);
  });

  it('launches with VAULT for 15 and chases on up held', () => {
    for (const side of [0, 1]) {
      const chase = run((t) => ({ hitUp: t === 0, jump: t >= 2 }), {
        side,
        ticks: 160,
      });
      // The cast's shared chase rule: 200 into its recovery (201, whose
      // window reads the held jump) and the jump after the launched victim
      // (202).
      expect(chase).toMatchObject({
        path: [
          [0, 200],
          [7, 201],
          [45, 202],
        ],
        struck: [[6, 15]],
        damage: 15,
        foreign: [],
      });
      const plain = run((t) => ({ hitUp: t === 0 }), { side, ticks: 160 });
      expect(plain.path).toEqual([
        [0, 200],
        [7, 201],
        [101, 'idle'],
      ]);
    }
  });

  it('carries him forward 250 source px a second with VAULT, hit or not', () => {
    for (const side of [0, 1]) {
      const input = (t: number) => ({ hitUp: t === 0 });
      const whiff = run(input, { side, gap: 600, ticks: 120 });
      expect(whiff.travel).toBeGreaterThan(90);
      expect(run(input, { side, ticks: 120 }).travel).toBeGreaterThan(40);
    }
  });

  it('pries with PRY for 36, through guard, and puts RYUKO down behind him', () => {
    for (const theirs of [{}, { guard: true }, { guard: true, crouch: true }]) {
      const pry = run((t) => ({ throw: t === 0 }), { gap: 90, theirs });
      expect(pry).toMatchObject({
        path: [
          [0, 196],
          [8, 197],
          [75, 'turn'],
          [85, 'idle'],
        ],
        damage: 36,
        foreign: [],
      });
      expect(pry.struck).toEqual([[40, 36]]);
    }
    expect(run((t) => ({ throw: t === 0 }), { gap: 300 }).damage).toBe(0);
    // He levers RYUKO over his shoulder: the sides are swapped when he lands
    // (RYUKO behind him, a pace or two off), and DELTA turns to face him.
    for (const side of [0, 1]) {
      const { f, other, step } = duel('delta', side, 90);
      const before = Math.sign((other.x - f.x) * f.facing);
      for (let t = 0; t < 200; t++) step({ throw: t === 0 });
      expect(before).toBe(1);
      expect(Math.sign((other.x - f.x) * f.facing)).toBe(1);
      expect(other.hp).toBe(LIFE - 36);
    }
    const { f, other, step } = duel('delta', 0, 90);
    const facing = f.facing;
    for (let t = 0; t < 100; t++) step({ throw: t === 0 });
    // RYUKO lies a body behind him: his x is below DELTA's, past the pry.
    expect((other.x - f.x) * facing).toBeLessThan(0);
  });

  // Counter Hit (K while blocking, one stock, on RYUKO's timing) is the
  // cast's shared move, and shows his tip-2 drawings.
  // HIGH CUT's box is at the height of his raised blade (y -185 to -145) and
  // still lands on a crouching RYUKO, whose body tops out at -154, though 9 px
  // nearer (185) than on a standing one (194).
  it('lands HIGH CUT on a crouching RYUKO as well as a standing one', () => {
    for (const side of [0, 1]) {
      const crouch = { crouch: true };
      expect(play(188, 185, side, 120, crouch).damage).toBe(10);
      expect(play(188, 200, side, 120, crouch).damage).toBe(0);
    }
  });

  // OVERHEAD SLAM comes down from over his head: a crouching guard does not
  // stop it, a standing one does.
  it('hits a crouching guard with OVERHEAD SLAM, and a standing guard stops it', () => {
    for (const side of [0, 1]) {
      const low = play(181, 250, side, 120, { guard: true, crouch: true });
      const high = play(181, 250, side, 120, { guard: true });
      expect(low.damage).toBe(36);
      expect(high.damage).toBe(0);
    }
  });

  it('counters a blocked punch with Counter Hit, spending a stock (174)', () => {
    // As SHUWA's: punch 1 blocked at tick 7, block 149's age-8 check reading
    // the press at tick 19.
    const spec = JSON.parse(readFileSync('art/delta/game/spec.json', 'utf8'));
    const match = new Match('practice', false, 0, ['ryuko', 'delta']);
    const [f, target] = match.fighters;
    target.x = f.x + 130;
    target.stock = 1;
    const seen = new Set<string>();
    const images = new Set<number>();
    for (let tick = 0; tick < 120; tick++) {
      match.step(
        { punch: tick === 0 },
        { guard: tick <= 7, hitUp: tick === 19 },
      );
      if (playing(target) === RYUKO.counterHit) {
        if (!seen.has('start')) seen.add('start').add(`at ${tick}`);
        images.add(fighterPose(target).image!);
      }
    }
    expect(seen.has('at 26')).toBe(true);
    expect(target).toMatchObject({ stock: 0, power: 4, hits: 1 });
    expect(f.hp).toBe(LIFE - 12);
    // RYUKO's 304 to 306, his tip-2 (and its raised copy, 304's hover).
    expect([...images].sort()).toEqual([304, 305, 306]);
    expect([...images].map((i) => spec.images[i]).sort()).toEqual([
      'tip-2',
      'tip-2',
      'tip-2-up',
    ]);
  });

  it('plays Vs. CPU rounds from his CPU table, only his own moves and drawings', () => {
    // The moves of his table: RYUKO's CPU rows for the commands he keeps and
    // his own rows (spec.json `cpu`, deltaCpu.test.ts), which play his skills.
    const allowed = new Set([
      ...Object.keys(
        (
          JSON.parse(readFileSync('art/delta/game/moves.json', 'utf8')) as {
            moves: Record<string, unknown>;
          }
        ).moves,
      ).map((key) => Number(key.split('+')[0])),
      // And the actions of RYUKO's he keeps: VAULT's chase (202), the dash's
      // landing and the air dashes (his table has the keys).
      RYUKO.hitUpJump,
      RYUKO.dashLand,
      RYUKO.airDash,
      RYUKO.airBackdash,
      ...entriesOf('delta').flatMap(({ air, near, far, crouch }) => [
        air,
        near,
        far,
        crouch,
      ]),
    ]);
    const played = new Set<number>();
    for (const seed of [23, 5, 6]) {
      for (const roster of [
        ['ryuko', 'delta'],
        ['delta', 'ryuko'],
      ] as const) {
        const match = new Match('cpu', false, seed, [...roster]);
        const delta: Fighter = match.fighters[roster.indexOf('delta')];
        // An idle DELTA starts at the brink of defeat: his 80% desperation
        // cut would otherwise stretch these drawing checks past the clock.
        if (roster[0] === 'delta') delta.hp = 2;
        const foreign = new Set<number>();
        const shown = new Set<unknown>();
        for (let t = 0; t < 9000 && !match.resultReady; t++) {
          match.step({});
          // An idle DELTA would learn the CPU's moves and catch them (it
          // attacks into his catch, so it loses; a CPU DELTA does not wait for
          // that, his tables just attack, HPA-1011), and the round would never
          // reach the end these tests measure: here he remembers nothing.
          delta.memory = null;
          for (const image of foreignOf([fighterPose(delta).image]))
            foreign.add(image);
          shown.add(delta.action);
          if (delta.action === 'script')
            played.add(Number(String(delta.branch).split('+')[0]));
        }
        expect(match.resultReady, `${roster} ${seed}`).toBe(true);
        expect([...foreign], `${roster} ${seed}`).toEqual([]);
        // Played as the CPU (second), he wins; left idle (first), he goes
        // down and is KOd.
        const wins = roster[1] === 'delta';
        expect(shown.has('win'), `${roster} ${seed}`).toBe(wins);
        expect(delta.hp === 0, `${roster} ${seed}`).toBe(!wins);
        if (!wins) expect(shown.has('down')).toBe(true);
      }
    }
    expect([...played].filter((key) => !allowed.has(key))).toEqual([]);
    expect([...played]).toEqual(
      expect.arrayContaining([
        RYUKO.kick,
        RYUKO.hitUp,
        RYUKO.grab,
        RYUKO.punch3,
        // His skills (HPA-1011): LUNGE, PASS, LANCE WALL's walk-in and
        // VOLTEKKA.
        17010,
        17020,
        17042,
        17110,
      ]),
    );
  });

  it('shows only his own drawings: every frame of his moves and his clips', () => {
    const moves = JSON.parse(readFileSync('art/delta/game/moves.json', 'utf8'))
      .moves as Record<string, unknown>;
    for (const key of Object.keys(moves)) {
      const { frames } = script(key as ObjectKey, 'delta');
      expect(foreignOf(frames.map((f) => f.image)), key).toEqual([]);
    }
    const clips = CHARACTERS.delta.clips as unknown as Record<
      string,
      { image: number }[]
    >;
    for (const [name, frames] of Object.entries(clips)) {
      // RYUKO's EX darkening is a recolour of an EX mode he never enters.
      if (name === 'black') continue;
      expect(foreignOf(frames.map((f) => f.image)), name).toEqual([]);
    }
  });

  // RYUKO shows image 63 in his knockdown lie and his KO's, and 68 too: his
  // clips take the roles through spec.json's clipImages (the KO's lie is
  // his `ko`, the knockdown's his `down`).
  it('shows his KO lie and his knockdown lie, each its own drawing', () => {
    const spec = JSON.parse(
      readFileSync('art/delta/game/spec.json', 'utf8'),
    ) as {
      images: Record<string, string>;
      clipImages: Record<string, Record<string, string>>;
    };
    const swapped = new Map(
      Object.values(spec.clipImages).flatMap((images) =>
        Object.entries(images).map(([m, d]) => [10000 + Number(m), d] as const),
      ),
    );
    const drawn = (f: Fighter) => {
      const { image } = fighterPose(f);
      return swapped.get(image) ?? spec.images[image];
    };
    // Two CPU rounds to his KO (he idles, RYUKO plays): the drawings each
    // action showed.
    const shown = new Map<string, Set<string>>();
    for (const seed of [7, 10]) {
      const match = new Match('cpu', false, seed, ['delta', 'ryuko']);
      const f = match.fighters[0];
      // The check is the lie drawings, not how long the 80% desperation cut
      // takes to grind through a full bar.
      f.hp = 30;
      for (let t = 0; t < 9000 && !match.resultReady; t++) {
        match.step({});
        // He remembers nothing, so the CPU's moves land (see above).
        f.memory = null;
        const set = shown.get(String(f.action)) ?? new Set<string>();
        shown.set(String(f.action), set.add(drawn(f)));
      }
      expect(f.hp).toBe(0);
    }
    const of = (action: string) => [...(shown.get(action) ?? [])].sort();
    expect(of('koLand')).toContain('ko');
    expect(of('knockdown')).toContain('down');
    expect(of('knockdown')).not.toContain('ko');
    expect(of('koLand')).not.toContain('down');
  });
});

// Whether a flash began this tick: there was none before, or it is the other
// way, or its age began again. Call it with each tick's `armourFlash`.
function flashWatch() {
  let last: ArmourFlash | null = null;
  return (now: ArmourFlash | null) => {
    const began = !!now && (!last || last.on !== now.on || now.age < last.age);
    last = now;
    return began;
  };
}

// His armour (rules/armour.ts, spec.json `armour`): on while he shows an
// armoured drawing (anything but a plain body drawing), and for 40 ticks
// after; a flash on his chest crystal as it goes on (set-1 to 3, three ticks
// each) and played backward as it goes off; a hit (a KO's too) turns it off at
// once. The rule is authored, never recovered, and only changes what the
// screen shows: the flash is the fighter's own state, no object of the match.
// HPA-1009, Part 1: his lance skills. They play as his own moves (moves.json,
// keys 17010 to 17043): LUNGE, SPLIT and JOIN (↓→G, then G, G), PASS, BACK and
// ROUND (↓←G, then G, G), CRASH INTRUDE (F, or ↓→H; then H, H) and LANCE WALL
// (E, held; the guard that walks is rules/guardwalk.ts, tested in its own file).
describe('DELTA’s lance skills (HPA-1009)', () => {
  const [LUNGE, SPLIT, JOIN, JOIN_BLOCKED] = [17010, 17012, 17014, 17015];
  const [PASS, BACK, ROUND, ROUND_BLOCKED] = [17020, 17022, 17024, 17025];
  const CRASH = [17030, 17031, 17032];
  const WALL = { raise: 17040, stance: 17041, walk: 17042, drop: 17043 };
  const LANE = 17050;
  const DIVE_LANE = 17052;
  const G: Input = { punch: true };
  const H: Input = { kick: true };

  // A script entered as a command does, `gap` web px from RYUKO, who holds
  // `theirs(t)`, and left to play with `presses[t]` pressed on tick t: each
  // tick's action, age, whether he shows nothing, the life RYUKO lost, where
  // each stands, his pause, the lane lines drawn now (the lines of the passes,
  // and of the dive) and whether the armour is on.
  function skill(
    key: number | null,
    {
      presses = {} as Record<number, Input>,
      theirs = () => ({}) as Input,
      gap = 130,
      ticks = 200,
      side = 0,
      opponent = 'ryuko' as Who,
      before,
    }: {
      presses?: Record<number, Input>;
      theirs?: (t: number) => Input;
      gap?: number;
      ticks?: number;
      side?: number;
      opponent?: Who;
      before?: (t: number, d: ReturnType<typeof duel>) => void;
    } = {},
  ) {
    const d = duel('delta', side, gap, opponent);
    // A move entered between steps has aimed at its opponent, as the step
    // that began it would have.
    d.f.target = d.other;
    if (key !== null) enter(d.match, d.f, key);
    const drawn = (clip: number) =>
      d.match.effects.filter((e) => e.clip === clip && e.age >= 0).length;
    const rows = [];
    for (let t = 0; t < ticks; t++) {
      before?.(t, d);
      const hp = d.other.hp;
      d.step(presses[t] ?? {}, theirs(t));
      rows.push({
        t,
        action: playing(d.f),
        age: d.f.age,
        blank: fighterPose(d.f).image === 8191,
        loss: hp - d.other.hp,
        x: d.f.x,
        ox: d.other.x,
        stop: d.f.hitStop,
        // The opponent's pause: a strike that landed on his guard stops her.
        otherStop: d.other.hitStop,
        hp: d.f.hp,
        struck: d.f.struck,
        y: d.f.y,
        victim: playing(d.other),
        facing: d.f.facing,
        // Which side of him RYUKO is on: 1 in front, -1 behind.
        side: Math.sign((d.other.x - d.f.x) * d.f.facing),
        line: drawn(LANE),
        dive: drawn(DIVE_LANE),
        armour: d.f.armour,
      });
    }
    return { ...d, rows };
  }
  type Rows = ReturnType<typeof skill>['rows'];
  // The distinct actions he plays, in order.
  const played = (rows: Rows) =>
    rows
      .map((r) => r.action)
      .filter((action, i, all) => i === 0 || action !== all[i - 1]);
  // The ticks RYUKO lost life on and how much.
  const lost = (rows: Rows) =>
    rows.filter((r) => r.loss).map((r) => [r.t, r.loss] as const);
  const losses = (rows: Rows) => lost(rows).map(([, loss]) => loss);
  // What RYUKO plays, in order.
  const victims = (rows: Rows) =>
    rows
      .map((r) => String(r.victim))
      .filter((action, i, all) => i === 0 || action !== all[i - 1]);
  // The first tick of each run of ticks the test is true on.
  const starts = (rows: Rows, test: (r: Rows[number]) => boolean) =>
    rows.filter((r, i) => test(r) && !(i && test(rows[i - 1]))).map((r) => r.t);

  // The motion of a skill, pressed as a player does: down, down and toward,
  // toward, toward and the button.
  const motion = (button: 'punch' | 'kick', side: number, back = false) => {
    const toward = (side === 0) !== back ? 'right' : 'left';
    return [
      { crouch: true },
      { crouch: true, [toward]: true },
      { [toward]: true },
      { [toward]: true, [button]: true },
    ] as Input[];
  };

  it.each([0, 1])(
    'starts from ↓→G, ↓←G, ↓→H, ↓←H, F and E, and the buttons alone stay his basics (side %i)',
    (side) => {
      for (const [inputs, key] of [
        [motion('punch', side), LUNGE],
        [motion('punch', side, true), PASS],
        [motion('kick', side), CRASH[0]],
        [motion('kick', side, true), 17016],
        [
          [{ crouch: true }, { [side ? 'right' : 'left']: true, kick: true }],
          17016,
        ],
        [[{ crouch: true }, {}, { crouch: true, punch: true }], ROUND],
        [[{ iori: true }], CRASH[0]],
        [[{ ex: true }], WALL.raise],
        [[{ punch: true }], RYUKO.punch],
        [[{ kick: true }], RYUKO.kick],
      ] as const) {
        const { f, step } = duel('delta', side);
        for (const input of inputs) step(input);
        expect(playing(f), JSON.stringify(inputs)).toBe(key);
      }
      // The motion without its button starts nothing of the skills'.
      const { f, step } = duel('delta', side);
      for (const input of motion('punch', side).slice(0, 3)) step(input);
      expect(typeof playing(f)).toBe('string');
    },
  );

  it.each([0, 1])(
    'keeps PASS after a crouch and CRASH INTRUDE after a back motion (side %i)',
    (side) => {
      for (const gap of [3, 12, 21]) {
        const { f, step } = duel('delta', side);
        step({ crouch: true });
        for (let t = 0; t < gap; t++) step({});
        for (const input of motion('punch', side, true)) step(input);
        expect(playing(f), `released for ${gap} ticks`).toBe(PASS);
      }
      const { f, step } = duel('delta', side);
      for (const input of motion('kick', side, true).slice(0, 3)) step(input);
      for (const input of motion('kick', side)) step(input);
      expect(playing(f)).toBe(CRASH[0]);
    },
  );

  describe('LUNGE, SPLIT and JOIN', () => {
    it.each([0, 1])(
      'hits for 26, 24 and 42 with a press for each step, and JOIN knocks down (side %i)',
      (side) => {
        const { rows, other } = skill(LUNGE, {
          side,
          presses: { 14: G, 50: G },
          ticks: 260,
        });
        expect(played(rows)).toEqual([
          LUNGE,
          17011,
          SPLIT,
          17013,
          JOIN,
          'idle',
        ]);
        expect(losses(rows)).toEqual([26, 24, 42]);
        expect(LIFE - other.hp).toBe(92);
        // The first two hits stand RYUKO up; JOIN puts her down.
        expect(victims(rows)).toEqual([
          'idle',
          'hit',
          'sweep',
          'knockdown',
          'getUp',
          'idle',
        ]);
      },
    );

    it.each([0, 1])(
      'follows a clean midrange LUNGE but stays put on guard (side %i)',
      (side) => {
        const chain = (gap: number, guard = false) =>
          losses(
            skill(LUNGE, {
              side,
              gap,
              presses: { 14: G, 50: G },
              theirs: () => ({ guard }),
            }).rows,
          );
        expect(chain(270)).toEqual([26, 24, 42]);
        expect(chain(270, true)).toEqual([10]);
        expect(chain(300)).toEqual([26]);
      },
    );

    it('plays a step only for a press inside its window: 19 ticks for each of the second and third', () => {
      // The ticks a press makes `step` play, the first, the last and how many.
      const window = (
        press: (q: number) => Record<number, Input>,
        step: number,
        from: number,
      ) => {
        const open: number[] = [];
        for (let q = from; q < from + 40; q++)
          if (
            played(
              skill(LUNGE, { presses: press(q), ticks: 160 }).rows,
            ).includes(step)
          )
            open.push(q);
        return [open[0], open.at(-1), open.length];
      };
      expect(window((q) => ({ [q]: G }), SPLIT, 0)).toEqual([8, 26, 19]);
      expect(window((q) => ({ 14: G, [q]: G }), JOIN, 20)).toEqual([
        33, 51, 19,
      ]);
      // The third press is nothing without the second: he stands, then a
      // press is his THRUST.
      const alone = played(
        skill(LUNGE, { presses: { 40: G }, ticks: 160 }).rows,
      );
      expect(alone.slice(0, 2)).toEqual([LUNGE, 17011]);
      expect(alone).not.toContain(SPLIT);
      expect(alone).not.toContain(JOIN);
    });

    it('whiffs without a chain: a miss only recovers, and a press inside the windows changes nothing', () => {
      const { rows } = skill(LUNGE, { gap: 600, presses: { 14: G } });
      expect(played(rows)).toEqual([LUNGE, 'idle']);
      expect(losses(rows)).toEqual([]);
    });

    it.each([0, 1])(
      'chips 10, 9 and 16 through a guard, and a blocked JOIN leaves him open for 0.6 s (side %i)',
      (side) => {
        const theirs = () => ({ guard: true });
        const chain = { 14: G, 50: G };
        const one = skill(LUNGE, { side, theirs, presses: chain, ticks: 260 });
        expect(played(one.rows)).toEqual([
          LUNGE,
          17017,
          SPLIT,
          17013,
          JOIN,
          JOIN_BLOCKED,
          'idle',
        ]);
        expect(losses(one.rows)).toEqual([10, 9, 16]);
        expect(victims(one.rows)).not.toContain('knockdown');
        // Open: 60 ticks of it besides the pause of the block, and a button
        // pressed on each tick but the last twenty (a press just before he is
        // free plays as he is) starts nothing.
        const open = one.rows.filter((r) => r.action === JOIN_BLOCKED);
        expect(open.filter((r) => !r.stop)).toHaveLength(60);
        const mashed = skill(LUNGE, {
          side,
          theirs,
          presses: {
            ...chain,
            ...Object.fromEntries(
              open
                .slice(0, -20)
                .map(({ t }) => [t, t % 2 ? { punch: true } : { kick: true }]),
            ),
          },
          ticks: 260,
        });
        expect(played(mashed.rows)).toEqual(played(one.rows));
      },
    );
  });

  it.each([0, 1])(
    '↓↓G starts ROUND directly without stocks, with the same hit and guard recovery (side %i)',
    (side) => {
      const round = (guard: boolean) =>
        skill(null, {
          side,
          presses: {
            0: { crouch: true },
            2: { crouch: true },
            3: { crouch: true, punch: true },
          },
          before: (t, d) => {
            if (!t) d.f.stock = 0;
          },
          theirs: () => ({ guard }),
        });
      const hit = round(false);
      expect(hit.rows[3].action).toBe(ROUND);
      expect(lost(hit.rows)).toEqual([[17, 42]]);
      expect(victims(hit.rows)).toContain('knockdown');
      const blocked = round(true);
      expect(losses(blocked.rows)).toEqual([16]);
      expect(
        blocked.rows.filter((r) => r.action === ROUND_BLOCKED && !r.stop),
      ).toHaveLength(50);
    },
  );

  it('knocks down both opponents with the same ROUND in CHAOS', () => {
    const battle = structuredClone(brChaosBattle('delta', 1));
    for (const slot of battle.slots)
      if (slot) slot.player = ROSTER.indexOf('ryuko');
    const match = Match.story('delta', battle, 1, undefined, undefined, true);
    while (match.roundTicks < match.fightTick) match.step({}, {});
    const [delta] = match.fighters;
    const rivals = match.enemiesOfOne.filter((f) => f.shown);
    expect(rivals).toHaveLength(2);
    rivals[0].x = delta.x - 100;
    rivals[1].x = delta.x + 100;
    match.step({ command: 8 }, {});
    for (let t = 0; t < 16; t++) match.step({}, {});
    for (const rival of rivals) {
      expect(rival.maxHp - rival.hp).toBe(42);
      expect(rival.action).toBe('sweep');
    }
  });

  it.each([0, 1])(
    'one ↓←H starts REAP once from neutral and out of THRUST hit-stop (side %i)',
    (side) => {
      for (const cancel of [false, true]) {
        const { f, other, step } = duel('delta', side);
        if (cancel) {
          step(G);
          for (let t = 1; t < 14; t++) step({});
          expect(playing(f)).toBe(179);
          expect(f.hitStop).toBeGreaterThan(0);
        }
        const power = f.power;
        const hp = other.hp;
        for (const input of motion('kick', side, true)) step(input);
        // THRUST releases the buffered motion on tick 22.
        if (cancel) for (let t = 18; t <= 22; t++) step({});
        expect(playing(f)).toBe(17016);
        expect(f.age).toBe(0);
        for (let t = 1; t <= 18; t++) {
          expect(other.hp).toBe(hp);
          step({});
        }
        expect(f.power).toBe(power + 6);
        expect(other.hp).toBe(hp - 40);
      }
    },
  );

  it.each([0, 1])(
    'REAP slides into a low knockdown and can be blocked crouching (side %i)',
    (side) => {
      const reap = (theirs: Input, gap = 240) =>
        skill(null, {
          side,
          gap,
          theirs: () => theirs,
          presses: { 0: { command: 7 } },
        });
      const standing = reap({ guard: true });
      expect(lost(standing.rows)).toEqual([[18, 40]]);
      expect(victims(standing.rows)).toContain('knockdown');
      const blocked = reap({ guard: true, crouch: true });
      expect(losses(blocked.rows)).toEqual([16]);
      expect(blocked.rows[61].victim).toBe('crouchGuard');
      expect(blocked.rows[65].action).toBe(17016);
      // She recovers first but is pushed out of jab range, even up close.
      const jab = skill(null, {
        side,
        gap: 100,
        presses: { 0: { command: 7 } },
        theirs: (t) =>
          t < 61 ? { guard: true, crouch: true } : t === 61 ? G : {},
        ticks: 100,
      });
      expect(jab.rows[61].victim).toBe(RYUKO.punch);
      expect(Math.abs(jab.rows[61].ox - jab.rows[61].x)).toBeGreaterThan(300);
      expect(jab.f.hp).toBe(jab.f.maxHp);
      expect(victims(blocked.rows)).not.toContain('knockdown');
      const miss = reap({}, 380);
      expect(losses(miss.rows)).toEqual([]);
      expect(miss.rows.find((r) => r.action === 'idle')?.t).toBe(56);
      expect(Math.abs(miss.f.x - miss.rows[0].x)).toBeCloseTo(84, 0);
    },
  );

  describe('PASS, BACK and ROUND', () => {
    it.each([0, 1])(
      'requires a new guard direction after blocking PASS (side %i)',
      (side) => {
        for (const gap of [80, 130, 190, 250]) {
          const defend = (reverse: boolean) =>
            skill(PASS, {
              side,
              gap,
              presses: { 14: G, 54: G },
              ticks: 150,
              theirs: (t) =>
                (side === 0) !== (reverse && t >= 48)
                  ? { right: true }
                  : { left: true },
            });
          expect(losses(defend(false).rows), String(gap)).toEqual([9, 28, 42]);
          expect(losses(defend(true).rows), String(gap)).toEqual([9, 11, 16]);
        }
      },
    );

    it.each([0, 1])(
      'hits for 24, 28 and 42 with a press for each step, and ROUND knocks down (side %i)',
      (side) => {
        const { rows, other } = skill(PASS, {
          side,
          presses: { 14: G, 50: G },
          ticks: 260,
        });
        expect(played(rows)).toEqual([
          PASS,
          17021,
          BACK,
          17023,
          ROUND,
          'turn',
          'idle',
        ]);
        expect(losses(rows)).toEqual([24, 28, 42]);
        expect(LIFE - other.hp).toBe(94);
        expect(victims(rows)).toEqual([
          'idle',
          'hit',
          'sweep',
          'knockdown',
          'getUp',
          'turn',
          'idle',
        ]);
      },
    );

    it('plays a step only for a press inside its window: 19 ticks for each of the second and third', () => {
      const window = (
        press: (q: number) => Record<number, Input>,
        step: number,
        from: number,
      ) => {
        const open: number[] = [];
        for (let q = from; q < from + 40; q++)
          if (
            played(
              skill(PASS, { presses: press(q), ticks: 160 }).rows,
            ).includes(step)
          )
            open.push(q);
        return [open[0], open.at(-1), open.length];
      };
      expect(window((q) => ({ [q]: G }), BACK, 0)).toEqual([6, 24, 19]);
      expect(window((q) => ({ 14: G, [q]: G }), ROUND, 20)).toEqual([
        33, 51, 19,
      ]);
    });

    // BACK carries him through RYUKO to her other side, as his pass-through
    // body lets him, and stabs behind him there; he keeps the way he faced,
    // so RYUKO stands behind him until his turn. She keeps hers too, so her
    // guard is held the other way now: the way she held it before the step
    // no longer guards, and the new way does.
    it.each([0, 1])(
      'steps BACK past RYUKO to her other side, and her guard must switch sides (side %i)',
      (side) => {
        const away = side ? 'left' : 'right';
        const toward = side ? 'right' : 'left';
        const stab = (held: Input) =>
          skill(BACK, { side, gap: 150, theirs: () => held, ticks: 80 });
        const { rows } = stab({});
        const hit = rows.find((r) => r.loss)!;
        // In front of him until the step, then behind him, he faces on.
        expect(rows[0].side).toBe(1);
        expect(hit).toMatchObject({ loss: 28, side: -1 });
        expect(hit.facing).toBe(rows[0].facing);
        expect(played(rows)).toEqual([BACK, 17023, 'turn', 'idle']);
        // He stands on the far side, turned to her, once it is over.
        expect(rows.at(-1)).toMatchObject({ side: 1 });
        // She guards held with the guard pose, whichever way she faces; held
        // back the old way it does not guard, and the new way it does (the
        // chip of 28 at 40% is 11).
        expect(losses(stab({ guard: true }).rows)).toEqual([11]);
        expect(losses(stab({ [away]: true }).rows)).toEqual([28]);
        expect(losses(stab({ [toward]: true }).rows)).toEqual([11]);
        // Before the step it is the old way that guards: LUNGE from the same
        // side is chipped for 10 when the back is held away, and hits for 26
        // when it is held the other way.
        const lunge = (held: Input) =>
          skill(LUNGE, { side, gap: 105, theirs: () => held, ticks: 40 });
        expect(losses(lunge({ [away]: true }).rows)).toEqual([10]);
        expect(losses(lunge({ [toward]: true }).rows)).toEqual([26]);
      },
    );

    it('strikes both sides with ROUND, and knocks down', () => {
      for (const side of [0, 1]) {
        for (const [where, gap] of [
          ['in front', 130],
          ['behind', -60],
        ] as const) {
          const { rows, f, other } = skill(ROUND, {
            side,
            gap,
            ticks: 160,
            before: (t, d) => {
              // She faces him either way.
              if (t === 0)
                d.other.facing = (-d.f.facing * (gap < 0 ? -1 : 1)) as 1 | -1;
            },
          });
          expect(losses(rows), `${where}, side ${side}`).toEqual([42]);
          expect(victims(rows)).toEqual(
            expect.arrayContaining(['sweep', 'knockdown']),
          );
          expect(f.facing).not.toBe(0);
          expect(other.hp).toBe(LIFE - 42);
        }
      }
    });

    it('chips 9, 11 and 16 through a guard, and a blocked ROUND leaves him open for 0.5 s', () => {
      const theirs = () => ({ guard: true });
      const chain = { 14: G, 50: G };
      const one = skill(PASS, { theirs, presses: chain, ticks: 260 });
      expect(played(one.rows)).toEqual([
        PASS,
        17026,
        BACK,
        17023,
        ROUND,
        ROUND_BLOCKED,
        'turn',
        'idle',
      ]);
      expect(losses(one.rows)).toEqual([9, 11, 16]);
      expect(victims(one.rows)).not.toContain('knockdown');
      const open = one.rows.filter((r) => r.action === ROUND_BLOCKED);
      expect(open.filter((r) => !r.stop)).toHaveLength(50);
      const mashed = skill(PASS, {
        theirs,
        presses: {
          ...chain,
          ...Object.fromEntries(
            open
              .slice(0, -20)
              .map(({ t }) => [t, t % 2 ? { punch: true } : { kick: true }]),
          ),
        },
        ticks: 260,
      });
      expect(played(mashed.rows)).toEqual(played(one.rows));
    });
  });

  // He leaves the screen (crash-3's flights are offsets of the drawing; he
  // stays where he leapt) and the lane line of each pass shows before it.
  describe('CRASH INTRUDE', () => {
    // Presses H for the second and third step as the gates read them: each
    // from the pass before it (the second 82 to 119 for the first pass, the
    // third 38 ticks from its own).
    const chain = { 100: H, 180: H };
    const full = (opts: Parameters<typeof skill>[1] = {}) =>
      skill(CRASH[0], { presses: chain, ticks: 330, ...opts });
    // The first tick of the skid, the last of a landing (the first he moves
    // from standing), and the tick he stands again.
    const landing = (rows: Rows, after = 0) =>
      rows.findIndex(
        (r, i) =>
          i > after && !r.blank && !rows[i - 1].blank && r.x !== rows[i - 1].x,
      );
    const stands = (rows: Rows) => rows.findIndex((r) => r.action === 'idle');

    it.each([0, 1])(
      'plays three passes for 40, 40 and 60, each with its own press, the dive knocking down (side %i)',
      (side) => {
        const { rows, other } = full({ side });
        expect(played(rows)).toEqual([...CRASH, 'idle']);
        expect(losses(rows)).toEqual([40, 40, 60]);
        expect(LIFE - other.hp).toBe(140);
        expect(victims(rows)).toEqual(
          expect.arrayContaining(['hit', 'sweep', 'knockdown']),
        );
      },
    );

    it('needs a press for the next pass, and without it drops back in where he left', () => {
      // The tick he shows again after `from`, once the wait for a press is over.
      const returns = (rows: Rows, from: number) =>
        rows.findIndex((r, i) => i > from && !r.blank && rows[i - 1].blank);
      for (const side of [0, 1]) {
        const one = skill(CRASH[0], { side, ticks: 260 });
        expect(played(one.rows)).toEqual([CRASH[0], 'idle']);
        expect(losses(one.rows)).toEqual([40]);
        const back = returns(one.rows, 85);
        expect(back).toBeGreaterThan(100);
        expect(one.rows[back].x).toBe(one.rows[0].x);
        // The same after the second pass.
        const two = skill(CRASH[0], { side, presses: { 100: H }, ticks: 330 });
        expect(played(two.rows)).toEqual([CRASH[0], CRASH[1], 'idle']);
        expect(losses(two.rows)).toEqual([40, 40]);
        const again = returns(two.rows, 160);
        expect(again).toBeGreaterThan(170);
        expect(two.rows[again].x).toBe(two.rows[0].x);
      }
    });

    it('shows the lane line for 0.5 s before each pass, then the pass the tick after', () => {
      for (const side of [0, 1]) {
        const { rows } = full({ side });
        const lines = starts(rows, (r) => r.line > 0);
        const dives = starts(rows, (r) => r.dive > 0);
        expect(lines).toHaveLength(2);
        expect(dives).toHaveLength(1);
        for (const [at, key] of [
          [lines[0], 'line'],
          [lines[1], 'line'],
          [dives[0], 'dive'],
        ] as const) {
          // Fifty ticks of it (the line of a pass is 20 tiles, the dive's
          // one), he shows nothing all that time and is there on the next.
          for (let t = at; t < at + 50; t++) {
            expect(rows[t][key], `${key} ${at} + ${t - at}`).toBe(
              key === 'line' ? 20 : 1,
            );
            expect(rows[t].blank).toBe(true);
          }
          expect(rows[at + 50][key]).toBe(0);
          expect(rows[at + 50].blank).toBe(false);
        }
        // Each pass is after its own line: the hits come after it.
        const hits = lost(rows).map(([t]) => t);
        expect(hits[0]).toBeGreaterThan(lines[0] + 50);
        expect(hits[1]).toBeGreaterThan(lines[1] + 50);
        expect(hits[2]).toBeGreaterThan(dives[0] + 50);
      }
    });

    // A super's pause holds him (his script stops) but not an object that
    // does not hold: the lines hold through it (freeze: "hold"), and each is
    // up to the tick before its pass shows, as without a pause.
    it('keeps each lane line up through the opponent’s super, until its pass shows', () => {
      for (const [key, line] of [
        [CRASH[0], 'line'],
        [CRASH[1], 'line'],
        [CRASH[2], 'dive'],
      ] as const) {
        for (const side of [0, 1]) {
          const beam = (t: number, d: ReturnType<typeof duel>) => {
            if (t !== 30) return;
            d.other.power = 3000;
            d.other.stock = 3;
            enter(d.match, d.other, RYUKO.megaBeam);
          };
          const calm = skill(key, { side, ticks: 100 }).rows;
          const paused = skill(key, { side, ticks: 300, before: beam }).rows;
          const label = `${line} of ${key}, side ${side}`;
          for (const rows of [calm, paused]) {
            const shown = rows.findIndex(
              (r, i) => i > 24 && !r.blank && rows[i - 1].blank,
            );
            const last = rows.map((r) => r[line] > 0).lastIndexOf(true);
            expect(last, label).toBe(shown - 1);
          }
          // The pause was long (the beam's 75 ticks), and the line went on
          // through it, whole tiles and all.
          const held = paused.filter((r) => r[line] > 0);
          expect(held.length, label).toBeGreaterThan(100);
          expect(
            held.every((r) => r[line] === (line === 'line' ? 20 : 1)),
            label,
          ).toBe(true);
        }
      }
    });

    // The press for the next pass is read for 20 ticks from the end of the
    // pass (the stop of a blow that ends the round holds those ticks still, so
    // that press is made after it); a round decided before then, by the pass
    // itself or on the clock, plays none: the pass entered on a press checks the
    // round first and he drops back in (17033), with no lane line. Without a
    // press he drops in as the window ends, up to 0.2 s later.
    it('plays no further pass once the round is decided', () => {
      for (const side of [0, 1]) {
        // Her one life point leaves the pass a KO.
        const kill = (t: number, d: ReturnType<typeof duel>) => {
          if (t === 0) d.other.hp = 1;
        };
        // Each pass, the pass its press enters, and the press: after the stop
        // of the KO, and in the window when the round goes on.
        for (const [key, next, at, early] of [
          [CRASH[0], CRASH[1], 150, 100],
          [CRASH[1], CRASH[2], 125, 80],
        ] as const) {
          const label = `${key}, side ${side}`;
          const ko = skill(key, {
            side,
            presses: { [at]: H },
            ticks: 300,
            before: kill,
          });
          expect(ko.match.winner, label).not.toBeNull();
          expect(played(ko.rows).slice(0, 2), label).toEqual([key, 17033]);
          expect(played(ko.rows), label).not.toContain(next);
          expect(
            ko.rows.slice(at).every((r) => !r.line && !r.dive),
            label,
          ).toBe(true);
          expect(
            played(skill(key, { side, presses: { [early]: H } }).rows),
            label,
          ).toContain(next);
        }
      }
    });

    // The check at the start of a pass sees the round only as the pass begins:
    // one decided during the warning (the clock runs out, as it does here;
    // practice has none, so the match plays Vs. CPU's) is seen again as the
    // warning ends, at the tick of the sweep's first box and before the dive's
    // place. He drops in where he left (17033) and takes the result (a draw),
    // with no box made and no one struck.
    it('plays no sweep or dive when the clock runs out during its warning', () => {
      for (const side of [0, 1]) {
        // Pass 1's warning is ticks 24 to 75, the others' 0 to 51: the round
        // is decided (global 15 reads 100, 3 ticks after the clock) at 40 and 20.
        for (const [key, out] of [
          [CRASH[0], 37],
          [CRASH[1], 17],
          [CRASH[2], 17],
        ] as const) {
          const label = `${key}, side ${side}`;
          let boxed = false;
          let x = 0;
          const run = skill(key, {
            side,
            before: (t, d) => {
              if (t === 0) {
                d.match.mode = 'cpu';
                d.match.ticks = 6000 - out;
                x = d.f.x;
              }
              boxed ||= !!d.f.box || d.f.boxes.some(Boolean);
            },
          });
          expect(run.match.winner, label).toBe('draw');
          expect(played(run.rows), label).toEqual([key, 17033, 'draw']);
          expect(boxed, label).toBe(false);
          expect(losses(run.rows), label).toEqual([]);
          // Where he left, but for the landing's skid of 20 source px.
          expect(run.f.y, label).toBe(0);
          expect((run.f.x - x) * run.f.facing, label).toBeCloseTo(30, 0);
        }
      }
    });

    // Reading (HPA-1009 review): a guard holds back from the nearest fighter,
    // his body, which stays where he leapt for all three passes; so pass 2,
    // which flies in from the far side, is held the way pass 1 is (away from
    // where he leapt, which is toward where pass 2 comes from). His position
    // does not travel with a pass.
    it('guards both passes by holding back from where he leapt', () => {
      for (const side of [0, 1]) {
        const away = side ? 'left' : 'right';
        const toward = side ? 'right' : 'left';
        for (const key of [CRASH[0], CRASH[1]]) {
          const lost = (held: Input) => {
            // She stands her ground, whichever way she holds.
            let x = 0;
            const { rows } = skill(key, {
              side,
              ticks: 140,
              theirs: () => held,
              before: (t, d) => {
                if (t === 0) x = d.other.x;
                d.other.x = x;
              },
            });
            return losses(rows);
          };
          expect(lost({ [away]: true }), `${key} away, side ${side}`).toEqual([
            16,
          ]);
          expect(
            lost({ [toward]: true }),
            `${key} toward, side ${side}`,
          ).toEqual([40]);
        }
      }
    });

    // Reading (HPA-1009 review): the first pass is one authored box kind
    // (0x200) that passes over a crouching fighter, whatever the height of
    // his crouching boxes (SIN, REMU, Z-MEGA, SHIN-Z, TTRO and ASTROMAN
    // crouch with boxes topping out at -175 to -285, a crouching RYUKO's at
    // -154), and its strip
    // reaches every standing fighter, KAY's idle head included.
    it('first pass: costs 40 to any standing fighter, nothing to one holding down', () => {
      // Every fighter the game seats (the practice dummy and his own mirror
      // included), on both sides, at a 300 px gap: the ones it got wrong.
      const wrong: string[] = [];
      for (const opponent of Object.keys(CHARACTERS) as Who[]) {
        for (const side of [0, 1]) {
          const first = (theirs: Input) =>
            losses(
              skill(CRASH[0], {
                side,
                gap: 300,
                ticks: 100,
                opponent,
                theirs: () => theirs,
              }).rows,
            );
          if (first({}).join() !== '40')
            wrong.push(`${opponent} ${side} stands`);
          if (first({ crouch: true }).length)
            wrong.push(`${opponent} ${side} holds down`);
        }
      }
      expect(wrong).toEqual([]);
    });

    it('0x200 passes over a fighter crouching on the ground only', () => {
      const { f } = duel('delta');
      const box = { x: 0, y: 0, w: 1, h: 1, damage: 1, kind: 0x200 };
      const passes = (kind: number, down: boolean) =>
        Boolean(skips({ ...box, kind }, f, down));
      expect(passes(0x200, true), 'crouching').toBe(true);
      expect(passes(0x200, false), 'standing').toBe(false);
      // A box without the bit meets a crouching fighter.
      expect(passes(5, true), 'no bit').toBe(false);
      // Down held in the air (or still rising) is no crouch to pass over.
      f.y = -40;
      expect(passes(0x200, true), 'airborne with down held').toBe(false);
      f.y = 0;
      f.vy = -5;
      expect(passes(0x200, true), 'rising with down held').toBe(false);
    });

    it('hits at his head and a duck misses; hits along the floor and a jump misses', () => {
      for (const side of [0, 1]) {
        // The first pass (the lance at his head) passes over a crouching RYUKO.
        expect(losses(skill(CRASH[0], { side, ticks: 100 }).rows)).toEqual([
          40,
        ]);
        expect(
          losses(
            skill(CRASH[0], {
              side,
              ticks: 100,
              theirs: () => ({ crouch: true }),
            }).rows,
          ),
        ).toEqual([]);
        // The second (along the floor, back the other way) passes under a
        // jumping one, and over none that ducks.
        expect(losses(skill(CRASH[1], { side, ticks: 100 }).rows)).toEqual([
          40,
        ]);
        expect(
          losses(
            skill(CRASH[1], {
              side,
              ticks: 100,
              theirs: () => ({ crouch: true }),
            }).rows,
          ),
        ).toEqual([40]);
        const jumped = skill(CRASH[1], {
          side,
          ticks: 100,
          theirs: (t) => ({ jump: t === 30 }),
        });
        expect(losses(jumped.rows)).toEqual([]);
        expect(
          jumped.rows.some((r) => String(r.victim).startsWith('jump')),
        ).toBe(true);
      }
    });

    it('dives where RYUKO stood when the line showed, and hits whoever is still there', () => {
      for (const side of [0, 1]) {
        // She stays: the dive hits her, for 60, and puts her down.
        const stays = skill(CRASH[2], { side, ticks: 200 });
        expect(losses(stays.rows)).toEqual([60]);
        expect(victims(stays.rows)).toEqual(
          expect.arrayContaining(['sweep', 'knockdown']),
        );
        // She walks off while it shows (a hundred px or so): he comes down
        // where she was, and the dive misses.
        const away = side ? 'left' : 'right';
        const gone = skill(CRASH[2], {
          side,
          ticks: 200,
          theirs: () => ({ [away]: true }),
        });
        const spot = gone.rows[0].ox;
        const lands = gone.rows.find(
          (r, i) => i && !r.blank && gone.rows[i - 1].blank,
        )!;
        expect(Math.abs(lands.x - spot)).toBeLessThanOrEqual(6);
        expect(Math.abs(gone.rows[49].ox - spot)).toBeGreaterThan(80);
        expect(losses(gone.rows)).toEqual([]);
      }
    });

    it('cannot be hit while he is off screen, and acts on nothing pressed there', () => {
      for (const side of [0, 1]) {
        const strikes = (t: number, d: ReturnType<typeof duel>) => {
          // RYUKO stands by where he left and strikes with her punch and her
          // IORI, again and again, from the first tick he shows nothing.
          if (t === 0) d.other.x = d.f.x + 70 * d.f.facing;
          if (t >= 24 && t % 15 === 0)
            enter(d.match, d.other, t % 30 ? RYUKO.iori : RYUKO.punch);
        };
        // The same strike meets him as he crouches.
        const crouching = skill(CRASH[0], {
          side,
          ticks: 12,
          before: (t, d) => {
            if (t === 0) d.other.x = d.f.x + 70 * d.f.facing;
            if (t === 0) enter(d.match, d.other, RYUKO.punch);
          },
        });
        expect(crouching.rows.at(-1)!.hp).toBeLessThan(550);
        // Off screen the 50 ticks of lead go by with nothing touching him, and
        // buttons pressed all through them (but the next step's, which the
        // gate takes only after the pass) change nothing.
        const mash = Object.fromEntries(
          Array.from({ length: 46 }, (_, i) => [
            24 + i,
            [{ punch: true }, { kick: true }, { throw: true }, { jump: true }][
              i % 4
            ],
          ]),
        );
        const off = skill(CRASH[0], {
          side,
          ticks: 74,
          before: strikes,
          presses: mash,
        });
        expect(off.rows.every((r) => r.hp === 550)).toBe(true);
        expect(played(off.rows)).toEqual([CRASH[0]]);
        expect(off.rows.slice(24, 74).every((r) => r.blank)).toBe(true);
      }
    });

    it('lands skidding, open for 0.33 s whether the pass hit or not', () => {
      for (const side of [0, 1]) {
        const away = side ? 'left' : 'right';
        for (const [name, run, skid] of [
          ['pass 1, hit', skill(CRASH[0], { side, ticks: 260 }), true],
          [
            'pass 1, missed',
            skill(CRASH[0], { side, ticks: 260, gap: 700 }),
            true,
          ],
          ['dive, hit', skill(CRASH[2], { side, ticks: 200 }), false],
          [
            'dive, missed',
            skill(CRASH[2], {
              side,
              ticks: 200,
              theirs: () => ({ [away]: true }),
            }),
            true,
          ],
        ] as const) {
          const { rows } = run;
          const down = landing(rows);
          const end = stands(rows);
          expect(down, name).toBeGreaterThan(0);
          // From the first tick of the skid to the first he stands, 33 ticks
          // of the move (a pause, the dive's hit, holds its age).
          expect(rows[end - 1].age - rows[down].age + 1, name).toBe(33);
          // He skids on 20 source px with it (a hit's push moves him too).
          if (skid)
            expect(
              ((rows[end - 1].x - rows[down - 1].x) * rows[0].facing) / 1.5,
              name,
            ).toBeCloseTo(20, 1);
        }
      }
    });

    it('chips 16, 16 and 24 through a guard: each pass an ordinary hit that can be guarded', () => {
      const { rows } = full({ theirs: () => ({ guard: true }) });
      expect(played(rows)).toEqual([...CRASH, 'idle']);
      expect(losses(rows)).toEqual([16, 16, 24]);
      expect(victims(rows)).not.toContain('knockdown');
    });

    it('keeps the armour on through the passes, off screen too', () => {
      const { rows } = full();
      const end = stands(rows);
      expect(rows.slice(2, end).every((r) => r.armour > 0)).toBe(true);
      expect(rows.slice(2, end).some((r) => r.blank)).toBe(true);
    });
  });

  // The guard that walks is rules/guardwalk.ts (its own tests are in
  // rules/guardwalk.test.ts): here it is his, from spec.json's `guardWalk`.
  describe('LANCE WALL', () => {
    const E: Input = { ex: true };
    // E held from tick 0 until `until` (and `with` held from `from` on).
    const held =
      (until: number, extra: Input = {}, from = 0) =>
      (t: number): Input => ({
        ...(t < until ? E : {}),
        ...(t >= from && t < until ? extra : {}),
      });
    const hold = (
      until: number,
      extra: Input = {},
      opts: Parameters<typeof skill>[1] = {},
      from = 0,
    ) => {
      const input = held(until, extra, from);
      const ticks = opts.ticks ?? 160;
      return skill(null, {
        ...opts,
        ticks,
        presses: Object.fromEntries(
          Array.from({ length: ticks }, (_, t) => [t, input(t)]),
        ),
      });
    };

    it.each([0, 1])(
      'raises in 0.1 s, stands guarding while E is held, and drops in 0.08 s (side %i)',
      (side) => {
        const { rows, f } = hold(60, {}, { side, ticks: 100 });
        expect(played(rows)).toEqual([
          WALL.raise,
          WALL.stance,
          WALL.drop,
          'idle',
        ]);
        const count = (key: unknown) =>
          rows.filter((r) => r.action === key).length;
        expect([
          count(WALL.raise),
          count(WALL.stance),
          count(WALL.drop),
        ]).toEqual([10, 50, 8]);
        expect(f.hp).toBe(550);
        // Let go before it is up, the raise plays out and then it drops.
        const early = hold(5, {}, { side, ticks: 100 });
        expect(played(early.rows)).toEqual([WALL.raise, WALL.drop, 'idle']);
        expect(early.rows.filter((r) => r.action === WALL.raise)).toHaveLength(
          10,
        );
      },
    );

    it('is a guard only standing up: not raised, not dropped, and free for the move memory then', () => {
      const d = duel('delta', 0, 300);
      const rows: [unknown, boolean][] = [];
      for (let t = 0; t < 100; t++) {
        d.step(t < 60 ? E : {});
        rows.push([playing(d.f), guardWalkUp(d.f)]);
      }
      expect(rows.filter(([, up]) => up).map(([key]) => key)).toEqual(
        Array(50).fill(WALL.stance),
      );
      expect(rows.some(([key, up]) => key === WALL.raise && up)).toBe(false);
      expect(rows.some(([key, up]) => key === WALL.drop && up)).toBe(false);
    });

    it.each([0, 1])(
      'walks forward at half his walk speed, 1.15 source px a tick, and stands when forward is let go (side %i)',
      (side) => {
        const forward = side ? 'left' : 'right';
        const walking = hold(
          70,
          { [forward]: true },
          { side, ticks: 90, gap: 600 },
          25,
        );
        expect(played(walking.rows)).toEqual([
          WALL.raise,
          WALL.stance,
          WALL.walk,
          WALL.drop,
          'idle',
        ]);
        const steps = walking.rows.filter((r) => r.action === WALL.walk);
        // 45 ticks of it, each the same distance: half RYUKO's walk of 2.3.
        expect(steps).toHaveLength(45);
        const first = walking.rows.findIndex((r) => r.action === WALL.walk);
        const travelled =
          ((walking.rows[first + 44].x - walking.rows[first - 1].x) *
            walking.f.facing) /
          1.5;
        expect(travelled / 45).toBeCloseTo(1.15, 2);
        const normal = run(() => ({ right: true }), {
          side: 0,
          gap: 600,
          ticks: 60,
        });
        expect(normal.travel / 60).toBeGreaterThan(2.2);
        expect(travelled / 45).toBeCloseTo(normal.travel / 60 / 2, 1);
      },
    );

    it('cannot walk back, jump, crouch or attack until it drops', () => {
      for (const side of [0, 1]) {
        const forward = side ? 'left' : 'right';
        const back = side ? 'right' : 'left';
        for (const extra of [
          { [back]: true },
          { jump: true },
          { crouch: true },
          { punch: true },
          { kick: true },
          { throw: true },
          { hitUp: true },
          { dash: true },
          { iori: true },
          { [back]: true, jump: true },
          { [forward]: true, jump: true },
        ] as Input[]) {
          const { rows } = hold(80, extra, { side, ticks: 80, gap: 600 }, 25);
          const label = `${JSON.stringify(extra)}, side ${side}`;
          // Only forward does anything: it walks. Nothing leaves the floor.
          expect(played(rows), label).toEqual(
            extra[forward]
              ? [WALL.raise, WALL.stance, WALL.walk]
              : [WALL.raise, WALL.stance],
          );
          expect(
            rows.every((r) => r.y === 0),
            label,
          ).toBe(true);
          if (!extra[forward]) expect(rows.at(-1)!.x, label).toBe(rows[0].x);
        }
      }
    });

    // The guard holds against what comes from in front, high, low or a
    // launcher, a melee strike or a shot, with the striker's own chip (where
    // the box has chip) and no reaction: he stands (or walks on).
    it.each([0, 1])(
      'guards strikes and shots from the front at any height, with chip and no reaction (side %i)',
      (side) => {
        const chip = (damage: number) =>
          Math.max(1, Math.trunc((damage * CHARACTERS.ryuko.chip) / 100));
        const forward = side ? 'left' : 'right';
        // [name, the script, web px away, the life it takes, whose]: the
        // sweeps are ones whose standing guard answers with a hit (the guard
        // is the crouching one's then), 30 of the roster's fighters have them.
        const strikes: [string, number, number, number, Who?][] = [
          ['punch', RYUKO.punch, 70, 0],
          ['crouching kick', RYUKO.crouchKick, 70, 0],
          ['hit up', RYUKO.hitUp, 70, 0],
          ['IORI', RYUKO.iori, 70, chip(15)],
          ['axe thrown', RYUKO.axeThrow, 200, 6],
          ['ZOMA’s sweep', 189, 70, 0, 'zoma'],
          ['GIGI’s sweep', 194, 70, 0, 'gigi'],
          ['SOU’s sweep', 199, 70, 0, 'sou'],
        ];
        for (const [name, key, from, lose, opponent] of strikes) {
          for (const walks of [false, true]) {
            const { rows } = hold(
              100,
              walks ? { [forward]: true } : {},
              {
                side,
                opponent,
                gap: from * 1.5,
                ticks: 100,
                before: (t, d) => {
                  if (t === 40) {
                    d.other.power = 3000;
                    enter(d.match, d.other, key);
                  }
                },
              },
              25,
            );
            const label = `${name}${walks ? ' walking' : ''}, side ${side}`;
            expect(played(rows), label).toEqual(
              walks
                ? [WALL.raise, WALL.stance, WALL.walk]
                : [WALL.raise, WALL.stance],
            );
            expect(rows.at(-1)!.hp, label).toBe(550 - lose);
            expect(rows.at(-1)!.struck, label).toBe(0);
            // The strike did land, on his guard: it stopped the striker.
            expect(
              rows.some((r) => r.otherStop > 0),
              label,
            ).toBe(true);
          }
        }
      },
    );

    it('lets a throw through, and a strike or a shot from behind, which end the guard', () => {
      for (const side of [0, 1]) {
        for (const [name, key, behind] of [
          ['grab', RYUKO.grab, false],
          ['punch', RYUKO.punch, true],
          ['axe', RYUKO.axeThrow, true],
        ] as const) {
          const { rows } = hold(
            300,
            {},
            {
              side,
              gap: 70 * 1.5,
              ticks: 300,
              before: (t, d) => {
                // She comes round behind him once the guard is up (he turns to
                // whoever is behind him only while he stands free).
                if (t === 30 && behind) {
                  d.other.x = d.f.x - 70 * 1.5 * d.f.facing;
                  d.other.facing = d.f.facing;
                }
                if (t === 40) {
                  d.other.power = 3000;
                  enter(d.match, d.other, key);
                }
              },
            },
          );
          const label = `${name}, side ${side}`;
          const at = rows.findIndex(
            (r) => r.action !== WALL.raise && r.action !== WALL.stance,
          );
          expect(at, label).toBeGreaterThan(40);
          expect(rows.at(-1)!.hp, label).toBeLessThan(550);
          // The guard is over: E is held, and nothing raises it again until
          // it is pressed again.
          const over = rows.slice(at).map((r) => r.action);
          for (const key of Object.values(WALL))
            expect(over, label).not.toContain(key);
        }
      }
    });

    it('keeps the armour on from the first tick to the last', () => {
      const { rows } = hold(60, {}, { ticks: 75 });
      expect(rows.slice(2).every((r) => r.armour > 0)).toBe(true);
    });
  });
});

describe('DELTA’s armour', () => {
  // `input` for `ticks` on side `side`: his armour value after each tick
  // (0 off, else 1 + the linger left), each flash as it starts, `[tick, way,
  // ticks it showed]` (it holds while he is stopped by a hit) and the flash
  // itself then (`starts`), the drawing he shows and the one he is drawn
  // with. `before(t, duel)` runs ahead of each tick (to
  // move RYUKO in).
  function wear(
    input: (t: number) => Input,
    {
      theirs = () => ({}),
      gap = 600,
      ticks = 200,
      side = 0,
      before,
    }: {
      theirs?: (t: number) => Input;
      gap?: number;
      ticks?: number;
      side?: number;
      before?: (t: number, d: ReturnType<typeof duel>) => void;
    } = {},
  ) {
    const d = duel('delta', side, gap);
    const armour: number[] = [];
    const flashes: [number, 'on' | 'off', number][] = [];
    const starts: ArmourFlash[] = [];
    const drawn: number[] = [];
    const shown: number[] = [];
    // His pause each tick (-1 while a throw holds him) and whether a flash plays.
    const stops: number[] = [];
    const flashing: boolean[] = [];
    const began = flashWatch();
    for (let t = 0; t < ticks; t++) {
      before?.(t, d);
      d.step(input(t), theirs(t));
      stops.push(d.f.hitStop);
      flashing.push(!!d.f.armourFlash);
      armour.push(d.f.armour);
      shown.push(fighterPose(d.f).image);
      drawn.push(armourPose(d.f, fighterPose(d.f)).image);
      const now = d.f.armourFlash;
      if (began(now)) {
        flashes.push([t, now!.on ? 'on' : 'off', 0]);
        starts.push({ ...now! });
      }
      if (now) flashes.at(-1)![2]++;
    }
    return { ...d, armour, flashes, starts, drawn, shown, stops, flashing };
  }
  const press = (t: number): Input => ({ punch: t === 0 });
  // The first tick a whiffed THRUST (38 ticks) shows a plain drawing: its last
  // frame is his idle (6 ticks, one tick behind the move's own), which counts
  // the linger down.
  const THRUST_LAST = 33;

  it('goes on the tick he shows an armoured drawing, with the flash set-1 to 3', () => {
    for (const side of [0, 1]) {
      const { armour, flashes, drawn, f } = wear(press, { side, ticks: 60 });
      expect(armour[0]).toBe(0);
      expect(armour[1]).toBe(41);
      // Nine ticks, from the tick the armour is on.
      expect(flashes).toEqual([[1, 'on', 9]]);
      // The flash is his own drawing, three of them of three ticks each.
      const frames = script(
        armourOf('delta')!.flash.on as unknown as ObjectKey,
        'delta',
      ).frames;
      expect(frames.map((fr) => fr.duration)).toEqual([3, 3, 3]);
      expect(foreignOf(frames.map((fr) => fr.image))).toEqual([]);
      expect(new Set(frames.map((fr) => fr.image)).size).toBe(3);
      // He draws THRUST's armoured drawings throughout.
      expect(new Set(drawn.slice(1, 30))).toEqual(new Set([20000, 20001]));
      expect(f.hp).toBe(550);
    }
  });

  it('plays the flash backward as it goes off, 40 ticks after his last armoured drawing', () => {
    const { armour, flashes, drawn } = wear(press, { ticks: 120 });
    // The last armoured drawing (tick THRUST_LAST - 1) sets 41; each plain
    // tick after it counts down, drawn as the twin of the plain drawing.
    expect(armour[THRUST_LAST - 1]).toBe(41);
    expect(armour[THRUST_LAST]).toBe(40);
    expect(armour.indexOf(0, 1)).toBe(THRUST_LAST + 40);
    expect(flashes).toEqual([
      [1, 'on', 9],
      [THRUST_LAST + 40, 'off', 9],
    ]);
    expect(drawn[THRUST_LAST + 39]).toBe(armourOf('delta')!.twins[3][0]);
    expect(drawn[THRUST_LAST + 40]).toBe(3);
    // The off flash is the on flash's three drawings in reverse.
    const { on, off } = armourOf('delta')!.flash;
    const images = (action: number) =>
      script(action as unknown as ObjectKey, 'delta').frames.map(
        (fr) => fr.image,
      );
    expect(images(off)).toEqual(images(on).reverse());
  });

  it('stays on through a chain, no flash between its steps', () => {
    for (const side of [0, 1]) {
      const { armour, flashes } = wear(punches('punch', 'punch', 'punch'), {
        side,
        gap: 130,
        ticks: 200,
      });
      // On at tick 1 and every tick of the three steps (the slam's last
      // frame, idle, starts the count at tick 113), off 41 ticks on.
      expect(armour.slice(1, 113).every((value) => value === 41)).toBe(true);
      expect(armour[113]).toBe(40);
      expect(flashes.map(([tick, way]) => [tick, way])).toEqual([
        [1, 'on'],
        [153, 'off'],
      ]);
      expect(armour[152]).toBe(1);
      expect(armour[153]).toBe(0);
    }
  });

  it('drops at once when a hit lands, with the flash over his plain hit drawing', () => {
    // THRUST whiffed, RYUKO brought up to 60 at tick 50 and punching at 52:
    // the hit lands at tick 59 and the reaction begins the tick after.
    const { armour, flashes, drawn, f } = wear(press, {
      ticks: 120,
      before: (t, { other, f }) => {
        if (t === 50) other.x = f.x + 60 * f.facing;
      },
      theirs: (t) => ({ punch: t === 52 }),
    });
    expect(f.hp).toBe(550 - 10);
    expect(armour[59]).toBe(14);
    expect(armour[60]).toBe(13);
    expect(armour[61]).toBe(0);
    // The flash waits out his hit's pause on its first drawing.
    expect(flashes.map(([tick, way]) => [tick, way])).toEqual([
      [1, 'on'],
      [61, 'off'],
    ]);
    expect(flashes[1][2]).toBeGreaterThan(9);
    // His hit drawing (RYUKO's 47) is plain and has no twin: the same one
    // armed or not.
    const { hurt, twins } = armourOf('delta')!;
    expect(hurt).toContain(47);
    expect(47 in twins).toBe(false);
    expect(drawn[61]).toBe(47);
    // The off flash is not played twice: the armour stays off.
    expect(armour.slice(61).every((value) => value === 0)).toBe(true);
  });

  it('plays the flash out while a throw holds him', () => {
    // RYUKO's Chuck takes him armoured: the armour drops at the grab and the
    // hold keeps him at -1 for 60 ticks. Only a hit's pause (above 0) holds
    // the flash, so it plays its 9 ticks and ends well inside the hold, where
    // it once froze on its fifth drawing until he was put down.
    const { flashes, stops, flashing, armour, shown, f } = wear(press, {
      ticks: 160,
      before: (t, { other, f }) => {
        if (t === 20) other.x = f.x + 60 * f.facing;
      },
      theirs: (t) => ({ throw: t === 22 }),
    });
    expect(f.hp).toBeLessThan(550);
    const held = stops.flatMap((stop, t) => (stop < 0 ? [t] : []));
    expect(held).toHaveLength(60);
    const off = flashes.find(([, way]) => way === 'off')!;
    // The grab shows his hit drawing (RYUKO's 47) first: the armour drops the
    // tick after it, as for a hit, before the hold even starts.
    const grab = shown.indexOf(47);
    expect(grab).toBeGreaterThan(20);
    expect(off[0]).toBe(grab + 1);
    expect(off[0]).toBeLessThan(held[0]);
    // He was armoured when the grab came, and plain from it on.
    expect(armour[off[0] - 1]).toBeGreaterThan(0);
    expect(armour[off[0]]).toBe(0);
    expect(off[2]).toBe(9);
    const end = flashing.indexOf(false, off[0]);
    expect(end - off[0]).toBe(9);
    expect(stops[end]).toBe(-1);
    expect(held.at(-1)! - end).toBeGreaterThan(30);
    expect(flashing.slice(end).includes(true)).toBe(false);
  });

  it('stays on while he guards and blocks, then counts down from the last block', () => {
    const { armour, flashes, f } = wear((t) => ({ guard: t < 50 }), {
      ticks: 230,
      before: (t, { other, f }) => {
        if (t === 20) other.x = f.x + 60 * f.facing;
      },
      theirs: (t) => ({ punch: t === 22 || t === 36 }),
    });
    // Blocked: no damage, no chip from punches, and the armour is neither
    // dropped nor counted down while the guard and its blocks play (the
    // block action holds its drawing 137 ticks here).
    expect(f.hp).toBe(550);
    expect(armour.slice(1, 137).every((value) => value === 41)).toBe(true);
    expect(flashes.filter(([, way]) => way === 'off').map(([t]) => t)).toEqual([
      137 + 41,
    ]);
    expect(flashes[0]).toEqual([1, 'on', 9]);
  });

  it('comes off with the flash when a hit knocks him out', () => {
    // A KO is a hit like any other: the tick after its reaction shows he is
    // plain, with the flash over it, and the round is decided a tick after.
    const { match, armour, flashes, f } = wear(press, {
      ticks: 120,
      before: (t, { other, f }) => {
        if (t === 50) {
          other.x = f.x + 60 * f.facing;
          f.hp = 1;
        }
      },
      theirs: (t) => ({ punch: t === 52 }),
    });
    expect(f.hp).toBe(0);
    expect(match.winner).toBe('opponent');
    expect(armour[59]).toBe(14);
    expect(armour[61]).toBe(0);
    expect(flashes.map(([tick, way]) => [tick, way])).toEqual([
      [1, 'on'],
      [61, 'off'],
    ]);
    expect(armour.slice(61).every((value) => value === 0)).toBe(true);
  });

  // The armour rule steps on every tick the fighters do, the round decided
  // too: it is his win that shows it.
  const { twins, hurt } = armourOf('delta')!;
  const armoured = (image: number) =>
    !(image in twins) && !hurt.includes(image);

  it('counts down and comes off while his win plays, after a blow that decides the round', () => {
    // RYUKO has 5 life: THRUST knocks him out on tick 10, the round is
    // decided on tick 13, his move plays on, armoured, and he wins 6 ticks
    // after its end.
    let won = -1;
    const { match, armour, flashes, drawn, shown } = wear(press, {
      gap: 130,
      ticks: 200,
      before: (t, { other, f }) => {
        if (t === 0) other.hp = 5;
        if (f.action === 'win' && won < 0) won = t;
      },
    });
    expect(match.winner).toBe('player');
    const last = shown.map(armoured).lastIndexOf(true);
    // Armoured through his last armoured drawing, then plain 40 ticks on
    // (the drawing shown at the top of a tick is the last one's).
    expect(armour.slice(1, last + 2).every((value) => value === 41)).toBe(true);
    expect(armour[last + 2]).toBe(40);
    expect(armour.indexOf(0, 1)).toBe(last + 42);
    expect(won).toBeGreaterThan(0);
    expect(won).toBeLessThan(last + 42);
    expect(flashes.map(([tick, way]) => [tick, way])).toEqual([
      [1, 'on'],
      [last + 42, 'off'],
    ]);
    expect(flashes[1][2]).toBe(9);
    // The win pose he shows is armoured through the count, plain after it.
    expect(drawn[last + 41]).not.toBe(shown[last + 41]);
    expect(drawn[last + 42]).toBe(shown[last + 42]);
  });

  it('comes off in a round decided while he wears it, as the win begins', () => {
    // Vs. CPU, DELTA the CPU (HPA-1011: his tables attack, so he knocks the
    // idle RYUKO out in the middle of a move he wears it in) and takes the
    // round with 550 life.
    for (const seed of [7, 10]) {
      const match = new Match('cpu', false, seed, ['ryuko', 'delta']);
      const f = match.fighters[1];
      const armour: number[] = [];
      const shown: number[] = [];
      const offs: number[] = [];
      const began = flashWatch();
      let decided = -1;
      for (
        let t = 0;
        t < 7000 && !match.resultReady && (decided < 0 || t < decided + 200);
        t++
      ) {
        match.step({});
        if (match.winner && decided < 0) decided = t;
        armour.push(f.armour);
        shown.push(fighterPose(f).image);
        if (began(f.armourFlash) && !f.armourFlash!.on) offs.push(t);
      }
      const label = `seed ${seed}`;
      expect(match.winner, label).toBe('opponent');
      // He wears it as the round is decided ...
      expect(armour[decided], label).toBeGreaterThan(0);
      // ... and it runs out 40 ticks after his last armoured drawing,
      // however far past the decision that is.
      const last = shown.map(armoured).lastIndexOf(true);
      expect(last + 42, label).toBeGreaterThan(decided);
      expect(armour.indexOf(0, last + 1), label).toBe(last + 42);
      expect(
        armour.slice(last + 42).every((value) => value === 0),
        label,
      ).toBe(true);
      expect(
        offs.filter((tick) => tick > decided),
        label,
      ).toEqual([last + 42]);
    }
  });

  it('plays the flash on the crystal of the drawing he shows as it goes on', () => {
    // Where it starts, in source px from him along his facing, for each
    // opener's first armoured drawing: the crystal of his cord moves with
    // the pose (the idle's is the one his flash goes off over).
    const openers: [string, (t: number) => Input, number, number, number][] = [
      ['THRUST', press, 1, -17, -151],
      ['a crouching JAB', crouching('punch'), 3, 6, -90],
      [
        'an air punch',
        (t) => ({ jump: t === 0, punch: t === 26 }),
        27,
        44,
        -141,
      ],
    ];
    for (const side of [0, 1]) {
      for (const [name, input, tick, x, y] of openers) {
        const { flashes, starts } = wear(input, { side, ticks: 60 });
        expect(flashes[0].slice(0, 2), name).toEqual([tick, 'on']);
        expect([starts[0].x, starts[0].y], name).toEqual([x, y]);
      }
      const { starts } = wear(press, { side, ticks: 120 });
      expect([starts[1].on, starts[1].x, starts[1].y]).toEqual([
        false,
        3,
        -116,
      ]);
    }
  });

  it('changes nothing but the drawings and the flash', () => {
    // Whole rounds with the rule and without, RYUKO playing him for real: each
    // tick's fighters, objects (in order, slots and all), layers, round state
    // and sounds, hashed, are the same but for the fighters' armour and flash
    // and the pictures their afterimages sample (`trail.samples[].pose`; the
    // rest of a trail, its counter and positions, is compared). The rounds are
    // two Vs. CPU rounds (DELTA plays his own table) and two where he plays a
    // script of chains and a guard. RYUKO is a second CPU, her own table (so
    // she strikes, guards, throws and dashes), and while he wears the armour,
    // judged by what he plays and never by the armour, every so often she
    // steps up beside him and throws her Chuck or, late in the round, lands a
    // punch that finds him on one life. What each blow found him doing, with
    // the armour on, is counted: a hit, a block, a throw and the KO.
    const trace = (seed: number, scripted: boolean) => {
      const match = new Match(
        scripted ? 'practice' : 'cpu',
        false,
        seed,
        scripted ? ['delta', 'ryuko'] : ['ryuko', 'delta'],
      );
      const [f, rival] = scripted
        ? [match.fighters[0], match.fighters[1]]
        : [match.fighters[1], match.fighters[0]];
      if (scripted) f.stock = 3;
      const brain = new CpuVM(
        CPU_TABLES.ryuko,
        CPU_LEVEL,
        seed,
        CPU_CONTROLS.ryuko,
      );
      const script = (c: number): Input => ({
        punch: c === 0 || c === 14 || c === 50,
        kick: c === 140 || c === 150 || c === 180,
        guard: c >= 100 && c < 130,
      });
      let last = -999;
      let plan = -999;
      let planned = 0;
      const rivalInput = (t: number): Input => {
        if (f.action === 'script' || guards.has(f.action)) last = t;
        const input = brain.input(rival, f);
        const free = rival.action === 'idle' || rival.action === 'walk';
        if (free && f.y === 0 && t - last < 25 && t - plan > 150) {
          plan = t;
          planned++;
        }
        if (t - plan > 1) return input;
        const punch = planned % 2 === 0;
        if (t === plan) {
          rival.x = f.x - rival.facing * 60;
          if (punch && t > 3000) f.hp = 1;
        }
        return punch ? { punch: t === plan + 1 } : { throw: t === plan + 1 };
      };
      const rows: string[] = [];
      const seen = {
        wore: 0,
        flashed: 0,
        hit: 0,
        blocked: 0,
        thrown: 0,
        ko: 0,
      };
      let hp = f.hp;
      let armour = 0;
      let held = false;
      let blocked = false;
      let armedAt = -999;
      for (let t = 0; t < 14000 && !match.resultReady; t++) {
        if (scripted) match.step(script(t % 240), rivalInput(t));
        else match.step(rivalInput(t));
        if (f.armour) seen.wore++;
        if (f.armourFlash) seen.flashed++;
        // Counted from what the tick before showed (the armour drops with the
        // hit's drawing, a few ticks before a throw's hold begins).
        if (armour) armedAt = t;
        if (f.hp < hp && armour) seen.hit++;
        if (f.hp === 0 && hp > 0 && armour) seen.ko++;
        const blocks_ = blocks.has(f.action);
        if (blocks_ && !blocked && armour) seen.blocked++;
        const holding = f.hitStop < 0;
        if (holding && !held && t - armedAt < 8) seen.thrown++;
        [hp, armour, held, blocked] = [f.hp, f.armour, holding, blocks_];
        // The pictures an afterimage samples are the armour's and nothing else.
        const sampled = new Set<unknown>(
          [...match.fighters, ...match.effects].flatMap(
            (actor) => actor.trail?.samples ?? [],
          ),
        );
        const walked = new Set<unknown>();
        const text = JSON.stringify(
          [
            match.ticks,
            match.winner,
            match.round,
            match.wins,
            match.freeze,
            match.quake,
            match.sounds,
            match.fighters,
            match.effects,
            match.layers,
            match.kgt,
          ],
          function (this: unknown, key, value) {
            if (key === 'armour' || key === 'armourFlash') return undefined;
            if (key === 'pose' && sampled.has(this)) return undefined;
            // An object met twice (an owner, a holder) is written once.
            if (value && typeof value === 'object') {
              if (walked.has(value)) return '~';
              walked.add(value);
            }
            return value;
          },
        );
        rows.push(createHash('sha1').update(text).digest('base64'));
      }
      expect(match.resultReady, `seed ${seed}`).toBe(true);
      return { rows, ...seen };
    };
    const { delta } = CHARACTERS;
    const own = delta.armour;
    const met = { hit: 0, blocked: 0, thrown: 0, ko: 0 };
    for (const [seed, scripted] of [
      [5, false],
      [17, false],
      [5, true],
      [17, true],
    ] as const) {
      const label = `seed ${seed}${scripted ? ' (scripted)' : ''}`;
      const armoured = trace(seed, scripted);
      try {
        delta.armour = undefined;
        const plain = trace(seed, scripted);
        expect(plain.rows.length, label).toBe(armoured.rows.length);
        expect(
          plain.rows.findIndex((row, t) => row !== armoured.rows[t]),
          `${label}: the first tick that differs`,
        ).toBe(-1);
        expect([plain.wore, plain.flashed], label).toEqual([0, 0]);
      } finally {
        delta.armour = own;
      }
      // The armoured run did wear it, with its flashes, over a long, busy
      // trace.
      expect(armoured.rows.length, label).toBeGreaterThan(2000);
      expect(armoured.wore, label).toBeGreaterThan(50);
      expect(armoured.flashed, label).toBeGreaterThan(18);
      for (const key of Object.keys(met) as (keyof typeof met)[])
        met[key] += armoured[key];
    }
    // He was hit, blocked, thrown and knocked out while he wore it.
    for (const [key, count] of Object.entries(met))
      expect(count, key).toBeGreaterThan(0);
  });

  it('draws his afterimages armoured as he is', () => {
    // THRUST's last frame is his idle drawing, so the armour is on over a
    // plain drawing: the afterimages sample the twin (the idle script would
    // free the slot, so it is set during the move), whiffed.
    const { f, step } = duel('delta', 0, 600);
    for (let t = 0; t < THRUST_LAST - 2; t++) step(press(t));
    f.trail = {
      spec: { interval: 0, count: 2 },
      counter: 0,
      samples: [],
    } as unknown as Trail;
    const images = () => f.trail!.samples.map(({ pose }) => pose.image);
    step({});
    // His armoured THRUST drawing, as it is (it has no twin).
    expect(images()).toHaveLength(1);
    expect(armourOf('delta')!.twins[images()[0]]).toBeUndefined();
    for (let t = 0; t < 5; t++) step({});
    expect(images()).toEqual([
      armourOf('delta')!.twins[3][0],
      armourOf('delta')!.twins[3][0],
    ]);
  });
});
