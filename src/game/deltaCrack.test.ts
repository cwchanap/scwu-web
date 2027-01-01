import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { memoryOf, phaseOf, swapsOf } from './characters';
import type { Who } from './characters';
import { entriesOf, inject } from './commands';
import { CpuVM } from './cpu';
import { Match } from './match';
import type { Input } from './matchTypes';
import { aura, colorSwap, glow, stars } from './rules';
import { PHASE_ON, phaseRead, phaseSafe } from './rules/phase';
import { LOOK_TICKS } from './rules/stun';
import {
  enter,
  filled,
  knockOut,
  made,
  objects,
  playing,
  scriptsOf,
  spawn,
} from './testing';

// DELTA's crack at 30% life, BLASTER and BLASTER VOLTEKKA (HPA-1010, Part 2),
// on both sides of the screen. The rules they use are rules/phase.ts (the
// phase at a life mark, tested apart from him in rules/phase.test.ts) and
// rules/stun.ts (the dazed look, in stun.test.ts); here it is DELTA's own
// numbers: his moves (moves.json), his commands and his `phase` block
// (spec.json), against RYUKO.
const CRACK = 17150;
const RING = 17151;
const BURST_FX = 17152;
const BURST_POSE = 17153;
const STARS = 17154;
const AURA = 17155;
const BV = 17160;
const BV_RAYS = 17161;
const BV_LANDING = 17162;
const WALL = 17040;
// RYUKO's throw: its box lasts one tick.
const THROW = 196;
// The super flash his supers open with: he has no body in it, and the
// opponent is held.
const FLASH = 50;
const VOLTEKKA = 17110;
const FULL_RECALL = 17130;
const PAYBACKS = [17140, 17141, 17142];
const SUPER = { voltekka: 1, fullRecall: 3, blaster: 4 };
// His command entries LUNGE and CRASH INTRUDE (spec.json commands).
const LUNGE_ENTRY = 6;
const CRASH_ENTRY = 15;
const LIFE = 550;
const MARK = 165;
const SPEC = phaseOf('delta')!;
const MEMORY = memoryOf('delta')!;
const CRACK_TICKS = 100;
// The burst pose he holds after it, and the 0.4 s of it before he can act.
const POSE_TICKS = 40;
// The ticks of a move from its first to the one he acts on.
const CRACK_ALL = 140;

// The blows only these tests give RYUKO: a light hit of 10, a launching one, a
// blow of three hits 8 ticks apart, a hit that would knock out anyone, a shot
// and a hit of 10 whose reaction is the rapid one.
const TAP = 99040;
const SMASH = 99041;
const COMBO = 99042;
const BIG = 99043;
const SHOT = 99044;
const RAPID = 99045;
// A shot whose hit enters a script of its own, and that script.
const SHOT_HIT = 99046;
const SHOT_HIT_BRANCH = 99047;
// A take that holds nobody (TRAINING's P-HP is one): 50 of his life, no contact.
const TAKE = 99048;
const THEIRS = [
  TAP,
  SMASH,
  COMBO,
  BIG,
  SHOT,
  RAPID,
  SHOT_HIT,
  SHOT_HIT_BRANCH,
  TAKE,
];
const LIGHT = [1, 1, 2, 22, 23, 2];
// What a multi-hit move gives: the rapid-hit reaction, which is over sooner.
const QUICK = [20, 20, 2, 22, 23, 2];
const LAUNCH = [19, 19, 17, 25, 26, 17];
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
beforeAll(() => {
  const ryuko = scriptsOf('ryuko');
  ryuko[TAP] = made('ryuko', [30], hit(LIGHT, 10));
  ryuko[SMASH] = made('ryuko', [30], hit(LAUNCH, 10));
  ryuko[COMBO] = made(
    'ryuko',
    [40],
    [0, 8, 16].flatMap((t) => hit(LIGHT, 10, t)),
  );
  ryuko[BIG] = made('ryuko', [30], hit(LAUNCH, 600));
  ryuko[SHOT] = made('ryuko', [30], hit(LIGHT, 10));
  ryuko[RAPID] = made('ryuko', [30], hit(QUICK, 10));
  ryuko[SHOT_HIT] = made(
    'ryuko',
    [30],
    [
      ...hit(LIGHT, 10),
      { t: 0, op: 'handler', slot: 2, action: SHOT_HIT_BRANCH, offset: 0 },
    ],
  );
  ryuko[SHOT_HIT_BRANCH] = made('ryuko', [10], []);
  ryuko[TAKE] = made(
    'ryuko',
    [30],
    [
      {
        t: 2,
        op: 'power',
        selfLife: 0,
        selfPower: 0,
        otherLife: -50,
        otherPower: 0,
      },
    ],
  );
  // YINAN, whose dash leaves 21 + 22 standing, gives the same light hit.
  scriptsOf('yinan')[TAP] = made('yinan', [30], hit(LIGHT, 10));
});
afterAll(() => {
  for (const key of THEIRS) delete scriptsOf('ryuko')[key];
  delete scriptsOf('yinan')[TAP];
});

// DELTA on side `side` (0 on the left, 1 on the right), `gap` canvas px from
// RYUKO, past the intro. `toward` and `away` are DELTA's keys, and the opponent
// holds `toward` (the way DELTA faces) to guard.
function duel(
  side: 0 | 1 = 0,
  gap = 120,
  rival: Who = 'ryuko',
  mode: 'practice' | 'cpu' = 'practice',
) {
  const match = new Match(
    mode,
    false,
    3,
    side ? [rival, 'delta'] : ['delta', rival],
  );
  while (match.roundTicks <= match.fightTick) match.step({}, {});
  const f = match.fighters[side];
  const other = match.fighters[1 - side];
  other.x = f.x + gap * f.facing;
  const toward = side === 0 ? 'right' : 'left';
  const away = side === 0 ? 'left' : 'right';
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
  // Steps until `done`, returning how many ticks it took (-1: it never did).
  const until = (done: () => boolean, limit = 800) => {
    for (let t = 0; t < limit; t++) {
      if (done()) return t;
      step();
    }
    return done() ? limit : -1;
  };
  return { match, f, other, step, run, until, toward, away, side };
}
type Duel = ReturnType<typeof duel>;

// RYUKO plays blow `key` (it lands on the next tick), DELTA's life at `hp`.
const blow = (d: Duel, key = TAP, hp = MARK + 10) => {
  d.f.hp = hp;
  enter(d.match, d.other, key);
};
// The tick his crack's move starts, as the number of ticks after now.
const cracking = (d: Duel) => d.until(() => playing(d.f) === CRACK);
// Steps until BLASTER is on.
const blaster = (d: Duel) => d.until(() => !!d.f.phase?.on);
// He is free: on his feet, in no move, and no longer safe.
const free = (d: Duel) =>
  d.until(
    () => d.f.action === 'idle' && !!d.f.phase && !d.f.phase.safe && d.f.hp > 0,
  );
// DELTA in BLASTER, free, with RYUKO `gap` away and all well again.
function inBlaster(side: 0 | 1, gap = 120) {
  const d = duel(side, gap);
  blow(d);
  expect(blaster(d)).toBeGreaterThan(0);
  expect(free(d)).toBeGreaterThanOrEqual(0);
  // Let RYUKO get up from whatever; nothing in this is about him yet.
  d.until(() => d.other.action === 'idle');
  d.other.hp = LIFE;
  d.f.hp = MARK;
  return d;
}

// A motion as the other tests of the authored fighters type it: each token
// two ticks, `f` toward the opponent, `b` away, `d` down.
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
      ...(button === 'K' && { kick: true }),
    };
    return [input, input];
  });
}
const press = (d: Duel, text: string) => {
  for (const input of motion(text, d.side)) d.step(input);
  d.step();
};

const drawn = (d: Duel, key: number) =>
  d.match.effects.filter((e) => e.clip === key).length;
describe.each([0, 1] as const)(
  'DELTA’s crack and BLASTER (HPA-1010), as player %i',
  (side) => {
    describe('the spec and its command', () => {
      it('gives the crack at 165 of 550 life, 3 stocks, the burst and its look, and a memory of five shards learned at the first landing', () => {
        expect(SPEC).toMatchObject({
          at: MARK,
          move: CRACK,
          stocks: 3,
          aura: AURA,
          swap: 'vents',
          guard: false,
          walk: 350,
          armour: true,
          memory: { slots: 5, learnAt: 1 },
        });
        // BLASTER VOLTEKKA is the command table's fourth entry.
        expect(entriesOf('delta')[3].name).toBe('BLASTER VOLTEKKA');
        expect(LIFE * 0.3).toBe(MARK);
      });

      it('is ↓←↓→G, and does nothing outside BLASTER: no stock spent, no beam, no burn', () => {
        const d = duel(side);
        d.f.stock = d.f.maxStock;
        const life = d.other.hp;
        d.step({ command: SUPER.blaster });
        const seen = new Set<unknown>();
        d.run(
          300,
          () => ({}),
          () => ({}),
          () => seen.add(playing(d.f)),
        );
        expect(seen.has(BV)).toBe(false);
        expect(d.f.stock).toBe(d.f.maxStock);
        expect(d.f.super).toBe(false);
        expect(d.other.hp).toBe(life);
        expect(d.f.memory?.burnt ?? 0).toBe(0);
        expect(drawn(d, BV_RAYS)).toBe(0);
      });

      it('is typed ↓←↓→G like the other supers, costs the three stocks and needs them', () => {
        const d = inBlaster(side);
        d.f.stock = 3;
        press(d, 'd b d f f+G');
        expect(playing(d.f)).toBe(BV);
        expect(d.f.stock).toBe(0);
        expect(d.f.super).toBe(true);

        // With two stocks, nothing: no beam, none spent.
        const two = inBlaster(side);
        two.f.stock = 2;
        two.step({ command: SUPER.blaster });
        const seen = new Set<unknown>();
        two.run(
          300,
          () => ({}),
          () => ({}),
          () => seen.add(playing(two.f)),
        );
        expect(seen.has(BV)).toBe(false);
        expect(two.f.stock).toBe(2);

        // The command key of the HUD's list is the same entry.
        const cmd = inBlaster(side);
        cmd.f.stock = 3;
        cmd.step({ command: SUPER.blaster });
        expect(playing(cmd.f)).toBe(BV);
      });
    });

    describe('the crack', () => {
      it('comes after the hit that takes him to 165: the hit lands, he reels, the move starts, the ring is made 0.2 s in, the burst comes at 1.0 s and he can act at 1.4 s', () => {
        const d = duel(side);
        d.f.stock = 1;
        blow(d);
        d.step();
        expect(d.f.hp).toBe(MARK);
        expect(d.f.phase).toMatchObject({ due: true, safe: true, on: false });
        expect(phaseRead(d.f, PHASE_ON)).toBe(0);
        // He reels, then the move starts: the first tick he plays it is tick 0.
        expect(cracking(d)).toBeGreaterThan(0);
        // The ring is made 20 ticks in, and runs 80.
        d.run(19);
        expect(drawn(d, RING)).toBe(0);
        d.step();
        expect(drawn(d, RING)).toBe(1);
        // Clutch, with no burst yet: BLASTER begins at 100.
        d.run(CRACK_TICKS - 21);
        expect(playing(d.f)).toBe(CRACK);
        expect(d.f.phase!.on).toBe(false);
        expect(drawn(d, BURST_FX)).toBe(0);
        d.step();
        expect(d.f.phase!.on).toBe(true);
        expect(d.f.stock).toBe(3);
        d.step();
        expect(drawn(d, BURST_FX)).toBe(1);
        expect(playing(d.f)).toBe(BURST_POSE);
        // The pose of the burst: 0.4 s, and he can act at the end.
        d.run(POSE_TICKS - 2);
        expect(playing(d.f)).toBe(BURST_POSE);
        d.step();
        expect(d.f.action).toBe('idle');
        // Nothing else hit him in the 1.4 s: his life is as the blow left it.
        expect(d.f.hp).toBe(MARK);
        expect(CRACK_TICKS + POSE_TICKS).toBe(CRACK_ALL);
      });

      it('lasts 1.4 s in all, and he is safe through all of it', () => {
        const d = duel(side);
        blow(d);
        d.step();
        let safe = 0;
        const start = cracking(d);
        expect(start).toBeGreaterThan(0);
        d.run(
          CRACK_ALL + 3,
          () => ({}),
          () => ({}),
          () => {
            if (d.f.phase!.safe) safe++;
            // RYUKO strikes him at every chance, from a few steps away.
            if (d.other.action === 'idle') enter(d.match, d.other, TAP);
          },
        );
        // Safe from the hit until a tick after his move is done.
        expect(safe).toBeGreaterThanOrEqual(CRACK_ALL - 1);
        expect(d.f.phase!.safe).toBe(false);
        expect(d.f.hp).toBeLessThanOrEqual(MARK);
      });

      it('takes nothing from a second blow: a hit of three, a shot on the same tick, a hit in the air, on the ground, in the move', () => {
        // Three hits 8 ticks apart: only the first lands.
        const three = duel(side);
        blow(three, COMBO, MARK + 10);
        three.run(60);
        expect(three.f.hp).toBe(MARK);
        expect(three.f.phase).not.toBeNull();

        // A shot on the very tick of the blow, with the blow.
        const both = duel(side);
        both.f.hp = MARK + 10;
        enter(both.match, both.other, TAP);
        spawn(both.match, 1 - side, SHOT, {
          x: both.f.x,
          y: 0,
          facing: both.other.facing,
        });
        both.run(4);
        expect(both.f.hp).toBe(MARK);

        // Launched to 165, then struck again in the air and as he lies:
        // nothing, whatever lands on him while he waits for his crack.
        const air = duel(side);
        blow(air, SMASH);
        air.run(2);
        expect(air.f.hp).toBe(MARK);
        let tries = 0;
        const seen = new Set<string>();
        for (let t = 0; t < 400 && playing(air.f) !== CRACK; t++) {
          if (air.other.action === 'idle') {
            enter(air.match, air.other, TAP);
            tries++;
          }
          air.step();
          seen.add(String(playing(air.f)));
          expect(air.f.hp).toBe(MARK);
        }
        expect(tries).toBeGreaterThan(3);
        expect([...seen]).toEqual(
          expect.arrayContaining(['launchUp', 'knockdown']),
        );
      });

      // Reviewed (HPA-1010, PR): the second contact of the tick the first began his
      // crack on landed nothing but still entered its hit branch, so a shot that
      // goes through him exploded on him for nothing.
      it('lets a shot that meets him on the tick of the blow go through him: it does not enter its hit branch', () => {
        const d = duel(side);
        d.f.hp = MARK + 10;
        enter(d.match, d.other, TAP);
        const shot = spawn(d.match, 1 - side, SHOT_HIT, {
          x: d.f.x,
          y: 0,
          facing: d.other.facing,
        });
        d.step();
        expect(d.f.hp).toBe(MARK);
        expect(d.f.phase).not.toBeNull();
        expect(shot.pending).toBeUndefined();
        expect(shot.onHit).toBe(SHOT_HIT_BRANCH);
        expect(shot.connected).toBe(false);
        // Before the crack the same shot lands and takes its branch.
        const plain = duel(side);
        plain.f.hp = MARK + 100;
        const hit = spawn(plain.match, 1 - side, SHOT_HIT, {
          x: plain.f.x,
          y: 0,
          facing: plain.other.facing,
        });
        plain.step();
        expect(plain.f.hp).toBe(MARK + 90);
        expect(hit.pending).toBe(SHOT_HIT_BRANCH);
      });

      it('waits for him to be on his feet: a launched fighter gets up first, then the crack', () => {
        const d = duel(side);
        blow(d, SMASH);
        const seen = new Set<string>();
        const wait = d.until(() => {
          seen.add(String(playing(d.f)));
          return playing(d.f) === CRACK;
        });
        expect(wait).toBeGreaterThan(60);
        expect([...seen]).toEqual(
          expect.arrayContaining(['launchUp', 'knockdown', 'getUp']),
        );
        expect(d.f.y).toBe(0);
        expect(d.f.hp).toBe(MARK);
      });

      it('is begun by a hit to exactly 165, by chip through a guard, and by a throw; not by one that takes the life, nor from below 165', () => {
        const exact = duel(side);
        exact.f.hp = MARK + 10;
        enter(exact.match, exact.other, TAP);
        exact.step();
        expect(exact.f.hp).toBe(MARK);
        expect(exact.f.phase).not.toBeNull();

        // 166 and a hit of chip: below 165 with no damage but chip.
        const chip = duel(side);
        chip.f.hp = MARK + 1;
        enter(chip.match, chip.other, TAP);
        chip.run(4, () => ({ [chip.away]: true }));
        expect(chip.f.hp).toBeLessThanOrEqual(MARK);
        expect(chip.f.phase).not.toBeNull();

        // From far above: the hit takes his life; there is no crack.
        const ko = duel(side);
        blow(ko, BIG, MARK + 40);
        ko.run(300);
        expect(ko.f.hp).toBe(0);
        expect(ko.f.phase).toBeNull();
        expect(drawn(ko, RING)).toBe(0);
        expect(ko.f.stock).toBeLessThan(3);

        // Above 165 after the hit: nothing yet.
        const above = duel(side);
        blow(above, TAP, MARK + 11);
        above.run(250);
        expect(above.f.phase).toBeNull();
        expect(above.f.stock).toBeLessThan(3);
      });

      it('is begun by a throw: the grab takes him to 165 and the crack comes after the getting up', () => {
        const d = duel(side, 60);
        d.f.hp = MARK + 20;
        d.step();
        enter(d.match, d.other, 196);
        const wait = cracking(d);
        expect(d.f.hp).toBeLessThanOrEqual(MARK);
        expect(wait).toBeGreaterThan(0);
        expect(blaster(d)).toBeGreaterThan(0);
      });

      it('is once a round: a second crossing of 165 does nothing, and the round after has a crack again', () => {
        const d = duel(side);
        blow(d);
        expect(blaster(d)).toBeGreaterThan(0);
        expect(free(d)).toBeGreaterThanOrEqual(0);
        d.until(() => d.other.action === 'idle');
        // Healed past the mark and hit across it again: no second crack.
        d.f.hp = MARK + 10;
        const seen = new Set<unknown>();
        enter(d.match, d.other, TAP);
        d.run(
          200,
          () => ({}),
          () => ({}),
          () => seen.add(playing(d.f)),
        );
        expect(d.f.hp).toBeLessThan(MARK + 10);
        expect(seen.has(CRACK)).toBe(false);
        expect(drawn(d, RING)).toBe(0);
        expect(d.f.phase!.on).toBe(true);

        // The round after: fresh fighters, with no look of BLASTER left.
        (d.match as unknown as { nextRound(): void }).nextRound();
        const next = d.match.fighters[side];
        expect(next.phase).toBeNull();
        d.run(5);
        expect(colorSwap(d.match, next) ?? '').not.toContain('vents');
        expect(glow(next)).toBeUndefined();
        expect(aura(next)).toBeUndefined();
        // And from 165 it cracks again.
        while (d.match.roundTicks <= d.match.fightTick) d.step();
        const rival = d.match.fighters[1 - side];
        next.hp = MARK + 10;
        rival.x = next.x + 120 * next.facing;
        enter(d.match, rival, TAP);
        for (let t = 0; t < 400 && !next.phase?.on; t++) d.step();
        expect(next.phase!.on).toBe(true);
      });

      it('ends his FULL RECALL at once, with no PAYBACK', () => {
        const d = duel(side);
        d.f.hp = MARK + 10;
        d.f.stock = d.f.maxStock;
        d.step({ command: SUPER.fullRecall });
        d.run(50);
        expect(playing(d.f)).not.toBe(FULL_RECALL);
        expect(d.f.memory!.full).toBeTruthy();
        expect(colorSwap(d.match, d.f)).toBe('white');
        enter(d.match, d.other, TAP);
        d.step();
        expect(d.f.hp).toBe(MARK);
        // The recall is over the tick he is hit.
        expect(d.f.memory!.full).toBeNull();
        expect(d.f.memory!.recall).toBe(0);
        const seen = new Set<unknown>();
        d.run(
          CRACK_ALL + 60,
          () => ({}),
          () => ({}),
          () => seen.add(playing(d.f)),
        );
        for (const key of PAYBACKS) expect(seen.has(key)).toBe(false);
        expect(seen.has(CRACK)).toBe(true);
        expect(d.f.phase!.on).toBe(true);
        // The white of the recall is gone.
        expect(colorSwap(d.match, d.f)).toBe('vents');
      });

      it('begins when VOLTEKKA is punished in recovery after all 15 hits', () => {
        const d = duel(side);
        d.f.hp = MARK + 10;
        const rival = d.other.hp;
        d.f.stock = d.f.maxStock;
        d.step({ command: SUPER.voltekka });
        d.run(FLASH + 20);
        expect(playing(d.f)).toBe(VOLTEKKA);
        enter(d.match, d.other, TAP);
        d.run(3);
        // The blow takes more than its 10 during recovery.
        expect(d.f.hp).toBeLessThanOrEqual(MARK);
        expect(d.f.hp).toBeGreaterThan(MARK - 15);
        const taken = d.f.hp;
        expect(blaster(d)).toBeGreaterThan(0);
        expect(d.f.hp).toBe(taken);
        expect(d.f.phase!.on).toBe(true);
        expect(d.other.hp).toBe(rival - 150);
      });

      it('does not turn a behind-the-wall blow into a loss: LANCE WALL’s chip takes him to 165 and the crack replaces the wall', () => {
        const d = duel(side);
        d.f.hp = MARK + 1;
        // The key held: the lance goes up and stays.
        const held = () => ({ ex: true });
        d.run(30, held);
        expect([17041, 17042]).toContain(playing(d.f));
        enter(d.match, d.other, TAP);
        d.run(6, held);
        expect(d.f.hp).toBeLessThanOrEqual(MARK);
        expect(d.f.hp).toBeGreaterThan(MARK - 5);
        expect(d.f.phase).not.toBeNull();
        expect(blaster(d)).toBeGreaterThan(0);
      });

      it.each(['time over', 'his opponent’s KO'])(
        'starts no BLASTER in a round that is decided in the middle of it: %s',
        (how) => {
          const d = duel(side);
          d.f.stock = 1;
          blow(d);
          d.step();
          expect(cracking(d)).toBeGreaterThan(0);
          d.run(50);
          if (how === 'time over') {
            // His life is ahead as the clock runs out.
            d.other.hp = 100;
            d.match.mode = 'cpu';
            d.match.ticks = 5999;
          } else {
            knockOut(d.match, d.other, d.f);
          }
          d.run(5);
          expect(d.match.winner).not.toBeNull();
          d.run(CRACK_ALL);
          expect(d.f.phase!.on).toBe(false);
          expect(d.f.stock).toBeLessThan(3);
          expect(glow(d.f)).toBeUndefined();
          expect(aura(d.f)).toBeUndefined();
          expect(drawn(d, BURST_FX)).toBe(0);
          expect(
            d.until(() => d.f.action === 'win', 1500),
          ).toBeGreaterThanOrEqual(0);
        },
      );
    });

    describe('the crack, for a fighter who presses buttons', () => {
      // Every press he could make, on every other tick. A press as his
      // reaction ends would begin a move of his own, which nothing could hit
      // him in, and the crack would never come.
      const MASHES: Record<string, (t: number) => Input> = {
        punch: (t) => (t % 2 ? { punch: true } : {}),
        kick: (t) => (t % 2 ? { kick: true } : {}),
        jump: (t) => (t % 2 ? { jump: true } : {}),
        dash: (t) => (t % 3 === 1 ? { dash: true } : {}),
        'a super': (t) => (t % 2 ? { command: SUPER.voltekka } : {}),
        'LANCE WALL': () => ({ ex: true }),
        everything: (t) =>
          [
            { punch: true },
            { kick: true },
            { jump: true },
            { dash: true },
            { command: SUPER.voltekka },
            { ex: true },
          ][t % 6],
      };
      const BLOWS: Record<string, [number, (d: Duel) => void]> = {
        'a hit on the ground': [120, (d) => blow(d, TAP)],
        'a launch': [120, (d) => blow(d, SMASH)],
        'a throw': [
          60,
          (d) => {
            d.f.hp = MARK + 20;
            enter(d.match, d.other, 196);
          },
        ],
      };

      it.each(Object.keys(BLOWS))(
        'comes as soon as he is on his feet after %s, whatever he presses',
        (name) => {
          const [gap, strike] = BLOWS[name];
          // From the blow to the first tick of the crack.
          const wait = (mash?: (t: number) => Input) => {
            const d = duel(side, gap);
            d.f.stock = d.f.maxStock;
            strike(d);
            const seen = new Set<unknown>();
            let ticks = 0;
            while (ticks < 900 && playing(d.f) !== CRACK) {
              // He presses from the tick after the blow has landed (the next
              // test has him press on it), and what he plays then is counted.
              const due = !!d.f.phase;
              d.step(due ? (mash?.(ticks) ?? {}) : {});
              if (due) seen.add(playing(d.f));
              ticks++;
            }
            return { d, ticks, seen };
          };
          const base = wait();
          expect(base.ticks).toBeLessThan(900);
          for (const [kind, mash] of Object.entries(MASHES)) {
            const pressed = wait(mash);
            expect(pressed.ticks, kind).toBe(base.ticks);
            expect(
              [...pressed.seen].filter(
                (k) => typeof k === 'number' && k !== CRACK,
              ),
              kind,
            ).toEqual([]);
            // Nothing spent and nothing struck.
            expect(pressed.d.f.stock, kind).toBe(pressed.d.f.maxStock);
            expect(pressed.d.other.hp, kind).toBe(base.d.other.hp);
          }
        },
      );
    });

    describe('the crack, for a fighter who presses on the tick of the blow', () => {
      // A command he enters on the very tick of the blow that takes him to 165
      // is knocked out by it, and the buffer keeps it: it must not come out
      // as his reaction ends, while he is due and nothing can stop it. What he
      // enters is typed as a player types it or pressed by key (the HUD's
      // command number, or CRASH INTRUDE's own key); `at` is the tick of the
      // press on which the command is entered, and `stocks` what its move
      // takes as it begins.
      interface Press {
        inputs: Input[];
        at: number;
        stocks: number;
      }
      const PRESSES: Record<string, Press> = {
        'VOLTEKKA typed': {
          inputs: motion('d f d f f+G', side),
          at: 8,
          stocks: 1,
        },
        'VOLTEKKA by key': {
          inputs: [{ command: SUPER.voltekka }],
          at: 0,
          stocks: 1,
        },
        'LUNGE typed': { inputs: motion('d f+G', side), at: 2, stocks: 0 },
        'LUNGE by key': {
          inputs: [{ command: LUNGE_ENTRY }],
          at: 0,
          stocks: 0,
        },
        'CRASH INTRUDE typed': {
          inputs: motion('d f+K', side),
          at: 2,
          stocks: 0,
        },
        'CRASH INTRUDE by key': { inputs: [{ iori: true }], at: 0, stocks: 0 },
        'CRASH INTRUDE by command': {
          inputs: [{ command: CRASH_ENTRY }],
          at: 0,
          stocks: 0,
        },
      };
      const NONE: Press = { inputs: [], at: 0, stocks: 0 };

      // The press is made so that its command is entered on tick `from + at`
      // and the blow `blowKey` lands `rel` ticks after it (0: on the same
      // tick, -1: the tick before the press); nothing is pressed after.
      const cross = (press: Press, blowKey: number, rel: number) => {
        const d = duel(side, 120);
        d.f.stock = d.f.maxStock;
        const from = 6;
        const landing = from + press.at + rel;
        const rival = d.other.hp;
        const seen = new Set<unknown>();
        let crack = -1;
        let struck = d.f.hp;
        // The tick the blow lands on: a super's flash holds it, so that it
        // lands as the flash ends.
        let landed = -1;
        for (let t = 0; t < 420; t++) {
          if (t === landing) blow(d, blowKey);
          const before = d.f.hp;
          d.step(press.inputs[t - from] ?? {});
          if (landed < 0 && d.f.hp < before) {
            landed = t;
            // In a move of his own he takes more of the blow: his life as it left it.
            struck = d.f.hp;
          }
          const key = playing(d.f);
          // His own move, on any tick after the one the blow lands on.
          if (landed >= 0 && t > landed && typeof key === 'number')
            if (key !== CRACK && key !== BURST_POSE) seen.add(key);
          if (crack < 0 && key === CRACK) crack = t - landed;
        }
        return { d, crack, seen, rival, struck };
      };

      it.each([
        ['a light hit', TAP],
        ['a rapid-hit reaction', RAPID],
      ])('lets nothing he entered come out after %s', (_, blowKey) => {
        for (const rel of [-2, -1, 0, 1, 2]) {
          const base = cross(NONE, blowKey, rel);
          expect(base.d.f.phase, String(rel)).not.toBeNull();
          for (const [name, press] of Object.entries(PRESSES)) {
            const label = `${name}, the blow ${rel} ticks after the press`;
            const { d, crack, seen, rival, struck } = cross(
              press,
              blowKey,
              rel,
            );
            // An immediate beam protects him if it wins the race.
            if (name.startsWith('VOLTEKKA') && rel >= 0) {
              expect(crack, label).toBe(-1);
              expect(d.f.hp, label).toBe(MARK + 10);
              expect(d.f.stock, label).toBe(d.f.maxStock - 1);
              continue;
            }
            // The crack comes as it does with no press, and no move of his own
            // is played in the ticks of the reaction, the crack or after it.
            expect(crack, label).toBe(base.crack);
            expect([...seen], label).toEqual([]);
            // The press before the blow paid what its move takes as it
            // began, once: the blow stopped it (the rule of any super, whose
            // stock is paid as it starts). The press after it did nothing.
            const paid = rel >= 0 ? press.stocks : 0;
            expect(d.f.stock, label).toBe(d.f.maxStock - paid);
            expect(struck, label).toBeLessThanOrEqual(MARK);
            expect(d.f.hp, label).toBe(struck);
            expect(d.other.hp, label).toBe(rival);
          }
        }
      });

      it.each([
        ['VOLTEKKA', SUPER.voltekka],
        ['LUNGE', LUNGE_ENTRY],
        ['CRASH INTRUDE', CRASH_ENTRY],
      ])(
        'does not play %s from a buffer that holds it as his reaction ends',
        (_, entry) => {
          const d = duel(side, 120);
          d.f.stock = d.f.maxStock;
          blow(d);
          const rival = d.other.hp;
          const seen = new Set<unknown>();
          let crack = -1;
          for (let t = 0; t < 420; t++) {
            // The command is in his buffer on every tick he is due: a press
            // made before the blow, as the window would hold it.
            if (d.f.phase?.due) inject(d.match.history[side], entry, 'delta');
            d.step();
            const key = playing(d.f);
            if (t > 0 && typeof key === 'number' && key !== CRACK)
              if (key !== BURST_POSE) seen.add(key);
            if (crack < 0 && key === CRACK) crack = t;
          }
          expect(crack).toBe(cross(NONE, TAP, 0).crack);
          expect([...seen]).toEqual([]);
          expect(d.f.stock).toBe(d.f.maxStock);
          expect(d.other.hp).toBe(rival);
        },
      );
    });

    describe('the crack, for a fighter who guards', () => {
      // RYUKO's axe is guarded with a chip of 6, twice, 30 ticks apart: from
      // 175 the second takes him to 163 as he stands in the guard reaction of
      // the first. A Hit Up pressed as it lands is read by that reaction's
      // checks and would answer with COUNTER HIT, while he is due.
      const AXE = 226;
      const guarded = (p: number) => {
        const d = duel(side, 90);
        d.f.hp = MARK + 10;
        d.f.stock = d.f.maxStock;
        const seen = new Set<unknown>();
        let cross = -1;
        let crack = -1;
        for (let t = 0; t < 260; t++) {
          if (t === 0 || t === 30) enter(d.match, d.other, AXE);
          d.step({ [d.away]: true, hitUp: t === p });
          const key = playing(d.f);
          if (cross < 0 && d.f.phase) cross = t;
          if (cross >= 0 && t > cross && typeof key === 'number')
            if (key !== CRACK && key !== BURST_POSE) seen.add(key);
          if (crack < 0 && key === CRACK) crack = t - cross;
        }
        return { cross, crack, seen };
      };

      it('gives no COUNTER HIT while he is due, whenever the Hit Up was pressed', () => {
        const base = guarded(-1);
        expect(base.cross).toBeGreaterThan(30);
        // The last 7 ticks before the crossing, which its reaction's checks
        // read, and the tick of it and the one after.
        for (let p = base.cross - 6; p <= base.cross + 1; p++) {
          const { cross, crack, seen } = guarded(p);
          expect(cross, String(p)).toBe(base.cross);
          expect([...seen], String(p)).toEqual([]);
          expect(crack, String(p)).toBe(base.crack);
        }
      });
    });

    describe('the end of the crack, for a blow that lasts one tick', () => {
      // RYUKO's throw (196) has its one box on its 7th tick. It begins 600 px
      // away, out of the burst's reach, and is 70 px from him from tick 120 of
      // the move on; entered on tick `from` of it, the box is on tick from + 6.
      // The first tick he is held or hurt, or -1.
      const met = (from: number, hold: Input = {}) => {
        const d = duel(side, 120);
        d.f.stock = d.f.maxStock;
        blow(d);
        d.step();
        expect(cracking(d)).toBeGreaterThan(0);
        const apart = (gap: number) => (d.other.x = d.f.x + gap * d.f.facing);
        apart(600);
        const hp = d.f.hp;
        for (let rel = 1; rel < CRACK_ALL + 40; rel++) {
          if (rel === 120) apart(70);
          if (rel === from) enter(d.match, d.other, THROW);
          d.step(rel === CRACK_ALL ? hold : {});
          if (d.f.held || d.f.hp < hp) return rel;
        }
        return -1;
      };

      it('leaves him open from the tick he is out of the move, as from one in which he acts: a throw of one tick lands on it', () => {
        // Its box is on tick 139: the move holds him, nothing lands.
        expect(met(CRACK_ALL - 7)).toBe(-1);
        // His jab protects its own startup. A kick, a step, or standing
        // still leaves him exposed from the first free tick (140).
        expect(met(CRACK_ALL - 6, { punch: true })).toBe(-1);
        for (const hold of [
          {},
          { kick: true },
          { right: true },
          { left: true },
        ])
          for (const from of [CRACK_ALL - 6, CRACK_ALL - 5])
            expect(met(from, hold), `${JSON.stringify(hold)} ${from}`).toBe(
              from + 7,
            );
      });
    });

    describe('the end of the crack', () => {
      const PRESSES: Record<string, Input> = {
        'a punch': { punch: true },
        'a kick': { kick: true },
        'a dash': { dash: true },
        VOLTEKKA: { command: SUPER.voltekka },
      };

      // RYUKO, `gap` away, is reached by the burst (and dazed) or, out of
      // reach, is not (the move holds its pose to its own end). Pressed from
      // tick `from` of the crack on, every other tick: his move begins in
      // the pose's last ticks or the first free one, without the crack's protection.
      it.each(Object.keys(PRESSES))(
        'makes %s pressed in the pose’s last ticks a move he can be hit in, with the first free tick as with the last',
        (name) => {
          for (const gap of [120, 600]) {
            for (const from of [CRACK_ALL - 8, CRACK_ALL - 2, CRACK_ALL]) {
              const label = `${name} at ${gap}, from ${from}`;
              const d = duel(side, gap);
              d.f.stock = d.f.maxStock;
              blow(d);
              d.step();
              expect(cracking(d), label).toBeGreaterThan(0);
              let chosen = -1;
              for (let rel = 1; rel < CRACK_ALL + 40 && chosen < 0; rel++) {
                d.step(rel >= from && rel % 2 ? PRESSES[name] : {});
                const key = playing(d.f);
                if (
                  typeof key === 'number' &&
                  key !== CRACK &&
                  key !== BURST_POSE
                ) {
                  chosen = rel;
                  // The crack no longer protects him.
                  expect(phaseSafe(d.f), label).toBe(false);
                  const wanted = key;
                  // The hit can interrupt as soon as the move's own
                  // protection ends.
                  if (name === 'VOLTEKKA') d.until(() => d.f.age >= 45);
                  if (name === 'a punch') {
                    // TAP reaches past the lance. Keep the tester outside
                    // jab range so THRUST cannot interrupt the test hit.
                    d.other.x = d.f.x + 600 * d.f.facing;
                    d.run(10);
                  }
                  const hp = d.f.hp;
                  enter(d.match, d.other, TAP);
                  d.run(3);
                  expect(d.f.hp, label).toBeLessThan(hp);
                  expect(playing(d.f), label).not.toBe(wanted);
                }
              }
              // It began in the last ticks of the move or after them.
              expect(chosen, label).toBeGreaterThanOrEqual(CRACK_ALL - 3);
              expect(d.f.phase!.on, label).toBe(true);
            }
          }
        },
      );

      it('fires immediately after the crack and can be punished once the plates close', () => {
        for (const from of [CRACK_ALL - 8, CRACK_ALL + 12]) {
          const d = duel(side, 120);
          d.f.stock = d.f.maxStock;
          blow(d);
          d.step();
          cracking(d);
          const hp = d.other.hp;
          let begun = -1;
          for (let rel = 1; rel < CRACK_ALL + 60 && begun < 0; rel++) {
            d.step(rel >= from && rel % 2 ? { command: SUPER.voltekka } : {});
            if (playing(d.f) === VOLTEKKA) begun = rel;
          }
          expect(begun, String(from)).toBeGreaterThan(0);
          d.until(() => d.f.age >= 45);
          expect(d.other.hp, String(from)).toBeLessThan(hp);
          const lost = d.f.hp;
          enter(d.match, d.other, TAP);
          d.run(3);
          expect(d.f.hp, String(from)).toBeLessThan(lost);
          expect(playing(d.f), String(from)).not.toBe(VOLTEKKA);
        }
      });
    });

    describe('the burst', () => {
      const dazedAt = (gap: number, hold: Input = {}, y = 0) => {
        const d = duel(side, gap);
        blow(d);
        d.step();
        d.until(() => playing(d.f) === CRACK);
        d.other.hp = LIFE;
        d.other.x = d.f.x + gap * d.f.facing;
        d.other.y = y;
        let dazed = false;
        let hp = LIFE;
        for (let t = 0; t < CRACK_TICKS + 10; t++) {
          // Held where he is, in the air or not, and holding his guard only
          // for the last ticks, so that it is he and not his walk away that
          // keeps him out of the burst.
          d.other.x = d.f.x + gap * d.f.facing;
          d.other.y = y;
          d.other.vy = 0;
          d.step({}, t >= CRACK_TICKS - 12 ? hold : {});
          if (d.other.action === 'dazed') dazed = true;
          hp = Math.min(hp, d.other.hp);
        }
        return { d, dazed, hp };
      };

      it('dazes whoever is in reach and not guarding for 1.2 s, with the green stars, and takes no life', () => {
        const { d, dazed, hp } = dazedAt(120);
        expect(dazed).toBe(true);
        expect(hp).toBe(LIFE);
        expect(d.other.stunAt).not.toBeNull();
        expect(d.other.stunStars).toMatchObject({ clip: STARS });
        expect(stars(d.other)).toMatchObject({ clip: STARS });
        // 1.2 s from the burst, and no more.
        const start = d.other.stunTicks;
        expect(start).toBe(LOOK_TICKS.dazed);
        let ticks = 0;
        while (d.other.action === 'dazed' && ticks < 400) {
          d.step();
          ticks++;
        }
        expect(ticks).toBeGreaterThan(LOOK_TICKS.dazed - 60);
        expect(ticks).toBeLessThanOrEqual(LOOK_TICKS.dazed);
      });

      it('reaches 220 px each way (his feet to theirs), and no further', () => {
        // 220 source px are 330 canvas px.
        expect(dazedAt(320).dazed).toBe(true);
        expect(dazedAt(340).dazed).toBe(false);
        expect(dazedAt(60).dazed).toBe(true);
      });

      it('reaches behind him too, with RYUKO on the other side', () => {
        const d = duel(side, -200);
        blow(d);
        d.step();
        d.until(() => playing(d.f) === CRACK);
        d.other.x = d.f.x - 200 * d.f.facing;
        let dazed = false;
        for (let t = 0; t < CRACK_TICKS + 10; t++) {
          d.step();
          if (d.other.action === 'dazed') dazed = true;
        }
        expect(dazed).toBe(true);
      });

      it('stops at a guard: nobody is dazed who guards it, and nothing is lost', () => {
        const guard: Input = { [side === 0 ? 'right' : 'left']: true };
        const { d, dazed, hp } = dazedAt(120, guard);
        expect(dazed).toBe(false);
        expect(hp).toBe(LIFE);
        expect(d.other.stunAt).toBeNull();
        // And the crack still goes on: BLASTER is on all the same.
        expect(d.f.phase!.on).toBe(true);
      });

      it('does not daze a fighter in the air', () => {
        const { dazed } = dazedAt(120, {}, -200);
        expect(dazed).toBe(false);
      });

      // Reviewed (HPA-1010, PR owner review 2): the burst dazed the fighter its
      // box met last (+0xdef9), whoever else it reached, and the owner of an
      // object it met, wherever he stood. It dazes each fighter it landed on
      // unguarded, and nobody else.
      describe('with more than one fighter, or an object, in it', () => {
        interface Foe {
          gap: number;
          guard?: boolean;
        }
        // The burst against `foes`: the duel's own opponent first (`rival`, RYUKO)
        // and a summoned RYUKO for each more, which no CPU plays: it stands
        // where it is put, or guards every blow with `guard` (the first, by the
        // key held for the last 12 ticks, and so in front of him). Each stands
        // `gap` px from DELTA's feet, behind him when it is negative, and is held
        // there up to the burst. `clone` is an object of the first's, YINAN's
        // 21 + 22, left that many px from DELTA's feet 4 ticks before it.
        // Returns whether each was dazed and the life each lost, and whether the
        // move took the burst pose (it does if it met a fighter, or an object).
        const reach = (foes: Foe[], rival: Who = 'ryuko', clone?: number) => {
          const d = duel(side, 120, rival);
          const all = [d.other];
          for (const { guard } of foes.slice(1)) {
            const foe = d.match.summon('ryuko', side ? 1 : -1)!;
            const at = d.match.fighters.indexOf(foe);
            d.match.cpus[at] = guard ? new CpuVM([], 100) : null;
            all.push(foe);
          }
          blow(d);
          d.step();
          expect(cracking(d)).toBeGreaterThan(0);
          const dazed = all.map(() => false);
          const lives = all.map((f) => f.hp);
          let [pose, left] = [false, false];
          for (let t = 0; t < CRACK_TICKS + 10; t++) {
            all.forEach((f, i) => {
              f.x = d.f.x + foes[i].gap * d.f.facing;
              f.y = f.vy = 0;
            });
            if (clone !== undefined && !left && d.f.age === CRACK_TICKS - 4) {
              left = true;
              spawn(
                d.match,
                d.match.fighters.indexOf(d.other),
                21,
                {
                  x: d.f.x + clone * d.f.facing,
                  y: 0,
                  facing: d.f.facing === 1 ? -1 : 1,
                },
                undefined,
                22,
              );
            }
            d.step(
              {},
              foes[0].guard && t >= CRACK_TICKS - 12
                ? { [d.toward]: true }
                : {},
            );
            all.forEach((f, i) => {
              if (f.action === 'dazed') dazed[i] = true;
            });
            if (playing(d.f) === BURST_POSE) pose = true;
          }
          const taken = all.map((f, i) => lives[i] - f.hp);
          return { d, all, dazed, pose, taken };
        };

        it('dazes both of two opponents in reach, whichever side of him each stands and whichever it met last', () => {
          for (const gaps of [
            [150, -150],
            [-150, 150],
            [120, 300],
            [300, 120],
          ]) {
            const { all, dazed } = reach(gaps.map((gap) => ({ gap })));
            expect(dazed, String(gaps)).toEqual([true, true]);
            expect(
              all.map((f) => f.stunTicks),
              String(gaps),
            ).toEqual([LOOK_TICKS.dazed, LOOK_TICKS.dazed]);
            expect(
              all.map((f) => f.stunStars),
              String(gaps),
            ).toEqual([
              { who: 'delta', clip: STARS },
              { who: 'delta', clip: STARS },
            ]);
          }
        });

        it('dazes the one who does not guard and only him, whether the one guarding is the first or the last it met', () => {
          // The first one guards, in front of him; the last, behind him, does not.
          const first = reach([{ gap: 150, guard: true }, { gap: -150 }]);
          expect(first.dazed).toEqual([false, true]);
          expect(first.all[0].stunAt).toBeNull();
          // The last guards: the one before it, who does not, is dazed all the same.
          const last = reach([{ gap: 150 }, { gap: -150, guard: true }]);
          expect(last.dazed).toEqual([true, false]);
          expect(last.all[1].stunAt).toBeNull();
          // Both guard: nobody, and the move goes on to the end as ever.
          const both = reach([
            { gap: 150, guard: true },
            { gap: -150, guard: true },
          ]);
          expect(both.dazed).toEqual([false, false]);
          expect(both.d.f.phase!.on).toBe(true);
          expect(both.taken).toEqual([0, 0]);
        });

        it('dazes only the one in reach of two, and no one out of it', () => {
          for (const gaps of [
            [120, 500],
            [500, 120],
          ]) {
            const { dazed } = reach(gaps.map((gap) => ({ gap })));
            expect(dazed, String(gaps)).toEqual(gaps.map((gap) => gap < 330));
          }
          expect(reach([{ gap: 500 }, { gap: -500 }]).dazed).toEqual([
            false,
            false,
          ]);
        });

        it('does not daze the other DELTA who cracks on the same tick: each is safe from the burst of the other', () => {
          // A RYUKO for each of them (the summons strike one DELTA apiece) hits
          // them to 165 together, and the two bursts meet 150 px apart.
          const d = duel(side, 150, 'delta');
          const [mine, theirs] = [d.f, d.other];
          const hitters = [
            d.match.summon('ryuko', -1)!,
            d.match.summon('ryuko', 1)!,
          ];
          for (const r of hitters)
            d.match.cpus[d.match.fighters.indexOf(r)] = null;
          const [one, two] = d.match.fighters;
          hitters[0].x = one.x - 400;
          hitters[1].x = two.x + 400;
          mine.hp = theirs.hp = MARK + 10;
          for (const r of hitters) enter(d.match, r, TAP);
          const dazed = [false, false];
          for (let t = 0; t < 300; t++) {
            d.step();
            [mine, theirs].forEach((f, i) => {
              if (f.action === 'dazed') dazed[i] = true;
            });
          }
          expect(dazed).toEqual([false, false]);
          for (const f of [mine, theirs]) {
            expect(f.phase!.on).toBe(true);
            expect(f.stunAt).toBeNull();
            expect(f.hp).toBe(MARK);
          }
        });

        it('carries no daze to the owner of an object it met: YINAN’s 21 + 22 in the burst, himself 600 px away', () => {
          // He stood beyond the burst (it reaches about 330 px) and was dazed.
          const far = reach([{ gap: 600 }], 'yinan', 100);
          expect(Math.abs(far.d.other.x - far.d.f.x)).toBeGreaterThan(500);
          expect(far.dazed).toEqual([false]);
          expect(far.d.other.stunAt).toBeNull();
          // The object did meet it: the move took the burst pose.
          expect(far.pose).toBe(true);
          expect(far.d.f.phase!.on).toBe(true);
          // In reach himself, he is dazed by his own body, as without the clone.
          const near = reach([{ gap: 120 }], 'yinan', 100);
          expect(near.dazed).toEqual([true]);
          const none = reach([{ gap: 120 }], 'yinan');
          expect(none.dazed).toEqual([true]);
        });

        it('dazes the one in reach and not the owner of the object beside him: YINAN far, RYUKO near', () => {
          const { all, dazed, pose } = reach(
            [{ gap: 600 }, { gap: 150 }],
            'yinan',
            100,
          );
          expect(pose).toBe(true);
          expect(all.map((f) => f.who)).toEqual(['yinan', 'ryuko']);
          expect(dazed).toEqual([false, true]);
        });
      });

      it('does not hurt him: DELTA’s own life stays at 165 through it, and the hit that began it is the last he took', () => {
        const d = duel(side);
        blow(d);
        d.run(CRACK_ALL + 60);
        expect(d.f.hp).toBe(MARK);
      });
    });

    describe('BLASTER', () => {
      it('is green with an aura and lit vents, the vents lit together with the dark and the white crystals as one table built from the original colours', () => {
        const d = inBlaster(side);
        expect(glow(d.f)).toEqual({ mode: 0, r: -5, g: 4, b: -5, fade: 0 });
        expect(aura(d.f)).toMatchObject({ alpha: 1 });
        expect(colorSwap(d.match, d.f)).toBe('vents');
        // A move makes the crystals dark: the two together.
        d.step({ command: SUPER.voltekka });
        d.run(2);
        expect(colorSwap(d.match, d.f)).toBe('dark+vents');
        // The crystals' white of FULL RECALL, as the rule reads it.
        d.f.memory!.full = {
          ticks: 100,
          waiting: false,
          caught: 0,
          paying: false,
          flash: 0,
          entry: 0,
        };
        expect(colorSwap(d.match, d.f)).toBe('white+vents');
        d.f.memory!.full = null;
        // The tables: the pairs of both, each original colour once. The lit
        // vents' green is also what a crystal turns from (38e068); the tables
        // map each original pixel once, so a vent never turns dark or white.
        const { colors } = swapsOf('delta')!;
        for (const which of ['dark', 'white']) {
          const together = colors[`${which}+vents`];
          expect(together).toEqual([...colors[which], ...colors.vents]);
          const from = together.map(([color]) => color);
          expect(new Set(from).size).toBe(from.length);
        }
      });

      it('is lit as long as the round goes on, and the aura loops behind him', () => {
        const d = inBlaster(side);
        const first = aura(d.f)!.pose;
        d.run(40);
        expect(aura(d.f)).toMatchObject({ alpha: 1 });
        expect(aura(d.f)!.pose).not.toBe(first);
        expect(d.f.phase!.on).toBe(true);
        expect(d.match.winner).toBeNull();
      });

      it('keeps his armour on: no linger runs out in it, a hit takes it off for the reaction only, and the clutch of the crack is plain', () => {
        // Outside it a move puts it on and the linger takes it off.
        const plain = duel(side);
        plain.step({ punch: true });
        plain.run(5);
        expect(plain.f.armour).toBeGreaterThan(0);
        plain.run(200);
        expect(plain.f.armour).toBe(0);

        const d = inBlaster(side);
        d.run(200);
        expect(d.f.armour).toBeGreaterThan(0);
        // A hit: plain for the reaction, on again as he stands.
        enter(d.match, d.other, TAP);
        const armour: number[] = [];
        d.run(
          80,
          () => ({}),
          () => ({}),
          () => armour.push(d.f.armour),
        );
        expect(armour).toContain(0);
        expect(d.f.armour).toBeGreaterThan(0);

        // The clutch is plain (his body's, as a hurt drawing), the burst armoured.
        const crack = duel(side);
        blow(crack);
        crack.step();
        expect(cracking(crack)).toBeGreaterThan(0);
        crack.run(50);
        expect(crack.f.armour).toBe(0);
        expect(blaster(crack)).toBeGreaterThan(0);
        crack.run(5);
        expect(crack.f.armour).toBeGreaterThan(0);
      });

      it('has no guard of any kind: nor the key, nor holding back, nor LANCE WALL, nor a Counter Hit', () => {
        for (const crouch of [false, true]) {
          const d = inBlaster(side);
          const hp = d.f.hp;
          enter(d.match, d.other, TAP);
          for (let t = 0; t < 6; t++)
            d.step({ [d.away]: true, guard: true, crouch });
          expect(d.f.hp, String(crouch)).toBeLessThan(hp);
          expect(['block', 'crouchBlock'], String(crouch)).not.toContain(
            playing(d.f),
          );
        }
        // Holding back before the hit, and the guard of a walk.
        const walk = inBlaster(side);
        walk.run(30, () => ({ [walk.away]: true }));
        const hp = walk.f.hp;
        enter(walk.match, walk.other, TAP);
        walk.run(5, () => ({ [walk.away]: true }));
        expect(walk.f.hp).toBeLessThan(hp);

        // LANCE WALL: its key does nothing.
        const wall = inBlaster(side);
        // It enters no move at all (no one-tick refusal either), and costs
        // nothing.
        const seen = new Set<unknown>();
        const stock = wall.f.stock;
        wall.run(
          30,
          () => ({ ex: true }),
          () => ({}),
          () => seen.add(playing(wall.f)),
        );
        expect([...seen].filter((x) => typeof x !== 'string')).toEqual([]);
        expect(playing(wall.f)).not.toBe(WALL);
        expect(objects(wall.match, WALL, side)).toEqual([]);
        expect(wall.f.stock).toBe(stock);

        // Counter Hit, which is a reaction of a guard: none comes.
        const counter = inBlaster(side);
        counter.f.stock = 3;
        enter(counter.match, counter.other, TAP);
        counter.run(4, () => ({ [counter.away]: true, guard: true }));
        counter.step({ punch: true, kick: true, guard: true });
        expect(playing(counter.f)).not.toBe(0);
        expect(counter.f.stock).toBe(3);
      });

      it('walks at 350 against 230, forward and back', () => {
        const run = (d: Duel, key: string) => {
          const x = d.f.x;
          d.run(50, () => ({ [key]: true }));
          return Math.abs(d.f.x - x);
        };
        const plain = duel(side, 600);
        const forward = run(plain, plain.toward);
        const back = run(plain, plain.away);
        const d = inBlaster(side, 700);
        d.other.hp = LIFE;
        const fast = run(d, d.toward);
        const fastBack = run(d, d.away);
        expect(fast / forward).toBeCloseTo(350 / 230, 1);
        expect(fastBack / back).toBeCloseTo(350 / 230, 1);
      });

      it('refuses FULL RECALL: no stock spent, no recall', () => {
        const d = inBlaster(side);
        d.f.stock = 3;
        d.step({ command: SUPER.fullRecall });
        d.run(60);
        expect(d.f.stock).toBe(3);
        expect(d.f.memory?.full ?? null).toBeNull();
        expect(playing(d.f)).not.toBe(FULL_RECALL);
      });

      it('lets no refused command cancel a punch’s recovery: FULL RECALL and LANCE WALL typed into it change nothing', () => {
        // A punch of his that connects, with `command` entered the tick it
        // has (the move's cancel window is open), or with none.
        type Recovery = {
          t: number;
          sent: boolean;
          seen: Set<unknown>;
          d: Duel;
        };
        const recovery = (command?: Input): Recovery => {
          const d = inBlaster(side, 70);
          d.f.stock = d.f.maxStock;
          d.step({ punch: true });
          let sent = false;
          const seen = new Set<unknown>();
          for (let t = 1; t < 160; t++) {
            const send: boolean =
              command !== undefined && !sent && d.f.contact === 2;
            sent ||= send;
            d.step(send ? command : {});
            seen.add(playing(d.f));
            if (d.f.action === 'idle')
              return { t, sent: command === undefined || sent, seen, d };
          }
          throw new Error('never on his feet');
        };
        const plain = recovery();
        for (const [name, command] of [
          ['FULL RECALL', { command: SUPER.fullRecall }],
          ['LANCE WALL', { ex: true }],
        ] as const) {
          const typed = recovery(command);
          expect(typed.sent, name).toBe(true);
          expect(typed.t, name).toBe(plain.t);
          expect([...typed.seen], name).toEqual([...plain.seen]);
          expect(typed.d.f.stock, name).toBe(typed.d.f.maxStock);
          expect(typed.d.f.memory?.full ?? null, name).toBeNull();
          expect(typed.d.f.super, name).toBe(false);
        }
      });

      it('keeps five shards and learns each at its first landing', () => {
        const d = inBlaster(side);
        d.f.memory = null;
        // RYUKO’s punch, once.
        d.other.x = d.f.x + 60 * d.f.facing;
        d.other.hp = LIFE;
        d.f.hp = LIFE;
        const row = () => filled(d.f);
        expect(row()).toEqual([]);
        for (let t = 0; t < 400 && row().length === 0; t++) {
          d.step({}, t % 20 === 0 ? { punch: true } : {});
        }
        expect(row()).toHaveLength(1);
        expect(row()[0].state).toBe('learned');
        // Outside it the same shard needs more meetings.
        expect(MEMORY.learnAt).toBeGreaterThan(1);
        expect(MEMORY.slots).toBeLessThan(5);
      });

      it('ends with the round: the look fades over 0.3 s as it is won, and the win pose is the plain one', () => {
        const d = inBlaster(side);
        d.other.hp = 100;
        d.match.mode = 'cpu';
        d.match.ticks = 5999;
        d.run(3);
        expect(d.match.winner).not.toBeNull();
        d.run(1);
        expect(d.f.phase!.on).toBe(false);
        expect(phaseRead(d.f, PHASE_ON)).toBe(0);
        // The tint and aura are fading.
        expect(glow(d.f)).toBeDefined();
        expect(aura(d.f)!.alpha).toBeGreaterThan(0);
        expect(aura(d.f)!.alpha).toBeLessThan(1);
        d.run(40);
        expect(glow(d.f)).toBeUndefined();
        expect(aura(d.f)).toBeUndefined();
        expect(colorSwap(d.match, d.f) ?? '').not.toContain('vents');
        d.until(() => d.f.action === 'win', 1200);
        expect(d.f.action).toBe('win');
      });

      it('is gone the next round: no tint, no aura, no lit vents, a guard again and the plain walk', () => {
        const d = inBlaster(side);
        (d.match as unknown as { nextRound(): void }).nextRound();
        const f = d.match.fighters[side];
        d.run(5);
        expect(f.phase).toBeNull();
        expect(glow(f)).toBeUndefined();
        expect(aura(f)).toBeUndefined();
        expect(colorSwap(d.match, f) ?? '').not.toContain('vents');
      });
    });

    describe('BLASTER VOLTEKKA', () => {
      // The beams go all round: RYUKO is where `x` puts him; nothing guards.
      const fire = (gap: number, hold: Input = {}, ticks = 450) => {
        const d = inBlaster(side, gap);
        d.f.stock = 3;
        d.other.hp = LIFE;
        // Two shards to burn.
        d.f.memory = {
          slots: [
            { who: 'ryuko', entry: 19, count: 1, met: 1 },
            { who: 'ryuko', entry: 20, count: 1, met: 2 },
          ],
          met: 2,
          burnt: 0,
          recall: 0,
        };
        // Where the test puts him, as the move begins.
        d.other.x = d.f.x + gap * d.f.facing;
        d.step({ command: SUPER.blaster }, hold);
        let hits = 0;
        let lastHp = d.other.hp;
        const rows: [number, number][] = [];
        for (let t = 1; t < ticks; t++) {
          d.step({}, hold);
          if (d.other.hp < lastHp) {
            hits++;
            rows.push([t, lastHp - d.other.hp]);
          }
          lastHp = d.other.hp;
        }
        return { d, hits, rows, total: LIFE - d.other.hp };
      };

      it('rises for 1.2 s, then beams 30 hits of 10 for 300, with the stocks gone and the shards burnt', () => {
        const { d, rows, total } = fire(300);
        expect(rows).toHaveLength(30);
        expect(rows.every(([, loss]) => loss === 10)).toBe(true);
        expect(total).toBe(300);
        // The first hit comes at the end of the rise, 120 ticks after the 50 of
        // the super flash.
        expect(rows[0][0]).toBeGreaterThanOrEqual(170);
        expect(rows[0][0]).toBeLessThan(185);
        expect(d.f.stock).toBe(0);
        // The shards he had burnt as it began, and are empty by now.
        expect(d.f.memory!.slots).toEqual([]);
        expect(d.f.memory!.burnt).toBe(0);
        expect(d.f.hp).toBe(MARK);
      });

      it('reaches every way: a fighter on the other side, or at the far end, is hit as well', () => {
        for (const gap of [-300, 500]) {
          const { total } = fire(gap);
          expect(total, String(gap)).toBe(300);
        }
      });

      it('leaves safe whoever is close to his feet, about 60 px in, and no one further out', () => {
        // 60 source px are 90 canvas px.
        expect(fire(60).total).toBe(0);
        expect(fire(85).total).toBe(0);
        expect(fire(105).total).toBe(300);
      });

      it('can be guarded, where it takes 120 in chip, and not walked through', () => {
        const guard: Input = { [side === 0 ? 'right' : 'left']: true };
        const { total, d, rows } = fire(300, guard, 680);
        expect(total).toBe(120);
        expect(d.other.hp).toBeGreaterThan(0);
        // Thirty guarded hits of 4, a guard's stop making each wait a little.
        expect(rows).toHaveLength(30);
        expect(rows.every(([, loss]) => loss === 4)).toBe(true);
      });

      it('cannot be hit while it rises or fires, and he lands open for 0.8 s', () => {
        const d = inBlaster(side);
        d.f.stock = 3;
        d.step({ command: SUPER.blaster });
        d.until(() => playing(d.f) === BV);
        const hp = d.f.hp;
        // RYUKO tries at every chance, up to the landing.
        let t = 0;
        while (playing(d.f) === BV && t < 400) {
          if (d.other.action === 'idle') enter(d.match, d.other, TAP);
          d.step();
          t++;
        }
        expect(d.f.hp).toBe(hp);
        expect(t).toBeGreaterThan(250);
        expect(playing(d.f)).toBe(BV_LANDING);
        // The landing: open for 0.8 s, to a blow as to anything.
        let open = 0;
        while (playing(d.f) === BV_LANDING && open < 400) {
          d.step();
          open++;
        }
        expect(open).toBeGreaterThanOrEqual(80);
        expect(open).toBeLessThanOrEqual(100);
        expect(d.f.action).toBe('idle');
      });

      it('shows the beams as they fire and burns his shards', () => {
        const d = inBlaster(side);
        d.f.stock = 3;
        d.f.memory = {
          slots: [
            { who: 'ryuko', entry: 19, count: 1, met: 1 },
            { who: 'ryuko', entry: 20, count: 1, met: 2 },
          ],
          met: 2,
          burnt: 0,
          recall: 0,
        };
        d.step({ command: SUPER.blaster });
        d.run(2);
        // The burn is as the move begins.
        expect(d.f.memory!.burnt).toBeGreaterThan(0);
        expect(drawn(d, BV_RAYS)).toBe(0);
        d.run(180);
        expect(drawn(d, BV_RAYS)).toBe(1);
        d.run(150);
        expect(drawn(d, BV_RAYS)).toBe(0);
      });
    });
  },
);

// A multi-hit super of another fighter: TOPPA's GIGA DRILL takes him to 165
// with its first hit, and the drill's other hits find him safe.
describe.each([0, 1] as const)(
  'DELTA’s crack against a multi-hit super, as player %i',
  (side) => {
    it('lands only the first hit of TOPPA’s GIGA DRILL', () => {
      // The hits of the drill, as a fighter with `hp` takes them.
      const drill = (hp: number) => {
        const d = duel(side, 150, 'toppa');
        d.f.hp = hp;
        d.other.stock = d.other.maxStock;
        for (const input of motion('d f d f f+G', (1 - side) as 0 | 1))
          d.step({}, input);
        d.step();
        expect(d.other.super).toBe(true);
        const rows: number[] = [];
        let last = d.f.hp;
        for (let t = 0; t < 400; t++) {
          d.step();
          if (d.f.hp !== last) rows.push(last - d.f.hp);
          last = d.f.hp;
        }
        return { d, rows };
      };
      // With life to spare, the drill hits him more than once...
      expect(drill(MARK + 100).rows.length).toBeGreaterThan(1);
      // ...and from 165 and a little, its first hit crosses 165: only that one.
      const { d, rows } = drill(MARK + 5);
      expect(rows).toHaveLength(1);
      expect(d.f.hp).toBeLessThanOrEqual(MARK);
      expect(d.f.phase).not.toBeNull();
    });

    it('is not dazed again within 3 s of a daze or a plant: the burst obeys the lock-out of the rule', () => {
      const d = duel(side);
      blow(d);
      d.step();
      expect(cracking(d)).toBeGreaterThan(0);
      d.run(10);
      d.other.x = d.f.x + 120 * d.f.facing;
      d.other.stunAt = d.match.ticks - 100;
      let dazed = false;
      d.run(
        CRACK_TICKS,
        () => ({}),
        () => ({}),
        () => {
          if (d.other.action === 'dazed') dazed = true;
        },
      );
      expect(dazed).toBe(false);
      expect(d.f.phase!.on).toBe(true);
    });
  },
);

// A stun of another fighter that crosses the mark: TOPPA's TOPPA! and SCREW-IN
// plant the one they hit, and the crossing hit makes DELTA safe before the
// move's own `plant` event is run (HPA-1010, owner review of the PR).
describe.each([0, 1] as const)(
  'DELTA’s crack against TOPPA’s stuns, as player %i',
  (side) => {
    // TOPPA! (the third step of DIG, 24 damage; with SPIRAL ON its plant is 1.6
    // s) and SCREW-IN's throw (20): how each reaches him.
    const moves = [
      ['TOPPA!', 24, 110, 'plain'],
      ['TOPPA! with SPIRAL ON', 24, 110, 'spiral'],
      ['SCREW-IN', 20, 70, 'throw'],
    ] as const;
    // TOPPA's move reaches him: her third DIG step is entered, SPIRAL ON first
    // when it is that; the throw is pressed by her.
    const reach = (d: Duel, how: 'plain' | 'spiral' | 'throw') => {
      if (how === 'spiral') d.other.timed = { ticks: 800 };
      if (how === 'throw') d.step({}, { throw: true });
      else enter(d.match, d.other, 16060);
    };

    // Plays the move on him at `hp`: the tick of the hit, the tick he is
    // planted and the tick his crack's move begins (-1: never).
    function play(
      d: Duel,
      hp: number,
      how: 'plain' | 'spiral' | 'throw',
      ticks = 500,
    ) {
      d.other.stock = 3;
      d.f.hp = hp;
      reach(d, how);
      let [hit, planted, crack] = [-1, -1, -1];
      for (let t = 0; t < ticks; t++) {
        d.step();
        if (hit < 0 && d.f.hp < hp) hit = t;
        if (planted < 0 && d.f.action === 'planted') planted = t;
        if (crack < 0 && playing(d.f) === CRACK) crack = t;
      }
      return { hit, planted, crack };
    }

    it.each(moves)(
      '%s crossing the mark lands its blow and plants nobody: the crack starts when the reaction ends, and the 3 s lock-out is not spent',
      (_, damage, gap, how) => {
        for (const over of [1, 10, damage - 1]) {
          // The blow takes him from MARK + `over` to below it, the crossing.
          const d = duel(side, gap, 'toppa');
          const hp = MARK + over;
          const { hit, planted, crack } = play(d, hp, how);
          const label = `${how} ${over}`;
          expect(hit, label).toBeGreaterThanOrEqual(0);
          expect(d.f.hp, label).toBeLessThanOrEqual(MARK);
          expect(d.f.phase, label).not.toBeNull();
          // No plant, no cooldown spent, and the crack's move began.
          expect(planted, label).toBe(-1);
          expect(d.f.stunAt, label).toBeNull();
          expect(crack, label).toBeGreaterThan(hit);
          // Within what a plain reaction takes, not 1.0 s or 1.6 s later.
          expect(crack - hit, label).toBeLessThan(LOOK_TICKS.planted);
          expect(d.f.phase!.on, label).toBe(true);
        }
      },
    );

    it.each(moves)(
      '%s that does not cross the mark plants him as it does anyone, and one that finds him after the crack too',
      (_, damage, gap, how) => {
        const d = duel(side, gap, 'toppa');
        const { planted } = play(d, MARK + damage + 30, how, 60);
        expect(planted).toBeGreaterThanOrEqual(0);
        expect(d.f.stunAt).not.toBeNull();
        expect(d.f.phase).toBeNull();
        // Cracked and free again, he is planted like anyone: the hit that
        // crosses made the crack, and nothing but the crack is safe.
        const e = duel(side, gap, 'toppa');
        play(e, MARK + 1, how);
        expect(e.f.phase!.on).toBe(true);
        expect(phaseSafe(e.f)).toBe(false);
        e.other.x = e.f.x + gap * e.f.facing;
        e.other.stunAt = null;
        e.f.hp = MARK;
        e.f.stunAt = null;
        const again = play(e, MARK, how, 60);
        expect(again.planted).toBeGreaterThanOrEqual(0);
      },
    );
  },
);

// DELTA as the CPU of the second seat: his table presses its own buttons all the
// while, which nothing may let begin a move of his in the reaction's last tick.
// How long the reaction lasts is the blow's and the move he was in (HPA-1011: his
// tables play armoured skills and LANCE WALL too, which a blow does not stop or
// make him reel from), so the test reads when he is first free, not the count.
describe('DELTA’s crack for the CPU of the second seat', () => {
  // In seed 1 DELTA wins untouched. These openings all cross the threshold.
  it.each([2, 3, 4, 5, 6, 7, 8, 9])(
    'comes as soon as he is on his feet, whatever his table would do (seed %i)',
    (seed) => {
      const match = new Match('cpu', false, seed, ['ryuko', 'delta']);
      while (match.roundTicks <= match.fightTick) match.step({});
      const [ryuko, delta] = match.fighters;
      delta.x = ryuko.x + 100;
      delta.hp = MARK + 10;
      let cross = -1;
      let free = -1;
      let crack = -1;
      // What he plays as the blow crosses (a script of his own, his reaction
      // or the move he was in), and everything he plays once he has left it:
      // the move he was in may run on (an armoured one the blow does not stop),
      // but not come back.
      let running: unknown;
      let left = false;
      const seen = new Set<unknown>();
      for (let t = 0; t < 1500 && crack < 0; t++) {
        // RYUKO walks in and punches every 20 ticks.
        match.step(
          t % 20 < 2 ? { punch: true } : t % 20 < 10 ? { right: true } : {},
        );
        if (cross < 0 && delta.phase) {
          cross = t;
          running = playing(delta);
        }
        // The first tick he stands free once the blow has crossed the mark.
        if (t > cross && cross >= 0 && free < 0 && delta.action === 'idle')
          free = t;
        if (cross >= 0 && t > cross) {
          left ||= playing(delta) !== running;
          if (left) seen.add(playing(delta));
        }
        if (playing(delta) === CRACK) crack = t;
      }
      expect(cross).toBeGreaterThanOrEqual(0);
      // The crack on the tick after the first he is free, and no move of his
      // before it, whatever his table pressed: once out of the move he was in
      // he plays no script but the crack, so a move begun on the last tick of
      // the reaction (which would make him free only when it ended, and the
      // crack come right after), the one he was in again included, is caught.
      expect(crack).toBe(free + 1);
      expect(
        [...seen].filter((k) => typeof k === 'number' && k !== CRACK),
      ).toEqual([]);
      expect(seen.has(CRACK)).toBe(true);
    },
  );

  // A blow that lands on his bare standing (no guard, no move) leaves him the
  // 42 ticks the HPA-1010 test counted: the reaction, then the crack.
  it('cracks 42 ticks after a blow that finds him standing', () => {
    const match = new Match('cpu', false, 3, ['ryuko', 'delta']);
    // Isolate the standing hit from the opening roll. The cases above play
    // the full table, which can now start by walking or raising LANCE WALL.
    match.cpu = new CpuVM([], 0);
    while (match.roundTicks <= match.fightTick) match.step({});
    const [ryuko, delta] = match.fighters;
    delta.x = ryuko.x + 100;
    delta.hp = MARK + 10;
    let cross = -1;
    let crack = -1;
    for (let t = 0; t < 1500 && crack < 0; t++) {
      match.step(
        t % 20 < 2 ? { punch: true } : t % 20 < 10 ? { right: true } : {},
      );
      if (cross < 0 && delta.phase) cross = t;
      if (playing(delta) === CRACK) crack = t;
    }
    expect(crack - cross).toBe(42);
  });
});

// The moves that once left DELTA due for the crack for the rest of the round,
// safe and frozen (HPA-1010, review): each is played by the opponent 70 px away
// on the first two ticks, DELTA at 170 life doing nothing. Some leave him idle a
// few px below the floor (a hold or a rush), the others in the shock that loops
// until a strike ends it, which none can while he is safe. A command is the
// entry of the HUD's list.
const STUCK: [Who, string, Input][] = [
  ['ryuko', 'B G', { command: 2 }],
  ['lizard', 'cmd 3', { command: 3 }],
  ['sakuya', 'cmd 2', { command: 2 }],
  ['alpha', 'cmd 22', { command: 22 }],
  ['alpha', 'throw', { throw: true }],
  ['kiki', 'cmd 1', { command: 1 }],
  ['ziro', 'cmd 3', { command: 3 }],
  ['masa', 'cmd 3', { command: 3 }],
  ['times', 'cmd 2', { command: 2 }],
  ['alpha', 'cmd 3', { command: 3 }],
];

// DELTA at `hp` (170) life, `rival` 70 px away with a full gauge pressing `input`
// on the first two ticks, DELTA jumping on tick `jumpAt` if it is given: the
// ticks until his crack begins (-1: never within `limit`), what he was seen in
// while due, how low he stood, and how high when a shock took him.
function crossed(
  side: 0 | 1,
  rival: Who,
  input: Input,
  limit = 400,
  jumpAt = -1,
  hp = MARK + 5,
) {
  const d = duel(side, 70, rival);
  d.other.stock = d.other.maxStock;
  d.f.hp = hp;
  const due = new Set<string>();
  let sunk = 0;
  let hung = 0;
  let crack = -1;
  for (let t = 0; t < limit && crack < 0; t++) {
    d.step(t === jumpAt ? { jump: true } : {}, t < 2 ? input : {});
    if (d.f.phase?.due) {
      due.add(d.f.action);
      sunk = Math.max(sunk, d.f.y);
      if (d.f.action === 'shock') hung = Math.min(hung, d.f.y);
    }
    if (playing(d.f) === CRACK) crack = t;
  }
  return { d, crack, due, sunk, hung };
}

describe.each([0, 1] as const)(
  'DELTA’s crack after a move that holds him in a shock or leaves him below the floor, as player %i',
  (side) => {
    it('comes from the shock of RYUKO’s B G, which loops until a strike ends it', () => {
      const { d, crack, due } = crossed(side, 'ryuko', { command: 2 });
      expect(due.has('shock')).toBe(true);
      expect(crack).toBeGreaterThan(0);
      expect(crack).toBeLessThan(200);
      expect(d.f.y).toBe(0);
    });

    it('comes from ZIRO’s cmd 3, which leaves him idle below the floor, and puts him on it', () => {
      const { d, crack, sunk } = crossed(side, 'ziro', { command: 3 });
      expect(sunk).toBeGreaterThan(0);
      expect(crack).toBeGreaterThan(0);
      expect(crack).toBeLessThan(200);
      // On the floor from the first tick of the crack to the end, not drawn sunk.
      expect(d.f.y).toBe(0);
      let tick = 0;
      d.run(CRACK_ALL, undefined, undefined, () => {
        if (playing(d.f) === CRACK) expect(d.f.y, `tick ${tick}`).toBe(0);
        tick++;
      });
      expect(d.f.phase).toMatchObject({ on: true, safe: false });
      expect(d.f.y).toBe(0);
    });

    it.each(STUCK)(
      'comes after %s %s, as it does after any other blow',
      (rival, _, input) => {
        const { d, crack } = crossed(side, rival, input);
        expect(crack).toBeGreaterThan(0);
        // BLASTER follows, and he is free (nothing is safe) at the end.
        expect(blaster(d)).toBeGreaterThanOrEqual(0);
        expect(free(d)).toBeGreaterThanOrEqual(0);
        expect(d.f.y).toBe(0);
        expect(d.f.stock).toBeGreaterThanOrEqual(3);
      },
    );
  },
);

// A shock that finds him in the air (HPA-1010, review): it sets his gravity to 0
// and nothing ends it while he is safe, so he hung there, due, for the rest of
// the round. He falls, lands and cracks. DELTA jumps at tick `jump`, and the
// shock reaches him in the air a few ticks after the opponent's two.
const AIR_SHOCKS: [Who, string, Input, number][] = [
  ['ryuko', 'B G', { command: 2 }, 78],
  ['sakuya', 'cmd 2', { command: 2 }, 80],
];

describe.each([0, 1] as const)(
  'DELTA’s crack after a shock that finds him in the air, as player %i',
  (side) => {
    it.each(AIR_SHOCKS)(
      'falls from the shock of %s %s, lands, cracks, and reaches BLASTER with three stocks',
      (rival, _, input, jump) => {
        const { d, crack, due, hung } = crossed(side, rival, input, 600, jump);
        // The shock did take him in the air, and he did not stay there.
        expect(due.has('shock')).toBe(true);
        expect(hung).toBeLessThan(-20);
        expect(crack).toBeGreaterThan(0);
        expect(crack).toBeLessThan(300);
        expect(d.f.y).toBe(0);
        expect(blaster(d)).toBeGreaterThanOrEqual(0);
        expect(free(d)).toBeGreaterThanOrEqual(0);
        expect(d.f.stock).toBeGreaterThanOrEqual(3);
        expect(d.f.hp).toBe(MARK);
      },
    );
  },
);

// A hold super that shocks him between its holds (HPA-1010, review): ops 0x07 and
// 0x14 reach whoever the attacker last hit, and they lifted him out of the
// crack: no burst, no BLASTER, no stocks, and the crack was spent. Nothing
// seizes a fighter whose crack is on. Each is played by the opponent 70 px away
// on the first two ticks, DELTA at 166, so its first hit crosses the mark. KAY's
// cmd 1 holds him when a later hit crosses it (DELTA at 225), and its later holds
// must still reach him and let him go: refused, he stayed frozen in the hold.
const HOLDS: [Who, string, Input, number][] = [
  ['chung', 'cmd 3', { command: 3 }, MARK + 1],
  ['erus', 'cmd 5', { command: 5 }, MARK + 1],
  ['suneo', 'cmd 4', { command: 4 }, MARK + 1],
  ['kay', 'cmd 1', { command: 1 }, 225],
];

describe.each([0, 1] as const)(
  'DELTA’s crack against a hold super, as player %i',
  (side) => {
    it.each(HOLDS)(
      'is not cut by %s %s: the burst comes, BLASTER with three stocks, and his move ends cleanly',
      (rival, _, input, hp) => {
        const d = duel(side, 70, rival);
        d.other.stock = d.other.maxStock;
        d.f.hp = hp;
        // Never held, stopped for good or hurt from the crack to BLASTER.
        let cracked = -1;
        let on = -1;
        let lost = '';
        for (let t = 0; t < 2400 && on < 0; t++) {
          d.step({}, t < 2 ? input : {});
          if (cracked < 0 && playing(d.f) === CRACK) cracked = t;
          if (cracked >= 0 && !lost) {
            if (d.f.held || d.f.hitStop < 0) lost = `held at ${t}`;
            else if (d.f.phase && !d.f.phase.on && playing(d.f) !== CRACK)
              lost = `left the crack at ${t}: ${d.f.action}`;
            else if (d.f.hp !== MARK) lost = `life ${d.f.hp} at ${t}`;
          }
          if (d.f.phase?.on) on = t;
        }
        expect(lost).toBe('');
        expect(cracked).toBeGreaterThanOrEqual(0);
        expect(on).toBeGreaterThan(cracked);
        expect(d.f.stock).toBeGreaterThanOrEqual(3);
        expect(d.f.hp).toBe(MARK);
        // The attacker is not left frozen, in a script or holding nothing: his
        // move runs out into idle, and DELTA is free in BLASTER.
        expect(free(d)).toBeGreaterThanOrEqual(0);
        // Nothing of that move reaches him in BLASTER either: no hit and no
        // reaction, his life stays at the mark for as long as the longest of
        // these supers runs (1076 ticks) and a good while after.
        let ended = -1;
        let later = '';
        for (let t = 0; t < 1400 && !later; t++) {
          if (
            ended < 0 &&
            d.other.action === 'idle' &&
            d.other.hitStop === 0 &&
            !d.other.pending
          )
            ended = t;
          if (d.f.hp !== MARK) later = `life ${d.f.hp} at +${t}`;
          d.step();
        }
        expect(later).toBe('');
        expect(ended).toBeGreaterThanOrEqual(0);
        expect(d.other.held).toBeNull();
        expect(d.f.held).toBeNull();
        expect(d.f.phase).toMatchObject({ on: true, safe: false });
      },
    );

    // The one that crossed on its first hit has no victim for the holds that
    // follow: its move ends as a throw that finds nobody does, at the first of
    // them, and not hundreds of ticks later, when its damage would land on him
    // in BLASTER. The burst finds it free and within reach, and dazes it.
    it.each(HOLDS.filter(([, , , hp]) => hp === MARK + 1))(
      'ends %s %s as its hold finds nobody, and the burst dazes it',
      (rival, _, input, hp) => {
        const d = duel(side, 70, rival);
        d.other.stock = d.other.maxStock;
        d.f.hp = hp;
        let idle = -1;
        let on = -1;
        let dazed = -1;
        for (let t = 0; t < 1400; t++) {
          d.step({}, t < 2 ? input : {});
          if (
            idle < 0 &&
            t > 10 &&
            d.other.action === 'idle' &&
            !d.other.pending
          )
            idle = t;
          if (on < 0 && d.f.phase?.on) on = t;
          if (dazed < 0 && d.other.action === 'dazed') dazed = t;
        }
        // Idle well before BLASTER and before the move could have run its
        // length (1076 ticks at its longest).
        expect(on).toBeGreaterThan(0);
        expect(idle).toBeGreaterThan(0);
        expect(idle).toBeLessThan(on);
        expect(idle).toBeLessThan(300);
        expect(dazed).toBeGreaterThan(0);
        expect(d.f.hp).toBe(MARK);
      },
    );
  },
);

// A take that never held him (HPA-1010, review of the PR): the phase rule ends the
// move of a holder it took him from, but TRAINING's P-HP takes 100 of the
// opponent's life at any range with no hold at all, and it kept finding him gone
// for the rest of the round once he had cracked (his `phase` never goes).
describe.each([0, 1] as const)(
  'DELTA’s crack against a take that holds nobody, as player %i',
  (side) => {
    it('lets TRAINING’s P-HP take its 100 before, across and after the crack', () => {
      const d = duel(side, 400, 'training');
      d.f.hp = MARK + 100;
      const press = () => {
        d.step({}, { punch: true });
        d.run(40);
      };
      const lost = () => {
        const before = d.f.hp;
        press();
        return before - d.f.hp;
      };
      // The take that crosses the mark, and the crack it starts.
      expect(lost()).toBe(100);
      expect(d.f.phase).not.toBeNull();
      expect(d.f.hp).toBe(MARK);
      expect(blaster(d)).toBeGreaterThanOrEqual(0);
      expect(free(d)).toBeGreaterThanOrEqual(0);
      expect(d.f.phase).toMatchObject({ on: true, safe: false });
      // BLASTER and free: the next one is not the end of any hold of his.
      d.f.hp = 300;
      expect(lost()).toBe(100);
      expect(lost()).toBe(100);
      expect(d.f.hp).toBe(100);
      expect(d.other.action).toBe('idle');
    });

    // The hold a blow takes from him is the hold of the move he is in: his
    // opponent last touched him with a tap (`caught` is both ways), and a shot
    // of his cracks him as he stands in no move; his next take, from idle, has
    // no hold to lose and lands as on any fighter.
    it('lets a take from idle land after a shot of his cracked him while he stood in no move', () => {
      const d = duel(side);
      d.f.hp = 400;
      enter(d.match, d.other, TAP);
      expect(
        d.until(() => d.other.action === 'idle' && d.f.action === 'idle'),
      ).toBeGreaterThanOrEqual(0);
      expect(d.f.hp).toBe(390);
      expect(d.other.caught).toBe(d.f);
      d.f.hp = MARK + 5;
      d.other.x = d.f.x + 600 * d.f.facing;
      spawn(d.match, 1 - side, SHOT, {
        x: d.f.x,
        y: 0,
        facing: d.other.facing,
      });
      d.step();
      expect(d.f.hp).toBe(MARK - 5);
      expect(d.f.phase).not.toBeNull();
      expect(d.other.action).toBe('idle');
      expect(d.other.broke).toBeNull();
      // Out of the burst and free; he has stood in no move all along.
      expect(blaster(d)).toBeGreaterThanOrEqual(0);
      expect(free(d)).toBeGreaterThanOrEqual(0);
      expect(d.other.action).toBe('idle');
      d.f.hp = 300;
      enter(d.match, d.other, TAKE);
      d.run(40);
      expect(d.f.hp).toBe(250);
      d.f.hp = 300;
      enter(d.match, d.other, TAKE);
      d.run(40);
      expect(d.f.hp).toBe(250);
    });
  },
);
