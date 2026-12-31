import type Phaser from 'phaser';
import { animationFrame, type Pose } from './animations';
import { armourOf, ART_SCALE } from './characters';
import { depthOf } from './hud';
import { FIGHTER_Z, fighterPlacement, fighterPose } from './matchActors';
import type { Effect, Fighter } from './matchTypes';
import { GROUND, HEIGHT, WIDTH } from './matchWorld';
import type { SkillEffects } from './skillEffects';

type Ink = Phaser.GameObjects.Graphics;
const tau = Math.PI * 2;
const jade = 0x14efb6,
  ice = 0xacfff9,
  teal = 0x086991;
const sun = 0xffbb32,
  ivory = 0xfffbd8,
  amber = 0xfa6626;
// Light and spray frames in the shared skill sheet.
const blue = 7,
  gold = 9;
// Above the super flash's black screen (15), below the life bars (18+).
const backdrop = depthOf(16, 0);

// The scene places each cropped drawing by its top left. Grow it around
// its original centre, including when the owner faces left.
function resize(sprite: Phaser.GameObjects.Image, scale: number) {
  sprite
    .setOrigin(0.5)
    .setPosition(
      sprite.x + sprite.displayWidth / 2,
      sprite.y + sprite.displayHeight / 2,
    )
    .setScale(ART_SCALE * scale);
}

// A tapered stroke, used for both streaks and the two facets of a crystal.
function streak(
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

function crystal(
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

// Delta's shoulders open and his chest moves independently of his feet.
// Use the armour artwork's crystal, including the mirrored pixel offset.
function beamOrigin(f: Fighter) {
  if (f.branch !== 17110 && f.branch !== 17160) return;
  const pose = fighterPose(f);
  const at = armourOf(f.who)?.crystals[pose.image];
  if (!at) return;
  const p = fighterPlacement(
    f.who,
    pose,
    f.x / ART_SCALE,
    f.y / ART_SCALE,
    f.facing < 0,
  );
  return {
    x: p.left + (p.flip_x ? pose.width - 1 - at[0] : at[0]),
    y: p.top + at[1],
  };
}

// CRASH INTRUDE offsets the drawing away from the fighter's position.
// Only the launch stance and planted landing have a body at that position.
export function inCrashFlight(f: Fighter) {
  return (
    f.who === 'delta' &&
    f.action === 'script' &&
    typeof f.branch === 'number' &&
    f.branch >= 17030 &&
    f.branch <= 17033 &&
    !animationFrame(f.branch, f.age, f.who).body?.length
  );
}

// SKY BREAK keeps the grip at the original contact point while Delta flies
// past it. The pose, trailing copies and lance light sample the same path.
function skyPass(t: number) {
  const p = (t - 132) / 50;
  const pass = Math.floor(p);
  const u = p - pass;
  const dir = pass === 1 ? -1 : 1;
  return {
    dir,
    x: 95 - dir * 340 * Math.cos(Math.PI * u),
    y: -164 + (pass - 1) * 75 * Math.cos(Math.PI * u),
  };
}

export function skyBreakPose(pose: Pose, t: number): Pose {
  if (t < 116 || t >= 422) return pose;
  let x = 0,
    y: number;
  if (t < 132) y = -360 * ((t - 116) / 16) ** 2;
  else if (t < 282) ({ x, y } = skyPass(t));
  else if (t < 390) {
    x = -54;
    // Suspend the open armour at the same height as the curled pose.
    y = (t < 304 ? -42 : t < 342 ? -118 : -56) + 8 * Math.cos(t * 0.1);
  } else {
    const drop = ((t - 390) / 32) ** 2;
    x = -54 + 98 * drop;
    y = -128 * (1 - drop);
  }
  return { ...pose, dx: pose.dx + x, dy: pose.dy + y };
}

// BACK travels on the ground, CRASH INTRUDE in the pose offsets. Sample
// both on the actor clock so echoes freeze in place on contact.
export function deltaImages(f: Fighter) {
  const { branch, age, x, y, facing } = f;
  if (f.who !== 'delta' || !f.present || !f.shown) return [];
  if (branch === 17065 && age < 8) {
    // Leave the crossed guard behind the twin thrust during hit-stop.
    return [
      {
        x: x - facing * (35 + 2 * age) * ART_SCALE,
        y,
        facing,
        pose: animationFrame(17064, 12, 'delta'),
        alpha: 0.34 * (1 - age / 8),
        color: { mode: 0, r: -20, g: 13, b: 17, fade: 0 },
      },
    ];
  }
  if (
    branch === 17181 &&
    age >= 120 &&
    age < 422 &&
    (age < 282 || age >= 394)
  ) {
    return [6, 3].map((lag) => ({
      x,
      y,
      facing,
      pose: skyBreakPose(animationFrame(branch, age - lag, 'delta'), age - lag),
      alpha: lag === 3 ? 0.43 : 0.21,
      color: { mode: 0, r: -12, g: 12, b: 17, fade: 0 },
    }));
  }
  const back = branch === 17022;
  if (!back && branch !== 17030 && branch !== 17031) return [];
  const t = back ? age : age - (branch === 17030 ? 75 : 51);
  if (t < 1 || t >= (back ? 10 : 16)) return [];
  return (back ? [4, 2] : [2, 1])
    .filter((lag) => lag <= t)
    .map((lag) => ({
      x: back ? x - f.vx * lag : x,
      y,
      facing,
      pose: animationFrame(branch, age - lag, 'delta'),
      alpha: lag === (back ? 2 : 1) ? 0.38 : 0.18,
      color: { mode: 0, r: -6, g: 15, b: 12, fade: 0 },
    }));
}

// Source-pixel coordinates with the origin at the floor. Both layers are
// cleared every draw. All clocks belong to the action, shot or contact.
export class SaibaDeltaEffects {
  private back?: Ink;
  private front?: Ink;

  constructor(
    private scene: Phaser.Scene,
    private fx: Pick<SkillEffects, 'light' | 'impact' | 'shadeStage'>,
  ) {}

  clear() {
    this.back?.clear();
    this.front?.clear();
  }

  private layer(depth: number) {
    return this.scene.add
      .graphics()
      .setPosition(0, GROUND)
      .setScale(ART_SCALE)
      .setDepth(depth);
  }

  private get under() {
    return (this.back ??= this.layer(backdrop));
  }

  private get over() {
    return (this.front ??= this.layer(depthOf(FIGHTER_Z + 3, 0)));
  }

  // Scatter on the actual contact spark. This survives a projectile being
  // consumed or a hit handler ending the dash on the next tick.
  private burst(
    x: number,
    y: number,
    age: number,
    radius: number,
    warm: boolean,
  ) {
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
  private charge(x: number, y: number, p: number, warm: boolean) {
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

  private feathers(x: number, y: number, t: number, d: number) {
    for (let i = 0; i < 12; i++) {
      const p = (t / 35 + i / 12) % 1;
      const a = i * 2.4 + p * 4;
      const side = d || (i % 2 ? 1 : -1);
      const cx = x - side * (90 + p * 192) + 19 * Math.cos(a);
      const cy = y + Math.sin(i * 2.4) * p * 138 + (d ? 48 * p * p : -125 * p);
      const dx = 20 * Math.cos(a),
        dy = 15 * Math.sin(a);
      const g = i % 3 ? this.under : this.over;
      streak(g, cx, cy, dx, dy, 12, ivory, 1 - p);
      streak(g, cx, cy, -dx, -dy, 12, 0x8ac4ff, 1 - p);
      streak(g, cx - dx, cy - dy, dx * 2, dy * 2, 2, sun, 1 - p);
    }
  }

  private landing(x: number, age: number) {
    if (age >= 30) return;
    const p = (age + 1) / 31;
    const r = 245 * p ** 0.65;
    this.fx.impact(x, age, 196, gold);
    this.over
      .lineStyle(6 * (1 - p), amber, 1 - p)
      .strokeEllipse(x, -4, r * 2, r * 0.32);
    this.over.lineStyle(4, ivory, 1 - p).strokeEllipse(x, -6, r * 2, r * 0.32);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const px = x + side * r * (0.42 + i * 0.15);
        const height = (42 + 15 * i) * Math.sin(Math.PI * p);
        streak(this.under, px, -4, side * height, -height, 18, sun, 1 - p);
        crystal(this.over, px, -height, side * p * 3, 14, true, 1 - p);
      }
    }
  }

  // An expanding floor seal and a fan of light at the base of each pillar.
  private pillar(x: number, t: number, level: number) {
    const fade = 1 - t / 22;
    const r = (75 + level * 22) * (1 - 0.7 * fade * fade);
    const g = this.under;
    g.lineStyle(3, sun, fade).strokeEllipse(x, -4, r * 2, r * 0.4);
    g.lineStyle(2, ivory, fade).strokeEllipse(x, -4, r * 1.7, r * 0.34);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const px = x + side * (25 + i * 11 + level * 6);
        streak(
          g,
          px,
          0,
          side * (8 + i * 12),
          -450 + i * 98,
          (11 + level * 5) * fade,
          i % 2 ? ivory : sun,
          fade * 0.85,
        );
        const y = -((t * 12 + i * 109) % 430);
        this.fx.light(
          gold + 1,
          px + side * i * 5,
          y,
          (17 + level * 6) * fade,
          t * 0.04,
          fade,
        );
      }
    }
    this.fx.impact(x, t, 94 + level * 38, gold);
  }

  saiba(f: Fighter) {
    const x = f.x / ART_SCALE,
      y = f.y / ART_SCALE,
      t = f.age,
      d = f.facing;
    switch (f.branch) {
      case 19020: // ADVENT
        if (t >= 14 && t < 30) this.feathers(x, y - 107, t, d);
        if (t >= 54 && t < 75) this.feathers(x, y - 130, t, 0);
        if (t >= 75) this.landing(x, t - 75);
        break;
      case 19033: // AKASHIC BUSTER dives along the bird's route.
        if (t < 36) this.feathers(x, y - 145, t, d);
        break;
      case 19045: // COSMO NOVA
        this.fx.shadeStage(
          0.48 * Math.min(t / 32, 1, Math.max(0, (155 - t) / 20)),
        );
        if (t >= 14 && t < 100) this.charge(x, y - 365, (t - 14) / 86, true);
        break;
      case 19051: // SANCTUS lifts the target overhead after the third pillar.
        this.fx.shadeStage(
          0.52 * Math.min(t / 28, 1, Math.max(0, (188 - t) / 24)),
        );
        if (t >= 138 && t < 161)
          this.charge(
            x + d * (t < 150 ? 84 : t < 156 ? 55 : 0),
            y - 225,
            (t - 138) / 23,
            true,
          );
        if (t >= 161) this.burst(x, y - 238, t - 161, 181, true);
        break;
    }
  }

  private saibaShot(e: Effect, sprite: Phaser.GameObjects.Image) {
    const x = e.x / ART_SCALE,
      y = e.y / ART_SCALE,
      t = e.age,
      d = e.facing;
    switch (e.clip) {
      case 19112:
      case 19113: {
        // KURO and SHIRO close from opposite heights.
        const side = e.clip === 19112 ? 1 : -1;
        const fade = Math.max(0, 1 - t / 18);
        for (let i = -1; i <= 1; i++) {
          const py = y + i * 12;
          streak(
            this.over,
            x + 47 * d,
            py,
            -152 * d,
            side * 77,
            9 * fade,
            side === 1 ? 0x914cfa : sun,
            fade,
          );
          streak(
            this.over,
            x + 47 * d,
            py,
            -125 * d,
            side * 64,
            4 * fade,
            ivory,
            fade,
          );
        }
        break;
      }
      case 19115: // ADVENT's landing marker
        this.under
          .lineStyle(2, sun, 0.86)
          .strokeEllipse(x, -3, 78 + 24 * Math.cos(t * 0.2), 17);
        for (let i = 0; i < 5; i++)
          this.fx.light(
            gold + 1,
            x + Math.sin(i * 3) * 26,
            -((i * 87 + t * 6) % 430),
            24,
            t * 0.1,
            0.8,
          );
        break;
      case 19120: {
        // CYFLASH
        const r = Math.min(1, (t + 5) / 18);
        for (let i = 1; i <= 3; i++) {
          this.under
            .lineStyle(5 - i, i === 1 ? sun : amber, 1 - i * 0.2)
            .strokeEllipse(x - d * i * 16 * r, y, 58 * r, (212 - i * 30) * r);
        }
        for (let i = 0; i < 8; i++) {
          const a = (i * tau) / 8 + t * 0.13;
          const px = x + 28 * r * Math.cos(a),
            py = y + 101 * r * Math.sin(a);
          streak(
            this.under,
            px,
            py,
            -d * (40 + (i % 3) * 36) * r,
            0,
            4,
            sun,
            0.8,
          );
          crystal(this.over, px, py, a, 8, true);
        }
        break;
      }
      case 19123: {
        // Firebird
        const flap = Math.sin(t * 0.43);
        resize(sprite, 1.24 + flap * 0.07);
        for (let i = -3; i <= 3; i++) {
          const tail = -d * (120 + Math.cos(t * 0.27 + i) * 40);
          const lift = i * (18 + flap * 6);
          streak(this.under, x, y, tail, lift, 18, amber, 0.76);
          streak(this.under, x, y, tail * 0.82, lift * 0.82, 12, ivory, 0.96);
        }
        this.fx.light(gold, x, y, 105, t * 0.07, 0.55);
        break;
      }
      case 19141:
        sprite.setDepth(backdrop);
        break;
      case 19142: {
        // Behind her hands until the shot becomes active at tick 14.
        const scale = Math.min(1, 0.34 + (t * 0.66) / 14);
        const radius = 109 * scale;
        if (t < 14) sprite.setDepth(backdrop);
        resize(sprite, scale);
        this.under
          .lineStyle(3, sun, 0.92)
          .strokeEllipse(x, y, 2.28 * radius, 2.28 * radius);
        for (let i = 0; i < 12; i++) {
          const a = (i * tau) / 12 + t * 0.17;
          const dx = Math.cos(a),
            dy = Math.sin(a);
          const px = x + dx * radius * 1.14,
            py = y + dy * radius * 1.14;
          streak(
            this.under,
            px,
            py,
            (-d * 42 + dy * 43) * scale,
            (-40 - dx * 43) * scale,
            12,
            amber,
            0.87,
          );
          crystal(this.over, px, py, a, scale * (i % 3 ? 10 : 22), true);
        }
        this.fx.light(gold, x, y, 245 * scale, t * 0.12, 0.5, backdrop);
        break;
      }
      case 19152:
      case 19153:
      case 19154: // SANCTUS
        this.pillar(x, t, e.clip - 19151);
        break;
      case 19131: // FEAR NOT
        this.under
          .lineStyle(6, sun, Math.max(0, 1 - t / 18))
          .strokeEllipse(x, y, 100 + t * 32, 36 + t * 8);
        break;
    }
  }

  // Bright travelling core inside a dark rim. Draw behind the fighters so
  // the beam does not hide the hurt pose, even when the muzzle is close.
  private beam(
    x: number,
    y: number,
    a: number,
    length: number,
    width: number,
    t: number,
    source?: { x: number; y: number },
  ) {
    const c = Math.cos(a),
      s = Math.sin(a);
    const dx = c * length,
      dy = s * length;
    // BLASTER's fan and its contact rays pass over his sleeves and legs.
    // Fade the upper spokes behind his face as the fan rotates.
    const reach = Math.min(length, 116 + 144 * Math.max(s, 0) ** 2);
    const fade = Math.min(1, 4 * (s + 0.65));
    const g = this.under;
    const band = (r: number, color: number, alpha: number) => {
      const px = -s * r,
        py = c * r;
      // VOLTEKKA widens from the crystal to the attack line just beyond
      // the glove. Join the flare to the exact edges of each band.
      if (source)
        this.over
          .fillStyle(color, alpha)
          .fillTriangle(
            source.x,
            source.y,
            x + c - px,
            y - py,
            x + c + px,
            y + py,
          );
      else if (fade > 0)
        streak(
          this.over,
          x + c * reach,
          y + s * reach,
          -c * reach,
          -s * reach,
          2 * r,
          color,
          alpha * fade,
        );
      g.fillStyle(color, alpha)
        .fillTriangle(x - px, y - py, x + px, y + py, x + dx + px, y + dy + py)
        .fillTriangle(
          x - px,
          y - py,
          x + dx + px,
          y + dy + py,
          x + dx - px,
          y + dy - py,
        );
    };
    band(width * 1.65, teal, 0.42);
    band(width * 1.16, jade, 0.86);
    band(width * 0.85, ice, 0.97);
    band(width * 0.47, 0xffffff, 1);
    for (let i = 0; i < 8; i++) {
      const h =
        (i % 2 ? -1 : 1) * width * (1.2 + 0.55 * Math.sin(t * 0.59 + i));
      const p = ((t * 21 + i * 79) % length) / length;
      streak(
        g,
        x + p * dx - s * h,
        y + p * dy + c * h,
        -c * 86,
        -s * 86,
        3.2,
        i % 3 ? ice : jade,
        0.92,
      );
    }
  }

  private gather(f: Fighter, p: number) {
    const origin = beamOrigin(f);
    if (!origin) return;
    const { x, y } = origin;
    this.charge(x, y, p, false);
    this.fx.light(blue + 1, x, y, 21 + p * 34, p * 3);
  }

  private voltekka(f: Fighter, y: number, d: number, t: number) {
    const origin = beamOrigin(f);
    if (!origin) return;
    const x = origin.x + 72 * d;
    const phase = (t % 6) / 6; // One travelling flare per strike.
    const width = 14 + 10 * (1 - phase) + (t >= 24 ? 9 : 0);
    this.fx.shadeStage(0.38);
    this.beam(x, y, d === 1 ? 0 : Math.PI, 672, width, t, origin);
    for (let i = 0; i < 24; i++) {
      const a = i * 0.7 - t * 0.5;
      const h = Math.sin(a) * width * 1.7;
      const rise = Math.sin(a + 0.7) * width * 1.7 - h;
      for (const side of [-1, 1])
        streak(
          this.under,
          x + d * i * 28,
          y + side * h,
          38 * d,
          side * rise * 1.35,
          6,
          ice,
          0.85,
        );
    }
    for (let i = 0; i < 4; i++) {
      const px = x + d * (i + phase) * 168;
      const r = width * (1.65 + 0.4 * Math.sin(i + t));
      this.under.lineStyle(3, ice, 0.9).strokeEllipse(px, y, 21, 2 * r);
    }
    this.fx.light(blue, x, y, 80 + width, t * 0.17, 0.88);
    this.fx.light(blue + 1, origin.x, origin.y, 56, t * 0.11);
  }

  private blaster(f: Fighter, t: number) {
    const origin = beamOrigin(f);
    if (!origin) return;
    const { x, y } = origin;
    const offset = x - f.x / ART_SCALE;
    // Each spoke can cross the full viewport from either wall. The old
    // 760 px drawing could end well before a distant victim.
    const reach = Math.hypot(WIDTH, HEIGHT) / ART_SCALE;
    const pulse = 1 - (t % 13) / 13;
    const sweep = t * 0.009;
    this.fx.shadeStage(0.56);
    for (let i = 0; i < 12; i++) {
      const a = sweep + (i * tau) / 12;
      // The two boxes start 97 px to either side. Thin out downward
      // rays as they approach that gap, leaving the safe spot clear.
      const c = Math.cos(a),
        s = Math.sin(a);
      const gap = Math.abs(offset * s - y * c) - 97 * s;
      if (gap <= 0) continue;
      const width = (5 + (i % 2 ? 3 : 7) * pulse) * Math.min(1, gap / 30);
      this.beam(x, y, a, reach, width, t + i);
    }
    this.under
      .lineStyle(3, jade, 0.9)
      .strokeEllipse(x, y, 180 + 50 * pulse, 180 + 50 * pulse);
    this.fx.light(blue, x, y, 192 + 88 * pulse, sweep, 0.8, backdrop);
    this.fx.light(blue + 1, x, y, 63 + 17 * pulse, -sweep);
  }

  private recall(x: number, y: number, angle: number, r: number, count = 3) {
    for (let i = 0; i < count; i++) {
      const a = angle + (i * tau) / 3;
      const px = x + r * Math.cos(a),
        py = y + Math.sin(a) * r * 0.46;
      const g = Math.sin(a) > 0 ? this.over : this.under;
      // Three short arcs leave the fighter visible between the shards.
      for (let j = 0; j < 8; j++) {
        const b = a - j * 0.12;
        streak(
          g,
          x + r * Math.cos(b),
          y + r * Math.sin(b) * 0.46,
          r * Math.sin(b) * 0.18,
          -r * Math.cos(b) * 0.083,
          6,
          ice,
          0.95 - j * 0.11,
        );
      }
      this.fx.light(blue, px, py, 60, a, 0.42);
      crystal(g, px, py, a + 1, 24);
    }
  }

  // Keep the highlight on the shaft, with a wider wake on the trailing side.
  private thrust(x: number, y: number, length: number, age: number) {
    if (age < 0 || age >= 15) return;
    const fade = 1 - age / 15;
    const tip = x + length;
    streak(this.over, tip, y, -length * 1.2, 0, 14 * fade, jade, 0.76 * fade);
    streak(this.over, tip, y, -length, 0, 6 * fade, 0xffffff, fade);
    for (const s of [-1, 1])
      streak(this.under, tip, y, -length * 1.6, s * 25, 10 * fade, ice, fade);
    this.fx.light(blue, tip, y, 102 * fade, age * 0.18, fade);
    crystal(this.over, tip, y, length < 0 ? Math.PI : 0, 21 * fade);
  }

  // The two ends of the spinning lance cross behind and in front of Delta.
  // On tick 14 the tips line up with ROUND's two contact boxes.
  private round(x: number, y: number, d: number, t: number) {
    if (t >= 28) return;
    const fade = Math.min(1, (28 - t) / 10);
    const r = 95 + 43 * Math.min(t / 14, 1);
    for (const side of [0, Math.PI]) {
      const head = side + (t - 14) * 0.3;
      for (let i = 0; i < Math.min(17, 3 + 2 * t); i++) {
        const a = head - i * 0.14;
        const c = Math.cos(a),
          s = Math.sin(a);
        const px = x + d * (17 + r * c),
          py = y + 42 * s;
        const g = s > 0 ? this.over : this.under;
        const alpha = fade * (1 - i / 17);
        const dx = d * r * (Math.cos(a - 0.24) - c);
        const dy = 42 * (Math.sin(a - 0.24) - s);
        streak(g, px, py, dx, dy, 17 * alpha, jade, alpha * 0.82);
        streak(g, px, py, dx, dy, 6 * alpha, ice, alpha);
        if (i === 0) {
          crystal(g, px, py, Math.atan2(-dy, -dx), 22 * fade);
          this.fx.light(blue, px, py, 82 * fade, a, 0.8 * fade);
        }
      }
    }
  }

  private launch(x: number, y: number, d: number, t: number) {
    if (t >= 30) return;
    // Sweep up from the ground to the second, high hit, then shed shards.
    const fade = Math.min(1, (30 - t) / 16);
    const p = Math.min(1, (t + 2) / 12);
    for (const sign of [-1, 1]) {
      const g = sign > 0 ? this.over : this.under;
      for (let j = 0; j < 20; j++) {
        const u = p - j * 0.05;
        if (u <= 0) break;
        const a = u * Math.PI;
        const px = x + d * (65 + sign * 85 * Math.sin(a) + 36 * u);
        const py = y - 325 * u;
        const dx = -d * (3 + sign * 21 * Math.cos(a));
        const width = fade * (1 - j / 21);
        streak(g, px, py, dx, 26, 29 * width, jade, 0.76 * width);
        streak(g, px, py, dx, 26, 12 * width, ice, width);
        if (!j) this.fx.light(blue, px, py, 128 * fade, a, 0.9 * fade);
      }
    }
    for (let i = 0; i < 7; i++) {
      const px = x + d * (73 + (i - 3) * (12 + t * 1.3));
      const py = y - (t + 2) * (6 + (i % 3) * 3);
      crystal(this.under, px, py, -1.57 + d * (i - 3) * 0.18, 24 * fade);
    }
  }

  // Both preparations stay centred on Delta. On a miss the light extinguishes
  // exactly when the stance stops catching, leaving only the recovery poses.
  private crossGuard(x: number, y: number, d: number, t: number) {
    if (t >= 24) return;
    const lock = Math.min(1, t / 12);
    const fade = Math.min(1, (t + 3) / 6, (24 - t) / 3);
    // Pull the tips up from his sides into the X on split-1. The two
    // receding trails run behind the helmet, the edges over his gloves.
    const cx = x + d * (t < 4 ? -8 : t < 8 ? -4 : 4);
    const cy = y - (t < 4 ? 76 : t < 8 ? 88 : 100);
    this.fx.shadeStage(0.39 * fade);
    this.fx.light(blue, cx, cy, 182 + 42 * lock, -0.4, fade, backdrop);
    for (const side of [-1, 1]) {
      const dir = d * side;
      for (let i = 0; i < 10; i++) {
        const p = (t - i) / 12;
        if (p < 0 || p > 1) continue;
        const a = 0.48 - p * 1.29;
        const r = 128 - 38 * p;
        const width = (1 - i / 10) * fade;
        const px = cx + dir * r * Math.cos(a);
        const py = cy + r * Math.sin(a);
        const dx = dir * (5 * Math.cos(a) - 26 * Math.sin(a));
        const dy = 5 * Math.sin(a) + 26 * Math.cos(a);
        streak(this.under, px, py, dx, dy, 24 * width, jade, 0.75 * width);
        streak(this.under, px, py, dx, dy, 9 * width, ivory, width);
      }
      const a = 0.48 - lock * 1.29;
      const dx = dir * 90 * Math.cos(a);
      const dy = 90 * Math.sin(a);
      const px = cx + dx,
        py = cy + dy;
      const tint = side > 0 ? jade : 0x41cfff;
      streak(this.over, px, py, -1.55 * dx, -1.55 * dy, 17 * fade, teal, fade);
      streak(this.over, px, py, -1.55 * dx, -1.55 * dy, 11 * fade, tint, fade);
      streak(this.over, px, py, -1.55 * dx, -1.55 * dy, 5 * fade, ivory, fade);
      crystal(this.over, px, py, Math.atan2(dy, dx), 21 * fade, false, fade);
      this.fx.light(blue + 1, px, py, 52, a * dir, 0.75 * fade);
    }
    if (t >= 12) {
      const glint = (24 - t) / 12;
      this.fx.light(blue + 1, cx, cy, 83 * glint, 0, glint);
      for (const side of [-1, 1])
        streak(this.over, cx, cy, side * 120 * glint, 0, 6, ivory, glint);
    }
  }

  // The spark advances through hit-stop. Draw each crescent as a continuous
  // ribbon so its bright edge stays smooth on a slow replay.
  private crossStrike(x: number, y: number, d: number, t: number) {
    if (t >= 21) return;
    const fade = Math.min(1, (21 - t) / 14);
    this.fx.shadeStage(0.78 * fade);
    this.fx.light(blue + 1, x, y, 340 * fade, 0, 0.85 * fade, backdrop);
    for (const side of [-1, 1]) {
      const age = t - (side > 0 ? 2 : 0);
      if (age < 0) continue;
      const tint = side > 0 ? jade : 0x41d9ff;
      const head = Math.min(1, (age + 1) / 6);
      const tail = Math.max(-1, Math.min(1, (age - 13) / 6));
      const span = 141 + 6 * age;
      const g = this.over;
      // u = 0 is the actual hit. Let the lower cut skim the ground and
      // turn the upper one skyward as the attacker leaves the lance.
      const edge = (
        width: number,
        offset: number,
        color: number,
        alpha: number,
      ) => {
        g.fillStyle(color, alpha * fade).beginPath();
        for (let i = 0; i <= 32; i++) {
          const p = 1 - Math.abs(i - 16) / 16;
          const u = tail + p * (head - tail);
          const r = 4 * p * (1 - p) * fade;
          const px = x + d * u * span;
          const py =
            y +
            side *
              (u * (96 + 32 * u) + (offset + (i < 16 ? width : -width)) * r) -
            24 * u * u;
          if (i === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath().fillPath();
      };
      if (head > tail) {
        edge(26, 0, teal, 0.58);
        edge(15, -1, tint, 0.92);
        edge(6, -6, 0xffffff, 1);
        edge(2, 29, ice, 0.85);
      }
      for (let i = 0; i < 6; i++) {
        const a = side * (0.22 + 0.14 * i);
        const r = (age + 2) * (9 + (i % 3) * 4);
        const dx = d * Math.cos(a),
          dy = Math.sin(a);
        const px = x + r * dx,
          py = y + r * dy;
        streak(this.under, px, py, -dx * 90, -dy * 90, 9 * fade, tint, fade);
        crystal(
          this.over,
          px,
          py,
          Math.atan2(dy, dx) + t * 0.21,
          (i % 2 ? 12 : 20) * fade,
          i % 3 === 1,
          fade,
        );
      }
    }
  }

  // Source pixels from Delta's planted foot to each painted hand and tip.
  private twinThrust(f: Fighter, x: number, y: number, d: number, t: number) {
    const blade = (gx: number, gy: number, tx: number, ty: number) => {
      const px = x + d * tx,
        py = y + ty;
      const dx = d * (gx - tx),
        dy = gy - ty;
      streak(this.over, px, py, dx, dy, 10, jade, 0.9);
      streak(this.over, px, py, dx, dy, 4, ivory, 1);
      this.fx.light(blue + 1, px, py, 51, Math.atan2(dy, dx), 0.85);
    };
    if (t < 4) {
      // FULL RECALL can parry a strike beyond the physical tips.
      const target = f.memory?.riposteTarget;
      const tip = target
        ? Math.max(121, Math.abs(target.x - f.x) / ART_SCALE)
        : 121;
      blade(64, -148, tip, -148);
      blade(64, -133, tip, -133);
    } else if (t < 8) {
      blade(20, -105, 88, -164);
      blade(20, -105, 88, -64);
    } else if (t < 12) {
      blade(60, -190, 113, -230);
      blade(-38, -129, -92, -102);
    } else if (t < 17) {
      const fade = (17 - t) / 5;
      this.fx.light(blue + 1, x, y - 114, 96 * fade, 0, fade);
      for (const side of [-1, 1])
        streak(this.over, x, y - 114, side * 108 * fade, 0, 7, ice, fade);
    }
  }

  // SKY BREAK spins the lance up from a crouch, plants it, then raises it.
  // The gold points climb from the ground and converge on the upright tip.
  private skyGuard(x: number, y: number, d: number, t: number) {
    if (t >= 60) return;
    const rise = Math.min(1, (t + 2) / 16);
    const lift = Math.max(0, Math.min(1, (t - 30) / 18));
    const fade = Math.min(1, (60 - t) / 6);
    const g = this.under;
    const radius = 68 + 39 * rise - 29 * lift;
    // Follow the painted tip in wall-4, crash-1 and the two recall poses.
    const tip = x + d * (t < 30 ? 48 : t < 40 ? 50 : t < 48 ? 42 : 36);
    const height = t < 40 ? 208 * rise : t < 48 ? 232 : 288;
    g.lineStyle(4, sun, fade).strokeEllipse(x, y - 4, radius * 2, 35);
    g.lineStyle(2, ivory, fade).strokeEllipse(x, y - 4, radius * 1.7, 27);
    // Staggered pairs leave the centre open for the sprite.
    for (let i = 0; i < 4; i++) {
      const p = ((t + 7 * i) % 28) / 28;
      const w = Math.sin(Math.PI * p) * fade;
      for (const side of [-1, 1]) {
        const offset = side * radius * (0.69 + 0.31 * Math.sin(p * Math.PI));
        const px = x + offset + (tip - x - offset) * lift * p ** 3;
        const py = y - p * height;
        streak(g, px, py, 0, 84 * w, 11, amber, 0.82 * w);
        streak(g, px, py, 0, 76 * w, 4, ivory, w);
        crystal(g, px, py, -Math.PI / 2, 20 * w, true, w);
      }
    }
    if (t < 25) return;
    const glow = fade * (0.8 + 0.2 * Math.sin(0.45 * t));
    const top = y - height;
    this.fx.light(gold, tip, top, 116 * glow, t * 0.13, glow);
    crystal(this.over, tip, top, -Math.PI / 2, 33 * glow, true, glow);
    for (const side of [-1, 1]) {
      const dx = side * 36 * glow;
      streak(this.over, tip, top, dx, 40 * glow, 10, sun, glow);
      streak(this.over, tip, top, dx, 40 * glow, 4, ivory, glow);
    }
  }

  private crossCut(x: number, y: number, t: number, warm = false) {
    if (t < 0 || t >= 18) return;
    const fade = 1 - t / 18,
      r = 74 + 6 * t;
    for (const s of [-1, 1]) {
      const dx = s * r * 0.89,
        dy = r * 0.68;
      const g = this.over;
      streak(
        g,
        x + dx,
        y - dy,
        -dx * 2,
        dy * 2,
        26 * fade,
        warm ? sun : jade,
        0.72 * fade,
      );
      streak(g, x + dx, y - dy, -dx * 2, dy * 2, 10 * fade, 0xffffff, fade);
      crystal(g, x + dx, y - dy, Math.atan2(-dy, dx), 21 * fade, warm, fade);
      crystal(g, x - dx, y + dy, Math.atan2(dy, -dx), 21 * fade, warm, fade);
    }
    // The weapon crosses in front. Keep the larger flash behind the faces.
    this.fx.light(
      warm ? gold : blue,
      x,
      y,
      215 * fade,
      t * 0.16,
      0.9 * fade,
      backdrop,
    );
    this.under
      .lineStyle(5 * fade, warm ? sun : jade, fade)
      .strokeEllipse(x, y, r * 1.9, r * 1.9);
  }

  private skyBreak(x: number, y: number, d: number, t: number) {
    // The grip stays in front of Delta's feet, including in a mirrored cast.
    const cx = x + 95 * d;
    const fade = Math.min(1, (480 - t) / 50);
    if (fade <= 0) return;
    this.fx.shadeStage((0.76 + 0.1 * Math.cos(t * 0.045)) * fade);
    if (t < 56) {
      this.crossCut(cx, y - 116, t, true);
      if (t < 24) this.charge(cx, y - 106, t / 24, false);
      this.thrust(x, y - 125, 150 * d, t - 24);
      this.burst(x + 121 * d, y - 120, t - 24, 108, false);
    } else if (t < 132) {
      this.launch(x, y, d, t - 56);
      this.burst(cx, y - 208, t - 70, 148, true);
      this.recall(cx, y - 248, t * 0.077, 140);
      if (t >= 116) this.fx.impact(x, t - 116, 154, blue);
    } else if (t < 282) {
      // Three alternating passes through the suspended attacker.
      const pass = skyPass(t),
        age = (t - 132) % 50;
      const px = x + d * pass.x,
        py = y + pass.y - 74;
      const facing = d * pass.dir;
      for (let i = -3; i <= 3; i++) {
        streak(
          this.under,
          px + facing * 108,
          py + i * 12,
          -facing * (250 + 64 * Math.cos(i * 4 + t * 0.3)),
          8 * i,
          14,
          i % 2 ? jade : ice,
          0.8,
        );
      }
      this.fx.light(blue, px + 165 * facing, py, 106, t * 0.12, 0.95);
      this.recall(cx, y - 236, t * 0.1, 128 + age);
      this.crossCut(cx, y - 236, age - 25, pass.dir < 0);
    } else if (t < 422) {
      // The cage closes into the point where his lance will land.
      const p = Math.min(1, (t - 282) / 108);
      const focus = x + 118 * d;
      const radius = 165 - 116 * p;
      this.recall(focus, y - 36, t * 0.11, radius + 32);
      this.charge(x - 54 * d, y - 232, p, true);
      for (let i = 0; i < 7; i++) {
        const a = (i * tau) / 7 + t * 0.045;
        const dx = radius * Math.cos(a),
          dy = 27 * Math.sin(a);
        const h = (44 + 115 * p) * (1 + 0.13 * Math.sin(t * 0.16 + i));
        const g = this.under;
        const py = y - 263 + dy;
        crystal(g, focus + dx, py, Math.PI / 2, 20 + 17 * p, i % 2 === 0);
        streak(g, focus + dx, py, 0, -h, 11, jade, 0.85);
      }
      this.burst(x - 54 * d, y - 198, t - 342, 128, true);
      if (t >= 390) {
        const drop = ((t - 390) / 32) ** 2;
        this.beam(
          focus,
          y - 510,
          Math.PI / 2,
          180 + 330 * drop,
          5 + 16 * drop,
          t,
        );
      }
    } else {
      const age = t - 422;
      const impact = x + 135 * d;
      this.fx.light(
        gold,
        impact,
        y - 68,
        320 * fade,
        age * 0.07,
        fade,
        backdrop,
      );
      this.burst(impact, y - 38, age, 127, true);
      this.fx.impact(impact, age, 270, blue);
      if (age < 28)
        this.beam(impact, y - 540, Math.PI / 2, 540, 51 * (1 - age / 28), age);
      for (let i = 0; i < 16; i++) {
        const dx = (i % 2 ? -1 : 1) * (25 + age * (2 + (i % 7)));
        const py = y - Math.max(0, age * (6 + (i % 6)) - age * age * 0.23);
        const a = 1 - age / 58;
        crystal(
          this.under,
          impact + dx,
          py,
          age * 0.32 + i,
          23 * a,
          i % 3 === 0,
          a,
        );
      }
    }
  }

  delta(f: Fighter) {
    const x = f.x / ART_SCALE,
      y = f.y / ART_SCALE,
      d = f.facing,
      t = f.age;
    const full = f.memory?.full;
    if (full && !full.paying && !inCrashFlight(f)) {
      // The five-second timer only starts after the casting pose.
      const windup = full.waiting ? 1 - t / 50 : 0;
      const spin = -full.ticks * 0.047 - windup * tau;
      this.recall(
        x,
        y - 99 - 42 * windup,
        spin,
        117 + 43 * windup,
        f.memory?.recall,
      );
      if (full.waiting)
        this.fx.light(blue, x, y - 115, 156 * (1 - windup), spin, 0.6);
    }
    switch (f.branch) {
      case 17020:
      case 17021:
      case 17026:
        this.thrust(x, y - 86, d * 147, f.branch === 17020 ? t - 8 : t);
        break;
      case 17022:
        if (t < 10) {
          for (let i = -2; i <= 2; i++)
            streak(
              this.under,
              x,
              y - 105 + i * 21,
              -d * (74 + t * 16),
              5 * i,
              10,
              i % 2 ? jade : ice,
              0.78,
            );
        } else this.thrust(x, y - 128, -d * 130, t - 10);
        break;
      case 17023:
        this.thrust(x, y - 128, -d * 130, t);
        break;
      case 17024:
        this.round(
          x,
          y - 141 - 43 * Math.sin((Math.min(t, 14) * Math.PI) / 14),
          d,
          t,
        );
        break;
      case 17064:
        this.crossGuard(x, y, d, t);
        break;
      case 17180:
        this.skyGuard(x, y, d, t);
        break;
      case 17060: {
        const target = f.memory?.riposteTarget;
        const reach = target ? Math.abs(target.x - f.x) / ART_SCALE : 0;
        this.thrust(x, y - 125, d * Math.max(150, reach), t - 16);
        break;
      }
      case 17065:
        this.twinThrust(f, x, y, d, t);
        break;
      case 17181:
        this.skyBreak(x, y, d, t);
        break;
      case 17110:
        // Blocking on release pauses newly spawned objects at age -1.
        // The fighter clock already has the firing pose and active box.
        if (t < 30) this.voltekka(f, y - 125, d, t);
        break;
      case 17140: // PAYBACK
        if (t < 40) {
          this.recall(x, y - 99, t * 0.09, 117 - t * 2.6);
          this.charge(x + d * 24, y - 112, t / 40, false);
        }
        break;
      case 17141: {
        // Retain the lance's wake after the dash ends on hit.
        const fade = 1 - t / 25;
        for (let i = -3; i <= 3; i++) {
          streak(
            this.under,
            x + d * 130,
            y - 120 + i * 9,
            -d * 510 * fade,
            i * 11,
            10 * fade,
            i % 2 ? jade : ice,
            fade,
          );
        }
        break;
      }
      case 17160:
        if (t >= 50 && t < 170) this.gather(f, (t - 50) / 120);
        break;
      case 17030:
      case 17031: {
        const pass = f.branch === 17030;
        const u = t - (pass ? 75 : 51);
        if (u < 0 || u > 15) break;
        const dir = pass ? d : -d;
        const pose = animationFrame(f.branch, t, 'delta');
        const px = x + d * pose.dx;
        const py = y + pose.dy - pose.height / 2;
        for (let i = -3; i <= 3; i++)
          streak(
            this.under,
            px,
            py + 9 * i,
            -dir * (270 + 37 * i),
            i * 3,
            6,
            i % 2 ? jade : ice,
            0.87,
          );
        break;
      }
    }
  }

  private deltaShot(
    e: Effect,
    sprite: Phaser.GameObjects.Image,
    owner: Fighter,
  ) {
    const x = e.x / ART_SCALE,
      y = e.y / ART_SCALE,
      t = e.age;
    switch (e.clip) {
      case 371:
        // One-stock flashes play behind the fighters while the match runs.
        // Fade with the flash itself, even after ECHO's four-tick pose ends.
        if (
          t < 46 &&
          (e.originBranch === 17110 ||
            e.originBranch === 17170 ||
            e.originBranch === 17180)
        )
          this.fx.shadeStage(0.94 * Math.min(1, (46 - t) / 18));
        break;
      case 17111:
      case 17112:
      case 17113:
        // The fighter draws a continuous beam over the original tile span.
        sprite.setVisible(false);
        break;
      case 17161:
        sprite.setVisible(false);
        this.blaster(owner, t);
        break;
      case 17152:
        this.burst(x, y, t, 190, false);
        break;
      case 17056: {
        // CRASH INTRUDE scatters debris along the floor.
        this.fx.impact(x, t, 212, blue);
        const p = t / 15;
        for (let i = 0; i < 12; i++) {
          const dx = (i % 2 ? 1 : -1) * (35 + i * 14);
          const h = 4 * p * (1 - p) * (39 + (i % 4) * 19);
          streak(
            this.under,
            x + dx * p,
            -2,
            -dx * 0.21,
            -h,
            14 * (1 - p),
            teal,
            1 - p,
          );
          crystal(this.over, x + dx * p, -h, t * 0.23 + i, 13 * (1 - p));
        }
        break;
      }
    }
  }

  effect(e: Effect, sprite: Phaser.GameObjects.Image, owner: Fighter) {
    if (e.who === 'saiba') this.saibaShot(e, sprite);
    else if (e.who === 'delta') this.deltaShot(e, sprite, owner);
    else return;
    // Only the leading spark, never its children or a blocked strike.
    if (!e.spark || e.spark.blocked || e.clip !== e.impact) return;
    const x = e.x / ART_SCALE,
      y = e.y / ART_SCALE,
      t = e.age;
    switch (e.originBranch) {
      case 19120:
        this.burst(x, y, t, 127, true);
        break;
      case 19142:
        this.burst(x, y, t, 215, true);
        break;
      case 19033:
      case 19012:
        this.burst(x, y, t, 98, true);
        break;
      case 17140:
        this.burst(x, y, t - 4, 155, false);
        break;
      case 17160: {
        // The rotating fan and the strike clocks are independent. A short
        // filament reaches each actual contact, including off-axis targets.
        const origin = beamOrigin(owner);
        if (t < 12 && origin) {
          const { x: ox, y: oy } = origin;
          this.beam(
            ox,
            oy,
            Math.atan2(y - oy, x - ox),
            Math.hypot(x - ox, y - oy),
            8 * (1 - t / 12),
            t,
          );
        }
        if (e.impact === 340) this.burst(x, y, t, 142, false);
        break;
      }
      case 17110:
        if (e.impact === 340) this.burst(x, y, t, 125, false);
        break;
      case 17065:
        this.crossStrike(x, y, e.facing, t);
        break;
      case 17060:
        this.burst(x, y, t, 66, false);
        break;
      case 17014:
      case 17030:
      case 17031:
        this.burst(x, y, t, 85, false);
        break;
    }
  }
}
