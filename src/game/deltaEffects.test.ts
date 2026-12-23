import { describe, expect, it } from 'vitest';
import { hurtboxes } from './animations';
import { CHARACTERS } from './characters';
import { Match } from './match';
import type { Fighter } from './matchTypes';
import { enter, playing } from './testing';

// The polish of 22 December 2026 (docs/evidence.md, "DELTA's effects and EN"):
// the slashes, streaks and trails his moves draw, the cast's super flash his
// supers open with, and the EN he starts with and earns, as the bosses do.

// The gauge in EN: his stocks and what is on the bar.
const en = (f: Fighter) => f.stock * CHARACTERS[f.who].perStock + f.power;

function duel(side: 0 | 1, gap = 130) {
  const match = new Match(
    'practice',
    false,
    3,
    side ? ['ryuko', 'delta'] : ['delta', 'ryuko'],
  );
  const f = match.fighters[side];
  const other = match.fighters[1 - side];
  other.x = f.x + gap * f.facing;
  return { match, f, other };
}

describe('DELTA’s EN', () => {
  it('opens a Vs. CPU round on 400, as ZENKA, ALPHA and Z-MEGA do', () => {
    for (const who of ['delta', 'zenka', 'alpha', 'zmega'] as const) {
      const match = new Match('cpu', true, 3, [who, 'ryuko']);
      for (let t = 0; t < 900 && !match.roundActive; t++) match.step({});
      expect(en(match.fighters[0]), who).toBe(400);
    }
  });

  it('earns 8 as a skill starts and 3 for each step after it, hit or not', () => {
    for (const [key, gain] of [
      [17010, 8],
      [17012, 3],
      [17014, 3],
      [17020, 8],
      [17022, 3],
      [17024, 3],
      [17030, 8],
      [17031, 3],
      [17032, 3],
      [17060, 8],
      // Held, a guard would fill the gauge for nothing.
      [17040, 0],
    ] as const) {
      const { match, f } = duel(0, 700);
      const before = en(f);
      enter(match, f, key);
      for (let t = 0; t < 20; t++) match.step({});
      expect(en(f) - before, `${key}`).toBe(gain);
    }
  });
});

describe.each([0, 1] as const)('DELTA’s effects, as player %i', (side) => {
  // Each move with the effects it draws.
  it.each([
    ['OVERHEAD SLAM', 181, [17070]],
    ['LOW CUT', 186, [17073]],
    ['HIGH CUT', 188, [17073]],
    ['SMALL JOIN', 189, [17074]],
    ['LUNGE', 17010, [17075]],
    ['SPLIT', 17012, [17072]],
    ['JOIN', 17014, [17074]],
    ['PASS', 17020, [17075]],
    ['BACK', 17022, [17076]],
    ['ROUND', 17024, [17070, 17071]],
    ['CRASH INTRUDE', 17030, [17053, 17055]],
    ['its second pass', 17031, [17054, 17055]],
    ['its dive', 17032, [17055, 17056]],
    ['its drop back in', 17033, [17055]],
    ['RIPOSTE', 17060, [17075]],
    ['VOLTEKKA', 17110, [371, 17114]],
    ['FLASHBACK', 17120, [371, 17070, 17075]],
    ['BLASTER VOLTEKKA', 17160, [374]],
    ['ECHO', 17170, [17171]],
  ] as const)('%s draws its own', (_, key, wanted) => {
    const { match, f } = duel(side);
    f.stock = f.maxStock;
    enter(match, f, key);
    const seen = new Set<unknown>();
    for (let t = 0; t < 260; t++) {
      match.step({});
      for (const e of match.effects) seen.add(e.clip);
    }
    for (const effect of wanted)
      expect(seen.has(effect), `${effect}`).toBe(true);
    // None outlives its move by much.
    for (let t = 0; t < 200; t++) match.step({});
    expect(match.effects.filter((e) => Number(e.clip) >= 17050).length).toBe(0);
  });

  // Three scripts: after a jump, an air dash and a double jump.
  it.each([191, 192, 193])('SCISSOR (%i) draws its crossed slash', (key) => {
    const { match, f } = duel(side);
    f.y = -300;
    enter(match, f, key);
    let drawn = false;
    for (let t = 0; t < 30; t++) {
      match.step({});
      drawn ||= match.effects.some((e) => e.clip === 17072);
    }
    expect(drawn).toBe(true);
  });

  it.each([
    ['VOLTEKKA', 17110],
    ['FLASHBACK', 17120],
    ['BLASTER VOLTEKKA', 17160],
  ] as const)(
    '%s opens with the cast’s super flash, the opponent held and himself out of reach through it',
    (_, key) => {
      const { match, f, other } = duel(side);
      f.stock = f.maxStock;
      enter(match, f, key);
      match.step({});
      const press = { punch: true };
      for (let t = 1; t < 50; t++) {
        const input = t % 2 ? press : {};
        match.step(...((side ? [input, {}] : [{}, input]) as [object, object]));
        expect(playing(f)).toBe(key);
        expect(other.action, `tick ${t}`).toBe('idle');
        if (f.age < 50)
          expect(hurtboxes(playing(f) as number, f.age, 'delta')).toEqual([]);
      }
    },
  );

  it('drops the light of VOLTEKKA’s plates when a hit stops it', () => {
    const { match, f, other } = duel(side);
    f.stock = f.maxStock;
    enter(match, f, 17110);
    const charging = () => match.effects.some((e) => e.clip === 17114);
    for (let t = 0; t < 70; t++) match.step({});
    expect(charging()).toBe(true);
    enter(match, other, 178);
    for (let t = 0; t < 40 && playing(f) === 17110; t++) match.step({});
    expect(playing(f)).not.toBe(17110);
    match.step({});
    expect(charging()).toBe(false);
  });

  // The streak above the dive follows him, so one still playing as the strike
  // lands would hang in the air for the whole hit pause.
  it('ends the dive’s streak before its strike lands', () => {
    const { match, f, other } = duel(side);
    enter(match, f, 17032);
    const life = other.hp;
    for (let t = 0; t < 120 && other.hp === life; t++) match.step({});
    expect(other.hp).toBeLessThan(life);
    expect(match.effects.some((e) => e.clip === 17055)).toBe(false);
  });
});
