import type { ObjectKey } from '../animations';
import type { Who } from '../characters';
import type { Fighter } from '../matchTypes';
import { formHolds } from './giant';
import { phaseSafe } from './phase';

// Authored (HPA-1267, HPA-1010): the stun, one of the match rules TOPPA's skills
// and DELTA's crack need, kept outside match.ts like the clock. It is written
// once, for any fighter, bosses, DoraEmon and the largest and smallest
// included: a move that stuns someone only says so (the exporter's `plant` and
// `daze` events, each a look of this one rule), and the state asks nothing of
// the victim's art, since it shows a drawing the fighter already has
// (animations.ts, `planted` and `dazed`).
//
// A stunned fighter is held where it stands. It takes no input and cannot
// move, guard or attack. The first hit that reaches it lands free: it is never
// guarded, and whatever reaction that hit gives enters at once, which takes the
// fighter out of the state (so does any launch or knockdown, and a KO). Left
// alone it stays for the look's ticks and goes back to neutral. The look is
// what differs, and how long it lasts:
//
// - `planted` (TOPPA's, 1.0 s): stuck in the floor to the waist, which shows its
//   standing hit drawing sunk and cut off at the floor line (scene.ts), and
//   nothing moves it: the pushing of two fighters' bodies (rooted) moves only
//   the other one, by both shares;
// - `dazed` (DELTA's burst, 1.2 s): not sunk, shows the looping shock drawing
//   with the stars the stunning move names over its head (stars, below). The
//   other fighter's body can still push it.
//
// Nobody is stunned twice within STUN_COOLDOWN ticks (3 s) of the last time it
// began, whatever the looks: a combo cannot hold a fighter in the floor or in a
// daze, and one look cannot follow the other. A fighter is stunned only on its
// feet on the floor, while the round is open: one in the air, lying down, in an
// authored form (SHUWA's giant, whose form stunning would end), safe from every
// blow until his phase's move is over (rules/phase.ts: a blow that took him to
// the mark and made him so, whose own `plant` or `daze` comes after it, finds
// him planted for nothing and spends the lock-out), with no life left, or once
// the round is decided takes only the move's blow. The match holds
// each fighter's state (`Fighter.stunAt`, `Fighter.stunTicks`,
// `Fighter.stunStars`) and calls in at the `plant` and `daze` events, the
// fighter's step (stunnedOut) and its guard check (rules/index.ts names what the
// screen reads).

// The looks, which are the actions a stunned fighter is in.
export type Look = 'planted' | 'dazed';

// How long each look lasts when the move does not say, and how long before the
// same fighter can be stunned again, counted from the tick it began: planted
// 1.0 s, dazed 1.2 s, and 3 s.
export const LOOK_TICKS: Record<Look, number> = { planted: 100, dazed: 120 };
export const STUN_COOLDOWN = 300;

// How deep a planted drawing sinks: this part of its height, to the waist.
export const SINK = 0.5;

// How far above the top of a dazed fighter's drawing the middle of the stars
// sits, in source pixels.
export const STARS_RISE = 10;

// The stars a dazed fighter shows over its head: a looping object of the move's
// owner (`clip`, in his own pack `who`), which the screen draws.
export interface Stars {
  who: Who;
  clip: ObjectKey;
}

// What the rule reads of the match: its tick, and whether the round is decided.
export interface StunMatch {
  ticks: number;
  over: boolean;
}

// The actions of a fighter lying down or getting up, which a stun leaves be.
const DOWN = new Set([
  'knockdown',
  'bounceDown',
  'getUp',
  'down',
  'koAgain',
  'koLand',
]);

// Whether `f` is stunned now: in either look.
export const stunned = (f: Fighter) =>
  f.action === 'planted' || f.action === 'dazed';

// Whether `f` can be stunned now: alive, on its feet on the floor (or a few px
// below it, where some holds and rushes leave a fighter at rest; the match
// calls one airborne only above it or rising), held by no hold but `by`'s own
// (another's holder places it, and the stun would put it on the floor out of
// the hold; TOPPA's SCREW-IN plants the victim of its own throw), not in an
// authored form (SHUWA's giant: stunning would take him out of `script`, and
// the form's safety net would end the form), not safe from every blow (the
// phase rule's: nothing stuns one nothing can hit), the round open, and not
// stunned within the last STUN_COOLDOWN ticks. (The match also keeps a fighter
// in a flight from it: its action says so, not its height, as a launch starts a
// few ticks into its reaction.)
export function stunnable(match: StunMatch, f: Fighter, by?: Fighter) {
  return (
    f.hp > 0 &&
    !match.over &&
    !formHolds(f) &&
    !phaseSafe(f) &&
    (!f.held || f.held.holder === by) &&
    f.y >= 0 &&
    f.vy === 0 &&
    !DOWN.has(f.action) &&
    (f.stunAt === null || match.ticks - f.stunAt >= STUN_COOLDOWN)
  );
}

// `f` is stunned for `ticks` (or the look's own) from now, and shows `stars`
// if it is dazed: the match enters its action next. It is put on the floor, as
// the stun holds it where it stands.
export function stunBegin(
  match: StunMatch,
  f: Fighter,
  look: Look,
  ticks = 0,
  stars?: Stars,
) {
  f.y = 0;
  f.stunAt = match.ticks;
  f.stunTicks = ticks || LOOK_TICKS[look];
  f.stunStars = look === 'dazed' && stars ? stars : null;
}

// Whether a stunned fighter's time is up. Its age counts the ticks it is not
// held in a stop, so the hit stop of the blow that stunned it is not part of
// the time.
export const stunnedOut = (f: Fighter) => f.age >= f.stunTicks;

// Whether the fighter is planted, and so cannot be pushed along the floor: when
// the bodies of two fighters push each other apart (match.ts), the other one
// takes the whole push. A dazed fighter is held by nothing but the stun.
export const rooted = (f: Fighter) => f.action === 'planted';

// How far a planted fighter's drawing sinks, in source pixels, for a drawing
// `height` tall; 0 for a fighter who is not planted.
export const plantedSink = (f: Fighter, height: number) =>
  rooted(f) ? Math.round(height * SINK) : 0;

// The stars over a dazed fighter's head, if it is dazed and its stun names any
// (scene.ts), and how long it has been dazed, which is the loop's age.
export const dazedStars = (f: Fighter) =>
  f.action === 'dazed' && f.stunStars
    ? { ...f.stunStars, age: f.age }
    : undefined;
