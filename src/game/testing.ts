// Test helpers. Ryuko's moves play from their own timelines, entered by
// source action; these name the ones the tests drive, and the objects they
// spawn (the axe, DST's missiles).
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { it } from 'vitest';
import type { ObjectKey, Script, ScriptEvent } from './animations';
import { CHARACTERS } from './characters';
import type { Who } from './characters';
import { fighterPose, HUD_FACES } from './matchActors';
import { firstStrike } from './matchReactions';
import { Match } from './match';
import type { Effect, Fighter, Input, Spawner } from './matchTypes';
import { memoryRow } from './rules/memory';

// For the tests that read the exported PNGs and WAVs in public/assets/. They
// check what `bun run assets` wrote, so `bun run validate` is the local gate
// for them. GitHub Actions has only the generated JSON and fixtures, so CI
// skips these checks. The pre-commit suite does not import this module.
export const itWithArt = it.skipIf(!!process.env.CI);

const checkout = fileURLToPath(new URL('../../', import.meta.url));

// The exporter fingerprint of the checkout at `root`, as
// scripts/fingerprint.sh, the one place it is worked out, prints it. export_assets.py's exporter() runs the same script.
export const exporterSha = (root = checkout) =>
  execFileSync('bash', [join(root, 'scripts/fingerprint.sh')], {
    encoding: 'utf8',
  }).trim();

// The shards a fighter with a move memory holds, in the order he met them: its
// row without the empty places.
export const filled = (f: Fighter) =>
  memoryRow(f)!.filter((shard) => shard.state !== 'empty');

export const RYUKO = {
  fall: 7,
  doubleJump: 10,
  doubleJumpF: 11,
  doubleJumpB: 12,
  dash: 13,
  backdash: 14,
  dashLand: 15,
  airDash: 16,
  airBackdash: 17,
  punch: 178,
  punchHit: 179,
  punch2: 180,
  punch3: 181,
  airPunch: 182,
  airDashPunch: 183,
  doubleJumpPunch: 184,
  crouchPunch: 185,
  kick: 186,
  kickHit: 187,
  kick2: 188,
  kick3: 189,
  kick3Repeat: 190,
  airKick: 191,
  airDashKick: 192,
  doubleJumpKick: 193,
  crouchKick: 194,
  hitUp: 200,
  hitUpRecover: 201,
  hitUpJump: 202,
  grab: 196,
  throw: 197,
  exChange: 204,
  norChange: 205,
  drill: 207,
  airDrill: 208,
  airDrillSpin: 209,
  airDrillSpin2: 210,
  airDrillSpin3: 211,
  drillLand: 212,
  dst: 214,
  dstHit: 215,
  dstMissile: 218,
  dstFar: 220,
  evilDst: 221,
  evilDstHit: 222,
  evilDstFar: 224,
  axeBusy: 225,
  axeThrow: 226,
  axe: 227,
  axeHit: 230,
  exFire: 231,
  iori: 246,
  iori2: 247,
  iori3: 248,
  cpuIori: 410,
  cpuIoriRecover: 411,
  counterHit: 174,
  airNoSuper: 250,
  noSuper: 251,
  // Action 254: a super cancelling IORI spends two stocks here.
  superCancel: 254,
  musashi: 256,
  musashiHit: 257,
  airGetterBeam: 263,
  getterBeam: 264,
  scGetterBeam: 265,
  evilBeam: 278,
  scEvilBeam: 279,
  airEvilBeam: 280,
  blackRush: 286,
  megaBeam: 292,
  megaBeamHit: 294,
  changeAttack: 319,
  changeAttackHit: 320,
  efs: 331,
  efsCancel: 332,
} as const;

// The scripts of `who`'s export, by key, which a test can add moves to that
// only it gives a fighter (and take away after: the test files share one
// module graph).
export const scriptsOf = (who: Who) =>
  CHARACTERS[who].scripts as unknown as Record<string, Script>;

// A script of one blank display per entry of `ticks`, with `events` (each at
// its own tick) and, for `loop` a frame number, playing on from that frame:
// a move written as a fighter's moves.json writes it, for the tests of a match
// rule that give two fighters a tiny move of its own, with nothing of any
// fighter's real moves in it (rules/marks.test.ts, charge.test.ts,
// stun.test.ts).
export function made(
  who: Who,
  ticks: number[],
  events: object[],
  loop = -1,
): Script {
  // Any one drawing will do: these tests read positions and what plays.
  const image = Object.values(scriptsOf(who))[0].frames[0].image;
  const frames = ticks.map((duration, i) => ({
    pc: 0,
    image,
    packed_image: image,
    duration,
    dx: 0,
    dy: 0,
    flip_x: false,
    flip_y: false,
    ignore_facing: false,
    extra_bytes: '',
    width: 10,
    height: 10,
    t: ticks.slice(0, i).reduce((a, b) => a + b, 0),
    body: [],
  }));
  // As the exporter writes it: a looping move replays the events from its loop
  // frame's tick on, so the events before that run once.
  const first = (events as { t: number }[]).findIndex(
    (e) => e.t >= (frames[loop]?.t ?? 0),
  );
  const loopEvent = first < 0 ? events.length : first;
  return {
    frames,
    events: events as ScriptEvent[],
    loop,
    end: loop < 0 ? 'end' : 'loop',
    next: null,
    ...(loop >= 0 && { loopEvent }),
  } as unknown as Script;
}

// What a fighter plays: a timeline's source action, or a clip action.
export const playing = (f: Fighter) =>
  f.action === 'script' ? f.branch : f.action;

// Enters a source action (at `offset`, as a jump does) as a command does,
// then runs its records through `age` without moving anyone, so a test can
// start a move mid-timeline. Entered between steps, its first tick skips the
// hit test (the next step runs its second first), so a box living on that
// tick alone never meets: those tests enter through the command (TTRO's and
// ASTROMAN's CC).
export function enter(
  match: Match,
  f: Fighter,
  index: number,
  age = 0,
  offset = 0,
) {
  const m = match as unknown as {
    enterSource(f: Fighter, index: number, offset: number): void;
    fireEvents(f: Fighter): void;
  };
  m.enterSource(f, index, offset);
  while (f.age < age) {
    f.age++;
    m.fireEvents(f);
  }
}

// The tick before a move's first strike (its first op 0x18 box).
export function strike(match: Match, f: Fighter, index: number) {
  enter(match, f, index, firstStrike(f.who, index, 'ryuko').from - 1);
}

// Puts a fighter at `age` of an action: one of Ryuko's moves through its
// timeline, or a clip action.
export function pose(match: Match, f: Fighter, action: string, age: number) {
  if (action in RYUKO)
    enter(match, f, RYUKO[action as keyof typeof RYUKO], age);
  else Object.assign(f, { action, age });
}

// The source action of a timeline key ("181+11" is 181).
export const base = (key: ObjectKey | null) =>
  Number(String(key).split('+')[0]);

// A fighter's move by name: one of RYUKO's, counting the branches its
// timeline jumps to within the same action ("181+11" is punch 3), or its
// clip action.
export function named(f: Fighter): string {
  if (f.action !== 'script') return f.action;
  const index = base(f.branch);
  const found = Object.entries(RYUKO).find(([, i]) => i === index);
  return found ? found[0] : String(f.branch);
}

// The match's objects but those keeping to the HUD faces (spawnFaces), which
// every round outside a story has, and the VS CHARGE each player starts with
// in a match with no intro.
export const fightObjects = (match: Match) =>
  match.effects.filter(
    (e) =>
      !HUD_FACES.some((face) => face === e.follow?.parent) &&
      base(e.clip) !== CHARACTERS[e.who as Who]?.charge,
  );

// A sparse schedule has a known last press. Keep the full window for an
// opaque callback, even if it supplies no buttons for many ticks.
type MoveInput = ((t: number) => Input) & { last?: number };

export const presses = (keys: Record<number, Input>): MoveInput =>
  Object.assign((t: number) => keys[t] ?? {}, {
    last: Math.max(0, ...Object.keys(keys).map(Number)),
  });

export function lastPress(...inputs: MoveInput[]) {
  let last = 0;
  for (const input of inputs) {
    if (input.last === undefined) return undefined;
    last = Math.max(last, input.last);
  }
  return last;
}

// The caller steps and records each tick before we look for recovery.
// With no known endpoint observe the entire window, including ongoing moves.
export function* moveTicks(
  match: Match,
  limit: number,
  lastInput: number | undefined,
) {
  for (let t = 0; t < limit; t++) {
    yield t;
    if (
      lastInput !== undefined &&
      t >= lastInput &&
      !match.freeze &&
      !match.winner &&
      match.fighters.every(
        (f) => f.action === 'idle' && !f.pending && !f.hitStop,
      ) &&
      !fightObjects(match).length
    )
      return;
  }
  if (lastInput === undefined) return;
  const state = match.fighters.map((f) => ({
    who: f.who,
    action: f.action,
    branch: f.branch,
    pending: f.pending,
    hitStop: f.hitStop,
  }));
  const effects = fightObjects(match).map((e) => [e.owner, e.clip]);
  throw new Error(
    `Move did not settle in ${limit} ticks (last input ${lastInput}): ` +
      JSON.stringify({
        state,
        effects,
        freeze: match.freeze,
        winner: match.winner,
      }),
  );
}

// A fighter's objects of one source action, its branches included.
export const objects = (match: Match, index: number, owner?: number) =>
  match.effects.filter(
    (e) => base(e.clip) === index && (owner === undefined || e.owner === owner),
  );

// Spawns one of fighter `owner`'s objects at a stage position as op 0x04
// does, in slot `slot` or in none; it first steps at the next tick. `offset`
// names a branch of the action (YINAN's 21 + 22 is index 21, offset 22).
export function spawn(
  match: Match,
  owner: number,
  index: number,
  { x, y, facing = 1 }: { x: number; y: number; facing?: -1 | 1 },
  slot?: number,
  offset = 0,
): Effect {
  const m = match as unknown as {
    spawnObject(parent: Spawner, owner: number, event: object): void;
  };
  const before = new Set(match.effects);
  m.spawnObject(
    { x, y, facing, branch: match.fighters[owner]?.branch },
    owner,
    {
      flags: slot === undefined ? 5 : 1,
      action: index,
      offset,
      x: 0,
      y: 0,
      slot: slot ?? 0,
      z: 0,
    },
  );
  return match.effects.find((e) => !before.has(e))!;
}

// A Vs. CPU intro, which the title's demos play with global 3 at 0: 開始時
// jumps to 開始時 BR. It steps `who`, as player 1 against Zoma, until it
// idles, recording the timelines it plays, each tick's image and height,
// the sounds it cues by tick and the objects it spawns.
export function brIntro(
  who: Who,
  seed = 0,
  input: (t: number) => Input = () => ({}),
) {
  const match = new Match('cpu', true, seed, [who, 'zoma']);
  const f = match.fighters[0];
  const [path, images, heights] = [[], [], []] as [
    ObjectKey[],
    number[],
    number[],
  ];
  const sounds: [number, number][] = [];
  const objects = new Set<ObjectKey>();
  let ticks = 0;
  while (f.action === 'script') {
    match.step(input(ticks++));
    for (const { owner, index } of match.sounds)
      if (owner === 0) sounds.push([ticks - 1, index]);
    for (const e of fightObjects(match)) if (e.owner === 0) objects.add(e.clip);
    if (f.action !== 'script') break;
    if (path.at(-1) !== f.branch) path.push(f.branch!);
    images.push(fighterPose(f).image);
    heights.push(f.y);
  }
  return { match, f, path, images, heights, sounds, objects, ticks };
}

// LIZARD's chuck sup on side `side`, catching `victim` at 1 life as it jumps:
// the victim's path until the round can end, and the sounds and screen
// objects of the tick it took its seventh.
export function chuckKO(side: number, victim: Who) {
  const match = new Match(
    'practice',
    false,
    3,
    side ? [victim, 'lizard'] : ['lizard', victim],
  );
  const lizard = match.fighters[side];
  const other = match.fighters[1 - side];
  other.x = lizard.x + 90 * lizard.facing;
  other.hp = 1;
  lizard.stock = 3;
  const step = (mine: Input, theirs: Input) =>
    side ? match.step(theirs, mine) : match.step(mine, theirs);
  step({}, {});
  step({}, {});
  const path: unknown[] = [];
  let entry = {};
  for (let t = 0; t < 3000 && !match.resultReady; t++) {
    step(t ? {} : { musashi: true }, t === 50 ? { jump: true } : {});
    if (path.at(-1) === playing(other)) continue;
    path.push(playing(other));
    if (path.length === 7)
      entry = {
        sounds: match.sounds,
        screen: fightObjects(match)
          .filter((e) => e.screen)
          .map((e) => e.clip),
      };
  }
  return { match, path, entry };
}

// A fighter's KO as a blow of `by` ends it, through the match's own KO path,
// and with the draw order a loss of life leaves him (some KO chains read it).
export const knockOut = (match: Match, f: Fighter, by: Fighter) => {
  f.hp = 0;
  f.z = 0x3c;
  f.caught = by;
  (
    match as unknown as { knockOut(f: Fighter, wasOut: boolean): void }
  ).knockOut(f, false);
};
