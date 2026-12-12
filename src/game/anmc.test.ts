import { describe, expect, it } from 'vitest';
import {
  CHARACTERS,
  desperationOf,
  lifeOf,
  responsesOf,
  twin,
} from './characters';
import {
  animationDuration,
  animationFrame,
  BLACK,
  pushboxes,
} from './animations';
import type { Action, Color } from './animations';
import { drawnColor, exMode, fighterPose } from './matchActors';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import { StandingVM } from './standing';
import { enter } from './testing';

const VELOCITY = (655 / 65536) * 1.5;
const raw = (f: Fighter) => [f.vx / f.facing / VELOCITY, f.vy / VELOCITY];

// ANMC P as player 1, `gap` from a standing Ryuko.
function anmcPlayer(gap = 90) {
  const match = new Match('practice', false, 0, ['anmc', 'ryuko']);
  const [anmc, ryuko] = match.fighters;
  ryuko.x = anmc.x + gap;
  const steps = (input: Input, ticks = 1) => {
    for (let t = 0; t < ticks; t++) match.step(input);
  };
  return { match, anmc, ryuko, steps };
}
const until = (match: Match, done: () => boolean, limit = 3000) => {
  for (let t = 0; t < limit; t++) {
    if (done()) return t;
    match.step();
  }
  throw new Error('never happened');
};
// Queues a victim action as a contact does, entered at the next step, with
// the player's `own` action when it plays its records.
function react(match: Match, f: Fighter, action: Action, own?: number) {
  (
    match as unknown as {
      queue(f: Fighter, a: Action, s: 0, a2: 0, p: 0, o?: number): void;
    }
  ).queue(f, action, 0, 0, 0, own);
  match.step();
}
// The source actions a fighter plays while pressing `input` every sixth tick.
function chain(f: Fighter, steps: (input: Input) => void, input: Input) {
  const seen: unknown[] = [];
  for (let t = 0; t < 400; t++) {
    steps(t % 6 ? {} : input);
    const now = f.action === 'script' ? f.branch : f.action;
    if (seen.at(-1) !== now) seen.push(now);
  }
  return seen;
}

describe('ANMC P (06 ANMC P.PLAYER)', () => {
  it('takes 450 life from his parameter block, desperate at 135', () => {
    expect([lifeOf('anmc'), desperationOf('anmc')]).toEqual([450, 135]);
    const { anmc } = anmcPlayer();
    expect(anmc).toMatchObject({ who: 'anmc', hp: 450, action: 'idle' });
  });

  it("pairs his victim actions with Ryuko's through his 84-entry response table", () => {
    // The loader reads the table's own count (0x403b87); no op 0x17 or
    // 0x14 names the 84th.
    expect(responsesOf('anmc')).toHaveLength(84);
    const twins = CHARACTERS.anmc.twins as Record<string, number>;
    const paired = responsesOf('ryuko').flatMap((ryuko, id) =>
      ryuko in twins ? [[twins[ryuko], responsesOf('anmc')[id]]] : [],
    );
    expect(paired).toHaveLength(73);
    for (const [twin, own] of paired) expect(twin).toBe(own);
  });

  it("reads his own command table, entering each move's source action", () => {
    expect(CHARACTERS.anmc.levels).toMatchObject({
      14: 0, // DASH F
      203: 21, // P1
      242: 31, // to ex
      245: 31, // Fire start
      283: 41, // super ball start
      303: 42, // EN 300 START
    });
    const { anmc, steps } = anmcPlayer();
    steps({}, 2);
    steps({ punch: true });
    expect(anmc).toMatchObject({ action: 'script', branch: 203, age: 0 });
  });

  it('chucks with cHUCK NEW (232), or CHUCK (238) in EX mode (PC 3143)', () => {
    for (const [ex, moves, toss] of [
      [0, [232, 233], 'twist'],
      // CHUCK HIT tosses through response 38 (PC 3265): Fly twis (92), which
      // flies as Chuck Twis side does.
      [100, [238, 239], 'twistSideHit'],
    ] as const) {
      const { anmc, ryuko, steps } = anmcPlayer();
      anmc.variables[0] = ex;
      steps({}, 2);
      const seen = new Set<unknown>();
      for (let t = 0; ryuko.hp === 510 && t < 400; t++) {
        steps(t % 6 ? {} : { throw: true });
        if (anmc.action === 'script') seen.add(anmc.branch);
      }
      expect([...seen]).toEqual(expect.arrayContaining([...moves]));
      expect([ryuko.hp, ryuko.action]).toEqual([485, toss]);
    }
    // Its first three displays' body boxes don't push (kind 2, PC 1097),
    // where Chuck Twis side's do (PC 1857); neither does the spin's (93,
    // PC 1107).
    const push = (action: 'twistSide' | 'twistSideHit') =>
      [0, 5, 6].map((age) => pushboxes(action, age).length > 0);
    expect([push('twistSideHit'), push('twistSide')]).toEqual([
      [false, false, false],
      [true, true, false],
    ]);
  });

  it('kicks through K2 NEW and K3 NEW, or K 2 and K3 in EX mode (PCs 2737, 2838)', () => {
    for (const [ex, moves] of [
      [0, [207, 208, 209, 214]],
      [100, [207, 208, 210, 216]],
    ] as const) {
      const { anmc, steps } = anmcPlayer();
      anmc.variables[0] = ex;
      steps({}, 2);
      expect(chain(anmc, steps, { kick: true }).slice(0, 4)).toEqual(moves);
    }
  });

  it("keeps K 2's last type-3 roll after its fader runs out, until its op 0x23 (0x40d596)", () => {
    const { match, anmc } = anmcPlayer();
    anmc.variables[0] = 100;
    enter(match, anmc, 210);
    // A draw a tick, rolling the tick number: at age 19 it fades from no
    // tint toward (20, 20, 10) for 20 ticks.
    let drawn: [Color, Color] | undefined;
    const draw = (t: number) =>
      (drawn = drawnColor(anmc.color, anmc.fader, t, t, drawn))[1];
    const tint = (p: number) => {
      const r = Math.trunc((100 - p) / 5);
      return { r, g: r, b: Math.trunc((100 - p) / 10) };
    };
    let t = 0;
    for (; !anmc.fader?.left; t++) match.step();
    for (; anmc.fader!.left; t++, match.step())
      expect(draw(t)).toMatchObject(tint(t));
    const [color, last] = [anmc.color, tint(t - 1)];
    for (; anmc.color === color; t++, match.step())
      expect(draw(t)).toMatchObject(last);
    expect([anmc.age, draw(t)]).toEqual([55, anmc.color]);
  });

  it('toggles EX mode with --TYPE CHANGE--: to ex (242) sets variable 0 to 100 for half a stock, TO NOR clears it', () => {
    const { match, anmc } = anmcPlayer();
    anmc.stock = 1;
    enter(match, anmc, 242);
    expect([anmc.variables[0], exMode(anmc), anmc.stock, anmc.power]).toEqual([
      100,
      true,
      0,
      50,
    ]);
    until(match, () => anmc.action === 'idle');
    enter(match, anmc, 242);
    expect([anmc.branch, anmc.variables[0], exMode(anmc)]).toEqual([
      243,
      0,
      false,
    ]);
  });

  it('repeats the end of his idle three times when it rolls (op 0x09, PC 20)', () => {
    const images = (seed: number) => {
      const vm = new StandingVM(CHARACTERS.anmc.idle, seed);
      while (!vm.ended) vm.tick();
      return vm.events.map((e) => e.image);
    };
    // Rand % 3 > 1 (PC 14) jumps to the call of PCs 24–27, which returns to
    // PC 21.
    expect(images(0)).toEqual([
      113,
      114,
      ...Array(3).fill([115, 116, 117]).flat(),
      114,
    ]);
    expect(images(2)).toEqual([113, 114, 115, 116, 117, 114]);
  });

  it('guards in his EX costume while variable 0 is 100 (op 0x1f, PC 1970)', () => {
    const { anmc } = anmcPlayer();
    const image = (action: Action) => {
      Object.assign(anmc, { action, age: 0 });
      return fighterPose(anmc).image;
    };
    expect([image('block'), image('crouchBlock')]).toEqual([133, 134]);
    anmc.variables[0] = 100;
    // EX Gard S St (152) and S Si (156).
    expect([image('block'), image('crouchBlock')]).toEqual([262, 264]);
  });

  it('smokes and slides in time stop sit EX (195, PCs 2566–2567), where time stop sit (190) holds still', () => {
    for (const [ex, vx, smoke] of [
      [0, 0, false],
      [100, -650 + (8 * 393) / 655, true],
    ] as const) {
      const { match, anmc } = anmcPlayer(300);
      anmc.variables[0] = ex;
      react(match, anmc, 'crouchTimeStopGuard');
      const smoked = () => match.effects.some((e) => e.clip === 365);
      while (anmc.age < 8) match.step();
      expect([raw(anmc)[0], smoked()]).toEqual([0, false]);
      match.step();
      expect(anmc).toMatchObject({ action: 'crouchTimeStopGuard', age: 9 });
      expect(raw(anmc)[0]).toBeCloseTo(vx, 9);
      expect(smoked()).toBe(smoke);
    }
  });

  it('takes 5 power and gives 3 in Tatumaki >> (PC 1229), and flies out of HISA Down at −800 (PC 1631)', () => {
    const match = new Match('practice', false, 0, ['ryuko', 'anmc']);
    const [ryuko, anmc] = match.fighters;
    // Its op 0x15 gives to its target, which its first free step finds.
    match.step();
    react(match, anmc, 'tatumakiOut', twin('anmc', 100));
    expect([anmc.power, ryuko.power]).toEqual([5, 3]);
    react(match, anmc, 'launchDown');
    until(match, () => anmc.age === 9);
    expect(raw(anmc)[0]).toBeCloseTo(-800, 6);
  });

  it('enters EX mode with down held as his Vs. intro checks it (PC 363)', () => {
    expect(animationDuration('34+3', 'anmc')).toBe(200);
    const match = new Match('cpu', true, 0, ['anmc', 'zoma']);
    const anmc = match.fighters[0];
    const { x } = anmc;
    // 開始時 BR's 50-tick display comes first, as KGT 13's global 14 keeps it
    // (PC 348).
    for (let t = 0; t < 252; t++) match.step({ crouch: t >= 200 });
    // Round 1 (35) has no op 0x01: he stands where he starts.
    expect([anmc.action, anmc.x, exMode(anmc)]).toEqual(['idle', x, true]);
  });

  it('wins with DEMO STAND (30), then holds image 324 (PCs 571–582)', () => {
    expect(
      [0, 15, 41, 48, 56, 64, 72, 500].map(
        (age) => animationFrame('win', age, 'anmc').image,
      ),
    ).toEqual([113, 114, 122, 163, 322, 323, 324, 324]);
    expect(BLACK.anmc.opaque.image).toBe(1009);
  });

  it('rolls rand() % 6 > 2 in his DST toss, Chuck Twis (131), to skip its sound (PC 1719)', () => {
    // Ryuko's DST tosses him at her throw's age 65; seeds 0 and 5 jump past
    // his sound 19 (PC 1720) to 131 + 12, the others cue it. Either way he
    // shows PC 1721 for 3 ticks, then spins in 132 (PCs 1734–1735).
    const tossed = (seed: number) => {
      const match = new Match('practice', false, seed, ['ryuko', 'anmc']);
      const [ryuko, anmc] = match.fighters;
      [ryuko.x, anmc.x, anmc.facing] = [550, 660, -1];
      for (let t = 0; anmc.action !== 'dstToss'; t++)
        match.step(t < 9 ? { throw: true } : {});
      const sounds = match.sounds.filter((s) => s.owner === 1);
      const pcs = [];
      for (let t = 0; t < 12; t++, match.step()) pcs.push(fighterPose(anmc).pc);
      return { branch: anmc.branch, sounds: sounds.map((s) => s.index), pcs };
    };
    const pcs = [
      1721, 1721, 1721, 1734, 1734, 1734, 1734, 1735, 1735, 1735, 1735, 1734,
    ];
    expect(tossed(0)).toEqual({
      branch: '131+12',
      sounds: [],
      pcs,
    });
    expect(tossed(1)).toEqual({
      branch: null,
      sounds: [19],
      pcs,
    });
  });

  it('plays his own CPU table in Vs. CPU', () => {
    const match = new Match('cpu', false, 0, ['ryuko', 'anmc']);
    const anmc = match.fighters[1];
    const entered = new Set<unknown>();
    // Fire start, fly move and cpu DJ (375), which has no key.
    const wanted = [245, 268, 375];
    for (let t = 0; t < 8000 && !wanted.every((b) => entered.has(b)); t++) {
      match.step({});
      if (anmc.action === 'script') entered.add(anmc.branch);
    }
    expect([...entered]).toEqual(expect.arrayContaining(wanted));
  });
});
