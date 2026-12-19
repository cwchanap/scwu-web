// The B.R. stage pools (HPA-1236): which stages B.R. LONG and B.R. CHAOS
// draw from, the pick a run keeps through a Continue, and the wide Z Carrier
// Deck's opening seats.
import { describe, expect, it } from 'vitest';
import { brLongBattle } from './br-another';
import { brChaosBattle } from './br-chaos';
import {
  BR_CHAOS_STAGES,
  BR_LONG_STAGES,
  onStage,
  pickStage,
} from './br-stages';
import { ART_SCALE, STAGES } from './characters';
import type { Who } from './characters';
import { Match } from './match';
import { ROSTER } from './select';
import { STAGE_CATALOG, STAGE_ORDER, type Stage } from './stages';
import { Story } from './story';
import type { Battle } from './story';

const stageOf = (battle: Battle) => STAGE_ORDER[battle.stage - 1];
const SEEDS = Array.from({ length: 64 }, (_, i) => i * 0x9e3779b1);
// A seed whose run lands on `stage`.
const seedFor = (pool: readonly Stage[], stage: Stage) =>
  SEEDS.find((seed) => pickStage(pool, seed) === stage)!;

describe('B.R. stage pools (HPA-1236)', () => {
  it('gives LONG Sakura Street and the two LONG stages, CHAOS BR Boss Base and the two CHAOS stages', () => {
    expect(BR_LONG_STAGES).toEqual(['sakura', 'skybridge', 'beach']);
    expect(BR_CHAOS_STAGES).toEqual(['brboss', 'deck', 'rift']);
    // The authored stages come after the 18 originals: story stage numbers
    // stay put.
    expect(STAGE_ORDER.indexOf('sakura') + 1).toBe(9);
    expect(STAGE_ORDER.indexOf('brboss') + 1).toBe(15);
    expect(STAGE_ORDER.slice(18)).toEqual([
      'skybridge',
      'beach',
      'deck',
      'rift',
    ]);
    expect(STAGE_CATALOG.deck.width).toBe(1920);
    for (const stage of ['skybridge', 'beach', 'rift'] as const)
      expect(STAGE_CATALOG[stage].width, stage).toBe(1280);
  });

  it('lands each mode on every stage of its pool, the same stage for the same seed', () => {
    for (const pool of [BR_LONG_STAGES, BR_CHAOS_STAGES]) {
      const picks = SEEDS.map((seed) => pickStage(pool, seed));
      expect(new Set(picks)).toEqual(new Set(pool));
      for (const [i, seed] of SEEDS.entries())
        expect(pickStage(pool, seed)).toBe(picks[i]);
    }
    for (const stage of BR_LONG_STAGES) {
      const seed = seedFor(BR_LONG_STAGES, stage);
      expect(stageOf(brLongBattle('ryuko', seed)), stage).toBe(stage);
      // A boss's LONG draws from the same pool.
      expect(stageOf(brLongBattle('dora', seed)), stage).toBe(stage);
    }
    for (const stage of BR_CHAOS_STAGES)
      expect(
        stageOf(brChaosBattle('ryuko', seedFor(BR_CHAOS_STAGES, stage))),
        stage,
      ).toBe(stage);
  });

  it('keeps the run’s stage through a Continue', () => {
    for (const [route, pool] of [
      ['br-long', BR_LONG_STAGES],
      ['br-chaos', BR_CHAOS_STAGES],
    ] as const)
      for (const stage of pool) {
        const story = new Story('ryuko', route, seedFor(pool, stage));
        story.next();
        const first = story.next();
        expect(first.kind).toBe('battle');
        if (first.kind !== 'battle') continue;
        expect(stageOf(first.battle), `${route} ${stage}`).toBe(stage);
        const retry = story.retry();
        expect(retry, `${route} ${stage} retry`).toEqual(first);
      }
  });

  it('opens Z Carrier Deck in its middle screen: every seat 320 to the right', () => {
    const base = brChaosBattle('ryuko', seedFor(BR_CHAOS_STAGES, 'brboss'));
    const deck = onStage(base, 'deck');
    expect(stageOf(deck)).toBe('deck');
    expect(deck.x).toBe(base.x + 320);
    for (const [i, slot] of deck.slots.entries())
      expect(slot?.x, `slot ${i}`).toBe(
        base.slots[i] ? base.slots[i]!.x + 320 : undefined,
      );
    // A 1280 stage moves nobody.
    const rift = onStage(base, 'rift');
    expect(stageOf(rift)).toBe('rift');
    expect(rift.x).toBe(base.x);
    expect(rift.slots).toEqual(base.slots);
    // The CHAOS lanes' 450 and 850 anchors become 770 and 1170.
    const real = brChaosBattle('ryuko', seedFor(BR_CHAOS_STAGES, 'deck'));
    expect(new Set(real.slots.map((slot) => slot!.x))).toContain(770);
    expect(new Set(real.slots.map((slot) => slot!.x))).toContain(1170);
  });

  it('plays a CHAOS run on Z Carrier Deck across all three screens', () => {
    const battle = brChaosBattle('ryuko', seedFor(BR_CHAOS_STAGES, 'deck'));
    const match = Match.story('ryuko', battle, 0, undefined, undefined, true);
    expect(match.stage).toBe('deck');
    expect(match.stageWidth).toBe(1920);
    // The opening seats stand in the middle screen.
    const [one] = match.fighters;
    expect(one.x).toBe(battle.x * ART_SCALE);
    expect(one.x / ART_SCALE).toBeGreaterThan(640);
    expect(one.x / ART_SCALE).toBeLessThan(1280);
    // The picture is the stage's first object, scrolled with the floor,
    // and the music objects follow it.
    expect(match.layers[0]!.stage).toMatchObject({ x: 100, y: 100 });
    expect(match.layers).toHaveLength(STAGES.deck.objects.length);
  });

  // Demo 23 leaves these globals for the battle, so each B.R. opening takes
  // its VS branch: a dash back to the wall, then a walk 430 in.
  const demo23Globals = () =>
    Object.assign(Array<number>(64).fill(0), {
      1: 100,
      2: 100,
      3: 10,
      4: 50,
      10: 10000,
    });

  it('plays a 1280 stage’s B.R. opening in the deck’s middle screen, then frees the whole deck', () => {
    const deck = brChaosBattle('ryuko', seedFor(BR_CHAOS_STAGES, 'deck'));
    // The same battle on a 1280 stage: every seat 320 back to the left.
    const narrow: Battle = {
      ...deck,
      stage: STAGE_ORDER.indexOf('rift') + 1,
      x: deck.x - 320,
      slots: deck.slots.map((slot) => slot && { ...slot, x: slot.x - 320 }),
    };
    const open = (battle: Battle) => {
      const match = Match.story(
        'ryuko',
        battle,
        0,
        undefined,
        demo23Globals(),
        true,
      );
      while (match.roundTicks <= match.fightTick) match.step();
      return match;
    };
    const wide = open(deck);
    const base = open(narrow);
    expect([wide.stage, base.stage]).toEqual(['deck', 'rift']);
    const seats = (match: Match) =>
      match.fighters.flatMap((f) =>
        f.present ? [Math.round(f.x / ART_SCALE)] : [],
      );
    expect(seats(wide)).toEqual(seats(base).map((x) => x + 320));
    // Without the middle walls the 1P's dash would end at the deck's left
    // end (50, then 480 after its walk in).
    expect(seats(wide)[0]).toBe(800);
    // The openings over, the deck's own ends are the walls again.
    expect(wide.fighters.some((f) => f.opening)).toBe(false);
    const [one] = wide.fighters;
    one.x = 60 * ART_SCALE;
    wide.step();
    expect(one.x / ART_SCALE).toBeLessThan(320);
    one.x = (wide.stageWidth - 60) * ART_SCALE;
    wide.step();
    expect(one.x / ART_SCALE).toBeGreaterThan(1600);
    // The camera pans all three screens: held at either end, the 1P draws
    // it into the left bay (below 320) and the right one (past 960), beyond
    // both a 1280 stage's camera and the openings' middle span.
    const settle = (x: number) => {
      for (let tick = 0; tick < 200; tick++) {
        one.x = x * ART_SCALE;
        wide.step();
      }
      return wide.cameraX / ART_SCALE;
    };
    expect(settle(60)).toBeLessThan(320);
    expect(settle(wide.stageWidth - 60)).toBeGreaterThan(960);
  });

  // A Vs. opening (VS single's, global 3 at 50, and the Menu's Vs. CPU's)
  // played to the fight ends on the deck as on a 1280 stage, 320 to the
  // right. Without the camera's middle span VS single's 2P charge drags both
  // seats and the camera into the deck's left screen (480, 867, camera 352).
  it.each([true, false])(
    'plays a Vs. opening (select screen %s) in the deck’s middle screen',
    (vs) => {
      const open = (stage: Stage) => {
        const match = new Match('cpu', true, 0, ['ryuko', 'zoma'], stage, vs);
        while (match.roundTicks <= match.fightTick) match.step();
        return {
          xs: match.fighters.map((f) => f.x / ART_SCALE),
          camera: match.cameraX / ART_SCALE,
        };
      };
      const deck = open('deck');
      const court = open('court');
      expect(deck.xs).toEqual(court.xs.map((x) => x + 320));
      expect(deck.camera).toBe(court.camera + 320);
    },
  );

  // A 1280 stage's practice stands the pair at 200 and 440, its left screen
  // (camera 0); the deck's stands them in its middle screen.
  it('stands practice on the deck in its middle screen', () => {
    const match = new Match('practice', false, 0, ['ryuko', 'zoma'], 'deck');
    expect(match.fighters.map((f) => f.x / ART_SCALE)).toEqual([840, 1080]);
    expect(match.cameraX / ART_SCALE).toBe(640);
  });

  // Play check: from the deck's two ends, 1800 source pixels apart, a CPU
  // still walks in and lands a hit. Without the CPU's widest-gap cap
  // (cpu.ts), these four stood still past their tables' farthest entry.
  it.each(['zaku', 'kate', 'sakuya', 'dora'] as Who[])(
    'brings %s’s CPU in from the far end of Z Carrier Deck',
    (who) => {
      const chaos = brChaosBattle('ryuko', seedFor(BR_CHAOS_STAGES, 'deck'));
      const duel: Battle = {
        ...chaos,
        chaos: undefined,
        slots: [
          { ...chaos.slots[0]!, player: ROSTER.indexOf(who), enemies: 1 },
        ],
      };
      const match = Match.story('ryuko', duel, 7, undefined, undefined, true);
      while (match.roundTicks <= match.fightTick) match.step();
      const [one, cpu] = match.fighters;
      one.x = 60 * ART_SCALE;
      cpu.x = (match.stageWidth - 60) * ART_SCALE;
      const life = one.hp;
      let closest = Infinity;
      for (let tick = 0; tick < 1500 && one.hp === life; tick++) {
        match.step();
        closest = Math.min(closest, Math.abs(cpu.x - one.x) / ART_SCALE);
      }
      expect(closest).toBeLessThan(800);
      expect(one.hp).toBeLessThan(life);
    },
  );
});
