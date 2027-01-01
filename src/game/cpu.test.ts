import { describe, expect, it } from 'vitest';
import { CPU_CONTROLS, CPU_LEVEL, CPU_TABLES, CpuVM, RYUKO_CPU } from './cpu';
import type { CpuEntry, CpuStep } from './cpu';
import { DEFAULT_CHEATS } from './cheats';
import { CHARACTERS, ORIGINALS } from './characters';
import { Match } from './match';
import { WAKE_CROSSING } from './rules/needs';
import type { Fighter } from './matchTypes';
import { rand } from './standing';

describe('recovered CPU table', () => {
  it("exports Zoma's 44 used entries", () => {
    expect(CPU_TABLES.zoma).toHaveLength(44);
    // Entry 40: 'cpu dash j' (command 24) from 400 to 640 source pixels.
    expect(CPU_TABLES.zoma[39]).toEqual({
      flags: 0,
      probability: 40,
      min: 400,
      max: 640,
      steps: [{ direction: 0, command: 24, duration: 1 }],
    });
  });

  it("exports Ryuko's 43 used entries", () => {
    expect(RYUKO_CPU).toHaveLength(43);
    // 登録1: walk forward for 20 ticks, 10%, 0–1400 source pixels.
    expect(RYUKO_CPU[0]).toEqual({
      flags: 0,
      probability: 10,
      min: 0,
      max: 1400,
      steps: [{ direction: 2, command: 0, duration: 20 }],
    });
    // Slot 40: DST (command 7) at 0–30 pixels, 90%.
    expect(RYUKO_CPU[40]).toEqual({
      flags: 0,
      probability: 90,
      min: 0,
      max: 30,
      steps: [{ direction: 0, command: 7, duration: 1 }],
    });
  });
});

// At level 100 each jitter is rand % 1 = 0 and every probability of 100
// passes, so selection and timing are exact without re-deriving the LCG.
// The CPU's own fighter also carries the state an entry may ask for.
const at = (x: number, y = 0) => ({
  x,
  y,
  stock: 0,
  action: 'idle' as Fighter['action'],
  branch: null as Fighter['branch'],
  marks: [] as Fighter['marks'],
  fuse: null as Fighter['fuse'],
  hp: 100,
  timed: null as Fighter['timed'],
  wake: {
    waiting: [],
    gapped: -Infinity,
    stood: null,
    trail: null,
    pace: 1,
    mirrored: false,
  } as Fighter['wake'],
});
const step = (direction: number, command = 0, duration = 3): CpuStep => ({
  direction,
  command,
  duration,
});
const entry = (steps: CpuStep[], rest: Partial<CpuEntry> = {}): CpuEntry => ({
  flags: 0,
  probability: 100,
  min: 0,
  max: 2000,
  steps,
  ...rest,
});
// Self at 300 and the opponent at 600: 200 source pixels apart.
function run(vm: CpuVM, count: number, self = at(300), opponent = at(600)) {
  return Array.from({ length: count }, () => vm.input(self, opponent));
}

describe('CPU decision and playback', () => {
  it('holds a step for its duration plus one, then gives no input as the entry ends', () => {
    const vm = new CpuVM([entry([step(2)])], 100);
    // Level 100 resets the decision timer to -50, so it picks again at once.
    expect(run(vm, 6).map((input) => !!input.right)).toEqual([
      true,
      true,
      true,
      true,
      false,
      true,
    ]);
  });

  it('plays steps in order until one is missing', () => {
    const vm = new CpuVM([entry([step(2, 0, 0), step(6, 0, 0)])], 100);
    expect(run(vm, 3)).toEqual([{ right: true }, { left: true }, {}]);
  });

  it('filters by probability, distance and who is airborne; the last pass wins', () => {
    const picks = (entries: CpuEntry[], self = at(300), opponent = at(600)) =>
      run(new CpuVM(entries, 100), 1, self, opponent)[0];
    expect(picks([entry([step(2)], { probability: 0 })])).toEqual({});
    expect(picks([entry([step(2)], { min: 201 })])).toEqual({});
    expect(picks([entry([step(2)], { max: 199 })])).toEqual({});
    expect(picks([entry([step(2)], { min: 200, max: 200 })])).toEqual({
      right: true,
    });
    expect(picks([entry([step(2)], { flags: 1 })])).toEqual({});
    expect(picks([entry([step(2)], { flags: 1 })], at(300, -10))).toEqual({
      right: true,
    });
    expect(picks([entry([step(2)], { flags: 2 })])).toEqual({});
    expect(
      picks([entry([step(2)], { flags: 2 })], at(300), at(600, -10)),
    ).toEqual({ right: true });
    expect(picks([entry([step(2)]), entry([step(6)])])).toEqual({
      left: true,
    });
  });

  it('turns directions toward and away from the opponent', () => {
    const facingLeft = (direction: number) =>
      run(new CpuVM([entry([step(direction)])], 100), 1, at(600), at(300))[0];
    expect(facingLeft(2)).toEqual({ left: true });
    expect(facingLeft(6)).toEqual({ right: true });
    expect(facingLeft(9)).toEqual({ jump: true, left: true });
    expect(facingLeft(5)).toEqual({ crouch: true, right: true });
    expect(facingLeft(1)).toEqual({});
  });

  it('presses a command on alternate ticks, including across repeated steps', () => {
    const punches = (steps: CpuStep[]) =>
      run(new CpuVM([entry(steps)], 100), steps.length * 2 + 1).map(
        (input) => input.punch,
      );
    // Duration 4: five ticks, pressed on the first, third and fifth.
    expect(
      run(new CpuVM([entry([step(0, 19, 4)])], 100), 6).map((i) => i.punch),
    ).toEqual([true, false, true, false, true, undefined]);
    // P:1 P:1 — the second step still gets its own press.
    expect(punches([step(0, 19, 1), step(0, 19, 1)])).toEqual([
      true,
      false,
      true,
      false,
      undefined,
    ]);
  });

  it("adds a step's direction to its command, as 0x411644 does", () => {
    // Slot 22: crouch (D) with P, a crouching punch.
    expect(RYUKO_CPU[22].steps[0]).toEqual({
      direction: 4,
      command: 19,
      duration: 1,
    });
    expect(run(new CpuVM([RYUKO_CPU[22]], 100), 1)[0]).toEqual({
      crouch: true,
      punch: true,
    });
  });

  it('maps commands to single controls', () => {
    const command = (id: number) =>
      run(new CpuVM([entry([step(0, id)])], 100), 1)[0];
    expect(command(8)).toEqual({ drill: true });
    expect(command(11)).toEqual({ jump: true, right: true });
    expect(command(14)).toEqual({ dash: true, left: true });
    expect(command(22)).toEqual({ cpuIori: true });
    expect(command(15)).toEqual({ ex: true });
    // Ryuko's table never uses 16, which has no key: it goes to the match.
    expect(command(16)).toEqual({ command: 16 });
  });

  it("writes Zoma's commands, with the step's direction held", () => {
    const vm = new CpuVM([entry([step(4, 19)])], 100, 0, CPU_CONTROLS.zoma);
    expect(run(vm, 2)).toEqual([
      { crouch: true, command: 19 },
      { crouch: true, command: 19 },
    ]);
  });

  it('stays off at level 0 without drawing', () => {
    const vm = new CpuVM([entry([step(2)])], 0);
    expect(run(vm, 5)).toEqual([{}, {}, {}, {}, {}]);
    expect(vm.seed).toBe(0);
  });

  it('guards on rand % 100 < level', () => {
    const always = new CpuVM([], 100);
    const never = new CpuVM([], 0);
    expect([always.guards(), always.guards()]).toEqual([true, true]);
    expect(never.guards()).toBe(false);
    expect(never.seed).not.toBe(0);
  });

  it('clears its timers and entry on reset, so it draws again at once', () => {
    const vm = new CpuVM([entry([step(2, 0, 90)])]);
    run(vm, 30);
    vm.reset(CPU_TABLES.zoma, CPU_CONTROLS.zoma);
    const fresh = new CpuVM(CPU_TABLES.zoma, 50, vm.seed, CPU_CONTROLS.zoma);
    expect(run(vm, 300)).toEqual(run(fresh, 300));
    expect(vm.seed).toBe(fresh.seed);
  });

  it('draws on the first fighting tick of every round (0x411f82)', () => {
    // The rolls a tick takes: a draw takes the timer's and every slot's.
    const rolls = (match: Match) => {
      let seed = match.cpu.seed;
      match.step();
      let count = 0;
      for (; seed !== match.cpu.seed && count < 1000; count++)
        [seed] = rand(seed);
      return count;
    };
    const match = new Match('cpu', true, 0, ['ryuko', 'zoma'], 'court');
    const counts: number[] = [];
    for (const round of [1, 2]) {
      while (match.round < round || match.roundTicks < match.fightTick)
        match.step();
      counts.push(rolls(match));
      // Mid-entry when the round ends: Zoma's CPU runs on through the KO.
      for (let t = 0; t < 345; t++) match.step();
      match.fighters[0].hp = 0;
    }
    expect(counts.every((count) => count > 100)).toBe(true);
  });

  it("plays Ryuko's table at the authored level", () => {
    const vm = new CpuVM(RYUKO_CPU);
    expect(vm.level).toBe(50);
    expect(run(vm, 200).some((input) => Object.keys(input).length)).toBe(true);
  });

  it('gives each summon its own table at the authored level, sharing the match CPU (HPA-972)', () => {
    const match = new Match('cpu', false, 7, ['ryuko', 'zoma']);
    match.summon('shinz', 1, DEFAULT_CHEATS);
    match.summon('zoma', -1, DEFAULT_CHEATS);
    const { cpus } = match as unknown as { cpus: (CpuVM | null)[] };
    expect(cpus).toHaveLength(4);
    expect(cpus[2]!.level).toBe(CPU_LEVEL);
    expect(cpus[3]!.level).toBe(CPU_LEVEL);
    // The engines share one random source (0x411270's shared rand).
    expect(cpus[2]!.shared).toBe(cpus[1]);
    expect(cpus[3]!.shared).toBe(cpus[1]);
  });
});

// HPA-1114: an authored fighter's CPU entry may name the stocks its fighter
// needs before the CPU picks it; the recovered fighters' tables never do.
describe('CPU entries gated on stocks (HPA-1114)', () => {
  const gated = (stocks: number) => entry([step(2)], { stocks });
  const pick = (vm: CpuVM, stock: number, self = {}) =>
    vm.input({ ...at(300), stock, ...self }, at(600));
  // How many rolls the generator gave from a seed to where the VM stands.
  const draws = (from: number, vm: CpuVM) => {
    let seed = from;
    let count = 0;
    for (; seed !== vm.seed && count < 1000; count++) [seed] = rand(seed);
    return count;
  };

  it('picks the entry from its stocks up, and skips it with fewer', () => {
    expect(pick(new CpuVM([gated(3)], 100), 2)).toEqual({});
    expect(pick(new CpuVM([gated(3)], 100), 3)).toEqual({ right: true });
    expect(pick(new CpuVM([gated(1)], 100), 0)).toEqual({});
    expect(pick(new CpuVM([gated(1)], 100), 1)).toEqual({ right: true });
    // An entry with no gate needs none, so it is picked with no stock too.
    expect(pick(new CpuVM([entry([step(2)])], 100), 0)).toEqual({
      right: true,
    });
  });

  it('lets the last entry it may pick win, so a skipped one yields to an earlier match', () => {
    const table = [entry([step(6)]), gated(3)];
    expect(pick(new CpuVM(table, 100), 2)).toEqual({ left: true });
    expect(pick(new CpuVM(table, 100), 3)).toEqual({ right: true });
  });

  // SCWU-81: the press lasts up to 50 ticks past the super it entered, and
  // pressed again with the stock spent it would play NO SUPER.
  it('gives the entry up once its super is paid for, though its step lasts on', () => {
    const press = [step(0, 1, 9)];
    // What it does on the next tick, with nothing left to pick.
    const afterPaying = (table: CpuEntry[]) => {
      const vm = new CpuVM(table, 100, 0, {});
      expect(pick(vm, 1)).toEqual({ command: 1 });
      expect(pick(vm, 1)).toEqual({ command: 1 });
      vm.paid();
      vm.entries = [];
      // A stock earned back meanwhile changes nothing.
      return pick(vm, 1);
    };
    expect(afterPaying([entry(press, { stocks: 1 })])).toEqual({});
    // An entry with no gate plays on, whatever its fighter spends.
    expect(afterPaying([entry(press)])).toEqual({ command: 1 });
  });

  // HPA-1053: AKASHIC BUSTER is paid for as it starts, and pressed on after.
  it('goes straight on to a follow-up `during` the super it paid for', () => {
    const vm = new CpuVM(
      [
        entry([step(0, 1, 9), { ...step(0, 2, 9), during: [500] }], {
          stocks: 1,
        }),
      ],
      100,
      0,
      {},
    );
    const cast = { action: 'script', branch: 500 } as const;
    expect(pick(vm, 1)).toEqual({ command: 1 });
    vm.paid();
    vm.entries = [];
    expect(pick(vm, 0, cast)).toEqual({ command: 2 });
    // Out of the super, the entry is over.
    expect(pick(vm, 0)).toEqual({});
    expect(pick(vm, 0, cast)).toEqual({});
  });

  it("still draws every slot's roll when it skips an entry", () => {
    const seed = 7;
    const rolls = (entries: CpuEntry[], stock: number) => {
      const vm = new CpuVM(entries, 100, seed);
      pick(vm, stock);
      return draws(seed, vm);
    };
    // The timer's roll and one for each of the 100 slots, used or not: the
    // same whether the entry matched, was skipped for its stocks, or was never
    // in range, so the rolls after it (and every fighter without a gate) stay
    // where they were.
    const unmatched = entry([step(2)], { probability: 0 });
    expect(rolls([unmatched], 3)).toBe(101);
    expect(rolls([gated(3)], 2)).toBe(101);
    expect(rolls([gated(3), gated(2)], 0)).toBe(101);
    // Skipping does not move the generator on from where not matching leaves it.
    const left = new CpuVM([gated(3)], 100, seed);
    const same = new CpuVM([unmatched], 100, seed);
    pick(left, 2);
    pick(same, 3);
    expect(left.seed).toBe(same.seed);
  });

  it("is set by none of the recovered fighters' tables, and gates SHUWA's skills on their stocks", () => {
    for (const who of Object.keys(ORIGINALS))
      expect(
        CPU_TABLES[who as keyof typeof CPU_TABLES].some(
          (e) => e.stocks !== undefined,
        ),
        who,
      ).toBe(false);
    // His commands that CPU entries gate: THREE MINUTES 2 costs all three
    // stocks, GIANT STEP 3 and SPECIUM RAY 4 one each; every entry of his
    // table that presses one names that many (the highest, when it presses
    // two), and the rest of the table (skills that cost none) names none.
    const gate: Record<number, number> = { 2: 3, 3: 1, 4: 1 };
    const table = CPU_TABLES.shuwa;
    const pressed = (e: CpuEntry) => e.steps.map((t) => t.command);
    expect(table.filter((e) => e.stocks !== undefined).length).toBeGreaterThan(
      0,
    );
    for (const entry of table)
      expect(entry.stocks, JSON.stringify(entry.steps)).toBe(
        pressed(entry).some((c) => gate[c])
          ? Math.max(...pressed(entry).map((c) => gate[c] ?? 0))
          : undefined,
      );
    // He has a THREE MINUTES entry of his own: from any range, 80 in 100.
    expect(CHARACTERS.shuwa.cpu).toContainEqual({
      flags: 0,
      probability: 80,
      min: 0,
      max: 450,
      steps: [{ direction: 0, command: 2, duration: 1 }],
      stocks: 3,
    });
  });
});

// SCWU-81: an authored entry may ask for a condition of its fighter's state
// (`needs`, rules/needs.ts), and a step may wait on her move (`during`). The
// recovered tables set neither.
describe('CPU entries that ask of their fighter (SCWU-81)', () => {
  const mark = (x: number) => ({ x });
  const pick = (
    need: CpuEntry['needs'],
    self: Partial<ReturnType<typeof at>> = {},
    sight = { closing: new Set<{ x: number }>(), lifeLine: 30 },
  ) =>
    new CpuVM([entry([step(2)], { needs: need })], 100).input(
      { ...at(300), ...self },
      at(600),
      () => sight,
    );
  const yes = { right: true };

  it('picks a `hole` entry only with a usable mark near the target', () => {
    expect(pick('hole')).toEqual({});
    expect(pick('hole', { marks: [mark(600)] })).toEqual(yes);
    // Within HOLE_REACH (120) of the target, either side, and no farther.
    expect(pick('hole', { marks: [mark(480)] })).toEqual(yes);
    expect(pick('hole', { marks: [mark(721)] })).toEqual({});
    expect(pick('hole', { marks: [mark(100), mark(720)] })).toEqual(yes);
    // Not while its own fuse burns, nor on a mark that is closing.
    const fuse = { ticks: 9, action: 1, offset: 0, z: 1, super: true };
    expect(pick('hole', { marks: [mark(600)], fuse })).toEqual({});
    const closing = mark(600);
    expect(
      pick(
        'hole',
        { marks: [closing] },
        { closing: new Set([closing]), lifeLine: 30 },
      ),
    ).toEqual({});
  });

  it('picks a `lowLife` entry only at or below the life line, out of its timed state', () => {
    expect(pick('lowLife', { hp: 31 })).toEqual({});
    expect(pick('lowLife', { hp: 30 })).toEqual(yes);
    // Not knocked out, whatever the line.
    expect(pick('lowLife', { hp: 0 })).toEqual({});
    expect(pick('lowLife', { hp: 1, timed: { ticks: 5 } })).toEqual({});
    expect(pick('lowLife', { hp: 1, timed: { ticks: null } })).toEqual({});
  });

  it('picks an `untimed` entry only out of its timed state', () => {
    expect(pick('untimed')).toEqual(yes);
    expect(pick('untimed', { timed: { ticks: 5 } })).toEqual({});
    expect(pick('untimed', { timed: { ticks: null } })).toEqual({});
  });

  it('picks a `downwind` or an `upwind` entry by the side the target stands on, never both', () => {
    const sight = (wind?: number) => ({
      closing: new Set<{ x: number }>(),
      lifeLine: 30,
      wind,
    });
    // It stands at 300, its target at 600: a wind to the right carries to it.
    expect(pick('downwind', {}, sight(1))).toEqual(yes);
    expect(pick('upwind', {}, sight(1))).toEqual({});
    expect(pick('downwind', {}, sight(-1))).toEqual({});
    expect(pick('upwind', {}, sight(-1))).toEqual(yes);
    // From the target's other side the two swap.
    expect(pick('downwind', { x: 900 }, sight(1))).toEqual({});
    expect(pick('upwind', { x: 900 }, sight(1))).toEqual({ left: true });
    // With no wind every target is downwind.
    for (const wind of [0, undefined]) {
      expect(pick('downwind', {}, sight(wind))).toEqual(yes);
      expect(pick('upwind', {}, sight(wind))).toEqual({});
    }
  });

  it('picks a `wake` entry only with WAKE_CROSSING afterimages past the target', () => {
    // It stands at 300, its target at 600.
    type Waiting = Fighter['wake']['waiting'][number];
    const waiting = (...xs: number[]) => ({
      wake: { ...at(300).wake, waiting: xs.map((x) => ({ x }) as Waiting) },
    });
    const past = Array.from({ length: WAKE_CROSSING }, (_, i) => 700 + i * 50);
    expect(pick('wake')).toEqual({});
    expect(pick('wake', waiting(...past.slice(1)))).toEqual({});
    // On its own side of the target they would not cross it.
    expect(pick('wake', waiting(100, 500))).toEqual({});
    expect(pick('wake', waiting(100, ...past.slice(1)))).toEqual({});
    expect(pick('wake', waiting(...past))).toEqual(yes);
    expect(pick('wake', waiting(100, ...past))).toEqual(yes);
  });

  it("draws every slot's roll whether the condition holds or not", () => {
    const seed = 7;
    const after = (entries: CpuEntry[]) => {
      const vm = new CpuVM(entries, 100, seed);
      vm.input(at(300), at(600));
      return vm.seed;
    };
    const unmatched = entry([step(2)], { probability: 0 });
    expect(after([entry([step(2)], { needs: 'hole' })])).toBe(
      after([unmatched]),
    );
  });

  // A command step, then one that presses 19 while its fighter plays 16021 or
  // 16024, holding forward.
  const waiting = () =>
    new CpuVM(
      [
        entry([
          step(0, 7, 0),
          { direction: 2, command: 19, duration: 9, during: [16021, 16024] },
        ]),
      ],
      100,
      0,
      {},
    );
  const playingScript = (branch: Fighter['branch']) => ({
    ...at(300),
    action: 'script' as const,
    branch,
  });

  it('presses a `during` step only while its fighter plays one of those scripts', () => {
    const vm = waiting();
    const given = (branch: Fighter['branch']) =>
      vm.input(playingScript(branch), at(600));
    expect(given(16020)).toEqual({ command: 7 });
    // Another script: the direction is held, and nothing is pressed.
    expect(given(16020)).toEqual({ right: true });
    // A listed one, at its start or a later offset.
    expect(given(16021)).toEqual({ right: true, command: 19 });
    expect(given('16024+3')).toEqual({ right: true, command: 19 });
    expect(given(16023)).toEqual({ right: true });
  });

  it('gives a `during` step its entry up once its fighter plays no script, and picks again', () => {
    for (const action of ['idle', 'hit'] as const) {
      const vm = waiting();
      vm.input(playingScript(16020), at(600));
      vm.input(playingScript(16021), at(600));
      expect(vm.input({ ...at(300), action }, at(600)), action).toEqual({});
      // The next tick picks afresh: its command step again, not the rest of
      // the old entry.
      expect(vm.input(at(300), at(600)), action).toEqual({ command: 7 });
    }
  });

  it("is set by none of the recovered fighters' tables", () => {
    for (const who of Object.keys(ORIGINALS))
      expect(
        CPU_TABLES[who as keyof typeof CPU_TABLES].some(
          (e) =>
            e.needs !== undefined ||
            e.steps.some((s) => s.during !== undefined),
        ),
        who,
      ).toBe(false);
  });
});
