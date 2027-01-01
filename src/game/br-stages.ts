// LONG and CHAOS draw once from the same pool. Continue replays the
// frozen battle, so the stage stays put. ANOTHER keeps its fixed stages.
import { rand } from './standing';
import { middleShift, STAGE_CATALOG, STAGE_ORDER, type Stage } from './stages';
import type { Battle } from './story';

// The stage catalog appends the B.R. arenas after the 18 original stages.
export const BR_STAGES: readonly Stage[] = STAGE_ORDER.slice(18);

// One draw from the run's seed, salted so it is not the lineup shuffle's
// first draw (seededShuffle).
const SALT = 0x53544147;
export const pickStage = (seed: number): Stage =>
  BR_STAGES[rand((seed ^ SALT) >>> 0)[1] % BR_STAGES.length]!;

// The battle on `stage`: its 1-based stage number in the export's order, and
// on a stage wider than 1280 every opening seat (the 1P's and each slot's)
// moved right by half the extra width, so the fight opens in the middle
// screen with the same spacing (Z Carrier Deck: +320, bay 02).
export const onStage = (battle: Battle, stage: Stage): Battle => {
  const shift = middleShift(STAGE_CATALOG[stage].width);
  return {
    ...battle,
    stage: STAGE_ORDER.indexOf(stage) + 1,
    x: battle.x + shift,
    slots: battle.slots.map((slot) => slot && { ...slot, x: slot.x + shift }),
  };
};
