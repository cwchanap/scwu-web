// 5-TIMES's specials (HPA-1080, art/fivetimes/game/moves.json): RED WAKE,
// COMET RISE and ONE · TWO · THREE · FOUR · FIVE!, pressed as a player does,
// facing either way.
import { describe, expect, it } from 'vitest';
import { hurtboxes, pushboxes } from './animations';
import { lifeOf } from './characters';
import type { Who } from './characters';
import { CPU_CONTROLS, CPU_LEVEL, CPU_TABLES, CpuVM } from './cpu';
import { Match } from './match';
import { fighterPose, newEffect } from './matchActors';
import { blocks } from './matchReactions';
import type { Fighter, Input } from './matchTypes';
import { readout } from './rules';
import { strikes } from './rules/flurry';
import { phaseHit } from './rules/phase';
import { wakeLeave } from './rules/wake';
import { enter, playing, spawn } from './testing';

type Dir = 1 | -1;
const DIRS: [string, Dir][] = [
  ['right', 1],
  ['left', -1],
];
// The stage's ends, in canvas px (50 and width - 50 source px).
const LEFT_WALL = 75;
const RIGHT_WALL = 1845;

// A practice match: 1P facing `dir`, the two `gap` apart about `at`.
function fight(
  dir: Dir = 1,
  gap = 160,
  { sides = ['fivetimes', 'ryuko'] as [Who, Who], at = 960 } = {},
) {
  const match = new Match('practice', false, 3, sides);
  const [one, two] = match.fighters;
  const stand = () =>
    ([one.x, two.x] = [at - (dir * gap) / 2, at + (dir * gap) / 2]);
  stand();
  // The camera comes over and they turn to each other.
  for (let t = 0; t < 40; t++) match.step({}, {});
  stand();
  expect([one.action, two.action]).toEqual(['idle', 'idle']);
  expect(one.facing).toBe(dir);
  return { match, one, two };
}
// The same with the opponent against the wall 1P faces.
const cornered = (dir: Dir, gap = 120, sides?: [Who, Who]) =>
  fight(dir, gap, {
    sides,
    at: dir === 1 ? RIGHT_WALL - gap / 2 : LEFT_WALL + gap / 2,
  });
// Small (KAY), the usual size (RYUKO), wide (Giant) and huge (TTRO), in the
// open and against the wall.
const SIZES = ['kay', 'ryuko', 'giant', 'ttro'] as const;
const PLACES = SIZES.flatMap((foe) => [
  [foe, 'mid-screen'] as const,
  [foe, 'in the corner'] as const,
]);
const facingA = (foe: Who, place: string, gap: number, dir: Dir = 1) =>
  place === 'mid-screen'
    ? fight(dir, gap, { sides: ['fivetimes', foe] })
    : cornered(dir, gap, ['fivetimes', foe]);

const toward = (dir: Dir) => (dir === 1 ? 'right' : 'left');
const away = (dir: Dir) => (dir === 1 ? 'left' : 'right');
// The motions, a tick a step.
const quarter = (side: 'left' | 'right', button: 'punch' | 'kick'): Input[] => [
  { crouch: true },
  { crouch: true, [side]: true },
  { [side]: true },
  { [side]: true, [button]: true },
];
const MOVES = {
  redWake: (dir: Dir) => quarter(toward(dir), 'punch'),
  cometRise: (dir: Dir): Input[] => [
    { [toward(dir)]: true },
    { [toward(dir)]: true },
    { crouch: true },
    { crouch: true },
    { crouch: true, [toward(dir)]: true },
    { crouch: true, [toward(dir)]: true, punch: true },
  ],
  catchUp: (dir: Dir) => quarter(away(dir), 'punch'),
  fire: (dir: Dir) => quarter(toward(dir), 'kick'),
  one: (dir: Dir) => quarter(away(dir), 'kick'),
};
const press = (match: Match, inputs: Input[], two: Input = {}) => {
  for (const input of inputs) match.step(input, two);
};
const run = (match: Match, ticks: number, one: Input = {}, two: Input = {}) => {
  for (let t = 0; t < ticks; t++) match.step(one, two);
};
// Leaves one of `f`'s at (x, y), as his `wake` events do, without moving him.
function leave(match: Match, f: Fighter, x: number, y = 0) {
  const at = { x: f.x, y: f.y };
  Object.assign(f, { x, y });
  wakeLeave(f, false, match.roundTicks);
  Object.assign(f, at);
}
const dashes = (match: Match) => match.effects.filter((e) => e.dash);

// The five steps, in turn.
const STEPS = [18020, 18030, 18040, 18050, 18060];
const REELING = ['hit', 'airHit', 'hitHeavy', 'airHitHeavy'];

interface Row {
  t: number;
  mine: string;
  theirs: string;
  hp: number;
  x: number;
  y: number;
  foe: number;
  waiting: { x: number; y: number }[];
  dashes: number;
}

// Plays the five-step from ONE's motion: H again `at[i]` ticks after step i
// began, for the step after it (null: not pressed), with what `two` holds and
// `each` does before every tick. Rows until both are free again.
function five(
  { match, one, two }: ReturnType<typeof fight>,
  dir: Dir,
  at: (number | null)[] = [20, 20, 20, 30],
  // Undefined leaves the opponent to the CPU of a 'cpu' match.
  two_: (row: Row | undefined) => Input | undefined = () => ({}),
  each: (row: Row | undefined) => void = () => {},
  ticks = 420,
) {
  press(match, MOVES.one(dir).slice(0, 3), two_(undefined));
  const rows: Row[] = [];
  const began: number[] = [];
  for (let t = 0; t < ticks; t++) {
    const last = rows.at(-1);
    const due = began.some((b, i) => at[i] !== null && t === b + at[i]!);
    const input: Input =
      t === 0 ? MOVES.one(dir)[3] : due ? { kick: true } : {};
    each(last);
    match.step(input, two_(last));
    const step = STEPS.indexOf(
      one.action === 'script' ? Number(playing(one)) : 0,
    );
    if (step >= 0 && began[step] === undefined) began[step] = t;
    rows.push({
      t,
      mine: String(playing(one)),
      theirs: two.action,
      hp: two.hp,
      x: one.x,
      y: one.y,
      foe: two.x,
      waiting: one.wake.waiting.map(({ x, y }) => ({ x, y })),
      dashes: dashes(match).length,
    });
  }
  return { rows, began, match, one, two };
}
// The scripts he played, one after another.
const played = (rows: Row[]) =>
  rows.map((r) => r.mine).filter((m, i, all) => m !== all[i - 1]);
// What each contact took.
const blows = (rows: Row[]) =>
  rows.flatMap((r, i) => {
    const before = i ? rows[i - 1].hp : r.hp;
    return r.hp < before ? [{ t: r.t, took: before - r.hp }] : [];
  });
const took = (rows: Row[]) => blows(rows).map((b) => b.took);
// Whether the victim reels on every tick from its first blow to its last.
const held = (rows: Row[]) => {
  const all = blows(rows);
  if (!all.length) return true;
  const span = rows.filter((r) => r.t >= all[0].t + 1 && r.t <= all.at(-1)!.t);
  return span.every((r) => REELING.includes(r.theirs));
};
const WHOLE = [
  '18020',
  '18021',
  '18030',
  '18031',
  '18040',
  '18041',
  '18050',
  '18051',
  '18060',
  '18061',
  'idle',
];
const ALL = [
  ...Array<number[]>(3).fill([4, 3, 3, 3, 3]).flat(), // ONE to THREE
  5,
  5,
  4,
  4,
  4, // FOUR
  12,
  12,
  24,
  24,
  24, // FIVE!
];

describe('5-TIMES: the motions', () => {
  it.each(DIRS)('start each special, facing %s', (_, dir) => {
    for (const [name, script] of [
      ['redWake', 221],
      ['cometRise', 233],
      ['catchUp', 18003],
      ['fire', 226],
      ['one', 18020],
    ] as const) {
      const { match, one } = fight(dir, 600);
      press(match, MOVES[name](dir));
      match.step({}, {});
      expect(playing(one), name).toBe(script);
      expect(one.facing).toBe(dir);
    }
    // RED WAKE and CATCH UP by their keys too.
    for (const [input, script] of [
      [{ iori: true }, 221],
      [{ ex: true }, 18003],
    ] as const) {
      const { match, one } = fight(dir, 600);
      match.step(input, {});
      match.step({}, {});
      expect(playing(one)).toBe(script);
    }
  });
});

describe('5-TIMES: SKY CLEAVER', () => {
  it.each(DIRS)(
    'launches on K and chases with jump then G, facing %s',
    (_, dir) => {
      const { match, one, two } = fight(dir, 150);
      match.step({ hitUp: true }, {});
      expect(playing(one)).toBe(18110);
      run(match, 12);
      expect(two.action).toBe('launchUp');
      for (let t = 13; t < 100; t++)
        match.step({ jump: t === 30, punch: t === 54 }, {});
      expect(one.damage).toBe(35 + 20);
      expect(one.hits).toBe(6);
    },
  );

  it('leaves him grounded on a miss or guard', () => {
    for (const gap of [120, 500]) {
      const { match, one, two } = fight(1, gap);
      for (let t = 0; t < 40; t++) {
        match.step({ hitUp: t === 0, jump: t === 30 }, { guard: true });
        expect(playing(one)).not.toBe(18111);
        expect(two.action).not.toBe('launchUp');
      }
    }
  });
});

describe('5-TIMES: five strikes per complete attack', () => {
  it.each([
    ['G', 'punch', 0, [15, 15, 15, 15, 15]],
    ['H', 'kick', 0, [15, 15, 15, 15, 15]],
    ['J', 'throw', 0, [4, 4, 4, 4, 4]],
    ['air G', 'punch', 14, [4, 4, 4, 4, 4]],
    ['air J', 'throw', 14, [4, 4, 4, 4, 4]],
    ['air H', 'kick', 6, [3, 3, 2, 2, 2]],
    ['FIRE', 'axe', 0, [20, 20, 20, 20, 20]],
  ] as const)(
    '%s deals five separate hits in either direction',
    (_, button, at, expected) => {
      for (const [, dir] of DIRS) {
        const { match, one, two } = fight(dir, 130);
        const losses: number[] = [];
        for (let t = 0; t < 120; t++) {
          const hp = two.hp;
          match.step(
            t === at ? { [button]: true } : t === 0 ? { jump: true } : {},
            {},
          );
          if (two.hp < hp) losses.push(hp - two.hp);
        }
        expect(losses).toEqual(expected);
        expect(one.hits).toBe(5);
        expect(one.damage).toBe(two.maxHp - two.hp);
      }
    },
  );

  it.each([
    ['punch', 128],
    ['kick', 133],
    ['axe', 127],
    ['drill', 127],
  ] as const)(
    'shows five distinct swings or throws on %s',
    (button, release) => {
      const { match, one, two } = fight(1, 130);
      const counters = new Set<number>();
      let count = 0;
      for (let t = 0; t < 115; t++) {
        const before = fighterPose(one).image;
        match.step(t ? {} : { [button]: true }, {});
        if (before !== release && fighterPose(one).image === release) count++;
        for (const e of match.effects)
          if (e.counter?.victim === two) counters.add(e.counter.count);
      }
      expect(count).toBe(5);
      expect([...counters]).toEqual([2, 3, 4, 5]);
    },
  );

  it.each([
    ['kick', [212], [15, 27, 39, 51, 63]],
    ['axe', [227], [20, 33, 46, 59, 72]],
    ['drill', [230, 18012], [8, 21, 34, 47, 60]],
  ] as const)(
    'releases five individual shots on %s at long range',
    (button, clips, expected) => {
      const { match, two } = fight(1, 1100);
      const shots = new Map<unknown, number>();
      for (let t = 0; t < 115; t++) {
        match.step(t ? {} : { [button]: true }, {});
        for (const e of match.effects)
          if (clips.some((c) => c === e.clip) && !shots.has(e)) shots.set(e, t);
      }
      expect([...shots.values()]).toEqual(expected);
      if (button !== 'axe') expect(two.hp).toBe(two.maxHp);
    },
  );

  it.each([
    ['axe', 200, [227, 228]],
    ['drill', 160, [230]],
  ] as const)(
    'keeps the additive %s volley and its trails dim on contact',
    (key, gap, clips) => {
      const { match, two } = fight(1, gap);
      const seen = new Set<number>();
      for (let t = 0; t < 100; t++) {
        match.step({ [key]: t === 0 }, {});
        for (const e of match.effects) {
          if (e.age < 0 || !clips.some((clip) => clip === e.clip)) continue;
          seen.add(Number(e.clip));
          expect(e.color.fade).toBeGreaterThanOrEqual(16);
          if (e.trail) expect(e.trail.spec.fade).toBeGreaterThanOrEqual(16);
        }
      }
      expect([...seen]).toEqual(clips);
      expect(two.maxHp - two.hp).toBe(100);
    },
  );

  it('lets individual grenades miss at the end of the arc', () => {
    const { match, two } = fight(1, 495);
    match.step({ kick: true }, {});
    run(match, 170);
    const damage = two.maxHp - two.hp;
    expect(damage).toBeGreaterThan(0);
    expect(damage).toBeLessThan(75);
    expect(damage % 15).toBe(0);
  });

  it('lands all five grenades at the far end of a throw', () => {
    const { match, one } = fight(1, 420);
    match.step({ kick: true }, {});
    run(match, 150);
    expect([one.hits, one.damage]).toEqual([5, 75]);
  });

  it('leaves unlisted actions and other fighters’ effects at one strike', () => {
    const { one } = fight();
    expect(strikes(one, one)).toBe(1);
    expect(strikes(one, newEffect({ who: 'times', clip: 212 }))).toBe(1);
  });

  it.each([151, 165])(
    'finishes RED WAKE through DELTA’s phase at %i HP',
    (hp) => {
      const { match, one, two } = fight(1, 160, {
        sides: ['fivetimes', 'delta'],
      });
      two.hp = hp;
      match.step({ iori: true }, {});
      run(match, 14);
      expect([one.hits, two.phase?.safe]).toEqual([1, true]);
      run(match, 12);
      expect([one.hits, one.damage, two.hp]).toEqual([5, 50, hp - 50]);
    },
  );

  it('keeps DELTA safe from the next swing after the first one triggers his phase', () => {
    const { match, one, two } = fight(1, 130, {
      sides: ['fivetimes', 'delta'],
    });
    two.hp = 151;
    match.step({ punch: true }, {});
    run(match, 40);
    expect([one.hits, one.damage, two.hp]).toEqual([1, 15, 136]);
  });

  it('drops outstanding strikes when a separate hit starts DELTA’s phase', () => {
    const { match, one, two } = fight(1, 160, {
      sides: ['fivetimes', 'delta'],
    });
    two.hp = 210;
    match.step({ iori: true }, {});
    run(match, 14);
    expect(two.hp).toBe(200);
    // A second attack crosses the mark before the next strike.
    two.hp = 150;
    phaseHit(two, 200, two.hp);
    run(match, 12);
    expect([one.hits, one.damage, two.hp]).toEqual([1, 10, 150]);
  });

  it('skips reaction power and stops when the full RED WAKE is lethal', () => {
    const finish = (hp: number) => {
      const { match, one, two } = fight();
      two.hp = hp;
      match.step({ iori: true }, {});
      run(match, 19);
      return [
        two.hp,
        two.action,
        one.power,
        two.power,
        one.hitStop,
        two.hitStop,
      ];
    };
    expect(finish(15)).toEqual(finish(1));
  });

  it('pauses a confirmed RED WAKE during a freeze, then finishes without another cancel', () => {
    const { match, one, two } = fight();
    press(match, MOVES.redWake(1));
    for (let t = 0; t < 40 && !one.hits; t++) match.step({}, {});
    run(match, 1);
    match.freeze = two.hitStop = 20;
    run(match, 19);
    expect([one.hits, one.damage]).toEqual([1, 10]);
    run(match, 16);
    expect([one.hits, one.damage, two.struck]).toEqual([5, 50, 5]);
  });

  it.each(DIRS)(
    'scores a late RED WAKE in full at time-up, facing %s',
    (_, dir) => {
      const { match, one, two } = fight(dir);
      match.mode = 'cpu';
      one.hp = 380;
      // 380/400 beats 460/510, but would lose to 500/510 after just one hit.
      match.step({ iori: true }, {});
      run(match, 14);
      expect([one.hits, two.hp]).toEqual([1, 500]);
      match.ticks = 5999;
      run(match, 3);
      expect([match.winner, one.hits, two.hp]).toEqual(['player', 5, 460]);
      run(match, 20);
      expect(one.damage).toBe(50);
    },
  );

  it.each([2, 9])(
    'scores both sides of a lethal trade with 1P at %i HP',
    (hp) => {
      const { match, one, two } = fight(1, 120, {
        sides: ['fivetimes', 'fivetimes'],
      });
      match.mode = 'cpu';
      one.hp = hp;
      two.hp = 11 - hp;
      match.step({ iori: true }, { iori: true });
      run(match, 22);
      expect([one.hp, two.hp, match.winner]).toEqual([0, 0, 'draw']);
      run(match, 200);
      expect([one.action, two.action]).toEqual(['koLand', 'koLand']);
    },
  );

  it('counts RED WAKE once for a summoned DoraEmon’s damage decay', () => {
    const { match, one, two } = fight();
    const ally = match.summon('dora', 1)!;
    match.cpus[2] = null;
    ally.x = 100;
    match.step({ iori: true }, {});
    run(match, 30);
    expect([one.hits, two.struck]).toEqual([5, 5]);

    // 2% per contact takes nothing off 30 for one contact, but 3 for five.
    ally.x = two.x - 210;
    ally.facing = 1;
    enter(match, ally, 250, 17);
    run(match, 1);
    expect([ally.damage, two.struck]).toEqual([30, 6]);
  });

  it('keeps 3-TIMES’s dashing axe at three hits', () => {
    const { match, one } = fight(1, 130, { sides: ['times', 'ryuko'] });
    match.step({ punch: true }, {});
    run(match, 100);
    expect([one.hits, one.damage]).toEqual([3, 14]);
  });
});

describe('5-TIMES: RED WAKE', () => {
  it('keeps contact through the first active tick and opens up on the next', () => {
    expect(pushboxes(221, 14, 'fivetimes').length).toBeGreaterThan(0);
    expect(hurtboxes(221, 14, 'fivetimes')).toEqual([]);
    expect(hurtboxes(221, 15, 'fivetimes').length).toBeGreaterThan(0);
  });

  it.each(DIRS)('chips a corner guard only once, facing %s', (_, dir) => {
    // The change from brace to stand is still the same swing. A box with
    // kind bit 1 set would re-arm on the second display and chip twice.
    const { match, two } = cornered(dir);
    press(match, MOVES.redWake(dir), { guard: true });
    for (let t = 0; t < 80; t++) match.step({}, { guard: true });
    expect(two.maxHp - two.hp).toBe(15);
  });

  it.each(DIRS)(
    'dashes into five strikes for 50, leaving an afterimage where it began, facing %s',
    (_, dir) => {
      for (const gap of [120, 260, 380]) {
        const { match, one, two } = fight(dir, gap);
        press(match, MOVES.redWake(dir));
        const from = one.x;
        const hits: number[] = [];
        for (let t = 0, hp = two.hp; t < 120; t++, hp = two.hp) {
          match.step({}, {});
          if (two.hp < hp) hits.push(hp - two.hp);
        }
        expect(hits, `${gap}`).toEqual([10, 10, 10, 10, 10]);
        expect(one.wake.waiting.map((w) => w.x)).toEqual([from]);
        expect(dir * (one.x - from)).toBeGreaterThan(gap / 3);
        expect(one.action).toBe('idle');
      }
      // Out of reach it still leaves one.
      const { match, one, two } = fight(dir, 900);
      press(match, MOVES.redWake(dir));
      run(match, 80);
      expect([two.hp, one.wake.waiting.length, one.action]).toEqual([
        two.maxHp,
        1,
        'idle',
      ]);
    },
  );

  it.each(DIRS)(
    'lets a super cancel it on a hit, not on a miss or a guard, facing %s',
    (_, dir) => {
      for (const [gap, guard, cancels] of [
        [200, false, true],
        [900, false, false],
        [200, true, false],
      ] as const) {
        const { match, one } = fight(dir, gap);
        one.stock = 3;
        press(match, MOVES.redWake(dir), { guard });
        const mine: unknown[] = [];
        // The motion already played the first tick of RED WAKE. Press the super
        // after the axe reaches. Only a clean hit can cancel into PIN 5.
        for (let t = 1; t < 40; t++) {
          match.step({ musashi: t === 15 }, { guard });
          if (mine.at(-1) !== playing(one)) mine.push(playing(one));
        }
        expect(mine, `${gap} ${guard}`).toEqual(
          cancels ? [221, 18100, 18080] : guard ? [221, 18101] : [221],
        );
        // A miss can buffer PIN 5, but only once recovery has finished.
        if (!cancels && !guard) {
          match.step({}, {});
          expect(playing(one)).toBe(18080);
        }
      }
    },
  );
});

// The four opening crescents and their launching finisher.
const crescents = (match: Match) =>
  match.effects.filter((e) => /^(230|18012)(\+|$)/.test(String(e.clip)));

describe('5-TIMES: COMET RISE', () => {
  it.each(DIRS)(
    'fires five crescents and launches on the last without leaving the floor, facing %s',
    (_, dir) => {
      for (const gap of [112, 160, 240]) {
        const { match, one, two } = fight(dir, gap);
        press(match, MOVES.cometRise(dir));
        let from: number | undefined;
        const hits: [number, string][] = [];
        let y = 0;
        let most = 0;
        for (let t = 0, hp = two.hp; t < 150; t++, hp = two.hp) {
          match.step({}, {});
          most = Math.max(most, crescents(match).length);
          if (one.wake.waiting.length) from ??= one.x;
          y = Math.min(y, one.y);
          if (two.hp < hp) hits.push([hp - two.hp, two.action]);
          else if (hits.length === 5 && hits[4][1] !== 'launchAway')
            hits[4][1] = two.action;
        }
        expect(
          hits.map(([took]) => took),
          `${gap}`,
        ).toEqual([20, 20, 20, 20, 20]);
        expect(hits[4][1]).toBe('launchAway');
        expect(most).toBeGreaterThan(1);
        // Where it was cast, which is where he stands.
        expect(one.wake.waiting.map((w) => [w.x, w.y])).toEqual([[from, 0]]);
        expect([y, one.action]).toEqual([0, 'idle']);
      }
    },
  );

  // Five independent contacts from touching to long range, whatever the
  // size of the one it meets (CHUNG and KAY stand lower, and it passes over
  // them sooner).
  it.each(PLACES)(
    'strikes a standing %s five times from any range, %s',
    (foe, place) => {
      for (const dir of [1, -1] as const)
        for (const gap of [40, 130, 220, 310, foe === 'kay' ? 450 : 495]) {
          const { match, two } = facingA(foe, place, gap, dir);
          press(match, MOVES.cometRise(dir));
          const hits: number[] = [];
          for (let t = 0, hp = two.hp; t < 150; t++, hp = two.hp) {
            match.step({}, {});
            if (two.hp < hp) hits.push(hp - two.hp);
          }
          expect(hits, `${dir} ${gap}`).toEqual([20, 20, 20, 20, 20]);
        }
    },
  );

  it.each(DIRS)('chips once per crescent on guard, facing %s', (_, dir) => {
    const { match, two } = fight(dir, 140);
    press(match, MOVES.cometRise(dir), { guard: true });
    const hits: number[] = [];
    for (let t = 0, hp = two.hp; t < 150; t++, hp = two.hp) {
      match.step({}, { guard: true });
      if (two.hp < hp) hits.push(hp - two.hp);
    }
    expect(hits).toEqual([6, 6, 6, 6, 6]);
  });

  it('holds the launching crescent through a freeze', () => {
    const { match, two } = fight(1, 300);
    press(match, MOVES.cometRise(1));
    const last = () => crescents(match).find((e) => e.clip === 18012)!;
    for (let t = 0; t < 100 && !last(); t++) match.step({}, {});
    run(match, 2);
    const at = [last().x, last().y, last().age];
    match.freeze = 30;
    run(match, 30);
    expect([last().x, last().y, last().age]).toEqual(at);
    expect(two.maxHp - two.hp).toBe(80);
    run(match, 100);
    expect(two.maxHp - two.hp).toBe(100);
    expect(crescents(match)).toEqual([]);
  });
});

describe('5-TIMES: ONE · TWO · THREE · FOUR · FIVE!', () => {
  it.each(DIRS)(
    'takes 166, holds the victim from ONE to the last and ends behind it, facing %s',
    (_, dir) => {
      for (const gap of [112, 160, 260, 360]) {
        const { rows, one, two } = five(fight(dir, gap), dir);
        expect(played(rows), `${gap}`).toEqual(WHOLE);
        expect(took(rows)).toEqual(ALL);
        expect(one.hits).toBe(25);
        expect(held(rows)).toBe(true);
        // The last launches, and he is on its far side from where he began.
        const last = blows(rows).at(-1)!;
        expect(rows.find((r) => r.t === last.t + 1)!.theirs).toBe('launchAway');
        expect(dir * (one.x - two.x)).toBeGreaterThan(0);
        expect(one.facing).toBe(-dir);
      }
    },
  );

  it.each(DIRS)(
    'leaves one where each step began and one at FOUR’s peak, five of him as FIVE! is called, facing %s',
    (_, dir) => {
      const { rows, began, match, one } = five(fight(dir), dir);
      const [ones, two, three, four, call] = began;
      // Each step's own, where he stood as it began.
      const starts = [ones, two, three].map((t) => rows[t - 1]?.x ?? rows[0].x);
      const spots = rows[call].waiting;
      expect(spots.slice(0, 3).map((w) => w.y)).toEqual([0, 0, 0]);
      spots
        .slice(0, 3)
        .forEach((w, i) => expect(w.x).toBeCloseTo(starts[i], 0));
      // FOUR's hangs in the air, between where he leapt from and came down.
      expect(spots[3].y).toBeLessThan(-150);
      expect(dir * (spots[3].x - rows[four].x)).toBeGreaterThan(0);
      expect(dir * (rows[call].x - spots[3].x)).toBeGreaterThan(0);
      // Four wait and he calls: five of him, lit on the read-out.
      expect(spots).toHaveLength(4);
      expect(rows[call].dashes).toBe(0);
      expect(rows.slice(call).find((r) => r.dashes)!.dashes).toBe(4);
      // The read-out before the call: all five.
      const again = five(
        fight(dir),
        dir,
        [20, 20, 20, null],
        undefined,
        undefined,
        call,
      );
      expect(again.one.wake.waiting).toHaveLength(4);
      expect(readout(again.match, again.one)?.tag).toMatchObject({ lit: true });
      expect([match.effects.filter((e) => e.dash), one.wake.waiting]).toEqual([
        [],
        [],
      ]);
    },
  );

  // The copy is where the leap was highest, whatever FOUR meets on the way up:
  // on a hit or a guard he is in 18051 by then, on a miss still in 18050.
  it.each(
    DIRS.flatMap(([name, dir]) =>
      (['hit', 'guarded', 'on nothing', 'over a cornered one'] as const).map(
        (how) => [how, name, dir] as const,
      ),
    ),
  )(
    'leaves FOUR’s at the very top of the leap, %s, facing %s',
    (how, _, dir) => {
      const it = how === 'over a cornered one' ? cornered(dir) : fight(dir);
      const { rows, began, two } = five(
        it,
        dir,
        undefined,
        () => (how === 'guarded' ? { guard: true } : {}),
        (row) => {
          // Gone as FOUR begins, and kept out of its reach.
          if (how === 'on nothing' && Number(row?.mine) >= 18050)
            it.two.x = dir === 1 ? RIGHT_WALL : LEFT_WALL;
        },
      );
      const leap = rows.slice(began[3]).filter((r) => r.y < 0);
      expect(leap.some((r) => r.mine === '18051')).toBe(how !== 'on nothing');
      const top = leap.reduce((a, b) => (b.y < a.y ? b : a));
      // The 12th of the 24 ticks of motion: y = 12 vy + 78 g, by the arc's sum.
      expect(top.y).toBeCloseTo(-221.2, 1);
      const after = rows.find((r) => r.t === top.t + 1)!;
      expect(after.waiting.at(-1)).toEqual({ x: top.x, y: top.y });
      expect(two.hp).toBeGreaterThan(0);
    },
  );

  it.each(DIRS)(
    'takes the place of the afterimages already out, facing %s',
    (_, dir) => {
      const it = fight(dir);
      const old = [100, 500, 1400, 1800];
      for (const x of old) leave(it.match, it.one, x);
      const { rows, began } = five(it, dir);
      const spots = rows[began[4]].waiting;
      expect(spots).toHaveLength(4);
      expect(spots.map((w) => w.x).filter((x) => old.includes(x))).toEqual([]);
      expect(took(rows)).toEqual(ALL);
    },
  );

  // Every tick a press may come on, for each step: the ones that bring the
  // next step all hold the victim until it lands.
  it.each(DIRS)(
    'takes each press from early in a step to late, never freeing the victim, facing %s',
    (_, dir) => {
      const accepted = [0, 1, 2, 3].map((step) => {
        const ticks: number[] = [];
        for (let at = 1; at <= 60; at++) {
          const presses: (number | null)[] = [20, 20, 20, 30];
          presses[step] = at;
          const { rows, began } = five(fight(dir), dir, presses);
          if (began[step + 1] === undefined) continue;
          expect(held(rows), `step ${step} at ${at}`).toBe(true);
          expect(took(rows), `step ${step} at ${at}`).toEqual(ALL);
          ticks.push(at);
        }
        // One run of ticks, with no hole in it.
        expect(ticks.at(-1)! - ticks[0] + 1).toBe(ticks.length);
        return [ticks[0], ticks.at(-1)!];
      });
      // Ticks after the step began, with a blow on tick 14 (ONE) or 10.
      expect(accepted).toEqual([
        [4, 37],
        [4, 33],
        [4, 31],
        [9, 42],
      ]);
    },
  );

  it('comes of a mashed H all the same', () => {
    const it = fight();
    press(it.match, MOVES.one(1).slice(0, 3));
    it.match.step(MOVES.one(1)[3], {});
    // Until FIVE!'s recovery, past which H throws his grenade again.
    for (let t = 0; t < 400 && playing(it.one) !== 18061; t++)
      it.match.step(t % 2 ? { kick: true } : {}, {});
    expect([playing(it.one), it.two.maxHp - it.two.hp]).toEqual([18061, 166]);
  });

  it.each(DIRS)(
    'gives nothing after a ONE on nothing but its own afterimage, facing %s',
    (_, dir) => {
      const { rows, one } = five(
        fight(dir, 600),
        dir,
        [20, 20, 20, 30],
        undefined,
        undefined,
        100,
      );
      expect(played(rows)).toEqual(['18020', 'idle']);
      expect(one.wake.waiting).toHaveLength(1);
      // Mashing H, out of reach: no TWO, and no second ONE after it.
      const it = fight(dir, 600);
      press(it.match, MOVES.one(dir));
      const mine: unknown[] = [];
      for (let t = 0; t < 100; t++) {
        it.match.step(t % 2 ? { kick: true } : {}, {});
        if (mine.at(-1) !== playing(it.one)) mine.push(playing(it.one));
      }
      // 211 is his grenade, H's own.
      expect(mine.filter((m) => m !== 'idle').slice(0, 2)).toEqual([
        18020, 211,
      ]);
      expect(it.one.wake.waiting).toHaveLength(1);
    },
  );

  it.each([1, 2, 3])(
    'goes on from step %i only if that step met the opponent',
    (step) => {
      const it = fight();
      // Gone before the step's blow: nothing to meet.
      let at = 0;
      const { rows, began } = five(
        it,
        1,
        [20, 20, 20, 30],
        undefined,
        (row) => {
          if (row?.mine === `${STEPS[step]}` && !at) at = row.t;
          if (at) it.two.x = 1800;
        },
      );
      expect(began[step]).toBeDefined();
      expect(began[step + 1]).toBeUndefined();
      expect(took(rows)).toEqual(ALL.slice(0, step * 5));
      // FOUR lands through its other landing, and he is free.
      expect(rows.at(-1)!.mine).toBe('idle');
      if (step === 3) expect(played(rows)).toContain('18053');
    },
  );

  it.each([0, 1, 2, 3])(
    'may be stopped after %i more presses, leaving the afterimages out',
    (presses) => {
      const at = [20, 20, 20, null].map((t, i) => (i < presses ? t : null));
      const it = fight();
      const { rows, one } = five(it, 1, at, undefined, undefined, 220);
      expect(took(rows)).toEqual(ALL.slice(0, (presses + 1) * 5));
      expect([one.action, one.wake.waiting.length]).toEqual([
        'idle',
        presses + 1,
      ]);
      // They wait their 4 s out, and CATCH UP can call them.
      press(it.match, MOVES.catchUp(one.facing));
      run(it.match, 3);
      expect(playing(one)).toBe(18001);
    },
  );

  it.each(DIRS)(
    'draws a cornered opponent out to come down behind it, facing %s',
    (_, dir) => {
      const wall = dir === 1 ? RIGHT_WALL : LEFT_WALL;
      for (const gap of [112, 180, 300]) {
        const it = cornered(dir, gap);
        expect(it.two.x).toBe(wall);
        const { rows, one, two } = five(it, dir);
        expect(took(rows), `${gap}`).toEqual(ALL);
        expect(held(rows)).toBe(true);
        expect(dir * (one.x - two.x)).toBeGreaterThan(100);
        expect(dir * (wall - one.x)).toBeGreaterThanOrEqual(0);
        // Drawn over the leap's ticks, never snatched across the stage.
        const steps = rows.map((r, i) => (i ? r.foe - rows[i - 1].foe : 0));
        expect(Math.max(...steps.map(Math.abs))).toBeLessThan(25);
      }
      // His own back to the wall, the opponent in front.
      const back = fight(dir, 130, {
        at: dir === 1 ? LEFT_WALL + 65 : RIGHT_WALL - 65,
      });
      const { rows, one, two } = five(back, dir);
      expect(took(rows)).toEqual(ALL);
      expect(dir * (one.x - two.x)).toBeGreaterThan(100);
    },
  );

  it.each(DIRS)(
    'goes on when guarded, for chip, and FIVE! is guarded too, facing %s',
    (_, dir) => {
      const { rows, two } = five(fight(dir), dir, [20, 20, 20, 30], () => ({
        guard: true,
      }));
      expect(played(rows)).toEqual(WHOLE);
      expect(took(rows)).toEqual([4, 4, 4, 6, 7, 7, 7, 7]);
      expect(rows.map((r) => r.theirs)).not.toContain('launchAway');
      expect(two.maxHp - two.hp).toBe(46);
      // Stopping on a guard, he recovers as after any other step.
      const stopped = five(fight(dir), dir, [null, null, null, null], () => ({
        guard: true,
      }));
      expect(played(stopped.rows)).toEqual(['18020', '18021', 'idle']);
    },
  );

  it.each(DIRS)(
    'holds one who guards too late, or lets the guard go too soon, facing %s',
    (_, dir) => {
      // Guard and attack, mashed from the first blow on: still the whole 166.
      const late = five(fight(dir), dir, [20, 20, 20, 30], (row) =>
        row && blows([row]).length === 0 && row.hp < lifeOf('ryuko')
          ? { guard: row.t % 4 < 2, punch: row.t % 4 === 2 }
          : {},
      );
      expect(late.two.maxHp - late.two.hp).toBe(166);
      expect(held(late.rows)).toBe(true);
      // Guarding ONE and nothing after: in block stun it goes on guarding,
      // FIVE!'s four from the other side too.
      const early = five(fight(dir), dir, [20, 20, 20, 30], (row) =>
        row && row.hp < lifeOf('ryuko') ? {} : { guard: true },
      );
      expect(took(early.rows)).toEqual([4, 4, 4, 6, 7, 7, 7, 7]);
    },
  );

  // A CPU opponent guards by chance while free, and not out of a reaction.
  it('holds a CPU opponent that would guard at every chance but the first', () => {
    const it = fight();
    it.match.mode = 'cpu';
    const cpu = it.match.cpus[1]!;
    let asked = 0;
    cpu.input = () => ({});
    cpu.guards = () => {
      asked++;
      return it.two.hp < it.two.maxHp;
    };
    const { rows, two } = five(it, 1, [20, 20, 20, 30], () => undefined);
    expect(asked).toBeGreaterThan(0);
    expect(took(rows)).toEqual(ALL);
    expect(two.maxHp - two.hp).toBe(166);
  });

  it('lands on another 5-TIMES, whose own afterimages stay', () => {
    const it = fight(1, 160, { sides: ['fivetimes', 'fivetimes'] });
    leave(it.match, it.two, 300);
    const { rows, two } = five(
      it,
      1,
      [20, 20, 20, 30],
      undefined,
      undefined,
      250,
    );
    expect(took(rows)).toEqual(ALL);
    expect(held(rows)).toBe(true);
    expect(two.wake.waiting).toHaveLength(1);
  });

  it('plays on through a super’s freeze, mid-leap and with the call out', () => {
    for (const [script, after] of [
      ['18050', 8],
      ['18050', 20],
      ['18060', 3],
      ['18030', 5],
    ] as const) {
      const it = fight();
      let since = 0;
      const { rows, one, two } = five(
        it,
        1,
        [20, 20, 20, 30],
        undefined,
        (row) => {
          if (row?.mine === script) since++;
          if (since === after) it.match.freeze = 40;
        },
      );
      expect(took(rows), `${script}+${after}`).toEqual(ALL);
      expect(one.x).toBeGreaterThan(two.x);
      expect(one.action).toBe('idle');
    }
  });

  // A blow of the other side's, wherever he is: Ryuko's screen-wide object.
  const blow = (match: Match, f: Fighter) => {
    const facing = f.x < 960 ? -1 : 1;
    spawn(match, 1, 324, {
      x: f.x - facing * 644 * 1.5,
      y: f.y - 60,
      facing,
    });
  };

  it.each([
    ['ONE, hopping', '18020', 6],
    ['ONE, met', '18021', 3],
    ['TWO', '18030', 4],
    ['THREE', '18040', 4],
    ['FOUR, crouched', '18050', 2],
    ['FOUR, rising', '18050', 8],
    ['FOUR, carrying over', '18051', 3],
    ['FOUR, landed', '18052', 1],
    ['FIVE!, winding up', '18060', 1],
    ['FIVE!, its call out', '18060', 4],
  ] as const)('is hit out of %s and left free', (_, script, after) => {
    const it = fight();
    let since = 0;
    let out = 0;
    const { rows, match, one, two } = five(
      it,
      1,
      // Unpressed, he stands on FOUR's landing.
      [20, 20, 20, script === '18052' ? null : 30],
      undefined,
      (row) => {
        if (row?.mine === script && ++since === after) blow(it.match, it.one);
        if (since >= after && it.one.action !== 'script') out++;
      },
    );
    expect(out).toBeGreaterThan(0);
    expect(rows.at(-1)!.mine).toBe('idle');
    expect([one.vault, dashes(match)]).toEqual([null, []]);
    expect([one.y, two.action]).toEqual([0, 'idle']);
  });

  // RARIO's mushrooms put their victim in a script of his own, not a reaction:
  // that ends the leap too, which else went on steering him and the opponent.
  it.each([173, 177])('is taken out of FOUR’s leap by mushroom %i', (item) => {
    const it = fight(1, 160, { sides: ['fivetimes', 'rario'] });
    let since = 0;
    let taken = 0;
    const { rows, one } = five(it, 1, [20, 20, 20, 30], undefined, (row) => {
      if (row?.mine === '18050' && ++since === 8)
        spawn(it.match, 1, item, { x: it.one.x, y: it.one.y });
      if (['158', '159'].includes(String(row?.mine))) {
        taken++;
        expect(it.one.vault).toBeNull();
      }
    });
    expect(taken).toBeGreaterThan(0);
    expect([rows.at(-1)!.mine, one.y]).toEqual(['idle', 0]);
  });

  // Nothing drops him early now, but the floor is the leap's end all the same:
  // else it would go on steering him, and the opponent, from there.
  it('ends FOUR’s leap on the floor, before its time too', () => {
    const it = fight();
    let since = 0;
    five(it, 1, [20, 20, 20, 30], undefined, (row) => {
      if (row?.mine !== '18050' || ++since !== 8) return;
      expect(it.one.vault!.left).toBeGreaterThan(1);
      Object.assign(it.one, { y: 0, vy: 1 });
      it.match.step({}, {});
      expect(it.one.vault).toBeNull();
    });
    expect(since).toBeGreaterThanOrEqual(8);
  });

  it.each(['redWake', 'cometRise'] as const)(
    'protects the startup of %s through the first swing or crescent release',
    (move) => {
      const { match, one } = fight(1, 900);
      press(match, MOVES[move](1));
      run(match, 4);
      blow(match, one);
      run(match, 7);
      expect(one.hp).toBe(one.maxHp);
      expect(playing(one)).toBe(move === 'redWake' ? 221 : 233);
    },
  );

  it.each([
    ['RED WAKE', 'redWake', 14],
    ['COMET RISE, after it', 'cometRise', 20],
  ] as const)('is hit out of %s and left free', (_, move, after) => {
    const { match, one } = fight(1, 900);
    press(match, MOVES[move](1));
    run(match, after);
    blow(match, one);
    run(match, 4);
    expect(one.action).not.toBe('script');
    run(match, 500);
    expect(one.action).toBe('idle');
  });

  it.each([
    ['ONE', 18020, 1],
    ['TWO', 18030, 1],
    ['THREE', 18040, 1],
    ['FOUR', 18050, 1],
    ['FIVE!’s first', 18060, 1],
    // Low life reduces each copy to 14. The fourth lands the KO.
    ['FIVE!’s last', 18060, 50],
  ] as const)('ends the round with a KO by %s blow', (step, script, left) => {
    const it = fight();
    it.match.mode = 'cpu';
    let set = false;
    const { match, one, two } = five(
      it,
      1,
      [20, 20, 20, 30],
      undefined,
      (row) => {
        if (row?.mine === `${script}` && !set) {
          set = true;
          it.two.hp = left;
        }
      },
    );
    expect([two.hp, match.winner]).toEqual([0, 'player']);
    for (let t = 0; t < 2000 && !match.resultReady; t++) match.step({}, {});
    expect(match.resultReady, `${step}`).toBe(true);
    expect([one.vault, one.wake.waiting, dashes(match)]).toEqual([
      null,
      [],
      [],
    ]);
    expect(one.y).toBe(0);
  });

  // The KO'd fly off on their own: he neither follows one nor draws it from
  // the wall any further.
  it.each(DIRS)(
    'finishes FOUR’s leap where it was heading once the opponent is KO’d, facing %s',
    (_, dir) => {
      const it = cornered(dir, 180);
      it.match.mode = 'cpu';
      let set = false;
      const after: number[] = [];
      five(
        it,
        dir,
        [20, 20, 20, 30],
        undefined,
        (row) => {
          if (row?.mine === '18050' && !set) {
            set = true;
            it.two.hp = 1;
          }
          if (!it.two.hp && it.one.y < 0) after.push(it.one.vx);
        },
        300,
      );
      expect(it.two.hp).toBe(0);
      // The first is the KO's own tick, before the leap has seen it.
      expect(after.length).toBeGreaterThan(3);
      expect(new Set(after).size).toBe(1);
    },
  );

  it.each(['18020', '18031', '18040', '18050', '18051', '18052', '18060'])(
    'takes the result when the clock runs out in %s',
    (script) => {
      const it = fight();
      it.match.mode = 'cpu';
      let set = false;
      const { match, one } = five(
        it,
        1,
        [20, 20, 20, script === '18052' ? null : 30],
        undefined,
        (row) => {
          if (row?.mine === script && !set) {
            set = true;
            it.one.hp = it.one.maxHp;
            it.two.hp = 300;
            it.match.ticks = 5995;
          }
        },
      );
      expect(set).toBe(true);
      expect(match.winner).toBe('player');
      for (let t = 0; t < 2000 && !match.resultReady; t++) match.step({}, {});
      expect(match.resultReady).toBe(true);
      expect([one.vault, one.y, dashes(match)]).toEqual([null, 0, []]);
    },
  );
});

// The ways a move could come round again for ever, at no stock. From the
// first hit on the victim holds guard: it must get the guard up before the
// next one.
describe('5-TIMES: no way round again', () => {
  it.each(PLACES)('lets %s guard a second G, %s', (foe, place) => {
    for (const [, dir] of DIRS) {
      const { match, two } = facingA(foe, place, 115, dir);
      let blocked = false;
      for (let t = 0; t < 160; t++) {
        match.step({ punch: t % 2 === 0 }, { guard: two.hp < two.maxHp });
        if (blocks.has(two.action)) {
          blocked = true;
          break;
        }
      }
      expect(two.maxHp - two.hp).toBe(75);
      expect(blocked).toBe(true);
    }
  });

  it.each(DIRS)(
    'lets a cornered Ryuko guard G after H → G → RED WAKE, facing %s',
    (_, dir) => {
      // Cancel after four swings or buffer just after the fifth.
      for (const [cancel, damage] of [
        [45, 185],
        [52, 200],
      ]) {
        const { match, one, two } = cornered(dir, 130);
        one.stock = one.power = 0;
        match.step({ kick: true }, {});
        let blocked = false;
        for (let t = 1; t < 250; t++) {
          const input =
            one.branch === 208 && one.age === cancel - 1
              ? { iori: true }
              : { punch: t % 2 === 0 };
          match.step(input, { guard: two.hp < two.maxHp });
          if (blocks.has(two.action)) {
            blocked = one.branch === 208;
            break;
          }
        }
        expect(two.maxHp - two.hp).toBe(damage);
        expect(blocked).toBe(true);
      }
    },
  );

  // COMET RISE's crescent launches, and against a wall the victim comes down
  // within reach of another. The key is mashed through the recovery, so a
  // buffered press counts too. Trying PIN 5 without stock must not shorten it.
  it.each(
    SIZES.flatMap((foe) =>
      DIRS.flatMap((side) =>
        [false, true].map((pin) => [foe, ...side, pin] as const),
      ),
    ),
  )(
    'lets a cornered %s guard the COMET that follows COMET, facing %s (%i), empty PIN 5 = %s',
    (foe, _, dir, pin) => {
      for (const gap of [240, 300, 360, 480])
        for (const phase of [0, 1]) {
          const { match, one, two } = cornered(dir, gap, ['fivetimes', foe]);
          one.stock = one.power = 0;
          press(match, MOVES.cometRise(dir));
          let refused = false;
          let guarded = false;
          const open: number[] = [];
          // A failed super cancel can interrupt the volley after one shot.
          const cast = new Set<unknown>();
          for (let t = 0; t < 250; t++) {
            const hit = two.hp < two.maxHp;
            const hp = two.hp;
            const input: Input = {};
            // Try PIN 5 from the first tick of the super window.
            if (pin && !refused) input.musashi = one.age >= 8;
            else if (hit && t % 2 === phase) input.drill = true;
            match.step(input, { guard: hit });
            refused ||= playing(one) === 235;
            guarded ||= hit && two.action === 'guard';
            crescents(match).forEach((e) => cast.add(e));
            // Only the first volley may score clean hits.
            const loss = hp - two.hp;
            if (loss > 6) open.push(loss);
          }
          const at = `gap ${gap} phase ${phase} pin ${pin}`;
          expect(refused, at).toBe(pin);
          expect(guarded, at).toBe(true);
          expect(cast.size, at).toBeGreaterThan(1);
          expect(open, at).toEqual(pin ? [20] : [20, 20, 20, 20, 20]);
        }
    },
  );

  // After FIVE!'s launch, a wait, a short dash and ONE again. What the second
  // ONE takes is chip, or nothing: never an open victim's full blow. FIVE!'s
  // recovery (18061) is what gives the launched one the time.
  it.each(PLACES)(
    'lets a %s guard the ONE that follows FIVE!, after a wait and a dash, %s',
    (foe, place) => {
      for (let dash = 0; dash <= 8; dash++)
        for (let wait = 0; wait <= 10; wait++) {
          const { match, one, two } = facingA(foe, place, 120);
          let inputs: Input[] = [...MOVES.one(1)];
          let last: unknown;
          let again = false;
          let replayed = false;
          let first = 0;
          let second = 0;
          for (let t = 0; t < 700; t++) {
            const now = playing(one);
            if (!inputs.length && now !== last) {
              if ([18021, 18031, 18041, 18052].includes(Number(now)))
                inputs = [{ kick: true }];
              else if (last === 18061 && !again) {
                again = true;
                first = two.maxHp - two.hp;
                const dir: Dir = two.x > one.x ? 1 : -1;
                inputs = [
                  ...Array<Input>(wait).fill({}),
                  ...Array<Input>(dash).fill({
                    dash: true,
                    [toward(dir)]: true,
                  }),
                  ...MOVES.one(dir),
                ];
              }
              last = now;
            }
            const hp = two.hp;
            match.step(inputs.shift() ?? {}, { guard: two.hp < two.maxHp });
            replayed ||= again && playing(one) === 18020;
            if (again) second += hp - two.hp;
            if (replayed && one.action === 'idle') break;
          }
          const at = `dash ${dash} wait ${wait}`;
          expect([replayed, first], at).toEqual([true, 166]);
          // ONE chips for 4. A clean hit starts at 4 too, then adds four strikes.
          expect(second, at).toBeLessThanOrEqual(4);
        }
    },
    60_000,
  );

  // G's first strike, ONE out of it, then G again, mashed from wherever in
  // ONE's run-out.
  it.each(PLACES)(
    'lets a %s out between G into ONE and the next G, %s',
    (foe, place) => {
      for (let phase = 0; phase < 6; phase++) {
        const { match, one, two } = facingA(foe, place, 100);
        let inputs: Input[] = [{ punch: true }];
        let cancelled = false;
        let open = 0;
        let guarded = false;
        for (let t = 0; t < 400; t++) {
          const now = String(playing(one)).split('+')[0];
          if (!inputs.length && !one.hitStop) {
            if (now === '208' && one.contact === 2 && !cancelled) {
              cancelled = true;
              inputs = [...MOVES.one(1), {}];
            } else if (
              (now === '18021' || one.action === 'idle') &&
              cancelled &&
              t % 6 === phase
            )
              inputs = [{ punch: true }, {}];
          }
          const struck = two.struck;
          match.step(inputs.shift() ?? {}, { guard: two.hp < two.maxHp });
          if (two.struck > struck) open++;
          guarded ||= blocks.has(two.action);
        }
        // G and ONE met it open, and nothing after them did.
        expect([cancelled, open, guarded], `phase ${phase}`).toEqual([
          true,
          6,
          true,
        ]);
      }
    },
  );
});

// A seeded generator (mulberry32), so a failure can be played again.
function seeded(seed: number) {
  let a = seed;
  return (n: number) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) % n) | 0;
  };
}
// Random play: a walk, a jump, a dash, a guard, a button or a whole motion,
// with H mashed now and then for the chain.
function player(seed: number) {
  const random = seeded(seed);
  let queue: Input[] = [];
  return () => {
    if (!queue.length) {
      const dir: Dir = random(2) ? 1 : -1;
      const side = toward(dir);
      const hold = (input: Input, ticks: number) =>
        Array<Input>(ticks).fill(input);
      const kinds: (() => Input[])[] = [
        () => hold({}, 1 + random(20)),
        () => hold({ [side]: true }, 5 + random(40)),
        () => hold({ crouch: true }, 1 + random(10)),
        () => hold({ guard: true }, 1 + random(30)),
        () => hold({ jump: true, [side]: true }, 2),
        () => [...hold({ dash: true, [side]: true }, 8), { jump: true }],
        () => [{ punch: true }, {}],
        () => [{ kick: true }, {}],
        () => [{ throw: true }, {}],
        () => [{ musashi: true }, {}],
        () => MOVES.redWake(dir),
        () => MOVES.cometRise(dir),
        () => MOVES.catchUp(dir),
        () => MOVES.fire(dir),
        () => MOVES.one(dir),
        () => MOVES.one(dir),
        // Up to him, then the chain with H mashed.
        () => [
          ...hold({ [side]: true }, 20 + random(60)),
          ...MOVES.one(dir),
          ...Array.from({ length: 120 }, (_, t): Input =>
            t % 6 ? {} : { kick: true },
          ),
        ],
      ];
      queue = [...kinds[random(kinds.length)]()];
    }
    return queue.shift()!;
  };
}

// Nothing is NaN, and nobody keeps one script for over 10 s.
function watch(match: Match) {
  const since: { script: unknown; at: number }[] = [];
  return () => {
    match.fighters.forEach((f, i) => {
      expect([f.x, f.y, f.vx, f.vy, f.hp].every(Number.isFinite)).toBe(true);
      const script = f.action === 'script' ? f.branch : null;
      if (script === null || since[i]?.script !== script)
        since[i] = { script, at: match.ticks };
      expect(match.ticks - since[i].at, `${f.who} ${script}`).toBeLessThan(
        1000,
      );
    });
    for (const e of match.effects)
      expect([e.x, e.y].every(Number.isFinite)).toBe(true);
  };
}

describe('5-TIMES: random play', () => {
  it('throws nothing over 32000 ticks of it, and plays every special', () => {
    const seen = new Set<unknown>();
    for (const [seed, sides] of [
      [1, ['fivetimes', 'ryuko']],
      [2, ['ryuko', 'fivetimes']],
      [3, ['fivetimes', 'fivetimes']],
      [4, ['fivetimes', 'fivetimes']],
    ] as const) {
      const match = new Match('practice', false, seed, [...sides]);
      const [a, b] = [player(seed), player(seed + 100)];
      const sound = watch(match);
      for (let t = 0; t < 8000; t++) {
        // Three stocks and full life again now and then.
        if (t % 500 === 0)
          for (const f of match.fighters)
            Object.assign(f, { stock: 3, hp: f.maxHp });
        match.step(a(), b());
        sound();
        for (const f of match.fighters)
          if (f.who === 'fivetimes') seen.add(playing(f));
      }
    }
    for (const script of [221, 233, 18001, ...STEPS])
      expect(seen, `${script}`).toContain(script);
  }, 120_000);
});

describe('5-TIMES: Vs. CPU', () => {
  it.each([
    ['fivetimes', 'ryuko'],
    ['fivetimes', 'zoma'],
    ['fivetimes', 'delta'],
    ['fivetimes', 'shuwa'],
    ['fivetimes', 'fivetimes'],
    ['times', 'fivetimes'],
    ['toppa', 'fivetimes'],
    ['kiki', 'fivetimes'],
    ['giant', 'fivetimes'],
    ['yinan', 'fivetimes'],
  ] as [Who, Who][])(
    'plays %s against %s to the match’s end, a CPU on each side',
    (first, second) => {
      const match = new Match('cpu', true, 7, [first, second], 'court', true);
      const one = new CpuVM(
        CPU_TABLES[first],
        CPU_LEVEL,
        11,
        CPU_CONTROLS[first],
      );
      const sound = watch(match);
      let t = 0;
      for (; t < 120_000 && !match.resultReady; t++) {
        const [f] = match.fighters;
        match.step(f.target ? one.input(f, f.target) : {});
        sound();
      }
      expect(match.resultReady).toBe(true);
      expect(match.matchWinner).not.toBeNull();
      expect(lifeOf(second)).toBeGreaterThan(0);
    },
    120_000,
  );
});
