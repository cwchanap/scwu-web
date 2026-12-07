import { describe, expect, it } from 'vitest';
import { AUTHORED, CHARACTERS, desperationOf, lifeOf } from './characters';
import type { Who } from './characters';
import { DEFAULT_CHEATS } from './cheats';
import { Match } from './match';
import type { Fighter } from './match';
import { BOSSES, ROSTER } from './select';
import { isGeneratedRoute, opensOnModeSelect, Story } from './story';
import type { Battle, Slot } from './story';
import { BR_CHAOS_DEMO, brChaosBattle, brChaosStory } from './br-chaos';
import {
  BOSS_SEATS,
  STAGE_ONE_POOL,
  STAGE_TWO_PAIRS,
  finaleIndex,
  sourceStep,
} from './br-another';

const ELIGIBLE = (Object.keys(CHARACTERS) as Who[]).filter((who) =>
  opensOnModeSelect(who),
);
// The 32 canonical pair members: everyone eligible but Z-MEGA and RARIO.
const UNPAIRED: readonly Who[] = ['zmega', 'rario'];

const CANONICAL_POOL = [...STAGE_ONE_POOL, ...STAGE_TWO_PAIRS];

const entryOf = (slot: Slot) => (slot.flags >> 1) & 3;
const namesOf = (battle: Battle) => battle.slots.map((s) => ROSTER[s!.player]!);
// The lane's whole ordered entries: the two seated, then the queue.
const pairEntriesOf = (battle: Battle) => [
  battle.slots[0]!.player,
  battle.slots[1]!.player,
  ...battle.chaos!.pair.queue.map((entry) => entry.player),
];
const bossEntriesOf = (battle: Battle) => [
  battle.slots[2]!.player,
  battle.slots[3]!.player,
  ...battle.chaos!.boss.queue.map((entry) => entry.player),
];
const allEnemiesOf = (battle: Battle) => [
  ...pairEntriesOf(battle),
  ...bossEntriesOf(battle),
];

// Independent seat-mask derivation: seats 0–5, the 1P at 0, the pair-lane
// mates at 1/2 friendly to each other only, the ally at 5 on the 1P's team.
const PAIR_FIRST = 0b111001; // seat 1 or 2: hostile to 0, 3, 4, 5 — not the mate
const BOSS_FIRST = 0b110111; // seat 3: hostile to every seat but itself
const BOSS_SECOND = 0b101111; // seat 4: hostile to every seat but itself
const ALLY_MASK = 0b011110; // seat 5: exactly the four enemy seats

const toFight = (match: Match) => {
  while (match.roundTicks <= match.fightTick) match.step();
};
const knockOut = (match: Match, f: Fighter, by: Fighter) => {
  f.hp = 0;
  f.caught = by;
  (
    match as unknown as { knockOut(f: Fighter, wasOut: boolean): void }
  ).knockOut(f, false);
};

describe('B.R. CHAOS donor pool (HPA-770)', () => {
  it('pins the canonical 16-pair pool in exact stage-pool order', () => {
    expect(CANONICAL_POOL).toHaveLength(16);
    expect(CANONICAL_POOL.map((pair) => [...pair])).toEqual([
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [8, 9],
      [10, 11],
      [12, 13],
      [14, 15],
      [16, 17],
      [18, 19],
      [20, 21],
      [22, 23],
      [24, 25],
      [28, 29],
      [40, 41],
      [26, 27],
    ]);
    // The fixed member order by name, the stage-2 four last.
    const names = CANONICAL_POOL.map((pair) =>
      pair.map((seat) => ROSTER[seat]),
    );
    expect(names.slice(-4)).toEqual([
      ['gigi', 'sww'],
      ['masa', 'times'],
      ['yinan', 'aya'],
      ['ogi', 'ziro'],
    ]);
    expect(names.slice(0, 2)).toEqual([
      ['ryuko', 'zoma'],
      ['kiki', 'chung'],
    ]);
  });

  it('seats the four bosses at their roster seats', () => {
    expect(BOSS_SEATS).toEqual([30, 32, 33, 45]);
    expect(BOSS_SEATS.map((seat) => ROSTER[seat])).toEqual([
      'zenka',
      'alpha',
      'shinz',
      'dora',
    ]);
  });

  it('verifies all 34 donors seat the mate as the delayed ally', () => {
    expect(ELIGIBLE).toHaveLength(34);
    for (const who of ELIGIBLE) {
      const donor = sourceStep(who, finaleIndex(who));
      expect(donor.slots, who).toHaveLength(7);
      const ally = donor.slots[6]!;
      // The generated donor facts the recipe relies on: the ally bit and
      // the bar bit over a delayed entry, already watching seat 0.
      expect(ally.flags, who).toBe(0x305);
      expect(ally.watch, who).toBe(0);
      const self = ROSTER.indexOf(who);
      const mate = UNPAIRED.includes(who)
        ? ROSTER.indexOf(who === 'zmega' ? 'rario' : 'zmega')
        : CANONICAL_POOL.find((pair) => pair.includes(self))!.find(
            (seat) => seat !== self,
          )!;
      expect(ally.player, `${who} ally`).toBe(mate);
    }
    // The reciprocal pairing the generated donors already ship.
    expect(ROSTER[sourceStep('zmega', 49).slots[6]!.player]).toBe('rario');
    expect(ROSTER[sourceStep('rario', 49).slots[6]!.player]).toBe('zmega');
  });
});

describe('brChaosBattle seeded lineup', () => {
  // Independent oracle: the same LCG (rand) and Fisher–Yates the seeded
  // shuffle ships, run here on the canonical 16-pair pool then the bosses,
  // pinning the exact stream — pairs first, bosses after, one seed.
  it('pins seed 7’s ordered pair and boss permutation for Z-MEGA (36 enemies)', () => {
    const battle = brChaosBattle('zmega', 7);
    expect(pairEntriesOf(battle)).toEqual([
      2, 3, 26, 27, 6, 7, 12, 13, 16, 17, 0, 1, 18, 19, 24, 25, 20, 21, 4, 5, 8,
      9, 10, 11, 40, 41, 22, 23, 14, 15, 28, 29,
    ]);
    expect(bossEntriesOf(battle)).toEqual([33, 32, 30, 45]);
    expect(namesOf(battle).slice(0, 4)).toEqual([
      'kiki',
      'chung',
      'shinz',
      'alpha',
    ]);
  });

  it('pins seed 7’s permutation for Ryuko, his own pair dropped (34 enemies)', () => {
    const battle = brChaosBattle('ryuko', 7);
    // Z-MEGA's seed-7 order less the Ryuko/Zoma pair, the bosses unchanged.
    expect(pairEntriesOf(battle)).toEqual([
      2, 3, 26, 27, 6, 7, 12, 13, 16, 17, 18, 19, 24, 25, 20, 21, 4, 5, 8, 9,
      10, 11, 40, 41, 22, 23, 14, 15, 28, 29,
    ]);
    expect(bossEntriesOf(battle)).toEqual([33, 32, 30, 45]);
  });

  it('pins seed 8’s differing permutation for Ryuko', () => {
    const battle = brChaosBattle('ryuko', 8);
    expect(pairEntriesOf(battle)).toEqual([
      10, 11, 40, 41, 20, 21, 2, 3, 28, 29, 16, 17, 12, 13, 18, 19, 4, 5, 24,
      25, 8, 9, 22, 23, 14, 15, 6, 7, 26, 27,
    ]);
    expect(bossEntriesOf(battle)).toEqual([30, 33, 45, 32]);
  });

  it('rebuilds the identical lineup for the same fighter and seed', () => {
    for (const who of ELIGIBLE)
      expect(brChaosBattle(who, 7), who).toEqual(brChaosBattle(who, 7));
  });

  it('draws afresh per seed', () => {
    const seven = pairEntriesOf(brChaosBattle('ryuko', 7));
    const eight = pairEntriesOf(brChaosBattle('ryuko', 8));
    expect(seven).not.toEqual(eight);
    expect(bossEntriesOf(brChaosBattle('ryuko', 7))).not.toEqual(
      bossEntriesOf(brChaosBattle('ryuko', 8)),
    );
  });

  it('shuffles pairs as units, members in canonical order, queue pair-aligned', () => {
    for (const who of ELIGIBLE)
      for (const seed of [7, 8, 12345]) {
        const battle = brChaosBattle(who, seed);
        const queue = battle.chaos!.pair.queue;
        // The seated first pair is one canonical pair in member order.
        const [first, second] = battle.slots;
        const seatedPair = CANONICAL_POOL.find(
          (pair) => pair[0] === first!.player && pair[1] === second!.player,
        );
        expect(seatedPair, `${who} seed ${seed} seated pair`).toBeDefined();
        // Queue entries pair off in canonical member order: an even index
        // and its odd neighbour are one pair's first then second member.
        expect(queue.length % 2, `${who} seed ${seed}`).toBe(0);
        for (let k = 0; k < queue.length; k += 2) {
          const pair = CANONICAL_POOL[queue[k]!.pair!]!;
          expect(queue[k]!.player, `${who} seed ${seed} entry ${k}`).toBe(
            pair[0],
          );
          expect(queue[k + 1]!.pair, `${who} seed ${seed} entry ${k + 1}`).toBe(
            queue[k]!.pair,
          );
          expect(
            queue[k + 1]!.player,
            `${who} seed ${seed} entry ${k + 1}`,
          ).toBe(pair[1]);
        }
      }
  });

  it('seats exactly 34 distinct enemies for pair members, 36 for Z-MEGA/RARIO — no self, no own pair, no duplicates', () => {
    for (const who of ELIGIBLE)
      for (const seed of [7, 8]) {
        const battle = brChaosBattle(who, seed);
        const enemies = allEnemiesOf(battle);
        const unpaired = UNPAIRED.includes(who);
        expect(enemies, `${who} seed ${seed} total`).toHaveLength(
          unpaired ? 36 : 34,
        );
        expect(new Set(enemies).size, `${who} seed ${seed} distinct`).toBe(
          enemies.length,
        );
        const self = ROSTER.indexOf(who);
        expect(enemies, `${who} seed ${seed} no self`).not.toContain(self);
        if (!unpaired) {
          const own = CANONICAL_POOL.find((pair) => pair.includes(self))!;
          for (const seat of own)
            expect(enemies, `${who} seed ${seed} no own pair`).not.toContain(
              seat,
            );
        }
        // Every enemy is a canonical pair member or a boss; pair entries
        // outnumber bosses 30/32 to 4 and bosses never repeat.
        const bosses = bossEntriesOf(battle);
        expect(new Set(bosses).size, `${who} seed ${seed} bosses`).toBe(4);
        for (const seat of bosses)
          expect(BOSS_SEATS, `${who} seed ${seed} boss`).toContain(seat);
      }
  });
});

describe('brChaosBattle slots and header', () => {
  const battles = new Map<string, Battle>();
  const built = (who: Who, seed = 7) => {
    const key = `${who}:${seed}`;
    if (!battles.has(key)) battles.set(key, brChaosBattle(who, seed));
    return battles.get(key)!;
  };

  it('overrides the header explicitly: stage 15, one round, no timer, Continue retained', () => {
    for (const who of ELIGIBLE) {
      const battle = built(who);
      const donor = sourceStep(who, finaleIndex(who));
      expect(battle.type, who).toBe(1);
      expect(battle.stage, who).toBe(15);
      expect(battle.rounds, who).toBe(1);
      expect(battle.time, who).toBe(0);
      // The donor's flags pass through, the Continue bit they all carry.
      expect(battle.flags, who).toBe(donor.flags);
      expect(battle.flags & 1, `${who} continue`).toBe(1);
      // The remaining header fields are the donor's, the 1P's opening x
      // among them.
      for (const key of [
        'recover',
        'x',
        'letterings',
        'timeUp',
        'koScorer',
        'koPoints',
      ] as const)
        expect(battle[key], `${who} ${key}`).toBe(donor[key]);
    }
  });

  it('builds exactly five ordinary slots, never tough', () => {
    for (const who of ELIGIBLE) {
      const battle = built(who);
      expect(battle.slots, who).toHaveLength(5);
      for (const slot of battle.slots)
        expect(slot!.tough, `${who} tough`).toBeUndefined();
    }
  });

  it('spreads the donor’s first and middle recipes per lane with only the seat details overridden', () => {
    for (const who of ELIGIBLE) {
      const battle = built(who);
      const donor = sourceStep(who, finaleIndex(who));
      const [pairFirst, pairSecond, bossFirst, bossSecond] = battle.slots;
      // Pair lane seats 1/2 at x 850/450: the first recipe for the lane's
      // immediate opener, the middle recipe waiting on it.
      expect(pairFirst, who).toEqual({
        ...donor.slots[0]!,
        player: pairFirst!.player,
        enemies: PAIR_FIRST,
        x: 850,
      });
      expect(pairSecond, who).toEqual({
        ...donor.slots[1]!,
        player: pairSecond!.player,
        enemies: PAIR_FIRST,
        watch: 1,
        below: desperationOf(ROSTER[pairFirst!.player]!),
        x: 450,
      });
      // Boss lane seats 3/4 at the reversed x 450/850 — the same recipes,
      // so the two opening enemies never share a spawn point.
      expect(bossFirst, who).toEqual({
        ...donor.slots[0]!,
        player: bossFirst!.player,
        enemies: BOSS_FIRST,
        x: 450,
      });
      expect(bossSecond, who).toEqual({
        ...donor.slots[1]!,
        player: bossSecond!.player,
        enemies: BOSS_SECOND,
        watch: 3,
        below: desperationOf(ROSTER[bossFirst!.player]!),
        x: 850,
      });
    }
  });

  it('seats each lane’s first enemy immediately and its second waiting on it', () => {
    for (const who of ELIGIBLE) {
      const battle = built(who);
      const [pairFirst, pairSecond, bossFirst, bossSecond] = battle.slots;
      expect(entryOf(pairFirst!), who).toBe(0);
      expect(entryOf(bossFirst!), who).toBe(0);
      expect(entryOf(pairSecond!), who).toBe(2);
      expect(entryOf(bossSecond!), who).toBe(2);
      expect(pairSecond!.watch, who).toBe(1);
      expect(bossSecond!.watch, who).toBe(3);
    }
  });

  it('seats the delayed mate ally at seat 5, watching the 1P at its own desperation mark', () => {
    for (const who of ELIGIBLE) {
      const battle = built(who);
      const donor = sourceStep(who, finaleIndex(who));
      const ally = battle.slots[4]!;
      // The donor's own partner slot — player, x, flags and all — rebuilt
      // to watch the 1P at the 1P's mark and fight exactly the enemy seats.
      expect(ally, who).toEqual({
        ...donor.slots[6]!,
        watch: 0,
        below: desperationOf(who),
        enemies: ALLY_MASK,
      });
      expect(ally.flags & 0x200, `${who} ally bit`).toBe(0x200);
      expect(ally.flags & 1, `${who} bar bit`).toBe(1);
      expect(entryOf(ally), `${who} ally entry`).toBe(2);
    }
    // The reciprocal Z-MEGA/RARIO pairing the donors ship.
    expect(ROSTER[built('zmega').slots[4]!.player]).toBe('rario');
    expect(ROSTER[built('rario').slots[4]!.player]).toBe('zmega');
    expect(ROSTER[built('ryuko').slots[4]!.player]).toBe('zoma');
  });

  it('seats symmetric hostility: mates friendly, bosses hostile to all, the ally against the four enemies', () => {
    for (const who of ELIGIBLE) {
      const battle = built(who);
      expect(battle.slots[0]!.enemies, who).toBe(PAIR_FIRST);
      expect(battle.slots[1]!.enemies, who).toBe(PAIR_FIRST);
      expect(battle.slots[2]!.enemies, who).toBe(BOSS_FIRST);
      expect(battle.slots[3]!.enemies, who).toBe(BOSS_SECOND);
      expect(battle.slots[4]!.enemies, who).toBe(ALLY_MASK);
      for (const [i, a] of battle.slots.entries()) {
        expect(a!.enemies & (1 << (i + 1)), `${who} self ${i}`).toBe(0);
        expect(!!(a!.enemies & 1), `${who} vs 1P ${i}`).toBe(i !== 4);
        for (const [j, b] of battle.slots.entries())
          expect(
            !!(a!.enemies & (1 << (j + 1))),
            `${who} ${i + 1}->${j + 1}`,
          ).toBe(!!(b!.enemies & (1 << (i + 1))));
      }
    }
  });

  it('carries the narrow chaos payload: lane seats and the remaining ordered queues', () => {
    const battle = built('zmega');
    expect(battle.chaos!.pair.seats).toEqual([1, 2]);
    expect(battle.chaos!.boss.seats).toEqual([3, 4]);
    // Z-MEGA's seed-7 queue: the full seeded order past the seated pair —
    // the seated 2/3 are out, the waiting second pair 26/27 heads it.
    expect(battle.chaos!.pair.queue.map((entry) => entry.player)).toEqual([
      26, 27, 6, 7, 12, 13, 16, 17, 0, 1, 18, 19, 24, 25, 20, 21, 4, 5, 8, 9,
      10, 11, 40, 41, 22, 23, 14, 15, 28, 29,
    ]);
    expect(battle.chaos!.boss.queue).toEqual([{ player: 30 }, { player: 45 }]);
    // Pair identity rides the pair queue alone.
    for (const entry of battle.chaos!.pair.queue)
      expect(entry.pair, `pair of ${entry.player}`).toBeDefined();
    for (const entry of battle.chaos!.boss.queue)
      expect('pair' in entry, `boss ${entry.player}`).toBe(false);
    // No 36-slot list: five slots carry the battle.
    expect(battle.slots).toHaveLength(5);
  });

  it('leaves the source scenario data untouched', () => {
    for (const who of ELIGIBLE) {
      const donor = sourceStep(who, finaleIndex(who));
      const before = JSON.stringify(donor);
      built(who, 7);
      built(who, 8);
      expect(JSON.stringify(donor), who).toBe(before);
      // Every built slot is a fresh object, never the donor's own.
      for (const slot of built(who).slots)
        expect(donor.slots, who).not.toContain(slot);
    }
  });
});

describe('brChaosStory route steps', () => {
  it('runs demo 23, the one battle, then the end step', () => {
    expect(BR_CHAOS_DEMO).toBe(23);
    for (const who of ELIGIBLE) {
      const steps = brChaosStory(who, 7);
      expect(
        steps.map((s) => s.type),
        who,
      ).toEqual([2, 1, 4]);
      expect(steps[0]).toEqual({ type: 2, demo: 23 });
      expect(steps[1], who).toEqual(brChaosBattle(who, 7));
    }
  });

  it('is the only demo before the battle — no dialogue or boss demos', () => {
    const steps = brChaosStory('ryuko', 7);
    expect(steps).toHaveLength(3);
    expect(steps[0]).toEqual({ type: 2, demo: 23 });
    expect(steps[2]).toEqual({ type: 4 });
  });
});

describe('Story on the br-chaos route', () => {
  it('records the route, marks B.R., and is a generated route', () => {
    const story = new Story('ryuko', 'br-chaos', 7);
    expect([story.route, story.br]).toEqual(['br-chaos', true]);
    expect(isGeneratedRoute(story.route)).toBe(true);
    expect(isGeneratedRoute('boss-br')).toBe(true);
    expect(isGeneratedRoute('br-long')).toBe(true);
    expect(isGeneratedRoute('br-zero')).toBe(false);
    expect(isGeneratedRoute('br-another')).toBe(false);
    expect(isGeneratedRoute('story-easy')).toBe(false);
    expect(isGeneratedRoute(null)).toBe(false);
  });

  it('opens on demo 23, then the seeded battle, then the title', () => {
    const story = new Story('ryuko', 'br-chaos', 7);
    expect(story.next()).toEqual({ kind: 'demo', demo: 23 });
    expect(story.next()).toEqual({
      kind: 'battle',
      battle: brChaosBattle('ryuko', 7),
    });
    expect(story.next()).toEqual({ kind: 'title', completed: true });
  });

  it('retries the identical immutable lineup — the same battle object', () => {
    const story = new Story('ryuko', 'br-chaos', 7);
    story.next();
    const first = story.next();
    expect(first.kind).toBe('battle');
    const again = story.retry();
    expect(again.kind).toBe('battle');
    if (first.kind === 'battle' && again.kind === 'battle')
      expect(again.battle).toBe(first.battle);
  });

  it('keeps the scenario immutable through a match', () => {
    const story = new Story('ryuko', 'br-chaos', 7);
    story.next();
    const next = story.next();
    if (next.kind !== 'battle') throw new Error('expected the battle');
    const before = JSON.stringify(next.battle);
    const match = Match.story(
      'ryuko',
      next.battle,
      0,
      undefined,
      undefined,
      true,
    );
    for (let t = 0; t < 200; t++) match.step();
    expect(JSON.stringify(next.battle)).toBe(before);
  });

  it('draws a fresh lineup per Story instance seed', () => {
    const seven = new Story('ryuko', 'br-chaos', 7);
    const eight = new Story('ryuko', 'br-chaos', 8);
    seven.next();
    eight.next();
    const a = seven.next();
    const b = eight.next();
    if (a.kind !== 'battle' || b.kind !== 'battle')
      throw new Error('expected battles');
    expect(a.battle.slots.map((s) => s!.player)).not.toEqual(
      b.battle.slots.map((s) => s!.player),
    );
  });

  it('rejects an ineligible fighter outright', () => {
    for (const boss of BOSSES)
      expect(() => new Story(boss, 'br-chaos'), boss).toThrow();
    // Nor an authored fighter, which has no story.
    for (const who of [
      'zaku',
      'pachelo',
      'golf',
      'training',
      ...Object.keys(AUTHORED),
    ] as Who[])
      expect(() => new Story(who, 'br-chaos'), who).toThrow();
    // The 34 eligible fighters all build.
    for (const who of ELIGIBLE)
      expect(new Story(who, 'br-chaos', 7).route, who).toBe('br-chaos');
  });

  it('uses the cached CHAOS scenario only while the route remains br-chaos', () => {
    const story = new Story('ryuko', 'br-chaos', 7);
    const step = story.startOnRoute('story-easy');
    expect(story.route).toBe('story-easy');
    expect(step).toEqual(new Story('ryuko').startOnRoute('story-easy'));
    expect(step).not.toEqual({
      kind: 'battle',
      battle: brChaosBattle('ryuko', 7),
    });
  });
});

// HPA-770 review: the snapshot a Continue replays is deeply immutable —
// no consumer can change an enemy on the exact battle object the retry
// seats, however it is reached.
describe('the immutable CHAOS snapshot', () => {
  it('deep-freezes the battle: slots array and objects, lanes, queues and entries', () => {
    for (const who of ELIGIBLE) {
      const battle = brChaosBattle(who, 7);
      expect(Object.isFrozen(battle), who).toBe(true);
      expect(Object.isFrozen(battle.slots), `${who} slots`).toBe(true);
      for (const [i, slot] of battle.slots.entries())
        expect(Object.isFrozen(slot), `${who} slot ${i}`).toBe(true);
      expect(Object.isFrozen(battle.chaos), `${who} chaos`).toBe(true);
      for (const [name, lane] of [
        ['pair', battle.chaos!.pair],
        ['boss', battle.chaos!.boss],
      ] as const) {
        expect(Object.isFrozen(lane), `${who} ${name} lane`).toBe(true);
        expect(Object.isFrozen(lane.seats), `${who} ${name} seats`).toBe(true);
        expect(Object.isFrozen(lane.queue), `${who} ${name} queue`).toBe(true);
        for (const [k, entry] of lane.queue.entries())
          expect(Object.isFrozen(entry), `${who} ${name} entry ${k}`).toBe(
            true,
          );
      }
    }
  });

  it('freezes the route’s steps array and its demo and end steps', () => {
    const steps = brChaosStory('ryuko', 7);
    expect(Object.isFrozen(steps)).toBe(true);
    for (const step of steps) expect(Object.isFrozen(step)).toBe(true);
  });

  it('rejects a write to the exact battle object Continue replays', () => {
    const story = new Story('ryuko', 'br-chaos', 7);
    story.next();
    const first = story.next();
    if (first.kind !== 'battle') throw new Error('expected the battle');
    const battle = first.battle;
    // The same object the retry seats — a write to any of its mutable-
    // looking surfaces throws in strict mode and changes nothing.
    expect(story.retry().kind).toBe('battle');
    const slot = battle.slots[0]!;
    const entry = battle.chaos!.pair.queue[0]!;
    expect(() => {
      (slot as { player: number }).player = 99;
    }).toThrow(TypeError);
    expect(() => {
      (entry as { player: number }).player = 99;
    }).toThrow(TypeError);
    expect(() => {
      (battle.slots as (Slot | null)[]).push(null);
    }).toThrow(TypeError);
    expect(() => {
      (battle.chaos!.pair.queue as { player: number }[]).push({ player: 99 });
    }).toThrow(TypeError);
    expect(() => {
      (battle.chaos!.pair as { seats: readonly number[] }).seats = [9, 9];
    }).toThrow(TypeError);
    expect(() => {
      (battle as { stage: number }).stage = 1;
    }).toThrow(TypeError);
    // Nothing moved: the lineup the retry replays is the seeded one.
    expect(slot.player).toBe(brChaosBattle('ryuko', 7).slots[0]!.player);
    expect(entry.player).toBe(26);
    expect(battle.slots).toHaveLength(5);
    expect(battle.stage).toBe(15);
  });

  it('keeps the frozen snapshot readable through a whole match, cheats or not', () => {
    const battle = brChaosBattle('ryuko', 7);
    const match = Match.story('ryuko', battle, 0, undefined, undefined, true);
    for (let t = 0; t < 200; t++) match.step();
    expect(match.fighters).toHaveLength(6);
    // The cheat paths read the frozen slots without a write: a No-partner
    // reseat drops the ally onto its own copy, the battle object unchanged.
    const cheaty = Match.story('ryuko', battle, 0, undefined, undefined, true);
    cheaty.useCheats({ ...DEFAULT_CHEATS, enabled: true, brNoPartner: true });
    for (let t = 0; t < 200; t++) cheaty.step();
    expect(cheaty.fighters).toHaveLength(5);
    expect(battle.slots).toHaveLength(5);
    expect(battle.slots[4]!.player).toBe(ROSTER.indexOf('zoma'));
    // The source data the builders read is never frozen by a build.
    const donor = sourceStep('ryuko', finaleIndex('ryuko'));
    expect(Object.isFrozen(donor)).toBe(false);
    for (const slot of donor.slots) expect(Object.isFrozen(slot)).toBe(false);
  });
});

describe('brChaosBattle in Match', () => {
  const open = (who: Who = 'ryuko', seed = 7) =>
    Match.story(who, brChaosBattle(who, seed), 0, undefined, undefined, true);

  it('seats six fighters: the lanes’ first enemies in, their seconds and the ally waiting', () => {
    const match = open();
    expect(match.fighters).toHaveLength(6);
    expect(match.fighters.map((f) => f.who)).toEqual([
      'ryuko',
      'kiki',
      'chung',
      'shinz',
      'alpha',
      'zoma',
    ]);
    expect(match.fighters.map((f) => f.present)).toEqual([
      true,
      true,
      false,
      true,
      false,
      false,
    ]);
    // The lanes' opening enemies spawn apart: pair first at 850, boss
    // first at the reversed 450, in source pixels scaled.
    expect(match.fighters[1]!.x).toBeCloseTo(850 * 1.5, 3);
    expect(match.fighters[3]!.x).toBeCloseTo(450 * 1.5, 3);
    expect(match.fighters[1]!.x).not.toBe(match.fighters[3]!.x);
  });

  it('enters the pair lane’s second once its first falls below its own mark — strictly', () => {
    const match = open();
    toFight(match);
    const [, first, second] = match.fighters;
    expect(second!.present).toBe(false);
    const mark = desperationOf(first!.who);
    // At the mark exactly the strict below comparison still waits.
    first!.hp = mark;
    match.step();
    expect(second!.present).toBe(false);
    first!.hp = mark - 1;
    match.step();
    expect(second!.present).toBe(true);
  });

  it('enters the boss lane’s second once its first falls below its own mark', () => {
    const match = open();
    toFight(match);
    const [, , , bossFirst, bossSecond] = match.fighters;
    expect(bossSecond!.present).toBe(false);
    bossFirst!.hp = desperationOf(bossFirst!.who) - 1;
    match.step();
    expect(bossSecond!.present).toBe(true);
    // The pair lane is independent: its second still waits.
    expect(match.fighters[2]!.present).toBe(false);
  });

  it('enters the delayed ally once the 1P falls below its own desperation mark', () => {
    const match = open();
    toFight(match);
    const [one, , , , , ally] = match.fighters;
    expect(ally!.present).toBe(false);
    one!.hp = desperationOf(one!.who);
    match.step();
    expect(ally!.present).toBe(false);
    one!.hp = desperationOf(one!.who) - 1;
    match.step();
    expect(ally!.present).toBe(true);
  });

  it('does not end on the four opening KOs — the lanes refill — and loses on the 1P’s KO', () => {
    const match = open();
    toFight(match);
    const [one] = match.fighters;
    for (const i of [1, 2, 3, 4]) {
      const enemy = match.fighters[i]!;
      if (!enemy.present) {
        // A waiting enemy enters once its lane's first is down.
        for (let t = 0; t < 2000 && !enemy.present; t++) match.step();
      }
      expect(enemy.present, `enemy ${i} in place`).toBe(true);
      knockOut(match, enemy, one!);
      for (let t = 0; t < 3; t++) match.step();
      // Every lane still holds unseated enemies: no sweep, no win.
      expect(match.winner, `after ${i + 1} KOs`).toBe(null);
    }

    const loss = open();
    toFight(loss);
    knockOut(loss, loss.fighters[0]!, loss.fighters[1]!);
    for (let t = 0; t < 3; t++) loss.step();
    expect(loss).toMatchObject({ winner: 'opponent', lost: 1 });
  });

  it('keeps native enemy stats — no boss toughness on the route', () => {
    const match = open();
    for (const f of match.fighters)
      expect(f, f.who).toMatchObject({
        hp: lifeOf(f.who),
        maxHp: lifeOf(f.who),
      });
  });
});
