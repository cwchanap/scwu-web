import { describe, expect, it } from 'vitest';
import type { Pose } from '../animations';
import { armourOf } from '../characters';
import { Match } from '../match';
import type { Fighter } from '../matchTypes';
import { armourPose, armourStep } from './armour';

// HPA-1008: the armour rule (rules/armour.ts) on its own, with the images of
// the one spec that has an `armour` block (DELTA's), so a fighter without one
// (RYUKO) is checked to keep out of it. The rule through a whole match is in
// delta.test.ts.
const delta = armourOf('delta')!;
const PLAIN = 3; // his idle
const ARMOURED = 20000; // THRUST's first drawing
const HURT = delta.hurt[0];
const wearer = (who: 'delta' | 'ryuko' = 'delta'): Fighter =>
  new Match('practice', false, 3, [who, 'ryuko']).fighters[0];
const showing = (image: number) => () => ({ image });

describe('the armour rule', () => {
  it('names plain, hurt and armoured drawings: a drawing is armoured unless it is one of the other two', () => {
    expect(PLAIN in delta.twins).toBe(true);
    expect(ARMOURED in delta.twins).toBe(false);
    expect(delta.hurt.some((image) => image in delta.twins)).toBe(false);
    expect(delta.linger).toBe(40);
  });

  it('goes on with an armoured drawing, once, and holds 1 + linger', () => {
    const f = wearer();
    expect(armourStep(f, showing(ARMOURED))).toBe('on');
    expect(f.armour).toBe(41);
    // Shown again, or after a blank display, it stays on without a flash.
    expect(armourStep(f, showing(ARMOURED))).toBeUndefined();
    expect(armourStep(f, showing(0))).toBeUndefined();
    expect(armourStep(f, showing(8191))).toBeUndefined();
    expect(f.armour).toBe(41);
  });

  it('counts the linger down on plain drawings and goes off with a flash on the 41st', () => {
    const f = wearer();
    armourStep(f, showing(ARMOURED));
    const flashes = Array.from({ length: 41 }, () =>
      armourStep(f, showing(PLAIN)),
    );
    expect(flashes.slice(0, 40).every((flash) => flash === undefined)).toBe(
      true,
    );
    expect(flashes[40]).toBe('off');
    expect(f.armour).toBe(0);
    // Off, plain drawings change nothing.
    expect(armourStep(f, showing(PLAIN))).toBeUndefined();
    expect(f.armour).toBe(0);
    // An armoured drawing in the middle of the count starts it afresh.
    armourStep(f, showing(ARMOURED));
    for (let t = 0; t < 20; t++) armourStep(f, showing(PLAIN));
    expect(f.armour).toBe(21);
    expect(armourStep(f, showing(ARMOURED))).toBeUndefined();
    expect(f.armour).toBe(41);
  });

  it('goes off at once on a hurt drawing, flashing only if it was on', () => {
    const f = wearer();
    armourStep(f, showing(ARMOURED));
    for (let t = 0; t < 5; t++) armourStep(f, showing(PLAIN));
    expect(armourStep(f, showing(HURT))).toBe('off');
    expect(f.armour).toBe(0);
    expect(armourStep(f, showing(HURT))).toBeUndefined();
    expect(f.armour).toBe(0);
  });

  it('draws a plain drawing as its twin while on, shifted to the same place', () => {
    const f = wearer();
    const pose = (flip_x: boolean): Pose =>
      ({
        image: PLAIN,
        packed_image: PLAIN,
        dx: 100,
        dy: -50,
        flip_x,
        width: 144,
        height: 220,
      }) as Pose;
    // Off: the very pose.
    const plain = pose(false);
    expect(armourPose(f, plain)).toBe(plain);
    armourStep(f, showing(ARMOURED));
    const [image, dx, dy, flipped, width, height] = delta.twins[PLAIN];
    expect(armourPose(f, pose(false))).toMatchObject({
      image,
      packed_image: image,
      dx: 100 + dx,
      dy: -50 + dy,
      width,
      height,
    });
    // A drawing placed mirrored moves the other way.
    expect(armourPose(f, pose(true))).toMatchObject({
      image,
      dx: 100 + flipped,
      width,
      height,
    });
    // An armoured or hurt drawing has no twin: the very pose.
    for (const drawing of [ARMOURED, HURT]) {
      const other = { ...pose(false), image: drawing };
      expect(armourPose(f, other)).toBe(other);
    }
  });

  it('puts the twin where the plain drawing stands: the same feet and the same side', () => {
    // [image, dx, dy, dxFlipped, width, height]: the shift keeps a twin of
    // another size on the plain drawing's ground anchor and facing anchor
    // (authored.py armour_data), so a twin as wide as the plain drawing
    // does not move, and the flipped shift mirrors the unflipped one up to
    // an odd width's pixel.
    for (const [plain, [, dx, , flipped]] of Object.entries(delta.twins)) {
      expect(Math.abs(dx + flipped), `${plain}`).toBeLessThanOrEqual(1);
    }
  });

  it('leaves a fighter with no armour block alone', () => {
    const f = wearer('ryuko');
    expect(armourOf('ryuko')).toBeUndefined();
    expect(armourStep(f, showing(ARMOURED))).toBeUndefined();
    expect(f.armour).toBe(0);
    const pose = { image: PLAIN, dx: 0, dy: 0 } as Pose;
    expect(armourPose(f, pose)).toBe(pose);
    f.armour = 41;
    expect(armourPose(f, pose)).toBe(pose);
  });
});
