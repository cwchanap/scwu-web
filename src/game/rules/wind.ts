import { exported, script } from '../animations';
import type { ObjectKey } from '../animations';
import { BACK_DASH, entriesOf, KEYS } from '../commands';
import type { Who } from '../characters';
import type { Effect, Fighter, Mode } from '../matchTypes';
import { sourceKey } from '../matchActors';
import { guards } from '../matchReactions';
import { WIND, WIND_OFF } from '../wind';
import type { Wind, WindSetting } from '../wind';

// Authored (HPA-1050): the whole-stage wind, a match rule outside match.ts.
// One wind blows across the whole stage — off, right or left, normal or
// gale — and it belongs to the match, not a fighter, so it keeps its
// direction when the fighters change sides. It adds to motion the fighter's
// own physics makes, never to a scripted position, in three cases:
//
// 1. Plain walking (the free state's walk step) gains ±20% of its own step
//    this tick, ±40% in a gale.
// 2. Dashing — the dash or back-dash command entry, a typed → → included —
//    gains the same share of its speed.
// 3. A body in free flight (jump, fall, launch, knockback through the air)
//    drifts 60 px/s downwind, 120 in a gale. Held victims, win and draw
//    animations and branched KO landings are left out.
//
// Shots, anyone's, move ×1.5 downwind and ×0.5 into the wind (the gale's
// ×2 downwind only). In a gale an upwind shot flies at ×0.5, and the tick
// its travel reaches 150 px it stalls at once — its motion zeroes and it
// falls from that tick — and the floor deletes it.
// The numbers live in WIND (../wind.ts); every value is a starting one.

// What the rule reads of the match.
export interface WindMatch {
  wind: Wind;
}

const SETTINGS: Record<WindSetting, Wind> = {
  off: { dir: 0, gale: false },
  right: { dir: 1, gale: false },
  left: { dir: -1, gale: false },
  galeRight: { dir: 1, gale: true },
  galeLeft: { dir: -1, gale: true },
};

// The free-practice option's wind. Windless everywhere else: VS, Vs. CPU,
// story and B.R. stay windless until SAIBA brings the wind (HPA-1051).
export function practiceWind(
  match: { mode: Mode; versus: boolean },
  setting: WindSetting,
): Wind {
  if (match.mode !== 'practice' || match.versus) return { ...WIND_OFF };
  // A fresh wind: the match owns and mutates its copy.
  return { ...SETTINGS[setting] };
}

// The wind turns about (for BE STILL, ADVENT…): no-op while off.
export function turnWind(match: WindMatch): void {
  if (match.wind.dir === 0) return;
  match.wind.dir = match.wind.dir === 1 ? -1 : 1;
}

// The wind rises to a gale (for 30% life): no-op while off.
export function startGale(match: WindMatch): void {
  if (match.wind.dir === 0) return;
  match.wind.gale = true;
}

// Every timeline a script can move its fighter into: its handlers, its input,
// test, random, stock, life, pick and command branches, the busy jump of
// its spawns, and its closing jump. Victim reactions are not among them: they
// are queued by the hit test, not branched to by the move's own script.
function branchesOf(key: ObjectKey, who: Who): ObjectKey[] {
  const { events, end, next, offset = 0 } = script(key, who);
  const branches: ObjectKey[] = [];
  for (const event of events) {
    switch (event.op) {
      case 'handler':
      case 'input':
      case 'test':
      case 'random':
      case 'pick':
      case 'command':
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
  if (end === 'jump' && next !== null) branches.push(sourceKey(next, offset));
  return branches;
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
    const entries = [
      ...new Set([
        ...KEYS[who]
          .filter(([control]) => control === 'dash')
          .map(([, entry]) => entry),
        BACK_DASH[who],
      ]),
    ];
    const scripts = new Set<ObjectKey>();
    const queue: ObjectKey[] = [];
    for (const entry of entries) {
      const command = entriesOf(who)[entry - 1];
      for (const action of [
        command.air,
        command.near,
        command.far,
        command.crouch,
      ])
        if (action) queue.push(action);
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
// motion, no stage layer, screen object, follower or afterimage body — ever
// moves here.
// ponytail: a grab super whose own unattached objects move with a box would
// be pushed; also exclude objects whose owner holds a victim
// (fighters[e.owner].grabbed) if the equivalence tests catch one.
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
  if (
    e.owner < 0 ||
    e.stage ||
    e.screen ||
    e.follow ||
    e.echo ||
    !boxed(e) ||
    e.vx === 0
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
