// HPA-1081: a CPU 5-TIMES. His table is 3-TIMES's less the entries for the
// commands his new moves renumber, plus his own (art/fivetimes/game/spec.json
// `cpu`): a row for each of his new moves and supers, each played here once,
// then whole Vs. CPU matches, a CPU on each side.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Who } from './characters';
import { CpuVM, CPU_CONTROLS, CPU_LEVEL, CPU_TABLES } from './cpu';
import type { CpuEntry } from './cpu';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import { wakeLeave } from './rules/wake';
import { playing } from './testing';

interface Spec {
  commands: { names: Record<string, string> };
  cpu: CpuEntry[];
  cpuStocks: Record<string, number>;
  cpuWake: Record<string, number>;
}
const spec = JSON.parse(
  readFileSync('art/fivetimes/game/spec.json', 'utf8'),
) as Spec;
const table = CPU_TABLES.fivetimes;
// The donor's rows kept, then his own.
const own = table.slice(table.length - spec.cpu.length);

const COMMAND = Object.fromEntries(
  Object.entries(spec.commands.names).map(([n, name]) => [name, Number(n)]),
) as Record<string, number>;
const ONE = COMMAND['ONE to FIVE!'];
const CATCH_UP = COMMAND['CATCH UP'];
const FASTER = COMMAND['FIVE TIMES FASTER'];
const PIN = COMMAND['PIN 5'];
const COMET = COMMAND['---cpu---'];
const NO_SUPER = 235;
// The scripts his moves play.
const CHAIN = [18020, 18030, 18040, 18050, 18060];
const SCRIPT = {
  catchUp: 18001,
  faster: 18070,
  pin: 18080,
  comet: 18090,
  caught: 18091,
};

const presses = (entry: CpuEntry) => entry.steps.map((s) => s.command);
const row = (command: number, flags: number) => {
  const found = own.find(
    (e) => e.flags === flags && presses(e).includes(command),
  );
  if (!found) throw new Error(`no row ${command} ${flags}`);
  return found;
};
const keyOf = (f: Fighter) => Number(String(playing(f)).split('+')[0]);

describe('CPU 5-TIMES’s table (HPA-1081)', () => {
  it('ends with his own rows, gated by stocks and by the wake as the spec says', () => {
    const gate = (entry: CpuEntry, gates: Record<string, number>) =>
      Math.max(0, ...presses(entry).map((c) => gates[c] ?? 0));
    expect(
      own.map(({ stocks, behind, ...rest }) => [
        rest,
        stocks ?? 0,
        behind ?? 0,
      ]),
    ).toEqual(
      spec.cpu.map((entry) => [
        entry,
        gate(entry, spec.cpuStocks),
        gate(entry, spec.cpuWake),
      ]),
    );
    expect(spec.cpuStocks).toEqual({ 1: 3, 2: 1, 3: 1, 16: 3 });
    expect(spec.cpuWake).toEqual({ [CATCH_UP]: 2 });
    // None of 3-TIMES's rows for his supers is left.
    for (const entry of table.slice(0, -own.length))
      for (const c of [1, 2, 3, COMET]) expect(presses(entry)).not.toContain(c);
  });

  it('calls the wake only with two waiting on the far side of the opponent', () => {
    const enters = (waiting: number[]) => {
      const cpu = new CpuVM(
        [{ ...row(CATCH_UP, 0), probability: 100 }],
        CPU_LEVEL,
        1,
        CPU_CONTROLS.fivetimes,
      );
      // He is right of his opponent, at 1000.
      const self = {
        x: 1400,
        y: 0,
        stock: 0,
        wake: {
          waiting: waiting.map((x) => ({ x })),
        } as unknown as Fighter['wake'],
        action: 'idle' as const,
        branch: null,
        marks: [],
        fuse: null,
        hp: 100,
        timed: null,
      };
      return cpu.input(self, { x: 1000, y: 0 }).command === CATCH_UP;
    };
    expect(enters([])).toBe(false);
    expect(enters([500])).toBe(false);
    // On his own side of the opponent they would not cross him.
    expect(enters([1200, 1600])).toBe(false);
    expect(enters([500, 1600])).toBe(false);
    expect(enters([500, 700])).toBe(true);
    expect(enters([500, 700, 1600])).toBe(true);
  });
});

interface Duel {
  // Source px between them as the CPU rolls.
  gap: number;
  input?: Input;
  setup?: (match: Match, ryuko: Fighter, five: Fighter) => void;
}
// One row of his table as the only entry the CPU rolls, played once: RYUKO, in
// the first seat, holds `input`; he, on her right with three stocks, is left
// with no entry once the row's has run.
function duel(entry: CpuEntry, seed: number, options: Duel) {
  const match = new Match('cpu', false, seed, ['ryuko', 'fivetimes']);
  const cpu = new CpuVM(
    [{ ...entry, probability: 100 }],
    CPU_LEVEL,
    seed + 101,
    CPU_CONTROLS.fivetimes,
  );
  match.cpu = cpu;
  const [ryuko, five] = match.fighters;
  five.x = 1400;
  five.stock = 3;
  ryuko.x = five.x - options.gap * 1.5;
  options.setup?.(match, ryuko, five);
  const inner = cpu as unknown as { entry: unknown };
  const keys = new Set<number>();
  const { stock } = five;
  let began = false;
  for (let t = 0; t < 700; t++) {
    // A super pays, and so ends its row (`paid`, cpu.ts), in the very tick of
    // a press that needs no wait.
    if (inner.entry || five.stock < stock) began = true;
    if (began && !inner.entry) cpu.entries = [];
    match.step(options.input ?? {});
    if (five.action === 'script') keys.add(keyOf(five));
  }
  return { keys, ryuko, five, began, taken: ryuko.maxHp - ryuko.hp };
}

// The share of 40 seeds in which `entry`'s duel does what `did` asks.
function share(
  entry: CpuEntry,
  options: Duel,
  did: (result: ReturnType<typeof duel>) => boolean,
) {
  let done = 0;
  for (let seed = 1; seed <= 40; seed++)
    if (did(duel(entry, seed, options))) done++;
  return done / 40;
}
// Two of his wait 300 and 400 source px past her.
const wake = (match: Match, ryuko: Fighter, five: Fighter) => {
  for (const x of [ryuko.x - 450, ryuko.x - 600]) {
    const at = five.x;
    five.x = x;
    wakeLeave(five, false, match.roundTicks);
    five.x = at;
  }
};

describe('CPU 5-TIMES’s rows, each played once (HPA-1081)', () => {
  it('runs ONE through to FIVE! on an opponent it meets', () => {
    const chain = row(ONE, 0);
    for (const gap of [70, 120, 180]) {
      expect(
        share(chain, { gap }, ({ keys }) => CHAIN.every((k) => keys.has(k))),
        `${gap}`,
      ).toBeGreaterThan(0.75);
    }
  });

  it('quickens with FIVE TIMES FASTER', () => {
    expect(
      share(row(FASTER, 0), { gap: 500 }, ({ keys }) =>
        keys.has(SCRIPT.faster),
      ),
    ).toBeGreaterThan(0.95);
  });

  // The row ends as the super pays (`paid`, cpu.ts), so its step presses no more.
  it('does not press FASTER again on the gauge it emptied', () => {
    const spent = (_: Match, __: Fighter, five: Fighter) => (five.stock = 1);
    expect(
      share(row(FASTER, 0), { gap: 500, setup: spent }, ({ keys }) =>
        keys.has(NO_SUPER),
      ),
    ).toBe(0);
  });

  it('puts PIN 5’s grenade on an opponent in its reach', () => {
    for (const gap of [60, 100, 160])
      expect(
        share(row(PIN, 0), { gap }, ({ taken }) => taken === 30),
        `${gap}`,
      ).toBeGreaterThan(0.95);
  });

  it('catches with FIVE-POINT COMET on the ground', () => {
    for (const gap of [40, 150, 280])
      expect(
        share(row(COMET, 0), { gap }, ({ keys }) => keys.has(SCRIPT.caught)),
        `${gap}`,
      ).toBeGreaterThan(0.95);
  });

  // The grab is for one on the floor: only the cast is asked of the row.
  it('casts FIVE-POINT COMET at a jumper', () => {
    expect(
      share(row(COMET, 2), { gap: 120, input: { jump: true } }, ({ keys }) =>
        keys.has(SCRIPT.comet),
      ),
    ).toBeGreaterThan(0.95);
  });

  it('calls two waiting past her through her, grounded or jumping', () => {
    for (const [flags, input] of [
      [0, {}],
      [2, { jump: true }],
    ] as const)
      expect(
        share(
          row(CATCH_UP, flags),
          { gap: 200, input, setup: wake },
          ({ keys, taken }) =>
            keys.has(SCRIPT.catchUp) && (flags === 2 || taken > 0),
        ),
        `${flags}`,
      ).toBeGreaterThan(0.95);
  });

  it('never calls them with none waiting', () => {
    expect(share(row(CATCH_UP, 0), { gap: 200 }, ({ began }) => began)).toBe(0);
  });
});

// One whole CPU match, his seat `side`, both seats driven by a CPU of their
// tables (the first seat's takes the second's rolls, as a story's do); with
// `stocks` his are held there.
function play(
  versus: Who,
  seed: number,
  side: 0 | 1,
  mine: readonly CpuEntry[] = table,
  stocks = -1,
) {
  const cast: [Who, Who] = side ? [versus, 'fivetimes'] : ['fivetimes', versus];
  const match = new Match('cpu', true, seed, cast, 'court', true);
  const inner = match as unknown as {
    cpus: CpuVM[];
    cpuDriven: boolean;
    driven(f: Fighter): boolean;
  };
  const cpu = new CpuVM(mine, CPU_LEVEL, seed + 101, CPU_CONTROLS.fivetimes);
  if (side) {
    match.cpu = cpu;
    inner.cpus[0] = new CpuVM(
      CPU_TABLES[versus],
      CPU_LEVEL,
      seed + 101,
      CPU_CONTROLS[versus],
    );
    inner.cpus[0].shared = cpu;
  } else {
    inner.cpus[0] = cpu;
    cpu.shared = inner.cpus[1];
    inner.cpus[1].reset(CPU_TABLES[versus], CPU_CONTROLS[versus]);
  }
  inner.driven = (f) =>
    inner.cpuDriven && Boolean(inner.cpus[match.fighters.indexOf(f)]);
  const keys = new Set<number>();
  let dealt = 0;
  let victim = match.fighters[1 - side];
  let hp = victim.hp;
  for (let t = 0; t < 90000 && !match.resultReady; t++) {
    if (stocks >= 0) match.fighters[side].stock = stocks;
    match.step({});
    const f = match.fighters[side];
    if (match.fighters[1 - side] !== victim) victim = match.fighters[1 - side];
    else if (victim.hp < hp) dealt += hp - victim.hp;
    hp = victim.hp;
    if (f.action === 'script') keys.add(keyOf(f));
  }
  expect(match.resultReady, `${versus} ${seed} ${side}`).toBe(true);
  return { keys, dealt };
}

describe('CPU 5-TIMES plays whole matches (HPA-1081)', () => {
  it('uses CATCH UP, the five-step skill and each super against RYUKO', () => {
    const sample = [7, 11].flatMap((seed) =>
      ([0, 1] as const).map((side) => play('ryuko', seed, side)),
    );
    for (const played of sample) expect(played.dealt).toBeGreaterThan(0);
    expect([...new Set(sample.flatMap((p) => [...p.keys]))]).toEqual(
      expect.arrayContaining([
        SCRIPT.catchUp,
        ...CHAIN,
        ...Object.values(SCRIPT),
      ]),
    );
  });

  // The CPU cannot see its stocks (the entries carry a gate: `stocks`), so a
  // press with none would play No super. Held at none he never does, and the
  // same table without its gates does.
  it('never presses a super he cannot pay for', () => {
    const gated = play('ryuko', 7, 1, table, 0);
    expect(gated.keys.has(NO_SUPER)).toBe(false);
    expect(gated.keys.has(CHAIN[0])).toBe(true);
    for (const key of [SCRIPT.faster, SCRIPT.pin, SCRIPT.comet])
      expect(gated.keys.has(key), `${key}`).toBe(false);
    const open = play(
      'ryuko',
      7,
      1,
      table.map((entry) => ({ ...entry, stocks: 0 })),
      0,
    );
    expect(open.keys.has(NO_SUPER)).toBe(true);
  });
});
