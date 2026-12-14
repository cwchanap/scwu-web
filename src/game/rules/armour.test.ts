import { describe, expect, it } from 'vitest';
import { script } from '../animations';
import type { ObjectKey, Pose } from '../animations';
import { armourOf } from '../characters';
import { Match } from '../match';
import type { Fighter } from '../matchTypes';
import { armourFlashFrame, armourPose, armourStep } from './armour';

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
// A pose showing `image`, 144 x 220 drawn at (dx, dy).
const posing = (image: number, extra: Partial<Pose> = {}): Pose =>
  ({
    image,
    packed_image: image,
    dx: 0,
    dy: 0,
    flip_x: false,
    width: 144,
    height: 220,
    ...extra,
  }) as Pose;
const showing = (image: number, extra?: Partial<Pose>) => () =>
  posing(image, extra);
const frames = (action: number) =>
  script(action as unknown as ObjectKey, 'delta').frames;

describe('the armour rule', () => {
  it('names plain, hurt and armoured drawings: a drawing is armoured unless it is one of the other two', () => {
    expect(PLAIN in delta.twins).toBe(true);
    expect(ARMOURED in delta.twins).toBe(false);
    expect(delta.hurt.some((image) => image in delta.twins)).toBe(false);
    expect(delta.linger).toBe(40);
  });

  it('goes on with an armoured drawing, once, and holds 1 + linger', () => {
    const f = wearer();
    armourStep(f, showing(ARMOURED));
    expect(f.armour).toBe(41);
    expect(f.armourFlash).toMatchObject({ on: true, age: 0 });
    // Shown again, or after a blank display, it stays on and the flash plays on.
    armourStep(f, showing(ARMOURED));
    expect(f.armourFlash).toMatchObject({ on: true, age: 1 });
    armourStep(f, showing(0));
    armourStep(f, showing(8191));
    expect(f.armour).toBe(41);
    expect(f.armourFlash).toMatchObject({ on: true, age: 3 });
  });

  it('counts the linger down on plain drawings and goes off with the flash on the 41st', () => {
    const f = wearer();
    armourStep(f, showing(ARMOURED));
    const flashes = Array.from({ length: 41 }, () => {
      armourStep(f, showing(PLAIN));
      return f.armourFlash;
    });
    // The on flash plays out (nine ticks, the first with the armour going on)
    // long before the off flash begins.
    expect(flashes.slice(0, 8).map((flash) => [flash?.on, flash?.age])).toEqual(
      Array.from({ length: 8 }, (_, i) => [true, i + 1]),
    );
    expect(flashes.slice(8, 40).every((flash) => flash === null)).toBe(true);
    expect(flashes[40]).toMatchObject({ on: false, age: 0 });
    expect(f.armour).toBe(0);
    // Off, plain drawings change nothing: the flash plays out and is gone.
    for (let t = 0; t < 9; t++) armourStep(f, showing(PLAIN));
    expect(f.armour).toBe(0);
    expect(f.armourFlash).toBeNull();
    // An armoured drawing in the middle of the count starts it afresh.
    armourStep(f, showing(ARMOURED));
    for (let t = 0; t < 20; t++) armourStep(f, showing(PLAIN));
    expect(f.armour).toBe(21);
    armourStep(f, showing(ARMOURED));
    expect(f.armour).toBe(41);
    expect(f.armourFlash).toBeNull();
  });

  it('holds the linger while a pause holds him, so it never goes off mid-freeze', () => {
    const f = wearer();
    armourStep(f, showing(ARMOURED));
    for (let t = 0; t < 39; t++) armourStep(f, showing(PLAIN));
    expect(f.armour).toBe(2);
    // An opponent's super stop (hitStop above 0) with one tick of linger left.
    f.hitStop = 30;
    for (let t = 0; t < 30; t++) armourStep(f, showing(PLAIN));
    expect(f.armour).toBe(2);
    expect(armourPose(f, posing(PLAIN)).image).toBe(delta.twins[PLAIN][0]);
    f.hitStop = 0;
    armourStep(f, showing(PLAIN));
    armourStep(f, showing(PLAIN));
    expect(f.armour).toBe(0);
    expect(f.armourFlash).toMatchObject({ on: false, age: 0 });
  });

  it('goes off at once on a hurt drawing, flashing only if it was on', () => {
    const f = wearer();
    armourStep(f, showing(ARMOURED));
    for (let t = 0; t < 12; t++) armourStep(f, showing(PLAIN));
    expect(f.armourFlash).toBeNull();
    armourStep(f, showing(HURT));
    expect(f.armour).toBe(0);
    expect(f.armourFlash).toMatchObject({ on: false, age: 0 });
    // Hurt again: already off, so no new flash; the one that plays goes on.
    armourStep(f, showing(HURT));
    expect(f.armour).toBe(0);
    expect(f.armourFlash).toMatchObject({ on: false, age: 1 });
  });

  it('plays its drawings in turn, the off flash the on flash backward, and ends', () => {
    const f = wearer();
    const duration = frames(delta.flash.on)
      .map((frame) => frame.duration)
      .reduce((a, b) => a + b);
    armourStep(f, showing(ARMOURED));
    const shown: (number | undefined)[] = [];
    for (let t = 0; t < duration + 1; t++) {
      shown.push(armourFlashFrame(f)?.pose.image);
      armourStep(f, showing(ARMOURED));
    }
    // Three drawings of three ticks, then it is gone.
    const on = frames(delta.flash.on).map((frame) => frame.image);
    expect(new Set(on).size).toBe(3);
    expect(shown).toEqual([
      ...on.flatMap((image) => [image, image, image]),
      undefined,
    ]);
    expect(frames(delta.flash.off).map((frame) => frame.image)).toEqual(
      [...on].reverse(),
    );
    // The off flash shows the three the other way.
    armourStep(f, showing(HURT));
    expect(armourFlashFrame(f)?.pose.image).toBe(on[2]);
  });

  it('holds the flash while he is stopped by a hit, and a new flash takes the old one’s place', () => {
    const f = wearer();
    armourStep(f, showing(ARMOURED));
    armourStep(f, showing(ARMOURED));
    expect(f.armourFlash?.age).toBe(1);
    f.hitStop = 3;
    for (let t = 0; t < 3; t++) armourStep(f, showing(ARMOURED));
    expect(f.armourFlash?.age).toBe(1);
    f.hitStop = 0;
    armourStep(f, showing(ARMOURED));
    expect(f.armourFlash?.age).toBe(2);
    // The hit that stops him turns the armour off: its flash replaces this one.
    armourStep(f, showing(HURT));
    expect(f.armourFlash).toMatchObject({ on: false, age: 0 });
    // A copy of the fighter carries its flash, and plays it on alone.
    const copy = { ...f };
    armourStep(f, showing(HURT));
    expect(f.armourFlash?.age).toBe(1);
    expect(copy.armourFlash?.age).toBe(0);
  });

  it('plays the flash on while a throw holds him: only a hit’s pause, above 0, holds it', () => {
    const f = wearer();
    armourStep(f, showing(ARMOURED));
    armourStep(f, showing(ARMOURED));
    expect(f.armourFlash?.age).toBe(1);
    // A holder's op 0x07 keeps its victim at -1 until it lets him go.
    f.hitStop = -1;
    armourStep(f, showing(ARMOURED));
    expect(f.armourFlash?.age).toBe(2);
    for (let t = 0; t < 20; t++) armourStep(f, showing(ARMOURED));
    expect(f.armourFlash).toBeNull();
  });

  it('puts the flash on the crystal of the drawing he shows, in source px from him', () => {
    // The flash that goes off when the linger runs out, over the plain drawing
    // `image` shown with `extra`, or that goes on over an armoured one.
    const flashed = (image: number, extra: Partial<Pose>, on = false) => {
      const f = wearer();
      f.armour = on ? 0 : 1;
      armourStep(f, showing(image, extra));
      return f.armourFlash;
    };
    // A 144 x 220 drawing at (dx, dy): its pixel (x, y) is at dx - 72 + x
    // across and dy - 220 + y down.
    const [cx, cy] = delta.crystals[PLAIN];
    expect(flashed(PLAIN, { dx: 10, dy: 5 })).toEqual({
      on: false,
      age: 0,
      x: 10 - 72 + cx,
      y: 5 - 220 + cy,
    });
    // Mirrored (flip_x), the crystal is as far from the other edge.
    expect(flashed(PLAIN, { dx: 10, dy: 5, flip_x: true })).toMatchObject({
      x: 10 - 72 + (143 - cx),
      y: 5 - 220 + cy,
    });
    // A drawing with no crystal, or a held pose (placed from its corner), takes
    // the fixed point.
    const fixed = { x: delta.flash.x, y: delta.flash.y };
    expect(delta.crystals[99999]).toBeUndefined();
    expect(flashed(99999, { dx: 10, dy: 5 }, true)).toMatchObject({
      on: true,
      ...fixed,
    });
    expect(flashed(PLAIN, { dx: 10, dy: 5, held: true })).toMatchObject(fixed);
  });

  it('draws a plain drawing as its twin while on, shifted to the same place', () => {
    const f = wearer();
    const pose = (flip_x: boolean) =>
      posing(PLAIN, { dx: 100, dy: -50, flip_x });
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

  // The screen places a held pose (a throw's victim) from the image's corner,
  // not from the feet the twin's shift keeps: it is never swapped, though its
  // image (295, 422: plain idles) has a twin.
  it('leaves a held pose alone, whatever image it shows', () => {
    const f = wearer();
    armourStep(f, showing(ARMOURED));
    const held = [295, 422];
    expect(held.every((image) => image in delta.twins)).toBe(true);
    for (const image of held) {
      const pose = posing(image, { held: true });
      expect(armourPose(f, pose)).toBe(pose);
      const free = posing(image);
      expect(armourPose(f, free).image).not.toBe(image);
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
    armourStep(f, showing(ARMOURED));
    expect(f.armour).toBe(0);
    expect(f.armourFlash).toBeNull();
    expect(armourFlashFrame(f)).toBeUndefined();
    const pose = posing(PLAIN);
    expect(armourPose(f, pose)).toBe(pose);
    f.armour = 41;
    expect(armourPose(f, pose)).toBe(pose);
  });
});
