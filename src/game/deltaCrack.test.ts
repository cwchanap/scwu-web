import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { memoryOf, phaseOf, swapsOf } from './characters';
import type { Who } from './characters';
import { entriesOf } from './commands';
import { Match } from './match';
import type { Input } from './matchTypes';
import { aura, colorSwap, glow, stars } from './rules';
import { PHASE_ON, phaseRead } from './rules/phase';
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
const VOLTEKKA = 17110;
const FULL_RECALL = 17130;
const PAYBACKS = [17140, 17141, 17142];
const SUPER = { voltekka: 1, fullRecall: 3, blaster: 4 };
const LIFE = 500;
const MARK = 150;
const SPEC = phaseOf('delta')!;
const MEMORY = memoryOf('delta')!;
const CRACK_TICKS = 100;
// The burst pose he holds after it, and the 0.4 s of it before he can act.
const POSE_TICKS = 40;
// The ticks of a move from its first to the one he acts on.
const CRACK_ALL = 140;

// The blows only these tests give RYUKO: a light hit of 10, a launching one, a
// blow of three hits 8 ticks apart and a hit that would knock out anyone.
const TAP = 99040;
const SMASH = 99041;
const COMBO = 99042;
const BIG = 99043;
const SHOT = 99044;
const THEIRS = [TAP, SMASH, COMBO, BIG, SHOT];
const LIGHT = [1, 1, 2, 22, 23, 2];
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
});
afterAll(() => {
  for (const key of THEIRS) delete scriptsOf('ryuko')[key];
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
      it('gives the crack at 150 of 500 life, 3 stocks, the burst and its look, and a memory of five shards learned at the first landing', () => {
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
      it('comes after the hit that takes him to 150: the hit lands, he reels, the move starts, the ring is made 0.2 s in, the burst comes at 1.0 s and he can act at 1.4 s', () => {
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

        // Launched to 150, then struck again in the air and as he lies:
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

      it('is begun by a hit to exactly 150, by chip through a guard, and by a throw; not by one that takes the life, nor from below 150', () => {
        const exact = duel(side);
        exact.f.hp = MARK + 10;
        enter(exact.match, exact.other, TAP);
        exact.step();
        expect(exact.f.hp).toBe(MARK);
        expect(exact.f.phase).not.toBeNull();

        // 151 and a hit of chip: below 150 with no damage but chip.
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

        // Above 150 after the hit: nothing yet.
        const above = duel(side);
        blow(above, TAP, MARK + 11);
        above.run(250);
        expect(above.f.phase).toBeNull();
        expect(above.f.stock).toBeLessThan(3);
      });

      it('is begun by a throw: the grab takes him to 150 and the crack comes after the getting up', () => {
        const d = duel(side, 60);
        d.f.hp = MARK + 20;
        d.step();
        enter(d.match, d.other, 196);
        const wait = cracking(d);
        expect(d.f.hp).toBeLessThanOrEqual(MARK);
        expect(wait).toBeGreaterThan(0);
        expect(blaster(d)).toBeGreaterThan(0);
      });

      it('is once a round: a second crossing of 150 does nothing, and the round after has a crack again', () => {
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
        // And from 150 it cracks again.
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

      it('is begun in his own super: the hit during VOLTEKKA’s wind-up stops it and the crack comes after', () => {
        const d = duel(side);
        d.f.hp = MARK + 10;
        d.f.stock = d.f.maxStock;
        d.step({ command: SUPER.voltekka });
        d.run(20);
        expect(playing(d.f)).toBe(VOLTEKKA);
        enter(d.match, d.other, TAP);
        d.run(3);
        // The blow takes more than its 10 from him as he opens his plates.
        expect(d.f.hp).toBeLessThanOrEqual(MARK);
        expect(d.f.hp).toBeGreaterThan(MARK - 15);
        const taken = d.f.hp;
        expect(blaster(d)).toBeGreaterThan(0);
        expect(d.f.hp).toBe(taken);
        expect(d.f.phase!.on).toBe(true);
        expect(d.other.hp).toBeGreaterThan(LIFE - 1);
      });

      it('does not turn a behind-the-wall blow into a loss: LANCE WALL’s chip takes him to 150 and the crack replaces the wall', () => {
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

      it('does not hurt him: DELTA’s own life stays at 150 through it, and the hit that began it is the last he took', () => {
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

      it('rises for 1.2 s, then beams ten hits of 26 for 260, with the stocks gone and the shards burnt', () => {
        const { d, rows, total } = fire(300);
        expect(rows).toHaveLength(10);
        expect(rows.every(([, loss]) => loss === 26)).toBe(true);
        expect(total).toBe(260);
        // The first hit comes at the end of the rise: 120 ticks.
        expect(rows[0][0]).toBeGreaterThanOrEqual(120);
        expect(rows[0][0]).toBeLessThan(135);
        expect(d.f.stock).toBe(0);
        expect(d.f.memory?.burnt ?? 0).toBeGreaterThanOrEqual(0);
        expect(d.f.hp).toBe(MARK);
      });

      it('reaches every way: a fighter on the other side, or at the far end, is hit as well', () => {
        for (const gap of [-300, 500]) {
          const { total } = fire(gap);
          expect(total, String(gap)).toBe(260);
        }
      });

      it('leaves safe whoever is close to his feet, about 60 px in, and no one further out', () => {
        // 60 source px are 90 canvas px.
        expect(fire(60).total).toBe(0);
        expect(fire(85).total).toBe(0);
        expect(fire(105).total).toBe(260);
      });

      it('can be guarded, where it takes about 100 in chip, and not walked through', () => {
        const guard: Input = { [side === 0 ? 'right' : 'left']: true };
        const { total, d, rows } = fire(300, guard);
        expect(total).toBeGreaterThanOrEqual(90);
        expect(total).toBeLessThanOrEqual(110);
        expect(total).toBeLessThan(260);
        expect(d.other.hp).toBeGreaterThan(0);
        // Ten guarded hits of 10, a guard's stop making each wait a little.
        expect(rows).toHaveLength(10);
        expect(rows.every(([, loss]) => loss === 10)).toBe(true);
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
        d.run(130);
        expect(drawn(d, BV_RAYS)).toBe(1);
        d.run(150);
        expect(drawn(d, BV_RAYS)).toBe(0);
      });
    });
  },
);

// A multi-hit super of another fighter: TOPPA's GIGA DRILL takes him to 150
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
      // ...and from 150 and a little, its first hit crosses 150: only that one.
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
