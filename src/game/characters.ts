// Each player's exported container data: Ryuko's (01 RYUKO.PLAYER), Zoma's
// (02 ZOMA.PLAYER), Kiki's (03 KIKI.PLAYER), Chung's (04 CHUNG.PLAYER),
// Amiro's (05 AMIRO.PLAYER), ANMC P's (06 ANMC P.PLAYER), Giant's
// (07 GIANT.PLAYER), G Suneo's (08 G SUNEO.PLAYER), Yo's (09 YO.PLAYER),
// SIN's (10 SIN.PLAYER), LIZARD's (11 LIZARD.PLAYER), KAY's (12 KAY.PLAYER),
// DIDO's (13 DIDO.PLAYER), SAKUYA's (14 SAKUYA.PLAYER), ALEX's
// (15 ALEX.PLAYER), SOU's (16 SOU.PLAYER), HISO's (17 HISO.PLAYER),
// ERUS's (18 ERUS.PLAYER), OS FENG's (19 OS FENG.PLAYER), SEAN's
// (20 SEAN.PLAYER), GON's (21 GON.PLAYER), KATE's (22 KATE.PLAYER),
// REMU's (23 REMU.PLAYER), REAR's (24 REAR.PLAYER), GIGI's
// (25 GIGI.PLAYER), SWW's (26 SWW.PLAYER), OGI's (27 OGI.PLAYER), ZIRO's
// (28 ZIRO.PLAYER), MASA's (29 MASA.PLAYER), 3-TIMES's (30
// 3-TIMES.PLAYER), ZENKA's (31 ZENKA.PLAYER), Z-MEGA's (32 Z-MEGA.PLAYER),
// ALPHA's (33 ALPHA.PLAYER), SHIN-Z's (34 SHIN-Z.PLAYER), ZAKU's (35
// ZAKU.PLAYER), PAC-HELO's (36 PAC-HELO.PLAYER), GOLF's (37 GOLF.PLAYER),
// ASURA's (38 ASURA.PLAYER), TTRO's (39 TTRO.PLAYER), ASTROMAN's (40
// ASTROMAN.PLAYER), YINAN's (41 YINAN.PLAYER), AYA's (42 AYA.PLAYER),
// DoraEmon's (46 B6.PLAYER), RARIO's (47 RARIO.PLAYER) and TRAINING's (48
// TRAINING.PLAYER); each authored fighter's, which has no file of its own
// (a donor's export with its own drawings, export_authored); and each
// stage's objects, images and track.
import ryuko from './generated/assets.json';
import zoma from './generated/zoma.json';
import kiki from './generated/kiki.json';
import chung from './generated/chung.json';
import amiro from './generated/amiro.json';
import anmc from './generated/anmc.json';
import giant from './generated/giant.json';
import suneo from './generated/suneo.json';
import yo from './generated/yo.json';
import sin from './generated/sin.json';
import lizard from './generated/lizard.json';
import kay from './generated/kay.json';
import dido from './generated/dido.json';
import sakuya from './generated/sakuya.json';
import alex from './generated/alex.json';
import sou from './generated/sou.json';
import hiso from './generated/hiso.json';
import erus from './generated/erus.json';
import feng from './generated/feng.json';
import sean from './generated/sean.json';
import gon from './generated/gon.json';
import kate from './generated/kate.json';
import remu from './generated/remu.json';
import rear from './generated/rear.json';
import gigi from './generated/gigi.json';
import sww from './generated/sww.json';
import ogi from './generated/ogi.json';
import ziro from './generated/ziro.json';
import masa from './generated/masa.json';
import times from './generated/times.json';
import zenka from './generated/zenka.json';
import zmega from './generated/zmega.json';
import alpha from './generated/alpha.json';
import shinz from './generated/shinz.json';
import zaku from './generated/zaku.json';
import pachelo from './generated/pachelo.json';
import golf from './generated/golf.json';
import asura from './generated/asura.json';
import ttro from './generated/ttro.json';
import astroman from './generated/astroman.json';
import yinan from './generated/yinan.json';
import aya from './generated/aya.json';
import dora from './generated/dora.json';
import rario from './generated/rario.json';
import training from './generated/training.json';
import shuwa from './generated/shuwa.json';
import toppa from './generated/toppa.json';
import delta from './generated/delta.json';
import fivetimes from './generated/fivetimes.json';
import saiba from './generated/saiba.json';
import stages from './generated/stages.json';
import { AUTHORED_SETTINGS } from './authored';
import type { Color } from './animations';
import type { CpuEntry } from './cpu';
import type { Stage } from './stages';

// The roster, the one list of fighters: every fighter's export, imported
// once, which commands.ts, cpu.ts and animations.ts read their tables from. The
// originals' own tables stay in their modules, recovered fact by fact;
// an authored fighter (art/<key>/game/spec.json, art/README.md) keeps its
// settings in its spec instead (authored.ts), so a new one is its folder, its
// import and its key in the object passed to partitionAvailableAuthored, its
// tests and its guide page. That helper drops a preview's {} stub for a
// fighter main's export lacks yet (OMITTED_AUTHORED) before CHARACTERS is
// built.
export const ORIGINALS = {
  ryuko,
  zoma,
  kiki,
  chung,
  amiro,
  anmc,
  giant,
  suneo,
  yo,
  sin,
  lizard,
  kay,
  dido,
  sakuya,
  alex,
  sou,
  hiso,
  erus,
  feng,
  sean,
  gon,
  kate,
  remu,
  rear,
  gigi,
  sww,
  ogi,
  ziro,
  masa,
  times,
  zenka,
  zmega,
  alpha,
  shinz,
  zaku,
  pachelo,
  golf,
  asura,
  ttro,
  astroman,
  yinan,
  aya,
  dora,
  rario,
  training,
};
// HPA-1075: a Workers preview that adds an authored fighter has main's export,
// which lacks it, so fetch-generated.sh stubs it as {}. Every real export is a
// non-empty object.
export const isGeneratedStub = (data: unknown): boolean =>
  data === null ||
  data === undefined ||
  typeof data !== 'object' ||
  Array.isArray(data) ||
  Object.keys(data).length === 0;
export const partitionAvailableAuthored = <T extends Record<string, unknown>>(
  entries: T,
): { available: T; omitted: ReadonlySet<string> } => {
  const available: Record<string, unknown> = {};
  const omitted = new Set<string>();
  for (const [key, data] of Object.entries(entries))
    if (isGeneratedStub(data)) omitted.add(key);
    else available[key] = data;
  return { available: available as T, omitted };
};
const authored = partitionAvailableAuthored({
  shuwa,
  toppa,
  delta,
  fivetimes,
  saiba,
});
export const AUTHORED = authored.available;
// Empty outside a preview build; only stubbed fighter keys inside one.
export const OMITTED_AUTHORED: ReadonlySet<string> = authored.omitted;
export type Original = keyof typeof ORIGINALS;
export type Authored = keyof typeof AUTHORED;
export type Who = Original | Authored;
export const CHARACTERS = { ...ORIGINALS, ...AUTHORED };
// Each other fighter's export: Ryuko's keys, and the twins pairing its victim
// actions with hers (export_fighter). The export declares it for each file
// (*.d.json.ts), since inferring every fighter's JSON took most of the type
// check.
export type FighterData = typeof ryuko & {
  headPivots?: Partial<
    Record<number, [x: number, y: number, collarLift?: number]>
  >;
  expressions?: Partial<
    Record<number, import('./saibaExpression').SaibaExpression>
  >;
  // The win's and draw's timelines when they roll, test or move
  // (export_fighter).
  resultScripts: Partial<Record<'win' | 'draw', string>>;
  twins: Record<string, number>;
  aliases: Record<string, number>;
  counters: Record<string, [number, number, number][]>;
  neutralTests: Record<string, GlobalTest[]>;
  // The authored sound indices that carry spoken lines and battle cries.
  voiceSounds?: Partial<Record<number, 'line' | 'reaction'>>;
  // Authored (HPA-1081): some of his sound events mark their playback a line
  // (`voice`), so he is mixed as a voiced fighter (scene.ts).
  markedLines?: true;
  // Authored (HPA-1011): the volume (0 to 1) the mixer plays some of its
  // sounds at, against the rest of the cast's.
  soundVolumes?: Record<number, number>;
  // Authored (HPA-1356): SHUWA's chest lamp, a three-minute clock, and the
  // colour swaps it shows on his drawings (export_authored).
  lamp?: Lamp;
  swaps?: Swaps;
  hitImpact?: {
    flinches: [number, number];
    chain: import('./animations').Pose[][];
    heavy: import('./animations').Pose[];
  };
  // Authored (HPA-1357): a second body, which the match plays by rules/giant.ts.
  form?: Form;
  // Authored (HPA-1008): an armour he wears while he attacks or defends
  // (rules/armour.ts).
  armour?: Armour;
  // Authored (HPA-1009): a guard that walks (rules/guardwalk.ts).
  guardWalk?: GuardWalk;
  // Authored (HPA-1009): a move memory, and the catch it gives (rules/memory.ts).
  memory?: MoveMemory;
  // Authored (HPA-1010): a phase at a life mark (rules/phase.ts).
  phase?: PhaseSpec;
  // Authored (HPA-1010): an afterimage that plays one of his moves again
  // (rules/echo.ts).
  echo?: EchoSpec;
  // Authored (HPA-1080): afterimages he leaves and calls (rules/wake.ts).
  wake?: WakeSpec;
};
// SHUWA's lamp (rules/clock.ts): `minutes` minutes of `minute` ticks, the
// minutes gone kept as `step` each in his variable `variable` for his
// scripts' tests; the actions that start it (`skills`); the objects whose
// boxes hit harder while red (`boost`), skill damage while dark
// (`darkPercent`), and the beep as it turns red (HPA-1307).
export type Lamp = {
  variable: number;
  step: number;
  minutes: number;
  minute: number;
  skills: number[];
  boost: Record<string, number>;
  darkPercent: number;
  beep?: number;
};
// A fighter's colour swaps by name (scene.ts): each pair's first colour drawn
// as its second, on the drawings in `images`. A rule picks which shows
// (rules/index.ts).
export type Swaps = {
  images: number[];
  colors: Record<string, [number, number][]>;
  // Authored (HPA-1267): the swap its timed state wears (rules/timed.ts).
  state?: string;
};
// A fighter's second body (HPA-1357, rules/giant.ts), by the keys of the scripts
// it plays: the move that grows into it (`grow`, which the form starts as it
// runs out), its stance, its steps forward and back (two each, taken in turn),
// what the punch and kick keys play, and what plays as it ends (`shrink`).
export type Form = {
  grow: number;
  stance: number;
  walk: [number, number];
  back: [number, number];
  punch: number;
  kick: number;
  shrink: number;
};
// A fighter's armour (rules/armour.ts; spec.json `armour`): `twins` has, for each
// image of a plain body drawing, the image of the twin it is drawn as while the
// armour is on and what moves the twin onto the plain drawing's place (dx
// unflipped, dy, dx flipped) and its width and height; `hurt` the images of his
// reactions to a hit, which put it off; `linger` the ticks it stays on after
// the last tick he shows anything else; `flash` the two objects (set flash,
// closing and opening) whose drawings play over him as it goes on and off, and
// the point (x, y, source px from him) they take when the drawing he shows has
// no crystal; `crystals` for each image its crystal's pixel (x, y from the
// image's top left), which the flash goes to.
export type Armour = {
  twins: Record<string, [number, number, number, number, number, number]>;
  hurt: number[];
  linger: number;
  flash: { on: number; off: number; x: number; y: number };
  crystals: Record<string, [number, number]>;
};
type Parry = { stance: number; ticks: number; strike: number };

// A fighter's move memory (HPA-1009, rules/memory.ts; spec.json `memory`): how
// many moves it keeps (`slots`), how many times one must open it to count as
// learned (`learnAt`), the scripts of what it answers a learned move with
// (`riposte`, whose first box is how far it reaches), the effect it shows at a
// catch (`spark`) and the one at a cut or turned-aside one (`slash`), the move
// it plays there from a plain stand (`swipe`), the sounds of a move learned
// (`chime`), of a catch or a strike turned aside (`clang`), of an object cut
// (`cut`) and of the shards he holds starting to burn (`burn`) and, if its
// drawings show it, the swap its drawings wear while it is not free (`tell`),
// and, if the fighter has a full recall (HPA-1010), its settings (`recall`).
export type MoveMemory = {
  slots: number;
  learnAt: number;
  riposte: number;
  spark: number;
  slash: number;
  swipe: number;
  chime: number;
  clang: number;
  cut: number;
  burn: number;
  tell?: string;
  recall?: FullRecallSpec;
  parry?: Parry;
  stockParry?: Parry;
};
// A fighter's full recall (HPA-1010, rules/memory.ts; spec.json
// `memory.recall`): for `ticks` ticks every move counts as learned, and it
// always ends in `payback`, the script the rule enters once the time is out
// (or a move enters earlier). It may start only while his life is above
// `above` (native life points). The shards flash for `flash` ticks as the
// payback begins, which adds `bonus` to its damage for each move caught (up to
// `max`). While it runs the drawings wear the swap `swap` (one of the
// fighter's `swaps`) and the colour `glow` (op 0x23's).
export type FullRecallSpec = {
  ticks: number;
  above: number;
  payback: number;
  flash: number;
  bonus: number;
  max: number;
  swap: string;
  glow: Color;
};
// A fighter's phase at a life mark (HPA-1010, rules/phase.ts; spec.json
// `phase`): when a hit takes his life to `at` (native life points) or below, and
// does not knock him out, once a round, he runs the script `move` as soon as he
// is able, nothing hitting him meanwhile, and the script's `phase` event puts
// him in the phase until the round ends. In it, if the spec says so: his gauge is
// topped up to `stocks`; his drawings wear the colour `tint` (op 0x23's) and the
// swap `swap` (one of his `swaps`, combined with the one another rule asks for)
// and the object `aura` plays behind him; his move memory keeps `memory.slots`
// moves and learns at `memory.learnAt`; he cannot guard (`guard` false); he
// walks at `walk` (the source's raw speed, as a walk's op 0x01 writes it) and,
// with `armour`, keeps his armour on; and his CPU plays the table `cpu`.
export type PhaseSpec = {
  at: number;
  move: number;
  stocks?: number;
  tint?: Color;
  swap?: string;
  aura?: number;
  memory?: { slots: number; learnAt: number };
  guard?: boolean;
  walk?: number;
  armour?: boolean;
  cpu?: CpuEntry[];
};
// A fighter's afterimage (HPA-1010, rules/echo.ts; spec.json `echo`): for
// `window` ticks after he leaves one of the `moves` (or while he plays it) he
// may leave one that plays it again, as far as he took it, for `damage` percent
// of each hit's damage, drawn with the colour `tint` (op 0x23's). A move is its
// `steps`, the scripts it plays in the order he enters them (a chain's three, a
// skill's three), the first of them one of its `starts`; `variants` are the
// other scripts of it that he may be playing (a step's hit and guard branches);
// and `ready` says, by script, how many ticks into it he may enter the command
// (a move that takes him off the screen is not entered until he lands).
export type EchoMove = {
  starts: number[];
  steps: number[];
  variants?: number[];
  ready?: Record<number, number>;
};
export type EchoSpec = {
  window: number;
  damage: number;
  tint: Color;
  moves: EchoMove[];
};
// A fighter's wake (HPA-1080, rules/wake.ts; spec.json `wake`): at most `most`
// still afterimages wait, each for `ticks` ticks, the last `fade` of them fading
// out, with one left no sooner than `gap` ticks after another by an event that
// asks it. Called, each dashes at `speed` (source velocity) `spacing` ticks
// after the one before, hitting with `box`; it is drawn with the colour `tint`
// (op 0x23's), by the script `dash`, with the script `streak` behind it.
// Optional (HPA-1081): `faster` scales the motion of his `scripts` while the
// fighter's timed state runs, and `sounds` are the numbers of the sounds one
// left and a call play.
export type WakeSpec = {
  most: number;
  ticks: number;
  gap: number;
  speed: number;
  spacing: number;
  fade: number;
  tint: Color;
  box: { x: number; y: number; w: number; h: number; kind: number };
  dash: number;
  streak: number;
  faster?: { scale: number; scripts: number[] };
  sounds?: { leave: number; return: number };
};
// A fighter's guard that walks (HPA-1009, rules/guardwalk.ts; spec.json
// `guardWalk`): the control that holds it up, and the keys of the scripts it
// plays as it goes up (`raise`), stands (`stance`), walks forward (`walk`) and
// drops.
export type GuardWalk = {
  key: string;
  raise: number;
  stance: number;
  walk: number;
  drop: number;
};
// An op 0x1f test of a global.
export type GlobalTest = {
  op: 'test';
  selector: number;
  compare: number;
  value: number;
  action: number;
  offset: number;
};
// The catalog (stages.ts) names the stage keys; STAGES stays the full
// simulation data.
export type { Stage };
export const STAGES = stages;
// The source art is drawn at 1.5× the source pixel grid: canvas pixels are
// source pixels × ART_SCALE (the 960-wide canvas views 640 source pixels).
export const ART_SCALE = 1.5;
// The container an object's scripts and images come from: a player's, the
// stage's, or SCWU.KGT's (the hit count's objects, export_ui).
export type Container = Who | Stage | 'kgt';

// The life in the player's parameter block (+0x7caa): Ryuko's and Chung's
// 510, Zoma's and Kiki's 490, Amiro's 470, ANMC P's 450, Giant's 550, G
// Suneo's 500, Yo's 480, SIN's 550, LIZARD's 510, KAY's 500, DIDO's 490,
// SAKUYA's 470, ALEX's 450, SOU's and HISO's 480, ERUS's 450, OS FENG's 470,
// SEAN's 500, GON's 470, KATE's 430, REMU's 480, REAR's 470,
// GIGI's 500, SWW's 460, OGI's 500, ZIRO's 470, MASA's 450, 3-TIMES's 400,
// ZENKA's 480, Z-MEGA's 350, ALPHA's 500, SHIN-Z's 800, ZAKU's and
// PAC-HELO's 200, GOLF's and ASURA's 300, TTRO's 820, ASTROMAN's 780,
// YINAN's 450, AYA's 500, DoraEmon's 600, RARIO's 450 and TRAINING's 500.
// Each block puts the desperation threshold at 30% (+0x7ca6), which 0x40e7c0
// compares against.
export const lifeOf = (who: Who) => CHARACTERS[who].life;
export const desperationOf = (who: Who) => Math.trunc((lifeOf(who) * 30) / 100);
// Round 1 sets the power per stock (+0x7cae) and the stock cap (+0x7cb2,
// 0x411f50–0x411f64), which 0x40e6f0 fills to: 100 and three, but ZAKU's and
// PAC-HELO's one, GOLF's and ASURA's two, ZENKA's, Z-MEGA's and ALPHA's five,
// SHIN-Z's six, and DoraEmon's five of 90.
export const perStockOf = (who: Who) => CHARACTERS[who].perStock;
export const stocksOf = (who: Who) => CHARACTERS[who].stocks;

// A response id selects the victim action from the victim's own table
// (0x40f539) and the hit effect from the striker's (0x40f567).
export const responsesOf = (who: Who): readonly number[] =>
  CHARACTERS[who].responses;
export const responseEffectsOf = (who: Who): readonly number[] =>
  CHARACTERS[who].response_effects;

// export_fighter pairs each other player's victim actions with Ryuko's
// through the response table and checks they play alike; the match runs
// theirs through their Ryuko twins' rules. Giant's UNCOUNTER reactions (126,
// 127) also follow DOWN's and J Att's.
const twins = Object.fromEntries(
  (Object.keys(CHARACTERS) as Who[])
    .filter((who): who is Exclude<Who, 'ryuko'> => who !== 'ryuko')
    .map((who) => {
      const own = new Map(
        Object.entries(CHARACTERS[who].twins).map(([r, z]) => [Number(r), z]),
      );
      const aliases: Record<string, number> = CHARACTERS[who].aliases;
      return [
        who,
        {
          own,
          ryuko: new Map([
            ...[...own].map(([r, z]) => [z, r] as const),
            ...Object.entries(aliases).map(([z, r]) => [Number(z), r] as const),
          ]),
        },
      ];
    }),
);
// The op 0x1f records on variables 2 and 4 that open Giant's and ERUS's
// reactions, and on global 10 ZAKU's and PAC-HELO's, in order: [variable, or
// a global's selector (0x80 up), value, the action a test enters at that
// value, or 0 for a set] (export_fighter).
export const countersOf = (
  who: Who,
): Record<string, [number, number, number][]> =>
  (CHARACTERS[who] as { counters?: Record<string, [number, number, number][]> })
    .counters ?? {};
// SHUWA's lamp (HPA-1356); no other fighter has one.
export const lampOf = (who: Who): Lamp | undefined =>
  (CHARACTERS[who] as { lamp?: Lamp } | undefined)?.lamp;
// SHUWA's giant form (HPA-1357); no other fighter has one.
export const formOf = (who: Who): Form | undefined =>
  (CHARACTERS[who] as { form?: Form } | undefined)?.form;
// DELTA's armour (HPA-1008); no other fighter has one.
export const armourOf = (who: Who): Armour | undefined =>
  (CHARACTERS[who] as { armour?: Armour } | undefined)?.armour;
// DELTA's LANCE WALL (HPA-1009); no other fighter has one yet.
export const guardWalkOf = (who: Who): GuardWalk | undefined =>
  (CHARACTERS[who] as { guardWalk?: GuardWalk } | undefined)?.guardWalk;
// DELTA's muscle memory (HPA-1009); no other fighter has one.
export const memoryOf = (who: Who): MoveMemory | undefined =>
  (CHARACTERS[who] as { memory?: MoveMemory } | undefined)?.memory;
// DELTA's crack at 30% life (HPA-1010); no other fighter has a phase.
export const phaseOf = (who: Who): PhaseSpec | undefined =>
  (CHARACTERS[who] as { phase?: PhaseSpec } | undefined)?.phase;
// DELTA's ECHO (HPA-1010); no other fighter has one.
export const echoOf = (who: Who): EchoSpec | undefined =>
  (CHARACTERS[who] as { echo?: EchoSpec } | undefined)?.echo;
// 5-TIMES's wake (HPA-1080); no other fighter has one.
export const wakeOf = (who: Who): WakeSpec | undefined =>
  (CHARACTERS[who] as { wake?: WakeSpec } | undefined)?.wake;
// Whether sound `index` of an authored fighter is one of his voice lines or
// reactions (the exported `voiceSounds`); none of a recovered fighter's is.
export const isVoiceSound = (who: Who, index: number): boolean =>
  !!(CHARACTERS[who] as { voiceSounds?: Partial<Record<number, string>> })
    .voiceSounds?.[index];
// A fighter's colour swaps (HPA-1356): SHUWA's chest lamp, TOPPA's lenses.
export const swapsOf = (who: Who): Swaps | undefined =>
  (CHARACTERS[who] as { swaps?: Swaps } | undefined)?.swaps;
// Each neutral action's tests of a global before its first display, which
// entering it takes (export_fighter).
export const neutralTestsOf = (
  who: Who,
): Record<string, readonly GlobalTest[] | undefined> =>
  (CHARACTERS[who] as { neutralTests?: Record<string, GlobalTest[]> })
    .neutralTests ?? {};
const named = (who: Who) => who[0].toUpperCase() + who.slice(1);
// Ryuko's source action `index` in the player's own container.
export function twin(who: Who, index: number) {
  if (who === 'ryuko') return index;
  const found = twins[who].own.get(index);
  if (found === undefined)
    throw new Error(`${named(who)} has no twin of Ryuko's action ${index}`);
  return found;
}
// The Ryuko action whose rules a player's victim action follows, if any.
export const twinOf = (who: Who, index: number) =>
  who === 'ryuko' ? index : twins[who].ryuko.get(index);

// Authored (HPA-858): per-fighter seat rules (DoraEmon's EN-charge actions,
// CPU EN command id, and KO RELOAD target action), replacing hard-coded
// action/command numbers in shared engine paths.
export interface SeatGate {
  readonly enChargeActions: ReadonlySet<number>;
  readonly enChargeCpuCommands: ReadonlySet<number>;
  readonly koReload: number;
}
export const SEAT_GATES: Partial<Record<Who, SeatGate>> = {
  dora: {
    enChargeActions: new Set([239, 240, 421]),
    enChargeCpuCommands: new Set([42]),
    koReload: 72,
  },
};

// Authored (HPA-972): the verified low-HP super gates — the op 0x11 life
// checks (value above 1) on the fighters' move scripts whose jump selects
// or unblocks a super's desperation form, keyed by (who, sourceKey). Each
// timeline holds exactly one such event, so no target or tick is needed to
// find it. The generated SourceEvent records carry no source PC: the PCs
// below are provenance from the engine reads (docs/evidence.md), not
// runtime keys. `below` true jumps into the super at the mark or under;
// false jumps away to the normal move at the mark or over, so the super is
// the fall-through.
export interface SuperGate {
  readonly below: boolean;
  readonly value: number;
}
const ORIGINAL_SUPER_GATES: Partial<
  Record<Original, Record<string, SuperGate>>
> = {
  // G BEAM EVIL (278/280) at 153 or less (Supers); the hidden super throws
  // the axe (226) at 153 or more, and its cancel bails to NO SUPER (251)
  // at 150 or more (Supers).
  ryuko: {
    '263': { below: true, value: 153 },
    '264': { below: true, value: 153 },
    '265': { below: true, value: 153 },
    '254+9': { below: false, value: 150 },
    '286': { below: false, value: 153 },
  },
  // Shin Spark (279) turns into BOMB at 147 or more (Zoma's supers).
  zoma: { '279': { below: false, value: 147 } },
  // lee and gesar turn into Evil Lee (295) and Evil gesar (307) at 153 or
  // less (Chung).
  chung: {
    '281': { below: true, value: 153 },
    '282+13': { below: true, value: 153 },
    '305': { below: true, value: 153 },
  },
  // funnal, NT and EN3 (medeo) turn into evil funnal (279), EVIL NT (295)
  // and Evil En3 (331) at 141 or less (Amiro).
  amiro: {
    '275': { below: true, value: 141 },
    '311': { below: true, value: 141 },
    '324': { below: true, value: 141 },
  },
  // At 165 or less Fire Start enters EVIL Fire (310, PC 4675), which rolls
  // into hidden fire start (318), and Air Fire EVIL Fire air (311,
  // PC 4645) (Giant).
  giant: {
    '300': { below: true, value: 165 },
    '304': { below: true, value: 165 },
    '305': { below: true, value: 165 },
  },
  // BP START enters BP EVIL (288) at 150 or less (PC 4209), and HH Start
  // enters no super at 150 or more (PC 5436) (G Suneo).
  suneo: {
    '279': { below: true, value: 150 },
    '281': { below: true, value: 150 },
    '345': { below: false, value: 150 },
  },
  // HIDDEN runs only below 150 on its SC path (PC 3180), and hidden start
  // throws the tofu (225) at 144 or more (PC 3361) (Yo).
  yo: {
    '233+9': { below: false, value: 150 },
    '245': { below: false, value: 144 },
  },
  // At 165 or less NOZAN takes its desperation form (252), otherwise its
  // start plays RUN CHUCK (PC 4537) (SIN).
  sin: {
    '250': { below: true, value: 165 },
    '310': { below: false, value: 165 },
  },
  // HID START plays as FIRE BALL START (214) at 153 or more
  // (PC 3749, LIZARD).
  lizard: { '279': { below: false, value: 153 } },
  // Hidden En300 (334) enters Sliding start (231) at 147 or more
  // (PC 4526, DIDO).
  dido: { '334': { below: false, value: 147 } },
  // Hidden EN3 (416) enters No super (357) above 135
  // (PC 6782, ERUS).
  erus: { '416': { below: false, value: 135 } },
  // Below 30% health SUPER SHOOT START takes EXIL SS (316) at 150 or less
  // (PC 4490, OS FENG).
  feng: {
    '309': { below: true, value: 150 },
    '311': { below: true, value: 150 },
  },
  // Below 30% health Super shoot start (241) takes EVIL SHOOT START (249)
  // at 150 or less (PC 3579, SEAN); its SC path (245) takes the same.
  sean: {
    '241': { below: true, value: 150 },
    '245': { below: true, value: 150 },
  },
  // Hidden en300 (446) enters Chuck (241) at 141 or more
  // (PC 7543, GON).
  gon: { '446': { below: false, value: 141 } },
  // At 129 or less EN slash start (268) enters EN slash evil start (275)
  // (PC 3859, KATE); its SC path (252+6) takes the same.
  kate: {
    '252+6': { below: true, value: 129 },
    '268': { below: true, value: 129 },
  },
  // NANAMI start (329) enters CALL DRILL (256) at 156 or more
  // (PC 4745, REMU), and its SC path (305+9) enters No super (302) at 156
  // or more (PC 4389).
  remu: {
    '305+9': { below: false, value: 156 },
    '329': { below: false, value: 156 },
  },
  // Evil EN3 (282) enters No super at 141 or more
  // (PC 4149, REAR).
  rear: { '282': { below: false, value: 141 } },
  // Above 138 roll crash start (371) enters no super (284)
  // (PC 5853, SWW).
  sww: { '371': { below: false, value: 138 } },
  // HiddenEN3 (494) enters CC START at 141 or more
  // (PC 8353, ZIRO).
  ziro: { '494': { below: false, value: 141 } },
  // R100 (519) and R300 (532) jump to Driver at 150 or more (PCs 9971 and
  // 10272, YINAN); 520, their shared second form, checks the same.
  yinan: {
    '519': { below: false, value: 150 },
    '520': { below: false, value: 150 },
    '532': { below: false, value: 150 },
  },
  // DANKU SHOT (373) takes EVIL DANKU LOW (375) at 144 or less
  // (PC 5870), and KOKAKEN (438) enters No super (353) at 144 or more
  // (PC 7014) (SOU).
  sou: {
    '373': { below: true, value: 144 },
    '438': { below: false, value: 144 },
  },
};
// An authored fighter's gates are its spec's `game.lowLifeSupers` (authored.ts):
// each such script's op 0x11 jumps into the desperation form at its
// desperation mark, the donor's moved to the fighter's own 30% of its life
// (export_authored scale_life).
export const SUPER_GATES: Partial<Record<Who, Record<string, SuperGate>>> = {
  ...ORIGINAL_SUPER_GATES,
  // Only a fighter on the roster with marks gets an entry, as the originals
  // do; one exported before its roster line fails authored.test.ts, not here.
  ...Object.fromEntries(
    Object.entries(AUTHORED_SETTINGS)
      .filter(
        ([who, { lowLifeSupers }]) => who in CHARACTERS && lowLifeSupers.length,
      )
      .map(([who, { lowLifeSupers }]) => [
        who,
        Object.fromEntries(
          lowLifeSupers.map((key) => [
            key,
            { below: true, value: desperationOf(who as Who) },
          ]),
        ),
      ]),
  ),
};
export const superGateOf = (who: Who, key: string): SuperGate | undefined =>
  SUPER_GATES[who]?.[key];
