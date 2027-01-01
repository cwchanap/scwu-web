// SHUWA's guard and recoil drawings share a brown between the lantern and
// the suit seams. Only pixels touching the suit take its outline colour.
export function shuwaSuitSeams(data: Uint8ClampedArray, width: number) {
  const height = data.length / (4 * width);
  const rgb = (i: number) => (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
  const touchesSuit = (x: number, y: number) => {
    for (let row = Math.max(0, y - 1); row <= y + 1 && row < height; row++)
      for (let col = Math.max(0, x - 1); col <= x + 1 && col < width; col++) {
        const i = (row * width + col) * 4;
        if (data[i + 3] && [0xf89820, 0xd85808, 0x782808].includes(rgb(i)))
          return true;
      }
    return false;
  };
  // Find every seam before recolouring so the outline can't spread.
  const seams: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (rgb(i) !== 0x906018) continue;
    const pixel = i / 4;
    if (touchesSuit(pixel % width, Math.floor(pixel / width))) seams.push(i);
  }
  for (const i of seams) data.set([0x78, 0x28, 0x08], i);
}

// Procedural colour schemes for the generated B.R. gauntlets. Their many
// permanent seats need more variation than the source data's eight palettes;
// the battle seed shuffles their starting schemes across the seats, and each
// scheme hue-shifts palette 0 while preserving the drawing's shading.
export const GENERATED_PALETTE_BASE = 8;
// Enough schemes for CHAOS's permanent seats while keeping the recoloured
// texture cache bounded across retries and fresh runs.
export const GENERATED_PALETTE_COUNT = 64;
const GOLDEN_ANGLE = 137.508;

const circularDistance = (a: number, b: number) => {
  const distance = Math.abs(a - b) % 360;
  return Math.min(distance, 360 - distance);
};

export const generatedHue = (palette: number) => {
  const scheme = palette - GENERATED_PALETTE_BASE;
  return ((((scheme + 1) * GOLDEN_ANGLE) % 360) + 360) % 360;
};

export const generatedHueDistance = (a: number, b: number) =>
  circularDistance(generatedHue(a), generatedHue(b));

// Odd steps are coprime with 64, so the permanent seats never share a scheme.
// Keep only the ones whose hue jump keeps neighbouring seats visibly apart,
// whether or not the modular id sequence wraps; steps 21, 34 and 55 otherwise
// land within eight degrees.
const GENERATED_PALETTE_STEPS = Array.from(
  { length: GENERATED_PALETTE_COUNT / 2 },
  (_, i) => 1 + 2 * i,
).filter(
  (step) =>
    circularDistance(step * GOLDEN_ANGLE, 0) >= 45 &&
    circularDistance((step - GENERATED_PALETTE_COUNT) * GOLDEN_ANGLE, 0) >= 45,
);

export const generatedPalette = (seed: number, seat: number) => {
  const seedHash = hash((seed >>> 0) + 0x9e3779b9);
  const start = seedHash % GENERATED_PALETTE_COUNT;
  const step =
    GENERATED_PALETTE_STEPS[(seedHash >>> 6) % GENERATED_PALETTE_STEPS.length]!;
  return (
    GENERATED_PALETTE_BASE + ((start + seat * step) % GENERATED_PALETTE_COUNT)
  );
};

const hash = (value: number) => {
  let x = value >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
};

const rgbToHsl = (color: number): [number, number, number] => {
  const r = ((color >> 16) & 255) / 255;
  const g = ((color >> 8) & 255) / 255;
  const b = (color & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;
  if (!delta) return [0, 0, lightness];
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  let hue =
    max === r
      ? 60 * (((g - b) / delta) % 6)
      : max === g
        ? 60 * ((b - r) / delta + 2)
        : 60 * ((r - g) / delta + 4);
  if (hue < 0) hue += 360;
  return [hue, saturation, lightness];
};

const hslToRgb = (hue: number, saturation: number, lightness: number) => {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const offset = lightness - chroma / 2;
  const [r, g, b] =
    hue < 60
      ? [chroma, x, 0]
      : hue < 120
        ? [x, chroma, 0]
        : hue < 180
          ? [0, chroma, x]
          : hue < 240
            ? [0, x, chroma]
            : hue < 300
              ? [x, 0, chroma]
              : [chroma, 0, x];
  return (
    (Math.round((r + offset) * 255) << 16) |
    (Math.round((g + offset) * 255) << 8) |
    Math.round((b + offset) * 255)
  );
};

// Scheme hues step around the colour wheel by the golden angle, so nearby
// entries stay visually separated. Saturation varies by scheme as well, so
// greyscale cloth and hair still recolour while black, white and the shading
// stay put.
export const generatedColor = (color: number, palette: number) => {
  if (!color) return 0;
  const scheme = palette - GENERATED_PALETTE_BASE;
  const schemeHash = hash(scheme + 0x85ebca6b);
  const hueShift = generatedHue(palette);
  const saturationScale = 0.85 + ((schemeHash >>> 8) % 30) / 100;
  const saturationFloor = 0.18 + ((schemeHash >>> 14) % 22) / 100;
  const [hue, saturation, lightness] = rgbToHsl(color);
  return hslToRgb(
    (((hue + hueShift) % 360) + 360) % 360,
    Math.min(1, Math.max(saturation * saturationScale, saturationFloor)),
    lightness,
  );
};
