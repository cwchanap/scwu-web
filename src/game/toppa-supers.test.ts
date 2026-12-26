import { describe, expect, it } from 'vitest';
import { animationDuration, animationFrame, script } from './animations';
import {
  ART_SCALE,
  CHARACTERS,
  desperationOf,
  lifeOf,
  swapsOf,
} from './characters';
import type { Who } from './characters';
import { entriesOf, KEYS } from './commands';
import { Match } from './match';
import type { Effect, Input } from './matchTypes';
import { colorSwap } from './rules';
import { FUSE_VARIABLE } from './rules/marks';
import { LOOK_TICKS } from './rules/stun';
import { TIMED_VARIABLE } from './rules/timed';
import { placement } from './standing';
import { playing, pose } from './testing';

// TOPPA's supers (HPA-1267), part 3. GIGA DRILL (↓→↓→G) spends every stock she
// holds and charges behind a drill that grows with them; FIRE IN THE HOLE
// (↓←↓←H, one stock) drops dynamite down her nearest hole and, a fuse later,
// every open hole blasts a column and closes; SPIRAL ON (E, or ↓→↓→H, one
// stock) puts her in a timed state, 8 s of green aura and red lenses, in
// which four of her moves change. The match rules they use are
// rules/marks.ts (the holes, the fuse, closing), rules/stun.ts and
// rules/timed.ts (their own tests are marks.test.ts, stun.test.ts and
// timed.test.ts); this plays the moves.
const GIGA = [16100, 16102, 16103];
const DRILLS = [16106, 16107, 16108];
const RAISED = 16105;
const NO_SUPER = 276;
const FIRE = 16110;
// The ticket's 1 s, lit as the move starts (its first event after the pick).
const FUSE_TICKS = 100;
const LOB = 16120;
const LOB_BOOM = 16122;
const COLUMN = 16114;
const FALLING = 16113;
const DUST = 16015;
const HOLE = 16010;
const SPIRAL = 16150;
const SPIRAL_FREE = 16152;
const AURA = 16160;
const AURA_GONE = 16161;
const AURA_HIDDEN = 16162;
const TOPPA_HIT = 16061;
const TOPPA_LONG = 16131;
const BLAST = 16040;
const BORE = 16001;
const BORE_HALF = 16130;
const MOLE = [16020, 16023, 16025];
const MOLE_SPIRAL = [16020, 16023, 16134, 16136, 16025];
const TOPPA_LIFE = lifeOf('toppa');
// The right-hand wall of the stage, in canvas px: with the camera at its
// furthest, the screen's wall (cameraLeft + 540 + 50) × 1.5.
const RIGHT_WALL = (640 + 540 + 50) * 1.5;
// What the screen shows of the stage: 960 canvas px from the camera's x.
const SCREEN = 960;

// Where an object's drawing lies on the stage, as the screen places it
// (scene.ts: the object's position, the frame's anchor and size): its left and
// right edges in canvas px.
function drawn(e: Effect) {
  const pose = animationFrame(e.clip, e.age, e.who);
  const { left } = placement(
    pose,
    pose.width,
    pose.height,
    e.x / 1.5,
    0,
    e.facing === -1,
  );
  return { left: left * 1.5, right: (left + pose.width) * 1.5 };
}

// A motion typed as the other tests type theirs: each token two ticks, `f`
// toward the opponent, `b` away from it, `d` down.
function motion(text: string, side = 0): Input[] {
  const [forward, back] = side
    ? [{ left: true }, { right: true }]
    : [{ right: true }, { left: true }];
  const keys: Record<string, Input> = {
    d: { crouch: true },
    f: forward,
    b: back,
  };
  return text.split(' ').flatMap((token) => {
    const [dir, button] = token.split('+');
    const input: Input = {
      ...keys[dir],
      ...(button === 'G' && { punch: true }),
      ...(button === 'H' && { kick: true }),
    };
    return [input, input];
  });
}
const GIGA_KEYS = 'd f d f f+G';
const FIRE_KEYS = 'd b d b b+H';
const SPIRAL_KEYS = 'd f d f f+H';
const DRILL_KEYS = 'd f f+G';
const DIG_KEYS = 'd b b+H';

// TOPPA on side `side` of `who`, `gap` apart, three stocks, and the fight
// begun. `at` is where she stands, mid-stage by default.
function rig(side = 0, gap = 150, at = 900, who: Who = 'ryuko') {
  const match = new Match(
    'practice',
    false,
    3,
    side ? [who, 'toppa'] : ['toppa', who],
  );
  while (match.roundTicks <= match.fightTick) match.step({}, {});
  const f = match.fighters[side];
  const other = match.fighters[1 - side];
  const dir = side ? -1 : 1;
  f.stock = 3;
  f.x = side ? match.stageWidth * ART_SCALE - at : at;
  other.x = f.x + dir * gap;
  const step = (mine: Input = {}, theirs: Input = {}) =>
    side ? match.step(theirs, mine) : match.step(mine, theirs);
  const idle = (n: number) => {
    for (let t = 0; t < n; t++) step();
  };
  const press = (inputs: Input[], theirs: Input = {}) => {
    for (const input of inputs) step(input, theirs);
  };
  const until = (
    done: () => boolean,
    max = 300,
    mine: Input = {},
    theirs: Input = {},
  ) => {
    for (let t = 0; t < max && !done(); t++) step(mine, theirs);
    expect(done()).toBe(true);
  };
  // What she presses once, a tick of nothing before it.
  const tap = (button: 'punch' | 'kick' | 'ex', theirs: Input = {}) => {
    step({}, theirs);
    step({ [button]: true }, theirs);
    step({}, theirs);
  };
  const now = () => playing(f);
  const clips = (clip: number) => match.effects.filter((e) => e.clip === clip);
  // She bores where she stands (at `x`), the opponent out of the way, and
  // stands again.
  const bore = (x: number) => {
    f.x = side ? match.stageWidth * ART_SCALE - x : x;
    other.x = f.x + dir * 700;
    step();
    press(
      [{ crouch: true }, {}, { crouch: true }, { crouch: true, punch: true }],
      {},
    );
    until(() => now() === 'idle', 120);
  };
  // Waits until both stand, nothing playing but idle.
  const calm = () => {
    until(() => now() === 'idle', 200);
    until(() => ['idle', 'stand'].includes(String(other.action)), 300);
  };
  return {
    match,
    f,
    other,
    side,
    dir,
    step,
    idle,
    press,
    until,
    tap,
    now,
    clips,
    bore,
    calm,
  };
}
type Rig = ReturnType<typeof rig>;

describe('her command entries (HPA-1267)', () => {
  it('are GIGA DRILL, FIRE IN THE HOLE and SPIRAL ON, entries 1 to 3, over the supers 40 and above', () => {
    const entries = entriesOf('toppa');
    expect(entries.slice(0, 3).map(({ name }) => name)).toEqual([
      'GIGA DRILL',
      'FIRE IN THE HOLE',
      'SPIRAL ON',
    ]);
    expect(entries[0]).toMatchObject({
      window: 50,
      near: GIGA[0],
      far: GIGA[0],
      crouch: GIGA[0],
      air: 0,
    });
    expect(entries[1]).toMatchObject({ near: FIRE, far: FIRE, air: 0 });
    expect(entries[2]).toMatchObject({ near: SPIRAL, far: SPIRAL, air: 0 });
    // ↓→↓→G, ↓←↓←H and ↓→↓→H: the five steps (a gap, a direction) twice over.
    expect(entries[0].steps).toEqual([
      12288, 12292, 12288, 12290, 12288, 12292, 12288, 12290, 8320,
    ]);
    expect(entries[1].steps).toEqual([
      12288, 12292, 12288, 12294, 12288, 12292, 12288, 12294, 8208,
    ]);
    expect(entries[2].steps).toEqual([
      12288, 12292, 12288, 12290, 12288, 12292, 12288, 12290, 8208,
    ]);
    for (const key of [...GIGA, FIRE, LOB, SPIRAL, SPIRAL_FREE])
      expect((CHARACTERS.toppa.levels as Record<string, number>)[key]).toBe(41);
  });

  it('puts SPIRAL ON on the E key, as SHUWA puts RECHARGE there', () => {
    expect(KEYS.toppa).toContainEqual(['ex', 3]);
    const r = rig();
    r.step({ ex: true });
    expect(r.now()).toBe(SPIRAL);
  });

  it('is the same on the right side: the motions mirror', () => {
    const r = rig(1);
    r.press(motion(GIGA_KEYS, 1));
    expect(GIGA).toContain(r.now());
    expect(r.f.facing).toBe(-1);
  });
});

describe('GIGA DRILL (HPA-1267)', () => {
  // Types it and plays it through; what RYUKO lost and where each ended.
  function giga(stocks: number, gap = 150, at = 900) {
    const r = rig(0, gap, at);
    r.f.stock = stocks;
    const hp = r.other.hp;
    const x = r.other.x;
    r.press(motion(GIGA_KEYS));
    const played = new Set<unknown>([r.now()]);
    // The drill objects of hers that were out, and whose they were.
    const drills = new Set<unknown>();
    const hits: number[] = [];
    let last = hp;
    // Where he is, and she, as the last blow (the launch) lands.
    let held = { him: r.other.x, her: r.f.x };
    for (let t = 0; t < 260; t++) {
      r.idle(1);
      played.add(r.now());
      for (const e of r.match.effects)
        if (DRILLS.includes(e.clip as number) && e.owner === 0)
          drills.add(e.clip);
      if (r.other.hp < last) {
        hits.push(last - r.other.hp);
        held = { him: r.other.x, her: r.f.x };
      }
      last = r.other.hp;
    }
    return { r, hp, x, played, drills, hits, held, lost: hp - r.other.hp };
  }

  it.each([
    [1, 100, 0],
    [2, 170, 1],
    [3, 250, 2],
  ])(
    'with %i stock(s) it plays the size for that number: %i damage',
    (stocks, damage, size) => {
      const g = giga(stocks);
      expect(g.lost).toBe(damage);
      expect(g.played.has(GIGA[size])).toBe(true);
      for (const other of GIGA.filter((_, i) => i !== size))
        expect(g.played.has(other)).toBe(false);
      // Every stock she held was spent, and the power bar is not full.
      expect(g.r.f.stock).toBe(0);
      // The drill is an object of hers, of its size and no other.
      expect([...g.drills]).toEqual([DRILLS[size]]);
    },
  );

  it('hits every 3 ticks while it charges, then once more to launch: 8 and 1, 20 and 1, 26 and 1 blows', () => {
    // The multi-hit box re-arms as each 3-tick frame of the drill begins.
    for (const [stocks, count, blow, last] of [
      [1, 8, 10, 20],
      [2, 20, 7, 30],
      [3, 26, 8, 42],
    ]) {
      const g = giga(stocks);
      expect(g.hits).toEqual([...Array(count).fill(blow), last]);
    }
  });

  it('empties her stocks: 1, 2 and 3 are all spent, whatever the size', () => {
    for (const stocks of [1, 2, 3]) {
      const r = rig();
      r.f.stock = stocks;
      r.press(motion(GIGA_KEYS));
      r.idle(1);
      expect(r.f.stock).toBe(0);
    }
  });

  it('empties a raised stock cap too: five stocks (Max EN 500) play the biggest drill and all five are spent', () => {
    const r = rig();
    r.f.maxStock = 5;
    r.f.stock = 5;
    r.press(motion(GIGA_KEYS));
    expect(r.now()).toBe(GIGA[2]);
    r.idle(1);
    expect(r.f.stock).toBe(0);
  });

  it('with no stock it is refused as the cast refuses its supers: NO SUPER, nothing spent or struck', () => {
    const r = rig();
    r.f.stock = 0;
    const hp = r.other.hp;
    r.press(motion(GIGA_KEYS));
    expect(r.now()).toBe(NO_SUPER);
    expect(GIGA).not.toContain(r.now());
    r.idle(200);
    expect(r.f.stock).toBe(0);
    expect(r.other.hp).toBe(hp);
    expect(r.clips(DRILLS[0])).toEqual([]);
  });

  it('freezes the screen for the flash, 50 ticks, darkens it as the supers do and holds him still', () => {
    const r = rig();
    r.press(motion(GIGA_KEYS));
    const start = r.match.ticks;
    expect(r.f.super).toBe(true);
    expect(r.f.variables[14]).toBe(100);
    // Frozen at once: global 6 is 10, then 40 more from tick 5.
    expect(r.match.freeze).toBeGreaterThan(0);
    const him = { x: r.other.x, hp: r.other.hp, age: r.other.age };
    r.idle(40);
    expect(r.match.freeze).toBeGreaterThan(0);
    expect(r.other.age).toBe(him.age);
    expect(r.f.variables[14]).toBe(100);
    r.until(() => r.f.variables[14] === 0, 100);
    // 55 ticks into the move, as CHUNG's 305 holds its darkening to t55.
    expect(r.match.ticks - start).toBeGreaterThanOrEqual(53);
    expect(r.match.freeze).toBe(0);
    // Nothing struck him until the drill was out.
    expect(r.other).toMatchObject({ x: him.x, hp: him.hp });
    r.idle(2);
    expect(r.clips(DRILLS[2]).length).toBe(1);
  });

  it('shows the raised drill while the screen is frozen, then the drill of its size', () => {
    const r = rig();
    r.press(motion(GIGA_KEYS));
    r.idle(10);
    expect(r.clips(RAISED)).toHaveLength(1);
    expect(r.clips(RAISED)[0].follow?.parent).toBe(r.f);
    r.until(() => r.clips(DRILLS[2]).length === 1, 100);
    // In its own slot of hers: the raised one is gone, not behind the new.
    expect(r.clips(RAISED)).toEqual([]);
    const drill = r.clips(DRILLS[2])[0];
    expect(drill).toMatchObject({ owner: 0, z: 83 });
    expect(drill.follow?.parent).toBe(r.f);
    // At her fists (117 px ahead, 184 up) and turned as she is.
    expect(drill.x - r.f.x).toBeCloseTo(117 * 1.5, 5);
    expect(drill.y).toBeCloseTo(-184 * 1.5, 5);
    expect(drill.facing).toBe(r.f.facing);
  });

  it('carries the opponent to the wall with two stocks: pinned against it, and launched there', () => {
    const g = giga(2);
    // From mid-stage the stage's far wall is where he is held for the last
    // blows.
    expect(g.held.him).toBeGreaterThan(RIGHT_WALL - 1);
    expect(g.held.him).toBeLessThanOrEqual(RIGHT_WALL);
    // She stops short of him, behind.
    expect(g.held.her).toBeLessThan(g.held.him - 40);
  });

  it('carries him to the wall with three too, the drill of the screen reaching him from the start', () => {
    const g = giga(3, 400);
    expect(g.lost).toBe(250);
    expect(g.held.him).toBeGreaterThan(RIGHT_WALL - 1);
  });

  // The charge on screen, a row for each tick the drill is out: when it is, where
  // the two stand and the camera is, and where the drill is drawn.
  function driven(stocks: number, side = 0, at = 900, who: Who = 'ryuko') {
    const r = rig(side, 150, at, who);
    r.f.stock = stocks;
    // The camera comes to them, as far as the stage lets it.
    r.idle(100);
    r.press(motion(GIGA_KEYS, side));
    const rows: {
      age: number;
      him: number;
      camera: number;
      left: number;
      right: number;
    }[] = [];
    for (let t = 0; t < 200; t++) {
      r.idle(1);
      const drill = r.match.effects.find(
        (e) => DRILLS.includes(e.clip as number) && e.owner === side,
      );
      if (drill)
        rows.push({
          age: drill.age,
          him: r.other.x,
          camera: r.match.cameraX,
          ...drawn(drill),
        });
    }
    return { r, rows };
  }
  type Row = ReturnType<typeof driven>['rows'][number];
  // How much of the drill the screen shows, in canvas px, and whether he is
  // in the span it is drawn over.
  const shown = (row: Row) =>
    Math.max(
      0,
      Math.min(row.right, row.camera + SCREEN) - Math.max(row.left, row.camera),
    );
  const through = (row: Row) => row.left <= row.him && row.him <= row.right;
  // The ticks of the charge from its push body in full (a drill's age of 12:
  // the three frames that grow it) to its last blow, and the blow's tick.
  const LAST_BLOW = [24, 60, 78];
  const charging = (rows: Row[], size: number) =>
    rows.filter((row) => row.age >= 12 && row.age <= LAST_BLOW[size]);

  it('pushes him ahead of the drill’s base, so the drill drives through him: his body is in its span, 40 px or more past its back', () => {
    // The push body of her charge (a kind 1 box, which pushes and cannot be
    // hit) reaches past the base: he is not left standing behind her or
    // behind the drill, hidden by her, with the drill pointing at empty air.
    for (const size of [0, 1, 2]) {
      const { rows } = driven(size + 1);
      const mid = charging(rows, size);
      expect(mid.length, `${size + 1} stocks`).toBeGreaterThan(10);
      for (const row of mid) {
        expect(through(row), `${size + 1} stocks, age ${row.age}`).toBe(true);
        expect(row.him - row.left).toBeGreaterThanOrEqual(40);
      }
    }
  });

  it('gives the charge that body: a push-only box in front of her, reaching 110 px (one stock) or 230 px (two and three, through 170 on the way), and none before the first blow', () => {
    for (const [size, reach] of [
      [0, 110],
      [1, 230],
      [2, 230],
    ] as const) {
      const pushing = (age: number) =>
        animationFrame(GIGA[size], age, 'toppa').body!.filter(
          (box) => box.kind === 1,
        );
      // Her own body stays, so she is hit as before.
      const kinds = animationFrame(GIGA[size], 80, 'toppa').body!.map(
        (box) => box.kind,
      );
      expect(kinds).toEqual([3, 1]);
      const [box] = pushing(80);
      expect(box.x + box.w).toBe(reach);
      // Past the base of the drill (its left edge, 117 px from her).
      const base = animationFrame(DRILLS[size], 0, 'toppa');
      const { left } = placement(base, base.width, base.height, 117, 0, false);
      expect(box.x + box.w).toBeGreaterThan(left);
      // The 3 ticks of the charge that run before the first blow stand.
      expect(pushing(56)).toEqual([]);
      expect(pushing(58)).toHaveLength(1);
    }
  });

  it.each([
    ['right', 0, 960, 900],
    ['right, already by the wall', 0, 960, 1700],
    ['left', 1, 0, 900],
    ['left, already by the wall', 1, 0, 1700],
  ])(
    'keeps the drill on screen at the %s end of the stage, 2 and 3 stocks: a fifth of the screen of it, with him in it',
    (_name, side, stop, at) => {
      for (const size of [1, 2]) {
        const { r, rows } = driven(size + 1, side, at);
        // He is carried to the wall of that end and held there while the
        // camera stands at its furthest.
        // Against the wall, give or take the push order of the two fighters
        // (as 2P at the left end he sits up to about 15 px past it).
        const wall = side ? 75 : RIGHT_WALL;
        const pinned = charging(rows, size).filter(
          (row) => Math.abs(row.him - wall) < 50,
        );
        expect(pinned.length, `${size + 1} stocks`).toBeGreaterThan(10);
        expect(r.other.hp).toBeLessThan(r.other.maxHp ?? Infinity);
        for (const row of pinned) {
          const where = `${size + 1} stocks, age ${row.age}`;
          expect(row.camera, where).toBe(stop);
          expect(shown(row), where).toBeGreaterThanOrEqual(SCREEN / 5);
          expect(through(row), where).toBe(true);
        }
      }
    },
  );

  it('keeps it there for the widest of the cast too: TTRO and ASTROMAN carried to either wall by 3 stocks', () => {
    for (const who of ['ttro', 'astroman'] as const)
      for (const side of [0, 1]) {
        const wall = side ? 75 : RIGHT_WALL;
        const { rows } = driven(3, side, 900, who);
        const pinned = charging(rows, 2).filter(
          (row) => Math.abs(row.him - wall) < 50,
        );
        expect(pinned.length, who).toBeGreaterThan(10);
        for (const row of pinned) {
          expect(shown(row), `${who} age ${row.age}`).toBeGreaterThanOrEqual(
            SCREEN / 5,
          );
          expect(through(row), `${who} age ${row.age}`).toBe(true);
        }
      }
  });

  it.each([
    [1, 0],
    [2, 1],
    [3, 2],
  ])(
    'ends with her charge: struck mid-charge with %i stock(s), the drill is gone and strikes no more',
    (stocks, size) => {
      const r = rig(0, 150, 900);
      r.f.stock = stocks;
      r.press(motion(GIGA_KEYS));
      expect(r.now()).toBe(GIGA[size]);
      // In the charge, the drill out and biting.
      r.until(() => r.f.age >= 62, 100);
      expect(r.clips(DRILLS[size])).toHaveLength(1);
      // A blow lands on her, which puts her in her reaction.
      pose(r.match, r.f, 'hit', 0);
      r.idle(1);
      expect(r.clips(DRILLS[size])).toEqual([]);
      const hp = r.other.hp;
      r.idle(150);
      expect(r.other.hp).toBe(hp);
    },
  );

  it.each([
    [1, 0],
    [2, 1],
    [3, 2],
  ])(
    'is bound by the cast that spawns it: struck on the tick the drill spawns, with %i stock(s), it never arms',
    (stocks, size) => {
      const r = rig(0, 150, 900);
      r.f.stock = stocks;
      r.press(motion(GIGA_KEYS));
      expect(r.now()).toBe(GIGA[size]);
      // The tick the cast spawns it: it has not stepped (age -1), so it has
      // run no event and holds no box yet.
      r.until(() => r.clips(DRILLS[size]).length === 1, 100);
      expect(r.clips(DRILLS[size])[0].age).toBe(-1);
      // The blow lands that tick: her reaction is in before the drill steps.
      pose(r.match, r.f, 'hit', 0);
      const hp = r.other.hp;
      r.idle(1);
      expect(r.clips(DRILLS[size])).toEqual([]);
      r.idle(150);
      expect(r.other.hp).toBe(hp);
    },
  );

  it('with one stock the charge is short: he is carried a little way, not to the wall', () => {
    const g = giga(1);
    const carried = g.held.him - g.x;
    expect(carried).toBeGreaterThan(40);
    expect(carried).toBeLessThan(250);
    expect(g.held.him).toBeLessThan(RIGHT_WALL - 300);
  });

  it('grows with the stocks: the drill is her own size, twice her height and the height of the screen', () => {
    const sizes = DRILLS.map((key) => {
      const box = script(key, 'toppa').events.find(
        (e) => e.op === 'box' && e.w,
      );
      return box && 'w' in box ? [box.w, box.h] : [];
    });
    // In game px: 480 is the screen's height.
    expect(sizes).toEqual([
      [225, 180],
      [460, 380],
      [640, 510],
    ]);
    // Each hit of the charge is a 6-kind (rapid) box, the last a launch.
    for (const key of DRILLS) {
      const boxes = script(key, 'toppa').events.filter(
        (e) => e.op === 'box' && e.w,
      );
      expect(boxes.map((e) => ('kind' in e ? e.kind : 0))).toEqual([6, 4]);
    }
  });

  it.each([
    [2, 170],
    [3, 250],
  ])(
    'works to the left wall as well with %i stocks: she faces left on the right of the stage',
    (stock, damage) => {
      const r = rig(1, 150, 900);
      r.f.stock = stock;
      const hp = r.other.hp;
      r.press(motion(GIGA_KEYS, 1));
      r.idle(200);
      expect(hp - r.other.hp).toBe(damage);
      // The left wall: cameraLeft 0 + 50, × 1.5.
      expect(r.other.x).toBeLessThan(75 + 1);
    },
  );

  it('is guarded like any hit: each blow a time-stop guard with chip damage only', () => {
    const r = rig();
    r.f.stock = 1;
    const hp = r.other.hp;
    r.press(motion(GIGA_KEYS), { left: false, right: false, guard: true });
    const actions = new Set<unknown>();
    for (let t = 0; t < 200; t++) {
      r.step({}, { guard: true });
      actions.add(r.other.action);
    }
    // 8 blows of 10 and the last of 20, at the 20% chip.
    expect(hp - r.other.hp).toBe(8 * 2 + 4);
    expect(actions.has('hitRapid')).toBe(false);
    expect(r.f.stock).toBe(0);
  });

  it('a knocked-out opponent ends it: no more damage and no more drill', () => {
    const r = rig();
    r.f.stock = 3;
    r.other.hp = 30;
    r.press(motion(GIGA_KEYS));
    r.idle(160);
    expect(r.other.hp).toBe(0);
    r.idle(120);
    expect(r.other.hp).toBe(0);
    expect(r.clips(DRILLS[2])).toEqual([]);
  });

  it('has the length of its parts: 55 ticks of flash, the drill, 25 of recovery', () => {
    for (const [key, drill, hits] of [
      [GIGA[0], DRILLS[0], 8],
      [GIGA[1], DRILLS[1], 20],
      [GIGA[2], DRILLS[2], 26],
    ]) {
      const total = animationDuration(key, 'toppa');
      const object = animationDuration(drill, 'toppa');
      expect(object).toBe(hits * 3 + 8);
      expect(total).toBe(55 + object + 25);
    }
  });
});

describe('FIRE IN THE HOLE (HPA-1267)', () => {
  // Two holes, at 500 and 1000, she between them (at 750 unless said) and the
  // opponent standing at `him`, all set before the cast.
  function holes(r: Rig, him = 1400, her = 750, xs = [500, 1000]) {
    for (const x of xs) r.bore(x);
    r.f.x = her;
    r.other.x = him;
    r.calm();
    // The camera follows the two of them to where they stand.
    r.idle(80);
  }
  const column = (r: Rig) => r.clips(COLUMN);
  // The tick the fuse is lit (the script's event has run).
  const lit = (r: Rig) => r.until(() => r.f.fuse !== null, 100);
  const hurt = (r: Rig, from: number) => from - r.other.hp;

  it('costs one stock, drops the stick down her nearest hole and lights a 1 s fuse as she starts', () => {
    const r = rig();
    holes(r, 1400, 600);
    r.press(motion(FIRE_KEYS));
    expect(r.now()).toBe(FIRE);
    expect(r.f.stock).toBe(2);
    expect(r.f.super).toBe(true);
    lit(r);
    // The tick the event ran on counts.
    expect(r.f.fuse).toMatchObject({
      ticks: FUSE_TICKS - 1,
      action: COLUMN,
      z: 83,
      super: true,
    });
    // The stick falls down the hole nearest her (500, not 1000 and not the
    // opponent's side), and is seen to drop.
    const at = r.match.ticks;
    r.until(() => r.clips(FALLING).length === 1, 40);
    r.idle(2);
    expect(r.clips(FALLING)[0].x).toBe(500);
    expect(r.clips(FALLING)[0].owner).toBe(0);
    // It only drops there: where she would come out is not set by it.
    expect(r.f.markExit).toBeNull();
    expect(r.f.fuse!.ticks).toBe(FUSE_TICKS - 1 - (r.match.ticks - at));
  });

  it('the nearest hole is hers, not the opponent’s: the other hole when she stands nearer it', () => {
    const r = rig();
    holes(r, 500, 950);
    // He stands to her left: she faces him, and back is the right.
    r.press(motion(FIRE_KEYS, 1));
    r.until(() => r.clips(FALLING).length === 1, 100);
    r.idle(2);
    // Nearer 1000 than 500, though the opponent stands in the other.
    expect(r.clips(FALLING)[0].x).toBe(1000);
  });

  it('after the fuse every open hole blasts a column, owned by her, one per hole, 100 ticks on', () => {
    const r = rig();
    holes(r);
    r.press(motion(FIRE_KEYS));
    lit(r);
    expect(r.f.fuse!.ticks).toBe(FUSE_TICKS - 1);
    const marks = [...r.f.marks];
    r.idle(FUSE_TICKS - 3);
    expect(column(r)).toEqual([]);
    r.idle(2);
    const blast = column(r);
    expect(blast.map((e) => e.x).sort((a, b) => a - b)).toEqual([500, 1000]);
    expect(blast.every((e) => e.owner === 0 && e.z === 83)).toBe(true);
    expect(blast.every((e) => e.super)).toBe(true);
    expect(blast.map((e) => e.mark)).toEqual(marks);
    expect(r.f.fuse).toBeNull();
  });

  it.each([500, 1000])(
    'a column out of the hole at %i hits what stands in it for 90 and launches',
    (x) => {
      const r = rig();
      holes(r, x);
      const hp = r.other.hp;
      // He stands in the hole: left of her at 500, right of her at 1000.
      r.press(motion(FIRE_KEYS, x < r.f.x ? 1 : 0));
      r.until(() => column(r).length > 0, 200);
      r.until(() => r.other.hp < hp, 40);
      expect(hurt(r, hp)).toBe(90);
      r.until(() => r.other.y < 0, 40);
      // One hole's column, once: the other hole's is 500 px away.
      r.idle(80);
      expect(hurt(r, hp)).toBe(90);
    },
  );

  it('then the holes close: her marks are gone and the hole objects play their closing', () => {
    const r = rig();
    holes(r);
    r.press(motion(FIRE_KEYS));
    r.until(() => column(r).length === 2, 200);
    expect(r.f.marks).toHaveLength(2);
    r.until(() => r.f.marks.length === 0, 120);
    r.idle(60);
    expect(r.match.effects.filter((e) => e.mark)).toEqual([]);
    expect(r.clips(HOLE)).toEqual([]);
    // The holes are closed: BORE opens a first one again.
    r.bore(700);
    expect(r.f.marks).toHaveLength(1);
  });

  it('with no hole she lobs the stick a short way instead, for 60, and it costs a stock too', () => {
    const r = rig(0, 150, 400);
    const hp = r.other.hp;
    r.press(motion(FIRE_KEYS));
    expect(r.now()).toBe(LOB);
    expect(r.f.stock).toBe(2);
    r.idle(1);
    // No fuse: the stick is its own explosion.
    expect(r.f.fuse).toBeNull();
    r.until(() => r.clips(LOB_BOOM).length === 1, 100);
    expect(r.clips(LOB_BOOM)[0].x - r.f.x).toBe(225);
    r.idle(150);
    expect(hurt(r, hp)).toBe(60);
    expect(r.f.fuse).toBeNull();
    expect(r.clips(COLUMN)).toEqual([]);
    expect(r.clips(LOB_BOOM)).toEqual([]);
  });

  it('the released stick still goes off, for 60, when she is hit before it lands', () => {
    // Hers is the stick's own script that sets it off, not her cast, which a
    // hit replaces: the stock is spent either way.
    const r = rig(0, 150, 400);
    const hp = r.other.hp;
    const from = r.f.x;
    r.press(motion(FIRE_KEYS));
    expect(r.now()).toBe(LOB);
    r.until(() => r.f.age >= 30, 60);
    expect(r.clips(16121)).toHaveLength(1);
    expect(r.clips(LOB_BOOM)).toEqual([]);
    // A blow lands on her before the stick does: her reaction takes the
    // place of the cast (age 56 otherwise).
    pose(r.match, r.f, 'hit', 0);
    r.idle(1);
    expect(r.now()).toBe('hit');
    expect(r.clips(LOB_BOOM)).toEqual([]);
    expect(r.clips(16121)).toHaveLength(1);
    r.until(() => r.clips(LOB_BOOM).length === 1, 60);
    expect(r.clips(LOB_BOOM)[0].x - from).toBe(225);
    r.idle(150);
    expect(hurt(r, hp)).toBe(60);
    expect(r.clips(LOB_BOOM)).toEqual([]);
  });

  it('the lob is short: a gap of 600 is out of its reach', () => {
    const r = rig(0, 600, 400);
    const hp = r.other.hp;
    r.press(motion(FIRE_KEYS));
    r.until(() => r.clips(LOB_BOOM).length === 1, 100);
    expect(r.other.x - r.clips(LOB_BOOM)[0].x).toBeGreaterThan(300);
    r.idle(150);
    expect(r.other.hp).toBe(hp);
  });

  it('a third hole opened while the columns are out closes the oldest hole, not its column', () => {
    const r = rig();
    holes(r);
    r.press(motion(FIRE_KEYS));
    lit(r);
    r.until(() => column(r).length === 2, 200);
    r.until(() => r.now() === 'idle', 100);
    expect(column(r).every((e) => e.burst)).toBe(true);
    // She bores a third hole between them, 750, as they burn: the oldest,
    // 500, closes.
    r.f.x = 750;
    r.other.x = 1400;
    r.step();
    r.press(
      [{ crouch: true }, {}, { crouch: true }, { crouch: true, punch: true }],
      {},
    );
    r.until(() => r.f.marks.some((mark) => mark.x === 750), 60);
    expect(r.f.marks.map((mark) => mark.x)).toEqual([1000, 750]);
    r.idle(2);
    // Its column goes on, to the end of its drawings, and so does the other.
    const ages = new Map<number, number>();
    for (let t = 0; t < 80; t++) {
      for (const e of column(r))
        ages.set(e.x, Math.max(e.age, ages.get(e.x) ?? 0));
      r.idle(1);
    }
    const end = animationDuration(COLUMN, 'toppa');
    expect([...ages.keys()].sort((a, b) => a - b)).toEqual([500, 1000]);
    expect(ages.get(500)).toBeGreaterThanOrEqual(end - 2);
    expect(ages.get(1000)).toBeGreaterThanOrEqual(end - 2);
  });

  it('with one hole there is one column', () => {
    const r = rig();
    holes(r, 1400, 800, [600]);
    r.press(motion(FIRE_KEYS));
    r.until(() => column(r).length > 0, 200);
    expect(column(r).map((e) => e.x)).toEqual([600]);
  });

  it('a hole its column is out of is closing: a second cast finds none and lobs the stick, not a fuse that finds no hole', () => {
    const r = rig();
    holes(r, 1400, 800, [600]);
    r.press(motion(FIRE_KEYS));
    r.until(() => column(r).length === 1, 200);
    r.until(() => r.now() === 'idle', 100);
    r.idle(8);
    // The column is out and the hole is still open, for the 35 ticks to its
    // own close.
    expect(column(r)[0].age).toBeLessThan(20);
    expect(r.f.marks).toHaveLength(1);
    expect(r.f.stock).toBe(2);
    r.press(motion(FIRE_KEYS));
    // The cast is paid, and goes to the lob as it does with no hole: no fuse
    // is lit for a hole that is about to close under it.
    expect(r.now()).toBe(LOB);
    expect(r.f.stock).toBe(1);
    r.idle(1);
    expect(r.f.fuse).toBeNull();
    r.until(() => r.clips(LOB_BOOM).length === 1, 100);
    r.idle(150);
    expect(r.f.marks).toEqual([]);
    expect(r.f.fuse).toBeNull();
  });

  it('with a column out of every hole a second cast has none to take, however many holes there are', () => {
    const r = rig();
    holes(r, 1400, 800, [600, 1000]);
    // Her first cast, from beside 1000, drops down 1000 (the nearest), and
    // the fuse blasts a column out of each.
    r.f.x = 900;
    r.press(motion(FIRE_KEYS));
    r.until(() => column(r).length === 2, 200);
    r.until(() => r.now() === 'idle', 100);
    r.idle(8);
    // Both are closing: a second cast has none to take.
    r.press(motion(FIRE_KEYS));
    expect(r.now()).toBe(LOB);
    expect(r.f.fuse).toBeNull();
  });

  it('MOLE RUN started before the fuse burns down still comes up where it announced, though its column closes the hole first (HPA-1269)', () => {
    // RYUKO stands in the hole 1000, the one nearest him, as her fuse burns
    // down. MOLE RUN picked that hole as it started; the column that hits
    // him stops her for 32 ticks and closes the hole before she comes up. She
    // comes up there all the same, with her dust and her blow, and turns to
    // him where he comes down: the other side of the hole.
    const r = rig();
    holes(r, 1040, 750);
    r.press(motion(FIRE_KEYS));
    lit(r);
    r.until(() => r.now() === 'idle', 100);
    r.until(() => r.f.fuse!.ticks === 20);
    const hp = r.other.hp;
    r.step({ iori: true });
    expect(r.now()).toBe(MOLE[0]);
    const dust: number[] = [];
    let closed = -1;
    let popped = -1;
    for (let t = 0; t < 140 && popped < 0; t++) {
      r.step();
      if (closed < 0 && r.f.marks.length === 0) {
        closed = t;
        r.other.x = 900;
      }
      for (const puff of r.clips(DUST)) if (puff.age === 0) dust.push(puff.x);
      if (r.f.box && r.now() === MOLE[0]) popped = t;
    }
    // The hole closed under her, before she came up and after she went in.
    expect(closed).toBeGreaterThan(0);
    expect(popped).toBeGreaterThan(closed);
    expect(r.f.marks).toEqual([]);
    expect(dust).toEqual([1000]);
    expect([r.f.x, r.f.facing]).toEqual([1000, -1]);
    // The column's 90 and her pop's 18.
    expect(hp - r.other.hp).toBe(90 + 18);
  });

  it('with no stock it is refused: no stick, no fuse', () => {
    const r = rig();
    holes(r);
    r.f.stock = 0;
    r.press(motion(FIRE_KEYS));
    expect(r.now()).toBe(NO_SUPER);
    r.idle(200);
    expect(r.f.fuse).toBeNull();
    expect(column(r)).toEqual([]);
    expect(r.f.marks).toHaveLength(2);
  });

  it('burns while she fights on: she is free once the dynamite is down, with the fuse still lit', () => {
    const r = rig();
    holes(r);
    r.press(motion(FIRE_KEYS));
    lit(r);
    r.until(() => r.now() === 'idle', 100);
    const left = r.f.fuse!.ticks;
    expect(left).toBeGreaterThan(0);
    const x = r.f.x;
    r.press([{ right: true }, { right: true }, { right: true }]);
    expect(r.f.x).toBeGreaterThan(x);
    expect(r.f.fuse!.ticks).toBe(left - 3);
    r.until(() => column(r).length === 2, 100);
  });

  it('a second FIRE IN THE HOLE while one fuse burns is refused, costing no stock', () => {
    const r = rig();
    holes(r);
    r.press(motion(FIRE_KEYS));
    lit(r);
    r.until(() => r.now() === 'idle', 100);
    expect(r.f.stock).toBe(2);
    const ticks = r.f.fuse!.ticks;
    r.press(motion(FIRE_KEYS));
    expect(r.now()).toBe(NO_SUPER);
    expect(r.f.stock).toBe(2);
    expect(r.f.fuse!.ticks).toBeLessThan(ticks);
    expect(FUSE_VARIABLE).toBe(34);
  });

  it('a column can be guarded: the time-stop guard, with chip damage only', () => {
    const r = rig();
    holes(r, 500);
    const hp = r.other.hp;
    r.press(motion(FIRE_KEYS, 1), { guard: true });
    const seen = new Set<unknown>();
    for (let t = 0; t < 200; t++) {
      r.step({}, { guard: true });
      seen.add(r.other.action);
    }
    // 90 at the 20% chip, once; the guard is the time-stop guard (78 to 80),
    // so nobody is stopped or pushed by it.
    expect(hurt(r, hp)).toBe(18);
    expect(r.other.y).toBe(0);
    expect(Math.abs(r.other.x - 500)).toBeLessThan(5);
    expect(seen.has('launchUp')).toBe(false);
    expect(seen.has('hit')).toBe(false);
  });

  it('is not put out by a hit on her: the dynamite is down, and the columns still come', () => {
    const r = rig();
    // He stands 150 from her, between her and the hole at 1000.
    holes(r, 900);
    r.press(motion(FIRE_KEYS));
    lit(r);
    const hp = r.f.hp;
    // Free of the flash, he punches her while the fuse burns.
    for (let t = 0; t < 100 && r.f.hp === hp; t++)
      r.step({}, { punch: t % 6 === 0 });
    expect(r.f.hp).toBeLessThan(hp);
    expect(r.f.fuse).not.toBeNull();
    r.until(() => column(r).length === 2, 100);
  });

  it('lasts as the fuse does: a round that is decided lets go of it', () => {
    const r = rig();
    holes(r);
    r.press(motion(FIRE_KEYS));
    lit(r);
    r.other.hp = 0;
    r.idle(5);
    expect(r.f.fuse).toBeNull();
    r.idle(100);
    expect(column(r)).toEqual([]);
  });
});

// DIG · DIG · TOPPA!, as far as the opponent is planted.
function planted(r: Rig) {
  r.press(motion(DIG_KEYS, r.side));
  for (const chain of [16051, 16053]) {
    r.until(() => r.now() === chain && r.f.hitStop <= 0, 120);
    r.tap('kick');
  }
  r.until(() => r.other.action === 'planted', 120);
}

describe('DIG · DIG · TOPPA! into FIRE IN THE HOLE (HPA-1267)', () => {
  // She casts FIRE with her keys typed so that the cast comes `late` ticks
  // after TOPPA!'s hit begins (the window of its hit script takes a super
  // for all 42 ticks), and what the opponent does until the column lands.
  // Nobody is moved: they stand where the three steps leave them.
  function route(late: number, theirs: Input = {}) {
    const r = rig(0, 120, 400);
    const hp = r.other.hp;
    planted(r);
    expect(r.f.timed).toBeNull();
    r.until(() => r.now() === TOPPA_HIT && r.f.age >= late - 10, 80);
    r.press(motion(FIRE_KEYS));
    r.until(() => r.now() === FIRE, 60);
    expect(r.f.marks).toHaveLength(1);
    const hole = r.f.marks[0].x;
    const struck = r.other.hp;
    let was: unknown = '';
    let at = { x: 0, age: 0 };
    for (let t = 0; t < 300 && r.other.hp === struck; t++) {
      was = r.other.action;
      at = { x: r.other.x, age: r.other.age };
      r.step({}, theirs);
    }
    return { r, hp, struck, was, at, hole };
  }

  it('hits the planted opponent with the column, for about 140: 52 and 90, with no SPIRAL ON', () => {
    const { r, hp, struck, was, at, hole } = route(16);
    // TOPPA! after the two jabs was 12 + 16 + 24.
    expect(hp - struck).toBe(12 + 16 + 24);
    // He took the column standing in the ground: the first of its hits
    // lands while he is planted over the hole she dug under him.
    expect(was).toBe('planted');
    expect(at.x).toBe(hole);
    expect(struck - r.other.hp).toBe(90);
    expect(hp - r.other.hp).toBe(142);
    expect(r.f.timed).toBeNull();
    // The column launched him out of the ground, and the holes closed.
    r.until(() => r.other.y < 0, 40);
    expect(r.other.action).not.toBe('planted');
    r.until(() => r.f.marks.length === 0, 120);
  });

  it('works whenever she casts it, to the last tick of TOPPA!: the column still lands in his plant', () => {
    for (const late of [10, 14, 18, 22, 26, 30, 34, 38, 41]) {
      const { r, hp, was, at } = route(late);
      expect(was, `cast ${late} ticks in`).toBe('planted');
      expect(hp - r.other.hp, `cast ${late} ticks in`).toBe(142);
      // Inside the 100 un-stopped ticks of the plant (the freeze of her
      // super and the stop of the blow do not count in them).
      expect(at.age, `cast ${late} ticks in`).toBeLessThan(LOOK_TICKS.planted);
    }
  });

  it('a 1 s fuse lit at tick 30, when the stick lands, would miss: the late casts of TOPPA! come after the plant ends', () => {
    // Why the fuse is lit as the move starts (evidence.md): the plant counts
    // 100 of his un-stopped ticks, the fuse every tick, her super's freeze
    // too. Lit at tick 0 every cast lands (the test above); a fuse of 1 s lit
    // at tick 30 is the same column 31 ticks later (a fuse lit at tick 0
    // counts that tick, one lit at tick 30 does not), which comes after the
    // plant for a cast from the 18th tick of TOPPA!'s hit on.
    const fuse = script(FIRE, 'toppa').events.find((e) => e.op === 'fuse');
    expect(fuse).toMatchObject({ t: 0, ticks: FUSE_TICKS });
    const set = (ticks: number) => {
      (fuse as { ticks: number }).ticks = ticks;
    };
    try {
      set(30 + FUSE_TICKS + 1);
      expect(route(10).was).toBe('planted');
      expect(route(14).was).toBe('planted');
      for (const late of [18, 30, 41])
        expect(route(late).was, `cast ${late} ticks in`).not.toBe('planted');
    } finally {
      set(FUSE_TICKS);
    }
  });

  it('is an ordinary guardable blast when he is not planted: chip only', () => {
    const r = rig(0, 120, 400);
    planted(r);
    // He is free again, standing in the hole she dug under him; a plain FIRE.
    r.until(() => r.other.action !== 'planted', 200);
    r.until(() => r.now() === 'idle', 120);
    r.press(motion(FIRE_KEYS), { guard: true });
    expect(r.now()).toBe(FIRE);
    const hp = r.other.hp;
    r.until(() => r.clips(COLUMN).length === 1, 200, {}, { guard: true });
    for (let t = 0; t < 120; t++) r.step({}, { guard: true });
    expect(hp - r.other.hp).toBe(18);
  });

  it('is a plain 90 and a launch when he is not planted and does not guard', () => {
    const r = rig(0, 120, 400);
    planted(r);
    r.until(() => r.other.action !== 'planted', 200);
    r.until(() => r.now() === 'idle', 120);
    r.press(motion(FIRE_KEYS));
    const hp = r.other.hp;
    r.until(() => r.other.hp < hp, 200);
    expect(hp - r.other.hp).toBe(90);
  });
});

describe('SPIRAL ON (HPA-1267)', () => {
  const on = (r: Rig) => r.f.timed !== null;
  // E pressed, and the tick its event ran on.
  function cast(r: Rig) {
    r.step({ ex: true });
    r.until(() => on(r), 100);
    return r.match.ticks;
  }

  it('costs one stock and runs 800 ticks counting the tick its event ran on, exactly', () => {
    const r = rig();
    const stocks = r.f.stock;
    const start = cast(r);
    expect(r.f.stock).toBe(stocks - 1);
    expect(r.f.timed).toEqual({ ticks: 800 });
    let ticks = 1;
    while (on(r)) {
      r.idle(1);
      if (on(r)) ticks++;
    }
    expect(ticks).toBe(800);
    expect(r.match.ticks - start).toBe(800);
  });

  it('also on the keys: ↓→↓→H, and its pose is a super with the flash and the freeze', () => {
    const r = rig();
    r.press(motion(SPIRAL_KEYS));
    expect(r.now()).toBe(SPIRAL);
    expect(r.f.super).toBe(true);
    expect(r.f.variables[14]).toBe(100);
    expect(r.f.stock).toBe(2);
  });

  it('shows the green aura at her position while it runs, one object, gone the tick it ends', () => {
    const r = rig();
    expect(r.clips(AURA)).toEqual([]);
    cast(r);
    r.idle(2);
    const aura = r.clips(AURA);
    expect(aura).toHaveLength(1);
    expect(aura[0].follow?.parent).toBe(r.f);
    expect(aura[0].owner).toBe(0);
    // Behind her, as the rim of a hole is behind the fighters.
    expect(aura[0].z).toBeLessThan(r.f.z);
    // Right through the 8 s.
    r.idle(300);
    expect(r.clips(AURA)).toHaveLength(1);
    r.until(() => !on(r), 600);
    r.idle(1);
    expect(r.clips(AURA)).toEqual([]);
    expect(r.clips(AURA_HIDDEN)).toEqual([]);
    r.idle(3);
    expect(r.clips(AURA_GONE)).toEqual([]);
    r.idle(60);
    expect(
      r.match.effects.filter(
        (e) => Number(e.clip) >= AURA && Number(e.clip) <= AURA_HIDDEN,
      ),
    ).toEqual([]);
  });

  it('is gone with the state even through the opponent’s super freeze, which holds its drawing still, as the lenses are (HPA-1269)', () => {
    const r = rig();
    cast(r);
    r.idle(60);
    expect(r.clips(AURA)).toHaveLength(1);
    // The 8 s run out 3 ticks into a freeze of the opponent's super (global
    // 6, as his flash sets it): the lenses are off at once.
    r.f.timed = { ticks: 3 };
    r.match.freeze = 50;
    r.idle(3);
    expect(on(r)).toBe(false);
    expect(colorSwap(r.match, r.f)).toBeUndefined();
    // The aura goes with them, a tick or two on as when it steps, and not
    // when the freeze lets it.
    r.idle(2);
    expect(r.match.freeze).toBeGreaterThan(40);
    expect(r.clips(AURA)).toEqual([]);
    expect(r.clips(AURA_HIDDEN)).toEqual([]);
    r.idle(60);
    expect(r.clips(AURA)).toEqual([]);
    // Held through it, while it runs: the same freeze stops it still.
    const lit = rig();
    cast(lit);
    lit.idle(60);
    const frame = lit.clips(AURA)[0].age;
    lit.match.freeze = 20;
    lit.idle(10);
    expect(lit.clips(AURA)).toHaveLength(1);
    expect(lit.clips(AURA)[0].age).toBe(frame);
    lit.idle(40);
    expect(lit.clips(AURA)[0].age).not.toBe(frame);
  });

  it('turns her goggle lenses red by a colour swap while it runs, on every drawing of hers, and not otherwise', () => {
    const swaps = swapsOf('toppa')!;
    expect(swaps.state).toBe('spiral');
    expect(swaps.colors.spiral).toEqual([
      [0x78d8f0, 0xe82030],
      [0x2890c0, 0xa81020],
    ]);
    // Her own drawings, not her effects (the aura, the holes).
    expect(swaps.images.length).toBeGreaterThan(60);
    const effects = new Set(
      [AURA, COLUMN, 16106].flatMap((key) =>
        script(key, 'toppa').frames.map((f) => f.image),
      ),
    );
    expect(swaps.images.filter((i) => effects.has(i))).toEqual([]);
    const r = rig();
    expect(colorSwap(r.match, r.f)).toBeUndefined();
    cast(r);
    expect(colorSwap(r.match, r.f)).toBe('spiral');
    expect(colorSwap(r.match, r.other)).toBeUndefined();
    // On every pose she takes while it runs, her own or an effect's not.
    r.press(motion(DRILL_KEYS));
    r.idle(30);
    expect(colorSwap(r.match, r.f)).toBe('spiral');
    r.until(() => !on(r), 900);
    expect(colorSwap(r.match, r.f)).toBeUndefined();
  });

  it('BLAST always launches, packed or not: with SPIRAL ON the unpacked one does too', () => {
    const blast = (spiral: boolean) => {
      const r = rig();
      if (spiral) {
        cast(r);
        r.calm();
      }
      r.press(motion(DRILL_KEYS));
      r.until(() => r.f.charge !== null, 80);
      r.until(() => r.now() === 'idle', 120);
      const hp = r.other.hp;
      r.press(motion(DRILL_KEYS));
      expect(r.now()).toBe(BLAST);
      r.until(() => r.other.hp < hp, 80);
      expect(hp - r.other.hp).toBe(18);
      let launched = false;
      for (let t = 0; t < 40; t++) {
        r.idle(1);
        launched ||= r.other.y < 0;
      }
      return launched;
    };
    expect(blast(false)).toBe(false);
    expect(blast(true)).toBe(true);
  });

  it('TOPPA! plants for 1.6 s, not 1.0 s', () => {
    const plant = (spiral: boolean) => {
      const r = rig(0, 120, 400);
      if (spiral) {
        cast(r);
        r.calm();
        r.other.x = r.f.x + 120;
      }
      planted(r);
      const ticks = r.other.stunTicks;
      // Planted until its time is up, un-stopped ticks counted.
      let lasted = 0;
      while (r.other.action === 'planted') {
        r.idle(1);
        lasted++;
        if (lasted > 400) break;
      }
      return { ticks, lasted, played: r.now() };
    };
    const plain = plant(false);
    const long = plant(true);
    expect(plain.ticks).toBe(LOOK_TICKS.planted);
    expect(long.ticks).toBe(160);
    expect(long.lasted).toBeGreaterThan(plain.lasted + 50);
    expect(
      script(TOPPA_LONG, 'toppa').events.find((e) => e.op === 'plant'),
    ).toMatchObject({
      ticks: 160,
    });
  });

  it('BORE takes half the time: 25 ticks, not 49, and the hole opens at 6 ticks, not 12', () => {
    const bore = (spiral: boolean) => {
      const r = rig();
      if (spiral) {
        cast(r);
        r.calm();
      }
      r.f.x = 500;
      r.other.x = 1200;
      r.press([
        { crouch: true },
        {},
        { crouch: true },
        { crouch: true, punch: true },
      ]);
      const played = r.now();
      let ticks = 1;
      let opened = 0;
      while (r.now() === played) {
        if (!opened && r.f.marks.length) opened = ticks;
        r.idle(1);
        ticks++;
      }
      return { played, ticks: ticks - 1, opened, marks: r.f.marks.length };
    };
    expect(bore(false)).toMatchObject({ played: BORE, ticks: 49 });
    const half = bore(true);
    expect(half).toMatchObject({ played: BORE_HALF, marks: 1 });
    expect(half.ticks).toBe(25);
    expect(half.opened).toBeLessThanOrEqual(8);
  });

  describe('MOLE RUN: five pops, the last launches', () => {
    // Two holes 350 px apart (the hole at 500 is nearest him), her F from the
    // left of the first. Nobody moves RYUKO for her: each pop slides him back
    // toward the next, and about 330 to 430 px between the holes lands every
    // pop (toppa-skills.test.ts pins the spread of the three).
    function run(spiral: boolean) {
      const r = rig();
      r.bore(500);
      r.bore(850);
      if (spiral) {
        cast(r);
        r.calm();
      }
      r.f.x = 250;
      r.other.x = 600;
      r.idle(30);
      const path: unknown[] = [];
      const hits: number[] = [];
      let hp = r.other.hp;
      let pressed = '';
      let launched = false;
      for (let t = 0; t < 600; t++) {
        const hit = [16021, 16024, 16133, 16135, 16137].includes(
          r.now() as number,
        );
        const key = `${r.now()}`;
        const h = hit && !r.f.hitStop && pressed !== key;
        r.step({ iori: t === 0, kick: h });
        if (h) pressed = key;
        if (path.at(-1) !== r.now()) path.push(r.now());
        if (r.other.hp < hp) hits.push(hp - r.other.hp);
        hp = r.other.hp;
        launched ||= r.other.y < 0;
      }
      return { path, hits, launched };
    }

    it('takes the three pops of her table with none: 18, 18 and 30 with a launch', () => {
      const plain = run(false);
      expect(plain.path.filter((k) => MOLE.includes(k as number))).toEqual(
        MOLE,
      );
      expect(plain.hits).toEqual([18, 18, 30]);
    });

    it('takes five with SPIRAL ON: 18, 18, 18, 18 and 30, the last one launching', () => {
      const spiral = run(true);
      expect(
        spiral.path.filter((k) => MOLE_SPIRAL.includes(k as number)),
      ).toEqual(MOLE_SPIRAL);
      expect(spiral.hits).toEqual([18, 18, 18, 18, 30]);
      expect(spiral.launched).toBe(true);
    });

    it('her aura does not show while she is under the floor', () => {
      const r = rig();
      r.bore(700);
      r.bore(450);
      cast(r);
      r.calm();
      r.f.x = 250;
      r.other.x = 800;
      r.idle(30);
      r.step({ iori: true });
      const shown = new Set<number>();
      let under = 0;
      for (let t = 0; t < 120; t++) {
        r.idle(1);
        shown.add(r.clips(AURA).length);
        // Under the floor (her blank frames set the variable): the aura object
        // is gone from the second tick on, and back as she comes up.
        under = r.f.variables[36] === 1 ? under + 1 : 0;
        if (under > 1) expect(r.clips(AURA)).toEqual([]);
      }
      // She was under the floor for a stretch, the aura out of sight.
      expect(shown.has(0)).toBe(true);
      expect(shown.has(1)).toBe(true);
    });
  });

  it('at 30% of her life or less it costs nothing and lasts until the round ends', () => {
    const r = rig();
    expect(desperationOf('toppa')).toBe(Math.trunc((TOPPA_LIFE * 30) / 100));
    r.f.hp = desperationOf('toppa');
    r.step({ ex: true });
    expect(r.now()).toBe(SPIRAL_FREE);
    r.until(() => on(r), 100);
    expect(r.f.stock).toBe(3);
    expect(r.f.timed).toEqual({ ticks: null });
    r.idle(1500);
    expect(on(r)).toBe(true);
    expect(colorSwap(r.match, r.f)).toBe('spiral');
    expect(r.clips(AURA)).toHaveLength(1);
  });

  it('with no stock it is free at 30% too, and still has to be done: it does not switch on by itself', () => {
    const r = rig();
    r.f.stock = 0;
    r.f.hp = desperationOf('toppa') - 20;
    r.idle(200);
    expect(on(r)).toBe(false);
    r.step({ ex: true });
    r.until(() => on(r), 100);
    expect(r.f.timed).toEqual({ ticks: null });
    expect(r.f.stock).toBe(0);
  });

  it('one point above the line it costs the stock, and with none it is refused', () => {
    const r = rig();
    r.f.hp = desperationOf('toppa') + 1;
    r.step({ ex: true });
    expect(r.now()).toBe(SPIRAL);
    expect(r.f.stock).toBe(2);
    r.until(() => on(r), 100);
    expect(r.f.timed).toEqual({ ticks: 800 });
    const empty = rig();
    empty.f.stock = 0;
    empty.step({ ex: true });
    expect(empty.now()).toBe(NO_SUPER);
    expect(on(empty)).toBe(false);
  });

  it('a second press while it runs is refused, for no stock, and does not extend it', () => {
    const r = rig();
    cast(r);
    r.calm();
    r.idle(100);
    const left = r.f.timed!.ticks!;
    const stock = r.f.stock;
    r.step({ ex: true });
    expect(r.now()).toBe(NO_SUPER);
    r.idle(2);
    expect(r.f.stock).toBe(stock);
    expect(r.f.timed!.ticks!).toBeLessThan(left);
    expect(r.clips(AURA)).toHaveLength(1);
    // The same through the motion.
    r.calm();
    r.press(motion(SPIRAL_KEYS));
    expect(r.now()).toBe(NO_SUPER);
    expect(r.f.stock).toBe(stock);
  });

  it('while it lasts to the round end a second press is refused too', () => {
    const r = rig();
    r.f.hp = desperationOf('toppa');
    cast(r);
    r.calm();
    r.step({ ex: true });
    expect(r.now()).toBe(NO_SUPER);
    expect(r.f.timed).toEqual({ ticks: null });
    expect(r.f.stock).toBe(3);
  });

  it('at 30% it turns a running 8 s into one that lasts, free', () => {
    const r = rig();
    cast(r);
    r.calm();
    expect(r.f.timed!.ticks).not.toBeNull();
    r.f.hp = desperationOf('toppa') - 1;
    const stock = r.f.stock;
    r.step({ ex: true });
    expect(r.now()).toBe(SPIRAL_FREE);
    r.until(() => r.f.timed?.ticks === null, 100);
    expect(r.f.stock).toBe(stock);
    expect(r.clips(AURA)).toHaveLength(1);
  });

  it('ends when she is knocked out: the aura and the red lenses go with her', () => {
    const r = rig();
    cast(r);
    r.calm();
    expect(colorSwap(r.match, r.f)).toBe('spiral');
    r.f.hp = 0;
    r.idle(2);
    expect(on(r)).toBe(false);
    expect(colorSwap(r.match, r.f)).toBeUndefined();
    r.idle(3);
    expect(r.clips(AURA)).toEqual([]);
  });

  it('ends as the round is decided: a KO of the other side, whichever of them wins', () => {
    const r = rig();
    r.f.hp = desperationOf('toppa');
    cast(r);
    r.calm();
    expect(r.f.timed).toEqual({ ticks: null });
    r.other.hp = 0;
    r.idle(3);
    expect(on(r)).toBe(false);
    r.idle(5);
    expect(r.clips(AURA)).toEqual([]);
    expect(colorSwap(r.match, r.f)).toBeUndefined();
  });

  it('ends as the round is decided by time over: the clock ran out with it running', () => {
    // Free practice has no clock: a Vs. CPU match has one, of 60 s.
    const match = new Match('cpu', false, 3, ['toppa', 'ryuko']);
    while (match.roundTicks <= match.fightTick) match.step({}, {});
    const [f] = match.fighters;
    f.stock = 3;
    match.step({ ex: true });
    for (let t = 0; t < 100 && !f.timed; t++) match.step({});
    expect(f.timed).toEqual({ ticks: 800 });
    // Her own 8 s would end in the 5 s the clock has left.
    match.ticks = 5700;
    expect(match.seconds).toBe(3);
    for (let t = 0; t < 400 && match.winner === null; t++) match.step({});
    expect(match.winner).not.toBeNull();
    match.step({});
    expect(f.timed).toBeNull();
    expect(colorSwap(match, f)).toBeUndefined();
    for (let t = 0; t < 5; t++) match.step({});
    expect(match.effects.filter((e) => e.clip === AURA)).toEqual([]);
  });

  it('is gone in the next round', () => {
    const r = rig();
    r.f.hp = desperationOf('toppa');
    cast(r);
    (r.match as unknown as { nextRound(): void }).nextRound();
    expect(r.match.fighters.map((f) => f.timed)).toEqual([null, null]);
    expect(r.match.effects.filter((e) => e.clip === AURA)).toEqual([]);
  });

  it('reads as player variable 33 for her moves, and by no other number', () => {
    expect(TIMED_VARIABLE).toBe(33);
    const tests = (key: number) =>
      script(key, 'toppa').events.filter(
        (e) => e.op === 'test' && e.selector === 0x40 + TIMED_VARIABLE,
      );
    // The four changes are tests of it, in the move data.
    for (const key of [BORE, 16072, TOPPA_HIT, 16024])
      expect(tests(key).length, `${key}`).toBeGreaterThan(0);
  });
});

describe('Counter Hit (HPA-1267)', () => {
  // The cast's shared move (K while blocking, one stock), as shuwa.test.ts
  // plays it: RYUKO's punch 1 blocked at tick 7, the block's age-8 check
  // reading the Hit Up press at tick 19. Her own is CHUNG's (177), played on
  // his donor's tables, so the trace is his.
  function counter(who: 'toppa' | 'chung', stock: number) {
    const match = new Match('practice', false, 0, ['ryuko', who]);
    const [f, target] = match.fighters;
    target.x = f.x + 130;
    target.stock = stock;
    const trace: [number, unknown][] = [];
    for (let tick = 0; tick < 120; tick++) {
      match.step(
        { punch: tick === 0 },
        { guard: tick <= 7, hitUp: tick === 19 },
      );
      if (trace.at(-1)?.[1] !== playing(target))
        trace.push([tick, playing(target)]);
    }
    return { f, target, trace };
  }

  it('works for her: a blocked punch, Hit Up pressed, one stock spent, the attacker hurt', () => {
    const { f, target, trace } = counter('toppa', 1);
    expect(trace).toEqual([
      [0, 'guard'],
      [8, 'block'],
      [26, 177],
      [104, 'idle'],
    ]);
    expect(trace).toEqual(counter('chung', 1).trace);
    expect(target).toMatchObject({ stock: 0, hits: 1 });
    expect(f.hp).toBe(lifeOf('ryuko') - 12);
  });

  it('needs a stock, and her new supers change nothing about it', () => {
    const { f, target, trace } = counter('toppa', 0);
    expect(trace.map(([, key]) => key)).not.toContain(177);
    expect(target.stock).toBe(0);
    expect(f.hp).toBe(lifeOf('ryuko'));
  });
});

describe('HEAVEN PIERCER', () => {
  const keys = 'd b d b b+G';
  const catchMove = 16202;
  function setUp(holes: number, side = 0) {
    const r = rig(side, 108);
    if (holes === 2) r.bore(600);
    if (holes) r.bore(990);
    r.f.x = side ? 1920 - (holes ? 620 : 900) : holes ? 620 : 900;
    r.other.x = side ? 912 : 1008;
    r.idle(60);
    return r;
  }
  it.each([0, 1, 2])('refuses the super with %i stocks', (stocks) => {
    const r = setUp(1);
    r.f.stock = stocks;
    r.press(motion(keys));
    expect(r.now()).toBe(NO_SUPER);
    expect(r.f.stock).toBe(stocks);
    expect(r.f.marks).toHaveLength(1);
  });
  it.each([
    [0, 180],
    [1, 200],
    [2, 230],
  ])(
    'grabs through guard with %i holes for %i, then releases into a slam',
    (holes, damage) => {
      for (const side of [0, 1]) {
        const r = setUp(holes, side);
        const guard = { crouch: true, [side ? 'left' : 'right']: true };
        const hp = r.other.hp;
        r.press(motion(keys, side), guard);
        expect(r.now()).toBe(holes ? 16200 : 16201);
        expect(r.f.stock).toBe(0);
        if (holes) {
          r.until(() => r.clips(DUST).length > 0, 30, {}, guard);
          expect(r.clips(DUST)[0].x).toBeCloseTo(side ? 930 : 990, 0);
        }
        r.until(() => r.now() === catchMove, 50, {}, guard);
        r.idle(12);
        expect(r.other.action).toBe('superHeld');
        r.until(() => r.f.age === 277);
        expect(r.other.hp).toBe(hp);
        r.until(() => r.other.action === 'drillDown', 6);
        expect(r.f.marks).toHaveLength(holes);
        expect(r.other.hp).toBe(hp);
        expect(r.other.held).toBeNull();
        expect(r.other.y).toBeLessThan(-500);
        r.until(() => r.other.action === 'slamBounce', 35);
        expect(r.f.marks).toHaveLength(0);
        expect(r.now()).toBe(16204);
        expect(hp - r.other.hp).toBe(damage);
        r.calm();
        expect(hp - r.other.hp).toBe(damage);
      }
    },
  );
  it('spends exactly three even with a raised stock cap and finishes a lethal grab', () => {
    const r = setUp(2);
    r.f.maxStock = r.f.stock = 5;
    r.other.hp = 3;
    r.press(motion(keys));
    expect(r.f.stock).toBe(2);
    r.until(() => r.other.action === 'drillDown', 350);
    expect(r.other.y).toBeLessThan(-500);
    expect(r.other.hp).toBe(3);
    r.until(() => r.other.hp === 0, 35);
    expect(r.other).toMatchObject({ y: 0, action: 'slamBounce' });
    expect(r.now()).toBe(16204);
    r.until(() => r.other.action === 'koLand', 150);
    expect(r.other.held).toBeNull();
    expect(r.f.marks).toHaveLength(0);
    expect(r.other.hp).toBe(0);
  });

  function timedGrab(ticks: number, hp: number) {
    const match = new Match('cpu', true, 3, ['toppa', 'ryuko']);
    while (match.roundTicks <= match.fightTick) match.step({}, {});
    const [f, other] = match.fighters;
    Object.assign(f, { x: 900, hp: 50, stock: 3 });
    Object.assign(other, { x: 1008, hp });
    match.ticks = ticks;
    for (const input of motion(keys)) match.step(input, {});
    return { match, other };
  }

  it.each([
    [180, 'player'],
    [300, 'opponent'],
  ] as const)(
    'scores a last-second catch against %i HP after the slam',
    (hp, winner) => {
      const { match, other } = timedGrab(5900, hp);
      for (let t = 0; t < 100; t++) match.step({}, {});
      expect(match.seconds).toBe(0);
      expect(other.action).toBe('superHeld');
      expect(match.over).toBe(false);
      for (let t = 0; t < 250 && !match.winner; t++) match.step({}, {});
      expect(other.hp).toBe(hp - 180);
      expect(match.winner).toBe(winner);
    },
  );

  it('cannot damage the winner when time expires before the catch', () => {
    const { match, other } = timedGrab(5980, 180);
    for (let t = 0; t < 15; t++) match.step({}, {});
    expect(match.winner).toBe('opponent');
    for (let t = 0; t < 320; t++) match.step({}, {});
    expect(other.hp).toBe(180);
  });

  it('returns to the stage when a fighter joins mid-throw and lands once', () => {
    const r = setUp(1);
    const hp = r.other.hp;
    r.press(motion(keys));
    r.until(() => r.now() === catchMove && r.f.age === 120);
    const ally = r.match.summon('zaku', 1)!;
    ally.hitStop = 150;
    r.step();
    expect(r.now()).toBe(16203);
    expect(r.other.held?.holder).toBe(r.f);
    r.until(() => r.now() === 16204, 100);
    expect(r.other.y).toBe(0);
    expect(r.other.hp).toBe(hp - 200);
    expect(r.f.marks).toHaveLength(0);
  });

  it('allows a grounded opponent to retreat from the unmarked grab', () => {
    const r = rig(0, 390);
    r.press(motion(keys));
    expect(r.now()).toBe(16201);
    r.idle(105);
    expect(r.now()).toBe('idle');
    expect(r.f.stock).toBe(0);
    expect(r.other.hp).toBe(lifeOf('ryuko'));
  });

  it('lets a jump escape after the warning, spending the meter but keeping the holes', () => {
    const r = setUp(2);
    r.press(motion(keys));
    r.until(() => r.clips(DUST).length > 0);
    r.step({}, { jump: true });
    r.until(() => r.f.age === 41, 40);
    expect(r.now()).toBe(16200);
    expect(r.f.stock).toBe(0);
    r.idle(79);
    expect(r.now()).toBe(16200);
    r.idle(2);
    expect(r.now()).toBe('idle');
    expect(r.other.hp).toBe(lifeOf('ryuko'));
    expect(r.f.marks).toHaveLength(2);
  });
});
