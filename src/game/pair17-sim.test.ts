import { describe, expect, it } from 'vitest';
import { brChaosBattle } from './br-chaos';
import { CHARACTERS, desperationOf } from './characters';
import type { Who } from './characters';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import { ROSTER } from './select';
import type { Battle, Step } from './story';

// HPA-1072: the seventeenth pair in a crowd, with no Phaser. A scripted 1P
// (SHUWA or TOPPA) holds its own against the CPU seats of a story brawl and
// of B.R. CHAOS for a long stretch, pressing the moves a crowd is hardest on
// — SHUWA's THREE MINUTES (the giant), TOPPA's BORE (the holes) — and the
// CPU fighters of the pair play out their own seats. The match must step
// through all of it without a throw or a lost coordinate.

const TICKS = 4000;
const PAIR = ['shuwa', 'toppa'] as const;
type Pair = (typeof PAIR)[number];
const OTHER: Record<Pair, Pair> = { shuwa: 'toppa', toppa: 'shuwa' };

// The pair's brawl: the story's last stage-15 battle (step 58), six enemies
// and the partner on stage as the 1P's ally.
const brawl = (who: Pair) =>
  (CHARACTERS[who].scenario as readonly Step[])[58] as Battle;

// A small deterministic stream, so a run repeats.
const stream = (seed: number) => {
  let x = seed || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 2 ** 32;
  };
};

// The tick's input for the 1P: toward or away from the nearest fighter the
// match seats, jumps, crouches and every attack button, in short runs, with
// `special` — a motion — pressed over a span of every cycle.
const player = (
  match: Match,
  seed: number,
  special: (t: number, f: Fighter) => Input | null,
) => {
  const roll = stream(seed);
  let held: Input = {};
  return (t: number): Input => {
    const f = match.fighters[0];
    const special_ = special(t, f);
    if (special_) return special_;
    if (t % 12 === 0) {
      const near = match.fighters
        .filter((o, i) => i && o.present && !o.downed)
        .sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0];
      const toward = near && near.x < f.x ? { left: true } : { right: true };
      const away = near && near.x < f.x ? { right: true } : { left: true };
      const pick = roll();
      held =
        pick < 0.35
          ? { ...toward, punch: roll() < 0.5, kick: roll() < 0.5 }
          : pick < 0.5
            ? away
            : pick < 0.6
              ? { jump: true, ...toward }
              : pick < 0.7
                ? { crouch: true, punch: roll() < 0.5, kick: roll() < 0.5 }
                : { punch: roll() < 0.6, kick: roll() < 0.6 };
    }
    return held;
  };
};

// SHUWA's ↓→↓→H (the giant) and TOPPA's ↓·↓↓G (BORE), each token two ticks,
// toward whoever is nearest on the 1P's facing.
const motion = (
  text: string,
  f: Fighter,
  start: number,
  t: number,
): Input | null => {
  const tokens = text.split(' ');
  const token = tokens[(t - start) >> 1];
  if (t < start || !token) return null;
  const [direction, button] = token.split('+');
  const forward = f.facing > 0 ? { right: true } : { left: true };
  const keys: Record<string, Input> = {
    d: { crouch: true },
    f: forward,
    '.': {},
  };
  return { ...keys[direction], punch: button === 'G', kick: button === 'H' };
};

// Every 200 ticks each fighter on stage but the 1P is left at its own
// desperation mark, which calls the next of the lane in while the last stays,
// so the crowd grows to the match's cap rather than thinning as fighters fall.
const pressure = (match: Match, t: number) => {
  if (t % 200 !== 199) return;
  for (const f of match.fighters.slice(1))
    if (f.present && !f.downed) f.hp = Math.min(f.hp, desperationOf(f.who) - 1);
};

interface Report {
  ticks: number;
  present: number;
  actions: Set<string>;
  down: number;
}
// Steps `match` for TICKS, or until its result is in, the 1P kept alive (a
// crowd's CPU seats would end the run in a few hundred ticks), `watch` each
// tick, finite positions checked as it goes.
const run = (
  match: Match,
  input: (t: number) => Input,
  watch: (t: number) => void,
  of: Who[],
): Report => {
  const report: Report = { ticks: 0, present: 0, actions: new Set(), down: 0 };
  for (let t = 0; t < TICKS && !match.resultReady; t++) {
    const one = match.fighters[0];
    one.hp = Math.max(one.hp, one.maxHp - 1);
    match.step(input(t));
    report.ticks++;
    watch(t);
    for (const f of match.fighters) {
      if (!f.present) continue;
      if (
        !Number.isFinite(f.x) ||
        !Number.isFinite(f.y) ||
        !Number.isFinite(f.hp)
      )
        throw new Error(`${f.who} at tick ${t}: ${f.x}, ${f.y}, ${f.hp}`);
      if (of.includes(f.who))
        report.actions.add(
          `${f.who}:${f.action === 'script' ? f.branch : f.action}`,
        );
    }
    report.present = Math.max(
      report.present,
      match.fighters.filter((f) => f.present).length,
    );
    report.down += match.fighters.filter((f) => f.present && f.downed).length;
  }
  return report;
};

describe('the pair in a crowd', () => {
  it.each(PAIR)(
    '%s as the 1P: a story brawl with its partner as the CPU ally runs without a throw',
    (who) => {
      const battle = brawl(who);
      const match = Match.story(who, battle, 3, undefined, undefined, false);
      const [one] = match.fighters;
      one.stock = 3;
      let grown = 0;
      let holes = 0;
      const special = (t: number, f: Fighter) =>
        who === 'shuwa'
          ? t % 400 < 20 && f.form === null
            ? (f.stock < 3 && (f.stock = 3),
              motion('d f d f f+H', f, t - (t % 400) + 2, t))
            : null
          : t % 250 < 12
            ? motion('d . d d+G', f, t - (t % 250), t)
            : null;
      const report = run(
        match,
        player(match, 5, special),
        () => {
          if (one.form !== null) grown++;
          holes = Math.max(holes, one.marks.length);
        },
        [who, OTHER[who]],
      );
      expect(report.ticks).toBeGreaterThan(1500);
      expect(report.present).toBeGreaterThanOrEqual(5);
      // The crowd was fought in: the partner played its seat too.
      expect(report.actions.size).toBeGreaterThan(8);
      if (who === 'shuwa') expect(grown).toBeGreaterThan(200);
      else expect(holes).toBeGreaterThan(0);
    },
    120_000,
  );

  it.each(PAIR)(
    '%s as the 1P: B.R. CHAOS, against the pairs and bosses, runs without a throw',
    (who) => {
      const battle = brChaosBattle(who, 7);
      const match = Match.story(who, battle, 7, undefined, undefined, true);
      const [one] = match.fighters;
      let grown = 0;
      let holes = 0;
      const special = (t: number, f: Fighter) =>
        who === 'shuwa'
          ? t % 200 < 20 && f.form === null
            ? (f.stock < 3 && (f.stock = 3),
              motion('d f d f f+H', f, t - (t % 200) + 2, t))
            : null
          : t % 250 < 12
            ? motion('d . d d+G', f, t - (t % 250), t)
            : null;
      const report = run(
        match,
        player(match, 9, special),
        (t) => {
          pressure(match, t);
          if (one.form !== null) grown++;
          holes = Math.max(holes, one.marks.length);
        },
        [who],
      );
      expect(report.ticks).toBeGreaterThan(1500);
      expect(report.present).toBeGreaterThanOrEqual(6);
      if (who === 'shuwa') expect(grown).toBeGreaterThan(200);
      else expect(holes).toBeGreaterThan(0);
    },
    120_000,
  );

  // A CHAOS whose first pair is the seventeenth: both seats on stage from
  // the first tick, CPU against the crowd of the lane and the boss prelude.
  const pairFirst = () => {
    for (let seed = 0; seed < 500; seed++) {
      const battle = brChaosBattle('ryuko', seed);
      if (battle.slots[0]!.player === ROSTER.indexOf('shuwa')) return seed;
    }
    throw new Error('no seed opens CHAOS on the seventeenth pair');
  };

  it('as CPU enemies: the pair opens a CHAOS and fights the crowd without a throw', () => {
    const seed = pairFirst();
    const battle = brChaosBattle('ryuko', seed);
    const match = Match.story(
      'ryuko',
      battle,
      seed,
      undefined,
      undefined,
      true,
    );
    const [shuwa, toppa] = [match.fighters[1], match.fighters[2]];
    expect([shuwa.who, toppa.who]).toEqual(['shuwa', 'toppa']);
    let grown = 0;
    const report = run(
      match,
      player(match, 11, () => null),
      (t) => {
        pressure(match, t);
        if (shuwa.form !== null) grown++;
      },
      ['shuwa', 'toppa'],
    );
    expect(report.ticks).toBeGreaterThan(1500);
    // Both CPUs played: several of each one's own moves, in the crowd.
    for (const who of ['shuwa', 'toppa'])
      expect(
        [...report.actions].filter((a) => a.startsWith(`${who}:`)).length,
        who,
      ).toBeGreaterThan(5);
    // SHUWA's CPU grew into the giant among them.
    expect(grown).toBeGreaterThan(0);
    expect(report.present).toBeGreaterThanOrEqual(6);
  }, 120_000);
});
