import { describe, expect, it } from 'vitest';
import { AUTHORED, CHARACTERS, desperationOf, lifeOf } from './characters';
import type { Who } from './characters';
import { DEFAULT_CHEATS } from './cheats';
import { Match } from './match';
import { BOSSES, ROSTER } from './select';
import { isGeneratedRoute, opensOnModeSelect, Story } from './story';
import type { Battle, Slot } from './story';
import { knockOut } from './testing';
import { wingsBegin, wingsStep } from './rules/saiba';
import { BR_CHAOS_DEMO, brChaosBattle, brChaosStory } from './br-chaos';
import { BR_CHAOS_STAGES } from './br-stages';
import { middleShift, STAGE_CATALOG, STAGE_ORDER } from './stages';
import { parseSeed } from './runSeed';
import {
  BOSS_PLAYERS,
  BR_PAIR_POOL,
  finaleIndex,
  sourceStep,
} from './br-another';

const ELIGIBLE = (Object.keys(CHARACTERS) as Who[]).filter((who) =>
  opensOnModeSelect(who),
);
// The 34 canonical pair members, SHUWA and TOPPA's pair (HPA-1072) among
// them: everyone eligible but Z-MEGA and RARIO.
const UNPAIRED: readonly Who[] = ['zmega', 'rario'];
const SEED7_PRELUDE_NAMES: readonly Who[] = [
  'zaku',
  'pachelo',
  'zaku',
  'pachelo',
  'golf',
  'asura',
  'rario',
  'zmega',
  'astroman',
  'ttro',
];
const SEED7_PRELUDE_PLAYERS = SEED7_PRELUDE_NAMES.map((who) =>
  ROSTER.indexOf(who),
);
const FIXED_COLOR_NAMES: readonly Who[] = [
  'zaku',
  'pachelo',
  'golf',
  'asura',
  'ttro',
  'astroman',
];

const CANONICAL_POOL = BR_PAIR_POOL;
const SHUWA_TOPPA = [ROSTER.indexOf('shuwa'), ROSTER.indexOf('toppa')];

const entryOf = (slot: Slot) => (slot.flags >> 1) & 3;
const namesOf = (battle: Battle) => battle.slots.map((s) => ROSTER[s!.player]!);
const pairEntriesOf = (battle: Battle) =>
  battle.slots.slice(0, battle.chaos!.pairCount).map((slot) => slot!.player);
const enemySlotsOf = (battle: Battle) =>
  battle.slots.filter((slot) => slot && !(slot.flags & 0x200));
const bossLaneEntriesOf = (battle: Battle) =>
  enemySlotsOf(battle)
    .slice(battle.chaos!.pairCount)
    .map((slot) => slot!.player);
const pairNamesOf = (battle: Battle) =>
  pairEntriesOf(battle).map((player) => ROSTER[player]!);
const preludeNamesOf = (battle: Battle) =>
  bossLaneEntriesOf(battle)
    .slice(0, 10)
    .map((seat) => ROSTER[seat]!);
const expectPreludeGroups = (names: readonly Who[]) => {
  const pair = (members: readonly Who[]) => [...members].sort().join('/');
  expect(names).toHaveLength(10);
  expect(names.slice(0, 2)).toEqual(names.slice(2, 4));
  expect(pair(names.slice(0, 2))).toBe('pachelo/zaku');
  expect(pair(names.slice(4, 6))).toBe('asura/golf');
  expect(pair(names.slice(6, 8))).toBe('rario/zmega');
  expect(pair(names.slice(8, 10))).toBe('astroman/ttro');
};
const allEnemiesOf = (battle: Battle) =>
  enemySlotsOf(battle).map((slot) => slot!.player);
const bitOf = (mask: number, seat: number) => Math.floor(mask / 2 ** seat) % 2;

const toFight = (match: Match) => {
  while (match.roundTicks <= match.fightTick) match.step();
};
describe('B.R. CHAOS donor pool (HPA-770)', () => {
  it('pins the canonical 17-pair pool in exact stage-pool order, SHUWA and TOPPA last', () => {
    expect(CANONICAL_POOL).toHaveLength(17);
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
      SHUWA_TOPPA,
    ]);
    // The fixed member order by name, the stage-2 four before the
    // seventeenth pair.
    const names = CANONICAL_POOL.map((pair) =>
      pair.map((player) => ROSTER[player]),
    );
    expect(names.slice(-5)).toEqual([
      ['gigi', 'sww'],
      ['masa', 'times'],
      ['yinan', 'aya'],
      ['ogi', 'ziro'],
      ['shuwa', 'toppa'],
    ]);
    expect(names.slice(0, 2)).toEqual([
      ['ryuko', 'zoma'],
      ['kiki', 'chung'],
    ]);
  });

  it('numbers the seven bosses as the roster does', () => {
    expect(BOSS_PLAYERS).toEqual([30, 32, 33, 45, 52, 53, 54]);
    expect(BOSS_PLAYERS.map((player) => ROSTER[player])).toEqual([
      'zenka',
      'alpha',
      'shinz',
      'dora',
      'delta',
      'fivetimes',
      'saiba',
    ]);
  });

  it('verifies all 36 donors seat the mate as the delayed ally', () => {
    expect(ELIGIBLE).toHaveLength(36);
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
            (player) => player !== self,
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
  // shuffle ships, run here on the canonical 17-pair pool, prelude groups,
  // then the bosses, pinning the exact stream — one seed.
  it('pins seed 7’s ordered pair, prelude and boss permutation for Z-MEGA (51 enemies)', () => {
    const battle = brChaosBattle('zmega', 7);
    expect(pairNamesOf(battle).join(' ')).toBe(
      'feng sean giant suneo erus hiso toppa shuwa sakuya dido ogi ziro ' +
        'amiro anmc rear remu sou alex sin yo kiki chung zoma ryuko times ' +
        'masa gigi sww lizard kay yinan aya kate gon',
    );
    expect(bossLaneEntriesOf(battle)).toEqual([
      ...SEED7_PRELUDE_PLAYERS,
      30,
      54,
      32,
      52,
      45,
      53,
      33,
    ]);
    expect(namesOf(battle).slice(34)).toEqual([
      ...SEED7_PRELUDE_NAMES,
      'zenka',
      'saiba',
      'alpha',
      'delta',
      'dora',
      'fivetimes',
      'shinz',
      'rario',
    ]);
  });

  it('pins seed 7’s permutation for Ryuko, his own pair dropped (49 enemies)', () => {
    const battle = brChaosBattle('ryuko', 7);
    // Z-MEGA's seed-7 order less the Ryuko/Zoma pair, the bosses unchanged.
    expect(pairNamesOf(battle).join(' ')).toBe(
      'feng sean giant suneo erus hiso toppa shuwa sakuya dido ogi ziro ' +
        'amiro anmc rear remu sou alex sin yo kiki chung times masa gigi ' +
        'sww lizard kay yinan aya kate gon',
    );
    expect(bossLaneEntriesOf(battle)).toEqual([
      ...SEED7_PRELUDE_PLAYERS,
      30,
      54,
      32,
      52,
      45,
      53,
      33,
    ]);
  });

  it('pins seed 8’s differing permutation for Ryuko', () => {
    const battle = brChaosBattle('ryuko', 8);
    expect(pairNamesOf(battle).join(' ')).toBe(
      'hiso erus ziro ogi gigi sww toppa shuwa sakuya dido chung kiki yinan ' +
        'aya lizard kay alex sou amiro anmc suneo giant yo sin feng sean ' +
        'remu rear kate gon masa times',
    );
    expect(bossLaneEntriesOf(battle)).toEqual([
      35, 34, 35, 34, 36, 37, 31, 46, 38, 39, 45, 32, 54, 52, 33, 30, 53,
    ]);
  });

  it('rebuilds the identical lineup for the same fighter and seed', () => {
    for (const who of ELIGIBLE)
      expect(brChaosBattle(who, 7), who).toEqual(brChaosBattle(who, 7));
  });

  it('draws afresh per seed', () => {
    const seven = pairEntriesOf(brChaosBattle('ryuko', 7));
    const eight = pairEntriesOf(brChaosBattle('ryuko', 8));
    expect(seven).not.toEqual(eight);
    expect(bossLaneEntriesOf(brChaosBattle('ryuko', 7))).not.toEqual(
      bossLaneEntriesOf(brChaosBattle('ryuko', 8)),
    );
  });

  it('seeds each prelude pair’s order independently', () => {
    expect(preludeNamesOf(brChaosBattle('ryuko', 14)).slice(0, 4)).toEqual([
      'pachelo',
      'zaku',
      'pachelo',
      'zaku',
    ]);
    expect(preludeNamesOf(brChaosBattle('ryuko', 10)).slice(4, 6)).toEqual([
      'asura',
      'golf',
    ]);
    expect(preludeNamesOf(brChaosBattle('ryuko', 0)).slice(6, 8)).toEqual([
      'zmega',
      'rario',
    ]);
    expect(preludeNamesOf(brChaosBattle('ryuko', 2)).slice(8, 10)).toEqual([
      'ttro',
      'astroman',
    ]);
    expect(preludeNamesOf(brChaosBattle('ryuko', 7)).slice(6, 8)).toEqual([
      'rario',
      'zmega',
    ]);
  });

  it('keeps every shuffled pair together in either member order', () => {
    const paired = (drawn: readonly number[], canonical: readonly number[]) =>
      (drawn[0] === canonical[0] && drawn[1] === canonical[1]) ||
      (drawn[0] === canonical[1] && drawn[1] === canonical[0]);
    for (const who of ELIGIBLE)
      for (const seed of [7, 8, 12345]) {
        const pairLane = pairEntriesOf(brChaosBattle(who, seed));
        for (let i = 0; i < pairLane.length; i += 2) {
          const drawn = pairLane.slice(i, i + 2);
          expect(
            CANONICAL_POOL.some((canonical) => paired(drawn, canonical)),
            `${who} seed ${seed} pair ${i / 2}`,
          ).toBe(true);
        }
      }
  });

  it('draws Ryuko and Zoma in either entering order', () => {
    const orderOf = (seed: number) => {
      const lane = pairEntriesOf(brChaosBattle('zmega', seed));
      return lane.indexOf(0) < lane.indexOf(1) ? 'ryuko/zoma' : 'zoma/ryuko';
    };
    expect(orderOf(0)).toBe('ryuko/zoma');
    expect(orderOf(3)).toBe('zoma/ryuko');
  });

  it('seats a boss against every pair and only the other six bosses, with no partner', () => {
    for (const boss of BOSSES) {
      const battle = brChaosBattle(boss, 7);
      const self = ROSTER.indexOf(boss);
      expect(pairEntriesOf(battle), `${boss} pair lane`).toHaveLength(34);
      expect(bossLaneEntriesOf(battle), `${boss} boss lane`).toHaveLength(16);
      expect(allEnemiesOf(battle), `${boss} enemies`).toHaveLength(50);
      expect(
        battle.slots.some((slot) => slot!.flags & 0x200),
        boss,
      ).toBe(false);
      expect(allEnemiesOf(battle), `${boss} mirror`).not.toContain(self);
      const bosses = bossLaneEntriesOf(battle).slice(10);
      expect(new Set(bosses), `${boss} boss distinct`).toEqual(
        new Set(BOSS_PLAYERS.filter((player) => player !== self)),
      );
      expectPreludeGroups(preludeNamesOf(battle));
    }
  });

  it('seats exactly 49 enemies for pair members, 51 for Z-MEGA/RARIO — no own pair, only the signs repeated', () => {
    for (const who of ELIGIBLE)
      for (const seed of [7, 8]) {
        const battle = brChaosBattle(who, seed);
        const enemies = allEnemiesOf(battle);
        const unpaired = UNPAIRED.includes(who);
        expect(enemies, `${who} seed ${seed} total`).toHaveLength(
          unpaired ? 51 : 49,
        );
        // ZAKU and PAC-HELO alone repeat, once each.
        expect(new Set(enemies).size, `${who} seed ${seed} distinct`).toBe(
          enemies.length - 2,
        );
        const self = ROSTER.indexOf(who);
        if (unpaired)
          expect(enemies, `${who} seed ${seed} mirror`).toContain(self);
        else expect(enemies, `${who} seed ${seed} no self`).not.toContain(self);
        if (!unpaired) {
          const own = CANONICAL_POOL.find((pair) => pair.includes(self))!;
          for (const player of own)
            expect(enemies, `${who} seed ${seed} no own pair`).not.toContain(
              player,
            );
        }
        // Every enemy is a canonical pair member, a prelude fighter or a boss;
        // pair entries outnumber the 7 bosses 32/34 and bosses never repeat.
        expectPreludeGroups(preludeNamesOf(battle));
        const bosses = bossLaneEntriesOf(battle).slice(10);
        expect(new Set(bosses).size, `${who} seed ${seed} bosses`).toBe(
          BOSSES.length,
        );
        for (const player of bosses)
          expect(BOSS_PLAYERS, `${who} seed ${seed} boss`).toContain(player);
      }
  });
});

describe('brChaosBattle slots and header', () => {
  it('marks the fixed-colour prelude fighters', () => {
    expect(brChaosBattle('ryuko', 7).chaos!.fixedPalettes).toEqual(
      FIXED_COLOR_NAMES.map((who) => ROSTER.indexOf(who)),
    );
  });

  const battles = new Map<string, Battle>();
  const built = (who: Who, seed = 7) => {
    const key = `${who}:${seed}`;
    if (!battles.has(key)) battles.set(key, brChaosBattle(who, seed));
    return battles.get(key)!;
  };

  it('overrides the header explicitly: a pool stage, one round, no timer, Continue retained', () => {
    for (const who of ELIGIBLE) {
      const battle = built(who);
      const donor = sourceStep(who, finaleIndex(who));
      expect(battle.type, who).toBe(1);
      const stage = STAGE_ORDER[battle.stage - 1]!;
      expect(BR_CHAOS_STAGES, who).toContain(stage);
      const shift = middleShift(STAGE_CATALOG[stage].width);
      expect(battle.rounds, who).toBe(1);
      expect(battle.time, who).toBe(0);
      // The donor's flags pass through, the Continue bit they all carry.
      expect(battle.flags, who).toBe(donor.flags);
      expect(battle.flags & 1, `${who} continue`).toBe(1);
      // The remaining header fields are the donor's. The 1P's opening x
      // moves only with a wide stage's middle-screen shift.
      expect(battle.x, who).toBe(donor.x + shift);
      for (const key of [
        'recover',
        'letterings',
        'timeUp',
        'koScorer',
        'koPoints',
      ] as const)
        expect(battle[key], `${who} ${key}`).toBe(donor[key]);
    }
  });

  it('uses the donor’s first, middle and final roles in each independent lane', () => {
    for (const who of ELIGIBLE) {
      const battle = brChaosBattle(who, 7);
      const donor = sourceStep(who, finaleIndex(who));
      const { pairCount } = battle.chaos!;
      const lanes = [
        battle.slots.slice(0, pairCount),
        battle.slots.slice(pairCount, -1),
      ];
      let base = 0;
      for (const [laneIndex, lane] of lanes.entries()) {
        for (const [i, slot] of lane.entries()) {
          const { player, enemies, x, watch, below, ...recipe } = slot!;
          const {
            player: p,
            enemies: e,
            x: dx,
            watch: w,
            below: b,
            ...expected
          } = donor.slots[i === 0 ? 0 : i === lane.length - 1 ? 5 : 1]!;
          // The original slot supplies awards, CPU level and entry flags.
          expect({
            ...recipe,
            player: p,
            enemies: e,
            x: dx,
            watch: w,
            below: b,
          }).toEqual({
            ...expected,
            player: p,
            enemies: e,
            x: dx,
            watch: w,
            below: b,
          });
          const stage = STAGE_ORDER[battle.stage - 1]!;
          const shift = middleShift(STAGE_CATALOG[stage].width);
          expect(x).toBe(((i + laneIndex) % 2 ? 450 : 850) + shift);
          expect(entryOf(slot!)).toBe(i ? 2 : 0);
          if (i) {
            expect(watch).toBe(base + i);
            expect(below).toBe(desperationOf(ROSTER[lane[i - 1]!.player]!));
          }
          expect(ROSTER[player]).toBeDefined();
          expect(enemies).toBeGreaterThan(0);
        }
        base += lane.length;
      }
      const ally = battle.slots.at(-1)!;
      expect(ally).toMatchObject({
        watch: 0,
        below: desperationOf(who),
        player: donor.slots[6]!.player,
      });
      expect(ally.flags & 0x200).toBeTruthy();
    }
  });

  it('makes the boss-lane prelude fighters allies together only', () => {
    for (const who of ELIGIBLE) {
      const battle = built(who);
      const { pairCount } = battle.chaos!;
      const prelude = battle.slots.slice(pairCount, pairCount + 10);
      const preludeSeats = prelude.map((_, i) => pairCount + i + 1);
      const bossSeats = BOSSES.map((_, i) => pairCount + 11 + i);
      const allySeat = battle.slots.length;
      const hostileSeats = [
        0,
        ...Array.from({ length: pairCount }, (_, i) => i + 1),
        ...bossSeats,
        allySeat,
      ];
      for (const slot of prelude) {
        for (const seat of preludeSeats)
          expect(bitOf(slot!.enemies, seat), `${who} seat ${seat}`).toBe(0);
        for (const seat of hostileSeats)
          expect(bitOf(slot!.enemies, seat), `${who} seat ${seat}`).toBe(1);
      }
      for (const [i, slot] of battle.slots.entries()) {
        if (preludeSeats.includes(i + 1)) continue;
        for (const seat of preludeSeats)
          expect(bitOf(slot!.enemies, seat), `${who} ${i + 1} → ${seat}`).toBe(
            1,
          );
      }
    }
  });

  it('gives a boss CHAOS complete lane hostility with no partner seat', () => {
    const battle = brChaosBattle('zenka', 7);
    const enemyCount = 50;
    expect(battle.slots).toHaveLength(enemyCount);
    for (const [i, slot] of battle.slots.entries()) {
      const seat = i + 1;
      const pairMate = seat % 2 ? seat + 1 : seat - 1;
      const preludeSeat = seat >= 35 && seat <= 44;
      for (const other of Array.from({ length: enemyCount + 1 }, (_, i) => i)) {
        const otherPrelude = other >= 35 && other <= 44;
        const expected =
          other !== seat &&
          !(seat <= 34 && other === pairMate) &&
          !(preludeSeat && otherPrelude);
        expect(bitOf(slot!.enemies, other), `${seat} → ${other}`).toBe(
          expected ? 1 : 0,
        );
      }
      expect(bitOf(slot!.enemies, enemyCount + 1), `${seat} partner bit`).toBe(
        0,
      );
    }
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

  // HPA-1223: the lineup seed the scene passes is parseSeed's — the
  // pinned 7 (and 0) reproduce exactly; an invalid value parses to
  // undefined, so the Story draws its own and still seats the full pool.
  it('takes its lineup seed from parseSeed, zero included', () => {
    for (const search of ['?seed=7', '?seed=0']) {
      const seed = parseSeed(search);
      if (seed === undefined) throw new Error(`expected a seed from ${search}`);
      const story = new Story('ryuko', 'br-chaos', seed);
      story.next();
      expect(story.next(), search).toEqual({
        kind: 'battle',
        battle: brChaosBattle('ryuko', seed),
      });
    }
    const unseeded = new Story('ryuko', 'br-chaos', parseSeed('?seed=oops'));
    unseeded.next();
    const next = unseeded.next();
    if (next.kind !== 'battle') throw new Error('expected the battle');
    expect([...allEnemiesOf(next.battle)].sort((a, b) => a - b)).toEqual(
      [...allEnemiesOf(brChaosBattle('ryuko', 7))].sort((a, b) => a - b),
    );
  });

  it('rejects an ineligible fighter outright', () => {
    // The seven bosses route CHAOS too; an authored fighter with no story
    // and the CPU-only fighters never do.
    for (const who of [
      'zaku',
      'pachelo',
      'golf',
      'training',
      ...Object.keys(AUTHORED).filter(
        (who) =>
          !ELIGIBLE.includes(who as Who) &&
          !(BOSSES as readonly string[]).includes(who),
      ),
    ] as Who[])
      expect(() => new Story(who, 'br-chaos'), who).toThrow();
    // The 36 eligible fighters, SHUWA and TOPPA (HPA-1072) among them, and
    // the seven bosses all build.
    for (const who of [...ELIGIBLE, ...BOSSES])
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
  it('deep-freezes the battle: slots and lane split', () => {
    for (const who of ELIGIBLE) {
      const battle = brChaosBattle(who, 7);
      expect(Object.isFrozen(battle), who).toBe(true);
      expect(Object.isFrozen(battle.slots), `${who} slots`).toBe(true);
      for (const [i, slot] of battle.slots.entries())
        expect(Object.isFrozen(slot), `${who} slot ${i}`).toBe(true);
      expect(Object.isFrozen(battle.chaos), `${who} chaos`).toBe(true);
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
    const entry = battle.slots[2]!;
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
      (battle.chaos as { pairCount: number }).pairCount = 0;
    }).toThrow(TypeError);
    expect(() => {
      (battle as { stage: number }).stage = 1;
    }).toThrow(TypeError);
    // Nothing moved: the lineup the retry replays is the seeded one.
    expect(slot.player).toBe(brChaosBattle('ryuko', 7).slots[0]!.player);
    expect(entry.player).toBe(6);
    expect(battle.slots).toHaveLength(50);
    expect(BR_CHAOS_STAGES).toContain(STAGE_ORDER[battle.stage - 1]!);
  });

  it('keeps the frozen snapshot readable through a whole match, cheats or not', () => {
    const battle = brChaosBattle('ryuko', 7);
    const match = Match.story('ryuko', battle, 0, undefined, undefined, true);
    for (let t = 0; t < 200; t++) match.step();
    expect(match.fighters).toHaveLength(51);
    // The cheat paths read the frozen slots without a write: a No-partner
    // reseat drops the ally onto its own copy, the battle object unchanged.
    const cheaty = Match.story('ryuko', battle, 0, undefined, undefined, true);
    cheaty.useCheats({ ...DEFAULT_CHEATS, enabled: true, brNoPartner: true });
    for (let t = 0; t < 200; t++) cheaty.step();
    expect(cheaty.fighters).toHaveLength(50);
    expect(battle.slots).toHaveLength(50);
    expect(battle.slots.at(-1)!.player).toBe(ROSTER.indexOf('zoma'));
    // The source data the builders read is never frozen by a build.
    const donor = sourceStep('ryuko', finaleIndex('ryuko'));
    expect(Object.isFrozen(donor)).toBe(false);
    for (const slot of donor.slots) expect(Object.isFrozen(slot)).toBe(false);
  });
});

describe('brChaosBattle in Match', () => {
  const open = (who: Who = 'ryuko', seed = 7) =>
    Match.story(who, brChaosBattle(who, seed), 0, undefined, undefined, true);

  // The boss lane's first seat: one 1P, then every pair seat.
  const bossLane = brChaosBattle('ryuko', 7).chaos!.pairCount + 1;

  it('seats the full lineup and opens with the first enemy from each lane', () => {
    const match = open();
    expect(match.fighters).toHaveLength(51);
    expect(bossLane).toBe(33);
    expect(match.fighters.filter((f) => f.present).map((f) => f.who)).toEqual([
      'ryuko',
      'feng',
      'zaku',
    ]);
    expect(match.lookahead).toEqual(['sean', 'pachelo']);
    const shift = middleShift(STAGE_CATALOG[match.stage].width);
    expect(match.fighters[1]!.x).toBe((850 + shift) * 1.5);
    expect(match.fighters[bossLane]!.x).toBe((450 + shift) * 1.5);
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
    const [bossFirst, bossSecond] = match.fighters.slice(bossLane);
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
    const [one] = match.fighters;
    const ally = match.fighters.at(-1)!;
    expect(ally!.present).toBe(false);
    one!.hp = desperationOf(one!.who);
    match.step();
    expect(ally!.present).toBe(false);
    one!.hp = desperationOf(one!.who) - 1;
    match.step();
    expect(ally!.present).toBe(true);
  });

  it('continues past the first four KOs and loses on the 1P’s KO', () => {
    const match = open();
    toFight(match);
    const [one] = match.fighters;
    for (const i of [1, 2, bossLane, bossLane + 1]) {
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

    expect(match.enemiesRemaining).toBe(45);

    const loss = open();
    toFight(loss);
    knockOut(loss, loss.fighters[0]!, loss.fighters[1]!);
    for (let t = 0; t < 3; t++) loss.step();
    expect(loss).toMatchObject({ winner: 'opponent', lost: 1 });
  });

  it('keeps the wind off when a summoned SAIBA finishes BE STILL after the native falls', () => {
    const match = open();
    toFight(match);
    const [one] = match.fighters;
    const seat = match.natives.findIndex((f) => f.who === 'saiba');
    expect(seat).toBeGreaterThan(bossLane);
    for (let i = bossLane; i < seat; i++) {
      knockOut(match, match.fighters[i], one);
      const next = match.fighters[i + 1];
      for (let t = 0; t < 2000 && !next.present; t++) match.step();
      expect(next.present).toBe(true);
    }
    expect(match.wind.dir).toBe(-1);
    const ally = match.summon('saiba', 1)!;
    ally.branch = 19000;
    wingsBegin(match, ally, ally.branch);
    expect(match.wind.resume).toBe(-1);
    knockOut(match, match.fighters[seat], one);
    ally.age = 60;
    wingsStep(match, ally, []);
    expect(match.winner).toBeNull();
    expect(match.wind).toEqual({ dir: 0, gale: false });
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
