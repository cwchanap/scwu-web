import type Phaser from 'phaser';
import type { Effect, Fighter } from './matchTypes';
import { animationFrame, type Pose } from './animations';
import { armourOf, ART_SCALE } from './characters';
import ui from './generated/ui.json';
import { fighterPlacement, fighterPose } from './matchActors';
import { GROUND, HEIGHT, WIDTH } from './matchWorld';
import {
  type SkillInk,
  tau,
  jade,
  ice,
  teal,
  sun,
  ivory,
  amber,
  blue,
  gold,
  backdrop,
  streak,
  crystal,
  isImpact,
  isLanding,
} from './skillInk';

// Move the entire count by the same amount. A clipped count moves
// higher so shifting it inward doesn't cover the next opponent's count.
export function deltaCountShift(
  e: Effect,
  effects: readonly Effect[],
  scroll: number,
) {
  const group = e.glyphOf;
  if (group?.striker !== 'delta') return 0;
  const { label, digits, width } = ui.combo;
  const anchor = effects.find(
    (other) => other.glyphOf === group && other.clip === label,
  );
  if (!anchor) return 0;
  const x = anchor.x - scroll;
  const text = animationFrame(label, e.age, 'kgt');
  const digit = animationFrame(digits[0], e.age, 'kgt');
  const left =
    (width * (String(group.count).length - 1) - digit.dx) * ART_SCALE;
  const right = (text.dx + text.width) * ART_SCALE;
  return Math.max(left, Math.min(WIDTH - right, x)) - x;
}

// Only the rapid pulses use response 406. The knockdown (340) spawns
// some of the same particles, so use their original response, not their clip.
export function fadeVoltekka(e: Effect, sprite: Phaser.GameObjects.Image) {
  if (
    e.who !== 'delta' ||
    e.impact !== 406 ||
    (e.originBranch !== 17160 && e.originBranch !== 17110)
  )
    return;
  const peak = e.clip === 406 ? 0.8 : 0.4;
  sprite.setAlpha(
    sprite.alpha *
      peak *
      Math.max(0, 1 - e.age / (e.originBranch === 17110 ? 2 : 4)),
  );
}

// Use the existing art on the effect's clock, including an ECHO replay.
// JOIN's weapon spark still plays on block or miss. Only a clean contact
// replaces the shared knockdown flash (340) with the larger green star.
export function deltaAccent(e: Effect) {
  if (e.who !== 'delta') return;
  if (e.originBranch === 17014 && e.clip === 340) {
    const pose = animationFrame(17074, Math.floor(e.age / 2), e.who);
    return { pose, x: e.x, y: e.y, scaleX: 2.3, scaleY: 2.3, angle: 0 };
  }
  if (e.originBranch === 17016 && e.clip === 17075) {
    // Turn the short slash along the floor. Keep its pivot fixed as the
    // later frames break away and their cropped heights change.
    const pose = animationFrame(17073, Math.floor((e.age * 3) / 4), e.who);
    const offset = pose.dy - pose.height / 2;
    return {
      pose,
      x: e.x - e.facing * (75 + offset) * ART_SCALE,
      y: e.y + (pose.dx * 0.55 - 14) * ART_SCALE,
      scaleX: 0.55,
      scaleY: 1,
      angle: (e.facing * Math.PI) / 2,
    };
  }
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

// A single fan of splinters on heavy recoil. Rapid hits have their own sparks.
function reaction(ink: SkillInk, f: Fighter) {
  if (f.hp <= 0 || f.held) return;
  const { action, age, facing } = f;
  const x = f.x / ART_SCALE;
  if (isLanding(action)) ink.fx.impact(x, age, 110, blue);
  if (
    age >= 19 ||
    (action !== 'hitHeavy' && action !== 'jumpHit' && action !== 'launchUp')
  )
    return;
  const g = ink.over;
  const t = age / 19;
  for (let i = 0; i < 7; i++) {
    const a = i * 0.43 - 1.5;
    const dx = -facing * Math.cos(a),
      dy = Math.sin(a);
    const distance = (116 + (i % 3) * 24 + 117 * t) / ART_SCALE;
    const px = x + dx * distance;
    const py = (f.y - 184 + 72 * t * t) / ART_SCALE + dy * distance;
    const length = ((i % 2 ? 22 : 36) * (1 - t)) / ART_SCALE;
    const width = length / 5;
    streak(g, px, py, dx * length, dy * length, width * 2, 0x23dfb6, 1 - t);
    g.fillStyle(0xe0ffff, 1 - t).fillTriangle(
      px + dx * length,
      py + dy * length,
      px - width * dy,
      py + width * dx,
      px - dx * width,
      py - dy * width,
    );
  }
}

// DELTA's entrance. The stage dims behind the seal, never over either
// fighter. All light and debris run on the same clock as the landing.
function lanceDrop(ink: SkillInk, f: Fighter) {
  const t = f.age;
  if (t < 21 || t >= 191) return;
  const x = f.x / ART_SCALE;
  const d = f.facing;
  const g = ink.entrance;
  const layer = g.depth;
  // The wake and debris were measured in canvas pixels relative to the floor.
  const shard = (
    px: number,
    py: number,
    width: number,
    dx: number,
    dy: number,
    color: number,
    alpha: number,
  ) => {
    g.fillStyle(color, alpha).fillTriangle(
      x + (px - width) / ART_SCALE,
      py / ART_SCALE,
      x + (px + width) / ART_SCALE,
      py / ART_SCALE,
      x + (px + dx) / ART_SCALE,
      (py + dy) / ART_SCALE,
    );
  };
  const mint = 0x31ffc1;
  const ice = 0xe0ffff;
  const fall = t - 82;
  const power = Math.min(1, (t - 21) / 24, (122 - t) / 40);
  if (power > 0) {
    ink.fx.shadeStage(0.48 * power);
    // A pair of rings closes around the landing point, then races out.
    for (const lag of [0, 8]) {
      const age = fall - lag;
      const radius = age < 0 ? 54 - age * 1.5 : 54 + 6 * age;
      const alpha = power * Math.max(0, 1 - Math.max(0, age) / 28);
      g.lineStyle(4 / ART_SCALE, lag ? ice : mint, alpha).strokeEllipse(
        x,
        0,
        radius * 2,
        radius * 0.32,
      );
    }
    ink.fx.stamp(blue, x, -4, 540, 64, power, 0, layer);
  }
  if (fall < 0) {
    // The points rise at different speeds around a spinning column.
    for (let i = 0; i < 12; i++) {
      const angle = i * 2.4 + t * 0.06;
      const h = ((t - 21) * (3 + (i % 4)) + i * 43) % 360;
      shard(
        d * Math.cos(angle) * (140 - h * 0.23),
        -h,
        4,
        0,
        -24 - i * 3,
        i % 3 ? mint : ice,
        power * (1 - h / 360),
      );
    }
    // The ring climbs to meet the descending lance.
    const charge = Math.min(1, (t - 21) / 30);
    const height = 50 + 202 * charge;
    const cx = x - d * height * 0.25;
    ink.fx.light(blue, cx, -height, 80 + 165 * charge, t * 0.06, power, layer);
    ink.fx.stamp(blue + 1, cx, -height, 520, 22, power, 0, layer);
  }
  if (t >= 52 && fall < 12) {
    // A tapered wake behind the armour, shrinking away on contact.
    const length = Math.min(1, (t - 52) / 29, 1 - fall / 12);
    for (const [width, colour] of [
      [100, 0x00bcac],
      [60, mint],
      [24, ice],
    ]) {
      shard(
        -d * 95,
        -GROUND,
        width * length,
        d * 190,
        GROUND,
        colour,
        0.82 * length,
      );
    }
  }
  ink.fx.impact(x, fall, 185, blue);
  if (fall >= 0 && fall < 45) {
    const k = fall / 45;
    for (let i = 0; i < 18; i++) {
      const vx = (i % 2 ? -1 : 1) * (70 + ((i * 97) % 250));
      const vy = 260 + ((i * 157) % 720);
      shard(
        vx * k,
        -vy * k * (1 - k),
        5,
        vx * 0.08,
        -vy * 0.08 * (1 - 2 * k),
        i % 3 ? mint : ice,
        1 - k,
      );
    }
  }
  if (t >= 136) {
    const split = t - 147;
    const flare = Math.max(0, 1 - Math.abs(split) / 12);
    ink.fx.stamp(blue + 1, x, -116, 600 * flare, 78, flare);
    ink.fx.light(
      blue,
      x - d * Math.max(0, split) * 1.5,
      -116 - Math.max(0, split) * 2,
      260,
      t * 0.06,
      (191 - t) / 55,
      layer,
    );
  }
}

// Bright travelling core inside a dark rim. Draw behind the fighters so
// the beam does not hide the hurt pose, even when the muzzle is close.
function beam(
  ink: SkillInk,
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
  const g = ink.under;
  const band = (r: number, color: number, alpha: number) => {
    const px = -s * r,
      py = c * r;
    // VOLTEKKA widens from the crystal to the attack line just beyond
    // the glove. Join the flare to the exact edges of each band.
    if (source)
      ink.over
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
        ink.over,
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
    const h = (i % 2 ? -1 : 1) * width * (1.2 + 0.55 * Math.sin(t * 0.59 + i));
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

function gather(ink: SkillInk, f: Fighter, p: number) {
  const origin = beamOrigin(f);
  if (!origin) return;
  const { x, y } = origin;
  ink.charge(x, y, p, false);
  ink.fx.light(blue + 1, x, y, 21 + p * 34, p * 3);
}

function voltekka(ink: SkillInk, f: Fighter, y: number, d: number, t: number) {
  const origin = beamOrigin(f);
  if (!origin) return;
  const x = origin.x + 72 * d;
  const phase = (t % 6) / 6; // One travelling flare per three hits.
  const width = 14 + 10 * (1 - phase) + (t >= 24 ? 9 : 0);
  ink.fx.shadeStage(0.38);
  beam(ink, x, y, d === 1 ? 0 : Math.PI, 672, width, t, origin);
  for (let i = 0; i < 24; i++) {
    const a = i * 0.7 - t * 0.5;
    const h = Math.sin(a) * width * 1.7;
    const rise = Math.sin(a + 0.7) * width * 1.7 - h;
    for (const side of [-1, 1])
      streak(
        ink.under,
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
    ink.under.lineStyle(3, ice, 0.9).strokeEllipse(px, y, 21, 2 * r);
  }
  ink.fx.light(blue, x, y, 80 + width, t * 0.17, 0.88);
  ink.fx.light(blue + 1, origin.x, origin.y, 56, t * 0.11);
}

function blaster(ink: SkillInk, f: Fighter, t: number) {
  const origin = beamOrigin(f);
  if (!origin) return;
  const { x, y } = origin;
  const offset = x - f.x / ART_SCALE;
  // Each spoke can cross the full viewport from either wall. The old
  // 760 px drawing could end well before a distant victim.
  const reach = Math.hypot(WIDTH, HEIGHT) / ART_SCALE;
  const pulse = 1 - (t % 13) / 13;
  const sweep = t * 0.009;
  ink.fx.shadeStage(0.56);
  for (let i = 0; i < 12; i++) {
    const a = sweep + (i * tau) / 12;
    // The two boxes start 97 px to either side. Thin out downward
    // rays as they approach that gap, leaving the safe spot clear.
    const c = Math.cos(a),
      s = Math.sin(a);
    const gap = Math.abs(offset * s - y * c) - 97 * s;
    if (gap <= 0) continue;
    const width = (5 + (i % 2 ? 3 : 7) * pulse) * Math.min(1, gap / 30);
    beam(ink, x, y, a, reach, width, t + i);
  }
  ink.under
    .lineStyle(3, jade, 0.9)
    .strokeEllipse(x, y, 180 + 50 * pulse, 180 + 50 * pulse);
  ink.fx.light(blue, x, y, 192 + 88 * pulse, sweep, 0.8, backdrop);
  ink.fx.light(blue + 1, x, y, 63 + 17 * pulse, -sweep);
}

function recall(
  ink: SkillInk,
  x: number,
  y: number,
  angle: number,
  r: number,
  count = 3,
) {
  for (let i = 0; i < count; i++) {
    const a = angle + (i * tau) / 3;
    const px = x + r * Math.cos(a),
      py = y + Math.sin(a) * r * 0.46;
    const g = Math.sin(a) > 0 ? ink.over : ink.under;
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
    ink.fx.light(blue, px, py, 60, a, 0.42);
    crystal(g, px, py, a + 1, 24);
  }
}

// Keep the highlight on the shaft, with a wider wake on the trailing side.
function thrust(
  ink: SkillInk,
  x: number,
  y: number,
  length: number,
  age: number,
) {
  if (age < 0 || age >= 15) return;
  const fade = 1 - age / 15;
  const tip = x + length;
  streak(ink.over, tip, y, -length * 1.2, 0, 14 * fade, jade, 0.76 * fade);
  streak(ink.over, tip, y, -length, 0, 6 * fade, 0xffffff, fade);
  for (const s of [-1, 1])
    streak(ink.under, tip, y, -length * 1.6, s * 25, 10 * fade, ice, fade);
  ink.fx.light(blue, tip, y, 102 * fade, age * 0.18, fade);
  crystal(ink.over, tip, y, length < 0 ? Math.PI : 0, 21 * fade);
}

// The two ends of the spinning lance cross behind and in front of Delta.
// On tick 14 the tips line up with ROUND's two contact boxes.
function round(ink: SkillInk, x: number, y: number, d: number, t: number) {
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
      const g = s > 0 ? ink.over : ink.under;
      const alpha = fade * (1 - i / 17);
      const dx = d * r * (Math.cos(a - 0.24) - c);
      const dy = 42 * (Math.sin(a - 0.24) - s);
      streak(g, px, py, dx, dy, 17 * alpha, jade, alpha * 0.82);
      streak(g, px, py, dx, dy, 6 * alpha, ice, alpha);
      if (i === 0) {
        crystal(g, px, py, Math.atan2(-dy, -dx), 22 * fade);
        ink.fx.light(blue, px, py, 82 * fade, a, 0.8 * fade);
      }
    }
  }
}

function launch(ink: SkillInk, x: number, y: number, d: number, t: number) {
  if (t >= 30) return;
  // Sweep up from the ground to the second, high hit, then shed shards.
  const fade = Math.min(1, (30 - t) / 16);
  const p = Math.min(1, (t + 2) / 12);
  for (const sign of [-1, 1]) {
    const g = sign > 0 ? ink.over : ink.under;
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
      if (!j) ink.fx.light(blue, px, py, 128 * fade, a, 0.9 * fade);
    }
  }
  for (let i = 0; i < 7; i++) {
    const px = x + d * (73 + (i - 3) * (12 + t * 1.3));
    const py = y - (t + 2) * (6 + (i % 3) * 3);
    crystal(ink.under, px, py, -1.57 + d * (i - 3) * 0.18, 24 * fade);
  }
}

// Both preparations stay centred on Delta. On a miss the light extinguishes
// exactly when the stance stops catching, leaving only the recovery poses.
function crossGuard(ink: SkillInk, x: number, y: number, d: number, t: number) {
  if (t >= 24) return;
  const lock = Math.min(1, t / 12);
  const fade = Math.min(1, (t + 3) / 6, (24 - t) / 3);
  // Pull the tips up from his sides into the X on split-1. The two
  // receding trails run behind the helmet, the edges over his gloves.
  const cx = x + d * (t < 4 ? -8 : t < 8 ? -4 : 4);
  const cy = y - (t < 4 ? 76 : t < 8 ? 88 : 100);
  ink.fx.shadeStage(0.39 * fade);
  ink.fx.light(blue, cx, cy, 182 + 42 * lock, -0.4, fade, backdrop);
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
      streak(ink.under, px, py, dx, dy, 24 * width, jade, 0.75 * width);
      streak(ink.under, px, py, dx, dy, 9 * width, ivory, width);
    }
    const a = 0.48 - lock * 1.29;
    const dx = dir * 90 * Math.cos(a);
    const dy = 90 * Math.sin(a);
    const px = cx + dx,
      py = cy + dy;
    const tint = side > 0 ? jade : 0x41cfff;
    streak(ink.over, px, py, -1.55 * dx, -1.55 * dy, 17 * fade, teal, fade);
    streak(ink.over, px, py, -1.55 * dx, -1.55 * dy, 11 * fade, tint, fade);
    streak(ink.over, px, py, -1.55 * dx, -1.55 * dy, 5 * fade, ivory, fade);
    crystal(ink.over, px, py, Math.atan2(dy, dx), 21 * fade, false, fade);
    ink.fx.light(blue + 1, px, py, 52, a * dir, 0.75 * fade);
  }
  if (t >= 12) {
    const glint = (24 - t) / 12;
    ink.fx.light(blue + 1, cx, cy, 83 * glint, 0, glint);
    for (const side of [-1, 1])
      streak(ink.over, cx, cy, side * 120 * glint, 0, 6, ivory, glint);
  }
}

// The spark advances through hit-stop. Draw each crescent as a continuous
// ribbon so its bright edge stays smooth on a slow replay.
function crossStrike(
  ink: SkillInk,
  x: number,
  y: number,
  d: number,
  t: number,
) {
  if (t >= 21) return;
  const fade = Math.min(1, (21 - t) / 14);
  ink.fx.shadeStage(0.78 * fade);
  ink.fx.light(blue + 1, x, y, 340 * fade, 0, 0.85 * fade, backdrop);
  for (const side of [-1, 1]) {
    const age = t - (side > 0 ? 2 : 0);
    if (age < 0) continue;
    const tint = side > 0 ? jade : 0x41d9ff;
    const head = Math.min(1, (age + 1) / 6);
    const tail = Math.max(-1, Math.min(1, (age - 13) / 6));
    const span = 141 + 6 * age;
    const g = ink.over;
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
      streak(ink.under, px, py, -dx * 90, -dy * 90, 9 * fade, tint, fade);
      crystal(
        ink.over,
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
function twinThrust(
  ink: SkillInk,
  f: Fighter,
  x: number,
  y: number,
  d: number,
  t: number,
) {
  const blade = (gx: number, gy: number, tx: number, ty: number) => {
    const px = x + d * tx,
      py = y + ty;
    const dx = d * (gx - tx),
      dy = gy - ty;
    streak(ink.over, px, py, dx, dy, 10, jade, 0.9);
    streak(ink.over, px, py, dx, dy, 4, ivory, 1);
    ink.fx.light(blue + 1, px, py, 51, Math.atan2(dy, dx), 0.85);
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
    ink.fx.light(blue + 1, x, y - 114, 96 * fade, 0, fade);
    for (const side of [-1, 1])
      streak(ink.over, x, y - 114, side * 108 * fade, 0, 7, ice, fade);
  }
}

// SKY BREAK spins the lance up from a crouch, plants it, then raises it.
// The gold points climb from the ground and converge on the upright tip.
function skyGuard(ink: SkillInk, x: number, y: number, d: number, t: number) {
  if (t >= 60) return;
  const rise = Math.min(1, (t + 2) / 16);
  const lift = Math.max(0, Math.min(1, (t - 30) / 18));
  const fade = Math.min(1, (60 - t) / 6);
  const g = ink.under;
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
  ink.fx.light(gold, tip, top, 116 * glow, t * 0.13, glow);
  crystal(ink.over, tip, top, -Math.PI / 2, 33 * glow, true, glow);
  for (const side of [-1, 1]) {
    const dx = side * 36 * glow;
    streak(ink.over, tip, top, dx, 40 * glow, 10, sun, glow);
    streak(ink.over, tip, top, dx, 40 * glow, 4, ivory, glow);
  }
}

function crossCut(
  ink: SkillInk,
  x: number,
  y: number,
  t: number,
  warm = false,
) {
  if (t < 0 || t >= 18) return;
  const fade = 1 - t / 18,
    r = 74 + 6 * t;
  for (const s of [-1, 1]) {
    const dx = s * r * 0.89,
      dy = r * 0.68;
    const g = ink.over;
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
  ink.fx.light(
    warm ? gold : blue,
    x,
    y,
    215 * fade,
    t * 0.16,
    0.9 * fade,
    backdrop,
  );
  ink.under
    .lineStyle(5 * fade, warm ? sun : jade, fade)
    .strokeEllipse(x, y, r * 1.9, r * 1.9);
}

function skyBreak(ink: SkillInk, x: number, y: number, d: number, t: number) {
  // The grip stays in front of Delta's feet, including in a mirrored cast.
  const cx = x + 95 * d;
  const fade = Math.min(1, (480 - t) / 50);
  if (fade <= 0) return;
  ink.fx.shadeStage((0.76 + 0.1 * Math.cos(t * 0.045)) * fade);
  if (t < 56) {
    crossCut(ink, cx, y - 116, t, true);
    if (t < 24) ink.charge(cx, y - 106, t / 24, false);
    thrust(ink, x, y - 125, 150 * d, t - 24);
    ink.burst(x + 121 * d, y - 120, t - 24, 108, false);
  } else if (t < 132) {
    launch(ink, x, y, d, t - 56);
    ink.burst(cx, y - 208, t - 70, 148, true);
    recall(ink, cx, y - 248, t * 0.077, 140);
    if (t >= 116) ink.fx.impact(x, t - 116, 154, blue);
  } else if (t < 282) {
    // Three alternating passes through the suspended attacker.
    const pass = skyPass(t),
      age = (t - 132) % 50;
    const px = x + d * pass.x,
      py = y + pass.y - 74;
    const facing = d * pass.dir;
    for (let i = -3; i <= 3; i++) {
      streak(
        ink.under,
        px + facing * 20,
        py + i * 12,
        -facing * (250 + 64 * Math.cos(i * 4 + t * 0.3)),
        8 * i,
        14,
        i % 2 ? jade : ice,
        0.8,
      );
    }
    ink.fx.light(blue, px + 165 * facing, py, 106, t * 0.12, 0.95);
    recall(ink, cx, y - 236, t * 0.1, 128 + age);
    crossCut(ink, cx, y - 236, age - 25, pass.dir < 0);
  } else if (t < 422) {
    // The cage closes into the point where his lance will land.
    const p = Math.min(1, (t - 282) / 108);
    const focus = x + 118 * d;
    const radius = 165 - 116 * p;
    recall(ink, focus, y - 36, t * 0.11, radius + 32);
    ink.charge(x - 54 * d, y - 232, p, true);
    for (let i = 0; i < 7; i++) {
      const a = (i * tau) / 7 + t * 0.045;
      const dx = radius * Math.cos(a),
        dy = 27 * Math.sin(a);
      const h = (44 + 115 * p) * (1 + 0.13 * Math.sin(t * 0.16 + i));
      const g = ink.under;
      const py = y - 263 + dy;
      crystal(g, focus + dx, py, Math.PI / 2, 20 + 17 * p, i % 2 === 0);
      streak(g, focus + dx, py, 0, -h, 11, jade, 0.85);
    }
    // The two crystal strikes land as the victim falls and the cage closes.
    crossCut(ink, x + 100 * d, y - 94, t - 300, false);
    crossCut(ink, x + 108 * d, y - 72, t - 342, true);
    ink.burst(x - 54 * d, y - 198, t - 342, 128, true);
    if (t >= 390) {
      const drop = ((t - 390) / 32) ** 2;
      beam(
        ink,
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
    ink.fx.light(gold, impact, y - 68, 320 * fade, age * 0.07, fade, backdrop);
    ink.burst(impact, y - 38, age, 127, true);
    ink.fx.impact(impact, age, 270, blue);
    if (age < 28)
      beam(ink, impact, y - 540, Math.PI / 2, 540, 51 * (1 - age / 28), age);
    for (let i = 0; i < 16; i++) {
      const dx = (i % 2 ? -1 : 1) * (25 + age * (2 + (i % 7)));
      const py = y - Math.max(0, age * (6 + (i % 6)) - age * age * 0.23);
      const a = 1 - age / 58;
      crystal(
        ink.under,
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

export function drawDelta(ink: SkillInk, f: Fighter) {
  if (f.branch === 17080) lanceDrop(ink, f);
  reaction(ink, f);
  const x = f.x / ART_SCALE,
    y = f.y / ART_SCALE,
    d = f.facing,
    t = f.age;
  const full = f.memory?.full;
  if (full && !full.paying && !inCrashFlight(f)) {
    // The five-second timer only starts after the casting pose.
    const windup = full.waiting ? 1 - t / 50 : 0;
    const spin = -full.ticks * 0.047 - windup * tau;
    recall(
      ink,
      x,
      y - 99 - 42 * windup,
      spin,
      117 + 43 * windup,
      f.memory?.recall,
    );
    if (full.waiting)
      ink.fx.light(blue, x, y - 115, 156 * (1 - windup), spin, 0.6);
  }
  switch (f.branch) {
    case 17020:
    case 17021:
    case 17026:
      thrust(ink, x, y - 86, d * 147, f.branch === 17020 ? t - 8 : t);
      break;
    case 17022:
      if (t < 10) {
        for (let i = -2; i <= 2; i++)
          streak(
            ink.under,
            x,
            y - 105 + i * 21,
            -d * (74 + t * 16),
            5 * i,
            10,
            i % 2 ? jade : ice,
            0.78,
          );
      } else thrust(ink, x, y - 128, -d * 130, t - 10);
      break;
    case 17023:
      thrust(ink, x, y - 128, -d * 130, t);
      break;
    case 17024:
      round(
        ink,
        x,
        y - 141 - 43 * Math.sin((Math.min(t, 14) * Math.PI) / 14),
        d,
        t,
      );
      break;
    case 17064:
      crossGuard(ink, x, y, d, t);
      break;
    case 17180:
      skyGuard(ink, x, y, d, t);
      break;
    case 17060: {
      const target = f.memory?.riposteTarget;
      const reach = target ? Math.abs(target.x - f.x) / ART_SCALE : 0;
      thrust(ink, x, y - 125, d * Math.max(150, reach), t - 16);
      break;
    }
    case 17065:
      twinThrust(ink, f, x, y, d, t);
      break;
    case 17181:
      skyBreak(ink, x, y, d, t);
      break;
    case 17110:
      // Blocking on release pauses newly spawned objects at age -1.
      // The fighter clock already has the firing pose and active box.
      if (t < 30) voltekka(ink, f, y - 125, d, t);
      break;
    case 17140: // PAYBACK
      if (t < 40) {
        recall(ink, x, y - 99, t * 0.09, 117 - t * 2.6);
        ink.charge(x + d * 24, y - 112, t / 40, false);
      }
      break;
    case 17141: {
      // Retain the lance's wake after the dash ends on hit.
      const fade = 1 - t / 25;
      for (let i = -3; i <= 3; i++) {
        streak(
          ink.under,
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
      if (t >= 50 && t < 170) gather(ink, f, (t - 50) / 120);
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
          ink.under,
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

export function drawDeltaEffect(
  ink: SkillInk,
  e: Effect,
  sprite: Phaser.GameObjects.Image,
  owner: Fighter,
) {
  const x = e.x / ART_SCALE,
    y = e.y / ART_SCALE,
    t = e.age;
  switch (e.clip) {
    case 371:
      if (
        e.originBranch === 17110 ||
        e.originBranch === 17170 ||
        e.originBranch === 17180
      )
        ink.shadeCast(t);
      break;
    case 17111:
    case 17112:
    case 17113:
      // The fighter draws a continuous beam over the original tile span.
      sprite.setVisible(false);
      break;
    case 17161:
      sprite.setVisible(false);
      blaster(ink, owner, t);
      break;
    case 17152:
      ink.burst(x, y, t, 190, false);
      break;
    case 17056: {
      // CRASH INTRUDE scatters debris along the floor.
      ink.fx.impact(x, t, 212, blue);
      const p = t / 15;
      for (let i = 0; i < 12; i++) {
        const dx = (i % 2 ? 1 : -1) * (35 + i * 14);
        const h = 4 * p * (1 - p) * (39 + (i % 4) * 19);
        streak(
          ink.under,
          x + dx * p,
          -2,
          -dx * 0.21,
          -h,
          14 * (1 - p),
          teal,
          1 - p,
        );
        crystal(ink.over, x + dx * p, -h, t * 0.23 + i, 13 * (1 - p));
      }
      break;
    }
  }

  if (!isImpact(e)) return;
  switch (e.originBranch) {
    case 17140:
      ink.burst(x, y, t - 4, 155, false);
      break;
    case 17160: {
      // The rotating fan and the strike clocks are independent. A short
      // filament reaches each actual contact, including off-axis targets.
      const origin = beamOrigin(owner);
      if (t < 12 && origin) {
        const { x: ox, y: oy } = origin;
        beam(
          ink,
          ox,
          oy,
          Math.atan2(y - oy, x - ox),
          Math.hypot(x - ox, y - oy),
          8 * (1 - t / 12),
          t,
        );
      }
      if (e.impact === 340) ink.burst(x, y, t, 142, false);
      break;
    }
    case 17110:
      if (e.impact === 340) ink.burst(x, y, t, 125, false);
      break;
    case 17065:
      crossStrike(ink, x, y, e.facing, t);
      break;
    case 17060:
      ink.burst(x, y, t, 66, false);
      break;
    case 17014:
    case 17030:
    case 17031:
      ink.burst(x, y, t, 85, false);
      break;
  }
}
