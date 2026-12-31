// 5-TIMES (HPA-1080): 3-TIMES's commander form, its donor's fighter with its own
// numbers, faster legs and SHIN-Z's cancels (art/fivetimes/game/spec.json).
import { describe, expect, it } from 'vitest';
import { animationFrame, script } from './animations';
import { brChaosBattle } from './br-chaos';
import { CHARACTERS, desperationOf, lifeOf } from './characters';
import { commanderCard } from './commanderCutIn';
import { fighterPose } from './matchActors';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import { CharacterSelect, ROSTER } from './select';
import { scenarioOf } from './story';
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
  it('has 400 life, desperate at 120, five stocks, 30% chip and a 60% desperation cut', () => {
    expect([lifeOf('fivetimes'), desperationOf('fivetimes')]).toEqual([
      400, 120,
    ]);
    expect(CHARACTERS.fivetimes).toMatchObject({
      stocks: 5,
      chip: 30,
      scale: 40,
    });
    // FIRE chips per blade, rounded down. 5-TIMES throws five, 3-TIMES one.
    for (const [who, chip] of [
      ['fivetimes', 5 * 6],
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
    'reaches FIGHT at 400 life %s, picked on the select screen, with no stock as anyone',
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

  it('assembles both Commanders in a VS mirror and clears the cut-in before FIGHT', () => {
    const match = picked(['fivetimes', 'fivetimes']);
    const at = (tick: number) => {
      while (match.roundTicks < tick) match.step();
    };
    at(70);
    const cards = match.effects.map(commanderCard).filter(Boolean);
    expect(cards.filter((c) => c !== 'layer').sort()).toEqual([
      'left',
      'right',
    ]);
    expect(cards.filter((c) => c === 'layer')).toHaveLength(4);
    for (const [age, image] of [
      [46, 162],
      [74, 155],
      [78, 20006],
      [95, 20003],
      [102, 122],
      [129, 20006],
      [196, 20006],
    ]) {
      at(101 + age);
      for (const fighter of match.fighters) {
        expect(fighter.branch).toBe(18130);
        expect(fighterPose(fighter).image).toBe(image);
      }
    }
    at(351);
    expect(match.effects.some(commanderCard)).toBe(false);
    expect(match.fighters.map((f) => f.action)).toEqual(['idle', 'idle']);
  });

  it('drops into a CPU match before charging finishes, without moving the camera target', () => {
    const match = new Match('cpu', true, 0, ['ryuko', 'fivetimes']);
    const boss = match.fighters[1];
    for (let tick = 0; tick < 259; tick++) {
      match.step();
      if (tick < 51) expect(fighterPose(boss).image).toBe(0);
      if (tick === 87) {
        expect(boss.branch).toBe(18130);
        expect(fighterPose(boss)).toMatchObject({ image: 20006, dy: -128 });
        expect(boss.y).toBe(0);
      }
      if (tick === 111)
        expect(fighterPose(boss)).toMatchObject({ image: 122, dy: 7 });
    }
    match.step();
    expect(boss.action).toBe('idle');
    expect(boss.stock).toBe(4);
  });

  it.each([
    ['saiba', 'fivetimes', 54, '87+4'],
    ['fivetimes', 'saiba', '86+4', 55],
    ['fivetimes', 'delta', '86+4', 55],
    ['fivetimes', 'zenka', '86+4', 72],
    ['fivetimes', 'alpha', '86+4', 77],
    ['fivetimes', 'shinz', '86+4', 62],
    ['fivetimes', 'dora', '86+4', null],
  ] as const)(
    'lands facing the rival in the %s vs %s Story duel',
    (who, rival, left, right) => {
      const duel = scenarioOf(who).find(
        (step) =>
          step.type === 1 && step.slots[0]?.player === ROSTER.indexOf(rival),
      );
      if (duel?.type !== 1) throw new Error('expected a duel');
      // The menu leaves a nonzero mode in global 3. This plays the
      // behind-panel movement that a direct Story constructor skips.
      const globals = Object.assign(Array<number>(64).fill(0), { 3: 40 });
      const match = Match.story(who, duel, 3, undefined, globals);
      const [one, two] = match.fighters;
      const boss = one.who === 'fivetimes' ? one : two;
      while (match.roundTicks < 70) match.step();
      expect(match.effects).toContainEqual(
        expect.objectContaining({ owner: 0, clip: left }),
      );
      // DoraEmon has no portrait card.
      if (right !== null)
        expect(match.effects).toContainEqual(
          expect.objectContaining({ owner: 1, clip: right }),
        );
      while (match.roundTicks < 238) match.step();
      expect(fighterPose(boss).image).toBe(20006);
      expect(one.x).toBeLessThan(two.x);
      expect([one.facing, two.facing]).toEqual([1, -1]);
      if (rival === 'dora') {
        while (!match.roundActive && match.roundTicks < 650) match.step();
        expect(two.stock).toBe(4);
      }
    },
  );

  it('gives a B.R. reinforcement the stage entrance without a card or a guest', () => {
    const battle = structuredClone(brChaosBattle('ryuko', 7));
    battle.slots[1]!.player = ROSTER.indexOf('fivetimes');
    const globals = Object.assign(Array<number>(64).fill(0), {
      1: 100,
      2: 100,
      3: 10,
      4: 50,
      10: 10000,
    });
    const match = Match.story('ryuko', battle, 0, undefined, globals, true);
    const [, first, boss] = match.fighters;
    for (let tick = 0; tick < 20; tick++) match.step();
    expect(boss.present).toBe(false);
    first.hp = 1;
    const poses = new Set<number>();
    for (let tick = 0; tick < 380; tick++) {
      match.step();
      expect(match.effects.some(commanderCard)).toBe(false);
      if (!boss.present || !boss.opening) continue;
      if (boss.branch !== 18130) expect(fighterPose(boss).image).toBe(0);
      else poses.add(fighterPose(boss).image);
    }
    for (const image of [162, 122, 20006]) expect(poses.has(image)).toBe(true);
    expect(poses.has(20000)).toBe(false); // The signal to his copies is for attacks.
    expect(boss.action).toBe('idle');
  });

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
        [{ musashi: true }, 18080], // PIN 5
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
          if (f.action === 'win') {
            // Win 94 can roll into another branch or play voice 23
            // on its default timeline without setting a branch.
            if (
              String(f.branch).startsWith('94+') ||
              match.sounds.some(
                (s) => s.owner === 0 && s.index === 23 && s.voice,
              )
            )
              results.add('win 94');
          } else if (f.action === 'draw') results.add('draw');
        }
      }
      expect(over()).toBe(true);
    };
    toFight(match);
    // A KO mid-move, his grenade in the air.
    match.step({ kick: true });
    for (let t = 0; t < 15; t++) match.step({}, {});
    expect(objects(match, 212, 0)).toHaveLength(1);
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
    two.hp = one.hp - 100;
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
