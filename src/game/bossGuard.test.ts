import { expect, it } from 'vitest';
import { Match } from './match';

// Mash the same attack in the corner. A defender with no stock for COUNTER
// HIT can jump immediately after the last block or react 400 ms later.
it.each([
  ['fivetimes', 'iori', 15, 0],
  ['fivetimes', 'iori', 15, 40],
  ['saiba', 'punch', 34, 0],
  ['saiba', 'punch', 34, 40],
] as const)(
  'lets RYUKO escape %s’s %s after %i chip and %i ticks without stock',
  (who, button, chip, delay) => {
    for (const dir of [1, -1]) {
      const match = new Match('practice', false, 3, [who, 'ryuko']);
      const [attacker, defender] = match.fighters;
      const corner = () => {
        defender.x = dir === 1 ? match.stageWidth * 1.5 - 75 : 75;
        attacker.x = defender.x - dir * 120;
      };
      corner();
      for (let t = 0; t < 40; t++) match.step({}, {});
      corner();
      expect(defender.stock).toBe(0);

      let crossed = false;
      let jumpAt = Infinity;
      const forward = dir === 1 ? 'left' : 'right';
      for (let t = 0; t < 240; t++) {
        match.step(
          { [button]: t % 2 === 0 },
          t < jumpAt ? { guard: true } : { [forward]: true, jump: t % 2 === 0 },
        );
        if (jumpAt === Infinity && defender.maxHp - defender.hp === chip)
          jumpAt = t + delay + 1;
        if (defender.y < 0 && (attacker.x - defender.x) * dir > 0)
          crossed = true;
        if (crossed && defender.y === 0) break;
      }
      expect(crossed).toBe(true);
      expect(defender.y).toBe(0);
      expect(defender.maxHp - defender.hp).toBe(chip);
    }
  },
);
