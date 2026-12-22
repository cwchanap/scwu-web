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
      setTexture: () => sprite,
    };
    images.push(sprite);
    return sprite;
  };
  const scene = {
    add: { image },
    scale: { width: 960 },
    textures: { exists: (key: string) => textures.includes(key) },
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
    vi.stubGlobal('document', {}); // no fonts to wait for
    onTestFinished(() => void vi.unstubAllGlobals());
    const chip = { forms: ['zmega', 'shinz'], lit: 1 } as const;
    const { overlay, images } = stubScene([
      FORMS,
      'form-tab',
      'form-chip-zmega-1-E-false',
    ]);
    overlay.draw(picking([1], vi.fn(() => chip) as never), sheet, true, cap);
    expect(images.map((s) => [s.key, s.scrollFactor])).toEqual([
      [FORMS, 0],
      ['form-tab', 0],
      ['form-chip-zmega-1-E-false', 0],
      ['form-chip-zmega-1-E-false', 0],
    ]);
  });
});
