// New MVP rules. These are intentionally separate from recovered idle semantics.
import ui from './generated/ui.json';
import {
  animationDuration,
  animationFrame,
  entryColor,
  NORMAL_COLOR,
  eventsAt,
  exported,
  idlePower,
  pushboxes,
  POSE_EVENTS,
  script,
  skippedBy,
  yowaiKey,
} from './animations';
import type {
  Action,
  AnimatedAction,
  BodyBox,
  Color,
  ObjectKey,
  Quake,
  ScriptEvent,
  SourceEvent,
} from './animations';
import {
  CHARACTERS,
  countersOf,
  isVoiceSound,
  superGateOf,
  twinOf,
  lifeOf,
  neutralTestsOf,
  responseEffectsOf,
  responsesOf,
  SEAT_GATES,
  twin,
} from './characters';
import type { FighterData, Stage, Who } from './characters';
import { middleShift, STAGE_CATALOG, STAGE_ORDER } from './stages';
import {
  BACK_DASH,
  commanded,
  entriesOf,
  inject,
  inputWord,
  KEYS,
  nearOf,
  scan,
} from './commands';
import { CPU_CONTROLS, CPU_LEVEL, CPU_TABLES, CpuVM } from './cpu';
import { DEFAULT_CHEATS, normalizeCheats } from './cheats';
import type { CheatOptions } from './cheats';
import { lifeAmountOf } from './life';
import { dummyInput } from './dummy';
import {
  DRESS_TICK,
  dressLife,
  FIGHT_LIFE,
  FIGHT_TICK,
  NEXT_ROUND_TICKS,
  openingLife,
  openingObjects,
  PERFECT_TICK,
  resultLife,
  roundEndTick,
  ROUND_END_TICKS,
  storyEndTick,
  storyFightTick,
  WIN_TICK,
} from './hud';
import {
  clockDamage,
  clockPressed,
  clockRead,
  clockStep,
  clockWrite,
  lampState,
} from './rules/clock';
import {
  formBrain,
  formEnd,
  formHit,
  formHolds,
  formSpares,
  formStep,
  formWhiffs,
  isGrab,
  superPressed,
} from './rules/giant';
import { binds, boundLost, boundTo } from './rules/bound';
import { freezeCatch, freezeHold } from './rules/freeze';
import {
  crowdedPiercer,
  piercerHolder,
  piercerPending,
  STAGE_PIERCER,
  PIERCER_IMPACT,
} from './rules/piercer';
import { leavesHeld, ofGrab, oneGrab, opensHold } from './rules/grab';
import {
  wingMove,
  novaChip,
  wingsBegin,
  wingsStep,
  foldWings,
  windReaches,
  wingHit,
  placeScratch,
  overshadow,
  galeHit,
  gustHold,
  launch,
  flightStep,
  turningWind,
} from './rules/saiba';
import { roundWind, updateStoryWind, windPush, windShot } from './rules/wind';
import { WIND_OFF } from './wind';
import type { Wind } from './wind';
import { guardWalkSlot, guardWalkStep } from './rules/guardwalk';
import {
  caughtBodies,
  memoryBoost,
  memoryBurn,
  memoryBurnLater,
  memoryEnd,
  memoryMeets,
  memoryName,
  memoryPayback,
  MEMORY_LEARNED,
  memoryRead,
  memorySettle,
  memoryStep,
  memoryUnguarded,
  memoryWall,
  recallBegin,
  recallPayback,
  stockCounterHit,
} from './rules/memory';
import {
  cutObject,
  fuseLight,
  fuseRead,
  fuseStep,
  markClose,
  markEnd,
  markMake,
  markPick,
  marksClosing,
  spendMarks,
  NEAREST_TO_ME,
  TIE_BEHIND,
} from './rules/marks';
import type { Fuse, Mark } from './rules/marks';
import { armourPose, armourStep } from './rules/armour';
import {
  echoDamage,
  echoLose,
  echoMake,
  echoNote,
  echoPlays,
  echoRead,
  echoStep,
  echoTick,
  echoWaits,
} from './rules/echo';
import {
  wakeColored,
  wakeCommand,
  wakePaid,
  wakeDash,
  wakeEnd,
  wakeEvent,
  wakeLeave,
  wakeMotion,
  wakePace,
  wakeRally,
  wakeRead,
  wakeResponses,
  wakeSpend,
  wakeStep,
} from './rules/wake';
import {
  SHOT_BEAT,
  strikeBeat,
  OFFSETS,
  strikes,
  type Flurry,
} from './rules/flurry';
import type { Cue } from './rules/wake';
import { timedBegin, timedRead, timedStep } from './rules/timed';
import { vaultBegin, vaultStep } from './rules/vault';
import {
  chargeAlter,
  chargeIn,
  chargeRead,
  chargeSetOff,
  chargeStep,
  chargeStick,
} from './rules/charge';
import {
  phaseBegin,
  phaseDue,
  phaseFree,
  phaseHangs,
  phaseHit,
  phaseOut,
  phaseRead,
  phaseRestore,
  phaseSafe,
  phaseStep,
  phaseUnguarded,
  phaseWalk,
} from './rules/phase';
import {
  rooted,
  stunBegin,
  stunned,
  stunnedOut,
  stunnable,
} from './rules/stun';
import type { Look, Stars } from './rules/stun';
import type { AchievementFact } from '../achievements/rules';
import { StandingVM } from './standing';
import type { Battle, Slot } from './story';
import {
  seatBit,
  blockedCpuCommands,
  blankHistory,
  selected,
  seat,
  storyFighters,
  brawlEnemies,
  brawlBeaten,
  dueStreamedEntries,
  arrive,
  entrants,
  bySeat,
  settleStreamedCorpses,
  releaseDownedHolds,
  packHold,
  takeSeat,
  enemiesOfOne,
  enemiesRemaining,
  packFighters,
  lookahead,
  palettes,
  lifeBars,
} from './matchSeats';
import type {
  Input,
  Mode,
  PracticeOptions,
  Fighter,
  Corpse,
  ScriptBox,
  Spawner,
  Effect,
  Fader,
} from './matchTypes';
import {
  GROUND,
  SOURCE_VELOCITY_SCALE,
  SOURCE_ACCELERATION_SCALE,
  ROUNDS_TO_WIN,
  inWorld,
  clampCamera,
  motion,
  walkSpeed,
} from './matchWorld';
import {
  reactionSlides,
  styleOf,
  OWN_SLIDES,
  EX_SLIDES,
  AIR_FORMS,
  AIR_REACTIONS,
  launchMotion,
  reactionPower,
  RESULT_SCRIPTS,
  doraFall,
  LOSE,
  BOUNCE_DOWN,
  STRAIGHT_KO,
  KNOCKDOWN,
  GET_UP,
  HISA,
  GON_MISS,
  GET_UP_ROLLS,
  FLY_SIDE_WALL,
  ownTimeline,
  RESPONSE_REACTIONS,
  STRIKER_POWER,
  FB,
  AIR_HIT_HEAVY,
  JUMP_HIT,
  copyOf,
  ownLife,
  ownPower,
  boxDamage,
  responseSlot,
  struck,
  LAUNCH_VX,
  darkening,
  rolls,
  KO_DOWN,
  KO_TIMELINES,
  KO_SCRIPTS,
  REACTION_INDEX,
  skips,
  DORA_PIERCE,
  DORA_PIERCE_TICKS,
  blocks,
  guards,
  HIT_RESPONSES,
  neutralActions,
  reactions,
  reactionTake,
} from './matchReactions';
import {
  perMille,
  lifeMark,
  lifeAmount,
  lifeShare,
  gainLife,
  stepBar,
  markHeld,
  loops,
  settled,
  sourceKey,
  timeline,
  exMode,
  yowai,
  clipEx,
  JUMP_CLIPS,
  shown,
  NEUTRAL,
  LEVELS,
  CROUCH_ROLLS,
  markActing,
  toNeutral,
  rearm,
  guardsOne,
  pairedTake,
  FIGHTER_Z,
  startTrail,
  faderColor,
  fighterPose,
  vsIntroCutIn,
  newEffect,
  fighter,
  addPower,
  stageScroll,
  firstFree,
  stageObjects,
  HUD_FACES,
} from './matchActors';
import {
  outgoingDamage,
  lineScaledMark,
  useCheats,
  cheatSeat,
  summon,
  idleLifeLine,
  lifeLineMark,
  lossKeptPercent,
  lossCutPercent,
  canSummon,
} from './matchCheats';

// Camera scroll (0x447f2c) in source pixels, which the walls read this tick,
// and whether they stand at the stage's ends instead.
let cameraLeft = 0;
let stageWalls = false;

// In the Vs. modes (0x470058 1 or 2) a player's motion step clamps x to 50
// and 590 source pixels from the camera (0x40fba2–0x40fca2). A story without
// letterings bit 2 clamps it to the stage's 50 and 1230 (0x40fac3), but for
// a player with a wall handler (+0x70). Moves stop at the walls at once;
// settle hands on the distance stopped. The camera's left wall measures it
// as (50 − camera) − x (0x40fbdd), not from the wall. True when a wall
// stopped it.
//
// Authored (HPA-1236): on a stage wider than 1280 (Z Carrier Deck) a seat
// still in its opening keeps to the middle 1280's walls. Under demo 23's
// globals each B.R. opening dashes back to the wall and walks 430 in, so
// the stage's own ends would open the battle two screens apart.
function wallsOf(f: Fighter, width: number) {
  const handler =
    launchMotion[f.action]?.wall || (f.action === 'script' && f.onWall);
  if (!stageWalls || handler)
    return { left: cameraLeft, right: cameraLeft + 540 };
  const span = f.opening ? 1280 : width;
  const left = (width - span) / 2;
  // The stage-end right wall's base is width − 100: wallX adds the 50 back
  // (50..1230 on the recovered 1280 stage, 0x40fac3).
  return { left, right: left + span - 100 };
}
// Authored (HPA-1081): an object set down rather than shot (`placed`, a
// grenade), which no clash (clashBoxes) and no object's body (objectHits) meets.
const isPlaced = (e: Effect) =>
  exported(e.clip, e.who) && Boolean(script(e.clip, e.who).placed);
const wallX = (f: Fighter, x: number, width: number) => {
  const { left, right } = wallsOf(f, width);
  return Math.max((left + 50) * 1.5, Math.min((right + 50) * 1.5, x));
};
function placeX(f: Fighter, x: number, width: number) {
  f.x = wallX(f, x, width);
  f.stopped +=
    f.x > x ? Math.max(0, (50 - wallsOf(f, width).left) * 1.5 - x) : f.x - x;
  return f.x !== x;
}

export class Match {
  // The players by slot: 1P, then the CPU or 2P.
  fighters: Fighter[];
  // The stage's world width in source pixels, read from the catalog at
  // construction (HPA-1227); 1280 for every original stage.
  stageWidth: number;
  ticks = 0;
  winner: 'player' | 'opponent' | 'draw' | null = null;
  endingTicks = 0;
  // State 300 (0x408ec7), and the result it picks the tick after, which its
  // result state acts on the tick after that (step).
  private picking: { winner: Match['winner'] } | null = null;
  // Ticks since round setup, and whether the match plays the Vs. CPU intro,
  // round calls and rounds.
  roundTicks = 0;
  readonly calls: boolean;
  // The round (0x470044) and each side's won rounds (0x4dfc6d, 0x4edcac).
  round = 1;
  wins: [number, number] = [0, 0];
  effects: Effect[] = [];
  private flurries: Flurry[] = [];
  private pinBlasts = new Map<string, number>();
  // The stage's objects, which step with the others by priority.
  layers: Effect[];
  // Deleted objects, whose slots (state 1, 0x40e505) stay taken until their
  // own turn in a step pass frees them (0x4069a0).
  /** @internal */
  freeing: Effect[] = [];
  // The round's KGT objects (0x4068e0), which hud.ts draws: KGT 13 and what
  // its first step spawns, DRESS n, SHOW TIME, the result's lettering, 1P or
  // 2P WIN, PERFECT, and KGT 14 with what it spawns. Each holds a slot until
  // the tick its displays run out, or for the round while it loops or holds
  // a display of 0 (WIN, PERFECT, 14). The camera, the round controller and
  // the HUD manager with its faces (0x408c4a–0x408c69) hold theirs for the
  // round from before any player's object, which leaves the others' order
  // as it is, so they hold none here.
  /** @internal */
  kgt: { e: Effect; until: number }[] = [];
  // The jumps chained in this step (branchTo).
  private jumps = 0;
  // Global 6 (0x4456bc): supers and COUNTER HIT add their freeze to it (op
  // 0x1f var 0x86), and KGT action 58 counts it down each tick unless paused
  // (PCs 366–371).
  freeze = 0;
  // PC 611's hold this tick, applied to both fighters after they move.
  private koStop = 0;
  // This tick's op 0x03 cues: each fighter's sound table (+0x221c), or the
  // stage's (owner −1), and index.
  sounds: { owner: number; index: number; gain?: number; voice?: true }[] = [];
  // Authored (HPA-771): the achievement facts this tick produced, cleared
  // at the next step's entry and drained by the scene at once. The scene
  // alone decides whether a fact qualifies (practice, cheats).
  private facts: AchievementFact[] = [];
  // Authored (HPA-771): whether the active 1P seat has lost actual life
  // this round — the PERFECT fact's own record, kept apart from the HP the
  // lettering reads, so a heal after damage cannot make a round perfect.
  private tookDamage = false;
  // The latest op 0x0e shake per axis; the renderer steps it (stepShake), and
  // a new object restarts it.
  quake: { x: Quake | null; y: Quake | null } = { x: null, y: null };
  // Camera scroll (0x447f2c, 0x447f30) in source pixels, from the first step.
  private camera: { x: number; y: number } | null = null;
  practice: PracticeOptions = {
    partner: 'stand',
    maxStock: false,
    lowHealth: false,
    enemyBars: false,
    wind: 'off',
  };
  // Authored (HPA-1050): the whole-stage wind, set as each round starts and
  // by usePractice, or by a test (rules/wind.ts roundWind). Each match owns
  // its own copy, never the module constant — a later ticket may write
  // match.wind.dir.
  wind: Wind = { ...WIND_OFF };
  // Authored (HPA-767). Only useCheats installs the frozen snapshot.
  // The first step closes installation even if no settings were supplied.
  private cheatsSnapshot: Readonly<CheatOptions> = Object.freeze({
    ...DEFAULT_CHEATS,
  });
  private cheatsInstalled = false;

  get cheats(): Readonly<CheatOptions> {
    return this.cheatsSnapshot;
  }
  // Authored (HPA-972): the fighters the round seated natively, in their
  // original indices; a summon appends beyond this slice and every scoring
  // and outcome path reads only it. Refreshed whenever native fighters are
  // seated (the constructor, a round's or battle's reseating).
  /** @internal */
  nativeCount = 0;
  /** @internal */
  summoned = false;

  get natives() {
    return this.fighters.slice(0, this.nativeCount);
  }
  // Authored (HPA-972): the in-arena CHEAT badge reads this, not the
  // frozen snapshot alone — a summon marks the battle cheated too.
  get cheated() {
    return this.cheats.enabled || this.summoned;
  }
  // Each player's CPU (+0xdf5d), player 2's in VS.
  cpus: (CpuVM | null)[];
  // A story's seat for each fighter (+0x156: the 1P 0, slot n's player n +
  // 1; an empty slot seats no one), each slot (waits, which entry keeps
  // until it enters), the results the round gave (+0xe007: 1 win, 2 lose, 3
  // draw), and the rounds the 1P lost or drew (0x424e64).
  /** @internal */
  seats = [0, 1];
  /** @internal */
  slots: (Slot | null)[] = [];
  /** @internal */
  waits: (Slot | null)[] = [];
  private results: number[] = [];
  /** @internal */
  readonly initialHeld: number[];
  /** @internal */
  summonPalettes: number[] = [];
  corpses: Corpse[] = [];
  lost = 0;
  // VS multi's teams (0x47006c) and the member each side fights with
  // (0x4700ec, 0x4700f0).
  teams: Who[][] | null = null;
  members = [0, 0];
  // 0x4701c4: the player the 1P last struck (0x40f2ef) or whose box the 1P's
  // met (0x40ed54), for the story HUD,
  // until 1000 ticks pass (0x4701c8, 0x409d00), or −1.
  enemy = -1;
  /** @internal */
  enemyTicks = 0;
  // This tick's opponent input comes from the CPU (none was supplied, in Vs.
  // CPU or with the CPU practice partner).
  private cpuDriven = false;
  /** @internal */
  previous: Input[] = [];
  // This tick's input, which op 0x16 reads.
  /** @internal */
  inputs: Input[] = [];
  /** @internal */
  history: number[][] = [];
  // Whether a command key's command waits in its player's history, and the
  // ticks recorded since one was entered (-1 for none).
  /** @internal */
  keyed: boolean[] = [];
  /** @internal */
  spent: number[] = [];

  private bySeat(seat: number): Fighter | undefined {
    return bySeat(this, seat);
  }
  private settleStreamedCorpses() {
    settleStreamedCorpses(this);
  }
  private releaseDownedHolds() {
    releaseDownedHolds(this);
  }
  packHold(ready: (who: Who) => boolean) {
    return packHold(this, ready);
  }
  private takeSeat(i: number) {
    takeSeat(this, i);
  }

  get enemiesOfOne() {
    return enemiesOfOne(this);
  }
  get enemiesRemaining(): number | undefined {
    return enemiesRemaining(this);
  }
  get packFighters(): Fighter[] {
    return packFighters(this);
  }
  get lookahead(): Who[] {
    return lookahead(this);
  }
  get palettes() {
    return palettes(this);
  }
  get lifeBars() {
    return lifeBars(this);
  }

  // Authored (HPA-767): installs the Cheats menu's settings as this battle's
  // snapshot, exactly once: normalized and frozen into a fresh copy, and
  // only ever the first call, which the scene makes before the battle's
  // first tick (step seals installation) — so no later call can seat or
  // disable cheats mid-battle (fresh values wait for the next battle).
  useCheats(options: CheatOptions) {
    if (this.cheatsInstalled) return;
    this.cheatsInstalled = true;
    this.cheatsSnapshot = Object.freeze(normalizeCheats(options));
    useCheats(this);
  }
  // Authored (HPA-1050): the Menu's practice settings, which carry the
  // whole-stage wind for free practice alone. The wind is asked again only
  // when its option changes, and only there (HPA-1051), so another toggle or
  // match keeps its wind, turned or risen (rules/wind.ts turnWind, startGale).
  usePractice(options: PracticeOptions) {
    const changed = options.wind !== this.practice.wind;
    this.practice = { ...options };
    if (changed && this.mode === 'practice' && !this.versus) {
      this.wind = roundWind(this, options.wind);
      if (this.fighters.some((f) => f.gale)) this.wind.gale = true;
    }
  }
  private cheatSeat(f: Fighter, i: number) {
    cheatSeat(this, f, i);
  }
  summon(
    who: Who,
    side: -1 | 1,
    pendingCheats: CheatOptions = DEFAULT_CHEATS,
  ): Fighter | null {
    return summon(this, who, side, pendingCheats);
  }
  idleLifeLine(): number {
    return idleLifeLine(this);
  }
  lifeLineMark(f: Fighter): number {
    return lifeLineMark(this, f);
  }
  lossKeptPercent(f: Fighter): number {
    return lossKeptPercent(this, f);
  }
  lossCutPercent(f: Fighter): number {
    return lossCutPercent(this, f);
  }
  get canSummon() {
    return canSummon(this);
  }

  constructor(
    public mode: Mode = 'practice',
    intro = false,
    // Kept for the B.R. No partner re-seat (HPA-972): the CPUs rebuild on
    // the constructor's shared seed.
    /** @internal */
    readonly seed = 0,
    // Player 1's and player 2's characters: in VS multi, the round's members.
    public characters: [Who, Who] = ['ryuko', 'ryuko'],
    readonly stage: Stage = 'court',
    // Whether the select screen started it, which leaves global 3 at 50 (KGT
    // PCs 541, 548, 585): VS single. Otherwise the title's demos clear it.
    readonly vs = false,
    // A story step's battle (story.ts), which seats the players.
    readonly battle: Battle | null = null,
    // Each seat's palette (+0xe00b), −1 for none, which a story keeps from
    // battle to battle.
    readonly held = Array<number>(8).fill(-1),
    // Op 0x1f's globals (0x4456b0) by index, which nothing in the engine
    // clears: the session's, shared with the screens (select.ts). The
    // title's demos clear all but 6 (T1's and T2's System V); CHAR SELECT
    // sets 3 and 10 to 10, which VS single's 2P cursor makes 50 and 0 (KGT
    // PCs 541, 542) and story mode, with no 2P cursor, keeps; TEAM VS's demo
    // sets 3 to 100 and clears 8–11; a story's demos set theirs (its NEXT
    // demos 10 to 100). Global 3 above 0 plays the ZA hits (Chuck Hit ZA,
    // 198, PC 2761, and the like), and it and global 10 at 10 pick each
    // 開始時's path (Ryuko's PCs 286, 287); at global 1 = 1000, which both
    // select screens set, ZENKA's and ALPHA's take 開始時 yowai (PCs 443,
    // 442).
    // At global 0 = 10, which LIZARD's, HISO's, SEAN's and G Suneo's lethal
    // blows hold for their strike's tick, a KO enters make hikari; ALPHA's
    // KO sets global 10 to 10000 or 20000. At 11 = 10, which MASA's and
    // 3-TIMES's 開始時 set, the stage plays no track; while 14 is 200,
    // which SIN's, KAY's and DIDO's supers hold, it stops every sound
    // (export_stage), and KGT 13 holds it at 10 for each round's first 10
    // ticks (`step`).
    readonly globals = selected(vs ? 50 : 0),
    // Authored (HPA-858): the story runs a B.R. route (br-zero,
    // br-another or a generated one), which seat rules gate on.
    readonly br = false,
    // Authored (HPA-1219): the second seat is a human — a local VS single —
    // so no CPU drives it and an omitted input is that human's neutral word,
    // never `ai()`. Set once at the scene's reset, before its load starts;
    // distinct from `vs` (the select's intro/global flag).
    readonly versus = false,
  ) {
    // The stage's world width in source pixels (HPA-1227), from the catalog
    // before any setup; runtime never writes it, so a test may set it
    // before the first view/step to widen the arena.
    this.stageWidth = STAGE_CATALOG[stage].width;
    this.layers = stageObjects(stage);
    const cpu = characters[1];
    this.cpus = [
      null,
      new CpuVM(
        CPU_TABLES[cpu],
        CPU_LEVEL,
        seed,
        CPU_CONTROLS[cpu],
        blockedCpuCommands(cpu, br),
      ),
    ];
    this.calls = intro;
    if (battle) {
      seat(this, battle, seed);
      while (this.held.length < battle.slots.length + 1) this.held.push(-1);
    }
    this.initialHeld = [...this.held];
    // Authored: without the intro the fighters stand at 300 and 660, a
    // 1280 stage's left screen. Authored (HPA-1236): a wider stage stands
    // them in its middle screen (Z Carrier Deck's 640 to 1280).
    const practice =
      this.stageWidth > 1280 ? ((this.stageWidth - 640) / 2) * 1.5 : 0;
    this.fighters = battle
      ? storyFighters(this)
      : intro
        ? entrants(this)
        : [
            fighter(300 + practice, 1, characters[0]),
            fighter(660 + practice, -1, characters[1]),
          ];
    this.nativeCount = this.fighters.length;
    // The Vs. modes seat no slot data: nulls, so every per-fighter array
    // stays aligned with the fighters (HPA-972's summons append to these).
    if (!battle) {
      this.slots = this.fighters.map(() => null);
      this.waits = this.fighters.map(() => null);
    }
    // Authored: with no 開始時, whose OP super Charge follows its player into
    // VS CHARGE at once in VS single (Ryuko's 39 into 38, PCs 320–321, 417),
    // each player starts with its VS CHARGE (TRAINING's VS CHANGE, which his
    // spawns itself, PC 234), whose body 9900 down (PC 410) the sensors
    // reach for (SHIN-Z's Down Get up, PC 2016).
    if (!intro)
      this.fighters.forEach((f, owner) =>
        this.spawnObject(f, owner, {
          flags: 0x24,
          action: CHARACTERS[f.who].charge,
          offset: 0,
          x: 0,
          y: 0,
          slot: 0,
          z: 0,
        }),
      );
    this.clearInput();
    this.wind = roundWind(this, this.practice.wind);
    // Round setup makes KGT 13 after the stage's objects (0x408ce9).
    if (intro) this.hold(0x65, openingLife(this));
  }

  // A story battle (0x406aa3) on its stage (+1: stage file n − 1, in the
  // export's order), with the story's player as the 1P, its seats holding
  // the palettes the story's select screen and earlier battles left.
  static story(
    who: Who,
    battle: Battle,
    seed = 0,
    held?: number[],
    globals?: number[],
    // Authored (HPA-858): whether the active story route is a B.R. one.
    br = false,
  ) {
    return new Match(
      'story',
      true,
      seed,
      [who, who],
      STAGE_ORDER[battle.stage - 1],
      false,
      battle,
      held,
      globals,
      br,
    );
  }

  // VS multi (TEAM VS, mode 2) pits each side's first member against the
  // other's (0x408a07); its select screen leaves global 3 at 100.
  static team(teams: Who[][], stage: Stage, seed = 0, globals = selected(100)) {
    const match = new Match(
      'cpu',
      true,
      seed,
      [teams[0][0], teams[1][0]],
      stage,
      true,
      null,
      undefined,
      globals,
    );
    match.teams = teams;
    return match;
  }

  // The tick phase 1 begins: FIGHT's, or a story's without ROUND n or FIGHT
  // (letterings bits 0, 1) a tick after each skipped one (0x408d4b,
  // 0x408dde).
  get fightTick() {
    return this.battle ? storyFightTick(this.battle.letterings) : FIGHT_TICK;
  }

  // Authored (HPA-771): the fight phase is live — phase 1 has begun (no
  // intro, or FIGHT's tick has passed) and no result is in. The scene's
  // sr-only Match health region exposes it, so a check can hold its first
  // press until commands are actually read, not merely until the fighters
  // stand idle.
  get roundActive() {
    return (
      this.winner === null && (!this.calls || this.roundTicks > this.fightTick)
    );
  }

  get streamsReinforcements(): boolean {
    return Boolean(this.battle?.chaos || this.battle?.streamReinforcements);
  }

  // State 300 in a story (0x409062). At a time-up, seat 1 scores the step's
  // +0x11 for more life than the 1P and the 1P each slot's +0x14 for more
  // than that slot's player, by per mille. The 1P's side then counts the
  // most of the 1P's points and its allies' of 100 or more, the enemies the
  // most of theirs of 100 or more: more wins (410), fewer loses (420), the
  // same draws (430); a loss or draw counts in 0x424e64. The results go to
  // the 1P and the slots (0x409262–0x409389): a win gives enemies 2, or 3 at
  // a time-up, and allies 1; a loss the 1P 2, or 3 at a time-up, enemies 1
  // and allies 3; a draw everyone 3.
  private storyResult() {
    const battle = this.battle!;
    const [one] = this.fighters;
    const timeUp = this.seconds === 0;
    if (timeUp) {
      const first = this.bySeat(1);
      if (first && perMille(one) < perMille(first))
        first.points += battle.timeUp;
      // Authored (HPA-972): the natives alone — a summon holds no slot for
      // the +0x14 read.
      this.natives.forEach((f, i) => {
        if (i && perMille(f) < perMille(one))
          one.points += this.slots[i]!.timeUp;
      });
    }
    const ally = (i: number) => !this.hostile(0, i);
    let [ours, theirs] = [one.points, 0];
    this.natives.forEach((f, i) => {
      if (!i || f.points < 100) return;
      if (ally(i)) ours = Math.max(ours, f.points);
      else theirs = Math.max(theirs, f.points);
    });
    const enemies = brawlEnemies(this);
    // Authored: combat brawls resolve by survival — a wipe-out on the last
    // tick still wins and a knockout on it still loses, not the time-up's
    // points. A fallen hostile stays defeated for the result even risen.
    if (enemies && (!timeUp || !one.hp || brawlBeaten(this))) {
      ours = one.hp > 0 ? 1 : 0;
      theirs = enemies.some((f) => !f.downed) ? 1 : 0;
      // Authored (HPA-770): on the CHAOS route the 1P's KO is the loss,
      // even when the last enemy falls in the same tick — never the draw
      // the both-down reading would otherwise score.
      if (this.battle!.chaos && !one.hp) theirs = 1;
    }
    const winner =
      ours === theirs ? 'draw' : ours > theirs ? 'player' : 'opponent';
    if (winner !== 'player') this.lost++;
    const lose = timeUp ? 3 : 2;
    this.results = this.fighters.map((_, i) =>
      winner === 'draw'
        ? 3
        : winner === 'player'
          ? ally(i)
            ? 1
            : lose
          : !i
            ? lose
            : ally(i)
              ? 3
              : 1,
    );
    return winner;
  }
  get cpu() {
    return this.cpus[1]!;
  }

  set cpu(vm: CpuVM) {
    this.cpus[1] = vm;
  }

  // Round set-up makes the HUD manager (type 15, 0x408c4a), whose first
  // step makes each player's HUD face (+0x75a6) in the Vs. modes (0x470058 1
  // and 2; a story's only the 1P's, 0x40a059) at KGT 72's and 73's points,
  // (31, 36) and (609, 36), at 0x65, owned by that player (+0x156, 0x409fca,
  // 0x40a036). The face's first step spawns the object in front of it that
  // keeps to it (op 0x04 flags 0x65: Ryuko's 70 + 26, PC 708), which first
  // steps in the round's third tick: past x 320 (PC 733) it sets player
  // variable 2 to 1 (Team VS 2P + 2, PC 481), which each 開始時 tests in its
  // sixth (PC 289), so player 2 enters 開始時 2P. SWW's sets 13, ALPHA's
  // 12 as well, and Z-MEGA's sets 2 again every 5 ticks. In TEAM VS (global
  // 3 above 99, PC 732) it enters Team VS 1P or 2P (44, 49) from the start,
  // which spawns its side's checker (44 + 4, 49 + 5): it reads the round's
  // winner's life from global 8 or 9 (see the result's 1P and 2P WIN).
  // Where a 開始時 leaves the mark, 通常立ち's clears (Ryuko's PCs 2–8,
  // which its idle clip's first frame carries) end it. A story's 1P face
  // takes KGT 72's point too (0x40a098 reads its start), where only SWW's
  // object acts, at global 3 above 1 (PC 710): his Team VS 1P + 2 sets
  // variable 12, which One Only tests (380, PC 6014).
  private spawnFaces() {
    HUD_FACES.slice(0, this.battle ? 1 : 2).forEach((face, owner) => {
      const [action, offset] = CHARACTERS[this.fighters[owner].who].faceHelper;
      if (action === undefined) return;
      this.spawnObject(face, owner, {
        flags: 0x65,
        action,
        offset,
        x: 0,
        y: 0,
        slot: 0,
        z: 0,
      });
    });
  }

  // The rounds to win (0x470048): a story step's (+2), VS multi's team
  // size (0x408797), or three.
  get rounds() {
    return this.battle?.rounds ?? this.teams?.[0].length ?? ROUNDS_TO_WIN;
  }

  // State 902 (0x40970a) ends a Vs. match once either side has won enough
  // rounds; a single round otherwise.
  // The fighter the HUD's 2P side shows: player 2, or in a story the enemy
  // (0x40dde6), and none while there is none.
  get rival(): Fighter | null {
    if (!this.battle) return this.fighters[1];
    return this.fighters[this.enemy] ?? null;
  }

  get matchOver() {
    return !this.calls || this.wins.some((wins) => wins >= this.rounds);
  }

  get matchWinner() {
    if (!this.calls) return this.winner;
    const [a, b] = this.wins.map((wins) => wins >= this.rounds);
    return a && b ? 'draw' : a ? 'player' : b ? 'opponent' : null;
  }

  // Ticks after the KO until the transition (state 900, 0x4096c0) to another
  // round or the match's end; free practice's single round is authored: the
  // KO lettering and one more second.
  get roundEnd() {
    if (!this.calls) return ROUND_END_TICKS;
    if (this.battle) return storyEndTick(this.winner);
    const winner = this.fighters[this.winner === 'player' ? 0 : 1];
    return roundEndTick(this.winner, winner.hp === winner.maxHp);
  }

  // State 100 (0x408970) counts the round and sets it up again: the fighters
  // re-enter at full life (0x411ca5) with their variables cleared
  // (0x4121cc), keeping their stock and power from round 2 (0x411f2d). In
  // VS multi state 902 has moved on the member of each side that lost or
  // drew (0x409764–0x4097a1), whom its seat loads (0x408a07) with its stock
  // and power: as many as the other side's wins. The life, power and stock
  // it saves of the winner (0x4097ab) are never restored, as round setup
  // clears whose they are (0x4089e6) before the players' set-up reads it
  // (0x4120ce); the winner's own Team VS objects carry its life instead
  // (spawnFaces). Every set-up clears its CPU's state (0x411f82).
  // Authored: player 2's CPU plays the new member's table, rolling on.
  private nextRound() {
    // Authored (HPA-1010): a CPU whose table a phase swapped gets its own back.
    this.fighters.forEach((f, i) => phaseRestore(f, this.cpus[i]));
    for (const vm of this.cpus) vm?.reset();
    if (this.teams) {
      this.members = [this.wins[1], this.wins[0]];
      this.characters = [
        this.teams[0][this.members[0]],
        this.teams[1][this.members[1]],
      ];
      const who = this.characters[1];
      this.cpu.reset(
        CPU_TABLES[who],
        CPU_CONTROLS[who],
        blockedCpuCommands(who, this.br),
      );
    }
    // Authored (HPA-972): the natives reseat — drop the summons' extensions
    // (their slot, wait, seat, palette and CPU entries) before the rebuild
    // reads them.
    this.slots.length = this.nativeCount;
    this.waits.length = this.nativeCount;
    this.seats.length = this.nativeCount;
    this.cpus.length = this.nativeCount;
    this.summonPalettes = [];
    const fighters = this.battle ? storyFighters(this) : entrants(this);
    fighters.forEach((f, i) => {
      f.stock = this.fighters[i].stock;
      f.power = this.fighters[i].power;
    });
    // Authored (HPA-767): the next round seats under the same snapshot —
    // fresh Menu values cannot reach a running match — and each fighter's
    // carried stock fits its new seat's EN cap, a smaller cap emptying a
    // full gauge's power as addPower leaves it. The new seats are
    // installed first, so hostility reads their own masks.
    // Authored (HPA-972): the seating is native, which clears the summons
    // and every fighter-indexed array they extended.
    this.fighters = fighters;
    this.nativeCount = fighters.length;
    if (this.cheats.enabled) {
      fighters.forEach((f, i) => {
        this.cheatSeat(f, i);
        if (f.stock >= f.maxStock) [f.stock, f.power] = [f.maxStock, 0];
      });
    }
    this.round++;
    this.ticks = 0;
    this.winner = null;
    // Authored (HPA-771): a new round's 1P seat starts undamaged.
    this.tookDamage = false;
    this.picking = null;
    this.endingTicks = 0;
    this.roundTicks = 0;
    this.flurries = [];
    this.pinBlasts.clear();
    this.effects = [];
    this.freeing = [];
    this.kgt = [];
    this.layers = stageObjects(this.stage);
    this.hold(0x65, openingLife(this));
    this.freeze = 0;
    this.koStop = 0;
    this.quake.x = this.quake.y = null;
    this.camera = null;
    this.results = [];
    this.enemy = -1;
    this.enemyTicks = 0;
    this.wind = roundWind(this, this.practice.wind);
    this.clearInput();
  }

  // 0x4146d0 records each player's input word every tick, frozen or not.
  // The CPU clears its history first (0x411307, `clear`), then writes the
  // command it enters (commands.ts). Authored: the player's command keys do
  // the same, so a key enters its own command whatever was typed before it.
  private record(i: number, input: Input, clear = false) {
    const history = this.history[i];
    const f = this.fighters[i];
    const key = KEYS[f.who].find(
      ([control]) => input[control] && !this.previous[i][control],
    );
    // Only DELTA's REAP and CRASH INTRUDE share a motion with the end
    // of a counter. Ignore a prior walk when injecting either command.
    const counterSuffix =
      f.who === 'delta' && (input.command === 11 || input.command === 15);
    if (key || clear || counterSuffix) history.fill(0);
    if (key) [this.keyed[i], this.spent[i]] = [true, -1];
    // The word mirrors by +0xdf51 (0x414368), which the step's retarget turns
    // along with this tick's word (0x40e6df): it reads the nearest now.
    const target = this.nearest(f);
    const right = target ? f.x < target.x : f.toward === 1;
    const word = inputWord(input, right, f.who);
    history.push(word);
    history.shift();
    if (this.spent[i] >= 0) this.spent[i]++;
    if (key)
      inject(
        history,
        key[0] === 'dash' && (word & 3) === 1 ? BACK_DASH[f.who] : key[1],
        f.who,
        0,
        true,
      );
    // Each word takes the step's direction too (0x411644).
    else if (input.command) inject(history, input.command, f.who, word & 15);
  }

  clearInput() {
    const seats = this.fighters.map(() => 0);
    this.previous = seats.map(() => ({}));
    this.inputs = seats.map(() => ({}));
    this.history = seats.map(blankHistory);
    this.keyed = seats.map(() => false);
    this.spent = seats.map(() => -1);
  }

  // Where the camera object (0x40af30, state 3) aims: 320 source pixels up
  // and left of the fighters' midpoint, its floor at y 920.
  private aim() {
    const [a, b] = this.fighters;
    return {
      x: Math.trunc((a.x + b.x) / 3) - 320,
      y: Math.trunc(920 + (a.y + b.y) / 3) - 320,
    };
  }

  // The camera begins on its aim: round start sets the scroll to 0, 480
  // (0x407094), and the VS set-up its x to 320 (0x408a68), the aim of its
  // seats at 390 and 890 (0x408a2e, 0x408ac3); a story's set-up centres it on
  // every seat (0x408c1f). Authored: without the intro the fighters stand at
  // 300 and 660, and it starts on their aim too.
  private view() {
    if (this.camera) return this.camera;
    if (!this.battle) return clampCamera(this.aim(), this.stageWidth);
    const xs = this.fighters.map((f) => Math.trunc(f.x / 1.5));
    const x = Math.trunc(xs.reduce((a, b) => a + b) / xs.length) - 320;
    return clampCamera({ x, y: this.aim().y }, this.stageWidth);
  }

  // The camera in a story (0x40b08a) follows the 1P's y halfway. With
  // letterings bit 2 its x moves halfway to the mean of the live players;
  // otherwise, the 1P alive, a quarter of the way to the midpoint of the 1P
  // and the mean of the live players who have entered, kept within 280 of
  // the 1P; with the 1P KO'd, a sixteenth of the way to that mean.
  private storyCamera(view: { x: number; y: number }) {
    const [one] = this.fighters;
    const half = (a: number, b: number) => Math.trunc((a + b) / 2);
    const px = (f: Fighter) => Math.trunc(f.x / 1.5);
    const y = half(Math.trunc(920 + one.y / 1.5) + view.y, -320);
    const live = this.fighters.filter((f) => f.hp && f.present);
    if (!live.length) return { x: view.x, y };
    const mean = Math.trunc(live.reduce((t, f) => t + px(f), 0) / live.length);
    if (this.battle!.letterings & 4) return { x: half(mean + view.x, -320), y };
    if (!one.hp)
      return { x: view.x + Math.trunc((mean - view.x - 320) / 16), y };
    const aim = Math.max(
      px(one) - 280,
      Math.min(px(one) + 280, half(mean, px(one))),
    );
    return { x: view.x + Math.trunc((aim - view.x - 320) / 4), y };
  }

  get cameraX() {
    return this.view().x * 1.5;
  }

  // A story step sets its own time (+6), or none (0x408c26).
  get seconds() {
    const time = this.battle ? this.battle.time || Infinity : 60;
    return this.mode === 'practice'
      ? Infinity
      : Math.max(0, time - Math.floor(this.ticks / 100));
  }

  get cameraY() {
    return (this.view().y - 480) * 1.5;
  }

  get resultReady() {
    // State 902 (0x40970a) ends a match as it would start another round,
    // once the transition's wait runs out, however the fighters stand.
    if (this.calls)
      return (
        this.winner !== null &&
        this.matchOver &&
        this.endingTicks >= this.roundEnd + NEXT_ROUND_TICKS
      );
    // Authored: free practice waits after the lettering for each fighter to
    // take its result or lie KO'd, as moves now run on past the round's end;
    // a KO timeline (KO_TIMELINES) once it stops moving on the floor: ZIRO's
    // in ko DOWN3, or standing in Random lose; or vanished there in make
    // hikari. A victim its settled holder still holds (+0x40 at -1) or
    // shocks never takes it.
    return (
      this.winner !== null &&
      this.endingTicks >= this.roundEnd &&
      this.fighters.every(
        (f) =>
          !f.present ||
          f.action === 'win' ||
          f.action === 'draw' ||
          (!f.pending &&
            (f.hitStop < 0 ||
              f.action === 'shock' ||
              f.action === 'musicAttack')) ||
          (f.action === 'koLand' && (!f.branch || settled(f))) ||
          (f.action === 'script' && f.hp === 0 && settled(f)),
      )
    );
  }

  // Op 0x1a's stops (0x413637 self, 0x4136ae other) reach a player and
  // every object following it (+0x28 bit 0x20000000, op 0x04 flag 0x20).
  // Each saves the player's input word this tick (0x413676, 0x413715).
  // Op 0x1a's stop for the others reaches every other player and the objects
  // following each (0x4136ae–0x413774).
  private pauseOthers(f: Fighter, ticks: number) {
    for (const other of this.fighters)
      if (other !== f && other.present) this.pause(other, ticks);
  }

  // Op 0x15 reaches the player +0xdef9's object belongs to, or with none its
  // target (0x413259–0x413278).
  private met(f: Fighter) {
    const { caught } = f;
    if (!caught) return f.target;
    return 'clip' in caught ? (this.fighters[caught.owner] ?? null) : caught;
  }

  // Whom a player's boxes and objects may strike (0x40f0ed–0x40f118): another
  // player it fights. The test of +0x60 is the owner's: a player's first step
  // (in every mode, 0–2) and its object's copy +0x156 there (0x411cb7,
  // 0x411f0c, 0x412218); the KGT's and stage's objects, at 0, hold no box.
  /** @internal */
  hostile(owner: number, other: number) {
    return (
      other >= 0 &&
      owner !== other &&
      Boolean(seatBit(this.fighters[owner]?.enemies ?? 0, other))
    );
  }

  // Whether a CPU plays this player this tick (+0xdf5d). Authored
  // (HPA-972): a summoned CPU plays from phase 1 whatever the mode's usual
  // drive — a practice dummy or a human 2P leaves it on.
  private driven(f: Fighter) {
    const i = this.fighters.indexOf(f);
    if (i >= this.nativeCount)
      return (
        Boolean(this.cpus[i]) &&
        !(this.calls && this.roundTicks <= this.fightTick)
      );
    return i > 0 && this.cpuDriven && Boolean(this.cpus[i]);
  }

  // 0x40e5f7: the nearest other player by x it fights (+0xdfb7), not KO'd,
  // entered and shown.
  /** @internal */
  nearest(f: Fighter) {
    const self = this.fighters.indexOf(f);
    let [distance, target] = [Infinity, null as Fighter | null];
    this.fighters.forEach((o, i) => {
      const near = Math.abs(o.x - f.x) < distance;
      if (o.hp && o.shown && this.hostile(self, i) && near)
        [distance, target] = [Math.abs(o.x - f.x), o];
    });
    return target;
  }

  // A loss's low-HP reduction keeps at least `floor` whole points: hit and
  // outgoing damage keep the source's 1; a self-transfer's caller passes
  // its scaled share (0 for a balanced drain pair under a shrink, so the
  // pair keeps its native net; 1 for a take-only drain, so it still
  // reaches 1). Authored (HPA-972, HPA-1251): under the battle snapshot's
  // cheats every fighter's reduction follows the Low HP line and the
  // Damage cut × over its native scale; the master off stays native.
  private reducedLoss(f: Fighter, loss: number, floor = 1, hp = f.hp) {
    if (loss && hp <= this.lifeLineMark(f)) {
      const kept = this.lossKeptPercent(f);
      loss = Math.max(floor, Math.trunc((loss * Math.round(kept * 10)) / 1000));
    }
    return loss;
  }

  // Authored (HPA-771): every incoming take on the active 1P seat latches
  // the round's damage mark from the actual HP change; only the power
  // handler's non-take self-cost passes `incoming` false.
  private loseLife(
    f: Fighter,
    loss: number,
    floor = 1,
    guardOne = false,
    incoming = true,
  ) {
    return this.applyLoss(f, this.reducedLoss(f, loss, floor), {
      guardOne,
      incoming,
    });
  }

  private applyLoss(
    f: Fighter,
    loss: number,
    { guardOne = false, incoming = true, remaining = 0 } = {},
  ) {
    const before = f.hp;
    if (guardOne) loss = Math.min(loss, Math.max(0, f.hp - 1));
    f.hp = Math.max(0, f.hp - loss);
    if (incoming && f === this.fighters[0] && f.hp < before)
      this.tookDamage = true;
    if (loss) [f.lost, f.lostDelay] = f.hp ? [f.lost + loss, 20] : [0, 0];
    if (incoming && f.hp < before) galeHit(this, f);
    // Authored (HPA-1010): a hit that takes him to his phase's life mark puts
    // him in it, once a round (rules/phase.ts).
    // The hold a move of the opponent's had on him is lost to it: that move
    // finds him no more (finds). One who stands in no move (his shot, or his
    // tap, struck last) has no hold to lose: his next move is as against any.
    if (incoming && phaseHit(f, before, f.hp - remaining))
      for (const o of this.fighters)
        if (o.caught === f && o.action === 'script') o.broke = f;
    // A loss that leaves no life drops the player to priority 0x3c
    // (0x40e8cd), behind the other.
    if (f.hp === 0) f.z = 0x3c;
    return loss;
  }

  // HPA-771: the scene drains a step's facts at once; the next step's entry
  // clears whatever a caller left.
  drainFacts() {
    const facts = this.facts;
    this.facts = [];
    return facts;
  }

  // The free state's program (action 1), which reads the fighter's variable 0
  // (EX mode) and, for SIN and SOU, its life: SOU's on its first tick (PC 8).
  // The life reads in scaled units against the seat's effective maximum and
  // native life, so SIN-style op 0x11 marks (standing.ts) scale exactly as
  // lifeMark does (HPA-767), and lifeLine is set before the first tick
  // (HPA-972).
  idleVM(f: Fighter, seed?: number) {
    return Object.assign(
      new StandingVM(CHARACTERS[f.who].idle, seed, 10, {
        0x40: f.variables[0] ?? 0,
      }),
      {
        life: f.hp,
        lifeMax: f.maxHp,
        lifeNative: lifeOf(f.who),
        lifeLine: this.idleLifeLine(),
      },
    );
  }

  // Authored (HPA-1251): on a B.R. route a downed fighter's KO stands — a
  // positive scripted (op 0x15) or KO-award gain does nothing for one
  // already downed, so ALPHA's 450/449 revival (PCs 1043–1044) and every
  // story bonus leave him lying while his recovery gate (koRecovery,
  // HPA-973) is closed. A take runs, and outside B.R. the source gain runs
  // unchanged.
  private gainLife(f: Fighter, life: number) {
    if (this.br && f.downed && life > 0) return;
    gainLife(f, life);
  }

  // 0x40e7c0 queues the lose action as a loss empties life (0x40e84b), and in
  // a story scores the step's points (0x40e863): the 1P's KO gives its +0x13
  // to +0x12's player (0 the striker, +0xdef9's, n seat n − 1), another's its
  // slot's +0xf to that slot's +0x12; and that slot's KO bonus (bits 7–8)
  // gives its life and power (+0x10, +0x11) to the 1P (1) or the striker (2).
  private knockOut(f: Fighter, by?: Fighter) {
    // The fall counts from the KO: a lose action that restores life on its
    // first step (DoraEmon's KO RELOAD takes him to 1, PC 833; ALPHA's KO
    // Boss, PC 1037) is never seen at 0 by the run loop, which keeps its
    // check for lives emptied outside this routine.
    f.downed = true;
    // Authored (HPA-1357): a KO ends a giant's form, so he falls as himself.
    formEnd(f);
    this.queue(f, 'down');
    // Authored (HPA-972): a summoned fighter's fall scores and awards
    // nothing — it holds no slot; the downed flag and KO action above still
    // ran for combat.
    if (this.fighters.indexOf(f) >= this.nativeCount) return;
    const { battle } = this;
    if (!battle) return;
    updateStoryWind(this, f);
    const slot = this.slots[this.fighters.indexOf(f)];
    const caught = by || f.caught;
    const striker =
      caught && ('clip' in caught ? this.fighters[caught.owner] : caught);
    const pick = (n: number) =>
      n === 0 ? striker : n <= 8 ? this.bySeat(n - 1) : null;
    let scorer = pick(slot ? slot.scorer : battle.koScorer);
    // Authored (HPA-972): a summon never scores a native KO. The source's
    // striker (0) resolves to a native of the striker's own side — the 1P
    // for its allies, the first native hostile otherwise — so the points
    // land where the natives-only outcome checks can read them and the
    // round ends as the source would end it; the summon's own points stay
    // empty. A seat-named scorer only names native seats.
    if (scorer && this.fighters.indexOf(scorer) >= this.nativeCount)
      scorer = this.hostile(0, this.fighters.indexOf(scorer))
        ? (this.natives.find((n, i) => i > 0 && this.hostile(0, i)) ?? null)
        : this.fighters[0];
    if (scorer) scorer.points += slot ? slot.points : battle.koPoints;
    const award = slot ? (slot.flags >> 7) & 3 : 0;
    const picked = slot && [null, this.fighters[0], striker][award];
    // Authored (HPA-972): the striker's share of a KO bonus passes a
    // summon by — it holds no seat and takes no native award.
    const bonus =
      picked && this.fighters.indexOf(picked) >= this.nativeCount
        ? null
        : picked;
    if (!slot) return;
    const victim = this.fighters.indexOf(f);
    // Authored (owner, 11 Dec 2026): an ordinary CHAOS enemy's KO award
    // also belongs to the player side — the 1P and every present, standing
    // native ally — regardless of the striker. Authored (owner, 19 Dec
    // 2026): the slot's original award runs in parallel, even when it names
    // one of them again; a boss's CHAOS, like its ANOTHER, keeps only the
    // original award.
    const shared =
      battle.chaos?.playerSideAwards &&
      (award === 1 || award === 2) &&
      this.hostile(0, victim)
        ? this.natives.filter(
            (recipient, i) =>
              recipient.present && !recipient.downed && !this.hostile(0, i),
          )
        : [];
    const bonuses = [...shared, ...(bonus ? [bonus] : [])];
    if (!bonuses.length) return;
    const pay = (receiver: Fighter, receipts = 1) => {
      const sourceLife = () => {
        for (let i = 0; i < receipts; i++)
          this.gainLife(receiver, lifeAmount(receiver, slot.life));
      };
      const sourcePower = () => {
        for (let i = 0; i < receipts; i++) addPower(receiver, slot.power);
      };
      // Authored (HPA-972): a B.R. battle's award the 1P itself receives —
      // paid to it by the slot, struck by it as the striker, or shared to it
      // player-side in CHAOS — can be replaced by the per-kill overrides —
      // null keeps the source amounts, a positive HP award scales by
      // lifeAmount, and 0 skips the gain
      // (lifeAmountOf(0) would force 1); the EN 0 skips addPower. Parallel
      // CHAOS receipts still apply a configured override once per kill, while
      // a null keeps each source share. Every other recipient, every other
      // battle and the master-off path keep the source award.
      if (receiver === this.fighters[0] && this.br && this.cheats.enabled) {
        const { brHpPerKill, brEnPerKill } = this.cheats;
        if (brHpPerKill === null) sourceLife();
        else if (brHpPerKill > 0)
          this.gainLife(
            receiver,
            lifeAmountOf(brHpPerKill, receiver.maxHp, lifeOf(receiver.who)),
          );
        if (brEnPerKill === null) sourcePower();
        else if (brEnPerKill > 0) addPower(receiver, brEnPerKill);
        return;
      }
      // The life, a signed byte (0x40e984), goes through the life routine
      // (0x40e7c0), which would take a loss or KO a taker at 0 for a bonus of
      // 0, but every paid story bonus is 30 to 100: a gain. Authored (HPA-767): like
      // any scripted gain it reads as its share of the taker's bar.
      sourceLife();
      sourcePower();
    };
    let oneReceipts = 0;
    for (const receiver of bonuses) {
      if (receiver === this.fighters[0]) oneReceipts++;
      else pay(receiver);
    }
    if (oneReceipts) pay(this.fighters[0], oneReceipts);
  }

  // 0x40e5c0, on each step a stop or a queued action doesn't skip
  // (0x412518): the nearest becomes the player's target, and which side of
  // it the player is (+0xdf51) the way the free state faces; with no target
  // that stays as it was.
  private retarget(f: Fighter) {
    f.target = this.nearest(f);
    if (f.target) f.toward = f.x >= f.target.x ? -1 : 1;
  }

  private pause(f: Fighter, ticks: number) {
    if (!ticks) return;
    f.hitStop += ticks;
    const owner = this.fighters.indexOf(f);
    f.stopInput = { ...this.inputs[owner] };
    for (const e of this.effects)
      if (e.owner === owner && e.follow) e.hitStop += ticks;
  }

  // A reaction rolls its op 0x20 at its first script step, before the hit
  // effect's objects (the fighters' bucket 0x50 runs before their 0x5d).
  private roll(who: Who, rolled: number | undefined): ObjectKey | null {
    const roll = rolled
      ? script(rolled, who).events.find((e) => e.op === 'random')
      : undefined;
    return roll?.op === 'random' &&
      this.cpu.random() % roll.divisor > roll.above
      ? `${roll.action}+${roll.offset}`
      : null;
  }

  /** @internal */
  action(
    f: Fighter,
    action: Action,
    restart = false,
    branch?: ObjectKey | null,
  ) {
    if (f.action === action && !restart) return;
    // A neutral action takes its tests of a global first (export_fighter):
    // ZAKU's and PAC-HELO's of global 10 for 10, as story's select screen
    // leaves it, enter their mode select's stance from 通常立ち (PC 3), which
    // ends each tick back into neutral (PC 22), and from their turns
    // ボタンガード立ち (31, PCs 246, 250), which runs out.
    const test = neutralTestsOf(f.who)[action]?.find((e) =>
      this.passes(f, f, e),
    );
    if (test) return this.enterSource(f, test.action, test.offset);
    // The last pulse tints him even if round-end cleanup already cleared
    // the absorbed copies. Always reset the tint on leaving REBIRTH.
    if (f.who === 'fivetimes' && f.branch === 18120) {
      f.wake.absorbed = undefined;
      f.color = NORMAL_COLOR;
    }
    if (f.wings && action !== 'script') foldWings(this, f);
    if (f.who === 'dora' && action !== 'script') f.pierceCastTick = undefined;
    if (action !== 'jump') f.jump = 0;
    // KO Normal's PC 607 adds ten stop ticks to the other fighter.
    if (action === 'down' && this.koHolds(f)) this.pauseOthers(f, 10);
    // Several contacts can queue one reaction before the next tick.
    if (action === 'hit' || action === 'hitRapid' || action === 'hitPull')
      f.recoilIndex =
        action === 'hitPull' ? 1 : Math.max(0, f.contactsTaken - 1);
    f.rapidHits =
      action === 'hitRapid' || action === 'airHitRapid' ? f.rapidHits + 1 : 0;
    f.action = action;
    f.age = 0;
    f.connected = false;
    if (action !== 'script') f.opening = false;
    // Air reactions land straight into idle, as landing without a handler
    // clears the bits too (0x4124c3).
    if (neutralActions.has(action)) {
      toNeutral(f);
    }
    f.branch =
      branch === undefined ? this.roll(f.who, rolls(f.who)[action]) : branch;
    if (action === 'down') {
      f.branch ??= this.koTest(f);
      if (this.koHolds(f)) this.koFreeze(f);
    }
    f.copy = null;
    f.slideBase = 0;
    f.resume = undefined;
    // 0x410d50 stops a player entering an action on the ground, and keeps an
    // airborne one's motion: Zoma's moves take this.
    const flying = action === 'script' && (f.y < 0 || f.vy !== 0);
    f.fired = -1;
    if (!flying) f.ax = 0;
    f.box = null;
    f.boxes = [];
    f.responses = [];
    f.bare = false;
    // 0x40e510 clears the handlers.
    f.onHit = f.onGuard = f.onLand = f.onWall = f.onClash = 0;
    // A source action's own op 0x23 sets its colour, and a clip action's op
    // 0x1e its window as its display starts (enter).
    if (action !== 'script') {
      f.color = entryColor(action, f.who) ?? f.color;
      f.window = null;
      // Authored (HPA-1357): leaving `script` leaves a super (HPA-1009: and
      // the entry he entered).
      f.super = false;
      f.entry = 0;
      f.broke = null;
      f.grabbed = null;
      f.cast++;
    }
    f.entered = null;
    if (action !== 'superHeld') f.held = null;
    // Scripts own their motion: each starts still until its op 0x01 commands.
    if (action === 'script') {
      if (!flying) f.vx = f.vy = f.gravity = 0;
    } else if (
      action === 'superHeld' ||
      action === 'shock' ||
      action === 'planted' ||
      action === 'dazed'
    ) {
      f.vx = f.vy = 0;
      f.gravity = 0;
      f.moving = 0;
      // CHUCK HIT's op 0x01 drops its victim from rest at gravity 80
      // (Ryuko's PC 1730; every twin's alike), on the floor too, where it
      // sinks a tick's motion and lands at the next step (0x41187f). Op
      // 0x14 holds nothing (only op 0x07 sets +0x40), so Chuck Hit's (PC
      // 2765) runs it again for another tick before action 199 holds it;
      // one op 0x07 holds is stopped for good (0x40f963) and never moves.
      if (action === 'superHeld' && !f.held?.pose) {
        f.gravity = 80 * SOURCE_ACCELERATION_SCALE;
        f.moving = 'velocity';
      }
    } else if (f.gravity === 0) f.gravity = 0.24;
    if (action === 'down' || action === 'koAgain') {
      f.vx = 0;
      f.gravity = 0.24;
      f.moving = 0;
    }
    if (action === 'getUp' && GET_UP_ROLLS.has(f.who))
      this.rollPass(f, twin(f.who, GET_UP));
  }

  // The action of a standing fighter's round result (+0xe007): 1 win (57),
  // or 3 draw (65), which the result states (0x409444, 0x409519) also give
  // the loser once the timer (0x470050) has run out. A story's may be 2, the
  // lose action (0x411038). Authored (HPA-972): a summon takes its side's
  // result, in Vs., practice and story alike.
  private result(f: Fighter) {
    const index = this.fighters.indexOf(f);
    const ally = !this.hostile(0, index);
    if (this.battle) {
      const lose = this.seconds === 0 ? 3 : 2;
      const code =
        this.results[index] ??
        (this.winner === 'draw'
          ? 3
          : this.winner === 'player'
            ? ally
              ? 1
              : lose
            : !index
              ? lose
              : ally
                ? 3
                : 1);
      return (['win', 'lose', 'draw'] as const)[code - 1];
    }
    return this.winner !== 'draw' && (this.winner === 'player') === ally
      ? 'win'
      : 'draw';
  }

  // A result rolls its op 0x20s at their records (0x417a22), and takes its
  // op 0x1f tests of a player variable: G Suneo's 勝ち rolls into Random win
  // (52, PC 696), YINAN's tests variable 0 for Win 1 EX (81, PC 909). A
  // branch taken plays its target's timeline from there, its records at
  // once, rolling, testing, moving and setting handlers as it goes: TTRO's
  // WIN 2 (58) floats up at raw −200. Run out, it jumps on: Z-MEGA's
  // Shin-form Win2 (66) back into 勝ち + 9 (PC 634), YINAN's Stop (97) into
  // her draw + 14 (PC 1157). A draw moves by its own op 0x01s: ERUS's
  // hops (PC 701) and lands into its handler (67 + 18, PC 706).
  private rollResult(f: Fighter) {
    const result = f.action === 'win' || f.action === 'draw' ? f.action : null;
    const key = result
      ? (f.branch ?? RESULT_SCRIPTS[f.who][result])
      : f.action === 'koLand' && f.branch;
    if (!key || this.resultEvents(f, key, f.age)) return;
    // Its records at the tick it runs out run before its jump.
    const ran = f.branch && script(f.branch, f.who);
    // An EX stand returns into the call its demo stand's test jumped out of
    // (0x4125ea): YINAN's Win 2 and Win 3 (82, 90) call Demo Stand (36, PCs
    // 953, 1046), whose test of variable 0 for 100 (PC 543) enters her EX
    // stance (35), and GON's RANDOM WIN (68) Stand DEMO (31, PC 719), whose
    // test (PC 335) enters Stand DEMO 2 (32).
    if (
      ran &&
      ran.end === 'end' &&
      f.resume &&
      f.age === animationDuration(f.branch!, f.who)
    ) {
      const { clip, t, skip } = f.resume;
      [f.branch, f.age, f.resume] = [clip, t, undefined];
      this.resultEvents(f, clip, t, skip);
      return;
    }
    if (
      ran &&
      ran.end === 'jump' &&
      ran.next !== null &&
      f.age === animationDuration(f.branch!, f.who) &&
      this.enterResult(f, sourceKey(ran.next, ran.offset ?? 0))
    )
      return;
    if (f.vx || f.vy || f.y < 0) f.moving = 'velocity';
  }

  // A result timeline's records at `age`, past `skip`; true once one
  // branches.
  private resultEvents(f: Fighter, key: ObjectKey, age: number, skip = 0) {
    const owner = this.fighters.indexOf(f);
    // Its displays carry its sounds; one with none cues them here, as the
    // drawn branch does those past its last: ZIRO's KO voice (PC 829). A
    // result's clip carries its own.
    const { frames, end } = script(key, f.who);
    const carried = !frames.length
      ? 0
      : key === f.branch && end === 'jump'
        ? animationDuration(key, f.who)
        : Infinity;
    for (const event of eventsAt(key, age, f.who).slice(skip)) {
      if (
        event.op === 'motion' ||
        event.op === 'handler' ||
        event.op === 'stop' ||
        (event.op === 'sound' && event.t >= carried)
      )
        this.runEvent(f, owner, event);
      // SOU's demo stand checks his life (op 0x11, PC 308) into DEMO stand 3
      // (31) at 144 or less, before its EX test: his win and draw call it.
      if (event.op === 'life') {
        if (
          event.below
            ? f.hp > lifeMark(f, event.value)
            : f.hp < lifeMark(f, event.value)
        )
          continue;
        if (event.resume) f.resume = { clip: key, ...event.resume };
        // A KO down's names the fighter's own get-up action — ZIRO's 70
        // at 60 enters his 161 — not a result branch, so enter it as
        // koRecovery does, under its same authored gate; closed, the
        // rolled records still run.
        if (f.action === 'koLand') {
          if (
            this.br ||
            this.picking ||
            this.winner ||
            this.globals[15] === 100
          )
            continue;
          this.enterSource(f, event.target, event.offset);
          return true;
        }
        if (this.enterResult(f, sourceKey(event.target, event.offset)))
          return true;
        continue;
      }
      if (event.op !== 'random' && event.op !== 'test') continue;
      // A drawn branch takes a test out of a call, returning into it; the
      // result's own clip draws its EX stands (exStands).
      if (
        event.op === 'random'
          ? this.cpu.random() % event.divisor <= event.above
          : event.called ||
            (event.resume && key !== f.branch) ||
            !this.passes(f, f, event)
      )
        continue;
      // Authored (HPA-1251): a B.R. KO down keeps its voice roll within
      // KO_DOWN, but takes no random branch out of it — ZIRO's can reach
      // Random lose (75), which leaves him standing — and falls through to
      // the ordinary ko DOWN2/DOWN3 timeline instead (with the roll drawn so
      // the shared RNG sequence stays aligned).
      if (
        event.op === 'random' &&
        this.br &&
        f.action === 'koLand' &&
        f.hp === 0 &&
        event.action !== twin(f.who, KO_DOWN)
      )
        continue;
      if (event.op === 'test' && event.resume)
        f.resume = { clip: key, ...event.resume };
      if (this.enterResult(f, sourceKey(event.action, event.offset)))
        return true;
    }
    return false;
  }

  // A branch with no display runs at once, on into its closing jump:
  // 3-TIMES's voice picks (94 + 6, ..., PCs 770–788) cue a sound and jump
  // to his stance (94 + 22). One that ends there keeps the fall-through.
  private enterResult(f: Fighter, key: ObjectKey): boolean {
    const { frames, end, next, offset = 0 } = script(key, f.who);
    if (frames.length) {
      [f.branch, f.age] = [key, 0];
      this.rollResult(f);
      return true;
    }
    if (this.resultEvents(f, key, 0)) return true;
    return (
      end === 'jump' &&
      next !== null &&
      this.enterResult(f, sourceKey(next, offset))
    );
  }

  // Ryuko's KO Normal tests global 3 for 0 (PC 597), jumping to + 5 past
  // setting variable 3 to 100 (PC 598) outside a story; enter runs the
  // records before the test, as before a roll.
  private koTest(f: Fighter) {
    const ko = twin(f.who, LOSE + 1);
    const test = script(ko, f.who).events.find(
      (e) => !e.t && e.op === 'test' && e.action === ko && this.passes(f, f, e),
    );
    return test?.op === 'test' ? sourceKey(test.action, test.offset) : null;
  }

  // Whether the fighter's KO stops the arena: the others' ten ticks (PC
  // 607), its freeze to global 6 (PCs 606, 610) and PC 611's 40-tick
  // hold. Authored (HPA-972): once the round is decided, a losing summon
  // adds no arena stop, which would otherwise chain 40 ticks per summon
  // over the celebration. A native loser's hold stays.
  private koHolds(f: Fighter) {
    return !this.winner || this.fighters.indexOf(f) < this.nativeCount;
  }

  // KO Normal's freeze (global 6) at the fighter's age, from the timeline
  // it draws: Ryuko's adds 10 (PC 606), then 40 at age 5 (PC 610). ASURA's
  // voice roll (PC 416) jumps past its 10 to + 15 (PC 418) when it fails.
  private koFreeze(f: Fighter) {
    let key: ObjectKey = f.branch ?? twin(f.who, LOSE + 1);
    const { end, next, offset = 0 } = script(key, f.who);
    if (!animationDuration(key, f.who) && end === 'jump' && next !== null)
      key = sourceKey(next, offset);
    for (const event of eventsAt(key, f.age, f.who))
      if (event.op === 'freeze') this.freeze += event.add;
  }

  // KO DOWN's own records: an op 0x1f test of global 15 finds the round
  // over and jumps into the down past the check (Ryuko's PC 645), else a
  // life test (op 0x11, HP ≥ 1) at its own tick — 60 for most players,
  // AMIRO's at 62, DoraEmon's at 61 and 62, ASTROMAN's at 130, RARIO's at
  // 66, TRAINING's at the landing itself (0) — enters the fighter's own
  // get-up, which in a story a slot's KO bonus can have restored
  // (0x40e863). ZAKU's and PAC-HELO's downs test variable 11 instead
  // (KO_SCRIPTS). Authored (HPA-973): the check stands down once the loss
  // is being picked or the result is set, and on a B.R. route — the last
  // the source's own test reads, but TRAINING's, which has none, needs
  // the gate's picking and winner too.
  private koRecovery(f: Fighter) {
    const events = eventsAt(twin(f.who, KO_DOWN), f.age, f.who);
    if (
      this.br ||
      this.picking ||
      this.winner ||
      this.globals[15] === 100 ||
      events.some((event) => event.op === 'test' && this.passes(f, f, event))
    )
      return false;
    const life = events.find(
      (event) =>
        event.op === 'life' &&
        (event.below
          ? f.hp <= lifeMark(f, event.value)
          : f.hp >= lifeMark(f, event.value)),
    );
    if (life?.op !== 'life') return false;
    this.enterSource(f, life.target, life.offset);
    return true;
  }

  // ZAKU's and PAC-HELO's downs test variable 11 instead of life
  // (KO_SCRIPTS), so a same-tick KO bonus's restored HP finds no life
  // event to name their get-up: while no variable-11 revival is armed,
  // the fighter gets up under the down check's same gate (HPA-973).
  private koDownGetUp(f: Fighter) {
    if (
      !KO_SCRIPTS.has(f.who) ||
      f.branch !== twin(f.who, KO_DOWN) ||
      this.br ||
      this.picking ||
      this.winner ||
      this.globals[15] === 100 ||
      f.hp <= 0 ||
      script(f.branch, f.who).events.some(
        (event) => event.op === 'test' && this.passes(f, f, event),
      )
    )
      return false;
    this.action(f, 'getUp');
    return true;
  }

  // KO Normal (60) holds both fighters 40 ticks at age 5 (PC 611) and
  // launches at age 14 (PC 617); KO NORMAL 2nd (61) launches at age 6 (PC
  // 631). Each lands into KO DOWN (62), which slides back for ten ticks
  // (PCs 641–644; Amiro's 63 for 12, PCs 710–714), then lies while the round
  // is over (PC 645). RARIO's launch straight up at −1820 (PCs 487, 500),
  // and his KO down (54) sinks through the floor in its displays (PCs
  // 509–516) without sliding; TRAINING's alike (PCs 400, 413, 423–430).
  private moveKO(f: Fighter) {
    if (f.action === 'koLand' && f.branch) {
      this.rollResult(f);
      return true;
    }
    if (f.action === 'koLand') {
      if (!this.koRecovery(f)) this.slideDown(f);
      return true;
    }
    const launch = f.action === 'down' ? 14 : f.action === 'koAgain' ? 6 : 0;
    if (!launch) return false;
    if (f.action === 'down' && f.age === 5 && this.koHolds(f)) {
      this.koFreeze(f);
      this.koStop += 40;
    }
    if (f.age === launch) {
      const straight = STRAIGHT_KO.includes(styleOf(f.who));
      f.vx = straight ? 0 : -f.facing * 500 * SOURCE_VELOCITY_SCALE;
      f.vy = (straight ? -1820 : -1520) * SOURCE_VELOCITY_SCALE;
      f.gravity = 90 * SOURCE_ACCELERATION_SCALE;
      f.airAge = 0;
    }
    if (f.age >= launch) {
      f.airAge++;
      f.moving = 'velocity';
    }
    return true;
  }

  private recoverKnockdown(f: Fighter) {
    if (
      (f.action === 'knockdown' || f.action === 'bounceDown') &&
      f.age >= animationDuration(f.action, f.who)
    )
      this.action(f, 'getUp');
  }

  // GIANT!! MUSIC ATTACK (133) loops until another action takes the victim,
  // each pass first running its records: Ryuko's rolls rand() % 31 > 1 to
  // jump past its sound (PCs 1803–1807); Giant's spawns love heart (440, PC
  // 1944). MASA's and 3-TIMES's roll rand() % 3 > 1 (PCs 2036, 1936) past a
  // voice that a chain of rolls picks (PCs 2040–2061, 1940–1961), each pick
  // jumping on into their call of its two displays.
  private musicAttack(f: Fighter) {
    if (f.action !== 'musicAttack') return false;
    if (f.age % animationDuration('musicAttack', f.who)) return true;
    this.rollPass(f, twin(f.who, 133));
    return true;
  }

  // A pass's first records (or only its sounds), through its rolls and its
  // jumps with no display.
  private rollPass(f: Fighter, key: ObjectKey, sounds = false): void {
    const { events, frames, end, next, offset = 0 } = script(key, f.who);
    for (const event of events) {
      if (event.t) return;
      if (event.op === 'random') {
        if (this.cpu.random() % event.divisor > event.above)
          return this.rollPass(
            f,
            sourceKey(event.action, event.offset),
            sounds,
          );
      } else if (!sounds || event.op === 'sound')
        this.runEvent(f, this.fighters.indexOf(f), event);
    }
    if (!frames.length && end === 'jump' && next !== null)
      this.rollPass(f, sourceKey(next, offset), sounds);
  }

  // Each jump's own op 0x01: Ryuko's up at raw −1450, forward and back at
  // ±400 and −1400, under gravity 80 (PCs 54, 69, 84); 3-TIMES's at −1650
  // under 100. ALPHA's then rolls rand % 3 > 1 past his voice (PCs 51, 83,
  // 108; 66 yowai), which jumpClips leaves to it.
  private launchJump(f: Fighter) {
    const index = CHARACTERS[f.who].jumps[f.jump];
    const { events } = script(yowai(f) ? yowaiKey(index, f.who) : index, f.who);
    const launch = events.find((event) => event.op === 'motion');
    if (launch?.op === 'motion') motion(f, launch);
    f.airAge = 0;
    const at = events.findIndex((e) => e.op === 'random' && e.t === launch?.t);
    const roll = events[at];
    if (roll?.op === 'random' && this.cpu.random() % roll.divisor <= roll.above)
      for (const event of skippedBy(events, at))
        this.runEvent(f, this.fighters.indexOf(f), event);
  }

  // Chuck 消える (143) holds its blank display for 100 ticks, then jumps into
  // rambu AIR (122, PC 1965), running its first records at once.
  private vanish(f: Fighter) {
    if (f.action !== 'vanish') return false;
    if (f.age >= animationDuration('vanish', f.who)) {
      this.queue(f, 'rushAirHit');
      this.enterPending(f);
    }
    return true;
  }

  // GON MISS (137) floats until its display ends (PC 1873). Then its op
  // 0x15 (PC 1874) takes 40 life from the victim and adds 5 power to it and
  // 3 to the striker; ALPHA's and ZENKA's take 40 more unless their yowai
  // form holds variable 14 at 10 (PCs 2570–2571, 2110–2111). PC 1875 jumps
  // into HISA (80), running its first records at once: 13 stop ticks for
  // both and its own power. Life that runs out queues the lose action.
  private gonMiss(f: Fighter) {
    const end = animationDuration('gonMiss', f.who);
    if (f.action !== 'gonMiss' || f.age < end) return false;
    const striker = this.met(f);
    for (const event of script(twin(f.who, GON_MISS), f.who).events) {
      if (event.t !== end) continue;
      if (event.op === 'test' && this.passes(f, f, event)) break;
      if (event.op !== 'power') continue;
      const damage = this.loseLife(
        f,
        outgoingDamage(this, striker, f, -event.selfLife),
      );
      if (striker) striker.damage += damage;
      addPower(f, event.selfPower);
      if (striker) addPower(striker, event.otherPower);
    }
    if (this.koProtected(f)) {
      this.knockOut(f);
      return true;
    }
    this.queue(f, 'launchAway', 13, 13);
    this.enterPending(f);
    if (f.hp === 0) this.knockOut(f);
    return true;
  }

  private moveLaunch(f: Fighter) {
    const motion = launchMotion[f.action];
    if (!motion) return false;
    // Victim actions hold their impact pose before the motion command.
    if (motion.drift && f.age < motion.tick)
      f.moving = f.facing * motion.drift * SOURCE_VELOCITY_SCALE;
    if (f.age === motion.tick) {
      const vx = LAUNCH_VX[styleOf(f.who)]?.[f.action] ?? motion.vx;
      f.vx = f.facing * vx * SOURCE_VELOCITY_SCALE;
      f.vy = motion.vy * SOURCE_VELOCITY_SCALE;
      f.gravity = motion.gravity * SOURCE_ACCELERATION_SCALE;
      f.airAge = 0;
    }
    if (f.age >= motion.tick) {
      f.airAge++;
      f.moving = 'velocity';
    }
    return true;
  }

  private slideReaction(f: Fighter) {
    const style = styleOf(f.who);
    const slide =
      (clipEx(f) && EX_SLIDES[style]?.[f.action]) ||
      (OWN_SLIDES[style]?.[f.action] ?? reactionSlides[f.action]);
    if (slide) {
      if (
        f.age >=
        (slide.until ?? animationDuration(f.action as AnimatedAction, f.who))
      )
        f.vx = 0;
      else if (f.age >= slide.start) {
        f.vx =
          f.facing *
          ((slide.velocity + f.slideBase) * SOURCE_VELOCITY_SCALE +
            (f.age - slide.start + 1) *
              slide.acceleration *
              SOURCE_ACCELERATION_SCALE);
        f.moving = f.vx;
      } else if (f.slideBase)
        f.moving = f.vx = f.facing * f.slideBase * SOURCE_VELOCITY_SCALE;
    }
    this.slideDown(f);
  }

  // Down normal and Chuck DOWN DOWN (146, 147; PCs 1985, 2001), every
  // player's, and KO DOWN (62, PC 641) slide back at raw −200 for their first
  // 10 ticks, Amiro's KO DOWN for 12 (PCs 710–714), from the tick they're
  // entered, a landing's too: the landing step enters them before the motion
  // pass (0x412564).
  private slideDown(f: Fighter) {
    const style = styleOf(f.who);
    const ticks =
      f.action === 'knockdown' || f.action === 'bounceDown'
        ? 10
        : f.action === 'koLand' && !f.branch && !STRAIGHT_KO.includes(style)
          ? style === 'amiro'
            ? 12
            : 10
          : 0;
    if (f.age < ticks) f.moving = -f.facing * 200 * SOURCE_VELOCITY_SCALE;
  }

  // A victim follows its holder's script until an action is queued for it
  // (0x412331), by the holder's op 0x14 or a strike, whatever the holder
  // does meanwhile: one op 0x07 holds stays stopped (+0x40 at -1, 0x412397),
  // and HIT SHOCK INFIN (88) and GIANT!! MUSIC ATTACK (133) loop.
  private holdVictims() {
    this.fighters.forEach((target) => {
      if (target.pending) return;
      // No op 0x07 holding it, CHUCK HIT runs its 10- and 30-tick displays
      // (Ryuko's PCs 1733, 1737; every twin's alike) out into neutral
      // (0x4126de): KATE's Dash att Hit (245) never holds its victim.
      if (
        target.action === 'superHeld' &&
        !target.held?.pose &&
        target.age >= animationDuration('superHeld', target.who) &&
        !this.runOut(target)
      )
        this.action(target, 'idle');
    });
  }

  // The guard reactions run their own op 0x24 checks at their ages, once
  // their op 0x10 has found a stock (else it enters a twin without them,
  // 150/152): Ryuko's a fresh Hit Up (PCs 2016–2021, 2073–2083, …), Zoma's
  // Hit Up at ages 0 and 8 and P+K (0x2090) at 18. Each enters COUNTER HIT.
  private counter(f: Fighter, history: number[]) {
    // Authored (HPA-1010): one due for his phase's move answers no guard with
    // it, as he enters no command (rules/phase.ts, phaseDue): a Hit Up pressed
    // as the chip took him to the mark would else be read by the guard's checks.
    if (!blocks.has(f.action) || phaseDue(f)) return false;
    const key = twin(f.who, REACTION_INDEX.get(f.action)!);
    const stock = script(key, f.who).events.find((e) => e.op === 'stock');
    if (stock?.op === 'stock' && f.stock <= stock.min) return false;
    const check = eventsAt(key, f.age, f.who).find(
      (e) => e.op === 'command' && commanded(history, e.steps, e.window),
    );
    if (check?.op !== 'command') return false;
    this.enterSource(f, check.action, check.offset);
    return true;
  }

  // Runs a scripted fighter's events once per action age.
  private fireEvents(f: Fighter) {
    if (f.action !== 'script' || f.fired === f.age) return;
    if (crowdedPiercer(f, this.fighters)) {
      this.branchTo(f, STAGE_PIERCER);
      return;
    }
    f.fired = f.age;
    const owner = this.fighters.indexOf(f);
    const key = timeline(f);
    if (f.wings) {
      const step = wingsStep(this, f, this.history[owner]);
      if (step) return this.enterSource(f, step);
    }
    rearm(f, key, f.age);
    // A branch has run its own events instead.
    for (const event of eventsAt(key, f.age, f.who))
      if (this.runEvent(f, owner, event)) return;
  }

  // True when the object jumped to another timeline.
  private fireEffect(e: Effect) {
    rearm(e, e.clip, e.age);
    for (const event of eventsAt(e.clip, e.age, e.who))
      if (this.runEvent(e, e.owner, event)) return true;
    return false;
  }

  // An action change (0x410cf0) by number: the engine states and a player's
  // own victim reactions (Ryuko's Musashi finish ends in FLY NO HIT, 97;
  // Giant's chuck in his, 101; KAY's Matriel hit Down lands, slot 1 at PC
  // 4637, in his knockdown, 151) play as the port's actions, and any other
  // source action runs its timeline. A reaction entered so runs its op
  // 0x15 power and op 0x1a stops; export_fighter checks no offset goes past
  // its first display.
  private enterSource(f: Fighter, index: number, offset = 0) {
    // Authored (HPA-1010): a move of his afterimage's spec begins or goes on
    // (rules/echo.ts).
    echoNote(f, index, offset, this.roundTicks);
    if (f.wings && !wingMove(index)) foldWings(this, f);
    const ryuko = twinOf(f.who, index) ?? 0;
    const named =
      (offset ? undefined : NEUTRAL[f.who][index]) ??
      (ryuko === KNOCKDOWN
        ? 'knockdown'
        : ryuko === GET_UP
          ? 'getUp'
          : ryuko === FLY_SIDE_WALL
            ? 'flySideWall'
            : RESPONSE_REACTIONS[ryuko]?.action);
    const key = sourceKey(index, offset);
    if (named) {
      this.action(f, named, true);
      // Its records before its first display run as it is entered
      // (0x412564): Giant's K3 hit (197) ends in his own HISA (84, PC 2843),
      // whose op 0x15 credits the opponent 5 and op 0x1a stops both 13 (PCs
      // 890, 893). An offset past them skips them, as Drop P lend's TWIS
      // HIT + 12 (90, PC 5137) does.
      if (exported(key, f.who))
        for (const event of script(key, f.who).events)
          if (!event.t && (event.op === 'power' || event.op === 'stop'))
            this.runEvent(f, this.fighters.indexOf(f), event);
      // Clothes off runs out into FLY NO HIT + 19 (PC 1267), past its
      // displays to its launch (PC 1186), entered at that age
      // (export_fighter checks every player's).
      if (named === 'fly' && offset) {
        f.age = launchMotion.fly!.tick;
        this.moveLaunch(f);
      }
      return;
    }
    // A target one past its action's end runs out at once (0x4125ea): DIDO's
    // >HE300 Hit5 lands in en300 hit + 28 (slot 1, PC 5047), so she stands;
    // RARIO 1UP (117) has no display, so its op 0x15 runs and it runs out.
    // Both in the step that enters it: a landing or handler zeroes the wait
    // (+0x3c), and the record loop then meets the end first (0x4125bc).
    if (!animationDuration(key, f.who) && script(key, f.who).end === 'end') {
      for (const event of script(key, f.who).events)
        this.runEvent(f, this.fighters.indexOf(f), event);
      if (!this.runOut(f)) this.action(f, 'idle');
      return;
    }
    // Authored (HPA-973): retain a cast's tick across follow-ups while
    // resetting on any fresh 338/339 entry at offset 0.
    if (f.who === 'dora')
      if (!offset && (index === 338 || index === 339))
        f.pierceCastTick = this.roundTicks;
      else if (!DORA_PIERCE.has(index)) f.pierceCastTick = undefined;
    this.action(f, 'script', true);
    f.branch = key;
    this.fireEvents(f);
    // One with no display runs on through its last op 0x0a in the same step:
    // GIGI's 技名11 (285), his Air Bike K's landing (slot 1, PC 4353), spawns
    // Fly bike (284, PC 4517) and enters Dragon lend (240, PC 4518).
    const { end, next, offset: at = 0 } = script(key, f.who);
    if (
      f.action === 'script' &&
      f.branch === key &&
      end === 'jump' &&
      next !== null &&
      !animationDuration(key, f.who)
    )
      this.enterSource(f, next, at);
  }

  // A handler's target, "action+offset" entering mid-action.
  private enterKey(f: Fighter, key: ObjectKey) {
    const [index, offset = 0] = String(key).split('+').map(Number);
    this.enterSource(f, index, offset);
  }

  // A jump to another timeline (ops 0x16, 0x1f, 0x20 and 0x24) runs its
  // first records at once, in place of the rest of this step's. The step's
  // record loop gives up past 300 records (0x4125c0), deleting the object
  // (0x413b7b, 0x40e4a0) with a ScriptMainLoopError: RARIO's Team VS 1P 270
  // (40) jumps to itself while his life is below 180 (PC 350), where his
  // other checkers jump on to the next. ponytail: it counts chained jumps,
  // each two records at the least, not records; a fighter, whose own
  // deletion the port can't play, stays where it is.
  private branchTo(actor: Fighter | Effect, key: ObjectKey): boolean {
    if (this.jumps === 150) {
      if ('clip' in actor) this.delete(actor);
      return true;
    }
    this.jumps++;
    try {
      return this.jump(actor, key);
    } finally {
      this.jumps--;
    }
  }

  private jump(actor: Fighter | Effect, key: ObjectKey) {
    actor.age = 0;
    if ('clip' in actor) {
      actor.clip = key;
      // A stage object that runs out with no display between, as Sakura
      // Street's roll past the end of action 17 does (PC 159, 0x4125ea),
      // restarts at once (0x4127b7).
      const { frames, end } = script(key, actor.who);
      if (
        !this.fireEffect(actor) &&
        actor.stage &&
        !frames.length &&
        end === 'end'
      )
        this.branchTo(actor, actor.stage.home);
    } else {
      if (
        actor.who === 'dora' &&
        !DORA_PIERCE.has(Number(String(key).split('+')[0]))
      )
        actor.pierceCastTick = undefined;
      // Authored (HPA-1010): a chain's next step goes on the afterimage's
      // recording, entered by a `command` event's jump as it is.
      const [id, entered = 0] = String(key).split('+').map(Number);
      echoNote(actor, id, entered, this.roundTicks, true);
      actor.branch = key;
      actor.fired = -1;
      this.fireEvents(actor);
      // The record loop runs on through one with no display in the same step
      // (0x4125e8), as an entered one does (enterSource): in a TEAM VS round
      // after his win SEAN's Team VS Start (37) finds his variable 15 set
      // (PC 406), and Skill7 (39) clears it and globals 8 and 9 (PCs
      // 453–455), then jumps past 開始時's end (PC 456): he stands at once.
      const { end, next, offset = 0 } = script(key, actor.who);
      if (
        actor.action !== 'script' ||
        actor.branch !== key ||
        animationDuration(key, actor.who)
      )
        return true;
      if (end === 'end' && !this.runOut(actor)) this.action(actor, 'idle');
      if (end === 'jump' && next !== null)
        this.enterSource(actor, next, offset);
    }
    return true;
  }

  // Op 0x1f's checks (0x4137a4) of the actor's own variables (below selector
  // 0x40), player variables (0x40 up), globals (0x80 up) and global 6 (the
  // freeze), which `pre` sets or adds to first (0x4138df): == (1), > (2) or
  // < (3).
  private passes(
    self: Fighter,
    actor: Fighter | Effect,
    {
      selector,
      compare,
      value,
      pre,
    }: Pick<
      Extract<SourceEvent, { op: 'test' }>,
      'selector' | 'compare' | 'value' | 'pre'
    >,
  ) {
    // Each 開始時 copies the round (0x470044) into its variable 1 first, and
    // YINAN's Flash Att its own x in source pixels ([esi + 8] >> 16), as
    // ANMC P's HUD face object does into global 7 (PC 738).
    if (pre) {
      const set = pre.round
        ? { value: this.round, add: false }
        : pre.x
          ? { value: Math.floor(actor.x / 1.5), add: false }
          : pre;
      const write = (old = 0) =>
        set.add
          ? Math.max(-30000, Math.min(30000, old + set.value))
          : set.value;
      if (selector < 0x40) this.setLocal(actor, selector, set);
      else if (selector === 0x86) this.freeze = write(this.freeze);
      else if (selector < 0x80)
        self.variables[selector & 0x3f] = write(
          self.variables[selector & 0x3f],
        );
      else this.globals[selector & 0x3f] = write(this.globals[selector & 0x3f]);
    }
    const variable =
      selector < 0x40
        ? (actor.locals[selector] ?? 0)
        : selector === 0x86
          ? this.freeze
          : selector >= 0x80
            ? (this.globals[selector & 0x3f] ?? 0)
            : // Authored (HPA-1356): SHUWA's lamp reads as his clock stands,
              // and (HPA-1267) a charge in, a timed state and a burning fuse read as 1;
              // (HPA-1010) DELTA's shards learned and full recall read as they stand.
              (clockRead(this, self, selector & 0x3f) ??
              chargeRead(self, this.effects, selector & 0x3f) ??
              timedRead(self, selector & 0x3f) ??
              fuseRead(self, selector & 0x3f) ??
              memoryRead(self, selector & 0x3f) ??
              phaseRead(self, selector & 0x3f) ??
              echoRead(self, selector & 0x3f, this.roundTicks, () =>
                this.effects.some(
                  (e) => e.echo && e.owner === this.fighters.indexOf(self),
                ),
              ) ??
              wakeRead(
                self,
                selector & 0x3f,
                () => this.effects,
                () => this.fighters.indexOf(self),
              ) ??
              self.variables[selector & 0x3f] ??
              0);
    return compare === 1
      ? variable === value
      : compare === 2
        ? variable > value
        : variable < value;
  }

  // Op 0x16's conditions (0x412da7, table 0x413ce8) on this tick's input:
  // 1 on the ground, 2 and 3 there without or with down, 4 forward (toward
  // the facing at +0x5c), 5 back, 6 up, 7 down, 8 no direction.
  private holds(f: Fighter, owner: number, condition: number) {
    const input = this.inputs[owner];
    const grounded = f.y >= 0 && f.vy >= 0;
    const [forward, back] =
      f.facing === 1 ? [input.right, input.left] : [input.left, input.right];
    return !![
      grounded,
      grounded && !input.crouch,
      grounded && input.crouch,
      forward,
      back,
      input.jump,
      input.crouch,
      !input.left && !input.right && !input.jump && !input.crouch,
    ][condition - 1];
  }

  // Op 0x0b calls an action once; running out returns after the call
  // (+0x85, 0x412625). Ryuko's (228, 229) have no displays, so their
  // records run at once, and a passing check jumps into the other.
  private runCall(
    actor: Fighter | Effect,
    owner: number,
    key: ObjectKey,
  ): void {
    for (const event of script(key, actor.who).events)
      if (event.op !== 'test') this.runEvent(actor, owner, event);
      else if (this.passes(this.fighters[owner], actor, event))
        return this.runCall(
          actor,
          owner,
          sourceKey(event.action, event.offset),
        );
  }

  // 0x40f36a, 0x40f88c: a hit or guard queues the striking object's op 0x02
  // handler, which its next step enters.
  private handle(e: Effect, guarded: boolean) {
    const handler = guarded ? e.onGuard : e.onHit;
    if (handler === undefined) return;
    Object.assign(e, {
      onHit: undefined,
      onGuard: undefined,
      pending: handler,
    });
  }

  // True when the actor jumped to another timeline.
  private runEvent(
    actor: Fighter | Effect,
    owner: number,
    event: SourceEvent,
  ): boolean {
    const self = this.fighters[owner];
    // Authored (HPA-1010): an afterimage plays only the events of its fighter's
    // script that are the move's own; the rest are his (rules/echo.ts).
    if ('clip' in actor && actor.echo && !echoPlays(event.op)) return false;
    // Ops 0x07, 0x14 and 0x15 reach +0xdef9's player (met). A stage's
    // objects have no player. The floor marks of an afterimage are its own.
    const other = self && this.met(self);
    const marked = ('clip' in actor && actor.echo) || self;
    switch (event.op) {
      case 'spawn': {
        // 0x412ac0: Zoma's spawn into his slot r[12] while its object lives
        // jumps to r[5:7] instead, if set (FIRE enters P 1 while its
        // fireball flies).
        if (
          event.busy &&
          !(event.flags & 4) &&
          !('clip' in actor) &&
          actor.action === 'script' &&
          this.effects.some((e) => e.owner === owner && e.slot === event.slot)
        )
          return this.branchTo(actor, sourceKey(event.busy, event.busyOffset));
        const child = this.spawnObject(actor, owner, event);
        if (child && self?.wings && actor === self) launch(this, self, child);
        // Air H fires at ticks 10 and 19. Either shot can miss.
        if (child && actor.who === 'fivetimes' && event.action === 216)
          child.strikes = actor.age < 19 ? 2 : 3;
        break;
      }
      // Authored (HPA-1267): floor marks (rules/marks.ts). The object that
      // draws a mark stands on the floor with no slot, at the event's
      // priority, and is the mark's: so is each object it spawns.
      case 'mark': {
        // `at` 1 digs it under the opponent the move met (TOPPA!), kept
        // where it stands now, instead of under the actor.
        const x = event.at && other ? other.x : actor.x;
        const { mark, closed } = markMake(marked, x);
        if (closed) markClose(this.effects, closed, (e) => this.delete(e));
        this.spawnObject(
          {
            x,
            y: 0,
            facing: actor.facing,
            super: actor.super,
            mark,
            echo: 'clip' in actor ? actor.echo : undefined,
          },
          owner,
          { ...event, flags: 6, x: 0, y: 0, slot: 0 },
        );
        break;
      }
      case 'pick':
        if (
          !markPick(
            marked,
            event.which,
            event.which === NEAREST_TO_ME
              ? actor.x
              : (self.target?.x ?? self.x),
            marksClosing(this.effects, owner),
          ) &&
          event.action
        )
          return this.branchTo(actor, sourceKey(event.action, event.offset));
        break;
      case 'place': {
        if (!marked.markAt) break;
        // An object (the dynamite falling down a hole) only drops onto it; an
        // afterimage also turns to the opponent it dives at.
        if ('clip' in actor) {
          actor.x = marked.markAt.x;
          if (actor.echo && self.target && self.target.x !== actor.x)
            actor.facing = self.target.x < actor.x ? -1 : 1;
          break;
        }
        // The exit is the mark's x kept inside the walls the first time it
        // is placed: the camera moves on while she is under the floor, and
        // a second clamp against it would move her from where the dust
        // showed. She faces her target; on a tie (it stands on the mark, or
        // within TIE_BEHIND of it, as one TOPPA! planted does) she keeps her
        // facing and stands behind it, so its push puts it ahead of her.
        const x = (self.markExit ??= wallX(
          actor,
          marked.markAt.x,
          this.stageWidth,
        ));
        const at = self.target?.x;
        const tied = at !== undefined && Math.abs(at - x) < TIE_BEHIND;
        actor.x = tied ? x - actor.facing * TIE_BEHIND : x;
        if (at !== undefined && !tied) actor.facing = at < x ? -1 : 1;
        break;
      }
      // Authored (HPA-1267): a mark closes by itself (the object of a mark
      // closes its own), and a fuse is lit (rules/marks.ts).
      case 'close': {
        const mark = 'clip' in actor ? actor.mark : undefined;
        if (mark) markEnd(marked, mark, this.effects, (e) => this.delete(e));
        break;
      }
      // Authored (HPA-1267): the object's `bind` is read as it spawns
      // (spawnObject, rules/bound.ts).
      case 'bind':
        break;
      case 'fuse':
        fuseLight(self, {
          ticks: event.ticks,
          action: event.action,
          offset: event.offset,
          z: event.z,
          super: Boolean(actor.super),
          entry: actor.entry,
          cast: actor.cast,
        });
        break;
      // Authored (HPA-1267): a timed state (rules/timed.ts).
      case 'state':
        timedBegin(self, event.ticks);
        break;
      // Authored (HPA-1010): the move memory burns, starts or pays back its
      // full recall and flashes a shard's name (rules/memory.ts). Only the
      // fighter's own moves do (an object's event is no fighter's).
      case 'burn':
        if (actor !== self) break;
        if (event.later) memoryBurnLater(self);
        else this.burnt(owner, memoryBurn(self));
        break;
      case 'recall':
        if (actor === self) recallBegin(self, !!event.start);
        break;
      case 'payback':
        if (actor === self) recallPayback(self, self.target ?? undefined);
        break;
      // Authored (HPA-1010): none after the round is decided, whose cleanup
      // (memoryEnd) has cleared them, or a cut still playing would show its own
      // for a draw.
      case 'name':
        if (actor === self && !this.over)
          memoryName(self, event.index, event.x, event.y);
        break;
      // Authored (HPA-1010): the fighter turns to the opponent he fights, as
      // FLASHBACK's cuts do before each dash, or with `downwind` (HPA-1051)
      // to where the wind blows, keeping his facing while there is none. A
      // `veto` is read as the command enters the move (`command`), never as it
      // plays.
      case 'turn':
        if (actor !== self) break;
        if (event.downwind) self.facing = this.wind.dir || self.facing;
        else if (self.target) self.facing = self.target.x < self.x ? -1 : 1;
        break;
      case 'veto':
        break;
      // Authored (HPA-1010): the fighter leaves the afterimage of the move he
      // last began (rules/echo.ts), which the match takes as it would any
      // object's first step. Only the fighter's own move does.
      case 'echo': {
        const body = actor === self ? echoMake(self, owner) : undefined;
        if (body) this.take(body);
        break;
      }
      // Authored (HPA-1080): the fighter leaves a still afterimage where he
      // stands, or calls those that wait (rules/wake.ts), which the match takes
      // as it would any object. A decided round leaves none, and each of its
      // ticks takes them all before any script runs, so a call finds none.
      case 'wake':
        if (actor === self && !this.winner && !this.picking)
          this.cue(owner, wakeEvent(self, event.gap, this.roundTicks));
        break;
      case 'absorb':
        if (actor === self) {
          self.wake.absorbed = {
            copies: self.wake.waiting,
            ticks: event.ticks,
          };
          self.wake.waiting = [];
        }
        break;
      case 'pulse':
        if (
          actor === self &&
          self.wake.absorbed &&
          self.hp > 0 &&
          !this.winner &&
          !this.picking
        )
          this.gainLife(
            self,
            lifeAmount(self, event.life + self.wake.absorbed.copies.length),
          );
        break;
      case 'rally':
        if (actor === self) {
          const { dashes, cue } = wakeRally(
            self,
            owner,
            event,
            this.roundTicks,
          );
          this.cue(owner, cue);
          dashes.forEach((dash) => this.take(dash));
        }
        break;
      // Authored (HPA-1081): every afterimage that waits becomes the event's
      // object where it stood, in no slot, or is only gone.
      case 'spend':
        if (actor === self)
          for (const { x, y, facing } of wakeSpend(
            self,
            event.fill,
            this.stageWidth,
          ))
            this.spawnObject(
              {
                x,
                y,
                facing,
                super: actor.super,
                entry: actor.entry,
                cast: actor.cast,
              },
              owner,
              { ...event, flags: 6, x: 0, y: 0, slot: 0 },
            );
        break;
      // Authored (HPA-1080): a leap over the opponent he met (rules/vault.ts).
      case 'vault':
        if (actor === self && other) vaultBegin(self, other, event);
        break;
      // Authored (HPA-1267): a stuck charge (rules/charge.ts). The object
      // follows the opponent the move met (spawn flags 0x26: it follows its
      // parent, as a held object does), takes no slot of the owner's object
      // table (slot 0), draws at the event's priority, and is the owner's
      // charge while it is stuck.
      case 'stick': {
        if (!other || chargeIn(self, this.effects)) break;
        const child = this.spawnObject(other, owner, {
          ...event,
          flags: 0x26,
          slot: 0,
        });
        if (child) {
          child.super = self.super;
          child.entry = actor.entry;
          child.cast = actor.cast;
          chargeStick(self, this.effects, child);
        }
        break;
      }
      case 'alter':
        chargeAlter(self, this.effects, sourceKey(event.action, event.offset));
        break;
      case 'setoff':
        chargeSetOff(self, this.effects, (e) => this.delete(e));
        break;
      // Authored (HPA-1267, HPA-1010): the stun (rules/stun.ts), in its two
      // looks: the opponent the move met is planted; or every fighter his boxes
      // landed on unguarded (`reached`) is dazed, under the stars the move's
      // owner names, a burst that reaches several stunning each of them and no
      // one else (an object it met is no fighter, nor is its owner).
      case 'plant':
        if (other) this.stun(other, 'planted', event.ticks, undefined, self);
        break;
      case 'daze':
        for (const victim of self.reached)
          this.stun(
            victim,
            'dazed',
            event.ticks,
            event.stars ? { who: self.who, clip: event.stars } : undefined,
            self,
          );
        break;
      // Authored (HPA-1010): the move puts him in his phase (rules/phase.ts).
      case 'phase':
        if (actor === self) phaseBegin(self, this.over, this.cpus[owner]);
        break;
      case 'motion':
        // Authored (HPA-1081): quickened, some of his scripts move him faster.
        motion(actor, actor === self ? wakeMotion(self, event) : event);
        break;
      case 'sound':
        // Authored (HPA-1011): an afterimage plays the move's effects again but
        // not his voice, which would shout the move twice and cut off the
        // call of the ECHO that made it.
        if (!(
          'clip' in actor &&
          actor.echo &&
          self &&
          (event.voice || isVoiceSound(self.who, event.index))
        ))
          this.sounds.push({
            owner,
            index: event.index,
            gain: event.gain,
            voice: event.voice,
          });
        break;
      case 'box': {
        // A zero width or height clears the slot (0x412cfc, 0x412d0f).
        const box =
          event.w && event.h
            ? {
                x: event.x,
                y: event.y,
                w: event.w,
                h: event.h,
                damage:
                  'clip' in actor && actor.echo
                    ? echoDamage(actor.echo, event.damage)
                    : clockDamage(
                        this,
                        self,
                        actor,
                        actor === self
                          ? memoryBoost(self, event.damage)
                          : event.damage,
                      ),
                kind: event.kind,
              }
            : null;
        if (box && actor === self && self.wings) placeScratch(self, box);
        // 0x40f010 tries every slot against every body. Ryuko's slot 1 boxes
        // sit 2000 pixels down, where only objects meet; DIDO's Raiden att
        // handen (301) strikes with slots 0–7 (PCs 4146–4153).
        if (event.slot) {
          actor.boxes = [...actor.boxes];
          actor.boxes[event.slot] = box;
        } else actor.box = box;
        // Op 0x18 re-arms a player for a box of kind bit 1 (0x412d49), and
        // arms its cancel counter by kind bit 0 (0x412d24): ERUS's K3 (196)
        // strikes with kind 0 (PC 2729), so its hit never opens its window (PC
        // 2708).
        // Authored collision-only Fists shadows do not alter attack bookkeeping.
        if (box && !(box.kind & 0x100) && !('clip' in actor)) {
          actor.contact = box.kind & 1;
          if (box.kind & 2) actor.connected = false;
        }
        break;
      }
      case 'responses':
        actor.responses = event.ids;
        break;
      case 'stop':
        this.pauseOthers(self, event.other);
        if (actor === self) this.pause(self, event.self);
        break;
      case 'freeze':
        this.freeze = (event.set ? 0 : this.freeze) + event.add;
        break;
      case 'global':
        this.globals[event.index] = event.add
          ? Math.max(
              -30000,
              Math.min(30000, this.globals[event.index] + event.value),
            )
          : event.value;
        break;
      // Action 0 clears the slot (0x40f6e6 tests it): LIZARD's SHOOT OBJ
      // EXPLO (290) clears its own (PCs 3940–3942) before it strikes. Slot 5
      // (+0x74) is the box-against-box pass's (clashBoxes): Kiki's potatoes
      // (189, 190) enter POTETO HIT (194, 195), TTRO's P (166) P gard (167).
      case 'handler':
        if (!('clip' in actor)) {
          const key = event.action && sourceKey(event.action, event.offset);
          if (event.slot === 1) actor.onLand = key;
          else if (event.slot === 2) actor.onHit = key;
          else if (event.slot === 3) actor.onGuard = key;
          else if (event.slot === 4) actor.onWall = key;
          else if (event.slot === 5) actor.onClash = key;
        } else {
          // Authored (HPA-1267): slot 6 is what its mark closing or its charge
          // falling off enters, slot 7 what its charge set off does.
          const field = (
            {
              1: 'onLand',
              2: 'onHit',
              3: 'onGuard',
              5: 'onClash',
              6: 'onClose',
              7: 'onSet',
            } as const
          )[event.slot as 1 | 2 | 3 | 5 | 6 | 7];
          if (field)
            actor[field] = event.action
              ? sourceKey(event.action, event.offset)
              : undefined;
        }
        break;
      case 'call':
        this.runCall(actor, owner, event.action);
        break;
      // An object and Zoma take their checks' jumps; Ryuko's are his
      // entry's.
      case 'test':
        // A fighter's that jump out of a call are only demo stands' tests
        // of variable 0, which set-up clears before each 開始時; a result
        // takes them in its drawn branches (resultEvents).
        if (event.resume && !('clip' in actor)) break;
        if (
          ('clip' in actor || actor.action === 'script') &&
          this.passes(self, actor, event)
        ) {
          if (event.resume && 'clip' in actor)
            actor.resume = { clip: actor.clip, ...event.resume };
          return event.rewind
            ? this.rewind(actor, owner, event.rewind)
            : event.called
              ? this.rejoin(actor, owner, event)
              : this.branchTo(actor, sourceKey(event.action, event.offset));
        }
        break;
      // Op 0x24 jumps when its steps match in the input history (0x410a50).
      case 'command':
        if (
          !('clip' in actor) &&
          actor.action === 'script' &&
          commanded(this.history[owner], event.steps, event.window)
        )
          return this.branchTo(actor, sourceKey(event.action, event.offset));
        break;
      case 'window':
        if (!('clip' in actor)) actor.window = event;
        break;
      case 'input':
        if (
          !('clip' in actor) &&
          this.holds(actor, owner, event.condition) !== event.negate
        )
          return this.branchTo(actor, sourceKey(event.action, event.offset));
        break;
      case 'hold':
        // Both bring the holder 1 in front of its plane's priority and the
        // target 1 behind with flag bit 0, the other way round without
        // (0x412eba, 0x413065), and clear the holder's boxes (0x40e550; the
        // export drops its bodies). On an object they place it as they would
        // the player, op 0x07 zeroing its motion (0x412f66) and stopping it
        // for good (+0x40 at -1, which only the step reads, 0x412397), then
        // skip the player's pose and response (0x412f72, 0x41310f).
        if (
          !(self.caught && 'clip' in self.caught) &&
          other &&
          this.koProtected(other)
        ) {
          if (self.caught) this.clearBoxes(self);
          break;
        }
        // Authored (HPA-1357): a giant is never held (rules/giant.ts).
        if (formSpares(self)) return this.whiffHold(actor);
        this.seize(self, event.flags);
        if (self.caught && 'clip' in self.caught) {
          this.placeHeld(self, self.caught, event);
          Object.assign(self.caught, {
            vx: 0,
            vy: 0,
            ax: 0,
            gravity: 0,
            hitStop: -1,
          });
          break;
        }
        if (!other || !this.struck(self, other))
          return this.finds(actor, other);
        other.held = {
          pose: event.pose,
          flags: event.flags,
          x: gustHold(self, other, event.x),
          y: event.y,
          holder: self,
        };
        // The hold replaces the victim's stop (+0x40 at -1, 0x41303a) and
        // zeroes its motion (0x412f66). It clears the victim's boxes and
        // bodies (0x40e550) and op 0x17 responses (+0x129, 0x40e540): no box
        // strikes it, nor does it push, until it enters another action.
        other.hitStop = -1;
        Object.assign(other, { vx: 0, vy: 0, ax: 0, gravity: 0, moving: 0 });
        Object.assign(other, { box: null, boxes: [], responses: [] });
        other.bare = true;
        this.placeHeld(self, other);
        this.holdsVictim(actor, self, other);
        break;
      case 'apply': {
        if (
          !(self.caught && 'clip' in self.caught) &&
          other &&
          this.koProtected(other)
        ) {
          if (self.caught) this.clearBoxes(self);
          break;
        }
        // Authored (HPA-1357): a giant is never held (rules/giant.ts).
        if (formSpares(self)) return this.whiffHold(actor);
        this.seize(self, event.flags);
        if (self.caught && 'clip' in self.caught) {
          this.placeHeld(self, self.caught, event);
          break;
        }
        // REAR's 255 applies Chuck OGI BALL (response 62, Ryuko's 138),
        // which the victim plays from its own timeline (ownTimeline).
        if (!other) break;
        const own = responsesOf(other.who)[event.response];
        const reaction = RESPONSE_REACTIONS[twinOf(other.who, own) ?? 0];
        const timeline = reaction
          ? undefined
          : ownTimeline(other.who, event.response);
        if (!reaction && !timeline) break;
        if (!this.struck(self, other)) return this.finds(actor, other);
        other.held = {
          pose: 0,
          flags: event.flags,
          x: event.x,
          y: event.y,
          holder: self,
        };
        this.placeHeld(self, other);
        if (leavesHeld(event.response)) this.holdsVictim(actor, self, other);
        // Like a contact it queues the reaction (0x413136), and it clears
        // the victim's stop (0x413147).
        other.hitStop = 0;
        if (timeline) {
          this.queueKey(other, timeline);
          break;
        }
        this.queue(
          other,
          reaction!.action,
          reaction.stop,
          reaction.attackerStop ?? reaction.stop,
          0,
          own,
        );
        break;
      }
      case 'power':
        // 0x40e7c0 changes the player's own life as it does the opponent's
        // (0x41323a, 0x413298), a gain up to full life (0x40ea9f): Yo's
        // ZOMBI WALK bite, 2 a pass through ZOMBI RP (PC 3056), then 6 (PC
        // 3011). SWW's Roll Crash hit takes 1000 from both (PC 5957), his
        // own first: a double KO. TRAINING's K refills the opponent's life
        // (PC 1633), his P takes 100 (PC 1629) and his chuck KOs himself
        // (PC 1662).
        // Authored (HPA-767): a scripted amount on one's own life — the TEAM
        // VS carryover's 102/204/306 (46 + 5, 47 + 5, 48 + 4), a heal,
        // ALPHA's 450/449 revival or 2-and-2 drain passes — reads as its
        // share of the actor's effective maximum (lifeAmount): the carryover
        // lands at its bucket's share, a balanced pair keeps its net, and a
        // scripted self-KO stays a KO at any maximum. A negative take inside
        // a victim reaction is the striker's damage instead (reactionTake),
        // so an enemy's YARA take never scales with the player's bar. Only
        // the fighter's own records are inside its reaction: an object's
        // drain is its own cost whatever its owner plays — Z-MEGA's OBJ TO
        // SHIN (195) keeps its scaled pass while he is being hit. A
        // transfer onto the met player keeps the damage routes: its takes
        // run outgoingDamage (×Player damage), its gains scale with the
        // receiver — TRAINING's K's 1000, a refill either way.
        if (event.selfLife > 0)
          this.gainLife(self, lifeAmount(self, event.selfLife));
        // Authored (HPA-1010): nothing takes life from a fighter whose phase
        // has begun until its move is over, a throw's or a reaction's own
        // damage included (rules/phase.ts).
        if (
          event.selfLife < 0 &&
          !(actor === self && reactionTake(self) && phaseSafe(self))
        ) {
          const take = actor === self && reactionTake(self);
          const floor = take
            ? 1
            : pairedTake(actor)
              ? lifeShare(self, 1)
              : lifeAmount(self, 1);
          const striker = take ? this.met(self) : null;
          this.loseLife(
            self,
            take
              ? outgoingDamage(this, striker, self, -event.selfLife)
              : lifeAmount(self, -event.selfLife),
            floor,
            !take && guardsOne(actor),
            // Authored (HPA-771): only a reaction's take is incoming; the
            // explicit self-cost never marks the 1P's perfect round.
            take,
          );
          if (self.hp === 0) this.knockOut(self);
        }
        if (!other) {
          addPower(self, event.selfPower);
          break;
        }
        // Authored (HPA-1010): a take on a fighter in his phase that no hold
        // of the move has (the crack lets go of whoever met him) is the end of
        // a move that has lost him, not a blow that falls back on him.
        if (
          event.otherLife < 0 &&
          actor === self &&
          !self.caught &&
          this.finds(actor, other)
        )
          return true;
        if (event.otherLife > 0)
          this.gainLife(other, lifeAmount(other, event.otherLife));
        if (event.otherLife < 0 && !phaseSafe(other)) {
          const bonus = event.spendMarks
            ? spendMarks(self, owner, this.effects, event.spendMarks, (e) =>
                this.delete(e),
              )
            : 0;
          // SKY BREAK's first five contacts keep the striker suspended.
          // The dive releases the hold (stop -1) before its lethal hit.
          const counter = actor === self && stockCounterHit(self, other);
          const heldHit = counter && other.hitStop === -1;
          const damage = this.loseLife(
            other,
            outgoingDamage(
              this,
              self,
              other,
              clockDamage(this, self, actor, -event.otherLife) + bonus,
            ),
            1,
            heldHit,
          );
          self.hits++;
          self.damage += damage;
          if (counter) {
            other.struck++;
            // A held fighter never enters a hit pose. Play just the sound
            // from their own light/heavy reaction until the dive takes over.
            if (heldHit) {
              const pose = other.struck % 2 ? 'hit' : 'hitHeavy';
              const sound = animationFrame(pose, 0, other.who).events?.find(
                (e) => e.op === 'sound',
              );
              if (sound)
                this.runEvent(other, this.fighters.indexOf(other), sound);
            }
            // The count floats up. Keep it beside the passes and below the HUD.
            this.showCount(self, other, {
              x: other.x + self.facing * 150,
              y: Math.max(-285, other.y - 120),
            });
          }
          if (other.hp === 0) this.knockOut(other);
        }
        addPower(self, event.selfPower);
        addPower(other, event.otherPower);
        break;
      case 'color': {
        const { mode, r, g, b, fade } = wakeColored(self, event);
        actor.color = { mode, r, g, b, fade };
        break;
      }
      case 'trail':
        actor.trail = startTrail(wakeColored(self, event));
        break;
      // Authored (HPA-1356): SHUWA's clock takes the writes to his lamp's.
      case 'variable':
        if (!clockWrite(self, event.index, event.value, false))
          self.variables[event.index] = event.value;
        break;
      case 'add':
        if (!clockWrite(self, event.index, event.value, true))
          self.variables[event.index] =
            (self.variables[event.index] ?? 0) + event.value;
        break;
      case 'local':
        this.setLocal(actor, event.index, event);
        break;
      // Ops 0x10 and 0x11 (0x413500, 0x413164) jump to their target on too
      // little stock, which otherwise pays the super, or past a life
      // threshold. Op 0x10 without r[5] bit 0 (0x4135eb) jumps on enough
      // stock instead and pays nothing (EX Ch, PC 2861). An object's op 0x11
      // reads its player's life (+0xdf05): OBJ TO SHIN HP0 holds Z-MEGA's
      // drain at 1 (PC 2422).
      case 'stock':
        if ('clip' in actor || actor.action !== 'script') break;
        if (event.atLeast) {
          if (
            self.stock >= event.min &&
            !(
              this.koReloadBlocked(self) &&
              event.target === SEAT_GATES[self.who]?.koReload
            )
          )
            return this.branchTo(actor, sourceKey(event.target, event.offset));
          break;
        }
        if (self.stock <= event.min)
          return this.branchTo(actor, sourceKey(event.target, event.offset));
        self.stock = Math.max(
          0,
          Math.min(self.maxStock, self.stock + event.add),
        );
        if (self.stock === self.maxStock) self.power = 0;
        if (event.add < 0) {
          const i = this.fighters.indexOf(self);
          this.cpus[i]?.paid();
          // Authored (HPA-1081): a super leaves its afterimage once paid for.
          this.cue(i, wakePaid(self, this.roundTicks));
        }
        break;
      case 'life': {
        // Authored (HPA-972, HPA-1251): every fighter's tabled super gates
        // (superGateOf) follow the Low HP line — their marks scale by
        // line / 30 — while the at-any-HP bypass (Low-HP supers) stays
        // 1P-only: with it on, the 1P's below:true gate always jumps for
        // the super and its below:false one never jumps away to the
        // normal move. Unrelated life checks, the HP0 sentinels and a
        // non-1P seat's gate direction stay native; SIN's and SOU's idle
        // op 0x11s are the StandingVM's stance changes and are never
        // bypassed.
        const gate =
          !('clip' in actor) &&
          actor === self &&
          actor.action === 'script' &&
          this.cheats.enabled &&
          superGateOf(self.who, String(actor.branch ?? ''));
        if (gate && self === this.fighters[0] && this.cheats.lowHpSupers) {
          if (gate.below)
            return this.branchTo(actor, sourceKey(event.target, event.offset));
          break;
        }
        const mark = gate
          ? lineScaledMark(this, self, gate.value, 30)
          : lifeMark(self, event.value);
        if (
          ('clip' in actor || actor.action === 'script') &&
          event.target &&
          (event.below ? self.hp <= mark : self.hp >= mark)
        )
          return this.branchTo(actor, sourceKey(event.target, event.offset));
        break;
      }
      case 'screen':
        // Op 0x0e flag 1 (0x41330b) starts the owner's fader from the
        // actor's colour, and flag 2 (0x41336c) that of the player whatever
        // +0xdef9 holds belongs to from 0: OS FENG's New Chuck Hit (231)
        // tints his catch blue (PC 3089). ponytail: flags 4 and 8 (global
        // faders, 0x4133cd–0x413481) are left out: no player's records use
        // 8, and 4 only fades the round intro's screen fader from 0 to 0
        // (PCs 303, 327).
        if (event.fader) {
          const { type, r, g, b, fade, ticks, flags } = event.fader;
          const fader = (start: Omit<Color, 'mode'>): Fader => ({
            type,
            start,
            target: { r, g, b, fade },
            left: ticks,
            ticks,
          });
          const { color } = actor;
          if (flags & 1)
            self.fader = fader({
              r: color.r,
              g: color.g,
              b: color.b,
              fade: color.fade,
            });
          const { caught } = self;
          if (flags & 2 && caught)
            ('clip' in caught ? this.fighters[caught.owner] : caught).fader =
              fader({ r: 0, g: 0, b: 0, fade: 0 });
        }
        // r[9:15] (0x41348b): each shake axis it names restarts.
        this.quake = {
          x: event.x ? { ...event.x } : this.quake.x,
          y: event.y ? { ...event.y } : this.quake.y,
        };
        break;
      case 'random':
        // Op 0x20 jumps to r[6] at offset r[8] when rand() % (r[1] + 1) > r[3]
        // (0x417a22). Objects roll it: streak 348 picks one of three pose sets,
        // each mirrored or not; stars 351/360 one of four flights. Fighters
        // roll their reactions' on entry (ROLLED) and their moves' (CPU
        // IORI's, PC 5887) at its record.
        if (!('clip' in actor) && actor.action !== 'script') break;
        if (this.cpu.random() % event.divisor <= event.above || !event.action)
          break;
        return event.called
          ? this.rejoin(actor, owner, event)
          : this.branchTo(actor, sourceKey(event.action, event.offset));
    }
    return false;
  }

  // Op 0x1f sets an object's own variable, or adds to it within ±30000
  // (0x4138f0–0x41391d).
  private setLocal(
    actor: Fighter | Effect,
    index: number,
    { value, add }: { value: number; add: boolean },
  ) {
    actor.locals[index] = add
      ? Math.max(-30000, Math.min(30000, (actor.locals[index] ?? 0) + value))
      : value;
  }

  // A roll or test in a call jumps within the called action, rejoining this
  // path at its next display (Giant's super base ball picks a ball, PC 5358):
  // the target's records up to there replace this tick's rest. A test whose
  // target comes within the tick passes over the tick's events up to it
  // instead (ALPHA's No super rp skips its power, PC 4475).
  private rejoin(
    actor: Fighter | Effect,
    owner: number,
    event: Extract<SourceEvent, { op: 'test' | 'random' }>,
  ) {
    if ('skip' in event && event.skip !== undefined) {
      const tick = eventsAt(
        'clip' in actor ? actor.clip : timeline(actor),
        actor.age,
        actor.who,
      );
      const at = tick.indexOf(event as ScriptEvent);
      if (at < 0) throw new Error(`Skip outside its tick: ${actor.who}`);
      for (const next of tick.slice(at + 1 + event.skip))
        if (this.runEvent(actor, owner, next)) break;
      return true;
    }
    for (const next of script(sourceKey(event.action, event.offset), actor.who)
      .events) {
      if (next.t) break;
      this.runEvent(actor, owner, next);
    }
    return true;
  }

  // A test in a call that jumps back within the called action keeps the call
  // (0x4125ea): the timeline goes back to its target's tick, running that
  // tick's events from the target on at once, so an object's Beam Obj 0.5
  // waits out the freeze (YINAN's PC 8215).
  private rewind(
    actor: Fighter | Effect,
    owner: number,
    { t, skip }: { t: number; skip: number },
  ) {
    // One back into its own tick spins out the step's 300 records, which
    // deletes an object (branchTo): KATE's *ATT HANDEN RP while frozen (PC
    // 4287). The exporter checks no events precede it.
    if (t === actor.age) {
      if ('clip' in actor) this.delete(actor);
      else actor.age = actor.fired = t - 1;
      return true;
    }
    const key = 'clip' in actor ? actor.clip : timeline(actor);
    actor.age = t;
    if (!('clip' in actor)) actor.fired = t;
    rearm(actor, key, t);
    for (const next of eventsAt(key, t, actor.who).slice(skip))
      if (this.runEvent(actor, owner, next)) break;
    return true;
  }

  // Ops 0x07/0x14 move the opponent this super holds, is taking hold of (a
  // queued 128) or has just tossed.
  private catchHeld(target: Fighter) {
    const queued =
      target.pending && 'action' in target.pending
        ? target.pending.action
        : null;
    if (!queued && target.action === 'dstToss')
      this.action(target, 'superHeld');
    if ((queued ?? target.action) !== 'superHeld') return false;
    markHeld(target);
    return true;
  }

  // Authored (HPA-1357): a hold that spares a giant ends the holder's move as a
  // throw that finds nothing does, out into neutral or falling, so its throw
  // never plays and its later damage never lands; true, as a jump is, for the
  // events of its tick to stop. An object's script goes on: it holds nobody.
  private whiffHold(actor: Fighter | Effect) {
    if ('clip' in actor) return false;
    if (!this.runOut(actor)) this.action(actor, 'idle');
    return true;
  }

  // Authored (HPA-1010): a hold or a take that finds no victim in a fighter whose
  // phase took him out of the hold this move had on him (rules/phase.ts: no hold
  // seizes him while he is safe, and the crack lets go of whoever last met him;
  // loseLife marks the holder `broke`) ends the holder's move as a throw that
  // finds nothing does (whiffHold), or the rest of a super would play out alone
  // and its takes fall on him after the burst, with no hit and no reaction. A
  // take of a move that never held him (TRAINING's P-HP) is his as ever.
  private finds(actor: Fighter | Effect, other: Fighter | null | undefined) {
    return (
      !('clip' in actor) &&
      !!other &&
      actor.broke === other &&
      this.whiffHold(actor)
    );
  }

  // Ops 0x07 and 0x14 clear the holder's boxes and bodies (0x40e550) as an
  // action change does, until op 0x19 sets them again.
  private clearBoxes(f: Fighter) {
    Object.assign(f, { box: null, boxes: [] });
  }

  // Authored (B.R. CHAOS multi-catch): a hold his own move starts names its
  // victim, if it has none yet, the one it meets until it ends: a hit handler
  // that holds (`opensHold`) caught him with no grab contact (rules/grab.ts).
  private holdsVictim(actor: Fighter | Effect, self: Fighter, victim: Fighter) {
    if (actor === self && self.action === 'script') self.grabbed ??= victim;
  }

  // Ops 0x07 and 0x14 on whatever +0xdef9 holds, before either acts.
  private seize(self: Fighter, flags: number) {
    if (!self.caught) return;
    const front = flags & 1 ? 1 : -1;
    self.z = FIGHTER_Z + front;
    self.caught.z = FIGHTER_Z - front;
    this.clearBoxes(self);
  }

  // Ops 0x07 (0x412e93) and 0x14 (0x413057) reach the player this one's
  // last contact joined it to (+0xdef9), held, KO'd or not: DST juggles its
  // tossed victim, and GON's Kuren under seizes whoever struck him.
  private struck(self: Fighter, target: Fighter) {
    // Authored (HPA-1010): a fighter whose phase is safe from every blow is
    // seized by no hold either (rules/phase.ts); one a hold already has stays in
    // it until its holder's later ops let him go, or he would be left frozen.
    return (
      this.catchHeld(target) ||
      (self.caught === target &&
        (!phaseSafe(target) || !!target.held) &&
        Boolean(markHeld(target)))
    );
  }

  // Ops 0x07 and 0x14, and a flag-0x10 hold's motion step, place the victim
  // from the holder past walls and floor alike; its own motion step then
  // clamps it to the walls (settle).
  private placeHeld(
    holder: Fighter,
    target: Fighter | Effect,
    held: Pick<
      NonNullable<Fighter['held']>,
      'flags' | 'x' | 'y'
    > | null = 'clip' in target ? null : target.held,
  ) {
    if (!held) return;
    target.x = holder.x + holder.facing * held.x * 1.5;
    target.y = holder.y + held.y * 1.5;
    target.facing =
      held.flags & 4 ? holder.facing : holder.facing === 1 ? -1 : 1;
  }

  // Authored (HPA-1267, HPA-1010): stuns `f` in `look` for `ticks` (rules/stun.ts),
  // if it can be. The reaction the move's hit queued for it enters first, with
  // its stops and power, and is then replaced; a flight or a reaction of its own
  // timeline is left to play, with no stun. `by` is the fighter whose move does
  // it: it may stun the one its own throw holds.
  private stun(
    f: Fighter,
    look: Look,
    ticks: number,
    stars?: Stars,
    by?: Fighter,
  ) {
    const next = f.pending ?? f;
    if (
      !stunnable({ ticks: this.ticks, over: this.over }, f, by) ||
      'key' in next ||
      launchMotion[next.action as Action]
    )
      return;
    if (f.pending) this.enterPending(f);
    stunBegin({ ticks: this.ticks, over: this.over }, f, look, ticks, stars);
    // The stop for good of the stunner's own hold (op 0x07, no op 0x14 apply
    // before the stun) goes with the hold, or the stun's time would never count
    // down; a stop its reaction gave is positive and runs out. A stun the
    // cooldown lets begin over another restarts the action, so it lasts its own
    // time and not what is left of the one it replaces.
    if (f.hitStop < 0) f.hitStop = 0;
    this.action(f, look, true);
    toNeutral(f);
  }

  // Whether the round is decided (a result is picked or shown).
  get over() {
    return Boolean(this.winner || this.picking);
  }

  // Authored (HPA-1267): a fuse has burnt down: the object it names starts on
  // each mark the owner has now, one each, as `mark` starts the one that draws
  // a mark (rules/marks.ts).
  private blast(
    f: Fighter,
    owner: number,
    burnt: { fuse: Fuse; marks: Mark[] } | undefined,
  ) {
    if (!burnt) return;
    const { fuse, marks } = burnt;
    for (const mark of marks)
      this.spawnObject(
        {
          x: mark.x,
          y: 0,
          facing: f.facing,
          super: fuse.super,
          entry: fuse.entry,
          cast: fuse.cast,
          mark,
          burst: true,
        },
        owner,
        {
          flags: 6,
          action: fuse.action,
          offset: fuse.offset,
          x: 0,
          y: 0,
          slot: 0,
          z: fuse.z,
        },
      );
  }

  private get commanderOpening() {
    return (
      this.battle &&
      !this.br &&
      this.fighters.length === 2 &&
      // DoraEmon has no card and needs the camera walls for his charge.
      this.fighters[1].who !== 'dora' &&
      this.fighters.some((f) => f.who === 'fivetimes' && f.opening)
    );
  }

  /** @internal */
  spawnObject(
    parent: Spawner,
    owner: number,
    event: Omit<
      Extract<SourceEvent, { op: 'spawn' }>,
      'op' | 'busy' | 'busyOffset'
    >,
  ): Effect | undefined {
    // Authored: B.R. routes do not show the VS opening cut-in. CHAOS keeps
    // demo 23's global 10 and intro branch intact (MASA and 3-TIMES read
    // them); only these screen banners are not spawned.
    if (
      'action' in parent &&
      parent.action === 'script' &&
      vsIntroCutIn(event)
    ) {
      if (this.br) return;
      // Story has no 2P face to select the right-hand opening. Move
      // only the rival's two card layers to their matching 2P scripts
      // (SAIBA 54 → 55, 5-TIMES 86 → 87), keeping both stage paths.
      if (owner === 1 && this.commanderOpening)
        event = {
          ...event,
          action: event.action + 1,
          x: 640,
          y: 450,
          z: event.z + 2,
        };
    }
    // A stage object's children are stage objects (0x412c40): on the stage
    // whatever flag 0x40 says (0x412b38), in no slot (0x412a7b, 0x412c99),
    // and scrolled by their own start records.
    const { stage } = parent;
    // Without flag bit 2 (0x412a88) the record first deletes the owner's
    // object in slot r[12], then registers the new one there (0x412caf); an
    // object's deletion clears its slot (0x40e4a0). A nonzero r[5:7] instead
    // jumps the spawner while the slot's object lives (runEvent).
    // Authored (HPA-1010): an afterimage's objects take none of the fighter's.
    const registers = !stage && !(event.flags & 4) && !parent.echo;
    if (registers)
      for (const e of this.effects)
        if (e.owner === owner && e.slot === event.slot) this.delete(e);
    if (!event.action) return;
    const clip = sourceKey(event.action, event.offset);
    const screen = !stage && (event.flags & 0x40) !== 0;
    // Children of viewport objects start from the same point on the stage.
    const origin =
      'screen' in parent && parent.screen
        ? {
            x: parent.x + this.cameraX,
            y: parent.y + this.cameraY - GROUND,
          }
        : parent;
    const who = stage ? parent.who! : this.fighters[owner].who;
    const child = newEffect({
      clip,
      who,
      age: -1,
      x: screen ? event.x * 1.5 : origin.x + parent.facing * event.x * 1.5,
      y: screen ? event.y * 1.5 : origin.y + event.y * 1.5,
      facing: parent.facing,
      // Flag bits 0–1 (0x412b83): just behind the spawner (10 at least),
      // just in front (127 at most), at r[13], or with it.
      z: [
        Math.max(10, (parent.z ?? FIGHTER_Z) - 1),
        Math.min(127, (parent.z ?? FIGHTER_Z) + 1),
        event.z,
        parent.z ?? FIGHTER_Z,
      ][event.flags & 3],
      owner,
      slot: registers ? event.slot : -1,
      screen,
      follow: event.flags & 0x20 ? { parent, x: event.x, y: event.y } : null,
      originBranch: parent.branch ?? parent.originBranch,
      impact: parent.impact,
      spark: parent.spark,
      // Authored (HPA-1357): a super's objects are known for one (HPA-1009:
      // and for the move it was, which the move memory reads).
      super: parent.super,
      entry: parent.entry,
      cast: parent.cast,
      // Authored (HPA-1267): so are a floor mark's.
      mark: parent.mark,
      burst: parent.burst,
      // Authored (HPA-1010): and an afterimage's are its own.
      echo: parent.echo,
      ...(stage && { stage: stageScroll(who as Stage, event.action) }),
    });
    // Authored (HPA-1267): one that `bind`s is tied to the move its owner
    // plays now, not the one it plays when the object first steps, or to its
    // timed state (rules/bound.ts).
    const bind = stage || parent.echo ? null : binds(clip, who);
    if (bind) child.bound = boundTo(this.fighters[owner], bind);
    // The released victim has already taken the grab's damage. Keep that
    // exclusion on the wave even if another fighter interrupts its owner.
    if (who === 'fivetimes' && clip === 18112) {
      const victim = this.fighters[owner].grabbed;
      child.met = victim ? [victim] : [];
    }
    this.take(child);
    return child;
  }

  private take(child: Effect) {
    child.index = firstFree(this.taken());
    // 0x406570 takes the first free slot and runs no script: the object
    // first steps in the next tick's pass (stepObjects), which lists only the
    // objects alive at its start. A follower keeps to its spawner's slot
    // (+0x17a, 0x40f99b), so one that met its parent's slot freed follows
    // the object taking it: ZENKA's 328 and 329, stopped past their 255's
    // end, follow the 303 taking its slot. ponytail: a KGT object taking one
    // (hold) has no place in the port, so its follower keeps to the parent's.
    for (const e of [...this.layers, ...this.effects])
      if (e.follow && 'index' in e.follow.parent)
        if (e.follow.parent.index === child.index) e.follow.parent = child;
    const list = child.stage ? this.layers : this.effects;
    const at = list.findIndex((e) => e.index > child.index);
    list.splice(at < 0 ? list.length : at, 0, child);
  }

  // A player's motion step (0x40fa09–0x40fc9f) adds its transfer (+0xdf49),
  // then clamps it to the walls. Reeling from a strike and not KO'd, it hands
  // the distance the walls stopped to the striker's owner (0x40fb08), unless
  // the striker is reeling from a hit itself (0x40faf0); guarding, it still
  // takes it. An object striker's bits stay clear, so its owner always does.
  // Fighter 1 moves it this tick, fighter 0 the next.
  private settle(f: Fighter, walled = false) {
    const other = this.met(f);
    f.x += f.transfer;
    f.transfer = 0;
    // 0x40fa29: a hold with flag 0x10 places its victim here, before the
    // holder's walls, until op 0x14 clears it (0x41314c). A victim moving
    // later in the pass clamps itself; fighter 0 stays where it is put.
    if (
      other?.action === 'superHeld' &&
      !other.pending &&
      (other.held?.flags ?? 0) & 0x10
    )
      this.placeHeld(f, other);
    walled = placeX(f, f.x, this.stageWidth) || walled;
    // 0x40fcab: stopped by a wall, a player with a wall handler (op 0x02 slot
    // 4, +0x70) queues its action (+0x38), over a reaction this tick's
    // contacts queued: a flight's, or a move's, as Yo's Press Hit carrying
    // its victim (PC 3291).
    const wall = launchMotion[f.action]?.wall;
    if (walled && wall) this.queue(f, wall);
    else if (walled && f.action === 'script' && f.onWall)
      this.queueKey(f, f.onWall);
    const by = f.striker ? f.struckBy : null;
    const reeling = f.striker === 'body' && ((by?.reaction ?? 0) & 12) === 8;
    if (f.hp > 0 && f.reaction & 8 && by && !reeling) by.transfer += f.stopped;
    f.stopped = 0;
  }

  // The motion pass (0x40f910) follows the hit test. It skips a player
  // still stopped after the steps (0x40f963): a step counts the stop down
  // and ends (0x412390), so the tick it runs out moves, and a stop a step
  // adds (op 0x1a) holds that tick's motion. It adds the acceleration to the
  // velocity and the velocity to the position with no floor, as the next
  // step lands it (land), then takes the transfer and the walls (settle).
  private travel(f: Fighter) {
    let walled = false;
    if (f.hitStop === 0) {
      // Authored (HPA-1080): a leap over the opponent steers before he moves.
      // At its top he may leave an afterimage, in whichever script he is by then.
      if (vaultStep(f, this.stageWidth))
        this.cue(
          this.fighters.indexOf(f),
          wakeLeave(f, false, this.roundTicks),
        );
      if (f.action === 'script' || f.moving === 'velocity') {
        f.vx += f.ax;
        f.vy += f.gravity;
        // Authored (HPA-1050): the wind adds to the fighter's own free
        // motion, a dash's or a body in flight (rules/wind.ts).
        walled = placeX(f, f.x + f.vx + windPush(this, f), this.stageWidth);
        f.y += f.vy;
      } else if (f.moving)
        // Authored (HPA-1050): the wind adds to a walk's step
        // (rules/wind.ts).
        walled = placeX(f, f.x + f.moving + windPush(this, f), this.stageWidth);
    }
    this.settle(f, walled);
  }

  // The pass then moves each unstopped object, the stage's too, in table
  // order, and one following its parent takes the parent's position plus its
  // offset, mirrored by the parent's facing, stopped or not
  // (0x40f992–0x40f9d9). A parent later in the table hasn't moved yet, so
  // its follower keeps to where it was: Giant's 435 trails his 369 by a tick.
  private moveObjects(): Effect[] {
    const objects = [...this.layers, ...this.effects].sort(
      (a, b) => a.index - b.index,
    );
    // Authored (HPA-1050): the stalled shots the wind sends to the floor
    // this pass are only collected — the contact loops below queue a
    // crossing shot's handler after this pass, so the deletion waits for
    // them (the step takes it once they have run).
    const floored: Effect[] = [];
    for (const e of objects) {
      if (e.hitStop === 0) {
        e.vx += e.ax;
        e.vy += e.gravity;
        e.x += e.vx;
        e.y += e.vy;
        // Authored (HPA-1050): after its motion the wind has its say over a
        // shot, and a gale-stalled one falls out of the air (rules/wind.ts).
        if (e.flight ? flightStep(this, e) : windShot(this, e)) floored.push(e);
      }
      if (e.follow) {
        const { parent, x, y } = e.follow;
        e.x = parent.x + parent.facing * x * 1.5;
        e.y = parent.y + y * 1.5;
      }
      // Authored (HPA-1010): an afterimage keeps inside the stage's ends, as the
      // fighter does, wherever the camera is.
      if (e.echo?.body === e)
        e.x = Math.max(50 * 1.5, Math.min((this.stageWidth - 50) * 1.5, e.x));
    }
    return floored;
  }

  // 0x411810: before its commands and script, a player at or past the floor
  // while falling lands (0x41187f). Its motion stops, and the landing handler
  // (slot 1) enters its action (her air beams land in Dash F lend, 15, PC
  // 3964), or the action ends. True when that ends the step.
  private land(f: Fighter) {
    if (f.y < 0 || f.vy <= 0) return false;
    f.y = 0;
    f.vx = f.vy = 0;
    // Authored (HPA-1080): a leap over the opponent ends on the floor.
    f.vault = null;
    if (f.action === 'script') {
      f.variables[1] = 0;
      if (!f.onLand) {
        this.action(f, 'idle');
        return false;
      }
      markActing(f);
      this.enterKey(f, f.onLand);
      return true;
    }
    // A result lands into its handler, whose records run at once: Z-MEGA's
    // Random win1 (53) into 53 + 4.
    if (
      f.action === 'win' ||
      f.action === 'draw' ||
      (f.action === 'koLand' && f.branch)
    ) {
      f.gravity = 0;
      if (f.onLand) [f.branch, f.age, f.onLand] = [f.onLand, 0, 0];
      this.rollResult(f);
      return true;
    }
    // CHUCK HIT's landing handlers enter 128 + 11 (PC 1729) or, once its
    // first display has run out, + 15 (PC 1734): the display it lands in,
    // again. The controller lands it before the display counts (0x41251d),
    // and the landing zeroes its gravity (0x411894).
    if (f.action === 'superHeld') {
      const first = animationFrame('superHeld', 0, f.who).duration;
      f.gravity = 0;
      f.age = f.age > first ? first : 0;
      return true;
    }
    f.gravity = 0.24;
    if (f.action === 'down' || f.action === 'koAgain') {
      // Authored (HPA-1251): on a B.R. route ZAKU's and PAC-HELO's landing
      // never enters their native KO down — its variable-11 branch (61 into
      // KO Down BR 62/63) would stand them back up past the HP guard — so
      // they take the shared lying KO, which the koRecovery gate (HPA-973)
      // keeps down. Outside the route their native timeline stands.
      if (!this.br && KO_SCRIPTS.has(f.who)) {
        this.enterSource(f, twin(f.who, KO_DOWN));
        return true;
      }
      const timeline = KO_TIMELINES.has(f.who) && twin(f.who, KO_DOWN);
      this.action(f, 'koLand', false, timeline || undefined);
      if (f.branch) this.rollResult(f);
      // TRAINING's check sits at the landing tick itself (38's t = 0),
      // before the first moveKO step ages it past — enter it now; if it
      // enters his knockdown (113), slideDown still runs its tick-0 slide.
      else {
        this.koRecovery(f);
        this.slideDown(f);
      }
      return true;
    }
    f.variables[1] = 0;
    const launch = launchMotion[f.action];
    if (launch) {
      // Resolve the throw at the floor. A lethal take queues KO after the
      // descent, so it cannot replace the drill fall in midair.
      const holder = piercerHolder(f);
      if (holder && !this.over) this.enterSource(holder, PIERCER_IMPACT);
      this.action(
        f,
        f.action === 'slamBounce' && !BOUNCE_DOWN.includes(styleOf(f.who))
          ? 'knockdown'
          : launch.land,
      );
      this.slideDown(f);
    }
    // The air reactions have no handler; the free state reads commands on
    // the same tick.
    else if (AIR_REACTIONS[f.action]) {
      this.action(f, 'idle');
      return false;
    } else {
      markActing(f);
      if (f.onLand) this.enterKey(f, f.onLand);
      else this.action(f, 'land');
    }
    return true;
  }

  // A scripted fighter's step; false when its timeline has ended on foot.
  private moveScripted(f: Fighter) {
    const branch = f.branch;
    this.fireEvents(f);
    if (f.action !== 'script' || f.branch !== branch) return true;
    if (this.koDownGetUp(f)) return true;
    const { end, next, offset = 0 } = script(timeline(f), f.who);
    if (
      end === 'hold' ||
      end === 'loop' ||
      f.age < animationDuration(timeline(f), f.who)
    )
      return true;
    // A last op 0x0a enters its target, the fall (7) among them.
    if (next !== null) this.enterSource(f, next, offset);
    else return this.runOut(f);
    return true;
  }

  // Running out airborne, the free state falls; false on foot. Authored: on
  // foot below the floor (a hold he leaves there, 0x4136fb), he is put on it
  // at once, as the free state's rule in `move` puts one a reaction leaves.
  private runOut(f: Fighter) {
    f.contact = f.struck = f.contactsTaken = 0;
    if (f.y < 0) {
      this.fall(f);
      return true;
    }
    f.y = f.vx = f.vy = 0;
    return false;
  }

  // Airborne, return to neutral enters the default-action table's fall, word
  // 6 (+0x7586, 0x411a80), which the port draws as a jump. 0x410cf0 keeps the
  // motion, and its op 0x01 (Ryuko's PC 99, flags 0xe) keeps vx, vy and ax
  // and sets its own gravity: 80, MASA's 120, ZENKA's 60, or 80 in her
  // yowai form (PC 172). Its landing handler is the jump's, but RARIO's and
  // TRAINING's crouch (12).
  private fall(f: Fighter) {
    const { ax } = f;
    const { fall } = CHARACTERS[f.who];
    this.action(f, 'jump');
    [f.jump, f.ax, f.airAge, f.moving] = [3, ax, 0, 'velocity'];
    for (const event of script(yowai(f) ? yowaiKey(fall, f.who) : fall, f.who)
      .events)
      if (event.op === 'motion' || event.op === 'handler')
        this.runEvent(f, this.fighters.indexOf(f), event);
  }

  // Op 0x04 flag 0x40 objects sit in viewport coordinates.
  private origin(source: Fighter | Effect) {
    return 'screen' in source && source.screen
      ? { x: source.x + this.cameraX, y: source.y + this.cameraY - GROUND }
      : source;
  }

  // Script boxes hit the opponent's op 0x19 body box through op 0x17 responses.
  // 0x40f010 tries the striker's boxes in slot order: the IORI super-cancel
  // Musashi (260) grabs a grounded victim with slot 0 (kind 0x2a) and an
  // airborne one with slot 1 (kind 0x18).
  // Each player it may strike, in slot order, meets the first box that
  // reaches it (0x40f0d0): a box takes every victim it reaches that tick.
  private boxContact(source: Fighter | Effect, owner: number) {
    if (source.connected) return [];
    const { met, splashed } = 'clip' in source ? source : {};
    return this.fighters.flatMap((target, i) =>
      this.hostile(owner, i) &&
      target.shown &&
      !met?.includes(target) &&
      !splashed?.includes(target)
        ? this.contact(source, owner, target)
        : [],
    );
  }

  // Whether the box's hit half, the response an unguarded `target` takes, is a
  // grab (`isGrab`).
  private grabsUnguarded(
    source: Fighter | Effect,
    target: Fighter,
    crouching: boolean,
  ) {
    const response = source.responses[responseSlot(target, false, crouching)];
    const victim = twinOf(target.who, responsesOf(target.who)[response]) ?? 0;
    return isGrab(RESPONSE_REACTIONS[victim]?.action, response);
  }

  private contact(source: Fighter | Effect, owner: number, target: Fighter) {
    // Authored (HPA-1010): nothing meets a fighter whose phase has begun with
    // the hit that took him to its mark, until its move is over (rules/phase.ts).
    if (phaseSafe(target)) return [];
    // HEAVEN PIERCER deals damage on landing. A third fighter's hit would
    // replace the drill fall and cancel the slam after the catch.
    if (piercerHolder(target)) return [];
    const attacker = this.fighters[owner];
    if (!windReaches(attacker, source, target)) return [];
    // Authored (HPA-1009): the attacker a catch holds has a body for the
    // riposte whatever his drawing shows, and no guard of his move holds
    // against it (rules/memory.ts).
    const bodies = caughtBodies(attacker, source, target);
    // Authored (HPA-973): 突進's guard is timed by the match clock, so its
    // hit-stop ticks count too — strike and grab boxes never reach him.
    if (
      !bodies &&
      target.who === 'dora' &&
      target.action === 'script' &&
      target.pierceCastTick !== undefined &&
      this.roundTicks - target.pierceCastTick < DORA_PIERCE_TICKS &&
      DORA_PIERCE.has(Number(String(target.branch).split('+')[0]))
    )
      return [];
    const crouching = this.crouching(target);
    const box = [source.box, ...source.boxes].find(
      (box) =>
        box &&
        !skips(box, target, crouching) &&
        struck(this.origin(source), source.facing, box, target, bodies),
    );
    if (!box) return [];
    const body = struck(
      this.origin(source),
      source.facing,
      box,
      target,
      bodies,
    )!;
    // Authored (HPA-1080): the last contact of a full call takes its finisher
    // (rules/wake.ts).
    const responses =
      'clip' in source && source.dash
        ? wakeResponses(source, target, this.effects)
        : source.responses;
    // Authored (HPA-1009): a strike that reaches a fighter behind his walking
    // guard from the front is guarded at any height (rules/guardwalk.ts).
    const wall = guardWalkSlot(target, this.origin(source).x, box, responses);
    const guarding = wall !== undefined || this.guarding(target, box);
    let slot = wall ?? responseSlot(target, guarding, crouching);
    // 0x40f4c9, 0x40f4fa: a CPU guarding on its feet whose guard response
    // is a hit takes the other height's, so it guards Ryuko's punch 3 (25,
    // 77) crouching too.
    if (
      slot < 5 &&
      guarding &&
      this.driven(target) &&
      HIT_RESPONSES.has(responses[slot])
    )
      slot = 7 - slot;
    const response = responses[slot];
    // 0x40f539: a response id selects the victim action from the victim's
    // own table. Another player's follows its Ryuko twin's rules
    // (export_fighter), so `victim` is Ryuko's number for it; the reactions
    // only some moves reach play from the victim's own timeline: ZENKA's
    // En300 grab strips the victim in Clothes off (response 46, 101), which
    // takes 260 life (op 0x15, PC 1265).
    const own = responsesOf(target.who)[response];
    const victim = twinOf(target.who, own) ?? 0;
    const reaction = RESPONSE_REACTIONS[victim];
    // Authored (HPA-1357): a grab whiffs on a giant, who is never held.
    if (formWhiffs(target, reaction?.action, response)) return [];
    const timeline = reaction ? undefined : ownTimeline(target.who, response);
    // 0x40f527: response 0 names no reaction, but a box without damage
    // still meets the victim, turning it and taking the striker's handler
    // (0x40f73c, 0x40f6e6, 0x40f885): LIZARD's dragon up handen (247) so
    // finds whom his birds strike. One with damage reports 'reaction error'
    // to the debug log (0x40f65b, 0x415190) and leaves the victim as it is,
    // past the striker's mark and the pair's priorities and +0xdef9: a guard
    // spends ANMC P's 234, whose guard half is 0. No box names a response
    // whose victim action is 0 (0x40f640).
    const error = !reaction && !timeline && box.damage > 0;
    // A guarded contact (the guard half, 0x40f4be) stays one unless its
    // response is a hit (0x40f544), as a guard half naming a hit is; a hit
    // half naming a guard, YINAN's R300 Hit's time stop (response 80, PC
    // 10429), is a hit.
    const blocked = guarding && !HIT_RESPONSES.has(response);
    return [
      {
        f: attacker,
        target,
        box,
        taken: body.taken,
        damaging: box.damage > 0,
        effect: box.damage ? responseEffectsOf(attacker.who)[response] : 0,
        hitStop: reaction?.stop ?? 0,
        // The reaction's other stop (0x4136ae) reaches the striker's owner
        // whether its body or one of its objects struck.
        // Authored (HPA-1010): an afterimage's blow stops no one but its victim,
        // nor (HPA-1080) a called one's.
        attackerStop:
          'clip' in source && (source.echo || source.dash)
            ? 0
            : (reaction?.attackerStop ?? reaction?.stop ?? 0),
        reaction: reaction?.action as AnimatedAction | undefined,
        timeline,
        facing: source.facing,
        x: body.x,
        y: body.y,
        centre: body.centre,
        blocked,
        // He stands his ground behind a guard he holds (rules/guardwalk.ts).
        walled: wall !== undefined && blocked,
        // A throw or a command grab, which the move memory never notes.
        grab: isGrab(reaction?.action, response),
        // Authored (B.R. CHAOS multi-catch): the box would grab him unguarded,
        // so a guarded grab is still a grab to `oneGrab`, which lets it meet
        // only the nearest even when every fighter it reaches guards
        // (rules/grab.ts).
        // So does the body of a move whose hit handler holds whom it met
        // (`opensHold`): its strike opens the hold.
        grabs:
          isGrab(reaction?.action, response) ||
          (guarding && this.grabsUnguarded(source, target, crouching)) ||
          (source === attacker && opensHold(attacker.onHit, attacker.who)),
        // Authored (B.R. CHAOS multi-catch): whom the move this contact is of
        // has caught, who is all it meets until it ends but for the splash of
        // its objects (rules/grab.ts). A shock is none: the move that would
        // take its victim out of it (ZIRO's 433) never takes a bystander.
        grabbed: attacker.grabbed,
        splash: 'clip' in source && reaction?.action !== 'shock',
        source,
        bonus: STRIKER_POWER[victim] ?? 0,
        own,
        error,
      },
    ];
  }

  // 0x40eb60, before the hit test (0x40ffdc): each attack box of each object,
  // slots 19 down to 0, against those of every later object (slot order) of
  // the other player, but a player reeling (+0x15e & 8) only as the earlier
  // one. Where two meet, both objects lose every box (0x403300) if neither
  // has damage; otherwise each one's slot 5 handler (+0x74) is queued
  // (+0x38) and cleared, both losing their boxes with it, and boxes without
  // one pass through. The box first found keeps meeting the later objects.
  // Its clash effect and stops (0x40ee0e) need system flag 2 (0x4438a4),
  // which SCWU.KGT leaves clear (0x7d), and no player's box sets byte 11's
  // bit 0x80 (0x40ef4d). Boxes meeting with the earlier one player 1's mark
  // the later one's player for the story HUD (0x40ed54), as a hit does.
  private clashBoxes() {
    type Holder = Fighter | Effect;
    const holders: [Holder, number][] = [
      ...this.fighters.map((f, owner): [Holder, number] => [f, owner]),
      // Authored (HPA-1010): an afterimage's boxes meet no other box, nor
      // (HPA-1080) a called one's, nor (HPA-1081) a placed object's.
      ...this.effects
        .filter((e) => !e.echo && !e.dash && !isPlaced(e))
        .map((e): [Holder, number] => [e, e.owner]),
    ];
    const boxAt = (o: Holder, slot: number) =>
      (slot ? o.boxes[slot] : o.box) ?? null;
    const strip = (...holders: Holder[]) =>
      holders.forEach((o) => Object.assign(o, { box: null, boxes: [] }));
    holders.forEach(([a, owner], i) => {
      const at = this.origin(a);
      for (let slot = 19; slot >= 0; slot--) {
        const box = boxAt(a, slot);
        if (!box) continue;
        for (const [b, other] of holders.slice(i + 1)) {
          if (!this.hostile(owner, other) || (!('clip' in b) && b.reaction & 8))
            continue;
          const to = this.origin(b);
          for (let s = 19; s >= 0; s--) {
            const met = boxAt(b, s);
            if (
              !met ||
              Math.abs(
                at.x + a.facing * box.x * 1.5 - to.x - b.facing * met.x * 1.5,
              ) >=
                (box.w + met.w) * 1.5 ||
              Math.abs(at.y + box.y * 1.5 - to.y - met.y * 1.5) >=
                (box.h + met.h) * 1.5
            )
              continue;
            // Authored (HPA-973): a Fists guard box (0x100) meeting a
            // damaging box cancels both sides' boxes at once; ignore a
            // zero-damage pair so the real punch slot handles it normally.
            // Projectiles run their own clash handler; fighters queue none.
            if ((box.kind | met.kind) & 0x100) {
              if (!box.damage && !met.damage) continue;
              // Authored (HPA-972): the story HUD's target is a native seat
              // — a met summon never displaces it.
              if (owner === 0 && other < this.nativeCount)
                [this.enemy, this.enemyTicks] = [other, 1000];
              for (const o of [a, b])
                if ('clip' in o && o.onClash)
                  [o.pending, o.onClash] = [o.onClash, undefined];
              strip(a, b);
              return;
            }
            if (owner === 0 && other < this.nativeCount)
              [this.enemy, this.enemyTicks] = [other, 1000];
            if (!box.damage && !met.damage) {
              strip(a, b);
              continue;
            }
            for (const o of [a, b]) {
              if (!o.onClash) continue;
              if ('clip' in o) [o.pending, o.onClash] = [o.onClash, undefined];
              else {
                this.queueKey(o, o.onClash);
                o.onClash = 0;
              }
              strip(a, b);
            }
          }
        }
      }
    });
  }

  // 0x40f010 tests every box of every object, fighters' too, against the
  // other side's objects' bodies. Ryuko's objects meet 2000 pixels down: an
  // axe's box and body (PCs 3290–3291), the beams' boxes (270, 277), B G's
  // lunge box (292) and its stage-wide bodies (303). His Black and OP super
  // Charge (39) follows him with a body 9900 down for AYA's 257 and 258 and
  // DoraEmon's 421 to strike, and YINAN's dash leaves 21 + 22 standing with
  // his bodies. An object victim (+0x15a 1)
  // only fires the striker's hit handler (0x40f36a, taken up next tick) and
  // marks it as having hit (0x40f31c), which 0x40f010 checks only before the
  // striker's pass: axes break into 230 without damage, stop or effect, even
  // held by the freeze; B G's lunge enters 294; a beam, which sets no
  // handler, waits for its next box. The lunge records the axe as caught
  // (+0xdef9, 0x40f2e0), but only grab-entered actions and Air Drill's hit
  // branch hold or toss with ops 0x07/0x14, so the axe flies on.
  private objectHits() {
    type At = { x: number; y: number; facing: -1 | 1; owner: number };
    const bodies: [At, Omit<BodyBox, 'kind' | 'taken'>, Effect][] = [];
    const strikers: [At, (ScriptBox | null)[], Fighter | Effect][] = [];
    // An object yet to step shows nothing.
    for (const e of this.effects.filter((e) => e.age >= 0)) {
      const at = { ...this.origin(e), facing: e.facing, owner: e.owner };
      // Authored (HPA-1010): an afterimage's bodies are struck by nothing.
      for (const body of e.echo
        ? []
        : (animationFrame(e.clip, e.age, e.who).body ?? []))
        if (body.kind & 6) bodies.push([at, body, e]);
      // Every slot: ALEX's REF OBJ (265) strikes 2000 pixels down from slot
      // 0 (PC 3842).
      // Authored (HPA-1080): a called afterimage strikes fighters alone, so no
      // object's body uses up its one hit.
      // (HPA-1081) Nor does a placed object's.
      if (!e.connected && !e.dash && !isPlaced(e))
        strikers.push([at, [e.box, ...e.boxes], e]);
    }
    this.fighters.forEach((f, owner) => {
      if (f.connected) return;
      strikers.push([{ ...f, owner }, [f.box, ...f.boxes], f]);
    });
    // A later victim (slot order) wins.
    return strikers.flatMap(([a, boxes, striker]) => {
      const met = bodies.filter(
        ([b, body]) =>
          this.hostile(a.owner, b.owner) &&
          boxes.some(
            (box) =>
              box &&
              Math.abs(
                a.x + a.facing * box.x * 1.5 - b.x - b.facing * body.x * 1.5,
              ) <
                (box.w + body.w) * 1.5 &&
              Math.abs(a.y + box.y * 1.5 - b.y - body.y * 1.5) <
                (box.h + body.h) * 1.5,
          ),
      );
      return met.length ? [[striker, met.at(-1)![2]] as const] : [];
    });
  }

  // An authored partner's input. The CPU's word starts as 0x4146d0 records
  // player 2's keys, none, until its step writes its own (think).
  private ai(): Input {
    const [player, opponent] = this.fighters;
    const { partner } = this.practice;
    return this.mode === 'practice' && partner !== 'cpu'
      ? dummyInput(partner, opponent, player, this.ticks)
      : {};
  }

  // A knockdown is a chance to heal even without copies. Otherwise
  // wait for two copies or urgent need, and room away from every opponent.
  private canRebirth(f: Fighter, seat: number) {
    if (f.hp <= 0 || f.hp >= f.maxHp / 2) return false;
    let knockdown = false;
    for (const [i, foe] of this.fighters.entries()) {
      if (!foe.shown || foe.hp <= 0 || !this.hostile(seat, i)) continue;
      if (foe.action === 'knockdown' || foe.action === 'bounceDown') {
        if (foe === f.target) knockdown = true;
      } else if (Math.abs(foe.x - f.x) < 420) return false;
    }
    return knockdown || f.wake.waiting.length >= 2 || f.hp <= f.maxHp / 4;
  }

  // 0x411867: the CPU (0x411270) runs at the start of its fighter's step,
  // which skips it while entering a queued action (0x412327), stopped
  // (0x412390) or held by op 0x07 (+0x40 at -1, 0x412397).
  private think(f: Fighter) {
    const i = this.fighters.indexOf(f);
    // Authored (HPA-1053): nor while she turns the wind, which each of her own
    // rows asks for. She drops her press and chooses afresh once it has turned.
    if (turningWind(f)) {
      this.cpus[i]!.reset();
      this.record(i, (this.inputs[i] = {}), true);
      return {};
    }
    // With no target it clears its history and enters nothing (0x4112a1).
    // Authored (SCWU-81): the CPU's entries may ask of the match the marks
    // closing, lamp and low-life line (rules/needs.ts), read only when one does.
    const input = (this.inputs[i] = f.target
      ? this.cpus[i]!.input(f, f.target, () => ({
          closing: marksClosing(this.effects, i),
          dark: lampState(this, f) === 'dark',
          lifeLine: this.lifeLineMark(f),
          learned: memoryRead(f, MEMORY_LEARNED),
          wind: this.wind.dir || this.wind.resume,
          br: this.br,
          rebirth: f.who === 'fivetimes' && this.canRebirth(f, i),
          crowd:
            this.br &&
            this.fighters.some(
              (other, j) =>
                other !== f.target &&
                other.hp > 0 &&
                other.shown &&
                this.hostile(i, j),
            ),
        }))
      : {});
    this.record(i, input, true);
    return input;
  }

  // 0x40f3a2: a CPU victim ignores its input. Free (+0x15e & 0xc is 0) it
  // guards on rand % 100 < level (0x40f3c2); another guards holding back in
  // its side's terms (bit 1, 0x40f42c, as no block sets +0x7cb6 bit 8),
  // wherever the striker is or faces, and none guards in neutral (bit 0,
  // 0x40f434). In a guard reaction (0xc) any player keeps guarding,
  // whichever way it faces (0x40f449). Every +0x7cb6 has bit 2, which lets
  // it guard in the air (0x40f475). A box of kind 0x40 can't be guarded
  // (0x40f469): Musashi's finish (257) and COUNTER HIT (174). Authored: the
  // practice partners' guard control holds a guard pose that guards too.
  private guarding(target: Fighter, box: ScriptBox) {
    // Authored (HPA-1357): a giant never guards, nor (HPA-1010) a fighter in
    // his full recall.
    if (formHolds(target) || memoryUnguarded(target)) return false;
    // Authored (HPA-1267, HPA-1010): nor does a fighter stunned, whose first
    // hit lands free (rules/stun.ts), nor one in a phase that takes the guard
    // from him (rules/phase.ts).
    if (stunned(target) || phaseUnguarded(target)) return false;
    const bits = target.reaction & 0xc;
    const guard =
      bits === 0xc ||
      (this.driven(target)
        ? bits === 0 && this.cpus[this.fighters.indexOf(target)]!.guards()
        : (bits === 0 && this.holdsBack(target)) || guards.has(target.action));
    return guard && !(box.kind & 0x40);
  }

  // Authored (HPA-1081): the sound a rule asks for.
  private cue(owner: number, cue: Cue | undefined) {
    if (cue) this.sounds.push({ owner, ...cue });
  }

  // Authored (HPA-1011): the sound of the shards he holds starting to burn,
  // whichever rule burns them (rules/memory.ts), if they do.
  private burnt(owner: number, index: number | undefined) {
    if (index !== undefined) this.sounds.push({ owner, index });
  }

  // The victim's input word is this tick's, or the one a stop saved until
  // its next free step (0x40f2ff).
  private victimInput(target: Fighter) {
    return target.stopInput ?? this.inputs[this.fighters.indexOf(target)];
  }

  // Back (bit 1) in the victim's word, mirrored by its side (0x414368).
  private holdsBack(target: Fighter) {
    const other = this.nearest(target);
    const right = other ? target.x < other.x : target.toward === 1;
    return (inputWord(this.victimInput(target), right) & 1) !== 0;
  }

  // 0x40f4be: down in the victim's input word picks the crouching responses,
  // as do the port's crouching actions.
  private crouching(target: Fighter) {
    return (
      target.action.startsWith('crouch') ||
      Boolean(this.victimInput(target).crouch)
    );
  }

  // Command entry (0x411a01, and 0x41195a in a cancel window): the scan picks
  // the command (see commands.ts), and a cancel window passes only the levels
  // it accepts (header byte 2); a refused command enters nothing.
  private command(
    f: Fighter,
    history: number[],
    ok: (level: number, action?: number) => boolean = () => true,
  ) {
    // Authored (HPA-1010): one due for his phase's move enters no command
    // (rules/phase.ts, phaseDue): a command he made on the tick of the blow
    // that made him due, which that blow knocked him out of, would else come
    // out as his reaction ends, safe, and no hit could stop it.
    // A B.R. knockout is final. A downed seat can still step before the
    // result is read, but must not start a new attack such as VOLTEKKA.
    if (phaseDue(f) || (this.br && f.downed)) return false;
    const found = scan(
      history,
      {
        air: f.y < 0,
        still: f.y === 0 && f.vy === 0,
        landing: f.y < 0 && f.y > -50 * 1.5 && f.vy > 0,
        // With no target, the far action (0x4107fa).
        near:
          !!f.target &&
          Math.trunc(Math.abs(f.x - f.target.x) / 1.5) <= nearOf(f.who),
      },
      f.who,
    );
    if (!found) return false;
    // Each entry enters its stance's action, which plays from its own
    // timeline; a window passes it by that action's level.
    const entry = entriesOf(f.who)[found.entry - 1];
    const index = entry[found.stance];
    // Authored (HPA-1010): a command whose move opens with a `veto` its fighter
    // passes is refused, before it can leave the move he plays (the window's
    // own bookkeeping included): nothing is entered, spent, burnt or cancelled,
    // and the press is used up as the motion of SHUWA's SWING is (scan): the
    // ticks before this one keep only the buttons held now, so neither it nor
    // a shorter command inside it enters later.
    if (this.vetoed(f, index)) {
      const now = history[history.length - 1];
      history.fill(now & 0x3f0, 0, history.length - 1);
      const k = this.fighters.indexOf(f);
      if (this.keyed[k]) [this.keyed[k], this.spent[k]] = [false, 0];
      return false;
    }
    // Authored (HPA-858): only a CPU-driven fighter outside B.R. enters
    // its EN-charge actions (DoraEmon's ex press 239, held EN 240 -> 240+3,
    // and CPU EN command 421); fighter 0, non-CPU practice dummies, and
    // any seat in a B.R. route enter nothing. His other commands and every
    // other EN path (scripts, addPower) stand.
    const gate = SEAT_GATES[f.who];
    if (gate?.enChargeActions.has(index) && (!this.driven(f) || this.br))
      return false;
    if (!ok(LEVELS[f.who][index], index)) return false;
    // Authored: once these moves are entered, their motions are used up.
    // Otherwise CATCH UP or ONE leaves ↓← to join RED WAKE into REBIRTH, and
    // RED WAKE or FIRE leaves ↓→ to join REBIRTH's end into FASTER.
    if (
      f.who === 'fivetimes' &&
      (index === 18001 || index === 18020 || index === 221 || index === 226)
    )
      history.fill(history[history.length - 1] & 0x3f0, 0, history.length - 1);
    // Authored (HPA-1357): marked first, as the move's first tick spawns its
    // objects, and an entry into another action clears it.
    superPressed(f, index);
    // Authored (HPA-1010): the move he leaves has paid the burn it owed, though
    // it is entered on the very tick it ended and carries the entry of the one
    // he enters (a FULL RECALL typed as its PAYBACK ends: rules/memory.ts).
    this.burnt(this.fighters.indexOf(f), memorySettle(f));
    // Authored (HPA-1009): so is the entry, which his objects take as they
    // are made (rules/memory.ts).
    f.entry = found.entry;
    // Authored (B.R. CHAOS multi-catch): a command is a new move, which may
    // grab anyone: the one it cancels had its victim (rules/grab.ts).
    f.grabbed = null;
    f.cast++;
    // Authored (HPA-1236): a command ends the seat's opening walls (wallsOf),
    // as a CPU can move straight out of its opening's last display.
    f.opening = false;
    // Authored (HPA-1081): quickened, an afterimage stays where he starts it.
    const i = this.fighters.indexOf(f);
    this.cue(i, wakeCommand(f, index, this.roundTicks));
    wingsBegin(this, f, index);
    this.enterSource(f, index);
    // Authored (HPA-1010): his last move is his last move: an attack, a skill or
    // a super he enters (a command with a button in its last step, not a dash)
    // that is none of his afterimage's moves ends what he recorded of them
    // (rules/echo.ts).
    if (entry.steps[entry.steps.length - 1] & 0x3f0) echoLose(f, index);
    clockPressed(f, index);
    if (this.keyed[i]) [this.keyed[i], this.spent[i]] = [false, 0];
    // Authored (HPA-1010): a command of his own ends the safety his phase's move
    // gave him, as that move ends.
    phaseFree(f);
    return true;
  }

  // Whether one of the `veto` events a move opens with passes for its fighter
  // now (its variable is == (1), > (2) or < (3) its value, as a `test` reads it),
  // or a `stock` event of it that `refuse`s finds too little stock (the move's
  // jump to its no-super action would be his instead).
  private vetoed(f: Fighter, index: number) {
    return script(index, f.who).events.some(
      (e) =>
        !e.t &&
        ((e.op === 'veto' && this.passes(f, f, e)) ||
          (e.op === 'stock' && e.refuse && f.stock <= e.min)),
    );
  }

  // Op 0x1e windows, read after the landing check (0x41193a) on steps a stop
  // doesn't skip (0x412390), so a press made during a stop enters once it
  // ends, while still in its command's window. Scripts and clips set the
  // window themselves: mode 1 once the move's box has connected, 2 always;
  // type 0 passes a command whose action's level lies in [min, max], type 1
  // only the action it names.
  private cancel(f: Fighter, history: number[]) {
    const window = f.window;
    if (
      !window ||
      !(window.mode === 2 || (window.mode === 1 && f.contact === 2))
    )
      return false;
    return this.command(f, history, (level, action) => {
      const passes =
        window.type === 0
          ? level >= window.min && level <= window.max
          : window.type === 1 && action === window.action;
      if (passes) f.contact = 0;
      return passes;
    });
  }

  // The victim's next action (+0x38), the last write winning: a contact's
  // reaction, op 0x14's, or the lose action (0x40e84b). Authored (HPA-1251):
  // on a B.R. route a fighter at 0 has already lost; only the KO action may
  // queue for it, whichever contact, wall or op write arrives later.
  private koProtected(target: Fighter) {
    return this.br && target.hp === 0;
  }

  private queueKey(target: Fighter, key: ObjectKey) {
    if (!this.koProtected(target)) target.pending = { key };
  }

  private queue(
    target: Fighter,
    action: Action,
    stop = 0,
    attackerStop = 0,
    power = 0,
    own?: number,
  ) {
    if (this.koProtected(target) && action !== 'down' && action !== 'koAgain')
      return;
    target.pending = { action, stop, attackerStop, power, own };
  }

  // Authored (HPA-858): a player-controlled DoraEmon (fighter 0) takes the
  // ordinary KO in every mode, B.R. included, never KO RELOAD (72) —
  // whichever of its two entries (KO Normal's check, PC 775, or the lose
  // action's 77) the source reaches first. Authored (HPA-1251): on a B.R.
  // route every DoraEmon seat's entries close with the player's, CPU seats
  // included.
  private koReloadBlocked(f: Fighter) {
    return (
      Boolean(SEAT_GATES[f.who]?.koReload) &&
      (this.br || this.fighters.indexOf(f) === 0)
    );
  }

  // 0x412327: a step first enters the action queued for it, stopped or not,
  // and runs its first records (0x412564) instead of the CPU, the landing
  // check and the commands. A reaction's are its op 0x20 (roll), the op 0x01
  // that halts the victim (and any drift, which the motion pass adds once
  // the stop runs out), op 0x1a's stops for it and the striker (0x413637,
  // 0x4136ae), and op 0x15's power.
  private enterPending(f: Fighter) {
    const pending = f.pending!;
    f.pending = null;
    if ('key' in pending) return this.enterKey(f, pending.key);
    let { action, stop, attackerStop, power, own } = pending;
    // The lose action takes its first test that passes, after the records
    // before it: make hikari (63) while global 0 is 10 (PC 590), after
    // deleting objects 7–9 and clearing variables 6, 8 and 14; Start KO 3
    // for variable 0 (SHIN-Z's PC 705); ALPHA's KO Boss for global 10 (PC
    // 1029). Its jump to KO Normal (PC 591) plays as `down`, past KO
    // Normal's first checks, which take the first that passes: DoraEmon's
    // op 0x10 (PC 775) enters KO RELOAD (72) with three stocks, and his test
    // of global 3 for 10 (PC 776) KO NORMAL CPU (70) in a story. Its test of
    // variable 3, which a KO sets (Ryuko's 50, PC 596) and getting up clears
    // (PC 1968), plays KO NORMAL 2nd as `koAgain` (PC 595), whatever the
    // life: Zoma's chuck and Musashi grab hold it at 30 (201, 253). ALPHA's
    // yowai form skips his KO Boss tests (PC 1025, into 83 + 13), testing
    // global 0 before his KO Normal.
    for (
      let key: ObjectKey | null =
        action === 'down' || action === 'koAgain' ? twin(f.who, LOSE) : null;
      key !== null;
    ) {
      const { events: lose, next, offset = 0 } = script(key, f.who);
      const ko =
        next === null ? [] : script(sourceKey(next, offset), f.who).events;
      const checks = ko.slice(
        0,
        ko.findIndex((e) => e.t || (e.op !== 'stock' && e.op !== 'test')),
      );
      // Authored (HPA-858): a player-controlled DoraEmon (fighter 0) skips
      // KO RELOAD's stock test (PC 775, action 72) and takes the ordinary
      // KO in every mode, B.R. included; a CPU DoraEmon still reloads off
      // the route — HPA-1251 closes every DoraEmon seat on it, with ALPHA's
      // global-10 KO Boss jump skipped below and ZAKU's and PAC-HELO's
      // scripted landing kept to the shared koLand. The same restriction
      // guards the stock handler itself, because the lose action's global-0
      // jump (68 into 77) runs its own stock test past this loop.
      const plainKo = this.koReloadBlocked(f);
      const koReload = SEAT_GATES[f.who]?.koReload;
      // Authored (HPA-1251): on a B.R. route ALPHA's KO Boss revive jump —
      // his lose action's global-10 tests (PCs 1029–1030, into 84) — stays
      // shut; his ordinary branch (yowai, the variable-15 KOs) stands as
      // outside the route. The prefix below skips the excluded tests too:
      // a passing one would enter 84 from there, the test handler taking
      // jumps while the action is still script, and KO Boss's records
      // would play before the entry the scan chose.
      const koBossShut = (e: SourceEvent) =>
        this.br && f.who === 'alpha' && e.op === 'test' && e.selector === 0x8a;
      const check = checks.find((e) =>
        e.op === 'stock'
          ? e.atLeast && f.stock >= e.min && !(plainKo && e.target === koReload)
          : e.op === 'test' && this.passes(f, f, e),
      );
      const again = check?.op === 'test' && check.selector === 0x43;
      const jump =
        lose.find(
          (e): e is Extract<ScriptEvent, { op: 'test' }> =>
            e.op === 'test' && !koBossShut(e) && this.passes(f, f, e),
        ) ??
        (check?.op === 'stock'
          ? { action: check.target, offset: check.offset }
          : check?.op === 'test' && !again
            ? { action: check.action, offset: check.offset }
            : undefined);
      if (!jump) {
        action = again ? 'koAgain' : 'down';
        break;
      }
      for (const event of lose.slice(
        0,
        'op' in jump ? lose.indexOf(jump) : lose.length,
      ))
        if (!koBossShut(event))
          this.runEvent(f, this.fighters.indexOf(f), event);
      if (jump.action !== twin(f.who, LOSE))
        return this.enterSource(f, jump.action, jump.offset);
      key = sourceKey(jump.action, jump.offset);
    }
    // HIT UP tests variable 8 above 99 (PC 921), which only ICE Punch sets
    // (PCs 1347, 1371) and the idle clears (PC 3), into HISA (80) and its
    // records, 13 stop ticks for both (PC 907): SWW's ICE Punch, then his
    // Hit up, launches away. HISA's counter records are HIT UP's (HISO's
    // come before the test, PC 933), so they run past the jump.
    if (action === 'launchUp' && f.variables[8] > 99)
      [action, stop, attackerStop, own] = [
        'launchAway',
        13,
        // Authored: a blow that stops nobody (a splash, an afterimage's) still
        // does not.
        attackerStop && 13,
        twin(f.who, HISA),
      ];
    // FB's op 0x16 (PC 1443) enters heavy air hit off the floor after its op
    // 0x15, before any copy's records: the striker keeps its 10, and 76's
    // counter records run.
    if (f.y < 0 && own !== undefined && twinOf(f.who, own) === FB)
      [action, own] = ['airHitHeavy', twin(f.who, AIR_HIT_HEAVY)];
    const copy = own === undefined ? undefined : copyOf(f.who, own);
    // Above 4 a jump hit's count enters J atttack 2 (78, PC 830), above 7
    // its + 11 (PC 829): J atttack's records (PCs 831–838) but for an op
    // 0x01 that adds raw −250 or −500 to the halted victim's velocity (PCs
    // 859, 869), then a jump back to its first display (+ 15) and so its
    // roll (Zoma's PC 784). KAY's tests both above 4 (PCs 845–846). A copy
    // plays its own records instead: Giant's Air Fire clears the count at
    // once (PC 1720).
    const count =
      action === 'jumpHit' &&
      !copy &&
      script(twin(f.who, JUMP_HIT), f.who).events.find(
        (e) => e.op === 'test' && e.selector === 0x45 && this.passes(f, f, e),
      );
    const boost =
      count &&
      count.op === 'test' &&
      script(sourceKey(count.action, count.offset), f.who).events.find(
        (e) => e.op === 'motion',
      );
    // Giant's reactions open by testing his counter's variable 4 (PCs 723,
    // 763, ...): at 100, which counter start (278) holds for 72 ticks (PCs
    // 4271–4282), they enter counter hit (279) before their stops and power.
    // Most others clear it (PCs 744, 788, ...). ERUS's also clear her Book's
    // variable 2 or test it at 10 (PCs 787, 1254, ...). ZAKU's and PAC-HELO's
    // test global 10 for 10 (PCs 751, 758, ...), as story's select screen
    // leaves it, into their mode select's Hit Mode (177, 178).
    for (const [index, value, target] of own === undefined
      ? []
      : (countersOf(f.who)[own] ?? [])) {
      if (!target) f.variables[index] = value;
      else if (
        (index & 0x80 ? this.globals[index & 0x3f] : f.variables[index]) ===
        value
      )
        return this.enterSource(f, target);
    }
    // ERUS INATUMA's op 0x16 (PC 1541) enters its AIR form off the floor, as
    // HISO stop's does (PC 1455).
    this.action(
      f,
      (f.y < 0 && AIR_FORMS[action]) || action,
      true,
      copy && (this.roll(f.who, copy) ?? copy),
    );
    if (copy) [f.copy, power] = [copy, 0];
    f.vx = f.vy = 0;
    f.moving = 0;
    if (boost && boost.op === 'motion') f.slideBase = boost.vx;
    this.pause(f, stop);
    this.pauseOthers(f, attackerStop);
    const [victimPower, attackerPower] = f.copy
      ? ownPower(f.copy, f.who)
      : own !== undefined && exported(own, f.who)
        ? ownPower(own, f.who)
        : reactionPower(f.who, f.action);
    addPower(f, victimPower);
    const striker = this.met(f);
    if (striker) addPower(striker, attackerPower + power);
  }

  // Authored (HPA-1357): a giant takes no reaction, so what entering one gives
  // (enterPending) comes at the hit: the striker's stop, both fighters' power
  // and, from the victim's own timeline, its life (op 0x15, as a reaction's
  // runs it: a gain scales with the victim, a take is the striker's damage),
  // when its response names an exported one (a strike's too: RARIO's
  // mushrooms, YINAN's PAtt), else the reaction's power. His reactions are
  // RYUKO's, so no copy (which gives no bonus) plays. A fighter behind a
  // walking guard (HPA-1009) takes the same.
  private standStruck(
    target: Fighter,
    reaction: Action | undefined,
    own: number | undefined,
    attackerStop: number,
    bonus: number,
  ) {
    this.pauseOthers(target, attackerStop);
    const owned = own !== undefined && exported(own, target.who);
    const [victimPower, attackerPower] = owned
      ? ownPower(own, target.who)
      : reactionPower(target.who, reaction!);
    addPower(target, victimPower);
    const striker = this.met(target);
    if (striker) addPower(striker, attackerPower + bonus);
    const life = owned ? ownLife(own, target.who) : 0;
    if (life > 0) this.gainLife(target, lifeAmount(target, life));
    if (life < 0) {
      this.loseLife(
        target,
        outgoingDamage(this, striker, target, -life),
        1,
        false,
        true,
      );
      if (target.hp === 0) {
        // Killed, he does not wait out his own blow's pause, as a box-lethal
        // hit clears it (the hit loop's `damaging && !stands`).
        target.hitStop = 0;
        this.knockOut(target);
      }
    }
  }

  // DoraEmon's authored Br. intro clip, stepped the same wherever it plays:
  // the pre-fight branch's first seats or a waiting seat mid-fight (arrive
  // entered it through opening, 0x411e7e), aging once per tick.
  private stepIntro(f: Fighter) {
    f.age++;
    // Past the floor, the fall lands (0x41187f).
    f.y = Math.min(0, f.y + doraFall(f.age - 1));
    this.enter(f, this.fighters.indexOf(f));
    if (f.age >= animationDuration('intro', f.who)) this.action(f, 'idle');
  }

  private move(f: Fighter, input: Input, previous: Input, history: number[]) {
    if (f.pending) this.enterPending(f);
    else {
      // Held by op 0x07 (+0x40 at -1), the step returns at once (0x412397).
      if (f.hitStop < 0) return;
      if (f.hitStop === 0) {
        // 0x4123c5: an unstopped step drops the word a stop saved.
        f.stopInput = null;
        stepBar(f);
        f.shown = true;
        this.retarget(f);
        // A waiting-seat DoraEmon's Br. intro steps as it does before the
        // fight, before the CPU, landing and cancels read him.
        if (f.action === 'intro') {
          this.stepIntro(f);
          return;
        }
        // Authored (HPA-1010): one due for his phase's move thinks of nothing.
        if (this.driven(f) && !phaseDue(f)) input = this.think(f);
        // An op 0x1a stop adds to the -1 (0x4136fb), as a struck holder's
        // reaction does to its victim, which counts it down and then runs on
        // from where op 0x07 left it, action 0's offset 1 (0x412fc5), past
        // its end, into neutral; with no fall, it doesn't land (0x41187f).
        if (f.held?.pose) {
          if (!this.runOut(f)) this.action(f, 'idle');
          return;
        }
        f.age++;
        f.moving = 0;
        // Authored (HPA-1267, HPA-1010): a stunned fighter is held where it
        // stands, reading no input, until a hit takes it out or its time is up
        // (the reaction a hit queues enters above, as it does for any action).
        if (stunned(f)) {
          if (stunnedOut(f)) this.action(f, 'idle');
          return;
        }
        // The get-up's box lives through its first display (PCs 1940, 2018).
        if (f.action === 'getUp') f.box = null;
        if (this.land(f)) return;
        if (this.cancel(f, history)) return;
        if (f.action === 'idle')
          for (const event of idlePower(f.who, f.age))
            this.runEvent(f, this.fighters.indexOf(f), event);
      } else {
        f.hitStop--;
        return;
      }
    }
    if (f.action === 'superHeld' && !f.held?.pose && f.gravity)
      f.moving = 'velocity';
    if (f.action === 'superHeld' || f.action === 'shock') return;
    // A fighter holds its result (0x410ff1), moving only by its own runs
    // from the tick their op 0x01 runs, and lands as the source's step does
    // (0x41187f).
    if (f.action === 'win' || f.action === 'draw') {
      this.rollResult(f);
      return;
    }
    if (this.musicAttack(f) || this.vanish(f)) return;
    if (this.moveKO(f)) return;
    if (this.counter(f, history)) return;
    // 通常立ち's own branches stay neutral, where the free state takes the
    // round's result whatever their PC (0x410ff1): the vanished Chii's loop
    // (ZAKU's 1 + 27, PC 31) enters his lose action, and so INAI (11).
    const neutral =
      f.action === 'script' &&
      NEUTRAL[f.who][String(f.branch).split('+')[0]] === 'idle' &&
      this.winner &&
      this.result(f);
    // Authored (HPA-1357): a giant's step (rules/giant.ts) takes the place of
    // the free state's, a CPU's keys its own, and a grown fighter takes the
    // form as his grow runs out.
    const next = formStep(
      this,
      f,
      this.driven(f) ? formBrain(f, input) : input,
    );
    if (next !== undefined) return this.enterKey(f, next);
    // Authored (HPA-1009): a walking guard's step picks its script from the
    // keys held (rules/guardwalk.ts).
    const walk = guardWalkStep(this, f, input);
    if (walk !== undefined) return this.enterKey(f, walk);
    if (f.action === 'script' && !neutral && this.moveScripted(f)) return;
    if (this.gonMiss(f)) return;
    if (this.moveLaunch(f)) return;
    this.slideReaction(f);
    // ERUS INATUMA AIR, ICE Punch Air and HISO stop air run out into heavy
    // air hit + 19 (PCs 1582, 1390, 1488), its launch at age 6 (PC 823;
    // export_fighter checks every player's), past its roll.
    if (
      (f.action === 'airInatuma' ||
        f.action === 'airIcePunch' ||
        f.action === 'airHisoStop') &&
      f.age >= animationDuration(f.action, f.who)
    ) {
      this.action(f, 'airHitHeavy', true, null);
      f.age = 6;
    }
    const reaction = AIR_REACTIONS[f.action];
    if (reaction)
      for (const event of script(twin(f.who, reaction), f.who).events)
        if (event.op === 'motion' && event.t === f.age) motion(f, event);
    if (f.y < 0 || f.vy < 0) {
      f.airAge++;
      f.moving = 'velocity';
    }
    this.recoverKnockdown(f);
    if (f.action === 'knockdown' || f.action === 'bounceDown') return;
    if (f.action === 'takeoff') {
      if (f.age < animationDuration(JUMP_CLIPS[f.jump][0], f.who)) return;
      // A jump's op 0x01 follows its takeoff displays (Ryuko's PC 54), so
      // the jump moves on this tick.
      this.launchJump(f);
      this.action(f, 'jump');
      f.moving = 'velocity';
      return;
    }
    if (
      f.action !== 'idle' &&
      f.action !== 'script' &&
      (reactions.has(f.action) ||
        ['land', 'stand', 'getUp'].includes(f.action)) &&
      // ZENKA's yowai J LEND holds one display, 8 ticks (PC 203).
      f.age < animationDuration(f.action, f.who, false, yowai(f))
    )
      return;
    // One that ran out did so into the free state (0x412713).
    if (reactions.has(f.action) || f.action === 'land' || f.action === 'getUp')
      f.contact = f.struck = f.contactsTaken = 0;
    if (f.action === 'jumpHit')
      for (const event of script(f.copy ?? twin(f.who, JUMP_HIT), f.who).events)
        if (
          event.op === 'variable' &&
          event.t >= animationDuration(f.action, f.who)
        )
          this.runEvent(f, this.fighters.indexOf(f), event);
    const airborne = f.y < 0 || f.vy < 0;
    // An air reaction that ends airborne falls (0x411a80), which frees the
    // fighter.
    if (airborne && AIR_REACTIONS[f.action]) {
      toNeutral(f);
      this.fall(f);
    }
    // Authored: free on his feet below the floor, a fighter is put on it. The
    // engine lands only a fall (0x41187f, y at or past the floor and vy > 0)
    // and reads ground commands only at the floor itself (0x41079a), so one a
    // reaction stopped a few px past it (entered as his fall crossed it) or a
    // hold left there (a blow freeing him; a hold's own release runs out onto
    // the floor, `runOut`) could guard and jump but never attack, until a
    // jump or a blow moved him: in B.R. CHAOS's crowd, for seconds at a time.
    if (!airborne && f.y > 0) [f.y, f.vy] = [0, 0];
    // Back in neutral once the round is decided, 0x410ff1 enters the result's
    // action instead of reading commands; airborne, the fall reads them. A
    // loser KO'd takes 2, the lose action (0x40948b): TRAINING's make hikari
    // flies him off (PC 441) and he gets up at 0 life.
    const result = this.winner && !airborne && (f.hp ? this.result(f) : 'lose');
    if (result === 'lose') {
      this.queue(f, 'down');
      return this.enterPending(f);
    }
    if (result) {
      this.action(f, result);
      this.rollResult(f);
      return;
    }
    const direction =
      Number(Boolean(input.right)) - Number(Boolean(input.left));
    const crouched = f.action.startsWith('crouch');
    const facing = f.toward;
    const turning = !airborne && facing !== f.facing;
    f.facing = facing;
    // Authored (HPA-1010): a phase may take the guard key from him.
    if (input.guard && !phaseUnguarded(f)) {
      this.action(
        f,
        airborne ? 'airGuard' : input.crouch ? 'crouchGuard' : 'guard',
      );
      return;
    }
    // Authored: a fresh press jumps from the ground, where the source's
    // 0x410dc0 jumps while up is held.
    // Up enters the default-action table's up jump, with forward or back
    // its forward or back one (0x4110f0).
    if (input.jump && !previous.jump && !airborne) {
      this.action(f, 'takeoff');
      f.jump = !direction ? 0 : direction === f.facing ? 1 : 2;
      return;
    }
    // Authored: a key's command enters once. Back in the free state, its
    // history drops what came before the entry, as the CPU's clears every
    // step it thinks (0x411307); 0x41073e keeps the last 20 ticks, which
    // hold a key's steps, so a long window would enter it again (ALPHA's
    // SCC, 90, outlasts No super's 40). Op 0x24 checks within the move
    // still see it.
    const i = this.fighters.indexOf(f);
    if (this.spent[i] >= 0) {
      history.fill(0, 0, history.length - this.spent[i]);
      this.spent[i] = -1;
    }
    // The free state scans commands (0x411a01) after the port's own guard
    // and jump keys.
    if (this.command(f, history)) {
      markActing(f);
      return;
    }
    // Actions 23/24: a grounded fighter turns before walking or idling again.
    // Any other input interrupts the turn, as it does standing.
    if (
      turning ||
      ((f.action === 'turn' || f.action === 'crouchTurn') &&
        f.age < animationDuration(f.action, f.who))
    ) {
      this.action(f, turning ? (crouched ? 'crouchTurn' : 'turn') : f.action);
      return;
    }
    if (
      f.action === 'crouchEnter' &&
      f.age < animationDuration('crouchEnter', f.who)
    )
      return;
    if (!airborne && crouched && !input.crouch) {
      this.action(f, 'stand');
      return;
    }
    if (!airborne && input.crouch) {
      const blink = CROUCH_ROLLS[f.who];
      if (
        blink &&
        f.action === 'crouch' &&
        f.age >= animationDuration('crouch', f.who)
      )
        f.age =
          this.cpu.random() % blink.divisor > blink.above ? 0 : blink.hold;
      this.action(f, crouched ? 'crouch' : 'crouchEnter');
      return;
    }
    if (!airborne)
      f.moving =
        direction &&
        f.facing *
          phaseWalk(
            f,
            walkSpeed(f.who, direction !== f.facing),
            walkSpeed(f.who, false),
          ) *
          // Authored (HPA-1081): quickened, he walks faster (rules/wake.ts).
          wakePace(f, CHARACTERS[f.who].walks[Number(direction !== f.facing)]);
    this.action(
      f,
      airborne
        ? 'jump'
        : direction
          ? direction === f.facing
            ? 'walk'
            : 'backwalk'
          : 'idle',
    );
  }

  // A display carries the op 0x03, 0x04, 0x0e, 0x1f and 0x25 records its
  // action runs just before it (supers run their whole timelines in
  // fireEvents). The script steps into it before the hit test, so a fighter
  // enters it as it moves, a queued reaction or handler too; one the tick's
  // end starts (CHUCK HIT run out) is entered then.
  private enter(f: Fighter, index: number) {
    if (this.streamsReinforcements && !f.present) return;
    const pose = fighterPose(f);
    if (pose === f.entered) return;
    // A reaction that rolled its op 0x20 draws the branch, but first ran the
    // records before the roll; past it lies the sound the branch skips (75,
    // 76 and 80, PCs 795, 820, 910). A KO (+0x75a0, 0x40e83e) enters the
    // lose action 59 first: it deletes objects 7–9 and clears variables 6, 8
    // and 14, then jumps to KO Normal (PC 591), or with global 0 at 10 to
    // make hikari (63, PC 590; enterPending).
    const roll =
      f.branch !== f.copy &&
      f.branch &&
      (f.copy ??
        rolls(f.who)[f.action] ??
        (f.action === 'down' ? twin(f.who, LOSE + 1) : null));
    const rolled = roll ? script(roll, f.who).events : [];
    const entry = f.entered
      ? []
      : [
          ...(f.action === 'down' || f.action === 'koAgain'
            ? script(twin(f.who, LOSE), f.who).events
            : []),
          ...rolled
            .slice(
              0,
              rolled.findIndex(
                (e) =>
                  e.op === 'random' ||
                  (e.op === 'test' &&
                    sourceKey(e.action, e.offset) === f.branch),
              ),
            )
            .filter((e) => (POSE_EVENTS as readonly string[]).includes(e.op)),
        ];
    const events = [...entry, ...(pose.events ?? [])];
    f.entered = pose;
    if (f.action === 'script') return;
    const flinches = (CHARACTERS[f.who] as FighterData).hitImpact?.flinches;
    for (const event of events) {
      if (event.op === 'sound' && flinches && event.index === flinches[0]) {
        // Voice only the first, seventh and thirteenth pulses. All impact
        // effects still play, and a launch can always take the voice channel.
        const rapid = f.rapidHits;
        if (rapid && rapid !== 1 && rapid !== 7 && rapid !== 13) continue;
        const alternate = rapid
          ? rapid === 7
          : f.contactsTaken > 0 && f.contactsTaken % 2 === 0;
        this.sounds.push({
          owner: index,
          index: flinches[alternate ? 1 : 0],
          // Use the mixer's existing priority for calls during a flurry.
          ...(rapid ? { voice: true } : {}),
        });
      } else this.runEvent(f, index, event);
    }
  }

  step(
    player: Input = {},
    opponent?: Input,
    packReady: (who: Who) => boolean = () => true,
  ) {
    // Authored (HPA-767): the first tick seals cheat installation — the
    // snapshot must be in place before the battle runs, so a late first
    // call cannot seat or reset anyone mid-battle.
    this.cheatsInstalled = true;
    // Authored (HPA-771): each step starts with an empty facts buffer, even
    // one that returns on a finished result — the scene drained the last
    // tick's at once.
    this.facts = [];
    if (this.resultReady) return;
    this.sounds = [];
    if (this.enemyTicks && !--this.enemyTicks) this.enemy = -1;
    // The story HUD (0x40a36e) takes the only other player with life.
    // Authored (HPA-972): of the natives — a living summon keeps a lone
    // native opponent's mark from lapsing back onto it.
    if (this.battle) {
      const alive = this.natives.flatMap((f, i) => (i && f.hp ? [i] : []));
      if (alive.length === 1) this.enemy = alive[0];
    }
    // 0x412271: before its script each tick, frozen or not, an object with
    // an afterimage slot counts down and, past zero, samples its position,
    // facing and display.
    for (const actor of [...this.fighters, ...this.effects]) {
      const { trail } = actor;
      if (!trail || --trail.counter >= 0) continue;
      trail.counter = trail.spec.interval;
      trail.samples.push({
        x: actor.x,
        y: actor.y,
        facing: actor.facing,
        pose:
          'clip' in actor
            ? animationFrame(actor.clip, actor.age, actor.who)
            : armourPose(actor, fighterPose(actor)),
      });
      if (trail.samples.length > trail.spec.count) trail.samples.shift();
    }
    // The HUD face (action 70, bucket 20) also runs first: in EX mode it
    // counts its cycle from the tick after the variable is set.
    for (const f of this.fighters) f.face = exMode(f) ? f.face + 1 : -1;
    // Action 43 runs in bucket 15, before the fighters' scripts (0x50): while
    // variable 14 is 100 it shows its panel opaque a tick at a time (PCs
    // 428–433); once it isn't, PC 434 sets it to 0 and the panel shows five
    // ticks at 50% (PC 436).
    for (const { black, variables, who } of this.fighters) {
      const index = darkening(styleOf(who));
      if (black.left > 1) black.left--;
      else if (variables[index] === 100)
        Object.assign(black, { shown: 'opaque', left: 1 });
      else if (black.shown === 'opaque') {
        variables[index] = 0;
        Object.assign(black, { shown: 'half', left: 5 });
      } else Object.assign(black, { shown: 'none', left: 1 });
    }
    const arrivals = this.streamsReinforcements
      ? new Set(
          dueStreamedEntries(this)
            .filter(({ f }) => packReady(f.who))
            .map(({ i }) => i),
        )
      : undefined;
    this.run(player, opponent, packReady, arrivals);
    this.fighters.forEach((f, index) => this.enter(f, index));
    // The tick ends counting the faders down (0x404d97); each draw then
    // writes a running one over the colour of its player's objects (kinds 0,
    // 1 and 5, 0x40e42c), not the hit count's KGT ones.
    this.fighters.forEach((f, owner) => {
      const { fader } = f;
      // Type 3 blends at draw time (scene.ts).
      if (!fader?.left || !--fader.left || fader.type > 2) return;
      const blend = faderColor(fader);
      for (const actor of [
        f,
        ...this.effects.filter((e) => e.owner === owner && e.who !== 'kgt'),
      ])
        actor.color = { ...actor.color, ...blend };
    });
    // Objects run by priority each tick (0x404d4c). KGT action 58, the stage
    // layout, counts global 6 down (PCs 366–371) at 0x65 (0x406890's callers),
    // after the fighters (0x50) and their axes and missiles (op 0x04 flag 1,
    // one in front), so it moves after they have read it.
    if (this.freeze > 0) this.freeze--;
    if (
      this.winner &&
      !this.matchOver &&
      this.endingTicks >= this.roundEnd + NEXT_ROUND_TICKS
    )
      this.nextRound();
    this.settleStreamedCorpses();
    this.releaseDownedHolds();
  }

  private taken() {
    return [
      ...this.layers,
      ...this.effects,
      ...this.freeing,
      ...this.kgt.map(({ e }) => e),
    ];
  }

  // A KGT object spawning, which holds a slot for `life` more steps (a
  // stand-in, whose clip nothing reads).
  /** @internal */
  hold(z: number, life = Infinity) {
    const e = newEffect({ clip: 0, who: this.stage, z });
    e.index = firstFree(this.taken());
    this.kgt.push({ e, until: this.roundTicks + 1 + life });
  }

  private delete(e: Effect) {
    if (this.freeing.includes(e)) return;
    if (e.stage) this.layers = this.layers.filter((layer) => layer !== e);
    else this.effects = this.effects.filter((other) => other !== e);
    this.freeing.push(e);
  }

  // Authored (HPA-1009): the move memory cuts an object (rules/marks.ts).
  private cut(e: Effect) {
    cutObject(this.fighters[e.owner], e, this.effects, (o) => this.delete(o));
  }

  private stepObjects(objects: Effect[]) {
    for (const e of objects) {
      if (this.freeing.includes(e)) {
        this.freeing = this.freeing.filter((other) => other !== e);
        continue;
      }
      if (!e.stage && !this.effects.includes(e)) continue;
      if (e.counter) {
        this.stepCount(e);
        continue;
      }
      // 0x4124fb: past its handler and stop, one following an object whose
      // slot is deleted (state 1) is deleted too, its step still running:
      // ERUS's 335 + 43 goes with its 338. One meeting the slot freed (its
      // parent deleted by another's spawn, and stepping between the two)
      // keeps to it, and follows whatever takes the slot (spawnObject).
      const orphan =
        !e.stage &&
        e.pending === undefined &&
        !e.hitStop &&
        this.freeing.some((other) => other === e.follow?.parent);
      this.stepObject(e);
      // A script that runs out reaches the next action's op 0x00, which
      // deletes an object (0x41273c, 0x413bc6), its slot free for a spawn
      // from its next turn; 0x4124c9 also culls one that leaves the world unless it
      // follows a parent. Op 0x05 deletes a stage object too (0x412617), as
      // Sakura Night's petals (2–5) end; one holding a display stays.
      // A KGT object (+0x15a 2) skips the bounds too, and the hit count's run
      // out into deletion (flag 0x20, 0x41279b; export_ui).
      // Authored (HPA-1010): an afterimage's body waits out a step it has
      // still to enter, holding its last display.
      const running =
        e.age < animationDuration(e.clip, e.who) ||
        (e.stage ? script(e.clip, e.who).end !== 'delete' : loops(e)) ||
        (e.echo?.body === e && echoWaits(e.echo));
      if ((e.stage || e.who === 'kgt') && !running) this.delete(e);
      else if (
        !e.stage &&
        e.who !== 'kgt' &&
        (orphan ||
          !(
            running &&
            (e.follow !== null ||
              inWorld(
                e.screen ? { x: e.x, y: e.y - 920 * 1.5 } : e,
                e.screen ? 1280 : this.stageWidth,
              ))
          ))
      )
        this.delete(e);
    }
  }

  // 0x40ab10: the hit count's first step spawns HIT and the count's digits,
  // ones first, `width` apart leftward, as KGT objects at 0x65 (0x406890) in
  // the world (+0x28 bit 0x40000000). It lives 200 steps, or one past the
  // victim's count passing its own, then frees its slot at its next (type 1,
  // 0x4069a0).
  private stepCount(e: Effect) {
    const counter = e.counter!;
    if (!counter.steps) {
      const { label, digits, width } = ui.combo;
      const show = (action: number, x: number) =>
        this.take(
          newEffect({
            clip: action,
            who: 'kgt',
            age: -1,
            x,
            y: e.y,
            z: 0x65,
            glyphOf: counter,
          }),
        );
      show(label, e.x);
      for (let n = counter.count, x = e.x; n; n = Math.trunc(n / 10)) {
        show(digits[n % 10], x);
        x -= width * 1.5;
      }
    }
    if (counter.count < counter.victim.struck) counter.steps = 1000;
    if (++counter.steps > 200) this.delete(e);
  }

  private stepObject(e: Effect) {
    // Authored (HPA-1267): an object bound to its owner's move ends with it
    // (rules/bound.ts), a freeze that holds it from its first step too.
    if (boundLost(e, this.fighters[e.owner])) return this.delete(e);
    // Authored (HPA-1360): an authored shot holds through a super's freeze
    // (rules/freeze.ts), a handler it queued kept until the freeze ends.
    if (freezeHold(this, e)) return;
    // Authored (HPA-1080): a called afterimage moves as the wake's rule says
    // and runs no script of its own (rules/wake.ts).
    if (e.dash) {
      if (!wakeDash(e)) this.delete(e);
      return;
    }
    // Authored (HPA-1010): an afterimage's body enters the next step it
    // recorded when its tick comes, with nothing of the last step's left on it.
    if (e.echo?.body === e) {
      const keys = echoTick(e.echo);
      for (const key of keys) {
        Object.assign(e, {
          box: null,
          boxes: [],
          responses: [],
          connected: false,
          vx: 0,
          vy: 0,
          ax: 0,
          gravity: 0,
          // As his own action change clears them (0x40e510): a step that sets
          // only a guard branch (JOIN, ROUND) must not take the hit branch
          // the step before it left.
          onHit: undefined,
          onGuard: undefined,
          onLand: undefined,
          pending: undefined,
        });
        this.branchTo(e, key);
      }
      if (keys.length) return;
    }
    // A queued handler comes first, stopped or not (0x412327): an action
    // change that drops its boxes and, for a fighter's objects (+0x15a 1,
    // 0x412c00–0x412c4c), every handler (0x40e510): Z-MEGA's *Fire ball 01
    // (202) that strikes falls on as ***ball hit (201), not into *Fire ball
    // 02 (203, slot 1).
    if (e.pending !== undefined) {
      const key = e.pending;
      Object.assign(e, {
        box: null,
        boxes: [],
        responses: [],
        pending: undefined,
        onLand: e.stage ? e.onLand : undefined,
        onClash: e.stage ? e.onClash : undefined,
        // It ends any call too (0x410d50), as landing does.
        resume: undefined,
      });
      this.branchTo(e, key);
      return;
    }
    // A stopped object skips its script step (0x412390), for good at -1.
    if (e.hitStop) {
      if (e.hitStop > 0) e.hitStop--;
      return;
    }
    // 0x41241c: an object falling to the floor (y 920) stops there, and
    // its landing handler (slot 1) enters its action, dropping its boxes.
    // A stage or KGT object skips this and the world bounds (0x4123cb).
    if (
      !e.stage &&
      e.who !== 'kgt' &&
      !e.screen &&
      !e.follow &&
      e.y >= 0 &&
      e.vy > 0
    ) {
      Object.assign(e, { y: 0, vx: 0, vy: 0, ax: 0, gravity: 0 });
      const land = e.onLand;
      if (land !== undefined) {
        Object.assign(e, {
          box: null,
          boxes: [],
          onLand: undefined,
          resume: undefined,
        });
        this.branchTo(e, land);
        return;
      }
    }
    // A script without displays never advances, so its events all fire at
    // its first step (anime beam 296 only spawns 297 and 299).
    if (++e.age === 0 || e.age < animationDuration(e.clip, e.who) || loops(e))
      this.fireEffect(e);
    // A script that runs out after a display runs its last records first
    // (0x4125ea): LIZARD's dragon up handen (247) spawns call bird (249,
    // PC 3409). One a check jumped into out of a call then returns into the
    // call, and a stage object restarts its first action (+0x34, 0x4127b7).
    else if (
      e.age === animationDuration(e.clip, e.who) &&
      !this.fireEffect(e) &&
      script(e.clip, e.who).end === 'end'
    ) {
      if (e.resume) this.resume(e);
      else if (e.stage) this.branchTo(e, e.stage.home);
    }
  }

  // The call's pass runs out where the check jumped out of it, running that
  // tick's events from there at once: MASA's #Fly Missile (260) waits out
  // the freeze in Skill6 (261, PC 3419), then flies on into its next pass.
  private resume(e: Effect) {
    const { clip, t, skip } = e.resume!;
    Object.assign(e, { clip, age: t, resume: undefined });
    rearm(e, clip, t);
    for (const next of eventsAt(clip, t, e.who).slice(skip))
      if (this.runEvent(e, e.owner, next)) break;
  }

  private run(
    player: Input,
    opponent: Input | undefined,
    packReady: (who: Who) => boolean,
    arrivals?: Set<number>,
  ) {
    // The camera object runs with the scripts, before motion (0x40ffc0), so
    // the walls use the positions from the end of the last tick. In the Vs.
    // modes it moves halfway to its aim each tick (0x40b022–0x40b080).
    const view = this.view();
    const aim = this.aim();
    // The Commander and his Story rivals step in from the stage walls.
    // Clamping that setup to the viewport makes them pass each other
    // behind the panels and salute with their backs to one another.
    stageWalls = Boolean(
      this.battle && (!(this.battle.letterings & 4) || this.commanderOpening),
    );
    // Authored (HPA-1236): while a seat plays its opening under the camera's
    // walls (the Vs. modes), the camera keeps to the middle 1280 of a wider
    // stage, so a VS round on Z Carrier Deck opens as a 1280 stage's does,
    // 320 to the right: the 2P's charge stops at the middle 1280's left end,
    // as it stops at a 1280 stage's.
    const shift =
      !stageWalls && this.fighters.some((f) => f.opening)
        ? middleShift(this.stageWidth)
        : 0;
    this.camera = clampCamera(
      this.battle
        ? this.storyCamera(view)
        : {
            x: Math.trunc((view.x + aim.x) / 2),
            y: Math.trunc((view.y + aim.y) / 2),
          },
      this.stageWidth - 2 * shift,
      shift,
    );
    cameraLeft = this.camera.x;
    // Every script step runs (0x404d4c), then the contact passes (0x40eb60,
    // 0x40f010), then the motion pass (0x40f910: travel, moveObjects). Each
    // step first checks landing (0x41241c, 0x411810) and the world bounds
    // (0x4124c9) on last tick's motion. The pass takes the objects alive at
    // the tick's start by priority (0x404d0b), the players' slots before any
    // object's within one, so an object a step or a contact spawns first
    // steps in the next tick's pass, and one a player's step moves keeps its
    // place; within a priority they go in slot order. A KGT object deleted
    // last tick (kgt) frees its slot at its turn.
    for (const { e, until } of this.kgt)
      if (until <= this.roundTicks) this.freeing.push(e);
    this.kgt = this.kgt.filter(({ until }) => until > this.roundTicks);
    const order = this.fighters
      .map((_, i) => i)
      .sort((a, b) => this.fighters[a].z - this.fighters[b].z || a - b);
    // The objects below a player's priority step before it.
    const below = order.map(() => [] as Effect[]);
    const objects: Effect[] = [];
    for (const e of [...this.layers, ...this.effects, ...this.freeing].sort(
      (a, b) => a.z - b.z || a.index - b.index,
    )) {
      const k = order.findIndex((i) => e.z < this.fighters[i].z);
      (k < 0 ? objects : below[k]).push(e);
    }
    // After a KO or time-out the round phase stays 1 (only a debug key sets
    // 2, 0x406231 and 0x408f38): fighters keep reading commands and
    // striking, and each takes its result's action once back in neutral
    // (0x410ff1). Only the timer stops, as only the fight state counts it
    // (0x408e50).
    if (this.winner) this.endingTicks++;
    // Round phase 0 (0x47004c) lasts until the fight lettering sets 1:
    // commands (0x410069), the CPU (0x41130c) and the timer wait, and the
    // fighters finish their intro and stand. The round controller, stepping
    // last, sets it at the fight tick's end, so the players' steps read it
    // from the tick after.
    this.roundTicks++;
    this.cpuDriven =
      !opponent &&
      !this.versus &&
      (this.mode !== 'practice' || this.practice.partner === 'cpu');
    if (this.calls && this.roundTicks <= this.fightTick) {
      this.inputs = this.fighters.map((_, i) =>
        i === 0 ? player : i === 1 ? (opponent ?? {}) : {},
      );
      this.cpuDriven = false;
      this.koStop = 0;
      for (const [k, i] of order.entries()) {
        const f = this.fighters[i];
        this.stepObjects(below[k]);
        if (!f.present) {
          arrive(this, f, i, packReady, arrivals);
          continue;
        }
        // The step enters a queued action whatever the phase (0x412327): the
        // source's SHIN-Z takes 1000 of his own life in his VS Start KO (PC
        // 505; the export drops it, HPA-1082), and his lose action runs before
        // FIGHT. Only the KO check waits for the fight state (0x408eda).
        if (f.pending || !['script', 'intro', 'idle'].includes(f.action)) {
          this.move(f, {}, {}, []);
          this.enter(f, i);
          continue;
        }
        if (f.hitStop > 0) {
          f.hitStop--;
          continue;
        }
        stepBar(f);
        f.shown = true;
        this.retarget(f);
        // A VS 開始時 steps as any script does, and runs out into idle.
        if (f.action === 'script') {
          f.age++;
          if (!this.land(f) && !this.moveScripted(f)) this.action(f, 'idle');
          continue;
        }
        // DoraEmon's Br. intro clip.
        if (f.action !== 'intro') continue;
        this.stepIntro(f);
      }
      // History keeps recording, so a button held through the intro must be
      // pressed again once control begins.
      this.inputs.forEach((input, i) => this.record(i, input));
      this.previous = this.inputs.map((input) => ({ ...input }));
      for (const f of this.fighters) if (f.present) this.pause(f, this.koStop);
      // KGT 13, which round setup spawns after the players at priority 0x65
      // (0x408ce9), steps after the objects below it: it clears global 15
      // (PC 69), the round over, and holds global 14 at 10 for its first 10
      // ticks (PCs 70, 78, 88, 97), so a 開始時 BR that tests it after the
      // first tick keeps its display (Ryuko's PC 323).
      // KGT 13 also spawns its opening's objects on its first step.
      this.stepObjects(objects.filter((e) => e.z < 0x65));
      if (this.roundTicks === 1) {
        [this.globals[15], this.globals[14]] = [0, 10];
        for (const { z, life } of openingObjects(this)) this.hold(z, life);
      }
      if (this.roundTicks === 11) this.globals[14] = 0;
      if (this.roundTicks === 2) this.spawnFaces();
      this.stepObjects(objects.filter((e) => e.z >= 0x65));
      // The round controller, last, spawns DRESS n (0x408d7c), then SHOW
      // TIME (0x408e03), whose wait of 0 runs out at once into the fight
      // state and round phase 1 (0x408e37, 0x408e41).
      const bits = this.battle?.letterings ?? 3;
      if (this.roundTicks === DRESS_TICK && bits & 1)
        this.hold(0x65, dressLife(this.round));
      if (this.roundTicks === this.fightTick && bits & 2)
        this.hold(0x65, FIGHT_LIFE);
      this.hitTest();
      return;
    }
    this.stepFlurries();
    if (!this.winner && !this.picking) {
      this.ticks++;
      // Authored (HPA-1356): SHUWA's clock runs, and beeps as it blinks red.
      this.fighters.forEach((f, owner) => {
        const beep = clockStep(this, f);
        if (beep !== undefined) this.sounds.push({ owner, index: beep });
        // Authored (HPA-1267): a charge it stuck falls off after 3 s, its
        // timed state runs down, and a fuse it lit burns down on its marks;
        // (HPA-1009) a burnt memory counts down to empty.
        chargeStep(f, this.effects, (e) => this.delete(e));
        timedStep(f);
        this.burnt(owner, memoryStep(f));
        echoStep(f, this.roundTicks);
        // Authored (HPA-1080): his waiting afterimages fade, but for a
        // super's freeze (rules/wake.ts).
        if (!this.freeze)
          wakeStep(
            f,
            this.fighters.slice(0, owner).some((o) => o.who === f.who),
          );
        this.blast(f, owner, fuseStep(f));
      });
      // Authored (HPA-972): round 1's first active tick grants 1P its
      // starting EN — one stock under the cap and no stored power — after
      // the intro's phase 0 has returned, which no-intro practice reaches
      // on its first step. Nested in the count's increment so a round
      // already picking its result — a pre-FIGHT KO like SHIN-Z's VS
      // start leaves `ticks` at 1 — cannot re-grant it under the
      // celebration. Unlimited EN below refills over it; later rounds
      // keep the native carryover.
      if (this.cheats.enabled && this.round === 1 && this.ticks === 1) {
        const one = this.fighters[0];
        one.stock = one.maxStock - 1;
        one.power = 0;
      }
    } else {
      // Authored (HPA-1267): a decided round lets go of every charge, timed
      // state and fuse.
      for (const f of this.fighters) {
        chargeStep(f, this.effects, (e) => this.delete(e), true);
        timedStep(f, true);
        fuseStep(f, true);
        memoryEnd(f);
        wakeEnd(f);
      }
      // Authored (HPA-1010): and of every afterimage, with the objects it spawned,
      // and (HPA-1080) every called one.
      for (const e of this.effects) if (e.echo || e.dash) this.delete(e);
    }
    // Authored (HPA-1008): his armour goes on and off with the drawing he
    // showed last (rules/armour.ts), through a decided round too: it comes
    // off over the KO or a win's pose, as it does in a fight.
    for (const f of this.fighters) if (f.present) armourStep(f, fighterPose);
    // Authored (HPA-767): Unlimited EN tops the 1P up to its effective cap
    // every active tick, before the tick's inputs — the source's pays and
    // deductions still run, so a spend within the tick stands until the
    // next one refills it.
    if (this.cheats.enabled && this.cheats.unlimitedEn) {
      const one = this.fighters[0];
      one.stock = one.maxStock;
      one.power = 0;
    }
    if (this.mode === 'practice') {
      for (const f of this.fighters)
        if (this.practice.maxStock && f.action === 'idle') {
          f.stock = f.maxStock;
          f.power = 0;
        }
      // Authored: just under the low-life line — the native 30%, or 1P's
      // HPA-972 Low HP line — as Ryuko's hidden super, Zoma's Shin Spark, G
      // Suneo's hh, Yo's HIDDEN, SIN's NOZAN and GON's Hidden en300 enter
      // their desperation forms only below it (op 0x11 at 153, 147, 150,
      // 144, 165 and 141 or more; the rest at it or below). Authored
      // (HPA-767): the mark scales with the effective maximum.
      if (this.practice.lowHealth) {
        const one = this.fighters[0];
        // A 0% line's mark is 0: the hold keeps 1 HP instead of writing a
        // negative, truthy life.
        one.hp = Math.min(one.hp, Math.max(1, this.lifeLineMark(one) - 1));
      }
    }
    // Authored (HPA-1010): a fighter due for his phase's move reads no input
    // (rules/phase.ts, phaseDue).
    const inputs = this.fighters.map((f, i) =>
      phaseDue(f)
        ? {}
        : i === 0
          ? player
          : i === 1
            ? (opponent ?? (this.versus ? {} : this.ai()))
            : {},
    );
    this.inputs = inputs;
    inputs.forEach((input, i) => this.record(i, input));
    this.koStop = 0;
    for (const [k, i] of order.entries()) {
      const f = this.fighters[i];
      this.stepObjects(below[k]);
      if (!f.present) {
        arrive(this, f, i, packReady, arrivals);
        continue;
      }
      // Authored (HPA-1010): a fighter due for his phase enters its move as
      // soon as he is able (rules/phase.ts), before a payback would be. One the
      // shock found in the air hangs there (its gravity is 0) and falls first;
      // and as the move begins, no hold of his opponent's move reaches him.
      if (!this.over && phaseHangs(f)) this.fall(f);
      if (phaseStep(f, f.target ?? undefined, this.over))
        for (const o of this.fighters) if (o.caught === f) o.caught = null;
      if (!this.over) {
        // Authored (HPA-1009): a riposte begun behind a walking guard raises it
        // again, on this tick's keys (rules/memory.ts).
        memoryWall(f, inputs[i]);
        // (HPA-1010) a full recall whose time is out ends in its payback, as
        // soon as he is able.
        memoryPayback(f, f.target ?? undefined);
      }
      this.move(f, inputs[i], this.previous[i], this.history[i]);
      this.enter(f, i);
      // Authored (HPA-1010): out of his phase's move, he is no longer safe
      // from this tick's blows (rules/phase.ts).
      phaseOut(f);
    }
    // Applied after both steps, so a double KO holds once; like op 0x1a's
    // other stop it skips a slot still waiting to enter (+0x2238, 0x4136ae).
    for (const f of this.fighters) if (f.present) this.pause(f, this.koStop);
    // The HUD faces, at 0x65 after KGT 13, spawn their objects on their
    // first step (spawnFaces), and KGT 14 the transition's.
    this.stepObjects(objects.filter((e) => e.z < 0x65));
    if (this.roundTicks === 2) this.spawnFaces();
    // 116, or VS multi's 120 and 121 (KGT PCs 103, 110–111).
    if (this.calls && this.winner && this.endingTicks === this.roundEnd + 1) {
      this.hold(0x7f);
      if (this.teams) this.hold(0x7f);
    }
    this.stepObjects(objects.filter((e) => e.z >= 0x65));
    // Each result lettering (KO 26, YOU WIN 28, YOU LOSE 29, DRAW 32, DOUBLE
    // KO 33), spawned as the round controller sees the result, sets global
    // 15 to 100 on its first step, at 0x65 (KGT PCs 171, 199, 225, 257,
    // 260): the round over, for which the KO downs skip their life check
    // (Ryuko's PC 645), each VS CHARGE stops clearing it (PCs 405, 413) and
    // some moves end (GIGI's DIVE, PC 3316).
    if (this.endingTicks === 1) this.globals[15] = 100;
    // The Vs. result states spawn 1P or 2P WIN (KGT 30, 31; 0x4094ad,
    // 0x409582), whose first step, at 0x65, sets global 8 or 9 to 1 (KGT PCs
    // 251, 254), for the TEAM VS winner's objects to carry its life.
    if (
      this.calls &&
      !this.battle &&
      this.endingTicks === WIN_TICK + 1 &&
      (this.winner === 'player' || this.winner === 'opponent')
    )
      this.globals[this.winner === 'player' ? 8 : 9] = 1;
    // The round controller (type 0xe, 0x4086a0) steps last, at priority
    // 0x7f: its fight state reads the lives after every step (0x408e90), so
    // a lose action that restores life on its first step (ALPHA's KO Boss,
    // PC 1037) is never seen at 0. A story's ends as the 1P is KO'd or any
    // player reaches 100 points (0x408eda). Authored: a brawl instead waits
    // for every hostile seat to have fallen, including waiting ones — a
    // revived boss still counting once it has been KO'd.
    // Seeing the end it sets state 300
    // (0x408ec7), which picks the result the tick after from the lives then,
    // by per mille (+0xdf09, 0x408f68) as lives differ, or a story's
    // (0x409062). The tick after that the result state credits the winner,
    // or both for a draw or double KO (0x40948a, 0x40955f, 0x409394,
    // 0x40966b), gives the players their results (+0xe007) and spawns its
    // lettering.
    const [one, two] = this.fighters;
    const enemies = brawlEnemies(this);
    // A hostile that has fallen counts for the brawl even after it rises:
    // ZAKU and PAC-HELO get back up about 5 s after a KO (global 4 = 70,
    // ZAKU also 50), so all-dead-at-once barely happens in those brawls.
    // knockOut marks the fall at the KO; this catches lives emptied without
    // it.
    for (const f of this.fighters) f.downed ||= !f.hp;
    const over = this.battle
      ? !one.hp ||
        (enemies
          ? brawlBeaten(this)
          : this.natives.some((f) => f.points >= 100))
      : !one.hp || !two.hp;
    if (this.picking?.winner) {
      this.winner = this.picking.winner;
      this.picking = null;
      if (this.winner !== 'opponent') this.wins[0]++;
      if (this.winner !== 'player') this.wins[1]++;
      // Authored (HPA-771): the 1P's round win is a fact, committed before
      // any reseat; perfect is the round's own damage mark, not the HP the
      // lettering reads.
      if (this.winner === 'player')
        this.facts.push({ type: 'round-won', perfect: !this.tookDamage });
      this.hold(0x65, resultLife(this));
    } else if (this.picking) {
      if (this.battle) this.picking.winner = this.storyResult();
      else {
        const [a, b] = [perMille(one), perMille(two)];
        this.picking.winner = a === b ? 'draw' : a > b ? 'player' : 'opponent';
      }
    } else if (
      !this.winner &&
      // A connected HEAVEN PIERCER deals its damage at the floor. Score
      // time-up after that landing, without delaying a KO or a missed grab.
      (over || (this.seconds === 0 && !this.fighters.some(piercerPending)))
    )
      this.picking = { winner: null };
    // It spawns the result states' letterings that hold a display: 1P or 2P
    // WIN, PERFECT, and KGT 14.
    if (this.calls && this.winner) {
      const won = !this.battle && this.winner !== 'draw';
      const perfect = this.roundEnd === roundEndTick(this.winner, true);
      if (won && this.endingTicks === WIN_TICK) this.hold(0x65);
      if (won && perfect && this.endingTicks === PERFECT_TICK) this.hold(0x65);
      if (this.endingTicks === this.roundEnd) this.hold(0x65);
    }
    this.previous = inputs.map((input) => ({ ...input }));
    this.hitTest();
  }

  private spark(f: Fighter, effect: number, at: Spawner) {
    // 0x40f567: a box with damage spawns its response's effect action (word
    // 2 of the entry) through 0x406570 at the contact, facing the striker,
    // in no slot at priority 0x5d (0x40f5d3; flags 4 | 2).
    if (effect)
      this.spawnObject(at, this.fighters.indexOf(f), {
        flags: 6,
        action: effect,
        offset: 0,
        x: 0,
        y: 0,
        slot: 0,
        z: 0x5d,
      });
  }

  private showCount(
    f: Fighter,
    target: Fighter,
    centre: { x: number; y: number },
  ) {
    // 0x40f81e: past the victim's first, a hit that takes life spawns its
    // hit count (object type 7) at the struck body box's centre, at 0x5e.
    // It has no display, so the draw and the hit test pass it (age −1).
    if (target.struck > 1)
      this.take(
        newEffect({
          clip: 0,
          who: 'kgt',
          age: -1,
          ...centre,
          z: 0x5e,
          counter: {
            count: target.struck,
            victim: target,
            steps: 0,
            striker: f.who,
          },
        }),
      );
  }

  // Resolve the remaining strikes during recoil. Global 6 alone holds
  // shots, but only a freeze that stops the victim holds a confirmed hit.
  private stepFlurries(settle?: Fighter) {
    if (!this.flurries.length) return;
    // The round compares life on the tick after time-up or a KO. Pay
    // confirmed contacts before that comparison, including both sides of
    // a trade, without giving either fighter another tick to attack.
    const finish = !!settle || this.picking?.winner === null;
    this.flurries = this.flurries.filter((burst) => {
      const { f, target, facing, remaining } = burst;
      if (settle && target !== settle) return true;
      if (!target.present || !target.hp) return false;
      // Only the contact that started the phase may finish through it.
      if (phaseSafe(target) && !burst.triggeredPhase) return false;
      if (!finish) {
        if (this.freeze && target.hitStop > 0) return true;
        if (--burst.delay) return true;
      }
      burst.delay = burst.beat;
      do {
        const loss = Math.ceil(burst.damage / burst.remaining);
        burst.damage -= loss;
        burst.remaining--;
        f.damage += this.applyLoss(target, loss, { remaining: burst.damage });
        burst.triggeredPhase = phaseSafe(target);
        f.hits++;
        target.struck++;
      } while (finish && burst.remaining && target.hp);
      if (!target.hp) {
        target.hitStop = 0;
        this.knockOut(target, f);
      }
      const [dx, dy] = OFFSETS[remaining - 1];
      const x = target.x + burst.x;
      const y = target.y + burst.y;
      const last = !burst.remaining || !target.hp;
      // Use the light axe spark between contacts to keep launches legible.
      this.spark(f, 274, { x: x + facing * dx, y: y + dy, facing });
      if (last || burst.beat === SHOT_BEAT) this.showCount(f, target, { x, y });
      return !last;
    });
  }

  // The main loop calls the hit test (0x40ffc0) after each tick's script
  // pass, whatever the round phase (0x404d8b): only the players' commands
  // and CPU read it. Before FIGHT, RARIO's 開始時 object (34) finds the
  // marker (39, 41) of ZENKA's or ALPHA's 開始時 yowai, its hit handler (35)
  // setting his variable 15 to 100, and in a Br. intro Ryuko and REAR, among
  // others, push apart from tick 250.
  private hitTest() {
    // Authored (HPA-1360): an authored shot that stepped before this tick's
    // freeze started holds through the passes too (rules/freeze.ts).
    for (const e of this.effects) freezeCatch(this, e);
    this.clashBoxes();
    // The hit test meets the fighters and objects where last tick's motion
    // left them. Contacts are collected before any applies, so same-tick
    // attacks can trade.
    // Authored (B.R. CHAOS multi-catch): a source that grabs meets one fighter,
    // the nearest along the floor, guarding or free, and a move that has caught
    // one meets only him until it ends, but for the splash of its objects; the
    // contacts dropped meet nothing (rules/grab.ts).
    const contacts = oneGrab(
      [
        ...this.fighters.flatMap((f, i) =>
          f.action === 'script' ? this.boxContact(f, i) : [],
        ),
        ...this.effects.flatMap((e) => this.boxContact(e, e.owner)),
      ],
      ({ source, target }) => Math.abs(target.x - this.origin(source).x),
    );
    const objectHits = this.objectHits();
    // 0x40f2c2–0x40f355 at each contact, strikers in slot order (the players,
    // then the objects; the other player before any object): a player's own
    // box joins it to what it met and that one's owner to it (+0xdef9), and
    // brings it 1 in front of its plane's priority, and a player struck goes
    // 1 behind it.
    const meet = (striker: Fighter | Effect, victim: Fighter | Effect) => {
      // A 1P's box, its objects' too, marks the player it met (0x40f2e6).
      const by =
        'clip' in striker ? striker.owner : this.fighters.indexOf(striker);
      if (by === 0 && !('clip' in victim)) {
        const at = this.fighters.indexOf(victim);
        // Authored (HPA-972): the mark a 1P's box leaves names a native
        // seat — striking a summon never steals the story HUD's target.
        if (at < this.nativeCount) [this.enemy, this.enemyTicks] = [at, 1000];
      }
      if (!('clip' in victim)) victim.z = FIGHTER_Z - 1;
      if ('clip' in striker) return;
      striker.z = FIGHTER_Z + 1;
      const owner = 'clip' in victim ? this.fighters[victim.owner] : victim;
      [striker.caught, owner.caught] = [victim, striker];
    };
    for (const f of this.fighters) {
      for (const c of contacts) if (c.source === f) meet(f, c.target);
      for (const [striker, met] of objectHits) if (striker === f) meet(f, met);
    }
    for (const c of contacts) if (c.source !== c.f) meet(c.source, c.target);
    // The contact passes apply before the motion pass (0x40ffdc–0x40ffe6). A
    // box with damage clears both stop counters (0x40f692, 0x40f754: the
    // base stops at 0x43a299/0x43a29a are 0), so the victim and striker move
    // this tick, and the push and walls read the life, facing and reaction
    // bits a contact sets. It queues the victim's reaction (+0x38, 0x40f541),
    // which its next step enters (enterPending), so no stop that reaction
    // adds holds this motion pass.
    // Authored (HPA-1010): the contacts a fighter the first of them made safe
    // refuses, which land nothing and take no handler either.
    const refused = new Set<(typeof contacts)[number]>();
    // The splashes of a grabbing move on bystanders, which leave the object
    // and the grabber as they are for the victim: the box stays unspent, no hit
    // handler or stop comes of them, and no cancel opens.
    const splashes = new Set<(typeof contacts)[number]>();
    for (const contact of contacts) {
      const {
        f,
        target,
        box,
        taken,
        damaging,
        effect,
        hitStop,
        attackerStop,
        reaction,
        timeline,
        facing,
        x,
        y,
        centre,
        blocked,
        walled,
        source,
        bonus,
        own,
        error,
      } = contact;
      // Authored (HPA-1010): a second hit on the tick of the one that began his
      // phase finds him safe already.
      if (phaseSafe(target)) {
        refused.add(contact);
        continue;
      }
      const counter = overshadow(target, source, contact.grabs, box.damage);
      if (counter) {
        source.connected = true;
        refused.add(contact);
        this.queueKey(target, counter);
        continue;
      }
      const met = 'clip' in source ? source.met : undefined;
      met?.push(target);
      if ('clip' in source && ofGrab(source, f) && target !== f.grabbed) {
        splashes.add(contact);
        (source.splashed ??= []).push(target);
      } else if (!met) source.connected = true;
      // Authored (HPA-1009): a learned move that reaches a free fighter is
      // caught, cut or turned aside: it meets nothing and does nothing, and any
      // other clean opener is noted (rules/memory.ts).
      // Authored (HPA-1010): an afterimage's blow is none a move memory knows,
      // and opens no cancel for the fighter (rules/echo.ts). Nor (HPA-1080) does
      // a called one's (rules/wake.ts), which, carrying no command entry, a
      // memory never knows either.
      const echoed = 'clip' in source && (source.echo || source.dash);
      // A splash he turns aside stays for the victim it is meant for.
      const cut = (e: Effect) => {
        if (!splashes.has(contact)) this.cut(e);
      };
      if (!error && !echoed && memoryMeets(this, contact, cut)) continue;
      // 0x40f384 raises the striker's player's armed counter before the
      // response is read, its objects' contacts too.
      if (f.contact && !echoed && !splashes.has(contact)) f.contact = 2;
      if (error) continue;
      // PIN 5's five grenades are one cast: at most two hit one fighter.
      if (
        'clip' in source &&
        source.clip === 18081 &&
        source.cast !== undefined
      ) {
        const key = `${source.owner}:${source.cast}:${this.fighters.indexOf(target)}`;
        const hits = this.pinBlasts.get(key) ?? 0;
        if (hits >= 2) continue;
        this.pinBlasts.set(key, hits + 1);
      }
      if (!reaction && !timeline) {
        // Authored (HPA-1357): a giant keeps facing where he faces, and so
        // does a walking guard (HPA-1009).
        if (!formHolds(target) && !walled)
          target.facing = facing === 1 ? -1 : 1;
        continue;
      }
      const body = source === f;
      // Authored (B.R. CHAOS multi-catch): the first fighter a grab of his body
      // catches is the move's victim, the only one it meets from then on
      // (rules/grab.ts). An object's grab links no hold of the owner's
      // (`meet`), so it names none.
      if (body && contact.grab) f.grabbed ??= target;
      if (damaging && !splashes.has(contact)) source.hitStop = 0;
      // Authored (HPA-1357): a super's hit ends a giant's form before it
      // lands, so he takes it as himself (rules/giant.ts).
      formHit(target, source);
      const strength = outgoingDamage(
        this,
        f,
        target,
        (blocked ? novaChip(source) : undefined) ??
          boxDamage(box, taken, blocked, f.who, target.contactsTaken),
      );
      // Reduce once against the life left after earlier confirmed hits.
      // Keep their timing unless this contact would KO the victim.
      let projectedHp = target.hp;
      for (const burst of this.flurries)
        if (burst.target === target) projectedHp -= burst.damage;
      const total = this.reducedLoss(target, strength, 1, projectedHp);
      if (projectedHp > 0 && projectedHp < target.hp && total >= projectedHp)
        this.stepFlurries(target);
      // An already lethal contact goes straight to the KO action, skipping
      // the power and stop that a normal hit reaction would grant.
      const times =
        total && total < target.hp && !blocked && !formHolds(target)
          ? strikes(f, source)
          : 1;
      const first = Math.ceil(total / times);
      const loss = this.applyLoss(target, first, { remaining: total - first });
      const beat = times > 1 ? strikeBeat(source) : 0;
      if (beat) {
        this.flurries.push({
          f,
          target,
          facing,
          x: x - target.x,
          y: y - target.y,
          delay: beat,
          beat,
          remaining: times - 1,
          damage: total - loss,
          triggeredPhase: phaseSafe(target),
        });
      }

      // Authored (HPA-1357): a giant that stands takes the damage and the
      // hit's spark, and no reaction: no stop, count, reeling or turn. So
      // does a fighter whose walking guard holds (HPA-1009).
      const stands = (formHolds(target) || walled) && target.hp > 0;
      // He takes no reaction, so his own stop (his blow's) stays.
      if (damaging && !stands) target.hitStop = 0;
      if (!blocked && strength && !stands) {
        target.struck++;
        target.contactsTaken++;
      }
      f.damage += loss;
      if (!blocked) f.hits++;
      const stop = splashes.has(contact) ? 0 : attackerStop;
      // A loss that empties life, a chip's too (0x40e7c0), queues the lose
      // action instead (0x40e84b), so the reaction's records never run: no
      // op 0x15 power, no op 0x1a stops. The last box to reach the victim
      // sets its reaction, so DST's two missiles stop it once — outside a
      // B.R. route (authored, HPA-1251): there a KO'd fighter's KO stands,
      // and a later zero-loss box must not queue a reaction over the
      // pending KO and raise a 0-HP zombie. A KO'd
      // victim KOs again, scoring again, but a box without damage takes
      // nothing and so doesn't (0x40f689, 0x40f747).
      if (loss && target.hp === 0) this.knockOut(target);
      else if (stands) this.standStruck(target, reaction, own, stop, bonus);
      else if (!(this.br && target.hp === 0)) {
        // Authored (HPA-1080): his own timeline is a script as the leap's are.
        target.vault = null;
        if (timeline) this.queueKey(target, timeline);
        else this.queue(target, reaction!, hitStop, stop, bonus, own);
      }
      if (!blocked && !stands && f.who === 'saiba')
        wingHit(this, f, source, target);
      // A mushroom's own life can empty a giant at the hit (standStruck): he
      // falls as a KO does, turned to the striker.
      if (!stands || target.hp === 0) {
        target.reaction = blocked
          ? target.reaction | 0xc
          : (target.reaction & ~4) | 8;
        // 0x40f8a4 records a fighter striking with its own box, 0x40f8ac an
        // object following its parent; other objects leave the striker as is.
        if (body || ('clip' in source && source.follow))
          [target.striker, target.struckBy] = [body ? 'body' : 'object', f];
        target.facing = facing === 1 ? -1 : 1;
      }
      this.spark(f, effect, {
        x,
        y,
        facing,
        originBranch:
          'clip' in source ? source.clip : (source.branch ?? undefined),
        impact: effect,
        spark: { kind: box.kind, blocked },
      });
      // Count each spaced projectile impact. Short flurries share one label.
      if (!blocked && strength && (!beat || beat === SHOT_BEAT))
        this.showCount(f, target, centre);
    }
    // 0x40f36a: a player's box meeting an object's body queues its hit
    // handler at the contact, over whatever is queued, a reaction or KO an
    // earlier player's box queued among them; only a later striker's (a
    // later player's or any object's) replaces it. On a B.R. route a KO'd
    // striker's pending KO stands instead (authored, HPA-1251).
    for (const [striker] of objectHits) {
      if ('clip' in striker || !striker.onHit) continue;
      const i = this.fighters.indexOf(striker);
      const later = contacts.some(
        (c) =>
          c.target === striker &&
          !c.error &&
          (c.reaction || c.timeline) &&
          ('clip' in c.source || this.fighters.indexOf(c.f) > i),
      );
      if (!later && !(this.br && striker.hp === 0))
        this.queueKey(striker, striker.onHit);
    }
    // 0x40fce9: overlapping op 0x19 boxes of kind bit 0 push both fighters
    // apart by a quarter of the overlap (<< 14 in 16.16), boxes walked from
    // slot 19 down, in whole source pixels (x >> 16). Only the airborne one
    // (above the floor, 0x40fec9) moves when the other is grounded, and a
    // KO'd fighter (life +0xdf05 is 0) pushes no one. Held and hidden poses
    // set no such box, and hit stop doesn't stop the push.
    // 0x40f910 walks the players in slot order: each moves and settles, then
    // pushes against every later one's boxes, which haven't moved yet, so its
    // own share stays unclamped until its next move. Allies push too.
    const pixel = (v: number) => Math.floor(v / 1.5);
    this.fighters.forEach((a, i) => {
      if (!a.present) return;
      this.travel(a);
      if (!a.shown || a.bare) return;
      for (const boxA of pushboxes(shown(a), a.age, a.who)) {
        const ax = pixel(a.x) + a.facing * boxA.x;
        const ay = pixel(a.y) + boxA.y;
        for (const b of this.fighters
          .slice(i + 1)
          .filter((b) => b.shown && !b.bare))
          for (const boxB of pushboxes(shown(b), b.age, b.who)) {
            const bx = pixel(b.x) + b.facing * boxB.x;
            const by = pixel(b.y) + boxB.y;
            const overlap = boxA.w + boxB.w - Math.abs(ax - bx);
            if (overlap <= 0 || Math.abs(ay - by) >= boxA.h + boxB.h) continue;
            const push = ((ax > bx ? 1 : -1) * overlap * 1.5) / 4;
            // Authored (HPA-1267): a planted fighter is rooted, so the other
            // takes the whole push (rules/stun.ts).
            if (b.hp > 0 && (a.y < 0 || b.y >= 0) && !rooted(a))
              a.x += rooted(b) ? 2 * push : push;
            if (a.hp > 0 && (b.y < 0 || a.y >= 0) && !rooted(b))
              b.x -= rooted(a) ? 2 * push : push;
          }
      }
    });
    const floored = this.moveObjects();
    // Op 0x02 slots 2 and 3: a script's own box queues its guard handler at
    // the contact (0x40f6f1), its hit handler after the motion pass only for
    // a striker with nothing queued (0x40fffd), so a reaction takes an
    // interrupted aerial drill whatever the fighters' order. An own box
    // landing unguarded marks its player (+0xdf2d) and the one it struck
    // (+0xdf31, 0x40f863–0x40f87d), and the hit handler also waits for the
    // player it met to be struck and to have landed none (0x410023): FENG's
    // Evil IORI P3 (252) finds Ryuko without damage as her punch 1 lands,
    // so it stays out of its hit branch (179).
    // ponytail: the guard handler waits for nothing queued too. The engine's
    // overwrites a reaction an earlier striker queued, but a striker guarded
    // while struck would need a box in a guard reaction or the free state,
    // which no fighter's records hold.
    const landed = contacts.filter(
      (c) => c.source === c.f && !c.blocked && !c.error && !refused.has(c),
    );
    // Authored (HPA-1010): whom each fighter's own boxes landed on unguarded,
    // for the `daze` of the hit handler queued below, which it enters at once.
    for (const f of this.fighters)
      f.reached = landed.filter((c) => c.f === f).map((c) => c.target);
    for (const contact of contacts) {
      const { f, blocked, source, error } = contact;
      if (error || refused.has(contact)) continue;
      if ('clip' in source && !splashes.has(contact))
        this.handle(source, blocked);
      const handler = blocked ? f.onGuard : f.onHit;
      const met = this.met(f);
      if (
        source === f &&
        f.action === 'script' &&
        !f.pending &&
        handler &&
        (blocked ||
          (landed.some((c) => c.target === met) &&
            !landed.some((c) => c.f === met)))
      ) {
        this.queueKey(f, handler);
        // Authored (B.R. CHAOS multi-catch): a hit handler that holds names
        // whom it met the move's victim now, though its hold may come many
        // ticks later (CHUNG's 283 at 51), so no other contact links another
        // in the meantime (rules/grab.ts).
        if (!blocked && met && opensHold(handler, f.who)) f.grabbed ??= met;
      }
    }
    for (const [striker] of objectHits) {
      striker.connected = true;
      if ('clip' in striker) this.handle(striker, false);
    }
    this.holdVictims();
    // Authored (HPA-1050): now that the contact loops have queued each
    // crossing shot's hit or guard handler, the shots still without one
    // are deleted; one whose handler was queued stays and plays it next
    // tick as any shot does (rules/wind.ts).
    for (const e of floored) if (e.pending === undefined) this.delete(e);
  }
}
