import type { Color, Pose } from '../animations';
import { CHARACTERS, type FighterData } from '../characters';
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
import { phaseAura, phaseSwap, phaseTint } from './phase';
import { dashPose, wakeImages, wakeRow, wakeStreak } from './wake';
import { dazedStars, plantedSink, STARS_RISE } from './stun';
import { halo } from './saiba';
import { timedHidden, timedSwap } from './timed';
import type { ClockMatch, Pip } from './clock';
import type { Name, ShardState, ShardView } from './memory';

// Authored (HPA-1356): the match rules kept outside match.ts, as the screen
// reads them. Each rule module is plain functions over state the match holds
// (rules/armour.ts: DELTA's armour, worn while he fights; rules/clock.ts: SHUWA's three-minute clock; rules/freeze.ts: authored
// shots holding through a super's freeze; rules/stun.ts: a fighter stuck in
// the floor or dazed; rules/timed.ts: a state a fighter is in for a while;
// rules/wind.ts: the whole-stage wind), and these
// name, for any fighter, what its rules show: a later rule adds its own case
// here.

export {
  dashPose,
  NAME_TICKS,
  STARS_RISE,
  timedHidden,
  wakeImages,
  wakeStreak,
};
export type { Name, Pip, ShardState, ShardView };
// The wind while it blows (hud.ts's arrow and streaks), nothing while off.
export { windShown } from './wind';

// What the slot shows: one of two reads, a fighter having at most one. A row of
// pips may end with a tag, lit or dim (5-TIMES's ×5), and may ask for a dark
// backing behind it (his wake's).
export type Readout =
  | {
      pips: Pip[];
      tag?: { text: string; lit: boolean };
      backed?: boolean;
      shards?: undefined;
    }
  | {
      shards: ShardView[];
      pips?: undefined;
      tag?: undefined;
      backed?: undefined;
    };

// Which of the fighter's colour swaps (its spec's `swaps`) its drawings show
// this tick, if any (scene.ts): its lamp's, else its timed state's, else its
// memory's (DELTA's crystals: white in his full recall, else dark while he is
// not free); with its phase's swap (DELTA's lit vents) together, as the one swap
// `<that>+<phase's>`, which the exporter builds from each one's original colours.
export const colorSwap = (match: ClockMatch, f: Fighter): string | undefined =>
  phaseSwap(f, clockSwap(match, f) ?? timedSwap(f) ?? memorySwap(f));

// The colour (op 0x23's) the fighter's drawings glow in beyond what the match
// gave them (scene.ts): DELTA's full recall's white glow, else its phase's tint
// (BLASTER's green, fading out as the round ends), else none.
export const glow = (f: Fighter): Color | undefined =>
  memoryGlow(f) ?? phaseTint(f);

// The aura behind the fighter's feet, if its phase has one (scene.ts): the frame
// of its object and how much of it shows.
export const aura = (f: Fighter) => phaseAura(f);

// Daze takes priority over the faint gale halo above SAIBA's head.
export const stars = (f: Fighter) => {
  const stun = dazedStars(f);
  return stun ? { ...stun, alpha: 1, atHead: false } : halo(f);
};

// The names flashing on the stage for the fighter now, in canvas px (scene.ts):
// DELTA's FLASHBACK's cuts say what they were.
export const names = (f: Fighter): readonly Name[] => memoryNames(f);

// The read-out under the fighter's name plate (hud.ts), the one slot of the
// HUD: a row of pips, nearest the face first (SHUWA's clock), else a row of
// shards, nearest the face first (DELTA's memory), else (HPA-1080) 5-TIMES's
// wake's diamonds, else none.
export function readout(match: ClockMatch, f: Fighter): Readout | undefined {
  const pips = clockPips(match, f);
  if (pips) return { pips };
  const shards = memoryRow(f);
  if (shards) return { shards };
  return wakeRow(f);
}

// How far the fighter's drawing sinks into the floor, in source pixels, for
// a drawing `height` tall, cut off at the floor line (scene.ts): a planted
// fighter's, else 0.
export const sunk = (f: Fighter, height: number): number =>
  plantedSink(f, height);

export function drawnPose(f: Fighter, pose: Pose): Pose {
  // ULTRA CATCH lifts pose 5 by the torso. These two drawings sit above
  // the palms at their normal grip. Leave other throws and physics alone.
  const holder = f.held?.holder;
  if (
    pose.held &&
    f.held?.pose === 5 &&
    holder?.who === 'shuwa' &&
    holder.branch === 16011
  ) {
    if (f.who === 'toppa') return { ...pose, dy: pose.dy + 26 };
    if (f.who === 'chung') return { ...pose, dy: pose.dy + 42 };
  }
  // Keep the reaction's timeline and boxes. The feet stay planted even when
  // the underlying rapid-hit script alternates standing and airborne frames.
  const impact = (CHARACTERS[f.who] as FighterData).hitImpact;
  if (
    impact &&
    !pose.held &&
    f.y === 0 &&
    (f.action === 'hit' ||
      f.action === 'hitRapid' ||
      f.action === 'hitHeavy' ||
      f.action === 'hitPull')
  ) {
    const sequence =
      f.action === 'hitHeavy'
        ? impact.heavy
        : impact.chain[f.recoilIndex % impact.chain.length];
    // Reaction age freezes in hit-stop and resets on the next hit.
    let age = f.age;
    let frame = sequence[0];
    for (const next of sequence) {
      frame = next;
      if (age < frame.duration) break;
      age -= frame.duration;
    }
    const { image, width, height, dx, dy } = frame;
    return { ...pose, image, packed_image: image, width, height, dx, dy };
  }
  return armourPose(f, pose);
}

// The frame drawn over the fighter this tick (scene.ts), placed in source px
// from him: its armour's flash while one plays, else none.
export const overlay = (f: Fighter) => armourFlashFrame(f);
