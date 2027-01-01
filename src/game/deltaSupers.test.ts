import { describe, expect, it } from 'vitest';
import {
  animationDuration,
  animationFrame,
  hurtboxes,
  script,
} from './animations';
import type { ObjectKey } from './animations';
import { entriesOf } from './commands';
import { ART_SCALE, memoryOf } from './characters';
import type { Who } from './characters';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import { colorSwap, glow, names } from './rules';
import {
  BURN_TICKS,
  memoryRow,
  memoryUnguarded,
  NAME_TICKS,
  RECALL_LABEL,
} from './rules/memory';
import { ROSTER } from './select';
import { scenarioOf, type Battle } from './story';
import { knockOut, playing, scriptsOf } from './testing';

// DELTA's supers, shard special and burn (HPA-1010, Part 1): VOLTEKKA, FLASHBACK and FULL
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
const RIPOSTE = 17060;
const WALL = 17040;
const CROSS_GUARD = 7;
const FLASHBACK_COMMAND = 2;
const SUPER = { voltekka: 1, fullRecall: 3, skyBreak: 10 };
const MEMORY = memoryOf('delta')!;
const RECALL = MEMORY.recall!;
// RYUKO's entries: punch, kick and Hit Up (the shards the tests give him).
const ENTRY = { punch: 19, kick: 20, hitUp: 17, axe: 5 };
const LIFE = 550;
// The ticks the cast's super flash takes before a super's own first pose.
const FLASH = 50;
// The 0.4 s a PAYBACK flashes its shards and the 0.8 s it leaves him open.
const OPEN = 80;

// DELTA on side `side` (0 on the left, 1 on the right), `gap` web px from
// RYUKO, with all five stocks; `toward` and `away` are DELTA's keys, and the
// opponent holds `toward` (the way DELTA faces) to guard.
function duel(side: 0 | 1 = 0, gap = 120, foe: Who = 'ryuko') {
  const match = new Match(
    'practice',
    false,
    3,
    side ? [foe, 'delta'] : ['delta', foe],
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
      ...(button === 'K' && { hitUp: true }),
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

it('protects DELTA through VOLTEKKA and 15 ticks after the beam ends', () => {
  const vulnerable = (tick: number) =>
    hurtboxes(VOLTEKKA as ObjectKey, tick, 'delta').length > 0;
  for (let t = 0; t < 45; t++) expect(vulnerable(t), String(t)).toBe(false);
  expect(vulnerable(45)).toBe(true);
});

describe.each([0, 1] as const)(
  'DELTA’s supers (HPA-1010), as player %i',
  (side) => {
    describe('the commands', () => {
      it.each(['f d f', 'f . d . f'])(
        'leaves DELTA open to a punch after %s without H',
        (keys) => {
          const d = duel(side, 120, 'saiba');
          d.f.stock = 1;
          const inputs = motion(keys, side);
          const rows = trace(
            d,
            60,
            (t) => inputs[t] ?? {},
            at(inputs.length + 4, { punch: true }),
          );
          expect(
            rows.some((r) => r.action === 17180 || r.action === 17181),
          ).toBe(false);
          expect(rows.every((r) => r.stock === 1)).toBe(true);
          expect(d.f.hp).toBeLessThan(LIFE);
          expect(total(rows)).toBe(0);
        },
      );

      it('separate the counters from longer motions, shorter specials and dashes', () => {
        for (const [text, key] of [
          ['d f d f f+G', VOLTEKKA],
          ['d b d b b+H', FLASHBACK],
          ['d f d f f+H', FULL_RECALL],
          ['d f f+G', 17010],
          ['d b b+H', 17016],
          ['d f f+H', 17030],
          ['f d b .+H', 17064],
          ['f d b+H', 17064],
          ['f d b b+H', 17064],
          ['f d f .+H', 17180],
          ['f d f+H', 17180],
          ['f d f f+H', 17180],
          ['f . d . f .+H', 17180],
          ['d f d f+H', FULL_RECALL],
          ['d b d b+H', FLASHBACK],
          ['f . f', 13],
          ['b . b', 14],
        ] as const) {
          const d = duel(side);
          learn(d.f, [ENTRY.punch]);
          for (const input of motion(text, side)) d.step(input);
          d.step();
          expect(playing(d.f), text).toBe(key);
        }
      });

      it.each([0, 1])(
        'keeps a forward walk out of the counter motions with %i stock',
        (stock) => {
          for (const [keys, move] of [
            ['d f f+H', 17030],
            ['d b b+H', 17016],
          ] as const) {
            for (const gap of [0, 8]) {
              const d = duel(side, 400);
              d.f.stock = stock;
              d.run(30, () => ({ [d.toward]: true }));
              d.run(gap);
              for (const input of motion(keys, side)) d.step(input);
              expect(playing(d.f), keys).toBe(move);
              expect(d.f.stock).toBe(stock);
            }
          }
        },
      );

      it('accepts a deliberate forward tap for either counter after walking', () => {
        for (const [last, move] of [
          ['b', 17064],
          ['f', 17180],
        ] as const) {
          const d = duel(side, 400);
          d.run(30, () => ({ [d.toward]: true }));
          d.run(15);
          for (const key of ['f', 'd', last]) {
            const input = motion(key, side)[0];
            d.run(8, () => input);
          }
          d.step({ kick: true });
          expect(playing(d.f)).toBe(move);
        }
      });

      it('keeps a walk out of the next explicit command', () => {
        for (const [command, move] of [
          [15, 17030],
          [11, 17016],
        ]) {
          const d = duel(side);
          d.run(8, () => ({ [d.toward]: true }));
          d.step({ command });
          expect(playing(d.f)).toBe(move);
          expect(d.f.stock).toBe(d.f.maxStock);
        }
      });

      it('distinguishes stock supers from the shard-only special', () => {
        const entries = Object.fromEntries(
          [1, 2, 3].map((n) => [n, entriesOf('delta')[n - 1].name]),
        );
        expect(entries).toEqual({
          1: 'VOLTEKKA',
          2: 'FLASHBACK',
          3: 'FULL RECALL',
        });
        for (const [command, key, cost] of [
          [SUPER.voltekka, VOLTEKKA, 1],
          [FLASHBACK_COMMAND, FLASHBACK, 0],
          [SUPER.skyBreak, 17180, 1],
          [SUPER.fullRecall, FULL_RECALL, 3],
        ] as const) {
          const d = duel(side);
          learn(d.f, [ENTRY.punch]);
          d.step({ command });
          expect(playing(d.f)).toBe(key);
          expect(d.f.stock, String(key)).toBe(d.f.maxStock - cost);
          expect(d.f.super).toBe(cost > 0);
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

    describe('SKY BREAK and CROSS GUARD', () => {
      it('sounds every SKY BREAK impact and lets SAIBA cry out while held', () => {
        const d = duel(side, 120, 'saiba');
        const inputs = motion('f d f .+H', side);
        const impacts: number[] = [];
        const reactions: number[] = [];
        const hits: number[] = [];
        let hp = d.other.hp;
        d.run(
          480,
          (t) => inputs[t] ?? {},
          at(inputs.length + 4, { punch: true }),
          (t) => {
            if (d.other.hp < hp) hits.push(t);
            hp = d.other.hp;
            for (const { owner, index } of d.match.sounds) {
              if (owner === side && (index === 31 || index === 32))
                impacts.push(t);
              if (owner !== side && [1, 14, 15, 16].includes(index)) {
                reactions.push(index);
                if (d.other.hitStop === -1) expect(t).toBe(hits.at(-1));
              }
            }
          },
        );
        expect(hits).toHaveLength(8);
        expect(impacts).toEqual(hits);
        expect(reactions).toEqual([1, 14, 1, 14, 1, 14, 1, 15]);
      });

      it('only commits SKY BREAK on contact and holds the striker for the dive', () => {
        const d = duel(side);
        d.f.stock = 1;
        const rows = trace(
          d,
          580,
          at(0, { command: SUPER.skyBreak }),
          at(1, { punch: true }),
        );
        const start = first(rows, (r) => r.action === 17181);
        expect(start).toBe(9);
        expect(rows[12].victim).toBe('superHeld');
        expect(rows.filter((r) => r.action === 17181)).toHaveLength(513);
        expect(losses(rows)).toEqual([
          [9 + 24, 20],
          [9 + 70, 20],
          [9 + 157, 20],
          [9 + 207, 20],
          [9 + 257, 20],
          [9 + 300, 20],
          [9 + 342, 20],
          [9 + 422, 20],
        ]);
        expect([d.f.hits, d.f.damage]).toEqual([8, 160]);

        expect(rows.some((r) => r.victim === 'sweep')).toBe(true);
        expect(d.f.stock).toBe(0);
        expect(d.f.hp).toBe(LIFE);
        expect(d.other.held).toBeNull();
        expect(d.other.hitStop).toBe(0);
        expect(playing(d.f)).toBe('idle');
        expect(animationDuration(17181, 'delta')).toBe(500);
        for (let t = 0; t < 500; t++)
          expect(hurtboxes(17181, t, 'delta')).toEqual([]);
      });

      it('shows the running hit count through the final dive', () => {
        const d = duel(side);
        const seen = new Set<number>();
        d.run(
          460,
          at(0, { command: SUPER.skyBreak }),
          at(1, { punch: true }),
          () => {
            for (const e of d.match.effects)
              if (e.age >= 0 && e.glyphOf?.victim === d.other)
                seen.add(e.glyphOf.count);
          },
        );
        expect([...seen]).toEqual([2, 3, 4, 5, 6, 7, 8]);
      });

      it('finishes a low-life striker on the dive and releases them for the KO', () => {
        const d = duel(side);
        d.other.hp = 1;
        const rows = trace(
          d,
          460,
          at(0, { command: SUPER.skyBreak }),
          at(1, { punch: true }),
        );
        expect(losses(rows)).toEqual([[9 + 422, 1]]);
        expect(d.f.hits).toBe(8);
        expect(d.other.held).toBeNull();
        expect(d.other.hitStop).not.toBe(-1);
      });

      it.each([
        ['f d b .+H', 17064, 24, 28],
        ['f d f .+H', 17180, 60, 32],
      ] as const)(
        'prepares %s in reach without attacking an idle opponent',
        (keys, stance, active, recovery) => {
          const d = duel(side);
          const hp = d.other.hp;
          const inputs = motion(keys, side);
          const poses = new Set<number>();
          for (const input of inputs.slice(0, -2)) d.step(input);
          for (let t = 0; t < active + recovery; t++) {
            d.step(t ? {} : inputs.at(-1));
            expect(playing(d.f)).toBe(stance);
            expect(d.f.boxes).toHaveLength(0);
            if (t < active) poses.add(animationFrame(stance, t, 'delta').image);
          }
          d.step();
          expect(poses.size).toBeGreaterThanOrEqual(4);
          expect(playing(d.f)).toBe('idle');
          expect([d.other.hp, d.f.hits]).toEqual([hp, 0]);
          expect(d.other.held).toBeNull();
        },
      );

      it('lets a jumping opponent pass without a counter and recovers after a miss', () => {
        const d = duel(side);
        d.f.stock = 1;
        d.run(16, undefined, at(0, { jump: true }));
        const rows = trace(d, 110, at(0, { command: SUPER.skyBreak }));
        expect(losses(rows)).toEqual([]);
        expect(rows.some((r) => r.action === 17181)).toBe(false);
        expect(d.f.stock).toBe(0);
        expect(first(rows, (r) => r.action === 'idle')).toBe(92);
        const empty = duel(side);
        empty.f.stock = 0;
        empty.step({ command: SUPER.skyBreak });
        expect(playing(empty.f)).not.toBe(17180);
        expect(empty.match.effects.some((e) => e.clip === 371)).toBe(false);
      });

      it('catches on the last stance tick, then becomes punishable', () => {
        for (const tick of [59, 60]) {
          const d = duel(side);
          const rows = trace(
            d,
            120,
            at(0, { command: SUPER.skyBreak }),
            at(tick - 7, { punch: true }),
          );
          expect(rows.some((r) => r.action === 17181)).toBe(tick === 59);
          expect(d.f.hp < LIFE).toBe(tick === 60);
        }
      });

      it.each(['d f f+K', 'd b b+K', 'd f d f f+K', 'f d b b+K', 'f d f f+K'])(
        'keeps K on VAULT for %s',
        (keys) => {
          const d = duel(side);
          for (const input of motion(keys, side)) d.step(input);
          expect(playing(d.f)).toBe(200);
          expect(d.f.stock).toBe(d.f.maxStock);
        },
      );

      it('counters a first-time melee strike on the first tick of the answer with no stock or shards', () => {
        const d = duel(side);
        d.f.stock = 0;
        const rows = trace(
          d,
          80,
          at(0, { command: CROSS_GUARD }),
          at(1, { punch: true }),
        );
        expect(rows[0].action).toBe(17064);
        expect(first(rows, (r) => r.action === 17065)).toBe(9);
        expect(losses(rows)).toEqual([[9, 45]]);
        expect(d.f.stock).toBe(0);
        expect(d.f.hp).toBe(LIFE);
        expect(shards(d.f)).toBe(0);
      });

      it('leaves a missed stance open after the 24-tick window', () => {
        const d = duel(side);
        const rows = trace(
          d,
          80,
          at(0, { command: CROSS_GUARD }),
          at(20, { punch: true }),
        );
        expect(total(rows)).toBe(0);
        expect(d.f.hp).toBeLessThan(LIFE);
      });

      it('catches on the stance’s first tick even while shards are burnt', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.kick]);
        d.f.memory!.burnt = 80;
        const rows = trace(
          d,
          50,
          at(7, { command: CROSS_GUARD }),
          at(0, { punch: true }),
        );
        expect(losses(rows)).toEqual([[8, 45]]);
        expect(d.f.hp).toBe(LIFE);
        expect(burnt(d.f)).toBeGreaterThan(0);
      });

      it.each([CROSS_GUARD, SUPER.skyBreak])(
        'lets a throw or projectile through counter %i',
        (command) => {
          for (const attack of [{ throw: true }, { command: ENTRY.axe }]) {
            const d = duel(side, attack.throw ? 40 : 120);
            const rows = trace(d, 130, at(0, { command }), at(0, attack));
            expect(total(rows)).toBe(0);
            expect(d.f.hp).toBeLessThan(LIFE);
          }
        },
      );
    });

    describe('VOLTEKKA', () => {
      it('immediately fires 15 hits of 10 for 150, and spends one stock', () => {
        const d = duel(side);
        const rows = trace(d, 260, at(0, { command: SUPER.voltekka }));
        expect(losses(rows)).toEqual(
          Array.from({ length: 15 }, (_, i) => [2 * i, 10]),
        );
        expect(total(rows)).toBe(150);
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
        expect(drawn()).toEqual([0, 0, 0]);
        d.step({ command: SUPER.voltekka });
        expect(drawn()).toEqual([1, 19, 1]);
        d.run(60);
        expect(drawn()).toEqual([0, 0, 0]);
      });

      // Reviewed (HPA-1010, PR): the beam played 45 ticks, 15 past its last box,
      // so it looked on while a fighter could cross it.
      it('draws the beam exactly as long as its box is on, and the box is the drawn beam: 0 to 728 in front of him', () => {
        const volt = script(VOLTEKKA, 'delta');
        const boxes = volt.events.filter((e) => e.op === 'box' && e.w);
        expect(boxes).toHaveLength(15);
        // The flare starts where the plates open (x 0, its middle 30 px in), 19
        // tiles of 32 follow from 64, and the tip, 56 px long, ends the beam.
        const spawned = volt.events.filter((e) => e.op === 'spawn');
        const reach = (key: number) =>
          Math.max(
            ...spawned
              .filter((e) => e.op === 'spawn' && e.action === key)
              .map((e) => (e.op === 'spawn' ? e.x : 0)),
          );
        const tip = reach(17113) + 56;
        expect(tip).toBe(728);
        for (const box of boxes)
          if (box.op === 'box') expect(box.x + box.w).toBe(tip);
        // Its objects play the 30 ticks from the first box to the box that
        // closes it, and no more.
        const closes = volt.events.find(
          (e) => e.op === 'box' && !e.w && e.t > 0,
        )!.t;
        const first = boxes[0].t;
        for (const key of [17111, 17112, 17113])
          expect(animationDuration(key, 'delta')).toBe(closes - first);
        // In the match, hit or not (a hit's stop holds his move and his objects
        // alike): drawn from the tick the first box is on to the tick it is
        // cleared, not after.
        for (const behind of [false, true]) {
          const m = duel(side);
          const sees: [number, boolean, boolean][] = [];
          for (let t = 0; t < 100; t++) {
            if (behind && t === 1) m.other.x = m.f.x - 120 * m.f.facing;
            m.step(t === 0 ? { command: SUPER.voltekka } : {});
            sees.push([
              t,
              m.match.effects.some((e) =>
                [17111, 17112, 17113].includes(e.clip as number),
              ),
              !!m.f.boxes.length || !!m.f.box,
            ]);
          }
          const last = (which: 1 | 2) =>
            Math.max(...sees.filter((row) => row[which]).map(([t]) => t));
          const firstDrawn = sees.find((row) => row[1])![0];
          expect(firstDrawn, String(behind)).toBe(first);
          // The box is cleared as the objects end, within the tick.
          expect(
            Math.abs(last(1) - last(2)),
            String(behind),
          ).toBeLessThanOrEqual(1);
          if (behind) expect(last(1)).toBeLessThanOrEqual(closes);
        }
      });

      it('deals 4 chip per pulse against standing or crouching guard', () => {
        for (const crouch of [false, true]) {
          const d = duel(side);
          const guard: Input = { [d.hold]: true, ...(crouch && { crouch }) };
          const rows = trace(
            d,
            260,
            at(0, { command: SUPER.voltekka }),
            () => guard,
          );
          expect(
            losses(rows).map(([, damage]) => damage),
            String(crouch),
          ).toEqual(Array(15).fill(4));
          const seen = new Set(rows.map((r) => r.victim));
          expect(seen.has(crouch ? 'crouchBlock' : 'block')).toBe(true);
        }
      });

      // An instant beam can only be jumped by anticipating the input.
      const jumpOver = (who: 'ryuko' | 'yinan', way: -1 | 0 | 1) => {
        const clear: number[] = [];
        for (let press = 1; press <= 50; press++) {
          const d = duel(side, 120, who);
          // Toward DELTA is the key he does not hold to go at the opponent.
          const key = way === 1 ? d.away : d.toward;
          const keys: Input = way
            ? { jump: true, [key]: true }
            : { jump: true };
          const rows = trace(
            d,
            90,
            at(50, { command: SUPER.voltekka }),
            at(50 - press, keys),
          );
          if (total(rows) === 0) clear.push(press);
        }
        return clear;
      };

      it('can be jumped: a jump timed to the beam passes under it, a late one is caught', () => {
        const window = jumpOver('ryuko', 0);
        // Pressed 21 to 29 ticks before the first hit it clears all 15;
        // earlier it comes down into the last, later it is caught rising.
        expect(window).toEqual([21, 22, 23, 24, 25, 26, 27, 28, 29]);
      });

      it('can be jumped by every fighter, straight up, toward him or away', () => {
        // Straight up is nine ticks (RYUKO) or eight (YINAN, the shortest
        // jumper). The input tracks a cross-up before firing. Away is
        // the tightest, with four or six.
        for (const who of ['ryuko', 'yinan'] as const) {
          expect(jumpOver(who, 0).length, `${who} up`).toBeGreaterThanOrEqual(
            8,
          );
          expect(
            jumpOver(who, 1).length,
            `${who} toward`,
          ).toBeGreaterThanOrEqual(12);
          expect(
            jumpOver(who, -1).length,
            `${who} away`,
          ).toBeGreaterThanOrEqual(4);
        }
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
          expect(total(rows), String(dir)).toBe(150);
        }
      });

      it('burns the shards on release and leaves Delta vulnerable after a miss', () => {
        const d = duel(side, 100);
        learn(d.f, [ENTRY.punch, ENTRY.kick]);
        d.run(25, undefined, at(0, { jump: true }));
        const rows = trace(
          d,
          100,
          at(0, { command: SUPER.voltekka }),
          at(50, { punch: true }),
        );
        expect(total(rows)).toBe(0);
        expect(rows[1].burnt).toBeGreaterThan(0);
        expect(d.f.stock).toBe(d.f.maxStock - 1);
        expect(d.f.hp).toBeLessThan(LIFE);
        d.run(5);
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
      it('starts as an interruptible special with no super flash or freeze', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.punch]);
        d.step({ command: FLASHBACK_COMMAND });
        expect(playing(d.f)).toBe(FLASHBACK);
        expect(d.f.super).toBe(false);
        expect(d.match.freeze).toBe(0);
        expect(d.other.hitStop).toBe(0);
        expect(d.match.effects.some((e) => e.clip === 371)).toBe(false);
        expect(d.match.sounds.some((s) => s.index === 22)).toBe(false);
      });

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
          const rows = trace(d, 200, at(0, { command: FLASHBACK_COMMAND }));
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

      it('makes one dashing cut for each learned shard, up to three, 50 each, even at zero stock', () => {
        for (const [entries, cuts] of [
          [[ENTRY.punch], 1],
          [[ENTRY.punch, ENTRY.kick], 2],
          [[ENTRY.punch, ENTRY.kick, ENTRY.hitUp], 3],
          // Five shards (BLASTER's, later): still three cuts.
          [[ENTRY.punch, ENTRY.kick, ENTRY.hitUp, ENTRY.axe, 6], 3],
        ] as const) {
          const d = duel(side);
          learn(d.f, [...entries]);
          d.f.stock = 0;
          const rows = trace(d, 260, at(0, { command: FLASHBACK_COMMAND }));
          expect(
            losses(rows).map(([, loss]) => loss),
            String(cuts),
          ).toEqual(Array(cuts).fill(50));
          expect(d.f.stock).toBe(0);
        }
      });

      it.each([
        ['mid-stage, 500 px away', 500, 0],
        ['against the wall in front of him', 0, 1],
        ['against the wall behind him', 0, -1],
      ])(
        'lands all three cuts on an opponent %s (150), guarded or not',
        (_, gap, wall) => {
          for (const guard of [false, true]) {
            const d = duel(side, gap);
            if (wall) {
              // The opponent is on the `wall` side, backed to the stage's wall;
              // DELTA walks up to him.
              d.other.x = d.f.x + wall * 120;
              const way = wall === 1 ? 'right' : 'left';
              const back = wall === 1 ? 'right' : 'left';
              d.run(
                500,
                () => ({}),
                () => ({ [back]: true }),
              );
              // As close as their bodies let him: about 165 px.
              for (let t = 0; t < 600 && Math.abs(d.other.x - d.f.x) > 180; t++)
                d.step({ [way]: true }, { [back]: true });
              d.run(10);
              expect(Math.abs(d.other.x - d.f.x)).toBeLessThan(200);
              // He is at the wall: backing further moves him no more.
              const x = d.other.x;
              d.run(
                10,
                () => ({}),
                () => ({ [back]: true }),
              );
              expect(Math.abs(d.other.x - x)).toBeLessThan(2);
            }
            learn(d.f, [ENTRY.punch, ENTRY.kick, ENTRY.hitUp]);
            const hold: Input = guard
              ? { [d.f.facing === 1 ? 'right' : 'left']: true }
              : {};
            const before = d.other.hp;
            d.step({ command: FLASHBACK_COMMAND }, hold);
            const cuts: number[] = [];
            let hp = before;
            for (let t = 1; t < 200; t++) {
              // The opponent holds back (away from DELTA at each cut).
              d.step(
                {},
                guard
                  ? {
                      [Math.sign(d.other.x - d.f.x) === 1 ? 'right' : 'left']:
                        true,
                    }
                  : {},
              );
              if (d.other.hp < hp) cuts.push(hp - d.other.hp);
              hp = d.other.hp;
            }
            expect(cuts, `${guard}`).toEqual(
              guard ? [20, 20, 20] : [50, 50, 50],
            );
          }
        },
      );

      it('waits 0.4 s, then cuts every 16 ticks, turned to him each time and passing through him back and forth', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.punch, ENTRY.kick, ENTRY.hitUp]);
        const start = d.f.facing;
        // At each hit: when, the way he faces against where the opponent is
        // (1: he is in front of him), and which side of the opponent he came
        // from (1: the side he began on).
        const hits: { t: number; facing: number; from: number }[] = [];
        let side0 = 1;
        let before = d.other.hp;
        d.step({ command: FLASHBACK_COMMAND });
        for (let t = 1; t < 130; t++) {
          d.step();
          const now = Math.sign((d.other.x - d.f.x) * start);
          if (d.other.hp < before)
            hits.push({
              t,
              facing: Math.sign((d.other.x - d.f.x) * d.f.facing),
              from: side0,
            });
          // The side he is on, once he is clear of the opponent.
          if (now !== 0 && Math.abs(d.other.x - d.f.x) > 60) side0 = now;
          before = d.other.hp;
        }
        // The first cut lands after the 40 ticks of the wind-up, the others
        // one cut (16 ticks, and the hit-stop of each hit) apart.
        expect(hits).toHaveLength(3);
        expect(hits[0].t).toBeGreaterThanOrEqual(40);
        expect(hits[0].t).toBeLessThan(60);
        expect(hits[1].t - hits[0].t).toBeGreaterThanOrEqual(16);
        expect(hits[2].t - hits[1].t).toBeGreaterThanOrEqual(16);
        // Each cut is made facing him, from the side he stood on after the
        // last: he goes through the opponent, back past him and through again.
        expect(hits.map((h) => h.facing)).toEqual([1, 1, 1]);
        expect(hits.map((h) => h.from)).toEqual([1, -1, 1]);
      });

      it('can be guarded: each cut costs a guard 20 and no more', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.punch, ENTRY.kick, ENTRY.hitUp]);
        const rows = trace(
          d,
          260,
          at(0, { command: FLASHBACK_COMMAND }),
          () => ({
            [d.hold]: true,
          }),
        );
        expect(losses(rows).map(([, loss]) => loss)).toEqual([20, 20, 20]);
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
          return t === 0 ? { command: FLASHBACK_COMMAND } : {};
        });
        expect(seen).toEqual(['KICK', 'PUNCH', 'HIT UP']);
        // Each flashes as its own cut lands: not before the wind-up, and
        // close to the hit it belongs to.
        const hits = losses(rows).map(([t]) => t);
        placed.forEach((t, i) => {
          expect(t).toBeGreaterThan(40);
          expect(Math.abs(t - hits[i])).toBeLessThanOrEqual(8);
        });
        // Each is where its cut begins: 110 source px along the way he faces
        // for it, 250 up.
        expect(NAME_TICKS).toBe(50);
        const d2 = duel(side);
        learn(d2.f, [ENTRY.kick, ENTRY.punch, ENTRY.hitUp]);
        const spots: { along: number; y: number }[] = [];
        const taken = new Set<string>();
        d2.step({ command: FLASHBACK_COMMAND });
        for (let t = 1; t < 130; t++) {
          const x = d2.f.x;
          d2.step();
          for (const n of names(d2.f))
            if (!taken.has(n.label)) {
              taken.add(n.label);
              spots.push({ along: (n.x - x) * d2.f.facing, y: n.y });
            }
        }
        expect(spots).toEqual(
          Array(3).fill({ along: 110 * 1.5, y: -250 * 1.5 }),
        );
        // They stay NAME_TICKS and are gone after.
        d2.run(NAME_TICKS + 20);
        expect(names(d2.f)).toEqual([]);
      });

      it('shows no name once the round is decided, though a cut is still playing', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.punch, ENTRY.kick, ENTRY.hitUp]);
        d.step({ command: FLASHBACK_COMMAND });
        d.run(54);
        expect(names(d.f)).toHaveLength(1);
        // The clock runs out between two cuts: the labels are cleared, and the
        // cut that follows must not put a new one up.
        (d.match as unknown as { picking: { winner: null } }).picking = {
          winner: null,
        };
        let most = 0;
        d.run(60, undefined, undefined, () => {
          most = Math.max(most, names(d.f).length);
        });
        expect(d.match.over).toBe(true);
        expect(d.f.action).toBe('script');
        expect(most).toBe(0);
      });

      it('burns the shards when the last cut is done, not at the start', () => {
        for (const cuts of [1, 2, 3]) {
          const d = duel(side);
          learn(d.f, [ENTRY.punch, ENTRY.kick, ENTRY.hitUp].slice(0, cuts));
          const rows = trace(d, 260, at(0, { command: FLASHBACK_COMMAND }));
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
          at(0, { command: FLASHBACK_COMMAND }),
          at(15, { punch: true }),
        );
        expect(total(rows)).toBe(0);
        expect(d.f.stock).toBe(d.f.maxStock);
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
        d.step({ command: FLASHBACK_COMMAND });
        d.run(3);
        expect(playing(d.f)).not.toBe(FLASHBACK);
        expect(burnt(d.f)).toBeGreaterThan(0);
      });
    });

    describe('FULL RECALL', () => {
      it('needs three stocks and more than 165 life, and with less does nothing and costs nothing', () => {
        for (const [stock, hp, starts] of [
          [3, 550, true],
          [5, 166, true],
          [2, 550, false],
          [5, 165, false],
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
        // The mark is a spec value: 165 of 550, 30%.
        expect(RECALL.above).toBe(165);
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

      it('answers a melee strike beyond the usual reach and counts it toward PAYBACK', () => {
        const d = duel(side, 240);
        recall(d);
        const rows = trace(d, 90, undefined, at(10, { punch: true }));
        expect(total(rows)).toBe(45);
        expect(rows.some((r) => r.action === 17065)).toBe(true);
        expect(d.f.memory?.full?.caught).toBe(1);
        expect(d.f.hp).toBe(LIFE);
      });

      it('hits the caught CRASH INTRUDE attacker across an 800 source px gap', () => {
        // Stage walls allow a crossing strike beyond the usual VS camera.
        const battle = scenarioOf('ryuko')[0] as Battle;
        const match = new Match(
          'practice',
          false,
          3,
          ['delta', 'delta'],
          'court',
          false,
          {
            ...battle,
            letterings: 0,
            slots: [{ ...battle.slots[0]!, player: ROSTER.indexOf('delta') }],
          },
        );
        const f = match.fighters[side];
        const other = match.fighters[1 - side];
        const step = (mine: Input = {}, theirs: Input = {}) =>
          side ? match.step(theirs, mine) : match.step(mine, theirs);
        for (
          let t = 0;
          t < 400 && (playing(f) !== 'idle' || playing(other) !== 'idle');
          t++
        )
          step();
        f.x = ((match.stageWidth - f.facing * 800) / 2) * ART_SCALE;
        other.x = f.x + f.facing * 800 * ART_SCALE;
        f.stock = f.maxStock;
        step({ command: SUPER.fullRecall });
        for (let t = 0; t < CAST; t++) step();
        step({}, { command: 15 }); // CRASH INTRUDE
        for (let t = 0; t < 100; t++) step();
        expect(f.memory?.full?.caught).toBe(1);
        expect(f.hp).toBe(LIFE);
        expect(LIFE - other.hp).toBe(45);
      });

      it('waits for the opponent to rise from OVERHEAD SLAM before automatic PAYBACK', () => {
        const d = duel(side);
        recall(d);
        d.run(390);
        const rows = trace(d, 410, (t) => ({ punch: [0, 14, 50].includes(t) }));
        expect(rows.some((r) => r.victim === 'slamBounce')).toBe(true);
        const rise = rows.filter((r) => r.victim === 'getUp').at(-1)!.t;
        expect(first(rows, (r) => r.action === PAYBACK)).toBeGreaterThan(rise);
        expect(losses(rows).map(([, hp]) => hp)).toEqual([22, 22, 36, 150]);
      });

      it('waits for VAULT’s launch and recovery before automatic PAYBACK', () => {
        const d = duel(side);
        recall(d);
        d.run(465);
        const rows = trace(d, 360, at(0, { hitUp: true }));
        expect(rows.some((r) => r.victim === 'launchUp')).toBe(true);
        const rise = rows.filter((r) => r.victim === 'getUp').at(-1)!.t;
        expect(first(rows, (r) => r.action === PAYBACK)).toBeGreaterThan(rise);
        expect(losses(rows).map(([, hp]) => hp)).toEqual([15, 150]);
      });

      it('waits out the knockdown from a last-second catch before automatic PAYBACK', () => {
        const d = duel(side);
        recall(d);
        d.run(465);
        const rows = trace(d, 310, undefined, at(0, { punch: true }));
        expect(losses(rows).map(([, hp]) => hp)).toEqual([45, 200]);
        const rise = first(rows, (r) => r.victim === 'getUp')!;
        const dash = first(rows, (r) => r.action === PAYBACK)!;
        expect(dash).toBeGreaterThan(rise);
        expect(rows[dash].victim).not.toBe('getUp');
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
        // Not even a refused move of one tick: he stays as he was.
        expect(walls.every((r) => typeof r.action === 'string')).toBe(true);
        expect(w.f.stock).toBe(stock);
        expect(w.f.memory!.full!.ticks).toBeGreaterThan(400);
      });

      it('lets no other super start while it runs: none, nor the recall itself once the time is out', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.punch]);
        recall(d);
        const stock = d.f.stock;
        for (const command of [
          SUPER.voltekka,
          FLASHBACK_COMMAND,
          SUPER.skyBreak,
        ]) {
          d.step({ command });
          d.run(15);
          expect(d.f.stock, String(command)).toBe(stock);
          expect(playing(d.f)).not.toBe(VOLTEKKA);
          expect(playing(d.f)).not.toBe(FLASHBACK);
          expect(playing(d.f)).not.toBe(17180);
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

      it('ends in PAYBACK when the time is out: it crosses the screen and hits for 150 and a knockdown, once', () => {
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
        expect(total(rows)).toBe(150);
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
        expect(total(rows)).toBe(150);
        // Not entered a second time by the time running out later.
        d.run(RECALL.ticks);
        expect(
          d.match.effects.filter((e) => e.owner === side && e.clip === 17143),
        ).toEqual([]);
      });

      // The trail is the speed lines of the dash, `payback-2`'s 18 ticks, and is
      // gone as the dash is (HPA-1010, owner review of the PR): 54 ticks of it
      // hung behind him for 30 more after he had stopped, on a miss.
      it('draws the trail exactly as long as the dash, and not behind him once he has stopped', () => {
        const payback = script(PAYBACK, 'delta');
        const dash = payback.events.find((e) => e.op === 'motion' && e.vx)!.t;
        const spawn = payback.events.find(
          (e) => e.op === 'spawn' && e.action === 17143,
        )!;
        // The dash ends where the drawing changes (`payback-4`: he is upright
        // and slowing), and the trail runs the same ticks.
        const stops = payback.events.filter((e) => e.op === 'motion')[1].t;
        const frame = payback.frames.find((f) => f.t === dash)!;
        expect(spawn.t).toBe(dash);
        expect(frame.duration).toBe(stops - dash);
        expect(animationDuration(17143, 'delta')).toBe(frame.duration);
        // In the match, on a miss (he is jumped over): drawn on every tick of
        // the dash and on none after.
        const d = duel(side, 150);
        recall(d);
        d.step({ command: SUPER.fullRecall });
        const ages: number[] = [];
        let reached = -1;
        for (let t = 0; t < 140; t++) {
          d.step({}, t === 14 ? { jump: true } : {});
          if (playing(d.f) !== PAYBACK) continue;
          reached = Math.max(reached, d.f.age);
          if (d.match.effects.some((e) => e.owner === side && e.clip === 17143))
            ages.push(d.f.age);
        }
        // It went on past the dash, to the end of its move: nothing was left.
        expect(reached).toBeGreaterThan(stops + 40);
        expect(Math.min(...ages)).toBe(dash);
        expect(Math.max(...ages)).toBeGreaterThanOrEqual(stops - 1);
        expect(Math.max(...ages)).toBeLessThanOrEqual(stops);
        expect(ages).toHaveLength(Math.max(...ages) - dash + 1);
        expect(
          d.match.effects.filter((e) => e.owner === side && e.clip === 17143),
        ).toEqual([]);
      });

      it.each([
        [0, 150],
        [1, 200],
        [2, 250],
        [3, 300],
        [4, 350],
        [5, 400],
        [6, 400],
      ])(
        'hits for 150 and 50 for each move caught, up to five: %i caught, %i',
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
        // Guarded for 40% chip.
        expect(total(rows)).toBe(60);
        // Open for 80 of its own ticks, a hit of the opponent's landing in it.
        const open = rows.filter((r) => r.action === PAYBACK_GUARDED);
        expect(open.length).toBeGreaterThanOrEqual(OPEN);
        expect(open.length).toBeLessThanOrEqual(OPEN + 15);
        const punish = duel(side, 150);
        recall(punish);
        punish.step({ command: SUPER.fullRecall });
        const hp = punish.f.hp;
        let skid = -1;
        for (let t = 0; t < 200 && skid < 0; t++) {
          punish.step({}, { [punish.hold]: true });
          if (playing(punish.f) === PAYBACK_GUARDED) skid = t;
        }
        expect(skid).toBeGreaterThanOrEqual(0);
        // RYUKO steps in and punches while he is open: still skidding as the
        // punch begins, and it lands before the 0.8 s are over.
        for (let t = 0; t < 60 && punish.other.action !== 'idle'; t++)
          punish.step();
        expect(punish.other.action).toBe('idle');
        expect(playing(punish.f)).toBe(PAYBACK_GUARDED);
        punish.other.x = punish.f.x + 60 * punish.f.facing;
        punish.step({}, { punch: true });
        expect(playing(punish.f)).toBe(PAYBACK_GUARDED);
        const rows2 = trace(punish, 20);
        expect(punish.f.hp).toBeLessThan(hp);
        expect(first(rows2, (r) => r.lost > 0)).toBeLessThan(OPEN - 10);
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
          for (let t = 0; t < 700; t++) {
            d.step();
            const now = playing(d.f);
            if (now === PAYBACK && was !== PAYBACK) entered++;
            was = now;
          }
          expect(entered).toBe(1);
          expect(d.f.memory!.full ?? null).toBeNull();
          // It burnt as it ended, and the burn has run out: nothing is held.
          expect(burnt(d.f)).toBe(0);
          expect(shards(d.f)).toBe(0);
        },
      );

      // RYUKO's B G opens with the shock that loops until a strike ends it, and
      // the super goes on through it and reaches him (HPA-1010, review of the
      // PR). The time runs out 20 ticks into the shock: PAYBACK does not start
      // in the middle of the super (the shock is no free state: the move goes
      // on and reaches him, and a PAYBACK begun there deals nothing), it waits
      // and lands when the super is over.
      it.each([70, 160])(
        'waits out the shock of RYUKO’s B G and pays back its 150 once the super is over, at %i px',
        (gap) => {
          const d = duel(side, gap);
          recall(d);
          d.f.memory!.full!.ticks = 3000;
          let shock = -1;
          let payback = -1;
          let dealt = 0;
          let foe = '';
          for (let t = 0; t < 2500; t++) {
            const hp = d.other.hp;
            // He swings in the recall, so the opponent's throw finds him busy.
            d.step(
              shock < 0 && t % 24 === 12 ? { punch: true } : {},
              t < 2 ? { command: 2 } : {},
            );
            if (d.f.action === 'shock' && shock < 0) {
              shock = t;
              d.f.memory!.full!.ticks = 20;
            }
            if (playing(d.f) === PAYBACK) {
              if (payback < 0) {
                payback = t;
                foe = d.other.action;
              }
              dealt += Math.max(0, hp - d.other.hp);
            }
            if (payback >= 0 && !d.f.memory!.full && free(d)) break;
          }
          expect(shock).toBeGreaterThan(0);
          // Not mid-super: the super's own moves play through, and his
          // opponent is out of them when it begins.
          expect(payback - shock).toBeGreaterThan(300);
          expect(foe).not.toBe('script');
          expect(foe).not.toBe('shock');
          // It lands in full, once, and the recall is over.
          expect(dealt).toBe(150);
          expect(d.f.memory!.full ?? null).toBeNull();
          expect(burnt(d.f) + shards(d.f)).toBe(0);
        },
      );

      it('is lost with the recall when the round is decided while the shock super still plays and the time is out', () => {
        const d = duel(side, 70);
        recall(d);
        d.f.memory!.full!.ticks = 3000;
        let shock = -1;
        let payback = -1;
        for (let t = 0; t < 700; t++) {
          d.step(
            shock < 0 && t % 24 === 12 ? { punch: true } : {},
            t < 2 ? { command: 2 } : {},
          );
          if (d.f.action === 'shock' && shock < 0) {
            shock = t;
            d.f.memory!.full!.ticks = 20;
          }
          // The clock runs out in the middle of the super.
          if (shock >= 0 && t === shock + 100) {
            expect(d.f.memory!.full).not.toBeNull();
            expect(d.f.memory!.full!.ticks).toBe(0);
            (d.match as unknown as { picking: { winner: null } }).picking = {
              winner: null,
            };
          }
          if (playing(d.f) === PAYBACK && payback < 0) payback = t;
        }
        expect(shock).toBeGreaterThan(0);
        expect(d.match.over).toBe(true);
        expect(payback).toBe(-1);
        expect(d.f.memory!.full ?? null).toBeNull();
      });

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
        expect(d.f.memory!.full).not.toBeNull();
        memoryEnd(d.f);
        // The rule itself ends it: nothing else clears it.
        expect(d.f.memory!.full).toBeNull();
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
      it('burns the shards for 1 s after VOLTEKKA or FLASHBACK, then clears them', () => {
        for (const [command, learned] of [
          [SUPER.voltekka, [ENTRY.punch, ENTRY.kick]],
          [FLASHBACK_COMMAND, [ENTRY.punch, ENTRY.kick]],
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
      // The ticks until a punch or a kick of his that connects (or is guarded)
      // leaves him on his feet, with `command` entered the tick it has
      // connected (the move's cancel window is open), or with none.
      const idleAfter = (
        d: Duel,
        button: 'punch' | 'kick',
        command?: number,
        guard = false,
        begun: () => void = () => {},
      ) => {
        d.other.x = d.f.x + 70 * d.f.facing;
        const theirs: Input = guard ? { [d.hold]: true } : {};
        d.step({ [button]: true }, theirs);
        begun();
        let sent = false;
        const seen = new Set<unknown>();
        for (let t = 1; t < FLASH + 160; t++) {
          const send: boolean =
            command !== undefined && !sent && d.f.contact === 2;
          sent ||= send;
          d.step(send ? { command } : {}, theirs);
          seen.add(playing(d.f));
          if (d.f.action === 'idle')
            return { t, sent: command === undefined || sent, seen };
        }
        return { t: -1, sent, seen };
      };

      const refused = [
        ['FLASHBACK with no learned shard', FLASHBACK_COMMAND],
        ['BLASTER VOLTEKKA outside BLASTER', 4],
      ] as const;
      it.each(refused)(
        '%s changes nothing: a punch’s or a kick’s recovery plays out as if it had not been typed',
        (_, command) => {
          for (const [button, guard] of [
            ['punch', false],
            ['punch', true],
            ['kick', false],
          ] as const) {
            const plain = idleAfter(duel(side), button);
            const guarded = idleAfter(duel(side), button, undefined, guard);
            const d = duel(side);
            const stock = d.f.stock;
            const typed = idleAfter(d, button, command, guard);
            const label = `${button} ${guard}`;
            expect(typed.sent, label).toBe(true);
            // Idle on the very tick it would have been without the command
            // (a guarded one is the guarded baseline's), the same moves
            // played, none of them a super.
            expect(typed.t, label).toBe(guard ? guarded.t : plain.t);
            expect([...typed.seen], label).toEqual([
              ...(guard ? guarded : plain).seen,
            ]);
            expect(d.f.stock, label).toBe(stock);
            expect(d.f.super, label).toBe(false);
          }
        },
      );

      it.each([
        ['while it runs', 1000, [SUPER.voltekka, FLASHBACK_COMMAND]],
        [
          'once its time is out',
          0,
          [SUPER.voltekka, FLASHBACK_COMMAND, SUPER.fullRecall],
        ],
      ])(
        'changes nothing %s: no super cancels a punch’s recovery',
        (_, ticks, commands) => {
          const prepared = () => {
            const d = duel(side);
            learn(d.f, [ENTRY.punch]);
            recall(d);
            return d;
          };
          // The time is set as the punch begins (out of time, PAYBACK waits
          // for him to be free).
          const base = prepared();
          const plain = idleAfter(base, 'punch', undefined, false, () => {
            base.f.memory!.full!.ticks = ticks;
          });
          for (const command of commands) {
            const d = prepared();
            const stock = d.f.stock;
            const typed = idleAfter(d, 'punch', command, false, () => {
              d.f.memory!.full!.ticks = ticks;
            });
            expect(typed.sent, String(command)).toBe(true);
            expect(typed.t, String(command)).toBe(plain.t);
            expect([...typed.seen], String(command)).toEqual([...plain.seen]);
            expect(d.f.stock, String(command)).toBe(stock);
            expect(d.f.memory!.full!.paying, String(command)).toBe(false);
            expect(burnt(d.f), String(command)).toBe(0);
          }
        },
      );

      it('does not let a refused press fall through: the keys of a refused FLASHBACK throw no kick, and a held H none', () => {
        const d = duel(side);
        const seen = new Set<unknown>();
        for (const input of motion('d b d b b+H', side)) {
          d.step(input);
          seen.add(playing(d.f));
        }
        // H stays held after the motion.
        d.run(
          30,
          () => ({ kick: true }),
          () => ({}),
          () => seen.add(playing(d.f)),
        );
        // Crouching for the motion is all he did: no move of any kind.
        expect([...seen].filter((x) => typeof x !== 'string')).toEqual([]);
        expect(seen.has('idle')).toBe(true);
        expect(d.f.stock).toBe(d.f.maxStock);
      });

      it('does nothing for no tick: he is on his feet as he was, nothing spent, noted or flashed, and move 17100 is gone', () => {
        const d = duel(side);
        d.f.hp = 100;
        d.step({ command: SUPER.fullRecall });
        expect(playing(d.f)).toBe('idle');
        expect(d.f.stock).toBe(d.f.maxStock);
        expect(d.match.freeze).toBe(0);
        d.run(3);
        expect(playing(d.f)).toBe('idle');
        expect(scriptsOf('delta')[17100]).toBeUndefined();
      });

      it('lets the command that is no refusal in: a punch’s recovery is cancelled by FLASHBACK with a shard', () => {
        const d = duel(side);
        learn(d.f, [ENTRY.punch]);
        const plain = idleAfter(duel(side), 'punch');
        const typed = idleAfter(d, 'punch', FLASHBACK_COMMAND);
        expect(typed.seen.has(FLASHBACK)).toBe(true);
        expect(typed.t).toBeGreaterThan(plain.t);
      });
    });

    describe('VOLTEKKA reaches only in front of him', () => {
      it('keeps its aim and misses the remaining pulses when crossed up after release', () => {
        // Leave enough room for the first hit to push the target toward his back.
        for (const back of [90, 150, 300, 500, 800]) {
          const d = duel(side);
          const way = d.f.facing;
          const hp = d.other.hp;
          d.step({ command: SUPER.voltekka });
          expect(hp - d.other.hp).toBe(10);
          d.other.x = d.f.x - back * way;
          const rows = trace(d, 32);
          expect(d.f.facing).toBe(way);
          expect(total(rows), String(back)).toBe(0);
        }
      });

      it('still hits the opponent in front of him from touching him to the far side of the stage', () => {
        for (const gap of [60, 90, 300, 700, 1200]) {
          const d = duel(side, gap);
          const rows = trace(d, 260, at(0, { command: SUPER.voltekka }));
          expect(total(rows), String(gap)).toBe(150);
        }
      });
    });

    describe('the shard row', () => {
      it('shows nothing of his old memory between the full recall running out and the burn: empty, then the flash, then empty, then burnt', () => {
        const d = duel(side, 150);
        learn(d.f, [ENTRY.punch, ENTRY.kick]);
        d.step({ command: SUPER.fullRecall });
        d.run(CAST);
        // Out of time in the air: PAYBACK waits for him to land.
        d.f.memory!.full!.ticks = 20;
        d.step({ jump: true });
        const states: string[] = [];
        for (let t = 0; t < 400; t++) {
          d.step();
          const row = memoryRow(d.f)!;
          if (d.f.memory!.full) {
            const now = row.map((shard) => shard.state);
            // Never the old memory while the recall is set.
            expect(now.every((x) => x === 'full' || x === 'empty')).toBe(true);
            if (!d.f.memory!.full.flash && d.f.memory!.full.ticks === 0)
              expect(now).toEqual(['empty', 'empty', 'empty']);
          }
          states.push(row.map((shard) => shard.state).join(','));
        }
        // The old memory shows only as burnt after it, and then empty.
        expect(
          states.some((x) => x.includes('seen') || x.includes('learned')),
        ).toBe(false);
        expect(states.some((x) => x.includes('burnt'))).toBe(true);
        expect(states.at(-1)).toBe('empty,empty,empty');
      });
    });

    describe('FLASHBACK’s names', () => {
      // A cut takes 33 off a RYUKO in a Vs. match.
      it.each([
        ['the first', 30],
        ['the second', 60],
        ['the third', 90],
      ])(
        'are gone with the round: %s cut knocks the opponent out, and none is drawn in the win pose',
        (_, life) => {
          const m = new Match(
            'cpu',
            true,
            3,
            side ? ['ryuko', 'delta'] : ['delta', 'ryuko'],
          );
          const step = (mine: Input = {}) =>
            side ? m.step({}, mine) : m.step(mine, {});
          while (m.roundTicks <= m.fightTick) step();
          const f = m.fighters[side];
          f.stock = f.maxStock;
          m.fighters[1 - side].x = f.x + 120 * f.facing;
          m.fighters[1 - side].hp = life;
          learn(f, [ENTRY.punch, ENTRY.kick, ENTRY.hitUp]);
          step({ command: FLASHBACK_COMMAND });
          let seen = 0;
          for (let t = 0; t < 400; t++) {
            step();
            seen = Math.max(seen, names(f).length);
          }
          expect(m.winner).not.toBeNull();
          expect(seen).toBeGreaterThan(0);
          expect(names(f)).toEqual([]);
        },
      );
    });

    describe('a super buffered as PAYBACK ends', () => {
      // The length of one of his moves, in ticks.
      const length = (key: number) =>
        scriptsOf('delta')[key].frames.reduce((n, f) => n + f.duration, 0);

      it.each([
        ['its hit tail', PAYBACK_HIT, false],
        ['its open skid after a jump over it', PAYBACK, true],
      ] as const)(
        'is entered, not refused and wiped: VOLTEKKA typed in the last ticks of %s plays',
        (_, key, jumped) => {
          for (const lead of [1, 2, 4, 8]) {
            const d = duel(side, 150);
            recall(d);
            d.step({ command: SUPER.fullRecall });
            // Until the move he plays has `lead` ticks left, then type.
            for (let t = 0; t < 400; t++) {
              if (playing(d.f) === key && d.f.age >= length(key) - lead) break;
              d.step({}, jumped && t === 14 ? { jump: true } : {});
            }
            expect(playing(d.f), String(lead)).toBe(key);
            d.step({ command: SUPER.voltekka });
            const seen = new Set<unknown>();
            for (let t = 0; t < 60; t++) {
              d.step();
              seen.add(playing(d.f));
            }
            expect(seen.has(VOLTEKKA), `${key} ${lead}`).toBe(true);
          }
        },
      );

      // The end of PAYBACK a FULL RECALL is typed on (HPA-1010, owner review of
      // the PR): the entry of the move he plays and of the one he enters are the
      // same, 3, so the burn PAYBACK owes and the recall it ends must be settled
      // as the command enters, not left for what he plays next.
      const ends = [
        ['a miss', PAYBACK, 'jump'],
        ['its hit tail', PAYBACK_HIT, 'hit'],
        ['a guard', PAYBACK_GUARDED, 'guard'],
      ] as const;
      // His next to last tick of the end, and the one FULL RECALL is typed on.
      const lastTick = (d: Duel, key: number, how: string) => {
        d.step({ command: SUPER.fullRecall });
        d.run(CAST);
        d.step({ command: SUPER.fullRecall });
        for (let t = 0; t < 400; t++) {
          if (playing(d.f) === key && d.f.age >= length(key) - 1) break;
          d.step(
            {},
            how === 'jump' && t === 14
              ? { jump: true }
              : how === 'guard'
                ? { [d.toward]: true }
                : {},
          );
        }
        expect(playing(d.f)).toBe(key);
      };
      const rises = (d: Duel, ticks: number) => {
        let [n, last] = [0, burnt(d.f)];
        for (let t = 0; t < ticks; t++) {
          d.step();
          if (burnt(d.f) > last) n++;
          last = burnt(d.f);
        }
        return n;
      };

      it.each(ends)(
        'settles %s before a second FULL RECALL with too few stocks: NO SUPER is a plain move, not the payback going on',
        (_, key, how) => {
          for (const stocks of [0, 1, 2]) {
            const d = duel(side, 150);
            learn(d.f, [ENTRY.punch, ENTRY.kick]);
            lastTick(d, key, how);
            d.f.stock = stocks;
            d.step({ command: SUPER.fullRecall });
            // The recall is over and the burn paid, on the tick it entered.
            expect(playing(d.f), String(stocks)).toBe(251);
            expect(d.f.memory!.full ?? null, String(stocks)).toBeNull();
            expect(d.f.memory!.owed ?? null).toBeNull();
            expect(burnt(d.f)).toBeGreaterThan(0);
            // He is no longer white, glowing or unable to guard.
            d.run(5);
            expect(playing(d.f)).toBe(251);
            expect(memoryUnguarded(d.f)).toBe(false);
            expect(colorSwap(d.match, d.f)).not.toBe(RECALL.swap);
            expect(glow(d.f)).toBeUndefined();
            // The burn ran its second from the entry, not from NO SUPER's end.
            const [left, ticks] = [burnt(d.f), 100];
            d.run(ticks);
            expect(burnt(d.f)).toBeLessThan(left);
            expect(shards(d.f)).toBe(0);
            expect(burnt(d.f)).toBe(0);
          }
        },
      );

      it.each(ends)(
        'settles %s before a second FULL RECALL with the stocks: a new recall with no stale burn, and one PAYBACK burn at its end',
        (_, key, how) => {
          for (const stocks of [3, 4, 5]) {
            const d = duel(side, 150);
            learn(d.f, [ENTRY.punch, ENTRY.kick]);
            lastTick(d, key, how);
            d.f.stock = stocks;
            d.step({ command: SUPER.fullRecall });
            expect(playing(d.f), String(stocks)).toBe(FULL_RECALL);
            expect(d.f.stock).toBe(stocks - 3);
            // The first recall is closed and its burn paid: a fresh one runs.
            const first = burnt(d.f);
            expect(first).toBeGreaterThan(0);
            expect(d.f.memory!.owed ?? null).toBeNull();
            expect(d.f.memory!.full).toMatchObject({
              paying: false,
              caught: 0,
              ticks: RECALL.ticks,
            });
            // The burn is not paid a second time as the cast ends (the old one,
            // owed to entry 3, would fire on the first idle tick).
            let up = 0;
            let last = first;
            for (let t = 0; t < CAST + 20; t++) {
              d.step();
              if (burnt(d.f) > last) up++;
              last = burnt(d.f);
            }
            expect(up, String(stocks)).toBe(0);
            expect(d.f.memory!.full).not.toBeNull();
            expect(d.f.memory!.full!.paying).toBe(false);
            // The new recall plays to its PAYBACK and burns once, as it ends.
            d.f.memory!.full!.ticks = 40;
            expect(rises(d, 600)).toBe(1);
            expect(d.f.memory!.full ?? null).toBeNull();
          }
        },
      );

      it('burns exactly once after a PAYBACK nothing is typed on: the burn the move owes, as it is out of it', () => {
        for (const [, key, how] of ends) {
          const d = duel(side, 150);
          learn(d.f, [ENTRY.punch, ENTRY.kick]);
          lastTick(d, key, how);
          expect(burnt(d.f)).toBe(0);
          expect(rises(d, 150)).toBe(1);
          expect(d.f.memory!.full ?? null).toBeNull();
          expect(d.f.memory!.owed ?? null).toBeNull();
          expect(shards(d.f)).toBe(0);
        }
      });

      // Every entry of his, with every stock, typed as PAYBACK ends: whatever it
      // is, the recall is over and the burn paid by the tick after, and only a
      // FULL RECALL with the stocks starts another.
      it('settles the recall for every command entry he types as it ends, with and without the stocks of a second recall', () => {
        const entries = entriesOf('delta').length;
        for (const stocks of [2, 5])
          for (let entry = 1; entry <= entries; entry++) {
            const d = duel(side, 150);
            lastTick(d, PAYBACK_HIT, 'hit');
            d.f.stock = stocks;
            const label = `${stocks} ${entry}`;
            d.step({ command: entry });
            d.step();
            const full = d.f.memory!.full ?? null;
            // A recall that runs is a new one, begun by the typed command.
            if (full) {
              expect(entry, label).toBe(SUPER.fullRecall);
              expect(stocks, label).toBeGreaterThanOrEqual(3);
              expect(full.paying, label).toBe(false);
            }
            expect(burnt(d.f), label).toBeGreaterThan(0);
            expect(playing(d.f) === 251 && memoryUnguarded(d.f), label).toBe(
              false,
            );
            // The tick after, the old burn is no longer owed.
            expect(d.f.memory!.owed ?? null, label).toBeNull();
          }
      });
    });
  },
);
