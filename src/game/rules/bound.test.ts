import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Who } from '../characters';
import { Match } from '../match';
import { enter, made, playing, scriptsOf } from '../testing';
import { timedHidden } from './timed';

// HPA-1267, HPA-1269: an object bound to its owner's move or timed state
// (rules/bound.ts), played through tiny moves that only these tests give two
// fighters (RYUKO and KIKI), so the rule is checked on its own, with nothing of
// TOPPA's in it. What binds is the object's own `bind` event: with `state` 1 to
// the state, without to the move.
const WHOSE: Who[] = ['ryuko', 'kiki'];
const TIED = 99201; // an object that lives on, bound to its owner's state
const HELD = 99202; // an object that lives on, bound to its owner's move
const GLOW = 99203; // starts a state of 20 ticks and spawns TIED
const BARE = 99204; // spawns TIED with no state to hold it
const LONG = 99205; // spawns HELD, then plays 60 ticks
const OTHER = 99206; // a move that is not LONG
const SCRIPTS = [TIED, HELD, GLOW, BARE, LONG, OTHER];

const spawn = (action: number) => ({
  t: 1,
  op: 'spawn',
  flags: 5,
  action,
  offset: 0,
  x: 0,
  y: 0,
  slot: 0,
  z: 50,
  busy: 0,
  busyOffset: 0,
});

beforeAll(() => {
  for (const who of WHOSE) {
    const data = scriptsOf(who);
    data[TIED] = made(who, [4], [{ t: 0, op: 'bind', state: 1 }], 0);
    data[HELD] = made(who, [4], [{ t: 0, op: 'bind' }], 0);
    // The events run on a move's second tick; the state comes first, so it is
    // on as the object spawns.
    data[GLOW] = made(
      who,
      [3],
      [{ t: 1, op: 'state', ticks: 20 }, spawn(TIED)],
    );
    data[BARE] = made(who, [3], [spawn(TIED)]);
    data[LONG] = made(who, [60], [spawn(HELD)]);
    data[OTHER] = made(who, [60], []);
  }
});

afterAll(() => {
  // The test files share one module graph (isolate is off).
  for (const who of WHOSE)
    for (const key of SCRIPTS) delete scriptsOf(who)[key];
});

function duel() {
  const match = new Match('practice', false, 3, ['ryuko', 'kiki']);
  const [f, other] = match.fighters;
  other.x = f.x + 400;
  const count = (clip: number) =>
    match.effects.filter((e) => e.clip === clip).length;
  const step = () => match.step({}, {});
  // Steps until `done`, failing rather than hanging when it never comes.
  const until = (done: () => boolean, ticks = 1000) => {
    for (let t = 0; t < ticks && !done(); t++) step();
    expect(done()).toBe(true);
  };
  return { match, f, count, step, until };
}

describe('an object bound to its owner (HPA-1267, HPA-1269)', () => {
  it("bound to the state with `state` 1: lives while its owner's state runs, past the move, and goes the step after it ends", () => {
    const d = duel();
    enter(d.match, d.f, GLOW);
    d.until(() => d.count(TIED) > 0);
    expect(d.f.timed).not.toBeNull();
    // The move is over after three ticks, the state is not.
    for (let t = 0; t < 10; t++) d.step();
    expect(playing(d.f)).not.toBe(GLOW);
    expect(d.count(TIED)).toBe(1);
    for (let t = 0; t < 1000 && d.f.timed; t++) {
      expect(d.count(TIED)).toBe(1);
      d.step();
    }
    expect(d.f.timed).toBeNull();
    d.step();
    expect(d.count(TIED)).toBe(0);
  });

  it('blinks out with its state’s warning, and not when bound to the move', () => {
    const d = duel();
    enter(d.match, d.f, GLOW);
    d.until(() => d.count(TIED) > 0);
    const tied = d.match.effects.find((e) => e.clip === TIED)!;
    const hidden = (ticks: number | null) => {
      d.f.timed = { ticks };
      return timedHidden(tied, d.f);
    };
    expect([101, 100, 91, 90, 1].map(hidden)).toEqual([
      false,
      true,
      true,
      false,
      false,
    ]);
    expect(hidden(null)).toBe(false);
    d.f.timed = { ticks: 100 };
    expect(timedHidden({ ...tied, bound: LONG }, d.f)).toBe(false);
  });

  it('bound to the state while its owner has none: gone at its first step', () => {
    const d = duel();
    enter(d.match, d.f, BARE);
    d.until(() => d.count(TIED) > 0);
    expect(d.f.timed).toBeNull();
    d.step();
    d.step();
    expect(d.count(TIED)).toBe(0);
  });

  it('bound to the move without `state`: lives while its owner plays the move, gone once it plays another', () => {
    const d = duel();
    enter(d.match, d.f, LONG);
    d.until(() => d.count(HELD) > 0);
    for (let t = 0; t < 20; t++) d.step();
    expect(playing(d.f)).toBe(LONG);
    expect(d.count(HELD)).toBe(1);
    enter(d.match, d.f, OTHER);
    d.step();
    d.step();
    expect(d.count(HELD)).toBe(0);
  });
});
