import Phaser from 'phaser';
import { animationFrame } from './animations';
import { ART_SCALE } from './characters';
import { FIGHTER_Z } from './matchActors';
import { STAGE_PIERCER } from './rules/piercer';
import { GROUND, WIDTH } from './matchWorld';
import type { Match } from './match';
import type { Effect, Fighter } from './matchTypes';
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
const BLUE = 7,
  GOLD = 9,
  GROUND_BURST = 11;
const ray = (f: Fighter) =>
  f.who === 'shuwa' &&
  [263, 264, 265, 278, 279, 280].includes(Number(f.branch));
const drill = (f: Fighter) =>
  f.who === 'toppa' && [16100, 16102, 16103].includes(Number(f.branch));
const combo = new Set([ui.combo.label, ...ui.combo.digits]);
const countGlyph = (e: Effect) =>
  e.who === 'kgt' && e.age >= 0 && combo.has(Number(e.clip));
// A struck fighter drops one layer below the normal fighter layer.
const behind = depthOf(FIGHTER_Z - 2, 0),
  front = depthOf(84, 0);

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
        (next.striker === 'delta' || group.striker === 'delta') &&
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
  constructor(private scene: Phaser.Scene) {}

  clear() {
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

  private light(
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
  private impact(x: number, age: number, size: number, colour: number) {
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

  private fighter(f: Fighter) {
    const x = f.x / ART_SCALE,
      y = f.y / ART_SCALE,
      d = f.facing,
      t = f.age;
    if (f.who === 'shuwa') {
      if (ray(f) && t < 95) {
        const colour = Number(f.branch) >= 278 ? GOLD : BLUE;
        const k = t / 95;
        this.light(
          colour,
          x,
          y - 116,
          280 - 175 * k,
          t * 0.068 * d,
          0.85,
          behind,
        );
        this.light(
          colour + 1,
          x + d * (t < 80 ? 4 : 64),
          y - 110,
          22 + 82 * k,
          -t * 0.04,
          0.9,
        );
      }
      switch (f.branch) {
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
      const lift = f.branch === STAGE_PIERCER && t >= 14 && t < 54;
      if (lift || (drill(f) && t >= 0 && t < 55)) {
        const length = lift ? 56 + 2 * (t - 14) : 80 + 1.3 * t;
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
        case 16061:
        case 16131:
          this.impact(x + d * 90, t, 140, GOLD);
          break;
        case 222:
          this.impact(x + d * 90, t - 40, 140, GOLD);
          break;
      }
    }
  }

  private shuwa(e: Effect, f: Fighter, sprite: Phaser.GameObjects.Image) {
    const x = e.x / ART_SCALE,
      y = e.y / ART_SCALE,
      t = e.age,
      d = e.facing;
    switch (e.clip) {
      case 271: // The muzzle is drawn with the beam.
        sprite.setVisible(false);
        break;
      case 273: {
        sprite.setVisible(false);
        const origin = Number(e.originBranch ?? f.branch);
        const hot = origin >= 278 && origin <= 280;
        const colour = hot ? GOLD : BLUE;
        const power = Math.max(0, Math.min(1, (222 - t) / 30));
        if (!power) break;
        const height = (hot ? 106 : 86) * power;
        // Start at the crossed arms. Slide the second current inside the beam.
        this.stamp(
          (hot ? 5 : 3) + (Math.floor(t / 5) % 2),
          x + d * 322,
          y,
          664,
          height,
          0.98,
        ).setFlip(d < 0, false);
        const wave = (t % 32) / 32;
        this.light(
          colour,
          x + d * (wave * 455),
          y,
          110 * power,
          t * 0.07,
          0.75 * (1 - wave),
        );
        this.light(colour, x, y, 130 * power, d * t * 0.09, 0.94);
        this.light(
          colour + 1,
          x,
          y,
          (104 + 12 * Math.sin(t * 0.29)) * power,
          -d * t * 0.04,
        );
        break;
      }
      case 233:
      case 12269:
        this.light(BLUE, x + 30 * d, y, 86, d * t * 0.18, 0.9);
        break;
      case 227: // ULTRA SLASH
        this.light(BLUE, x + d * 58, y, 100, d * t * 0.14, 0.74);
        break;
      case 12263: // BARRIER
        this.stamp(BLUE, x + 63 * d, y, 176, 175, 0.85);
        break;
    }
  }

  private toppa(e: Effect, sprite: Phaser.GameObjects.Image) {
    const x = e.x / ART_SCALE,
      y = e.y / ART_SCALE,
      t = e.age,
      d = e.facing;
    switch (e.clip) {
      case 16105:
        sprite.setVisible(false);
        break;
      case 16106:
      case 16107:
      case 16108: {
        sprite.setVisible(false);
        const tier = e.clip - 16106;
        const length = 220 + 85 * tier,
          height = 118 + 52 * tier;
        // The two larger hit boxes extend beyond the metal tip.
        if (tier) {
          const reach = tier === 1 ? 460 : 640;
          this.stamp(
            5 + (Math.floor(t / 5) % 2),
            x + (d * reach) / 2,
            y,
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
          y,
          length,
          height,
          1,
          0,
          behind,
        ).setFlip(d < 0, false);
        this.stamp(GOLD, x, y, height * 0.95, height * 1.2, 0.9);
        const phase = (t % 16) / 16;
        this.stamp(
          BLUE,
          x + d * phase * length,
          y,
          height * 0.8,
          height * (1.3 - phase),
          0.95 * (1 - phase),
          0,
          behind,
        );
        this.light(GOLD + 1, x, y, 95, t * 0.12, 0.85);
        break;
      }
      case 16070:
      case 16071:
        this.light(
          e.clip === 16070 ? BLUE : GOLD,
          x,
          y,
          e.clip === 16070 ? 44 : 70,
          t * 0.16,
          0.95,
        );
        break;
      case 16072:
      case 16073:
      case 16132:
      case 16122:
        this.light(
          GOLD + 1,
          x,
          y,
          100 + t * 6,
          t * 0.04,
          Math.max(0, 1 - t / 20),
        );
        break;
      case 16015: // Exit dust is the warning before MOLE RUN emerges.
        this.stamp(GOLD, x, y - 4, 250 - 5 * t, 36, 0.88);
        break;
      case 16014:
      case 16016:
        this.impact(x, t, 115, GOLD);
        break;
      case 16114: {
        // A rising current inside each FIRE IN THE HOLE column.
        const height = 285 * Math.min(1, t / 6, (45 - t) / 10);
        if (height > 0) {
          this.stamp(
            5 + (Math.floor(t / 5) % 2),
            x,
            y - height / 2,
            height,
            132,
            0.95,
            -Math.PI / 2,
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

  draw(match: Match, sprites: Phaser.GameObjects.Image[]) {
    this.clear();
    if (!this.scene.textures.exists(SKILL_SHEET)) return;
    const { fighters, effects } = match;
    if (!fighters.some((f) => f.who === 'shuwa' || f.who === 'toppa')) return;
    for (const f of fighters) if (f.present && f.shown) this.fighter(f);
    // Each count spawns a label and digits at the same age. Keep the newest
    // group together during the two-player rapid supers, including the finish.
    const rapid =
      fighters.length === 2 && fighters.some((f) => ray(f) || drill(f));
    let newest = Infinity;
    if (rapid)
      effects.forEach((e, i) => {
        if (countGlyph(e) && sprites[i]?.visible && !e.screen)
          newest = Math.min(newest, e.age);
      });
    effects.forEach((e, i) => {
      const sprite = sprites[i];
      if (!sprite.visible || e.screen || e.age < 0) return;
      if (rapid && countGlyph(e)) {
        if (e.age > newest) sprite.setVisible(false);
        else sprite.y -= 96 * ART_SCALE;
        return;
      }
      const owner = fighters[e.owner];
      if (!owner) return;
      if ((ray(owner) || drill(owner)) && e.z >= 91 && e.z <= 94) {
        // A new hit can arrive every three ticks. Fade old sparks before
        // they obscure the launch and the next contact.
        sprite.setAlpha(sprite.alpha * Math.max(0, 0.6 - e.age / 24));
      }
      if (e.who === 'shuwa') this.shuwa(e, owner, sprite);
      else if (e.who === 'toppa') this.toppa(e, sprite);
    });
  }
}
