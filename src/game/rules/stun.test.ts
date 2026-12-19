import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { animationDuration, animationFrame, isBlank } from '../animations';
import { CHARACTERS, formOf } from '../characters';
import type { Who } from '../characters';
import { fighterPose } from '../matchActors';
import { Match } from '../match';
import type { Fighter, Input } from '../matchTypes';
import { enter, made, playing, scriptsOf } from '../testing';
import {
  dazedStars,
  LOOK_TICKS,
  plantedSink,
  rooted,
  SINK,
  STUN_COOLDOWN,
  stunnable,
  stunned,
} from './stun';

// HPA-1267, HPA-1010: the stun (rules/stun.ts), played through tiny moves that
// only these tests give RYUKO, so the rule is checked on its own, for any
// fighter, with nothing of TOPPA's or DELTA's in it. Each move is what a
// fighter's moves.json writes: `plant` plants the opponent the move met and
// `daze` dazes it, the two looks of the one rule; the hits are boxes wide enough
// to reach wherever the opponent stands.
const PLANT = 99020; // plants the opponent for the rule's own second
const PLANT_LONG = 99021; // plants for 160 ticks
const HURT = 99022; // a light hit
const SMASH = 99023; // a hit that launches
const DAZE = 99024; // dazes the opponent for the rule's own 1.2 s, no stars
const DAZE_LONG = 99025; // dazes for 160 ticks, under the stars 17154
const HOLD_DAZE = 99026; // a hit whose handler holds it (op 0x07), then dazes it: no apply between
const HOLD_PLANT = 99027; // a hit, op 0x07's hold on it, then the plant
const HOLD_DAZE_AFTER = 99030; // HOLD_DAZE's hit handler
const DAZE_400 = 99028; // dazes for 400 ticks
const DAZE_AGAIN = 99029; // dazes for 120 ticks
const SCRIPTS = [
  PLANT,
  PLANT_LONG,
  HURT,
  SMASH,
  DAZE,
  DAZE_LONG,
  HOLD_DAZE,
  HOLD_PLANT,
  HOLD_DAZE_AFTER,
  DAZE_400,
  DAZE_AGAIN,
];
const PLANT_TICKS = LOOK_TICKS.planted;
const PLANT_COOLDOWN = STUN_COOLDOWN;
const DAZE_TICKS = LOOK_TICKS.dazed;

const hit = (ids: number[]) => [
  { t: 0, op: 'responses', ids },
  {
    t: 0,
    op: 'box',
    slot: 0,
    x: -50,
    y: -200,
    w: 900,
    h: 400,
    kind: 3,
    damage: 10,
  },
];

beforeAll(() => {
  const data = scriptsOf('ryuko');
  data[PLANT] = made('ryuko', [5], [{ t: 0, op: 'plant', ticks: 0 }]);
  data[PLANT_LONG] = made('ryuko', [5], [{ t: 0, op: 'plant', ticks: 160 }]);
  data[HURT] = made('ryuko', [10], hit([1, 1, 2, 22, 23, 2]));
  data[SMASH] = made('ryuko', [10], hit([19, 19, 17, 25, 26, 17]));
  data[DAZE] = made('ryuko', [5], [{ t: 0, op: 'daze', ticks: 0, stars: 0 }]);
  data[DAZE_LONG] = made(
    'ryuko',
    [5],
    [{ t: 0, op: 'daze', ticks: 160, stars: 17154 }],
  );
  data[DAZE_400] = made(
    'ryuko',
    [5],
    [{ t: 0, op: 'daze', ticks: 400, stars: 0 }],
  );
  data[DAZE_AGAIN] = made(
    'ryuko',
    [5],
    [{ t: 0, op: 'daze', ticks: 120, stars: 0 }],
  );
  // A hit, op 0x07's hold on whoever it hit (a stop for good, no reaction to
  // end it), then the stun, with no op 0x14 apply between. A daze stuns whom
  // his boxes landed on in the last hit test (Fighter.reached), so the daze
  // comes in the hit handler, the first tick after the hit.
  data[HOLD_PLANT] = made(
    'ryuko',
    [8, 200],
    [
      ...hit([1, 1, 2, 22, 23, 2]),
      { t: 8, op: 'hold', flags: 0, pose: 0, x: 60, y: 0 },
      { t: 9, op: 'plant', ticks: 0 },
    ],
  );
  data[HOLD_DAZE] = made(
    'ryuko',
    [200],
    [
      ...hit([1, 1, 2, 22, 23, 2]),
      { t: 0, op: 'handler', slot: 2, action: HOLD_DAZE_AFTER, offset: 0 },
    ],
  );
  data[HOLD_DAZE_AFTER] = made(
    'ryuko',
    [200],
    [
      { t: 0, op: 'hold', flags: 0, pose: 0, x: 60, y: 0 },
      { t: 0, op: 'daze', ticks: 0, stars: 0 },
    ],
  );
});

afterAll(() => {
  // The test files share one module graph (isolate is off).
  for (const key of SCRIPTS) delete scriptsOf('ryuko')[key];
});

// RYUKO (the owner) on the left facing `who`, who stands 400 px from it, in
// practice with both past the intro.
function duel(who: Who = 'kiki') {
  const match = new Match('practice', false, 3, ['ryuko', who]);
  while (match.roundTicks <= match.fightTick) match.step({}, {});
  const [f, other] = match.fighters;
  other.x = f.x + 400;
  const step = (mine: Input = {}, theirs: Input = {}) =>
    match.step(mine, theirs);
  const idle = (ticks: number) => {
    for (let t = 0; t < ticks; t++) step();
  };
  // Plays `key` as its owner does: entered, and its records run. A `daze`
  // stuns the fighters his boxes landed on in the last hit test; the moves
  // here have no box, so the other fighter is the one they landed on.
  const play = (key: number, who: Fighter = f) => {
    who.reached = match.fighters.filter((o) => o !== who);
    return enter(match, who, key);
  };
  return { match, f, other, step, idle, play };
}

const BLOCKS = /block|guard/i;

describe('the planted look (HPA-1267)', () => {
  it('is a second and no more: planted at once, and standing again after 100 ticks', () => {
    expect([PLANT_TICKS, PLANT_COOLDOWN, SINK]).toEqual([100, 300, 0.5]);
    const { match, other, step, play } = duel();
    expect([other.action, other.stunAt]).toEqual(['idle', null]);
    play(PLANT);
    expect(other.action).toBe('planted');
    expect(other.stunAt).toBe(match.ticks);
    expect(other.stunStars).toBeNull();
    for (let t = 1; t < PLANT_TICKS; t++) step();
    expect(other.action).toBe('planted');
    step();
    expect(other.action).toBe('idle');
    // The move may ask for a longer one: SPIRAL ON's 1.6 s.
    play(PLANT_LONG);
    expect(other.action).toBe('idle');
  });

  it('cannot move or guard: no input does anything', () => {
    const { match, other, step, play } = duel();
    play(PLANT);
    const at = other.x;
    const objects = match.effects.length;
    // Every key at once, back held: walk, guard, jump, crouch, a move.
    for (let t = 0; t < 60; t++)
      step(
        {},
        {
          right: true,
          left: t % 2 === 0,
          jump: true,
          crouch: t % 3 === 0,
          guard: true,
          punch: true,
          kick: true,
        },
      );
    expect(other.action).toBe('planted');
    expect([other.x, other.y]).toEqual([at, 0]);
    expect(match.effects).toHaveLength(objects);
  });

  it('shows its own standing hit drawing, held', () => {
    const { match, other, play, idle } = duel();
    play(PLANT);
    const shown = fighterPose(other);
    const hit = animationFrame('hit', 0, other.who);
    expect(shown.image).toBe(hit.image);
    idle(50);
    expect(fighterPose(other).image).toBe(shown.image);
    // No sound or record of the reaction's plays with it.
    expect(match.sounds).toEqual([]);
  });

  it('lets the first hit land free: no guard, whatever the victim holds', () => {
    // The control: not planted, holding back, the same hit is guarded.
    const free = duel();
    const before = free.other.hp;
    free.play(HURT);
    free.step({}, { right: true });
    free.step({}, { right: true });
    expect(playing(free.other)).toMatch(BLOCKS);
    expect(free.other.hp).toBeGreaterThanOrEqual(before - 1);

    const { other, step, play } = duel();
    play(PLANT);
    step();
    const hp = other.hp;
    play(HURT);
    for (let t = 0; t < 3; t++) step({}, { right: true });
    expect(other.hp).toBeLessThan(hp);
    expect(playing(other)).not.toMatch(BLOCKS);
    // The hit took it out of the ground: its own reaction plays.
    expect(other.action).not.toBe('planted');
    expect(['hit', 'hitHeavy']).toContain(other.action);
  });

  it('ends at once in a launch', () => {
    const { other, step, play } = duel();
    play(PLANT);
    step();
    play(SMASH);
    for (let t = 0; t < 4; t++) step();
    expect(other.action).not.toBe('planted');
    for (let t = 0; t < 60 && other.y === 0; t++) step();
    expect(other.y).toBeLessThan(0);
  });

  it('is refused a second time within 3 s of when it began', () => {
    const { other, idle, play } = duel();
    play(PLANT);
    idle(PLANT_TICKS);
    expect(other.action).toBe('idle');
    // Out of the ground, still inside the three seconds.
    play(PLANT);
    expect(other.action).toBe('idle');
    idle(PLANT_COOLDOWN - PLANT_TICKS - 2);
    play(PLANT);
    expect(other.action).toBe('idle');
    // Three seconds from when the first began.
    idle(2);
    play(PLANT);
    expect(other.action).toBe('planted');
  });

  it('is refused a fighter another’s hold has, and not one the stunner’s own throw holds (SCREW-IN)', () => {
    const { match, f, other, play } = duel();
    other.y = 3;
    other.hitStop = -1;
    // Held by a third fighter: its holder places him, and the plant would put
    // him on the floor out of the hold.
    other.held = { pose: 0, flags: 0, x: 0, y: 0, holder: other };
    expect(stunnable(match, other, f)).toBe(false);
    expect(stunnable(match, other)).toBe(false);
    play(PLANT);
    expect([other.action, other.y, other.stunAt]).toEqual(['idle', 3, null]);
    // Held by the stunner's own throw, he is planted at its end.
    other.held = { pose: 0, flags: 0, x: 0, y: 0, holder: f };
    expect(stunnable(match, other, f)).toBe(true);
    // Freed, he is planted like anyone.
    other.held = null;
    other.hitStop = 0;
    expect(stunnable(match, other, f)).toBe(true);
  });

  it('is refused one in the air, one lying down and one with no life', () => {
    const air = duel();
    air.other.y = -100;
    air.other.vy = -5;
    air.play(PLANT);
    expect(air.other.action).toBe('idle');
    const down = duel();
    down.play(SMASH);
    for (let t = 0; t < 200 && down.other.action !== 'knockdown'; t++)
      down.step();
    expect(down.other.action).toBe('knockdown');
    expect(stunnable(down.match, down.other)).toBe(false);
    down.play(PLANT);
    expect(down.other.action).toBe('knockdown');
    const dead = duel();
    dead.other.hp = 0;
    dead.play(PLANT);
    expect(dead.other.action).toBe('idle');
  });

  it.each([
    ['planted', PLANT],
    ['dazed', DAZE],
  ])(
    'is refused one nothing can hit, the phase rule’s safety: a blow that took him to the mark has made him so before its own stun, which would only spend the lock-out (%s)',
    (_, key) => {
      const { match, other, idle, play } = duel();
      other.phase = {
        due: true,
        safe: true,
        on: false,
        age: 0,
        fade: 0,
        wait: 0,
        table: null,
      };
      expect(stunnable(match, other)).toBe(false);
      play(key);
      idle(5);
      expect([other.action, other.stunAt]).toEqual(['idle', null]);
      // The move over, he is no longer safe, and the stun finds him as any.
      other.phase.safe = false;
      expect(stunnable(match, other)).toBe(true);
      play(key);
      expect(other.action).toBe(key === PLANT ? 'planted' : 'dazed');
      expect(other.stunAt).not.toBeNull();
    },
  );

  it('is planted at rest a few px below the floor, where some holds and rushes leave a fighter, and put on it', () => {
    const { match, other, play } = duel();
    other.y = 3;
    expect(stunnable(match, other)).toBe(true);
    play(PLANT);
    expect([other.action, other.y]).toEqual(['planted', 0]);
  });

  it('is refused a fighter in an authored form: SHUWA’s giant stays a giant', () => {
    const { match, other, idle, play } = duel('shuwa');
    // The blow lands as it does on anyone; he is not put in the floor.
    const form = formOf('shuwa')!;
    enter(match, other, form.stance, animationDuration(form.stance, 'shuwa'));
    Object.assign(other, { form: 0, clock: 100 });
    expect(stunnable(match, other)).toBe(false);
    play(PLANT);
    expect([other.form, other.action, other.stunAt]).toEqual([
      0,
      'script',
      null,
    ]);
    idle(PLANT_TICKS + 20);
    expect([other.form, other.stunAt]).toEqual([0, null]);
    // Out of the form, in his own body, he is planted like anyone.
    other.form = null;
    other.action = 'idle';
    expect(stunnable(match, other)).toBe(true);
  });

  it('cannot be pushed along the floor: the other fighter takes the whole push', () => {
    // Two fighters 30 px apart, their push boxes overlapping, for one tick:
    // `planter` (0 or 1) plants the other first, then both stand out the move.
    const squeezed = (planter?: 0 | 1) => {
      const d = duel('ryuko');
      if (planter !== undefined) {
        d.play(PLANT, d.match.fighters[planter]);
        d.idle(10);
      }
      d.f.x = 600;
      d.other.x = 630;
      d.step();
      return [d.f.x - 600, d.other.x - 630];
    };
    // Free, each is moved a share of the overlap, away from the other.
    const free = squeezed();
    expect(free[0]).toBeLessThan(0);
    expect(free[1]).toBe(-free[0]);
    // Planted, it stays where it is and the other takes both shares.
    expect(squeezed(0)).toEqual([2 * free[0], 0]);
    expect(squeezed(1)).toEqual([0, -2 * free[0]]);
    expect(rooted(duel('ryuko').other)).toBe(false);
  });

  it('is its victim’s own: the one who plants is not planted', () => {
    const { f, other, play } = duel();
    play(PLANT);
    expect([f.action, f.stunAt]).toEqual(['script', null]);
    expect(other.stunAt).not.toBeNull();
  });

  it('sinks the drawing to the waist and only while planted', () => {
    const { f, other, play } = duel();
    expect(plantedSink(other, 200)).toBe(0);
    play(PLANT);
    expect(plantedSink(other, 200)).toBe(100);
    expect(plantedSink(other, 51)).toBe(Math.round(51 * SINK));
    expect(plantedSink(f, 200)).toBe(0);
  });
});

// Every fighter in the game, bosses, DoraEmon, the largest and the smallest
// among them, is planted, waits it out, takes a hit and a launch out of it and
// is refused a second plant inside 3 s: the drawing is always one that shows.
describe('the planted look on every fighter (HPA-1267)', () => {
  const roster = Object.keys(CHARACTERS) as Who[];

  it('has a standing hit drawing to show for each of them', () => {
    for (const who of roster) {
      const pose = animationFrame('planted', 0, who);
      expect(isBlank(pose, who), who).toBe(false);
      expect(pose.width, who).toBeGreaterThan(0);
      expect(plantedSink({ action: 'planted' } as Fighter, pose.height)).toBe(
        Math.round(pose.height * SINK),
      );
    }
  });

  it('plants, waits out, is hit out, is launched out and is refused again', () => {
    for (const who of roster) {
      const wait = duel(who);
      wait.play(PLANT);
      expect(wait.other.action, who).toBe('planted');
      for (let t = 1; t < PLANT_TICKS; t++) {
        wait.step();
        expect(fighterPose(wait.other).width, who).toBeGreaterThan(0);
      }
      expect(wait.other.action, who).toBe('planted');
      wait.step();
      expect(wait.other.action, who).toBe('idle');
      // Inside 3 s, no plant; at 3 s, one.
      wait.idle(PLANT_COOLDOWN - PLANT_TICKS - 2);
      wait.play(PLANT);
      expect(wait.other.action, who).toBe('idle');
      wait.idle(2);
      wait.play(PLANT);
      expect(wait.other.action, who).toBe('planted');

      for (const [key, launched] of [
        [HURT, false],
        [SMASH, true],
      ] as const) {
        const out = duel(who);
        out.play(PLANT);
        out.step();
        const hp = out.other.hp;
        out.play(key);
        for (let t = 0; t < 6; t++) out.step();
        expect(out.other.action, `${who} ${key}`).not.toBe('planted');
        expect(out.other.hp, `${who} ${key}`).toBeLessThan(hp);
        if (launched)
          for (let t = 0; t < 60 && out.other.y === 0; t++) out.step();
        for (let t = 0; t < 300; t++) out.step();
        expect(out.match.fighters[1].action, who).not.toBe('planted');
      }
    }
  });
});

// The same rule's other look (HPA-1010): the dazed fighter, which DELTA's burst
// makes, and which every fighter must take.
describe('the dazed look (HPA-1010)', () => {
  it('is 1.2 s and no more: dazed at once, and standing again after 120 ticks', () => {
    expect(DAZE_TICKS).toBe(120);
    const { match, other, step, play } = duel();
    play(DAZE);
    expect([other.action, other.stunAt]).toEqual(['dazed', match.ticks]);
    expect(stunned(other)).toBe(true);
    for (let t = 1; t < DAZE_TICKS; t++) step();
    expect(other.action).toBe('dazed');
    step();
    expect(other.action).toBe('idle');
  });

  it('takes the move’s own time, and the stars the move names', () => {
    const { other, step, play } = duel();
    play(DAZE_LONG);
    expect(other.stunTicks).toBe(160);
    expect(other.stunStars).toEqual({ who: 'ryuko', clip: 17154 });
    expect(dazedStars(other)).toEqual({
      who: 'ryuko',
      clip: 17154,
      age: other.age,
    });
    for (let t = 0; t < 30; t++) step();
    expect(dazedStars(other)!.age).toBe(other.age);
    // No stars named, none shown; none on a planted fighter.
    const plain = duel();
    plain.play(DAZE);
    expect(dazedStars(plain.other)).toBeUndefined();
    const planted = duel();
    planted.play(PLANT);
    expect(dazedStars(planted.other)).toBeUndefined();
  });

  it('cannot move, guard or attack: no input does anything', () => {
    const { match, other, step, play } = duel();
    play(DAZE);
    const at = other.x;
    const objects = match.effects.length;
    for (let t = 0; t < 60; t++)
      step(
        {},
        {
          right: true,
          left: t % 2 === 0,
          jump: true,
          crouch: t % 3 === 0,
          guard: true,
          punch: true,
          kick: true,
        },
      );
    expect(other.action).toBe('dazed');
    expect([other.x, other.y]).toEqual([at, 0]);
    expect(match.effects).toHaveLength(objects);
  });

  it('shows the looping shock drawing of its own, standing, not sunk', () => {
    const { other, step, play } = duel();
    play(DAZE);
    const shock = new Set<number>();
    for (let t = 0; t < 60; t++)
      shock.add(animationFrame('shock', t, other.who).image);
    const seen = new Set<number>();
    for (let t = 1; t < DAZE_TICKS; t++) {
      step();
      seen.add(fighterPose(other).image);
    }
    expect([...seen].every((image) => shock.has(image))).toBe(true);
    // It is not the planted look: no sinking, and the other fighter's push can
    // move it.
    expect(plantedSink(other, 200)).toBe(0);
    expect(rooted(other)).toBe(false);
  });

  it('is pushed along the floor by the other body, as any standing fighter is', () => {
    const d = duel('ryuko');
    d.play(DAZE);
    d.idle(10);
    d.f.x = 600;
    d.other.x = 630;
    d.step();
    // Both are moved, a share of the overlap each, as two standing fighters are.
    expect(d.other.x).toBeGreaterThan(630);
    expect(d.f.x).toBeLessThan(600);
  });

  it('lets the first hit land free: no guard, and its reaction ends the daze', () => {
    const { other, step, play } = duel();
    play(DAZE);
    step();
    const hp = other.hp;
    play(HURT);
    for (let t = 0; t < 3; t++) step({}, { right: true, guard: true });
    expect(other.hp).toBeLessThan(hp);
    expect(playing(other)).not.toMatch(BLOCKS);
    expect(other.action).not.toBe('dazed');
    expect(['hit', 'hitHeavy']).toContain(other.action);
  });

  it('ends at once in a launch', () => {
    const { other, step, play } = duel();
    play(DAZE);
    step();
    play(SMASH);
    for (let t = 0; t < 4; t++) step();
    expect(other.action).not.toBe('dazed');
    for (let t = 0; t < 60 && other.y === 0; t++) step();
    expect(other.y).toBeLessThan(0);
  });

  it('is dazed in the middle of an attack, which it drops', () => {
    const { other, step, play } = duel('ryuko');
    play(HURT, other);
    step();
    expect(other.action).toBe('script');
    play(DAZE);
    expect(other.action).toBe('dazed');
    expect(other.box).toBeNull();
    for (let t = 0; t < 30; t++) step({}, { punch: true });
    expect(other.action).toBe('dazed');
  });

  it('is dazed while guarding, which it leaves for the stun', () => {
    const { other, step, play } = duel();
    step({}, { guard: true });
    expect(other.action).toBe('guard');
    play(DAZE);
    expect(other.action).toBe('dazed');
    step({}, { guard: true });
    expect(other.action).toBe('dazed');
  });

  it('shares the 3 s lock-out with the planted look, both ways round', () => {
    // Daze, then plant and daze again inside the three seconds.
    const a = duel();
    a.play(DAZE);
    a.idle(DAZE_TICKS);
    expect(a.other.action).toBe('idle');
    a.play(PLANT);
    expect(a.other.action).toBe('idle');
    a.play(DAZE);
    expect(a.other.action).toBe('idle');
    a.idle(STUN_COOLDOWN - DAZE_TICKS - 2);
    a.play(DAZE);
    expect(a.other.action).toBe('idle');
    a.idle(2);
    a.play(DAZE);
    expect(a.other.action).toBe('dazed');
    // Plant, then daze: refused for three seconds from when the plant began.
    const b = duel();
    b.play(PLANT);
    b.idle(PLANT_TICKS);
    b.play(DAZE);
    expect(b.other.action).toBe('idle');
    b.idle(STUN_COOLDOWN - PLANT_TICKS - 2);
    b.play(DAZE);
    expect(b.other.action).toBe('idle');
    b.idle(2);
    b.play(DAZE);
    expect(b.other.action).toBe('dazed');
    // And while one is in, the other is refused too.
    const c = duel();
    c.play(DAZE);
    c.play(PLANT);
    expect(c.other.action).toBe('dazed');
    const d = duel();
    d.play(PLANT);
    d.play(DAZE);
    expect(d.other.action).toBe('planted');
  });

  it('is refused one in the air, lying down, with no life or once the round is decided', () => {
    const air = duel();
    air.other.y = -100;
    air.other.vy = -5;
    air.play(DAZE);
    expect(air.other.action).toBe('idle');
    const down = duel();
    down.play(SMASH);
    for (let t = 0; t < 200 && down.other.action !== 'knockdown'; t++)
      down.step();
    down.play(DAZE);
    expect(down.other.action).toBe('knockdown');
    const dead = duel();
    dead.other.hp = 0;
    dead.play(DAZE);
    expect(dead.other.action).toBe('idle');
    const over = duel();
    over.match.winner = 'player';
    over.play(DAZE);
    expect(over.other.action).toBe('idle');
    expect(over.other.stunAt).toBeNull();
  });

  it('is dazed at rest a few px below the floor, where some holds and rushes leave a fighter, and put on it', () => {
    const { match, other, play } = duel();
    other.y = 3;
    expect(stunnable(match, other)).toBe(true);
    play(DAZE);
    expect([other.action, other.y]).toEqual(['dazed', 0]);
  });

  it('is refused a fighter in an authored form: SHUWA’s giant stays a giant', () => {
    const { match, other, idle, play } = duel('shuwa');
    const form = formOf('shuwa')!;
    enter(match, other, form.stance, animationDuration(form.stance, 'shuwa'));
    Object.assign(other, { form: 0, clock: 100 });
    expect(stunnable(match, other)).toBe(false);
    play(DAZE);
    expect([other.form, other.action, other.stunAt]).toEqual([
      0,
      'script',
      null,
    ]);
    idle(DAZE_TICKS + 20);
    expect([other.form, other.stunAt]).toEqual([0, null]);
    other.form = null;
    other.action = 'idle';
    expect(stunnable(match, other)).toBe(true);
  });

  it('is its victim’s own: the one who dazes is not dazed', () => {
    const { f, other, play } = duel();
    play(DAZE);
    expect([f.action, f.stunAt]).toEqual(['script', null]);
    expect(other.stunAt).not.toBeNull();
  });

  // Reviewed (HPA-1010, PR owner review 2): the daze took the fighter the move
  // last met (+0xdef9), whether or not its boxes landed on him.
  it('dazes the fighters his boxes landed on, not the one he last met: with none landed on, nobody', () => {
    const { match, f, other } = duel();
    f.caught = other;
    f.reached = [];
    enter(match, f, DAZE);
    expect([other.action, other.stunAt]).toEqual(['idle', null]);
    f.reached = [other];
    enter(match, f, DAZE);
    expect(other.action).toBe('dazed');
  });
});

// Every fighter in the game, the bosses, DoraEmon, the largest and the smallest
// among them, is dazed, waits it out, takes a hit and a launch out of it and is
// refused a second daze inside 3 s: the drawing is always one that shows.
// Reviewed (HPA-1010, PR): a move that holds its victim (op 0x07 stops it for good,
// hit-stop -1) and stuns it with no op 0x14 between, which would clear the stop,
// left it frozen in the stun: the stun counts its time in ticks it is not
// stopped. It lets the victim go as it takes it, to the stun's own time.
describe.each([
  ['dazed', HOLD_DAZE, DAZE_TICKS],
  ['planted', HOLD_PLANT, PLANT_TICKS],
] as const)('the %s look after its own move’s hold', (look, key, ticks) => {
  it('lets the hold go: the victim stands again after the look’s own time', () => {
    const { other, step, idle, play } = duel();
    play(key);
    for (let t = 0; t < 40 && other.action !== look; t++) step();
    expect(other.action).toBe(look);
    expect(other.held).toBeNull();
    expect(other.hitStop).toBe(0);
    const began = other.stunAt!;
    idle(ticks - 4);
    expect(other.action).toBe(look);
    idle(8);
    expect(other.action).toBe('idle');
    expect(other.stunAt).toBe(began);
  });

  it('leaves a stop of a reaction alone: only the stop for good goes with the hold', () => {
    const { other, play } = duel();
    other.hitStop = 4;
    play(look === 'dazed' ? DAZE : PLANT);
    expect(other.action).toBe(look);
    expect(other.hitStop).toBe(4);
  });
});

describe('a stun that replaces a stun (HPA-1010)', () => {
  it('restarts the action: a second daze, allowed by the cooldown, lasts its own time and not what is left of the first', () => {
    const { other, step, idle, play } = duel();
    // 400 ticks the first, a second at 300 (the lock-out's end), 120 ticks.
    play(DAZE_400);
    idle(STUN_COOLDOWN);
    expect(other.action).toBe('dazed');
    expect(other.age).toBeGreaterThanOrEqual(STUN_COOLDOWN - 1);
    play(DAZE_AGAIN);
    expect(other.stunTicks).toBe(DAZE_TICKS);
    step();
    expect(other.age).toBeLessThan(5);
    idle(DAZE_TICKS - 10);
    expect(other.action).toBe('dazed');
    idle(15);
    expect(other.action).toBe('idle');
  });
});

describe('the dazed look on every fighter (HPA-1010)', () => {
  const roster = Object.keys(CHARACTERS) as Who[];

  it('has a looping shock drawing to show for each of them', () => {
    for (const who of roster) {
      const first = animationFrame('dazed', 0, who);
      expect(isBlank(first, who), who).toBe(false);
      const every = new Set<number>();
      for (let t = 0; t < 200; t++) {
        const pose = animationFrame('dazed', t, who);
        expect(isBlank(pose, who), `${who} ${t}`).toBe(false);
        expect(pose.width, `${who} ${t}`).toBeGreaterThan(0);
        every.add(pose.image);
      }
      expect(animationDuration('dazed', who), who).toBeGreaterThan(0);
      expect(every.size, who).toBeGreaterThan(0);
    }
  });

  it('is dazed, waits out, is hit out, is launched out and is refused again', () => {
    for (const who of roster) {
      const wait = duel(who);
      wait.play(DAZE);
      expect(wait.other.action, who).toBe('dazed');
      for (let t = 1; t < DAZE_TICKS; t++) {
        wait.step();
        expect(fighterPose(wait.other).width, who).toBeGreaterThan(0);
      }
      expect(wait.other.action, who).toBe('dazed');
      wait.step();
      expect(wait.other.action, who).toBe('idle');
      wait.idle(STUN_COOLDOWN - DAZE_TICKS - 2);
      wait.play(DAZE);
      expect(wait.other.action, who).toBe('idle');
      wait.idle(2);
      wait.play(DAZE);
      expect(wait.other.action, who).toBe('dazed');

      for (const [key, launched] of [
        [HURT, false],
        [SMASH, true],
      ] as const) {
        const out = duel(who);
        out.play(DAZE);
        out.step();
        const hp = out.other.hp;
        out.play(key);
        for (let t = 0; t < 6; t++) out.step();
        expect(out.other.action, `${who} ${key}`).not.toBe('dazed');
        expect(out.other.hp, `${who} ${key}`).toBeLessThan(hp);
        if (launched)
          for (let t = 0; t < 60 && out.other.y === 0; t++) out.step();
        for (let t = 0; t < 300; t++) out.step();
        expect(out.match.fighters[1].action, who).not.toBe('dazed');
      }
    }
  });
});
