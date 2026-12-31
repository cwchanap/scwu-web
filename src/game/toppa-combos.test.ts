import { describe, expect, it } from 'vitest';
import { animationDuration, animationFrame } from './animations';
import { ART_SCALE, CHARACTERS, formOf } from './characters';
import type { Who } from './characters';
import { entriesOf } from './commands';
import { Match } from './match';
import type { Input } from './matchTypes';
import { enter, playing } from './testing';
import { CHARGE_TICKS } from './rules/charge';
import { LOOK_TICKS, STUN_COOLDOWN } from './rules/stun';

// TOPPA's skills (HPA-1267), part 2: the combos. DRILL · PACK · BLAST (↓→G,
// G, G) sticks a spinning bit in the opponent, taps it home and sets it off;
// DIG · DIG · TOPPA! (↓←H, H, H) carries her forward in two jabs and bores the
// floor out from under the opponent, who is planted over a new hole of hers;
// SCREW-IN, her throw, plants too. The match rules they use are
// rules/charge.ts and rules/stun.ts (their own tests are charge.test.ts and
// stun.test.ts); this plays the moves.
const DRILL = 16030;
const DRILL_HIT = 16031;
const DRILL_GUARDED = 16032;
const PACK = 16033;
const PACK_HIT = 16034;
const BLAST = 16040;
const DIG = [16050, 16052, 16060];
const DIG_CHAIN = [16051, 16053];
const TOPPA_HIT = 16061;
const TOPPA_GUARDED = 16062;
const BIT = 16070;
const BIT_PACKED = 16071;
const BIT_FALLS = 16074;
const HOLE = 16010;

// A motion typed as the shuwa tests type theirs: each token two ticks, `f`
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
const DRILL_KEYS = 'd f f+G';
const DIG_KEYS = 'd b b+H';

// TOPPA on side `side` (0 on the left facing right) of RYUKO, `gap` apart.
function rig(
  side = 0,
  gap = 150,
  mode: 'practice' | 'cpu' = 'practice',
  who: Who = 'ryuko',
) {
  const match = new Match(
    mode,
    mode === 'cpu',
    3,
    side ? [who, 'toppa'] : ['toppa', who],
  );
  while (match.roundTicks <= match.fightTick) match.step({}, {});
  const f = match.fighters[side];
  const other = match.fighters[1 - side];
  const dir = side ? -1 : 1;
  f.stock = 3;
  f.x = side ? 1200 : 400;
  other.x = f.x + dir * gap;
  const step = (mine: Input = {}, theirs: Input = {}) =>
    side ? match.step(theirs, mine) : match.step(mine, theirs);
  const idle = (n: number) => {
    for (let t = 0; t < n; t++) step();
  };
  const press = (inputs: Input[], theirs: Input = {}) => {
    for (const input of inputs) step(input, theirs);
  };
  // Steps until `done`, or fails after `max` ticks.
  const until = (
    done: () => boolean,
    max = 200,
    mine: Input = {},
    theirs: Input = {},
  ) => {
    for (let t = 0; t < max && !done(); t++) step(mine, theirs);
    expect(done()).toBe(true);
  };
  // What she presses once, a tick of nothing before it.
  const tap = (button: 'punch' | 'kick', theirs: Input = {}) => {
    step({}, theirs);
    step({ [button]: true }, theirs);
    step({}, theirs);
  };
  // The next step of a combo: pressed once the hit's stop has run out in the
  // chain script, as a player lands it (the window reads the last 20 ticks).
  const next = (
    chain: number,
    button: 'punch' | 'kick',
    theirs: Input = {},
  ) => {
    until(() => playing(f) === chain && f.hitStop <= 0, 120, {}, theirs);
    tap(button, theirs);
  };
  // Every object of the bit: riding, packed, or fallen off.
  const bits = () =>
    match.effects.filter((e) =>
      [BIT, BIT_PACKED, BIT_FALLS].includes(e.clip as number),
    );
  const now = () => playing(f);
  // `theirs` is what RYUKO does all the while.
  const drill = (theirs: Input = {}) => press(motion(DRILL_KEYS, side), theirs);
  // Moves both to `gap` apart at `x` and waits for the camera, in hops, as
  // the walls follow it.
  const put = (a: number, b: number) => {
    const from = [f.x, other.x];
    const to = [a, b];
    for (let hop = 1; hop <= 4; hop++) {
      f.x = from[0] + ((to[0] - from[0]) * hop) / 4;
      other.x = from[1] + ((to[1] - from[1]) * hop) / 4;
      idle(10);
    }
    idle(30);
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
    next,
    bits,
    now,
    drill,
    put,
  };
}
type Rig = ReturnType<typeof rig>;

// RYUKO holds back, away from her, all the while: he guards.
const guard = (side: number): Input =>
  side ? { left: true } : { right: true };

// DRILL, as far as its hit: the bit is in.
function drilled(r: Rig, theirs: Input = {}) {
  r.drill(theirs);
  r.until(() => r.now() === DRILL_HIT, 80, {}, theirs);
}

describe('her command entries (HPA-1267)', () => {
  it('DRILL is ↓→G and DIG ↓←H, entries 4 and 5, beside BORE and MOLE RUN (7, 8)', () => {
    const entries = entriesOf('toppa');
    expect(entries[3]).toMatchObject({
      name: 'DRILL',
      window: 30,
      near: DRILL,
      far: DRILL,
      crouch: DRILL,
      air: 0,
    });
    expect(entries[4]).toMatchObject({
      name: 'DIG',
      window: 30,
      near: DIG[0],
      far: DIG[0],
      crouch: DIG[0],
      air: 0,
    });
    expect([entries[6].name, entries[7].name]).toEqual(['BORE', 'MOLE RUN']);
  });
});

describe('DRILL TOSS (↓←G)', () => {
  it.each([0, 1])('throws a single free shot forward from side %i', (side) => {
    const r = rig(side, 420);
    r.f.stock = 0;
    const hp = r.other.hp;
    const shot = () => r.match.effects.find((e) => e.clip === 16081);
    r.press(motion('d b b+G', side));
    expect(r.now()).toBe(16080);
    r.until(() => r.f.age === 15);
    expect(shot()).toBeUndefined();
    r.step();
    const bit = shot()!;
    expect(bit).toMatchObject({
      age: -1,
      facing: r.dir,
      owner: side,
      x: r.f.x + r.dir * 75,
      y: -159,
    });
    r.idle(10);
    const centre = bit.box!.x;
    expect(animationFrame(bit.clip, bit.age, bit.who).dx).toBe(centre);
    expect((bit.x - r.f.x) * r.dir + centre * ART_SCALE).toBeCloseTo(238.43, 1);
    expect(r.other.hp).toBe(hp);
    r.until(() => bit.clip === BIT_FALLS);
    expect(bit.box).toBeNull();
    r.idle(80);
    expect(hp - r.other.hp).toBe(18);
    expect(r.f.charge).toBeNull();
    expect(r.now()).toBe('idle');
    expect(r.match.effects).not.toContain(bit);
  });

  it('drops both shots when they clash', () => {
    const r = rig(0, 510, 'practice', 'toppa');
    const opposite = motion('d b b+G', 1);
    motion('d b b+G').forEach((input, i) => r.step(input, opposite[i]));
    r.until(() => r.bits().length === 2);
    expect(r.bits().every((e) => e.clip === BIT_FALLS && !e.box)).toBe(true);
    r.idle(60);
    expect(r.other.hp).toBe(r.f.hp);
    expect(r.f.hp).toBe(440);
  });

  it('lets ALEX catch the drill and fire back', () => {
    const r = rig(0, 510, 'practice', 'alex');
    const hp = [r.f.hp, r.other.hp];
    motion('d b b+G').forEach((input, i) => r.step(input, { iori: i === 2 }));
    r.until(() => playing(r.other) === 267, 40);
    r.until(() => r.f.hp < hp[0], 40);
    expect(r.other.hp).toBe(hp[1]);
  });

  it('hits SHUWA through the reach of ULTRA CATCH', () => {
    const r = rig(0, 510, 'practice', 'shuwa');
    const hp = r.other.hp;
    motion('d b b+G').forEach((input, i) => r.step(input, { iori: i === 2 }));
    expect(playing(r.other)).toBe(16010);
    r.idle(100);
    expect(r.f.hp).toBe(440);
    expect(r.other.hp).toBeLessThan(hp);
  });

  it.each([
    ['ryuko', 0],
    ['shuwa', 30],
  ] as const)('drops on contact with the projectile from %s', (who, damage) => {
    // RYUKO's axe breaks too. SHUWA's ring keeps going for five hits.
    const r = rig(0, 510, 'practice', who);
    const hp = [r.f.hp, r.other.hp];
    motion('d b b+G').forEach((input, i) => r.step(input, { axe: i === 2 }));
    r.until(() => r.bits().some((e) => e.clip === BIT_FALLS), 40);
    r.idle(200);
    expect([hp[0] - r.f.hp, hp[1] - r.other.hp]).toEqual([damage, 0]);
  });

  it('chips a guarding opponent once', () => {
    const r = rig(0, 360);
    const hp = r.other.hp;
    const back = guard(0);
    r.press(motion('d b b+G'), back);
    for (let t = 0; t < 100; t++) r.step({}, back);
    expect(hp - r.other.hp).toBe(3);
    expect(r.f.charge).toBeNull();
  });

  it.each([0, 1])('respects a close LANCE WALL from side %i', (side) => {
    for (const walk of [false, true]) {
      const r = rig(side, 100, 'practice', 'delta');
      const hp = r.other.hp;
      r.until(() => playing(r.other) === 17041, 40, {}, { ex: true });
      const wall = { ex: true, left: walk && !side, right: walk && !!side };
      r.press(motion('d b b+G', side), wall);
      r.until(() => r.other.hp < hp, 50, {}, wall);
      expect(hp - r.other.hp).toBe(3);
      r.step({}, wall);
      expect(playing(r.other)).toBe(walk ? 17042 : 17041);
    }
  });

  it('leaves a stuck bit ready for BLAST', () => {
    const r = rig();
    drilled(r);
    r.until(() => r.now() === 'idle');
    const stuck = r.f.charge!.effect;
    r.press(motion('d b b+G'));
    expect(r.now()).toBe(16080);
    r.until(() => r.now() === 'idle');
    expect(r.f.charge?.effect).toBe(stuck);
    r.drill();
    expect(r.now()).toBe(BLAST);
  });

  it('reaches a standing RYUKO nearly a screen away', () => {
    const r = rig();
    r.put(330, 1090);
    const hp = r.other.hp;
    r.press(motion('d b b+G'));
    r.idle(80);
    expect(hp - r.other.hp).toBe(18);
  });

  it('expires at range while Toppa recovers', () => {
    const r = rig();
    r.put(330, 1140);
    const hp = r.other.hp;
    r.press(motion('d b b+G'));
    r.until(() => r.now() === 'idle');
    expect(r.match.effects.some((e) => e.clip === 16081)).toBe(true);
    r.idle(30);
    expect(r.match.effects.some((e) => e.clip === 16081)).toBe(false);
    expect(r.other.hp).toBe(hp);
  });
});

describe('DRILL · PACK · BLAST (HPA-1267)', () => {
  it('DRILL hits for 12 and sticks the bit, which rides the opponent for the combo', () => {
    const r = rig();
    const hp = r.other.hp;
    drilled(r);
    expect(hp - r.other.hp).toBe(12);
    const [bit] = r.bits();
    expect(r.bits()).toHaveLength(1);
    expect(bit).toMatchObject({ clip: BIT, owner: 0, z: 83 });
    expect(r.f.charge?.effect).toBe(bit);
    expect(bit.follow?.parent).toBe(r.other);
  });

  it('is a command she types once: the free state enters DRILL, and a hit it lands is hers', () => {
    const r = rig(1);
    const hp = r.other.hp;
    drilled(r);
    expect(r.f.facing).toBe(-1);
    expect(hp - r.other.hp).toBe(12);
    expect(r.bits()).toHaveLength(1);
  });

  it('blocked, it glances off: no bit, no combo, and the next G is no PACK', () => {
    const r = rig();
    const back = guard(r.side);
    r.drill(back);
    r.until(() => r.now() === DRILL_GUARDED, 80, {}, back);
    expect(r.bits()).toEqual([]);
    expect(r.f.charge).toBeNull();
    // Pressing G through it goes nowhere: she plays it out, then a punch.
    for (let t = 0; t < 40; t++) {
      r.tap('punch', back);
      expect([PACK, PACK_HIT, BLAST]).not.toContain(r.now());
    }
  });

  it('PACK, pressed right after, taps the bit home for 14 and BLAST sets it off for 32 and a launch', () => {
    const r = rig();
    drilled(r);
    const before = r.other.hp;
    r.next(DRILL_HIT, 'punch');
    r.until(() => r.now() === PACK_HIT, 80);
    expect(before - r.other.hp).toBe(14);
    // The bit is the packed one, still the same stuck charge, still riding.
    r.until(() => r.bits().some((e) => e.clip === BIT_PACKED), 20);
    expect(r.f.charge?.effect.clip).toBe(BIT_PACKED);
    const packed = r.other.hp;
    r.next(PACK_HIT, 'punch');
    r.until(() => r.now() === BLAST, 80);
    r.until(() => r.other.hp < packed, 80);
    expect(packed - r.other.hp).toBe(32);
    expect(r.bits()).toEqual([]);
    // Launched: it flies up out of the ground.
    r.until(() => r.other.y < 0, 120);
    expect(r.f.charge).toBeNull();
  });

  it.each([200, 250])(
    'PACK whiffs from afar: a DRILL that lands at gap %i leaves the bit plain, and BLAST goes off for 18',
    (gap) => {
      const r = rig(0, gap);
      const start = r.other.hp;
      drilled(r);
      expect(start - r.other.hp).toBe(12);
      // He has slid out of the wrench's reach.
      r.next(DRILL_HIT, 'punch');
      const seen = new Set<unknown>();
      const see = (ticks: number) => {
        for (let t = 0; t < ticks; t++) {
          r.idle(1);
          seen.add(r.now());
        }
      };
      r.until(() => r.now() === PACK, 20);
      // PACK's own window reads the next G into BLAST.
      r.tap('punch');
      see(60);
      expect(seen).toContain(PACK);
      expect(seen).toContain(BLAST);
      expect(seen).not.toContain(PACK_HIT);
      // The wrench did nothing, the bit stayed plain, and it went off for 18
      // with no launch.
      expect(start - r.other.hp).toBe(12 + 18);
      expect(r.f.charge).toBeNull();
      expect(r.other.y).toBe(0);
    },
  );

  it('can skip PACK: ↓→G with the bit in is BLAST, for 18 and no launch', () => {
    const r = rig();
    drilled(r);
    const before = r.other.hp;
    // Over the window of the hit, she is free again.
    r.until(() => r.now() === 'idle', 120);
    r.press(motion(DRILL_KEYS));
    expect(playing(r.f)).toBe(BLAST);
    r.until(() => r.other.hp < before, 80);
    expect(before - r.other.hp).toBe(18);
    expect(r.f.charge).toBeNull();
    // Not launched.
    for (let t = 0; t < 80; t++) {
      r.idle(1);
      expect(r.other.y).toBe(0);
    }
  });

  it('while her bit is in, ↓→G is always BLAST and never a second DRILL', () => {
    const r = rig();
    drilled(r);
    r.until(() => r.now() === 'idle', 120);
    const hp = r.other.hp;
    r.press(motion(DRILL_KEYS));
    // The one bit goes off and no second is stuck on the way: DRILL, which is
    // a script of hers, never plays, and the bits are never two.
    const played = new Set<unknown>([r.now()]);
    for (let t = 0; t < 80 && r.other.hp === hp; t++) {
      r.idle(1);
      played.add(r.now());
      expect(r.bits().length).toBeLessThanOrEqual(1);
    }
    expect(hp - r.other.hp).toBe(18);
    expect(played).toContain(BLAST);
    expect([...played].filter((a) => a === DRILL || a === DRILL_HIT)).toEqual(
      [],
    );
    // The bit is spent, so the same keys are DRILL again.
    r.until(() => r.now() === 'idle', 120);
    r.until(() => r.other.action === 'idle' || r.other.action === 'stand', 200);
    r.press(motion(DRILL_KEYS));
    expect(playing(r.f)).toBe(DRILL);
  });

  it('BLASTs from across the stage, within 3 s of the bit going in', () => {
    const r = rig();
    drilled(r);
    r.until(() => r.now() === 'idle', 120);
    // She walks off one way, RYUKO the other, the camera following.
    r.put(200, 1200);
    const apart = Math.abs(r.f.x - r.other.x);
    expect(apart).toBeGreaterThan(700);
    expect(r.f.charge).not.toBeNull();
    const hp = r.other.hp;
    r.press(motion(DRILL_KEYS));
    r.until(() => r.other.hp < hp, 80);
    expect(hp - r.other.hp).toBe(18);
    // Still that far away: it went off where the bit was, in him.
    expect(Math.abs(r.f.x - r.other.x)).toBeGreaterThan(700);
  });

  it('rides RYUKO wherever he goes, and falls off after 3 s, gone and harmless', () => {
    const r = rig();
    drilled(r);
    const [bit] = r.bits();
    const ticks = r.match.ticks;
    const hp = r.other.hp;
    // He walks, jumps and gets hit: the bit goes with him.
    for (let t = 0; t < 80; t++)
      r.step({}, { right: true, jump: t > 40 && t < 50 });
    expect(Math.abs(bit.x - r.other.x)).toBeLessThan(10);
    expect(Math.abs(bit.y - (r.other.y - 112))).toBeLessThan(2);
    // Nobody sets it off: at 3 s it lets go and drops.
    r.until(() => r.f.charge === null, 400);
    expect(r.match.ticks - ticks).toBe(CHARGE_TICKS);
    expect(bit.follow).toBeNull();
    // It is the falling bit now (it has no loop: it ends after its 32 ticks
    // wherever it is) and does nothing to him.
    const fell = r.match.ticks;
    r.until(() => r.bits().length === 0, 60);
    expect(r.match.ticks - fell).toBe(32);
    expect(r.other.hp).toBe(hp);
    // A new DRILL sticks again.
    r.until(() => r.now() === 'idle', 80);
    r.press(motion(DRILL_KEYS));
    expect(playing(r.f)).toBe(DRILL);
  });

  it('is guardable: BLAST into a guard is chip, not a hit', () => {
    const r = rig();
    drilled(r);
    r.until(() => r.now() === 'idle', 120);
    const hp = r.other.hp;
    const back = guard(r.side);
    r.press(motion(DRILL_KEYS), back);
    for (let t = 0; t < 60; t++) r.step({}, back);
    const lost = hp - r.other.hp;
    // The chip a guard takes of 18, and he is neither launched nor knocked down.
    expect(lost).toBe(3);
    expect(r.other.y).toBe(0);
    expect(r.other.action).not.toBe('hitHeavy');
  });
});

describe('DIG · DIG · TOPPA! (HPA-1267)', () => {
  // Each step pressed as the one before opens its window.
  function dug(r: Rig, theirs: Input = {}, steps = 3) {
    r.press(motion(DIG_KEYS, r.side), theirs);
    for (let i = 1; i < steps; i++) {
      r.next(DIG_CHAIN[i - 1], 'kick', theirs);
    }
  }

  it('hits for 12, 16 and 24 in three steps, each carrying her forward', () => {
    const r = rig(0, 150);
    const start = r.other.hp;
    const x = r.f.x;
    r.press(motion(DIG_KEYS));
    r.until(() => r.other.hp < start, 80);
    expect(start - r.other.hp).toBe(12);
    r.next(DIG_CHAIN[0], 'kick');
    const second = r.other.hp;
    r.until(() => r.other.hp < second, 80);
    expect(second - r.other.hp).toBe(16);
    expect(r.f.x).toBeGreaterThan(x + 20);
    expect(r.now()).toBe(DIG[1]);
    r.next(DIG_CHAIN[1], 'kick');
    const third = r.other.hp;
    r.until(() => r.other.hp < third, 80);
    expect(third - r.other.hp).toBe(24);
    r.until(() => r.now() === TOPPA_HIT, 5);
  });

  it('bores the floor out from under the opponent: planted, over a new hole of hers', () => {
    const r = rig(0, 120);
    expect(r.f.marks).toEqual([]);
    dug(r);
    r.until(() => r.other.action === 'planted', 120);
    r.idle(2);
    expect(r.f.marks).toHaveLength(1);
    // The hole is where he stands, both layers of it.
    expect(r.f.marks[0].x).toBe(r.other.x);
    const layers = r.match.effects.filter((e) => e.mark === r.f.marks[0]);
    expect(layers.map((e) => [e.clip, e.z]).sort()).toEqual([
      [HOLE, 50],
      [16012, 82],
    ]);
    expect(layers.every((e) => e.x === r.other.x)).toBe(true);
    // He stays planted a second and stands up again; the hole stays.
    const began = r.other.stunAt!;
    r.until(() => r.other.action !== 'planted', 200);
    // A second of ticks that run: the blow's 15-tick stop (a heavy hit's) is
    // not part of it, and comes on top.
    expect(r.match.ticks - began).toBe(LOOK_TICKS.planted + 15);
    expect(r.f.marks).toHaveLength(1);
  });

  it('counts as one of her two holes: a BORE and a TOPPA! hole, and a third closes the oldest', () => {
    const r = rig(0, 120);
    r.press([
      { crouch: true },
      {},
      { crouch: true },
      { crouch: true, punch: true },
    ]);
    r.until(() => r.f.marks.length === 1 && r.now() === 'idle', 120);
    const bored = r.f.marks[0];
    r.f.x = 700;
    r.other.x = 820;
    r.idle(40);
    dug(r);
    r.until(() => r.f.marks.length === 2, 120);
    expect(r.f.marks[0]).toBe(bored);
    expect(r.f.marks[1].x).toBe(r.other.x);
  });

  it('first hit lands free and knocks him out of the ground', () => {
    const r = rig(0, 120);
    dug(r);
    r.until(() => r.other.action === 'planted', 120);
    const hp = r.other.hp;
    // RYUKO holds back all the while, and still the first hit is no guard:
    // it lands, and he is out of the ground the tick after.
    const back = guard(r.side);
    r.until(() => r.now() === 'idle', 120, {}, back);
    expect(r.other.action).toBe('planted');
    r.tap('punch', back);
    r.until(() => r.other.hp < hp, 40, {}, back);
    r.until(() => r.other.action !== 'planted', 5, {}, back);
    expect(r.other.action).toBe('hit');
  });

  it('cannot plant him again within 3 s: the next TOPPA! hits and opens its hole, nothing more', () => {
    const r = rig(0, 120);
    dug(r);
    r.until(() => r.other.action === 'planted', 120);
    const began = r.other.stunAt!;
    r.until(() => r.other.action !== 'planted', 200);
    r.until(() => r.now() === 'idle', 120);
    // He stands where he was and she where she ended, nobody moved: the
    // second three steps land inside the 3 s.
    const hp = r.other.hp;
    dug(r);
    r.until(() => r.now() === TOPPA_HIT, 200);
    expect(r.match.ticks - began).toBeLessThan(STUN_COOLDOWN);
    r.idle(5);
    expect(hp - r.other.hp).toBe(12 + 16 + 24);
    expect(r.other.action).not.toBe('planted');
    // Her second hole opened all the same (hers are two).
    expect(r.f.marks).toHaveLength(2);
  });

  it('blocked, the three steps go on, and the third leaves her drill stuck and her open to a hit', () => {
    const r = rig(0, 150);
    const back = guard(r.side);
    r.press(motion(DIG_KEYS), back);
    r.next(DIG_CHAIN[0], 'kick', back);
    r.next(DIG_CHAIN[1], 'kick', back);
    r.until(() => r.now() === TOPPA_GUARDED, 80, {}, back);
    expect(r.f.marks).toEqual([]);
    expect(r.other.action).not.toBe('planted');
    // Open: the block slid him away and he is free again 28 ticks into her 60,
    // out of his punch's reach (286 px away, his reach 259). He walks in
    // and his punch lands while the drill is still stuck.
    const toward: Input = r.side ? { right: true } : { left: true };
    r.until(() => !/block|guard/i.test(String(playing(r.other))), 60);
    expect(r.f.age).toBe(28);
    expect(Math.abs(r.other.x - r.f.x)).toBeGreaterThan(259);
    const hp = r.f.hp;
    for (let t = 0; t < 12; t++) r.step({}, toward);
    expect(r.now()).toBe(TOPPA_GUARDED);
    expect(r.f.hp).toBe(hp);
    r.step({}, { punch: true });
    r.until(() => r.f.hp < hp, 20);
    expect(hp - r.f.hp).toBe(12);
    r.idle(1);
    expect(r.f.action).toBe('hit');
  });
});

describe('the planted state against her blows (HPA-1267)', () => {
  it('never plants a fighter in an authored form: SHUWA’s giant takes the blows and stays a giant', () => {
    const r = rig(0, 250, 'practice', 'shuwa');
    const form = formOf('shuwa')!;
    // A giant, as THREE MINUTES leaves him.
    enter(
      r.match,
      r.other,
      form.stance,
      animationDuration(form.stance, 'shuwa'),
    );
    Object.assign(r.other, { form: 0, clock: 100 });
    r.press(motion(DIG_KEYS));
    r.next(DIG_CHAIN[0], 'kick');
    r.next(DIG_CHAIN[1], 'kick');
    const third = r.other.hp;
    r.until(() => r.now() === TOPPA_HIT, 120);
    r.idle(LOOK_TICKS.planted + 30);
    // The blow lands (his giant body takes the damage of its own).
    expect(r.other.hp).toBeLessThan(third);
    expect([r.other.form, r.other.stunAt]).toEqual([0, null]);
    expect(r.other.action).not.toBe('planted');
    // Her hole opened all the same, under him.
    expect(r.f.marks).toHaveLength(1);
  });
});

describe('a planted fighter stays where he is (HPA-1267)', () => {
  // DIG · DIG · TOPPA!, until he is in the ground.
  function planted(r: Rig) {
    r.press(motion(DIG_KEYS, r.side));
    r.next(DIG_CHAIN[0], 'kick');
    r.next(DIG_CHAIN[1], 'kick');
    r.until(() => r.other.action === 'planted', 120);
  }

  it('walking into him moves only her: he is not pushed along the floor', () => {
    const r = rig(0, 120);
    planted(r);
    const at = r.other.x;
    r.until(() => r.now() === 'idle', 120);
    expect(r.other.action).toBe('planted');
    // She walks into him; nothing of her push reaches him.
    const from = r.f.x;
    for (let t = 0; t < 30 && r.other.action === 'planted'; t++) {
      r.step({ right: true });
      expect(r.other.x).toBe(at);
    }
    expect(r.other.action).toBe('planted');
    expect(r.f.x).toBeLessThan(at);
    expect(r.f.x).toBeGreaterThan(from - 1);
  });

  it('MOLE RUN up under him still lands its 18, and he is out of the ground', () => {
    const r = rig(0, 120);
    planted(r);
    const hole = r.other.x;
    expect(r.f.marks.map((m) => m.x)).toEqual([hole]);
    const hp = r.other.hp;
    r.until(() => r.now() === 'idle', 120);
    // The F key, at once: the one hole is the one he stands in.
    r.step({ iori: true });
    let came = 0;
    for (let t = 0; t < 70 && r.other.hp === hp; t++) {
      r.step();
      came = r.f.x;
    }
    expect(hp - r.other.hp).toBe(18);
    r.idle(2);
    expect(r.other.action).not.toBe('planted');
    expect(r.f.facing).toBe(1);
    // He is rooted, so the push of the two bodies moves her alone, the whole
    // of it: she stands 52.5 px behind the hole (TIE_BEHIND put her 6 behind)
    // as the blow lands, and it still reaches him; he is slid on from there.
    expect(hole - came).toBe(52.5);
    expect(r.other.x).toBeGreaterThan(hole);
    expect(r.other.x).toBeGreaterThan(r.f.x);
  });
});

// Every fighter in the game, the bosses, DoraEmon, the giants and the largest
// and smallest among them, TOPPA included: her real blows plant each of them
// (SHUWA's giant form is tested above: he never is).
describe('on every fighter (HPA-1267)', () => {
  const roster = Object.keys(CHARACTERS) as Who[];

  it('DIG · DIG · TOPPA! plants each, over a hole of hers, and the first hit takes him out', () => {
    const failed: string[] = [];
    for (const who of roster) {
      const r = rig(0, 120, 'practice', who);
      r.press(motion(DIG_KEYS, r.side));
      r.next(DIG_CHAIN[0], 'kick');
      r.next(DIG_CHAIN[1], 'kick');
      r.until(() => r.other.action === 'planted' || r.now() === 'idle', 160);
      if (r.other.action !== 'planted' || r.f.marks.length !== 1)
        failed.push(who);
      else {
        r.until(() => r.now() === 'idle', 120);
        const hp = r.other.hp;
        r.tap('punch');
        r.until(() => r.other.hp < hp, 40);
        r.idle(2);
        if (r.other.action === 'planted') failed.push(`${who} (stays)`);
      }
    }
    expect(failed).toEqual([]);
  });

  it('SCREW-IN plants each', () => {
    const failed: string[] = [];
    for (const who of roster) {
      const r = rig(0, 60, 'practice', who);
      const hp = r.other.hp;
      r.step({ throw: true });
      r.step({});
      for (let t = 0; t < 150 && r.other.action !== 'planted'; t++) r.step();
      if (r.other.action !== 'planted' || hp - r.other.hp !== 20)
        failed.push(who);
    }
    expect(failed).toEqual([]);
  });
});

describe('SCREW-IN (HPA-1267)', () => {
  it('plants the opponent, for 20 damage', () => {
    const r = rig(0, 60);
    const hp = r.other.hp;
    r.step({ throw: true });
    r.step({});
    r.until(() => r.other.action === 'planted', 150);
    expect(hp - r.other.hp).toBe(20);
    expect(r.other.y).toBe(0);
    expect(r.other.stunAt).not.toBeNull();
  });

  it('a lethal throw is a KO and plants nobody: the blow lands before the plant', () => {
    const r = rig(0, 60);
    // Low enough that the throw's 20 (less what a low life cuts) takes it all.
    r.other.hp = 3;
    r.step({ throw: true });
    r.step({});
    r.until(() => r.other.hp === 0, 150);
    r.idle(5);
    expect(r.other.action).not.toBe('planted');
    expect(r.other.stunAt).toBeNull();
  });

  it('cannot plant him again within 3 s: the second only hurts', () => {
    const r = rig(0, 60);
    r.step({ throw: true });
    r.step({});
    r.until(() => r.other.action === 'planted', 150);
    const first = r.other.stunAt!;
    r.until(() => r.other.action !== 'planted', 200);
    r.until(() => r.now() === 'idle', 120);
    const hp = r.other.hp;
    r.step({ throw: true });
    r.step({});
    r.until(() => r.other.hp < hp, 150);
    expect(hp - r.other.hp).toBe(20);
    r.idle(100);
    expect(r.match.ticks - first).toBeLessThan(STUN_COOLDOWN);
    expect(r.other.action).not.toBe('planted');
  });
});

describe('on the other side of the screen (HPA-1267)', () => {
  it('plays as it does on the left: DRILL, then DIG · DIG · TOPPA! plants him', () => {
    const r = rig(1, 120);
    drilled(r);
    expect(r.f.facing).toBe(-1);
    expect(r.bits()).toHaveLength(1);
    r.until(() => r.now() === 'idle', 120);
    r.until(() => r.f.charge === null, 400);
    r.until(() => r.now() === 'idle', 120);
    r.other.x = r.f.x - 120;
    r.idle(10);
    r.press(motion(DIG_KEYS, r.side));
    r.next(DIG_CHAIN[0], 'kick');
    r.next(DIG_CHAIN[1], 'kick');
    r.until(() => r.other.action === 'planted', 120);
    expect(r.f.marks).toHaveLength(1);
  });
});
