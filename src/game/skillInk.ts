import type Phaser from 'phaser';
import { ART_SCALE } from './characters';
import { depthOf } from './hud';
import { FIGHTER_Z } from './matchActors';
import type { Effect, Fighter } from './matchTypes';
import { GROUND } from './matchWorld';
import type { SkillEffects } from './skillEffects';

type Ink = Phaser.GameObjects.Graphics;
export const tau = Math.PI * 2;
export const jade = 0x14efb6,
  ice = 0xacfff9,
  teal = 0x086991;
export const sun = 0xffbb32,
  ivory = 0xfffbd8,
  amber = 0xfa6626;
// Light and spray frames in the shared skill sheet.
export const blue = 7,
  gold = 9;
// Above the super flash's black screen (15), below the life bars (18+).
export const backdrop = depthOf(16, 0);

// A tapered stroke, used for both streaks and the two facets of a crystal.
export function streak(
  g: Ink,
  x: number,
  y: number,
  dx: number,
  dy: number,
  width: number,
  color: number,
  alpha: number,
) {
  const k = width / (2 * Math.hypot(dx, dy) || 1);
  g.fillStyle(color, alpha).fillTriangle(
    x - dy * k,
    y + dx * k,
    x + dy * k,
    y - dx * k,
    x + dx,
    y + dy,
  );
}

export function crystal(
  g: Ink,
  x: number,
  y: number,
  a: number,
  length: number,
  warm = false,
  alpha = 1,
) {
  const dx = Math.cos(a) * length,
    dy = Math.sin(a) * length;
  streak(g, x, y, dx, dy, length * 0.62, warm ? sun : jade, alpha);
  streak(
    g,
    x,
    y,
    -dx * 0.55,
    -dy * 0.55,
    length * 0.62,
    warm ? amber : teal,
    alpha,
  );
  g.fillStyle(warm ? ivory : ice, alpha).fillTriangle(
    x + dx,
    y + dy,
    x + dy * 0.31,
    y - dx * 0.31,
    x - dx * 0.55,
    y - dy * 0.55,
  );
}

// Only the leading spark, never its children or a blocked strike.
export function isImpact(e: Effect) {
  return e.spark && !e.spark.blocked && e.clip === e.impact;
}

export function isLanding(action: Fighter['action']) {
  return (
    action === 'knockdown' || action === 'bounceDown' || action === 'slamBounce'
  );
}

// Source-pixel coordinates with the origin at the floor. Layers are
// cleared every draw. All clocks belong to the action, shot or contact.
export class SkillInk {
  private back?: Ink;
  private front?: Ink;
  private drop?: Ink;

  constructor(
    private scene: Phaser.Scene,
    readonly fx: Pick<
      SkillEffects,
      'stamp' | 'light' | 'impact' | 'shadeStage'
    >,
  ) {}

  clear() {
    this.back?.clear();
    this.front?.clear();
    this.drop?.clear();
  }

  private layer(depth: number) {
    return this.scene.add
      .graphics()
      .setPosition(0, GROUND)
      .setScale(ART_SCALE)
      .setDepth(depth);
  }

  // The landing seal sits above the shade and below the diving Echo at z 14.
  get entrance() {
    return (this.drop ??= this.layer(depthOf(14, 1)));
  }

  get under() {
    return (this.back ??= this.layer(backdrop));
  }

  get over() {
    return (this.front ??= this.layer(depthOf(FIGHTER_Z + 3, 0)));
  }

  // Follow the flash even when the fighter has already left the cast pose.
  shadeCast(age: number) {
    if (age < 46) this.fx.shadeStage(0.94 * Math.min(1, (46 - age) / 18));
  }

  // Scatter on the actual contact spark. This survives a projectile being
  // consumed or a hit handler ending the dash on the next tick.
  burst(x: number, y: number, age: number, radius: number, warm: boolean) {
    if (age < 0 || age >= 20) return;
    const p = (age + 1) / 21;
    const fade = 1 - p;
    const r = radius * (1 - fade * fade);
    const tint = warm ? sun : jade;
    const light = warm ? gold : blue;
    this.fx.light(light, x, y, radius * 1.8 * fade, p, fade);
    this.over
      .lineStyle(5 * fade, tint, fade * 0.85)
      .strokeEllipse(x, y, 2 * r, 2 * r);
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12 + 0.17;
      const reach = r * (0.76 + (i % 3) * 0.22);
      const dx = reach * Math.cos(a),
        dy = reach * Math.sin(a);
      streak(
        this.over,
        x + dx,
        y + dy,
        -dx * fade,
        -dy * fade,
        8 * fade,
        tint,
        fade * 0.88,
      );
      crystal(
        this.over,
        x + dx,
        y + dy,
        a + p * 2,
        (10 + (i % 3) * 4) * fade,
        warm,
        fade,
      );
    }
    this.fx.light(light + 1, x, y, radius * 1.25 * fade, -p, fade);
  }

  // Pull glints along curved paths into the focus during a wind-up.
  charge(x: number, y: number, p: number, warm: boolean) {
    const r = 18 + 100 * (1 - p);
    const tint = warm ? sun : jade;
    this.under.lineStyle(2, tint, 0.7).strokeEllipse(x, y, r * 2, r * 2);
    for (let i = 0; i < 10; i++) {
      const a = (i * tau) / 10 + p * 3;
      const dx = Math.cos(a),
        dy = Math.sin(a);
      const l = r * (1 + (i % 3) * 0.32);
      streak(
        this.under,
        x + dx * l,
        y + dy * l,
        (dx - dy) * l * 0.47,
        (dy + dx) * l * 0.47,
        4,
        tint,
        0.85,
      );
      crystal(this.over, x + dx * l, y + dy * l, a, 5 + 6 * p, warm);
    }
    this.fx.light(
      warm ? gold : blue,
      x,
      y,
      60 + 100 * p,
      p * 3,
      0.3 + 0.5 * p,
      backdrop,
    );
  }
}
