import { exported, script } from '../animations';
import type { Effect } from '../matchTypes';

// Authored (HPA-1360): an object of an authored move whose script says
// `freeze: 'hold'` (SHUWA's ULTRA SLASH ring, moves.json 227 and 227+100)
// holds through a super's freeze, global 6, as the cast's shots hold by their
// own op 0x1f checks: RYUKO's axe zeroes its motion and box and replays its
// display while global 6 is above 0 (PCs 3297–3318). Without it the ring
// drifted on through a flash and struck a fighter the freeze held still: the
// super's user, cutting the super off, or the other side, unable to guard.
//
// match.ts asks at each object step. While the freeze runs the object skips
// its step and keeps still with no box; once it ends, its boxes and motion
// (velocity, acceleration and gravity) come back and it steps on from where it
// held. Its bodies stay, as the axe's do. A freeze can start after the object
// has stepped, when the super's user steps later in the pass (a fighter whose
// hit lifted its priority above the object's), so match.ts asks again before
// the contact and motion passes (freezeCatch).

// What the rule reads of the match: global 6.
export interface FreezeMatch {
  freeze: number;
}

// Whether the object holds this step.
export function freezeHold(match: FreezeMatch, e: Effect): boolean {
  if (!holds(e)) return false;
  if (match.freeze > 0) {
    hold(e);
    return true;
  }
  if (e.held) {
    Object.assign(e, e.held);
    e.held = undefined;
  }
  return false;
}

// Before the contact and motion passes: holds an object that stepped before
// the freeze started this tick.
export function freezeCatch(match: FreezeMatch, e: Effect) {
  if (match.freeze > 0 && holds(e)) hold(e);
}

// Authored (HPA-1010): an afterimage and what it spawns hold too, as the fighter
// it follows does: the freeze stops the moves it plays again. So does (HPA-1080)
// a called afterimage on its way (rules/wake.ts).
function holds(e: Effect) {
  return (
    e.echo !== undefined ||
    e.dash !== undefined ||
    (exported(e.clip, e.who) && script(e.clip, e.who).freeze === 'hold')
  );
}

function hold(e: Effect) {
  const { box, boxes, vx, vy, ax, gravity } = e;
  e.held ??= { box, boxes, vx, vy, ax, gravity };
  Object.assign(e, { box: null, boxes: [], vx: 0, vy: 0, ax: 0, gravity: 0 });
}

// Authored (HPA-1081): an object set down rather than shot (`placed`, a
// grenade), which no clash and no object's body meets (match.ts).
export const isPlaced = (e: Effect) =>
  exported(e.clip, e.who) && Boolean(script(e.clip, e.who).placed);
