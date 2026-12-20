import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Script } from '../animations';
import { CHARACTERS, guardWalkOf, lifeOf } from '../characters';
import { KEYS } from '../commands';
import type { GuardWalk, Who } from '../characters';
import { Match } from '../match';
import { HIT_RESPONSES } from '../matchReactions';
import type { Input, ScriptBox } from '../matchTypes';
import { SOURCE_VELOCITY_SCALE } from '../matchWorld';
import { enter, made, playing, scriptsOf } from '../testing';
import {
  guardWalkRaise,
  guardWalkSlot,
  guardWalkStep,
  guardWalkUp,
} from './guardwalk';

// HPA-1009: the guard that walks (rules/guardwalk.ts), played through tiny
// moves that only these tests give KIKI and RYUKO, so the rule is checked on its
// own, for any fighter, with nothing of DELTA's LANCE WALL in it. The rule reads
// the fighter's `guardWalk` data (spec.json), which these tests write for them.
// DELTA's own is in delta.test.ts.
const RAISE = 99030; // 20 ticks, then the guard is up
const STANCE = 99031; // up, standing: loops
const WALK = 99032; // up, walking forward at 100: loops
const DROP = 99033; // 10 ticks
const HIGH = 99034; // a strike that reaches wherever the opponent stands, with chip (kind 4)
const LOW = 99035; // the same, low
const GRAB = 99036; // a grab: a hit whichever way the victim guards
const SWEEP = 99037; // a sweep, low, whose standing guard answers with a hit (ZOMA's 189)
const SCRIPTS = [RAISE, STANCE, WALK, DROP, HIGH, LOW, GRAB, SWEEP];
const SPEED = 100;
const WALL: GuardWalk = {
  key: 'ex',
  raise: RAISE,
  stance: STANCE,
  walk: WALK,
  drop: DROP,
};
const WHOSE: Who[] = ['kiki', 'ryuko'];
const DAMAGE = 40;
// The six responses (op 0x17) of a strike a guard stops, of a sweep whose
// standing guard is a hit and whose crouching guard is not, and of a grab.
const GUARDED = [1, 1, 2, 22, 23, 2];
const SWEPT = [7, 7, 7, 7, 26, 7];
const GRABBED = [30, 30, 30, 30, 30, 30];
const BOX = { kind: 7 } as ScriptBox;

// A motion event setting the walk speed, as the exporter writes it.
const motion = (vx = 0) => ({
  t: 0,
  op: 'motion',
  flags: 0,
  vx,
  vy: 0,
  ax: 0,
  ay: 0,
});

const hit = (ids: number[], y: number) => [
  { t: 0, op: 'responses', ids },
  {
    t: 0,
    op: 'box',
    slot: 0,
    x: -50,
    y,
    w: 900,
    h: 20,
    kind: 7,
    damage: DAMAGE,
  },
];

// The owner has a body to strike, whatever it plays.
const standing = (script: Script): Script => {
  for (const frame of script.frames)
    frame.body = [{ x: -20, y: -100, w: 40, h: 100, kind: 3, taken: 100 }];
  return script;
};

beforeAll(() => {
  for (const who of WHOSE) {
    const data = scriptsOf(who);
    data[RAISE] = standing(made(who, [20], [motion()]));
    data[STANCE] = standing(made(who, [4, 4], [motion()], 0));
    data[WALK] = standing(made(who, [4, 4], [motion(SPEED)], 0));
    data[DROP] = standing(made(who, [10], [motion()]));
    data[HIGH] = made(who, [30], hit(GUARDED, -100));
    data[LOW] = made(who, [30], hit(GUARDED, -10));
    data[GRAB] = made(who, [30], hit(GRABBED, -100));
    data[SWEEP] = made(who, [30], hit(SWEPT, -10));
    (CHARACTERS[who] as { guardWalk?: GuardWalk }).guardWalk = WALL;
  }
});

afterAll(() => {
  // The test files share one module graph (isolate is off).
  for (const who of WHOSE) {
    for (const key of SCRIPTS) delete scriptsOf(who)[key];
    delete (CHARACTERS[who] as { guardWalk?: GuardWalk }).guardWalk;
  }
});

// KIKI (the guard's owner, who has no key of her own on `ex`) on the left facing
// RYUKO, 300 px from her, both past the intro. `up` raises the guard and lets it come up with the key held.
function duel() {
  const match = new Match('practice', false, 3, ['kiki', 'ryuko']);
  while (match.roundTicks <= match.fightTick) match.step({}, {});
  const [f, other] = match.fighters;
  other.x = f.x + 300 * 1.5;
  const step = (mine: Input = { ex: true }, theirs: Input = {}) =>
    match.step(mine, theirs);
  // Plays `ticks` with `mine` pressed each, and what the owner played each.
  const run = (ticks: number, mine: Input = { ex: true }) =>
    Array.from({ length: ticks }, () => {
      step(mine);
      return playing(f);
    });
  const up = () => {
    enter(match, f, RAISE);
    run(21);
  };
  // The opponent strikes with `key` (it stands on the left of the owner when
  // `behind`, and faces right: a strike from behind).
  const strike = (key: number, behind = false) => {
    if (behind) {
      other.x = f.x - 300 * 1.5;
      other.facing = 1;
    }
    enter(match, other, key);
  };
  return { match, f, other, step, run, up, strike };
}

describe('the guard that walks (HPA-1009)', () => {
  it("reads a fighter's guardWalk, and one without it never guards or walks by it", () => {
    expect(guardWalkOf('kiki')).toEqual(WALL);
    expect(guardWalkOf('zoma')).toBeUndefined();
    const { match, f, step } = duel();
    const guard = (CHARACTERS.kiki as { guardWalk?: GuardWalk }).guardWalk;
    delete (CHARACTERS.kiki as { guardWalk?: GuardWalk }).guardWalk;
    try {
      enter(match, f, RAISE);
      for (let t = 0; t < 40; t++) step();
      expect(playing(f)).not.toBe(STANCE);
      expect(guardWalkUp(f)).toBe(false);
      expect(guardWalkStep(match, f, { ex: true })).toBeUndefined();
    } finally {
      (CHARACTERS.kiki as { guardWalk?: GuardWalk }).guardWalk = guard;
    }
  });

  it('gives the raise back to a rule that took the guard from him, only while its key is held and he has one', () => {
    const { f } = duel();
    expect(guardWalkRaise(f, { ex: true })).toBe(RAISE);
    expect(guardWalkRaise(f, { ex: true, right: true })).toBe(RAISE);
    expect(guardWalkRaise(f, {})).toBeUndefined();
    expect(guardWalkRaise(f, { right: true, punch: true })).toBeUndefined();
    const guard = (CHARACTERS.kiki as { guardWalk?: GuardWalk }).guardWalk;
    delete (CHARACTERS.kiki as { guardWalk?: GuardWalk }).guardWalk;
    try {
      expect(guardWalkRaise(f, { ex: true })).toBeUndefined();
    } finally {
      (CHARACTERS.kiki as { guardWalk?: GuardWalk }).guardWalk = guard;
    }
  });

  // HPA-1011: a CPU presses no key, its step writes the key's command (cpu.ts).
  // RYUKO's `ex` key is entry 15; KIKI has no key of her own on it. The two
  // functions are read directly with the CPU's input: in a match only
  // `guardWalkStep` meets it, the riposte's give-back (`memoryWall`) running
  // before a CPU's step is read.
  it("counts a CPU's command of the key's entry as the key held in guardWalkRaise and guardWalkStep: raises, keeps it up and drops without it", () => {
    const match = new Match('practice', false, 3, ['ryuko', 'kiki']);
    while (match.roundTicks <= match.fightTick) match.step({}, {});
    const [f, other] = match.fighters;
    other.x = f.x + 300 * 1.5;
    const command = KEYS.ryuko.find(([control]) => control === 'ex')![1];
    expect(command).toBe(15);
    expect(guardWalkRaise(f, { command })).toBe(RAISE);
    expect(guardWalkRaise(f, { command, right: true })).toBe(RAISE);
    // Another command holds nothing, and a fighter without the key's command
    // is held by the key alone.
    expect(guardWalkRaise(f, { command: command + 1 })).toBeUndefined();
    expect(guardWalkRaise(other, { command })).toBeUndefined();
    expect(guardWalkRaise(other, { ex: true })).toBe(RAISE);
    // Up, a step that writes the command stands, walks with forward and drops
    // without it, as the key would.
    enter(match, f, RAISE);
    for (let t = 0; t < 21; t++) match.step({ ex: true }, {});
    expect(guardWalkUp(f)).toBe(true);
    expect(guardWalkStep(match, f, { command })).toBeUndefined();
    expect(guardWalkStep(match, f, { command, right: true })).toBe(WALK);
    expect(guardWalkStep(match, f, { command: command + 1 })).toBe(DROP);
    expect(guardWalkStep(match, f, {})).toBe(DROP);
    // A CPU's forward is toward its opponent and the guard never turns, so a
    // step that holds back (she crossed over) holds no guard: it drops, and
    // `guardWalkRaise` gives none. A key is a key whichever way it is held.
    expect(guardWalkStep(match, f, { command, left: true })).toBe(DROP);
    expect(guardWalkRaise(f, { command, left: true })).toBeUndefined();
    expect(guardWalkStep(match, f, { ex: true, left: true })).toBeUndefined();
    // Facing left, back is the right.
    f.facing = -1;
    expect(guardWalkStep(match, f, { command, right: true })).toBe(DROP);
    expect(guardWalkStep(match, f, { command, left: true })).toBe(WALK);
  });

  it('raises for its own 20 ticks, then stands up while the key is held; it is up only in the stance', () => {
    const { match, f } = duel();
    enter(match, f, RAISE);
    const seen = Array.from({ length: 25 }, () => {
      match.step({ ex: true }, {});
      return [playing(f), guardWalkUp(f)];
    });
    expect(seen.slice(0, 19).every(([key, up]) => key === RAISE && !up)).toBe(
      true,
    );
    expect(seen.slice(20).every(([key, up]) => key === STANCE && up)).toBe(
      true,
    );
  });

  it('lets the raise play out when the key is let go early, then drops, and ends in neutral', () => {
    const { match, f } = duel();
    enter(match, f, RAISE);
    const seen = Array.from({ length: 40 }, () => {
      match.step({}, {});
      return playing(f);
    });
    expect(seen.slice(0, 19).every((key) => key === RAISE)).toBe(true);
    expect(seen.slice(21, 29).every((key) => key === DROP)).toBe(true);
    expect(seen[39]).toBe('idle');
    expect(seen).not.toContain(STANCE);
  });

  it('drops the tick the key is let go once it is up, and when the round is decided', () => {
    const { up, run } = duel();
    up();
    expect(run(5)).toEqual(Array(5).fill(STANCE));
    expect(run(1, {})[0]).toBe(DROP);
    // A decided round drops it whatever is held.
    const second = duel();
    second.up();
    expect(guardWalkStep({ winner: 'one' }, second.f, { ex: true })).toBe(DROP);
  });

  it('walks forward at its own speed while forward is held and stands otherwise; back, up and the attack keys do nothing', () => {
    const { f, up, run } = duel();
    up();
    const x = f.x;
    expect(run(8, { ex: true, right: true })).toEqual(Array(8).fill(WALK));
    expect(f.x - x).toBeCloseTo(8 * SPEED * SOURCE_VELOCITY_SCALE, 3);
    expect(run(3)).toEqual(Array(3).fill(STANCE));
    const there = f.x;
    for (const input of [
      { ex: true, left: true },
      { ex: true, jump: true },
      { ex: true, crouch: true },
      { ex: true, punch: true },
      { ex: true, kick: true },
    ] as Input[])
      expect(run(6, input)).toEqual(Array(6).fill(STANCE));
    expect(f.x).toBe(there);
  });

  it('keeps the way it faces when the opponent crosses over it', () => {
    const { f, other, up, run } = duel();
    up();
    other.x = f.x - 200;
    expect(run(10)).toEqual(Array(10).fill(STANCE));
    expect(f.facing).toBe(1);
  });

  it("holds a strike from the front at any height: no reaction, only the striker's chip, the striker stopped", () => {
    const chip = Math.max(
      1,
      Math.trunc((DAMAGE * CHARACTERS.ryuko.chip) / 100),
    );
    for (const key of [HIGH, LOW, SWEEP]) {
      const { f, other, up, run, strike } = duel();
      up();
      strike(key);
      expect(run(10)).toEqual(Array(10).fill(STANCE));
      expect(lifeOf('kiki') - f.hp).toBe(chip);
      expect(f.struck).toBe(0);
      expect(f.facing).toBe(1);
      expect(other.hitStop).toBeGreaterThan(0);
    }
    // Crouching or in a stance it is the same guard.
    const { f, up, run, strike } = duel();
    up();
    strike(LOW);
    expect(run(10, { ex: true, crouch: true })).toEqual(Array(10).fill(STANCE));
    expect(lifeOf('kiki') - f.hp).toBe(chip);
  });

  it("answers with the standing guard's response, or the crouching guard's where the standing one is a hit; a grab is a hit either way", () => {
    expect(HIT_RESPONSES.has(SWEPT[3])).toBe(true);
    expect(HIT_RESPONSES.has(SWEPT[4])).toBe(false);
    const { f, other, up } = duel();
    up();
    const slot = (responses: number[], kind = 7) =>
      guardWalkSlot(f, other.x, { kind } as ScriptBox, responses);
    expect(slot(GUARDED)).toBe(3);
    expect(slot(SWEPT)).toBe(4);
    expect(slot(GRABBED)).toBe(3);
    // A box that cannot be guarded (kind 0x40) is not held; nor one from behind.
    expect(slot(GUARDED, 0x40)).toBeUndefined();
    expect(guardWalkSlot(f, f.x - 100, BOX, GUARDED)).toBeUndefined();
  });

  it('holds a strike whose origin is at exactly its place, facing either way: only one from behind gets through', () => {
    const { f, up } = duel();
    up();
    for (const facing of [1, -1] as const) {
      f.facing = facing;
      expect(guardWalkSlot(f, f.x, BOX, GUARDED), `${facing}`).toBe(3);
      expect(guardWalkSlot(f, f.x + facing, BOX, GUARDED), `${facing}`).toBe(3);
      expect(
        guardWalkSlot(f, f.x - facing, BOX, GUARDED),
        `${facing}`,
      ).toBeUndefined();
    }
  });

  it('holds while it walks, and is not a guard while it is raised or dropped', () => {
    const walking = duel();
    walking.up();
    walking.run(4, { ex: true, right: true });
    walking.strike(HIGH);
    expect(walking.run(10, { ex: true, right: true })).toEqual(
      Array(10).fill(WALK),
    );
    expect(lifeOf('kiki') - walking.f.hp).toBeGreaterThan(0);
    expect(walking.f.struck).toBe(0);
    // Raised, the same strike hits.
    const raised = duel();
    enter(raised.match, raised.f, RAISE);
    raised.strike(HIGH);
    raised.run(6);
    expect(raised.f.action).not.toBe('script');
    expect(raised.f.struck).toBe(1);
    // Dropped, too.
    const dropped = duel();
    dropped.up();
    dropped.run(1, {});
    dropped.strike(HIGH);
    dropped.run(4, {});
    expect(dropped.f.struck).toBe(1);
  });

  it('lets a grab through, and a strike from behind', () => {
    const grabbed = duel();
    grabbed.up();
    grabbed.strike(GRAB);
    grabbed.run(10);
    expect(playing(grabbed.f)).not.toBe(STANCE);
    expect(grabbed.f.struck).toBeGreaterThan(0);
    expect(guardWalkUp(grabbed.f)).toBe(false);
    const behind = duel();
    behind.up();
    behind.strike(HIGH, true);
    expect(
      guardWalkSlot(behind.f, behind.other.x, BOX, GUARDED),
    ).toBeUndefined();
    expect(guardWalkSlot(behind.f, behind.f.x + 100, BOX, GUARDED)).toBe(3);
    behind.run(10);
    expect(playing(behind.f)).not.toBe(STANCE);
    expect(behind.f.struck).toBeGreaterThan(0);
  });

  it('is over once a hit gets through: the key must be pressed again', () => {
    const { f, up, run, strike } = duel();
    up();
    strike(GRAB);
    run(80);
    expect(playing(f)).toBe('idle');
    expect(guardWalkUp(f)).toBe(false);
    run(10);
    expect(playing(f)).toBe('idle');
  });
});
