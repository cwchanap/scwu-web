import { describe, expect, it } from 'vitest';
import type { Control } from './match';
import {
  BINDINGS,
  boundKey,
  InputStream,
  mergeInput,
  samplePad,
} from './input';

// A standard-mapping pad snapshot: the pressed button indexes and the two
// stick axes, every other button present and released.
const pad = (
  pressed: number[] = [],
  [x, y]: [number, number] = [0, 0],
  mapping = 'standard',
  index = 0,
) => ({
  index,
  mapping,
  buttons: Array.from({ length: 17 }, (_, button) => ({
    pressed: pressed.includes(button),
  })),
  axes: [x, y],
});

const stream = (player: 0 | 1 = 0) => new InputStream(BINDINGS[player]);

describe('BINDINGS', () => {
  it('binds the players’ eleven keys and eleven standard-pad controls', () => {
    expect(BINDINGS[0].slot).toBe(0);
    expect(BINDINGS[1].slot).toBe(1);
    expect(BINDINGS[0].keys).toEqual({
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
    expect(BINDINGS[1].keys).toEqual({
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
    expect(Object.keys(BINDINGS[0].keys)).toHaveLength(11);
    expect(Object.keys(BINDINGS[1].keys)).toHaveLength(11);
    expect(BINDINGS[0].pad.map(({ control }) => control)).toEqual([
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
      start: false,
      view: false,
    });
    const compat = samplePad(pad([2], [0, 0], ''));
    expect(compat.standard).toBe(false);
    expect(compat.input).toEqual({});
    // Start (9) and View (8) are system buttons, not gameplay bits.
    expect(samplePad(pad([9, 8])).input).toEqual({});
    expect(samplePad(pad([9])).start).toBe(true);
    expect(samplePad(pad([8])).view).toBe(true);
    expect(samplePad(pad([9])).view).toBe(false);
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
      start: false,
      view: false,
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

  it('keeps Start and View edges apart from gameplay clears', () => {
    const input = stream(0);
    input.pad(pad([], [0, 0], 'standard', 0));
    expect(input.system()).toEqual({ start: false, view: false });
    input.pad(pad([9], [0, 0], 'standard', 0));
    expect(input.read()).toEqual({});
    expect(input.system()).toEqual({ start: true, view: false });
    expect(input.system()).toEqual({ start: false, view: false });
    // A held Start is not a new press across a menu open or close.
    input.clear();
    expect(input.system()).toEqual({ start: false, view: false });
    input.pad(pad([9], [0, 0], 'standard', 0));
    expect(input.system()).toEqual({ start: false, view: false });
    input.pad(pad([], [0, 0], 'standard', 0));
    input.pad(pad([9], [0, 0], 'standard', 0));
    expect(input.system()).toEqual({ start: true, view: false });
    input.pad(pad([9, 8], [0, 0], 'standard', 0));
    expect(input.system()).toEqual({ start: false, view: true });
  });

  it('seeds Start and View on reconnect without an edge', () => {
    const input = stream(0);
    input.pad(pad([], [0, 0], 'standard', 0));
    input.pad(null);
    input.pad(pad([9, 8], [0, 0], 'standard', 0));
    expect(input.system()).toEqual({ start: false, view: false });
    input.pad(pad([], [0, 0], 'standard', 0));
    input.pad(pad([9], [0, 0], 'standard', 0));
    expect(input.system()).toEqual({ start: true, view: false });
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
