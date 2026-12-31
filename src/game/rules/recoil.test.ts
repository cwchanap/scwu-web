import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../characters';
import { Match } from '../match';
import { fighterPose } from '../matchActors';
import { drawnPose } from './index';

describe.each(['shuwa', 'toppa'] as const)(
  '%s taking consecutive hits',
  (who) => {
    function duel() {
      const match = new Match('practice', false, 3, ['ryuko', who]);
      const [attacker, target] = match.fighters;
      target.x = attacker.x + 168;
      attacker.stock = 3;
      return { match, target };
    }

    it('plays the fighter’s own recoil and recovery between punches', () => {
      const { match, target } = duel();
      const changes = [];
      let last = 0;
      for (let t = 0; t < 170; t++) {
        match.step({ punch: [36, 51, 66].includes(t) }, {});
        const source = fighterPose(target);
        const drawn = drawnPose(target, source);
        if (source === drawn || drawn.image === last) continue;
        expect(drawn.body).toBe(source.body);
        expect(drawn.events).toBe(source.events);
        changes.push([t, drawn.image, target.hitStop]);
        last = drawn.image;
      }
      expect(changes).toEqual(
        who === 'shuwa'
          ? [
              [44, 7010, 10],
              [66, 7011, 0],
              [76, 7013, 0],
              [81, 7011, 10],
              [97, 7010, 10],
              [113, 7011, 15],
              [134, 7012, 0],
              [153, 7013, 0],
            ]
          : [
              [44, 7010, 10],
              [64, 7011, 0],
              [71, 7013, 0],
              [81, 7011, 10],
              [97, 7012, 10],
              [113, 7010, 15],
              [134, 7012, 0],
              [145, 7011, 0],
              [152, 7013, 0],
            ],
      );
      expect(target.action).toBe('idle');
    });

    it.each([0, 1, 2])(
      'keeps the active recoil while a reaction with %i new contacts is pending',
      (contacts) => {
        const { match, target } = duel();
        const hit = {
          action: 'hitRapid',
          stop: 0,
          attackerStop: 0,
          power: 0,
        } as const;
        const image = () => drawnPose(target, fighterPose(target)).image;
        target.contactsTaken = 2;
        target.pending = hit;
        match.step({}, {});
        expect(image()).toBe(7011);

        // Only the last reaction is queued, even when two attackers connect.
        target.contactsTaken += contacts;
        target.pending = hit;
        expect(image()).toBe(7011);
        match.step({}, {});
        expect(image()).toBe(
          (who === 'shuwa' ? [7011, 7010, 7011] : [7011, 7012, 7010])[contacts],
        );
      },
    );

    it('holds each rapid recoil until the next pulse and launches on hit 20', () => {
      const { match, target } = duel();
      const calls = [];
      const cycle = who === 'shuwa' ? [7010, 7011] : [7010, 7011, 7012];
      for (let t = 0; t <= 323; t++) {
        match.step({ getterBeam: t === 36 }, {});
        for (const { owner, index, voice } of match.sounds)
          if (owner === 1 && t >= 133) calls.push([t, index, !!voice]);
        if (t < 133) continue;
        const source = fighterPose(target);
        const drawn = drawnPose(target, source);
        if (t === 323) {
          expect(target.action).toBe('launchAway');
          expect(drawn).toBe(source);
        } else {
          expect(target.action).toBe('hitRapid');
          expect(drawn).toMatchObject({
            image: cycle[Math.floor((t - 133) / 10) % cycle.length],
            dx: 0,
            dy: 0,
          });
        }
      }
      const [first, alternate] = CHARACTERS[who].hitImpact!.flinches;
      expect(calls).toEqual([
        [133, first, true],
        [193, alternate, true],
        [253, first, true],
        [323, who === 'shuwa' ? 14 : 25, false],
      ]);
    });

    it('voices only the first rapid hit across both aerial reactions in Zoma’s DST', () => {
      const match = new Match('practice', false, 1, ['zoma', who]);
      const [zoma, target] = match.fighters;
      target.x = zoma.x + 90;
      zoma.stock = 1;
      const calls = [];
      const branches = new Set();
      for (let t = 0; t < 400; t++) {
        match.step({ musashi: t === 2 });
        if (target.action !== 'airHitRapid') continue;
        branches.add(target.branch);
        for (const cue of match.sounds)
          if (cue.owner === 1)
            calls.push([target.rapidHits, cue.index, cue.voice]);
      }
      expect(branches.size).toBe(2);
      expect(calls).toEqual([
        [1, CHARACTERS[who].hitImpact!.flinches[0], true],
      ]);
      expect(target.action).toBe('fly');
    });

    it('starts a new flurry after the two opening kicks', () => {
      const { match } = duel();
      const calls = [];
      for (let t = 0; t < 200; t++) {
        match.step({ kick: [36, 58, 89].includes(t) }, {});
        for (const cue of match.sounds)
          if (cue.owner === 1 && cue.voice) calls.push([t, cue.index]);
      }
      const [first, alternate] = CHARACTERS[who].hitImpact!.flinches;
      expect(calls).toEqual([
        [119, first],
        [155, alternate],
      ]);
    });
  },
);
