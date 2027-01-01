// 5-TIMES's wake and CATCH UP (HPA-1080, rules/wake.ts): the still afterimages
// he leaves, and the call that dashes them all to him.
import { describe, expect, it } from 'vitest';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import { readout } from './rules';
import { wakeImages, wakeLeave, wakeStreak } from './rules/wake';
import { CharacterSelect } from './select';
import { enter, made, playing, scriptsOf, spawn } from './testing';

type Side = 'fivetimes' | 'ryuko' | 'delta';

// A practice match, the two `gap` apart.
function fight(sides: [Side, Side] = ['fivetimes', 'ryuko'], gap = 300) {
  const match = new Match('practice', false, 3, sides);
  const [one, two] = match.fighters;
  two.x = one.x + gap;
  for (let t = 0; t < 2; t++) match.step({}, {});
  return { match, one, two };
}
const run = (match: Match, ticks: number, one: Input = {}, two: Input = {}) => {
  for (let t = 0; t < ticks; t++) match.step(one, two);
};
// Places `f` at x, and its opponent at `foe`, both still and facing each other.
function place(match: Match, x: number, foe: number) {
  const [one, two] = match.fighters;
  [one.x, two.x] = [x, foe];
  run(match, 20);
  expect([one.action, two.action]).toEqual(['idle', 'idle']);
  [one.x, two.x] = [x, foe];
}
// Leaves one of `f`'s at (x, y), as his `wake` events do, without moving him.
function leave(match: Match, f: Fighter, x: number, y = 0) {
  const at = { x: f.x, y: f.y };
  Object.assign(f, { x, y });
  wakeLeave(f, false, match.roundTicks);
  Object.assign(f, at);
}
const called = (match: Match, owner = 0) =>
  match.effects.filter((e) => e.dash && e.owner === owner);
// CATCH UP by its key, held one tick.
const call = (match: Match, two: Input = {}) => match.step({ ex: true }, two);
// Runs until the call pose ends, at most 200 ticks.
function untilFree(match: Match, two: Input = {}) {
  const [one] = match.fighters;
  for (let t = 0; t < 200 && one.action === 'script'; t++) match.step({}, two);
  expect(one.action).toBe('idle');
}

describe('5-TIMES: the wake', () => {
  it('leaves one at the start of a run or a back dash, once a second at most, shared', () => {
    const { match, one } = fight();
    const at = one.x;
    run(match, 3, { dash: true, right: true });
    expect(one.branch).toBe(11);
    expect(one.wake.waiting.map((w) => w.x)).toEqual([at]);
    run(match, 80);
    expect(one.action).toBe('idle');
    // The back dash within a second of the run leaves none.
    run(match, 3, { dash: true, left: true });
    expect(one.branch).toBe(12);
    expect(one.wake.waiting).toHaveLength(1);
    run(match, 120);
    const from = one.x;
    run(match, 3, { dash: true, left: true });
    expect(one.wake.waiting.map((w) => w.x)).toEqual([at, from]);
  });

  it('leaves one where a high jump is highest', () => {
    const { match, one } = fight(['fivetimes', 'ryuko'], 900);
    run(match, 12, { dash: true, right: true });
    run(match, 2, { dash: true, right: true, jump: true });
    expect(one.branch).toBe(6);
    let top = 0;
    let x = 0;
    for (let t = 0; t < 100 && one.action === 'script'; t++) {
      match.step({}, {});
      if (one.y < top) [top, x] = [one.y, one.x];
    }
    expect(top).toBeLessThan(-300);
    expect(one.wake.waiting).toHaveLength(2);
    expect(one.wake.waiting[1]).toMatchObject({ x, y: top });
  });

  it('keeps four, a fifth taking the oldest one’s place', () => {
    const { match, one } = fight();
    for (const x of [100, 200, 300, 400, 500]) leave(match, one, x);
    expect(one.wake.waiting.map((w) => w.x)).toEqual([200, 300, 400, 500]);
  });

  it('fades each after 4 s, a super’s freeze holding its time', () => {
    const { match, one } = fight();
    leave(match, one, 100);
    run(match, 339);
    // Solid until its last 0.6 s.
    expect(wakeImages(one)[0].alpha).toBe(1);
    run(match, 31);
    expect(wakeImages(one)[0].alpha).toBeCloseTo(0.5, 5);
    match.freeze = 50;
    run(match, 30);
    expect(wakeImages(one)[0].alpha).toBeCloseTo(0.5, 5);
    run(match, 20 + 29);
    expect(one.wake.waiting).toHaveLength(1);
    run(match, 1);
    expect(one.wake.waiting).toHaveLength(0);
  });

  // In a mirror match the 2P's are blue, waiting, called and trailing.
  it('draws the second of two 5-TIMES in blue', () => {
    const { match, one, two } = fight(['fivetimes', 'fivetimes'], 400);
    leave(match, one, 100);
    leave(match, two, 500);
    const red = { mode: 1, r: 8, g: -16, b: -12 };
    const blue = { mode: 1, r: -12, g: -16, b: 8 };
    expect(wakeImages(one)[0].color).toMatchObject(red);
    expect(wakeImages(two)[0].color).toMatchObject(blue);
    match.step({ ex: true }, { ex: true });
    run(match, 13);
    const [mine, theirs] = [called(match)[0], called(match, 1)[0]];
    expect(mine.color).toMatchObject(red);
    expect(mine.trail!.spec).toMatchObject({ r: 8, b: -12 });
    expect(theirs.color).toMatchObject(blue);
    expect(theirs.trail!.spec).toMatchObject({ r: -12, b: 8 });
    // So are the streaks behind them.
    expect(wakeStreak(mine, one)!.color).toMatchObject({ r: 0, b: 0 });
    expect(wakeStreak(theirs, two)!.color).toMatchObject({ r: -22, b: 22 });
    // As the only one of the two, the 2P's are his own red.
    const alone = fight(['ryuko', 'fivetimes'], 400);
    leave(alone.match, alone.two, 500);
    expect(wakeImages(alone.two)[0].color).toMatchObject(red);
  });

  it('lights a pip for each that waits, and ×5 with all four', () => {
    const { match, one } = fight();
    const row = () => {
      const read = readout(match, one);
      return [read?.pips?.join(' '), read?.tag];
    };
    expect(row()).toEqual([
      'gold hollow hollow hollow hollow',
      { text: '×5', lit: false },
    ]);
    for (const x of [100, 200]) leave(match, one, x);
    expect(row()[0]).toBe('gold ruby ruby hollow hollow');
    for (const x of [300, 400]) leave(match, one, x);
    expect(row()).toEqual([
      'gold ruby ruby ruby ruby',
      { text: '×5', lit: true },
    ]);
    expect(readout(match, match.fighters[1])).toBeUndefined();
  });
});

describe('5-TIMES: CATCH UP', () => {
  // The wind (rules/wind.ts) carries shots, and a gale stalls one flying into
  // it: a called afterimage is neither, and still comes straight to him.
  it.each([1, -1] as const)(
    'comes to him the same way through a gale blowing to %i',
    (dir) => {
      const paths = (wind: Match['wind']) => {
        const { match, one, two } = fight(['fivetimes', 'ryuko'], 700);
        place(match, 960, 1700);
        for (const [x, y] of [
          [300, 0],
          [600, -200],
          [1300, 0],
          [1600, -250],
        ])
          leave(match, one, x, y);
        match.wind = wind;
        call(match);
        const seen: number[][] = [];
        for (let t = 0; t < 200 && one.action === 'script'; t++) {
          match.step({}, {});
          seen.push(called(match).flatMap((e) => [e.x, e.y]));
        }
        expect(one.action).toBe('idle');
        return { seen, hp: two.hp };
      };
      const still = paths({ dir: 0, gale: false });
      expect(still.seen.some((at) => at.length === 8)).toBe(true);
      expect(paths({ dir, gale: true })).toEqual(still);
    },
  );

  it.each([
    ['facing right', 900, 600, 1],
    ['facing left', 600, 900, -1],
  ] as const)('is ↓←G, %s', (_, x, foe, facing) => {
    const { match, one } = fight();
    place(match, x, foe);
    // He faces the opponent; back is away from him.
    expect(one.facing).toBe(-facing);
    const back: Input = facing === 1 ? { right: true } : { left: true };
    run(match, 3, { crouch: true });
    run(match, 3, { crouch: true, ...back });
    run(match, 3, back);
    run(match, 2, { ...back, punch: true });
    expect(one.branch).toBe(18003);
  });

  it('is a short feint with none out', () => {
    const { match, one, two } = fight();
    call(match);
    expect(one.branch).toBe(18003);
    run(match, 29);
    expect(one.branch).toBe(18003);
    run(match, 2);
    expect(one.action).toBe('idle');
    expect(called(match)).toEqual([]);
    expect(two.hp).toBe(two.maxHp);
  });

  it.each([
    ['punch', { punch: true }],
    ['kick', { kick: true }],
  ] as const)('cancels his %s that reaches into CATCH UP', (_, input) => {
    const { match, one, two } = fight(['fivetimes', 'ryuko'], 90);
    run(match, 1, input);
    for (let t = 0; t < 60 && two.hp === two.maxHp; t++) match.step({}, {});
    expect(two.hp).toBeLessThan(two.maxHp);
    // Still in the move, its hit-stop passing: the key cuts it short.
    expect(one.action).not.toBe('idle');
    for (let t = 0; t < 30 && one.branch !== 18003; t++)
      match.step({ ex: t % 2 === 0 }, {});
    expect(one.branch).toBe(18003);
  });

  it('ends the pose when those it called for fade before they can leave', () => {
    const { match, one, two } = fight();
    leave(match, one, 100);
    run(match, 395);
    call(match);
    expect(one.branch).toBe(18001);
    untilFree(match);
    expect([one.wake.waiting, called(match)]).toEqual([[], []]);
    expect(two.hp).toBe(two.maxHp);
  });

  it('dashes each in a straight line to him, the nearest first, holding the pose until the last arrives', () => {
    const { match, one, two } = fight();
    place(match, 1200, 700);
    two.y = 0;
    const spots = [
      [200, 0],
      [400, -250],
      [500, 0],
      [900, 0],
    ];
    for (const [x, y] of spots) leave(match, one, x, y);
    call(match);
    run(match, 8);
    expect(one.wake.waiting).toEqual([]);
    const dashes = called(match);
    // Nearest first, a spacing apart.
    expect(dashes.map((e) => e.x)).toEqual([900, 500, 400, 200]);
    expect(dashes.map((e) => e.dash!.wait)).toEqual([0, 4, 8, 12]);
    const starts = dashes.map((e) => [e.x, e.y]);
    const paths = dashes.map(() => [] as [number, number][]);
    let ticks = 0;
    for (; called(match).length; ticks++) {
      expect(one.branch).toBe(18001);
      dashes.forEach((e, i) => paths[i].push([e.x, e.y]));
      match.step({}, {});
      expect(ticks).toBeLessThan(100);
    }
    dashes.forEach((e, i) => {
      const [sx, sy] = starts[i];
      for (const [x, y] of paths[i])
        expect((x - sx) * (one.y - sy) - (y - sy) * (one.x - sx)).toBeCloseTo(
          0,
          3,
        );
      expect([e.x, e.y]).toEqual([
        expect.closeTo(one.x, 6),
        expect.closeTo(one.y, 6),
      ]);
    });
    // One from the air comes down at an angle.
    expect(paths[2].some(([, y]) => y < -20 && y > -230)).toBe(true);
    // At 36 canvas px a tick, the far one, 1000 px off, takes 28; it left 12
    // after the first.
    expect(ticks).toBeGreaterThanOrEqual(40);
    // Recovery: 20 ticks once the last has arrived.
    let after = 0;
    for (; one.action === 'script'; after++) match.step({}, {});
    expect(after).toBeGreaterThanOrEqual(19);
    expect(after).toBeLessThanOrEqual(23);
  });

  // Two near-coincident copies meet four ticks apart, before the first
  // copy's third strike. Each counts the full damage of the one before it.
  function overlappingCopies(hp: number) {
    const { match, one, two } = fight();
    place(match, 1000, 700);
    two.hp = hp;
    for (const x of [200, 202]) leave(match, one, x);
    call(match);
    run(match, 24);
    return { match, one, two };
  }

  it.each([58, 59, 60])(
    'knocks out %i HP on the second copy without another reaction',
    (hp) => {
      const { match, one, two } = overlappingCopies(hp);
      expect([two.hp, one.damage]).toEqual([0, 60]);
      run(match, 1);
      expect([two.action, two.hitStop, one.power, two.power]).toEqual([
        'down',
        0,
        11,
        5,
      ]);
    },
  );

  it('applies low-life reduction to the second copy and keeps the five strikes timed', () => {
    // The first 50 takes Ryuko past 153, though she still shows 166 before its last strike.
    const { match, one, two } = overlappingCopies(200);
    expect(one.hits).toBe(3);
    run(match, 3);
    expect([one.hits, one.damage, two.hp]).toEqual([5, 80, 120]);
  });

  it('splits four copies into five strikes for 200, the last of four knocking him down', () => {
    const { match, one, two } = fight();
    place(match, 1000, 700);
    for (const x of [200, 300, 400, 500]) leave(match, one, x);
    call(match);
    const losses: [number, string][] = [];
    for (let t = 0; t < 100 && one.action === 'script'; t++) {
      const hp = two.hp;
      match.step({}, {});
      if (two.hp < hp) losses.push([hp - two.hp, two.action]);
    }
    expect(losses.map(([d]) => d)).toEqual([25, 25, 50, 50, 50]);
    run(match, 1);
    expect(two.action).toBe('launchAway');
    expect(match.fighters[0].damage).toBe(200);
  });

  it('gives the knockdown to the last one that crosses him, of those a full call brings', () => {
    const { match, one, two } = fight();
    place(match, 1000, 700);
    // The nearest never crosses him: it starts on the far side of him.
    for (const x of [200, 300, 400, 900]) leave(match, one, x);
    call(match);
    let hits = 0;
    const seen: string[] = [];
    for (let t = 0; t < 100 && one.action === 'script'; t++) {
      const hp = two.hp;
      match.step({}, {});
      if (two.hp < hp) {
        hits++;
        seen.push(two.action);
      }
    }
    expect(hits).toBe(3);
    run(match, 1);
    expect(two.action).toBe('launchAway');
  });

  it('knocks nobody down with fewer than four out', () => {
    const { match, one, two } = fight();
    place(match, 1000, 700);
    for (const x of [300, 400, 500]) leave(match, one, x);
    call(match);
    for (let t = 0; t < 100 && one.action === 'script'; t++) {
      match.step({}, {});
      expect(two.action).not.toBe('launchAway');
    }
    expect(two.maxHp - two.hp).toBe(150);
  });

  it.each([
    // He is to the opponent's right, the afterimage behind him on the left.
    ['held away from him, it is guarded', { left: true }, 15],
    ['held away from the afterimage, it is not', { right: true }, 50],
  ] as const)(
    'judges guard from his side, from behind the opponent: %s',
    (_, input, loss) => {
      const { match, one, two } = fight();
      place(match, 1000, 700);
      leave(match, one, 250);
      call(match, input);
      untilFree(match, input);
      expect(two.maxHp - two.hp).toBe(loss);
    },
  );

  it('keeps those that wait and finishes those called when he is hit', () => {
    const { match, one, two } = fight();
    place(match, 1000, 1060);
    for (const x of [200, 300]) leave(match, one, x);
    call(match);
    run(match, 14);
    expect(called(match)).toHaveLength(2);
    leave(match, one, 100);
    // The opponent punches him while he holds the pose.
    run(match, 1, {}, { punch: true });
    for (let t = 0; t < 30 && one.action === 'script'; t++) match.step({}, {});
    expect(one.action).toMatch(/hit/);
    expect(one.wake.waiting).toHaveLength(1);
    expect(called(match).length).toBeGreaterThan(0);
    run(match, 100);
    expect(called(match)).toEqual([]);
    expect(two.hp).toBeLessThan(two.maxHp);
    expect(one.action).toBe('idle');
    expect(one.wake.waiting).toHaveLength(1);
  });

  // DELTA's PRY holds him: were DELTA hit out of it, nothing would let him go.
  it.each([1, -1])(
    'passes through a DELTA that is throwing him, who lets him go (facing %i)',
    (dir) => {
      let thrown = 0;
      for (const at of [6, 8, 10, 12, 14]) {
        const { match, one } = fight(['fivetimes', 'delta'], 90);
        place(match, 960 - dir * 45, 960 + dir * 45);
        for (const far of [700, 760, 820, 880])
          leave(match, one, one.x + dir * far);
        call(match);
        let held = false;
        for (let t = 0; t < 600; t++) {
          match.step({}, t === at ? { throw: true } : {});
          held ||= one.action === 'superHeld';
        }
        thrown += Number(held);
        expect(one.action, `${at}`).toBe('idle');
      }
      expect(thrown).toBeGreaterThan(0);
    },
  );

  // An object of the other side's, standing where a called one passes: 3 s of
  // one blank drawing with `body`, running `events`.
  const inTheWay = (events: object[], body: object[] = []) => {
    const KEY = 99200;
    const script = made('ryuko', [300], events);
    Object.assign(script.frames[0], { body });
    scriptsOf('ryuko')[KEY] = script;
    const { match, one, two } = fight();
    place(match, 1000, 700);
    leave(match, one, 250);
    const object = spawn(match, 1, KEY, { x: 450, y: 0 });
    call(match);
    untilFree(match);
    delete scriptsOf('ryuko')[KEY];
    return { object, lost: two.maxHp - two.hp };
  };

  it('clashes with no box, so a shot it passes keeps its own and it its hit', () => {
    const { object, lost } = inTheWay([
      // A shot's: meeting a box, it goes on as its clash handler says.
      { t: 0, op: 'handler', slot: 5, action: 99200, offset: 0 },
      // prettier-ignore
      { t: 0, op: 'box', slot: 0, x: -20, y: -100, w: 40, h: 100, kind: 7, damage: 10 },
    ]);
    expect(object.box).not.toBeNull();
    expect(lost).toBe(50);
  });

  it('is not used up on an object’s body', () => {
    const body = [{ x: -20, y: -100, w: 40, h: 100, kind: 3, taken: 100 }];
    expect(inTheWay([], body).lost).toBe(50);
  });

  // His punch may be cancelled once it has connected, which a called one's
  // blow is not.
  it('opens no cancel for the move he is in as it lands', () => {
    const { match, one, two } = fight();
    place(match, 1200, 700);
    leave(match, one, 100);
    call(match);
    run(match, 13);
    // Punching at nothing, out of his own reach, as it sets off.
    enter(match, one, 208);
    for (let t = 0; t < 30 && two.hp === two.maxHp; t++) match.step({}, {});
    expect([two.maxHp - two.hp, playing(one)]).toEqual([10, 208]);
    // COMET RISE's key, which a connected punch takes.
    for (let t = 0; t < 8; t++) match.step({ drill: t % 2 === 0 }, {});
    run(match, 5);
    expect(two.maxHp - two.hp).toBe(50);
    expect(playing(one)).toBe(208);
  });

  it('crosses an opponent in either corner', () => {
    const { match, one, two } = fight();
    // Him in the middle, the opponent against the left end.
    place(match, 500, 80);
    for (const x of [80, 120]) leave(match, one, x, -250);
    call(match);
    untilFree(match);
    expect(two.maxHp - two.hp).toBe(100);
    // Him against the left end, the opponent before him.
    run(match, 200);
    place(match, 80, 220);
    two.hp = two.maxHp;
    leave(match, one, 700);
    call(match);
    untilFree(match);
    expect(two.maxHp - two.hp).toBe(50);
  });

  it('holds both those that wait and those called through a super’s freeze', () => {
    const { match, one } = fight();
    place(match, 1200, 700);
    leave(match, one, 200);
    call(match);
    run(match, 16);
    leave(match, one, 900);
    const [dash] = called(match);
    const [x, left] = [dash.x, one.wake.waiting[0].left];
    match.freeze = 40;
    run(match, 30);
    expect([dash.x, one.wake.waiting[0].left]).toEqual([x, left]);
    run(match, 40);
    expect(dash.x).toBeGreaterThan(x);
    expect(one.wake.waiting[0].left).toBeLessThan(left);
  });

  it('counts each 5-TIMES’s own apart', () => {
    const { match, one, two } = fight(['fivetimes', 'fivetimes']);
    place(match, 900, 500);
    for (const x of [100, 200, 300, 400]) leave(match, one, x);
    for (const x of [1100, 1200]) leave(match, two, x);
    expect(readout(match, one)?.tag?.lit).toBe(true);
    expect(readout(match, two)?.tag?.lit).toBe(false);
    call(match);
    run(match, 13);
    expect([called(match, 0).length, called(match, 1).length]).toEqual([4, 0]);
    expect(two.wake.waiting).toHaveLength(2);
    untilFree(match);
    expect(two.wake.waiting).toHaveLength(2);
    expect(two.maxHp - two.hp).toBe(200);
    expect(one.hp).toBe(one.maxHp);
  });

  it.each([
    ['one', [100], 50, undefined],
    ['all four', [100, 200, 300, 400], 200, 'launchAway'],
  ] as const)(
    'hits every opponent %s of its dashes cross, a summoned helper too',
    (_, spots, loss, downed) => {
      const { match, one, two } = fight();
      place(match, 1200, 800);
      const helper = match.summon('ryuko', -1)!;
      expect(match.hostile(0, 2)).toBe(true);
      // Stood still, between the afterimages and him.
      match.cpus[2] = null;
      run(match, 20);
      [one.x, two.x, helper.x] = [1200, 850, 700];
      for (const x of spots) leave(match, one, x);
      call(match);
      untilFree(match);
      expect(helper.maxHp - helper.hp).toBe(loss);
      expect(two.maxHp - two.hp).toBe(loss);
      if (downed) expect([two.action, helper.action]).toEqual([downed, downed]);
    },
  );
});

// The match VS single's select hands over for Vs. CPU, 5-TIMES picked by EX
// on 3-TIMES's cell (29) and Ryuko on cell 0.
function picked(sides: Side[]) {
  const select = new CharacterSelect(
    sides.map((who): [number, number] =>
      who === 'fivetimes' ? [5, 3] : [0, 0],
    ),
  );
  const tap = (one: Input) => {
    select.step(one, {});
    select.step();
  };
  select.step();
  for (const who of sides) {
    if (who === 'fivetimes') tap({ ex: true });
    tap({ punch: true });
  }
  while (!select.done) select.step();
  const match = new Match(
    'cpu',
    true,
    0,
    select.done,
    'court',
    true,
    null,
    undefined,
    select.globals,
  );
  while (match.roundTicks <= match.fightTick) match.step();
  match.step();
  return match;
}

describe('5-TIMES: the wake and the round', () => {
  it.each([
    ['first', 10],
    // So low on life his hits are cut down: four take 42, the first three 32.
    ['last', 40],
  ] as const)(
    'ends a round with the %s called afterimage’s KO, which takes them all, and the next round starts clear',
    (_, life) => {
      const match = picked(['fivetimes', 'ryuko']);
      const [one, two] = match.fighters;
      // The CPU presses and guards nothing.
      match.cpus[1]!.input = () => ({});
      match.cpus[1]!.guards = () => false;
      [one.x, two.x] = [1000, 700];
      two.hp = life;
      for (const x of [200, 300, 400, 500]) leave(match, one, x);
      match.step({ ex: true }, {});
      for (let t = 0; t < 100 && !match.winner; t++) match.step({}, {});
      expect(match.winner).toBe('player');
      match.step({}, {});
      expect(called(match)).toEqual([]);
      expect(one.wake.waiting).toEqual([]);
      // The pose ends with the dashes gone, however many there were.
      for (let t = 0; t < 200 && one.branch === 18001; t++) match.step({}, {});
      expect(one.branch).not.toBe(18001);
      for (let t = 0; t < 3000 && match.round === 1; t++) match.step({}, {});
      expect(match.round).toBe(2);
      expect(match.fighters.map((f) => f.wake.waiting)).toEqual([[], []]);
    },
  );

  it('leaves none by a move that runs on once the round is decided', () => {
    const { match, one, two } = fight();
    match.mode = 'cpu';
    // COMET RISE, which leaves one as it casts, on its 8th tick.
    match.step({ drill: true }, {});
    two.hp = 0;
    // The round is decided before he casts: its stops hold him a while first.
    let cast = false;
    for (let t = 0; t < 200; t++) {
      match.step({}, {});
      cast ||= match.effects.some((e) => e.clip === 230);
      expect(one.wake.waiting).toEqual([]);
    }
    expect([match.winner, cast]).toEqual(['player', true]);
  });

  it('takes them all at a time out', () => {
    const match = picked(['fivetimes', 'ryuko']);
    const [one] = match.fighters;
    for (const x of [200, 300]) leave(match, one, x);
    match.ticks = 5990;
    for (let t = 0; t < 100 && !match.winner; t++) match.step({}, {});
    expect(match.winner).toBe('draw');
    match.step({}, {});
    expect(one.wake.waiting).toEqual([]);
  });

  // Vs. CPU on either side, to the end of a match, all its rounds: runs, high jumps, calls
  // and whatever the CPU does, with nothing thrown and no dash left stuck.
  it.each([
    ['as 1P', ['fivetimes', 'ryuko']],
    ['as the CPU', ['ryuko', 'fivetimes']],
    ['in the mirror', ['fivetimes', 'fivetimes']],
  ] as const)('plays a whole Vs. CPU match %s', (_, sides) => {
    const match = picked([...sides]);
    const script: [number, Input][] = [
      [3, { dash: true, right: true }],
      [12, { dash: true, right: true, jump: true }],
      [40, {}],
      [3, { dash: true, left: true }],
      [40, {}],
      [2, { ex: true }],
      [60, {}],
      [2, { punch: true }],
      [30, {}],
      [2, { axe: true }],
      [80, {}],
    ];
    let at = 0;
    let left = 0;
    let calls = 0;
    for (let t = 0; t < 60000 && !match.resultReady; t++) {
      if (!left--) {
        at = (at + 1) % script.length;
        left = script[at][0];
      }
      match.step(script[at][1]);
      for (const e of match.effects)
        if (e.dash) {
          calls++;
          expect(e.age).toBeLessThan(200);
        }
    }
    expect(match.matchWinner).not.toBeNull();
    // The scripted 1P's own calls brought some.
    if (sides[0] === 'fivetimes') expect(calls).toBeGreaterThan(0);
    for (let t = 0; t < 400; t++) match.step();
    expect(match.effects.filter((e) => e.dash)).toEqual([]);
  });
});
