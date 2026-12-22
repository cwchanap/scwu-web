import type { MeResult, ProfileUser } from './auth/api';
import {
  DEFAULT_CHEATS,
  changedCheats as changedCheatsOf,
  normalizeCheats,
  readCheats,
} from './game/cheats';
import type { CheatOptions } from './game/cheats';
import type { DummyBehavior } from './game/dummy';
import type { PadDirection, RawPadEdge } from './game/input';
import type { Mode } from './game/matchTypes';
import { cellOf, GRID, tileOrigin } from './game/grid';
import { WIND, WIND_SETTINGS, type WindSetting } from './game/wind';
import { STAGE_ORDER, type Stage } from './game/stages';
import type { Who } from './game/characters';
import { NAMEPLATES, ROSTER } from './instructions/fighters';

// The Cheats menu's settings persist as one JSON object under this key,
// on the device alone (authored, HPA-767).
export const CHEATS_KEY = 'scwu.cheats';

// Reads the saved cheats. A storage that throws (denied, full, sandboxed)
// reads as never saved, so the Menu opens on the defaults.
export const loadCheats = (
  read: (key: string) => string | null,
): CheatOptions => {
  try {
    return readCheats(read(CHEATS_KEY));
  } catch {
    return { ...DEFAULT_CHEATS };
  }
};

// Saves the cheats. A failed write is swallowed: the setting stays usable
// for this visit, just not restored on a reload.
export const saveCheats = (
  write: (key: string, value: string) => void,
  cheats: CheatOptions,
) => {
  try {
    write(CHEATS_KEY, JSON.stringify(cheats));
  } catch {
    // Nothing more can be done without storage.
  }
};

// ---- HPA-1050: the practice-only wind, the one practice option kept on
// the device. This file also loads in the separate profile.html entry, so
// it reads only src/game/wind.ts here — never rules/wind.ts or the roster.

export const WIND_KEY = 'scwu.wind';

// Reads the saved wind. A storage that throws, or a value outside
// WIND_SETTINGS, reads as never saved, so the Menu opens on off.
export const loadWind = (read: (key: string) => string | null): WindSetting => {
  try {
    const value = read(WIND_KEY) as WindSetting | null;
    return value && WIND_SETTINGS.includes(value) ? value : 'off';
  } catch {
    return 'off';
  }
};

// Saves the wind as its plain setting string. A failed write is swallowed,
// as saveCheats': the setting stays usable for this visit, just not
// restored on a reload.
export const saveWind = (
  write: (key: string, value: string) => void,
  setting: WindSetting,
) => {
  try {
    write(WIND_KEY, setting);
  } catch {
    // Nothing more can be done without storage.
  }
};

// One ◀/▶ press on the Match tab's wind picker: the next/previous setting
// in the Menu's order, wrapping at both ends.
export const windStep = (current: WindSetting, delta: 1 | -1): WindSetting => {
  const at = WIND_SETTINGS.indexOf(current);
  return WIND_SETTINGS[
    (at + delta + WIND_SETTINGS.length) % WIND_SETTINGS.length
  ]!;
};

// The row's label. The e2e reads these.
export const windLabel = (setting: WindSetting): string =>
  setting === 'off'
    ? 'Off'
    : setting === 'right'
      ? 'Right'
      : setting === 'left'
        ? 'Left'
        : setting === 'galeRight'
          ? 'Gale right'
          : 'Gale left';

// Losslessly to 12 significant digits: Number(x.toPrecision(12)) removes
// floating-point artefacts (such as 0.7 × 100 printing 70.00000000000001)
// without rounding any table value a human would type; the default
// number-to-string then trims trailing zeros (20, 60, 1.5, 1.1234).
const windNum = (x: number): string => `${Number(x.toPrecision(12))}`;

// The row's description line, its numbers read from WIND so the note and
// the rule can never disagree (authored, HPA-1050).
export const windNote = (setting: WindSetting): string => {
  if (setting === 'off') return 'The wind is off.';
  const gale = setting === 'galeRight' || setting === 'galeLeft';
  const dir = setting === 'left' || setting === 'galeLeft' ? 'left' : 'right';
  const share = gale ? 2 : 1;
  const walk = windNum(WIND.walk * share * 100);
  const drift = windNum(WIND.drift * share * 100);
  const withIt = windNum(1 + WIND.shot * share);
  if (gale)
    return `Gale ${dir}. Walking and dashing ±${walk}%, bodies in the air drift ${drift} px/s, shots ×${withIt} with it; a shot fired into it stalls after ${WIND.stall} px.`;
  // Only the plain wind's sentence reads the into-the-wind share, so it is
  // built there and not on the gale branch.
  const intoIt = windNum(1 - WIND.shot * share);
  return `Blows ${dir}. Walking and dashing ±${walk}%, bodies in the air drift ${drift} px/s, shots ×${withIt} with it and ×${intoIt} into it.`;
};

// The consolidated Opponent select's values: each practice partner, plus
// 'vsCpu' for a real CPU match, 'story' as a placeholder while a story
// battle runs, and 'versus' as one while a local 2P seat is joined
// (HPA-1219). Reads status.mode, which alone takes 'story' for a battle's
// duration.
export type OpponentChoice = DummyBehavior | 'vsCpu' | 'story' | 'versus';

export const opponentChoiceOf = (
  mode: Mode,
  partner: DummyBehavior,
  versus = false,
): OpponentChoice =>
  versus
    ? 'versus'
    : mode === 'cpu'
      ? 'vsCpu'
      : mode === 'story'
        ? 'story'
        : partner;

// The mode a picked value resets to: a partner while practice runs changes
// the live match without one; anything else starts that mode fresh. The two
// placeholders reset nothing, and any pick ends a joined VS — a practice
// partner included, even while practice runs (HPA-1219).
export const resetModeOf = (
  value: OpponentChoice,
  mode: Mode,
  versus = false,
): Mode | null =>
  value === 'vsCpu'
    ? 'cpu'
    : value === 'story' || value === 'versus'
      ? null
      : mode === 'practice' && !versus
        ? null
        : 'practice';

export const profileConfigured = (clientId: string | undefined): boolean =>
  !!clientId;

export interface MenuIdentity {
  user: ProfileUser | null;
  loaded: boolean;
  failed: boolean;
}

// The Menu's identity moves only on an authoritative /api/me answer: a
// failed read keeps the last verified user instead of signing it out, and
// flags the row so an unanswered check never poses as signed out.
export const applyMe = (
  identity: MenuIdentity,
  result: MeResult,
): MenuIdentity =>
  result.ok
    ? { user: result.user, loaded: true, failed: false }
    : { ...identity, loaded: true, failed: true };

export interface IdentityRefresher {
  (): Promise<void>;
  invalidate(): void;
}

export const identityRefresher = <T = ProfileUser | null>(
  read: () => Promise<T>,
  apply: (result: T) => void,
): IdentityRefresher => {
  let begun = 0;
  const fn: IdentityRefresher = Object.assign(
    async () => {
      const mine = ++begun;
      const result = await read();
      if (mine === begun) apply(result);
    },
    {
      invalidate: () => {
        ++begun;
      },
    },
  );
  return fn;
};

// ---- HPA-972: the pause Menu's data, kept out of Menu.svelte so it stays
// unit-testable and the component renders only ----

// One ◀/▶ press on the Match tab's stage picker: the next/previous stage
// in the catalog's shared order, wrapping at both ends.
export const stageStep = (current: Stage, delta: 1 | -1): Stage => {
  const at = STAGE_ORDER.indexOf(current);
  return STAGE_ORDER[(at + delta + STAGE_ORDER.length) % STAGE_ORDER.length]!;
};

// The Opponent select's practice partners, in dummy order (their names are
// the dictionary's, keyed by behavior).
export const PARTNERS: readonly DummyBehavior[] = [
  'stand',
  'guard',
  'crouchGuard',
  'airGuard',
  'attack',
  'jumpIn',
  'cpu',
];

// The ordinary values the Opponent stepper cycles: each practice partner,
// then Vs. CPU. 'story' and 'versus' are current-only states the stepper
// displays but never offers (HPA-1220).
export const OPPONENT_CHOICES: readonly (DummyBehavior | 'vsCpu')[] = [
  ...PARTNERS,
  'vsCpu',
];

// One ◀/▶ press on the Opponent stepper: the next ordinary value, wrapping
// at both ends; null for a fixed (Story) or disabled row, which never
// changes. From Vs. 2P, right takes the first ordinary value and left the
// last — either way the join ends through resetModeOf at the call site, and
// the cycle never steps back into it.
export const opponentStep = (
  current: OpponentChoice,
  delta: 1 | -1,
  enabled = true,
): DummyBehavior | 'vsCpu' | null => {
  if (!enabled || current === 'story') return null;
  if (current === 'versus')
    return delta > 0
      ? OPPONENT_CHOICES[0]!
      : OPPONENT_CHOICES[OPPONENT_CHOICES.length - 1]!;
  const at = OPPONENT_CHOICES.indexOf(current);
  if (at < 0) return null;
  return OPPONENT_CHOICES[
    (at + delta + OPPONENT_CHOICES.length) % OPPONENT_CHOICES.length
  ]!;
};

// The Menu's three tabs, in rail order; Q/E and LB/RB cycle through them
// with wraparound (HPA-1220). The Summon view stays separate.
export type MenuTab = 'match' | 'cheats' | 'controls';
export const MENU_TABS: readonly MenuTab[] = ['match', 'cheats', 'controls'];

export const tabStep = (tab: MenuTab, delta: 1 | -1): MenuTab => {
  const at = MENU_TABS.indexOf(tab);
  return MENU_TABS[(at + delta + MENU_TABS.length) % MENU_TABS.length]!;
};

// ---- Pad navigation (HPA-1220) ----
// The pure decision for one raw pad batch: Menu owns the capture state and
// the DOM, this resolves at most one action for the current context.
// Outside capture the priority is Start > View/B > LB/RB > A > merged
// directions; ties within a priority use native slot order, then a fixed
// button/direction order, so a simultaneous batch decides deterministically
// whatever order its edges arrived in. While listening, a keyboard capture
// takes only View (from any pad) as its escape; a controller capture reads
// only the assigned player's slot — View cancels first, then assignable
// standard buttons (0–7) assign and any other button or a direction
// refuses. An unrelated pad never swallows a capture.

export interface PadMenuCapture {
  device: 'keyboard' | 'pad';
  // The slot a controller capture listens on; null listens nowhere.
  slot: 0 | 1 | null;
}

export interface PadMenuContext {
  capture: PadMenuCapture | null;
}

export type PadMenuAction =
  | { type: 'close' }
  | { type: 'tab'; delta: 1 | -1 }
  | { type: 'dir'; direction: PadDirection }
  | { type: 'activate' }
  | { type: 'captureAssign'; button: number }
  | { type: 'captureCancel' }
  | { type: 'captureRefuse'; edge: RawPadEdge };

const DIRECTION_ORDER: readonly PadDirection[] = [
  'left',
  'right',
  'up',
  'down',
];

// Earlier sorts first within one priority: slot, then button ascending, a
// direction after buttons in its fixed order.
const edgeOrder = (edge: RawPadEdge): readonly [number, number, number] =>
  edge.kind === 'button'
    ? [edge.slot, 0, edge.button]
    : [edge.slot, 1, DIRECTION_ORDER.indexOf(edge.direction)];

const firstByOrder = (edges: readonly RawPadEdge[]): RawPadEdge =>
  [...edges].sort((a, b) => {
    const [as, ak, av] = edgeOrder(a);
    const [bs, bk, bv] = edgeOrder(b);
    return as - bs || ak - bk || av - bv;
  })[0]!;

const isButton = (edge: RawPadEdge, button: number) =>
  edge.kind === 'button' && edge.button === button;

export const resolvePadMenu = (
  edges: readonly RawPadEdge[],
  context: PadMenuContext,
): PadMenuAction | null => {
  const { capture } = context;
  if (capture?.device === 'keyboard') {
    return edges.some((edge) => isButton(edge, 8))
      ? { type: 'captureCancel' }
      : null;
  }
  if (capture?.device === 'pad') {
    if (capture.slot === null) return null;
    const heard = edges.filter((edge) => edge.slot === capture.slot);
    if (!heard.length) return null;
    if (heard.some((edge) => isButton(edge, 8)))
      return { type: 'captureCancel' };
    const edge = firstByOrder(heard);
    return edge.kind === 'button' && edge.button <= 7
      ? { type: 'captureAssign', button: edge.button }
      : { type: 'captureRefuse', edge };
  }
  if (edges.some((edge) => isButton(edge, 9))) return { type: 'close' };
  if (edges.some((edge) => isButton(edge, 8) || isButton(edge, 1)))
    return { type: 'close' };
  const shoulders = edges.filter(
    (edge) => isButton(edge, 4) || isButton(edge, 5),
  );
  if (shoulders.length) {
    const edge = firstByOrder(shoulders);
    return {
      type: 'tab',
      delta: edge.kind === 'button' && edge.button === 5 ? 1 : -1,
    };
  }
  if (edges.some((edge) => isButton(edge, 0))) return { type: 'activate' };
  const directions = edges.filter((edge) => edge.kind === 'direction');
  if (directions.length) {
    const edge = firstByOrder(directions);
    return {
      type: 'dir',
      direction: edge.kind === 'direction' ? edge.direction : 'left',
    };
  }
  return null;
};

// A parameter row of the Cheats tab: switches toggle, stepper buttons step
// by `step` within [min, max] while their typed input uses `inputStep` (or
// `step` when absent), and the two nullable B.R. awards are typed number
// inputs (blank = Game). `digits` marks Max EN, whose value shows the
// game's own stock-digit art. `suffix` is the unit after the value.
export interface CheatRow {
  field: Exclude<keyof CheatOptions, 'enabled'>;
  kind: 'switch' | 'stepper' | 'input';
  min?: number;
  max?: number;
  step?: number;
  inputStep?: number;
  suffix?: '×' | 'EN' | '%' | 'stocks';
  digits?: boolean;
}

// The rows' and groups' texts are the dictionary's (src/i18n), keyed by
// these ids and the rows' fields.
export type CheatGroupId = 'player' | 'lowHp' | 'partners' | 'br';

export const CHEAT_GROUPS: { id: CheatGroupId; rows: CheatRow[] }[] = [
  {
    id: 'player',
    rows: [
      {
        field: 'playerHpMultiplier',
        kind: 'stepper',
        min: 1,
        max: 100,
        step: 1,
        suffix: '×',
      },
      {
        field: 'playerDamageMultiplier',
        kind: 'stepper',
        min: 1,
        max: 100,
        step: 1,
        suffix: '×',
      },
      {
        field: 'playerMaxEn',
        kind: 'stepper',
        min: 100,
        max: 1000,
        step: 100,
        suffix: 'EN',
        digits: true,
      },
      {
        field: 'unlimitedEn',
        kind: 'switch',
      },
    ],
  },
  {
    id: 'lowHp',
    rows: [
      {
        field: 'lowHpLine',
        kind: 'stepper',
        min: 0,
        max: 100,
        step: 10,
        suffix: '%',
      },
      {
        field: 'playerDamageCutMultiplier',
        kind: 'stepper',
        min: 0,
        max: 5,
        step: 1,
        suffix: '×',
      },
      {
        field: 'playerDamageCutCap',
        kind: 'stepper',
        min: 0,
        max: 99.9,
        step: 1,
        inputStep: 0.1,
        suffix: '%',
      },
      {
        field: 'enemyDamageCutMultiplier',
        kind: 'stepper',
        min: 0,
        max: 5,
        step: 1,
        suffix: '×',
      },
      {
        field: 'enemyDamageCutCap',
        kind: 'stepper',
        min: 0,
        max: 99.9,
        step: 1,
        inputStep: 0.1,
        suffix: '%',
      },
      {
        field: 'lowHpSupers',
        kind: 'switch',
      },
    ],
  },
  {
    id: 'partners',
    rows: [
      {
        field: 'partnerHpMultiplier',
        kind: 'stepper',
        min: 1,
        max: 100,
        step: 1,
        suffix: '×',
      },
      {
        field: 'enemyHpMultiplier',
        kind: 'stepper',
        min: 1,
        max: 100,
        step: 1,
        suffix: '×',
      },
      {
        field: 'enemyStocksMultiplier',
        kind: 'stepper',
        min: 1,
        max: 5,
        step: 1,
        suffix: 'stocks',
      },
    ],
  },
  {
    id: 'br',
    rows: [
      {
        field: 'brNoPartner',
        kind: 'switch',
      },
      {
        field: 'brHpPerKill',
        kind: 'input',
        min: 0,
        max: 1000,
        step: 50,
      },
      {
        field: 'brEnPerKill',
        kind: 'input',
        min: 0,
        max: 1000,
        step: 50,
      },
    ],
  },
];

export const CHEAT_ROWS: CheatRow[] = CHEAT_GROUPS.flatMap(
  (group) => group.rows,
);

// The count the Cheats tab header shows: parameters changed, master switch
// excluded (cheats.ts's own count).
export const changedCheats = changedCheatsOf;

// One ◀/▶ press on a stepper or switch row. Numeric rows clamp to their
// range through normalizeCheats; switches toggle either way. The nullable
// B.R. rows step coarsely (their `step`, 50) around null — the Game
// default below the 0 minimum: right from null gives 0, left from 0 gives
// null again, left from null stays null, and a positive value clamps at 0
// before it can return to null. Typed edits keep the precise input.
export const stepCheat = (
  cheats: CheatOptions,
  field: CheatRow['field'],
  delta: 1 | -1,
): CheatOptions => {
  const row = CHEAT_ROWS.find((entry) => entry.field === field)!;
  if (row.kind === 'switch') return { ...cheats, [field]: !cheats[field] };
  const current = cheats[field];
  if (current === null) {
    return delta > 0
      ? normalizeCheats({ ...cheats, [field]: 0 })
      : { ...cheats };
  }
  if (delta < 0 && current === 0 && row.kind === 'input')
    return normalizeCheats({ ...cheats, [field]: null });
  const next =
    (current as number) +
    delta * (row.kind === 'stepper' ? row.step! : (row.step ?? 1));
  return normalizeCheats({ ...cheats, [field]: next });
};

// Reset all: the whole settings object back to the defaults.
export const resetCheats = (): CheatOptions => ({ ...DEFAULT_CHEATS });

// Whether a parameter row shows as changed (gold, per the mockup).
export const isChangedCheat = (
  cheats: CheatOptions,
  field: CheatRow['field'],
) => cheats[field] !== DEFAULT_CHEATS[field];

// ---- Summon (HPA-972) ----

// The summonable roster: every fighter but TRAINING, in roster order.
export const summonables: readonly { id: Who; name: string; plate: string }[] =
  ROSTER.filter((entry) => entry.id !== 'training').map((entry) => ({
    id: entry.id,
    name: entry.name,
    plate: NAMEPLATES[entry.id],
  }));

// The summon grid's columns (the select sheet's own 8).
export const SUMMON_COLUMNS = 8;

// A fighter's tile on the select's sheets, or null for one the grid holds no
// cell for: its cell's origin, and whether it is the cell's second form, whose
// face is on the forms sheet (HPA-1082).
export const tileOf = (
  who: Who,
): { x: number; y: number; form: boolean } | null => {
  const index = cellOf(who);
  if (index < 0) return null;
  const [x, y] = tileOrigin(index);
  return { x, y, form: GRID[index]!.form === who };
};

// The inline style a face tile takes: its origin on the select sheet, and the
// forms sheet (the page's --form-sheet) in the face sheet's place for a second
// form.
export const tileStyle = (who: Who): string => {
  const at = tileOf(who);
  if (!at) return '';
  const style = `--x: ${at.x}; --y: ${at.y}`;
  return at.form ? `${style}; --face-sheet: var(--form-sheet)` : style;
};

// One grid step: WASD or the arrows, over `columns` — the rendered grid's
// own column count (the stylesheet holds 8 desktop, 4 at phone width).
// Rows never wrap sideways; up/down clamp at the first and last filled
// cell, the last row being partial.
export const summonStep = (
  index: number,
  count: number,
  key: string,
  columns: number = SUMMON_COLUMNS,
): number => {
  const column = index % columns;
  const by = (delta: number) => Math.min(count - 1, Math.max(0, index + delta));
  switch (key) {
    case 'w':
    case 'W':
    case 'ArrowUp':
      return by(-columns);
    case 's':
    case 'S':
    case 'ArrowDown':
      return by(columns);
    case 'a':
    case 'A':
    case 'ArrowLeft':
      return column > 0 ? index - 1 : index;
    case 'd':
    case 'D':
    case 'ArrowRight':
      return column < columns - 1 && index < count - 1 ? index + 1 : index;
    default:
      return index;
  }
};

// Tab flips between the enemies' and the 1P's side.
export const toggleSide = (side: -1 | 1): -1 | 1 => (side === 1 ? -1 : 1);
