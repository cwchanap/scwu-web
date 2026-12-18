// Authored (HPA-1236, owner-approved 1 Dec 2026): the stage pool of each
// generated B.R. mode. A run's stage comes from its seed when the run is
// built, so a Continue, which replays the run's own frozen battle, keeps it.
// Boss B.R. ANOTHER keeps its fixed stages.
import { rand } from './standing';
import { STAGE_CATALOG, STAGE_ORDER, type Stage } from './stages';
import type { Battle } from './story';

export const BR_LONG_STAGES: readonly Stage[] = [
  'sakura',
  'skybridge',
  'beach',
];
export const BR_CHAOS_STAGES: readonly Stage[] = ['brboss', 'deck', 'rift'];

// The width every original stage and every authored seat assumes.
const BASE_WIDTH = 1280;

// One draw from the run's seed, salted so it is not the lineup shuffle's
// first draw (seededShuffle).
const SALT = 0x53544147;
export const pickStage = (pool: readonly Stage[], seed: number): Stage =>
  pool[rand((seed ^ SALT) >>> 0)[1] % pool.length]!;

// The battle on `stage`: its 1-based stage number in the export's order, and
// on a stage wider than 1280 every opening seat (the 1P's and each slot's)
// moved right by half the extra width, so the fight opens in the middle
// screen with the same spacing (Z Carrier Deck: +320, bay 02).
export const onStage = (battle: Battle, stage: Stage): Battle => {
  const shift = (STAGE_CATALOG[stage].width - BASE_WIDTH) / 2;
  return {
    ...battle,
    stage: STAGE_ORDER.indexOf(stage) + 1,
    x: battle.x + shift,
    slots: battle.slots.map((slot) => slot && { ...slot, x: slot.x + shift }),
  };
};
