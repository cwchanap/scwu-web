import { describe, expect, it } from 'vitest';
import { animationDuration } from '../animations';
import { formOf } from '../characters';
import { Match } from '../match';
import type { Effect, Fighter, Input } from '../match';
import {
  formBrain,
  formEnd,
  formHit,
  formHolds,
  formStep,
  formWhiffs,
  isSuper,
  superSpawn,
} from './giant';

// HPA-1357: the giant form (rules/giant.ts), played through the one fighter
// with a form, SHUWA (art/shuwa/game/spec.json `form`). These stand his
// fighter in each state and ask the rule what it does; shuwa.test.ts plays the
// whole form through a match.
const form = formOf('shuwa')!;
const MINUTE = 400;

// SHUWA on the left facing RYUKO `gap` away, in practice.
function duel(gap = 300) {
  const match = new Match('practice', false, 3, ['shuwa', 'ryuko']);
  const [f, other] = match.fighters;
  other.x = f.x + gap * f.facing;
  // Two steps run the round's first, so he is entered as a step enters him.
  match.step();
  match.step();
  return { match, f, other };
}
// A giant standing `age` ticks into `key`.
function giant(
  gap = 300,
  key = form.stance,
  age = animationDuration(key, 'shuwa'),
) {
  const duelled = duel(gap);
  const { f } = duelled;
  Object.assign(f, { action: 'script', branch: key, age, form: 0, clock: 100 });
  return duelled;
}

describe('the giant form (HPA-1357)', () => {
  it("is SHUWA's alone: no other fighter has a form", () => {
    expect(form).toEqual({
      grow: 292,
      stance: 15001,
      walk: [15002, 15003],
      back: [15004, 15005],
      punch: 15006,
      kick: 15007,
      shrink: 15008,
    });
    expect(formOf('ryuko')).toBeUndefined();
    const { match, f } = duel();
    const ryuko = match.fighters[1];
    expect(formStep(match, ryuko, { punch: true })).toBeUndefined();
    expect(formBrain(ryuko, {})).toEqual({});
    expect([f.form, ryuko.form]).toEqual([null, null]);
  });

  describe('which scripts are supers', () => {
    it('takes the stock-spending levels, 40 up to the movement scripts', () => {
      // SHUWA's skills are 31; his supers 41 and 42 (THREE MINUTES, GIANT
      // STEP, SPECIUM RAY); 254 and 255 are the engine's movement.
      expect(isSuper('shuwa', 292)).toBe(true);
      expect(isSuper('shuwa', 14347)).toBe(true);
      expect(isSuper('shuwa', 264)).toBe(true);
      expect(isSuper('shuwa', 226)).toBe(false);
      expect(isSuper('shuwa', 178)).toBe(false);
      expect(isSuper('shuwa', 13)).toBe(false);
      expect(isSuper('shuwa', form.punch)).toBe(false);
      expect(isSuper('shuwa', null)).toBe(false);
      expect(isSuper('ryuko', 292)).toBe(true);
      expect(isSuper('ryuko', 254)).toBe(false);
    });

    it('is inherited by the objects a super spawns', () => {
      const { f } = duel();
      f.branch = 264;
      expect(superSpawn(f)).toBe(true);
      f.branch = 226;
      expect(superSpawn(f)).toBe(false);
      // An object takes its spawner's, whatever the owner plays by then.
      expect(superSpawn({ who: 'shuwa', super: true })).toBe(true);
      expect(superSpawn({ who: 'shuwa' })).toBe(false);
      f.branch = null;
      expect(superSpawn(f)).toBe(false);
    });
  });

  describe('taking the form', () => {
    it('starts as the grow runs out: a still clock at 0, the stance', () => {
      const { match, f } = duel();
      Object.assign(f, { action: 'script', branch: form.grow, clock: 700 });
      const grow = animationDuration(form.grow, 'shuwa');
      f.age = grow - 1;
      expect(formStep(match, f, {})).toBeUndefined();
      expect([f.form, f.clock]).toEqual([null, 700]);
      f.age = grow;
      expect(formStep(match, f, { punch: true })).toBe(form.stance);
      expect([f.form, f.clock]).toEqual([0, 0]);
    });

    it('is taken by no other script of his', () => {
      const { match, f } = duel();
      for (const branch of [178, 226, 14347, form.stance]) {
        Object.assign(f, { action: 'script', branch, age: 500 });
        expect(formStep(match, f, {})).toBeUndefined();
        expect(f.form).toBeNull();
      }
    });
  });

  describe("a giant's next script", () => {
    it.each([
      ['no key', {}, form.stance],
      ['G', { punch: true }, form.punch],
      ['H', { kick: true }, form.kick],
      ['G and H together', { punch: true, kick: true }, form.punch],
      // The jump, dash, crouch, guard and skill keys answer nothing.
      [
        'jump, crouch, guard, dash and a skill',
        { jump: true, crouch: true, guard: true, dash: true, megaBeam: true },
        form.stance,
      ],
    ] as [string, Input, number][])('plays %s', (_name, input, key) => {
      const { match, f } = giant();
      expect(formStep(match, f, input)).toBe(key);
      expect(f.form).toBe(0);
    });

    it('steps with each foot in turn, forward toward him and back away', () => {
      const { match, f } = giant();
      expect(f.facing).toBe(1);
      const forward = [1, 2, 3, 4].map(() =>
        formStep(match, f, { right: true }),
      );
      expect(forward).toEqual([
        form.walk[1],
        form.walk[0],
        form.walk[1],
        form.walk[0],
      ]);
      const back = [1, 2].map(() => formStep(match, f, { left: true }));
      expect(back).toEqual([form.back[1], form.back[0]]);
      // The foot stays as it was while he stands or swings.
      expect(formStep(match, f, {})).toBe(form.stance);
      expect(f.form).toBe(0);
    });

    it('reads toward and back by where the opponent stands, and faces him', () => {
      const { match, f, other } = giant();
      other.x = f.x - 300;
      f.toward = -1;
      f.facing = 1;
      expect(formStep(match, f, { left: true })).toBe(form.walk[1]);
      expect(f.facing).toBe(-1);
      f.age = animationDuration(form.stance, 'shuwa');
      expect(formStep(match, f, { left: true })).toBe(form.walk[0]);
      expect(formStep(match, f, { right: true })).toBe(form.back[1]);
    });

    it('lets a script run its length, but a swing cuts a step short', () => {
      for (const key of [form.walk[0], form.back[1], form.punch, form.kick]) {
        const { match, f } = giant(300, key, 3);
        expect(formStep(match, f, { right: true })).toBeUndefined();
        expect(formStep(match, f, {})).toBeUndefined();
        const swing = formStep(match, f, { kick: true });
        // Only a step is cut short: a blow plays out.
        expect(swing).toBe(
          [form.punch, form.kick].includes(key) ? undefined : form.kick,
        );
        f.age = animationDuration(key, 'shuwa');
        expect(formStep(match, f, {})).toBe(form.stance);
      }
    });

    it('turns to face the opponent as a script runs out, not before', () => {
      const { match, f } = giant(300, form.punch, 5);
      f.toward = -1;
      expect(formStep(match, f, {})).toBeUndefined();
      expect(f.facing).toBe(1);
      f.age = animationDuration(form.punch, 'shuwa');
      formStep(match, f, {});
      expect(f.facing).toBe(-1);
    });
  });

  describe('ending', () => {
    it('shrinks as the clock runs out, whatever his life', () => {
      for (const hp of [480, 100]) {
        const { match, f } = giant();
        f.hp = hp;
        f.clock = 3 * MINUTE - 1;
        expect(formStep(match, f, { punch: true })).toBe(form.punch);
        expect(f.form).toBe(0);
        f.clock = 3 * MINUTE;
        expect(formStep(match, f, { punch: true })).toBe(form.shrink);
        expect(f.form).toBeNull();
        // In his own body he plays on: no second shrink.
        expect(formStep(match, f, {})).toBeUndefined();
      }
    });

    it('shrinks mid-blow when the round is decided', () => {
      const { match, f } = giant(300, form.punch, 5);
      expect(formStep(match, f, {})).toBeUndefined();
      (match as { winner: unknown }).winner = 'player';
      expect(formStep(match, f, {})).toBe(form.shrink);
      expect(f.form).toBeNull();
    });

    it('ends on a KO at once', () => {
      const { f } = giant();
      expect(formHolds(f)).toBe(true);
      formEnd(f);
      expect(formHolds(f)).toBe(false);
    });
  });

  describe('hits', () => {
    const bySuper = (f: Fighter, striker: Fighter, branch: number) => {
      striker.branch = branch;
      formHit(f, striker, striker);
      return f.form;
    };

    it("ends on a super's hit, by body or by an object, and no other", () => {
      const { f, other } = giant();
      expect(bySuper(f, other, 178)).toBe(0);
      expect(bySuper(f, other, 254)).toBe(0);
      expect(bySuper(f, other, 292)).toBeNull();
      f.form = 1;
      const shot = { clip: 294, super: true } as Effect;
      formHit(f, other, shot);
      expect(f.form).toBeNull();
      f.form = 1;
      formHit(f, other, { clip: 234 } as Effect);
      expect(f.form).toBe(1);
    });

    it('leaves a fighter in his own body alone', () => {
      const { f, other } = duel();
      expect(bySuper(f, other, 292)).toBeNull();
    });

    it('whiffs a grab only', () => {
      const { f } = duel();
      expect(formWhiffs(f, 'superHeld')).toBe(false);
      f.form = 0;
      expect(formWhiffs(f, 'superHeld')).toBe(true);
      expect(formWhiffs(f, 'launchAway')).toBe(false);
      expect(formWhiffs(f, undefined)).toBe(false);
    });
  });

  describe("a CPU giant's keys", () => {
    it('walks at its target until its chop reaches, then chops', () => {
      const { f, other } = giant();
      expect(formBrain(f, { jump: true })).toEqual({ right: true });
      other.x = f.x - 600;
      expect(formBrain(f, {})).toEqual({ left: true });
      // The chop's box ends 175 source pixels from his feet.
      other.x = f.x + 175 * 1.5 + 1;
      expect(formBrain(f, {})).toEqual({ right: true });
      other.x = f.x + 175 * 1.5;
      expect(formBrain(f, {})).toEqual({ punch: true });
      other.x = f.x - 40;
      expect(formBrain(f, {})).toEqual({ punch: true });
    });

    it('stomps one lying on the floor, closing to its own reach first', () => {
      const { f, other } = giant();
      other.action = 'knockdown';
      // The stomp's box ends 134 source pixels out.
      other.x = f.x + 134 * 1.5 + 1;
      expect(formBrain(f, {})).toEqual({ right: true });
      other.x = f.x + 134 * 1.5;
      expect(formBrain(f, {})).toEqual({ kick: true });
    });

    it('leaves his keys alone out of the form, and does nothing with no target', () => {
      const { f } = duel();
      const keys = { left: true, crouch: true };
      expect(formBrain(f, keys)).toBe(keys);
      f.form = 0;
      f.target = null;
      expect(formBrain(f, keys)).toEqual({});
    });
  });
});
