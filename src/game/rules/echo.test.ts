import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CHARACTERS, guardWalkOf } from '../characters';
import type { EchoSpec, GuardWalk } from '../characters';
import { Match } from '../match';
import type { Effect, Fighter, Input } from '../matchTypes';
import {
  enter,
  knockOut,
  made,
  objects,
  playing,
  scriptsOf,
  spawn,
} from '../testing';
import { ECHO_MAY, echoDamage, echoLose, echoMay, echoRead } from './echo';

// HPA-1010: the afterimage (rules/echo.ts) on its own, for any fighter whose
// spec has an `echo` block, played on KIKI with tiny moves that only these
// tests give her, against RYUKO: nothing of DELTA's is in it (his ECHO, with
// his numbers, is in deltaEcho.test.ts). KIKI's move is three steps, each a
// hit, entered by a punch; her other is a run with a sound; her third makes a
// floor mark.
const A = 99100; // the first step: 40 ticks, a hit of 40, a shot, a sound
const B = 99101; // the second, a hit of 30, entered by a punch
const C = 99102; // the third, a hit of 10, entered by a punch
const SHOT = 99103; // the object A spawns: 40 ticks, a hit of 20
const ECHOER = 99104; // her command: makes the afterimage, if she may
const OTHER = 99105; // a move that is none of the spec's, 20 ticks
const RUN = 99106; // a run forward of 30 ticks, with a body, a sound
const SPOT = 99107; // makes a floor mark
const DOT = 99108; // the mark's object, 20 ticks
const STRIKE = 99109; // RYUKO's: a hit of 10 reaching 150 in front of him
const ZERO = 99110; // a box that hurts nobody, 20 ticks
const THEIRS = 99111; // RYUKO's: the same box
const HIT = 99112; // a run of 40 ticks with a hit of 30 at its tick 8: on a hit or a guard, it stops
const STOPPED = 99113; // what HIT goes on as: 30 ticks standing, a sound
const GUARD = 99114; // her guard's raise, as a guardWalk spec names it
const P = 99120; // a move of three steps: 10 ticks, then Q, which at once enters R
const Q = 99121; // its second step: its first tick jumps to R
const R = 99122; // its third: a sound at its first tick, a hit of 5
const GATED = 99123; // a move that may be echoed only from its tick 8: 40 ticks
const SCRIPTS = [
  A,
  B,
  C,
  SHOT,
  ECHOER,
  OTHER,
  RUN,
  SPOT,
  DOT,
  ZERO,
  HIT,
  STOPPED,
  P,
  Q,
  R,
  GATED,
];
const OWNER = 'kiki';
// The punch that enters each next step: 20 ticks to press it.
const PUNCH = [12289, 8320];
const LIGHT = [1, 1, 2, 22, 23, 2];
const BODY = [{ x: -20, y: -100, w: 40, h: 100, kind: 3, taken: 100 }];
const hit = (damage: number, t: number, x = 75, w = 75) => [
  { t: t - 1, op: 'responses', ids: LIGHT },
  { t, op: 'box', slot: 0, x, y: -125, w, h: 125, kind: 7, damage },
  { t: t + 2, op: 'box', slot: 0, x: 0, y: 0, w: 0, h: 0, kind: 0, damage: 0 },
];
const next = (t: number, action: number) => ({
  t,
  op: 'command',
  action,
  offset: 0,
  window: 20,
  steps: PUNCH,
});
const move = (vx: number) => ({
  op: 'motion',
  ax: 0,
  vx,
  vy: 0,
  ay: 0,
  flags: 0,
});
const SPEC: EchoSpec = {
  window: 100,
  damage: 70,
  tint: { mode: 0, r: -18, g: 2, b: -18, fade: 0 },
  moves: [
    // C may be echoed only from its tick 8.
    { starts: [A], steps: [A, B, C], ready: { [C]: 8 } },
    { starts: [RUN], steps: [RUN] },
    { starts: [SPOT], steps: [SPOT] },
    { starts: [ZERO], steps: [ZERO] },
    { starts: [HIT], steps: [HIT], variants: [STOPPED] },
    { starts: [P], steps: [P, Q, R] },
    // GATED may be echoed only from its own tick 8.
    { starts: [GATED], steps: [GATED], ready: { [GATED]: 8 } },
  ],
};
// Her guard, as a spec writes it: the key's entry enters `raise`. Only `raise`
// is a script she plays (the other three are never entered).
const WALL: GuardWalk = {
  key: 'ex',
  raise: GUARD,
  stance: 99115,
  walk: 99116,
  drop: 99117,
};
const roster = CHARACTERS[OWNER] as { echo?: EchoSpec; guardWalk?: GuardWalk };

beforeAll(() => {
  const data = scriptsOf(OWNER);
  data[A] = made(
    OWNER,
    [40],
    [
      // The fighter's own: none of these runs in an afterimage.
      { t: 0, op: 'variable', index: 5, value: 1 },
      { t: 0, op: 'window', mode: 2, type: 1, min: 0, max: 0, action: 88888 },
      { t: 2, op: 'stop', self: 6, other: 6 },
      { t: 3, op: 'local', index: 1, value: 7, add: false },
      { t: 6, op: 'sound', index: 11 },
      ...hit(40, 10),
      {
        t: 12,
        op: 'spawn',
        flags: 1,
        action: SHOT,
        offset: 0,
        x: 50,
        y: 0,
        slot: 0,
        z: 0,
        busy: 0,
        busyOffset: 0,
      },
      next(24, B),
    ],
  );
  data[B] = made(OWNER, [40], [...hit(30, 4), next(24, C)]);
  data[C] = made(OWNER, [40], hit(10, 4));
  data[SHOT] = made(OWNER, [40], [move(300), ...hit(20, 1, 0, 30)]);
  // As DELTA's ECHO reads it: nothing is made while he may not.
  data[ECHOER] = made(
    OWNER,
    [6],
    [
      {
        t: 0,
        op: 'test',
        selector: 0x40 + ECHO_MAY,
        compare: 3,
        value: 1,
        action: OTHER,
        offset: 0,
      },
      { t: 0, op: 'echo' },
    ],
  );
  data[ECHOER].frames[0].body = BODY;
  data[OTHER] = made(OWNER, [20], []);
  data[RUN] = made(
    OWNER,
    [30],
    [
      { t: 2, op: 'sound', index: 12 },
      { t: 2, ...move(450) },
      { t: 20, ...move(0) },
    ],
  );
  data[RUN].frames[0].body = BODY;
  data[SPOT] = made(
    OWNER,
    [2],
    [{ t: 0, op: 'mark', action: DOT, offset: 0, z: 78 }],
  );
  data[DOT] = made(OWNER, [20], []);
  scriptsOf('ryuko')[STRIKE] = made('ryuko', [20], hit(10, 2));
  const none = [
    {
      t: 0,
      op: 'box',
      slot: 0,
      x: 0,
      y: -125,
      w: 75,
      h: 125,
      kind: 7,
      damage: 0,
    },
  ];
  data[ZERO] = made(OWNER, [20], none);
  // A lunge that stops where it lands, as DELTA's do, and a stop that sounds.
  data[HIT] = made(
    OWNER,
    [40],
    [
      { t: 0, ...move(450) },
      { t: 8, op: 'handler', slot: 2, action: STOPPED, offset: 0 },
      { t: 8, op: 'handler', slot: 3, action: STOPPED, offset: 0 },
      ...hit(30, 8),
    ],
  );
  data[HIT].frames[0].body = BODY;
  data[STOPPED] = made(
    OWNER,
    [30],
    [
      { t: 0, ...move(0) },
      { t: 0, op: 'sound', index: 13 },
    ],
  );
  scriptsOf('ryuko')[THEIRS] = made('ryuko', [20], none);
  data[GUARD] = made(OWNER, [20], []);
  // A step that leaves at once for the next, as a chain's can: both are on the
  // recording at the same tick.
  const leave = (t: number, action: number) => ({
    t,
    op: 'test',
    selector: 0,
    compare: 3,
    value: 1,
    action,
    offset: 0,
  });
  data[P] = made(OWNER, [30], [leave(10, Q)]);
  data[Q] = made(OWNER, [20], [leave(0, R)]);
  data[R] = made(OWNER, [30], [{ t: 0, op: 'sound', index: 14 }, ...hit(5, 4)]);
  data[GATED] = made(OWNER, [40], []);
  data[GATED].frames[0].body = BODY;
  roster.echo = SPEC;
  roster.guardWalk = WALL;
});

afterAll(() => {
  for (const key of SCRIPTS) delete scriptsOf(OWNER)[key];
  delete scriptsOf('ryuko')[STRIKE];
  delete scriptsOf('ryuko')[THEIRS];
  delete roster.echo;
  delete roster.guardWalk;
});

// A press of the punch, 3 ticks before the `command` of A and B looks for it.
const chain = (f: Fighter) =>
  f.action === 'script' &&
  [A, B].includes(Number(f.branch)) &&
  f.age === 21 &&
  !f.hitStop;

// KIKI on side `side`, RYUKO `gap` canvas px in front of her, past the intro.
function rig(side: 0 | 1 = 0, gap = 120) {
  const match = new Match(
    'practice',
    false,
    3,
    side ? ['ryuko', OWNER] : [OWNER, 'ryuko'],
  );
  while (match.roundTicks <= match.fightTick) match.step({}, {});
  const f = match.fighters[side];
  const o = match.fighters[1 - side];
  o.x = f.x + gap * f.facing;
  const step = (mine: Input = {}, theirs: Input = {}) =>
    side ? match.step(theirs, mine) : match.step(mine, theirs);
  // Steps `ticks` ticks, her punch when `press` says, and notes the life
  // RYUKO lost at each.
  const run = (
    ticks: number,
    press: (f: Fighter) => boolean = () => false,
    theirs: Input = {},
  ) => {
    const lost: number[] = [];
    for (let t = 0; t < ticks; t++) {
      const before = o.hp;
      step(press(f) ? { punch: true } : {}, theirs);
      lost.push(before - o.hp);
    }
    return lost;
  };
  const body = () => match.effects.find((e): e is Effect => e.echo?.body === e);
  // Her move from `first` to its end, a punch for each step, and the life
  // RYUKO lost at each tick. She is left on the tick she is free.
  const play = (first = A, limit = 400) => {
    enter(match, f, first);
    const lost: number[] = [];
    for (let t = 0; t < limit; t++) {
      lost.push(...run(1, chain));
      if (f.action === 'idle') break;
    }
    return lost;
  };
  return { match, f, o, step, run, body, play, side };
}
type Rig = ReturnType<typeof rig>;

// RYUKO put in front of where the afterimage stands, as it was in reach of the
// move the first time, with all his life.
const meet = (r: Rig, gap = 120) => {
  const rec = r.f.recording!;
  r.o.x = rec.x + gap * rec.facing;
  r.o.hp = 500;
};
const drops = (lost: number[]) => lost.filter(Boolean);
// A guard against what stands where she did: held away from her.
const guarding = (r: Rig): Input => {
  const toward = r.f.recording!.facing === 1;
  return toward ? { right: true } : { left: true };
};

describe.each([0, 1] as const)('the afterimage, as player %i', (side) => {
  describe('what he did', () => {
    it('records where the first step began, which way he faced and the entry', () => {
      const r = rig(side);
      r.f.x += 33;
      r.f.entry = 7;
      enter(r.match, r.f, A);
      expect(r.f.recording).toMatchObject({
        move: SPEC.moves[0],
        x: r.f.x,
        y: r.f.y,
        facing: r.f.facing,
        entry: 7,
        steps: [{ key: A, at: 0 }],
      });
    });

    it('adds each later step he enters with the tick it began on, and keeps them when he leaves the move', () => {
      const r = rig(side);
      enter(r.match, r.f, A);
      const { began } = r.f.recording!;
      r.run(160, chain);
      const steps = r.f.recording!.steps;
      expect(steps.map((s) => s.key)).toEqual([A, B, C]);
      // Each a step of 24 ticks and more (a hit's stop holds the script).
      expect(steps[0].at).toBe(0);
      expect(steps[1].at).toBeGreaterThanOrEqual(24);
      expect(steps[2].at - steps[1].at).toBeGreaterThanOrEqual(24);
      expect(r.f.action).toBe('idle');
      expect(r.f.recording!.began).toBe(began);
      expect(r.f.recording!.steps).toEqual(steps);
    });

    it('starts again when he begins the first step again, and a move that is none of the spec’s changes nothing', () => {
      const r = rig(side);
      r.play();
      expect(r.f.recording!.steps).toHaveLength(3);
      enter(r.match, r.f, OTHER);
      r.run(5);
      expect(r.f.recording!.steps).toHaveLength(3);
      r.f.x += 40;
      enter(r.match, r.f, A);
      expect(r.f.recording!.steps).toEqual([{ key: A, at: 0 }]);
      expect(r.f.recording!.x).toBe(r.f.x);
    });

    it('is of the last move: one that is none of the spec’s, entered as a command, ends it, and being refused or being none of the commands does not', () => {
      const r = rig(side);
      r.play();
      const recording = r.f.recording!;
      // A script he enters other than by a command (a reaction, a jump) is
      // not asked of the rule.
      enter(r.match, r.f, OTHER);
      expect(r.f.recording).toBe(recording);
      echoLose(r.f, OTHER);
      expect(r.f.recording).toBeNull();
      // One of the spec's moves, a first step or a later, keeps it.
      r.play();
      for (const key of [A, B, C, RUN, HIT, STOPPED]) {
        echoLose(r.f, key);
        expect(r.f.recording).not.toBeNull();
      }
      // No spec, no recording to end: whatever it holds is left as it is.
      r.o.recording = structuredClone(r.f.recording);
      const theirs = r.o.recording;
      echoLose(r.o, OTHER);
      expect(r.o.recording).toBe(theirs);
    });

    it('guarding does not end it: the move the spec’s guardWalk raises is no move of his that replaces it', () => {
      const r = rig(side);
      r.play();
      const recording = r.f.recording!;
      expect(guardWalkOf(OWNER)!.raise).toBe(GUARD);
      echoLose(r.f, GUARD);
      expect(r.f.recording).toBe(recording);
      // It is read from the spec: any other move that is none of the spec's
      // still ends it.
      echoLose(r.f, OTHER);
      expect(r.f.recording).toBeNull();
      // And a fighter whose spec has no guardWalk is not spared by the number.
      r.play();
      delete roster.guardWalk;
      echoLose(r.f, GUARD);
      expect(r.f.recording).toBeNull();
      roster.guardWalk = WALL;
    });

    it('a later step of a move he did not start adds nothing', () => {
      const r = rig(side);
      enter(r.match, r.f, B);
      expect(r.f.recording).toBeNull();
    });
  });

  describe('when he may', () => {
    it('may while he plays the move, and for the spec’s window after, counted from the last tick he played it', () => {
      const r = rig(side);
      expect(echoMay(r.f, r.match.roundTicks, false)).toBe(false);
      enter(r.match, r.f, A);
      r.run(10);
      expect(echoMay(r.f, r.match.roundTicks, false)).toBe(true);
      r.run(60);
      expect(r.f.action).toBe('idle');
      const { last } = r.f.recording!;
      expect(r.match.roundTicks - last).toBeLessThan(SPEC.window);
      expect(echoMay(r.f, last + SPEC.window, false)).toBe(true);
      expect(echoMay(r.f, last + SPEC.window + 1, false)).toBe(false);
    });

    it('a move that is none of the spec’s does not keep it up', () => {
      const r = rig(side);
      r.play();
      const { last } = r.f.recording!;
      enter(r.match, r.f, OTHER);
      r.run(30);
      expect(r.f.action).toBe('idle');
      expect(r.f.recording!.last).toBe(last);
    });

    it('not before the `ready` tick of the script he plays, and never with an afterimage on the stage', () => {
      const r = rig(side, 600);
      enter(r.match, r.f, A);
      r.f.recording!.steps.push({ key: C, at: 10 });
      enter(r.match, r.f, C);
      expect(echoMay(r.f, r.match.roundTicks, false)).toBe(false);
      r.run(7);
      expect(echoMay(r.f, r.match.roundTicks, false)).toBe(false);
      r.run(1);
      expect(echoMay(r.f, r.match.roundTicks, false)).toBe(true);
      expect(echoMay(r.f, r.match.roundTicks, true)).toBe(false);
    });

    it('a move left before its `ready` tick opens no window: what he never did is not repeated', () => {
      for (const left of [0, 3, 7]) {
        const r = rig(side);
        enter(r.match, r.f, GATED);
        r.run(left);
        // Out of it before it is ready (hit, say), for good: no tick of it counted.
        enter(r.match, r.f, OTHER);
        r.run(5);
        expect(r.f.recording!.last, String(left)).toBe(-Infinity);
        expect(echoMay(r.f, r.match.roundTicks, false), String(left)).toBe(
          false,
        );
        // Nor does the window come with the time: it is not one to wait for.
        r.run(40);
        expect(echoMay(r.f, r.match.roundTicks, false), String(left)).toBe(
          false,
        );
      }
    });

    it('a move left from its `ready` tick on opens the window, counted from the last tick he was past it', () => {
      const r = rig(side);
      enter(r.match, r.f, GATED);
      r.run(8);
      // Past the tick (his age counts the tick the step is on): ready, and the
      // window counts from the ticks he plays from there.
      r.run(3);
      expect(echoMay(r.f, r.match.roundTicks, false)).toBe(true);
      const { last } = r.f.recording!;
      expect(last).toBeGreaterThan(r.f.recording!.began);
      enter(r.match, r.f, OTHER);
      r.run(1);
      expect(r.f.recording!.last).toBeLessThanOrEqual(last + 1);
      expect(echoMay(r.f, r.f.recording!.last + SPEC.window, false)).toBe(true);
      expect(echoMay(r.f, r.f.recording!.last + SPEC.window + 1, false)).toBe(
        false,
      );
    });

    it('is the player variable his scripts read, for him and no other, and asks whether an afterimage stands only then', () => {
      const r = rig(side);
      enter(r.match, r.f, A);
      r.run(10);
      const now = r.match.roundTicks;
      expect(echoRead(r.f, ECHO_MAY, now, () => false)).toBe(1);
      expect(echoRead(r.f, ECHO_MAY, now, () => true)).toBe(0);
      const never = () => {
        throw new Error('asked');
      };
      expect(echoRead(r.f, ECHO_MAY + 1, now, never)).toBeUndefined();
      expect(echoRead(r.o, ECHO_MAY, now, never)).toBeUndefined();
      expect(echoMay(r.o, now, false)).toBe(false);
    });
  });

  describe('the afterimage', () => {
    it('stands where the move began, facing as it did, in the spec’s colour, and is no fighter', () => {
      const r = rig(side);
      enter(r.match, r.f, RUN);
      const { x, y, facing } = r.f;
      r.run(40);
      expect(r.f.x).not.toBe(x);
      const steps = structuredClone(r.f.recording!.steps);
      enter(r.match, r.f, ECHOER);
      const body = r.body()!;
      expect(body).toMatchObject({
        x,
        y,
        facing,
        owner: side,
        color: SPEC.tint,
        who: OWNER,
      });
      expect(r.match.fighters).toHaveLength(2);
      expect(body.echo!.steps).toEqual(steps);
    });

    it('makes nothing with no recording, and not while one stands', () => {
      const r = rig(side);
      enter(r.match, r.f, ECHOER);
      r.run(10);
      expect(r.body()).toBeUndefined();
      r.play();
      enter(r.match, r.f, ECHOER);
      r.run(10);
      expect(r.body()).toBeDefined();
      const first = r.body();
      enter(r.match, r.f, ECHOER);
      r.run(10);
      expect(r.match.effects.filter((e) => e.echo?.body === e)).toEqual([
        first,
      ]);
      expect(playing(r.f)).toBe(OTHER);
    });

    it('is one at a time while anything it spawned is on the stage too: a shot that outlasts the body keeps a second one from being made', () => {
      const r = rig(side, 600);
      r.play();
      enter(r.match, r.f, ECHOER);
      const body = r.body()!;
      for (let t = 0; t < 200 && r.match.effects.includes(body); t++) r.run(1);
      expect(r.match.effects.includes(body)).toBe(false);
      // A shot of its own that flies on after it (a move whose objects do not
      // follow the body), tagged as everything the afterimage spawns is.
      const shot = spawn(r.match, side, SHOT, { x: r.f.x, y: 0 });
      shot.echo = body.echo;
      // A new move and the command, with the shot in flight: nothing is made.
      r.play(RUN);
      expect(r.f.recording).not.toBeNull();
      expect(echoRead(r.f, ECHO_MAY, r.match.roundTicks, () => true)).toBe(0);
      enter(r.match, r.f, ECHOER);
      expect(playing(r.f)).toBe(OTHER);
      expect(r.body()).toBeUndefined();
      // Once the last of it is gone he may.
      for (let t = 0; t < 200 && r.match.effects.includes(shot); t++) r.run(1);
      expect(r.match.effects.some((e) => e.echo)).toBe(false);
      r.f.recording!.last = r.match.roundTicks;
      enter(r.match, r.f, ECHOER);
      expect(r.body()).toBeDefined();
    });

    it('enters steps recorded on the same tick on that tick, in the order he took them', () => {
      const r = rig(side, 600);
      enter(r.match, r.f, P);
      r.run(80);
      expect(r.f.recording!.steps).toEqual([
        { key: P, at: 0 },
        { key: Q, at: 10 },
        { key: R, at: 10 },
      ]);
      enter(r.match, r.f, ECHOER);
      const body = r.body()!;
      const seen: [number, number][] = [];
      for (let t = 0; t < 100 && r.match.effects.includes(body); t++) {
        const id = Number(String(body.clip).split('+')[0]);
        if (seen.at(-1)?.[1] !== id) seen.push([body.echo!.ticks, id]);
        r.run(1);
      }
      // R is where it is on the tick Q is entered: the tick after the 10th it
      // has run, not one later.
      expect(seen.map(([, id]) => id)).toEqual([P, R]);
      expect(seen[1][0]).toBe(11);
      expect(body.echo!.next).toBe(3);
    });

    it('is used up as it is made: a second command needs a new move, and it is made again from that', () => {
      const r = rig(side, 600);
      r.play();
      enter(r.match, r.f, ECHOER);
      expect(r.f.recording).toBeNull();
      expect(echoMay(r.f, r.match.roundTicks, false)).toBe(false);
      for (let t = 0; t < 200 && r.body(); t++) r.run(1);
      expect(r.body()).toBeUndefined();
      enter(r.match, r.f, ECHOER);
      r.run(10);
      expect(r.body()).toBeUndefined();
      r.play(RUN);
      enter(r.match, r.f, ECHOER);
      expect(Number(String(r.body()!.clip).split('+')[0])).toBe(RUN);
    });

    it('is never of an afterimage: the move that makes it is none of the spec’s, and leaves nothing to make one from', () => {
      const r = rig(side);
      r.play(RUN);
      enter(r.match, r.f, ECHOER);
      expect(r.f.recording).toBeNull();
      r.run(80);
      expect(r.body()).toBeUndefined();
      expect(r.f.recording).toBeNull();
    });

    it('plays each step at the tick he took it, and goes when the last is done', () => {
      const r = rig(side, 600);
      r.play();
      expect(r.f.action).toBe('idle');
      const { steps } = r.f.recording!;
      expect(steps.map((s) => s.key)).toEqual([A, B, C]);
      enter(r.match, r.f, ECHOER);
      r.run(1);
      const body = r.body()!;
      const seen: [number, number][] = [];
      for (let t = 0; t < 300 && r.match.effects.includes(body); t++) {
        const key = Number(String(body.clip).split('+')[0]);
        if (seen.at(-1)?.[1] !== key) seen.push([body.echo!.ticks - 1, key]);
        r.run(1);
      }
      expect(seen.map(([, key]) => key)).toEqual([A, B, C]);
      expect(seen.slice(1).map(([tick]) => tick)).toEqual(
        steps.slice(1).map((s) => s.at),
      );
      expect(r.match.effects.includes(body)).toBe(false);
      expect(r.match.effects.filter((e) => e.echo)).toEqual([]);
    });

    it('moves and sounds as the script does', () => {
      const r = rig(side, 600);
      r.play(RUN);
      const { x } = r.f.recording!;
      enter(r.match, r.f, ECHOER);
      const body = r.body()!;
      const sounds: number[] = [];
      for (let t = 0; t < 30; t++) {
        r.run(1);
        for (const s of r.match.sounds)
          if (s.owner === side) sounds.push(s.index);
      }
      expect(sounds).toContain(12);
      expect((body.x - x) * body.facing).toBeGreaterThan(0);
    });

    it('takes the branch of its blow as the script does: a hit or a guard stops the move where it lands, a whiff runs on', () => {
      const run = (gap: number, guard: boolean) => {
        const r = rig(side, gap);
        enter(r.match, r.f, HIT);
        r.run(1);
        const theirs: Input = guard ? guarding(r) : {};
        r.run(59, () => false, theirs);
        const { x } = r.f.recording!;
        // Where it began, with RYUKO in front of it as the move found him.
        r.f.x = x - 400 * r.f.facing;
        r.o.x = x + gap * r.f.facing;
        r.o.hp = 500;
        r.run(60, () => false, theirs);
        r.o.x = x + gap * r.f.facing;
        enter(r.match, r.f, ECHOER);
        const body = r.body()!;
        const clips: unknown[] = [];
        const at: number[] = [];
        for (let t = 0; t < 40; t++) {
          r.run(1, () => false, theirs);
          if (clips.at(-1) !== body.clip) clips.push(body.clip);
          at.push((body.x - x) * body.facing);
        }
        return { clips, at };
      };
      for (const guard of [false, true]) {
        const stopped = run(120, guard);
        expect(stopped.clips).toEqual([HIT, STOPPED]);
        // It stood where it landed: the same place to the end.
        expect(stopped.at.at(-1)).toBe(stopped.at.at(-10));
      }
      // And out of reach it ran on, as he did.
      const whiff = run(600, false);
      expect(whiff.clips).toEqual([HIT]);
      expect(whiff.at.at(-1)).toBeGreaterThan(run(120, false).at.at(-1)! + 100);
    });

    it('keeps inside the stage’s ends, as the fighter does', () => {
      const r = rig(side, 600);
      const ends = (r.match as unknown as { stageWidth: number }).stageWidth;
      r.f.x = r.f.facing === 1 ? (ends - 70) * 1.5 : 70 * 1.5;
      r.o.x = r.f.x - 600 * r.f.facing;
      r.play(RUN);
      enter(r.match, r.f, ECHOER);
      const body = r.body()!;
      r.run(30);
      expect(body.x).toBeGreaterThanOrEqual(50 * 1.5);
      expect(body.x).toBeLessThanOrEqual((ends - 50) * 1.5);
    });
  });

  describe('what it does', () => {
    it('hits for the spec’s percent of each box, a spawned object’s too, as the move did', () => {
      const real = rig(side);
      const realDrops = drops(real.play());
      expect(realDrops.sort((a, b) => a - b)).toEqual([10, 20, 30, 40]);
      // The same from where it began, with RYUKO out of reach of the move
      // itself and in reach of the afterimage.
      const r = rig(side, 600);
      r.play();
      meet(r);
      enter(r.match, r.f, ECHOER);
      const lost = drops(r.run(200));
      expect(lost.sort((a, b) => a - b)).toEqual([7, 14, 21, 28]);
      expect(r.body()).toBeUndefined();
    });

    it('does at least 1 for any box that hurts, and nothing for one that does not', () => {
      const echo = { percent: 70 } as Parameters<typeof echoDamage>[0];
      expect(echoDamage(echo, 40)).toBe(28);
      expect(echoDamage(echo, 15)).toBe(11);
      expect(echoDamage(echo, 1)).toBe(1);
      expect(echoDamage(echo, 0)).toBe(0);
    });

    it('can be guarded, and does the percent of the move’s chip', () => {
      const real = rig(side);
      enter(real.match, real.f, A);
      const held = guarding(real);
      const chipped = drops(real.run(30, () => false, held));
      expect(chipped.length).toBeGreaterThan(0);
      expect(real.o.action).not.toBe('idle');
      const r = rig(side, 600);
      r.play();
      meet(r);
      enter(r.match, r.f, ECHOER);
      const echoed = drops(r.run(30, () => false, held));
      expect(echoed.length).toBe(chipped.length);
      expect(echoed.reduce((a, b) => a + b)).toBeLessThan(
        chipped.reduce((a, b) => a + b),
      );
      expect(r.o.action).not.toBe('idle');
    });

    it('takes nothing of the fighter’s: no stop, no window, no variable, no contact, and he acts at once', () => {
      const r = rig(side, 600);
      r.play();
      meet(r);
      expect(r.f.variables[5]).toBe(1);
      r.f.variables[5] = 0;
      enter(r.match, r.f, ECHOER);
      r.run(1);
      // Past the echo's own 6 ticks he does as he likes.
      enter(r.match, r.f, OTHER);
      const lost: number[] = [];
      for (let t = 0; t < 120; t++) {
        lost.push(...r.run(1));
        expect(r.f.hitStop).toBe(0);
        expect(r.f.contact).toBeFalsy();
        expect(r.f.window).toBeNull();
        expect(r.f.variables[5]).toBe(0);
        expect(r.f.caught).toBeFalsy();
      }
      expect(drops(lost).length).toBe(4);
      expect(playing(r.f)).not.toBe(A);
    });

    it('registers none of the fighter’s object slots, nor takes his over', () => {
      const r = rig(side, 600);
      r.play();
      const mine = spawn(
        r.match,
        side,
        SHOT,
        { x: r.f.x, y: 0, facing: r.f.facing },
        0,
      );
      meet(r);
      enter(r.match, r.f, ECHOER);
      for (let t = 0; t < 30; t++) {
        r.run(1);
        const shots = objects(r.match, SHOT, side);
        expect(shots).toContain(mine);
        expect(shots.filter((e) => e.echo).every((e) => e.slot === -1)).toBe(
          true,
        );
      }
      expect(objects(r.match, SHOT).some((e) => e.echo)).toBe(true);
    });
  });

  describe('what cannot touch it', () => {
    // RYUKO beside where a RUN stands, striking it.
    const striking = () => {
      const r = rig(side, 100);
      enter(r.match, r.f, RUN);
      r.run(40);
      r.f.x += 1000 * r.f.facing;
      const rec = r.f.recording!;
      r.o.x = rec.x - 100 * rec.facing;
      r.o.facing = rec.facing;
      return r;
    };

    it('is not struck: nothing is caught, as an ordinary object of the same body is', () => {
      const control = striking();
      const body = spawn(
        control.match,
        side,
        RUN,
        {
          x: control.f.recording!.x,
          y: 0,
          facing: control.f.recording!.facing,
        },
        1,
      );
      enter(control.match, control.o, STRIKE);
      control.run(4);
      expect(control.o.caught).toBe(body);

      const r = striking();
      enter(r.match, r.f, ECHOER);
      expect(r.body()).toBeDefined();
      enter(r.match, r.o, STRIKE);
      for (let t = 0; t < 6; t++) {
        r.run(1);
        expect(r.o.caught).toBeFalsy();
      }
      expect(r.f.hp).toBe(r.f.hp);
    });

    it('is not pushed by him, and is not a fighter to target or end the round', () => {
      const r = striking();
      enter(r.match, r.f, ECHOER);
      const body = r.body()!;
      r.o.x = body.x + 1;
      const x = body.x;
      r.run(2);
      expect(Math.abs(body.x - x)).toBeLessThan(10);
      expect(r.match.fighters).toHaveLength(2);
      expect(r.f.target).toBe(r.o);
      expect(r.o.target).toBe(r.f);
    });

    it('clashes with no box: boxes that cancel each other, as an ordinary object’s do, stay', () => {
      const setup = () => {
        const r = rig(side, 600);
        r.play(ZERO);
        const rec = r.f.recording!;
        r.f.x += 600 * rec.facing;
        r.o.x = rec.x;
        r.o.facing = rec.facing;
        return { r, rec };
      };
      const control = setup();
      const object = spawn(
        control.r.match,
        side,
        ZERO,
        { x: control.rec.x, y: 0, facing: control.rec.facing },
        1,
      );
      enter(control.r.match, control.r.o, THEIRS);
      control.r.run(2);
      expect(object.box).toBeNull();
      expect(control.r.o.box).toBeNull();

      const { r } = setup();
      enter(r.match, r.f, ECHOER);
      const body = r.body()!;
      enter(r.match, r.o, THEIRS);
      r.run(2);
      expect(body.box).not.toBeNull();
      expect(r.o.box).not.toBeNull();
    });

    it('lets a hit on him work as ever, and goes on', () => {
      const r = rig(side, 600);
      r.play();
      const rec = r.f.recording!;
      r.f.x = rec.x + 300 * rec.facing;
      r.o.x = r.f.x + 100 * rec.facing;
      r.o.facing = -rec.facing as 1 | -1;
      enter(r.match, r.f, ECHOER);
      r.run(1);
      const body = r.body()!;
      const hp = r.f.hp;
      enter(r.match, r.o, STRIKE);
      r.run(12);
      expect(r.f.hp).toBeLessThan(hp);
      expect(r.f.action).not.toBe('idle');
      expect(r.match.effects.includes(body)).toBe(true);
      expect(body.echo!.ticks).toBeGreaterThan(10);
    });

    it('is removed with the round, and its hits stop with it', () => {
      const r = rig(side, 600);
      r.play();
      meet(r);
      enter(r.match, r.f, ECHOER);
      r.run(5);
      expect(r.body()).toBeDefined();
      knockOut(r.match, r.o, r.f);
      r.run(2);
      expect(r.match.effects.filter((e) => e.echo)).toEqual([]);
      const hp = r.o.hp;
      r.run(100);
      expect(r.o.hp).toBe(hp);
    });

    it('is held, as the other objects are, while a super freezes the match', () => {
      const r = rig(side, 600);
      r.play();
      meet(r);
      enter(r.match, r.f, ECHOER);
      r.run(5);
      const body = r.body()!;
      const { ticks } = body.echo!;
      r.match.freeze = 10;
      r.run(8);
      expect(body.echo!.ticks).toBe(ticks);
      r.run(30);
      expect(body.echo!.ticks).toBeGreaterThan(ticks);
    });
  });

  describe('its floor marks', () => {
    it('are its own: they neither add to his nor take one of his', () => {
      const r = rig(side, 600);
      r.play(SPOT);
      const marks = r.f.marks.length;
      expect(marks).toBe(1);
      enter(r.match, r.f, ECHOER);
      const body = r.body()!;
      r.run(10);
      expect(r.f.marks).toHaveLength(marks);
      expect(body.echo!.marks).toHaveLength(1);
      r.run(40);
      expect(r.f.marks).toHaveLength(marks);
    });
  });
});
