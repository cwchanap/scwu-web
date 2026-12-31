// The VS portrait, frame and lettering share a clock. Draw the three as one
// card so the visor sweep and the flying rank stars can cross the frame.
import type Phaser from 'phaser';
import type { Effect } from './matchTypes';
import { WIDTH, HEIGHT } from './matchWorld';

const W = 460,
  H = 440;
const progress = (t: number, span: number) =>
  Math.min(1, Math.max(0, t / span));
const ease = (t: number, span: number) => 1 - (1 - progress(t, span)) ** 3;

export function commanderCard(e: Effect) {
  if (!e.screen || e.who !== 'fivetimes') return;
  switch (e.clip) {
    case 86:
    case '86+4':
      return 'left';
    case 87:
    case '87+4':
      return 'right';
    case '86+12':
    case '87+12':
    case 93:
      return 'layer';
  }
}

type Brush = CanvasRenderingContext2D;
function star(c: Brush, x: number, y: number, size: number, tilt: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = tilt + (i * Math.PI) / 5;
    const r = size * (i % 2 ? 0.45 : 1);
    c.lineTo(x + Math.sin(angle) * r, y - Math.cos(angle) * r);
  }
  c.closePath();
  c.stroke();
  c.fill();
}

function paint(
  c: Brush,
  portrait: CanvasImageSource,
  right: boolean,
  t: number,
) {
  c.clearRect(0, 0, W, H);
  c.save();
  c.imageSmoothingEnabled = false;
  if (right) {
    c.translate(W, 0);
    c.scale(-1, 1);
  }
  // A bevel cut around the metal VS seam. Clip the portrait's arrival,
  // letting the crest break the top edge of the red field.
  const field = new Path2D(
    right
      ? 'M-8 89 L374 35 L342 166 L400 160 L337 356 L-8 401 Z'
      : 'M-8 89 L411 35 L373 166 L414 160 L337 356 L-8 401 Z',
  );
  const red = c.createLinearGradient(0, 58, 370, 345);
  red.addColorStop(0, '#180e28');
  red.addColorStop(0.42, '#96153e');
  red.addColorStop(0.65, '#f02b4b');
  red.addColorStop(1, '#300c2e');
  c.lineJoin = 'bevel';
  c.strokeStyle = '#180b21';
  c.lineWidth = 15;
  c.stroke(field);
  c.strokeStyle = '#ffbf44';
  c.lineWidth = 7;
  c.stroke(field);
  c.fillStyle = red;
  c.fill(field);
  c.save();
  c.clip(field);
  c.transform(1, -0.12, 0, 1, 0, 0);
  for (let i = 0; i < 62; i++) {
    c.fillStyle = i % 3 ? '#ff8b6055' : '#ffda8d99';
    c.fillRect(
      ((t * (7 + (i % 7)) + i * 97) % 640) - 180,
      92 + ((i * 47) % 308),
      35 + ((i * 23) % 145),
      1 + (i % 3),
    );
  }
  c.fillStyle = '#19092355';
  for (let i = 0; i < 10; i++) c.fillRect(0, 103 + i * 31, 440, 6);
  c.restore();

  const zoom =
    1.52 + 0.26 * (1 - ease(t - 16, 18)) + 0.09 * progress(t - 34, 90);
  const x = 216 - 310 * (1 - ease(t - 12, 18)) + 9 * progress(t, 120);
  c.save();
  c.clip(new Path2D('M0 0 H415 L368 318 L0 375 Z'));
  c.drawImage(portrait, x - 107 * zoom, 12, 214 * zoom, 219 * zoom);
  c.restore();

  // Sweep a pink-white glint from the brow to the tip of his visor.
  const p = progress(t - 32, 33);
  const flash = Math.sin(Math.PI * p);
  if (p > 0 && p < 1) {
    const eye = x + (-25 + 91 * p) * zoom,
      y = 12 + 77 * zoom;
    const glow = c.createRadialGradient(eye, y, 0, eye, y, 53);
    glow.addColorStop(0, '#fff');
    glow.addColorStop(0.18, '#ffafd8');
    glow.addColorStop(1, '#ff146400');
    c.globalAlpha = flash;
    c.fillStyle = glow;
    c.fillRect(eye - 53, y - 53, 106, 106);
    c.fillStyle = '#fff6ff';
    c.fillRect(eye - 130, y - 2, 256, 4);
    c.fillRect(eye - 2, y - 27, 4, 54);
    c.globalAlpha = 1;
  }
  c.restore();

  // Keep the lettering readable on both sides.
  c.save();
  c.translate(right ? W - 207 : 207, 335 + 64 * (1 - ease(t - 22, 15)));
  c.rotate(right ? 0.08 : -0.08);
  c.transform(1, 0, -0.18, 1, 0, 0);
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.font = '900 88px Arial, sans-serif';
  const face = c.createLinearGradient(0, -62, 0, 0);
  face.addColorStop(0, '#fff');
  face.addColorStop(0.43, '#fff4bb');
  face.addColorStop(0.46, '#ffb42d');
  face.addColorStop(1, '#ffe68b');
  for (const [colour, width, y] of [
    ['#130b21', 16, 7],
    ['#a61838', 10, 6],
    ['#210e25', 10, 0],
    [face, 3, 0],
  ] as const) {
    c.lineWidth = width;
    c.strokeStyle = colour;
    c.strokeText('5-TIMES', 0, y, 364);
  }
  c.fillStyle = face;
  c.fillText('5-TIMES', 0, 0, 364);
  c.fillStyle = '#130b21';
  c.fillRect(-161, 10, 322, 31);
  c.fillStyle = '#ffca54';
  c.fillRect(-161, 40, 322, 3);
  c.fillStyle = '#fff3c7';
  c.font = 'bold 21px monospace';
  c.fillText('C O M M A N D E R', 0, 34);
  for (const d of [-1, 1])
    for (let i = 0; i < 3; i++) {
      c.fillStyle = i === 0 ? '#ffcf53' : '#ed3550';
      c.fillRect(d * (124 + i * 12) - 4, 16, 8, 19);
    }
  c.restore();
  c.save();
  c.lineWidth = 4;
  c.strokeStyle = '#260d26';
  for (let i = 0; i < 5; i++) {
    const arrived = ease(t - 34 - i * 6, 16);
    if (!arrived) continue;
    const x = (right ? W - 207 : 207) + (right ? -1 : 1) * (i - 2) * 41;
    const y = 404 - 5 * (i - 2) + 45 * (1 - arrived);
    c.fillStyle = arrived < 0.95 ? '#fff' : '#ffce3b';
    star(c, x, y, 17 * arrived + (arrived < 0.95 ? 8 : 0), 3 * (1 - arrived));
  }
  c.restore();
}

// One reusable surface per side, sharing the engine's already swapped
// portrait texture. The moving card never needs a timer outside the match.
export function drawCommanderCard(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Image,
  side: 'left' | 'right',
  portrait: string,
  t: number,
) {
  if (t < 6 || t >= 137) {
    sprite.setVisible(false);
    return;
  }
  const right = side === 'right';
  const key = 'commander-' + side;
  const surface = scene.textures.exists(key)
    ? (scene.textures.get(key) as Phaser.Textures.CanvasTexture)
    : scene.textures.createCanvas(key, W, H)!;
  paint(
    surface.context,
    scene.textures.get(portrait).getSourceImage() as HTMLCanvasElement,
    right,
    t,
  );
  surface.refresh();
  const shift = W * (1 - ease(t - 6, 18) + progress(t - 118, 19) ** 2);
  sprite
    .setTexture(key)
    .setOrigin(0)
    .setScale(1)
    .setFlip(false, false)
    .setScrollFactor(0)
    .setPosition(
      right ? WIDTH - W + shift : -shift,
      right ? HEIGHT - H - 53 : 23,
    )
    .setAlpha(1)
    .setBlendMode('NORMAL');
}
