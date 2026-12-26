import type Phaser from 'phaser';
import type { Fighter } from './matchTypes';
import { PIERCER, STAGE_RETURN, crowdedPiercer } from './rules/piercer';
import { ART_SCALE } from './characters';
import { animationFrame } from './animations';

// HEAVEN PIERCER's cutaway. The throw script (16202) owns the poses, timing,
// sounds and release. Everything here can be redrawn at any tick, even when
// the game is paused or the renderer skipped the start of the grab.
const tau = Math.PI * 2;
const ramp = (t: number, a: number, b: number) =>
  Math.max(0, Math.min(1, (t - a) / (b - a)));
type Pen = CanvasRenderingContext2D;
type Art = HTMLImageElement | HTMLCanvasElement;
const noise = (i: number) => {
  const n = Math.sin(i * 76.131 + 10) * 17371.97;
  return n - Math.floor(n);
};

function glow(c: Pen, x: number, y: number, r: number, colour: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, colour);
  g.addColorStop(1, colour.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function portrait(
  c: Pen,
  img: Art,
  x: number,
  y: number,
  h: number,
  flip: boolean,
  angle = 0,
) {
  const w = (img.width * h) / img.height;
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.rotate(angle);
  if (flip) c.scale(-1, 1);
  c.drawImage(img, -w / 2, -h / 2, w, h);
  c.restore();
}

// A pair of tilted spiral galaxies slide down at a fraction of the speed
// of the stars. Each star keeps its arm and radius as the disc turns.
function galaxy(
  c: Pen,
  x: number,
  y: number,
  size: number,
  tilt: number,
  t: number,
) {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(size, size * 0.36);
  glow(c, 0, 0, 185, '#653fffaa');
  for (let i = 0; i < 530; i++) {
    const r = 155 * noise(i);
    const a = t * 0.011 + ((i % 3) * tau) / 3 + r * 0.032 + noise(i + 24) * 0.6;
    const w = 1 + noise(i + 51) * 2;
    c.fillStyle = i % 5 ? '#ac93ff96' : '#d0faff';
    c.fillRect(r * Math.cos(a), r * Math.sin(a), w, w * 1.6);
  }
  glow(c, 0, 0, 58, '#ff8cf9');
  glow(c, 0, 0, 23, '#fff8ff');
  c.restore();
}

function ascent(c: Pen, t: number) {
  const space = ramp(t, 132, 167);
  const sky = c.createLinearGradient(0, 0, 0, 480);
  sky.addColorStop(0, '#1046ae');
  sky.addColorStop(0.67, '#27c5fb');
  sky.addColorStop(1, '#b5fbff');
  c.fillStyle = sky;
  c.fillRect(0, 0, 640, 480);
  // Three banks of clouds break apart around the rising drill.
  for (let i = 0; i < 75; i++) {
    const x = noise(i) * 720 - 40;
    const y = (t - 99) * 11 - (i % 3) * 228 + noise(i + 7) * 90;
    c.fillStyle = i % 3 ? '#e9ffff' : '#88dafa';
    c.beginPath();
    c.ellipse(x, y, 28 + noise(i + 3) * 80, 10 + noise(i + 5) * 21, 0, 0, tau);
    c.fill();
  }
  c.globalAlpha = space;
  c.fillStyle = '#090622';
  c.fillRect(0, 0, 640, 480);
  if (space) {
    glow(c, 480, 310, 400, '#412197');
    galaxy(c, 76, 30 + (t - 140) * 1.25, 1.25, -0.47, t);
    galaxy(c, 562, 200 + (t - 140) * 1.75, 1, 0.6, t);
    for (let i = 0; i < 250; i++) {
      const x = noise(i + 600) * 640,
        y = (noise(i) * 480 + t * (0.7 + (i % 4))) % 480;
      c.fillStyle = i % 4 ? '#aebdff' : '#fff7ed';
      c.fillRect(x, y, 1 + (i % 2), 1 + (i % 4));
      if (i % 17 === 0) {
        c.fillRect(x - 4, y, 9, 1);
        c.fillRect(x, y - 5, 1, 11);
      }
    }
  }
  c.globalAlpha = 1;
  // The near streaks move faster than the cloud layer.
  c.fillStyle = '#cdfff956';
  for (let i = 0; i < 42; i++) {
    const x = noise(200 + i) * 640;
    const y = ((t * 19 + noise(i) * 700) % 700) - 170;
    c.fillRect(x, y, 1 + (i % 2), 30 + noise(i + 53) * 145);
  }
}

// Draw the back and front of a helix separately so it wraps the spinning bit.
function helix(c: Pen, t: number, tip: number, length: number, front: boolean) {
  for (let i = 0; i < 125; i++) {
    const p = i / 125,
      angle = p * tau * 2.4 - t * 0.19;
    if (Math.sin(angle) > 0 !== front) continue;
    const r = length * (0.12 + p * 0.54);
    const x = 320 + Math.cos(angle) * r,
      y = tip + p * length;
    c.fillStyle = front ? '#60ffc9' : '#19c48f';
    c.fillRect(x - 3, y, 6 + r * 0.095, 2 + i / 26);
    c.fillStyle = '#efffff';
    c.fillRect(x - 2, y, 4 + r * 0.055, 2);
  }
}

function paintPiercer(
  c: Pen,
  t: number,
  hero: Art,
  victim: Art,
  drill: Art,
  left: boolean,
) {
  c.clearRect(0, 0, 640, 480);
  c.imageSmoothingEnabled = false;
  c.save();
  if (t < 95) {
    c.globalAlpha = ramp(t, 12, 25);
    c.fillStyle = '#030217';
    c.fillRect(0, 0, 640, 480);
    c.globalAlpha = ramp(t, 26, 39);
    const k = ramp(t, 26, 78);
    glow(c, 320, 248, 30 + 310 * k, '#00ae82');
    c.save();
    c.translate(320, 242);
    c.rotate(-t * 0.105);
    for (let arm = 0; arm < 3; arm++) {
      c.rotate(tau / 3);
      c.beginPath();
      for (let i = 0; i < 120; i++) {
        const r = (8 + 2 * i) * k;
        c.lineTo(Math.cos(i * 0.052) * r, Math.sin(i * 0.052) * r);
      }
      c.strokeStyle = '#43ffae';
      c.lineWidth = 2 + 6 * k;
      c.stroke();
    }
    c.restore();
    c.globalAlpha = ramp(t, 39, 56);
    const h = 185 + k * 164 + (t >= 78 ? 42 : 0);
    portrait(c, hero, 320, 263, h, left);
    if (t >= 56 && t < 78) {
      const x = 320 + (left ? -1 : 1) * ((t - 56) * 5 - 43);
      glow(c, x, 184, 23, '#fffbd3');
      c.fillStyle = '#fff';
      c.fillRect(x - 20, 183, 40, 2);
      c.fillRect(x, 172, 2, 24);
    }
  } else if (t < 230) {
    ascent(c, t);
    const lift = ramp(t, 95, 115);
    const power = ramp(t, 155, 226);
    const shake = Math.sin(t * 2.4) * power * 3;
    c.translate(shake, 0);
    const tip = 106 + 330 * (1 - lift) ** 2 - 20 * power;
    const length = 177 + 200 * power ** 2;
    const hand = tip + length * 0.95;
    glow(c, 320, hand, 190 + power * 210, '#00ffb5');
    helix(c, t, tip, length, false);
    // The bit is anchored at the raised fists. Toppa drops out of frame
    // as the drill outgrows the view.
    portrait(c, hero, 320, hand + 77, 164, left);
    portrait(c, drill, 320, tip + length / 2, length, left);
    helix(c, t, tip, length, true);
    const h = 95 - 28 * power;
    portrait(
      c,
      victim,
      320,
      tip - h * 0.39,
      h,
      !left,
      (left ? -1 : 1) * (0.36 + Math.sin(t * 0.11) * 0.16),
    );
    glow(c, 320, tip, 45 + 24 * power, '#94ffca');
    c.fillStyle = '#fffedb';
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4 + t * 0.19,
        r = (i * 17 + t * 3) % 93;
      c.fillRect(320 + Math.cos(a) * r, tip + Math.sin(a) * r, 3, 3);
    }
  } else {
    // Impact silhouette, then a white cut back to the original stage.
    c.fillStyle = '#08122a';
    c.fillRect(0, 0, 640, 480);
    const k = ramp(t, 230, 249);
    c.translate(320, 156);
    for (let i = 0; i < 36; i++) {
      c.rotate(tau / 36);
      c.fillStyle = i % 2 ? '#ebffcd' : '#41ffb2';
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(-18, -620);
      c.lineTo(18, -620);
      c.fill();
    }
    glow(c, 0, 0, 190 + 340 * k, '#ffffff');
    portrait(c, victim, 0, -240 * k, 106, !left, t * 0.31);
    c.fillStyle = '#ffffff';
    c.globalAlpha = k;
    c.fillRect(-320, -156, 640, 480);
  }
  c.restore();
}

function piercing(f: Fighter) {
  return (
    f.present &&
    f.who === 'toppa' &&
    f.action === 'script' &&
    f.branch === PIERCER
  );
}

// Use the scene's existing floor clipping for both sides of the grab.
export function piercerSink(
  f: Fighter,
  height: number,
  fighters: readonly Fighter[],
) {
  const thrower = f.held?.holder ?? f;
  if (
    !piercing(thrower) ||
    thrower.age >= 25 ||
    crowdedPiercer(thrower, fighters)
  )
    return 0;
  return Math.round(height * ramp(thrower.age, 12, 25));
}

// Reuse the palette-correct textures the scene has just painted. The camera
// cut never moves the real fighters across the arena.
export class HeavenPiercer {
  private screen?: Phaser.GameObjects.Image;
  private canvas?: Phaser.Textures.CanvasTexture;
  constructor(private scene: Phaser.Scene) {}
  clear() {
    this.screen?.setVisible(false);
  }
  draw(
    fighters: Fighter[],
    sprites: Phaser.GameObjects.Image[],
    shadows: Phaser.GameObjects.Ellipse[],
    drillKey: (image: number) => string,
  ) {
    this.clear();
    const i = fighters.findIndex(piercing);
    if (i < 0) return;
    const f = fighters[i],
      t = f.age;
    // A seat can arrive after Toppa has already stepped this tick.
    if (crowdedPiercer(f, fighters)) return;
    const j = fighters.findIndex((v) => v.held?.holder === f);
    if (j < 0 || t < 12 || !fighters[j].held?.pose) return;
    const victim = sprites[j];
    if (t >= 25) {
      shadows[j].setVisible(false);
      victim.setVisible(false);
    }
    if (t >= STAGE_RETURN) return;
    if (!this.canvas) {
      this.canvas = this.scene.textures.createCanvas(
        'heaven-piercer',
        640,
        480,
      )!;
      this.screen = this.scene.add
        .image(0, 0, this.canvas.key)
        .setOrigin(0)
        .setScale(ART_SCALE)
        .setScrollFactor(0)
        .setDepth(2);
    }
    const bit = animationFrame(16105, t % 9, 'toppa');
    const drill = this.scene.textures.get(drillKey(bit.image));
    paintPiercer(
      this.canvas.context,
      t,
      sprites[i].texture.getSourceImage() as Art,
      victim.texture.getSourceImage() as Art,
      drill.getSourceImage() as Art,
      f.facing === -1,
    );
    this.canvas.refresh();
    this.screen!.setVisible(true);
  }
}
