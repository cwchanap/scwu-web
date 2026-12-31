import type { Effect, Fighter } from '../matchTypes';

// Authored for 5-TIMES. Divide five strikes among a move's actual contacts.
// A missed swing, shot or returning copy loses its share. Only the original
// contact can start a reaction, earn power or open a cancel.
export function strikes(f: Fighter, source: Fighter | Effect) {
  if (f.who !== 'fivetimes') return 1;
  if ('clip' in source) {
    if (source.who !== f.who) return 1;
    if (source.strikes) return source.strikes;
    // Only FIVE-POINT COMET's shockwave splits a projectile contact.
    return source.clip === 18112 ? 5 : 1;
  }
  switch (source.branch) {
    case 210: // J
    case 214: // airborne G/J
    case 221: // RED WAKE
    case 18020:
    case 18030:
    case 18040:
    case 18050:
      return 5;
    default:
      return 1;
  }
}

// A confirmed blow stays on the victim as they recoil. Each follow-up uses
// the original spark at a different point around the contact.
export interface Flurry {
  f: Fighter;
  target: Fighter;
  facing: -1 | 1;
  x: number;
  y: number;
  delay: number;
  beat: number;
  remaining: number;
  damage: number;
  triggeredPhase: boolean;
}

// Space the shockwave strikes far enough apart to see each impact.
export const SHOT_BEAT = 6;
export function strikeBeat(source: Fighter | Effect) {
  // Air shots and returning copies with explicit shares use the melee beat.
  return 'clip' in source && !source.strikes ? SHOT_BEAT : 3;
}
export const OFFSETS = [
  [0, -24],
  [22, 14],
  [-22, 14],
  [0, 0],
] as const;
