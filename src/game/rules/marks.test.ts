import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Who } from '../characters';
import { LIFE } from '../matchWorld';
import { Match } from '../match';
import type { Effect, Fighter, Input } from '../matchTypes';
import { enter, made, playing, scriptsOf } from '../testing';
import {
  cutObject,
  FUSE_VARIABLE,
  fuseLight,
  fuseRead,
  fuseStep,
  MARK_LIMIT,
  markClose,
  markEnd,
  markMake,
  markPick,
  marksClosing,
  NEAREST,
  NEAREST_TO_ME,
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
const NEAR = 99006; // goes to the mark nearest itself
const SHUT_NONE = 99007; // a close of its own, with no mark's object about it
const LIGHT = 99008; // lights a fuse of 20 ticks that starts a BLOW at each mark
const BLOW = 99013; // what a fuse starts at a mark: it closes that mark as it ends
const SEEN = 99014; // jumps to NONE at once while a fuse burns
const LATE = 99015; // picks the nearest, and places only 40 ticks on
const SCRIPTS = [
  MAKE,
  GO,
  BACK,
  NONE,
  TWICE,
  SPOT,
  SHUT,
  RIM,
  NEAR,
  SHUT_NONE,
  LIGHT,
  BLOW,
  SEEN,
  LATE,
];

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
    // The spot stays open while its mark lives, and spawns a rim: its first
    // frame runs once and the loop starts on the second, as an exported move
    // replays only the events from its loop frame on.
    data[SPOT] = made(
      who,
      [1, 4],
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
      1,
    );
    data[SHUT] = made(who, [3], []);
    data[RIM] = made(who, [4], [], 0);
    data[NEAR] = made(
      who,
      [5],
      [
        { t: 0, op: 'pick', which: NEAREST_TO_ME, action: NONE, offset: 0 },
        { t: 1, op: 'place' },
      ],
    );
    data[SHUT_NONE] = made(who, [5], [{ t: 0, op: 'close' }]);
    data[LIGHT] = made(
      who,
      [5],
      [{ t: 0, op: 'fuse', ticks: 20, action: BLOW, offset: 0, z: 83 }],
    );
    data[BLOW] = made(who, [10], [{ t: 9, op: 'close' }]);
    data[LATE] = made(
      who,
      [50],
      [
        { t: 0, op: 'pick', which: NEAREST, action: NONE, offset: 0 },
        { t: 40, op: 'place' },
      ],
    );
    // A move that reads the fuse as a script reads its variable.
    data[SEEN] = made(
      who,
      [5],
      [
        {
          t: 0,
          op: 'test',
          selector: 0x40 + FUSE_VARIABLE,
          compare: 1,
          value: 1,
          action: NONE,
          offset: 0,
        },
      ],
    );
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
        // Within TIE_BEHIND of it counts as on it: its push would put her
        // through him as well.
        other.x = 600 + TIE_BEHIND - 1;
        f.facing = facing;
        enter(match, f, GO);
        step();
        expect([f.x, f.facing]).toEqual([600 - facing * TIE_BEHIND, facing]);
        // Off the mark by TIE_BEHIND, it turns to its target instead.
        other.x = 600 + TIE_BEHIND;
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

    it('forgets the mark it took, and where it let the owner out, as that one closes', () => {
      const f = owner();
      const first = markMake(f, 10);
      const second = markMake(f, 20);
      markPick(f, NEAREST, 10);
      expect(f.markAt).toBe(first.mark);
      f.markExit = 10;
      markMake(f, 30);
      expect([f.markAt, f.markExit]).toEqual([null, null]);
      // The other one it took stays taken as a third closes the first.
      f.markAt = second.mark;
      f.markExit = 20;
      markMake(f, 40);
      expect([f.markAt, f.markExit]).toEqual([null, null]);
      f.markAt = f.marks[1];
      f.markExit = 40;
      markMake(f, 50);
      expect([f.markAt, f.markExit]).toEqual([f.marks[0], 40]);
    });

    it('closes what draws a mark through a copy, and lets a burst of it play out', () => {
      const f = owner();
      const { mark } = markMake(f, 10);
      const drawn = [{ mark }, { mark }, { mark, burst: true }, {}].map(
        (e) => e as unknown as Effect,
      );
      const effects = [...drawn];
      // A removal takes the object out of the list being closed, as the
      // match's does.
      markClose(effects, mark, (e) => effects.splice(effects.indexOf(e), 1));
      expect(effects).toEqual([drawn[2], drawn[3]]);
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

    it('leaves a mark a column is out of be: it is closing, whichever way a pick asks', () => {
      const f = owner();
      const { mark: a } = markMake(f, 100);
      const { mark: b } = markMake(f, 400);
      const column = (mark: Effect['mark'], who = 0, burst = true) =>
        ({ mark, owner: who, burst }) as Effect;
      // A burst column of its owner's, on the nearer mark.
      const closing = marksClosing([column(a)], 0);
      expect([...closing]).toEqual([a]);
      expect(markPick(f, OTHER, 150, closing)).toBe(b);
      expect(markPick(f, NEAREST, 150, closing)).toBe(b);
      // It took b last and a is closing, so there is no other one.
      expect(markPick(f, OTHER, 150, closing)).toBeUndefined();
      // Neither of the marks is free, or an owner has none out of its own
      // fuse: a column that is not a fuse's (no burst), another fighter's,
      // or with no mark of its own closes nothing.
      const both = marksClosing([column(a), column(b)], 0);
      expect(markPick(f, NEAREST, 150, both)).toBeUndefined();
      expect(markPick(f, NEAREST_TO_ME, 150, both)).toBeUndefined();
      expect(
        marksClosing([column(a, 0, false), column(a, 1), column(undefined)], 0)
          .size,
      ).toBe(0);
    });
  });
});

describe('the fuse and the closing of marks (HPA-1267)', () => {
  // Two holes, her own at x and the other's.
  const holes = (d: ReturnType<typeof duel>) => {
    d.f.x = 500;
    d.play(MAKE);
    d.f.x = 900;
    d.play(MAKE);
    d.f.x = 600;
  };

  it('picks the mark nearest the actor, not its target', () => {
    const d = duel(400);
    holes(d);
    d.other.x = 880;
    d.play(NEAR);
    // Her own x is 600: the mark at 500 is the nearer, though the target is by 900.
    expect(d.f.x).toBe(500);
    d.f.x = 800;
    d.other.x = 1500;
    d.play(NEAR);
    expect(d.f.x).toBe(900);
  });

  it('jumps as a failed test does when there is no mark to pick', () => {
    const d = duel();
    // The fallback plays on the tick after the test (NEAR runs five ticks, as
    // NONE does, so a later look finds her idle either way).
    enter(d.match, d.f, NEAR);
    d.step();
    expect(playing(d.f)).toBe(NONE);
  });

  it('close, from a fighter, which is no object of a mark, closes nothing', () => {
    const d = duel();
    holes(d);
    expect(d.f.marks).toHaveLength(2);
    d.play(SHUT_NONE);
    expect(d.f.marks).toHaveLength(2);
    expect(d.match.effects.some((e) => e.mark)).toBe(true);
  });

  it('a fuse starts its object on every mark the owner has when it burns down', () => {
    const d = duel();
    holes(d);
    d.step();
    enter(d.match, d.f, LIGHT);
    d.step();
    expect(d.f.fuse).toMatchObject({ action: BLOW, z: 83 });
    // 20 ticks from the one it was lit on.
    d.idle(18);
    expect(d.match.effects.filter((e) => e.clip === BLOW)).toEqual([]);
    d.idle(2);
    const blown = d.match.effects.filter((e) => e.clip === BLOW);
    expect(blown.map((e) => e.x).sort()).toEqual([500, 900]);
    expect(blown.every((e) => e.owner === 0 && e.z === 83)).toBe(true);
    expect(blown.map((e) => e.mark).sort()).toEqual([...d.f.marks].sort());
    expect(d.f.fuse).toBeNull();
  });

  it('each object closes its own mark as it ends: all are closed once all have ended', () => {
    const d = duel();
    holes(d);
    enter(d.match, d.f, LIGHT);
    d.idle(25);
    expect(d.f.marks).toHaveLength(2);
    d.idle(10);
    expect(d.f.marks).toEqual([]);
    expect(d.match.effects.some((e) => e.mark)).toBe(false);
  });

  it('still takes a picker to the mark it picked when the mark closes before the place (HPA-1269: the announced exit outlives its mark)', () => {
    // A move that picks as it starts and places 40 ticks on (MOLE RUN's
    // shape), a fuse lit just before it, whose BLOW closes the mark about 30
    // ticks on: the hole is gone as the place runs, and she goes where it
    // was.
    for (const facing of [1, -1] as const) {
      const d = duel();
      d.f.x = 600;
      d.play(MAKE);
      const [mark] = d.f.marks;
      d.f.x = 300;
      d.other.x = 600 + facing * 200;
      enter(d.match, d.f, LIGHT);
      d.step();
      enter(d.match, d.f, LATE);
      const from = d.f.x;
      let closed = 0;
      while (d.f.marks.length && closed < 40) {
        d.step();
        closed++;
      }
      // The mark is gone with her still where she picked it, before the
      // place; she keeps it, and where it let her out is not set yet.
      expect(closed).toBeGreaterThan(20);
      expect(closed).toBeLessThan(38);
      expect([d.f.x, d.f.markAt, d.f.markExit]).toEqual([from, mark, null]);
      d.idle(40 - closed + 1);
      expect([d.f.x, d.f.facing]).toEqual([600, facing]);
      expect([d.f.markAt, d.f.markExit]).toEqual([mark, 600]);
      // The next pick is the one that forgets it: with no mark left, it
      // jumps to its fallback and leaves what she took as it was.
      enter(d.match, d.f, GO);
      d.step();
      expect(playing(d.f)).toBe(NONE);
    }
  });

  it('burns on whatever the owner does and whatever stops it', () => {
    const d = duel();
    holes(d);
    enter(d.match, d.f, LIGHT);
    // Out of its script, walking, struck: the fuse is the match's.
    d.idle(3);
    d.f.hitStop = 10;
    d.f.x += 100;
    d.idle(17);
    expect(d.match.effects.filter((e) => e.clip === BLOW)).toHaveLength(2);
  });

  it('counts the marks it has when it burns down, not when it was lit', () => {
    const d = duel();
    d.f.x = 500;
    d.play(MAKE);
    enter(d.match, d.f, LIGHT);
    d.idle(5);
    d.f.x = 900;
    d.play(MAKE);
    for (
      let t = 0;
      t < 30 && !d.match.effects.some((e) => e.clip === BLOW);
      t++
    )
      d.idle(1);
    expect(d.match.effects.filter((e) => e.clip === BLOW)).toHaveLength(2);
  });

  it('with no mark it burns down on nothing', () => {
    const d = duel();
    enter(d.match, d.f, LIGHT);
    d.idle(25);
    expect(d.match.effects.some((e) => e.clip === BLOW)).toBe(false);
    expect(d.f.fuse).toBeNull();
  });

  it('is one a fighter at a time: lighting another starts it over', () => {
    const d = duel();
    holes(d);
    enter(d.match, d.f, LIGHT);
    d.idle(10);
    enter(d.match, d.f, LIGHT);
    d.idle(15);
    expect(d.match.effects.some((e) => e.clip === BLOW)).toBe(false);
    d.idle(10);
    expect(d.match.effects.filter((e) => e.clip === BLOW)).toHaveLength(2);
  });

  it('reads as player variable 34 while it burns, which a move tests', () => {
    const d = duel();
    holes(d);
    enter(d.match, d.f, SEEN);
    d.idle(1);
    expect(playing(d.f)).toBe(SEEN);
    enter(d.match, d.f, LIGHT);
    d.idle(2);
    expect(fuseRead(d.f, FUSE_VARIABLE)).toBe(1);
    enter(d.match, d.f, SEEN);
    d.idle(1);
    expect(playing(d.f)).toBe(NONE);
    d.idle(30);
    expect(fuseRead(d.f, FUSE_VARIABLE)).toBe(0);
    expect(fuseRead(d.f, 10)).toBeUndefined();
  });

  it('is let go as the round is decided, and is gone with the round', () => {
    const d = duel(100);
    holes(d);
    enter(d.match, d.f, LIGHT);
    d.other.hp = 0;
    d.idle(3);
    expect(d.f.fuse).toBeNull();
    d.idle(40);
    expect(d.match.effects.some((e) => e.clip === BLOW)).toBe(false);
    const again = duel();
    holes(again);
    enter(again.match, again.f, LIGHT);
    (again.match as unknown as { nextRound(): void }).nextRound();
    expect(again.match.fighters.map((x) => x.fuse)).toEqual([null, null]);
  });

  describe('as the rule module keeps them', () => {
    const owner = () =>
      ({
        marks: [],
        markAt: null,
        markExit: null,
        fuse: null,
      }) as unknown as Fighter;
    const fuse = { ticks: 3, action: 1, offset: 0, z: 2, super: false };

    it('picks the nearest the actor', () => {
      const f = owner();
      const { mark: a } = markMake(f, 100);
      const { mark: b } = markMake(f, 400);
      expect(markPick(f, NEAREST_TO_ME, 380)).toBe(b);
      expect(markPick(f, NEAREST_TO_ME, 120)).toBe(a);
    });

    it('ends a mark, with the objects of it', () => {
      const f = owner();
      const { mark: a } = markMake(f, 100);
      const { mark: b } = markMake(f, 400);
      markPick(f, NEAREST, 100);
      const removed: unknown[] = [];
      const object = { mark: a, onClose: undefined } as never;
      expect(markEnd(f, a, [object], (e) => removed.push(e))).toBe(true);
      expect(removed).toEqual([object]);
      expect(f.marks).toEqual([b]);
      // It still holds the one it took, unlike a third mark's closing.
      expect(f.markAt).toBe(a);
      // One it does not own is none of its to close.
      expect(markEnd(f, a, [], () => undefined)).toBe(false);
    });

    // The move memory cuts an object: a burst takes its mark with it (its own
    // `close` is skipped), any other object just goes.
    it('cuts a burst with its mark, and any other object alone', () => {
      const f = owner();
      const { mark: a } = markMake(f, 100);
      const { mark: b } = markMake(f, 400);
      const hole = { mark: a } as Effect;
      const column = { mark: a, burst: true } as Effect;
      const shot = { mark: undefined } as Effect;
      const removed: Effect[] = [];
      const remove = (e: Effect) => removed.push(e);
      cutObject(f, shot, [shot], remove);
      expect([f.marks, removed]).toEqual([[a, b], [shot]]);
      cutObject(f, hole, [hole, column], remove);
      expect([f.marks, removed]).toEqual([
        [a, b],
        [shot, hole],
      ]);
      removed.length = 0;
      cutObject(f, column, [hole, column], remove);
      // The hole it was out of closes (as its owner's moves read it), then the
      // column goes.
      expect([f.marks, removed]).toEqual([[b], [hole, column]]);
    });

    it('burns for its ticks, then gives the marks it burns on', () => {
      const f = owner();
      const { mark } = markMake(f, 50);
      fuseLight(f, fuse);
      expect(fuseStep(f)).toBeUndefined();
      expect(fuseStep(f)).toBeUndefined();
      const burnt = fuseStep(f);
      expect(burnt).toEqual({ fuse: { ...fuse, ticks: 0 }, marks: [mark] });
      expect(f.fuse).toBeNull();
      expect(fuseStep(f)).toBeUndefined();
    });

    it('lets go when the round is decided', () => {
      const f = owner();
      fuseLight(f, fuse);
      expect(fuseStep(f, true)).toBeUndefined();
      expect(f.fuse).toBeNull();
    });
  });
});
