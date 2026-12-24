import { describe, expect, it } from 'vitest';
import { DEFAULT_CHEATS } from '../cheats';
import { lifeOf } from '../characters';
import type { Who } from '../characters';
import { Match } from '../match';
import type { Effect, Fighter, Input, Mode } from '../matchTypes';
import { firstStrike } from '../matchReactions';
import type { Action } from '../animations';
import { BACK_DASH, entriesOf } from '../commands';
import type { CommandEntry } from '../commands';
import { walkSpeed } from '../matchWorld';
import { base, enter, playing, RYUKO, spawn, strike } from '../testing';
import { WIND, WIND_OFF } from '../wind';
import type { Wind } from '../wind';
import {
  roundWind,
  startGale,
  turnWind,
  windPush,
  windShot,
  windShown,
} from './wind';

// HPA-1050: the whole-stage wind (rules/wind.ts), unit-tested here on plain
// stubs with no Match: walking and dashing, bodies in free flight, and
// shots, the last with the gale's stall and fall.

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
  // The seated fighters the round's wind looks among, 1P first.
  const round = (mode: Mode, who: Who[] = ['ryuko', 'ryuko']) => ({
    mode,
    versus: false,
    natives: who.map((w) => fighter({ who: w })),
  });

  describe('roundWind', () => {
    it('maps each free-practice setting to its wind', () => {
      const free = round('practice');
      expect(roundWind(free, 'off')).toEqual({ dir: 0, gale: false });
      expect(roundWind(free, 'right')).toEqual({ dir: 1, gale: false });
      expect(roundWind(free, 'left')).toEqual({ dir: -1, gale: false });
      expect(roundWind(free, 'galeRight')).toEqual({ dir: 1, gale: true });
      expect(roundWind(free, 'galeLeft')).toEqual({ dir: -1, gale: true });
    });

    it('takes the setting in free practice alone', () => {
      expect(roundWind(round('cpu'), 'right')).toEqual(WIND_OFF);
      expect(roundWind(round('story'), 'galeLeft')).toEqual(WIND_OFF);
      expect(
        roundWind({ ...round('practice'), versus: true }, 'right'),
      ).toEqual(WIND_OFF);
    });

    // HPA-1051: a fighter whose spec has `game.wind` brings it.
    it('blows from behind a fighter who brings it, the 1P first', () => {
      for (const mode of ['practice', 'cpu'] as const) {
        const blows = (who: Who[]) => roundWind(round(mode, who), 'off');
        expect(blows(['saiba', 'ryuko'])).toEqual({ dir: 1, gale: false });
        expect(blows(['ryuko', 'saiba'])).toEqual({ dir: -1, gale: false });
        expect(blows(['saiba', 'saiba'])).toEqual({ dir: 1, gale: false });
      }
      expect(roundWind(round('story', ['saiba', 'ryuko']), 'off')).toEqual(
        WIND_OFF,
      );
    });

    it('lets a free-practice setting other than Off win over it', () => {
      const mine: Who[] = ['saiba', 'ryuko'];
      expect(roundWind(round('practice', mine), 'galeLeft')).toEqual({
        dir: -1,
        gale: true,
      });
      expect(roundWind(round('cpu', mine), 'galeLeft')).toEqual({
        dir: 1,
        gale: false,
      });
    });

    it('blows from behind her in 2P versus whatever the setting', () => {
      for (const mode of ['practice', 'cpu'] as const) {
        const blows = (who: Who[]) =>
          roundWind({ ...round(mode, who), versus: true }, 'galeLeft');
        expect(blows(['saiba', 'ryuko'])).toEqual({ dir: 1, gale: false });
        expect(blows(['ryuko', 'saiba'])).toEqual({ dir: -1, gale: false });
      }
    });

    it('takes none from a summoned fighter who brings it', () => {
      const match = new Match();
      match.useCheats({ ...DEFAULT_CHEATS, enabled: true });
      expect(match.summon('saiba', 1)).toBeTruthy();
      expect(match.fighters.map((f) => f.who)).toContain('saiba');
      expect(roundWind(match, 'off')).toEqual(WIND_OFF);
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
        windPush(
          windMatch(1),
          fighter({ action: 'script', entry: 13, branch: RYUKO.dash, vx: 5 }),
        ),
      ).toBeCloseTo(1);
      expect(
        windPush(
          windMatch(-1),
          fighter({ action: 'script', entry: 13, branch: RYUKO.dash, vx: 5 }),
        ),
      ).toBeCloseTo(-1);
      expect(
        windPush(
          windMatch(1, true),
          fighter({ action: 'script', entry: 13, branch: RYUKO.dash, vx: 5 }),
        ),
      ).toBeCloseTo(2);
      expect(
        windPush(
          windMatch(1),
          fighter({
            action: 'script',
            entry: 14,
            branch: RYUKO.backdash,
            vx: 5,
          }),
        ),
      ).toBeCloseTo(1);
      // A branch inside the dash script — its landing — still counts.
      expect(
        windPush(
          windMatch(1),
          fighter({
            action: 'script',
            entry: 13,
            branch: RYUKO.dashLand,
            vx: 5,
          }),
        ),
      ).toBeCloseTo(1);
      // A victim reaction entered as a timeline keeps the victim's stale
      // dash entry, but it is no dash: response 62 plays action 138.
      expect(
        windPush(
          windMatch(1),
          fighter({ action: 'script', entry: 13, branch: 138, vx: 5 }),
        ),
      ).toBe(0);
    });

    it('seeds only the checked run actions of a CPU-detected dash entry', () => {
      // A future CPU entry whose near/far actions look like a run but whose
      // air/crouch action is an attack: the unchecked stances are not the
      // dash. TRAINING has no CPU dash entry of its own, so the case adds
      // one to it for the probe. The impossible back-dash index besides
      // proves one bad future entry cannot break the whole lookup.
      const entries = entriesOf('training') as unknown as CommandEntry[];
      const backDash = BACK_DASH.training;
      const fake: CommandEntry = {
        name: 'test cpu dash',
        window: 0,
        air: 142,
        near: 10,
        far: 10,
        crouch: 142,
        steps: [],
      };
      entries.push(fake);
      BACK_DASH.training = entries.length + 100;
      try {
        const entry = entries.length;
        const probe = (branch: number) =>
          fighter({ who: 'training', action: 'script', entry, branch, vx: 5 });
        let run = 0;
        expect(() => {
          run = windPush(windMatch(1), probe(10));
        }).not.toThrow();
        expect(run).toBeCloseTo(1);
        expect(windPush(windMatch(1), probe(142))).toBe(0);
      } finally {
        BACK_DASH.training = backDash;
        entries.pop();
      }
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

    it.each([
      'airBlock',
      'airBlockHeavy',
      'airBlockRapid',
      'airTimeStopGuard',
    ] as const)('leaves the %s reaction out of free-flight drift', (action) => {
      expect(
        windPush(windMatch(1), fighter({ action, moving: 'velocity' })),
      ).toBe(0);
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

    it('exempts only the grabbing move’s objects while its owner holds a victim', () => {
      const owner = fighter({ action: 'script', entry: 18 });
      owner.grabbed = fighter();
      const m = { ...windMatch(-1), fighters: [owner] };
      const own = effect({ entry: 18, vx: 4 });
      const earlier = effect({ entry: 6, vx: 4 });
      expect(windShot(m, own)).toBe(false);
      expect(own.x).toBe(0);
      expect(windShot(m, earlier)).toBe(false);
      expect(earlier.x).toBeCloseTo(-2);
      // The same line decides the gale's upwind travel log.
      const galeOwn = effect({ entry: 18, vx: 4 });
      const galeEarlier = effect({ entry: 6, vx: 4 });
      const galeMatch = { ...windMatch(-1, true), fighters: [owner] };
      windShot(galeMatch, galeOwn);
      windShot(galeMatch, galeEarlier);
      expect(galeOwn.wind).toBeUndefined();
      expect(galeEarlier.wind).toEqual({ travel: 2, fall: 0, stalled: false });
    });

    it('in a gale an upwind shot flies at ×0.5, then stalls and drops', () => {
      const m = windMatch(1, true);
      const e = effect({ vx: -4, y: -100 });
      // ×0.5 of 4 px/tick: 75 ticks cover the 150 px stall distance.
      for (let t = 0; t < WIND.stall / 2; t++) expect(step(m, e)).toBe(false);
      expect(e.x).toBe(-150);
      expect(e.wind?.stalled).toBe(true);
      // The stall takes hold on the threshold tick itself: that tick's
      // half-speed step stays taken, the motion zeroes and the first fall
      // lands on it.
      expect(e.vx).toBe(0);
      expect(e.ax).toBe(0);
      expect(e.wind?.fall).toBeCloseTo(WIND.fall);
      expect(e.y).toBeCloseTo(-100 + WIND.fall);
      // From the next tick the stalled branch runs as today: the fall
      // grows and the shot never gains sideways again.
      expect(step(m, e)).toBe(false);
      expect(e.x).toBe(-150);
      expect(e.wind?.fall).toBeCloseTo(WIND.fall * 2);
      expect(e.y).toBeCloseTo(-100 + WIND.fall * 3);
    });

    it('the threshold tick stalls at once and takes the floor decision the same call', () => {
      const m = windMatch(1, true);
      // One step short of both ends: a fresh ×0.5 shot whose first push
      // covers the whole stall distance (travel 150 on tick 1) and whose
      // first fall crosses the floor on that very tick.
      const e = effect({ vx: -300, y: -0.1 });
      expect(step(m, e)).toBe(true);
      // The threshold step is kept whole, the motion zeroed, the first
      // fall taken — and the floor ended it in the same call.
      expect(e.x).toBe(-150);
      expect(e.wind).toEqual({ travel: 150, fall: WIND.fall, stalled: true });
      expect(e.vx).toBe(0);
      expect(e.ax).toBe(0);
      expect(e.y).toBeCloseTo(-0.1 + WIND.fall);
      expect(e.y).toBeGreaterThanOrEqual(0);
      // A handler queued on the crossing keeps it fallen but standing:
      // the floor decision wants no handler queued.
      const queued = effect({ vx: -300, y: -0.1, pending: 165 });
      expect(step(m, queued)).toBe(false);
      expect(queued.wind?.stalled).toBe(true);
      expect(queued.wind?.fall).toBeCloseTo(WIND.fall);
      expect(queued.y).toBeCloseTo(-0.1 + WIND.fall);
      expect(queued.vx).toBe(0);
      // And from the next tick the stalled branch runs as today.
      expect(step(m, queued)).toBe(false);
      expect(queued.wind?.fall).toBeCloseTo(WIND.fall * 2);
      expect(queued.y).toBeCloseTo(-0.1 + WIND.fall * 3);
    });

    it('a live secondary slot is a shot, empty slots are not', () => {
      const m = windMatch(1);
      // A secondary slot still holding the box carries the shot.
      const side = effect({ box: null, boxes: [null, box] });
      expect(windShot(m, side)).toBe(false);
      expect(side.x).toBe(2);
      // A slot cleared to undefined — match.ts copies `boxes` before
      // assigning a numbered slot — is not a live box: spent stays spent.
      const spent = effect({
        box: null,
        // The runtime shape: a copied-then-numbered boxes array holds
        // undefined where a slot was cleared.
        boxes: [undefined, null] as Effect['boxes'],
      });
      expect(windShot(m, spent)).toBe(false);
      expect(spent.x).toBe(0);
      // Nor does a stalled one fall: the rule does nothing to it.
      const stalledSpent = effect({
        y: -50,
        box: null,
        boxes: [undefined, null] as Effect['boxes'],
        wind: { travel: 200, fall: 0.24, stalled: true },
      });
      expect(windShot(m, stalledSpent)).toBe(false);
      expect(stalledSpent.y).toBe(-50);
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

// The wind acting through Match (HPA-1050): each fixture runs a wind-off
// match against a windy twin, first proves the wind-off baseline is the
// bare motion (no wall or body interfered), then pins the wind's exact
// share. Every walk and jump uses match.test.ts's ground-dash spacing
// (f.x 440 or 760, the target 500 out on the facing side), which keeps
// the measured paths clear of the target and the camera walls; the dashes
// use dashSpaced below — forward the target 480 out, backward the dasher
// starts 240 further in with the target 440 out.
describe('the wind moving a fighter through Match (HPA-1050)', () => {
  const WALK_TICKS = 50;
  // match.test.ts's recovered ground-dash travel, signed by the facing.
  const DASH = 242.866516;
  const BACK_DASH = -247.364044;
  // The launch's and the toss's raw velocities, as chung.test.ts reads them.
  const SOURCE_VELOCITY = (655 / 65536) * 1.5;

  // match.test.ts's ground-dash spacing.
  const spaced = (facing: 1 | -1) => (match: Match) => {
    const [f, target] = match.fighters;
    f.x = facing === 1 ? 440 : 760;
    target.x = f.x + facing * 500;
  };

  // The dash's spacing: the walk's shape, pulled apart until the gale's
  // longest runs fit. Forward, the target stands 480 out: a gale dash
  // covers 340.013 and a standing body shoves the dasher off his motion
  // from ~102 px out (measured 337.013 against the 340.013 wanted at
  // 440). Backward, the dasher starts 240 further in with the target 440
  // out: the camera — its aim is (a.x + b.x)/3 − 320 — cannot follow a
  // back dash against a target dragging the aim the other way, and wider
  // spacing only pins it harder (measured −345.5 against the −346.310
  // wanted from the walk's seats, −346.0 at inset 200, exact at 240).
  const dashSpaced = (facing: 1 | -1, backwards: boolean) => (match: Match) => {
    const [f, target] = match.fighters;
    f.x = (facing === 1 ? 440 : 760) + (backwards ? 240 : 0) * facing;
    target.x = f.x + facing * (backwards ? 440 : 480);
  };

  // One tick of a match, as the fighter's Δx and whether the tick moved
  // him in the rule's free flight: by velocity, off the ground at either
  // end of it, and not a held victim (a contact's stop holds him
  // grounded; the landing tick's land check runs before the motion and
  // frees nothing).
  const flight = (match: Match, f: Fighter, input: Input = {}) => {
    const before = f.x;
    const grounded = f.y === 0;
    match.step(input, {});
    // travel adds the acceleration before it moves the body, so the
    // tick's own motion is exactly this velocity.
    return {
      dx: f.x - before,
      vx: f.vx,
      air: f.moving === 'velocity' && !(grounded && f.y === 0) && !f.held,
    };
  };

  it("usePractice installs the option's wind for free practice alone", () => {
    const options = {
      partner: 'stand',
      maxStock: false,
      lowHealth: false,
      enemyBars: false,
      wind: 'galeLeft',
    } as const;
    const free = new Match();
    free.usePractice(options);
    expect(free.practice.wind).toBe('galeLeft');
    expect(free.wind).toEqual({ dir: -1, gale: true });
    // Outside free practice the wind is off, whatever the option says.
    const cpu = new Match('cpu');
    cpu.usePractice({ ...options, wind: 'right' });
    expect(cpu.wind).toEqual(WIND_OFF);
    // A fresh match is windless.
    expect(new Match().wind).toEqual(WIND_OFF);
  });

  it('speeds a forward walk downwind and holds it upwind, the gale doubling the share', () => {
    const base = WALK_TICKS * walkSpeed('ryuko', false);
    const distance = (wind: Wind) => {
      const match = new Match();
      spaced(1)(match);
      match.wind = { ...wind };
      const [f] = match.fighters;
      const start = f.x;
      for (let t = 0; t < WALK_TICKS; t++) match.step({ right: true }, {});
      return f.x - start;
    };
    // The bare walk: 50 ticks at its own step, nothing in the way.
    expect(distance(WIND_OFF)).toBeCloseTo(base, 3);
    expect(distance({ dir: 1, gale: false })).toBeCloseTo(
      base * (1 + WIND.walk),
      3,
    );
    expect(distance({ dir: -1, gale: false })).toBeCloseTo(
      base * (1 - WIND.walk),
      3,
    );
    const gale = distance({ dir: 1, gale: true });
    expect(gale).toBeCloseTo(base * (1 + 2 * WIND.walk), 3);
    // The largest distance still stays clear of the target.
    expect(gale).toBeLessThan(500);
  });

  it('speeds his back walk the same way, from the mirrored setup', () => {
    // The mirrored fighter spends his first 10 ticks turning (actions
    // 23/24, moving nothing) before the back walk carries him.
    const base = (WALK_TICKS - 10) * Math.abs(walkSpeed('ryuko', true));
    const distance = (wind: Wind) => {
      const match = new Match();
      spaced(-1)(match);
      match.wind = { ...wind };
      const [f] = match.fighters;
      const start = f.x;
      // Facing the target on his left, his back walk is the rightward one.
      for (let t = 0; t < WALK_TICKS; t++) match.step({ right: true }, {});
      return f.x - start;
    };
    expect(distance(WIND_OFF)).toBeCloseTo(base, 3);
    expect(distance({ dir: 1, gale: false })).toBeCloseTo(
      base * (1 + WIND.walk),
      3,
    );
    expect(distance({ dir: -1, gale: false })).toBeCloseTo(
      base * (1 - WIND.walk),
      3,
    );
    const gale = distance({ dir: 1, gale: true });
    expect(gale).toBeCloseTo(base * (1 + 2 * WIND.walk), 3);
    expect(gale).toBeLessThan(500);
  });

  // One dash run with the dash key, driven as match.test.ts's ground-dash
  // test drives it. Returns the signed travel (×facing).
  const dash = (wind: Wind, backwards: boolean, facing: 1 | -1) => {
    const match = new Match();
    dashSpaced(facing, backwards)(match);
    match.wind = { ...wind };
    const [f] = match.fighters;
    const start = f.x;
    const input: Input = {
      dash: true,
      left: backwards && facing === 1,
      right: backwards && facing === -1,
    };
    match.step(input, {});
    for (let t = 0; t < (backwards ? 9 : 4); t++) match.step(input, {});
    for (let t = 0; t < 80 && playing(f) !== RYUKO.dashLand; t++)
      match.step({}, {});
    return (f.x - start) * facing;
  };

  it.each([1, -1] as const)(
    'dashes 1.2× downwind and 0.8× upwind, the back dash too, facing %i',
    (facing) => {
      for (const backwards of [false, true]) {
        const base = backwards ? BACK_DASH : DASH;
        // The way the dash moves: forward, or back from the facing.
        const ahead: -1 | 1 = backwards ? (facing === 1 ? -1 : 1) : facing;
        // The bare dash: the recovered distance, nothing in the way.
        expect(dash(WIND_OFF, backwards, facing)).toBeCloseTo(base, 3);
        // Downwind, the wind adds its share of the dash's speed; upwind,
        // it takes it.
        expect(
          dash({ dir: ahead, gale: false }, backwards, facing),
        ).toBeCloseTo(base * (1 + WIND.walk), 3);
        expect(
          dash({ dir: -ahead as -1 | 1, gale: false }, backwards, facing),
        ).toBeCloseTo(base * (1 - WIND.walk), 3);
        // The gale doubles the share: ×1.4 downwind, ×0.6 upwind — the
        // largest distance still inside the fixture's room.
        expect(dash({ dir: ahead, gale: true }, backwards, facing)).toBeCloseTo(
          base * (1 + 2 * WIND.walk),
          3,
        );
        expect(
          dash({ dir: -ahead as -1 | 1, gale: true }, backwards, facing),
        ).toBeCloseTo(base * (1 - 2 * WIND.walk), 3);
      }
    },
  );

  it('a typed → → dash covers the same distance as the key', () => {
    const travel = (wind: Wind) => {
      const match = new Match();
      dashSpaced(1, false)(match);
      match.wind = { ...wind };
      const [f] = match.fighters;
      let entered = -1;
      // Two presses of forward with a tick between, as commands.test.ts
      // presses them.
      for (let t = 0; t < 20 && entered < 0; t++) {
        const before = f.x;
        match.step(t === 0 || t === 2 ? { right: true } : {}, {});
        if (playing(f) === RYUKO.dash) entered = before;
      }
      expect(entered).toBeGreaterThanOrEqual(0);
      for (let t = 0; t < 80 && playing(f) !== RYUKO.dashLand; t++)
        match.step({}, {});
      return f.x - entered;
    };
    // The bare typed dash: the key's recovered distance.
    expect(travel(WIND_OFF)).toBeCloseTo(DASH, 3);
    // With the wind at his back, the key's distance again.
    expect(travel({ dir: 1, gale: false })).toBeCloseTo(
      DASH * (1 + WIND.walk),
      3,
    );
  });

  // YINAN's PAtt (286) strikes the dasher at the dash's fifth tick. Its
  // standing response 62 plays the victim's own chuck timeline (138) as a
  // script, which is the review's stale-entry case: the interrupted dash's
  // command entry survives into a scripted victim reaction.
  it('leaves a scripted victim reaction unpushed after it interrupts a dash', () => {
    const struck = (wind: Wind) => {
      const match = new Match('practice', false, 3, ['yinan', 'ryuko']);
      const [yinan, victim] = match.fighters;
      yinan.x = 440;
      victim.x = yinan.x + 500;
      yinan.facing = 1;
      victim.facing = -1;
      match.wind = { ...wind };
      match.step({}, { dash: true });
      for (let t = 0; t < 4; t++) match.step({}, {});
      expect(victim).toMatchObject({
        action: 'script',
        branch: RYUKO.dash,
        entry: 13,
      });
      strike(match, yinan, 286);
      victim.x = yinan.x + firstStrike('yinan', 286, 'ryuko').reach - 15;
      victim.facing = -1;
      // The strike's first active tick queues response 62; the next tick
      // enters its timeline.
      match.step({}, {});
      match.step({}, {});
      expect(victim).toMatchObject({ action: 'script', branch: 138 });
      const rows: {
        dx: number;
        action: string;
        branch: Fighter['branch'];
        hitStop: number;
      }[] = [];
      for (let t = 0; t < 12; t++) {
        const before = victim.x;
        match.step({}, {});
        rows.push({
          dx: victim.x - before,
          action: victim.action,
          branch: victim.branch,
          hitStop: victim.hitStop,
        });
      }
      return rows;
    };
    const off = struck(WIND_OFF);
    // The reaction really is the fling: after its stop it moves by raw
    // -1500 (22.488 canvas px a tick) while still a script.
    expect(off.some((row) => row.branch === 138 && Math.abs(row.dx) > 20)).toBe(
      true,
    );
    expect(struck({ dir: 1, gale: false })).toEqual(off);
  });

  it.each([1, -1] as const)(
    'drifts a neutral jump 0.6 px a tick through the whole airtime, the gale 1.2, facing %i',
    (facing) => {
      const jump = (wind: Wind) => {
        const match = new Match();
        spaced(facing)(match);
        match.wind = { ...wind };
        const [f] = match.fighters;
        const takeoff = f.x;
        match.step({ jump: true }, {});
        const ticks: { dx: number; air: boolean }[] = [];
        for (let t = 0; t < 150 && !(f.y === 0 && f.action === 'idle'); t++)
          ticks.push(flight(match, f));
        return { takeoff, final: f.x, ticks };
      };
      const off = jump(WIND_OFF);
      // The bare arc: a neutral jump covers no ground, and nothing stopped
      // or pushed it.
      expect(off.final).toBeCloseTo(off.takeoff, 3);
      const air = off.ticks.filter((t) => t.air).length;
      for (const [wind, share] of [
        [{ dir: 1, gale: false }, WIND.drift],
        [{ dir: -1, gale: false }, -WIND.drift],
        [{ dir: 1, gale: true }, WIND.drift * 2],
      ] as const) {
        const run = jump(wind);
        expect(run.ticks).toHaveLength(off.ticks.length);
        // Each airborne tick drifts exactly the wind's drift, each grounded
        // tick nothing.
        run.ticks.forEach((tick, i) => {
          expect(tick.dx - off.ticks[i].dx).toBeCloseTo(
            tick.air ? share : 0,
            3,
          );
        });
        // So the landing sits drift × airtime from the wind-off landing.
        expect(run.final - off.final).toBeCloseTo(share * air, 3);
      }
      // Ryuko's recovered neutral airtime.
      expect(air).toBe(60);
    },
  );

  it('lands a forward jump into the wind short by the drift × airtime', () => {
    const jump = (wind: Wind) => {
      const match = new Match();
      spaced(1)(match);
      match.wind = { ...wind };
      const [f] = match.fighters;
      match.step({ jump: true, right: true }, {});
      const ticks: { dx: number; air: boolean }[] = [];
      // Forward held through the takeoff, which sets the jump's speed;
      // released after it: the flight reads no input, and the release lets
      // the landing reach idle instead of a walk into the target.
      for (let t = 0; t < 150 && !(f.y === 0 && f.action === 'idle'); t++)
        ticks.push(
          flight(match, f, f.action === 'takeoff' ? { right: true } : {}),
        );
      return { final: f.x, ticks };
    };
    const off = jump(WIND_OFF);
    // The bare arc: Ryuko's recovered forward jump, short of the target's
    // line with nothing in the way.
    expect(off.final).toBeCloseTo(787.809, 3);
    const air = off.ticks.filter((t) => t.air).length;
    const run = jump({ dir: -1, gale: false });
    expect(run.ticks).toHaveLength(off.ticks.length);
    run.ticks.forEach((tick, i) => {
      expect(tick.dx - off.ticks[i].dx).toBeCloseTo(
        tick.air ? -WIND.drift : 0,
        3,
      );
    });
    expect(run.final).toBeCloseTo(off.final - WIND.drift * air, 3);
  });

  it('carries a Hit Up victim drift × airtime past its wind-off landing', () => {
    const knocked = (wind: Wind) => {
      const match = new Match();
      const [attacker, target] = match.fighters;
      attacker.x = 440;
      target.x = 660;
      match.wind = { ...wind };
      for (let t = 0; t < 8; t++) match.step({ hitUp: true }, {});
      for (let t = 0; t < 7; t++) match.step({}, {});
      match.step({}, {});
      match.step({}, {});
      // Contact: the launch queued with its 10-tick stop (PC 2824's 15).
      expect(target).toMatchObject({ action: 'launchUp', hitStop: 10 });
      const contactX = target.x;
      const ticks: { dx: number; vx: number; air: boolean }[] = [];
      for (let t = 0; t < 300 && target.action !== 'idle'; t++)
        ticks.push(flight(match, target));
      // The bare launch: the first flight tick leaves the victim
      // 2.39868 px out, as match.test.ts reads it.
      const first = ticks.find((t) => t.air)!.dx;
      return { contactX, first, final: target.x, ticks };
    };
    const off = knocked(WIND_OFF);
    expect(off.contactX).toBe(660);
    expect(off.first).toBeCloseTo(2.39868, 3);
    // The bare flight: a body in flight's own motion is its velocity, so
    // each airborne tick of the wind-off run moves the victim by exactly
    // that — no wall or body clamped the run.
    off.ticks.forEach((tick) => {
      if (tick.air) expect(tick.dx).toBeCloseTo(tick.vx, 3);
    });
    const air = off.ticks.filter((t) => t.air).length;
    for (const dir of [1, -1] as const) {
      const run = knocked({ dir, gale: false });
      expect(run.ticks).toHaveLength(off.ticks.length);
      // The windy run: its own velocity plus the wind's drift each
      // airborne tick, on its own terms, not only against the twin.
      run.ticks.forEach((tick) => {
        if (tick.air)
          expect(tick.dx).toBeCloseTo(tick.vx + WIND.drift * dir, 3);
      });
      run.ticks.forEach((tick, i) => {
        expect(tick.dx - off.ticks[i].dx).toBeCloseTo(
          tick.air ? WIND.drift * dir : 0,
          3,
        );
      });
      expect(run.final - off.final).toBeCloseTo(WIND.drift * dir * air, 3);
    }
  });

  // The practice partner's Air guard behaviour in a gale: it jumps and
  // holds the guard through the air, where the free state carries it by
  // velocity — the spec's no-push list leaves guards nothing, so the
  // airGuard ticks must move by their own velocity alone.
  it('leaves an air guard still in a gale, the jumps around it drifting', () => {
    const match = new Match();
    match.wind = { dir: 1, gale: true };
    match.practice.partner = 'airGuard';
    const [, target] = match.fighters;
    const rows: { dx: number; vx: number; action: string; air: boolean }[] = [];
    for (let t = 0; t < 90; t++) {
      const before = target.x;
      const grounded = target.y === 0;
      match.step({});
      rows.push({
        dx: target.x - before,
        vx: target.vx,
        action: target.action,
        air:
          target.moving === 'velocity' &&
          !(grounded && target.y === 0) &&
          !target.held,
      });
    }
    // It really flew into its guard: many airGuard ticks, each with no
    // sideways motion of its own, so the equality below bites.
    const guarding = rows.filter((r) => r.action === 'airGuard');
    expect(guarding.length).toBeGreaterThan(30);
    expect(guarding.every((r) => r.vx === 0)).toBe(true);
    // Every airGuard tick moves by its own velocity alone: no drift.
    for (const r of guarding) expect(r.dx).toBeCloseTo(r.vx, 3);
    // The jump it hangs from is free flight: it drifts the gale's 1.2 a
    // tick, and so does the second jump after the guard's landing.
    const jumps = rows.filter((r) => r.air && r.action === 'jump');
    expect(jumps.length).toBeGreaterThanOrEqual(2);
    for (const r of jumps) expect(r.dx).toBeCloseTo(r.vx + WIND.drift * 2, 3);
  });

  it('carries a chuck victim flat out to the edge, drifting while it flies', () => {
    // Chung's grab (221) tosses Ryuko flat out (response 37 → action 91),
    // as chung.test.ts drives it.
    const tossed = (wind: Wind) => {
      const match = new Match('practice', false, 0, ['chung', 'ryuko']);
      const [chung, ryuko] = match.fighters;
      ryuko.x = chung.x + 80;
      match.wind = { ...wind };
      enter(match, chung, 221);
      const rows: {
        dx: number;
        vx: number;
        air: boolean;
        flying: boolean;
      }[] = [];
      let arrival = -1;
      let raw7: [number, number] | null = null;
      for (let t = 0; t < 200; t++) {
        // The flight's own ticks, by the physics, not the action: the
        // release's stop holds the first 14 flySide ticks still.
        const tick = flight(match, ryuko);
        const flying = ryuko.action === 'flySide';
        rows.push({ ...tick, flying });
        if (flying && ryuko.age === 7 && !raw7)
          // The bare toss: raw −1500 and −500, no fall (PC 1081).
          raw7 = [
            ryuko.vx / ryuko.facing / SOURCE_VELOCITY,
            ryuko.vy / SOURCE_VELOCITY,
          ];
        if (arrival < 0 && rows.some((r) => r.flying) && !flying) arrival = t;
        if (ryuko.action === 'flySideWall') break;
      }
      return { rows, arrival, raw7 };
    };
    const off = tossed(WIND_OFF);
    expect(off.raw7).toEqual([
      expect.closeTo(-1500, 3),
      expect.closeTo(-500, 3),
    ]);
    for (const dir of [1, -1] as const) {
      const run = tossed({ dir, gale: false });
      // While both victims still fly free, each flying tick — an air tick
      // above; the toss's scripted ticks, the release's stop and the hold
      // move nothing of their own — drifts the wind's drift.
      const lastFlying = (rows: typeof off.rows) => {
        for (let i = rows.length; i-- > 0;) if (rows[i].flying) return i;
        return -1;
      };
      const common = Math.min(lastFlying(off.rows), lastFlying(run.rows));
      expect(common).toBeGreaterThan(5);
      // Bare free flight before each run's own wall arrival: a body in
      // flight's own motion is its velocity, so every free tick — the
      // rule's own case, not held, unstopped — moves the victim by exactly
      // that, plus the wind's drift in the windy run.
      const free = (
        rows: { dx: number; vx: number; air: boolean }[],
        wall: number,
        drift: number,
      ) => {
        // The clamped tick still reads flySide — the wall's action queues
        // and flips the tick after the clamp — so the tick before the
        // arrival is the wall's, not a free one.
        for (let i = 0; i < wall - 1; i++) {
          const row = rows[i];
          if (row.air) expect(row.dx).toBeCloseTo(row.vx + drift, 3);
        }
      };
      free(off.rows, off.arrival, 0);
      free(run.rows, run.arrival, WIND.drift * dir);
      for (let i = 0; i < common; i++) {
        const [mine, bare] = [run.rows[i], off.rows[i]];
        expect(mine.dx - bare.dx).toBeCloseTo(
          mine.air ? WIND.drift * dir : 0,
          3,
        );
      }
      // Downwind the victim reaches the wall sooner, upwind later.
      if (dir === 1) expect(run.arrival).toBeLessThan(off.arrival);
      else expect(run.arrival).toBeGreaterThan(off.arrival);
    }
  });

  // A result rolls its op 0x01s into its x: rollResult sets moving =
  // 'velocity' for a win, a draw or a branched KO landing that moves, and
  // the rule leaves those three actions alone. TTRO's WIN 2 (58) floats him
  // up at raw −200 (PC 547), AMIRO's draw steps forward at raw 500 for five
  // ticks (PCs 738, 740) and ZIRO's back at raw −200 for eight (PCs 944,
  // 946) — no win or draw timeline moves in x but through op 0x01.
  it("gives a winner's and a draw's op-0x01 result timeline the same x under a gale as wind off", () => {
    const run = (who: Who, wind: Wind, kind: 'win' | 'draw') => {
      const match = new Match('practice', false, 0, [who, 'ryuko']);
      match.wind = { ...wind };
      const [f, ryuko] = match.fighters;
      if (kind === 'win') {
        ryuko.hp = 0;
        ryuko.action = 'koLand';
        match.winner = 'player';
      } else match.winner = 'draw';
      const rows: number[][] = [];
      for (let t = 0; t < 200; t++) {
        match.step();
        rows.push([f.x, f.y]);
      }
      return rows;
    };
    const results = [
      {
        who: 'ttro' as Who,
        kind: 'win' as const,
        moved: (rows: number[][]) => Math.min(...rows.map((r) => r[1])) < -2,
      },
      {
        who: 'amiro' as Who,
        kind: 'draw' as const,
        moved: (rows: number[][]) => rows[87][0] - rows[82][0] > 30,
      },
      {
        who: 'ziro' as Who,
        kind: 'draw' as const,
        moved: (rows: number[][]) => rows[103][0] - rows[95][0] < -20,
      },
    ];
    for (const { who, kind, moved } of results) {
      const off = run(who, WIND_OFF, kind);
      // The timeline really moves by its own op 0x01s, so the equality
      // below means something.
      expect(moved(off)).toBe(true);
      expect(run(who, { dir: 1, gale: true }, kind)).toEqual(off);
    }
  });

  // A scripted move's rows under one wind: the user's x, y, hp and action
  // each tick of the whole move, and the victim's while it is held
  // (superHeld or a grab's held) — each held sample carrying its tick, so
  // two runs compare tick by tick over the same tick numbers. Alongside,
  // the facts that say the move really played: the moves of the user's that
  // appeared, the actions the victim took, how low its hp fell.
  const rows = () => {
    const user: unknown[][] = [];
    const held: unknown[][] = [];
    const entered = new Set<unknown>();
    const victimActions = new Set<unknown>();
    let t = 0;
    const run = {
      user,
      held,
      entered,
      victimActions,
      victimHp: Infinity,
      idle: false,
      tick(userF: Fighter, victim: Fighter) {
        user.push([userF.x, userF.y, userF.hp, userF.action]);
        entered.add(playing(userF));
        victimActions.add(victim.action);
        if (victim.hp < run.victimHp) run.victimHp = victim.hp;
        if (victim.action === 'superHeld' || victim.held)
          held.push([t, victim.x, victim.y, victim.hp, victim.action]);
        run.idle = userF.action === 'idle';
        t++;
      },
    };
    return run;
  };
  // The equivalence: the whole move, user and held victim alike, tick for
  // tick, under a gale blowing right as with the wind off. Every scripted
  // skill, super, throw and grab takes no push.
  const unchanged = (play: (wind: Wind) => ReturnType<typeof rows>) => {
    const off = play(WIND_OFF);
    const gale = play({ dir: 1, gale: true });
    expect(gale.user).toEqual(off.user);
    expect(gale.held).toEqual(off.held);
    return off;
  };

  it("leaves Ryuko's chuck, hold and toss alone through a gale", () => {
    const chuck = (wind: Wind) => {
      const run = rows();
      const match = new Match();
      match.wind = { ...wind };
      const [attacker, target] = match.fighters;
      attacker.x = 550;
      target.x = 660;
      attacker.facing = 1;
      target.facing = -1;
      // Every tick from the move's first input: the grab box at age 7
      // queues the hold; the hold's inputs, as match.test.ts drives them;
      // the toss at Chuck Hit's age 65 (PC 2769); then plain ticks out of
      // the recovery, which runs to about tick 204.
      for (let t = 0; t < 219; t++) {
        const hold = t >= 9 && t < 73;
        match.step(
          t < 9 ? { throw: true } : hold ? { punch: true, jump: true } : {},
          hold ? { jump: true, dash: true } : {},
        );
        run.tick(attacker, target);
      }
      return run;
    };
    const off = unchanged(chuck);
    expect(off.idle).toBe(true);
    // The throw really entered (197, Chuck Hit), the victim was held from
    // the grab (the last press ticks) through the three spins of the op
    // 0x07 offsets and the hold inputs, and the toss dealt its 30.
    expect(off.entered.has(RYUKO.throw)).toBe(true);
    expect(off.held).toHaveLength(65);
    expect(off.victimHp).toBe(lifeOf('ryuko') - 30);
  });

  it("leaves Z-MEGA's AKUMA SP and its hold alone through a gale", () => {
    const akuma = (wind: Wind) => {
      const run = rows();
      const match = new Match('practice', false, 3, ['zmega', 'ryuko']);
      match.wind = { ...wind };
      const [zmega, other] = match.fighters;
      other.x = zmega.x + 400;
      zmega.stock = 3;
      // Every tick from the move's first input tick (the press at t = 2).
      for (let t = 0; t < 611; t++) {
        match.step(t === 2 ? { changeAttack: true } : {}, {});
        run.tick(zmega, other);
      }
      return run;
    };
    const off = unchanged(akuma);
    expect(off.idle).toBe(true);
    // The move really entered (akuma special start 282), the victim is his
    // for over 300 ticks, placed by the script's op 0x07, and it took the
    // move's 250.
    expect(off.entered.has(282)).toBe(true);
    expect(off.held.length).toBeGreaterThan(300);
    expect(off.victimHp).toBe(lifeOf('ryuko') - 250);
  });

  it("leaves DoraEmon's Hug alone through a gale", () => {
    const hug = (wind: Wind) => {
      const run = rows();
      const match = new Match('practice', false, 3, ['dora', 'ryuko']);
      match.wind = { ...wind };
      const [dora, other] = match.fighters;
      other.x = dora.x + 90;
      dora.stock = 3;
      // G G → H G, as dora.test.ts drives it, into 347 — every tick from
      // the move's first input tick recorded.
      const step = (input: Input, ticks = 1) => {
        for (let t = 0; t < ticks; t++) {
          match.step(input, {});
          run.tick(dora, other);
        }
      };
      step({}, 2);
      step({ punch: true });
      step({}, 5);
      step({ punch: true });
      step({}, 5);
      step({ right: true }, 6);
      step({ kick: true, right: true });
      step({ right: true }, 5);
      step({ punch: true });
      for (let t = 0; t < 100 && dora.branch !== 347; t++)
        step({ punch: true });
      step({}, 614);
      return run;
    };
    const off = unchanged(hug);
    expect(off.idle).toBe(true);
    // The move really entered 347, and the grab, the carry past him and the
    // vanish, all held, took the move's 270 — the chain's two G punches
    // took 12 before the grab.
    expect(off.entered.has(347)).toBe(true);
    expect(off.held).toHaveLength(40);
    expect(off.victimHp).toBe(lifeOf('ryuko') - 12 - 270);
  });

  it("leaves SHUWA's GIANT STEP alone through a gale", () => {
    const giant = (wind: Wind) => {
      const run = rows();
      const match = new Match('practice', false, 3, ['shuwa', 'ryuko']);
      match.wind = { ...wind };
      const [shuwa, other] = match.fighters;
      // 360 out, as shuwa.test.ts stamps: the hit lands and the victim's
      // slam-bounce drop never nudges his landing recoil through the body
      // push, as a nearer body would once the wind drifts her launch.
      other.x = shuwa.x + 360;
      shuwa.stock = 3;
      match.step({}, {});
      for (let t = 0; t < 159; t++) {
        match.step({ musashi: t === 2 }, {});
        run.tick(shuwa, other);
      }
      return run;
    };
    const off = unchanged(giant);
    expect(off.idle).toBe(true);
    // The stamp really entered (14347) and took its 100. It never holds
    // anyone: its victim is launched and slammed, and the wind's say over
    // her flight is the free-flight case above.
    expect(off.entered.has(14347)).toBe(true);
    expect(off.held).toEqual([]);
    expect(off.victimHp).toBe(lifeOf('ryuko') - 100);
  });

  it("leaves Kiki's DRAGON O alone through a gale", () => {
    const dragon = (wind: Wind) => {
      const run = rows();
      const match = new Match('practice', false, 0, ['kiki', 'ryuko']);
      match.wind = { ...wind };
      const [kiki, other] = match.fighters;
      // 140 out: both of the move's hits land (39), and her rising victim,
      // drifted by the gale, never nudges her through the body push, as at
      // 120 it does.
      other.x = kiki.x + 140;
      kiki.stock = 3;
      for (let t = 0; t < 2; t++) {
        match.step({}, {});
        run.tick(kiki, other);
      }
      enter(match, kiki, 212);
      for (let t = 0; t < 158; t++) {
        match.step({}, {});
        run.tick(kiki, other);
      }
      return run;
    };
    const off = unchanged(dragon);
    expect(off.idle).toBe(true);
    // The move really entered (212) and both of its hits landed: the victim
    // took the uppercut reaction and the move's 39 with it.
    expect(off.entered.has(212)).toBe(true);
    expect(off.victimActions.has('uppercut')).toBe(true);
    expect(off.victimHp).toBe(lifeOf('ryuko') - 39);
  });

  it('plays a walk, a jump and a shot identically with the wind off assigned and never touched', () => {
    const run = (assigned: boolean) => {
      const match = new Match();
      const [f, target] = match.fighters;
      f.x = 440;
      target.x = 940;
      if (assigned) match.wind = { ...WIND_OFF };
      const walked: number[][] = [];
      // The walk, then a neutral jump, then her axe from its spawn (age −1)
      // to its end, each tick's positions.
      for (let t = 0; t < 40; t++) {
        match.step({ right: true }, {});
        walked.push([f.x, f.y, target.x, target.y]);
      }
      // The jump's initiating tick, so the checks below can prove it really
      // rose: two identical but motionless runs must not pass.
      const jumpedAt = walked.length;
      match.step({ jump: true }, {});
      // The state right after that initiating step, its own sample beside
      // the rows (which begin a tick later).
      const jumpedTo = [f.x, f.y, f.action];
      for (let t = 0; t < 80 && !(f.y === 0 && f.action === 'idle'); t++) {
        match.step({}, {});
        walked.push([f.x, f.y, target.x, target.y]);
      }
      const axe = spawn(match, 0, RYUKO.axe, { x: f.x + 60, y: -153 });
      const axeAt = walked.length;
      for (let t = 0; t < 60 && match.effects.includes(axe); t++) {
        match.step({ axe: true }, {});
        walked.push([f.x, f.y, axe.x, axe.y]);
      }
      // Not a vacuous equality: the jump rose off the ground and the axe
      // really flew.
      expect(walked.slice(jumpedAt).some((row) => row[1] < 0)).toBe(true);
      const thrown = walked.slice(axeAt);
      expect(thrown.length).toBeGreaterThan(1);
      expect(thrown.at(-1)![2] - thrown[0][2]).not.toBe(0);
      return { walked, jumpedTo };
    };
    const assigned = run(true);
    const untouched = run(false);
    // The initiating step's own instant matches too (its action is the
    // takeoff, not a standstill, so the sample means something), and so
    // does every row after it.
    expect(assigned.jumpedTo).toEqual(untouched.jumpedTo);
    expect(assigned.jumpedTo[2]).not.toBe('idle');
    expect(assigned.walked).toEqual(untouched.walked);
  });
});

// The five review fixes (HPA-1050): the wind never moves the finishing
// shot of a move that holds its victim, never slides a fighter frozen in
// mid-air, and never lends the dash's share to what the dash cancels into
// — a jump out of the run or an attack — while the CPU's own dash entries
// take the same share as the player's.
describe('the wind review fixes (HPA-1050)', () => {
  // One super or throw run to its end: the damage it dealt. The key
  // presses on the first input tick, as each fighter's own tests drive
  // the move.
  const superDamage = (who: Who, key: Input, wind: Wind, gap = 90) => {
    const match = new Match('practice', false, 3, [who, 'ryuko']);
    match.wind = { ...wind };
    const [user, victim] = match.fighters;
    victim.x = user.x + gap;
    user.stock = 3;
    match.step({}, {});
    match.step({}, {});
    for (let t = 0; t < 3000; t++) {
      match.step(t === 0 ? key : {}, {});
      if (user.action === 'idle' && t > 30) break;
    }
    return lifeOf('ryuko') - victim.hp;
  };
  const galeLeft = { dir: -1, gale: true } as Wind;

  it("plays YINAN's EN Chuck to its full damage in a gale: the doll's chase is no shot of the wind's while she holds the victim", () => {
    // Wind off, Venom Doll Hit takes 50 and Doll Hit 2 chases the victim
    // to strike 50 more (yinan.test.ts). In a gale the chase is the
    // move's own — no upwind stall, no push — so the same 100 lands.
    expect(superDamage('yinan', { blackRush: true }, WIND_OFF)).toBe(100);
    expect(superDamage('yinan', { blackRush: true }, galeLeft)).toBe(100);
  });

  it("plays REAR's VIPER FINAL to its full damage in a gale: *viper fire still strikes the wall", () => {
    // Wind off: Viper hit flings the victim into the wall, where *viper
    // fire (253) strikes 50 more, 101 in all (rear.test.ts).
    expect(superDamage('rear', { musashi: true }, WIND_OFF)).toBe(101);
    expect(superDamage('rear', { musashi: true }, galeLeft)).toBe(101);
  });

  it("plays FENG's ICE punch to its full damage in a gale", () => {
    expect(superDamage('feng', { musashi: true }, WIND_OFF)).toBe(80);
    expect(superDamage('feng', { musashi: true }, galeLeft)).toBe(80);
  });

  it('keeps an earlier shot under the wind while a later grab holds its victim', () => {
    const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    match.wind = { dir: -1, gale: false };
    const [thrower, victim] = match.fighters;
    thrower.x = 450;
    victim.x = 605;
    thrower.facing = 1;
    victim.facing = -1;
    const rows = new Map<number, { dx: number; vx: number }>();
    for (let t = 0; t < 93; t++) {
      const axeBefore = match.effects.find((e) => base(e.clip) === RYUKO.axe);
      const xBefore = axeBefore?.x;
      match.step(
        t === 20 ? { axe: true } : t === 79 ? { throw: true } : {},
        t === 2 ? { jump: true } : {},
      );
      const axe = match.effects.find((e) => base(e.clip) === RYUKO.axe);
      if (axe && axe === axeBefore && xBefore !== undefined)
        rows.set(t, { dx: axe.x - xBefore, vx: axe.vx });
    }
    const axe = match.effects.find((e) => base(e.clip) === RYUKO.axe);
    // The grab really connected (tick 86) while the axe in flight was the
    // earlier fire command's, not the chuck's.
    expect(thrower.grabbed).toBe(victim);
    expect(thrower.entry).toBe(18);
    expect(axe?.entry).toBe(6);
    for (const t of [85, 86, 87]) {
      const row = rows.get(t);
      expect(row, `axe row at tick ${t}`).toBeDefined();
      expect(row!.dx).toBeCloseTo(row!.vx * (1 - WIND.shot), 3);
    }
  });

  // A victim hung in the air by op 0x16's hang, as hiso.test.ts queues
  // them: 42 ticks frozen, then the launch.
  const frozenDrift = (action: Action, wind: Wind) => {
    const match = new Match('practice', false, 3, ['hiso', 'ryuko']);
    match.wind = { ...wind };
    const ryuko = match.fighters[1];
    ryuko.y = -150;
    (
      match as unknown as {
        queue(f: Fighter, a: Action, s: number, a2: number): void;
      }
    ).queue(ryuko, action, 0, 0);
    const start = ryuko.x;
    for (let t = 0; t < 42; t++) match.step();
    return { drift: ryuko.x - start, action: ryuko.action, y: ryuko.y };
  };

  it('hangs a mid-air frozen victim truly still through a gale — ice punch, HISO stop, inatuma', () => {
    for (const action of [
      'airIcePunch',
      'airHisoStop',
      'airInatuma',
    ] as const) {
      const frozen = frozenDrift(action, { dir: 1, gale: true });
      // The hang really happened: still the reaction at its 42nd tick,
      // still at the height it was frozen at.
      expect(frozen.action).toBe(action);
      expect(frozen.y).toBe(-150);
      // And a frozen body is no free flight: not a pixel of drift.
      expect(frozen.drift).toBe(0);
    }
  });

  // The arc of a jump out of YINAN's dash, or of her Savage cancelled
  // out of it, tick by tick: each moving tick of the branch, its dx
  // against its own velocity. The victim stands far out, past the whole
  // arc, and the camera wall eats the last ticks of the jump the same in
  // every wind, so only ticks short of x 1000 count.
  const dashCancelTicks = (wind: Wind, finisher: 'jump' | 'savage') => {
    const match = new Match('practice', false, 3, ['yinan', 'ryuko']);
    match.wind = { ...wind };
    const [yinan, other] = match.fighters;
    yinan.x = 300;
    other.x = yinan.x + 1200;
    const want = finisher === 'jump' ? 14 : 389;
    const ticks: { dx: number; vx: number }[] = [];
    let entered = -1;
    for (let t = 0; t < 200; t++) {
      const input: Input =
        t === 0
          ? { dash: true }
          : t < 20
            ? { right: true }
            : finisher === 'jump' && t >= 20 && t < 30
              ? { right: true, jump: true }
              : finisher === 'savage' && t === 20
                ? { right: true, kick: true }
                : {};
      const before = yinan.x;
      match.step(input, {});
      const branch =
        typeof yinan.branch === 'number'
          ? yinan.branch
          : Number(String(yinan.branch).split('+')[0]);
      if (entered < 0 && branch === want) entered = t;
      if (
        branch === want &&
        yinan.vx &&
        yinan.x < 1000 &&
        (finisher === 'savage' || yinan.y < 0)
      )
        ticks.push({ dx: yinan.x - before, vx: yinan.vx });
      if (yinan.action === 'idle' && t > 30) break;
    }
    return { ticks, entered };
  };

  it('lends a jump out of a dash none of the dash share: every tick of the scripted arc moves by its own velocity alone, gale or not', () => {
    for (const wind of [WIND_OFF, { dir: 1, gale: true } as Wind]) {
      const run = dashCancelTicks(wind, 'jump');
      // The jump really fired and flew.
      expect(run.entered).toBeGreaterThan(0);
      expect(run.ticks.length).toBeGreaterThan(20);
      run.ticks.forEach((tick) => expect(tick.dx).toBeCloseTo(tick.vx, 3));
    }
  });

  it("lends a Savage cancelled out of a dash none of the dash share, as its CPU entry's Savage gets none", () => {
    for (const wind of [WIND_OFF, { dir: 1, gale: true } as Wind]) {
      const run = dashCancelTicks(wind, 'savage');
      expect(run.entered).toBeGreaterThan(0);
      expect(run.ticks.length).toBeGreaterThan(20);
      run.ticks.forEach((tick) => expect(tick.dx).toBeCloseTo(tick.vx, 3));
    }
  });

  // ZOMA's CPU DASHF (command 22, action 341), its command written at the
  // first tick as his CPU writes it, then left alone: each scripted tick's
  // dx against its own velocity.
  const cpuDashTicks = (wind: Wind) => {
    const match = new Match('practice', false, 3, ['zoma', 'ryuko']);
    match.wind = { ...wind };
    const [zoma, other] = match.fighters;
    other.x = zoma.x + 900;
    match.step({}, {});
    match.step({}, {});
    const ticks: { dx: number; vx: number; script: boolean }[] = [];
    for (let t = 0; t < 90; t++) {
      const before = zoma.x;
      match.step(t === 0 ? { command: 22 } : {}, {});
      if (zoma.vx)
        ticks.push({
          dx: zoma.x - before,
          vx: zoma.vx,
          script: zoma.action === 'script',
        });
      if (zoma.action === 'idle' && t > 45) break;
    }
    return ticks;
  };

  it("pushes the CPU's own dash entry by the dash share, as the player's dash", () => {
    // Only the fast burst counts: the slow tail slides into the victim,
    // whose body split is no business of the wind's.
    const burst = (ticks: { dx: number; vx: number; script: boolean }[]) =>
      ticks.filter((t) => t.script && t.vx > 8);
    const off = burst(cpuDashTicks(WIND_OFF));
    // The dash really ran: its fast burst covers ground with the wind
    // off, every scripted tick moving by its velocity alone.
    expect(off.length).toBeGreaterThan(20);
    off.forEach((tick) => expect(tick.dx).toBeCloseTo(tick.vx, 3));
    // In the gale the same ticks move by their velocity and the share.
    const gale = burst(cpuDashTicks({ dir: 1, gale: true }));
    expect(gale).toHaveLength(off.length);
    gale.forEach((tick, i) => {
      const share = Math.abs(tick.vx) * WIND.walk * 2;
      expect(tick.dx).toBeCloseTo(tick.vx + share, 3);
      expect(tick.dx - off[i].dx).toBeCloseTo(share, 3);
    });
  });
});

// A stalled shot that crosses the floor on the very tick it connects
// (HPA-1050). The hit test runs before the motion pass and the contact
// loops queue the shot's handler after it, so the rule's floor crossing
// must not delete the shot before its handler is queued: moveObjects
// collects the crossing shots and the step deletes them after the contact
// loops, one whose handler was queued staying to play it next tick.
describe('a stalled shot crossing the floor on its contact tick (HPA-1050)', () => {
  // RARIO's fire ball (164) beside Ryuko, pre-stalled, its fall crossing
  // the floor on the next step: its box (30, kind 6) meets the victim at
  // the hit test, the crossing comes in the motion pass, and its hit or
  // guard handler (Nothing, 268) is queued in the contact loops — the
  // very order that lost the shot.
  const crossing = (guarded: boolean) => {
    const match = new Match('practice', false, 0, ['rario', 'ryuko']);
    match.wind = { dir: -1, gale: true };
    const [rario, victim] = match.fighters;
    const hp = victim.hp;
    match.step({}, {});
    match.step({}, {});
    const ball = spawn(match, 0, 164, { x: victim.x, y: -0.47 }, 0);
    ball.wind = { travel: WIND.stall, fall: WIND.fall - 0.01, stalled: true };
    match.step({}, guarded ? { guard: true } : {});
    return { match, rario, victim, ball, hp };
  };

  it('hits a standing victim and keeps the shot for its handler', () => {
    const { match, victim, ball, hp } = crossing(false);
    // The box really struck: the victim took the move's 30.
    expect(victim.hp).toBe(hp - 30);
    // The crossing was real: the fall carried the ball to the floor.
    expect(ball.y).toBeGreaterThanOrEqual(0);
    // The shot is kept: its handler (268) was queued, so the deletion
    // waits for the contact loops — the old same-pass deletion lost it
    // before anything was queued.
    expect(match.effects).toContain(ball);
    expect(ball.pending).toBe(268);
    // And the handler plays on the shot's next step, as any shot's does.
    match.step({}, {});
    expect(base(ball.clip)).toBe(268);
  });

  it('guards a holding victim and keeps the shot for its handler', () => {
    const { match, victim, ball, hp } = crossing(true);
    // The victim held and took the chip only, in its guard reaction.
    expect(victim.action).toBe('guard');
    expect(victim.hp).toBe(hp - 6);
    expect(match.effects).toContain(ball);
    expect(ball.pending).toBe(268);
    match.step({ guard: true }, { guard: true });
    expect(base(ball.clip)).toBe(268);
  });

  it('meeting nobody it is gone by the end of the tick, the slot freed', () => {
    const match = new Match('practice', false, 0, ['rario', 'ryuko']);
    match.wind = { dir: -1, gale: true };
    const [rario, victim] = match.fighters;
    match.step({}, {});
    match.step({}, {});
    const ball = spawn(match, 0, 164, { x: victim.x + 300, y: -0.47 }, 0);
    ball.wind = { travel: WIND.stall, fall: WIND.fall - 0.01, stalled: true };
    match.step({}, {});
    // Nothing met: the crossing deletes it the very tick it lands, slot
    // and all.
    expect(match.effects).not.toContain(ball);
    // The freed slot 0 takes the next Fire ball press into 163 (a taken
    // slot 0 forces P, 158).
    match.step({ drill: true }, {});
    expect(playing(rario)).toBe(163);
  });
});
