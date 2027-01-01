import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CHARACTERS } from '../characters';
import type { Who } from '../characters';
import { Match } from '../match';
import type { Fighter, Input } from '../matchTypes';
import { enter, made, playing, scriptsOf } from '../testing';
import { colorSwap } from './index';
import {
  TIMED_LASTING,
  TIMED_OFF,
  TIMED_RUNNING,
  TIMED_VARIABLE,
  timedBegin,
  timedRead,
  timedStep,
  timedSwap,
} from './timed';

// HPA-1267: the timed state (rules/timed.ts), played through tiny moves that
// only these tests give two fighters (RYUKO and KIKI), so the rule is checked on
// its own, with nothing of TOPPA's in it. What a move writes is the `state`
// event; the state is read by a script's test of player variable 33.
const WHOSE: Who[] = ['ryuko', 'kiki'];
const FOR_30 = 99101; // puts its fighter in the state for 30 ticks
const FOR_50 = 99102; // ... for 50
const FOR_EVER = 99103; // ... until the round ends
const SEEN = 99104; // jumps to NONE as soon as the state is on
const NONE = 99105;
const SCRIPTS = [FOR_30, FOR_50, FOR_EVER, SEEN, NONE];

beforeAll(() => {
  for (const who of WHOSE) {
    const data = scriptsOf(who);
    // The event runs on the script's second tick, as a move's do.
    for (const [key, ticks] of [
      [FOR_30, 30],
      [FOR_50, 50],
      [FOR_EVER, 0],
    ])
      data[key] = made(who, [3], [{ t: 1, op: 'state', ticks }]);
    data[SEEN] = made(
      who,
      [5],
      [
        {
          t: 0,
          op: 'test',
          selector: 0x40 + TIMED_VARIABLE,
          compare: 2,
          value: 0,
          action: NONE,
          offset: 0,
        },
      ],
    );
    data[NONE] = made(who, [5], []);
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
  const step = (mine: Input = {}, theirs: Input = {}) =>
    match.step(mine, theirs);
  const idle = (ticks: number) => {
    for (let t = 0; t < ticks; t++) step();
  };
  // Starts `key` and steps to the end of the tick its event ran on.
  const begin = (key: number, who: Fighter = f) => {
    enter(match, who, key);
    do step();
    while (!who.timed && playing(who) === key);
  };
  return { match, f, other, step, idle, begin };
}

describe('the timed state (HPA-1267)', () => {
  it('starts with none, and a move puts its fighter in it', () => {
    const d = duel();
    expect(d.f.timed).toBeNull();
    d.begin(FOR_30);
    expect(d.f.timed).not.toBeNull();
    expect(d.f.timed).toEqual({ ticks: 30 });
  });

  it('runs for exactly its ticks, counting the tick its event ran on', () => {
    const d = duel();
    d.begin(FOR_30);
    let on = 1;
    while (d.f.timed) {
      d.step();
      if (d.f.timed) on++;
    }
    expect(on).toBe(30);
  });

  it('is the fighter own: the other fighter is not in it', () => {
    const d = duel();
    d.begin(FOR_30);
    expect(d.other.timed).toBeNull();
    d.begin(FOR_50, d.other);
    expect(d.other.timed).toEqual({ ticks: 50 });
    d.idle(30);
    expect(d.f.timed).toBeNull();
    expect(d.other.timed).not.toBeNull();
  });

  it('puts a fighter in it again for a new count: starting over, not adding', () => {
    const d = duel();
    d.begin(FOR_30);
    d.idle(10);
    expect(d.f.timed).toEqual({ ticks: 20 });
    d.begin(FOR_50);
    expect(d.f.timed).toEqual({ ticks: 50 });
    d.begin(FOR_30);
    expect(d.f.timed).toEqual({ ticks: 30 });
  });

  it('lasts to the round end with no ticks, and an earlier count gives way to it', () => {
    const d = duel();
    d.begin(FOR_EVER);
    expect(d.f.timed).toEqual({ ticks: null });
    d.idle(1000);
    expect(d.f.timed).toEqual({ ticks: null });
    d.begin(FOR_30);
    expect(d.f.timed).toEqual({ ticks: 30 });
    d.begin(FOR_EVER);
    d.idle(40);
    expect(d.f.timed).not.toBeNull();
  });

  it('reads to a move as player variable 33: 0 off, 1 running, 2 lasting', () => {
    const d = duel();
    expect(timedRead(d.f, TIMED_VARIABLE)).toBe(TIMED_OFF);
    d.begin(FOR_30);
    expect(timedRead(d.f, TIMED_VARIABLE)).toBe(TIMED_RUNNING);
    d.begin(FOR_EVER);
    expect(timedRead(d.f, TIMED_VARIABLE)).toBe(TIMED_LASTING);
    expect(timedRead(d.f, 10)).toBeUndefined();
    expect(timedRead(d.f, 32)).toBeUndefined();
    expect([TIMED_OFF, TIMED_RUNNING, TIMED_LASTING]).toEqual([0, 1, 2]);
  });

  it("a script's test of the variable branches on it, off or on", () => {
    const d = duel();
    enter(d.match, d.f, SEEN);
    d.idle(1);
    expect(playing(d.f)).toBe(SEEN);
    d.begin(FOR_30);
    enter(d.match, d.f, SEEN);
    d.idle(1);
    expect(playing(d.f)).toBe(NONE);
  });

  it('ends at once when its fighter is out of life', () => {
    const d = duel();
    d.begin(FOR_EVER);
    d.f.hp = 0;
    d.step();
    expect(d.f.timed).toBeNull();
  });

  it('ends as the round is decided, whether its fighter wins or loses', () => {
    const d = duel();
    d.begin(FOR_EVER);
    d.begin(FOR_EVER, d.other);
    // Time over, a KO of the other side: a decided round.
    d.other.hp = 0;
    d.idle(3);
    expect(d.f.timed).toBeNull();
    expect(d.other.timed).toBeNull();
  });

  it('is gone with the round: the next one seats new fighters with none', () => {
    const d = duel();
    d.begin(FOR_EVER);
    d.begin(FOR_30, d.other);
    (d.match as unknown as { nextRound(): void }).nextRound();
    expect(d.match.fighters.map((x) => x.timed)).toEqual([null, null]);
  });

  describe('as the colour swap its fighter wears', () => {
    // The spec of a fighter that has one lists its swap by name (`stateSwap`):
    // here a made one, RYUKO's, taken away after.
    const swaps = { images: [], colors: { glow: [] }, state: 'glow' };
    beforeAll(() => {
      Object.assign(CHARACTERS.ryuko, { swaps });
    });
    afterAll(() => {
      delete (CHARACTERS.ryuko as { swaps?: unknown }).swaps;
    });

    it('shows while the state runs, blinking to its end, and is gone the tick it ends', () => {
      const d = duel();
      expect(colorSwap(d.match, d.f)).toBeUndefined();
      d.begin(FOR_30);
      expect(timedSwap(d.f)).toBe('glow');
      // Whole tenths of a second on and off, the last one on.
      const shown: Record<number, string | undefined> = {};
      while (d.f.timed) {
        shown[d.f.timed.ticks!] = colorSwap(d.match, d.f);
        d.step();
      }
      expect([20, 11].map((left) => shown[left])).toEqual([
        undefined,
        undefined,
      ]);
      expect([21, 10, 1].map((left) => shown[left])).toEqual(
        Array(3).fill('glow'),
      );
      expect(colorSwap(d.match, d.f)).toBeUndefined();
    });

    it('blinks only over a counted state’s last second', () => {
      const f = { who: 'ryuko', timed: { ticks: 101 } } as unknown as Fighter;
      expect(timedSwap(f)).toBe('glow');
      f.timed = { ticks: 100 };
      expect(timedSwap(f)).toBeUndefined();
      f.timed = { ticks: null };
      expect(timedSwap(f)).toBe('glow');
    });

    it('is none for a fighter whose spec names none', () => {
      const d = duel();
      d.begin(FOR_30, d.other);
      expect(d.other.timed).not.toBeNull();
      expect(timedSwap(d.other)).toBeUndefined();
      expect(colorSwap(d.match, d.other)).toBeUndefined();
    });
  });

  describe('as the rule module keeps it', () => {
    const owner = (hp = 100) =>
      ({ timed: null, hp, who: 'kiki' }) as unknown as Fighter;

    it('counts down and ends on its last tick', () => {
      const f = owner();
      timedBegin(f, 3);
      timedStep(f);
      timedStep(f);
      expect(f.timed).not.toBeNull();
      timedStep(f);
      expect(f.timed).toBeNull();
      timedStep(f);
      expect(f.timed).toBeNull();
    });

    it('lasts, until the round is decided', () => {
      const f = owner();
      timedBegin(f, 0);
      for (let t = 0; t < 5000; t++) timedStep(f);
      expect(f.timed).not.toBeNull();
      timedStep(f, true);
      expect(f.timed).toBeNull();
    });

    it('ends with its fighter out of life', () => {
      const f = owner(0);
      timedBegin(f, 100);
      timedStep(f);
      expect(f.timed).toBeNull();
    });
  });
});
