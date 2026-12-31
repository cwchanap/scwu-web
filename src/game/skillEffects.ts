import Phaser from 'phaser';
import { SaibaDeltaEffects } from './saibaDeltaEffects';
import { animationFrame } from './animations';
import { ART_SCALE } from './characters';
import { commanderHeight, FIGHTER_Z } from './matchActors';
import { STAGE_PIERCER } from './rules/piercer';
import { GROUND, HEIGHT, WIDTH } from './matchWorld';
import type { Match } from './match';
import type { Effect, Fighter } from './matchTypes';
import { lampState } from './rules/clock';
import { depthOf } from './hud';
import ui from './generated/ui.json';

export const SKILL_SHEET = 'skill-effects';
export function loadSkillEffects(load: Phaser.Loader.LoaderPlugin) {
  load.spritesheet(
    SKILL_SHEET,
    new URL('./skill-effects.png', import.meta.url).href,
    {
      frameWidth: 320,
      frameHeight: 160,
    },
  );
}

// The first row is the spinning bit. The four beam frames have a blue and
// an amber pair. The round lights occupy the central half of their cell.
const AMBER_BEAM = 5,
  BLUE = 7,
  GOLD = 9,
  GROUND_BURST = 11;
const ray = (f: Fighter) =>
  f.who === 'shuwa' &&
  [263, 264, 265, 278, 279, 280].includes(Number(f.branch));
// GIGA DRILL's three sizes. The object origins come from moves.json,
// while the rendered axes meet the hand in the charge pose.
const drills = [
  { move: 16100, length: 220, height: 118, origin: 88, axis: 88 },
  { move: 16102, length: 305, height: 170, origin: 180, axis: 100 },
  { move: 16103, length: 390, height: 222, origin: 184, axis: 112 },
];
// DRILL TOSS checks guard direction at the motor. Its attack box and
// artwork sit this far ahead of that point, even during a super freeze.
const TOSS_OFFSET = 24;
const toppaSpark = (e: Effect) =>
  e.who === 'toppa' && !!e.spark && Number(e.originBranch) >= 16000;
const rapidBeam = (f: Fighter) =>
  ray(f) || (f.who === 'shuwa' && f.branch === 16000);

// In story battles the muzzle can be outside the camera. Extend the usual
// screen-wide beam by that distance, up to the far edge of its attack box.
function beamReach(match: Match, e: Effect) {
  const edge = match.cameraX + (e.facing > 0 ? WIDTH : 0);
  const visible = ((edge - e.x) * e.facing) / ART_SCALE;
  // SPECIUM RAY's display (273) starts 55 pixels ahead of its box (269/282).
  const reach = e.clip === 16001 ? 2 * 628 : 2 * 644 - 55;
  return Math.min(reach, Math.max(650, visible + 10));
}

function flashLight(match: Match, f: Fighter) {
  const lamp = lampState(match, f);
  return {
    colour: lamp === 'red' ? GOLD : BLUE,
    power: lamp === 'dark' ? 0.7 : 1,
  };
}
const combo = new Set([ui.combo.label, ...ui.combo.digits]);
const countGlyph = (e: Effect) =>
  e.who === 'kgt' && e.age >= 0 && combo.has(Number(e.clip));
// A struck fighter drops one layer below the normal fighter layer.
const behind = depthOf(FIGHTER_Z - 2, 0),
  front = depthOf(84, 0);

// Hide superseded lettering only on screen. Freeing the objects early would
// change the slot order of later spawns. Simultaneous hits can share an age.
export function olderCount(e: Effect, effects: readonly Effect[]) {
  const group = e.glyphOf;
  return (
    !!group &&
    effects.some((other) => {
      const next = other.glyphOf;
      return (
        next &&
        next !== group &&
        next.victim === group.victim &&
        (next.striker === 'delta' ||
          group.striker === 'delta' ||
          (next.striker === 'fivetimes' && group.striker === 'fivetimes')) &&
        other.age >= 0 &&
        (other.age < e.age || (other.age === e.age && next.count > group.count))
      );
    })
  );
}

// Move the entire count by the same amount. A clipped count sits one row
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
  if (x + right <= 0 || x - left >= WIDTH) return 0;
  return Math.max(left, Math.min(WIDTH - right, x)) - x;
}

// Only the nine rapid pulses use response 406. The knockdown (340) spawns
// some of the same particles, so use their original response, not their clip.
export function fadeVoltekka(e: Effect, sprite: Phaser.GameObjects.Image) {
  if (e.who !== 'delta' || e.originBranch !== 17160 || e.impact !== 406) return;
  const peak = e.clip === 406 ? 0.8 : 0.4;
  sprite.setAlpha(sprite.alpha * peak * Math.max(0, 1 - e.age / 13));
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

// All accents sample the actor's current clock. A paused or interrupted
// move never leaves an independent tween running in the next screen.
export class SkillEffects {
  private pool: Phaser.GameObjects.Image[] = [];
  private used = 0;
  private shade?: Phaser.GameObjects.Rectangle;
  private shards?: Phaser.GameObjects.Graphics;
  private dropLines?: Phaser.GameObjects.Graphics;
  private rayLines?: Phaser.GameObjects.Graphics;
  private cleaverArc?: Phaser.GameObjects.Graphics;
  private accents: SaibaDeltaEffects;
  constructor(private scene: Phaser.Scene) {
    this.accents = new SaibaDeltaEffects(scene, this);
  }

  clear() {
    this.shade?.setVisible(false).setAlpha(0);
    this.rayLines?.clear();
    this.cleaverArc?.clear();
    this.dropLines?.clear();
    this.shards?.clear();
    this.accents.clear();
    while (this.used) this.pool[--this.used].setVisible(false);
  }

  private stamp(
    frame: number,
    x: number,
    y: number,
    w: number,
    h: number,
    alpha = 1,
    angle = 0,
    depth = front,
  ) {
    const sprite = this.pool[this.used++];
    const image = sprite ?? this.scene.add.image(0, 0, SKILL_SHEET);
    if (!sprite) this.pool.push(image);
    return image
      .setVisible(true)
      .setTexture(SKILL_SHEET, frame)
      .setPosition(x * ART_SCALE, GROUND + y * ART_SCALE)
      .setScale((w * ART_SCALE) / 320, (h * ART_SCALE) / 160)
      .setRotation(angle)
      .setFlip(false, false)
      .setDepth(depth)
      .setAlpha(alpha)
      .setBlendMode(
        frame < 3 ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD,
      );
  }

  light(
    frame: number,
    x: number,
    y: number,
    size: number,
    angle: number,
    alpha = 1,
    depth = front,
  ) {
    this.stamp(frame, x, y, 2 * size, size, alpha, angle, depth);
  }

  // A low shock wave travels along the floor while the central spray fades.
  impact(x: number, age: number, size: number, colour: number) {
    if (age < 0 || age >= 22) return;
    const t = age / 22;
    this.stamp(
      colour,
      x,
      -3,
      size * (1 + 2 * t),
      size * (0.18 + 0.22 * t),
      1 - t,
    );
    this.stamp(
      GROUND_BURST,
      x,
      0,
      size * (1 + t),
      size * (0.6 + t),
      0.9 * (1 - t),
      0,
      behind,
    );
  }

  private reaction(f: Fighter) {
    const { who, action, age, facing } = f;
    if ((who !== 'delta' && who !== 'saiba') || f.hp <= 0 || f.held) return;
    const x = f.x / ART_SCALE;
    if (
      action === 'knockdown' ||
      action === 'bounceDown' ||
      action === 'slamBounce'
    ) {
      if (who === 'delta') this.impact(x, age, 110, BLUE);
      else this.impact(x, age, 78, GOLD);
    }
    if (who === 'saiba' && action === 'getUp' && age >= 7 && age < 19) {
      const fade = (19 - age) / 12;
      this.light(
        GOLD + 1,
        x + facing * 70,
        -1,
        46 * fade,
        facing * age * 0.13,
        fade,
      );
    }

    // A single fan of crystal splinters on heavy recoil. Rapid hits keep
    // their own contact sparks and never accumulate particles.
    if (
      who !== 'delta' ||
      age >= 19 ||
      (action !== 'hitHeavy' && action !== 'jumpHit' && action !== 'launchUp')
    )
      return;
    const g = (this.shards ??= this.scene.add.graphics().setDepth(front));
    const t = age / 19;
    for (let i = 0; i < 7; i++) {
      const a = i * 0.43 - 1.5;
      const dx = -facing * Math.cos(a),
        dy = Math.sin(a);
      const distance = 116 + (i % 3) * 24 + 117 * t;
      const px = f.x + dx * distance,
        py = GROUND + f.y - 184 + dy * distance + 72 * t * t;
      const length = (i % 2 ? 22 : 36) * (1 - t);
      const width = length / 5;
      g.fillStyle(0x23dfb6, 1 - t).fillTriangle(
        px + dx * length,
        py + dy * length,
        px - width * dy,
        py + width * dx,
        px + width * dy,
        py - width * dx,
      );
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

  // Between the stage (12) and HUD (15+). Simultaneous rays share one shade.
  shadeStage(alpha: number) {
    this.shade ??= this.scene.add
      .rectangle(0, 0, WIDTH, HEIGHT, 0x060923)
      .setAlpha(0)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(depthOf(14, 0));
    this.shade.setVisible(true).setAlpha(Math.max(this.shade.alpha, alpha));
  }

  private rayCharge(
    x: number,
    y: number,
    d: number,
    t: number,
    colour: number,
  ) {
    const k = t / 95;
    const focus = Math.max(0, (t - 75) / 20);
    const cx = x + d * 67 * focus;
    this.shadeStage(0.65 * k);
    // The two lights spiral in from opposite sides as he crosses his arms.
    const angle = d * t * 0.078;
    const radius = 156 * (1 - k);
    this.light(colour, cx, y, 320 - 180 * k, angle, 0.9, behind);
    for (const side of [-1, 1]) {
      this.light(
        colour + 1,
        cx + side * radius * Math.cos(angle),
        y + side * radius * Math.sin(angle),
        24 + 40 * k,
        -angle,
      );
    }
    this.light(colour + 1, cx, y, 30 + 65 * k, -angle);
    if (focus > 0) this.stamp(colour + 1, cx, y, 840 * focus, 26, focus);
  }

  private speciumRay(
    x: number,
    y: number,
    d: number,
    t: number,
    hot: boolean,
    reach: number,
  ) {
    const power = Math.min(1, (222 - t) / 30);
    if (power <= 0) return;
    const colour = hot ? GOLD : BLUE;
    const burst = Math.max(0, 1 - t / 22, 1 - Math.abs(t - 190) / 16);
    const size =
      ((hot ? 108 : 90) + 38 * burst + 5 * Math.sin(t * 0.31)) * power;
    this.shadeStage(0.6 * power);

    // Keep the solid core behind the victim so the hit reaction reads
    // through the current. The narrow streaks stream out from the hands.
    const lines = (this.rayLines ??= this.scene.add
      .graphics()
      .setDepth(behind));
    const band = (
      offset: number,
      distance: number,
      length: number,
      height: number,
      tint: number,
      alpha: number,
    ) => {
      lines
        .fillStyle(tint, alpha * power)
        .fillRect(
          (x + d * distance) * ART_SCALE,
          GROUND + (y + offset - height / 2) * ART_SCALE,
          d * length * ART_SCALE,
          height * ART_SCALE,
        );
    };
    const edge = hot ? 0xff5010 : 0x2755ff;
    const glow = hot ? 0xffcb3d : 0x48eeff;
    band(0, -8, reach + 8, size, edge, 0.48);
    band(0, -8, reach + 8, size * 0.72, glow, 0.84);
    band(0, -8, reach + 8, size * 0.36, 0xffffff, 1);
    for (let i = 0; i < 12; i++) {
      const distance = (t * 14 + i * 167) % (reach - 10);
      const offset = (i % 2 ? 1 : -1) * size * (0.4 + (i % 5) * 0.08);
      band(offset, distance, 36 + (i % 3) * 24, 2, glow, 0.9);
    }
    const frame = (hot ? 5 : 3) + (Math.floor(t / 5) % 2);
    this.stamp(
      frame,
      x + d * (reach / 2 - 3),
      y,
      reach + 14,
      size * 2.1,
      0.64 * power,
    ).setFlip(d < 0, false);

    // A standing halo at the muzzle and a travelling shock front.
    if (t >= 190) {
      const release = (t - 190) / 32;
      this.light(
        colour,
        x,
        y,
        130 + 290 * release,
        d * t * 0.1,
        1 - release,
        behind,
      );
    }
    const wave = (t % 32) / 32;
    this.stamp(
      colour,
      x + d * wave * 535,
      y,
      148 * power,
      size * (1.6 + wave),
      1 - wave,
    );
    this.stamp(colour, x, y, 184 * power, size * 2.35, 1, d * 0.13);
    this.light(colour + 1, x - d * 13, y, size * 1.58, -d * t * 0.08);
    this.stamp(colour + 1, x, y, 110 * power, size * (2.6 + burst), 0.9);
  }

  // Five points converge on the armour, then fan out along the axe stroke.
  private commander(
    x: number,
    y: number,
    d: number,
    t: number,
    inFight: boolean,
  ) {
    if (t < 0 || t >= 193) return;
    const fade = Math.min(1, t / 16, (193 - t) / 38);
    if (!inFight) this.shadeStage(0.64 * fade);
    if (t < 60) {
      const height = commanderHeight(t);
      const core = y - height - 91;
      // A column follows the falling axe. Its target ring contracts
      // into the landing point before the floor burst spreads outward.
      this.stamp(AMBER_BEAM, x, core - 196, 430, 91, fade, Math.PI / 2, behind);
      this.light(GOLD, x, core, 229, t * 0.08, fade, behind);
      this.stamp(
        GOLD,
        x,
        y - 3,
        119 + height,
        26 + height / 6,
        fade,
        0,
        behind,
      );
    }
    this.impact(x, t - 60, 270, GOLD);
    if (t >= 60 && t < 86) {
      const shock = (t - 60) / 26;
      this.stamp(GROUND_BURST, x, y, 364 + 192 * shock, 184, 1 - shock);
      this.stamp(AMBER_BEAM, x, y - 12, 444, 60 * (1 - shock), 1 - shock);
    }
    const release = Math.max(0, (t - 148) / 45);
    const radius = 121 * Math.min(1, Math.max(0, t - 60) / 30) + 185 * release;
    // Frame the raised axe and keep the outer points inside the stage.
    const cx = x + 23 * d;
    const cy = y - 133;
    for (let i = 0; i < 5; i++) {
      const fall = Math.max(0, (60 - t) / (60 - i * 5));
      if (fall > 1) continue;
      const theta = i * Math.PI * 0.4 + (t - 60) * 0.023;
      const px = cx + d * (radius * Math.sin(theta) + fall * (i - 2) * 82);
      const py = cy - radius * Math.cos(theta) - 350 * fall * fall;
      const size = 38 + 15 * Math.sin(i + 0.14 * t);
      this.light(GOLD + 1, px, py, size, theta, fade, behind);
      this.stamp(GOLD + 1, px, py, 130, 9, fade, theta, behind);
      if (fall > 0)
        this.stamp(AMBER_BEAM, px, py - 55, 110, 13, fade, Math.PI / 2, behind);
      else if (radius > 0 && release < 0.5) {
        // Connect every second light. The beam bisects the two radii.
        const step = (2 * Math.PI) / 5;
        const angle = theta + step;
        const mid = radius * Math.cos(step);
        this.stamp(
          AMBER_BEAM,
          cx + d * mid * Math.sin(angle),
          cy - mid * Math.cos(angle),
          2 * radius * Math.sin(step),
          9,
          0.76 * (1 - release * 2),
          d * angle,
          behind,
        );
      }
    }
    const shine = 1 - Math.abs(t - 99) / 16;
    if (shine > 0) {
      this.stamp(GOLD + 1, x + 45 * d, y - 143, 330, 9, shine);
      this.light(GOLD + 1, x + 45 * d, y - 143, 34, 0, shine);
    }
    if (t >= 144) this.skyCleaver(x, y, d, t - 140);
  }

  // Trace the swing until a clean hit hands it off to the wider crescent.
  private skyCleaver(x: number, y: number, d: number, t: number) {
    if (t < 4 || t >= 24) return;
    const head = Math.min(1, (t - 4) / 10);
    const fade = Math.min(1, (24 - t) / 10);
    const point = (p: number) => {
      const angle = 1.24 - 2.85 * p;
      return [
        x + d * (38 + 123 * Math.cos(angle)),
        y - 123 + 115 * Math.sin(angle),
      ];
    };
    const [tipX, tipY] = point(head);
    this.light(GOLD + 1, tipX, tipY, 56 * fade, -d * head, fade);
    for (let i = 0; i < 12; i++) {
      const p = head - i / 14;
      if (p <= 0) break;
      const [ax, ay] = point(p);
      const [bx, by] = point(Math.max(0, p - 1 / 14));
      const k = fade * (1 - i / 12);
      this.stamp(
        5,
        (ax + bx) / 2,
        (ay + by) / 2,
        45,
        9 + 29 * k,
        k,
        Math.atan2(ay - by, ax - bx),
      );
    }
  }

  // Follow the confirmed swing through hit-stop (negative ticks) and the
  // launch. A solid edge stays readable against bright additive hit sparks.
  private skyCleaverArc(x: number, y: number, d: number, t: number) {
    if (t >= 19) return;
    const lift = Math.max(0, t) / 19;
    const sweep = Math.max(0, Math.min(1, 1 + t / 33));
    const fade = 1 - lift * lift;
    this.shadeStage(0.48 * fade);
    const arc = (this.cleaverArc ??= this.scene.add.graphics().setDepth(front));
    const start = 1.41 - lift * 2.4;
    // Start above the trail's highest point even on a late hit.
    const end = -0.5 - sweep * 0.65 - Math.min(1, lift * 2) * 0.89;
    const band = (radius: number, width: number, colour: number) => {
      arc.fillStyle(colour, fade).beginPath();
      for (let i = 0; i <= 48; i++) {
        const p = i <= 24 ? i / 24 : (48 - i) / 24;
        const angle = start + (end - start) * p;
        const r = radius + (i <= 24 ? width : -width) * Math.sin(p * Math.PI);
        const px = (x + d * (27 + r * Math.cos(angle))) * ART_SCALE;
        const py = GROUND + (y - 168 + r * Math.sin(angle)) * ART_SCALE;
        if (i === 0) arc.moveTo(px, py);
        else arc.lineTo(px, py);
      }
      arc.closePath().fillPath();
    };
    band(160, 25, 0x651346);
    band(160, 22, 0xff5418);
    band(163, 16, 0xffc322);
    band(166, 10, 0xfffee0);
    band(197, 3, 0xffce35);
  }

  // The contact spark keeps ticking while the fighters freeze. Anchor the
  // cut at the overlap and fan five sparks up along the launch.
  private skyCleaverHit(e: Effect) {
    const x = e.x / ART_SCALE,
      y = e.y / ART_SCALE,
      d = e.facing;
    const p = e.age / 21;
    const fade = 1 - p;
    const spread = 1 - fade * fade;
    const flash = 1 - e.age / 17;
    this.light(GOLD, x, y, 94 + 214 * spread, d * p, fade);
    if (flash > 0) {
      this.light(GOLD + 1, x, y, 132 * flash, -d * 0.28, flash);
      this.stamp(GOLD + 1, x, y, 596, 44 * flash, flash, -d * 1.1);
    }
    for (let i = -2; i <= 2; i++) {
      const angle = -1.3 + i * 0.48;
      const radius = (i % 2 ? 165 : 224) * spread + 16;
      const sx = x + d * radius * Math.cos(angle);
      const sy = y + radius * Math.sin(angle) + 26 * p * p;
      this.stamp(GOLD + 1, sx, sy, 260 * fade, 25, fade, d * angle);
      this.light(GOLD + 1, sx, sy, 48 * fade, d * p, fade);
    }
  }

  // The axe gathers the five points after the cross-through. On a KO the
  // actors stop on contact, but the round clock keeps drawing the seal.
  private cometCut(f: Fighter, match: Match) {
    const t = f.age;
    if (t < 62 || t > 71) return;
    const d = f.facing;
    const x = f.x / ART_SCALE + 79 * d,
      y = f.y / ART_SCALE - 127;
    const impact = t >= 70;
    const ko = impact && f.grabbed?.hp === 0 ? match.endingTicks : 0;
    const k = Math.min(1, (t - 62) / 8);
    const radius = ko ? 185 + 35 * Math.sin(ko * 0.065) : 180 * (1 - k);
    this.shadeStage(0.87);
    this.light(
      GOLD,
      x,
      y,
      100 + radius * 1.7,
      d * (k + ko * 0.025),
      0.8,
      behind,
    );
    for (let i = 0; i < 5; i++) {
      const angle = (2 * Math.PI * i) / 5 - Math.PI / 2 + d * (k - 1);
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      if (ko) {
        // Join every second point, tracing one edge at a time.
        const edge = Math.min(1, Math.max(0, (ko - ((i * 3) % 5) * 4) / 6));
        const a = angle + (4 * Math.PI) / 5;
        const dx = (x + Math.cos(a) * radius - px) * edge;
        const dy = (y + Math.sin(a) * radius - py) * edge;
        this.stamp(
          5,
          px + dx / 2,
          py + dy / 2,
          Math.hypot(dx, dy),
          22,
          0.95,
          Math.atan2(dy, dx),
          behind,
        );
      }
      if (radius > 0) this.light(GOLD + 1, px, py, 46, angle, 0.95);
    }
    if (impact) {
      this.stamp(GOLD + 1, x, y, 750, 48, 0.9, -d * 0.98);
      this.light(GOLD + 1, x, y, 170, 0, 0.95);
    }
  }

  // Object 18112 owns both the six live ticks and the fading shockwave.
  // The star follows the axe. The ground wave spreads equally from his feet.
  private cometBurst(e: Effect, star: Phaser.GameObjects.Image) {
    const t = e.age;
    const x = e.x / ART_SCALE,
      y = e.y / ART_SCALE;
    const rise = 1 - Math.pow(1 - Math.min(1, t / 12), 3);
    const fade = Math.min(1, (48 - t) / 30);
    const cx = x + e.facing * 55,
      cy = y - 120 - 48 * rise;
    this.shadeStage(0.82 * fade);
    star
      .setOrigin(0.5)
      .setPosition(cx * ART_SCALE, GROUND + cy * ART_SCALE)
      .setDepth(behind)
      .setScale((0.4 + rise + t * 0.003) * ART_SCALE)
      .setRotation(e.facing * (rise - 1) * 0.6);
    this.light(
      GOLD,
      cx,
      cy,
      165 + 330 * rise,
      -e.facing * t * 0.06,
      fade,
      behind,
    );
    if (t < 16) {
      this.light(GOLD + 1, cx, cy, 160 + 15 * t, t * 0.08, 1 - t / 16);
      this.stamp(GOLD + 1, cx, cy, 900, 52, 1 - t / 16, -e.facing * 0.98);
    }
    const reach = WIDTH / (2 * ART_SCALE);
    const radius = reach * Math.min(1, (t + 1) / 6);
    this.stamp(GOLD, x, y - 8, radius * 4.3, 64 + 3 * t, fade, 0, behind);
    for (const side of [-1, 1]) {
      const edge = x + side * radius;
      this.stamp(GROUND_BURST, edge, y - 12, 176, 120 * fade, fade, 0, behind);
      this.light(GOLD + 1, edge, y - 14, 76 * fade, side * t * 0.09, fade);
    }
    // Five hot fragments arc up and out, leaving tapered streaks.
    for (let i = -2; i <= 2; i++) {
      const vx = i * 3.4;
      const vy = -16 + Math.abs(i) * 4;
      const px = cx + t * vx,
        py = cy + t * (vy + t * 0.14);
      this.stamp(
        GOLD + 1,
        px,
        py,
        200 * fade,
        17,
        fade,
        Math.atan2(vy + t * 0.28, vx),
      );
      this.light(GOLD + 1, px, py, 42 * fade, i + t * 0.1, fade);
    }
  }

  // DELTA's entrance. The stage dims behind the seal, never over either
  // fighter. All light and debris run on the same clock as the landing.
  private lanceDrop(f: Fighter) {
    const t = f.age;
    if (t < 21 || t >= 191) return;
    const x = f.x / ART_SCALE;
    const d = f.facing;
    // Just above the shade, under the diving Echo (z 14) and HUD.
    const layer = depthOf(14, 1);
    const g = (this.dropLines ??= this.scene.add.graphics().setDepth(layer));
    const mint = 0x31ffc1;
    const ice = 0xe0ffff;
    const fall = t - 82;
    const power = Math.min(1, (t - 21) / 24, (122 - t) / 40);
    if (power > 0) {
      this.shadeStage(0.48 * power);
      // A pair of rings closes around the landing point, then races out.
      for (const lag of [0, 8]) {
        const age = fall - lag;
        const radius = age < 0 ? 54 - age * 1.5 : 54 + 6 * age;
        const alpha = power * Math.max(0, 1 - Math.max(0, age) / 28);
        g.lineStyle(4, lag ? ice : mint, alpha).strokeEllipse(
          f.x,
          GROUND,
          radius * 3,
          radius * 0.48,
        );
      }
      this.stamp(BLUE, x, -4, 540, 64, power, 0, layer);
    }
    if (fall < 0) {
      // The points rise at different speeds around a spinning column.
      for (let i = 0; i < 12; i++) {
        const angle = i * 2.4 + t * 0.06;
        const h = ((t - 21) * (3 + (i % 4)) + i * 43) % 360;
        const px = f.x + d * Math.cos(angle) * (140 - h * 0.23);
        const py = GROUND - h;
        g.fillStyle(i % 3 ? mint : ice, power * (1 - h / 360)).fillTriangle(
          px - 4,
          py,
          px,
          py - 24 - i * 3,
          px + 4,
          py,
        );
      }
      // The ring climbs to meet the descending lance.
      const charge = Math.min(1, (t - 21) / 30);
      const height = 50 + 202 * charge;
      const cx = x - d * height * 0.25;
      this.light(BLUE, cx, -height, 80 + 165 * charge, t * 0.06, power, layer);
      this.stamp(BLUE + 1, cx, -height, 520, 22, power, 0, layer);
    }
    if (t >= 52 && fall < 12) {
      // A tapered wake behind the armour, shrinking away on contact.
      const length = Math.min(1, (t - 52) / 29, 1 - fall / 12);
      const tip = f.x + d * 95;
      for (const [width, colour] of [
        [100, 0x00bcac],
        [60, mint],
        [24, ice],
      ]) {
        const top = tip - d * 190;
        g.fillStyle(colour, 0.82 * length).fillTriangle(
          top - width * length,
          0,
          top + width * length,
          0,
          tip,
          GROUND,
        );
      }
    }
    this.impact(x, fall, 185, BLUE);
    if (fall >= 0 && fall < 45) {
      const k = fall / 45;
      for (let i = 0; i < 18; i++) {
        const vx = (i % 2 ? -1 : 1) * (70 + ((i * 97) % 250));
        const vy = 260 + ((i * 157) % 720);
        const px = f.x + vx * k;
        const py = GROUND - vy * k * (1 - k);
        g.fillStyle(i % 3 ? mint : ice, 1 - k).fillTriangle(
          px - 5,
          py,
          px + 5,
          py,
          px + vx * 0.08,
          py - vy * 0.08 * (1 - 2 * k),
        );
      }
    }
    if (t >= 136) {
      const split = t - 147;
      const flare = Math.max(0, 1 - Math.abs(split) / 12);
      this.stamp(BLUE + 1, x, -116, 600 * flare, 78, flare);
      this.light(
        BLUE,
        x - d * Math.max(0, split) * 1.5,
        -116 - Math.max(0, split) * 2,
        260,
        t * 0.06,
        (191 - t) / 55,
        layer,
      );
    }
  }

  private fighter(f: Fighter, match: Match) {
    const x = f.x / ART_SCALE,
      y = f.y / ART_SCALE,
      d = f.facing,
      t = f.age;
    if (f.who === 'fivetimes') {
      if (f.branch === 18130) this.commander(x, y, d, t, match.roundActive);
      else if (f.branch === 18091) this.cometCut(f, match);
      else if (f.branch === 18110) this.skyCleaver(x, y, d, t);
      // The planted arc spawns on the first tick after hit-stop and draws
      // from the next tick, so it can finish even if he jumps to chase.
      else if (f.branch === 18111 && t <= 1)
        this.skyCleaverArc(x, y, d, t - f.hitStop);
    } else if (f.who === 'shuwa') {
      if (ray(f)) {
        // The alternate startup (265/279) fires ten ticks earlier.
        const charge = t + (f.branch === 265 || f.branch === 279 ? 10 : 0);
        if (charge <= 95)
          this.rayCharge(
            x,
            y - 109,
            d,
            charge,
            Number(f.branch) >= 278 ? GOLD : BLUE,
          );
      }
      switch (f.branch) {
        case 16011: {
          // ULTRA CATCH: light gathers between the raised hands, then bursts at the slam.
          const { colour, power } = flashLight(match, f);
          if (t >= 14 && t < 30) {
            const charge = (t - 14) / 16;
            this.light(
              colour,
              x,
              y - 233,
              36 + 64 * charge,
              d * t * 0.15,
              power,
            );
          }
          this.impact(x + 103 * d, t - 38, 156 * power, colour);
          break;
        }
        case 16000: {
          // FLASH BEAM
          const { colour, power } = flashLight(match, f);
          if (t <= 53) {
            // Gather at the lamp, then pull the light into the crossed hands.
            const focus = Math.max(0, (t - 39) / 14);
            const cx = x + d * 55 * focus;
            this.light(
              colour,
              cx,
              y - 109,
              212 - 3 * t,
              d * t * 0.12,
              Math.min(1, t / 6) * power,
              behind,
            );
            this.light(
              colour + 1,
              cx,
              y - 109,
              18 + t * 0.8 + 40 * focus,
              -d * t * 0.08,
              power,
            );
          } else if (t < 84) {
            const wave = (t - 54) / 30;
            this.stamp(
              colour,
              x,
              -3,
              150 + 390 * wave,
              22 + 40 * wave,
              power * (1 - wave),
            );
          } else if (t < 109) {
            // The last spark stays on the hands until the arms open.
            const fade = (109 - t) / 25;
            this.light(
              colour,
              x + d * 55,
              y - 109,
              170 - 120 * fade,
              d * t * 0.12,
              fade * power,
            );
            this.light(
              colour + 1,
              x + d * 55,
              y - 109,
              65 * fade,
              -d * t * 0.1,
              fade * power,
            );
          }
          break;
        }
        case 13229: // RECHARGE
          if (t >= 13 && t < 81)
            this.light(BLUE, x, y - 114, 190 - 2 * (t - 13), t * 0.1, 0.8);
          if (t >= 53 && t < 81)
            this.light(BLUE + 1, x, y - 114, 128, t * 0.04, (81 - t) / 28);
          break;
        case 11278:
        case 11280: // SHUWATCH
          if (t >= 10 && t < 44)
            this.light(
              BLUE,
              x + d * 44,
              y - 126,
              120,
              d * (t * 0.1),
              0.8,
              behind,
            );
          break;
        case 14347: // GIANT STEP
          if (t >= 30 && t < 50) this.impact(x, t - 30, 170, BLUE);
          break;
        case '14347+32':
          this.impact(x, t, 275, BLUE);
          break;
        case 292: // THREE MINUTES
          this.light(BLUE, x, y - 148, 150 + 3 * t, t * 0.055, 0.85, behind);
          break;
        case 15007:
          this.impact(x + d * 119, t - 26, 230, BLUE);
          break;
      }
    } else if (f.who === 'toppa') {
      // During the super freeze the raised object stays at age -1. The
      // fighter's wind-up is the clock that advances until the charge.
      const tier = drills.findIndex((bit) => bit.move === f.branch);
      if (tier >= 0 && t >= 0 && t <= 55) {
        // Rotate around the raised hands until the pose changes. The
        // charge object spawns at 55 but first draws on the next tick.
        const bit = drills[tier];
        const swing = Math.max(0, (t - 45) / 10);
        const angle = ((1 - swing) * Math.PI) / 2;
        const raised = 80 + 1.5 * Math.min(t, 45) + 28 * tier;
        const length = raised + swing * (bit.length - raised);
        const height = 80 + 24 * tier;
        const baseX = t === 55 ? x + d * 107 : x;
        const baseY = y - (t === 55 ? bit.axis : t < 20 ? 190 : 182);
        this.stamp(
          Math.floor(t / 3) % 3,
          baseX + (d * Math.cos(angle) * length) / 2,
          baseY - (Math.sin(angle) * length) / 2,
          length,
          height + swing * (bit.height - height),
          1,
          -d * angle,
          behind,
        ).setFlip(d < 0, false);
        this.stamp(
          GOLD,
          baseX,
          baseY,
          230 + 42 * tier,
          38,
          0.9,
          d * (Math.PI / 2 - angle),
          behind,
        );
      }
      if (f.branch === STAGE_PIERCER && t >= 14 && t < 54) {
        const length = 56 + 2 * (t - 14);
        this.stamp(
          Math.floor(t / 3) % 3,
          x,
          y - 174 - length / 2,
          length,
          88,
          1,
          -Math.PI / 2,
          behind,
        );
        this.stamp(GOLD, x, y - 181, 270, 40, 0.95);
      }
      if (f.fuse)
        for (const mark of f.marks) {
          const p = 1 - f.fuse.ticks / 100;
          this.stamp(
            GOLD,
            mark.x / ART_SCALE,
            -5,
            310 - 120 * p,
            32 + 20 * p,
            0.55 + 0.4 * p,
          );
          this.light(GOLD + 1, mark.x / ART_SCALE, -12, 25 + 50 * p, p * 5);
        }
      switch (f.branch) {
        case 16150:
        case 16152:
          if (t < 80)
            this.light(
              GOLD,
              x,
              y - 86,
              106 + 2 * t,
              t * 0.06,
              1 - t / 85,
              behind,
            );
          break;
        case 16080: // DRILL TOSS hands off to the shot after the release tick.
          if (t <= 16) {
            const release = t === 16;
            this.tossBit(
              x + d * (release ? 74 : -51),
              y - (release ? 106 : 146),
              d,
              t,
              release ? 0 : -d * 1.95,
            );
          }
          break;
        case 16030: // DRILL
        case 16050: // DIG
        case 16052: {
          // The second DIG leads with the hard hat.
          const active = f.branch === 16052 ? 12 : 10;
          const height = f.branch === 16050 ? 55 : 82;
          const phase = (t - active + 7) / 7;
          if (phase >= 0 && phase < 1) {
            // Spin up along the tool. The actual contact draws separately.
            this.stamp(
              GOLD,
              x + d * (38 + 22 * phase),
              y - height,
              48,
              32 + 32 * phase,
              0.8 * phase,
              -0.2 * d,
            );
          }
          break;
        }
        case 222:
          this.impact(x + d * 90, t - 40, 140, GOLD);
          break;
      }
    }
  }

  // THREE MINUTES. The 21-tick contact spark runs through hit-stop.
  // Follow its fixed point of impact, even as the victim launches.
  private giantHit(x: number, y: number, d: number, t: number, stomp: boolean) {
    const k = t / 21;
    const fade = 1 - k;
    const colour = stomp ? GOLD : BLUE;
    const radius = 1 - fade * fade;
    this.light(colour + 1, x, y, 168 * fade, d * k, fade);
    if (stomp) {
      // A vertical blow flattens into a shock wave on the floor.
      this.stamp(GOLD + 1, x, y - 32 * fade, 135 * fade, 282 * fade, fade);
      this.stamp(GOLD, x, -5, 190 + 560 * radius, 45 + 56 * radius, fade);
      this.stamp(
        GROUND_BURST,
        x,
        0,
        310 + 140 * k,
        210 * fade,
        fade,
        0,
        behind,
      );
    } else {
      // Sweep down through the contact, then open the arc along the launch.
      this.stamp(BLUE + 1, x, y, 690 * fade, 72 * fade, fade, d * 0.95);
      this.stamp(
        BLUE,
        x + d * 35 * radius,
        y,
        150 + 225 * radius,
        90 + 155 * radius,
        fade,
        -d * 0.45,
      );
    }
    // Fan out from the centre. Stomp sparks kick up, chop sparks fly forward.
    for (let i = -3; i <= 3; i++) {
      const angle = (stomp ? -Math.PI / 2 : -0.24) + i * 0.44;
      const distance = (i % 2 ? 124 : 168) * radius;
      this.stamp(
        i % 2 ? colour + 1 : GOLD + 1,
        x + d * distance * Math.cos(angle),
        y + distance * Math.sin(angle) + 36 * k * k,
        205 * fade,
        23 * fade,
        fade,
        d * angle,
      );
    }
  }

  private shuwa(
    e: Effect,
    f: Fighter,
    sprite: Phaser.GameObjects.Image,
    match: Match,
  ) {
    const x = e.x / ART_SCALE,
      y = e.y / ART_SCALE,
      t = e.age,
      d = e.facing;
    switch (e.clip) {
      case 16001: {
        // FLASH BEAM
        sprite.setVisible(false);
        const { colour, power } = flashLight(match, f);
        // The pilot grows to full reach before the first active tick.
        // Each hit sends a fresh wave down the shaft, with a longer finish.
        const length = beamReach(match, e) * Math.min(1, (t + 1) / 6);
        const age = t < 13 ? t - 6 : t < 20 ? t - 13 : t - 20;
        const pulse = age < 0 ? 0 : Math.max(0, 1 - age / (t < 20 ? 5 : 10));
        const size = (42 + (t < 20 ? 66 : 90) * pulse) * power;
        const frame = (colour === GOLD ? 5 : 3) + (Math.floor(t / 2) % 2);
        this.stamp(frame, x + (d * length) / 2, y, length, size, power).setFlip(
          d < 0,
          false,
        );
        if (age >= 0 && age < 7)
          this.stamp(
            colour,
            x + d * (20 + age * 72),
            y,
            size,
            size * 1.25,
            power * (1 - age / 8),
          );
        this.light(colour + 1, x, y, 40 + size * 0.65, -d * t * 0.15, power);
        break;
      }
      case 343:
      case 344: // Heavy hit sparks shared with the rest of his moves
        if (e.originBranch === 15006 || e.originBranch === 15007)
          this.giantHit(x, y, d, t, e.originBranch === 15007);
        break;
      case 271: // The muzzle is drawn with the beam.
        sprite.setVisible(false);
        break;
      case 273: {
        sprite.setVisible(false);
        const origin = Number(e.originBranch ?? f.branch);
        this.speciumRay(
          x,
          y,
          d,
          t,
          origin >= 278 && origin <= 280,
          beamReach(match, e),
        );
        break;
      }
      case 233:
        this.light(BLUE, x + 30 * d, y, 86, d * t * 0.18, 0.9);
        break;
      case 227: // ULTRA SLASH
        this.light(BLUE, x + d * 58, y, 100, d * t * 0.14, 0.74);
        break;
    }
  }

  // Replace the donor flash and its star trails as one group. Only the
  // primary spark draws, at the overlap saved before push and knockback.
  private toppaContact(e: Effect, spark: NonNullable<Effect['spark']>) {
    if (e.clip !== e.impact) return;
    const x = e.x / ART_SCALE,
      y = e.y / ART_SCALE,
      t = e.age,
      d = e.facing;
    // The same response drawing serves both GIGA DRILL's three-tick
    // contacts (kind 6) and its final launch (kind 4).
    const rapid = spark.kind === 6;
    const life = rapid ? 6 : 16;
    if (t >= life) return;
    const p = t / life,
      fade = 1 - p;
    if (spark.blocked) {
      this.stamp(BLUE, x, y, 65 + 55 * p, 70 + 36 * p, fade, -0.14 * d);
      this.light(BLUE + 1, x, y, 44 * fade, 0, fade);
      return;
    }

    const heavy = spark.kind === 4 || e.originBranch === 16025;
    const size = rapid ? 56 : heavy ? 100 : 68;
    this.light(GOLD + 1, x, y, size * (1 - p * 0.55), d * p, fade);
    if (rapid) return;
    if (heavy && [16106, 16107, 16108].includes(Number(e.originBranch)))
      this.light(GOLD, x, y, 68 + 125 * p, -d * p, fade * 0.9);

    // Short, directional metal sparks. The planted blow drives down,
    // launchers throw the spray up, and the jabs drive it forward.
    const tilt = e.originBranch === 16060 ? 1.3 : heavy ? -1.1 : -0.25;
    for (const spread of [-0.85, 0, 0.85]) {
      const angle = tilt + spread;
      const distance = size * (0.23 + p * (spread ? 0.7 : 1.1));
      this.stamp(
        GOLD + 1,
        x + d * Math.cos(angle) * distance,
        y + Math.sin(angle) * distance + 14 * p * p,
        size * fade,
        8 * fade,
        fade,
        d * angle,
      );
    }
  }

  private tossBit(x: number, y: number, d: number, age: number, angle = 0) {
    this.stamp(Math.floor(age / 2) % 3, x, y, 76, 40, 1, angle).setFlip(
      d < 0,
      false,
    );
  }

  private toppa(e: Effect, sprite: Phaser.GameObjects.Image) {
    const x = e.x / ART_SCALE,
      y = e.y / ART_SCALE,
      t = e.age,
      d = e.facing;
    if (e.spark && toppaSpark(e)) {
      sprite.setVisible(false);
      this.toppaContact(e, e.spark);
      return;
    }
    switch (e.clip) {
      case 387: // The super flash belongs behind the raised tool and pose.
        sprite
          .setDepth(depthOf(FIGHTER_Z - 3, 0))
          .setAlpha(sprite.alpha * 0.62);
        break;
      case 16105:
        sprite.setVisible(false);
        break;
      case 16106:
      case 16107:
      case 16108: {
        sprite.setVisible(false);
        const tier = e.clip - 16106;
        const bit = drills[tier];
        const { length, height } = bit;
        const axis = y + bit.origin - bit.axis;
        // The two larger hit boxes extend beyond the metal tip.
        if (tier) {
          const reach = tier === 1 ? 460 : 640;
          this.stamp(
            5 + (Math.floor(t / 5) % 2),
            x + (d * reach) / 2,
            axis,
            reach,
            height,
            0.67,
            0,
            behind,
          ).setFlip(d < 0, false);
        }
        // Keep the motor on the hands, with both fighters in front of the bit.
        this.stamp(
          Math.floor(t / 3) % 3,
          x + d * (length / 2 - 10),
          axis,
          length,
          height,
          1,
          0,
          behind,
        ).setFlip(d < 0, false);
        this.stamp(GOLD, x, axis, height * 0.86, height, 0.8, 0, behind);
        const phase = (t % 16) / 16;
        this.stamp(
          BLUE,
          x + d * phase * length,
          axis,
          height * 0.8,
          height * (1.3 - phase),
          0.95 * (1 - phase),
          0,
          behind,
        );
        this.light(GOLD + 1, x, axis, 68, t * 0.12, 0.7, behind);
        break;
      }
      case 16074: // The same loose bit also falls from a stuck charge.
        if (e.originBranch === 16080) {
          sprite.setVisible(false);
          this.tossBit(x + d * TOSS_OFFSET, y, d, t);
        }
        break;
      case 16081: {
        const centre = x + d * TOSS_OFFSET;
        sprite.setVisible(false);
        const wake = Math.min(1, t / 6);
        this.stamp(
          5 + (Math.floor(t / 3) % 2),
          centre - d * 54 * wake,
          y,
          110 * wake,
          32,
          0.8,
        ).setFlip(d < 0, false);
        this.tossBit(centre, y, d, t);
        this.light(GOLD, centre - d * 25, y, 40, d * t * 0.21, 0.85);
        break;
      }
      case 16070:
      case 16071: {
        // The bit's anchor is its point, not the centre of the metal.
        const packed = e.clip === 16071;
        const centre = x - d * (packed ? 7 : 11);
        const size = (packed ? 54 : 38) + 5 * Math.sin(t * 0.23);
        this.light(packed ? GOLD : BLUE, centre, y, size, d * t * 0.16);
        if (packed)
          this.light(GOLD, centre, y, size * 0.66, -d * t * 0.22, 0.75);
        break;
      }
      case 16072:
      case 16073:
      case 16132:
      case 16122: {
        const lob = e.clip === 16122;
        const p = t / (lob ? 29 : e.clip === 16073 ? 19 : 15);
        const size = lob ? 175 : e.clip === 16072 ? 98 : 145;
        this.light(GOLD, x, y, size * (0.45 + p), t * 0.1, 1 - p);
        break;
      }
      case 16112:
      case 16113:
      case 16121: // Follow the drawing offsets of the lob and drop.
        this.light(
          GOLD + 1,
          sprite.x / ART_SCALE + 6,
          (sprite.y - GROUND) / ART_SCALE + 5,
          19 + 5 * Math.sin(t),
          t * 0.2,
        );
        break;
      case 16015: // Exit dust is the warning before MOLE RUN emerges.
        this.stamp(GOLD, x, y - 4, 250 - 5 * t, 36, 0.88);
        break;
      case 16010: // The back rim opens at the actual BORE or TOPPA! mark.
      case 16016:
        this.impact(x, t, e.clip === 16010 ? 145 : 115, GOLD);
        break;
      case 16114: {
        // A rising current inside each FIRE IN THE HOLE column.
        const height = 270 * Math.min(1, t / 4, (46 - t) / 10);
        if (height > 0) {
          this.stamp(
            5 + (Math.floor(t / 5) % 2),
            x,
            y - height / 2,
            height,
            118,
            0.8,
            -Math.PI / 2,
            behind,
          );
          this.stamp(GOLD, x, y - height * ((t % 18) / 18), 254, 43, 0.95);
        }
        this.impact(x, t, 205, GOLD);
        break;
      }
      case 16160: // SPIRAL ON
        this.stamp(
          GOLD,
          x,
          y - 8,
          244 + 32 * Math.sin(t * 0.13),
          36,
          0.8,
          0,
          behind,
        );
        break;
    }
  }

  // The scene draws afterimages separately from the effect sprite. A
  // replaced spark must lose both, unless the sheet failed to load.
  replacesSpark(e: Effect) {
    return toppaSpark(e) && this.scene.textures.exists(SKILL_SHEET);
  }

  draw(match: Match, sprites: Phaser.GameObjects.Image[]) {
    this.clear();
    if (!this.scene.textures.exists(SKILL_SHEET)) return;
    const { fighters, effects } = match;
    for (const f of fighters) {
      if (!f.present || !f.shown) continue;
      if (f.who === 'delta' && f.branch === 17080) this.lanceDrop(f);
      this.reaction(f);
      if (f.who === 'saiba') this.accents.saiba(f);
      else if (f.who === 'delta') this.accents.delta(f);
      else this.fighter(f, match);
    }
    if (
      !fighters.some(
        (f) =>
          f.who === 'shuwa' ||
          f.who === 'toppa' ||
          f.who === 'fivetimes' ||
          f.who === 'saiba' ||
          f.who === 'delta',
      )
    )
      return;
    // Each count spawns a label and digits at the same age. Keep the newest
    // group together through rapid supers and TOPPA's chained skills.
    const rapid =
      fighters.length === 2 &&
      fighters.some(
        (f) =>
          rapidBeam(f) ||
          (f.who === 'toppa' && drills.some((bit) => bit.move === f.branch)),
      );
    const singleCount =
      rapid || (fighters.length === 2 && effects.some(toppaSpark));
    let newest = Infinity;
    if (singleCount)
      effects.forEach((e, i) => {
        if (countGlyph(e) && sprites[i]?.visible && !e.screen)
          newest = Math.min(newest, e.age);
      });
    effects.forEach((e, i) => {
      const sprite = sprites[i];
      if (!sprite?.visible || e.screen || e.age < 0) return;
      if (singleCount && countGlyph(e)) {
        if (e.age > newest) sprite.setVisible(false);
        else if (rapid) sprite.y -= 96 * ART_SCALE;
        return;
      }
      const owner = fighters[e.owner];
      if (!owner) return;
      if (rapidBeam(owner) && e.z >= 91 && e.z <= 94) {
        // A new hit can arrive every three ticks. Fade old sparks before
        // they obscure the launch and the next contact.
        sprite.setAlpha(sprite.alpha * Math.max(0, 0.6 - e.age / 24));
      }
      if (e.who === 'saiba' || e.who === 'delta')
        this.accents.effect(e, sprite, owner);
      else if (e.who === 'shuwa') this.shuwa(e, owner, sprite, match);
      else if (e.who === 'toppa') this.toppa(e, sprite);
      else if (e.who === 'fivetimes') {
        if (e.clip === 18113) {
          sprite.setVisible(false);
          this.skyCleaverArc(
            e.x / ART_SCALE,
            e.y / ART_SCALE,
            e.facing,
            e.age + 2,
          );
          return;
        }
        if (
          e.originBranch === 18110 &&
          e.spark &&
          !e.spark.blocked &&
          e.clip === e.impact
        ) {
          sprite.setVisible(false);
          this.skyCleaverHit(e);
          return;
        }
        // SB stacks dozens of additive explosions and contact sparks.
        // Keep the first flash of each hit, then let the fighter show through.
        if (e.clip === 18112) this.cometBurst(e, sprite);
        else if (e.originBranch === 238 && e.clip === 324)
          sprite.setAlpha(sprite.alpha * 0.14);
        else if (
          e.spark &&
          Number(e.originBranch) >= 240 &&
          Number(e.originBranch) <= 246
        )
          sprite.setAlpha(sprite.alpha * Math.max(0, 0.35 - e.age / 30));
      }
    });
  }
}
