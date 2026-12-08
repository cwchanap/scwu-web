import type { Effect, Fighter } from '../match';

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
// at four events a move's data writes (the exporter's MOVE_EVENTS):
//
// - mark: the owner makes a mark where the actor stands, and the object the
//   event names draws it. That object, and every object it spawns, is the
//   mark's: when the mark closes each enters its closing script (the handler
//   of slot 6), or ends if it has none.
// - pick: the actor chooses one of its owner's marks, the one nearest its
//   target or the other one than it took last, and remembers it. With no such
//   mark it jumps to the event's action instead, as a failed test does.
// - place: the actor takes its x from the mark it picked, and turns to its
//   target. A mark beyond the walls (it may be off screen in the Vs. modes)
//   is still used: the actor's x is the mark's kept inside the walls as the
//   first place after a pick ran, the same point at each later place, so what
//   it draws there and where it stands agree. When its target stands exactly
//   on the mark it keeps its facing and stands TIE_BEHIND behind it (a target
//   planted there does not move, so the push of the bodies moves the actor
//   back instead: rules/planted.ts, rooted). Pick and place are two events so
//   a move can choose when it is pressed and arrive later (MOLE RUN picks as
//   the press lands and comes up out of the floor a moment after).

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

// What `pick` can ask for.
export const NEAREST = 0;
export const OTHER = 1;

// The owner makes a mark at `x`. The oldest closes if that makes a third.
export function markMake(f: Fighter, x: number) {
  const mark: Mark = { x };
  f.marks.push(mark);
  const closed = f.marks.length > MARK_LIMIT ? f.marks.shift() : undefined;
  return { mark, closed };
}

// Chooses one of the owner's marks and remembers it (and forgets where the
// last one let it out): the one nearest `from` (the target's x, measured as
// the pick runs), or the other one than it took last. Undefined, and nothing
// remembered, with none.
export function markPick(
  f: Fighter,
  which: number,
  from: number,
): Mark | undefined {
  const found =
    which === OTHER
      ? f.marks.find((mark) => mark !== f.markAt)
      : f.marks.reduce<Mark | undefined>(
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
// (the handler of slot 6) on its next step, and one with none is removed.
export function markClose(
  effects: readonly Effect[],
  closed: Mark,
  remove: (e: Effect) => void,
) {
  for (const e of effects) {
    if (e.mark !== closed) continue;
    if (e.onClose === undefined) remove(e);
    else Object.assign(e, { pending: e.onClose, onClose: undefined });
  }
}
