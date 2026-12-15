import { describe, expect, it } from 'vitest';
import { parseSeed } from './runSeed';

// HPA-1223: `?seed=` is a plain decimal uint32. Anything else — absent,
// blank, signed, fractional, exponential, malformed or overflowing —
// leaves the run unseeded (undefined), never a coerced guess.
describe('parseSeed', () => {
  const cases: [string, string, number | undefined][] = [
    ['absent search', '', undefined],
    ['absent param', '?other=1', undefined],
    ['blank value', '?seed=', undefined],
    ['blank without equals', '?seed', undefined],
    ['zero', '?seed=0', 0],
    ['ordinary', '?seed=42', 42],
    ['leading zeros', '?seed=007', 7],
    ['maximum uint32', '?seed=4294967295', 4294967295],
    ['overflow by one', '?seed=4294967296', undefined],
    ['huge overflow', '?seed=99999999999999999999999', undefined],
    ['signed minus', '?seed=-1', undefined],
    ['signed plus', '?seed=%2B1', undefined],
    ['fractional', '?seed=1.5', undefined],
    ['exponent', '?seed=1e3', undefined],
    ['malformed letters', '?seed=abc', undefined],
    ['malformed suffix', '?seed=12a', undefined],
    ['hex', '?seed=0x10', undefined],
    ['leading space', '?seed=%207', undefined],
    ['other params kept', '?other=1&seed=7&x=2', 7],
    ['no leading question mark', 'seed=7', 7],
  ];
  for (const [label, search, expected] of cases)
    it(label, () => {
      expect(parseSeed(search)).toBe(expected);
    });
});
