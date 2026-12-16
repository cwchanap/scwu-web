import type { Pose } from '../animations';
import type { Fighter } from '../matchTypes';
import { armourFlashFrame, armourPose } from './armour';
import { clockPips, clockSwap } from './clock';
import { memoryRow, memorySwap } from './memory';
import { plantedSink } from './planted';
import { timedSwap } from './timed';
import type { ClockMatch, Pip } from './clock';
import type { ShardState, ShardView } from './memory';

// Authored (HPA-1356): the match rules kept outside match.ts, as the screen
// reads them. Each rule module is plain functions over state the match holds
// (rules/armour.ts: DELTA's armour, worn while he fights; rules/clock.ts: SHUWA's three-minute clock; rules/freeze.ts: authored
// shots holding through a super's freeze; rules/planted.ts: a fighter stuck in
// the floor; rules/timed.ts: a state a fighter is in for a while), and these
// name, for any fighter, what its rules show: a later rule adds its own case
// here.

export type { Pip, ShardState, ShardView };

// Which of the fighter's colour swaps (its spec's `swaps`) its drawings show
// this tick, if any (scene.ts): its lamp's, else its timed state's, else its
// memory's tell (DELTA's crystals, dark while he is not free).
export const colorSwap = (match: ClockMatch, f: Fighter): string | undefined =>
  clockSwap(match, f) ?? timedSwap(f) ?? memorySwap(f);

// The read-out under the fighter's name plate (hud.ts) is one of two, a fighter
// having at most one: a row of pips, nearest the face first (SHUWA's clock), or
// a row of shards, nearest the face first (DELTA's memory, as the shards show
// now); none for any other fighter.
export const readout = (match: ClockMatch, f: Fighter): Pip[] | undefined =>
  clockPips(match, f);
export const shards = (f: Fighter): ShardView[] | undefined => memoryRow(f);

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
