import { describe, expect, it } from 'vitest';
import { CHARACTERS, lampOf, lifeOf, swapsOf } from '../characters';
import type { Who } from '../characters';
import { LIFE } from '../matchWorld';
import { Match } from '../match';
import type { Input } from '../matchTypes';
import type { Battle, Step } from '../story';
import { knockOut, playing } from '../testing';
import { colorSwap, readout } from './index';
import { clockRead, lampState } from './clock';

// HPA-1356: the three-minute clock (rules/clock.ts), played through the one
// fighter with a lamp, SHUWA (art/shuwa/game/spec.json `lamp`): 3 minutes of
// 400 ticks, the minutes gone read in his variable 10, ten each.
const MINUTE = 400;
const LAMP = 10;

// `who` on the left facing RYUKO `gap` away, three stocks, in practice.
function duel(gap = 300, who: Who = 'shuwa') {
  const match = new Match('practice', false, 3, [who, 'ryuko']);
  const [f, other] = match.fighters;
  other.x = f.x + gap * f.facing;
  f.stock = 3;
  const step = (mine: Input = {}, theirs: Input = {}) =>
    match.step(mine, theirs);
  const idle = (ticks: number) => {
    for (let t = 0; t < ticks; t++) step();
  };
  return { match, f, other, step, idle };
}
// Presses `input` for one tick, then waits `after` ticks: what the press
// entered, the tick after it.
function press(
  { f, step }: ReturnType<typeof duel>,
  input: Input,
  after = 120,
) {
  step(input);
  const entered = playing(f);
  for (let t = 0; t < after; t++) step();
  return entered;
}
const ring = { axe: true };
// ULTRA SLASH's ring flies about 190 ticks; a press waits it out.
const RING_OUT = 200;

describe('the three-minute clock (HPA-1356)', () => {
  it('stands full and still from the round start until a skill', () => {
    const duelled = duel();
    const { match, f, idle } = duelled;
    idle(3 * MINUTE + 50);
    expect([f.clock, clockRead(match, f, LAMP)]).toEqual([null, 0]);
    expect(readout(match, f)?.pips).toEqual(['lit', 'lit', 'lit']);
    expect(colorSwap(match, f)).toBeUndefined();
    // Basics and movement leave it still.
    press(duelled, { punch: true });
    press(duelled, { hitUp: true });
    expect(f.clock).toBeNull();
  });

  it('starts on the first skill, then runs in real time: a lamp a minute', () => {
    const duelled = duel();
    const { match, f, step } = duelled;
    // The tick's clock runs before its press: it starts at 0.
    expect(press(duelled, ring, 0)).toBe(226);
    expect(f.clock).toBe(0);
    // Each lamp goes dark as its minute passes, the one furthest from his
    // face first; whatever he does, the clock keeps running.
    const changes: [unknown, string][] = [];
    let shown = '';
    for (let t = 1; t <= 3 * MINUTE + 10; t++) {
      step(t % 97 === 0 ? { punch: true } : {});
      const now = (readout(match, f)?.pips ?? [])
        .map((pip) => (pip === 'red' ? 'lit' : pip))
        .join(' ');
      if (now !== shown) changes.push([f.clock, (shown = now)]);
    }
    expect(changes).toEqual([
      [1, 'lit lit lit'],
      [MINUTE, 'lit lit dark'],
      [2 * MINUTE, 'lit dark dark'],
      [3 * MINUTE, 'dark dark dark'],
    ]);
    expect(f.clock).toBe(3 * MINUTE);
  });

  it('reads the minutes gone to his scripts: 0, 10, 20 (red), 30 (dark)', () => {
    const { match, f, step } = duel();
    for (const [clock, value, state] of [
      [0, 0, 'lit'],
      [MINUTE, 10, 'lit'],
      [2 * MINUTE, 20, 'red'],
      [3 * MINUTE - 2, 20, 'red'],
      [3 * MINUTE, 30, 'dark'],
    ] as const) {
      f.clock = clock;
      step();
      expect([clockRead(match, f, LAMP), lampState(match, f)]).toEqual([
        value,
        state,
      ]);
    }
  });

  it('reads only his lamp variable, and only for a fighter with a lamp', () => {
    const { match, f, other } = duel();
    expect(clockRead(match, f, LAMP + 1)).toBeUndefined();
    expect(clockRead(match, other, LAMP)).toBeUndefined();
  });

  // A life change earlier in the tick counts at the read: practice's Low HP
  // drops him under the line in the tick of the press, so the dark lamp
  // reads red and ULTRA SLASH plays.
  it('reads red at once when Low HP drops him under the line in the tick of the press', () => {
    const { match, f, step } = duel(900);
    f.clock = 3 * MINUTE;
    step();
    expect(lampState(match, f)).toBe('dark');
    match.practice.lowHealth = true;
    step(ring);
    expect([playing(f), lampState(match, f)]).toEqual([226, 'red']);
  });

  it('costs nothing while it runs: every press plays the skill', () => {
    const duelled = duel(900);
    const entered = [0, 1, 2, 3].map(() => press(duelled, ring, RING_OUT));
    expect(entered).toEqual([226, 226, 226, 226]);
    expect(duelled.f.clock).toBeLessThan(3 * MINUTE);
  });

  it.each([
    ['ULTRA SLASH', ring, 226],
    ['SPECIUM RAY', { getterBeam: true }, 264],
    ['THREE MINUTES', { megaBeam: true }, 292],
    ['GIANT STEP', { musashi: true }, 14347],
    ['SHUWATCH', { drill: true }, 11278],
    ['ULTRA CATCH', { iori: true }, 16010],
  ] as const)(
    'casts %s with the usual stock cost even when dark',
    (_name, input, action) => {
      const lit = duel();
      expect(press(lit, input, 0)).toBe(action);
      const dark = duel();
      dark.f.clock = 3 * MINUTE;
      dark.step();
      expect([press(dark, input, 0), dark.f.stock]).toEqual([
        action,
        lit.f.stock,
      ]);
    },
  );

  it.each([
    ['GIANT STEP', { musashi: true }, 250, 80],
    ['SPECIUM RAY', { getterBeam: true }, 300, 80],
    ['ULTRA SLASH', ring, 300, 25],
    ['ULTRA CATCH', { iori: true }, 180, 32],
    ['punch', { punch: true }, 100, 10],
  ] as const)(
    'deals the dark-lamp damage for %s',
    (_name, input, gap, damage) => {
      const dark = duel(gap);
      dark.f.clock = 3 * MINUTE;
      dark.step();
      press(dark, input, 600);
      expect(LIFE - dark.other.hp).toBe(damage);
      expect(dark.f.clock).toBe(3 * MINUTE);
    },
  );

  it('still refuses an unpaid super while dark', () => {
    const dark = duel();
    dark.f.clock = 3 * MINUTE;
    dark.f.stock = 0;
    dark.step();
    expect(press(dark, { getterBeam: true })).toBe(251);
    expect(dark.f.clock).toBe(3 * MINUTE);
  });

  it('keeps basic attacks, Hit Up and Chuck working on a dark lamp', () => {
    for (const [input, action] of [
      [{ punch: true }, 178],
      [{ kick: true }, 186],
      [{ hitUp: true }, 200],
      [{ throw: true }, 196],
    ] as const) {
      const dark = duel(80);
      dark.f.clock = 3 * MINUTE;
      dark.step();
      expect(press(dark, input, 0)).toBe(action);
    }
  });

  it('is relit full and still by RECHARGE, which resets a running clock', () => {
    for (const clock of [3 * MINUTE, 500]) {
      const duelled = duel();
      const { match, f } = duelled;
      f.clock = clock;
      expect(press(duelled, { ex: true })).toBe(13229);
      expect([f.clock, clockRead(match, f, LAMP)]).toEqual([null, 0]);
      expect(readout(match, f)?.pips).toEqual(['lit', 'lit', 'lit']);
    }
  });

  it('casts both air skills while dark without recharging', () => {
    for (const input of [{ drill: true }, { getterBeam: true }]) {
      const { f, step } = duel(600);
      f.clock = 3 * MINUTE;
      const path: unknown[] = [];
      for (let t = 0; t < 200; t++) {
        step(t < 2 ? { jump: true } : t === 25 ? input : {});
        if (path.at(-1) !== playing(f)) path.push(playing(f));
      }
      expect(path).toContain('drill' in input ? 11280 : 263);
      expect(path).not.toContain(13229);
      expect(f.clock).toBe(3 * MINUTE);
    }
  });

  it('can be hit out of RECHARGE before the refill', () => {
    const { f, step } = duel(80);
    f.clock = 3 * MINUTE;
    const path: unknown[] = [];
    for (let t = 0; t < 120; t++) {
      step({ ex: t === 2 }, { punch: t === 20 });
      if (path.at(-1) !== playing(f)) path.push(playing(f));
    }
    expect(path).toEqual(['idle', 13229, 'hit', 'idle']);
    expect([lifeOf('shuwa') - f.hp, f.clock]).toEqual([10, 3 * MINUTE]);
  });

  it("is not started by a press that doesn't begin a skill", () => {
    // RECHARGE itself, a super without the stock (SPECIUM RAY's 251), and a
    // second ULTRA SLASH while the first ring still flies (the stand, 225).
    const recharge = duel();
    press(recharge, { ex: true });
    expect(recharge.f.clock).toBeNull();
    const broke = duel();
    broke.f.stock = 0;
    expect(press(broke, { getterBeam: true }, 0)).toBe(251);
    expect(broke.f.clock).toBeNull();
    const busy = duel(900);
    for (let t = 0; t < 10 || playing(busy.f) !== 'idle'; t++)
      busy.step(t === 0 ? ring : {});
    busy.f.clock = null;
    expect(press(busy, ring, 0)).toBe(225);
    expect(busy.f.clock).toBeNull();
  });

  it('gives a minute back for a landed Chuck, never past full', () => {
    for (const clock of [3 * MINUTE, MINUTE + 100, 100, null]) {
      const { f, other, step } = duel(80);
      f.clock = clock;
      // Where the Chuck lands (197), the clock before and after.
      let landed: [number | null, number | null] | undefined;
      for (let t = 0; t < 250; t++) {
        const before = f.clock;
        step({ throw: t === 0 });
        if (playing(f) === 197 && !landed) landed = [before, f.clock];
      }
      expect(LIFE - other.hp).toBe(30);
      const [before, now] = landed!;
      // That tick's clock ran first, then the Chuck gave a minute back.
      expect(now).toBe(
        before === null
          ? null
          : Math.max(0, Math.min(3 * MINUTE, before + 1) - MINUTE),
      );
      // A dark lamp relights red.
      if (clock === 3 * MINUTE) expect(now).toBe(2 * MINUTE);
    }
  });

  it('blinks the last minute red every 250 ms, beeping as each red begins', () => {
    const { match, f, step } = duel();
    f.clock = 2 * MINUTE;
    const swaps: unknown[] = [];
    const pips: string[] = [];
    let beeps = 0;
    for (let t = 0; t < 100; t++) {
      swaps.push(colorSwap(match, f));
      pips.push(readout(match, f)!.pips!.join(' '));
      step();
      beeps += match.sounds.filter((s) => s.owner === 0).length;
    }
    expect(swaps.filter((s) => s === 'red')).toHaveLength(50);
    expect(swaps.filter((s) => s === undefined)).toHaveLength(50);
    expect(swaps.slice(1).filter((s, t) => s !== swaps[t])).toHaveLength(3);
    expect(new Set(pips)).toEqual(new Set(['red dark dark', 'lit dark dark']));
    // The HUD lamp turns with the chest.
    expect(pips.map((p) => p.startsWith('red'))).toEqual(
      swaps.map((s) => s === 'red'),
    );
    expect(beeps).toBe(2);
    expect(lampOf('shuwa')?.beep).toBeDefined();
  });

  it('beeps for a low-life ally, and goes quiet once a blow knocks him out', () => {
    // TOPPA's story brawl (step 58) seats SHUWA as the CPU ally. A knocked-out
    // ally stays present, only downed, and his life of 0 reads red.
    const brawl = (CHARACTERS.toppa.scenario as readonly Step[])[58] as Battle;
    const match = Match.story('toppa', brawl, 3);
    const ally = match.fighters.find((f) => f.who === 'shuwa')!;
    const owner = match.fighters.indexOf(ally);
    const beep = lampOf('shuwa')!.beep;
    const beeps = (ticks: number) => {
      let heard = 0;
      for (let t = 0; t < ticks; t++) {
        // Set before the step, so the first tick already reads red whatever
        // tick the count starts on.
        match.fighters[0].hp = match.fighters[0].maxHp;
        if (!ally.downed) ally.hp = 144;
        match.step();
        heard += match.sounds.filter(
          (s) => s.owner === owner && s.index === beep,
        ).length;
      }
      return heard;
    };
    while (!ally.present || match.roundTicks - match.fightTick < 30)
      match.step();
    // Four of the 200 ticks are multiples of 50.
    expect(beeps(200)).toBe(4);
    knockOut(match, ally, match.fighters[1]);
    expect([ally.present, ally.downed, ally.hp]).toEqual([true, true, 0]);
    expect(beeps(200)).toBe(0);
  });

  it('shows his chest lamp dark once the clock is out', () => {
    const { match, f, step } = duel();
    f.clock = 3 * MINUTE;
    step();
    expect([colorSwap(match, f), readout(match, f)?.pips]).toEqual([
      'dark',
      ['dark', 'dark', 'dark'],
    ]);
    // The swaps his spec asks for: his chest lamp's blues to reds or darks.
    expect(swapsOf('shuwa')?.colors).toEqual({
      red: [
        [0x68c8f8, 0xf88088],
        [0x1870d8, 0xe82028],
        [0x102868, 0xa81018],
      ],
      dark: [
        [0x68c8f8, 0x565e6c],
        [0x1870d8, 0x3c424e],
        [0x102868, 0x20242c],
      ],
    });
    // His drawings and the grafted moves', not RYUKO's effects he shows.
    expect(swapsOf('shuwa')!.images).toEqual(
      expect.arrayContaining([1, 467, 11293, 13117, 20031, 20032]),
    );
    expect(swapsOf('shuwa')!.images).not.toContain(308);
  });

  it('hits harder in the red minute: SPECIUM by 30%, SPECIUM RAY in its stronger form', () => {
    // SPECIUM's shot (233) strikes for 30, 39 while red; SPECIUM RAY and its
    // air form take their low-life forms (278, 280).
    const specium = (clock: number | null) => {
      const { f, other, step } = duel(250);
      f.clock = clock;
      const motion = [{ crouch: true }, { right: true }, { right: true }];
      for (let t = 0; t < 140; t++)
        step(t < 6 ? motion[t >> 1] : t === 6 ? { punch: true } : {});
      return LIFE - other.hp;
    };
    expect([
      specium(null),
      specium(MINUTE),
      specium(2 * MINUTE),
      specium(3 * MINUTE),
    ]).toEqual([30, 30, 39, 24]);
    for (const [clock, action] of [
      [MINUTE, 264],
      [2 * MINUTE, 278],
    ] as const) {
      const lit = duel(200);
      lit.f.clock = clock;
      lit.step();
      expect(press(lit, { getterBeam: true }, 0)).toBe(action);
    }
    const air = duel(200);
    air.f.clock = 2 * MINUTE;
    for (let t = 0; t < 20; t++) air.step({ jump: t === 0 });
    air.step({ getterBeam: true });
    expect(playing(air.f)).toBe(280);
  });

  it('stays red and never goes dark at 30% life or less', () => {
    const duelled = duel(900);
    const { match, f } = duelled;
    f.hp = 144;
    f.clock = 3 * MINUTE;
    duelled.step();
    expect([lampState(match, f), clockRead(match, f, LAMP)]).toEqual([
      'red',
      20,
    ]);
    expect(new Set(readout(match, f)?.pips)).toEqual(
      new Set([colorSwap(match, f) === 'red' ? 'red' : 'lit']),
    );
    // Every skill plays, and SPECIUM RAY takes its stronger form.
    expect([0, 1, 2].map(() => press(duelled, ring, RING_OUT))).toEqual([
      226, 226, 226,
    ]);
    expect(press(duel(200), { getterBeam: true }, 0)).toBe(264);
    const low = duel(200);
    low.f.hp = 144;
    expect(press(low, { getterBeam: true }, 0)).toBe(278);
    // One life above the line, the dark lamp stays dark as he casts.
    const above = duel();
    above.f.hp = 145;
    above.f.clock = 3 * MINUTE;
    above.step();
    expect(press(above, ring, 0)).toBe(226);
    expect(lampState(above.match, above.f)).toBe('dark');
  });

  it('starts every round full and still', () => {
    const match = new Match('cpu', true, 1, ['shuwa', 'ryuko']);
    while (match.roundTicks <= match.fightTick) match.step();
    match.fighters[0].clock = 3 * MINUTE;
    match.fighters[1].hp = 0;
    for (let t = 0; t < 5000 && match.round === 1; t++) match.step();
    // Each round seats new fighters (nextRound).
    expect(match.round).toBe(2);
    expect(match.fighters[0]).toMatchObject({ who: 'shuwa', clock: null });
  });

  it('shows nothing for a fighter without a lamp', () => {
    const { match, f, step } = duel(300, 'ryuko');
    step(ring);
    expect(f.hp).toBe(lifeOf('ryuko'));
    expect([
      lampOf('ryuko'),
      swapsOf('ryuko'),
      lampState(match, f),
      readout(match, f)?.pips,
      colorSwap(match, f),
      f.clock,
    ]).toEqual([undefined, undefined, undefined, undefined, undefined, null]);
  });
});
