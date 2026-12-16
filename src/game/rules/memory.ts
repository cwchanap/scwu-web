import { script } from '../animations';
import type { Who } from '../characters';
import { memoryOf } from '../characters';
import { basicOf, entriesOf } from '../commands';
import { neutralActions, struck } from '../matchReactions';
import type { Effect, Fighter, ScriptBox, Spawner } from '../matchTypes';
import { guardWalkUp } from './guardwalk';
import type { MoveMemory } from '../characters';

// Authored (HPA-1009): a move memory, a match rule kept outside match.ts like
// the clock. It is written for any fighter whose spec has a `memory` block
// (spec.json, art/README.md): nothing in it knows whose it is (DELTA's muscle
// memory is the first). A fighter keeps a short list of the moves that opened
// him up, and answers a move he has learned.
//
// What he notes. An opener: a damaging hit that lands clean (not guarded)
// while he is not already reeling (a hit or a guard sets `Fighter.reaction`
// bit 8 until he is back in neutral, so the later hits of a combo, and anything
// that finds him down or getting up, are not openers). Throws and command
// grabs never are (rules/giant.ts, isGrab, and the throw's own entry).
//
// What a move is: the command entry the attacker entered (`Fighter.entry`, set
// where a command enters a move and kept by its chain steps until he leaves
// `script`), kept with whose entry it is. Every attack of a basic's button is
// the one entry, so every punch, standing, crouching, jumping and in a chain,
// is one move, PUNCH, and the kick and Hit Up the same (commands.ts, basicOf);
// a skill or a super is its own entry. An object the attacker spawns carries
// the entry he was in when it was made (`Effect.entry`), so a shot is the move
// that threw it.
//
// The slots: `slots` moves at most, each with the number of times it has been
// noted. Noted once is seen, `learnAt` times is learned (the match plays the
// `chime`). With every slot taken, a new move takes the place of the one he
// has gone longest without meeting: a move is met when it is noted or answered
// (the slot keeps the number of its last meeting, from a count the memory
// makes). The state is `Fighter.memory`, so a round (which seats new fighters)
// starts it empty, replays and tests stay exact, and a fighter copy carries
// its own.
//
// The answer. A learned move that reaches him while he is free (standing,
// walking, crouching, guarding or behind a walking guard, rules/guardwalk.ts:
// not while he attacks, is in the air, is reeling, is down or gets up) is
// answered, from either side, and does no damage:
//
// - cut: it is not the attacker's own body but an object he owns (a shot, a
//   beam, a helper): the object goes, in a flash, and nothing more happens;
// - turned aside: the attacker's own strike from beyond the riposte's reach: a
//   flash, nothing more;
// - caught: the attacker's own strike within the riposte's reach: the attacker
//   freezes for CATCH_FREEZE ticks and he turns to him and enters the
//   `riposte`, whose box is the reach (its first box, placed from him toward
//   the attacker, must meet the attacker's body: the attacker is frozen, so
//   the box that is its reach is never dodged, and it carries the unguardable
//   kind bit, which nothing guards).
//
// The match calls in where a contact applies (memoryMeets), and the screen
// reads the tell through rules/index.ts: the swap the fighter's spec names
// (`tell`) while he is not free.
//
// The row of shards under his name (Part 3, hud.ts) reads the slots through
// memoryRow: one shard for each slot his spec gives (`slots`, up to five),
// filled in the order the moves were met, each empty, seen or learned. Two more
// states are for the later ticket that burns his memory and gives him a full
// recall (HPA-1010), which calls memoryBurn and memoryRecall; nothing in play
// does yet. Burnt: every shard he holds shows cracked for BURN_TICKS ticks, and
// the memory is empty after them (what he answers and notes in those ticks is
// that ticket's to say). Full recall: every shard of the row is white and reads
// ALL while the flag is set.

// How long an attacker the riposte catches is held: 0.3 s.
export const CATCH_FREEZE = 30;

// One of the moves that opened him: whose entry it is, the number of times it
// has been noted and when it was last met (the memory's count at the time).
export interface Slot {
  who: Who;
  entry: number;
  count: number;
  met: number;
}

// The slots, in the order they were filled (a replacement takes its
// predecessor's place), the count of meetings, the ticks the burn has left (0:
// not burning) and whether the full recall is on.
export interface Memory {
  slots: Slot[];
  met: number;
  burnt: number;
  recall: boolean;
}

// What the match gives the rule: the fighters (the sounds name their owners by
// seat), the sounds it plays and the objects it spawns.
export interface MemoryMatch {
  fighters: Fighter[];
  sounds: { owner: number; index: number }[];
  spawnObject(
    parent: Spawner,
    owner: number,
    event: {
      flags: number;
      action: number;
      offset: number;
      x: number;
      y: number;
      slot: number;
      z: number;
    },
  ): unknown;
}

// A contact as it applies: `attacker` strikes `target` with `source`, his own
// body or an object of his, with a damaging box that is not a grab (`counts`),
// guarded or not (`blocked`), at (x, y) in canvas px, facing as the box does.
export interface Meeting {
  attacker: Fighter;
  target: Fighter;
  source: Fighter | Effect;
  counts: boolean;
  blocked: boolean;
  x: number;
  y: number;
  facing: -1 | 1;
}

// A shard of the HUD (Part 3): the label of a move he has met and whether he
// has learned it.
export interface Shard {
  label: string;
  learned: boolean;
}

// What a shard of the row shows, and the name under it (none when it is empty
// or burnt, the move's when it is seen or learned, ALL on a full recall).
export type ShardState = 'empty' | 'seen' | 'learned' | 'burnt' | 'full';
export interface ShardView {
  state: ShardState;
  label: string;
}

// How long a burnt shard shows before the memory is empty: 1 s.
export const BURN_TICKS = 100;

// What every shard reads on a full recall.
export const RECALL_LABEL = 'ALL';

const BASICS = { punch: 'PUNCH', kick: 'KICK', hitUp: 'HIT UP' } as const;

// The label of `who`'s command entry: PUNCH, KICK or HIT UP for the basics,
// whatever their entries are called, else the entry's name cut to seven
// letters; none for a throw, which is never noted.
export function moveLabel(who: Who, entry: number): string | undefined {
  const basic = basicOf(who, entry);
  if (basic === 'throw') return undefined;
  return basic
    ? BASICS[basic]
    : [...entriesOf(who)[entry - 1].name.trim()].slice(0, 7).join('').trimEnd();
}

// Whether the fighter is free: on his feet in neutral (standing, walking,
// turning, crouching or guarding) or behind a walking guard. He is not while
// he attacks (a script), jumps, falls or reels.
export const memoryFree = (f: Fighter) =>
  guardWalkUp(f) ||
  (f.y === 0 && f.action !== 'takeoff' && neutralActions.has(f.action));

// The swap the fighter's drawings wear now (its spec's `tell`): while he is
// not free.
export function memorySwap(f: Fighter): string | undefined {
  const tell = memoryOf(f.who)?.tell;
  return tell && !memoryFree(f) ? tell : undefined;
}

// The moves he has met, in the order they were filled.
export function memoryShards(f: Fighter): Shard[] {
  const spec = memoryOf(f.who);
  return (f.memory?.slots ?? []).map(({ who, entry, count }) => ({
    label: moveLabel(who, entry)!,
    learned: count >= spec!.learnAt,
  }));
}

// The row of shards under his name, from his face outward: a shard for each
// slot his spec gives, the moves he has met first, in the order he met them;
// none for a fighter with no memory. A full recall shows every shard white; a
// burn, the moves he holds cracked.
export function memoryRow(f: Fighter): ShardView[] | undefined {
  const spec = memoryOf(f.who);
  if (!spec) return undefined;
  const { recall, burnt } = f.memory ?? { recall: false, burnt: 0 };
  if (recall)
    return Array.from({ length: spec.slots }, () => ({
      state: 'full',
      label: RECALL_LABEL,
    }));
  const row = memoryShards(f).map(({ label, learned }): ShardView =>
    burnt
      ? { state: 'burnt', label: '' }
      : { state: learned ? 'learned' : 'seen', label },
  );
  while (row.length < spec.slots) row.push({ state: 'empty', label: '' });
  return row;
}

// Burns what he holds (HPA-1010 calls it, nothing in play yet): every shard he
// has shows burnt for BURN_TICKS ticks, and the memory is empty after them.
export function memoryBurn(f: Fighter) {
  held(f).burnt = BURN_TICKS;
}

// Turns the full recall on or off (HPA-1010 calls it, nothing in play yet).
export function memoryRecall(f: Fighter, on: boolean) {
  held(f).recall = on;
}

// One active tick: a burn counts down, and the memory is empty as it ends.
export function memoryStep(f: Fighter) {
  const memory = f.memory;
  if (memory?.burnt && !--memory.burnt) {
    memory.slots = [];
    memory.met = 0;
  }
}

const slotOf = (f: Fighter, who: Who, entry: number) =>
  f.memory?.slots.find((s) => s.who === who && s.entry === entry);

const held = (f: Fighter) =>
  (f.memory ??= { slots: [], met: 0, burnt: 0, recall: false });

// Notes a move he met clean; whether that made it learned.
function note(f: Fighter, spec: MoveMemory, who: Who, entry: number) {
  const memory = held(f);
  let slot = slotOf(f, who, entry);
  if (!slot) {
    slot = { who, entry, count: 0, met: 0 };
    if (memory.slots.length < spec.slots) memory.slots.push(slot);
    else {
      const oldest = memory.slots.reduce((a, b) => (b.met < a.met ? b : a));
      memory.slots[memory.slots.indexOf(oldest)] = slot;
    }
  }
  slot.met = ++memory.met;
  return ++slot.count === spec.learnAt;
}

// Whether the riposte, from the fighter turned to the attacker, meets the
// attacker's body: its first box is how far the lance reaches.
function reaches(f: Fighter, attacker: Fighter, riposte: number) {
  const hit = script(riposte, f.who).events.find((e) => e.op === 'box' && e.w);
  if (hit?.op !== 'box') throw new Error(`Script ${riposte} has no box`);
  return !!struck(
    f,
    toward(f, attacker),
    hit as unknown as ScriptBox,
    attacker,
  );
}

const toward = (f: Fighter, other: Fighter) => (other.x < f.x ? -1 : 1);

// A contact applies. A learned move that reaches him while he is free is
// answered (the contact does nothing more: true); any other that lands clean
// is noted, and the chime plays as it becomes learned. `cut` removes an object
// from the match.
export function memoryMeets(
  match: MemoryMatch,
  { attacker, target, source, counts, blocked, x, y, facing }: Meeting,
  cut: (e: Effect) => void,
) {
  const spec = memoryOf(target.who);
  const { entry } = source;
  if (!spec || !entry || !counts || !moveLabel(attacker.who, entry))
    return false;
  const owner = match.fighters.indexOf(target);
  const slot = slotOf(target, attacker.who, entry);
  if (
    slot &&
    slot.count >= spec.learnAt &&
    memoryFree(target) &&
    !target.pending
  ) {
    slot.met = ++target.memory!.met;
    const caught =
      source === attacker && reaches(target, attacker, spec.riposte);
    match.spawnObject({ x, y, facing }, owner, {
      flags: 6,
      action: caught ? spec.spark : spec.cut,
      offset: 0,
      x: 0,
      y: 0,
      slot: 0,
      z: 0x5d,
    });
    match.sounds.push({ owner, index: spec.clang });
    if (source !== attacker) cut(source as Effect);
    else {
      // The strike is over: nothing it would have entered on a hit follows.
      attacker.onHit = attacker.onGuard = 0;
      if (caught) {
        attacker.hitStop = CATCH_FREEZE;
        target.facing = toward(target, attacker);
        target.pending = { key: spec.riposte };
      }
    }
    return true;
  }
  if (
    !blocked &&
    !(target.reaction & 8) &&
    note(target, spec, attacker.who, entry)
  )
    match.sounds.push({ owner, index: spec.chime });
  return false;
}
