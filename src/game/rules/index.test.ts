import { expect, it } from 'vitest';
import { Match } from '../match';
import { fighter } from '../matchActors';
import { readout, shards } from './index';

// Authored (HPA-1009): the read-out under a fighter's name plate is one of two,
// the clock's pips (SHUWA) or the memory's row of shards (DELTA), and a
// fighter has at most one.
it('reads pips for a lamp fighter, shards for a memory fighter, and neither for any other', () => {
  const match = new Match('practice', false, 0, ['shuwa', 'delta']);
  const [shuwa, delta] = match.fighters;
  expect(readout(match, shuwa)).toEqual(['lit', 'lit', 'lit']);
  expect(shards(shuwa)).toBeUndefined();
  expect(readout(match, delta)).toBeUndefined();
  expect(shards(delta)).toEqual(Array(3).fill({ state: 'empty', label: '' }));
  for (const who of ['ryuko', 'kiki', 'giant'] as const) {
    const other = fighter(300, 1, who);
    expect([readout(match, other), shards(other)]).toEqual([
      undefined,
      undefined,
    ]);
  }
});
