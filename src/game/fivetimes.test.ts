// 5-TIMES (HPA-1080): 3-TIMES's commander form, its donor's fighter with its own
// numbers, faster legs and SHIN-Z's cancels (art/fivetimes/game/spec.json).
import { describe, expect, it } from 'vitest';
import { animationFrame, script } from './animations';
import { CHARACTERS, desperationOf, lifeOf } from './characters';
import { fighterPose } from './matchActors';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import { CharacterSelect } from './select';
import { objects, playing } from './testing';

type Side = 'fivetimes' | 'times' | 'ryuko';
// Raw speed units (match.test.ts's pace): the source's fixed point, at 1.5x.
const RAW = (655 / 65536) * 1.5;

// A practice match, the two `gap` apart.
function fight(sides: [Side, Side] = ['fivetimes', 'ryuko'], gap = 90) {
  const match = new Match('practice', false, 3, sides);
  const [one, two] = match.fighters;
  two.x = one.x + gap;
  for (let t = 0; t < 2; t++) match.step({}, {});
  return { match, one, two };
}

// The match VS single's select hands over for Vs. CPU, 5-TIMES picked by EX
// on 3-TIMES's cell (29) and Ryuko on cell 0, the 1P keys driving both sides.
function picked(sides: ('fivetimes' | 'ryuko')[]) {
  const select = new CharacterSelect(
    sides.map((who): [number, number] =>
      who === 'fivetimes' ? [5, 3] : [0, 0],
    ),
  );
  const tap = (one: Input) => {
    select.step(one, {});
    select.step();
  };
  select.step();
  for (const who of sides) {
    if (who === 'fivetimes') tap({ ex: true });
    tap({ punch: true });
  }
  while (!select.done) select.step();
  expect(select.done).toEqual(sides);
  return new Match(
    'cpu',
    true,
    0,
    select.done,
    'court',
    true,
    null,
    undefined,
    select.globals,
  );
}
const toFight = (match: Match) => {
  while (match.roundTicks <= match.fightTick) match.step();
};

// What 5-TIMES draws, every pose of his own art's.
function ownPose(f: Fighter) {
  const { image } = fighterPose(f);
  if (image === 0 || image === 8191) return;
  const file = CHARACTERS.fivetimes.images.find((i) => i.index === image);
  expect(file?.filename, `${image}`).toBe(`fivetimes/${image}.png`);
}

describe('5-TIMES', () => {
  it('has 550 life, desperate at 165, five stocks and 30% chip', () => {
    expect([lifeOf('fivetimes'), desperationOf('fivetimes')]).toEqual([
      550, 165,
    ]);
    expect(CHARACTERS.fivetimes).toMatchObject({ stocks: 5, chip: 30 });
    // FIRE's 25, guarded: 30% of it against 3-TIMES's 20%.
    for (const [who, chip] of [
      ['fivetimes', 7],
      ['times', 5],
    ] as const) {
      const { match, one } = fight(['ryuko', who], 250);
      for (let t = 0; t < 150; t++)
        match.step({ guard: true }, t ? {} : { axe: true });
      expect(lifeOf('ryuko') - one.hp, who).toBe(chip);
    }
  });

  // The fighters charge as a round opens where the original's VS paths are not
  // taken (op 0x1f tests of global 3): the Menu's Vs. CPU and story rounds. VS
  // single from the select screen opens every gauge empty.
  it.each([
    ['as 1P', ['fivetimes', 'ryuko'], [4, 2]],
    ['as the CPU', ['ryuko', 'fivetimes'], [2, 4]],
    ['in the mirror', ['fivetimes', 'fivetimes'], [4, 4]],
    ['beside 3-TIMES', ['fivetimes', 'times'], [4, 2]],
  ] as const)(
    'opens a Menu Vs. CPU round with four of five stocks %s',
    (_, sides, stocks) => {
      const match = new Match('cpu', true, 0, [...sides], 'court');
      toFight(match);
      expect(match.fighters.map((f) => f.stock)).toEqual(stocks);
    },
  );

  it.each([
    ['as 1P', ['fivetimes', 'ryuko']],
    ['as the CPU', ['ryuko', 'fivetimes']],
    ['in the mirror', ['fivetimes', 'fivetimes']],
  ] as const)(
    'reaches FIGHT at 550 life %s, picked on the select screen, with no stock as anyone',
    (_, sides) => {
      const match = picked([...sides]);
      toFight(match);
      match.step();
      expect([match.round, match.winner, match.roundActive]).toEqual([
        1,
        null,
        true,
      ]);
      expect(match.fighters.map((f) => [f.who, f.hp, f.stock])).toEqual(
        sides.map((who) => [who, lifeOf(who), 0]),
      );
    },
  );

  it('walks and runs 1.3 times as fast as 3-TIMES', () => {
    const pace = (who: Side, input: Input, from: number, ticks: number) => {
      const { match, one } = fight([who, 'ryuko'], 400);
      for (let t = 0; t < from; t++) match.step(input, {});
      const start = one.x;
      for (let t = 0; t < ticks; t++) match.step(input, {});
      return Math.round((one.x - start) / ticks / RAW);
    };
    for (const [who, walk, back, run] of [
      ['times', 350, -300, 800],
      ['fivetimes', 455, -390, 1040],
    ] as const)
      expect(
        [
          pace(who, { right: true }, 5, 20),
          pace(who, { left: true }, 5, 20),
          pace(who, { dash: true, right: true }, 8, 8),
        ],
        who,
      ).toEqual([walk, back, run]);
  });

  it('flies FIRE 15% faster', () => {
    const flight = (who: Side) => {
      const { match } = fight([who, 'ryuko'], 900);
      match.step({ axe: true }, {});
      while (!objects(match, 227).length) match.step({}, {});
      const shot = objects(match, 227)[0];
      const start = shot.x;
      for (let t = 0; t < 30; t++) match.step({}, {});
      return shot.x - start;
    };
    // Within the pixel its place rounds to.
    expect(flight('fivetimes') / flight('times')).toBeCloseTo(1.15, 1);
  });

  // Every ground basic and its source action: on contact it cancels into a
  // special or a super before it ends; on a miss it plays out.
  const BASICS = [
    ['P', { punch: true }, 208],
    ['HP', { throw: true }, 210],
    ['the grenade', { kick: true }, 211],
  ] as const;

  // Plays `open` with three stocks, then presses `key` once it has hurt the
  // opponent (or, with none to hurt, at tick 20): what 5-TIMES played after,
  // and on which tick the second of it began.
  function cancel(open: Input, key: Input, gap: number) {
    const { match, one, two } = fight(['fivetimes', 'ryuko'], gap);
    one.stock = 3;
    const mine: unknown[] = [];
    let began = 0;
    let pressed = false;
    for (let t = 0; t < 600; t++) {
      const hurt = two.hp < lifeOf('ryuko');
      const press: boolean =
        !pressed && t > 0 && (hurt || (gap > 400 && t === 20));
      pressed ||= press;
      match.step(t === 0 ? open : press ? key : {}, {});
      ownPose(one);
      if (mine.at(-1) !== playing(one)) {
        mine.push(playing(one));
        if (mine.length === 2) began = t;
      }
    }
    expect(pressed).toBe(true);
    return { mine, began };
  }
  const length = (action: number) =>
    script(action, 'fivetimes').frames.reduce(
      (ticks, frame) => ticks + frame.duration,
      0,
    );

  it.each(BASICS)(
    'cancels %s into a special or a super on contact',
    (_, open, action) => {
      for (const [key, then] of [
        [{ axe: true }, 226], // FIRE
        [{ musashi: true }, 238], // SB
      ] as const) {
        const { mine, began } = cancel(open, key, 90);
        expect(mine.slice(0, 2)).toEqual([action, then]);
        expect(began).toBeLessThan(length(action));
      }
    },
  );

  it.each(BASICS)('cancels nothing out of %s on a miss', (_, open, action) => {
    for (const key of [{ axe: true }, { musashi: true }]) {
      const { mine, began } = cancel(open, key, 900);
      expect(mine[0]).toBe(action);
      // A press it buffered may follow, but only once it has played out.
      if (mine[1] !== 'idle')
        expect(began).toBeGreaterThanOrEqual(length(action));
    }
  });

  // The air attacks' windows take specials and supers too, but he has no air
  // special (HPA-1080's specials are all ground moves) and his donor's supers
  // are ground moves as well: the test lends FIRE an air entry to show that
  // the patched windows open. It is not a move he has in play.
  it.each([
    ['air P', { punch: true }, 214],
    ['air K', { kick: true }, 215],
  ] as const)(
    'cancels %s into an air special on contact only',
    (_, open, action) => {
      const fire = (
        CHARACTERS.fivetimes.commands.entries as unknown as { air: number }[]
      )[4];
      fire.air = 226;
      try {
        for (const [gap, then] of [
          [90, [226]],
          [900, []],
        ] as const) {
          const { match, one, two } = fight(['fivetimes', 'ryuko'], gap);
          const mine: number[] = [];
          let pressed = false;
          for (let t = 0; t < 400; t++) {
            const hurt = two.hp < lifeOf('ryuko');
            const press: boolean =
              !pressed && t > 30 && (hurt || (gap > 400 && t === 45));
            pressed ||= press;
            const input: Input =
              t === 0
                ? { jump: true }
                : t === 30
                  ? open
                  : press
                    ? { axe: true }
                    : {};
            match.step(input, {});
            ownPose(one);
            const now = Number(playing(one));
            if (now > 200 && mine.at(-1) !== now) mine.push(now);
          }
          expect(mine, `${gap}`).toEqual([action, ...then]);
        }
      } finally {
        fire.air = 0;
      }
    },
  );

  it('plays 3-TIMES’s rolling win, a draw and a whole match through, from the select screen', () => {
    const match = picked(['fivetimes', 'fivetimes']);
    // Each round seats the fighters anew.
    const ko = (...sides: number[]) => {
      for (const side of sides) match.fighters[side].hp = 0;
    };
    const results = new Set<string>();
    const play = (over: () => boolean) => {
      for (let t = 0; t < 3000 && !over(); t++) {
        match.step();
        for (const f of match.fighters) {
          ownPose(f);
          if (f.action === 'win')
            results.add(`win ${String(f.branch).split('+')[0]}`);
          else if (f.action === 'draw') results.add('draw');
        }
      }
      expect(over()).toBe(true);
    };
    toFight(match);
    // A KO mid-move, his grenade in the air.
    match.step({ kick: true });
    ko(1);
    play(() => match.round === 2);
    expect([match.wins, results.has('win 94')]).toEqual([[1, 0], true]);
    toFight(match);
    // Level on life as the clock runs out: both take the draw.
    match.ticks = 5990;
    play(() => match.winner !== null);
    expect(match.winner).toBe('draw');
    play(() => match.round === 3);
    // A draw counts for both sides.
    expect([match.wins, results.has('draw')]).toEqual([[2, 1], true]);
    toFight(match);
    ko(0);
    play(() => match.round === 4);
    toFight(match);
    ko(1);
    play(() => match.resultReady);
    expect([match.wins, match.matchWinner]).toEqual([[3, 2], 'player']);
  });

  it('takes the result when the clock runs out mid-move', () => {
    const { match, one, two } = fight(['fivetimes', 'fivetimes'], 400);
    match.mode = 'cpu';
    match.ticks = 5990;
    one.hp = 500;
    two.hp = 400;
    match.step({ kick: true }, { axe: true });
    for (let t = 0; t < 1000 && !match.resultReady; t++) {
      match.step({}, {});
      ownPose(one);
      ownPose(two);
    }
    expect([match.winner, match.resultReady]).toEqual(['player', true]);
  });

  it.each([1, 2, 3])(
    'plays a Vs. CPU round against itself as the CPU (seed %i), in its own drawings',
    (seed) => {
      const match = new Match('cpu', false, seed, ['fivetimes', 'fivetimes']);
      const played = new Set<unknown>();
      for (let t = 0; t < 9000 && !match.resultReady; t++) {
        match.step({});
        for (const f of match.fighters) ownPose(f);
        const cpu = match.fighters[1];
        played.add(playing(cpu));
        // Its frames are of the moves it plays, whatever hits it.
        if (cpu.action === 'script')
          animationFrame(cpu.branch!, cpu.age, cpu.who);
      }
      expect(match.resultReady).toBe(true);
      expect(match.winner).toBe('opponent');
      expect(played.size).toBeGreaterThan(5);
    },
  );
});
