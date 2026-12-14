// Wide-arena regression tests (HPA-1227): a Match reads its stage width from
// STAGE_CATALOG once, in the constructor, and a test sets the instance field
// before the first view/step to widen the arena. Widths are source pixels;
// canvas positions multiply by ART_SCALE.
import { describe, expect, it } from 'vitest';
import { ART_SCALE } from './characters';
import { Match } from './match';
import { STAGE_CATALOG, STAGE_ORDER } from './stages';
import { scenarioOf } from './story';
import type { Battle, Slot } from './story';
import { spawn } from './testing';

// Ryuko's first battle lends its slots, as team.test's and cheat-rules' do.
const FIRST = scenarioOf('ryuko')[0] as Battle;
const slot = (fields: Partial<Slot> = {}): Slot => ({
  ...FIRST.slots[0]!,
  ...fields,
});
const battle = (fields: Partial<Battle> = {}): Battle => ({
  ...FIRST,
  slots: [slot(), null, null, null, null, null, null],
  ...fields,
});

// A court match widened to 1920 source pixels, before its first view/step.
const wide = () => {
  const match = new Match();
  match.stageWidth = 1920;
  return match;
};

describe('stage width (HPA-1227)', () => {
  it('reads the catalog width of the constructor stage, and a story battle takes its stage from STAGE_ORDER', () => {
    expect(new Match().stageWidth).toBe(STAGE_CATALOG.court.width);
    const train = new Match('cpu', true, 0, ['ryuko', 'ryuko'], 'train');
    expect(train.stageWidth).toBe(STAGE_CATALOG.train.width);
    const story = Match.story('ryuko', battle({ stage: 2 }));
    expect(story.stage).toBe(STAGE_ORDER[1]);
    expect(story.stageWidth).toBe(STAGE_CATALOG[STAGE_ORDER[1]].width);
  });

  it('clamps the camera to 0..width − 640 source pixels through the stepped tick (0x40b2cc–0x40b314)', () => {
    // The camera stores itself on the tick (0x40b022–0x40b080), moving
    // halfway to its aim each step: station the pair and step, so the
    // stepped travel is what every assertion reads.
    const match = wide();
    const [a, b] = match.fighters;
    // Left edge: the first step stores the camera on the left clamp.
    a.x = 50 * ART_SCALE;
    b.x = 150 * ART_SCALE;
    match.step();
    expect(match.cameraX).toBe(0);
    // Mid-arena: the camera follows during play, past the court's 960
    // maximum, and settles in the wide range's unclamped middle.
    a.x = 1100 * ART_SCALE;
    b.x = 1200 * ART_SCALE;
    for (let i = 0; i < 12; i++) match.step();
    expect(match.cameraX).toBeGreaterThan((1280 - 640) * ART_SCALE);
    expect(match.cameraX).toBeLessThan((1920 - 640) * ART_SCALE);
    // Far right edge: stepping settles the camera on the wide clamp.
    a.x = 2805;
    b.x = 2700;
    for (let i = 0; i < 5; i++) match.step();
    expect(match.cameraX).toBe((1920 - 640) * ART_SCALE);
    // The court width from the catalog stops the same pair at 640.
    const court = new Match();
    court.fighters[0].x = 2805;
    court.fighters[1].x = 2700;
    court.step();
    expect(court.cameraX).toBe((1280 - 640) * ART_SCALE);
  });

  it('walls a wide story without letterings bit 2 at 50 and width − 50 source pixels (0x40fac3)', () => {
    const match = Match.story('ryuko', battle({ letterings: 0 }));
    match.stageWidth = 1920;
    while (match.roundTicks <= match.fightTick) match.step();
    const [, zaku] = match.fighters;
    // The court's 1230 wall no longer stops him.
    zaku.x = 3000 * ART_SCALE;
    match.step();
    expect(zaku.x).toBe((1920 - 50) * ART_SCALE);
    zaku.x = 0;
    match.step();
    expect(zaku.x).toBe(50 * ART_SCALE);
  });

  it('culls a wide stage’s objects only past width + 50 source pixels (0x4124c9)', () => {
    const match = wide();
    const alive = (x: number) => {
      const e = spawn(match, 0, 273, { x, y: 0 });
      match.step();
      return match.effects.includes(e);
    };
    expect(alive((1920 + 50) * ART_SCALE)).toBe(true);
    expect(alive((1920 + 50) * ART_SCALE + 1.5)).toBe(false);
    // The court's 1330 edge no longer culls a wide stage's objects.
    expect(alive(1400 * ART_SCALE)).toBe(true);
  });

  it('keeps a wide stage’s screen-space objects on the recovered 1330 edge', () => {
    const match = wide();
    const alive = (x: number) => {
      const e = spawn(match, 0, 273, { x, y: 0 });
      e.screen = true;
      match.step();
      return match.effects.includes(e);
    };
    expect(alive((1280 + 50) * ART_SCALE)).toBe(true);
    expect(alive((1280 + 50) * ART_SCALE + 1.5)).toBe(false);
  });

  it('seats a wide stage’s summons at most width − 50 source pixels in', () => {
    const match = wide();
    match.fighters[1].x = 3000 * ART_SCALE;
    const summon = match.summon('zaku', -1)!;
    expect(summon.x).toBe((1920 - 50) * ART_SCALE);
  });
});
