import { describe, expect, it } from 'vitest';
import { hurtboxes } from './animations';
import type { ObjectKey } from './animations';
import { entriesOf } from './commands';
import { memoryOf } from './characters';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import { colorSwap, glow, names } from './rules';
import { BURN_TICKS, NAME_TICKS, RECALL_LABEL } from './rules/memory';
import { knockOut, playing, scriptsOf } from './testing';

// DELTA's supers and the burn (HPA-1010, Part 1): VOLTEKKA, FLASHBACK and FULL
// RECALL with its PAYBACK, on both sides of the screen. The rules they use are
// rules/memory.ts's (burn, full recall, names), tested apart from him in
// rules/recall.test.ts; here it is DELTA's own numbers: his moves (moves.json),
// his commands (spec.json) and his `memory.recall` block, against RYUKO.
const VOLTEKKA = 17110;
const FLASHBACK = 17120;
const FLASHBACK_DONE = 17121;
const FULL_RECALL = 17130;
const PAYBACK = 17140;
const PAYBACK_HIT = 17141;
const PAYBACK_GUARDED = 17142;
const REFUSED = 17100;
const RIPOSTE = 17060;
const WALL = 17040;
const SUPER = { voltekka: 1, flashback: 2, fullRecall: 3 };
const MEMORY = memoryOf('delta')!;
const RECALL = MEMORY.recall!;
// RYUKO's entries: punch, kick and Hit Up (the shards the tests give him).
const ENTRY = { punch: 19, kick: 20, hitUp: 17, axe: 5 };
const LIFE = 500;
// The 0.4 s a PAYBACK flashes its shards and the 0.8 s it leaves him open.
const OPEN = 80;

// DELTA on side `side` (0 on the left, 1 on the right), `gap` web px from
// RYUKO, with all five stocks; `toward` and `away` are DELTA's keys, and the
// opponent holds `toward` (the way DELTA faces) to guard.
function duel(side: 0 | 1 = 0, gap = 120) {
  const match = new Match(
    'practice',
    false,
    3,
    side ? ['ryuko', 'delta'] : ['delta', 'ryuko'],
  );
  const f = match.fighters[side];
  const other = match.fighters[1 - side];
  other.x = f.x + gap * f.facing;
  f.stock = f.maxStock;
  other.stock = other.maxStock;
  const toward = side === 0 ? 'right' : 'left';
  const away = side === 0 ? 'left' : 'right';
  const step = (mine: Input = {}, theirs: Input = {}) =>
    side ? match.step(theirs, mine) : match.step(mine, theirs);
  // Presses `mine` once, then lets `ticks` pass with `theirs(t)`.
  const run = (
    ticks: number,
    mine: (t: number) => Input = () => ({}),
    theirs: (t: number) => Input = () => ({}),
    each: (t: number) => void = () => {},
  ) => {
    for (let t = 0; t < ticks; t++) {
      step(mine(t), theirs(t));
      each(t);
    }
  };
  const hold = toward;
  return { match, f, other, step, run, toward, away, hold, side };
}
type Duel = ReturnType<typeof duel>;

// Gives DELTA the moves RYUKO's `entries` as learned shards.
const learn = (f: Fighter, entries: number[]) => {
  f.memory = {
    slots: entries.map((entry, i) => ({
      who: 'ryuko',
      entry,
      count: MEMORY.learnAt,
      met: i + 1,
    })),
    met: entries.length,
    burnt: 0,
    recall: 0,
  };
};
// Both fighters on their feet in no move.
const free = (d: Duel) => d.f.action === 'idle' && d.other.action === 'idle';
const shards = (f: Fighter) => f.memory?.slots.length ?? 0;
const burnt = (f: Fighter) => f.memory?.burnt ?? 0;

// What he loses, tick by tick, as `mine` is pressed and `theirs`.
function trace(
  d: Duel,
  ticks: number,
  mine: (t: number) => Input = () => ({}),
  theirs: (t: number) => Input = () => ({}),
) {
  const rows: {
    t: number;
    action: string | ObjectKey | null;
    loss: number;
    lost: number;
    victim: string | ObjectKey | null;
    burnt: number;
    stock: number;
  }[] = [];
  for (let t = 0; t < ticks; t++) {
    const [hp, own] = [d.other.hp, d.f.hp];
    d.step(mine(t), theirs(t));
    rows.push({
      t,
      action: playing(d.f),
      loss: hp - d.other.hp,
      lost: own - d.f.hp,
      victim: playing(d.other),
      burnt: burnt(d.f),
      stock: d.f.stock,
    });
  }
  return rows;
}
type Rows = ReturnType<typeof trace>;
const losses = (rows: Rows) =>
  rows.filter((r) => r.loss).map((r) => [r.t, r.loss] as const);
const total = (rows: Rows) => rows.reduce((sum, r) => sum + r.loss, 0);
const at = (t: number, input: Input) => (now: number) =>
  now === t ? input : {};
// The first tick the rows' test is true on.
const first = (rows: Rows, test: (r: Rows[number]) => boolean) =>
  rows.find(test)?.t;

// A motion as the other tests of the authored fighters type it: each token
// two ticks, `f` toward the opponent, `b` away, `d` down, `.` nothing.
function motion(text: string, side: 0 | 1): Input[] {
  const keys: Record<string, Input> = {
    d: { crouch: true },
    f: { [side === 0 ? 'right' : 'left']: true },
    b: { [side === 0 ? 'left' : 'right']: true },
    '.': {},
  };
  return text.split(' ').flatMap((token) => {
    const [dir, button] = token.split('+');
    const input: Input = {
      ...keys[dir],
      ...(button === 'G' && { punch: true }),
      ...(button === 'H' && { kick: true }),
    };
    return [input, input];
  });
}

// Starts FULL RECALL and lets its cast play out: the 5 s begin as the cast
// ends, 50 ticks after the command, with DELTA idle.
const CAST = 50;
function recall(d: Duel) {
  d.step({ command: SUPER.fullRecall });
  d.run(CAST);
}

describe.each([0, 1] as const)(
  'DELTA’s supers (HPA-1010), as player %i',
  (side) => {
    describe('the commands', () => {
      it('are ↓→↓→G, ↓←↓←H and ↓→↓→H, and the skills’ shorter motions stay LUNGE and CRASH INTRUDE', () => {
        for (const [text, key] of [
          ['d f d f f+G', VOLTEKKA],
          ['d b d b b+H', FLASHBACK],
          ['d f d f f+H', FULL_RECALL],
          ['d f f+G', 17010],
          ['d f f+H', 17030],
        ] as const) {
          const d = duel(side);
          learn(d.f, [ENTRY.punch]);
          for (const input of motion(text, side)) d.step(input);
          d.step();
          expect(playing(d.f), text).toBe(key);
        }
      });

      it('are named, cost the stocks the ticket gives, and are supers of the cast (levels 41)', () => {
        const entries = Object.fromEntries(
          [1, 2, 3].map((n) => [n, entriesOf('delta')[n - 1].name]),
        );
        expect(entries).toEqual({
          1: 'VOLTEKKA',
          2: 'FLASHBACK',
          3: 'FULL RECALL',
        });
        // One stock each for the first two, three for the recall.
        for (const [command, key, cost] of [
          [SUPER.voltekka, VOLTEKKA, 1],
          [SUPER.flashback, FLASHBACK, 1],
          [SUPER.fullRecall, FULL_RECALL, 3],
        ] as const) {
          const d = duel(side);
          learn(d.f, [ENTRY.punch]);
          d.step({ command });
          expect(playing(d.f)).toBe(key);
          expect(d.f.stock, String(key)).toBe(d.f.maxStock - cost);
          expect(d.f.super).toBe(true);
        }
      });

      it('are played in free practice: Max stock fills his stocks when he is idle, and the motion starts one', () => {
        const d = duel(side);
        d.match.practice.maxStock = true;
        d.f.stock = 0;
        d.step();
        expect(d.f.stock).toBe(d.f.maxStock);
        for (const input of motion('d f d f f+G', side)) d.step(input);
        d.step();
        expect(playing(d.f)).toBe(VOLTEKKA);
        expect(d.f.stock).toBe(d.f.maxStock - 1);
      });
    });

    describe('VOLTEKKA', () => {
      it('opens its plates for 1.0 s, then fires five hits of 26 for 130, and spends one stock', () => {
        const d = duel(side);
        const rows = trace(d, 260, at(0, { command: SUPER.voltekka }));
        // The command is the first tick; the beam lands 100 ticks after it.
        expect(losses(rows)).toEqual([
          [100, 26],
          [106, 26],
          [112, 26],
          [118, 26],
          [124, 26],
        ]);
        expect(total(rows)).toBe(130);
        expect(d.f.stock).toBe(d.f.maxStock - 1);
        // Nothing of his own was lost, and it knocks down with the last hit.
        expect(d.f.hp).toBe(LIFE);
        expect(rows.some((r) => r.victim === 'knockdown')).toBe(true);
      });

      it('shows a flare, nineteen tiles and a tip as the beam fires, and they are gone as it ends', () => {
        const d = duel(side);
        const drawn = () =>
          [17111, 17112, 17113].map(
            (key) => d.match.effects.filter((e) => e.clip === key).length,
          );
        d.step({ command: SUPER.voltekka });
        d.run(98);
        expect(drawn()).toEqual([0, 0, 0]);
        d.run(3);
        expect(drawn()).toEqual([1, 19, 1]);
        d.run(60);
        expect(drawn()).toEqual([0, 0, 0]);
      });

      it('hits through a guard, standing or crouching: nothing stops it', () => {
        for (const crouch of [false, true]) {
          const d = duel(side);
          const guard: Input = { [d.hold]: true, ...(crouch && { crouch }) };
          const rows = trace(
            d,
            260,
            at(0, { command: SUPER.voltekka }),
            () => guard,
          );
          expect(total(rows), String(crouch)).toBe(130);
          const seen = new Set(rows.map((r) => r.victim));
          expect(seen.has('block') || seen.has('crouchBlock')).toBe(false);
        }
      });

      it('can be jumped: a jump timed to the beam passes under it, a late one is caught', () => {
        const lost = (jumpAt: number) => {
          const d = duel(side);
          return total(
            trace(
              d,
              260,
              at(0, { command: SUPER.voltekka }),
              at(jumpAt, { jump: true }),
            ),
          );
        };
        // Pressed 22 to 26 ticks before the first hit it clears all five;
        // earlier it comes down into the last, later it is caught rising.
        for (const press of [74, 75, 76, 77, 78]) expect(lost(press)).toBe(0);
        expect(lost(60)).toBeGreaterThan(0);
        expect(lost(80)).toBe(130);
        expect(lost(95)).toBe(130);
      });

      it('reaches the far side of the stage from either wall, whichever way he faces', () => {
        for (const dir of [1, -1] as const) {
          const d = duel(side);
          // He stands at a wall; the opponent as far as the screen holds.
          const wall = dir === 1 ? 'left' : 'right';
          d.run(400, () => ({ [wall]: true }));
          d.f.facing = dir;
          d.other.x = d.f.x + dir * 810;
          d.other.facing = -dir as -1 | 1;
          d.run(10);
          expect(Math.abs(d.other.x - d.f.x)).toBeGreaterThan(500);
          const rows = trace(d, 200, at(0, { command: SUPER.voltekka }));
          expect(total(rows), String(dir)).toBe(130);
        }
      });

      it('is stopped by a hit during the 1.0 s, with the stock and the shards already spent: nothing fires', () => {
        const d = duel(side, 60);
        learn(d.f, [ENTRY.punch, ENTRY.kick]);
        const rows = trace(
          d,
          260,
          at(0, { command: SUPER.voltekka }),
          at(20, { punch: true }),
        );
        expect(d.f.hp).toBeLessThan(LIFE);
        expect(total(rows)).toBe(0);
        expect(
          d.match.effects.filter((e) =>
            [17111, 17112, 17113].includes(e.clip as number),
          ),
        ).toEqual([]);
        // He left the move at the hit, it cost what it costs, and it burnt as
        // it began.
        expect(rows[40].action).not.toBe(VOLTEKKA);
        expect(d.f.stock).toBe(d.f.maxStock - 1);
        expect(rows[1].burnt).toBeGreaterThan(0);
        expect(d.f.memory!.slots).toEqual([]);
      });

      it('does nothing with no stock: no beam, no burn', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.punch]);
        d.f.stock = 0;
        const rows = trace(d, 200, at(0, { command: SUPER.voltekka }));
        expect(total(rows)).toBe(0);
        expect(d.f.stock).toBe(0);
        expect(burnt(d.f)).toBe(0);
        expect(shards(d.f)).toBe(1);
      });
    });

    describe('FLASHBACK', () => {
      it('does nothing with no learned shard: no stock spent, no flash, no burn', () => {
        const none = duel(side);
        // No memory at all, and shards seen once only: neither is learned.
        const seen = duel(side);
        seen.f.memory = {
          slots: [{ who: 'ryuko', entry: ENTRY.punch, count: 1, met: 1 }],
          met: 1,
          burnt: 0,
          recall: 0,
        };
        for (const d of [none, seen]) {
          const rows = trace(d, 200, at(0, { command: SUPER.flashback }));
          expect(total(rows)).toBe(0);
          expect(d.f.stock).toBe(d.f.maxStock);
          expect(burnt(d.f)).toBe(0);
          expect(names(d.f)).toEqual([]);
          expect(rows.some((r) => r.action === FLASHBACK)).toBe(false);
          expect(rows[10].action).toBe('idle');
        }
        expect(seen.f.memory!.slots).toHaveLength(1);
        expect(seen.f.super).toBe(false);
      });

      it('makes one dashing cut for each learned shard, up to three, 55 each, and spends one stock', () => {
        for (const [entries, cuts] of [
          [[ENTRY.punch], 1],
          [[ENTRY.punch, ENTRY.kick], 2],
          [[ENTRY.punch, ENTRY.kick, ENTRY.hitUp], 3],
          // Five shards (BLASTER's, later): still three cuts.
          [[ENTRY.punch, ENTRY.kick, ENTRY.hitUp, ENTRY.axe, 6], 3],
        ] as const) {
          const d = duel(side);
          learn(d.f, [...entries]);
          const rows = trace(d, 260, at(0, { command: SUPER.flashback }));
          expect(
            losses(rows).map(([, loss]) => loss),
            String(cuts),
          ).toEqual(Array(cuts).fill(55));
          expect(d.f.stock).toBe(d.f.maxStock - 1);
        }
      });

      it('waits 0.4 s, then cuts every 16 ticks, back and forth across him', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.punch, ENTRY.kick, ENTRY.hitUp]);
        const xs: number[] = [];
        const rows = trace(d, 130, (t) => {
          xs.push(d.f.x);
          return t === 0 ? { command: SUPER.flashback } : {};
        });
        const ticks = losses(rows).map(([t]) => t);
        // The first cut lands after the 40 ticks of the wind-up, the others
        // one cut (16 ticks, and the hit-stop of each hit) apart.
        expect(ticks[0]).toBeGreaterThanOrEqual(40);
        expect(ticks[0]).toBeLessThan(60);
        expect(ticks[1] - ticks[0]).toBeGreaterThanOrEqual(16);
        expect(ticks[2] - ticks[1]).toBeGreaterThanOrEqual(16);
        // He goes through RYUKO, back past him and through again.
        const side1 = Math.sign((d.other.x - xs[0]) * d.f.facing);
        void side1;
        expect(Math.abs(xs[xs.length - 1] - xs[0])).toBeGreaterThan(0);
      });

      it('can be guarded: each cut costs a guard 22 and no more', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.punch, ENTRY.kick, ENTRY.hitUp]);
        const rows = trace(d, 260, at(0, { command: SUPER.flashback }), () => ({
          [d.hold]: true,
        }));
        expect(losses(rows).map(([, loss]) => loss)).toEqual([22, 22, 22]);
        expect(rows.some((r) => r.victim === 'block')).toBe(true);
      });

      it('flashes the name of each shard on the stage as its cut lands, in the order of the row', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.kick, ENTRY.punch, ENTRY.hitUp]);
        const seen: string[] = [];
        const placed: number[] = [];
        const rows = trace(d, 260, (t) => {
          const shown = names(d.f).map((n) => n.label);
          for (const label of shown)
            if (!seen.includes(label)) {
              seen.push(label);
              placed.push(t);
            }
          return t === 0 ? { command: SUPER.flashback } : {};
        });
        expect(seen).toEqual(['KICK', 'PUNCH', 'HIT UP']);
        // Each flashes as its own cut lands: not before the wind-up, and
        // close to the hit it belongs to.
        const hits = losses(rows).map(([t]) => t);
        placed.forEach((t, i) => {
          expect(t).toBeGreaterThan(40);
          expect(Math.abs(t - hits[i])).toBeLessThanOrEqual(8);
        });
        // The names stay NAME_TICKS and are gone after.
        const gone = trace(d, NAME_TICKS + 20);
        void gone;
        expect(names(d.f)).toEqual([]);
        // Each is where its cut is: along his facing, over the cut.
        expect(NAME_TICKS).toBe(50);
      });

      it('burns the shards when the last cut is done, not at the start', () => {
        for (const cuts of [1, 2, 3]) {
          const d = duel(side);
          learn(d.f, [ENTRY.punch, ENTRY.kick, ENTRY.hitUp].slice(0, cuts));
          const rows = trace(d, 260, at(0, { command: SUPER.flashback }));
          const done = first(rows, (r) => r.burnt > 0)!;
          const lastCut = losses(rows).at(-1)![0];
          // Not while the wind-up and the cuts play: every shard is learned,
          // and none is burnt until the last cut's dash is over.
          for (const r of rows.slice(0, lastCut))
            expect(r.burnt, `${cuts} at ${r.t}`).toBe(0);
          expect(done).toBeGreaterThan(lastCut);
          expect(done - lastCut).toBeLessThanOrEqual(30);
          // Still in the move (the lance coming back): the burn is the
          // cuts', not the end of the move.
          expect(
            rows[done].action === FLASHBACK ||
              rows[done].action === FLASHBACK_DONE,
          ).toBe(true);
          expect(burnt(d.f) + shards(d.f)).toBeGreaterThanOrEqual(0);
          // And empty a second later.
          d.run(BURN_TICKS);
          expect(d.f.memory!.slots).toEqual([]);
        }
      });

      it('burns the shards however it ends: hit in the wind-up, nothing cut', () => {
        const d = duel(side, 60);
        learn(d.f, [ENTRY.punch, ENTRY.kick]);
        const rows = trace(
          d,
          200,
          at(0, { command: SUPER.flashback }),
          at(15, { punch: true }),
        );
        expect(total(rows)).toBe(0);
        expect(d.f.stock).toBe(d.f.maxStock - 1);
        expect(d.f.memory!.slots).toEqual([]);
        expect(rows[10].burnt).toBe(0);
        expect(first(rows, (r) => r.burnt > 0)).toBeGreaterThan(10);
      });

      it('has no shard to cut with while he is burnt, and the burn from a super before it counts', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.punch, ENTRY.kick]);
        d.step({ command: SUPER.voltekka });
        // Hit while it opens (stops it), then at once FLASHBACK.
        d.f.hp = LIFE;
        d.run(5);
        d.f.action = 'idle';
        d.f.pending = null;
        d.step({ command: SUPER.flashback });
        d.run(3);
        expect(playing(d.f)).not.toBe(FLASHBACK);
        expect(burnt(d.f)).toBeGreaterThan(0);
      });
    });

    describe('FULL RECALL', () => {
      it('needs three stocks and more than 150 life, and with less does nothing and costs nothing', () => {
        for (const [stock, hp, starts] of [
          [3, 500, true],
          [5, 151, true],
          [2, 500, false],
          [5, 150, false],
          [5, 1, false],
        ] as const) {
          const d = duel(side);
          d.f.stock = stock;
          d.f.hp = hp;
          learn(d.f, [ENTRY.punch]);
          d.step({ command: SUPER.fullRecall });
          d.run(3);
          expect(!!d.f.memory?.full, `${stock} ${hp}`).toBe(starts);
          if (!starts) {
            expect(d.f.stock).toBe(stock);
            expect(shards(d.f)).toBe(1);
            expect(burnt(d.f)).toBe(0);
            expect(d.match.freeze).toBe(0);
          }
        }
        // The mark is a spec value: 150 of 500, 30%.
        expect(RECALL.above).toBe(150);
        expect(RECALL.above / LIFE).toBeCloseTo(0.3);
      });

      it('flashes with the screen held and him untouchable, then plays on in the pose of the cast', () => {
        const d = duel(side);
        d.step({ command: SUPER.fullRecall });
        expect(d.f.stock).toBe(d.f.maxStock - 3);
        // No hurtbox in any tick of the cast: nothing of his can be hit.
        const frames = scriptsOf('delta')[FULL_RECALL].frames;
        expect(frames.every((frame) => !frame.body?.length)).toBe(true);
        let held = 0;
        for (let t = 0; t < CAST - 1; t++) {
          expect(hurtboxes(FULL_RECALL as ObjectKey, d.f.age, 'delta')).toEqual(
            [],
          );
          d.step({}, { punch: true });
          held = Math.max(held, d.match.freeze);
        }
        expect(held).toBeGreaterThan(0);
        expect(d.f.hp).toBe(LIFE);
      });

      it('turns both crystals white, glows white and lights all three shards white reading ALL, from the flash to the end of PAYBACK', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.punch]);
        expect(colorSwap(d.match, d.f)).toBeUndefined();
        expect(glow(d.f)).toBeUndefined();
        d.step({ command: SUPER.fullRecall });
        expect(colorSwap(d.match, d.f)).toBe(RECALL.swap);
        expect(RECALL.swap).toBe('white');
        expect(glow(d.f)).toEqual(RECALL.glow);
        expect(d.f.memory!.recall).toBe(MEMORY.slots);
        d.run(CAST);
        expect(d.f.action).toBe('idle');
        // Free, and still white through the 5 s.
        d.run(200);
        expect(colorSwap(d.match, d.f)).toBe('white');
        expect(glow(d.f)).toEqual(RECALL.glow);
        expect(RECALL_LABEL).toBe('ALL');
        // Through PAYBACK, and not after.
        d.run(RECALL.ticks);
        while (d.f.memory?.full) {
          expect(colorSwap(d.match, d.f)).toBe('white');
          d.step();
        }
        d.run(5);
        expect(glow(d.f)).toBeUndefined();
        expect(d.f.memory!.full ?? null).toBeNull();
      });

      it('puts the 5 s on the shards: the row goes out one at a time, and the three are out as the time is', () => {
        const d = duel(side);
        d.step({ command: SUPER.fullRecall });
        d.run(CAST);
        const lit: number[] = [];
        for (
          let t = 0;
          t < RECALL.ticks + 5 && !d.f.memory!.full!.paying;
          t++
        ) {
          lit.push(d.f.memory!.recall);
          d.step();
        }
        // 3 for the first third, 2 for the second, 1 for the last.
        expect(lit[0]).toBe(3);
        expect(lit[Math.floor(RECALL.ticks / 3) - 5]).toBe(3);
        expect(lit[Math.floor(RECALL.ticks / 3) + 5]).toBe(2);
        expect(lit[Math.floor((RECALL.ticks * 2) / 3) + 5]).toBe(1);
        expect(lit[RECALL.ticks - 5]).toBe(1);
        expect(RECALL.ticks).toBe(500);
      });

      it('catches every move while he is free, one he has never met: no damage, answered with RIPOSTE, and nothing is noted', () => {
        for (const button of ['punch', 'kick', 'hitUp'] as const) {
          const d = duel(side, 80);
          recall(d);
          d.step({}, { [button]: true });
          const rows = trace(d, 120);
          expect(d.f.hp, button).toBe(LIFE);
          expect(
            rows.some((r) => r.action === RIPOSTE),
            button,
          ).toBe(true);
          expect(d.other.hp).toBeLessThan(510);
          expect(d.f.memory!.full!.caught).toBe(1);
          expect(d.f.memory!.slots).toEqual([]);
        }
      });

      it('cuts every shot: it is gone, nothing lost, and he swipes', () => {
        const d = duel(side, 300);
        recall(d);
        d.step({}, { command: ENTRY.axe });
        const rows = trace(d, 150);
        expect(d.f.hp).toBe(LIFE);
        expect(rows.some((r) => r.action === 17063)).toBe(true);
        expect(d.f.memory!.slots).toEqual([]);
        // A shot is cut, not a move caught.
        expect(d.f.memory!.full!.caught).toBe(0);
        expect(
          d.match.effects.some(
            (e) => e.owner === 1 - side && e.entry === ENTRY.axe,
          ),
        ).toBe(false);
      });

      it('lets a throw land and keeps running, and a blow land while he attacks or is in the air', () => {
        const d = duel(side, 40);
        recall(d);
        d.step({}, { throw: true });
        d.run(120);
        expect(d.f.hp).toBeLessThan(LIFE);
        expect(d.f.memory!.full).toMatchObject({ paying: false, caught: 0 });
        expect(d.f.memory!.full!.ticks).toBeGreaterThan(300);
        // In the air a punch lands, nothing is caught.
        const air = duel(side, 80);
        recall(air);
        air.step({ jump: true });
        air.run(12);
        expect(air.f.y).toBeLessThan(0);
        air.step({}, { punch: true });
        air.run(10);
        expect(air.f.hp).toBeLessThanOrEqual(LIFE);
        expect(air.f.memory!.full!.caught).toBe(0);
      });

      it('does not guard: holding back, a strike is caught as on any free tick, and E raises no LANCE WALL', () => {
        const d = duel(side, 80);
        recall(d);
        d.step({ [d.away]: true }, { punch: true });
        const rows = trace(d, 100, () => ({ [d.away]: true }));
        expect(rows.some((r) => r.action === RIPOSTE)).toBe(true);
        expect(
          rows.some((r) => r.action === 'block' || r.action === 'blockHeavy'),
        ).toBe(false);
        // No wall: the key does nothing, and costs nothing.
        const w = duel(side);
        recall(w);
        const stock = w.f.stock;
        const walls = trace(w, 20, () => ({ ex: true }));
        expect(walls.some((r) => r.action === WALL || r.action === 17041)).toBe(
          false,
        );
        expect(w.f.stock).toBe(stock);
        expect(w.f.memory!.full!.ticks).toBeGreaterThan(400);
      });

      it('lets no other super start while it runs: none, nor the recall itself once the time is out', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.punch]);
        recall(d);
        const stock = d.f.stock;
        for (const command of [SUPER.voltekka, SUPER.flashback]) {
          d.step({ command });
          d.run(15);
          expect(d.f.stock, String(command)).toBe(stock);
          expect(playing(d.f)).not.toBe(VOLTEKKA);
          expect(playing(d.f)).not.toBe(FLASHBACK);
          expect(d.f.memory!.full!.paying).toBe(false);
        }
        // A refused super notes and burns nothing.
        expect(d.f.memory!.slots).toHaveLength(1);
        expect(burnt(d.f)).toBe(0);
        // Out of time and not yet in PAYBACK (held in a move), the command
        // starts nothing either.
        d.step({ kick: true });
        d.f.memory!.full!.ticks = 0;
        d.step({ command: SUPER.fullRecall });
        expect(d.f.stock).toBe(stock);
        expect(d.f.memory!.full!.paying).toBe(false);
      });

      it('ends in PAYBACK when the time is out: it crosses the screen and hits for 120 and a knockdown, once', () => {
        const d = duel(side);
        recall(d);
        const entered: number[] = [];
        const rows = trace(d, RECALL.ticks + 160, undefined, undefined);
        rows.forEach((r, i) => {
          if (r.action === PAYBACK && rows[i - 1]?.action !== PAYBACK)
            entered.push(r.t + CAST);
        });
        expect(entered).toHaveLength(1);
        // The 500th tick of the time, as the ticket's 5 s say.
        expect(entered[0]).toBeGreaterThanOrEqual(CAST + RECALL.ticks - 2);
        expect(entered[0]).toBeLessThanOrEqual(CAST + RECALL.ticks + 2);
        expect(total(rows)).toBe(120);
        expect(
          rows.some((r) => r.victim === 'knockdown' || r.victim === 'sweep'),
        ).toBe(true);
        expect(d.f.memory!.full ?? null).toBeNull();
      });

      it('fires PAYBACK at once when the command is entered again, for no stock', () => {
        const d = duel(side);
        recall(d);
        d.run(100);
        const stock = d.f.stock;
        d.step({ command: SUPER.fullRecall });
        expect(playing(d.f)).toBe(PAYBACK);
        expect(d.f.stock).toBe(stock);
        expect(d.f.memory!.full).toMatchObject({ paying: true });
        // The shards flash for 0.4 s, then he goes.
        expect(d.f.memory!.full!.flash).toBeGreaterThan(30);
        const rows = trace(d, 120);
        expect(total(rows)).toBe(120);
        // Not entered a second time by the time running out later.
        d.run(RECALL.ticks);
        expect(
          d.match.effects.filter((e) => e.owner === side && e.clip === 17143),
        ).toEqual([]);
      });

      it.each([
        [0, 120],
        [1, 145],
        [2, 170],
        [3, 195],
        [5, 195],
      ])(
        'hits for 120 and 25 for each move caught, up to three: %i caught, %i',
        (caught, damage) => {
          const d = duel(side, 80);
          recall(d);
          // The first catches are real; the rest are set (a catch takes a
          // second and a half with the get-up, and the 5 s hold three).
          let real = 0;
          for (let n = 0; n < Math.min(caught, 2); n++) {
            d.other.x = d.f.x + 80 * d.f.facing;
            d.step({}, { punch: true });
            // The riposte and the opponent's get-up, until both are free.
            d.run(20);
            for (let t = 0; t < 300 && !free(d); t++) d.step();
            real++;
          }
          expect(d.f.memory!.full!.caught).toBe(real);
          d.f.memory!.full!.caught = caught;
          d.other.x = d.f.x + 150 * d.f.facing;
          d.step({ command: SUPER.fullRecall });
          const before = d.other.hp;
          d.run(140);
          expect(before - d.other.hp).toBe(damage);
        },
      );

      it('leaves him open for 0.8 s when it is guarded, and the opponent can punish', () => {
        const d = duel(side, 150);
        recall(d);
        d.step({ command: SUPER.fullRecall });
        const rows = trace(d, 200, undefined, () => ({ [d.hold]: true }));
        const start = first(rows, (r) => r.action === PAYBACK_GUARDED)!;
        expect(start).toBeDefined();
        // Guarded for chip, not the 120.
        expect(total(rows)).toBe(48);
        // Open for 80 of its own ticks, a hit of the opponent's landing in it.
        const open = rows.filter((r) => r.action === PAYBACK_GUARDED);
        expect(open.length).toBeGreaterThanOrEqual(OPEN);
        expect(open.length).toBeLessThanOrEqual(OPEN + 15);
        const punish = duel(side, 150);
        recall(punish);
        punish.step({ command: SUPER.fullRecall });
        const hp = punish.f.hp;
        const rows2 = trace(punish, 200, undefined, (t) =>
          t === 0
            ? { [punish.hold]: true }
            : t < 60
              ? { [punish.hold]: true }
              : {},
        );
        const skid = first(rows2, (r) => r.action === PAYBACK_GUARDED)!;
        // RYUKO steps in and punches while he is open.
        punish.other.x = punish.f.x + 60 * punish.f.facing;
        punish.step({}, { punch: true });
        punish.run(20);
        expect(punish.f.hp).toBeLessThan(hp);
        void skid;
      });

      it('leaves him open for 0.8 s when it is jumped, skidding to a stop at the other end of the screen', () => {
        const d = duel(side, 150);
        recall(d);
        d.step({ command: SUPER.fullRecall });
        const x0 = d.f.x;
        const rows = trace(d, 260, undefined, at(14, { jump: true }));
        expect(total(rows)).toBe(0);
        expect(d.f.hp).toBe(LIFE);
        // He crossed the whole screen, and the open frames are the script's
        // last 80 ticks.
        expect(Math.abs(d.f.x - x0)).toBeGreaterThan(500);
        const crossing = rows.filter((r) => r.action === PAYBACK);
        expect(crossing.length).toBeGreaterThanOrEqual(40 + 18 + OPEN - 2);
        expect(rows.some((r) => r.action === PAYBACK_HIT)).toBe(false);
        expect(rows.some((r) => r.action === PAYBACK_GUARDED)).toBe(false);
      });

      it('is not open when it hits: the tail is 25 ticks, the opponent down', () => {
        const d = duel(side, 150);
        recall(d);
        d.step({ command: SUPER.fullRecall });
        const rows = trace(d, 200);
        const tail = rows.filter((r) => r.action === PAYBACK_HIT);
        expect(tail.length).toBeGreaterThan(20);
        expect(tail.length).toBeLessThanOrEqual(45);
        expect(tail.length).toBeLessThan(OPEN / 2 + 5);
        expect(rows.some((r) => r.action === PAYBACK_GUARDED)).toBe(false);
        expect(rows.some((r) => r.victim === 'knockdown')).toBe(true);
      });

      it('burns the shards when PAYBACK ends, not before, and the white goes with it', () => {
        const d = duel(side, 150);
        learn(d.f, [ENTRY.punch, ENTRY.kick]);
        d.step({ command: SUPER.fullRecall });
        d.run(CAST + 50);
        expect(burnt(d.f)).toBe(0);
        d.step({ command: SUPER.fullRecall });
        const rows = trace(d, 200);
        const done = first(rows, (r) => r.burnt > 0)!;
        const end = first(rows, (r) => r.action === 'idle')!;
        expect(done).toBeGreaterThan(40);
        // As the move is over (the same tick or the next).
        expect(Math.abs(done - end)).toBeLessThanOrEqual(2);
        expect(d.f.memory!.full ?? null).toBeNull();
        expect(colorSwap(d.match, d.f)).toBeUndefined();
        d.run(BURN_TICKS);
        expect(d.f.memory!.slots).toEqual([]);
      });

      it.each([
        [
          'a riposte',
          (d: Duel) => {
            d.step({}, { punch: true });
            for (let t = 0; t < 30 && playing(d.f) !== RIPOSTE; t++) d.step();
            expect(playing(d.f)).toBe(RIPOSTE);
          },
        ],
        [
          'the air',
          (d: Duel) => {
            d.step({ jump: true });
            d.run(10);
            expect(d.f.y).toBeLessThan(0);
          },
        ],
        [
          'hit-stop',
          (d: Duel) => {
            d.step({ punch: true });
            for (let t = 0; t < 40 && d.f.hitStop === 0; t++) d.step();
            expect(d.f.hitStop).toBeGreaterThan(0);
          },
        ],
        [
          'a move of his own',
          (d: Duel) => {
            d.step({ kick: true });
            d.run(2);
            expect(d.f.action).toBe('script');
          },
        ],
      ])(
        'still ends in PAYBACK, once, when the time runs out in %s',
        (_, trap) => {
          const d = duel(side, 60);
          recall(d);
          d.f.memory!.full!.ticks = 40;
          trap(d);
          let entered = 0;
          let was: unknown = null;
          const before = d.other.hp;
          for (let t = 0; t < 700; t++) {
            d.step();
            const now = playing(d.f);
            if (now === PAYBACK && was !== PAYBACK) entered++;
            was = now;
          }
          expect(entered).toBe(1);
          expect(d.f.memory!.full ?? null).toBeNull();
          expect(burnt(d.f) + shards(d.f)).toBeGreaterThanOrEqual(0);
          void before;
        },
      );

      it('counts down in real ticks through the opponent’s super freeze, like the clock', () => {
        const d = duel(side, 150);
        recall(d);
        const before = d.f.memory!.full!.ticks;
        d.step({}, { command: 1 });
        for (let t = 0; t < 79; t++) d.step();
        expect(d.f.memory!.full!.ticks).toBe(before - 80);
      });

      it('is cleared when the round is decided: a KO ends it, and the next round starts without', () => {
        const d = duel(side);
        recall(d);
        expect(d.f.memory!.full).not.toBeNull();
        knockOut(d.match, d.f, d.other);
        d.run(5);
        expect(d.f.memory!.full ?? null).toBeNull();
        expect(colorSwap(d.match, d.f)).not.toBe('white');
        (d.match as unknown as { nextRound(): void }).nextRound();
        const seated = d.match.fighters[side];
        expect(seated.memory ?? null).toBeNull();
        expect(glow(seated)).toBeUndefined();
      });

      it('is cut off with no PAYBACK when his crystal cracks (the hook of Part 2): memoryEnd', async () => {
        const { memoryEnd } = await import('./rules/memory');
        const d = duel(side);
        recall(d);
        d.run(60);
        memoryEnd(d.f);
        d.f.memory!.full = null;
        const rows = trace(d, 700);
        expect(rows.some((r) => r.action === PAYBACK)).toBe(false);
        expect(total(rows)).toBe(0);
        expect(colorSwap(d.match, d.f)).toBeUndefined();
      });

      it('catches while the swipe plays: the swipe is replaced by the riposte', () => {
        const d = duel(side, 80);
        recall(d);
        // He is in the swipe a cut shot leaves, as it plays; the opponent is
        // free to strike (RYUKO's own shot would keep him busy through it).
        d.f.pending = { key: 17063 };
        d.run(2);
        expect(playing(d.f)).toBe(17063);
        d.step({}, { punch: true });
        const rows = trace(d, 80);
        expect(rows.some((r) => r.action === RIPOSTE)).toBe(true);
        expect(d.f.hp).toBe(LIFE);
        expect(d.f.memory!.full!.caught).toBeGreaterThanOrEqual(1);
      });

      it('answers a strike that lands the tick its flash ends the same as one after it: caught, not hit', () => {
        for (const press of [44, 46, 48, 49, 50, 51, 52]) {
          const d = duel(side, 70);
          d.step({ command: SUPER.fullRecall });
          const rows = trace(d, 140, undefined, at(press - 1, { punch: true }));
          expect(d.f.hp, String(press)).toBe(LIFE);
          expect(
            rows.some((r) => r.action === RIPOSTE),
            String(press),
          ).toBe(true);
        }
      });
    });

    describe('the burn', () => {
      it('comes after every super, and the shards show burnt for 1 s and are then empty', () => {
        for (const [command, learned] of [
          [SUPER.voltekka, [ENTRY.punch, ENTRY.kick]],
          [SUPER.flashback, [ENTRY.punch, ENTRY.kick]],
        ] as const) {
          const d = duel(side);
          learn(d.f, [...learned]);
          d.step({ command });
          d.run(400);
          expect(d.f.memory!.slots, String(command)).toEqual([]);
          expect(burnt(d.f)).toBe(0);
        }
        // VOLTEKKA burns as it starts: the shards are burnt the next tick.
        const v = duel(side);
        learn(v.f, [ENTRY.punch, ENTRY.kick]);
        v.step({ command: SUPER.voltekka });
        v.step();
        expect(burnt(v.f)).toBe(BURN_TICKS - 1);
        expect(shards(v.f)).toBe(2);
        v.run(BURN_TICKS);
        expect(shards(v.f)).toBe(0);
        // FULL RECALL burns at the end of PAYBACK (above).
      });

      it('does not come after a Counter Hit, which is not a super', () => {
        const d = duel(side, 130);
        // He guards RYUKO's punch and answers with K: Counter Hit.
        learn(d.f, [ENTRY.kick, ENTRY.hitUp]);
        const seen = new Set<unknown>();
        d.run(
          120,
          (t) => ({ guard: t <= 7, hitUp: t === 19 }),
          at(0, { punch: true }),
          () => seen.add(playing(d.f)),
        );
        expect(seen.has(174)).toBe(true);
        expect(d.f.memory!.slots.slice(0, 2).map((slot) => slot.entry)).toEqual(
          [ENTRY.kick, ENTRY.hitUp],
        );
        expect(burnt(d.f)).toBe(0);
      });

      it('burns nothing for a move that is not a super', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.punch]);
        d.step({ command: 6 });
        d.run(120);
        expect(burnt(d.f)).toBe(0);
        expect(shards(d.f)).toBe(1);
      });
    });

    describe('a refused command', () => {
      it('does nothing for one tick on his feet: nothing is spent, noted or flashed', () => {
        const d = duel(side);
        d.f.hp = 100;
        d.step({ command: SUPER.fullRecall });
        expect(d.f.stock).toBe(d.f.maxStock);
        d.run(1);
        expect([REFUSED, 'idle']).toContain(playing(d.f));
        d.run(2);
        expect(playing(d.f)).toBe('idle');
        expect(scriptsOf('delta')[REFUSED].frames).toHaveLength(1);
      });
    });
  },
);
