import { animationFrame } from '../animations';
import type { Color } from '../animations';
import { phaseOf } from '../characters';
import type { CpuEntry } from '../cpu';
import type { CpuVM } from '../cpu';
import { lifeMark, markActing } from '../matchActors';
import { neutralActions } from '../matchReactions';
import type { Fighter } from '../matchTypes';
import { SOURCE_VELOCITY_SCALE } from '../matchWorld';
import { guardWalkUp } from './guardwalk';
import { memoryEnd } from './memory';

// Authored (HPA-1010): a phase at a life mark, a match rule kept outside match.ts
// like the clock. It is written for any fighter whose spec has a `phase` block
// (spec.json, art/shuwa/README.md "The game's spec"): nothing in it knows whose it
// is (DELTA's crack at 30% life and his BLASTER are the first).
//
// The mark. When a hit takes the fighter's life to the spec's `at` (native
// points, scaled with the seat's maximum) or below, and does not knock him out,
// he is due for the phase, once a round: a fighter that has been through it, or
// was due, is not again (the match seats new fighters each round, so a round
// starts with none). Any hit counts, a guarded one's chip too, and so does the
// damage a throw or a reaction's own take deals; a loss that is no hit (a move's
// own cost) does not. A full recall of his move memory ends at once, with no
// payback (rules/memory.ts, memoryEnd).
//
// The move. The hit lands, and from it nothing else can hit him until the move
// is over: no box of a strike or a shot meets him (`phaseSafe`; a shot or a
// multi-hit move goes through him, a throw whiffs), no hit of one that reached
// him earlier takes more life, and no hold of the opponent's move seizes him
// (match.ts `struck`: ops 0x07 and 0x14 reach whoever the attacker last hit, and
// would take him out of the move, with no burst, no phase and the mark spent;
// one already in a hold when he crossed stays in it until its holder lets go, and
// the opponent lets go of him as the move begins; the hold or take that finds
// him so ends the attacker's move as a throw that finds nobody does, match.ts
// `finds` (`Fighter.broke` marks the holders it applies to, set by `loseLife`
// when this cracks him), or its
// later takes would fall on him once the move is over), and no stun reaches him
// (rules/stun.ts, `stunnable`: the plant of the very move that took him to the
// mark follows its blow, and would hold him for nothing). Then,
// as soon as he is able
// (on his feet in no move and no stop, as he would be free to act, or behind a
// walking guard, which the move takes him out of, or in the shock that loops
// until a strike ends it, which none can now), the rule enters the spec's `move`
// for him, turned to the opponent and put on the floor (some holds and rushes
// leave him idle a few px below it, where the match lands nothing). So the hit
// may find him in the air, lying down or in the middle of an attack, and the
// move waits until he has landed, got up or been knocked out of it. A shock that
// finds him in the air would hold him there for good (it sets his gravity to 0):
// he is made to fall (`phaseHangs`, the match's own fall), so he lands and the
// move begins. While he waits he is given no
// input (`phaseDue`): a press would start a move of his own the tick his
// reaction ends, and he would never be able; and he enters no command and answers no guard with a counter
// (`phaseDue`, read by match.ts), so one he made on the very tick of the blow,
// which the blow knocked him out of, does not come out as his reaction ends
// either (nor can one that was in his buffer: its 128 ticks are gone before the
// move is over). The move says when the phase begins: its `phase` event (at the
// crack's burst) switches it on. He is safe until the move is over, and not a
// tick longer: the tick he is out of `script` once it has begun (`phaseOut`), or
// enters a command of his own (`phaseFree`), which a press made as it ends does
// the same tick.
//
// The net under all of it: a fighter who has been due for more than DUE_LIMIT
// ticks (5 s) that no hold had him and no stop froze begins the move wherever he
// is, put on the floor and out of whatever he was in. Every case above waits for
// a state to end that the safety may keep from ending (a shock above the floor,
// a hold that leaves him below it, whatever a script does next); the net does
// not depend on the case, so the crack never waits for ever. A hold that has him
// is its holder's to end (the longest the sweeps saw ran 2.4 s), and a stop its
// own; what a plain reaction needs is 3.3 s at most (a launch, a bounce, the
// knockdown and the getting up, as the sweeps saw), so 5 s never cuts one.
//
// The phase. From the event to the end of the round, and gone at the next, the
// spec's settings apply, each read by the rule that owns the thing it changes
// (rules/index.ts names what the screen reads):
//
// - `stocks`: his gauge is topped up to that many stocks, if he has fewer (here);
// - `memory`: his move memory keeps `slots` moves and learns at `learnAt`
//   (rules/memory.ts);
// - `guard` false: no guard of any kind, neither the hold-back guard nor the
//   guard key nor a walking guard (match.ts reads phaseUnguarded);
// - `walk`: the speed he walks at, forward and back in the same proportion
//   (phaseWalk);
// - `armour`: the armour stays on (rules/armour.ts);
// - `tint`, `swap`, `aura`: the colour his drawings wear, the swap they wear
//   next to the one another rule asks for, and the object that plays behind him
//   (the screen, through phaseTint, phaseSwap and phaseAura); they fade out over
//   FADE_TICKS when the round is decided, as the others end;
// - `cpu`: a CPU plays the table (CpuVM.reset), and its own again next round.
//
// A decided round (a KO, or the time out) ends the phase, and a fighter not yet
// in the move is not due for it.

// How long the tint and the aura fade as a decided round ends the phase: 0.3 s.
export const FADE_TICKS = 30;

// How long he may be due, in ticks, before the move begins wherever he is: 5 s.
export const DUE_LIMIT = 500;

// The player variable his scripts test (match.ts reads it through phaseRead):
// 1 while the phase is on, else 0. A move that only works in it (BLASTER
// VOLTEKKA) refuses itself without.
export const PHASE_ON = 38;

// The state the match keeps on the fighter: due (the hit has put him in it and
// its move has not begun), safe (nothing hits him), on, how long it has been on
// (the aura's loop), the ticks left of the look's fade once it ends, how many
// ticks he has been due and free of hold and stop (the net's count), and the CPU table it swapped out,
// which the next round gives back.
export interface Phase {
  due: boolean;
  safe: boolean;
  on: boolean;
  age: number;
  fade: number;
  wait: number;
  table: readonly CpuEntry[] | null;
}

// Use the whole contact's damage, including any delayed strikes. He is due
// for his phase if that crosses the spec's mark and leaves him standing. Calls
// memoryEnd, which ends a full recall for him. Returns whether he is due now.
export function phaseHit(f: Fighter, before: number, after: number) {
  const spec = phaseOf(f.who);
  if (!spec || f.phase || after <= 0) return false;
  const mark = lifeMark(f, spec.at);
  if (before <= mark || after > mark) return false;
  f.phase = {
    due: true,
    safe: true,
    on: false,
    age: 0,
    fade: 0,
    wait: 0,
    table: null,
  };
  memoryEnd(f);
  return true;
}

// Whether nothing can hit the fighter now: from the hit that made him due until
// his phase's move is over.
export const phaseSafe = (f: Fighter) => !!f.phase?.safe;

// Whether he is due for the move and not in it yet: he reads no input (the match
// gives him none) and enters no command (match.ts, command() and counter()), so
// whatever he presses, or pressed on the tick of the blow, cannot start a move of
// his own as his reaction ends.
export const phaseDue = (f: Fighter) => !!f.phase?.due;

// He has entered a command of his own (never while he is due): his move is over,
// even as it ends (the same tick, from a press made in its last ticks), where he
// is never out of `script`.
export function phaseFree(f: Fighter) {
  if (f.phase) f.phase.safe = false;
}

// The end of his tick: he is out of the move, in no `script` and with none
// queued, so the safety ends on this tick, the first he is free to act, and not
// on the next: a blow of one tick that lands on it lands, as it does on one who
// presses a button on it.
export function phaseOut(f: Fighter) {
  const phase = f.phase;
  if (phase?.safe && !phase.due && f.action !== 'script' && !f.pending)
    phase.safe = false;
}

// Whether he is able to begin the move: alive, on his feet on the floor (or a few
// px below it, where some holds and rushes leave him standing at rest: the match
// calls him airborne only above it or rising, y < 0 || vy < 0) in no move, stop
// or queue, or behind a walking guard, whose script the move replaces, or in the
// shock that loops until a strike ends it (none can, he is safe), which it
// replaces too, unless a hold still has him (its holder frees him).
const able = (f: Fighter) =>
  f.hp > 0 &&
  !f.pending &&
  f.hitStop === 0 &&
  f.y >= 0 &&
  f.vy === 0 &&
  f.action !== 'takeoff' &&
  (neutralActions.has(f.action) ||
    (f.action === 'shock' && !f.held) ||
    guardWalkUp(f));

// Whether he hangs in the air, due: in the shock that loops above the floor
// (it sets his gravity to 0, and nothing but a strike ends it, which none can
// while he is safe), with no hold on him and nothing queued. The match makes
// him fall (`Match.fall`), so he lands and the move begins.
export const phaseHangs = (f: Fighter) =>
  !!f.phase?.due &&
  f.hp > 0 &&
  f.action === 'shock' &&
  !f.held &&
  f.y < 0 &&
  f.hitStop === 0 &&
  !f.pending;

const toward = (f: Fighter, other: Fighter) => (other.x < f.x ? -1 : 1);

// One tick, before the fighter's own step: the look's fade counts down; a fighter
// who is due and able enters the move, turned to `other`, or one who has waited
// for more than DUE_LIMIT ticks free of a hold and a stop, wherever he is; a decided
// round (`over`) ends the phase and cancels one that has not begun. Returns
// whether he entered the move: the match lets go of whoever he last met (the
// attacker's hold reaches him no more).
export function phaseStep(
  f: Fighter,
  other: Fighter | undefined,
  over: boolean,
) {
  const phase = f.phase;
  const spec = phaseOf(f.who);
  if (!phase || !spec) return false;
  if (phase.on || phase.fade) phase.age++;
  if (phase.fade) phase.fade--;
  if (over) {
    phase.due = false;
    if (phase.on) [phase.on, phase.fade] = [false, FADE_TICKS];
  }
  if (!phase.due) return false;
  // The net under every rule above: whatever state he waits in that nothing
  // ends while he is safe, the move begins once he has waited long enough. The
  // ticks a hold has him or a stop freezes him do not count: they end in the
  // engine's own time (a super's pause runs for hundreds of ticks).
  const free = !f.held && f.hitStop === 0;
  if (free) phase.wait++;
  const forced = free && phase.wait > DUE_LIMIT && f.hp > 0;
  if (!able(f) && !forced) return false;
  phase.due = false;
  if (other) f.facing = toward(f, other);
  // Standing a few px below the floor, he is put on it: the move draws him
  // there for as long as it runs. From any other state it takes him out of it
  // and from the air: still, on the floor.
  f.y = 0;
  if (forced) Object.assign(f, { vy: 0, ax: 0 });
  f.entry = 0;
  f.pending = { key: spec.move };
  markActing(f);
  return true;
}

// The move's `phase` event: the phase is on, with the spec's gauge and CPU. A
// fighter the event finds in no phase (a move played apart from a hit) is put in
// one, so it is once a round all the same. A decided round, or a phase that is on
// already, does nothing.
export function phaseBegin(f: Fighter, over: boolean, cpu?: CpuVM | null) {
  const spec = phaseOf(f.who);
  if (!spec || over) return;
  const phase = (f.phase ??= {
    due: false,
    safe: false,
    on: false,
    age: 0,
    fade: 0,
    wait: 0,
    table: null,
  });
  if (phase.on) return;
  Object.assign(phase, { on: true, age: 0, fade: 0 });
  if (spec.stocks && f.stock < spec.stocks) {
    f.stock = Math.min(spec.stocks, f.maxStock);
    f.power = 0;
  }
  if (spec.cpu && cpu) {
    phase.table = cpu.entries;
    cpu.reset(spec.cpu);
  }
}

// The next round seats new fighters: a CPU he swapped gets its own table back.
export function phaseRestore(f: Fighter, cpu: CpuVM | null | undefined) {
  if (f.phase?.table && cpu) cpu.reset(f.phase.table);
}

// The spec's settings while the phase is on, else none.
export const phaseSettings = (f: Fighter) =>
  f.phase?.on ? phaseOf(f.who) : undefined;

// The player variable as his scripts read it, or undefined for any other.
export const phaseRead = (f: Fighter, variable: number) =>
  variable === PHASE_ON && phaseOf(f.who) ? Number(!!f.phase?.on) : undefined;

// Whether he may not guard at all while it is on.
export const phaseUnguarded = (f: Fighter) => phaseSettings(f)?.guard === false;

// Whether his armour stays on while it is on (rules/armour.ts).
export const phaseArmour = (f: Fighter) => !!phaseSettings(f)?.armour;

// How fast he walks: `speed`, his plain walk's (the same direction), becomes the
// spec's `walk` in the same proportion to `forward`, his plain forward walk's.
export function phaseWalk(f: Fighter, speed: number, forward: number) {
  const walk = phaseSettings(f)?.walk;
  return walk ? (speed * walk * SOURCE_VELOCITY_SCALE) / forward : speed;
}

// The look: on, or fading out as a decided round ended it.
const looks = (f: Fighter) =>
  f.phase && (f.phase.on || f.phase.fade > 0) ? f.phase : undefined;
// How much of the look shows: all of it on, less as it fades.
const strength = (f: Fighter) =>
  f.phase?.on ? 1 : (f.phase?.fade ?? 0) / FADE_TICKS;

// The swap his drawings wear: `base`, the one another rule asks for, and the
// spec's, together, as the one swap of the fighter's `swaps` that has both,
// built from the original colours of each (`base+swap`; the exporter makes it).
export function phaseSwap(f: Fighter, base: string | undefined) {
  const swap = looks(f) && phaseOf(f.who)?.swap;
  return swap ? (base ? `${base}+${swap}` : swap) : base;
}

// The colour (op 0x23's) his drawings wear: the spec's tint, fading out with
// the look.
export function phaseTint(f: Fighter): Color | undefined {
  const tint = looks(f) && phaseOf(f.who)?.tint;
  if (!tint) return undefined;
  const k = strength(f);
  return {
    ...tint,
    r: Math.round(tint.r * k),
    g: Math.round(tint.g * k),
    b: Math.round(tint.b * k),
  };
}

// The aura behind him: the frame of the spec's object now, from his feet, and
// how much of it shows.
export function phaseAura(f: Fighter) {
  const aura = looks(f) && phaseOf(f.who)?.aura;
  if (!aura) return undefined;
  return {
    pose: animationFrame(aura, f.phase!.age, f.who),
    alpha: strength(f),
  };
}
