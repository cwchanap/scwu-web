import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { echoOf, memoryOf } from './characters';
import type { Who } from './characters';
import { entriesOf } from './commands';
import { Match } from './match';
import type { Effect, Input } from './matchTypes';
import { echoDamage, echoMay } from './rules/echo';
import { BURN_TICKS } from './rules/memory';
import { enter, knockOut, made, playing, scriptsOf } from './testing';

// DELTA's ECHO (HPA-1010, Part 3), on both sides of the screen. The rule it
// uses is rules/echo.ts (the afterimage, tested apart from him in
// rules/echo.test.ts); here it is DELTA's own numbers: his five echoable moves
// (moves.json), his command and his `echo` block (spec.json), against RYUKO.
const ECHO = 17170;
const COMMAND = 5;
const SPEC = echoOf('delta')!;
const MEMORY = memoryOf('delta')!;
const LANES = [17050, 17051, 17052];
const FULL_RECALL = 3;
const LIFE = 500;
// The 0.4 s of its own pose it takes, in which he is not free.
const POSE = 4;
const WINDOW = 100;

// The blow only these tests give RYUKO: a light hit of 10 that reaches wide.
const TAP = 99200;
beforeAll(() => {
  scriptsOf('ryuko')[TAP] = made(
    'ryuko',
    [30],
    [
      { t: 0, op: 'responses', ids: [1, 1, 2, 22, 23, 2] },
      {
        t: 1,
        op: 'box',
        slot: 0,
        x: -50,
        y: -200,
        w: 900,
        h: 400,
        kind: 7,
        damage: 10,
      },
      { t: 4, op: 'box', slot: 0, x: 0, y: 0, w: 0, h: 0, kind: 0, damage: 0 },
    ],
  );
});
afterAll(() => {
  delete scriptsOf('ryuko')[TAP];
});

// DELTA on side `side` (0 on the left, 1 on the right), `gap` canvas px from
// the opponent, past the intro, with all five stocks.
function duel(side: 0 | 1 = 0, gap = 120, foe: Who = 'ryuko') {
  const match = new Match(
    'practice',
    false,
    3,
    side ? [foe, 'delta'] : ['delta', foe],
  );
  while (match.roundTicks <= match.fightTick) match.step({}, {});
  const f = match.fighters[side];
  const other = match.fighters[1 - side];
  other.x = f.x + gap * f.facing;
  f.stock = f.maxStock;
  other.stock = other.maxStock;
  const toward: Input = side === 0 ? { right: true } : { left: true };
  const step = (mine: Input = {}, theirs: Input = {}) =>
    side ? match.step(theirs, mine) : match.step(mine, theirs);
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
  const body = () => match.effects.find((e): e is Effect => e.echo?.body === e);
  const echoes = () => match.effects.filter((e) => e.echo);
  return { match, f, other, step, run, toward, side, body, echoes };
}
type Duel = ReturnType<typeof duel>;

const base = (key: unknown) => Number(String(key).split('+')[0]);

// The five moves ECHO repeats: how each starts, the steps it takes, and the
// button and tick each later step is pressed on, with the gap RYUKO stands at
// (in reach of each, and 300 away for CRASH INTRUDE's pass).
interface Move {
  name: string;
  start: Input;
  button: 'punch' | 'kick';
  steps: number[];
  gap: number;
  // Whether `key` at `age` is a tick to press the next step's button on.
  press: (key: unknown, age: number) => boolean;
}
const VARIANTS = new Set(['17011', '17013', '17021', '17023', '179', '187']);
const MOVES: Move[] = [
  {
    name: 'the Lance chain',
    start: { punch: true },
    button: 'punch',
    steps: [178, 180, 181],
    gap: 90,
    press: (k, a) =>
      (VARIANTS.has(String(k)) && a === 3) ||
      (String(k) === '180+100' && a === 2) ||
      (String(k) === '180' && a === 10),
  },
  {
    name: 'the Split chain',
    start: { kick: true },
    button: 'kick',
    steps: [186, 188, 189],
    gap: 90,
    press: (k, a) =>
      (VARIANTS.has(String(k)) && a === 3) ||
      (String(k) === '188+100' && a === 2) ||
      (String(k) === '188' && a === 5),
  },
  {
    name: 'LUNGE·SPLIT·JOIN',
    start: { command: 6 },
    button: 'punch',
    steps: [17010, 17012, 17014],
    gap: 120,
    press: (k, a) => VARIANTS.has(String(k)) && a === 3,
  },
  {
    name: 'PASS·BACK·ROUND',
    start: { command: 9 },
    button: 'punch',
    steps: [17020, 17022, 17024],
    gap: 120,
    press: (k, a) => VARIANTS.has(String(k)) && a === 3,
  },
  {
    name: 'CRASH INTRUDE',
    start: { command: 15 },
    button: 'kick',
    steps: [17030, 17031, 17032],
    gap: 300,
    press: (k, a) =>
      (String(k) === '17030' && a === 95) ||
      (String(k) === '17031' && a === 70),
  },
];
const named = (moves: Move[]) => moves.map((m) => [m.name, m] as const);
const cases = MOVES.flatMap((move) =>
  [1, 2, 3].map((n) => [move.name, n, move] as const),
);

// The damage of each box of his in play (or of the afterimage's, `echo`),
// objects' too, added to `damages`.
function note(d: Duel, damages: Set<number>, echo = false) {
  const boxes = [
    ...(echo ? [] : [d.f.box, ...d.f.boxes]),
    ...d.match.effects
      .filter((e) => e.owner === d.side && !!e.echo === echo)
      .flatMap((e) => [e.box, ...e.boxes]),
  ];
  for (const box of boxes) if (box?.damage) damages.add(box.damage);
}

// He starts `move` and takes `n` of its steps (presses the later steps' buttons
// where each is read), leaving off on the tick he enters the last.
function perform(d: Duel, move: Move, n: number, damages = new Set<number>()) {
  d.step(move.start);
  for (let t = 0; t < 600 && (d.f.recording?.steps.length ?? 0) < n; t++) {
    note(d, damages);
    const press = d.f.action === 'script' && move.press(d.f.branch, d.f.age);
    d.step(press ? { [move.button]: true } : {});
  }
  expect(d.f.recording!.steps.map((s) => s.key)).toEqual(
    move.steps.slice(0, n),
  );
  return damages;
}
// Steps until he is free on his feet.
function finish(d: Duel, damages = new Set<number>()) {
  for (let t = 0; t < 800; t++) {
    note(d, damages);
    if (t && d.f.action === 'idle') break;
    d.step();
  }
  expect(d.f.action).toBe('idle');
  return damages;
}
// RYUKO starts `blow` (it lands on the next tick).
const hitBy = (d: Duel, blow: number) => enter(d.match, d.other, blow);
// A command by its entry, the shortcut the other tests use.
const press = (d: Duel, command = COMMAND) => d.step({ command });
// The keys of a motion as a player types it: two ticks each.
function motion(text: string, side: 0 | 1): Input[] {
  const keys: Record<string, Input> = {
    d: { crouch: true },
    f: { [side === 0 ? 'right' : 'left']: true },
    b: { [side === 0 ? 'left' : 'right']: true },
  };
  return text.split(' ').flatMap((token) => {
    const [dir, button] = token.split('+');
    const input: Input = {
      ...keys[dir],
      ...(button === 'G' && { punch: true }),
    };
    return [input, input];
  });
}

describe.each([0, 1] as const)(
  'DELTA’s ECHO (HPA-1010), as player %i',
  (side) => {
    describe('the spec and its command', () => {
      it('has the window of 1.0 s, 70% and the five moves of the ticket, the two chains one group', () => {
        expect(SPEC).toMatchObject({
          window: WINDOW,
          damage: 70,
          // A sage, not a lime: white goes to a pale green, red to an olive.
          tint: { mode: 0, r: -10, g: -4, b: -12, fade: 0 },
        });
        expect(SPEC.moves.map((m) => m.steps)).toEqual([
          [178, 180, 181, 186, 188, 189],
          [17010, 17012, 17014],
          [17020, 17022, 17024],
          [17030, 17031, 17032],
        ]);
        // CRASH INTRUDE is on its way off the screen until it lands.
        expect(SPEC.moves[3].ready).toEqual({
          17030: 111,
          17031: 87,
          17032: 51,
        });
      });

      it('is entry 5, ↓←↓←G, for one stock, and takes the cast’s super level', () => {
        expect(entriesOf('delta')[COMMAND - 1].name).toBe('ECHO');
        const d = duel(side, 300);
        d.step(MOVES[2].start);
        d.run(80);
        for (const input of motion('d b d b b+G', side)) d.step(input);
        d.step();
        expect(playing(d.f)).toBe(ECHO);
        expect(d.f.stock).toBe(d.f.maxStock - 1);
        expect(d.f.super).toBe(true);
      });
    });

    describe.each(cases)('%s, %i step(s)', (_, n, move) => {
      it('is repeated as far as he took it, from where it began, facing as it did, with 70% of each blow', () => {
        const d = duel(side, move.gap);
        const { x, y, facing } = d.f;
        const hurt = perform(d, move, n);
        const steps = d.f.recording!.steps.map((s) => ({ ...s }));
        finish(d, hurt);
        expect(d.f.recording!.steps).toEqual(steps);
        // Elsewhere, so the afterimage is where he was.
        d.f.x += 700 * d.f.facing;
        d.f.facing = -d.f.facing as 1 | -1;
        const stock = d.f.stock;
        press(d);
        expect(playing(d.f)).toBe(ECHO);
        expect(d.f.stock).toBe(stock - 1);
        const body = d.body()!;
        expect(body).toMatchObject({ x, y, facing, owner: side });
        // It plays what he did, a step at the tick he took it.
        const seen: [number, number][] = [];
        const echoed = new Set<number>();
        for (let t = 0; t < 800 && d.match.effects.includes(body); t++) {
          const id = base(body.clip);
          if (steps.some((s) => s.key === id) && seen.at(-1)?.[1] !== id)
            seen.push([body.echo!.ticks - (t ? 1 : 0), id]);
          note(d, echoed, true);
          d.step();
        }
        expect(seen.map(([, id]) => id)).toEqual(steps.map((s) => s.key));
        expect(seen.slice(1).map(([at]) => at)).toEqual(
          steps.slice(1).map((s) => s.at),
        );
        expect([...echoed].sort((a, b) => a - b)).toEqual(
          [...hurt]
            .map((damage) => echoDamage(body.echo!, damage))
            .sort((a, b) => a - b),
        );
        expect(d.echoes()).toEqual([]);
      });
    });

    describe('when he may', () => {
      // He is idle, and it is `after` ticks after the last tick of the move
      // he played (the tick the command is read on counted).
      const waited = (move: Move, after: number) => {
        const d = duel(side, move.gap);
        perform(d, move, 2);
        finish(d);
        const { last } = d.f.recording!;
        while (d.match.roundTicks + 1 - last < after) d.step();
        expect(d.match.roundTicks + 1 - last).toBe(after);
        const stock = d.f.stock;
        press(d);
        return { d, spent: stock - d.f.stock };
      };

      it.each(named(MOVES))(
        '%s: up to 1.0 s after its last tick, and not a tick later',
        (_, move) => {
          const first = waited(move, 20);
          expect(first.spent).toBe(1);
          expect(playing(first.d.f)).toBe(ECHO);
          const edge = waited(move, WINDOW);
          expect(edge.spent).toBe(1);
          expect(playing(edge.d.f)).toBe(ECHO);
          expect(edge.d.body()).toBeDefined();
          const late = waited(move, WINDOW + 1);
          expect(late.spent).toBe(0);
          expect(playing(late.d.f)).toBe('idle');
          expect(late.d.body()).toBeUndefined();
          expect(echoMay(late.d.f, late.d.match.roundTicks, false)).toBe(false);
        },
      );

      it('does nothing with no move to repeat, and costs and burns nothing', () => {
        const d = duel(side);
        d.f.memory = {
          slots: [{ who: 'ryuko', entry: 19, count: MEMORY.learnAt, met: 1 }],
          met: 1,
          burnt: 0,
          recall: 0,
        };
        press(d);
        d.run(20);
        expect(d.f.stock).toBe(d.f.maxStock);
        expect(playing(d.f)).toBe('idle');
        expect(d.body()).toBeUndefined();
        expect(d.f.memory!.burnt).toBe(0);
        expect(d.f.memory!.slots).toHaveLength(1);
      });

      it('does nothing for a move that is none of the five: a hit-up, a crouching punch', () => {
        const d = duel(side, 300);
        d.step({ crouch: true, punch: true });
        expect(d.f.recording).toBeNull();
        d.run(3);
        press(d);
        expect(d.f.stock).toBe(d.f.maxStock);
        expect(d.body()).toBeUndefined();
      });

      it('a refused command changes nothing: his crouching punch’s recovery plays out as if it were not typed', () => {
        const stale = (typed: boolean) => {
          const d = duel(side, 400);
          perform(d, MOVES[2], 1);
          finish(d);
          d.run(WINDOW + 20);
          d.step({ crouch: true, punch: true });
          const seen: unknown[] = [];
          for (let t = 0; t < 80; t++) {
            d.step(typed && t === 5 ? { command: COMMAND } : {});
            seen.push([playing(d.f), d.f.x, d.f.age]);
          }
          return { d, seen };
        };
        const plain = stale(false);
        const typed = stale(true);
        expect(typed.seen).toEqual(plain.seen);
        expect(typed.d.f.stock).toBe(typed.d.f.maxStock);
        expect(typed.d.body()).toBeUndefined();
      });

      it('does nothing while a FULL RECALL runs, whatever he did last, and the recall runs on', () => {
        const d = duel(side, 300);
        d.f.memory = {
          slots: [{ who: 'ryuko', entry: 19, count: MEMORY.learnAt, met: 1 }],
          met: 1,
          burnt: 0,
          recall: 0,
        };
        perform(d, MOVES[2], 1);
        finish(d);
        d.step({ command: FULL_RECALL });
        d.run(60);
        expect(d.match.roundTicks + 1 - d.f.recording!.last).toBeLessThan(
          WINDOW,
        );
        const stock = d.f.stock;
        const full = d.f.memory!.full;
        expect(full).toBeDefined();
        press(d);
        d.run(10);
        expect(d.f.stock).toBe(stock);
        expect(d.body()).toBeUndefined();
        expect(d.f.memory!.full).toBe(full);
        expect(d.f.memory!.full!.paying).toBe(false);
      });
    });

    describe('during a move', () => {
      it.each(named([MOVES[2], MOVES[3]]))(
        '%s: pressed at its tick 3, it takes over at once and repeats what he took',
        (_, move) => {
          const d = duel(side, move.gap);
          d.step(move.start);
          d.run(3);
          const { x } = d.f.recording!;
          press(d);
          expect(playing(d.f)).toBe(ECHO);
          expect(d.f.stock).toBe(d.f.maxStock - 1);
          d.run(2);
          expect(d.body()).toMatchObject({ x, owner: side });
          expect(base(d.body()!.clip)).toBe(move.steps[0]);
        },
      );

      it.each(named([MOVES[0], MOVES[1]]))(
        '%s: after its blow lands (not before, as no cancel is open), it takes over',
        (_, move) => {
          const d = duel(side, move.gap);
          d.step(move.start);
          for (let t = 0; t < 4; t++) d.step();
          press(d);
          expect(d.f.stock).toBe(d.f.maxStock);
          for (let t = 0; t < 120 && d.other.hp === d.other.maxHp; t++)
            d.step();
          expect(d.other.hp).toBeLessThan(d.other.maxHp);
          for (let t = 0; t < 30 && playing(d.f) !== ECHO; t++) press(d);
          expect(playing(d.f)).toBe(ECHO);
          expect(d.f.stock).toBe(d.f.maxStock - 1);
        },
      );

      it('CRASH INTRUDE: refused while he is off the screen, which changes nothing of the move, and open from each landing', () => {
        const trace = (typed: boolean) => {
          const d = duel(side, 300);
          d.step(MOVES[4].start);
          const rows: unknown[] = [];
          let accepted = -1;
          for (let t = 0; t < 140 && accepted < 0; t++) {
            const age = d.f.age;
            const key = String(d.f.branch);
            if (typed) press(d);
            else d.step();
            rows.push([key, d.f.x, d.f.y, d.f.age]);
            if (typed && playing(d.f) === ECHO) accepted = age;
          }
          return { d, rows, accepted };
        };
        const plain = trace(false);
        const typed = trace(true);
        // First taken on the tick he is on his 111th (the landing's), and the
        // move has played as it did before.
        expect(typed.accepted).toBe(110);
        expect(typed.rows.slice(0, -1)).toEqual(
          plain.rows.slice(0, typed.rows.length - 1),
        );
        expect(typed.d.f.stock).toBe(typed.d.f.maxStock - 1);
        for (const [key, ready] of [
          ['17031', 87],
          ['17032', 51],
        ] as const) {
          const d = duel(side, 300);
          perform(d, MOVES[4], key === '17031' ? 2 : 3);
          expect(String(d.f.branch)).toBe(key);
          let first = -1;
          for (let t = 0; t < 120 && first < 0; t++) {
            const age = d.f.age;
            press(d);
            if (playing(d.f) === ECHO) first = age;
          }
          expect(first + 1, key).toBe(ready);
        }
      });
    });

    describe('the afterimage', () => {
      // Standing behind where it began, with the opponent in front of it, all
      // life, and both idle, as the afterimage would find them.
      const behind = (d: Duel, gap: number) => {
        const rec = d.f.recording!;
        d.f.x = rec.x - 200 * rec.facing;
        d.f.facing = rec.facing;
        d.other.x = rec.x + gap * rec.facing;
        d.other.hp = LIFE;
        d.f.hp = LIFE;
        d.run(40);
      };
      it('is guarded as any blow is, and its chip is 70% of the move’s', () => {
        const move = MOVES[2];
        const d = duel(side, move.gap);
        d.step(move.start);
        const real: number[] = [];
        for (let t = 0; t < 100; t++) {
          const hp = d.other.hp;
          d.step({}, d.toward);
          if (hp !== d.other.hp) real.push(hp - d.other.hp);
          if (t > 5 && d.f.action === 'idle') break;
        }
        expect(real).toHaveLength(1);
        behind(d, move.gap);
        press(d);
        const echoed: number[] = [];
        for (let t = 0; t < 150; t++) {
          const hp = d.other.hp;
          d.step({}, d.toward);
          if (hp !== d.other.hp) echoed.push(hp - d.other.hp);
        }
        // The unguarded blow is 16 and 11, the chip the same share of each.
        expect(echoed).toEqual([Math.round(real[0] * 0.7)]);
        expect(echoed[0]).toBeLessThan(11);
      });

      it('hurts through his stop: he is free within its own pose, and no blow of it holds, cancels or marks him', () => {
        const d = duel(side, 120);
        perform(d, MOVES[2], 3);
        finish(d);
        behind(d, 120);
        const hp = d.other.hp;
        d.f.caught = null;
        press(d);
        let free = -1;
        let struck = false;
        for (let t = 0; t < 200 && d.body(); t++) {
          if (free < 0 && d.f.action === 'idle') free = t;
          struck ||= d.other.hp < hp;
          expect(d.f.hitStop).toBe(0);
          expect(d.f.contact).toBeFalsy();
          expect(d.f.caught).toBeFalsy();
          d.step();
        }
        expect(struck).toBe(true);
        expect(free).toBeGreaterThanOrEqual(0);
        expect(d.f.super).toBe(false);
      });

      it('is free to act the moment it starts: he can begin another move while it plays, which it does not notice', () => {
        const d = duel(side, 120);
        perform(d, MOVES[2], 3);
        finish(d);
        behind(d, 600);
        const steps = d.f.recording!.steps.map((s) => ({ ...s }));
        press(d);
        d.run(POSE + 1);
        expect(d.f.action).toBe('idle');
        const body = d.body()!;
        d.step({ punch: true });
        expect(playing(d.f)).toBe(178);
        expect(d.f.recording!.steps).toHaveLength(1);
        d.run(100);
        expect(d.match.effects.includes(body)).toBe(false);
        expect(steps).toHaveLength(3);
      });

      it('opens no cancel for him: his own blow that has met nothing stays unconnected while the afterimage’s lands', () => {
        const d = duel(side, 120);
        perform(d, MOVES[2], 1);
        finish(d);
        behind(d, 120);
        press(d);
        d.run(POSE + 1);
        const body = d.body()!;
        while (body.echo!.ticks < 4) d.step();
        d.step({ punch: true });
        expect(playing(d.f)).toBe(178);
        const hp = d.other.hp;
        let armed = false;
        for (let t = 0; t < 40; t++) {
          d.step();
          armed ||= d.f.contact === 1;
          expect(d.f.contact).not.toBe(2);
        }
        // His blow was up while its blow landed, and he was not joined to it.
        expect(armed).toBe(true);
        expect(d.other.hp).toBeLessThan(hp);
      });

      it('is one at a time, and an afterimage is never of an afterimage', () => {
        const d = duel(side, 400);
        perform(d, MOVES[2], 1);
        finish(d);
        const recording = structuredClone({
          ...d.f.recording!,
          move: undefined,
        });
        const stock = d.f.stock;
        press(d);
        d.run(POSE + 1);
        const body = d.body()!;
        expect(body).toBeDefined();
        // Again with it standing: nothing, and no stock.
        d.run(5);
        press(d);
        d.run(5);
        expect(d.f.stock).toBe(stock - 1);
        expect(d.echoes().filter((e) => e.echo!.body === e)).toEqual([body]);
        // It is gone in a while; he may again, within 1.0 s of his own move,
        // and the afterimage is of that move again.
        for (let t = 0; t < 200 && d.match.effects.includes(body); t++)
          d.step();
        expect(d.match.effects.includes(body)).toBe(false);
        expect({ ...d.f.recording!, move: undefined }).toEqual(recording);
        expect(d.match.roundTicks + 1 - d.f.recording!.last).toBeLessThan(
          WINDOW,
        );
        press(d);
        expect(d.f.stock).toBe(stock - 2);
        d.run(POSE + 1);
        const second = d.body()!;
        expect(second).not.toBe(body);
        expect(base(second.clip)).toBe(17010);
        expect(second.echo!.steps).toHaveLength(1);
      });

      it('is not a fighter: nothing targets it, it moves no camera, and a blow at where it stands goes through', () => {
        const trace = (echo: boolean, striking: boolean) => {
          const d = duel(side, 120);
          perform(d, MOVES[2], 3);
          finish(d);
          const rec = d.f.recording!;
          d.f.x = rec.x - 300 * rec.facing;
          d.f.facing = rec.facing;
          d.f.caught = null;
          // RYUKO far from it, or behind it, striking at it.
          d.other.x = rec.x + (striking ? -60 : 1000) * rec.facing;
          d.other.facing = rec.facing;
          d.other.caught = null;
          if (echo) press(d);
          else d.step();
          const cameras: number[] = [];
          for (let t = 0; t < 120; t++) {
            d.step({}, striking && t % 40 === 5 ? { punch: true } : {});
            cameras.push(d.match.cameraX);
            expect(d.match.fighters).toHaveLength(2);
            expect(d.other.target).toBe(d.f);
            expect(d.f.target).toBe(d.other);
            if (striking) expect(d.other.caught).toBeFalsy();
          }
          return { d, cameras };
        };
        const plain = trace(false, false);
        expect(trace(true, false).cameras).toEqual(plain.cameras);
        const struck = trace(true, true);
        // Nothing of it was struck: it played on to its end and he was not
        // hurt, nor was RYUKO by anything of his.
        expect(struck.d.f.hp).toBe(LIFE);
        expect(struck.d.echoes()).toEqual([]);
      });

      it('is not a catch, a riposte or a shard for a DELTA opponent, and it hurts him as any blow does', () => {
        const move = MOVES[2];
        const learned = (d: Duel) => {
          d.other.memory = {
            slots: [{ who: 'delta', entry: 6, count: MEMORY.learnAt, met: 1 }],
            met: 1,
            burnt: 0,
            recall: 0,
          };
        };
        // He catches the move itself.
        const control = duel(side, move.gap, 'delta');
        learned(control);
        control.step(move.start);
        control.run(60);
        expect(control.other.memory!.met).toBe(2);
        expect(control.other.hp).toBe(LIFE);

        const d = duel(side, 400, 'delta');
        learned(d);
        d.step(move.start);
        d.run(60);
        expect(d.other.memory!.met).toBe(1);
        behind(d, move.gap);
        learned(d);
        press(d);
        const seen = new Set<unknown>();
        for (let t = 0; t < 120; t++) {
          d.step();
          seen.add(playing(d.other));
        }
        expect(d.other.hp).toBeLessThan(LIFE);
        expect(d.other.hp).toBe(LIFE - 11);
        expect(seen.has(17060)).toBe(false);
        expect(d.other.memory!.met).toBe(1);
        expect(d.other.memory!.slots).toEqual([
          { who: 'delta', entry: 6, count: MEMORY.learnAt, met: 1 },
        ]);
      });
    });

    describe('CRASH INTRUDE’s lane lines', () => {
      // The ticks (from the first of the step) its lane lines appear on, and
      // the ticks a blow of its begins on, of his own move or of the
      // afterimage's.
      const watch = (d: Duel, ticks: number, echo: boolean) => {
        const seen = new Set<Effect>();
        const lanes: number[] = [];
        const blows: number[] = [];
        let was = false;
        for (let t = 0; t < ticks; t++) {
          d.step();
          for (const e of d.match.effects)
            if (
              LANES.includes(base(e.clip)) &&
              !!e.echo === echo &&
              !seen.has(e)
            ) {
              seen.add(e);
              if (lanes.at(-1) !== t) lanes.push(t);
            }
          const body = d.body();
          const box = echo ? body?.box : d.f.box;
          if (box?.damage && !was) blows.push(t);
          was = !!box?.damage;
        }
        return { lanes, blows };
      };

      it('appear again, where and when they did, 0.5 s ahead of each pass', () => {
        const d = duel(side, 300);
        const move = MOVES[4];
        d.step(move.start);
        // Taken as `perform` does, with the watch on.
        const own = { lanes: [] as number[], blows: [] as number[] };
        const seen = new Set<Effect>();
        let was = false;
        for (let t = 0; t < 400; t++) {
          const key = String(d.f.branch);
          const age = d.f.age;
          const press = d.f.action === 'script' && move.press(key, age);
          d.step(press ? { kick: true } : {});
          for (const e of d.match.effects)
            if (LANES.includes(base(e.clip)) && !e.echo && !seen.has(e)) {
              seen.add(e);
              if (own.lanes.at(-1) !== t) own.lanes.push(t);
            }
          if (d.f.box?.damage && !was) own.blows.push(t);
          was = !!d.f.box?.damage;
          if (t && d.f.action === 'idle') break;
        }
        expect(d.f.recording!.steps).toHaveLength(3);
        expect(own.lanes).toHaveLength(3);
        // 0.5 s before each of the two passes (the line is up 51 ticks).
        for (const i of [0, 1])
          expect(own.blows[i] - own.lanes[i]).toBeGreaterThanOrEqual(50);
        // The dive's line is its own: the same ticks again in the echo.
        const rec = d.f.recording!;
        d.f.x = rec.x - 200 * rec.facing;
        d.f.facing = rec.facing;
        d.other.x = rec.x + 300 * rec.facing;
        press(d);
        const body = d.body()!;
        const echo = watch(d, 400, true);
        expect(d.match.effects.includes(body)).toBe(false);
        expect(echo.lanes).toHaveLength(3);
        expect(echo.lanes.map((t) => t - echo.lanes[0])).toEqual(
          own.lanes.map((t) => t - own.lanes[0]),
        );
        expect(echo.blows.map((t) => t - echo.lanes[0])).toEqual(
          own.blows.map((t) => t - own.lanes[0]),
        );
        // None of the lines is his: the lines of the afterimage are its own.
        expect(d.echoes()).toEqual([]);
      });
    });

    describe('in BLASTER, and with the shards', () => {
      it('works in BLASTER as above 30%: repeated, at 70%, for one stock', () => {
        const d = duel(side, 120);
        // RYUKO's blow takes him to 150: the crack, then BLASTER, and RYUKO
        // is on his feet again.
        d.f.hp = 160;
        hitBy(d, TAP);
        for (let t = 0; t < 400 && !d.f.phase?.on; t++) d.step();
        expect(d.f.phase?.on).toBe(true);
        for (
          let t = 0;
          t < 400 && !(d.f.action === 'idle' && !d.f.phase!.safe);
          t++
        )
          d.step();
        for (let t = 0; t < 200 && d.other.action !== 'idle'; t++) d.step();
        d.other.hp = LIFE;
        d.f.stock = d.f.maxStock;
        d.other.x = d.f.x + 120 * d.f.facing;
        const move = MOVES[2];
        const hurt = perform(d, move, 2);
        finish(d, hurt);
        const rec = d.f.recording!;
        d.f.x = rec.x - 200 * rec.facing;
        d.f.facing = rec.facing;
        d.other.x = rec.x + 120 * rec.facing;
        d.other.hp = LIFE;
        d.run(40);
        const stock = d.f.stock;
        press(d);
        expect(playing(d.f)).toBe(ECHO);
        expect(d.f.stock).toBe(stock - 1);
        const echoed = new Set<number>();
        for (let t = 0; t < 300 && (t < 5 || d.body()); t++) {
          note(d, echoed, true);
          d.step();
        }
        expect(d.other.hp).toBeLessThan(LIFE);
        expect([...echoed].sort((a, b) => a - b)).toEqual(
          [...hurt]
            .map((damage) => Math.max(1, Math.round(damage * 0.7)))
            .sort((a, b) => a - b),
        );
        expect(d.f.phase?.on).toBe(true);
      });

      it('burns the shards as it starts, as a super does', () => {
        const d = duel(side, 120);
        perform(d, MOVES[2], 1);
        finish(d);
        d.f.memory = {
          slots: [{ who: 'ryuko', entry: 19, count: MEMORY.learnAt, met: 1 }],
          met: 1,
          burnt: 0,
          recall: 0,
        };
        press(d);
        d.step();
        expect(d.f.memory!.burnt).toBeGreaterThan(0);
        d.run(BURN_TICKS + 5);
        expect(d.f.memory!.burnt).toBe(0);
        expect(d.f.memory!.slots).toEqual([]);
      });
    });

    describe('with the round', () => {
      const started = () => {
        const d = duel(side, 120);
        perform(d, MOVES[2], 3);
        finish(d);
        const rec = d.f.recording!;
        d.f.x = rec.x - 200 * rec.facing;
        d.f.facing = rec.facing;
        d.other.x = rec.x + 120 * rec.facing;
        d.other.hp = LIFE;
        d.run(40);
        press(d);
        d.run(20);
        expect(d.body()).toBeDefined();
        return d;
      };

      it('goes when he is knocked out, and its blows stop', () => {
        const d = started();
        const hp = d.other.hp;
        knockOut(d.match, d.f, d.other);
        d.run(3);
        expect(d.echoes()).toEqual([]);
        const after = d.other.hp;
        d.run(150);
        expect(d.other.hp).toBe(after);
        expect(after).toBeLessThanOrEqual(hp);
      });

      it('goes when its own blow knocks the opponent out, and no blow of it lands after the round is decided', () => {
        const d = started();
        d.other.hp = 1;
        d.run(60);
        expect(d.other.hp).toBe(0);
        expect(d.echoes()).toEqual([]);
        d.run(100);
        expect(d.other.hp).toBe(0);
      });

      it('begins the crack and BLASTER at the same tick it would without it', () => {
        const crack = (echo: boolean) => {
          const d = duel(side, 120);
          perform(d, MOVES[2], 3);
          finish(d);
          const rec = d.f.recording!;
          d.f.x = rec.x - 200 * rec.facing;
          d.f.facing = rec.facing;
          d.other.x = rec.x + 120 * rec.facing;
          d.other.hp = LIFE;
          d.f.hp = 160;
          d.run(40);
          if (echo) press(d);
          else d.step();
          d.run(10);
          d.other.x = d.f.x + 100 * d.f.facing;
          hitBy(d, TAP);
          let t = 0;
          while (t < 300 && !d.f.phase?.on) {
            d.step();
            t++;
          }
          return { d, t };
        };
        const plain = crack(false);
        const echoed = crack(true);
        expect(echoed.t).toBe(plain.t);
        expect(echoed.d.f.phase?.on).toBe(true);
        expect(echoed.d.f.hp).toBe(plain.d.f.hp);
        expect(playing(echoed.d.f)).toBe(playing(plain.d.f));
      });

      it('stays inside the stage’s ends when he began at a wall', () => {
        const d = duel(side, 120);
        const ends = (d.match as unknown as { stageWidth: number }).stageWidth;
        d.f.x = d.f.facing === 1 ? (ends - 50) * 1.5 - 20 : 50 * 1.5 + 20;
        d.other.x = d.f.x + 120 * d.f.facing;
        perform(d, MOVES[2], 2);
        finish(d);
        d.f.x = ends * 0.75;
        press(d);
        for (let t = 0; t < 300 && (t < 5 || d.body()); t++) {
          d.step();
          const body = d.body();
          if (body) {
            expect(body.x).toBeGreaterThanOrEqual(50 * 1.5);
            expect(body.x).toBeLessThanOrEqual((ends - 50) * 1.5);
          }
        }
      });
    });
  },
);
