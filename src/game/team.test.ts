import { describe, expect, it } from 'vitest';
import { DEFAULT_CHEATS } from './cheats';
import { DRESS_TICK, letteringSounds } from './hud';
import { CPU_TABLES } from './cpu';
import { desperationOf, lifeOf, stocksOf } from './characters';
import type { Who } from './characters';
import { addPower } from './matchActors';
import { firstStrike } from './matchReactions';
import { LIFE } from './matchWorld';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import type { CpuVM } from './cpu';
import { BOSSES, ROSTER } from './select';
import { scenarioOf, Story } from './story';
import { enter, playing, RYUKO, strike } from './testing';
import type { Battle, Slot } from './story';
import { bossBrAnotherStory, brAnotherStages } from './br-another';
import type { Boss } from './br-another';

// A third player borrowed from another match: a story battle seats up to
// eight.
function trio() {
  const match = new Match();
  match.fighters.push(new Match().fighters[1]);
  match.cpus.push(null);
  match.clearInput();
  return match;
}

describe('more than two players', () => {
  it('targets and faces the nearest player it fights (0x40e5c0)', () => {
    const match = trio();
    const [f, a, b] = match.fighters;
    [f.x, a.x, b.x] = [600, 900, 450];
    match.step();
    expect(f.target).toBe(b);
    expect(f).toMatchObject({ action: 'turn', facing: -1 });
    // One it doesn't fight (+0xdfb7) or that is KO'd is passed over.
    f.enemies = ~(1 << 2);
    match.step();
    expect(f.target).toBe(a);
    f.enemies = -1;
    b.hp = 0;
    match.step();
    expect(f.target).toBe(a);
    a.hp = 0;
    match.step();
    expect(f.target).toBeNull();
  });

  it('strikes every player it fights that its box reaches, and no ally', () => {
    for (const ally of [false, true]) {
      const match = trio();
      const [f, a, b] = match.fighters;
      [a.x, b.x] = [f.x + 120, f.x + 120];
      if (ally) f.enemies = ~(1 << 2);
      match.step({ punch: true });
      while (f.action === 'script' && a.hp === LIFE) match.step();
      expect(a.hp).toBeLessThan(LIFE);
      expect(b.hp < LIFE).toBe(!ally);
    }
  });

  it("stops every other player, not just the striker, with a reaction's other stop", () => {
    const match = trio();
    const [f, a, b] = match.fighters;
    [a.x, b.x] = [f.x + 120, 1400];
    match.step({ punch: true });
    while (a.hp === LIFE) match.step();
    match.step();
    // Op 0x1a's r[2] (0x4136ae) reaches the striker and the bystander alike;
    // the bystander, stepping after the victim, counts it down at once.
    expect(a.hitStop).toBeGreaterThan(0);
    expect(f.hitStop).toBeGreaterThan(1);
    expect(b.hitStop).toBe(f.hitStop - 1);
  });
});

// Ryuko's first battle: ZAKU and PAC-HELO at CPU level 0, each pair of
// reinforcements entering as the one they watch falls.
const FIRST = scenarioOf('ryuko')[0] as Battle;
const slot = (fields: Partial<Slot> = {}): Slot => ({
  ...FIRST.slots[0]!,
  ...fields,
});
const battle = (fields: Partial<Battle> = {}): Battle => ({
  ...FIRST,
  slots: [slot(), null, null, null, null, null, null],
  ...fields,
});
const knockOut = (match: Match, f: Fighter, by: Fighter) => {
  f.hp = 0;
  f.caught = by;
  (
    match as unknown as { knockOut(f: Fighter, wasOut: boolean): void }
  ).knockOut(f, false);
};
// Play to the fight, whose phase 1 the players read from the tick after
// SHOW TIME's.
const fight = (match: Match) => {
  while (match.roundTicks <= match.fightTick) match.step();
};

describe('story battles', () => {
  it('seats the 1P and each slot at their x, the slots facing it', () => {
    const match = Match.story('ryuko', FIRST);
    expect(match.stage).toBe('court');
    expect(
      match.fighters.map(({ who, x, facing, present }) => [
        who,
        x / 1.5,
        facing,
        present,
      ]),
    ).toEqual([
      ['ryuko', 540, 1, true],
      ['zaku', 450, -1, true],
      ['pachelo', 830, -1, true],
      ['zaku', 450, -1, false],
      ['pachelo', 830, -1, false],
      ['zaku', 450, -1, false],
      ['pachelo', 830, -1, false],
    ]);
    // No ROUND n or FIGHT, so phase 1 follows KGT 13 by two ticks, with no
    // timer; set-up centres the camera on every seat (4380 / 7 − 320).
    expect(match.fightTick).toBe(DRESS_TICK + 2);
    expect(match.seconds).toBe(Infinity);
    expect(match.cameraX / 1.5).toBe(305);
  });

  it('draws a life bar only under a slot that sets bit 0, once present, while it has life (0x404e2d)', () => {
    const match = Match.story(
      'ryuko',
      battle({
        slots: [
          slot({ flags: 0x201 }),
          slot(),
          slot({ flags: 0x205 }),
          null,
          null,
          null,
          null,
        ],
      }),
    );
    const [, ally, , waiting] = match.fighters;
    expect(waiting.present).toBe(false);
    expect(match.lifeBars).toEqual([ally]);
    ally.hp = 0;
    expect(match.lifeBars).toEqual([]);
  });

  it('brings in a waiting slot once its watched seat falls below its mark', () => {
    const match = Match.story('ryuko', FIRST);
    fight(match);
    const [ryuko, , pachelo, three, four, five] = match.fighters;
    pachelo.hp = 0;
    match.step();
    // Seats 3 and 4 watch seat 2 (life below 1).
    expect([three.present, four.present, five.present]).toEqual([
      true,
      true,
      false,
    ]);
    // Its retried set-up enters 開始時 at its step, which plays the next.
    expect(three).toMatchObject({ action: 'script', age: -1, shown: false });
    match.step();
    expect(three).toMatchObject({ age: 0, shown: true });
    // A KO'd player is no target; the 1P takes the nearest who entered.
    expect(ryuko.target).toBe(match.fighters[1]);
  });

  it('gives each player as it enters the first palette no seat holds, those earlier battles seated too (0x412056)', () => {
    // The 1P chose with K, palette 0; the select screen left no other.
    const held = [0, -1, -1, -1, -1, -1, -1, -1];
    const match = Match.story('ryuko', FIRST, 0, held);
    // Seats 1 and 2 enter as the round sets up; 3–6 wait with none.
    expect(match.palettes).toEqual([0, 1, 2, 0, 0, 0, 0]);
    fight(match);
    match.fighters[2].hp = 0;
    match.step();
    // Seats 3 and 4, watching seat 2, enter as it falls.
    expect(match.palettes).toEqual([0, 1, 2, 3, 4, 0, 0]);
    // The seats keep theirs into the next battle, where seat 7 enters with
    // none and passes over all five.
    const next = Match.story(
      'ryuko',
      battle({ slots: [null, null, null, null, null, null, slot()] }),
      0,
      held,
    );
    expect(next.palettes).toEqual([0, 5]);
    expect(held).toEqual([0, 1, 2, 3, 4, -1, -1, 5]);
  });

  it('seats ten players on the scene’s eight-entry palette array, a repeat once the eight run out (authored)', () => {
    const held = [0, -1, -1, -1, -1, -1, -1, -1];
    const match = Match.story(
      'ryuko',
      battle({ slots: Array.from({ length: 9 }, () => slot()) }),
      0,
      held,
    );
    expect(match.held).toBe(held);
    expect(match.palettes).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0, 0]);
    for (const palette of match.palettes) {
      expect(Number.isInteger(palette)).toBe(true);
      expect(palette).toBeGreaterThanOrEqual(0);
      expect(palette).toBeLessThanOrEqual(7);
    }
    expect(held).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0, 0]);
    const next = Match.story(
      'ryuko',
      battle({
        slots: [slot(), null, null, null, slot(), null, null, slot(), slot()],
      }),
      0,
      held,
    );
    // Seat 8's ZAKU moves off the palette seat 9's copy already holds.
    expect(next.palettes).toEqual([0, 1, 5, 2, 0]);
    expect(held).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 2, 0]);
  });

  it('pads held to battles with more than nine seats so waiting seats never read NaN', () => {
    const held = [0, -1, -1, -1, -1, -1, -1, -1];
    const match = Match.story(
      'ryuko',
      battle({
        slots: Array.from({ length: 11 }, (_, i) =>
          i < 9 ? slot() : slot({ flags: 4, watch: i, below: 150 }),
        ),
      }),
      0,
      held,
    );
    expect(held).toHaveLength(12);
    expect(match.palettes).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0, 0, 0, 0]);
    for (const palette of match.palettes)
      expect(Number.isNaN(palette)).toBe(false);
  });

  it.each([
    ['dora', 5, 0],
    ['dora', 5, 10],
    ['ryuko', 0, 0],
    ['shinz', 5, 0],
    ['masa', 0, 0],
    ['yinan', 0, 0],
  ] as const)(
    'keeps %s step %i running past 100 points (global 10: %i)',
    (who, step, global10) => {
      const globals = Object.assign(Array<number>(64).fill(0), {
        10: global10,
      });
      const match = Match.story(
        who,
        scenarioOf(who)[step] as Battle,
        0,
        undefined,
        globals,
      );
      fight(match);
      const [one, early] = match.fighters;
      knockOut(match, early, one);
      // Later hits on an already KO'd fighter can award these points again.
      one.points = 100;
      for (let t = 0; t < 3; t++) match.step();
      expect(match.winner).toBeNull();
      expect(match.matchOver).toBe(false);
      expect(
        match.fighters.some((f, i) => one.enemies & (1 << i) && f.hp > 0),
      ).toBe(true);
      expect(match.fighters.some((f) => !f.present && f.hp > 0)).toBe(true);
    },
  );

  it('wins a brawl only after the final enemy falls, regardless of points or a living ally', () => {
    const match = Match.story(
      'ryuko',
      battle({
        slots: [
          slot({ points: 0 }),
          slot({ flags: 0x201, points: 0 }),
          slot({ points: 0 }),
        ],
      }),
    );
    fight(match);
    const [one, early, ally, last] = match.fighters;
    knockOut(match, early, one);
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBeNull();
    knockOut(match, last, one);
    for (let t = 0; t < 3; t++) match.step();
    expect(one.points).toBe(0);
    expect(ally.hp).toBeGreaterThan(0);
    expect(match).toMatchObject({ winner: 'player', wins: [1, 0], lost: 0 });
    expect(match.matchOver).toBe(true);
  });

  it('waits for a delayed enemy after the active enemy is defeated', () => {
    const match = Match.story(
      'ryuko',
      battle({ slots: [slot({ points: 100 }), slot({ flags: 2, delay: 10 })] }),
    );
    fight(match);
    const [one, early, delayed] = match.fighters;
    expect(delayed.shown).toBe(false);
    knockOut(match, early, one);
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBeNull();
    expect(delayed.shown).toBe(false);
    while (!delayed.shown) match.step();
    knockOut(match, delayed, one);
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBe('player');
  });

  it('finishes Doraemon’s brawl after all six enemy waves, leaving the ally alive', () => {
    const match = Match.story('dora', scenarioOf('dora')[5] as Battle);
    fight(match);
    const [one] = match.fighters;
    const enemies = match.fighters.filter((_, i) => one.enemies & (1 << i));
    expect(enemies).toHaveLength(6);
    for (const [i, enemy] of enemies.entries()) {
      expect(enemy.present).toBe(true);
      knockOut(match, enemy, one);
      for (let t = 0; t < 3; t++) match.step();
      expect(match.winner).toBe(i === 5 ? 'player' : null);
    }
    expect(match.fighters[7].hp).toBeGreaterThan(0);
  });

  it('keeps the point-based objective in a duel', () => {
    const match = Match.story('ryuko', battle());
    fight(match);
    match.fighters[0].points = 100;
    for (let t = 0; t < 3; t++) match.step();
    expect(match).toMatchObject({ winner: 'player', wins: [1, 0] });
    expect(match.fighters[1].hp).toBeGreaterThan(0);
  });

  it('loses a brawl when the player falls even if nobody scores points', () => {
    const match = Match.story('ryuko', FIRST);
    fight(match);
    const [ryuko, zaku] = match.fighters;
    knockOut(match, ryuko, zaku);
    for (let t = 0; t < 3; t++) match.step();
    expect(match).toMatchObject({ winner: 'opponent', wins: [0, 1], lost: 1 });
  });

  it('draws a brawl when the player and every enemy fall together', () => {
    const match = Match.story(
      'ryuko',
      battle({
        koPoints: 0,
        slots: [slot({ points: 0 }), slot({ points: 0 })],
      }),
    );
    fight(match);
    const [one, a, b] = match.fighters;
    knockOut(match, a, one);
    knockOut(match, b, one);
    knockOut(match, one, a);
    for (let t = 0; t < 3; t++) match.step();
    expect(match).toMatchObject({ winner: 'draw', wins: [1, 1], lost: 1 });
  });

  it('ends a brawl once every hostile has fallen, a revived one still counting', () => {
    const match = Match.story(
      'ryuko',
      battle({
        koPoints: 0,
        slots: [slot({ points: 0 }), slot({ points: 0 })],
      }),
    );
    fight(match);
    const [one, a, b] = match.fighters;
    knockOut(match, a, one);
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBeNull();
    // ZAKU and PAC-HELO rise about 5 s after a KO: it stands again, and
    // the brawl still ends once the last hostile falls.
    a.hp = 400;
    knockOut(match, b, one);
    for (let t = 0; t < 3; t++) match.step();
    expect(match).toMatchObject({ winner: 'player', wins: [1, 0] });
    expect(a.hp).toBe(400);
  });

  it('wins a timed brawl whose last enemy fell on the final tick, not the time-up’s points', () => {
    const match = Match.story(
      'ryuko',
      battle({
        time: 1,
        timeUp: 100,
        slots: [slot({ timeUp: 100 }), slot({ timeUp: 100 })],
      }),
    );
    fight(match);
    const [one, a, b] = match.fighters;
    one.hp = 1;
    knockOut(match, a, one);
    for (let t = 0; t < 3; t++) match.step();
    // A risen hostile at time-up would score its slot's points; the last
    // one falling as the clock runs out still wins the wipe-out.
    a.hp = 400;
    while (match.ticks < 99) match.step();
    knockOut(match, b, one);
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBe('player');
  });

  it('still resolves a timed brawl at time-up with surviving enemies', () => {
    const match = Match.story(
      'ryuko',
      battle({
        time: 1,
        timeUp: 100,
        slots: [slot({ timeUp: 100 }), slot({ timeUp: 100 })],
      }),
    );
    fight(match);
    match.fighters[0].hp = 1;
    while (!match.winner) match.step();
    expect(match.winner).toBe('opponent');
    expect(match.fighters.slice(1).every((f) => f.hp > 0)).toBe(true);
  });

  it('scores a time-up by life per mille', () => {
    // Seat 1 takes 100 for more life than the 1P; the 1P each slot's +0x14
    // for more than its player.
    const match = Match.story(
      'ryuko',
      battle({ time: 1, timeUp: 100, slots: [slot({ timeUp: 100 }), null] }),
    );
    fight(match);
    const [ryuko, zaku] = match.fighters;
    ryuko.hp = 255;
    zaku.hp = 101;
    while (!match.winner) match.step();
    expect([ryuko.points, zaku.points]).toEqual([0, 100]);
    expect(match).toMatchObject({ winner: 'opponent', lost: 1 });
    // The 1P lost at a time-up: it takes the draw, the slot the win.
    while (ryuko.action !== 'draw') match.step();
    expect(zaku.action).toBe('win');
  });

  it('holds a slot that enters after its seconds unseen and untargeted', () => {
    const match = Match.story(
      'ryuko',
      battle({ slots: [slot({ flags: 2, delay: 1 }), null] }),
    );
    const [ryuko, zaku] = match.fighters;
    expect(zaku).toMatchObject({ present: true, shown: false, hitStop: 100 });
    for (let t = 0; t < 100; t++) match.step();
    expect(zaku.shown).toBe(false);
    expect(ryuko.target).toBeNull();
    match.step();
    expect(zaku.shown).toBe(true);
    match.step();
    expect(ryuko.target).toBe(zaku);
  });

  it("holds no waiting slot with KO Normal's stop, so it enters unheld", () => {
    const match = Match.story('ryuko', FIRST);
    fight(match);
    const [ryuko, zaku, , three] = match.fighters;
    knockOut(match, ryuko, zaku);
    for (let t = 0; t < 100 && zaku.hitStop < 20; t++) match.step();
    // PC 611's 40 for the others (op 0x1a, 0x4136ae) reaches only seats
    // whose set-up ran (+0x2238, 0x411fb0); the story step clears it
    // (0x4069eb).
    expect(zaku.hitStop).toBeGreaterThan(20);
    expect(three).toMatchObject({ present: false, hitStop: 0 });
  });

  it("gives a slot's KO bonus to the 1P (bit 7) or the striker (bit 8)", () => {
    for (const flags of [0x80, 0x100]) {
      const match = Match.story(
        'ryuko',
        battle({
          slots: [slot({ flags, life: 50, power: 10 }), slot(), null],
        }),
      );
      fight(match);
      const [ryuko, zaku, other] = match.fighters;
      ryuko.hp = other.hp = 100;
      ryuko.stock = other.stock = 0;
      knockOut(match, zaku, other);
      const gainer = flags === 0x80 ? ryuko : other;
      expect(gainer).toMatchObject({ hp: 150, power: 10 });
    }
  });

  it('credits a delayed KO to 5-TIMES even after another fighter hits the victim', () => {
    const match = Match.story(
      'fivetimes',
      battle({
        slots: [
          slot({
            player: ROSTER.indexOf('ryuko'),
            flags: 0x100,
            life: 50,
            power: 10,
            scorer: 0,
            points: 100,
          }),
          slot(),
          null,
        ],
      }),
    );
    fight(match);
    const [one, victim, other] = match.fighters;
    [one.x, victim.x, other.x] = [600, 760, 1300];
    match.step({ iori: true }, {});
    for (let t = 0; t < 45 && !one.hits; t++) match.step({}, {});
    expect(one.hits).toBe(1);
    match.step({}, {});
    // An intervening contact leaves the victim at 1 HP and changes caught.
    victim.caught = other;
    victim.hitStop = 16;
    victim.hp = 1;
    one.hp = other.hp = 100;
    one.power = other.power = one.stock = other.stock = 0;
    match.step({}, {});
    match.step({}, {});
    expect([one.hits, victim.hp, victim.hitStop]).toEqual([2, 0, 0]);
    expect(one).toMatchObject({ points: 100, hp: 150, power: 10 });
    expect(other).toMatchObject({ points: 0, hp: 100, power: 0 });
  });

  it("scales the slot's KO bonus with the taker's effective maximum (HPA-767)", () => {
    // The bonus is the fallen slot's `life` (30–100 in the shipped stories),
    // a transfer like any scripted gain: it reads as its share of the
    // taker's bar — 50 of 510 at ×5 reads 250 of 2550 — and stays native
    // without cheats.
    const bonus = (playerHpMultiplier: number) => {
      const match = Match.story(
        'ryuko',
        battle({
          slots: [slot({ flags: 0x80, life: 50, power: 10 }), slot(), null],
        }),
      );
      match.useCheats({
        ...DEFAULT_CHEATS,
        enabled: true,
        playerHpMultiplier,
      });
      fight(match);
      const [ryuko, zaku] = match.fighters;
      ryuko.hp = 100;
      ryuko.stock = 0;
      knockOut(match, zaku, ryuko);
      return ryuko.hp;
    };
    expect(bonus(5)).toBe(350);
    expect(bonus(4)).toBe(300);
  });

  it("pays a KO again for each hit that takes life from a KO'd player, but not for one without damage (0x40f747)", () => {
    for (const damage of [10, 0]) {
      const match = Match.story(
        'ryuko',
        battle({ slots: [slot({ flags: 0x80, life: 50, power: 10 }), null] }),
      );
      fight(match);
      const [ryuko, zaku] = match.fighters;
      zaku.x = ryuko.x + 120 * ryuko.facing;
      ryuko.hp = 100;
      ryuko.stock = 0;
      zaku.hp = 0;
      // At punch's first box, which the next step's hit test reads.
      const { from } = firstStrike('ryuko', RYUKO.punch, 'ryuko');
      enter(match, ryuko, RYUKO.punch, from);
      ryuko.box = { ...ryuko.box!, damage };
      match.step();
      expect(ryuko.connected).toBe(true);
      expect(ryuko).toMatchObject(
        damage ? { hp: 150, power: 10 } : { hp: 100, power: 0 },
      );
      expect(zaku.pending).toMatchObject({
        action: damage ? 'down' : 'hit',
      });
    }
  });

  it("shows the only other player with life on the HUD's 2P side (0x40a36e)", () => {
    const match = Match.story(
      'ryuko',
      battle({ slots: [slot(), slot(), null] }),
    );
    const [, first, second] = match.fighters;
    match.step();
    expect(match.rival).toBeNull();
    first.hp = 0;
    match.step();
    expect(match.rival).toBe(second);
    // Vs. shows player 2.
    const vs = new Match();
    expect(vs.rival).toBe(vs.fighters[1]);
  });

  it("shows the player whose box the 1P's met, before any hit (0x40ed54)", () => {
    const match = Match.story(
      'ryuko',
      battle({ slots: [slot(), slot(), null] }),
    );
    fight(match);
    const [ryuko, first, second] = match.fighters;
    expect(match.rival).toBeNull();
    // Facing each other, both boxes sit 45 pixels in front: in one place.
    const box = { x: 30, y: -100, w: 40, h: 40, damage: 0, kind: 1 };
    second.x = ryuko.x + 90 * ryuko.facing;
    second.facing = -ryuko.facing as -1 | 1;
    first.x = ryuko.x - 900 * ryuko.facing;
    ryuko.box = { ...box };
    second.box = { ...box };
    match.step();
    expect([ryuko.box, second.box]).toEqual([null, null]);
    expect(match.rival).toBe(second);
  });

  it('walls a story without letterings bit 2 at the stage, not the screen', () => {
    for (const letterings of [0, 4]) {
      const match = Match.story('ryuko', battle({ letterings }));
      fight(match);
      const [, zaku] = match.fighters;
      zaku.x = 1100 * 1.5;
      match.step();
      expect(match.cameraX / 1.5).toBeLessThan(500);
      expect(zaku.x / 1.5).toBe(letterings ? match.cameraX / 1.5 + 590 : 1100);
    }
  });

  // Story's select screen leaves global 3 at 10 and 10 at 10 (CHAR SELECT's
  // BackBlue), which a demo before a battle may set again (--NEXT--'s 10 at
  // 100); the title's demos leave both 0.
  const left = (globals: Record<number, number>) =>
    Object.assign(Array<number>(64).fill(0), globals);
  const SCREENS: Record<number, number>[] = [
    {},
    { 3: 10, 10: 10 },
    { 3: 10, 10: 100 },
  ];

  it("takes each 開始時's path and KGT 13's by the globals the screens left", () => {
    // Ryuko's 開始時 takes BR at global 3 = 0 (PC 286), from + 2 at 10 = 10
    // (PC 287), and otherwise its VS path; KGT 13 the logo wipe at 3 = 0
    // (PC 72), demo black at 10 = 10 (PC 71), or else the VS splash, whose
    // VS L slides in with sound 12.
    expect(
      SCREENS.map((globals) => {
        const match = Match.story('ryuko', FIRST, 0, undefined, left(globals));
        const heard: number[] = [];
        while (match.roundTicks < 200) {
          match.step();
          if (letteringSounds(match).includes(12)) heard.push(match.roundTicks);
          if (match.roundTicks === 6)
            heard.push(match.fighters[0].branch as never);
        }
        return heard;
      }),
    ).toEqual([[32], ['32+2'], ['30+9', 152]]);
  });

  it('revives ZAKU and PAC-HELO in their story rounds, whose KO downs test variable 11 (PCs 535, 545)', () => {
    // Global 4 at 70 (--NEXT Zaku Halo--) takes Round BR 2 + 4 (PC 317),
    // setting variable 11 to 2 (PC 344): KO down enters KO Down BR (62) at
    // once, which lies 10 + 500 ticks, spawns KO BR HP and stands, 10 + 4 ×
    // 41 (DEMO STAND): 684. At 1, as +BR-OP's Round BR leaves it (PC 338),
    // Round BR 2 sets 1 (PC 342), and KO down waits out its 2000-tick pose
    // into KO Down BR + 10: PAC-HELO's stands 5 + 5 + 4 × 35 (Demo stand).
    // At 0 it lies on.
    const revive = (player: number, global4: number) => {
      const match = Match.story(
        'ryuko',
        battle({
          slots: [slot({ player }), null, null, null, null, null, null],
        }),
        0,
        undefined,
        left({ 4: global4 }),
      );
      const [ryuko, f] = match.fighters;
      fight(match);
      f.hp = 1;
      f.x = ryuko.x + 90 * ryuko.facing;
      const path: unknown[] = [];
      for (let t = 0; t < 3000; t++) {
        match.step(t ? {} : { punch: true });
        if (path.at(-1) !== playing(f)) path.push(t, playing(f));
      }
      return [...path, f.hp];
    };
    expect(revive(34, 70)).toEqual([
      0,
      'turn',
      8,
      'down',
      118,
      62,
      802,
      'idle',
      200,
    ]);
    expect(revive(35, 1)).toEqual([
      0,
      'turn',
      8,
      'down',
      118,
      61,
      2128,
      '62+10',
      2278,
      'idle',
      200,
    ]);
    expect(revive(34, 0)).toEqual([0, 'turn', 8, 'down', 118, 61, 0]);
  });

  it("hides Sport Court's dancers at global 10 = 10 (PCs 36–351)", () => {
    expect(
      SCREENS.map((globals) => {
        const match = Match.story('ryuko', FIRST, 0, undefined, left(globals));
        for (let t = 0; t < 10; t++) match.step();
        return match.layers.slice(6).map(({ clip }) => `${clip}`);
      }),
    ).toEqual([
      ['7', '8+26', '9', '10', '11', '12+26', '13', '14'],
      Array(8).fill('6+4'),
      ['7', '8+26', '9', '10', '11', '12+26', '13', '14'],
    ]);
  });

  it('plays the unreachable sign battle by the usual brawl rules (HPA-765)', () => {
    // Global 10 = 10 on an all-sign battle used to exempt it from the
    // hostile-wipe rule: the mode select's scripted point objective stood
    // in. The quick selector replaced it, so a battle of that shape —
    // unreachable through the UI — ends like any brawl.
    const match = Match.story('ryuko', FIRST, 0, undefined, left({ 10: 10 }));
    fight(match);
    const [one, early] = match.fighters;
    knockOut(match, early, one);
    // 100 points alone no longer ends it while hostile seats still stand.
    one.points = 100;
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBeNull();
    for (const f of match.fighters.slice(1)) knockOut(match, f, one);
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBe('player');
  });

  it('seats the 1P’s life under cheats in the old sign battle too (HPA-765)', () => {
    // The Chii bout kept its 1P native so striking a sign read the route
    // off raw life; unreachable now, the usual Player HP seating applies.
    const match = Match.story('ryuko', FIRST, 0, undefined, left({ 10: 10 }));
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      playerHpMultiplier: 2,
    });
    expect(match.fighters[0].maxHp).toBe(1020);
  });

  it("makes the 1P's HUD face, where SWW's sets variable 12 above global 3 = 1", () => {
    // His face helper (72 + 26) takes Team VS 1P + 2 (PC 710), which sets
    // the variable One Only tests (380).
    const sww = scenarioOf('sww').find(({ type }) => type === 1) as Battle;
    expect(
      SCREENS.map((globals) => {
        const match = Match.story('sww', sww, 0, undefined, left(globals));
        for (let t = 0; t < 3; t++) match.step();
        return match.fighters[0].variables[12];
      }),
    ).toEqual([undefined, 1, 1]);
  });

  describe('KO Down life checks (HPA-973)', () => {
    // A slot's bit-7 bonus pays its KO's life to a seat (0x40e863);
    // caught mid-air or lying in the KO down, a fighter with any life
    // again gets up at its KO down's own check. Striking the 1P and a
    // paying seat in the same hitTest makes the payer the striker's KO
    // the very tick the 1P falls: the bonus lands before the next step's
    // KO check reads the 1P at 0, so no loss is picked and its `downed`
    // mark stands for the brawl.
    const trade = (who: Who, br = false) => {
      const match = Match.story(
        who,
        battle({
          slots: [slot({ enemies: 5 }), slot({ flags: 0x80, life: 50 }), null],
        }),
        0,
        undefined,
        undefined,
        br,
      );
      fight(match);
      const [one, striker, paying] = match.fighters;
      one.hp = paying.hp = 1;
      // ZAKU's 186 sweep meets both at its first box (t = 23), which its
      // facing +1 spans about 90–255 arena px out; felling the paying
      // seat pays its slot's bonus to the 1P the same tick.
      striker.facing = 1;
      paying.x = striker.x + 150;
      one.x = striker.x + 230;
      strike(match, striker, 186);
      match.step();
      return { match, one, striker, paying };
    };
    const path = (match: Match, f: Fighter) => {
      const seen: [number, Fighter['action']][] = [];
      for (let t = 0; t < 400 && f.action !== 'idle'; t++) {
        match.step();
        expect(match.winner).toBeNull();
        if (seen.at(-1)?.[1] !== f.action) seen.push([t, f.action]);
      }
      return seen;
    };

    it('restores a 1P KO’d the tick a slot’s life pays, getting up at its KO down’s own check', () => {
      const { match, one, paying } = trade('ryuko');
      expect(one).toMatchObject({ hp: 50, downed: true });
      expect(paying).toMatchObject({ hp: 0, downed: true });
      expect(match.winner).toBeNull();
      const seen = path(match, one);
      expect(seen).toEqual([
        [0, 'down'],
        [expect.any(Number), 'koLand'],
        [expect.any(Number), 'getUp'],
        [expect.any(Number), 'idle'],
      ]);
      // Action 62's op 0x11 (HP ≥ 1) at its own tick 60, its get-up the
      // target — the op 0x1f of global 15 passed (PC 645).
      expect(seen[2][0] - seen[1][0]).toBe(60);
      expect(one.downed).toBe(true);
      // The seat it felled at 0 life never rose.
      expect(paying.action).not.toBe('getUp');
    });

    it('gets DoraEmon up at his KO down’s first check (76: t = 61, before t = 62)', () => {
      const { match, one } = trade('dora');
      const seen = path(match, one);
      expect(seen).toEqual([
        [0, 'down'],
        [expect.any(Number), 'koLand'],
        [expect.any(Number), 'getUp'],
        [expect.any(Number), 'idle'],
      ]);
      expect(seen[2][0] - seen[1][0]).toBe(61);
    });

    it('checks TRAINING’s at the landing itself: its t = 0 target is the knockdown (113)', () => {
      const { match, one } = trade('training');
      const seen = path(match, one);
      expect(seen).toEqual([
        [0, 'down'],
        [expect.any(Number), 'knockdown'],
        [expect.any(Number), 'getUp'],
        [expect.any(Number), 'idle'],
      ]);
    });

    it('enters ZIRO’s get-up through his rolled KO down’s life branch (70)', () => {
      const { match, one } = trade('ziro');
      const seen = path(match, one);
      expect(seen).toEqual([
        [0, 'down'],
        [expect.any(Number), 'koLand'],
        [expect.any(Number), 'getUp'],
        [expect.any(Number), 'idle'],
      ]);
      expect(seen[2][0] - seen[1][0]).toBe(60);
    });

    it('pays no same-tick bonus to a downed 1P on a B.R. route (HPA-1251)', () => {
      // HPA-1251: the guarded gain does nothing for a downed 1P, so the
      // paying seat's slot award no longer lands here — the HPA-973 !br
      // wake gate itself stays, covered by the state-set koLand rows in
      // match.test.ts and this suite's other B.R. rows.
      const { match, one } = trade('ryuko', true);
      expect(one).toMatchObject({ hp: 0, downed: true });
      for (let t = 0; t < 200; t++) {
        match.step();
        expect(one.action).not.toBe('getUp');
      }
      // Nothing restores the 1P, so the trade's KO stands as a loss.
      expect(match.winner).toBe('opponent');
      expect(one).toMatchObject({ action: 'koLand', hp: 0, downed: true });
    });

    it('lets no bonus a tick late undo a picked loss', () => {
      // run() latches `picking` on the first step it sees the 1P at 0;
      // here the payout lands after `winner` is already set — the same
      // restore inside the pick's window is TRAINING's case below, and
      // its check, the only one with no round-over test, is no hole in
      // that gate either.
      const match = Match.story(
        'ryuko',
        battle({ slots: [slot(), slot(), null] }),
      );
      fight(match);
      const [ryuko, zaku] = match.fighters;
      knockOut(match, ryuko, zaku);
      for (let t = 0; t < 3; t++) match.step();
      expect(match).toMatchObject({ winner: 'opponent', lost: 1 });
      ryuko.hp = 50;
      for (let t = 0; t < 200; t++) {
        match.step();
        expect(ryuko.action).not.toBe('getUp');
      }
      expect(ryuko).toMatchObject({ downed: true });
    });

    // TRAINING's check sits at the landing tick itself and has no
    // round-over test of its own, so each authored blocker is tried
    // alone at the moment its get-up is due — the control first proving
    // the same fall does recover when the round is still open.
    const falling = (br = false) => {
      const match = Match.story(
        'training',
        battle({ slots: [slot({ enemies: 0 }), null] }),
        0,
        undefined,
        undefined,
        br,
      );
      fight(match);
      return { match, one: match.fighters[0] };
    };

    it('gets TRAINING up at its landing check while the round is still open', () => {
      const { match, one } = falling();
      match.fighters[1].x = 1200;
      one.facing = 1;
      const startX = one.x;
      Object.assign(one, { hp: 50, action: 'down', y: 0, vy: 1 });
      match.step();
      expect(one.action).toBe('knockdown');
      // Tick 0 of knockdown 113 slides on the landing tick too, for 10 ticks
      // total — matching a normal launch landing's slide distance.
      const tickSlide = (655 / 65536) * 1.5 * 200;
      expect(one.x).toBeCloseTo(startX - tickSlide, 3);
      for (let t = 1; t < 15 && one.action === 'knockdown'; t++) match.step();
      expect(one.x).toBeCloseTo(startX - 10 * tickSlide, 3);
    });

    it('leaves TRAINING down landing on the pick itself, the latch a late bonus cannot undo', () => {
      const { match, one } = falling();
      // KO'd and still falling when the fight state reads it at 0: the
      // pick latches at that step's end, so the landing step is the
      // real picking window — winner and global 15 not yet set.
      Object.assign(one, {
        hp: 0,
        downed: true,
        action: 'down',
        age: 15,
        y: -1,
        vy: 1,
      });
      match.step();
      expect(
        (match as unknown as { picking: { winner: unknown } | null }).picking,
      ).toEqual({ winner: null });
      // The bonus a tick late pays before the landing's check.
      one.hp = 50;
      match.step();
      expect(one.action).toBe('koLand');
    });

    it.each(['winner', 'global 15', 'B.R.'] as const)(
      'leaves TRAINING down landing under %s alone',
      (blocker) => {
        const { match, one } = falling(blocker === 'B.R.');
        if (blocker === 'winner') match.winner = 'opponent';
        if (blocker === 'global 15') match.globals[15] = 100;
        Object.assign(one, { hp: 50, action: 'down', y: 0, vy: 1 });
        match.step();
        expect(one.action).toBe('koLand');
      },
    );

    it('gets ZIRO up through his rolled down’s life record while the round is open', () => {
      const match = Match.story(
        'ziro',
        battle({ slots: [slot({ enemies: 0 }), null] }),
      );
      fight(match);
      const [one] = match.fighters;
      Object.assign(one, {
        hp: 50,
        action: 'koLand',
        branch: 70,
        age: 59,
      });
      match.step();
      expect(one.action).toBe('getUp');
    });

    it.each(['picking', 'winner', 'global 15', 'B.R.'] as const)(
      'keeps ZIRO lying at his rolled down’s life record under %s alone',
      (blocker) => {
        const match = Match.story(
          'ziro',
          battle({ slots: [slot({ enemies: 0 }), null] }),
          0,
          undefined,
          undefined,
          blocker === 'B.R.',
        );
        fight(match);
        const [one] = match.fighters;
        if (blocker === 'picking')
          (match as unknown as { picking: { winner: null } }).picking = {
            winner: null,
          };
        if (blocker === 'winner') match.winner = 'opponent';
        if (blocker === 'global 15') match.globals[15] = 100;
        Object.assign(one, {
          hp: 50,
          action: 'koLand',
          branch: 70,
          age: 59,
        });
        match.step();
        expect(one.action).toBe('koLand');
      },
    );

    // ZAKU's and PAC-HELO's downs test variable 11, not life (KO_SCRIPTS):
    // the paid 1P's restored HP finds no life event, so their get-up is
    // the engine's while no variable-11 revival is armed.
    it.each(['zaku', 'pachelo'] as const)(
      'gets %s up through its scripted KO down on the same-tick bonus',
      (who) => {
        const { match, one } = trade(who);
        const seen = path(match, one);
        expect(seen).toEqual([
          [0, 'down'],
          [expect.any(Number), 'script'],
          [expect.any(Number), 'getUp'],
          [expect.any(Number), 'idle'],
        ]);
      },
    );
  });
});

describe('Vs. results', () => {
  it('compare life per mille at a time-up (0x408f68)', () => {
    const match = new Match('cpu', false, 0, ['ryuko', 'zaku']);
    const [ryuko, zaku] = match.fighters;
    // 255 of 510 is 500; 101 of 200 is 505.
    ryuko.hp = 255;
    zaku.hp = 101;
    match.ticks = 5999;
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBe('opponent');
  });

  it('picks the result from the lives the tick after the round ends, and credits it the tick after that (0x408ec7, 0x408f68, 0x409444)', () => {
    const match = new Match('cpu', false, 0, ['ryuko', 'zaku']);
    const zaku = match.fighters[1];
    match.ticks = 5999;
    match.step();
    const seconds = match.seconds;
    zaku.hp = 1;
    match.step();
    expect(match.winner).toBe(null);
    match.step();
    expect(match).toMatchObject({
      winner: 'player',
      wins: [1, 0],
      endingTicks: 0,
      seconds,
    });
  });
});

describe('VS multi (TEAM VS)', () => {
  // A round's result: player 2's member (or both) out at once.
  const finish = (match: Match, ...losers: number[]) => {
    for (const i of losers) match.fighters[i].hp = 0;
    const { round } = match;
    for (let t = 0; t < 5000 && match.round === round; t++) match.step();
  };
  const branches = (match: Match, ticks: number) => {
    const seen: Fighter['branch'][] = [];
    for (let t = 0; t < ticks; t++) {
      match.step();
      const { branch } = match.fighters[0];
      if (seen.at(-1) !== branch) seen.push(branch);
    }
    return seen;
  };

  it('moves on the member of the side that lost or drew, to its team size in wins', () => {
    const match = Match.team(
      [
        ['ryuko', 'zoma', 'kiki'],
        ['chung', 'amiro', 'anmc'],
      ],
      'court',
    );
    expect(match.rounds).toBe(3);
    expect(match.fighters.map((f) => f.who)).toEqual(['ryuko', 'chung']);
    fight(match);
    match.fighters[1].power = 37;
    match.fighters[1].stock = 2;
    finish(match, 1);
    // Amiro takes the seat at full life with its stock and power, and
    // player 2's CPU her table, rolling on.
    expect(match.members).toEqual([0, 1]);
    expect(match.fighters.map(({ who, hp }) => [who, hp])).toEqual([
      ['ryuko', LIFE],
      ['amiro', 470],
    ]);
    expect(match.fighters[1]).toMatchObject({ stock: 2 });
    expect(match.fighters[1].power).toBeGreaterThanOrEqual(37);
    expect(match.cpu.entries).toBe(CPU_TABLES.amiro);
    // A double KO is a draw: both move on.
    fight(match);
    finish(match, 0, 1);
    expect([match.wins, match.members]).toEqual([
      [2, 1],
      [1, 2],
    ]);
    expect(match.fighters.map((f) => f.who)).toEqual(['zoma', 'anmc']);
    fight(match);
    match.fighters[1].hp = 0;
    while (!match.winner) match.step();
    expect([match.matchOver, match.matchWinner]).toEqual([true, 'player']);
  });

  it("leaves global 3 at 100, so every round's 開始時 takes its TEAM VS path (PCs 5, 100)", () => {
    // VS single's round 1 enters 33 at 100 ticks; round 2 skips the VS
    // intro.
    const vs = new Match('cpu', true, 0, ['ryuko', 'ryuko'], 'court', true);
    expect(branches(vs, 400)).toEqual([30, '30+9', 33, null]);
    finish(vs, 1);
    expect(branches(vs, 400)).toEqual([30, null]);
    const team = Match.team(
      [
        ['ryuko', 'zoma', 'kiki'],
        ['ryuko', 'amiro', 'anmc'],
      ],
      'court',
    );
    expect(branches(team, 400)).toEqual([30, '30+9', 34, null]);
    // The member that won stays, marked by its Team VS 1P (below), so Team
    // VS Start jumps to Skill4 (36), past the entrance.
    finish(team, 1);
    expect(branches(team, 400)).toEqual([30, '30+9', 36, null]);
  });

  it("carries the winner's life into the next round in fifths, and skips its entrance (Team VS 1P/2P, Skill4)", () => {
    // Round 1's winner at this life, against a loser on that side.
    const next = (life: number, loser: number) => {
      const match = Match.team(
        [
          ['ryuko', 'zoma', 'kiki'],
          ['ryuko', 'amiro', 'anmc'],
        ],
        'court',
      );
      fight(match);
      match.fighters[1 - loser].hp = life;
      match.fighters[loser].hp = 0;
      const global = 8 + (1 - loser);
      // 1P or 2P WIN sets its side's global 1 the tick after KO's 240-tick
      // wait; the winner's Team VS 1P or 2P (44 + 4, 49 + 5) finds it and
      // writes its life's level there.
      const set: number[] = [];
      while (match.round === 1) {
        match.step();
        const value = match.globals[global] ?? 0;
        if (value !== (set.at(-2) ?? 0)) set.push(value, match.endingTicks);
      }
      expect(set.slice(0, 2)).toEqual([1, 241]);
      const winner = () => match.fighters[1 - loser];
      const lives = [];
      while (match.roundTicks < 4) {
        match.step();
        lives.push(winner().hp);
      }
      const seen = new Set<Fighter['branch']>();
      while (match.roundTicks < 101) {
        match.step();
        seen.add(winner().branch);
      }
      // Skill4 clears both globals and the mark.
      expect(seen.has(36)).toBe(true);
      expect([match.globals[8], match.globals[9]]).toEqual([0, 0]);
      expect(winner().variables[15]).toBe(0);
      // The loser's next member, Amiro or Zoma, enters at full life.
      return [lives[2], lives[3], match.fighters[loser].hp];
    };
    // Above 408 (four fifths of 510) it keeps its full life; at or below
    // 408, 306 or 204 it enters with 102, 204 or 306 less (Team VS 1P 400,
    // 300, 200: 46 + 5, 47 + 5, 48 + 4), so even 1 comes back as 204.
    expect(next(510, 1)).toEqual([LIFE, LIFE, 470]);
    expect(next(409, 1)).toEqual([LIFE, LIFE, 470]);
    expect(next(408, 1)).toEqual([LIFE, 408, 470]);
    expect(next(306, 1)).toEqual([LIFE, 306, 470]);
    expect(next(204, 1)).toEqual([LIFE, 204, 470]);
    expect(next(1, 1)).toEqual([LIFE, 204, 470]);
    expect(next(300, 0)).toEqual([LIFE, 306, 490]);
  });
});

describe('BR Another stages', () => {
  it('seats the 1P, its six enemies and its ally on eight fighters from the scene’s eight-entry held array', () => {
    for (const who of ['zmega', 'rario'] as const) {
      const held = [0, -1, -1, -1, -1, -1, -1, -1];
      const { stage2 } = brAnotherStages(who);
      const match = Match.story(who, stage2, 0, held);
      expect(match.held, who).toBe(held);
      expect(held, who).toHaveLength(8);
      expect(match.stage, who).toBe('sakuranight');
      expect(
        match.fighters.map((f) => f.who),
        who,
      ).toEqual([who, ...stage2.slots.map((s) => ROSTER[s!.player]!)]);
      expect(match.palettes, who).toEqual([0, 1, 0, 0, 0, 0, 0, 0]);
      expect(
        match.fighters.map((f) => f.present),
        who,
      ).toEqual([true, true, false, false, false, false, false, false]);
    }
  });

  it('marks every stage-2 enemy hostile to all but its pair-mate, and the ally only to them', () => {
    const mate = (k: number) => (k % 2 ? k + 1 : k - 1);
    for (const who of ['zmega', 'rario'] as const) {
      const match = Match.story(who, brAnotherStages(who).stage2);
      const all = (1 << 8) - 1;
      expect(
        match.fighters.map((f) => f.enemies),
        who,
      ).toEqual(
        match.fighters.map((_, k) =>
          k === 0 || k === 7
            ? all & ~1 & ~(1 << 7)
            : all & ~(1 << k) & ~(1 << mate(k)),
        ),
      );
      for (const [i, a] of match.fighters.entries())
        for (const [j, b] of match.fighters.entries())
          expect(Boolean(a.enemies & (1 << j)), `${who} ${i}->${j}`).toBe(
            Boolean(b.enemies & (1 << i)),
          );
    }
    const match = Match.story('gigi', brAnotherStages('gigi').stage2);
    expect(match.fighters.map((f) => f.who)).toEqual([
      'gigi',
      'masa',
      'times',
      'ogi',
      'ziro',
      'aya',
      'yinan',
      'sww',
    ]);
    const all = (1 << 8) - 1;
    expect(match.fighters.map((f) => f.enemies)).toEqual(
      match.fighters.map((_, k) =>
        k === 0 || k === 7
          ? all & ~1 & ~(1 << 7)
          : all & ~(1 << k) & ~(1 << mate(k)),
      ),
    );
    expect(match.fighters.map((f) => f.present)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it('enters each stage-2 enemy once the fighter it watches falls below its own mark', () => {
    const match = Match.story('zmega', brAnotherStages('zmega').stage2);
    fight(match);
    const [one, ...rest] = match.fighters;
    expect(one.target).toBe(rest[0]);
    expect(match.rival).toBeNull();
    for (let k = 1; k <= 5; k++) {
      const watched = rest[k - 1]!;
      const next = rest[k]!;
      expect(next.present).toBe(false);
      watched.hp = desperationOf(watched.who);
      match.step();
      expect(next.present).toBe(false);
      watched.hp = desperationOf(watched.who) - 1;
      match.step();
      expect(next.present).toBe(true);
    }
  });

  it('sends the ally in once the 1P’s life falls below its mark', () => {
    const second = Match.story('zmega', brAnotherStages('zmega').stage2);
    fight(second);
    const [one] = second.fighters;
    const ally = second.fighters.at(-1)!;
    expect(ally.who).toBe('rario');
    expect(ally.present).toBe(false);
    one.hp = desperationOf('zmega');
    second.step();
    expect(ally.present).toBe(false);
    one.hp = desperationOf('zmega') - 1;
    second.step();
    expect(ally.present).toBe(true);
    for (let t = 0; t < 100 && !ally.shown; t++) second.step();
    expect(second.lifeBars).toEqual([ally]);
    // Stage 3: the usual partner still waits on the 1P's mark while the
    // immediates stand by with their bars from the first tick.
    const third = Match.story('ryuko', brAnotherStages('ryuko').stage3);
    fight(third);
    const [player] = third.fighters;
    const [zoma, zmega, rario] = third.fighters.slice(-3);
    expect(zoma.who).toBe('zoma');
    expect([zmega.who, rario.who]).toEqual(['zmega', 'rario']);
    expect(zoma.present).toBe(false);
    expect(zmega.present).toBe(true);
    expect(rario.present).toBe(true);
    for (let t = 0; t < 100 && !(zmega.shown && rario.shown); t++) third.step();
    expect(third.lifeBars).toEqual([zmega, rario]);
    player.hp = desperationOf('ryuko');
    third.step();
    expect(zoma.present).toBe(false);
    player.hp = desperationOf('ryuko') - 1;
    third.step();
    expect(zoma.present).toBe(true);
    for (let t = 0; t < 100 && !zoma.shown; t++) third.step();
    expect(third.lifeBars).toEqual([zoma, zmega, rario]);
  });

  it('names no rival while several stand, then the last left or the one the 1P’s box met', () => {
    const match = Match.story('zmega', brAnotherStages('zmega').stage2);
    fight(match);
    const [one, gigi] = match.fighters;
    const ally = match.fighters.at(-1)!;
    const box = { x: 30, y: -100, w: 40, h: 40, damage: 0, kind: 1 };
    gigi.x = one.x + 90 * one.facing;
    gigi.facing = -one.facing as -1 | 1;
    one.box = { ...box };
    gigi.box = { ...box };
    match.step();
    expect(match.rival).toBe(gigi);
    for (const vm of match.cpus) if (vm) vm.input = () => ({});
    for (const f of match.fighters.slice(2, 7)) f.hp = 0;
    for (let t = 0; t < 1001; t++) match.step();
    expect(match.rival).toBeNull();
    for (const f of match.fighters.slice(1, 7)) f.hp = 0;
    match.step();
    expect(match.rival).toBe(ally);
  });

  it('pays a KO on the first and middle stage-2 enemies to their striker, the last only to the 1P’s score', () => {
    const match = Match.story('zmega', brAnotherStages('zmega').stage2);
    fight(match);
    const [one, first, second, third, , , last] = match.fighters;
    one.hp = 100;
    one.power = 0;
    one.points = 0;
    knockOut(match, first, one);
    expect([one.hp, one.power, one.points]).toEqual([150, 10, 0]);
    second.hp = 100;
    second.power = 0;
    knockOut(match, third, second);
    expect([second.hp, second.power, second.points]).toEqual([150, 10, 0]);
    expect(one.points).toBe(0);
    knockOut(match, last, second);
    expect([second.hp, second.power, second.points]).toEqual([150, 10, 0]);
    expect(one.points).toBe(100);
  });

  it('enters the stage-3 bosses in their seeded order, each once its watched boss runs low', () => {
    for (const [who, names, stage, allies] of [
      [
        'ryuko',
        ['shinz', 'fivetimes', 'alpha', 'dora', 'zenka', 'delta', 'saiba'],
        'skybridge',
        ['zoma', 'zmega', 'rario'],
      ],
      [
        'zmega',
        ['delta', 'alpha', 'fivetimes', 'shinz', 'saiba', 'zenka', 'dora'],
        'streetnight',
        ['rario', 'masa', 'times'],
      ],
      [
        'rario',
        ['zenka', 'saiba', 'alpha', 'shinz', 'delta', 'fivetimes', 'dora'],
        'streetnight',
        ['zmega', 'masa', 'times'],
      ],
    ] as const) {
      const match = Match.story(who, brAnotherStages(who).stage3);
      expect(match.stage, who).toBe(stage);
      expect(
        match.fighters.map((f) => f.who),
        who,
      ).toEqual([
        who,
        ...brAnotherStages(who).stage3.slots.map((s) => ROSTER[s!.player]!),
      ]);
      expect(
        match.enemiesOfOne.map((f) => f.who),
        who,
      ).toEqual(names);
      expect(
        match.fighters.slice(8).map((f) => f.who),
        who,
      ).toEqual(allies);
      // The 1P and its allies fight exactly the seven bosses (bits 1–7);
      // each boss fights every seat but its own — symmetric either way.
      const all = (1 << match.fighters.length) - 1;
      expect(
        match.fighters.map((f) => f.enemies),
        who,
      ).toEqual(
        match.fighters.map((_, k) =>
          k === 0 || k > 7 ? 0b11111110 : all & ~(1 << k),
        ),
      );
      for (const [i, a] of match.fighters.entries())
        for (const [j, b] of match.fighters.entries())
          expect(Boolean(a.enemies & (1 << j)), `${who} ${i}->${j}`).toBe(
            Boolean(b.enemies & (1 << i)),
          );
      fight(match);
      // The first boss and the immediate allies stand from the first
      // tick; the waiting bosses and the delayed usual partner do not.
      expect(
        match.fighters.map((f) => f.present),
        who,
      ).toEqual([
        true,
        true,
        false,
        false,
        false,
        false,
        false,
        false,
        false,
        true,
        true,
      ]);
      // The immediates draw their partner bars once shown.
      const immediates = match.fighters.slice(8).filter((f) => f.present);
      for (let t = 0; t < 100 && immediates.some((f) => !f.shown); t++)
        match.step();
      expect(match.lifeBars, who).toEqual(immediates);
      // The delayed usual partner enters only below the 1P's mark, then
      // takes its bar ahead of the immediates in seat order.
      const [player] = match.fighters;
      const delayed = match.fighters[8]!;
      player.hp = desperationOf(who);
      match.step();
      expect(delayed.present, `${who} delayed at mark`).toBe(false);
      player.hp = desperationOf(who) - 1;
      match.step();
      expect(delayed.present, `${who} delayed below mark`).toBe(true);
      for (let t = 0; t < 100 && !delayed.shown; t++) match.step();
      expect(match.lifeBars, who).toEqual([delayed, ...immediates]);
      player.hp = player.maxHp;
      const bosses = match.enemiesOfOne;
      for (let i = 1; i < bosses.length; i++) {
        const watched = bosses[i - 1]!;
        const next = bosses[i]!;
        watched.hp = desperationOf(watched.who);
        match.step();
        expect(next.present, `${who} ${next.who} at mark`).toBe(false);
        watched.hp = desperationOf(watched.who) - 1;
        match.step();
        expect(next.present, `${who} ${next.who} below mark`).toBe(true);
      }
    }
  });

  it('brings SAIBA’s wind only while she is fighting in the boss lineup', () => {
    const match = Match.story(
      'ryuko',
      brAnotherStages('ryuko').stage3,
      0,
      undefined,
      undefined,
      true,
    );
    fight(match);
    const one = match.fighters[0];
    for (const boss of match.enemiesOfOne) {
      expect(boss.present).toBe(true);
      expect(match.wind.dir).toBe(boss.who === 'saiba' ? -1 : 0);
      knockOut(match, boss, one);
      expect(match.wind.dir).toBe(0);
      match.step();
    }
  });

  it('pays a boss KO’s bonus to its striker, the last boss’s only to the 1P’s score', () => {
    for (const who of ['zmega', 'ryuko'] as const) {
      const match = Match.story(who, brAnotherStages(who).stage3);
      fight(match);
      const [one, first, striker] = match.fighters;
      const last = match.enemiesOfOne.at(-1)!;
      one.hp = 100;
      one.power = 0;
      one.points = 0;
      striker.hp = 100;
      striker.power = 0;
      knockOut(match, first, striker);
      expect([striker.hp, striker.power, striker.points]).toEqual([150, 10, 0]);
      expect([one.hp, one.power, one.points]).toEqual([100, 0, 0]);
      knockOut(match, last, striker);
      expect([striker.hp, striker.power, striker.points]).toEqual([150, 10, 0]);
      expect([one.hp, one.power, one.points]).toEqual([100, 0, 100]);
    }
  });

  it('wins the stage-3 brawl only once every boss has fallen, however the allies fare or whoever strikes', () => {
    const match = Match.story(
      'ryuko',
      brAnotherStages('ryuko').stage3,
      0,
      undefined,
      undefined,
      true,
    );
    fight(match);
    const [one, boss1] = match.fighters;
    const bosses = match.enemiesOfOne;
    const penultimate = bosses.at(-2)!;
    const last = bosses.at(-1)!;
    const zmega = match.fighters[9]!;
    const rario = match.fighters[10]!;
    expect([zmega.who, rario.who]).toEqual(['zmega', 'rario']);
    // An ally's fall is no part of the win: Z-MEGA goes down before any
    // boss and the brawl still only counts the seven hostiles.
    knockOut(match, zmega, boss1!);
    match.step();
    expect(match.winner).toBeNull();
    // The first six bosses fall in chain order, each admission entering
    // the next.
    for (const boss of bosses.slice(0, -2)) {
      expect(boss.present, boss.who).toBe(true);
      knockOut(match, boss, one!);
      match.step();
      expect(match.winner).toBeNull();
    }
    expect(penultimate.present, penultimate.who).toBe(true);
    knockOut(match, penultimate, one!);
    // The last boss is held in reserve: its watched predecessor's corpse
    // reads full life, so nothing admits it while the window a premature
    // result would need — picking, then the result, then the credit over
    // three ticks, as the win below resolves — fully passes. Every
    // entered hostile is down, so only the waiting final boss can be
    // what keeps the brawl live.
    penultimate.hp = penultimate.maxHp;
    for (let t = 0; t < 5; t++) match.step();
    expect(bosses.slice(0, -1).every((boss) => boss.downed)).toBe(true);
    expect(last.present).toBe(false);
    expect(match.winner).toBeNull();
    expect(match.matchOver).toBe(false);
    // Let the last boss in — the corpse's life reads empty again — and
    // fell it; the final blow may be an ally's, RARIO's here.
    penultimate.hp = 0;
    match.step();
    expect(last.present, last.who).toBe(true);
    knockOut(match, last, rario);
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBe('player');
    expect(match).toMatchObject({ wins: [1, 0], lost: 0 });
    expect(match.matchOver).toBe(true);
    // The 1P's fall loses even with every other ally still standing.
    const loss = Match.story(
      'ryuko',
      brAnotherStages('ryuko').stage3,
      0,
      undefined,
      undefined,
      true,
    );
    fight(loss);
    knockOut(loss, loss.fighters[0]!, loss.fighters[1]!);
    for (let t = 0; t < 3; t++) loss.step();
    expect(loss.fighters[10]!.hp).toBeGreaterThan(0);
    expect(loss).toMatchObject({ winner: 'opponent', wins: [0, 1], lost: 1 });
  });

  it('loses the stage-2 brawl when the 1P falls, and a continue retries the identical seeded battle', () => {
    const story = new Story('zmega');
    story.startOnRoute('br-another');
    story.next();
    story.next();
    const next = story.next();
    expect(next.kind).toBe('battle');
    if (next.kind !== 'battle') return;
    expect(next.battle.flags & 1).toBe(1);
    const match = Match.story(
      'zmega',
      next.battle,
      0,
      [0, -1, -1, -1, -1, -1, -1, -1],
    );
    fight(match);
    const [one, striker] = match.fighters;
    const lineUp = match.fighters.map((f) => f.who);
    const palettes = match.palettes;
    knockOut(match, one, striker);
    for (let t = 0; t < 3; t++) match.step();
    expect(match).toMatchObject({ winner: 'opponent', lost: 1 });
    const retried = story.retry();
    expect(retried).toEqual(next);
    if (retried.kind !== 'battle') return;
    expect(retried.battle).toBe(next.battle);
    const again = Match.story(
      'zmega',
      retried.battle,
      0,
      [0, -1, -1, -1, -1, -1, -1, -1],
    );
    expect(again.fighters.map((f) => f.who)).toEqual(lineUp);
    expect(again.palettes).toEqual(palettes);
  });

  it('scales each watched mark with its holder’s effective life under cheats', () => {
    const scaled = Match.story('ryuko', brAnotherStages('ryuko').stage3);
    scaled.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      enemyHpMultiplier: 2,
    });
    fight(scaled);
    const watched = scaled.fighters[1]!;
    const next = scaled.fighters[2]!;
    expect(watched.maxHp).toBe(2 * lifeOf(watched.who));
    // 300 sits between the native mark (desperation 240) and the scaled one.
    watched.hp = 300;
    scaled.step();
    expect(next.present).toBe(true);
    const native = Match.story('ryuko', brAnotherStages('ryuko').stage3);
    fight(native);
    native.fighters[1]!.hp = 300;
    native.step();
    expect(native.fighters[2]!.present).toBe(false);
    const scaledOne = Match.story('ryuko', brAnotherStages('ryuko').stage3);
    scaledOne.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      playerHpMultiplier: 2,
    });
    fight(scaledOne);
    const [one] = scaledOne.fighters;
    const zoma = scaledOne.fighters[8]!;
    expect(one.maxHp).toBe(1020);
    one.hp = 200;
    scaledOne.step();
    expect(zoma.present).toBe(true);
    const plain = Match.story('ryuko', brAnotherStages('ryuko').stage3);
    fight(plain);
    plain.fighters[0]!.hp = 200;
    plain.step();
    expect(plain.fighters[8]!.present).toBe(false);
  });

  it('carries the seats’ palettes from stage 2 into stage 3 on the shared held array', () => {
    const held = [0, -1, -1, -1, -1, -1, -1, -1];
    const { stage2, stage3 } = brAnotherStages('zmega');
    const second = Match.story('zmega', stage2, 0, held);
    fight(second);
    for (const f of second.fighters.slice(1, 7)) {
      f.hp = 1;
      second.step();
    }
    expect(held).toEqual([0, 1, 2, 3, 4, 5, 6, -1]);
    expect(second.palettes).toEqual([0, 1, 2, 3, 4, 5, 6, 0]);
    const third = Match.story('zmega', stage3, 0, held);
    expect(third.held).toBe(held);
    // Eleven seats on eight palettes: the last ally repeats one, which another
    // fighter wears.
    expect(third.palettes).toEqual([0, 1, 2, 3, 4, 5, 6, 0, 0, 7, 0]);
    expect(held).toEqual([0, 1, 2, 3, 4, 5, 6, -1, -1, 7, 0]);
    expect(third.fighters[10]!.who).not.toBe(third.fighters[0]!.who);
  });

  it('plays each folded fighter’s stage 1 as one three-pair battle on Sakura Street', () => {
    for (const who of ['masa', 'times', 'zmega', 'rario'] as const) {
      const { stage1 } = brAnotherStages(who);
      const match = Match.story(who, stage1!);
      expect(match.stage, who).toBe('sakura');
      expect(
        match.fighters.map((f) => f.who),
        who,
      ).toEqual([who, ...stage1!.slots.map((s) => ROSTER[s!.player]!)]);
      const all = (1 << 8) - 1;
      expect(
        match.fighters.map((f) => f.enemies),
        who,
      ).toEqual(
        match.fighters.map((_, k) =>
          k === 0 || k === 7
            ? all & ~1 & ~(1 << 7)
            : all & ~(1 << k) & ~(1 << (k % 2 ? k + 1 : k - 1)),
        ),
      );
      expect(
        match.fighters.map((f) => f.present),
        who,
      ).toEqual([true, true, false, false, false, false, false, false]);
      fight(match);
      const [one] = match.fighters;
      for (const f of match.fighters.slice(1, 6)) {
        expect(f.present, `${who} ${f.who}`).toBe(true);
        knockOut(match, f, one);
        match.step();
      }
      for (let t = 0; t < 3; t++) match.step();
      expect(match.winner, who).toBeNull();
      const last = match.fighters[6]!;
      expect(last.present).toBe(true);
      knockOut(match, last, one);
      for (let t = 0; t < 3; t++) match.step();
      expect(match.winner, who).toBe('player');
      expect(match.lost, who).toBe(0);
    }
  });

  it('denies stage-3 boss DoraEmon his EN charge and his KO RELOAD in a B.R. stage 3', () => {
    // Authored (HPA-858, HPA-1251): on a B.R. route the charge is dead for
    // any DoraEmon seat, CPU included, and the KO RELOAD stocks stay unspent
    // — every DoraEmon seat takes the ordinary KO and lies at 0 life, the
    // next seat still entering behind him.
    const match = Match.story(
      'kiki',
      brAnotherStages('kiki').stage3,
      0,
      undefined,
      undefined,
      true,
    );
    expect(match.fighters.map((f) => f.who)).toEqual([
      'kiki',
      'shinz',
      'zenka',
      'alpha',
      'dora',
      'saiba',
      'delta',
      'fivetimes',
      'chung',
      'zmega',
      'rario',
    ]);
    for (const [i, vm] of match.cpus.entries())
      if (i) vm!.input = i === 4 ? () => ({ ex: true }) : () => ({});
    fight(match);
    const [one, first, second, third, dora, behind] = match.fighters;
    for (const [watched, next] of [
      [first, second],
      [second, third],
      [third, dora],
    ] as const) {
      watched.hp = desperationOf(watched.who) - 1;
      match.step();
      expect(next.present).toBe(true);
      watched.hp = watched.maxHp;
    }
    // His late entrance still plays the authored intro, whose own charge
    // (not the gated command) fills his stocks once.
    for (let t = 0; t < 400 && dora.action === 'intro'; t++) match.step();
    expect(dora.action).not.toBe('intro');
    expect(dora.stock).toBe(4);
    dora.stock = 0;
    const seen = new Set<unknown>();
    for (let t = 0; t < 120; t++) {
      match.step();
      if (dora.action === 'script') seen.add(dora.branch);
    }
    expect([...seen].some((b) => b === 239 || b === '240+3')).toBe(false);
    expect(dora.stock).toBe(0);
    dora.stock = 4;
    knockOut(match, dora, one);
    const path: unknown[] = [];
    for (let t = 0; t < 2000; t++) {
      match.step();
      const current = playing(dora);
      if (path.at(-1) !== current) path.push(current);
    }
    expect(path.some((a) => a === 72 || a === 74)).toBe(false);
    expect([dora.hp, dora.stock, dora.downed]).toEqual([0, 4, true]);
    expect(behind.present).toBe(true);
    for (const boss of match.enemiesOfOne.filter((f) => f !== dora)) {
      knockOut(match, boss, one);
      match.step();
    }
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBe('player');
  });
});

describe('boss B.R. ANOTHER', () => {
  const battlesOf = (who: Boss) =>
    bossBrAnotherStory(who).filter((s): s is Battle => s.type === 1);

  it('runs Story over a loading screen before each of three battles then the title, and a continue replays the very battle it lost', () => {
    for (const who of BOSSES) {
      const story = new Story(who, 'boss-br');
      const stages: number[] = [];
      const demos: number[] = [];
      for (
        let next = story.next();
        next.kind !== 'title';
        next = story.next()
      ) {
        if (next.kind === 'demo') {
          demos.push(next.demo);
          continue;
        }
        expect(next.battle.flags & 1, who).toBe(1);
        stages.push(next.battle.stage);
      }
      expect(demos, who).toEqual([4, 5, 7]);
      expect(stages, who).toEqual([9, 3, battlesOf(who)[2]!.stage]);
      const loser = new Story(who, 'boss-br');
      expect(loser.next(), who).toEqual({ kind: 'demo', demo: 4 });
      const lost = loser.next();
      if (lost.kind !== 'battle') throw new Error(lost.kind);
      const again = loser.retry();
      if (again.kind !== 'battle') throw new Error(again.kind);
      expect(again.battle, who).toBe(lost.battle);
      expect(again.battle, who).toEqual(lost.battle);
    }
  });

  it('seats stages 1 and 2 as the boss plus three allied pairs and no ally', () => {
    const mate = (k: number) => (k % 2 ? k + 1 : k - 1);
    for (const who of BOSSES)
      for (const [i, stage] of ['sakura', 'sakuranight'].entries()) {
        const battle = battlesOf(who)[i]!;
        const match = Match.story(who, battle);
        expect(match.stage, `${who} ${i + 1}`).toBe(stage);
        expect(match.fighters, `${who} ${i + 1}`).toHaveLength(7);
        expect(match.fighters[0]!.who, `${who} ${i + 1}`).toBe(who);
        expect(
          match.fighters.slice(1).map((f) => f.who),
          `${who} ${i + 1}`,
        ).toEqual(battle.slots.map((s) => ROSTER[s!.player]!));
        const all = (1 << 7) - 1;
        expect(
          match.fighters.map((f) => f.enemies),
          `${who} ${i + 1}`,
        ).toEqual(
          match.fighters.map((_, k) =>
            k === 0 ? all & ~1 : all & ~(1 << k) & ~(1 << mate(k)),
          ),
        );
        expect(
          match.fighters.map((f) => f.present),
          `${who} ${i + 1}`,
        ).toEqual([true, true, false, false, false, false, false]);
      }
  });

  it('brings each later stage-1 enemy in below the mark of the fighter it watches', () => {
    const match = Match.story('zenka', battlesOf('zenka')[0]!);
    fight(match);
    for (let k = 2; k <= 6; k++) {
      const watched = match.fighters[k - 1]!;
      const next = match.fighters[k]!;
      expect(next.present, `enemy ${k} waits`).toBe(false);
      // The route toughens every watched seat to twice the life, so its
      // desperation mark reads at the doubled maximum.
      watched.hp = 2 * desperationOf(watched.who);
      match.step();
      expect(next.present, `enemy ${k} at the mark`).toBe(false);
      watched.hp = 2 * desperationOf(watched.who) - 1;
      match.step();
      expect(next.present, `enemy ${k} below the mark`).toBe(true);
    }
  });

  it('seats the fixed pair and mirror after the seeded bosses, every entry hostile with native life, and wins only after the ninth', () => {
    for (const who of BOSSES) {
      const match = Match.story(
        who,
        battlesOf(who)[2]!,
        0,
        undefined,
        undefined,
        true,
      );
      for (const vm of match.cpus) if (vm) vm.input = () => ({});
      expect(match.fighters, who).toHaveLength(10);
      expect(match.fighters[0]!.who, who).toBe(who);
      expect(match.enemiesOfOne.map((f) => f.who).sort()).toEqual(
        [...BOSSES, 'ttro', 'astroman'].sort(),
      );
      expect(match.fighters[9]!.who, `${who} mirror`).toBe(who);
      const all = (1 << 10) - 1;
      expect(
        match.fighters.map((f) => f.enemies),
        who,
      ).toEqual(
        match.fighters.map((_, k) => (k === 0 ? all & ~1 : all & ~(1 << k))),
      );
      for (const f of match.fighters)
        expect(f, `${who} ${f.who} B.R.`).toMatchObject({
          hp: lifeOf(f.who),
          maxHp: lifeOf(f.who),
          maxStock: stocksOf(f.who),
          enGainMultiplier: 1,
        });
      fight(match);
      expect(
        match.fighters.map((f) => f.present),
        who,
      ).toEqual([
        true,
        true,
        false,
        false,
        false,
        false,
        false,
        false,
        false,
        false,
      ]);
      for (let k = 2; k <= 9; k++) {
        const watched = match.fighters[k - 1]!;
        const next = match.fighters[k]!;
        const mark = desperationOf(watched.who);
        expect(next.present, `${who} ${next.who} waits`).toBe(false);
        watched.hp = mark;
        match.step();
        expect(next.present, `${who} ${next.who} at the mark`).toBe(false);
        watched.hp = mark - 1;
        match.step();
        expect(next.present, `${who} ${next.who} below the mark`).toBe(true);
      }
      expect(
        match.fighters.every((f) => f.present),
        `${who} all ten entered`,
      ).toBe(true);
      expect(match.palettes, who).toHaveLength(10);
      expect(new Set(match.palettes).size, `${who} unique palettes`).toBe(8);
      expect(match.palettes[9], `${who} mirror palette`).not.toBe(
        match.palettes[0],
      );
      const [one, ...enemies] = match.fighters;
      for (const boss of enemies.slice(0, 3)) {
        knockOut(match, boss, one);
        match.step();
      }
      for (let t = 0; t < 3; t++) match.step();
      expect(match.winner, `${who} after the third`).toBeNull();
      for (const boss of enemies.slice(3, -1)) {
        knockOut(match, boss, one);
        match.step();
      }
      for (let t = 0; t < 3; t++) match.step();
      expect(match.winner, `${who} after the eighth`).toBeNull();
      knockOut(match, enemies.at(-1)!, one);
      for (let t = 0; t < 3; t++) match.step();
      expect(match.winner, who).toBe('player');
      expect(match, `${who} won`).toMatchObject({ wins: [1, 0], lost: 0 });
    }
    const loss = Match.story(
      'zenka',
      battlesOf('zenka')[2]!,
      0,
      undefined,
      undefined,
      true,
    );
    fight(loss);
    knockOut(loss, loss.fighters[0]!, loss.fighters[1]!);
    for (let t = 0; t < 3; t++) loss.step();
    expect(loss).toMatchObject({ winner: 'opponent', wins: [0, 1], lost: 1 });
  });

  it('toughens stage 1 and 2 enemies including waiting seats, with native life for 1P', () => {
    for (const who of BOSSES)
      for (const i of [0, 1]) {
        const match = Match.story(
          who,
          battlesOf(who)[i]!,
          1,
          undefined,
          undefined,
          true,
        );
        const [one, ...enemies] = match.fighters;
        expect(one, `${who} ${i + 1} 1P`).toMatchObject({
          hp: lifeOf(who),
          maxHp: lifeOf(who),
          maxStock: stocksOf(who),
          enGainMultiplier: 1,
        });
        for (const f of enemies)
          expect(f, `${who} ${i + 1} ${f.who}`).toMatchObject({
            hp: 2 * lifeOf(f.who),
            maxHp: 2 * lifeOf(f.who),
            maxStock: 5,
            enGainMultiplier: 2,
          });
        // The five waiting seats carry the stats before they enter.
        expect(
          match.fighters.slice(2).map((f) => f.present),
          `${who} ${i + 1} waits`,
        ).toEqual([false, false, false, false, false]);
      }
  });

  it('applies player and enemy multipliers to the same B.R. boss on both sides', () => {
    const match = Match.story(
      'saiba',
      battlesOf('saiba')[2]!,
      1,
      undefined,
      undefined,
      true,
    );
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      playerHpMultiplier: 2,
      enemyHpMultiplier: 3,
    });
    expect(match.fighters[0]).toMatchObject({ who: 'saiba', maxHp: 1040 });
    expect(match.fighters[9]).toMatchObject({ who: 'saiba', maxHp: 1560 });
  });

  it.each([
    ['gigi', 'saiba', 520, 156],
    ['anmc', 'fivetimes', 400, 120],
    ['alex', 'delta', 500, 150],
  ] as const)(
    'uses native boss life and a strict 30% entry threshold against %s',
    (who, boss, life, mark) => {
      const match = Match.story(
        who,
        brAnotherStages(who).stage3,
        1,
        undefined,
        undefined,
        true,
      );
      fight(match);
      const [, first, next] = match.fighters;
      expect(first).toMatchObject({ who: boss, hp: life, maxHp: life });
      first.hp = mark;
      match.step();
      expect(next.present).toBe(false);
      first.hp = mark - 1;
      match.step();
      expect(next.present).toBe(true);
    },
  );

  it('re-seats the same tough stats after a drawn round instead of doubling them', () => {
    // The route's battles run a single round; two make the reset reachable.
    // A brawl drawn by survival — the 1P and every enemy fall in the same
    // tick — scores a draw and moves both sides' win counters on.
    const match = Match.story('zenka', {
      ...battlesOf('zenka')[0]!,
      rounds: 2,
    });
    fight(match);
    for (const f of match.fighters) f.hp = 0;
    const { round } = match;
    for (let t = 0; t < 5000 && match.round === round; t++) match.step();
    expect(match.round).toBe(2);
    expect(match.wins).toEqual([1, 1]);
    const [one, ...enemies] = match.fighters;
    expect(one).toMatchObject({
      hp: lifeOf('zenka'),
      maxHp: lifeOf('zenka'),
      maxStock: stocksOf('zenka'),
      enGainMultiplier: 1,
    });
    for (const f of enemies)
      expect(f, f.who).toMatchObject({
        hp: 2 * lifeOf(f.who),
        maxHp: 2 * lifeOf(f.who),
        maxStock: 5,
        enGainMultiplier: 2,
      });
  });

  it("doubles only a tough enemy's positive EN into five 100-EN stocks, paying natively", () => {
    const match = Match.story('zenka', battlesOf('zenka')[0]!);
    const [one, enemy] = match.fighters;
    // KIKI's 100 per stock gains doubled: one native stock's worth fills two.
    addPower(enemy, 100);
    expect(enemy).toMatchObject({ stock: 2, power: 0 });
    // The cap is five stocks — KIKI's native three overridden — and the
    // surplus past it is discarded.
    addPower(enemy, 100 * 4);
    expect(enemy).toMatchObject({ stock: 5, power: 0 });
    // A negative cost borrows stock back at the native 100, not doubled.
    [enemy.stock, enemy.power] = [1, 0];
    addPower(enemy, -1);
    expect(enemy).toMatchObject({ stock: 0, power: 99 });
    // The player gains at the native rate.
    addPower(one, 100);
    expect(one).toMatchObject({ stock: 1, power: 0 });
  });

  it('leaves normal story, VS single, TEAM VS and regular B.R. ANOTHER native', () => {
    const native = (label: string, match: Match) => {
      fight(match);
      for (const f of match.fighters)
        expect(f, `${label} ${f.who}`).toMatchObject({
          hp: lifeOf(f.who),
          maxHp: lifeOf(f.who),
          maxStock: stocksOf(f.who),
          enGainMultiplier: 1,
        });
    };
    native('story', Match.story('ryuko', FIRST));
    native('vs', new Match('cpu', true, 0, ['ryuko', 'zaku'], 'court', true));
    native(
      'team',
      Match.team(
        [
          ['ryuko', 'zoma'],
          ['zaku', 'zaku'],
        ],
        'court',
      ),
    );
    native(
      'regular B.R.',
      Match.story('masa', brAnotherStages('masa').stage2!),
    );
  });

  it('derives enemy cheat HP from the seat base rather than compounding on repeat cheatSeat calls', () => {
    const match = Match.story('zenka', battlesOf('zenka')[0]!);
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      enemyHpMultiplier: 3,
    });
    const enemy = match.fighters[1]!;
    expect(enemy.maxHp).toBe(6 * lifeOf(enemy.who));
    (match as unknown as { cheatSeat(f: Fighter, i: number): void }).cheatSeat(
      enemy,
      1,
    );
    expect(enemy.maxHp).toBe(6 * lifeOf(enemy.who));
  });
});

describe('summoned fighters (HPA-972)', () => {
  // The summon state the tests read through the private-field cast the
  // other suites use.
  const arrays = (match: Match) =>
    match as unknown as {
      history: number[][];
      previous: Input[];
      inputs: Input[];
      keyed: boolean[];
      spent: number[];
      slots: (Slot | null)[];
      waits: (Slot | null)[];
      seats: number[];
      results: number[];
      cpus: (CpuVM | null)[];
      nativeCount: number;
    };
  const aligned = (match: Match, count: number, keys: string[]) => {
    const arr = arrays(match);
    for (const key of keys) expect(arr[key as never]).toHaveLength(count);
  };
  const PER_FIGHTER = [
    'history',
    'previous',
    'inputs',
    'keyed',
    'spent',
    'slots',
    'waits',
    'seats',
  ];

  it('joins a brawl enemy beyond the natives, and the next round clears it', () => {
    const match = Match.story(
      'ryuko',
      battle({ rounds: 2, slots: [slot(), slot()] }),
    );
    fight(match);
    const [one, a, b] = match.fighters;
    const foe = match.summon('zoma', -1, DEFAULT_CHEATS)!;
    expect(match.fighters).toEqual([one, a, b, foe]);
    expect(match.natives).toEqual([one, a, b]);
    // The summon is hostile to the 1P and 1P's allies; the 1P-side natives
    // gain its bit and its fellow enemies lose it, indices unchanged.
    expect(foe.enemies).toBe(1);
    expect((one.enemies >> 3) & 1).toBe(1);
    expect((a.enemies >> 3) & 1).toBe(0);
    expect((b.enemies >> 3) & 1).toBe(0);
    // Every per-fighter array grew with a null slot, and a tick stays aligned.
    aligned(match, 4, PER_FIGHTER);
    const arr = arrays(match);
    expect(arr.slots[3]).toBeNull();
    expect(arr.seats).toEqual([0, 1, 2, 3]);
    expect(match.palettes).toHaveLength(4);
    expect(new Set(match.palettes).size).toBe(4);
    match.step();
    aligned(match, 4, PER_FIGHTER);
    expect(arr.cpus).toHaveLength(4);
    // Its normal VS CHARGE object spawned for the sensors.
    expect(match.effects.some((e) => e.owner === 3)).toBe(true);
    // The brawl ends once the native enemies have fallen; the summon lives on.
    knockOut(match, a, one);
    knockOut(match, b, one);
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBe('player');
    expect(foe.hp).toBeGreaterThan(0);
    expect(foe.downed).toBe(false);
    // The next native round reseats without it, arrays and effects included.
    const { round } = match;
    for (let t = 0; t < 5000 && match.round === round; t++) match.step();
    expect(match.round).toBe(round + 1);
    expect(match.fighters).toHaveLength(3);
    expect(match.natives).toHaveLength(3);
    expect(arr.nativeCount).toBe(3);
    aligned(match, 3, PER_FIGHTER);
    expect(arr.cpus).toHaveLength(3);
    expect(match.effects.some((e) => e.owner === 3)).toBe(false);
  });

  it('scores a summon’s fall on no seat and awards nothing, natives scoring as ever', () => {
    const match = Match.story(
      'ryuko',
      battle({ koPoints: 50, slots: [slot({ points: 100 })] }),
    );
    fight(match);
    const [one, a] = match.fighters;
    const foe = match.summon('zoma', -1, DEFAULT_CHEATS)!;
    knockOut(match, foe, one);
    expect(foe.downed).toBe(true);
    expect(one.points).toBe(0);
    // The native enemy's fall still pays its slot to its scorer.
    knockOut(match, a, one);
    expect(one.points).toBe(100);
  });

  it('keeps the point objective on the natives alone, even at a summon’s 100 points', () => {
    const match = Match.story('ryuko', battle());
    fight(match);
    const [one] = match.fighters;
    const ally = match.summon('shinz', 1, DEFAULT_CHEATS)!;
    ally.points = 100;
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBeNull();
    one.points = 100;
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBe('player');
  });

  it('loses the brawl when the 1P falls, a living summoned ally or not', () => {
    const match = Match.story('ryuko', battle({ slots: [slot(), slot()] }));
    fight(match);
    const [one] = match.fighters;
    match.summon('shinz', 1, DEFAULT_CHEATS)!;
    knockOut(match, one, match.fighters[1]);
    for (let t = 0; t < 3; t++) match.step();
    expect(match.winner).toBe('opponent');
    expect(match.lost).toBe(1);
  });

  it('resolves a time-up and the results on the natives, giving summons their side’s result', () => {
    const match = Match.story(
      'ryuko',
      battle({ time: 1, timeUp: 100, slots: [slot({ timeUp: 100 })] }),
    );
    fight(match);
    const ally = match.summon('shinz', 1, DEFAULT_CHEATS)!;
    const foe = match.summon('zoma', -1, DEFAULT_CHEATS)!;
    while (match.ticks < 99) match.step();
    match.fighters[1]!.hp = 100;
    expect(match.seconds).toBe(1);
    match.step();
    for (let t = 0; t < 5 && match.winner === null; t++) match.step();
    expect(match.winner).toBe('player');
    const arr = arrays(match);
    expect(arr.results).toEqual([1, 3, 1, 3]);
    expect(ally.hp).toBeGreaterThan(0);
    for (
      let t = 0;
      t < 500 && (ally.action !== 'win' || foe.action !== 'draw');
      t++
    )
      match.step();
    expect(ally.action).toBe('win');
    expect(foe.action).toBe('draw');
  });

  it('gives standing summons their win, lose and draw actions on a non-time-up story finish', () => {
    // Player win by points: the standing ally celebrates ('win') and the
    // standing summoned enemy takes the lose action ('down' -> 'koLand'),
    // rather than fighting on as CPUs through the ending.
    const won = Match.story('ryuko', battle());
    fight(won);
    const wonAlly = won.summon('shinz', 1, DEFAULT_CHEATS)!;
    const wonFoe = won.summon('zoma', -1, DEFAULT_CHEATS)!;
    won.fighters[0]!.points = 100;
    for (
      let t = 0;
      t < 500 && (wonAlly.action !== 'win' || wonFoe.action !== 'koLand');
      t++
    )
      won.step();
    expect(won.winner).toBe('player');
    expect(wonAlly.action).toBe('win');
    expect(wonFoe.action).toBe('koLand');

    // Player loss by KO: the standing summoned ally takes 'draw' (3) and
    // the standing summoned enemy takes 'win' (1), matching native seats.
    const lost = Match.story('ryuko', battle({ slots: [slot(), slot()] }));
    fight(lost);
    const lostAlly = lost.summon('shinz', 1, DEFAULT_CHEATS)!;
    const lostFoe = lost.summon('zoma', -1, DEFAULT_CHEATS)!;
    knockOut(lost, lost.fighters[0]!, lost.fighters[1]!);
    for (
      let t = 0;
      t < 500 && (lostAlly.action !== 'draw' || lostFoe.action !== 'win');
      t++
    )
      lost.step();
    expect(lost.winner).toBe('opponent');
    expect(lostAlly.action).toBe('draw');
    expect(lostFoe.action).toBe('win');
  });

  it('hands the next story battle a clean match, the summons left to the old one', () => {
    // The scene's actual handoff: the runner's next step after a decided
    // battle seats a fresh Match (demos and jumps read the native life and
    // losses on the way), which the round reseats never cover.
    const story = new Story('ryuko');
    const first = story.next();
    if (first.kind !== 'battle') throw new Error('no first battle');
    const match = Match.story('ryuko', first.battle);
    fight(match);
    const ally = match.summon('shinz', 1, DEFAULT_CHEATS)!;
    match.step();
    aligned(match, match.fighters.length, PER_FIGHTER);
    // Win the rounds the way the player would: every living native enemy
    // falls each round, until state 902 reports the match decided with the
    // summon still standing.
    while (!match.resultReady) {
      for (const f of match.natives)
        if (f.enemies & 1 && f.present && !f.downed)
          knockOut(match, f, match.fighters[0]!);
      const round = match.round;
      for (
        let t = 0;
        t < 5000 && !match.resultReady && match.round === round;
        t++
      )
        match.step();
      expect(
        match.resultReady || match.round !== round,
        'a round never ended',
      ).toBe(true);
    }
    expect(ally.hp).toBeGreaterThan(0);
    const [one] = match.fighters;
    const nextBattle = (life: number, lost: number) => {
      let next = story.next(life, lost);
      for (let i = 0; next.kind !== 'battle' && i < 20; i++)
        next = story.next(life, lost);
      if (next.kind !== 'battle')
        throw new Error('the runner never dealt the next battle');
      return next.battle;
    };
    const again = Match.story(
      'ryuko',
      nextBattle(
        Math.trunc((one.hp * lifeOf(one.who)) / one.maxHp),
        match.lost,
      ),
    );
    // The new battle seats only its own natives: no summon survived, every
    // per-fighter array aligned, no summon's null slot, no effect beyond
    // the natives.
    expect(again.fighters).not.toContain(ally);
    expect(again.natives).toEqual(again.fighters);
    const arr = arrays(again);
    aligned(again, again.fighters.length, PER_FIGHTER);
    expect(arr.cpus).toHaveLength(again.fighters.length);
    // Every fighter past the 1P holds its slot, a waiting reinforcement's
    // living in waits until it enters (the 1P holds no slot record) — a
    // summon would hold neither.
    expect(
      arr.slots.every(
        (slot, i) => i === 0 || slot !== null || arr.waits[i] !== null,
      ),
    ).toBe(true);
    for (let t = 0; t < 10; t++) again.step();
    expect(again.effects.every((e) => e.owner < again.fighters.length)).toBe(
      true,
    );
  });
});
