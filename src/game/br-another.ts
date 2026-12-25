import { CHARACTERS, desperationOf, OMITTED_AUTHORED } from './characters';
import type { Who } from './characters';
import { BR_ANOTHER_LINEUPS, BR_LONG_LINEUPS } from './br-lineups';
import { BOSSES, ROSTER } from './select';
import { BR_LONG_STAGES, onStage, pickStage } from './br-stages';
import { rand } from './standing';
import type { Battle, Slot, Step } from './story';

export type Boss = (typeof BOSSES)[number];

export interface BrAnotherStages {
  stage1: Battle;
  stage2: Battle;
  stage3: Battle;
}

const FOLDED: readonly Who[] = ['masa', 'times', 'zmega', 'rario'];
const TWINS: readonly Who[] = ['yinan', 'aya'];
export const STAGE_ONE_POOL: readonly (readonly [number, number])[] = [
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
];
export const STAGE_TWO_PAIRS: readonly (readonly [number, number])[] = [
  [24, 25],
  [28, 29],
  [40, 41],
  [26, 27],
];
// Authored (HPA-1072): SHUWA and TOPPA, the seventeenth pair. They join
// CHAOS and the bosses' LONG only: the bosses' ANOTHER and the 34 fighters'
// approved rows stay on the 16 pairs above.
const PAIR_17: readonly [number, number] = [
  ROSTER.indexOf('shuwa'),
  ROSTER.indexOf('toppa'),
];
// CHAOS and boss LONG draw from the same canonical 17 pairs in pool order.
// HPA-1075: a preview omitting an authored fighter drops any pair it would
// leave unseated; with no omission the pool stays untouched.
export const availablePairPool = (
  pool: readonly (readonly [number, number])[],
  roster: readonly (string | null)[],
  omitted: ReadonlySet<string>,
): readonly (readonly [number, number])[] =>
  omitted.size === 0
    ? pool
    : pool.filter(([a, b]) => roster[a] != null && roster[b] != null);
export const BR_PAIR_POOL = availablePairPool(
  [...STAGE_ONE_POOL, ...STAGE_TWO_PAIRS, PAIR_17],
  ROSTER,
  OMITTED_AUTHORED,
);
export const BOSS_PLAYERS: readonly number[] = BOSSES.map((who) =>
  ROSTER.indexOf(who),
);
const BOSS_ARENAS: Record<Boss, number> = {
  zenka: 12,
  alpha: 14,
  shinz: 15,
  dora: 18,
  // Authored (owner, 25 Dec 2026): DELTA's home stage, Space Night.
  delta: 17,
};
// Authored (HPA-1148): the fixed stage-3 suffix between the seeded bosses
// and the player's mirror.
const BOSS_STAGE3_SUFFIX: Record<Boss, readonly [Who, Who]> = {
  zenka: ['astroman', 'ttro'],
  alpha: ['ttro', 'astroman'],
  shinz: ['ttro', 'astroman'],
  dora: ['astroman', 'ttro'],
  delta: ['astroman', 'ttro'],
};
const bossArena = (player: number): number => {
  const who = ROSTER[player];
  if (who && who in BOSS_ARENAS) return BOSS_ARENAS[who as Boss];
  throw new Error(`No boss arena for player ${player}`);
};

const FOLDED_START = 44;

// The seeded lineup is frozen so Continue can replay the same battle.
export const deepFreeze = <T>(value: T): T => {
  if (!value || typeof value !== 'object') return value;
  if (!Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
};

// One seeded Fisher–Yates stream per generated run. Each shuffle advances
// the stream, including between stages of the bosses' B.R. ANOTHER, as does
// a single `draw` below `n`.
export const seededShuffle = (start: number) => {
  let seed = start;
  const draw = (n: number) => {
    const [next, pick] = rand(seed);
    seed = next;
    return pick % n;
  };
  const shuffle = <T>(units: readonly T[]): T[] => {
    const shuffled = [...units];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = draw(i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    return shuffled;
  };
  return Object.assign(shuffle, { draw });
};

// Generated gauntlets draw both the pair order and each pair's entering order.
export const shufflePairs = (
  pool: readonly (readonly [number, number])[],
  shuffle: ReturnType<typeof seededShuffle>,
): readonly (readonly [number, number])[] =>
  shuffle(pool).map((members) => {
    const [a, b] = shuffle(members);
    return [a!, b!] as const;
  });

export const finaleIndex = (who: Who) =>
  FOLDED.includes(who) ? 49 : TWINS.includes(who) ? 67 : 65;

export const sourceStep = (who: Who, index: number) =>
  (CHARACTERS[who].scenario as readonly Step[])[index] as Battle;

// The ordinary delayed-ally recipe the generated B.R. routes share
// (HPA-770): the donor battle's own partner slot — the source data already
// seats the fighter's mate there, Z-MEGA and RARIO reciprocally — rebuilt
// to watch the 1P and enter at the 1P's own desperation mark rather than
// keeping the donor's stale threshold (sww's opener ships below 160).
export const delayedAlly = (donor: Battle, who: Who): Slot => ({
  ...donor.slots[6]!,
  watch: 0,
  below: desperationOf(who),
});

// Approved (HPA-1035 §7): the players are the typed row's Who names in entering
// order, mapped back to their ROSTER numbers.
const players = (row: readonly (readonly Who[])[]) =>
  row.flat().map((who) => ROSTER.indexOf(who));

// An ally on stage from the first tick: the donor's own fields but the
// partner's number and opening x, the ally flag (0x200) and the life-bar bit
// (0x1, +0xdf0d) every native partner slot carries, and the entry bits
// (0x6) cleared so no donor's delayed or timed entry survives.
const onStageAlly = (base: Slot, partner: Who, x: number): Slot => ({
  ...base,
  player: ROSTER.indexOf(partner),
  x,
  flags: (base.flags | 0x201) & ~0x6,
});

// The usual story partner: its donor's delayed entry, rebuilt to watch the
// 1P at the 1P's own desperation mark.
const usualAlly = (who: Who, donor: Battle): Slot => delayedAlly(donor, who);

const assemble = (
  roles: Battle,
  header: Battle,
  players: readonly number[],
  paired: boolean,
  stage: number,
  allies: readonly Slot[] = [],
): Battle => {
  const n = players.length;
  // The hostility bits cover the actual seats: the 1P, the n players and
  // the allies behind them.
  const all = 2 ** (n + 1 + allies.length) - 1;
  const slots: Slot[] = players.map((player, i) => {
    const mate = i % 2 === 0 ? i + 2 : i;
    const enemies = all - 2 ** (i + 1) - (paired ? 2 ** mate : 0);
    if (i === 0) return { ...roles.slots[0]!, player, enemies };
    if (i === n - 1)
      return {
        ...roles.slots[5]!,
        player,
        enemies,
        watch: n - 1,
        x: i % 2 === 0 ? 850 : 450,
        below: desperationOf(ROSTER[players[n - 2]!]!),
      };
    return {
      ...roles.slots[1]!,
      player,
      enemies,
      watch: i,
      x: i % 2 === 0 ? 850 : 450,
      below: desperationOf(ROSTER[players[i - 1]!]!),
    };
  });
  // The allies take the seats behind all the enemies — the enemy indices
  // never shift — and fight exactly the enemy seats: friendly to the 1P
  // and to each other.
  const enemySeats = 2 ** (n + 1) - 2;
  for (const ally of allies) slots.push({ ...ally, enemies: enemySeats });
  return {
    type: header.type,
    stage,
    rounds: header.rounds,
    recover: header.recover,
    flags: header.flags,
    time: header.time,
    x: header.x,
    letterings: header.letterings,
    timeUp: header.timeUp,
    koScorer: header.koScorer,
    koPoints: header.koPoints,
    slots,
  };
};

// Authored (HPA-1148): stage 3's immediate partners, in seating order.
// Ordinary fighters start with Z-MEGA and RARIO; a Z-MEGA or RARIO player
// starts with MASA and 3-TIMES instead (owner, 7 Dec 2026). The first
// starts 150 source pixels behind the 1P where there is room, the second
// 100 behind him; the pair stays inside the stage's left wall and clear of
// the x 450 reinforcement entries.
const STAGE3_PARTNERS: readonly Who[] = ['zmega', 'rario'];
const Z_R_STAGE3_PARTNERS: readonly Who[] = ['masa', 'times'];
const stage3PartnerX = (playerX: number, index: number) => {
  const first = Math.min(350, Math.max(150, playerX - 150));
  return index === 0 ? first : first - 100;
};

// Authored (HPA-1035 §7, owner-approved 16 Nov 2026): every fighter's three
// ANOTHER stages come from the approved lineup table. Stage 1 seats three of
// the twelve regular pairs; the roles, header and ally come from the
// fighter's own source stage-1 opener (finale − 2, itself a stage-9 battle),
// except the folded four, whose source stage-1 slot (45) is a native stage
// battle — they keep HPA-766's donation: ryuko's step 63 for roles, their
// own step 45 for the header, stage 9, the finale's ally. Stage 2 seats
// three of the four extra pairs (the fighter's own is out), stage 3 the five
// bosses in approved order with the last boss's arena (authored, owner, 25 Dec
// 2026: DELTA slotted into the approved four); both keep the source
// finale's roles, header and ally. assemble derives each seat's watch/below
// from its actual predecessor, and a donated ally is rebuilt to watch the
// 1P at the 1P's own desperation mark rather than keeping the donor's stale
// threshold (sww's opener ships below 160). Stage 3 also seats Z-MEGA and
// RARIO as immediate allies (HPA-1148), or MASA and 3-TIMES for a Z-MEGA
// or RARIO player (owner, 7 Dec 2026): each built by the shared
// onStageAlly recipe from the fighter's own finale ally donor at its
// opening x. The usual delayed partner is kept ahead of them.
export const brAnotherStages = (who: Who): BrAnotherStages => {
  const row = BR_ANOTHER_LINEUPS[who];
  if (!row) throw new Error(`${who} has no approved B.R. ANOTHER row`);
  const finale = sourceStep(who, finaleIndex(who));
  const folded = FOLDED.includes(who);
  const opener = folded
    ? sourceStep(who, 45)
    : sourceStep(who, finaleIndex(who) - 2);
  const stage1 = assemble(
    folded ? sourceStep('ryuko', 63) : opener,
    opener,
    players(row.stage1),
    true,
    9,
    [usualAlly(who, folded ? finale : opener)],
  );
  const stage2 = assemble(finale, finale, players(row.stage2), true, 3, [
    usualAlly(who, finale),
  ]);
  const bosses = players([row.stage3]);
  const donor = finale.slots[6]!;
  const immediates =
    who === 'zmega' || who === 'rario' ? Z_R_STAGE3_PARTNERS : STAGE3_PARTNERS;
  const allies: Slot[] = [usualAlly(who, finale)];
  for (const [index, partner] of immediates.entries())
    allies.push(onStageAlly(donor, partner, stage3PartnerX(finale.x, index)));
  const stage3 = assemble(
    finale,
    finale,
    bosses,
    false,
    bossArena(bosses.at(-1)!),
    allies,
  );
  return { stage1, stage2, stage3 };
};

// Authored (HPA-858, extended HPA-1148): the bosses' B.R. ANOTHER stages —
// three pure battles with no ally. Ryuko's source steps donate the roles and
// header: 63 for stage 1, 65 for stages 2 and 3; both flags' bit 0 keeps
// Continue. One seed stream from the boss's player number draws stage 1's
// three of the twelve regular pairs, stage 2's three of the four extra pairs
// (one seeded omission) and the other bosses of the original four in order.
// Authored (owner, 25 Dec 2026): DELTA joins them. One further draw of the
// same stream places him before, between or after the three, so stages 1–2
// and the three's own order stay as they were; DELTA's own run draws the
// four others alone. The fixed ASTROMAN/TTRO pair and the player's mirror
// append without another draw; the last of those bosses' arena hosts stage 3.
// Stages 1–2 mark all six enemy slots tough (Slot.tough; match.ts applies the
// stats), while stage 3 stays native.
export const bossBrAnotherStages = (who: Boss): BrAnotherStages => {
  const self = ROSTER.indexOf(who);
  const delta = ROSTER.indexOf('delta');
  const shuffle = seededShuffle(self);
  const opener = sourceStep('ryuko', 63);
  const finale = sourceStep('ryuko', 65);
  const stage1 = assemble(
    opener,
    opener,
    shuffle(STAGE_ONE_POOL).slice(0, 3).flat(),
    true,
    9,
  );
  const stage2 = assemble(
    finale,
    finale,
    shuffle(STAGE_TWO_PAIRS).slice(0, 3).flat(),
    true,
    3,
  );
  const seeded = shuffle(
    BOSS_PLAYERS.filter((player) => player !== self && player !== delta),
  );
  if (who !== 'delta') seeded.splice(shuffle.draw(seeded.length + 1), 0, delta);
  const bosses = [
    ...seeded,
    ...BOSS_STAGE3_SUFFIX[who].map((partner) => ROSTER.indexOf(partner)),
    self,
  ];
  const stage3 = assemble(
    finale,
    finale,
    bosses,
    false,
    bossArena(seeded.at(-1)!),
  );
  for (const battle of [stage1, stage2])
    for (const slot of battle.slots) slot!.tough = true;
  return { stage1, stage2, stage3 };
};

// Authored (owner, 26 Nov 2026): the bosses' route plays the same loading
// screens as everyone's B.R. ANOTHER — demo 4 (the BR ANOTHER roll call)
// before stage 1, demo 5 (SEEDED PLAYERS) before stage 2 and demo 7 (NEXT
// CHALLENGER) before stage 3 — then the end step. A continue's retry
// reruns the battle, not the demo before it.
export const bossBrAnotherStory = (who: Boss): readonly Step[] => {
  const { stage1, stage2, stage3 } = bossBrAnotherStages(who);
  return [
    { type: 2, demo: 4 },
    stage1,
    { type: 2, demo: 5 },
    stage2,
    { type: 2, demo: 7 },
    stage3,
    { type: 4 },
  ];
};

// Authored (HPA-1035 §5): the ANOTHER route now runs stage-1 intro → stage 1
// → demo 5 (SEEDED PLAYERS) → stage 2 → demo 7 (NEXT CHALLENGER) → stage 3 →
// the source finale, without shifting shared source indices. Non-folded
// fighters overwrite finale−2..finale+1 (all BR-Another-only steps) and
// append [demo 7, stage 3, jump → the original ending]; the folded four fill
// their 44..49 block with [demo 4, stage 1, demo 5, stage 2, demo 7, stage 3]
// and fall through to their source finale — except RARIO, whose unrelated
// shared tail (demo 91/Dora) starts at 50, so slot 49 jumps past it to the
// appended [stage 3, demo 25, end].
export const brAnotherStory = (who: Who): readonly Step[] => {
  const source = CHARACTERS[who].scenario as readonly Step[];
  const { stage1, stage2, stage3 } = brAnotherStages(who);
  const finale = finaleIndex(who);
  const steps: Step[] = [...source];
  if (FOLDED.includes(who)) {
    steps.splice(
      FOLDED_START,
      finale - FOLDED_START + 1,
      { type: 2, demo: 4 },
      stage1,
      { type: 2, demo: 5 },
      stage2,
      { type: 2, demo: 7 },
      who === 'rario'
        ? { type: 3, condition: 0, value: 0, offset: source.length - finale }
        : stage3,
    );
    if (who === 'rario') steps.push(stage3, { type: 2, demo: 25 }, { type: 4 });
    return steps;
  }
  const returnJump = source[finale + 1];
  if (returnJump?.type !== 3)
    throw new Error(`${who} step ${finale + 1} is not a return jump`);
  const ending = finale + 1 + returnJump.offset;
  steps[finale - 2] = stage1;
  steps[finale - 1] = { type: 2, demo: 5 };
  steps[finale] = stage2;
  steps[finale + 1] = {
    type: 3,
    condition: 0,
    value: 0,
    offset: source.length - (finale + 1),
  };
  steps.push({ type: 2, demo: 7 }, stage3, {
    type: 3,
    condition: 0,
    value: 0,
    offset: ending - (source.length + 2),
  });
  return steps;
};

// LONG uses the header and roles of Ryuko's stage-9 opener (63). Bosses
// fight all 17 seeded pairs alone. The ordinary route keeps its six
// approved pairs in row order, seeds their entering order within each pair,
// and seats its delayed and immediate partners. The run's seed also picks
// its stage from the LONG pool (HPA-1236).
export const brLongPartner = (who: Who): Who =>
  who === 'zmega' ? 'rario' : 'zmega';
export const brLongBattle = (who: Who, seed = 0): Battle => {
  const roles = sourceStep('ryuko', 63);
  const stage = pickStage(BR_LONG_STAGES, seed);
  const shuffle = seededShuffle(seed);
  if (BOSSES.some((boss) => boss === who)) {
    const players = shufflePairs(BR_PAIR_POOL, shuffle).flat();
    return deepFreeze(
      onStage(
        {
          ...assemble(roles, roles, players, true, 9),
          streamReinforcements: true,
          randomPalettes: true,
        },
        stage,
      ),
    );
  }
  const row = BR_LONG_LINEUPS[who];
  if (!row) throw new Error(`${who} has no approved B.R. LONG row`);
  const partner = brLongPartner(who);
  const usual = usualAlly(who, sourceStep(who, finaleIndex(who)));
  const allies: Slot[] = [];
  if (usual.player !== ROSTER.indexOf(partner)) allies.push(usual);
  allies.push(onStageAlly(roles.slots[0]!, partner, 450));
  const players = row
    .flatMap((pair) => shuffle(pair))
    .map((member) => ROSTER.indexOf(member));
  return deepFreeze(
    onStage(
      {
        ...assemble(roles, roles, players, true, 9, allies),
        randomPalettes: true,
      },
      stage,
    ),
  );
};

// Authored (owner, 26 Nov 2026): B.R. LONG opens on demo 24 (Challenge
// BR, the DANGER!! HERE COMES A NEW CHALLENGER screen) for every player,
// bosses included, then its one battle and the end step; no Chii sign. A
// continue's retry reruns the battle, not the demo.
export const BR_LONG_DEMO = 24;
export const brLongStory = (who: Who, seed?: number): readonly Step[] => {
  const steps: Step[] = [
    { type: 2, demo: BR_LONG_DEMO },
    brLongBattle(who, seed),
    { type: 4 },
  ];
  return deepFreeze(steps);
};
