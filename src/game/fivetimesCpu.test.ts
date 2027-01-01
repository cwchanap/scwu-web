// HPA-1081: a CPU 5-TIMES. His table is 3-TIMES's less the entries for the
// commands his new moves renumber, plus his own (art/fivetimes/game/spec.json
// `cpu`): a row for each of his new moves and supers, each played here once,
// then whole Vs. CPU matches, a CPU on each side.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Who } from './characters';
import { brAnotherStages } from './br-another';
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
  sb: 238,
  launcher: 18110,
  rebirth: 18120,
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
  it('ends with his own rows, gated by stocks as the spec says', () => {
    expect(own.map(({ stocks, ...rest }) => [rest, stocks ?? 0])).toEqual(
      spec.cpu.map((entry) => [
        entry,
        Math.max(0, ...presses(entry).map((c) => spec.cpuStocks[c] ?? 0)),
      ]),
    );
    expect(spec.cpuStocks).toEqual({ 1: 3, 2: 1, 3: 1, 6: 1, 8: 2, 16: 3 });
    // CATCH UP waits for afterimages to call, FASTER for the last to end.
    for (const flags of [0, 2]) expect(row(CATCH_UP, flags).needs).toBe('wake');
    expect(row(FASTER, 0).needs).toBe('untimed');
    // None of 3-TIMES's rows for his supers is left.
    for (const entry of table.slice(0, -own.length))
      for (const c of [1, 2, 3, COMET]) expect(presses(entry)).not.toContain(c);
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
  it.each([
    [200, 400, true, 1, 0],
    [190, 400, true, 0, 0],
    [190, 400, false, 1, 0],
    [190, 100, true, 1, 0],
    [190, 400, true, 1, 40],
    [100, 400, false, 1, 30],
  ] as const)(
    'FIVEFOLD REBIRTH at %i life, gap %i, copies %s, stock %i heals %i',
    (hp, gap, copies, stock, healed) => {
      const { five, keys } = duel(row(COMMAND['FIVEFOLD REBIRTH'], 0), 1, {
        gap,
        setup(match, ryuko, five) {
          five.hp = hp;
          five.stock = stock;
          if (copies) wake(match, ryuko, five);
        },
      });
      expect(keys.has(18120)).toBe(healed > 0);
      expect(five.hp).toBe(hp + healed);
    },
  );

  it.each([false, true])(
    'FIVEFOLD REBIRTH after a B.R. knockdown, other enemies nearby: %s',
    (crowded) => {
      const match = Match.story(
        'anmc',
        brAnotherStages('anmc').stage3,
        1,
        undefined,
        undefined,
        true,
      );
      const [target, five] = match.fighters;
      expect(five.who).toBe('fivetimes');
      match.cpus.fill(null, 2);
      match.cpu = new CpuVM([], 100, 101, CPU_CONTROLS.fivetimes);
      while (match.roundTicks <= match.fightTick) match.step();
      match.cpu = new CpuVM(
        [{ ...row(COMMAND['FIVEFOLD REBIRTH'], 0), probability: 100 }],
        100,
        101,
        CPU_CONTROLS.fivetimes,
      );
      Object.assign(five, { x: 970, hp: 170, stock: 1 });
      Object.assign(target, { x: 800, action: 'knockdown', age: 0 });
      for (const [i, other] of match.fighters.entries())
        if (i > 1 && other.shown && match.hostile(1, i))
          other.x = crowded ? 1220 : 1580;
      match.step();
      expect(playing(five) === SCRIPT.rebirth).toBe(!crowded);
      expect(five.stock).toBe(crowded ? 1 : 0);
    },
  );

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

  it('does not quicken again while he still is', () => {
    const quick = (_: Match, __: Fighter, five: Fighter) =>
      (five.timed = { ticks: null });
    expect(
      share(row(FASTER, 0), { gap: 500, setup: quick }, ({ began }) => began),
    ).toBe(0);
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
        share(row(PIN, 0), { gap }, ({ taken }) => taken >= 200),
        `${gap}`,
      ).toBeGreaterThan(0.95);
  });

  it('uses SB at range and SKY CLEAVER against a jumper', () => {
    expect(
      duel(row(COMMAND.SB, 0), 1, {
        gap: 330,
      }).keys.has(SCRIPT.sb),
    ).toBe(true);
    expect(
      duel(row(COMMAND['SKY CLEAVER'], 2), 1, {
        gap: 100,
        input: { jump: true },
      }).keys.has(SCRIPT.launcher),
    ).toBe(true);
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
  vs = true,
  startHp?: number,
) {
  const cast: [Who, Who] = side ? [versus, 'fivetimes'] : ['fivetimes', versus];
  const match = new Match('cpu', true, seed, cast, 'court', vs);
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
  if (startHp !== undefined) match.fighters[side].hp = startHp;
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
    // Cover both openings: four stocks from the Menu, none from VS single.
    // PIN 5 ends an unhurt RYUKO before half life; one seat-0 match starts
    // hurt so the whole-match sample still exercises FIVEFOLD REBIRTH.
    const sample = ([0, 1] as const).flatMap((side) => [
      play('ryuko', 4, side, table, -1, false),
      play('ryuko', 5, side, table, -1, true, side === 0 ? 199 : undefined),
    ]);
    for (const played of sample) expect(played.dealt).toBeGreaterThan(0);
    // 18091 is the catch's outcome, not a CPU decision; the controlled row
    // above covers whether FIVE-POINT COMET connects.
    const decisions = Object.values(SCRIPT).filter(
      (key) => key !== SCRIPT.caught,
    );
    expect([...new Set(sample.flatMap((p) => [...p.keys]))]).toEqual(
      expect.arrayContaining([...CHAIN, ...decisions]),
    );
  });

  // The CPU cannot see its stocks (the entries carry a gate: `stocks`), so a
  // press with none would play No super. Held at none he never does, and the
  // same table without its gates does.
  it('never presses a super he cannot pay for', () => {
    const gated = play('ryuko', 7, 1, table, 0);
    expect(gated.keys.has(NO_SUPER)).toBe(false);
    expect(gated.keys.has(CHAIN[0])).toBe(true);
    for (const key of [
      SCRIPT.faster,
      SCRIPT.pin,
      SCRIPT.sb,
      SCRIPT.comet,
      SCRIPT.rebirth,
    ])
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
