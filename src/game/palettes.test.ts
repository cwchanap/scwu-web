import { describe, expect, it } from 'vitest';
import {
  GENERATED_PALETTE_BASE,
  generatedColor,
  generatedHueDistance,
  generatedPalette,
} from './palettes';

const hueOf = (color: number) => {
  const r = (color >> 16) & 255;
  const g = (color >> 8) & 255;
  const b = color & 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (!delta) return 0;
  const hue =
    max === r
      ? 60 * (((g - b) / delta) % 6)
      : max === g
        ? 60 * ((b - r) / delta + 2)
        : 60 * ((r - g) / delta + 4);
  return (hue + 360) % 360;
};

const hueDistance = (a: number, b: number) => {
  const distance = Math.abs(a - b) % 360;
  return Math.min(distance, 360 - distance);
};

const expectSchemeHue = (palette: number) => {
  const scheme = palette - GENERATED_PALETTE_BASE;
  const expected = (((scheme + 1) * 137.508) % 360) + 360;
  const actual = hueOf(generatedColor(0x808080, palette));
  expect(hueDistance(actual, expected % 360)).toBeLessThan(4);
};

describe('generated palettes', () => {
  it('gives each permanent seat a stable scheme id for its match seed', () => {
    const first = generatedPalette(7, 1);
    expect(first).toBeGreaterThanOrEqual(GENERATED_PALETTE_BASE);
    expect(generatedPalette(7, 1)).toBe(first);
    expect(generatedPalette(7, 2)).not.toBe(first);
    expect(generatedPalette(8, 1)).not.toBe(first);
    const ids = Array.from({ length: 46 }, (_, i) =>
      generatedPalette(7, i + 1),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps neighbouring seat schemes visibly separated for every seed', () => {
    for (let seed = 0; seed < 64; seed++)
      expect(
        generatedHueDistance(
          generatedPalette(seed, 1),
          generatedPalette(seed, 2),
        ),
      ).toBeGreaterThanOrEqual(45);
  });

  it('shifts every generated scheme away from palette 0 hue', () => {
    for (let scheme = 0; scheme < 64; scheme++)
      expectSchemeHue(GENERATED_PALETTE_BASE + scheme);
  });

  it('normalizes hue wraparound outside the generated id range', () => {
    expectSchemeHue(GENERATED_PALETTE_BASE - 1);
  });

  it('recolours deterministically and varies the seats for one source colour', () => {
    const red = 0xff0000;
    const first = generatedColor(red, generatedPalette(7, 1));
    expect(generatedColor(red, generatedPalette(7, 1))).toBe(first);
    expect(first).not.toBe(red);
    const colors = Array.from(
      { length: 46 },
      (_, i) => generatedColor(red, generatedPalette(7, i + 1)) & 0xffffff,
    );
    expect(new Set(colors).size).toBe(colors.length);
  });

  it('colourises greyscale shading without moving black, white or transparency black', () => {
    const palette = generatedPalette(7, 1);
    const grey = generatedColor(0x808080, palette);
    const r = (grey >> 16) & 255;
    const g = (grey >> 8) & 255;
    const b = grey & 255;
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeGreaterThan(20);
    expect(generatedColor(0x000000, palette)).toBe(0);
    expect(generatedColor(0xffffff, palette)).toBe(0xffffff);
  });
});
