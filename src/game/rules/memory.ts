import { animationDuration, hurtboxes, script } from '../animations';
import type { Action } from '../animations';
import type { Who } from '../characters';
import { memoryOf, phaseOf } from '../characters';
import { basicOf, entriesOf } from '../commands';
import { lifeMark, markActing } from '../matchActors';
import { neutralActions } from '../matchReactions';
import type { Effect, Fighter, Input, Spawner } from '../matchTypes';
import { guardWalkRaise, guardWalkUp } from './guardwalk';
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
// starts it empty, and replays and tests stay exact.
//
// The answer. A learned move that reaches him while he is free (standing,
// walking, crouching, guarding, behind a walking guard, rules/guardwalk.ts, or
// in the swipe below: not while he attacks, is in the air, is reeling, is down
// or gets up) is answered, from either side, and does no damage. The move
// meets nothing: it opens no cancel window and enters nothing it would on a
// hit. He turns to the attacker, and:
//
// - cut: it is not the attacker's own body but an object he owns (a shot, a
//   beam, a helper): the object goes (a fuse's burst takes the mark it was to
//   close with it, cutObject in rules/marks.ts), and the `slash` shows where it
//   met him, with the `cut` sound;
// - turned aside: the attacker's own strike from beyond the riposte's reach:
//   the slash too, with the `clang`. During FULL RECALL the immediate parry
//   strike also catches these long melee attacks.
// - caught: the attacker's own strike within the riposte's reach: the attacker
//   freezes for CATCH_FREEZE ticks and he enters the `riposte`, with the
//   `spark` where it met him and the `clang`. Nothing avoids it: for the
//   riposte the caught attacker has a body whatever his drawing shows and
//   wherever he is, in front of the lance and no higher than its box
//   (caughtBodies), and its box carries the unguardable kind bit.
//
// A cut or turned-aside move plays his `swipe` too (an armoured flick of the
// lance) only from a plain stand (SWIPES_FROM: standing, walking, turning), and
// not again while he plays it: the slash is all a volley's later shots get, so
// the swipe cannot keep him from acting; a crouching or guarding fighter stays
// as he is, and one behind a walking guard stays behind it (it holds as long
// as its key is). A catch leaves the guard for the riposte, and gives it back
// when the riposte is over if its key is still held (guardWalkRaise); a shot
// cut on the riposte's first free tick queues the swipe, and it is given back
// when that is over instead.
//
// Reach is measured along the floor: the distance between his position and the
// attacker's (whatever the attacker's height or body, which may be none at that
// tick) against how far the riposte's first box reaches from his position, the
// lance's length: 150 source px, 225 canvas px for DELTA.
//
// The match calls in where a contact applies (memoryMeets), and the screen
// reads the tell through rules/index.ts: the swap the fighter's spec names
// (`tell`) while he is not free.
//
// The row of shards under his name (Part 3, hud.ts) reads the slots through
// memoryRow: one shard for each slot his spec gives (`slots`, up to five),
// filled in the order the moves were met, each empty, seen or learned. Two more
// states are the burn and the full recall (HPA-1010, below).
//
// The burn (HPA-1010). A move of his can burn what he holds, through the `burn`
// event (memoryBurn): every shard shows burnt for BURN_TICKS ticks and the
// memory is empty after them. With `later` the burn is owed until the move he
// plays ends, however it ends (a cut or a hit as well: he spent the super), so
// a move that counts his shards as it goes (FLASHBACK) burns them when it is
// done. A command of his that enters a move pays it on the spot (memorySettle,
// from match.ts): the move he leaves may carry the entry of the one he enters (a
// second FULL RECALL typed as its PAYBACK ends), which the next tick cannot tell
// from the same move going on. A burnt memory answers nothing and notes nothing:
// a move he is hit by in those ticks is lost. As the shards he holds start to
// burn the memory's `burn` sound plays, once: none for a burn that finds no
// shard (nothing shows burnt), or one already burnt, whichever way it comes (a
// script's event, a deferred one or the payback's).
//
// The full recall (HPA-1010). The `recall` event begins it (it needs the
// spec's `recall` block; the white and the shards come at once, and its
// `start` form, at the end of the cast, starts the clock): for `ticks` ticks
// every move counts as learned, so
// every strike that reaches him while he is free is caught and every shot cut,
// the shards are white and read ALL, going out one at a time as the ticks run
// down (memoryRecall's count, kept from the clock), and nothing is noted. He
// does not guard while it runs (memoryUnguarded) and nothing else of his
// counts as a super. His throws and a hit that finds him busy or in the air
// land as ever. A catch is counted (`caught`). It always ends in the spec's
// `payback`: once the time is out (or at once, when a move of his enters the
// payback earlier) the rule enters that script as soon as he is able (on the
// ground, in no move, in no stop: memoryPayback), however late (a riposte, a
// hit, a knockdown and a shock super of the opponent's are waited out: it
// begins when he is free, which after a shock super is when the super ends), and
// never twice (`paying` is set by the script's own `payback` event). Its
// `payback` event makes the shards flash for `flash` ticks and owes the burn:
// when the payback ends, however it ends, the recall is over and the shards
// burn. The payback's damage grows by `bonus` for each move caught (up to `max`,
// memoryBoost). The crystal cracking (the phase rule, rules/phase.ts) calls
// memoryEnd, which ends it at once with no payback.
// A round that is decided, or a KO, ends it too: a payback he was not yet free
// for is lost with it. Scripts read it through player variables (memoryRead): the
// shards he has learned, the state of the recall, and whether one may start.
//
// A move of his can flash the name of a shard on the stage (`name`, which the
// screen draws through rules/index.ts): FLASHBACK's cuts say what each was.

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
// not burning), the shards the full recall still lights (0: off), the attacker
// he last caught, whom his riposte meets, and whether that riposte began
// behind a walking guard, which goes back up when it is over. Then the full
// recall's state (null: off), the entry of the move whose end burns the memory
// (null: none owed) and the names on the stage.
export interface Memory {
  slots: Slot[];
  met: number;
  burnt: number;
  recall: number;
  riposteTarget?: Fighter;
  walled?: boolean;
  full?: Full | null;
  owed?: number | null;
  names?: Name[];
}

// A full recall that has begun: the ticks left of the time every move is
// learned (0 once it is up), whether that time waits for its cast to be done,
// the moves caught in it, whether its payback has begun, the ticks the shards
// still flash for it and the command entry that cast it (the payback is the
// same move's end).
export interface Full {
  ticks: number;
  waiting: boolean;
  caught: number;
  paying: boolean;
  flash: number;
  entry: number;
}

// A name the stage shows: the move's label where it was flashed, in canvas px
// (y from the floor), and the ticks it has left.
export interface Name {
  label: string;
  x: number;
  y: number;
  left: number;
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

// A contact as the match has it: `f` strikes `target` with `source`, his own
// body or an object of his, with a box that has damage or not (`damaging`),
// which may be a grab (`grab`), guarded or not (`blocked`), at (x, y) in canvas
// px.
export interface Meeting {
  f: Fighter;
  target: Fighter;
  source: Fighter | Effect;
  damaging: boolean;
  grab: boolean;
  blocked: boolean;
  x: number;
  y: number;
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

// The player variables his scripts test (match.ts reads them through
// memoryRead, as the timed state's is read): how many shards he has learned
// (burnt, empty or all-learned ones count none), where his full recall is (0
// off, 1 running, 2 time out or paying back: no other super may start, and
// another recall does nothing) and whether his recall's command does anything
// (one running: it fires the payback; none, his life above the spec's mark: it
// starts one).
export const MEMORY_LEARNED = 35;
export const RECALL_STATE = 36;
export const RECALL_MAY = 37;

// How long a name stays on the stage: 0.5 s.
export const NAME_TICKS = 50;

// The shards flash on and off every FLASH_STEP ticks as the payback begins.
const FLASH_STEP = 4;

const BASICS = { punch: 'PUNCH', kick: 'KICK', hitUp: 'HIT UP' } as const;

// Where he plays the swipe: on his feet, in no guard and in no move.
const SWIPES_FROM = new Set<Action>(['idle', 'walk', 'backwalk', 'turn']);

// The memory's settings as the fighter has them now: his spec's `memory`, with
// the slots and learn count his phase gives (spec.json `phase.memory`, HPA-1010)
// while it is on. The row only grows: the exporter refuses a phase with fewer
// slots than his own, so the moves he holds are all still shown.
function specOf(f: Fighter): MoveMemory | undefined {
  const spec = memoryOf(f.who);
  const phase = f.phase?.on && phaseOf(f.who)?.memory;
  return spec && phase ? { ...spec, ...phase } : spec;
}

// The label of `who`'s command entry: PUNCH, KICK or HIT UP for the basics,
// whatever their entries are called, else the entry's name in capitals, cut to
// seven letters; none for a throw, which is never noted. (The HUD fits what is
// wider than its place, as the CJK names are.)
export function moveLabel(who: Who, entry: number): string | undefined {
  const basic = basicOf(who, entry);
  if (basic === 'throw') return undefined;
  return basic
    ? BASICS[basic]
    : [...entriesOf(who)[entry - 1].name.trim().toUpperCase()]
        .slice(0, 7)
        .join('')
        .trimEnd();
}

// Whether the fighter is in his riposte, or in his swipe.
const riposting = (f: Fighter) => {
  const spec = memoryOf(f.who);
  return (
    f.action === 'script' &&
    !!spec &&
    (f.branch === spec.riposte || f.branch === spec.parry?.strike)
  );
};
const swiping = (f: Fighter) =>
  f.action === 'script' && f.branch === memoryOf(f.who)?.swipe;

export const stockCounterHit = (f: Fighter, target: Fighter) =>
  f.action === 'script' &&
  f.caught === target &&
  f.branch === memoryOf(f.who)?.stockParry?.strike;

// Whether the fighter is free: on his feet in neutral (standing, walking,
// turning, crouching or guarding), behind a walking guard or in the swipe he
// plays as he cuts or turns a move aside (so a volley is cut shot by shot). He
// is not while he attacks (a script), jumps, falls or reels. On his feet is on
// the floor or a few px below it, where some holds and rushes leave him at rest
// (the match calls him airborne above it, y < 0, or rising).
export const memoryFree = (f: Fighter) =>
  guardWalkUp(f) ||
  swiping(f) ||
  (f.y >= 0 && f.action !== 'takeoff' && neutralActions.has(f.action));

// The swap the fighter's drawings wear now: his full recall's (white crystals)
// while it runs, else his spec's `tell` while he is not free.
export function memorySwap(f: Fighter): string | undefined {
  const spec = memoryOf(f.who);
  if (f.memory?.full && spec?.recall) return spec.recall.swap;
  return spec?.tell && !memoryFree(f) ? spec.tell : undefined;
}

const EMPTY: ShardView = { state: 'empty', label: '' };
const ALL: ShardView = { state: 'full', label: RECALL_LABEL };

// The row of shards under his name, from his face outward: a shard for each
// slot his spec gives, the moves he has met first, in the order he met them,
// then empty ones; none for a fighter with no memory. A full recall shows its
// count of shards white from his face and the rest empty, whatever he holds; a
// burn, the moves he holds cracked.
export function memoryRow(f: Fighter): ShardView[] | undefined {
  const spec = specOf(f);
  if (!spec) return undefined;
  const memory = f.memory;
  // The payback's flash: every shard on and off together.
  if (memory?.full?.flash)
    return Array.from({ length: spec.slots }, (): ShardView =>
      Math.floor(memory.full!.flash / FLASH_STEP) % 2 === 0 ? ALL : EMPTY,
    );
  return Array.from({ length: spec.slots }, (_, i): ShardView => {
    // A recall that is set shows its own shards, white and going out, and none
    // once its time is out: never what he held before it, which does not
    // answer.
    if (memory?.recall || memory?.full) return i < memory.recall ? ALL : EMPTY;
    const slot = memory?.slots[i];
    if (!slot) return EMPTY;
    if (memory!.burnt) return { state: 'burnt', label: '' };
    return {
      state: slot.count >= spec.learnAt ? 'learned' : 'seen',
      label: moveLabel(slot.who, slot.entry)!,
    };
  });
}

// Burns what he holds (the `burn` event): every shard he has shows burnt for
// BURN_TICKS ticks, and the memory is empty after them. A burn owed to the move
// he plays is paid by it. Returns the sound of the shards starting to burn: none
// when he holds no shard or they already burn.
export function memoryBurn(f: Fighter) {
  const memory = held(f);
  // A super entered as a payback ends is the burn that payback owed.
  if (memory.owed != null && memory.full?.paying) memoryEnd(f);
  const burning = memory.slots.length > 0 && !memory.burnt;
  memory.burnt = BURN_TICKS;
  memory.owed = null;
  return burning ? specOf(f)?.burn : undefined;
}

// Pays the burn a move of his owed, if one is, now (the end of a payback ends
// the recall with it, memoryBurn): the match calls it as a command of his own
// enters, since the move he leaves may carry the entry of the one he enters (a
// FULL RECALL typed as its PAYBACK ends), which memoryStep alone cannot tell
// from the same move going on. Returns the burn's sound (memoryBurn's).
export function memorySettle(f: Fighter) {
  return f.memory?.owed != null ? memoryBurn(f) : undefined;
}

// Owes the burn until the move he plays ends (the `burn` event's `later`),
// however it ends: it is his move's entry that is kept, so the burn comes the
// tick after he is out of it (hit, knocked out or done).
export function memoryBurnLater(f: Fighter) {
  held(f).owed = f.entry;
}

// Lights the first `lit` shards of the row white, reading ALL; 0 ends it, and
// so does less (the count may go below it). A full recall keeps it from its
// clock (memoryStep).
export function memoryRecall(f: Fighter, lit: number) {
  held(f).recall = Math.max(0, lit);
}

// Whether the full recall's time is still running: every move counts as
// learned. Out of time, or once its payback has begun, it is not.
const running = (full: Full | null | undefined): full is Full =>
  !!full && !full.paying && full.ticks > 0;

// The full recall he is in, unless it is over: a payback he has left (it ran
// out, or a hit took him out of it) is over, though the burn it owes is paid as
// the next tick begins (memoryStep), so what he is told on the tick it ends is
// that he is out of it.
function recalling(f: Fighter) {
  const full = f.memory?.full;
  const playing =
    f.action === 'script' &&
    f.entry === full?.entry &&
    f.age < animationDuration(f.branch!, f.who);
  return full?.paying && !playing ? null : full;
}

// The player variable `variable` as his scripts read it (match.ts): the shards
// he has learned, the full recall's state and whether his recall's command does
// anything. Undefined for any other variable, and for a fighter with no memory.
export function memoryRead(f: Fighter, variable: number) {
  const spec = memoryOf(f.who);
  if (!spec) return undefined;
  const full = recalling(f);
  if (variable === MEMORY_LEARNED) return learned(f).length;
  if (variable === RECALL_STATE) return !full ? 0 : running(full) ? 1 : 2;
  // It does something with one running (it fires the payback) or with none
  // while his life is above the mark and he is in no phase (it starts one).
  if (variable === RECALL_MAY)
    return spec.recall &&
      (running(full) ||
        (!full && !f.phase?.on && f.hp > lifeMark(f, spec.recall.above)))
      ? 1
      : 0;
  return undefined;
}

// The slots he has learned, in the order of the row: none while he is burnt or
// in a full recall (its shards are not his own).
function learned(f: Fighter): Slot[] {
  const spec = specOf(f);
  const memory = f.memory;
  if (!spec || !memory || memory.burnt || memory.full) return [];
  return memory.slots.filter((s) => s.count >= spec.learnAt);
}

// The full recall begins (the `recall` event): every shard lit, white, and his
// look white, with the spec's ticks waiting; `start` (the event once more,
// as his cast ends) lets them run.
export function recallBegin(f: Fighter, start: boolean) {
  const spec = specOf(f);
  if (!spec?.recall) return;
  if (start) {
    if (f.memory?.full) f.memory.full.waiting = false;
    return;
  }
  const memory = held(f);
  memory.full = {
    ticks: spec.recall.ticks,
    waiting: true,
    caught: 0,
    paying: false,
    flash: 0,
    entry: f.entry,
  };
  memory.recall = spec.slots;
}

// The payback begins (the `payback` event, in the script that is the payback,
// entered by his command or by memoryPayback): he turns to `other`, the shards
// flash, and the burn is owed until the move ends. It does nothing without a
// recall that has not begun its payback.
export function recallPayback(f: Fighter, other?: Fighter) {
  const spec = memoryOf(f.who)?.recall;
  const memory = f.memory;
  const full = memory?.full;
  if (!spec || !memory || !full || full.paying) return;
  Object.assign(full, { paying: true, ticks: 0, flash: spec.flash });
  memory.recall = 0;
  memory.owed = f.entry;
  if (other) f.facing = toward(f, other);
}

// The payback is due and he is able: on the ground (or a few px below it, as
// the phase rule's `able` takes it, and put on it), in no move, in no stop, with
// nothing queued for him. The rule enters it for him, turned to `other` and as
// the move that cast the recall (so it is a super's), whenever he first is,
// whatever he was doing when the time ran out (the shock that opens a hold
// super of the opponent's is waited out with the super). Returns whether it did.
export function memoryPayback(f: Fighter, other?: Fighter) {
  const spec = memoryOf(f.who)?.recall;
  const full = f.memory?.full;
  if (
    !spec ||
    !full ||
    full.paying ||
    full.ticks > 0 ||
    // Wait for the opponent to land and rise after a catch, VAULT or
    // OVERHEAD SLAM. The expired timer grants no extra catches.
    other?.action === 'sweep' ||
    other?.action === 'launchUp' ||
    other?.action === 'launchDown' ||
    other?.action === 'slamBounce' ||
    other?.action === 'bounceDown' ||
    other?.action === 'knockdown' ||
    other?.action === 'getUp' ||
    f.pending ||
    f.hitStop > 0 ||
    f.y < 0 ||
    f.vy !== 0 ||
    f.action === 'takeoff' ||
    !neutralActions.has(f.action)
  )
    return false;
  if (other) f.facing = toward(f, other);
  // A few px below the floor, he is put on it: the move draws him there.
  f.y = 0;
  f.entry = full.entry;
  f.super = true;
  f.pending = { key: spec.payback };
  markActing(f);
  return true;
}

// The full recall ends at once, with no payback (the phase rule calls it when
// the crack's hit lands, rules/phase.ts; a KO and a decided round end it too). The burn it owes, if its
// payback has begun, still comes.
export function memoryEnd(f: Fighter) {
  const memory = f.memory;
  if (!memory) return;
  // The names a move flashed go with it: nothing steps once a round is decided.
  memory.names = [];
  if (!memory.full) return;
  memory.full = null;
  memory.recall = 0;
}

// Whether he may not guard: not while his full recall runs, nor through its
// payback.
export const memoryUnguarded = (f: Fighter) => !!f.memory?.full;

// The damage a box of his own does: the payback's grows by the spec's bonus
// for each move he caught (up to its max).
export function memoryBoost(f: Fighter, damage: number) {
  const spec = memoryOf(f.who)?.recall;
  const full = f.memory?.full;
  return full?.paying && spec && damage > 0
    ? damage + spec.bonus * Math.min(full.caught, spec.max)
    : damage;
}

// The colour his drawings wear while his full recall runs (the spec's `glow`,
// op 0x23's), none otherwise (scene.ts).
export const memoryGlow = (f: Fighter) =>
  f.memory?.full ? memoryOf(f.who)?.recall?.glow : undefined;

// Flashes the name of his `index`th learned shard on the stage, at (`x`, `y`)
// source px from him (x along his facing, y from where he stands). Nothing for
// a shard he has not.
export function memoryName(f: Fighter, index: number, x: number, y: number) {
  const slot = learned(f)[index];
  if (!slot) return;
  (held(f).names ??= []).push({
    label: moveLabel(slot.who, slot.entry)!,
    x: f.x + f.facing * x * 1.5,
    y: f.y + y * 1.5,
    left: NAME_TICKS,
  });
}

// The names on the stage now (scene.ts).
export const memoryNames = (f: Fighter) => f.memory?.names ?? [];

// One active tick: a burn counts down, and the memory is empty as it ends; a
// burn owed to the move he played is paid once he is out of it (and a payback
// that ended is over); the full recall's time and its shards count down, and
// a KO ends it; names fade; in his riposte he keeps turned to the attacker he
// caught, whom the bodies' push may carry past him while the attacker is held.
// Returns the sound of the burn it paid, if any (memoryBurn's).
export function memoryStep(f: Fighter) {
  const memory = f.memory;
  if (!memory) return undefined;
  if (memory.burnt && !--memory.burnt) {
    memory.slots = [];
    memory.met = 0;
  }
  let burn: number | undefined;
  if (
    memory.owed != null &&
    !(f.action === 'script' && f.entry === memory.owed)
  )
    burn = memorySettle(f);
  const { full } = memory;
  const spec = specOf(f);
  if (full && f.hp <= 0) memoryEnd(f);
  else if (full && spec?.recall) {
    if (full.paying) full.flash = Math.max(0, full.flash - 1);
    else if (full.ticks > 0 && !full.waiting) full.ticks--;
    memory.recall = full.paying
      ? 0
      : Math.ceil((full.ticks * spec.slots) / spec.recall.ticks);
  }
  if (memory.names)
    memory.names = memory.names
      .map((n) => ({ ...n, left: n.left - 1 }))
      .filter((n) => n.left > 0);
  if (memory.riposteTarget && riposting(f))
    f.facing = toward(f, memory.riposteTarget);
  return burn;
}

// A riposte that began behind a walking guard, once over, raises it again if
// its key is held now and he is on a plain stand (the swipe's: as the riposte
// ends the match reads the keys, so with forward held he is already walking).
// A swipe the riposte's first free tick queued (a learned shot cut then) is
// waited out the same way: the wall is kept until it is over, and raised then.
// The match calls it with this tick's keys, as the fighter's step is about to
// enter what is queued for it, which is the raise, queued as a pressed key's is,
// with the fighter acting (markActing): no hold-back guard works in it, as in a
// raise he pressed.
export function memoryWall(f: Fighter, input: Input) {
  const memory = f.memory;
  if (!memory?.walled || f.pending || riposting(f) || swiping(f)) return;
  memory.walled = false;
  const raise = SWIPES_FROM.has(f.action)
    ? guardWalkRaise(f, input)
    : undefined;
  if (raise === undefined) return;
  f.pending = { key: raise };
  markActing(f);
}

// Whether he answers the move that meets him as one he has learned: in a full
// recall every move is, while its time runs; once it is out, or while he is
// burnt, none is; else the one that has met him `learnAt` times (`slot`).
function answers(f: Fighter, spec: MoveMemory, slot: Slot | undefined) {
  const memory = f.memory;
  if (memory?.full) return running(memory.full);
  return !memory?.burnt && !!slot && slot.count >= spec.learnAt;
}

// Whether a clean opener is noted: not while he is burnt or in a full recall.
const noting = (f: Fighter) => !f.memory?.burnt && !f.memory?.full;

const slotOf = (f: Fighter, who: Who, entry: number) =>
  f.memory?.slots.find((s) => s.who === who && s.entry === entry);

const held = (f: Fighter) =>
  (f.memory ??= { slots: [], met: 0, burnt: 0, recall: 0 });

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

const toward = (f: Fighter, other: Fighter) => (other.x < f.x ? -1 : 1);

// The riposte's first box (its y is the box's centre, h its half height).
function lance(f: Fighter, riposte: number) {
  const hit = script(riposte, f.who).events.find((e) => e.op === 'box' && e.w);
  if (hit?.op !== 'box') throw new Error(`Script ${riposte} has no box`);
  return hit;
}

// Whether the riposte reaches the attacker: the floor distance between their
// positions is within the far edge of the riposte's first box from his own,
// the lance's length (in canvas px).
function reaches(f: Fighter, attacker: Fighter, riposte: number) {
  const hit = lance(f, riposte);
  return Math.abs(attacker.x - f.x) <= (hit.x + hit.w) * 1.5;
}

// The body the fighter's riposte meets on `target`, if `source` is it and he is
// holding `target` by a catch: the target's idle stance, at his own place along
// the floor, whatever his drawing shows and however high he is (a move with no
// body at that tick, or one only at his feet, or an attacker high in the air,
// is caught all the same). He keeps his own height as far as the riposte's box
// reaches, so the spark is on him; above the box's top he is brought down until
// the lowest edge of the stance is a pixel inside it, whatever that stance's
// feet are (a body that ends above the floor is met as well). The match gives
// them to the hit test.
export function caughtBodies(
  f: Fighter,
  source: Fighter | Effect,
  target: Fighter,
) {
  if (source !== f || !riposting(f) || typeof f.branch !== 'number')
    return undefined;
  // The extended strike belongs to the caught attacker alone.
  if (f.memory?.riposteTarget !== target)
    return f.branch === memoryOf(f.who)?.parry?.strike ? [] : undefined;
  const hit = lance(f, f.branch);
  const idle = hurtboxes('idle', 0, target.who);
  const bottom = Math.max(...idle.map((b) => b.y + b.h));
  const lower = Math.max(0, hit.y - hit.h - bottom + 1 - target.y / 1.5);
  return idle.map((b) => ({ ...b, y: b.y + lower }));
}

// A contact applies. A learned move that reaches him while he is free is
// answered (the contact does nothing more: true); any other that lands clean
// is noted, and the chime plays as it becomes learned. `cut` removes an object
// from the match.
export function memoryMeets(
  match: MemoryMatch,
  { f: attacker, target, source, damaging, grab, blocked, x, y }: Meeting,
  cut: (e: Effect) => void,
) {
  const spec = specOf(target);
  const { entry } = source;
  if (
    !spec ||
    !entry ||
    !damaging ||
    grab ||
    basicOf(attacker.who, entry) === 'throw'
  )
    return false;
  const owner = match.fighters.indexOf(target);
  const slot = slotOf(target, attacker.who, entry);
  const { parry, stockParry } = spec;
  const melee = source === attacker;
  const stance = target.branch === stockParry?.stance ? stockParry : parry;
  const manual =
    melee &&
    stance &&
    target.action === 'script' &&
    target.branch === stance.stance &&
    target.age < stance.ticks;
  if (
    (manual || (answers(target, spec, slot) && memoryFree(target))) &&
    (!target.pending ||
      ('key' in target.pending && target.pending.key === spec.swipe))
  ) {
    if (slot) slot.met = ++target.memory!.met;
    const walled = guardWalkUp(target);
    const close = melee && reaches(target, attacker, spec.riposte);
    const counter = manual
      ? stance
      : melee && !close && running(target.memory?.full)
        ? parry
        : undefined;
    const caught = !!counter || close;
    const facing = toward(target, attacker);
    // The spark where a catch met him, else the slash across what he cut or
    // turned aside, at the contact and facing the attacker as he does.
    match.spawnObject({ x, y, facing }, owner, {
      flags: 6,
      action: caught ? spec.spark : spec.slash,
      offset: 0,
      x: 0,
      y: 0,
      slot: 0,
      z: 0x5d,
    });
    // The clang of a catch or a strike turned aside, the cut's own for an
    // object.
    match.sounds.push({
      owner,
      index: source === attacker ? spec.clang : spec.cut,
    });
    // An object goes; a strike is over: nothing it would have entered on a hit
    // follows, and its boxes are gone (a held attacker's would clash with the
    // riposte's, and strip it).
    if (source !== attacker) cut(source as Effect);
    else
      Object.assign(attacker, {
        onHit: 0,
        onGuard: 0,
        box: null,
        boxes: [],
      });
    // He turns to the attacker and answers, with the riposte, or with the swipe
    // where he plays it; behind a walking guard he stays as he is (it never
    // turns). The answer is no move of his list.
    let answer: number | undefined;
    if (counter) answer = counter.strike;
    else if (close) answer = spec.riposte;
    else if (SWIPES_FROM.has(target.action)) answer = spec.swipe;
    if (!walled || caught) target.facing = facing;
    if (answer !== undefined) {
      target.entry = 0;
      target.pending = { key: answer };
    }
    // A catch is an attack he begins, not a free stance: he is acting for the
    // riposte, and no hold-back guard works in it. The swipe leaves him free.
    // A wall still owed to him (a catch in the swipe after a riposte that
    // began behind it) stays owed through this riposte too.
    if (caught) {
      // A stance answers on the next tick. As in GON's KURENCOUNTER, the
      // stock answer uses the contact pair to hold and release the striker.
      attacker.hitStop = counter ? 1 : CATCH_FREEZE;
      if (counter && counter === stockParry) target.caught = attacker;
      const memory = held(target);
      memory.riposteTarget = attacker;
      memory.walled = walled || Boolean(memory.walled);
      if (running(memory.full)) memory.full.caught++;
      markActing(target);
    }
    return true;
  }
  if (
    !blocked &&
    !(target.reaction & 8) &&
    noting(target) &&
    note(target, spec, attacker.who, entry)
  )
    match.sounds.push({ owner, index: spec.chime });
  return false;
}
