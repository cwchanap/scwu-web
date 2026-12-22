import { describe, expect, it, vi } from 'vitest';
import { animationFrame } from './animations';
import type { Action, ObjectKey } from './animations';
import { CHARACTERS, lifeOf, stocksOf } from './characters';
import type { Stage, Who } from './characters';
import { DEFAULT_CHEATS, enGainOf } from './cheats';
import type { CheatOptions } from './cheats';
import { DUMMY_BEHAVIORS } from './dummy';
import { FIGHT_TICK } from './hud';
import { EX_MODE, exMode } from './matchActors';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import { CharacterSelect } from './select';
import { base, enter, moveTicks, named } from './testing';

// A Vs. match the select screen started: global 3 is 50 (KGT PCs 541, 548,
// 585), global 10 is 0 (PC 542), so each 開始時 takes its VS path.
// A VS as its select screen leaves the globals, with any changed.
const vsMatch = (
  who: Who = 'ryuko',
  seed = 0,
  stage: Stage = 'court',
  globals?: Record<number, number>,
) => {
  const match = new Match('cpu', true, seed, [who, who], stage, true);
  Object.assign(match.globals, globals);
  return match;
};
const steps = (match: Match, ticks: number, input: Input = {}) => {
  for (let t = 0; t < ticks; t++) match.step(input);
};
// Source pixels.
const at = (f: Fighter) => f.x / 1.5;
// The VS 1P banners, Ryuko's 54 and Zoma's 53, and the VS 2P ones after.
const banners = (match: Match, vs = 54) =>
  match.effects
    .filter((e) =>
      [vs, `${vs}+9`, vs + 1, `${vs + 1}+9`].includes(e.clip as never),
    )
    .map((e) => [e.owner, e.clip, e.facing]);
// Both pairs, player 2's facing left (+0x5c, 0x411cd9).
const both = (vs: number) => [
  [0, vs, 1],
  [0, `${vs}+9`, 1],
  [1, vs + 1, -1],
  [1, `${vs + 1}+9`, -1],
];
// Op 0x01 velocity, 16.16 scaled by floor(65536 / 100), per tick.
const speed = (raw: number) => (raw * 655) / 65536;

describe('round-active signal (authored, HPA-771)', () => {
  it('turns live only once the fight phase begins, and off with a result', () => {
    const match = vsMatch();
    expect(match.roundActive).toBe(false);
    while (match.roundTicks < match.fightTick) match.step();
    // FIGHT's own tick is still phase 0; phase 1 reads from the next tick.
    expect(match.roundActive).toBe(false);
    match.step();
    expect(match.roundActive).toBe(true);
    match.winner = 'player';
    expect(match.roundActive).toBe(false);
    // A no-intro practice match reads commands from its first step.
    expect(new Match('practice').roundActive).toBe(true);
  });
});

describe("Ryuko's VS 開始時 (30)", () => {
  it('vanishes and dashes back as player 2 charges past and backs off, then walks in Round 1', () => {
    const match = vsMatch();
    const [p1, p2] = match.fighters;
    // VS single places the players at 390 and 890 (0x408ac3).
    expect([at(p1), at(p2), p1.facing, p2.facing]).toEqual([390, 890, 1, -1]);
    // Player 2's HUD face object first steps in the third tick, setting its
    // variable 2 (Team VS 2P + 2, PC 481).
    steps(match, 2);
    expect(p2.variables[2] ?? 0).toBe(0);
    match.step();
    expect([p1.variables[2] ?? 0, p2.variables[2]]).toEqual([0, 1]);
    steps(match, 2);
    expect([p1.branch, p2.branch, at(p1), at(p2)]).toEqual([30, 30, 390, 890]);
    expect(animationFrame(30, p1.age).image).toBe(0);
    // Round 1 (PC 290) spawns VS 1P's two banners (PCs 293–294) and dashes
    // back at −10000, which the camera window (320 + 50) stops. Player 2's
    // test of variable 2 (PC 289) takes 開始時 2P (31), which clears it (PC
    // 310), spawns VS 2P's two (55, PCs 314–315) and dashes forward at 10000.
    match.step();
    expect([p1.branch, p2.branch, at(p1), p2.variables[2]]).toEqual([
      '30+9',
      '31+5',
      370,
      0,
    ]);
    expect(at(p2)).toBeCloseTo(890 - speed(10000), 6);
    match.step();
    expect(banners(match)).toEqual(both(54));
    // Player 2's charge drags the camera to the stage's end, where both stop
    // at 50 (0x40fba2); 2870 for 15 ticks then walks player 1 in, and −10500
    // for 10 backs player 2 off to the window's right edge, scroll 277 + 590.
    steps(match, 23);
    const cross = 15 * speed(2870);
    expect(at(p1)).toBeCloseTo(50 + cross, 6);
    expect(at(p2)).toBe(867);
    expect([p1.facing, p2.facing]).toEqual([1, -1]);
    expect(banners(match)).toEqual(both(54));
    // Image 3 for 70 ticks, then Round 1 (33) from its start (PC 305), which
    // 開始時 2P jumps back into (PC 321).
    steps(match, 70);
    expect([p1.branch, animationFrame('30+9', p1.age - 1).image]).toEqual([
      '30+9',
      3,
    ]);
    match.step();
    expect([p1.branch, p2.branch]).toEqual([33, 33]);
    // OP super Charge (39) takes VS CHARGE (38) for global 3 > 40 (PC 417).
    match.step();
    expect(
      match.effects.filter((e) => e.clip === 38).map((e) => e.owner),
    ).toEqual([0, 1]);
    // Round 1 steps back at −2000 for 5 ticks, which the window's left edge
    // stops: the camera nears its aim, trunc((480.26 + 867) / 2) − 320 =
    // 353, by halves, truncating to 352. Then it walks in at 200 for 50.
    steps(match, 48);
    expect(at(p1)).toBeCloseTo(50 + cross, 6);
    steps(match, 5);
    expect(at(p1)).toBe(352 + 50);
    steps(match, 50);
    expect(at(p1)).toBeCloseTo(352 + 50 + 50 * speed(200), 6);
    // 100 ticks of 開始時 and Round 1's 254 run out into idle.
    steps(match, 149);
    expect([named(p1), named(p2)]).toEqual(['33', '33']);
    match.step();
    expect([p1.action, p2.action]).toEqual(['idle', 'idle']);
    // No stocks, where OP super Charge charges two; they face each other as
    // the round starts.
    while (match.roundTicks < FIGHT_TICK - 1) match.step();
    expect(match.fighters.map((f) => [f.stock, f.power])).toEqual([
      [0, 0],
      [0, 0],
    ]);
    match.step();
    expect([p1.action, p1.facing, p2.facing]).toEqual(['idle', 1, -1]);
  });

  it("enters EX mode while down is held at Round 1's check (PC 348)", () => {
    const run = (tick: number) => {
      const match = vsMatch();
      for (let t = 0; t < 330; t++)
        match.step(t === tick ? { crouch: true } : {});
      return [named(match.fighters[0]), exMode(match.fighters[0])];
    };
    expect(run(316)).toEqual(['33', false]);
    // 'Chage Character' (37) sets variable 0 to 10 and rejoins Round 1.
    expect(run(317)).toEqual(['37', true]);
  });

  it('plays Demo twice from round 2, its EX check between (PC 307)', () => {
    const match = vsMatch();
    while (match.roundTicks < FIGHT_TICK) match.step();
    match.fighters[1].hp = 0;
    while (match.round === 1) match.step();
    const [p1, p2] = match.fighters;
    expect([at(p1), at(p2), p1.branch]).toEqual([390, 890, 30]);
    steps(match, 6);
    // No banners past round 1; the same dashes, player 2's from 開始時 2P +
    // 7 (PC 313).
    expect([p1.branch, p2.branch, at(p1), banners(match)]).toEqual([
      30,
      31,
      370,
      [],
    ]);
    expect(at(p2)).toBeCloseTo(890 - speed(10000), 6);
    steps(match, 95);
    // Demo (28) inlined from age 100: images 3, 6, 8, 7, 6, 2, 1, 295.
    expect(animationFrame(30, p1.age).image).toBe(3);
    steps(match, 124);
    expect(p1.branch).toBe(30);
    match.step({ crouch: true });
    // 'Chage Character' + 3 sets variable 0 and calls Demo again.
    expect([p1.branch, exMode(p1), p2.branch, exMode(p2)]).toEqual([
      '37+3',
      true,
      31,
      false,
    ]);
    steps(match, 124);
    expect([p1.action, p2.action]).toEqual(['script', 'script']);
    match.step();
    expect([p1.action, p2.action]).toEqual(['idle', 'idle']);
  });

  it("plays each fighter's own, or DoraEmon's Br. intro, whom the original never offers", () => {
    const mixed = new Match('cpu', true, 0, ['ryuko', 'zoma'], 'court', true);
    expect(mixed.fighters.map((f) => f.branch)).toEqual([30, 28]);
    const other = new Match('cpu', true, 0, ['zoma', 'dora'], 'court', true);
    expect(other.fighters.map((f) => f.action)).toEqual(['script', 'intro']);
  });

  it("ends player 2's mark as DoraEmon's intro runs out into 通常立ち, which clears it (PC 6)", () => {
    const match = vsMatch('dora');
    const p2 = match.fighters[1];
    steps(match, 3);
    expect(p2.variables[2]).toBe(1);
    while (p2.action === 'intro') match.step();
    expect([p2.action, p2.variables[2]]).toEqual(['idle', 0]);
  });
});

// The 開始時 the other fighters share with Ryuko's: VS 1P twice, the dash
// back, an image held 70 ticks while Black and OP super Charge spawn, then
// in round 1 the action the round copy jumps to, from its start; player 2's
// 開始時 2P (start + 1) charges in under VS 2P (banner + 1). Each row: those
// actions and images, round 2's images by age, the ticks to idle in rounds 1
// and 2, how far round 1's action walks in from the window's left edge, and
// the action it runs out of when that action jumps on, with a seed whose
// rolls both take it, the timelines the round copy and 開始時 2P jump to,
// and how many VS CHARGEs each has.
const TEMPLATE: {
  who: Who;
  start: number;
  round1: number;
  banner: number;
  image: number;
  charge: number;
  demo: [number, number][];
  idle: [number, number];
  walk?: number;
  ends?: number | string;
  seed?: number;
  copy?: ObjectKey;
  twoP?: ObjectKey | false;
  globals?: Record<number, number>;
  charges?: number;
}[] = [
  // Start N (31, PC 284): 250 ticks of displays (PCs 308–321). From round 2
  // image 114 for 30 ticks (PC 285), then DEMO STAND (41) four times (PC
  // 286): 113, 114, 115 and 114 for 11, 11, 22, 11.
  {
    who: 'zoma',
    start: 28,
    round1: 31,
    banner: 53,
    image: 113,
    charge: 35,
    demo: [
      [99, 113],
      [100, 114],
      [129, 114],
      [130, 113],
      [141, 114],
      [152, 115],
      [174, 114],
      [185, 113],
      [349, 114],
    ],
    idle: [351, 351],
  },
  // Round 1 (33, PC 302): 250 ticks of displays, Start Smoke (331) at PC
  // 333. From round 2 DEMO Stand (28) twice (PC 303): 113 for 25, then 114
  // and 115 for 20 each.
  {
    who: 'kiki',
    start: 30,
    round1: 33,
    banner: 53,
    image: 113,
    charge: 37,
    demo: [
      [100, 113],
      [125, 114],
      [145, 115],
      [225, 113],
      [250, 114],
      [349, 114],
    ],
    idle: [351, 351],
  },
  // ROUND 1 (33, PC 306): 200 ticks of displays with OP eff (36) twice at
  // PCs 335–336, its EX check (PC 338), then Demo stand (27) once. From
  // round 2 Demo stand twice (PC 307), the EX check (PC 308), then three
  // times (PC 309): 113, 114, 115 and 114 for 15, 10, 15, 10.
  {
    who: 'chung',
    start: 30,
    round1: 33,
    banner: 54,
    image: 113,
    charge: 38,
    demo: [
      [100, 113],
      [115, 114],
      [125, 115],
      [140, 114],
      [150, 113],
      [340, 114],
      [349, 114],
    ],
    idle: [351, 351],
  },
  // Round 1 (32, PC 326): Ami (34), 115 blank ticks, its EX check (PC 356),
  // displays (PCs 357–361) and Demo stand (27) once. From round 2 one tick
  // more of image 113 (PC 327), Demo stand twice (PC 328), the EX check
  // (PC 329), then once more (PC 330): 113 to 117 and back, 8 ticks each,
  // 18 for 117.
  {
    who: 'amiro',
    start: 29,
    round1: 32,
    banner: 56,
    image: 113,
    charge: 40,
    demo: [
      [100, 113],
      [109, 114],
      [117, 115],
      [125, 116],
      [133, 117],
      [151, 116],
      [192, 114],
      [341, 113],
      [349, 113],
    ],
    idle: [351, 351],
  },
  // Round 1 (35, PC 329): 206 ticks of displays, its EX check (PC 363),
  // then 44 more (PCs 364–367). From round 2 image 114 for 4 ticks (PC 330),
  // DEMO STAND (30) three times (PC 331), the EX check (PC 332), then three
  // times more (PC 333): 113 for 15, 114 to 117 for 5 each, 114 for 6.
  {
    who: 'anmc',
    start: 32,
    round1: 35,
    banner: 56,
    image: 113,
    charge: 40,
    demo: [
      [100, 114],
      [103, 114],
      [104, 113],
      [119, 114],
      [124, 115],
      [129, 116],
      [134, 117],
      [139, 114],
      [145, 113],
      [349, 114],
    ],
    idle: [351, 351],
  },
  // Round 1 (33, PC 287): 200 ticks of displays, its EX check (PC 328),
  // then 50 more. From round 2 Demo Stand (28) three times (PC 288), the
  // EX check (PC 289), then twice (PC 290): 113, 114, 115 and 114 for 12,
  // 12, 14, 12.
  {
    who: 'giant',
    start: 30,
    round1: 33,
    banner: 57,
    image: 113,
    charge: 38,
    demo: [
      [111, 113],
      [112, 114],
      [124, 115],
      [138, 114],
      [150, 113],
      [338, 114],
      [349, 114],
    ],
    idle: [351, 351],
  },
  // Round 1 (35, PC 356): 214 ticks of displays, its EX check (PC 403),
  // 26 more, then image 113 through 開始時 BR + 16 in EX mode (PC 410) or
  // 194, 10 ticks. From round 2 image 620 for 2 ticks (PC 357), Demo stand
  // (49) twice (PC 358), the EX check (PC 359), then twice more (PC 360):
  // 621, 622, 624, 623, 622 and 620 for 13, 10, 6, 13, 12, 8.
  {
    who: 'suneo',
    start: 32,
    round1: 35,
    banner: 63,
    image: 621,
    charge: 42,
    demo: [
      [99, 621],
      [100, 620],
      [102, 621],
      [115, 622],
      [125, 624],
      [131, 623],
      [144, 622],
      [156, 620],
      [164, 621],
      [349, 620],
    ],
    idle: [351, 351],
  },
  // Round 1 (35, PC 350) steps back at −2000 for 5 ticks, which the window's
  // left edge stops, and walks in at 110 for 90 (PCs 374–385), 255 ticks in
  // all. From round 2 image 117 for
  // 5 ticks (PC 351), then Demo Stand (29) seven times (PC 352): 113 to 117
  // for 7 ticks each.
  {
    who: 'yo',
    start: 32,
    round1: 35,
    banner: 55,
    image: 113,
    charge: 39,
    demo: [
      [99, 113],
      [100, 117],
      [105, 113],
      [112, 114],
      [119, 115],
      [126, 116],
      [133, 117],
      [140, 113],
      [349, 117],
    ],
    idle: [356, 351],
    walk: 90 * speed(110),
  },
  // Round 1 (36, PC 368): 125 ticks of blanks and displays, its EX check
  // (PC 403), then STAND DEMO 2 (30) once. From round 2 STAND DEMO 2 once
  // (PC 371), the EX check (PC 372), then once more (PC 373): image 365 for
  // 125 ticks.
  {
    who: 'sin',
    start: 33,
    round1: 36,
    banner: 57,
    image: 365,
    charge: 41,
    demo: [
      [100, 365],
      [349, 365],
    ],
    idle: [351, 351],
  },
  // Round 1 (34, PC 348): blanks for 200 ticks while OP (35) and OP bkg
  // (37) spawn, then it jumps on into OP lend (36, PC 392), his Br. intro's
  // landing, 50 more, played inline. From round 2 DEMO STAND (29) twice by op 0x0b: from
  // PC 11 (PC 349), then from its start (PC 350).
  {
    who: 'lizard',
    start: 31,
    round1: 34,
    banner: 57,
    image: 113,
    charge: 41,
    demo: [
      [99, 113],
      [100, 117],
      [103, 118],
      [153, 119],
      [158, 120],
      [165, 121],
      [179, 113],
      [194, 114],
      [336, 121],
      [349, 121],
    ],
    idle: [351, 351],
  },
  // Round 1 (33, PC 326) steps back at −2250 for 5 ticks, which the window's
  // left edge stops, waits 45, walks in at 200 for 56 (PCs 352–365), shows image 113 for 26, checks down
  // (PC 367) and calls Demo stand (28) from + 2. From round 2 image 113 for
  // 14 ticks (PC 327), Demo stand from + 2 (PC 328), the EX check (PC 329),
  // then Demo stand again (PC 330).
  {
    who: 'kay',
    start: 30,
    round1: 33,
    banner: 54,
    image: 114,
    charge: 38,
    demo: [
      [99, 114],
      [100, 113],
      [114, 114],
      [122, 115],
      [130, 116],
      [139, 117],
      [145, 118],
      [151, 119],
      [157, 120],
      [163, 113],
      [349, 113],
    ],
    idle: [351, 351],
    walk: 56 * speed(200),
  },
  // Round 1 (34, PC 343): 250 ticks of displays, unless its roll takes op2
  // (below). From round 2 image 113 for 14 ticks (PC 344), then Demo Stand
  // (29) twice (PC 345): 113, 114, 115, 114 and 113 for 50, 5, 8, 5, 50.
  {
    who: 'dido',
    start: 31,
    round1: 34,
    banner: 58,
    image: 113,
    charge: 36,
    demo: [
      [99, 113],
      [163, 113],
      [164, 114],
      [169, 115],
      [177, 114],
      [182, 113],
      [282, 114],
      [300, 113],
      [349, 113],
    ],
    idle: [351, 351],
    seed: 1,
  },
  // 開始時 jumps into 開始時 1P (37, PC 340), the template from + 8, holding
  // a blank, and player 2's into 開始時 2P (38). Round 1 (40, PC 360): 170 ticks of displays unless its rolls
  // take others (below), its EX check (PC 413), then STAND DEMO (31) once.
  // From round 2 image 116 for 10 ticks (PC 362), STAND DEMO from + 2
  // twice (PC 363), the EX check (PC 364), then STAND DEMO once (PC 365):
  // 117, 115 and 116 for 15, 45 and 20.
  {
    who: 'sakuya',
    start: 36,
    copy: '37+8',
    twoP: '38+5',
    round1: 40,
    banner: 66,
    image: 0,
    charge: 50,
    demo: [
      [99, 0],
      [100, 116],
      [110, 117],
      [125, 115],
      [170, 116],
      [190, 117],
      [270, 117],
      [285, 115],
      [330, 116],
      [349, 116],
    ],
    idle: [351, 351],
    seed: 5,
  },
  // Round 1 (33, PC 306): 151 ticks of displays, its EX check (PC 356),
  // then 99 more. From round 2 image 116 for 42 ticks (PC 307), DEMO stand
  // (27) once (PC 308), the EX check (PC 309), then once more (PC 310):
  // 117, 116, 115 and 116 twice over, 13 ticks each.
  {
    who: 'alex',
    start: 30,
    round1: 33,
    banner: 56,
    image: 117,
    charge: 40,
    demo: [
      [99, 117],
      [100, 116],
      [142, 117],
      [155, 116],
      [168, 115],
      [181, 116],
      [194, 117],
      [337, 116],
      [349, 116],
    ],
    idle: [351, 351],
  },
  // Round 1 (37, PC 373) hops on image 306 (PCs 405–413), holding it until
  // it lands in + 10, 159 ticks in: its EX check (PC 415), images 124 and
  // 123, then DEMO stand (29) from + 1. From round 2 image 116 for 34 ticks
  // (PC 374), DEMO stand from + 2 twice (PC 375), the EX check (PC 376),
  // then DEMO stand from + 1 (PC 377): 115, 116, 117 and 116 for 20, 12,
  // 20, 20.
  {
    who: 'sou',
    start: 34,
    round1: 37,
    banner: 59,
    image: 115,
    charge: 42,
    demo: [
      [99, 115],
      [100, 116],
      [134, 115],
      [154, 116],
      [166, 117],
      [186, 116],
      [206, 115],
      [278, 115],
      [330, 116],
      [349, 116],
    ],
    idle: [351, 351],
    ends: '37+10',
  },
  // Round 1 (33, PC 313): 250 ticks of displays. From round 2 image 118 for
  // 70 ticks (PC 314), then Stand Demo (27) from + 1 (PC 315): 117, 116,
  // 115, 116, 117 and 118 for 8, 7, 80, 7, 8, 70.
  {
    who: 'hiso',
    start: 30,
    round1: 33,
    banner: 55,
    image: 117,
    charge: 37,
    demo: [
      [99, 117],
      [100, 118],
      [169, 118],
      [170, 117],
      [178, 116],
      [185, 115],
      [265, 116],
      [272, 117],
      [280, 118],
      [349, 118],
    ],
    idle: [351, 351],
  },
  // 開始時 jumps into 開始時 1P (32, PC 296), the template from + 8, and
  // player 2's into 開始時 2P (33). Round 1
  // (35, PC 317): 145 ticks of displays, its EX check (PC 357), images 258
  // and 341, then stand demo (28) from + 1. From round 2 image 115 for 10
  // ticks (PC 318), stand demo from + 2 twice (PC 319), the EX check (PC
  // 320), then stand demo from + 1 (PC 321): 116, 117, 118 and 115 for 15,
  // 15, 20, 30.
  {
    who: 'erus',
    start: 31,
    copy: '32+8',
    twoP: '33+5',
    round1: 35,
    banner: 57,
    image: 116,
    charge: 40,
    demo: [
      [99, 116],
      [100, 115],
      [110, 116],
      [125, 117],
      [140, 118],
      [160, 115],
      [190, 116],
      [270, 116],
      [320, 115],
      [349, 115],
    ],
    idle: [351, 351],
  },
  // Round 1 (35, PC 341): 248 ticks of displays and its EX check (PC 393),
  // unless its roll takes OP2 (below). From round 2 image 115 for 10 ticks
  // (PC 342), Demo stand (28) from + 2 twice (PC 343), the EX check (PC
  // 344), then Demo stand from + 1 (PC 345): 116, 117, 118 and 115 for 12,
  // 13, 15, 40.
  {
    who: 'feng',
    start: 32,
    round1: 35,
    banner: 64,
    image: 116,
    charge: 46,
    demo: [
      [99, 116],
      [100, 115],
      [110, 116],
      [122, 117],
      [135, 118],
      [150, 115],
      [190, 116],
      [270, 116],
      [310, 115],
      [349, 115],
    ],
    idle: [349, 351],
    seed: 1,
  },
  // Round 1 (36, PC 349) leaps off at −20000 for 4 ticks, waits 50, then
  // drops back at 500 (PCs 384–391) through 115 and 121 until it lands in
  // + 15 (PC 390), 214 ticks in, image 115 for 36. From round 2 STAND DEMO
  // (29) twice (PC 351): 115, 116, 117 and 116 for 65, 20, 20, 20.
  {
    who: 'sean',
    start: 33,
    round1: 36,
    banner: 56,
    image: 116,
    charge: 40,
    demo: [
      [99, 116],
      [100, 115],
      [165, 116],
      [185, 117],
      [205, 116],
      [225, 115],
      [290, 116],
      [310, 117],
      [330, 116],
      [349, 116],
    ],
    idle: [351, 351],
    ends: '36+15',
  },
  // Round 1 (39, PC 414): 178 ticks of displays, a roll (PC 456) whether
  // to show image 607, a hop held on image 609 until it lands in + 25 (PCs
  // 451–463), its EX check (PC 466) and image 610 for 20. From round 2
  // image 123 for a tick (PC 415), Stand DEMO (31) from + 2 twice (PC
  // 416), the EX check (PC 417), then Stand DEMO from + 1 (PC 418): 115 to
  // 123 for 10, 7, 12, 7, 14, 7, 7, 12, 7.
  {
    who: 'gon',
    start: 36,
    round1: 39,
    banner: 62,
    image: 115,
    charge: 43,
    demo: [
      [99, 115],
      [100, 123],
      [101, 115],
      [111, 116],
      [118, 117],
      [130, 118],
      [137, 119],
      [151, 120],
      [158, 121],
      [165, 122],
      [177, 123],
      [184, 115],
      [267, 115],
      [343, 123],
      [349, 123],
    ],
    idle: [351, 351],
    ends: '39+25',
  },
  // Round 1 (33, PC 316): 250 ticks of displays. From round 2 image 116
  // for 46 ticks (PC 317), then sTAND demo (27) three times (PC 318): 115,
  // 116, 117 and 116, 17 ticks each.
  {
    who: 'kate',
    start: 30,
    round1: 33,
    banner: 55,
    image: 115,
    charge: 37,
    demo: [
      [99, 115],
      [100, 116],
      [146, 115],
      [163, 116],
      [180, 117],
      [197, 116],
      [214, 115],
      [333, 116],
      [349, 116],
    ],
    idle: [351, 351],
  },
  // Round 1 (36, PC 362) leaps off, calls OP movie rp (40), rolls which
  // images to show (PCs 396, 399), then drops on image 140 until it lands
  // in + 44 (PC 430), 295 ticks in, running out 35 later, past FIGHT. From
  // round 2 image 116 for 38 ticks (PC 363), then stand demo (30) from + 4
  // four times (PC 364): 115 to 119 for 5 each but 12, then 118, 117 and
  // 116 for 7.
  {
    who: 'remu',
    start: 33,
    round1: 36,
    banner: 57,
    image: 115,
    charge: 41,
    demo: [
      [99, 115],
      [100, 116],
      [138, 115],
      [143, 116],
      [148, 117],
      [153, 118],
      [158, 119],
      [170, 118],
      [177, 117],
      [184, 116],
      [191, 115],
      [343, 116],
      [349, 116],
    ],
    idle: [431, 351],
    ends: '36+44',
  },
  // Round 1 (34, PC 318): 250 ticks of displays. From round 2 images 117
  // and 116 for 35 and 20 ticks (PCs 319, 320), then STAND DEMO (29) three
  // times (PC 321): 115, 116, 117 and 116 for 15, 15, 15, 20.
  {
    who: 'rear',
    start: 31,
    round1: 34,
    banner: 56,
    image: 115,
    charge: 40,
    demo: [
      [99, 115],
      [100, 117],
      [135, 116],
      [155, 115],
      [170, 116],
      [185, 117],
      [200, 116],
      [220, 115],
      [330, 116],
      [349, 116],
    ],
    idle: [351, 351],
  },
  // Round 1 (33, PC 327): 169 ticks of displays, its EX check (PC 361),
  // then Demo stand (28) from + 1. From round 2 image 122 for 7 ticks (PC
  // 328), Demo stand from + 2 twice (PC 329), the EX check (PC 330), then
  // Demo stand from + 1 (PC 331): 113 for 15, 114 to 119 for 10 each, 122
  // for 6.
  {
    who: 'gigi',
    start: 30,
    round1: 33,
    banner: 53,
    image: 113,
    charge: 37,
    demo: [
      [99, 113],
      [100, 122],
      [107, 113],
      [122, 114],
      [132, 115],
      [142, 116],
      [152, 117],
      [162, 118],
      [172, 119],
      [182, 122],
      [188, 113],
      [269, 113],
      [344, 122],
      [349, 122],
    ],
    idle: [351, 351],
  },
  // Round 1 (33, PC 298): 165 ticks of displays, its EX check (PC 330),
  // images 125, 123 and 113, then Demo stand (28) from + 1. From round 2
  // image 114 for 18 ticks (PC 299), Demo stand from + 2 twice (PC 300),
  // the EX check (PC 301), then twice more (PC 302): 113, 114, 115, 116,
  // 115 and 114 for 15, 8, 6, 15, 6, 8.
  {
    who: 'sww',
    start: 30,
    round1: 33,
    banner: 54,
    image: 113,
    charge: 38,
    demo: [
      [99, 113],
      [100, 114],
      [118, 113],
      [133, 114],
      [141, 115],
      [147, 116],
      [162, 115],
      [168, 114],
      [176, 113],
      [234, 113],
      [342, 114],
      [349, 114],
    ],
    idle: [351, 351],
  },
  // Round 1 (37, PC 364): 250 ticks of displays. From round 2 demo act (29)
  // from + 6 (PC 365), then from its start (PC 366).
  {
    who: 'ogi',
    start: 34,
    round1: 37,
    banner: 59,
    image: 116,
    charge: 42,
    demo: [
      [99, 116],
      [100, 118],
      [105, 119],
      [110, 120],
      [170, 121],
      [210, 122],
      [215, 115],
      [220, 116],
      [240, 120],
      [300, 121],
      [340, 122],
      [345, 115],
      [349, 115],
    ],
    idle: [351, 351],
  },
  // Round 1 (39, PC 409): a roll for RANDOM OP1 that never passes (rand %
  // 6 > 103, PC 453), a leap off, then a drop held on image 379 until it
  // lands in + 11 (PCs 454–461), 91 ticks in: its displays, its EX check
  // (PC 486), images 264 and 125. From round 2 image 116 for a tick (PC
  // 410), demo act (30) from + 2 twice (PC 411), the EX check (PC 412),
  // then demo act from + 1 (PC 413): 115 to 118 and back for 23, 10, 10,
  // 20, 10, 10.
  {
    who: 'ziro',
    start: 36,
    round1: 39,
    banner: 63,
    image: 115,
    charge: 44,
    demo: [
      [99, 115],
      [100, 116],
      [101, 115],
      [124, 116],
      [134, 117],
      [144, 118],
      [164, 117],
      [174, 116],
      [184, 115],
      [267, 115],
      [340, 116],
      [349, 116],
    ],
    idle: [351, 351],
    ends: '39+11',
  },
  // Global 1 below 1000 passes over 開始時 yowai (PC 443, below). Round 1 (34,
  // PC 448): image 327 for 50 ticks, demo speak rp (38) from + 5 in two
  // calls (PCs 488, 490), then images 284 to 287, 384 ticks in all, past
  // FIGHT. From round 2 image 123 for 18 ticks (PC 449), then DEMO STAND
  // (28) from + 2 twice (PC 450).
  {
    who: 'zenka',
    start: 30,
    round1: 34,
    banner: 71,
    image: 113,
    charge: 47,
    demo: [
      [99, 113],
      [100, 123],
      [118, 113],
      [138, 114],
      [148, 115],
      [158, 116],
      [178, 117],
      [185, 118],
      [191, 119],
      [198, 120],
      [205, 121],
      [213, 122],
      [223, 123],
      [234, 113],
      [339, 123],
      [349, 123],
    ],
    idle: [485, 351],
    // Its 開始時 2P keeps variable 2, its VS path from + 4 (PC 455).
    twoP: '31+4',
    globals: { 1: 0 },
  },
  // Round 1 (36, PC 386): images 183 for 210 ticks, 177, 176 and 175 for
  // 80, 308 ticks in all. From round 2 DEMO stand (30) from + 2 twice (PC
  // 387): 115, 116, 117, 116 and 115 for 8, 8, 50, 5, 50.
  {
    who: 'zmega',
    start: 33,
    round1: 36,
    banner: 62,
    image: 115,
    charge: 47,
    demo: [
      [99, 115],
      [100, 115],
      [108, 116],
      [116, 117],
      [166, 116],
      [171, 115],
      [229, 116],
      [237, 117],
      [287, 116],
      [292, 115],
      [341, 115],
    ],
    idle: [409, 343],
  },
  // Global 1 below 1000 passes over 開始時 yowai (PC 442). Round 1 (35,
  // PC 447) rolls for Round 1-2-1 and OP2 (below); seed 2's take neither:
  // images 574 to 571 and back, then demo stand (28) from + 1, 348 ticks
  // in all. From round 2 demo stand from + 1 (PC 448), then image 118 for
  // 130 ticks (PC 449).
  {
    who: 'alpha',
    start: 31,
    round1: 35,
    banner: 76,
    image: 116,
    charge: 52,
    demo: [
      [99, 116],
      [100, 116],
      [110, 117],
      [160, 119],
      [168, 115],
      [176, 118],
      [355, 118],
    ],
    idle: [449, 357],
    seed: 2,
    // Its 開始時 2P keeps variable 2, its VS path from + 4 (PC 454).
    twoP: '32+4',
    globals: { 1: 0 },
  },
  // Its global 10 = 10 tests (PCs 277, 294) pass over Single Start. Round 1
  // (39, PC 296): a blank for 50 ticks, images 113 to 115, then DEMO STAND
  // (34) from + 4 in a loop: 113, 114 and 115 for 15, 18, 8. From round 2
  // DEMO STAND from + 6 (PC 297).
  {
    who: 'zaku',
    start: 36,
    round1: 39,
    banner: 52,
    image: 113,
    charge: 43,
    demo: [
      [99, 113],
      [100, 113],
      [115, 114],
      [133, 115],
      [141, 113],
      [156, 114],
      [174, 115],
      [182, 113],
      [338, 115],
      [345, 115],
    ],
    idle: [356, 347],
  },
  // Its global 10 = 10 tests (PCs 287, 304) pass over BR Start. In round 1
  // PC 306 enters 開始時 BR (38), which spawns Black and OP super Charge
  // again (PCs 322, 323), so each fighter has two of each, and as no
  // Battle Royale test passes (PCs 326–329) jumps to Round 1 (39, PC 330):
  // a blank for 50 ticks, images 115 and 116, then Demo stand (34) from +
  // 5: 115 and 116 for 15, 20. From round 2 Demo stand from + 7 (PC 307).
  {
    who: 'pachelo',
    start: 36,
    round1: 38,
    banner: 52,
    image: 115,
    charge: 43,
    demo: [
      [99, 115],
      [100, 115],
      [115, 116],
      [135, 115],
      [150, 116],
      [325, 116],
      [344, 116],
    ],
    idle: [360, 346],
    charges: 2,
  },
  // Its round copy is + 8 (PCs 208, 209). Round 1 (29, PC 223): a blank
  // for 50 ticks, images 113 to 115 and back, then demo act (24) from + 3
  // in a loop: 113, 114, 115 and 114 for 18, 11, 18, 8. From round 2 demo
  // act from + 5 (PC 224).
  {
    who: 'golf',
    start: 26,
    round1: 29,
    banner: 40,
    image: 113,
    charge: 31,
    demo: [
      [99, 113],
      [100, 113],
      [118, 114],
      [129, 115],
      [147, 114],
      [155, 113],
      [367, 114],
      [374, 114],
    ],
    idle: [372, 376],
    copy: '26+8',
  },
  // Its round copy is + 8 (PCs 210, 211). Round 1 (29, PC 225): a blank
  // for 50 ticks, images 113 to 115 and back, then demo stand (24) from + 3
  // in a loop: 113, 114, 115 and 114 for 12 each. From round 2 demo stand
  // from + 5 (PC 226).
  {
    who: 'asura',
    start: 26,
    round1: 29,
    banner: 40,
    image: 113,
    charge: 31,
    demo: [
      [99, 113],
      [100, 113],
      [112, 114],
      [124, 115],
      [136, 114],
      [148, 113],
      [328, 114],
      [339, 114],
    ],
    idle: [343, 341],
    copy: '26+8',
  },
  // Round 1 (34, PC 298): images 159, 160 and 158 for 133 ticks, then
  // DEMO ACT (29) from + 2 in a loop: 113, 114, 115 and 114 for 30, 18,
  // 30, 12. From round 2 DEMO ACT from + 3 (PC 299).
  {
    who: 'ttro',
    start: 31,
    round1: 34,
    banner: 54,
    image: 113,
    charge: 38,
    demo: [
      [99, 113],
      [100, 113],
      [130, 114],
      [148, 115],
      [178, 114],
      [190, 113],
      [358, 114],
      [369, 114],
    ],
    idle: [419, 371],
  },
  // Round 1 (34, PC 378): image 151 for 50 ticks, a roll (PC 402) that
  // picks sound 3 or 4 (PCs 403, 405), whose pass is + 5, then images 151
  // to 145 for 273 ticks. From round 2 Demo act (29) from + 5 (PC 379):
  // 113 to 116 and back for 15, 8, 8, 8, 8, 5.
  {
    who: 'astroman',
    start: 31,
    round1: 34,
    banner: 54,
    image: 113,
    charge: 38,
    demo: [
      [99, 113],
      [100, 113],
      [115, 114],
      [123, 115],
      [131, 116],
      [139, 115],
      [147, 114],
      [152, 113],
      [355, 114],
      [359, 114],
    ],
    idle: [424, 361],
    seed: 1,
  },
  // Its image is 4007; PC 582 sets variable 2 to 1 after OP super Charge.
  // Round 1 (42, PC 585): PW, two Rinzis, WW and Yonan (PCs 641–645),
  // image 4007 for 240 ticks, its EX check (PC 648), images 4006 and 4000.
  // From round 2 Demo Stand (36) from + 1 (PC 586), the EX check (PC 587)
  // and Demo Stand again (PC 588): 4000 for 85, then 4001 to 4005 for 8.
  {
    who: 'yinan',
    start: 38,
    round1: 42,
    banner: 73,
    image: 4007,
    charge: 58,
    demo: [
      [99, 4007],
      [100, 4000],
      [185, 4001],
      [193, 4002],
      [201, 4003],
      [209, 4004],
      [217, 4005],
      [225, 4000],
      [342, 4005],
      [349, 4005],
    ],
    idle: [351, 351],
    // Its 開始時 2P keeps variable 2, its VS path from + 4 (PC 593).
    twoP: '39+4',
  },
  // Round 1 (35, PC 368) jumps back into 開始時 at + 23 (PC 335), where
  // round 2 runs on: image 4001 for 50 more, 4002 to 4005, then Demo Stand
  // (29) from + 1 (PC 340): 4006 to 4008, and 4001 for 80.
  {
    who: 'aya',
    start: 31,
    round1: 35,
    banner: 68,
    image: 4001,
    charge: 51,
    demo: [
      [149, 4001],
      [150, 4002],
      [160, 4003],
      [170, 4004],
      [190, 4005],
      [198, 4006],
      [206, 4007],
      [214, 4008],
      [222, 4001],
      [302, 4002],
      [342, 4005],
      [349, 4005],
    ],
    idle: [351, 351],
    // Its 開始時 2P keeps variable 2, its VS path from + 4 (PC 345).
    twoP: '32+4',
  },
  // Black (36) and ＺＡ (34, PC 208), whose box sits 20000 below it. Round 1
  // (27, PC 213): a blank for 50 ticks, images 220 to 224 and 169, then his
  // landing at + 19 (PC 254). From round 2 a stand (22) from + 4 (PC 214).
  {
    who: 'rario',
    start: 24,
    round1: 27,
    banner: 47,
    image: 115,
    charge: 31,
    demo: [
      [107, 115],
      [108, 116],
      [113, 117],
      [118, 118],
      [123, 119],
      [131, 118],
      [139, 117],
      [147, 116],
      [155, 115],
      [312, 116],
      [319, 116],
    ],
    idle: [351, 321],
    ends: '27+19',
  },
  // RARIO's, but VS CHANGE (30, PC 234), whose body box sits 9900 below it,
  // stands for Black, OP super Charge and VS CHARGE. Round 2 runs + 11, the
  // jump's target (PC 226), which he exports on its own.
  {
    who: 'training',
    start: 24,
    round1: 27,
    banner: 31,
    image: 115,
    charge: 30,
    demo: [
      [107, 115],
      [108, 116],
      [113, 117],
      [118, 118],
      [123, 119],
      [131, 118],
      [139, 117],
      [147, 116],
      [155, 115],
      [312, 116],
      [319, 116],
    ],
    idle: [351, 321],
    ends: '27+18',
    // His HUD face spawns only its display, so player 2 takes the 1P path
    // as well, crossing to stand facing away.
    twoP: false,
  },
];

describe.each(TEMPLATE)(
  "$who's VS 開始時 ($start)",
  ({
    who,
    start,
    round1,
    banner,
    image,
    charge,
    demo,
    idle,
    walk = 0,
    ends = round1,
    seed = 0,
    copy = `${start}+9`,
    twoP = `${start + 1}+5`,
    charges = 1,
    globals,
  }) => {
    const ones: unknown[] = [
      [0, banner, 1],
      [0, `${banner}+9`, 1],
    ];
    it('dashes back as player 2 charges in, then plays its round 1 action', () => {
      const match = vsMatch(who, seed, 'court', globals);
      const [p1, p2] = match.fighters;
      steps(match, 5);
      expect([p1.branch, p2.branch]).toEqual([start, start]);
      // The round copy passes in round 1: VS 1P twice and the dash back, and
      // 開始時 2P's VS 2P twice and the charge.
      match.step();
      expect([p1.branch, p2.branch, at(p1)]).toEqual([copy, twoP || copy, 370]);
      expect(at(p2)).toBeCloseTo(twoP ? 890 - speed(10000) : 910, 6);
      match.step();
      expect(banners(match, banner)).toEqual(
        twoP
          ? both(banner)
          : [...ones, [1, banner, -1], [1, `${banner}+9`, -1]],
      );
      // Player 1 stops at the stage's end and walks in; player 2 backs off
      // to the window's right edge. TRAINING's cross instead, player 2's
      // banners leaving with him.
      steps(match, 23);
      const cross = 15 * speed(2870);
      const stand = twoP ? 50 + cross : 370 + cross;
      expect(at(p1)).toBeCloseTo(stand, 6);
      expect(at(p2)).toBeCloseTo(twoP ? 867 : 910 - cross, 6);
      expect(banners(match, banner)).toEqual(twoP ? both(banner) : ones);
      steps(match, 70);
      expect(animationFrame(copy, p1.age, who).image).toBe(image);
      match.step();
      expect([p1.branch, p2.branch]).toEqual([round1, round1]);
      // OP super Charge takes VS CHARGE for global 3 > 40.
      match.step();
      expect(
        match.effects.filter((e) => e.clip === charge).map((e) => e.owner),
      ).toEqual([...Array(charges).fill(0), ...Array(charges).fill(1)]);
      steps(match, idle[0] - 103);
      expect([named(p1), named(p2)]).toEqual([`${ends}`, `${ends}`]);
      match.step();
      expect([p1.action, p2.action]).toEqual(['idle', 'idle']);
      // The window's left edge, scroll 352 + 50, stops a step back.
      expect(at(p1)).toBeCloseTo(walk ? 352 + 50 + walk : stand, 6);
      while (match.roundTicks < FIGHT_TICK - 1) match.step();
      expect(match.fighters.map((f) => [f.stock, f.power])).toEqual([
        [0, 0],
        [0, 0],
      ]);
    });

    it('plays its round 2 images where round 1 has the banners', () => {
      const match = vsMatch(who, seed, 'court', globals);
      while (match.roundTicks < FIGHT_TICK) match.step();
      match.fighters[1].hp = 0;
      while (match.round === 1) match.step();
      const [p1, p2] = match.fighters;
      const start2 = twoP ? base(twoP) : start;
      steps(match, 6);
      expect([p1.branch, p2.branch, at(p1), banners(match, banner)]).toEqual([
        start,
        start2,
        370,
        [],
      ]);
      expect(at(p2)).toBeCloseTo(twoP ? 890 - speed(10000) : 910, 6);
      const ages: [number, number][] = [[29, 0], [30, image], ...demo];
      expect(
        ages.map(([age]) => [age, animationFrame(start, age, who).image]),
      ).toEqual(ages);
      steps(match, idle[1] - 7);
      expect([p1.branch, p2.branch]).toEqual([start, start2]);
      match.step();
      expect([p1.action, p2.action]).toEqual(['idle', 'idle']);
    });
  },
);

// MASA's PCs; 3-TIMES's 開始時 is the same at PCs 268, 271, 315, 316, 319,
// 270, 276, 279, 280, 668, 292, 389, 313 and 294, and its 開始時 2P and OP
// Alpha at PCs 331, 333, 344 and 391.
describe.each(['masa', 'times'] as const)("%s's VS 開始時 (44)", (who) => {
  // 開始時 spawns itself from + 7 (PC 349), whose global 3 = 50 test takes
  // 開始時 D50 (47, PC 352): in round 1 it sets variable 0 to 10 (PC 400),
  // his Alpha form, passing over its set of variable 14 (PC 397) while
  // global 10 is below 9999 (PC 396), as only ALPHA's KO raises it. 開始時
  // jumps into 開始時 1P (45, PC 351),
  // which in round 1 enters OP Music 1P (46, PC 357) and rejoins at + 5:
  // VS 1P twice, from its start and + 12 (PCs 360, 361), the first taking
  // VS Alpha (88) for global 3 = 50 (PC 760) as variable 0 isn't 0, the
  // dash and cross, Black, image 113 for 70 ticks and OP super Charge, then
  // OP (53, PC 373), which plays OP Alpha (54, PC 473) for variable 0.
  // In VS the SP BGM action (2) of Boss Base, ZM Office, ZM Office T2 and
  // BR Boss Base sets global 5 to 12, 13, 14 or 15 at its first step. OP
  // Music 1P tests it for 12, 13 and 15 (MASA's PCs 379–381) to pick its
  // theme, OP Alpha (PCs 476–478) its OP and VS Alpha (PCs 798–800) its
  // banner; nothing reads 14.
  it('opens as Zenka, Z-Mega or Shin-Z on the boss stages, whose SP BGM sets global 5', () => {
    const themes = { masa: [41, 46, 49, 51], times: [35, 38, 41, 43] }[who];
    const opening = (stage: Stage) => {
      const match = vsMatch(who, 0, stage);
      steps(match, 6);
      const theme = match.sounds.find((sound) => sound.owner === 0)?.index;
      match.step();
      const banner = match.effects
        .filter((e) => e.owner === 0)
        .map((e) => e.clip)
        .find((clip) => [88, 90, 91, 92].includes(clip as number));
      steps(match, 150);
      return [match.globals[5] ?? 0, theme, banner, named(match.fighters[0])];
    };
    expect(opening('court')).toEqual([0, themes[0], 88, '53']);
    expect(opening('boss')).toEqual([12, themes[1], 90, '56']);
    expect(opening('office')).toEqual([13, themes[2], 91, '59']);
    expect(opening('office2')).toEqual([14, themes[0], 88, '53']);
    expect(opening('brboss')).toEqual([15, themes[3], 92, '60']);
  });

  it('takes his Alpha form and plays OP Alpha in round 1', () => {
    const match = vsMatch(who);
    const [p1, p2] = match.fighters;
    steps(match, 4);
    expect([p1.variables[0], p1.variables[14] ?? 0]).toEqual([10, 0]);
    // Player 2's 開始時 2P (49) clears variable 2 and sets it again (PCs
    // 415, 417), spawns VS 2P twice (PCs 421–422), the first taking VS
    // Alpha's second half, charges in and rejoins 開始時 1P at + 12 (PC
    // 428), whose OP's OP Alpha tests variable 2 (PC 475) into OP Zenka 2P
    // (57).
    steps(match, 2);
    expect([named(p1), named(p2), at(p1)]).toEqual(['46', '49+7', 370]);
    expect(at(p2)).toBeCloseTo(890 - speed(10000), 6);
    match.step();
    expect(
      match.effects
        .filter((e) =>
          [88, '86+12', '88+12', '87+12'].includes(e.clip as never),
        )
        .map((e) => [e.owner, e.clip]),
    ).toEqual([
      [0, 88],
      [0, '86+12'],
      [1, '88+12'],
      [1, '87+12'],
    ]);
    steps(match, 94);
    expect([named(p1), named(p2)]).toEqual(['53', '57']);
    // OP super Charge takes VS CHARGE for global 3 > 40 (PC 653).
    match.step();
    expect(
      match.effects.filter((e) => e.clip === 70).map((e) => e.owner),
    ).toEqual([0, 1]);
    steps(match, 248);
    expect([named(p1), named(p2)]).toEqual(['53', '57']);
    match.step();
    expect([p1.action, p2.action]).toEqual(['idle', 'idle']);
    expect([at(p1), at(p2)]).toEqual([50 + 15 * speed(2870), 867]);
  });

  // From round 2 開始時 D50 skips its sets (PC 394) and 開始時 1P its
  // banners: image 113 for 70 ticks, image 115 for 16 (PC 375), then DEMO
  // STAND (32) from + 9: 113, 114 and 115 for 10, 13, 3.
  it('plays his normal round 2', () => {
    const match = vsMatch(who);
    while (match.roundTicks < FIGHT_TICK) match.step();
    match.fighters[1].hp = 0;
    while (match.round === 1) match.step();
    const [p1, p2] = match.fighters;
    steps(match, 6);
    expect([p1.branch, p2.branch, at(p1), p1.variables[0] ?? 0]).toEqual([
      44, 49, 370, 0,
    ]);
    const ages: [number, number][] = [
      [29, 0],
      [30, 113],
      [99, 113],
      [100, 115],
      [116, 113],
      [126, 114],
      [139, 115],
      [142, 113],
      [347, 115],
      [349, 115],
    ];
    expect(
      ages.map(([age]) => [age, animationFrame(44, age, who).image]),
    ).toEqual(ages);
    steps(match, 344);
    expect([p1.branch, p2.branch]).toEqual([44, 49]);
    match.step();
    expect([p1.action, p2.action]).toEqual(['idle', 'idle']);
  });
});

describe("SHIN-Z's VS 開始時 (31, 2P's 32)", () => {
  // The source locks him in VS by global 3 > 40: his panels (61, 62) turn to
  // a silhouette under a GATE LOCK plate (64, 65), and he jumps to Start KO
  // (39, PC 316), in which he knocks himself out before FIGHT. Authored
  // (HPA-1082): the export drops those tests, so he shows his face and name,
  // and runs on into Single Start (34) in round 1, and out into neutral after
  // it.
  //
  // The match VS single's select hands over: each side takes its fighter,
  // SHIN-Z by EX on Z-MEGA's cell (31) or Ryuko on cell 0, the 1P keys
  // driving both sides unless 2P joins, and the screen's own globals.
  const picked = (sides: [Who, Who], joined = false) => {
    const select = new CharacterSelect(
      sides.map((who): [number, number] => (who === 'shinz' ? [7, 3] : [0, 0])),
    );
    const tap = (one: Input, two: Input = {}) => {
      select.step(one, two);
      select.step();
    };
    select.step();
    if (joined) tap({}, { punch: true });
    sides.forEach((who, side) => {
      const press = (input: Input) =>
        joined && side ? tap({}, input) : tap(input);
      if (who === 'shinz') press({ ex: true });
      press({ punch: true });
    });
    while (!select.done) select.step();
    expect([select.done, select.globals[3]]).toEqual([sides, 50]);
    return new Match(
      'cpu',
      true,
      0,
      select.done,
      'court',
      true,
      null,
      undefined,
      select.globals,
      undefined,
      joined,
    );
  };
  const toFight = (match: Match) => {
    while (match.roundTicks <= match.fightTick) match.step();
  };
  const state = (match: Match) => [
    match.round,
    match.winner,
    match.roundActive,
    ...match.fighters.map((f) => [f.who, f.hp]),
  ];

  it.each<[string, [Who, Who], boolean]>([
    ['as 1P', ['shinz', 'ryuko'], false],
    ['as the CPU', ['ryuko', 'shinz'], false],
    ['as a joined 2P', ['ryuko', 'shinz'], true],
    ['in the mirror', ['shinz', 'shinz'], false],
  ])(
    'reaches FIGHT at full life %s, picked on the select screen',
    (_, sides, joined) => {
      const match = picked(sides, joined);
      const full = sides.map((who) => [who, lifeOf(who)]);
      expect(lifeOf('shinz')).toBe(800);
      toFight(match);
      match.step();
      expect(state(match)).toEqual([1, null, true, ...full]);
      match.fighters[1].hp = 0;
      while (match.round === 1) match.step();
      toFight(match);
      match.step();
      expect(state(match)).toEqual([2, null, true, ...full]);
    },
  );

  it('shows his face and name on both panels, never the GATE LOCK', () => {
    const match = picked(['shinz', 'shinz']);
    const shown = new Set<string>();
    while (match.roundTicks <= match.fightTick) {
      match.step();
      for (const e of match.effects) shown.add(`${e.owner} ${e.clip}`);
    }
    // Each side's panel and his name (63) beside it.
    for (const clip of ['0 61', '0 63', '1 62', '1 63'])
      expect(shown, clip).toContain(clip);
    // None of the lock is exported: panels, plate or Start KO.
    for (const action of ['39', '64', '65', '66'])
      expect(CHARACTERS.shinz.scripts, action).not.toHaveProperty(action);
  });

  it('takes Single Start in round 1, then runs out into neutral', () => {
    const match = new Match('cpu', true, 0, ['shinz', 'ryuko'], 'court', true);
    const p1 = () => match.fighters[0];
    steps(match, 101);
    expect([named(p1()), p1().hp]).toEqual(['34', 800]);
    toFight(match);
    match.fighters[1].hp = 0;
    while (match.round === 1) match.step();
    steps(match, 101);
    expect([named(p1()), p1().hp]).toEqual(['31', 800]);
    steps(match, 300);
    expect([p1().action, p1().hp]).toEqual(['idle', 800]);
  });
});

// Down held on the step from `tick` in round 1 or 2 of a VS match between
// two of `who`: where its 開始時 is 350 ticks in, whether EX mode is on, and
// the images it showed after the press.
function exCheck(who: Who, round2: boolean, tick: number) {
  const match = vsMatch(who);
  if (round2) {
    while (match.roundTicks < FIGHT_TICK) match.step();
    match.fighters[1].hp = 0;
    while (match.round === 1) match.step();
  }
  const [p1] = match.fighters;
  const images: number[] = [];
  for (let t = 0; t < 350; t++) {
    match.step(t === tick ? { crouch: true } : {});
    if (t > tick && p1.action === 'script')
      images.push(animationFrame(p1.branch!, p1.age, who).image);
  }
  return [named(p1), exMode(p1), [...new Set(images)]];
}

describe("Chung's EX checks", () => {
  // Down held at ROUND 1's check (PC 338) or between round 2's Demo stands
  // (PC 308) enters Change EX (35) or + 3, which set variable 0 to 100 and
  // call Demo stand once or three times: Demo stand EX (28), as its check
  // of variable 0 jumps there inside each call (PC 259).
  it('in round 1, at ROUND 1 + 200', () => {
    expect(exCheck('chung', false, 299)).toEqual([
      '33',
      false,
      [113, 114, 115],
    ]);
    expect(exCheck('chung', false, 300)).toEqual(['35', true, [372, 373, 374]]);
  });

  it('from round 2, between the Demo stands', () => {
    expect(exCheck('chung', true, 199)).toEqual(['30', false, [113, 114, 115]]);
    expect(exCheck('chung', true, 200)).toEqual([
      '35+3',
      true,
      [372, 373, 374],
    ]);
  });
});

describe("Amiro's EX checks", () => {
  // Down held at Round 1's check (PC 356) or between round 2's Demo stands
  // (PC 329) enters EX CHANGE (39) + 3 or 39, which set variable 0 to 100
  // and rejoin the displays they skip from (PCs 357, 330).
  const round1 = [172, 208, 430, 128, 113, 114, 115, 116, 117];
  it('in round 1, at Round 1 + 115', () => {
    expect(exCheck('amiro', false, 214)).toEqual(['32', false, round1]);
    expect(exCheck('amiro', false, 215)).toEqual(['39+3', true, round1]);
  });

  it('from round 2, between the Demo stands', () => {
    const demo = [113, 114, 115, 116, 117];
    expect(exCheck('amiro', true, 266)).toEqual(['29', false, demo]);
    expect(exCheck('amiro', true, 267)).toEqual(['39', true, demo]);
  });
});

describe("ANMC P's EX checks", () => {
  // Down held at Round 1's check (PC 363) or between round 2's DEMO STANDs
  // (PC 332) enters 'Chage Character' (39) or + 3, which set variable 0 to
  // 100 and rejoin the displays they skip from (PCs 364, 333).
  it('in round 1, at Round 1 + 206', () => {
    expect(exCheck('anmc', false, 305)).toEqual([
      '35',
      false,
      [316, 317, 138, 113],
    ]);
    expect(exCheck('anmc', false, 306)).toEqual([
      '39',
      true,
      [316, 317, 138, 113],
    ]);
  });

  it('from round 2, between the DEMO STANDs', () => {
    expect(exCheck('anmc', true, 226)).toEqual([
      '32',
      false,
      [113, 114, 115, 116, 117],
    ]);
    expect(exCheck('anmc', true, 227)).toEqual([
      '39+3',
      true,
      [113, 114, 115, 116, 117],
    ]);
  });
});

describe("Giant's EX checks", () => {
  // Down held at Round 1's check (PC 328) or between round 2's Demo Stands
  // (PC 289) enters 'Chung Style' (37) or + 3, which set variable 0 to 100
  // and rejoin the displays they skip from (PCs 329, 290).
  it('in round 1, at Round 1 + 200', () => {
    expect(exCheck('giant', false, 299)).toEqual([
      '33',
      false,
      [340, 341, 342],
    ]);
    expect(exCheck('giant', false, 300)).toEqual(['37', true, [340, 341, 342]]);
  });

  it('from round 2, between the Demo Stands', () => {
    expect(exCheck('giant', true, 249)).toEqual(['30', false, [113, 114, 115]]);
    expect(exCheck('giant', true, 250)).toEqual([
      '37+3',
      true,
      [113, 114, 115],
    ]);
  });
});

describe("G Suneo's EX checks", () => {
  // Down held at Round 1's check (PC 403) enters 'change character' (41),
  // which sets variable 0 to 100 and rejoins at PC 405; Round 1 then shows
  // image 113 through 開始時 BR + 16 (PC 410). Between round 2's Demo
  // stands (PC 359) it enters 41 + 3, whose Demo stands play DEMO STAND2
  // (48), as their check of variable 0 jumps there inside each call (PC
  // 513).
  it('in round 1, at Round 1 + 214', () => {
    expect(exCheck('suneo', false, 313)).toEqual([
      '35',
      false,
      [139, 117, 118, 194],
    ]);
    expect(exCheck('suneo', false, 314)).toEqual([
      '34+16',
      true,
      [139, 117, 118, 113],
    ]);
  });

  it('from round 2, between the Demo stands', () => {
    expect(exCheck('suneo', true, 225)).toEqual([
      '32',
      false,
      [621, 622, 624, 623, 620],
    ]);
    expect(exCheck('suneo', true, 226)).toEqual([
      '41+3',
      true,
      [113, 114, 115, 116, 117, 118],
    ]);
  });
});

describe("SIN's EX checks", () => {
  // Down held at Round 1's check (PC 403) or between round 2's STAND DEMO
  // 2s (PC 372) enters 'hanshin change' (40), which sets variable 0 to 10
  // and rejoins 開始時 at PC 372: its STAND DEMO 2 plays STAND DEMO (29),
  // as its check of variable 0 jumps there inside the call (PC 324), and
  // runs out sooner.
  it('in round 1, at Round 1 + 125', () => {
    expect(exCheck('sin', false, 224)).toEqual(['36', false, [365]]);
    expect(exCheck('sin', false, 225)).toEqual([
      'idle',
      true,
      [113, 114, 115, 116, 117],
    ]);
  });

  it('from round 2, between the STAND DEMO 2s', () => {
    expect(exCheck('sin', true, 224)).toEqual(['33', false, [365]]);
    expect(exCheck('sin', true, 225)).toEqual([
      'idle',
      true,
      [113, 114, 115, 116, 117],
    ]);
  });
});

describe("KAY's EX checks", () => {
  // Down held at Round 1's check (PC 367) or between round 2's Demo stands
  // (PC 329) enters 'EX CH' (36), which sets variable 0 to 100 and jumps to
  // 開始時 + 25 (PC 408), its last Demo stand call (PC 330).
  const demo = [114, 115, 116, 117, 118, 119, 120, 113];
  it('in round 1, at Round 1 + 132', () => {
    expect(exCheck('kay', false, 231)).toEqual(['33', false, demo]);
    expect(exCheck('kay', false, 232)).toEqual(['36', true, demo]);
  });

  it('from round 2, between the Demo stands', () => {
    expect(exCheck('kay', true, 231)).toEqual(['30', false, demo]);
    expect(exCheck('kay', true, 232)).toEqual(['36', true, demo]);
  });
});

describe("DIDO's Round 1 roll", () => {
  // Round 1 opens with an op 0x20 roll (PC 377) that may take op2 (44): its
  // displays, a hop (PCs 500–511) held on image 400 until it lands in op2
  // + 26, then image 113 for 10 ticks. Each fighter rolls for itself: seed
  // 0's take op2 for player 1 and Round 1 for player 2.
  it('takes op2 for one fighter and Round 1 for the other', () => {
    const match = vsMatch('dido');
    const [p1, p2] = match.fighters;
    steps(match, 101);
    expect([named(p1), named(p2)]).toEqual(['44', '34']);
    steps(match, 240);
    expect([named(p1), named(p2)]).toEqual(['44+26', '34']);
    steps(match, 10);
    expect([p1.action, p2.action]).toEqual(['idle', 'idle']);
    expect(at(p1)).toBeCloseTo(50 + 15 * speed(2870), 6);
  });
});

describe("SAKUYA's Round 1 rolls and EX checks", () => {
  // Round 1's op 0x20s take Random OP3 (45) in 2 of 4 (PC 397), and 89
  // ticks in RANDOM OP1 (41) in 2 of 6 (PC 403), which takes random op2
  // (42) in 1 of 3 (PC 416); both jump back to Round 1 + 17 (PCs 427, 440).
  it.each([
    [0, 101, ['40', '45']],
    [2, 190, ['45', '41']],
    [4, 190, ['40', '42']],
  ] as const)('seed %i: %i ticks in, %j', (seed, ticks, names) => {
    const match = vsMatch('sakuya', seed);
    steps(match, ticks);
    expect(match.fighters.map(named)).toEqual(names);
    steps(match, 351 - ticks);
    expect(match.fighters.map((f) => f.action)).toEqual(['idle', 'idle']);
  });

  // Down held at Round 1's check (PC 413) or round 2's (PC 364) enters 'ex
  // change' (49), which sets variable 0 to 100 and jumps to 開始時 1P + 24
  // (PC 522): STAND DEMO from its start, whose test of variable 0 takes
  // Skill1 (32, PC 296).
  it('in round 1, at Round 1 + 170', () => {
    expect(exCheck('sakuya', false, 269)).toEqual([
      '40',
      false,
      [117, 115, 116],
    ]);
    expect(exCheck('sakuya', false, 270)).toEqual([
      '49',
      true,
      [236, 237, 238],
    ]);
  });

  it('from round 2, after two STAND DEMOs', () => {
    expect(exCheck('sakuya', true, 269)).toEqual([
      '36',
      false,
      [117, 115, 116],
    ]);
    expect(exCheck('sakuya', true, 270)).toEqual(['49', true, [236, 237, 238]]);
  });
});

describe("ALEX's EX checks", () => {
  // Down held at Round 1's check (PC 356) enters 'EX change' (39), which
  // sets variable 0 to 100 and rejoins at PC 357; between round 2's DEMO
  // stands (PC 309) it enters + 3, which rejoins at PC 310, where DEMO
  // stand's test of variable 0 plays DEMO stand 2 (28, PC 254).
  it('in round 1, at Round 1 + 151', () => {
    expect(exCheck('alex', false, 250)).toEqual([
      '33',
      false,
      [333, 158, 334, 335],
    ]);
    expect(exCheck('alex', false, 251)).toEqual([
      '39',
      true,
      [333, 158, 334, 335],
    ]);
  });

  it('from round 2, between the DEMO stands', () => {
    expect(exCheck('alex', true, 245)).toEqual(['30', false, [117, 116, 115]]);
    expect(exCheck('alex', true, 246)).toEqual(['39+3', true, [363, 364, 365]]);
  });
});

describe("SOU's EX checks", () => {
  // Down held as Round 1 lands (PC 415) enters 'Change Character' (41),
  // which sets variable 0 to 10 and rejoins at PC 416; after round 2's DEMO
  // stands (PC 376) it enters + 3, which rejoins at PC 377. DEMO stand from
  // + 1 then tests variable 0 (PC 309) and plays DEMO stand 2 (30).
  it('in round 1, as Round 1 lands', () => {
    expect(exCheck('sou', false, 258)).toEqual([
      '37+10',
      false,
      [124, 123, 115, 116, 117],
    ]);
    expect(exCheck('sou', false, 259)).toEqual([
      '41',
      true,
      [124, 123, 349, 350, 351, 352, 353, 354],
    ]);
  });

  it('from round 2, after two DEMO stands', () => {
    expect(exCheck('sou', true, 277)).toEqual(['34', false, [115, 116, 117]]);
    expect(exCheck('sou', true, 278)).toEqual([
      '41+3',
      true,
      [349, 350, 351, 352, 353, 354],
    ]);
  });
});

describe("ERUS's EX checks", () => {
  // Down held at Round 1's check (PC 357) enters 'EX Ch' + 3 (39), which
  // sets variable 0 to 10 and rejoins at PC 358; after round 2's stand
  // demos (PC 320) it enters 'EX Ch', which rejoins at PC 321. His stand
  // demo has no EX form.
  it('in round 1, at Round 1 + 145', () => {
    const images = [258, 341, 116, 117, 118, 115];
    expect(exCheck('erus', false, 244)).toEqual(['35', false, images]);
    expect(exCheck('erus', false, 245)).toEqual(['39+3', true, images]);
  });

  it('from round 2, after two stand demos', () => {
    const images = [116, 117, 118, 115];
    expect(exCheck('erus', true, 269)).toEqual(['31', false, images]);
    expect(exCheck('erus', true, 270)).toEqual(['39', true, images]);
  });
});

describe("OS FENG's Round 1 roll and EX checks", () => {
  // Round 1 opens with an op 0x20 roll (PC 376) that takes OP2 (43) in 1 of
  // 3: calls of >OP2 RP1 and RP2 among its displays, its own EX check (PC
  // 538), running out 2 ticks after Round 1 does.
  it('takes OP2 for one fighter and Round 1 for the other', () => {
    const match = vsMatch('feng');
    const [p1, p2] = match.fighters;
    steps(match, 101);
    expect([named(p1), named(p2)]).toEqual(['43', '35']);
    steps(match, 248);
    expect([p1.action, p2.action]).toEqual(['script', 'idle']);
    match.step();
    match.step();
    expect(p1.action).toBe('idle');
  });

  // Down held at OP2's check (PC 538) enters 'OP TYPE CHANGE' + 7 (52),
  // which sets variable 0 to 100 and rejoins at OP2 + 21 (PC 589); after
  // round 2's Demo stands (PC 344) it enters + 3, which rejoins at PC 345,
  // where Demo stand's test of variable 0 plays Demo stand 2 (29, PC 286).
  it('in round 1, at OP2 + 184', () => {
    expect(exCheck('feng', false, 283)).toEqual(['43', false, [573, 138, 137]]);
    expect(exCheck('feng', false, 284)).toEqual([
      '52+7',
      true,
      [573, 138, 137],
    ]);
  });

  it('from round 2, after two Demo stands', () => {
    expect(exCheck('feng', true, 269)).toEqual([
      '32',
      false,
      [116, 117, 118, 115],
    ]);
    expect(exCheck('feng', true, 270)).toEqual([
      '52+3',
      true,
      [495, 496, 497, 494],
    ]);
  });
});

describe("GON's EX checks", () => {
  // Down held as Round 1 lands (PC 466) enters 'TYPE CHANGE' (49), which
  // sets variable 0 to 100 and rejoins at PC 467; after round 2's Stand
  // DEMOs (PC 417) it enters + 3, which rejoins at PC 418, where Stand
  // DEMO's test of variable 0 plays Stand DEMO 2 (32, PC 335).
  it('in round 1, as Round 1 lands', () => {
    expect(exCheck('gon', false, 329)).toEqual(['39+25', false, [610]]);
    expect(exCheck('gon', false, 330)).toEqual(['49', true, [610]]);
  });

  it('from round 2, after two Stand DEMOs', () => {
    expect(exCheck('gon', true, 266)).toEqual([
      '36',
      false,
      [115, 116, 117, 118, 119, 120, 121, 122, 123],
    ]);
    expect(exCheck('gon', true, 267)).toEqual([
      '49+3',
      true,
      [734, 735, 736, 737, 738, 739, 740, 741, 733],
    ]);
  });
});

describe("GIGI's EX checks", () => {
  // Down held at Round 1's check (PC 361) or after round 2's Demo stands
  // (PC 330) enters 開始時 2P + 13 (31), which sets variable 0 to 100 (PC
  // 345) and calls Demo stand from + 1, as each path does next.
  const images = [113, 114, 115, 116, 117, 118, 119, 122];
  it('in round 1, at Round 1 + 169', () => {
    expect(exCheck('gigi', false, 268)).toEqual(['33', false, images]);
    expect(exCheck('gigi', false, 269)).toEqual(['31+13', true, images]);
  });

  it('from round 2, after two Demo stands', () => {
    expect(exCheck('gigi', true, 268)).toEqual(['30', false, images]);
    expect(exCheck('gigi', true, 269)).toEqual(['31+13', true, images]);
  });
});

describe("SWW's EX checks", () => {
  // Down held at Round 1's check (PC 330) enters 'EX CHANGE' (37), which
  // sets variable 0 to 100 and rejoins at PC 331; between round 2's Demo
  // stands (PC 301) it enters + 3, which rejoins at PC 302. Her Demo stand
  // has no EX form.
  it('in round 1, at Round 1 + 165', () => {
    const images = [125, 123, 113, 114, 115, 116];
    expect(exCheck('sww', false, 264)).toEqual(['33', false, images]);
    expect(exCheck('sww', false, 265)).toEqual(['37', true, images]);
  });

  it('from round 2, between the Demo stands', () => {
    const images = [113, 114, 115, 116];
    expect(exCheck('sww', true, 233)).toEqual(['30', false, images]);
    expect(exCheck('sww', true, 234)).toEqual(['37+3', true, images]);
  });
});

describe("ZIRO's EX checks", () => {
  // Down held at Round 1's check (PC 486) enters 'Change EX' (43), which
  // sets variable 0 to 100 and rejoins at PC 487; after round 2's demo acts
  // (PC 412) it enters + 5, which jumps to 開始時 + 25 (PC 553), where demo
  // act's test of variable 0 plays Demo act2 (29, PC 324).
  it('in round 1, after Round 1 lands', () => {
    expect(exCheck('ziro', false, 258)).toEqual(['39+11', false, [264, 125]]);
    expect(exCheck('ziro', false, 259)).toEqual(['43', true, [264, 125]]);
  });

  it('from round 2, after two demo acts', () => {
    expect(exCheck('ziro', true, 266)).toEqual([
      '36',
      false,
      [115, 116, 117, 118],
    ]);
    expect(exCheck('ziro', true, 267)).toEqual([
      '43+5',
      true,
      [479, 480, 483, 481],
    ]);
  });
});

describe('開始時 yowai (global 1 = 1000)', () => {
  // VS's select screen leaves global 1 at 1000 (KGT PC 549), which ZENKA's
  // and ALPHA's 開始時 test (PCs 443, 442) for 開始時 yowai (33, 34). It
  // sets variable 14 to 10, which their stand, walks and jumps test
  // (通常立ち's PC 11), and spawns 技名7 or 技名15 and OP super Charge from
  // + 5, whose global 3 > 40 test takes 技名3 or 技名7 (PCs 589, 803) for VS
  // CHARGE, before Round 1 (34) or Round 1 Yowai (36), which rolls for OP2
  // (30) and Round 1-2-1 (PCs 506, 507).
  it.each([
    ['zenka', ['34', '34'], [39, '49+5'], 48, 47, 485],
    ['alpha', ['30', '36'], [41, '54+5'], 53, 52, 497],
  ] as const)("%s's", (who, rounds, spawns, call, charge, idle) => {
    const match = vsMatch(who);
    const [p1, p2] = match.fighters;
    steps(match, 100);
    expect([named(p1), named(p2), p1.variables[14]]).toEqual([
      `${who === 'zenka' ? 30 : 31}+9`,
      `${who === 'zenka' ? 31 : 32}+4`,
      undefined,
    ]);
    match.step();
    expect([named(p1), named(p2), p1.variables[14], p2.variables[14]]).toEqual([
      ...rounds,
      10,
      10,
    ]);
    const clips = () => match.effects.map((e) => e.clip);
    expect(
      spawns.map((clip) => clips().filter((c) => c === clip).length),
    ).toEqual([2, 2]);
    match.step();
    expect(
      [call, charge].map((clip) => clips().filter((c) => c === clip).length),
    ).toEqual([2, 0]);
    steps(match, idle - 103);
    expect(p1.action).toBe('script');
    match.step();
    expect(p1.action).toBe('idle');
  });
});

describe("ALPHA's Round 1 rolls", () => {
  // Round 1 (35) rolls rand % 3 > 1 for Round 1-2-1 (37, PC 488), then the
  // same for OP2 (30, PC 489), 396 ticks of displays. Round 1-2-1 shows
  // image 130 for 50 ticks, rolls rand % 3 > 1 (PC 524) to pass over its
  // set of variable 1 to 1 (PC 525), spawns *eff RAMBU start and Start KO
  // Obj, then jumps to Round 1-2-2 (38, PC 546), whose variable 1 = 1 test
  // (PC 553) takes + 30, image 645 for image 644 (PCs 577, 554), before
  // their HP hit and HISA Hit objects and Round 1-2-3 (39): 466 ticks in
  // all. Each fighter rolls for itself. Global 1 below 1000 takes Round 1.
  it("takes Round 1-2-1 and its variable 1 set for seed 0's player 1", () => {
    const match = vsMatch('alpha', 0, 'court', { 1: 0 });
    const [p1, p2] = match.fighters;
    steps(match, 101);
    expect([named(p1), named(p2)]).toEqual(['37', '35']);
    steps(match, 222);
    expect(named(p1)).toBe('37');
    match.step();
    expect(named(p1)).toBe('38+30');
    steps(match, 125);
    expect([p1.action, p2.action]).toEqual(['script', 'idle']);
    steps(match, 117);
    expect(p1.action).toBe('script');
    match.step();
    expect(p1.action).toBe('idle');
    expect(at(p1)).toBeCloseTo(50 + 15 * speed(2870), 6);
  });

  it("passes over the set for seed 4's player 1, whose player 2 takes OP2", () => {
    const match = vsMatch('alpha', 4, 'court', { 1: 0 });
    const [p1, p2] = match.fighters;
    steps(match, 101);
    expect([named(p1), named(p2)]).toEqual(['37', '30']);
    steps(match, 50);
    expect(named(p1)).toBe('37+4');
    steps(match, 345);
    expect([p1.action, p2.action]).toEqual(['script', 'script']);
    match.step();
    expect([p1.action, p2.action]).toEqual(['script', 'idle']);
    steps(match, 70);
    expect(p1.action).toBe('idle');
  });
});

describe("YINAN's EX checks", () => {
  // Down held at Round 1's check (PC 648) enters 開始時 SELECT + 8 (40),
  // which sets variable 0 to 100 (PC 609) and shows his EX images; between
  // round 2's Demo Stands (PC 587) + 6, which sets it (PC 607) and jumps
  // back to 開始時 + 25, where Demo Stand's test of variable 0 (PC 543)
  // plays the EX images.
  it('in round 1, at Round 1 + 240', () => {
    expect(exCheck('yinan', false, 339)).toEqual(['42', false, [4006, 4000]]);
    expect(exCheck('yinan', false, 340)).toEqual(['40+8', true, [4006, 4636]]);
  });

  it('from round 2, between Demo Stands', () => {
    expect(exCheck('yinan', true, 224)).toEqual([
      '38',
      false,
      [4000, 4001, 4002, 4003, 4004, 4005],
    ]);
    expect(exCheck('yinan', true, 225)).toEqual([
      '40+6',
      true,
      [4636, 4637, 4638, 4639, 4640, 4641, 4642, 4643, 4644, 4645],
    ]);
  });
});

// `who` as player 1, `gap` from Ryuko, with three stocks, after `input`
// (held `held` ticks) or entering source action `input`: Ryuko's actions in
// order, the striker's branches and the life Ryuko has left.
function finish(
  vs: boolean,
  gap: number,
  input: Input | number,
  {
    held = 1,
    who = 'ryuko',
    ex = false,
    life,
    down,
    victim,
    press,
    air,
    ticks,
  }: FinishOptions = {},
) {
  const match = new Match('practice', false, 0, [who, 'ryuko'], 'court', vs);
  const [striker, target] = match.fighters;
  striker.x = 500;
  target.x = 500 + gap;
  striker.stock = 3;
  // EX mode: variable 0 at its EX value, or at a value given.
  if (ex) striker.variables[0] = ex === true ? EX_MODE[who]! : ex;
  // A desperation super's op 0x11 wants low life.
  if (life) striker.hp = life;
  // A victim lying down, as a knockdown leaves it.
  if (down) {
    (match as unknown as { queue(f: Fighter, a: Action): void }).queue(
      target,
      'knockdown',
    );
    match.step();
  }
  if (typeof input === 'number' && air === undefined)
    enter(match, striker, input);
  const seen: string[] = [];
  const branches = new Set<string>();
  // The striker's objects, by clip.
  const fx = new Set<string>();
  const last = Math.max(
    held,
    ...(press ?? []).map(([at]) => at),
    air ?? 0,
    victim ? victim[0] + 1 : 0,
  );
  const lastInput = ticks === undefined ? last : undefined;
  for (const t of moveTicks(match, ticks ?? 3000, lastInput)) {
    // An air move, entered `air` ticks into a jump.
    if (t === air) enter(match, striker, input as number);
    match.step(
      typeof input !== 'number' && t < held
        ? input
        : press?.find(([at]) => at === t)
          ? press.find(([at]) => at === t)![1]
          : air !== undefined && t < 1
            ? { jump: true }
            : {},
      // The victim's input for two ticks: a jump into an anti-air, a strike
      // into a counter.
      victim && t >= victim[0] && t < victim[0] + 2 ? victim[1] : undefined,
    );
    if (seen.at(-1) !== target.action) seen.push(target.action);
    if (striker.action === 'script') branches.add(String(striker.branch));
    for (const e of match.effects) if (!e.owner) fx.add(String(e.clip));
  }
  return { seen, hp: target.hp, branches, fx, strikerHp: striker.hp };
}
type FinishOptions = {
  // An explicit observation window for moves that don't settle.
  ticks?: number;
  held?: number;
  who?: Who;
  ex?: boolean | number;
  life?: number;
  down?: boolean;
  victim?: readonly [number, Input];
  air?: number;
  // Presses at their ticks, for a follow-up's op 0x24.
  press?: readonly (readonly [number, Input])[];
};

describe('finisher observation window', () => {
  it('waits for both ticks of a late victim input even in neutral', () => {
    const step = vi.spyOn(Match.prototype, 'step');
    try {
      // Releasing punch leaves both idle, so only the schedule keeps us here.
      const release = { punch: false };
      finish(false, 90, {}, { victim: [60, release] });
      expect(step.mock.calls.slice(59).map(([, input]) => input)).toEqual([
        undefined,
        release,
        release,
      ]);
    } finally {
      step.mockRestore();
    }
  });

  it('waits for a distant victim axe after both fighters return to idle', () => {
    // Both idle at tick 115. The axe reaches the striker at 119.
    const result = finish(false, 760, {}, { victim: [60, { axe: true }] });
    expect(result.strikerHp).toBe(480);
  });

  it('reports the fighters and active effects when a move outlasts its bound', () => {
    const match = new Match();
    expect(() => {
      for (const t of moveTicks(match, 17, 0)) match.step({ axe: t === 0 });
    }).toThrow(/17 ticks.*ryuko.*script.*226.*effects.*227/);
  });
});

describe("Ryuko's ZA finishers (global 3 > 0)", () => {
  // Each ZA form swaps its op 0x15 life loss for an attack box (op 0x18),
  // whose response a contact queues after the op 0x14 one.
  it('Chuck Hit ZA (198) strikes for 20 where Chuck Hit takes 30', () => {
    const br = finish(false, 110, { throw: true }, { held: 9 });
    const vs = finish(true, 110, { throw: true }, { held: 9 });
    expect([br.branches.has('198'), vs.branches.has('198')]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual([480, 490]);
    expect(br.seen.slice(0, 3)).toEqual(['idle', 'superHeld', 'dstToss']);
    expect(vs.seen.slice(0, 4)).toEqual([
      'idle',
      'superHeld',
      'rushAirHit',
      'dstToss',
    ]);
  });

  it('DST Hit ZA (216) strikes for 10, and both missiles then connect', () => {
    const br = finish(false, 120, { dst: true });
    const vs = finish(true, 120, { dst: true });
    expect(vs.branches.has('216')).toBe(true);
    // Op 0x15's 10, then one missile's 22; a box's 10, then two.
    expect([br.hp, vs.hp]).toEqual([510 - 10 - 22, 510 - 10 - 2 * 22]);
  });

  it('MUSASHI HIT ZA (258) strikes for the 120 Musashi Hit takes', () => {
    const br = finish(false, 130, { musashi: true });
    const vs = finish(true, 130, { musashi: true });
    expect(vs.branches.has('258')).toBe(true);
    expect([br.hp, vs.hp]).toEqual([390, 390]);
    expect(vs.seen.slice(1, 4)).toEqual(['superHeld', 'rushAirHit', 'fly']);
  });

  it('GCA hit 2 ZA (322) strikes once before its op 0x14 clears the box', () => {
    const br = finish(false, 120, { changeAttack: true });
    const vs = finish(true, 120, { changeAttack: true });
    expect(vs.branches.has('322')).toBe(true);
    // Op 0x15's 40 and ten beam hits of 6; the ZA box's 39, set 77 ticks in
    // after that tick's ops 0x07 and 0x14, once, as the op 0x14 at 79
    // clears it (0x40e550), then op 0x15's 1 and the same beam.
    expect([br.hp, vs.hp]).toEqual([510 - 40 - 60, 510 - 39 - 1 - 60]);
  });
});

describe("Kiki's ZA finisher (global 3 > 0)", () => {
  it('CHUCK HIT ZA (209, PC 2861) strikes for the 20 CHUCK HIT takes', () => {
    const br = finish(false, 110, { throw: true }, { held: 9, who: 'kiki' });
    const vs = finish(true, 110, { throw: true }, { held: 9, who: 'kiki' });
    expect([br.branches.has('209'), vs.branches.has('209')]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual([490, 490]);
    // Response 76 (op 0x14, PC 2878), then the box's 32 (PC 2881) where
    // CHUCK HIT applies 32 (PC 2862).
    expect(br.seen.slice(0, 3)).toEqual(['idle', 'superHeld', 'twist']);
    expect(vs.seen.slice(0, 4)).toEqual([
      'idle',
      'superHeld',
      'rushAirHit',
      'twist',
    ]);
  });
});

describe("Chung's ZA finishers (global 3 > 0)", () => {
  // Each swaps op 0x15's life for a box: the move entered, its ZA form, the
  // gap, EX mode, and the life Ryuko has left without and with VS. P3 Hit
  // ZA's kind-2 box spans two displays (PCs 2451–2452) and re-arms at each
  // (0x41257d), but strikes once for P3 Hit's 35: its op 0x14 releases
  // Ryuko at the first, after his step (held behind Chung, 0x4f to 0x51),
  // so the hit test still finds him held. en300 end ZA's two boxes strike
  // for the 50 and 120 its op 0x15s take.
  it.each([
    ['P3 Hit ZA (187, PC 2431)', 185, 187, 80, false, [475, 475]],
    ['Chuck hit ZA (223, PC 3086)', 221, 223, 80, false, [470, 470]],
    ['EX chuck Hit ZA (227, PC 3159)', 221, 227, 80, true, [470, 470]],
    ['Orochi hit ZA (252, PC 3600)', 250, 252, 130, false, [470, 470]],
    ['lee lend ZA (286, PC 4197)', 281, 286, 100, false, [410, 410]],
    ['Evil LEE last lend ZA (303, PC 4522)', 294, 303, 400, true, [391, 391]],
    ['en300 end ZA (334, PC 5226)', 329, 334, 120, false, [289, 289]],
  ] as const)('%s', (_, move, za, gap, ex, hp) => {
    const br = finish(false, gap, move, { who: 'chung', ex });
    const vs = finish(true, gap, move, { who: 'chung', ex });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("Amiro's ZA finishers (global 3 > 0)", () => {
  // The move entered, its ZA form, the gap, EX mode, and the life Ryuko has
  // left without and with VS: each box strikes for what op 0x15 takes. EX
  // P3 Hit ZA applies response 59 where the others apply 76 (PC 2754).
  it.each([
    ['EX P3 Hit ZA (188, PC 2742)', 186, 188, 80, true, [470, 470]],
    ['Chuck hit ZA (211, PC 3246)', 209, 211, 80, false, [490, 490]],
    ['cc hit ZA (244, PC 3737)', 242, 244, 100, false, [480, 480]],
    ['ERX Fin Grab Hit ZA (361, PC 5805)', 359, 361, 80, false, [440, 440]],
    ['WHIP Fin ZA (373, PC 6074)', 368, 373, 120, true, [409, 409]],
  ] as const)('%s', (_, move, za, gap, ex, hp) => {
    const br = finish(false, gap, move, { who: 'amiro', ex });
    const vs = finish(true, gap, move, { who: 'amiro', ex });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("ANMC P's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for the 25 or 100 its op 0x15 takes. CHUCK enters
  // cHUCK NEW (232), or CHUCK (238) in EX mode (PC 3143).
  it('cHUCK HIT NEW ZA (234, PC 3186)', () => {
    const br = finish(false, 80, { throw: true }, { held: 9, who: 'anmc' });
    const vs = finish(true, 80, { throw: true }, { held: 9, who: 'anmc' });
    expect([br.branches.has('234'), vs.branches.has('234')]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual([485, 485]);
  });

  it.each([
    ['CHUCK HIT ZA (240, PC 3264)', 232, 240, 80, true, [485, 485]],
    ['chuck sp hit ZA (298, PC 4114)', 296, 298, 100, false, [410, 410]],
  ] as const)('%s', (_, move, za, gap, ex, hp) => {
    const br = finish(false, gap, move, { who: 'anmc', ex });
    const vs = finish(true, gap, move, { who: 'anmc', ex });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("Giant's VS finishers", () => {
  // Each ZA box strikes for what op 0x15 takes. counter start (278) enters
  // New movieng chuck (290) in EX mode (PC 4261), whose hit runs into
  // Moving C fin (293, PC 4483).
  it.each([
    ['K3 hit ZA (198, PC 2839)', 196, 198, false, [470, 470]],
    ['New K3 Hit ZA (203, PC 2933)', 201, 203, false, [470, 470]],
    ['Counter hit ZA (283, PC 4341)', 279, 283, false, [450, 450]],
    ['Moving C fin ZA (294, PC 4537)', 278, 294, true, [470, 470]],
  ] as const)('%s', (_, move, za, ex, hp) => {
    const br = finish(false, 80, move, { who: 'giant', ex });
    const vs = finish(true, 80, move, { who: 'giant', ex });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });

  it('sings SINGING START through (PC 3306) where Chuck hit ZA (221) sings less', () => {
    // Chuck hit jumps into SINGING START (PC 3270), whose global 3 = 0 test
    // takes 221 (820 ticks) outside VS; VS sings its own (PCs 3307–3346)
    // and returns to Chuck hit + 32: 40 ticks sooner into FLY NO HIT.
    const flies = (vs: boolean) => {
      const match = new Match(
        'practice',
        false,
        0,
        ['giant', 'ryuko'],
        'court',
        vs,
      );
      const [giant, ryuko] = match.fighters;
      giant.x = 500;
      ryuko.x = 580;
      const branches = new Set<string>();
      for (let t = 0; t < 2000; t++) {
        match.step(t < 9 ? { throw: true } : {});
        if (giant.action === 'script') branches.add(String(giant.branch));
        if (ryuko.action === 'stun') return [branches.has('221'), t];
      }
    };
    expect(flies(false)).toEqual([true, 904]);
    expect(flies(true)).toEqual([false, 864]);
  });
});

describe("G Suneo's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes. CHUCK enters CHUCK HIT NEW, or
  // CHUCK HIT in EX mode; HH Start (345) wants life below 150 (op 0x11, PC
  // 5436).
  it.each([
    [
      'CHUCK HIT NEW ZA (229, PC 3341)',
      { throw: true },
      229,
      false,
      0,
      [490, 490],
    ],
    ['CHUCK HIT ZA (230, PC 3377)', { throw: true }, 230, true, 0, [490, 490]],
    ['HH hit 2 ZA (348, PC 5545)', 345, 348, false, 100, [260, 260]],
  ] as const)('%s', (_, move, za, ex, life, hp) => {
    const options = { held: 9, who: 'suneo', ex, life } as const;
    const br = finish(false, 80, move, options);
    const vs = finish(true, 80, move, options);
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("Yo's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes; Press Hit ZA's op 0x15 then
  // takes 1 more (PC 3328).
  it.each([
    ['Chuck hit ZA (203, PC 2713)', { throw: true }, 203, [475, 475]],
    ['Zombi hit ZA (221, PC 3009)', 218, 221, [475, 475]],
    ['Press Hit ZA (240, PC 3308)', 238, 240, [410, 409]],
  ] as const)('%s', (_, move, za, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'yo' });
    const vs = finish(true, 80, move, { held: 9, who: 'yo' });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("SIN's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes. At life 165 or below Clack
  // chuck and RUN CHUCK take their EVIL forms (op 0x11, PCs 3103, 3515) and
  // NOZAN starts; LOW CHUCK START's first box (PC 2960) catches a victim
  // lying down into LOw Chuck hit Down (221, PC 2958).
  it.each([
    ['Chuck hit ZA (206, PC 2754)', { throw: true }, 206, {}, [480, 480]],
    ['LOw Chuck hit ZA (222, PC 2997)', 219, 222, {}, [475, 475]],
    [
      'LOw Chuck hit Down ZA (223, PC 3030)',
      219,
      223,
      { down: true },
      [490, 490],
    ],
    ['New CC down ZA (229, PC 3130)', 225, 229, {}, [455, 455]],
    ['EVIL CLACK FIN ZA (245, PC 3400)', 225, 245, { life: 100 }, [440, 440]],
    ['RUN C DOWN ZA (251, PC 3526)', 247, 251, {}, [455, 455]],
    ['EVIL RUN C DOWN ZA (253, PC 3561)', 247, 253, { life: 100 }, [445, 445]],
    ['RUN CHUCK DOWN ZA (260, PC 3684)', 247, 260, { ex: true }, [445, 445]],
    ['RUN CHUCK SUPER ZA (267, PC 3781)', 272, 267, { ex: true }, [390, 390]],
    ['new src down ZA (278, PC 3991)', 272, 278, {}, [390, 390]],
    ['new en300 hit ZA (299, PC 4323)', 296, 299, {}, [280, 280]],
    // NOZAN keeps the target in knockdown through the entire window.
    [
      'NOZAN FIN ZA (321, PC 4785)',
      310,
      321,
      { life: 100, ticks: 3000 },
      [260, 260],
    ],
  ] as const)('%s', (_, move, za, options, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'sin', ...options });
    const vs = finish(true, 80, move, { held: 9, who: 'sin', ...options });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });

  it('takes nozan SF BR (318) outside VS and nozan SF2 in VS (PC 4682)', () => {
    const sf = (vs: boolean) =>
      finish(vs, 80, 310, { who: 'sin', life: 100, ticks: 3000 }).branches.has(
        '318',
      );
    expect([sf(false), sf(true)]).toEqual([true, false]);
  });
});

describe("LIZARD's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes. HID START (279) wants life
  // below 153 (op 0x11, PC 3749).
  it.each([
    ['chuck hit ZA (211, PC 2886)', { throw: true }, 211, 0, [490, 490]],
    ['jump hit ZA (235, PC 3207)', 230, 235, 0, [470, 470]],
    ['HID HIT ZA (283, PC 3821)', 279, 283, 100, [430, 430]],
  ] as const)('%s', (_, move, za, life, hp) => {
    const options = { held: 9, who: 'lizard', life } as const;
    const br = finish(false, 80, move, options);
    const vs = finish(true, 80, move, options);
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("KAY's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes, EX Shamshel Hit Fin ZA's 40
  // where the Br. form's takes 30 (PC 4089). At life 150 or below Comment
  // Chuck and EX Sachiel take their Evil forms; Lilith (258) enters EX
  // Sachiel in EX mode (PC 4122), and Chuck at its op 0x24 (PC 4197)
  // enters EX Sachiel G. Matriel (280) strikes rising (PC 4559): an
  // anti-air.
  const sachiel = [30, { throw: true }] as [number, Input];
  it.each([
    ['Chuck hit ZA (225, PC 3426)', { throw: true }, 225, {}, [485, 485]],
    ['CC hit ZA (243, PC 3745)', 240, 243, {}, [480, 480]],
    ['Evil CC hit ZA (247, PC 3879)', 241, 247, { life: 100 }, [450, 450]],
    [
      'EX Shamshel Hit Fin ZA (256, PC 4087)',
      240,
      256,
      { ex: true },
      [480, 470],
    ],
    [
      'EX Sachiel G hit ZA (269, PC 4263)',
      258,
      269,
      { ex: true, press: [sachiel] },
      [465, 465],
    ],
    [
      'EX Sachiel G hit ZA Evil (270, PC 4348)',
      258,
      270,
      { ex: true, life: 100, press: [sachiel] },
      [450, 450],
    ],
    [
      'Matriel hit ZA (282, PC 4617)',
      280,
      282,
      { victim: [0, { jump: true }] },
      [470, 470],
    ],
    ['Kaoru hit ZA (342, PC 5690)', 339, 342, {}, [410, 410]],
    ['en300 drop ZA (369, PC 6220)', 361, 369, {}, [280, 280]],
  ] as const)('%s', (_, move, za, options, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'kay', ...options });
    const vs = finish(true, 80, move, { held: 9, who: 'kay', ...options });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("DIDO's ZA finisher (global 3 > 0)", () => {
  it('Chuck hit ZA (227, PC 3237) strikes for what op 0x15 takes', () => {
    const br = finish(false, 80, { throw: true }, { held: 9, who: 'dido' });
    const vs = finish(true, 80, { throw: true }, { held: 9, who: 'dido' });
    expect([br.branches.has('227'), vs.branches.has('227')]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual([480, 480]);
  });
});

describe("SAKUYA's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes. counter (318) sets variable 4
  // to 100 (PC 4923), so a strike takes her hit reactions into NewCounter
  // Get (319, PCs 883, 922, ...).
  it.each([
    ['Chuck Hit ZA (252, PC 3636)', { throw: true }, 252, {}, [490, 490]],
    [
      'New Counter get2 ZA (323, PC 5012)',
      318,
      323,
      { victim: [0, { punch: true }] },
      [470, 470],
    ],
  ] as const)('%s', (_, move, za, options, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'sakuya', ...options });
    const vs = finish(true, 80, move, { held: 9, who: 'sakuya', ...options });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("ALEX's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes. GYSA FAR (308) takes EX en
  // chuck far (331) in EX mode (PC 4517), which hits into EN chuck hit.
  it.each([
    ['chuck hit ZA (221, PC 3274)', { throw: true }, 221, false, [490, 490]],
    ['EN chuck hit ZA (334, PC 4899)', 308, 334, true, [410, 410]],
  ] as const)('%s', (_, move, za, ex, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'alex', ex });
    const vs = finish(true, 80, move, { held: 9, who: 'alex', ex });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("SOU's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes. Chuck takes ex Chuck hit and
  // Rangeki Start EX SLASH SUP (456, PC 7115) in EX mode; Beast FIN hit
  // takes BA Stop (418) for global 3 = 0 (PC 6751), so only the Br. path
  // plays it.
  it.each([
    ['Chuck hit ZA (218, PC 2943)', { throw: true }, 218, false, [495, 495]],
    ['ex Chuck hit ZA (220, PC 2977)', { throw: true }, 220, true, [495, 495]],
    ['beast att3 ZA (415, PC 6718)', 403, 415, false, [300, 300]],
    ['>EX SLASH HIT Land ZA (460, PC 7452)', 444, 460, true, [410, 410]],
  ] as const)('%s', (_, move, za, ex, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'sou', ex });
    const vs = finish(true, 80, move, { held: 9, who: 'sou', ex });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });

  it('plays BA Stop (418) only outside VS', () => {
    const stop = (vs: boolean) =>
      finish(vs, 80, 403, { who: 'sou' }).branches.has('418');
    expect([stop(false), stop(true)]).toEqual([true, false]);
  });
});

describe("HISO's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes; Fly Arm hit Fin ZA's is
  // *CARD EXPLOR ZA's (285), which it spawns (PC 4312).
  it.each([
    ['Chuck hit ZA (224, PC 3252)', { throw: true }, 224, [480, 480]],
    ['Fly Arm hit Fin ZA (287, PC 4284)', 278, 287, [410, 410]],
    ['Fish hit ZA (296, PC 4482)', 289, 296, [430, 430]],
  ] as const)('%s', (_, move, za, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'hiso' });
    const vs = finish(true, 80, move, { held: 9, who: 'hiso' });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("ERUS's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes, chuck hit ZA's 25 where the
  // Br. form takes 30 (PC 3066). In EX mode the TELPs take their CCs (PCs
  // 3932, 3968, ...), air fire start EX Air Chuck (PC 4598) and en300
  // START EX EN3. CC PK, the air moves and LIZARD FLY strike a jumping
  // victim. CC K's box sits 9923 below it (PC 4152, a signed word to the
  // hit test at 0x40f0a5), so nothing found reaches CC K Hit (269) in the
  // source either; CC K Hit Fin ZA's test enters there.
  const jumping = [0, { jump: true }] as [number, Input];
  it.each([
    ['chuck hit ZA (215, PC 3064)', { throw: true }, 215, {}, [480, 485]],
    ['CC P Hit ZA (266, PC 4087)', 260, 266, { ex: true }, [485, 485]],
    ['CC K Hit Fin ZA (272, PC 4284)', 269, 272, {}, [485, 485]],
    [
      'CC PK Hit ZA (280, PC 4452)',
      262,
      280,
      { ex: true, victim: jumping },
      [485, 485],
    ],
    [
      'EXAIRC HIT ZA (299, PC 4720)',
      291,
      299,
      { ex: true, air: 5, victim: jumping },
      [490, 490],
    ],
    ['scc HIT ZA (372, PC 6106)', 369, 372, {}, [430, 430]],
    [
      'Air CC hit ZA (382, PC 6292)',
      375,
      382,
      { air: 5, victim: jumping },
      [450, 450],
    ],
    [
      'lizard fly att hit ZA (391, PC 6427)',
      387,
      391,
      { victim: [40, { jump: true }] as [number, Input] },
      [430, 430],
    ],
    ['EN300 hit ZA (406, PC 6647)', 399, 406, {}, [349, 349]],
    ['EX EN3 Hit ZA (509, PC 9029)', 399, 509, { ex: true }, [370, 370]],
  ] as const)('%s', (_, move, za, options, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'erus', ...options });
    const vs = finish(true, 80, move, { held: 9, who: 'erus', ...options });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("OS FENG's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes; New Chuck Hit ZA's and Chuck
  // hit ZA's op 0x15 then take 1 more (PCs 3116, 3205), Chuck hit ZA's box
  // 1 less. K3 (206) is the third link of P and K's chain (op 0x24, PCs
  // 2529, 2654), entered here; Chuck takes New Chuck Hit in EX mode; A SUCK
  // START is SUCK's air form, striking a jumping victim.
  it.each([
    ['K3 hit ZA (208, PC 2703)', 206, 208, {}, [474, 474]],
    [
      'New Chuck Hit ZA (232, PC 3098)',
      { throw: true },
      232,
      { ex: true },
      [490, 489],
    ],
    ['Chuck hit ZA (236, PC 3187)', { throw: true }, 236, {}, [475, 475]],
    ['SUCK HIT ZA (263, PC 3733)', 260, 263, {}, [465, 465]],
    [
      '>A SUCK HIT ZA (270, PC 3838)',
      267,
      270,
      { air: 20, victim: [0, { jump: true }] },
      [465, 465],
    ],
  ] as const)('%s', (_, move, za, options, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'feng', ...options });
    const vs = finish(true, 80, move, { held: 9, who: 'feng', ...options });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("SEAN's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes; CC start AIR (232) strikes a
  // jumping victim.
  it.each([
    ['Chuck hit ZA (213, PC 3090)', { throw: true }, 213, {}, [480, 480]],
    [
      'air CC hit ZA (235, PC 3447)',
      232,
      235,
      { air: 3, victim: [0, { jump: true }] },
      [465, 465],
    ],
    ['SCC hit1-2 2 (264, PC 3865)', 256, 264, {}, [420, 420]],
  ] as const)('%s', (_, move, za, options, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'sean', ...options });
    const vs = finish(true, 80, move, { held: 9, who: 'sean', ...options });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("GON's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes. counter start (292) runs in
  // and sets variable 4 to 100 for 40 ticks (PCs 4516–4526), so a strike
  // takes his hit reactions into Counter get (293, PCs 916, 954, ...), or
  // its evil forms at life 150 or below; in EX mode it takes EX moveing
  // chuck (309, PC 4500). EX Chuck hit 2 and 3 want variable 7 at 500 or
  // 1000 40 ticks in (PCs 4869, 4870), but the 技名8 it spawns holds it so
  // for its first 30 ticks only (PCs 4988–4995), and only EX moveing
  // chuck's catch enters EX Chuck hit (PC 4809): the source never reaches
  // them either.
  // KUREN start (376) sets variable 4 to 200 (PC 6091) for KUREN GET (384),
  // or Kuren under at life 150 or below (PC 6203).
  const counter = { victim: [30, { punch: true }] } as const;
  const kuren = { victim: [0, { punch: true }] } as const;
  it.each([
    ['Chuck hit ZA (243, PC 3642)', { throw: true }, 80, 243, {}, [470, 470]],
    ['Counter hit get 3 ZA (300, PC 4630)', 292, 200, 300, counter, [470, 470]],
    [
      'COUNTER GET EVIL3 ZA (306, PC 4765)',
      292,
      200,
      306,
      { ...counter, life: 100 },
      [465, 465],
    ],
    ['EX Chuck hit ZA (317, PC 4872)', 292, 80, 317, { ex: true }, [470, 470]],
    ['Drill add1 hit ZA (329, PC 5213)', 519, 80, 329, {}, [452, 452]],
    // *KUREN LEND EXPLOR ZA (380), a 110 box, strikes response 76's body
    // for op 0x15's 110 (PC 6258), which response 43 flies off without.
    ['KUREN GET ZA (385, PC 6252)', 376, 80, 385, kuren, [400, 400]],
  ] as const)('%s', (_, move, gap, za, options, hp) => {
    const br = finish(false, gap, move, { held: 9, who: 'gon', ...options });
    const vs = finish(true, gap, move, { held: 9, who: 'gon', ...options });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });

  // Kuren under's catch sits 10101 up (PC 6371), but Ryuko's strike joined
  // the two (+0xdef9), so its op 0x14 seizes him (PC 6379). Its ZA's box
  // strikes for 129 (PC 6411) and its op 0x15 takes 1 more: the 130 of the
  // Br. form's (PC 6586).
  it('takes Kuren under ZA (389, PC 6583) at life 150 or below', () => {
    const options = { who: 'gon', life: 100, ...kuren } as const;
    const br = finish(false, 80, 376, options);
    const vs = finish(true, 80, 376, options);
    expect([br.branches.has('389'), vs.branches.has('389')]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual([380, 380]);
  });
});

describe("KATE's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes. K3 (194) is the third link of
  // P and K's chain (op 0x24, PCs 2661, 2744), entered here.
  it.each([
    ['K3 hit ZA (196, PC 2803)', 194, 196, [480, 480]],
    ['new chuck hit ZA (214, PC 3090)', { throw: true }, 214, [480, 480]],
  ] as const)('%s', (_, move, za, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'kate' });
    const vs = finish(true, 80, move, { held: 9, who: 'kate' });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("REMU's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes. P3 (191) is the third link of
  // P's chain (op 0x24, PCs 2606, 2611), entered here. Phsy lend ZA takes
  // no life: *phsy eff lend (320) keeps its 119 box, its global 3 test (PC
  // 4675) passing over the 30 box that replaces it on the Br. path.
  // NANAMI start (329) wants life below 156 (op 0x11, PC 4745) and sets
  // variable 4 to 100 (PC 4757), so a strike takes his hit reactions into
  // NANAMI hit (332, PCs 809, 829, ...). GOLD HAND AIR is EN300's air form.
  it.each([
    ['P3 FIN ZA (195, PC 2712)', 191, 195, {}, [470, 470]],
    ['Chuck hit ZA (225, PC 3360)', { throw: true }, 225, {}, [470, 470]],
    ['Phsy lend ZA (322, PC 4697)', 317, 322, {}, [390, 390]],
    [
      'MINAMI hit2 ZA (334, PC 4855)',
      329,
      334,
      { life: 100, victim: [0, { punch: true }] },
      [421, 421],
    ],
    ['GH hit4 ZA (357, PC 5281)', 346, 357, { air: 5 }, [289, 289]],
  ] as const)('%s', (_, move, za, options, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'remu', ...options });
    const vs = finish(true, 80, move, { held: 9, who: 'remu', ...options });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("REAR's ZA finishers (global 3 > 0)", () => {
  it.each([
    ['Chuck hit ZA (209, PC 2952)', { throw: true }, 209, [485, 485]],
    ['Viper hit ZA (256, PC 3733)', 250, 256, [409, 409]],
  ] as const)('%s strikes for what op 0x15 takes', (_, move, za, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'rear' });
    const vs = finish(true, 80, move, { held: 9, who: 'rear' });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("GIGI's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes; P3 hit ZA's two (PCs 2643,
  // 2660) strike front and back. P3 (185) is the third link of P's chain
  // (op 0x24, PCs 2540, 2712), entered here; Air dragon, Dragon's air form,
  // takes Jump Att air in EX mode.
  it.each([
    ['P3 hit ZA (188, PC 2581)', 185, 188, {}, [470, 470]],
    ['Chuck hit ZA (211, PC 3067)', { throw: true }, 211, {}, [475, 475]],
    [
      'Jump Att hit ZA (258, PC 3957)',
      242,
      258,
      { ex: true, air: 5 },
      [470, 470],
    ],
    ['S Chuck finish ZA (314, PC 4923)', 308, 314, {}, [410, 410]],
  ] as const)('%s', (_, move, za, options, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'gigi', ...options });
    const vs = finish(true, 80, move, { held: 9, who: 'gigi', ...options });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("SWW's ZA finisher (global 3 > 0)", () => {
  it('Chuck Hit ZA (209, PC 2999) strikes for what op 0x15 takes', () => {
    const br = finish(false, 80, { throw: true }, { held: 9, who: 'sww' });
    const vs = finish(true, 80, { throw: true }, { held: 9, who: 'sww' });
    expect([br.branches.has('209'), vs.branches.has('209')]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual([490, 490]);
  });
});

describe("OGI's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes. K3 (196), the third link of
  // his chain (op 0x24, PCs 2482, ...), is entered here; at life 150 or
  // below K3 hit takes EVIL K3 (199, PC 2686). > SCC NHIT2 (286, from tick
  // 267) takes ↓→ K into > SCC NHIT ADD hit up or → ↓ ← K into ADD CHUCK
  // within 60 ticks of its op 0x24s, 139 ticks in (PCs 4619, 4620).
  const hitUp = [
    [380, { crouch: true }],
    [381, { right: true }],
    [382, { kick: true }],
  ] as const;
  const chuck = [
    [380, { right: true }],
    [381, { crouch: true }],
    [382, { left: true }],
    [383, { kick: true }],
  ] as const;
  it.each([
    ['K3 hit ZA (198, PC 2733)', 196, 198, {}, [470, 470]],
    ['Evil K3-3 ZA (204, PC 2862)', 196, 204, { life: 100 }, [460, 460]],
    ['Chuck hit ZA (226, PC 3253)', { throw: true }, 226, {}, [490, 490]],
    ['> SCC NHIT NON ADD ZA (289, PC 4648)', 277, 289, {}, [410, 410]],
    [
      '> SCC NHIT ADD hit up ZA (291, PC 4692)',
      277,
      291,
      { press: hitUp },
      [450, 450],
    ],
    ['SCC NHIT2-2 ZA (295, PC 4785)', 277, 295, { press: chuck }, [390, 390]],
    ['SCC FAR hit3 ZA (309, PC 5124)', 297, 309, {}, [410, 410]],
  ] as const)('%s', (_, move, za, options, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'ogi', ...options });
    const vs = finish(true, 80, move, { held: 9, who: 'ogi', ...options });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });

  it("explodes SCC far start's shot as *EFF SHOT EXPLOR ZA (307, PC 5053)", () => {
    const shots = (vs: boolean) => {
      const { fx } = finish(vs, 80, 297, { who: 'ogi' });
      return [fx.has('306'), fx.has('307')];
    };
    expect([shots(false), shots(true)]).toEqual([
      [true, false],
      [false, true],
    ]);
  });
});

describe("ZIRO's ZA finishers (global 3 > 0)", () => {
  it.each([
    ['Chuck Hit ZA (247, PC 3702)', { throw: true }, 247, [485, 485]],
    ['CC HIT3 ZA (321, PC 5306)', 317, 321, [470, 470]],
  ] as const)('%s strikes for what op 0x15 takes', (_, move, za, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'ziro' });
    const vs = finish(true, 80, move, { held: 9, who: 'ziro' });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("MASA's VS finishers (global 3 > 0)", () => {
  it('>>SCC Hit3 hit2 ZA (297, PC 4301) strikes for what op 0x15 takes', () => {
    const br = finish(false, 80, 289, { who: 'masa' });
    const vs = finish(true, 80, 289, { who: 'masa' });
    expect([br.branches.has('297'), vs.branches.has('297')]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual([435, 435]);
  });

  it('SUN GO HIT2 takes EN3 Stop (346) only in VS (PC 5233)', () => {
    const br = finish(false, 80, 340, { who: 'masa' });
    const vs = finish(true, 80, 340, { who: 'masa' });
    expect([br.branches.has('346'), vs.branches.has('346')]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual([310, 310]);
  });
});

describe("3-TIMES's VS finisher (global 3 > 0)", () => {
  it('SUN GO HIT2 takes EN3 Stop (272) only in VS (PC 3827)', () => {
    const br = finish(false, 80, 268, { who: 'times' });
    const vs = finish(true, 80, 268, { who: 'times' });
    expect([br.branches.has('272'), vs.branches.has('272')]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual([310, 310]);
  });
});

describe("Z-MEGA's VS finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes; sgiga wall ZA's and Shin GIGA
  // WALL ZA's op 0x15 take 1 more (PCs 4888, 4920). GIGA Start and SUPER
  // GIGA PRESS take their Shin forms for variable 0 = 100 (PCs 3602, 4665),
  // which TO SHIN (194) sets (PC 2380); AKUMA FIN takes SZ Stop for global
  // 3 > 0.
  it.each([
    ['Chuck hit ZA (192, PC 2356)', { throw: true }, 192, false, [465, 465]],
    ['GIGA WALL ZA (248, PC 3680)', 245, 248, false, [469, 469]],
    ['Shin GIGA wall ZA (253, PC 3805)', 245, 253, 100, [464, 464]],
    ['SZ Stop (290, PC 4611)', 282, 290, false, [260, 260]],
    ['sgiga wall ZA (308, PC 4871)', 296, 308, false, [409, 409]],
    ['Shin GIGA WALL ZA (310, PC 4903)', 296, 310, 100, [389, 389]],
  ] as const)('%s', (_, move, za, ex, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'zmega', ex });
    const vs = finish(true, 80, move, { held: 9, who: 'zmega', ex });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("ALPHA's ZA finishers (global 3 > 0)", () => {
  it.each([
    ['Chuck hit ZA (257, PC 3922)', { throw: true }, 257, [465, 465]],
    ['CC hit2 ZA (274, PC 4225)', 272, 274, [445, 445]],
    ['SCC hit3 ZA (335, PC 5784)', 328, 335, [330, 330]],
  ] as const)('%s strikes for what op 0x15 takes', (_, move, za, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'alpha' });
    const vs = finish(true, 80, move, { held: 9, who: 'alpha' });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("SHIN-Z's VS finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes; sgiga wall ZA's op 0x15 takes
  // 1 more (PC 3606). AKUMA FIN takes SZ Stop for global 3 > 0.
  it.each([
    ['Chuck hit ZA (194, PC 2432)', { throw: true }, 194, [465, 465]],
    ['Shin GIGA wall ZA (222, PC 3014)', 219, 222, [464, 464]],
    ['SZ Stop (244, PC 3419)', 236, 244, [260, 260]],
    ['sgiga wall ZA (257, PC 3589)', 249, 257, [389, 389]],
  ] as const)('%s', (_, move, za, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'shinz' });
    const vs = finish(true, 80, move, { held: 9, who: 'shinz' });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("TTRO's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes. CC start's catch (kind 0x8a,
  // PC 2368) lives for its first tick only, so the CC command enters it.
  it.each([
    ['Chuck Hit ZA (181, PC 2262)', { throw: true }, 181, [470, 470]],
    ['CC drop lend ZA (192, PC 2425)', { command: 5 }, 192, [430, 430]],
    ['SCC DROP LEND ZA (215, PC 2741)', 204, 215, [310, 310]],
  ] as const)('%s', (_, move, za, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'ttro' });
    const vs = finish(true, 80, move, { held: 9, who: 'ttro' });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("ASTROMAN's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes; SCC FIN ZA's two, 255 and 45,
  // what SCC FIN's takes, 300. CC Start's catch (kind 0x88) lives for its
  // first tick only, so the C C command enters it.
  it.each([
    ['C Hit lend ZA (184, PC 2536)', { throw: true }, 184, [465, 465]],
    ['CC HIT ZA (190, PC 2658)', { command: 5 }, 190, [470, 470]],
    ['SCC FIN ZA (244, PC 3307)', 237, 244, [210, 210]],
  ] as const)('%s', (_, move, za, hp) => {
    const br = finish(false, 80, move, { held: 9, who: 'astroman' });
    const vs = finish(true, 80, move, { held: 9, who: 'astroman' });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe("RARIO's ZA finisher (global 3 > 0)", () => {
  // Shin shoryu rp final's op 0x15s take 200 (PCs 2768–2773); its ZA's
  // boxes strike for as much (PCs 2800, 2803) before it rejoins at + 14.
  it('Shin shoryu rp final ZA (216, PC 2761)', () => {
    const br = finish(false, 80, 200, { who: 'rario' });
    const vs = finish(true, 80, 200, { who: 'rario' });
    expect([br.branches.has('216'), vs.branches.has('216')]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual([310, 310]);
  });
});

describe("YINAN's ZA finishers (global 3 > 0)", () => {
  // Each box strikes for what op 0x15 takes; Chuck hit ZA's op 0x15 takes
  // 1 more (PC 4378). Chuck hit is his EX mode's (PC 4339 takes Chuck hit
  // Nor for variable 0 = 0); R100 and R300 want desperation life.
  it.each([
    [
      'Chuck hit ZA (254, PC 4362)',
      { throw: true },
      254,
      80,
      { ex: true },
      [480, 480],
    ],
    ['Doge Chuck Hit ZA (399, PC 7296)', 396, 399, 80, {}, [490, 490]],
    // Both set variable 8 to 50 (PCs 8484, 8497), sending Doll Hit 2 after
    // the victim for 50 more (PC 8524).
    ['Venom Doll Hit ZA (457, PC 8479)', 452, 457, 80, {}, [410, 410]],
    ['R100 Hit 2 ZA (526, PC 10201)', 519, 526, 400, { life: 100 }, [430, 430]],
    [
      'R300 Yinan Fin ZA (556, PC 10929)',
      532,
      556,
      80,
      { life: 100 },
      [280, 280],
    ],
  ] as const)('%s', (_, move, za, gap, options, hp) => {
    const br = finish(false, gap, move, { held: 9, who: 'yinan', ...options });
    const vs = finish(true, gap, move, { held: 9, who: 'yinan', ...options });
    expect([br.branches.has(`${za}`), vs.branches.has(`${za}`)]).toEqual([
      false,
      true,
    ]);
    expect([br.hp, vs.hp]).toEqual(hp);
  });
});

describe('the round over (global 15)', () => {
  it("is set by KO's first step and held by each VS CHARGE, until round 2's KGT 13 clears it", () => {
    const match = vsMatch();
    while (match.roundTicks < FIGHT_TICK) match.step();
    match.fighters[1].hp = 0;
    // [value, round, ticks into its ending or into the round]
    const set: number[][] = [];
    let held = match.globals[15];
    let charges: ObjectKey[] = [];
    while (match.round === 1 || match.roundTicks < 2) {
      match.step();
      if (match.round === 1 && match.endingTicks === 2)
        charges = match.effects
          .filter((e) => base(e.clip) === 38)
          .map((e) => e.clip);
      if (match.globals[15] !== held)
        set.push([
          (held = match.globals[15]),
          match.round,
          match.round === 1 ? match.endingTicks : match.roundTicks,
        ]);
    }
    // KO (26), spawned as the round controller sees the KO, sets it on its
    // first step (KGT PC 171); each VS CHARGE, which clears it every tick
    // until then (PC 406), holds it at 100 (PCs 405, 413). Round 2's KGT 13
    // clears it on its first step (PC 69).
    expect(set).toEqual([
      [100, 1, 1],
      [0, 2, 1],
    ]);
    expect(charges).toEqual(['38+9', '38+9']);
  });
});

describe('summoned fighters (HPA-972)', () => {
  const toFight = (match: Match) => {
    while (match.roundTicks <= match.fightTick) match.step();
  };
  const arrays = (match: Match) =>
    match as unknown as {
      history: number[][];
      previous: Input[];
      inputs: Input[];
      keyed: boolean[];
      spent: number[];
      slots: unknown[];
      waits: unknown[];
      seats: number[];
      cpus: unknown[];
      nativeCount: number;
    };
  const PER_FIGHTER = [
    'history',
    'previous',
    'inputs',
    'keyed',
    'spent',
    'slots',
    'waits',
    'seats',
  ];
  const cheats = (fields: Partial<CheatOptions> = {}): CheatOptions => ({
    ...DEFAULT_CHEATS,
    ...fields,
  });

  it('summons both sides into Vs. CPU with side masks, arrays, charges and palette 0', () => {
    const match = vsMatch('ryuko', 0);
    toFight(match);
    const [one, two] = match.fighters;
    const ally = match.summon('shinz', 1, DEFAULT_CHEATS)!;
    const foe = match.summon('zoma', -1, DEFAULT_CHEATS)!;
    expect(match.fighters).toEqual([one, two, ally, foe]);
    expect(match.natives).toEqual([one, two]);
    // The ally enters beside the 1P facing out; the enemy takes the far
    // side, past the farthest native.
    expect(ally.x).toBe(one.x - 135);
    expect(ally.facing).toBe(1);
    expect(foe.x).toBe(two.x + 135);
    expect(foe.facing).toBe(-1);
    // Side hostility, both directions: the ally fights the opponent and
    // the summoned enemy; the enemy fights the 1P and the summoned ally;
    // each side's natives agree.
    expect(ally.enemies).toBe((1 << 1) | (1 << 3));
    expect(foe.enemies).toBe((1 << 0) | (1 << 2));
    expect((one.enemies >> 2) & 1).toBe(0);
    expect((one.enemies >> 3) & 1).toBe(1);
    expect((two.enemies >> 2) & 1).toBe(1);
    expect((two.enemies >> 3) & 1).toBe(0);
    // Every per-fighter array grew, with null slots for the summons, and a
    // tick stays aligned.
    const arr = arrays(match);
    for (const key of PER_FIGHTER) expect(arr[key as never]).toHaveLength(4);
    expect(arr.slots[2]).toBeNull();
    expect(arr.slots[3]).toBeNull();
    match.step();
    for (const key of PER_FIGHTER) expect(arr[key as never]).toHaveLength(4);
    // Palette 0 in the Vs. modes; the story seat logic is team.test's.
    expect(match.palettes).toEqual([0, 0, 0, 0]);
    // Each summon spawns its normal VS CHARGE for the sensors.
    expect(
      match.effects.some(
        (e) => e.owner === 2 && base(e.clip) === CHARACTERS.shinz.charge,
      ),
    ).toBe(true);
    expect(
      match.effects.some(
        (e) => e.owner === 3 && base(e.clip) === CHARACTERS.zoma.charge,
      ),
    ).toBe(true);
  });

  it('drives a summoned CPU beside a human 2P', () => {
    const match = vsMatch('ryuko', 0);
    toFight(match);
    const [, two] = match.fighters;
    const ally = match.summon('shinz', 1, DEFAULT_CHEATS)!;
    // The 2P followed the human's input, and the summon's CPU still played.
    while (two.action === 'script' || two.action === 'intro')
      match.step({}, { left: true });
    const twoX = two.x;
    for (let t = 0; t < 10; t++) match.step({}, { left: true });
    expect(two.x).toBeLessThan(twoX);
    const arr = arrays(match);
    expect(Object.keys(arr.inputs[2]).length).toBeGreaterThan(0);
    expect(ally.target).toBe(two);
  });

  it.each(DUMMY_BEHAVIORS)(
    'drives a summon in practice against the %s partner',
    (partner) => {
      const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
      match.practice.partner = partner;
      match.step();
      const foe = match.summon('zoma', -1, DEFAULT_CHEATS)!;
      foe.x = match.fighters[1].x + 300;
      const arr = arrays(match);
      let acted = false;
      for (let t = 0; t < 30 && !acted; t++) {
        match.step();
        acted = Object.keys(arr.inputs[2]).length > 0;
      }
      expect(acted).toBe(true);
      // The summon enemy sides with the partner against the 1P.
      expect(foe.target).toBe(match.fighters[0]);
    },
  );

  it('caps the fighters at ten: the tenth summon enters, an eleventh is refused', () => {
    const match = new Match('practice', false, 0);
    match.step();
    for (let n = 2; n < 10; n++)
      expect(match.summon('zoma', -1, DEFAULT_CHEATS)).not.toBeNull();
    expect(match.fighters).toHaveLength(10);
    expect(match.natives).toHaveLength(2);
    expect(match.summon('shinz', 1, DEFAULT_CHEATS)).toBeNull();
    expect(match.fighters).toHaveLength(10);
    const arr = arrays(match);
    for (const key of PER_FIGHTER) expect(arr[key as never]).toHaveLength(10);
    match.step();
    expect(arr.history).toHaveLength(10);
  });

  it('clears the summons and their arrays at the next native round', () => {
    const match = vsMatch('ryuko', 0);
    toFight(match);
    match.summon('shinz', 1, DEFAULT_CHEATS)!;
    match.fighters[1].hp = 0;
    const { round } = match;
    for (let t = 0; t < 5000 && match.round === round; t++) match.step();
    expect(match.round).toBe(round + 1);
    expect(match.fighters).toHaveLength(2);
    expect(match.natives).toHaveLength(2);
    const arr = arrays(match);
    for (const key of PER_FIGHTER) expect(arr[key as never]).toHaveLength(2);
    expect(arr.seats).toEqual([0, 1]);
    expect(arr.cpus).toHaveLength(2);
    expect(arr.slots).toEqual([null, null]);
    expect(arr.waits).toEqual([null, null]);
    expect(match.palettes).toEqual([0, 0]);
    expect(match.effects.some((e) => e.owner === 2)).toBe(false);
  });

  it('scales only the summoned fighter by the effective summon cheats', () => {
    const match = new Match('practice', false, 0);
    expect(match.cheated).toBe(false);
    const foe = match.summon(
      'zoma',
      -1,
      cheats({ enabled: true, enemyHpMultiplier: 3, enemyStocksMultiplier: 2 }),
    )!;
    expect(foe.maxHp).toBe(lifeOf('zoma') * 3);
    expect(foe.hp).toBe(foe.maxHp);
    expect(foe.maxStock).toBe(Math.min(10, stocksOf('zoma') * 2));
    expect(foe.enGainMultiplier).toBe(enGainOf(foe.maxStock));
    expect(match.fighters[0].maxHp).toBe(lifeOf('ryuko'));
    expect(match.cheated).toBe(true);
    const allyMatch = new Match('practice', false, 0);
    const ally = allyMatch.summon(
      'shinz',
      1,
      cheats({ enabled: true, partnerHpMultiplier: 5 }),
    )!;
    expect(ally.maxHp).toBe(lifeOf('shinz') * 5);
    expect(ally.maxStock).toBe(stocksOf('shinz'));
    expect(allyMatch.fighters[0].maxHp).toBe(lifeOf('ryuko'));
    expect(allyMatch.cheated).toBe(true);
  });

  it('places summons by the nearest hostile or 1P facing, counting only present living same-side fighters', () => {
    // 1P on the right facing an enemy on the left, with a downed enemy and
    // a not-yet-entered waiting enemy sitting past both edges: the partner
    // spawns behind 1P (+135, facing left), and the summoned enemy spawns
    // past the lone living present hostile (−135, facing right).
    const match = new Match('practice', false, 0);
    const [one, live] = match.fighters;
    one.x = 1200;
    one.facing = -1;
    live.x = 700;
    live.facing = 1;
    const downed = match.summon('zoma', -1, DEFAULT_CHEATS)!;
    downed.x = 300;
    downed.hp = 0;
    downed.downed = true;
    const waiting = match.summon('zoma', -1, DEFAULT_CHEATS)!;
    waiting.x = 250;
    waiting.present = false;
    const ally = match.summon('shinz', 1, DEFAULT_CHEATS)!;
    const foe = match.summon('kiki', -1, DEFAULT_CHEATS)!;
    expect([ally.x, ally.facing]).toEqual([1200 + 135, -1]);
    expect([foe.x, foe.facing]).toEqual([700 - 135, 1]);
  });

  it('stands an enemy summon past a hostile back on its feet after a KO', () => {
    // ZAKU and PAC-HELO rise about 5 s after a KO and `downed` stays set
    // for the brawl's elimination count — a revived hostile is still a
    // present, living fighter `nearest` can target, so it anchors the
    // far side too (HPA-972 review: a revived-only hostile left the
    // anchor at the 1P and the summon landed on the wrong side).
    const match = new Match('practice', false, 0);
    const [one, live] = match.fighters;
    one.x = 1200;
    one.facing = -1;
    live.x = 700;
    live.facing = 1;
    const revived = match.summon('zoma', -1, DEFAULT_CHEATS)!;
    revived.x = 300;
    revived.downed = true;
    const foe = match.summon('kiki', -1, DEFAULT_CHEATS)!;
    expect([foe.x, foe.facing]).toEqual([300 - 135, 1]);
  });

  it('gives summoned allies and enemies their side’s win or draw pose at round end', () => {
    const match = new Match('practice', false, 0);
    const [one, two] = match.fighters;
    const ally = match.summon('shinz', 1, DEFAULT_CHEATS)!;
    const foe = match.summon('zoma', -1, DEFAULT_CHEATS)!;
    two.hp = 0;
    for (let t = 0; t < 1000 && !match.resultReady; t++) match.step();
    expect(match.winner).toBe('player');
    expect(one.action).toBe('win');
    expect(ally.action).toBe('win');
    expect(foe.action).toBe('draw');

    const lost = new Match('practice', false, 0);
    const lostAlly = lost.summon('shinz', 1, DEFAULT_CHEATS)!;
    const lostFoe = lost.summon('zoma', -1, DEFAULT_CHEATS)!;
    lost.fighters[0].hp = 0;
    for (let t = 0; t < 1000 && !lost.resultReady; t++) lost.step();
    expect(lost.winner).toBe('opponent');
    expect(lostAlly.action).toBe('draw');
    expect(lostFoe.action).toBe('win');
  });
});
