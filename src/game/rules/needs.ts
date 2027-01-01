import { piercerInReach } from './piercer';
import type { Fighter } from '../matchTypes';
import type { Mark } from './marks';
import { wakeBehind } from './wake';

// Authored (SCWU-81): what a CPU entry may ask of its fighter before the CPU
// picks it, beyond the distance, the odds, who is airborne and its stocks
// (`needs`, cpu.ts), so an authored fighter's CPU presses a move only when it
// has a use for it. It is written for any fighter: a condition reads only the
// state the match rules keep (marks.ts, timed.ts, wake.ts), and nothing in it
// knows what a move does with that state (TOPPA's MOLE RUN, FIRE IN THE HOLE and
// SPIRAL ON are its first users). The recovered tables never ask.
//
// - dark: the chest lamp is out and could be recharged.
// - hole: a floor mark within HOLE_REACH of the target that is not closing (a
//   mark a fuse's column is out of is as good as gone), and no fuse of its own
//   burning (a second one is refused).
// - br: a battle on a B.R. route. brCrowd also requires a second live target.
// - outsideBr: only when the battle is outside B.R.
// - learned: at least one learned shard available to spend.
// - lowLife: alive, at or below the low-life line, where a low-life super takes its
//   desperation form, and not already in its timed state.
// - untimed (HPA-1081): not already in its timed state, so a super that gives it
//   is not paid for again while it runs (FIVE TIMES FASTER).
// - wake (HPA-1081): WAKE_CROSSING of its afterimages wait on the far side of the
//   target, so calling them brings them through it (CATCH UP).
// - downwind, upwind (HPA-1053): the side of its fighter the target stands on, by
//   the stage's wind. Exactly one of the two holds, so a table that puts one on
//   each of its rows is two tables that swap as the target crosses or the wind
//   turns (SAIBA). With no wind every target is downwind, since her moves then go
//   the way she faces, and a wind held still for its turn counts as it blew.

export const CPU_NEEDS = [
  'piercer',
  'hole',
  'lowLife',
  'untimed',
  'wake',
  'rebirth',
  'learned',
  'br',
  'brCrowd',
  'outsideBr',
  'dark',
  'downwind',
  'upwind',
] as const;
export type CpuNeed = (typeof CPU_NEEDS)[number];

// How near its target a mark must lie for `hole`, in canvas pixels.
export const HOLE_REACH = 120;
// How many afterimages must wait past its target for `wake`.
export const WAKE_CROSSING = 2;

// What the conditions read of the match beyond the two fighters: the marks that
// are closing (marks.ts, marksClosing) and the fighter's low-life line, in
// life (match.ts, lifeLineMark).
export interface CpuSight {
  closing: ReadonlySet<Mark>;
  lifeLine: number;
  learned?: number;
  br?: boolean;
  crowd?: boolean;
  rebirth?: boolean;
  dark?: boolean;
  // The way the stage's wind blows: -1 left, 1 right, 0 or absent none.
  wind?: number;
}

// What they read of the fighter itself.
export type Needy = Pick<
  Fighter,
  'x' | 'marks' | 'fuse' | 'hp' | 'timed' | 'wake'
>;

export function needMet(
  need: CpuNeed,
  self: Needy,
  target: Pick<Fighter, 'x'>,
  sight: CpuSight,
) {
  switch (need) {
    case 'piercer':
      return piercerInReach(self.marks, target.x, sight.closing);
    case 'dark':
      return !!sight.dark;
    case 'hole':
      return (
        !self.fuse &&
        self.marks.some(
          (mark) =>
            !sight.closing.has(mark) &&
            Math.abs(mark.x - target.x) <= HOLE_REACH,
        )
      );
    case 'br':
      return !!sight.br;
    case 'outsideBr':
      return !sight.br;
    case 'brCrowd':
      return !!sight.br && !!sight.crowd;
    case 'learned':
      return (sight.learned ?? 0) > 0;
    case 'lowLife':
      return self.hp > 0 && self.hp <= sight.lifeLine && !self.timed;
    case 'untimed':
      return !self.timed;
    case 'rebirth':
      return !!sight.rebirth;
    case 'wake':
      return wakeBehind(self, target) >= WAKE_CROSSING;
    case 'downwind':
      return (target.x - self.x) * (sight.wind ?? 0) >= 0;
    case 'upwind':
      return (target.x - self.x) * (sight.wind ?? 0) < 0;
  }
}
