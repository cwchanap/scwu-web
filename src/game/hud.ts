import type Phaser from 'phaser';
import { fromAuthored } from './authored';
import { perStockOf } from './characters';
import type { Original, Who } from './characters';
import { LIFE, ROUNDS_TO_WIN } from './matchWorld';
import type { Match } from './match';
import { readout, windShown } from './rules';
import type { Pip, Readout, ShardState, ShardView } from './rules';
import ui from './generated/ui.json';

// A KGT lettering: displays (image, ticks, top-left dx/dy in the 640 × 480
// screen, op 0x23 blit mode and mode 4's fade) with the sounds just before
// each, the wait the round manager counts for it, the display a jump back
// repeats from, and the z an object KGT 13 spawns has.
type Lettering = {
  wait: number;
  loop?: number;
  z?: number;
  frames: {
    pc: number;
    image: number;
    duration: number;
    dx: number;
    dy: number;
    mode: number;
    fade?: number;
    tint?: [number, number, number];
    sounds?: number[];
  }[];
};
const { ko, calls } = ui as unknown as {
  ko: Lettering;
  calls: {
    start: number;
    opening: Record<Opening, number>;
    rounds: Lettering[];
    results: Record<'win' | 'perfect' | 'draw', number>;
    story: Record<'win' | 'lose', Lettering>;
    vs: Record<'first' | 'later' | 'brief' | 'team', Lettering[]>;
  } & Record<'logo' | 'fight' | 'transition', Lettering>;
};
export const KO_TICKS = ko.frames.reduce(
  (total, frame) => total + frame.duration,
  0,
);
// Leave the winner visible after the original lettering finishes.
export const ROUND_END_TICKS = KO_TICKS + 100;
// The round manager (0x408c24–0x408e41): round setup spawns the round-start
// animation (KGT 13) and counts its header's 350 ticks, then the round
// lettering (15, 'DRESS 1') and its 280, then the fight lettering (25, 'SHOW
// TIME') with round phase 1, when commands, the CPU and the timer start.
export const DRESS_TICK = calls.start + 1;
export const FIGHT_TICK = DRESS_TICK + calls.rounds[0].wait;

// Counted from the KO lettering's spawn, the result states (0x409444–
// 0x4095e8) wait out KO (26) and 1P/2P WIN (30, 31), then at full life spawn
// PERFECT (27) and wait it out the tick after; a draw or double KO waits out
// DRAW or DOUBLE KO (32, 33). The tick after, state 900 (0x4096c0) spawns the
// transition (KGT 14), and when its wait runs out state 902 returns to round
// setup (state 100) for the next tick, or ends the match.
export function roundEndTick(winner: Match['winner'], perfect: boolean) {
  const { win, perfect: bonus, draw } = calls.results;
  if (winner === 'draw') return draw + 1;
  return ko.wait + win + (perfect ? bonus + 1 : 0) + 1;
}
export const NEXT_ROUND_TICKS = calls.transition.wait + 1;
// A win's 1P or 2P WIN spawns as KO's wait runs out, and PERFECT as WIN's.
export const WIN_TICK = ko.wait;
export const PERFECT_TICK = WIN_TICK + calls.results.win;

// A story's result states (410, 420, 430; 0x4091fc–0x40933d) wait out YOU
// WIN, YOU LOSE or DRAW (28, 29, 32) alone.
export function storyEndTick(winner: Match['winner']) {
  if (winner === 'draw') return calls.results.draw + 1;
  return calls.story[winner === 'player' ? 'win' : 'lose'].wait + 1;
}

// A story step without ROUND n (letterings bit 0) leaves state 111 the tick
// after KGT 13's wait, and without FIGHT (bit 1) state 112 the tick after
// that (0x408d4b, 0x408dde).
export const storyFightTick = (letterings: number) =>
  DRESS_TICK +
  (letterings & 1 ? calls.rounds[0].wait : 1) +
  (letterings & 2 ? 0 : 1);

function letteringFrame({ frames, loop }: Lettering, age: number) {
  if (age < 0) return;
  for (let i = 0; i < frames.length; i++) {
    if (age < frames[i].duration) return frames[i];
    age -= frames[i].duration;
    if (i === frames.length - 1 && loop !== undefined) i = loop - 1;
  }
}
export const koFrame = (age: number) => letteringFrame(ko, age);

// The letterings a match shows, by age: KGT 13's by its tests of the
// globals (PCs 71–74), at global 10 = 10 demo black from + 7, at global 3 =
// 0 the round-start logo wipe (115), and otherwise its VS splash in round 1,
// or every round at 3 above 99 (VS multi), and demo black after; the
// round's 'DRESS' and 'SHOW TIME', which a story step shows by its letterings' bits 0 and 1
// (0x408d4b, 0x408dde); then every result's KO lettering (26, or 32 and 33,
// which jump to it), a story's YOU WIN or YOU LOSE (28, 29) in its place,
// and after it 14's logo wipe back in (116), or VS multi's VS L and VS R
// sliding in (120, 121), the last round's too. A match lasts at most five
// rounds. Each shows its first display on its first step, the tick after
// its spawn (0x4068e0 only sets it up): KGT 13's and 14's objects the tick
// after 13's or 14's own first step spawns them.
type Opening = 'brief' | 'logo' | 'first' | 'later';
// Authored: a B.R. route uses demo black where the source would show its VS
// splash, whatever the demo leaves in global 10.
const openingPath = ({ globals, round, br }: Match): Opening => {
  if (globals[10] === 10) return 'brief';
  if (!globals[3]) return 'logo';
  if (round !== 1 && globals[3] <= 99) return 'later';
  return br ? 'brief' : 'first';
};
const opening = (match: Match) => {
  const path = openingPath(match);
  return path === 'logo' ? [calls.logo] : calls.vs[path];
};
const result = ({ battle, winner }: Match) =>
  battle && winner !== 'draw'
    ? calls.story[winner === 'player' ? 'win' : 'lose']
    : ko;
function letterings(match: Match): [Lettering, number][] {
  const shown: [Lettering, number][] = [];
  const bits = match.battle?.letterings ?? 3;
  if (match.calls) {
    shown.push(
      ...opening(match).map((lettering): [Lettering, number] => [
        lettering,
        match.roundTicks - 2,
      ]),
    );
    if (bits & 1)
      shown.push([
        calls.rounds[match.round - 1],
        match.roundTicks - DRESS_TICK - 1,
      ]);
    if (bits & 2)
      shown.push([calls.fight, match.roundTicks - match.fightTick - 1]);
  }
  if (match.winner) shown.push([result(match), match.endingTicks - 1]);
  if (match.winner && match.calls)
    for (const lettering of match.teams ? calls.vs.team : [calls.transition])
      shown.push([lettering, match.endingTicks - match.roundEnd - 2]);
  return shown;
}

// The ticks a KGT object shows its displays before op 0x05, or the next
// action's op 0x00, deletes it; one that loops runs on.
const life = ({ frames, loop }: Lettering) =>
  loop === undefined
    ? frames.reduce((total, frame) => total + frame.duration, 0)
    : Infinity;
// Each lettering's life and priority: KGT 13's own on its path, with what
// its first step spawns (match.ts holds their slots), the round's DRESS n
// and SHOW TIME, and the result's.
export const openingLife = (match: Match) => calls.opening[openingPath(match)];
export const openingObjects = (match: Match) =>
  opening(match).map((lettering) => ({
    z: lettering.z!,
    life: life(lettering),
  }));
export const dressLife = (round: number) => life(calls.rounds[round - 1]);
export const FIGHT_LIFE = life(calls.fight);
export const resultLife = (match: Match) => life(result(match));

// The KGT sounds of the lettering displays starting at this tick.
export function letteringSounds(match: Match) {
  return letterings(match).flatMap(([{ frames }, age]) => {
    for (const frame of frames) {
      if (age === 0) return frame.sounds ?? [];
      age -= frame.duration;
    }
    return [];
  });
}

// Object types 10 and 11 (0x40ddb6, 0x40dde6) draw life × 254 pixels of the
// bar over the full life, truncated: 1P's keeps the texture's right-hand
// columns, 2P's its left-hand ones, so each drains toward the centre.
export function healthCrop(hp: number, right: boolean, life = LIFE) {
  const width = Math.floor((254 * Math.max(0, Math.min(life, hp))) / life);
  return { x: right ? 0 : 254 - width, width };
}

// Object types 20/21 (0x40de1b/0x40de44) draw power × 126 pixels of the bar
// over the power per stock (+0xdf21). Both keep the texture's right-hand
// columns; 2P shows them mirrored.
export function gaugeCrop(power: number, perStock = 100) {
  const width = Math.floor((126 * Math.max(0, power)) / perStock);
  return { x: 126 - width, width };
}

// KGT actions 69/70: image 31 for 50 ticks, then shimmer frames 32–38.
export function gaugeImage(tick: number) {
  const time = tick % 85;
  return time < 50 ? 31 : 32 + Math.floor((time - 50) / 5);
}

// Action 70's HUD face: image 2001, or in EX mode 2002, 2001, 2000 and 2001
// for 40 ticks each (PCs 712–730), as Chung's 73 (PCs 675–692), Amiro's 75
// (PCs 786–803), ANMC P's 72 (PCs 717–735), Giant's 74 (PCs 690–707),
// KAY's 73 (PCs 727–745), SOU's 79 (PCs 792–806), ERUS's 77 (PCs
// 757–773), GIGI's 72 in his Change form (PCs 730–746) and SWW's 72 (PCs
// 690–705); G Suneo's 81 shows
// 2006 for 2001's turns (PCs 845–863), as SIN's 73 (PCs 756–774), SAKUYA's
// 87 (PCs 847–861), ALEX's 75 (PCs 737–750), OS FENG's 85 (PCs 884–901),
// GON's 82 (PCs 884–897) and ZIRO's 87 do (PCs 999–1008). Zoma's and Kiki's action 71 shows 2001 (PCs 677,
// 666), Yo's and LIZARD's 73 (PCs 728, 764), DIDO's 76 (PC 817), HISO's
// KATE's and REMU's 76 (PCs 736, 754, 792), SEAN's and REAR's 75 (PCs
// 756, 726), OGI's 77 (PC 789), ZIRO's 87 (PC 994), MASA's 117 (PC
// 1056), 3-TIMES's 114 (PC 953), ZENKA's 92 (PC 934), Z-MEGA's 82 (PC
// 767), ALPHA's 108 (PC 1333), SHIN-Z's 84 (PC 846), ZAKU's 72 (PC 645),
// PAC-HELO's 72 (PC 652), GOLF's 56 (PC 511), ASURA's 56 (PC 511), TTRO's
// 71 (PC 674), ASTROMAN's 69 (PC 769), AYA's 100 (PC 747), DoraEmon's 95
// (PC 1085), RARIO's 63 (PC 584) and TRAINING's 44 (PC 472). YINAN's 104
// shows 2001, or in EX
// mode 2002, 2007, 2008 and 2007 for 40 ticks each (PCs 1240–1256).
export const faceImage = (face: number, who?: Who) => {
  const side =
    who === 'suneo' ||
    who === 'sin' ||
    who === 'sakuya' ||
    who === 'alex' ||
    who === 'feng' ||
    who === 'gon' ||
    who === 'ziro'
      ? 2006
      : 2001;
  const cycle =
    who === 'yinan' ? [2002, 2007, 2008, 2007] : [2002, side, 2000, side];
  return face < 0 ? 2001 : cycle[Math.floor(face / 40) % 4];
};
// The *NAME action's image: Ryuko's 66 shows 464 (PC 675), Zoma's 64 340
// (PC 637), Kiki's 65 217 (PC 627), Chung's 65 375 (PC 635), Amiro's 67
// 427 (PC 746), ANMC P's 69 183 (PC 682), Giant's 68 349 (PC 652), G
// Suneo's 76 601 (PC 808), Yo's 66 390 (PC 688), SIN's 70 368 (PC 721),
// LIZARD's 69 217 (PC 727), KAY's 66 464 (PC 688), DIDO's 69 258 (PC 777),
// SAKUYA's 79 445 (PC 805), ALEX's 68 362 (PC 694), SOU's 71 329 (PC 748),
// HISO's 66 445 (PC 693), ERUS's 68 366 (PC 714), OS FENG's 76 449
// (PC 843), SEAN's 67 247 (PC 715), GON's 76 654 (PC 842), KATE's 66 276
// (PC 711), REMU's 69 428 (PC 752), REAR's 67 387 (PC 685), GIGI's 68
// 328 (PC 694), SWW's 65 399 (PC 649), OGI's 70 648 (PC 749), ZIRO's 79
// 478 (PC 952), MASA's 106 139 (PC 1012), 3-TIMES's 105 139 (PC 913),
// ZENKA's 85 333 (PC 891), Z-MEGA's 74 322 (PC 723), ALPHA's 99 576
// (PC 1289), SHIN-Z's 75 323 (PC 787), ZAKU's 68 139 (PC 609),
// PAC-HELO's 68 149 (PC 617), GOLF's 52 155 (PC 475), ASURA's 52 137
// (PC 479) and TTRO's 66 170 (PC 636); ASTROMAN, with no *NAME, shows VS
// NAME's (56) 170 (PC 610). YINAN's 99 and AYA's 93 show 349 (PCs 1197,
// 705), DoraEmon's 83 his authored 247 and RARIO's 58 235 (PC 546).
// TRAINING has no *NAME, and his VS NAME (33) shows 235, a blank image (PC
// 356), so he shows none.
const ORIGINAL_NAMES: Record<Original, number | null> = {
  ryuko: 464,
  zoma: 340,
  kiki: 217,
  chung: 375,
  amiro: 427,
  anmc: 183,
  giant: 349,
  suneo: 601,
  yo: 390,
  sin: 368,
  lizard: 217,
  kay: 464,
  dido: 258,
  sakuya: 445,
  alex: 362,
  sou: 329,
  hiso: 445,
  erus: 366,
  feng: 449,
  sean: 247,
  gon: 654,
  kate: 276,
  remu: 428,
  rear: 387,
  gigi: 328,
  sww: 399,
  ogi: 648,
  ziro: 478,
  masa: 139,
  times: 139,
  zenka: 333,
  zmega: 322,
  alpha: 576,
  shinz: 323,
  zaku: 139,
  pachelo: 149,
  golf: 155,
  asura: 137,
  ttro: 170,
  astroman: 170,
  yinan: 349,
  aya: 349,
  dora: 247,
  rario: 235,
  training: null,
};
// An authored fighter's lettering takes its donor's *NAME image (the export
// finds it in the donor's select programs, authored.ts nameImage).
const NAMES: Record<Who, number | null> = {
  ...ORIGINAL_NAMES,
  ...fromAuthored((settings) => settings.nameImage),
};

// The stock count picks its digits from the word at 0x445202 + stock × 2
// (0x40a30b): KGT actions 45–51, images 17–23, EMPTY and 100–600. Stocks 7–10
// have no source art: HPA-971's authored digits ride in the boot pack as
// en-7 … en-10 (published as en/7.png … en/10.png for the DOM), centred on
// the same anchors.
const STOCK_OFFSETS = [
  [0, 0],
  [0, -1],
  [-4, -1],
  [-2, -2],
  [-3, -1],
  [-2, -1],
  [-2, -1],
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
];

// The digit texture for a stock count: the source digits 0–6, then the
// authored 700–1000 art.
export const stockTexture = (stock: number): string =>
  stock < 7 ? `ui-${17 + stock}` : `en-${stock}`;

// Authored (HPA-1356): a read-out pip (rules/index.ts), drawn here in code: 9
// × 9 game pixels, a round lamp with an outline (a), a light upper left (b),
// its body (c), a glint (d) and a shade (e), in each state's colours. Lit and
// red are SHUWA's chest lamp's blues and reds.
const PIP = [
  '..aaaaa..',
  '.abbccca.',
  'abdbcccca',
  'abbccccca',
  'accccccca',
  'accccccea',
  'accccceea',
  '.aceeeea.',
  '..aaaaa..',
];
// Authored (HPA-1080): 5-TIMES's wake pips are diamonds, the same size.
const DIAMOND = [
  '....a....',
  '...aba...',
  '..abdca..',
  '.abdbcca.',
  'abbbcccea',
  '.abcccea.',
  '..accea..',
  '...aea...',
  '....a....',
];
const PIP_COLORS: Record<Pip, Record<string, string>> = {
  lit: { a: '#102868', b: '#68c8f8', c: '#1870d8', d: '#ffffff', e: '#1058b0' },
  red: { a: '#a81018', b: '#f88088', c: '#e82028', d: '#ffffff', e: '#c01820' },
  dark: {
    a: '#20242c',
    b: '#565e6c',
    c: '#3c424e',
    d: '#6c7684',
    e: '#30353f',
  },
  gold: {
    a: '#fff0b8',
    b: '#ffd46a',
    c: '#ecbe46',
    d: '#ffffff',
    e: '#b98a1c',
  },
  ruby: {
    a: '#ff8da2',
    b: '#ff6078',
    c: '#e8243f',
    d: '#ffffff',
    e: '#a81430',
  },
  // Empty: its outline alone.
  hollow: {
    a: '#8a4a58',
    b: '#20121a',
    c: '#20121a',
    d: '#20121a',
    e: '#20121a',
  },
};
const DIAMONDS: ReadonlySet<Pip> = new Set(['gold', 'ruby', 'hollow']);
// The tag after a row (HPA-1080, the wake's ×5): lit gold, else dim.
const TAG_TEXT = {
  fontFamily: 'monospace',
  fontSize: '14px',
  fontStyle: 'bold italic',
  stroke: '#0c1018',
  strokeThickness: 3,
};
const TAG_LIT = '#ffd46a';
const TAG_DIM = '#6b3a46';
// Pips stand 3 game pixels apart, 3 under the name plate.
const PIP_SIZE = PIP.length;
const PIP_STEP = PIP_SIZE + 3;
const PIP_GAP = 3;
// Authored (HPA-1080): a backed row (the wake's) has a dark, see-through strip
// reaching this far around its pips and tag, so it reads on a bright stage; its
// pips stand that much lower, leaving the strip clear of the name, and closer
// together, so its tag ends short of 1P's nearest round mark (from x 171).
const BACK_PAD = 2;
const BACK_STEP = PIP_SIZE + 1;
const BACK_COLOR = 0x0c1018;
const BACK_ALPHA = 0.65;
const pipTexture = (scene: Phaser.Scene, state: Pip) => {
  const key = `hud-pip-${state}`;
  if (scene.textures.exists(key)) return key;
  const canvas = scene.textures.createCanvas(key, PIP_SIZE, PIP_SIZE)!;
  (DIAMONDS.has(state) ? DIAMOND : PIP).forEach((row, y) =>
    [...row].forEach((tone, x) => {
      if (tone === '.') return;
      canvas.context.fillStyle = PIP_COLORS[state][tone];
      canvas.context.fillRect(x, y, 1, 1);
    }),
  );
  canvas.refresh();
  return key;
};

// Authored (HPA-1009): a shard of DELTA's memory (rules/memory.ts), drawn here
// in code, no art: a diamond 16 × 24 game pixels, centred in a square that
// holds its glow, in each of five states. Each is drawn at the screen's scale,
// so it needs no stretching.
const SHARD_W = 16;
const SHARD_H = 24;
const SHARD_STEP = 40;
// The row sits 8 game pixels under the name plate, as the mockup has it.
const SHARD_GAP = 8;
const SHARD_REACH = 17;
// The name under a shard: seven letters in 40 px, the HUD's own stroked
// lettering (the CHEAT tag's) in a smaller size. A name wider than the room
// between two shards (a CJK letter is twice as wide) is squeezed to it less a
// gap of 4 canvas px, so that no two ever touch; its height stays, which reads
// better than a smaller size.
const SHARD_NAME_GAP = 4;
const SHARD_TEXT = {
  fontFamily: 'monospace',
  fontSize: '12px',
  fontStyle: 'bold',
  stroke: '#0c1018',
  strokeThickness: 3,
};
// A seen shard's name is pale green, the others' white.
const SEEN_NAME = '#cfe9d6';
const shardTexture = (
  scene: Phaser.Scene,
  state: ShardState,
  scale: number,
) => {
  const key = `hud-shard-${state}`;
  if (scene.textures.exists(key)) return key;
  const side = 2 * SHARD_REACH * scale;
  const canvas = scene.textures.createCanvas(key, side, side)!;
  const c = canvas.context;
  c.translate(side / 2, side / 2);
  c.scale(scale, scale);
  const glow = (rgb: string, inner: string, mid: number, midAlpha: number) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, SHARD_REACH);
    g.addColorStop(0, inner);
    g.addColorStop(mid, `rgba(${rgb}, ${midAlpha})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, SHARD_REACH, 0, 2 * Math.PI);
    c.fill();
  };
  const [halfW, halfH] = [SHARD_W / 2, SHARD_H / 2];
  const diamond = (
    fill: string,
    stroke?: string,
    width = 1.4,
    dash: number[] = [],
  ) => {
    c.beginPath();
    c.moveTo(0, -halfH);
    c.lineTo(halfW, 0);
    c.lineTo(0, halfH);
    c.lineTo(-halfW, 0);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.setLineDash(dash);
      c.lineWidth = width;
      c.strokeStyle = stroke;
      c.stroke();
    }
  };
  if (state === 'empty') diamond('rgba(16, 20, 31, 0.55)', '#dfe6f2');
  if (state === 'seen')
    diamond('rgba(12, 122, 54, 0.9)', '#bfe8cc', 1.4, [3, 2]);
  if (state === 'learned') {
    glow('53, 224, 106', 'rgba(234, 255, 240, 0.95)', 0.35, 0.6);
    diamond('#35e06a', '#ffffff', 1.6);
    // The lit facet.
    c.beginPath();
    c.moveTo(0, -halfH);
    c.lineTo(3.6, 0);
    c.lineTo(0, 2.4);
    c.lineTo(-3.6, 0);
    c.closePath();
    c.fillStyle = 'rgba(214, 255, 226, 0.85)';
    c.fill();
  }
  if (state === 'burnt') {
    diamond('#2a2a30', '#8a8f9c');
    c.beginPath();
    c.moveTo(-3, -5);
    c.lineTo(0, -1);
    c.lineTo(-2, 2);
    c.lineTo(2, 7);
    c.lineWidth = 1.5;
    c.strokeStyle = '#c9ccd6';
    c.stroke();
  }
  if (state === 'full') {
    glow('255, 255, 255', 'rgba(255, 255, 255, 1)', 0.5, 0.55);
    diamond('#ffffff', '#35e06a', 1.6);
  }
  canvas.refresh();
  return key;
};

// The draw walks the 128 priority lists lowest first (0x404df1), stage,
// HUD, viewport and world objects alike. Within one go the players by slot,
// then objects by slot (0x406570): round setup makes the stage objects
// (0x406610, 0x408c3f) before the HUD's, and the round spawns the rest. The
// HUD's objects hold no slot in the port, so they take HUD_ORDER, between.
export const HUD_ORDER = 1000;
export const depthOf = (z: number, order: number) => 1 + z / 1000 + order / 1e7;
export const screenDepth = (z: number) => depthOf(z, HUD_ORDER);

// `tint` makes a texture with op 0x23's colour offsets (scene.ts).
export function createHud(
  scene: Phaser.Scene,
  tint: (key: string, color: { r: number; g: number; b: number }) => string,
  fighterImage = (who: Who, image: number) => `${who}-${image}`,
) {
  // SCWU.KGT actions 60, 71–77, 103, 106–112 use a 640 × 480 screen.
  // Keep the recovered screen positions and pixels at a uniform 1.5× scale.
  const scale = 1.5;
  // The layouts (KGT 57–68) and the HUD's own objects spawn at 0x65
  // (0x406722, 0x409de1–0x40a73f), over the fighters; the layouts' children
  // take their spawns' z (op 0x04 flags 2, 0x412b91), under them. Within a z,
  // a later spawn draws later.
  const image = (index: number, x: number, y: number, z = 0x65) =>
    scene.add
      .image(x * scale, y * scale, `ui-${index}`)
      .setScrollFactor(0)
      .setOrigin(0)
      .setScale(scale)
      .setDepth(screenDepth(z));
  // KGT 62–68 lay the bars out by priority (PCs 399–417): the backing (106,
  // z 0x12), averaged with the screen (op 0x23 mode 1, PC 725), UNDER PW
  // (104/105, 0x13), the TIME box (109, 0x14), averaged too (PC 737), the
  // frame (103, 0x14), and the life bars (107/108, 0x15) on top.
  image(25, 22, 20, 0x12).setAlpha(0.5);
  // UNDER PW adds image 135 (mode 2) at 202, or mirrored at 364, its colours
  // raised 10 every other 15 ticks (PCs 713–716, 719–722). Under the bars,
  // it shows where a bar's inner 74 pixels have drained, below 29% life.
  // The layouts (KGT 57–66, 0x4066c9) spawn with type 0, which their
  // children keep (0x412c0a) and draws whole (0x40de7f), so with no enemy
  // the 2P strip stays lit, its bar gone.
  const underPower = [
    image(135, 202, 20, 0x13),
    image(135, 364, 20, 0x13).setFlipX(true),
  ].map((bar) => bar.setBlendMode('ADD'));
  image(39, 292, 13, 0x14).setAlpha(0.5);
  image(24, 10, 5, 0x14);
  const life = [image(27, 22, 20, 0x15), image(28, 364, 20, 0x15)];
  // The face strips (110/111, 0x19) add (mode 2) over the faces, dimmed 0,
  // 5, 10, 15, 20, 15, 10 and 5 for 10 ticks each (PCs 741–756, 759–774).
  const strips = [image(40, 31, 37, 0x19), image(41, 472, 37, 0x19)].map(
    (strip) => strip.setBlendMode('ADD'),
  );
  // The faces' display offsets put each image's top-left corner on the
  // anchor; mirrored, the top-right one, at 609. Each face action spawns its
  // faces at z 0x14 (op 0x04 flags 0x66: Ryuko's 70, PC 707), after the frame.
  const faces = [31, 539].map((x) =>
    scene.add
      .image(x * scale, 36 * scale, '__DEFAULT')
      .setScrollFactor(0)
      .setOrigin(0)
      .setScale(scale)
      .setFlipX(x > 320)
      .setDepth(screenDepth(0x14)),
  );
  // Name placement is authored, over the strips; portrait anchors above come
  // from actions 72/73.
  const names = [106, 474].map((x) =>
    scene.add
      .image(x * scale, 38 * scale, '__DEFAULT')
      .setScrollFactor(0)
      .setOrigin(0)
      .setScale(scale * 0.7)
      .setDepth(screenDepth(0x19)),
  );
  // Authored (HPA-1356): the read-out slot under each name plate, its pips
  // made as a fighter first needs them: from the plate's face-side edge,
  // nearest the face first (rightward for 1P, leftward for 2P).
  const pips: Phaser.GameObjects.Image[][] = [[], []];
  // Authored (HPA-1080): the tag after a row (the wake's ×5), one a side,
  // made as a fighter first needs it.
  const tags: Phaser.GameObjects.Text[] = [];
  const backs: Phaser.GameObjects.Rectangle[] = [];
  // How far in from the plate's face-side edge `x` game pixels is.
  const inward = (index: number, x: number) =>
    index ? names[index].x + names[index].displayWidth - x : names[index].x + x;
  const showTag = (
    index: number,
    after: number,
    top: number,
    tag: Readout['tag'],
  ) => {
    tags[index]?.setVisible(!!tag);
    if (!tag) return;
    const x = inward(index, after * scale);
    const y = top + (PIP_SIZE / 2) * scale;
    const text = (tags[index] ??= scene.add
      .text(0, 0, '', TAG_TEXT)
      .setOrigin(index, 0.5)
      .setScrollFactor(0)
      .setDepth(screenDepth(0x19)));
    const color = tag.lit ? TAG_LIT : TAG_DIM;
    if (text.style.color !== color) text.setColor(color);
    text.setText(tag.text).setPosition(x, y).setVisible(true);
  };
  const showBack = (index: number, after: number, top: number) => {
    // To the tag's far end, or the last pip's.
    const length =
      after * scale + (tags[index]?.visible ? tags[index].width : 0);
    (backs[index] ??= scene.add
      .rectangle(0, 0, 1, 1, BACK_COLOR, BACK_ALPHA)
      .setOrigin(index, 0)
      .setScrollFactor(0)
      .setDepth(screenDepth(0x18)))
      .setSize(length + 2 * BACK_PAD * scale, (PIP_SIZE + 2 * BACK_PAD) * scale)
      .setPosition(inward(index, -BACK_PAD * scale), top - BACK_PAD * scale)
      .setVisible(true);
  };
  const showReadout = (
    index: number,
    shown: Pip[],
    tag?: Readout['tag'],
    backed?: boolean,
  ) => {
    const plate = names[index];
    const top =
      plate.y +
      plate.displayHeight +
      (PIP_GAP + (backed ? BACK_PAD : 0)) * scale;
    const step = backed ? BACK_STEP : PIP_STEP;
    // Where the row ends, which the tag follows.
    const after = step * shown.length;
    showTag(index, after, top, tag);
    if (backed) showBack(index, after, top);
    else backs[index]?.setVisible(false);
    pips[index].forEach((pip, i) => pip.setVisible(i < shown.length));
    shown.forEach((state, i) => {
      // A 2P pip's left edge is its own size further in.
      const x = inward(index, (step * i + (index ? PIP_SIZE : 0)) * scale);
      (pips[index][i] ??= scene.add
        .image(0, 0, '__DEFAULT')
        .setScrollFactor(0)
        .setOrigin(0)
        .setScale(scale)
        .setDepth(screenDepth(0x19)))
        .setTexture(pipTexture(scene, state))
        .setPosition(x, top)
        .setVisible(true);
    });
  };
  // Authored (HPA-1009): DELTA's row of shards, in the same slot: 40 game
  // pixels from shard to shard, filling from the plate's face-side edge outward
  // as the pips do, a name under each (the shard's centre is 8 in from the
  // edge). Made as a fighter first needs them.
  const row: {
    shard: Phaser.GameObjects.Image;
    name: Phaser.GameObjects.Text;
  }[][] = [[], []];
  const showShards = (index: number, shown: ShardView[]) => {
    const plate = names[index];
    const y = plate.y + plate.displayHeight + (SHARD_GAP + SHARD_H / 2) * scale;
    row[index].forEach((part, i) => {
      part.shard.setVisible(i < shown.length);
      part.name.setVisible(i < shown.length && !!shown[i].label);
    });
    shown.forEach(({ state, label }, i) => {
      const reach = (SHARD_W / 2 + SHARD_STEP * i) * scale;
      const x = index ? plate.x + plate.displayWidth - reach : plate.x + reach;
      const part = (row[index][i] ??= {
        shard: scene.add
          .image(0, 0, '__DEFAULT')
          .setScrollFactor(0)
          .setDepth(screenDepth(0x19)),
        name: scene.add
          .text(0, 0, '', SHARD_TEXT)
          .setOrigin(0.5, 0)
          .setScrollFactor(0)
          .setDepth(screenDepth(0x1a)),
      });
      part.shard
        .setTexture(shardTexture(scene, state, scale))
        .setPosition(x, y)
        .setVisible(true);
      // Setting a colour draws the text again, so only a change does.
      const color = state === 'seen' ? SEEN_NAME : '#ffffff';
      if (part.name.style.color !== color) part.name.setColor(color);
      part.name
        .setText(label)
        .setScale(
          Math.min(1, (SHARD_STEP * scale - SHARD_NAME_GAP) / part.name.width),
          1,
        )
        .setPosition(x, y + (SHARD_H / 2 + 1) * scale)
        .setVisible(!!label);
    });
  };
  // Type 13 (0x409d82) lines up a mark per round to win from the KGT 76/77
  // headers: 1P from (240, 40) stepping −35, 2P from (370, 40) stepping 35.
  // Each shows KGT 56 (112: image 30) until that round is won, when state 1
  // (0x40a584) switches the next to 55 (112 + 4: image 29 at +1, +1), at
  // z 0x19 (op 0x04 flags 0x22, PCs 347, 350).
  const marks = [-35, 35].map((step, side) =>
    Array.from(
      { length: ROUNDS_TO_WIN },
      (_, i) => (side ? 370 : 240) + step * i,
    ),
  );
  const wins = marks.map((xs) => xs.map((x) => image(30, x, 40, 0x19)));
  image(26, 30, 443);
  const gauges = [image(31, 99, 443), image(31, 414, 443).setFlipX(true)];
  // Stock anchors come from KGT actions 74/75.
  const stocks = [image(17, 49, 434), image(17, 545, 434)];
  // The timer (0x40a7ec) shows the round timer, which starts at its seconds
  // × 100 − 1 (0x408a7e, 0x408c26), over 100: one less than `seconds`. Its
  // one, two or three digits sit 20 apart, centred on 320. With no time
  // (−1) it spawns KGT 34 at its anchor (KGT 71: 310, 16; 0x40a6d2), which
  // shows nothing (image 1000) but spawns 'num 0' (113) on it, the 0 digit
  // (image 47) over the TIME box (109, z 0x14) at z 0x19.
  const digits = [0, 1, 2].map(() => image(47, 310, 16));
  // Four at once: the VS splash's VS L, VS R, V and S.
  const shown = [0, 1, 2, 3].map(() =>
    image(97, 0, 0).setDepth(110).setVisible(false),
  );
  // Authored (HPA-767, HPA-972): a small CHEAT tag under the timer, shown
  // for a battle whose effective snapshot has cheats on — the Menu's
  // pending switch cannot hide a begun battle's tag — or that a summon
  // joined mid-battle, which marks it too (match.cheated).
  const cheatTag = scene.add
    .text(320 * scale, 44 * scale, 'CHEAT', {
      fontFamily: 'monospace',
      fontSize: '15px',
      fontStyle: 'italic bold',
      color: '#ffd24a',
      stroke: '#7a2d00',
      strokeThickness: 3,
    })
    .setOrigin(0.5)
    .setScrollFactor(0)
    .setDepth(screenDepth(0x19))
    .setVisible(false);
  // Authored (HPA-1251): under cheats the fixed ~29% UNDER PW glow gives
  // way to each side's real line — a gold tick at the fighter's mark, a
  // red wash over the strip at or under it, and its own Damage cut label.
  const lines = [0, 1].map(() =>
    scene.add
      .rectangle(0, 0, 2 * scale, 14 * scale, 0xffd24a, 0.9)
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(screenDepth(0x16))
      .setVisible(false),
  );
  const glows = [22, 364].map((x) =>
    scene.add
      .rectangle(x * scale, 20 * scale, 254 * scale, 14 * scale, 0xff3020, 0.4)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(screenDepth(0x16))
      .setVisible(false),
  );
  const cuts = [22, 364].map((x) =>
    scene.add
      .text(x * scale, 35 * scale, '', {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'italic bold',
        color: '#ffd24a',
        stroke: '#7a2d00',
        strokeThickness: 3,
      })
      .setScrollFactor(0)
      .setDepth(screenDepth(0x1a))
      .setVisible(false),
  );
  // Authored (HPA-770): the CHAOS route's enemies-left counter, centred
  // under the timer — its centre at (480, 156) on the 960×720 canvas, below
  // DELTA's five shards and their names, which reach its columns (the mockup
  // had it at y 108, before he met it). It rides the same derived count
  // GameStatus.enemiesRemaining announces — hidden off the route,
  // where the count is undefined, and counting down to a still-shown zero.
  const enemiesTag = scene.add
    .text(320 * scale, 104 * scale, '', {
      fontFamily: 'monospace',
      fontSize: '15px',
      fontStyle: 'italic bold',
      color: '#ffd24a',
      stroke: '#7a2d00',
      strokeThickness: 3,
    })
    .setOrigin(0.5)
    .setScrollFactor(0)
    .setDepth(screenDepth(0x19))
    .setVisible(false);
  // Authored (HPA-1050): the wind's arrow, centred under the clock between
  // the CHEAT tag (y 44) and the CHAOS counter (y 104, which free practice
  // never shows) — the CHEAT tag's style in pale cyan. Its text, colour and
  // stroke, and the streaks below, follow rules/wind.ts's windShown read
  // each update.
  const windTag = scene.add
    .text(320 * scale, 58 * scale, '', {
      fontFamily: 'monospace',
      fontSize: '15px',
      fontStyle: 'italic bold',
      color: '#7fe3ff',
      stroke: '#7a2d00',
      strokeThickness: 3,
    })
    .setOrigin(0.5)
    .setScrollFactor(0)
    .setDepth(screenDepth(0x19))
    .setVisible(false);
  // The arrow's colour and stroke thickness as last applied: setting either
  // redraws the text, so each is applied only on change, held here rather
  // than read back from the text's own style.
  let appliedColor = '#7fe3ff';
  let appliedStroke = 3;
  // Authored (HPA-1050): a pool of 12 streaks drifting down the play area
  // with the wind (rules/wind.ts), above the stage backgrounds and below
  // the bars and fighters. Each keeps a fixed seed, lane and length; the
  // update places it from match.ticks, wrapping over the 960-wide canvas
  // from a length left of it, so it slides in and out whole. The fill is
  // created opaque: Phaser renders fill alpha times object alpha, so the
  // update's setAlpha(0.15 | 0.3) is the whole rendered opacity.
  const streaks = Array.from({ length: 12 }, (_, i) =>
    scene.add
      .rectangle(0, 40 + i * 48, 40 + (i % 4) * 12, 2, 0x7fe3ff, 1)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(screenDepth(0x10))
      .setVisible(false),
  );

  // The counter's caller passes the scene's gated live-battle count so
  // the canvas tag and GameStatus.enemiesRemaining always agree — a
  // screen or a newer load hides both at once. Required, never defaulted:
  // a transition passes undefined to hide, which a default would swallow.
  // Its own setter exists for those transitions: hiding the tag must not
  // redraw the rest of the HUD on a frame the next screen replaces —
  // before the first battle the strip/portrait tints would pick textures
  // the boot pack lacks (HPA-770 round 2).
  const setEnemiesRemaining = (remaining: number | undefined) => {
    enemiesTag
      .setVisible(remaining !== undefined)
      .setText(remaining === undefined ? '' : `ENEMIES LEFT: ${remaining}`);
  };
  const update = (match: Match, remaining: number | undefined) => {
    // In a story the 2P side shows the enemy, and nothing while there is
    // none (0x40ddf5, 0x40de53, 0x40a50e).
    [match.fighters[0], match.rival].forEach((f, index) => {
      // The fixed glow shows natively, and hides for the cheat line —
      // with or without a fighter, as the layout keeps the strip drawn.
      const cheated = match.cheats.enabled;
      underPower[index].setVisible(!cheated);
      if (!f) {
        for (const part of [
          life[index],
          gauges[index],
          stocks[index],
          faces[index],
          names[index],
          lines[index],
          glows[index],
          cuts[index],
        ])
          part.setVisible(false);
        showReadout(index, []);
        showShards(index, []);
        return;
      }
      const bar = healthCrop(f.hp, index === 1, f.maxHp);
      life[index].setCrop(bar.x, 0, bar.width, 14).setVisible(bar.width > 0);
      // Authored (HPA-1251): the cheat line rides the same fighter the
      // strip already shows — a dead fighter hides it, while a living one
      // whose bar rounds to 0 wide (2 of 510) keeps line, highlight and cut.
      if (!cheated || f.hp <= 0) {
        lines[index].setVisible(false);
        glows[index].setVisible(false);
        cuts[index].setVisible(false);
      } else {
        const mark = match.lifeLineMark(f);
        const share = (254 * mark) / f.maxHp;
        // 1P's bar keeps its right columns (draining toward the outer
        // edge), the rival's its left ones: the mark measures from the
        // strip's inner end either way.
        lines[index]
          .setVisible(true)
          .setPosition(
            (index ? 364 + share : 22 + 254 - share) * scale,
            20 * scale,
          );
        glows[index].setVisible(f.hp <= mark);
        cuts[index]
          .setVisible(true)
          .setText(`Damage cut: ${match.lossCutPercent(f)}%`);
      }
      const crop = gaugeCrop(f.power, perStockOf(f.who));
      gauges[index]
        .setTexture(`ui-${gaugeImage(match.ticks)}`)
        .setCrop(crop.x, 0, crop.width, 20)
        .setVisible(crop.width > 0);
      const [dx, dy] = STOCK_OFFSETS[f.stock];
      stocks[index]
        .setVisible(true)
        .setTexture(stockTexture(f.stock))
        .setPosition(((index ? 545 : 49) + dx) * scale, (434 + dy) * scale);
      underPower[index].setTexture(
        Math.floor(match.ticks / 15) % 2
          ? tint('ui-135', { r: 10, g: 10, b: 10 })
          : 'ui-135',
      );
      const face = faces[index]
        .setVisible(true)
        .setTexture(fighterImage(f.who, faceImage(f.face, f.who)));
      if (index) face.setX((609 - face.width) * scale);
      const name = NAMES[f.who];
      names[index].setVisible(name !== null);
      if (name !== null) names[index].setTexture(fighterImage(f.who, name));
      const read = readout(match, f);
      showReadout(index, read?.pips ?? [], read?.tag, read?.backed);
      showShards(index, read?.shards ?? []);
    });
    const dim = [0, -5, -10, -15, -20, -15, -10, -5][
      Math.floor(match.ticks / 10) % 8
    ];
    cheatTag.setVisible(match.cheated);
    setEnemiesRemaining(remaining);
    // Authored (HPA-1050): the wind's read-out each update (rules/wind.ts
    // windShown): the arrow's text, colour and stroke by the wind's
    // strength, and the streaks placed from the ticks at its speed, alpha
    // and thickness — hidden together while the wind is off.
    const wind = windShown(match);
    const arrow = wind ? (wind.dir === 1 ? '▶' : '◀') : '';
    windTag
      .setVisible(wind !== undefined)
      .setText(wind ? `WIND ${arrow.repeat(wind.gale ? 2 : 1)}` : '');
    // Setting a colour or stroke redraws the text, so only a change does —
    // one update never re-sets either, with the wind off or on (as the
    // shard names above). The applied values live in createHud's state.
    const windColor = wind?.gale ? '#e0fbff' : '#7fe3ff';
    if (windColor !== appliedColor) {
      appliedColor = windColor;
      windTag.setColor(windColor);
    }
    const windStroke = wind?.gale ? 5 : 3;
    if (windStroke !== appliedStroke) {
      appliedStroke = windStroke;
      windTag.setStroke('#7a2d00', windStroke);
    }
    streaks.forEach((streak, i) => {
      if (!wind) {
        streak.setVisible(false);
        return;
      }
      const len = 40 + (i % 4) * 12;
      const span = 960 + len;
      streak
        .setVisible(true)
        .setAlpha(wind.gale ? 0.3 : 0.15)
        .setSize(len, wind.gale ? 3 : 2)
        .setPosition(
          ((((i * 83 + match.ticks * (wind.gale ? 12 : 6) * wind.dir) % span) +
            span) %
            span) -
            len,
          40 + i * 48,
        );
    });
    strips.forEach((strip, index) =>
      strip.setTexture(tint(`ui-${40 + index}`, { r: dim, g: dim, b: dim })),
    );
    // A mark per round to win (0x470048).
    wins.forEach((side, index) =>
      side.forEach((mark, i) => {
        const won = match.wins[index] > i ? 1 : 0;
        mark
          .setVisible(i < match.rounds)
          .setTexture(`ui-${won ? 29 : 30}`)
          .setPosition((marks[index][i] + won) * scale, (40 + won) * scale);
      }),
    );
    const value = Number.isFinite(match.seconds)
      ? String(Math.max(0, match.seconds - 1))
      : '0';
    digits.forEach((digit, i) => {
      const shown = i < value.length;
      digit.setVisible(shown);
      if (shown)
        digit
          .setTexture(`ui-${47 + Number(value[i]) * 5}`)
          .setX((310 + 20 * i - 10 * (value.length - 1)) * scale)
          .setDepth(screenDepth(Number.isFinite(match.seconds) ? 0x65 : 0x19));
    });
    // Blitters by op 0x23 mode: 1 averages with the screen, 2 adds, 4 fades
    // by r[5] of 32, after its offsets tint the image: KO's blue, V's and
    // S's flash (PCs 916–922). KGT 13's objects draw by their z among the
    // screen objects, over the HUD and under the fighters' VS 1P banners.
    const current = letterings(match).flatMap(([lettering, age]) => {
      const frame = letteringFrame(lettering, age);
      return frame ? [{ ...frame, z: lettering.z }] : [];
    });
    shown.forEach((sprite, i) => {
      const frame = current.at(i);
      sprite.setVisible(!!frame);
      if (frame)
        sprite
          .setTexture(
            frame.tint
              ? tint(`ui-${frame.image}`, {
                  r: frame.tint[0],
                  g: frame.tint[1],
                  b: frame.tint[2],
                })
              : `ui-${frame.image}`,
          )
          .setPosition(frame.dx * scale, frame.dy * scale)
          .setDepth(frame.z === undefined ? 110 : screenDepth(frame.z))
          .setBlendMode(frame.mode === 2 ? 'ADD' : 'NORMAL')
          .setAlpha(
            frame.mode === 1
              ? 0.5
              : frame.mode === 4
                ? 1 - (frame.fade ?? 0) / 32
                : 1,
          );
    });
  };
  // Transitions hide the counter through this alone; the rest of the HUD
  // stays on the per-frame update path.
  update.setEnemiesRemaining = setEnemiesRemaining;
  return update;
}
