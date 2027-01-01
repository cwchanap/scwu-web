import type Phaser from 'phaser';
import type { Effect, Fighter } from './matchTypes';
import { ART_SCALE } from './characters';
import {
  type SkillInk,
  tau,
  sun,
  ivory,
  amber,
  gold,
  backdrop,
  streak,
  crystal,
  isImpact,
  isLanding,
} from './skillInk';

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

function feathers(ink: SkillInk, x: number, y: number, t: number, d: number) {
  for (let i = 0; i < 12; i++) {
    const p = (t / 35 + i / 12) % 1;
    const a = i * 2.4 + p * 4;
    const side = d || (i % 2 ? 1 : -1);
    const cx = x - side * (90 + p * 192) + 19 * Math.cos(a);
    const cy = y + Math.sin(i * 2.4) * p * 138 + (d ? 48 * p * p : -125 * p);
    const dx = 20 * Math.cos(a),
      dy = 15 * Math.sin(a);
    const g = i % 3 ? ink.under : ink.over;
    streak(g, cx, cy, dx, dy, 12, ivory, 1 - p);
    streak(g, cx, cy, -dx, -dy, 12, 0x8ac4ff, 1 - p);
    streak(g, cx - dx, cy - dy, dx * 2, dy * 2, 2, sun, 1 - p);
  }
}

function landing(ink: SkillInk, x: number, age: number) {
  if (age >= 30) return;
  const p = (age + 1) / 31;
  const r = 245 * p ** 0.65;
  ink.fx.impact(x, age, 196, gold);
  ink.over
    .lineStyle(6 * (1 - p), amber, 1 - p)
    .strokeEllipse(x, -4, r * 2, r * 0.32);
  ink.over.lineStyle(4, ivory, 1 - p).strokeEllipse(x, -6, r * 2, r * 0.32);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const px = x + side * r * (0.42 + i * 0.15);
      const height = (42 + 15 * i) * Math.sin(Math.PI * p);
      streak(ink.under, px, -4, side * height, -height, 18, sun, 1 - p);
      crystal(ink.over, px, -height, side * p * 3, 14, true, 1 - p);
    }
  }
}

// An expanding floor seal and a fan of light at the base of each pillar.
function pillar(ink: SkillInk, x: number, t: number, level: number) {
  const fade = 1 - t / 22;
  const r = (75 + level * 22) * (1 - 0.7 * fade * fade);
  const g = ink.under;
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
      ink.fx.light(
        gold + 1,
        px + side * i * 5,
        y,
        (17 + level * 6) * fade,
        t * 0.04,
        fade,
      );
    }
  }
  ink.fx.impact(x, t, 94 + level * 38, gold);
}

// Draw on the seal's tilted plane. The outer sparks accelerate as the
// bound drawing opens into a phoenix, before the live shot is released.
function fireSeal(ink: SkillInk, x: number, y: number, t: number) {
  const p = Math.min(1, t / 90);
  const r = 64 + 32 * p + 4 * Math.sin(t * 0.19);
  const turn = t * (0.035 + 0.00045 * t);
  ink.under.lineStyle(3, amber, 0.85).strokeEllipse(x, y, r * 1.24, r * 2);
  ink.under.lineStyle(2, ivory, 0.95).strokeEllipse(x, y, r * 1.14, r * 1.88);
  for (let i = 0; i < 12; i++) {
    const a = turn + (tau * i) / 12;
    const dx = Math.cos(a),
      dy = Math.sin(a);
    const px = x + dx * r * 0.62,
      py = y + dy * r;
    const layer = dx > 0 ? ink.over : ink.under;
    const flame = (18 + 9 * Math.sin(t * 0.27 + i * 2)) * p;
    streak(layer, px, py, dy * flame, -flame * 2, 12 * p, amber, 0.85);
    streak(layer, px, py, dy * flame * 0.7, -flame * 1.4, 6 * p, ivory, 1);
    crystal(layer, px, py, a, 5 + 5 * p, true);
  }
  ink.fx.light(gold, x, y, r * 1.8, turn, 0.25 + p * 0.5, backdrop);
}

// Place the charge below the health bar and forward of the halo. The
// travelling orb blends back to its collision centre by its first live tick.
const novaForward = 128,
  novaDrop = 99;

export function drawSaiba(ink: SkillInk, f: Fighter) {
  const x = f.x / ART_SCALE,
    y = f.y / ART_SCALE,
    t = f.age,
    d = f.facing;
  if (f.hp > 0 && !f.held) {
    if (isLanding(f.action)) ink.fx.impact(x, t, 78, gold);
    if (f.action === 'getUp' && t >= 7 && t < 19) {
      const fade = (19 - t) / 12;
      ink.fx.light(gold + 1, x + d * 70, -1, 46 * fade, d * t * 0.13, fade);
    }
  }
  switch (f.branch) {
    case 19020: // ADVENT
      if (t >= 14 && t < 30) feathers(ink, x, y - 107, t, d);
      if (t >= 54 && t < 75) feathers(ink, x, y - 130, t, 0);
      if (t >= 75) landing(ink, x, t - 75);
      break;
    case 19025: {
      // OVERSHADOW can only intercept during the first pose.
      if (t >= 40) break;
      const guard = x + d * 64;
      const pulse = Math.sin((Math.PI * t) / 40);
      ink.under
        .lineStyle(4, sun, 0.85)
        .strokeEllipse(guard, y - 128, 56 + 24 * pulse, 215);
      for (let i = 0; i < 6; i++) {
        const a = (tau * i) / 6 + t * 0.1;
        crystal(
          ink.over,
          guard + Math.cos(a) * d * (28 + 12 * pulse),
          y - 128 + 107 * Math.sin(a),
          a,
          11,
          true,
        );
      }
      ink.fx.light(gold + 1, guard, y - 204, 38 + 24 * pulse, t * 0.1, 0.75);
      break;
    }
    case 19026:
      feathers(ink, x, y - 135, t, d);
      break;
    case 19027:
      if (t >= 5) ink.burst(x + d * 94, y - 112, t - 5, 102, true);
      break;
    case 19031:
      fireSeal(ink, x + d * 118, y - 132, t);
      break;
    case 19032: {
      // The seal closes onto the sword during the thrust, then the bird flies.
      if (t < 14) {
        const p = t / 14;
        ink.fx.light(
          gold + 1,
          x + d * (118 - 48 * p),
          y - 132,
          115 - 60 * p,
          p * 2,
        );
      }
      break;
    }
    case 19033: // AKASHIC BUSTER dives along the bird's route.
      if (t < 36) feathers(ink, x, y - 145, t, d);
      break;
    case 19045: // COSMO NOVA
      ink.fx.shadeStage(
        0.48 * Math.min(t / 32, 1, Math.max(0, (155 - t) / 20)),
      );
      if (t >= 14 && t < 100) {
        const cx = x + d * novaForward,
          cy = y - 365 + novaDrop;
        ink.charge(cx, cy, (t - 14) / 86, true);
        if (t >= 28) {
          const tip = x + d * 56,
            top = y - 341;
          streak(ink.under, tip, top, cx - tip, cy - top, 12, sun, 0.85);
          streak(ink.under, tip, top, cx - tip, cy - top, 5, ivory, 1);
          ink.fx.light(gold + 1, tip, top, 48, t * 0.09, 0.9);
        }
      }
      break;
    case 19051: // SANCTUS lifts the target overhead after the third pillar.
      ink.fx.shadeStage(
        0.52 * Math.min(t / 28, 1, Math.max(0, (188 - t) / 24)),
      );
      if (t >= 138 && t < 161)
        ink.charge(
          x + d * (t < 150 ? 84 : t < 156 ? 55 : 0),
          y - 225,
          (t - 138) / 23,
          true,
        );
      if (t >= 161) {
        const age = t - 161;
        ink.burst(x, y - 238, age, 205, true);
        if (age < 30) {
          const fade = 1 - age / 30;
          for (let i = 0; i < 16; i++) {
            const a = (tau * i) / 16;
            const r = (1 - fade * fade) * (i % 2 ? 215 : 310);
            const dx = Math.cos(a) * r,
              dy = Math.sin(a) * r;
            streak(ink.under, x, y - 238, dx, dy, 28 * fade, sun, fade);
            streak(ink.under, x, y - 238, dx, dy, 12 * fade, ivory, fade);
            crystal(ink.over, x + dx, y - 238 + dy, a, 21 * fade, true, fade);
          }
        }
      }
      break;
  }
}

export function drawSaibaEffect(
  ink: SkillInk,
  e: Effect,
  sprite: Phaser.GameObjects.Image,
) {
  const x = e.x / ART_SCALE,
    y = e.y / ART_SCALE,
    t = e.age,
    d = e.facing;
  switch (e.clip) {
    case 371:
    case 374:
      ink.shadeCast(t);
      break;
    case 19112:
    case 19113: {
      // KURO and SHIRO close from opposite heights.
      const side = e.clip === 19112 ? 1 : -1;
      const fade = Math.max(0, 1 - t / 18);
      for (let i = -1; i <= 1; i++) {
        const py = y + i * 12;
        streak(
          ink.over,
          x + 47 * d,
          py,
          -152 * d,
          side * 77,
          9 * fade,
          side === 1 ? 0x914cfa : sun,
          fade,
        );
        streak(
          ink.over,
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
      ink.under
        .lineStyle(2, sun, 0.86)
        .strokeEllipse(x, -3, 78 + 24 * Math.cos(t * 0.2), 17);
      for (let i = 0; i < 5; i++)
        ink.fx.light(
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
        ink.under
          .lineStyle(5 - i, i === 1 ? sun : amber, 1 - i * 0.2)
          .strokeEllipse(x - d * i * 16 * r, y, 58 * r, (212 - i * 30) * r);
      }
      for (let i = 0; i < 8; i++) {
        const a = (i * tau) / 8 + t * 0.13;
        const px = x + 28 * r * Math.cos(a),
          py = y + 101 * r * Math.sin(a);
        streak(ink.under, px, py, -d * (40 + (i % 3) * 36) * r, 0, 4, sun, 0.8);
        crystal(ink.over, px, py, a, 8, true);
      }
      break;
    }
    case 19122:
      if (t >= 90) resize(sprite, 0.38 + 0.36 * Math.min(1, (t - 90) / 20));
      break;
    case 19123: {
      // Firebird
      const flap = Math.sin(t * 0.43);
      resize(sprite, 1.24 + flap * 0.07);
      for (let i = -3; i <= 3; i++) {
        const tail = -d * (120 + Math.cos(t * 0.27 + i) * 40);
        const lift = i * (18 + flap * 6);
        streak(ink.under, x, y, tail, lift, 18, amber, 0.76);
        streak(ink.under, x, y, tail * 0.82, lift * 0.82, 12, ivory, 0.96);
      }
      ink.fx.light(gold, x, y, 105, t * 0.07, 0.55);
      break;
    }
    case 19140:
    case 19141:
      sprite.x += d * novaForward * ART_SCALE;
      sprite.y += novaDrop * ART_SCALE;
      sprite.setDepth(backdrop);
      break;
    case 19142: {
      // Behind her hands until the shot becomes active at tick 14.
      const remaining = Math.max(0, 1 - t / 14);
      const dx = d * novaForward * remaining,
        dy = novaDrop * remaining;
      const cx = x + dx,
        cy = y + dy;
      sprite.x += dx * ART_SCALE;
      sprite.y += dy * ART_SCALE;
      // Start ball-3 at 66% (144 px) to match ball-2's 146 px charge.
      const scale = 1 - 0.34 * remaining;
      const radius = 109 * scale;
      if (t < 14) sprite.setDepth(backdrop);
      resize(sprite, scale);
      ink.under
        .lineStyle(3, sun, 0.92)
        .strokeEllipse(cx, cy, 2.28 * radius, 2.28 * radius);
      for (let i = 0; i < 12; i++) {
        const a = (i * tau) / 12 + t * 0.17;
        const dx = Math.cos(a),
          dy = Math.sin(a);
        const px = cx + dx * radius * 1.14,
          py = cy + dy * radius * 1.14;
        streak(
          ink.under,
          px,
          py,
          (-d * 42 + dy * 43) * scale,
          (-40 - dx * 43) * scale,
          12,
          amber,
          0.87,
        );
        crystal(ink.over, px, py, a, scale * (i % 3 ? 10 : 22), true);
      }
      ink.fx.light(gold, cx, cy, 245 * scale, t * 0.12, 0.5, backdrop);
      break;
    }
    case 19152:
    case 19153:
    case 19154: // SANCTUS
      pillar(ink, x, t, e.clip - 19151);
      break;
    case 19131: {
      // FEAR NOT
      const p = Math.min(1, (t + 1) / 27);
      const r = 225 * (1 - (1 - p) ** 3);
      const cx = x + (d * r) / 3;
      ink.fx.impact(x, t, 230, gold);
      ink.under.lineStyle(7, sun, 1 - p).strokeEllipse(cx, y, 2 * r, r * 0.34);
      ink.over.lineStyle(3, ivory, 1 - p).strokeEllipse(cx, y, 2 * r, r * 0.34);
      for (let i = 0; i < 16; i++) {
        const a = (tau * i) / 16;
        const px = cx + r * Math.cos(a),
          py = y + 0.17 * r * Math.sin(a);
        const lift = (i % 2 ? 76 : 136) * Math.sin(Math.PI * p);
        streak(ink.under, px, py, 0, -lift, 15, sun, 1 - p);
        crystal(ink.over, px, py - lift, t * 0.11, 13, true, 1 - p);
      }
      break;
    }
  }

  if (!isImpact(e)) return;
  switch (e.originBranch) {
    case 19120:
      ink.burst(x, y, t, 127, true);
      break;
    case 19142:
      ink.burst(x, y, t, 215, true);
      break;
    case 19033:
    case 19012:
      ink.burst(x, y, t, 98, true);
      break;
  }
}
