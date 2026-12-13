import { armourOf } from '../characters';
import type { Pose } from '../animations';
import type { Fighter } from '../matchTypes';

// Authored (HPA-1008): an armour a fighter wears while he fights, a match rule
// kept outside match.ts like the clock. It is written for any fighter whose
// spec has an `armour` block (spec.json, art/README.md): nothing in it knows
// whose it is (DELTA's helmet and lance are the first). It only changes what
// the screen shows, never a box, a damage, a timing or what a move does.
//
// Every drawing he shows is plain (a body drawing with a twin: idle, walk, jump,
// crouch), hurt (a reaction to a hit) or armoured (anything else: his attacks, his
// guards, his Counter Hit, his throw). The armour is on while he shows an armoured
// drawing, and for `linger` ticks after the last one; while it is on each plain
// drawing is drawn as its twin. It goes on with a flash (armourStep returns 'on' on
// the tick it comes on, the match spawns the flash on his chest) and off with the
// flash played back, when the linger runs out or at once when a hit lands: guarding
// keeps it on, and chaining one move into the next never turns it off between them.
//
// The match keeps the state (`Fighter.armour`: 0 off, else 1 + the ticks of linger
// left) and calls in once each active tick, after the fighters have stepped, with
// the drawing each shows (armourStep); the screen draws every pose through
// armourPose, which the trails of afterimages and the corpses go through too.

// What the match does for the tick: the flash that closes on him, or the one that
// opens.
export type ArmourFlash = 'on' | 'off';

// One active tick, after `f` showed the drawing `pose` gives (a blank display, which
// shows nothing, leaves the armour as it is).
export function armourStep(
  f: Fighter,
  pose: (f: Fighter) => { image: number },
): ArmourFlash | undefined {
  const armour = armourOf(f.who);
  if (!armour) return undefined;
  const { image } = pose(f);
  if (image === 0 || image === 8191) return undefined;
  const on = f.armour > 0;
  if (armour.hurt.includes(image)) {
    f.armour = 0;
    return on ? 'off' : undefined;
  }
  if (!(image in armour.twins)) {
    f.armour = armour.linger + 1;
    return on ? undefined : 'on';
  }
  if (on && --f.armour === 0) return 'off';
  return undefined;
}

// The pose the screen draws for `f` showing `pose`: the pose of the twin drawing
// while the armour is on and the drawing has one, the same placement as the plain
// drawing's (the exporter works out the shift).
export function armourPose(f: Fighter, pose: Pose): Pose {
  if (f.armour <= 0) return pose;
  const twin = armourOf(f.who)?.twins[pose.image];
  if (!twin) return pose;
  const [image, dx, dy, flipped, width, height] = twin;
  return {
    ...pose,
    image,
    packed_image: image,
    dx: pose.dx + (pose.flip_x ? flipped : dx),
    dy: pose.dy + dy,
    width,
    height,
  };
}
