// Port of the engine's CPU (routine 0x411270, control type 1 at 0x4112f9),
// driven by the character's CPU table. It only produces input, so the CPU plays
// through the same rules as the player.
import { CHARACTERS } from './characters';
import type { Who } from './characters';
import { CONTROLS } from './commands';
import type { Control, Fighter, Input } from './matchTypes';
import { needMet } from './rules/needs';
import type { CpuNeed, CpuSight, Needy } from './rules/needs';
import { rand } from './standing';

export interface CpuStep {
  direction: number;
  command: number;
  duration: number;
  // Authored (SCWU-81): the scripts of its fighter (keys without their
  // "+offset") in which alone the step presses its command, so a combo's next
  // press is not thrown as a plain attack once the combo has missed or ended.
  // Once its fighter plays no script at all, the entry ends. Only an authored
  // fighter's table sets it, as `needs` below.
  during?: number[];
}
export interface CpuEntry {
  flags: number;
  probability: number;
  min: number;
  max: number;
  steps: CpuStep[];
  // Authored chains with narrow input windows can keep their step lengths
  // at every CPU level. The decision timer and choice of entry still roll.
  fixedTiming?: boolean;
  // Authored (HPA-1114): the stocks its fighter must hold before the CPU may
  // pick the entry, so an authored fighter's CPU never presses a super it
  // cannot pay for (the press plays NO SUPER). Only an authored fighter's table
  // sets it (spec.json `cpuStocks`, art/shuwa/README.md); the recovered tables
  // never do, and read as 0.
  stocks?: number;
  // Authored (SCWU-81): a condition of its fighter's state the pick asks for as
  // well (rules/needs.ts).
  needs?: CpuNeed;
}
// Ryuko's table: 100 slots of 111 bytes after the held-pose table, 43 used;
// Zoma's uses 44, Kiki's 43, Chung's 40, Amiro's 37, ANMC P's 45, Giant's 43,
// G Suneo's 41, Yo's 41, SIN's 42, LIZARD's 42, KAY's 38,
// DIDO's 48, SAKUYA's 42, ALEX's 40, SOU's 45, HISO's 43, ERUS's 52, OS FENG's 40,
// SEAN's 41, GON's 45, KATE's 46, REMU's 49, REAR's 43,
// GIGI's 42, SWW's 48, OGI's 48, ZIRO's 57, MASA's 38, 3-TIMES's 28,
// ZENKA's 47, Z-MEGA's 41, ALPHA's 45, SHIN-Z's 39, ZAKU's 22, PAC-HELO's 24,
// GOLF's 22, ASURA's 26, TTRO's 36, ASTROMAN's 38, YINAN's 42, AYA's 43,
// DoraEmon's 57, RARIO's 27, TRAINING's 27; an authored fighter's is its
// donor's less the entries for the commands its new moves renumber, plus
// theirs (export_authored).
export const RYUKO_CPU: readonly CpuEntry[] = CHARACTERS.ryuko.cpu;
export const CPU_TABLES: Record<Who, readonly CpuEntry[]> = Object.fromEntries(
  Object.entries(CHARACTERS).map(([who, { cpu }]) => [who, cpu]),
) as Record<Who, CpuEntry[]>;
// Ryuko's CPU presses the port's keys for its commands (authored); the
// others', with no keys for their CPU commands (Zoma's dashes, entries 22-24,
// Kiki's K' 18-20, Chung's cpu jump 21, Amiro's cpu mornign 20, ANMC P's cpu
// dash and cpu DJ 19-20 and G Suneo's ----cpu----- (HH Start, 345) and cpu
// dash 19-20), write every command into their history as the engine does
// (0x4115e3). So does an authored fighter's, whose moves no longer sit on
// Ryuko's keys (its own keys, authored.ts).
export const CPU_CONTROLS = Object.fromEntries(
  Object.keys(CHARACTERS).map((who) => [who, who === 'ryuko' ? CONTROLS : {}]),
) as Record<Who, Record<number, [Control, string?]>>;
// Authored: VS single has no CPU. Story mode sets each CPU's level (+0xdf61,
// 0x40ea34) from its slot in the battle step its 1P's scenario has reached
// (PLAYER +0x7cc9, 0x406a0b): Ryuko's first eight fights run 30 to 100.
export const CPU_LEVEL = 50;
// The scan draws a roll for every slot, used or not.
const SLOTS = 100;
// Tables 0x41f138/0x41f178 by direction nibble. The mirrored one applies when
// the CPU is right of its opponent, so F is always toward them.
const DIRECTIONS = [
  '',
  '',
  'F',
  'DF',
  'D',
  'DB',
  'B',
  'UB',
  'U',
  'UF',
  'B',
  'U',
  'F',
  'D',
  '',
  '',
];
type Body = Pick<Fighter, 'x' | 'y'>;
// The CPU's own fighter, whose stock and state gate the entries that name them,
// and whose script a step may wait on.
type Self = Pick<Fighter, 'x' | 'y' | 'stock' | 'action' | 'branch'> & Needy;
const airborne = (f: Body) => f.y < 0;
// The script its fighter plays, without its "+offset" (16030+5 is 16030).
const scriptKey = (f: Pick<Fighter, 'branch'>) =>
  Number(String(f.branch).split('+')[0]);
// Authored (HPA-1236): the widest gap a 1280 stage allows (its walls at 50
// and 1230), the farthest the CPU tables were written for. On a wider stage
// (Z Carrier Deck) a CPU farther away reads this gap, and so still walks in
// as it does from the far wall of an original stage; past it some tables
// hold no entry and the fighter would stand still.
const WIDEST_GAP = 1180;
const EMPTY_COMMANDS: ReadonlySet<number> = new Set();
// A CPU given no sight of the match: no mark closing, and no life low.
const NO_SIGHT: CpuSight = { closing: new Set(), lifeLine: 0 };

export class CpuVM {
  // Player +0xdf7d (decision timer), +0xdf75 (active entry), +0xdf81 (step)
  // and +0xdf79 (step timer).
  private timer = 0;
  private entry: CpuEntry | null = null;
  private step = -1;
  private stepTimer = 0;
  private last: Input = {};

  constructor(
    public entries: readonly CpuEntry[] = RYUKO_CPU,
    public level = CPU_LEVEL,
    public seed = 0,
    private controls = CONTROLS,
    // Authored (HPA-858): command numbers suppressed in the current match
    // (DoraEmon's EN command 42 in B.R.), skipped during the slot scan
    // while still drawing every slot's random roll.
    public blockedCommands: ReadonlySet<number> = EMPTY_COMMANDS,
  ) {}

  // Authored: the engine shares one rand seed with everything; the CPU keeps
  // its own, and the match draws its other rolls from it. A story's other
  // CPUs roll the first's (shared).
  shared: CpuVM = this;
  random(): number {
    if (this.shared !== this) return this.shared.random();
    const [seed, value] = rand(this.seed);
    this.seed = seed;
    return value;
  }

  input(self: Self, opponent: Body, sight = () => NO_SIGHT): Input {
    if (!this.entry) {
      if (!this.level || --this.timer > 0) return this.emit({});
      this.timer = (this.random() % (101 - this.level)) - this.level + 50;
      // Source pixels: the arena draws the source at 1.5x. Authored
      // (HPA-1236): no farther than WIDEST_GAP.
      const distance = Math.min(
        WIDEST_GAP,
        Math.floor(Math.abs(self.x - opponent.x) / 1.5),
      );
      for (let slot = 0; slot < SLOTS; slot++) {
        // Drawn for every slot, one a slot, so an entry its fighter lacks the
        // stocks for (below) leaves every later roll where it was.
        const roll = this.random() % 100;
        const entry = this.entries[slot];
        if (
          entry &&
          roll < entry.probability &&
          distance >= entry.min &&
          distance <= entry.max &&
          self.stock >= (entry.stocks ?? 0) &&
          (!entry.needs || needMet(entry.needs, self, opponent, sight())) &&
          Boolean(entry.flags & 1) === airborne(self) &&
          Boolean(entry.flags & 2) === airborne(opponent) &&
          !entry.steps.some((s) => this.blockedCommands.has(s.command))
        ) {
          this.entry = entry;
          this.step = -1;
          this.stepTimer = 0;
        }
      }
    }
    if (this.entry && --this.stepTimer < 0) {
      this.step++;
      const duration = this.entry.steps[this.step]?.duration ?? 0;
      // Drawn even as the entry ends.
      const extra = this.random() % (101 - this.level);
      this.stepTimer = duration + (this.entry.fixedTiming ? 0 : extra);
      if (this.step >= this.entry.steps.length) this.entry = null;
    }
    if (!this.entry) return this.emit({});
    const step = this.entry.steps[this.step];
    // Authored (SCWU-81): a step that waits on a move gives the entry up once
    // its fighter is out of every move (free again, or struck), so the CPU
    // decides again.
    if (step.during && self.action !== 'script') {
      this.entry = null;
      return this.emit({});
    }
    // The opponent may have left the exit before a held press can cancel.
    if (
      this.entry.needs === 'piercer' &&
      !needMet('piercer', self, opponent, sight())
    ) {
      this.entry = null;
      return this.emit({});
    }
    return this.emit(this.stepInput(step, self, opponent));
  }

  // Authored (SCWU-81): its fighter's script has paid stocks. An entry gated on
  // them ends its press there: its super is cast, and a press again, in what is
  // left of the step, would cast another or play NO SUPER. A next step that
  // waits on the super's own scripts (`during`) starts at once, a follow-up as
  // AKASHIC BUSTER's (HPA-1053); without one the entry is over.
  paid() {
    if (!this.entry?.stocks) return;
    if (this.entry.steps[this.step + 1]?.during) this.stepTimer = 0;
    else this.entry = null;
  }

  // 0x40f3a2: a CPU victim ignores its input and guards on rand % 100 < level.
  guards() {
    return this.random() % 100 < this.level;
  }

  // Each player's set-up (0x411f82–0x411fa0) clears its decision timer,
  // entry and step timer, so a CPU draws on its first fighting tick of every
  // round; the step (+0xdf81) stays, as each entry starts it afresh. VS
  // multi's player 2 takes its new member's table.
  reset(
    entries = this.entries,
    controls = this.controls,
    blockedCommands = this.blockedCommands,
  ) {
    [this.entries, this.controls, this.blockedCommands] = [
      entries,
      controls,
      blockedCommands,
    ];
    this.timer = this.stepTimer = 0;
    this.entry = null;
    this.last = {};
  }

  // A step holds its direction, and a command step adds its command, as
  // 0x411644 adds the step's direction to the command's input. The engine
  // clears the CPU's input history every time it runs (0x403300) and
  // rewrites the command, so a command step re-enters it each time; a port
  // button needs a release to count again, so it presses every other time
  // (authored). A command without a key goes to the match to write.
  private stepInput(step: CpuStep, self: Self, opponent: Body): Input {
    const toward = self.x > opponent.x ? 'left' : 'right';
    const away = toward === 'left' ? 'right' : 'left';
    const input: Input = {};
    const hold = (direction = '') => {
      if (direction.includes('F')) input[toward] = true;
      if (direction.includes('B')) input[away] = true;
      if (direction.includes('U')) input.jump = true;
      if (direction.includes('D')) input.crouch = true;
    };
    hold(DIRECTIONS[step.direction]);
    // Authored (SCWU-81): outside its `during` scripts it presses nothing.
    const id =
      !step.during || step.during.includes(scriptKey(self)) ? step.command : 0;
    const command = this.controls[id];
    if (command) {
      const [control, direction] = command;
      hold(direction);
      input[control] = !this.last[control];
    } else if (id) input.command = id;
    return input;
  }

  private emit(input: Input) {
    this.last = input;
    return input;
  }
}
