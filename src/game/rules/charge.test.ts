import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Match } from '../match';
import type { Fighter, Input } from '../matchTypes';
import { enter, made, scriptsOf } from '../testing';
import { CHARGE_TICKS, CHARGE_VARIABLE, chargeIn, chargeRead } from './charge';

// HPA-1267: the stuck charge (rules/charge.ts), played through tiny moves that
// only these tests give two fighters (RYUKO and KIKI), so the rule is checked
// on its own, for any fighter, with nothing of TOPPA's in it. Each move is what
// a fighter's moves.json writes: `stick` fixes the object the event names to
// the opponent, `alter` sends it into another script, `setoff` sets it off, and
// the object's own handlers (slot 7 going off, slot 6 falling off) say what
// each plays.
const WHOSE = ['ryuko', 'kiki'] as const;
const STICK = 99030; // sticks the plain charge
const STICK_TWO = 99031; // sticks it twice, in one move
const ALTER = 99032; // works the charge in over into the packed one
const SETOFF = 99033; // sets the charge in off
const CHARGE = 99040; // the plain charge: rides, goes off as BOOM, falls as DROP
const PACKED = 99041; // the worked-in charge: goes off as BIGBOOM
const BOOM = 99042; // a hit of 18 on whom it rides
const BIGBOOM = 99043; // a hit of 32
const DROP = 99044; // falls off, doing nothing
const SCRIPTS = [
  STICK,
  STICK_TWO,
  ALTER,
  SETOFF,
  CHARGE,
  PACKED,
  BOOM,
  BIGBOOM,
  DROP,
];

const stick = {
  t: 0,
  op: 'stick',
  action: CHARGE,
  offset: 0,
  x: 10,
  y: -60,
  z: 83,
};
const blast = (damage: number) => [
  { t: 0, op: 'responses', ids: [3, 3, 4, 78, 79, 80] },
  {
    t: 0,
    op: 'box',
    slot: 0,
    x: -100,
    y: -200,
    w: 200,
    h: 300,
    kind: 4,
    damage,
  },
];
const handlers = (going: number) => [
  { t: 0, op: 'handler', slot: 7, action: going, offset: 0 },
  { t: 0, op: 'handler', slot: 6, action: DROP, offset: 0 },
];

beforeAll(() => {
  for (const who of WHOSE) {
    const data = scriptsOf(who);
    data[STICK] = made(who, [5], [stick]);
    data[STICK_TWO] = made(who, [5], [stick, { ...stick, x: 40 }]);
    data[ALTER] = made(
      who,
      [5],
      [{ t: 0, op: 'alter', action: PACKED, offset: 0 }],
    );
    data[SETOFF] = made(who, [5], [{ t: 0, op: 'setoff' }]);
    data[CHARGE] = made(who, [4], handlers(BOOM), 0);
    data[PACKED] = made(who, [4], handlers(BIGBOOM), 0);
    data[BOOM] = made(who, [6], blast(18));
    data[BIGBOOM] = made(who, [6], blast(32));
    data[DROP] = made(who, [3], []);
  }
});

afterAll(() => {
  // The test files share one module graph (isolate is off).
  for (const who of WHOSE)
    for (const key of SCRIPTS) delete scriptsOf(who)[key];
});

// RYUKO (the owner) on the left facing KIKI, `gap` away.
function duel(gap = 400) {
  const match = new Match('practice', false, 3, ['ryuko', 'kiki']);
  while (match.roundTicks <= match.fightTick) match.step({}, {});
  const [f, other] = match.fighters;
  other.x = f.x + gap;
  const step = (mine: Input = {}, theirs: Input = {}) =>
    match.step(mine, theirs);
  const idle = (ticks: number) => {
    for (let t = 0; t < ticks; t++) step();
  };
  // Plays `key` through as `who` does, and a few ticks past it.
  const play = (key: number, who: Fighter = f) => {
    enter(match, who, key);
    idle(8);
  };
  // What is drawn as a charge, by script.
  const drawn = () =>
    match.effects
      .filter((e) =>
        [CHARGE, PACKED, BOOM, BIGBOOM, DROP].includes(e.clip as number),
      )
      .map((e) => e.clip);
  return { match, f, other, step, idle, play, drawn };
}

describe('the stuck charge (HPA-1267)', () => {
  it('sticks to the opponent and rides it wherever it goes', () => {
    expect(CHARGE_TICKS).toBe(300);
    const { match, f, other, play, step, drawn } = duel();
    expect([f.charge, other.charge]).toEqual([null, null]);
    play(STICK);
    expect(drawn()).toEqual([CHARGE]);
    const charge = match.effects.find((e) => e.clip === CHARGE)!;
    expect(f.charge?.effect).toBe(charge);
    expect(charge).toMatchObject({ owner: 0, z: 83, slot: -1 });
    // It sits at its offset from the opponent (mirrored by the way it faces)
    // and goes where it goes: across the floor and up in the air.
    const offset = charge.x - other.x;
    expect(Math.abs(offset)).toBeCloseTo(15, 5);
    expect(charge.y).toBeCloseTo(-90, 5);
    for (let t = 0; t < 40; t++) {
      other.x += 10;
      step();
      expect(charge.x - other.x).toBe(offset);
    }
    other.y = -300;
    step();
    expect(charge.y - other.y).toBeCloseTo(-90, 5);
    expect(other.charge).toBeNull();
  });

  it('is one at a time for its owner: a second is not stuck', () => {
    const { match, f, play, drawn } = duel();
    play(STICK_TWO);
    expect(drawn()).toEqual([CHARGE]);
    const first = f.charge!.effect;
    play(STICK);
    expect(drawn()).toEqual([CHARGE]);
    expect(f.charge!.effect).toBe(first);
    expect(match.effects.filter((e) => e.clip === CHARGE)).toEqual([first]);
  });

  it('reads as a variable of its owner’s: 1 with a charge in, 0 else', () => {
    const { match, f, other, play } = duel();
    const read = (who: Fighter) =>
      chargeRead(who, match.effects, CHARGE_VARIABLE);
    expect([read(f), read(other)]).toEqual([0, 0]);
    play(STICK);
    expect([read(f), read(other)]).toEqual([1, 0]);
    expect(chargeRead(f, match.effects, CHARGE_VARIABLE + 1)).toBeUndefined();
    play(SETOFF);
    expect(read(f)).toBe(0);
  });

  it('is each fighter’s own: both can have one in the other', () => {
    const { match, f, other, play } = duel();
    play(STICK);
    play(STICK, other);
    expect(f.charge).not.toBeNull();
    expect(other.charge).not.toBeNull();
    expect(f.charge!.effect).not.toBe(other.charge!.effect);
    expect(match.effects.filter((e) => e.clip === CHARGE)).toHaveLength(2);
  });

  it('goes off when its owner sets it off, from anywhere, and hits for what it plays', () => {
    for (const gap of [300, 900]) {
      const { match, f, other, play, step, drawn } = duel(gap);
      play(STICK);
      // The owner walks off to the far side of the stage.
      f.x -= 200;
      for (let t = 0; t < 30; t++) step();
      expect(Math.abs(f.x - other.x)).toBeGreaterThan(gap - 100);
      const hp = other.hp;
      enter(match, f, SETOFF);
      for (let t = 0; t < 12; t++) step();
      expect(other.hp, `${gap}`).toBeLessThan(hp);
      expect(drawn(), `${gap}`).not.toContain(CHARGE);
      // It is spent: the owner has none in, and may stick the next.
      expect(chargeIn(f, match.effects)).toBeUndefined();
      play(STICK);
      expect(drawn()).toContain(CHARGE);
    }
  });

  it('goes off as the script it was worked in to', () => {
    const plain = duel();
    plain.play(STICK);
    const hp = plain.other.hp;
    plain.play(SETOFF);
    plain.idle(10);
    const small = hp - plain.other.hp;

    const packed = duel();
    packed.play(STICK);
    packed.play(ALTER);
    expect(packed.drawn()).toEqual([PACKED]);
    // Still in, still riding, still the owner’s.
    expect(packed.f.charge!.effect.clip).toBe(PACKED);
    const hp2 = packed.other.hp;
    packed.play(SETOFF);
    packed.idle(10);
    const big = hp2 - packed.other.hp;
    expect(small).toBeGreaterThan(0);
    expect(big).toBeGreaterThan(small);
  });

  it('falls off after 3 s that nobody set it off, whatever happens between', () => {
    const { match, f, other, step, idle, drawn } = duel(100);
    enter(match, f, STICK);
    const charge = match.effects.find((e) => e.clip === CHARGE)!;
    // The opponent hits its owner all the while: it stays on.
    const life = f.hp;
    for (let t = 1; t < CHARGE_TICKS - 1; t++) {
      step({}, { punch: t % 20 === 0 });
      expect(drawn()).toEqual([CHARGE]);
    }
    expect(f.hp).toBeLessThan(life);
    const hp = other.hp;
    expect(f.charge?.age).toBe(CHARGE_TICKS - 2);
    step();
    step();
    // Its closing script plays (the handler of slot 6), then it is gone, and
    // it did nothing to the opponent.
    expect(f.charge).toBeNull();
    expect(drawn()).toEqual([DROP]);
    // It let go of the opponent: it stays where it fell off.
    expect(charge.follow).toBeNull();
    idle(8);
    expect(drawn()).toEqual([]);
    expect(other.hp).toBe(hp);
    // Setting off what is gone does nothing.
    enter(match, f, SETOFF);
    idle(12);
    expect(other.hp).toBe(hp);
    expect(drawn()).toEqual([]);
  });

  it('falls off as the round is decided: it does not ride the loser through the win pose', () => {
    const { match, f, other, play, idle, drawn } = duel(100);
    play(STICK);
    expect(drawn()).toEqual([CHARGE]);
    // A blow that knocks him out: the round is decided.
    other.hp = 1;
    enter(match, f, BOOM);
    for (let t = 0; t < 60 && other.hp > 0; t++) idle(1);
    expect(other.hp).toBe(0);
    idle(2);
    expect(f.charge).toBeNull();
    expect(drawn()).toEqual([DROP]);
    expect(match.effects.find((e) => e.clip === DROP)!.follow).toBeNull();
    // Whatever the round shows next, it does not come back.
    idle(120);
    expect(drawn()).toEqual([]);
    expect(f.charge).toBeNull();
  });

  it('is gone with the round: the next one seats new fighters with none', () => {
    const { match, f, play } = duel();
    play(STICK);
    expect(f.charge).not.toBeNull();
    // The round's seating, as a decided round ends in.
    (match as unknown as { nextRound(): void }).nextRound();
    expect(match.fighters.map((x) => x.charge)).toEqual([null, null]);
    expect(match.effects.filter((e) => e.clip === CHARGE)).toEqual([]);
  });
});
