import type { Effect, Fighter } from '../matchTypes';
import type { ObjectKey } from '../animations';

// Authored (HPA-1267): the stuck charge, the second of the match rules TOPPA's
// skills need, kept outside match.ts like the clock. It is written for any
// fighter: a charge is only an object a move of its owner sticks to an
// opponent and sets off later, and nothing in it knows what the object draws
// or what it does when it goes off (TOPPA's bit is the object her moves
// stick). The owner's move data calls in at three events (the exporter's
// MOVE_EVENTS):
//
// - stick: the object the event names is stuck to the opponent the move met,
//   at the event's offset from it, and rides it wherever it goes (the
//   effect's `follow`). A fighter has one charge at a time: with one in, a
//   second is not stuck.
// - alter: the charge in enters another script of its own (a move that works
//   it in further plays one).
// - setoff: the charge in is set off, from wherever its owner stands: the
//   object enters its going-off script (the handler of slot 7), and the
//   owner has none in from then on, so it may stick the next.
//
// A charge that nobody sets off falls off CHARGE_TICKS (3 s) after it stuck:
// the object lets go of the opponent and enters its closing script (the
// handler of slot 6), or ends if it has none. Nothing the opponent does shakes
// it off, and a hit on its owner does not either. A charge is gone when the
// round ends, which seats new fighters (nextRound). The match holds it as
// `Fighter.charge`, calls chargeStep once a tick and reads the variable
// CHARGE_VARIABLE through chargeRead.

// How long a charge rides before it falls off: 3 s.
export const CHARGE_TICKS = 300;

// The fighter's variable that reads 1 while it has a charge in, and 0 else
// (selector 0x40 + 32 in a move's `test`, as a script reads the lamp of
// SHUWA's clock): how a move plays one script with a charge in and another
// without it, which is how one command can set a charge off in place of
// sticking another. The rule keeps it, so no move writes it.
export const CHARGE_VARIABLE = 32;

// A fighter's variable as the rule reads it, or undefined for any other.
export const chargeRead = (
  owner: Fighter,
  effects: readonly Effect[],
  index: number,
) =>
  index === CHARGE_VARIABLE ? Number(!!chargeIn(owner, effects)) : undefined;

// A charge in: the object, and how many ticks it has ridden.
export interface Charge {
  effect: Effect;
  age: number;
}

// The charge `owner` has in, if it is still on the stage.
export function chargeIn(
  owner: Fighter,
  effects: readonly Effect[],
): Effect | undefined {
  const charge = owner.charge;
  return charge && effects.includes(charge.effect) ? charge.effect : undefined;
}

// `effect` is stuck, as its owner's charge. False, with nothing kept, when it
// has one in already.
export function chargeStick(
  owner: Fighter,
  effects: readonly Effect[],
  effect: Effect,
) {
  if (chargeIn(owner, effects)) return false;
  owner.charge = { effect, age: 0 };
  return true;
}

// The charge's object leaves its charge state for `next`: its going-off
// script, its closing script or, with none, an end. The charge's own handlers
// are spent either way, so what plays next is its own. One that falls off has
// let go of the opponent, and falls on its own.
function release(
  owner: Fighter,
  effect: Effect,
  next: ObjectKey | undefined,
  remove: (e: Effect) => void,
  falls = false,
) {
  owner.charge = null;
  if (falls) effect.follow = null;
  if (next === undefined) return remove(effect);
  Object.assign(effect, {
    pending: next,
    onSet: undefined,
    onClose: undefined,
  });
}

// The charge in enters `key`, and keeps its handlers.
export function chargeAlter(
  owner: Fighter,
  effects: readonly Effect[],
  key: ObjectKey,
) {
  const effect = chargeIn(owner, effects);
  if (effect) effect.pending = key;
}

// The charge in goes off.
export function chargeSetOff(
  owner: Fighter,
  effects: readonly Effect[],
  remove: (e: Effect) => void,
) {
  const effect = chargeIn(owner, effects);
  if (effect) release(owner, effect, effect.onSet, remove);
}

// One tick: a charge that has ridden its time falls off, and one in a round
// that is `decided` does at once, so it does not ride the loser through the
// win pose; one the stage lost (the round's objects are cleared as it ends) is
// forgotten.
export function chargeStep(
  owner: Fighter,
  effects: readonly Effect[],
  remove: (e: Effect) => void,
  decided = false,
) {
  const effect = chargeIn(owner, effects);
  if (!effect) owner.charge = null;
  else if (decided || ++owner.charge!.age >= CHARGE_TICKS)
    release(owner, effect, effect.onClose, remove, true);
}
