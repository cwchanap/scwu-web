// One input pipeline for keyboard, touch and standard-mapped gamepads
// (HPA-1219). The scene owns the listeners, the polling and the clock; this
// file owns the bindings and the per-player edge history.
import type { Control, Input } from './match';

// The fields of a Gamepad the sampler reads: a real pad satisfies it, and the
// tests pass plain snapshots.
export interface PadSnapshot {
  readonly index: number;
  readonly mapping: string;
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
  // The native Gamepad.index this player's pad sits in: 0 for 1P, 1 for 2P.
  readonly slot: number;
  readonly keys: Readonly<Record<string, Control>>;
  readonly pad: readonly PadControl[];
}

// Exactly two players: 1P's keyboard, touch and Pad 1, 2P's keyboard and
// Pad 2. Indexes are never compacted or reassigned.
export const BINDINGS: readonly [Binding, Binding] = [
  { slot: 0, keys: P1_KEYS, pad: STANDARD_PAD },
  { slot: 1, keys: P2_KEYS, pad: STANDARD_PAD },
];

// Whether either player's keys bind this code, so the scene can take a
// bound key's default without a second copy of the tables.
export function boundKey(code: string): boolean {
  return BINDINGS.some(({ keys }) => Object.hasOwn(keys, code));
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
  // Start (9) toggles the Menu; View (8) follows Escape. Not gameplay bits.
  readonly start: boolean;
  readonly view: boolean;
}

const NEUTRAL_PAD: PadSample = Object.freeze({
  standard: false,
  input: Object.freeze({}),
  sources: Object.freeze([]),
  start: false,
  view: false,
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
  return {
    standard: true,
    input,
    sources,
    start: gamepad.buttons[9]?.pressed === true,
    view: gamepad.buttons[8]?.pressed === true,
  };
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
  private readonly keys: Readonly<Record<string, Control>>;
  private readonly padControls: readonly PadControl[];
  private readonly slot: number;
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
  // This slot's last sample: whether it held a standard pad, and its Start
  // and View states. System history outlives a gameplay clear, so a held
  // Start can't retrigger across a menu or pause change.
  private connected = false;
  private startDown = false;
  private viewDown = false;
  private startEdge = false;
  private viewEdge = false;

  constructor(binding: Binding) {
    this.keys = binding.keys;
    this.padControls = binding.pad;
    this.slot = binding.slot;
  }

  key(code: string, down: boolean, repeat = false) {
    const control = this.keys[code];
    if (!control) return;
    if (!down) this.release(`key:${code}`);
    // A repeat is the same press still held. After a focus loss dropped the
    // key, only a fresh keydown may re-arm it.
    else if (!repeat && !this.down.has(`key:${code}`))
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
  // reconnects) seeds what it holds as blocked, and Start/View history, so
  // not one of them reads as a press; a missing, disconnected, non-standard
  // or other slot's pad is neutral and is never promoted in.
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
      this.startDown = sample.start;
      this.viewDown = sample.view;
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
    // Gameplay state was diffed first: a Start or View edge in this same
    // sample that opens the Menu still blocks an attack held beside it.
    if (sample.start && !this.startDown) this.startEdge = true;
    if (sample.view && !this.viewDown) this.viewEdge = true;
    this.startDown = sample.start;
    this.viewDown = sample.view;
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

  // Start and View edges since the last call, which the scene dispatches
  // once per frame after sampling both pads.
  system() {
    const edges = { start: this.startEdge, view: this.viewEdge };
    this.startEdge = false;
    this.viewEdge = false;
    return edges;
  }

  private hold(source: string, control: Control) {
    if (this.blocked.has(source)) return;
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
