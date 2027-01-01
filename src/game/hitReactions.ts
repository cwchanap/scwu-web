import { animationDuration, animationFrame, type Pose } from './animations';
import type { Fighter } from './matchTypes';

// Display only. The match still samples its original poses for body boxes,
// movement and hit-stop. All motion follows the victim's clock, even on re-hit.
export function hitReaction(f: Fighter, base: Pose) {
  const { who, action, age: t } = f;
  if ((who !== 'saiba' && who !== 'delta') || base.held || f.hp <= 0) return;

  const saiba = who === 'saiba';
  const show = (pose: Pose, degrees: number, dx = 0, dy = 0) => ({
    pose: { ...pose, dx: pose.dx + dx, dy: pose.dy + dy },
    angle: (degrees * f.facing * Math.PI) / 180,
  });
  // Damage registers a tick before the new reaction takes over.
  const contact =
    f.contactsTaken - (f.pending && 'action' in f.pending ? 1 : 0);
  const evenHit = contact > 0 && contact % 2 === 0;
  switch (action) {
    case 'hitRapid':
    case 'airHitRapid': {
      // Six ticks between beam hits. Pulse once per contact without cycling
      // through the entire standing and airborne drawings on each pulse.
      const kick = Math.max(0, 1 - t / 6);
      const pose = animationFrame(
        action === 'hitRapid' ? 'hit' : 'airHit',
        0,
        who,
      );
      const pulse = saiba ? 1.4 * kick : kick;
      return show(pose, (evenHit ? 4 : -7) * pulse, -9 * pulse, -4 * pulse);
    }
    case 'hit':
    case 'hitHeavy':
    case 'jumpHit': {
      const heavy = action !== 'hit';
      const end = animationDuration(action, who);
      // Catch the weight on the trailing leg before returning to neutral.
      if (t >= end - 8) {
        const settle = Math.max(0, (end - t) / 8);
        return show(
          animationFrame('walk', 0, who),
          -4 * settle,
          -14 * settle,
          -3 * settle,
        );
      }
      const folded = evenHit || (heavy && contact <= 1);
      const recoil = Math.max(0, 1 - t / (heavy ? 24 : 18));
      const hold = heavy ? 18 : end - 8;
      if (folded && t < hold) {
        const lift = Math.sin((Math.PI * t) / hold);
        return show(
          animationFrame('airHit', 0, who),
          (saiba ? -12 : 11) * recoil,
          (saiba ? -20 : 0) - 10 * recoil,
          -(heavy ? 21 : saiba ? 14 : 7) * lift - (saiba ? 0 : 5 * recoil),
        );
      }
      const lean = (heavy ? 15 : 6) * recoil;
      return show(animationFrame('hit', 0, who), -lean, -lean, -lean * 0.75);
    }
    case 'airHit':
    case 'airHitHeavy':
      return show(base, (evenHit ? 12 : -15) * Math.max(0, 1 - t / 22));
    case 'launchUp': {
      // Launch at tick 25. Tuck on ascent, roll through the apex, then
      // extend feet first and level out before the ground contact.
      if (t < 35) return show(base, -8 - Math.max(0, t - 25) * 4);
      if (t < 101) {
        const roll = (t - 35) / 66;
        // Let the tucked legs swing below the usual foot anchor at the apex.
        return show(
          animationFrame('sweep', 10, who),
          -300 * roll,
          0,
          44 * Math.sin(Math.PI * roll),
        );
      }
      const open = Math.min(1, (t - 101) / 18);
      const fly = animationFrame('sweep', 32, who);
      return show(fly, 60 * (1 - open), 0, -fly.dy * open);
    }
    case 'launchAway':
    case 'sweep': {
      if (t < 6) return show(base, -5 * t);
      if (t < 31) return show(base, 26 - 1.5 * (t - 6));
      const land = Math.min(1, (t - 31) / 16);
      return show(base, -12 * (1 - land), 0, -base.dy * land);
    }
    case 'launchDown':
      // Keep the tucked drawing through the last tick of the slam.
      return show(animationFrame('sweep', 10, who), 26 - t * 4, 0, 25);
    case 'knockdown':
    case 'bounceDown': {
      const length = saiba ? 23 : 19;
      if (t >= length) return;
      const p = t / length;
      const bounce = 4 * p * (1 - p);
      return show(base, -7 * bounce, 0, -(saiba ? 18 : 26) * bounce);
    }
    case 'getUp': {
      // Plant the sword (or palm), shift weight over it, then push up.
      if (t < 7) return;
      if (t < 22) {
        const press = Math.sin((Math.PI * (t - 7)) / 15);
        return show(
          animationFrame('getUp', 12, who),
          (saiba ? 5 : -6) * press,
          (saiba ? 10 : -9) * press,
          -6 * press,
        );
      }
      const rise = (30 - t) / 8;
      return show(
        animationFrame('getUp', 24, who),
        4 * rise,
        -7 * rise,
        -4 * rise,
      );
    }
  }
}
