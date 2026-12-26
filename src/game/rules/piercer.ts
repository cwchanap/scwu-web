import { ART_SCALE } from '../characters';
import type { Fighter } from '../matchTypes';
import type { Mark } from './marks';

export const PIERCER = 16202;
export const STAGE_PIERCER = 16203;
export const PIERCER_IMPACT = 16204;
export const STAGE_RETURN = 250;

// A reinforcement can arrive during a duel. Once the throw moves on stage
// it stays there, even if the other fighter leaves before the drop.
export function crowdedPiercer(f: Fighter, fighters: readonly Fighter[]) {
  return (
    f.branch === PIERCER &&
    f.who === 'toppa' &&
    f.age < STAGE_RETURN &&
    fighters.some(
      (other) =>
        other !== f && other !== f.grabbed && other.present && other.hp > 0,
    )
  );
}

// Both versions keep the same victim from the catch through the fall.
export function piercerPending(f: Fighter) {
  return (
    f.present &&
    f.who === 'toppa' &&
    f.action === 'script' &&
    (f.branch === PIERCER || f.branch === STAGE_PIERCER) &&
    f.grabbed !== null &&
    f.caught === f.grabbed
  );
}

// Only the drill fall of the fighter this throw caught can finish it.
export function piercerHolder(victim: Fighter) {
  const f = victim.struckBy;
  if (
    victim.action === 'drillDown' &&
    f?.grabbed === victim &&
    piercerPending(f)
  )
    return f;
}

// The CPU table already checks close range. An open hole replaces that
// grab with a dive, so at least one exit must reach the target. The
// nearest exit is always the one picked by the move (16200, box width 57).
export function piercerInReach(
  marks: readonly Mark[],
  x: number,
  closing?: ReadonlySet<Mark>,
) {
  const open = marks.filter((mark) => !closing?.has(mark));
  return (
    !open.length || open.some((mark) => Math.abs(mark.x - x) <= 57 * ART_SCALE)
  );
}
