import { describe, expect, it, onTestFinished, vi } from 'vitest';

// formOverlay.ts imports Phaser at runtime; the stub stands in for it.
vi.mock('phaser', async () => ({
  default: (await import('./phaserStub')).default,
}));

import { FormOverlay } from './formOverlay';
import { FORMS_IMAGE } from './grid';
import type { CharacterSelect } from './select';

const FORMS = `select-${FORMS_IMAGE}`;

// A scene with the given textures loaded, which keeps each sprite it is asked
// for under its texture key.
const stubScene = (textures: string[]) => {
  const images: { key: string; visible: boolean; scrollFactor: number }[] = [];
  const image = (_x: number, _y: number, key: string) => {
    const sprite = {
      key,
      visible: true,
      scrollFactor: 1,
      setScrollFactor(factor: number) {
        sprite.scrollFactor = factor;
        return sprite;
      },
      setVisible(visible: boolean) {
        sprite.visible = visible;
        return sprite;
      },
      setOrigin: () => sprite,
      setPosition: () => sprite,
      setScale: () => sprite,
      setCrop: () => sprite,
      setDepth: () => sprite,
      setTexture(texture: string) {
        sprite.key = texture;
        return sprite;
      },
    };
    images.push(sprite);
    return sprite;
  };
  // What was written on each texture drawn here, and in which color.
  const painted: Record<string, [text: string, color: string][]> = {};
  const createCanvas = (key: string) => {
    textures.push(key);
    painted[key] = [];
    const context = {
      fillStyle: '',
      beginPath() {},
      arc() {},
      roundRect() {},
      fill() {},
      stroke() {},
      fillText: (text: string) => painted[key].push([text, context.fillStyle]),
    };
    return { context, refresh() {}, setFilter() {} };
  };
  const scene = {
    add: { image },
    scale: { width: 960 },
    textures: { exists: (key: string) => textures.includes(key), createCanvas },
  };
  // The visible sprites' keys, sorted: the order they were made in is moot.
  const shown = () =>
    images
      .filter((s) => s.visible)
      .map((s) => s.key)
      .sort();
  return {
    overlay: new FormOverlay(scene as never),
    shown,
    images,
    painted,
  };
};

// A select with two two-form cells, each showing its base (0) or form (1).
const picking = (forms: (0 | 1)[], chip = vi.fn(() => null)) =>
  ({
    twoForms: forms.map((shown, i) => ({ cell: [29, 31][i], shown })),
    chip,
  }) as unknown as CharacterSelect;
const sheet = {
  visible: true,
  x: 0,
  y: 0,
  scaleX: 1.5,
  scaleY: 1.5,
  depth: 1,
} as never;
const cap = () => 'E';
const chip = { forms: ['zmega', 'shinz'], lit: 1 };
const chipOf = (lit: number) => vi.fn(() => ({ ...chip, lit })) as never;

// The browser's side of drawing a chip; the page's font lands on `load`.
const stubPage = (load = () => Promise.resolve()) => {
  vi.stubGlobal('document', {
    createElement: () => ({
      getContext: () => ({
        measureText: (text: string) => ({ width: 8 * text.length }),
      }),
    }),
    fonts: { load },
  });
  vi.stubGlobal('Path2D', class {});
  onTestFinished(() => void vi.unstubAllGlobals());
};

describe('the select screens’ two-form overlay (HPA-1082)', () => {
  it('draws and hides a later cell’s tile with no earlier one flipped', () => {
    const { overlay, shown } = stubScene([FORMS, 'form-tab']);
    overlay.draw(picking([0, 1]), sheet, true, cap);
    expect(shown()).toEqual(['form-tab', 'form-tab', FORMS]);
    overlay.hide();
    expect(shown()).toEqual([]);
    overlay.draw(picking([1, 1]), sheet, true, cap);
    expect(shown()).toEqual(['form-tab', 'form-tab', FORMS, FORMS]);
  });

  it('keeps the sheet’s own tile without the forms sheet', () => {
    const { overlay, shown } = stubScene(['form-tab']);
    overlay.draw(picking([1, 1]), sheet, true, cap);
    expect(shown()).toEqual(['form-tab', 'form-tab']);
  });

  it('keeps only the tiles on a finished select', () => {
    const { overlay, shown } = stubScene([FORMS, 'form-tab']);
    const chip = vi.fn(() => null);
    overlay.draw(picking([1, 0], chip), sheet, false, cap);
    expect(shown()).toEqual([FORMS]);
    expect(chip).not.toHaveBeenCalled();
  });

  // The camera is still where the last fight left it.
  it('stays on the screen whatever the camera scroll', () => {
    stubPage();
    const { overlay, images } = stubScene([FORMS]);
    overlay.draw(picking([1], chipOf(1)), sheet, true, cap);
    expect(images.map((s) => [s.key, s.scrollFactor])).toEqual([
      [FORMS, 0],
      ['form-tab', 0],
      ['form-chip-zmega-1-E-false', 0],
      ['form-chip-zmega-1-E-false', 0],
    ]);
  });

  it('names the flip key and both forms on the chip, the lit one dark', () => {
    stubPage();
    const { overlay, painted } = stubScene([FORMS]);
    const dark = '#0b1730';
    const dim = 'rgba(255, 255, 255, 0.55)';
    overlay.draw(picking([1], chipOf(1)), sheet, true, cap);
    expect(painted['form-chip-zmega-1-E-false']).toEqual([
      ['E', dark],
      ['Z-MEGA', dim],
      ['SHIN-Z', dark],
    ]);
    // No key bound, and flipped back.
    overlay.draw(picking([0], chipOf(0)), sheet, true, () => null);
    expect(painted['form-chip-zmega-0-null-false']).toEqual([
      ['Z-MEGA', dark],
      ['SHIN-Z', dim],
    ]);
  });

  it('draws the chip again once the page’s font lands, and asks once', async () => {
    const load = vi.fn(() => Promise.resolve());
    stubPage(load);
    const { overlay, shown } = stubScene([FORMS, 'form-tab']);
    const select = picking([0], chipOf(0));
    const drawn = (font: boolean) => [
      `form-chip-zmega-0-E-${font}`,
      `form-chip-zmega-0-E-${font}`,
      'form-tab',
    ];
    overlay.draw(select, sheet, true, cap);
    expect(shown()).toEqual(drawn(false));
    await Promise.resolve();
    overlay.draw(select, sheet, true, cap);
    expect(shown()).toEqual(drawn(true));
    expect(load).toHaveBeenCalledTimes(1);
  });
});
