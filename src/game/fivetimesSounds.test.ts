// 5-TIMES's sounds (HPA-1081, art/fivetimes/sound/README.md): his lines on
// the donor's numbers, each at its own gain, the entrance and the wake.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHARACTERS } from './characters';
import { Match } from './match';
import type { Fighter } from './matchTypes';
import { wakeLeave } from './rules/wake';
import { enter, scriptsOf } from './testing';

const wake = CHARACTERS.fivetimes.wake!;

function fight() {
  const match = new Match('practice', false, 3, ['fivetimes', 'ryuko']);
  const [one, two] = match.fighters;
  two.x = one.x + 700;
  for (let t = 0; t < 2; t++) match.step({}, {});
  one.stock = 3;
  return { match, one };
}
// His sounds over `ticks` steps, after those of the tick so far.
function heard(match: Match, ticks: number) {
  const sounds = [...match.sounds];
  for (let t = 0; t < ticks; t++) {
    match.step({}, {});
    sounds.push(...match.sounds);
  }
  return sounds.filter((s) => s.owner === 0);
}
const lines = (match: Match, ticks: number) =>
  heard(match, ticks)
    .filter((s) => s.voice)
    .map(({ index, gain }) => [index, gain]);
function leave(match: Match, f: Fighter, x: number) {
  const at = f.x;
  f.x = x;
  const cue = wakeLeave(f, false, match.roundTicks);
  f.x = at;
  return cue;
}

describe('5-TIMES: his lines', () => {
  it('cues every FIRE blade and shakes the screen only on the first release', () => {
    const { match } = fight();
    const cues: number[] = [];
    const shakes: number[] = [];
    for (let t = 0; t < 105; t++) {
      const before = match.quake;
      match.step({ axe: t === 0 }, {});
      for (const sound of match.sounds)
        if (sound.owner === 0 && sound.index === 58) cues.push(t);
      if (match.quake !== before) shakes.push(t);
    }
    expect(cues).toEqual([20, 33, 46, 59, 72]);
    expect(shakes).toEqual([20]);
  });

  it.each([
    ['ONE', 18020, 8, 0.32],
    ['TWO', 18030, 3, 0.35],
    ['THREE', 18040, 5, 0.39],
    ['FOUR', 18050, 6, 0.45],
    ['FIVE!', 18060, 2, 0.7],
    ['CATCH UP', 18001, 8, 0.48],
    ['FIVE TIMES FASTER', 18070, 20, 0.54],
    ['PIN 5', 18080, 4, 0.54],
    ['FIVE-POINT COMET', 18090, 7, 0.58],
  ] as const)(
    'calls %s once, on its donor number at its gain',
    (_, script, index, gain) => {
      const { match, one } = fight();
      // CATCH UP is silent with none to call: a feint.
      leave(match, one, 1700);
      match.sounds.length = 0;
      enter(match, one, script);
      // To the line: the longest wait is COMET's, past its freeze.
      expect(lines(match, 75)).toEqual([[index, gain]]);
    },
  );

  // The default lines, on the donor's ticks (the victory's also on the first
  // frame of the clip a won round shows); the alternates keep their own.
  it.each([
    ['round-start', 30],
    ['victory', 23],
  ])('plays his %s line at 0.54 where the donor’s cue did', (_, index) => {
    const spec = JSON.parse(
      readFileSync('art/fivetimes/game/spec.json', 'utf8'),
    ) as { cues: { index: number; at: Record<string, number> }[] };
    const { at } = spec.cues.find((cue) => cue.index === index)!;
    for (const [key, t] of Object.entries(at)) {
      const line = { op: 'sound', index, gain: 0.54, voice: true };
      // A clip's sound lives on its frame, with no tick of its own.
      const events = key.startsWith('clip:')
        ? CHARACTERS.fivetimes.clips.win[t]!.events!
        : scriptsOf('fivetimes')[key].events.filter((e) => e.t === t);
      expect(
        events.filter((e) => e.op === 'sound' && e.index === index),
        key,
      ).toEqual([key.startsWith('clip:') ? line : { ...line, t }]);
    }
  });

  it('syncs the Commander effects with the descent, impact, five pulses and salute', () => {
    const match = new Match('cpu', true, 7, ['ryuko', 'fivetimes']);
    const boss = match.fighters[1];
    const heard = [];
    for (let t = 0; t < 300; t++) {
      match.step();
      if (boss.branch !== 18130) continue;
      for (const cue of match.sounds) {
        if (cue.owner === 1)
          heard.push([boss.age, cue.index, cue.gain, !!cue.voice]);
      }
    }
    expect(heard).toEqual([
      [0, 20000, 0.57, false],
      [60, 20001, 0.68, false],
      [68, 20002, 0.26, false],
      [87, 30, 0.54, true],
      [139, 20003, 0.42, false],
    ]);
  });

  // What a player hears: the round's opening, then a round won.
  it('says both at 0.54 in a match', () => {
    // A seed that takes the usual lines, not the alternates.
    const match = new Match('cpu', true, 7, ['fivetimes', 'ryuko']);
    match.cpu.level = 0;
    const [one, two] = match.fighters;
    const opening: Match['sounds'] = [];
    while (!match.roundActive) {
      match.step({});
      opening.push(...match.sounds);
    }
    const voiced = (sounds: Match['sounds']) =>
      sounds
        .filter((s) => s.owner === 0 && s.voice)
        .map(({ index, gain }) => [index, gain]);
    expect(voiced(opening)).toEqual([[30, 0.54]]);
    two.x = one.x + 150;
    two.hp = 1;
    match.step({ punch: true });
    for (let t = 0; t < 900 && one.action !== 'win'; t++) match.step({});
    expect([match.winner, one.action]).toEqual(['player', 'win']);
    expect(voiced([...match.sounds, ...heard(match, 100)])).toEqual([
      [23, 0.54],
    ]);
  });
});

describe('5-TIMES: the wake’s sounds', () => {
  const effects = (match: Match, ticks: number) =>
    heard(match, ticks)
      .filter((s) => s.index === wake.sounds!.return)
      .map((s) => s.gain);

  it('sounds each one as it is left', () => {
    const { match, one } = fight();
    match.sounds.length = 0;
    match.step({ dash: true, right: true }, {});
    const left = heard(match, 3).filter((s) => s.index === wake.sounds!.leave);
    expect(one.wake.waiting).toHaveLength(1);
    expect(left).toEqual([{ owner: 0, index: wake.sounds!.leave }]);
  });

  it('sounds the one FIVE TIMES FASTER leaves', () => {
    const { match, one } = fight();
    match.step({ getterBeam: true }, {});
    heard(match, 120);
    expect(one.timed).not.toBeNull();
    match.sounds.length = 0;
    match.step({ punch: true }, {});
    const left = heard(match, 3).filter((s) => s.index === wake.sounds!.leave);
    expect(left).toHaveLength(1);
  });

  it.each([
    [1, 0.5],
    [2, 0.67],
    [3, 0.83],
    [4, 1],
  ])('sounds one return for a call of %i, at %f', (count, gain) => {
    const { match, one } = fight();
    for (let k = 0; k < count; k++) leave(match, one, 1100 + k * 100);
    match.sounds.length = 0;
    enter(match, one, 18001);
    expect(effects(match, 120)).toEqual([gain]);
  });

  it('sounds no return where none waited', () => {
    const { match, one } = fight();
    match.sounds.length = 0;
    enter(match, one, 18060);
    expect(effects(match, 120)).toEqual([]);
  });
});
