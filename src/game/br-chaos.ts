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
import type { Battle, ChaosEntry, Slot, Step } from './story';

export const BR_CHAOS_DEMO = 23;

// Authored (HPA-770): the lanes' spawn anchors in source pixels — the
// pair seats 1/2 at the existing B.R. 850/450, the boss seats 3/4 reversed
// to 450/850 so the two opening enemies never spawn at the same point. The
// 1P keeps its donor battle x, the ally its donor slot's.
const PAIR_X: readonly [number, number] = [850, 450];
const BOSS_X: readonly [number, number] = [450, 850];

// The canonical 16-pair donor pool in exact stage-pool order — no re-sort.
const CHAOS_POOL = [...STAGE_ONE_POOL, ...STAGE_TWO_PAIRS];

// Authored (HPA-770): the snapshot a run replays is deeply frozen — the
// battle, its slots array and objects, the lanes, their seat pairs and
// queues and every entry — so no consumer can change an enemy on the
// exact object a Continue's YES seats again. The freeze reaches only the
// built copies: every slot is already a fresh spread of its donor recipe,
// so the shared source data stays writable. Whatever a Match must change
// it keeps in its own state, never in the snapshot.
const deepFreeze = <T>(value: T): T => {
  if (!value || typeof value !== 'object') return value;
  if (!Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
};

// Authored (HPA-770): the immutable seeded CHAOS battle. One seed stream
// shuffles the sixteen pair units as units — members kept in canonical
// order — then the four boss seats, pairs first as the generated ANOTHER
// draws them. The player's own pair leaves the queue afterwards (Z-MEGA
// and RARIO, members of no pair, keep all sixteen): 30 pair enemies and
// the four bosses for the 32 pair members, 32 and four for the reciprocal
// two. The lanes seat independently: the pair lane's first two entries at
// story seats 1/2, the boss lane's at 3/4 — each lane's first present at
// once on the ordinary first recipe, its second the ordinary waiting
// middle slot (entry bits 2, watching the first below its own mark); the
// remaining entries wait in the lane's immutable queue (Battle.chaos) for
// the refill task. The mate rides the donor finale's partner slot at seat
// 5, delayed at the 1P's desperation mark. The header keeps the donor's —
// the original 1P x, the Continue bit — with the explicit stage 15, one
// round and no timer; never tough. The source data stays immutable: every
// slot is a fresh spread of its donor recipe.
export const brChaosBattle = (who: Who, seed: number): Battle => {
  const donor = sourceStep(who, finaleIndex(who));
  const shuffle = seededShuffle(seed);
  const self = ROSTER.indexOf(who);
  const entries = shuffle(
    CHAOS_POOL.map((members, pair) => ({ members, pair })),
  )
    .filter(({ members }) => !members.includes(self))
    .flatMap(({ members, pair }): ChaosEntry[] => [
      { player: members[0], pair },
      { player: members[1], pair },
    ]);
  const bosses = shuffle(BOSS_SEATS).map((player): ChaosEntry => ({ player }));
  // Six seats, the 1P at 0: the pair mates friendly to each other alone,
  // the bosses hostile to every seat but their own, the ally fighting
  // exactly the four enemy seats.
  const all = (1 << 6) - 1;
  const enemySeats = ((1 << 5) - 1) & ~1;
  // One lane's two opening slots: its first entry immediate on the donor's
  // first recipe, its second the donor's waiting middle slot, watch the
  // first below the first's own desperation mark. The pair lane's seats
  // open as mates and spare each other; the bosses never do.
  const lane = (
    laneEntries: readonly ChaosEntry[],
    firstSeat: number,
    xs: readonly [number, number],
    mates: boolean,
  ): Slot[] => {
    const secondSeat = firstSeat + 1;
    return [
      {
        ...donor.slots[0]!,
        player: laneEntries[0]!.player,
        enemies: all & ~(1 << firstSeat) & ~(mates ? 1 << secondSeat : 0),
        x: xs[0],
      },
      {
        ...donor.slots[1]!,
        player: laneEntries[1]!.player,
        enemies: all & ~(1 << secondSeat) & ~(mates ? 1 << firstSeat : 0),
        watch: firstSeat,
        below: desperationOf(ROSTER[laneEntries[0]!.player]!),
        x: xs[1],
      },
    ];
  };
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
      ...lane(entries, 1, PAIR_X, true),
      ...lane(bosses, 3, BOSS_X, false),
      { ...delayedAlly(donor, who), enemies: enemySeats },
    ],
    chaos: {
      pair: { seats: [1, 2], queue: entries.slice(2) },
      boss: { seats: [3, 4], queue: bosses.slice(2) },
    },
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
