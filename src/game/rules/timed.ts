import { swapsOf } from '../characters';
import type { Effect, Fighter } from '../matchTypes';

// Authored (HPA-1267): a timed state, the fourth of the match rules TOPPA's
// skills need, kept outside match.ts like the clock. It is written for any
// fighter: a state a move puts the fighter in for a while, which that fighter's
// own moves read and its drawings show, and nothing in it knows what the moves
// change (TOPPA's SPIRAL ON is its first user).
//
// A fighter is in the state or not. A move's `state` event puts it in for
// `ticks` ticks, counting the tick the event runs on, or with 0 ticks until the
// round ends; put in again it starts over, for a new count or, if the new
// event has none, for good. The state ends on its own when its ticks run out,
// the moment the fighter is knocked out, and as the round is decided (a KO of
// either side, time over): a lasting state does not outlive its round either,
// as the next round seats new fighters (nextRound) with none. Nothing an
// opponent does ends it, and the fighter's hits, falls and guards leave it be.
//
// The match holds the state (`Fighter.timed`) and calls in at the `state`
// event, once each active tick (timedStep) and where a script tests a player
// variable (timedRead): the moves read the state through TIMED_VARIABLE, as
// SHUWA's read his lamp through variable 10, 0 with the state off, 1 while a
// timed one runs and 2 while one lasts to the round's end, so a move tests
// `> 0` for the state and `= 2` for the lasting one. The screen reads
// timedSwap through rules/index.ts: the colour swap the fighter's spec names
// for its state (`swaps.state`, the exporter's `stateSwap`), shown on every
// drawing of the fighter while the state runs and gone with it, blinking over
// the last second of a counted one so its end is seen coming. An object bound to
// the state (rules/bound.ts; SPIRAL ON's aura) blinks with it (timedHidden).

// The player variable a move reads the state through (the lamp's is 10, the
// stuck charge's 32, a burning fuse's 34).
export const TIMED_VARIABLE = 33;

// What the variable reads.
export const TIMED_OFF = 0;
export const TIMED_RUNNING = 1;
export const TIMED_LASTING = 2;

// The state: the ticks it has left, or null when it lasts to the round's end.
export interface Timed {
  ticks: number | null;
}

// Puts the fighter in the state for `ticks` ticks (0: until the round ends).
export function timedBegin(f: Fighter, ticks: number) {
  f.timed = { ticks: ticks > 0 ? ticks : null };
}

// One active tick: the state counts down, and ends as its ticks run out, as
// the fighter is out of life or as the round is `decided`.
export function timedStep(f: Fighter, decided = false) {
  const state = f.timed;
  if (!state) return;
  if (decided || f.hp <= 0) f.timed = null;
  else if (state.ticks !== null && --state.ticks <= 0) f.timed = null;
}

// What a move reads of the state: TIMED_OFF, TIMED_RUNNING or TIMED_LASTING;
// undefined for any other player variable.
export function timedRead(f: Fighter, variable: number) {
  if (variable !== TIMED_VARIABLE) return undefined;
  return !f.timed
    ? TIMED_OFF
    : f.timed.ticks === null
      ? TIMED_LASTING
      : TIMED_RUNNING;
}

// The warning before a counted state ends: how many of its last ticks blink,
// and how long each half of a blink lasts.
export const TIMED_WARNING = 100;
export const TIMED_BLINK = 10;

const blinkedOff = ({ ticks }: Timed) =>
  ticks !== null &&
  ticks <= TIMED_WARNING &&
  Math.floor((ticks - 1) / TIMED_BLINK) % 2 === 1;

// The colour swap the fighter's drawings show while it is in the state (its
// spec's `swaps.state`), none outside it, in the dark half of a warning blink
// or for a fighter whose spec names none.
export const timedSwap = (f: Fighter): string | undefined =>
  f.timed && !blinkedOff(f.timed) ? swapsOf(f.who)?.state : undefined;

// Whether an object bound to its owner's state is in that dark half, and so is
// not drawn this tick.
export const timedHidden = (e: Effect, owner: Fighter): boolean =>
  e.bound === 'state' && !!owner.timed && blinkedOff(owner.timed);
