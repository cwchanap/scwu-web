import ui from './generated/ui.json';
import { DORA_LANDING, exported, hurtboxes, script } from './animations';
import type { Action, AnimatedAction, ObjectKey } from './animations';
import { authoredOf } from './authored';
import { CHARACTERS, twinOf, responsesOf, twin } from './characters';
import type { Original, Who } from './characters';
import { SOURCE_VELOCITY_SCALE, SOURCE_ACCELERATION_SCALE } from './matchWorld';
import { yowai, shown } from './matchActors';
import type { Fighter, ScriptBox } from './matchTypes';

// Op 0x01 in each grounded reaction: raw velocity and acceleration from its
// age, until `until` or its end.
const slide = (start: number, velocity: number, acceleration = 0) => ({
  start,
  velocity,
  acceleration,
});
export const reactionSlides: Partial<
  Record<Action, ReturnType<typeof slide> & { until?: number }>
> = {
  hit: { ...slide(5, -280), until: 25 }, // 73, PCs 758–760
  hitHeavy: slide(9, -650, 10), // 75, PC 800
  jumpHit: slide(9, -250, 10), // 77, PC 845
  inatuma: slide(42, -650, 10), // 118, PC 1557
  icePunch: slide(42, -650, 10), // 106, PC 1367
  hisoStop: slide(42, -650, 10), // 113, PC 1470
  hitPull: slide(9, 650, -10), // 121, PC 1602
  block: slide(8, -320), // 149, PC 2019
  crouchBlock: slide(8, -320), // 151, PC 2043
  blockHeavy: slide(9, -650, 8), // 154, PC 2081
  crouchBlockHeavy: slide(9, -650, 8), // 156, PC 2113
  blockStop: slide(9, -250, 8), // 159, PC 2154
  crouchBlockStop: slide(9, -250, 8), // 161, PC 2185
  blockRapid: slide(9, -650, 8), // 163, PC 2215
  crouchBlockRapid: slide(9, -650, 8), // 165, PC 2245
  // Unclamped: the beam hit stops at its 25th moving tick, then drifts back in.
  hitRapid: slide(0, -150, 10), // 83, PC 954
};
// The fighter whose reactions `who` plays: an authored fighter's donor
// (authored.ts), else itself. The tables below keyed by the fighter taking a
// hit (the guard slides, launch speeds, reaction power and KO shapes) are
// looked up by it, so an authored fighter follows its donor's. EX_MODE is
// not: an authored fighter has no EX mode (its donor's entry jumps are cut).
export const styleOf = (who: Who): Original =>
  (authoredOf(who)?.donor ?? who) as Original;
// KAY's and ASTROMAN's HISO stop hold 33 ticks (116, 112; PCs 1559, 1499)
// to Ryuko's 36; GIGI's heavy and rapid crouching guards slide at raw −320
// unslowed (160, PC 2251) and −250 (169, PC 2382).
export const OWN_SLIDES: Partial<Record<Original, typeof reactionSlides>> = {
  kay: { hisoStop: slide(39, -650, 10) },
  astroman: { hisoStop: slide(39, -650, 10) },
  gigi: {
    crouchBlockHeavy: slide(9, -320),
    crouchBlockRapid: slide(9, -250, 8),
  },
};
// ANMC P's time stop sit EX (195), which time stop sit (190) jumps to in EX
// mode (PC 2499), spawns SMOKE (365) and slides as his heavy guards do (PCs
// 2566–2567); the hidden super's guard alone reaches it.
export const EX_SLIDES: Partial<Record<Original, typeof reactionSlides>> = {
  anmc: { crouchTimeStopGuard: slide(9, -650, 8) },
};
// Reactions whose op 0x16 enters their air form off the floor.
export const AIR_FORMS: Partial<Record<Action, Action>> = {
  inatuma: 'airInatuma',
  hisoStop: 'airHisoStop',
};
// The freeze reactions, grounded or hung in mid-air: the victim is in the
// stop's grip, no free flight — the wind never drifts one (rules/wind.ts).
export const frozenReactions = new Set<Action>([
  'inatuma',
  'airInatuma',
  'icePunch',
  'airIcePunch',
  'hisoStop',
  'airHisoStop',
]);
// Air reactions without a landing handler play the op 0x01 commands of their
// flattened scripts; land() ends them (0x411810).
export const AIR_REACTIONS: Partial<Record<Action, number>> = {
  airHit: 74, // PCs 774/778: rise at raw 100, then −300/−650, ax 1, gravity 66
  airHitHeavy: 76, // PCs 816/823: the same, then −300/−850 at age 6
  airInatuma: 120, // PC 1579: hangs still, without gravity
  airIcePunch: 107, // PC 1381: as 120
  airHisoStop: 114, // PC 1482: as 120
  airHitRapid: 84, // PCs 979/990: drift at −100, then −400/−830, gravity 80
  airBlock: 153, // PCs 2060/2063: −420, ax −15, gravity 70; vy 0 at age 3
  airBlockHeavy: 158, // PCs 2133/2136: −450 and vy 0 at age 6
  airBlockRapid: 167, // PCs 2263/2266: as 158
  airTimeStopGuard: 172, // PC 2323: falls from rest at gravity 70
};
// Motion starts at the listed action age; landing enters the next action.
export const launchMotion: Partial<
  Record<
    Action,
    {
      tick: number;
      vx: number;
      vy: number;
      gravity: number;
      land: AnimatedAction;
      // Raw horizontal velocity before the launch, with no fall.
      drift?: number;
      // The action a wall enters (op 0x02 slot 4).
      wall?: AnimatedAction;
    }
  >
> = {
  launchUp: { tick: 25, vx: -160, vy: -1700, gravity: 60, land: 'knockdown' },
  // Response 42 (Zoma's DRAGON) → action 96 (PC 1163), landing into 146.
  uppercut: { tick: 5, vx: -200, vy: -1620, gravity: 70, land: 'knockdown' },
  // Response 82 (Kiki's EN3) → action 126, rising straight up (PC 1715).
  liftUp: { tick: 5, vx: 0, vy: -1620, gravity: 70, land: 'knockdown' },
  // Responses 44 and 45 (Kiki's EN3 beam) → actions 99 and 100, hopping in
  // and out from their first tick (PCs 1217, 1240).
  tatumakiIn: { tick: 0, vx: 500, vy: -720, gravity: 90, land: 'knockdown' },
  tatumakiOut: { tick: 0, vx: -500, vy: -720, gravity: 90, land: 'knockdown' },
  // Response 48 (Chung's crouching kick and air fire) → action 104: HISA's
  // flight (PC 1318).
  fireLaunch: { tick: 6, vx: -600, vy: -1220, gravity: 90, land: 'knockdown' },
  // Response 52 (Amiro's Coment chuck and scc) → action 134: thrown straight
  // up after its first display (PC 1825), landing into 146 (PC 1824).
  chuckUp: { tick: 1, vx: -160, vy: -2000, gravity: 80, land: 'knockdown' },
  // Response 37 (Chung's chuck) → action 91: flat out with no fall (PC
  // 1081) until a wall enters 95 (PC 1079), which drops at age 18 (PC 1141).
  flySide: {
    tick: 6,
    vx: -1500,
    vy: -500,
    gravity: 0,
    land: 'knockdown',
    wall: 'flySideWall',
  },
  flySideWall: { tick: 18, vx: 0, vy: 0, gravity: 50, land: 'knockdown' },
  // Response 73 (Yo's GIGA PRESS) → action 140: flat out at its first tick
  // (PC 1907) with no fall until a wall enters 95 (PC 1906).
  chuckYo: {
    tick: 0,
    vx: -1100,
    vy: 0,
    gravity: 0,
    land: 'knockdown',
    wall: 'flySideWall',
  },
  // Response 57 (Chung's EN300) → action 136, the same flight (PC 1862),
  // spinning in 93 until a wall enters 94 (PC 1106), which bounces it back
  // out (PC 1126) into 87.
  twistSide: {
    tick: 6,
    vx: -1500,
    vy: -500,
    gravity: 0,
    land: 'knockdown',
    wall: 'twistWall',
  },
  // Response 38 → action 92, the same flight (PC 1103), whose wall handler
  // (PC 1102) also enters 94.
  twistSideHit: {
    tick: 6,
    vx: -1500,
    vy: -500,
    gravity: 0,
    land: 'knockdown',
    wall: 'twistWall',
  },
  twistWall: { tick: 8, vx: 700, vy: -800, gravity: 60, land: 'knockdown' },
  // Response 61 (Chung's lee) → action 137, floating from its first tick
  // (PC 1871) until its display ends (gonMiss).
  gonMiss: { tick: 0, vx: -330, vy: -430, gravity: 0, land: 'knockdown' },
  // Response 60 (Zoma's DST) → action 109: nine ticks of shaking, then PC
  // 1434 drops it into 146 (PC 1433).
  airStun: { tick: 9, vx: 0, vy: -830, gravity: 80, land: 'knockdown' },
  launchAway: { tick: 6, vx: -600, vy: -1220, gravity: 90, land: 'knockdown' },
  // Response 53 (SAKUYA's K3 Hit New, op 0x14) → action 105: pulled up
  // toward the striker from its first tick (PC 1337), landing into 146 (PC
  // 1341).
  chainPull: { tick: 0, vx: 500, vy: -1520, gravity: 90, land: 'knockdown' },
  // A chuck's response 41 → action 132 (PC 1793), landing into 146 (PC 1792).
  chuckToss: { tick: 6, vx: -600, vy: -1920, gravity: 90, land: 'knockdown' },
  // Crouching kick response 7 selects action 79: a lower pop into knockdown.
  sweep: { tick: 6, vx: -300, vy: -1020, gravity: 90, land: 'knockdown' },
  launchDown: { tick: 9, vx: -500, vy: 2000, gravity: 100, land: 'slamBounce' },
  // Air Drill response 56 → action 135 (PC 1841); its landing branch enters 124.
  drillDown: { tick: 0, vx: -800, vy: 2000, gravity: 100, land: 'slamBounce' },
  slamBounce: { tick: 10, vx: -400, vy: -700, gravity: 70, land: 'bounceDown' },
  // DST response 31 → action 129 (PC 1747); its landing branch at PC 1756.
  dstToss: { tick: 0, vx: -200, vy: -3000, gravity: 90, land: 'tossBounce' },
  tossBounce: { tick: 10, vx: -100, vy: -1000, gravity: 80, land: 'knockdown' },
  // Missile response 32 → action 85 (PC 1002); its landing branch at PC 1011.
  twist: { tick: 0, vx: -500, vy: -1700, gravity: 90, land: 'twistBounce' },
  twistBounce: { tick: 5, vx: -200, vy: -1200, gravity: 90, land: 'knockdown' },
  // Response 43 → action 97 (PC 1186), spinning in 98 until its landing → 146.
  fly: { tick: 6, vx: -100, vy: -2400, gravity: 90, land: 'knockdown' },
  // Response 76 → action 122 in the air: PC 1616 drifts, PC 1628 launches,
  // and its landing handler (slot 1, PC 1627) enters 146.
  rushAirHit: {
    tick: 9,
    vx: -400,
    vy: -830,
    gravity: 80,
    land: 'knockdown',
    drift: -100,
  },
};
// Victim reaction scripts add opcode 0x15 power to themselves and the
// attacker. Most play from the victim's own exported timeline (ownPower),
// where 3-TIMES's, Z-MEGA's, SHIN-Z's, ZAKU's, PAC-HELO's, GOLF's, ASURA's,
// TTRO's, ASTROMAN's, RARIO's and TRAINING's guards add 2, 5 and 3 (3-TIMES's
// PCs 2176, 2209, 2275) for Ryuko's 1, 3 and 2; the rest take these.
const REACTION_POWER: Partial<Record<Action, [number, number]>> = {
  hit: [3, 2],
  hitRapid: [1, 0],
  rushAirHit: [1, 0],
};
for (const action of [
  'hitHeavy',
  'launchUp',
  'launchAway',
  'launchDown',
  'twist',
  'uppercut',
  'fireLaunch',
  'twistSide',
  'inatuma',
  'airInatuma',
  'icePunch',
  'hisoStop',
  'airHisoStop',
] as const)
  REACTION_POWER[action] = [5, 3];
// Action 135 credits only the victim, as does 134 (PC 1818).
REACTION_POWER.drillDown = [5, 0];
REACTION_POWER.chuckUp = [5, 0];
// KAY's Fire HISA (107) gives the attacker 13 (PC 1324); YINAN's, AYA's and
// DoraEmon's HISA Down (158, 154, 146) give it none (PCs 2389, 1775, 2037).
const OWN_REACTION_POWER: Partial<
  Record<Original, Partial<Record<Action, [number, number]>>>
> = {
  kay: { fireLaunch: [5, 13] },
  yinan: { launchDown: [5, 0] },
  aya: { launchDown: [5, 0] },
  dora: { launchDown: [5, 0] },
};
export const reactionPower = (who: Who, action: Action): [number, number] =>
  OWN_REACTION_POWER[styleOf(who)]?.[action] ??
  REACTION_POWER[action] ?? [0, 0];
// DoraEmon's Br. intro's op 0x01 runs, as [ticks, raw vy, gravity] from the
// clip's start: after 開始時 BR's 50-tick display (PC 365), Round 1 (34)
// rises at −50 for 27 ticks (PC 381) after its first 100, stops (PC 393)
// and falls under gravity 50 (PC 398) until he lands (DORA_LANDING).
const DORA_MOTION = [
  [150, 0, 0],
  [27, -50, 0],
  [81, 0, 0],
  [DORA_LANDING - 258, 0, 50],
];
// The win's and draw's timelines when they roll, test or move
// (export_fighter).
export const RESULT_SCRIPTS = Object.fromEntries(
  Object.entries(CHARACTERS).map(([who, data]) => [
    who,
    'resultScripts' in data ? data.resultScripts : {},
  ]),
) as Record<Who, Partial<Record<'win' | 'draw', ObjectKey>>>;
// His fall at `age`, its gravity added before each move.
export const doraFall = (age: number) => {
  for (const [ticks, vy, ay] of DORA_MOTION) {
    if (age < ticks)
      return (
        vy * SOURCE_VELOCITY_SCALE + (age + 1) * ay * SOURCE_ACCELERATION_SCALE
      );
    age -= ticks;
  }
  return 0;
};
// Ryuko's lose action (+0x75a0), which jumps into KO Normal (60).
export const LOSE = 59;
// Ryuko's and LIZARD's HISA Down Down lands into Chuck DOWN DOWN (147, PC
// 1664); every other player's into their Down normal (Zoma's 146, PC 1585),
// which lies 30 ticks less.
export const BOUNCE_DOWN: readonly Original[] = ['ryuko', 'lizard'];
// The KOs that launch straight up and sink without sliding (moveKO).
export const STRAIGHT_KO: readonly Original[] = ['rario', 'training'];
// Ryuko's knockdown, 'DOWN normal', and its get-up, 'Down Get up': Z-MEGA's
// GAISA FINAL ends in his (157) + 5 (PC 4137), at its roll.
export const KNOCKDOWN = 146;
export const GET_UP = 145;
export const HISA = 80;
export const GON_MISS = 137;
// MASA's and 3-TIMES's Down Get up (190, 187) picks its voice by a chain of
// rolls (PCs 2205–2226, 2114–2135); Z-MEGA's and SHIN-Z's (157, 159) roll
// rand % 6 > 2 and > 4 (PCs 1937, 2013) past their hit and guard handlers,
// into RAMDOM GET UP (156, 158), and a box 9869 and 9890 source pixels down
// for their first display (PCs 1938–1940, 2014–2016), 30 ticks either way.
// The box meets the opponent's VS CHARGE body, 9900 down (Ryuko's PC 410),
// which the intro's OP super Charge follows its player with: an opponent in
// front counters the get-up (objectHits). Each runs its first records as it
// is entered (Match.action) and draws its clip, as every path does.
export const GET_UP_ROLLS = new Set(
  (Object.keys(CHARACTERS) as Who[]).filter(
    (who) =>
      exported(twin(who, GET_UP), who) &&
      script(twin(who, GET_UP), who).events.some((e) => e.op === 'random'),
  ),
);
// 'fly side wall hit', which Chuck OGI BALL's wall handler enters (slot 4,
// PC 1885), as Chung's chuck's does (PC 1079).
export const FLY_SIDE_WALL = 95;
// Ryuko's reactions that only some players' moves reach, which each victim
// plays from its own timeline (export_fighter's OWN_TIMELINES): Clothes off
// and its 500 form (101, 103; ZENKA's en300 and en500 grabs), the RARIO
// mushrooms' grow, YARA and 1UP (115–117), Chuck OGI BALL (138), and Chuck
// Zmega and Chuck ShinZ (141, 142), which Z-MEGA's and SHIN-Z's GIGA presses
// apply (op 0x14 responses 74, 75).
const OWN_TIMELINES = new Set([101, 103, 115, 116, 117, 138, 141, 142]);
// The victim's own timeline a response names, if it is one of those.
export const ownTimeline = (who: Who, response: number) =>
  OWN_TIMELINES.has(responsesOf('ryuko')[response])
    ? responsesOf(who)[response] || undefined
    : undefined;
// Victim actions reached through the response table, with their op 0x1a stops
// for the victim and, where they differ, the attacker.
export const RESPONSE_REACTIONS: Record<
  number,
  { action: AnimatedAction; stop: number; attackerStop?: number }
> = {
  73: { action: 'hit', stop: 10 },
  74: { action: 'airHit', stop: 10 },
  75: { action: 'hitHeavy', stop: 15 },
  76: { action: 'airHitHeavy', stop: 15 },
  77: { action: 'jumpHit', stop: 15 },
  // G Suneo's EX D Driver reaches 118 through response 68.
  118: { action: 'inatuma', stop: 15 },
  // DIDO's >HEN300 Hit reaches 'ICE Punch' and its air form through
  // responses 54 and 55; both play as ERUS INATUMA's do (PCs 1355–1367).
  106: { action: 'icePunch', stop: 15 },
  107: { action: 'airIcePunch', stop: 15 },
  // HISO's GUN SHOT reaches 'HISO stop' through response 64, whose op 0x16
  // enters its air form off the floor (PC 1455); both play as ICE Punch's do.
  113: { action: 'hisoStop', stop: 15 },
  114: { action: 'airHisoStop', stop: 15 },
  79: { action: 'sweep', stop: 13 },
  80: { action: 'launchAway', stop: 13 },
  // SAKUYA's K3 Hit New reaches 105 through response 53, with no op 0x1a.
  105: { action: 'chainPull', stop: 0 },
  96: { action: 'uppercut', stop: 13 },
  // Kiki's ranbu reaches 'DRAGON Fireball' through response 63, which plays
  // as 96 does, and her EN3 'DRAGON Yinan' through 82.
  125: { action: 'uppercut', stop: 13 },
  126: { action: 'liftUp', stop: 13 },
  // Its beam reaches 99 and 100 through responses 44 and 45, with no op 0x1a.
  99: { action: 'tatumakiIn', stop: 0 },
  100: { action: 'tatumakiOut', stop: 0 },
  // Chung's crouching kick and air fire reach 104 through response 48, his
  // chuck 91 through 37, his EN300 136 through 57 and his lee 137 through 61;
  // the last two have no op 0x1a.
  104: { action: 'fireLaunch', stop: 13 },
  91: { action: 'flySide', stop: 13 },
  136: { action: 'twistSide', stop: 0 },
  137: { action: 'gonMiss', stop: 0 },
  // Amiro's Coment chuck and scc reach 134 through response 52 (op 0x14).
  134: { action: 'chuckUp', stop: 0 },
  // Giant's BASE BALL MISS ATT reaches 92 through response 38, which flies as
  // 136 does with 91's stops (PC 1096), its first three displays' body boxes
  // not pushing (kind 2, PC 1097) where 136's do (PC 1857).
  92: { action: 'twistSideHit', stop: 13 },
  // His chuck reaches 133 through response 49 and his counter hit 143
  // through 81 (op 0x14), neither with an op 0x1a.
  133: { action: 'musicAttack', stop: 0 },
  143: { action: 'vanish', stop: 0 },
  // Yo's GIGA PRESS reaches 140 through response 73 (op 0x14), with no op
  // 0x1a.
  140: { action: 'chuckYo', stop: 0 },
  // Ryuko's DST missiles (218), Zoma's hatchets and Shin Spark reach it
  // through response 32 (PC 1000: 13 stop ticks).
  85: { action: 'twist', stop: 13 },
  108: { action: 'stun', stop: 0 },
  109: { action: 'airStun', stop: 0 },
  // PC 932: ten ticks for the victim, 33 for the attacker.
  81: { action: 'launchUp', stop: 10, attackerStop: 33 },
  83: { action: 'hitRapid', stop: 0 },
  84: { action: 'airHitRapid', stop: 0 },
  88: { action: 'shock', stop: 0 },
  97: { action: 'fly', stop: 13 },
  121: { action: 'hitPull', stop: 15 },
  123: { action: 'launchDown', stop: 15 },
  135: { action: 'drillDown', stop: 0 },
  149: { action: 'block', stop: 10 },
  151: { action: 'crouchBlock', stop: 10 },
  153: { action: 'airBlock', stop: 10 },
  159: { action: 'blockStop', stop: 10 },
  161: { action: 'crouchBlockStop', stop: 10 },
  // FBB and FBH jump to 83 and 80; FBH first adds 10 power to the attacker.
  // FB (110) does too (PC 1442), then enters 75 on the ground (PC 1444) or 76
  // in the air (PC 1443): the EX ball's response 50.
  110: { action: 'hitHeavy', stop: 15 },
  111: { action: 'hitRapid', stop: 0 },
  112: { action: 'launchAway', stop: 13 },
  122: { action: 'rushAirHit', stop: 0 },
  128: { action: 'superHeld', stop: 0 },
  129: { action: 'dstToss', stop: 0 },
  132: { action: 'chuckToss', stop: 0 },
  154: { action: 'blockHeavy', stop: 10 },
  156: { action: 'crouchBlockHeavy', stop: 10 },
  158: { action: 'airBlockHeavy', stop: 10 },
  163: { action: 'blockRapid', stop: 0 },
  165: { action: 'crouchBlockRapid', stop: 0 },
  167: { action: 'airBlockRapid', stop: 0 },
  // The hidden super's 'time stop' guards have no op 0x1a and no slide.
  168: { action: 'timeStopGuard', stop: 0 },
  170: { action: 'crouchTimeStopGuard', stop: 0 },
  172: { action: 'airTimeStopGuard', stop: 0 },
};
// Op 0x15 in FB (PC 1442) and FBH (PC 1448) credits the striker.
export const STRIKER_POWER: Partial<Record<number, number>> = {
  110: 10,
  112: 10,
};
// FB, FBB and FBH, which Ryuko's and most players' jump to hit heavy, BEAM
// Stand and HISA (PCs 1444, 1446, 1449). Giant's, KAY's, SAKUYA's, ALEX's,
// HISO's, ERUS's, GON's, KATE's, REMU's, GIGI's, SWW's, YINAN's and AYA's
// copy those records instead, with their own smoke, sounds, rolls, displays
// and power, as their UNCOUNTER DOWN and Air Fire copy DOWN and J Att
// (aliases): the reaction plays the copy (export_fighter's `copies`).
export const FB = 110;
const FIRE = new Set([FB, 111, 112]);
export const AIR_HIT_HEAVY = 76;
// Each jump hit (J atttack, 77) counts in variable 5 (PC 831), which its
// last record clears as it runs out (PC 849).
export const JUMP_HIT = 77;
// DRAGON Fireball (125), which plays as the uppercut (96): FENG's, G
// Suneo's, Yo's, YINAN's and AYA's, which draw or cry otherwise, are copies
// (export_fighter).
const DRAGON_FIREBALL = 125;
export const copyOf = (who: Who, own: number) => {
  const victim = twinOf(who, own) ?? 0;
  return exported(own, who) &&
    (FIRE.has(victim) ||
      victim === DRAGON_FIREBALL ||
      own !== twin(who, victim))
    ? own
    : undefined;
};
// An exported reaction's or copy's op 0x15s before its first display, which
// run as it is entered: YINAN's FB credits HISA's 13 after its 10 (PC
// 2068), KAY's FBH only HISA's 3 (PC 1408). GON MISS's come after (gonMiss).
export const ownPower = (key: ObjectKey, who: Who) =>
  script(key, who).events.reduce<[number, number]>(
    ([self, other], e) =>
      e.op === 'power' && !e.t
        ? [self + e.selfPower, other + e.otherPower]
        : [self, other],
    [0, 0],
  );
// The life those t=0 op 0x15s give (or, below 0, take) the victim: RARIO's
// grow 31, YARA −29 and 1UP 50 (Ryuko's 115–117).
export const ownLife = (key: ObjectKey, who: Who) =>
  script(key, who).events.reduce(
    (life, e) => (e.op === 'power' && !e.t ? life + e.selfLife : life),
    0,
  );
// 0x40f010: a guard takes the striker's chip percentage (+0x7ca5, 0x40f6be)
// only from a box of kind bit 2. A hit loses the striker's decay (+0x7ca8)
// percent per hit the victim has taken (+0xdf01, 0x40f795), then scales by
// the struck body box's percentage `taken`.
export function boxDamage(
  box: ScriptBox,
  taken: number,
  blocked: boolean,
  striker: Who,
  struck: number,
) {
  const { damage } = box;
  const { chip, decay } = CHARACTERS[striker];
  if (blocked)
    return damage && box.kind & 4
      ? Math.max(1, Math.trunc((damage * chip) / 100))
      : 0;
  if (!damage) return 0;
  const decayed = Math.max(
    1,
    damage - Math.trunc((damage * decay * struck) / 100),
  );
  return Math.max(1, Math.trunc((decayed * taken) / 100));
}
// Op 0x17 lists six responses: standing, crouching and airborne, then the
// same three guarding. This picks the victim's: airborne above the floor
// (+0x58, 0x40f4a5), where the hit test, before the motion pass, finds it.
export const responseSlot = (
  target: Fighter,
  guarding: boolean,
  crouching: boolean,
) => (guarding ? 3 : 0) + (target.y < 0 ? 2 : crouching ? 1 : 0);
// 0x40f010: a box from `origin` hits the first of the target's body boxes it
// overlaps on both axes, each mirrored by its owner's facing. 0x40eab0 puts
// the contact at the centre of that overlap.
export function struck(
  origin: { x: number; y: number },
  facing: number,
  box: ScriptBox,
  target: Fighter,
  // Authored (HPA-1009): the target's body boxes, which his drawing's by
  // default (a caught attacker has others for the riposte, rules/memory.ts).
  bodies = hurtboxes(shown(target), target.age, target.who, yowai(target)),
) {
  const x = origin.x + facing * box.x * 1.5;
  const y = origin.y + box.y * 1.5;
  const mid = (a: number, r: number, b: number, s: number) =>
    (Math.min(a + r, b + s) + Math.max(a - r, b - s)) / 2;
  if (target.bare) return;
  for (const body of bodies) {
    const bx = target.x + target.facing * body.x * 1.5;
    const by = target.y + body.y * 1.5;
    if (
      Math.abs(x - bx) < (box.w + body.w) * 1.5 &&
      Math.abs(y - by) < (box.h + body.h) * 1.5
    )
      return {
        taken: body.taken,
        x: mid(x, box.w * 1.5, bx, body.w * 1.5),
        y: mid(y, box.h * 1.5, by, body.h * 1.5),
        // Its centre in whole source pixels (0x40f1c8–0x40f21b).
        centre: {
          x: (Math.floor(target.x / 1.5) + target.facing * body.x) * 1.5,
          y: (Math.floor(target.y / 1.5) + body.y) * 1.5,
        },
      };
  }
}
// Ops 0x07 and 0x14 mark the player they hold or toss reeling and held
// (+0x15e & ~5 | 0xa, 0x413020 and 0x41314a).
// The twins whose op 0x01 flies at another raw vx: every HISA Down but
// Ryuko's, Zoma's, YINAN's (158, PC 2398), AYA's (154, PC 1784) and
// DoraEmon's (146, PC 2045) at −800 (Kiki's, Chung's,
// Amiro's, ANMC P's, Giant's, G Suneo's, Yo's, SIN's, LIZARD's, KAY's,
// DIDO's, SAKUYA's, ALEX's, SOU's and
// HISO's 124, 127, 128, 125, 130, 135, 126, 128, 126, 128, 129, 143, 132, 133
// and 131, PCs 1522, 1582, 1883, 1631, 1799, 1756, 1582, 1638, 1623, 1795,
// 1818, 1938, 1848, 1725 and 1814; ZENKA's 144, PC 1880; Z-MEGA's 135,
// PC 1624; ALPHA's 161, PC 2332; SHIN-Z's 137, PC 1702; ZAKU's 137, PC
// 1536; PAC-HELO's 137, PC 1582; GOLF's 109, PC 1272; ASURA's 109, PC
// 1283; TTRO's 124, PC 1494; ASTROMAN's 122, PC 1676; RARIO's 116, PC
// 1337), Amiro's
// Tatumaki >> (105) at −300 (PC 1398) and YINAN's and AYA's Chuck DOWN (170,
// 166) at −1000 (PCs 2593, 1965).
export const LAUNCH_VX: Partial<
  Record<Original, Partial<Record<Action, number>>>
> = {
  kiki: { launchDown: -800 },
  chung: { launchDown: -800 },
  amiro: { launchDown: -800, tatumakiOut: -300 },
  anmc: { launchDown: -800 },
  giant: { launchDown: -800 },
  suneo: { launchDown: -800 },
  yo: { launchDown: -800 },
  sin: { launchDown: -800 },
  lizard: { launchDown: -800 },
  kay: { launchDown: -800 },
  dido: { launchDown: -800 },
  sakuya: { launchDown: -800 },
  alex: { launchDown: -800 },
  sou: { launchDown: -800 },
  hiso: { launchDown: -800 },
  erus: { launchDown: -800 },
  feng: { launchDown: -800 },
  sean: { launchDown: -800 },
  gon: { launchDown: -800 },
  kate: { launchDown: -800 },
  remu: { launchDown: -800 },
  rear: { launchDown: -800 },
  gigi: { launchDown: -800 },
  sww: { launchDown: -800 },
  ogi: { launchDown: -800 },
  ziro: { launchDown: -800 },
  masa: { launchDown: -800 },
  times: { launchDown: -800 },
  zenka: { launchDown: -800 },
  zmega: { launchDown: -800 },
  alpha: { launchDown: -800 },
  shinz: { launchDown: -800 },
  zaku: { launchDown: -800 },
  pachelo: { launchDown: -800 },
  golf: { launchDown: -800 },
  asura: { launchDown: -800 },
  ttro: { launchDown: -800 },
  astroman: { launchDown: -800 },
  rario: { launchDown: -800 },
  training: { launchDown: -800 },
  yinan: { drillDown: -1000 },
  aya: { drillDown: -1000 },
};
// The darkening's variable: 14, or MASA's, 3-TIMES's, ZENKA's, ALPHA's,
// ZAKU's and PAC-HELO's 13, which their Black (75, 75, 54, 59, 55, 55) tests
// (PCs 664, 669; 573, 578; 602, 607; 816, 821; 463, 468; 471, 476) and
// clears (PCs 670, 579, 608, 822, 469, 477) as Ryuko's does 14 (PCs
// 428–434). An authored fighter's Black is its donor's (styleOf).
export const darkening = (who: Original) =>
  who === 'masa' ||
  who === 'times' ||
  who === 'zenka' ||
  who === 'alpha' ||
  who === 'zaku' ||
  who === 'pachelo'
    ? 13
    : 14;
// Reactions whose script rolls op 0x20 on entry (PCs 794, 819, 909, 957, 982,
// 1159, 1215, 1238, 1403, 1425, 1619, 1711, 1787): 75, 76, 80, 96, 99, 100,
// 126 and 132 only skip a sound, while 83, 84, 108, 109 and 122 swap their
// first three poses. Ryuko's jump hit (77) has none, but Zoma's and Kiki's
// (78, PC 784) roll which displays play, Amiro's knockdown (84, PC 990)
// and ANMC P's Chuck Twis (131, PC 1719, his DST toss) whether to skip
// their sounds, as ASURA's KO NORMAL (46, PC 416) picks its voice.
const ROLLED: Partial<Record<Action, number>> = {
  down: 60,
  sweep: 79,
  uppercut: 96,
  liftUp: 126,
  tatumakiIn: 99,
  tatumakiOut: 100,
  stun: 108,
  airStun: 109,
  hitHeavy: 75,
  airHitHeavy: 76,
  launchAway: 80,
  chainPull: 105,
  chuckToss: 132,
  hitRapid: 83,
  airHitRapid: 84,
  rushAirHit: 122,
  jumpHit: 77,
  flySide: 91,
  dstToss: 129,
  // KAY's Pull Back (126) and YO's and SIN's TWIS SIDE FLY (95, 96) roll
  // rand % 3 > 1 past their sounds (PCs 1735, 1072, 1116).
  hitPull: 121,
  twistSideHit: 92,
};
// Each player's twins that roll in its own records: Zoma's chuck toss (133)
// and Kiki's rises (97, 127) don't.
const ROLLS = Object.fromEntries(
  (Object.keys(CHARACTERS) as Who[]).map((who) => [
    who,
    Object.fromEntries(
      Object.entries(ROLLED)
        .map(([action, index]) => [action, twin(who, index)] as const)
        .filter(([, index]) =>
          script(index, who).events.some((e) => e.op === 'random'),
        ),
    ),
  ]),
) as Record<Who, Partial<Record<Action, number>>>;
export const rolls = (who: Who) => ROLLS[who];
// The KO downs (62) that roll play from their timelines, as results do:
// ZIRO's (70) slides back at raw −200 for ten ticks (PCs 822–824), rolls
// its voice (PC 828) and Random lose (75, PC 834); otherwise it runs on
// into ko DOWN2 (71), which stops both players 13 ticks (PC 858), bursts
// and launches at raw 200/−2400 (PC 867) into ko down 2 fly (72), landing
// into ko DOWN3 (73, slot 1, PC 871), which slides at 200 for 10 (PC 890)
// and lies. ponytail: Random lose stands until struck, arming its box and
// clash handler (75 + 20) only at age 758 (PCs 909–914); the round ends
// first (resultReady), so neither runs.
export const KO_DOWN = 62;
export const KO_TIMELINES = new Set(
  (Object.keys(CHARACTERS) as Who[]).filter((who) =>
    script(twin(who, KO_DOWN), who).events.some((e) => e.op === 'random'),
  ),
);
// ZAKU's and PAC-HELO's KO downs (61) play from their timelines too, as
// their tests of variable 11 (PCs 535, 545), which their story rounds set
// (Round BR 2, PCs 342, 344), take KO Down BR (62): at 2 at once, at 1 once
// the 2000-tick pose has run (62 + 10). It lies 500 ticks, then, unless the
// round is over (PC 559), spawns KO BR HP (63, PC 560), which gains 2 life
// 101 times (PCs 565–566), and stands into neutral (PC 563).
export const KO_SCRIPTS = new Set(
  (Object.keys(CHARACTERS) as Who[]).filter((who) =>
    script(twin(who, KO_DOWN), who).events.some(
      (e) => e.op === 'test' && e.selector >> 6 === 1,
    ),
  ),
);
// Each victim action's source number (Ryuko's), for the guard reactions.
export const REACTION_INDEX = new Map(
  Object.entries(RESPONSE_REACTIONS).map(([index, { action }]) => [
    action as Action,
    Number(index),
  ]),
);
// 0x40f010 skips a player victim by the box's kind (0x40f12d–0x40f18e): 0x10
// one on the ground, 0x20 one in the air, 8 one in a guard reaction (+0x15e &
// 0xc is 0xc) and 0x80 one reeling or held (8). Free and attacking fighters (0
// and 4) meet every box. Ryuko's strikes carry none of these bits; Musashi's
// grab (0x2a) and its super-cancel version (0x18) and the grabs (0xa8, 8) do.
// Otherwise only body boxes protect: a lying fighter's sits below the floor, a
// getting-up or held one has none.
// Authored (HPA-1009): 0x200 passes over a crouching fighter on the ground
// (`crouching`, as the response slot reads it), DELTA's CRASH INTRUDE first
// pass, which a duck avoids whatever the height of his crouching boxes.
export function skips(box: ScriptBox, target: Fighter, crouching: boolean) {
  const airborne = target.y < 0 || target.vy !== 0;
  if (box.kind & (airborne ? 0x20 : 0x10)) return true;
  if (box.kind & 0x200 && crouching && !airborne) return true;
  const bits = target.reaction & 0xc;
  return (box.kind & 8 && bits === 0xc) || (box.kind & 0x80 && bits === 8);
}
// For the authored practice partners: when a move's first box opens, and the
// farthest centre distance at which it meets an idle `victim` facing it.
export function firstStrike(who: Who, index: number, victim: Who) {
  const box = script(index, who).events.find((e) => e.op === 'box' && e.w);
  if (box?.op !== 'box') throw new Error(`Source action ${index} has no box`);
  const [body] = hurtboxes('idle', 0, victim);
  return { from: box.t, reach: (box.x + box.w + body.w + body.x) * 1.5 };
}
// Authored (HPA-973): 突進's cast (338, 339) and the branches its handlers
// reach (340–342, landing 270 excluded) share one guard on the match clock:
// strike and grab contacts skip him for 100 ticks from the cast.
export const DORA_PIERCE = new Set([338, 339, 340, 341, 342]);
export const DORA_PIERCE_TICKS = 100;
export const blocks = new Set<Action>([
  'block',
  'blockHeavy',
  'crouchBlock',
  'crouchBlockHeavy',
  'airBlock',
  'airBlockHeavy',
  'blockRapid',
  'crouchBlockRapid',
  'airBlockRapid',
  'blockStop',
  'crouchBlockStop',
  'timeStopGuard',
  'crouchTimeStopGuard',
  'airTimeStopGuard',
]);
export const guards = new Set<Action>([
  'guard',
  'crouchGuard',
  'airGuard',
  ...blocks,
]);
// The KGT's responses flagged as hits (0x438694 bit 0).
export const HIT_RESPONSES = new Set(ui.hits);
// What the free state enters through the neutral handler (0x410dc0, actions
// 1–7 and 18–27) once a script ends in op 0x00, plus the authored guard poses.
// The fall is left out: air attacks, air dashes and supers reach it through
// op 0x0a, which keeps the bits, so only an air reaction's end clears them.
export const neutralActions = new Set<Action>([
  'idle',
  'walk',
  'backwalk',
  'turn',
  'crouchTurn',
  'crouch',
  'crouchEnter',
  'stand',
  'takeoff',
  'guard',
  'crouchGuard',
  'airGuard',
]);
export const reactions = new Set<Action>([
  'hit',
  'hitHeavy',
  'airHit',
  'airHitHeavy',
  'hitRapid',
  'airHitRapid',
  ...(Object.keys(launchMotion) as Action[]),
  'jumpHit',
  'inatuma',
  'airInatuma',
  'icePunch',
  'airIcePunch',
  'hisoStop',
  'airHisoStop',
  'hitPull',
  'shock',
  'stun',
  ...blocks,
]);
// Each fighter's own response timelines (Ryuko's 101, 103, 115–117, 138,
// 141, 142), by its own action numbers: KATE's YARA is 119, not 116.
const ryukoResponses = responsesOf('ryuko');
const ownReactionActions = new Map<Who, Set<number>>(
  (Object.keys(CHARACTERS) as Who[]).map((who) => [
    who,
    new Set(
      responsesOf(who).filter((_, response) =>
        OWN_TIMELINES.has(ryukoResponses[response]),
      ),
    ),
  ]),
);
// Authored (HPA-767): a negative op 0x15 inside a victim reaction is the
// striker's damage, not the victim's own transfer — YARA's 29, Clothes off's
// 260, a reaction copy's take. It runs the outgoing route, so an enemy's
// take on the player never scales with Player HP.
export const reactionTake = (f: Fighter) =>
  Boolean(f.copy) ||
  (f.action === 'script'
    ? (ownReactionActions
        .get(f.who)
        ?.has(Number(String(f.branch).split('+')[0])) ?? false)
    : reactions.has(f.action) || blocks.has(f.action));
