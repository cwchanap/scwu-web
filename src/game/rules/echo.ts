import { echoOf } from '../characters';
import type { EchoMove } from '../characters';
import { FIGHTER_Z, newEffect } from '../matchActors';
import type { Effect, Fighter } from '../matchTypes';
import type { Mark } from './marks';

// Authored (HPA-1010): an afterimage, a match rule kept outside match.ts like
// the clock. A fighter can leave one that performs one of his own moves again
// from a fixed spot; it is an object he owns: it hits, it cannot be hit, and it
// does not stop him acting. The rule is written for any fighter whose spec has
// an `echo` block (spec.json, art/shuwa/README.md "The game's spec"): nothing in
// it knows whose it is (DELTA's ECHO is the first).
//
// What he did. As a script of one of the spec's moves begins (the fighter enters
// it: match.ts calls echoNote), the rule records where he stood, which way he
// faced and the script's id: the first step of a `move` (one of its `starts`)
// begins a recording, and each later step of that move he enters while he plays
// it adds to it, with the tick it began on. The recording stays when he leaves
// the move. He plays it as long as his script is one of the move's steps or
// variants, so the moves of the same button that are not the spec's do not keep
// it up.
//
// When he may. The command may be entered while he plays the recorded move (not
// before the tick the move's `ready` gives for the script he is in, for a move
// that takes him off the screen) and for the spec's `window` ticks after he last
// did, if no afterimage of his is on the stage (one at a time), and otherwise
// not (echoRead, the player variable his move's `veto` reads). A move he makes
// to enter it is itself none of the spec's, so an afterimage is never of an
// afterimage.
//
// The afterimage. The `echo` event of the move makes it (echoMake): an object
// of his, standing where the recording began and facing the way it did, in the
// spec's colour, which enters the steps he took in the order and at the ticks he
// took them, and plays each as its script reads, with no box of its own kind
// answered. It plays these events of the scripts: spawns, motion, sounds, boxes,
// responses and the floor marks of the three-step skill, which are its own, as
// are the objects it spawns, which are afterimages too (the lane lines of
// CRASH INTRUDE appear again 0.5 s ahead of each pass because its script spawns
// them). Every box of it, and of what it spawns, does the spec's percent of the
// script's damage (echoDamage). It does not take a window, a variable, a
// command, a handler, a test, a screen shake, a stop or a colour of the script's:
// those are the fighter's, and it has none. Its hits are guarded and reeling like
// any, but nothing of the fighter's moves with it: no hit-stop of its own blow
// holds him, no cancel window opens for it, and the opponent's move memory
// neither catches nor notes it (match.ts).
//
// It cannot be hit: no body of it is struck, no box of it clashes, and nothing
// targets it (it is no fighter, nor any fighter's target). It goes with the
// round: a KO or a time out removes it, and it is held with the objects of a
// super's freeze.

// The player variable his scripts test (match.ts reads it through echoRead): 1
// while the command may be entered, else 0.
export const ECHO_MAY = 39;

// One step: the script's id and the tick it began on, counted from the move's
// first.
export interface Step {
  key: number;
  at: number;
}

// What the fighter did last of the spec's moves: where it began, the entry he
// made it with, its steps so far, the tick it began on and the last tick he was
// playing it.
export interface Recording {
  move: EchoMove;
  x: number;
  y: number;
  facing: -1 | 1;
  entry: number;
  steps: Step[];
  began: number;
  last: number;
}

// An afterimage as its body and the objects it spawns share it: the damage it
// does, the steps it plays and how many ticks it has run (`next` is the one it
// enters next), and the floor marks of its own, which keep its moves from
// touching the fighter's.
export interface Echo {
  percent: number;
  steps: Step[];
  ticks: number;
  next: number;
  marks: Mark[];
  markAt: Mark | null;
  markExit: number | null;
  body: Effect | null;
}

// The id of a script key: "180+100" is 180 again, past its tick 100.
const idOf = (key: unknown) => Number(String(key).split('+')[0]);

// Whether he plays the recorded move now.
function playing(f: Fighter, rec: Recording) {
  const id = idOf(f.branch);
  return (
    f.action === 'script' &&
    (rec.move.steps.includes(id) || rec.move.variants?.includes(id)) === true
  );
}

// A script of the fighter's begins (match.ts enterSource): the first step of one
// of his spec's moves starts a recording, a later step of it adds to it.
export function echoNote(f: Fighter, key: number, offset: number, now: number) {
  const spec = echoOf(f.who);
  if (!spec || offset) return;
  const start = spec.moves.find((move) => move.starts.includes(key));
  if (start)
    f.recording = {
      move: start,
      x: f.x,
      y: f.y,
      facing: f.facing,
      entry: f.entry,
      steps: [{ key, at: 0 }],
      began: now,
      last: now,
    };
  else if (
    f.recording &&
    playing(f, f.recording) &&
    f.recording.move.steps.includes(key)
  )
    f.recording.steps.push({ key, at: now - f.recording.began });
}

// Once a tick: the tick he last played the move on, which the window counts from.
export function echoStep(f: Fighter, now: number) {
  if (f.recording && playing(f, f.recording)) f.recording.last = now;
}

// Whether he may enter the command now: he has a recording, plays it from its
// `ready` tick on or left it within the spec's window, and no afterimage of his
// is on the stage (`live`).
export function echoMay(f: Fighter, now: number, live: boolean) {
  const spec = echoOf(f.who);
  const rec = f.recording;
  if (!spec || !rec || live) return false;
  if (!playing(f, rec)) return now - rec.last <= spec.window;
  return f.age >= (rec.move.ready?.[idOf(f.branch)] ?? 0);
}

// The player variable `variable` as his scripts read it: whether the command may
// be entered. Undefined for any other, and for a fighter with no afterimage.
export function echoRead(
  f: Fighter,
  variable: number,
  now: number,
  live: boolean,
) {
  if (variable !== ECHO_MAY || !echoOf(f.who)) return undefined;
  return echoMay(f, now, live) ? 1 : 0;
}

// The afterimage of what he last did, standing where it began, in the spec's
// colour and a plane behind him. Not taken by the match: its first step is the
// next tick's. Undefined with no recording.
export function echoMake(f: Fighter, owner: number): Effect | undefined {
  const spec = echoOf(f.who);
  const rec = f.recording;
  if (!spec || !rec) return;
  const echo: Echo = {
    percent: spec.damage,
    steps: rec.steps.map((step) => ({ ...step })),
    ticks: 0,
    next: 1,
    marks: [],
    markAt: null,
    markExit: null,
    body: null,
  };
  const body = newEffect({
    clip: rec.steps[0].key,
    who: f.who,
    age: -1,
    x: rec.x,
    y: rec.y,
    facing: rec.facing,
    z: FIGHTER_Z - 1,
    owner,
    slot: -1,
    color: spec.tint,
    entry: rec.entry,
    echo,
  });
  echo.body = body;
  return body;
}

// The body's step: the script it enters now, if the next step of the recording
// is due, else undefined. Once per tick the body is not held.
export function echoTick(echo: Echo): number | undefined {
  const due = echo.steps[echo.next];
  const key = due && due.at <= echo.ticks ? due.key : undefined;
  if (key !== undefined) echo.next++;
  echo.ticks++;
  return key;
}

// Whether the body has a step still to enter, which keeps it on the stage past
// the end of the script it plays.
export const echoWaits = (echo: Echo) => echo.next < echo.steps.length;

// What the script's events an afterimage plays are: the rest are the fighter's.
const PLAYS = new Set([
  'spawn',
  'motion',
  'sound',
  'box',
  'responses',
  'mark',
  'pick',
  'place',
  'close',
  'bind',
]);
export const echoPlays = (op: string) => PLAYS.has(op);

// A box's damage as the afterimage does it: its percent of it, at least 1 of any
// the box does.
export const echoDamage = (echo: Echo, damage: number) =>
  damage ? Math.max(1, Math.round((damage * echo.percent) / 100)) : 0;
