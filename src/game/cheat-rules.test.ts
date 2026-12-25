// The HPA-972 Match rules: round 1's starting EN, the EN gain assignment,
// the 1P low-life line with its damage cut, the verified low-HP super gates
// (both predicate directions and SIN's/SOU's idle lines), B.R.'s No partner
// re-seating with its per-kill awards, and the live Enemy HP bars option.
import { describe, expect, it } from 'vitest';
import { DEFAULT_CHEATS } from './cheats';
import type { CheatOptions } from './cheats';
import { script } from './animations';
import type { ObjectKey } from './animations';
import {
  CHARACTERS,
  desperationOf,
  lifeOf,
  stocksOf,
  superGateOf,
  SUPER_GATES,
} from './characters';
import type { Who } from './characters';
import { brAnotherStages } from './br-another';
import { Match } from './match';
import type { Fighter } from './matchTypes';
import { scenarioOf } from './story';
import type { Battle, Slot } from './story';
import { enter, named, playing, RYUKO, strike } from './testing';
import { StandingVM } from './standing';

const cheats = (fields: Partial<CheatOptions> = {}): CheatOptions => ({
  ...DEFAULT_CHEATS,
  ...fields,
});

// Ryuko's first story battle lends its slots to these tests, as the
// cheat-option tests in match.test.ts do.
const STORY_FIRST = scenarioOf('ryuko')[0] as Battle;
const storySlot = (fields: Partial<Slot> = {}): Slot => ({
  ...STORY_FIRST.slots[0]!,
  ...fields,
});
const storyBattle = (fields: Partial<Battle> = {}): Battle => ({
  ...STORY_FIRST,
  slots: [storySlot(), null, null, null, null, null, null],
  ...fields,
});
// Plays a match to the fight's first tick.
const toFight = (match: Match) => {
  while (match.roundTicks <= match.fightTick) match.step();
};
// Ends a round by emptying `losers`' life, stepping into the next round.
const finishRound = (match: Match, ...losers: number[]) => {
  for (const i of losers) match.fighters[i].hp = 0;
  const { round } = match;
  for (let t = 0; t < 5000 && match.round === round; t++) match.step();
};
function ticks(
  match: Match,
  count: number,
  input: Record<string, boolean> = {},
) {
  for (let i = 0; i < count; i++) match.step(input);
}

describe('starting EN (HPA-972)', () => {
  it('grants cap − 1 stock and no power on practice’s first active tick', () => {
    const match = new Match();
    match.useCheats(cheats({ enabled: true }));
    expect(match.ticks).toBe(0);
    match.step();
    expect(match.ticks).toBe(1);
    expect(match.fighters[0]).toMatchObject({ stock: 2, power: 0 });
    // The dummy keeps its native seat: no stock and no grant.
    expect(match.fighters[1].stock).toBe(0);
  });

  it('keeps practice native with the master switch off', () => {
    const match = new Match();
    match.useCheats(cheats({ enabled: false }));
    match.step();
    expect(match.fighters[0].stock).toBe(0);
  });

  it('grants once when a pre-FIGHT KO picks the result on the first tick', () => {
    // SHIN-Z's VS start KO empties his life before FIGHT: the round then
    // picks its result on the first active tick and `ticks` freezes at 1
    // — the grant must not keep rewriting EN under the celebration.
    const match = new Match();
    match.useCheats(cheats({ enabled: true }));
    match.fighters[1].hp = 0;
    match.step();
    expect(match.ticks).toBe(1);
    expect(match.fighters[0]).toMatchObject({ stock: 2, power: 0 });
    match.fighters[0].stock = 0;
    for (let t = 0; t < 5; t++) match.step();
    expect(match.fighters[0].stock).toBe(0);
  });

  it.each([
    ['Vs. CPU', new Match('cpu', true, 0, ['ryuko', 'zoma'])],
    ['Vs. single', new Match('cpu', true, 0, ['ryuko', 'zoma'], 'court', true)],
    ['story', Match.story('ryuko', storyBattle())],
  ] as const)(
    '%s grants on round 1’s first active tick after the intro',
    (_label, match) => {
      match.useCheats(cheats({ enabled: true }));
      // The fight tick itself is the first active one: the grant is in.
      toFight(match);
      expect(match.ticks).toBe(1);
      expect(match.fighters[0]).toMatchObject({ stock: 2, power: 0 });
    },
  );

  it('grants whatever the intro length, different letterings alike', () => {
    for (const letterings of [3, 2, 0]) {
      const match = Match.story('ryuko', storyBattle({ letterings }));
      match.useCheats(cheats({ enabled: true }));
      toFight(match);
      expect(match.ticks).toBe(1);
      expect(match.fighters[0]).toMatchObject({ stock: 2, power: 0 });
    }
  });

  it('follows the EN cap: 10 stocks grant 9, one stock grants none', () => {
    for (const [playerMaxEn, stock] of [
      [1000, 9],
      [100, 0],
    ] as const) {
      const match = new Match();
      match.useCheats(cheats({ enabled: true, playerMaxEn }));
      match.step();
      expect(match.fighters[0]).toMatchObject({ stock, power: 0 });
    }
  });

  it('lets Unlimited EN refill over the grant in the same tick', () => {
    const match = new Match();
    match.useCheats(cheats({ enabled: true, unlimitedEn: true }));
    match.step();
    expect(match.fighters[0]).toMatchObject({ stock: 3, power: 0 });
  });

  it('keeps later rounds on the native carryover', () => {
    const match = new Match('cpu', true, 0, ['ryuko', 'zoma']);
    match.useCheats(cheats({ enabled: true, playerMaxEn: 600 }));
    toFight(match);
    expect(match.ticks).toBe(1);
    // Round 1 grants cap − 1: five of six.
    expect(match.fighters[0].stock).toBe(5);
    // A full bar carries into round 2: no second grant follows. The
    // intro's native 開始時 recharge runs on the carried EN — a −300
    // drain, then +2 a tick for 100 ticks through the snapshot's ×2.5
    // gain, which refills the surviving half back to the cap. A fresh
    // grant would hold cap − 1 instead of the cap.
    match.fighters[0].stock = 6;
    match.fighters[0].power = 0;
    finishRound(match, 1);
    expect(match.round).toBe(2);
    toFight(match);
    expect(match.ticks).toBe(1);
    expect(match.fighters[0]).toMatchObject({ stock: 6, power: 0 });
    // The master off keeps the whole path native: the carried three
    // stocks drain to none and recharge to the source's two.
    const native = new Match('cpu', true, 0, ['ryuko', 'zoma']);
    native.useCheats(cheats({ enabled: false }));
    toFight(native);
    native.fighters[0].stock = 3;
    native.fighters[0].power = 0;
    finishRound(native, 1);
    toFight(native);
    expect(native.fighters[0]).toMatchObject({ stock: 2, power: 0 });
  });
});

describe('EN gain assignment (HPA-972)', () => {
  it('assigns 1P’s gain from the effective cap, never stacked', () => {
    for (const [playerMaxEn, gain] of [
      [100, 1],
      [300, 1],
      [500, 2],
      [600, 2.5],
      [1000, 4.5],
    ] as const) {
      const match = new Match();
      match.useCheats(cheats({ enabled: true, playerMaxEn }));
      expect(match.fighters[0].maxStock).toBe(playerMaxEn / 100);
      expect(match.fighters[0].enGainMultiplier).toBe(gain);
    }
  });

  it('assigns native high-stock enemies ×2 and ×2.5 at default settings', () => {
    for (const [who, gain] of [
      ['ryuko', 1],
      ['zenka', 2],
      ['shinz', 2.5],
    ] as const) {
      const match = new Match('practice', false, 0, ['ryuko', who]);
      match.useCheats(cheats({ enabled: true }));
      expect(match.fighters[1].maxStock).toBe(stocksOf(who));
      expect(match.fighters[1].enGainMultiplier).toBe(gain);
    }
  });

  it('keeps a tough five-stock seat at ×2, and caps its stocks at ten', () => {
    const seat = (multiplier: number) => {
      const match = Match.story(
        'ryuko',
        storyBattle({
          slots: [
            storySlot({ tough: true }),
            null,
            null,
            null,
            null,
            null,
            null,
          ],
        }),
      );
      match.useCheats(
        cheats({ enabled: true, enemyStocksMultiplier: multiplier }),
      );
      return match.fighters[1];
    };
    // ZAKU's route base: ×2 life at the five-stock cap, whose gain is ×2 —
    // never ×4 from stacking onto the route's own ×2.
    expect(seat(1)).toMatchObject({
      maxHp: 400,
      hp: 400,
      maxStock: 5,
      enGainMultiplier: 2,
    });
    // ×2 stocks caps at min(10, 5 × 2), whose gain is ×4.5.
    expect(seat(2)).toMatchObject({ maxStock: 10, enGainMultiplier: 4.5 });
  });

  it('caps a native six-stock enemy’s stocks at ten under ×3', () => {
    const match = new Match('practice', false, 0, ['ryuko', 'shinz']);
    match.useCheats(cheats({ enabled: true, enemyStocksMultiplier: 3 }));
    expect(match.fighters[1]).toMatchObject({
      maxStock: 10,
      enGainMultiplier: 4.5,
    });
  });

  it('seats allies by Partner HP ×, at their own gain', () => {
    const match = Match.story(
      'ryuko',
      storyBattle({
        slots: [
          storySlot(),
          storySlot({ flags: 0x201 }),
          null,
          null,
          null,
          null,
          null,
        ],
      }),
    );
    match.useCheats(cheats({ enabled: true, partnerHpMultiplier: 2 }));
    const [, enemy, ally] = match.fighters;
    // ZAKU's 200 × 2 as the 1P's ally, with its native one-stock gain.
    expect(ally).toMatchObject({
      maxHp: 400,
      hp: 400,
      maxStock: 1,
      enGainMultiplier: 1,
    });
    // The enemy keeps its own multiplier path.
    expect(enemy).toMatchObject({ maxHp: 200, enGainMultiplier: 1 });
  });

  it('retains the native gains, the tough ×2 included, with the master off', () => {
    const practice = new Match('practice', false, 0, ['ryuko', 'zenka']);
    practice.useCheats(cheats({ enabled: false }));
    expect(practice.fighters[1].enGainMultiplier).toBe(1);
    const story = Match.story(
      'ryuko',
      storyBattle({
        slots: [storySlot({ tough: true }), null, null, null, null, null, null],
      }),
    );
    story.useCheats(cheats({ enabled: false, enemyStocksMultiplier: 5 }));
    expect(story.fighters[1]).toMatchObject({
      maxStock: 5,
      enGainMultiplier: 2,
    });
  });

  it('seats a reseated enemy at its own cap when carried stocks overfill it', () => {
    // TEAM VS's next round hands the outgoing fighter's stocks to the next
    // member; SHIN-Z's six-stock cap (ten at ×2) would seat PAC-HELO, a
    // one-stock fighter capped at two, with eight. The seat switch
    // reconciles: the stock drops to the cap and a full gauge's power
    // empties as addPower leaves it.
    const match = Match.team(
      [
        ['ryuko', 'zoma', 'kiki'],
        ['shinz', 'pachelo', 'golf'],
      ],
      'court',
    );
    match.useCheats(cheats({ enabled: true, enemyStocksMultiplier: 2 }));
    match.fighters[1]!.stock = 8;
    match.fighters[1]!.power = 50;
    finishRound(match, 1);
    expect(match.fighters[1]).toMatchObject({
      who: 'pachelo',
      maxStock: 2,
      stock: 2,
      power: 0,
    });
    // An under-cap gauge keeps its power across the same switch.
    const second = Match.team(
      [
        ['ryuko', 'zoma', 'kiki'],
        ['shinz', 'pachelo', 'golf'],
      ],
      'court',
    );
    second.useCheats(cheats({ enabled: true, enemyStocksMultiplier: 2 }));
    second.fighters[1]!.stock = 1;
    second.fighters[1]!.power = 40;
    finishRound(second, 1);
    expect(second.fighters[1]).toMatchObject({
      who: 'pachelo',
      maxStock: 2,
      stock: 1,
      power: 40,
    });
  });

  it('recomputes, never compounds, on the next round’s re-seat', () => {
    const match = new Match('cpu', true, 0, ['ryuko', 'shinz']);
    match.useCheats(cheats({ enabled: true, playerMaxEn: 600 }));
    expect(match.fighters[0].enGainMultiplier).toBe(2.5);
    expect(match.fighters[1].enGainMultiplier).toBe(2.5);
    finishRound(match, 1);
    expect(match.round).toBe(2);
    toFight(match);
    expect(match.fighters[0].enGainMultiplier).toBe(2.5);
    expect(match.fighters[1].enGainMultiplier).toBe(2.5);
  });
});

describe('low-life line and damage cut (HPA-972)', () => {
  // Punches 1P once at `hp` under `fields`: the practice partner strikes.
  const punched = (hp: number, fields: Partial<CheatOptions> = {}) => {
    const match = new Match();
    match.useCheats(cheats({ enabled: true, ...fields }));
    const [one, dummy] = match.fighters;
    dummy.x = one.x + 200;
    one.hp = hp;
    strike(match, dummy, RYUKO.punch);
    ticks(match, 2);
    return one.hp;
  };
  // Punches the fighter at index `victim` once, from the other side.
  const punchedAt = (
    victim: 0 | 1,
    hp: number,
    fields: Partial<CheatOptions> = {},
  ) => {
    const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    match.useCheats(cheats({ enabled: true, ...fields }));
    const [one, dummy] = match.fighters;
    dummy.x = one.x + 200;
    (match.fighters[victim] as Fighter).hp = hp;
    strike(match, victim === 0 ? dummy : one, RYUKO.punch);
    ticks(match, 2);
    return match.fighters[victim].hp;
  };

  it('keeps the native 30% line and reduction at the defaults', () => {
    // Ryuko's punch 1 lands 10: at 152 (≤153) it shrinks to 6, at 154 it
    // lands whole.
    expect(punched(152)).toBe(146);
    expect(punched(154)).toBe(144);
    expect(punchedAt(1, 152)).toBe(146);
  });

  it('moves every fighter’s reduction line with the Low HP line', () => {
    // 60% of the effective maximum: the reduction now reaches 306.
    expect(punched(306, { lowHpLine: 60 })).toBe(300);
    expect(punched(308, { lowHpLine: 60 })).toBe(298);
    // The opponent's own line moves too: at 306 of its 510 the mark is
    // 306, so the punch shrinks to 6; one above the line lands whole.
    expect(punchedAt(1, 306, { lowHpLine: 60 })).toBe(300);
    expect(punchedAt(1, 308, { lowHpLine: 60 })).toBe(298);
    // A line of 0 never reduces, on either seat.
    expect(punched(152, { lowHpLine: 0 })).toBe(142);
    expect(punchedAt(1, 152, { lowHpLine: 0 })).toBe(142);
  });

  it('scales every fighter’s mark by its own effective maximum', () => {
    // The hostile dummy's ×2 bar: the 60% line reads 612 of 1020, with
    // the truncation boundary at the mark itself.
    expect(punchedAt(1, 612, { lowHpLine: 60, enemyHpMultiplier: 2 })).toBe(
      606,
    );
    expect(punchedAt(1, 613, { lowHpLine: 60, enemyHpMultiplier: 2 })).toBe(
      603,
    );
    expect(punchedAt(1, 614, { lowHpLine: 60, enemyHpMultiplier: 2 })).toBe(
      604,
    );
  });

  it('scales the reduction by Damage cut ×, capped at 99.9% by default', () => {
    // ×0 keeps every point whole at the line.
    expect(punched(152, { playerDamageCutMultiplier: 0 })).toBe(142);
    // ×2.5 on Ryuko's native 40% reaches the default 99.9% cap: the kept
    // 0.1% truncates to no whole point, so the native floor takes one.
    expect(punched(152, { playerDamageCutMultiplier: 2.5 })).toBe(151);
    expect(punched(10, { playerDamageCutMultiplier: 2.5 })).toBe(9);
    // ×1 stays the native 60%.
    expect(punched(152, { playerDamageCutMultiplier: 1 })).toBe(146);
    // The enemy seat reads the enemy scale, independently of the player's.
    expect(punchedAt(1, 152, { enemyDamageCutMultiplier: 0 })).toBe(142);
    expect(punchedAt(1, 152, { enemyDamageCutMultiplier: 5 })).toBe(151);
    expect(punchedAt(1, 10, { enemyDamageCutMultiplier: 5 })).toBe(9);
    expect(punchedAt(1, 152, { playerDamageCutMultiplier: 5 })).toBe(146);
    expect(punched(152, { enemyDamageCutMultiplier: 5 })).toBe(146);
  });

  it('lets the Damage cut cap tune the reduction without reaching 100%', () => {
    // A 20% cap holds Ryuko's native 40% cut to 20%: 8 of 10 kept.
    expect(punched(152, { playerDamageCutCap: 20 })).toBe(144);
    // 0% removes the cut even under a high multiplier. 99.9% is the hard
    // cap — even a stored 100 clamps to it — so the kept 0.1% truncates
    // to no whole point and the native floor takes one.
    expect(
      punched(152, { playerDamageCutMultiplier: 5, playerDamageCutCap: 0 }),
    ).toBe(142);
    expect(
      punched(152, { playerDamageCutMultiplier: 5, playerDamageCutCap: 99.9 }),
    ).toBe(151);
    expect(
      punched(152, { playerDamageCutMultiplier: 5, playerDamageCutCap: 100 }),
    ).toBe(151);
    expect(
      punched(10, { playerDamageCutMultiplier: 5, playerDamageCutCap: 99.9 }),
    ).toBe(9);
    // The enemy seat keeps the whole-point floor at its own hard cap too.
    expect(
      punchedAt(1, 152, {
        enemyDamageCutMultiplier: 5,
        enemyDamageCutCap: 99.9,
      }),
    ).toBe(151);
    expect(punchedAt(1, 152, { playerDamageCutCap: 0 })).toBe(146);
  });

  it('truncates fractional-cap damage in tenths without floating-point drift', () => {
    const match = new Match();
    match.useCheats(cheats({ enabled: true, playerDamageCutCap: 14.4 }));
    const [target] = match.fighters;
    target.hp = 152;
    const loseLife = (
      match as unknown as {
        loseLife(target: Fighter, loss: number): number;
      }
    ).loseLife;
    // A 14.4% cut keeps 85.6%: 321 of 375, not 320.999... truncated to 320.
    expect(loseLife.call(match, target, 375)).toBe(321);
  });

  it('keeps an unseated fighter reference native', () => {
    const match = new Match();
    match.useCheats(
      cheats({ enabled: true, lowHpLine: 100, playerDamageCutMultiplier: 5 }),
    );
    const unseated = { ...match.fighters[0] };
    expect(match.lifeLineMark(unseated)).toBe(153);
    expect(match.lossKeptPercent(unseated)).toBe(CHARACTERS.ryuko.scale);
  });

  it('cuts CHUNG’s and ALPHA’s native reductions by the same rule', () => {
    const struck = (
      who: Who,
      hp: number,
      fields: Partial<CheatOptions> = {},
    ) => {
      const match = new Match('practice', false, 0, [who, 'ryuko']);
      match.useCheats(cheats({ enabled: true, ...fields }));
      const [one, dummy] = match.fighters;
      dummy.x = one.x + 200;
      one.hp = hp;
      strike(match, dummy, RYUKO.punch);
      ticks(match, 2);
      return one.hp;
    };
    // CHUNG takes 65%: ×1 keeps 6 of 10, ×2 keeps 3, ×5 hits the 99.9%
    // cap and loses the floor's one point.
    expect(struck('chung', 152)).toBe(146);
    expect(struck('chung', 152, { playerDamageCutMultiplier: 2 })).toBe(149);
    expect(struck('chung', 152, { playerDamageCutMultiplier: 5 })).toBe(151);
    // ALPHA takes 45% at its own 150 line: ×1 keeps 4 of 10, ×2 hits the
    // 99.9% cap and loses one; even a stored 100 cannot leave her untouched.
    expect(struck('alpha', 150)).toBe(146);
    expect(struck('alpha', 150, { playerDamageCutMultiplier: 2 })).toBe(149);
    expect(
      struck('alpha', 150, {
        playerDamageCutMultiplier: 2,
        playerDamageCutCap: 100,
      }),
    ).toBe(149);
    // A mid cut keeps the native floor: ALPHA at ×1.5 keeps 17.5%, so 1.
    expect(struck('alpha', 150, { playerDamageCutMultiplier: 1.5 })).toBe(149);
    // The enemy seat reads its own scale the same way: CHUNG keeps 6 of
    // 10 at ×1, ALPHA's ×2 capped cut takes one there too.
    const struckAt = (
      who: Who,
      hp: number,
      fields: Partial<CheatOptions> = {},
    ) => {
      const match = new Match('practice', false, 0, ['ryuko', who]);
      match.useCheats(cheats({ enabled: true, ...fields }));
      const [one, victim] = match.fighters;
      victim.x = one.x + 200;
      victim.hp = hp;
      strike(match, one, RYUKO.punch);
      ticks(match, 2);
      return victim.hp;
    };
    expect(struckAt('chung', 152)).toBe(146);
    expect(struckAt('alpha', 150, { enemyDamageCutMultiplier: 2 })).toBe(149);
  });

  it('moves a boss seat by its own maximum and native cut', () => {
    const struck = (hp: number, fields: Partial<CheatOptions> = {}) => {
      const match = new Match('practice', false, 0, ['ryuko', 'shinz']);
      match.useCheats(
        cheats({ enabled: true, enemyHpMultiplier: 2, ...fields }),
      );
      const [one, boss] = match.fighters;
      boss.x = one.x + 200;
      boss.hp = hp;
      strike(match, one, RYUKO.punch);
      ticks(match, 2);
      return boss.hp;
    };
    // SHIN-Z's ×2 bar: the 60% line reads 960 of 1600 — at it the punch
    // shrinks to his 55%-kept share (5 of 10), above it lands whole.
    expect(struck(960, { lowHpLine: 60 })).toBe(955);
    expect(struck(962, { lowHpLine: 60 })).toBe(952);
    // The native line keeps his 55% at the 30% mark of 480: 240 cuts to
    // 5, 482 above it lands whole.
    expect(struck(240)).toBe(235);
    expect(struck(482)).toBe(472);
  });

  it('cuts a summoned ally under its own line and native scale', () => {
    const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
    match.useCheats(cheats({ enabled: true, lowHpLine: 60 }));
    const ally = match.summon('chung', 1)!;
    const [, dummy] = match.fighters;
    dummy.x = ally.x - 200;
    dummy.facing = 1;
    ally.hp = 306;
    strike(match, dummy, RYUKO.punch);
    ticks(match, 2);
    // CHUNG's native 35% cut at ×1: 6 of the 10-point punch, at his own
    // 60% mark of 306.
    expect(ally.hp).toBe(300);
  });

  it('holds practice Low health just under the moved line', () => {
    const match = new Match();
    match.practice.lowHealth = true;
    match.useCheats(
      cheats({ enabled: true, playerHpMultiplier: 2, lowHpLine: 60 }),
    );
    match.step();
    // 60% of 1020 is 612; the native line would hold 305.
    expect(match.fighters[0].hp).toBe(611);
  });

  it('holds practice Low health at 1 HP when the line is 0%', () => {
    const match = new Match();
    match.practice.lowHealth = true;
    match.useCheats(cheats({ enabled: true, lowHpLine: 0 }));
    match.step();
    // The 0% mark is 0: the hold clamps at 1 instead of writing a negative,
    // truthy life.
    expect(match.fighters[0].hp).toBe(1);
  });

  it('reads a non-divisible percent off the scaled maximum exactly', () => {
    const match = new Match();
    match.practice.lowHealth = true;
    match.useCheats(
      cheats({ enabled: true, playerHpMultiplier: 100, lowHpLine: 1 }),
    );
    match.step();
    // 1% of the ×100 bar is 510 — the percent reaches the effective
    // maximum whole, so the hold keeps 509 (a mark truncated before
    // scaling would read 500 and hold 499).
    expect(match.fighters[0].hp).toBe(509);
  });
});

describe('low-HP super gates (HPA-972)', () => {
  // A practice pair at fighting range for the shortcut-key supers.
  const superMatch = () => {
    const match = new Match();
    const [ryuko, target] = match.fighters;
    ryuko.x = 500;
    target.x = 750;
    ryuko.stock = 3;
    return { match, ryuko, target };
  };

  it('tables only real generated life events with values above one', () => {
    for (const [who, gates] of Object.entries(SUPER_GATES)) {
      for (const [key, gate] of Object.entries(gates)) {
        const life = script(key as ObjectKey, who as Who).events.filter(
          (e) => e.op === 'life',
        );
        expect(life, `${who} ${key}`).toHaveLength(1);
        expect(
          life.map((e) =>
            e.op === 'life' ? { below: e.below, value: e.value } : null,
          ),
          `${who} ${key}`,
        ).toEqual([{ below: gate.below, value: gate.value }]);
        expect(gate.value).toBeGreaterThan(1);
        expect(superGateOf(who as Who, key)).toBe(gate);
      }
    }
  });

  it('runs Ryuko’s hidden super at any HP with the option on', () => {
    const above = superMatch();
    above.match.useCheats(cheats({ enabled: true, lowHpSupers: true }));
    above.ryuko.hp = 250;
    above.match.step({ blackRush: true });
    // Native: at 250 (≥153) the axe throw takes the command.
    const native = superMatch();
    native.ryuko.hp = 250;
    native.match.step({ blackRush: true });
    expect(named(native.ryuko)).toBe('axeThrow');
    expect(named(above.ryuko)).toBe('blackRush');
  });

  it('keeps Getter Beam’s desperation form gated without the option', () => {
    const { match, ryuko } = superMatch();
    ryuko.hp = 250;
    match.step({ getterBeam: true });
    // The life check (264, value 153) fails at 250: the beam plays.
    expect(named(ryuko)).toBe('getterBeam');
  });

  it('forces a below:true gate’s jump at any HP', () => {
    const { match, ryuko } = superMatch();
    match.useCheats(cheats({ enabled: true, lowHpSupers: true }));
    ryuko.hp = 250;
    match.step({ getterBeam: true });
    // Forced through the 153 check into G BEAM EVIL (278–280).
    expect(['evilBeam', 'scEvilBeam', 'airEvilBeam']).toContain(named(ryuko));
  });

  it('suppresses the hidden super cancel’s high-HP escape to NO SUPER', () => {
    const run = (fields: Partial<CheatOptions>) => {
      const { match, ryuko } = superMatch();
      match.useCheats(cheats(fields));
      ryuko.hp = 250;
      // Action 254 at offset 9, the hidden super's cancel entry.
      enter(match, ryuko, 254, 1, 9);
      return named(ryuko);
    };
    // Native: at 250 (≥150) the cancel bails to NO SUPER (251).
    expect(run({ enabled: false })).toBe('noSuper');
    expect(run({ enabled: true })).toBe('noSuper');
    // The option suppresses the escape and the cancel plays on: the
    // branch stays the cancel entry, action 254 at offset 9.
    const { match, ryuko } = superMatch();
    match.useCheats(cheats({ enabled: true, lowHpSupers: true }));
    ryuko.hp = 250;
    enter(match, ryuko, 254, 1, 9);
    expect(String(playing(ryuko))).toBe('254+9');
  });

  it('keeps the super gates 1P-only: Zoma’s BOMB conversion is enemy-native', () => {
    // Zoma’s Shin Spark (279, below:false 147) is tabled too, so a seat
    // check can run the same command on both sides of the roster.
    const shinSpark = (
      one: boolean,
      fields: Partial<CheatOptions> = {},
      hp = 400,
    ) => {
      const match = new Match(
        'practice',
        false,
        0,
        one ? ['zoma', 'ryuko'] : ['ryuko', 'zoma'],
      );
      match.useCheats(cheats({ enabled: true, lowHpSupers: true, ...fields }));
      const zoma = match.fighters[one ? 0 : 1];
      zoma.hp = hp;
      zoma.stock = 3;
      match.step();
      match.step();
      if (one) match.step({ blackRush: true });
      else match.step({}, { blackRush: true });
      match.step();
      return String(playing(zoma));
    };
    // Native everywhere: at 400 (≥147) the command jumps Shin Spark into
    // BOMB (222), whatever the seat.
    expect(shinSpark(true, { enabled: false })).toBe('222');
    const native = shinSpark(false, { enabled: false });
    expect(native).toBe('222');
    // The option only ever suppresses the 1P seat's escape (below:false
    // never jumps there): Shin Spark walks on past its check (233).
    expect(shinSpark(true)).toBe('233');
    // An enemy keeps its native conversion — the bypass is 1P-only.
    expect(shinSpark(false)).toBe(native);
    // The enemy seat's threshold moves with the Low HP line all the same:
    // at 60% Zoma's 147 conversion reads 294 of his own bar — 294 still
    // converts to BOMB (222), 293 keeps Shin Spark playing (279).
    expect(shinSpark(false, { lowHpLine: 60 }, 294)).toBe('222');
    expect(shinSpark(false, { lowHpLine: 60 }, 293)).toBe('279');
  });

  it('keeps the any-HP bypass 1P-only while every threshold moves', () => {
    // An enemy Ryuko with the option on: her below:true gate keeps its
    // native direction at 250 — the bypass never forces a non-1P seat.
    const enemy = () => {
      const match = new Match('practice', false, 0, ['ryuko', 'ryuko']);
      const her = match.fighters[1];
      her.stock = 3;
      return { match, her };
    };
    const beam = enemy();
    beam.match.useCheats(cheats({ enabled: true, lowHpSupers: true }));
    beam.her.hp = 250;
    beam.match.step({}, { getterBeam: true });
    expect(named(beam.her)).toBe('getterBeam');
    // Her threshold still moves: at the 60% line the axe-throw gate
    // (below:false 153) reads 306, so 300 keeps the hidden super.
    const axe = enemy();
    axe.match.useCheats(cheats({ enabled: true, lowHpLine: 60 }));
    axe.her.hp = 300;
    axe.match.step({}, { blackRush: true });
    expect(named(axe.her)).toBe('blackRush');
  });

  it('moves the tabled thresholds with the Low HP line', () => {
    const run = (hp: number, lowHpLine: number) => {
      const { match, ryuko } = superMatch();
      match.useCheats(cheats({ enabled: true, lowHpLine }));
      ryuko.hp = hp;
      match.step({ blackRush: true });
      return named(ryuko);
    };
    // 60% doubles the axe-throw threshold 153 → 306.
    expect(run(300, 60)).toBe('blackRush');
    expect(run(400, 60)).toBe('axeThrow');
    // The native line keeps the native threshold.
    expect(run(300, 30)).toBe('axeThrow');
  });

  it('keeps a non-divisible gate threshold exact at a high maximum', () => {
    const run = (hp: number) => {
      const { match, ryuko } = superMatch();
      match.useCheats(
        cheats({ enabled: true, playerHpMultiplier: 100, lowHpLine: 1 }),
      );
      ryuko.hp = hp;
      match.step({ blackRush: true });
      return named(ryuko);
    };
    // 153 × 1/30 of the ×100 bar scales to 510 whole (a mark truncated
    // before scaling would read 500): 505 is under the super, 511 past it.
    expect(run(505)).toBe('blackRush');
    expect(run(511)).toBe('axeThrow');
  });

  it('leaves untabled life checks native under the option', () => {
    const { match, ryuko } = superMatch();
    match.useCheats(cheats({ enabled: true, lowHpSupers: true }));
    // DST's Evil swap (214, value 153) is no super gate: at 400 it must
    // not jump.
    ryuko.hp = 400;
    enter(match, ryuko, RYUKO.dst, 1);
    expect(named(ryuko)).toBe('dst');
    // At 152 the native check still swaps to Evil DST.
    ryuko.hp = 152;
    enter(match, ryuko, RYUKO.dst, 1);
    expect(named(ryuko)).toBe('evilDst');
  });

  it('moves SIN’s idle stance line without ever bypassing it', () => {
    const stance = (life: number, line: number) => {
      const vm = new StandingVM(CHARACTERS.sin.idle);
      vm.life = life;
      vm.lifeMax = 1100;
      vm.lifeNative = 550;
      vm.lifeLine = line;
      for (let t = 0; t < 40 && !vm.ended; t++) vm.tick();
      // The tired loop's images (334–339) show only past the check.
      return vm.events.some((e) => e.image >= 334 && e.image <= 339);
    };
    // SIN's op 0x11 (PC 16, value 165): the tired loop at 330 of the
    // doubled effective maximum, at the native line of 30.
    expect(stance(330, 30)).toBe(true);
    expect(stance(331, 30)).toBe(false);
    // The Low HP line of 60 doubles the mark 330 → 660.
    expect(stance(500, 60)).toBe(true);
    expect(stance(660, 60)).toBe(true);
    expect(stance(661, 60)).toBe(false);
    // A line of 0 closes the stance change entirely.
    expect(stance(100, 0)).toBe(false);
    // The mark truncates once over the whole product, as match.ts's
    // lineScaledMark truncates the same one: a line of 22 puts the mark
    // at exactly 165·22·2 = 7260/30 = 242 — not the 241 the old
    // trunc-then-scale order read off the same numbers.
    expect(stance(242, 22)).toBe(true);
    expect(stance(243, 22)).toBe(false);
  });

  it('moves SOU’s idle stance line the same way', () => {
    const stance = (life: number, line: number) => {
      const vm = new StandingVM(CHARACTERS.sou.idle);
      vm.life = life;
      vm.lifeMax = 960;
      vm.lifeNative = 480;
      vm.lifeLine = line;
      for (let t = 0; t < 40 && !vm.ended; t++) vm.tick();
      // The tired stand shows its image 360 only past the check.
      return vm.events.some((e) => e.image === 360);
    };
    // SOU's op 0x11 (PC 8, value 144) at the native mark.
    expect(stance(288, 30)).toBe(true);
    expect(stance(289, 30)).toBe(false);
    // At 60% the mark 288 doubles to 576.
    expect(stance(400, 60)).toBe(true);
    expect(stance(576, 60)).toBe(true);
    expect(stance(577, 60)).toBe(false);
    expect(stance(100, 0)).toBe(false);
  });

  it('sets every fighter’s idleVM lifeLine before its first tick', () => {
    const match = new Match('practice', false, 0, ['sou', 'sou']);
    match.useCheats(cheats({ enabled: true, lowHpLine: 100 }));
    match.summon('sou', 1);
    const [oneVm, twoVm, summonVm] = match.fighters.map((f, i) =>
      match.idleVM(f, i),
    );
    expect([oneVm.lifeLine, twoVm.lifeLine, summonVm.lifeLine]).toEqual([
      100, 100, 100,
    ]);
    // SOU checks life only on his first idle tick (PC 8): with a 100% line
    // every seat enters the tired stand (image 360) at full HP on tick 1.
    for (let t = 0; t < 40; t++) {
      oneVm.tick();
      twoVm.tick();
      summonVm.tick();
    }
    expect(oneVm.events.some((e) => e.image === 360)).toBe(true);
    expect(twoVm.events.some((e) => e.image === 360)).toBe(true);
    expect(summonVm.events.some((e) => e.image === 360)).toBe(true);
    expect(match.idleLifeLine()).toBe(100);
  });

  it('gives a late summon the snapshot’s Low HP, not the pending values', () => {
    // A summon into a battle whose snapshot is cheat-enabled lends it the
    // Low HP rules, read off its own bar and scale — the battle runs first,
    // so the snapshot is what a mid-fight summon reads, and the pending
    // values would say something else on every setting.
    const cheated = new Match('practice', false, 0, ['sou', 'sou']);
    cheated.useCheats(
      cheats({
        enabled: true,
        partnerHpMultiplier: 2,
        lowHpLine: 60,
        playerDamageCutMultiplier: 3,
        playerDamageCutCap: 20,
        enemyDamageCutMultiplier: 3,
        enemyDamageCutCap: 10,
      }),
    );
    ticks(cheated, 30);
    const ally = cheated.summon('sou', 1)!;
    const hostile = cheated.summon('sou', -1)!;
    expect(ally.maxHp).toBe(960);
    expect(cheated.idleLifeLine()).toBe(60);
    expect(cheated.idleVM(ally).lifeLine).toBe(60);
    expect(cheated.lifeLineMark(ally)).toBe(576);
    // SOU's native 35% cut at ×3 caps at the player side's 20% for the
    // ally and the enemy side's 10% for the hostile summon.
    expect(cheated.lossKeptPercent(ally)).toBe(80);
    expect(cheated.lossKeptPercent(hostile)).toBe(90);

    // A summon into a native battle keeps native Low HP even though its
    // HP follows the pending values alone — the pending ×3 cut and 60%
    // line change neither the line nor the kept share.
    const native = new Match('practice', false, 0, ['sou', 'sou']);
    ticks(native, 30);
    const late = native.summon(
      'sou',
      1,
      cheats({
        enabled: true,
        partnerHpMultiplier: 2,
        lowHpLine: 60,
        playerDamageCutMultiplier: 3,
      }),
    )!;
    expect(late.maxHp).toBe(960);
    expect(native.idleLifeLine()).toBe(30);
    expect(native.idleVM(late).lifeLine).toBe(30);
    expect(native.lifeLineMark(late)).toBe(288);
    expect(native.lossKeptPercent(late)).toBe(CHARACTERS.sou.scale);
  });
});

describe('B.R. No partner (HPA-972)', () => {
  // A regular B.R. ANOTHER battle: pairs of enemies with the route's ally.
  const brMatch = (fields: Partial<CheatOptions> = {}) => {
    const battle = brAnotherStages('masa').stage2!;
    const match = Match.story('masa', battle, 0, undefined, undefined, true);
    match.useCheats(cheats({ enabled: true, ...fields }));
    return { match, battle };
  };

  it('reads the player cut for 1P and a B.R. partner, the enemy cut for hostiles', () => {
    const { match } = brMatch({
      lowHpLine: 100,
      playerDamageCutMultiplier: 5,
      playerDamageCutCap: 20,
      enemyDamageCutMultiplier: 5,
      enemyDamageCutCap: 80,
    });
    const partner = match.fighters.find((f, i) => i && !(f.enemies & 1))!;
    const enemy = match.fighters.find((f, i) => i && f.enemies & 1)!;
    expect(match.lossKeptPercent(match.fighters[0])).toBe(80);
    expect(match.lossKeptPercent(partner)).toBe(80);
    expect(match.lossKeptPercent(enemy)).toBe(20);

    const loseLife = (
      match as unknown as {
        loseLife(target: Fighter, loss: number): number;
      }
    ).loseLife;
    expect(loseLife.call(match, partner, 10)).toBe(8);
  });

  it('re-seats once without the ally at snapshot installation', () => {
    const native = Match.story(
      'masa',
      brAnotherStages('masa').stage2!,
      0,
      undefined,
      undefined,
      true,
    );
    const withAlly = native.fighters.map((f) => f.who);
    const { match } = brMatch({ brNoPartner: true });
    const without = match.fighters.map((f) => f.who);
    // The stage-2 course's real lineup: MASA, six paired regulars and the
    // finale's donated ally (3-TIMES) — everyone in place, the ally gone.
    expect(withAlly).toEqual([
      'masa',
      'sww',
      'gigi',
      'ziro',
      'ogi',
      'yinan',
      'aya',
      'times',
    ]);
    expect(without).toEqual([
      'masa',
      'sww',
      'gigi',
      'ziro',
      'ogi',
      'yinan',
      'aya',
    ]);
    const ally = withAlly.find((who) => !without.includes(who));
    expect(withAlly.filter((who) => who === ally)).toHaveLength(1);
    expect(match.cheats.brNoPartner).toBe(true);
    // The rebuilt 1P sits under the snapshot.
    expect(match.fighters[0].maxHp).toBe(lifeOf('masa'));
    // The route's slot numbers keep their places: exactly one seat drops,
    // the ally's (its mask spares the 1P), and the rest renumber not.
    const seatsOf = (m: Match) => (m as unknown as { seats: number[] }).seats;
    const nativeSeats = seatsOf(native);
    const dropped = nativeSeats.filter((s) => !seatsOf(match).includes(s));
    expect(dropped).toHaveLength(1);
    expect(native.fighters[nativeSeats.indexOf(dropped[0])].enemies & 1).toBe(
      0,
    );
    expect(seatsOf(match)).toEqual(nativeSeats.filter((s) => s !== dropped[0]));
  });

  it('drops every stage-3 ally without moving the five enemies’ seats or watch chain', () => {
    const battle = brAnotherStages('ryuko').stage3;
    expect(battle.slots.filter((slot) => slot!.flags & 0x200)).toHaveLength(3);
    const native = Match.story('ryuko', battle, 0, undefined, undefined, true);
    expect(native.fighters.map((f) => f.who)).toEqual([
      'ryuko',
      'shinz',
      'alpha',
      'dora',
      'zenka',
      'delta',
      'zoma',
      'zmega',
      'rario',
    ]);
    const match = Match.story('ryuko', battle, 0, undefined, undefined, true);
    match.useCheats(cheats({ enabled: true, brNoPartner: true }));
    for (const [i, vm] of match.cpus.entries()) if (i) vm!.input = () => ({});
    // The waiting ZOMA and both immediate partners are the three dropped
    // ally seats; only the 1P and the five bosses remain.
    expect(match.fighters.map((f) => f.who)).toEqual([
      'ryuko',
      'shinz',
      'alpha',
      'dora',
      'zenka',
      'delta',
    ]);
    const internals = (m: Match) =>
      m as unknown as { seats: number[]; slots: (Slot | null)[] };
    const nativeSeats = internals(native).seats;
    const seats = internals(match).seats;
    const dropped = nativeSeats.filter((s) => !seats.includes(s));
    expect(dropped).toEqual([6, 7, 8]);
    for (const seat of dropped)
      expect(native.fighters[nativeSeats.indexOf(seat)].enemies & 1).toBe(0);
    expect(seats).toEqual(nativeSeats.filter((s) => !dropped.includes(s)));
    // The enemy seat numbers and watch indices are the native battle's own:
    // seat 2 watches 1, seat 3 watches 2 and so on to seat 5 watching 4.
    expect(seats.slice(1)).toEqual([1, 2, 3, 4, 5]);
    expect(
      internals(match)
        .slots.slice(1)
        .map((slot) => slot!.watch),
    ).toEqual([0, 1, 2, 3, 4]);
    toFight(match);
    expect(match.fighters.map((f) => f.present)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
    for (const [watched, next] of [
      [match.fighters[1]!, match.fighters[2]!],
      [match.fighters[2]!, match.fighters[3]!],
      [match.fighters[3]!, match.fighters[4]!],
      [match.fighters[4]!, match.fighters[5]!],
    ] as const) {
      watched.hp = desperationOf(watched.who);
      match.step();
      expect(next.present, `${next.who} at the mark`).toBe(false);
      watched.hp = desperationOf(watched.who) - 1;
      match.step();
      expect(next.present, `${next.who} below the mark`).toBe(true);
      watched.hp = watched.maxHp;
    }
    expect(match.fighters).toHaveLength(6);
  });

  it('leaves no duplicated pre-fight objects', () => {
    const { match } = brMatch({ brNoPartner: true });
    expect(match.effects).toHaveLength(0);
    // Only the re-held KGT 13 opening object.
    expect((match as unknown as { kgt: unknown[] }).kgt).toHaveLength(1);
  });

  it('keeps the native story seating with the option off', () => {
    const { match, battle } = brMatch();
    const expected = battle.slots.filter(Boolean).length + 1;
    expect(match.fighters).toHaveLength(expected);
    expect(match.fighters.map((f) => f.who)).toEqual(
      Match.story('masa', battle, 0, undefined, undefined, true).fighters.map(
        (f) => f.who,
      ),
    );
  });

  it('only ever touches a B.R. battle', () => {
    const battle = storyBattle({
      slots: [
        storySlot(),
        storySlot({ flags: 0x201 }),
        null,
        null,
        null,
        null,
        null,
      ],
    });
    const match = Match.story('ryuko', battle);
    match.useCheats(cheats({ enabled: true, brNoPartner: true }));
    // The regular story keeps its ally.
    expect(match.fighters).toHaveLength(3);
  });

  // A forced KO queues the same lose action a hit's KO does (dora.test.ts);
  // `caught` stays unset, so nobody scores it unless a test names the
  // striker. The award slot seats first, so the victim is fighters[1].
  const ko = (
    br: boolean,
    flags: number,
    fields: Partial<CheatOptions> = {},
    striker: '1p' | 'other' | null = null,
  ) => {
    const match = Match.story(
      'ryuko',
      storyBattle({
        slots: [
          storySlot({ flags, life: 100, power: 100 }),
          striker === 'other' ? storySlot() : null,
          null,
          null,
          null,
          null,
          null,
        ],
      }),
      0,
      undefined,
      undefined,
      br,
    );
    match.useCheats(cheats({ enabled: true, ...fields }));
    const [one, victim, other] = match.fighters;
    // A near-empty bar and gauge make both awards visible: the life share
    // moves the bar, and the power fills stock 1 without capping out.
    one.hp = 100;
    one.stock = 0;
    one.power = 0;
    if (striker === '1p') victim.caught = one;
    // A striker-directed award can name another native — a second slot
    // seats it, emptied for the same readout.
    if (striker === 'other' && other) {
      other.hp = 100;
      other.stock = 0;
      other.power = 0;
      victim.caught = other;
    }
    victim.hp = 0;
    (match as unknown as { knockOut(f: Fighter): void }).knockOut(victim);
    // 'other' reads the striker's outcome; every other case reads the 1P's.
    const paid = striker === 'other' ? other! : one;
    return [paid.hp, paid.power, paid.stock] as const;
  };

  it('replaces only a B.R. kill award paid to the 1P', () => {
    // The source award pays 100 native life and 100 power to the 1P: the
    // life share lifts 100 to 200, and the power fills stock 1 at the
    // ×1 gain of its native one-stock cap.
    expect(ko(true, 0x80)).toEqual([200, 0, 1]);
    // A positive HP override replaces the life award with its own share:
    // 255 native units on Ryuko's bar at the default multipliers.
    expect(ko(true, 0x80, { brHpPerKill: 255 })).toEqual([355, 0, 1]);
    // Zero skips the gain entirely (lifeAmountOf(0) would force 1); the
    // EN award stands.
    expect(ko(true, 0x80, { brHpPerKill: 0 })).toEqual([100, 0, 1]);
    // The EN override replaces the power award; zero skips it.
    expect(ko(true, 0x80, { brEnPerKill: 250 })).toEqual([200, 50, 2]);
    expect(ko(true, 0x80, { brEnPerKill: 0 })).toEqual([200, 0, 0]);
    // A striker-directed award (bits 2) the 1P struck is the 1P's own —
    // the recipient, not the destination flag, keys the override.
    expect(ko(true, 0x100, { brHpPerKill: 0, brEnPerKill: 0 }, '1p')).toEqual([
      100, 0, 0,
    ]);
    expect(ko(true, 0x100, { brHpPerKill: 255 }, '1p')).toEqual([355, 0, 1]);
  });

  it('keeps the source award outside B.R. and for other recipients', () => {
    // The same overrides outside a B.R. route: the native award stands.
    expect(ko(false, 0x80, { brHpPerKill: 0, brEnPerKill: 0 })).toEqual([
      200, 0, 1,
    ]);
    // A B.R. award paid to a striker that isn't the 1P keeps the source
    // amounts: it collects its own 100-life share and stock fill.
    expect(
      ko(true, 0x100, { brHpPerKill: 0, brEnPerKill: 0 }, 'other'),
    ).toEqual([200, 0, 1]);
    // The master off keeps the source award whatever the overrides.
    expect(ko(true, 0x80, { enabled: false })).toEqual([200, 0, 1]);
  });

  it('gives a summon a seat no native of the battle can hold without leaking its palette into held', () => {
    const held = [0, -1, -1, -1, -1, -1, -1, -1];
    const battle = brAnotherStages('masa').stage2!;
    const match = Match.story('masa', battle, 0, held, undefined, true);
    match.useCheats(cheats({ enabled: true, brNoPartner: true }));
    const heldBefore = [...held];
    const ally = match.summon('shinz', 1, cheats())!;
    const seats = (match as unknown as { seats: number[] }).seats;
    // The natives keep every original seat — including the dropped ally's
    // seat number, which stays theirs and empty.
    expect(seats.slice(0, -1)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(ally).toBe(match.fighters.at(-1));
    expect(seats.at(-1)).toBeGreaterThan(battle.slots.length);
    const bySeat = (
      match as unknown as { bySeat: (seat: number) => Fighter | undefined }
    ).bySeat;
    expect(bySeat.call(match, battle.slots.length)).toBeUndefined();
    // The summon gets its story palette without mutating the shared held
    // array, so later rounds and later battles never shift off it.
    expect(held).toEqual(heldBefore);
    expect(match.palettes).toHaveLength(match.fighters.length);
    expect(match.palettes.at(-1)).toBeGreaterThan(0);
  });

  it('restores held before reseating so a dropped immediate ally’s palette never lingers', () => {
    const held = [0, -1, -1, -1, -1, -1, -1, -1];
    // Seat 1 is an immediate ally (takes palette 1 in the constructor);
    // seat 2 is an immediate enemy (would be pushed to palette 2 unless
    // reseatWithoutAlly restores held first).
    const battle = storyBattle({
      slots: [
        storySlot({ flags: 0x201 }),
        storySlot(),
        null,
        null,
        null,
        null,
        null,
      ],
    });
    const match = Match.story('ryuko', battle, 0, held, undefined, true);
    expect(held.slice(0, 3)).toEqual([0, 1, 2]);
    match.useCheats(cheats({ enabled: true, brNoPartner: true }));
    // Seat 1's stale entry is restored to −1, and seat 2 takes palette 1.
    expect(held.slice(0, 3)).toEqual([0, -1, 1]);
    expect(match.palettes).toEqual([0, 1]);
  });

  it('prefers the battle’s enabled cheat snapshot over pending cheats when summoning', () => {
    const match = new Match();
    match.useCheats(cheats({ enabled: true, enemyHpMultiplier: 2 }));
    const foe = match.summon(
      'zoma',
      -1,
      cheats({ enabled: true, enemyHpMultiplier: 5 }),
    )!;
    expect(foe.maxHp).toBe(lifeOf('zoma') * 2);
  });
});

describe('summoned strikers and native outcomes (HPA-972)', () => {
  // Plays to the fight, seats the striker `seat` names (a summon's index
  // for these tests), then KO's a native through knockOut with `caught`
  // naming the striker, and returns the winner the controller settles on.
  const koWinner = (
    battle: Battle,
    seat: (match: Match) => number,
    victim: number,
  ): { match: Match; winner: string | null } => {
    const match = Match.story('ryuko', battle);
    toFight(match);
    match.fighters[victim]!.caught = match.fighters[seat(match)]!;
    match.fighters[victim]!.hp = 0;
    (match as unknown as { knockOut(f: Fighter): void }).knockOut(
      match.fighters[victim]!,
    );
    for (let t = 0; t < 500 && !match.winner; t++) match.step();
    return { match, winner: match.winner };
  };

  it('a summoned enemy’s KO of the 1P still loses the battle', () => {
    // The lone native enemy scores the striker's KO points (koScorer 0),
    // so the natives-only outcome checks read a beaten 1P as a loss —
    // never the draw or win a stranded summon score would leave.
    const { match, winner } = koWinner(
      storyBattle({ koScorer: 0, koPoints: 100 }),
      (m) => m.fighters.indexOf(m.summon('zoma', -1, cheats())!),
      0,
    );
    expect(match.fighters[0]!.hp).toBe(0);
    expect(match.fighters[2]!.points).toBe(0);
    expect(match.natives.some((f) => f.points >= 100)).toBe(true);
    expect(winner).toBe('opponent');
  });

  it('a summoned ally’s KO of the lone enemy still wins the battle', () => {
    // The step scores its KO to the striker (scorer 0): the summon's kill
    // lands on the 1P, whose 100 points end the round as a win.
    const { match, winner } = koWinner(
      storyBattle({
        slots: [
          storySlot({ scorer: 0, points: 100 }),
          null,
          null,
          null,
          null,
          null,
          null,
        ],
      }),
      (m) => m.fighters.indexOf(m.summon('shinz', 1, cheats())!),
      1,
    );
    expect(match.fighters[1]!.hp).toBe(0);
    expect(match.fighters[2]!.points).toBe(0);
    expect(match.fighters[0]!.points).toBe(100);
    expect(winner).toBe('player');
  });

  it('a falling summon takes no seat award, a native striker bonus passes it by', () => {
    // An award configured for the 1P (bits 7–8 = 1, 100 life and power)
    // pays nothing when the fallen fighter is a summon — and a summon's
    // own points stay empty either way.
    const match = Match.story(
      'ryuko',
      storyBattle({
        slots: [
          storySlot({ flags: 0x80, life: 100, power: 100 }),
          null,
          null,
          null,
          null,
          null,
          null,
        ],
      }),
    );
    toFight(match);
    const one = match.fighters[0]!;
    one.hp = 100;
    one.stock = 0;
    one.power = 0;
    const ally = match.summon('shinz', 1, cheats())!;
    ally.caught = one;
    ally.hp = 0;
    (match as unknown as { knockOut(f: Fighter): void }).knockOut(ally);
    expect(ally.downed).toBe(true);
    expect([one.hp, one.power, one.stock]).toEqual([100, 0, 0]);
    expect(match.fighters.every((f) => f.points === 0)).toBe(true);
    // A native victim killed by a summon scores through the natives (the
    // 1P here), but the striker's own award share (bits 7–8 = 2) passes
    // the summon by: no life or power lands anywhere.
    const second = Match.story(
      'ryuko',
      storyBattle({
        slots: [
          storySlot({ flags: 0x100, life: 100, power: 100, scorer: 1 }),
          null,
          null,
          null,
          null,
          null,
          null,
        ],
      }),
    );
    toFight(second);
    const foe = second.summon('zoma', -1, cheats())!;
    const victim = second.fighters[1]!;
    victim.caught = foe;
    const before = [
      second.fighters[0]!.hp,
      second.fighters[0]!.power,
      second.fighters[0]!.stock,
      foe.hp,
    ];
    victim.hp = 0;
    (second as unknown as { knockOut(f: Fighter): void }).knockOut(victim);
    const one2 = second.fighters[0]!;
    expect([one2.hp, one2.power, one2.stock, foe.hp]).toEqual(before);
    expect(one2.points).toBe(0);
  });

  it('moves an arriving story seat off a summon’s palette', () => {
    // A summoned partner ZAKU takes palette 2; the enemy ZAKU waiting at
    // seat 2 must not arrive in the same colours.
    const match = Match.story(
      'ryuko',
      storyBattle({
        slots: [
          storySlot({ player: 35 }),
          storySlot({ flags: 4, watch: 1, below: 153, player: 34 }),
          null,
          null,
          null,
          null,
          null,
        ],
      }),
    );
    toFight(match);
    const arrival = match.fighters[2]!;
    expect(arrival).toMatchObject({ who: 'zaku', present: false });
    const ally = match.summon('zaku', 1, cheats({ enabled: true }))!;
    const summonPalette = match.palettes[3]!;
    match.fighters[1]!.hp = 152;
    match.step();
    expect(arrival).toMatchObject({ who: ally.who, present: true });
    expect(match.palettes[2]).not.toBe(summonPalette);
  });

  it('does not stack a losing summon’s KO stop over the story celebration', () => {
    const match = Match.story(
      'ryuko',
      storyBattle({
        slots: [
          storySlot({ scorer: 0, points: 100 }),
          null,
          null,
          null,
          null,
          null,
          null,
        ],
      }),
    );
    toFight(match);
    const [one, native] = match.fighters;
    const summons = [
      match.summon('zoma', -1, cheats({ enabled: true }))!,
      match.summon('kiki', -1, cheats({ enabled: true }))!,
    ];
    native!.caught = one!;
    native!.hp = 0;
    // The count opens at the KO, so the native's own entry effects land in
    // it — PC 607's ten-tick stop on the others and PC 606's ten on global
    // 6 — before its KO Normal's 40-tick hold and 40-freeze at age 5; each
    // losing summon then plays its result without adding another stop or
    // freeze of its own.
    let holds = 0;
    let stops = 0;
    let freezes = 0;
    let stopped = 0;
    let frozen = 0;
    let last = one!.hitStop;
    let lastFreeze = match.freeze;
    // Additions can stack on one tick, where a rising read counts once:
    // `stopped` sums the stop `pause` puts on the 1P, and `frozen` each
    // step's freeze addition — global 6 counts down one a step after the
    // additions land, so a positive swing of d means d + 1 was added.
    const spied = match as unknown as {
      pause(f: Fighter, ticks: number): void;
    };
    const pause = spied.pause.bind(match);
    spied.pause = (f, ticks) => {
      if (f === one) stopped += ticks;
      pause(f, ticks);
    };
    const tick = () => {
      match.step();
      if (one!.hitStop - last >= 30) holds++;
      if (one!.hitStop > last) stops++;
      last = one!.hitStop;
      const swing = match.freeze - lastFreeze;
      if (swing > 0) {
        freezes++;
        frozen += swing + 1;
      }
      lastFreeze = match.freeze;
    };
    (match as unknown as { knockOut(f: Fighter): void }).knockOut(native!);
    for (let t = 0; t < 30 && !match.winner; t++) tick();
    expect(match.winner).toBe('player');
    for (let t = 0; t < 120; t++) tick();
    // Each losing summon still plays its KO fall — landed by the
    // window's end once no stop chains behind it.
    expect(
      summons.every((f) => f.action === 'down' || f.action === 'koLand'),
    ).toBe(true);
    expect(holds).toBe(1);
    expect(stops).toBe(2);
    expect(freezes).toBe(2);
    // Totals catch additions stacked on a counted tick: the ten-tick stop
    // and the 40-hold on the 1P, and the 10- plus 40-freeze on global 6.
    expect(stopped).toBe(50);
    expect(frozen).toBe(50);
  });

  it('keeps the story HUD on the natives when the 1P strikes a summon', () => {
    // The enemy index the opponent HUD reads (`rival`) names native seats
    // only: a 1P box meeting a summon marks nothing, and the lone-native
    // fallback hands a stale mark straight back to the story opponent.
    const match = Match.story('ryuko', storyBattle());
    toFight(match);
    const [one, native] = match.fighters;
    const summon = match.summon('zoma', -1, cheats())!;
    match.cpus[match.fighters.indexOf(summon)] = null;
    native!.x = 1500;
    summon.x = one!.x + 120;
    for (let t = 0; t < 30 && summon.caught !== one; t++)
      match.step({ punch: t === 0 });
    expect(summon.caught).toBe(one);
    expect(match.rival).toBe(native);
    match.enemy = match.fighters.indexOf(summon);
    match.step();
    expect(match.rival).toBe(native);
  });
});

describe('live enemy bars (HPA-972)', () => {
  it('shows a hostile’s bar only while the option is on, without cheats', () => {
    const match = new Match();
    expect(match.lifeBars).toHaveLength(0);
    match.practice.enemyBars = true;
    expect(match.lifeBars).toEqual([match.fighters[1]]);
    match.fighters[1].hp = 0;
    expect(match.lifeBars).toHaveLength(0);
  });

  it('keeps the story allies’ bars and adds the option’s enemies', () => {
    const match = Match.story(
      'ryuko',
      storyBattle({
        slots: [
          storySlot({ flags: 0x201 }),
          storySlot(),
          null,
          null,
          null,
          null,
          null,
        ],
      }),
    );
    // The ally's slot sets the bar bit; the hostile does not show.
    expect(match.lifeBars).toEqual([match.fighters[1]]);
    match.practice.enemyBars = true;
    expect(match.lifeBars).toEqual([match.fighters[1], match.fighters[2]]);
  });

  it('bars a living summoned ally with the option off or on, a summoned enemy only with it on', () => {
    const match = Match.story('ryuko', storyBattle());
    // A summon holds no slot and an ally is no hostile of the 1P, so only
    // the summon clause bars it; it is present, shown and living from its
    // spawn on.
    const ally = match.summon('shinz', 1, DEFAULT_CHEATS)!;
    const foe = match.summon('zoma', -1, DEFAULT_CHEATS)!;
    expect(match.lifeBars).toEqual([ally]);
    match.practice.enemyBars = true;
    expect(match.lifeBars).toEqual([match.fighters[1], ally, foe]);
    // Living, present and shown gate every clause: a fallen ally drops out,
    // and with the option off only the summon keeps its bar.
    ally.hp = 0;
    expect(match.lifeBars).toEqual([match.fighters[1], foe]);
    // Turning the option off leaves nothing: the summoned enemy's bar was
    // the option's alone, and the fallen ally's was the summon clause's.
    match.practice.enemyBars = false;
    expect(match.lifeBars).toEqual([]);
  });

  it('applies in every mode, instantly', () => {
    const match = new Match('cpu', true, 0, ['ryuko', 'zoma']);
    expect(match.lifeBars).toHaveLength(0);
    // No cheats and no restart: the hostile stands present, shown and
    // living from the intro on, so its bar follows at once.
    match.practice.enemyBars = true;
    expect(match.lifeBars).toEqual([match.fighters[1]]);
    toFight(match);
    expect(match.lifeBars).toEqual([match.fighters[1]]);
  });
});
