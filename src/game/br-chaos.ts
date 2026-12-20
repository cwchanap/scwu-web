// Authored (HPA-770): the generated B.R. CHAOS route — every pair, the boss
// lane's seeded prelude alliance and the seeded bosses in one running.
// One demo-23 loading screen (the red DANGER!! HERE COMES NEW CHALLENGER,
// no dialogue), one battle on a stage of the CHAOS pool (BR Boss Base,
// Z Carrier Deck or Chaos Rift, picked from the seed; HPA-1236) — one
// round, no timer, ordinary Continue — then the end step. The lineup and
// stage are immutable for the run: a fresh selection reseeds, a Continue's
// YES retries the identical one.
import { BR_CHAOS_STAGES, onStage, pickStage } from './br-stages';
import { desperationOf } from './characters';
import type { Who } from './characters';
import {
  BOSS_SEATS,
  BR_PAIR_POOL,
  deepFreeze,
  delayedAlly,
  finaleIndex,
  seededShuffle,
  shufflePairs,
  sourceStep,
} from './br-another';
import { BOSSES, ROSTER } from './select';
import type { Battle, Slot, Step } from './story';

export const BR_CHAOS_DEMO = 23;

// The boss lane reverses the pair lane's anchors so the openers spawn apart.
const PAIR_X: readonly [number, number] = [850, 450];
const BOSS_X: readonly [number, number] = [450, 850];

// Authored (owner, 19 Dec 2026): the boss lane's opening alliance, ahead of
// the seeded bosses. ZAKU and PAC-HELO's seeded pair runs twice in its drawn
// order; the other pairs are independent seeded draws.
const bossPrelude = (shuffle: ReturnType<typeof seededShuffle>): Who[] => {
  const signs = shuffle(['zaku', 'pachelo'] as const);
  return [
    ...signs,
    ...signs,
    ...shuffle(['golf', 'asura'] as const),
    ...shuffle(['zmega', 'rario'] as const),
    ...shuffle(['ttro', 'astroman'] as const),
  ];
};

// These prelude fighters stay on palette 0 rather than taking the
// gauntlet's generated recolours.
const FIXED_PALETTE_PRELUDE: readonly Who[] = [
  'zaku',
  'pachelo',
  'golf',
  'asura',
  'ttro',
  'astroman',
];

// Each lane runs concurrently and each entrant has a permanent story seat.
export const brChaosBattle = (who: Who, seed: number): Battle => {
  const boss = (BOSSES as readonly Who[]).includes(who);
  const donor = sourceStep(
    boss ? 'ryuko' : who,
    finaleIndex(boss ? 'ryuko' : who),
  );
  const shuffle = seededShuffle(seed);
  const self = ROSTER.indexOf(who);
  const pairs = shufflePairs(BR_PAIR_POOL, shuffle)
    .filter((members) => !members.includes(self))
    .flat();
  const prelude = bossPrelude(shuffle).map((member) => ROSTER.indexOf(member));
  const bosses = shuffle(BOSS_SEATS.filter((seat) => seat !== self));
  const bossLane = [...prelude, ...bosses];
  const enemyCount = pairs.length + bossLane.length;
  const allySeat = enemyCount + 1;
  // Integer powers give seats 32 and up their own hostility bits.
  const all = 2 ** ((boss ? enemyCount : allySeat) + 1) - 1;
  const lane = (
    players: readonly number[],
    firstSeat: number,
    xs: readonly [number, number],
    paired: boolean,
  ): Slot[] =>
    players.map((player, i) => {
      const seat = firstSeat + i;
      const mate = i % 2 === 0 ? seat + 1 : seat - 1;
      const enemies = all - 2 ** seat - (paired ? 2 ** mate : 0);
      const base = { player, enemies, x: xs[i % 2]! };
      if (i === 0) return { ...donor.slots[0]!, ...base };
      return {
        ...donor.slots[i === players.length - 1 ? 5 : 1]!,
        ...base,
        watch: seat - 1,
        below: desperationOf(ROSTER[players[i - 1]!]!),
      };
    });
  const bossSlots = lane(bossLane, pairs.length + 1, BOSS_X, false);
  const preludeSeats = prelude.map((_, i) => pairs.length + 1 + i);
  for (const [i, slot] of bossSlots.slice(0, prelude.length).entries())
    for (const [j, seat] of preludeSeats.entries())
      if (i !== j) slot.enemies -= 2 ** seat;
  const battle: Battle = {
    type: 1,
    stage: 15,
    rounds: 1,
    recover: donor.recover,
    flags: donor.flags,
    time: 0,
    x: donor.x,
    letterings: donor.letterings,
    timeUp: donor.timeUp,
    koScorer: donor.koScorer,
    koPoints: donor.koPoints,
    slots: [
      ...lane(pairs, 1, PAIR_X, true),
      ...bossSlots,
      ...(boss
        ? []
        : [{ ...delayedAlly(donor, who), enemies: 2 ** allySeat - 2 }]),
    ],
    chaos: {
      pairCount: pairs.length,
      fixedPalettes: FIXED_PALETTE_PRELUDE.map((member) =>
        ROSTER.indexOf(member),
      ),
      playerSideAwards: !boss,
    },
    randomPalettes: true,
  };
  return deepFreeze(onStage(battle, pickStage(BR_CHAOS_STAGES, seed)));
};

// Authored (HPA-770): the route's steps — the red DANGER!! HERE COMES NEW
// CHALLENGER loading screen, the one battle, the end step. A continue's
// retry reruns the battle, not the demo. The whole run is frozen with the
// battle: the steps array and its demo and end steps included.
export const brChaosStory = (who: Who, seed: number): readonly Step[] => {
  const steps: Step[] = [
    { type: 2, demo: BR_CHAOS_DEMO },
    brChaosBattle(who, seed),
    { type: 4 },
  ];
  return deepFreeze(steps);
};
