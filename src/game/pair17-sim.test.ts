import { describe, expect, it } from 'vitest';
import { brChaosBattle } from './br-chaos';
import { CHARACTERS, desperationOf } from './characters';
import type { Who } from './characters';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import { ROSTER } from './select';
import type { Battle, Step } from './story';
import { knockOut } from './testing';

// HPA-1072: the seventeenth pair in a crowd, with no Phaser. A scripted 1P
// (SHUWA or TOPPA) plays a story brawl and a B.R. CHAOS from the first tick
// to the result, pressing the moves a crowd is hardest on — SHUWA's THREE
// MINUTES (the giant), TOPPA's BORE (the holes) — and the CPU fighters of the
// pair play out their own seats. The match must step through all of it
// without a throw or a lost coordinate, and the player wins.

// The most ticks a run may take, a safety cap well above the longest run.
const LIMIT = 30_000;
// A present enemy is knocked out this often once the fight has begun, so the
// battle is won: the CPU seats alone never get through a crowd the 1P cannot
// lose to.
const BEAT = 150;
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
}
// Every BEAT ticks of the fight one present enemy of the 1P is knocked out,
// the fighters in `last` after the others.
const fell = (match: Match, last: readonly Who[]) => {
  const fought = match.roundTicks - match.fightTick;
  if (fought <= 0 || fought % BEAT) return;
  const present = match.enemiesOfOne.filter((f) => f.present && !f.downed);
  const enemy = present.find((f) => !last.includes(f.who)) ?? present[0];
  if (enemy) knockOut(match, enemy, match.fighters[0]);
};
// Steps `match` until its result is in, the 1P kept alive (a crowd's CPU
// seats would end the run in a few hundred ticks) and the enemies knocked
// out one by one (`fell`), `watch` each tick, finite positions checked as it
// goes.
const run = (
  match: Match,
  input: (t: number) => Input,
  watch: (t: number) => void,
  of: Who[],
  last: readonly Who[] = [],
): Report => {
  const report: Report = { ticks: 0, present: 0, actions: new Set() };
  for (let t = 0; t < LIMIT && !match.resultReady; t++) {
    match.step(input(t));
    report.ticks++;
    const one = match.fighters[0];
    one.hp = Math.max(one.hp, one.maxHp - 1);
    fell(match, last);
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
  }
  return report;
};

describe('the pair in a crowd', () => {
  it.each(PAIR)(
    '%s as the 1P: a story brawl with its partner as the CPU ally is played to a win',
    (who) => {
      const battle = brawl(who);
      // The fight is short for TOPPA's BORE, four presses after the intro,
      // and each needs her free: in seed 3 all four find her busy since
      // SHUWA's CPU ally stamps with GIANT STEP (SCWU-81).
      const match = Match.story(who, battle, 2, undefined, undefined, false);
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
      expect(match.matchWinner).toBe('player');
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
    '%s as the 1P: B.R. CHAOS, against the pairs and bosses, is played to a win with the partner joining',
    (who) => {
      const battle = brChaosBattle(who, 7);
      const match = Match.story(who, battle, 7, undefined, undefined, true);
      const [one] = match.fighters;
      const partner = match.fighters.find((f) => f.who === OTHER[who])!;
      let grown = 0;
      let holes = 0;
      let joined = 0;
      let early = 0;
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
          // The 1P falls below its desperation mark once, which calls its
          // partner in; the run holds the 1P up again from the next tick.
          if (t === 400) one.hp = desperationOf(who) - 1;
          if (partner.present && t <= 400) early++;
          else if (partner.present) joined++;
          if (one.form !== null) grown++;
          holes = Math.max(holes, one.marks.length);
        },
        [who, OTHER[who]],
      );
      expect(match.matchWinner).toBe('player');
      expect(match.enemiesRemaining).toBe(0);
      expect(early).toBe(0);
      expect(joined).toBeGreaterThan(1000);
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

  it('as CPU enemies: the pair opens a CHAOS and fights the crowd, the player winning', () => {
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
        // SHUWA's CPU holds the three stocks THREE MINUTES takes, as the
        // player's SHUWA is given them, at every beat while he is not a giant.
        if (t % 400 === 0 && shuwa.form === null) shuwa.stock = 3;
        if (shuwa.form !== null) grown++;
      },
      ['shuwa', 'toppa'],
      // The pair opens the lane, so it is left to fight the crowd.
      ['shuwa', 'toppa'],
    );
    expect(match.matchWinner).toBe('player');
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
