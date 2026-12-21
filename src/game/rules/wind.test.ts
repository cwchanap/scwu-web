import { describe, expect, it } from 'vitest';
import type { Effect, Fighter, Mode } from '../matchTypes';
import { WIND, WIND_OFF } from '../wind';
import type { Wind } from '../wind';
import {
  practiceWind,
  startGale,
  turnWind,
  windPush,
  windShot,
  windShown,
} from './wind';

// HPA-1050: the whole-stage wind (rules/wind.ts), unit-tested here on plain
// stubs with no Match: walking and dashing, bodies in free flight, and
// shots, the last with the gale's stall and fall.

const free = { mode: 'practice' as Mode, versus: false };
const windMatch = (dir: -1 | 0 | 1, gale = false) => ({ wind: { dir, gale } });

const fighter = (over: Partial<Fighter> = {}) =>
  ({
    who: 'ryuko',
    action: 'idle',
    moving: 'velocity',
    vx: 0,
    entry: 0,
    held: null,
    ...over,
  }) as unknown as Fighter;

const box = { x: 0, y: 0, w: 10, h: 10, damage: 1, kind: 0 };
const effect = (over: Partial<Effect> = {}) =>
  ({
    who: 'ryuko',
    x: 0,
    y: -100,
    vx: 4,
    vy: 0,
    ax: 0,
    owner: 0,
    screen: false,
    follow: null,
    box,
    boxes: [],
    stage: undefined,
    echo: undefined,
    pending: undefined,
    held: undefined,
    ...over,
  }) as unknown as Effect;

// The match's order: moveObjects adds the object's own motion first, then
// asks the rule.
const step = (m: { wind: Wind }, e: Effect) => {
  e.x += e.vx;
  e.y += e.vy;
  return windShot(m, e);
};

describe('the wind rule (HPA-1050)', () => {
  describe('practiceWind', () => {
    it('maps each setting to its wind', () => {
      expect(practiceWind(free, 'off')).toEqual({ dir: 0, gale: false });
      expect(practiceWind(free, 'right')).toEqual({ dir: 1, gale: false });
      expect(practiceWind(free, 'left')).toEqual({ dir: -1, gale: false });
      expect(practiceWind(free, 'galeRight')).toEqual({ dir: 1, gale: true });
      expect(practiceWind(free, 'galeLeft')).toEqual({ dir: -1, gale: true });
    });

    it('is off outside free practice', () => {
      expect(practiceWind({ mode: 'cpu', versus: false }, 'right')).toEqual(
        WIND_OFF,
      );
      expect(
        practiceWind({ mode: 'story', versus: false }, 'galeLeft'),
      ).toEqual(WIND_OFF);
      expect(practiceWind({ mode: 'practice', versus: true }, 'right')).toEqual(
        WIND_OFF,
      );
    });
  });

  describe('turnWind and startGale', () => {
    it('flips the direction and keeps the gale', () => {
      const m = windMatch(1);
      turnWind(m);
      expect(m.wind).toEqual({ dir: -1, gale: false });
      turnWind(m);
      expect(m.wind).toEqual({ dir: 1, gale: false });
      const gale = windMatch(1, true);
      turnWind(gale);
      expect(gale.wind).toEqual({ dir: -1, gale: true });
    });

    it('startGale sets the gale', () => {
      const m = windMatch(-1);
      startGale(m);
      expect(m.wind).toEqual({ dir: -1, gale: true });
    });

    it('both do nothing while off', () => {
      const m = windMatch(0);
      turnWind(m);
      startGale(m);
      expect(m.wind).toEqual({ dir: 0, gale: false });
    });
  });

  describe('windPush', () => {
    it('pushes a plain walk or backwalk by its own step', () => {
      expect(
        windPush(windMatch(1), fighter({ action: 'walk', moving: 3 })),
      ).toBeCloseTo(0.6);
      expect(
        windPush(windMatch(-1), fighter({ action: 'walk', moving: 3 })),
      ).toBeCloseTo(-0.6);
      expect(
        windPush(windMatch(-1, true), fighter({ action: 'walk', moving: 3 })),
      ).toBeCloseTo(-1.2);
      expect(
        windPush(windMatch(1, true), fighter({ action: 'walk', moving: 3 })),
      ).toBeCloseTo(1.2);
      expect(
        windPush(windMatch(1), fighter({ action: 'backwalk', moving: -3 })),
      ).toBeCloseTo(0.6);
    });

    it('pushes a dash by its speed', () => {
      // Ryuko's dash key enters entry 13, a back dash (holding back) 14.
      expect(
        windPush(windMatch(1), fighter({ action: 'script', entry: 13, vx: 5 })),
      ).toBeCloseTo(1);
      expect(
        windPush(
          windMatch(-1),
          fighter({ action: 'script', entry: 13, vx: 5 }),
        ),
      ).toBeCloseTo(-1);
      expect(
        windPush(
          windMatch(1, true),
          fighter({ action: 'script', entry: 13, vx: 5 }),
        ),
      ).toBeCloseTo(2);
      expect(
        windPush(windMatch(1), fighter({ action: 'script', entry: 14, vx: 5 })),
      ).toBeCloseTo(1);
    });

    it('drifts a body in free flight', () => {
      expect(windPush(windMatch(1), fighter({ action: 'jump' }))).toBeCloseTo(
        0.6,
      );
      expect(windPush(windMatch(-1), fighter({ action: 'jump' }))).toBeCloseTo(
        -0.6,
      );
      expect(
        windPush(windMatch(1, true), fighter({ action: 'jump' })),
      ).toBeCloseTo(1.2);
      expect(
        windPush(windMatch(-1, true), fighter({ action: 'jump' })),
      ).toBeCloseTo(-1.2);
    });

    it('leaves everything else alone', () => {
      const m = windMatch(1);
      const velocity = { moving: 'velocity' as const };
      expect(windPush(m, fighter({ action: 'superHeld', ...velocity }))).toBe(
        0,
      );
      expect(windPush(m, fighter({ action: 'win', ...velocity }))).toBe(0);
      expect(windPush(m, fighter({ action: 'draw', ...velocity }))).toBe(0);
      expect(windPush(m, fighter({ action: 'koLand', ...velocity }))).toBe(0);
      // A scripted move that is no dash: entry 6 is Ryuko's axe.
      expect(
        windPush(
          m,
          fighter({ action: 'script', entry: 6, vx: 5, ...velocity }),
        ),
      ).toBe(0);
      const held = fighter({ action: 'jump' });
      held.held = { pose: 0, flags: 0, x: 0, y: 0 };
      expect(windPush(m, held)).toBe(0);
    });

    it('pushes nothing while off', () => {
      expect(
        windPush(
          { wind: { ...WIND_OFF } },
          fighter({ action: 'walk', moving: 3 }),
        ),
      ).toBe(0);
    });
  });

  describe('windShot', () => {
    it('speeds a downwind shot and holds an upwind one back', () => {
      const down = effect({ vx: 4 });
      expect(windShot(windMatch(1), down)).toBe(false);
      expect(down.x).toBe(2);
      const gale = effect({ vx: 4 });
      windShot(windMatch(1, true), gale);
      expect(gale.x).toBe(4);
      const up = effect({ vx: 4 });
      windShot(windMatch(-1), up);
      expect(up.x).toBe(-2);
    });

    it('makes a wind record only for an upwind gale shot', () => {
      const down = effect({ vx: 4 });
      windShot(windMatch(1, true), down);
      expect(down.wind).toBeUndefined();
      const up = effect({ vx: 4 });
      windShot(windMatch(-1), up);
      expect(up.wind).toBeUndefined();
      const stalled = effect({ vx: 4 });
      windShot(windMatch(-1, true), stalled);
      expect(stalled.wind).toEqual({ travel: 2, fall: 0, stalled: false });
    });

    it('leaves non-shots alone', () => {
      const m = windMatch(1);
      const follower = effect({ follow: { parent: effect(), x: 0, y: 0 } });
      const layer = effect({ owner: -1, stage: { home: 0, x: 0, y: 0 } });
      const screen = effect({ screen: true });
      const echoBody = effect({
        echo: {
          percent: 100,
          steps: [],
          ticks: 0,
          next: 0,
          marks: [],
          markAt: null,
          markExit: null,
          body: null,
        },
      });
      const spent = effect({ box: null, boxes: [null] });
      const still = effect({ vx: 0 });
      for (const e of [follower, layer, screen, echoBody, spent, still]) {
        expect(windShot(m, e)).toBe(false);
        expect(e.x).toBe(0);
      }
    });

    it('in a gale an upwind shot flies at ×0.5, then stalls and drops', () => {
      const m = windMatch(1, true);
      const e = effect({ vx: -4, y: -100 });
      // ×0.5 of 4 px/tick: 75 ticks cover the 150 px stall distance.
      for (let t = 0; t < WIND.stall / 2; t++) expect(step(m, e)).toBe(false);
      expect(e.x).toBe(-150);
      expect(e.wind?.stalled).toBe(true);
      // From the next tick the stall takes hold: its motion is zeroed and
      // it falls faster and faster.
      expect(step(m, e)).toBe(false);
      expect(e.x).toBe(-150);
      expect(e.vx).toBe(0);
      expect(e.ax).toBe(0);
      expect(e.y).toBeCloseTo(-100 + WIND.fall);
      expect(step(m, e)).toBe(false);
      expect(e.y).toBeCloseTo(-100 + WIND.fall * 3);
    });

    it('a stalled shot keeps falling with the wind off and after it is turned round', () => {
      const m = windMatch(1);
      const e = effect({
        vx: 0,
        y: -50,
        wind: { travel: 200, fall: 0.24, stalled: true },
      });
      turnWind(m);
      expect(windShot(m, e)).toBe(false);
      expect(e.y).toBeCloseTo(-50 + WIND.fall * 2);
      startGale(m);
      turnWind(m);
      expect(windShot(m, e)).toBe(false);
      expect(e.y).toBeCloseTo(-50 + WIND.fall * 5);
      // With the wind off from the start (dir 0) it still falls: the stalled
      // branch runs before the wind-off test.
      const offShot = effect({
        vx: 0,
        y: -50,
        wind: { travel: 200, fall: 0.24, stalled: true },
      });
      expect(windShot(windMatch(0), offShot)).toBe(false);
      expect(offShot.y).toBeCloseTo(-50 + WIND.fall * 2);
    });

    it('a stalled shot stays still while held or spent', () => {
      const m = windMatch(1);
      const heldE = effect({
        y: -50,
        held: { box: null, boxes: [], vx: 0, vy: 0, ax: 0, gravity: 0 },
        wind: { travel: 200, fall: 0.24, stalled: true },
      });
      expect(windShot(m, heldE)).toBe(false);
      expect(heldE.x).toBe(0);
      expect(heldE.y).toBe(-50);
      const spent = effect({
        box: null,
        boxes: [null],
        wind: { travel: 200, fall: 0.24, stalled: true },
      });
      expect(windShot(m, spent)).toBe(false);
      expect(spent.x).toBe(0);
      expect(spent.y).toBe(-100);
    });

    it('the floor ends a stalled shot unless a handler is queued', () => {
      const m = windMatch(1);
      const landed = effect({
        vx: 0,
        y: 0,
        wind: { travel: 200, fall: 0.24, stalled: true },
      });
      expect(windShot(m, landed)).toBe(true);
      const queued = effect({
        vx: 0,
        y: 0,
        pending: 165,
        wind: { travel: 200, fall: 0.24, stalled: true },
      });
      expect(windShot(m, queued)).toBe(false);
      // The queued handler prevents deletion, not falling: it fell one more
      // step past its previous fall value.
      expect(queued.wind?.fall).toBeCloseTo(WIND.fall * 2);
      expect(queued.y).toBeCloseTo(WIND.fall * 2);
      const heldLanding = effect({
        vx: 0,
        y: 0,
        held: { box: null, boxes: [], vx: 0, vy: 0, ax: 0, gravity: 0 },
        wind: { travel: 200, fall: 0.24, stalled: true },
      });
      expect(windShot(m, heldLanding)).toBe(false);
    });

    it('a stalled shot falls before the floor check ends it', () => {
      const m = windMatch(1);
      const above = effect({
        vx: 0,
        y: -0.05,
        wind: { travel: 200, fall: 0.24, stalled: true },
      });
      // The fall (step 3) precedes the floor (step 4): one fall step
      // crosses the floor and the very same tick deletes it.
      expect(windShot(m, above)).toBe(true);
      expect(above.wind?.fall).toBeCloseTo(WIND.fall * 2);
      expect(above.y).toBeGreaterThanOrEqual(0);
    });

    it('an unstalled shot never reports the floor', () => {
      const m = windMatch(1);
      expect(windShot(m, effect({ vx: -4, y: 0 }))).toBe(false);
      expect(windShot(m, effect({ vx: -4, y: 5 }))).toBe(false);
      expect(
        windShot({ wind: { ...WIND_OFF } }, effect({ vx: -4, y: 0 })),
      ).toBe(false);
    });
  });

  describe('windShown', () => {
    it('reads the match wind while it blows, nothing while off', () => {
      expect(windShown(windMatch(0))).toBeUndefined();
      const m = windMatch(-1, true);
      expect(windShown(m)).toEqual({ dir: -1, gale: true });
    });
  });
});
