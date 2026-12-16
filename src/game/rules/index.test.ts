import { expect, it } from 'vitest';
import { Match } from '../match';
import { fighter } from '../matchActors';
import { readout } from './index';

// Authored (HPA-1009): the one read-out under a fighter's name plate is the
// clock's pips (SHUWA) or the memory's row of shards (DELTA), never both.
it('reads pips for a lamp fighter, shards for a memory fighter, and nothing for any other', () => {
  const match = new Match('practice', false, 0, ['shuwa', 'delta']);
  const [shuwa, delta] = match.fighters;
  expect(readout(match, shuwa)).toEqual({ pips: ['lit', 'lit', 'lit'] });
  expect(readout(match, delta)).toEqual({
    shards: Array(3).fill({ state: 'empty', label: '' }),
  });
  for (const who of ['ryuko', 'kiki', 'giant'] as const)
    expect(readout(match, fighter(300, 1, who)), who).toBeUndefined();
});
