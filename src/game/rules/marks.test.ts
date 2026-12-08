import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Script, ScriptEvent } from '../animations';
import { CHARACTERS } from '../characters';
import type { Who } from '../characters';
import { LIFE, Match } from '../match';
import type { Fighter, Input } from '../match';
import { enter, playing } from '../testing';
import {
  MARK_LIMIT,
  markMake,
  markPick,
  NEAREST,
  OTHER,
  TIE_BEHIND,
} from './marks';

// HPA-1267: the floor mark (rules/marks.ts), played through a tiny move that
// only these tests give two fighters (RYUKO and KIKI), so the rule is checked
// on its own, with nothing of TOPPA's in it. The move's data is what a
// fighter's moves.json writes: `mark` makes a mark and the object that draws
// it, `pick` chooses one of the owner's marks and `place` takes the actor's x
// from it.
const WHOSE: Who[] = ['ryuko', 'kiki'];
const MAKE = 99001; // makes a mark where the actor stands
const GO = 99002; // goes to the mark nearest its target
const BACK = 99003; // goes to the other mark than it took last
const NONE = 99004; // where a pick with no mark to take jumps to
const TWICE = 99005; // picks the nearest, and places twice, 30 ticks apart
const SPOT = 99010; // the object that draws a mark, and stays
const SHUT = 99011; // what it plays as its mark closes
const RIM = 99012; // an object of the spot's, with no closing of its own
const SCRIPTS = [MAKE, GO, BACK, NONE, TWICE, SPOT, SHUT, RIM];

const scriptsOf = (who: Who) =>
  CHARACTERS[who].scripts as unknown as Record<string, Script>;

// A script of one blank display per entry of `ticks`, with `events` (each at
// its own tick) and, for `loop` a frame number, playing on from that frame.
function made(who: Who, ticks: number[], events: object[], loop = -1): Script {
  // Any one drawing will do: these tests read positions and what plays.
  const image = Object.values(scriptsOf(who))[0].frames[0].image;
  const frames = ticks.map((duration, i) => ({
    pc: 0,
    image,
    packed_image: image,
    duration,
    dx: 0,
    dy: 0,
    flip_x: false,
    flip_y: false,
    ignore_facing: false,
    extra_bytes: '',
    width: 10,
    height: 10,
    t: ticks.slice(0, i).reduce((a, b) => a + b, 0),
    body: [],
  }));
  return {
    frames,
    events: events as ScriptEvent[],
    loop,
    end: loop < 0 ? 'end' : 'loop',
    next: null,
    ...(loop >= 0 && { loopEvent: events.length }),
  } as unknown as Script;
}

beforeAll(() => {
  for (const who of WHOSE) {
    const data = scriptsOf(who);
    data[MAKE] = made(
      who,
      [5],
      [{ t: 0, op: 'mark', action: SPOT, offset: 0, z: 78 }],
    );
    data[GO] = made(
      who,
      [5],
      [
        { t: 0, op: 'pick', which: NEAREST, action: NONE, offset: 0 },
        { t: 1, op: 'place' },
      ],
    );
    data[BACK] = made(
      who,
      [5],
      [
        { t: 0, op: 'pick', which: OTHER, action: NONE, offset: 0 },
        { t: 1, op: 'place' },
      ],
    );
    data[NONE] = made(who, [5], []);
    data[TWICE] = made(
      who,
      [40],
      [
        { t: 0, op: 'pick', which: NEAREST, action: NONE, offset: 0 },
        { t: 1, op: 'place' },
        { t: 30, op: 'place' },
      ],
    );
    // The spot stays open while its mark lives, and spawns a rim.
    data[SPOT] = made(
      who,
      [4],
      [
        { t: 0, op: 'handler', slot: 6, action: SHUT, offset: 0 },
        {
          t: 0,
          op: 'spawn',
          flags: 6,
          action: RIM,
          offset: 0,
          x: 0,
          y: 0,
          slot: 0,
          z: 82,
          busy: 0,
          busyOffset: 0,
        },
      ],
      0,
    );
    data[SHUT] = made(who, [3], []);
    data[RIM] = made(who, [4], [], 0);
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
  const [f, other] = match.fighters;
  other.x = f.x + gap;
  const step = (mine: Input = {}, theirs: Input = {}) =>
    match.step(mine, theirs);
  const idle = (ticks: number) => {
    for (let t = 0; t < ticks; t++) step();
  };
  // Plays `key` through from where `who` stands.
  const play = (key: number, who: Fighter = f) => {
    enter(match, who, key);
    idle(10);
  };
  // What is drawn at the floor `x` for a mark, by script.
  const at = (x: number) =>
    match.effects.filter((e) => e.mark && e.x === x).map((e) => e.clip);
  return { match, f, other, step, idle, play, at };
}

describe('the floor mark (HPA-1267)', () => {
  it('is a place on the floor: made where the actor stands, none to begin with', () => {
    const { f, other, play } = duel();
    expect([f.marks, other.marks, f.markAt]).toEqual([[], [], null]);
    f.x = 300;
    play(MAKE);
    expect(f.marks).toEqual([{ x: 300 }]);
    expect(other.marks).toEqual([]);
  });

  it('is drawn by the object the move names, at the priority it gives', () => {
    const { match, f, play } = duel();
    f.x = 300;
    play(MAKE);
    const drawn = match.effects.filter((e) => e.mark);
    // What the object spawns is the mark's too, at the priority its own event
    // gives.
    expect(drawn).toMatchObject([
      { clip: SPOT, x: 300, y: 0, z: 78 },
      { clip: RIM, x: 300, y: 0, z: 82 },
    ]);
    expect(drawn.map((e) => e.mark)).toEqual([f.marks[0], f.marks[0]]);
  });

  it('is owned by two at most: a third closes the oldest, and what draws it', () => {
    expect(MARK_LIMIT).toBe(2);
    const { match, f, step, idle, play, at } = duel();
    for (const x of [200, 300]) {
      f.x = x;
      play(MAKE);
    }
    expect(f.marks.map(({ x }) => x)).toEqual([200, 300]);
    expect(at(200)).toEqual([SPOT, RIM]);
    // The third: the oldest is shut at once. What draws it with no closing of
    // its own is gone, the spot plays its closing (the handler of slot 6),
    // then it is gone too.
    f.x = 400;
    enter(match, f, MAKE);
    step();
    step();
    expect(f.marks.map(({ x }) => x)).toEqual([300, 400]);
    expect(at(200)).toEqual([SHUT]);
    idle(10);
    expect(at(200)).toEqual([]);
    // The two that stay are still drawn, and a fourth shuts the next oldest.
    expect(at(300)).toEqual([SPOT, RIM]);
    expect(at(400)).toEqual([SPOT, RIM]);
    f.x = 500;
    play(MAKE);
    expect(f.marks.map(({ x }) => x)).toEqual([400, 500]);
    expect(at(300)).toEqual([]);
  });

  it('is its owner’s own: a third of one closes none of the other’s', () => {
    const { f, other, play } = duel();
    for (const x of [100, 200, 300]) {
      f.x = x;
      play(MAKE);
    }
    for (const x of [600, 700]) {
      other.x = x;
      play(MAKE, other);
    }
    expect(f.marks.map(({ x }) => x)).toEqual([200, 300]);
    expect(other.marks.map(({ x }) => x)).toEqual([600, 700]);
  });

  it('stays through whatever the opponent does to its owner', () => {
    const { match, f, other, play, step } = duel(80);
    f.x = 300;
    other.x = 380;
    play(MAKE);
    const [mark] = f.marks;
    // KIKI strikes its owner again and again, and when it is on the floor too.
    for (let t = 0; t < 400; t++) step({}, { punch: t % 25 === 0 });
    expect(f.hp).toBeLessThan(LIFE);
    expect(f.marks).toEqual([mark]);
    expect(f.marks[0]).toBe(mark);
    expect(match.effects.filter((e) => e.clip === SPOT)).toHaveLength(1);
  });

  it('does nothing by itself: a fighter walks across it as across any floor', () => {
    // The same walk with a mark under it and without one.
    const trace = (marked: boolean) => {
      const { f, other, play, step } = duel(300);
      f.x = 300;
      if (marked) play(MAKE);
      else for (let t = 0; t < 10; t++) step();
      f.x = 100;
      other.x = 700;
      const seen: unknown[] = [];
      let crossed = false;
      for (let t = 0; t < 400; t++) {
        step({}, { left: t < 300 });
        seen.push([playing(other), other.x, other.y, other.hp, f.hp]);
        crossed ||= other.x < 300;
      }
      return { seen, crossed };
    };
    const without = trace(false);
    expect(without.crossed).toBe(true);
    expect(trace(true)).toEqual(without);
  });

  describe('read by a move of its owner', () => {
    // Marks at 200 and 500, the actor at 100, the target 460 away from it.
    function marked() {
      const duelled = duel();
      const { f, other, play } = duelled;
      for (const x of [200, 500]) {
        f.x = x;
        play(MAKE);
      }
      f.x = 100;
      other.x = 560;
      return duelled;
    }
    // Enters `key` and runs the three ticks it needs to pick and place.
    function go(duelled: ReturnType<typeof duel>, key: number) {
      enter(duelled.match, duelled.f, key);
      for (let t = 0; t < 3; t++) duelled.step();
    }

    it('takes the one nearest its target, facing it, from where it stood', () => {
      const duelled = marked();
      const { f, other } = duelled;
      go(duelled, GO);
      expect([f.x, f.facing, f.markAt]).toEqual([500, 1, f.marks[1]]);
      // Measured when the pick runs: the target has gone round the other side.
      f.x = 100;
      other.x = 120;
      go(duelled, GO);
      expect([f.x, f.facing, f.markAt]).toEqual([200, -1, f.marks[0]]);
      expect(playing(f)).not.toBe(NONE);
    });

    it('takes the other one than it took last, and so on back and forth', () => {
      const duelled = marked();
      const { f } = duelled;
      go(duelled, GO);
      expect(f.x).toBe(500);
      for (const x of [200, 500, 200]) {
        go(duelled, BACK);
        expect(f.x).toBe(x);
      }
    });

    it('does not move for the pick of a mark that is not there: it jumps to the move’s fallback', () => {
      const none = duel();
      none.f.x = 100;
      enter(none.match, none.f, GO);
      none.step();
      expect(playing(none.f)).toBe(NONE);
      expect([none.f.x, none.f.markAt]).toEqual([100, null]);
      // With one mark it can go to it but has no other.
      const one = duel();
      one.f.x = 300;
      one.play(MAKE);
      one.f.x = 100;
      go(one, GO);
      expect(one.f.x).toBe(300);
      go(one, BACK);
      expect(one.f.x).toBe(300);
      expect(playing(one.f)).toBe(NONE);
    });
  });

  describe('placed at the walls and on its target', () => {
    // The camera follows the two fighters, and the walls the camera, so a
    // mark far from both is outside them: the Vs. modes may leave one off
    // screen. They are moved in hops, the camera following.
    function far() {
      const duelled = duel(100);
      const { match, f, other, play, idle } = duelled;
      f.x = 300;
      play(MAKE);
      const [mark] = f.marks;
      for (let hop = 1; hop <= 4; hop++) {
        f.x = 300 + 200 * hop;
        other.x = f.x + 100;
        idle(10);
      }
      idle(30);
      return { ...duelled, mark, wall: () => match.cameraX + 75 };
    }

    it('keeps the actor inside the walls and at one point, though the camera moves on', () => {
      const { f, other, match, step, mark, wall } = far();
      expect(mark.x).toBeLessThan(wall() - 400);
      // Entering runs the tick-0 pick; the first step the place at tick 1.
      enter(match, f, TWICE);
      step();
      const [placed, at] = [f.x, wall()];
      // Inside the walls at the first place (their left edge here), not at the
      // mark; the camera then follows her new place, a long way back.
      expect(placed).toBe(at);
      expect(f.markExit).toBe(placed);
      expect(f.markAt).toBe(mark);
      for (let t = 0; t < 40; t++) step();
      expect(wall()).toBeLessThan(at - 50);
      // The second place, 30 ticks on, is the same point, and she stays.
      expect(f.x).toBe(placed);
      expect(f.facing).toBe(1);
      expect(other.x).toBeGreaterThan(f.x);
    });

    it('forgets the point with the next pick, which finds its own', () => {
      const { f, match, step, wall } = far();
      enter(match, f, TWICE);
      step();
      const first = f.x;
      for (let t = 0; t < 40; t++) step();
      f.x = 1300;
      enter(match, f, GO);
      expect(f.markExit).toBeNull();
      step();
      expect(f.markExit).toBe(f.x);
      expect(f.x).toBe(wall());
      expect(f.x).toBeLessThan(first);
    });

    it('keeps its facing and stands behind a mark its target stands on', () => {
      for (const facing of [1, -1] as const) {
        const { match, f, other, step, idle } = duel(100);
        f.x = 600;
        enter(match, f, MAKE);
        idle(10);
        f.x = 300;
        other.x = 600;
        f.facing = facing;
        enter(match, f, GO);
        step();
        expect([f.x, f.facing]).toEqual([600 - facing * TIE_BEHIND, facing]);
        // Off the mark by anything, it turns to its target instead.
        other.x = 601;
        f.facing = -1;
        enter(match, f, GO);
        step();
        expect([f.x, f.facing]).toEqual([600, 1]);
      }
    });
  });

  it('is gone at the start of the next round', () => {
    const match = new Match('cpu', true, 1, ['ryuko', 'kiki']);
    while (match.roundTicks <= match.fightTick) match.step();
    const [f] = match.fighters;
    for (const x of [300, 400]) {
      f.x = x;
      enter(match, f, MAKE);
      for (let t = 0; t < 10; t++) match.step();
    }
    expect(f.marks).toHaveLength(2);
    expect(match.effects.some((e) => e.clip === SPOT)).toBe(true);
    match.fighters[1].hp = 0;
    for (let t = 0; t < 5000 && match.round === 1; t++) match.step();
    // Each round seats new fighters (nextRound).
    expect(match.round).toBe(2);
    expect(match.fighters[0].marks).toEqual([]);
    expect(match.fighters[0].markAt).toBeNull();
    expect(match.effects.some((e) => e.clip === SPOT || e.clip === RIM)).toBe(
      false,
    );
  });

  describe('as the rule module keeps them', () => {
    const owner = () => ({ marks: [], markAt: null }) as unknown as Fighter;

    it('closes the first of a third and none for two', () => {
      const f = owner();
      const first = markMake(f, 10);
      const second = markMake(f, 20);
      expect([first.closed, second.closed]).toEqual([undefined, undefined]);
      const third = markMake(f, 30);
      expect(third.closed).toBe(first.mark);
      expect(f.marks).toEqual([second.mark, third.mark]);
    });

    it('picks the nearest to a point, the other than the last, none with none', () => {
      const f = owner();
      expect(markPick(f, NEAREST, 0)).toBeUndefined();
      expect(markPick(f, OTHER, 0)).toBeUndefined();
      const { mark: a } = markMake(f, 100);
      const { mark: b } = markMake(f, 400);
      expect(markPick(f, NEAREST, 150)).toBe(a);
      expect(markPick(f, OTHER, 150)).toBe(b);
      expect(markPick(f, OTHER, 150)).toBe(a);
      expect(markPick(f, NEAREST, 300)).toBe(b);
      expect(f.markAt).toBe(b);
      // With only one it has no other, and keeps what it took.
      const g = owner();
      const { mark: only } = markMake(g, 100);
      expect(markPick(g, NEAREST, 0)).toBe(only);
      expect(markPick(g, OTHER, 0)).toBeUndefined();
      expect(g.markAt).toBe(only);
    });
  });
});
