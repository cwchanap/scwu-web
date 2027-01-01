import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { brChaosBattle } from './br-chaos';
import { memoryOf, phaseOf } from './characters';
import type { Who } from './characters';
import { CpuVM, CPU_CONTROLS, CPU_LEVEL, CPU_TABLES } from './cpu';
import type { CpuEntry } from './cpu';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import { phaseBegin } from './rules/phase';
import { ROSTER } from './select';
import { enter, playing } from './testing';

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
  // CRASH INTRUDE's three passes: the leap's, the one back along the floor
  // (H pressed in the first's last ticks) and the dive (H in the second's).
  crash: [17030, 17031, 17032],
  wall: [17040, 17042],
  crossGuard: [17064, 17065],
  skyBreak: [17180, 17181],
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
    // One stock for VOLTEKKA, SKY BREAK and ECHO, three for FULL RECALL and
    // BLASTER VOLTEKKA; nothing else is gated.
    expect(spec.cpuStocks).toEqual({
      [VOLTEKKA]: 1,
      [COMMAND['SKY BREAK']]: 1,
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
    // Calm: the chains, LUNGE, REAP, PASS, PRY, FLASHBACK, LANCE WALL's
    // walk-in, CRASH INTRUDE and VOLTEKKA from afar, FULL RECALL and ECHO.
    for (const command of [
      PUNCH,
      KICK,
      LUNGE,
      COMMAND.REAP,
      PASS,
      PRY,
      WALL,
      CRASH,
      VOLTEKKA,
      FLASHBACK,
      COMMAND['SKY BREAK'],
      COMMAND['CROSS GUARD'],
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
      COMMAND.REAP,
      PRY,
      CRASH,
      BLASTER_VOLTEKKA,
      FLASHBACK,
      COMMAND['SKY BREAK'],
      COMMAND['CROSS GUARD'],
      ECHO,
    ])
      expect(
        pressing(blaster, command).length,
        `blaster ${command}`,
      ).toBeGreaterThan(0);
    for (const command of [WALL, RECALL, VOLTEKKA])
      expect(pressing(blaster, command), `blaster ${command}`).toEqual([]);
    // In a duel, CRASH INTRUDE is the one he plays often there, but only from 200 source
    // pixels and more: nothing can hit him off the screen, so closer than
    // that the CPU chooses his other moves (the chains, LUNGE, PASS and PRY).
    const crash = pressing(blaster, CRASH).filter((e) => !e.needs);
    expect(crash.map((e) => [e.min, e.max])).toEqual([
      [200, 1180],
      [200, 1180],
    ]);
    const odds = 1 - crash.reduce((no, e) => no * (1 - e.probability / 100), 1);
    expect(odds).toBeGreaterThan(0.25);
    expect(odds).toBeLessThan(0.35);
    // Most of it is the row that costs nothing: the one that ends in ECHO
    // waits for a stock, and a DELTA with none still leaps.
    const free = crash.filter((e) => !presses(e).includes(ECHO));
    expect(free.map((e) => e.stocks ?? 0)).toEqual([0]);
    expect(free[0].probability).toBeGreaterThanOrEqual(20);
  });

  it('saves BLASTER VOLTEKKA in its blind spot and favours it from range', () => {
    const [target, delta] = new Match('cpu', false, 1, ['ryuko', 'delta'])
      .fighters;
    const table = phaseOf('delta')!.cpu!;
    const beams = (gap: number, stocks = 3) => {
      delta.x = target.x + gap * 1.5;
      delta.stock = stocks;
      let casts = 0;
      for (let seed = 1; seed <= 100; seed++) {
        const cpu = new CpuVM(table, 100, seed, CPU_CONTROLS.delta);
        if (cpu.input(delta, target).command === BLASTER_VOLTEKKA) casts++;
      }
      return casts;
    };
    expect(beams(120, 2)).toBe(0);
    expect(beams(59)).toBe(0);
    const close = beams(60);
    expect(close).toBeGreaterThan(0);
    expect(close).toBeLessThan(50);
    expect(beams(120)).toBeGreaterThan(75);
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
      { direction: FORWARD, command: WALL, duration: 40 },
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
  override input(...seen: Parameters<CpuVM['input']>) {
    const [self] = seen;
    const inner = this as unknown as { entry: unknown; timer: number };
    const scans = !inner.entry && this.level > 0 && inner.timer <= 1;
    const result = super.input(...seen);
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
  noSuper: boolean;
  // The life his blows took from the opponent over the match, and the share of
  // the calm part's fighting ticks he stood idle in.
  dealt: number;
  calmTicks: number;
  calmIdle: number;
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
    noSuper: false,
    dealt: 0,
    calmTicks: 0,
    calmIdle: 0,
  };
  let victim = match.fighters[1 - side];
  let victimHp = victim.hp;
  for (let t = 0; t < 90000 && !match.resultReady; t++) {
    // His stocks held where a test asks, however he earns them.
    if (stocks >= 0) match.fighters[side].stock = stocks;
    match.step({});
    // Each round seats new fighters: his seat is read afresh.
    const f = match.fighters[side];
    // What his blows took: a round's new opponent starts from its own life.
    if (match.fighters[1 - side] !== victim) victim = match.fighters[1 - side];
    else if (victim.hp < victimHp) played.dealt += victimHp - victim.hp;
    victimHp = victim.hp;
    if (!f.phase && match.roundActive) {
      played.calmTicks++;
      if (f.action === 'idle') played.calmIdle++;
    }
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
  return played;
}

// Matches are shared between the tests that read them.
const matches = new Map<string, Played>();
const match = (versus: Who, seed: number, side: 0 | 1) => {
  const key = `${versus} ${seed} ${side}`;
  if (!matches.has(key)) matches.set(key, play(versus, seed, side));
  return matches.get(key)!;
};
// RYUKO draws out the calm chains and SAIBA presses him into BLASTER.
// SAIBA draws out PAYBACK. 5-TIMES gives DELTA time to play ECHO and
// FLASHBACK in BLASTER even when SAIBA's stronger supers end a round early.
// REAR triggers CROSS GUARD and GON triggers SKY BREAK.
// FLASHBACK has its own tests with and without a learned shard.
const opponents = [
  ['ryuko', 1],
  ['saiba', 1],
  ['saiba', 2],
  ['fivetimes', 1],
  ['dora', 2],
  ['astroman', 1],
  ['rear', 1],
  ['gon', 1],
] as const;
let sampled: Played[] | undefined;
const sample = () =>
  (sampled ??= opponents.flatMap(([who, seed]) =>
    ([0, 1] as const).map((side) => match(who, seed, side)),
  ));
const union = (key: 'calm' | 'blaster') =>
  new Set(sample().flatMap((played) => [...played[key]]));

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
        ...PRESSED.crossGuard,
        ...PRESSED.skyBreak,
        ...PRESSED.voltekka,
        ...PRESSED.recall,
        ...PRESSED.echo,
      ]),
    );
    // Not the ones that wait for BLASTER.
    for (const key of PRESSED.blaster)
      expect(calm.has(key), `${key}`).toBe(false);
  });

  it('plays BLASTER’s table from the crack to the round’s end, and gives the calm one back in the next round', () => {
    expect(sample().some((played) => played.cracked)).toBe(true);
    for (const played of sample()) {
      expect(played.tables.wrong).toBe(0);
      expect(played.tables.calm).toBeGreaterThan(0);
    }
    expect(sample().some((played) => played.tables.blaster > 0)).toBe(true);
    // A round that cracked him and went on to another was played again with
    // the calm table (`wrong` counts any tick the table was not the phase's).
    const blaster = union('blaster');
    expect([...blaster]).toEqual(
      expect.arrayContaining([
        // CRASH INTRUDE, BLASTER VOLTEKKA and ECHO, the skills and the chains.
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
    const scans = sample().reduce((n, played) => n + played.scans, 0);
    const empty = sample().reduce((n, played) => n + played.empty, 0);
    expect(scans).toBeGreaterThan(400);
    expect(empty / scans).toBeLessThan(0.02);
  });

  // The CPU cannot see its stocks (the entries carry a gate: `stocks`), so a
  // press with none would play NO SUPER. Held at none he never does, and the
  // same table without its gates does.
  it('never presses a super he cannot pay for: no NO SUPER, where the same table without its gates plays it', () => {
    const gated = play('ryuko', 1, 1, CPU_TABLES.delta, 0);
    expect(gated.noSuper).toBe(false);
    // This seed uses the free PASS chain with no stock for its ECHO branch.
    expect([...gated.calm]).toEqual(expect.arrayContaining(PRESSED.pass));
    for (const key of [
      ...PRESSED.voltekka,
      ...PRESSED.recall,
      ...PRESSED.echo,
      ...PRESSED.blaster,
      ...PRESSED.skyBreak,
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

  // What the ticket asks of the calm CPU, over whole matches: he is a boss, so
  // he deals damage and does not stand waiting. (Whether he wins is not asked,
  // and a match's end rests on the opponent's table too: it is measured, in
  // docs/evidence.md, not held here.)
  it('deals damage in every match and is not left standing: idle for a fifth of the calm part at most', () => {
    for (const played of sample()) {
      expect(played.dealt).toBeGreaterThan(0);
      expect(played.calmTicks).toBeGreaterThan(500);
      expect(played.calmIdle / played.calmTicks).toBeLessThan(0.2);
    }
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
  // The life each blow took, by the script he played as it landed.
  const taken: [number, number][] = [];
  for (let t = 0; t < ticks; t++) {
    options.place?.(ryuko, delta);
    const before = ryuko.hp;
    match.step(input);
    keys.push(keyOf(delta));
    xs.push(delta.x);
    if (ryuko.hp < before) taken.push([keyOf(delta), before - ryuko.hp]);
  }
  return { match, keys, xs, taken, ryuko, delta };
}

// One row of his table, played once, as the only entry the CPU rolls: when it
// ends he is left with none, so what follows is the row's own. She is 900 source
// pixels off, standing or crouched, and he holds the stocks an ECHO takes. With
// `busy` (a script and the age to enter it at) he is in that move as the fight
// begins and the row is given to the CPU then, so that its roll, up to 50 ticks
// on, finds him busy as the CPU's rolls do (it rolls whenever its timer is out).
function once(
  row: CpuEntry,
  seed: number,
  crouch: boolean,
  busy?: [number, number],
) {
  const match = new Match('cpu', false, seed, ['ryuko', 'delta']);
  const cpu = new CpuVM(
    busy ? [] : [{ ...row, probability: 100 }],
    CPU_LEVEL,
    seed + 101,
    CPU_CONTROLS.delta,
  );
  match.cpu = cpu;
  const [ryuko, delta] = match.fighters;
  delta.x = 1700;
  delta.stock = 3;
  const inner = cpu as unknown as { entry: unknown };
  const keys: number[] = [];
  let began = false;
  let waiting = Boolean(busy);
  for (let t = 0; t < 800; t++) {
    if (waiting && match.roundActive) {
      waiting = false;
      enter(match, delta, busy![0], busy![1]);
      // The move he is in spent his stocks (BLASTER VOLTEKKA's three).
      delta.stock = 3;
      cpu.entries = [{ ...row, probability: 100 }];
    }
    if (inner.entry) began = true;
    else if (began) cpu.entries = [];
    ryuko.x = Math.max(75, delta.x - 900 * 1.5);
    match.step(crouch ? { crouch: true } : {});
    keys.push(keyOf(delta));
  }
  return { keys, ryuko };
}

describe('CPU DELTA against what a player does (HPA-1011)', () => {
  it.each([0, 1])(
    'finishes the free LUNGE at midrange with %i stock',
    (stock) => {
      const rows = pressing(CPU_TABLES.delta, LUNGE).map((e) => ({
        ...e,
        probability: 100,
      }));
      const { taken, delta } = duel(1, {
        table: rows,
        setup: (ryuko, delta) => {
          delta.x = ryuko.x + 240;
          delta.stock = stock;
        },
        ticks: 100,
      });
      expect(taken).toEqual([
        [17010, 26],
        [17012, 24],
        [17014, 42],
      ]);
      expect(delta.stock).toBe(stock);
    },
  );

  it('cancels JOIN into ECHO up close so all three replay hits reach', () => {
    const row = pressing(CPU_TABLES.delta, LUNGE).find((e) =>
      presses(e).includes(ECHO),
    )!;
    const { taken, delta } = duel(1, {
      table: [{ ...row, probability: 100 }],
      setup: (ryuko, delta) => {
        delta.x = ryuko.x + 120;
        delta.stock = 1;
      },
      ticks: 150,
    });
    expect(taken.map(([, damage]) => damage)).toEqual([26, 24, 18, 17, 29]);
    expect(delta.stock).toBe(0);
  });

  // Play just the stock-gated PASS row once. A late G used to start a
  // jab after ROUND, replacing the recording before ECHO could spend it.
  it.each([
    { guard: false, x: 930, damage: 66 },
    { guard: true, x: 930, damage: 19 },
    // Near the wall the first repeated stab also reaches her for 6 chip.
    { guard: true, x: 300, damage: 25 },
  ])(
    'echoes the whole PASS chain at x=$x (guard $guard) for $damage more damage',
    ({ guard, x, damage }) => {
      for (const table of [CPU_TABLES.delta, phaseOf('delta')!.cpu!]) {
        const row = pressing(table, PASS).find((e) =>
          presses(e).includes(ECHO),
        )!;
        for (const level of [CPU_LEVEL, 100]) {
          const match = new Match('cpu', false, 1, ['ryuko', 'delta']);
          const cpu = new CpuVM(
            [{ ...row, probability: 100 }],
            level,
            102,
            CPU_CONTROLS.delta,
          );
          match.cpu = cpu;
          const [ryuko, delta] = match.fighters;
          if (table !== CPU_TABLES.delta) phaseBegin(delta, false);
          delta.stock = 1;
          ryuko.x = x;
          delta.x = ryuko.x + 130;
          const input = { guard };
          match.step(input);
          cpu.entries = [];
          for (let t = 0; t < 150 && delta.stock; t++) match.step(input);
          const echo = match.effects.find((e) => e.echo?.body === e)?.echo;
          expect(echo?.steps.map((step) => step.key)).toEqual(PRESSED.pass);
          expect(delta.stock).toBe(0);
          const afterRound = ryuko.hp;
          expect(afterRound).toBe(ryuko.maxHp - (guard ? 36 : 94));
          // The recording alone is not enough. One tick too early and
          // every strike passes over her as she goes down.
          for (let t = 0; t < 100; t++) match.step(input);
          expect(afterRound - ryuko.hp).toBe(damage);
        }
      }
    },
  );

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
    // The step lasts 40 ticks and up to 50 more, including the 10 of the raise.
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

  // The step's forward is toward her, and the guard never turns: once she is
  // behind him the step holds back, which holds no guard (rules/guardwalk.ts).
  it('does not stand guarding with his back to a player who jumps over him: the guard drops and goes up again facing her', () => {
    const walkIn = spec.cpu.find(
      (e) => e.flags === 0 && e.probability === 100,
    )!;
    const [RAISE, STANCE, WALK, DROP] = [17040, 17041, 17042, 17043];
    let crossed = false;
    let behindUp = 0;
    let frontUp = 0;
    const { keys } = duel(1, {
      table: [walkIn],
      ticks: 400,
      place: (ryuko, delta) => {
        const up =
          delta.action === 'script' &&
          [STANCE, WALK].includes(Number(delta.branch));
        const behind = (ryuko.x - delta.x) * delta.facing < 0;
        if (up && behind) behindUp++;
        if (up && crossed && !behind) frontUp++;
        // She is on his other side the tick after his guard first goes up.
        if (up && !crossed && delta.age > 5) {
          crossed = true;
          ryuko.x = delta.x + 300 * 1.5;
        }
      },
    });
    expect(crossed).toBe(true);
    // He no longer stands guarding with his back to her until the step ends
    // (it was most of the step's rest) ...
    expect(behindUp).toBeLessThanOrEqual(1);
    // ... he drops the guard, and raises it again facing her while the step lasts.
    expect(keys.slice(keys.indexOf(DROP)).includes(RAISE)).toBe(true);
    expect(frontUp).toBeGreaterThan(20);
  });

  // A player who only guards gets PRY (a throw gets through a guard) and
  // VOLTEKKA (a guard takes chip); one who keeps away gets CRASH INTRUDE
  // from afar, where nothing else of his reaches. He is given three stocks
  // first, which his CPU cannot see (its entries only wait for them).
  it('gives a player who only guards PRY and VOLTEKKA', () => {
    const seen = new Set<number>();
    for (const seed of [1, 2, 3, 4, 7]) {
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

  // She stays 900 source pixels off while the floor lets her; he starts at the
  // far wall. Standing or crouched, she takes CRASH INTRUDE's blows: a duck is
  // over the first pass (the leap's, at standing height) and under the other
  // two, which his table presses CRASH INTRUDE's own command for in their
  // windows (it ends in H).
  describe('gives a player who keeps away CRASH INTRUDE', () => {
    const away = (seed: number, crouch: boolean) =>
      duel(seed, {
        input: crouch ? { crouch: true } : {},
        setup: (_, delta) => (delta.x = 1700),
        place: (ryuko, delta) => (ryuko.x = Math.max(75, delta.x - 900 * 1.5)),
        ticks: 2500,
      });
    const [PASS_1, PASS_2, DIVE] = PRESSED.crash;

    // The new walk can close the gap before a CRASH roll. Check both
    // approaches with the full table and the same retreating target.
    it.each([9, 10])(
      'walks her down and reaches her with REAP (seed %i)',
      (seed) => {
        const { taken } = away(seed, false);
        expect(taken.some(([key]) => key === 17016)).toBe(true);
      },
    );

    it.each([false, true])(
      'a CRASH opening hits on all passes except the high pass over a duck (crouch %s)',
      (crouch) => {
        const { keys, taken } = away(4, crouch);
        expect(keys).toEqual(expect.arrayContaining(PRESSED.crash));
        const hits = new Set(taken.map(([key]) => key));
        expect(hits.has(PASS_1)).toBe(!crouch);
        expect(hits.has(PASS_2)).toBe(true);
        expect(hits.has(DIVE)).toBe(true);
      },
    );
  });

  // FLASHBACK as the only entry the CPU rolls, in either phase. The
  // phase begins without the CPU, which would give it the whole table, and his
  // stock is set after it, since the phase grants him some. Only the learned
  // shard is required to use the move.
  it.each([false, true])(
    'plays FLASHBACK with a learned shard even at zero stock (Blaster %s)',
    (blaster) => {
      const rows = pressing(
        blaster ? phaseOf('delta')!.cpu! : CPU_TABLES.delta,
        FLASHBACK,
      );
      expect(rows[0].needs).toBe('learned');
      expect(rows.length).toBe(1);
      expect(rows[0].probability).toBeGreaterThan(0);
      const table = [{ ...rows[0], probability: 100 }];
      const flash = (seed: number, stock: number, shard: boolean) =>
        duel(seed, {
          table,
          setup: (ryuko, delta) => {
            delta.x = ryuko.x + 300;
            if (blaster) phaseBegin(delta, false);
            delta.stock = stock;
            if (shard)
              delta.memory = {
                slots: [
                  {
                    who: 'ryuko',
                    entry: PUNCH,
                    count: memoryOf('delta')!.learnAt,
                    met: 1,
                  },
                ],
                met: 1,
                burnt: 0,
                recall: 0,
              };
          },
          ticks: 600,
        });
      for (const seed of [1, 2, 3, 4]) {
        const played = flash(seed, 0, true);
        expect(played.keys, `seed ${seed}`).toContain(PRESSED.flashback[0]);
        expect(played.delta.stock, `seed ${seed}`).toBe(0);
        expect(!!played.delta.phase?.on, `seed ${seed}`).toBe(blaster);
        for (const [stock, shard] of [
          [1, false],
          [0, false],
        ] as const) {
          const { keys, delta } = flash(seed, stock, shard);
          const label = `seed ${seed} stock ${stock} shard ${shard}`;
          expect(keys, label).not.toContain(PRESSED.flashback[0]);
          expect(keys, label).not.toContain(NO_SUPER);
          expect(delta.stock, label).toBe(stock);
        }
      }
    },
  );

  it('prioritizes BLASTER VOLTEKKA in a B.R. crowd, with the usual stock gate', () => {
    const battle = structuredClone(brChaosBattle('zenka', 1));
    battle.slots[0]!.player = ROSTER.indexOf('delta');
    const match = Match.story('zenka', battle, 1, undefined, undefined, true);
    while (match.roundTicks < match.fightTick) match.step();
    const delta = match.fighters[1];
    phaseBegin(delta, false, match.cpu);
    expect(delta.stock).toBeGreaterThanOrEqual(3);
    const stock = delta.stock;
    match.step();
    expect(playing(delta)).toBe(PRESSED.blaster[0]);
    expect(delta.stock).toBe(stock - 3);
  });

  it('can choose PASS over raising the wall again at midrange outside B.R.', () => {
    const [self, target] = new Match('practice', false, 1, ['delta', 'ryuko'])
      .fighters;
    self.stock = 0;
    target.x = self.x + 270;
    const rows = CPU_TABLES.delta
      .filter(
        (row) => presses(row).includes(WALL) || presses(row).includes(PASS),
      )
      .map((row) => ({ ...row, probability: 100 }));
    const choose = (br: boolean) =>
      new CpuVM(rows, CPU_LEVEL, 1, CPU_CONTROLS.delta).input(
        self,
        target,
        () => ({
          closing: new Set<never>(),
          lifeLine: 0,
          br,
        }),
      ).command;
    expect(choose(false)).toBe(PASS);
    expect(choose(true)).toBe(WALL);
    target.x = self.x + 330;
    expect(choose(false)).toBe(WALL);
  });

  it('restricts crowd responses to B.R. and keeps a close option with no stock', () => {
    const table = phaseOf('delta')!.cpu!.filter((e) => e.needs === 'brCrowd');
    const choose = (br: boolean, crowd: boolean, stock: number, y = 0) => {
      const [self, target] = new Match('practice', false, 1, ['delta', 'ryuko'])
        .fighters;
      self.stock = stock;
      target.x = self.x + 100;
      target.y = y;
      const vm = new CpuVM(
        table.map((row) => ({ ...row, probability: 100 })),
        CPU_LEVEL,
        1,
        CPU_CONTROLS.delta,
      );
      return vm.input(self, target, () => ({
        closing: new Set(),
        lifeLine: 0,
        br,
        crowd,
      })).command;
    };
    expect(choose(false, true, 3)).toBeUndefined();
    expect(choose(true, false, 3)).toBeUndefined();
    expect(choose(true, true, 2)).toBe(COMMAND.ROUND);
    expect(choose(true, true, 3)).toBe(BLASTER_VOLTEKKA);
    expect(choose(true, true, 3, -50)).toBe(BLASTER_VOLTEKKA);
  });

  const crashRows = [
    ...pressing(CPU_TABLES.delta.slice(29), CRASH),
    ...pressing(phaseOf('delta')!.cpu!, CRASH),
  ];
  const duelCrashes = crashRows.filter((row) => !row.needs);

  it('only adds the close CRASH option in B.R. and drops follow-ups after an interruption', () => {
    const rows = crashRows.filter((row) => row.needs === 'br');
    expect(rows.map((row) => row.flags)).toEqual([0, 2, 0, 2]);
    const [self, target] = new Match('practice', false, 1, ['delta', 'ryuko'])
      .fighters;
    for (const row of rows) {
      target.x = self.x + 100;
      target.y = row.flags === 2 ? -60 : 0;
      const vm = new CpuVM(
        [{ ...row, probability: 100 }],
        100,
        1,
        CPU_CONTROLS.delta,
      );
      expect(vm.input(self, target)).toEqual({});
      const sight = () => ({
        closing: new Set<never>(),
        lifeLine: 0,
        br: true,
      });
      const next = () => vm.input(self, target, sight);
      expect(next().command).toBe(CRASH);
      self.action = 'script';
      self.branch = PRESSED.crash[0];
      next();
      expect(next().command).toBe(KICK);
      self.branch = PRESSED.crash[1];
      expect(next().command).toBe(KICK);
      self.action = 'hit';
      expect(next().command).toBeUndefined();
      self.action = 'idle';
    }
  });

  // In a duel the CPU rolls a row whenever its timer is out, even in
  // BLASTER VOLTEKKA, in the crack, getting up. The row's CRASH step is then
  // dropped (he reads no command he cannot enter), and what the steps after it
  // press plays once he is free. They press CRASH INTRUDE's own command, so
  // that is the leap: H steps (his kick's command) played the split chain
  // (186 to 189), which no row of this table means to play.
  it('takes a CRASH INTRUDE row that starts while he is busy to the leap once he is free, and plays no split chain', () => {
    // VOLTEKKA in recovery (35 ticks left), and BLASTER
    // VOLTEKKA from its 280th tick (20 more).
    const busy: [number, number][] = [
      [PRESSED.voltekka[0], 50],
      [PRESSED.blaster[0], 280],
    ];
    for (const move of busy)
      for (const row of duelCrashes) {
        let leapt = 0;
        const runs = 12;
        for (let seed = 1; seed <= runs; seed++) {
          const { keys } = once(row, seed, false, move);
          const label = `${move} ${presses(row)} seed ${seed}`;
          expect(
            [...new Set(keys)].filter(
              (key) => key >= PRESSED.split[0] && key <= 189,
            ),
            label,
          ).toEqual([]);
          if (keys.includes(PRESSED.crash[0])) leapt++;
        }
        expect(leapt, `${move} ${presses(row)}`).toBeGreaterThanOrEqual(9);
      }
  });

  // Each CRASH INTRUDE row of either table, played on its own: after the leap
  // its steps press CRASH INTRUDE's command again, which ends in H, into the
  // second pass's window and then the dive's, which a row of CRASH alone never
  // did (the passes opened only on a lucky hit-stop), and the row that ends in
  // ECHO ends in it.
  it('takes every duel CRASH INTRUDE row to the second pass and the dive, a duck or not', () => {
    expect(duelCrashes).toHaveLength(3);
    for (const row of duelCrashes) {
      const echoes = presses(row).includes(ECHO);
      for (const crouch of [false, true]) {
        const reached = { second: 0, dive: 0, echo: 0, hurt: 0 };
        const runs = 12;
        for (let seed = 1; seed <= runs; seed++) {
          const { keys, ryuko } = once(row, seed, crouch);
          if (keys.includes(PRESSED.crash[1])) reached.second++;
          if (keys.includes(PRESSED.crash[2])) reached.dive++;
          if (keys.includes(PRESSED.echo[0])) reached.echo++;
          if (ryuko.hp < ryuko.maxHp) reached.hurt++;
        }
        const label = `${presses(row)} crouch ${crouch}`;
        // A row may fall short when a random step ran long: 11 in 12 at least.
        expect(reached.second, label).toBeGreaterThanOrEqual(11);
        expect(reached.dive, label).toBeGreaterThanOrEqual(11);
        expect(reached.hurt, label).toBeGreaterThanOrEqual(11);
        expect(reached.echo, label).toBeGreaterThanOrEqual(echoes ? 11 : 0);
        if (!echoes) expect(reached.echo, label).toBe(0);
      }
    }
  });
});
