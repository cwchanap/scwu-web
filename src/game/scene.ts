import Phaser from 'phaser';
import { fitSaibaHead } from './saibaSprite';
import { drawSaibaExpression } from './saibaExpression';
import { commanderCard, drawCommanderCard } from './commanderCutIn';
import {
  deltaAccent,
  deltaCountShift,
  fadeVoltekka,
  deltaImages,
  inCrashFlight,
  skyBreakPose,
} from './deltaEffects';
import { BattleMix, type VoiceFocus } from './battleMix';
import { HeavenPiercer, piercerSink } from './heavenPiercer';
import {
  loadSkillEffects,
  SkillEffects,
  SKILL_SHEET,
  olderCount,
} from './skillEffects';
import { FormOverlay, isGridSheet } from './formOverlay';
import { ASSET_BASE as BASE } from './assetBase';
import {
  ART_SCALE,
  AUTHORED,
  CHARACTERS,
  lifeOf,
  STAGES,
  swapsOf,
} from './characters';
import type { Container, Stage, Who } from './characters';
import { homeStageOf } from './authored';
import { DEFAULT_CHEATS } from './cheats';
import type { CheatOptions } from './cheats';
import {
  MODE_SELECT_SIGN_KEYS,
  MODE_SELECT_SIGNS,
  selectAssets,
} from './packs';
import { PackFile } from './packLoader';
import ui from './generated/ui.json';
import selectData from './generated/select.json';
import t2 from './generated/t2.json';
import {
  battlePalettes,
  CharacterSelect,
  Continue,
  ModeSelect,
  StoryDemo,
  TEAM_DEMO,
  Title,
  TITLE,
} from './select';
import type { Demo, SelectObject } from './select';
import { hasModeSelect, isGeneratedRoute, routeLife, Story } from './story';
import type { Battle, Next, Route } from './story';
import { seatsOf } from './matchSeats';
import type { Seat } from './matchSeats';
import { canonicalRoute } from '../achievements/rules';
import type { AchievementFact } from '../achievements/rules';
import {
  createHud,
  depthOf,
  HUD_ORDER,
  letteringSounds,
  screenDepth,
} from './hud';
import { placement } from './standing';
import {
  DEFAULT_BINDINGS,
  boundKey,
  exCaps,
  InputStream,
  mergeInput,
  RawPadTracker,
} from './input';
import type { Binding, RawPadEdge } from './input';
import {
  aura,
  colorSwap,
  dashPose,
  drawnPose,
  glow,
  NAME_TICKS,
  names,
  overlay,
  STARS_RISE,
  stars,
  timedHidden,
  wakeImages,
  wakeStreak,
  sunk,
} from './rules';
import {
  GENERATED_PALETTE_BASE,
  generatedColor,
  shuwaSuitSeams,
} from './palettes';
import {
  animationFrame,
  BLACK,
  exported,
  isBlank,
  NORMAL_COLOR,
  script,
} from './animations';
import { hitReaction } from './hitReactions';
import { armourPose } from './rules/armour';
import type { Color, ObjectKey, Pose } from './animations';
import {
  afterimageColor,
  drawnColor,
  FIGHTER_Z,
  fighterPlacement,
  fighterPose,
} from './matchActors';
import { FixedClock, GROUND, HEIGHT, stepShake, WIDTH } from './matchWorld';
import { Match } from './match';
import type {
  Control,
  Effect,
  Fighter,
  Input,
  Mode,
  PracticeOptions,
  ShakeAxis,
} from './matchTypes';

type SoundTrack =
  | Phaser.Sound.WebAudioSound
  | Phaser.Sound.HTML5AudioSound
  | Phaser.Sound.NoAudioSound;

// The shout, the opponent's reaction and several hits can all play together.
const mix = { line: 1, reaction: 0.8, effect: 0.35, music: 0.25 };
const voicedFighters = new Set<string>();
const flinches = new Set<string>();
const soundKinds = new Map<string, 'line' | 'reaction' | 'effect'>();
// A fighter's own sounds a spec's `volumes` lowers (HPA-1011), by key.
const soundVolumes = new Map<string, number>();
for (const [who, fighter] of Object.entries(AUTHORED)) {
  for (const [index, volume] of Object.entries(fighter.soundVolumes ?? {}))
    soundVolumes.set(`${who}-sound-${index}`, volume);
  for (const index of fighter.hitImpact?.flinches ?? [])
    flinches.add(`${who}-sound-${index}`);
  const voiced = Object.keys(fighter.voiceSounds ?? {}).length;
  // One whose events mark his lines is voiced too (HPA-1081, 5-TIMES): no sound
  // of his is a line by its number, so none takes a kind here.
  if (voiced || ('markedLines' in fighter && fighter.markedLines))
    voicedFighters.add(who);
  if (!voiced) continue;
  for (const { index } of fighter.sounds) {
    soundKinds.set(
      `${who}-sound-${index}`,
      fighter.voiceSounds?.[index] ?? 'effect',
    );
  }
}

// A playback an event marked a line (HPA-1081) is cached on its own, under
// this mark, so the same sound played unmarked keeps its own level.
const MARKED = ':line';
const kindOf = (id: string, key: string) =>
  id.endsWith(MARKED) ? 'line' : soundKinds.get(key);
// The sound a cached voice's id names, past its owner.
const soundOf = (id: string) => id.split(':')[1];
// These two authored fighters keep their KO at the donor's slot 16.
const knockoutCry = (key: string) =>
  key === 'saiba-sound-16' || key === 'delta-sound-16';

declare const __SCWU_E2E__: boolean;

// A lookahead gets three wire attempts total, with 60- then 120-frame
// gaps; after that it stays parked and becomes fatal if the fight needs it.
const LOOKAHEAD_FAILURES = 3;

export interface GameStatus {
  ready: boolean;
  paused: boolean;
  hp: [number, number];
  life: [number, number];
  seconds: number;
  action: string;
  // Authored (HPA-771): the round's fight phase is live — FIGHT shown (or no
  // intro), no result yet. App exposes it in the sr-only Match health region.
  roundActive: boolean;
  winner: Match['winner'];
  matchWinner: Match['winner'];
  error: string;
  // On the title or the character select screen, and the pair it last chose.
  selecting: boolean;
  fighters: [Who, Who];
  // The stage the Menu shows: its choice, or the home stage of the fighter a
  // select screen's pick seated (authored, HPA-1011). A story battle plays the
  // stage of its step and this does not name it, so the Menu's choice stays
  // the Menu's.
  stage: Stage;
  // In a story battle.
  story: boolean;
  // The running — or still loading — match's mode: TEAM VS's is always
  // Vs. CPU.
  mode: Mode;
  // Authored (HPA-1219): a local VS — the 2P seat is joined in and the
  // running (or loading) match seats a human opposite the 1P. Off the
  // match it carries the select session's join. The Menu reads it for its
  // Vs. 2P placeholder and to disable the practice-only options.
  versus: boolean;
  // The scene's music toggle.
  music: boolean;
  // Whether any battle of the run — this match, or the story route so
  // far — began with cheats on (authored, HPA-767; HPA-771 reads it).
  cheated: boolean;
  // Authored (HPA-1220): the native pads' ids by slot — null disconnected or
  // non-standard, '' connected with no name given.
  padIds: readonly [string | null, string | null];
  // Authored (HPA-1082): a select screen's cursor under 1P's controls, the
  // touch pad's too, rests on a two-form cell, so the pad offers EX.
  formFlip?: boolean;
  // Authored (HPA-770): the live CHAOS battle's remaining enemies — the
  // same derived count the canvas ENEMIES LEFT tag shows. Undefined off
  // the route and whenever the match it belongs to is not the live one:
  // a screen sits over it or a newer match is loading.
  enemiesRemaining?: number;
  // Authored (HPA-1223): the screen up, or the battle when none is. The
  // new fields are optional so App's pre-boot literal needs none of them.
  screen?:
    | 'title'
    | 'character select'
    | 'mode select'
    | 'route select'
    | 'story demo'
    | 'continue'
    | 'battle';
  // The mode-select sign under the arrow, on those screens only.
  choice?: 'story' | 'br' | Route;
  // A load in flight, independent of the screen still visible during it.
  loading?: boolean;
  // The live match's seat rows, absent while a screen, a screen load or a
  // superseding match hides the battle.
  seats?: Seat[];
  // The reinforcement hold (seatWait), with the seats it belongs to.
  seatWait?: boolean;
  // Authored (HPA-771): this report's clean achievement facts, delivered
  // once and never stored or replayed; absent when it carries none.
  achievementEvents?: AchievementFact[];
}
const DEMOS = { select: selectData, t2 };
// Select demo (CHAR SELECT, `select.json`) action 13: once KGT's decided
// cursor adds 5 to global 7 (`0x407a94`) while global 3 remains <= 40
// (story mode, unlike VS single's 50), it plays the title-logo transition
// panels (images 35..41) that close out the screen.
const SELECT_EXIT_OVERLAY_ACTION = 13;
// A story's demos, loaded as they play.
type StoryDemoData = Demo & {
  images: { index: number; width: number; height: number; filename: string }[];
  sounds: { index: number; filename: string; seconds: number }[];
};
const STORY_DEMOS = import.meta.glob<StoryDemoData>(
  './generated/demos/*.json',
  { import: 'default' },
);
// Authored: a story demo's sounds of five seconds or more are its tracks,
// which play only with Music ticked, as the stages' and the title's do.
const TRACK_SECONDS = 5;
// Objects draw by priority, then slot (hud.ts `depthOf`): the slots below
// `setup`, round setup's stage objects, before the HUD, later ones after it.
// The depth carries the slot, as a reused sprite keeps a stale place in
// Phaser's list.
const objectDepth = (e: Effect, setup: number) =>
  depthOf(e.z, e.index < setup ? 8 + e.index : HUD_ORDER + e.index);
const still = (): ShakeAxis => ({
  type: 0,
  amplitude: 0,
  frames: 0,
  offset: 0,
  left: 0,
});
// Authored: each match seeds its CPU afresh.
const randomSeed = () => Math.floor(Math.random() * 2 ** 32);

// A summon awaiting its fighter pack (HPA-972): the token a later load's
// file-completion handler compares against, the match it must still be, and the
// promise App's dialog awaits.
interface SummonRequest {
  who: Who;
  side: -1 | 1;
  match: Match;
  resolve: () => void;
  reject: (error: unknown) => void;
  cancelWait?: () => void;
  // The per-request shutdown hook, so settling — success, cancel or a
  // replaced request — removes it instead of letting one per summon
  // accumulate on the scene until shutdown.
  shutdown: () => void;
}

const sourceKey = (action: number, offset = 0): ObjectKey =>
  offset ? `${action}+${offset}` : action;

// A charge sensor is releasable only while every path it can take stays in
// its own blank action family: a sound, spawn or branch anywhere else still
// needs the owner's pack. Cycles are the sensor's ordinary wait loops.
const blankCharge = (
  key: ObjectKey,
  who: Who,
  charge: number,
  seen = new Set<ObjectKey>(),
): boolean => {
  if (
    !(key === charge || String(key).startsWith(`${charge}+`)) ||
    !exported(key, who)
  )
    return false;
  if (seen.has(key)) return true;
  seen.add(key);
  const { frames, events, end, next, offset = 0 } = script(key, who);
  return (
    frames.every((frame) => isBlank(frame, who)) &&
    events.every(
      (e) =>
        e.op === 'global' ||
        (e.op === 'test' &&
          blankCharge(sourceKey(e.action, e.offset), who, charge, seen)),
    ) &&
    (end !== 'jump' ||
      (next !== null &&
        blankCharge(sourceKey(next, offset), who, charge, seen)))
  );
};

// Black and OP super Charge (e.g. Kiki's 42 and 38) outlive their owner.
// Release only loops that stay blank or branch to an invisible VS CHARGE
// sensor (37, 37+6). ZAKU's Black can still show its panel (55 -> 55+4).
const blankOpeningLoop = (effect: Effect, fighter: Fighter) => {
  const { who } = fighter;
  if (
    effect.who !== who ||
    effect.pending !== undefined ||
    effect.trail ||
    effect.resume ||
    effect.mark ||
    effect.onHit !== undefined ||
    effect.onGuard !== undefined ||
    effect.onLand !== undefined ||
    effect.onClash !== undefined ||
    effect.onSet !== undefined ||
    effect.onClose !== undefined
  )
    return false;
  const { start, charge } = CHARACTERS[who];
  const { clip } = effect;
  if (
    effect.follow?.parent === fighter &&
    (clip === charge || String(clip).startsWith(`${charge}+`))
  )
    return blankCharge(clip, who, charge);
  if (!exported(start, who)) return false;
  const opening = script(start, who).events.some(
    (e) => e.op === 'spawn' && !e.offset && e.action === clip,
  );
  if (!opening) return false;
  const { end, frames, loop, events, loopEvent } = script(clip, who);
  return (
    end === 'loop' &&
    loop >= 0 &&
    loop === frames.length - 1 &&
    effect.age >= frames[loop].t &&
    isBlank(frames[loop], who) &&
    events
      .slice(loopEvent)
      .every(
        (e) =>
          e.op === 'global' ||
          (e.op === 'test' &&
            blankCharge(sourceKey(e.action, e.offset), who, charge)),
      )
  );
};

export class TrainingScene extends Phaser.Scene {
  private fighter: Who = 'ryuko';
  private opponent: Who = 'zoma';
  // Whether the select screen chose the pair: its Vs. CPU battles take the
  // VS paths (global 3 at 50), as VS single's do. VS multi's teams, whose
  // first members are the pair, with the palettes their seats took.
  private chosen = false;
  private teams: { who: Who; palette: number }[][] | null = null;
  private stage: Stage = 'court';
  // Authored (HPA-1011): the home stage of a fighter the select screen's pick
  // seated (DELTA's Space Night), 1P's before 2P's. The match that pick starts
  // plays on it, and so do its restarts; the Menu's `stage` is left as it was
  // and plays again once the pair, or the stage, is changed, or a story or
  // B.R. run starts (its battles play their own stages).
  private home?: Stage;
  // HPA-1223: the run seed from `?seed=`, or undefined to draw afresh at
  // each seed draw. The constructor sets it and builds the boot match
  // (then practice and idle, in that order) — a field initializer here
  // would run before the constructor argument is stored.
  private readonly seed?: number;
  match: Match;
  // Kept across resets and mode changes; only free practice reads them.
  private practice: PracticeOptions;
  // The Cheats menu's pending settings (authored, HPA-767): begin seats
  // them as the next battle's one snapshot, so a live battle never sees a
  // change — only the next battle does.
  private pendingCheats: CheatOptions = { ...DEFAULT_CHEATS };
  // Whether any battle of the current run began with cheats on: a
  // non-story match resets it at its begin, a story route when it is
  // picked — nothing else, so a finished route keeps its mark through the
  // title and demos for HPA-771 to read there.
  private runCheated = false;
  paused = false;
  // The menu dialog's own hold on the game: App sets and clears it rather
  // than toggling the pause state, so a screen's or a reset's unpause can't
  // let a tick through while it is open.
  private modal = false;
  // The pause the match was under when the dialog opened, held while it is
  // so a reset inside it — or one still loading as it closes — restores it
  // rather than dropping it. A screen opening clears it with the pause.
  private pausedBefore = false;
  private clock = new FixedClock();
  // HPA-1219/HPA-1220: the live bindings and each player's stream over
  // them — 1P's keyboard, touch and assigned pad, 2P's keyboard and pad.
  // The scene owns their listeners, polling and boundaries; input.ts owns
  // the mappings and each player's counted-press history.
  private bindings: readonly [Binding, Binding];
  private inputs: InputStream[];
  // HPA-1220: every physical pad edge and the pad metadata, tracked over
  // the native slots independent of assignment.
  private readonly rawPads = new RawPadTracker();
  private padIds: readonly [string | null, string | null] = [null, null];
  private reportedPadIds: readonly [string | null, string | null] = [
    null,
    null,
  ];
  private sprites: Phaser.GameObjects.Image[] = [];
  private shadows: Phaser.GameObjects.Ellipse[] = [];
  private blacks: Phaser.GameObjects.Image[] = [];
  private corpseSprites: Phaser.GameObjects.Image[] = [];
  private corpseShadows: Phaser.GameObjects.Ellipse[] = [];
  private corpseTextures: (string | null | undefined)[] = [];
  private corpseSerial = 0;
  private effectSprites: Phaser.GameObjects.Image[] = [];
  private flashSprites: Phaser.GameObjects.Image[] = [];
  // A fighter's aura behind him and a dazed one's stars over his head
  // (HPA-1010, rules/phase.ts, rules/stun.ts).
  private auraSprites: Phaser.GameObjects.Image[] = [];
  private starSprites: Phaser.GameObjects.Image[] = [];
  // How far each fighter's drawing sank this frame (rules/stun.ts), so
  // what draws over him (his armour's flash) sinks with him.
  private sinks: number[] = [];
  private skillEffects = new SkillEffects(this);
  private formOverlay = new FormOverlay(this);
  // Each player's EX key and button, as the select's form chip caps them.
  private exCaps: ReturnType<typeof exCaps>[];
  private piercer = new HeavenPiercer(this);
  private layerSprites: Phaser.GameObjects.Image[] = [];
  private trailSprites: Phaser.GameObjects.Image[] = [];
  private streakSprites: Phaser.GameObjects.Image[] = [];
  // A story's life bars (lifeBars) and their digits.
  private bars?: Phaser.GameObjects.Graphics;
  private digitSprites: Phaser.GameObjects.Image[] = [];
  // The arena bars' pooled Damage cut labels (authored, HPA-1251).
  private cutTexts: Phaser.GameObjects.Text[] = [];
  // The names a fighter's moves flash on the stage (authored, HPA-1010).
  private nameTexts: Phaser.GameObjects.Text[] = [];
  // Op 0x0e's shake, stepped once per drawn frame like the source's draw
  // loop, and the drawn-frame count whose parity flips it.
  private shake: Record<'x' | 'y', ShakeAxis> = { x: still(), y: still() };
  private quake: Match['quake'] = { x: null, y: null };
  private frame = 0;
  private idle: ReturnType<Match['idleVM']>[];
  // Whether each fighter's idle program ran on the last unfrozen step.
  private idling = [true, true];
  private seatLoad?: { whos: Set<Who> };
  private lookaheadFailures = new Map<
    Who,
    { count: number; retryAt: number }
  >();
  private readonly packReady = (who: Who) => this.players.has(who);
  private ready = false;
  private error = '';
  private lastStatus = '';
  private updateHud?: ReturnType<typeof createHud>;
  // 0x403430 stops and rewinds every buffer of a sound before playing it
  // (0x415f00), so each player's copy of a sound restarts rather than
  // overlapping itself; different sounds mix.
  private voices = new Map<string, Phaser.Sound.BaseSound>();
  private battleMix?: BattleMix;
  private lastLine = new Map<number, string>();
  // The stage's music: the last track or jingle its scripts cued since they
  // last stopped every sound (export_stage). Authored: it plays only with
  // Music ticked, on by default, and loads on first use.
  private music = true;
  private cue?: { index: number; filename: string; loop: boolean };
  private track?: SoundTrack;
  private musicWait?: () => void;
  // The title, which the game opens on, then the select screen, or story
  // mode's demos and continue screen.
  private select:
    Title | CharacterSelect | StoryDemo | Continue | ModeSelect | null =
    new Title();
  // The mode select's dimmer over its finished select (authored, HPA-765).
  private dimmer?: Phaser.GameObjects.Rectangle;
  // Story mode: the story running (story.ts), its 1P's palette, and the
  // 1P's life and the rounds it lost or drew as its last battle ended, which
  // the runner's jumps read; and whether a demo or stage is loading.
  private story: Story | null = null;
  // The seats' palettes a story keeps from battle to battle (+0xe00b).
  private storyHeld: number[] = [];
  private storyLife = 0;
  private storyLost = 0;
  // Authored (HPA-771): whether the last finished story battle was won —
  // the ending demos and a Continue's retry keep it until the next battle
  // or a new story.
  private routeWon = false;
  // Op 0x1f's globals (0x4456b0), which every screen and the matches they
  // start share, as the engine keeps one set for the session.
  private globals = Array<number>(64).fill(0);
  private loading = false;
  // A seated fighter's pack was missing, so fixed ticks were gated (authored,
  // HPA-770). Cleared when the art lands; a press made while it was set must
  // not fire on the first resumed tick.
  private seatWait = false;
  // The players whose images and sounds are all in, and the match whenReady
  // last loaded for.
  private players = new Set<Who>();
  // A lookahead can arrive during a live fight. Keep its sources together
  // and let Phaser create only the textures the renderer actually asks for.
  private readonly streamedImages = new Map<
    Container,
    Map<string, HTMLImageElement>
  >();
  // Non-select audio dropped with settled CHAOS fighters but kept while an
  // already-started voice needs it. Swept once every such voice finishes.
  private retiredSounds = new Set<string>();
  private adoptPlayer(who: Who) {
    this.players.add(who);
    this.lookaheadFailures.delete(who);
    const prefix = `${who}-sound-`;
    for (const key of this.retiredSounds)
      if (key.startsWith(prefix)) this.retiredSounds.delete(key);
  }
  private wanted?: Match;
  private matchWait?: () => void;
  private screenWait?: () => void;
  // The demo load last asked for (openDemo): a screen opening, a match
  // start or a newer request supersedes it — `wanted`'s twin for screens.
  private demoRequest?: object;
  // The load request started by ModeSelect's route confirmation, so Escape
  // cancels only the route's own in-flight load, restoring the previous
  // run's cheated mark if no new run began.
  private routeLoad?: object;
  private cheatedBeforeRoute?: boolean;
  // The summon in flight (HPA-972): its own request token, the match it
  // joined and the promise a Menu dialog awaits. Any dialog close, screen
  // opening, match replacement or scene shutdown drops it before it can
  // spawn.
  private summonRequest?: SummonRequest;
  // Summon packs still loading, tracked apart from the active request:
  // a close cancels the request but leaves the pack in flight, and its
  // late loaderror must still fail alone instead of poisoning the live
  // scene. An entry settles when its pack completes or errors.
  private summonLoads = new Map<Who, SummonRequest>();
  // The tracks the loaded demos cue, by sound key.
  private demoTracks = new Set<string>();
  private selectSprites: Phaser.GameObjects.Image[] = [];
  private readonly selectDrawList: SelectObject[] = [];
  // The palette each player's objects draw with, from the select's buttons.
  private palettes = [0, 0];
  // HPA-1219: the 2P seat's join of the current VS single, mirrored from the
  // select screen. It survives R, the fighter/stage changes and the
  // post-match return to the select; the title and story/TEAM VS entry end
  // it (openTitle, openStorySelect, openTeamSelect).
  private joined = false;
  // The title's or the select screen's track.
  private selectTrack?: Phaser.Sound.BaseSound;

  constructor(
    private onStatus: (status: GameStatus) => void,
    // HPA-1220: raw pad edge batches — Start/View outside the modal, every
    // batch inside it (App forwards those to the Menu).
    private onMenu?: (edges: readonly RawPadEdge[]) => void,
    bindings: readonly [Binding, Binding] = DEFAULT_BINDINGS,
    // HPA-1223: App's parsed `?seed=` (runSeed.ts); undefined draws afresh.
    seed?: number,
  ) {
    super('training');
    this.bindings = bindings;
    this.inputs = bindings.map((binding) => new InputStream(binding));
    this.exCaps = bindings.map(exCaps);
    this.seed = seed;
    this.match = new Match(
      'practice',
      false,
      seed ?? randomSeed(),
      [this.fighter, this.opponent],
      this.stage,
    );
    this.practice = { ...this.match.practice };
    this.idle = this.match.fighters.map((f, i) => this.match.idleVM(f, i));
  }

  preload() {
    loadSkillEffects(this.load);
    this.loadStage(this.stage);
    // The boot pack: the UI, the title and select screens' art and sounds, and
    // each fighter's select-screen images.
    this.load.addFile(
      new PackFile(this.load, 'boot', () => this.textures.exists('text')),
    );
    this.load.on(
      Phaser.Loader.Events.FILE_COMPLETE,
      (key: string, type: string) => {
        if (type !== 'pack') return;
        const who = (Object.keys(CHARACTERS) as Who[]).find(
          (fighter) => key === `fighter-${fighter}`,
        );
        if (!who || !this.residentPack(who)) return;
        this.adoptPlayer(who);
        const needed = (match: Match) =>
          match.packFighters.some((f) => f.who === who) ||
          match.lookahead.includes(who) ||
          (match.teams?.flat().includes(who) ?? false);
        if (
          !needed(this.match) &&
          !(this.wanted && needed(this.wanted)) &&
          !this.summonLoads.has(who)
        )
          this.unloadPlayers(
            new Set([...this.players].filter((p) => p !== who)),
          );
      },
    );
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      // The original fighter sprites remain available without the accents.
      if (file.key === SKILL_SHEET) return;
      // A summon's own pack failing fails the summon alone (HPA-972): the
      // match stays intact and the dialog reports it. A pack's key names
      // it (fighter-<who>) and so does every art key inside it
      // (<who>-<image>), and it stays owned until it settles — even after
      // its dialog close cancelled the request, so a late failure cannot
      // poison the scene. Any other load — a stage, a fighter a match
      // seats — still fails the scene.
      // A failed pack still needed by the active or incoming match fails
      // the scene. Ignore stale requests after a scene transition.
      const fighter = (Object.keys(CHARACTERS) as Who[]).find(
        (who) =>
          file.key === `fighter-${who}` || file.key.startsWith(`${who}-`),
      );
      const evaluating =
        this.wanted && this.wanted !== this.match
          ? this.wanted
          : !this.select && !this.demoRequest
            ? this.match
            : undefined;
      const required =
        fighter !== undefined &&
        evaluating !== undefined &&
        evaluating.packFighters.some((f) => f.who === fighter);
      const who = [...this.summonLoads.keys()].find(
        (loading) =>
          file.key === `fighter-${loading}` ||
          file.key.startsWith(`${loading}-`),
      );
      if (who) {
        // The request may no longer be live — a close cancelled it — but
        // its await still settles here, with the pack's real fate. A pack
        // emits this error exactly once, so the summon settling never
        // returns on its own: a pack the seated or incoming match also
        // needs fails the scene below in the same breath (HPA-770).
        const request = this.summonLoads.get(who)!;
        this.summonLoads.delete(who);
        request.cancelWait?.();
        this.settleSummon(request);
        request.reject(
          new Error(`Could not load ${who}. The match is unchanged.`),
        );
      }
      if (fighter && !required) {
        if (
          evaluating === this.match &&
          this.match.streamsReinforcements &&
          this.match.lookahead.includes(fighter)
        ) {
          const failure = this.lookaheadFailures.get(fighter) ?? {
            count: 0,
            retryAt: 0,
          };
          failure.count++;
          failure.retryAt = this.frame + 60 * 2 ** (failure.count - 1);
          this.lookaheadFailures.set(fighter, failure);
        }
        return;
      }
      this.error = `Could not load ${file.key}. Run bun run assets, then reload.`;
      this.report();
    });
  }

  create() {
    if (this.error) return;
    // Phaser 4's roundPixels skips scaled objects by default; round the 1.5×
    // art too, as Phaser 3 did.
    this.events.on(
      Phaser.Scenes.Events.ADDED_TO_SCENE,
      (object: Phaser.GameObjects.GameObject) =>
        object.setVertexRoundMode('fullAuto'),
    );
    this.growFighters(this.match.fighters.length);
    this.updateHud = createHud(
      this,
      (key, color) => this.tint(key, color),
      (who, image) => this.imageKey(who, image),
    );
    this.game.canvas.tabIndex = 0;
    this.game.canvas.setAttribute(
      'aria-label',
      'Training arena keyboard controls',
    );
    this.ready = true;
    this.idle.forEach((vm) => vm.tick());
    window.addEventListener('keydown', this.keydown);
    window.addEventListener('keyup', this.keyup);
    window.addEventListener('blur', this.blur);
    document.addEventListener('visibilitychange', this.visibility);
    // Phaser's pointer input reports game pixels through Scale.FIT's
    // letterboxing in either orientation, so a canvas tap reads the mode
    // select's rectangles directly (authored, HPA-765).
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) =>
      this.tap(pointer.x, pointer.y),
    );
    this.events.once('shutdown', () => {
      this.matchWait?.();
      this.screenWait?.();
      this.musicWait?.();
      this.streamedImages.clear();
      this.sweepRetiredSounds(new Set(), true);
      this.clearCorpseTextures();
      window.removeEventListener('keydown', this.keydown);
      window.removeEventListener('keyup', this.keyup);
      window.removeEventListener('blur', this.blur);
      document.removeEventListener('visibilitychange', this.visibility);
      this.clearInput();
    });
    this.report();
  }

  private keydown = (e: KeyboardEvent) => {
    if (
      e.target instanceof HTMLElement &&
      (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) ||
        e.target.isContentEditable)
    )
      return;
    // A browser or OS shortcut keeps its key: Ctrl/Cmd/Alt with L or /
    // must neither be prevented nor become a 2P move.
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // HPA-1219: each player's keys feed its own stream; a code either one
    // binds is the arena's whether or not its other source is in play. A
    // focused DOM button keeps such a key for its own activation.
    if (
      boundKey(e.code, this.bindings) &&
      !(e.target instanceof HTMLButtonElement)
    ) {
      e.preventDefault();
      for (const input of this.inputs) input.key(e.code, true, e.repeat);
    }
    // Enter is the mode select's other confirm (authored, HPA-765) —
    // a canvas one: a focused DOM button keeps it for its own activation
    // (Menu, Resume), as the bound keys already allow, and an event
    // a handler already took isn't re-taken here.
    if (
      !e.repeat &&
      e.code === 'Enter' &&
      this.select instanceof ModeSelect &&
      !(e.target instanceof HTMLButtonElement) &&
      !e.defaultPrevented &&
      !this.loading &&
      !this.frozen()
    ) {
      e.preventDefault();
      this.inputs[0].press('punch');
    }
    if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) {
      e.preventDefault();
      if (e.code === 'Escape') this.escape();
      else this.togglePause();
    }
    if (!e.repeat && e.code === 'KeyR')
      if (this.select instanceof CharacterSelect)
        this.open(
          new CharacterSelect(
            undefined,
            this.select.story,
            this.select.team,
            // VS single alone keeps the 2P seat; story and TEAM VS never
            // joined one (HPA-1219).
            this.joined && !this.select.story && !this.select.team,
          ),
        );
      // A screen loading is one for R's purposes: returning to the title is
      // the only move left — a reset would replay the battle it just left.
      else if (this.select || this.demoRequest) this.openTitle();
      else this.reset(this.requestedMode());
  };
  // Esc's and View's screens and pause (authored; HPA-1219 extracted it
  // from keydown). Esc over a confirmed pick cancels the start it began
  // (HPA-765; HPA-858 lets a boss's STORY confirm on stage 0 too) and steps
  // back to the mode signs. On the route step it goes back to the mode pick,
  // and on the mode step to the story select, which remembers its cell. Esc
  // on a select screen goes back to the title; anywhere else it pauses.
  private escape() {
    if (this.select instanceof ModeSelect) {
      if (this.frozen()) {
        if (!this.modal) this.togglePause();
        return;
      }
      if (this.select.done) {
        this.select.back();
        if (
          this.routeLoad &&
          (this.wanted === this.routeLoad ||
            this.demoRequest === this.routeLoad)
        ) {
          this.wanted = undefined;
          this.matchWait?.();
          this.matchWait = undefined;
          this.screenWait?.();
          this.screenWait = undefined;
          this.demoRequest = undefined;
          this.loading = false;
          // The cancelled start is a boundary: a press queued beside it
          // (Esc after a keydown, or between pad polls) must not fire on
          // the menu's next tick.
          this.clearInput();
          if (this.cheatedBeforeRoute !== undefined)
            this.runCheated = this.cheatedBeforeRoute;
          // The restored selection and cleared loading publish at once,
          // cheat restoration or not (HPA-1223).
          this.report();
        }
        this.routeLoad = undefined;
        this.cheatedBeforeRoute = undefined;
      } else if (this.select.stage === 1) {
        if (!this.loading) {
          this.select.back();
        }
      } else if (!this.loading) {
        this.openStorySelect();
      }
      return;
    }
    if (this.select instanceof CharacterSelect) return this.openTitle();
    this.togglePause();
  }
  private keyup = (e: KeyboardEvent) => {
    for (const input of this.inputs) input.key(e.code, false);
  };
  private blur = () => {
    // A release can be lost outside the window: keyboard and touch down
    // state goes outright, while a pad is polled and stays neutralized.
    this.clearInput({ dropKeys: true });
    if (this.ready && !this.match.resultReady) {
      this.paused = true;
      this.sound.pauseAll();
      this.report();
    }
  };
  private visibility = () => {
    if (document.hidden) this.blur();
  };

  clearInput({ dropKeys = false }: { dropKeys?: boolean } = {}) {
    // A pad button can cross after the last frame poll but before this
    // boundary. Sampling it here lets the clear block it until release. This
    // is not a frame poll: a raw edge it finds stays queued for the next
    // one, which dispatches it with Start's usual priority (HPA-1220).
    try {
      this.samplePads();
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
      this.paused = true;
    }
    this.match.clearInput();
    for (const input of this.inputs) input.clear({ dropKeys });
    this.clock.reset();
    // A pause, Menu or focus clear does not end a seated-art wait: the pack
    // is still missing, so the wait (and its resume boundary) stands.
  }
  // App's touch buttons, into 1P's stream.
  control(control: Control, down: boolean) {
    this.inputs[0].touch(control, down);
  }
  // The tick's two words, each player's stream consumed exactly once per
  // 10 ms tick: its held sources plus its queued presses (input.ts).
  private readInputs(): [Input, Input] {
    return [this.inputs[0].read(), this.inputs[1].read()];
  }
  // Solo play's controls, both words ORed. Each stream spaces its own queued
  // presses a low tick apart; the OR adds no second queue, so the same
  // direction pressed on both in one tick is one high bit (0x414770's fresh
  // presses).
  private controls() {
    return new Set(Object.keys(mergeInput(...this.readInputs())) as Control[]);
  }
  // A denied gamepad Permissions-Policy (a cross-origin frame without
  // allow="gamepad") throws a SecurityError from getGamepads: both slots
  // read neutral and the frame still reaches keyboard and touch. Any other
  // fault is a bug, not a denial.
  private padSlots(): (Gamepad | null)[] {
    try {
      return globalThis.navigator?.getGamepads?.() ?? [];
    } catch (error) {
      if ((error as { name?: unknown } | null)?.name !== 'SecurityError')
        throw error;
      return [];
    }
  }
  private samplePads() {
    const pads = this.padSlots();
    const slots = [pads[0] ?? null, pads[1] ?? null] as const;
    // Gameplay follows each player's assigned native slot (None reads no
    // pad); the raw tracker then reads the same snapshots over slots 0–1
    // (HPA-1220).
    this.inputs.forEach((input, i) => {
      const slot = this.bindings[i].slot;
      input.pad(slot === 0 || slot === 1 ? slots[slot] : null);
    });
    this.rawPads.sample(slots);
    this.padIds = this.rawPads.ids;
  }
  // HPA-1219/HPA-1220: pad polling, at the top of every frame before the
  // scene's ready/error/loading guard. Gameplay is diffed before the raw
  // edges dispatch, so a Menu opened or closed by this sample has already
  // blocked an attack sampled beside it. While the game can't tick, a press
  // is dropped and its source stays neutral until released — but a pad is
  // still polled, so its release and any reconnect are tracked.
  private pollInput() {
    this.samplePads();
    // Slots whose device identity changed since the last reported tuple.
    // A boundary sample (clearInput on blur) may have reseeded a slot for a
    // replacement pad without reporting it — blur skips the report while
    // the match result stands — so this poll's report is the new device's
    // first word, and its fresh edges dispatch in this same batch, before
    // the Menu's identity-change cancellation (an $effect) has run. The
    // modal dispatch below drops a replaced slot's edges for this batch;
    // same-device edges pass.
    const replaced = [0, 1].filter(
      (slot) => this.padIds[slot] !== this.reportedPadIds[slot],
    );
    // Pad metadata reports the moment it differs from the last reported
    // tuple — even while loading or frozen, and even when a boundary sample
    // (clearInput) first saw it; report() remembers every tuple it actually
    // publishes (a boundary report included), so a later revert corrects.
    if (replaced.length) this.report();
    // The frame's suspended state before Start or View can change it: a View
    // that cancels a load must still drop the attack sampled beside it, and
    // one that opens the Menu relies on setModal's own clear.
    const suspended =
      this.seatWait ||
      !this.ready ||
      !!this.error ||
      this.loading ||
      this.frozen();
    const edges = this.rawPads.takeEdges();
    // The same gate as App's Menu button: a scene that never created or
    // already failed takes no system command. Outside the modal the scene
    // itself acts, Start first (HPA-1219): a Start that closes the Menu must
    // not let the same sample's View see it closed and escape the screen
    // behind it (a joined select would lose its join). Inside the modal
    // every batch goes to App/Menu as raw edges (HPA-1220).
    if (this.ready && !this.error) {
      if (!this.modal) {
        if (edges.some((edge) => edge.kind === 'button' && edge.button === 9))
          this.onMenu?.(edges);
        else if (
          edges.some((edge) => edge.kind === 'button' && edge.button === 8)
        )
          this.escape();
      } else if (edges.length) {
        const fresh = edges.filter((edge) => !replaced.includes(edge.slot));
        if (fresh.length) this.onMenu?.(fresh);
      }
    }
    if (suspended) for (const input of this.inputs) input.clear();
  }
  // A canvas tap in game pixels goes to the mode select's boards, which
  // take it as the same pick a button confirms (authored, HPA-765); a
  // frozen or loading scene steps nothing, so it ignores the tap as well.
  private tap(x: number, y: number) {
    if (this.frozen() || this.loading) return;
    if (this.select instanceof ModeSelect) this.select.tap(x, y);
  }
  togglePause() {
    if (!this.ready || (this.match.resultReady && !this.select)) return;
    this.paused = !this.paused;
    if (this.frozen()) this.sound.pauseAll();
    else this.sound.resumeAll();
    this.clearInput();
    this.report();
  }
  private frozen() {
    return this.paused || this.modal;
  }
  setModal(open: boolean) {
    if (this.modal === open) return;
    this.modal = open;
    // Closing cancels a summon still loading: the dialog that asked for it
    // is gone, so nothing may spawn into the match it left.
    if (!open) this.cancelSummon();
    // Opening holds the pause the match was under; closing puts it back,
    // keeping a pause taken while the dialog was up (a window blur).
    if (open) this.pausedBefore = this.paused;
    else {
      this.paused ||= this.pausedBefore;
      this.pausedBefore = false;
    }
    if (this.frozen()) this.sound.pauseAll();
    else this.sound.resumeAll();
    this.clearInput();
    // The boundary sample may have queued a between-frame edge: discard it
    // (levels retained), so it cannot act on the state just entered —
    // closing a newly opened Menu, or escaping a screen after a close.
    this.rawPads.discardEdges();
    this.report();
  }
  // HPA-1220: App's live rebinding, modal only. The streams rebind in
  // place so held and blocked sources — including a stick lingering in its
  // release hysteresis — stay blocked until released; a held key or pad then
  // needs its release and a fresh press. (A slot change is InputStream's
  // one reset: the new pad's held buttons seed instead of pressing.)
  setBindings(bindings: readonly [Binding, Binding]) {
    if (!this.modal)
      throw new Error('Bindings can only change while the Menu is open.');
    const previous = this.bindings;
    this.bindings = bindings;
    this.exCaps = bindings.map(exCaps);
    bindings.forEach((binding, i) => {
      this.inputs[i]!.rebind(binding);
      // A slot transfer hands the receiving stream a physical pad whose
      // stick the tracker has been following all along: seed its held
      // directions blocked, so a stick still inside its release band is
      // not re-read as a press at the press threshold. Held buttons seed
      // through rebind's reconnect instead.
      const slot = binding.slot;
      if ((slot === 0 || slot === 1) && previous[i].slot !== slot)
        this.inputs[i]!.seedStick(this.rawPads.heldStick(slot));
    });
  }
  // HPA-1220: one capture seal for App, modal only — a boundary clearInput
  // (sampling held levels) followed by discarding queued raw edges, so the
  // press that began a capture cannot replay when it ends. Reports like
  // setModal does, so a pad error latched by the boundary sample surfaces.
  sealMenuCapture() {
    if (!this.modal)
      throw new Error('Capture can only be sealed while the Menu is open.');
    this.clearInput();
    this.rawPads.discardEdges();
    this.report();
  }
  // Back to the character select screen, which opens afresh. Its 2P join
  // carries over from the match just left (HPA-1219).
  openSelect() {
    this.open(new CharacterSelect(undefined, false, null, this.joined));
  }
  // VS multi's, once its demo loads: TEAM VS never joins.
  private openTeamSelect() {
    this.joined = false;
    this.openDemo(
      TEAM_DEMO,
      (demo) => new CharacterSelect(undefined, false, demo),
    );
  }
  // Story mode's 1P-only select, which never joins either.
  private openStorySelect() {
    this.joined = false;
    this.open(new CharacterSelect(undefined, true));
  }
  private openTitle() {
    this.joined = false;
    this.open(new Title());
  }
  private open(screen: NonNullable<TrainingScene['select']>, overlay = false) {
    this.musicWait?.();
    this.musicWait = undefined;
    if (!overlay && this.select instanceof ModeSelect) this.unloadSigns();
    screen.globals = this.globals;
    this.select = screen;
    if (!overlay) {
      this.sound.stopAll();
      this.setBattleMix(false);
      this.selectTrack = undefined;
    }
    // Every screen transition clears, the ModeSelect overlay included: its
    // art and music stay the finished select's, but a queued tap from the
    // outgoing screen must not arm or confirm the new one.
    this.clearInput();
    // A screen leaves the match: no later tick will resume its wait.
    this.seatWait = false;
    // A screen opens unpaused — the dialog's held pause with it.
    this.paused = false;
    this.pausedBefore = false;
    // A match start still loading when the screen opens is obsolete, and a
    // demo load is too: its screen must not open over this one.
    this.wanted = undefined;
    this.matchWait?.();
    this.matchWait = undefined;
    this.screenWait?.();
    this.screenWait = undefined;
    this.demoRequest = undefined;
    this.routeLoad = undefined;
    this.cheatedBeforeRoute = undefined;
    this.cancelSummon();
    this.loading = false;
    // The canvas tag hides with the status as the screen covers the match.
    this.updateHud?.setEnemiesRemaining(this.liveEnemiesRemaining);
    this.report();
  }
  // A step of the title or the select screen with this tick's controls. The
  // VS single select reads both players' raw words (HPA-1219); every other
  // screen the solo OR. VS single on the title opens the select screen; once
  // both sides have chosen, the match starts with them.
  private stepSelect(input: Input, second: Input = {}) {
    const select = this.select!;
    select.step(
      select instanceof CharacterSelect ? input : mergeInput(input, second),
      second,
    );
    // The 2P join is the scene's session state: read it before a finished
    // screen starts its match, so the reset can see it (HPA-1219). It also
    // supersedes the TEAM VS roster the select opened over.
    if (select instanceof CharacterSelect) {
      this.joined = select.joined;
      if (this.joined) this.teams = null;
    }
    for (const { container, index } of select.sounds) {
      const key = `${container}-sound-${index}`;
      // Authored: the title's 126-second track (T2's sound 1), the select
      // screen's 57-second one (CHAR SELECT's) and a story demo's play only
      // with Music ticked, as the stages' do; ticking it later starts the
      // last one cued.
      if (
        ((container === 't2' || container === 'select') && index === 1) ||
        this.demoTracks.has(key)
      ) {
        this.selectTrack?.stop();
        this.selectTrack = this.sound.get(key) ?? this.sound.add(key);
        if (this.music) this.selectTrack.play();
      }
      // CHAR SELECT's sound 0, which its closing panels cue, is empty.
      else if (this.cache.audio.exists(key)) this.play(key);
    }
    if (!select.done) return;
    if (select instanceof Title)
      return select.done === 'story'
        ? this.openStorySelect()
        : select.done === 'multi'
          ? this.openTeamSelect()
          : this.openSelect();
    if (select instanceof StoryDemo)
      return this.runStory(this.story!.next(this.storyLife, this.storyLost));
    if (select instanceof Continue)
      return select.done === 'yes'
        ? this.runStory(this.story!.retry())
        : this.openTitle();
    // The mode select's pick (authored, HPA-765): a native sign route
    // enters as if the 1P struck its Chii sign — the skipped battle's life
    // left for its jumps — while the generated routes ('boss-br', HPA-858;
    // 'br-long', HPA-1251; 'br-chaos', HPA-770) are a fresh Story's own
    // run, whose first step is its opening loading screen (a demo) with no
    // Chii-sign jumps to feed. STORY starts plain. A fresh Story draws
    // the run seed for CHAOS and LONG (lineup and stage) and reuses it on
    // Continue.
    if (select instanceof ModeSelect) {
      const { who, done } = select;
      const cheated = this.runCheated;
      this.runCheated = false;
      this.routeWon = false;
      this.storyHeld = [...select.background.drawn];
      this.teams = null;
      this.home = undefined;
      this.routeLoad = undefined;
      this.cheatedBeforeRoute = undefined;
      this.story = new Story(
        who,
        isGeneratedRoute(done) ? done : null,
        this.seed,
      );
      if (done === 'story' || isGeneratedRoute(done)) {
        this.runStory(this.story.next());
      } else if (done) {
        [this.storyLife, this.storyLost] = [routeLife(who, done), 0];
        this.runStory(this.story.startOnRoute(done));
      }
      if (this.loading) {
        this.routeLoad = this.wanted ?? this.demoRequest;
        this.cheatedBeforeRoute = cheated;
      }
      return;
    }
    // The story's first step (0x4069b0), its counter reset by the title.
    if (select.story) {
      // A story the mode select opens for offers it first (authored,
      // HPA-765; HPA-858 adds the bosses): the finished select shows
      // underneath it once its sign pack is resident.
      if (hasModeSelect(select.done[0])) return this.openModeSelect(select);
      // A story route picked starts a fresh run for its cheated mark.
      this.runCheated = false;
      this.routeWon = false;
      this.story = new Story(select.done[0], null, this.seed);
      this.storyHeld = [...select.drawn];
      this.teams = null;
      this.home = undefined;
      return this.runStory(this.story.next());
    }
    [this.fighter, this.opponent] = select.done;
    // TEAM VS plays on the Menu's stage: the home stage is the VS single and
    // practice pick's.
    this.home = select.team
      ? undefined
      : (homeStageOf(this.fighter) ?? homeStageOf(this.opponent));
    this.chosen = true;
    this.teams = select.team ? select.teams : null;
    this.palettes = battlePalettes(select.palettes);
    // Authored: the pair plays in the mode the match it replaces was in —
    // a story battle's resolves to free practice inside reset, the session
    // having ended once a screen opened past it.
    this.reset(this.teams ? 'cpu' : this.requestedMode());
  }

  private modeSelectLoaded() {
    return MODE_SELECT_SIGN_KEYS.every((key) => this.textures.exists(key));
  }
  private openModeSelect(select: CharacterSelect) {
    this.matchWait?.();
    this.matchWait = undefined;
    this.wanted = undefined;
    this.screenWait?.();
    this.screenWait = undefined;
    if (this.modeSelectLoaded()) return this.open(new ModeSelect(select), true);
    const request = (this.demoRequest = {});
    this.loading = true;
    this.load.addFile(
      new PackFile(this.load, 'mode-select', () => this.modeSelectLoaded()),
    );
    this.screenWait = this.afterFiles(
      [{ type: 'pack', key: 'mode-select' }],
      () => {
        if (this.demoRequest !== request) return;
        this.screenWait = undefined;
        this.loading = false;
        if (this.error) return this.report();
        this.open(new ModeSelect(select), true);
      },
    );
    this.load.start();
  }

  private leaveScreen() {
    if (this.select instanceof ModeSelect) this.unloadSigns();
    this.select = null;
    this.selectTrack?.stop();
    this.dimmer?.setVisible(false);
    this.formOverlay.hide();
    for (const sprite of this.selectSprites) sprite.setVisible(false);
  }

  // The story runner's step (0x4069b0): a battle (object type 14), a demo
  // (16) or the title (12).
  private runStory(next: Next) {
    if (next.kind === 'title') {
      if (next.completed) this.finishRoute();
      return this.openTitle();
    }
    if (next.kind === 'demo')
      return this.openDemo(
        next.demo,
        (demo) => new StoryDemo(next.demo, demo, this.seed ?? randomSeed()),
      );
    this.startBattle(next.battle);
  }

  // HPA-771: the achievement facts a completed battle earns, for the scene
  // boundary to gate. A story battle's br-another route also credits every
  // downed native hostile DoraEmon — the ordinary lineups' and the bosses'
  // own hostile mirror alike.
  private completedFacts(match: Match): AchievementFact[] {
    if (!match.resultReady || match.matchWinner !== 'player') return [];
    if (!match.battle)
      return [{ type: 'match-won', mode: match.teams ? 'team' : 'cpu' }];
    const facts: AchievementFact[] = [{ type: 'battle-won' }];
    if (
      canonicalRoute(this.story?.route ?? null) === 'br-another' &&
      match.enemiesOfOne.some((f) => f.who === 'dora' && f.downed)
    )
      facts.push({ type: 'enemy-defeated', who: 'dora', route: 'br-another' });
    return facts;
  }

  // HPA-771: the one gate every fact passes at the scene boundary — a
  // practice outcome earns nothing, and a run or battle that ever began
  // with cheats (a summon included) emits none. Authored (HPA-1219): a
  // local human VS earns none either, perfect rounds included, as the wire
  // facts cannot tell it from a CPU win. Clean facts are reported at once;
  // the scene never keeps them. `match` is the one that produced them, so
  // a matchOver batch reads the completed match's own snapshot.
  private deliver(facts: AchievementFact[], match = this.match) {
    if (!facts.length) return;
    if (match.mode === 'practice') return;
    if (match.versus) return;
    if (this.runCheated || match.cheated) return;
    this.report(facts);
  }

  // HPA-771: a normal story end after a won battle, on the run's own sticky
  // cheat mark, before the title opens; a loss, a Continue's NO, an Escape
  // or an invalid end never reaches this.
  private finishRoute() {
    const story = this.story;
    if (!story || !this.routeWon) return;
    this.routeWon = false;
    this.deliver([
      { type: 'route-finished', who: story.who, route: story.route },
    ]);
  }

  // A story battle on its stage, once its images load. The active story
  // route marks the match B.R. (authored, HPA-858): either B.R. sign
  // route, or the bosses' generated B.R. ANOTHER.
  private startBattle(battle: Battle) {
    const match = Match.story(
      this.story!.who,
      battle,
      this.seed ?? randomSeed(),
      this.storyHeld,
      this.globals,
      this.story!.br,
    );
    const wasPaused = this.paused;
    this.whenReady(match, () => this.begin(match, this.paused && !wasPaused));
  }

  // A won Vs. match returns to the select screen (state 902 spawns object
  // type 10, 0x40982b), VS multi's to its own; a story battle runs the story
  // on, unless the 1P won no more rounds than the CPUs and the step's flag
  // bit 0 opens the continue screen (0x40983b).
  private matchOver() {
    // HPA-771: the completed match and its run's mark are captured before
    // any transition — a resident next battle can begin synchronously
    // inside runStory and make the run cheated after this battle's facts
    // were earned.
    const match = this.match;
    this.deliver(this.completedFacts(match), match);
    const { battle, fighters, lost } = match;
    if (!battle) return match.teams ? this.openTeamSelect() : this.openSelect();
    this.routeWon = match.matchWinner === 'player';
    // Authored (HPA-767): the runner's jump values are native life, so the
    // 1P's ending life reads back in native units — every route choice,
    // the tightly spaced pairs included, survives a scaled maximum. With
    // cheats off maxHp is native and this is the identity.
    const one = fighters[0];
    [this.storyLife, this.storyLost] = [
      Math.trunc((one.hp * lifeOf(one.who)) / one.maxHp),
      lost,
    ];
    if (match.matchWinner !== 'player' && battle.flags & 1)
      return this.openDemo(9, (demo) => new Continue(demo));
    this.runStory(this.story!.next(this.storyLife, this.storyLost));
  }

  // A story demo's records, images and sounds load before it opens; the
  // last screen stays until then.
  private openDemo(
    index: number,
    make: (demo: StoryDemoData) => StoryDemo | Continue | CharacterSelect,
  ) {
    this.matchWait?.();
    this.matchWait = undefined;
    this.wanted = undefined;
    this.screenWait?.();
    this.screenWait = undefined;
    // Authored: the request this load answers, superseded by any navigation
    // or a newer one — an Escape to the title while it runs can't be pulled
    // back into the screen the load would open. Checked after the module
    // lands and again after its art, as `wanted` guards a match start.
    const request = (this.demoRequest = {});
    this.loading = true;
    // A screen's load already covers the old frame: hide the count now,
    // not when the screen lands.
    this.updateHud?.setEnemiesRemaining(this.liveEnemiesRemaining);
    this.report();
    void STORY_DEMOS[`./generated/demos/${index}.json`]().then((demo) => {
      if (this.demoRequest !== request) return;
      const prefix = `demo${index}`;
      for (const image of demo.images)
        selectSizes.set(`${prefix}-${image.index}`, image);
      for (const sound of demo.sounds)
        if (sound.seconds >= TRACK_SECONDS)
          this.demoTracks.add(`${prefix}-sound-${sound.index}`);
      // Its images and sounds come as one pack, none for a demo with neither.
      let missing = false;
      if (demo.images.length || demo.sounds.length) {
        const resident = demo.images.length
          ? () => this.textures.exists(`${prefix}-${demo.images[0].index}`)
          : () =>
              this.cache.audio.exists(
                `${prefix}-sound-${demo.sounds[0].index}`,
              );
        missing = !resident();
        if (missing)
          this.load.addFile(new PackFile(this.load, `demo-${index}`, resident));
      }
      const open = () => {
        if (this.demoRequest !== request) return;
        this.screenWait = undefined;
        this.loading = false;
        if (this.error) return this.report();
        this.open(make(demo));
      };
      if (missing) {
        this.screenWait = this.afterFiles(
          [{ type: 'pack', key: `demo-${index}` }],
          open,
        );
        this.load.start();
      } else open();
    });
  }

  // Runs once a match's stage and every player it can seat (a story's
  // waiting slots, both VS multi teams) are in, the last screen or match
  // staying until then; the players it drops then free all but their select
  // screens' images and sounds. All 45 players' images decode to about 6 GB.
  // Only the last match asked for starts.
  private whenReady(match: Match, then: () => void) {
    this.matchWait?.();
    this.matchWait = undefined;
    this.screenWait?.();
    this.screenWait = undefined;
    this.wanted = match;
    // A match start likewise supersedes a demo load still in flight. The
    // screen stays until the match begins — dropping it early would leave
    // the previous match's frozen frame up through the load — then leaves
    // for it, done or not: a menu pick supersedes a screen mid-choice, and
    // a finished one must go with it so a dialog closing can't replay its
    // pick.
    this.demoRequest = undefined;
    // The outgoing match's count goes with the request, before the new
    // one begins.
    this.updateHud?.setEnemiesRemaining(this.liveEnemiesRemaining);
    const players = new Set([
      ...match.packFighters.map((f) => f.who),
      ...(match.teams?.flat() ?? []),
    ]);
    for (const who of players)
      if (this.residentPack(who)) this.adoptPlayer(who);
    const missing = [...players].filter((who) => !this.players.has(who));
    const start = () => {
      // A pack this load waited on can have failed under another owner's
      // handler — a summon's loaderror swallows its key as the summon
      // alone's (Phaser rejects the duplicate queue entry but still emits
      // COMPLETE). Seat only what actually landed; a pack that did not
      // fails the scene instead of starting the match without the art.
      for (const who of missing)
        if (this.residentPack(who)) this.adoptPlayer(who);
      if (this.wanted !== match) return;
      this.matchWait = undefined;
      const lost = missing.find((who) => !this.players.has(who));
      if (lost || this.error) {
        this.loading = false;
        if (lost && !this.error)
          this.error = `Could not load fighter-${lost}. Run bun run assets, then reload.`;
        this.report();
        return;
      }
      this.loading = false;
      const keep = new Set([
        ...players,
        ...match.lookahead,
        ...this.summonLoads.keys(),
      ]);
      this.sweepRetiredSounds(keep);
      this.unloadGeneratedTextures(match, keep);
      this.unloadPlayers(keep);
      this.leaveScreen();
      then();
    };
    const { stage } = match;
    if (!missing.length && this.stageLoaded(stage)) return start();
    this.loading = true;
    const stageMissing = !this.stageLoaded(stage);
    this.loadStage(stage);
    for (const who of missing) this.loadPlayer(who);
    this.matchWait = this.afterFiles(
      [
        ...(stageMissing ? [{ type: 'pack', key: `stage-${stage}` }] : []),
        ...missing.map((who) => ({ type: 'pack', key: `fighter-${who}` })),
      ],
      start,
    );
    this.load.start();
    // The request just changed; a pick mid-load reads its mode, not the
    // match it replaces.
    this.report();
  }
  // Phaser emits filecomplete after caching each file; COMPLETE waits for
  // unrelated background loads too. The fallback handles rejected duplicates.
  private afterFiles(files: { type: string; key: string }[], done: () => void) {
    const pending = new Set(files.map(({ type, key }) => `${type}:${key}`));
    if (!pending.size) {
      done();
      return () => {};
    }
    let active = true;
    const cancel = () => {
      active = false;
      this.load.off(Phaser.Loader.Events.FILE_COMPLETE, completed);
      this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, failed);
      this.load.off(Phaser.Loader.Events.COMPLETE, finish);
    };
    const finish = () => {
      if (!active) return;
      cancel();
      done();
    };
    const completed = (key: string, type: string) => {
      if (pending.delete(`${type}:${key}`) && !pending.size) finish();
    };
    const failed = (file: Phaser.Loader.File) => {
      for (const { type, key } of files)
        if (key === file.key) pending.delete(`${type}:${key}`);
      if (!pending.size) finish();
    };
    this.load.on(Phaser.Loader.Events.FILE_COMPLETE, completed);
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, failed);
    this.load.once(Phaser.Loader.Events.COMPLETE, finish);
    return cancel;
  }
  // A player's images and sounds its select screens don't show, as one pack;
  // the select screens' own are in the boot pack, which preload loads, and
  // the mode select's seven Chii boards are in `mode-select`.
  private loadPlayer(who: Who, stream = false) {
    const { images, sounds } = CHARACTERS[who];
    const select = selectAssets[who];
    const signs = new Set(MODE_SELECT_SIGNS[who] ?? []);
    // The rest, which the select screens' and mode-select's packs don't
    // hold, come as one pack.
    const restImages = images.filter(
      (image) => !select.images.has(image.index) && !signs.has(image.index),
    );
    const restSounds = sounds.filter(
      (sound) => !select.sounds.has(sound.index),
    );
    if (!restImages.length && !restSounds.length) return;
    if (this.residentPack(who)) return;
    this.load.addFile(
      new PackFile(
        this.load,
        `fighter-${who}`,
        () => this.residentPack(who),
        stream ? (images) => this.streamedImages.set(who, images) : undefined,
      ),
    );
  }
  // A streamed pack is resident even before its first draw. Other packs
  // register their textures together, so the first non-select entry suffices.
  private residentPack(who: Who): boolean {
    if (this.streamedImages.has(who)) return true;
    const { images, sounds } = CHARACTERS[who];
    const select = selectAssets[who];
    const signs = new Set(MODE_SELECT_SIGNS[who] ?? []);
    const restImages = images.filter(
      (image) => !select.images.has(image.index) && !signs.has(image.index),
    );
    if (restImages.length)
      return this.textures.exists(`${who}-${restImages[0].index}`);
    const restSounds = sounds.filter(
      (sound) => !select.sounds.has(sound.index),
    );
    return restSounds.length
      ? this.cache.audio.exists(`${who}-sound-${restSounds[0].index}`)
      : true;
  }
  // Generated recolours are canvas copies outside the pack keys. A match
  // boundary drops every one the incoming seating cannot use; the source
  // images, fixed variants and the retry's live schemes stay cached.
  private unloadGeneratedTextures(match: Match, keep: Set<Who>) {
    const palettes = new Set<number>();
    if (match.battle?.randomPalettes)
      for (const palette of match.held)
        if (palette >= GENERATED_PALETTE_BASE) palettes.add(palette);
    const textures = new Set<string>();
    for (const key of this.textures.getTextureKeys()) {
      const [, owner, palette] =
        /^([a-z]+)-\d+@(\d+)(?=[:@]|$)/.exec(key) ?? [];
      if (!owner || !palette) continue;
      const generated = Number(palette);
      if (
        generated >= GENERATED_PALETTE_BASE &&
        (!keep.has(owner as Who) || !palettes.has(generated))
      )
        textures.add(key);
    }
    this.unloadTextures(textures);
  }

  private unloadPlayers(keep: Set<Who>, preserveSounds = false) {
    const textures = new Set<string>();
    const sounds = new Set<string>();
    const signs = new Set(MODE_SELECT_SIGN_KEYS);
    for (const who of this.players) {
      if (keep.has(who)) continue;
      this.players.delete(who);
      this.streamedImages.delete(who);
      const select = selectAssets[who];
      // Its recoloured and tinted copies too (`${key}@palette`, `${key}:rgb`).
      for (const key of this.textures.getTextureKeys()) {
        const [base, owner, image] = /^([a-z]+)-(\d+)/.exec(key) ?? [];
        if (
          base &&
          owner === who &&
          !select.images.has(Number(image)) &&
          !signs.has(base)
        )
          textures.add(key);
      }
      for (const { index } of CHARACTERS[who].sounds) {
        if (select.sounds.has(index)) continue;
        const key = `${who}-sound-${index}`;
        if (preserveSounds) this.retiredSounds.add(key);
        else sounds.add(key);
      }
    }
    this.unloadTextures(textures, sounds);
  }
  private unloadSigns() {
    const signKeys = new Set(MODE_SELECT_SIGN_KEYS);
    const textures = new Set<string>();
    for (const key of this.textures.getTextureKeys()) {
      const [, base] = /^([a-z]+-\d+)/.exec(key) ?? [];
      if (base && signKeys.has(base)) textures.add(key);
    }
    this.unloadTextures(textures);
  }
  // Free a defeated fighter's audio once no surviving voice of it is playing or
  // paused. A fighter whose pack is needed again keeps its keys; shutdown can
  // force the sweep because nothing will resume those voices.
  private sweepRetiredSounds(keep = this.streamedPackKeep(), force = false) {
    if (!this.retiredSounds.size) return;
    const busy = new Set<string>();
    for (const [id, voice] of this.voices) {
      const key = soundOf(id);
      if (this.retiredSounds.has(key) && (voice.isPlaying || voice.isPaused))
        busy.add(key);
    }
    const sounds = new Set<string>();
    for (const key of this.retiredSounds) {
      const who = key.slice(0, key.indexOf('-sound-')) as Who;
      if (!force && (busy.has(key) || keep.has(who))) continue;
      this.retiredSounds.delete(key);
      sounds.add(key);
    }
    this.unloadTextures(new Set(), sounds);
  }

  private unloadTextures(textures: Set<string>, sounds?: Set<string>) {
    if (!textures.size && !sounds?.size) return;
    for (const object of this.children.list)
      if (
        object instanceof Phaser.GameObjects.Image &&
        textures.has(object.texture.key)
      )
        object.setTexture('__DEFAULT');
    for (const key of textures) this.textures.remove(key);
    if (!sounds) return;
    for (const key of sounds) {
      this.sound.removeByKey(key);
      this.cache.audio.remove(key);
    }
    for (const id of this.voices.keys())
      if (sounds.has(soundOf(id))) this.voices.delete(id);
  }
  // Demo and KGT objects draw their display's top left at their offset; a
  // player's select face and name stand on their ground point (placement).
  // The mode select draws its finished select under a dimmer first —
  // omitting the select demo's closing title-logo overlay (action 13,
  // `SELECT_EXIT_OVERLAY_ACTION`) so it does not cover the backdrop — with
  // its own signs and arrow above it (authored, HPA-765).
  private drawSelect() {
    this.skillEffects.clear();
    this.piercer.clear();
    const select = this.select!;
    const objects = this.selectDrawList;
    objects.length = 0;
    if (select instanceof ModeSelect) {
      for (const o of select.background.objects)
        if (
          o.alive &&
          o.frame &&
          (o.container !== 'select' || o.action !== SELECT_EXIT_OVERLAY_ACTION)
        )
          objects.push(o);
      this.dimmer ??= this.add
        .rectangle(0, 0, WIDTH, HEIGHT, 0, 0.55)
        .setOrigin(0)
        .setScrollFactor(0)
        .setDepth(200.9);
      this.dimmer.setVisible(true);
    } else this.dimmer?.setVisible(false);
    for (const o of select.objects) if (o.alive && o.frame) objects.push(o);
    let grid: Phaser.GameObjects.Image | undefined;
    this.pool(this.selectSprites, objects.length).forEach((sprite, index) => {
      const o = objects[index];
      if (!o) return sprite.setVisible(false);
      this.drawSelectObject(sprite, o, index);
      if (isGridSheet(o)) grid = sprite;
    });
    const picking =
      select instanceof ModeSelect ? select.background : (select as unknown);
    if (picking instanceof CharacterSelect)
      this.formOverlay.draw(picking, grid, picking === select, this.exCap);
    else this.formOverlay.hide();
  }
  // The key or button that flips a side's forms (HPA-1082): each player's own
  // once 2P has joined, and before, when both players' controls drive a solo
  // select (HPA-1219), those last pressed.
  private exCap = (side: number) => {
    const [one, two] = this.inputs;
    const player =
      this.select instanceof CharacterSelect && this.select.joined
        ? side
        : Number(two.pressedAt > one.pressedAt);
    const { key, pad } = this.exCaps[player];
    return this.inputs[player].onPad ? (pad ?? key) : (key ?? pad);
  };
  private drawSelectObject(
    sprite: Phaser.GameObjects.Image,
    o: SelectObject,
    index: number,
  ) {
    const frame = o.frame!;
    const prefix = o.container === 'kgt' ? 'ui' : o.container;
    const size = selectImage(prefix, frame.image);
    if (!size) return sprite.setVisible(false);
    const pose: Pose = { ...frame, ...size };
    const player = o.container in CHARACTERS;
    const p = player
      ? placement(pose, size.width, size.height, o.x, o.y, o.facing === -1)
      : {
          left: Math.trunc(o.x) + frame.dx,
          top: Math.trunc(o.y) + frame.dy,
          flip_x: frame.flip_x,
          flip_y: frame.flip_y,
        };
    // The mode select's own player objects take the palettes its finished
    // select's seats drew with (authored, HPA-765).
    const behind =
      this.select instanceof ModeSelect ? this.select.background : this.select;
    const palette =
      player && o.owner >= 0 && behind instanceof CharacterSelect
        ? Math.max(0, behind.drawn[o.owner] ?? 0)
        : 0;
    this.paint(sprite, pose, o.color, prefix as Container, palette)
      .setOrigin(0)
      .setScrollFactor(0)
      .setScale(ART_SCALE * (o.scale ?? 1))
      .setDepth(200 + o.z / 256 + index / 1e6)
      .setPosition(p.left * ART_SCALE, p.top * ART_SCALE)
      .setFlip(p.flip_x, p.flip_y);
  }

  setPractice(options: PracticeOptions) {
    this.practice = { ...options };
    // Authored (HPA-1050): the settings just chosen carry the whole-stage
    // wind option, which counts in free practice alone (rules/wind.ts).
    this.match.usePractice(options);
  }
  // The Menu's cheat settings only ever update the pending values; begin
  // reads them once as the next battle's snapshot, and Match normalizes
  // them at installation.
  setCheats(options: CheatOptions) {
    this.pendingCheats = { ...options };
  }
  // The Menu's explicit opponent mode change (practice/CPU) ends a joined
  // VS: the next VS select opens solo, while R, the fighter/opponent cards
  // and the stage keep the seat (HPA-1219).
  setOpponentMode(mode: Mode) {
    this.joined = false;
    this.reset(mode);
  }
  setFighter(who: Who) {
    this.fighter = who;
    this.chosen = false;
    this.home = undefined;
    this.teams = null;
    this.reset(this.requestedMode());
  }
  setOpponent(who: Who) {
    this.opponent = who;
    this.chosen = false;
    this.home = undefined;
    this.teams = null;
    this.reset(this.requestedMode());
  }
  // A stage's images load when it is first picked (whenReady).
  setStage(stage: Stage) {
    this.stage = stage;
    this.home = undefined;
    this.reset(this.requestedMode());
  }
  // A stage's images come as one pack, resident once its first image is in.
  private loadStage(stage: Stage) {
    this.load.addFile(
      new PackFile(this.load, `stage-${stage}`, () => this.stageLoaded(stage)),
    );
  }
  private stageLoaded(stage: Stage) {
    return this.textures.exists(`${stage}-${STAGES[stage].images[0].index}`);
  }
  // The match a change joins is the one last asked for while it loads,
  // not the match it replaces — report()'s mode for picks (its 'story'
  // rules stay in reset, which replays a battle only while it is live).
  private requestedMode(): Mode {
    return this.wanted?.mode ?? this.match.mode;
  }
  reset(mode: Mode) {
    // A story battle starts over — while it is live. Authored: the session
    // ends once a screen, or a screen's load, sits past it, so 'story' then
    // resolves to free practice rather than restarting the battle left.
    if (mode === 'story') {
      // The next battle already loading is the session going on: there is
      // nothing to restart, and the finished one must not replay over it.
      if (this.wanted !== this.match && this.wanted?.mode === 'story') return;
      if (
        this.match.battle &&
        this.wanted === this.match &&
        !this.select &&
        !this.demoRequest
      )
        return this.startBattle(this.match.battle);
      mode = 'practice';
    }
    // Authored (HPA-1219): a joined VS single — never TEAM VS or a story
    // (the block above has already resolved or returned) — is a round
    // between two humans, so it starts as a Vs. CPU match (real rounds, the
    // intro) whose second seat no CPU drives. This covers the selection's
    // own start, R and the fighter/opponent/stage changes, including a
    // joined select entered from free practice.
    const versus = this.joined && !this.teams;
    if (versus) mode = 'cpu';
    // Vs. CPU rounds open with the recovered walk-in; practice starts at once.
    // Authored: free practice and the CPU match no select screen chose keep
    // their own globals.
    const vs = this.chosen && mode === 'cpu';
    const stage = this.home ?? this.stage;
    const match =
      this.teams && mode === 'cpu'
        ? Match.team(
            this.teams.map((team) => team.map(({ who }) => who)),
            stage,
            this.seed ?? randomSeed(),
            this.globals,
          )
        : new Match(
            mode,
            mode === 'cpu',
            this.seed ?? randomSeed(),
            [this.fighter, this.opponent],
            stage,
            vs,
            null,
            undefined,
            vs ? this.globals : undefined,
            undefined,
            versus,
          );
    // A reset the menu dialog asked for keeps the pause it finds when the
    // load ends — a resume pressed while it runs stands; the menu's and a
    // screen's start unpaused.
    const keep = this.modal;
    // A pause taken while the match loads (a window blur) is kept too.
    const wasPaused = this.paused;
    this.whenReady(match, () =>
      this.begin(match, keep ? this.paused : this.paused && !wasPaused),
    );
  }
  private begin(match: Match, paused = false) {
    this.clearCorpseTextures();
    this.match = match;
    // The battle's cheat snapshot installs first (match.ts useCheats): a
    // B.R. battle's No partner reseats here, and the displayed palettes
    // below must read the seating it leaves, not the constructor's —
    // before its first tick, so a later change still waits (HPA-767).
    this.match.useCheats(this.pendingCheats);
    this.roundPalettes();
    // Authored (HPA-1050): each new match takes the standing practice
    // settings, wind included (rules/wind.ts).
    this.match.usePractice(this.practice);
    // A non-story match is a run of its own; a story battle ORs into the
    // route's mark, which the route's selection reset.
    this.cheatedBeforeRoute = undefined;
    if (!match.battle) this.runCheated = false;
    this.runCheated ||= this.match.cheats.enabled;
    // A match starting clears every sound the screen or the old match left.
    this.sound.stopAll();
    this.musicWait?.();
    this.musicWait = undefined;
    this.cue = undefined;
    this.shake = { x: still(), y: still() };
    this.quake = this.match.quake;
    this.resetIdle();
    this.paused = paused;
    this.clearInput();
    // The match is replaced: a wait on the old seating is obsolete.
    this.seatWait = false;
    this.lookaheadFailures.clear();
    // Authored (HPA-770): the lanes' lookahead heads load in the
    // background from the first tick — never blocking it.
    this.prefetchLookahead();
    this.report();
  }

  // A story's players take their palettes as they enter; VS multi's round
  // start gives each fighter its member's, and free practice after it has
  // the first members.
  private roundPalettes() {
    if (this.match.battle) this.palettes = this.match.palettes;
    else if (this.teams) {
      const members = this.match.teams ? this.match.members : [0, 0];
      this.palettes = battlePalettes(
        members.map((m, p) => this.teams![p][m].palette),
      );
    } else
      this.palettes = this.palettes.map((palette) =>
        palette >= GENERATED_PALETTE_BASE ? 0 : palette,
      );
  }

  // Each round's fighters start their idle programs afresh.
  private resetIdle() {
    this.idle = this.match.fighters.map((f, i) => this.match.idleVM(f, i));
    this.idling = this.match.fighters.map(() => true);
    this.idle.forEach((vm) => vm.tick());
    this.refreshMusicVolume();
  }

  // Stream one reinforcement per lane. The arrival check keeps each
  // waiting fighter offstage until its art is resident.
  private prefetchLookahead() {
    if (this.error) return;
    const heads: Who[] = [];
    for (const who of this.match.lookahead) {
      if (this.players.has(who) || this.seatLoad?.whos.has(who)) continue;
      const failure = this.lookaheadFailures.get(who);
      if (failure && failure.count >= LOOKAHEAD_FAILURES) {
        if (this.match.packHold((w) => w !== who)) {
          this.error = `Could not load fighter-${who}. Run bun run assets, then reload.`;
          this.report();
          return;
        }
        continue;
      }
      if (failure && this.frame < failure.retryAt) continue;
      if (this.residentPack(who)) {
        this.adoptPlayer(who);
        continue;
      }
      heads.push(who);
    }
    if (!heads.length) return;
    for (const who of heads) this.loadPlayer(who, true);
    this.armBatch(heads);
    this.load.start();
  }

  // Adopt any loaded heads even when a request joins an existing batch.
  private armBatch(whos: Who[]) {
    let batch = this.seatLoad;
    if (!batch) {
      batch = this.seatLoad = { whos: new Set<Who>() };
      const armed = batch;
      this.load.once(Phaser.Loader.Events.COMPLETE, () => {
        if (this.seatLoad === armed) this.seatLoad = undefined;
        for (const who of armed.whos)
          if (this.residentPack(who)) this.adoptPlayer(who);
      });
    }
    for (const who of whos) batch.whos.add(who);
  }

  setMusic(on: boolean) {
    this.music = on;
    if (this.select) {
      if (on) {
        this.selectTrack?.play();
        if (this.frozen()) this.selectTrack?.pause();
      } else this.selectTrack?.stop();
    } else this.playMusic();
    this.report();
  }

  // One mid-match summon (HPA-972): loads the fighter's pack, then seats
  // a CPU into the live match. The caller (App's dialog) holds the fight
  // with setModal; this only adds to it, idempotently, and never lifts it —
  // the dialog's close does. Never whenReady: that begins a new match.
  summon(who: Who, side: -1 | 1): Promise<void> {
    if (!this.ready || this.error)
      return Promise.reject(new Error('The arena is not ready.'));
    if (this.select || this.loading || this.match.resultReady)
      return Promise.reject(new Error('No live match to summon into.'));
    if (this.summonRequest)
      return Promise.reject(new Error('A summon is already loading.'));
    if (!this.match.canSummon)
      return Promise.reject(new Error('The arena is already full.'));
    this.setModal(true);
    let resolve!: () => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<void>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    const request: SummonRequest = {
      who,
      side,
      match: this.match,
      resolve,
      reject,
      shutdown: () => {
        request.cancelWait?.();
        if (this.summonLoads.get(who) === request) this.summonLoads.delete(who);
        this.settleSummon(request);
        request.reject(new Error('The scene shut down.'));
      },
    };
    this.summonRequest = request;
    // A scene shutdown (game destroyed mid-load) must not dangle the
    // dialog's await, so it rejects at once — the only drop that settles
    // the request itself, as no load will ever report for it. Registered
    // per request so a stubbed test scene can fire the same hook the
    // real Phaser boot does.
    this.events.once('shutdown', request.shutdown);
    if (this.players.has(who) || this.residentPack(who)) {
      this.spawnSummon(request);
      return promise;
    }
    // The pack is outstanding until it settles (filecomplete or loaderror),
    // so a cancel followed by its failure still fails the summon alone.
    // A second summon of the same fighter supersedes a stale entry — its
    // own load dedupes against the in-flight pack or the adopted art.
    const previous = this.summonLoads.get(who);
    if (previous) {
      previous.cancelWait?.();
      previous.reject(new Error('Another summon took over the load.'));
    }
    this.summonLoads.set(who, request);
    this.loadPlayer(who);
    request.cancelWait = this.afterFiles(
      [{ type: 'pack', key: `fighter-${who}` }],
      () => {
        request.cancelWait = undefined;
        if (this.summonLoads.get(who) === request) this.summonLoads.delete(who);
        this.spawnSummon(request);
      },
    );
    this.load.start();
    return promise;
  }

  // The request token decides: anything else — a cancel, a newer request,
  // a later load's completion — leaves the match as it stands.
  private spawnSummon(request: SummonRequest) {
    const live = this.summonRequest === request;
    this.settleSummon(request);
    if (!live || this.select || this.loading || this.match !== request.match) {
      // The pack finished after its summon was cancelled, superseded or
      // left behind by a match change. When its art actually landed,
      // track the fighter with the loaded players: the next match
      // change's unloadPlayers then frees what it does not seat, and no
      // second summon of the same fighter re-downloads a resident pack.
      // (A failed pack decodes nothing — it stays unowned and a fresh
      // summon loads it again.) Nothing spawns here either way.
      if (this.residentPack(request.who)) this.adoptPlayer(request.who);
      request.reject(
        new Error('The match moved on before the fighter loaded.'),
      );
      return;
    }
    if (!this.residentPack(request.who)) {
      request.reject(
        new Error(`Could not load ${request.who}. The match is unchanged.`),
      );
      return;
    }
    const f = this.match.summon(request.who, request.side, this.pendingCheats);
    if (!f) {
      request.reject(new Error('The arena is already full.'));
      this.report();
      return;
    }
    const index = this.match.fighters.indexOf(f);
    // The fighter's art is here (loaded or resident), so it stays unloadable
    // with the match's own players.
    this.adoptPlayer(request.who);
    this.installSeat(index, f);
    // A summon marks the run cheated at once, snapshot enabled or not.
    this.runCheated ||= this.match.cheated;
    this.report();
    request.resolve();
  }

  // Seed a summon's idle frame and palette before its first draw.
  private installSeat(index: number, f: Fighter) {
    const vm = this.match.idleVM(f, index);
    vm.tick();
    this.idle[index] = vm;
    this.idling[index] = false;
    this.palettes[index] = this.match.battle
      ? (this.match.palettes[index] ?? 0)
      : 0;
    this.growFighters(this.match.fighters.length);
    this.refreshMusicVolume();
  }

  // Settle a request: clear it while it is still the live one and take
  // its shutdown hook off the scene, so repeated summons leave none
  // behind. A hook dropped with a pack still in `summonLoads` leaves the
  // pack to the scene's one armed sweep — the request's own settler is
  // gone and the loader's listeners die with the scene.
  private settleSummon(request: SummonRequest) {
    if (this.summonRequest === request) this.summonRequest = undefined;
    this.events.off('shutdown', request.shutdown);
    if (this.summonLoads.size && !this.summonSweepArmed) {
      this.summonSweepArmed = true;
      this.events.once('shutdown', this.sweepSummons);
    }
  }
  // One shared shutdown hook, armed the first time a request drops its own
  // hook with an outstanding pack (a dialog close or a screen open): the
  // once-listener fires the sweep at shutdown or lingers harmlessly.
  private summonSweepArmed = false;
  private readonly sweepSummons = () => {
    this.settleSummonLoads();
    this.summonSweepArmed = false;
  };

  // Cancel an in-flight summon: the request stops being live so nothing
  // spawns into the match its dialog left. The await itself still
  // settles with the pack — completion's 'moved on', or a loaderror's own
  // message — so the report lands when the load's fate is known rather
  // than at the close, and the scene reads the settled outcome it would
  // read on a completed summon.
  private cancelSummon() {
    const request = this.summonRequest;
    if (request) this.settleSummon(request);
  }

  // The armed shutdown sweep runs this: a cancelled request dropped its
  // own hook with the dialog that asked for it, and the loader's
  // loader listeners die with the scene, so without the
  // sweep its outstanding pack would never settle — the Menu's confirm
  // would wait on it forever, `summoning` stuck for its mounted life.
  private settleSummonLoads() {
    for (const request of this.summonLoads.values()) {
      request.cancelWait?.();
      this.settleSummon(request);
      request.reject(new Error('The scene shut down.'));
    }
    this.summonLoads.clear();
  }
  // A sound the stage's export lacks is its empty one, which stops every
  // sound (0x4034e0).
  private stageSound(index: number) {
    const { stage } = this.match;
    this.cue = STAGES[stage].sounds.find((s) => s.index === index);
    if (this.cue) this.playMusic();
    else {
      this.musicWait?.();
      this.musicWait = undefined;
      this.sound.stopAll();
    }
  }
  private musicVolume() {
    // Court music measures about 5–8 dB louder than the authored lines.
    return this.match.fighters.some((f) => voicedFighters.has(f.who))
      ? mix.music
      : 1;
  }

  private routeVoice(id: string, voice: Phaser.Sound.BaseSound) {
    const key = soundOf(id);
    const kind = soundKinds.get(key);
    const [who] = key.split('-sound-');
    this.battleMix?.route(
      voice,
      // A marked line keeps its gain, past the lines' lift (HPA-1081).
      id.endsWith(MARKED)
        ? 'marked'
        : knockoutCry(key)
          ? 'ko'
          : kind === 'line'
            ? 'line'
            : kind || voicedFighters.has(who)
              ? 'effect'
              : 'opponent',
    );
  }

  private setBattleMix(enabled: boolean) {
    if (enabled === !!this.battleMix) return;
    if (enabled && 'destination' in this.sound) {
      this.battleMix = new BattleMix(this.sound.destination);
      for (const [id, voice] of this.voices) this.routeVoice(id, voice);
      if (this.track) this.battleMix.route(this.track, 'effect');
    } else if (this.battleMix) {
      for (const voice of this.voices.values())
        this.battleMix.route(voice, 'bypass');
      if (this.track) this.battleMix.route(this.track, 'bypass');
      this.battleMix.destroy();
      this.battleMix = undefined;
    }
  }

  private refreshMusicVolume() {
    const volume = this.musicVolume();
    this.setBattleMix(!this.select && volume !== 1);
    this.track?.setVolume(volume);
  }

  private playMusic() {
    this.musicWait?.();
    this.musicWait = undefined;
    this.track?.stop();
    const cue = this.cue;
    if (!this.music || !cue) return;
    const key = `${this.match.stage}-sound-${cue.index}`;
    if (!this.cache.audio.exists(key)) {
      this.load.audio(key, BASE + cue.filename);
      this.musicWait = this.afterFiles([{ type: 'audio', key }], () => {
        this.musicWait = undefined;
        if (this.cue === cue && this.cache.audio.exists(key)) this.playMusic();
      });
      this.load.start();
      return;
    }
    if (this.track) this.battleMix?.route(this.track, 'bypass');
    this.track = (this.sound.get(key) ??
      this.sound.add(key, { loop: cue.loop })) as SoundTrack;
    this.battleMix?.route(this.track, 'effect');
    this.track.play({ volume: this.musicVolume() });
    if (this.frozen()) this.track.pause();
  }

  private playMatchSounds() {
    const { fighters, sounds } = this.match;
    for (const { owner, index, gain, voice } of sounds) {
      if (owner < 0) {
        this.stageSound(index);
        continue;
      }
      const who = fighters[owner]?.who;
      const key = `${who}-sound-${index}`;
      // An empty sound stops everything (0x4034e0, TRAINING PC 256).
      if (!this.cache.audio.exists(key)) {
        this.sound.stopAll();
        continue;
      }
      // Mirror entrances play the same waveform in sync. Share its gain
      // while keeping each owner's channel independently interruptible.
      const entrance = who === 'fivetimes' && fighters[owner].branch === 18130;
      const copies =
        (entrance || voice || soundKinds.get(key) === 'line') &&
        sounds.length > 1
          ? sounds.filter(
              (cue) =>
                cue.index === index &&
                cue.voice === voice &&
                fighters[cue.owner]?.who === who,
            ).length
          : 1;
      this.play(key, owner, copies, gain, voice);
    }
    this.refreshBattleMix();
  }

  private refreshBattleMix() {
    if (!this.battleMix) return;
    let focus: VoiceFocus = 'normal';
    for (const id of this.lastLine.values()) {
      const voice = this.voices.get(id);
      if (voice?.isPlaying && kindOf(id, voice.key) === 'line') {
        if (knockoutCry(voice.key)) {
          focus = 'ko';
          break;
        }
        focus = 'line';
      }
    }
    this.battleMix.duck(focus);
  }

  // `gain` scales this one playback's volume, where its event gives one, and
  // `marked` one its event calls a line (HPA-1081).
  private play(
    key: string,
    owner = 0,
    copies = 1,
    gain?: number,
    marked = false,
  ) {
    const id = `${owner}:${key}${marked ? MARKED : ''}`;
    const kind = kindOf(id, key);
    if (kind === 'line' || kind === 'reaction') {
      // A chain can reach its next shout before the last has finished.
      const last = this.lastLine.get(owner);
      // Let a short yelp finish even when the next hit selects its other take.
      // A heavy reaction or launch can still interrupt either take.
      if (
        kind === 'reaction' &&
        last &&
        (last === id || (flinches.has(key) && flinches.has(soundOf(last)))) &&
        this.voices.get(last)?.isPlaying
      )
        return;
      if (last && last !== id) this.voices.get(last)?.stop();
      this.lastLine.set(owner, id);
    }
    const level = kind ? mix[kind] : 1;
    const volume = soundVolumes.get(key) ?? 1;
    let voice = this.voices.get(id);
    if (!voice) {
      voice = this.sound.add(key, { volume: level * volume });
      this.routeVoice(id, voice);
      this.voices.set(id, voice);
    }
    voice.stop();
    // A cached sound keeps the volume it last played at, so each play names it.
    voice.play({ volume: (level / copies) * volume * (gain ?? 1) });
  }

  // Grow a hidden sprite pool to the current object count.
  // Each fighter's sprite, shadow and action-43 black, grown as a story seats
  // more.
  private growFighters(count: number) {
    while (this.sprites.length < count) {
      // Action 43, a viewport object at (327, 498) in bucket 15 (op 0x04
      // flags 0x46 at PCs 300/325): over the court, behind every object.
      this.blacks.push(
        this.add
          .image(0, 0, '__DEFAULT')
          .setScale(ART_SCALE)
          .setScrollFactor(0)
          .setDepth(screenDepth(15))
          .setVisible(false),
      );
      this.shadows.push(this.add.ellipse(0, GROUND - 1, 94, 13, 0x171311, 0.3));
      this.sprites.push(
        this.add.image(0, GROUND, '__DEFAULT').setOrigin(0).setScale(ART_SCALE),
      );
    }
  }

  private pool(sprites: Phaser.GameObjects.Image[], count: number) {
    while (sprites.length < count)
      sprites.push(
        this.add
          .image(0, 0, '__DEFAULT')
          .setScale(ART_SCALE)
          .setDepth(4)
          .setVisible(false),
      );
    return sprites;
  }

  // Copy each defeated fighter's final tinted frame into a texture whose
  // key no fighter sweep owns. The corpse can then outlive its pack: CHAOS
  // still streams replacements instead of keeping every defeated fighter's
  // whole image set resident. True when any corpse's settled pose was applied
  // or intentionally dropped, so the caller can release donor packs.
  private snapshotCorpses() {
    let settled = false;
    for (const [index, corpse] of this.match.corpses.entries()) {
      const oldKey = this.corpseTextures[index];
      if (oldKey !== undefined && !corpse.poseDirty) continue;
      const f = corpse.fighter;
      const pose = drawnPose(f, fighterPose(f));
      const dropSnapshot = () => {
        if (oldKey && corpse.poseDirty) {
          this.corpseSprites[index]?.setTexture('__DEFAULT');
          this.textures.remove(oldKey);
          delete this.corpseTextures[index];
        }
        if (corpse.poseDirty) {
          corpse.poseDirty = false;
          settled = true;
        }
        this.corpseTextures[index] ??= null;
      };
      if (isBlank(pose, f.who)) {
        dropSnapshot();
        continue;
      }
      if (!this.textures.exists(this.imageKey(f.who, pose.image))) {
        dropSnapshot();
        continue;
      }
      const sourceKey = this.texture(
        pose.image,
        corpse.color,
        f.who,
        corpse.palette,
        colorSwap(this.match, f),
      );
      const source = this.textures.get(sourceKey).getSourceImage() as
        HTMLImageElement | HTMLCanvasElement;
      const key = `corpse-${this.corpseSerial++}`;
      const canvas = this.textures.createCanvas(
        key,
        source.width,
        source.height,
      );
      if (!canvas) continue;
      canvas.context.drawImage(source, 0, 0);
      canvas.refresh();
      if (oldKey) {
        this.corpseSprites[index]?.setTexture('__DEFAULT');
        this.textures.remove(oldKey);
      }
      this.corpseTextures[index] = key;
      if (corpse.poseDirty) {
        corpse.poseDirty = false;
        settled = true;
      }
    }
    return settled;
  }

  // Every live or incoming pack, plus a retired pack while the snapshot or
  // an object still in flight needs it.
  private streamedPackKeep() {
    const keep = new Set<Who>([
      ...this.match.packFighters.map((f) => f.who),
      ...this.match.lookahead,
      ...this.summonLoads.keys(),
      ...(this.match.teams?.flat() ?? []),
    ]);
    for (const corpse of this.match.corpses) {
      const f = corpse.fighter;
      if (keep.has(f.who) || !this.players.has(f.who)) continue;
      const owner = this.match.fighters.indexOf(f);
      if (
        corpse.poseDirty ||
        this.match.effects.some(
          (effect) => effect.owner === owner && !blankOpeningLoop(effect, f),
        )
      )
        keep.add(f.who);
    }
    return keep;
  }

  private clearCorpseTextures() {
    this.corpseSprites.forEach((sprite) => {
      if (!('scene' in sprite) || sprite.scene)
        sprite.setTexture('__DEFAULT').setVisible(false);
    });
    for (const key of this.corpseTextures) if (key) this.textures.remove(key);
    this.corpseTextures = [];
    this.corpseShadows.forEach((shadow) => {
      if (!('scene' in shadow) || shadow.scene) shadow.setVisible(false);
    });
  }

  // The pooled Damage cut labels the arena bars show under cheats
  // (authored, HPA-1251). The 15px stroked style keeps them legible at a
  // 480-wide viewport, where a hairline 13px face antialiases away.
  private cutPool(count: number) {
    while (this.cutTexts.length < count)
      this.cutTexts.push(
        this.add
          .text(0, 0, '', {
            fontFamily: 'monospace',
            fontSize: '15px',
            fontStyle: 'italic bold',
            color: '#ffd24a',
            stroke: '#7a2d00',
            strokeThickness: 3,
          })
          .setOrigin(0)
          .setScrollFactor(0)
          .setDepth(150.1)
          .setVisible(false),
      );
    return this.cutTexts;
  }

  // Authored (HPA-1010): the names a fighter's moves flash on the stage (his
  // FLASHBACK's cuts), in the HUD's own stroked lettering, white, rising a
  // little and fading as they go. Pooled like the cut labels.
  private drawNames() {
    const shown = this.match.fighters.flatMap((f) => names(f));
    while (this.nameTexts.length < shown.length)
      this.nameTexts.push(
        this.add
          .text(0, 0, '', {
            fontFamily: 'monospace',
            fontSize: '24px',
            fontStyle: 'bold',
            color: '#eafff0',
            stroke: '#0c1018',
            strokeThickness: 5,
          })
          .setOrigin(0.5, 1)
          .setDepth(140)
          .setVisible(false),
      );
    this.nameTexts.forEach((text, i) => {
      const name = shown[i];
      text.setVisible(!!name);
      if (!name) return;
      const age = NAME_TICKS - name.left;
      text
        .setText(name.label)
        .setPosition(name.x, GROUND + name.y - age * 0.5)
        .setAlpha(Math.min(1, name.left / 10));
    });
  }

  // A player's objects draw with its palette (0x40ccf2), but for images with
  // their own; each recoloured image is drawn once and cached. A colour swap
  // (SHUWA's chest lamp, HPA-1356) comes on top of his scheme (HPA-1308): its
  // reds are the giant's stripe colours, which some schemes recolour.
  private recolored(
    image: number,
    who: Container,
    palette: number,
    swap?: string,
  ) {
    const key = this.paletted(image, who, palette);
    return swap ? this.swapped(key, image, who as Who, swap) : key;
  }

  private imageKey(who: Container, image: number) {
    const key = `${who === 'kgt' ? 'ui' : who}-${image}`;
    const pending = this.streamedImages.get(who);
    if (!pending) return key;
    const source = pending.get(key);
    if (source) {
      this.textures.addImage(key, source);
      pending.delete(key);
    }
    return key;
  }

  private paletted(image: number, who: Container, palette: number): string {
    const key = this.imageKey(who, image);
    const head =
      who === 'saiba' ? CHARACTERS.saiba.headPivots?.[image] : undefined;
    if ((!palette && !head) || !(who in CHARACTERS)) return key;
    const recolored = `${key}@${palette}`;
    if (this.textures.exists(recolored)) return recolored;
    const { images, palettes } = CHARACTERS[who as Who];
    if (images.find((i) => i.index === image)?.own) return key;
    const source = this.textures.get(key).getSourceImage() as HTMLImageElement;
    const canvas = this.textures.createCanvas(
      recolored,
      source.width,
      source.height,
    )!;
    // SAIBA's head and shoulder fit samples across Zenka's cut. Crop the
    // fitted hit pose so both pieces keep the pixels along the seam.
    if (who === 'saiba' && (image === 421 || image === 363)) {
      const hit = this.paletted(47, who, palette);
      const fitted = this.textures
        .get(hit)
        .getSourceImage() as HTMLCanvasElement;
      const x = image === 421 ? 0 : source.width - fitted.width;
      canvas.context.drawImage(fitted, x, 0);
      canvas.refresh();
      return recolored;
    }
    canvas.context.drawImage(source, 0, 0);
    const pixels = canvas.getData(0, 0, source.width, source.height);
    if (head) {
      const expression = CHARACTERS.saiba.expressions?.[image];
      if (expression) drawSaibaExpression(pixels, expression);
      fitSaibaHead(pixels, head);
    }
    if (!palette) {
      canvas.putData(pixels, 0, 0).refresh();
      return recolored;
    }
    // Authored: a generated scheme keeps the colours a swap turns (DELTA's
    // crystals and vents, SHUWA's lamp), as the eight schemes do, or `swapped`
    // would not find them.
    const generated = palette >= GENERATED_PALETTE_BASE;
    const swaps = generated ? swapsOf(who as Who)?.colors : undefined;
    const kept = new Set(
      Object.values(swaps ?? {}).flatMap((pairs) =>
        pairs.map(([from]) => from),
      ),
    );
    const colors = new Map(
      palettes.map((row) => [
        row[0],
        !generated
          ? row[palette]
          : kept.has(row[0])
            ? row[0]
            : generatedColor(row[0], palette),
      ]),
    );
    // The torn suit also uses lantern and giant-stripe shades along its
    // edges. Those pixels belong to the suit outline in alternate schemes.
    if (who === 'shuwa' && image === 421) {
      const outline = colors.get(0x782808)!;
      for (const edge of [0x906018, 0x580810, 0xa81018])
        colors.set(edge, outline);
    }
    const { data } = pixels;
    if (
      who === 'shuwa' &&
      [7000, 7001, 7002, 7010, 7011, 7012, 7013].includes(image)
    )
      shuwaSuitSeams(data, source.width);
    for (let i = 0; i < data.length; i += 4) {
      const color = colors.get(
        (data[i] << 16) | (data[i + 1] << 8) | data[i + 2],
      );
      if (!data[i + 3] || color === undefined) continue;
      [data[i], data[i + 1], data[i + 2]] = [
        color >> 16,
        (color >> 8) & 255,
        color & 255,
      ];
      // Black draws nothing.
      if (!color) data[i + 3] = 0;
    }
    canvas.putData(pixels, 0, 0).refresh();
    return recolored;
  }

  // Authored (HPA-1356): a fighter's drawing (in its scheme) under one of its
  // spec's colour swaps, each pair's first colour drawn as its second
  // (`${key}@${swap}`): SHUWA's chest lamp red or dark.
  private swapped(key: string, image: number, who: Who, swap: string) {
    const swaps = swapsOf(who);
    const pairs = swaps?.colors[swap];
    if (!pairs || !swaps.images.includes(image)) return key;
    const lit = `${key}@${swap}`;
    if (this.textures.exists(lit)) return lit;
    const colors = new Map(pairs);
    const source = this.textures.get(key).getSourceImage() as HTMLImageElement;
    const canvas = this.textures.createCanvas(
      lit,
      source.width,
      source.height,
    )!;
    canvas.context.drawImage(source, 0, 0);
    const pixels = canvas.getData(0, 0, source.width, source.height);
    const { data } = pixels;
    for (let i = 0; i < data.length; i += 4) {
      const color = colors.get(
        (data[i] << 16) | (data[i + 1] << 8) | data[i + 2],
      );
      if (!data[i + 3] || color === undefined) continue;
      [data[i], data[i + 1], data[i + 2]] = [
        color >> 16,
        (color >> 8) & 255,
        color & 255,
      ];
    }
    canvas.putData(pixels, 0, 0).refresh();
    return lit;
  }

  private texture(
    image: number,
    color: Color,
    who: Container,
    palette: number,
    swap?: string,
  ) {
    return this.tint(this.recolored(image, who, palette, swap), color);
  }

  // 0x404e2d draws each bar after every object, in source pixels from the
  // player's feet less the scroll, not the shake: a 50×10 box at half
  // brightness, the life left on its inner row in green, then what the bar
  // shows lost in red. SCWU.KGT's system flag 0x20 (0x4438a4) adds the
  // life's digits 18 left of it and the lost life's, 32 redder (0x40b5cf),
  // 40 into it, each counted leftward from its units (0x40bed0). It draws
  // from where the player stood as its last unstopped step began (+0xdf41,
  // 0x412552), a tick's motion behind it.
  private drawLifeBars() {
    const bars = (this.bars ??= this.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(150));
    bars.clear();
    const { cameraX, cameraY } = this.match;
    const screen = (x: number, y: number) => [
      Math.round(x * ART_SCALE - cameraX),
      Math.round(y * ART_SCALE - cameraY),
    ];
    const rect = (x: number, y: number, w: number, h: number) => {
      const [left, top] = screen(x, y);
      const [right, bottom] = screen(x + w, y + h);
      bars.fillRect(left, top, right - left, bottom - top);
    };
    const digits: { key: string; digit: number; x: number; y: number }[] = [];
    const labels: { text: string; x: number; y: number }[] = [];
    const count = (value: number, x: number, y: number, key: string) => {
      for (; value > 0; value = Math.trunc(value / 10), x -= 10)
        digits.push({ key, digit: value % 10, x, y });
    };
    for (const f of this.match.lifeBars) {
      const life = f.maxHp;
      const x = Math.trunc(f.bar.x / ART_SCALE) - 25;
      const y = Math.trunc((GROUND + f.bar.y) / ART_SCALE);
      const green = Math.trunc((f.hp * 50) / life);
      bars.fillStyle(0, 0.5);
      rect(x, y, 50, 10);
      bars.fillStyle(0x00ff00);
      rect(x, y + 1, green, 8);
      bars.fillStyle(0xff0000);
      rect(x + green, y + 1, Math.trunc((f.lost * 50) / life), 8);
      // Authored (HPA-1251): under the battle snapshot's cheats every bar
      // shows its fighter's real line — a gold tick at the mark, a red
      // wash over the life row at or under it — and its own Damage cut
      // label, clamped inside the canvas.
      if (this.match.cheats.enabled) {
        const mark = this.match.lifeLineMark(f);
        bars.fillStyle(0xffd24a, 0.9);
        rect(x + (50 * mark) / life - 1, y, 2, 10);
        if (f.hp <= mark) {
          bars.fillStyle(0xff3020, 0.4);
          rect(x, y + 1, green, 8);
        }
        const [tx, ty] = screen(x, y - 12);
        labels.push({
          text: `Damage cut: ${this.match.lossCutPercent(f)}%`,
          x: tx,
          y: ty,
        });
      }
      if (!(TITLE.flags & 0x20)) continue;
      count(f.hp, x - 18, y, 'text');
      count(f.lost, x + 40, y, this.tint('text', { r: 32, g: 0, b: 0 }));
    }
    this.cutPool(labels.length).forEach((label, index) => {
      const cut = labels[index];
      label.setVisible(!!cut);
      if (!cut) return;
      // The origin-0 label clamps by its measured bounds, so its right
      // and bottom edges stay inside too.
      label
        .setText(cut.text)
        .setPosition(
          Math.max(0, Math.min(960 - label.width, cut.x)),
          Math.max(0, Math.min(720 - label.height, cut.y)),
        );
    });
    this.pool(this.digitSprites, digits.length).forEach((sprite, index) => {
      const digit = digits[index];
      sprite.setVisible(!!digit);
      if (!digit) return;
      const texture = this.textures.get(digit.key);
      const frame = String(digit.digit);
      if (!texture.has(frame))
        texture.add(frame, 0, digit.digit * 16, 0, 10, 16);
      sprite
        .setTexture(digit.key, frame)
        .setOrigin(0)
        .setScrollFactor(0)
        .setDepth(150.1)
        .setPosition(...screen(digit.x, digit.y));
    });
  }

  // Op 0x23's offsets add to each 5-bit palette channel, clamped (0x40d070);
  // each tinted image is drawn once and cached.
  private tint(key: string, { r, g, b }: Pick<Color, 'r' | 'g' | 'b'>) {
    if (!r && !g && !b) return key;
    const tinted = `${key}:${r},${g},${b}`;
    if (this.textures.exists(tinted)) return tinted;
    const source = this.textures.get(key).getSourceImage() as
      HTMLImageElement | HTMLCanvasElement;
    const canvas = this.textures.createCanvas(
      tinted,
      source.width,
      source.height,
    )!;
    canvas.context.drawImage(source, 0, 0);
    const pixels = canvas.getData(0, 0, source.width, source.height);
    const shift = (value: number, by: number) => {
      const channel = Math.min(31, Math.max(0, (value >> 3) + by));
      return (channel << 3) | (channel >> 2);
    };
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i] = shift(pixels.data[i], r);
      pixels.data[i + 1] = shift(pixels.data[i + 1], g);
      pixels.data[i + 2] = shift(pixels.data[i + 2], b);
    }
    canvas.putData(pixels, 0, 0).refresh();
    return tinted;
  }

  // An object draws with its owner's palette when it comes from the owner's
  // container (kinds 0 and 1); the stage's and the KGT's have one.
  private paletteOf(who: Container, owner: number) {
    return this.match.fighters[owner]?.who === who ? this.palettes[owner] : 0;
  }

  // Each object's colour as the match held it at its last draw, and what it
  // drew (drawnColor). Authored: a type-3 fader rolls its own rand, not the
  // shared one, as the type-4 shake does.
  private drawn = new WeakMap<Fighter | Effect, [Color, Color]>();
  private faded(actor: Fighter | Effect, owner: number): Color {
    const drawn = drawnColor(
      actor.color,
      this.match.fighters[owner].fader,
      this.frame,
      Math.floor(Math.random() * 100),
      this.drawn.get(actor),
    );
    this.drawn.set(actor, drawn);
    return drawn[1];
  }

  // Blitters 0x40c840 by op 0x23 mode: 1 averages with the screen, 2 adds,
  // 4 fades by fade/32.
  private paint(
    sprite: Phaser.GameObjects.Image,
    pose: Pose,
    color: Color,
    who: Container,
    palette = 0,
    swap?: string,
  ) {
    if (isBlank(pose, who)) return sprite.setVisible(false);
    return sprite
      .setVisible(true)
      .setTexture(this.texture(pose.image, color, who, palette, swap))
      .setBlendMode(
        color.mode === 2 ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL,
      )
      .setAlpha(color.mode === 1 ? 0.5 : 1 - color.fade / 32);
  }

  // Authored (HPA-1080): behind each called afterimage that has set off, its
  // streak, the drawing's head on it and turned along its way (rules/wake.ts).
  private drawStreaks(effects: readonly Effect[], setup: number) {
    const streaks = effects.flatMap((e) => {
      const streak = wakeStreak(e, this.match.fighters[e.owner]);
      return streak ? [{ ...streak, e }] : [];
    });
    this.pool(this.streakSprites, streaks.length).forEach((sprite, i) => {
      const streak = streaks[i];
      sprite.setVisible(!!streak);
      if (!streak) return;
      const pose = animationFrame(streak.clip, 0, streak.e.who);
      const x = streak.x / ART_SCALE;
      const y = (GROUND + streak.y) / ART_SCALE;
      // Where the drawing's anchor falls in it, which it turns about.
      const at = placement(pose, pose.width, pose.height, x, y, false);
      this.paint(sprite, pose, streak.color, streak.e.who)
        .setDepth(objectDepth(streak.e, setup) - 2e-8)
        .setOrigin(
          (Math.trunc(x) - at.left) / pose.width,
          (Math.trunc(y) - at.top) / pose.height,
        )
        .setPosition(x * ART_SCALE, y * ART_SCALE)
        .setFlip(false, false)
        .setRotation(streak.angle);
    });
  }

  // These two inherited RYUKO's VS photograph. Frame their select
  // portraits inside the moving 220 × 240 panel, pushing in on each line.
  private vsPortrait(
    sprite: Phaser.GameObjects.Image,
    effect: Effect,
    pose: Pose,
  ) {
    if (
      !effect.screen ||
      (effect.who !== 'saiba' && effect.who !== 'delta') ||
      (effect.clip !== 54 && effect.clip !== 55) ||
      pose.image !== 2003
    )
      return false;
    this.paint(
      sprite,
      { ...pose, image: 419 },
      this.faded(effect, effect.owner),
      effect.who,
      this.paletteOf(effect.who, effect.owner),
    );
    const line = script(effect.clip, effect.who).events.find(
      (e) => e.op === 'sound',
    );
    const elapsed = Math.max(0, effect.age - (line?.t ?? 0));
    const zoom = 1 + 0.14 * Math.sin(Math.PI * Math.min(1, elapsed / 24));
    const scale = (218 * ART_SCALE * zoom) / sprite.width;
    const width = Math.floor((218 * ART_SCALE) / scale);
    const height = Math.floor((238 * ART_SCALE) / scale);
    sprite
      .setScrollFactor(0)
      .setOrigin(0.5, 0)
      .setPosition(effect.x, effect.y - 239 * ART_SCALE)
      .setScale(scale)
      .setFlip(effect.facing === -1, false)
      .setCrop(Math.floor((sprite.width - width) / 2), 0, width, height);
    return true;
  }

  private place(
    sprite: Phaser.GameObjects.Image,
    who: Container,
    pose: Pose,
    x: number,
    y: number,
    facing: -1 | 1,
    color = pose.color ?? NORMAL_COLOR,
    palette = 0,
    fighter?: Who,
    swap?: string,
  ) {
    const px = x / ART_SCALE,
      py = y / ART_SCALE;
    const body =
      fighter && fighterPlacement(fighter, pose, px, py, facing === -1);
    const p =
      body ?? placement(pose, pose.width, pose.height, px, py, facing === -1);
    this.paint(sprite, pose, color, who, palette, swap)
      .setOrigin(0)
      .setScale(ART_SCALE * (body?.scale ?? 1))
      .setPosition(p.left * ART_SCALE, p.top * ART_SCALE)
      .setFlip(p.flip_x, p.flip_y);
  }

  private pose(index: number): Pose {
    const f = this.match.fighters[index];
    if (f.action === 'idle') {
      const frame = this.idle[index].frame!;
      const image = CHARACTERS[f.who].images.find(
        (image) => image.index === frame.image,
      )!;
      return drawnPose(f, {
        ...frame,
        width: image.width,
        height: image.height,
      });
    }
    const pose = drawnPose(f, fighterPose(f));
    return f.who === 'delta' && f.branch === 17181
      ? skyBreakPose(pose, f.age)
      : pose;
  }

  update(_time: number, delta: number) {
    try {
      // Polled before the guard, inside the catch: a pad wrapper's own fault
      // takes the same error path as a failed draw rather than being lost.
      this.pollInput();
      this.refreshBattleMix();
      if (!this.ready || this.error || this.loading) return;
      if (this.select) {
        if (!this.frozen())
          this.clock.advance(delta, () => {
            // A screen that finished waits for what it opens to load.
            if (!this.select || this.loading) return;
            const [one, two] = this.readInputs();
            this.stepSelect(one, two);
          });
        if (this.select) {
          // The arena's frame stays under a screen, but what is drawn outside
          // the match's objects (an armour flash over the fighters, a phase's
          // aura, a dazed fighter's stars, a wake's streaks, the names a move
          // flashes) never outlives it: none of them would draw again, or fade,
          // under it.
          for (const shown of [
            ...this.flashSprites,
            ...this.auraSprites,
            ...this.starSprites,
            ...this.streakSprites,
            ...this.nameTexts,
          ])
            shown.setVisible(false);
          this.drawSelect();
          this.report();
          return;
        }
      }
      if (!this.frozen() && !this.match.resultReady)
        this.clock.advance(delta, () => {
          // The match is over once it opens a screen or loads the next.
          if (this.select || this.loading) return;
          if (this.match.packHold(this.packReady)) {
            this.clock.reset();
            // The wait is not `loading`: no tick reads input, so a press
            // made now must not surface when the art lands.
            this.seatWait = true;
            for (const input of this.inputs) input.clear();
            return;
          }
          // The resume is a boundary too: the frame that opens the gate
          // drops what was pressed while it was shut.
          if (this.seatWait) {
            this.seatWait = false;
            for (const input of this.inputs) input.clear();
          }
          // A local VS gives each human its own word, so the second seat
          // reads its own player (HPA-1219); solo play keeps the OR.
          const frozen = this.match.fighters.map((f) => f.hitStop > 0);
          const { round } = this.match;
          if (this.match.versus) {
            const [one, two] = this.readInputs();
            this.match.step(one, two, this.packReady);
          } else {
            const controls = this.controls();
            this.match.step(
              Object.fromEntries(
                [...controls].map((control) => [control, true]),
              ),
              undefined,
              this.packReady,
            );
          }
          // HPA-771: each tick's facts are delivered here, at once, before
          // a screen transition, a next battle or a later tick — never
          // accumulated for the frame's end.
          this.deliver(this.match.drainFacts());
          if (this.match.round !== round) this.resetIdle();
          this.roundPalettes();
          if (this.match.resultReady) this.matchOver();
          this.playMatchSounds();
          for (const index of letteringSounds(this.match))
            this.play(`kgt-sound-${index}`);
          this.idle.forEach((vm, i) => {
            const f = this.match.fighters[i];
            if (!f.present || frozen[i] || f.hitStop > 0) return;
            if (f.action !== 'idle') {
              this.idling[i] = false;
              return;
            }
            // Entering action 1 starts its program again (0x410cf0).
            if (vm.ended || !this.idling[i])
              this.idle[i] = this.match.idleVM(f, vm.seed);
            this.idling[i] = true;
            this.idle[i].life = f.hp;
            this.idle[i].lifeLine = this.match.idleLifeLine();
            this.idle[i].tick();
            for (const index of this.idle[i].sounds.splice(0))
              this.play(`${f.who}-sound-${index}`, i);
          });
        });
      for (const axis of ['x', 'y'] as const) {
        const quake = this.match.quake[axis];
        if (quake !== this.quake[axis] && quake)
          this.shake[axis] = { ...quake, offset: 0, left: quake.frames };
        // ponytail: the source's type-4 shake draws from the shared rand
        // (0x417a22) once per drawn frame, so its later rolls depend on the
        // display rate; this one keeps its own so the 10 ms match stays
        // deterministic.
        stepShake(this.shake[axis], this.frame, () =>
          Math.floor(Math.random() * 32768),
        );
      }
      this.quake = this.match.quake;
      // World objects draw at their position less the scroll and the shake
      // (0x40d82f); viewport objects and the HUD do not move.
      this.cameras.main.setScroll(
        this.match.cameraX + this.shake.x.offset * ART_SCALE,
        this.match.cameraY + this.shake.y.offset * ART_SCALE,
      );
      // A stage object draws its display's top left at its offset, less the
      // scroll times its start record's percentages (0x40da41–0x40dcf3), so
      // a 0% one stays on the screen. It adds the shake whole (0x40da94),
      // moving opposite the world objects, where Phaser takes it from the
      // camera scaled by the percentages.
      const { layers } = this.match;
      const setup = 2 + STAGES[this.match.stage].objects.length;
      const shake = {
        x: this.shake.x.offset * ART_SCALE,
        y: this.shake.y.offset * ART_SCALE,
      };
      this.pool(this.layerSprites, layers.length).forEach((sprite, index) => {
        const layer = layers[index];
        sprite.setVisible(!!layer && layer.age >= 0);
        if (!layer || layer.age < 0) return;
        const pose = animationFrame(layer.clip, layer.age, layer.who);
        const { x, y } = layer.stage!;
        this.paint(sprite, pose, layer.color, layer.who)
          .setOrigin(0)
          .setDepth(objectDepth(layer, setup))
          .setScrollFactor(x / 100, y / 100)
          .setPosition(
            layer.x + pose.dx * ART_SCALE + shake.x * (1 + x / 100),
            layer.y +
              (920 + pose.dy - 4.8 * y) * ART_SCALE +
              shake.y * (1 + y / 100),
          )
          .setFlip(pose.flip_x, pose.flip_y);
      });
      const corpsesSettled = this.snapshotCorpses();
      if (this.match.streamsReinforcements) {
        const keep = this.streamedPackKeep();
        const reclaimable = this.match.corpses.some(
          (corpse) =>
            this.players.has(corpse.fighter.who) &&
            !keep.has(corpse.fighter.who),
        );
        if (corpsesSettled || reclaimable) this.unloadPlayers(keep, true);
        this.sweepRetiredSounds(keep);
        this.prefetchLookahead();
      } else this.sweepRetiredSounds();
      while (this.corpseShadows.length < this.match.corpses.length)
        this.corpseShadows.push(
          this.add.ellipse(0, GROUND - 1, 94, 13, 0x171311, 0.3),
        );
      this.pool(this.corpseSprites, this.match.corpses.length).forEach(
        (sprite, index) => {
          const corpse = this.match.corpses[index];
          const texture = corpse && this.corpseTextures[index];
          sprite.setVisible(Boolean(corpse && texture));
          this.corpseShadows[index]?.setVisible(Boolean(corpse && texture));
          if (!corpse || !texture) return;
          const f = corpse.fighter;
          const pose = drawnPose(f, fighterPose(f));
          const p = fighterPlacement(
            f.who,
            pose,
            f.x / ART_SCALE,
            (GROUND + f.y) / ART_SCALE,
            (pose.held ? (f.held?.holder?.facing ?? f.facing) : f.facing) ===
              -1,
          );
          sprite
            .setTexture(texture)
            .setBlendMode(
              corpse.color.mode === 2
                ? Phaser.BlendModes.ADD
                : Phaser.BlendModes.NORMAL,
            )
            .setAlpha(
              corpse.color.mode === 1 ? 0.5 : 1 - corpse.color.fade / 32,
            )
            .setDepth(depthOf(f.z, corpse.order))
            .setOrigin(0)
            .setScale(ART_SCALE * p.scale)
            .setPosition(p.left * ART_SCALE, p.top * ART_SCALE)
            .setFlip(p.flip_x, p.flip_y);
          this.corpseShadows[index]
            .setPosition(f.x, GROUND - 1)
            .setAlpha(Math.max(0.1, 0.3 + f.y / 1000));
        },
      );
      this.growFighters(this.match.fighters.length);
      const overhead = this.pool(this.starSprites, this.sprites.length);
      this.sprites.forEach((sprite, i) => {
        const f = this.match.fighters[i];
        const star = overhead[i];
        const above = f?.present && f.shown ? stars(f) : undefined;
        star.setVisible(!!above);
        // A story's player draws once it has entered and shown a display.
        if (!f?.present || !f.shown) {
          sprite.setVisible(false);
          this.shadows[i].setVisible(false);
          this.blacks[i].setVisible(false);
          return;
        }
        const original = this.pose(i);
        const reaction = hitReaction(f, original);
        // A reaction can select a fresh drawing after the original was armoured.
        const pose = reaction ? armourPose(f, reaction.pose) : original;
        // Authored (HPA-1009): an authored fighter who shows nothing (DELTA's
        // CRASH INTRUDE, off the screen) casts no shadow.
        this.shadows[i].setVisible(
          !(f.who in AUTHORED && isBlank(pose, f.who)),
        );
        // A held pose places by its holder's facing.
        const by = f.caught;
        const holder =
          f.held?.holder ??
          (by && !('clip' in by) ? by : this.match.fighters[1 - i]) ??
          f;
        const p = fighterPlacement(
          f.who,
          pose,
          f.x / ART_SCALE,
          (GROUND + f.y) / ART_SCALE,
          (pose.held ? holder : f).facing === -1,
        );
        // Cut planted fighters and HEAVEN PIERCER's descent at the floor line.
        const sink =
          (sunk(f, pose.height) ||
            piercerSink(f, pose.height, this.match.fighters)) * p.scale;
        this.sinks[i] = sink;
        // Phaser's Canvas renderer mirrors a cropped, flipped image twice,
        // once for the crop and once for the flip, so a left-facing sunk
        // fighter lands a pose width to the right of its hole (HPA-1269).
        // Neither the order of setFlip and setCrop nor the crop's x changes
        // it; WebGL mirrors once and needs no shift. Drop this when Phaser's
        // batchSprite stops mirroring twice.
        const back =
          sink && p.flip_x && this.game.renderer.type === Phaser.CANVAS
            ? pose.width * p.scale
            : 0;
        // Rotate around the drawing's centre, restoring the usual top-left
        // origin as soon as a reaction ends or is interrupted.
        const pivot = reaction?.angle ? 0.5 : 0;
        // SHUWA's chest lamp shows his clock (HPA-1356), and DELTA's full
        // recall glows white (HPA-1010).
        this.paint(
          sprite,
          pose,
          glow(f) ?? this.faded(f, i),
          f.who,
          this.palettes[i],
          colorSwap(this.match, f),
        )
          .setDepth(depthOf(f.z, i))
          .setScale(ART_SCALE * p.scale)
          .setOrigin(pivot)
          .setRotation(reaction?.angle ?? 0)
          .setPosition(
            (p.left - back + pivot * pose.width * p.scale) * ART_SCALE,
            (p.top + sink + pivot * pose.height * p.scale) * ART_SCALE,
          )
          .setFlip(p.flip_x, p.flip_y);
        if (sink)
          sprite.setCrop(
            0,
            0,
            pose.width,
            Math.max(0, ((GROUND + f.y) / ART_SCALE - p.top - sink) / p.scale),
          );
        else sprite.setCrop();
        // Daze stars sit above the sprite. The gale halo follows the crown
        // even when SAIBA leans forward or raises her sword above her head.
        if (above) {
          const head =
            above.atHead && CHARACTERS.saiba.headPivots?.[pose.image];
          const x = head
            ? (p.left + (p.flip_x ? pose.width - head[0] : head[0]) * p.scale) *
              ART_SCALE
            : f.x;
          const y = head
            ? (p.flip_y ? pose.height - head[1] : head[1]) * p.scale
            : 0;
          this.place(
            star
              .setDepth(depthOf(Math.min(127, f.z + 1), HUD_ORDER))
              .setScrollFactor(1),
            above.who,
            animationFrame(above.clip, above.age, above.who),
            x,
            sprite.y + (y - STARS_RISE) * ART_SCALE,
            1,
          );
          if (above.who === 'saiba' && above.clip === 19132) {
            // FEAR NOT's lone glint orbits the dazed fighter's crown.
            const angle = above.age * 0.14;
            star.x += 37 * ART_SCALE * Math.sin(angle);
            star.y -= (14 + 9 * Math.cos(angle)) * ART_SCALE;
          }
          star.setAlpha(above.alpha);
        }
        const { shown } = f.black;
        if (shown === 'none') this.blacks[i].setVisible(false);
        else
          this.place(
            this.blacks[i],
            f.who,
            BLACK[f.who][shown],
            327 * ART_SCALE,
            498 * ART_SCALE,
            1,
            undefined,
            this.palettes[i],
          );
        const shadow = this.shadows[i];
        shadow
          .setPosition(f.x, GROUND - 1)
          .setAlpha(Math.max(0.1, 0.3 + f.y / 1000));
      });
      const { effects } = this.match;
      this.pool(this.effectSprites, effects.length).forEach((sprite, index) => {
        const effect = effects[index];
        // The draw lists only the objects alive at the tick's start
        // (0x404df1), and one yet to step has no display.
        sprite.setVisible(!!effect && effect.age >= 0);
        if (!effect || effect.age < 0) return;
        // A pooled sprite may have drawn a VS portrait or a rotated sweep.
        if (sprite.isCropped) sprite.setCrop();
        sprite.setScale(ART_SCALE).setRotation(0);
        if (
          olderCount(effect, effects) ||
          timedHidden(effect, this.match.fighters[effect.owner])
        ) {
          sprite.setVisible(false);
          return;
        }
        const card = commanderCard(effect);
        if (card) {
          if (card === 'layer') sprite.setVisible(false);
          else
            drawCommanderCard(
              this,
              sprite.setDepth(objectDepth(effect, setup)),
              card,
              this.paletted(
                2003,
                'fivetimes',
                this.paletteOf(effect.who, effect.owner),
              ),
              effect.age,
            );
          return;
        }
        const accent = deltaAccent(effect);
        if (accent) {
          this.paint(
            sprite,
            accent.pose,
            this.faded(effect, effect.owner),
            effect.who,
            this.paletteOf(effect.who, effect.owner),
          )
            .setDepth(
              Math.max(objectDepth(effect, setup), depthOf(FIGHTER_Z + 2, 0)),
            )
            .setScrollFactor(1)
            .setOrigin(0.5)
            .setScale(accent.scaleX * ART_SCALE, accent.scaleY * ART_SCALE)
            .setPosition(accent.x, GROUND + accent.y)
            .setFlip(effect.facing === -1, false)
            .setRotation(accent.angle);
          return;
        }
        // Viewport objects (op 0x04 flag 0x40) ignore the camera.
        // Authored (HPA-1080): a called afterimage holds the drawing it waited
        // in until it sets off (rules/wake.ts).
        const pose =
          dashPose(effect) ??
          animationFrame(effect.clip, effect.age, effect.who);
        if (this.vsPortrait(sprite, effect, pose)) {
          sprite.setDepth(objectDepth(effect, setup));
          return;
        }
        // A KGT object draws its display's top left at its offset (0x40d39b),
        // with no player's fader or palette.
        if (effect.who === 'kgt') {
          const shift = deltaCountShift(
            effect,
            effects,
            this.cameras.main.scrollX,
          );
          // Additive lettering loses its outline over the white rays.
          const color =
            effect.glyphOf?.striker === 'delta' ? NORMAL_COLOR : effect.color;
          this.paint(sprite, pose, color, effect.who)
            .setDepth(objectDepth(effect, setup))
            .setScrollFactor(1)
            .setOrigin(0)
            .setFlip(false, false)
            .setPosition(
              effect.x + pose.dx * ART_SCALE + shift,
              GROUND +
                effect.y +
                pose.dy * ART_SCALE -
                Math.min(24 * ART_SCALE, Math.abs(shift) * 2),
            );
          return;
        }
        this.place(
          sprite
            .setDepth(objectDepth(effect, setup))
            .setScrollFactor(effect.screen ? 0 : 1),
          effect.who,
          pose,
          effect.x,
          effect.screen ? effect.y : GROUND + effect.y,
          effect.facing,
          this.faded(effect, effect.owner),
          this.paletteOf(effect.who, effect.owner),
          // ZENKA's Clothes off spawns the other half of SAIBA's body.
          effect.who === 'saiba' && pose.image === 421 ? 'saiba' : undefined,
          effect.who === 'shuwa' && pose.image === 421
            ? colorSwap(this.match, this.match.fighters[effect.owner])
            : undefined,
        );
        fadeVoltekka(effect, sprite);
      });
      // His armour's flash (HPA-1008, rules/armour.ts) is no object of the
      // match's: the frame the fighter's own state gives, over him (in front
      // of the fighters, one plane up as a spawn flagged "in front" is),
      // following him on the crystal it started on.
      this.pool(this.flashSprites, this.match.fighters.length).forEach(
        (sprite, i) => {
          const f = this.match.fighters[i];
          const flash = f?.present && f.shown ? overlay(f) : undefined;
          sprite.setVisible(!!flash);
          if (!f || !flash) return;
          this.place(
            sprite
              .setDepth(depthOf(Math.min(127, f.z + 1), HUD_ORDER))
              .setScrollFactor(1),
            f.who,
            flash.pose,
            f.x + f.facing * flash.x * ART_SCALE,
            GROUND + f.y + (flash.y + (this.sinks[i] ?? 0)) * ART_SCALE,
            f.facing,
            drawnColor(
              NORMAL_COLOR,
              f.fader,
              this.frame,
              Math.floor(Math.random() * 100),
            )[1],
            this.paletteOf(f.who, i),
          );
        },
      );
      // The aura of a fighter's phase (HPA-1010, rules/phase.ts) is no object of
      // the match's either: the frame his state gives, behind him, from his
      // feet, as much of it as shows while it fades out.
      this.pool(this.auraSprites, this.match.fighters.length).forEach(
        (sprite, i) => {
          const f = this.match.fighters[i];
          const shown = f?.present && f.shown && this.sprites[i].visible;
          const behind = shown && !inCrashFlight(f) ? aura(f) : undefined;
          sprite.setVisible(!!behind);
          if (!f || !behind) return;
          this.place(
            sprite
              .setDepth(depthOf(Math.max(10, f.z - 1), i))
              .setScrollFactor(1),
            f.who,
            behind.pose,
            f.x,
            GROUND + f.y,
            f.facing,
            NORMAL_COLOR,
          );
          sprite.setAlpha(behind.alpha);
        },
      );
      // Each object draws its afterimages, oldest first, just before itself
      // (0x40cd15–0x40d4cf).
      const afterimages = [...this.match.fighters, ...effects].flatMap(
        (actor, index) => {
          const { trail } = actor;
          if (!trail) return [];
          const object = 'clip' in actor ? actor : null;
          if (object && this.skillEffects.replacesSpark(object)) return [];
          const depth = object
            ? objectDepth(object, setup)
            : this.sprites[index].depth;
          const skipped = trail.spec.count - trail.samples.length;
          const owner = object?.owner ?? index;
          return trail.samples.map((sample, i) => ({
            ...sample,
            who: actor.who,
            fighter: 'clip' in actor ? undefined : actor.who,
            palette: this.paletteOf(actor.who, owner),
            depth: depth - 1e-8 + i * 1e-10,
            screen: object?.screen ?? false,
            color: afterimageColor(
              trail,
              skipped + i,
              this.faded(actor, owner),
            ),
          }));
        },
      );
      // Draw DELTA’s attack trail and the waiting copies from rules/wake.ts
      // behind the fighters, using their original poses and palettes.
      const waiting = this.match.fighters.flatMap((f, index) =>
        (f.who === 'delta' ? deltaImages(f) : wakeImages(f)).map(
          (image, i) => ({
            ...image,
            who: f.who,
            fighter: f.who,
            palette: this.paletteOf(f.who, index),
            depth: depthOf(FIGHTER_Z - 2, index) + i * 1e-10,
            screen: false,
          }),
        ),
      );
      const stills: ((typeof afterimages)[number] & { alpha?: number })[] = [
        ...waiting,
        ...afterimages,
      ];
      this.pool(this.trailSprites, stills.length).forEach((sprite, index) => {
        const image = stills[index];
        sprite.setVisible(!!image);
        if (!image) return;
        this.place(
          sprite.setDepth(image.depth).setScrollFactor(image.screen ? 0 : 1),
          image.who,
          image.pose,
          image.x,
          image.screen ? image.y : GROUND + image.y,
          image.facing,
          image.color,
          image.palette,
          image.fighter,
        );
        if (image.alpha !== undefined)
          sprite.setAlpha(sprite.alpha * image.alpha);
      });
      this.drawStreaks(effects, setup);
      this.skillEffects.draw(this.match, this.effectSprites);
      this.piercer.draw(
        this.match.fighters,
        this.sprites,
        this.shadows,
        (image) => this.imageKey('toppa', image),
      );
      this.drawLifeBars();
      this.drawNames();
      this.frame++;
      this.updateHud?.(this.match, this.liveEnemiesRemaining);
      this.publishE2EChaos();
      this.report();
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
      this.paused = true;
      this.report();
    }
  }

  // The screen up is the story's own — its 1P select, the mode select it
  // opened, a demo or the continue screen — which steps back into the
  // runner, so the session a finished battle left is still alive. Any
  // other ends it.
  private storyScreen() {
    return (
      this.select instanceof StoryDemo ||
      this.select instanceof Continue ||
      this.select instanceof ModeSelect ||
      (this.select instanceof CharacterSelect && this.select.story)
    );
  }

  // The one count the canvas tag and GameStatus.enemiesRemaining share
  // (HPA-770): the live battle's own, undefined the moment it is not the
  // live one — a screen sits over it, a screen's load runs, or a newer
  // match is on the wire. Every transition below re-reads it, so both
  // outputs hide together; report()'s value and the updateHud call's are
  // the same expression.
  private get liveBattle() {
    return (
      !this.select &&
      !this.demoRequest &&
      (!this.wanted || this.wanted === this.match)
    );
  }
  private get liveEnemiesRemaining() {
    return this.liveBattle ? this.match.enemiesRemaining : undefined;
  }

  // The screen up (HPA-1223): the battle when no screen sits over it.
  private get screen(): NonNullable<GameStatus['screen']> {
    if (!this.select) return 'battle';
    if (this.select instanceof Title) return 'title';
    if (this.select instanceof CharacterSelect) return 'character select';
    if (this.select instanceof ModeSelect)
      return this.select.stage ? 'route select' : 'mode select';
    if (this.select instanceof StoryDemo) return 'story demo';
    return 'continue';
  }

  // Playwright-only scene access; production builds leave this undeclared
  // constant guarded away.
  private publishE2EChaos() {
    if (typeof __SCWU_E2E__ === 'undefined' || !__SCWU_E2E__) return;
    /* v8 ignore next 2 -- only the Playwright bundle defines this branch */
    (globalThis as typeof globalThis & { __scwuScene?: unknown }).__scwuScene =
      this;
  }

  private report(events?: AchievementFact[]) {
    const [a] = this.match.fighters;
    const b = this.match.rival ?? this.match.fighters[1] ?? a;
    // A story battle's result goes once the story moves on.
    const over = this.match.resultReady && !(this.select && this.match.battle);
    const status: GameStatus = {
      ready: this.ready,
      paused: this.frozen(),
      hp: [a.hp, b.hp],
      life: [a.maxHp, b.maxHp],
      seconds: this.match.seconds,
      // Zoma's moves are source actions, named by number.
      action:
        a.action === 'script'
          ? `action ${a.branch}`
          : a.action.replace(/([A-Z])/g, ' $1'),
      roundActive: this.match.roundActive,
      winner: this.match.winner,
      matchWinner: over ? this.match.matchWinner : null,
      error: this.error,
      selecting: !!this.select,
      fighters: [this.fighter, this.opponent],
      stage: this.home ?? this.stage,
      story: !this.select && !!this.match.battle,
      // The requested match's mode while it loads, so a pick mid-load
      // compares against what is coming, not the match it replaces. A
      // finished story battle kept under a screen that ends its session
      // reports the free practice a reset resolves 'story' to.
      mode:
        this.wanted?.mode ??
        (this.match.mode === 'story' && this.select && !this.storyScreen()
          ? 'practice'
          : this.match.mode),
      // The pending match's own snapshot, so a still-visible select during
      // its load cannot report the session's join over it; off the match,
      // the select's join (HPA-1219).
      versus:
        this.wanted?.versus ?? (this.select ? this.joined : this.match.versus),
      music: this.music,
      cheated: this.runCheated,
      padIds: [this.padIds[0], this.padIds[1]],
      formFlip:
        this.select instanceof CharacterSelect &&
        !!this.select.chip(this.select.joined ? 0 : this.select.active),
      // Only the live battle's own count — a screen over the old match or
      // a newer match mid-load announces nothing (HPA-770).
      enemiesRemaining: this.liveEnemiesRemaining,
      screen: this.screen,
      choice:
        this.select instanceof ModeSelect ? this.select.highlighted : undefined,
      loading: this.loading,
      // Seats and the reinforcement hold belong to the live match alone
      // (HPA-1223): a screen, a screen load or a superseding match hides
      // both with the count above.
      seats: this.liveBattle ? seatsOf(this.match) : undefined,
      seatWait: this.liveBattle ? this.seatWait : undefined,
    };
    // HPA-771: the events are transient — the ordinary snapshot alone is
    // remembered, so an unchanged report never replays them and a batch
    // still reaches App when nothing else changed.
    const serialized = JSON.stringify(status);
    // The published tuple is remembered either way: on the dedup path it is
    // the one already sent, so pollInput's comparison stays honest even when
    // a boundary report (setModal) published a newer tuple than the last poll.
    if (!events?.length && serialized === this.lastStatus) {
      this.reportedPadIds = [this.padIds[0], this.padIds[1]];
      return;
    }
    this.lastStatus = serialized;
    this.reportedPadIds = [this.padIds[0], this.padIds[1]];
    this.onStatus(
      events?.length ? { ...status, achievementEvents: events } : status,
    );
  }
}

// An exported title or select-screen image's size: a demo's ('t1', 't2',
// 'select'), the KGT's ('ui') or a player's.
const selectSizes = new Map<string, { width: number; height: number }>(
  [
    ...Object.entries(DEMOS).flatMap(([demo, { images }]) =>
      images.map((i) => [`${demo}-${i.index}`, i] as const),
    ),
    ...ui.images.map((i) => [`ui-${i.index}`, i] as const),
    ...Object.entries(CHARACTERS).flatMap(([who, { images }]) =>
      images.map((i) => [`${who}-${i.index}`, i] as const),
    ),
  ].map(([key, { width, height }]) => [key, { width, height }]),
);
const selectImage = (prefix: string, image: number) =>
  selectSizes.get(`${prefix}-${image}`);

export function createGame(
  parent: HTMLElement,
  onStatus: (status: GameStatus) => void,
  onMenu?: (edges: readonly RawPadEdge[]) => void,
  bindings: readonly [Binding, Binding] = DEFAULT_BINDINGS,
  // HPA-1223: App's parsed `?seed=` (runSeed.ts); undefined draws afresh.
  seed?: number,
) {
  const scene = new TrainingScene(onStatus, onMenu, bindings, seed);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: WIDTH,
    height: HEIGHT,
    backgroundColor: '#191c21',
    pixelArt: true,
    antialias: false,
    roundPixels: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [scene],
    banner: false,
    // The FixedClock catches up real elapsed time itself (bounded 250 ms a
    // frame); Phaser's delta smoothing clamps slow frames to the 60 fps
    // target — and to it for good while unfocused, as a throttled tab
    // stays — which would run the match in slow motion instead.
    fps: { smoothStep: false },
    // The art may come from another origin (the R2 bucket); WebGL refuses
    // those textures unless the request is CORS.
    loader: { crossOrigin: 'anonymous' },
  });
  return { game, scene };
}
