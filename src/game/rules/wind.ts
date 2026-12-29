import { exported, script } from '../animations';
import type { ObjectKey } from '../animations';
import { authoredOf } from '../authored';
import { BACK_DASH, entriesOf, KEYS } from '../commands';
import type { Who } from '../characters';
import type { Effect, Fighter, Mode } from '../matchTypes';
import { sourceKey } from '../matchActors';
import { frozenReactions, guards } from '../matchReactions';
import { WIND, WIND_OFF } from '../wind';
import type { Wind, WindSetting } from '../wind';

// Authored (HPA-1050): the whole-stage wind, a match rule outside match.ts.
// One wind blows across the whole stage — off, right or left, normal or
// gale — and it belongs to the match, not a fighter, so it keeps its
// direction when the fighters change sides. The free-practice option sets it,
// or a fighter who brings it (HPA-1051, roundWind). It adds to motion the fighter's
// own physics makes, never to a scripted position, in three cases:
//
// 1. Plain walking (the free state's walk step) gains ±20% of its own step
//    this tick, ±40% in a gale.
// 2. Dashing — the dash or back-dash command entry, a typed → → and the
//    CPU's own dash entries included — gains the same share of its speed.
//    The dash's share ends where the run does: a jump or an attack out of
//    it plays as the scripted skill it is.
// 3. A body in free flight (jump, fall, launch, knockback through the air)
//    drifts 60 px/s downwind, 120 in a gale. Held victims, fighters frozen
//    in mid-air, win and draw animations and branched KO landings are left
//    out.
//
// Shots, anyone's, move ×1.5 downwind and ×0.5 into the wind (the gale's
// ×2 downwind only). In a gale an upwind shot flies at ×0.5, and the tick
// its travel reaches 150 px it stalls at once — its motion zeroes and it
// falls from that tick — and the floor deletes it. Objects of the
// grabbing move are no shots while its owner holds the victim: the
// finishing shot of a throw or super — VIPER FINAL's *viper fire, EN
// Chuck's doll — is choreographed to meet a victim who cannot move, and
// the wind must not blow it wide.
// The numbers live in WIND (../wind.ts); every value is a starting one.

// What the rule reads of the match.
export interface WindMatch {
  wind: Wind;
  fighters?: readonly Fighter[];
}

const SETTINGS: Record<WindSetting, Wind> = {
  off: { dir: 0, gale: false },
  right: { dir: 1, gale: false },
  left: { dir: -1, gale: false },
  galeRight: { dir: 1, gale: true },
  galeLeft: { dir: -1, gale: true },
};

// A round's wind, asked as it starts and again when the free-practice
// option's wind changes (Match.usePractice). In free practice an option other
// than Off wins. Otherwise the first active native wind fighter sets it,
// with priority to 1P. A waiting B.R. reinforcement has no effect on the
// earlier fights. Summons never set the wind.
export function roundWind(
  match: { mode: Mode; versus: boolean; natives: readonly Fighter[] },
  setting: WindSetting,
): Wind {
  if (match.mode === 'practice' && !match.versus && setting !== 'off')
    return { ...SETTINGS[setting] };
  const seat = match.natives.findIndex(
    (f) => f.present && !f.downed && authoredOf(f.who)?.wind,
  );
  // A round starts with the 1P facing right and the 2P left. It is read off
  // the seat, since a changed option asks mid-round, when they may have turned
  // or changed sides.
  if (seat < 0) return { ...WIND_OFF };
  return { dir: seat === 0 ? 1 : -1, gale: false };
}

// Reassess only when a wind fighter enters or falls. In particular a late
// mirror cannot turn the player's wind against her.
export function updateStoryWind(
  match: WindMatch & {
    mode: Mode;
    versus: boolean;
    natives: readonly Fighter[];
  },
  fighter: Fighter,
) {
  if (match.mode !== 'story' || !authoredOf(fighter.who)?.wind) return;
  if (
    match.natives.some(
      (f) => f !== fighter && f.present && !f.downed && authoredOf(f.who)?.wind,
    )
  )
    return;
  match.wind = roundWind(match, 'off');
}

// BE STILL reverses the direction captured on entry. Another cast may
// still be holding the stage quiet when this one finishes. If the last
// native wind fighter fell, a summon’s pending reversal has no wind to turn.
export function turnWind(match: WindMatch, from = match.wind.dir): void {
  if (!from || (!match.wind.dir && !match.wind.resume)) return;
  const dir = from === 1 ? -1 : 1;
  if (match.wind.resume) match.wind.resume = dir;
  else match.wind.dir = dir;
}

// The wind rises to a gale (for 30% life): no-op while off.
export function startGale(match: WindMatch): void {
  if (!match.wind.dir && !match.wind.resume) return;
  match.wind.gale = true;
}

// The action a key belongs to: 14 for both 14 and '14+7'.
const actionOf = (key: ObjectKey) => Number(String(key).split('+')[0]);

// Every timeline of the dash itself that a script can move its fighter
// into: its handlers, its test, random, stock, life and pick branches, the
// busy jump of its spawns, its closing jump inside the action, and the
// input and command branches it shares an action with — the run's own
// loops and continuations. What leaves the action is no longer the dash:
// a jump out of the run (an ↑ check or command) or an attack cancelled
// from it (YINAN's Savage) plays as the scripted skill it is, with none of
// the dash's share. Victim reactions are not among them either: they are
// queued by the hit test, not branched to by the move's own script.
function branchesOf(key: ObjectKey, who: Who): ObjectKey[] {
  const { events, end, next, offset = 0 } = script(key, who);
  const action = actionOf(key);
  const branches: ObjectKey[] = [];
  for (const event of events) {
    switch (event.op) {
      case 'input':
      case 'command':
        if (event.action && event.action === action)
          branches.push(sourceKey(event.action, event.offset));
        break;
      case 'handler':
      case 'test':
      case 'random':
      case 'pick':
        if (event.action) branches.push(sourceKey(event.action, event.offset));
        break;
      case 'stock':
      case 'life':
        if (event.target) branches.push(sourceKey(event.target, event.offset));
        break;
      case 'spawn':
        if (event.busy) branches.push(sourceKey(event.busy, event.busyOffset));
        break;
    }
  }
  if (end === 'jump' && next !== null && next === action)
    branches.push(sourceKey(next, offset));
  return branches;
}

// The machinery a strike or super carries and a run never does: a hitting
// box, or the attack bookkeeping of variables, stocks, randomness and
// stops. A script with none of it that moves its fighter sideways at a
// run's speed is a ground run — how the CPU's own dash entries (ZOMA's CPU
// DASHF 341, ANMC's 374, copies of the player's dash) are told from the
// attacks sitting beside them in the CPU tables, whatever their names.
function groundRun(key: ObjectKey, who: Who): boolean {
  if (!exported(key, who)) return false;
  let fast = false;
  for (const event of script(key, who).events) {
    switch (event.op) {
      case 'motion':
        if (Math.abs(event.vx) > 1500) return false;
        if (Math.abs(event.vx) >= 400) fast = true;
        break;
      case 'box':
        if (event.w && event.h) return false;
        break;
      case 'test':
      case 'stock':
      case 'life':
      case 'random':
      case 'pick':
      case 'freeze':
      case 'stop':
      case 'power':
      case 'responses':
      case 'color':
        return false;
    }
  }
  return fast;
}

// Each fighter's dash entries — every 'dash' key's command entry (DASH F)
// plus its back dash (holding back on the dash key) — and the timelines those
// entries' scripts can reach, read lazily once per fighter. The entry alone
// survives a hit that interrupts the dash, so the running timeline decides
// whether the fighter is still in the dash's own script.
const dashes = new Map<Who, { entries: number[]; scripts: Set<ObjectKey> }>();
function dashesOf(who: Who): { entries: number[]; scripts: Set<ObjectKey> } {
  let dash = dashes.get(who);
  if (!dash) {
    const keyEntries = [
      ...KEYS[who]
        .filter(([control]) => control === 'dash')
        .map(([, entry]) => entry),
      BACK_DASH[who],
    ];
    // The CPU's separate dash entries (cpu dash, CPU DASHF, CPU D…):
    // the wind acts on the CPU as on a player, so a CPU at a run takes
    // the player's share. The entries are told by their scripts, not
    // their names, which the sources truncate and mistype.
    const cpuEntries = entriesOf(who).flatMap((command, index) => {
      const actions = [...new Set([command.near, command.far].filter(Boolean))];
      return actions.length && actions.every((action) => groundRun(action, who))
        ? [index + 1]
        : [];
    });
    const entries = [...new Set([...keyEntries, ...cpuEntries])];
    const keyedEntries = new Set(keyEntries);
    const scripts = new Set<ObjectKey>();
    const queue: ObjectKey[] = [];
    for (const entry of entries) {
      const command = entriesOf(who)[entry - 1];
      if (!command) continue;
      // A key's own dash entry may have an air dash beside its ground run.
      // An entry the CPU check found has only its near/far actions proven;
      // its other stances join them only when they pass the same check.
      const actions = keyedEntries.has(entry)
        ? [command.air, command.near, command.far, command.crouch]
        : [
            command.near,
            command.far,
            ...[command.air, command.crouch].filter(
              (action) => action && groundRun(action, who),
            ),
          ];
      for (const action of actions) if (action) queue.push(action);
    }
    for (let key = queue.shift(); key !== undefined; key = queue.shift()) {
      if (scripts.has(key) || !exported(key, who)) continue;
      scripts.add(key);
      queue.push(...branchesOf(key, who));
    }
    dash = { entries, scripts };
    dashes.set(who, dash);
  }
  return dash;
}

const gale = (match: WindMatch) => (match.wind.gale ? 2 : 1);

// The wind's extra canvas px for the motion pass's placeX, by the fighter's
// state: a walk, a dash, or free flight. Everything else — every scripted
// skill, super, throw or grab, held victims, ground slides, guards, the
// intro — gets none.
export function windPush(match: WindMatch, f: Fighter): number {
  if (match.wind.dir === 0) return 0;
  const dir = match.wind.dir;
  // 1. Walking: the free state's walk step (Match.move).
  if (
    (f.action === 'walk' || f.action === 'backwalk') &&
    typeof f.moving === 'number'
  )
    return Math.abs(f.moving) * WIND.walk * gale(match) * dir;
  // 2. Dashing: the dash or back-dash command entry, a typed → → included,
  // while the running timeline is one the dash's own script can reach.
  if (f.action === 'script') {
    const dash = dashesOf(f.who);
    if (
      dash.entries.includes(f.entry) &&
      f.branch !== null &&
      dash.scripts.has(f.branch)
    )
      return Math.abs(f.vx) * WIND.walk * gale(match) * dir;
  }
  // 3. Free flight: jumps, falls, reaction launches and knockbacks through
  // the air. A guard among them never: the spec's no-push list leaves guards
  // nothing, and the free state carries a guarding body by velocity like any
  // other flight.
  // ponytail: an air attack pressed during a jump is a 'script', so it does
  // not drift; the jump drifts again only if the fighter falls freely
  // afterwards.
  if (
    f.moving === 'velocity' &&
    f.action !== 'script' &&
    f.action !== 'superHeld' &&
    !guards.has(f.action) &&
    !frozenReactions.has(f.action) &&
    f.action !== 'win' &&
    f.action !== 'draw' &&
    f.action !== 'koLand' &&
    !f.held
  )
    return WIND.drift * gale(match) * dir;
  return 0;
}

// Whether the object carries a box now: an onHit explosion has none left,
// and a cleared slot is no box (a copied-then-numbered boxes array can
// hold undefined).
const boxed = (e: Effect) =>
  e.box !== null || e.boxes.some((b) => b !== null && b !== undefined);

// The wind's say over an object after moveObjects' motion. True once a
// stalled shot reaches the floor with nothing queued, which the match takes
// as delete it. Only a shot — anyone's owned object with a box and sideways
// motion, no stage layer, screen object, follower or afterimage (ECHO's body,
// or one a wake's call dashes to its fighter) — ever moves here. One of the grabbing move never does while its owner holds the
// victim: it is part of the throw's or super's choreography — the doll
// chasing EN Chuck's victim, *viper fire striking VIPER FINAL's — placed to
// meet a victim who cannot move, which the wind must not blow wide. The
// object carries the move's command entry as Effect.entry, so an earlier
// move's shot still in flight keeps the wind.
export function windShot(match: WindMatch, e: Effect): boolean {
  // A stalled shot comes first, before the moving test and the wind-off
  // test: zeroing its vx must not drop it from the rule, and turning the
  // wind off or round must not leave it hanging in the air.
  const w = e.wind;
  if (w?.stalled) {
    // Held by a super's freeze, or spent: the rule does nothing this tick —
    // the freeze holds it still, an explosion does not fall.
    if (e.held || !boxed(e)) return false;
    // Otherwise it falls before the floor check: this tick's sideways move
    // is taken back and its motion zeroed, so a script that rewrites vx
    // cannot revive it, and it falls with a growing speed.
    e.x -= e.vx;
    e.vx = 0;
    e.ax = 0;
    w.fall += WIND.fall;
    e.y += w.fall;
    // Then the floor ends the stall: the very tick the fall reaches it, with
    // no hit or guard handler queued, the match deletes it. A stalled shot
    // never lands, so no landing handler plays; one queued first keeps
    // falling under the floor until the handler clears.
    return e.y >= 0 && e.pending === undefined;
  }
  if (match.wind.dir === 0) return false;
  const owner = match.fighters?.[e.owner];
  const grabMove = Boolean(owner?.grabbed) && e.entry === owner?.entry;
  if (
    e.owner < 0 ||
    e.stage ||
    e.screen ||
    e.follow ||
    e.echo ||
    e.dash ||
    !boxed(e) ||
    e.vx === 0 ||
    grabMove
  )
    return false;
  // The gale doubles the downwind aid; into the wind a shot flies at ×0.5,
  // gale or not.
  const downwind = Math.sign(e.vx) === match.wind.dir;
  const push =
    Math.abs(e.vx) *
    (downwind && match.wind.gale ? WIND.shot * 2 : WIND.shot) *
    match.wind.dir;
  e.x += push;
  // In a gale an upwind shot logs how far it has flown into the wind; the
  // tick the travel first reaches WIND.stall it stalls on the spot — that
  // tick's half-speed step stays taken, the motion zeroes, the first fall
  // lands, and the floor decision comes in this same call. From the next
  // tick the stalled branch at the top runs as today. Only such a shot
  // ever gets a wind record.
  if (match.wind.gale && !downwind) {
    const record = (e.wind ??= { travel: 0, fall: 0, stalled: false });
    record.travel += Math.abs(e.vx + push);
    if (record.travel >= WIND.stall) {
      record.stalled = true;
      e.vx = 0;
      e.ax = 0;
      record.fall += WIND.fall;
      e.y += record.fall;
      return e.y >= 0 && e.pending === undefined;
    }
  }
  return false;
}

// The HUD's read-out: the wind while it blows, nothing while off.
export function windShown(match: WindMatch): Wind | undefined {
  return match.wind.dir === 0 ? undefined : match.wind;
}
