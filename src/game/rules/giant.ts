import { animationDuration, script } from '../animations';
import type { Action, ObjectKey } from '../animations';
import { ART_SCALE, CHARACTERS, formOf } from '../characters';
import type { Who } from '../characters';
import type { Effect, Fighter, Input } from '../matchTypes';
import { clockOut } from './clock';

// Authored (HPA-1357): a fighter's second body, the second rule kept outside
// match.ts. SHUWA's THREE MINUTES grows him into a giant who stands on the
// stage and fights until his clock runs out. Which scripts are the form's
// (its stance, steps, blows and shrink) is the fighter's data (`form`, the
// spec's contract in art/shuwa/README.md); the match holds the state
// (`Fighter.form`) and calls in at a few points: a fighter's step (formStep,
// and formBrain for a CPU), a hit meeting him (formHit, formHolds, formWhiffs),
// his guard (formHolds), a hold (formSpares), a KO (formEnd) and a command
// (superPressed, which marks the fighter whose move is a super,
// `Fighter.super`).
//
// The form starts as its `grow` move runs out (unless the round is decided by
// then, when he shrinks at once): the lamp relights in full and the clock
// starts again, and he lasts one full clock. Each step of a form is
// a script of the fighter's; the form picks the next from the keys held when
// one runs out, a swing at once from a walk, and nothing else answers: no
// jump, dash, crouch, guard or skill. He takes a hit's damage with no reaction
// (and none holds him: a grab whiffs, and a hold a hit's handler makes ends
// the holder's move as a whiffed throw does, so its throw and the damage it
// would have done never come), until a super hits him, which ends the form on
// the spot so he takes it in his own body. The form ends the same way on a KO, or if he is ever out
// of a script (the safety net, so no state can stop the match's step); on its
// clock running out or the round being decided, a `shrink` script plays.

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

// A command enters a script (action `key`): a super's marks the fighter
// (`Fighter.super`), and any other clears it. Many supers jump at once to a
// script with no level of its own (the EX mode's and the IORI stage's
// variants), so the mark is made at the command, before the move's first tick
// runs, and kept through every branch, jump and handler of the move; the match
// clears it as he leaves `script`, and the objects he spawns take it
// (`Effect.super`).
export const superPressed = (f: Fighter, key: number) => {
  f.super = isSuper(f.who, key);
};

export const formHolds = (f: Fighter) => f.form !== null;

// Whether the holder's hold (ops 0x07 and 0x14, which take the player its last
// contact joined it to, `caught`: an object it holds is no one's) would take a
// giant, whom none holds: the match ends the holder's move there, as a throw
// that finds nothing ends. It reads the holder's own `caught`, whoever else
// stands on the stage.
export const formSpares = ({ caught }: Fighter) =>
  caught !== null && !('clip' in caught) && caught.form !== null;

export const formEnd = (f: Fighter) => {
  f.form = null;
};

// A hit's contact: a super's, by his body or by one of its objects, ends the
// form before the hit lands.
export function formHit(f: Fighter, source: Fighter | Effect) {
  if (f.form !== null && source.super) formEnd(f);
}

// The responses a box names for a grab whose victim plays its own timeline:
// Clothes off and Clothes off 500 (46, 47), which ZENKA's En300 and en500 name.
// No other own timeline is a grab a box reaches: RARIO's mushrooms (65-67) and
// YINAN's PAtt (62, Chuck OGI BALL) are strikes, and the holds that apply 62,
// 74 and 75 do it with op 0x14, which formSpares ends.
const GRAB_RESPONSES = [46, 47];

// Whether a hit is a grab (a hold, or a response in GRAB_RESPONSES): it whiffs
// on a giant, whoever's and whether or not it is a super, and the move memory
// (HPA-1009, rules/memory.ts) never notes one.
export const isGrab = (reaction: string | undefined, response: number) =>
  reaction === 'superHeld' || GRAB_RESPONSES.includes(response);

export const formWhiffs = (
  f: Fighter,
  reaction: string | undefined,
  response: number,
) => f.form !== null && isGrab(reaction, response);

// A fighter's step, before his scripts run: the script of the form to enter,
// or undefined to let the one he plays go on. A fighter whose grow has run
// out takes the form (or, with the round already decided, shrinks without
// ever standing as the giant); one in it ends it on the clock or the round's
// end, or picks his next script as one runs out. Out of a script he has no
// form: a reaction that reached him anyway ends it, never reads a script he
// has none of.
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
    if (match.winner) return form.shrink;
    [f.form, f.clock, f.super] = [0, 0, false];
    f.facing = f.toward;
    return form.stance;
  }
  if (f.action !== 'script') {
    formEnd(f);
    return undefined;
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

// The actions of a fighter on the floor, whom only the stomp reaches.
const LYING: Action[] = ['knockdown', 'bounceDown'];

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
  const lying = LYING.includes(target.action);
  if (Math.abs(target.x - f.x) > reach(f.who, lying ? form.kick : form.punch))
    return target.x > f.x ? { right: true } : { left: true };
  return lying ? { kick: true } : { punch: true };
}
