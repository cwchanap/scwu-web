import { describe, expect, it } from 'vitest';
import { setLanguage } from '../i18n';
import type { Control } from './matchTypes';
import {
  arenaControlsLabel,
  assign,
  ATTACK_CONTROLS,
  BINDABLE_CONTROLS,
  boundKey,
  buttonLabel,
  CONTROLS_KEY,
  DEFAULT_BINDINGS,
  exCaps,
  defaultControls,
  InputStream,
  isChangedControl,
  keyLabel,
  loadControls,
  mergeInput,
  RawPadTracker,
  resetControls,
  RESERVED_KEYS,
  samplePad,
  saveControls,
  toBindings,
  validControls,
} from './input';
import type { Controls } from './input';

// A standard-mapping pad snapshot: the pressed button indexes and the two
// stick axes, every other button present and released.
const pad = (
  pressed: number[] = [],
  [x, y]: [number, number] = [0, 0],
  mapping = 'standard',
  index = 0,
  id?: string,
) => ({
  index,
  mapping,
  ...(id !== undefined ? { id } : {}),
  buttons: Array.from({ length: 17 }, (_, button) => ({
    pressed: pressed.includes(button),
  })),
  axes: [x, y],
});

const stream = (player: 0 | 1 = 0) => new InputStream(DEFAULT_BINDINGS[player]);

describe('DEFAULT_BINDINGS', () => {
  it('binds the players’ eleven keys and eleven standard-pad controls', () => {
    expect(DEFAULT_BINDINGS[0].slot).toBe(0);
    expect(DEFAULT_BINDINGS[1].slot).toBe(1);
    expect(DEFAULT_BINDINGS[0].keys).toEqual({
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
    });
    expect(DEFAULT_BINDINGS[1].keys).toEqual({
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
    });
    expect(Object.keys(DEFAULT_BINDINGS[0].keys)).toHaveLength(11);
    expect(Object.keys(DEFAULT_BINDINGS[1].keys)).toHaveLength(11);
    expect(DEFAULT_BINDINGS[0].pad.map(({ control }) => control)).toEqual([
      'left',
      'right',
      'jump',
      'crouch',
      'punch',
      'kick',
      'throw',
      'hitUp',
      'iori',
      'ex',
      'dash',
    ]);
  });
});

describe('samplePad', () => {
  it('maps every standard button to its own control', () => {
    const expected: [number, Control][] = [
      [0, 'kick'],
      [1, 'throw'],
      [2, 'punch'],
      [3, 'hitUp'],
      [4, 'ex'],
      [5, 'iori'],
      [7, 'dash'],
      [12, 'jump'],
      [13, 'crouch'],
      [14, 'left'],
      [15, 'right'],
    ];
    for (const [button, control] of expected)
      expect(samplePad(pad([button])).input, `button ${button}`).toEqual({
        [control]: true,
      });
    // Buttons the table doesn't name stay neutral.
    expect(samplePad(pad([6, 10, 11, 16])).input).toEqual({});
  });

  it('reads the D-pad or half the stick’s deflection', () => {
    for (const [x, control] of [
      [-1, 'left'],
      [-0.5, 'left'],
      [1, 'right'],
      [0.5, 'right'],
    ] as const)
      expect(samplePad(pad([], [x, 0])).input).toEqual({ [control]: true });
    for (const [y, control] of [
      [-1, 'jump'],
      [-0.5, 'jump'],
      [1, 'crouch'],
      [0.5, 'crouch'],
    ] as const)
      expect(samplePad(pad([], [0, y])).input).toEqual({ [control]: true });
    // Below half deflection the stick reads neutral.
    for (const value of [-0.49, 0.49])
      expect(samplePad(pad([], [value, value])).input).toEqual({});
    // D-pad and stick are ORed: each still reads while the other is held.
    expect(samplePad(pad([14], [0.75, 0])).input).toEqual({
      left: true,
      right: true,
    });
    expect(samplePad(pad([], [0.75, -0.75])).input).toEqual({
      right: true,
      jump: true,
    });
  });

  it('stays neutral without a standard-mapped pad', () => {
    expect(samplePad(null)).toEqual({
      standard: false,
      input: {},
      sources: [],
    });
    const compat = samplePad(pad([2], [0, 0], ''));
    expect(compat.standard).toBe(false);
    expect(compat.input).toEqual({});
    // Start (9) and View (8) are system buttons, not gameplay bits: the
    // sampler carries no Start/View fields (RawPadTracker owns those edges).
    expect(samplePad(pad([9, 8])).input).toEqual({});
  });

  it('stays neutral on a non-null disconnected pad snapshot', () => {
    const disconnected = {
      ...pad([2, 9], [0.75, 0], 'standard', 0),
      connected: false,
    };
    expect(samplePad(disconnected)).toEqual({
      standard: false,
      input: {},
      sources: [],
    });
  });
});

describe('InputStream', () => {
  it('reads nothing before a press', () => {
    expect(stream().read()).toEqual({});
  });

  it('queues two quick taps as two fresh edges, a low tick apart', () => {
    const input = stream();
    input.key('KeyG', true);
    input.key('KeyG', false);
    input.key('KeyG', true);
    input.key('KeyG', false);
    expect(input.read()).toEqual({ punch: true });
    expect(input.read()).toEqual({});
    expect(input.read()).toEqual({ punch: true });
    expect(input.read()).toEqual({});
  });

  it('holds a key every tick and ignores repeats, resends and unbound keys', () => {
    const input = stream();
    input.key('ArrowLeft', true); // 2P's key, not 1P's
    input.key('Enter', true);
    input.key('Escape', true);
    expect(input.read()).toEqual({});
    input.key('KeyD', true);
    expect(input.read()).toEqual({ right: true });
    input.key('KeyD', true); // the same down again
    input.key('KeyD', true, true); // a keyboard repeat
    expect(input.read()).toEqual({ right: true });
    input.key('KeyD', false);
    expect(input.read()).toEqual({});
    input.key('KeyD', false); // a stray up is harmless
    expect(input.read()).toEqual({});
    input.key('KeyD', true);
    expect(input.read()).toEqual({ right: true });
  });

  it('knows whether either player’s keys bind a code', () => {
    expect(boundKey('KeyG')).toBe(true);
    expect(boundKey('ArrowLeft')).toBe(true);
    expect(boundKey('Comma')).toBe(true);
    expect(boundKey('Enter')).toBe(false);
    expect(boundKey('Escape')).toBe(false);
    expect(boundKey('toString')).toBe(false);
  });

  it('queues a fixed command’s press with no held source', () => {
    const input = stream();
    input.press('punch');
    expect(input.read()).toEqual({ punch: true });
    expect(input.read()).toEqual({});
    // A clear drops one not yet consumed.
    input.press('punch');
    input.clear();
    expect(input.read()).toEqual({});
  });

  it('ORs one player’s sources before the edge', () => {
    const input = stream();
    input.key('KeyG', true);
    expect(input.read()).toEqual({ punch: true });
    // The touch presses the same action the key still holds: no new press.
    input.touch('punch', true);
    expect(input.read()).toEqual({ punch: true });
    input.key('KeyG', false);
    expect(input.read()).toEqual({ punch: true });
    input.touch('punch', false);
    expect(input.read()).toEqual({});
    // Released, then pressed afresh: that is a new press.
    input.touch('punch', true);
    expect(input.read()).toEqual({ punch: true });
  });

  it('reads only its own native pad slot', () => {
    const one = stream(0);
    one.pad(pad([2], [0, 0], 'standard', 1));
    expect(one.read()).toEqual({});
    const two = stream(1);
    two.pad(pad([0], [0, 0], 'standard', 0));
    expect(two.read()).toEqual({});
    // A non-standard mapping on its own slot is neutral too.
    one.pad(pad([2], [0, 0], ''));
    expect(one.read()).toEqual({});
  });

  it('seeds a newly connected pad’s held buttons without a press', () => {
    const input = stream(0);
    input.pad(pad([2], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    input.pad(pad([2], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    // It must return to neutral before its next press counts.
    input.pad(pad([], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    input.pad(pad([2], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({ punch: true });
  });

  it('drops a disconnected pad’s sources and seeds a reconnect again', () => {
    const input = stream(0);
    input.pad(pad([], [0, 0], 'standard', 0));
    input.pad(pad([2], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({ punch: true });
    input.pad(null);
    expect(input.read()).toEqual({});
    // Reconnected with punch still held: not a synthetic press.
    input.pad(pad([2], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    input.pad(pad([], [0, 0], 'standard', 0));
    input.pad(pad([2], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({ punch: true });
  });

  it('does not promote another pad into a disconnected slot', () => {
    const one = stream(0);
    one.pad(pad([], [0, 0], 'standard', 0));
    one.pad(pad([2], [0, 0], 'standard', 0));
    expect(one.read()).toEqual({ punch: true });
    one.pad(null); // Pad 1 unplugged
    expect(one.read()).toEqual({});
    // Only Pad 2 remains: it is not promoted to 1P's stream.
    one.pad(pad([2], [0, 0], 'standard', 1));
    expect(one.read()).toEqual({});
  });

  it('plays a lone Pad 2 solo through the merge', () => {
    const one = stream(0);
    const two = stream(1);
    one.pad(null);
    two.pad(pad([], [0, 1], 'standard', 1));
    two.pad(pad([15], [0.75, 0], 'standard', 1));
    const solo = mergeInput(one.read(), two.read());
    expect(solo).toEqual({ right: true });
    expect(two.read()).toEqual({ right: true });
  });

  it('plays two devices independently', () => {
    const one = stream(0);
    const two = stream(1);
    one.pad(pad([], [0, 0], 'standard', 0));
    two.pad(pad([], [0, 0], 'standard', 1));
    one.key('KeyG', true);
    two.pad(pad([13], [0, 0.75], 'standard', 1));
    const p1 = one.read();
    const p2 = two.read();
    expect(p1).toEqual({ punch: true });
    expect(p2).toEqual({ crouch: true });
    expect(mergeInput(p1, p2)).toEqual({ punch: true, crouch: true });
    // And the second player's own word is free of the first's punch.
    two.key('Comma', true);
    expect(two.read()).toEqual({ crouch: true, punch: true });
  });

  it('coalesces a second player’s press of an action the first holds', () => {
    const one = stream(0);
    const two = stream(1);
    one.key('KeyG', true);
    expect(one.read()).toEqual({ punch: true });
    two.key('Comma', true);
    expect(mergeInput(one.read(), two.read())).toEqual({ punch: true });
    // The solo bit never falls while either holds it, so no second edge.
    one.key('KeyG', false);
    expect(mergeInput(one.read(), two.read())).toEqual({ punch: true });
    two.key('Comma', false);
    expect(mergeInput(one.read(), two.read())).toEqual({});
  });

  it('shows a fresh 2P attack on its raw word while 1P holds it', () => {
    const one = stream(0);
    const two = stream(1);
    one.key('KeyG', true);
    // A quick 2P tap lands between ticks: the raw word is high for one tick
    // even though the merged solo word never falls.
    two.key('Comma', true);
    two.key('Comma', false);
    expect(two.read()).toEqual({ punch: true });
    expect(mergeInput(one.read(), two.read())).toEqual({ punch: true });
    expect(two.read()).toEqual({});
    expect(one.read()).toEqual({ punch: true });
  });

  it('drops queued presses and blocks held sources at a clear', () => {
    const input = stream();
    // A tap queued before the clear dies with it.
    input.key('KeyD', true);
    input.key('KeyD', false);
    input.clear();
    expect(input.read()).toEqual({});
    // A key held across the clear reads low and needs a release first.
    input.key('KeyG', true);
    input.clear();
    expect(input.read()).toEqual({});
    input.key('KeyG', true); // the same down, sent again
    expect(input.read()).toEqual({});
    input.key('KeyG', true, true); // a repeat cannot re-arm it
    expect(input.read()).toEqual({});
    input.key('KeyG', false);
    input.key('KeyG', true);
    expect(input.read()).toEqual({ punch: true });
  });

  it('drops a press queued while the menu is up at its close', () => {
    const input = stream();
    input.clear(); // the menu opens
    input.key('KeyJ', true); // pressed with the menu up
    input.clear(); // the menu closes
    expect(input.read()).toEqual({});
    input.key('KeyJ', false);
    input.key('KeyJ', true);
    expect(input.read()).toEqual({ throw: true });
  });

  it('blocks a pad button held across a menu close', () => {
    const input = stream(0);
    input.pad(pad([], [0, 0], 'standard', 0));
    input.pad(pad([2], [0, 0], 'standard', 0)); // punch down, same sample as Start
    input.clear();
    expect(input.read()).toEqual({});
    input.pad(pad([2], [0, 0], 'standard', 0)); // still held
    expect(input.read()).toEqual({});
    input.pad(pad([], [0, 0], 'standard', 0));
    input.pad(pad([2], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({ punch: true });
  });

  it('drops keyboard state on a focus-loss clear but keeps a pad neutralized', () => {
    const input = stream(0);
    input.pad(pad([], [0, 0], 'standard', 0));
    input.key('KeyG', true);
    input.pad(pad([2], [0, 0], 'standard', 0));
    input.clear({ dropKeys: true });
    expect(input.read()).toEqual({});
    // A repeat-only keydown after the drop must not re-arm the key...
    input.key('KeyG', true, true);
    expect(input.read()).toEqual({});
    // ...but the next fresh keydown does (its release was lost).
    input.key('KeyG', true);
    expect(input.read()).toEqual({ punch: true });
    input.key('KeyG', false);
    // The pad was polled, so its held punch stays neutral until release.
    input.pad(pad([2], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    input.pad(pad([], [0, 0], 'standard', 0));
    input.pad(pad([2], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({ punch: true });
  });

  it('holds a stick direction until it falls well below the press point', () => {
    const input = stream(0);
    input.pad(pad([], [0, 0], 'standard', 0));
    input.pad(pad([], [0.49, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    input.pad(pad([], [0.5, 0], 'standard', 0));
    expect(input.read()).toEqual({ right: true });
    // A wobble back under half deflection is not a release...
    input.pad(pad([], [0.4, 0], 'standard', 0));
    expect(input.read()).toEqual({ right: true });
    // ...until the stick is clearly neutral again.
    input.pad(pad([], [0.34, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    // Having released, it must cross the press point afresh.
    input.pad(pad([], [0.49, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    input.pad(pad([], [0.5, 0], 'standard', 0));
    expect(input.read()).toEqual({ right: true });
  });

  it('keeps a stick held in its release band blocked across a rebind', () => {
    const input = stream(0);
    input.pad(pad([], [0, 0], 'standard', 0));
    input.pad(pad([], [0.6, 0], 'standard', 0));
    expect(input.read()).toEqual({ right: true });
    // The modal boundary blocks the held stick source; easing to 0.4 keeps
    // it held (above the 0.35 release) without pressing.
    input.clear();
    input.pad(pad([], [0.4, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    // A live rebind swaps the binding in place: the blocked source stays
    // blocked, so returning to 0.5 is no fresh press.
    input.rebind(DEFAULT_BINDINGS[0]);
    input.pad(pad([], [0.5, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    // Below the release threshold it unblocks, and a fresh crossing presses.
    input.pad(pad([], [0.34, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    input.pad(pad([], [0.5, 0], 'standard', 0));
    expect(input.read()).toEqual({ right: true });
  });

  it('processes a key release after a rebind removes its binding', () => {
    const input = stream(0);
    input.key('KeyG', true);
    expect(input.read()).toEqual({ punch: true });
    input.clear(); // opening the Menu blocks the held key
    // Rebinding Punch off KeyG while it is still held: its release must
    // still clear the blocked source, or restoring the binding strands it
    // and the next fresh press is swallowed.
    input.rebind({ ...DEFAULT_BINDINGS[1], slot: 0 });
    input.key('KeyG', false);
    input.rebind(DEFAULT_BINDINGS[0]);
    input.key('KeyG', true);
    expect(input.read()).toEqual({ punch: true });
    // A press while unbound holds nothing either.
    input.key('KeyG', false);
    input.rebind({ ...DEFAULT_BINDINGS[1], slot: 0 });
    input.key('KeyG', true);
    input.key('KeyG', false);
    input.rebind(DEFAULT_BINDINGS[0]);
    input.key('KeyG', true);
    expect(input.read()).toEqual({ punch: true });
  });

  it('seeds a slot-switched pad’s held buttons instead of pressing them', () => {
    const input = stream(0);
    input.pad(pad([], [0, 0], 'standard', 0));
    input.pad(pad([2], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({ punch: true });
    // Both slots connected: switching to Pad 2 while it holds punch must
    // seed that hold, not read the old slot's punch (or a fresh press).
    input.rebind({ ...DEFAULT_BINDINGS[0], slot: 1 });
    input.pad(pad([2], [0, 0], 'standard', 1));
    expect(input.read()).toEqual({});
    input.pad(pad([2], [0, 0], 'standard', 1));
    expect(input.read()).toEqual({});
    // Released and pressed afresh on the new slot, it counts.
    input.pad(pad([], [0, 0], 'standard', 1));
    input.pad(pad([2], [0, 0], 'standard', 1));
    expect(input.read()).toEqual({ punch: true });
    // Switching to None drops the old pad's held source outright.
    input.rebind({ ...DEFAULT_BINDINGS[0], slot: null });
    input.pad(null);
    expect(input.read()).toEqual({});
  });

  it('reads a stick direction and its D-pad button as separate sources', () => {
    const input = stream(0);
    input.pad(pad([], [0, 0], 'standard', 0));
    input.pad(pad([], [-0.75, 0], 'standard', 0));
    expect(input.read()).toEqual({ left: true });
    // The stick returns to neutral while the D-pad takes over: still held.
    input.pad(pad([14], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({ left: true });
    input.pad(pad([], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    // Handoff and release both between ticks: the replacement registers
    // before the old source goes, so no press is invented and the control
    // stays low until a real press.
    input.pad(pad([], [-0.75, 0], 'standard', 0));
    expect(input.read()).toEqual({ left: true });
    input.pad(pad([14], [0, 0], 'standard', 0));
    input.pad(pad([], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    expect(input.read()).toEqual({});
    input.pad(pad([14], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({ left: true });
  });
});

describe('RawPadTracker', () => {
  it('emits raw rising button edges, reserved buttons included, once per press', () => {
    const tracker = new RawPadTracker();
    tracker.sample([pad([], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([]);
    tracker.sample([pad([9, 2], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'button', button: 2 },
      { slot: 0, kind: 'button', button: 9 },
    ]);
    // Held: no repeat edge, and the queue was consumed by the take.
    tracker.sample([pad([9, 2], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([]);
    tracker.sample([pad([8], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'button', button: 8 },
    ]);
    // Released and pressed afresh: a fresh edge.
    tracker.sample([pad([], [0, 0], 'standard', 0)]);
    tracker.sample([pad([9], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'button', button: 9 },
    ]);
  });

  it('keeps Start and View edges apart from gameplay clears', () => {
    const tracker = new RawPadTracker();
    tracker.sample([pad([], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([]);
    tracker.sample([pad([9], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'button', button: 9 },
    ]);
    expect(tracker.takeEdges()).toEqual([]);
    // A held Start is not a new press across a boundary sample.
    tracker.sample([pad([9], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([]);
    tracker.sample([pad([], [0, 0], 'standard', 0)]);
    tracker.sample([pad([9], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'button', button: 9 },
    ]);
    tracker.sample([pad([9, 8], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'button', button: 8 },
    ]);
  });

  it('seeds held levels on connect and reconnect without edges', () => {
    const tracker = new RawPadTracker();
    tracker.sample([pad([9, 8, 2], [-0.75, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([]);
    tracker.sample([pad([], [0, 0], 'standard', 0)]);
    tracker.sample([pad([9], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'button', button: 9 },
    ]);
    // Disconnected, then reconnected with Start/View still held: seeded.
    tracker.sample([null]);
    tracker.sample([pad([9, 8], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([]);
    tracker.sample([pad([], [0, 0], 'standard', 0)]);
    tracker.sample([pad([8], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'button', button: 8 },
    ]);
  });

  it('emits merged direction edges once across D-pad and stick, with hysteresis', () => {
    const tracker = new RawPadTracker();
    tracker.sample([pad([], [0, 0], 'standard', 0)]);
    tracker.sample([pad([], [0.49, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([]);
    tracker.sample([pad([], [0.5, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'direction', direction: 'right' },
    ]);
    // The D-pad joins the held stick: a raw button edge, no second direction.
    tracker.sample([pad([15], [0.75, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'button', button: 15 },
    ]);
    // A wobble below the press point is not a release...
    tracker.sample([pad([15], [0.4, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([]);
    // ...and the stick falling away while the D-pad holds is neither.
    tracker.sample([pad([15], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([]);
    // Both gone: the direction releases, so the next press edges afresh.
    tracker.sample([pad([], [0, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([]);
    tracker.sample([pad([], [0.49, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([]);
    tracker.sample([pad([], [0.5, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'direction', direction: 'right' },
    ]);
    // Held through the release threshold band: no fall, no new edge.
    tracker.sample([pad([], [0.4, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([]);
    tracker.sample([pad([], [0.34, 0], 'standard', 0)]);
    tracker.sample([pad([], [-0.75, -0.75], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'direction', direction: 'left' },
      { slot: 0, kind: 'direction', direction: 'up' },
    ]);
  });

  it('tracks both native slots independent of assignment', () => {
    const tracker = new RawPadTracker();
    tracker.sample([
      pad([], [0, 0], 'standard', 0),
      pad([], [0, 0], 'standard', 1),
    ]);
    tracker.sample([
      pad([0], [0, 0], 'standard', 0),
      pad([9], [0, 0.75], 'standard', 1),
    ]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'button', button: 0 },
      { slot: 1, kind: 'button', button: 9 },
      { slot: 1, kind: 'direction', direction: 'down' },
    ]);
  });

  it('discards queued edges while retaining held levels', () => {
    const tracker = new RawPadTracker();
    tracker.sample([pad([], [0, 0], 'standard', 0)]);
    tracker.sample([pad([1], [0.75, 0], 'standard', 0)]);
    tracker.discardEdges();
    expect(tracker.takeEdges()).toEqual([]);
    // Still held after the discard: no replayed edge.
    tracker.sample([pad([1], [0.75, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([]);
    tracker.sample([pad([], [0, 0], 'standard', 0)]);
    tracker.sample([pad([1], [0.75, 0], 'standard', 0)]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'button', button: 1 },
      { slot: 0, kind: 'direction', direction: 'right' },
    ]);
  });

  it('stays neutral and id-less on non-standard, disconnected or wrong-slot snapshots', () => {
    const tracker = new RawPadTracker();
    tracker.sample([
      pad([9], [0.75, 0], '', 0, 'Mystery Pad'),
      { ...pad([9], [0, 0], 'standard', 1, 'Pad One'), connected: false },
    ]);
    expect(tracker.takeEdges()).toEqual([]);
    expect(tracker.ids).toEqual([null, null]);
    // A snapshot whose own index is not the slot it was sampled at is absent.
    tracker.sample([pad([9], [0, 0], 'standard', 1, 'Pad One')]);
    expect(tracker.takeEdges()).toEqual([]);
    expect(tracker.ids).toEqual([null, null]);
  });

  it('reports the pad ID tuple: name, empty string connected, null disconnected', () => {
    const tracker = new RawPadTracker();
    expect(tracker.ids).toEqual([null, null]);
    tracker.sample([
      pad([], [0, 0], 'standard', 0, 'Xbox Controller'),
      pad([], [0, 0], 'standard', 1),
    ]);
    expect(tracker.ids).toEqual(['Xbox Controller', '']);
    tracker.sample([pad([], [0, 0], 'standard', 0, 'Keyboard Pad'), null]);
    expect(tracker.ids).toEqual(['Keyboard Pad', null]);
    tracker.sample([null, null]);
    expect(tracker.ids).toEqual([null, null]);
  });

  it('reseeds held levels when a new pad reuses the slot’s index', () => {
    const tracker = new RawPadTracker();
    tracker.sample([pad([], [0, 0], 'standard', 0, 'Old Pad')]);
    expect(tracker.takeEdges()).toEqual([]);
    // The replacement already holds A and the stick: no edge reads as a
    // press from the old device's levels.
    tracker.sample([pad([0], [0.75, 0], 'standard', 0, 'New Pad')]);
    expect(tracker.takeEdges()).toEqual([]);
    expect(tracker.ids).toEqual(['New Pad', null]);
    tracker.sample([pad([0], [0.75, 0], 'standard', 0, 'New Pad')]);
    expect(tracker.takeEdges()).toEqual([]);
    // Released and pressed afresh on the same device, the edge fires.
    tracker.sample([pad([], [0, 0], 'standard', 0, 'New Pad')]);
    tracker.sample([pad([0], [0, 0], 'standard', 0, 'New Pad')]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'button', button: 0 },
    ]);
  });

  it('drops a disconnected slot’s queued but undispatched edges', () => {
    const tracker = new RawPadTracker();
    tracker.sample([pad([], [0, 0], 'standard', 0, 'Pad')]);
    tracker.sample([pad([9], [0, 0], 'standard', 0, 'Pad')]);
    tracker.sample([null]);
    expect(tracker.takeEdges()).toEqual([]);
    expect(tracker.ids).toEqual([null, null]);
  });

  it('drops a replaced slot’s queued but undispatched edges', () => {
    const tracker = new RawPadTracker();
    tracker.sample([pad([], [0, 0], 'standard', 0, 'Old Pad')]);
    // A boundary sample (a blur's clearInput) queues Start on the old pad...
    tracker.sample([pad([9], [0, 0], 'standard', 0, 'Old Pad')]);
    // ...then a new device reuses the index before the next poll dispatches.
    tracker.sample([pad([], [0, 0], 'standard', 0, 'New Pad')]);
    expect(tracker.takeEdges()).toEqual([]);
    expect(tracker.ids).toEqual(['New Pad', null]);
    // A fresh press on the new device still fires.
    tracker.sample([pad([9], [0, 0], 'standard', 0, 'New Pad')]);
    expect(tracker.takeEdges()).toEqual([
      { slot: 0, kind: 'button', button: 9 },
    ]);
  });
});

// HPA-1082: the select's form chip caps what flips a two-form cell.
describe('the EX cap', () => {
  it('names each player’s EX key shortly, its pad button, and null where unbound', () => {
    expect(exCaps(DEFAULT_BINDINGS[0])).toEqual({ key: 'E', pad: 'LB' });
    expect(exCaps(DEFAULT_BINDINGS[1])).toEqual({ key: "'", pad: 'LB' });
    expect(exCaps({ slot: 0, keys: { ShiftRight: 'ex' }, pad: [] })).toEqual({
      key: 'Right Shift',
      pad: null,
    });
    expect(exCaps({ slot: 0, keys: {}, pad: [] }).key).toBeNull();
    expect(exCaps({ ...DEFAULT_BINDINGS[0], slot: null })).toEqual({
      key: 'E',
      pad: null,
    });
  });

  it('follows whether the player last pressed on a pad', () => {
    const input = stream();
    expect(input.onPad).toBe(false);
    input.pad(pad());
    input.pad(pad([4]));
    expect(input.onPad).toBe(true);
    input.key('KeyE', true);
    expect(input.onPad).toBe(false);
  });

  it('knows which player pressed last', () => {
    const [one, two] = [stream(), stream()];
    expect(two.pressedAt).toBe(one.pressedAt);
    two.pad(pad());
    two.pad(pad([4]));
    expect(two.pressedAt).toBeGreaterThan(one.pressedAt);
    one.key('KeyE', true);
    expect(one.pressedAt).toBeGreaterThan(two.pressedAt);
  });
});

describe('mergeInput', () => {
  it('ORs the positives without a false bit or a CPU command', () => {
    expect(
      mergeInput({ punch: true, kick: false }, { punch: false, kick: true }),
    ).toEqual({ punch: true, kick: true });
    expect(mergeInput({ command: 3, punch: true }, {})).toEqual({
      punch: true,
    });
    expect(mergeInput({}, { left: true })).toEqual({ left: true });
    expect(mergeInput({}, {})).toEqual({});
  });
});

// The rebinding config layer (HPA-1220): pure assign/validControls/
// toBindings over the action-keyed Controls derived from DEFAULT_BINDINGS.
describe('Controls config', () => {
  it('declares exactly the eleven bindable and seven attack actions', () => {
    expect(BINDABLE_CONTROLS).toEqual([
      'left',
      'right',
      'jump',
      'crouch',
      'punch',
      'kick',
      'throw',
      'hitUp',
      'iori',
      'ex',
      'dash',
    ]);
    expect(ATTACK_CONTROLS).toEqual([
      'punch',
      'kick',
      'throw',
      'hitUp',
      'iori',
      'ex',
      'dash',
    ]);
    expect(validControls(defaultControls())).toBe(true);
  });

  it('derives the default Controls from DEFAULT_BINDINGS, fresh each call', () => {
    expect(defaultControls()).toEqual([
      {
        slot: 0,
        keys: {
          left: 'KeyA',
          right: 'KeyD',
          jump: 'KeyW',
          crouch: 'KeyS',
          punch: 'KeyG',
          kick: 'KeyH',
          throw: 'KeyJ',
          hitUp: 'KeyK',
          iori: 'KeyF',
          ex: 'KeyE',
          dash: 'ShiftLeft',
        },
        buttons: {
          punch: 2,
          kick: 0,
          throw: 1,
          hitUp: 3,
          iori: 5,
          ex: 4,
          dash: 7,
        },
      },
      {
        slot: 1,
        keys: {
          left: 'ArrowLeft',
          right: 'ArrowRight',
          jump: 'ArrowUp',
          crouch: 'ArrowDown',
          punch: 'Comma',
          kick: 'Period',
          throw: 'Slash',
          hitUp: 'Semicolon',
          iori: 'KeyL',
          ex: 'Quote',
          dash: 'ShiftRight',
        },
        buttons: {
          punch: 2,
          kick: 0,
          throw: 1,
          hitUp: 3,
          iori: 5,
          ex: 4,
          dash: 7,
        },
      },
    ]);
    // Mutating one copy touches neither a later copy nor the defaults table.
    const copy = defaultControls();
    copy[0].keys.punch = 'KeyZ';
    copy[0].slot = null;
    expect(defaultControls()[0].keys.punch).toBe('KeyG');
    expect(defaultControls()[0].slot).toBe(0);
    expect(DEFAULT_BINDINGS[0].keys.KeyG).toBe('punch');
    expect(copy[0]).not.toBe(defaultControls()[0]);
  });

  it('toBindings reproduces the default runtime bindings', () => {
    expect(toBindings(defaultControls())).toEqual(DEFAULT_BINDINGS);
  });

  it('toBindings drops unbound keys/buttons and keeps the fixed movement pad', () => {
    let config = defaultControls();
    config = assign(
      config,
      0,
      { device: 'keyboard', action: 'punch' },
      null,
    ).config;
    config = assign(config, 0, { device: 'pad', action: 'punch' }, null).config;
    config = assign(config, 0, { device: 'slot' }, null).config;
    config = assign(config, 0, { device: 'pad', action: 'kick' }, 6).config;
    expect(validControls(config)).toBe(true);
    const bindings = toBindings(config);
    expect(bindings[0].slot).toBeNull();
    expect(bindings[0].keys).not.toHaveProperty('KeyG');
    expect(bindings[0].pad).toContainEqual({
      control: 'left',
      buttons: [14],
      axis: [0, -1],
    });
    expect(bindings[0].pad).not.toContainEqual({
      control: 'punch',
      buttons: [2],
    });
    expect(bindings[0].pad).toContainEqual({ control: 'kick', buttons: [6] });
    // A None slot reads no pad, exactly as a mismatched slot never did.
    const input = new InputStream(bindings[0]);
    input.pad(pad([6], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    expect(boundKey('KeyZ', bindings)).toBe(false);
    expect(boundKey('KeyH', bindings)).toBe(true);
  });

  it('assign treats left and right Shift as distinct physical keys', () => {
    const config = defaultControls();
    const result = assign(
      config,
      0,
      { device: 'keyboard', action: 'crouch' },
      'ShiftRight',
    );
    expect(result.error).toBeUndefined();
    expect(result.config[0].keys.crouch).toBe('ShiftRight');
    expect(result.config[0].keys.dash).toBe('ShiftLeft');
    // ShiftRight was 2P dash's key: that action is the displaced one.
    expect(result.config[1].keys.dash).toBeNull();
    expect(result.displaced).toEqual([
      {
        player: 1,
        target: { device: 'keyboard', action: 'dash' },
        value: 'ShiftRight',
      },
    ]);
    expect(validControls(result.config)).toBe(true);
    // The input config is never mutated.
    expect(config).toEqual(defaultControls());
  });

  it('assign refuses every reserved key, and an empty code, with the config intact', () => {
    expect([...RESERVED_KEYS].sort()).toEqual(
      [
        'AltLeft',
        'AltRight',
        'Backquote',
        'Backspace',
        'ControlLeft',
        'ControlRight',
        'Delete',
        'Enter',
        'Escape',
        'KeyP',
        'KeyR',
        'MetaLeft',
        'MetaRight',
        'Tab',
        'Unidentified',
        '__proto__',
      ].sort(),
    );
    const config = defaultControls();
    for (const code of RESERVED_KEYS) {
      const result = assign(
        config,
        0,
        { device: 'keyboard', action: 'punch' },
        code,
      );
      expect(result.error, code).toBe('reserved-key');
      expect(result.config, code).toBe(config);
    }
    const empty = assign(
      config,
      0,
      { device: 'keyboard', action: 'punch' },
      '',
    );
    expect(empty.error).toBe('invalid-key');
    expect(empty.config).toBe(config);
    // Shift stays legal on both sides.
    for (const code of ['ShiftLeft', 'ShiftRight'] as const) {
      const result = assign(
        config,
        0,
        { device: 'keyboard', action: 'punch' },
        code,
      );
      expect(result.error, code).toBeUndefined();
      expect(validControls(result.config), code).toBe(true);
    }
  });

  it('assign refuses buttons outside the assignable standard 0–7', () => {
    const config = defaultControls();
    for (const button of [8, 9, 12, 15, -1, 1.5, Number.NaN]) {
      const result = assign(
        config,
        0,
        { device: 'pad', action: 'punch' },
        button,
      );
      expect(result.error, String(button)).toBe('invalid-button');
      expect(result.config, String(button)).toBe(config);
    }
    // Button 6 (LT) is assignable even though no default uses it.
    const ok = assign(config, 0, { device: 'pad', action: 'dash' }, 6);
    expect(ok.error).toBeUndefined();
    expect(ok.config[0].buttons.dash).toBe(6);
    expect(validControls(ok.config)).toBe(true);
  });

  it('assign refuses an unknown action or slot value', () => {
    const config = defaultControls();
    const action = assign(
      config,
      0,
      { device: 'keyboard', action: 'guard' } as never,
      'KeyZ',
    );
    expect(action.error).toBe('invalid-action');
    expect(action.config).toBe(config);
    const slot = assign(config, 0, { device: 'slot' }, 2 as never);
    expect(slot.error).toBe('invalid-slot');
    expect(slot.config).toBe(config);
  });

  it('assign preserves identity for a same-value no-op', () => {
    const config = defaultControls();
    const key = assign(
      config,
      0,
      { device: 'keyboard', action: 'punch' },
      'KeyG',
    );
    expect(key.config).toBe(config);
    expect(key.displaced).toBeUndefined();
    expect(key.error).toBeUndefined();
    const padButton = assign(config, 1, { device: 'pad', action: 'kick' }, 0);
    expect(padButton.config).toBe(config);
    const slot = assign(config, 1, { device: 'slot' }, 1);
    expect(slot.config).toBe(config);
    // Clearing an already-unbound action is a no-op too.
    const cleared = assign(
      config,
      0,
      { device: 'keyboard', action: 'punch' },
      null,
    ).config;
    const again = assign(
      cleared,
      0,
      { device: 'keyboard', action: 'punch' },
      null,
    );
    expect(again.config).toBe(cleared);
  });

  it('assign moves a key within a player, unbinding its old action', () => {
    const result = assign(
      defaultControls(),
      0,
      { device: 'keyboard', action: 'punch' },
      'KeyH',
    );
    expect(result.config[0].keys.punch).toBe('KeyH');
    expect(result.config[0].keys.kick).toBeNull();
    expect(result.displaced).toEqual([
      {
        player: 0,
        target: { device: 'keyboard', action: 'kick' },
        value: 'KeyH',
      },
    ]);
    expect(validControls(result.config)).toBe(true);
  });

  it('assign clears a pad action only within the selected player', () => {
    const config = defaultControls();
    const clash = assign(config, 0, { device: 'pad', action: 'punch' }, 0);
    expect(validControls(clash.config)).toBe(true);
    expect(clash.config[0].buttons.punch).toBe(0);
    expect(clash.config[0].buttons.kick).toBeNull();
    expect(clash.displaced).toEqual([
      { player: 0, target: { device: 'pad', action: 'kick' }, value: 0 },
    ]);
    // The same button on the other player's pad is independent.
    const other = assign(config, 1, { device: 'pad', action: 'punch' }, 0);
    expect(other.displaced).toEqual([
      { player: 1, target: { device: 'pad', action: 'kick' }, value: 0 },
    ]);
    expect(other.config[0].buttons.kick).toBe(0);
    expect(validControls(other.config)).toBe(true);
    expect(config).toEqual(defaultControls());
  });

  it('assign clears keys, buttons and the slot with null', () => {
    const config = defaultControls();
    const key = assign(config, 0, { device: 'keyboard', action: 'left' }, null);
    expect(key.config[0].keys.left).toBeNull();
    expect(key.displaced).toBeUndefined();
    expect(validControls(key.config)).toBe(true);
    const padButton = assign(
      config,
      0,
      { device: 'pad', action: 'dash' },
      null,
    );
    expect(padButton.config[0].buttons.dash).toBeNull();
    expect(validControls(padButton.config)).toBe(true);
    const slot = assign(config, 0, { device: 'slot' }, null);
    expect(slot.config[0].slot).toBeNull();
    expect(slot.config[1].slot).toBe(1);
    expect(validControls(slot.config)).toBe(true);
  });

  it('assigning an owned slot sets the other player to None, never a swap', () => {
    const config = defaultControls();
    const result = assign(config, 0, { device: 'slot' }, 1);
    expect(result.config[0].slot).toBe(1);
    expect(result.config[1].slot).toBeNull();
    expect(result.displaced).toEqual([
      { player: 1, target: { device: 'slot' }, value: 1 },
    ]);
    expect(validControls(result.config)).toBe(true);
    expect(config).toEqual(defaultControls());
  });

  it('reset restores defaults and reports only other-player displacement', () => {
    // A self-swap (1P punch/kick keys exchanged) resets silently.
    let swapped = defaultControls();
    swapped = assign(
      swapped,
      0,
      { device: 'keyboard', action: 'punch' },
      'KeyH',
    ).config;
    swapped = assign(
      swapped,
      0,
      { device: 'keyboard', action: 'kick' },
      'KeyG',
    ).config;
    expect(validControls(swapped)).toBe(true);
    const selfSwap = resetControls(swapped, 0);
    expect(selfSwap.config).toEqual(defaultControls());
    expect(selfSwap.displaced).toEqual([]);
    expect(validControls(selfSwap.config)).toBe(true);

    // Another player's key and slot claimed by the defaults are displaced.
    let taken = defaultControls();
    taken = assign(
      taken,
      1,
      { device: 'keyboard', action: 'punch' },
      'KeyG',
    ).config;
    taken = assign(
      taken,
      0,
      { device: 'keyboard', action: 'punch' },
      'KeyZ',
    ).config;
    taken = assign(taken, 1, { device: 'slot' }, 0).config;
    expect(validControls(taken)).toBe(true);
    const reset = resetControls(taken, 0);
    expect(reset.config[0]).toEqual(defaultControls()[0]);
    expect(reset.config[1].keys.punch).toBeNull();
    expect(reset.config[1].slot).toBeNull();
    expect(reset.displaced).toEqual([
      {
        player: 1,
        target: { device: 'keyboard', action: 'punch' },
        value: 'KeyG',
      },
      { player: 1, target: { device: 'slot' }, value: 0 },
    ]);
    // The other player's nonconflicting entries remain.
    expect(reset.config[1].keys.left).toBe('ArrowLeft');
    expect(validControls(reset.config)).toBe(true);

    // Resetting an already-default player is an identity no-op.
    const config = defaultControls();
    expect(resetControls(config, 0).config).toBe(config);
  });

  it('labels keys and buttons from their physical identities', () => {
    expect(keyLabel('KeyA')).toBe('A');
    expect(keyLabel('KeyZ')).toBe('Z');
    expect(keyLabel('ShiftLeft')).toBe('Left Shift');
    expect(keyLabel('ShiftRight')).toBe('Right Shift');
    expect(keyLabel('ArrowLeft')).toBe('Left Arrow');
    expect(keyLabel('ArrowUp')).toBe('Up Arrow');
    expect(keyLabel('Comma')).toBe('Comma');
    expect(keyLabel('Digit1')).toBe('1');
    expect(keyLabel(null)).toBe('unbound');
    expect(buttonLabel(0)).toBe('A');
    expect(buttonLabel(2)).toBe('X');
    expect(buttonLabel(4)).toBe('LB');
    expect(buttonLabel(6)).toBe('LT');
    expect(buttonLabel(7)).toBe('RT');
    expect(buttonLabel(null)).toBe('unbound');
  });

  it('marks changed rows against the defaults', () => {
    const config = defaultControls();
    expect(
      isChangedControl(config, 0, { device: 'keyboard', action: 'punch' }),
    ).toBe(false);
    expect(
      isChangedControl(config, 0, { device: 'pad', action: 'punch' }),
    ).toBe(false);
    expect(isChangedControl(config, 0, { device: 'slot' })).toBe(false);
    const changed = assign(
      config,
      0,
      { device: 'keyboard', action: 'punch' },
      'KeyZ',
    ).config;
    expect(validControls(changed)).toBe(true);
    expect(
      isChangedControl(changed, 0, { device: 'keyboard', action: 'punch' }),
    ).toBe(true);
    expect(
      isChangedControl(changed, 0, { device: 'keyboard', action: 'kick' }),
    ).toBe(false);
    const unbound = assign(
      changed,
      0,
      { device: 'pad', action: 'punch' },
      null,
    ).config;
    expect(validControls(unbound)).toBe(true);
    expect(
      isChangedControl(unbound, 0, { device: 'pad', action: 'punch' }),
    ).toBe(true);
    const noPad = assign(config, 1, { device: 'slot' }, null).config;
    expect(validControls(noPad)).toBe(true);
    expect(isChangedControl(noPad, 1, { device: 'slot' })).toBe(true);
    expect(
      isChangedControl(resetControls(changed, 0).config, 0, {
        device: 'keyboard',
        action: 'punch',
      }),
    ).toBe(false);
  });

  it('announces 5-TIMES’s moves on the keys of his own seat', () => {
    const controls = assign(
      defaultControls(),
      0,
      { device: 'keyboard', action: 'ex' },
      'KeyM',
    ).config;
    const solo = arenaControlsLabel(controls, false, ['fivetimes', 'ryuko']);
    expect(solo).toContain('Left Shift or double-tap left or right to dash');
    expect(solo).toContain('K for SKY CLEAVER');
    expect(solo).toContain('F for RED WAKE');
    expect(solo).toContain('M for CATCH UP');
    expect(solo).not.toMatch(/IORI|EX mode|double jump|Hit Up|grab|air dash/);

    const versus = arenaControlsLabel(controls, true, ['ryuko', 'fivetimes']);
    expect(versus).toContain('M to switch EX mode');
    expect(versus).toContain('L for RED WAKE');
    expect(versus).toContain('Quote for CATCH UP');
  });

  it('describes the arena from the live keyboard config', () => {
    expect(arenaControlsLabel(defaultControls(), false)).toBe(
      'Training arena. A and D to move, W to jump or double jump, S to crouch, ' +
        'hold back to guard, G to punch, H to kick, K for Hit Up then W to chase on hit, ' +
        'F for IORI, tap again for each follow-up, Left Shift to dash, double-tap left or right ' +
        'to dash on the ground or in the air, J to grab and throw, E to switch EX mode, ' +
        'motion commands for specials and supers. P to pause.',
    );
    expect(arenaControlsLabel(defaultControls(), true)).toBe(
      'Training arena. A and D to move, W to jump or double jump, S to crouch, ' +
        'hold back to guard, G to punch, H to kick, K for Hit Up then W to chase on hit, ' +
        'F for IORI, tap again for each follow-up, Left Shift to dash, double-tap left or right ' +
        'to dash on the ground or in the air, J to grab and throw, E to switch EX mode, ' +
        'motion commands for specials and supers. P to pause.' +
        ' Player 2 uses Left Arrow and Right Arrow to move, Up Arrow to jump or double jump, ' +
        'Down Arrow to crouch, hold back to guard, Comma to punch, Period to kick, Semicolon for ' +
        'Hit Up then Up Arrow to chase on hit, L for IORI, tap again for each follow-up, ' +
        'Right Shift to dash, double-tap left or right to dash on the ground or in the air, ' +
        'Slash to grab and throw, Quote to switch EX mode, and motion commands for specials and supers.',
    );
    const remapped = assign(
      defaultControls(),
      0,
      { device: 'keyboard', action: 'punch' },
      'KeyZ',
    ).config;
    expect(validControls(remapped)).toBe(true);
    const remappedLabel = arenaControlsLabel(remapped, false);
    expect(remappedLabel).toContain('Z to punch');
    expect(remappedLabel).not.toContain('G to punch');
    expect(remappedLabel).not.toContain('Player 2');
    const unbound = assign(
      defaultControls(),
      0,
      { device: 'keyboard', action: 'punch' },
      null,
    ).config;
    expect(validControls(unbound)).toBe(true);
    // Solo play merges 2P's keys, so a cleared 1P punch still describes
    // 2P's Comma; versus keeps the seats separate.
    expect(arenaControlsLabel(unbound, false)).toContain('Comma to punch');
    expect(arenaControlsLabel(unbound, true)).toContain('unbound to punch');
    // An unbound key reads in the current language, not as the English word.
    setLanguage('ja');
    try {
      const ja = arenaControlsLabel(unbound, true);
      expect(ja).toContain('未割り当て でパンチ');
      expect(ja).not.toContain('unbound');
    } finally {
      setLanguage('en');
    }
    expect(
      arenaControlsLabel(
        assign(unbound, 1, { device: 'keyboard', action: 'ex' }, 'KeyM').config,
        true,
      ),
    ).toContain('M to switch EX mode');
  });

  it('persists one complete scwu.controls value and restores it', () => {
    let config = defaultControls();
    config = assign(
      config,
      0,
      { device: 'keyboard', action: 'punch' },
      'KeyZ',
    ).config;
    config = assign(
      config,
      0,
      { device: 'keyboard', action: 'kick' },
      null,
    ).config;
    config = assign(config, 1, { device: 'pad', action: 'dash' }, 6).config;
    config = assign(config, 1, { device: 'slot' }, null).config;
    expect(validControls(config)).toBe(true);
    const writes: [string, string][] = [];
    saveControls((key, value) => void writes.push([key, value]), config);
    expect(writes).toEqual([[CONTROLS_KEY, JSON.stringify(config)]]);
    expect(CONTROLS_KEY).toBe('scwu.controls');
    const keys: string[] = [];
    const loaded = loadControls((key) => {
      keys.push(key);
      return writes[0][1];
    });
    expect(keys).toEqual(['scwu.controls']);
    expect(loaded).toEqual(config);
    // The loaded value is a fresh copy, not the parsed object graph.
    loaded[0].keys.punch = 'KeyQ';
    expect(config[0].keys.punch).toBe('KeyZ');
  });

  it('loads fresh defaults for absent, malformed or throwing storage, without writing', () => {
    expect(loadControls(() => null)).toEqual(defaultControls());
    expect(loadControls(() => '')).toEqual(defaultControls());
    expect(loadControls(() => 'not json')).toEqual(defaultControls());
    expect(
      loadControls(() => {
        throw new Error('denied');
      }),
    ).toEqual(defaultControls());
    const first = loadControls(() => null);
    const second = loadControls(() => null);
    expect(first).not.toBe(second);
    expect(first[0]).not.toBe(second[0]);
  });

  it('rejects every invalid stored shape with fresh defaults', () => {
    const invalid: [string, (config: Controls) => void][] = [
      [
        'unknown action key',
        (c) => Object.assign(c[0].keys, { guard: 'KeyZ' }),
      ],
      [
        'missing action key',
        (c) => delete (c[0].keys as Record<string, unknown>).punch,
      ],
      ['unknown button key', (c) => Object.assign(c[0].buttons, { guard: 0 })],
      [
        'duplicate key ownership',
        (c) => {
          c[1].keys.punch = 'KeyG';
        },
      ],
      [
        'duplicate pad button within a player',
        (c) => {
          c[0].buttons.punch = 0;
        },
      ],
      [
        'invalid slot',
        (c) => {
          c[0].slot = 2 as never;
        },
      ],
      [
        'duplicate slot',
        (c) => {
          c[1].slot = 0;
        },
      ],
      [
        'reserved key',
        (c) => {
          c[0].keys.punch = 'Escape';
        },
      ],
      [
        'empty code',
        (c) => {
          c[0].keys.punch = '';
        },
      ],
      [
        'button out of range',
        (c) => {
          c[0].buttons.punch = 8;
        },
      ],
      [
        'non-integer button',
        (c) => {
          c[0].buttons.punch = 1.5;
        },
      ],
      ['unknown top-level key', (c) => Object.assign(c[0], { extra: 1 })],
    ];
    for (const [name, spoil] of invalid) {
      const config = defaultControls();
      spoil(config);
      expect(validControls(config), name).toBe(false);
      expect(
        loadControls(() => JSON.stringify(config)),
        name,
      ).toEqual(defaultControls());
    }
    expect(loadControls(() => JSON.stringify([defaultControls()[0]]))).toEqual(
      defaultControls(),
    );
    expect(loadControls(() => '"just a string"')).toEqual(defaultControls());
    // Explicit nulls stay valid, and the same button on both pads is fine
    // (the defaults themselves already share every button).
    const withNulls = defaultControls();
    withNulls[0].keys.punch = null;
    withNulls[0].slot = null;
    expect(validControls(withNulls)).toBe(true);
    expect(loadControls(() => JSON.stringify(withNulls))).toEqual(withNulls);
  });

  it('swallows a failed write, leaving the config usable', () => {
    expect(() =>
      saveControls(() => {
        throw new Error('quota exceeded');
      }, defaultControls()),
    ).not.toThrow();
  });
});
