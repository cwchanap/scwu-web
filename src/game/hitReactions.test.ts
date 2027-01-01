import { describe, expect, it } from 'vitest';
import { animationFrame } from './animations';
import { hitReaction } from './hitReactions';
import { Match } from './match';
import { fighterPose } from './matchActors';
import type { Fighter } from './matchTypes';

function duel(victim: 'saiba' | 'delta', attacker: 'saiba' | 'delta') {
  const match = new Match('practice', false, 3, [attacker, victim]);
  const [a, b] = match.fighters;
  b.x = a.x + 115;
  return { match, a, b };
}

const drawing = (f: Fighter) => hitReaction(f, fighterPose(f));

for (const who of ['saiba', 'delta'] as const) {
  const saiba = who === 'saiba';
  const other = saiba ? 'delta' : 'saiba';
  describe(who + ' hit reactions', () => {
    it('holds each punch in hit-stop and keeps the second recoil through the finisher', () => {
      const { match, b } = duel(who, other);
      const [first, second, finish, reset] = saiba
        ? [11, 38, 70, 258]
        : [8, 35, 65, 219];
      const hp = b.hp;
      let frozen;
      for (let tick = 0; tick <= reset; tick++) {
        match.step({ punch: [0, 14, 50].includes(tick) }, {});
        const shown = drawing(b);
        if (tick === first || tick === second) {
          expect(b.hitStop).toBe(10);
          expect(fighterPose(b).image).toBe(47);
          expect(shown?.pose.image).toBe(tick === first ? 47 : 52);
          frozen = shown;
        }
        if (b.action === 'hit' && b.hitStop) expect(shown).toEqual(frozen);
        if (tick >= second && tick < finish) expect(shown?.pose.image).toBe(52);
        if (tick === finish) {
          expect(b.action).toBe(saiba ? 'launchDown' : 'launchAway');
          expect(b.contactsTaken).toBe(3);
          expect(hp - b.hp).toBe(saiba ? 80 : 114);
        }
        if (tick === reset - 1) expect(b.action).toBe('getUp');
      }
      expect(b.action).toBe('idle');
      expect(drawing(b)).toBeUndefined();
    });

    it('reverses the recoil on back-to-back heavy kicks', () => {
      const { match, b } = duel(who, other);
      const poses = [];
      for (let tick = 0; tick < 100; tick++) {
        match.step({ kick: [0, 10, 40].includes(tick) }, {});
        if (b.action === 'hitHeavy' && b.hitStop === 15)
          poses.push(drawing(b)?.pose.image);
      }
      expect(poses).toEqual([52, 47]);
    });

    it('gives each VOLTEKKA pulse one recoil and the final hit one sweep', () => {
      const { match, a, b } = duel(who, 'delta');
      a.stock = 1;
      const hp = b.hp;
      const pulses = [];
      for (let tick = 0; tick < 150; tick++) {
        match.step(tick === 0 ? { command: 1 } : {}, {});
        if (b.action === 'hitRapid') {
          const shown = drawing(b)!;
          expect(shown.pose.image).toBe(47);
          if (!b.age) pulses.push(Math.sign(shown.angle));
        }
        if (b.action === 'sweep') break;
      }
      expect(pulses).toEqual(
        Array.from({ length: 14 }, (_, i) => (i % 2 ? -1 : 1)),
      );
      expect(b.action).toBe('sweep');
      expect(hp - b.hp).toBe(150);
    });

    it('mirrors the tumble, settles on the floor and leaves held and KO poses alone', () => {
      const { b } = duel(who, other);
      b.action = 'launchUp';
      b.age = 66;
      const left = drawing(b)!;
      b.facing = 1;
      expect(drawing(b)?.angle).toBe(-left.angle);
      b.age = 118;
      expect(drawing(b)?.pose.image).toBe(61);
      b.action = 'knockdown';
      b.age = 8;
      expect(drawing(b)!.pose.dy).toBeLessThan(fighterPose(b).dy);
      b.age = 24;
      expect(drawing(b)).toBeUndefined();
      b.action = 'getUp';
      b.age = 8;
      expect(drawing(b)?.pose.image).toBe(
        animationFrame('getUp', 12, who).image,
      );
      expect(hitReaction(b, { ...fighterPose(b), held: true })).toBeUndefined();
      b.hp = 0;
      expect(drawing(b)).toBeUndefined();
    });
  });
}
