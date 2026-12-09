import type { Effect, Fighter } from '../match';
import type { ObjectKey } from '../animations';

// Authored (HPA-1267): an object bound to its owner's move. A script the
// original wrote ends its objects itself, by a check of its player's
// variables that its own reactions clear; the authored moves are not so
// wrapped, and the owner's hit reaction or KO is not a script that clears
// anything. The `bind` event the object's own data holds ties it to the move
// its owner is playing as it runs (GIGA DRILL's drill to the charge): the
// step after the owner leaves that move, for a reaction, a KO or a handler's
// jump to another, the object is gone, and a box of it that was out strikes
// no more. A bound object that outlives its move, as a hole does, is not
// bound.

// What the owner is playing as an object `bind`s to it: its move, or none (it
// stands, is hit...), which no later step finds it in.
export const boundTo = (f: Fighter): ObjectKey | null =>
  f.action === 'script' ? f.branch : null;

// Whether the object bound to its owner's move has lost it.
export const boundLost = (e: Effect, f: Fighter): boolean =>
  e.bound !== undefined && boundTo(f) !== e.bound;
