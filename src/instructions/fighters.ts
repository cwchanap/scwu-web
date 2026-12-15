import { fromAuthored, seatAuthored } from '../game/authored';
import type { Original, Who } from '../game/characters';

// Each fighter's display name: the single source of fighter display names,
// for the instructions nav and guide sections, and both pickers (fighter and
// opponent) in the settings modal. An authored fighter's is its spec's.
const ORIGINAL_NAMES: Record<Original, string> = {
  ryuko: 'Ryuko',
  zoma: 'Zoma',
  kiki: 'Kiki',
  chung: 'Chung',
  amiro: 'Amiro',
  anmc: 'ANMC P',
  giant: 'Giant',
  suneo: 'G Suneo',
  yo: 'Yo',
  sin: 'SIN',
  lizard: 'LIZARD',
  kay: 'KAY',
  dido: 'DIDO',
  sakuya: 'SAKUYA',
  alex: 'ALEX',
  sou: 'SOU',
  hiso: 'HISO',
  erus: 'ERUS',
  feng: 'OS FENG',
  sean: 'SEAN',
  gon: 'GON',
  kate: 'KATE',
  remu: 'REMU',
  rear: 'REAR',
  gigi: 'GIGI',
  sww: 'SWW',
  ogi: 'OGI',
  ziro: 'ZIRO',
  masa: 'MASA',
  times: '3-TIMES',
  zenka: 'ZENKA',
  zmega: 'Z-MEGA',
  alpha: 'ALPHA',
  shinz: 'SHIN-Z',
  zaku: 'ZAKU',
  pachelo: 'PAC-HELO',
  golf: 'GOLF',
  asura: 'ASURA',
  ttro: 'TTRO',
  astroman: 'ASTROMAN',
  yinan: 'YINAN',
  aya: 'AYA',
  dora: 'DoraEmon',
  rario: 'RARIO',
  training: 'TRAINING',
};
const NAMES: Record<Who, string> = {
  ...ORIGINAL_NAMES,
  ...fromAuthored((settings) => settings.name),
};
// Authored (HPA-1223): a fighter's display name by its asset key, shared by
// the game status roster (App) and the Menu's pickers.
export const fighterName = (who: Who) => NAMES[who];

// Grid order of the select screen (src/game/select.ts ROSTER); null = GATE
// LOCK. The Menu's face tiles and summon grid read it with XS/YS. Each
// authored fighter sits in the seat its spec names.
const ORIGINAL_GRID: readonly (Original | null)[] = [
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
];
export const GRID: readonly (Who | null)[] = seatAuthored(ORIGINAL_GRID);

// Roster order is the grid's: the Menu cycles through it.
export const ROSTER: readonly { id: Who; name: string }[] = GRID.flatMap(
  (id) => (id === null ? [] : [{ id, name: NAMES[id] }]),
);

// Tile origins in the 206 x 417 sheet (1x source pixels), measured from the
// sheet itself: columns step 26 (7 x 26 + 24 = 206), rows start at 0, 68,
// 137, 206, 275 and 344 (a 69 px step; the engine's LAYOUT step of 70 is its
// on-screen spacing, not the sheet's), and odd columns sit 7 lower.
export const XS: readonly number[] = [0, 26, 52, 78, 104, 130, 156, 182];
export const YS: readonly number[] = [0, 68, 137, 206, 275, 344];

// Each fighter's game-drawn name lettering, as the guide's hero shows it;
// empty (the display name as text) for the two whose file has none. Mirrors
// GUIDES_DATA's nameplate field — the drift test in fighters.test.ts keeps
// the two identical.
const ORIGINAL_NAMEPLATES: Record<Original, string> = {
  ryuko: 'ryuko/464.png',
  zoma: 'zoma/340.png',
  kiki: 'kiki/217.png',
  chung: 'chung/375.png',
  amiro: 'amiro/427.png',
  anmc: 'anmc/183.png',
  giant: 'giant/349.png',
  suneo: 'suneo/601.png',
  yo: 'yo/390.png',
  sin: 'sin/368.png',
  lizard: 'lizard/217.png',
  kay: 'kay/464.png',
  dido: 'dido/258.png',
  sakuya: 'sakuya/445.png',
  alex: 'alex/362.png',
  sou: 'sou/329.png',
  hiso: 'hiso/445.png',
  erus: 'erus/366.png',
  feng: 'feng/449.png',
  sean: 'sean/247.png',
  gon: 'gon/654.png',
  kate: 'kate/276.png',
  remu: 'remu/428.png',
  rear: 'rear/387.png',
  gigi: 'gigi/328.png',
  sww: 'sww/399.png',
  ogi: 'ogi/648.png',
  ziro: 'ziro/478.png',
  masa: 'masa/139.png',
  times: 'times/139.png',
  zenka: 'zenka/333.png',
  zmega: 'zmega/322.png',
  alpha: 'alpha/576.png',
  shinz: 'shinz/323.png',
  zaku: 'zaku/139.png',
  pachelo: 'pachelo/149.png',
  golf: 'golf/155.png',
  asura: 'asura/137.png',
  ttro: 'ttro/170.png',
  astroman: '',
  yinan: 'yinan/349.png',
  aya: 'aya/349.png',
  dora: 'dora/247.png',
  rario: 'rario/235.png',
  training: '',
};
// An authored fighter's is the lettering its spec's export found.
export const NAMEPLATES: Record<Who, string> = {
  ...ORIGINAL_NAMEPLATES,
  ...fromAuthored((settings, who) => `${who}/${settings.nameImage}.png`),
};
