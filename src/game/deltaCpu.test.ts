import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { phaseOf } from './characters';
import type { Who } from './characters';
import { CpuVM, CPU_CONTROLS, CPU_LEVEL, CPU_TABLES } from './cpu';
import type { CpuEntry } from './cpu';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import { playing } from './testing';

// HPA-1011: a CPU DELTA from his two tables (art/delta/game/spec.json): `cpu`
// for the calm part of a round (above 30% of his life) and `phase.cpu` for
// BLASTER, which the crack hands the CPU (rules/phase.ts). The tests play whole
// Vs. CPU matches, a CPU on each side, and assert on what he enters, not on how
// long a match takes.

interface Step {
  direction: number;
  command: number;
  duration: number;
}
interface Spec {
  commands: { names: Record<string, string> };
  cpu: CpuEntry[];
  cpuStocks: Record<string, number>;
  phase: { cpu: CpuEntry[] };
}
const spec = JSON.parse(
  readFileSync('art/delta/game/spec.json', 'utf8'),
) as Spec;

// The command numbers of his entries (spec.json `commands.names`).
const COMMAND = Object.fromEntries(
  Object.entries(spec.commands.names).map(([n, name]) => [name, Number(n)]),
) as Record<string, number>;
const { LUNGE, PASS, VOLTEKKA, FLASHBACK, ECHO } = COMMAND;
const CRASH = COMMAND['CRASH INTRUDE'];
const WALL = COMMAND['LANCE WALL'];
const RECALL = COMMAND['FULL RECALL'];
const BLASTER_VOLTEKKA = COMMAND['BLASTER VOLTEKKA'];
const PRY = COMMAND.PRY;
const FORWARD = 2;
// The basic attacks' keys (his kept entries 19 and 20) and the scripts he plays.
const [PUNCH, KICK] = [19, 20];
const PRESSED = {
  lance: [178, 180, 181],
  split: [186, 188, 189],
  lunge: [17010, 17012, 17014],
  pass: [17020, 17022, 17024],
  crash: [17030],
  wall: [17040, 17042],
  voltekka: [17110],
  recall: [17130, 17140],
  echo: [17170],
  pry: [196],
  blaster: [17160],
  flashback: [17120],
};
const NO_SUPER = 251;

const presses = (entry: CpuEntry) => entry.steps.map((s: Step) => s.command);
const pressing = (table: readonly CpuEntry[], command: number) =>
  table.filter((entry) => presses(entry).includes(command));

describe('CPU DELTA’s tables (HPA-1011)', () => {
  // The exporter gives the calm table RYUKO's rows for the commands he keeps,
  // then his own; BLASTER's is his own alone (a phase's table replaces it).
  it('has the calm table after RYUKO’s kept rows, and BLASTER’s own, each gated by stocks', () => {
    const calm = CPU_TABLES.delta;
    const blaster = phaseOf('delta')!.cpu!;
    expect(calm.length).toBe(29 + spec.cpu.length);
    expect(blaster.length).toBe(spec.phase.cpu.length);
    // The rows are the spec's, a stock gate added where `cpuStocks` names one.
    const gate = (entry: CpuEntry) =>
      Math.max(0, ...presses(entry).map((c) => spec.cpuStocks[c] ?? 0));
    for (const [table, own] of [
      [calm.slice(29), spec.cpu],
      [blaster, spec.phase.cpu],
    ] as const) {
      expect(
        table.map(({ stocks, ...rest }) => [rest, stocks ?? 0]),
        'own rows',
      ).toEqual(own.map((entry) => [entry, gate(entry)]));
    }
    // One stock for VOLTEKKA, FLASHBACK and ECHO, three for FULL RECALL and
    // BLASTER VOLTEKKA; nothing else is gated.
    expect(spec.cpuStocks).toEqual({
      [VOLTEKKA]: 1,
      [FLASHBACK]: 1,
      [RECALL]: 3,
      [BLASTER_VOLTEKKA]: 3,
      [ECHO]: 1,
    });
    for (const table of [calm, blaster])
      for (const entry of table) {
        const supers = presses(entry).filter((c) => c in spec.cpuStocks);
        expect(entry.stocks ?? 0).toBe(
          Math.max(0, ...supers.map((c) => spec.cpuStocks[c])),
        );
      }
  });

  it('presses only his own commands, and each table the ones of its half of the round', () => {
    const calm = CPU_TABLES.delta.slice(29);
    const blaster = phaseOf('delta')!.cpu!;
    const all = new Set([...Object.values(COMMAND), PUNCH, KICK, 13, 17, 0]);
    for (const table of [calm, blaster])
      for (const entry of table)
        for (const c of presses(entry)) expect(all.has(c), `${c}`).toBe(true);
    // Calm: the lance and split chains, LUNGE, PASS and PRY, LANCE WALL's
    // walk-in, CRASH INTRUDE and VOLTEKKA from afar, FULL RECALL and ECHO.
    for (const command of [
      PUNCH,
      KICK,
      LUNGE,
      PASS,
      PRY,
      WALL,
      CRASH,
      VOLTEKKA,
      RECALL,
      ECHO,
    ])
      expect(pressing(calm, command).length, `calm ${command}`).toBeGreaterThan(
        0,
      );
    // BLASTER: the same skills, CRASH INTRUDE often, BLASTER VOLTEKKA,
    // FLASHBACK and ECHO; no guard and no LANCE WALL (BLASTER has none), no
    // FULL RECALL (refused there) and no VOLTEKKA of the calm kind.
    for (const command of [
      PUNCH,
      KICK,
      LUNGE,
      PASS,
      PRY,
      CRASH,
      BLASTER_VOLTEKKA,
      FLASHBACK,
      ECHO,
    ])
      expect(
        pressing(blaster, command).length,
        `blaster ${command}`,
      ).toBeGreaterThan(0);
    for (const command of [WALL, RECALL, VOLTEKKA])
      expect(pressing(blaster, command), `blaster ${command}`).toEqual([]);
    // CRASH INTRUDE is the one he plays often there, from any distance.
    const crash = pressing(blaster, CRASH).find((e) => e.steps.length === 1)!;
    expect([crash.min, crash.max]).toEqual([0, 1180]);
    expect(crash.probability).toBeGreaterThanOrEqual(30);
  });

  // The CPU draws one roll a slot: an entry matches by its odds, and the last
  // that does is played, none leaving him standing. A fighter on the ground
  // (flags 0 and 2: the opponent in the air) always has an entry in BLASTER's
  // table and nearly always in the calm one.
  it('leaves him an entry to play at every distance: never in BLASTER, almost never in the calm part', () => {
    const miss = (table: readonly CpuEntry[], flags: number, gap: number) =>
      table
        .filter((e) => e.flags === flags && gap >= e.min && gap <= e.max)
        .reduce((none, e) => none * (1 - e.probability / 100), 1);
    for (const flags of [0, 2]) {
      let worst = 0;
      for (let gap = 0; gap <= 1180; gap++) {
        expect(miss(phaseOf('delta')!.cpu!, flags, gap)).toBe(0);
        worst = Math.max(worst, miss(CPU_TABLES.delta, flags, gap));
      }
      expect(worst, `flags ${flags}`).toBeLessThan(0.1);
    }
    // The walk-in: forward with LANCE WALL's command in one step, which the
    // guard rule reads as the key held (rules/guardwalk.ts).
    const walkIn = spec.cpu.find(
      (e) => e.flags === 0 && e.probability === 100,
    )!;
    expect(walkIn.steps).toEqual([
      { direction: FORWARD, command: WALL, duration: 60 },
    ]);
    expect(walkIn.min).toBeLessThanOrEqual(150);
    expect(walkIn.max).toBeGreaterThanOrEqual(1180);
  });
});

// One whole CPU match: DELTA's seat `side`, both seats driven by a CPU of their
// tables (the first seat's takes the second's rolls, as a story's do). Each
// scan the CPU makes (the decision after its timer) is counted, and the scans
// that left a grounded DELTA with no entry.
class Watcher extends CpuVM {
  scans = 0;
  empty = 0;
  override input(
    self: Parameters<CpuVM['input']>[0],
    opponent: Parameters<CpuVM['input']>[1],
  ) {
    const inner = this as unknown as { entry: unknown; timer: number };
    const scans = !inner.entry && this.level > 0 && inner.timer <= 1;
    const result = super.input(self, opponent);
    if (scans && self.y >= 0) {
      this.scans++;
      if (!inner.entry) this.empty++;
    }
    return result;
  }
}

const keyOf = (f: Fighter) => Number(String(playing(f)).split('+')[0]);

interface Played {
  calm: Set<number>;
  blaster: Set<number>;
  scans: number;
  empty: number;
  // Whether the table was BLASTER's from the crack to the round's end and the
  // calm one before it and in the next round, tick by tick.
  tables: { calm: number; blaster: number; wrong: number };
  cracked: boolean;
  won: boolean;
  noSuper: boolean;
}

function play(
  versus: Who,
  seed: number,
  side: 0 | 1,
  table: readonly CpuEntry[] = CPU_TABLES.delta,
  stocks = -1,
): Played {
  const cast: [Who, Who] = side ? [versus, 'delta'] : ['delta', versus];
  const match = new Match('cpu', true, seed, cast, 'court', true);
  const inner = match as unknown as {
    cpus: CpuVM[];
    cpuDriven: boolean;
    driven(f: Fighter): boolean;
  };
  const delta = new Watcher(table, CPU_LEVEL, seed + 101, CPU_CONTROLS.delta);
  if (side) {
    match.cpu = delta;
    inner.cpus[0] = new CpuVM(
      CPU_TABLES[versus],
      CPU_LEVEL,
      seed + 101,
      CPU_CONTROLS[versus],
    );
    inner.cpus[0].shared = delta;
  } else {
    inner.cpus[0] = delta;
    delta.shared = inner.cpus[1];
    inner.cpus[1].reset(CPU_TABLES[versus], CPU_CONTROLS[versus]);
  }
  inner.driven = (f) =>
    inner.cpuDriven && Boolean(inner.cpus[match.fighters.indexOf(f)]);
  const played: Played = {
    calm: new Set(),
    blaster: new Set(),
    scans: 0,
    empty: 0,
    tables: { calm: 0, blaster: 0, wrong: 0 },
    cracked: false,
    won: false,
    noSuper: false,
  };
  for (let t = 0; t < 90000 && !match.resultReady; t++) {
    // His stocks held where a test asks, however he earns them.
    if (stocks >= 0) match.fighters[side].stock = stocks;
    match.step({});
    // Each round seats new fighters: his seat is read afresh.
    const f = match.fighters[side];
    if (f.phase?.on) {
      played.cracked = true;
      played.tables.blaster++;
      if (delta.entries !== phaseOf('delta')!.cpu) played.tables.wrong++;
    } else if (!f.phase) {
      played.tables.calm++;
      if (delta.entries !== table) played.tables.wrong++;
    }
    if (f.action === 'script') {
      const key = keyOf(f);
      // Between the blow that makes him due and the crack, and while the look
      // fades after the round, he is in neither half.
      if (!f.phase) played.calm.add(key);
      else if (f.phase.on) played.blaster.add(key);
      if (key === NO_SUPER) played.noSuper = true;
    }
  }
  expect(match.resultReady, `${versus} ${seed} ${side}`).toBe(true);
  played.scans = delta.scans;
  played.empty = delta.empty;
  played.won = match.winner === (side ? 'opponent' : 'player');
  return played;
}

// Matches are shared between the tests that read them.
const matches = new Map<string, Played>();
const match = (versus: Who, seed: number, side: 0 | 1) => {
  const key = `${versus} ${seed} ${side}`;
  if (!matches.has(key)) matches.set(key, play(versus, seed, side));
  return matches.get(key)!;
};
const SAMPLE = [1, 2].flatMap((seed) =>
  ([0, 1] as const).map((side) => match('ryuko', seed, side)),
);
const union = (key: 'calm' | 'blaster') =>
  new Set(SAMPLE.flatMap((played) => [...played[key]]));

describe('CPU DELTA plays whole matches (HPA-1011)', () => {
  it('plays each move of the calm table, and keeps to his own tables’ moves', () => {
    const calm = union('calm');
    expect(calm.has(NO_SUPER)).toBe(false);
    expect([...calm]).toEqual(
      expect.arrayContaining([
        // The lance chain and the split chain, LUNGE · SPLIT · JOIN and
        // PASS · BACK · ROUND, PRY, LANCE WALL's walk-in, CRASH INTRUDE,
        // VOLTEKKA, FULL RECALL into PAYBACK and ECHO.
        ...PRESSED.lance,
        ...PRESSED.split,
        ...PRESSED.lunge,
        ...PRESSED.pass,
        ...PRESSED.pry,
        ...PRESSED.wall,
        ...PRESSED.crash,
        ...PRESSED.voltekka,
        ...PRESSED.recall,
        ...PRESSED.echo,
      ]),
    );
    // Not the ones that wait for BLASTER.
    for (const key of [...PRESSED.blaster, ...PRESSED.flashback])
      expect(calm.has(key), `${key}`).toBe(false);
  });

  it('plays BLASTER’s table from the crack to the round’s end, and gives the calm one back in the next round', () => {
    expect(SAMPLE.some((played) => played.cracked)).toBe(true);
    for (const played of SAMPLE) {
      expect(played.tables.wrong).toBe(0);
      expect(played.tables.calm).toBeGreaterThan(0);
    }
    expect(SAMPLE.some((played) => played.tables.blaster > 0)).toBe(true);
    // A round that cracked him and went on to another was played again with
    // the calm table (`wrong` counts any tick the table was not the phase's).
    const blaster = union('blaster');
    expect([...blaster]).toEqual(
      expect.arrayContaining([
        // CRASH INTRUDE, BLASTER VOLTEKKA, FLASHBACK and ECHO, the skills and
        // the chains.
        ...PRESSED.crash,
        ...PRESSED.blaster,
        ...PRESSED.flashback,
        ...PRESSED.echo,
        ...PRESSED.lance,
        ...PRESSED.lunge.slice(0, 1),
        ...PRESSED.pass.slice(0, 1),
        ...PRESSED.pry,
      ]),
    );
    // BLASTER has no guard, so no LANCE WALL, no FULL RECALL and no NO SUPER.
    for (const key of [
      ...PRESSED.wall,
      ...PRESSED.recall,
      ...PRESSED.voltekka,
      NO_SUPER,
    ])
      expect(blaster.has(key), `${key}`).toBe(false);
  });

  it('attacks without standing by above 30%: no grounded decision of his is left without an entry but a few', () => {
    const scans = SAMPLE.reduce((n, played) => n + played.scans, 0);
    const empty = SAMPLE.reduce((n, played) => n + played.empty, 0);
    expect(scans).toBeGreaterThan(500);
    expect(empty / scans).toBeLessThan(0.02);
  });

  // The CPU cannot see its stocks (the entries carry a gate: `stocks`), so a
  // press with none would play NO SUPER. Held at none he never does, and the
  // same table without its gates does.
  it('never presses a super he cannot pay for: no NO SUPER, where the same table without its gates plays it', () => {
    const gated = play('ryuko', 1, 1, CPU_TABLES.delta, 0);
    expect(gated.noSuper).toBe(false);
    expect(gated.calm.has(PRESSED.lunge[0])).toBe(true);
    for (const key of [
      ...PRESSED.voltekka,
      ...PRESSED.recall,
      ...PRESSED.echo,
      ...PRESSED.blaster,
      ...PRESSED.flashback,
    ])
      expect(gated.calm.has(key) || gated.blaster.has(key), `${key}`).toBe(
        false,
      );
    const open = play(
      'ryuko',
      1,
      1,
      CPU_TABLES.delta.map((entry) => ({ ...entry, stocks: 0 })),
      0,
    );
    expect(open.noSuper).toBe(true);
  });

  // The three the ticket measured him against. The boss wins clearly more than
  // he loses: not a rule of the game, a guard that his tables keep him there.
  it('wins clearly more of his matches than he loses to RYUKO, CHUNG and SHUWA', () => {
    const results = (['ryuko', 'chung', 'shuwa'] as const).flatMap((versus) =>
      ([1] as const).flatMap((seed) =>
        ([0, 1] as const).map((side) => match(versus, seed, side).won),
      ),
    );
    const wins = results.filter(Boolean).length;
    expect(wins).toBeGreaterThanOrEqual(Math.ceil((results.length * 2) / 3));
  });
});

// RYUKO is the first seat, DELTA the second, past the intro. `setup` places
// them once, `place` each tick before the step; the first seat plays `input`
// each tick (a human's).
interface Duel {
  table?: readonly CpuEntry[];
  input?: Input;
  setup?: (ryuko: Fighter, delta: Fighter) => void;
  place?: (ryuko: Fighter, delta: Fighter) => void;
  ticks?: number;
}
function duel(seed: number, options: Duel = {}) {
  const { table = CPU_TABLES.delta, input = {}, ticks = 3000 } = options;
  const match = new Match('cpu', false, seed, ['ryuko', 'delta']);
  match.cpu = new CpuVM(table, CPU_LEVEL, seed + 101, CPU_CONTROLS.delta);
  const [ryuko, delta] = match.fighters;
  options.setup?.(ryuko, delta);
  const keys: number[] = [];
  const xs: number[] = [];
  for (let t = 0; t < ticks; t++) {
    options.place?.(ryuko, delta);
    match.step(input);
    keys.push(keyOf(delta));
    xs.push(delta.x);
  }
  return { match, keys, xs, ryuko, delta };
}

describe('CPU DELTA against what a player does (HPA-1011)', () => {
  // A CPU presses no key: the step that writes LANCE WALL's command with
  // forward holds the guard up and walks him in at its slow pace, and he drops
  // it as the step ends (rules/guardwalk.ts).
  it('walks in behind LANCE WALL: raises, walks with the guard up for the step and drops it', () => {
    const walkIn = spec.cpu.find(
      (e) => e.flags === 0 && e.probability === 100,
    )!;
    const { keys, xs } = duel(1, { table: [walkIn], ticks: 400 });
    const [RAISE, STANCE, WALK, DROP] = [17040, 17041, 17042, 17043];
    expect(keys[0]).toBe(RAISE);
    // The step lasts 60 ticks and up to 50 more, after the 20 of the raise.
    expect(keys.filter((k) => k === WALK).length).toBeGreaterThanOrEqual(55);
    const dropped = keys.indexOf(DROP);
    expect(dropped).toBeGreaterThan(keys.indexOf(WALK));
    // The guard is all he plays until it is down, and he is nearer her than
    // he began (she is on the left, he walks toward her).
    expect(
      keys.slice(0, dropped).every((k) => [RAISE, STANCE, WALK].includes(k)),
    ).toBe(true);
    expect(xs[dropped]).toBeLessThan(xs[0] - 30);
  });

  // A player who only guards gets PRY (a throw gets through a guard) and
  // VOLTEKKA (no guard stops the beam); one who keeps away gets CRASH INTRUDE
  // from afar, where nothing else of his reaches. He is given three stocks
  // first, which his CPU cannot see (its entries only wait for them).
  it('gives a player who only guards PRY and VOLTEKKA', () => {
    const seen = new Set<number>();
    for (const seed of [1, 2, 3, 4]) {
      const { keys, ryuko } = duel(seed, {
        input: { left: true, crouch: true },
        setup: (_, delta) => (delta.stock = 3),
        ticks: 4000,
      });
      keys.forEach((key) => seen.add(key));
      expect(ryuko.hp, `seed ${seed}`).toBeLessThan(ryuko.maxHp);
    }
    // PRY's throw is pressed (197), and a whiff of it is as much his table's.
    expect([196, 197].some((key) => seen.has(key))).toBe(true);
    expect(seen.has(PRESSED.voltekka[0])).toBe(true);
  });

  it('gives a player who keeps away CRASH INTRUDE', () => {
    // She stays 900 source pixels off while the floor lets her; he starts at
    // the far wall.
    const seen = new Set<number>();
    for (const seed of [1, 2]) {
      const { keys } = duel(seed, {
        setup: (_, delta) => (delta.x = 1700),
        place: (ryuko, delta) => (ryuko.x = Math.max(75, delta.x - 900 * 1.5)),
        ticks: 2500,
      });
      keys.forEach((key) => seen.add(key));
    }
    expect(seen.has(PRESSED.crash[0])).toBe(true);
  });
});
