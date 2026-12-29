// 5-TIMES's three supers (HPA-1081): FIVE TIMES FASTER, PIN 5 and FIVE-POINT
// COMET, each on the wake (rules/wake.ts).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { brChaosBattle } from './br-chaos';
import { CHARACTERS } from './characters';
import { Match } from './match';
import { fighterPose } from './matchActors';
import type { Fighter, Input } from './matchTypes';
import { colorSwap, readout } from './rules';
import { ROSTER } from './select';
import { heldPlacement } from './standing';
import type { Battle } from './story';
import { objects, playing, scriptsOf, spawn } from './testing';
import { wakeLeave } from './rules/wake';
import type { Who } from './characters';

const [FASTER, PIN, COMET, NO_SUPER] = [18070, 18080, 18090, 235];
// The three supers by their keys (spec.json `game.keys`).
const KEYS = {
  faster: { getterBeam: true },
  pin: { musashi: true },
  comet: { changeAttack: true },
} as const;

// A practice match with `stock`, the two `gap` canvas px apart.
function fight(gap = 200, foe: Who = 'ryuko', stock = 3) {
  const match = new Match('practice', false, 3, ['fivetimes', foe]);
  const [one, two] = match.fighters;
  two.x = one.x + gap;
  for (let t = 0; t < 2; t++) match.step({}, {});
  one.stock = stock;
  return { match, one, two };
}
const run = (match: Match, ticks: number, one: Input = {}, two: Input = {}) => {
  for (let t = 0; t < ticks; t++) match.step(one, two);
};
// Presses `input` for a tick and steps until he is idle again, at most `most`
// ticks, keeping each script he played.
function press(match: Match, input: Input, two: Input = {}, most = 600) {
  const [one] = match.fighters;
  const played: unknown[] = [];
  for (let t = 0; t < most; t++) {
    match.step(t ? {} : input, two);
    if (played.at(-1) !== playing(one)) played.push(playing(one));
    if (t && one.action === 'idle') break;
  }
  return played;
}
// Leaves one of `f`'s at (x, y), as his `wake` events do, without moving him.
function leave(match: Match, f: Fighter, x: number, y = 0) {
  const at = { x: f.x, y: f.y };
  Object.assign(f, { x, y });
  wakeLeave(f, false, match.roundTicks);
  Object.assign(f, at);
}
// Quickens him: the super played out, the state running.
function quicken(match: Match) {
  press(match, KEYS.faster);
  expect(match.fighters[0].timed).not.toBeNull();
}

describe('5-TIMES: the supers', () => {
  it.each([
    ['FIVE TIMES FASTER', KEYS.faster, FASTER, 1],
    ['PIN 5', KEYS.pin, PIN, 1],
    ['FIVE-POINT COMET', KEYS.comet, COMET, 3],
  ] as const)('%s takes its stocks', (_, input, script, cost) => {
    const { match, one } = fight(900);
    expect(press(match, input)).toContain(script);
    expect(one.stock).toBe(3 - cost);
  });

  it.each([
    ['FIVE TIMES FASTER', KEYS.faster, FASTER, 0],
    ['PIN 5', KEYS.pin, PIN, 0],
    ['FIVE-POINT COMET', KEYS.comet, COMET, 2],
  ] as const)(
    '%s with too little stock plays No super and spends nothing',
    (_, input, script, stock) => {
      const { match, one, two } = fight(200, 'ryuko', stock);
      leave(match, one, 700);
      const played = press(match, input);
      expect(played).toContain(NO_SUPER);
      expect(played.filter((k) => k === script).length).toBeLessThanOrEqual(1);
      expect([one.stock, one.wake.waiting.length]).toEqual([stock, 1]);
      expect([one.timed, two.hp]).toEqual([null, two.maxHp]);
      expect(objects(match, 18081)).toEqual([]);
    },
  );
});

describe('5-TIMES: FIVE TIMES FASTER', () => {
  // The super is paid for as its script opens, after the command: only then
  // does its afterimage stay, or a refused one would push out the oldest.
  it.each([
    ['FIVE TIMES FASTER', KEYS.faster, 1],
    ['PIN 5', KEYS.pin, 1],
    ['FIVE-POINT COMET', KEYS.comet, 3],
  ] as const)(
    'leaves one for %s only once it is paid for',
    (_, input, cost) => {
      const { match, one } = fight(1200);
      quicken(match);
      const four = [700, 800, 900, 1000];
      const waiting = (stock: number) => {
        one.wake.waiting = [];
        for (const x of four) leave(match, one, x);
        one.stock = stock;
        // A press, and the ticks in which its script opens.
        match.step(input, {});
        run(match, 2);
        return one.wake.waiting.map((w) => w.x);
      };
      expect(waiting(cost - 1)).toEqual(four);
      expect([playing(one), one.stock]).toEqual([NO_SUPER, cost - 1]);
      for (let t = 0; t < 200 && one.action !== 'idle'; t++) match.step({}, {});
      expect(one.timed).not.toBeNull();
      expect(waiting(cost)).toEqual([...four.slice(1), one.x]);
      expect(one.stock).toBe(0);
    },
  );

  // What waits after each move, begun with none out.
  it.each([
    ['P', { punch: true }, 1],
    ['K', { kick: true }, 1],
    ['RED WAKE', { iori: true }, 1],
    ['ONE', { blackRush: true }, 1],
    ['Fire', { axe: true }, 1],
    ['COMET RISE', { drill: true }, 1],
    ['a run', { dash: true, right: true }, 1],
    ['a back dash', { dash: true, left: true }, 1],
    ['walking', { right: true }, 0],
    ['guarding', { guard: true }, 0],
    ['the plain jump', { jump: true }, 0],
  ] as const)('leaves one afterimage where he starts %s', (_, input, count) => {
    const { match, one } = fight(1200, 'ryuko', 5);
    quicken(match);
    one.wake.waiting = [];
    // One inside a second of another run still leaves it.
    one.wake.gapped = match.roundTicks;
    const at = one.x;
    match.step(input, {});
    run(match, 2);
    expect(one.wake.waiting.map((w) => w.x)).toHaveLength(count);
    if (count) expect(one.wake.waiting[0].x).toBe(at);
    run(match, 200);
    expect(one.wake.waiting.length).toBe(count);
  });

  it('leaves none for a move that leaves none of its own, outside it', () => {
    const { match, one } = fight(1200);
    press(match, { punch: true });
    expect(one.wake.waiting).toHaveLength(0);
  });

  it('still leaves those of TWO, which no command enters', () => {
    const { match, one, two } = fight(150);
    quicken(match);
    one.wake.waiting = [];
    two.x = one.x + 150;
    match.step({ blackRush: true }, {});
    const starts = [one.x];
    for (let t = 0; t < 120 && playing(one) !== 18030; t++) {
      match.step(t % 2 ? { kick: true } : {}, {});
      if (playing(one) === 18021) starts[1] = one.x;
    }
    expect(playing(one)).toBe(18030);
    expect(one.wake.waiting.map((w) => w.x)).toHaveLength(2);
    expect(one.wake.waiting[0].x).toBe(starts[0]);
  });

  // Else CATCH UP would call one at his own feet at once, and cast again as
  // soon as he is free would hold whoever stands beside him.
  it('leaves none for CATCH UP, which has none of its own to call', () => {
    const { match, one } = fight(1200);
    quicken(match);
    one.wake.waiting = [];
    expect(press(match, { ex: true })).toContain(18003);
    expect(one.wake.waiting).toHaveLength(0);
  });

  // The corner is where it locked: CATCH UP pressed as soon as he is free, the
  // copy it calls left at her feet by his dash, met her before she could get a
  // guard up, for as long as the state ran.
  it.each([
    ['on the spot', 0],
    ['after a dash at her', 4],
  ])(
    'lets a cornered opponent guard CATCH UP cast again and again, %s',
    (_, dash) => {
      const { match, one, two } = fight(100);
      quicken(match);
      two.x = 1845;
      one.x = 1745;
      let inputs: Input[] = [];
      let open = 0;
      let hit = false;
      for (let t = 0; t < 450; t++) {
        const struck = two.struck;
        if (!inputs.length && one.action === 'idle')
          inputs = [
            ...Array<Input>(dash).fill({ dash: true, right: true }),
            { ex: true },
            {},
          ];
        match.step(inputs.shift() ?? {}, { guard: hit });
        if (two.struck > struck) {
          if (hit) open++;
          hit = true;
        }
        if (!dash && t % 100 === 0) leave(match, one, 700);
      }
      expect(hit).toBe(true);
      // Four follow-ups belong to the first call. The next is guarded.
      expect(open).toBe(4);
    },
  );

  it('keeps four at most', () => {
    const { match, one } = fight(1200);
    quicken(match);
    for (let k = 0; k < 6; k++) press(match, { punch: true });
    expect(one.wake.waiting).toHaveLength(4);
  });

  // How far 20 ticks of `input` take him, as he is and quickened, with room
  // both ways.
  const travel = (input: Input, quick: boolean) => {
    const { match, one, two } = fight(600);
    if (quick) quicken(match);
    [one.x, two.x] = [800, 1400];
    run(match, 2);
    const at = one.x;
    run(match, 20, input);
    return one.x - at;
  };
  it.each([
    ['walks forward', { right: true }, 1.5],
    ['walks back', { left: true }, 1.5],
    ['runs', { dash: true, right: true }, 1.5],
    ['back dashes', { dash: true, left: true }, 1],
  ] as const)('%s the right distance', (_, input, scale) => {
    const ratio = travel(input, true) / travel(input, false);
    // A run starts with a few ticks at rest, which no speed changes.
    expect(ratio).toBeGreaterThan(scale === 1 ? 0.99 : 1.25);
    expect(ratio).toBeLessThan(scale + 0.01);
    if (!('dash' in input)) expect(ratio).toBeCloseTo(scale, 1);
  });

  // The run sets its motion once, as it starts, however long it is held.
  it('slows a run it ends in, held on', () => {
    const { match, one, two } = fight(600);
    // Each tick begins with them where they were, so neither meets a wall.
    const [at, foe] = [one.x, two.x];
    const speed = (ticks: number, input: Input = { right: true }) => {
      for (let t = 0; t < ticks; t++) {
        [one.x, two.x] = [at, foe];
        match.step(input, {});
      }
      return one.x - at;
    };
    speed(1, { dash: true, right: true });
    const plain = speed(20);
    speed(60, {});
    quicken(match);
    speed(1, { dash: true, right: true });
    expect(speed(20) / plain).toBeCloseTo(1.5, 2);
    one.timed!.ticks = 1;
    speed(2);
    expect(playing(one)).toContain('11');
    expect(one.timed).toBeNull();
    expect(speed(1)).toBeCloseTo(plain, 6);
  });

  it('shows a red trail while it runs, and takes it back', () => {
    const { match, one } = fight(1200);
    expect(one.trail).toBeNull();
    quicken(match);
    run(match, 2);
    expect(one.trail?.spec).toMatchObject({ mode: 1, r: 8 });
    run(match, 30, { right: true });
    expect(one.trail!.samples.length).toBeGreaterThan(0);
    run(match, 500);
    expect([one.timed, one.trail]).toEqual([null, null]);
  });

  // 0.1 s off, 0.1 s on, five times, and then it is over.
  it('blinks its hot colours over its last second', () => {
    const { match, one } = fight(900);
    quicken(match);
    const lit: boolean[] = [];
    while (one.timed && lit.length < 1000) {
      lit.push(colorSwap(match, one) === 'faster');
      match.step({}, {});
    }
    expect(one.timed).toBeNull();
    expect(lit.slice(0, -100)).not.toContain(false);
    const blink = [false, true].flatMap((on) => Array<boolean>(10).fill(on));
    expect(lit.slice(-100)).toEqual(Array(5).fill(blink).flat());
  });

  // Standing still, with no trail to draw: the visor and the trim run hot
  // (spec.json `swaps.faster`), in every scheme (ui/palettes.json).
  it('wears its hot colours while it runs', () => {
    const { match, one } = fight(900);
    expect(colorSwap(match, one)).toBeUndefined();
    quicken(match);
    expect(colorSwap(match, one)).toBe('faster');
    run(match, 500);
    expect(colorSwap(match, one)).toBeUndefined();
    const { colors } = JSON.parse(
      readFileSync('art/fivetimes/game/ui/palettes.json', 'utf8'),
    ) as { colors: Record<string, string[]> };
    const swapped = new Set(
      CHARACTERS.fivetimes.swaps!.colors.faster.map(([from]) => from),
    );
    // The visor's and the lights' colours, by the first scheme's.
    for (const key of [
      '980838',
      'e83068',
      'f848a0',
      'f8a8e0',
      'f8e0f0',
      'd8a020',
      'f8c828',
    ])
      for (const hex of colors[key]!)
        expect(swapped.has(parseInt(hex, 16)), `${key} ${hex}`).toBe(true);
  });

  it('lasts 500 ticks, and starts over when used again', () => {
    const { match, one } = fight(1200);
    match.step(KEYS.faster, {});
    let began = -1;
    let t = 0;
    for (; t < 1000; t++) {
      match.step({}, {});
      if (one.timed && began < 0) began = t;
      if (began >= 0 && !one.timed) break;
    }
    expect(t - began).toBe(500);
    quicken(match);
    run(match, 300);
    const left = one.timed!.ticks!;
    press(match, KEYS.faster);
    expect(one.timed!.ticks).toBeGreaterThan(left);
  });

  it('ends at his KO, and as the round is decided', () => {
    for (const loser of [0, 1]) {
      const match = new Match('cpu', false, 3, ['fivetimes', 'ryuko']);
      match.cpu.level = 0;
      const [one] = match.fighters;
      run(match, 2);
      one.stock = 3;
      quicken(match);
      match.fighters[loser].hp = 0;
      run(match, 5);
      expect([one.timed, one.trail], `${loser}`).toEqual([null, null]);
    }
  });
});

describe('5-TIMES: PIN 5', () => {
  // The life one PIN 5 takes with `out` waiting on the opponent, from `gap`.
  function pin(out: number, gap: number, two: Input = {}) {
    const { match, one, two: foe } = fight(gap);
    for (let k = 0; k < out; k++) leave(match, one, foe.x);
    press(match, KEYS.pin, two);
    run(match, 60, {}, two);
    expect([one.wake.waiting.length, one.stock]).toEqual([0, 2]);
    return foe.maxHp - foe.hp;
  }

  it('with none out, puts one grenade in front of him: 30', () => {
    expect(pin(0, 200)).toBe(30);
    // Past its blast it takes nothing.
    expect(pin(0, 500)).toBe(0);
  });

  it('is guarded for the chip of a skill, 30%', () => {
    expect(pin(0, 200, { guard: true })).toBe(9);
  });

  // The blast stands on the floor, not centred on it: its box ends 10 source px
  // over where the grenade rests, and still finds one ducking.
  it('bursts above the floor, on a crouching opponent too', () => {
    const boxes = scriptsOf('fivetimes')[18081].events.filter(
      (e) => e.op === 'box' && e.w,
    );
    expect(boxes).toMatchObject([{ y: -50, h: 40 }]);
    expect(pin(0, 200, { crouch: true })).toBe(30);
  });

  it.each([1, 2, 3, 4])(
    'bursts one where each of %i stood, far from him: 30 each',
    (out) => expect(pin(out, 700)).toBe(30 * out),
  );

  it('adds the one in front to the four: all five on one spot take 150', () => {
    expect(pin(4, 200)).toBe(150);
  });

  it('puts each down where its afterimage stood, in the air too, to burst after a short fuse', () => {
    const { match, one, two } = fight(700);
    leave(match, one, 400);
    leave(match, one, 900, -240);
    match.step(KEYS.pin, {});
    let t = 0;
    for (; t < 200 && !objects(match, 18081).length; t++) match.step({}, {});
    expect(one.wake.waiting).toHaveLength(0);
    const at = objects(match, 18081).map((e) => [e.x, e.y]);
    expect(at).toEqual([
      [400, 0],
      [900, -240],
      [one.x + 150, 0],
    ]);
    two.x = 1600;
    for (let k = 0; k < 60; k++) {
      if (objects(match, 18081).some((e) => e.box)) break;
      match.step({}, {});
    }
    // The fuse, telegraphed, before its blast is up.
    expect(objects(match, 18081)[0].age).toBe(22);
    // They stay where they were put.
    expect(objects(match, 18081).map((e) => [e.x, e.y])).toEqual(at);
  });

  it.each([1, -1] as const)('stays put through a gale blowing to %i', (dir) => {
    const paths = (wind: Match['wind']) => {
      const { match, one, two } = fight(700);
      leave(match, one, 700);
      leave(match, one, 1100, -200);
      match.wind = wind;
      match.step(KEYS.pin, {});
      const seen: number[][] = [];
      for (let t = 0; t < 150; t++) {
        match.step({}, {});
        seen.push(objects(match, 18081).flatMap((e) => [e.x, e.y]));
      }
      return { seen, hp: two.hp };
    };
    const still = paths({ dir: 0, gale: false });
    expect(still.seen.some((at) => at.length === 6)).toBe(true);
    expect(paths({ dir, gale: true })).toEqual(still);
  });

  // Set down, not shot (`placed`): no attack that meets shots cancels it, and
  // nothing but a fighter uses up its blast.
  it('bursts through a box that beats a shot, ASTROMAN’s punch as it starts', () => {
    const PUNCH = 7; // of his command table
    const { match, two } = fight(200, 'astroman');
    match.step(KEYS.pin, {});
    let blast = 0;
    for (let t = 1; t < 95; t++) {
      match.step({}, t === 40 ? { command: PUNCH } : {});
      if (objects(match, 18081).some((e) => e.box)) blast++;
    }
    expect([blast, two.maxHp - two.hp]).toEqual([6, 30]);
  });

  it('spends its blast on no object: YINAN’s dash copy stands in it, and she runs in after', () => {
    const { match, one, two } = fight(700, 'yinan');
    match.step(KEYS.pin, {});
    run(match, 40);
    const copy = spawn(match, 1, 21, { x: one.x + 150, y: 0 }, undefined, 22);
    for (let t = 0; t < 40; t++) {
      match.step({}, {});
      if (objects(match, 18081)[0]?.box) break;
    }
    expect(match.effects).toContain(copy);
    expect(two.hp).toBe(two.maxHp);
    two.x = one.x + 150;
    run(match, 3);
    expect(two.maxHp - two.hp).toBe(30);
  });
});

describe('5-TIMES: FIVE-POINT COMET', () => {
  // One COMET against `foe` from `gap`, with `setup` first and `two` held by
  // the opponent, run 500 ticks: whether he was held, and what it left.
  function comet({
    gap = 200,
    foe = 'ryuko' as Who,
    two = {} as Input,
    setup = (() => {}) as (one: Fighter, two: Fighter, match: Match) => void,
  } = {}) {
    const duel = fight(gap, foe);
    setup(duel.one, duel.two, duel.match);
    let held = false;
    // The furthest he moved in a tick while he was held.
    let jump = 0;
    const hits: number[] = [];
    for (let t = 0; t < 500; t++) {
      const { hp, x, action } = duel.two;
      duel.match.step(t ? {} : KEYS.comet, two);
      held ||= duel.two.action === 'superHeld';
      if (action === 'superHeld' && duel.two.action === 'superHeld')
        jump = Math.max(jump, Math.abs(duel.two.x - x));
      if (duel.two.hp < hp) hits.push(hp - duel.two.hp);
    }
    return { ...duel, held, hits, jump };
  }

  it('catches, crosses five times and ends with a crescent: about 200', () => {
    const { held, hits, one, two } = comet();
    expect(held).toBe(true);
    expect(hits).toEqual([29, 29, 29, 29, 29, 55]);
    expect(two.maxHp - two.hp).toBe(200);
    expect([one.action, two.action]).toEqual(['idle', 'idle']);
    expect(one.stock).toBe(0);
  });

  it('spends any wake out on the catch, and its four count for nothing', () => {
    const { match, one } = fight();
    for (const x of [100, 1800]) leave(match, one, x);
    match.step(KEYS.comet, {});
    for (let t = 0; t < 200 && !objects(match, 18094).length; t++)
      match.step({}, {});
    expect(objects(match, 18094)).toHaveLength(1);
    expect(one.wake.waiting).toHaveLength(0);
    expect(readout(match, one)?.pips?.join(' ')).toBe(
      'gold hollow hollow hollow hollow',
    );
    expect(match.effects.some((e) => e.dash)).toBe(false);
  });

  // In a mirror match the 2P's copies, their trails and his own are blue, as his
  // wake is; the 1P's are his red.
  it.each([
    ['1P', 0, { r: 8, g: -16, b: -12 }],
    ['2P', 1, { r: -12, g: -16, b: 8 }],
  ] as const)(
    'draws the four and every trail of the %s of two in his own colour',
    (_, seat, color) => {
      const { match } = fight(200, 'fivetimes');
      const caster = match.fighters[seat];
      caster.stock = 3;
      const trails = new Set<unknown>();
      const copies = new Set<unknown>();
      for (let t = 0; t < 500; t++) {
        const input = t ? {} : KEYS.comet;
        match.step(seat ? {} : input, seat ? input : {});
        for (const action of [18094, 18095, 18096, 18097])
          for (const e of objects(match, action)) {
            // Not drawn before its first step.
            if (e.age < 0) continue;
            copies.add(action);
            expect(e.color).toMatchObject(color);
            if (!e.trail) continue;
            trails.add(action);
            expect(e.trail.spec).toMatchObject(color);
          }
        if (playing(caster) === 18091 && caster.trail) {
          trails.add('his');
          expect(caster.trail.spec).toMatchObject(color);
        }
      }
      expect(copies.size).toBe(4);
      expect(trails.size).toBe(5);
    },
  );

  // Stands the two at `at` and `gap` short of it, for as long as the camera
  // takes to follow: it holds them back until then.
  function stand(
    { match, one, two }: ReturnType<typeof fight>,
    at: number,
    gap: number,
  ) {
    for (let t = 0; t < 250; t++) {
      [one.x, two.x] = [at - gap, at];
      match.step({}, {});
    }
  }

  // While the star shows, a tick each, in source px from its middle: the held
  // opponent's drawing's (as the scene draws it, from the side he faces), and
  // the middle of each of the four's bodies.
  function starred(at: number, gap: number) {
    const duel = fight(gap);
    stand(duel, at, gap);
    const { match, one, two } = duel;
    // A fighter's body's middle over his feet.
    const MIDDLE = 92;
    const ticks: { victim: number; four: number[][]; hit: boolean }[] = [];
    for (let t = 0; t < 200; t++) {
      const hp = two.hp;
      match.step(t ? {} : KEYS.comet, {});
      const [star] = objects(match, 18093);
      if (!star) continue;
      const pose = fighterPose(two);
      const { left } = heldPlacement(
        pose,
        pose.width,
        pose.height,
        two.x / 1.5,
        two.y / 1.5,
        one.facing === -1,
      );
      ticks.push({
        victim: left + pose.width / 2 - star.x / 1.5,
        four: [18094, 18095, 18096, 18097].flatMap((action) =>
          objects(match, action).map((e) => [
            (e.x - star.x) / 1.5,
            (e.y - star.y) / 1.5 - MIDDLE,
          ]),
        ),
        hit: two.hp < hp,
      });
    }
    return ticks;
  }

  // The third stands inside its point, or a wall behind the opponent would end it
  // (matchWorld.ts).
  it('stands the four with their middles on the points of a star, the lower on the floor', () => {
    const [first] = starred(900, 200);
    const points = [
      [-3, -126],
      [-131, -34],
      [111, -34],
      [90, 34],
    ];
    expect(first.four).toHaveLength(4);
    points.forEach(([x, y], i) => {
      expect(first.four[i][0]).toBeCloseTo(x, 0);
      expect(first.four[i][1]).toBeCloseTo(y, 0);
    });
  });

  it.each([
    [900, 200],
    [1845, 200],
    [75, -200],
  ])(
    'crosses each of the four through the victim’s middle at %i as its blow lands',
    (at, gap) => {
      const hits = starred(at, gap).filter((tick) => tick.hit);
      expect(hits).toHaveLength(4);
      hits.forEach(({ four }, i) => {
        // The ones before it have gone on out of the middle.
        const [x, y] = four[four.length - 4 + i];
        expect(Math.abs(x), `${i}`).toBeLessThan(10);
        expect(Math.abs(y), `${i}`).toBeLessThan(10);
      });
    },
  );

  // Mid-screen and at each wall, facing either way.
  it.each([
    [900, 200],
    [900, -200],
    [1845, 200],
    [75, -200],
  ])('keeps the star on the held opponent at %i, from %i away', (at, gap) => {
    const ticks = starred(at, gap);
    expect(ticks.length).toBeGreaterThan(30);
    for (const { victim } of ticks) expect(Math.abs(victim)).toBeLessThan(5);
  });

  it('cannot be guarded, as the donor’s grab', () => {
    const { held, two } = comet({ two: { guard: true } });
    expect(held).toBe(true);
    expect(two.maxHp - two.hp).toBe(200);
  });

  it('whiffs out of reach, the stocks spent', () => {
    const { held, hits, one } = comet({ gap: 1100 });
    expect([held, hits]).toEqual([false, []]);
    expect([one.action, one.stock]).toEqual(['idle', 0]);
  });

  // His crossing draws a cornered one out from the wall, a little each tick.
  it('takes its blows from a victim against either wall, moved by no leap', () => {
    for (const x of [1845, 75]) {
      const { one, two, held, jump } = comet({
        setup: (one, two, match) =>
          stand({ match, one, two }, x, x > 960 ? 120 : -120),
      });
      expect(held, `${x}`).toBe(true);
      expect(two.maxHp - two.hp, `${x}`).toBe(200);
      expect([one.action, two.action], `${x}`).toEqual(['idle', 'idle']);
      expect(jump, `${x}`).toBeLessThan(25);
    }
  });

  it('holds a mirror 5-TIMES, and SHUWA, the same', () => {
    for (const foe of ['fivetimes', 'shuwa'] as const) {
      const { one, two, held } = comet({ foe });
      expect(held, foe).toBe(true);
      expect(two.maxHp - two.hp, foe).toBe(200);
      expect([one.action, two.action], foe).toEqual(['idle', 'idle']);
    }
  });

  it('never holds a giant SHUWA', () => {
    // ↓→↓→K toward the left, from the second seat (rules/giant.test.ts).
    const d = { crouch: true };
    const f = { left: true };
    const keys = [d, f, d, f, { ...f, kick: true }];
    const match = new Match('practice', false, 3, ['fivetimes', 'shuwa']);
    const [one, two] = match.fighters;
    two.x = one.x + 500;
    run(match, 2);
    two.stock = 3;
    for (let t = 0; t < 400 && two.form === null; t++)
      match.step({}, keys[(t - 2) >> 1] ?? {});
    expect(two.form).not.toBeNull();
    one.stock = 3;
    two.x = one.x + 200;
    let held = false;
    for (let t = 0; t < 400; t++) {
      match.step(t ? {} : KEYS.comet, {});
      held ||= two.action === 'superHeld';
    }
    expect(held).toBe(false);
    expect([two.hp, two.form === null]).toEqual([two.maxHp, false]);
    expect([one.action, one.stock]).toEqual(['idle', 0]);
  });

  // A match against a CPU that stands still, which ends rounds.
  function vs() {
    const match = new Match('cpu', false, 3, ['fivetimes', 'ryuko']);
    match.cpu.level = 0;
    const [one, two] = match.fighters;
    two.x = one.x + 200;
    run(match, 2);
    one.stock = 3;
    return { match, one, two };
  }
  // Steps until the round's result has settled: what each fighter ended in.
  function settle(match: Match) {
    for (let t = 0; t < 600; t++) match.step({});
    return match.fighters.map((f) => f.action);
  }

  // Low life keeps part of each blow back (lossKeptPercent): 29 and 60 die to
  // the four, 80 to his own crossing, 100 to the crescent; 120 lives.
  it.each([29, 60, 80, 100, 120, 170])(
    'ends the round cleanly where the victim has only %i life',
    (hp) => {
      const { match, two } = vs();
      two.hp = hp;
      let jump = 0;
      let caught = false;
      for (let t = 0; t < 600; t++) {
        const x = two.x;
        match.step(t ? {} : KEYS.comet);
        // Nothing moves him by leaps once he is caught, lying or not.
        if (caught) jump = Math.max(jump, Math.abs(two.x - x));
        caught ||= two.action === 'superHeld';
      }
      expect(caught).toBe(true);
      expect(jump).toBeLessThan(40);
      const [mine, theirs] = match.fighters.map((f) => f.action);
      expect(two.hp === 0).toBe(hp <= 100);
      if (two.hp) {
        expect([mine, theirs]).toEqual(['idle', 'idle']);
        expect(hp - two.hp).toBeGreaterThan(hp / 2);
      } else {
        // The blows still to come land on him as he lies, and the crescent
        // throws him.
        expect(match.winner).toBe('player');
        expect([mine, theirs]).toEqual(['win', 'koLand']);
      }
    },
  );

  // Time runs out in the windup, at the catch, as the five cross and at the
  // crescent.
  it.each([30, 56, 90, 128])(
    'leaves no one frozen with the time out %i ticks in',
    (at) => {
      const { match } = vs();
      match.ticks = 6000 - at;
      match.step(KEYS.comet);
      for (const action of settle(match))
        expect(['idle', 'win', 'lose', 'draw', 'down']).toContain(action);
      expect(match.winner).not.toBeNull();
    },
  );

  // B.R. CHAOS's crowd: a grab meets one (rules/grab.ts). He has no route of
  // his own there, so he takes RYUKO's seat.
  it('takes one victim of a crowd', () => {
    const battle = structuredClone(brChaosBattle('ryuko', 7)) as Battle;
    Object.assign(battle.slots[0]!, { player: ROSTER.indexOf('fivetimes') });
    const match = Match.story(
      'fivetimes',
      battle,
      0,
      undefined,
      undefined,
      true,
    );
    while (match.roundTicks <= match.fightTick) match.step();
    const [one] = match.fighters;
    const foes = match.fighters.filter(
      (f, i) => i && match.hostile(0, i) && f.hp > 0,
    );
    expect(foes.length).toBeGreaterThan(1);
    one.stock = 3;
    one.x = 600;
    const crowd = () => foes.forEach((f, k) => (f.x = 800 + k * 10));
    crowd();
    let held = 0;
    for (let t = 0; t < 200; t++) {
      match.step(t ? {} : KEYS.comet);
      if (t < 50) crowd();
      held = Math.max(
        held,
        match.fighters.filter((f) => f.action === 'superHeld').length,
      );
    }
    expect(held).toBe(1);
    expect(playing(one)).toBe('idle');
  });
});
