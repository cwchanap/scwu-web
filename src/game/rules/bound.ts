import { exported, script } from '../animations';
import type { ObjectKey, ScriptEvent } from '../animations';
import type { Container } from '../characters';
import type { Effect, Fighter } from '../matchTypes';

// Authored (HPA-1267): an object bound to its owner's move. A script the
// original wrote ends its objects itself, by a check of its player's
// variables that its own reactions clear; the authored moves are not so
// wrapped, and the owner's hit reaction or KO is not a script that clears
// anything. An object whose own script holds a `bind` event is tied, as it is
// spawned, to the move its owner is playing then (GIGA DRILL's drill to the
// charge): from its first step, which comes a tick after the spawn, it is gone
// once the owner is no longer in that move, for a reaction, a KO or a
// handler's jump to another, and so a box of it never arms or strikes after.
// The move is the spawner's as it spawns, not the owner's as the object first
// steps: a blow on the spawn tick puts the reaction in first. One spawned by
// an owner that is in no move is bound to none, and goes at once. A bound
// object that outlives its move, as a hole does, is not bound.

const binding = new WeakMap<readonly ScriptEvent[], boolean>();

// Whether the object `clip` of `who` is one a `bind` event ties to its owner's
// move.
export function binds(clip: ObjectKey, who: Container): boolean {
  if (!exported(clip, who)) return false;
  const { events } = script(clip, who);
  let found = binding.get(events);
  if (found === undefined) {
    found = events.some((e) => e.op === 'bind');
    binding.set(events, found);
  }
  return found;
}

// What the owner is playing as it spawns an object bound to it: its move, or
// none (it stands, is hit...), which no later step finds it in.
export const boundTo = (f: Fighter): ObjectKey | null =>
  f.action === 'script' ? f.branch : null;

// Whether the object bound to its owner's move has lost it: one bound to no
// move (null) never had it.
export const boundLost = (e: Effect, f: Fighter): boolean =>
  e.bound !== undefined && (e.bound === null || boundTo(f) !== e.bound);
