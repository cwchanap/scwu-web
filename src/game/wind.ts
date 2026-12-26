// The wind's types, numbers and Menu order (authored, HPA-1050). The Menu
// (src/menu.ts) and the separate profile.html entry read it, so it must
// import nothing at runtime — the fighter data stays out of both. The rule
// over the match's state lives in rules/wind.ts.

export type WindSetting = 'off' | 'right' | 'left' | 'galeRight' | 'galeLeft';

// The match's wind: where it blows (−1 left, 0 off, 1 right) and whether it
// is a gale. It belongs to the match, not a fighter, so it keeps its
// direction when the fighters change sides.
export interface Wind {
  dir: -1 | 0 | 1;
  gale: boolean;
  // BE STILL silences movement until the last cast ends.
  resume?: -1 | 1;
}

export const WIND_OFF: Wind = { dir: 0, gale: false };

// The one table of starting numbers (canvas px, one 10 ms tick), all tuned
// after play; the Menu's description line reads them from here. The gale
// doubles walk, drift and shot.
export const WIND = {
  // A plain walk or dash gains ±this share of its own step this tick.
  walk: 0.2,
  // A body in free flight drifts this far downwind each tick.
  drift: 0.6,
  // The share of a shot's speed the wind adds sideways.
  shot: 0.5,
  // How far a gale's upwind shot flies at ×0.5 before it stalls (px).
  stall: 150,
  // A stalled shot's fall grows by this much each tick (px/tick²).
  fall: 0.24,
};

// The Menu's order.
export const WIND_SETTINGS: readonly WindSetting[] = [
  'off',
  'right',
  'left',
  'galeRight',
  'galeLeft',
];
