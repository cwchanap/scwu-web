import { animationDuration, script } from '../animations';
import type { ObjectKey } from '../animations';
import { ART_SCALE, CHARACTERS, formOf } from '../characters';
import type { Container, Who } from '../characters';
import type { Effect, Fighter, Input } from '../match';
import { clockOut } from './clock';

// Authored (HPA-1357): a fighter's second body, the second rule kept outside
// match.ts. SHUWA's THREE MINUTES grows him into a giant who stands on the
// stage and fights until his clock runs out. Which scripts are the form's
// (its stance, steps, blows and shrink) is the fighter's data (`form`, the
// spec's contract in art/shuwa/README.md); the match holds the state
// (`Fighter.form`) and calls in at six points: a fighter's step
// (formStep, and formBrain for a CPU), a hit meeting him (formHit, formHolds,
// formWhiffs), his guard (formHolds), a KO (formEnd) and an object spawning
// (superSpawn, so a super's shot is known for one).
//
// The form starts as its `grow` move runs out: the lamp relights in full and
// the clock starts again, and he lasts one full clock. Each step of a form is
// a script of the fighter's; the form picks the next from the keys held when
// one runs out, a swing at once from a walk, and nothing else answers: no
// jump, dash, crouch, guard or skill. He takes a hit's damage with no reaction
// (and none holds him: a grab whiffs), until a super hits him, which ends the
// form on the spot so he takes it in his own body. The form ends the same way
// on a KO; on its clock running out or the round being decided, a `shrink`
// script plays.

// What the form reads of the match: whether the round has been decided.
export interface FormMatch {
  winner: unknown;
}

// A fighter's form: null in his own body; in the second, which foot his next
// step takes, 0 or 1. A plain number, so a fighter copy carries its own.
export type FormState = 0 | 1 | null;

// A super is a script of a level from 40 (the stock-spending 41 and 42; a
// skill is 31) below 254 and 255, the engine's own movement.
const SUPER_FROM = 40;
const SUPER_BELOW = 254;

// Whether the script is a super of the fighter's.
export function isSuper(who: Who, key: ObjectKey | null | undefined) {
  if (key === null || key === undefined) return false;
  const { levels } = CHARACTERS[who] as { levels: Record<string, number> };
  const level = levels[String(key).split('+')[0]];
  return level !== undefined && level >= SUPER_FROM && level < SUPER_BELOW;
}

// Whether the objects a spawner makes belong to a super: a fighter's when his
// script is one, an object's when its own spawner was.
export function superSpawn(parent: {
  who?: Container;
  branch?: ObjectKey | null;
  super?: boolean;
}) {
  return 'branch' in parent
    ? isSuper(parent.who as Who, parent.branch)
    : Boolean(parent.super);
}

export const formHolds = (f: Fighter) => f.form !== null;

export const formEnd = (f: Fighter) => {
  f.form = null;
};

// A hit's contact: a super's, by his body or by one of its objects, ends the
// form before the hit lands.
export function formHit(
  f: Fighter,
  striker: Fighter,
  source: Fighter | Effect,
) {
  if (
    f.form !== null &&
    ('clip' in source ? source.super : isSuper(striker.who, striker.branch))
  )
    formEnd(f);
}

// Whether a reaction is a hold, which a giant is never in.
export const formWhiffs = (f: Fighter, reaction: string | undefined) =>
  f.form !== null && reaction === 'superHeld';

// A fighter's step, before his scripts run: the script of the form to enter,
// or undefined to let the one he plays go on. A fighter whose grow has run
// out takes the form; one in it ends it on the clock or the round's end, or
// picks his next script as one runs out.
export function formStep(
  match: FormMatch,
  f: Fighter,
  input: Input,
): ObjectKey | undefined {
  const form = formOf(f.who);
  if (!form) return undefined;
  if (f.form === null) {
    if (
      f.action !== 'script' ||
      f.branch !== form.grow ||
      f.age < animationDuration(form.grow, f.who)
    )
      return undefined;
    [f.form, f.clock] = [0, 0];
    f.facing = f.toward;
    return form.stance;
  }
  if (clockOut(f) || match.winner) {
    formEnd(f);
    return form.shrink;
  }
  const here = f.branch as ObjectKey;
  const walking = [form.stance, ...form.walk, ...form.back].includes(
    here as number,
  );
  if (
    f.age < animationDuration(here, f.who) &&
    !(walking && (input.punch || input.kick))
  )
    return undefined;
  f.facing = f.toward;
  if (input.punch) return form.punch;
  if (input.kick) return form.kick;
  const direction = Number(Boolean(input.right)) - Number(Boolean(input.left));
  if (!direction) return form.stance;
  f.form = f.form ? 0 : 1;
  return (direction === f.facing ? form.walk : form.back)[f.form];
}

// How far a script's first box reaches from his feet, in canvas pixels.
const reach = (who: Who, key: number) => {
  const box = script(key, who).events.find((e) => e.op === 'box' && e.w);
  if (box?.op !== 'box') throw new Error(`Form script ${key} has no box`);
  return (box.x + box.w) * ART_SCALE;
};

// A CPU giant's keys, in place of its table's: it walks at its target until the
// box of its blow reaches, then swings (the kick at one lying on the floor,
// which only that blow reaches, the punch at any other). Any other fighter's
// keys are the ones it was given.
export function formBrain(f: Fighter, input: Input): Input {
  const form = formOf(f.who);
  const { target } = f;
  if (!form || f.form === null) return input;
  if (!target) return {};
  const lying = target.action === 'knockdown';
  if (Math.abs(target.x - f.x) > reach(f.who, lying ? form.kick : form.punch))
    return target.x > f.x ? { right: true } : { left: true };
  return lying ? { kick: true } : { punch: true };
}
