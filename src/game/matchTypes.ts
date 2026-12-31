import type {
  Action,
  Color,
  ObjectKey,
  Pose,
  Quake,
  SourceEvent,
  TrailSpec,
} from './animations';
import type { Container, Who } from './characters';
import type { DummyBehavior } from './dummy';
import type { SUPER_CONTROLS } from './matchWorld';
import type { ArmourFlash } from './rules/armour';
import type { Clock } from './rules/clock';
import type { FormState } from './rules/giant';
import type { Echo, Recording } from './rules/echo';
import type { Fuse, Mark } from './rules/marks';
import type { Memory } from './rules/memory';
import type { Phase } from './rules/phase';
import type { Stars } from './rules/stun';
import type { Timed } from './rules/timed';
import type { Wings } from './rules/saiba';
import type { Vault } from './rules/vault';
import type { Dash, Wake } from './rules/wake';
import type { Charge } from './rules/charge';
import type { WindSetting } from './wind';

export type SuperControl = (typeof SUPER_CONTROLS)[number];
export type Control =
  | 'left'
  | 'right'
  | 'jump'
  | 'crouch'
  | 'punch'
  | 'kick'
  | 'hitUp'
  | 'iori'
  | 'guard'
  | 'dash'
  | 'drill'
  | 'axe'
  | 'throw'
  | 'dst'
  | 'cpuIori'
  | 'ex'
  | SuperControl;
// The CPU's command entry, written as 0x4115e3 does (cpu.ts).
export type Input = Partial<Record<Control, boolean>> & { command?: number };
export type Mode = 'practice' | 'cpu' | 'story';
// Free-practice settings (authored): the partner's behavior, stock topped up
// to three whenever a fighter is idle, and Ryuko's health held at 30%.
export interface PracticeOptions {
  partner: DummyBehavior;
  maxStock: boolean;
  lowHealth: boolean;
  // Live enemy HP bars (authored, HPA-972): a session option, off by
  // default, applied through TrainingScene.setPractice in every mode.
  enemyBars: boolean;
  // The whole-stage wind (authored, HPA-1050), off by default; the setting is
  // free practice's alone (rules/wind.ts roundWind).
  wind: WindSetting;
}
export interface Fighter {
  // Whose container the fighter plays: actions, art, sounds and tables.
  who: Who;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  hp: number;
  // Authored (HPA-767 cheats): the fighter's maximum life — `lifeOf(who)`
  // natively, scaled by the effective cheat snapshot — and its stock cap,
  // `stocksOf(who)` natively, 1P's `playerMaxEn / 100` under cheats.
  maxHp: number;
  maxStock: number;
  // Authored (HPA-858): the boss B.R. ANOTHER route's tough seats gain EN
  // doubly (addPower); every native path is 1.
  enGainMultiplier: number;
  // +0xdf25: life a loss took that a story's life bar still shows in red,
  // and +0xdf29, the steps before it drains (lifeBars).
  lost: number;
  lostDelay: number;
  // +0xdf41: where the player stood as its last unstopped step began, which
  // its life bar draws from (stepBar).
  bar: { x: number; y: number };
  facing: -1 | 1;
  action: Action;
  age: number;
  airAge: number;
  // The jump the takeoff entered: 0 up, 1 forward, 2 back (jumpClips); 3
  // the fall.
  jump: 0 | 1 | 2 | 3;
  hitStop: number;
  // The input word op 0x1a's stop saved (+0x4dfd83), while its flag
  // (+0x4dfd7f) holds.
  stopInput: Input | null;
  connected: boolean;
  // Damaging hits taken (+0xdf01, 0x40f807), which a run-out (0x412719) and
  // round set-up (0x411f35) clear.
  struck: number;
  // Damage decay counts each contact once, even when it displays several hits.
  contactsTaken: number;
  // The active recoil keeps its chain index until the next reaction starts.
  recoilIndex: number;
  // Consecutive rapid reactions, independent of preceding punches or kicks.
  rapidHits: number;
  hits: number;
  damage: number;
  power: number;
  stock: number;
  // Scripted (super) state: the last age whose events ran, op 0x01 horizontal
  // acceleration, the active op 0x18 box and op 0x17 responses, the op 0x02 hit
  // handler.
  fired: number;
  ax: number;
  box: ScriptBox | null;
  // Op 0x18 slots 1–7, by slot: Ryuko's repeat a box 2000 pixels down, for
  // objects' bodies.
  boxes: (ScriptBox | null)[];
  responses: number[];
  onHit: ObjectKey;
  // Op 0x02 slots 3 (guard) and 1 (landing): each a jump target, 0 for none.
  onGuard: ObjectKey;
  onLand: ObjectKey;
  // Slot 4 (+0x70): what a wall enters.
  onWall: ObjectKey;
  // Slot 5 (+0x74): what another side's box meeting one of its own enters
  // (clashBoxes).
  onClash: ObjectKey;
  // Op 0x1e's cancel window (+0xdf91): action changes keep it, and the
  // return to neutral clears it (0x411b0c). Zoma's moves read it.
  window: Window | null;
  // Op 0x23 and 0x25: action changes (0x410cf0) keep them. `entered` is the
  // display whose events last ran.
  color: Color;
  trail: Trail | null;
  entered: Pose | null;
  fader: Fader | null;
  // Action 43 'Black', which the round intro spawns for each player (PCs
  // 300/325): showing nothing, its panel opaque, or its panel at 50%, for
  // `left` more ticks.
  black: { shown: 'none' | 'opaque' | 'half'; left: number };
  // Set on a fighter held by a super: op 0x07's pose, flags, holder offset,
  // and (for CHAOS retirement cleanup) the holding fighter.
  held: {
    pose: number;
    flags: number;
    x: number;
    y: number;
    holder?: Fighter;
  } | null;
  // Op 0x07 cleared its body boxes (0x40e550), which only its own op 0x19s
  // set again, as the next action it enters runs them.
  bare: boolean;
  // The cancel counter (+0xdf85): op 0x18 arms it with r[10] bit 0 or
  // disarms it (0x412d2b, 0x412d37), and a contact by any of the player's
  // boxes, its objects' too, raises an armed one to 2 (0x40f384), which an
  // op 0x1e mode 1 window needs (0x41194d). A run-out (0x412713, runOut
  // and the free state's) and a window's cancel (0x4119f7) clear it; other
  // action changes keep it: the free state's moves (0x411a01), an air
  // reaction's landing (0x4124c3) and op 0x0a jumps, until the next op 0x18.
  contact: number;
  // The op 0x20 branch this reaction rolled on entry, drawn instead of its
  // clip, or the op 0x16 branch EX Fire's charge took, run instead of its
  // timeline.
  branch: ObjectKey | null;
  // Authored (HPA-973): the match tick DoraEmon's 突進 cast (338 or 339)
  // entered, while its 100-tick strike-and-grab guard still runs; the
  // follow-up handler branches keep it and any other action drops it.
  pierceCastTick?: number;
  // Authored (HPA-1236): set by a seat's opening (開始時) until the fighter
  // leaves `script`; on a stage wider than 1280 its stage walls are the
  // middle 1280's meanwhile (match.ts, wallsOf).
  opening?: boolean;
  // The victim's own copy this reaction plays (copyOf): drawn, rolled and
  // entered in place of its clip.
  copy: number | null;
  // Raw velocity J atttack 2's op 0x01 sets the jump hit sliding at, which
  // its slide adds to (enterPending).
  slideBase: number;
  // Where a result branch's check that jumped out of a call returns, as an
  // object's does (Effect's resume).
  resume?: { clip: ObjectKey; t: number; skip: number };
  // The cycle of the HUD face (action 70's object variable 0) from EX mode's
  // first tick, or −1.
  face: number;
  // Op 0x1f's player variables by number (0x4dfa75 + player). Ryuko's: 0 is
  // EX mode (exMode), 1 is 10 after a double jump and 20 in an air dash, 6 is
  // 100 through an IORI stage, 12 is 10 from EX Fire 2 (232, PC 3364) until
  // EX Fire (231, PC 3341) or its shot's hit (235, PC 3438) clears it, and
  // 14 (selector 0x4e) is 100 through a super, which darkens the stage
  // (MASA's, 3-TIMES's and ZENKA's 13, darkening).
  // Zoma's 0 counts his bombs, ten each, and 6 marks DRAGON.
  variables: Record<number, number>;
  // Authored (HPA-1356): SHUWA's three-minute clock (rules/clock.ts).
  clock: Clock;
  // Authored (HPA-1357): SHUWA's giant form (rules/giant.ts).
  form: FormState;
  // Authored (HPA-1267): the floor marks it owns, oldest first, the one its
  // move last took its position from, and the x that `place` has put it at
  // from there, kept inside the walls (rules/marks.ts).
  marks: Mark[];
  markAt: Mark | null;
  markExit: number | null;
  // Authored (HPA-1267): the charge it has stuck to an opponent
  // (rules/charge.ts), and the stun's (planted or dazed): the tick it last
  // began, how long it lasts and the stars a dazed fighter shows (rules/stun.ts).
  charge: Charge | null;
  stunAt: number | null;
  stunTicks: number;
  stunStars: Stars | null;
  // Authored (HPA-1267): the fuse it has lit (rules/marks.ts), which blasts
  // every mark it owns when it burns down, and the timed state it is in
  // (rules/timed.ts).
  fuse: Fuse | null;
  timed: Timed | null;
  // Authored (HPA-1008): whether his armour is on, as 0 (off) or 1 + the ticks
  // it has left to linger, and the flash that shows it going on or off, which
  // only the screen draws (rules/armour.ts).
  armour: number;
  armourFlash: ArmourFlash | null;
  // Authored (HPA-1357): whether the fighter is in a super, from the command
  // that entered one until he leaves `script`; a hit of his on a giant reads it.
  super: boolean;
  // Authored (HPA-1009): the command entry (1-based, commands.ts) he is in,
  // from the command that entered it until he leaves `script` (a chain's and a
  // three-step skill's later steps keep the first's), or 0; the objects he
  // spawns take it (`Effect.entry`). And the moves that opened him up, if his
  // spec asks for a memory (rules/memory.ts).
  entry: number;
  memory: Memory | null;
  // Authored (HPA-1010): the phase a life mark has put him in, once a round
  // (rules/phase.ts).
  phase: Phase | null;
  // Authored (HPA-1010): the last move of his spec's afterimage he began
  // (rules/echo.ts).
  recording: Recording | null;
  // Authored (HPA-1080): the afterimages that wait for his call (rules/wake.ts).
  wake: Wake;
  // Authored (HPA-1080): the leap over an opponent he is in (rules/vault.ts).
  vault: Vault | null;
  wings?: Wings;
  gale?: boolean;
  // The object's own variables (+0x131, op 0x1f below selector 0x40):
  // YINAN's Fist S and p90 count their passes in 0.
  locals: Record<number, number>;
  // +0x15e bits 0–3: a hit sets 8 and a guard 12 (0x40f7a8, 0x40f6a2), a
  // hold 0xa (0x413020). Action changes (0x410cf0) keep them until the
  // fighter returns to neutral. `striker` (+0xdefd): the opponent's own box
  // ('body', 0x40f8a4) or an object following it ('object', 0x40f8ac).
  reaction: number;
  striker: 'body' | 'object' | null;
  // +0xdef9: what a contact of a player's own box last joined this one to
  // (0x40f2da, 0x40f2e0): the other player, or the object whose body its box
  // met. Only the round's setup clears it (0x411f7c), so ops 0x07 and 0x14
  // reach it long after.
  caught: Fighter | Effect | null;
  // Authored (B.R. CHAOS multi-catch): the fighter the move he plays first
  // caught with a grab of his own body, the only one that move, his objects
  // included, meets until it ends (rules/grab.ts). Cleared as the move ends (as
  // he leaves `script`, or a command begins another): the next one may grab
  // anyone.
  grabbed: Fighter | null;
  // Counts his moves, up where `grabbed` clears: an object keeps the count it was
  // made under (`Effect.cast`), which tells the grabbing move's from an earlier
  // one's.
  cast: number;
  // Authored (HPA-1010): the fighters his own boxes landed on, unguarded, in the
  // last hit test, which a `daze` in the hit handler that test queued stuns:
  // each of them, and not the one he last met (`caught`), nor the owner of an
  // object he met.
  reached: Fighter[];
  // Authored (HPA-1010): the fighter whose phase (rules/phase.ts) took him out of
  // the hold this one's move had on him: its later holds and takes find nobody,
  // and end it (Match.finds). Set only on one in a move, and cleared as it
  // leaves its script.
  broke: Fighter | null;
  // +0xdefd's player: whose box, or object following it, last struck this
  // one (0x40f8a4, 0x40f8ac).
  struckBy: Fighter | null;
  // +0xdf69: the nearest player it fights, which it faces, measures its
  // commands' near and far from and plays its CPU against (retarget); and
  // the players it fights (+0xdfb7, a bit each): every other one in VS
  // (0x411cc0 clears only its own bit, which no check reads).
  target: Fighter | null;
  enemies: number;
  // +0xdf51: which way the target lies, which the input word and the free
  // state's facing take.
  toward: -1 | 1;
  // +0x2238 and +0xe00f: whether the player has entered, which a story's
  // waiting slot hasn't, and whether it has shown a display since, which one
  // stopped for its entry's seconds hasn't. Neither is targeted (0x40e5f7),
  // struck, pushed or drawn before.
  present: boolean;
  shown: boolean;
  // +0xdfbb: a story's points, which KOs (knockOut) and a time-up
  // (storyResult) score; 100 ends the round (0x408ef1).
  points: number;
  // Authored: this fighter has fallen to 0 life — knockOut marks it even
  // when its lose action revives it before the run loop can read the 0; a
  // brawl's win counts a revived hostile once it has fallen, not while it
  // stands again.
  downed: boolean;
  // Priority (+4): the step and the draw take it at the tick's start. Each
  // contact and ops 0x07/0x14 set it about its plane's base (0x41f130), and
  // a KO drops it to 0x3c (0x40e8cd).
  z: number;
  // Distance the walls stopped this tick, and player +0xdf49: x the next
  // motion step adds (0x40fa09).
  stopped: number;
  transfer: number;
  // What the motion pass (travel) does with an engine action this tick: add
  // its velocity, or move it so far along the ground. Scripts add theirs.
  moving: 'velocity' | number;
  // The next action (+0x38), which the next step enters (enterPending).
  pending: Pending | null;
}
// What a contact, an op 0x14 or a loss queues: a reaction, with its op 0x1a
// stops for the victim and the striker, the striker's op 0x15 power and the
// victim's own action its response named; or the striker's own hit or guard
// handler.
type Pending =
  | {
      action: Action;
      stop: number;
      attackerStop: number;
      power: number;
      own?: number;
    }
  | { key: ObjectKey };
type Window = Extract<SourceEvent, { op: 'window' }>;
// A settled fighter keeps its seat while the scene retains its final art.
export interface Corpse {
  fighter: Fighter;
  palette: number;
  order: number;
  color: Color;
  poseDirty?: boolean;
}
export interface ScriptBox {
  x: number;
  y: number;
  w: number;
  h: number;
  damage: number;
  kind: number;
}
// What spawns an object: a fighter or another object.
export type Spawner = {
  x: number;
  y: number;
  facing: -1 | 1;
  screen?: boolean;
  z?: number;
  who?: Container;
  stage?: Effect['stage'];
  super?: boolean;
  // The scripted action a fighter spawner was playing, if it was.
  branch?: ObjectKey | null;
  // The originating action an object spawner inherited, if it was one.
  originBranch?: ObjectKey;
  impact?: number;
  spark?: Effect['spark'];
  // Authored (HPA-1009): the command entry its spawner was in.
  entry?: number;
  cast?: number;
  mark?: Mark;
  burst?: boolean;
  // Authored (HPA-1010): the afterimage it belongs to (rules/echo.ts).
  echo?: Echo;
};
// Spawned source objects, positioned like characters by the renderer, each
// running its flattened timeline: spawns, motion, boxes.
export interface Effect {
  // Strikes assigned to one of a volley of shots or called copies.
  strikes?: number;
  clip: ObjectKey;
  // The owner's container, which holds the object's action.
  who: Container;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  gravity: number;
  facing: -1 | 1;
  age: number;
  // Priority (+4, 10–127): the step pass (0x404d4c) and the draw (0x404df1)
  // take objects by it, lowest first, the fighters at 0x50.
  z: number;
  // Owning fighter, and the owner's object slot (r[12]) it holds, or −1.
  owner: number;
  slot: number;
  // Its place in the object table (0x4701e0), past the players' 0 and 1.
  index: number;
  // Op 0x04 flag 0x40: viewport coordinates instead of the stage.
  screen: boolean;
  // Op 0x04 flag 0x20 (+0x28 bit 0x20000000): the parent it keeps to, at the
  // op's offset (+0x12d/+0x12f).
  follow: { parent: Spawner; x: number; y: number } | null;
  box: ScriptBox | null;
  boxes: (ScriptBox | null)[];
  responses: number[];
  connected: boolean;
  // Op 0x1a's stop ticks (+0x40) for an object following a stopped player.
  hitStop: number;
  color: Color;
  trail: Trail | null;
  // Its own variables (+0x131), zeroed as it spawns.
  locals: Record<number, number>;
  // Op 0x02 handlers: what a hit (slot 2) or a guard (slot 3) enters.
  onHit?: ObjectKey;
  onGuard?: ObjectKey;
  // Slot 1: what landing on the floor enters (0x41241c).
  onLand?: ObjectKey;
  // Slot 5 (+0x74): what another side's box meeting one of its own enters
  // (clashBoxes).
  onClash?: ObjectKey;
  // Authored (HPA-1267): what its owner setting its charge off enters (slot 7,
  // rules/charge.ts).
  onSet?: ObjectKey;
  // The handler a contact queued (+0x38), which the next step enters.
  pending?: ObjectKey;
  // Authored (HPA-1360): what holding through a super's freeze took off it
  // (rules/freeze.ts), given back when the freeze ends.
  held?: Pick<Effect, 'box' | 'boxes' | 'vx' | 'vy' | 'ax' | 'gravity'>;
  flight?: { from: number; range: number };
  // Authored (HPA-1050): a gale-stall record, made for an upwind shot only
  // (rules/wind.ts): how far it has flown into the wind, its growing fall,
  // and whether it has stalled past WIND.stall.
  wind?: { travel: number; fall: number; stalled: boolean };
  // The scripted action of the fighter that spawned it, captured then: an
  // effect outliving that move still draws its originating variant.
  originBranch?: ObjectKey;
  // The hit response that started this spark and its child effects.
  impact?: number;
  // The strike box can change before the spark's first drawing.
  spark?: { kind: number; blocked: boolean };
  // Authored (HPA-1357): whether a super made it, as a hit by it ends a giant
  // (rules/giant.ts). Set as it spawns, from its spawner (a fighter's mark or
  // an object's own).
  super?: boolean;
  // Authored (HPA-1009): the command entry its owner was in when it was made,
  // which the move memory reads as the move it belongs to.
  entry?: number;
  // Authored: its owner's `cast` when it was made (rules/grab.ts).
  cast?: number;
  // Authored (HPA-1267): the floor mark it draws (its spawner's, or the one a
  // mark event made it for), and the closing script (handler slot 6) it
  // enters when that mark closes (rules/marks.ts).
  mark?: Mark;
  onClose?: ObjectKey;
  // Authored (HPA-1267): it came of a fuse, so its mark closing does not end
  // it (rules/marks.ts); and the move of its owner it ends with, or `state`
  // for its owner's timed state, once a `bind` event set it (rules/bound.ts).
  burst?: boolean;
  bound?: ObjectKey | 'state' | null;
  // Authored (HPA-1010): the afterimage it is, or is spawned by (rules/echo.ts):
  // the same one for its body, the effect it stands in, and everything it
  // spawns.
  echo?: Echo;
  // Authored (HPA-1080): a called afterimage of its owner's wake on its way
  // (rules/wake.ts).
  dash?: Dash;
  // Called copies and FIVE-POINT COMET's shockwave hit each fighter once.
  met?: Fighter[];
  // Bystanders a grabbing move's object has struck since its box last armed:
  // they do not use the box up, which stays for the victim (rules/grab.ts).
  splashed?: Fighter[];
  // Where a check that jumped out of a call returns once its target runs
  // out (0x4125ea): the timeline, its tick and the events to pass over.
  resume?: { clip: ObjectKey; t: number; skip: number };
  // A stage object: the action it restarts and its scroll percentages.
  stage?: { home: number; x: number; y: number };
  // Object type 7 (0x40ab10), a victim's hit count: the count it shows
  // (+0x156), whose count it watches (+0x15e) and its steps (+0x15a).
  counter?: { count: number; victim: Fighter; steps: number; striker: Who };
  // The label and all its digits share one count, even in a crowd.
  glyphOf?: Effect['counter'];
}
// Op 0x25's slot (+0x151; 100 samples at 0x447f80 + 0x650 each): the
// countdown and the samples to draw, oldest first.
export interface Trail {
  spec: TrailSpec;
  counter: number;
  samples: { x: number; y: number; facing: -1 | 1; pose: Pose }[];
}
// One axis of op 0x0e's shake (0x447da9 x, 0x447dbd y), which 0x40c9e0
// steps once per drawn frame (0x404dd0, after the frame's ticks): `left`
// counts down from `frames`, and the offset decays (type 1), grows (2),
// holds (3) or is rand() % amplitude (4), then flips sign on odd frames
// (0x4456fc counts them). The last frame zeroes it.
export type ShakeAxis = Quake & { offset: number; left: number };
// Op 0x0e's fader for one player (0x4dfd93 + player × 0xe03f): 0x40ca90
// writes r, g, b and fade over the colour of every object of that player
// while `left` runs. Type 1 blends from `start` toward the target as `left`
// falls; type 2 also shows `start` on odd drawn frames, and type 3 draws at
// a random point between the two (scene.ts).
export interface Fader {
  type: number;
  start: Omit<Color, 'mode'>;
  target: Omit<Color, 'mode'>;
  left: number;
  ticks: number;
}
