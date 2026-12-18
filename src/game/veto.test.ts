import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Match } from './match';
import type { Input } from './matchTypes';
import { playing, scriptsOf } from './testing';

// HPA-1010: a command whose move opens with a `veto` event is refused while the
// variable it reads passes, before it can leave the move the fighter plays. It
// is written for any fighter and tested here on RYUKO's FIRE (command 6, whose
// level a punch's cancel window accepts) with a veto of the test's own, apart
// from DELTA, whose supers use it (deltaSupers.test.ts).
const FIRE = 226;
const COMMAND = 6;
// Player variable 20, read as a `test` event reads it (selector 0x40 + 20).
const VARIABLE = 20;
const VETO = {
  t: 0,
  op: 'veto',
  selector: 0x40 + VARIABLE,
  compare: 2,
  value: 0,
};

beforeAll(() => {
  scriptsOf('ryuko')[FIRE].events.unshift(VETO as never);
});
afterAll(() => {
  scriptsOf('ryuko')[FIRE].events.shift();
});

// RYUKO (on side `side`) next to KIKI, past the intro, with the veto on or off.
function duel(side: 0 | 1, vetoed: boolean) {
  const match = new Match(
    'practice',
    false,
    3,
    side ? ['kiki', 'ryuko'] : ['ryuko', 'kiki'],
  );
  while (match.roundTicks <= match.fightTick) match.step({}, {});
  const f = match.fighters[side];
  const other = match.fighters[1 - side];
  other.x = f.x + 70 * f.facing;
  f.stock = f.maxStock;
  f.variables[VARIABLE] = Number(vetoed);
  const step = (mine: Input = {}) =>
    side ? match.step({}, mine) : match.step(mine, {});
  return { match, f, other, step };
}

// The ticks until a punch that connects leaves RYUKO idle, with the command
// entered when it has, and what he played.
function punch(side: 0 | 1, vetoed: boolean, command?: number) {
  const d = duel(side, vetoed);
  d.step({ punch: true });
  const seen: unknown[] = [];
  let sent = false;
  for (let t = 1; t < 200; t++) {
    const send: boolean = command !== undefined && !sent && d.f.contact === 2;
    sent ||= send;
    d.step(send ? { command } : {});
    if (seen.at(-1) !== playing(d.f)) seen.push(playing(d.f));
    if (d.f.action === 'idle')
      return { t, seen, sent: command === undefined || sent, d };
  }
  throw new Error('never idle');
}

describe.each([0, 1] as const)(
  'a command with a veto, as player %i',
  (side) => {
    it('enters its move when the variable does not pass, from his feet and from a punch’s cancel window', () => {
      const free = duel(side, false);
      free.step({ command: COMMAND });
      expect(playing(free.f)).toBe(FIRE);
      const cancelled = punch(side, false, COMMAND);
      expect(cancelled.sent).toBe(true);
      expect(cancelled.seen).toContain(FIRE);
    });

    it('refuses it while it passes: nothing is entered from his feet, and he is no tick in the move', () => {
      const d = duel(side, true);
      const stock = d.f.stock;
      for (let t = 0; t < 60; t++) {
        d.step(t === 0 ? { command: COMMAND } : {});
        expect(playing(d.f), String(t)).toBe('idle');
      }
      expect(d.f.stock).toBe(stock);
      // The presses are used up: no direction of the motion is left in his
      // history, only the buttons that were held (which press nothing again).
      expect(d.match.history[side].every((word) => (word & 15) === 0)).toBe(
        true,
      );
    });

    it('leaves a punch’s recovery as it was: it is not cancelled, and its window is not spent', () => {
      const plain = punch(side, true);
      const typed = punch(side, true, COMMAND);
      expect(typed.sent).toBe(true);
      expect(typed.t).toBe(plain.t);
      expect(typed.seen).toEqual(plain.seen);
      expect(typed.seen).not.toContain(FIRE);
      // The window's contact is still there for the next command, which enters.
      const again = duel(side, true);
      again.step({ punch: true });
      let t = 0;
      for (; t < 100 && again.f.contact !== 2; t++) again.step();
      expect(again.f.contact).toBe(2);
      again.step({ command: COMMAND });
      expect(again.f.contact).toBe(2);
      again.f.variables[VARIABLE] = 0;
      again.step({ command: 5 });
      expect(again.f.action).toBe('script');
    });

    it('does not let a refused press enter anything else: nor later, as the variable stops passing', () => {
      const d = duel(side, true);
      d.step({ command: COMMAND });
      d.f.variables[VARIABLE] = 0;
      for (let t = 0; t < 60; t++) {
        d.step();
        expect(playing(d.f), String(t)).toBe('idle');
      }
    });
  },
);
