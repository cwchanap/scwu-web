// The CHAR SELECT grid (8 x 6 cells): who stands in each cell, and the second
// form of a cell that has two (HPA-1082). The one table select.ts, the Menu,
// the guide and the achievements read. It holds keys alone, so its only
// runtime import is authored.ts, and must stay so.
import { AUTHORED_SETTINGS } from './authored';
import type { Original, Who } from './characters';

// The originals by player number (the KGT's 50 names): the number story and
// B.R. data hold, and each one's cell too, but for a second form. 43 B3–45 B5,
// 49 CPU-ZENKA and 50 CPU-ALPHA hold blank templates.
export const ORIGINAL_PLAYERS: readonly (Original | null)[] = [
  'ryuko',
  'zoma',
  'kiki',
  'chung',
  'amiro',
  'anmc',
  'giant',
  'suneo',
  'yo',
  'sin',
  'lizard',
  'kay',
  'dido',
  'sakuya',
  'alex',
  'sou',
  'hiso',
  'erus',
  'feng',
  'sean',
  'gon',
  'kate',
  'remu',
  'rear',
  'gigi',
  'sww',
  'ogi',
  'ziro',
  'masa',
  'times',
  'zenka',
  'zmega',
  'alpha',
  'shinz',
  'zaku',
  'pachelo',
  'golf',
  'asura',
  'ttro',
  'astroman',
  'yinan',
  'aya',
  null,
  null,
  null,
  'dora',
  'rario',
  'training',
  null,
  null,
];

export const COLS = 8;
export const ROWS = 6;
// The forms sheet's image in the select's export (export_assets.py): a sheet
// shaped as the grid's, clear but for each second form's face in its cell.
// The Menu and the guide name it by path (select/8000.png), which the export
// finds them by.
export const FORMS_IMAGE = 8000;

export interface Cell {
  base: Who;
  // The enhanced form EX flips to.
  form?: Who;
}

// Authored (HPA-1082): the originals that are another's second form. SHIN-Z
// stands on Z-MEGA's cell and leaves his own (33) empty.
const ORIGINAL_FORMS: Partial<Record<Who, Original>> = { zmega: 'shinz' };

// The grid with each authored fighter in the cell its spec's `seat` names: an
// empty cell holds it, and an original's cell takes it as the second form.
export const buildGrid = (
  authored: Iterable<readonly [Who, number]>,
): (Cell | null)[] => {
  const forms = new Set<Who>(Object.values(ORIGINAL_FORMS));
  const cells = ORIGINAL_PLAYERS.slice(0, COLS * ROWS).map(
    (who): Cell | null => {
      if (who === null || forms.has(who)) return null;
      const form = ORIGINAL_FORMS[who];
      return form ? { base: who, form } : { base: who };
    },
  );
  for (const [who, seat] of authored) {
    const cell = cells[seat];
    cells[seat] = cell ? { base: cell.base, form: who } : { base: who };
  }
  return cells;
};

export const GRID: readonly (Cell | null)[] = buildGrid(
  Object.entries(AUTHORED_SETTINGS).map(
    ([who, { seat }]) => [who as Who, seat] as const,
  ),
);

// The fighters of the grid, in cell order, a cell's base before its form.
export const gridFighters = (grid: readonly (Cell | null)[] = GRID): Who[] =>
  grid.flatMap((cell) =>
    !cell ? [] : cell.form ? [cell.base, cell.form] : [cell.base],
  );

// The cell a fighter stands in, in either form; -1 where none.
export const cellOf = (who: Who) =>
  GRID.findIndex((cell) => cell?.base === who || cell?.form === who);

// Tile origins in the 206 x 417 grid sheets (1x source pixels), measured from
// the sheets: columns step 26 (7 x 26 + 24 = 206), rows start at 0, 68, 137,
// 206, 275 and 344 (a 69 px step; the engine's LAYOUT step of 70 is its
// on-screen spacing, not the sheet's), and odd columns sit 7 lower.
export const XS: readonly number[] = [0, 26, 52, 78, 104, 130, 156, 182];
export const YS: readonly number[] = [0, 68, 137, 206, 275, 344];
export const tileOrigin = (cell: number): [number, number] => [
  XS[cell % COLS],
  YS[Math.floor(cell / COLS)] + (cell % 2 ? 7 : 0),
];
