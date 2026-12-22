import { describe, expect, it, vi } from 'vitest';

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
  const images: { key: string; visible: boolean }[] = [];
  const image = (_x: number, _y: number, key: string) => {
    const sprite = {
      key,
      visible: true,
      setVisible(visible: boolean) {
        sprite.visible = visible;
        return sprite;
      },
      setOrigin: () => sprite,
      setPosition: () => sprite,
      setScale: () => sprite,
      setCrop: () => sprite,
      setDepth: () => sprite,
    };
    images.push(sprite);
    return sprite;
  };
  const scene = {
    add: { image },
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
});
