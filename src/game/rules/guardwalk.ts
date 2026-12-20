import { animationDuration } from '../animations';
import type { ObjectKey } from '../animations';
import { guardWalkOf } from '../characters';
import { KEYS } from '../commands';
import { HIT_RESPONSES } from '../matchReactions';
import type { Fighter, Input, ScriptBox } from '../matchTypes';

// Authored (HPA-1009): a guard that walks, a match rule kept outside match.ts
// like the clock. It is written for any fighter whose spec has a `guardWalk`
// block (spec.json, art/README.md): nothing in it knows whose it is (DELTA's
// LANCE WALL is the first). Until now a guard was a pose a fighter stood in,
// and a fighter who guarded could not move.
//
// The guard is a held key (a CPU's step that writes the key's command holds it,
// guardKeyHeld). Pressing it is an ordinary command (the key's entry
// enters the `raise` script, which the spec's `keys` and `commands` give it);
// from then on the rule picks the fighter's script each tick from the keys held,
// as rules/giant.ts picks a form's:
//
// - `raise` plays out, then the guard is up (`stance`) while the key is held,
//   else `drop` follows at once;
// - up, it walks (`walk`) while forward is held and stands (`stance`) otherwise;
//   back, up and attack keys do nothing, because no script of the guard reads
//   them, and the fighter keeps the way he faces, so he never turns to an
//   opponent who crosses over him;
// - letting go of the key, or a decided round, plays `drop`, which runs out
//   into neutral.
//
// While the guard is up (`stance` or `walk`: not while it is raised or dropped)
// it guards any strike or shot that comes from in front of the fighter at any
// height, with the guard response of a standing guard, and the fighter takes
// no reaction from it, so he stands his ground and walks on: the striker's stop
// and the chip the striker's own chip gives (the box's kind bit 4) are all a
// blocked hit does to him, as a giant's. Grabs get through (their guard
// response is a hit), and anything from behind does: a hit that is not a
// guard enters its reaction as usual, which ends the guard, and the key must
// be pressed again. A rule that takes a fighter out of his guard without a hit
// (the move memory's riposte, rules/memory.ts) gives it back through
// guardWalkRaise, which needs no new press.
//
// The match holds nothing of it: the state is the script the fighter plays. It
// calls in at the fighter's step (guardWalkStep) and at a contact
// (guardWalkSlot).

// What the rule reads of the match: whether the round has been decided.
export interface GuardWalkMatch {
  winner: unknown;
}

// Whether the fighter's guard is up now: he plays its `stance` or `walk`.
// Rules that ask whether a fighter is free (the move memory, HPA-1009 Part 2)
// count a fighter behind his guard as free.
export function guardWalkUp(f: Fighter) {
  const guard = guardWalkOf(f.who);
  return (
    !!guard &&
    f.action === 'script' &&
    (f.branch === guard.stance || f.branch === guard.walk)
  );
}

// Whether the guard's key is held this tick. Authored (HPA-1011): a CPU presses
// no key, its step writes a command (cpu.ts), so a step that writes the key's
// command holds the guard as the key would, and a CPU walks in behind it
// (DELTA's calm table: forward and LANCE WALL's command in one step). That
// holds for `guardWalkStep`, which runs after the CPU's step. The riposte's
// give-back (`guardWalkRaise`, called through `memoryWall`) runs before it,
// when a CPU's input is still empty, so in a match a CPU is not given its
// guard back: its table raises it again once he is free. A CPU's forward is
// toward its opponent, and the guard never turns, so a step that holds back
// (the opponent jumped over him) holds no guard: it drops, and the fighter
// raises it again facing the opponent while the step lasts.
function guardKeyHeld(f: Fighter, key: string, input: Input) {
  const command = KEYS[f.who].find(([control]) => control === key)?.[1];
  const back = f.facing === 1 ? input.left : input.right;
  return (
    !!input[key as keyof Input] ||
    (command !== undefined && input.command === command && !back)
  );
}

// The script that raises the fighter's guard if its key is held now, for a rule
// that took him out of the guard and gives it back (rules/memory.ts).
export function guardWalkRaise(
  f: Fighter,
  input: Input,
): ObjectKey | undefined {
  const guard = guardWalkOf(f.who);
  return guard && guardKeyHeld(f, guard.key, input) ? guard.raise : undefined;
}

// The response slot (op 0x17's six: standing, crouching, air, then the same
// three guarding) the fighter's guard answers a box with, or undefined where
// it does not hold it: the guard is up, the striker (at `from`, canvas px) is
// not behind him (a strike from exactly his place is held) and the box can be
// guarded. It is the standing guard's, or the crouching guard's where the
// standing one answers with a hit: some sweeps do, such as ZOMA's 189
// (`[7,7,7,7,26,7]`), and a guard at any height must hold them too. A box whose
// guarding responses are all hits (a grab) is a hit then.
export function guardWalkSlot(
  f: Fighter,
  from: number,
  box: ScriptBox,
  responses: number[],
) {
  if (!guardWalkUp(f) || (from - f.x) * f.facing < 0) return undefined;
  if (box.kind & 0x40) return undefined;
  return HIT_RESPONSES.has(responses[3]) && !HIT_RESPONSES.has(responses[4])
    ? 4
    : 3;
}

// The fighter's step, before his scripts run: the script of the guard to enter,
// or undefined to let the one he plays go on.
export function guardWalkStep(
  match: GuardWalkMatch,
  f: Fighter,
  input: Input,
): ObjectKey | undefined {
  const guard = guardWalkOf(f.who);
  if (!guard || f.action !== 'script') return undefined;
  const here = f.branch as ObjectKey;
  if (here === guard.raise && f.age < animationDuration(here, f.who))
    return undefined;
  if (here !== guard.raise && here !== guard.stance && here !== guard.walk)
    return undefined;
  if (!guardKeyHeld(f, guard.key, input) || match.winner) return guard.drop;
  const forward = f.facing === 1 ? input.right : input.left;
  const next = forward ? guard.walk : guard.stance;
  return here === next ? undefined : next;
}
