import { describe, expect, it } from 'vitest';
import { CpuVM, CPU_CONTROLS, CPU_LEVEL, CPU_TABLES } from './cpu';
import type { CpuEntry } from './cpu';
import type { Who } from './characters';
import { DEFAULT_CHEATS } from './cheats';
import { Match } from './match';
import type { Fighter } from './matchTypes';
import { playing } from './testing';

// HPA-1269, SCWU-81: a CPU TOPPA from her spec's `cpu` entries (art/toppa/game/
// spec.json): her chains and her eight skills. Most tests play whole Vs. CPU
// matches, a CPU seated on each side; the rest give her one entry alone against
// a RYUKO who stands still. Both assert on the moves she enters, not on how
// many ticks a match takes.

// The GIGA DRILL she plays with one, two and three stocks, and the refusal a
// press plays without one (NO SUPER).
const GIGA = { 1: 16100, 2: 16102, 3: 16103 } as const;
const NO_SUPER = 276;

// A whole CPU match, `who` in seat `side`, both seats driven by a CPU of
// their table (the first seat's takes the second's rolls, as a story's do).
// `toppa()` reads her seat afresh: each new round seats new fighters
// (`nextRound`), so a fighter kept from the first round stops playing.
function cpuMatch(
  who: Who,
  versus: Who,
  seed: number,
  side: 0 | 1,
  table: readonly CpuEntry[] = CPU_TABLES[who],
) {
  const cast: [Who, Who] = side ? [versus, who] : [who, versus];
  const match = new Match('cpu', true, seed, cast, 'court', true);
  const inner = match as unknown as {
    cpus: CpuVM[];
    cpuDriven: boolean;
    driven(f: Fighter): boolean;
  };
  const seat = (a: Who, entries: readonly CpuEntry[]) =>
    new CpuVM(entries, CPU_LEVEL, seed + 101, CPU_CONTROLS[a]);
  inner.cpus = [who, versus].map((a) =>
    seat(a, a === who ? table : CPU_TABLES[a]),
  );
  if (side) inner.cpus.reverse();
  match.cpu = inner.cpus[1];
  inner.cpus[0].shared = match.cpu;
  inner.driven = (f) =>
    inner.cpuDriven && Boolean(inner.cpus[match.fighters.indexOf(f)]);
  return { match, toppa: () => match.fighters[side] };
}

// The action a script plays, without its chain suffix (16030+5 is 16030).
const keyOf = (f: Fighter) => Number(String(playing(f)).split('+')[0]);

describe('CPU TOPPA (HPA-1269)', () => {
  it('checks the exit before picking HEAVEN PIERCER and on repeated presses', () => {
    const { toppa, ryuko } = duel(entryOf(6), 108);
    toppa.stock = 3;
    const cpu = () =>
      new CpuVM([entryOf(6)], CPU_LEVEL, 66, CPU_CONTROLS.toppa);
    const far = { x: ryuko.x - 400 },
      near = { x: ryuko.x };
    expect(cpu().input(toppa, ryuko).command).toBe(6);
    toppa.marks.push(far);
    expect(cpu().input(toppa, ryuko).command).toBeUndefined();
    toppa.marks.push(near);
    expect(
      cpu().input(toppa, ryuko, () => ({
        closing: new Set([near]),
        lifeLine: 0,
      })).command,
    ).toBeUndefined();
    const held = cpu();
    expect(held.input(toppa, ryuko).command).toBe(6);
    ryuko.x -= 100;
    expect(held.input(toppa, ryuko).command).toBeUndefined();
  });

  it('drops a held HEAVEN PIERCER when the opponent leaves the exit', () => {
    const { toppa, ryuko } = duel(entryOf(6), 108);
    toppa.stock = 3;
    toppa.marks.push({ x: ryuko.x });
    // Keep DRILL as the fallback when the exit goes out of reach. The seed
    // sets the 46-tick hold and 20-tick delay independently of other moves.
    const cpu = new CpuVM(
      [entryOf(4), entryOf(6)],
      CPU_LEVEL,
      588,
      CPU_CONTROLS.toppa,
    );
    const press = () => cpu.input(toppa, ryuko).command;
    expect(press()).toBe(6);
    ryuko.x -= 100;
    expect(press()).toBeUndefined();
    for (let t = 1; t < 20; t++) expect(press()).toBeUndefined();
    expect(press()).toBe(4); // DRILL
  });

  it('plays both her chains and all eight skills through whole matches, and never NO SUPER', () => {
    const played = new Set<number>();
    // Against the ticket's RYUKO, on two seeds and both seats, so her moves
    // are played from either side of the screen.
    for (const seed of [1, 2]) {
      for (const side of [0, 1] as const) {
        const { match, toppa } = cpuMatch('toppa', 'ryuko', seed, side);
        for (let t = 0; t < 80000 && !match.resultReady; t++) {
          match.step({});
          const f = toppa();
          if (f.action === 'script') played.add(keyOf(f));
        }
        expect(match.resultReady, `seed ${seed} seat ${side}`).toBe(true);
      }
    }
    expect([...played]).toEqual(
      expect.arrayContaining([
        // G G G: WRENCH TAP, BACKHAND, HAND DRILL JAB.
        181,
        183,
        185,
        // H H H: SHIN KICK, TOE STOMP, TOP SPIN.
        192,
        194,
        195,
        // BORE.
        16001,
        // DRILL, PACK, BLAST.
        16030,
        16033,
        16040,
        // DIG, DIG, TOPPA!
        16050,
        16052,
        16060,
        // DRILL TOSS.
        16080,
        // MOLE RUN.
        16020,
        // GIGA DRILL, FIRE IN THE HOLE, and SPIRAL ON as her low life casts
        // it (16150 jumps into 16152 as it starts).
        GIGA[1],
        16110,
        16152,
      ]),
    );
    // Never the refused super: her entries wait for what they cost or need.
    expect(played.has(NO_SUPER)).toBe(false);
  });

  it('never presses GIGA DRILL with no stock: no NO SUPER, where the same table without its gate plays it', () => {
    const run = (table: readonly CpuEntry[], ticks: number) => {
      const played = new Set<number>();
      const { match, toppa } = cpuMatch('toppa', 'ryuko', 1, 1, table);
      for (let t = 0; t < ticks && !match.resultReady; t++) {
        // Held at none however she earns them.
        toppa().stock = 0;
        match.step({});
        const f = toppa();
        if (f.action === 'script') played.add(keyOf(f));
      }
      return played;
    };
    // A whole match with the gate: she plays on, but never the super nor
    // its refusal.
    const gated = run(CPU_TABLES.toppa, 80000);
    expect(gated.has(16030)).toBe(true);
    expect(
      [NO_SUPER, ...Object.values(GIGA)].filter((k) => gated.has(k)),
    ).toEqual([]);
    // The control: her table with the gate taken off presses it on none.
    const open = run(
      CPU_TABLES.toppa.map((entry) => ({ ...entry, stocks: 0 })),
      80000,
    );
    expect(open.has(NO_SUPER)).toBe(true);
  });

  it.each([1, 2, 3] as const)(
    'plays the GIGA DRILL her %i stock(s) pay for when the CPU presses it',
    (stocks) => {
      const { match, toppa } = cpuMatch('toppa', 'ryuko', 1, 1);
      const played = new Set<number>();
      let refused = false;
      for (let t = 0; t < 20000 && !match.resultReady; t++) {
        // Her stocks held until her first GIGA DRILL: it takes them all.
        if (!played.size) toppa().stock = stocks;
        match.step({});
        const f = toppa();
        if (f.action !== 'script') continue;
        const key = keyOf(f);
        if (key >= 16100 && key <= 16103) played.add(key);
        if (key === NO_SUPER) refused = true;
        if (played.has(GIGA[stocks])) break;
      }
      expect([...played][0]).toBe(GIGA[stocks]);
      expect(refused).toBe(false);
    },
  );
});

// Her entry that opens with `command`, taken alone and at every pick, by a CPU
// TOPPA (2P) against a RYUKO who stands still `gap` px in front of her. At
// level 100 every pick passes and no step runs longer than it says.
const entryOf = (command: number) => {
  const rows = CPU_TABLES.toppa.filter((e) => e.steps[0].command === command);
  expect(rows).toHaveLength(1);
  return { ...rows[0], probability: 100, min: 0, max: 2000 };
};
function duel(entry: CpuEntry, gap = 360, cheats = DEFAULT_CHEATS) {
  const match = new Match('cpu', false, 0, ['ryuko', 'toppa']);
  match.useCheats(cheats);
  match.cpu = new CpuVM([entry], 100, 0, CPU_CONTROLS.toppa);
  while (match.roundTicks <= match.fightTick) match.step({});
  const [ryuko, toppa] = match.fighters;
  ryuko.x = toppa.x - gap;
  // The scripts she enters, in order, over the next `ticks` ticks: one cast
  // counts once, and the same one again after a pause counts again.
  const run = (ticks: number, hold: () => void = () => {}) => {
    const entered: number[] = [];
    let last = 0;
    for (let t = 0; t < ticks; t++) {
      hold();
      match.step({});
      const key = toppa.action === 'script' ? keyOf(toppa) : 0;
      if (key && key !== last) entered.push(key);
      last = key;
    }
    return entered;
  };
  return { match, ryuko, toppa, run };
}

describe("CPU TOPPA's entries wait for their use and their move (SCWU-81)", () => {
  // DRILL·PACK·BLAST and DIG·DIG·TOPPA!: the command of the entry, its opening
  // move, its last, and the plain attack its later presses would be.
  it.each([
    ['DRILL', 4, 16030, 16040, 181],
    ['DIG', 5, 16050, 16060, 192],
  ] as const)(
    "throws no plain attack from %s's later presses, after a miss or a whole chain",
    (_name, command, opener, last, plain) => {
      const entry = entryOf(command);
      const missed = duel(entry).run(600);
      expect(missed).toContain(opener);
      expect(missed).not.toContain(plain);
      const landed = duel(entry, 120).run(600);
      expect(landed).toContain(last);
      expect(landed).not.toContain(plain);
      // The control: the same entry pressing blindly, as before, does.
      const blind = {
        ...entry,
        steps: entry.steps.map((s) => ({ ...s, during: undefined })),
      };
      expect(duel(blind).run(600)).toContain(plain);
    },
  );

  it('casts FIRE IN THE HOLE only with a hole by the target, and neither lobs nor is refused', () => {
    const { ryuko, toppa, run } = duel(entryOf(2));
    const full = () => {
      toppa.stock = 3;
    };
    expect(run(400, full)).toEqual([]);
    // A hole out of reach of him is no use.
    toppa.marks.push({ x: ryuko.x - 200 });
    expect(run(400, full)).toEqual([]);
    // One by him: one cast. No second while its fuse burns, nor at the hole
    // its column is closing (a lob), and none once the hole is gone.
    toppa.marks.push({ x: ryuko.x });
    expect(run(600, full)).toEqual([16110]);
    expect(toppa.marks).toHaveLength(0);
  });

  it.each([1, 2, 3])(
    'does not press a super cut short again, whatever stocks she holds (%i)',
    (stocks) => {
      // A step as long as the CPU's level ever makes it, so presses are left.
      const entry = entryOf(2);
      const { match, ryuko, toppa, run } = duel({
        ...entry,
        steps: [{ ...entry.steps[0], duration: 50 }],
      });
      toppa.marks.push({ x: ryuko.x });
      toppa.stock = stocks;
      for (let t = 0; t < 60 && toppa.stock === stocks; t++) match.step({});
      expect(toppa.stock).toBe(stocks - 1);
      // Out of it as she pays, with the stock earned back before she thinks.
      (match as unknown as { action(f: Fighter, a: string): void }).action(
        toppa,
        'idle',
      );
      toppa.stock = stocks;
      expect(run(60)).toEqual([]);
    },
  );

  it('dives into MOLE RUN only with a hole by the target, and presses through all its pops', () => {
    const entry = entryOf(8);
    const none = duel(entry);
    expect(none.run(400)).toEqual([]);
    // Two holes, the second past him: every pop lands and no press is left
    // over, and SPIRAL ON's five pops chain the same way.
    for (const [spiral, pops] of [
      [false, [16020, 16021, 16023, 16024, 16025, 16027]],
      [
        true,
        [16020, 16021, 16023, 16133, 16134, 16135, 16136, 16137, 16025, 16027],
      ],
    ] as const) {
      const { ryuko, toppa, run } = duel(entry);
      if (spiral) toppa.timed = { ticks: null };
      toppa.marks.push({ x: ryuko.x }, { x: ryuko.x - 380 });
      const entered = run(400);
      expect(entered.slice(0, pops.length), `spiral ${spiral}`).toEqual(pops);
    }
  });

  it('casts SPIRAL ON once, at 30% of her life or less and not before', () => {
    const { toppa, run } = duel(entryOf(3));
    toppa.hp = 133;
    expect(run(400)).toEqual([]);
    toppa.hp = 132;
    toppa.stock = 1;
    expect(run(1500)).toEqual([16152]);
    // Free: her stock is kept.
    expect(toppa.stock).toBe(1);
  });

  it("reads the cheats' Low HP line for SPIRAL ON", () => {
    const cheats = { ...DEFAULT_CHEATS, enabled: true, lowHpLine: 50 };
    const { match, toppa, run } = duel(entryOf(3), 360, cheats);
    const line = match.lifeLineMark(toppa);
    expect(line).toBeGreaterThan(132);
    toppa.hp = line + 1;
    expect(run(400)).toEqual([]);
    toppa.hp = line;
    expect(run(400)).toEqual([16152]);
  });
});
