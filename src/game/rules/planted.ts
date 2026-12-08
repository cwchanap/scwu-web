import type { Fighter } from '../match';

// Authored (HPA-1267): the planted state, the second of the match rules TOPPA's
// skills need, kept outside match.ts like the clock. It is written for any
// fighter, bosses, DoraEmon and the largest and smallest included: a move that
// plants someone only says so (the exporter's `plant` event), and the state
// asks nothing of the victim's art, since it shows the fighter's own standing
// hit drawing (animations.ts, `planted`) sunk into the floor and cut off at
// the floor line (scene.ts).
//
// A planted fighter is stuck in the floor to the waist. It stands still, takes
// no input and cannot guard. The first hit that reaches it lands free: it is
// never guarded, and whatever reaction that hit gives enters at once, which
// takes the fighter out of the state (so does any launch or knockdown, and a
// KO). Left alone it stays PLANT_TICKS (1.0 s) and goes back to neutral.
//
// Nobody is planted twice within PLANT_COOLDOWN ticks (3 s) of the last time
// it began, so a combo cannot hold a fighter in the floor. A fighter is
// planted only on its feet on the floor: one in the air, lying down or with no
// life left takes only the move's hit. The match holds each fighter's state
// (`Fighter.plantedAt`, `Fighter.plantTicks`) and calls in at the `plant`
// event, the fighter's step (plantedOut) and its guard check (rules/index.ts
// names what the screen reads).

// How long a plant lasts, and how long before the same fighter can be planted
// again, counted from the tick it began: 1.0 s and 3 s.
export const PLANT_TICKS = 100;
export const PLANT_COOLDOWN = 300;

// How deep the drawing sinks: this part of its height, to the waist.
export const SINK = 0.5;

// What the rule reads of the match.
export interface PlantMatch {
  ticks: number;
}

// The actions of a fighter lying down or getting up, which a plant leaves be.
const DOWN = new Set([
  'knockdown',
  'bounceDown',
  'getUp',
  'down',
  'koAgain',
  'koLand',
]);

// Whether `f` can be planted now: alive, on its feet on the floor, and not
// planted within the last PLANT_COOLDOWN ticks. (The match also keeps a
// fighter in a flight from the plant: its action says so, not its height, as
// a launch starts a few ticks into its reaction.)
export function plantable(match: PlantMatch, f: Fighter) {
  return (
    f.hp > 0 &&
    f.y === 0 &&
    f.vy === 0 &&
    !DOWN.has(f.action) &&
    (f.plantedAt === null || match.ticks - f.plantedAt >= PLANT_COOLDOWN)
  );
}

// `f` is planted for `ticks` (or PLANT_TICKS) from now: the match enters its
// action next.
export function plantBegin(match: PlantMatch, f: Fighter, ticks = 0) {
  f.plantedAt = match.ticks;
  f.plantTicks = ticks || PLANT_TICKS;
}

// Whether a planted fighter's time is up. Its age counts the ticks it is not
// held in a stop, so the hit stop of the blow that planted it is not part of
// the second.
export const plantedOut = (f: Fighter) => f.age >= f.plantTicks;

// How far a planted fighter's drawing sinks, in source pixels, for a drawing
// `height` tall; 0 for a fighter who is not planted.
export const plantedSink = (f: Fighter, height: number) =>
  f.action === 'planted' ? Math.round(height * SINK) : 0;
