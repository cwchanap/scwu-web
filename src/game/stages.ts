// The stages' display catalog: what the game's code reads of a stage (its
// name, its recovered world width in source pixels — not an image dimension —
// and its thumbnail), kept in the exporter's generated/stage-catalog.json
// beside the full records (stages.json, characters.ts STAGES) the simulation
// reads. It is small, and vite.config.ts keeps it out of the data chunk, so
// the Menu reads it without any stage's data: this module imports no code at
// runtime, and must stay so.
import catalog from './generated/stage-catalog.json';

export interface StageEntry {
  // Its name as the Menu and the guide show it.
  name: string;
  // The recovered world width, 1280 source pixels for every original stage.
  width: number;
  // The lowest-indexed exported frame, under ASSET_BASE.
  thumbnail: string;
}

export type Stage = keyof typeof catalog;

export const STAGE_CATALOG = catalog as Record<Stage, StageEntry>;

// Future stages append, never insert.
export const STAGE_ORDER = Object.keys(STAGE_CATALOG) as Stage[];

// Authored (HPA-1236): how far right a stage `width` wide seats what a 1280
// stage seats, half its extra width (Z Carrier Deck: 320), so a fight opens
// in its middle screen with the same spacing.
export const middleShift = (width: number) => (width - 1280) / 2;
