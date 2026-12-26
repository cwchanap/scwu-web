// One input pipeline for keyboard, touch and standard-mapped gamepads
// (HPA-1219). The scene owns the listeners, the polling and the clock; this
// file owns the bindings and the per-player edge history.
import { t } from '../i18n';
import type { Who } from './characters';
import type { Control, Input } from './matchTypes';

// The fields of a Gamepad the sampler reads: a real pad satisfies it, and the
// tests pass plain snapshots.
export interface PadSnapshot {
  readonly index: number;
  readonly mapping: string;
  // The device's own name where the browser gives one (HPA-1220); an absent
  // or empty id still reads as connected in the metadata tuple.
  readonly id?: string;
  // Real pads carry connected; test snapshots may omit it.
  readonly connected?: boolean;
  readonly buttons: readonly { readonly pressed: boolean }[];
  readonly axes: readonly number[];
}

// One control's standard-mapping sources: its buttons (the D-pad included)
// and the stick direction that presses it.
export interface PadControl {
  readonly control: Control;
  readonly buttons: readonly number[];
  // [axis, sign]: axis 0 is horizontal and 1 vertical, negative left/up.
  readonly axis?: readonly [number, -1 | 1];
}

// Authored (Linear HPA-1219): the standard Xbox layout. X/A/B/Y are the
// select screen's punch/kick/throw/hitUp palettes, LB/RB the ex/iori changes
// and RT the dash; the D-pad or the left stick moves. The stick presses at
// half deflection and releases well below it.
const STANDARD_PAD: readonly PadControl[] = [
  { control: 'left', buttons: [14], axis: [0, -1] },
  { control: 'right', buttons: [15], axis: [0, 1] },
  { control: 'jump', buttons: [12], axis: [1, -1] },
  { control: 'crouch', buttons: [13], axis: [1, 1] },
  { control: 'punch', buttons: [2] },
  { control: 'kick', buttons: [0] },
  { control: 'throw', buttons: [1] },
  { control: 'hitUp', buttons: [3] },
  { control: 'iori', buttons: [5] },
  { control: 'ex', buttons: [4] },
  { control: 'dash', buttons: [7] },
];
const STICK_PRESS = 0.5;
const STICK_RELEASE = 0.35;

// Authored (HPA-1219): 1P's keys, WASD and GHJ KFE with left Shift.
const P1_KEYS: Record<string, Control> = {
  KeyA: 'left',
  KeyD: 'right',
  KeyW: 'jump',
  KeyS: 'crouch',
  KeyG: 'punch',
  KeyH: 'kick',
  KeyJ: 'throw',
  KeyK: 'hitUp',
  KeyF: 'iori',
  KeyE: 'ex',
  ShiftLeft: 'dash',
};
// Authored (HPA-1219): 2P's keys, the arrows and punctuation with L, quote
// and right Shift.
const P2_KEYS: Record<string, Control> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'jump',
  ArrowDown: 'crouch',
  Comma: 'punch',
  Period: 'kick',
  Slash: 'throw',
  Semicolon: 'hitUp',
  KeyL: 'iori',
  Quote: 'ex',
  ShiftRight: 'dash',
};

export interface Binding {
  // The native Gamepad.index this player's pad sits in (0 for 1P, 1 for 2P
  // by default), or null when no pad is assigned (HPA-1220).
  readonly slot: number | null;
  readonly keys: Readonly<Record<string, Control>>;
  readonly pad: readonly PadControl[];
}

// ---- The rebindable configuration (HPA-1220) ----
// One serializable two-player record, derived from the single default
// table below and converted back to runtime Binding maps by toBindings.
// Keyboard identity is KeyboardEvent.code; pad buttons are the standard
// mapping's 0–7; the slot is a native Gamepad.index, never compacted.

// The eleven actions a player may bind: the four Move controls plus the
// seven attacks. Narrower than match.ts's Control (no guard/drill/supers).
export type AttackControl =
  'punch' | 'kick' | 'throw' | 'hitUp' | 'iori' | 'ex' | 'dash';
export type BindableControl =
  'left' | 'right' | 'jump' | 'crouch' | AttackControl;

export const ATTACK_CONTROLS: readonly AttackControl[] = [
  'punch',
  'kick',
  'throw',
  'hitUp',
  'iori',
  'ex',
  'dash',
];
export const BINDABLE_CONTROLS: readonly BindableControl[] = [
  'left',
  'right',
  'jump',
  'crouch',
  ...ATTACK_CONTROLS,
];
export const MOVE_CONTROLS: readonly BindableControl[] = [
  'left',
  'right',
  'jump',
  'crouch',
];

// One player's bindings: a native pad slot (or None), one keyboard code per
// bindable action, one standard button per attack. Null leaves it unbound.
export interface PlayerControls {
  slot: 0 | 1 | null;
  keys: Record<BindableControl, string | null>;
  buttons: Record<AttackControl, number | null>;
}
export type Controls = readonly [PlayerControls, PlayerControls];

// Codes that can never drive gameplay: system/Menu keys, the clear keys
// (Backspace/Delete clear a binding rather than bind), the bare
// Ctrl/Alt/Meta modifiers, Unidentified (no physical key identified) and
// __proto__ (which toBindings would silently drop). ShiftLeft/Right stay legal.
export const RESERVED_KEYS: ReadonlySet<string> = new Set([
  'Escape',
  'Enter',
  'Tab',
  'KeyP',
  'KeyR',
  'Backquote',
  'Backspace',
  'Delete',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'Unidentified',
  '__proto__',
]);

// Exactly two players; by default 1P's keyboard, touch and Pad 1, 2P's
// keyboard and Pad 2. Each player's slot is reassignable in Menu →
// Controls, but indexes are never compacted. This single table is the
// source of the default Controls; toBindings(defaultControls()) is it. A
// lone pad plays solo only through the player it is assigned to (the two
// players' words OR outside a joined VS); an unassigned pad drives nobody.
export const DEFAULT_BINDINGS: readonly [Binding, Binding] = [
  { slot: 0, keys: P1_KEYS, pad: STANDARD_PAD },
  { slot: 1, keys: P2_KEYS, pad: STANDARD_PAD },
];

// A fresh action-keyed copy of the defaults, derived from
// DEFAULT_BINDINGS: inverting its code→control keys, reading each attack's
// standard button off its pad list.
export function defaultControls(): Controls {
  const from = (binding: Binding): PlayerControls => {
    const keys = {} as Record<BindableControl, string | null>;
    for (const [code, control] of Object.entries(binding.keys))
      keys[control as BindableControl] = code;
    const buttons = {} as Record<AttackControl, number | null>;
    for (const action of ATTACK_CONTROLS)
      buttons[action] =
        binding.pad.find((entry) => entry.control === action)?.buttons[0] ??
        null;
    return { slot: binding.slot as 0 | 1, keys, buttons };
  };
  return [from(DEFAULT_BINDINGS[0]), from(DEFAULT_BINDINGS[1])];
}

const clonePlayer = (player: PlayerControls): PlayerControls => ({
  slot: player.slot,
  keys: { ...player.keys },
  buttons: { ...player.buttons },
});
const cloneControls = (config: Controls): Controls => [
  clonePlayer(config[0]),
  clonePlayer(config[1]),
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const exactKeys = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));

// Whether a value is a complete, conflict-free configuration: exactly two
// players, the eleven actions and seven buttons, one owner per keyboard
// code across both players, one owner per pad button within a player, and
// exclusive slots. Explicit nulls are valid unbound entries.
export function validControls(value: unknown): value is Controls {
  if (!Array.isArray(value) || value.length !== 2) return false;
  const keyOwners = new Set<string>();
  const slots = new Set<number>();
  for (const player of value as unknown[]) {
    if (!isRecord(player) || !exactKeys(player, ['slot', 'keys', 'buttons']))
      return false;
    const { slot, keys, buttons } = player;
    if (slot !== null && slot !== 0 && slot !== 1) return false;
    if (slot !== null) {
      if (slots.has(slot)) return false;
      slots.add(slot);
    }
    if (!isRecord(keys) || !exactKeys(keys, BINDABLE_CONTROLS)) return false;
    for (const code of Object.values(keys)) {
      if (code !== null && (typeof code !== 'string' || code === ''))
        return false;
      if (typeof code === 'string') {
        if (RESERVED_KEYS.has(code) || keyOwners.has(code)) return false;
        keyOwners.add(code);
      }
    }
    if (!isRecord(buttons) || !exactKeys(buttons, ATTACK_CONTROLS))
      return false;
    const buttonsSeen = new Set<number>();
    for (const button of Object.values(buttons)) {
      if (button === null) continue;
      if (
        typeof button !== 'number' ||
        !Number.isInteger(button) ||
        button < 0 ||
        button > 7 ||
        buttonsSeen.has(button)
      )
        return false;
      buttonsSeen.add(button);
    }
  }
  return true;
}

// Fixed movement pad entries, from the one standard table.
const MOVEMENT_PAD: readonly PadControl[] = STANDARD_PAD.filter((entry) =>
  MOVE_CONTROLS.includes(entry.control as BindableControl),
);

// The runtime bindings for a configuration: bound codes only, the fixed
// movement entries, one pad entry per bound attack, nullable slot.
export function toBindings(controls: Controls): readonly [Binding, Binding] {
  const from = (player: PlayerControls): Binding => {
    const keys: Record<string, Control> = {};
    for (const action of BINDABLE_CONTROLS) {
      const code = player.keys[action];
      if (code !== null && code !== undefined) keys[code] = action;
    }
    const pad: PadControl[] = [...MOVEMENT_PAD];
    for (const action of ATTACK_CONTROLS) {
      const button = player.buttons[action];
      if (button !== null && button !== undefined)
        pad.push({ control: action, buttons: [button] });
    }
    return { slot: player.slot, keys, pad };
  };
  return [from(controls[0]), from(controls[1])];
}

// What assign may change: a keyboard action, a controller attack, or the
// pad slot. Null clears.
export type AssignTarget =
  | { device: 'keyboard'; action: BindableControl }
  | { device: 'pad'; action: AttackControl }
  | { device: 'slot' };

export type AssignError =
  | 'invalid-action'
  | 'invalid-key'
  | 'reserved-key'
  | 'invalid-button'
  | 'invalid-slot';

// An action another assignment cleared: who lost it, what it was bound
// through, and the value it held.
export type Displacement =
  | {
      player: 0 | 1;
      target: { device: 'keyboard'; action: BindableControl };
      value: string;
    }
  | {
      player: 0 | 1;
      target: { device: 'pad'; action: AttackControl };
      value: number;
    }
  | { player: 0 | 1; target: { device: 'slot' }; value: 0 | 1 };

export interface AssignResult {
  // The resulting configuration: a fresh value on a change, the input
  // itself on a no-op or a refusal. The input is never mutated.
  config: Controls;
  displaced?: Displacement[];
  error?: AssignError;
}

const PLAYERS = [0, 1] as const;

// The one ownership rule, applied purely. A keyboard code has one owner
// across both players (rebinding moves it and unbinds its old action); a
// pad button conflicts only within its player; a slot is owned by at most
// one player, and taking it sets the other to None.
export function assign(
  config: Controls,
  player: 0 | 1,
  target: { device: 'keyboard'; action: BindableControl },
  value: string | null,
): AssignResult;
export function assign(
  config: Controls,
  player: 0 | 1,
  target: { device: 'pad'; action: AttackControl },
  value: number | null,
): AssignResult;
export function assign(
  config: Controls,
  player: 0 | 1,
  target: { device: 'slot' },
  value: 0 | 1 | null,
): AssignResult;
export function assign(
  config: Controls,
  player: 0 | 1,
  target: AssignTarget,
  value: string | number | null,
): AssignResult {
  const refused = (error: AssignError): AssignResult => ({ config, error });
  if (target.device === 'keyboard') {
    const { action } = target;
    if (!BINDABLE_CONTROLS.includes(action)) return refused('invalid-action');
    if (value !== null && (typeof value !== 'string' || value === ''))
      return refused('invalid-key');
    if (typeof value === 'string' && RESERVED_KEYS.has(value))
      return refused('reserved-key');
    if (config[player].keys[action] === value) return { config };
    const next = cloneControls(config) as [PlayerControls, PlayerControls];
    const displaced: Displacement[] = [];
    if (value !== null)
      for (const owner of PLAYERS)
        for (const held of BINDABLE_CONTROLS)
          if (
            !(owner === player && held === action) &&
            next[owner].keys[held] === value
          ) {
            next[owner].keys[held] = null;
            displaced.push({
              player: owner,
              target: { device: 'keyboard', action: held },
              value,
            });
          }
    next[player].keys[action] = value;
    return displaced.length ? { config: next, displaced } : { config: next };
  }
  if (target.device === 'pad') {
    const { action } = target;
    if (!ATTACK_CONTROLS.includes(action)) return refused('invalid-action');
    if (
      value !== null &&
      (typeof value !== 'number' ||
        !Number.isInteger(value) ||
        value < 0 ||
        value > 7)
    )
      return refused('invalid-button');
    if (config[player].buttons[action] === value) return { config };
    const next = cloneControls(config) as [PlayerControls, PlayerControls];
    const displaced: Displacement[] = [];
    if (value !== null)
      for (const held of ATTACK_CONTROLS)
        if (held !== action && next[player].buttons[held] === value) {
          next[player].buttons[held] = null;
          displaced.push({
            player,
            target: { device: 'pad', action: held },
            value,
          });
        }
    next[player].buttons[action] = value;
    return displaced.length ? { config: next, displaced } : { config: next };
  }
  if (target.device === 'slot') {
    if (value !== null && value !== 0 && value !== 1)
      return refused('invalid-slot');
    if (config[player].slot === value) return { config };
    const next = cloneControls(config) as [PlayerControls, PlayerControls];
    const displaced: Displacement[] = [];
    if (value !== null)
      for (const owner of PLAYERS)
        if (owner !== player && next[owner].slot === value) {
          next[owner].slot = null;
          displaced.push({ player: owner, target: { device: 'slot' }, value });
        }
    next[player].slot = value;
    return displaced.length ? { config: next, displaced } : { config: next };
  }
  return refused('invalid-action');
}

// Reset one player to their defaults through assign itself, so the
// ownership rules apply once. Only displacements on the other player are
// reported; the reset player's own transient swaps are not conflicts.
export function resetControls(
  config: Controls,
  player: 0 | 1,
): { config: Controls; displaced: Displacement[] } {
  const defaults = defaultControls()[player];
  let current = config;
  const displaced: Displacement[] = [];
  const apply = (result: AssignResult) => {
    current = result.config;
    for (const entry of result.displaced ?? [])
      if (entry.player !== player) displaced.push(entry);
  };
  for (const action of BINDABLE_CONTROLS)
    apply(
      assign(
        current,
        player,
        { device: 'keyboard', action },
        defaults.keys[action],
      ),
    );
  for (const action of ATTACK_CONTROLS)
    apply(
      assign(
        current,
        player,
        { device: 'pad', action },
        defaults.buttons[action],
      ),
    );
  apply(assign(current, player, { device: 'slot' }, defaults.slot));
  return { config: current, displaced };
}

// Whether one row differs from that player's defaults (the gold changed
// rows in the Controls tab).
export function isChangedControl(
  config: Controls,
  player: 0 | 1,
  target: AssignTarget,
): boolean {
  const defaults = defaultControls()[player];
  const current = config[player];
  switch (target.device) {
    case 'keyboard':
      return current.keys[target.action] !== defaults.keys[target.action];
    case 'pad':
      return current.buttons[target.action] !== defaults.buttons[target.action];
    case 'slot':
      return current.slot !== defaults.slot;
  }
}

// Spoken/cap labels for a physical code or standard button, shared by the
// keycaps and the arena description. Unbound reads plainly as such.
const KEY_LABELS: Record<string, string> = {
  ArrowLeft: 'Left Arrow',
  ArrowRight: 'Right Arrow',
  ArrowUp: 'Up Arrow',
  ArrowDown: 'Down Arrow',
  ShiftLeft: 'Left Shift',
  ShiftRight: 'Right Shift',
  ControlLeft: 'Left Control',
  ControlRight: 'Right Control',
  AltLeft: 'Left Alt',
  AltRight: 'Right Alt',
  MetaLeft: 'Left Meta',
  MetaRight: 'Right Meta',
  Comma: 'Comma',
  Period: 'Period',
  Semicolon: 'Semicolon',
  Slash: 'Slash',
  Quote: 'Quote',
  Backquote: 'Backquote',
  BracketLeft: 'Left Bracket',
  BracketRight: 'Right Bracket',
  Backslash: 'Backslash',
  Minus: 'Minus',
  Equal: 'Equal',
  Space: 'Space',
  CapsLock: 'Caps Lock',
  Escape: 'Escape',
  Enter: 'Enter',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
};
export function keyLabel(code: string | null): string {
  if (code === null) return 'unbound';
  const known = KEY_LABELS[code];
  if (known) return known;
  if (/^Key.$/.test(code)) return code.slice(3);
  if (/^Digit.$/.test(code)) return code.slice(5);
  return code.replace(/([a-z])([A-Z])/g, '$1 $2');
}
const BUTTON_LABELS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT'] as const;
export function buttonLabel(button: number | null): string {
  if (button === null) return 'unbound';
  return BUTTON_LABELS[button] ?? 'unbound';
}

// A key as a short cap: the sign it types where the label spells one out.
const SIGNS: Record<string, string> = {
  Comma: ',',
  Period: '.',
  Semicolon: ';',
  Slash: '/',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Minus: '-',
  Equal: '=',
};
// What a player flips a two-form cell with (the EX action, HPA-1082), as the
// select's chip caps it: the key, and the pad button; null where unbound.
export function exCaps(binding: Binding) {
  const code = Object.keys(binding.keys).find((k) => binding.keys[k] === 'ex');
  // The mapping outlives its pad: a player with none assigned keeps it.
  const button =
    binding.slot === null
      ? undefined
      : binding.pad.find((entry) => entry.control === 'ex')?.buttons[0];
  return {
    key: code ? (SIGNS[code] ?? keyLabel(code)) : null,
    pad: button === undefined ? null : buttonLabel(button),
  };
}

// The arena's accessible description from the live keyboard bindings (the
// pad and touch wording stays out, as before), in the current language.
// Defaults keep the App's original phrasing; a remapped or unbound action
// reads as its new key (key names stay English, like the key caps).
export function arenaControlsLabel(
  controls: Controls,
  versus: boolean,
  fighters?: readonly [Who, Who],
): string {
  // Solo play merges both players' keys (mergeInput), so a cleared 1P key
  // still plays through 2P's: describe that key rather than "unbound".
  // Versus keeps the seats separate.
  const describe = (seat: 0 | 1) => {
    const player = controls[seat];
    const fallback = versus ? null : controls[1];
    const key = (action: BindableControl) => {
      const code = player.keys[action] ?? fallback?.keys[action] ?? null;
      return code === null ? t('arena.unbound') : keyLabel(code);
    };
    const message =
      fighters?.[seat] === 'fivetimes'
        ? 'arena.fivetimes'
        : seat === 1
          ? 'arena.keysLast'
          : 'arena.keys';
    return t(message, {
      left: key('left'),
      right: key('right'),
      jump: key('jump'),
      crouch: key('crouch'),
      punch: key('punch'),
      kick: key('kick'),
      hitUp: key('hitUp'),
      iori: key('iori'),
      dash: key('dash'),
      throw: key('throw'),
      ex: key('ex'),
    });
  };
  const first = t('arena.solo', {
    keys: describe(0),
  });
  return versus
    ? t('arena.versus', {
        solo: first,
        keys: describe(1),
      })
    : first;
}

// Where the one complete configuration value persists, device-local only.
export const CONTROLS_KEY = 'scwu.controls';

// Reads the saved configuration through an injected storage read (the
// loadCheats pattern): missing, malformed, invalid or a throwing read all
// yield fresh defaults. Nothing is written here.
export const loadControls = (
  read: (key: string) => string | null,
): Controls => {
  try {
    const raw = read(CONTROLS_KEY);
    if (raw === null) return defaultControls();
    const parsed: unknown = JSON.parse(raw);
    return validControls(parsed) ? cloneControls(parsed) : defaultControls();
  } catch {
    return defaultControls();
  }
};

// Saves the whole configuration. A failed write is swallowed: the setting
// stays usable for this visit, just not restored on a reload.
export const saveControls = (
  write: (key: string, value: string) => void,
  controls: Controls,
) => {
  try {
    write(CONTROLS_KEY, JSON.stringify(controls));
  } catch {
    // Nothing more can be done without storage.
  }
};

// Whether any of the given bindings' keys bind this code, so the scene can
// take a bound key's default without a second copy of the tables. The
// defaults stand in until the scene holds live bindings.
export function boundKey(
  code: string,
  bindings: readonly Binding[] = DEFAULT_BINDINGS,
): boolean {
  return bindings.some(({ keys }) => Object.hasOwn(keys, code));
}

export interface PadSample {
  // Whether the snapshot is a standard-mapped pad this table can read; any
  // other mapping is neutral rather than an invented raw layout.
  readonly standard: boolean;
  // The controls it presses, the D-pad and stick ORed.
  readonly input: Input;
  // Each pressed button or stick direction as its own source (`b2`, `a0-`),
  // so a stream can tell one release from a control another source holds.
  readonly sources: readonly (readonly [string, Control])[];
}

const NEUTRAL_PAD: PadSample = Object.freeze({
  standard: false,
  input: Object.freeze({}),
  sources: Object.freeze([]),
});

// A pure read of one pad snapshot: no history, no side effects.
export function samplePad(
  gamepad: PadSnapshot | null,
  pad: readonly PadControl[] = STANDARD_PAD,
): PadSample {
  if (!gamepad || gamepad.connected === false || gamepad.mapping !== 'standard')
    return NEUTRAL_PAD;
  const sources: [string, Control][] = [];
  for (const { control, buttons, axis } of pad) {
    for (const button of buttons)
      if (gamepad.buttons[button]?.pressed === true)
        sources.push([`b${button}`, control]);
    if (axis) {
      const [index, sign] = axis;
      if ((gamepad.axes[index] ?? 0) * sign >= STICK_PRESS)
        sources.push([`a${index}${sign > 0 ? '+' : '-'}`, control]);
    }
  }
  const input: Input = {};
  for (const [, control] of sources) input[control] = true;
  return { standard: true, input, sources };
}

// ---- Raw pad edges (HPA-1220) ----
// One tracker owns every physical pad edge for the native slots 0–1,
// independent of which player (if any) a slot is assigned to: rising edges
// of every button (Start/View and the D-pad included) and merged direction
// edges (D-pad OR stick, the stick with the usual press/release hysteresis),
// so navigation sees one direction edge where a D-pad meets a held stick.
// Held levels seed silently on (re)connect. The caller samples once per
// poll and shares the same snapshots with the gameplay streams.
export type PadDirection = 'left' | 'right' | 'up' | 'down';
export type RawPadEdge =
  | { slot: 0 | 1; kind: 'button'; button: number }
  | { slot: 0 | 1; kind: 'direction'; direction: PadDirection };

const DIRECTION_SOURCES: readonly {
  direction: PadDirection;
  button: number;
  axis: readonly [number, number];
}[] = [
  { direction: 'left', button: 14, axis: [0, -1] },
  { direction: 'right', button: 15, axis: [0, 1] },
  { direction: 'up', button: 12, axis: [1, -1] },
  { direction: 'down', button: 13, axis: [1, 1] },
];

interface PadSlotState {
  standard: boolean;
  buttons: Set<number>;
  stick: Set<PadDirection>;
  directions: Set<PadDirection>;
}
const freshSlot = (): PadSlotState => ({
  standard: false,
  buttons: new Set(),
  stick: new Set(),
  directions: new Set(),
});

export class RawPadTracker {
  private readonly slots: [PadSlotState, PadSlotState] = [
    freshSlot(),
    freshSlot(),
  ];
  private queued: RawPadEdge[] = [];
  // The last sampled metadata: a standard pad's id (empty when the browser
  // names none), null for a disconnected or non-standard slot.
  private idsTuple: [string | null, string | null] = [null, null];

  get ids(): readonly [string | null, string | null] {
    return [...this.idsTuple] as [string | null, string | null];
  }

  // The stick directions a slot's tracker currently holds, its press/release
  // hysteresis included. Kept per physical slot, independent of assignment,
  // so a slot transfer can seed the receiving stream from it.
  heldStick(slot: 0 | 1): readonly PadDirection[] {
    return [...this.slots[slot].stick];
  }

  sample(snapshots: readonly (PadSnapshot | null | undefined)[]) {
    for (const slot of [0, 1] as const) this.sampleSlot(slot, snapshots[slot]);
  }

  // The edges queued since the last take, in slot order (buttons ascending,
  // then directions in their fixed order).
  takeEdges(): RawPadEdge[] {
    const edges = this.queued;
    this.queued = [];
    return edges;
  }

  // Drop queued edges, retaining held levels: a modal boundary (HPA-1220).
  discardEdges() {
    this.queued = [];
  }

  private sampleSlot(slot: 0 | 1, gamepad: PadSnapshot | null | undefined) {
    const state = this.slots[slot];
    const present =
      gamepad &&
      gamepad.index === slot &&
      gamepad.connected !== false &&
      gamepad.mapping === 'standard'
        ? gamepad
        : null;
    if (!present) {
      state.standard = false;
      state.buttons.clear();
      state.stick.clear();
      state.directions.clear();
      this.idsTuple[slot] = null;
      // A disconnected pad's queued edges must not dispatch after it: they
      // were sampled while connected and can no longer be trusted.
      this.queued = this.queued.filter((edge) => edge.slot !== slot);
      return;
    }
    const id = present.id ?? '';
    if (state.standard && this.idsTuple[slot] !== id) {
      // Same native index, new device (the API reuses indexes): reseed the
      // held levels and queue nothing, so an already-held button on the
      // replacement cannot read as a fresh press. The old device's queued
      // edges go too: a boundary sample may have queued one no poll has
      // dispatched yet, and it must not act for the replacement.
      this.queued = this.queued.filter((edge) => edge.slot !== slot);
      state.buttons = new Set(
        present.buttons.flatMap((button, index) =>
          button?.pressed === true ? [index] : [],
        ),
      );
      state.stick.clear();
      state.directions.clear();
      const reseedStick = (direction: PadDirection): boolean => {
        const source = DIRECTION_SOURCES.find(
          (entry) => entry.direction === direction,
        )!;
        const [index, sign] = source.axis;
        return (present.axes[index] ?? 0) * sign >= STICK_PRESS;
      };
      for (const { direction, button } of DIRECTION_SOURCES) {
        if (reseedStick(direction)) state.stick.add(direction);
        if (state.stick.has(direction) || state.buttons.has(button))
          state.directions.add(direction);
      }
      this.idsTuple[slot] = id;
      return;
    }
    this.idsTuple[slot] = id;
    const pressed = new Set<number>();
    present.buttons.forEach((button, index) => {
      if (button?.pressed === true) pressed.add(index);
    });
    const stickDown = (
      direction: PadDirection,
      axis: readonly [number, number],
    ): boolean => {
      const [index, sign] = axis;
      const amount = (present.axes[index] ?? 0) * sign;
      return (
        amount >= (state.stick.has(direction) ? STICK_RELEASE : STICK_PRESS)
      );
    };
    if (!state.standard) {
      // (Re)connect seeds the held levels: not one reads as a press.
      state.standard = true;
      state.buttons = pressed;
      state.stick.clear();
      state.directions.clear();
      for (const { direction, button, axis } of DIRECTION_SOURCES) {
        if (stickDown(direction, axis)) state.stick.add(direction);
        if (state.stick.has(direction) || pressed.has(button))
          state.directions.add(direction);
      }
      return;
    }
    for (const button of [...pressed].sort((a, b) => a - b))
      if (!state.buttons.has(button))
        this.queued.push({ slot, kind: 'button', button });
    state.buttons = pressed;
    for (const { direction, button, axis } of DIRECTION_SOURCES) {
      if (stickDown(direction, axis)) state.stick.add(direction);
      else state.stick.delete(direction);
      const down = state.stick.has(direction) || pressed.has(button);
      if (down && !state.directions.has(direction))
        this.queued.push({ slot, kind: 'direction', direction });
      if (down) state.directions.add(direction);
      else state.directions.delete(direction);
    }
  }
}

// Solo play's word: the OR of each player's positives. A missing or false bit
// never overrides a true one, and `command` (the CPU's entry) is not copied.
export function mergeInput(p1: Input, p2: Input): Input {
  const merged: Input = {};
  for (const word of [p1, p2])
    for (const [control, down] of Object.entries(word))
      if (down === true) merged[control as Control] = true;
  return merged;
}

// One player's physical sources and their counted presses, keyed by source.
// Each player ORs its keyboard, touch and pad sources before the edge, so an
// action already held by one source cannot be pressed again by another.
export class InputStream {
  private keys: Readonly<Record<string, Control>>;
  private padControls: readonly PadControl[];
  private slot: number | null;
  // Sources down now, and the control each holds: `key:<code>`,
  // `touch:<control>`, `pad:b<button>` and `pad:a<axis><sign>`.
  private down = new Map<string, Control>();
  // Sources a clear found still held: they read low and press nothing until
  // released, so a pause or a lost focus cannot resume an action by itself.
  private blocked = new Set<string>();
  // The presses not yet consumed by a tick, counted: each earns its own
  // rising edge on the word, a low tick apart, so taps a stall queues
  // together can't merge into one hold (0x414770's fresh presses).
  private queued = new Map<Control, number>();
  // The word the last tick read, which a queued press needs low first.
  private last = new Set<Control>();
  // This slot's last sample: whether it held a standard pad. A (re)connect
  // seeds its held sources blocked, so none reads as a press. (Start/View
  // history lives in RawPadTracker now, HPA-1220.)
  private connected = false;
  // Whether this player's last press came from a pad, so a prompt names the
  // pad's button over the key.
  onPad = false;
  // When it was, in presses counted over every stream: 0 before the first.
  pressedAt = 0;
  private static presses = 0;

  constructor(binding: Binding) {
    this.keys = binding.keys;
    this.padControls = binding.pad;
    this.slot = binding.slot;
  }

  // Live rebinding (HPA-1220): swap the binding in place so held and blocked
  // sources — including a stick lingering in its release hysteresis — stay
  // blocked until released, instead of a fresh stream re-arming them. A
  // slot change is a different physical pad, though: the old pad's sources
  // drop and the connection is forgotten, so the next sample of the new
  // slot seeds what it holds (blocked) instead of pressing it, and no
  // old-slot stick hysteresis carries over.
  rebind(binding: Binding) {
    if (binding.slot !== this.slot) {
      this.connected = false;
      for (const source of [...this.down.keys()])
        if (source.startsWith('pad:')) this.down.delete(source);
      for (const source of [...this.blocked])
        if (source.startsWith('pad:')) this.blocked.delete(source);
    }
    this.keys = binding.keys;
    this.padControls = binding.pad;
    this.slot = binding.slot;
  }

  // Seed held stick directions (the raw tracker's per-slot state) as
  // blocked: a slot transfer hands this stream a stick still inside its
  // release band, which at the press threshold would otherwise read as a
  // fresh press when it settles back to the press point.
  seedStick(directions: readonly PadDirection[]) {
    for (const { direction, axis } of DIRECTION_SOURCES) {
      if (!directions.includes(direction)) continue;
      const [index, sign] = axis;
      this.blocked.add(`pad:a${index}${sign > 0 ? '+' : '-'}`);
    }
  }

  key(code: string, down: boolean, repeat = false) {
    // A release always clears the source, even when a live rebind removed
    // its binding: otherwise the held/blocked entry strands and swallows
    // the next fresh press once the key is bound again.
    if (!down) return this.release(`key:${code}`);
    const control = this.keys[code];
    if (!control) return;
    // A repeat is the same press still held. After a focus loss dropped the
    // key, only a fresh keydown may re-arm it.
    if (!repeat && !this.down.has(`key:${code}`))
      this.hold(`key:${code}`, control);
  }

  touch(control: Control, down: boolean) {
    if (!down) return this.release(`touch:${control}`);
    if (this.down.has(`touch:${control}`)) return;
    this.hold(`touch:${control}`, control);
  }

  // A fixed keyboard command's one-shot press (Enter on the mode select),
  // queued like a physical tap with no source of its own to release.
  press(control: Control) {
    this.queued.set(control, (this.queued.get(control) ?? 0) + 1);
  }

  // One frame's poll of this player's pad slot. A slot that appears (or
  // reconnects) seeds what it holds as blocked, so not one reads as a press;
  // a missing, disconnected, non-standard or other slot's pad is neutral and
  // is never promoted in.
  pad(gamepad: PadSnapshot | null) {
    const sample =
      gamepad && gamepad.index === this.slot
        ? this.sample(gamepad)
        : NEUTRAL_PAD;
    if (sample.standard !== this.connected) {
      this.connected = sample.standard;
      for (const source of [...this.down.keys()])
        if (source.startsWith('pad:')) this.release(source);
      for (const source of [...this.blocked])
        if (source.startsWith('pad:')) this.blocked.delete(source);
      if (sample.standard)
        for (const [source] of sample.sources)
          this.blocked.add(`pad:${source}`);
      return;
    }
    if (!sample.standard) return;
    const active = new Set(sample.sources.map(([source]) => `pad:${source}`));
    // Register the sample's sources before dropping the ones it no longer
    // has: a stick-to-D-pad handoff is the same held control, not a release
    // and a fresh press.
    for (const [source, control] of sample.sources) {
      const id = `pad:${source}`;
      if (!this.down.has(id)) this.hold(id, control);
    }
    for (const source of [...this.down.keys()])
      if (source.startsWith('pad:') && !active.has(source))
        this.release(source);
    for (const source of [...this.blocked])
      if (source.startsWith('pad:') && !active.has(source))
        this.blocked.delete(source);
  }

  // The tick's word, consumed once per 10 ms tick: the sources held plus the
  // queued presses, each waiting for a tick with its bit low.
  read(): Input {
    const controls = new Set<Control>(this.down.values());
    for (const [control, count] of [...this.queued]) {
      if (controls.has(control)) {
        // Already held this tick: the press is spent, not queued again.
        if (count > 1) this.queued.set(control, count - 1);
        else this.queued.delete(control);
        continue;
      }
      if (this.last.has(control)) continue;
      controls.add(control);
      if (count > 1) this.queued.set(control, count - 1);
      else this.queued.delete(control);
    }
    this.last = controls;
    return Object.fromEntries(
      [...controls].map((control) => [control, true]),
    ) as Input;
  }

  // A modal, pause or screen boundary: queued presses and the last word go,
  // and everything still held is blocked until released. A focus loss drops
  // keyboard and touch outright instead (`dropKeys`), since their releases
  // can be lost outside the window; pads are polled, so they stay blocked.
  clear({ dropKeys = false }: { dropKeys?: boolean } = {}) {
    this.queued.clear();
    this.last.clear();
    for (const source of [...this.down.keys()]) {
      this.down.delete(source);
      if (!dropKeys || source.startsWith('pad:')) this.blocked.add(source);
    }
    if (dropKeys)
      for (const source of [...this.blocked])
        if (!source.startsWith('pad:')) this.blocked.delete(source);
  }

  // The pure sampler reads a stick at its press point. The stream then keeps
  // each stick direction down until it is clearly lower, so a stick hovering
  // at the press point cannot flicker into a double tap.
  private sample(gamepad: PadSnapshot): PadSample {
    const sample = samplePad(gamepad, this.padControls);
    if (!sample.standard) return sample;
    const sources = sample.sources.filter(
      ([source]) => !source.startsWith('a'),
    );
    for (const { control, axis } of this.padControls) {
      if (!axis) continue;
      const [index, sign] = axis;
      const source = `a${index}${sign > 0 ? '+' : '-'}`;
      const id = `pad:${source}`;
      const amount = (gamepad.axes[index] ?? 0) * sign;
      const down = this.down.has(id) || this.blocked.has(id);
      if (amount >= (down ? STICK_RELEASE : STICK_PRESS))
        sources.push([source, control]);
    }
    const input: Input = {};
    for (const [, control] of sources) input[control] = true;
    return { ...sample, input, sources };
  }

  private hold(source: string, control: Control) {
    if (this.blocked.has(source)) return;
    this.onPad = source.startsWith('pad:');
    this.pressedAt = ++InputStream.presses;
    this.down.set(source, control);
    if (!this.held(control, source))
      this.queued.set(control, (this.queued.get(control) ?? 0) + 1);
  }
  private release(source: string) {
    this.down.delete(source);
    this.blocked.delete(source);
  }
  // Whether a source other than `except` already holds the control.
  private held(control: Control, except?: string) {
    for (const [source, held] of this.down)
      if (held === control && source !== except) return true;
    return false;
  }
}
