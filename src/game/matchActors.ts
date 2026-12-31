import {
  animationDuration,
  animationFrame,
  clipPose,
  scriptTick,
  exported,
  heldFrame,
  NORMAL_COLOR,
  script,
} from './animations';
import type {
  Action,
  Color,
  ObjectKey,
  Pose,
  Shown,
  TrailSpec,
} from './animations';
import { CHARACTERS, lifeOf, perStockOf, STAGES, stocksOf } from './characters';
import type { Stage, Who } from './characters';
import { lifeAmountOf, lifeMarkOf, lifeShareOf } from './life';
import { heldPlacement, placement } from './standing';
import type { Fighter, Spawner, Effect, Trail, Fader } from './matchTypes';

// 0x40e7c0: at 30% life or less, a loss shrinks to the loser's percentage
// (+0x7ca7): 60, CHUNG's 65, ALPHA's 45 (at least 1). One
// that leaves life adds to what the life bar shows lost and holds it 20
// steps (0x40ea79); one that empties it clears both (0x40e855).
// +0xdf09, life per mille (0x408f68); a story's waiting slot keeps its full
// life over a maximum of 1 (0x4089a3, 0x411e4c).
export const perMille = (f: Fighter) =>
  f.present ? Math.trunc((f.hp * 1000) / f.maxHp) : f.hp * 1000;

// Authored (HPA-767): a source threshold written in native HP units — the
// desperation mark, op 0x11's life values, a watched slot's mark — read
// against the fighter's effective maximum instead: every mark but the
// literal 1-HP sentinel and marks at or below 0 scales with it, floored at
// 1, so a shrunken maximum never turns a positive mark into an unreachable
// 0. With Cheats off (maxHp native) this is the identity.
export const lifeMark = (f: Fighter, mark: number) =>
  lifeMarkOf(mark, f.maxHp, lifeOf(f.who));
// Authored (HPA-767): a scripted amount — a drain pass, a heal, a carryover —
// reads as its share of the same maximum; a 1-point pass still moves one.
export const lifeAmount = (f: Fighter, amount: number) =>
  lifeAmountOf(amount, f.maxHp, lifeOf(f.who));
export const lifeShare = (f: Fighter, amount: number) =>
  lifeShareOf(amount, f.maxHp, lifeOf(f.who));

// A gain, up to full life (0x40ea9f) — the effective maximum — takes from
// what the bar shows lost, even one of 0.
export function gainLife(f: Fighter, life: number) {
  f.hp = Math.min(f.maxHp, f.hp + life);
  [f.lost, f.lostDelay] = [Math.max(0, f.lost - life), 20];
}
// 0x412522: each step a stop or a queued action doesn't skip counts the
// hold down, then drains what the bar shows lost by 1, and keeps where the
// player stands for the bar to draw from (+0xdf41, 0x412552), before the
// motion pass moves it.
export function stepBar(f: Fighter) {
  f.bar = { x: f.x, y: f.y };
  if (!f.lost) return;
  if (f.lostDelay) f.lostDelay--;
  else f.lost--;
}
export const markHeld = (f: Fighter) => (f.reaction = (f.reaction & ~5) | 0xa);
// A looping script never runs out, so its object lives until deleted.
export const loops = (e: Effect) => script(e.clip, e.who).end === 'loop';
// A KO timeline has settled on the floor once it won't move again.
export const settled = (f: Fighter) => {
  const { end, events } = script(f.branch!, f.who);
  return (
    end !== 'jump' &&
    f.y === 0 &&
    !events.some((e) => e.op === 'motion' && e.t > f.age)
  );
};
// A jump target: an action, or "action+offset" entering mid-action.
export const sourceKey = (action: number, offset: number): ObjectKey =>
  offset ? `${action}+${offset}` : action;
// The timeline a scripted fighter runs.
export const timeline = (f: Fighter) => f.branch!;
// Op 0x1f player variable 0 at 10: Ryuko's EX mode, which EX Ch (204, PC
// 2867) sets and NOR Ch (205, PC 2880) clears; Chung's at 100, set by TO EX
// (229, PC 3191) and cleared by TO NOR (230, PC 3204). Zoma's counts his
// bombs. Each intro's op 0x16 jumps while down is held as it checks:
// Ryuko's to 'Chage Character' (37), Chung's (PC 338) to Change EX (35),
// which set it and jump back. Amiro's at 100 too, set by EX Ch (214, PC 3287)
// and cleared by NOR Ch (215, PC 3300); her intro's (PC 382) enters EX
// CHANGE (39) + 3, which jumps to the same displays in Round 1 (32 + 6).
// ANMC P's at 100, set by to ex (242, PC 3299) and cleared by TO NOR (243,
// PC 3312); his intro's (PC 363) enters 'Chage Character' (39), as Ryuko's.
// Giant's at 100, set by TO EX (231, PC 3408) and cleared by TO NORMAL (232,
// PC 3421); his intro's (PC 328) enters Chung Style (37), which jumps back to
// Round 1 (33 + 18). G Suneo's at 100, set by TO EX (235, PC 3491) and
// cleared by TO NORMAL (236, PC 3504); her intro's (PC 403) enters change
// character (41), which sets it and jumps back (35 + 13, PC 464). SIN's at
// 10, set by TO EX (208) and cleared by TO NORMAL (209); his intro's (PC
// 403) enters hanshin change (40), which sets it and jumps back (33 + 26, PC
// 449). KAY's at 100, set by EX (227, PC 3453) and cleared by NOR (228, PC
// 3467); his intro's (PC 367) enters EX CH (36), which sets it (PC 407) and
// jumps to the same calls of Demo stand (30 + 25, PC 408). SAKUYA's at 100,
// set by TO EX (256, PC 3692) and cleared by TO NOR (257, PC 3705); her
// intro's (PC 413) enters ex change (49), which sets it (PC 521) and jumps
// to the same call of STAND DEMO (37 + 24, PC 522), which there jumps to
// Skill1 (32, PC 296), her EX stance (animations.ts). ALEX's at 100, set by TO EX (225,
// PC 3315) and cleared by TO NORMAL (226, PC 3328); his intro's (PC 356)
// enters EX change (39), which sets it (PC 412) and jumps back (33 + 18, PC
// 413). SOU's at 10, set by TYPE CHANGE to EX (222, PC 3006) and cleared by
// TYPE CHANGE to NOR (223, PC 3019), which the first enters while it is set
// (PC 3003); his intro's (PC 415) enters Change Character (41), which sets
// it (PC 464) and jumps back (37 + 12, PC 465). OS FENG's at 100, set by
// Type to EX (240, PC 3264) and cleared by Typpe to Normal (241, PC 3277),
// which the first enters while it is set (PC 3261); his intro's (PC 393)
// enters OP TYPE CHANGE (52), which sets it (PC 582) and jumps back (35 +
// 19, PC 583). GON's at 100, set by Type to EX (247, PC 3701) and cleared
// by Type to Normal (248, PC 3714), which the first enters while it is set
// (PC 3698); his intro's (PC 466), as he lands, enters TYPE
// CHANGE (49), which sets it (PC 542) and jumps back (39 + 28, PC 543).
// GIGI's Change form at 100, set by Change (216, PC 3125) and cleared by
// Change ex (217, PC 3137), which the first enters while it is set (PC
// 3122); his intro's (PC 361) jumps to 開始時 2P (31) + 13, which sets it
// (PC 345) before the same call of Demo stand (PC 346). SWW's at 100, set
// by Chan (211, PC 3031) and cleared by EX Chan (212, PC 3043), which the
// first enters while it is set (PC 3028); his intro's (PC 330) enters EX
// CHANGE (37), which sets it (PC 374) and jumps back (33 + 8, PC 375).
// ZIRO's at 100, set by TO EX (251, PC 3757) and cleared by TO NOR (252, PC
// 3770), which the first enters while it is set (PC 3754); his intro's (PC
// 486), 68 ticks after he lands, enters Change EX (43), which sets it (PC
// 548) and jumps back (39 + 35, PC 549).
export const EX_MODE: Partial<Record<Who, number>> = {
  ryuko: 10,
  chung: 100,
  amiro: 100,
  anmc: 100,
  giant: 100,
  suneo: 100,
  sin: 10,
  kay: 100,
  sakuya: 100,
  alex: 100,
  sou: 10,
  erus: 10,
  feng: 100,
  gon: 100,
  gigi: 100,
  sww: 100,
  ziro: 100,
  yinan: 100,
};
// Zoma, Kiki and Yo have none, whatever their variable 0 holds, nor has an
// authored fighter, so this stays keyed by `who` and not styleOf: SHUWA's
// export cuts Ryuko's intro jump to Chage Character (37, cutInputs).
export const exMode = (f: Fighter) => {
  const ex = EX_MODE[f.who];
  return ex !== undefined && f.variables[0] === ex;
};
// ZENKA's and ALPHA's yowai forms (hurtboxes, yowaiKey): each round their
// 開始時 enters 開始時 yowai at global 1 = 1000, as VS's select screen leaves
// it, which sets variable 14 to 10 (PCs 478, 479), and nothing of theirs
// clears it. Only their clips have yowai forms.
export const yowai = (f: Fighter) => f.variables[14] === 10;
// The clips' EX forms follow the guards' and demo stands' tests of variable
// 0: EX mode's, and Z-MEGA's Shin form, 100, whose DEMO stand plays DEMO
// stand sp (31, PC 342) in his draw (PC 716), though no face of his reads it.
export const clipEx = (f: Fighter) =>
  exMode(f) || (f.who === 'zmega' && f.variables[0] === 100);
// What a fighter shows: under 'script', its source action's timeline.
export const JUMP_CLIPS = [
  ['takeoff', 'jump'],
  ['takeoffForward', 'jumpForward'],
  ['takeoffBack', 'jumpBack'],
  ['fall', 'fall'],
] as const;
export const shown = (f: Fighter): Shown =>
  f.action === 'script' || (f.action === 'koLand' && f.branch)
    ? f.branch!
    : f.action === 'takeoff' || f.action === 'jump'
      ? JUMP_CLIPS[f.jump][Number(f.action === 'jump')]
      : f.action;
// Each player's engine states by number (the export's `neutral`), which a
// handler enters as the port's actions, and their moves' levels (header r[2]).
export const NEUTRAL = Object.fromEntries(
  Object.entries(CHARACTERS).map(([who, { neutral }]) => [who, neutral]),
) as unknown as Record<Who, Record<string, Action>>;
export const LEVELS = Object.fromEntries(
  Object.entries(CHARACTERS).map(([who, { levels }]) => [who, levels]),
) as unknown as Record<Who, Record<string, number>>;
// SOU's crouch (20) rolls rand % 6 > 3 as its last display runs out (PC
// 290): past it, it blinks again from its start; otherwise it holds image
// 126 another 100 ticks (20 + 5, PC 291), the loop its timeline keeps.
export const CROUCH_ROLLS = Object.fromEntries(
  (Object.keys(CHARACTERS) as Who[]).flatMap((who) => {
    const index = Number(
      Object.keys(NEUTRAL[who]).find((k) => NEUTRAL[who][k] === 'crouch'),
    );
    if (!exported(index, who)) return [];
    const { events, frames, loop } = script(index, who);
    const roll = events.find((e) => e.op === 'random');
    const hold = frames
      .slice(0, Number(loop))
      .reduce((t, frame) => t + frame.duration, 0);
    return roll?.op === 'random' ? [[who, { ...roll, hold }]] : [];
  }),
) as Partial<Record<Who, { divisor: number; above: number; hold: number }>>;
// A command entered free and a landing handler mark a player acting
// (+0x15e & ~8 | 4, 0x411a41 and 0x4118f3); a cancel keeps the bits.
export const markActing = (f: Fighter) => (f.reaction = (f.reaction & ~8) | 4);
// Returning to neutral (0x411a80) clears bits 4 and 8, on the ground 1 and 2
// as well, and the striker (0x411abc–0x411b06).
export function toNeutral(f: Fighter) {
  f.reaction &= f.y < 0 ? ~0xc : ~0xf;
  f.striker = null;
  f.window = null;
}
// A script step that starts a display first re-arms an object holding an
// attack box of kind bit 1 (clears +0x15e bit 0x10, 0x41257d), its first
// display and each pass of a loop too: ERUS's Cerb Att (243) strikes again
// from its hit handler (PC 3573).
export function rearm(actor: Fighter | Effect, index: ObjectKey, age: number) {
  const kinds = [actor.box, ...actor.boxes].reduce(
    (kinds, box) => kinds | (box && !(box.kind & 0x100) ? box.kind : 0),
    0,
  );
  const t = scriptTick(index, age, actor.who);
  if (kinds & 2 && script(index, actor.who).frames.some((f) => f.t === t)) {
    actor.connected = false;
    // One that waits for its victim to play its hit handler re-arms on every
    // loop until then: it strikes a bystander once (AMIRO's 374).
    if ('clip' in actor && !actor.onHit) actor.splashed = undefined;
  }
}
// The source timeline an actor is playing, if one.
const activeTimeline = (actor: Fighter | Effect) =>
  'clip' in actor
    ? actor.clip
    : actor.action === 'script'
      ? actor.branch
      : null;
// A scripted drain that checks for exactly 1 life — Z-MEGA's OBJ TO SHIN
// HP0 (196) — stops there even when its scaled step is larger.
export const guardsOne = (actor: Fighter | Effect) => {
  const key = activeTimeline(actor);
  return (
    key !== null &&
    script(key, actor.who).events.some(
      (e) => e.op === 'life' && e.below && e.value === 1,
    )
  );
};
// Whether the same timeline also gains life: ALPHA's 2-and-2 drain pair
// keeps its net, while a take-only drain keeps a whole point.
export const pairedTake = (actor: Fighter | Effect) => {
  const key = activeTimeline(actor);
  return (
    key !== null &&
    script(key, actor.who).events.some(
      (e) => e.op === 'power' && e.selfLife > 0,
    )
  );
};
// The players' priority at creation (0x408a38) and their plane's base
// (0x41f130 by +0x14 bit 0, set at the first step, 0x411c83): 80 for plane
// 0, where both play, since only a debug toggle moves one to plane 1 (70,
// 0x411262), which the hit test keeps apart (0x40f0e4).
export const FIGHTER_Z = 0x50;
// 0x413a9a: a record with no count or interval frees the slot; any other
// starts it afresh.
export const startTrail = ({
  count,
  interval,
  mode,
  tint,
  r,
  g,
  b,
  fade,
}: TrailSpec): Trail | null =>
  count && interval
    ? {
        spec: { count, interval, mode, tint, r, g, b, fade },
        counter: 0,
        samples: [],
      }
    : null;
// 0x40ce8e: the k-th of `count` images (oldest 0) keeps the object's colour
// (tint 0), takes the record's (1), or blends from the record's toward the
// object's as k and the countdown grow (2). Each draws in the record's mode.
export function afterimageColor(trail: Trail, k: number, own: Color): Color {
  const { spec } = trail;
  if (spec.tint === 1)
    return {
      mode: spec.mode,
      r: spec.r,
      g: spec.g,
      b: spec.b,
      fade: spec.fade,
    };
  if (spec.tint !== 2) return { ...own, mode: spec.mode };
  const p = Math.trunc(
    (100 * (k * spec.interval + trail.counter)) / (spec.count * spec.interval),
  );
  const mix = (from: number, to: number) =>
    Math.trunc((from * (100 - p) + to * p) / 100);
  return {
    mode: spec.mode,
    r: mix(spec.r, own.r),
    g: mix(spec.g, own.g),
    b: mix(spec.b, own.b),
    fade: mix(spec.fade, own.fade),
  };
}
export function faderColor(
  { start, target, left, ticks }: Fader,
  p = Math.trunc((left * 100) / ticks),
) {
  const mix = (to: number, from: number) =>
    Math.trunc((to * (100 - p) + from * p) / 100);
  return {
    r: mix(target.r, start.r),
    g: mix(target.g, start.g),
    b: mix(target.b, start.b),
    fade: mix(target.fade, start.fade),
  };
}
// What an object draws with, from the colour the match holds and the
// `kept` pair of that colour and what it drew last (0x40d596). A running
// type-1 or type-2 fader draws the match's blend, a type-2 one its start on
// odd drawn frames (0x40cb72; 0x4456fc counts them), and a type-3 one a
// blend at `roll`, rand() % 100, each draw (0x40cacf): ANMC P's K 2 (210, PC
// 2774). Each draw writes it over the object's colour (+0x44–0x50), so once
// the fader runs out the last stays until the match sets another: K 2's op
// 0x23 at age 55.
export function drawnColor(
  color: Color,
  fader: Fader | null,
  frame: number,
  roll: number,
  kept?: [Color, Color],
): [Color, Color] {
  const type = fader?.left ? fader.type : 0;
  if (type === 2 && frame & 1) return [color, { ...color, ...fader!.start }];
  if (type === 3) return [color, { ...color, ...faderColor(fader!, roll) }];
  if (type || kept?.[0] !== color) return [color, color];
  return kept;
}
// SAIBA's idle drawing rises 234 px above her feet, RYUKO's 203.
// Scale each pose about its anchor (the grip when held), including its offsets.
export function fighterPlacement(
  who: Who,
  pose: Pose,
  x: number,
  y: number,
  facingLeft: boolean,
) {
  const scale = who === 'saiba' ? 203 / 234 : 1;
  const offset = (pose.held ? heldPlacement : placement)(
    pose,
    pose.width,
    pose.height,
    0,
    0,
    facingLeft,
  );
  return {
    scale,
    left: Math.trunc(x) + offset.left * scale,
    top: Math.trunc(y) + offset.top * scale,
    flip_x: offset.flip_x,
    flip_y: offset.flip_y,
  };
}

// The Commander brakes above the stage while his armour assembles, then
// drops axe-first. Only the drawing moves so the camera and incoming seat
// keep their opening positions throughout the non-interactive descent.
export function commanderHeight(t: number) {
  if (t < 30) return 128 + 312 * (1 - t / 30) ** 3;
  if (t < 60) return 128 * (1 - (Math.max(0, t - 38) / 22) ** 2);
  return 0;
}

// The display a fighter shows.
export function fighterPose(f: Fighter): Pose {
  // Op 0x07 replaces a held player's display, whatever its action: Giant's
  // counter hit holds a vanished victim (PC 4334).
  if (f.held?.pose) return heldFrame(f.held.pose, f.held.flags, f.who);
  if (f.who === 'fivetimes' && f.opening && f.branch) {
    if (f.branch === 18130 && f.age < 60) {
      const pose = animationFrame(f.branch, f.age, f.who);
      return { ...pose, dy: pose.dy - Math.round(commanderHeight(f.age)) };
    }
    // The VS panels normally conceal these setup frames. B.R. omits
    // the panels, so keep the landing spot empty on both routes.
    const setup = parseInt(String(f.branch), 10);
    if (setup >= 44 && setup <= 53 && f.age < 100)
      return animationFrame(44, 0, f.who);
  }
  // A rolled branch that jumps on draws its reaction's clip past its own
  // displays: ANMC P's Chuck Twis + 12 enters his spin (132, PC 1722).
  if (
    f.branch &&
    !(
      f.action !== 'script' &&
      script(f.branch, f.who).end === 'jump' &&
      f.age >= animationDuration(f.branch, f.who)
    )
  )
    return animationFrame(f.branch, f.age, f.who);
  return clipPose(
    shown(f),
    f.action === 'jump' ? f.airAge : f.age,
    f.who,
    clipEx(f),
    yowai(f),
  );
}
// The VS opening cut-in's screen-space 1P banner anchor and z planes. A
// story/B.R. round spawns no 2P face, so variable 2 never picks that intro.
export const vsIntroCutIn = (event: {
  flags: number;
  x: number;
  y: number;
  z: number;
}) =>
  (event.flags & 0x40) !== 0 &&
  (event.flags & 4) !== 0 &&
  (event.flags & 3) === 2 &&
  event.z >= 124 &&
  event.z <= 127 &&
  event.x === 0 &&
  event.y === 270;
export const newEffect = (
  fields: Partial<Effect> & Pick<Effect, 'clip' | 'who'>,
): Effect => ({
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  ax: 0,
  gravity: 0,
  facing: 1,
  age: 0,
  z: FIGHTER_Z + 1,
  owner: 0,
  slot: -1,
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
export const fighter = (
  x: number,
  facing: -1 | 1,
  who: Who = 'ryuko',
): Fighter => ({
  who,
  x,
  y: 0,
  vx: 0,
  vy: 0,
  gravity: 0.24,
  hp: lifeOf(who),
  maxHp: lifeOf(who),
  maxStock: stocksOf(who),
  enGainMultiplier: 1,
  lost: 0,
  lostDelay: 0,
  bar: { x, y: 0 },
  facing,
  action: 'idle',
  age: 0,
  airAge: 0,
  jump: 0,
  hitStop: 0,
  stopInput: null,
  connected: false,
  struck: 0,
  contactsTaken: 0,
  recoilIndex: 0,
  rapidHits: 0,
  hits: 0,
  damage: 0,
  power: 0,
  stock: 0,
  fired: -1,
  ax: 0,
  box: null,
  boxes: [],
  responses: [],
  onHit: 0,
  onGuard: 0,
  onLand: 0,
  onWall: 0,
  onClash: 0,
  window: null,
  color: NORMAL_COLOR,
  trail: null,
  entered: null,
  fader: null,
  black: { shown: 'none', left: 1 },
  held: null,
  bare: false,
  contact: 0,
  reaction: 0,
  striker: null,
  caught: null,
  grabbed: null,
  cast: 0,
  reached: [],
  broke: null,
  struckBy: null,
  target: null,
  enemies: -1,
  toward: facing,
  present: true,
  shown: true,
  points: 0,
  downed: false,
  z: FIGHTER_Z,
  branch: null,
  copy: null,
  slideBase: 0,
  face: -1,
  variables: {},
  clock: null,
  form: null,
  marks: [],
  markAt: null,
  markExit: null,
  charge: null,
  stunAt: null,
  stunTicks: 0,
  stunStars: null,
  fuse: null,
  timed: null,
  armour: 0,
  armourFlash: null,
  super: false,
  entry: 0,
  memory: null,
  phase: null,
  recording: null,
  wake: {
    waiting: [],
    gapped: -Infinity,
    stood: null,
    trail: null,
    pace: 1,
    mirrored: false,
  },
  vault: null,
  locals: {},
  stopped: 0,
  transfer: 0,
  moving: 0,
  pending: null,
});

// Routine 0x40e6f0 carries full gauges into stock, up to the fighter's
// cap (its effective `maxStock`, HPA-767), and borrows stock back; none at
// the start (+0x7cc2).
export function addPower(f: Fighter, amount: number) {
  // Authored (HPA-858): a route-tough seat's positive gain doubles; costs
  // and drains pass through native, as do the direct op-0x10 stock adds
  // that never come through here.
  f.power += amount > 0 ? amount * f.enGainMultiplier : amount;
  while (f.power < 0) {
    if (f.stock === 0) f.power = 0;
    else {
      f.stock--;
      f.power += perStockOf(f.who);
    }
  }
  while (f.power >= perStockOf(f.who) && f.stock < f.maxStock) {
    f.power -= perStockOf(f.who);
    f.stock++;
  }
  if (f.stock >= f.maxStock) {
    f.stock = f.maxStock;
    f.power = 0;
  }
}

// A stage object restarts the action it began in, and scrolls by that
// action's start record (0x41221d).
export const stageScroll = (stage: Stage, home: number) => {
  const [x, y] = (STAGES[stage].scroll as Record<number, number[]>)[home];
  return { home, x, y };
};
// Round setup (0x408c3f) makes each stage object (0x406610) at the stage's
// top left, owned by no player; it first steps in the tick's pass.
// 0x406570: the first slot no live object holds.
export const firstFree = (objects: Effect[]) => {
  const taken = new Set(objects.map((e) => e.index));
  let index = 2;
  while (taken.has(index)) index++;
  return index;
};
export const stageObjects = (stage: Stage) =>
  STAGES[stage].objects.map(({ action, z }, i) =>
    newEffect({
      clip: action,
      who: stage,
      age: -1,
      y: -920 * 1.5,
      z,
      owner: -1,
      index: 2 + i,
      stage: stageScroll(stage, action),
    }),
  );

// The HUD faces' points in viewport coordinates, KGT 72's and 73's (31, 36)
// and (609, 36) (0x409f84, 0x409ff6), which their objects keep to.
export const HUD_FACES: Spawner[] = [31, 609].map((x) => ({
  x: x * 1.5,
  y: 36 * 1.5,
  facing: 1,
  screen: true,
  z: 0x65,
}));
