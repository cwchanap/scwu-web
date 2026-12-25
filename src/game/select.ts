// Ports of the title (0x4080a0), the character select screen (object type
// 10, 0x406fc0) as VS single (mode 1), VS multi (2) and story mode (0) run
// it, a story's demos (type 16, 0x406c10) and the continue screen (13,
// 0x4084f0): their demos (T2 — T1's intro is skipped (authored) — CHAR
// SELECT, TEAM VS, the story's, CONTINUE), the KGT cursors and each hovered
// player's select face, run from their raw records.
import { authoredOf, numberAuthored } from './authored';
import { ART_SCALE, CHARACTERS } from './characters';
import type { Who } from './characters';
import { GRID, ORIGINAL_PLAYERS } from './grid';
import { NORMAL_COLOR } from './animations';
import type { Color } from './animations';
import type { Input } from './matchTypes';
import { rand } from './standing';
import type { Frame } from './standing';
import type { Route } from './story';
import ui from './generated/ui.json';
import select from './generated/select.json';
import t2 from './generated/t2.json';

type Records = number[][];
type Program = Record<string, Records>;
// A demo's objects, records and header (export_demo).
export interface Demo {
  objects: { action: number; z: number }[];
  actions: Program;
  flags: number;
  duration: number;
}
const DEMOS: Record<'select' | 't2', Demo> = { select, t2 };
// A story's demos load as they play (scene.ts), each its own container.
export type SelectContainer =
  keyof typeof DEMOS | `demo${number}` | 'kgt' | Who;

const u16 = (r: number[], i: number) => r[i] | (r[i + 1] << 8);
const s16 = (r: number[], i: number) => (u16(r, i) << 16) >> 16;
const s8 = (r: number[], i: number) => (r[i] << 24) >> 24;

export const LAYOUT = ui.select;
// Players by number, which story and B.R. data hold: the originals' 0..49
// (grid.ts) and each authored fighter's own, from 50. A player's cell is
// grid.ts's to say.
export const ROSTER: readonly (Who | null)[] = numberAuthored(ORIGINAL_PLAYERS);
// Whether a screen offers a fighter. VS single asks for a named player whose
// flag has bit 1 (0x4079a0) and story mode for bit 0 (0x407c5c). Authored:
// nothing writes those flags (0x4452cc), so the original never offers
// DoraEmon or, in VS single, SHIN-Z (bit 0 alone); the port lets DoraEmon
// through anywhere and SHIN-Z through in VS single, as Z-MEGA's second form
// (HPA-1082). An authored fighter opens on the screens its `game.modes` names:
// VS single always, and story mode when its spec names the route it runs
// (HPA-1072, the export's scenario). TEAM VS has no card of theirs (her
// 465/466), so it stays closed to them.
export const selectable = (
  who: Who | null | undefined,
  bit = 2,
  team = false,
) => {
  if (!who) return false;
  const authored = authoredOf(who);
  if (authored) {
    const mode = bit === 2 ? 'single' : bit === 1 ? 'story' : null;
    return !team && mode !== null && authored.modes.includes(mode);
  }
  const player = ROSTER.indexOf(who);
  return (
    LAYOUT.named[player] &&
    (who === 'dora' ||
      (who === 'shinz' && bit === 2 && !team) ||
      (LAYOUT.flags[player] & bit) !== 0)
  );
};

// A two-form cell this screen can flip (HPA-1082), as the scene draws it: its
// base and enhanced fighter, and the one its tile shows, the last lit there.
export interface TwoForm {
  readonly cell: number;
  readonly forms: readonly [Who, Who];
  shown: 0 | 1;
}
// The chip under a side's lettering: both forms, and the one lit.
export interface FormChip {
  readonly forms: readonly [Who, Who];
  readonly lit: 0 | 1;
}
// The screen's two-form cells, those both of whose forms it offers.
const formCells = (bit: number, team: boolean) =>
  GRID.flatMap((cell, index) => {
    if (
      !cell?.form ||
      !selectable(cell.base, bit, team) ||
      !selectable(cell.form, bit, team)
    )
      return [];
    const forms = [cell.base, cell.form] as const;
    const two: TwoForm = { cell: index, forms, shown: 0 };
    // Its chip with either form lit, made once: the scene reads it each frame.
    const chips: [FormChip, FormChip] = [
      { forms, lit: 0 },
      { forms, lit: 1 },
    ];
    return [{ two, chips }];
  });

// Authored (HPA-858): the boss characters, players 30, 32, 33 and 45 and,
// authored (owner, 25 Dec 2026), DELTA's 52.
// The quick mode selector opens them for STORY or B.R. MODE, and their B.R.
// ANOTHER route is generated (br-another.ts), which imports this list —
// never the reverse, which would cycle through story.ts.
export const BOSSES = ['zenka', 'alpha', 'shinz', 'dora', 'delta'] as const;

export interface SelectObject {
  container: SelectContainer;
  action: number;
  pc: number;
  // Ticks the display holds; Infinity for a zero-length one.
  timer: number;
  frame: Frame | null;
  displayed: boolean;
  // Source pixels.
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  facing: 1 | -1;
  z: number;
  color: Color;
  locals: Record<number, number>;
  alive: boolean;
  born: number;
  owner: number;
  // Op 0x0b's return (+0x85), and op 0x09's: the action it runs, the times
  // left and the return (+0x7c, +0x7d, +0x81); each an action and offset.
  single: [number, number] | null;
  call: { left: number; to: [number, number]; back: [number, number] } | null;
  // Authored: a scale the scene draws the display at (the mode select's
  // smaller header board); absent is the usual 1.5×.
  scale?: number;
}
export interface Cue {
  container: SelectContainer;
  index: number;
}

// Raw velocities in source pixels a tick (SOURCE_VELOCITY_SCALE / 1.5).
const VELOCITY = 655 / 65536;
// 0x414770: a held direction repeats after 50 ticks (0x41e3fc), then every 5
// (0x41e400).
const REPEAT_DELAY = 50;
const REPEAT_INTERVAL = 5;
// The buttons that choose (0x407814): A–F.
const BUTTONS = 0x3f0;
// Where each cursor rests, kept from one visit to the next as the engine's
// statics at 0x424e50 and 0x424e58 are, and story mode's at 0x424e68; all
// start on Ryuko's cell.
const remembered: [number, number][] = [
  [0, 0],
  [0, 0],
];
const storyRemembered: [number, number][] = [[0, 0]];
// VS multi (TEAM VS) plays the KGT's demo 11 (0x44389f) in CHAR SELECT's
// place, and each side picks GAME.INI's Editor.TestPlay.VSTeamPlay players
// (3: 0x430128, 0x40707c).
export const TEAM_DEMO = 11;
export const TEAM_SIZE = 3;

// A screen's objects, run from their records as the engine's objects are.
abstract class Screen {
  objects: SelectObject[] = [];
  // Op 0x1f's globals (0x4456b0), which the title's demos clear.
  globals: number[] = Array<number>(64).fill(0);
  sounds: Cue[] = [];
  protected tick = 0;
  // The rand op 0x20 rolls (0x417a22). Authored: each screen seeds its own;
  // the engine shares one with everything.
  protected seed = 0;

  step(input: Input = {}, second: Input = {}) {
    this.tick++;
    this.sounds = [];
    // 0x404d4c: the pass takes the objects alive at the tick's start by
    // priority; those spawned during it step next tick.
    const pass = this.objects
      .filter((o) => o.alive && o.born < this.tick)
      .sort((a, b) => a.z - b.z);
    for (const o of pass) if (o.alive) this.run(o);
    for (const o of pass) this.move(o);
    // The screen's own object runs at priority 0x7f, after them.
    this.control(input, second);
    this.objects = this.objects.filter((o) => o.alive);
  }

  protected abstract control(input: Input, second: Input): void;

  // 0x406450 clears the screen's objects; 0x406790 makes the loaded demo's.
  protected load(
    container: SelectContainer,
    demo = DEMOS[container as keyof typeof DEMOS],
  ) {
    for (const o of this.objects) o.alive = false;
    for (const { action, z } of demo.objects)
      this.spawn(container, action, 0, 0, z);
    return demo;
  }

  protected programs(container: SelectContainer): Program {
    if (container in DEMOS)
      return DEMOS[container as keyof typeof DEMOS].actions;
    if (container === 'kgt') return LAYOUT.programs;
    return CHARACTERS[container as Who].select.actions as Program;
  }

  protected spawn(
    container: SelectContainer,
    action: number,
    x: number,
    y: number,
    z: number,
    facing: 1 | -1 = 1,
    owner = -1,
    offset = 0,
  ) {
    const o: SelectObject = {
      container,
      action,
      pc: offset,
      timer: 0,
      frame: null,
      displayed: false,
      x,
      y,
      vx: 0,
      vy: 0,
      ax: 0,
      ay: 0,
      facing,
      z,
      color: { mode: 0, r: 0, g: 0, b: 0, fade: 0 },
      locals: {},
      alive: true,
      born: this.tick,
      owner,
      single: null,
      call: null,
    };
    this.objects.push(o);
    return o;
  }

  // One script step (0x4125fc) of an object's raw records.
  private run(o: SelectObject) {
    if (--o.timer > 0) return;
    const program = this.programs(o.container);
    for (let steps = 0; ; steps++) {
      if (steps >= 300)
        throw new Error(`Select ${o.container} ${o.action} runs no display`);
      const records = program[o.action];
      if (!records) throw new Error(`Select ${o.container} lacks ${o.action}`);
      // Running out returns from a single call, runs a call again until its
      // times are up and then returns (0x412625), and otherwise ends the
      // object: these restart action 0 (+0x34, which their spawns leave 0),
      // whose one empty record runs out again until the 300-step limit
      // deletes them (0x4127b7, 0x413b7b), or delete one that showed nothing.
      if (o.pc >= records.length) {
        if (o.single) {
          [o.action, o.pc] = o.single;
          o.single = null;
        } else if (o.call) {
          [o.action, o.pc] = --o.call.left ? o.call.to : o.call.back;
          if (!o.call.left) o.call = null;
        } else {
          o.alive = false;
          return;
        }
        continue;
      }
      const r = records[o.pc++];
      switch (r[0]) {
        case 0x00:
        case 0x19:
        case 0x1e:
          break;
        case 0x0c: {
          const packed = u16(r, 3);
          o.frame = {
            pc: o.pc - 1,
            image: packed & 8191,
            duration: u16(r, 1),
            dx: s16(r, 5),
            dy: s16(r, 7),
            flip_x: (packed & 0x4000) !== 0,
            flip_y: (packed & 0x8000) !== 0,
            ignore_facing: (r[9] & 1) !== 0,
            packed_image: packed,
            extra_bytes: '',
          };
          o.displayed = true;
          o.timer = o.frame.duration || Infinity;
          return;
        }
        case 0x0a:
          if (u16(r, 1)) {
            o.action = u16(r, 1);
            o.pc = r[3];
          }
          break;
        // Op 0x09 runs action r[2:4] from r[4], r[1] times; op 0x0b runs
        // r[1:3] from r[3] once (0x4129a9, 0x412a2f).
        case 0x09:
          if (r[1] && u16(r, 2)) {
            const to: [number, number] = [u16(r, 2), r[4]];
            o.call = { left: r[1], to, back: [o.action, o.pc] };
            [o.action, o.pc] = to;
          }
          break;
        case 0x0b:
          if (u16(r, 1)) {
            o.single = [o.action, o.pc];
            [o.action, o.pc] = [u16(r, 1), r[3]];
          }
          break;
        // 0x4139a3: a roll of rand % (r[1:3] + 1) above r[3:5] jumps to
        // r[6:8] at r[8].
        case 0x20: {
          const [seed, value] = rand(this.seed);
          this.seed = seed;
          if (value % (u16(r, 1) + 1) > u16(r, 3) && u16(r, 6))
            [o.action, o.pc] = [u16(r, 6), r[8]];
          break;
        }
        case 0x1f:
          if (this.variable(o, r)) {
            o.action = u16(r, 1);
            o.pc = r[3];
          }
          break;
        case 0x03:
          this.sounds.push({ container: o.container, index: u16(r, 2) });
          break;
        case 0x23:
          o.color = {
            mode: r[1],
            r: s8(r, 2),
            g: s8(r, 3),
            b: s8(r, 4),
            fade: r[1] === 4 ? s8(r, 5) : 0,
          };
          break;
        case 0x01: {
          // r[9]: bit 0 adds; bits 1–4 keep vx, vy, ax and ay.
          const add = r[9] & 1 ? 1 : 0;
          if (!(r[9] & 2)) o.vx = add * o.vx + s16(r, 3) * VELOCITY;
          if (!(r[9] & 4)) o.vy = add * o.vy + s16(r, 5) * VELOCITY;
          if (!(r[9] & 8)) o.ax = add * o.ax + s16(r, 1) * VELOCITY;
          if (!(r[9] & 16)) o.ay = add * o.ay + s16(r, 7) * VELOCITY;
          break;
        }
        case 0x04:
          // The select face spawns its *NAME beside it, facing its way.
          if (u16(r, 2))
            this.spawn(
              o.container,
              u16(r, 2),
              o.x + o.facing * s16(r, 8),
              o.y + s16(r, 10),
              r[13] || o.z,
              o.facing,
              o.owner,
              r[4],
            );
          break;
        case 0x05:
          o.alive = false;
          return;
        default:
          throw new Error(
            `Select ${o.container} ${o.action} runs opcode ${r[0]}`,
          );
      }
    }
  }

  // Op 0x1f (0x4137a4) on an object's own variables (selector below 0x40)
  // and the globals (0x80 up): set (r[5] & 3 = 1) or add, clamped to ±30000
  // (2), then compare against r[9:11] (bits 2–3: 1 ==, 2 >, 3 <).
  private variable(o: SelectObject, r: number[]) {
    const kind = r[4] >> 6;
    if ((kind !== 0 && kind !== 2) || r[5] & 0x80)
      throw new Error(`Select ${o.container} ${o.action} reads ${r[4]}`);
    const store = kind ? this.globals : o.locals;
    const index = r[4] & 0x3f;
    const value = s16(r, 7);
    if ((r[5] & 3) === 1) store[index] = value;
    if ((r[5] & 3) === 2)
      store[index] = Math.max(
        -30000,
        Math.min(30000, (store[index] ?? 0) + value),
      );
    const current = store[index] ?? 0;
    const compare = (r[5] >> 2) & 3;
    const against = s16(r, 9);
    return (
      u16(r, 1) !== 0 &&
      (compare === 1
        ? current === against
        : compare === 2
          ? current > against
          : compare === 3 && current < against)
    );
  }

  // The motion pass: velocity, then acceleration, in source pixels.
  private move(o: SelectObject) {
    o.x += o.facing * o.vx;
    o.y += o.vy;
    o.vx += o.ax;
    o.vy += o.ay;
  }
}

export class CharacterSelect extends Screen {
  hover = [-1, -1];

  decided = [false, false];
  // The button each side chose with (0x406ee0), which picks its palette.
  palettes = [0, 0];
  // The palette each seat's face draws with (player +0xe00b), −1 for palette
  // 0 until it chooses: VS's side's own, TEAM VS's 4 × side + the member it
  // picked, or + 3 for the player its cursor rests on.
  drawn = Array<number>(8).fill(-1);
  // TEAM VS's picks by side (0x47006c + 16 × side, counted by 0x4700ec).
  members: number[][] = [[], []];
  // Authored: one person drives the 1P cursor, then the 2P one; a joined VS
  // reads each side's own word instead.
  active = 0;
  // The pair chosen; story mode's 1P, twice.
  done: [Who, Who] | null = null;
  // The cells EX can flip on this screen (HPA-1082), and each side's flipped
  // ones, kept while the screen is open.
  private readonly flippable: ReturnType<typeof formCells>;
  readonly twoForms: readonly TwoForm[];
  private flipped = [new Set<number>(), new Set<number>()];
  // EX by side as the last tick saw it: a flip takes a fresh press.
  private exHeld = [false, false];
  // Authored (HPA-1219): the 2P seat joined this VS single select with a
  // fresh 2P attack. Each side then reads its own word; story and TEAM VS
  // never join. The scene keeps the session across R and the next match.
  joined = false;
  private wait = 0;
  private cursors: SelectObject[] = [];
  // The raw 2P word the last tick saw, for the join gesture's fresh edge.
  private p2Prev = 0;
  private previous = [0, 0];
  private held = [0, 0];
  private countdown = [0, 0];
  private cells: [number, number][];
  // Story mode (0x407ad6) moves the 1P cursor alone over the players whose
  // flag has bit 0.
  private sides: number[];

  constructor(
    cells?: [number, number][],
    readonly story = false,
    // TEAM VS's demo, which the scene loads first.
    readonly team: Demo | null = null,
    joined = false,
  ) {
    super();
    this.cells = cells ?? (story ? storyRemembered : remembered);
    this.sides = story ? [0] : [0, 1];
    this.joined = joined;
    this.flippable = formCells(story ? 1 : 2, team !== null);
    this.twoForms = this.flippable.map(({ two }) => two);
  }

  // The chip a side shows: while it is the one driven, undecided, with its
  // cursor on a two-form cell.
  chip(p: number): FormChip | null {
    if (
      this.decided[p] ||
      !this.sides.includes(p) ||
      (!this.joined && p !== this.active)
    )
      return null;
    const index = this.cellUnder(p);
    for (const { two, chips } of this.flippable)
      if (two.cell === index) return chips[this.lit(p, index)];
    return null;
  }

  private cellUnder(p: number) {
    return LAYOUT.cols * this.cells[p][1] + this.cells[p][0];
  }

  // Which of a cell's forms a side holds.
  private lit(p: number, index: number): 0 | 1 {
    return this.flipped[p].has(index) ? 1 : 0;
  }

  // The fighter a side finds in a cell: the form it holds there.
  private fighterAt(p: number, index: number): Who | null {
    const cell = GRID[index];
    return (this.lit(p, index) ? cell?.form : cell?.base) ?? null;
  }

  // Each side's picks and the palettes their seats took (0x47011c).
  get teams() {
    return this.members.map((picks, p) =>
      picks.map((index, k) => ({
        who: this.fighterAt(p, index)!,
        palette: this.drawn[4 * p + k],
      })),
    );
  }

  protected programs(container: SelectContainer) {
    return this.team && container === `demo${TEAM_DEMO}`
      ? this.team.actions
      : super.programs(container);
  }

  protected control(input: Input, second: Input = {}) {
    if (this.tick === 1) this.open();
    this.choose(input, second);
  }

  // State 0 (0x40701f): the demo's objects (0x406790) and both cursors
  // (0x4071ae), or story mode's 1P one (0x407207).
  private open() {
    if (this.team) this.load(`demo${TEAM_DEMO}`, this.team);
    else this.load('select');
    this.cursors = this.sides.map((p) =>
      this.spawn('kgt', LAYOUT.cursors[p], 0, 0, 0x65),
    );
  }

  // State 1, VS single (0x407782), for each side, or story mode's: a button
  // chooses the player under the cursor, else the cursor moves. VS multi
  // (0x4072c1) moves first and then picks there, a member at a time.
  // Authored (HPA-1082): a fresh EX press flips a two-form cell's form.
  private choose(input: Input, second: Input = {}) {
    const w1 = word(input);
    const w2 = word(second);
    // A fresh 2P attack joins VS single (authored, HPA-1219) before the solo
    // OR reads either cursor: the joining press may not confirm a side.
    this.join(w2, !!second.ex);
    const words = this.joined
      ? [w1, w2]
      : [0, 1].map((p) => (p === this.active ? w1 | w2 : 0));
    const [pressed, directions] = this.read(words);
    const ex = this.joined
      ? [!!input.ex, !!second.ex]
      : [0, 1].map((p) => p === this.active && !!(input.ex || second.ex));
    const flips = ex.map((down, p) => down && !this.exHeld[p]);
    this.exHeld = ex;
    for (const p of this.sides) {
      const cell = this.cells[p];
      const cursor = this.cursors[p];
      cursor.x = LAYOUT.origin[0] + LAYOUT.step[0] * cell[0];
      cursor.y = LAYOUT.origin[1] + LAYOUT.step[1] * cell[1];
      if (this.decided[p]) continue;
      if (this.team) {
        if (this.rest(p, directions[p]) && pressed[p] & BUTTONS)
          this.pick(p, pressed[p]);
      } else if (this.hover[p] >= 0 && pressed[p] & BUTTONS) {
        // Any button chooses.
        this.palettes[p] = buttonIndex(pressed[p]);
        takePalette(this.drawn, p, this.palettes[p]);
        this.decide(p);
      } else {
        this.rest(p, directions[p]);
        if (flips[p]) this.flip(p);
      }
    }
    if (this.sides.some((p) => !this.decided[p]) || this.done) return;
    // 0x407a94: then a hundred ticks before the battle, or story mode's
    // first step (0x407b1f); VS multi's first members (0x40772a).
    if (this.wait++ > 100) {
      const last = this.sides.at(-1)!;
      this.done = this.team
        ? [
            this.fighterAt(0, this.members[0][0])!,
            this.fighterAt(1, this.members[1][0])!,
          ]
        : [
            this.fighterAt(0, this.hover[0])!,
            this.fighterAt(last, this.hover[last])!,
          ];
    }
  }

  // A fresh 2P attack (0x414770's edge on the raw 2P word) joins VS single
  // (authored, HPA-1219): only while a side is still undecided, so a press
  // after both picks changes nothing. The 2P seat's history takes the word
  // the joining tick saw, so its button neither confirms nor repeats on the
  // next held tick. Story and TEAM VS never join.
  private join(w2: number, ex2: boolean) {
    const fresh = (w2 ^ this.p2Prev) & w2 & BUTTONS;
    this.p2Prev = w2;
    if (
      !fresh ||
      this.joined ||
      this.story ||
      this.team ||
      (this.decided[0] && this.decided[1])
    )
      return;
    this.joined = true;
    this.previous[1] = this.held[1] = w2;
    this.countdown[1] = REPEAT_DELAY;
    this.exHeld[1] = ex2;
  }

  // 0x406e70 moves a cursor a cell at a time, wrapping at the edges. Leaving
  // a cell clears its player (0x406520) for a tick; resting on a selectable
  // one stands its select face at the side's spot (0x4079ad), as its seat's
  // player (VS multi's 4 × side + 3, 0x40746b). Whether it rests on one.
  private rest(p: number, directions: number) {
    const cell = this.cells[p];
    if (directions & 4) this.moveCell(cell, 0, -1);
    if (directions & 8) this.moveCell(cell, 0, 1);
    if (directions & 1) this.moveCell(cell, -1, 0);
    if (directions & 2) this.moveCell(cell, 1, 0);
    const index = this.cellUnder(p);
    if (index === this.hover[p]) return true;
    const seat = this.team ? 4 * p + 3 : p;
    if (this.hover[p] !== -1) {
      this.leave(p);
      return false;
    }
    const who = this.fighterAt(p, index);
    if (!selectable(who, this.story ? 1 : 2, this.team !== null)) return false;
    this.hover[p] = index;
    for (const two of this.twoForms)
      if (two.cell === index) two.shown = this.lit(p, index);
    const [x, y] = LAYOUT.sides[p];
    this.spawn(who!, CHARACTERS[who!].selectFace, x, y, 0x50, p ? -1 : 1, seat);
    return true;
  }

  // A side's face and lettering leave, and its cursor rests on no one.
  private leave(p: number) {
    const seat = this.team ? 4 * p + 3 : p;
    for (const o of this.objects)
      if (o.owner === seat && o.container !== 'kgt') o.alive = false;
    this.hover[p] = -1;
  }

  // EX flips the form under the cursor (authored, HPA-1082): the portrait
  // leaves and the other's comes in at once, without the empty tick of a move
  // between cells, which would spend a button pressed right after EX.
  private flip(p: number) {
    const index = this.cellUnder(p);
    if (!this.twoForms.some((two) => two.cell === index)) return;
    if (!this.flipped[p].delete(index)) this.flipped[p].add(index);
    this.leave(p);
    this.rest(p, 0);
  }

  // VS multi's button (0x40754c) seats the player as the side's next member
  // in its button's palette (0x406f20). Each member but the last stands its
  // face above the side's spot, the further up the more are left to pick
  // (0x40760d); the last decides.
  private pick(p: number, pressed: number) {
    const picks = this.members[p];
    const seat = 4 * p + picks.length;
    picks.push(this.hover[p]);
    takePalette(this.drawn, seat, buttonIndex(pressed));
    const left = TEAM_SIZE - picks.length;
    if (!left) return this.decide(p);
    const who = this.fighterAt(p, this.hover[p])!;
    const [x, y] = LAYOUT.sides[p];
    const [dx, dy] = LAYOUT.members[p];
    this.spawn(
      who,
      CHARACTERS[who].selectFace,
      x + dx * left,
      y + dy * left,
      0x50 + left,
      p ? -1 : 1,
      seat,
    );
  }

  // The cursor gives way to its decided form (0x407834).
  private decide(p: number) {
    const cursor = this.cursors[p];
    cursor.alive = false;
    this.cursors[p] = this.spawn(
      'kgt',
      LAYOUT.cursors[2 + p],
      cursor.x,
      cursor.y,
      0x65,
    );
    this.decided[p] = true;
    // The 2P cursor takes over the keys as they are held, so the press that
    // chose isn't fresh for it too — solo selection's handoff alone: a
    // joined VS keeps each side's own history.
    if (p === 0 && !this.joined) {
      this.active = 1;
      this.previous[1] = this.previous[0];
      this.held[1] = this.held[0];
      this.countdown[1] = this.countdown[0];
      this.exHeld[1] = this.exHeld[0];
    }
  }

  private moveCell(cell: [number, number], dx: number, dy: number) {
    cell[0] += dx;
    cell[1] += dy;
    if (cell[0] < 0) cell[0] = LAYOUT.cols - 1;
    if (cell[1] < 0) cell[1] = LAYOUT.rows - 1;
    if (cell[0] >= LAYOUT.cols) cell[0] = 0;
    if (cell[1] >= LAYOUT.rows) cell[1] = 0;
  }

  // 0x414770: fresh presses, and directions that repeat while held, without
  // retriggering an axis held across a change.
  private read(words: number[]) {
    const pressed = [0, 0];
    const directions = [0, 0];
    for (const p of [0, 1]) {
      const now = words[p];
      pressed[p] = (now ^ this.previous[p]) & now;
      this.previous[p] = now;
      if (now && now === this.held[p]) {
        if (--this.countdown[p] === 0) {
          directions[p] = now;
          this.countdown[p] = REPEAT_INTERVAL;
        }
        continue;
      }
      directions[p] = now;
      this.countdown[p] = REPEAT_DELAY;
      if (this.held[p] & 3) directions[p] &= ~3;
      if (this.held[p] & 0xc) directions[p] &= ~0xc;
      this.held[p] = now;
    }
    return [pressed, directions];
  }
}

// The title's menu (KGT system block): its cursor action, the modes
// 0x4438a4 allows and where the cursor stands for each.
export const TITLE = ui.title;
// The modes the menu lists: story, VS single and VS multi (0x408263).
export const MODES = ['story', 'vs', 'multi'] as const;
// The menu's place, kept from one visit to the next as the static at 0x424780
// is; it starts on story.
let place = 0;

// The title (0x4080a0) by its state (+0x152): 0 loads T1, 1 plays it, 2 loads
// T2, 3 waits for a press, 4 sets up the menu and 5 runs it. Authored: the
// port opens on T2, skipping T1's states 0 and 1, and its countdown back to
// T1 (+0x15e) with them — the menu just waits for a pick.
export class Title extends Screen {
  state = 2;
  // The menu's modes, by MODES' index.
  items: number[] = [];
  // The mode chosen (0x470058).
  done: (typeof MODES)[number] | null = null;
  private cursor: SelectObject | null = null;
  // A menu move or choice waits for every key to be let go (+8).
  private latch = false;
  private previous = 0;

  get place() {
    return place;
  }

  protected control(input: Input) {
    // 0x414770: the presses this tick (0x4280d8) and whether any key is held
    // (0x4cfa04).
    const now = word(input);
    const pressed = (now ^ this.previous) & now;
    this.previous = now;
    switch (this.state) {
      case 2:
        // T1's action 2 zeroed globals 0–15 (op 0x1f set records); skipping the
        // intro keeps its clear at T2's start (authored).
        this.globals.fill(0, 0, 16);
        this.load('t2');
        this.state = TITLE.flags & 0x40 ? 3 : 4;
        return;
      case 3:
        if (pressed) this.state = 4;
        return;
      case 4:
        this.items = [4, 8, 0x10].flatMap((bit, mode) =>
          TITLE.flags & bit ? [mode] : [],
        );
        this.cursor = this.spawn('kgt', TITLE.cursor, 0, 0, 0x65);
        this.state = 5;
    }
    // 0x40830b: up or left moves up the menu, down or right down it, wrapping,
    // and a button chooses the mode under the cursor.
    const last = this.items.length - 1;
    if (!now) this.latch = false;
    else if (pressed & 5 && !this.latch) {
      place = place > 0 ? place - 1 : last;
      this.latch = true;
    } else if (pressed & 0xa && !this.latch) {
      place = place < last ? place + 1 : 0;
      this.latch = true;
    } else if (pressed & BUTTONS && !this.latch)
      this.done = MODES[this.items[place]];
    [this.cursor!.x, this.cursor!.y] = TITLE.items[this.items[place]];
  }
}

// A story step's demo (object type 16, 0x406c10). Its first step loads it
// (0x403fc0) and makes its objects (0x406790); from then on its ticks (0
// for until a press) run out, and ten ticks on a fresh button skips one
// whose flag allows it (bit 0) once a tick has passed without one. The step
// after, the story runs on (state 2).
export class StoryDemo extends Screen {
  done = false;
  private state = 0;
  private wait = 0;
  private armed = false;
  private left = 0;
  private previous = 0;

  constructor(
    readonly index: number,
    private demo: Demo,
    seed = 0,
  ) {
    super();
    this.seed = seed;
  }

  protected programs(container: SelectContainer) {
    return container === `demo${this.index}`
      ? this.demo.actions
      : super.programs(container);
  }

  protected control(input: Input) {
    const now = word(input);
    const pressed = (now ^ this.previous) & now;
    this.previous = now;
    if (this.state === 2) {
      this.done = true;
      return;
    }
    if (this.state === 0) {
      this.state = 1;
      this.left = this.load(`demo${this.index}`, this.demo).duration;
    }
    if (this.wait < 10) this.wait++;
    else if (this.demo.flags & 1) {
      if (!(pressed & BUTTONS)) this.armed = true;
      else if (this.armed) {
        this.state = 2;
        return;
      }
    }
    if (this.left && --this.left === 0) this.state = 2;
  }
}

// The continue screen (object type 13, 0x4084f0): CONTINUE (the demo at
// 0x4438a0, whose ticks it doesn't count) and its cursor (KGT 81,
// 0x44524a), which stands where YES's or NO's action's first record says
// (82, 83: 0x44524c, 0x44524e). With a key held, a fresh direction turns
// it over or a fresh button chooses, once every key was let go since; yes
// runs the battle again (0x408585), no returns to the title.
export const CONTINUE = ui.continue;
export class Continue extends Screen {
  done: 'yes' | 'no' | null = null;
  choice = 0;
  private cursor: SelectObject | null = null;
  private latch = false;
  private previous = 0;

  constructor(private demo: Demo) {
    super();
  }

  protected programs(container: SelectContainer) {
    return container === 'demo9'
      ? this.demo.actions
      : super.programs(container);
  }

  protected control(input: Input) {
    const now = word(input);
    const pressed = (now ^ this.previous) & now;
    this.previous = now;
    if (!this.cursor) {
      this.load('demo9', this.demo);
      this.cursor = this.spawn('kgt', CONTINUE.cursor, 0, 0, 0x65);
      return;
    }
    if (!now) this.latch = false;
    else if (pressed & 0xf && !this.latch) {
      this.choice ^= 1;
      this.latch = true;
    } else if (pressed & BUTTONS && !this.latch) {
      this.done = this.choice ? 'no' : 'yes';
      return;
    }
    [this.cursor.x, this.cursor.y] = CONTINUE.items[this.choice];
  }
}

// Authored (HPA-765): the quick mode select an eligible story pick opens
// over the finished select screen. Step one offers STORY and B.R. by their
// sign boards (the ZAKU's and PAC-HELO's image 8001), step two that mode's
// routes under the mode's smaller board; the KGT's 1P cursor (action 84)
// bobs over the pick. The finished select keeps stepping untouched
// underneath. The last mode and each mode's route stand for the page
// session.
interface ModeBoard {
  who: 'zaku' | 'pachelo';
  image: number;
}
export const MODE_BOARDS: readonly ModeBoard[] = [
  { who: 'zaku', image: 8001 },
  { who: 'pachelo', image: 8001 },
];
// The route step's boards per fighter and mode (authored, HPA-1251;
// HPA-770): a regular fighter's STORY offers the two native signs, its
// B.R. ZERO, ANOTHER, the generated CHAOS third and LONG behind it; a
// boss's B.R. drops ZERO for its generated ANOTHER ('boss-br'), the same
// CHAOS and the same LONG, and its STORY confirms on the mode step, so no
// boards. CHAOS rides ZAKU's
// authored violet 8007 (HPA-770) and LONG PAC-HELO's authored green 8007
// (HPA-1251), identified by route value, not pixels.
const STORY_ROUTE_BOARDS = [
  { who: 'zaku', image: 8005, route: 'story-easy' },
  { who: 'pachelo', image: 8005, route: 'story-hard' },
] as const;
const BR_ROUTE_BOARDS = [
  { who: 'zaku', image: 8006, route: 'br-zero' },
  { who: 'pachelo', image: 8006, route: 'br-another' },
  { who: 'zaku', image: 8007, route: 'br-chaos' },
  { who: 'pachelo', image: 8007, route: 'br-long' },
] as const;
const BOSS_ROUTE_BOARDS = [
  { who: 'pachelo', image: 8006, route: 'boss-br' },
  { who: 'zaku', image: 8007, route: 'br-chaos' },
  { who: 'pachelo', image: 8007, route: 'br-long' },
] as const;
export const routeBoards = (
  who: Who,
  mode: 'story' | 'br',
): readonly (ModeBoard & { route: Route })[] =>
  (BOSSES as readonly Who[]).includes(who)
    ? mode === 'br'
      ? BOSS_ROUTE_BOARDS
      : []
    : mode === 'br'
      ? BR_ROUTE_BOARDS
      : STORY_ROUTE_BOARDS;
// The boards are 260×204 source pixels. A step's boards hang side by side
// by the centre of their top edge — the spots below, in the 960×720 game's
// canvas pixels — the pick's a size larger, and the chosen mode's heads the
// route step at a smaller size. bounds() gives the box a spot and scale
// draw: the same box put() stands the sign in AND tap() hit-tests
// (authored, HPA-765). signRow() spreads the count's centres evenly and
// caps the scale so even the pick's larger box stays on-canvas and clear
// of its neighbours (authored, HPA-1251) — two boards keep HPA-765's
// 300/660 spots and 0.8×/0.85× scales, which multiply on top of the game's
// 1.5× art scale, leaving room for the surrounding select screen, as in
// the mockup.
const SIGN_W = 260;
const SIGN_H = 204;
const SIGN_SCALE = 0.8;
const ACTIVE_BUMP = 0.05;
// 0.8 + 0.05 computes as 0.8500000000000001; scaled, the active scale
// stays the exact literal the source boards draw at.
const ACTIVE_SCALE = (SIGN_SCALE * 10 + ACTIVE_BUMP * 10) / 10;
// 150 ms cooldown between taps so a double-click/double-tap cannot confirm
// both overlapping steps at once.
const TAP_COOLDOWN = 15;
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Spot {
  cx: number;
  top: number;
}
// A sign's box at a scale: its source size × ART_SCALE × scale, hung by
// the centre of its top edge.
const bounds = (spot: Spot, scale: number): Rect => ({
  x: spot.cx - (SIGN_W * ART_SCALE * scale) / 2,
  y: spot.top,
  w: SIGN_W * ART_SCALE * scale,
  h: SIGN_H * ART_SCALE * scale,
});
const SIGN_MARGIN = 120;
const SIGN_GAP = 16;
const SIGN_TOPS = [250, 285] as const;
const HEADER_SPOT: Spot = { cx: 480, top: 40 };
const SIGN_Z = 0x110;
const CURSOR_Z = 0x120;
let modePlace = 0;
const routePlace: (Route | null)[] = [null, null];
// A row of count boards hung at top: their evenly spread spots and the
// dim/active draw scales, capped so the active boxes fit their slot minus
// a gap. The caps keep the literals exact when they don't bind — two
// boards draw at 0.8×/0.85×.
export const signRow = (count: number, top: number) => {
  const slot = (960 - SIGN_MARGIN * 2) / count;
  const cap = (slot - SIGN_GAP) / (SIGN_W * ART_SCALE);
  return {
    spots: Array.from({ length: count }, (_, i) => ({
      cx: SIGN_MARGIN + slot * (i + 0.5),
      top,
    })),
    scale: Math.min(SIGN_SCALE, cap - ACTIVE_BUMP),
    active: Math.min(ACTIVE_SCALE, cap),
  };
};

export class ModeSelect extends Screen {
  // The route a route sign picked (authored, HPA-765) — or a generated
  // route: a boss's B.R. ANOTHER ('boss-br', HPA-858) or either fighter's
  // B.R. LONG ('br-long', HPA-1251) from their route steps, and 'story'
  // for a boss's direct STORY confirm.
  done: Route | 'story' | null = null;
  // 0 picks STORY or B.R., 1 that mode's route. Only a boss's STORY sign
  // confirms on the first step; its B.R. sign opens the route step too.
  stage = 0;
  // The fighter the finished select took.
  readonly who: Who;
  choice = modePlace;
  private signs: SelectObject[] = [];
  private row: ReturnType<typeof signRow> = signRow(2, SIGN_TOPS[0]);
  private cursor: SelectObject | null = null;
  private latch = false;
  private previous = 0;
  private tapTick = -TAP_COOLDOWN;

  constructor(readonly background: CharacterSelect) {
    super();
    this.who = background.done![0];
  }

  // Authored (HPA-1223): the sign under the arrow, named — the mode on
  // stage 0, the route on stage 1. Keeping the remembered mode private
  // here distinguishes routes sharing an index across boards.
  get highlighted(): 'story' | 'br' | Route {
    return this.stage
      ? routeBoards(this.who, modePlace ? 'br' : 'story')[this.choice].route
      : this.choice
        ? 'br'
        : 'story';
  }

  protected control(input: Input) {
    this.background.step();
    this.sounds.push(...this.background.sounds);
    const now = word(input);
    const pressed = (now ^ this.previous) & now;
    this.previous = now;
    if (!this.cursor) {
      // Tick one arms the screen; the button the fighter was picked with
      // can't also choose.
      this.show();
      return;
    }
    if (!now) this.latch = false;
    else if (pressed & 0xf && !this.latch) {
      // Left/Up steps back a board, Right/Down forward, wrapping; a fresh
      // press only (authored, HPA-1251).
      const count = this.boards().length;
      if (pressed & (1 | 4)) this.choice = (this.choice + count - 1) % count;
      else if (pressed & (2 | 8)) this.choice = (this.choice + 1) % count;
      this.latch = true;
    } else if (pressed & BUTTONS && !this.latch) {
      this.confirm();
      return;
    }
    this.place();
  }

  // Escape over a confirmed pick (or a route step) comes back here, the
  // picks kept.
  back() {
    this.stage = 0;
    this.choice = modePlace;
    this.done = null;
    this.latch = true;
    this.tapTick = -TAP_COOLDOWN;
    this.show();
  }

  private confirm() {
    this.latch = true;
    // A boss's STORY sign confirms the mode outright (authored, HPA-858);
    // its B.R. sign opens the generated ANOTHER/CHAOS/LONG route step
    // (authored, HPA-1251).
    if (
      (BOSSES as readonly Who[]).includes(this.who) &&
      !this.stage &&
      !this.choice
    ) {
      modePlace = this.choice;
      this.done = 'story';
      return;
    }
    if (!this.stage) {
      modePlace = this.choice;
      this.stage = 1;
      this.choice = this.recall();
      this.show();
      return;
    }
    const boards = routeBoards(this.who, modePlace ? 'br' : 'story');
    routePlace[modePlace] = boards[this.choice].route;
    this.done = boards[this.choice].route;
  }

  // The remembered route's board on this step: remembered by value, so a
  // route another fighter's list saved resolves where this list offers it
  // — the first board when it doesn't (authored, HPA-1251).
  private recall() {
    const boards = routeBoards(this.who, modePlace ? 'br' : 'story');
    const i = boards.findIndex((b) => b.route === routePlace[modePlace]);
    return i < 0 ? 0 : i;
  }

  // The step's sign boards — the modes', or its routes under the mode's
  // smaller board — and the cursor over the pick.
  private show() {
    for (const o of this.objects) if (o !== this.cursor) o.alive = false;
    this.row = signRow(this.boards().length, SIGN_TOPS[this.stage]);
    this.signs = this.boards().map((board, i) =>
      this.sign(board.who, board.image, this.row.spots[i], this.row.scale),
    );
    if (this.stage) {
      const mode = MODE_BOARDS[modePlace];
      this.sign(mode.who, mode.image, HEADER_SPOT, 0.34);
    }
    this.cursor ??= this.spawn('kgt', LAYOUT.cursors[0], 0, 0, CURSOR_Z);
    this.place();
  }

  private boards(): readonly ModeBoard[] {
    return this.stage
      ? routeBoards(this.who, modePlace ? 'br' : 'story')
      : MODE_BOARDS;
  }

  // A canvas tap (game pixels) lands on the box its board draws — the
  // same bounds() its put() stands it in — and picks and confirms it,
  // the same as a fresh button does (authored, HPA-765).
  tap(x: number, y: number) {
    if (!this.cursor || this.done || this.tick - this.tapTick < TAP_COOLDOWN)
      return false;
    const i = this.signs.findIndex((o, j) => {
      const b = bounds(this.row.spots[j], o.scale ?? this.row.scale);
      return x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
    });
    if (i < 0) return false;
    this.tapTick = this.tick;
    this.choice = i;
    this.confirm();
    return true;
  }

  // The pick's board lit and slightly larger, the others dark, the arrow
  // over the pick's box.
  private place() {
    this.signs.forEach((o, i) => {
      const active = i === this.choice;
      this.put(o, this.row.spots[i], active ? this.row.active : this.row.scale);
      o.color = active
        ? NORMAL_COLOR
        : { mode: 0, r: -16, g: -16, b: -16, fade: 0 };
    });
    const spot = this.row.spots[this.choice];
    this.cursor!.x = spot.cx / ART_SCALE - 15;
    this.cursor!.y = spot.top / ART_SCALE - 10;
  }

  // A sign: one display of its image, held, hung by its spot's top edge.
  private sign(
    who: 'zaku' | 'pachelo',
    image: number,
    spot: Spot,
    scale = SIGN_SCALE,
  ) {
    const o = this.spawn(who, 0, 0, 0, SIGN_Z);
    this.put(o, spot, scale);
    o.frame = {
      pc: 0,
      image,
      duration: 0,
      dx: 0,
      dy: 0,
      flip_x: false,
      flip_y: false,
      ignore_facing: true,
      packed_image: image,
      extra_bytes: '',
    };
    o.displayed = true;
    o.timer = Infinity;
    return o;
  }

  // Where a sign's object stands for its spot and scale: a player's
  // display centres on o.x and bottoms on o.y, and the scene's sprite
  // scale grows from the top left, so the unscaled half-width shift
  // centres the box on spot.cx — bounds() of the same spot and scale is
  // the box it draws.
  private put(o: SelectObject, spot: Spot, scale: number) {
    o.x = spot.cx / ART_SCALE + (SIGN_W / 2) * (1 - scale);
    o.y = spot.top / ART_SCALE + SIGN_H;
    o.scale = scale;
  }
}

// The input word (0x414340): left 1, right 2, up 4, down 8, and the buttons
// A–D, E (bits 4–8).
function word(input: Input) {
  return (
    (input.left ? 1 : 0) |
    (input.right ? 2 : 0) |
    (input.jump ? 4 : 0) |
    (input.crouch ? 8 : 0) |
    (input.kick ? 0x10 : 0) |
    (input.hitUp ? 0x20 : 0) |
    (input.punch ? 0x80 : 0) |
    (input.throw ? 0x100 : 0)
  );
}
// 0x406ee0: the highest of A–F pressed.
function buttonIndex(pressed: number) {
  let index = 0;
  for (let bit = 0; bit < 6; bit++) if (pressed & (0x10 << bit)) index = bit;
  return index;
}
// 0x406f20 and 0x412056: a palette any other seat holds (player +0xe00b)
// moves on to the next of the eight, and the seat takes it. Authored:
// bounded to eight tries (not from the original game, which never seated
// more than eight), so in battles with more than eight seats a ninth or
// tenth seat accepts a duplicate palette once all eight are taken.
export function takePalette(held: number[], seat: number, palette: number) {
  for (
    let tries = 0;
    tries < 8 && held.some((other, i) => i !== seat && other === palette);
    tries++
  )
    palette = (palette + 1) % 8;
  held[seat] = palette;
}
// The battle sets each player's palette to its button (0x40789a, 0x408a9f),
// or in VS multi to the one its member's seat took (0x407577), and each
// fighter, player 1's first, moves off the other's as it enters (0x412056):
// the same button twice turns player 1's.
export function battlePalettes(buttons: number[]) {
  const held = [...buttons];
  buttons.forEach((palette, seat) => takePalette(held, seat, palette));
  return held;
}
