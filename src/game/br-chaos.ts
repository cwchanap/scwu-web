// Authored (HPA-770): the generated B.R. CHAOS route — every pair and the
// four solo bosses in one seeded running. One demo-23 loading screen (the
// red DANGER!! HERE COMES NEW CHALLENGER, no dialogue), one battle on BR
// Boss Base (stage 15) — one round, no timer, ordinary Continue — then the
// end step. The lineup is immutable for the run: a fresh selection reseeds,
// a Continue's YES retries the identical one.
import { desperationOf } from './characters';
import type { Who } from './characters';
import {
  BOSS_SEATS,
  STAGE_ONE_POOL,
  STAGE_TWO_PAIRS,
  delayedAlly,
  finaleIndex,
  seededShuffle,
  sourceStep,
} from './br-another';
import { ROSTER } from './select';
import type { Battle, Slot, Step } from './story';

export const BR_CHAOS_DEMO = 23;

// The boss lane reverses the pair lane's anchors so the openers spawn apart.
const PAIR_X: readonly [number, number] = [850, 450];
const BOSS_X: readonly [number, number] = [450, 850];

// The canonical 16-pair donor pool in exact stage-pool order — no re-sort.
const CHAOS_POOL = [...STAGE_ONE_POOL, ...STAGE_TWO_PAIRS];

// The seeded lineup is frozen so Continue can replay the same battle.
const deepFreeze = <T>(value: T): T => {
  if (!value || typeof value !== 'object') return value;
  if (!Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
};

// Each lane runs concurrently and each entrant has a permanent story seat.
export const brChaosBattle = (who: Who, seed: number): Battle => {
  const donor = sourceStep(who, finaleIndex(who));
  const shuffle = seededShuffle(seed);
  const self = ROSTER.indexOf(who);
  const pairs = shuffle(CHAOS_POOL)
    .filter((members) => !members.includes(self))
    .flat();
  const bosses = shuffle(BOSS_SEATS);
  const allySeat = pairs.length + bosses.length + 1;
  // Integer powers give seats 32 and up their own hostility bits.
  const all = 2 ** (allySeat + 1) - 1;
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
      ...lane(bosses, pairs.length + 1, BOSS_X, false),
      { ...delayedAlly(donor, who), enemies: 2 ** allySeat - 2 },
    ],
    chaos: { pairCount: pairs.length },
  };
  return deepFreeze(battle);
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
