import { describe, expect, it } from 'vitest';
import {
  GENERATED_PALETTE_BASE,
  generatedColor,
  generatedPalette,
} from './palettes';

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
