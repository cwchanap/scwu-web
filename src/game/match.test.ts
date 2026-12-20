import { describe, expect, it, vi } from 'vitest';
import { addPower, afterimageColor, exMode, fighterPose } from './matchActors';
import {
  FIGHTER_MARGIN,
  FixedClock,
  stepShake,
  LIFE,
  WIDTH,
} from './matchWorld';
import { firstStrike } from './matchReactions';
import { Match } from './match';
import type { Effect, Fighter, Input } from './matchTypes';
import type { AchievementFact } from '../achievements/rules';
import type { DummyBehavior } from './dummy';
import { CpuVM } from './cpu';
import type { CpuEntry } from './cpu';
import { FIGHT_TICK, ROUND_END_TICKS, roundEndTick } from './hud';
import { DEFAULT_CHEATS } from './cheats';
import type { CheatOptions } from './cheats';
import {
  brAnotherStages,
  brLongBattle,
  bossBrAnotherStages,
} from './br-another';
import { scenarioOf } from './story';
import { ROSTER } from './select';
import type { Battle, Slot } from './story';
import {
  animationDuration,
  animationFrame,
  exported,
  hurtboxes,
  NORMAL_COLOR,
  RESPONSE_EFFECTS,
  script,
} from './animations';
import { rand } from './standing';
import {
  ART_SCALE,
  CHARACTERS,
  desperationOf,
  lifeOf,
  STAGES,
  twin,
  twinOf,
} from './characters';
import { lifeAmountOf } from './life';
import type { Original, Stage, Who } from './characters';
import { AUTHORED_SETTINGS, authoredOf } from './authored';
import { STAGE_CATALOG } from './stages';
import {
  base,
  brIntro,
  enter,
  fightObjects,
  named,
  objects,
  playing,
  pose,
  RYUKO,
  spawn,
  strike,
} from './testing';

function ticks(
  match: Match,
  count: number,
  input: Input = {},
  opponent: Input = {},
) {
  for (let i = 0; i < count; i++) match.step(input, opponent);
}

// Steps a falling fighter until it lands: the motion pass (0x40f910) takes
// it to the floor a tick before the step that lands it (0x411810).
function land(
  match: Match,
  f: Fighter,
  input: Input = {},
  opponent: Input = {},
) {
  for (let tick = 0; tick < 300 && f.y < 0; tick++) match.step(input, opponent);
  match.step(input, opponent);
}

// Steps an ending until its result shows.
function untilResult(match: Match) {
  for (let tick = 0; tick < 2000 && !match.resultReady; tick++)
    match.step({}, {});
  expect(match.resultReady).toBe(true);
}

// Air Drill's contact branches: each spin's hit and guard handlers (209 +
// 12/23, 209 + 42/43, 210 and 211 + 12/13), which shake on image 136.
const DRILL_CONTACT = /^(209\+(12|23|42|43)|21[01]\+1[23])$/;
// A side's axes (227), flying or breaking into their impact (230).
const axes = (match: Match, owner?: number) =>
  match.effects.filter(
    (e) =>
      [RYUKO.axe, RYUKO.axeHit].includes(base(e.clip) as 227 | 230) &&
      (owner === undefined || e.owner === owner),
  );
// The response hit effects 0x40f567 spawns at contact.
const HIT_EFFECTS = new Set(RESPONSE_EFFECTS.filter(Boolean));
const hitEffects = (match: Match) =>
  match.effects.filter((e) => HIT_EFFECTS.has(e.clip as number));
// An object (op 0x04) of fighter `owner`, as the effect pass keeps them.
const object = (
  clip: Effect['clip'],
  owner: number,
  fields: Partial<Effect> = {},
): Effect => ({
  clip,
  who: 'ryuko',
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  ax: 0,
  gravity: 0,
  facing: 1,
  age: 0,
  z: 0x51,
  owner,
  slot: 0,
  index: 2,
  screen: false,
  follow: null,
  box: null,
  boxes: [],
  responses: [],
  connected: false,
  hitStop: 0,
  color: NORMAL_COLOR,
  trail: null,
  locals: {},
  ...fields,
});

describe('Hit Up launcher', () => {
  it.each([1, -1] as const)(
    'steps forward, pauses, launches and recovers facing %i',
    (facing) => {
      const match = new Match();
      const [attacker, target] = match.fighters;
      attacker.x = facing === 1 ? 440 : 1100;
      target.x = attacker.x + facing * 220;
      const startX = attacker.x;
      ticks(match, 8, { hitUp: true });
      expect((attacker.x - startX) * facing).toBeCloseTo(120.084, 3);
      ticks(match, 7);
      expect(attacker.age).toBe(14);
      expect(target.hp).toBe(LIFE);
      match.step();
      // The contact queues the launch and Hit Up's hit handler, which the
      // fighters' next steps enter (0x412327).
      match.step();
      expect(attacker).toMatchObject({
        action: 'script',
        branch: RYUKO.hitUpRecover,
        age: 0,
        hitStop: 33,
      });
      // Hit Up's box (PC 2824) deals 15.
      expect(target).toMatchObject({
        action: 'launchUp',
        hitStop: 10,
        hp: LIFE - 15,
      });
      const contactX = target.x;
      ticks(match, 34, {}, { jump: true, punch: true });
      expect(target).toMatchObject({ age: 24, y: 0, x: contactX });
      match.step();
      expect(target.age).toBe(25);
      expect(target.y).toBeCloseTo(-24.946, 3);
      expect((target.x - contactX) * facing).toBeCloseTo(2.39868, 4);
      const seen = new Set<string>();
      let apex = 0;
      for (let tick = 0; tick < 210; tick++) {
        seen.add(target.action);
        apex = Math.min(apex, target.y);
        match.step({}, { punch: true });
      }
      // Sum 47 source integration steps: -47*v + g*47*48/2.
      expect(apex).toBeCloseTo(-589.056, 3);
      expect(seen).toEqual(new Set(['launchUp', 'knockdown', 'getUp', 'idle']));
      expect(target).toMatchObject({ y: 0, vx: 0, vy: 0, hp: LIFE - 15 });
      expect(attacker.hits).toBe(1);
      expect(match.cameraY).toBe(0);
    },
  );

  it.each([2, 16, 40])(
    'chases on up held from tick %i through the check at recovery age 5 (PC 2837)',
    (jumpTick) => {
      const match = new Match();
      const [attacker] = match.fighters;
      attacker.x = 440;
      for (let tick = 0; tick < 110; tick++) {
        match.step({ hitUp: tick === 0, jump: tick >= jumpTick }, {});
        if (playing(attacker) === RYUKO.hitUpJump) break;
      }
      expect(attacker).toMatchObject({
        action: 'script',
        branch: RYUKO.hitUpJump,
        age: 0,
        y: 0,
      });
      ticks(match, 7, { jump: true });
      expect(attacker.y).toBe(0);
      match.step({ jump: true });
      expect(attacker.y).toBeCloseTo(-22.5596, 4);
      expect(attacker.vx).toBeCloseTo(4.79736, 4);
      ticks(match, 10, { jump: true });
      expect(playing(attacker)).toBe(RYUKO.hitUpJump);
    },
  );

  // Contact at tick 15 queues 201, which enters at tick 16 and stops 33
  // ticks, so it reaches age 5 at tick 54.
  it.each([
    [34, false],
    [35, true],
    [54, true],
    [55, false],
  ] as const)(
    'reads one tick of up at tick %i against the 20-tick window: %s',
    (tick, chased) => {
      const match = new Match();
      const [attacker] = match.fighters;
      attacker.x = 440;
      const actions = new Set<unknown>();
      for (let t = 0; t < 120; t++) {
        match.step({ hitUp: t === 0, jump: t === tick }, {});
        actions.add(playing(attacker));
      }
      expect(actions.has(RYUKO.hitUpJump)).toBe(chased);
    },
  );

  it('lets the chase connect aerial attacks and keeps the flight in view', () => {
    const match = new Match();
    match.fighters[0].x = 440;
    let highestCamera = 0;
    for (let tick = 0; tick < 260; tick++) {
      match.step(
        { hitUp: tick === 0, jump: tick === 40, kick: tick === 70 },
        {},
      );
      highestCamera = Math.min(highestCamera, match.cameraY);
      expect(match.cameraY).toBeGreaterThanOrEqual(-720);
      expect(match.cameraY).toBeLessThanOrEqual(0);
    }
    // Hit Up's 15, then two of the air kick's 4s (ages 23 and 31): its
    // first strikes (ages 15–18) pass under the target.
    expect(match.fighters[0]).toMatchObject({ hits: 3, damage: 15 + 2 * 4 });
    expect(match.fighters[1].hp).toBe(LIFE - 15 - 2 * 4);
    expect(highestCamera).toBeLessThan(-300);
    expect(match.cameraY).toBe(0);
    expect(match.fighters.every((f) => f.y === 0)).toBe(true);
  });

  it('uses the shorter hold and outward launch against an airborne target', () => {
    const match = new Match();
    match.fighters[0].x = 440;
    for (let tick = 0; tick < 17; tick++)
      match.step({ hitUp: tick === 0 }, { jump: tick === 6 });
    const [attacker, target] = match.fighters;
    expect(attacker.hitStop).toBe(13);
    expect(target).toMatchObject({ action: 'launchAway', hitStop: 13 });
    expect(target.y).toBeLessThan(0);
    const contactY = target.y;
    ticks(match, 18);
    expect(target).toMatchObject({ age: 5, y: contactY, vx: 0, vy: 0 });
    match.step();
    expect(target.age).toBe(6);
    expect(target.y - contactY).toBeCloseTo(-17.4804, 4);
    expect(target.vx).toBeCloseTo(8.99506, 4);
    ticks(match, 180);
    expect(target).toMatchObject({ action: 'idle', y: 0 });
  });

  it.each(['block', 'miss', 'late'] as const)(
    'does not chase on %s or repeat held Hit Up',
    (outcome) => {
      const match = new Match();
      if (outcome !== 'miss') match.fighters[0].x = 440;
      const actions = new Set<unknown>();
      for (let tick = 0; tick < 250; tick++) {
        match.step(
          { hitUp: true, jump: tick >= (outcome === 'late' ? 73 : 16) },
          { guard: outcome === 'block' },
        );
        actions.add(playing(match.fighters[0]));
        // The guard reaction, struck (priority 79), steps before Ryuko (81)
        // and stops him before his own step counts it down.
        if (tick === 16 && outcome === 'block') {
          expect(match.fighters[0]).toMatchObject({
            action: 'script',
            branch: RYUKO.hitUp,
            hitStop: 9,
          });
          expect(match.fighters[1]).toMatchObject({
            action: 'blockHeavy',
            hitStop: 10,
          });
        }
      }
      expect(actions.has(RYUKO.hitUpJump)).toBe(false);
      expect(match.fighters[0].action).toBe('idle');
      expect(match.fighters[1].hp).toBe(outcome === 'late' ? LIFE - 15 : LIFE);
    },
  );

  it('takes the hit when interrupted, trade or not', () => {
    for (const trade of [false, true]) {
      const match = new Match();
      match.fighters[0].x = 440;
      for (let tick = 0; tick < 17; tick++)
        match.step(
          { hitUp: tick === 0, jump: tick === 2 },
          { punch: tick === (trade ? 8 : 7) },
        );
      expect(match.fighters[0].action).toBe('hit');
      // The punching victim's body box takes 120% of Hit Up's 15.
      expect(match.fighters[1].hp).toBe(trade ? LIFE - 18 : LIFE);
      ticks(match, 250);
      expect(match.fighters[0].action).toBe('idle');
    }
  });

  it("trades away punch 1's hit branch to a box without damage (0x410023)", () => {
    for (const trade of [false, true]) {
      const match = new Match('practice', false, 0, ['ryuko', 'feng']);
      const [f, target] = match.fighters;
      target.x = f.x + 120;
      // FENG's Evil IORI P3 box (164, −48) ±(78, 47), responses 0 and no
      // damage, finds Ryuko from age 19, the tick punch 1 lands at 11.
      enter(match, target, 252);
      const lead = trade ? 11 : 10;
      for (let tick = 0; tick <= lead + 8; tick++)
        match.step({ punch: tick === lead });
      expect(playing(f)).toBe(trade ? RYUKO.punch : RYUKO.punchHit);
      expect([f.hp, target.hp]).toEqual([LIFE, 458]);
    }
  });

  it("runs the lose action 59's records as a KO enters (PCs 584–589)", () => {
    const match = new Match();
    const [f, target] = match.fighters;
    target.x = f.x + 120;
    target.hp = 1;
    target.variables[14] = 100;
    const beam = object(398, 1, { slot: 7 });
    match.effects.push(beam);
    match.step({ punch: true });
    while (target.action !== 'down') match.step();
    // It deletes objects 7–9 and clears variable 14, the darkening.
    expect(match.effects).not.toContain(beam);
    expect(target.variables[14]).toBe(0);
  });

  it('sets variable 3 to 50 entering KO Normal, then 100 in a story (PCs 596–598)', () => {
    const set = [0, 10].map((story) => {
      const match = new Match();
      const [f, target] = match.fighters;
      target.x = f.x + 120;
      target.hp = 1;
      match.globals[3] = story;
      match.step({ punch: true });
      while (target.action !== 'down') match.step();
      return target.variables[3];
    });
    // Outside a story the test of global 3 for 0 (PC 597) jumps past 100.
    expect(set).toEqual([50, 100]);
  });

  it("relaunches a KO'd fighter struck again through KO NORMAL 2nd (61)", () => {
    const match = new Match();
    const [player, target] = match.fighters;
    player.x = 840;
    target.x = 960;
    target.hp = 6;
    ticks(match, 8, { punch: true });
    while (target.age < 20) match.step();
    expect(target).toMatchObject({ action: 'down', hp: 0 });
    const stops = player.hitStop;
    // A DST missile (218, box y −21, PC 3164) on KO Normal's body box (PC
    // 619: y −100 ± 34). It sets its box as it next steps (PC 3164), before
    // it moves.
    match.effects.push(
      object(RYUKO.dstMissile, 0, {
        x: target.x,
        y: target.y + (21 - 100) * 1.5,
        slot: -1,
      }),
    );
    // The contact queues 61, which the target's next step enters.
    ticks(match, 2);
    expect(target).toMatchObject({ action: 'koAgain', age: 0, hp: 0 });
    // No stop: the lose action replaces the missile's reaction (0x40e84b),
    // and 61 has neither PC 607's ten ticks nor PC 611's hold. No second
    // flash either.
    expect(player.hitStop).toBe(stops);
    expect(match.effects.filter((e) => e.clip === '59+9')).toEqual([]);
    while (target.age < 6) match.step();
    // PC 631 launches again at raw −500/−1520 and gravity 90.
    expect(target.vy).toBeCloseTo(
      -1520 * (655 / 65536) * 1.5 + 90 * (393 / 65536) * 1.5,
      6,
    );
    while (target.action === 'koAgain') match.step();
    expect(target).toMatchObject({ action: 'koLand', y: 0 });
  });

  it('keeps KO and timeout on their own ending paths', () => {
    const ko = new Match();
    ko.fighters[0].x = 440;
    // 60% of Hit Up's 15 at desperation life.
    ko.fighters[1].hp = 9;
    ticks(ko, 17, { hitUp: true });
    expect(ko.fighters[1].action).toBe('down');
    ticks(ko, ROUND_END_TICKS);
    expect(ko.fighters[1]).toMatchObject({ action: 'koLand', y: 0 });

    for (const endTick of [16, 55, 90]) {
      const match = new Match('cpu');
      match.fighters[0].x = 440;
      for (let tick = 0; tick < endTick; tick++)
        match.step({ hitUp: tick === 0, jump: tick === 16 }, {});
      match.ticks = 5999;
      // The time-up, then state 300 and the result state (0x408f68).
      ticks(match, 3);
      expect(match.winner).toBe('player');
      untilResult(match);
      expect(match.fighters[0]).toMatchObject({ action: 'win', y: 0 });
      // A timeout gives the loser result 3, the draw action (0x409444).
      expect(match.fighters[1]).toMatchObject({ action: 'draw', y: 0 });
    }
  });
});

describe('recovered neutral and round animations', () => {
  it('keeps op 0x23 colour through action changes until a clip resets it', () => {
    const match = new Match();
    const [attacker, target] = match.fighters;
    attacker.x = 600;
    target.x = 750;
    const tint = { mode: 2, r: -10, g: 20, b: 0, fade: 0 };
    target.color = tint;
    match.step({ iori: true });
    ticks(match, 30);
    // 0x410cf0 leaves +0x44–0x54; hit 75 sets no colour.
    expect(target).toMatchObject({ action: 'hitHeavy', color: tint });
    while (target.action !== 'idle') match.step();
    // Action 1 resets it at PC 11, before its first display.
    expect(target.color).toEqual(NORMAL_COLOR);
  });

  it('turns a standing fighter for ten ticks, then walks, and lets attacks interrupt', () => {
    const match = new Match();
    const [f, other] = match.fighters;
    other.x = f.x - 200;
    match.step({ right: true });
    expect(f).toMatchObject({ action: 'turn', facing: -1, age: 0 });
    const x = f.x;
    ticks(match, animationDuration('turn') - 1, { right: true });
    expect(f).toMatchObject({ action: 'turn', x });
    match.step({ right: true });
    expect(f.action).toBe('backwalk');
    expect(f.x).toBeGreaterThan(x);
    other.x = f.x + 200;
    match.step();
    expect(f).toMatchObject({ action: 'turn', facing: 1 });
    match.step({ punch: true });
    expect(playing(f)).toBe(RYUKO.punch);
  });

  it('uses the crouching turn while crouched and stays down afterwards', () => {
    const match = new Match();
    const [f, other] = match.fighters;
    ticks(match, 10, { crouch: true });
    expect(f.action).toBe('crouch');
    other.x = f.x - 200;
    match.step({ crouch: true });
    expect(f).toMatchObject({ action: 'crouchTurn', facing: -1 });
    expect(animationFrame('crouchTurn', 0)).toMatchObject({
      image: 25,
      flip_x: true,
    });
    ticks(match, animationDuration('crouchTurn'), { crouch: true });
    expect(f.action).toBe('crouch');
  });

  it('does not turn in the air, and turns after landing on the far side', () => {
    const match = new Match();
    const [f, other] = match.fighters;
    match.step({ jump: true });
    ticks(match, 10);
    other.x = f.x - 200;
    match.step();
    expect(f).toMatchObject({ action: 'jump', facing: -1 });
    for (let i = 0; i < 200 && f.action !== 'land'; i++) match.step();
    ticks(match, animationDuration('land'));
    expect(f.action).toBe('idle');
  });

  it.each([1, -1] as const)(
    'sweeps a standing target into the action 79 pop and knockdown facing %i',
    (facing) => {
      const match = new Match();
      const [attacker, target] = match.fighters;
      attacker.x = facing === 1 ? 440 : 1100;
      attacker.facing = facing;
      target.x = attacker.x + facing * 150;
      target.facing = facing === 1 ? -1 : 1;
      ticks(match, 20, { crouch: true, kick: true });
      expect(target).toMatchObject({
        action: 'sweep',
        hitStop: 13,
        hp: LIFE - 30,
      });
      // The victim steps first (79 to 81), so Ryuko's step has spent one.
      expect(attacker.hitStop).toBe(12);
      const startX = target.x;
      ticks(match, 13 + 6);
      expect(target).toMatchObject({ action: 'sweep', age: 6 });
      let apex = 0;
      const seen = new Set<string>();
      for (let tick = 0; tick < 200; tick++) {
        seen.add(target.action);
        apex = Math.min(apex, target.y);
        match.step();
      }
      // Raw −300/−1020 with gravity 90: 18 rising steps and 37 in the air,
      // then the knockdown's 10 at raw −200 (146, PC 1985).
      expect(apex).toBeCloseTo(-136.8148, 3);
      expect((target.x - startX) * facing).toBeCloseTo(
        (37 * 300 + 10 * 200) * (655 / 65536) * 1.5,
        3,
      );
      expect(seen).toEqual(new Set(['sweep', 'knockdown', 'getUp', 'idle']));
    },
  );

  it('walks both fighters in for the recovered intro, then waits for SHOW TIME', () => {
    const match = new Match('cpu', true);
    const [player, cpu] = match.fighters;
    expect(animationDuration('32+3')).toBe(199);
    expect(
      [0, 50, 70, 120, 152, 162, 167, 172, 198].map(
        (age) => animationFrame('32+3', age).image,
      ),
    ).toEqual([353, 356, 358, 359, 295, 364, 365, 295, 295]);
    // 開始時 (30) shows its blank display a tick, then enters 開始時 BR,
    // whose display (image 353 for 49 ticks) KGT 13's global 14 of 10
    // keeps (PC 323) before + 3.
    expect(animationDuration(32)).toBe(49 + 199);
    expect(match.fighters.map((f) => f.action)).toEqual(['script', 'script']);
    ticks(match, 1 + 49);
    expect(player).toMatchObject({ branch: 32, x: 390 * 1.5 });
    ticks(match, 51, { punch: true, right: true });
    // From 390 and 890 source pixels (0x408ac3), each raw 200 for 50 ticks.
    const walk = 50 * 200 * (655 / 65536) * 1.5;
    expect(player.x).toBeCloseTo(390 * 1.5 + walk, 3);
    expect(cpu.x).toBeCloseTo(890 * 1.5 - walk, 3);
    ticks(match, 148, { punch: true });
    expect(player).toMatchObject({ action: 'script', x: player.x });
    expect(match).toMatchObject({ ticks: 0, seconds: 60 });
    match.step({ punch: true });
    expect(match.fighters.map((f) => f.action)).toEqual(['idle', 'idle']);
    // Round phase 0 lasts until the fight lettering: no commands or clock.
    ticks(match, FIGHT_TICK - 251, { punch: true });
    expect(player.action).toBe('idle');
    expect(match).toMatchObject({ roundTicks: FIGHT_TICK - 1, ticks: 0 });
    // The round controller sets phase 1 after the players' steps.
    match.step({ punch: true });
    expect(player.action).toBe('idle');
    expect(match).toMatchObject({ roundTicks: FIGHT_TICK, ticks: 0 });
    match.step({ punch: true });
    expect(player.action).toBe('idle');
    expect(match.ticks).toBe(1);
    match.step({});
    match.step({ punch: true });
    expect(playing(player)).toBe(RYUKO.punch);
  });

  it('runs the hit test and the push before FIGHT (0x404d8b)', () => {
    // Ryuko's Br. intro runs out into idle beside REAR's at tick 250, their
    // push boxes overlapping, and they push apart in the following ticks.
    const match = new Match('cpu', true, 0, ['ryuko', 'rear']);
    const [ryuko, rear] = match.fighters;
    while (match.roundTicks < 249) match.step();
    expect([ryuko.x, rear.x].map((x) => x.toFixed(2))).toEqual([
      '734.92',
      '795.15',
    ]);
    while (match.roundTicks < 260) match.step();
    expect([ryuko.x, rear.x].map((x) => x.toFixed(2))).toEqual([
      '710.92',
      '819.15',
    ]);
    // RARIO's 開始時 object (34) meets the marker (39) of ZENKA's 開始時
    // yowai, which the select screen's global 1 takes, and its hit handler
    // (35) sets his variable 15 to 100.
    const vs = new Match('cpu', true, 0, ['rario', 'zenka'], 'court', true);
    while (vs.roundTicks < FIGHT_TICK) vs.step();
    expect(vs.fighters[0].variables[15]).toBe(100);
  });

  it("rolls each win's op 0x20 at its record, playing the branch taken from there", () => {
    // Player 1 wins at once; per seed, the branch it shows after each tick.
    const win = (who: Who, seed: number, ticks: number) => {
      const match = new Match('practice', false, seed, [who, 'ryuko']);
      const [f, ryuko] = match.fighters;
      ryuko.hp = 0;
      ryuko.action = 'koLand';
      match.winner = 'player';
      const seen: [unknown, number, number][] = [];
      for (let t = 0; t < ticks; t++) {
        match.step();
        seen.push([f.branch, f.age, f.y / 1.5]);
      }
      return seen;
    };
    const VELOCITY = 655 / 65536;
    // GON's 勝ち rolls rand % 4 > 2 into RANDOM WIN (68) first (PC 693).
    expect([0, 2].map((seed) => win('gon', seed, 1)[0][0])).toEqual([null, 68]);
    // In EX mode its Stand DEMO's test (PC 335) plays Stand DEMO 2 (32) in
    // its place, 83 ticks, back into RANDOM WIN.
    const gon = new Match('practice', false, 2, ['gon', 'ryuko']);
    gon.fighters[0].variables[0] = 100;
    gon.fighters[1].hp = 0;
    gon.fighters[1].action = 'koLand';
    gon.winner = 'player';
    const random: unknown[] = [];
    for (let t = 0; t < 84; t++) {
      gon.step();
      random.push([gon.fighters[0].branch, fighterPose(gon.fighters[0]).image]);
    }
    expect([random[0], random[82], random[83]]).toEqual([
      [32, 734],
      [32, 733],
      [68, 619],
    ]);
    // TTRO's rand % 3 > 1 (PC 537) 95 ticks in enters WIN 2 (58), which
    // floats him up at raw −200 (PC 547).
    const ttro = win('ttro', 0, 105);
    expect(ttro[94][0]).toBe(null);
    expect(ttro[95].slice(0, 2)).toEqual([58, 0]);
    expect(ttro[104][2]).toBeCloseTo(-10 * 200 * VELOCITY, 6);
    // Z-MEGA's rand % 6 > 1 (PC 618) enters Random win1 (53), which calls
    // DEMO stand once (PC 499) and hops at raw −500 under gravity 40 (PC
    // 506), landing into its handler, 53 + 4 (PC 505), which hops again.
    const zmega = win('zmega', 0, 200);
    expect(zmega[0][0]).toBe(53);
    expect(zmega[130][2]).toBe(0);
    // Each step adds the gravity before it moves.
    expect(zmega[131][2]).toBeCloseTo((-500 * 655 + 40 * 393) / 65536, 6);
    const landed = zmega.findIndex(([branch]) => branch === '53+4');
    expect(zmega[landed]).toEqual(['53+4', 0, 0]);
    expect(zmega[landed + 11][2]).toBeLessThan(0);
    // YINAN's rand % 6 > 3 rolls into Win 2 (82) or Win 3 (90) (PCs
    // 906–907); in EX mode each then tests variable 0 at 125 ticks, into
    // Win 1 EX (81, PC 909), 83 + 10 (PC 957) or 90 + 13 (PC 1048). Each
    // first calls Demo Stand (36), whose test (PC 543) plays her EX stance
    // (35) in its place, 125 ticks, returning into the call.
    const ex = { null: 81, 82: '83+10', 90: '90+13' };
    const stances: unknown[] = [];
    const yinan = [0, 1, 2, 3, 4, 5].map((seed) => {
      const match = new Match('practice', false, seed, ['yinan', 'ryuko']);
      const [f, ryuko] = match.fighters;
      f.variables[0] = 100;
      ryuko.hp = 0;
      ryuko.action = 'koLand';
      match.winner = 'player';
      match.step();
      const rolled = (f.resume?.clip ?? f.branch) as keyof typeof ex;
      stances.push(fighterPose(f).image);
      for (let t = 0; t < 125; t++) match.step();
      return [rolled, f.branch];
    });
    expect(new Set(stances)).toEqual(new Set([4636]));
    expect(yinan.map(([rolled]) => rolled)).toEqual(
      expect.arrayContaining([null, 82]),
    );
    for (const [rolled, branch] of yinan)
      expect(branch).toBe(ex[rolled as keyof typeof ex]);
    // Z-MEGA's 勝ち tests variable 0 for 100 before its roll (PC 617), into
    // Win2 (66), which jumps back into 勝ち + 9 115 ticks on (PC 634).
    const match = new Match('practice', false, 0, ['zmega', 'ryuko']);
    const [z, ryuko] = match.fighters;
    z.variables[0] = 100;
    ryuko.hp = 0;
    ryuko.action = 'koLand';
    match.winner = 'player';
    const shin: unknown[] = [];
    for (let t = 0; t < 117; t++) {
      match.step();
      shin.push(z.branch);
    }
    expect([shin[0], shin[114], shin[115], shin[116]]).toEqual([
      66,
      66,
      '65+9',
      '65+9',
    ]);
  });

  it("plays each draw's own op 0x01s, landing handler and tests", () => {
    // Both draw at once; player 1's branch, x and height after each tick.
    const draw = (who: Who, ticks: number, ex = false) => {
      const match = new Match('practice', false, 0, [who, 'ryuko']);
      const f = match.fighters[0];
      if (ex) f.variables[0] = 100;
      match.winner = 'draw';
      const seen: [unknown, number, number][] = [];
      for (let t = 0; t < ticks; t++) {
        match.step();
        seen.push([f.branch, f.x / 1.5, f.y / 1.5]);
      }
      return seen;
    };
    const VELOCITY = 655 / 65536;
    const ACCELERATION = 393 / 65536;
    // ERUS hops at raw −1200 under gravity 40 124 ticks in (PC 701), hangs
    // from 134 (PC 703), falls at gravity 50 from 150 (PC 707) and lands
    // into her handler, 67 + 18 (PC 706).
    const erus = draw('erus', 180);
    const hang = -12000 * VELOCITY + 55 * 40 * ACCELERATION;
    expect(erus[123][2]).toBe(0);
    expect(erus[133][2]).toBeCloseTo(hang, 6);
    expect(erus[149][2]).toBeCloseTo(hang, 6);
    expect(erus[150][2]).toBeCloseTo(hang + 50 * ACCELERATION, 6);
    expect([erus[176][0], erus[177][0], erus[177][2]]).toEqual([
      null,
      '67+18',
      0,
    ]);
    // ZIRO steps back at raw −200 for eight ticks (PCs 944, 946), AMIRO
    // forward at raw 500 for five (PCs 738, 740).
    const ziro = draw('ziro', 110);
    expect(ziro[103][1] - ziro[95][1]).toBeCloseTo(-1600 * VELOCITY, 6);
    expect(ziro[109][1]).toBe(ziro[103][1]);
    const amiro = draw('amiro', 95);
    expect(amiro[87][1] - amiro[82][1]).toBeCloseTo(2500 * VELOCITY, 6);
    expect(amiro[94][1]).toBe(amiro[87][1]);
    // In EX mode YINAN's draw tests variable 0 for 100 at 125 ticks into
    // Stop (97, PC 1163), which jumps back to the draw + 14 (PC 1157).
    const yinan = draw('yinan', 226, true);
    expect([yinan[124][0], yinan[125][0], yinan[225][0]]).toEqual([
      null,
      97,
      '98+14',
    ]);
    expect(draw('yinan', 126)[125][0]).toBe(null);
  });

  it("charges two stocks through each 開始時 BR's OP super Charge", () => {
    // It takes 300 power, borrowing stocks down to none, then adds 2 a
    // tick a hundred times (Ryuko's PCs 418, 423).
    const charged = (
      [
        'ryuko',
        'zoma',
        'kiki',
        'chung',
        'amiro',
        'anmc',
        'giant',
        'suneo',
        'yo',
        'sin',
      ] as const
    ).map((who) => {
      const match = new Match('cpu', true, 0, [who, 'training']);
      while (match.roundTicks < FIGHT_TICK) match.step();
      return [who, match.fighters[0].stock, match.fighters[0].power];
    });
    expect(charged.filter(([, stock, power]) => stock !== 2 || power)).toEqual(
      [],
    );
  });

  describe('Vs. CPU match', () => {
    // Play the round to SHOW TIME, then KO a side (both for a double KO),
    // which the result state credits two ticks after the fight state sees
    // it (0x408ec7, 0x408f68, 0x409444).
    const ko = (match: Match, losers: number[], winnerHp = LIFE) => {
      while (match.roundTicks < FIGHT_TICK) match.step();
      match.fighters.forEach(
        (f, i) => (f.hp = losers.includes(i) ? 0 : winnerHp),
      );
      for (let tick = 0; tick < 3; tick++) match.step();
    };

    it('sets up the next round after the result waits, keeping stock and power (0x411f2d)', () => {
      const match = new Match('cpu', true);
      ko(match, [1], 500);
      expect(match).toMatchObject({
        winner: 'player',
        wins: [1, 0],
        roundEnd: 651,
      });
      ticks(match, 651 + 50);
      expect(match.round).toBe(1);
      const { stock, power } = match.fighters[1];
      Object.assign(match.fighters[0], {
        stock: 2,
        power: 40,
        variables: { 0: 10 },
      });
      match.step();
      expect(match).toMatchObject({
        round: 2,
        roundTicks: 0,
        ticks: 0,
        winner: null,
      });
      expect(match.effects).toEqual([]);
      expect(
        match.fighters.map((f) => [
          f.action,
          f.hp,
          f.stock,
          f.power,
          exMode(f),
        ]),
      ).toEqual([
        ['script', LIFE, 2, 40, false],
        ['script', LIFE, stock, power, false],
      ]);
    });

    it('seats a local VS’s second human from its own word, never the CPU (HPA-1219)', () => {
      const local = () =>
        new Match(
          'cpu',
          false,
          0,
          ['ryuko', 'ryuko'],
          'court',
          true,
          null,
          undefined,
          undefined,
          undefined,
          true,
        );
      // No second word is that human's neutral, not ai(): the same ticks as
      // an explicit {}.
      const omitted = local();
      const neutral = local();
      for (let i = 0; i < 40; i++) {
        omitted.step({ punch: true });
        neutral.step({ punch: true }, {});
      }
      expect(omitted.fighters.map((f) => f.x)).toEqual(
        neutral.fighters.map((f) => f.x),
      );
      expect(omitted.fighters.map(playing)).toEqual(
        neutral.fighters.map(playing),
      );
      // Only its own word moves the second seat.
      const match = local();
      match.step({});
      match.step({ punch: true });
      expect(playing(match.fighters[0])).toBe(RYUKO.punch);
      expect(match.fighters[1].action).toBe('idle');
      match.step({}, { punch: true });
      expect(playing(match.fighters[1])).toBe(RYUKO.punch);
      // The same match without versus hands the idle seat to its CPU.
      const cpu = new Match('cpu', false, 0, ['ryuko', 'ryuko'], 'court', true);
      for (let i = 0; i < 40; i++) cpu.step({ punch: true });
      expect(cpu.fighters[1].x).not.toBe(neutral.fighters[1].x);
    });

    it('credits a double KO to both and ends the match at three wins (state 902)', () => {
      const match = new Match('cpu', true);
      ko(match, [1]);
      // PERFECT (27) adds a tick.
      expect(match.roundEnd).toBe(652);
      ticks(match, 652 + 51);
      ko(match, [0, 1]);
      expect(match).toMatchObject({
        winner: 'draw',
        wins: [2, 1],
        roundEnd: 301,
      });
      ticks(match, 301 + 51);
      ko(match, [1]);
      expect(match).toMatchObject({
        round: 3,
        wins: [3, 1],
        matchOver: true,
        matchWinner: 'player',
      });
      // A PERFECT again, then the transition, as between rounds.
      ticks(match, 652 + 50);
      expect(match.resultReady).toBe(false);
      match.step();
      expect(match.resultReady).toBe(true);
      expect(match.round).toBe(3);
    });
  });
});

describe('KO Down life checks', () => {
  it("carries each player's own life test at its source age (op 0x11, HP ≥ 1), ZAKU's and PAC-HELO's testing variable 11", () => {
    // 43 source life tests: every player's KO down but ZAKU's and
    // PAC-HELO's checks op 0x11 (HP ≥ 1) once at its own tick — at 60
    // for most, AMIRO's at 62, DoraEmon's at 61 and again at 62,
    // ASTROMAN's at 130, RARIO's at 66 and TRAINING's at the landing
    // itself (0) — each jumping to its own get-up unless its op 0x1f of
    // global 15 finds the round over (Ryuko's PC 645), a test TRAINING's
    // KO down has none of.
    const expected: Record<Original, [number, number][]> = {
      ryuko: [[60, 145]],
      zoma: [[60, 145]],
      kiki: [[60, 145]],
      chung: [[60, 148]],
      amiro: [[62, 149]],
      anmc: [[60, 146]],
      giant: [[60, 151]],
      suneo: [[60, 156]],
      yo: [[60, 147]],
      sin: [[60, 150]],
      lizard: [[60, 147]],
      kay: [[60, 150]],
      dido: [[60, 151]],
      sakuya: [[60, 164]],
      alex: [[60, 154]],
      sou: [[60, 155]],
      hiso: [[60, 153]],
      erus: [[60, 153]],
      feng: [[60, 161]],
      sean: [[60, 151]],
      gon: [[60, 159]],
      kate: [[60, 152]],
      remu: [[60, 155]],
      rear: [[60, 149]],
      gigi: [[60, 149]],
      sww: [[60, 148]],
      ogi: [[60, 152]],
      ziro: [[60, 161]],
      masa: [[60, 190]],
      times: [[60, 187]],
      zenka: [[60, 166]],
      zmega: [[60, 157]],
      alpha: [[60, 182]],
      shinz: [[60, 159]],
      zaku: [],
      pachelo: [],
      golf: [[60, 131]],
      asura: [[60, 130]],
      ttro: [[60, 145]],
      astroman: [[130, 143]],
      yinan: [[60, 179]],
      aya: [[60, 175]],
      dora: [
        [61, 167],
        [62, 167],
      ],
      rario: [[66, 27]],
      training: [[0, 113]],
    };
    for (const who of Object.keys(CHARACTERS) as Who[]) {
      // An authored fighter's is its donor's (export_authored, styleOf).
      const style = authoredOf(who)?.donor ?? (who as Original);
      const { events } = script(twin(who, 62), who);
      const life = events.filter((e) => e.op === 'life');
      expect(
        life.map((e) => (e.op === 'life' ? [e.t, e.target] : null)),
        who,
      ).toEqual(expected[style]);
      for (const e of life)
        expect(e).toMatchObject({ below: false, value: 1, offset: 0 });
      // All but TRAINING's keep the round-over test of global 15 at the
      // check's own tick, jumping into their KO down past it.
      const roundOver = events.filter(
        (e) => e.op === 'test' && e.selector === 0x8f,
      );
      expect(
        roundOver.map((e) => (e.op === 'test' ? e.t : -1)),
        who,
      ).toEqual(style === 'training' ? [] : expected[style].map(([t]) => t));
      for (const e of roundOver)
        expect(e).toMatchObject({
          value: style === 'ryuko' ? 99 : 100,
          action: twin(who, 62),
        });
      // Each target is the fighter's own exported action: its get-up
      // (Down Get up's twin), TRAINING's its knockdown and RARIO's its
      // own 27, which no Ryuko action twins.
      for (const [, target] of expected[style]) {
        expect(exported(target, who), `${who}:${target}`).toBe(true);
        expect(twinOf(who, target), `${who}:${target}`).toBe(
          style === 'training' ? 146 : style === 'rario' ? undefined : 145,
        );
      }
    }
    // ZAKU's and PAC-HELO's instead test variable 11 for their B.R.
    // scripts (PCs 535, 545): at 2 into KO Down BR (62) at once, at 1
    // once the 2000-tick pose has run (+ 10), and lie on at 0.
    for (const who of ['zaku', 'pachelo'] as const)
      expect(
        script(twin(who, 62), who).events.filter((e) => e.op === 'test'),
        who,
      ).toMatchObject([
        { t: 0, selector: 0x4b, compare: 1, value: 2, action: 62, offset: 0 },
        {
          t: 2010,
          selector: 0x4b,
          compare: 1,
          value: 1,
          action: 62,
          offset: 10,
        },
      ]);
  });

  it('wakes a lying fighter at restored life only before the result (authored gate, HPA-973)', () => {
    // The recovered check: a fighter in koLand with any life gets up at
    // its KO down's own tick, which in a story a slot's KO bonus can
    // reach (team.test.ts).
    const risen = new Match('cpu', false, 0, ['ryuko', 'zoma']);
    const [ryuko] = risen.fighters;
    ryuko.hp = 100;
    ryuko.action = 'koLand';
    const actions = new Set<Fighter['action']>();
    for (let t = 0; t < 80; t++) {
      risen.step();
      actions.add(ryuko.action);
    }
    expect(actions.has('getUp')).toBe(true);
    // At 0 life the same check never passes: it lies on.
    const flat = new Match('cpu', false, 0, ['ryuko', 'zoma']);
    const [down] = flat.fighters;
    down.hp = 0;
    down.action = 'koLand';
    for (let t = 0; t < 80; t++) flat.step();
    expect(down.action).toBe('koLand');
    // And none wakes once the result is picked or set, or under global
    // 15 — a stacked check: Ryuko's own round-over test and the late
    // latch share the keeping here, so each authored blocker is isolated
    // on TRAINING's and ZIRO's landings in team.test.ts instead.
    for (const end of ['picking', 'winner', 'global 15'] as const) {
      const match = new Match('cpu', false, 0, ['ryuko', 'zoma']);
      const [f] = match.fighters;
      f.hp = 100;
      f.action = 'koLand';
      if (end === 'picking')
        (match as unknown as { picking: { winner: null } }).picking = {
          winner: null,
        };
      else if (end === 'winner') match.winner = 'player';
      else match.globals[15] = 100;
      for (let t = 0; t < 80; t++) match.step();
      expect(f.action, end).toBe('koLand');
    }
  });
});

// Authored (HPA-1251): on a B.R. route a KO stands — no scripted or bonus
// gain raises a downed fighter, and the native revival branches stay shut.
describe('strict B.R. no-revive (authored, HPA-1251)', () => {
  // A forced KO queues the same lose action a hit's KO does; golf's 101 is
  // his own scripted self-gain (+31).
  const knockOut = (match: Match, f: Fighter) => {
    f.hp = 0;
    (match as unknown as { knockOut(f: Fighter): void }).knockOut(f);
  };
  const zeroBattle = (scenarioOf('golf')[1] as Battle) ?? null;

  it('blocks a scripted gain on a downed B.R. fighter, and only there', () => {
    const battle = zeroBattle!;
    // On the route, standing golf still heals; downed golf does not.
    const br = Match.story('golf', battle, 0, undefined, undefined, true);
    expect(br.br).toBe(true);
    const [golf] = br.fighters;
    while (br.roundTicks <= br.fightTick) br.step();
    golf.hp = 100;
    enter(br, golf, 101);
    br.step();
    expect(golf.hp).toBe(131);
    knockOut(br, golf);
    for (let t = 0; t < 30; t++) br.step();
    expect([golf.hp, golf.downed]).toEqual([0, true]);
    enter(br, golf, 101);
    br.step();
    expect(golf.hp).toBe(0);
    // Off the route the same downed fighter takes the same gain.
    const plain = Match.story('golf', battle);
    const [him] = plain.fighters;
    while (plain.roundTicks <= plain.fightTick) plain.step();
    knockOut(plain, him);
    for (let t = 0; t < 30; t++) plain.step();
    enter(plain, him, 101);
    plain.step();
    expect(him.hp).toBe(31);
  });

  it('leaves an ordinary knockdown on a B.R. route to recover', () => {
    const br = Match.story('golf', zeroBattle!, 0, undefined, undefined, true);
    const [, pachelo] = br.fighters;
    pose(br, pachelo, 'knockdown', 0);
    let up = false;
    for (let t = 0; t < 200 && !up; t++) {
      br.step();
      up = pachelo.action === 'getUp';
    }
    expect(up).toBe(true);
  });

  it('pays the KO bonus to the winner while the fallen stays down', () => {
    // golf's stage seats ZAKU with the slot's own 1P award (flags 0x80,
    // life 50): the KO still pays golf on the route, and ZAKU lies on.
    const br = Match.story('golf', zeroBattle!, 0, undefined, undefined, true);
    const [golf, zaku] = br.fighters;
    for (const [i, vm] of br.cpus.entries()) if (i) vm!.input = () => ({});
    while (br.roundTicks <= br.fightTick) br.step();
    golf.hp = 100;
    zaku.hp = 0;
    zaku.caught = golf;
    knockOut(br, zaku);
    for (let t = 0; t < 60; t++) br.step();
    expect(golf.hp).toBe(
      Math.min(golf.maxHp, 100 + lifeAmountOf(50, golf.maxHp, lifeOf('golf'))),
    );
    expect([zaku.hp, zaku.downed]).toEqual([0, true]);
  });

  it('keeps a later same-tick contact from queueing a reaction over the KO (authored, HPA-1251)', () => {
    // Boss B.R. LONG: ZENKA against all 32 regular fighters, RYUKO's
    // seat among them so her DST missiles fly as her objects.
    const br = Match.story(
      'zenka',
      brLongBattle('zenka'),
      0,
      undefined,
      undefined,
      true,
    );
    br.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      lowHpLine: 1,
    });
    for (const [i, vm] of br.cpus.entries()) if (i) vm!.input = () => ({});
    while (br.roundTicks <= br.fightTick) br.step();
    const ryuko = br.fighters.find((f) => f.who === 'ryuko')!;
    const victim = br.fighters[0];
    const erus = br.fighters.find((f) => f.who === 'erus')!;
    victim.x = ryuko.x + 200;
    // A missile over the idle body and ERUS's zero-damage object meet in
    // the same tick. The missile (ZENKA at 22, above the 1% line's 4) takes
    // its full 22 and KOs; the object's contact takes nothing — it must
    // leave the queued KO alone rather than raise a 0-HP zombie into a
    // reaction.
    victim.hp = 22;
    spawn(br, br.fighters.indexOf(ryuko), RYUKO.dstMissile, {
      x: victim.x,
      y: victim.y,
    });
    spawn(br, br.fighters.indexOf(erus), 243, {
      x: victim.x,
      y: victim.y,
    });
    br.step();
    expect([erus.hits, erus.damage]).toEqual([1, 0]);
    expect(victim.pending).toMatchObject({ action: 'down' });
    for (let t = 0; t < 600; t++) br.step();
    expect([victim.hp, victim.downed]).toEqual([0, true]);
    expect(playing(victim)).toBe('koLand');
  });

  it('keeps a same-tick object meet from queueing the victim’s hit handler over the KO (authored, HPA-1251)', () => {
    // Ordinary B.R. LONG: the 1P's punch KOs an enemy whose own box meets
    // an object body the same tick. The 0x40f36a hit-handler queue — which
    // the two-missile test can't reach, its strikers being objects — must
    // leave the pending KO alone too.
    const br = Match.story(
      'ryuko',
      brLongBattle('ryuko'),
      0,
      undefined,
      undefined,
      true,
    );
    for (const [i, vm] of br.cpus.entries())
      if (i) {
        vm!.input = () => ({});
        vm!.guards = () => false;
      }
    while (br.roundTicks <= br.fightTick) br.step();
    const [ryuko] = br.fighters;
    const victim = br.fighters.find(
      (f, i) => i > 0 && f.who !== 'zmega' && f.shown,
    )!;
    victim.x =
      ryuko.x + firstStrike('ryuko', RYUKO.punch, victim.who).reach - 20;
    victim.hp = 1;
    // Hit stop holds the victim's action (and its handler) through the KO
    // tick: its wide box meets the axe's body wherever the thrown axe
    // opens it, while the axe itself — spawned high and to the side — is
    // no contact (an object's would count as a later striker and cover
    // the pass again).
    victim.hitStop = 10;
    victim.box = { x: 0, y: 0, w: 2000, h: 2000, damage: 0, kind: 0 };
    victim.onHit = RYUKO.punch;
    spawn(br, 0, RYUKO.axe, { x: victim.x + 300, y: victim.y - 300 });
    strike(br, ryuko, RYUKO.punch);
    br.step();
    expect(victim.pending).toMatchObject({ action: 'down' });
    for (let t = 0; t < 600; t++) br.step();
    expect([victim.hp, victim.downed]).toEqual([0, true]);
    expect(playing(victim)).toBe('koLand');
  });

  it('keeps a wall handler from replacing a B.R. KO queued earlier that tick (authored, HPA-1251)', () => {
    const br = Match.story(
      'ryuko',
      brLongBattle('ryuko'),
      0,
      undefined,
      undefined,
      true,
    );
    for (const [i, vm] of br.cpus.entries()) if (i) vm!.input = () => ({});
    while (br.roundTicks <= br.fightTick) br.step();
    const victim = br.fighters.find(
      (f, i) => i > 0 && f.who !== 'zmega' && f.shown,
    )!;
    // Op 0x15 empties life inside the victim's step, before the same step's
    // motion pass settles its script into the wall.
    victim.hp = 1;
    const internals = br as unknown as {
      runEvent(
        f: Fighter,
        self: number,
        event: {
          op: 'power';
          selfLife: number;
          selfPower: number;
          otherLife: number;
          otherPower: number;
          t: number;
        },
      ): void;
      settle(f: Fighter, walled?: boolean): void;
    };
    internals.runEvent(victim, br.fighters.indexOf(victim), {
      op: 'power',
      selfLife: -1,
      selfPower: 0,
      otherLife: 0,
      otherPower: 0,
      t: 0,
    });
    expect(victim.pending).toMatchObject({ action: 'down' });
    Object.assign(victim, {
      action: 'script',
      branch: RYUKO.punch,
      onWall: 95,
    });
    internals.settle(victim, true);
    expect(victim.pending).toMatchObject({ action: 'down' });
    for (let t = 0; t < 600; t++) br.step();
    expect([victim.hp, victim.downed]).toEqual([0, true]);
    expect(playing(victim)).toBe('koLand');
  });

  it('keeps a nonlethal GON MISS on its B.R. launch (control)', () => {
    const br = Match.story(
      'ryuko',
      brLongBattle('ryuko'),
      0,
      undefined,
      undefined,
      true,
    );
    for (const [i, vm] of br.cpus.entries()) if (i) vm!.input = () => ({});
    while (br.roundTicks <= br.fightTick) br.step();
    const victim = br.fighters.find(
      (f, i) => i > 0 && f.who !== 'zmega' && f.shown,
    )!;
    victim.hp = victim.maxHp;
    pose(br, victim, 'gonMiss', animationDuration('gonMiss', victim.who) - 1);
    br.step();
    expect(victim).toMatchObject({
      action: 'launchAway',
      hp: victim.maxHp - 40,
    });
  });

  it('settles a lethal GON MISS as the B.R. KO (authored, HPA-1251)', () => {
    const br = Match.story(
      'ryuko',
      brLongBattle('ryuko'),
      0,
      undefined,
      undefined,
      true,
    );
    for (const [i, vm] of br.cpus.entries()) if (i) vm!.input = () => ({});
    while (br.roundTicks <= br.fightTick) br.step();
    const victim = br.fighters.find(
      (f, i) => i > 0 && f.who !== 'zmega' && f.shown,
    )!;
    victim.hp = 1;
    pose(br, victim, 'gonMiss', animationDuration('gonMiss', victim.who) - 1);
    expect(() => br.step()).not.toThrow();
    expect([victim.hp, victim.downed]).toEqual([0, true]);
    expect(victim.pending).toMatchObject({ action: 'down' });
    for (let t = 0; t < 600; t++) br.step();
    expect(playing(victim)).toBe('koLand');
  });

  it('keeps a clash handler from replacing a B.R. KO queued earlier that tick (authored, HPA-1251)', () => {
    const br = Match.story(
      'ryuko',
      brLongBattle('ryuko'),
      0,
      undefined,
      undefined,
      true,
    );
    for (const [i, vm] of br.cpus.entries()) if (i) vm!.input = () => ({});
    while (br.roundTicks <= br.fightTick) br.step();
    const [ryuko] = br.fighters;
    const victim = br.fighters.find(
      (f, i) => i > 0 && f.who !== 'zmega' && f.shown,
    )!;
    victim.x = ryuko.x;
    knockOut(br, victim);
    victim.onClash = 167;
    ryuko.box = { x: 0, y: 0, w: 100, h: 100, damage: 1, kind: 0 };
    victim.box = { x: 0, y: 0, w: 100, h: 100, damage: 0, kind: 0 };
    (br as unknown as { clashBoxes(): void }).clashBoxes();
    expect(victim.pending).toMatchObject({ action: 'down' });
    expect(victim.onClash).toBe(0);
    expect(ryuko.box).toBeNull();
    expect(victim.box).toBeNull();
    for (let t = 0; t < 600; t++) br.step();
    expect([victim.hp, victim.downed]).toEqual([0, true]);
    expect(playing(victim)).toBe('koLand');
  });

  it('rejects Musashi’s apply/hold records on an entered B.R. KO (authored, HPA-1251)', () => {
    const br = Match.story(
      'ryuko',
      brLongBattle('ryuko'),
      0,
      undefined,
      undefined,
      true,
    );
    for (const [i, vm] of br.cpus.entries()) if (i) vm!.input = () => ({});
    while (br.roundTicks <= br.fightTick) br.step();
    const [ryuko] = br.fighters;
    const victim = br.fighters.find(
      (f, i) => i > 0 && f.present && (f.enemies & 1) !== 0,
    )!;
    victim.caught = ryuko;
    ryuko.caught = victim;
    knockOut(br, victim);
    for (let t = 0; t < 600; t++) br.step();
    expect(playing(victim)).toBe('koLand');
    expect(ryuko.caught).toBe(victim);
    ryuko.x = 1000;
    ryuko.y = 0;
    ryuko.facing = 1;
    victim.x = 1200;
    victim.y = 0;
    victim.facing = -1;
    victim.hitStop = 0;
    const z = victim.z;
    enter(br, ryuko, RYUKO.musashiHit);
    const box = { x: -10000, y: -10000, w: 1, h: 1, damage: 0, kind: 0 };
    ryuko.box = box;
    ryuko.boxes = [box];
    for (let t = 0; t < 8; t++) br.step();
    expect([ryuko.box, ryuko.boxes]).toEqual([null, []]);
    (br as unknown as { pause(f: Fighter, ticks: number): void }).pause(
      victim,
      13,
    );
    for (let t = 0; t < 20; t++) br.step();
    expect(victim.held).toBeNull();
    expect(victim.z).toBe(z);
    expect([victim.x, victim.y]).toEqual([1200, 0]);
    expect([victim.hp, victim.downed]).toEqual([0, true]);
    expect(playing(victim)).toBe('koLand');
  });

  it('keeps an unholding fighter’s boxes on B.R. op 0x07/0x14 when its stale target is KO’d (authored, HPA-1251)', () => {
    const events = script(RYUKO.dstHit, 'ryuko').events;
    const apply = events.find((e) => e.op === 'apply')!;
    const hold = events.find((e) => e.op === 'hold')!;
    for (const [label, event] of [
      ['apply', apply],
      ['hold', hold],
    ] as const) {
      const br = Match.story(
        'ryuko',
        brLongBattle('ryuko'),
        0,
        undefined,
        undefined,
        true,
      );
      for (const [i, vm] of br.cpus.entries()) if (i) vm!.input = () => ({});
      while (br.roundTicks <= br.fightTick) br.step();
      const [ryuko] = br.fighters;
      const victim = br.fighters.find(
        (f, i) => i > 0 && f.present && (f.enemies & 1) !== 0,
      )!;
      // Simulate the Z-MEGA ally KO'ing the first enemy before 1P has hit anyone:
      // 1P's target still points to that KO'd enemy while caught is null.
      knockOut(br, victim);
      expect([ryuko.caught, ryuko.target, victim.hp], label).toEqual([
        null,
        victim,
        0,
      ]);
      const box = { x: -10000, y: -10000, w: 1, h: 1, damage: 0, kind: 0 };
      ryuko.box = box;
      ryuko.boxes = [box];
      (
        br as unknown as {
          runEvent(
            actor: Fighter,
            owner: number,
            event: typeof apply | typeof hold,
          ): boolean;
        }
      ).runEvent(ryuko, 0, event);
      expect([ryuko.box, ryuko.boxes], label).toEqual([box, [box]]);
    }
  });

  it('keeps the boss seat down on the generated boss B.R. LONG', () => {
    const br = Match.story(
      'zenka',
      brLongBattle('zenka'),
      0,
      undefined,
      undefined,
      true,
    );
    const [zenka] = br.fighters;
    while (br.roundTicks <= br.fightTick) br.step();
    knockOut(br, zenka);
    for (let t = 0; t < 600; t++) br.step();
    expect([zenka.hp, zenka.downed]).toEqual([0, true]);
    expect(playing(zenka)).toBe('koLand');
    expect(br.winner).toBe('opponent');
  });
});

// Authored (HPA-1251): the no-revive rule holds for every role on every
// B.R. route — a KO'd 1P, ally or enemy stays at 0 through the award and
// the scripted gains (op 0x15's own and the met player's otherLife), the
// awards' power half still lands, a living winner still heals, and a
// waiting seat still enters beside the fallen. The route table covers the
// modes' five B.R. marks: the ZERO scenario battle, the fighter's and the
// bosses' generated ANOTHER stages and the ordinary and boss LONG
// line-ups.
describe('strict B.R. no-revive roles and routes (authored, HPA-1251)', () => {
  const cheats = (fields: Partial<CheatOptions> = {}): CheatOptions => ({
    ...DEFAULT_CHEATS,
    ...fields,
  });
  const knock = (match: Match, f: Fighter) => {
    f.hp = 0;
    (match as unknown as { knockOut(f: Fighter): void }).knockOut(f);
  };
  const seatsOf = (match: Match) =>
    match as unknown as { seats: number[]; slots: (Slot | null)[] };
  const quiet = (match: Match) => {
    for (const [i, vm] of match.cpus.entries()) if (i) vm!.input = () => ({});
  };
  // A route match past its intro, CPUs idle so nothing disturbs the
  // readouts.
  const build = (
    route: (typeof routes)[number],
    fields?: Partial<CheatOptions>,
  ) => {
    const match = Match.story(
      route.who,
      route.battle(),
      0,
      undefined,
      undefined,
      true,
    );
    if (fields) match.useCheats(cheats({ enabled: true, ...fields }));
    quiet(match);
    toFight(match);
    return match;
  };
  // Drives one op 0x15 power record through runEvent, as the actor's own
  // script would (selfLife, match.ts:4126), or onto the met player as a
  // partner's record would (otherLife, match.ts:4149).
  const scriptedGain = (match: Match, f: Fighter, life: number) =>
    (
      match as unknown as {
        runEvent(actor: Fighter, owner: number, event: object): boolean;
      }
    ).runEvent(f, match.fighters.indexOf(f), {
      op: 'power',
      selfLife: life,
      selfPower: 0,
      otherLife: 0,
      otherPower: 0,
      t: 0,
    });
  const scriptedTransfer = (
    match: Match,
    actor: Fighter,
    other: Fighter,
    life: number,
  ) => {
    const saved = actor.caught;
    actor.caught = other;
    try {
      (
        match as unknown as {
          runEvent(actor: Fighter, owner: number, event: object): boolean;
        }
      ).runEvent(actor, match.fighters.indexOf(actor), {
        op: 'power',
        selfLife: 0,
        selfPower: 0,
        otherLife: life,
        otherPower: 0,
        t: 0,
      });
    } finally {
      actor.caught = saved;
    }
  };
  const presentEnemy = (match: Match) =>
    match.fighters.find((f, i) => i > 0 && f.present && (f.enemies & 1) !== 0)!;
  const nativeAlly = (match: Match) => {
    const { slots } = seatsOf(match);
    return (
      match.fighters.find(
        (f, i) => i > 0 && slots[i] && (f.enemies & 1) === 0,
      ) ?? null
    );
  };
  // The absent seat that waits on `victim`'s life (assemble's watch
  // chains; the donated ally watches the 1P).
  const watcherOf = (match: Match, victim: Fighter) => {
    const { seats, slots } = seatsOf(match);
    const seat = seats[match.fighters.indexOf(victim)];
    return (
      match.fighters.find((f, i) => !f.present && slots[i]?.watch === seat) ??
      null
    );
  };
  const entersBeside = (
    match: Match,
    victim: Fighter,
    expected: { hp: number; downed: boolean },
  ) => {
    const next = watcherOf(match, victim);
    if (!next) return null;
    for (let t = 0; t < 60 && !next.present; t++) match.step();
    expect(next.present).toBe(true);
    expect([victim.hp, victim.downed]).toEqual([expected.hp, expected.downed]);
    return next;
  };

  // Admits a waiting fighter by lowering the watched seat's life through the
  // battle's own arrive() check, never by writing the target's present bit.
  // The chain advances one watch a step; immediate-entry fighters need none.
  const admitThroughWatches = (match: Match, target: Fighter) => {
    const { seats, slots } = seatsOf(match);
    const chain = new Set<number>();
    for (
      let watch = slots[match.fighters.indexOf(target)]?.watch ?? 0;
      watch && !chain.has(watch);
      watch = slots[seats.indexOf(watch)]?.watch ?? 0
    )
      chain.add(watch);
    for (let t = 0; t < 250 && !target.present; t++) {
      for (const seat of chain) {
        const watched = match.fighters[seats.indexOf(seat)];
        if (watched?.present && watched.hp > 1) watched.hp = 1;
      }
      match.step();
    }
    expect(target.present).toBe(true);
  };
  it('admits only the target’s watch chain beside a delayed ally', () => {
    const battle = brAnotherStages('ryuko').stage3;
    const match = Match.story('ryuko', battle, 0, undefined, undefined, true);
    quiet(match);
    toFight(match);
    const target = match.fighters.find((f) => f.who === 'alpha')!;
    const delayed = match.fighters.find((f) => f.who === 'zoma')!;
    const hp = match.fighters[0]!.hp;
    expect([target.present, delayed.present]).toEqual([false, false]);
    admitThroughWatches(match, target);
    expect([target.present, delayed.present]).toEqual([true, false]);
    expect(match.fighters[0]!.hp).toBe(hp);
  });

  // A waiting seat's arrival starts its opening at age −1. Let that real
  // entrance finish before the scripted KO; the quiet CPUs cannot interfere.
  const settleOpening = (match: Match, target: Fighter) => {
    for (let t = 0; t < 500 && target.action !== 'idle'; t++) match.step();
    expect(target.action).toBe('idle');
  };
  const bonusStrikerVictim = (
    match: Match,
    battle: Battle,
    target: Fighter,
  ) => {
    const enemySlots = battle.slots.filter(
      (slot): slot is Slot => Boolean(slot) && !(slot!.flags & 0x200),
    );
    const finalEnemy = enemySlots.at(-1)!;
    // The final enemy is points-only; the stimulus must use an earlier bonus slot.
    expect((finalEnemy.flags >> 7) & 3).toBe(0);
    expect(finalEnemy.points).toBe(100);
    const { slots } = seatsOf(match);
    const index = match.fighters.findIndex((f, i) => {
      if (i === 0 || f === target || !f.present || f.hp <= 0) return false;
      if ((f.enemies & 1) === 0) return false;
      const slot = slots[i];
      return Boolean(
        slot && slot !== finalEnemy && ((slot.flags >> 7) & 3) === 2,
      );
    });
    expect(index).toBeGreaterThan(0);
    const victim = match.fighters[index]!;
    const slot = slots[index]!;
    expect((slot.flags >> 7) & 3).toBe(2);
    expect(slot.life).toBeGreaterThan(0);
    expect(slot.power).toBeGreaterThan(0);
    return victim;
  };

  const recoveryCases = [
    {
      who: 'zmega',
      player: 'ryuko',
      battle: () => brAnotherStages('ryuko').stage3,
      gate: 60,
      recovery: { action: 'getUp', branch: null },
    },
    {
      who: 'rario',
      player: 'ryuko',
      battle: () => brAnotherStages('ryuko').stage3,
      gate: 66,
      recovery: { action: 'script', branch: 27 },
    },
    {
      who: 'astroman',
      player: 'zenka',
      battle: () => bossBrAnotherStages('zenka').stage3,
      gate: 130,
      recovery: { action: 'getUp', branch: null },
    },
    {
      who: 'ttro',
      player: 'zenka',
      battle: () => bossBrAnotherStages('zenka').stage3,
      gate: 60,
      recovery: { action: 'getUp', branch: null },
    },
  ] as const;

  it.each(recoveryCases)(
    '$who takes the same post-KO gains only outside B.R. and recovers at its landed gate',
    ({ who, player, battle: makeBattle, gate, recovery }) => {
      const run = (br: boolean) => {
        const battle = makeBattle();
        const match = Match.story(player, battle, 0, undefined, undefined, br);
        quiet(match);
        toFight(match);
        const target = match.fighters.find((f) => f.who === who)!;
        // Z-MEGA and RARIO are immediate-entry allies on RYUKO's stage 3;
        // ASTROMAN and TTRO genuinely wait their way through ZENKA's chain.
        admitThroughWatches(match, target);
        settleOpening(match, target);
        // The manipulated watch seats stay alive, as do the 1P and every
        // hostile the test does not knock out, so no result can start.
        for (const f of match.fighters)
          if (f.present && f.hp > 0) f.hp = f.maxHp;
        expect(match.fighters[0]!.hp).toBeGreaterThan(0);
        expect(target.present).toBe(true);
        const payer = bonusStrikerVictim(match, battle, target);
        target.power = 0;
        target.stock = 0;
        knock(match, target);
        expect([target.hp, target.downed]).toEqual([0, true]);
        scriptedGain(match, target, 100);
        const selfHp = target.hp;
        scriptedTransfer(match, payer, target, 100);
        const transferHp = target.hp;
        payer.caught = target;
        knock(match, payer);
        const awardHp = target.hp;
        const awardPower = target.power;
        expect(match.winner).toBeNull();

        let landed = false;
        let landedHp = 0;
        let oldestLandedAge = -1;
        let atGate: {
          action: Fighter['action'];
          age: number;
          hp: number;
          picking: { winner: string | null } | null;
          winner: string | null;
        } | null = null;
        let transition: {
          beforeHp: number;
          action: Fighter['action'];
          branch: Fighter['branch'];
          hp: number;
          picking: { winner: string | null } | null;
          winner: string | null;
        } | null = null;
        // The launch and both KO holds can stop the victim after landing;
        // the bound covers ASTROMAN's 130-tick gate after those holds.
        for (let tick = 0; tick < 400; tick++) {
          const before = {
            action: target.action,
            age: target.age,
            hp: target.hp,
          };
          match.step();
          if (!landed && target.action === 'koLand') {
            landed = true;
            landedHp = target.hp;
          }
          if (!landed) continue;
          if (target.action === 'koLand')
            oldestLandedAge = Math.max(oldestLandedAge, target.age);
          if (br && !atGate && target.action === 'koLand' && target.age >= gate)
            atGate = {
              action: target.action,
              age: target.age,
              hp: target.hp,
              picking: (
                match as unknown as {
                  picking: { winner: string | null } | null;
                }
              ).picking,
              winner: match.winner,
            };
          if (
            !br &&
            before.action === 'koLand' &&
            before.age === gate - 1 &&
            target.action !== 'koLand'
          ) {
            transition = {
              beforeHp: before.hp,
              action: target.action,
              branch: target.branch,
              hp: target.hp,
              picking: (
                match as unknown as {
                  picking: { winner: string | null } | null;
                }
              ).picking,
              winner: match.winner,
            };
            break;
          }
        }
        return {
          selfHp,
          transferHp,
          awardHp,
          awardPower,
          landed,
          landedHp,
          oldestLandedAge,
          atGate,
          transition,
          finalAction: target.action,
          finalHp: target.hp,
        };
      };

      const suppressed = run(true);
      const control = run(false);
      // Identical positive stimuli reach both victims: the B.R. guard blocks
      // every life half, while the ordinary control really gains each one.
      expect([
        suppressed.selfHp,
        suppressed.transferHp,
        suppressed.awardHp,
      ]).toEqual([0, 0, 0]);
      expect([control.selfHp, control.transferHp, control.awardHp]).toEqual([
        100, 200, 250,
      ]);
      // The award's EN half is not part of no-revive and lands in both runs.
      expect([suppressed.awardPower, control.awardPower]).toEqual([10, 10]);
      expect([suppressed.landed, control.landed]).toEqual([true, true]);
      expect([suppressed.landedHp, control.landedHp]).toEqual([0, 250]);

      expect(suppressed.atGate).toMatchObject({
        action: 'koLand',
        age: gate,
        hp: 0,
        picking: null,
        winner: null,
      });
      expect(suppressed.oldestLandedAge).toBeGreaterThanOrEqual(gate);
      expect([suppressed.finalAction, suppressed.finalHp]).toEqual([
        'koLand',
        0,
      ]);

      expect(control.transition).not.toBeNull();
      const recovered = control.transition!;
      // HP is positive before the age-gated check runs; the transition is
      // the native action/branch, not merely a changed hit-point total.
      expect(recovered.beforeHp).toBe(250);
      expect(recovered.hp).toBe(250);
      expect([recovered.action, recovered.branch]).toEqual([
        recovery.action,
        recovery.branch,
      ]);
      expect([recovered.picking, recovered.winner]).toEqual([null, null]);
    },
  );

  const routes = [
    {
      name: 'B.R. ZERO',
      who: 'masa' as Who,
      battle: () => scenarioOf('masa')[45] as Battle,
      ally: 'native',
    },
    {
      name: 'normal B.R. ANOTHER',
      who: 'masa' as Who,
      battle: () => brAnotherStages('masa').stage2,
      ally: 'native',
    },
    {
      name: 'boss B.R. ANOTHER',
      who: 'zenka' as Who,
      battle: () => bossBrAnotherStages('zenka').stage1,
      ally: 'summon',
    },
    {
      name: 'ordinary B.R. LONG',
      who: 'masa' as Who,
      battle: () => brLongBattle('masa'),
      ally: 'native',
    },
    {
      name: 'boss B.R. LONG',
      who: 'zenka' as Who,
      battle: () => brLongBattle('zenka'),
      ally: 'none',
    },
  ] as const;
  const cells = routes.flatMap((route) =>
    (['player', 'ally', 'enemy'] as const).map((role) => ({ route, role })),
  );

  it.each(cells)(
    '$role stays down on $route.name (HPA-1251)',
    ({ route, role }) => {
      const match = build(route);
      const one = match.fighters[0];
      const gain = 10 * one.enGainMultiplier;

      if (role === 'enemy') {
        // The KO award pays the living striker-winner, its power half
        // included; the fallen enemy keeps nothing.
        const victim = presentEnemy(match);
        one.hp = 100;
        one.power = 0;
        one.stock = 0;
        victim.caught = one;
        knock(match, victim);
        expect(one.hp).toBe(
          Math.min(
            one.maxHp,
            100 + lifeAmountOf(50, one.maxHp, lifeOf(one.who)),
          ),
        );
        expect(one.power).toBe(gain);
        expect([victim.hp, victim.downed]).toEqual([0, true]);
        // No scripted gain raises the fallen: neither its own op 0x15 nor
        // one aimed at it as the met player.
        scriptedGain(match, victim, 100);
        scriptedTransfer(match, one, victim, 100);
        expect([victim.hp, victim.downed]).toEqual([0, true]);
        // The next seat still enters beside the fallen — and its own KO
        // award aimed at the fallen victim pays the power half only.
        const next = entersBeside(match, victim, { hp: 0, downed: true })!;
        victim.power = 0;
        victim.stock = 0;
        next.caught = victim;
        knock(match, next);
        expect(victim.power).toBe(10 * victim.enGainMultiplier);
        expect([victim.hp, victim.downed]).toEqual([0, true]);
        expect([next.hp, next.downed]).toEqual([0, true]);
        for (let t = 0; t < 120; t++) match.step();
        expect([victim.hp, victim.downed]).toEqual([0, true]);
        return;
      }

      if (role === 'ally') {
        const native = nativeAlly(match);
        let ally: Fighter;
        if (route.ally === 'summon') {
          expect(native).toBeNull();
          ally = match.summon('dora', 1)!;
          expect(ally).toBeTruthy();
        } else if (route.ally === 'none') {
          // The native seats fill the summon cap: no ally can seat on the
          // boss LONG route, and the summon returns null.
          expect(native).toBeNull();
          expect(match.summon('dora', 1)).toBeNull();
          return;
        } else {
          ally = native!;
        }
        // A donated ally waits on the 1P's desperation: it enters beside
        // the living 1P as the source's watch reads.
        if (!ally.present) {
          one.hp = desperationOf(route.who) - 1;
          for (let t = 0; t < 60 && !ally.present; t++) match.step();
          expect(ally.present).toBe(true);
        }
        // Its KO award pays the living 1P, power included; the ally keeps
        // nothing. A summon holds no slot, so its fall scores and awards
        // nothing at all (HPA-972).
        one.hp = 100;
        one.power = 0;
        one.stock = 0;
        ally.caught = one;
        knock(match, ally);
        if (route.ally === 'summon') {
          expect([one.hp, one.power]).toEqual([100, 0]);
        } else {
          expect(one.hp).toBe(
            Math.min(
              one.maxHp,
              100 + lifeAmountOf(50, one.maxHp, lifeOf(one.who)),
            ),
          );
          expect(one.power).toBe(gain);
        }
        expect([ally.hp, ally.downed]).toEqual([0, true]);
        scriptedGain(match, ally, 100);
        scriptedTransfer(match, one, ally, 100);
        expect([ally.hp, ally.downed]).toEqual([0, true]);
        // An enemy's award aimed at the fallen ally pays the power half
        // only — a summon recipient passes the whole award by.
        const enemy = presentEnemy(match);
        ally.power = 0;
        ally.stock = 0;
        enemy.caught = ally;
        knock(match, enemy);
        if (route.ally === 'summon') {
          expect(ally.power).toBe(0);
        } else {
          expect(ally.power).toBe(10 * ally.enGainMultiplier);
        }
        expect([ally.hp, ally.downed]).toEqual([0, true]);
        expect([enemy.hp, enemy.downed]).toEqual([0, true]);
        for (let t = 0; t < 120; t++) match.step();
        expect([ally.hp, ally.downed]).toEqual([0, true]);
        return;
      }

      // The 1P holds no slot, so its own KO pays nothing anywhere.
      knock(match, one);
      expect([one.hp, one.downed]).toEqual([0, true]);
      scriptedGain(match, one, 100);
      const striker = presentEnemy(match);
      scriptedTransfer(match, striker, one, 100);
      expect([one.hp, one.downed]).toEqual([0, true]);
      // The seat watching the 1P still enters beside the fallen player
      // (the donated ally's watch mark).
      entersBeside(match, one, { hp: 0, downed: true });
      // The enemy's award aimed at the fallen 1P is blocked — and its
      // power half lands, the downed taker included.
      one.power = 0;
      one.stock = 0;
      striker.caught = one;
      knock(match, striker);
      expect(one.power).toBe(gain);
      expect([one.hp, one.downed]).toEqual([0, true]);
      expect([striker.hp, striker.downed]).toEqual([0, true]);
      for (let t = 0; t < 120; t++) match.step();
      expect([one.hp, one.downed]).toEqual([0, true]);

      // The cheat per-kill override reads the same guard: both HP branches
      // skip the fallen 1P's gain while the EN half lands.
      for (const brHpPerKill of [null, 255] as const) {
        const ceded = build(route, { brHpPerKill });
        const payer = ceded.fighters[0];
        const foe = presentEnemy(ceded);
        knock(ceded, payer);
        foe.caught = payer;
        knock(ceded, foe);
        expect(payer.power).toBe(10 * payer.enGainMultiplier);
        expect([payer.hp, payer.downed]).toEqual([0, true]);
        expect([foe.hp, foe.downed]).toEqual([0, true]);
      }
    },
  );
});

describe('Daisetsuzan Oroshi command throw', () => {
  it.each([1, -1] as const)(
    'grabs at long range, spins, tosses, and catches the fall with missiles facing %i',
    (facing) => {
      const match = new Match();
      const [attacker, target] = match.fighters;
      attacker.x = facing === 1 ? 600 : 1300;
      // Beyond the near distance the command enters DST FAR (220), whose
      // box still reaches 169 arena pixels.
      target.x = attacker.x + facing * 169;
      // A turning fighter (23/24) has no body box low enough to grab.
      attacker.facing = facing;
      target.facing = facing === 1 ? -1 : 1;
      ticks(match, 4, { dst: true });
      expect({ ...attacker, action: named(attacker) }).toMatchObject({
        action: 'dstFar',
        age: 3,
      });
      // The grab queues the hold and DST's hit branch for the next step.
      ticks(match, 2);
      expect({ ...attacker, action: named(attacker) }).toMatchObject({
        action: 'dstHit',
        age: 0,
      });
      expect(target).toMatchObject({
        action: 'superHeld',
        x: attacker.x + facing * 90,
      });
      const offsets = new Set<number>();
      const ages = new Set<number>();
      for (let tick = 0; tick < 185; tick++) {
        match.step();
        if (target.action === 'superHeld') {
          offsets.add(Math.round((target.x - attacker.x) * facing));
          if (target.held?.pose) ages.add(target.age);
        }
      }
      // Op 0x07 holds at 60, −10, −60 and 0 source pixels, scaled by 1.5,
      // from the catch's age 4, and the held victim's steps return at once
      // (0x412397).
      expect([...offsets]).toEqual([90, -15, -90, 0]);
      expect(ages.size).toBe(1);
      expect(attacker.age).toBe(185);
      // PC 3111 places the victim at (14, −96) and enters 129, whose script
      // runs after Ryuko's this tick: it launches at once at −200/−3000.
      expect(target).toMatchObject({
        action: 'dstToss',
        x: attacker.x + facing * (21 + 200 * (655 / 65536) * 1.5),
        y: -144 - 3000 * (655 / 65536) * 1.5 + 90 * (393 / 65536) * 1.5,
        facing: -facing,
        // PC 3112 (op 0x15).
        hp: LIFE - 10,
      });
      const tossX = attacker.x;
      ticks(match, 83);
      expect(attacker.age).toBe(268);
      // Spawned in this step, they first step in the next tick's pass.
      expect(objects(match, RYUKO.dstMissile)).toMatchObject([
        { age: -1 },
        { age: -1 },
      ]);
      expect(match.effects.map((e) => e.clip)).toEqual(
        expect.arrayContaining([385, 396]),
      );
      ticks(match, 18);
      expect(target.action).toBe('dstToss');
      match.step();
      // The first missile meets the falling victim 18 ticks after its first
      // step, from where the last motion pass left it; the second, 61
      // pixels further out, misses. Its box (PC 3164) deals 22, and the
      // reaction it queues enters as the victim next steps.
      expect(target).toMatchObject({ action: 'dstToss', hp: LIFE - 10 - 22 });
      match.step();
      expect(target).toMatchObject({ action: 'twist', hitStop: 13 });
      // The grab, the toss and the first missile. The reaction's other stop
      // (0x4136ae) pauses Ryuko too, who stepped first.
      expect(attacker).toMatchObject({ age: 288, hitStop: 13, hits: 3 });
      expect((tossX - attacker.x) * facing).toBeCloseTo(
        20 * 400 * (655 / 65536) * 1.5,
        3,
      );
      const seen = new Set<string>();
      for (let tick = 0; tick < 300; tick++) {
        seen.add(target.action);
        match.step();
      }
      expect(seen).toEqual(
        new Set(['twist', 'twistBounce', 'knockdown', 'getUp', 'idle']),
      );
      expect(attacker.action).toBe('idle');
      expect(objects(match, RYUKO.dstMissile)).toEqual([]);
    },
  );

  it('switches to EVIL DST at 30% health: five held strikes, then the DST spin', () => {
    // From afar, DST FAR's op 0x11 (PC 3180) enters EVIL DST FAR (224).
    for (const hp of [154, 153]) {
      const far = new Match();
      far.fighters[0].hp = hp;
      far.step({ dst: true });
      expect(named(far.fighters[0])).toBe(hp > 153 ? 'dstFar' : 'evilDstFar');
    }
    const match = new Match();
    const [attacker, target] = match.fighters;
    attacker.x = 600;
    target.x = 750;
    attacker.hp = 153;
    ticks(match, 4, { dst: true });
    // PC 3082 (op 0x11) enters action 221 at 153 of 510 life or less.
    expect({ ...attacker, action: named(attacker) }).toMatchObject({
      action: 'evilDst',
      age: 3,
      power: 8,
    });
    ticks(match, 2);
    // Hit branch 222 applies response 30 at 60 source pixels.
    expect({ ...attacker, action: named(attacker) }).toMatchObject({
      action: 'evilDstHit',
      age: 0,
    });
    expect(target).toMatchObject({ action: 'superHeld', x: attacker.x + 90 });
    const poses = new Set<number>();
    const objects = new Set<unknown>();
    for (let tick = 0; tick < 165; tick++) {
      match.step();
      if (target.action === 'superHeld') poses.add(target.held!.pose);
      match.effects.forEach((e) => objects.add(e.clip));
    }
    // Op 0x07 held poses; each of the five 223 strikes spawns HP hit (340,
    // playing 346 and its sparks) and landing smoke (400), credits 5 power
    // and takes no life.
    expect([...poses]).toEqual([0, 1, 8, 12, 6]);
    expect([...objects]).toEqual(expect.arrayContaining([340, 400]));
    // PC 3233 jumps into DST Hit at PC 3104, which re-applies response 30:
    // CHUCK HIT again, whose op 0x01 sinks the victim a tick's motion.
    expect({ ...attacker, action: named(attacker) }).toMatchObject({
      action: 'evilDstHit',
      age: 165,
      power: 33,
    });
    expect(target).toMatchObject({
      action: 'superHeld',
      x: attacker.x + 90,
      y: 80 * (393 / 65536) * 1.5,
      hp: LIFE,
    });
    ticks(match, 185);
    expect(target).toMatchObject({ action: 'dstToss', hp: LIFE - 10 });
  });

  it("keeps DST FAR's grab box open through its recovery", () => {
    // 220 sets its box at age 4 (PC 3189) and, unlike 214, 221 and 224,
    // never clears it, so it grabs whoever steps in until it ends at 58.
    for (const age of [10, 56, 57]) {
      const match = new Match();
      const [f, target] = match.fighters;
      f.x = 600;
      target.x = 900;
      match.step({ dst: true });
      while (f.age < age) match.step();
      expect(named(f)).toBe('dstFar');
      target.x = f.x + 120;
      ticks(match, 2);
      expect(target.action).toBe(age < 57 ? 'superHeld' : 'idle');
    }
  });

  it('whiffs outside its range or against an airborne target with a long recovery', () => {
    const match = new Match();
    const [attacker, target] = match.fighters;
    attacker.x = 600;
    // Just past DST FAR's reach.
    target.x = 600 + 170;
    match.step({ dst: true });
    ticks(match, animationDuration(RYUKO.dstFar) - 1);
    expect(named(attacker)).toBe('dstFar');
    match.step();
    expect(attacker.action).toBe('idle');
    expect(target.hp).toBe(LIFE);
    target.x = 600 + 150;
    ticks(match, 10, {}, { jump: true });
    expect(target.y).toBeLessThan(0);
    ticks(match, 10, { dst: true });
    expect(named(attacker)).toBe('dst');
    expect(target.action).not.toBe('superHeld');
  });

  it('protects the held victim and keeps the hold through a time-out', () => {
    const match = new Match('cpu');
    const [attacker, target] = match.fighters;
    attacker.x = 600;
    target.x = 700;
    match.ticks = 5990;
    ticks(match, 6, { dst: true }, {});
    expect(target.action).toBe('superHeld');
    // An axe (227) whose box covers the held victim, which has no body box.
    spawn(match, 0, RYUKO.axe, { x: target.x - 63 * 1.5, y: -3 * 1.5 });
    match.step({}, {});
    expect(target).toMatchObject({ action: 'superHeld', hp: LIFE });
    ticks(match, 10, {}, {});
    expect(match.winner).toBe('draw');
    // The round phase stays 1 (0x408f38), so the throw runs on: the toss and
    // the missiles still take life after the round is decided.
    expect(target.action).toBe('superHeld');
    while (target.action === 'superHeld') match.step({}, {});
    expect(target).toMatchObject({ action: 'dstToss', hp: LIFE - 10 });
    while (target.action === 'dstToss') match.step({}, {});
    expect(target).toMatchObject({ action: 'twist', hp: LIFE - 10 - 22 });
    untilResult(match);
    expect(match.fighters.map((f) => f.action)).toEqual(['draw', 'draw']);
  });

  it('KOs the victim at a lethal toss and finishes the move before celebrating', () => {
    const match = new Match();
    const [attacker, target] = match.fighters;
    attacker.x = 600;
    target.x = 700;
    // 60% of the toss's 10 at desperation life.
    target.hp = 6;
    ticks(match, 6 + 185, { dst: true });
    // The toss's op 0x15 (PC 3112) empties life, so the victim enters the
    // lose action 59 where it was tossed (0x40e83e).
    expect(target).toMatchObject({ action: 'down', hp: 0, y: -144 });
    ticks(match, 2);
    expect(match.winner).toBe('player');
    // DST Hit runs on and fires its missiles over the lying victim.
    while (attacker.age < 268) match.step();
    expect(target.action).toBe('koLand');
    expect(objects(match, RYUKO.dstMissile)).toHaveLength(2);
    untilResult(match);
    expect(attacker.action).toBe('win');
    expect(target.action).toBe('koLand');
  });
});

describe('fighter clip spawns (op 0x04)', () => {
  it('puffs landing smoke behind a fighter as it lands (action 9, PC 115)', () => {
    const match = new Match();
    const [f] = match.fighters;
    match.step({ jump: true });
    while (f.action !== 'land') match.step();
    // Flags 4: behind its spawner (0x50 − 1), in no slot.
    expect(match.effects.filter((e) => e.clip === 400)).toMatchObject([
      { owner: 0, x: f.x, y: 0, z: 0x4f, slot: -1 },
    ]);
  });

  it('raises hit dust at the hit reaction’s second display (action 73, PC 757)', () => {
    const match = new Match();
    const [f, target] = match.fighters;
    target.x = f.x + 120;
    match.step({ punch: true });
    while (target.action !== 'hit') match.step();
    const dust = () =>
      match.effects.filter((e) => e.clip === 394 && e.owner === 1);
    let x = target.x;
    while (target.age < 5) {
      expect(dust()).toEqual([]);
      x = target.x;
      match.step();
    }
    // Spawned in the step where the target stood, before the motion pass
    // slides the target on; the dust first moves after its first step. Just
    // in front of the target, which the contact put at 0x4f (0x40f355).
    expect(dust()).toMatchObject([{ z: 0x50, slot: -1, age: -1, x }]);
  });

  it('flashes the court behind the fighters on a KO (59 + 9, PC 600)', () => {
    const match = new Match();
    const [f, target] = match.fighters;
    target.x = f.x + 120;
    target.hp = 1;
    match.step({ punch: true });
    while (target.action !== 'down') match.step();
    const flash = () => match.effects.filter((e) => e.clip === '59+9');
    // Flags 0x46 at z 15: a viewport object behind every fighter. From its
    // first step, in the next tick's pass, its panel 294 adds at +25 (PC
    // 592) for ten ticks.
    expect(flash()).toMatchObject([
      { owner: 1, x: 327 * 1.5, y: 498 * 1.5, screen: true, z: 15, age: -1 },
    ]);
    match.step();
    expect(flash()).toMatchObject([
      { age: 0, color: { mode: 2, r: 25, g: 25, b: 25 } },
    ]);
    ticks(match, 9);
    expect(flash()).toHaveLength(1);
    match.step();
    expect(flash()).toEqual([]);
  });

  it('registers a spawn without flag bit 2 in its owner’s slot (0x412caf)', () => {
    const match = new Match();
    const [f, target] = match.fighters;
    target.x = f.x + 120;
    match.step({ punch: true });
    while (playing(f) !== RYUKO.punchHit || f.hitStop || f.age < 6)
      match.step();
    match.step({ punch: true });
    while (!match.effects.some((e) => e.clip === 395)) match.step();
    // Punch 2's dust, flags 0 (PC 2394), takes slot 0 behind Ryuko, whom
    // punch 1's contact put at 0x51 (0x40f33a).
    expect(f).toMatchObject({
      action: 'script',
      branch: RYUKO.punch2,
      age: 13,
    });
    expect(match.effects.filter((e) => e.clip === 395)).toMatchObject([
      { owner: 0, slot: 0, z: 0x50 },
    ]);
  });

  it('deletes only the victim’s registered objects 7–9 as a hit reaction enters, rolled or not', () => {
    const branches = new Set<Fighter['branch']>();
    for (let seed = 0; seed < 8; seed++) {
      const match = new Match('practice', false, seed);
      const [f, target] = match.fighters;
      enter(match, f, RYUKO.kick3);
      target.x = f.x + 140;
      const beam = object(398, 1, { slot: 7 });
      const smoke = object(398, 1, { slot: -1 });
      match.effects.push(beam, smoke);
      let x = target.x;
      while (target.action !== 'hitRapid') {
        x = target.x;
        match.step();
      }
      branches.add(target.branch);
      // Action 83's records before its roll (PCs 949–956) run either way,
      // in the step, so the dust moves in that tick's motion pass.
      expect(match.effects).not.toContain(beam);
      expect(match.effects).toContain(smoke);
      const dust = match.effects.filter((e) => e.clip === 394);
      expect(dust).toMatchObject([{ owner: 1 }]);
      expect(dust[0].x - dust[0].vx).toBeCloseTo(x, 6);
    }
    expect(branches).toEqual(new Set([null, '83+18']));
  });

  it("plays the DST dash smoke's own puffs (object 396, PCs 5705–5710)", () => {
    const match = new Match();
    const [f, target] = match.fighters;
    target.x = f.x + 120;
    match.step({ dst: true });
    const dash = () => match.effects.find((e) => e.clip === 396);
    while (!dash()) match.step();
    const smoke = dash()!;
    const puffs: { age: number; dx: number; z: number }[] = [];
    const seen = new Set();
    while (smoke.age < 25) {
      // Each puff spawns where the smoke's step finds it, before either
      // moves.
      const x = smoke.x;
      match.step();
      for (const e of match.effects)
        if (e.clip === 394 && !seen.has(e)) {
          seen.add(e);
          const dx = Math.round((e.x - e.vx - x) * 1000) / 1000;
          puffs.push({ age: smoke.age, dx, z: e.z });
        }
    }
    // Flag 4 puts each just behind its spawner, 20, 30 and 40 source pixels
    // on: the smoke is 0x50 (flags 5, just in front of Ryuko, whom the
    // DST's last op 0x07 put behind its victim at 0x4f), so the puffs share
    // his 0x4f and draw after him.
    expect(puffs).toEqual(
      [20, 30, 40].map((x, i) => ({
        age: 10 + 5 * i,
        dx: f.facing * x * 1.5,
        z: 0x4f,
      })),
    );
  });
});

describe('practice partner', () => {
  // Without an explicit opponent input, practice mode asks the partner.
  function partner(behavior: DummyBehavior, gap = 120) {
    const match = new Match();
    match.practice.partner = behavior;
    const [ryuko, target] = match.fighters;
    target.x = ryuko.x + gap;
    return { match, ryuko, target };
  }

  it('defaults the live Enemy HP bars session option off (HPA-972)', () => {
    const match = new Match();
    expect(match.practice.enemyBars).toBe(false);
    // The option rides the practice settings that App passes through
    // TrainingScene.setPractice, session-local and not persisted.
    match.practice = { ...match.practice, enemyBars: true };
    expect(match.practice.enemyBars).toBe(true);
  });

  it('plays the original CPU, guard roll included', () => {
    const { match, ryuko, target } = partner('cpu');
    match.cpu = new CpuVM([], 100);
    strike(match, ryuko, RYUKO.punch);
    // The contact queues the reaction, which the next step enters.
    match.step();
    match.step();
    expect(target.action).toBe('block');
    const walkIn: CpuEntry = {
      flags: 0,
      probability: 100,
      min: 0,
      max: 2000,
      steps: [{ direction: 2, command: 0, duration: 5 }],
    };
    const walker = partner('cpu', 400);
    walker.match.cpu = new CpuVM([walkIn], 100);
    walker.match.step();
    expect(walker.target.action).toBe('walk');
  });

  it("guards punch 3 crouching as a CPU through its standing guard's response (0x40f4c9)", () => {
    // Punch 3's guard responses (PC 97) are 25 standing and 77 crouching,
    // which the KGT flags a hit (0x438694 bit 0), so a crouching player
    // takes it, but a CPU trades it for 25's heavy guard.
    const crouch: CpuEntry = {
      flags: 0,
      probability: 100,
      min: 0,
      max: 2000,
      steps: [{ direction: 4, command: 0, duration: 500 }],
    };
    const { match, ryuko, target } = partner('cpu');
    match.cpu = new CpuVM([crouch], 100);
    for (let t = 0; t < 10; t++) match.step();
    expect(target.action).toBe('crouch');
    strike(match, ryuko, RYUKO.punch3);
    match.step();
    match.step();
    expect(target).toMatchObject({ action: 'blockHeavy', hp: LIFE });
  });

  it('stands still by default', () => {
    const { match, target } = partner('stand');
    for (let tick = 0; tick < 200; tick++) match.step();
    expect(target).toMatchObject({
      action: 'idle',
      x: match.fighters[0].x + 120,
    });
  });

  it.each([
    ['guard', 'guard', 'block'],
    ['crouchGuard', 'crouchGuard', 'crouchBlock'],
  ] as const)('holds a %s', (behavior, guard, block) => {
    const { match, ryuko, target } = partner(behavior);
    match.step();
    expect(target.action).toBe(guard);
    strike(match, ryuko, RYUKO.punch);
    match.step();
    match.step();
    expect(target).toMatchObject({ action: block, hp: LIFE });
  });

  it('crouch-guards against air attacks, which hit it as overheads', () => {
    const { match, ryuko, target } = partner('crouchGuard');
    match.step();
    ryuko.y = -60;
    strike(match, ryuko, RYUKO.airPunch);
    match.step();
    match.step();
    expect(target).toMatchObject({ action: 'jumpHit', hp: LIFE - 15 });
  });

  it.each([
    ['punch', 0, 'airHit', LIFE - 10],
    ['airPunch', 1, 'airBlockHeavy', LIFE],
  ] as const)(
    'jumps and guards in the air: %s (airborne %i) selects %s',
    (attack, airborne, reaction, hp) => {
      const { match, ryuko, target } = partner('airGuard');
      for (let tick = 0; tick < 100 && target.action !== 'airGuard'; tick++)
        match.step();
      expect(target.y).toBeLessThan(0);
      if (airborne) ryuko.y = target.y;
      strike(match, ryuko, RYUKO[attack]);
      match.step();
      match.step();
      expect(target).toMatchObject({ action: reaction, hp });
    },
  );

  it('punches in range once a second, so the player can block and counter', () => {
    const { match, ryuko, target } = partner('attack', 130);
    match.practice.maxStock = true;
    const seen = new Set<string>();
    for (let tick = 0; tick < 250; tick++) {
      // Block 149 checks for Hit Up at age 8; press three ticks after the stop.
      const counter =
        ryuko.action === 'block' && ryuko.age === 3 && ryuko.hitStop === 0;
      match.step({ guard: !counter, hitUp: counter });
      seen.add(named(ryuko));
    }
    expect([...seen]).toEqual(expect.arrayContaining(['block', 'counterHit']));
    expect(target.hp).toBeLessThan(LIFE);
  });

  it('jumps in from a distance with an air kick', () => {
    const { match, ryuko, target } = partner('jumpIn', 400);
    const seen = new Set<unknown>();
    for (let tick = 0; tick < 300; tick++) {
      match.step();
      seen.add(playing(target));
    }
    expect([...seen]).toEqual(expect.arrayContaining(['jump', RYUKO.airKick]));
    expect(ryuko.hp).toBeLessThan(LIFE);
  });

  it('tops up stock while idle with Max stock, in practice only', () => {
    const { match, ryuko } = partner('stand', 250);
    match.practice.maxStock = true;
    match.step();
    expect(ryuko.stock).toBe(3);
    match.step({ getterBeam: true });
    expect({ ...ryuko, action: named(ryuko) }).toMatchObject({
      action: 'getterBeam',
      stock: 2,
    });
    for (let tick = 0; tick < 500 && ryuko.action !== 'idle'; tick++)
      match.step();
    match.step();
    expect(ryuko.stock).toBe(3);
    const cpu = new Match('cpu');
    cpu.practice.maxStock = true;
    cpu.step();
    expect(cpu.fighters[0].stock).toBe(0);
  });

  it('holds Ryuko just under 30% with Low health, for the desperation moves', () => {
    for (const [input, action] of [
      [{ dst: true }, 'evilDst'],
      [{ blackRush: true }, 'blackRush'],
    ] as const) {
      const { match, ryuko } = partner('stand', 150);
      match.practice.lowHealth = true;
      ryuko.stock = 3;
      match.step();
      expect(ryuko.hp).toBe(152);
      match.step(input);
      expect(named(ryuko)).toBe(action);
    }
  });
});

// Ryuko's first story battle lends its slots to the cheat-option tests.
const STORY_FIRST = scenarioOf('ryuko')[0] as Battle;
const storySlot = (fields: Partial<Slot> = {}): Slot => ({
  ...STORY_FIRST.slots[0]!,
  ...fields,
});
const storyBattle = (fields: Partial<Battle> = {}): Battle => ({
  ...STORY_FIRST,
  slots: [storySlot(), null, null, null, null, null, null],
  ...fields,
});
// Plays a match to the fight's first tick.
const toFight = (match: Match) => {
  while (match.roundTicks <= match.fightTick) match.step();
};
// Ends a round by emptying `losers`' life, stepping into the next round.
const finishRound = (match: Match, ...losers: number[]) => {
  for (const i of losers) match.fighters[i].hp = 0;
  const { round } = match;
  for (let t = 0; t < 5000 && match.round === round; t++) match.step();
};

describe('cheat options (HPA-767)', () => {
  const cheats = (fields: Partial<CheatOptions> = {}): CheatOptions => ({
    ...DEFAULT_CHEATS,
    ...fields,
  });

  it('keeps fighters native until the master switch is enabled', () => {
    const match = new Match();
    expect(match.cheats).toEqual(DEFAULT_CHEATS);
    expect(match.fighters[0]).toMatchObject({
      hp: LIFE,
      maxHp: LIFE,
      maxStock: 3,
    });
    // Values without the switch change nothing.
    match.useCheats(
      cheats({
        playerHpMultiplier: 5,
        enemyHpMultiplier: 100,
        playerMaxEn: 600,
      }),
    );
    for (const f of match.fighters)
      expect(f).toMatchObject({ hp: LIFE, maxHp: LIFE, maxStock: 3 });
    expect(match.cheats.enabled).toBe(false);
  });

  it("scales 1P's and every hostile's maximum, the passive partner included", () => {
    const match = new Match();
    match.useCheats(
      cheats({
        enabled: true,
        playerHpMultiplier: 2,
        playerMaxEn: 600,
        enemyHpMultiplier: 3,
      }),
    );
    const [player, dummy] = match.fighters;
    expect(player).toMatchObject({ hp: 1020, maxHp: 1020, maxStock: 6 });
    expect(dummy).toMatchObject({ hp: 1530, maxHp: 1530, maxStock: 3 });
  });

  it('copies the options defensively, once, before the first step', () => {
    const match = new Match();
    const options = cheats({ enabled: true, playerHpMultiplier: 2 });
    match.useCheats(options);
    options.playerHpMultiplier = 5;
    match.step();
    match.useCheats(cheats({ enabled: true, playerHpMultiplier: 5 }));
    expect(match.cheats.playerHpMultiplier).toBe(2);
    expect(match.fighters[0].maxHp).toBe(1020);
  });

  it('installs once: a second call before the first step changes nothing', () => {
    const match = new Match();
    match.useCheats(
      cheats({ enabled: true, playerHpMultiplier: 2, playerMaxEn: 600 }),
    );
    // A later disabled call must not undo the installed seating.
    match.useCheats(cheats({ enabled: false }));
    expect(match.cheats.enabled).toBe(true);
    expect(match.cheats.playerHpMultiplier).toBe(2);
    expect(match.fighters[0]).toMatchObject({
      hp: 1020,
      maxHp: 1020,
      maxStock: 6,
    });
    match.step();
    expect(match.fighters[0].maxHp).toBe(1020);
  });

  it('ignores the first call made after stepping: installation closes at the first tick', () => {
    const match = new Match();
    match.step();
    match.useCheats(
      cheats({ enabled: true, playerHpMultiplier: 2, playerMaxEn: 600 }),
    );
    // The battle already ran native; a late first call seats no one.
    expect(match.cheats).toEqual(DEFAULT_CHEATS);
    for (const f of match.fighters)
      expect(f).toMatchObject({ hp: LIFE, maxHp: LIFE, maxStock: 3 });
  });

  it('freezes the snapshot: a running battle cannot mutate or replace it', () => {
    const match = new Match();
    match.useCheats(cheats({ enabled: true, playerHpMultiplier: 2 }));
    match.step();
    // Neither the values nor the snapshot itself can be swapped mid-battle.
    expect(
      () => ((match.cheats as CheatOptions).playerHpMultiplier = 5),
    ).toThrow();
    expect(
      () =>
        ((match as { cheats: CheatOptions }).cheats = cheats({
          playerHpMultiplier: 5,
        })),
    ).toThrow();
    expect(match.cheats.playerHpMultiplier).toBe(2);
    expect(match.fighters[0].maxHp).toBe(1020);
  });

  it('caps healing at the scaled maximum (0x40ea9f)', () => {
    // TRAINING's K refills the opponent's life (PC 1633).
    const match = new Match('practice', false, 3, ['training', 'ryuko']);
    match.useCheats(cheats({ enabled: true, enemyHpMultiplier: 2 }));
    const [training, ryuko] = match.fighters;
    ryuko.x = training.x + 600;
    ryuko.hp = 500;
    match.step({ kick: true }, {});
    expect([training.maxHp, ryuko.maxHp]).toEqual([500, 1020]);
    expect(ryuko.hp).toBe(1020);
  });

  it('picks a time-up by percentage of the scaled maximum (0x408f68)', () => {
    const match = new Match('cpu', false, 0, ['ryuko', 'ryuko']);
    match.useCheats(cheats({ enabled: true, playerHpMultiplier: 2 }));
    const [one, two] = match.fighters;
    // 510 of 1020 is 500‰; 490 of 510 is 960‰, so the opponent wins where
    // the native maximum would call 510 a full life.
    [one.hp, two.hp] = [510, 490];
    match.ticks = 5999;
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBe('opponent');
  });

  it('judges a perfect round against the scaled maximum', () => {
    const match = new Match('cpu', true, 0, ['ryuko', 'zoma']);
    match.useCheats(cheats({ enabled: true, playerHpMultiplier: 2 }));
    const [one] = match.fighters;
    match.winner = 'player';
    one.hp = one.maxHp;
    expect(match.roundEnd).toBe(roundEndTick('player', true));
    one.hp = one.maxHp - 1;
    expect(match.roundEnd).toBe(roundEndTick('player', false));
  });

  it('holds practice Low health just under the scaled threshold', () => {
    const match = new Match();
    match.practice.lowHealth = true;
    match.useCheats(cheats({ enabled: true, playerHpMultiplier: 2 }));
    match.step();
    // 30% of 1020 is 306; native life would hold 152.
    expect(match.fighters[0].hp).toBe(305);
  });

  it("scales the enemy's desperation damage reduction with its maximum (0x40e7c0)", () => {
    const punched = (hp: number) => {
      const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
      match.useCheats(cheats({ enabled: true, enemyHpMultiplier: 2 }));
      const [f, victim] = match.fighters;
      victim.x = f.x + 200;
      pose(match, victim, 'idle', 12);
      victim.hp = hp;
      strike(match, f, RYUKO.punch);
      ticks(match, 2);
      return victim.hp;
    };
    // The scaled maximum is 1020, so 30% is 306: above it punch 1's 10
    // lands whole, at it the loss shrinks to 60%.
    expect(punched(307)).toBe(297);
    expect(punched(306)).toBe(300);
  });

  it('scales a story CPU but no ally, seating by hostility', () => {
    const match = Match.story(
      'ryuko',
      storyBattle({
        slots: [storySlot(), storySlot({ flags: 0x201 }), storySlot()],
      }),
    );
    match.useCheats(cheats({ enabled: true, enemyHpMultiplier: 3 }));
    const [one, enemy, ally, other] = match.fighters;
    expect([one.maxHp, enemy.maxHp, ally.maxHp, other.maxHp]).toEqual([
      510, 600, 200, 600,
    ]);
    expect([one.hp, enemy.hp, ally.hp, other.hp]).toEqual([510, 600, 200, 600]);
  });

  it("composes with the boss route's tough slots: Enemy HP ×3 seats a tough enemy ×6, at its five-stock cap", () => {
    // A tough seat (the route's ×2), a plain hostile, an ally, and a
    // fourth seat waiting on seat 1's life.
    const match = Match.story(
      'ryuko',
      storyBattle({
        slots: [
          storySlot({ tough: true }),
          storySlot(),
          storySlot({ flags: 0x201 }),
          storySlot({ tough: true, flags: 4, watch: 1, below: 153 }),
          null,
          null,
          null,
        ],
      }),
    );
    match.useCheats(
      cheats({ enabled: true, enemyHpMultiplier: 3, playerMaxEn: 600 }),
    );
    const [one, tough, plain, ally, waiting] = match.fighters;
    // ZAKU's native 200: the route's ×2 under ×3 seats 1200, full, at the
    // route's five stocks — never the player's EN limit.
    expect([tough.maxHp, tough.hp, tough.maxStock]).toEqual([1200, 1200, 5]);
    // A plain hostile keeps its semantics: ⌊200 × 3⌋ at its native cap.
    expect([plain.maxHp, plain.hp, plain.maxStock]).toEqual([600, 600, 1]);
    // Allies stay native, and Enemy HP never touches the 1P.
    expect([ally.maxHp, ally.hp]).toEqual([200, 200]);
    expect([one.maxHp, one.hp, one.maxStock]).toEqual([510, 510, 6]);
    // A waiting seat is seated by the same snapshot before it enters.
    expect([waiting.maxHp, waiting.hp, waiting.maxStock]).toEqual([
      1200, 1200, 5,
    ]);
  });

  it('leaves a tough seat at the route ×2 when cheats stay off, with the snapshot untouched', () => {
    const match = Match.story(
      'ryuko',
      storyBattle({
        slots: [storySlot({ tough: true }), null, null, null, null, null, null],
      }),
    );
    match.useCheats(cheats({ enabled: false, enemyHpMultiplier: 3 }));
    // The route's hardening is not a cheat: the switch stays off and the
    // disabled seating applies no multiplier, leaving the tough stats as
    // they seated.
    expect(match.cheats.enabled).toBe(false);
    expect(match.fighters[1]).toMatchObject({
      hp: 400,
      maxHp: 400,
      maxStock: 5,
      enGainMultiplier: 2,
    });
  });

  it("scales a watched slot's arrival mark to the tough maximum without cheats", () => {
    const match = Match.story(
      'ryuko',
      storyBattle({
        slots: [
          storySlot({ tough: true }),
          storySlot({ flags: 4, watch: 1, below: 153 }),
          null,
          null,
          null,
          null,
          null,
        ],
      }),
    );
    toFight(match);
    const [, zaku, waiting] = match.fighters;
    // The tough maximum is 400, so the mark is ⌊153 × 400 / 200⌋ = 306.
    zaku.hp = 306;
    match.step();
    expect(waiting.present).toBe(false);
    zaku.hp = 305;
    match.step();
    expect(waiting.present).toBe(true);
    // Entering runs only the opening script: the waiting seat keeps its
    // own stats — native here, since only slot 0 is tough.
    expect(waiting).toMatchObject({ hp: 200, maxHp: 200, maxStock: 1 });
  });

  it("scales a watched slot's arrival mark to the watched fighter's maximum", () => {
    const match = Match.story(
      'ryuko',
      storyBattle({
        slots: [
          storySlot(),
          storySlot({ flags: 4, watch: 1, below: 153 }),
          null,
          null,
          null,
          null,
          null,
        ],
      }),
    );
    match.useCheats(cheats({ enabled: true, enemyHpMultiplier: 2 }));
    toFight(match);
    const [, zaku, waiting] = match.fighters;
    // ZAKU's scaled maximum is 400, so the mark is ⌊153 × 400 / 200⌋ = 306.
    zaku.hp = 306;
    match.step();
    expect(waiting.present).toBe(false);
    zaku.hp = 305;
    match.step();
    expect(waiting.present).toBe(true);
  });

  it('keeps the 1-HP mark exact under scaling: a zero-HP watched fighter still reinforces', () => {
    const match = Match.story(
      'ryuko',
      storyBattle({
        slots: [
          storySlot(),
          storySlot({ flags: 4, watch: 1, below: 1 }),
          null,
          null,
          null,
          null,
          null,
        ],
      }),
    );
    match.useCheats(cheats({ enabled: true, enemyHpMultiplier: 3 }));
    toFight(match);
    const [, zaku, waiting] = match.fighters;
    // The literal 1-HP sentinel never scales: at ZAKU's 600 maximum the
    // mark stays 1, so only zero life passes below it.
    zaku.hp = 1;
    match.step();
    expect(waiting.present).toBe(false);
    zaku.hp = 0;
    match.step();
    expect(waiting.present).toBe(true);
    // Entering runs only the opening script, which never resets life.
    expect(waiting.hp).toBe(waiting.maxHp);
  });

  it('keeps an absent watched seat at zero life: a positive mark enters at once, a zero one never', () => {
    const match = Match.story(
      'ryuko',
      storyBattle({
        slots: [
          storySlot(),
          storySlot({ flags: 4, watch: 6, below: 0 }),
          storySlot({ flags: 4, watch: 6, below: 153 }),
          null,
          null,
          null,
          null,
        ],
      }),
    );
    match.useCheats(cheats({ enabled: true, playerHpMultiplier: 5 }));
    match.step();
    match.step();
    // Seat 6 seats no one: (0 ≥ mark) holds the zero-mark slot back, while
    // the positive mark enters at once, unscaled.
    expect(match.fighters.map((f) => f.present)).toEqual([
      true,
      true,
      false,
      true,
    ]);
  });

  it('scales the source life branches with the maximum (op 0x11)', () => {
    // DST FAR's PC 3180 enters EVIL DST FAR at 153 of 510 or less.
    for (const [hp, to] of [
      [307, 'dstFar'],
      [306, 'evilDstFar'],
    ] as const) {
      const match = new Match();
      match.useCheats(cheats({ enabled: true, playerHpMultiplier: 2 }));
      match.fighters[0].hp = hp;
      match.step({ dst: true });
      expect(named(match.fighters[0])).toBe(to);
    }
  });

  it("scales a result timeline's life check (DEMO stand, op 0x11, PC 308)", () => {
    const stands = (hp: number) => {
      const match = new Match('practice', false, 0, ['sou', 'ryuko']);
      match.useCheats(cheats({ enabled: true, playerHpMultiplier: 2 }));
      const [sou, ryuko] = match.fighters;
      // SOU's scaled maximum is 960, so his 144 mark is 288.
      sou.hp = hp;
      [ryuko.hp, ryuko.action] = [0, 'koLand'];
      match.winner = 'player';
      const shown: number[] = [];
      // DEMO stand 3 animates slowly (359 to tick 29, 360 to 39, 361 from 40).
      for (let t = 0; t < 45; t++) {
        match.step();
        const image = fighterPose(sou).image;
        if (shown.at(-1) !== image) shown.push(image);
      }
      return shown.slice(0, 3);
    };
    // Tired DEMO stand 3 (359–361) at or below the mark, the plain win
    // (115–117) above it.
    expect(stands(288)).toEqual([359, 360, 361]);
    expect(stands(289)).toEqual([115, 116, 117]);
  });

  it('keeps the source 1-HP guard at exactly 1 under any scaling (OBJ TO SHIN HP0, PC 2422)', () => {
    const match = new Match('practice', false, 0, ['zmega', 'ryuko']);
    match.useCheats(cheats({ enabled: true, playerHpMultiplier: 5 }));
    const [zmega] = match.fighters;
    // Let the idle pose's entry clear its variables first.
    match.step();
    zmega.hp = 10;
    // The chuck hold's variable 3 at 30 keeps the pass in OBJ TO SHIN HP0
    // (196), whose life check at 1 stops a scaled step from overshooting.
    zmega.variables[3] = 30;
    spawn(match, 0, 196, { x: 480, y: 0 });
    for (let t = 0; t < 400 && zmega.hp > 1; t++) match.step();
    expect(zmega.hp).toBe(1);
  });

  it("configures TEAM VS's next members and caps 1P's carried stock", () => {
    const match = Match.team(
      [
        ['ryuko', 'zoma'],
        ['zaku', 'zaku'],
      ],
      'court',
    );
    match.useCheats(
      cheats({
        enabled: true,
        playerHpMultiplier: 2,
        playerMaxEn: 200,
        enemyHpMultiplier: 3,
      }),
    );
    toFight(match);
    match.fighters[0].stock = 3;
    finishRound(match, 0);
    expect(match.round).toBe(2);
    // Zoma takes 1P's seat with the scaled maximum and the EN cap; the new
    // ZAKU the enemy multiplier, its stock native.
    expect(match.fighters[0]).toMatchObject({
      who: 'zoma',
      hp: 980,
      maxHp: 980,
      maxStock: 2,
      stock: 2,
    });
    expect(match.fighters[1]).toMatchObject({
      who: 'zaku',
      hp: 600,
      maxHp: 600,
      maxStock: 1,
    });
  });

  it("keeps ALPHA's KO Boss revival balanced under scaling (84, PCs 1037–1038)", () => {
    // The revival gains 450 and takes 449 back off the 0 bar, and KO Boss
    // Down's drain passes gain 2 and take 2: with only the take scaled, ×5
    // takes 2245 off a 450 bar and ALPHA dies inside his own revival — so
    // both sides of a scripted transfer on one's own life read the same
    // scale, and the pair keeps its net.
    const revival = (enemyHpMultiplier: number) => {
      const match = new Match('practice', false, 0, ['ryuko', 'alpha']);
      match.useCheats(cheats({ enabled: true, enemyHpMultiplier }));
      const [ryuko, alpha] = match.fighters;
      alpha.hp = 1;
      alpha.stock = 1;
      alpha.x = ryuko.x + 100;
      for (let t = 0; t < 700; t++)
        match.step(t === 3 ? { punch: true } : {}, {});
      return alpha;
    };
    // He stands through the revival and KO Boss Down drains him back to a
    // full bar — native 500 of 500 reads as 2500 of 2500 at ×5, and ×2's
    // pair reads 1000 of 1000 just as the native reads 500 of 500.
    expect(revival(5).hp).toBe(2500);
    expect(revival(2).hp).toBe(1000);
    expect(revival(1).hp).toBe(500);
  });

  it("keeps ALPHA's drain climbing below 30% at Enemy HP ×2", () => {
    // VS single leaves global 3 at 50, so KO Boss Down's take runs; at 2
    // the native +2/−2 pass is +4/−4 after scaling, and the low-HP
    // reduction's floor keeps the pass from diving past the line.
    const match = new Match('cpu', false, 0, ['ryuko', 'alpha'], 'court', true);
    match.useCheats(cheats({ enabled: true, enemyHpMultiplier: 2 }));
    const alpha = match.fighters[1];
    alpha.hp = 1;
    enter(match, alpha, 93);
    for (let t = 0; t < 200; t++) match.step();
    // The passes settle against the scaled 30% line: 30% of 1000.
    expect(alpha.hp).toBe(301);
  });

  it("keeps a reaction's own life take on the striker's damage route (YARA, PC 1519)", () => {
    // RARIO's poison mushroom (response 66) enters the victim's own YARA
    // reaction (116), whose op 0x15 takes 29: the striker's 29, not 29 × 5.
    const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    match.useCheats(cheats({ enabled: true, playerHpMultiplier: 5 }));
    const [victim] = match.fighters;
    enter(match, victim, 116);
    expect(victim.hp).toBe(victim.maxHp - 29);
    // A fighter's own YARA timeline has its own number (KATE's is 119).
    const kate = new Match('practice', false, 0, ['kate', 'ryuko']);
    kate.useCheats(cheats({ enabled: true, playerHpMultiplier: 5 }));
    const [hers] = kate.fighters;
    enter(kate, hers, 119);
    expect(hers.hp).toBe(hers.maxHp - 29);
  });

  it("keeps an object's drain on the self-cost route while its owner reacts (Z-MEGA 195)", () => {
    // Shin Z's drain object (195) takes a point of its owner's life a pass:
    // the object's own cost, not the striker's damage, even while the owner
    // is in a hit reaction. The classification reads the actor, so a hostile
    // Z-MEGA's drain never inherits the 1P's damage multiplier, and the
    // player's own drain keeps scaling with Player HP.
    const hostile = new Match('practice', false, 0, ['ryuko', 'zmega']);
    hostile.useCheats(cheats({ enabled: true, playerDamageMultiplier: 5 }));
    const enemy = hostile.fighters[1];
    enemy.caught = hostile.fighters[0];
    pose(hostile, enemy, 'hit', 0);
    spawn(hostile, 1, 195, { x: 480, y: 0 }, 5);
    hostile.step();
    expect(enemy.hp).toBe(enemy.maxHp - 1);
    const own = new Match('practice', false, 0, ['zmega', 'ryuko']);
    own.useCheats(cheats({ enabled: true, playerHpMultiplier: 5 }));
    const zmega = own.fighters[0];
    pose(own, zmega, 'hit', 0);
    spawn(own, 0, 195, { x: 480, y: 0 }, 5);
    own.step();
    expect(zmega.hp).toBe(zmega.maxHp - 5);
  });

  it('scales 1-HP scripted amounts, not only thresholds (DoraEmon 72, Z-MEGA 195)', () => {
    const heal = new Match('practice', false, 0, ['dora', 'ryuko']);
    heal.useCheats(cheats({ enabled: true, playerHpMultiplier: 5 }));
    const dora = heal.fighters[0];
    dora.hp = dora.maxHp - 100;
    enter(heal, dora, 72);
    expect(dora.hp).toBe(dora.maxHp - 95);
    const drain = new Match('practice', false, 0, ['zmega', 'ryuko']);
    drain.useCheats(cheats({ enabled: true, playerHpMultiplier: 5 }));
    const zmega = drain.fighters[0];
    enter(drain, zmega, 195);
    expect(zmega.hp).toBe(zmega.maxHp - 5);
    // A take-only drain keeps its whole point at the switch-on neutral, so
    // HP0 still reaches 1 without a balanced gain rounding the pass away.
    const takeOnly = new Match('practice', false, 0, ['ryuko', 'zmega']);
    takeOnly.useCheats(cheats({ enabled: true, enemyHpMultiplier: 1 }));
    const enemy = takeOnly.fighters[1];
    takeOnly.step();
    enemy.hp = 5;
    enemy.variables[3] = 30;
    spawn(takeOnly, 1, 196, { x: 480, y: 0 });
    for (let t = 0; t < 100 && enemy.hp > 1; t++) takeOnly.step();
    expect(enemy.hp).toBe(1);
  });

  it("scales the TEAM VS winner's carried life with its effective maximum", () => {
    // Team VS 1P/2P's checker reads the winner's life against the 408/306/204
    // marks — already lifeMark-scaled — and the next round's start takes
    // 102/204/306 of it (46 + 5, 47 + 5, 48 + 4): the take scales with the
    // same maximum, so a returning winner lands at its bucket's share of
    // the bar. At ×2 the enemy's bar doubles, and the take scales with it:
    // the returning winner keeps its bucket's share of the doubled bar.
    const carries = (
      fields: Partial<CheatOptions>,
      life: number,
      loser: number,
    ) => {
      const match = Match.team(
        [
          ['ryuko', 'zoma', 'kiki'],
          ['ryuko', 'amiro', 'anmc'],
        ],
        'court',
      );
      match.useCheats(cheats({ enabled: true, ...fields }));
      toFight(match);
      match.fighters[1 - loser].hp = life;
      match.fighters[loser].hp = 0;
      while (match.round === 1) match.step();
      const winner = () => match.fighters[1 - loser];
      // Far enough into round 2 for the checker's take to have run; the
      // minimum catches a take that KOs the winner on the way.
      let lowest = Infinity;
      for (let t = 0; t < 12; t++) {
        match.step();
        lowest = Math.min(lowest, winner().hp);
      }
      return [winner().hp, lowest];
    };
    // 1P ×5 (full 2550): a win at 2000 — native 400, the second fifth —
    // comes back at 2040, the native 102 scaled to 510.
    expect(carries({ playerHpMultiplier: 5 }, 2000, 1)).toEqual([2040, 2040]);
    // The enemy ×2 (full 1020): a win at 800 — native 400 — comes back at
    // 816, the native 102 scaled to 204 off the full bar, where the native
    // take would land far lower.
    expect(carries({ enemyHpMultiplier: 2 }, 800, 0)).toEqual([816, 816]);
  });

  it("caps the 1P's gauge at the EN limit, native-1 and native-6 fighters alike", () => {
    const cap = (who: Who, limit: number) => {
      const match = new Match('practice', false, 0, [who, 'ryuko']);
      match.useCheats(cheats({ enabled: true, playerMaxEn: limit * 100 }));
      const f = match.fighters[0];
      addPower(f, 650);
      return f;
    };
    // ZAKU's native cap is 1, SHINZ's 6; both cap at the limit, the power
    // past it discarded.
    expect(cap('zaku', 6)).toMatchObject({
      maxStock: 6,
      stock: 6,
      power: 0,
    });
    expect(cap('shinz', 1)).toMatchObject({
      maxStock: 1,
      stock: 1,
      power: 0,
    });
  });

  it('borrows back below the EN limit as the source does', () => {
    const match = new Match();
    match.useCheats(cheats({ enabled: true, playerMaxEn: 200 }));
    const f = match.fighters[0];
    addPower(f, 250);
    expect(f).toMatchObject({ stock: 2, power: 0 });
    addPower(f, -1);
    expect(f).toMatchObject({ stock: 1, power: 99 });
    addPower(f, -150);
    expect(f).toMatchObject({ stock: 0, power: 49 });
    addPower(f, -60);
    expect(f).toMatchObject({ stock: 0, power: 0 });
  });

  it('keeps every hostile gauge capped natively', () => {
    const match = new Match('practice', false, 0, ['ryuko', 'zaku']);
    match.useCheats(cheats({ enabled: true, playerMaxEn: 600 }));
    const zaku = match.fighters[1];
    expect(zaku.maxStock).toBe(1);
    addPower(zaku, 650);
    expect(zaku).toMatchObject({ stock: 1, power: 0 });
  });

  it("refills the 1P to its cap every active tick, before the tick's inputs", () => {
    const match = new Match();
    match.useCheats(
      cheats({ enabled: true, playerMaxEn: 300, unlimitedEn: true }),
    );
    const [one, dummy] = match.fighters;
    [one.stock, one.power, dummy.stock] = [0, 37, 0];
    match.step();
    expect(one).toMatchObject({ stock: 3, power: 0 });
    // The refill runs before the tick's inputs, so a spend within the tick
    // stands (getterBeam pays its stock) and the next tick tops up again.
    match.step({ getterBeam: true });
    expect(one.stock).toBe(2);
    match.step();
    expect(one).toMatchObject({ stock: 3, power: 0 });
    // Only the 1P: the partner keeps its own gauge.
    expect(dummy.stock).toBe(0);
  });

  it('tops practice Max stock to the EN limit and the partner to its cap', () => {
    const match = new Match('practice', false, 0, ['ryuko', 'zaku']);
    match.practice.maxStock = true;
    match.useCheats(cheats({ enabled: true, playerMaxEn: 600 }));
    match.step();
    expect(match.fighters[0].stock).toBe(6);
    expect(match.fighters[1].stock).toBe(1);
  });

  it("carries the team's 1P into the next round at the cap, refilling every tick", () => {
    const match = Match.team(
      [
        ['ryuko', 'zoma'],
        ['zaku', 'zaku'],
      ],
      'court',
    );
    match.useCheats(
      cheats({ enabled: true, playerMaxEn: 200, unlimitedEn: true }),
    );
    toFight(match);
    expect(match.fighters[0]).toMatchObject({ stock: 2, power: 0 });
    finishRound(match, 0);
    expect(match.round).toBe(2);
    toFight(match);
    match.step();
    // The new member carries at most the cap and the refill holds it there,
    // so the HUD never sees a stock outside 0–6.
    const one = match.fighters[0];
    expect(one).toMatchObject({ who: 'zoma', maxStock: 2 });
    expect(one.stock).toBeGreaterThanOrEqual(0);
    expect(one.stock).toBeLessThanOrEqual(6);
    expect(one.stock).toBe(2);
  });

  // Punch 1 (strength 10) or IORI's first stage (chip 3 through a guard) on
  // an idle victim 200 ahead, under `options`; returns the life it lost.
  const struckLoss = (
    options: CheatOptions,
    defense: Input = {},
    move: 'punch' | 'iori' = 'punch',
  ) => {
    const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    match.useCheats(options);
    const [f, victim] = match.fighters;
    victim.x = f.x + 200;
    pose(match, victim, 'idle', 12);
    if (move === 'punch') strike(match, f, RYUKO.punch);
    else pose(match, f, move, 20);
    ticks(match, 2, {}, defense);
    return LIFE - victim.hp;
  };

  it("multiplies the 1P's hit damage and chip, never creating either", () => {
    const x2 = cheats({ enabled: true, playerDamageMultiplier: 2 });
    expect(struckLoss(x2)).toBe(20);
    expect(
      struckLoss(cheats({ enabled: true, playerDamageMultiplier: 4 })),
    ).toBe(40);
    // A blocked punch 1 (kind 3) carries no strength to scale.
    expect(struckLoss(x2, { guard: true })).toBe(0);
    // IORI's box chips 3 (20% of 15); ×2 rounds 6, ×4 lands 12.
    expect(struckLoss(x2, { guard: true }, 'iori')).toBe(6);
    expect(
      struckLoss(
        cheats({ enabled: true, playerDamageMultiplier: 4 }),
        {
          guard: true,
        },
        'iori',
      ),
    ).toBe(12);
  });

  it("multiplies the 1P's projectile damage", () => {
    // A DST missile (218, damage 22) over the victim's idle body.
    const missileLoss = (options: CheatOptions) => {
      const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
      match.useCheats(options);
      const [f, victim] = match.fighters;
      victim.x = f.x + 200;
      pose(match, victim, 'idle', 12);
      spawn(match, 0, RYUKO.dstMissile, { x: victim.x, y: victim.y });
      ticks(match, 3);
      return LIFE - victim.hp;
    };
    // The switch alone (multiplier 1) stays native.
    const native = missileLoss(cheats({ enabled: true }));
    expect(native).toBe(22);
    expect(
      missileLoss(cheats({ enabled: true, playerDamageMultiplier: 2 })),
    ).toBe(2 * native);
  });

  it("multiplies scripted outgoing life takes, never the 1P's own or a heal", () => {
    // P-HP (139) takes 100 from the opponent at any range (op 0x15,
    // PC 1629).
    const match = new Match('practice', false, 0, ['training', 'ryuko']);
    match.useCheats(cheats({ enabled: true, playerDamageMultiplier: 2 }));
    const [training, ryuko] = match.fighters;
    ryuko.x = training.x + 600;
    for (let t = 0; t < 60 && ryuko.hp === ryuko.maxHp; t++)
      match.step(t ? {} : { punch: true });
    expect(ryuko.hp).toBe(LIFE - 200);
    // K+HP (140) refills the opponent (PC 1633): a gain never passes the
    // multiplier.
    const heal = new Match('practice', false, 0, ['training', 'ryuko']);
    heal.useCheats(cheats({ enabled: true, playerDamageMultiplier: 2 }));
    const [, other] = heal.fighters;
    other.x = heal.fighters[0].x + 600;
    other.hp = 50;
    for (let t = 0; t < 60 && other.hp !== other.maxHp; t++)
      heal.step(t ? {} : { kick: true });
    expect(other.hp).toBe(510);
  });

  it("leaves the 1P's own scripted take native (TRAINING 89, op 0x15)", () => {
    const run = (mult: number) => {
      const match = new Match('practice', false, 0, ['training', 'ryuko']);
      match.useCheats(cheats({ enabled: true, playerDamageMultiplier: mult }));
      const [training, ryuko] = match.fighters;
      ryuko.x = training.x + 600;
      // Action 89's op 0x15 takes 29 of his own life on its first tick.
      enter(match, training, 89);
      match.step({}, {});
      return training.hp;
    };
    expect(run(1)).toBe(471);
    // The self route never passes the multiplier.
    expect(run(2)).toBe(471);
    expect(run(100)).toBe(471);
  });

  it("leaves the opponent's strikes native", () => {
    const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    match.useCheats(cheats({ enabled: true, playerDamageMultiplier: 2 }));
    const [one, two] = match.fighters;
    one.x = two.x - 200;
    pose(match, one, 'idle', 12);
    strike(match, two, RYUKO.punch);
    ticks(match, 2, {}, {});
    expect(one.hp).toBe(LIFE - 10);
  });

  it("multiplies GON MISS's take with a 1P striker (PC 1874)", () => {
    const match = new Match('practice', false, 0, ['chung', 'ryuko']);
    match.useCheats(cheats({ enabled: true, playerDamageMultiplier: 2 }));
    const [, ryuko] = match.fighters;
    ryuko.y = -200;
    (match as unknown as { queue(f: Fighter, a: 'gonMiss'): void }).queue(
      ryuko,
      'gonMiss',
    );
    for (let t = 0; t < 3000 && ryuko.action !== 'launchAway'; t++)
      match.step({}, {});
    expect(ryuko.hp).toBe(LIFE - 80);
  });
});

describe('recovered attack boxes', () => {
  // Whether the move, at this age, hurts a standing victim `gap` ahead.
  function contact(
    action: keyof typeof RYUKO,
    age: number,
    gap: number,
    offset = 0,
  ) {
    const match = new Match();
    const [f, victim] = match.fighters;
    victim.x = f.x + gap;
    if (action.startsWith('air')) f.y = -60;
    enter(match, f, RYUKO[action], age - 1, offset);
    match.step();
    return victim.hp < LIFE;
  }

  it.each([
    ['punch', 7, 74, 63], // PC 2367
    ['kick', 7, 92, 60], // PC 2559
    ['crouchPunch', 14, 96, 60], // PC 2541
    ['airKick', 15, 10, 53], // PC 2649
    ['kick3', 15, 169, 163], // PC 2632
  ] as const)(
    'reaches with %s (age %i) as far as its op 0x18 box: x %i, ±%i',
    (action, age, x, w) => {
      // The victim's body (−1, ±37) faces back: its centre sits 1 px nearer.
      const edge = (x + w + 37 - 1) * 1.5;
      expect(contact(action, age, edge - 1)).toBe(true);
      expect(contact(action, age, edge + 1)).toBe(false);
    },
  );

  it.each([
    ['kick', 7, 12, 0], // PCs 2559/2562
    ['kick2', 16, 26, 0],
    ['crouchKick', 18, 28, 0],
    ['airPunch', 18, 33, 0],
    // After its second hop lands, 181 + 18 (PCs 2454/2459).
    ['punch3', 14, 19, 18],
  ] as const)('opens %s from age %i until %i', (action, from, to, offset) => {
    expect(contact(action, from - 1, 150, offset)).toBe(false);
    expect(contact(action, from, 150, offset)).toBe(true);
    expect(contact(action, to - 1, 150, offset)).toBe(true);
    expect(contact(action, to, 150, offset)).toBe(false);
  });
});

describe('recovered body boxes', () => {
  // A punch at age 7 against a victim held in one pose `gap` ahead.
  function punched(action: string, gap: number, input: Input = {}, y = 0) {
    const match = new Match();
    const [f, victim] = match.fighters;
    victim.x = f.x + gap;
    pose(match, victim, action, 12);
    victim.y = y;
    strike(match, f, RYUKO.punch);
    match.step({}, input);
    return victim.hp < LIFE;
  }

  it.each([
    // Punch box (74, ±63); idle (action 1, PC 10) (−1, ±37) reaches 259.5.
    ['idle', {}, 259, true],
    // Crouch (action 19, PC 237): (−2, −71, ±32, ±83) reaches 250.5.
    ['crouch', { crouch: true }, 255, false],
    ['crouch', { crouch: true }, 250, true],
  ] as const)(
    'hurts %s through its own op 0x19 box (%j, gap %i: %s)',
    (pose, input, gap, hit) => {
      expect(punched(pose, gap, input)).toBe(hit);
    },
  );

  it('leaves a backdash nothing to hit once it leaves the ground (action 14)', () => {
    // PCs 177–184: a low kind-2 box during the wind-up, then push boxes only.
    expect(punched('backdash', 120, {}, -30)).toBe(false);
  });
});

describe('recovered damage (0x40f010, 0x40e7c0)', () => {
  // `action`'s first strike meets a victim holding `victimPose` 200 ahead:
  // punch 1, or IORI's first stage (box at age 21, PC 3620).
  function struck(
    action: 'punch' | 'iori',
    victimPose = 'idle',
    defense: Input = {},
    life = LIFE,
    who: Who = 'ryuko',
  ) {
    const match = new Match('practice', false, 0, ['ryuko', who]);
    const [f, victim] = match.fighters;
    victim.x = f.x + 200;
    pose(match, victim, victimPose, 12);
    victim.hp = life;
    if (action === 'punch') strike(match, f, RYUKO.punch);
    else pose(match, f, 'iori', 20);
    // The strike, then the step that enters the reaction it queued.
    ticks(match, 2, {}, defense);
    return { match, f, victim };
  }

  it("takes a hit box's byte 12 through a 100% body box: punch 1 does 10 of 510", () => {
    const { f, victim } = struck('punch');
    expect(victim.hp).toBe(LIFE - 10);
    expect(f.damage).toBe(10);
  });

  it('takes the standing response on the floor even rising (y against the floor, +0x58, 0x40f4a5)', () => {
    // The hit test comes before the motion pass, so a victim whose op 0x01
    // just set vy, rambu AIR's at age 9 (122) under Zoma's 220+18, still
    // stands: punch 1's response 1 (hit 弱 立ち), not 2.
    const match = new Match();
    const [f, victim] = match.fighters;
    victim.x = f.x + 200;
    strike(match, f, RYUKO.punch);
    victim.vy = -5;
    ticks(match, 2);
    expect(victim.action).toBe('hit');
  });

  it("scales by the struck body box's byte 11: 120% on an attacking pose", () => {
    expect(struck('punch', 'kick').victim.hp).toBe(LIFE - 12);
  });

  it('chips 20% (+0x7ca5) on guard only from boxes of kind bit 2', () => {
    // IORI's box (PC 3620) is kind 7 with damage 15; punch 1's is kind 3.
    expect(struck('iori', 'idle', { guard: true }).victim.hp).toBe(LIFE - 3);
    expect(struck('punch', 'idle', { guard: true }).victim.hp).toBe(LIFE);
  });

  it("chips the striker's own percentage: ALPHA's 40, ZENKA's 50 (0x40f6be)", () => {
    // ALPHA's 276 opens with a kind 7 box of 15, ZENKA's 243 one of kind 6
    // and 5.
    const chip = (who: Who, index: number) => {
      const match = new Match('practice', false, 0, [who, 'ryuko']);
      const [f, victim] = match.fighters;
      victim.x = f.x + 200;
      strike(match, f, index);
      ticks(match, 2, {}, { guard: true });
      return LIFE - victim.hp;
    };
    expect(chip('alpha', 276)).toBe(6);
    expect(chip('zenka', 243)).toBe(2);
  });

  it('shrinks losses to 60% at 30% life (153 of 510) or less', () => {
    expect(struck('punch', 'idle', {}, 154).victim.hp).toBe(154 - 10);
    expect(struck('punch', 'idle', {}, 153).victim.hp).toBe(153 - 6);
    // trunc(3 × 60%) is 0, raised to 1.
    const chip = struck('iori', 'idle', { guard: true }, 153);
    expect(chip.victim.hp).toBe(153 - 1);
  });

  it("shrinks them to the loser's own percentage (+0x7ca7): ALPHA's 45, KIKI's 55", () => {
    expect(struck('punch', 'idle', {}, 150, 'alpha').victim.hp).toBe(150 - 4);
    expect(struck('punch', 'idle', {}, 147, 'kiki').victim.hp).toBe(147 - 5);
  });

  it("shows a hit past the victim's first as its count and HIT over the struck box (0x40f837, 0x40ab10)", () => {
    const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    const [f, victim] = match.fighters;
    victim.x = f.x + 200;
    pose(match, victim, 'idle', 12);
    victim.struck = 11;
    strike(match, f, RYUKO.punch);
    match.step();
    // The 12th hit spawns the count after the hit effect, at idle's struck
    // body box's centre: ⌊500 / 1.5⌋ + 1 mirrored, −92 (source pixels).
    const [spark, counter] = fightObjects(match);
    expect(counter).toMatchObject({
      who: 'kgt',
      x: 334 * 1.5,
      y: -92 * 1.5,
      z: 0x5e,
      index: spark.index + 1,
      counter: { count: 12 },
    });
    // Its first step shows HIT, then 2 and 1 leftward 10 apart (KGT 1, 4, 3).
    match.step();
    const shown = () =>
      match.effects.filter((e) => e.who === 'kgt' && !e.counter);
    expect(shown().map(({ clip, x, y, z }) => [clip, x, y, z])).toEqual([
      [1, 501, -138, 0x65],
      [4, 501, -138, 0x65],
      [3, 486, -138, 0x65],
    ]);
    // Each holds 10 ticks, then rises adding (raw ay −20) until it runs out
    // at 35.
    ticks(match, 11);
    expect(
      shown().map(({ age, y, color }) => [age, +y.toFixed(2), color.mode]),
    ).toEqual(Array(3).fill([10, -138.18, 2]));
    ticks(match, 24);
    expect(shown().map(({ age }) => age)).toEqual([34, 34, 34]);
    match.step();
    expect(shown()).toEqual([]);
  });

  it('drops a hit count once a later hit passes it, or after 200 steps (0x40ac1c)', () => {
    const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    const [f, victim] = match.fighters;
    victim.x = f.x + 140;
    enter(match, f, RYUKO.kick3);
    const counters = () => match.effects.filter((e) => e.counter);
    // Kick 3's first hit shows nothing; its second spawns a count of 2.
    while (victim.struck < 2) match.step();
    const [two] = counters();
    expect(two.counter!.count).toBe(2);
    // The third spawns 3's; 2's next step sees it passed and deletes it.
    while (victim.struck < 3) match.step();
    expect(counters()).toEqual([two, expect.anything()]);
    const [, three] = counters();
    match.step();
    expect(counters()).toEqual([three]);
    // Left alone, the last lives 200 steps.
    while (f.action === 'script' || victim.reaction) match.step();
    const last = counters()[0];
    while (last.counter!.steps < 200) match.step();
    expect(counters()).toEqual([last]);
    match.step();
    expect(counters()).toEqual([]);
  });

  it('KOs through a guard when a chip empties life (0x40e7c0)', () => {
    const { f, victim } = struck('iori', 'idle', { guard: true }, 1);
    expect(victim).toMatchObject({ action: 'down', hp: 0 });
    expect(f.hits).toBe(0);
  });

  it('shows a loss as lost for 20 unstopped steps, then drains it 1 a step (0x40ea79, 0x412522)', () => {
    const { match, victim } = struck('punch');
    // The step that entered the reaction skips the drain (0x412342), and
    // the 10 contact-pause steps return before it (0x4123a0).
    expect([victim.lost, victim.lostDelay, victim.hitStop]).toEqual([
      10, 20, 10,
    ]);
    const seen = Array.from({ length: 41 }, () => {
      match.step();
      return [victim.lost, victim.lostDelay];
    });
    expect(seen[9]).toEqual([10, 20]);
    expect(seen[10]).toEqual([10, 19]);
    expect(seen[29]).toEqual([10, 0]);
    expect(seen.slice(30)).toEqual(
      [9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0].map((lost) => [lost, 0]),
    );
  });

  it('draws a life bar from where its player stood as its last unstopped step began (+0xdf41, 0x412552)', () => {
    const { match, victim } = struck('punch');
    let lags = 0;
    for (let t = 0; t < 40; t++) {
      const [x, y, held] = [victim.x, victim.y, victim.bar];
      const stopped = victim.hitStop > 0;
      match.step();
      expect(victim.bar).toEqual(stopped ? held : { x, y });
      if (victim.x !== victim.bar.x) lags++;
    }
    expect(lags).toBeGreaterThan(0);
  });

  it('adds a loss to what is still shown lost, and a KO clears it (0x40e855)', () => {
    const match = new Match();
    const [f, victim] = match.fighters;
    victim.x = f.x + 200;
    pose(match, victim, 'idle', 12);
    [victim.lost, victim.lostDelay] = [7, 3];
    strike(match, f, RYUKO.punch);
    // The victim's step holds on (3 to 2) before the strike lands.
    ticks(match, 2);
    expect([victim.lost, victim.lostDelay]).toEqual([17, 20]);
    // 60% of punch 1's 10 empties 6.
    const out = struck('punch', 'idle', {}, 6).victim;
    expect([out.hp, out.lost, out.lostDelay]).toEqual([0, 0, 0]);
  });
});

describe('recovered victim responses', () => {
  const S = (655 / 65536) * 1.5;
  const A = (393 / 65536) * 1.5;
  // The tick before each move's first strike: punch 3's, after its second
  // hop lands (181 + 18), IORI's at age 21 (PC 3620) and the drill's at 23.
  function hit(
    action: keyof typeof RYUKO | 'iori' | 'drill',
    defense: Input,
    target: { y?: number } = {},
  ) {
    const match = new Match();
    const [f, victim] = match.fighters;
    victim.x = f.x + 120;
    victim.y = target.y ?? 0;
    if (action.startsWith('air')) f.y = -60;
    if (action === 'punch3') enter(match, f, RYUKO.punch3, 13, 18);
    else if (action === 'iori') pose(match, f, action, 20);
    else if (action === 'drill') pose(match, f, action, 22);
    else strike(match, f, RYUKO[action]);
    // The strike, then the step that enters the reaction it queued.
    ticks(match, 2, {}, defense);
    return { match, f, victim };
  }

  it.each([
    ['airPunch', {}, 'jumpHit', LIFE - 15],
    ['airPunch', { guard: true }, 'blockStop', LIFE],
    ['airPunch', { guard: true, crouch: true }, 'jumpHit', LIFE - 15],
    ['airKick', { guard: true, crouch: true }, 'jumpHit', LIFE - 4],
  ] as const)(
    'makes %s an overhead: %j selects %s',
    (action, defense, reaction, hp) => {
      // Responses 5/6 (action 77) for standing and crouch-guarding victims.
      const { match, victim } = hit(action, defense);
      expect(victim).toMatchObject({ action: reaction, hp });
      const x = victim.x;
      ticks(match, 15 + 39);
      // The air kick's next strikes restart 77 before it slides.
      if (reaction === 'jumpHit' && action === 'airPunch')
        // PC 845: raw −250 with +10 per tick from age 9 to the end (38).
        expect(victim.x - x).toBeCloseTo(
          30 * 250 * S - (10 * A * 30 * 31) / 2,
          3,
        );
    },
  );

  it("counts the air kick's strikes in variable 5, which J atttack's run-out clears (PCs 831, 849)", () => {
    const { match, victim } = hit('airKick', {});
    const counts = [victim.variables[5]];
    for (let t = 0; t < 300; t++) {
      match.step();
      if (counts.at(-1) !== victim.variables[5])
        counts.push(victim.variables[5]);
    }
    expect(counts).toEqual([1, 2, 3, 0]);
  });

  it.each([
    // Above 4 J atttack 2 (78, PC 830) halts at raw −250 (PC 859), which
    // the slide adds to from age 9 (PC 845); above 7 its + 11, at −500
    // (PCs 829, 869). KAY's tests both above 4 (PCs 845–846).
    ['ryuko', [0, 0, 0, 0, 0, -250, -250, -250, -500]],
    ['kay', [0, 0, 0, 0, 0, -500, -500, -500, -500]],
  ] as const)(
    "pushes %s's jump hits in a row harder from the sixth",
    (who, pushes) => {
      const match = new Match('practice', false, 3, ['ryuko', who]);
      const [f, victim] = match.fighters;
      victim.x = f.x + 300;
      const raw = () => victim.vx / (victim.facing * S) + 0;
      const until = (age: number) => {
        while (victim.age !== age) match.step();
      };
      const seen = pushes.map(() => {
        // Each queued as a jump attack's contact queues it, before the
        // last runs out.
        victim.pending = {
          action: 'jumpHit',
          stop: 15,
          attackerStop: 0,
          power: 0,
        };
        match.step();
        until(3);
        const halted = raw();
        until(9);
        return [halted, raw()];
      });
      expect(seen.map(([halted]) => halted)).toEqual(pushes);
      seen.forEach(([, sliding], k) =>
        expect(sliding).toBeCloseTo(pushes[k] - 250 + (10 * A) / S, 6),
      );
      expect(victim.variables[5]).toBe(9);
    },
  );

  it.each([
    ['punch', 'airHit', LIFE - 10],
    ['crouchKick', 'sweep', LIFE - 30],
    ['hitUp', 'launchAway', LIFE - 15],
    // IORI and the drill chip 20% (kind 7); punch 3's kind 0 doesn't.
    ['iori', 'airBlockHeavy', LIFE - 3],
    ['drill', 'airBlockHeavy', LIFE - 1],
    ['punch3', 'airBlockHeavy', LIFE],
  ] as const)(
    'lets an air guard stop only its air-guard responses: %s selects %s',
    (action, reaction, hp) => {
      const { victim } = hit(action, { guard: true }, { y: -40 });
      expect(victim).toMatchObject({ action: reaction, hp });
    },
  );

  it('reads a stopped victim’s down from the word its stop saved (0x40f2ff)', () => {
    // A block the air punch's overhead responses (5/6) beat only crouching.
    const struck = (before: Input, during: Input) => {
      const match = new Match();
      const [f, victim] = match.fighters;
      victim.x = f.x + 120;
      victim.pending = {
        action: 'blockStop',
        stop: 30,
        attackerStop: 0,
        power: 0,
      };
      // The step entering it runs its op 0x1a, saving the word (0x413676).
      match.step({}, before);
      expect(victim).toMatchObject({ action: 'blockStop', hitStop: 30 });
      f.y = -60;
      strike(match, f, RYUKO.airPunch);
      ticks(match, 2, {}, during);
      return victim.action;
    };
    expect(struck({ crouch: true }, {})).toBe('jumpHit');
    expect(struck({}, { crouch: true })).toBe('blockStop');
  });

  it('frees a stopped victim a damaging box reaches before the motion pass (0x40f692)', () => {
    const match = new Match();
    const [f, victim] = match.fighters;
    victim.x = f.x + 120;
    victim.y = -40;
    victim.pending = { action: 'airHit', stop: 30, attackerStop: 0, power: 0 };
    match.step();
    expect(victim).toMatchObject({ action: 'airHit', hitStop: 30 });
    const { x, y, vx, vy, gravity } = victim;
    strike(match, f, RYUKO.punch);
    match.step();
    // The contact pass clears both stops, and the motion pass that follows
    // (0x40f910) moves the victim on the contact tick.
    expect(victim.hitStop).toBe(0);
    expect(victim.x).toBeCloseTo(x + vx, 6);
    expect(victim.y).toBeCloseTo(y + vy + gravity, 6);
  });

  it('lets a stopped striker’s live box strike (0x40f010)', () => {
    // The hit test skips a striker hidden, out or marked as having hit
    // (+0x15e & 0x10, 0x40f037), never one stopped.
    const match = new Match();
    const [f, victim] = match.fighters;
    victim.x = f.x + 120;
    enter(
      match,
      f,
      RYUKO.punch,
      firstStrike('ryuko', RYUKO.punch, 'ryuko').from,
    );
    f.hitStop = 5;
    match.step();
    expect(victim.hp).toBeLessThan(LIFE);
  });

  it('spends a damaging box whose response names no reaction (0x40f65b)', () => {
    // A guard half of 0, as ANMC P's ZA finishers have (234, 240), reports
    // 'reaction error' and leaves the guard as it is, but marks the striker
    // as having hit (0x40f31c), so the box has nothing left once the guard
    // drops.
    const match = new Match();
    const [f, victim] = match.fighters;
    victim.x = f.x + 120;
    enter(
      match,
      f,
      RYUKO.punch,
      firstStrike('ryuko', RYUKO.punch, 'ryuko').from,
    );
    f.responses = [2, 2, 2, 0, 0, 0];
    Object.assign(victim, { action: 'guard', age: 0 });
    match.step({}, { guard: true });
    expect(f.connected).toBe(true);
    expect(victim).toMatchObject({ action: 'guard', hp: LIFE });
    victim.action = 'idle';
    ticks(match, 5);
    expect(victim).toMatchObject({ action: 'idle', hp: LIFE });
  });

  it('strips two meeting boxes without damage before the hit test, and lets one with damage pass (0x40eb60)', () => {
    const match = new Match();
    const [a, b] = match.fighters;
    b.x = a.x + 90;
    // Facing each other, both boxes sit 45 pixels in front: in one place.
    const box = { x: 30, y: -100, w: 40, h: 40, damage: 0, kind: 1 };
    a.box = { ...box };
    b.box = { ...box };
    match.step({}, {});
    expect([a.box, b.box]).toEqual([null, null]);
    // Neither has a slot 5 handler.
    a.box = { ...box, damage: 10 };
    b.box = { ...box };
    match.step({}, {});
    expect([a.box, b.box]).toEqual([{ ...box, damage: 10 }, box]);
  });

  it('slams any grounded victim of punch 3 into a floor bounce', () => {
    for (const defense of [{}, { guard: true, crouch: true }]) {
      // Response 77 → action 123, including through a crouching guard.
      const { match, victim } = hit('punch3', defense);
      expect(victim).toMatchObject({ action: 'launchDown', hp: LIFE - 35 });
      const seen = new Set<string>();
      for (let i = 0; i < 300; i++) {
        match.step();
        seen.add(victim.action);
      }
      expect(seen).toEqual(
        new Set(['launchDown', 'slamBounce', 'bounceDown', 'getUp', 'idle']),
      );
    }
    const { victim } = hit('punch3', { guard: true });
    expect(victim).toMatchObject({ action: 'blockHeavy', hp: LIFE });
  });

  it('lands a slam bounce in each player’s own knockdown, sliding back 30 pixels', () => {
    // Every HISA Down Down (124) but Ryuko's and LIZARD's lands into Down
    // normal (Zoma's 146, PC 1585), theirs into Chuck DOWN DOWN (147, PC
    // 1664), 30 ticks longer; both slide at raw −200 for 10 (PCs 1985, 2001),
    // from the landing step, which enters them before the motion pass.
    // An authored fighter plays its donor's (styleOf): SHUWA RYUKO's, TOPPA
    // CHUNG's.
    const slam = (who: Who) => {
      const match = new Match('practice', false, 0, ['ryuko', who]);
      const [f, victim] = match.fighters;
      victim.x = f.x + 120;
      enter(match, f, RYUKO.punch3, 13, 18);
      for (let t = 0; t < 100 && victim.action !== 'slamBounce'; t++)
        match.step();
      let x = victim.x;
      for (let t = 0; t < 100 && victim.action === 'slamBounce'; t++) {
        x = victim.x;
        match.step();
      }
      const { action } = victim;
      const moves: number[] = [];
      let ticks = 0;
      for (; victim.action === action && ticks < 200; ticks++) {
        if (moves.length < 11) moves.push(Math.round(victim.x - x));
        x = victim.x;
        match.step();
      }
      return [action, ticks, moves];
    };
    const slide = [...Array<number>(10).fill(3), 0];
    expect([slam('zoma'), slam('ryuko'), slam('lizard')]).toEqual([
      ['knockdown', 60, slide],
      ['bounceDown', 90, slide],
      ['bounceDown', 90, slide],
    ]);
    for (const [who, { donor }] of Object.entries(AUTHORED_SETTINGS))
      expect(slam(who as Who), who).toEqual(slam(donor));
  });

  it('lets a strike reach a slam bounce once its body box opens (124, PC 1668)', () => {
    // No authored protection: the bounce's first display has no hurtbox and
    // its second sets one at (9, −33) ±(67, 32), which a crouching kick meets.
    const struck = (age: number) => {
      const match = new Match();
      const [f, victim] = match.fighters;
      Object.assign(victim, { action: 'slamBounce', age, reaction: 8 });
      victim.x = f.x + 120;
      strike(match, f, RYUKO.crouchKick);
      ticks(match, 2);
      return victim.action;
    };
    expect(struck(5)).toBe('slamBounce');
    expect(struck(9)).toBe('sweep');
  });
});

describe('recovered guard counter', () => {
  // Punch 1 is blocked at tick 7, which queues block 149: it enters at tick
  // 8 and checks at ages 0, 8 and 18.
  function blocked(stock: number, press: (tick: number) => boolean) {
    const match = new Match();
    const [f, target] = match.fighters;
    target.x = f.x + 130;
    target.stock = stock;
    const seen = new Set<string>();
    for (let tick = 0; tick < 120; tick++) {
      match.step(
        { punch: tick === 0 },
        { guard: tick <= 7, hitUp: press(tick) },
      );
      seen.add(named(target));
      if (named(target) === 'counterHit' && !seen.has('start'))
        seen.add('start').add(`at ${tick}`);
    }
    return { match, f, target, seen };
  }

  it('spends a stock on COUNTER HIT (174), which launches the attacker', () => {
    // A press at tick 19 falls in the age-8 check's window (ticks 17–26).
    const { f, target, seen } = blocked(1, (tick) => tick === 19);
    expect(seen.has('at 26')).toBe(true);
    // Guard 149 adds 1 power; op 0x15 then takes 100, borrowing the stock,
    // and the launch (80) credits the counter 3 more.
    expect(target).toMatchObject({ stock: 0, power: 4 });
    // Its box selects response 17 (action 80) for 10 damage, which the
    // punch's recovery pose takes at 120%.
    expect(seen.has('counterHit')).toBe(true);
    expect(f.hp).toBe(LIFE - 12);
    expect(f.hits).toBe(0);
    expect(target.hits).toBe(1);
  });

  it("reads presses in the age-0 check's eight ticks, but needs a stock", () => {
    expect(blocked(1, (tick) => tick === 1).seen.has('at 8')).toBe(true);
    expect(blocked(1, (tick) => tick === 0).seen.has('counterHit')).toBe(false);
    const empty = blocked(0, (tick) => tick === 19);
    expect(empty.seen.has('counterHit')).toBe(false);
    expect(empty.target).toMatchObject({ stock: 0, power: 1 });
  });

  it('has no counter from an air guard', () => {
    const match = new Match();
    const [f, target] = match.fighters;
    target.x = f.x + 120;
    target.y = -40;
    target.stock = 1;
    pose(match, f, 'iori', 20);
    ticks(match, 2, {}, { guard: true, hitUp: true });
    expect(target.action).toBe('airBlockHeavy');
    ticks(match, 30, {}, { guard: true, hitUp: true });
    expect(target.stock).toBe(1);
  });
});

describe('recovered afterimages (op 0x25)', () => {
  it('samples a backdash every six ticks before its script, keeps three, and stops on landing', () => {
    const match = new Match();
    const f = match.fighters[0];
    match.step({ dash: true, left: true });
    expect(playing(f)).toBe(RYUKO.backdash);
    // Action 14, PC 176: three images, one every 5 + 1 ticks, half blended.
    expect(f.trail).toMatchObject({
      spec: { count: 3, interval: 5, mode: 1, tint: 0 },
      samples: [],
    });
    // 0x412271 samples at the next step, before the scripts and motion.
    const pose = fighterPose(f);
    const x = f.x;
    match.step();
    expect(f.trail!.samples).toEqual([{ x, y: 0, facing: 1, pose }]);
    ticks(match, 5);
    expect(f.trail!.samples).toHaveLength(1);
    match.step();
    expect(f.trail!.samples).toHaveLength(2);
    ticks(match, 12);
    expect(f.trail!.samples).toHaveLength(3);
    while (playing(f) === RYUKO.backdash) match.step();
    // Its landing handler enters Dash F lend (15), which frees the slot at
    // PC 191.
    expect(f).toMatchObject({
      action: 'script',
      branch: RYUKO.dashLand,
      trail: null,
    });
  });

  it("keeps an air dash's afterimages through an air attack until landing", () => {
    const match = new Match();
    const f = match.fighters[0];
    match.step({ jump: true });
    ticks(match, 20);
    match.step({ dash: true });
    const trail = f.trail;
    expect(trail?.spec).toMatchObject({ count: 2, interval: 5, mode: 4 });
    ticks(match, 10);
    match.step({ punch: true });
    // In an air dash (variable 1 at 20) 182 jumps to 183, which has no op
    // 0x25, and 0x410cf0 keeps the slot.
    expect(f).toMatchObject({
      action: 'script',
      branch: RYUKO.airDashPunch,
      trail,
    });
    land(match, f);
    expect(f.trail).toBeNull();
  });

  it('keeps sampling through hit-stop', () => {
    const match = new Match();
    const [f, target] = match.fighters;
    target.x = f.x + 130;
    match.step({ drill: true });
    while (f.hitStop === 0) match.step();
    // Action 207 samples every other tick, frozen or not; the frozen drill
    // repeats its display (the body push can still move it).
    let last = f.trail!.samples.at(-1);
    let added = 0;
    for (let i = 0; i < 6; i++) {
      match.step();
      expect(f.hitStop).toBeGreaterThan(0);
      if (f.trail!.samples.at(-1) !== last) added++;
      last = f.trail!.samples.at(-1);
    }
    expect(added).toBe(3);
    expect(new Set(f.trail!.samples.map((s) => s.pose)).size).toBe(1);
  });

  it('colours each image by r[6] (0x40ce8e)', () => {
    // Air dash 16: blend from (10, 0, 30) faded 32/32 toward the object's.
    const spec = { count: 2, interval: 5, mode: 4, tint: 2 };
    const trail = (counter: number) => ({
      spec: { ...spec, r: 10, g: 0, b: 30, fade: 32 },
      counter,
      samples: [],
    });
    expect(afterimageColor(trail(5), 0, NORMAL_COLOR)).toEqual({
      mode: 4,
      r: 5,
      g: 0,
      b: 15,
      fade: 16,
    });
    expect(afterimageColor(trail(5), 1, NORMAL_COLOR)).toEqual({
      ...NORMAL_COLOR,
      mode: 4,
    });
    expect(afterimageColor(trail(2), 0, NORMAL_COLOR)).toEqual({
      mode: 4,
      r: 8,
      g: 0,
      b: 24,
      fade: 25,
    });
    expect(afterimageColor(trail(2), 1, NORMAL_COLOR)).toEqual({
      mode: 4,
      r: 3,
      g: 0,
      b: 9,
      fade: 9,
    });
    // The Change Attack's (318) take the record's darkening; tint 0 keeps
    // the object's colour in the record's mode.
    const own = { mode: 2, r: 4, g: 4, b: 4, fade: 0 };
    const fixed = {
      spec: {
        count: 3,
        interval: 5,
        mode: 1,
        tint: 1,
        r: -5,
        g: -5,
        b: -5,
        fade: 0,
      },
      counter: 0,
      samples: [],
    };
    expect(afterimageColor(fixed, 0, own)).toEqual({
      mode: 1,
      r: -5,
      g: -5,
      b: -5,
      fade: 0,
    });
    expect(
      afterimageColor({ ...fixed, spec: { ...fixed.spec, tint: 0 } }, 0, own),
    ).toEqual({ ...own, mode: 1 });
  });
});

describe('recovered screen shake (op 0x0e)', () => {
  it('shakes from the record before a display, on a whiff too', () => {
    const match = new Match();
    const f = match.fighters[0];
    match.step({ hitUp: true });
    while (!match.quake.y) match.step();
    // PC 2819 runs before action 200's fifth display (2 + 6 + 4 + 3 ticks in).
    expect(f).toMatchObject({ action: 'script', branch: RYUKO.hitUp, age: 15 });
    expect(match.quake).toEqual({
      x: null,
      y: { type: 4, amplitude: 3, frames: 5 },
    });
    expect(match.fighters[1].hp).toBe(LIFE);
  });

  it('shakes on every Air Drill contact, hit or guard', () => {
    for (const guard of [false, true]) {
      const match = new Match();
      const [f, target] = match.fighters;
      f.y = -100;
      // Air Drill (208) opens its first spin's box at age 22.
      enter(match, f, RYUKO.airDrill, 22);
      target.x = f.x + 150;
      // The contact queues the hit or guard handler, 209 + 12 or 209 + 23
      // (PCs 2979–2980), for the next step.
      ticks(match, 2, {}, { guard });
      expect(playing(f)).toBe(guard ? '209+23' : '209+12');
      // PCs 2991 (hit) and 3002 (guard) shake alike.
      expect(match.quake).toEqual({
        x: { type: 4, amplitude: 4, frames: 4 },
        y: { type: 4, amplitude: 8, frames: 8 },
      });
    }
  });

  it('restarts an axis on every record, even an identical one', () => {
    const match = new Match();
    const [f, target] = match.fighters;
    target.x = f.x + 120;
    match.step({ dst: true });
    const seen = new Set();
    while (['dst', 'dstHit'].includes(named(f))) {
      match.step();
      if (match.quake.x) seen.add(match.quake.x);
    }
    // DST Hit (215) shakes once; each of its ten fast spins (217) again.
    expect(seen.size).toBe(11);
  });

  it('steps each axis once per drawn frame (0x40c9e0)', () => {
    const frames = (type: number, amplitude: number, length: number) => {
      const axis = { type, amplitude, frames: length, offset: 0, left: length };
      const rolls = [7, 23, 4, 18, 9, 31, 12, 5, 26, 14];
      return Array.from({ length: length + 1 }, (_, frame) => {
        stepShake(axis, frame, () => rolls[frame]);
        return axis.offset || 0;
      });
    };
    // Knockdown 146's y: decays as amplitude × left / frames, flipping on
    // odd frames; the last frame zeroes it.
    expect(frames(1, 3, 5)).toEqual([2, -1, 1, 0, 0, 0]);
    // The KO's: rand() % 10 each frame.
    expect(frames(4, 10, 10)).toEqual([7, -3, 4, -8, 9, -1, 2, -5, 6, 0, 0]);
  });
});

describe('recovered cancels', () => {
  it('cancels a connected normal into a special or super, but not a whiff', () => {
    const match = new Match();
    const [f, target] = match.fighters;
    target.x = f.x + 130;
    f.stock = 1;
    match.step({ punch: true });
    ticks(match, 3);
    // Op 0x1e mode 1: punch 1 accepts levels 30–50 only after contact.
    match.step({ drill: true });
    expect(playing(f)).toBe(RYUKO.punch);
    while (playing(f) === RYUKO.punch) match.step();
    // 179 accepts them always, but a stopped step skips the scan (0x412390):
    // the drill enters on the first step after the contact stop.
    match.step({ drill: true });
    expect(f.hitStop).toBeGreaterThan(0);
    while (f.hitStop > 0) match.step();
    expect(playing(f)).toBe(RYUKO.punchHit);
    match.step();
    expect({ ...f, action: named(f) }).toMatchObject({
      action: 'drill',
      age: 0,
    });
    const beam = new Match();
    beam.fighters[1].x = beam.fighters[0].x + 130;
    beam.fighters[0].stock = 1;
    beam.step({ punch: true });
    ticks(beam, 8);
    beam.step({ getterBeam: true });
    expect(beam.fighters[0].hitStop).toBeGreaterThan(0);
    while (beam.fighters[0].hitStop > 0) beam.step();
    beam.step();
    expect({
      ...beam.fighters[0],
      action: named(beam.fighters[0]),
    }).toMatchObject({ action: 'getterBeam', stock: 0 });
    const whiff = new Match();
    whiff.fighters[1].x = whiff.fighters[0].x + 400;
    whiff.step({ punch: true });
    for (let tick = 1; tick < animationDuration(RYUKO.punch); tick++)
      whiff.step({ drill: tick === 10 });
    expect(playing(whiff.fighters[0])).toBe(RYUKO.punch);
    // The press stays within the drill's 40-tick window, so the free state
    // enters it once the punch ends.
    whiff.step();
    expect({
      ...whiff.fighters[0],
      action: named(whiff.fighters[0]),
    }).toMatchObject({ action: 'drill', age: 0 });
  });

  it('keeps the cancel counter through a landing, clearing it only at a run-out (0x412713)', () => {
    // Her earlier strike connected (2); punch 1 then whiffs, the drill
    // pressed at its fourth tick, before its op 0x18 re-arms the counter.
    const drill = (action: 'airHit' | 'hit', start: Partial<Fighter> = {}) => {
      const match = new Match();
      const [f, target] = match.fighters;
      target.x = f.x + 600;
      Object.assign(f, { action, age: 0, contact: 2, ...start });
      while (f.action !== 'idle' && f.age < animationDuration(action) - 1)
        match.step();
      match.step({ punch: true });
      expect(playing(f)).toBe(RYUKO.punch);
      const kept = f.contact;
      while (f.age < 3) match.step();
      match.step({ drill: true });
      match.step();
      return [kept, named(f)];
    };
    // An air hit lands without a handler (0x4124c3), keeping it, so punch
    // 1's mode 1 window (PC 2357) takes the drill before its box (PC 2367).
    expect(drill('airHit', { y: -3, vy: 2 })).toEqual([2, 'drill']);
    // A hit runs out into the free state, which clears it.
    expect(drill('hit')).toEqual([0, 'punch']);
  });

  // Musashi, the Change Attack and the hidden super check variable 6 (PCs
  // 3775, 4702, 4177) and jump into action 254 (+ 0, 14, 9), which spends two
  // stocks, spawns GENGAI! and plays on into their cancel versions (260, 318,
  // 286 + 5); Getter Beam checks it for 265, which checks life for 279.
  it.each([
    [2, LIFE, 'musashi', 'superCancel', 0],
    [2, LIFE, 'getterBeam', 'scGetterBeam', 0],
    [2, 147, 'getterBeam', 'scEvilBeam', 0],
    [2, LIFE, 'changeAttack', 'superCancel', 0],
    [2, 147, 'blackRush', 'superCancel', 0],
    [2, LIFE, 'blackRush', 'noSuper', 2],
    [1, LIFE, 'musashi', 'noSuper', 1],
    [1, LIFE, 'getterBeam', 'noSuper', 1],
  ] as const)(
    'super-cancels IORI with %i stocks at %i health: %s enters %s',
    (stock, hp, control, action, left) => {
      const match = new Match();
      const [f, target] = match.fighters;
      target.x = f.x + 150;
      f.stock = stock;
      f.hp = hp;
      match.step({ iori: true });
      while (f.contact !== 2) match.step();
      // The victim, struck (0x4f), steps before Ryuko (0x51), so its
      // reaction stops him before he reads the press, which stays in the
      // window until the stop runs out.
      match.step({ [control]: true });
      expect(named(f)).toBe('iori');
      while (f.hitStop) match.step();
      match.step();
      expect({ ...f, action: named(f) }).toMatchObject({ action, stock: left });
      // Action 254 and 265 spawn GENGAI! (253); NO SUPER does not.
      expect(match.effects.some((e) => e.clip === 253)).toBe(
        action !== 'noSuper',
      );
    },
  );

  it('keeps specials, the Mega Getter Beam and a whiffed IORI uncancelled', () => {
    for (const control of ['drill', 'dst', 'axe', 'megaBeam'] as const) {
      const match = new Match();
      const [f, target] = match.fighters;
      target.x = f.x + 150;
      f.stock = 3;
      match.step({ iori: true });
      while (f.contact !== 2) match.step();
      match.step({ [control]: true });
      while (f.hitStop) match.step();
      match.step();
      expect(named(f)).toBe('iori');
    }
    const whiff = new Match();
    whiff.fighters[1].x = whiff.fighters[0].x + 500;
    whiff.fighters[0].stock = 2;
    whiff.step({ iori: true });
    ticks(whiff, 30);
    whiff.step({ musashi: true });
    expect({
      ...whiff.fighters[0],
      action: named(whiff.fighters[0]),
    }).toMatchObject({ action: 'iori', stock: 2 });
  });

  it('cancels a connected air attack into the air kick or a double jump', () => {
    function airPunch(setup: (f: Match['fighters'][0]) => void = () => {}) {
      const match = new Match();
      const [f, target] = match.fighters;
      target.x = f.x + 120;
      f.y = target.y = -80;
      setup(f);
      strike(match, f, RYUKO.airPunch);
      match.step();
      expect(f.contact).toBe(2);
      // The victim's reaction, stepping first (struck, 0x4f), stops Ryuko
      // (0x51); his window opens again when the stop runs out.
      match.step();
      while (f.hitStop) match.step();
      return { match, f };
    }
    const kick = airPunch();
    kick.match.step({ kick: true });
    expect(playing(kick.f)).toBe(RYUKO.airKick);
    const jump = airPunch();
    jump.match.step({ jump: true });
    expect(playing(jump.f)).toBe(RYUKO.doubleJump);
    // After an air dash (variable 1 = 20), 182 jumps to 183, which caps the
    // range at 50.
    const dashed = () => airPunch((f) => (f.variables[1] = 20));
    const refused = dashed();
    refused.match.step({ jump: true });
    expect(playing(refused.f)).toBe(RYUKO.airDashPunch);
    // Jump 2 still matches first for its 10 ticks, and enters nothing.
    refused.match.step({ kick: true });
    expect(playing(refused.f)).toBe(RYUKO.airDashPunch);
    // K Jump (191) jumps to its air-dash version (192) likewise.
    const kicked = dashed();
    kicked.match.step({ kick: true });
    expect(playing(kicked.f)).toBe(RYUKO.airDashKick);
  });

  it('attacks out of an air dash from its third tick with the floatier variant', () => {
    const match = new Match();
    const f = match.fighters[0];
    match.step({ jump: true });
    ticks(match, 20);
    match.step({ dash: true });
    expect(f).toMatchObject({
      action: 'script',
      branch: RYUKO.airDash,
      variables: expect.objectContaining({ 1: 20 }),
    });
    // PC 207 opens a window of levels 20–50 at age 3. Each tick the
    // controller reads the window (0x411810, at 0x41251d) before the script
    // step (0x412564) runs on, so a command enters from age 4.
    match.step();
    match.step({ drill: true });
    match.step();
    expect(playing(f)).toBe(RYUKO.airDash);
    match.step();
    expect(named(f)).toBe('airDrill');
    const punched = new Match();
    const p = punched.fighters[0];
    punched.step({ jump: true });
    ticks(punched, 20);
    punched.step({ dash: true });
    // DASH F matches first, refused at level 254, until its first step is
    // 13 ticks old; 182 then jumps to 183, which sets acceleration 45.
    ticks(punched, 9);
    punched.step({ punch: true });
    expect(playing(p)).toBe(RYUKO.airDash);
    punched.step();
    expect(p).toMatchObject({
      action: 'script',
      branch: RYUKO.airDashPunch,
      variables: expect.objectContaining({ 1: 20 }),
    });
    expect(p.gravity).toBeCloseTo(45 * (393 / 65536) * 1.5);
    land(punched, p);
    expect(p.variables[1]).toBe(0);
  });

  it('enters no movement command from an air attack fall (action 7, PC 94)', () => {
    const match = new Match();
    const f = match.fighters[0];
    match.step({ jump: true });
    ticks(match, 12);
    match.step({ kick: true });
    f.y = -2000;
    // K Jump (191) jumps to the fall at age 54 (PC 2664): levels 0–250.
    while (f.age < 54) match.step();
    expect(f.window).toMatchObject({ mode: 2, min: 0, max: 250 });
    match.step({ jump: true });
    expect(playing(f)).toBe(RYUKO.airKick);
    // Past Jump 2's 10 ticks, so DASH F is the first match.
    ticks(match, 10);
    match.step({ right: true });
    match.step();
    match.step({ right: true });
    expect(playing(f)).toBe(RYUKO.airKick);
  });

  it.each(['punch', 'kick'] as const)(
    'restores gravity 80 when an air-dash %s ends airborne (action 7, PC 99)',
    (button) => {
      const match = new Match();
      const f = match.fighters[0];
      match.step({ jump: true });
      ticks(match, 20);
      match.step({ dash: true });
      ticks(match, 10);
      match.step({ [button]: true });
      f.y = -2000;
      const index = button === 'punch' ? RYUKO.airDashPunch : RYUKO.airDashKick;
      expect(playing(f)).toBe(index);
      // Each jumps to the fall at 7 + 2 (PC 2507 at age 47, 2692 at 54),
      // past PC 93's clear of variable 1.
      while (f.age < (button === 'punch' ? 47 : 54)) match.step();
      expect(f).toMatchObject({
        branch: index,
        variables: expect.objectContaining({ 1: 20 }),
      });
      expect(f.y).toBeLessThan(0);
      expect(f.gravity).toBeCloseTo(80 * (393 / 65536) * 1.5);
    },
  );
});

describe('recovered power gauge', () => {
  it('carries into up to three stocks and borrows back from them', () => {
    const f = new Match().fighters[0];
    addPower(f, 95);
    expect(f).toMatchObject({ power: 95, stock: 0 });
    addPower(f, 10);
    expect(f).toMatchObject({ power: 5, stock: 1 });
    addPower(f, 250);
    expect(f).toMatchObject({ power: 0, stock: 3 });
    addPower(f, -1);
    expect(f).toMatchObject({ power: 99, stock: 2 });
    addPower(f, -250);
    expect(f).toMatchObject({ power: 49, stock: 0 });
    addPower(f, -60);
    expect(f).toMatchObject({ power: 0, stock: 0 });
  });

  it('credits the attack and both sides of each hit or block reaction', () => {
    const match = new Match();
    const [attacker, target] = match.fighters;
    attacker.x = 600;
    target.x = 750;
    // Action 246 adds 8; each strong hit (75) adds 5 to the victim, 3 to Ryuko.
    match.step({ iori: true });
    expect(attacker.power).toBe(8);
    ticks(match, 30);
    expect(target).toMatchObject({ action: 'hitHeavy', power: 5 });
    expect(attacker.power).toBe(11);
    const blocker = new Match();
    blocker.fighters[1].x = blocker.fighters[0].x + 100;
    ticks(blocker, 10, { punch: true }, { guard: true });
    // Weak guard (149) adds 1 to the defender only; punch 1 adds nothing.
    expect(blocker.fighters[1]).toMatchObject({ action: 'block', power: 1 });
    expect(blocker.fighters[0].power).toBe(0);
  });

  it('credits both sides of a grounded axe hit and of a throw', () => {
    const match = new Match();
    const [attacker, target] = match.fighters;
    attacker.x = 500;
    target.x = 900;
    match.step({ axe: true });
    for (let i = 0; i < 100 && target.action === 'idle'; i++) match.step();
    // Response 50 → FB (110) adds 10 to the thrower (PC 1442), then 75 adds
    // 5 and 3 (PC 790) and stops both fighters 15 ticks (PC 791, 0x4136ae):
    // the target, struck (0x4f), steps before the thrower (0x50), whose step
    // spends one.
    expect(target).toMatchObject({ action: 'hitHeavy', power: 5, hitStop: 15 });
    expect(attacker).toMatchObject({ power: 13, hitStop: 14 });
    const thrower = new Match();
    thrower.fighters[1].x = thrower.fighters[0].x + 100;
    // The grab box at age 7 queues Chuck Hit, entered a tick later, whose
    // toss comes at its age 65 (PC 2769).
    ticks(thrower, 9 + 65, { throw: true });
    expect(thrower.fighters[1].action).toBe('dstToss');
    // PC 2770 credits 5 to both; the toss (129) credits none.
    expect(thrower.fighters[0].power).toBe(5);
    expect(thrower.fighters[1].power).toBe(5);
  });

  it("enters heavy air hit for an airborne victim's FB (PC 1443), after its 10 power", () => {
    // Zoma's fireball (205) answers an airborne victim with response 50, FB,
    // where the axe's answers 4, heavy air hit.
    const match = new Match('practice', false, 0, ['zoma', 'ryuko']);
    const [attacker, target] = match.fighters;
    Object.assign(target, { x: 900, y: -150, action: 'jump', jump: 1 });
    spawn(match, 0, 205, { x: target.x - 60, y: target.y - 60 });
    for (let i = 0; i < 10 && target.action === 'jump'; i++) match.step();
    // 76 credits 5 and 3 (PC 814) after FB's 10.
    expect(target).toMatchObject({ action: 'airHitHeavy', power: 5 });
    expect(attacker.power).toBe(13);
  });

  it("plays a victim's own copy of FB in place of hit heavy: its smoke, sound, roll and power", () => {
    const fb = (victim: Who, seed = 0) => {
      const match = new Match('practice', false, seed, ['ryuko', victim]);
      const [attacker, target] = match.fighters;
      target.x = attacker.x + 400;
      match.step({ axe: true });
      const spawned = new Set<unknown>();
      const branches = new Set<unknown>();
      const sounds: number[] = [];
      for (let i = 0; i < 150; i++) {
        match.step();
        for (const e of fightObjects(match))
          if (e.owner === 1) spawned.add(e.clip);
        for (const s of match.sounds) if (s.owner === 1) sounds.push(s.index);
        if (target.copy) branches.add(target.branch);
      }
      return { branches, power: attacker.power, spawned, sounds };
    };
    // Giant's FB (115) puffs the empty ----smoke---- (423) where his hit
    // heavy (79) puffs SMOKE >> (424), and rolls rand % 3 > 1 into its own
    // + 19.
    const giant = [0, 1, 2, 3, 4, 5].map((seed) => fb('giant', seed));
    expect(giant[0].spawned).toEqual(new Set([423]));
    expect(new Set(giant.flatMap(({ branches }) => [...branches]))).toEqual(
      new Set([115, '115+19']),
    );
    // ALEX's (112) never rolls and cries 33 where his hit heavy cries 31
    // (PC 1400), puffing the empty ----smoke---- (399, PC 1404).
    expect(fb('alex')).toMatchObject({
      branches: new Set([112]),
      spawned: new Set([399]),
      sounds: [33],
    });
    // YINAN's (143) credits the striker HISA's 13 after its 10 (PC 2068).
    expect(fb('yinan').power).toBe(23);
  });

  it("rolls KAY's Pull Back and YO's and SIN's TWIS SIDE FLY past their cries (PCs 1735, 1072, 1116)", () => {
    // The roll and the cry each reaction plays, seed by seed.
    const struck = (victim: Who, seed: number) => {
      const anmc = victim !== 'kay';
      const match = new Match('practice', false, seed, [
        anmc ? 'anmc' : 'ryuko',
        victim,
      ]);
      const [f, target] = match.fighters;
      const reaction = anmc ? 'twistSideHit' : 'hitPull';
      if (anmc) {
        // ANMC P's EX CHUCK HIT tosses through Fly twis (92).
        f.variables[0] = 100;
        target.x = f.x + 90;
      } else {
        enter(match, f, RYUKO.iori2, 22);
        target.x = f.x + 200;
      }
      for (let t = 0; target.action !== reaction && t < 400; t++)
        match.step(anmc && !(t % 6) ? { throw: true } : {});
      // The tick it enters cues its first display's sounds.
      const { branch } = target;
      const cries = match.sounds.flatMap((s) =>
        s.owner === 1 ? [s.index] : [],
      );
      return [branch, cries] as const;
    };
    for (const [victim, rolled, cry] of [
      ['kay', '126+16', 35],
      ['yo', '95+15', 27],
      ['sin', '96+15', 61],
    ] as const) {
      const seen = [0, 1, 2, 3, 4, 5, 6, 7].map((seed) => struck(victim, seed));
      expect(new Set(seen.map(([branch]) => branch))).toEqual(
        new Set([null, rolled]),
      );
      for (const [branch, cries] of seen)
        expect(cries.includes(cry)).toBe(branch === null);
    }
  });

  it('plays a victim’s own UNCOUNTER DOWN and Air Fire (responses 69, 70) in place of DOWN and J Att', () => {
    // KATE's 229 strikes with 69, ERUS's 292 with 70.
    const struck = (striker: Who, clip: number, victim: Who) => {
      const match = new Match('practice', false, 0, [striker, victim]);
      const [attacker, target] = match.fighters;
      target.x = attacker.x + 300;
      spawn(match, 0, clip, { x: target.x - 40, y: 0 });
      const reactions = new Set<unknown>();
      const spawned = new Set<unknown>();
      const sounds: number[] = [];
      for (let i = 0; i < 60; i++) {
        match.step();
        for (const e of fightObjects(match))
          if (e.owner === 1) spawned.add(e.clip);
        if (!target.copy) continue;
        reactions.add(`${target.action} ${target.branch}`);
        for (const s of match.sounds) if (s.owner === 1) sounds.push(s.index);
      }
      return { reactions, spawned, sounds };
    };
    // GON's (134, 135) cry 35 (PCs 1821, 1844) where his DOWN cries 33.
    expect(struck('kate', 229, 'gon')).toMatchObject({
      reactions: new Set(['sweep 134']),
      sounds: [35],
    });
    expect(struck('erus', 292, 'gon')).toMatchObject({
      reactions: new Set(['jumpHit 135']),
      sounds: [35],
    });
    // KATE's Air Fire (128) puffs the empty ----smoke---- (332, PC 1768);
    // YINAN's (155) cries nothing, where her J Att rolls and cries 10 (PCs
    // 1377–1378).
    expect(struck('erus', 292, 'kate').spawned).toEqual(new Set([332]));
    expect(struck('erus', 292, 'yinan')).toMatchObject({
      reactions: new Set(['jumpHit 155']),
      sounds: [],
    });
  });
});

describe('recovered supers', () => {
  function superMatch(gap: number, stock = 3, facing: 1 | -1 = 1) {
    const match = new Match();
    const [ryuko, target] = match.fighters;
    ryuko.x = facing === 1 ? 500 : 1400;
    target.x = ryuko.x + facing * gap;
    ryuko.stock = stock;
    return { match, ryuko, target };
  }
  function until(match: Match, done: () => boolean, limit = 2000) {
    for (let i = 0; i < limit && !done(); i++) match.step();
    expect(done()).toBe(true);
  }

  it.each([1, -1] as const)(
    'fires Getter Beam for one stock: freeze, 19 rapid hits, then a launch, facing %i',
    (facing) => {
      const { match, ryuko, target } = superMatch(250, 2, facing);
      match.step({ getterBeam: true });
      expect({ ...ryuko, action: named(ryuko) }).toMatchObject({
        action: 'getterBeam',
        stock: 1,
      });
      // Action 264 spawns SUPER STAR (371) and stops the opponent 10 + 65 ticks.
      expect(fightObjects(match).map((e) => e.clip)).toEqual([371]);
      expect(fightObjects(match)[0].x - ryuko.x).toBeCloseTo(facing * 21 * 1.5);
      until(match, () => ryuko.age === 73);
      expect(target.hitStop).toBe(1);
      match.step();
      expect(target.hitStop).toBe(0);
      until(match, () => ryuko.age === 94);
      expect(target.hp).toBe(LIFE);
      // Muzzle 271, beam 273 and hitbox 269 spawn at age 95; 269 hits at
      // its first step, the next tick.
      match.step();
      expect(
        match.effects.filter((e) => [271, 273, 269].includes(e.clip as number)),
      ).toHaveLength(3);
      expect(target.hp).toBe(LIFE);
      match.step();
      // Each box of 269 and 270 (PCs 4036/4040) deals 5, and the reaction
      // enters as the target next steps.
      expect(target.hp).toBe(LIFE - 5);
      match.step();
      expect(target.action).toBe('hitRapid');
      until(match, () => ryuko.age === 284);
      expect(target).toMatchObject({ action: 'hitRapid', hp: LIFE - 19 * 5 });
      // Its final box selects response 58: FBH (112) → action 80.
      ticks(match, 3);
      expect(target).toMatchObject({ action: 'launchAway', hp: LIFE - 20 * 5 });
      expect(ryuko).toMatchObject({ hits: 20, damage: 20 * 5, power: 13 });
      until(match, () => named(ryuko) !== 'getterBeam');
      expect(ryuko).toMatchObject({ action: 'idle', age: 0, stock: 1 });
      expect(animationDuration(RYUKO.getterBeam)).toBe(375);
    },
  );

  it('guards Getter Beam with rapid blocks, each chipping 1 (20% of 5)', () => {
    const { match, ryuko, target } = superMatch(250);
    match.step({ getterBeam: true }, { guard: true });
    while (ryuko.age < 97) match.step({}, { guard: true });
    expect(target).toMatchObject({ action: 'blockRapid', hp: LIFE - 1 });
    for (let i = 0; i < 300 && named(ryuko) === 'getterBeam'; i++)
      match.step({}, { guard: true });
    expect(target.hp).toBe(LIFE - 20);
  });

  it("hands a cornered beam victim's slide to Ryuko, and her beam follows her (0x40f8ac, 0x40f992)", () => {
    const { match, ryuko, target } = superMatch(400);
    target.x = match.stageWidth * ART_SCALE - FIGHTER_MARGIN;
    ryuko.x = target.x - 400;
    match.step({ getterBeam: true });
    while (ryuko.age < 96) match.step();
    // Hitbox 269 (op 0x04 flag 0x21) follows Ryuko at (26, −115) and records
    // itself as the striker, so the slides the wall stops push her back.
    const hitbox = match.effects.find((e) => e.clip === 269);
    expect(target.striker).toBe('object');
    ticks(match, 40);
    expect(target.x).toBe(match.stageWidth * ART_SCALE - FIGHTER_MARGIN);
    expect(ryuko.x).toBeLessThan(target.x - 400);
    expect(hitbox).toMatchObject({ x: ryuko.x + 26 * 1.5, y: -115 * 1.5 });
  });

  it('shouts NO SUPER without stock and gains its power, on the ground and in the air', () => {
    const { match, ryuko } = superMatch(250, 0);
    match.step({ getterBeam: true });
    // Op 0x10 finds no stock and enters action 251, which spawns the NO SUPER
    // lettering (392) and adds 10 power after its five 252 calls.
    expect({ ...ryuko, action: named(ryuko) }).toMatchObject({
      action: 'noSuper',
      stock: 0,
      power: 0,
    });
    expect(fightObjects(match).map((e) => e.clip)).toEqual([392]);
    until(match, () => ryuko.age === 30);
    expect(ryuko.power).toBe(10);
    until(match, () => named(ryuko) !== 'noSuper');
    expect(ryuko.age).toBe(0);
    expect(animationDuration(RYUKO.noSuper)).toBe(40);
    const air = superMatch(250, 0);
    air.match.step({ jump: true });
    ticks(air.match, 20);
    air.match.step({ getterBeam: true });
    const y = air.ryuko.y;
    expect(named(air.ryuko)).toBe('airNoSuper');
    ticks(air.match, 39);
    expect(air.ryuko.y).toBe(y);
    // Action 250 hovers, then jumps to the fall (action 7 + 3).
    air.match.step();
    expect(playing(air.ryuko)).toBe('7+3');
    until(air.match, () => air.ryuko.action === 'land');
  });

  it('hovers during the air Getter Beam, then falls into Dash F lend', () => {
    const { match, ryuko, target } = superMatch(200);
    match.step({ jump: true });
    ticks(match, 20);
    match.step({ getterBeam: true });
    const y = ryuko.y;
    expect(named(ryuko)).toBe('airGetterBeam');
    until(match, () => ryuko.age === 150);
    expect(ryuko.y).toBe(y);
    expect(target.hp).toBeLessThan(LIFE);
    // At age 350 it falls at gravity 60, its landing handler (slot 1, PC
    // 3964) set to Dash F lend (15).
    until(match, () => ryuko.age === 349);
    expect(ryuko.y).toBe(y);
    until(match, () => named(ryuko) === 'dashLand');
    expect(ryuko.y).toBe(0);
  });

  it('switches to the desperation beam at 30% health, with a stronger finish', () => {
    const { match, ryuko, target } = superMatch(250);
    ryuko.hp = 153;
    match.step({ getterBeam: true });
    // Op 0x11 enters G BEAM EVIL (278) at 153 of 510 life or less.
    expect({ ...ryuko, action: named(ryuko) }).toMatchObject({
      action: 'evilBeam',
      stock: 2,
    });
    until(match, () => named(ryuko) !== 'evilBeam');
    // Nineteen 5-damage hits and action 282's 25-damage finish.
    expect(target.hp).toBe(LIFE - 19 * 5 - 25);
  });

  it('grabs with Musashi, lifts and slams the opponent, then both fly', () => {
    const { match, ryuko, target } = superMatch(130);
    match.step({ musashi: true });
    expect({ ...ryuko, action: named(ryuko) }).toMatchObject({
      action: 'musashi',
      stock: 2,
    });
    until(match, () => named(ryuko) === 'musashiHit');
    // Action 256's grab box opens at age 52; its hit handler enters 257.
    expect(target).toMatchObject({ action: 'superHeld', hp: LIFE });
    ticks(match, 20);
    // Op 0x07 lifts held pose 2 (image 102) overhead at (105, −210).
    expect(target.held).toMatchObject({ pose: 2, x: 105, y: -210 });
    expect(target.x - ryuko.x).toBeCloseTo(105 * 1.5);
    expect(target.y).toBeCloseTo(-315);
    until(match, () => target.action === 'fly');
    // Op 0x15 takes 120 of 510 life. The 30-damage box that follows finds no
    // body box: FLY NO HIT (97) sets only a kind-0 one (PC 1181).
    until(match, () => ryuko.action === 'fly');
    expect(target.hp).toBe(LIFE - 120);
    until(match, () => ryuko.action === 'getUp');
    expect(target.action).not.toBe('superHeld');
  });

  it('lifts a cornered Musashi victim against the wall and pushes Ryuko back once (0x40fa29)', () => {
    const { match, ryuko, target } = superMatch(130);
    ryuko.x = 1760;
    target.x = 1890;
    ticks(match, 100);
    match.step({ musashi: true });
    until(match, () => named(ryuko) === 'musashiHit' && ryuko.age === 15);
    // Op 0x07 lifts the victim 105 ahead, past the wall. Its own motion step
    // clamps it and hands the overflow to Ryuko (0x40fb08), who takes it at
    // her next one, placing the victim from there (flag 0x10).
    const wall = match.cameraX + 590 * 1.5;
    expect(target.x).toBe(wall);
    match.step();
    expect(ryuko.x).toBeCloseTo(wall - 105 * 1.5, 6);
    ticks(match, 15);
    expect(ryuko.x).toBeCloseTo(wall - 105 * 1.5, 6);
    expect(target.x).toBe(wall);
  });

  it('darkens the court while a super holds variable 14 (action 43)', () => {
    const { match, ryuko, target } = superMatch(300);
    match.step({ getterBeam: true });
    // Action 264 sets variable 14 to 100 at age 0 (PC 3975); action 43, in
    // bucket 15,
    // reads it a tick later.
    expect(ryuko).toMatchObject({
      variables: expect.objectContaining({ 14: 100 }),
      black: { shown: 'none' },
    });
    const shown = Array.from({ length: 13 }, () => {
      match.step();
      return ryuko.black.shown;
    });
    // It checks again after each opaque tick (PC 433), staying opaque.
    expect(shown).toEqual(Array(13).fill('opaque'));
    expect(target.black.shown).toBe('none');
    until(match, () => ryuko.variables[14] === 0);
    // PC 3990 clears it at age 80 (PC 3975 set it), after the panel's
    // opaque tick; it then shows five at 50% (PCs 434–436).
    expect([ryuko.age, ryuko.black.shown]).toEqual([80, 'opaque']);
    const fade = Array.from({ length: 7 }, () => {
      match.step();
      return ryuko.black.shown;
    });
    expect(fade).toEqual([...Array(5).fill('half'), 'none', 'none']);
  });

  it("fades Musashi Hit's Ryuko to green and back through her fader", () => {
    const { match, ryuko } = superMatch(130);
    match.step({ musashi: true });
    until(match, () => named(ryuko) === 'musashiHit' && ryuko.age === 513);
    // PC 3849: type 2, toward g +30 over 30 ticks from her colour then (0);
    // PC 3850's op 0x23 keeps only its additive mode under the fader. The
    // tick ends at 29 ticks left: g = 30 × (100 − 96) / 100.
    expect(ryuko.fader).toMatchObject({ type: 2, left: 29, ticks: 30 });
    expect(ryuko.color).toEqual({ mode: 2, r: 0, g: 1, b: 0, fade: 0 });
    ticks(match, 29);
    // The last write, at 1 tick left, stays: 30 × 97 / 100.
    expect(ryuko.color).toEqual({ mode: 2, r: 0, g: 29, b: 0, fade: 0 });
    match.step();
    // PC 3857: type 1 back to 0 over 10 ticks from g 29; PC 3861 resets the
    // mode first, and the fader overwrites the offsets: 29 × 90 / 100.
    expect(ryuko).toMatchObject({ age: 543, fader: { type: 1, left: 9 } });
    expect(ryuko.color).toEqual({ mode: 0, r: 0, g: 26, b: 0, fade: 0 });
    ticks(match, 9);
    expect(ryuko.color.g).toBe(2);
  });

  it('misses Musashi out of reach and still spends the stock', () => {
    const { match, ryuko, target } = superMatch(300);
    match.step({ musashi: true });
    until(match, () => named(ryuko) !== 'musashi');
    expect(ryuko).toMatchObject({ action: 'idle', stock: 2 });
    expect(target.hp).toBe(LIFE);
    expect(animationDuration(RYUKO.musashi)).toBe(140);
  });

  it('passes Musashi over an opponent in a guard reaction (kind 0x2a, 0x40f168)', () => {
    for (const bits of [0, 0xc]) {
      const { match, ryuko, target } = superMatch(130);
      match.step({ musashi: true });
      until(match, () => ryuko.age === 51);
      Object.assign(target, { action: 'block', age: 0, reaction: bits });
      ticks(match, 2);
      expect(target.action).toBe(bits ? 'block' : 'superHeld');
    }
  });

  it('grabs an airborne victim with the IORI cancel Musashi’s slot-1 box (260)', () => {
    // Slot 0 (44, 10) ±(63, 10), kind 0x2a, skips the air; slot 1
    // (60, −130) ±(60, 55), kind 0x18, skips the ground.
    for (const y of [0, -150]) {
      const { match, ryuko, target } = superMatch(120);
      // Action 254 jumps straight into 260, whose boxes open at age 42.
      enter(match, ryuko, RYUKO.superCancel, 41);
      const action = y ? 'airHit' : 'hit';
      Object.assign(target, { action, age: 0, y, vy: 0, reaction: 8 });
      target.gravity = 0;
      ticks(match, 2);
      expect(target.action).toBe('superHeld');
    }
  });

  it('throws an axe with the hidden command until desperation, then rushes', () => {
    const axe = superMatch(250);
    axe.match.step({ blackRush: true });
    // Action 286 jumps to the axe throw (226) at 153 of 510 life or more.
    expect({ ...axe.ryuko, action: named(axe.ryuko) }).toMatchObject({
      action: 'axeThrow',
      stock: 3,
    });
    const { match, ryuko, target } = superMatch(200);
    ryuko.hp = 147;
    match.step({ blackRush: true });
    expect({ ...ryuko, action: named(ryuko) }).toMatchObject({
      action: 'blackRush',
      stock: 2,
    });
    until(match, () => named(ryuko) !== 'blackRush');
    // Strikes of 30, 13, 13, 13, 13, 13 and 30 source damage.
    expect(ryuko.hits).toBe(7);
    expect(target.hp).toBe(LIFE - 30 - 5 * 13 - 30);
    expect(animationDuration(RYUKO.blackRush)).toBe(270);
  });

  it('meets a guard with the time-stop guards (responses 78–80 → 168–172)', () => {
    const { match, ryuko, target } = superMatch(200);
    match.practice.partner = 'guard';
    // Guard before the super's entry stop freezes the partner.
    match.step();
    expect(target.action).toBe('guard');
    ryuko.hp = 147;
    match.step({ blackRush: true });
    const seen = new Set<string>();
    until(match, () => {
      seen.add(target.action);
      return named(ryuko) !== 'blackRush';
    });
    // Strikes 1–6 guard with 78 → 168; the finish guards with 25 → 154.
    expect([...seen].filter((action) => action !== 'guard')).toEqual([
      'timeStopGuard',
      'blockHeavy',
    ]);
    // Every box but the finish's (kind 4) is kind 6: all chip 20%.
    expect(target.hp).toBe(LIFE - 6 - 5 * 2 - 6);
  });

  it('needs all three stocks for the Mega Getter Beam cinematic', () => {
    const short = superMatch(150, 2);
    short.match.step({ megaBeam: true });
    expect({ ...short.ryuko, action: named(short.ryuko) }).toMatchObject({
      action: 'noSuper',
      stock: 2,
    });
    const { match, ryuko, target } = superMatch(150);
    match.step({ megaBeam: true });
    until(match, () => named(ryuko) === 'megaBeamHit');
    // Response 33 holds the victim in HIT SHOCK INFIN (88) during action 294.
    expect(target.action).toBe('shock');
    expect(ryuko.stock).toBe(0);
    // Every object that has stepped must be drawable; anime beam 296 has no
    // displays, and its first step only spawns 297 and 299 and ends it.
    const seen = new Set<unknown>();
    const drawable = () => {
      const stepped = match.effects.filter((e) => e.age >= 0);
      stepped.forEach((e) => seen.add(e.clip));
      expect(stepped.filter((e) => !animationDuration(e.clip, e.who))).toEqual(
        [],
      );
      return false;
    };
    until(match, () => drawable() || target.action === 'fly');
    until(match, () => drawable() || named(ryuko) !== 'megaBeamHit');
    expect([296, 297, 299].map((clip) => seen.has(clip))).toEqual([
      false,
      true,
      true,
    ]);
    // One shock hit, 39 hits from object 303, and its 40-damage finish.
    expect(target.hp).toBe(LIFE - 5 - 39 * 5 - 40);
    expect(animationDuration(RYUKO.megaBeamHit)).toBe(823);
  });

  it('carries the Getter Change Attack through toss, air catch, throw and beam', () => {
    const { match, ryuko, target } = superMatch(120);
    match.step({ changeAttack: true });
    until(match, () => named(ryuko) === 'changeAttackHit');
    expect(ryuko.age).toBe(0);
    expect(target.action).toBe('superHeld');
    // The DST spins (199, 217) end with response 31's toss at age 185.
    until(match, () => target.action === 'dstToss');
    expect(ryuko.age).toBe(185);
    until(match, () => target.action === 'superHeld');
    expect(ryuko.y).toBeLessThan(-700);
    until(match, () => target.action === 'launchAway');
    // Op 0x15 at PC 4808.
    expect(target.hp).toBe(LIFE - 40);
    until(match, () => ryuko.action === 'land');
    expect(target.hp).toBeLessThan(LIFE - 40);
  });

  it('loses the beam objects when Ryuko is hit', () => {
    const { match, ryuko, target } = superMatch(250);
    match.step({ getterBeam: true });
    // Behind Ryuko, the opponent is out of the beam and punches after the freeze.
    target.x = ryuko.x - 100;
    until(match, () => ryuko.age === 100);
    expect(match.effects.some((e) => e.slot === 7)).toBe(true);
    ticks(match, 1, {}, { punch: true });
    until(match, () => named(ryuko) !== 'getterBeam', 20);
    expect(match.effects.filter((e) => e.slot >= 7 && e.slot <= 9)).toEqual([]);
  });

  it('keeps a held victim stopped when its holder is struck, until a stop counts down', () => {
    const hold = (attackerStop: number) => {
      const { match, ryuko, target } = superMatch(130);
      match.step({ musashi: true });
      until(match, () => Boolean(target.held?.pose));
      // Op 0x07 stops the victim for good (+0x40 at -1, 0x41303a). A
      // struck holder's reaction adds its op 0x1a other-stop to that
      // (0x4136fb): -1 + 13 counts down 12 steps, the first this tick.
      ryuko.pending = { action: 'hit', stop: 13, attackerStop, power: 0 };
      const actions: string[] = [];
      for (let tick = 0; tick < 40; tick++) {
        match.step();
        actions.push(target.held?.pose ? 'held' : target.action);
      }
      return actions;
    };
    // Then it runs on from action 0's offset 1 (0x412fc5), past its end:
    // neutral, standing where it was held, and turns to face Ryuko, as
    // Musashi's hold (flag bit 4) faced it his way.
    expect(hold(13)).toEqual([
      ...Array(12).fill('held'),
      'idle',
      ...Array(10).fill('turn'),
      ...Array(17).fill('idle'),
    ]);
    // Without one, nothing frees it: no box can reach it (0x40e540).
    expect(hold(0)).toEqual(Array(40).fill('held'));
  });
});

describe('a fighter at rest below the floor (authored)', () => {
  // A blow the hit test finds him with as he falls is queued, and the motion
  // pass takes him past the floor; the next step enters the reaction before
  // its landing (0x41187f) could, and hit rapid's op 0x01 (83, PC 954) stops
  // him there, 16 px below the floor, as the B.R. CHAOS crowd's blows do.
  const sunk = () => {
    const match = new Match();
    const [ryuko] = match.fighters;
    Object.assign(ryuko, {
      action: 'jump',
      y: 16.2,
      vy: 19.37,
      gravity: 0.72,
      moving: 'velocity',
      pending: { action: 'hitRapid', stop: 0, attackerStop: 0, power: 0 },
    });
    match.step();
    expect(ryuko).toMatchObject({ action: 'hitRapid', y: 16.2, vy: 0 });
    for (let tick = 0; tick < 100 && ryuko.action === 'hitRapid'; tick++)
      match.step();
    return { match, ryuko };
  };

  it('stands on the floor once free, so his attacks come out', () => {
    // The engine lands only a fall (vy > 0) and reads ground commands only at
    // the floor itself (0x41079a): he could guard and jump, but never attack.
    const { match, ryuko } = sunk();
    expect(ryuko).toMatchObject({ action: 'idle', y: 0, vy: 0 });
    match.step({ punch: true });
    expect(named(ryuko)).toBe('punch');
  });

  it('still guards and jumps, now from the floor', () => {
    const { match, ryuko } = sunk();
    match.step({ guard: true });
    expect(ryuko).toMatchObject({ action: 'guard', y: 0 });
    match.step();
    match.step({ jump: true });
    expect(ryuko.action).toBe('takeoff');
  });

  it('stands on the floor the tick a hold below it lets him go', () => {
    // A hold with a positive y places its victim below the floor. A struck
    // holder's reaction adds its op 0x1a stop to the -1 op 0x07 left
    // (0x4136fb); counted down, the victim runs on into neutral (0x412fc5)
    // where the hold had him, and is put on the floor as he does.
    const match = new Match();
    const [ryuko] = match.fighters;
    Object.assign(ryuko, {
      action: 'superHeld',
      held: { pose: 1, flags: 0, x: 0, y: 80 },
      hitStop: 1,
      y: 120,
    });
    match.step();
    expect(ryuko).toMatchObject({ action: 'superHeld', y: 120 });
    match.step();
    expect(ryuko).toMatchObject({ action: 'idle', y: 0, vy: 0 });
    match.step({ punch: true });
    expect(named(ryuko)).toBe('punch');
  });

  it('leaves one rising from below the floor to his flight', () => {
    // vy < 0 is airborne whatever his y: only one at rest is put on it.
    const match = new Match();
    const [ryuko] = match.fighters;
    Object.assign(ryuko, {
      action: 'jump',
      y: 16,
      vy: -10,
      gravity: 0.72,
      moving: 'velocity',
    });
    match.step();
    expect(ryuko.action).toBe('jump');
    expect(ryuko.vy).toBeLessThan(0);
    expect(ryuko.y).toBeGreaterThan(0);
    expect(ryuko.y).toBeLessThan(16);
    for (let tick = 0; tick < 50 && ryuko.y >= 0; tick++) match.step();
    expect(ryuko.y).toBeLessThan(0);
  });
});

describe('IORI chain', () => {
  // The F key writes IORI's ↓← and P; each stage's op 0x24 reads them at age
  // 29 or 31 (PCs 3625, 3661). Press one tick before.
  const followUp = (f: Fighter) =>
    (named(f) === 'iori' && f.age === 28) ||
    (named(f) === 'iori2' && f.age === 30);
  it.each([1, -1] as const)(
    'plays all three strikes and the knockdown facing %i',
    (facing) => {
      for (const blocked of [false, true]) {
        const match = new Match();
        const [f, target] = match.fighters;
        f.x = facing === 1 ? 440 : 1480;
        target.x = f.x + facing * 220;
        const contacts: number[] = [];
        const actions = new Set<string>();
        for (let tick = 0; tick < 320; tick++) {
          match.step(
            {
              iori: tick === 0 || followUp(f),
            },
            { guard: blocked },
          );
          actions.add(named(f));
          if (hitEffects(match).some((e) => e.age === -1))
            contacts.push(match.ticks);
        }
        expect(actions).toEqual(new Set(['iori', 'iori2', 'iori3', 'idle']));
        expect(contacts).toEqual(blocked ? [22, 63, 102] : [22, 68, 112]);
        // Boxes of 15, 18 and 20 (kind 7), or 20% chip of each on guard.
        const damage = blocked ? 3 + 3 + 4 : 15 + 18 + 20;
        expect(f).toMatchObject({ hits: blocked ? 0 : 3, damage });
        expect(target).toMatchObject({
          hp: LIFE - damage,
          y: 0,
          action: blocked ? 'guard' : 'idle',
        });
      }
    },
  );

  it.each([1, -1] as const)(
    'preserves the three source lunge distances on whiff facing %i',
    (facing) => {
      const match = new Match();
      const [f, target] = match.fighters;
      f.x = facing === 1 ? 185 : 1735;
      target.x = f.x + facing * 800;
      const start = f.x;
      const stages: number[] = [];
      let previous = named(f);
      for (let tick = 0; tick < 140; tick++) {
        match.step({
          iori: tick === 0 || followUp(f),
        });
        if (
          named(f) !== previous &&
          ['iori2', 'iori3', 'idle'].includes(named(f))
        )
          stages.push((f.x - start) * facing);
        previous = named(f);
      }
      expect(stages[0]).toBeCloseTo(95.947266, 5);
      expect(stages[1] - stages[0]).toBeCloseTo(157.413483, 5);
      expect(stages[2] - stages[1]).toBeCloseTo(155.914307, 5);
      expect(f.action).toBe('idle');
      expect(f.hits).toBe(0);
      expect(hitEffects(match)).toHaveLength(0);
    },
  );

  it('reads a press during hit-stop at the check after the active display', () => {
    // After contact, the cancel window (PC 3603) scans every tick, and each
    // match of IORI's 40-tick command clears all but the last 20 ticks
    // (0x41073e): a press early in the hit-stop has lost its ↓← by age 29.
    for (const early of [true, false]) {
      const match = new Match();
      const [f, target] = match.fighters;
      f.x = 440;
      ticks(match, 22, { iori: true });
      // The victim, struck (0x4f), steps before Ryuko (0x51), so the
      // reaction the contact queued enters and stops him before his step,
      // which spends one.
      match.step();
      expect({ ...f, action: named(f) }).toMatchObject({
        action: 'iori',
        age: 21,
        hitStop: 14,
      });
      const positions = [f.x, target.x];
      ticks(match, early ? 1 : 11);
      match.step({ iori: true });
      ticks(match, early ? 12 : 2);
      expect(f).toMatchObject({ age: 21, hitStop: 0 });
      expect([f.x, target.x]).toEqual(positions);
      ticks(match, 7);
      expect({ ...f, action: named(f) }).toMatchObject({
        action: 'iori',
        age: 28,
      });
      match.step();
      expect({ ...f, action: named(f) }).toMatchObject(
        early ? { action: 'iori', age: 29 } : { action: 'iori2', age: 0 },
      );
    }
  });

  it('chains only at its checks, and a held button never chains or repeats', () => {
    for (const late of [false, true]) {
      const match = new Match();
      match.fighters[1].x = 1700;
      ticks(match, 58, { iori: true });
      expect({
        ...match.fighters[0],
        action: named(match.fighters[0]),
      }).toMatchObject({ action: 'iori', age: 57 });
      if (late) {
        match.step();
        // The finite recovery has ended: this is a new stage one, not stage two.
        match.step({ iori: true });
        expect({
          ...match.fighters[0],
          action: named(match.fighters[0]),
        }).toMatchObject({ action: 'iori', age: 0 });
      } else {
        ticks(match, 100, { iori: true });
        expect(match.fighters[0].action).toBe('idle');
      }
    }
    // The last check reads 20 ticks at age 54 (PC 3630). A press after it
    // stays buffered in IORI's 40-tick window and starts IORI again.
    for (const age of [54, 55]) {
      const late = new Match();
      late.fighters[1].x = 1700;
      late.step({ iori: true });
      ticks(late, age - 1);
      late.step({ iori: true });
      expect({
        ...late.fighters[0],
        action: named(late.fighters[0]),
      }).toMatchObject(
        age === 54 ? { action: 'iori2', age: 0 } : { action: 'iori', age },
      );
      if (age === 55) {
        ticks(late, 4);
        expect({
          ...late.fighters[0],
          action: named(late.fighters[0]),
        }).toMatchObject({ action: 'iori', age: 0 });
      }
    }
  });

  it.each([1, -1] as const)(
    'pulls the second-hit victim inward after its hold facing %i',
    (facing) => {
      const match = new Match();
      const [f, target] = match.fighters;
      Object.assign(f, { x: 960, facing });
      enter(match, f, RYUKO.iori2, 22);
      target.x = f.x + facing * 200;
      ticks(match, 2);
      expect(target).toMatchObject({ action: 'hitPull', hitStop: 15 });
      const start = target.x;
      ticks(match, 23);
      expect(target).toMatchObject({ age: 8, x: start });
      match.step();
      expect((target.x - start) * facing).toBeCloseTo(-9.654694, 5);
    },
  );

  it('slams an airborne finisher into a bounce, floor recovery, and get-up', () => {
    const match = new Match();
    const [f, target] = match.fighters;
    f.x = 530;
    enter(match, f, RYUKO.iori3, 20);
    Object.assign(target, {
      action: 'jump',
      y: -80,
      vy: 0,
      gravity: 0,
    });
    ticks(match, 2);
    expect(target).toMatchObject({
      action: 'launchDown',
      hitStop: 15,
      hp: LIFE - 20,
    });
    ticks(match, 23);
    expect(target).toMatchObject({ age: 8, y: -80, vx: 0, vy: 0 });
    match.step();
    expect(target.y).toBeCloseTo(-49.116974, 5);
    ticks(match, 2);
    // Past the floor, it lands at the next step (0x411810).
    expect(target.action).toBe('launchDown');
    expect(target.y).toBeGreaterThan(0);
    match.step();
    expect(target).toMatchObject({ action: 'slamBounce', y: 0 });
    ticks(match, 9);
    expect(target.y).toBe(0);
    match.step();
    expect(target.y).toBeCloseTo(-9.864578, 5);
    const seen = new Set<string>();
    for (let tick = 0; tick < 180; tick++) {
      seen.add(target.action);
      match.step({}, { jump: true, punch: true });
    }
    expect(seen).toEqual(
      new Set(['slamBounce', 'bounceDown', 'getUp', 'idle']),
    );
    expect(target).toMatchObject({ y: 0, hp: LIFE - 20 });
  });

  it.each([false, true])(
    'clears buffered follow-ups on interruption (trade=%s)',
    (trade) => {
      const match = new Match();
      const f = match.fighters[0];
      f.x = 530;
      for (let tick = 0; tick < 23; tick++)
        match.step(
          { iori: tick === 0 || tick === 2 },
          { kick: tick === (trade ? 14 : 0) },
        );
      expect(f.action).toBe('hit');
      expect(f.hits).toBe(trade ? 1 : 0);
      ticks(match, 160);
      expect(f.action).toBe('idle');
    },
  );

  it('has no air action and uses the normal KO path on a lethal finisher', () => {
    // In the air IORI's command has no action, so its P makes the air punch.
    const match = new Match();
    match.step({ jump: true });
    ticks(match, 20);
    match.step({ iori: true });
    expect(playing(match.fighters[0])).toBe(RYUKO.airPunch);
    const ko = new Match();
    ko.fighters[0].x = 530;
    enter(ko, ko.fighters[0], RYUKO.iori3, 20);
    // 60% of IORI 3's 20 at desperation life.
    ko.fighters[1].hp = 12;
    ticks(ko, 2);
    expect(ko.fighters[1]).toMatchObject({ action: 'down', hp: 0 });
    ticks(ko, ROUND_END_TICKS);
    expect(ko.fighters[1]).toMatchObject({ action: 'koLand', y: 0 });
  });

  it.each([1, -1] as const)(
    'keeps the chain bounded at the stage wall facing %i',
    (facing) => {
      const match = new Match();
      const [f, target] = match.fighters;
      target.x =
        facing === 1
          ? match.stageWidth * ART_SCALE - FIGHTER_MARGIN
          : FIGHTER_MARGIN;
      f.x = target.x - facing * 130;
      for (let tick = 0; tick < 220; tick++) {
        match.step({
          iori: tick === 0 || followUp(f),
        });
        expect(f.x).toBeGreaterThanOrEqual(FIGHTER_MARGIN);
        expect(f.x).toBeLessThanOrEqual(
          match.stageWidth * ART_SCALE - FIGHTER_MARGIN,
        );
      }
      expect(f.hits).toBe(3);
    },
  );

  it('finishes the airborne slam and bounce recovery after timeout', () => {
    const match = new Match('cpu');
    match.fighters[0].x = 530;
    enter(match, match.fighters[0], RYUKO.iori3, 20);
    Object.assign(match.fighters[1], {
      action: 'jump',
      y: -80,
      vy: 0,
      gravity: 0,
    });
    // The slam lands a tick before time-out: the round controller reads the
    // lives after the steps and before the hit test (0x408e50, 0x40ffc0).
    match.ticks = 5998;
    match.step({}, {});
    expect(match.winner).toBe(null);
    match.step({}, {});
    expect(match.fighters[1].action).toBe('launchDown');
    ticks(match, 2);
    expect(match.winner).toBe('player');
    untilResult(match);
    expect(match.fighters[1]).toMatchObject({ action: 'draw', y: 0 });
  });
});

describe('prototype training rules', () => {
  // Action 180 lunges 13 ticks at raw velocity 600 before its first strike.
  const LUNGE = 13 * 600 * (655 / 65536) * 1.5;
  it.each([1, -1] as const)(
    'holds the opponent through three spins of action 199, then tosses them facing %i',
    (facing) => {
      const match = new Match();
      const [attacker, target] = match.fighters;
      attacker.x = facing === 1 ? 550 : 410;
      target.x = facing === 1 ? 660 : 300;
      // A turning fighter (23/24) has no body box low enough to grab.
      attacker.facing = facing;
      target.facing = facing === 1 ? -1 : 1;
      // The grab box at age 7 queues the hold and Chuck Hit for the next
      // step.
      ticks(match, 9, { throw: true });
      // PC 2765: response 30 holds the victim 60 source pixels ahead.
      // CHUCK HIT's op 0x01 (PC 1730) drops it from rest at gravity 80 on
      // the floor too, and the response's queued CHUCK HIT runs it again,
      // so it sinks a second tick's motion and lands at the next step into
      // its display again (PC 1729), before action 199 holds it.
      const sink = 80 * (393 / 65536) * 1.5;
      expect({ ...attacker, action: named(attacker) }).toMatchObject({
        action: 'throw',
        age: 0,
      });
      expect(target).toMatchObject({
        action: 'superHeld',
        x: attacker.x + facing * 90,
        y: sink,
      });
      const poses = new Set<number>();
      const offsets = new Set<number>();
      const sunk: number[][] = [];
      // Chuck Hit tosses at its age 65 (PC 2769).
      for (let tick = 1; tick < 65; tick++) {
        match.step({ punch: true, jump: true }, { jump: true, dash: true });
        if (tick < 4) sunk.push([target.y, target.age]);
        expect(named(attacker)).toBe('throw');
        expect(target).toMatchObject({ action: 'superHeld', hp: LIFE });
        poses.add(animationFrame(RYUKO.throw, attacker.age).image);
        offsets.add(Math.round((target.x - attacker.x) * facing));
      }
      expect(sunk).toEqual([
        [2 * sink, 0],
        [0, 0],
        [0, 1],
      ]);
      expect(poses).toEqual(new Set([106, 107, 108, 110]));
      // Op 0x07 holds at 60, −10, −60 and 0 source pixels, scaled by 1.5.
      expect([...offsets]).toEqual([90, -15, -90, 0]);
      match.step();
      // PC 2769: response 31 at (14, −96) enters action 129, which launches
      // as it runs after Ryuko's script; PC 2770 deals 30.
      expect(target).toMatchObject({
        action: 'dstToss',
        x: attacker.x + facing * (21 + 200 * (655 / 65536) * 1.5),
        y: -144 - 3000 * (655 / 65536) * 1.5 + 90 * (393 / 65536) * 1.5,
        facing: -facing,
        hp: LIFE - 30,
      });
      // The grab and the toss.
      expect({ ...attacker, action: named(attacker) }).toMatchObject({
        action: 'throw',
        age: 65,
        hits: 2,
      });
      expect(animationFrame(RYUKO.throw, attacker.age).image).toBe(111);
    },
  );

  it.each([1, -1] as const)(
    'keeps bodies apart through throw recovery facing %i, easing out on wake-up',
    (facing) => {
      const match = new Match();
      const [attacker, target] = match.fighters;
      attacker.x = facing === 1 ? 550 : 410;
      target.x = facing === 1 ? 660 : 300;
      // A turning fighter (23/24) has no body box low enough to grab.
      attacker.facing = facing;
      target.facing = facing === 1 ? -1 : 1;
      ticks(match, 8, { throw: true });
      const seen = new Set<string>();
      for (let tick = 0; tick < 450; tick++) {
        const recovering = ['knockdown', 'getUp'].includes(target.action);
        const previousX = match.fighters.map((f) => f.x);
        match.step(
          target.action === 'getUp'
            ? {}
            : { right: facing === 1, left: facing === -1 },
          {},
        );
        seen.add(target.action);
        // The walker presses into the downed body's push box (knockdown ±26,
        // get-up ±40). Against the wall, get-up's wider box, met a tick late
        // as fighter 1's last box, opens 36 px of overlap at once, which the
        // push eases out a quarter per tick instead of snapping.
        if (['knockdown', 'getUp'].includes(target.action))
          expect((target.x - attacker.x) * facing).toBeGreaterThan(60);
        if (recovering)
          match.fighters.forEach((f, index) =>
            expect(Math.abs(f.x - previousX[index])).toBeLessThanOrEqual(13.5),
          );
      }
      expect(seen).toEqual(
        new Set([
          'superHeld',
          'dstToss',
          'tossBounce',
          'knockdown',
          'getUp',
          'idle',
        ]),
      );
      expect(target.hp).toBe(LIFE - 30);
    },
  );

  it.each([1, -1] as const)(
    'throws at the wall through recovery facing %i',
    (facing) => {
      for (const lethal of [false, true]) {
        const match = new Match();
        if (facing === -1) match.fighters.reverse();
        const direction = { right: facing === 1, left: facing === -1 };
        // Reach the actual wall through movement and body separation.
        ticks(match, 500, direction, direction);
        const target = match.fighters[1];
        if (lethal) target.hp = 18;
        match.step({ throw: true }, {});
        ticks(match, 449);
        expect(target.hp).toBe(lethal ? 0 : LIFE - 30);
        expect(target.action).toBe(lethal ? 'koLand' : 'idle');
      }
    },
  );

  it.each([1, -1] as const)(
    'throws through guard facing %i, then lands and gets up before accepting input',
    (facing) => {
      const match = new Match();
      const [attacker, target] = match.fighters;
      attacker.x = facing === 1 ? 550 : 660;
      target.x = facing === 1 ? 660 : 550;
      ticks(match, 9, { throw: true }, { guard: true });
      expect(named(attacker)).toBe('throw');
      expect(target.action).toBe('superHeld');
      ticks(match, 65 - 1, {}, { punch: true, jump: true });
      expect(target).toMatchObject({ action: 'superHeld', hp: LIFE });
      match.step();
      expect(target).toMatchObject({ action: 'dstToss', hp: LIFE - 30 });
      expect(attacker.hits).toBe(2);
      // Op 0x14 applies response 31 without the hit test; its effect word is 0.
      expect(hitEffects(match)).toHaveLength(0);
      // Action 129 flies at raw −200/−3000, gravity 90; landing bounces
      // through PC 1756 into 131, then knockdown.
      const releaseX = target.x;
      for (let tick = 0; tick < 200 && target.action !== 'knockdown'; tick++)
        match.step({}, { jump: true, punch: true });
      expect((target.x - releaseX) * facing).toBeGreaterThan(0);
      expect(target.y).toBe(0);
      expect(target.action).toBe('knockdown');
      ticks(match, animationDuration('knockdown') - 1, {}, { jump: true });
      expect(target.action).toBe('knockdown');
      match.step();
      expect(target.action).toBe('getUp');
      ticks(match, animationDuration('getUp') - 1);
      expect(target.action).toBe('getUp');
      match.step({}, { punch: true });
      expect(playing(target)).toBe(RYUKO.punch);
      expect(target.hp).toBe(LIFE - 30);
      expect(attacker.hits).toBe(2);
    },
  );

  it('whiffs out of range or against an airborne target without repeating a held throw', () => {
    for (const airborne of [false, true]) {
      const match = new Match();
      if (airborne) match.fighters[0].x = 550;
      ticks(match, 15, {}, { jump: airborne });
      ticks(match, 8, { throw: true });
      expect(named(match.fighters[0])).toBe('grab');
      ticks(match, 150, { throw: true });
      expect(match.fighters[0].action).toBe('idle');
      expect(match.fighters[1].hp).toBe(LIFE);
      expect(match.fighters[0].hits).toBe(0);
    }
    const match = new Match();
    ticks(match, 15, { jump: true });
    match.step({ throw: true });
    expect(match.fighters[0].action).toBe('jump');
  });

  it.each([
    ['grab', 7, 167, 168],
    ['dst', 4, 169, 170],
  ] as const)(
    "grabs when %s's op 0x18 box meets the idle body box",
    (move, startup, reached, missed) => {
      // Action 196's box (35, 6) ±(41, 3) (PC 2750) and, beyond the near
      // distance, 220's (37, 6) ±(40, 1) (PC 3189) against idle's (−1, −92)
      // ±(37, 102), both mirrored.
      for (const gap of [reached, missed]) {
        const match = new Match();
        const [attacker, target] = match.fighters;
        attacker.x = 600;
        target.x = 600 + gap;
        ticks(match, startup + 2, {
          [move === 'grab' ? 'throw' : 'dst']: true,
        });
        expect(target.action).toBe(gap === reached ? 'superHeld' : 'idle');
      }
    },
  );

  it.each([
    ['throw', 'punch', 4, true],
    ['throw', 'hit', 8, false],
    ['throw', 'block', 0xc, false],
    ['dst', 'hit', 8, true],
    ['dst', 'block', 0xc, false],
    ['throw', 'turn', 0, false],
    ['dst', 'turn', 0, false],
  ] as const)(
    '%s against a victim in %s (bits %i) grabs: %s',
    (control, state, bits, grabbed) => {
      // 0x40f010 skips a kind-0x80 box against +0x15e & 0xc == 8 (a hit
      // reaction) and a kind-8 box against 0xc (a guard reaction). Action
      // 196's box is kind 0xa8, 214's kind 8. A turn's body box (23, PC 252)
      // ends at y −1, above either box.
      const match = new Match();
      const [attacker, target] = match.fighters;
      attacker.x = 600;
      target.x = 720;
      ticks(match, control === 'throw' ? 7 : 4, { [control]: true });
      pose(match, target, state, 0);
      target.reaction = bits;
      ticks(match, 2);
      expect(target.action).toBe(grabbed ? 'superHeld' : state);
    },
  );

  it('lets strikes interrupt a grab and makes simultaneous grabs whiff fairly', () => {
    for (const attack of ['punch', 'throw'] as const) {
      const match = new Match();
      match.fighters[0].x = 550;
      // A punch pressed a tick earlier lands before the grab's own tick.
      if (attack === 'punch') match.step({}, { punch: true });
      ticks(match, 8, { throw: true }, { [attack]: true });
      expect(named(match.fighters[0])).toBe(
        attack === 'punch' ? 'hit' : 'grab',
      );
      expect(match.fighters[1].action).not.toBe('superHeld');
      expect(match.fighters[1].hp).toBe(LIFE);
    }
    // Action 196's grab tick (PC 2748) keeps only a kind-1 body box, so a
    // simultaneous punch passes through and the grab wins.
    const match = new Match();
    match.fighters[0].x = 550;
    ticks(match, 9, { throw: true }, { punch: true });
    expect(match.fighters[1].action).toBe('superHeld');
  });

  it.each([0, 20, 64])(
    'lets an axe pass through the thrower at hold tick %i',
    (age) => {
      // Chuck Hit (197) sets no op 0x19 body box, so nothing strikes it.
      const match = new Match();
      const [attacker, target] = match.fighters;
      attacker.x = 550;
      ticks(match, 9 + age, { throw: true });
      // The other side's axe (227), its box over Ryuko.
      spawn(match, 1, RYUKO.axe, { x: attacker.x + 50, y: -153, facing: -1 });
      match.step();
      expect({ ...attacker, action: named(attacker) }).toMatchObject({
        action: 'throw',
        hp: LIFE,
      });
      expect(target.action).toBe(age === 64 ? 'dstToss' : 'superHeld');
      expect(objects(match, RYUKO.axe)).toHaveLength(1);
    },
  );

  it('KOs the victim at a lethal throw toss, which lies without getting up', () => {
    const match = new Match();
    const [attacker, target] = match.fighters;
    attacker.x = 550;
    // 60% of the throw's 30 at desperation life.
    target.hp = 18;
    ticks(match, 9 + 65, { throw: true });
    expect(named(attacker)).toBe('throw');
    // The toss's op 0x15 (PC 2770) KOs the victim where it was tossed.
    expect(target).toMatchObject({ action: 'down', hp: 0, y: -144 });
    ticks(match, 2);
    expect(match.winner).toBe('player');
    untilResult(match);
    expect(target).toMatchObject({ action: 'koLand', y: 0 });
    expect(attacker.action).toBe('win');
  });

  it('protects knockdown and get-up after a throw from melee and projectile hits', () => {
    const match = new Match();
    const [attacker, target] = match.fighters;
    attacker.x = 550;
    ticks(match, 9 + 65, { throw: true });
    for (let tick = 0; tick < 200 && target.action !== 'knockdown'; tick++)
      match.step();
    expect(target.action).toBe('knockdown');
    const protectedTicks =
      animationDuration('knockdown') + animationDuration('getUp') - 1;
    for (let tick = 0; tick < protectedTicks; tick++) {
      // Keep attacks in range while the victim lies down and gets up.
      attacker.x = target.x - 100;
      // A fresh axe (227) each tick, its box over the victim.
      match.effects = match.effects.filter(
        (e) => objects(match, RYUKO.axe).indexOf(e) < 0,
      );
      spawn(match, 0, RYUKO.axe, { x: target.x - 80, y: target.y - 125 });
      match.step({ punch: tick % 2 === 0 });
      expect(target.hp).toBe(LIFE - 30);
    }
    expect(target.action).toBe('getUp');
    match.effects = [];
    // Out of reach of the attacker's latest punch.
    attacker.x = target.x - 400;
    match.step();
    expect(target.action).toBe('idle');
  });

  it.each([85, 140, 200])(
    'finishes recovery before a timeout pose at throw tick %i',
    (elapsed) => {
      const match = new Match('cpu');
      match.fighters[0].x = 550;
      ticks(match, elapsed, { throw: true });
      const target = match.fighters[1];
      expect(['dstToss', 'tossBounce', 'knockdown', 'getUp']).toContain(
        target.action,
      );
      match.ticks = 5999;
      match.step({}, {});
      expect(target.action).not.toBe('draw');
      untilResult(match);
      expect(target).toMatchObject({ action: 'draw', y: 0 });
    },
  );

  it('keeps a throw going through a time-out and inside the court', () => {
    for (const facing of [1, -1] as const) {
      const match = new Match('cpu');
      const [attacker, target] = match.fighters;
      attacker.x =
        facing === 1 ? WIDTH - FIGHTER_MARGIN - 110 : FIGHTER_MARGIN + 110;
      target.x = facing === 1 ? WIDTH - FIGHTER_MARGIN : FIGHTER_MARGIN;
      // A turning fighter (23/24) has no body box low enough to grab.
      attacker.facing = facing;
      target.facing = facing === 1 ? -1 : 1;
      ticks(match, 9, { throw: true });
      expect(target.action).toBe('superHeld');
      expect(target.x).toBeGreaterThanOrEqual(FIGHTER_MARGIN);
      expect(target.x).toBeLessThanOrEqual(WIDTH - FIGHTER_MARGIN);
      match.ticks = 5999;
      match.step({}, {});
      expect(target.action).toBe('superHeld');
      ticks(match, 2);
      expect(match.winner).toBe('draw');
      untilResult(match);
      expect(target).toMatchObject({ action: 'draw', y: 0, hp: LIFE - 30 });
    }
  });

  it('spawns the response effect at the box overlap before knockback, facing the strike', () => {
    for (const facing of [1, -1] as const) {
      for (const blocked of [false, true]) {
        const match = new Match();
        const [attacker, target] = match.fighters;
        attacker.x = facing === 1 ? 530 : 660;
        target.x = facing === 1 ? 660 : 530;
        const targetX = target.x;
        ticks(match, 8, { kick: true }, { guard: blocked });
        // Kick responses 1 and 22 name 339 and 370. Its box (92, −91) ±(60, 31)
        // spans the idle body box (−1, −92) ±(37, 102) across, so the overlap
        // centres on the body's x and the box's y.
        const clip = blocked ? 370 : 339;
        const x = targetX + facing * 1.5;
        expect(hitEffects(match)).toMatchObject([
          { clip, x, y: -136.5, age: -1, facing, z: 0x5d, owner: 0 },
        ]);
        // Reactions 73/149 slide only after their stop and impact display.
        expect(target.x).toBe(targetX);
        // Only 339 spawns streak 348, at its first step. The streak's own
        // first step rolls its op 0x20 chain, 38, 7719, 21238, 2437 from seed
        // 0: 38 % 3 mirrors, 7719 % 6 moves on to 349, 21238 % 5 mirrors,
        // 2437 % 4 stays.
        ticks(match, 2);
        expect(fightObjects(match).map((e) => e.clip)).toEqual(
          blocked ? [370] : [339, '349+17'],
        );
        ticks(match, animationDuration(clip) - 2);
        expect(hitEffects(match)).toMatchObject([{ clip, x }]);
        ticks(match, 1);
        expect(hitEffects(match)).toHaveLength(0);
        ticks(match, 20);
        expect((target.x - targetX) * facing).toBeGreaterThan(18);
      }
    }
  });

  it('rolls each streak and star branch of op 0x20 with the shared rand', () => {
    const streaks = new Set();
    const stars = new Set();
    for (let seed = 0; seed < 200; seed++) {
      const match = new Match('practice', false, seed);
      match.fighters[0].x = 530;
      match.fighters[1].x = 660;
      // 345 spawns the streak at its first step and small stars 351 at 4
      // and 14; each rolls at its own first step, the tick after.
      ticks(match, 10, { kick: true });
      streaks.add(fightObjects(match)[1].clip);
      ticks(match, 14);
      for (const { clip } of fightObjects(match))
        if (typeof clip === 'number' && clip > 350 && clip < 360)
          stars.add(clip);
    }
    // Three pose sets (348–350), each mirrored at offset 17; 351 falls through
    // to 356's flight or jumps to 352, 354 or 358, each with its trail object.
    expect(streaks).toEqual(
      new Set([348, '348+17', 349, '349+17', 350, '350+17']),
    );
    expect(stars).toEqual(new Set([351, 352, 354, 358, 353, 355, 357, 359]));
  });

  it('centres a crouching punch effect on its box and emits none on a whiff', () => {
    const match = new Match();
    ticks(match, 45, { punch: true });
    expect(hitEffects(match)).toHaveLength(0);
    match.fighters[0].x = 530;
    match.step();
    ticks(match, 15, { crouch: true, punch: true });
    // Response 3 names 340; the box (96, −89) ±(60, 24) lies within the body.
    expect(hitEffects(match)).toMatchObject([{ clip: 340, y: -133.5 }]);
  });

  it('keeps both hit effects when hits trade and finishes them after a KO', () => {
    const match = new Match();
    match.fighters[0].x = 530;
    // Each punch meets the other's 120% body box: 12, or 7 at desperation.
    match.fighters.forEach((f) => {
      f.hp = 7;
    });
    ticks(match, 8, { punch: true }, { punch: true });
    expect(hitEffects(match)).toMatchObject([
      { clip: 339, x: 661.5, age: -1, facing: 1, owner: 0 },
      { clip: 339, x: 528.5, age: -1, facing: -1, owner: 1 },
    ]);
    // The round controller reads the lives after the next steps.
    expect(match.winner).toBe(null);
    ticks(match, 3);
    expect(match.winner).toBe('draw');
    ticks(match, 18);
    expect(hitEffects(match)).toHaveLength(2);
    match.step();
    expect(hitEffects(match)).toHaveLength(0);
    expect(fightObjects(new Match())).toHaveLength(0);
  });

  it('spawns the axe response effects for hits and blocks', () => {
    for (const blocked of [false, true]) {
      const match = new Match();
      ticks(match, 40, { axe: true }, { guard: blocked });
      // Responses 50 and 25 name 340 and 370, at the axe box's height.
      expect(hitEffects(match)).toMatchObject([
        { clip: blocked ? 370 : 340, y: -148.5 },
      ]);
      // Action 227's box deals 30 and, as kind 6, chips 20% on guard.
      expect(match.fighters[1].hp).toBe(LIFE - (blocked ? 6 : 30));
    }
  });

  it.each([1, -1] as const)(
    'launches a fast dash hop after startup and lands without repeating facing %i',
    (facing) => {
      for (const backwards of [false, true]) {
        const match = new Match();
        const [f, target] = match.fighters;
        f.x = facing === 1 ? 440 : 520;
        target.x = facing === 1 ? 775 : 185;
        const start = f.x;
        const input = {
          dash: true,
          left: backwards && facing === 1,
          right: backwards && facing === -1,
        };
        match.step(input);
        const action = backwards ? RYUKO.backdash : RYUKO.dash;
        const startup = backwards ? 10 : 5;
        expect(playing(f)).toBe(action);
        ticks(match, startup - 1, input);
        expect(f.x).toBe(start);
        expect(f.y).toBe(0);
        ticks(match, 6, input);
        expect(playing(f)).toBe(action);
        expect(f.y).toBeLessThan(-10);
        expect((f.x - start) * facing).toBeCloseTo(
          backwards ? -44.975281 : 80.955505,
          5,
        );
        let landed = false;
        // Each lands into Dash F lend (15, handler slot 1 at PCs 170/180).
        for (let i = 0; i < 80; i++) {
          match.step(input, {});
          if (playing(f) === RYUKO.dashLand) {
            landed = true;
            break;
          }
          expect(playing(f)).toBe(action);
        }
        expect(landed).toBe(true);
        expect(f.y).toBe(0);
        expect(Math.abs(f.x - start)).toBeGreaterThan(150);
        ticks(match, 8, { dash: true });
        expect(f.action).toBe('idle');
      }
    },
  );

  it.each([1, -1] as const)(
    'matches complete source ground-dash travel and airtime facing %i',
    (facing) => {
      for (const backwards of [false, true]) {
        const match = new Match();
        const [f, target] = match.fighters;
        // Far enough that the dash never reaches the target's push box, and
        // near enough that the back dash stays inside the camera walls.
        f.x = facing === 1 ? 440 : 760;
        target.x = f.x + facing * 500;
        const start = f.x;
        match.step({
          dash: true,
          left: backwards && facing === 1,
          right: backwards && facing === -1,
        });
        ticks(match, backwards ? 9 : 4);
        let flight = 0;
        let apex = 0;
        while (playing(f) !== RYUKO.dashLand && flight < 80) {
          match.step();
          flight++;
          apex = Math.max(apex, -f.y);
        }
        // PCs 169/182: vx 900/-500, vy -500/-900, gravity 90. The step
        // after the motion that reaches the floor lands it (0x411810).
        expect(flight).toBe(backwards ? 34 : 19);
        expect((f.x - start) * facing).toBeCloseTo(
          backwards ? -247.364044 : 242.866516,
          5,
        );
        expect(apex).toBeCloseTo(backwards ? 105.78186 : 31.032944, 5);
        expect(f.vx).toBe(0);
        ticks(match, 20);
        expect(f.x).toBeCloseTo(
          start + facing * (backwards ? -247.364044 : 242.866516),
          5,
        );
      }
    },
  );

  it.each([1, -1] as const)(
    'keeps incoming jump momentum until the air-dash launch facing %i',
    (facing) => {
      const match = new Match();
      const [f, target] = match.fighters;
      f.x = facing === 1 ? 185 : 775;
      target.x = facing === 1 ? 775 : 185;
      match.step({ jump: true, right: facing === 1, left: facing === -1 });
      ticks(match, 20);
      match.step({ dash: true, left: facing === 1, right: facing === -1 });
      const x = f.x;
      const y = f.y;
      expect(playing(f)).toBe(RYUKO.airBackdash);
      // The jump moved from its launch tick (PC 54): 14 ticks of gravity 80.
      expect(f.vx * facing).toBeCloseTo(5.996704, 5);
      expect(f.vy).toBeCloseTo(-10.914001, 5);
      ticks(match, 2);
      expect((f.x - x) * facing).toBeCloseTo(11.993408, 5);
      expect(f.y - y).toBeCloseTo(-19.669189, 5);
      const launchY = f.y;
      match.step();
      expect(f.x).toBeCloseTo(x, 5);
      expect(f.vx * facing).toBeCloseTo(-11.993408, 5);
      expect(f.vy).toBe(0);
      expect(f.y).toBe(launchY);
    },
  );

  it.each([1, -1] as const)(
    'carries recovered air-dash velocity through level travel and falling facing %i',
    (facing) => {
      for (const backwards of [false, true]) {
        const match = new Match();
        const [f, target] = match.fighters;
        const direction = facing * (backwards ? -1 : 1);
        f.x = direction === 1 ? (backwards ? 300 : 185) : backwards ? 660 : 775;
        target.x = facing === 1 ? 775 : 185;
        match.step({ jump: true });
        ticks(match, 32);
        match.step({
          dash: true,
          left: backwards && facing === 1,
          right: backwards && facing === -1,
        });
        const start = f.x;
        const entryHeight = f.y;
        const action = backwards ? RYUKO.airBackdash : RYUKO.airDash;
        expect(playing(f)).toBe(action);
        ticks(match, 2);
        expect(f.x).toBe(start);
        expect(f.y - entryHeight).toBeCloseTo(-3.897858, 5);
        const height = f.y;
        match.step();
        expect((f.x - start) * direction).toBeCloseTo(11.993408, 5);
        expect(animationFrame(action, f.age).image).toBe(backwards ? 46 : 45);
        // Actions 16/17: raw velocity +/-800 for 30/20 level ticks.
        ticks(match, backwards ? 19 : 29);
        expect((f.x - start) * direction).toBeCloseTo(
          backwards ? 239.868164 : 359.802246,
          5,
        );
        expect(f.y).toBe(height);
        match.step();
        expect(f.y - height).toBeCloseTo(0.719604, 5);
        // The ten recovery ticks restore gravity, retaining horizontal velocity.
        ticks(match, 9);
        expect((f.x - start) * direction).toBeCloseTo(
          backwards ? 359.802246 : 479.736328,
          5,
        );
        expect(f.y - height).toBeCloseTo(39.578247, 5);
        expect(playing(f)).toBe(action);
        match.step();
        // Then the fall (7) it jumps to, still acting: the guard control, which
        // only a free fighter reads, waits for the landing (0x40f3c2).
        const driftStart = f.x;
        match.step({ guard: true });
        expect(playing(f)).toBe(action);
        expect((f.x - driftStart) * direction).toBeCloseTo(11.993408, 5);
        expect(f.y).toBeGreaterThan(height + 39.578247);
        ticks(match, 100);
        expect(f.y).toBe(0);
        expect(f.vx).toBe(0);
        const landedX = f.x;
        ticks(match, 20);
        expect(f.x).toBe(landedX);
      }
    },
  );

  it.each([1, -1] as const)(
    'finishes the whole air dash past the opponent facing %i',
    (facing) => {
      const match = new Match();
      const [f, target] = match.fighters;
      f.x = facing === 1 ? 300 : 1620;
      target.x = facing === 1 ? 660 : 1260;
      match.step({ jump: true });
      ticks(match, 32);
      match.step({ dash: true });
      const start = f.x;
      let elapsed = 0;
      while (f.action !== 'land' && elapsed < 100) {
        match.step();
        elapsed++;
      }
      // The step after the floor lands it (0x411810).
      expect(elapsed).toBe(63);
      // 30 level ticks + 30 falling ticks at raw velocity 800.
      expect((f.x - start) * facing).toBeCloseTo(719.604492, 5);
      expect(f.vx).toBe(0);
      expect(f.hp).toBe(LIFE);
      expect(target.hp).toBe(LIFE);
    },
  );

  it('keeps projectiles active beyond the original viewport edge', () => {
    const match = new Match();
    match.fighters[0].x = 1100;
    match.fighters[1].x = 1460;
    ticks(match, 40, { axe: true });
    expect(match.fighters[1].hp).toBe(LIFE - 30);
    // The axe box's leading 13 pixels overlap the body box from x 1406.
    const [effect] = hitEffects(match);
    expect(effect.clip).toBe(340);
    expect(effect.x).toBeCloseTo(1412.702, 3);
  });

  it('eases the camera halfway to the fighters each tick, within the stage (0x40b022)', () => {
    const match = new Match();
    const [player, target] = match.fighters;
    // Until the first step it sits on its aim, 320 source pixels left of and
    // above the midpoint: here the stage's left end and the floor.
    expect([match.cameraX, match.cameraY]).toEqual([0, 0]);
    match.step();
    player.x = 525;
    target.x = 885;
    // The aim is now 470 − 320 = 150 source pixels, and the camera keeps
    // moving through round endings.
    const xs: number[] = [];
    for (const winner of [null, null, 'player', 'draw'] as const) {
      match.winner = winner;
      match.step();
      xs.push(match.cameraX / 1.5);
    }
    expect(xs).toEqual([75, 112, 131, 140]);
    const at = (positions: [number, number, number, number]) => {
      const fresh = new Match();
      [fresh.fighters[0].x, fresh.fighters[0].y] = positions;
      [fresh.fighters[1].x, fresh.fighters[1].y] = positions.slice(2);
      return [fresh.cameraX, fresh.cameraY];
    };
    // Vertically it aims 320 above the midpoint, so it rises once the pair's
    // midpoint is 120 source pixels (180 arena) off the floor.
    expect(at([900, -300, 1260, 0])).toEqual([600, 0]);
    expect(at([900, -600, 1260, 0])).toEqual([600, -120]);
    expect(at([900, -2000, 1260, -2000])).toEqual([600, -720]);
    expect(at([FIGHTER_MARGIN, 0, 885, 0])).toEqual([0, 0]);
    expect(
      at([1035, 0, match.stageWidth * ART_SCALE - FIGHTER_MARGIN, 0]),
    ).toEqual([match.stageWidth * ART_SCALE - WIDTH, 0]);
  });

  it('holds both fighters inside walls 50 and 590 source pixels from the camera (0x40fba2)', () => {
    const match = new Match();
    const [player, target] = match.fighters;
    match.step();
    expect(match.cameraX).toBe(0);
    for (let tick = 0; tick < 300; tick++)
      match.step({ left: true }, { right: true });
    // Pulling apart, they meet the walls 540 source pixels apart, and the
    // camera settles on their midpoint.
    expect(target.x - player.x).toBe(540 * 1.5);
    expect(player.x - match.cameraX).toBe(FIGHTER_MARGIN);
    expect(target.x - match.cameraX).toBe(WIDTH - FIGHTER_MARGIN);
  });

  it('ends a low air dash on landing before its recovery clip finishes', () => {
    const match = new Match();
    const [f, target] = match.fighters;
    f.x = 185;
    target.x = 775;
    // Rising, as no air command comes within 50 source pixels of the floor
    // on the way down (0x410096).
    Object.assign(f, { action: 'jump', y: -10, vy: -5, gravity: 0.72 });
    match.step({ dash: true });
    ticks(match, 2);
    const height = f.y;
    ticks(match, 30);
    expect(f.y).toBe(height);
    while (f.y < 0) {
      expect(playing(f)).toBe(RYUKO.airDash);
      match.step();
    }
    // Before its fall (age 43) the dash sets no landing handler, so the next
    // step's landing ends it (0x411810) and the free state takes over.
    expect(playing(f)).toBe(RYUKO.airDash);
    match.step();
    expect(f.action).toBe('idle');
    expect(f.vx).toBe(0);
    const landedX = f.x;
    ticks(match, 20);
    expect(f.x).toBe(landedX);
  });

  it('takes no air dash within 50 source pixels of the floor on the way down (0x410096)', () => {
    const match = new Match();
    const f = match.fighters[0];
    match.step({ jump: true });
    ticks(match, 65);
    match.step({ dash: true });
    expect(f.action).toBe('jump');
  });

  it.each([1, 10])(
    'falls after an air dash is interrupted at age %i',
    (age) => {
      const match = new Match();
      const [f, target] = match.fighters;
      match.step({ jump: true });
      ticks(match, 32);
      match.step({ dash: true });
      ticks(match, age - 1);
      target.x = f.x + 100;
      target.y = f.y;
      target.vy = target.gravity = 0;
      strike(match, target, RYUKO.airPunch);
      ticks(match, 2);
      expect(f.action).toBe('airHitHeavy');
      expect(f.hitStop).toBe(15);
      const height = f.y;
      const x = f.x;
      ticks(match, 14);
      expect(f.y).toBe(height);
      expect(f.x).toBe(x);
      // The tick the stop runs out moves by hit 76's first op 0x01 (PC 816),
      // which replaced the dash's motion either way as it entered.
      match.step();
      expect(f.y - height).toBeCloseTo(-100 * (655 / 65536) * 1.5, 6);
      ticks(match, 100);
      expect(f.y).toBe(0);
      expect(f.vx).toBe(0);
    },
  );

  it('clamps a backdash at the wall while completing its hop', () => {
    const match = new Match();
    match.fighters[0].x = FIGHTER_MARGIN + 5;
    ticks(match, 20, { left: true, dash: true });
    expect(match.fighters[0].x).toBe(FIGHTER_MARGIN);
    expect(match.fighters[0].y).toBeLessThan(0);
    ticks(match, 80, { dash: true });
    expect(match.fighters[0].action).toBe('idle');
  });

  it.each([-1, 0, 1] as const)(
    'keeps the jump arc with a held takeoff direction %i, then released input',
    (direction) => {
      const match = new Match();
      const [f, target] = match.fighters;
      f.x = direction === -1 ? 775 : direction === 1 ? 185 : 480;
      target.x = direction === -1 ? 185 : 775;
      const start = f.x;
      const held = {
        left: direction === -1,
        right: direction === 1,
      };
      match.step({ jump: true, ...held });
      ticks(match, 8, held);
      // Action 4's op 0x01 follows the takeoff display (PC 54), and the
      // motion pass moves the jump on that tick.
      expect(f.x - start).toBeCloseTo(direction * 5.996704, 5);
      expect(f.action).toBe('jump');
      let apex = 0;
      let flight = 0;
      while (f.action !== 'land' && flight < 100) {
        // Holding through takeoff does not dash; releasing preserves momentum.
        match.step(flight < 15 ? held : {});
        apex = Math.max(apex, -f.y);
        flight++;
      }
      expect(flight).toBe(direction ? 58 : 60);
      expect(apex).toBeCloseTo(direction ? 295.6375 : 317.5255, 3);
      expect(f.x - start).toBeCloseTo(direction * 347.8088, 3);
      const landingX = f.x;
      ticks(match, 20);
      expect(f.x).toBe(landingX);
    },
  );

  it.each(['punch', 'kick', 'guard'] as const)(
    'preserves jump travel during aerial %s',
    (control) => {
      const match = new Match();
      match.fighters[0].x = 185;
      match.fighters[1].x = 775;
      match.step({ jump: true, right: true });
      ticks(match, 12);
      match.step({ [control]: true });
      const start = match.fighters[0].x;
      ticks(match, 10, { [control]: true });
      expect(match.fighters[0].x - start).toBeCloseTo(59.967, 3);
    },
  );

  it.each([-1, 0, 1] as const)(
    'selects double-jump direction %i after its brief pause',
    (direction) => {
      const match = new Match();
      const f = match.fighters[0];
      f.x = 480;
      match.fighters[1].x = 775;
      match.step({ jump: true, right: true });
      ticks(match, 20);
      match.step({
        jump: true,
        left: direction === -1,
        right: direction === 1,
      });
      const start = f.x;
      const height = f.y;
      // Jump 2 (10–12) holds still for three ticks (PC 124), then PCs
      // 129/144/159 set raw ±400 and −1300/−1200 with gravity 80, which the
      // motion pass (0x40f910) applies on that tick.
      ticks(match, 2);
      expect(f.x).toBe(start);
      expect(f.y).toBe(height);
      match.step();
      expect(f.vy).toBeCloseTo(
        (direction ? -1200 : -1300) * (655 / 65536) * 1.5 +
          80 * (393 / 65536) * 1.5,
        5,
      );
      expect(f.y - height).toBeCloseTo(f.vy, 5);
      ticks(match, 5);
      expect(f.x - start).toBeCloseTo(direction * 35.9802, 3);
    },
  );

  it.each(['dash', 'drill'] as const)(
    'replaces jump momentum with aerial %s motion',
    (control) => {
      const match = new Match();
      const f = match.fighters[0];
      f.x = 185;
      match.fighters[1].x = 775;
      match.step({ jump: true, right: true });
      ticks(match, 20);
      match.step({ [control]: true });
      const start = f.x;
      const height = f.y;
      ticks(match, 10);
      expect(f.x - start).toBeCloseTo(control === 'dash' ? 107.940674 : 0, 5);
      expect(f.y - height).toBeCloseTo(control === 'dash' ? -19.669189 : 0, 5);
      ticks(match, 150);
      const landedX = f.x;
      ticks(match, 20);
      expect(f.x).toBe(landedX);
      expect(f.y).toBe(0);
    },
  );

  it.each([1, -1] as const)(
    'double-taps either direction to dash relative to facing %i',
    (facing) => {
      for (const direction of [1, -1]) {
        const match = new Match();
        if (facing === -1) match.fighters.reverse();
        const input = { left: direction === -1, right: direction === 1 };
        match.step(input);
        expect(match.fighters[0].action).toBe(
          direction === facing ? 'walk' : 'backwalk',
        );
        // DASH F and B: the direction, neutral, then the direction again,
        // all within 13 ticks.
        ticks(match, 11);
        match.step(input);
        expect(playing(match.fighters[0])).toBe(
          direction === facing ? RYUKO.dash : RYUKO.backdash,
        );
        const start = match.fighters[0].x;
        ticks(match, 16, input);
        expect((match.fighters[0].x - start) * direction).toBeGreaterThan(25);
      }
    },
  );

  it('needs a neutral tick between the taps, all within the window', () => {
    for (const between of [
      Array<Input>(12).fill({}),
      [{ left: true }],
      [{ right: true, crouch: true }],
      'clear',
    ] as const) {
      const match = new Match();
      match.step({ right: true });
      if (between === 'clear') match.clearInput();
      else between.forEach((input) => match.step(input));
      match.step({ right: true });
      expect(playing(match.fighters[0])).not.toBe(RYUKO.dash);
    }
    const held = new Match();
    ticks(held, 20, { right: true });
    expect(held.fighters[0].action).toBe('walk');
  });

  it.each([1, -1] as const)(
    'double-taps either direction for an air dash relative to facing %i',
    (facing) => {
      for (const direction of [1, -1]) {
        const match = new Match();
        const [f, target] = match.fighters;
        f.x = 960;
        target.x = f.x + facing * 300;
        match.step({ jump: true });
        ticks(match, 25);
        const input = { left: direction === -1, right: direction === 1 };
        match.step(input);
        match.step();
        match.step(input);
        expect(playing(f)).toBe(
          direction === facing ? RYUKO.airDash : RYUKO.airBackdash,
        );
        const start = f.x;
        ticks(match, 6, input);
        expect((f.x - start) * direction).toBeCloseTo(47.97363, 4);
      }
    },
  );

  it('ignores simultaneous directions in the air and needs neutral between taps', () => {
    const match = new Match();
    match.step({ jump: true });
    ticks(match, 20);
    match.step({ left: true, right: true });
    expect(match.fighters[0].action).toBe('jump');
    match.step({ right: true });
    expect(match.fighters[0].action).toBe('jump');
    match.step();
    match.step({ right: true });
    expect(playing(match.fighters[0])).toBe(RYUKO.airDash);
  });

  it('takes only one air dash per flight', () => {
    const match = new Match();
    match.step({ jump: true });
    ticks(match, 25);
    match.step({ left: true });
    match.step();
    match.step({ left: true });
    expect(playing(match.fighters[0])).toBe(RYUKO.airBackdash);
    // Into its fall (7) at age 33, whose window (0–250) refuses DASH F (254).
    ticks(match, 33);
    match.step({ right: true });
    match.step();
    match.step({ right: true });
    expect(playing(match.fighters[0])).toBe(RYUKO.airBackdash);
  });

  it('allows one double jump and one air dash per flight and resets both on landing', () => {
    const match = new Match();
    const f = match.fighters[0];
    match.step({ jump: true });
    ticks(match, 15);
    match.step({ jump: true });
    expect(playing(f)).toBe(RYUKO.doubleJump);
    const pauseHeight = f.y;
    expect(f.vy).toBe(0);
    ticks(match, 2, { jump: true });
    expect(f.y).toBe(pauseHeight);
    match.step();
    expect(f.y).toBeLessThan(pauseHeight);
    // Its window (PC 130, levels 1–254) refuses another Jump 2 (255).
    match.step({ jump: true });
    expect(playing(f)).toBe(RYUKO.doubleJump);
    match.step({ dash: true });
    expect(playing(f)).toBe(RYUKO.airDash);
    const height = f.y;
    ticks(match, 20);
    // Two more ticks of Jump 2's rise (raw −1300, gravity 80 from its age 3,
    // now its ages 6 and 7), then PC 205's level flight.
    expect(f.y - height).toBeCloseTo(
      -2 * 1300 * (655 / 65536) * 1.5 + 9 * 80 * (393 / 65536) * 1.5,
      5,
    );
    // Into its fall (7) at age 43, which refuses the air dash (254).
    ticks(match, 43 - 20);
    match.step({ dash: true });
    expect(playing(f)).toBe(RYUKO.airDash);
    ticks(match, 150);
    expect(f.y).toBe(0);
    // Landing frees it, and a jump takes a double jump again.
    match.step({ jump: true });
    ticks(match, 15);
    match.step({ jump: true });
    expect(playing(f)).toBe(RYUKO.doubleJump);
  });

  it.each([1, -1] as const)(
    'stops a forward air dash at the wall facing %i, then falls off the cornered body',
    (facing) => {
      const match = new Match();
      const [f, target] = match.fighters;
      target.x =
        facing === 1
          ? match.stageWidth * ART_SCALE - FIGHTER_MARGIN
          : FIGHTER_MARGIN;
      f.x = target.x - facing * 110;
      match.step({ jump: true }, {});
      ticks(match, 32);
      match.step({ dash: true }, {});
      expect(playing(f)).toBe(RYUKO.airDash);
      expect(f.y).toBeLessThan(-120);
      for (let age = 0; age < 42; age++) {
        const previousX = f.x;
        match.step({}, {});
        expect((f.x - previousX) * facing).toBeGreaterThanOrEqual(0);
        expect(Math.abs(f.x - previousX)).toBeLessThanOrEqual(12);
      }
      // The dash box (−76 ±27) passes over the idle body (−92 ±102) to the
      // wall. The fall (7) it jumps to at age 43 pushes with its own box (−3,
      // −141) ±(39, 52) (PC 96), which clears that body until the jumper
      // comes down to it at age 53. Sharing x, the push then moves the jumper
      // off a quarter of their overlap, in whole source pixels; the idle body
      // faces left there, as one at or right of its target does (0x40e6b5).
      expect(f.x).toBe(target.x);
      while (f.x === target.x) match.step({}, {});
      expect(f).toMatchObject({ branch: RYUKO.airDash, age: 53 });
      expect(target.facing).toBe(-1);
      expect((target.x - f.x) * facing).toBe(facing === 1 ? 27 : 27.75);
    },
  );

  // Chains follow op 0x24: punch 1 and kick 1 enter 179/187 on contact, which
  // check for P or K at their eighth tick; punch 2 and kick 2 check after
  // their strikes. Each check needs a fresh press after a neutral frame.
  function chainMatch(gap = 130) {
    const match = new Match();
    const [f, target] = match.fighters;
    target.x = f.x + gap;
    return { match, f, target };
  }

  it('chains punch 1 or kick 1 into either second attack only after contact', () => {
    for (const first of ['punch', 'kick'] as const)
      for (const second of ['punch', 'kick'] as const)
        for (const guard of [false, true]) {
          const { match, f } = chainMatch();
          match.step({ [first]: true }, { guard });
          while (named(f) === first) match.step({}, { guard });
          // Op 0x02 slots 2 and 3 enter the branch on a hit or a block.
          expect([named(f), f.age]).toEqual([`${first}Hit`, 0]);
          const contact = match.ticks;
          match.step({ [second]: true }, { guard });
          while (named(f) === `${first}Hit`) match.step({}, { guard });
          // After the 10-tick contact stop and the branch's 8-tick display.
          expect([named(f), f.age]).toEqual([`${second}2`, 0]);
          expect(match.ticks - contact).toBe(18);
        }
    // A whiff has no branch, so the same presses do nothing, though one in
    // P's 10-tick window before the punch ends starts another.
    const end = animationDuration(RYUKO.punch);
    for (const last of [end - 10, end - 9]) {
      const { match, f } = chainMatch(400);
      match.step({ punch: true });
      for (let tick = 1; tick <= end; tick++)
        match.step({ punch: (tick % 4 === 0 && tick < 20) || tick === last });
      expect(named(f)).toBe(last === end - 10 ? 'idle' : 'punch');
    }
  });

  it.each([
    ['on the check', (t: number) => ({ punch: t === 19 }), true],
    ['after the check', (t: number) => ({ punch: t === 20 }), false],
    ['a tick after contact', (t: number) => ({ punch: t === 1 }), true],
    // The window's first tick has no earlier neutral frame inside it.
    ['at contact', (t: number) => ({ punch: t === 0 }), false],
    [
      'holding forward',
      (t: number) => ({ right: true, punch: t === 5 }),
      false,
    ],
    ['after neutral', (t: number) => ({ right: t < 3, punch: t === 5 }), true],
  ] as const)(
    'reads a chain press %s against the 20-tick window of 179',
    (_, input, chains) => {
      // Punch 1 connects at tick 7, queuing 179 for tick 8, which checks 18
      // ticks later.
      const { match, f } = chainMatch();
      const seen = new Set<string>();
      for (let tick = 0; tick < 40; tick++) {
        const pressed = input(tick - 7);
        match.step({ ...pressed, punch: tick === 0 || pressed.punch });
        seen.add(named(f));
      }
      expect(seen.has('punchHit')).toBe(true);
      expect(seen.has('punch2')).toBe(chains);
    },
  );

  it.each([
    // Press 13 falls in the first 10-tick window; press 12 has no neutral
    // frame inside it, so only the 30-tick check at 33 accepts it.
    ['punch2', 13, 21],
    ['punch2', 12, 33],
    ['punch2', 27, 27],
    ['kick2', 26, 26],
    ['kick2', 27, null],
  ] as const)(
    'cancels %s into punch 3 or kick 3 for a press at age %i, hit or miss',
    (first, press, switchAge) => {
      for (const second of ['punch', 'kick'] as const) {
        const { match, f } = chainMatch(600);
        enter(match, f, RYUKO[first]);
        let switched: number | null = null;
        for (let age = 1; age <= 60 && named(f) === first; age++) {
          match.step({ [second]: age === press });
          if (named(f) === `${second}3`) switched = age;
        }
        expect(switched).toBe(switchAge);
      }
    },
  );

  it("hops twice on punch 3's landing handlers, then slides into the strike", () => {
    // Action 181: PC 2434 hops at raw 300/-400 with gravity 110, and its
    // landing handler (slot 1, PC 2433) jumps to 181 + 11. After two ticks
    // PC 2440 hops at 300/-300 with gravity 120, landing into 181 + 18 (PC
    // 2439); PC 2447 slides at raw 500 until PC 2457. The motion pass
    // (0x40f910) moves each hop from the tick its op 0x01 runs.
    const raw = (655 / 65536) * 1.5;
    const acc = (393 / 65536) * 1.5;
    const { match, f } = chainMatch(1200);
    enter(match, f, RYUKO.punch2, 19);
    match.step({});
    match.step({ punch: true });
    expect(f).toMatchObject({ action: 'script', branch: RYUKO.punch3, age: 0 });
    expect(f.y).toBeCloseTo(-400 * raw + 110 * acc, 6);
    const x = f.x;
    const heights: number[] = [];
    const branches: unknown[] = [];
    let strike = 0;
    for (let tick = 1; tick <= 41; tick++) {
      match.step({});
      heights.push(f.y);
      branches.push(f.branch);
      if (!strike && f.box?.damage) strike = tick;
    }
    const airborne = heights.map((y) => y < 0);
    const ticks = (from: number, to: number) => airborne.slice(from - 1, to);
    // Each hop's motion takes it past the floor a tick before the step that
    // lands it (0x411810).
    expect(ticks(1, 10).every(Boolean)).toBe(true);
    expect(ticks(11, 13).some(Boolean)).toBe(false);
    expect(ticks(14, 20).every(Boolean)).toBe(true);
    expect(ticks(21, 41).some(Boolean)).toBe(false);
    expect(branches[11]).toBe('181+11');
    expect(branches[21]).toBe('181+18');
    expect(Math.min(...heights.slice(0, 10))).toBeCloseTo(-15.2015, 3);
    // Twelve and eight ticks at 300 (the first already taken), then 13 at 500.
    expect(f.x - x).toBeCloseTo(19 * 300 * raw + 13 * 500 * raw, 3);
    // Its box (PC 2454) opens at 181 + 18's age 14, 36 ticks after entry.
    expect(strike).toBe(22 + 14);
  });

  it('plays a full punch string on hit with the recovered timing', () => {
    const { match, f, target } = chainMatch();
    const sequence: [number, string][] = [];
    let previous = 'idle';
    for (let tick = 0; tick < 200; tick++) {
      match.step([0, 10, 50].includes(tick) ? { punch: true } : {});
      if (named(f) !== previous) sequence.push([tick, named(f)]);
      previous = named(f);
    }
    // Punch 1's contact queues 179 for the next tick. The lunge of 180
    // carries punch 2 back into range after 73's slide.
    expect(sequence).toEqual([
      [0, 'punch'],
      [8, 'punchHit'],
      [26, 'punch2'],
      [57, 'punch3'],
      // Punch 3's two hops (12, then 2 + 8, each landing the step after the
      // floor) and 181 + 18's 57 ticks (6, 8, 5, 30 and 8: PC 2460 shows
      // 30), plus the 15-tick stop of its slam.
      [151, 'idle'],
    ]);
    // Punch 1, punch 2's first strike, then punch 3.
    expect(f.hits).toBe(3);
    expect(target.hp).toBe(LIFE - 10 - 5 - 35);
  });

  it('returns to idle after a whiff without repeating a held button', () => {
    for (const control of ['punch', 'kick'] as const) {
      const { match, f } = chainMatch(400);
      match.step({ [control]: true });
      ticks(match, animationDuration(RYUKO[control]) - 1, { [control]: true });
      expect(named(f)).toBe(control);
      match.step({ [control]: true });
      expect(f.action).toBe('idle');
      ticks(match, 100, { [control]: true });
      expect(f.action).toBe('idle');
    }
  });

  it.each([false, true])(
    'freezes both fighters on each drill contact without repeating damage (guard=%s)',
    (guarded) => {
      for (const facing of [1, -1] as const) {
        const match = new Match();
        const [f, target] = match.fighters;
        f.x = facing === 1 ? FIGHTER_MARGIN : WIDTH - FIGHTER_MARGIN;
        target.x = f.x + facing * 270;
        const contacts: number[] = [];
        ticks(match, 24, { drill: true }, { guard: guarded });
        contacts.push(match.ticks);
        // The target, struck (0x4f), steps before Ryuko (0x51), so the
        // reaction the contact queued enters and stops them both, Ryuko
        // before his step, which spends one.
        match.step({}, { guard: guarded });
        expect(target.action).toBe(guarded ? 'blockHeavy' : 'hitHeavy');
        const frozen = match.fighters.map(({ y, vx, vy, age, airAge }) => ({
          y,
          vx,
          vy,
          age,
          airAge,
        }));
        const centre = f.x + target.x;
        let gap = (target.x - f.x) * facing;
        const hp = target.hp;
        // The tick each stop runs out moves (0x412390, 0x40f963): Ryuko's
        // a tick before the target's.
        for (let tick = 0; tick < (guarded ? 8 : 13); tick++) {
          match.step({}, { guard: guarded });
          expect(
            match.fighters.map(({ y, vx, vy, age, airAge }) => ({
              y,
              vx,
              vy,
              age,
              airAge,
            })),
          ).toEqual(frozen);
          // Hit stop skips motion, not the push (0x40f963, 0x40fcbc): the
          // bodies ease apart evenly.
          expect(f.x + target.x).toBe(centre);
          expect((target.x - f.x) * facing).toBeGreaterThanOrEqual(gap);
          gap = (target.x - f.x) * facing;
          expect(target.hp).toBe(hp);
          expect(hitEffects(match).some((e) => e.age === -1)).toBe(false);
        }
        for (; match.ticks < 210;) {
          match.step({}, { guard: guarded });
          if (hitEffects(match).some((e) => e.age === -1)) {
            contacts.push(match.ticks);
            if (contacts.length === 6) {
              // The finisher uses response 18 / action 80: 13 ticks, not 15,
              // the first spent by the step it stops.
              match.step({}, { guard: guarded });
              const age = f.age;
              ticks(match, guarded ? 9 : 12, {}, { guard: guarded });
              expect(f.age).toBe(age);
              match.step({}, { guard: guarded });
              expect(f.age).toBe(age + 1);
            }
          }
        }
        expect(contacts).toEqual(
          guarded ? [24, 40, 56, 72, 88, 104] : [24, 45, 66, 87, 108, 129],
        );
        // Boxes of 5, 5, 5, 5, 7 and 8 (kind 7): each chips 1 on guard.
        expect(target.hp).toBe(LIFE - (guarded ? 6 : 35));
        expect(f.action).toBe('idle');
      }
    },
  );

  it.each([
    ['punch2', [18, 34, 50], ['hit', 'hit', 'hitHeavy']],
    ['kick3', [15, 21, 27, 33, 39, 45, 51, 57], Array(8).fill('hitRapid')],
    ['airKick', [15, 38, 61], ['airHitHeavy', 'airHitHeavy', 'airHitHeavy']],
  ] as const)(
    'uses the recovered per-hit cadence for %s',
    (action, expectedTicks, expectedReactions) => {
      const match = new Match();
      const [f, target] = match.fighters;
      // An air-hit victim drifts 13 px per strike; the air kick reaches 148.5.
      target.x = f.x + (action === 'airKick' ? 120 : 140);
      if (action === 'airKick') {
        f.y = target.y = -80;
        f.vy = target.vy = -8;
      }
      enter(match, f, RYUKO[action]);
      const contacts: number[] = [];
      const reactions: string[] = [];
      for (let tick = 0; tick < 120; tick++) {
        match.step();
        if (hitEffects(match).some((e) => e.age === -1)) {
          contacts.push(match.ticks);
          // The reaction the contact queued.
          reactions.push((target.pending as { action: string }).action);
        }
      }
      expect(contacts).toEqual(expectedTicks);
      expect(reactions).toEqual(expectedReactions);
    },
  );

  it('keeps a missed drill on its original clock', () => {
    const match = new Match();
    const [f, target] = match.fighters;
    target.y = -1000;
    target.gravity = 0;
    ticks(match, 60, { drill: true });
    expect(f.age).toBe(59);
    expect(f.hits).toBe(0);
    expect(f.hitStop).toBe(0);
    expect(hitEffects(match)).toEqual([]);
  });

  it.each([false, true])(
    'pauses the aerial drill attacker for eight ticks and its victim by contact outcome (guard=%s)',
    (guarded) => {
      const match = new Match();
      const [f, target] = match.fighters;
      f.y = -100;
      enter(match, f, RYUKO.airDrill, 22);
      target.x = f.x + 150;
      match.step({}, { guard: guarded });
      // The contact queues the spin's hit or guard handler and the
      // reaction, which enter at the next step: the handler's records stop
      // Ryuko eight ticks, that one's motion included.
      match.step({}, { guard: guarded });
      const contact = { x: f.x, y: f.y, age: f.age };
      for (let tick = 1; tick <= 7; tick++) {
        match.step({}, { guard: guarded });
        expect({ x: f.x, y: f.y, age: f.age }).toEqual(contact);
        expect(target.age).toBe(guarded ? Math.max(0, tick - 3) : 0);
      }
      // The tick the stop runs out moves, before the next step.
      match.step({}, { guard: guarded });
      expect(f.x).toBeGreaterThan(contact.x);
      expect(f.y).toBeGreaterThan(contact.y);
      expect(f.age).toBe(contact.age);
      expect(target.age).toBe(guarded ? 5 : 0);
    },
  );

  it.each([
    // Hit 73 slides from its fifth tick, so punch 2 drifts between strikes;
    // its last strike selects 75. Guards 149/163 slide after the last strike.
    ['punch2', [18, 24, 30], 36, 3 * 5, [0, 4.198], 222.778, 95.947],
    // Air hit 76 rises for five ticks, then flies back at raw 300 (PC 823);
    // air guard 158 slides at raw 450, speeding up, out of the next strike.
    [
      'airKick',
      [15, 23, 31],
      87,
      3 * 4,
      [0, 8.968, 17.936],
      182.177,
      243.271,
      [15],
    ],
  ] as const)(
    'gives %s one contact per strike, then its reaction motion',
    (
      action,
      ages,
      image,
      damage,
      drift,
      hitShift,
      guardShift,
      guardAges: readonly number[] = ages,
    ) => {
      for (const facing of [1, -1] as const)
        for (const guarded of [false, true]) {
          const match = new Match();
          const [f, target] = match.fighters;
          f.x = facing === 1 ? 420 : 1500;
          f.facing = facing;
          target.x =
            f.x +
            facing *
              ((action === 'airKick' ? 120 : 140) +
                (action === 'punch2' ? LUNGE : 0));
          const targetX = target.x;
          if (action === 'airKick') {
            f.y = target.y = -80;
            f.vy = target.vy = -8;
          }
          enter(match, f, RYUKO[action]);
          const contacts: number[] = [];
          for (let tick = 0; tick < 120; tick++) {
            match.step({}, { guard: guarded });
            const impact = hitEffects(match).find((e) => e.age === -1);
            if (impact) {
              if (contacts.length < ages.length - 1)
                expect((target.x - targetX) * facing).toBeCloseTo(
                  guarded ? 0 : (drift[contacts.length] ?? 0),
                  3,
                );
              contacts.push(f.age);
              expect(animationFrame(RYUKO[action], f.age).image).toBe(image);
              expect(impact.clip === 370).toBe(guarded);
            }
          }
          expect(contacts).toEqual(guarded ? guardAges : ages);
          expect(f.hits).toBe(guarded ? 0 : ages.length);
          expect(f.damage).toBe(guarded ? 0 : damage);
          expect(target.hp).toBe(guarded ? LIFE : LIFE - damage);
          expect((target.x - targetX) * facing).toBeCloseTo(
            !guarded
              ? hitShift
              : typeof guardShift === 'number'
                ? guardShift
                : guardShift[facing === 1 ? 0 : 1],
            3,
          );
        }
    },
  );

  it('pushes with kick 3’s leg box through all eight strikes (PCs 2617–2622)', () => {
    // PC 2617 sets body slot 1, a push box (57, −56) ±(57, 65), before the
    // eight calls of 190 (PC 2619), and PC 2622 clears it after them. It
    // shoves the victim on as the first strike opens, a quarter of the
    // overlap in whole source pixels; beam hit 83 then slides at raw 150
    // with +10 (PC 954), 11.604 per strike, while a guard is shoved again at
    // the second strike, then holds its place.
    for (const facing of [1, -1] as const)
      for (const guarded of [false, true]) {
        const match = new Match();
        const [f, target] = match.fighters;
        f.x = facing === 1 ? 420 : 1500;
        f.facing = facing;
        target.x = f.x + facing * 140;
        const targetX = target.x;
        enter(match, f, RYUKO.kick3);
        const contacts: number[] = [];
        const drift: number[] = [];
        for (let tick = 0; tick < 120; tick++) {
          match.step({}, { guard: guarded });
          if (hitEffects(match).some((e) => e.age === -1)) {
            contacts.push(f.age);
            drift.push((target.x - targetX) * facing);
          }
        }
        expect(contacts).toEqual([15, 21, 27, 33, 39, 45, 51, 57]);
        const pushed = facing === 1 ? 21.375 : 21;
        expect(drift[0]).toBe(pushed);
        if (guarded) {
          expect(drift.slice(1).every((x) => x === pushed + 21)).toBe(true);
          expect(target.hp).toBe(LIFE);
        } else {
          expect(drift[2] - drift[1]).toBeCloseTo(11.604, 3);
          expect(f).toMatchObject({ hits: 8, damage: 8 * 4 });
        }
        expect((target.x - targetX) * facing).toBeCloseTo(
          guarded ? (facing === 1 ? 246.641 : 246.266) : 143.163,
          3,
        );
      }
  });

  it.each([
    ['punch2', 21, 24],
    ['airKick', 19, 23],
    ['kick3', 18, 21],
  ] as const)(
    'does not hit during the gaps in %s',
    (action, gapAge, nextAge) => {
      const match = new Match();
      const [f, target] = match.fighters;
      const { reach } = firstStrike('ryuko', RYUKO[action], 'ryuko');
      // enter() runs the entry's records without its motion tick: 12 of the
      // lunge's 13.
      target.x =
        f.x + reach + 2 + (action === 'punch2' ? (LUNGE * 12) / 13 : 0);
      if (action === 'airKick') {
        f.y = target.y = -80;
        f.vy = target.vy = -8;
      }
      enter(match, f, RYUKO[action]);
      ticks(match, gapAge - 1);
      // Move the target into range during the inactive gap, including in air.
      target.x -= 2.8;
      match.step();
      expect(f.hits).toBe(0);
      ticks(match, nextAge - gapAge);
      expect(f.hits).toBe(1);
    },
  );

  it.each([1, -1] as const)(
    'uses the recovered ground drill movement phases facing %i',
    (facing) => {
      // Action 207: PC 2912 starts the lunge at 110ms; 2947 slows at
      // 590ms; 2954 stops at 690ms. Positions include the web's 1.5 art scale.
      for (const [age, displacement] of [
        [10, 0],
        [11, 13.492584],
        [22, 13.492584],
        [23, 13.492584],
        [58, 13.492584],
        [59, 1.499176],
        [68, 1.499176],
        [69, 0],
        [88, 0],
      ]) {
        const match = new Match();
        const [f, target] = match.fighters;
        f.x = facing === 1 ? 300 : 660;
        f.facing = facing;
        target.x = WIDTH - f.x;
        enter(match, f, RYUKO.drill, age - 1);
        const start = f.x;
        match.step({ left: facing === 1, right: facing === -1 }, {});
        expect((f.x - start) * facing).toBeCloseTo(displacement, 5);
        expect(named(f)).toBe('drill');
      }
    },
  );

  it.each([1, -1] as const)(
    'dives forward after aerial drill startup and stops on landing facing %i',
    (facing) => {
      const match = new Match();
      const [f, target] = match.fighters;
      f.x = facing === 1 ? FIGHTER_MARGIN : WIDTH - FIGHTER_MARGIN;
      target.x = WIDTH - f.x;
      f.y = -200;
      f.action = 'jump';
      match.step({ drill: true }, {});
      const startX = f.x;
      const startY = f.y;
      ticks(match, 21);
      expect([f.x, f.y]).toEqual([startX, startY]);
      match.step();
      expect((f.x - startX) * facing).toBeCloseTo(11.993408, 5);
      expect(f.y - startY).toBeCloseTo(14.99176, 5);
      // PC 2971 jumps into spin 209, which the timeline continues.
      expect([named(f), f.age]).toEqual(['airDrill', 22]);
      ticks(match, 12);
      expect((f.x - startX) * facing).toBeCloseTo(155.914307, 5);
      expect(f.y).toBeLessThan(0);
      match.step();
      // Past the floor, it lands at the next step (0x411810).
      expect([named(f), f.y > 0]).toEqual(['airDrill', true]);
      match.step();
      expect(named(f)).toBe('drillLand');
      expect([f.y, f.vy]).toEqual([0, 0]);
      const landedX = f.x;
      ticks(match, 23);
      expect(f.x).toBe(landedX);
      expect(f.action).toBe('idle');
      expect(f.hits).toBe(0);
    },
  );

  it.each([false, true])(
    'pauses the aerial dive on contact then resumes with a steeper follow-up (guard=%s)',
    (guarded) => {
      const match = new Match();
      const [f, target] = match.fighters;
      f.y = -100;
      enter(match, f, RYUKO.airDrill, 22);
      target.x = f.x + 150;
      match.step({}, { guard: guarded });
      // The contact queues spin 209's hit or guard handler (PCs 2979–2980)
      // for the next step, which its stop holds in place.
      match.step({}, { guard: guarded });
      expect(playing(f)).toBe(guarded ? '209+23' : '209+12');
      const contact = { x: f.x, y: f.y };
      ticks(match, 7, {}, { guard: guarded });
      expect({ x: f.x, y: f.y }).toEqual(contact);
      // The tick the stop runs out moves, then the spin's first step.
      match.step({}, { guard: guarded });
      expect(f.x - contact.x).toBeCloseTo(11.993408, 5);
      expect(f.y - contact.y).toBeCloseTo(14.99176, 5);
      match.step({}, { guard: guarded });
      expect(f.y - contact.y).toBeCloseTo(2 * 14.99176, 4);
      const transitionY = f.y;
      match.step({}, { guard: guarded });
      expect(f.y - transitionY).toBeCloseTo(22.48764, 5);
      // PC 2997's op 0x14 lifts the hit victim to (100, −20), into action
      // 135 again, and guard 163 slides back; stage 2's box meets either at
      // once, queuing its hit handler 209 + 42 or its guard handler 209 + 43
      // (PCs 3008–3009).
      match.step({}, { guard: guarded });
      expect(playing(f)).toBe(guarded ? '209+43' : '209+42');
      expect(target.action).toBe(guarded ? 'blockRapid' : 'drillDown');
      // Stage 1's 20 and stage 2's 5 (kind 6), or 20% chips of them.
      expect(target.hp).toBe(LIFE - (guarded ? 4 + 1 : 20 + 5));
    },
  );

  it.each([1, -1] as const)(
    'keeps drill movement inside the wall without crossing the opponent facing %i',
    (facing) => {
      for (const airborne of [false, true]) {
        const match = new Match();
        const [f, target] = match.fighters;
        target.x =
          facing === 1
            ? match.stageWidth * ART_SCALE - FIGHTER_MARGIN
            : FIGHTER_MARGIN;
        f.x = target.x - facing * 100;
        f.facing = facing;
        if (airborne) f.y = -80;
        if (airborne) enter(match, f, RYUKO.airDrill, 22);
        else enter(match, f, RYUKO.drill);
        for (let tick = 0; tick < 210; tick++) {
          match.step({}, { guard: true });
          expect(f.x).toBeGreaterThanOrEqual(FIGHTER_MARGIN);
          expect(f.x).toBeLessThanOrEqual(
            match.stageWidth * ART_SCALE - FIGHTER_MARGIN,
          );
          // Pressed into the cornered body's push box, never through it.
          expect((target.x - f.x) * facing).toBeGreaterThan(75);
        }
        expect(f.action).toBe('idle');
        // Every guarded box chips 20% (kind 6 or 7), at least 1: from −80,
        // two stages strike before the drill lands.
        expect(target.hp).toBe(LIFE - (airborne ? 4 + 1 : 6));
        const endX = f.x;
        ticks(match, 20);
        expect(f.x).toBe(endX);
      }
    },
  );

  it.each(['drill', 'airDrill'] as const)(
    'stops %s travel when interrupted',
    (action) => {
      const match = new Match();
      const [f, target] = match.fighters;
      f.x = 900;
      target.x = f.x + 150;
      if (action === 'airDrill') f.y = -40;
      // The ground drill before its lunge, or the air drill's first spin.
      enter(match, f, RYUKO[action], action === 'drill' ? 10 : 22);
      strike(match, target, RYUKO.punch);
      ticks(match, 2);
      // The drilling pose's body box takes 120% of the punch's 10.
      expect(f.hp).toBe(LIFE - 12);
      expect(f.action).toBe(action === 'drill' ? 'hit' : 'airHit');
      const interruptedX = f.x;
      ticks(match, 120);
      // Only the reaction moves the drill: hit 73's slide (−280 for 20 ticks),
      // or air hit 74's flight (−300 with ax 1 from age 5), kept through
      // action 7's gravity-80 fall.
      expect(interruptedX - f.x).toBeCloseTo(
        action === 'drill' ? 20 * 280 * (655 / 65536) * 1.5 : 147.56,
        2,
      );
      expect(f.action).toBe('idle');
    },
  );

  it.each([-40, -300])(
    'continues aerial drill contact stages until landing from y=%i',
    (height) => {
      for (const facing of [1, -1] as const)
        for (const guarded of [false, true]) {
          const match = new Match();
          const [f, target] = match.fighters;
          f.x = facing === 1 ? 420 : 540;
          f.facing = facing;
          target.x = f.x + facing * 100;
          f.y = target.y = height;
          enter(match, f, RYUKO.airDrill, 22);
          const damage: number[] = [];
          const contacts: number[] = [];
          let queued = false;
          for (let tick = 0; tick < 120; tick++) {
            const hp = target.hp;
            match.step({ punch: true }, { guard: guarded });
            // Each contact's handler enters at the next step.
            if (queued) {
              expect(String(f.branch)).toMatch(DRILL_CONTACT);
              expect(fighterPose(f).image).toBe(136);
            }
            const impact = hitEffects(match).find((e) => e.age === -1);
            queued = Boolean(impact);
            if (impact) {
              contacts.push(tick + 1);
              damage.push(hp - target.hp);
              expect(impact.clip === 370).toBe(guarded);
            }
          }
          // Each stage strikes 11 ticks after the last: the handler enters,
          // stops eight ticks, the last of which moves, then two more. From
          // −40 the drill lands first. Response 56 → action 135 drives a hit
          // victim down, but its nine stop ticks hold it in reach of each
          // stage until the drill lands. An air guard selects 80 → 172,
          // which falls from rest at gravity 70 (PC 2323); its body box (−4,
          // −120, ±37, ±73) leaves the diving box's reach after two stages.
          expect(contacts).toEqual(
            height === -40 ? [1] : guarded ? [1, 12] : [1, 12, 23, 34, 45],
          );
          // Stage boxes of 20, 5, 3 and 1 (kind 6), or 20% chips of them.
          expect(damage).toEqual(
            guarded
              ? height === -40
                ? [4]
                : [4, 1]
              : height === -40
                ? [20]
                : [20, 5, 3, 1, 1],
          );
          expect(f.hits).toBe(guarded ? 0 : contacts.length);
          expect(f.action).toBe('idle');
          expect(f.y).toBe(0);
        }
    },
  );

  it('returns a third-stage spin (211) that passes without contact to 210', () => {
    const match = new Match();
    const [f, target] = match.fighters;
    f.y = -300;
    target.x = f.x + 600;
    // Stage 2's hit branch (210 + 12): eight stop ticks and a two-tick
    // display, then 211's spin (box 1) for six; without contact, PC 3060
    // jumps back to 210 (box 3).
    enter(match, f, RYUKO.airDrillSpin2, 0, 12);
    ticks(match, 8 + 2);
    expect(f.box?.damage).toBe(1);
    ticks(match, 5);
    expect(f.box?.damage).toBe(1);
    match.step();
    expect(f.box?.damage).toBe(3);
    target.x = f.x + 130;
    target.y = f.y;
    match.step();
    expect(target.hp).toBe(LIFE - 3);
    // Its hit queues stage 2's hit branch again.
    expect(f.pending).toEqual({ key: '210+12' });
  });

  it('holds aerial drill startup, keeps missed spins armed, and recovers only on landing', () => {
    const match = new Match();
    const [f, target] = match.fighters;
    f.y = -200;
    f.action = 'jump';
    match.step({ drill: true }, {});
    const height = f.y;
    ticks(match, 21, { punch: true });
    expect(f.y).toBe(height);
    expect(named(f)).toBe('airDrill');
    ticks(match, 7);
    expect([named(f), f.age]).toEqual(['airDrill', 28]);
    expect(f.hits).toBe(0);
    target.x = f.x + 130;
    match.step();
    expect(target.hp).toBe(LIFE - 20);
    match.step();
    expect(playing(f)).toBe('209+12');
    // A spin still strikes from where the last motion left it, so a stop
    // can hold it past the floor until its next step lands it (0x411810).
    for (let i = 0; i < 100 && named(f).startsWith('airDrill'); i++)
      match.step();
    expect(named(f)).toBe('drillLand');
    ticks(match, 23);
    expect(f.action).toBe('idle');
  });

  it.each([0, 1])(
    'cancels fighter %i’s aerial drill stages when a simultaneous strike interrupts it',
    (index) => {
      const match = new Match();
      const f = match.fighters[index];
      const target = match.fighters[1 - index];
      f.x = index === 0 ? 420 : 540;
      target.x = f.x + f.facing * 100;
      f.y = target.y = -80;
      enter(match, f, RYUKO.airDrill, 22);
      strike(match, target, RYUKO.airPunch);
      match.step({}, {});
      // Both attacking poses take 120%: the air punch's 15 and the spin's 20.
      expect([f.hp, target.hp]).toEqual([LIFE - 18, LIFE - 24]);
      // The reactions queued take both at their next steps, before either
      // hit handler.
      match.step({}, {});
      expect(f.action).toBe('airHitHeavy');
      expect([f.hitStop, target.hitStop]).toEqual([15, 15]);
      ticks(match, 100);
      expect([f.hits, target.hits]).toEqual([1, 1]);
      expect([f.hp, target.hp]).toEqual([LIFE - 18, LIFE - 24]);
    },
  );

  // The round phase stays 1 after a KO, so a move's later strikes hit the
  // falling fighter again, which enters KO NORMAL 2nd (61, PC 595).
  it.each([
    ['punch2', 3],
    ['airKick', 1],
    ['kick3', 8],
    ['drill', 6],
    ['airDrill', 2],
  ] as const)(
    'keeps striking with %s after a lethal first strike: %i hits',
    (action, hits) => {
      const match = new Match();
      const [f, target] = match.fighters;
      f.x = 500;
      target.x = 640;
      target.hp = 1;
      if (action.startsWith('air')) {
        f.y = target.y = -80;
        f.vy = target.vy = -8;
      }
      // The air drill from its first spin's box.
      pose(match, f, action, action === 'airDrill' ? 22 : 0);
      const seen = new Set<string>();
      for (let tick = 0; tick < 1000 && !match.resultReady; tick++) {
        match.step();
        seen.add(target.action);
      }
      expect(match.winner).toBe('player');
      expect(f.hits).toBe(hits);
      expect(seen.has('koAgain')).toBe(hits > 1);
      expect(target).toMatchObject({ action: 'koLand', hp: 0 });
      expect(f.action).toBe('win');
    },
  );

  it('lands six drill hits at extended range and uses the aerial drill landing recovery', () => {
    const match = new Match();
    match.fighters[1].x = 570;
    ticks(match, 210, { drill: true });
    expect(match.fighters[1].hp).toBe(LIFE - 35);
    expect(match.fighters[0].hits).toBe(6);
    expect(match.fighters[0].action).toBe('idle');
    // The finisher launched the opponent (response 18 → 80); bring it back.
    for (let i = 0; i < 200 && match.fighters[1].action !== 'idle'; i++)
      match.step();
    match.fighters[1].x = match.fighters[0].x + 112;
    match.step({ jump: true });
    ticks(match, 40);
    match.step({ drill: true });
    expect(named(match.fighters[0])).toBe('airDrill');
    for (let i = 0; i < 100 && named(match.fighters[0]) !== 'drillLand'; i++)
      match.step();
    expect(named(match.fighters[0])).toBe('drillLand');
    // Spin 209's landing handler (PC 2978) plays Drill Lend (212).
    ticks(match, animationDuration(RYUKO.drillLand) - 1);
    expect(named(match.fighters[0])).toBe('drillLand');
    match.step();
    expect(match.fighters[0].action).toBe('idle');
  });

  it.each([1, -1] as const)(
    'times six drill contacts to the spin poses, blocks all six, and launches on the finisher facing %i',
    (facing) => {
      for (const guarded of [false, true]) {
        const match = new Match();
        const [f, target] = match.fighters;
        f.x = facing === 1 ? 185 : match.stageWidth * ART_SCALE - 185;
        target.x = f.x + facing * 270;
        const targetX = target.x;
        const contacts: number[] = [];
        const reactions = new Set<string>();
        match.step({ drill: true }, { guard: guarded });
        for (let tick = 0; tick < 210; tick++) {
          match.step({ drill: true }, { guard: guarded });
          reactions.add(target.action);
          const impact = hitEffects(match).find((e) => e.age === -1);
          if (impact) {
            contacts.push(f.age);
            expect(animationFrame(RYUKO.drill, f.age).image).toBe(121);
            expect(impact.clip === 370).toBe(guarded);
            // From age 13 the drill's forward push box, (44, −74) ±(38, 86),
            // shoves the target ahead of the lunge: 34.5 before the first
            // strike, then 47.25 between strikes (Ryuko's stop runs out a
            // tick before the target's), all landing 163.6 apart.
            expect((target.x - targetX) * facing).toBeCloseTo(
              34.5 + 47.25 * (contacts.length - 1),
              3,
            );
            expect((target.x - f.x) * facing).toBeCloseTo(163.6, 0);
          }
        }
        expect(contacts).toEqual([23, 29, 35, 41, 47, 53]);
        // The last strike selects 18 → 80 (launch), or guard 28/29 → 159/161.
        expect(
          [...reactions].filter((a) => !['idle', 'turn', 'guard'].includes(a)),
        ).toEqual(
          guarded
            ? ['blockHeavy', 'blockStop']
            : ['hitHeavy', 'launchAway', 'knockdown'],
        );
        expect(
          (f.x - (facing === 1 ? 185 : match.stageWidth * ART_SCALE - 185)) *
            facing,
        ).toBeGreaterThan(390);
        // Boxes of 5, 5, 5, 5, 7 and 8, or six chips of 1.
        expect(target.hp).toBe(LIFE - (guarded ? 6 : 35));
        expect(f.hits).toBe(guarded ? 0 : 6);
        expect(f.damage).toBe(guarded ? 6 : 35);
        expect(f.action).toBe('idle');
      }
    },
  );

  it.each([1, -1] as const)(
    'makes aerial drill miss across a gap but hit or block on visible contact facing %i',
    (facing) => {
      // A hit slams the victim (135) into its floor bounce (124, 147); a block
      // slides it back (163).
      for (const [distance, guarded, hp, hits, shift] of [
        [228, false, LIFE, 0, 0],
        // The drill lands before its second stage strikes.
        [180, false, LIFE - 20, 1, 245.848],
        [180, true, LIFE - 4, 0, 204.266],
      ] as const) {
        const match = new Match();
        const [f, target] = match.fighters;
        f.x = facing === 1 ? 432 : 1488;
        target.x = f.x + facing * distance;
        const targetX = target.x;
        match.step({ jump: true }, {});
        ticks(match, 9);
        match.step({ drill: true }, { guard: guarded });
        let queued = false;
        for (let tick = 0; tick < 100; tick++) {
          match.step({}, { guard: guarded });
          // Each contact's handler enters at the next step.
          if (queued) {
            expect(String(f.branch)).toMatch(DRILL_CONTACT);
            expect(fighterPose(f).image).toBe(136);
          }
          queued = hitEffects(match).some((e) => e.age === -1);
          if (queued) expect(hitEffects(match)[0].clip === 370).toBe(guarded);
        }
        expect(target.hp).toBe(hp);
        expect(f.hits).toBe(hits);
        expect((target.x - targetX) * facing).toBeCloseTo(shift, 3);
        expect(f.action).toBe('idle');
      }
    },
  );

  it('releases an axe at the throw pose, travels in either direction, and hits only once', () => {
    for (const facing of [1, -1]) {
      const match = new Match();
      if (facing === -1) match.fighters.reverse();
      const thrower = match.fighters[0];
      ticks(match, 16, { axe: true });
      expect(axes(match)).toHaveLength(0);
      match.step({ axe: true });
      // At age 16 PC 3279 spawns action 227 at (−6, −102) in slot 6.
      expect(axes(match)).toMatchObject([
        { clip: 227, age: -1, facing, slot: 6, y: -153 },
      ]);
      expect((axes(match)[0].x - thrower.x) * facing).toBeCloseTo(-9, 3);
      // Its first step, the next tick, sets its motion (PC 3293): raw 900,
      // from that tick's motion pass.
      match.step({ axe: true });
      expect(axes(match)).toMatchObject([{ age: 0 }]);
      expect((axes(match)[0].x - thrower.x) * facing).toBeCloseTo(
        13.493 - 9,
        3,
      );
      expect(axes(match)[0].vx).toBeCloseTo(facing * 13.493, 3);
      expect(match.fighters[1].hp).toBe(LIFE);
      ticks(match, 100, { axe: true });
      expect(match.fighters[1].hp).toBe(LIFE - 30);
      expect(match.fighters[0].hits).toBe(1);
      expect(axes(match)).toHaveLength(0);
    }
  });

  it('releases one axe, which strikes at its first step', () => {
    const match = new Match();
    const [f, target] = match.fighters;
    target.x = f.x + 140;
    target.y = -80;
    target.gravity = 0;
    ticks(match, 18, { axe: true });
    // Spawned at age 16, the axe sets its box at its first step and meets
    // the target at once, queuing impact 230 and the airborne reaction 76
    // for their next steps. Its other stop (0x4136ae) pauses the thrower
    // too: the target, struck (0x4f), steps before him (0x50).
    expect(f).toMatchObject({ age: 17, hits: 1, hitStop: 0 });
    match.step({ axe: true });
    expect(f).toMatchObject({ age: 17, hits: 1, hitStop: 14 });
    expect(axes(match).map((e) => e.clip)).toEqual([230]);
    ticks(match, 30);
    expect(f).toMatchObject({ age: 33, hits: 1 });
    expect(axes(match)).toHaveLength(0);
    expect(target.hp).toBe(LIFE - 30);
  });

  it('gives a new object the first free slot, and runs a priority in slot order (0x406570)', () => {
    const match = new Match();
    const at = { x: 600, y: -300 };
    const [a, b] = [
      spawn(match, 0, RYUKO.axe, at),
      spawn(match, 0, RYUKO.axe, at),
    ];
    expect(b.index).toBe(a.index + 1);
    // Once the first's slot is free, the next object takes it, ahead of the
    // second.
    match.effects = match.effects.filter((e) => e !== a);
    const c = spawn(match, 0, RYUKO.axe, at);
    expect(c.index).toBe(a.index);
    expect(fightObjects(match)).toEqual([c, b]);
  });

  it("keeps a deleted object's slot until its next turn in a step pass frees it (0x40e505, 0x4069a0)", () => {
    const match = new Match();
    const at = { x: 600, y: -300 };
    const a = spawn(match, 0, RYUKO.axe, at, 0);
    // Spawning into its owner slot deletes the first (state 1), so the
    // second takes the slot after it.
    const b = spawn(match, 0, RYUKO.axe, at, 0);
    const c = spawn(match, 0, RYUKO.axe, at);
    expect([b.index, c.index]).toEqual([a.index + 1, a.index + 2]);
    expect(fightObjects(match)).toEqual([b, c]);
    // The step pass meets the first and frees its slot for the next spawn,
    // this step's (Ryuko's 340) or the one after it.
    match.step();
    const d = spawn(match, 0, RYUKO.axe, at);
    expect([...match.effects, d].some((e) => e.index === a.index)).toBe(true);
  });

  it("holds SHOW TIME's slot until its displays run out, then the next object takes it (0x4068e0, 0x408e03)", () => {
    const match = new Match('cpu', true);
    ticks(match, match.fightTick);
    const at = { x: 600, y: -300 };
    // The round controller spawned SHOW TIME (25) into the first free slot,
    // so this axe takes a later one.
    const axe = spawn(match, 0, RYUKO.axe, at);
    // Its 60 ticks of displays run out at its 61st step, which deletes it,
    // and its turn in the step after frees the slot, below the axe's.
    ticks(match, 61);
    expect(spawn(match, 0, RYUKO.axe, at).index).toBeGreaterThan(axe.index);
    match.step();
    expect(spawn(match, 0, RYUKO.axe, at).index).toBe(axe.index - 1);
  });

  it('stops the objects following a stopped fighter, not the others', () => {
    const match = new Match();
    const [f, target] = match.fighters;
    target.x = f.x + 110;
    // Getter Beam's glow (271) follows Ryuko (op 0x04 flag 0x20).
    const glow = object(271, 0, {
      slot: -1,
      follow: { parent: f, x: 0, y: 0 },
    });
    const loose = object(271, 0, { slot: -1 });
    match.effects.push(glow, loose);
    match.step({ punch: true });
    for (let i = 0; i < 30 && f.hitStop === 0; i++) match.step();
    // Punch 1's hit (73) stops Ryuko 10 ticks, and the glow with her
    // (0x4136ae: +0x28 bit 0x20000000). The glow (0x51) steps after the
    // fighters, so it spends a tick of it at once and resumes a tick early.
    expect([f.hitStop, glow.hitStop, loose.hitStop]).toEqual([10, 9, 0]);
    const [glowAge, looseAge] = [glow.age, loose.age];
    ticks(match, 9);
    expect([f.hitStop, glow.age, loose.age]).toEqual([
      1,
      glowAge,
      looseAge + 9,
    ]);
    match.step();
    expect([f.hitStop, glow.age]).toEqual([0, glowAge + 1]);
  });

  it('blocks an axe, permits jumping over it, and expires missed projectiles', () => {
    const match = new Match();
    ticks(match, 100, { axe: true }, { guard: true });
    expect(match.fighters[1].hp).toBe(LIFE - 6);
    expect(match.fighters[0].hits).toBe(0);
    const airborne = new Match();
    ticks(airborne, 57, { axe: true }, { jump: true });
    expect(airborne.fighters[1].hp).toBe(LIFE);
    ticks(airborne, 180);
    expect(axes(airborne)).toHaveLength(0);
  });

  it('hits through the body box, 120% against an attacking pose', () => {
    const match = new Match();
    const [attacker, target] = match.fighters;
    attacker.x = 500;
    target.x = 900;
    match.step({ axe: true });
    for (let i = 0; i < 100 && target.hp === LIFE; i++) {
      pose(match, target, 'punch', 3);
      match.step();
    }
    expect(target.hp).toBe(LIFE - 36);
  });

  it('keeps a flying axe, stands a tick for a throw meanwhile and cancels one interrupted before release', () => {
    const match = new Match();
    const [f] = match.fighters;
    f.x = FIGHTER_MARGIN;
    match.fighters[1].x = match.stageWidth * ART_SCALE - FIGHTER_MARGIN;
    match.step({ axe: true });
    ticks(match, animationDuration(RYUKO.axeThrow));
    const [axe] = axes(match);
    expect(axe.clip).toBe(227);
    // While its axe (slot 6) lives, 226 jumps to 225 (PC 3267): one display,
    // then neutral, and the axe flies on. Authored: the key's command enters
    // once, so another axe takes another press once this one is gone.
    match.step({ axe: true });
    expect(named(f)).toBe('axeBusy');
    expect(axes(match)).toEqual([axe]);
    while (named(f) === 'axeBusy') match.step();
    expect(named(f)).toBe('idle');
    expect(axes(match)).toEqual([axe]);
    for (
      let tick = 0;
      tick < 1000 && (axes(match).length || f.action !== 'idle' || f.hitStop);
      tick++
    )
      match.step();
    match.step({ axe: true });
    expect(named(f)).toBe('axeThrow');
    ticks(match, 16);
    expect(axes(match)).toMatchObject([{ age: -1 }]);
    const interrupted = new Match();
    interrupted.fighters[0].x = 530;
    ticks(interrupted, 9, { axe: true }, { punch: true });
    expect(interrupted.fighters[0].action).toBe('hit');
    ticks(interrupted, 60, { axe: true });
    expect(axes(interrupted)).toHaveLength(0);
  });

  it('breaks opposing axes where their object boxes meet', () => {
    const match = new Match();
    ticks(match, 18, { axe: true }, { axe: true });
    // Spawned at 291 and 669, each moves from its first step, the next tick.
    const [left, right] = axes(match).map((e) => e.x);
    expect(left).toBeCloseTo(291 + 13.493, 3);
    expect(right).toBeCloseTo(669 - 13.493, 3);
    ticks(match, 2);
    expect(axes(match).map((e) => e.clip)).toEqual([227, 227]);
    // Each slot-1 box (±39) reaches the other's slot-0 body (±34), both 63
    // ahead, under 109.5 arena pixels apart: both queue impact 230, which
    // they enter at their next steps.
    match.step();
    expect(axes(match).map((e) => e.pending)).toEqual([230, 230]);
    match.step();
    expect(axes(match)).toMatchObject([
      { clip: 230, age: 0 },
      { clip: 230, age: 0 },
    ]);
    expect(match.fighters.map((f) => f.hitStop)).toEqual([0, 0]);
    expect(hitEffects(match)).toEqual([]);
    ticks(match, 100);
    expect(match.fighters.map((f) => f.hp)).toEqual([LIFE, LIFE]);
    expect(axes(match)).toHaveLength(0);
  });

  describe('the y + 2000 object layer', () => {
    // A side's axe (227) at a height of −153: its first step, the next
    // tick, sets its boxes and motion.
    const axe = (match: Match, owner: number, x: number) =>
      spawn(match, owner, RYUKO.axe, {
        x,
        y: -153,
        facing: owner === 0 ? 1 : -1,
      });

    it("breaks the other side's axes on B G's stage-wide bodies (303)", () => {
      const match = new Match();
      match.effects = [object(303, 1, { x: 1500 })];
      const flying = [axe(match, 0, 1100), axe(match, 1, 1700)];
      // Its bodies (0, 1995) ±(10000, 182) meet the axe's box 2000 down,
      // which enters its impact at its next step.
      ticks(match, 2);
      expect(flying.map((e) => [e.clip, e.age])).toEqual([
        [230, 0],
        [227, 1],
      ]);
    });

    it("marks a beam that meets the other side's axe as having hit, leaving the axe", () => {
      const match = new Match();
      // A downed Ryuko's body box lies below the floor, so only the axe meets
      // the beam.
      match.fighters[0].action = 'knockdown';
      // Object 269 (calling 270) sets its boxes as it starts; slot 1's
      // (644, 1995) ±(644, 72) reaches the axe's body.
      const beam = object(269, 1, { x: 1500, facing: -1, age: -1 });
      match.effects = [beam];
      const flying = axe(match, 0, 1100);
      match.step();
      expect(beam.boxes[1]).toMatchObject({ y: 1995, w: 644 });
      expect(beam.connected).toBe(true);
      expect(flying.clip).toBe(227);
    });

    it('re-arms an object at each display holding a box of kind bit 1 (0x41257d)', () => {
      const match = new Match();
      // Object 303's first box (kind 6) has hit; its second display starts
      // at age 3, before the op that clears the box.
      const bg = object(303, 1, {
        x: 1500,
        age: 2,
        connected: true,
        box: { x: 0, y: -5, w: 10000, h: 182, damage: 5, kind: 6 },
      });
      match.effects = [bg];
      match.step();
      expect(bg).toMatchObject({ age: 3, box: null, connected: false });
    });

    it('waits out the freeze inside a call: B G HANDEN replays its display (PC 4487)', () => {
      // Its age and whether it holds a box, each tick from its first step.
      const ages = (freeze: number) => {
        const match = new Match();
        const bg = object(303, 1, { x: 1500, age: -1 });
        match.effects = [bg];
        match.freeze = freeze;
        return Array.from({ length: 15 }, () => {
          match.step();
          return `${bg.age}${bg.box ? '*' : ''}`;
        });
      };
      // Each of its 39 calls of 304 strikes for three ticks, then clears
      // the box and shows two more.
      expect(ages(0).join(' ')).toBe(
        '0* 1* 2* 3 4 5* 6* 7* 8 9 10* 11* 12* 13 14',
      );
      // While frozen, its test at the display's end jumps back to it (PC
      // 4485) within the call.
      expect(ages(12).join(' ')).toBe('0* 1* 2* 0 1 2 0 1 2 0 1 2 3 4 5*');
    });

    it('culls an object that leaves the world unless it follows a parent (0x4124c9)', () => {
      const match = new Match();
      const outside = { x: 1331 * 1.5, y: 0, facing: 1 as const };
      const follow = { parent: outside, x: 0, y: 0 };
      match.effects = [object(273, 0, outside), object(273, 0, { follow })];
      match.step();
      expect(match.effects.map((e) => e.follow)).toEqual([follow]);
    });

    it("enters B G's hit branch (294) when its lunge meets the other side's axe", () => {
      const match = new Match();
      const bg = match.fighters[1];
      // B G's entry (PC 4296) spends three stocks.
      bg.stock = 3;
      enter(match, bg, RYUKO.megaBeam, 89);
      // At age 90 action 292 sets its slot-1 box (59, 1908) ±(40, 89) and
      // hit handler 294 (PC 4311).
      // Without the axe's fighter-layer box, only the object layer meets B G.
      const flying = axe(match, 0, 470);
      flying.box = null;
      // The meeting queues 294 for B G's next step.
      ticks(match, 2);
      expect(named(bg)).toBe('megaBeamHit');
      expect(flying.clip).toBe(227);
    });

    it("lets a punch meeting an object replace an earlier player's reaction (0x40f36a)", () => {
      for (const puncher of [1, 0]) {
        const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
        const f = match.fighters[puncher];
        const behind = match.fighters[1 - puncher];
        Object.assign(f, { x: 600, facing: 1 });
        Object.assign(behind, { x: 420, facing: 1 });
        // Punch 1 meets the body (0, −112) ±(37, 82) of YINAN's 21, which
        // stands in the fighter layer, as the other punch 1 lands from behind.
        match.effects = [
          object(21, 1 - puncher, { who: 'yinan', x: 700, facing: -1 }),
        ];
        strike(match, f, RYUKO.punch);
        strike(match, behind, RYUKO.punch);
        ticks(match, 2);
        // Its hit handler (179) replaces 1P's reaction, queued earlier in
        // slot order, but 2P's, queued later, replaces it.
        expect([named(f), f.hp, behind.hp]).toEqual([
          puncher ? 'punchHit' : 'hit',
          498,
          LIFE,
        ]);
      }
    });

    it('lets a wall handler replace a reaction queued that tick (0x40fcab)', () => {
      const match = new Match();
      const [ryuko, zoma] = match.fighters;
      Object.assign(ryuko, { x: FIGHTER_MARGIN });
      zoma.x = ryuko.x + 120;
      strike(match, zoma, 178);
      enter(match, ryuko, RYUKO.punch);
      // A drift into the wall with 91's wall handler (95), as Zoma's punch 1
      // lands on the punching body (120%): the motion pass queues the
      // handler over the reaction.
      Object.assign(ryuko, { vx: -3, onWall: 95 });
      match.step();
      expect([ryuko.pending, ryuko.hp]).toEqual([{ key: 95 }, LIFE - 12]);
    });

    it('cannot be guarded with a box of kind 0x40 (0x40f469)', () => {
      const struck = (kind: number) => {
        const match = new Match('cpu');
        match.cpu = new CpuVM([], 0);
        const cpu = match.fighters[1];
        // A CPU in a guard reaction keeps guarding (0x40f449).
        Object.assign(cpu, { action: 'block', age: 0, reaction: 0xc });
        match.effects = [
          object(347, 0, {
            x: cpu.x,
            box: { x: 0, y: -100, w: 100, h: 100, damage: 10, kind },
            responses: [1, 1, 2, 22, 23, 2],
          }),
        ];
        match.step();
        match.step();
        return cpu.action;
      };
      expect(struck(7)).toBe('block');
      // Musashi's finish (257, 0x46) and COUNTER HIT (174, 0x47).
      expect(struck(0x47)).toBe('hit');
    });
  });

  describe('ops 0x07 and 0x14 on what +0xdef9 holds', () => {
    // YINAN's 21 leaves 21 + 22 where he stood, with his bodies (x 0).
    const clone = (match: Match, x: number) => {
      const e = object('21+22', 1, { who: 'yinan', x });
      match.effects = [e];
      return e;
    };

    it('seizes the object with op 0x14, not the player', () => {
      const match = new Match('practice', false, 0, ['ryuko', 'yinan']);
      const [ryuko, yinan] = match.fighters;
      // An earlier contact joined the two.
      [ryuko.caught, yinan.caught] = [yinan, ryuko];
      ryuko.y = -100;
      enter(match, ryuko, RYUKO.airDrill, 22);
      yinan.x = ryuko.x + 600;
      const e = clone(match, ryuko.x + 150);
      // The spin's box meets the clone's body (0x40f2da, 0x40f2e0), whose
      // owner it joins to Ryuko, and queues 209 + 12.
      ticks(match, 2);
      expect(playing(ryuko)).toBe('209+12');
      expect(ryuko.caught).toBe(e);
      expect(yinan.caught).toBe(ryuko);
      // After its 8-tick stop (op 0x1a), 209 + 12's op 0x14 (x 100, y -20,
      // flags 1) places the clone facing Ryuko, and leaves YINAN be.
      const x = yinan.x;
      let at = { x: 0, y: 0 };
      while (ryuko.age < 1) {
        at = { x: ryuko.x, y: ryuko.y };
        match.step();
      }
      expect([e.x, e.y, e.facing]).toEqual([
        at.x + 150,
        at.y - 30,
        -ryuko.facing,
      ]);
      expect([yinan.x, yinan.held]).toEqual([x, null]);
    });

    it("clears the holder's bodies, as an action change does (0x40e550)", () => {
      // 209 + 12's op 0x14 at age 1 empties Ryuko's body slots until its
      // loop's op 0x19s set them again a tick on.
      expect([0, 1, 2].map((age) => hurtboxes('209+12', age).length)).toEqual([
        3, 0, 3,
      ]);
    });

    it('stops it for good with op 0x07 (+0x40 at -1)', () => {
      const match = new Match('practice', false, 0, ['ryuko', 'yinan']);
      const [ryuko, yinan] = match.fighters;
      const e = clone(match, ryuko.x + 200);
      e.vx = 3;
      ryuko.caught = e;
      // K3 hit's op 0x07 at age 5 (x 60, flags 5) takes it with Ryuko's
      // facing, zeroing its motion.
      enter(match, ryuko, RYUKO.throw, 5);
      expect([e.x, e.facing, e.vx, e.hitStop]).toEqual([
        ryuko.x + 90,
        ryuko.facing,
        0,
        -1,
      ]);
      const { x, age } = e;
      ticks(match, 4);
      expect([e.x, e.age, e.hitStop]).toEqual([x, age, -1]);
      expect(yinan.held).toBe(null);
    });
  });

  it('keeps projectiles playing when the round ends', () => {
    const match = new Match();
    match.fighters[1].hp = 16;
    for (let i = 0; i < 100 && !match.winner; i++) match.step({ axe: true });
    expect(match.winner).toBe('player');
    // The hit queues the axe's impact for its next step.
    match.step({ axe: true });
    expect(axes(match).map((e) => e.clip)).toEqual([230]);
    ticks(match, animationDuration(RYUKO.axeHit));
    expect(axes(match)).toEqual([]);
  });

  it('holds an axe through the Getter Beam freeze, which op 0x1f adds to global 6', () => {
    const match = new Match();
    const [ryuko, target] = match.fighters;
    target.x = 1700;
    target.stock = 1;
    ticks(match, 21, { axe: true });
    const [axe] = axes(match);
    match.step({}, { getterBeam: true });
    // Action 264 adds 10, then 65 at age 5, with its op 0x1a stops; KGT 58
    // counts it down after the fighters and the axe have read it.
    expect([match.freeze, ryuko.hitStop]).toEqual([9, 10]);
    ticks(match, 2);
    // The axe checks after each 3-tick display (PCs 3297–3318): from age 6
    // it replays its second display (227 + 16) without box or motion until
    // a check finds the freeze over, 75 ticks later.
    expect(axe).toMatchObject({ clip: '227+16', box: null });
    const x = axe.x;
    ticks(match, 74);
    expect(axe.x).toBe(x);
    // The check that finds it over sets its motion, which moves it at once.
    match.step();
    expect(match.freeze).toBe(0);
    expect(axe.x).toBeCloseTo(x + 13.493, 3);
  });

  it('holds a flying axe without its box while global 6 is positive, and a missile once at 1', () => {
    const match = new Match();
    const target = match.fighters[1];
    // An axe (227) at rest at its age 2, its box over the target. Its first
    // step, away from the target, sets its box and responses.
    const axe = spawn(match, 0, RYUKO.axe, { x: 160, y: -153 });
    match.step();
    Object.assign(axe, { x: 560, age: 2, vx: 0 });
    // Scripts read global 6 before KGT 58 counts it down: 3, then 0 at the
    // axe's next 3-tick display.
    match.freeze = 3;
    for (let tick = 0; tick < 3; tick++) {
      match.step();
      expect(axe).toMatchObject({ clip: '227+9', box: null });
    }
    expect(target.hp).toBe(LIFE);
    match.step();
    expect(target.hp).toBe(LIFE - 30);
    // A missile (218) replays its display while global 6 is exactly 1 (PC
    // 3168), so that tick's motion pass leaves it in place.
    const missile = spawn(match, 0, RYUKO.dstMissile, { x: 1000, y: -600 });
    const v = 1000 * (655 / 65536) * 1.5;
    match.freeze = 2;
    const xs = [];
    for (let tick = 0; tick < 4; tick++) {
      match.step();
      xs.push(missile.x - 1000);
    }
    expect(xs.map((x) => x / v)).toEqual([1, 1, 2, 3]);
  });

  it('deletes a missile 50 source pixels outside the world (0x4124c9)', () => {
    const match = new Match();
    // Missiles (218) where the last motion pass left them: each pair on a
    // bound and just past it. The step culls before the missile's script.
    const missiles = [
      [1995, -300],
      [1996, -300],
      [-75, -300],
      [-76, -300],
      [900, -1455],
      [900, -1456],
    ].map(([x, y]) => object(RYUKO.dstMissile, 0, { x, y, slot: -1 }));
    match.effects = [...missiles];
    match.step();
    expect(objects(match, RYUKO.dstMissile)).toEqual([
      missiles[0],
      missiles[2],
      missiles[4],
    ]);
  });

  it('uses a backward walk when moving away from the opponent', () => {
    const match = new Match();
    match.step({ left: true });
    expect(match.fighters[0].action).toBe('backwalk');
    match.step({ right: true });
    expect(match.fighters[0].action).toBe('walk');
  });

  it('plays jump takeoff and landing before returning to idle', () => {
    const match = new Match();
    match.step({ jump: true });
    expect(match.fighters[0].action).toBe('takeoff');
    expect(match.fighters[0].y).toBe(0);
    ticks(match, 8, { jump: true });
    expect(match.fighters[0].action).toBe('jump');
    for (let i = 0; i < 100 && match.fighters[0].action !== 'land'; i++)
      match.step({ jump: true });
    expect(match.fighters[0].action).toBe('land');
    expect(match.fighters[0].y).toBe(0);
    ticks(match, 8, { jump: true });
    expect(match.fighters[0].action).toBe('idle');
  });

  it("takes each fighter's own up, forward and back jump (+0x7580, 0x4110f0)", () => {
    // Player 1's image and position after each tick of a jump taken `way`.
    const jump = (who: Who, way: Input = {}, ticks = 30) => {
      const match = new Match('practice', false, 0, [who, 'ryuko']);
      const f = match.fighters[0];
      match.fighters[1].x = f.x + 400;
      const seen: [number, number, number][] = [];
      for (let t = 0; t < ticks; t++) {
        match.step(t ? {} : { jump: true, ...way });
        seen.push([fighterPose(f).image, f.x / 1.5, f.y / 1.5]);
      }
      return seen;
    };
    const VELOCITY = 655 / 65536;
    const images = (seen: [number, number, number][]) =>
      seen.map(([image]) => image);
    // AMIRO's up jump (4) launches after three displays, 11 ticks in (PC
    // 60); her forward one (5) after three shorter, 8 ticks in, at raw 400
    // (PC 77).
    const up = jump('amiro');
    expect(images(up).slice(0, 12)).toEqual([
      ...Array(5).fill(139),
      ...Array(3).fill(128),
      ...Array(3).fill(129),
      130,
    ]);
    expect([up[10][2], up[11][2] < 0]).toEqual([0, true]);
    const forward = jump('amiro', { right: true });
    expect(images(forward).slice(0, 9)).toEqual([
      127, 127, 128, 128, 128, 129, 129, 129, 130,
    ]);
    expect(forward[8][1] - forward[7][1]).toBeCloseTo(400 * VELOCITY, 6);
    // Her back jump (6) turns at its second air pose, 135 (PC 99).
    expect(images(forward).slice(20, 22)).toEqual([130, 131]);
    expect(images(jump('amiro', { left: true })).slice(20, 22)).toEqual([
      130, 135,
    ]);
    // 3-TIMES's rises at raw −1650 under gravity 100 (PC 36).
    expect(jump('times')[3][2]).toBeCloseTo(
      (-1650 * 655 + 100 * 393) / 65536,
      6,
    );
    // ALPHA's holds 132, a display with no duration (PC 56), until he
    // lands.
    const alpha = jump('alpha', {}, 80);
    const landing = alpha.findIndex(([, , y], t) => t > 8 && y === 0);
    expect(images(alpha).slice(18, landing)).toEqual(
      Array(landing - 18).fill(132),
    );
  });

  it('enters crouch, plays a low attack, and stands up on release', () => {
    const match = new Match();
    match.step({ crouch: true });
    expect(match.fighters[0].action).toBe('crouchEnter');
    ticks(match, 5, { crouch: true });
    expect(match.fighters[0].action).toBe('crouch');
    match.step({ crouch: true, punch: true });
    expect(playing(match.fighters[0])).toBe(RYUKO.crouchPunch);
    ticks(match, 49, { crouch: true });
    // P Sit runs out into the return to neutral, which clears the stance
    // bits on the ground (0x411b01), so the neutral handler crouches through
    // 18 again (0x4110c3).
    expect(match.fighters[0].action).toBe('crouchEnter');
    ticks(match, 5, { crouch: true });
    expect(match.fighters[0].action).toBe('crouch');
    match.step();
    expect(match.fighters[0].action).toBe('stand');
    ticks(match, 5);
    expect(match.fighters[0].action).toBe('idle');
  });

  it('uses airborne attacks and interrupts them with the landing animation', () => {
    const match = new Match();
    match.step({ jump: true });
    ticks(match, 50);
    match.step({ kick: true });
    expect(playing(match.fighters[0])).toBe(RYUKO.airKick);
    for (let i = 0; i < 100 && match.fighters[0].action !== 'land'; i++)
      match.step();
    expect(match.fighters[0].action).toBe('land');
  });

  it('accepts a crouching attack pressed during the crouch transition', () => {
    const match = new Match();
    match.step({ crouch: true });
    match.step({ crouch: true, kick: true });
    expect(playing(match.fighters[0])).toBe(RYUKO.crouchKick);
  });

  it('uses crouching guard and plays a block reaction without taking damage', () => {
    const match = new Match();
    match.fighters[0].x = 530;
    ticks(match, 12, { kick: true }, { crouch: true, guard: true });
    expect(match.fighters[1].hp).toBe(LIFE);
    expect(match.fighters[1].action).toBe('crouchBlock');
    ticks(match, 44, {}, { crouch: true, guard: true });
    expect(match.fighters[1].action).toBe('crouchGuard');
  });

  it.each([1, -1] as const)(
    'holds the lethal impact, launches away and slides on landing facing %i',
    (facing) => {
      const match = new Match();
      const [player, target] = match.fighters;
      player.x = 960 - facing * 120;
      target.x = 960;
      // 60% of punch 1's 10 at desperation life.
      target.hp = 6;
      // The lethal hit at tick 7 queues the lose action for the next step.
      ticks(match, 9, { punch: true });
      expect(target).toMatchObject({
        action: 'down',
        x: 960,
        y: 0,
        vx: 0,
        vy: 0,
      });
      // The lose action replaces the reaction (0x40e84b), so the hit stops
      // no one; KO Normal adds 10 to the striker (PC 607), then holds both
      // 40 at its age 5 (PC 611).
      expect([player.hitStop, target.hitStop]).toEqual([10, 0]);
      ticks(match, 5);
      expect(match.winner).toBe('player');
      expect(target.age).toBe(5);
      expect([player.hitStop, target.hitStop]).toEqual([45, 40]);
      const held = match.fighters.map((f) => [f.age, f.x, f.y]);
      ticks(match, 40, {}, { jump: true });
      expect(match.fighters.map((f) => [f.age, f.x, f.y])).toEqual(held);
      ticks(match, 8);
      expect(target).toMatchObject({ age: 13, x: 960, y: 0 });
      match.step();
      expect(target.age).toBe(14);
      expect(target.vx).toBeCloseTo(facing * 7.49588, 4);
      expect(target.y).toBeCloseTo(-21.977921, 4);
      let apex = target.y;
      // The step after the floor lands it (0x411810).
      for (let tick = 1; tick < 57; tick++) {
        expect(target.action).toBe('down');
        expect(animationFrame('down', target.age).image).not.toBe(63);
        match.step();
        apex = Math.min(apex, target.y);
      }
      expect(apex).toBeCloseTo(-309.369965, 4);
      // KO DOWN's slide moves on the landing tick too (PC 641).
      expect(target).toMatchObject({ action: 'koLand', age: 0, y: 0 });
      expect((target.x - 960) * facing).toBeCloseTo(
        419.769287 + 200 * (655 / 65536) * 1.5,
        4,
      );
      ticks(match, 10);
      expect((target.x - 960) * facing).toBeCloseTo(449.752808, 4);
      expect(animationFrame('koLand', target.age).image).toBe(63);
      const floorX = target.x;
      ticks(match, ROUND_END_TICKS);
      expect(target).toMatchObject({
        action: 'koLand',
        x: floorX,
        y: 0,
        hp: 0,
      });
      expect(player.hits).toBe(1);
      expect(match.resultReady).toBe(true);
    },
  );

  it('holds an airborne KO through impact and keeps the fall pose until it reaches the floor', () => {
    const match = new Match();
    const [player, target] = match.fighters;
    player.x = 840;
    target.x = 960;
    player.y = target.y = -500;
    strike(match, player, RYUKO.airPunch);
    target.hp = 1;
    match.step();
    // The KO enters at the target's next step.
    match.step();
    const height = target.y;
    ticks(match, 5 + 40 + 8);
    expect(target).toMatchObject({ action: 'down', age: 13, y: height, vy: 0 });
    ticks(match, 26);
    expect(target.action).toBe('down');
    expect(target.y).toBeLessThan(-700);
    expect(animationFrame('down', target.age).image).toBe(61);
    for (let tick = 0; tick < 100 && target.action === 'down'; tick++)
      match.step();
    expect(target).toMatchObject({ action: 'koLand', y: 0 });
  });

  it('holds a projectile winner before celebration', () => {
    const match = new Match();
    const [player, target] = match.fighters;
    target.hp = 1;
    match.step({ axe: true });
    // The round controller sees the KO after the target's next step, which
    // enters its lose action.
    for (let tick = 0; tick < 100 && target.action !== 'down'; tick++)
      match.step();
    expect(player.action).not.toBe('win');
    // The lose action replaces FB's reaction (0x40e84b), so it neither
    // credits the thrower (PC 1442) nor stops anyone; KO Normal adds 10 to
    // the thrower (PC 607), then holds both 40 at its age 5 (PC 611). The
    // KO drops the target to 0x3c (0x40e8cd), so it steps first, and the
    // thrower's step spends one of the 10.
    expect(player.power).toBe(0);
    expect([player.hitStop, target.hitStop]).toEqual([9, 0]);
    ticks(match, 5);
    expect(match.winner).toBe('player');
    expect([player.hitStop, target.hitStop]).toEqual([44, 40]);
    // It finishes the throw before taking its result back in neutral.
    while (named(player) === 'axeThrow') {
      expect(player.age).toBeLessThan(animationDuration(RYUKO.axeThrow));
      match.step();
    }
    expect(player).toMatchObject({ action: 'win', age: 0 });
  });

  it('finishes both lethal launches in a draw without replaying the impact holds', () => {
    const match = new Match();
    const [a, b] = match.fighters;
    a.x = 800;
    b.x = 930;
    // 60% of punch 1's 10 on a 120% body box.
    a.hp = b.hp = 7;
    ticks(match, 8, { punch: true }, { punch: true });
    // Both KOs enter a tick after the trade, and the round controller sees
    // them then.
    ticks(match, 3);
    expect(match.winner).toBe('draw');
    ticks(match, 13);
    expect(match.fighters.map((f) => [f.age, f.hitStop])).toEqual([
      [5, 80],
      [5, 80],
    ]);
    ticks(match, 80);
    expect(match.fighters.map((f) => [f.age, f.hitStop])).toEqual([
      [5, 0],
      [5, 0],
    ]);
    ticks(match, ROUND_END_TICKS);
    for (const f of match.fighters) {
      expect(f).toMatchObject({ action: 'koLand', y: 0, hits: 1, hp: 0 });
      expect(f.age).toBeGreaterThanOrEqual(60);
    }
  });

  it.each([790, 1100])(
    'stops a ranged KO from x=%i at the right camera wall',
    (x) => {
      const match = new Match();
      const [player, target] = match.fighters;
      target.x = x;
      target.hp = 1;
      match.step({ axe: true });
      for (let tick = 0; tick < 200 && !match.winner; tick++) match.step();
      expect(match.winner).toBe('player');
      ticks(match, ROUND_END_TICKS);
      expect(target).toMatchObject({ action: 'koLand', y: 0 });
      expect(target.x - match.cameraX).toBe(WIDTH - FIGHTER_MARGIN);
      expect([player.x, match.cameraX, match.cameraY]).toEqual([300, 220.5, 0]);
    },
  );

  it('keeps ending animations moving after a KO without advancing combat', () => {
    const match = new Match();
    match.fighters[0].x = 530;
    match.fighters[1].hp = 6;
    ticks(match, 9, { punch: true });
    // The lethal hit still enters punch 1's hit branch (179).
    expect(playing(match.fighters[0])).toBe(RYUKO.punchHit);
    expect(match.fighters[1].action).toBe('down');
    const end = match.ticks;
    const age = match.fighters[1].age;
    // PC 611 holds KO Normal at age 5 for 40 ticks.
    ticks(match, 10, { kick: true });
    expect(match.winner).toBe('player');
    expect(match.fighters[1].age).toBe(age + 5);
    ticks(match, 90, { kick: true });
    expect(match.fighters[0].action).toBe('win');
    expect(match.ticks).toBe(end);
    expect(match.fighters[1].age).toBe(age + 60); // Includes the KO's 40-tick hold.
    expect(match.fighters[1].hp).toBe(0);
    expect(match.resultReady).toBe(false);
    // Counted from the result state, two ticks after the KO.
    ticks(match, ROUND_END_TICKS - 98);
    expect(match.resultReady).toBe(true);
    expect(match.fighters[1].y).toBe(0);
    const finalAge = match.fighters[1].age;
    ticks(match, 20);
    expect(match.fighters[1].age).toBe(finalAge);
  });

  it.each(['melee', 'projectile'] as const)(
    'lands before celebrating an airborne %s KO',
    (attack) => {
      const match = new Match();
      const [player, target] = match.fighters;
      player.x = attack === 'melee' ? 530 : 185;
      target.x = attack === 'melee' ? 660 : 985;
      target.hp = 8;
      for (let tick = 0; tick < 100 && !match.winner; tick++) {
        // The camera walls keep the axe's flight short of the jump, so a
        // super's freeze (global 6) holds it until Ryuko is airborne.
        if (attack === 'projectile' && tick === 10) match.freeze = 24;
        match.step(
          {
            jump: tick === (attack === 'melee' ? 0 : 56),
            punch: attack === 'melee' && tick === 41,
            axe: attack === 'projectile' && tick === 0,
          },
          {},
        );
      }
      expect(match.winner).toBe('player');
      expect(player.y).toBeLessThan(0);
      expect(playing(player)).toBe(
        attack === 'melee' ? RYUKO.airPunch : 'jump',
      );
      const end = match.ticks;
      for (let tick = 0; tick < 200 && player.y < 0; tick++) {
        expect(player.action).not.toBe('win');
        match.step();
      }
      // The step after the floor lands it (0x411810).
      expect(player.action).not.toBe('win');
      match.step();
      expect(player.y).toBe(0);
      expect(player.action).toBe('land');
      ticks(match, animationDuration('land') - 1);
      expect(player.action).toBe('land');
      match.step();
      expect(player.action).toBe('win');
      expect(player.age).toBe(0);
      expect(target.action).toBe('down');
      expect(match.ticks).toBe(end);
      ticks(match, ROUND_END_TICKS - match.endingTicks);
      expect(match.resultReady).toBe(true);
    },
  );

  it.each([500, LIFE])(
    'lands before timeout poses with opponent HP %i',
    (hp) => {
      const match = new Match('cpu');
      match.step({ jump: true }, { jump: true });
      ticks(match, 20);
      match.fighters[1].hp = hp;
      match.ticks = 5999;
      match.step({}, {});
      expect(match.fighters.map((f) => f.action)).toEqual(['jump', 'jump']);
      land(match, match.fighters[0]);
      expect(match.fighters.map((f) => f.action)).toEqual(['land', 'land']);
      ticks(match, animationDuration('land'));
      expect(match.fighters.map((f) => f.action)).toEqual(
        hp === LIFE ? ['draw', 'draw'] : ['win', 'draw'],
      );
    },
  );

  it('returns from an air guard to the current jump phase and uses air hit reactions', () => {
    const match = new Match();
    match.step({ jump: true });
    ticks(match, 12);
    match.step({ guard: true });
    expect(match.fighters[0].action).toBe('airGuard');
    const airAge = match.fighters[0].airAge;
    match.step();
    expect(match.fighters[0].action).toBe('jump');
    expect(match.fighters[0].airAge).toBe(airAge + 1);
    match.fighters[1].x = match.fighters[0].x + 130;
    ticks(match, 43); // Return to ground-attack height on the descending arc.
    for (let i = 0; i < 9; i++) match.step({}, { punch: true });
    expect(match.fighters[0].action).toBe('airHit');
  });

  // An air guard cannot block these: their guard-air responses are 2 and 4.
  it.each([
    ['punch', false, 'airHit'],
    ['kick', false, 'airHit'],
    ['punch', true, 'airHit'],
    ['kick', true, 'airHit'],
    ['crouchPunch', false, 'airHitHeavy'],
    ['crouchPunch', true, 'airHitHeavy'],
  ] as const)(
    'launches a low jumper hit by %s with guard=%s past its recovery',
    (attack, guard, airReaction) => {
      const match = new Match();
      const player = match.fighters[0];
      player.x = 530;
      // The contact at tick 66 queues the reaction for tick 67.
      for (let tick = 0; tick <= 67; tick++)
        match.step(
          { jump: tick === 0, guard: guard && tick > 0 },
          attack === 'crouchPunch'
            ? { crouch: tick === 52, punch: tick === 52 }
            : { [attack]: tick === 59 },
        );
      expect(player.action).toBe(airReaction);
      expect(player.y).toBeLessThan(0);
      const contactHeight = player.y;
      ticks(match, attack === 'crouchPunch' ? 14 : 9);
      expect(player.y).toBe(contactHeight);
      // 74/76 rise at raw 100 (PCs 774/816) from the tick the stop runs out,
      // then fly up and back.
      match.step();
      expect(player.y).toBeCloseTo(
        contactHeight - 100 * (655 / 65536) * 1.5,
        6,
      );
      const duration = animationDuration(airReaction);
      ticks(match, duration - 1);
      expect(player.y).toBeLessThan(contactHeight);
      land(match, player);
      expect(player.action).toBe('land');
    },
  );

  it.each([false, true])(
    'ends an air guard on landing, free at once (0x411810), punch=%s',
    (punch) => {
      const match = new Match();
      const player = match.fighters[0];
      Object.assign(player, { y: -10, vy: 0 });
      player.pending = {
        action: 'airBlock',
        stop: 0,
        attackerStop: 0,
        power: 0,
      };
      // 153 falls from rest at gravity 70 from its entry and restarts the
      // fall at age 3.
      ticks(match, 6);
      expect(player).toMatchObject({ action: 'airBlock', age: 5 });
      // The next motion pass takes it past the floor.
      match.step();
      expect(player).toMatchObject({ action: 'airBlock', age: 6 });
      expect(player.y).toBeGreaterThan(0);
      // No landing handler: the next step stops its motion, the action ends,
      // and the free state reads commands on the landing tick itself.
      match.step({ punch });
      expect(playing(player)).toBe(punch ? RYUKO.punch : 'idle');
      expect(player).toMatchObject({ y: 0, vx: 0, vy: 0 });
    },
  );

  it('shows win or draw poses when time expires with both fighters alive', () => {
    for (const hp of [500, LIFE]) {
      const match = new Match('cpu');
      match.ticks = 5999;
      match.fighters[1].hp = hp;
      // The time-up, state 300 and the result state (0x409444), whose
      // results the fighters take on their next step (0x410ff1).
      ticks(match, 3);
      expect(match.fighters.map((f) => f.action)).toEqual(['idle', 'idle']);
      match.step({}, {});
      // The loser still standing takes result 3, the draw action.
      expect(match.fighters.map((f) => f.action)).toEqual(
        hp === LIFE ? ['draw', 'draw'] : ['win', 'draw'],
      );
      untilResult(match);
    }
  });

  // 0x40fad9: a victim reeling from the striker's own kick, stopped by the
  // wall, hands the stopped distance to the striker's transfer (+0xdf49), so
  // the cornered striker gives up the slide and the gap ends as in the open.
  it.each([1, -1] as const)(
    'pushes the striker back by the slide a cornered hit or guard loses facing %i',
    (facing) => {
      for (const guard of [false, true]) {
        const run = (targetX: number) => {
          const match = new Match();
          const [f, target] = match.fighters;
          target.x = targetX;
          f.x = targetX - facing * 130;
          ticks(match, 8, { kick: true }, { guard });
          ticks(match, 60, {}, { guard });
          return [f.x - targetX + facing * 130, target.x - targetX];
        };
        const slide = facing * (guard ? 95.947 : 83.954);
        const open = run(facing === 1 ? 900 : 700);
        const corner = run(
          facing === 1
            ? STAGE_CATALOG.court.width * ART_SCALE - FIGHTER_MARGIN
            : FIGHTER_MARGIN,
        );
        expect(open[0]).toBeCloseTo(0, 3);
        expect(open[1]).toBeCloseTo(slide, 3);
        expect(corner[0]).toBeCloseTo(-slide, 3);
        expect(corner[1]).toBeCloseTo(0, 3);
      }
    },
  );

  it('keeps the reaction and striker through the knockdown until neutral (0x411abc)', () => {
    const match = new Match();
    const [attacker, target] = match.fighters;
    attacker.x = 440;
    target.x = 590;
    ticks(match, 20, { crouch: true, kick: true });
    const seen: [string, number, string | null][] = [];
    for (let tick = 0; tick < 300; tick++) {
      if (seen.at(-1)?.[0] !== target.action)
        seen.push([target.action, target.reaction, target.striker]);
      match.step();
    }
    expect(seen).toEqual([
      ['sweep', 8, 'body'],
      ['knockdown', 8, 'body'],
      ['getUp', 8, 'body'],
      ['idle', 0, null],
    ]);
  });

  // Punch 3's slam lands through its landing handler into the bounce (124),
  // keeping +0x15e, so a cornered bounce and its slide (147) still hand
  // their distance on.
  it.each([1, -1] as const)(
    'pushes the striker back by a cornered slam bounce facing %i',
    (facing) => {
      const run = (victimX: number) => {
        const match = new Match();
        const [f, victim] = match.fighters;
        Object.assign(victim, { x: victimX, facing: -facing });
        Object.assign(f, { x: victimX - facing * 120, facing });
        // The tick before punch 3's strike, after its hops (181 + 18).
        enter(match, f, RYUKO.punch3, 13, 18);
        let start: number[] = [];
        for (let tick = 0; tick < 300 && victim.action !== 'getUp'; tick++) {
          match.step();
          // Its motion starts at age 10, once the bodies have pushed apart.
          if (victim.action === 'slamBounce' && victim.age === 9)
            start = [f.x + f.transfer, victim.x];
        }
        expect(victim.action).toBe('getUp');
        return [f.x - start[0], victim.x - start[1]];
      };
      const open = run(facing === 1 ? 900 : 1000);
      const corner = run(
        facing === 1
          ? STAGE_CATALOG.court.width * ART_SCALE - FIGHTER_MARGIN
          : FIGHTER_MARGIN,
      );
      expect(open[0]).toBe(0);
      expect(open[1] * facing).toBeGreaterThan(0);
      expect(corner[1]).toBe(0);
      expect(corner[0]).toBeCloseTo(-open[1], 3);
    },
  );

  it.each([1, -1] as const)(
    'pushes a cornered thrower out as its spins swing the victim into the wall facing %i',
    (facing) => {
      const match = new Match();
      const [thrower, victim] = match.fighters;
      const wall =
        facing === 1
          ? FIGHTER_MARGIN
          : match.stageWidth * ART_SCALE - FIGHTER_MARGIN;
      Object.assign(thrower, { x: wall, facing });
      Object.assign(victim, { x: wall + facing * 111, facing: -facing });
      for (let tick = 0; tick < 100 && victim.action !== 'dstToss'; tick++)
        match.step({ throw: tick === 0 }, {});
      // The grab records the thrower as striker, and ops 0x07 and 0x14 mark
      // the victim reeling and held. Spin 199's −10 and −60 holds land behind
      // the thrower, past the wall, which hands the 15 and 75 pixels it stops
      // to the thrower, so the next −60 hold meets the wall exactly.
      expect(victim).toMatchObject({
        action: 'dstToss',
        reaction: 0xa,
        striker: 'body',
      });
      expect((thrower.x - wall) * facing).toBe(90);
    },
  );

  it('measures the left camera wall from 50 − camera, so a scrolled one hands on nothing (0x40fbdd)', () => {
    const match = new Match();
    const [striker, victim] = match.fighters;
    // Snap the camera to the stage's right end (640).
    victim.x = 1700;
    striker.x = 1800;
    match.step();
    expect(match.cameraX).toBe(match.stageWidth * ART_SCALE - WIDTH);
    // The camera moves halfway to the pair's aim of 110, to 375, so the left
    // wall is at source 425 and stops the reeling victim 25 pixels.
    Object.assign(victim, {
      x: 600,
      facing: 1,
      reaction: 8,
      striker: 'body',
      struckBy: striker,
    });
    Object.assign(striker, { x: 690, facing: -1 });
    match.step();
    expect(match.cameraX).toBe(375 * 1.5);
    expect(victim.x).toBe(425 * 1.5);
    // (50 − 375) − 400 is negative, so the striker's transfer stays 0.
    expect(striker.transfer).toBe(0);
  });

  it('pushes overlapping bodies apart by a quarter of their push-box overlap', () => {
    // Idle push boxes (−1, −92) ±(37, 102) at source x 200 and 240 overlap by
    // 74 − 42 = 32 pixels: each fighter moves 8, or 12 arena pixels.
    const push = (setup: (a: Fighter, b: Fighter) => void) => {
      const match = new Match();
      const [a, b] = match.fighters;
      a.x = 300;
      b.x = 360;
      setup(a, b);
      match.step();
      return [a.x, b.x];
    };
    expect(push(() => {})).toEqual([288, 372]);
    // Only the airborne one moves against a grounded one: jump box
    // (−5, −101) ±(38, 92) overlaps by 29.
    const jump = (f: Fighter) => {
      f.y = -30;
      f.action = 'jump';
    };
    expect(push((_, b) => jump(b))).toEqual([300, 370.875]);
    expect(push(jump)).toEqual([289.125, 360]);
    // Both airborne: 26 pixels, 9.75 each.
    expect(
      push((a, b) => {
        jump(a);
        jump(b);
      }),
    ).toEqual([290.25, 369.75]);
    // A KO'd fighter (life 0) pushes no one but is still pushed.
    expect(
      push((_, b) => {
        b.hp = 0;
      }),
    ).toEqual([300, 372]);
  });

  it("walks at each walk's own op 0x01: forward word 1, back word 2 (+0x757c, 0x4111b3–0x411209)", () => {
    // Raw units a tick, unobstructed.
    const pace = (who: Who, input: Input) => {
      const match = new Match('practice', false, 0, [who, 'ryuko']);
      const [f, other] = match.fighters;
      other.x = f.x + 300;
      ticks(match, 5, input);
      const start = f.x;
      ticks(match, 20, input);
      return (f.x - start) / 20 / ((655 / 65536) * 1.5);
    };
    // Ryuko's PCs 32 and 41; 3-TIMES's and ALPHA's.
    expect(
      [
        pace('ryuko', { right: true }),
        pace('ryuko', { left: true }),
        pace('times', { right: true }),
        pace('times', { left: true }),
        pace('alpha', { left: true }),
      ].map(Math.round),
    ).toEqual([230, -180, 350, -300, -400]);
  });

  it('moves, clamps to the court, pushes bodies, and lands without auto-jumping', () => {
    const match = new Match();
    ticks(match, 500, { left: true });
    expect(match.fighters[0].x).toBe(FIGHTER_MARGIN);
    ticks(match, 500, { right: true });
    // Walking shoves the idle opponent along at half the walk (raw 230), a
    // quarter of their 3–4 pixel overlap each, the gap swinging with whole
    // pixels.
    const [a, b] = match.fighters;
    const start = b.x;
    ticks(match, 20, { right: true });
    expect((b.x - start) / 20).toBeCloseTo((230 * (655 / 65536) * 1.5) / 2, 2);
    expect(b.x - a.x).toBeGreaterThan(84);
    expect(b.x - a.x).toBeLessThan(90);
    match.step({ jump: true });
    ticks(match, 30, { jump: true });
    expect(match.fighters[0].y).toBeLessThan(-100);
    ticks(match, 100, { jump: true });
    expect(match.fighters[0].y).toBe(0);
    expect(match.fighters[0].vy).toBe(0);
  });

  it('requires range, applies one hit per press, and uses attack recovery', () => {
    const match = new Match();
    ticks(match, 45, { punch: true });
    expect(match.fighters[1].hp).toBe(LIFE);
    match.fighters[0].x = 530;
    match.step();
    ticks(match, 100, { punch: true });
    expect(match.fighters[1].hp).toBe(LIFE - 10);
    expect(match.fighters[0].hits).toBe(1);
    expect(match.fighters[0].damage).toBe(10);
  });

  it('blocks damage while guarding and cannot attack during hitstun', () => {
    const match = new Match();
    match.fighters[0].x = 530;
    ticks(match, 15, { kick: true }, { guard: true });
    expect(match.fighters[1].hp).toBe(LIFE);
    expect(hitEffects(match).at(-1)?.clip).toBe(370);
    ticks(match, 50);
    // Guard 149 slid the defender out of punch range.
    match.fighters[1].x = match.fighters[0].x + 130;
    ticks(match, 9, { punch: true });
    expect(match.fighters[1].action).toBe('hit');
    match.step({}, { kick: true });
    expect(match.fighters[1].action).toBe('hit');
  });

  it('allows simultaneous hits and resolves knockouts without further damage', () => {
    const match = new Match();
    match.fighters[0].x = 530;
    // Each punch meets the other's 120% body box: 12, or 7 at desperation.
    match.fighters.forEach((f) => {
      f.hp = 7;
    });
    ticks(match, 8, { punch: true }, { punch: true });
    expect(match.fighters.map((f) => f.hp)).toEqual([0, 0]);
    ticks(match, 3);
    expect(match.winner).toBe('draw');
    const end = match.ticks;
    ticks(match, 50, { kick: true });
    expect(match.ticks).toBe(end);
  });

  it('resolves the 60-second time limit', () => {
    const match = new Match('cpu');
    match.fighters[1].hp = 92;
    ticks(match, 6002);
    expect(match.seconds).toBe(0);
    expect(match.winner).toBe('player');
    expect(new Match('practice').seconds).toBe(Infinity);
  });
});

it('uses fixed ticks regardless of render partition and drops suspended time', () => {
  const run = (deltas: number[]) => {
    const clock = new FixedClock();
    const match = new Match();
    deltas.forEach((delta) =>
      clock.advance(delta, () => match.step({ left: true })),
    );
    return match;
  };
  expect(run(Array<number>(1000).fill(1))).toEqual(
    run(Array<number>(40).fill(25)),
  );
  expect(run([5000]).ticks).toBe(25);
  const clock = new FixedClock();
  let count = 0;
  clock.advance(9, () => count++);
  clock.reset();
  clock.advance(1, () => count++);
  expect(count).toBe(0);
});

describe('CPU IORI', () => {
  // Without Sport Court's dancers, which roll at their first step, the
  // CPU's roll is the match's first.
  const cpuMatch = (seed = 0) => {
    const match = new Match('cpu', false, seed);
    match.layers = [];
    return match;
  };

  it('plays 410 and 411, then continues into iori3', () => {
    const match = cpuMatch();
    const [ryuko, cpu] = match.fighters;
    cpu.x = ryuko.x + 1000; // out of reach: timing only
    match.step({}, { cpuIori: true });
    expect({ ...cpu, action: named(cpu) }).toMatchObject({
      action: 'cpuIori',
      age: 0,
    });
    // 410's displays (5 + 8 + 8 + 8 + 3) and 411's (3 + 5 + 5 + 10 + 8 + 3).
    expect(animationDuration(RYUKO.cpuIori)).toBe(66);
    ticks(match, 65);
    expect(named(cpu)).toBe('cpuIori');
    expect(cpu.x).toBeLessThan(ryuko.x + 1000);
    match.step({}, {});
    expect({ ...cpu, action: named(cpu) }).toMatchObject({
      action: 'iori3',
      age: 0,
    });
  });

  it('recovers one time in six instead (op 0x20 at PC 5887)', () => {
    // The match's CPU draws rand % 6; above 4 jumps to 411 + 31.
    const seedFor = (recover: boolean) => {
      let seed = 0;
      while (rand(seed)[1] % 6 > 4 !== recover) seed++;
      return seed;
    };
    for (const recover of [false, true]) {
      const match = cpuMatch(seedFor(recover));
      const [ryuko, cpu] = match.fighters;
      cpu.x = ryuko.x + 1000;
      match.step({}, { cpuIori: true });
      ticks(match, 66);
      expect({ ...cpu, action: named(cpu) }).toMatchObject({
        action: recover ? 'cpuIoriRecover' : 'iori3',
        age: 0,
      });
    }
    // Images 441, 321 and 31 for five ticks each, then idle.
    expect(animationDuration('411+31')).toBe(15);
    const match = cpuMatch(seedFor(true));
    const cpu = match.fighters[1];
    cpu.x = match.fighters[0].x + 1000;
    match.step({}, { cpuIori: true });
    ticks(match, 66 + 14);
    expect(named(cpu)).toBe('cpuIoriRecover');
    match.step({}, {});
    expect(cpu.action).toBe('idle');
  });

  it('hits with response 3 for source damage 10', () => {
    const match = new Match('cpu');
    const [ryuko, cpu] = match.fighters;
    cpu.x = ryuko.x + 150;
    match.step({}, { cpuIori: true });
    for (let tick = 0; tick < 40 && ryuko.action !== 'hitHeavy'; tick++)
      match.step({}, {});
    expect(ryuko.action).toBe('hitHeavy'); // response 3 → action 75
    expect(ryuko.hp).toBe(LIFE - 10);
  });
});

describe('recovered CPU', () => {
  // An empty table leaves only the guard roll acting.
  // The CPU rolls alone, without the stage's objects.
  function vsCpu(vm: CpuVM, gap = 120) {
    const match = new Match('cpu');
    match.cpu = vm;
    match.layers = [];
    const [ryuko, cpu] = match.fighters;
    cpu.x = ryuko.x + gap;
    return { match, ryuko, cpu };
  }
  // Ryuko's punch becomes active on the next tick, and the reaction it
  // queues enters on the one after; the CPU supplies its input.
  function punch(match: Match, ryuko: Fighter) {
    strike(match, ryuko, RYUKO.punch);
    match.step();
    match.step();
  }

  it('guards a neutral CPU on rand % 100 < level, ignoring its input', () => {
    const { match, ryuko, cpu } = vsCpu(new CpuVM([], 100));
    punch(match, ryuko);
    expect(cpu.action).toBe('block');
    const never = vsCpu(new CpuVM([], 0));
    punch(never.match, never.ryuko);
    expect(never.cpu.action).toBe('hit');
  });

  it('does not roll while the CPU attacks', () => {
    const { match, ryuko, cpu } = vsCpu(new CpuVM([], 100));
    // A command entered free marks it attacking (+0x15e bit 4, 0x411a41).
    match.step({}, { kick: true });
    expect([playing(cpu), cpu.reaction]).toEqual([RYUKO.kick, 4]);
    punch(match, ryuko);
    expect(cpu.action).toBe('hit');
  });

  it('keeps guarding through a guard reaction, even on a cross-up', () => {
    for (const facing of [-1, 1] as const) {
      const { match, ryuko, cpu } = vsCpu(new CpuVM([], 0));
      // Facing 1 turns the CPU away from Ryuko: 0x40f449 ignores facing.
      Object.assign(cpu, { action: 'block', age: 0, facing, reaction: 0xc });
      punch(match, ryuko);
      expect(cpu.action).toBe('block');
    }
  });

  it('keeps a player guarding through a guard reaction, even on a cross-up', () => {
    for (const facing of [-1, 1] as const) {
      const match = new Match();
      const [ryuko, victim] = match.fighters;
      victim.x = ryuko.x + 120;
      Object.assign(victim, { action: 'block', age: 0, facing, reaction: 0xc });
      strike(match, ryuko, RYUKO.punch);
      ticks(match, 2);
      expect(victim.action).toBe('block');
    }
  });

  it('guards holding back whatever the striker faces (0x40f3bd)', () => {
    // YO's 205 passes her guarding victim and strikes from beyond it, still
    // facing away.
    const match = new Match('practice', false, 0, ['yo', 'ryuko']);
    const [yo, victim] = match.fighters;
    victim.x = yo.x + 150;
    ticks(match, 3, {}, { guard: true });
    enter(match, yo, 205);
    ticks(match, 47, {}, { guard: true });
    expect([yo.x > victim.x, yo.facing]).toEqual([true, 1]);
    expect(victim.action).toBe('blockHeavy');
  });

  it('guards a free player holding back, standing, crouching or in the air (0x40f42c)', () => {
    // Ryuko's punch meets the victim to her right, whose back is right.
    const struck = (input: Input, first?: Input) => {
      const match = new Match();
      const [ryuko, victim] = match.fighters;
      victim.x = ryuko.x + 120;
      if (first) match.step({}, first);
      strike(match, ryuko, RYUKO.punch);
      ticks(match, 2, {}, input);
      return [victim.action, victim.hp];
    };
    expect(struck({ right: true })).toEqual(['block', LIFE]);
    expect(struck({ right: true, crouch: true })).toEqual([
      'crouchBlock',
      LIFE,
    ]);
    expect(struck({ left: true })[0]).toBe('hit');
    expect(struck({})[0]).toBe('hit');
    // Kicking, it is acting (+0x15e bit 4, 0x411a41) and can't (0x40f3c9).
    expect(struck({ right: true }, { kick: true })[0]).toBe('hit');
    // Every fighter's +0x7cb6 is 2, so it guards in the air too (0x40f475).
    const match = new Match();
    const [ryuko, victim] = match.fighters;
    victim.x = ryuko.x + 400;
    match.step({}, { jump: true });
    while (!(victim.action === 'jump' && victim.age === 6)) match.step({}, {});
    const { x, y, vy, gravity } = victim;
    Object.assign(ryuko, { x: x - 120, y, vy, gravity });
    strike(match, ryuko, RYUKO.airPunch);
    ticks(match, 2, {}, { right: true });
    expect(victim.action).toMatch(/^airBlock/);
  });

  it('rolls in the air only while free (0x40f3c2)', () => {
    // Ryuko's air punch meets the CPU after its inputs and the wait.
    const struck = (inputs: Input[], until: (cpu: Fighter) => boolean) => {
      const { match, ryuko, cpu } = vsCpu(new CpuVM([], 100));
      for (const input of inputs) match.step({}, input);
      while (!until(cpu)) match.step({}, {});
      const { x, y, vy, gravity } = cpu;
      Object.assign(ryuko, { x: x - 120, y, vy, gravity });
      strike(match, ryuko, RYUKO.airPunch);
      match.step();
      match.step();
      return cpu.action;
    };
    const jumped = (age: number) => (cpu: Fighter) =>
      cpu.action === 'jump' && cpu.age === age;
    const jump: Input[] = [{ jump: true }, ...Array<Input>(14).fill({})];
    // The jump is free from takeoff (the neutral handler, 0x410dc0).
    expect(struck([{ jump: true }], (cpu) => cpu.age === 3)).toBe('blockStop');
    expect(struck([{ jump: true }], jumped(6))).toBe('airBlockHeavy');
    // A double jump is a command until it lands.
    const double = [...jump, { jump: true }];
    expect(struck(double, (cpu) => cpu.age === 2)).toBe('airHitHeavy');
    expect(struck(double, (cpu) => cpu.age === 30)).toBe('airHitHeavy');
    // An air attack falls through op 0x0a into action 7 (at age 47), keeping
    // bit 4.
    const fall = (cpu: Fighter) =>
      playing(cpu) === RYUKO.airPunch && cpu.age === 47 && cpu.reaction === 4;
    expect(struck([...jump, { punch: true }], fall)).toBe('airHitHeavy');
  });

  it('rolls only when a hit lands', () => {
    const { match, ryuko, cpu } = vsCpu(new CpuVM([], 0), 400);
    punch(match, ryuko);
    for (let tick = 0; tick < 10; tick++) match.step();
    expect(match.cpu.seed).toBe(0);
    cpu.x = ryuko.x + 120;
    punch(match, ryuko);
    expect(cpu.action).toBe('hit');
    expect(match.cpu.seed).not.toBe(0);
  });

  it('leaves a supplied opponent input and the practice partner to their own guard', () => {
    const { match, ryuko, cpu } = vsCpu(new CpuVM([], 100));
    strike(match, ryuko, RYUKO.punch);
    ticks(match, 2);
    expect(cpu.action).toBe('hit');
    const practice = new Match();
    practice.cpu = new CpuVM([], 100);
    const [player, partner] = practice.fighters;
    partner.x = player.x + 120;
    punch(practice, player);
    expect(partner.action).toBe('hit');
  });

  it('air dashes through its DASH F command, which it writes (0x4115e3)', () => {
    const airborne = (direction: number, command: number) => {
      const { match, cpu } = vsCpu(
        new CpuVM(
          [
            {
              flags: 1,
              probability: 100,
              min: 0,
              max: 2000,
              steps: [{ direction, command, duration: 5 }],
            },
          ],
          100,
        ),
        400,
      );
      Object.assign(cpu, { action: 'jump', y: -200, vy: 0 });
      match.step();
      return playing(cpu);
    };
    // Its history holds only this tick (0x411307), so holding → is no motion,
    // but its cleared ticks read as neutral before ↗: Jump 2 F.
    expect(airborne(2, 0)).toBe('jump');
    expect(airborne(9, 0)).toBe(RYUKO.doubleJumpF);
    expect(airborne(0, 13)).toBe(RYUKO.airDash);
  });

  it('plays from the recovered table against an idle player', () => {
    const match = new Match('cpu');
    const [ryuko, cpu] = match.fighters;
    const actions = new Set<unknown>();
    for (let tick = 0; tick < 3000 && !match.winner; tick++) {
      match.step({});
      actions.add(playing(cpu));
    }
    expect(actions.size).toBeGreaterThan(3);
    expect(actions.has('jump')).toBe(true);
    expect(ryuko.hp).toBeLessThan(LIFE);
  });

  it('seeds the CPU from the match', () => {
    expect(new Match('cpu', false, 7).cpu.seed).toBe(7);
  });

  it('reads its table in its fighter’s step, but not on an entry, a stop or a hold (0x411867)', () => {
    const match = new Match('cpu');
    const think = vi.spyOn(match.cpu, 'input');
    match.step({});
    expect(think).toHaveBeenCalledTimes(1);
    match.fighters[1].pending = {
      action: 'idle',
      stop: 3,
      attackerStop: 0,
      power: 0,
    };
    // The step enters the queued action (0x412327), then counts its three
    // stop ticks down (0x412390).
    for (let tick = 0; tick < 4; tick++) match.step({});
    expect(think).toHaveBeenCalledTimes(1);
    match.step({});
    expect(think).toHaveBeenCalledTimes(2);
    // Op 0x07 sets the held fighter's +0x40 to -1 (0x41303a), and its step
    // returns at once (0x412397).
    Object.assign(match.fighters[1], {
      action: 'superHeld',
      held: { pose: 1, flags: 0, x: 0, y: 0 },
      hitStop: -1,
    });
    match.step({});
    expect(think).toHaveBeenCalledTimes(2);
  });
});

describe('recovered rush and time-stop reactions', () => {
  const raw = (655 / 65536) * 1.5;

  it('drifts, launches and knocks down from the rush air hit (122)', () => {
    const match = new Match();
    const target = match.fighters[1];
    // Within the camera walls' 540 source pixels of Ryuko.
    match.fighters[0].x = 900;
    target.x = 1200;
    Object.assign(target, { action: 'rushAirHit', age: 0, y: -100, vy: 0 });
    // PC 1616: raw -100 away from Ryuko, with no fall, until PC 1628.
    ticks(match, 8);
    expect(target).toMatchObject({ action: 'rushAirHit', y: -100 });
    expect(target.x - 1200).toBeCloseTo(8 * 100 * raw, 3);
    // PC 1628 launches at -400/-830 with gravity 80; handler slot 1 → 146.
    match.step({}, {});
    expect(target.y).toBeLessThan(-100);
    for (let tick = 0; tick < 200 && target.action === 'rushAirHit'; tick++)
      match.step({}, {});
    expect(target.action).toBe('knockdown');
  });

  it('holds the standing time-stop guard in place with its counter checks', () => {
    const match = new Match();
    const target = match.fighters[1];
    // Within the camera walls' 540 source pixels of Ryuko.
    match.fighters[0].x = 900;
    target.x = 1200;
    target.stock = 1;
    Object.assign(target, { action: 'timeStopGuard', age: 0 });
    ticks(match, 2);
    expect(target).toMatchObject({ action: 'timeStopGuard', x: 1200 });
    // 168's op 0x24 at age 3 (PC 2279) reads Hit Up for COUNTER HIT.
    match.step({}, { hitUp: true });
    expect(named(target)).toBe('counterHit');
  });

  it('drops the air time-stop guard straight down at gravity 70 (PC 2323)', () => {
    const match = new Match();
    const target = match.fighters[1];
    // Within the camera walls' 540 source pixels of Ryuko.
    match.fighters[0].x = 900;
    target.x = 1200;
    // Queued as a guard queues it: entering halts it (vx, vy), and its
    // records' op 0x01 moves it at once.
    Object.assign(target, { y: -120, vx: 5, vy: -3 });
    target.pending = {
      action: 'airTimeStopGuard',
      stop: 0,
      attackerStop: 0,
      power: 0,
    };
    match.step({}, {});
    expect(target.x).toBe(1200);
    expect(target.y).toBeCloseTo(-120 + 70 * (393 / 65536) * 1.5, 6);
  });
});

describe('recovered air and rapid reaction motion', () => {
  const raw = (655 / 65536) * 1.5;
  const acc = (393 / 65536) * 1.5;
  // Fighter 1 faces Ryuko on its left, so "back" is +x. The reaction is
  // queued as a contact queues it, without stops: the first step enters it
  // at age 0, its op 0x01 records moving it on that tick.
  function place(action: Fighter['action'], y = -150, who: Who = 'ryuko') {
    const match = new Match('practice', false, 0, ['ryuko', who]);
    const target = match.fighters[1];
    match.fighters[0].x = 900;
    Object.assign(target, { x: 1200, y, vx: 0, vy: 0 });
    target.pending = {
      action,
      stop: 0,
      attackerStop: 0,
      power: 0,
    };
    return { match, target };
  }

  it.each([
    ['airHit', 5, 650], // 74, PCs 774/778
    ['airHitHeavy', 6, 850], // 76, PCs 816/823
  ] as const)(
    '%s rises at raw 100, then flies back from age %i',
    (action, launch, vy) => {
      const { match, target } = place(action);
      ticks(match, launch);
      expect(target.x).toBe(1200);
      expect(target.y).toBeCloseTo(-150 - launch * 100 * raw, 6);
      const y = target.y;
      match.step({}, {});
      // Raw -300 and -vy with ax 1 and gravity 66.
      expect(target.x - 1200).toBeCloseTo(300 * raw - acc, 6);
      expect(target.y - y).toBeCloseTo(-vy * raw + 66 * acc, 6);
    },
  );

  it('drifts the air beam hit back for nine ticks, then launches it (84)', () => {
    const { match, target } = place('airHitRapid');
    ticks(match, 9);
    expect(target.y).toBe(-150);
    expect(target.x - 1200).toBeCloseTo(9 * 100 * raw, 6);
    // PC 990: raw -400/-830 with gravity 80; 84 has no landing handler.
    match.step({}, {});
    expect(target.y).toBeCloseTo(-150 - 830 * raw + 80 * acc, 6);
    land(match, target);
    expect(target.action).toBe('land');
  });

  it.each([
    ['airBlock', 420, 3], // 153, PCs 2060/2063
    ['airBlockHeavy', 450, 6], // 158, PCs 2133/2136
    ['airBlockRapid', 450, 6], // 167, PCs 2263/2266
  ] as const)(
    '%s slides back at raw %i, speeding up, and restarts its fall at age %i',
    (action, vx, restart) => {
      const { match, target } = place(action);
      ticks(match, restart);
      expect(target.vy).toBeCloseTo(restart * 70 * acc, 6);
      // Flag 0x1a zeroes vy and keeps vx, ax and gravity.
      match.step({}, {});
      expect(target.vy).toBeCloseTo(70 * acc, 6);
      const n = restart + 1;
      expect(target.x - 1200).toBeCloseTo(
        n * vx * raw + (15 * acc * n * (n + 1)) / 2,
        6,
      );
    },
  );

  it('falls as action 7 once a reaction ends airborne, keeping ax (0x411a80)', () => {
    const { match, target } = place('airBlock', -400);
    // The entry step, then its display.
    ticks(match, 1 + animationDuration('airBlock'));
    expect(target.action).toBe('jump');
    const { vx, vy } = target;
    match.step({}, {});
    // Action 7's op 0x01 (PC 99, flags 0xe) keeps vx, vy and ax; gravity 80.
    expect(target.vx - vx).toBeCloseTo(15 * acc, 9);
    expect(target.vy - vy).toBeCloseTo(80 * acc, 9);
    land(match, target);
    // Its landing handler (slot 1, PC 95) enters LEND (9).
    expect(target.action).toBe('land');
  });

  it("falls by its fighter's own fall, word 6 (+0x7586): its pose, gravity and landing", () => {
    const fall = (who: Who) => {
      const { match, target } = place('airBlock', -400, who);
      ticks(match, 1 + animationDuration('airBlock', who));
      const { vy } = target;
      match.step({}, {});
      const shown = [fighterPose(target).image, (target.vy - vy) / acc];
      land(match, target);
      return [...shown.map(Math.round), target.action];
    };
    // Ryuko's 7 holds 16 (PC 100) under gravity 80 and lands into LEND (9);
    // MASA's falls under 120 and ZENKA's 60; RARIO's lands crouching (12).
    expect(fall('ryuko')).toEqual([16, 80, 'land']);
    expect(fall('masa')).toEqual([119, 120, 'land']);
    expect(fall('zenka')).toEqual([135, 60, 'land']);
    expect(fall('rario')).toEqual([132, 80, 'crouchEnter']);
  });

  it('pushes the beam hit back at raw 150, then drifts it in at +10 (83)', () => {
    const { match, target } = place('hitRapid', 0);
    ticks(match, 15);
    expect(target.x - 1200).toBeCloseTo(15 * 150 * raw - 120 * 10 * acc, 6);
    ticks(match, 18);
    expect(target.x - 1200).toBeCloseTo(33 * 150 * raw - 561 * 10 * acc, 6);
  });

  it('plays the beam hits for 34 ticks, one branch of their op 0x20', () => {
    expect(animationDuration('hitRapid')).toBe(34);
    expect(animationDuration('airHitRapid')).toBe(34);
  });

  it('rolls a beam hit’s op 0x20 on entry and draws its branch (PC 957)', () => {
    // Kick 3's beam (190) spawns 380 as it strikes. The victim's next step
    // enters the reaction and rolls first, rand % 3 > 1 entering 83 + 18;
    // 380 (0x51) rolls at its first step, after the fighters'.
    const branches = new Set<Fighter['branch']>();
    for (let seed = 0; seed < 20; seed++) {
      const match = new Match('practice', false, seed);
      match.layers = [];
      const [f, target] = match.fighters;
      enter(match, f, RYUKO.kick3);
      target.x = f.x + 140;
      let contact = seed;
      while (target.action !== 'hitRapid') {
        contact = match.cpu.seed;
        match.step();
      }
      // The contact only queued it: nothing rolled by that tick's end.
      expect(contact).toBe(seed);
      const branch = new CpuVM([], 0, seed).random() % 3 > 1;
      expect(target.branch).toBe(branch ? '83+18' : null);
      branches.add(target.branch);
    }
    expect(branches).toEqual(new Set([null, '83+18']));
    // The branch swaps the first three poses.
    const images = (clip: 'hitRapid' | '83+18') =>
      [0, 3, 6, 9].map((age) => animationFrame(clip, age).image);
    expect(images('hitRapid')).toEqual([47, 52, 47, 47]);
    expect(images('83+18')).toEqual([52, 47, 52, 47]);
  });
});

describe('EX mode', () => {
  // EX Fire's shot: the object in its owner's slot 6.
  const shot = (match: Match, owner = 0) =>
    match.effects.find((e) => e.owner === owner && e.slot === 6);
  const exMatch = () => {
    const match = new Match();
    const [f, target] = match.fighters;
    target.x = f.x + 600;
    f.variables[0] = 10;
    return { match, f, target };
  };

  it('switches with EX Ch and NOR Ch for 50 power, or enters NO SUPER without it', () => {
    const broke = new Match();
    broke.step({ ex: true });
    // PCs 2858–2863: under 50 power in all, its branch (204 + 3) gives the
    // 50 back and jumps into NO SUPER (251).
    expect({
      ...broke.fighters[0],
      branch: playing(broke.fighters[0]),
      ex: exMode(broke.fighters[0]),
    }).toMatchObject({
      branch: '204+3',
      power: 0,
      ex: false,
    });
    const match = new Match();
    const [f] = match.fighters;
    f.power = 60;
    match.step({ ex: true });
    // EX Ch (204) spends 50, sets variable 0 (PC 2867) and spawns EX Obj 375.
    expect({ ...f, action: named(f), ex: exMode(f) }).toMatchObject({
      action: 'exChange',
      power: 10,
      ex: true,
    });
    expect(fightObjects(match).map((e) => e.clip)).toEqual([375]);
    expect(f.face).toBe(-1);
    match.step();
    // The HUD face (action 70) counts its cycle from the next tick.
    expect(f.face).toBe(0);
    ticks(match, animationDuration(RYUKO.exChange));
    expect([f.action, exMode(f)]).toEqual(['idle', true]);
    Object.assign(f, { stock: 1, power: 0 });
    match.step({ ex: true });
    // In EX mode PC 2866 enters NOR Ch (205), which clears it (PC 2880).
    expect({ ...f, action: named(f), ex: exMode(f) }).toMatchObject({
      action: 'norChange',
      stock: 0,
      power: 50,
      ex: false,
    });
    match.step();
    expect(f.face).toBe(-1);
  });

  it('starts a Vs. CPU round in EX mode for down held at PC 348', () => {
    // After 開始時's (30) blank display, 開始時 BR's 49-tick display and 162
    // ticks into + 3.
    expect(
      [211, 212, 213].map((down) => {
        const { f, match } = brIntro('ryuko', 0, (t) =>
          t === down ? { crouch: true } : {},
        );
        return [exMode(f), exMode(match.fighters[1])];
      }),
    ).toEqual([
      [false, false],
      [true, false],
      [false, false],
    ]);
  });

  it('fires a tapped EX Fire (231): a 30-damage shot at raw 800 through FB', () => {
    const { match, f, target } = exMatch();
    match.step({ axe: true });
    expect(named(f)).toBe('exFire');
    // Holding back doesn't charge: condition 4 is forward.
    ticks(match, 17, { left: true });
    expect(shot(match)).toBeUndefined();
    // At age 18 the charge check (PC 3445) falls through to 231 + 13, which
    // spawns 233 at (−6, −102) in slot 6. Its first step, the next tick,
    // calls 228: raw 800, from that tick's motion pass.
    match.step({ left: true });
    const ball = shot(match)!;
    expect(ball).toMatchObject({ clip: 233, age: -1, x: 291, y: -153 });
    match.step();
    expect(ball.age).toBe(0);
    expect(ball.vx).toBeCloseTo(11.993, 3);
    expect(ball.x).toBeCloseTo(291 + 11.993, 3);
    expect(ball.box).toMatchObject({ damage: 30, kind: 6 });
    for (let tick = 0; tick < 100 && target.hp === LIFE; tick++) match.step();
    // The hit queues the reaction and the shot's handler for their next
    // steps. Response 50 → FB (110) credits the striker 10 power (PC 1442)
    // and enters 75, whose stop reaches Ryuko too (0x4136ae) before his step
    // (the target, struck, is 0x4f).
    match.step();
    expect(target).toMatchObject({
      hp: LIFE - 30,
      action: 'hitHeavy',
      hitStop: 15,
    });
    expect(f).toMatchObject({ power: 13, hitStop: 14 });
    // The hit handler (slot 2) enters 235, a blank display for ten ticks.
    expect(ball).toMatchObject({ clip: 235, age: 0, box: null });
    ticks(match, 9);
    expect(shot(match)).toBe(ball);
    match.step();
    expect(shot(match)).toBeUndefined();
  });

  it('charges while forward is held: EX Fire 2 after 237, Genkai after 238', () => {
    const { match, f, target } = exMatch();
    match.step({ axe: true, right: true });
    const taken: unknown[] = [];
    for (let tick = 0; tick < 56; tick++) {
      match.step({ right: true });
      if (f.age === 0) taken.push(f.branch);
    }
    // Each op 0x16 (condition 4) after a charge display takes its jump.
    expect(taken).toEqual([
      '237+4',
      '237+9',
      '237+12',
      '237+15',
      '237+19',
      '237+22',
      '237+25',
      '237+29',
      '237+34',
    ]);
    // Released, 237's last check (PC 3475) enters EX Fire 2 (232), which sets
    // variable 12 (PC 3364): its shot calls 229, raw 1000 for 40.
    ticks(match, 2);
    expect(f).toMatchObject({
      branch: '237+34',
      age: 3,
      variables: expect.objectContaining({ 12: 10 }),
    });
    match.step();
    expect(shot(match)!.vx).toBeCloseTo(14.992, 3);
    expect(shot(match)!.box).toMatchObject({ damage: 40 });
    for (let tick = 0; tick < 100 && target.hp === LIFE; tick++) match.step();
    expect(target.hp).toBe(LIFE - 40);
    // The shot's hit handler (235), entered at its next step, clears it
    // (PC 3438).
    match.step();
    expect(f.variables[12]).toBe(0);

    const full = exMatch();
    full.match.step({ axe: true, right: true });
    let ticksTaken = 1;
    while (!shot(full.match)) {
      full.match.step({ right: true });
      ticksTaken++;
    }
    // 238 jumps to EX Fire Genkai (239), which recoils at raw −1000 and
    // spawns EFG Ball 240 (PC 3519), raw 1500 for 50.
    expect(ticksTaken).toBe(79);
    expect(full.f).toMatchObject({ branch: '238+30', age: 1 });
    expect(full.f.vx).toBeCloseTo(-14.992, 3);
    const big = shot(full.match)!;
    expect(big).toMatchObject({ clip: 240 });
    full.match.step({ right: true });
    expect(big.vx).toBeCloseTo(22.488, 3);
    for (let tick = 0; tick < 100 && full.target.hp === LIFE; tick++)
      full.match.step({ right: true });
    full.match.step({ right: true });
    // Response 58 → FBH (112) → 80; the ball explodes in 243.
    expect(full.target).toMatchObject({
      hp: LIFE - 50,
      action: 'launchAway',
      hitStop: 13,
    });
    expect(full.f.power).toBe(13);
    expect(big.clip).toBe(243);
  });

  it("replays the shot's display through the freeze (PC 3390)", () => {
    const { match, f } = exMatch();
    match.fighters[1].x = f.x + 900;
    ticks(match, 21, { axe: true });
    const ball = shot(match)!;
    expect(ball).toMatchObject({ clip: 233, age: 1 });
    match.freeze = 8;
    ticks(match, 2);
    // After its display, global 6 above 0 jumps it back to 234 + 8 with its
    // motion and box cleared, through the first display after the freeze.
    const x = ball.x;
    expect(ball).toMatchObject({ clip: '234+8', age: 0, box: null });
    for (let tick = 0; tick < 8; tick++) {
      match.step();
      expect(ball).toMatchObject({ clip: '234+8', x, box: null });
    }
    // The display after the freeze calls 228 again, and the motion pass
    // moves it on that tick.
    match.step();
    expect(ball.box).toMatchObject({ damage: 30 });
    expect(ball.x).toBeCloseTo(x + 11.993, 3);
  });

  it('stands a tick while the shot lives and breaks it on an opposing axe', () => {
    const { match, f } = exMatch();
    match.fighters[1].x = f.x + 1200;
    match.step({ axe: true });
    ticks(match, animationDuration(RYUKO.exFire));
    expect(f.action).toBe('idle');
    match.step({ axe: true });
    // 231's PC 3340 jumps to 225 while slot 6 lives.
    expect(named(f)).toBe('axeBusy');
    expect(shot(match)).toMatchObject({ clip: 233 });
    const versus = new Match();
    versus.fighters[0].variables[0] = 10;
    versus.step({ axe: true }, { axe: true });
    for (let tick = 0; tick < 30 && shot(versus)?.clip !== 235; tick++)
      versus.step();
    // The shot's slot-1 box and the axe's (y + 2000) each reach the other's
    // body: both break, without damage.
    expect(shot(versus)).toMatchObject({ clip: 235, age: 0 });
    expect(axes(versus, 1)).toMatchObject([{ clip: 230, age: 0 }]);
    expect(versus.fighters.map((f) => f.hp)).toEqual([LIFE, LIFE]);
  });

  it.each([
    [1, LIFE, false, 'efs', 0],
    [0, LIFE, false, 'noSuper', 0],
    // Its check of variable 0 (PC 3970) precedes EVIL's of life (PC 3974).
    [1, 147, false, 'efs', 0],
    [2, LIFE, true, 'efsCancel', 0],
    [1, LIFE, true, 'noSuper', 1],
  ] as const)(
    'enters EFS for Getter Beam with %i stocks at %i health (IORI: %s): %s',
    (stock, hp, iori, action, left) => {
      const { match, f, target } = exMatch();
      Object.assign(f, { stock, hp });
      if (iori) {
        target.x = f.x + 150;
        match.step({ iori: true });
        while (f.contact !== 2) match.step();
      }
      match.step({ getterBeam: true });
      // The reaction stops Ryuko first (see super-cancels IORI).
      while (f.hitStop) match.step();
      if (iori) match.step();
      // EFS (331) checks variable 6 (PC 4918) for EFS SC (332), which spawns
      // GENGAI! (253) itself.
      expect({ ...f, action: named(f) }).toMatchObject({ action, stock: left });
      expect(match.effects.some((e) => e.clip === 253)).toBe(
        action === 'efsCancel',
      );
    },
  );

  it('keeps the air Getter Beam (263) in EX mode', () => {
    const { match, f } = exMatch();
    Object.assign(f, { stock: 1, action: 'jump', y: -200 });
    match.step({ getterBeam: true });
    expect(named(f)).toBe('airGetterBeam');
  });

  it('fires four EFS Att Balls (336) and the final one (337)', () => {
    const { match, f, target } = exMatch();
    f.stock = 1;
    match.step({ getterBeam: true });
    const losses: [number, string][] = [];
    for (let tick = 0; tick < 300; tick++) {
      const hp = target.hp;
      match.step();
      // The reaction each hit queues.
      if (target.hp < hp)
        losses.push([
          hp - target.hp,
          (target.pending as { action: string }).action,
        ]);
    }
    // Each calls 243 on contact; 51 → FBB (111) → 83, and the final's 58 →
    // FBH (112) → 80.
    expect(losses).toEqual([
      [20, 'hitRapid'],
      [20, 'hitRapid'],
      [20, 'hitRapid'],
      [20, 'hitRapid'],
      [20, 'launchAway'],
    ]);
  });
});

describe('sound cues (op 0x03)', () => {
  it("plays a display's sounds as its script steps in, before the hit test", () => {
    const match = new Match();
    match.fighters[1].x = match.fighters[0].x + 150;
    match.step({ punch: true });
    ticks(match, 6);
    expect(match.sounds).toEqual([]);
    // Punch 1 plays 39 before the display it strikes from (PC 2364). The
    // hit queues 179 and spawns the hit effect 339.
    match.step();
    expect(match.fighters[0].pending).toEqual({ key: RYUKO.punchHit });
    expect(match.sounds).toEqual([{ owner: 0, index: 39 }]);
    // The effect plays 31 (PC 5084) at its first step, the next tick.
    match.step();
    expect(playing(match.fighters[0])).toBe(RYUKO.punchHit);
    expect(match.sounds).toEqual([{ owner: 0, index: 31 }]);
  });

  it("skips the heavy hit's voice on its op 0x20 branch (PC 794)", () => {
    const voiced = new Set<boolean>();
    for (let seed = 0; seed < 10; seed++) {
      const match = new Match('practice', false, seed);
      match.fighters[1].x = match.fighters[0].x + 150;
      match.step({ drill: true });
      const target = match.fighters[1];
      let struck = false;
      for (let tick = 0; tick < 120; tick++) {
        const hp = target.hp;
        match.step();
        // Each drill strike queues 75 afresh, entered at the next step.
        const entered = struck && target.action === 'hitHeavy';
        struck = target.hp < hp;
        if (!entered) continue;
        // Sound 14 sits between the roll and the branch's target (75 + 16).
        const voice = match.sounds.some((s) => s.owner === 1 && s.index === 14);
        expect(voice).toBe(target.branch === null);
        voiced.add(voice);
      }
    }
    expect(voiced).toEqual(new Set([true, false]));
  });

  it("plays the axe's impact (230, PC 3334) as it breaks", () => {
    const match = new Match();
    ticks(match, 22, { axe: true }, { axe: true });
    expect(axes(match).map((e) => e.clip)).toEqual([230, 230]);
    expect(match.sounds).toEqual([
      { owner: 0, index: 34 },
      { owner: 1, index: 34 },
    ]);
  });
});

describe('stage objects', () => {
  it("runs and draws every stage's objects for a minute", () => {
    for (const stage of Object.keys(STAGES) as Stage[]) {
      const match = new Match('practice', false, 1, ['ryuko', 'zoma'], stage);
      for (let tick = 0; tick < 6000; tick++) {
        match.step();
        for (const layer of match.layers)
          animationFrame(layer.clip, layer.age, layer.who);
      }
    }
  });
  it("makes Sport Court's objects at round setup, whose dancers roll before the fighters step (0x406610)", () => {
    const seed = 3;
    const match = new Match('practice', false, seed);
    // Actions 1–14 each hold a display: four screen objects, the court's
    // halves, its floor strip and seven dancers, all at z 0xc.
    expect(match.layers.map((layer) => [layer.clip, layer.z])).toEqual(
      Array.from({ length: 14 }, (_, i) => [i + 1, 0xc]),
    );
    match.step();
    // Each dancer's first step rolls its op 0x20 (PC 65): rand % 3 > 1
    // dances its second set, 26 records in.
    const cpu = new CpuVM([], 0, seed);
    const sets = [8, 9, 10, 11, 12, 13, 14].map((action) =>
      cpu.random() % 3 > 1 ? `${action}+26` : action,
    );
    expect(new Set(sets.map((set) => typeof set))).toEqual(
      new Set(['number', 'string']),
    );
    expect(match.layers.slice(7).map((layer) => layer.clip)).toEqual(sets);
    expect(match.cpu.seed).toBe(cpu.seed);
  });

  it("loops its track 5 ticks into round 1 alone, unless global 11 is 10 (Sport Court's PCs 15–23)", () => {
    const cues = (stage: Stage, round = 1, global11 = 0) => {
      const match = new Match('practice', false, 0, ['ryuko', 'ryuko'], stage);
      match.round = round;
      match.globals[11] = global11;
      const seen: number[][] = [];
      for (let tick = 1; tick <= 1400; tick++) {
        match.step();
        for (const { owner, index } of match.sounds)
          if (owner < 0) seen.push([tick, index]);
      }
      return seen;
    };
    // Its empty sound 0 (type 0) stops every sound; 2 is the 75-second track.
    expect(cues('court')).toEqual([
      [1, 0],
      [6, 2],
    ]);
    expect(cues('court', 2)).toEqual([]);
    expect(cues('court', 1, 10)).toEqual([[1, 0]]);
    // Greek's back2 (5) plays its 13-second jingle (4) first and its track
    // (3) 1290 ticks on.
    expect(cues('greek')).toEqual([
      [1, 0],
      [6, 4],
      [1296, 3],
    ]);
  });

  it('restarts a Train Morning object that runs out (0x4127b7)', () => {
    const match = new Match('practice', false, 0, ['ryuko', 'ryuko'], 'train');
    const tv = match.layers.find((layer) => layer.clip === 6)!;
    // The TV's 25 displays (PCs 31–55) run 640 ticks from its first step.
    ticks(match, 640);
    expect(tv.age).toBe(639);
    match.step();
    expect(tv).toMatchObject({ clip: 6, age: 0 });
  });

  it('rolls as the train leaves: it passes again, or its action restarts (PC 88)', () => {
    const seedFor = (pass: boolean) => {
      let seed = 0;
      while (rand(seed)[1] % 6 > 1 !== pass) seed++;
      return seed;
    };
    // PCs 58–87: 1008 + 8 + 8 + 6 + 25 × 8 + 500 ticks, then op 0x20 jumps
    // back to the last display (offset 31) when rand % 6 > 1.
    for (const pass of [false, true]) {
      const seed = seedFor(pass);
      const match = new Match(
        'practice',
        false,
        seed,
        ['ryuko', 'ryuko'],
        'train',
      );
      // The train alone rolls.
      match.layers = match.layers.filter((layer) => layer.clip === 7);
      const [train] = match.layers;
      ticks(match, 1730 + 1);
      expect(train).toMatchObject({ clip: pass ? '7+31' : 7, age: 0 });
      if (!pass) continue;
      // Its 500 ticks end in the same roll; running out restarts action 7,
      // where the train arrives, not the branch.
      ticks(match, 500);
      const again = rand(rand(seed)[0])[1] % 6 > 1;
      expect(train).toMatchObject({ clip: again ? '7+31' : 7, age: 0 });
    }
  });

  it("spawns Sakura Night's petals as stage objects, which fly until op 0x05 deletes them (0x412c40)", () => {
    // Action 21's first step rolls (PC 202): rand % 3 > 1 jumps 5 records
    // on; otherwise PC 203 spawns petal 2 at (280, 300), one in front.
    let seed = 0;
    while (rand(seed)[1] % 3 > 1) seed++;
    const match = new Match(
      'practice',
      false,
      seed,
      ['ryuko', 'ryuko'],
      'sakuranight',
    );
    match.layers = match.layers.filter((layer) => layer.clip === 21);
    match.step();
    const petal = match.layers.find((layer) => layer.clip !== 21)!;
    expect(petal).toMatchObject({
      clip: 2,
      who: 'sakuranight',
      x: 280 * 1.5,
      y: (300 - 920) * 1.5,
      z: 0xd,
      owner: -1,
      stage: { home: 2, x: 100, y: 100 },
    });
    expect(fightObjects(match)).toEqual([]);
    // Its first step sets ax -7, vx 300 and vy 150 (PC 4), and the motion
    // pass moves it.
    match.step();
    const v = (655 / 65536) * 1.5;
    const a = (393 / 65536) * 1.5;
    expect(petal.x).toBeCloseTo(280 * 1.5 + 300 * v - 7 * a, 9);
    expect(petal.y).toBeCloseTo((300 - 920) * 1.5 + 150 * v, 9);
    // Its displays run 365 ticks (PCs 5-24), then op 0x05 deletes it.
    ticks(match, 364);
    expect(match.layers).toContain(petal);
    match.step();
    expect(match.layers).not.toContain(petal);
  });

  it("restarts Sakura Street's action 17 at once when its roll passes the action's end (PC 159)", () => {
    // After two 13-tick displays PC 156 jumps back into the loop when
    // rand % 6 > 1. Falling through, two displays later PC 159 jumps 255
    // records on, past the action's end, when rand % 6 > 4.
    let seed = 0;
    while (rand(seed)[1] % 6 > 1 || rand(rand(seed)[0])[1] % 6 <= 4) seed++;
    const match = new Match(
      'practice',
      false,
      seed,
      ['ryuko', 'ryuko'],
      'sakura',
    );
    match.layers = match.layers.filter((layer) => layer.clip === 17);
    const [layer] = match.layers;
    ticks(match, 52);
    expect(layer).toMatchObject({ clip: 17, age: 51 });
    match.step();
    expect(layer).toMatchObject({ clip: 17, age: 0 });
  });
});

// HPA-771: the authoritative facts the scene drains each tick. Each test
// drives the real damage funnels and the round controller; the scene's own
// gate (practice, cheats) lives in scene.test.ts.
describe('achievement facts', () => {
  // Steps to the round's result, draining like the scene does after each
  // step, and returns every fact the match produced on the way.
  const factsToWinner = (
    match: Match,
    input: Input = {},
    opponent: Input = {},
  ) => {
    const facts: AchievementFact[] = [];
    for (let tick = 0; tick < 3000 && !match.winner; tick++) {
      match.step(input, opponent);
      facts.push(...match.drainFacts());
    }
    return facts;
  };
  // The opponent falls with no further contact: the controller reads its
  // empty life and commits the 1P's win through the real result path.
  const finish = (match: Match) => {
    const [, two] = match.fighters;
    two.hp = 0;
    two.downed = true;
    return factsToWinner(match);
  };
  // A Vs. match's fight phase, after its intro and lettering.
  const fight = (match: Match) => {
    while (match.roundTicks <= match.fightTick) match.step({}, {});
  };

  it('emits the 1P’s perfect round-won from full or reduced initial life', () => {
    for (const life of [undefined, 120]) {
      const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
      const [one, two] = match.fighters;
      if (life !== undefined) one.hp = life;
      two.hp = 1;
      match.step({ axe: true }, {});
      expect(factsToWinner(match)).toEqual([
        { type: 'round-won', perfect: true },
      ]);
    }
  });

  it('keeps a round imperfect after a heal to full life', () => {
    const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    const [one, two] = match.fighters;
    one.x = 300;
    two.x = 500;
    two.facing = -1;
    strike(match, two, RYUKO.punch);
    match.step({}, {});
    match.step({}, {});
    expect(one.hp).toBe(LIFE - 10);
    // The HP the lettering reads is back to full; the round's own record
    // still holds the hit.
    one.hp = one.maxHp;
    expect(finish(match)).toEqual([{ type: 'round-won', perfect: false }]);
  });

  it('counts a chip through a guard but not a zero-loss block', () => {
    const chip = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    const [one, two] = chip.fighters;
    one.x = 300;
    two.x = 500;
    two.facing = -1;
    pose(chip, two, 'iori', 20);
    chip.step({ guard: true }, {});
    chip.step({ guard: true }, {});
    expect(one.hp).toBe(LIFE - 3);
    expect(finish(chip)).toEqual([{ type: 'round-won', perfect: false }]);

    // Punch 1's kind 3 box chips nothing, so the actual HP never moved.
    const block = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    const [blocker, puncher] = block.fighters;
    blocker.x = 300;
    puncher.x = 500;
    puncher.facing = -1;
    strike(block, puncher, RYUKO.punch);
    block.step({ guard: true }, {});
    block.step({ guard: true }, {});
    expect(blocker.hp).toBe(LIFE);
    expect(finish(block)).toEqual([{ type: 'round-won', perfect: true }]);
  });

  it('ignores the 1P’s explicit self-cost (an op 0x15 take outside a reaction)', () => {
    const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    const [one] = match.fighters;
    // As the actor's own script runs it (TRAINING's P, SWW's Roll Crash).
    (
      match as unknown as {
        runEvent(actor: Fighter, owner: number, event: object): boolean;
      }
    ).runEvent(one, 0, {
      op: 'power',
      selfLife: -100,
      selfPower: 0,
      otherLife: 0,
      otherPower: 0,
      t: 0,
    });
    expect(one.hp).toBe(LIFE - 100);
    expect(finish(match)).toEqual([{ type: 'round-won', perfect: true }]);
  });

  it('counts a throw, a drain and GON MISS’s take against the 1P', () => {
    const thrown = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    const [victim, thrower] = thrown.fighters;
    victim.x = 300;
    thrower.x = 400;
    thrower.facing = -1;
    for (let tick = 0; tick < 200; tick++) thrown.step({}, { throw: true });
    expect(victim.hp).toBe(LIFE - 30);
    expect(finish(thrown)).toEqual([{ type: 'round-won', perfect: false }]);

    // LIZARD's 282 drains the met player for 79 at t 272 (self +10).
    const drain = new Match('practice', false, 0, ['ryuko', 'lizard']);
    const [drained, lizard] = drain.fighters;
    drained.x = 300;
    lizard.x = 460;
    lizard.facing = -1;
    enter(drain, lizard, 282, 271);
    drain.step({}, {});
    expect(drained.hp).toBe(LIFE - 79);
    expect(finish(drain)).toEqual([{ type: 'round-won', perfect: false }]);

    const miss = new Match('practice', false, 0, ['ryuko', 'chung']);
    const [floating] = miss.fighters;
    floating.y = -200;
    (miss as unknown as { queue(f: Fighter, a: 'gonMiss'): void }).queue(
      floating,
      'gonMiss',
    );
    for (let tick = 0; tick < 3000 && floating.action !== 'launchAway'; tick++)
      miss.step({}, {});
    expect(floating.hp).toBe(LIFE - 40);
    expect(finish(miss)).toEqual([{ type: 'round-won', perfect: false }]);
  });

  it('emits no round-won on a loss or a draw', () => {
    const lost = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    lost.fighters[0].hp = 0;
    expect(factsToWinner(lost)).toEqual([]);
    expect(lost.winner).toBe('opponent');

    const draw = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    for (const f of draw.fighters) f.hp = 0;
    expect(factsToWinner(draw)).toEqual([]);
    expect(draw.winner).toBe('draw');
  });

  it('resets the damage mark when the next round seats the 1P', () => {
    const match = new Match('cpu', true, 0, ['ryuko', 'ryuko']);
    fight(match);
    const [, target] = match.fighters;
    target.hp = 1;
    match.step({ axe: true }, {});
    expect(factsToWinner(match)).toEqual([
      { type: 'round-won', perfect: true },
    ]);
    for (let tick = 0; tick < 3000 && match.round === 1; tick++)
      match.step({}, {});
    fight(match);
    // Round 2: the 1P takes a hit before winning.
    const [one, next] = match.fighters;
    one.x = 300;
    next.x = 500;
    next.facing = -1;
    strike(match, next, RYUKO.punch);
    match.step({}, {});
    match.step({}, {});
    expect(one.hp).toBeLessThan(LIFE);
    expect(finish(match)).toEqual([{ type: 'round-won', perfect: false }]);
  });

  it('follows the active TEAM VS 1P seat across a lost round', () => {
    const match = Match.team(
      [
        ['ryuko', 'zoma'],
        ['ryuko', 'kiki'],
      ],
      'court',
      0,
    );
    fight(match);
    // The first 1P seat takes a hit, then loses the round.
    const [one, two] = match.fighters;
    one.x = 300;
    two.x = 500;
    two.facing = -1;
    strike(match, two, RYUKO.punch);
    match.step({}, {});
    match.step({}, {});
    expect(one.hp).toBeLessThan(LIFE);
    one.hp = 0;
    one.downed = true;
    let first: Match['winner'] = null;
    for (let tick = 0; tick < 3000 && match.round === 1; tick++) {
      match.step({}, {});
      if (match.winner) first = match.winner;
    }
    expect(first).toBe('opponent');
    expect(match.members).toEqual([1, 0]);
    expect(match.fighters.map((f) => f.who)).toEqual(['zoma', 'ryuko']);
    fight(match);
    // The new 1P seat's own clean round is perfect: the old seat's damage
    // was never its own.
    const [, enemy] = match.fighters;
    enemy.hp = 0;
    enemy.downed = true;
    expect(factsToWinner(match)).toEqual([
      { type: 'round-won', perfect: true },
    ]);
  });

  it('counts only native hostile Doras — never the 1P or an ally', () => {
    // Two Dora seats behind the 1P: the first hostile, the second its ally.
    const base = scenarioOf('ryuko')[0] as Battle;
    const seat = base.slots[0]!;
    const match = Match.story('ryuko', {
      ...base,
      slots: [
        { ...seat, player: ROSTER.indexOf('dora'), flags: 0, enemies: 3 },
        { ...seat, player: ROSTER.indexOf('dora'), flags: 0x201, enemies: 2 },
      ],
    });
    expect(match.enemiesOfOne).toEqual([match.fighters[1]]);
    expect(match.fighters[1].who).toBe('dora');
    expect(match.fighters[2].who).toBe('dora');

    // DoraEmon's own boss route seats his hostile mirror on stage 3, while
    // the 1P is Dora himself.
    const mirror = Match.story(
      'dora',
      bossBrAnotherStages('dora').stage3,
      0,
      undefined,
      undefined,
      true,
    );
    expect(mirror.fighters[0].who).toBe('dora');
    expect(mirror.enemiesOfOne.filter((f) => f.who === 'dora')).toHaveLength(1);
  });

  it('clears an undrained round fact at the next step’s entry', () => {
    const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    match.fighters[1].hp = 1;
    match.step({ axe: true }, {});
    for (let tick = 0; tick < 3000 && !match.winner; tick++) match.step();
    // The real fact is still buffered: no drain happened before the step.
    const pending = (match as unknown as { facts: AchievementFact[] }).facts;
    expect(pending).toEqual([{ type: 'round-won', perfect: true }]);
    match.step();
    expect(match.drainFacts()).toEqual([]);
  });

  it('clears a seeded fact on a resultReady step’s early return', () => {
    const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    for (const f of match.fighters) f.action = 'win';
    match.winner = 'player';
    match.endingTicks = ROUND_END_TICKS;
    expect(match.resultReady).toBe(true);
    (match as unknown as { facts: AchievementFact[] }).facts.push({
      type: 'battle-won',
    });
    const ticks = match.ticks;
    match.step();
    // The step returned before advancing anything, and dropped the buffer.
    expect(match.ticks).toBe(ticks);
    expect(match.drainFacts()).toEqual([]);
  });

  it('wins a clean Vs. CPU match with the short TRAINING P-HP sequence', () => {
    // The Playwright acceptance journey (HPA-771) in miniature: TRAINING's
    // P-HP from idle drains Zoma 100 at any range (training.test.ts:105), so
    // pressing it whenever TRAINING is idle wins every round. The CPU is
    // live (one input argument, as the scene steps it), so damage varies by
    // seed; every representative seed still wins 3-0, and the match-won
    // fact the scene emits at resultReady is the qualifying one when a
    // round is not perfect. A press is one tick, then two released, which
    // is the keydown/keyup edge the scene's pressed counter gives it.
    const expected = [
      { seed: 2, presses: 28, perfect: [true, false, false] },
      { seed: 3, presses: 18, perfect: [false, false, true] },
      { seed: 7, presses: 18, perfect: [true, true, true] },
      { seed: 42, presses: 19, perfect: [false, true, false] },
    ];
    for (const { seed, presses, perfect } of expected) {
      const match = new Match('cpu', true, seed, ['training', 'zoma']);
      const facts: AchievementFact[] = [];
      let punches = 0;
      let release = 0;
      for (let tick = 0; tick < 8000 && !match.resultReady; tick++) {
        const [one] = match.fighters;
        const press =
          match.roundTicks > match.fightTick &&
          one.action === 'idle' &&
          release === 0;
        if (press) {
          punches++;
          release = 2;
        } else if (release > 0) release--;
        match.step(press ? { punch: true } : {});
        facts.push(...match.drainFacts());
      }
      expect(match.resultReady).toBe(true);
      expect(match.matchWinner).toBe('player');
      expect(match.wins).toEqual([3, 0]);
      expect(punches).toBe(presses);
      expect(facts).toEqual(
        perfect.map((yes) => ({ type: 'round-won', perfect: yes })),
      );
    }
  });
});
