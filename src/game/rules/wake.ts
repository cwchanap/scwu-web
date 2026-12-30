import { exported, NORMAL_COLOR, script } from '../animations';
import type { Color, ObjectKey, Pose, SourceEvent } from '../animations';
import { ART_SCALE, wakeOf } from '../characters';
import type { WakeSpec } from '../characters';
import { FIGHTER_Z, fighterPose, newEffect, startTrail } from '../matchActors';
import { struck } from '../matchReactions';
import type { Effect, Fighter, ScriptBox, Trail } from '../matchTypes';
import { clampStageX, SOURCE_VELOCITY_SCALE } from '../matchWorld';

// Authored (HPA-1080): the wake, a match rule kept outside match.ts like DELTA's
// afterimage. A fighter leaves still afterimages of himself where he has been,
// and calls them all to him: each dashes in a straight line to where he then
// stands and hits what it crosses. The rule is written for any fighter whose
// spec has a `wake` block (spec.json, art/shuwa/README.md "The game's spec"):
// nothing in it knows whose it is (5-TIMES's is the first).
//
// Waiting. A `wake` event of his scripts leaves one where he stands, facing
// his way, frozen in the drawing he shows. With `gap` (his run and back dash)
// none is left within the spec's `gap` ticks of the last one so left. At most
// `most` wait; another replaces the oldest, and each fades out after `ticks`.
// They are only drawn: nothing meets them, they block nothing and they do
// nothing, and being hit leaves them where they are. A super's freeze holds
// their time.
//
// Called. A `rally` event turns every one that waits into an object of his that
// dashes to the spot he stands on, `speed` fast, `spacing` ticks after the one
// before it, the nearest first. Each hits once, for the event's damage, with
// its responses (guarded as any blow: holding away from him, wherever the
// afterimage comes from). It is struck, clashed with, reflected and destroyed
// by nothing, gives him no hit-stop and no cancel, and ends on arriving; being
// hit does not call it back. When `most` were out, the call's last contact
// takes the event's `last` responses (wakeResponses).
//
// Spent. A `spend` event (HPA-1081) takes every one that waits: the match puts
// the event's object where each stood (5-TIMES's PIN 5), or nothing with no
// object (FIVE-POINT COMET).
//
// Quickened (HPA-1081, `faster`). While the fighter's timed state runs
// (rules/timed.ts; FIVE TIMES FASTER), each command he enters leaves one where
// he starts it, which stands in for that move's own next `wake` event, the
// motion of the scripts the spec names is scaled, and he trails the wake's
// colour where no script of his trails him. The call (a command whose script
// has a `rally`) leaves none: it would call one at his own feet at once, and
// cast after cast would hold whoever stands beside him.
//
// Heard. With `sounds`, one left plays `leave`, and a call `return` once,
// louder the more come.
//
// The round's end takes them all.
//
// Told apart. Against another of himself the later seat's are drawn in the
// spec's colour with its red and blue exchanged (wakeTint).

// The player variables his scripts test (match.ts reads them through
// wakeRead): how many wait, and how many he called are still on their way.
export const WAKE_OUT = 40;
export const WAKE_CALLED = 41;

// The afterimages a called one leaves as it dashes, in the spec's colour.
const TRAIL = { count: 3, interval: 2, mode: 0, tint: 1, fade: 20 };
// What a quickened fighter trails, drawn as the waiting ones are.
const QUICK_TRAIL = { count: 3, interval: 4, tint: 1 };
// The volume of a call's one sound, by how many it calls, up to four (the sound
// README's, art/fivetimes/sound).
const RECALL_GAINS = [0.5, 0.67, 0.83, 1];

// A sound of the fighter's a rule asks the match to play, at `gain`.
export interface Cue {
  index: number;
  gain?: number;
}

// One afterimage that waits: where and in what drawing it stands, and the ticks
// it has left.
export interface Waiting {
  x: number;
  y: number;
  facing: -1 | 1;
  pose: Pose;
  left: number;
}

// A fighter's wake: those that wait, oldest first, and the tick the last one
// limited by the spec's `gap` was left on; while quickened, the move an
// afterimage was left for in place of its own next `wake`, the trail the rule
// gave him, the scale of the motion he was last set in, and whether an earlier
// seat fights as the same one.
export interface Wake {
  // Rebirth keeps the consumed poses for its opening, then only needs the count.
  absorbed?: { copies: Waiting[]; ticks: number };
  waiting: Waiting[];
  gapped: number;
  stood: ObjectKey | null;
  trail: Trail | null;
  pace: number;
  mirrored: boolean;
}

// A called afterimage on its way, as the object's `dash`: the call it came of
// (the tick), the drawing it holds until it sets off and `wait`, the ticks
// until then; the ticks of motion it has left, its velocity (canvas px a tick),
// the way it dashes, the box that hits from then on and the responses its
// contact takes if it is the last of a full call, else null.
export interface Dash {
  call: number;
  pose: Pose;
  wait: number;
  launched: boolean;
  left: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  box: ScriptBox;
  last: number[] | null;
  // The fighters it has hit: each once.
  met: Fighter[];
}

// The colour of his afterimages and trails.
function wakeTint(f: Fighter, { tint }: WakeSpec): Color {
  return f.wake.mirrored ? { ...tint, r: tint.b, b: tint.r } : tint;
}

// A `color` or `trail` event of a script of his: one that writes his wake's
// colour (FIVE-POINT COMET's copies) writes it as wakeTint has it. A stage's
// object has no fighter.
export function wakeColored<E extends { r: number; g: number; b: number }>(
  f: Fighter | undefined,
  event: E,
): E {
  const spec = f?.wake.mirrored && wakeOf(f.who);
  if (!spec) return event;
  const { r, g, b } = spec.tint;
  if (event.r !== r || event.g !== g || event.b !== b) return event;
  return { ...event, r: b, b: r };
}

// What quickens the fighter now: his spec's `faster` while his timed state runs.
const faster = (f: Fighter) => (f.timed ? wakeOf(f.who)?.faster : undefined);

// Leaves an afterimage where he stands, unless `gap` finds one left too lately;
// returns its sound. `now` is the round's tick.
export function wakeLeave(
  f: Fighter,
  gap: boolean,
  now: number,
): Cue | undefined {
  const spec = wakeOf(f.who);
  if (!spec || (gap && now - f.wake.gapped < spec.gap)) return;
  if (gap) f.wake.gapped = now;
  f.wake.waiting.push({
    x: f.x,
    y: f.y,
    facing: f.facing,
    pose: fighterPose(f),
    left: spec.ticks,
  });
  if (f.wake.waiting.length > spec.most) f.wake.waiting.shift();
  return spec.sounds && { index: spec.sounds.leave };
}

// A `wake` event of his move: none where the quickened state has already left
// one for this start.
export function wakeEvent(f: Fighter, gap: boolean, now: number) {
  if (f.wake.stood !== null && f.wake.stood === f.branch) {
    f.wake.stood = null;
    return;
  }
  return wakeLeave(f, gap, now);
}

// Both calls and absorption use only copies left before the command.
const calls = (f: Fighter, key: ObjectKey) =>
  exported(key, f.who) &&
  script(key, f.who).events.some((e) => e.op === 'rally' || e.op === 'absorb');

// Whether the move `key` costs stocks: its script takes them, or refuses it.
const costs = (f: Fighter, key: ObjectKey) =>
  exported(key, f.who) &&
  script(key, f.who).events.some((e) => e.op === 'stock' && e.add < 0);

// A command is about to enter the move `key`: a quickened fighter leaves an
// afterimage where he starts it, unless the move is the call. One that costs
// stocks leaves it as it pays (wakePaid), so a refused super leaves none.
export function wakeCommand(f: Fighter, key: ObjectKey, now: number) {
  f.wake.stood = null;
  if (!faster(f) || calls(f, key)) return;
  f.wake.stood = key;
  if (!costs(f, key)) return wakeLeave(f, false, now);
}

// His script has paid its stocks: a quickened fighter's super is on.
export function wakePaid(f: Fighter, now: number) {
  if (faster(f) && f.wake.stood !== null && f.wake.stood === f.branch)
    return wakeLeave(f, false, now);
}

// Whether the spec's `faster` names the script `key`.
const paced = (f: Fighter, key: ObjectKey | null | undefined) =>
  key !== null &&
  key !== undefined &&
  Boolean(
    wakeOf(f.who)?.faster?.scripts.includes(Number(String(key).split('+')[0])),
  );

// How much the motion of script `key` is scaled for him now: 1 unless he is
// quickened and it is one of the scripts the spec names.
export const wakePace = (f: Fighter, key: ObjectKey | null | undefined) =>
  (paced(f, key) && faster(f)?.scale) || 1;

// A `motion` event of his script, as it moves him now.
export function wakeMotion(
  f: Fighter,
  event: Extract<SourceEvent, { op: 'motion' }>,
) {
  const pace = (f.wake.pace = wakePace(f, f.branch));
  return pace === 1 ? event : { ...event, vx: event.vx * pace };
}

// The afterimages that wait on the far side of `opponent` from him, which his
// CPU's `wake` condition reads (needs.ts).
export const wakeBehind = (
  f: Pick<Fighter, 'x' | 'wake'>,
  opponent: Pick<Fighter, 'x'>,
) =>
  f.wake.waiting.filter((w) => (w.x - opponent.x) * (f.x - opponent.x) < 0)
    .length;

// A `spend` event: every one that waits, oldest first, taken for the match.
export function wakeSpend(f: Fighter, fill: number[], stageWidth: number) {
  const { waiting } = f.wake;
  f.wake.waiting = [];
  // PIN 5 keeps planted copies and fills the empty positions around him.
  const spots: Pick<Waiting, 'x' | 'y' | 'facing'>[] = [...waiting];
  for (const offset of fill) {
    if (spots.length >= fill.length) break;
    spots.push({
      x: clampStageX(f.x + offset * ART_SCALE * f.facing, stageWidth),
      y: f.y,
      facing: f.facing,
    });
  }
  return spots;
}

// The state is over: he loses the trail the rule gave him, and a script it
// quickened slows down again. A held run sets its motion once, as it starts.
function slowDown(f: Fighter) {
  if (f.trail && f.trail === f.wake.trail) f.trail = null;
  const { pace } = f.wake;
  if (pace === 1) return;
  f.wake.pace = 1;
  if (paced(f, f.branch)) f.vx /= pace;
}

// The trail a quickened fighter is given, where no script of his sets one.
function quickTrail(f: Fighter) {
  if (!faster(f)) slowDown(f);
  else if (!f.trail) {
    const { mode, r, g, b, fade } = wakeTint(f, wakeOf(f.who)!);
    f.trail = f.wake.trail = {
      spec: { ...QUICK_TRAIL, mode, r, g, b, fade },
      counter: 0,
      samples: [],
    };
  }
}

// Once a tick, outside a super's freeze: the waiting ones' time runs out, and a
// quickened fighter keeps his trail. `mirrored`: an earlier seat is one of him.
export function wakeStep(f: Fighter, mirrored: boolean) {
  f.wake.mirrored = mirrored;
  quickTrail(f);
  if (!f.wake.waiting.length) return;
  for (const w of f.wake.waiting) w.left--;
  f.wake.waiting = f.wake.waiting.filter((w) => w.left > 0);
}

// The round is decided.
export function wakeEnd(f: Fighter) {
  f.wake.waiting = [];
  slowDown(f);
}

// A `rally` event of his: the objects that the waiting ones become, nearest
// first, for the match to take, and the call's one sound. None waiting, none.
export function wakeRally(
  f: Fighter,
  owner: number,
  event: Extract<SourceEvent, { op: 'rally' }>,
  now: number,
): { dashes: Effect[]; cue?: Cue } {
  const spec = wakeOf(f.who);
  if (!spec) return { dashes: [] };
  const { waiting } = f.wake;
  const full = waiting.length === spec.most;
  f.wake.waiting = [];
  const speed = spec.speed * SOURCE_VELOCITY_SCALE;
  const cue =
    spec.sounds && waiting.length
      ? {
          index: spec.sounds.return,
          gain: RECALL_GAINS[Math.min(waiting.length, RECALL_GAINS.length) - 1],
        }
      : undefined;
  const dashes = waiting
    .map((w) => ({ w, far: Math.hypot(f.x - w.x, f.y - w.y) }))
    .sort((a, b) => a.far - b.far)
    .map(({ w, far }, i) => {
      // The whole way in equal steps, so it ends exactly on the spot.
      const steps = Math.max(1, Math.ceil(far / speed));
      const dx = f.x - w.x;
      return newEffect({
        clip: spec.dash,
        // Divide five strikes as evenly as possible, nearest first.
        strikes:
          Math.floor(5 / waiting.length) + Number(i < 5 % waiting.length),
        who: f.who,
        x: w.x,
        y: w.y,
        facing: w.facing,
        z: FIGHTER_Z + 1,
        owner,
        slot: -1,
        color: wakeTint(f, spec),
        responses: event.ids,
        dash: {
          call: now,
          pose: w.pose,
          wait: i * spec.spacing,
          launched: false,
          left: steps,
          vx: dx / steps,
          vy: (f.y - w.y) / steps,
          facing: dx > 0 ? 1 : dx < 0 ? -1 : w.facing,
          box: { ...spec.box, damage: event.damage },
          last: full ? (event.last ?? null) : null,
          met: [],
        },
      });
    });
  return { dashes, cue };
}

// A dash's step, before the tick's hit test and motion: false once it has had
// its hit test on the spot it was called to.
export function wakeDash(e: Effect): boolean {
  const dash = e.dash!;
  if (dash.wait > 0) {
    dash.wait--;
    return true;
  }
  if (!dash.launched) {
    dash.launched = true;
    e.box = dash.box;
    e.facing = dash.facing;
    const { r, g, b } = e.color;
    e.trail = startTrail({ ...TRAIL, r, g, b });
  } else if (!e.vx && !e.vy) return false;
  if (dash.left > 0) {
    dash.left--;
    [e.vx, e.vy] = [dash.vx, dash.vy];
  } else e.vx = e.vy = 0;
  return true;
}

// Whether the dash touches `target` where it is.
const touches = (e: Effect, target: Fighter) =>
  !!e.box && !!struck(e, e.facing, e.box, target);

// Whether the dash, which has yet to hit, would still cross `target`, as he
// stands now, on what is left of its way.
function crosses(e: Effect, target: Fighter) {
  const { box, vx, vy, facing, left, launched } = e.dash!;
  // The motion of this tick is still to come for one that has set off.
  const steps = left + (launched && (e.vx || e.vy) ? 1 : 0);
  for (let k = 0; k <= steps; k++)
    if (struck({ x: e.x + vx * k, y: e.y + vy * k }, facing, box, target))
      return true;
  return false;
}

// The responses a dash's contact with `target` takes: the call's finisher if it
// is a full call's last to reach him, else its own. One that touches him this
// tick and comes before it among the objects has had its turn; one that comes
// after, or has him ahead, is still to.
export function wakeResponses(
  e: Effect,
  target: Fighter,
  effects: Effect[],
): number[] {
  const { last, call } = e.dash!;
  if (!last) return e.responses;
  const at = effects.indexOf(e);
  const more = effects.some(
    (o, i) =>
      o !== e &&
      o.owner === e.owner &&
      o.dash?.call === call &&
      !o.dash.met.includes(target) &&
      (touches(o, target) ? i > at : crosses(o, target)),
  );
  return more ? e.responses : last;
}

// The player variable `variable` as his scripts read it: how many wait, or how
// many of his are on their way (`effects` are the match's). Undefined for any
// other, and for a fighter with no wake.
export function wakeRead(
  f: Fighter,
  variable: number,
  effects: () => Effect[],
  owner: () => number,
) {
  if (!wakeOf(f.who)) return undefined;
  if (variable === WAKE_OUT) return f.wake.waiting.length;
  if (variable !== WAKE_CALLED) return undefined;
  const by = owner();
  return effects().filter((e) => e.dash && e.owner === by).length;
}

// The HUD's read-out: a gold pip for him, then one for each of the wake, filled
// while it waits and hollow while empty, and the count he is with them all out,
// lit then, on a backing strip. Undefined for a fighter with no wake.
export function wakeRow(f: Fighter) {
  const spec = wakeOf(f.who);
  if (!spec) return undefined;
  const out = f.wake.waiting.length;
  return {
    pips: [
      'gold' as const,
      ...Array.from({ length: spec.most }, (_, i) =>
        i < out ? ('ruby' as const) : ('hollow' as const),
      ),
    ],
    tag: { text: `×${spec.most + 1}`, lit: out === spec.most },
    backed: true,
  };
}

// The waiting afterimages as the screen draws them: each its drawing where it
// stands, the spec's colour, and how much of it shows (it fades over the last
// `fade` ticks).
export function wakeImages(f: Fighter): {
  x: number;
  y: number;
  facing: -1 | 1;
  pose: Pose;
  color: Color;
  alpha: number;
}[] {
  const spec = wakeOf(f.who);
  if (!spec) return [];
  const { absorbed } = f.wake;
  if (absorbed && f.age < absorbed.ticks) {
    const p = (f.age + 1) / absorbed.ticks;
    return absorbed.copies.map(({ x, y, facing, pose }) => ({
      x: x + (f.x - x) * p,
      y: y + (f.y - y) * p,
      facing,
      pose,
      color: { mode: 1, r: -24, g: 24, b: 0, fade: 0 },
      alpha: 1 - p * 0.5,
    }));
  }
  return f.wake.waiting.map(({ left, ...w }) => ({
    ...w,
    color: wakeTint(f, spec),
    alpha: Math.min(1, left / spec.fade),
  }));
}

// The drawing a called one holds until it sets off, or undefined once it has (it
// draws its script's).
export const dashPose = (e: Effect) =>
  e.dash && !e.dash.launched ? e.dash.pose : undefined;

// What turns the streak's red drawing blue, for the later of two of him.
const BLUE_STREAK: Color = { ...NORMAL_COLOR, r: -22, b: 22 };

// The streak behind a dash that has set off: the script that draws it, its
// colour, where its head is (canvas px, the middle of the box that hits) and the
// way it points.
export function wakeStreak(e: Effect, owner: Fighter) {
  const dash = e.dash;
  const spec: WakeSpec | undefined = wakeOf(e.who as Fighter['who']);
  if (!spec || !dash?.launched || (!dash.vx && !dash.vy)) return undefined;
  return {
    clip: spec.streak,
    color: owner.wake.mirrored ? BLUE_STREAK : NORMAL_COLOR,
    x: e.x,
    y: e.y + dash.box.y * ART_SCALE,
    angle: Math.atan2(dash.vy, dash.vx),
  };
}
