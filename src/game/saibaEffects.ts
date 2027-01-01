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
    case 19033: // AKASHIC BUSTER dives along the bird's route.
      if (t < 36) feathers(ink, x, y - 145, t, d);
      break;
    case 19045: // COSMO NOVA
      ink.fx.shadeStage(
        0.48 * Math.min(t / 32, 1, Math.max(0, (155 - t) / 20)),
      );
      if (t >= 14 && t < 100) ink.charge(x, y - 365, (t - 14) / 86, true);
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
      if (t >= 161) ink.burst(x, y - 238, t - 161, 181, true);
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
    case 19141:
      sprite.setDepth(backdrop);
      break;
    case 19142: {
      // Behind her hands until the shot becomes active at tick 14.
      const scale = Math.min(1, 0.34 + (t * 0.66) / 14);
      const radius = 109 * scale;
      if (t < 14) sprite.setDepth(backdrop);
      resize(sprite, scale);
      ink.under
        .lineStyle(3, sun, 0.92)
        .strokeEllipse(x, y, 2.28 * radius, 2.28 * radius);
      for (let i = 0; i < 12; i++) {
        const a = (i * tau) / 12 + t * 0.17;
        const dx = Math.cos(a),
          dy = Math.sin(a);
        const px = x + dx * radius * 1.14,
          py = y + dy * radius * 1.14;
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
      ink.fx.light(gold, x, y, 245 * scale, t * 0.12, 0.5, backdrop);
      break;
    }
    case 19152:
    case 19153:
    case 19154: // SANCTUS
      pillar(ink, x, t, e.clip - 19151);
      break;
    case 19131: // FEAR NOT
      ink.under
        .lineStyle(6, sun, Math.max(0, 1 - t / 18))
        .strokeEllipse(x, y, 100 + t * 32, 36 + t * 8);
      break;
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
