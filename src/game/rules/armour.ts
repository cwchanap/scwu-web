import { armourOf } from '../characters';
import { animationDuration, animationFrame } from '../animations';
import type { Pose } from '../animations';
import type { Fighter } from '../matchTypes';
import { phaseArmour } from './phase';

// Authored (HPA-1008): an armour a fighter wears while he fights, a match rule
// kept outside match.ts like the clock. It is written for any fighter whose
// spec has an `armour` block (spec.json, art/README.md): nothing in it knows
// whose it is (DELTA's helmet and lance are the first). It only changes what
// the screen shows, never a box, a damage, a timing or what a move does, and
// it makes no object of the match's: nothing it keeps is in the effects, so it
// takes no slot from one.
//
// Every drawing he shows is plain (a body drawing with a twin: idle, walk, jump,
// crouch), hurt (a reaction to a hit) or armoured (anything else: his attacks, his
// guards, his Counter Hit, his throw). The armour is on while he shows an armoured
// drawing, and for `linger` ticks after the last one; while it is on each plain
// drawing is drawn as its twin. It goes on with a flash and off with the flash
// played back, when the linger runs out or when a hit lands (a KO is one):
// guarding keeps it on, and chaining one move into the next never turns it off
// between them. The flash is a drawing of its own on his chest crystal, where
// the drawing he shows has one (the exporter finds it), and it stays there
// relative to him.
//
// The match keeps the state on the fighter (`Fighter.armour`: 0 off, else 1 + the
// ticks of linger left; `Fighter.armourFlash`) and calls in once at the top of each
// tick the fighters step in, a decided round's too (armourStep), with the drawing
// each showed at the end of the last tick: so a hit's reaction shows its drawing
// for one tick before the armour comes off. The screen draws every pose through
// armourPose, which the trails of afterimages and the corpses go through too, and
// the flash through armourFlashFrame.

// The flash on his chest: which way it plays, the ticks it has played (it holds
// while he is frozen in a hit-stop) and where it is, in source px from him, x
// along his facing. Replaced, never changed, so a fighter copy keeps its own.
export interface ArmourFlash {
  on: boolean;
  age: number;
  x: number;
  y: number;
}

// One active tick: the flash plays on, then `f` is taken to have shown the drawing
// `pose` gives (a blank display, which shows nothing, leaves the armour as it is).
export function armourStep(f: Fighter, pose: (f: Fighter) => Pose) {
  const armour = armourOf(f.who);
  if (!armour) return;
  // A hit's pause holds it; a hold's -1 (a throw's victim) does not.
  if (f.armourFlash && f.hitStop <= 0) {
    const { on, age } = f.armourFlash;
    f.armourFlash =
      age + 1 < animationDuration(armour.flash[on ? 'on' : 'off'], f.who)
        ? { ...f.armourFlash, age: age + 1 }
        : null;
  }
  const shown = pose(f);
  const { image } = shown;
  if (image === 0 || image === 8191) return;
  const on = f.armour > 0;
  // His phase can keep it on (HPA-1010, rules/phase.ts: BLASTER): it goes on
  // with any drawing that is not a hit, stays on while one is shown, and a hit
  // alone takes it off.
  const kept = phaseArmour(f);
  if (armour.hurt.includes(image)) {
    f.armour = 0;
    if (on) flash(f, shown, false);
  } else if (!(image in armour.twins)) {
    f.armour = armour.linger + 1;
    if (!on) flash(f, shown, true);
  } else if (kept && !on) {
    f.armour = armour.linger + 1;
    flash(f, shown, true);
  } else if (on && !kept && f.hitStop <= 0 && --f.armour === 0) {
    // A pause holds the count too (a hit's, or an opponent's super stop), so
    // the armour never comes off mid-freeze.
    flash(f, shown, false);
  }
}

// Starts a flash, in place of one that still plays, on the crystal of the drawing
// shown: its point in the drawing (`crystals`, from its top left) through the
// placement of the pose, as the scene places it, in source px from him. A drawing
// with no crystal, or a held pose (placed from its corner), takes the fixed point.
function flash(f: Fighter, shown: Pose, on: boolean) {
  const { flash: fixed, crystals } = armourOf(f.who)!;
  const crystal = shown.held ? undefined : crystals[shown.image];
  const { dx, dy, width, height, flip_x } = shown;
  f.armourFlash = {
    on,
    age: 0,
    x: crystal
      ? dx -
        Math.floor(width / 2) +
        (flip_x ? width - 1 - crystal[0] : crystal[0])
      : fixed.x,
    y: crystal ? dy - height + crystal[1] : fixed.y,
  };
}

// The frame the flash shows now and where it is, in source px from him (x along
// his facing); undefined without one.
export function armourFlashFrame(f: Fighter) {
  const armour = armourOf(f.who);
  if (!armour || !f.armourFlash) return undefined;
  const { on, age, x, y } = f.armourFlash;
  return {
    pose: animationFrame(armour.flash[on ? 'on' : 'off'], age, f.who),
    x,
    y,
  };
}

// The pose the screen draws for `f` showing `pose`: the pose of the twin drawing
// while the armour is on and the drawing has one, the same placement as the plain
// drawing's (the exporter works out the shift). A held pose, which the screen
// places from the image's corner (heldPlacement), is the victim's own and never
// has a twin.
export function armourPose(f: Fighter, pose: Pose): Pose {
  if (f.armour <= 0 || pose.held) return pose;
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
