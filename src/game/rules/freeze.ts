import { exported, script } from '../animations';
import type { Effect } from '../match';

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
// held. Its bodies stay, as the axe's do.

// What the rule reads of the match: global 6.
export interface FreezeMatch {
  freeze: number;
}

// Whether the object holds this step.
export function freezeHold(match: FreezeMatch, e: Effect): boolean {
  if (!exported(e.clip, e.who) || script(e.clip, e.who).freeze !== 'hold')
    return false;
  if (match.freeze > 0) {
    const { box, boxes, vx, vy, ax, gravity } = e;
    e.held ??= { box, boxes, vx, vy, ax, gravity };
    Object.assign(e, { box: null, boxes: [], vx: 0, vy: 0, ax: 0, gravity: 0 });
    return true;
  }
  if (e.held) {
    Object.assign(e, e.held);
    e.held = undefined;
  }
  return false;
}
