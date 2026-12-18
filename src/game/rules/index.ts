import type { Color, Pose } from '../animations';
import type { Fighter } from '../matchTypes';
import { armourFlashFrame, armourPose } from './armour';
import { clockPips, clockSwap } from './clock';
import {
  memoryGlow,
  memoryNames,
  memoryRow,
  memorySwap,
  NAME_TICKS,
} from './memory';
import { plantedSink } from './planted';
import { timedSwap } from './timed';
import type { ClockMatch, Pip } from './clock';
import type { Name, ShardState, ShardView } from './memory';

// Authored (HPA-1356): the match rules kept outside match.ts, as the screen
// reads them. Each rule module is plain functions over state the match holds
// (rules/armour.ts: DELTA's armour, worn while he fights; rules/clock.ts: SHUWA's three-minute clock; rules/freeze.ts: authored
// shots holding through a super's freeze; rules/planted.ts: a fighter stuck in
// the floor; rules/timed.ts: a state a fighter is in for a while), and these
// name, for any fighter, what its rules show: a later rule adds its own case
// here.

export { NAME_TICKS };
export type { Name, Pip, ShardState, ShardView };

// What the slot shows: one of two reads, a fighter having at most one.
export type Readout =
  | { pips: Pip[]; shards?: undefined }
  | { shards: ShardView[]; pips?: undefined };

// Which of the fighter's colour swaps (its spec's `swaps`) its drawings show
// this tick, if any (scene.ts): its lamp's, else its timed state's, else its
// memory's (DELTA's crystals: white in his full recall, else dark while he is
// not free).
export const colorSwap = (match: ClockMatch, f: Fighter): string | undefined =>
  clockSwap(match, f) ?? timedSwap(f) ?? memorySwap(f);

// The colour (op 0x23's) the fighter's drawings glow in beyond what the match
// gave them (scene.ts): DELTA's full recall's white glow, else none.
export const glow = (f: Fighter): Color | undefined => memoryGlow(f);

// The names flashing on the stage for the fighter now, in canvas px (scene.ts):
// DELTA's FLASHBACK's cuts say what they were.
export const names = (f: Fighter): readonly Name[] => memoryNames(f);

// The read-out under the fighter's name plate (hud.ts), the one slot of the
// HUD: a row of pips, nearest the face first (SHUWA's clock), else a row of
// shards, nearest the face first (DELTA's memory), else none.
export function readout(match: ClockMatch, f: Fighter): Readout | undefined {
  const pips = clockPips(match, f);
  if (pips) return { pips };
  const shards = memoryRow(f);
  if (shards) return { shards };
  return undefined;
}

// How far the fighter's drawing sinks into the floor, in source pixels, for
// a drawing `height` tall, cut off at the floor line (scene.ts): a planted
// fighter's, else 0.
export const sunk = (f: Fighter, height: number): number =>
  plantedSink(f, height);

// The drawing the fighter shows for `pose` (scene.ts): its armour's twin of
// it while the armour is on, else the pose itself.
export const drawnPose = (f: Fighter, pose: Pose): Pose => armourPose(f, pose);

// The frame drawn over the fighter this tick (scene.ts), placed in source px
// from him: its armour's flash while one plays, else none.
export const overlay = (f: Fighter) => armourFlashFrame(f);
