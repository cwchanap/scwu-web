import { describe, expect, it } from 'vitest';
import { animationDuration } from './animations';
import type { Who } from './characters';
import { DEFAULT_CHEATS } from './cheats';
import { Match } from './match';
import type { Fighter } from './match';
import { brChaosBattle } from './br-chaos';
import { RYUKO, spawn, strike } from './testing';

const open = (who: Who = 'ryuko', seed = 7) =>
  Match.story(who, brChaosBattle(who, seed), 0, undefined, undefined, true);

const toFight = (match: Match) => {
  while (match.roundTicks <= match.fightTick) match.step();
};

const knockOut = (match: Match, f: Fighter, by: Fighter) => {
  f.hp = 0;
  f.caught = by;
  (
    match as unknown as { knockOut(f: Fighter, wasOut: boolean): void }
  ).knockOut(f, false);
};

describe('CHAOS permanent fighters', () => {
  it('keeps the original fighter in its seat as its successor enters and its KO settles', () => {
    const match = open();
    toFight(match);
    const [one, first, second] = match.fighters;
    knockOut(match, first!, one!);
    expect(match.enemiesRemaining).toBe(33);
    let airborne = false;
    for (let i = 0; i < 500 && !match.corpses.length; i++) {
      airborne ||= first!.y < 0;
      match.step();
    }
    expect(airborne).toBe(true);
    expect(second!.present).toBe(true);
    expect(match.fighters[1]).toBe(first);
    expect(match.fighters[2]).toBe(second);
    expect(match.corpses[0]?.fighter).toBe(first);
    expect(first!.action).toBe('koLand');
    expect(first!.y).toBe(0);
    expect(match.enemiesRemaining).toBe(33);
  });

  it('keeps hostility independent above seat 31 with or without the partner', () => {
    for (const brNoPartner of [false, true]) {
      const match = open('zmega');
      match.useCheats({ ...DEFAULT_CHEATS, enabled: true, brNoPartner });
      const { fighters } = match;
      for (const i of fighters.keys())
        for (const j of fighters.keys()) {
          const ally = (seat: number) => seat === 0 || seat === 37;
          const mates =
            i >= 1 && i <= 32 && j === (i % 2 === 1 ? i + 1 : i - 1);
          expect(match['hostile'](i, j), `${i} → ${j}`).toBe(
            i !== j && !mates && !(ally(i) && ally(j)),
          );
        }
      const hostile = fighters.length;
      expect(match.summon('zaku', -1)).toBeTruthy();
      expect(match['hostile'](0, hostile)).toBe(true);
      expect(match['hostile'](hostile, 36)).toBe(false);
      expect(match['hostile'](36, 0)).toBe(true);
      expect(match['hostile'](36, hostile)).toBe(false);
    }
  });

  it.each([
    ['ryuko', 34],
    ['zmega', 36],
  ] as const)(
    'wins %s’s full %i-enemy battle with stable seat identities',
    (who, total) => {
      const match = open(who);
      toFight(match);
      const fighters = [...match.fighters];
      const one = fighters[0]!;
      const enemies = match.enemiesOfOne;
      expect(enemies).toHaveLength(total);
      for (let i = 0; i < total && !match.winner; i++) {
        const enemy = enemies.find((f) => f.present && !f.downed);
        expect(enemy, `enemy after ${i} KOs`).toBeDefined();
        knockOut(match, enemy!, one);
        match.step();
        expect(match.enemiesRemaining).toBe(total - i - 1);
        expect(match.winner).toBeNull();
      }
      for (let i = 0; i < 3; i++) match.step();
      expect(match.matchWinner).toBe('player');
      expect(match.fighters).toHaveLength(total + 2);
      for (const [i, f] of fighters.entries())
        expect(match.fighters[i]).toBe(f);
    },
  );

  it('loses when the 1P trades KOs with the final enemy', () => {
    const match = open();
    toFight(match);
    const [one, last] = match.fighters;
    for (const enemy of match.enemiesOfOne)
      if (enemy !== last) Object.assign(enemy, { downed: true, hp: 0 });
    knockOut(match, last!, one!);
    knockOut(match, one!, last!);
    for (let i = 0; i < 3; i++) match.step();
    expect(match.enemiesRemaining).toBe(0);
    expect(match.matchWinner).toBe('opponent');
  });
});

describe('CHAOS kill rewards', () => {
  const prepareReward = (match: Match) => {
    const [one, victim] = match.fighters;
    const ally = match.fighters.at(-1)!;
    ally!.present = true;
    for (const f of [one!, ally!]) {
      f.hp = 100;
      f.power = 0;
      f.stock = 0;
    }
    return { one: one!, victim: victim!, ally: ally! };
  };

  it('pays no reward for a nonlethal hit', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    victim.x = one.x + 150;
    victim.facing = -1;
    one.facing = 1;
    ally.x = one.x - 900;
    for (const f of match.enemiesOfOne) if (f !== victim) f.x = one.x + 900;
    strike(match, one, RYUKO.punch);
    match.step();
    match.step();
    expect(one.hits).toBe(1);
    expect([one.hp, ally.hp, ally.power]).toEqual([100, 100, 0]);
  });

  it('pays the victim slot’s KO award only to the striker, exactly as in B.R. ANOTHER', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    knockOut(match, victim, one);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([150, 10, 100, 0]);
  });

  it('pays the KO award to a companion striker rather than sharing it player-side', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    knockOut(match, victim, ally);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([100, 0, 150, 10]);
  });
});

describe('non-CHAOS native reaction damage', () => {
  it('keeps the reaction damage multiplier on the met link', () => {
    const match = new Match('cpu', false, 0, ['ryuko', 'zoma']);
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      playerDamageMultiplier: 2,
    });
    const [, victim] = match.fighters;
    victim!.action = 'hit';
    victim!.caught = spawn(match, 1, RYUKO.dstMissile, {
      x: victim!.x,
      y: victim!.y,
    });
    const hp = victim!.hp;
    (
      match as unknown as {
        runEvent(actor: Fighter, owner: number, event: unknown): void;
      }
    ).runEvent(victim!, 1, {
      op: 'power',
      selfLife: -10,
      selfPower: 0,
      otherLife: 0,
      otherPower: 0,
    });
    expect(hp - victim!.hp).toBe(10);
  });

  it('keeps the GON MISS damage multiplier on the met link', () => {
    const match = new Match('cpu', false, 0, ['ryuko', 'zoma']);
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      playerDamageMultiplier: 2,
    });
    const [, victim] = match.fighters;
    victim!.action = 'gonMiss';
    victim!.age = animationDuration('gonMiss', victim!.who);
    victim!.caught = spawn(match, 1, RYUKO.dstMissile, {
      x: victim!.x,
      y: victim!.y,
    });
    const hp = victim!.hp;
    (match as unknown as { gonMiss(f: Fighter): boolean }).gonMiss(victim!);
    expect(hp - victim!.hp).toBe(40);
  });

  it('keeps GON MISS native energy on the met link', () => {
    const match = new Match('cpu', false, 0, ['ryuko', 'zoma']);
    const [one, victim] = match.fighters;
    victim!.action = 'gonMiss';
    victim!.age = animationDuration('gonMiss', victim!.who);
    victim!.caught = spawn(match, 1, RYUKO.dstMissile, {
      x: victim!.x,
      y: victim!.y,
    });
    (match as unknown as { gonMiss(f: Fighter): boolean }).gonMiss(victim!);
    expect(one!.power).toBe(0);
    expect(victim!.power).toBe(16);
    expect(victim!.damage).toBeGreaterThan(0);
  });
});
