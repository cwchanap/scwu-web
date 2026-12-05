import type { Fighter } from '../match';
import { clockPips, clockSwap } from './clock';
import type { ClockMatch, Pip } from './clock';

// Authored (HPA-1356): the match rules kept outside match.ts, as the screen
// reads them. Each rule module is plain functions over state the match holds
// (rules/clock.ts: SHUWA's three-minute clock; rules/freeze.ts: authored
// shots holding through a super's freeze), and these name, for any fighter,
// what its rules show: a later rule adds its own case here.

export type { Pip };

// Which of the fighter's colour swaps (its spec's `swaps`) its drawings show
// this tick, if any (scene.ts).
export const colorSwap = (match: ClockMatch, f: Fighter): string | undefined =>
  clockSwap(match, f);

// The read-out under the fighter's name plate (hud.ts): a row of pips,
// nearest the face first, or none.
export const readout = (match: ClockMatch, f: Fighter): Pip[] | undefined =>
  clockPips(match, f);
