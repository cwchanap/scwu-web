import { describe, expect, it } from 'vitest';
import { CpuVM, CPU_CONTROLS, CPU_LEVEL, CPU_TABLES } from './cpu';
import type { CpuEntry } from './cpu';
import type { Who } from './characters';
import { Match } from './match';
import type { Fighter } from './matchTypes';
import { playing } from './testing';

// HPA-1269: a CPU TOPPA from her spec's `cpu` entries (art/toppa/game/
// spec.json): her chains, BORE, DRILL·PACK·BLAST, DIG·DIG·TOPPA! and, with a
// stock, GIGA DRILL. The tests play whole Vs. CPU matches, a CPU on each side
// (the second seat is the match's own CPU; the first is seated here), and
// assert on the moves she enters, not on how many ticks a match takes.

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
  inner.cpus[side] = seat(who, table);
  if (side) match.cpu = inner.cpus[1];
  else {
    inner.cpus[0].shared = inner.cpus[1];
    inner.cpus[1].reset(CPU_TABLES[versus], CPU_CONTROLS[versus]);
  }
  inner.driven = (f) =>
    inner.cpuDriven && Boolean(inner.cpus[match.fighters.indexOf(f)]);
  return { match, toppa: () => match.fighters[side] };
}

// The action a script plays, without its chain suffix (16030+5 is 16030).
const keyOf = (f: Fighter) => Number(String(playing(f)).split('+')[0]);

describe('CPU TOPPA (HPA-1269)', () => {
  it('plays both her chains, BORE, DRILL·PACK·BLAST, DIG·DIG·TOPPA! and GIGA DRILL through whole matches, and never NO SUPER', () => {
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
        // GIGA DRILL.
        GIGA[1],
      ]),
    );
    // Never the refused super: her entry for it waits for a stock.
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
