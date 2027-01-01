import type { Effect, Fighter } from '../matchTypes';

// What marks are kept on: a fighter, or an afterimage of one (rules/echo.ts),
// whose moves then leave the fighter's own alone.
export type Marked = Pick<Fighter, 'marks' | 'markAt' | 'markExit'>;

// Authored (HPA-1267): a floor mark, the first of the match rules TOPPA's
// skills need, kept outside match.ts like the clock. It is written for any
// fighter: a mark is only a place on the stage floor that its owner's moves
// can read, and nothing in it knows what the move draws there (TOPPA's holes
// are objects her moves spawn).
//
// A fighter owns at most two marks. Making a third closes the oldest. A mark
// stays until the round ends, which seats new fighters (nextRound), and
// nothing an opponent does removes it: no hit, throw or move of theirs reads
// it. It does nothing by itself, so nobody trips or falls in by walking over
// it. The match holds each fighter's marks (`Fighter.marks`, oldest first) and
// the one its move last took its position from (`Fighter.markAt`), and calls in
// at the events a move's data writes (the exporter's MOVE_EVENTS):
//
// - mark: the owner makes a mark where the actor stands, and the object the
//   event names draws it. That object, and every object it spawns, is the
//   mark's: when the mark closes each enters its closing script (the handler
//   of slot 6), or ends if it has none.
// - pick: the actor chooses one of its owner's marks, the one nearest its
//   target, the one nearest the actor itself, or the other one than it took
//   last, and remembers it. A mark a column is out of is closing (the
//   column's own `close` is on its way), so none of these takes it. With no
//   such mark it jumps to the event's action instead, as a failed test
//   does.
// - place: the actor takes its x from the mark it picked, and turns to its
//   target. A mark beyond the walls (it may be off screen in the Vs. modes)
//   is still used: the actor's x is the mark's kept inside the walls as the
//   first place after a pick ran, the same point at each later place, so what
//   it draws there and where it stands agree. When its target stands on the
//   mark, or within TIE_BEHIND of it, it keeps its facing and stands
//   TIE_BEHIND behind it (a target planted there does not move, so the push of
//   the bodies moves the actor back instead: rules/stun.ts, rooted). An
//   object (the dynamite falling down a hole) only takes the mark's x. Pick
//   and place are two events so a move can choose when it is pressed and
//   arrive later (MOLE RUN picks as the press lands and comes up out of the
//   floor a moment after).
// - close: a mark closes, by the same closing as a third mark's (above). An
//   object of a mark closes that mark; any other actor closes nothing. The
//   owner keeps the mark it took, and where it let her out, though it
//   closes: a pick made before the hole closed (MOLE RUN's) still places her
//   at the exit it announced, with its dust and its blow, and only the next
//   pick changes it.
// - fuse: a fuse is lit, and after its ticks the match spawns the event's
//   object at every mark the owner has then, one each, an object of that mark
//   (so it can close it, above) that plays out whatever happens to the mark
//   (`Effect.burst`: a column launching the opponent is not cut short as a
//   third hole closes its hole). One fuse burns at a time per owner, and
//   burns on whatever the owner does: it is the match's timer, not the
//   move's, so the owner is free to fight while it burns. A move reads it
//   through the player variable FUSE_VARIABLE (1 while it burns), as the
//   lamp's moves read variable 10. A round that is decided lets go of it.

// A mark: where it lies on the stage floor, in the same canvas pixels as
// `Fighter.x`.
export interface Mark {
  x: number;
}

// The most marks a fighter owns.
export const MARK_LIMIT = 2;

// Where the actor stands, behind a mark its target stands exactly on, in
// canvas pixels. The fighters' push boxes (0x40fce9) put them in order by
// their whole source-pixel positions and the boxes' own offsets, so with the
// two on one spot the actor is pushed through its target. Measured on every
// other fighter, 3 px keeps it behind all but YINAN and AYA (5), and 1 px none
// but CHUNG, KAY, TTRO and ASTROMAN.
export const TIE_BEHIND = 6;

// What `pick` can ask for: the mark nearest the actor's target, the other one
// than it took last, or the one nearest the actor.
export const NEAREST = 0;
export const OTHER = 1;
export const NEAREST_TO_ME = 2;

// The player variable a move reads a burning fuse through (the lamp's is 10,
// the stuck charge's 32, a timed state's 33).
export const FUSE_VARIABLE = 34;

// The owner makes a mark at `x`. The oldest closes if that makes a third, and
// if it was the one its moves last picked they forget it (and where it let
// them out).
export function markMake(f: Marked, x: number) {
  const mark: Mark = { x };
  f.marks.push(mark);
  const closed = f.marks.length > MARK_LIMIT ? f.marks.shift() : undefined;
  if (closed && f.markAt === closed) [f.markAt, f.markExit] = [null, null];
  return { mark, closed };
}

// The marks a fuse's columns are out of: each closes its own at its own time,
// so they are as good as closed, and a pick leaves them be.
export function marksClosing(effects: readonly Effect[], owner: number) {
  const closing = new Set<Mark>();
  for (const e of effects)
    if (e.burst && e.owner === owner && e.mark) closing.add(e.mark);
  return closing;
}

// Chooses one of the owner's marks that is not `closing` and remembers it
// (and forgets where the last one let it out): the one nearest `from` (the
// target's x, or the actor's, measured as the pick runs), or the other one
// than it took last. Undefined, and nothing remembered, with none.
export function markPick(
  f: Marked,
  which: number,
  from: number,
  closing: ReadonlySet<Mark> = new Set(),
): Mark | undefined {
  const marks = f.marks.filter((mark) => !closing.has(mark));
  const found =
    which === OTHER
      ? marks.find((mark) => mark !== f.markAt)
      : marks.reduce<Mark | undefined>(
          (near, mark) =>
            !near || Math.abs(mark.x - from) < Math.abs(near.x - from)
              ? mark
              : near,
          undefined,
        );
  if (found) [f.markAt, f.markExit] = [found, null];
  return found;
}

// The mark has closed: each object that draws it enters its closing script
// (the handler of slot 6) on its next step, and one with none is removed. One
// that burst out of it (a fuse's) plays out. `remove` may take an object out
// of `effects`, so it goes through a copy.
export function markClose(
  effects: readonly Effect[],
  closed: Mark,
  remove: (e: Effect) => void,
) {
  for (const e of [...effects]) {
    if (e.mark !== closed || e.burst) continue;
    if (e.onClose === undefined) remove(e);
    else Object.assign(e, { pending: e.onClose, onClose: undefined });
  }
}

// The owner's mark closes by itself: it goes, and each object of it closes as a
// third mark closes the oldest. True when it was one of the owner's. Unlike a
// third mark's, it does not make the owner forget the one it took: a move that
// picked it (MOLE RUN) is under the floor on its way there when a column
// closes the hole, and still comes up at the exit it announced; the next pick
// sets the new one.
export function markEnd(
  f: Marked,
  mark: Mark,
  effects: readonly Effect[],
  remove: (e: Effect) => void,
) {
  const at = f.marks.indexOf(mark);
  if (at < 0) return false;
  f.marks.splice(at, 1);
  markClose(effects, mark, remove);
  return true;
}

// An object is cut (the move memory's, rules/memory.ts): it goes, and with it
// the mark a fuse's burst was to close as it ended (its `close` event, which a
// cut skips): `marksClosing` leaves out only what a burst is still to close,
// so a hole left open would be there to be picked again.
export function cutObject(
  f: Fighter,
  e: Effect,
  effects: readonly Effect[],
  remove: (e: Effect) => void,
) {
  if (e.burst && e.mark) markEnd(f, e.mark, effects, remove);
  remove(e);
}

// Spend open marks together on the damage tick. A column already bursting
// owns its mark until it closes, so it cannot also boost a throw.
export function spendMarks(
  f: Marked,
  owner: number,
  effects: readonly Effect[],
  bonuses: readonly number[],
  remove: (e: Effect) => void,
) {
  const closing = marksClosing(effects, owner);
  const spent = f.marks.filter((mark) => !closing.has(mark));
  for (const mark of spent) markEnd(f, mark, effects, remove);
  return bonuses[spent.length - 1] ?? 0;
}

// A lit fuse: the object it spawns at each mark when it burns down (`action`
// and `offset` name it, `z` is its priority), and whether the move that lit it
// was a super, which command entry it was in (HPA-1009: the move memory's) and
// its `cast` (rules/grab.ts), which the objects are too.
export interface Fuse {
  ticks: number;
  action: number;
  offset: number;
  z: number;
  super: boolean;
  entry?: number;
  cast?: number;
}

// The owner lights a fuse of `ticks` ticks, and one already burning goes out.
export function fuseLight(f: Fighter, fuse: Fuse) {
  f.fuse = { ...fuse };
}

// One tick of the owner's fuse: the fuse and the marks it burns down on, now,
// or nothing while it burns (and with none lit). It counts the match's ticks
// whatever the fighters do, a freeze and a stop too: a fuse is a clock, not a
// move.
export function fuseStep(f: Fighter, decided = false) {
  const fuse = f.fuse;
  if (!fuse) return undefined;
  if (decided) {
    f.fuse = null;
    return undefined;
  }
  if (--fuse.ticks > 0) return undefined;
  f.fuse = null;
  return { fuse, marks: [...f.marks] };
}

// What a move reads of the fuse: 1 while it burns, else 0; undefined for any
// other player variable.
export function fuseRead(f: Fighter, variable: number) {
  return variable === FUSE_VARIABLE ? (f.fuse ? 1 : 0) : undefined;
}
