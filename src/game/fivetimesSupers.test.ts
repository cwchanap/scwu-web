// 5-TIMES's supers: FIVE TIMES FASTER, FIVEFOLD REBIRTH, PIN 5, SB and FIVE-POINT
// COMET, each on the wake (rules/wake.ts).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { brChaosBattle } from './br-chaos';
import { DEFAULT_CHEATS } from './cheats';
import { CHARACTERS } from './characters';
import { Match } from './match';
import { fighterPose } from './matchActors';
import type { Fighter, Input } from './matchTypes';
import { colorSwap, readout } from './rules';
import { heldPlacement } from './standing';
import { objects, playing, scriptsOf, spawn } from './testing';
import { wakeImages, wakeLeave } from './rules/wake';
import type { Who } from './characters';

const [FASTER, PIN, COMET, NO_SUPER] = [18070, 18080, 18090, 235];
// The supers by their keys (spec.json `game.keys`).
const KEYS = {
  faster: { getterBeam: true },
  rebirth: { command: 6 },
  pin: { musashi: true },
  sb: { megaBeam: true },
  comet: { changeAttack: true },
} as const;

// A practice match with `stock`, the two `gap` canvas px apart.
function fight(gap = 200, foe: Who = 'ryuko', stock = 3) {
  const match = new Match('practice', false, 3, ['fivetimes', foe]);
  const [one, two] = match.fighters;
  two.x = one.x + gap;
  for (let t = 0; t < 2; t++) match.step({}, {});
  one.stock = stock;
  return { match, one, two };
}
const run = (match: Match, ticks: number, one: Input = {}, two: Input = {}) => {
  for (let t = 0; t < ticks; t++) match.step(one, two);
};
// Presses `input` for a tick and steps until he is idle again, at most `most`
// ticks, keeping each script he played.
function press(match: Match, input: Input, two: Input = {}, most = 600) {
  const [one] = match.fighters;
  const played: unknown[] = [];
  for (let t = 0; t < most; t++) {
    match.step(t ? {} : input, two);
    if (played.at(-1) !== playing(one)) played.push(playing(one));
    if (t && one.action === 'idle') break;
  }
  return played;
}
// Leaves one of `f`'s at (x, y), as his `wake` events do, without moving him.
function leave(match: Match, f: Fighter, x: number, y = 0) {
  const at = { x: f.x, y: f.y };
  Object.assign(f, { x, y });
  wakeLeave(f, false, match.roundTicks);
  Object.assign(f, at);
}
// Quickens him: the super played out, the state running.
function quicken(match: Match) {
  press(match, KEYS.faster);
  expect(match.fighters[0].timed).not.toBeNull();
}

describe('5-TIMES: the supers', () => {
  it.each([
    ['FIVE TIMES FASTER', KEYS.faster, FASTER, 1],
    ['FIVEFOLD REBIRTH', KEYS.rebirth, 18120, 1],
    ['PIN 5', KEYS.pin, PIN, 2],
    ['SB', KEYS.sb, 238, 1],
    ['FIVE-POINT COMET', KEYS.comet, COMET, 3],
  ] as const)('%s takes its stocks', (_, input, script, cost) => {
    const { match, one } = fight(900);
    expect(press(match, input)).toContain(script);
    expect(one.stock).toBe(3 - cost);
  });

  it.each([
    ['FIVE TIMES FASTER', KEYS.faster, FASTER, 0],
    ['FIVEFOLD REBIRTH', KEYS.rebirth, 18120, 0],
    ['PIN 5', KEYS.pin, PIN, 1],
    ['SB', KEYS.sb, 238, 0],
    ['FIVE-POINT COMET', KEYS.comet, COMET, 2],
  ] as const)(
    '%s with too little stock plays No super and spends nothing',
    (_, input, script, stock) => {
      const { match, one, two } = fight(200, 'ryuko', stock);
      leave(match, one, 700);
      const played = press(match, input);
      expect(played).toContain(NO_SUPER);
      expect(played.filter((k) => k === script).length).toBeLessThanOrEqual(1);
      expect([one.stock, one.wake.waiting.length]).toEqual([stock, 1]);
      expect([one.timed, two.hp]).toEqual([null, two.maxHp]);
      expect(objects(match, 18081)).toEqual([]);
    },
  );
});

describe('5-TIMES: FIVE TIMES FASTER', () => {
  // The super is paid for as its script opens, after the command: only then
  // does its afterimage stay, or a refused one would push out the oldest.
  it.each([
    ['FIVE TIMES FASTER', KEYS.faster, 1],
    ['PIN 5', KEYS.pin, 2],
    ['SB', KEYS.sb, 1],
    ['FIVE-POINT COMET', KEYS.comet, 3],
  ] as const)(
    'leaves one for %s only once it is paid for',
    (_, input, cost) => {
      const { match, one } = fight(1200);
      quicken(match);
      const four = [700, 800, 900, 1000];
      const waiting = (stock: number) => {
        one.wake.waiting = [];
        for (const x of four) leave(match, one, x);
        one.stock = stock;
        // A press, and the ticks in which its script opens.
        match.step(input, {});
        run(match, 2);
        return one.wake.waiting.map((w) => w.x);
      };
      expect(waiting(cost - 1)).toEqual(four);
      expect([playing(one), one.stock]).toEqual([NO_SUPER, cost - 1]);
      for (let t = 0; t < 200 && one.action !== 'idle'; t++) match.step({}, {});
      expect(one.timed).not.toBeNull();
      expect(waiting(cost)).toEqual([...four.slice(1), one.x]);
      expect(one.stock).toBe(0);
    },
  );

  // What waits after each move, begun with none out.
  it.each([
    ['P', { punch: true }, 1],
    ['K', { kick: true }, 1],
    ['RED WAKE', { iori: true }, 1],
    ['ONE', { blackRush: true }, 1],
    ['Fire', { axe: true }, 1],
    ['COMET RISE', { drill: true }, 1],
    ['a run', { dash: true, right: true }, 1],
    ['a back dash', { dash: true, left: true }, 1],
    ['walking', { right: true }, 0],
    ['guarding', { guard: true }, 0],
    ['the plain jump', { jump: true }, 0],
  ] as const)('leaves one afterimage where he starts %s', (_, input, count) => {
    const { match, one } = fight(1200, 'ryuko', 5);
    quicken(match);
    one.wake.waiting = [];
    // One inside a second of another run still leaves it.
    one.wake.gapped = match.roundTicks;
    const at = one.x;
    match.step(input, {});
    run(match, 2);
    expect(one.wake.waiting.map((w) => w.x)).toHaveLength(count);
    if (count) expect(one.wake.waiting[0].x).toBe(at);
    run(match, 200);
    expect(one.wake.waiting.length).toBe(count);
  });

  it('leaves none for a move that leaves none of its own, outside it', () => {
    const { match, one } = fight(1200);
    press(match, { punch: true });
    expect(one.wake.waiting).toHaveLength(0);
  });

  it('still leaves those of TWO, which no command enters', () => {
    const { match, one, two } = fight(150);
    quicken(match);
    one.wake.waiting = [];
    two.x = one.x + 150;
    match.step({ blackRush: true }, {});
    const starts = [one.x];
    for (let t = 0; t < 120 && playing(one) !== 18030; t++) {
      match.step(t % 2 ? { kick: true } : {}, {});
      if (playing(one) === 18021) starts[1] = one.x;
    }
    expect(playing(one)).toBe(18030);
    expect(one.wake.waiting.map((w) => w.x)).toHaveLength(2);
    expect(one.wake.waiting[0].x).toBe(starts[0]);
  });

  // Else CATCH UP would call one at his own feet at once, and cast again as
  // soon as he is free would hold whoever stands beside him.
  it('leaves none for CATCH UP, which has none of its own to call', () => {
    const { match, one } = fight(1200);
    quicken(match);
    one.wake.waiting = [];
    expect(press(match, { ex: true })).toContain(18003);
    expect(one.wake.waiting).toHaveLength(0);
  });

  // The corner is where it locked: CATCH UP pressed as soon as he is free, the
  // copy it calls left at her feet by his dash, met her before she could get a
  // guard up, for as long as the state ran.
  it.each([
    ['on the spot', 0],
    ['after a dash at her', 4],
  ])(
    'lets a cornered opponent guard CATCH UP cast again and again, %s',
    (_, dash) => {
      const { match, one, two } = fight(100);
      quicken(match);
      two.x = 1845;
      one.x = 1745;
      let inputs: Input[] = [];
      let open = 0;
      let hit = false;
      for (let t = 0; t < 450; t++) {
        const struck = two.struck;
        if (!inputs.length && one.action === 'idle')
          inputs = [
            ...Array<Input>(dash).fill({ dash: true, right: true }),
            { ex: true },
            {},
          ];
        match.step(inputs.shift() ?? {}, { guard: hit });
        if (two.struck > struck) {
          if (hit) open++;
          hit = true;
        }
        if (!dash && t % 100 === 0) leave(match, one, 700);
      }
      expect(hit).toBe(true);
      // Four follow-ups belong to the first call. The next is guarded.
      expect(open).toBe(4);
    },
  );

  it('keeps four at most', () => {
    const { match, one } = fight(1200);
    quicken(match);
    for (let k = 0; k < 6; k++) press(match, { punch: true });
    expect(one.wake.waiting).toHaveLength(4);
  });

  // How far 20 ticks of `input` take him, as he is and quickened, with room
  // both ways.
  const travel = (input: Input, quick: boolean) => {
    const { match, one, two } = fight(600);
    if (quick) quicken(match);
    [one.x, two.x] = [800, 1400];
    run(match, 2);
    const at = one.x;
    run(match, 20, input);
    return one.x - at;
  };
  it.each([
    ['walks forward', { right: true }, 1.5],
    ['walks back', { left: true }, 1.5],
    ['runs', { dash: true, right: true }, 1.5],
    ['back dashes', { dash: true, left: true }, 1],
  ] as const)('%s the right distance', (_, input, scale) => {
    const ratio = travel(input, true) / travel(input, false);
    // A run starts with a few ticks at rest, which no speed changes.
    expect(ratio).toBeGreaterThan(scale === 1 ? 0.99 : 1.25);
    expect(ratio).toBeLessThan(scale + 0.01);
    if (!('dash' in input)) expect(ratio).toBeCloseTo(scale, 1);
  });

  // The run sets its motion once, as it starts, however long it is held.
  it('slows a run it ends in, held on', () => {
    const { match, one, two } = fight(600);
    // Each tick begins with them where they were, so neither meets a wall.
    const [at, foe] = [one.x, two.x];
    const speed = (ticks: number, input: Input = { right: true }) => {
      for (let t = 0; t < ticks; t++) {
        [one.x, two.x] = [at, foe];
        match.step(input, {});
      }
      return one.x - at;
    };
    speed(1, { dash: true, right: true });
    const plain = speed(20);
    speed(60, {});
    quicken(match);
    speed(1, { dash: true, right: true });
    expect(speed(20) / plain).toBeCloseTo(1.5, 2);
    one.timed!.ticks = 1;
    speed(2);
    expect(playing(one)).toContain('11');
    expect(one.timed).toBeNull();
    expect(speed(1)).toBeCloseTo(plain, 6);
  });

  it('shows a red trail while it runs, and takes it back', () => {
    const { match, one } = fight(1200);
    expect(one.trail).toBeNull();
    quicken(match);
    run(match, 2);
    expect(one.trail?.spec).toMatchObject({ mode: 1, r: 8 });
    run(match, 30, { right: true });
    expect(one.trail!.samples.length).toBeGreaterThan(0);
    run(match, 500);
    expect([one.timed, one.trail]).toEqual([null, null]);
  });

  // 0.1 s off, 0.1 s on, five times, and then it is over.
  it('blinks its hot colours over its last second', () => {
    const { match, one } = fight(900);
    quicken(match);
    const lit: boolean[] = [];
    while (one.timed && lit.length < 1000) {
      lit.push(colorSwap(match, one) === 'faster');
      match.step({}, {});
    }
    expect(one.timed).toBeNull();
    expect(lit.slice(0, -100)).not.toContain(false);
    const blink = [false, true].flatMap((on) => Array<boolean>(10).fill(on));
    expect(lit.slice(-100)).toEqual(Array(5).fill(blink).flat());
  });

  // Standing still, with no trail to draw: the visor and the trim run hot
  // (spec.json `swaps.faster`), in every scheme (ui/palettes.json).
  it('wears its hot colours while it runs', () => {
    const { match, one } = fight(900);
    expect(colorSwap(match, one)).toBeUndefined();
    quicken(match);
    expect(colorSwap(match, one)).toBe('faster');
    run(match, 500);
    expect(colorSwap(match, one)).toBeUndefined();
    const { colors } = JSON.parse(
      readFileSync('art/fivetimes/game/ui/palettes.json', 'utf8'),
    ) as { colors: Record<string, string[]> };
    const swapped = new Set(
      CHARACTERS.fivetimes.swaps!.colors.faster.map(([from]) => from),
    );
    // The visor's and the lights' colours, by the first scheme's.
    for (const key of [
      '980838',
      'e83068',
      'f848a0',
      'f8a8e0',
      'f8e0f0',
      'd8a020',
      'f8c828',
    ])
      for (const hex of colors[key]!)
        expect(swapped.has(parseInt(hex, 16)), `${key} ${hex}`).toBe(true);
  });

  it('lasts 500 ticks, and starts over when used again', () => {
    const { match, one } = fight(1200);
    match.step(KEYS.faster, {});
    let began = -1;
    let t = 0;
    for (; t < 1000; t++) {
      match.step({}, {});
      if (one.timed && began < 0) began = t;
      if (began >= 0 && !one.timed) break;
    }
    expect(t - began).toBe(500);
    quicken(match);
    run(match, 300);
    const left = one.timed!.ticks!;
    press(match, KEYS.faster);
    expect(one.timed!.ticks).toBeGreaterThan(left);
  });

  it('ends at his KO, and as the round is decided', () => {
    for (const loser of [0, 1]) {
      const match = new Match('cpu', false, 3, ['fivetimes', 'ryuko']);
      match.cpu.level = 0;
      const [one] = match.fighters;
      run(match, 2);
      one.stock = 3;
      quicken(match);
      match.fighters[loser].hp = 0;
      run(match, 5);
      expect([one.timed, one.trail], `${loser}`).toEqual([null, null]);
    }
  });
});

describe('5-TIMES: bomb commands', () => {
  it.each([1, -1])(
    'reads both double motions before FIRE or ONE, facing %i',
    (dir) => {
      for (const [forward, action] of [
        [true, 238],
        [false, PIN],
      ] as const) {
        const { match, one, two } = fight(300);
        one.x = 960;
        two.x = 960 + dir * 300;
        run(match, 4);
        const side = forward === (dir === 1) ? 'right' : 'left';
        for (const key of [
          { crouch: true },
          { [side]: true },
          { crouch: true },
          { [side]: true },
          { kick: true },
        ])
          match.step(key, {});
        expect(playing(one)).toBe(action);
      }
    },
  );

  it.each([
    [1, false],
    [-1, false],
    [1, true],
    [-1, true],
  ] as const)(
    'accepts the final direction and button together facing %i (spaced %s)',
    (dir, spaced) => {
      for (const [forward, button, action] of [
        [true, 'kick', 238],
        [true, 'punch', FASTER],
        [false, 'kick', PIN],
        [false, 'punch', 18120],
      ] as const) {
        const { match, one, two } = fight();
        one.x = 960;
        two.x = 960 + dir * 300;
        run(match, 4);
        const side = forward === (dir === 1) ? 'right' : 'left';
        const lastSide =
          action === 18120 ? (side === 'right' ? 'left' : 'right') : side;
        const down = { crouch: true };
        const tap = { [side]: true };
        for (const input of spaced
          ? [down, {}, tap, {}, down, {}]
          : [down, tap, down])
          match.step(input, {});
        match.step({ [lastSide]: true, [button]: true }, {});
        expect(playing(one)).toBe(action);
      }
    },
  );

  it.each(['left', 'right'] as const)(
    'reserves spaced double motions for supers but keeps the %s dash',
    (side) => {
      const down = { crouch: true };
      const tap = { [side]: true };
      const { match, one } = fight(300);
      for (const input of [down, {}, tap, {}, down, {}, tap, {}])
        match.step(input, {});
      expect(one.wake.waiting).toHaveLength(0);
      match.step({ kick: true }, {});
      expect(playing(one)).toBe(side === 'left' ? PIN : 238);

      const dash = fight(300);
      for (const input of [tap, {}, tap]) dash.match.step(input, {});
      expect(playing(dash.one)).toBe(side === 'left' ? 12 : 11);
    },
  );

  it.each(['left', 'right'] as const)(
    'keeps the %s dash when down preceded the two matched taps',
    (side) => {
      const { match, one } = fight(300);
      const tap = { [side]: true };
      for (const input of [tap, { crouch: true }, tap, {}, tap])
        match.step(input, {});
      expect(playing(one)).toBe(side === 'left' ? 12 : 11);
    },
  );

  it('fires five consecutive SB spreads of fifteen live grenades', () => {
    const { match, one, two } = fight(400);
    const waves = new Set<unknown>();
    const bombs = new Set<unknown>();
    let flashes = 0;
    const counts: number[] = [];
    for (let t = 0; t < 260; t++) {
      match.step(t ? {} : KEYS.sb, {});
      for (const e of match.effects) {
        // Overlapping explosions must stay behind the fighter during hit reactions.
        if (e.clip === 324) {
          flashes++;
          expect(e.z).toBeLessThan(two.z);
        }
        if (e.clip === 239 && !waves.has(e)) {
          waves.add(e);
          counts.push(0);
        }
        if (
          [240, 243, 244, 245, 246].includes(Number(e.clip)) &&
          !bombs.has(e)
        ) {
          bombs.add(e);
          counts[counts.length - 1]++;
        }
      }
    }
    expect(counts).toEqual([15, 15, 15, 15, 15]);
    expect(flashes).toBeGreaterThan(0);
    expect(one.stock).toBe(2);
    expect(two.hp).toBeLessThan(two.maxHp);
  });
});

describe('5-TIMES: FIVEFOLD REBIRTH', () => {
  it.each([-1, 1])(
    'recognizes the double motion and keeps RED WAKE, CATCH UP and the dash, facing %i',
    (dir) => {
      const back = dir === 1 ? { left: true } : { right: true };
      const forward = dir === 1 ? { right: true } : { left: true };
      const single = [{ crouch: true }, {}, back, {}];
      const finish = [{ crouch: true }, {}, forward, {}];
      for (const [keys, action] of [
        [[...single, ...finish, { punch: true }], 18120],
        [[...finish, { punch: true }], 221],
        [[...finish, { punch: true, hitUp: true }], 221],
        [[...single, { punch: true }], 18001],
        [[forward, {}, forward], 11],
      ] as const) {
        const { match, one, two } = fight();
        one.x = 960;
        two.x = 960 + dir * 300;
        run(match, 4);
        leave(match, one, one.x - 150);
        for (const key of keys) match.step(key, {});
        expect(playing(one)).toBe(action);
      }
    },
  );

  it.each([
    ['CATCH UP feint', 18003, { punch: true }, 22, 300],
    ['whiffed ONE', 18020, { kick: true }, 35, 900],
  ] as const)(
    'does not read RED WAKE after %s as REBIRTH',
    (_, started, finish, wait, gap) => {
      const { match, one } = fight(gap);
      // The wait puts RED WAKE at the first move's end, while its ↓← is
      // still inside REBIRTH's 50-tick window.
      const motion = (back: boolean, end: Input): Input[] => [
        { crouch: true },
        { crouch: true },
        back ? { left: true } : { right: true },
        back ? { left: true } : { right: true },
        end,
      ];
      const played: unknown[] = [];
      const step = (input: Input = {}) => {
        match.step(input, {});
        if (played.at(-1) !== playing(one)) played.push(playing(one));
      };
      for (const input of motion(true, finish)) step(input);
      for (let t = 0; t < wait; t++) step();
      for (const input of motion(false, { punch: true })) step(input);
      for (let t = 0; t < 5; t++) step();
      expect(played).toContain(started);
      expect(played.indexOf(221)).toBeGreaterThan(played.indexOf(started));
      expect(played).not.toContain(18120);
      expect(one.stock).toBe(3);
    },
  );

  it.each([
    ['a RED WAKE hit', 1, { punch: true }, 15, [221, 18100]],
    ['a RED WAKE hit', -1, { punch: true }, 15, [221, 18100]],
    ['FIRE', 1, { kick: true }, 4, [226]],
    ['FIRE', -1, { kick: true }, 4, [226]],
  ] as const)(
    'keeps the actual REBIRTH motion after %s facing %i',
    (_, dir, first, wait, openings) => {
      const { match, one, two } = fight(200);
      one.x = 960;
      two.x = 960 + dir * 200;
      run(match, 2);
      one.hp = 160;
      const back = dir === 1 ? { left: true } : { right: true };
      const forward = dir === 1 ? { right: true } : { left: true };
      const played: unknown[] = [];
      const step = (input: Input = {}, ticks = 1) => {
        for (let t = 0; t < ticks; t++) {
          match.step(input, {});
          if (played.at(-1) !== playing(one)) played.push(playing(one));
        }
      };
      const motion = (directions: Input[], end: Input) => {
        for (const direction of directions) step(direction, 3);
        step(end);
      };
      motion([{ crouch: true }, forward], first);
      step({}, wait);
      motion([{ crouch: true }, back, { crouch: true }, forward], {
        punch: true,
      });
      step({}, 10);
      for (const opening of openings) expect(played).toContain(opening);
      expect(played).toContain(18120);
      expect(played).not.toContain(18070);
    },
  );

  it.each([0, 1, 2, 3, 4])(
    'consumes %i copies for five pulses after the casting flash',
    (copies) => {
      const { match, one } = fight();
      one.hp = 150;
      for (let n = 0; n < copies; n++) leave(match, one, one.x - 200 - n * 20);
      for (let t = 0; t < 90; t++) {
        match.step(t ? {} : KEYS.rebirth, {});
        const pulses = t < 25 ? 0 : Math.floor((t - 25) / 16) + 1;
        expect(one.hp).toBe(150 + pulses * (6 + copies));
        if (t >= 25 && (t - 25) % 16 === 0)
          expect(one.color.g).toBeGreaterThan(0);
        if (t === 0) {
          expect(objects(match, 306)).not.toHaveLength(0);
          expect(one.variables[13]).toBe(100);
        }
        if (t === 28) expect(one.variables[13]).toBe(100);
        if (t === 29) expect(one.variables[13]).toBe(0);
        if (t === 7 && copies) {
          expect(one.wake.waiting).toHaveLength(0);
          const [image] = wakeImages(one);
          expect(image.color.g).toBeGreaterThan(0);
          expect(image.x).toBeGreaterThan(one.x - 200);
          expect(image.x).toBeLessThan(one.x);
        }
      }
      expect(wakeImages(one)).toHaveLength(0);
      expect(match.effects.some((e) => e.clip === 18121)).toBe(true);
      match.step({}, {});
      expect(playing(one)).toBe('idle');
      expect(one.wake.absorbed).toBeUndefined();
      expect(one.color.g).toBe(0);
    },
  );

  it('clears copies in flight when the round ends during absorption', () => {
    const match = new Match('cpu', false, 3, ['fivetimes', 'ryuko']);
    match.cpu.level = 0;
    run(match, 2);
    const [one, two] = match.fighters;
    one.stock = 1;
    leave(match, one, one.x - 200);
    match.step(KEYS.rebirth, {});
    expect(wakeImages(one)).toHaveLength(1);
    two.hp = 0;
    run(match, 5);
    expect(match.winner).toBe('player');
    expect(playing(one)).toBe(18120);
    expect(wakeImages(one)).toHaveLength(0);
    expect(one.wake.absorbed).toBeUndefined();
  });

  it('scales the base heal and each absorbed copy with the effective life bar', () => {
    const match = new Match('practice', false, 3, ['fivetimes', 'ryuko']);
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      playerHpMultiplier: 2,
    });
    run(match, 2);
    const [one] = match.fighters;
    expect(one.maxHp).toBe(800);
    one.hp = 400;
    leave(match, one, 700);
    press(match, KEYS.rebirth);
    expect(one.hp).toBe(470);
  });

  it('caps at 400 and does not create a free copy during FIVE TIMES FASTER', () => {
    const { match, one } = fight();
    quicken(match);
    one.hp = 300;
    press(match, KEYS.rebirth);
    expect(one.hp).toBe(330);
    one.hp = 399;
    press(match, KEYS.rebirth);
    expect(one.hp).toBe(400);
  });

  it('ignores an opening punch but a later hit stops healing without refunding the copies', () => {
    const { match, one } = fight(145);
    one.hp = 150;
    leave(match, one, 700);
    match.step(KEYS.rebirth, { punch: true });
    run(match, 28);
    expect(one.hp).toBe(157);
    run(match, 10);
    match.step({}, { punch: true });
    run(match, 13);
    expect(one.action).toBe('hit');
    const interrupted = one.hp;
    expect(interrupted).toBeLessThan(164);
    run(match, 70);
    expect(one.hp).toBe(interrupted);
    expect(one.stock).toBe(2);
    expect(one.wake.waiting).toHaveLength(0);
    expect(one.wake.absorbed).toBeUndefined();
  });
});

describe('5-TIMES: PIN 5', () => {
  // The life one PIN 5 takes with `out` waiting on the opponent, from `gap`.
  function pin(out: number, gap: number, two: Input = {}) {
    const { match, one, two: foe } = fight(gap);
    for (let k = 0; k < out; k++) leave(match, one, foe.x);
    press(match, KEYS.pin, two);
    run(match, 60, {}, two);
    expect([one.wake.waiting.length, one.stock]).toEqual([0, 1]);
    return foe.maxHp - foe.hp;
  }

  it.each([-1, 1])(
    'lets a cornered opponent escape a second PIN 5 facing %i',
    (dir) => {
      const match = new Match('practice', false, 3, ['fivetimes', 'ryuko']);
      match.useCheats({
        ...DEFAULT_CHEATS,
        enabled: true,
        enemyHpMultiplier: 2,
      });
      const [one, two] = match.fighters;
      two.x = dir === 1 ? 1845 : 75;
      one.x = two.x - dir * 90;
      run(match, 5);
      one.stock = 4;
      press(match, KEYS.pin);
      expect(two.maxHp - two.hp).toBe(800);
      const hp = two.hp;
      press(match, KEYS.pin, { guard: true });
      run(match, 30, {}, { guard: true });
      expect(one.stock).toBe(0);
      expect(two.hp).toBe(hp);
    },
  );

  it('with no copies, covers both close and distant opponents', () => {
    expect(pin(0, 200)).toBe(400);
    expect(pin(0, 500)).toBe(400);
    // Past its blast it takes nothing.
    expect(pin(0, 850)).toBe(0);
  });

  it.each([0, 1, 2, 3, 4])(
    'sets off exactly five blasts with %i copies',
    (count) => {
      const { match, one } = fight(850);
      for (let i = 0; i < count; i++) leave(match, one, 300 + i * 70);
      match.step(KEYS.pin, {});
      run(match, 62);
      expect(objects(match, 18081).filter((e) => e.box)).toHaveLength(5);
      expect(one.wake.waiting).toHaveLength(0);
    },
  );

  it.each([
    [-1, 1280],
    [1, 1280],
    [1, 1920],
  ])(
    'detonates all five grenades facing %i at the edge of a %i-wide stage',
    (dir, width) => {
      // Place both fighters before the first step sets the camera walls.
      const match = new Match('practice', false, 3, ['fivetimes', 'ryuko']);
      match.stageWidth = width;
      const [one, two] = match.fighters;
      one.stock = 3;
      const edge = dir === 1 ? width * 1.5 : 0;
      one.x = edge - dir * 220;
      two.x = edge - dir * 75;
      run(match, 4);
      expect(one.facing).toBe(dir);
      match.step(KEYS.pin, {});
      run(match, 62);
      const blasts = objects(match, 18081).filter((e) => e.box);
      expect(blasts).toHaveLength(5);
      expect(blasts.map((e) => e.x)).toContain(edge - dir * 75);
    },
  );

  it('is guarded for the chip of a skill, 30%', () => {
    expect(pin(0, 200, { guard: true })).toBe(120);
  });

  // The expanded blast reaches the floor and catches crouching fighters.
  it('bursts above the floor, on a crouching opponent too', () => {
    const boxes = scriptsOf('fivetimes')[18081].events.filter(
      (e) => e.op === 'box' && e.w,
    );
    expect(boxes).toMatchObject([{ y: -76, w: 95, h: 76, damage: 200 }]);
    expect(pin(0, 150, { crouch: true })).toBe(200);
  });

  it.each([
    [1, 200],
    [2, 400],
    [3, 510],
    [4, 510],
  ])(
    'bursts one where each of %i stood, far from him, up to a three-blast KO',
    (out, loss) => expect(pin(out, 850)).toBe(loss),
  );

  it('adds the one in front to the four: all five on one spot knock RYUKO out', () => {
    expect(pin(4, 200)).toBe(510);
  });

  it('puts each down where its afterimage stood, in the air too, to burst after a short fuse', () => {
    const { match, one, two } = fight(700);
    leave(match, one, 400);
    leave(match, one, 900, -240);
    match.step(KEYS.pin, {});
    let t = 0;
    for (; t < 200 && !objects(match, 18081).length; t++) match.step({}, {});
    expect(one.wake.waiting).toHaveLength(0);
    const at = objects(match, 18081).map((e) => [e.x, e.y]);
    expect(at).toEqual([
      [400, 0],
      [900, -240],
      [one.x + 245 * 1.5, 0],
      [one.x - 45 * 1.5, 0],
      [one.x + 150, 0],
    ]);
    two.x = 1600;
    for (let k = 0; k < 60; k++) {
      if (objects(match, 18081).some((e) => e.box)) break;
      match.step({}, {});
    }
    // The fuse, telegraphed, before its blast is up.
    expect(objects(match, 18081)[0].age).toBe(22);
    // They stay where they were put.
    expect(objects(match, 18081).map((e) => [e.x, e.y])).toEqual(at);
  });

  it.each([1, -1] as const)('stays put through a gale blowing to %i', (dir) => {
    const paths = (wind: Match['wind']) => {
      const { match, one, two } = fight(700);
      leave(match, one, 700);
      leave(match, one, 1100, -200);
      match.wind = wind;
      match.step(KEYS.pin, {});
      const seen: number[][] = [];
      for (let t = 0; t < 150; t++) {
        match.step({}, {});
        seen.push(objects(match, 18081).flatMap((e) => [e.x, e.y]));
      }
      return { seen, hp: two.hp };
    };
    const still = paths({ dir: 0, gale: false });
    expect(still.seen.some((at) => at.length === 10)).toBe(true);
    expect(paths({ dir, gale: true })).toEqual(still);
  });

  // Set down, not shot (`placed`): no attack that meets shots cancels it, and
  // nothing but a fighter uses up its blast.
  it('bursts through a box that beats a shot, ASTROMAN’s punch as it starts', () => {
    const PUNCH = 7; // of his command table
    const { match, two } = fight(150, 'astroman');
    match.step(KEYS.pin, {});
    let blast = 0;
    for (let t = 1; t < 95; t++) {
      match.step({}, t === 40 ? { command: PUNCH } : {});
      if (objects(match, 18081).some((e) => e.box)) blast++;
    }
    expect([blast, two.maxHp - two.hp]).toEqual([6, 600]);
  });

  it('spends its blast on no object: YINAN’s dash copy stands in it, and she runs in after', () => {
    const { match, one, two } = fight(850, 'yinan');
    match.step(KEYS.pin, {});
    run(match, 40);
    const copy = spawn(match, 1, 21, { x: one.x + 150, y: 0 }, undefined, 22);
    for (let t = 0; t < 40; t++) {
      match.step({}, {});
      if (objects(match, 18081)[0]?.box) break;
    }
    expect(match.effects).toContain(copy);
    expect(two.hp).toBe(two.maxHp);
    two.x = one.x + 150;
    run(match, 3);
    expect(two.maxHp - two.hp).toBe(200);
  });
});

describe('5-TIMES: FIVE-POINT COMET', () => {
  // One COMET against `foe` from `gap`, with `setup` first and `two` held by
  // the opponent, run 500 ticks: whether he was held, and what it left.
  function comet({
    gap = 200,
    foe = 'ryuko' as Who,
    two = {} as Input,
    setup = (() => {}) as (one: Fighter, two: Fighter, match: Match) => void,
  } = {}) {
    const duel = fight(gap, foe);
    setup(duel.one, duel.two, duel.match);
    let held = false;
    // The furthest he moved in a tick while he was held.
    let jump = 0;
    const hits: number[] = [];
    for (let t = 0; t < 500; t++) {
      const { hp, x, action } = duel.two;
      duel.match.step(t ? {} : KEYS.comet, two);
      held ||= duel.two.action === 'superHeld';
      if (action === 'superHeld' && duel.two.action === 'superHeld')
        jump = Math.max(jump, Math.abs(duel.two.x - x));
      if (duel.two.hp < hp) hits.push(hp - duel.two.hp);
    }
    return { ...duel, held, hits, jump };
  }

  it('catches, crosses five times and ends with a crescent: about 200', () => {
    const { held, hits, one, two } = comet();
    expect(held).toBe(true);
    expect(hits).toEqual([29, 29, 29, 29, 29, 55]);
    expect(two.maxHp - two.hp).toBe(200);
    expect([one.action, two.action]).toEqual(['idle', 'idle']);
    expect(one.stock).toBe(0);
  });

  it('spends any wake out on the catch, and its four count for nothing', () => {
    const { match, one } = fight();
    for (const x of [100, 1800]) leave(match, one, x);
    match.step(KEYS.comet, {});
    for (let t = 0; t < 200 && !objects(match, 18094).length; t++)
      match.step({}, {});
    expect(objects(match, 18094)).toHaveLength(1);
    expect(one.wake.waiting).toHaveLength(0);
    expect(readout(match, one)?.pips?.join(' ')).toBe(
      'gold hollow hollow hollow hollow',
    );
    expect(match.effects.some((e) => e.dash)).toBe(false);
  });

  // In a mirror match the 2P's copies, their trails and his own are blue, as his
  // wake is; the 1P's are his red.
  it.each([
    ['1P', 0, { r: 8, g: -16, b: -12 }],
    ['2P', 1, { r: -12, g: -16, b: 8 }],
  ] as const)(
    'draws the four and every trail of the %s of two in his own colour',
    (_, seat, color) => {
      const { match } = fight(200, 'fivetimes');
      const caster = match.fighters[seat];
      caster.stock = 3;
      const trails = new Set<unknown>();
      const copies = new Set<unknown>();
      for (let t = 0; t < 500; t++) {
        const input = t ? {} : KEYS.comet;
        match.step(seat ? {} : input, seat ? input : {});
        for (const action of [18094, 18095, 18096, 18097])
          for (const e of objects(match, action)) {
            // Not drawn before its first step.
            if (e.age < 0) continue;
            copies.add(action);
            expect(e.color).toMatchObject(color);
            if (!e.trail) continue;
            trails.add(action);
            expect(e.trail.spec).toMatchObject(color);
          }
        if (playing(caster) === 18091 && caster.trail) {
          trails.add('his');
          expect(caster.trail.spec).toMatchObject(color);
        }
      }
      expect(copies.size).toBe(4);
      expect(trails.size).toBe(5);
    },
  );

  // Stands the two at `at` and `gap` short of it, for as long as the camera
  // takes to follow: it holds them back until then.
  function stand(
    { match, one, two }: ReturnType<typeof fight>,
    at: number,
    gap: number,
  ) {
    for (let t = 0; t < 250; t++) {
      [one.x, two.x] = [at - gap, at];
      match.step({}, {});
    }
  }

  // While the star shows, a tick each, in source px from its middle: the held
  // opponent's drawing's (as the scene draws it, from the side he faces), and
  // the middle of each of the four's bodies.
  function starred(at: number, gap: number) {
    const duel = fight(gap);
    stand(duel, at, gap);
    const { match, one, two } = duel;
    // A fighter's body's middle over his feet.
    const MIDDLE = 92;
    const ticks: { victim: number; four: number[][]; hit: boolean }[] = [];
    for (let t = 0; t < 200; t++) {
      const hp = two.hp;
      match.step(t ? {} : KEYS.comet, {});
      const [star] = objects(match, 18093);
      if (!star) continue;
      const pose = fighterPose(two);
      const { left } = heldPlacement(
        pose,
        pose.width,
        pose.height,
        two.x / 1.5,
        two.y / 1.5,
        one.facing === -1,
      );
      ticks.push({
        victim: left + pose.width / 2 - star.x / 1.5,
        four: [18094, 18095, 18096, 18097].flatMap((action) =>
          objects(match, action).map((e) => [
            (e.x - star.x) / 1.5,
            (e.y - star.y) / 1.5 - MIDDLE,
          ]),
        ),
        hit: two.hp < hp,
      });
    }
    return ticks;
  }

  // The third stands inside its point, or a wall behind the opponent would end it
  // (matchWorld.ts).
  it('stands the four with their middles on the points of a star, the lower on the floor', () => {
    const [first] = starred(900, 200);
    const points = [
      [-3, -126],
      [-131, -34],
      [111, -34],
      [90, 34],
    ];
    expect(first.four).toHaveLength(4);
    points.forEach(([x, y], i) => {
      expect(first.four[i][0]).toBeCloseTo(x, 0);
      expect(first.four[i][1]).toBeCloseTo(y, 0);
    });
  });

  it.each([
    [900, 200],
    [1845, 200],
    [75, -200],
  ])(
    'crosses each of the four through the victim’s middle at %i as its blow lands',
    (at, gap) => {
      const hits = starred(at, gap).filter((tick) => tick.hit);
      expect(hits).toHaveLength(4);
      hits.forEach(({ four }, i) => {
        // The ones before it have gone on out of the middle.
        const [x, y] = four[four.length - 4 + i];
        expect(Math.abs(x), `${i}`).toBeLessThan(10);
        expect(Math.abs(y), `${i}`).toBeLessThan(10);
      });
    },
  );

  // Mid-screen and at each wall, facing either way.
  it.each([
    [900, 200],
    [900, -200],
    [1845, 200],
    [75, -200],
  ])('keeps the star on the held opponent at %i, from %i away', (at, gap) => {
    const ticks = starred(at, gap);
    expect(ticks.length).toBeGreaterThan(30);
    for (const { victim } of ticks) expect(Math.abs(victim)).toBeLessThan(5);
  });

  it('cannot be guarded, as the donor’s grab', () => {
    const { held, two } = comet({ two: { guard: true } });
    expect(held).toBe(true);
    expect(two.maxHp - two.hp).toBe(200);
  });

  it('whiffs out of reach, the stocks spent', () => {
    const { held, hits, one } = comet({ gap: 1100 });
    expect([held, hits]).toEqual([false, []]);
    expect([one.action, one.stock]).toEqual(['idle', 0]);
  });

  // His crossing draws a cornered one out from the wall, a little each tick.
  it('takes its blows from a victim against either wall, moved by no leap', () => {
    for (const x of [1845, 75]) {
      const { one, two, held, jump } = comet({
        setup: (one, two, match) =>
          stand({ match, one, two }, x, x > 960 ? 120 : -120),
      });
      expect(held, `${x}`).toBe(true);
      expect(two.maxHp - two.hp, `${x}`).toBe(200);
      expect([one.action, two.action], `${x}`).toEqual(['idle', 'idle']);
      expect(jump, `${x}`).toBeLessThan(25);
    }
  });

  it('holds a mirror 5-TIMES, and SHUWA, the same', () => {
    for (const foe of ['fivetimes', 'shuwa'] as const) {
      const { one, two, held } = comet({ foe });
      expect(held, foe).toBe(true);
      expect(two.maxHp - two.hp, foe).toBe(200);
      expect([one.action, two.action], foe).toEqual(['idle', 'idle']);
    }
  });

  it('never holds a giant SHUWA', () => {
    // ↓→↓→K toward the left, from the second seat (rules/giant.test.ts).
    const d = { crouch: true };
    const f = { left: true };
    const keys = [d, f, d, f, { ...f, kick: true }];
    const match = new Match('practice', false, 3, ['fivetimes', 'shuwa']);
    const [one, two] = match.fighters;
    two.x = one.x + 500;
    run(match, 2);
    two.stock = 3;
    for (let t = 0; t < 400 && two.form === null; t++)
      match.step({}, keys[(t - 2) >> 1] ?? {});
    expect(two.form).not.toBeNull();
    one.stock = 3;
    two.x = one.x + 200;
    let held = false;
    for (let t = 0; t < 400; t++) {
      match.step(t ? {} : KEYS.comet, {});
      held ||= two.action === 'superHeld';
    }
    expect(held).toBe(false);
    expect([two.hp, two.form === null]).toEqual([two.maxHp, false]);
    expect([one.action, one.stock]).toEqual(['idle', 0]);
  });

  // A match against a CPU that stands still, which ends rounds.
  function vs() {
    const match = new Match('cpu', false, 3, ['fivetimes', 'ryuko']);
    match.cpu.level = 0;
    const [one, two] = match.fighters;
    two.x = one.x + 200;
    run(match, 2);
    one.stock = 3;
    return { match, one, two };
  }
  // Steps until the round's result has settled: what each fighter ended in.
  function settle(match: Match) {
    for (let t = 0; t < 600; t++) match.step({});
    return match.fighters.map((f) => f.action);
  }

  // Low life keeps part of each blow back (lossKeptPercent): 29 and 60 die to
  // the four, 80 to his own crossing, 100 to the crescent; 120 lives.
  it.each([29, 60, 80, 100, 120, 170])(
    'ends the round cleanly where the victim has only %i life',
    (hp) => {
      const { match, two } = vs();
      two.hp = hp;
      let jump = 0;
      let caught = false;
      for (let t = 0; t < 600; t++) {
        const x = two.x;
        match.step(t ? {} : KEYS.comet);
        // Nothing moves him by leaps once he is caught, lying or not.
        if (caught) jump = Math.max(jump, Math.abs(two.x - x));
        caught ||= two.action === 'superHeld';
      }
      expect(caught).toBe(true);
      expect(jump).toBeLessThan(40);
      const [mine, theirs] = match.fighters.map((f) => f.action);
      expect(two.hp === 0).toBe(hp <= 100);
      if (two.hp) {
        expect([mine, theirs]).toEqual(['idle', 'idle']);
        expect(hp - two.hp).toBeGreaterThan(hp / 2);
      } else {
        // The blows still to come land on him as he lies, and the crescent
        // throws him.
        expect(match.winner).toBe('player');
        expect([mine, theirs]).toEqual(['win', 'koLand']);
      }
    },
  );

  // Time runs out in the windup, at the catch, as the five cross and at the
  // crescent.
  it.each([30, 56, 90, 128])(
    'leaves no one frozen with the time out %i ticks in',
    (at) => {
      const { match } = vs();
      match.ticks = 6000 - at;
      match.step(KEYS.comet);
      for (const action of settle(match))
        expect(['idle', 'win', 'lose', 'draw', 'down']).toContain(action);
      expect(match.winner).not.toBeNull();
    },
  );

  it('opens a half-screen shockwave for six ticks excluding the grab victim', () => {
    const { match, two } = fight();
    const ages = [];
    match.step(KEYS.comet, {});
    for (let t = 0; t < 300; t++) {
      match.step({}, {});
      const [burst] = objects(match, 18112);
      if (!burst || burst.age < 0) continue;
      ages.push(burst.age);
      if (burst.age < 6) {
        expect(burst.met).toContain(two);
        expect(burst.box?.w).toBe(320);
        expect(burst.box?.damage).toBe(240);
      } else expect(burst.box).toBeNull();
    }
    expect(ages).toEqual(Array.from({ length: 48 }, (_, i) => i));
  });

  it.each([
    [5, 240],
    [6, 0],
  ])('checks a second enemy entering on shockwave tick %i', (tick, damage) => {
    const { match, one, two } = fight();
    one.x = 1370;
    two.x = 1570;
    run(match, 2);
    const first = match.summon('ryuko', -1)!;
    const late = match.summon('ryuko', -1)!;
    match.cpus.fill(null, 2);
    for (let t = 0; t < 200; t++) {
      const [wave] = objects(match, 18112);
      if (playing(one) === 18091 && one.age === 68) {
        first.x = one.x - 150;
        late.x = one.x - 730;
      }
      if (wave?.age === tick - 1) late.x = wave.x - 350;
      match.step(t ? {} : KEYS.comet, {});
    }
    expect(first.maxHp - first.hp).toBe(240);
    expect(late.maxHp - late.hp).toBe(damage);
    expect(two.maxHp - two.hp).toBe(200);
  });

  it('keeps the shockwave for an enemy who enters after a DELTA who learned COMET turned it aside', () => {
    const { match, one, two } = fight();
    one.x = 1370;
    two.x = 1570;
    run(match, 2);
    const delta = match.summon('delta', -1)!;
    const late = match.summon('ryuko', -1)!;
    match.cpus.fill(null, 2);
    for (let t = 0; t < 200; t++) {
      const [wave] = objects(match, 18112);
      if (playing(one) === 18091 && one.age === 68) {
        delta.x = one.x - 150;
        late.x = one.x - 730;
        delta.memory = {
          slots: [{ who: 'fivetimes', entry: one.entry, count: 2, met: 1 }],
          met: 1,
          burnt: 0,
          recall: 0,
        };
      }
      if (wave?.age === 1) late.x = wave.x - 350;
      match.step(t ? {} : KEYS.comet, {});
    }
    expect(delta.maxHp - delta.hp).toBe(0);
    expect(late.maxHp - late.hp).toBe(240);
  });

  it.each([-1, 1])(
    'hits each bystander five times for 48, sparing allies and distant foes (direction %i)',
    (direction) => {
      const { match, one, two } = fight();
      // Finish near a wall to leave more than half a screen behind the grab.
      one.x = 960 + 410 * direction;
      two.x = one.x + 200 * direction;
      run(match, 2);
      const others = ([-1, -1, 1, -1] as const).map((side) =>
        match.summon('ryuko', side)!,
      );
      match.cpus.fill(null, 2);
      const impacts = others.map(() => [] as number[]);
      for (let t = 0; t < 200; t++) {
        // Bring the crowd in just before the crescent releases its victim.
        if (playing(one) === 18091 && one.age === 68) {
          others.forEach(
            (f, i) => (f.x = one.x + direction * [-465, 145, -130, -730][i]),
          );
        }
        const hp = others.map((f) => f.hp);
        match.step(t ? {} : KEYS.comet, {});
        others.forEach((f, i) => {
          if (f.hp === hp[i]) return;
          expect(hp[i] - f.hp).toBe(48);
          impacts[i].push(t);
          expect(f.struck).toBe(impacts[i].length);
        });
      }
      const beats = [0, 6, 12, 18, 24];
      expect(impacts.map((ticks) => ticks.map((t) => t - ticks[0]))).toEqual([
        beats,
        beats,
        [],
        [],
      ]);
      expect(two.maxHp - two.hp).toBe(200);
      expect(others.map((f) => f.maxHp - f.hp)).toEqual([240, 240, 0, 0]);
    },
  );

  function chaos(still = false) {
    const battle = brChaosBattle('fivetimes', 7);
    const match = Match.story(
      'fivetimes',
      battle,
      0,
      undefined,
      undefined,
      true,
    );
    // An opening CPU command can carry the bystander out of range.
    if (still) for (const cpu of match.cpus) if (cpu) cpu.level = 0;
    while (match.roundTicks <= match.fightTick) match.step();
    const [one] = match.fighters;
    const foes = match.fighters.filter(
      (f, i) => f.present && match.hostile(0, i) && f.hp > 0,
    );
    expect(foes.length).toBeGreaterThan(1);
    one.stock = 3;
    one.x = 600;
    return { match, one, foes };
  }

  it('still hits the other active enemy in B.R. CHAOS when the grab kills', () => {
    const {
      match,
      one,
      foes: [other, victim],
    } = chaos(true);
    victim.hp = 29;
    victim.x = 800;
    other.x = 980;
    const losses: number[] = [];
    for (let t = 0; t < 200; t++) {
      const hp = other.hp;
      match.step(t ? {} : KEYS.comet);
      if (other.hp < hp) {
        expect(victim.hp).toBe(0);
        losses.push(hp - other.hp);
      }
    }
    expect(losses).toEqual([48, 48, 48, 48, 48]);
    expect(playing(one)).toBe('idle');
  });

  // A grab in B.R. CHAOS meets one opponent (rules/grab.ts).
  it('grabs one enemy and recovers after the blast knocks out another', () => {
    const { match, one, foes } = chaos();
    const crowd = () => foes.forEach((f, k) => (f.x = 800 + k * 10));
    crowd();
    let held = 0;
    // The shockwave now KOs ZAKU, adding a pause before recovery.
    for (let t = 0; t < 240; t++) {
      match.step(t ? {} : KEYS.comet);
      if (t < 50) crowd();
      held = Math.max(
        held,
        match.fighters.filter((f) => f.action === 'superHeld').length,
      );
    }
    expect(held).toBe(1);
    expect(foes[1].hp).toBe(0);
    expect(playing(one)).toBe('idle');
  });
});
