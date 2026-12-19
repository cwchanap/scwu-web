import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { animationFrame } from '../animations';
import { CHARACTERS } from '../characters';
import type { PhaseSpec } from '../characters';
import type { CpuEntry } from '../cpu';
import { Match } from '../match';
import type { Fighter, Input } from '../matchTypes';
import { inject } from '../commands';
import { enter, made, playing, scriptsOf, spawn } from '../testing';
import { aura, colorSwap, glow } from './index';
import {
  DUE_LIMIT,
  FADE_TICKS,
  PHASE_ON,
  phaseArmour,
  phaseAura,
  phaseRead,
  phaseSafe,
  phaseSwap,
  phaseTint,
  phaseUnguarded,
  phaseWalk,
} from './phase';

// HPA-1010: the phase at a life mark (rules/phase.ts) on its own, for any
// fighter, with a spec that only these tests give RYUKO and a tiny move of its
// own, so nothing of DELTA's crack or BLASTER is in it (they are in
// deltaCrack.test.ts). RYUKO is the fighter in the phase, KIKI strikes him with
// tiny blows that only these tests give her.
const MOVE = 99060; // the phase's move: his `phase` event 10 ticks in, 40 long
const AURA = 99061; // the aura's object
const HIT = 99062; // a light hit, 10
const SMASH = 99063; // a hit that launches, 10
const THREE = 99064; // three light hits at 0, 8 and 16 ticks
const KILL = 99065; // a hit of 600
const SHOT = 99066; // an object whose box hits at once, 10
const SHOCK = 99070; // a hit of 10 that holds him in the shock that loops
const ENDLESS = 99071; // RYUKO's own move that never ends
const GRAB_SOON = 99072; // a hit of 10, and a hold of whoever it hit 8 ticks later
const GRAB_LATE = 99073; // the same hold 70 ticks later, once his move has begun
const TAKE_MOVE = 99074; // a hit of 10, and a take of 30 with no hold 70 ticks later
const TAKE_LATE = 99075; // the same take 120 ticks later, his move over
const COST = 99067; // RYUKO's own move: it costs 60 life (no hit)
const LONG = 99068; // RYUKO's own move of 60 ticks, with a body
const BLOW = 99069; // RYUKO's own light hit, 10
const OWN = [MOVE, AURA, COST, LONG, BLOW, ENDLESS];
const THEIRS = [
  HIT,
  SMASH,
  THREE,
  KILL,
  SHOT,
  SHOCK,
  GRAB_SOON,
  GRAB_LATE,
  TAKE_MOVE,
  TAKE_LATE,
];
// The spec is the roster's data: only these tests give RYUKO one.
const roster = CHARACTERS.ryuko as { phase?: PhaseSpec };
const MARK = 200;
const MOVE_TICKS = 40;
const MOVE_PHASE_TICK = 10;
const TINT = { mode: 0, r: -5, g: 4, b: -5, fade: 0 };
const SPEC: PhaseSpec = {
  at: MARK,
  move: MOVE,
  stocks: 3,
  tint: TINT,
  swap: 'lit',
  aura: AURA,
  guard: false,
  walk: 350,
  armour: true,
};
// A table of its own for a CPU to play while in the phase.
const OTHER_TABLE: CpuEntry[] = [
  { flags: 0, probability: 100, min: 0, max: 900, steps: [] },
];

const hit = (ids: number[], damage: number, t = 0) => [
  { t, op: 'responses', ids },
  {
    t,
    op: 'box',
    slot: 0,
    x: -50,
    y: -200,
    w: 900,
    h: 400,
    kind: 7,
    damage,
  },
];
const LIGHT = [1, 1, 2, 22, 23, 2];
const LAUNCH = [19, 19, 17, 25, 26, 17];
// Response 33: HIT SHOCK INFIN, which loops until a strike ends it.
const LOOP = [33, 33, 33, 33, 33, 33];
// A move that has a body, as a fighter's own moves do: a script `made` has none,
// and a fighter with no body cannot be hit.
const bodied = (script: ReturnType<typeof made>) => {
  for (const frame of script.frames)
    Object.assign(frame, {
      body: [{ x: -1, y: -92, w: 37, h: 102, kind: 3, taken: 100 }],
    });
  return script;
};

beforeAll(() => {
  const ryuko = scriptsOf('ryuko');
  ryuko[MOVE] = bodied(
    made(
      'ryuko',
      [MOVE_PHASE_TICK, MOVE_TICKS - MOVE_PHASE_TICK],
      [
        { t: 0, op: 'variable', index: 2, value: 1 },
        { t: MOVE_PHASE_TICK, op: 'phase' },
        { t: MOVE_TICKS - 1, op: 'variable', index: 2 },
      ],
    ),
  );
  ryuko[AURA] = made('ryuko', [6, 6], [], 0);
  ryuko[COST] = bodied(
    made(
      'ryuko',
      [20],
      [
        {
          t: 0,
          op: 'power',
          selfLife: -60,
          selfPower: 0,
          otherLife: 0,
          otherPower: 0,
        },
      ],
    ),
  );
  ryuko[LONG] = bodied(made('ryuko', [60], []));
  ryuko[BLOW] = made('ryuko', [30], hit(LIGHT, 10));
  // Loops its one display for ever: no blow can end it while he is safe.
  ryuko[ENDLESS] = bodied(made('ryuko', [30], [], 0));
  const kiki = scriptsOf('kiki');
  kiki[HIT] = made('kiki', [30], hit(LIGHT, 10));
  kiki[SMASH] = made('kiki', [30], hit(LAUNCH, 10));
  kiki[THREE] = made(
    'kiki',
    [30],
    [0, 8, 16].flatMap((t) => hit(LIGHT, 10, t)),
  );
  kiki[KILL] = made('kiki', [30], hit(LAUNCH, 600));
  kiki[SHOT] = made('kiki', [30], hit(LIGHT, 10));
  kiki[SHOCK] = made('kiki', [30], hit(LOOP, 10));
  // A hit, then op 0x07 on whoever it hit: his reaction, held where it stands.
  const grab = (t: number) =>
    made(
      'kiki',
      [t, 200],
      [...hit(LIGHT, 10), { t, op: 'hold', flags: 0, pose: 0, x: 60, y: 0 }],
    );
  kiki[GRAB_SOON] = grab(8);
  kiki[GRAB_LATE] = grab(70);
  // A hit, then op 0x15's take on whoever she met, with no hold between.
  const take = (t: number) =>
    made(
      'kiki',
      [t, 200],
      [
        ...hit(LIGHT, 10),
        {
          t,
          op: 'power',
          selfLife: 0,
          selfPower: 0,
          otherLife: -30,
          otherPower: 0,
        },
      ],
    );
  kiki[TAKE_MOVE] = take(70);
  kiki[TAKE_LATE] = take(120);
  roster.phase = SPEC;
});

afterAll(() => {
  // The test files share one module graph (isolate is off).
  delete roster.phase;
  for (const key of OWN) delete scriptsOf('ryuko')[key];
  for (const key of THEIRS) delete scriptsOf('kiki')[key];
});

// RYUKO on seat `seat` (0 on the left) and KIKI on the other, both past the
// intro. `hurt(key)` has KIKI play a blow; `until` steps to a condition.
function duel(seat: 0 | 1 = 0, mode: 'practice' | 'cpu' = 'practice') {
  const match = new Match(
    mode,
    false,
    3,
    seat ? ['kiki', 'ryuko'] : ['ryuko', 'kiki'],
  );
  while (match.roundTicks <= match.fightTick) match.step({}, {});
  const f = match.fighters[seat];
  const other = match.fighters[1 - seat];
  other.x = f.x + 120 * f.facing;
  const step = (mine: Input = {}, theirs: Input = {}) =>
    seat ? match.step(theirs, mine) : match.step(mine, theirs);
  const idle = (ticks: number) => {
    for (let t = 0; t < ticks; t++) step();
  };
  const hurt = (key: number) => enter(match, other, key);
  const until = (done: () => boolean, limit = 600) => {
    for (let t = 0; t < limit && !done(); t++) step();
    return done();
  };
  // His life at `hp`, then the blow: the tick it lands on.
  const strike = (hp: number, key = HIT) => {
    f.hp = hp;
    hurt(key);
    idle(2);
  };
  return { match, f, other, step, idle, hurt, until, strike, seat };
}
type Duel = ReturnType<typeof duel>;

// Steps until his move has put him in the phase.
const begun = (d: Duel) => d.until(() => !!d.f.phase?.on);
// Steps until his move is over: on his feet, no longer safe.
const over = (d: Duel) =>
  d.until(() => !!d.f.phase && !d.f.phase.safe && !d.f.phase.due);

describe.each([0, 1] as const)(
  'the phase at a life mark, on seat %i',
  (seat) => {
    describe('the mark', () => {
      it('takes a hit to the mark exactly, or below, and no hit above it', () => {
        const exact = duel(seat);
        exact.strike(MARK + 10);
        expect(exact.f.hp).toBe(MARK);
        expect(exact.f.phase).toMatchObject({ due: true, safe: true });

        const below = duel(seat);
        below.strike(MARK + 3);
        expect(below.f.hp).toBe(MARK - 7);
        expect(below.f.phase).not.toBeNull();

        const above = duel(seat);
        above.strike(MARK + 11);
        expect(above.f.hp).toBe(MARK + 1);
        expect(above.f.phase).toBeNull();
        above.idle(200);
        expect(playing(above.f)).not.toBe(MOVE);
      });

      it('is not begun by a hit that knocks him out, or by one from below the mark', () => {
        const ko = duel(seat);
        ko.strike(MARK + 5, KILL);
        expect(ko.f.hp).toBe(0);
        expect(ko.f.phase).toBeNull();
        ko.idle(200);
        expect(ko.f.phase).toBeNull();
        expect(playing(ko.f)).not.toBe(MOVE);
      });

      it('counts a guarded hit’s chip, and not a loss that is no hit', () => {
        // Holding back, as KIKI faces him, the same blow is guarded: its chip
        // (1) takes him to the mark.
        const chip = duel(seat);
        chip.f.hp = MARK + 1;
        chip.hurt(HIT);
        const back: Input = { [seat ? 'right' : 'left']: true };
        for (let t = 0; t < 3; t++) chip.step(back);
        expect(playing(chip.f)).toMatch(/block|guard/i);
        expect(chip.f.hp).toBeLessThanOrEqual(MARK);
        expect(chip.f.hp).toBeGreaterThan(MARK - 5);
        expect(chip.f.phase).not.toBeNull();

        // His own move's cost takes him below it, and starts nothing.
        const cost = duel(seat);
        cost.f.hp = MARK + 30;
        enter(cost.match, cost.f, COST);
        cost.idle(30);
        expect(cost.f.hp).toBeLessThan(MARK);
        expect(cost.f.phase).toBeNull();
      });

      it('comes once a round: a second crossing does nothing, and the next round has one again', () => {
        const d = duel(seat);
        d.strike(MARK + 10);
        expect(begun(d)).toBe(true);
        expect(over(d)).toBe(true);
        const before = d.f.phase;
        // Below the mark already, hit again, and again once it is over.
        const hp = d.f.hp;
        d.hurt(HIT);
        d.until(() => d.f.hp < hp);
        expect(d.f.phase).toBe(before);
        expect(d.f.phase).toMatchObject({ due: false, on: true, safe: false });
        d.idle(200);
        expect(playing(d.f)).not.toBe(MOVE);

        // The match seats new fighters for the next round: a clean slate.
        d.f.hp = 0;
        d.other.hp = 0;
        const fresh = new Match(
          'practice',
          false,
          3,
          seat ? ['kiki', 'ryuko'] : ['ryuko', 'kiki'],
        );
        expect(fresh.fighters[seat].phase).toBeNull();
      });
    });

    describe('the hit lands and nothing else can hit him until the move is over', () => {
      it('lets that hit land, and no more of a blow that has three', () => {
        const d = duel(seat);
        d.f.hp = MARK + 10;
        d.hurt(THREE);
        d.idle(40);
        // Only the first of the three: 10, and safe from the others.
        expect(d.f.hp).toBe(MARK);
        expect(phaseSafe(d.f)).toBe(true);
      });

      it('meets no second hit on the same tick: a shot and a blow together are one hit', () => {
        const both = () => {
          const d = duel(seat);
          d.f.hp = MARK + 10;
          d.hurt(HIT);
          spawn(d.match, 1 - seat, SHOT, {
            x: d.other.x,
            y: 0,
            facing: d.other.facing,
          });
          d.idle(3);
          return d;
        };
        // Without a phase both land, 10 each...
        delete roster.phase;
        const plain = both();
        roster.phase = SPEC;
        expect(plain.f.hp).toBe(MARK - 10);
        // ...with one, the first takes him to the mark and the second finds him
        // safe: nothing is taken.
        const d = both();
        expect(d.f.phase).not.toBeNull();
        expect(d.f.hp).toBe(MARK);
      });

      it('is safe from the hit until the move is over, then hit as anyone: all of it', () => {
        const d = duel(seat);
        d.strike(MARK + 10);
        const hp = d.f.hp;
        let safe = 0;
        while (!d.f.phase!.on || d.f.phase!.safe) {
          // KIKI strikes him over and over in all that time: no loss while he
          // is safe (the tick the move ends, he is free to be hit already).
          if (d.other.action !== 'script') d.hurt(HIT);
          d.step();
          if (phaseSafe(d.f)) expect(d.f.hp).toBe(hp);
          safe++;
          if (safe > 400) throw new Error('never over');
        }
        expect(safe).toBeGreaterThan(MOVE_TICKS);
        // Out of the move, a hit lands.
        d.until(() => d.other.action !== 'script');
        d.hurt(HIT);
        d.idle(3);
        expect(d.f.hp).toBeLessThan(hp);
      });

      it.each([
        ['a punch', { punch: true }],
        ['a dash', { dash: true }],
        ['a super', { command: 1 }],
      ] as const)(
        'is over as his move ends into %s pressed in its last ticks: he is hit in the move he chose',
        (_, press) => {
          for (const from of [MOVE_TICKS - 8, MOVE_TICKS - 3, MOVE_TICKS]) {
            const d = duel(seat);
            d.f.stock = d.f.maxStock;
            d.strike(MARK + 10);
            expect(d.until(() => playing(d.f) === MOVE)).toBe(true);
            // Pressed from tick `from` of the move on, every other tick.
            let own = -1;
            for (let t = 0; t < 80 && own < 0; t++) {
              d.step(t >= from && t % 2 ? press : {});
              const key = playing(d.f);
              if (typeof key === 'number' && key !== MOVE) own = t;
              // Never in a move of his own and safe.
              expect(
                typeof key === 'number' && key !== MOVE && phaseSafe(d.f),
                String(from),
              ).toBe(false);
            }
            expect(own, String(from)).toBeGreaterThanOrEqual(MOVE_TICKS - 2);
            // The blow that meets him in it lands.
            const hp = d.f.hp;
            d.hurt(HIT);
            d.idle(3);
            expect(d.f.hp, String(from)).toBeLessThan(hp);
          }
        },
      );

      it('is over the tick he is out of the move: a blow that lands on it lands, one a tick before it does not', () => {
        // The step on which he leaves the move, counted from the move's first.
        const dry = duel(seat);
        dry.strike(MARK + 10);
        expect(dry.until(() => playing(dry.f) === MOVE)).toBe(true);
        let leave = 0;
        while (dry.f.action === 'script' && leave < 200) {
          dry.step();
          leave++;
        }
        expect(leave).toBeGreaterThanOrEqual(MOVE_TICKS - 2);
        // KIKI's blow lands on the step after she is given it, on one tick only.
        for (const before of [1, 0]) {
          const d = duel(seat);
          d.strike(MARK + 10);
          expect(d.until(() => playing(d.f) === MOVE)).toBe(true);
          for (let t = 1; t < leave - before; t++) d.step();
          const hp = d.f.hp;
          d.hurt(HIT);
          d.step();
          if (before) expect(d.f.hp).toBe(hp);
          else {
            expect(d.f.action).not.toBe('script');
            expect(d.f.hp).toBeLessThan(hp);
          }
        }
      });

      it('lets a throw whiff and a shot go through him', () => {
        const d = duel(seat);
        d.strike(MARK + 10);
        expect(phaseSafe(d.f)).toBe(true);
        const hp = d.f.hp;
        spawn(d.match, 1 - seat, SHOT, { x: d.f.x, y: 0 }, undefined);
        d.idle(5);
        expect(d.f.hp).toBe(hp);
      });
    });

    describe('the move waits until he is able', () => {
      it('begins at once on his feet once the reaction is over', () => {
        const d = duel(seat);
        d.strike(MARK + 10);
        expect(playing(d.f)).not.toBe(MOVE);
        expect(d.until(() => playing(d.f) === MOVE)).toBe(true);
        // Turned to the other, who stands in front of him.
        expect(d.f.facing).toBe(d.other.x > d.f.x ? 1 : -1);
        expect(d.f.phase).toMatchObject({ due: false, safe: true, on: false });
      });

      // Every press he could make, each tick (a command is typed as the
      // command key of the HUD's list, RYUKO's entry 1 a super).
      const MASHES: Record<string, (t: number) => Input> = {
        punch: (t) => (t % 2 ? { punch: true } : {}),
        kick: (t) => (t % 2 ? { kick: true } : {}),
        jump: (t) => (t % 2 ? { jump: true } : {}),
        dash: (t) => (t % 3 === 1 ? { dash: true } : {}),
        super: (t) => (t % 2 ? { command: 1 } : {}),
        everything: (t) =>
          [
            { punch: true },
            { kick: true },
            { jump: true },
            { dash: true },
            { command: 1 },
          ][t % 5],
      };

      it.each([
        ['a light hit', HIT],
        ['a launch', SMASH],
      ])(
        'reads no input while he is due: pressing every button through %s does not put the move off',
        (_, blow) => {
          // From the blow to the first tick of the move, with a press (or
          // none) on every tick.
          const wait = (mash?: (t: number) => Input) => {
            const d = duel(seat);
            d.f.stock = d.f.maxStock;
            d.f.hp = MARK + 10;
            d.hurt(blow);
            const seen = new Set<unknown>();
            let ticks = 0;
            while (ticks < 800 && playing(d.f) !== MOVE) {
              d.step(mash?.(ticks) ?? {});
              // What he plays from the tick after the blow has put him in the
              // phase (the press of the tick it lands may begin a move of his
              // own, which the blow interrupts).
              if (ticks > 0) seen.add(playing(d.f));
              ticks++;
            }
            return { ticks, seen, d };
          };
          const base = wait();
          expect(base.ticks).toBeLessThan(800);
          for (const [name, mash] of Object.entries(MASHES)) {
            const pressed = wait(mash);
            expect(pressed.ticks, name).toBe(base.ticks);
            // No move of his own in between, and nothing spent.
            expect(
              [...pressed.seen].filter(
                (k) => typeof k === 'number' && k !== MOVE,
              ),
              name,
            ).toEqual([]);
            expect(pressed.d.f.stock, name).toBe(pressed.d.f.maxStock);
            expect(pressed.d.f.phase, name).toMatchObject({ due: false });
          }
        },
      );

      it.each([
        ['a light hit', HIT],
        ['a launch', SMASH],
      ])(
        'enters no command while he is due: the super he pressed on the tick of %s, which the blow knocked him out of, does not come out as his reaction ends',
        (_, blow) => {
          // He presses RYUKO's entry 1, a super, on the tick of the blow (or
          // not at all), and what he plays from then on is counted.
          const wait = (press: boolean) => {
            const d = duel(seat);
            d.f.stock = d.f.maxStock;
            d.f.hp = MARK + 10;
            d.hurt(blow);
            const seen = new Set<unknown>();
            let paid = d.f.stock;
            let ticks = 0;
            while (ticks < 800 && playing(d.f) !== MOVE) {
              d.step(press && !ticks ? { command: 1 } : {});
              if (!ticks) paid = d.f.stock;
              if (ticks) seen.add(playing(d.f));
              ticks++;
            }
            return { ticks, seen, paid, stock: d.f.stock, d };
          };
          const base = wait(false);
          const pressed = wait(true);
          // The press made before the blow landed spent what it spends once,
          // as it began; the blow stopped it.
          expect(pressed.paid).toBeLessThan(pressed.d.f.maxStock);
          expect(pressed.ticks).toBe(base.ticks);
          expect(
            [...pressed.seen].filter(
              (k) => typeof k === 'number' && k !== MOVE,
            ),
          ).toEqual([]);
          // Nothing more is spent as the move begins, and nothing of his lands
          // after it either: none comes out as it ends.
          expect(pressed.stock).toBe(pressed.paid);
          const hp = pressed.d.other.hp;
          pressed.d.idle(MOVE_TICKS + 200);
          expect(pressed.d.other.hp).toBe(hp);
          expect(pressed.d.f.phase).toMatchObject({ due: false, on: true });
        },
      );

      it('enters no command while he is due, whatever his buffer holds', () => {
        const d = duel(seat);
        d.f.stock = d.f.maxStock;
        d.strike(MARK + 10);
        const seen = new Set<unknown>();
        for (let t = 0; t < 800 && playing(d.f) !== MOVE; t++) {
          // A super in his buffer on every tick he is due.
          if (d.f.phase?.due) inject(d.match.history[seat], 1, 'ryuko');
          d.step();
          seen.add(playing(d.f));
        }
        expect(playing(d.f)).toBe(MOVE);
        expect([...seen].filter((k) => typeof k === 'number')).toEqual([MOVE]);
        expect(d.f.stock).toBe(d.f.maxStock);
      });

      it('waits through a launch, the fall, the knockdown and the getting up', () => {
        const d = duel(seat);
        d.strike(MARK + 10, SMASH);
        const seen = new Set<string>();
        const bad = d.until(() => {
          seen.add(String(playing(d.f)));
          return playing(d.f) === MOVE;
        }, 800);
        expect(bad).toBe(true);
        expect([...seen]).toEqual(
          expect.arrayContaining(['launchUp', 'knockdown', 'getUp']),
        );
        expect(d.f.y).toBe(0);
        // Safe the whole time.
        expect(phaseSafe(d.f)).toBe(true);
      });

      it('waits for the reaction of the hit that began it, in a move or not, and for a hit in the air to land', () => {
        // A blow in the middle of his own move interrupts it: he reels, then the
        // move comes, never in the middle of the reaction.
        const mid = duel(seat);
        enter(mid.match, mid.f, LONG);
        mid.f.hp = MARK + 10;
        mid.hurt(HIT);
        mid.idle(2);
        expect(mid.f.phase).toMatchObject({ due: true });
        expect(playing(mid.f)).toBe('hit');
        expect(mid.until(() => playing(mid.f) === MOVE)).toBe(true);

        const air = duel(seat);
        air.step({ jump: true });
        air.idle(25);
        expect(air.f.y).toBeLessThan(0);
        air.strike(MARK + 10);
        expect(air.f.phase).toMatchObject({ due: true });
        let airborneAtStart = true;
        expect(
          air.until(() => {
            if (playing(air.f) === MOVE) airborneAtStart = air.f.y !== 0;
            return playing(air.f) === MOVE;
          }),
        ).toBe(true);
        expect(airborneAtStart).toBe(false);
      });
    });

    describe('the move begins from the states nothing in the match ends while he is safe', () => {
      it('begins from the shock that loops until a strike ends it, which no strike can while he is safe', () => {
        const d = duel(seat);
        d.f.hp = MARK + 10;
        d.hurt(SHOCK);
        const seen = new Set<unknown>();
        expect(
          d.until(() => {
            seen.add(playing(d.f));
            return playing(d.f) === MOVE;
          }, 100),
        ).toBe(true);
        expect(seen.has('shock')).toBe(true);
        expect(d.f.phase).toMatchObject({ due: false, safe: true });
      });

      it('begins from a few px below the floor, where some holds and rushes leave him idle, and puts him on it', () => {
        const d = duel(seat);
        d.strike(MARK + 10);
        expect(d.f.phase).toMatchObject({ due: true });
        // At rest below the floor: the match lands only what falls.
        d.f.y = 3;
        expect(d.until(() => playing(d.f) === MOVE, 100)).toBe(true);
        for (let t = 0; t < MOVE_TICKS - 1; t++) {
          expect(d.f.y).toBe(0);
          d.step();
        }
        expect(begun(d)).toBe(true);
      });

      it('falls from the shock that finds him above the floor, which sets his gravity to 0, lands and begins the move', () => {
        const d = duel(seat);
        d.step({ jump: true });
        d.idle(25);
        expect(d.f.y).toBeLessThan(-20);
        d.f.hp = MARK + 10;
        d.hurt(SHOCK);
        let hung = 0;
        let at = Infinity;
        expect(
          d.until(() => {
            if (d.f.action === 'shock') hung = Math.min(hung, d.f.y);
            if (playing(d.f) === MOVE) at = d.f.y;
            return playing(d.f) === MOVE;
          }, 300),
        ).toBe(true);
        // The shock did take him in the air, and he did not stay there.
        expect(hung).toBeLessThan(-20);
        expect(at).toBe(0);
        expect(begun(d)).toBe(true);
      });

      it('lets a shock above the floor be, while a hold has him: its holder frees him', () => {
        const d = duel(seat);
        d.step({ jump: true });
        d.idle(25);
        d.f.hp = MARK + 10;
        d.hurt(SHOCK);
        // The tick the shock begins, a hold takes him.
        expect(d.until(() => d.f.action === 'shock', 20)).toBe(true);
        const y = d.f.y;
        expect(y).toBeLessThan(-20);
        d.f.held = { pose: 0, flags: 0, x: 0, y: 0, holder: d.other };
        d.f.hitStop = -1;
        d.idle(60);
        expect([d.f.action, d.f.y]).toEqual(['shock', y]);
      });
    });

    describe('the move never waits for ever', () => {
      // He is due, in a move of his own that never ends (and, from `y`, in the
      // air where nothing lands it): the state the rule has no case for.
      const endless = (y = 0) => {
        const d = duel(seat);
        d.strike(MARK + 10);
        enter(d.match, d.f, ENDLESS);
        d.f.pending = null;
        d.f.y = y;
        const from = d.match.ticks;
        d.idle(20);
        expect(playing(d.f)).toBe(ENDLESS);
        expect(d.f.phase).toMatchObject({ due: true, safe: true });
        return { d, from };
      };

      it.each([0, -120])(
        'begins after 5 s of waiting wherever he is, put on the floor (from y %i)',
        (y) => {
          const { d, from } = endless(y);
          const waited = () => d.match.ticks - from;
          // Nothing begins it before the limit.
          d.until(() => waited() >= DUE_LIMIT - 10);
          expect(playing(d.f)).toBe(ENDLESS);
          expect(d.f.phase).toMatchObject({ due: true });
          // Then it does, and he is on the floor from its first tick.
          let at = Infinity;
          expect(
            d.until(() => {
              if (playing(d.f) === MOVE) at = d.f.y;
              return playing(d.f) === MOVE;
            }, 50),
          ).toBe(true);
          // The ticks of the blow's own stop do not count.
          expect(waited()).toBeGreaterThanOrEqual(DUE_LIMIT - 5);
          expect(waited()).toBeLessThanOrEqual(DUE_LIMIT + 20);
          expect(at).toBe(0);
          expect(d.f.phase).toMatchObject({ due: false, safe: true });
          expect(begun(d)).toBe(true);
          expect(over(d)).toBe(true);
          expect(d.f.y).toBe(0);
        },
      );

      // A hold ends in its holder's time, and a stop (a super's pause runs for
      // hundreds of ticks) in its own: neither counts toward the limit.
      it.each([
        [
          'a hold has him',
          (d: Duel) => {
            d.f.held = { pose: 0, flags: 0, x: 0, y: 0, holder: d.other };
            d.f.hitStop = -1;
            d.idle(DUE_LIMIT + 100);
            d.f.held = null;
            d.f.hitStop = 0;
          },
        ],
        [
          'a stop freezes him',
          (d: Duel) => {
            for (let t = 0; t < DUE_LIMIT + 100; t++) {
              d.f.hitStop = 5;
              d.step();
            }
            d.f.hitStop = 0;
          },
        ],
      ])(
        'does not count the ticks %s: the net runs on after it ends',
        (_, freeze) => {
          const { d } = endless();
          freeze(d);
          expect(playing(d.f)).toBe(ENDLESS);
          expect(d.f.phase).toMatchObject({ due: true });
          // He has waited about 20 ticks in all: the rest of the limit is left.
          let waited = 0;
          while (playing(d.f) !== MOVE && waited < DUE_LIMIT + 50) {
            d.step();
            waited++;
          }
          expect(waited).toBeGreaterThan(DUE_LIMIT - 60);
          expect(waited).toBeLessThanOrEqual(DUE_LIMIT);
          expect(d.f.y).toBe(0);
        },
      );
    });

    describe('nothing seizes a fighter whose phase is on', () => {
      // KIKI hits him (to the mark), then her move holds whoever it hit: in the
      // wait for his move (`soon`, 8 ticks in) or in the move (70 ticks in). The
      // hold finds nobody, and her move ends there as a throw that finds nothing
      // does (HPA-1010: it would otherwise play out its 200 ticks alone, its
      // takes falling on him once the phase is over): the tick it ends is the
      // tick of the hold.
      it.each([
        ['while he waits', GRAB_SOON],
        ['in his move', GRAB_LATE],
      ])('lets a hold of the one who hit him find nobody %s', (_, key) => {
        const d = duel(seat);
        d.f.hp = MARK + 10;
        d.hurt(key);
        let holdAt = -1;
        let moveAt = -1;
        let first = '';
        for (let t = 0; t < 400; t++) {
          d.step();
          if (holdAt < 0 && t > 1 && d.other.action !== 'script') holdAt = t;
          if (moveAt < 0 && playing(d.f) === MOVE) moveAt = t;
          if (!first && (d.f.held || d.f.hitStop < 0))
            first = `held at ${t} (hold ${holdAt}, move ${moveAt})`;
        }
        expect(first).toBe('');
        expect(holdAt).toBeGreaterThanOrEqual(0);
        expect(moveAt).toBeGreaterThanOrEqual(0);
        // Her move ended at the hold, in the wait for his move (before it) or
        // in the move, and she is free: nothing holds her either.
        expect(d.other.action).toBe('idle');
        expect(holdAt).toBeGreaterThanOrEqual(key === GRAB_SOON ? 8 : 70);
        expect(holdAt).toBeLessThan(key === GRAB_SOON ? 20 : 90);
        if (key === GRAB_SOON) expect(holdAt).toBeLessThan(moveAt);
        else {
          expect(holdAt).toBeGreaterThan(moveAt);
          expect(holdAt).toBeLessThan(moveAt + MOVE_TICKS);
        }
        expect(d.f.phase).toMatchObject({ on: true });
      });

      // The take of a move that has lost him: the crack let go of whoever met him,
      // and op 0x15 then reaches the opponent through `met` (the fallback with no
      // one caught) as the move goes on alone. It lands on nobody: not in his move,
      // where he is safe, and not once he is free, 120 ticks in, where it took 30
      // from him with no hit and no reaction; her move ends there.
      it.each([
        ['in his move', TAKE_MOVE],
        ['once he is free', TAKE_LATE],
      ])('ends the move of the one who hit him at a take %s', (_, key) => {
        const d = duel(seat);
        d.f.hp = MARK + 10;
        d.hurt(key);
        let endAt = -1;
        let safeAtEnd = true;
        let lost = '';
        for (let t = 0; t < 400; t++) {
          d.step();
          if (endAt < 0 && t > 1 && d.other.action !== 'script') {
            endAt = t;
            safeAtEnd = d.f.phase!.safe;
          }
          if (!lost && d.f.hp !== MARK) lost = `life ${d.f.hp} at ${t}`;
        }
        expect(lost).toBe('');
        expect(d.other.action).toBe('idle');
        expect(endAt).toBeGreaterThanOrEqual(key === TAKE_MOVE ? 70 : 120);
        expect(endAt).toBeLessThan(key === TAKE_MOVE ? 90 : 135);
        // The late one comes when nothing is safe: only the rule holds it off.
        expect(safeAtEnd).toBe(key === TAKE_MOVE);
        expect(d.f.phase).toMatchObject({ on: true, safe: false });
      });

      it('lets go of the one who hit him as his move begins: it reaches him no more', () => {
        const d = duel(seat);
        d.f.hp = MARK + 10;
        d.hurt(HIT);
        d.idle(2);
        // The blow joined them: each is what the other last hit or was hit by.
        expect(d.other.caught).toBe(d.f);
        expect(d.f.caught).toBe(d.other);
        d.until(() => playing(d.f) === MOVE);
        expect(d.other.caught).toBeNull();
      });

      it('keeps a victim a hold already has, and seizes a free one only when he is not safe', () => {
        const d = duel(seat);
        d.other.caught = d.f;
        d.f.held = { pose: 1, flags: 0, x: 0, y: 0, holder: d.other };
        d.f.hitStop = -1;
        d.f.action = 'superHeld';
        d.f.phase = {
          due: false,
          safe: true,
          on: false,
          age: 0,
          fade: 0,
          wait: 0,
          table: null,
        };
        const struck = (
          d.match as unknown as {
            struck(self: Fighter, target: Fighter): boolean;
          }
        ).struck.bind(d.match);
        expect(struck(d.other, d.f)).toBe(true);
        // Not one that is free: he is safe from it.
        d.f.held = null;
        d.f.hitStop = 0;
        d.f.action = 'idle';
        expect(struck(d.other, d.f)).toBe(false);
        d.f.phase.safe = false;
        expect(struck(d.other, d.f)).toBe(true);
      });
    });

    describe('the phase, from the move’s event to the round’s end', () => {
      it('is on after the event, with the gauge topped up to the spec’s, if it was lower', () => {
        const low = duel(seat);
        low.f.stock = 1;
        low.f.power = 40;
        low.strike(MARK + 10);
        begun(low);
        expect(low.f.phase).toMatchObject({ on: true, age: 0 });
        expect(low.f.stock).toBe(3);
        expect(low.f.power).toBe(0);
        expect(phaseRead(low.f, PHASE_ON)).toBe(1);

        // A fighter with more already keeps them, and his power.
        roster.phase = { ...SPEC, stocks: 1 };
        try {
          const high = duel(seat);
          high.f.stock = 2;
          high.f.power = 25;
          high.strike(MARK + 10);
          begun(high);
          expect(high.f.stock).toBe(2);
          expect(high.f.power).toBeGreaterThanOrEqual(25);
        } finally {
          roster.phase = SPEC;
        }
      });

      it('reads 0 before and for a fighter that has no phase, and 1 while it is on', () => {
        const d = duel(seat);
        expect(phaseRead(d.f, PHASE_ON)).toBe(0);
        expect(phaseRead(d.f, PHASE_ON + 1)).toBeUndefined();
        expect(phaseRead(d.other, PHASE_ON)).toBeUndefined();
        d.strike(MARK + 10);
        expect(phaseRead(d.f, PHASE_ON)).toBe(0);
        begun(d);
        expect(phaseRead(d.f, PHASE_ON)).toBe(1);
      });

      it('is no phase of the other fighter, who is never put in one', () => {
        const d = duel(seat);
        d.strike(MARK + 10);
        begun(d);
        expect(d.other.phase).toBeNull();
        expect(phaseSafe(d.other)).toBe(false);
        expect(phaseUnguarded(d.other)).toBe(false);
      });

      it('allows no guard of any kind, the guard key and holding back alike', () => {
        const d = duel(seat);
        expect(phaseUnguarded(d.f)).toBe(false);
        d.strike(MARK + 10);
        expect(begun(d)).toBe(true);
        expect(phaseUnguarded(d.f)).toBe(true);
        over(d);
        d.f.hp = 400;
        d.until(() => d.f.action === 'idle');
        d.until(() => d.other.action === 'idle');
        const back = seat ? 'right' : 'left';
        d.hurt(HIT);
        for (let t = 0; t < 3; t++) d.step({ [back]: true, guard: true });
        expect(playing(d.f)).not.toMatch(/block|guard/i);
        expect(d.f.hp).toBeLessThan(400);
      });

      it('walks at the spec’s speed, forward and back in proportion', () => {
        const walked = (on: boolean) => {
          const d = duel(seat);
          d.other.x = d.f.x + 900 * d.f.facing;
          if (on) {
            d.strike(MARK + 10);
            begun(d);
            over(d);
            d.until(() => d.f.action === 'idle');
          }
          const toward = seat ? 'left' : 'right';
          const away = seat ? 'right' : 'left';
          d.idle(1);
          const x0 = d.f.x;
          for (let t = 0; t < 40; t++) d.step({ [toward]: true });
          const x1 = d.f.x;
          for (let t = 0; t < 40; t++) d.step({ [away]: true });
          return [Math.abs(x1 - x0), Math.abs(x1 - d.f.x)];
        };
        const [plainFwd, plainBack] = walked(false);
        const [fwd, back] = walked(true);
        // 350 for 230: and the way back in the same proportion.
        expect(fwd / plainFwd).toBeGreaterThan(350 / 230 - 0.1);
        expect(fwd / plainFwd).toBeLessThan(350 / 230 + 0.1);
        expect(back / plainBack).toBeGreaterThan(350 / 230 - 0.1);
        expect(back / plainBack).toBeLessThan(350 / 230 + 0.1);
      });

      it('is on to the round’s end and gone at the next', () => {
        const d = duel(seat);
        d.strike(MARK + 10);
        begun(d);
        over(d);
        d.idle(700);
        expect(d.f.phase).toMatchObject({ on: true, fade: 0 });
        // The next round seats fresh fighters.
        const next = new Match(
          'practice',
          false,
          3,
          seat ? ['kiki', 'ryuko'] : ['ryuko', 'kiki'],
        );
        expect(next.fighters[seat].phase).toBeNull();
        expect(phaseTint(next.fighters[seat])).toBeUndefined();
      });
    });

    describe('a decided round', () => {
      it('ends the phase, with the look fading out over 0.3 s', () => {
        const d = duel(seat);
        d.strike(MARK + 10);
        begun(d);
        over(d);
        expect(phaseTint(d.f)).toEqual(TINT);
        expect(phaseAura(d.f)?.alpha).toBe(1);
        expect(phaseSwap(d.f, undefined)).toBe('lit');
        // KIKI is knocked out: the round is decided.
        d.other.hp = 0;
        d.step();
        d.step();
        expect(d.match.over).toBe(true);
        expect(d.f.phase).toMatchObject({ on: false, fade: FADE_TICKS });
        // Half way, half of it shows; then none.
        while ((d.f.phase?.fade ?? 0) > FADE_TICKS / 2) d.step();
        const half = d.f.phase!.fade / FADE_TICKS;
        expect(phaseTint(d.f)).toEqual({
          ...TINT,
          r: Math.round(TINT.r * half),
          g: Math.round(TINT.g * half),
          b: Math.round(TINT.b * half),
        });
        expect(phaseAura(d.f)?.alpha).toBeCloseTo(half);
        while ((d.f.phase?.fade ?? 0) > 0) d.step();
        expect(phaseTint(d.f)).toBeUndefined();
        expect(phaseAura(d.f)).toBeUndefined();
        expect(phaseSwap(d.f, 'dark')).toBe('dark');
        expect(phaseUnguarded(d.f)).toBe(false);
        expect(phaseArmour(d.f)).toBe(false);
      });

      it('cancels a phase that has not begun: no move for a fighter who has won or lost', () => {
        const d = duel(seat);
        d.strike(MARK + 10, SMASH);
        d.other.hp = 0;
        d.idle(3);
        expect(d.f.phase).toMatchObject({ due: false });
        d.idle(400);
        expect(playing(d.f)).not.toBe(MOVE);
        expect(d.f.phase!.on).toBe(false);
      });

      it('never begins one in a round that is already decided', () => {
        const d = duel(seat);
        d.other.hp = 0;
        d.idle(3);
        d.strike(MARK + 10);
        d.idle(300);
        expect(d.f.phase?.on ?? false).toBe(false);
        expect(playing(d.f)).not.toBe(MOVE);
      });
    });

    describe('what the screen reads', () => {
      it('shows the spec’s tint, swap and aura while it is on, and none before', () => {
        const d = duel(seat);
        expect(phaseTint(d.f)).toBeUndefined();
        expect(phaseSwap(d.f, 'dark')).toBe('dark');
        expect(phaseAura(d.f)).toBeUndefined();
        expect(glow(d.f)).toBeUndefined();
        expect(colorSwap(d.match, d.f)).toBeUndefined();
        expect(aura(d.f)).toBeUndefined();
        d.strike(MARK + 10);
        begun(d);
        expect(glow(d.f)).toEqual(TINT);
        expect(phaseSwap(d.f, undefined)).toBe('lit');
        // Next to another swap, as the one swap that has both's colours.
        expect(phaseSwap(d.f, 'dark')).toBe('dark+lit');
        expect(colorSwap(d.match, d.f)).toBe('lit');
        expect(phaseArmour(d.f)).toBe(true);
      });

      it('plays the aura’s object from the phase’s own clock', () => {
        const d = duel(seat);
        d.strike(MARK + 10);
        begun(d);
        d.idle(4);
        const age = d.f.phase!.age;
        expect(age).toBe(4);
        expect(phaseAura(d.f)?.pose).toEqual(
          animationFrame(AURA as never, age, 'ryuko'),
        );
        d.idle(30);
        expect(phaseAura(d.f)?.pose).toEqual(
          animationFrame(AURA as never, d.f.phase!.age, 'ryuko'),
        );
      });
    });
  },
);

describe('the CPU’s table (a phase that names one)', () => {
  it('is swapped in with the phase and given back at the next round', () => {
    roster.phase = { ...SPEC, cpu: OTHER_TABLE };
    try {
      // RYUKO on seat 1, the CPU's.
      const d = duel(1);
      const vm = d.match.cpus[1]!;
      const own = vm.entries;
      expect(own).not.toBe(OTHER_TABLE);
      d.strike(MARK + 10);
      expect(vm.entries).toBe(own);
      begun(d);
      expect(vm.entries).toBe(OTHER_TABLE);
      expect(d.f.phase!.table).toBe(own);
      d.idle(100);
      expect(vm.entries).toBe(OTHER_TABLE);
      // The round is decided and the next one seats fresh fighters: his own
      // table again.
      (d.match as unknown as { nextRound(): void }).nextRound();
      expect(vm.entries).toBe(own);
      expect(d.match.fighters[1].phase).toBeNull();
    } finally {
      roster.phase = SPEC;
    }
  });

  it('leaves a CPU’s table alone when the spec names none', () => {
    const d = duel(1);
    const vm = d.match.cpus[1]!;
    const own = vm.entries;
    d.strike(MARK + 10);
    begun(d);
    expect(vm.entries).toBe(own);
    expect(d.f.phase!.table).toBeNull();
  });
});

describe('a fighter with no phase', () => {
  it('is put in none: KIKI, whatever hits her, below any mark', () => {
    const d = duel(0);
    d.other.hp = MARK + 10;
    enter(d.match, d.f, BLOW);
    d.idle(3);
    expect(d.other.hp).toBe(MARK);
    expect(d.other.phase).toBeNull();
    expect(phaseSafe(d.other)).toBe(false);
  });
});

// Whether a fighter of the roster is read as one with a phase only by its spec.
describe('the roster', () => {
  it('has a phase only where a spec gives one', () => {
    delete roster.phase;
    try {
      const d = duel(0);
      d.strike(MARK + 10);
      d.idle(300);
      expect(d.f.phase).toBeNull();
      expect(phaseSafe(d.f)).toBe(false);
      expect(phaseWalk(d.f as Fighter, 5, 5)).toBe(5);
    } finally {
      roster.phase = SPEC;
    }
  });
});
