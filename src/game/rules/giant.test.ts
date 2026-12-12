import { describe, expect, it } from 'vitest';
import { animationDuration } from '../animations';
import { formOf } from '../characters';
import { Match } from '../match';
import type { Effect, Fighter, Input } from '../matchTypes';
import { enter, playing } from '../testing';
import {
  formBrain,
  formEnd,
  formHit,
  formHolds,
  formSpares,
  formStep,
  formWhiffs,
  isSuper,
  superPressed,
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
// A giant standing `age` ticks into `key`, entered as a command enters it (so
// a match stepped on keeps him on his feet) and then in the form.
function giant(
  gap = 300,
  key = form.stance,
  age = animationDuration(key, 'shuwa'),
) {
  const duelled = duel(gap);
  const { match, f } = duelled;
  enter(match, f, key, age);
  Object.assign(f, { form: 0, clock: 100 });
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

    it('is marked on the fighter by the command that enters one, whatever it jumps to', () => {
      const { f } = duel();
      // A command into a super marks him; into a skill or a basic attack, not.
      superPressed(f, 264);
      expect(f.super).toBe(true);
      superPressed(f, 226);
      expect(f.super).toBe(false);
      superPressed(f, 292);
      expect(f.super).toBe(true);
      superPressed(f, 178);
      expect(f.super).toBe(false);
      // A fighter starts unmarked.
      expect(duel().f.super).toBe(false);
    });
  });

  describe('the mark of a super, played by RYUKO', () => {
    // RYUKO (1P) pressing G BEAM (264), or its EX mode's variant (331, which
    // has no level of its own: 264 jumps there as it starts), at SHUWA. The
    // objects each throws (some spawned by another of them).
    const BEAM = [267, 269, 271, 273];
    const EX_BEAM = [242, 243, 244, 336, 396, 398];
    function beam(ex: boolean) {
      const match = new Match('practice', false, 3, ['ryuko', 'shuwa']);
      const [ryuko] = match.fighters;
      ryuko.stock = 3;
      if (ex) ryuko.variables[0] = 10;
      const log: [number, unknown, boolean][] = [];
      const shots = new Map<unknown, boolean | undefined>();
      for (let t = 0; t < 400; t++) {
        match.step({ getterBeam: t === 0 }, {});
        if (
          log.at(-1)?.[1] !== playing(ryuko) ||
          log.at(-1)?.[2] !== ryuko.super
        )
          log.push([t, playing(ryuko), ryuko.super]);
        for (const e of match.effects)
          if (e.owner === 0 && (ex ? EX_BEAM : BEAM).includes(Number(e.clip)))
            shots.set(e.clip, e.super);
      }
      return { log, shots };
    }

    it.each([
      ['G BEAM', false, 264],
      ["its EX mode's variant", true, 331],
    ])('lasts through %s, whatever level its script has', (_name, ex, key) => {
      const { log, shots } = beam(ex);
      // The command marks him; the jump to a script of no level keeps it; it
      // is gone as he leaves `script` for neutral.
      expect(isSuper('ryuko', key)).toBe(key === 264);
      const at = log.findIndex(([, played]) => played === key);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(log[at][2]).toBe(true);
      expect(log.at(-1)).toEqual([expect.any(Number), 'idle', false]);
      expect(log.slice(at, -1).every(([, , marked]) => marked)).toBe(true);
      // Its objects, and theirs, are a super's.
      expect([...shots.keys()].sort()).toEqual(ex ? EX_BEAM : BEAM);
      expect([...shots.values()].every(Boolean)).toBe(true);
    });

    // The command marks him before the move's first tick runs, which spawns
    // objects: G BEAM's flash (371) is a super's, and EX Ch's (375) is not
    // though he still bore the mark of a super on the tick it was pressed.
    it.each([
      ['G BEAM', 'getterBeam', 371, false, true],
      ['EX Ch pressed with a super still marked', 'ex', 375, true, false],
    ] as [string, string, number, boolean, boolean][])(
      "marks an object of the first tick by the move's own level: %s",
      (_name, key, clip, leftover, marked) => {
        const match = new Match('practice', false, 3, ['ryuko', 'shuwa']);
        const [ryuko] = match.fighters;
        ryuko.stock = 3;
        ryuko.super = leftover;
        match.step({ [key]: true } as Input, {});
        expect(
          match.effects
            .filter((e) => e.owner === 0 && e.clip === clip)
            .map((e) => e.super),
        ).toEqual([marked]);
      },
    );

    it("is made by no skill: RYUKO's axe and its shot are no super", () => {
      const match = new Match('practice', false, 3, ['ryuko', 'shuwa']);
      const [ryuko] = match.fighters;
      const shots = new Set<boolean | undefined>();
      for (let t = 0; t < 120; t++) {
        match.step({ axe: t === 0 }, {});
        expect(ryuko.super, `${t}`).toBe(false);
        for (const e of match.effects)
          if (e.owner === 0 && e.clip === 227) shots.add(e.super);
      }
      expect([...shots]).toEqual([false]);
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

    it('takes the mark of the super that grew him: his blows are no super', () => {
      const { match, f } = duel();
      Object.assign(f, { action: 'script', branch: form.grow, super: true });
      f.age = animationDuration(form.grow, 'shuwa');
      expect(formStep(match, f, {})).toBe(form.stance);
      expect(f.super).toBe(false);
    });

    it('never stands as the giant when the round is decided as the grow runs out', () => {
      const { match, f } = duel();
      Object.assign(f, { action: 'script', branch: form.grow, clock: 700 });
      f.age = animationDuration(form.grow, 'shuwa');
      (match as { winner: unknown }).winner = 'player';
      expect(formStep(match, f, {})).toBe(form.shrink);
      // No form, and the lamp not relit: the clock stands as it was.
      expect([f.form, f.clock]).toEqual([null, 700]);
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

    it('ends, plays on as himself, when he is out of a script', () => {
      // Whatever put him in a reaction (a hold, a throw), the form must not
      // read a script he has none of.
      for (const action of ['drillDown', 'launchAway', 'superHeld'] as const) {
        const { match, f } = giant();
        Object.assign(f, { action, branch: null, age: 3 });
        expect(formStep(match, f, { punch: true })).toBeUndefined();
        expect([action, f.form]).toEqual([action, null]);
      }
    });

    it('ends on a KO at once', () => {
      const { f } = giant();
      expect(formHolds(f)).toBe(true);
      formEnd(f);
      expect(formHolds(f)).toBe(false);
    });
  });

  describe('hits', () => {
    const bySuper = (f: Fighter, striker: Fighter, marked: boolean) => {
      striker.super = marked;
      formHit(f, striker);
      return f.form;
    };

    it("ends on a super's hit, by body or by an object, and no other", () => {
      const { f, other } = giant();
      expect(bySuper(f, other, false)).toBe(0);
      expect(bySuper(f, other, true)).toBeNull();
      f.form = 1;
      formHit(f, { clip: 294, super: true } as Effect);
      expect(f.form).toBeNull();
      f.form = 1;
      formHit(f, { clip: 234 } as Effect);
      formHit(f, { clip: 234, super: false } as Effect);
      expect(f.form).toBe(1);
    });

    it('leaves a fighter in his own body alone', () => {
      const { f, other } = duel();
      expect(bySuper(f, other, true)).toBeNull();
    });

    it('spares a giant the hold of the move whose hit joined him to its fighter', () => {
      const { f, other } = giant();
      // Held by no one: a hold with no hit before it takes no one.
      expect(formSpares(other)).toBe(false);
      other.caught = f;
      expect(formSpares(other)).toBe(true);
      // An object it holds is no one's, though a giant stands on the stage.
      other.caught = { clip: 234 } as Effect;
      expect(formSpares(other)).toBe(false);
      // In his own body he is held as any fighter is.
      other.caught = f;
      f.form = null;
      expect(formSpares(other)).toBe(false);
    });

    it('whiffs a grab only', () => {
      const { f } = duel();
      expect(formWhiffs(f, 'superHeld', 30)).toBe(false);
      expect(formWhiffs(f, undefined, 46)).toBe(false);
      f.form = 0;
      expect(formWhiffs(f, 'superHeld', 30)).toBe(true);
      // Clothes off and Clothes off 500 (ZENKA's En300 and en500), which the
      // victim plays from its own timeline: no reaction, a response.
      expect(formWhiffs(f, undefined, 46)).toBe(true);
      expect(formWhiffs(f, undefined, 47)).toBe(true);
      expect(formWhiffs(f, 'launchAway', 17)).toBe(false);
      // Chuck OGI BALL (62) and RARIO's mushrooms (65) are strikes.
      expect(formWhiffs(f, undefined, 62)).toBe(false);
      expect(formWhiffs(f, undefined, 65)).toBe(false);
      expect(formWhiffs(f, undefined, 0)).toBe(false);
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
      // The stomp's box ends 134 source pixels out; the chop's does not
      // reach one on the floor, whichever way it lies.
      for (const action of ['knockdown', 'bounceDown'] as const) {
        other.action = action;
        other.x = f.x + 134 * 1.5 + 1;
        expect(formBrain(f, {}), action).toEqual({ right: true });
        other.x = f.x + 134 * 1.5;
        expect(formBrain(f, {}), action).toEqual({ kick: true });
      }
      other.action = 'getUp';
      expect(formBrain(f, {})).toEqual({ punch: true });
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
