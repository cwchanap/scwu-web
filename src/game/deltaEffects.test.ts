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

  it('earns 6 for REAP, 8 for the other strikes and 3 for follow-ups, hit or not', () => {
    for (const [key, gain] of [
      [17010, 8],
      [17012, 3],
      [17014, 3],
      [17016, 6],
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
  it.each([false, true])(
    'the lance dives onto the starting mark and the armour lifts off before play (VS %s)',
    (vs) => {
      const match = new Match(
        'cpu',
        true,
        3,
        side ? ['ryuko', 'delta'] : ['delta', 'ryuko'],
        'court',
        vs,
      );
      const f = match.fighters[side];
      const stepTo = (tick: number) => {
        while (match.roundTicks < tick) match.step({});
      };
      const start = vs ? 156 : 51;
      stepTo(start - 1);
      const mark = f.x + 150 * f.facing;
      stepTo(start);
      expect(playing(f)).toBe(17080);
      const projection = () =>
        match.effects.find((e) => e.owner === side && e.clip === 17081);
      stepTo(start + 61);
      const high = projection()!;
      expect(high.y).toBeLessThan(-400);
      expect((mark - high.x) * f.facing).toBeGreaterThan(90);
      const speed = high.vy;
      stepTo(start + 76);
      expect(projection()!.vy).toBeGreaterThan(speed);
      stepTo(start + 82);
      expect(projection()!.x).toBeCloseTo(mark, 0);
      expect(projection()!.y).toBeCloseTo(0, 0);
      expect(projection()!.vy).toBe(0);
      expect(
        match.effects.some((e) => e.owner === side && e.clip === 17056),
      ).toBe(true);
      stepTo(start + 147);
      expect(f.x).toBeCloseTo(mark, 0);
      expect(f.armour).toBe(0);
      expect(projection()!.vy).toBeLessThan(0);
      stepTo(start + 180);
      expect((f.x - projection()!.x) * f.facing).toBeGreaterThan(60);
      expect(projection()!.color.fade).toBeGreaterThan(12);
      stepTo(start + 199);
      expect(playing(f)).toBe('idle');
      expect(projection()).toBeUndefined();
      expect(f.armour).toBe(0);
      expect(f.x).toBeCloseTo(mark, 0);
      expect(f.hp).toBe(550);
      expect(match.fighters[1 - side].hp).toBe(510);
    },
  );

  // Each move with the effects it draws.
  it.each([
    ['OVERHEAD SLAM', 181, [17070]],
    ['LOW CUT', 186, [17073]],
    ['HIGH CUT', 188, [17073]],
    ['SMALL JOIN', 189, [17074]],
    ['LUNGE', 17010, [17075]],
    ['SPLIT', 17012, [17072]],
    ['REAP', 17016, [17075]],
    ['JOIN', 17014, [17074]],
    ['PASS', 17020, [17075]],
    ['BACK', 17022, [17076]],
    ['ROUND', 17024, [17070, 17071]],
    ['CRASH INTRUDE', 17030, [17053, 17055]],
    ['its second pass', 17031, [17054, 17055]],
    ['its dive', 17032, [17055, 17056]],
    ['its drop back in', 17033, [17055]],
    ['RIPOSTE', 17060, [17075]],
    ['VOLTEKKA', 17110, [17111, 17112, 17113]],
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

  it.each([
    ['VOLTEKKA', 1, 17110],
    ['SKY BREAK', 10, 17180],
    ['ECHO', 5, 17170],
  ] as const)(
    '%s flashes and sounds once on spending a stock without stopping play',
    (_, command, key) => {
      const { match, f, other } = duel(side, 360);
      const press = (command: number) =>
        side ? match.step({}, { command }) : match.step({ command }, {});
      if (key === 17170) {
        press(8); // Record a standalone ROUND for ECHO.
        for (let t = 0; t < 90; t++) match.step({}, {});
      }
      f.stock = 1;
      press(command);
      expect(playing(f)).toBe(key);
      expect(f.stock).toBe(0);
      const flashes = () =>
        match.effects.filter((e) => e.owner === side && e.clip === 371);
      expect(flashes()).toHaveLength(1);
      expect(flashes()[0].z).toBeLessThan(f.z);
      expect(
        match.sounds.filter((s) => s.owner === side && s.index === 22),
      ).toHaveLength(1);
      expect(match.freeze).toBe(0);
      expect(other.hitStop).toBe(0);
      for (let t = 0; t < 70; t++) match.step({}, {});
      expect(flashes()).toHaveLength(0);
    },
  );

  it('shows the beam immediately alongside the flash without charging', () => {
    const { match, f } = duel(side);
    f.stock = f.maxStock;
    enter(match, f, 17110);
    match.step({});
    expect(match.effects.some((e) => e.clip === 17111)).toBe(true);
    expect(match.effects.some((e) => e.clip === 371)).toBe(true);
    expect(match.effects.some((e) => e.clip === 17114)).toBe(false);
    for (let t = 0; t < 50; t++) match.step({});
    expect(match.effects.some((e) => e.clip === 17111)).toBe(false);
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
