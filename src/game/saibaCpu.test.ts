// HPA-1053: a CPU SAIBA. Her own rows (art/saiba/game/spec.json `cpu`) are two
// tables on one check, whether the opponent stands downwind of her (`needs`,
// rules/needs.ts): each row is played here once with the wind right and wrong
// for it, then whole Vs. CPU matches.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Who } from './characters';
import { CpuVM, CPU_CONTROLS, CPU_LEVEL, CPU_TABLES } from './cpu';
import type { CpuEntry } from './cpu';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import { playing } from './testing';

const spec = JSON.parse(readFileSync('art/saiba/game/spec.json', 'utf8')) as {
  cpu: CpuEntry[];
  cpuStocks: Record<string, number>;
};
const table = CPU_TABLES.saiba;
// The donor's rows kept, then her own.
const own = table.slice(table.length - spec.cpu.length);
const first = (entry: CpuEntry) => entry.steps[0].command;
const row = (command: number) => own.find((e) => first(e) === command)!;
const keyOf = (f: Fighter) => Number(String(playing(f)).split('+')[0]);
const NO_SUPER = 251;

// Each row by its first command: the scripts it must reach.
const DOWNWIND: [string, number, number, number[]][] = [
  ['KURO · SHIRO · BOTH', 9, 250, [19010, 19011]],
  ['CUT · CUT · GONE', 8, 140, [19005, 19006, 19007]],
  ['CYFLASH', 2, 300, [19030]],
  ['AKASHIC BUSTER', 3, 200, [19031, 19032, 19033]],
  ['FEAR NOT', 4, 200, [19040]],
  ['COSMO NOVA', 5, 300, [19045]],
];
const UPWIND: [string, number, number, number[]][] = [
  ['BE STILL', 7, 400, [19000]],
  ['ADVENT', 15, 250, [19020]],
  ['OVERSHADOW', 6, 100, [19025]],
  ['GO IN PEACE', 18, 50, [196]],
  ['SANCTUS', 16, 300, [19050]],
];

// One row of hers as the only entry the CPU rolls: `versus`, in the first seat,
// stands `gap` source px to her left with the wind blowing `wind`; left with no
// entry once the row has run.
function duel(
  entry: CpuEntry,
  seed: number,
  gap: number,
  wind: 1 | -1,
  versus: Who = 'ryuko',
) {
  const match = new Match('cpu', false, seed, [versus, 'saiba']);
  const cpu = new CpuVM(
    [{ ...entry, probability: 100 }],
    CPU_LEVEL,
    seed + 101,
    CPU_CONTROLS.saiba,
  );
  match.cpu = cpu;
  const [ryuko, saiba] = match.fighters;
  saiba.x = 1400;
  saiba.stock = 5;
  ryuko.x = saiba.x - gap * 1.5;
  match.wind.dir = wind;
  const inner = cpu as unknown as { entry: unknown };
  const at = new Map<number, number>(); // the first tick of each script
  let began = false;
  for (let t = 0; t < 450; t++) {
    if (inner.entry || saiba.stock < 5) began = true;
    if (began && !inner.entry) cpu.entries = [];
    match.step({});
    const key = keyOf(saiba);
    if (saiba.action === 'script' && !at.has(key)) at.set(key, t);
  }
  return {
    keys: new Set(at.keys()),
    at,
    stock: saiba.stock,
    lost: ryuko.maxHp - ryuko.hp,
    began,
  };
}

describe('CPU SAIBA’s rows (HPA-1053)', () => {
  it('ends with her own rows, gated by stocks as the spec says, in two tables and one chain for both', () => {
    expect(own.map(({ stocks, ...rest }) => [rest, stocks ?? 0])).toEqual(
      spec.cpu.map((entry) => [
        entry,
        Math.max(0, ...entry.steps.map((s) => spec.cpuStocks[s.command] ?? 0)),
      ]),
    );
    const of = (needs?: string) =>
      own.filter((e) => e.needs === needs).map(first);
    expect(of('downwind').sort()).toEqual(DOWNWIND.map((r) => r[1]).sort());
    expect(of('upwind').sort()).toEqual(UPWIND.map((r) => r[1]).sort());
    expect(of(undefined)).toEqual([19]);
    // RYUKO's rows for his skills are gone: none but her basics and movement.
    const kept = new Set(
      table.slice(0, -own.length).flatMap((e) => e.steps.map((s) => s.command)),
    );
    for (let c = 1; c <= 9; c++) expect(kept.has(c), `${c}`).toBe(false);
  });

  it('uses both one-stock options in the full table and favours a finisher with three stocks', () => {
    const [target, saiba] = new Match('cpu', false, 1, ['ryuko', 'saiba'])
      .fighters;
    saiba.x = target.x + 200 * 1.5;
    const choices = (stocks: number, wind: number) => {
      saiba.stock = stocks;
      const counts = new Map<number, number>();
      for (let seed = 1; seed <= 100; seed++) {
        const cpu = new CpuVM(table, 100, seed, CPU_CONTROLS.saiba);
        const { command } = cpu.input(saiba, target, () => ({
          closing: new Set(),
          lifeLine: 156,
          wind,
        }));
        if (command) counts.set(command, (counts.get(command) ?? 0) + 1);
      }
      return (id: number) => counts.get(id) ?? 0;
    };
    const one = choices(1, -1);
    expect(one(2)).toBeGreaterThanOrEqual(10);
    expect(one(3)).toBeGreaterThanOrEqual(10);
    expect(one(4) + one(5)).toBe(0);
    expect(choices(3, -1)(5)).toBeGreaterThan(50);
    expect(choices(3, 1)(16)).toBeGreaterThan(50);
  });

  it.each([
    ...DOWNWIND.map((r) => [...r, -1] as const),
    ...UPWIND.map((r) => [...r, 1] as const),
  ])(
    'plays %s only with the wind right for its table',
    (_, command, gap, scripts, wind) => {
      let done = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const { keys } = duel(row(command), seed, gap, wind);
        if (scripts.every((k) => keys.has(k))) done++;
        expect(duel(row(command), seed, gap, wind === 1 ? -1 : 1).began).toBe(
          false,
        );
      }
      expect(done).toBeGreaterThanOrEqual(8);
    },
  );

  // Each step of hers follows by itself after 150 ticks; pressed early, the dive
  // meets him still held by the bird.
  it('presses AKASHIC BUSTER on to the bird and the dive once it is paid for', () => {
    let [paid, early] = [0, 0];
    for (let seed = 1; seed <= 10; seed++) {
      const { at, stock } = duel(row(3), seed, 200, -1);
      if (stock === 4) paid++;
      if (at.get(19033)! - at.get(19031)! < 100) early++;
    }
    expect(paid).toBe(10);
    expect(early).toBeGreaterThanOrEqual(8);
  });

  // Pressed early, the dive takes the bird with it, so it must have reached him,
  // KAY's narrow body too.
  it('casts AKASHIC BUSTER only as far as its bird flies before the dive', () => {
    const { min, max } = row(3);
    for (const versus of ['ryuko', 'kay'] as const)
      for (const gap of [min, max])
        for (let seed = 1; seed <= 5; seed++) {
          const { keys, lost } = duel(row(3), seed, gap, -1, versus);
          const at = `${versus} ${gap} ${seed}`;
          expect(keys.has(19033), at).toBe(true);
          // The bird's 40 and the dive's 70.
          expect(lost, at).toBeGreaterThanOrEqual(110);
        }
    expect(duel(row(3), 1, max + 20, -1).began).toBe(false);
  });

  it('plays the sword chain up close whichever way the wind blows', () => {
    for (const wind of [-1, 1] as const)
      expect(
        Array.from(
          { length: 10 },
          (_, i) => duel(own[0], i + 1, 100, wind).keys,
        ).filter((keys) => keys.has(181)).length,
      ).toBeGreaterThanOrEqual(7);
  });
});

// One whole Vs. CPU match, a CPU RYUKO against her: the scripts she entered on
// each side of the wind, and how often the opponent changed side. With `input`
// RYUKO is a player's, holding it.
function play(versus: Who, seed: number, input: Input | null = null) {
  const match = new Match('cpu', true, seed, [versus, 'saiba'], 'greek', true);
  const inner = match as unknown as {
    cpus: CpuVM[];
    cpuDriven: boolean;
    driven(f: Fighter): boolean;
  };
  if (!input) {
    const cpu = new CpuVM(
      CPU_TABLES[versus],
      CPU_LEVEL,
      seed + 7,
      CPU_CONTROLS[versus],
    );
    cpu.shared = inner.cpus[1];
    inner.cpus[0] = cpu;
    inner.driven = (f) =>
      inner.cpuDriven && Boolean(inner.cpus[match.fighters.indexOf(f)]);
  }
  const used = { downwind: new Set<number>(), upwind: new Set<number>() };
  let [changes, still, longest] = [0, 0, 0];
  let last = '';
  let previous = 0;
  for (let t = 0; t < 90000 && !match.resultReady; t++) {
    match.step(input ?? {});
    const [o, f] = match.fighters;
    if (!match.roundActive || match.winner) continue;
    const wind = match.wind.dir || match.wind.resume || 0;
    const side = (o.x - f.x) * wind < 0 ? 'upwind' : 'downwind';
    if (side !== last) changes++;
    last = side;
    // The longest she stands idle with the wind wrong.
    still = side === 'upwind' && f.action === 'idle' ? still + 1 : 0;
    longest = Math.max(longest, still);
    const key = f.action === 'script' ? keyOf(f) : 0;
    if (key !== previous) used[side].add(key);
    previous = key;
  }
  expect(match.resultReady, `${versus} ${seed}`).toBe(true);
  return { used, changes, longest, wins: match.wins[1] };
}

describe('CPU SAIBA plays whole matches (HPA-1053)', () => {
  it('swaps tables as the opponent crosses or the wind turns, and uses the moves of each', () => {
    const sample = [1, 2, 3, 4].map((seed) => play('ryuko', seed));
    const used = (side: 'downwind' | 'upwind') =>
      new Set(sample.flatMap((m) => [...m.used[side]]));
    for (const { changes } of sample) expect(changes).toBeGreaterThan(5);
    expect([...used('downwind')]).toEqual(
      expect.arrayContaining([19005, 19007, 19010, 19030, 19031]),
    );
    expect([...used('upwind')]).toEqual(
      expect.arrayContaining([19000, 19020, 19025, 196]),
    );
    // No super she cannot pay for.
    for (const side of ['downwind', 'upwind'] as const)
      expect(used(side).has(NO_SUPER)).toBe(false);
  });

  // Her calm still names the old wind, so she must not choose by it: BE STILL
  // cast again as it ends turns the wind straight back.
  it.each([false, true])(
    'turns the wind only while he stands upwind of her (gale: %s)',
    (gale) => {
      let casts = 0;
      for (let seed = 1; seed <= 9; seed++) {
        const match = new Match(
          'cpu',
          true,
          seed,
          ['ryuko', 'saiba'],
          'greek',
          true,
        );
        const [o, f] = match.fighters;
        let last = -1; // the age of the BE STILL she plays
        for (let t = 0; t < 3000 && !match.winner; t++) {
          // The round begins with the wind against her.
          if (!match.roundActive) match.wind.dir = 1;
          match.wind.gale = gale;
          match.step({});
          const age = f.action === 'script' && keyOf(f) === 19000 ? f.age : -1;
          if (age >= 0 && (last < 0 || age < last)) {
            casts++;
            expect(
              (o.x - f.x) * match.wind.resume!,
              `${seed} at ${t}`,
            ).toBeLessThan(0);
          }
          last = age;
        }
      }
      expect(casts).toBeGreaterThanOrEqual(6);
    },
  );

  it('beats a player who stands still, never waiting long with the wind wrong', () => {
    const { wins, longest } = play('ryuko', 5, {});
    expect(wins).toBe(3);
    expect(longest).toBeLessThan(200);
  });
});
