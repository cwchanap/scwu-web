import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { authoredOf } from './authored';
import {
  BR_PAIR_POOL,
  STAGE_ONE_POOL,
  STAGE_TWO_PAIRS,
  bossBrAnotherStages,
  brAnotherStages,
  brLongBattle,
  brLongPartner,
} from './br-another';
import { brChaosBattle } from './br-chaos';
import { BR_ANOTHER_LINEUPS, BR_LONG_LINEUPS } from './br-lineups';
import { CHARACTERS, desperationOf, lifeOf } from './characters';
import type { Who } from './characters';
import { Match } from './match';
import { BOSSES, ROSTER } from './select';
import {
  Story,
  TAKES,
  hasModeSelect,
  opensOnModeSelect,
  routeLife,
} from './story';
import type { Battle, Next, Route, SignRoute, Slot, Step } from './story';

// HPA-1072: SHUWA and TOPPA, the seventeenth pair, in story mode and B.R.
// Each runs a regular fighter's route (art/<key>/game/spec.json `story`),
// the other of the pair in the route fighter's partner's place; both are
// enemies in B.R. CHAOS and the bosses' B.R. LONG.

const PAIR = ['shuwa', 'toppa'] as const;
type Pair = (typeof PAIR)[number];
const OTHER: Record<Pair, Pair> = { shuwa: 'toppa', toppa: 'shuwa' };
const SEATS = PAIR.map((who) => ROSTER.indexOf(who));
const SIGNS = Object.keys(TAKES) as SignRoute[];

interface StorySpec {
  route: Who;
  mate: number;
  partner: Who;
  skipDemos: number[];
}
// The route's block, as the exporter reads it.
const STORY = Object.fromEntries(
  PAIR.map((who) => [
    who,
    (
      JSON.parse(
        readFileSync(
          new URL(`../../art/${who}/game/spec.json`, import.meta.url),
          'utf8',
        ),
      ) as { story: StorySpec }
    ).story,
  ]),
) as Record<Pair, StorySpec>;

const raw = (who: Who) => CHARACTERS[who].scenario as readonly Step[];
const demosOf = (steps: readonly Step[]) =>
  steps.flatMap((step) => (step.type === 2 ? [step.demo] : []));
const seatsOf = (battle: Battle) =>
  battle.slots.flatMap((slot) => (slot ? [slot.player] : []));
// A slot that enters late: its watched seat's life below its mark (entry
// bits 2), watching the 1P (seat 0).
const delayed = (slot: Slot | null): slot is Slot =>
  slot !== null && ((slot.flags >> 1) & 3) === 2 && slot.watch === 0;

describe('the seventeenth pair’s settings', () => {
  it('seats SHUWA at 42 and TOPPA at 43, in story mode, each running a regular fighter’s route', () => {
    expect(SEATS).toEqual([42, 43]);
    for (const who of PAIR) {
      expect(authoredOf(who)!.modes, who).toEqual(['single', 'story']);
      expect(opensOnModeSelect(who), who).toBe(true);
      expect(hasModeSelect(who), who).toBe(true);
      // The route is the fighter's donor's, the mate its own partner's seat
      // (ZOMA for RYUKO, KIKI for CHUNG), the partner the other of the pair.
      expect(STORY[who].route, who).toBe(authoredOf(who)!.donor);
      expect(STORY[who].partner, who).toBe(OTHER[who]);
    }
    expect(ROSTER[STORY.shuwa.mate]).toBe('zoma');
    expect(ROSTER[STORY.toppa.mate]).toBe('kiki');
  });
});

describe('the route a pair-17 fighter runs, from its route fighter’s scenario', () => {
  it.each(PAIR)(
    '%s: swaps the route fighter’s partner for the other of the pair, in every battle that seats it',
    (who) => {
      const { route, mate, partner } = STORY[who];
      const donor = raw(route);
      const own = raw(who);
      expect(own).toHaveLength(donor.length);
      let swapped = 0;
      for (const [i, step] of own.entries()) {
        const was = donor[i];
        expect(step.type, `${who} step ${i}`).toBe(was.type);
        if (step.type !== 1 || was.type !== 1) continue;
        // The header and every slot field but the seat and the entry mark
        // are the route fighter's.
        expect({ ...step, slots: [] }).toEqual({ ...was, slots: [] });
        step.slots.forEach((slot, j) => {
          const from = was.slots[j];
          if (!slot || !from) return expect(slot).toBe(from);
          const { player, below, ...rest } = slot;
          const { player: seat, below: mark, ...kept } = from;
          expect(rest).toEqual(kept);
          if (seat === mate) {
            swapped++;
            expect(player, `${who} step ${i} slot ${j}`).toBe(
              ROSTER.indexOf(partner),
            );
          } else expect(player).toBe(seat);
          // A late entrant that watches the 1P keeps its share of the 1P's
          // life: the mark scales from the route fighter's life to its own.
          expect(below).toBe(
            delayed(from)
              ? Math.trunc((mark * lifeOf(who)) / lifeOf(route))
              : mark,
          );
        });
      }
      // The route fighter's mate is nowhere left, and was in the sign
      // routes' brawls, ZERO's, the partner duel and B.R. ANOTHER's.
      expect(swapped).toBeGreaterThanOrEqual(7);
      expect(own.flatMap(seatsOfStep)).not.toContain(mate);
      expect(own.flatMap(seatsOfStep)).toContain(ROSTER.indexOf(partner));
    },
  );
  const seatsOfStep = (step: Step) => (step.type === 1 ? seatsOf(step) : []);

  it.each(PAIR)(
    '%s: fights its partner alone in the duel the route fighter has with its own',
    (who) => {
      const duel = raw(who)[54] as Battle;
      expect(seatsOf(duel)).toEqual([ROSTER.indexOf(STORY[who].partner)]);
    },
  );

  it.each(PAIR)(
    '%s: gives the late entrant a mark at its own desperation point, strictly below which it enters',
    (who) => {
      const lates = raw(who).flatMap((step) =>
        step.type === 1 ? step.slots.filter(delayed) : [],
      );
      // Steps 63 and 65 seat the route's delayed ally (B.R. ANOTHER's own).
      expect(lates.length).toBeGreaterThanOrEqual(2);
      expect(lates.map((slot) => slot.below)).toContain(desperationOf(who));
      expect(desperationOf(who)).toBe(Math.trunc((lifeOf(who) * 30) / 100));
    },
  );

  it.each(PAIR)(
    '%s: moves the sign jumps by its life, so each Chii sign lands where the route fighter’s does',
    (who) => {
      const { route } = STORY[who];
      const jumps = (steps: readonly Step[]) =>
        steps.flatMap((step, i) =>
          step.type === 3 && step.condition === 2
            ? [[i, step.value, step.offset] as const]
            : [],
        );
      const was = jumps(raw(route));
      // Steps 1–3 are the only jumps on the 1P's life.
      expect(was.map(([i]) => i)).toEqual([1, 2, 3]);
      expect(jumps(raw(who))).toEqual(
        was.map(([i, value, offset]) => [
          i,
          value + lifeOf(who) - lifeOf(route),
          offset,
        ]),
      );
      // The route fighter's own values cannot tell the signs apart at this
      // life — three of them read below the first — the shifted ones can.
      const below = (value: number) =>
        SIGNS.filter((sign) => routeLife(who, sign) < value).length;
      expect(below(was[0][1])).toBeGreaterThan(1);
      expect(below(jumps(raw(who))[0][1])).toBe(1);
      // The same entry as the route fighter, from each sign.
      const entries = (key: Who) =>
        SIGNS.map((sign) => {
          const story = new Story(key);
          story.startOnRoute(sign);
          return story.step;
        });
      expect(entries(who)).toEqual([4, 21, 47, 62]);
      expect(entries(route)).toEqual(entries(who));
    },
  );

  it.each(PAIR)(
    '%s: skips the route fighter’s own ending demos and keeps the shared ones',
    (who) => {
      const { route, skipDemos } = STORY[who];
      const was = raw(route);
      const own = raw(who);
      was.forEach((step, i) => {
        if (step.type === 2)
          expect(own[i], `${who} step ${i}`).toEqual({
            type: 2,
            demo: skipDemos.includes(step.demo) ? 0 : step.demo,
          });
      });
      expect(demosOf(was)).toEqual(expect.arrayContaining(skipDemos));
      expect(demosOf(own)).not.toEqual(expect.arrayContaining(skipDemos));
      for (const demo of skipDemos) expect(demosOf(own)).not.toContain(demo);
      // The staff roll and DoraEmon's secret battle stay.
      expect(demosOf(own)).toEqual(expect.arrayContaining([25, 91, 92]));
    },
  );

  it('keeps CHUNG’s demo 17 for TOPPA: a family scene twenty fighters’ routes share, not CHUNG’s own', () => {
    // Step 73 is demo 17 in CHUNG's route and in every route of a fighter
    // whose ending follows it — so it is a scene of the cast, and TOPPA's
    // route keeps it where it skips CHUNG's own endings (40, 41).
    const sharers = (Object.keys(CHARACTERS) as Who[]).filter(
      (who) =>
        !PAIR.includes(who as Pair) &&
        who !== 'chung' &&
        demosOf(raw(who)).includes(17),
    );
    expect(sharers.length).toBeGreaterThanOrEqual(15);
    expect(raw('chung')[73]).toEqual({ type: 2, demo: 17 });
    expect(raw('toppa')[73]).toEqual({ type: 2, demo: 17 });
    expect(demosOf(raw('toppa'))).toContain(17);
  });
});

// Every step a story's runner returns on one route, found by running the
// real runner from the route's entry and branching each battle's result:
// won without a lost round, or with one (the jumps on `lost`). A battle's
// Continue (`retry`) must give the same battle.
interface Walk {
  battles: Map<number, Battle>;
  demos: Map<number, number>;
  completed: number;
  aborted: number;
}
const LIFE = 400;
const walk = (story: Story, first: Next): Walk => {
  const result: Walk = {
    battles: new Map(),
    demos: new Map(),
    completed: 0,
    aborted: 0,
  };
  const seen = new Set<string>();
  const queue = [{ step: story.step, lost: 0, next: first }];
  for (let node = queue.pop(); node; node = queue.pop()) {
    const { step, lost, next } = node;
    if (seen.has(`${step}:${lost}`)) continue;
    seen.add(`${step}:${lost}`);
    if (next.kind === 'title') {
      if (next.completed) result.completed++;
      else result.aborted++;
      continue;
    }
    if (next.kind === 'demo') result.demos.set(step, next.demo);
    else {
      result.battles.set(step, next.battle);
      story.step = step;
      expect(story.retry(), `retry ${step}`).toEqual(next);
    }
    for (const after of next.kind === 'battle' ? [0, 1] : [lost]) {
      story.step = step;
      const again = story.next(LIFE, after);
      queue.push({ step: story.step, lost: after, next: again });
    }
  }
  return result;
};
const walkSign = (who: Who, sign: SignRoute) => {
  const story = new Story(who);
  return walk(story, story.startOnRoute(sign));
};
const walkGenerated = (who: Who, route: Route, seed: number) => {
  const story = new Story(who, route, seed);
  const first = story.next();
  return walk(story, first);
};
const steps = (map: Map<number, unknown>) =>
  [...map.keys()].sort((a, b) => a - b);

describe('walking the pair’s stories with the runner', () => {
  it.each(PAIR)(
    '%s: every Chii sign runs the route’s battles and demos to a completed end',
    (who) => {
      const { route, skipDemos } = STORY[who];
      const partner = ROSTER.indexOf(STORY[who].partner);
      for (const sign of SIGNS) {
        const own = walkSign(who, sign);
        const donor = walkSign(route, sign);
        // The same battles and demos as the route fighter's, at the same
        // steps, but for the ending demos left out.
        expect(steps(own.battles), `${who} ${sign}`).toEqual(
          steps(donor.battles),
        );
        expect([...own.demos], `${who} ${sign}`).toEqual(
          [...donor.demos].filter(([, demo]) => !skipDemos.includes(demo)),
        );
        expect(own.completed, `${who} ${sign}`).toBeGreaterThan(0);
        expect(own.aborted, `${who} ${sign}`).toBe(0);
        // Every battle seats real fighters, and the partner where the route
        // fighter's partner would be.
        for (const [step, battle] of own.battles) {
          for (const seat of seatsOf(battle))
            expect(
              ['training', undefined].includes(ROSTER[seat] ?? undefined),
              `${who} ${sign} step ${step} seat ${seat}`,
            ).toBe(false);
          const mates = seatsOf(donor.battles.get(step)!).filter(
            (seat) => seat === STORY[who].mate,
          );
          if (sign !== 'br-another')
            expect(
              seatsOf(battle).filter((seat) => seat === partner),
              `${who} ${sign} step ${step}`,
            ).toHaveLength(mates.length);
        }
        // None of the route fighter's own endings plays; the staff roll does.
        for (const demo of own.demos.values())
          expect(skipDemos).not.toContain(demo);
        expect([...own.demos.values()]).toContain(25);
      }
    },
  );

  it.each(PAIR)(
    '%s: the story ends on DoraEmon’s secret battle, after his demos 91 and 92, in Easy and Hard',
    (who) => {
      for (const sign of ['story-easy', 'story-hard'] as const) {
        const own = walkSign(who, sign);
        const [last] = steps(own.battles).slice(-1);
        expect(
          seatsOf(own.battles.get(last)!).map((seat) => ROSTER[seat]),
        ).toEqual(['dora']);
        expect([...own.demos.values()]).toEqual(
          expect.arrayContaining([91, 92]),
        );
      }
    },
  );

  it('plays TOPPA’s route through the shared demo 17, and neither fighter’s through an ending of the route fighter’s own', () => {
    const played = new Set(
      SIGNS.flatMap((sign) => [...walkSign('toppa', sign).demos.values()]),
    );
    expect(played.has(17)).toBe(true);
    for (const demo of [...STORY.shuwa.skipDemos, ...STORY.toppa.skipDemos])
      expect(played.has(demo)).toBe(false);
  });

  it.each(PAIR)(
    '%s: builds a Match for every battle on its routes, with the fighters the battle names',
    (who) => {
      const built = new Set<Battle>();
      for (const sign of SIGNS) {
        for (const battle of walkSign(who, sign).battles.values()) {
          if (built.has(battle)) continue;
          built.add(battle);
          const match = Match.story(
            who,
            battle,
            0,
            undefined,
            undefined,
            sign.startsWith('br-'),
          );
          expect(match.fighters.map((f) => f.who)).toEqual([
            who,
            ...seatsOf(battle).map((seat) => ROSTER[seat]),
          ]);
        }
      }
      expect(built.size).toBeGreaterThan(20);
    },
  );

  it.each(PAIR)(
    '%s: B.R. LONG and CHAOS run their one battle to the end step',
    (who) => {
      for (const route of ['br-long', 'br-chaos'] as const) {
        const run = walkGenerated(who, route, 7);
        expect([...run.demos.values()], `${who} ${route}`).toHaveLength(1);
        expect(run.battles.size, `${who} ${route}`).toBe(1);
        expect(run.completed, `${who} ${route}`).toBeGreaterThan(0);
        expect(run.aborted, `${who} ${route}`).toBe(0);
      }
    },
  );
});

describe('the pair’s partner on B.R. routes', () => {
  // A running match of `battle` for the 1P `who` on a B.R. route, past the
  // FIGHT lettering, every CPU still: the late entrant is the slot that
  // watches the 1P below its mark. `at` is the seat the entrant takes
  // among the fighters (the 1P first).
  const late = (who: Pair, battle: Battle) => {
    const match = Match.story(who, battle, 0, undefined, undefined, true);
    for (const [i, vm] of match.cpus.entries())
      if (i) {
        vm!.input = () => ({});
        vm!.guards = () => false;
      }
    while (match.roundTicks <= match.fightTick) match.step();
    const slots = battle.slots.flatMap((slot, i) =>
      delayed(slot) ? [i + 1] : [],
    );
    return { match, slots, one: match.fighters[0] };
  };
  const mark = desperationOf;

  const stages = (who: Pair) => {
    const { stage1, stage2, stage3 } = brAnotherStages(who);
    return { stage1, stage2, stage3 };
  };

  it.each(PAIR)(
    '%s: seats the other of the pair as the delayed ally of each ANOTHER stage and of LONG, and Z-MEGA on stage in LONG',
    (who) => {
      const partner = ROSTER.indexOf(OTHER[who]);
      for (const [name, battle] of Object.entries(stages(who))) {
        const lates = battle.slots.filter(delayed);
        expect(
          lates.map((slot) => slot.player),
          name,
        ).toEqual([partner]);
        expect(lates[0].below, name).toBe(mark(who));
      }
      const long = brLongBattle(who);
      expect(brLongPartner(who)).toBe('zmega');
      const lates = long.slots.filter(delayed);
      expect(lates.map((slot) => slot.player)).toEqual([partner]);
      expect(lates[0].below).toBe(mark(who));
      // Z-MEGA stands on stage from the first tick: the ally flag, no entry.
      const zmega = long.slots.filter(
        (slot) => slot?.player === ROSTER.indexOf('zmega'),
      );
      expect(zmega).toHaveLength(1);
      expect(zmega[0]!.flags & 0x200).toBeTruthy();
      expect((zmega[0]!.flags >> 1) & 3).toBe(0);
      const chaos = brChaosBattle(who, 7);
      expect(chaos.slots.filter(delayed).map((slot) => slot.player)).toEqual([
        partner,
      ]);
    },
  );

  const battles = (who: Pair) =>
    [
      ...Object.entries(stages(who)),
      ['LONG', brLongBattle(who)],
      ['CHAOS', brChaosBattle(who, 7)],
      // ANOTHER's own source steps, which carry the scaled mark.
      ['step 63', raw(who)[63] as Battle],
      ['step 65', raw(who)[65] as Battle],
    ] as const;

  it.each(PAIR)(
    '%s: the other of the pair joins a running match once the 1P falls below the desperation mark, and then fights',
    (who) => {
      for (const [name, battle] of battles(who)) {
        const { match, slots, one } = late(who, battle);
        expect(slots, `${who} ${name}`).toHaveLength(1);
        const ally = match.fighters[slots[0]];
        expect(ally.who, `${who} ${name}`).toBe(OTHER[who]);
        expect(ally.present, `${who} ${name} before`).toBe(false);
        // At the mark it has not entered; one point below, it has.
        one.hp = mark(who);
        for (let t = 0; t < 5; t++) match.step();
        expect(ally.present, `${who} ${name} at the mark`).toBe(false);
        one.hp = mark(who) - 1;
        match.step();
        expect(ally.present, `${who} ${name} below the mark`).toBe(true);
        // On the 1P's side, driven by the CPU, and playing: not stuck in
        // its entrance.
        const vm = match.cpus[slots[0]]!;
        const real = vm.input.bind(vm);
        let thinks = 0;
        vm.input = (self, opponent) => (thinks++, real(self, opponent));
        const seen = new Set<unknown>();
        for (let t = 0; t < 900; t++) {
          one.hp = mark(who) - 1;
          match.step();
          seen.add(ally.action === 'script' ? ally.branch : ally.action);
        }
        expect(ally.present, `${who} ${name}`).toBe(true);
        expect(ally.hp, `${who} ${name}`).toBeGreaterThan(0);
        expect(thinks, `${who} ${name}`).toBeGreaterThan(0);
        expect(seen.size, `${who} ${name}`).toBeGreaterThan(2);
        expect(
          battle.slots[slots[0] - 1]!.flags & 0x200,
          `${who} ${name}`,
        ).toBeTruthy();
      }
    },
    60_000,
  );
});

describe('the pair as enemies', () => {
  it('adds [42, 43] to the shared pool only: the stage pools stay the 34 fighters’', () => {
    expect(BR_PAIR_POOL).toHaveLength(17);
    expect(BR_PAIR_POOL.at(-1)).toEqual(SEATS);
    expect(BR_PAIR_POOL.slice(0, -1)).toEqual([
      ...STAGE_ONE_POOL,
      ...STAGE_TWO_PAIRS,
    ]);
    for (const pair of [...STAGE_ONE_POOL, ...STAGE_TWO_PAIRS])
      for (const seat of SEATS) expect(pair).not.toContain(seat);
  });

  it('seats them as a pair in B.R. CHAOS for the 34 fighters: 46 fighters, 44 of them enemies', () => {
    for (const who of ['ryuko', 'kiki', 'sww', 'yinan'] as const) {
      for (const seed of [0, 1, 7, 12345]) {
        const battle = brChaosBattle(who, seed);
        const players = battle.slots.flatMap((slot) =>
          slot ? [slot.player] : [],
        );
        const lane = players.slice(0, battle.chaos!.pairCount);
        const at = lane.indexOf(SEATS[0]);
        expect(at % 2, `${who} ${seed}`).toBe(0);
        expect(lane[at + 1], `${who} ${seed}`).toBe(SEATS[1]);
        expect(lane).toHaveLength(32);
        expect(players.length + 1, `${who} ${seed}`).toBe(46);
        // The Match seats every one of them.
        const match = Match.story(
          who,
          battle,
          seed,
          undefined,
          undefined,
          true,
        );
        expect(match.fighters).toHaveLength(46);
        expect(match.fighters.map((f) => f.who)).toEqual(
          expect.arrayContaining(['shuwa', 'toppa']),
        );
      }
    }
  });

  it('leaves their own pair out of their own CHAOS, with the partner as the delayed ally: 46 fighters', () => {
    for (const who of PAIR) {
      const battle = brChaosBattle(who, 7);
      const match = Match.story(who, battle, 7, undefined, undefined, true);
      expect(match.fighters).toHaveLength(46);
      expect(
        battle.slots.flatMap((slot) => (slot ? [slot.player] : [])),
      ).toEqual(expect.not.arrayContaining([ROSTER.indexOf(who)]));
      expect(match.fighters.filter((f) => f.who === OTHER[who])).toHaveLength(
        1,
      );
      expect(match.fighters.filter((f) => f.who === who)).toHaveLength(1);
    }
  });

  it('seats them among the bosses’ B.R. LONG pairs: 35 fighters, 34 enemies, as one pair', () => {
    for (const boss of BOSSES) {
      for (const seed of [0, 3, 7]) {
        const battle = brLongBattle(boss, seed);
        const players = battle.slots.flatMap((slot) =>
          slot ? [slot.player] : [],
        );
        expect(players.length, `${boss} ${seed}`).toBe(34);
        const at = players.indexOf(SEATS[0]);
        expect(at % 2, `${boss} ${seed}`).toBe(0);
        expect(players[at + 1], `${boss} ${seed}`).toBe(SEATS[1]);
      }
    }
  });

  it('seats them nowhere else: the 34 fighters’ rows, stories and the bosses’ ANOTHER are as they were', () => {
    const regular = (Object.keys(CHARACTERS) as Who[]).filter(
      (who) => opensOnModeSelect(who) && !PAIR.includes(who as Pair),
    );
    expect(regular).toHaveLength(34);
    for (const who of regular) {
      for (const step of raw(who))
        if (step.type === 1)
          for (const seat of SEATS)
            expect(seatsOf(step), who).not.toContain(seat);
      for (const battle of [
        ...Object.values(brAnotherStages(who)),
        brLongBattle(who),
      ])
        for (const seat of SEATS)
          expect(seatsOf(battle), who).not.toContain(seat);
      for (const row of [BR_ANOTHER_LINEUPS[who], BR_LONG_LINEUPS[who]])
        expect(JSON.stringify(row), who).not.toMatch(/shuwa|toppa/);
    }
    for (const boss of BOSSES)
      for (const battle of Object.values(bossBrAnotherStages(boss)))
        for (const seat of SEATS)
          expect(seatsOf(battle), boss).not.toContain(seat);
  });
});

describe('the pair’s own B.R. rows (owner, HPA-1072)', () => {
  it('pins SHUWA’s ANOTHER and LONG rows, leader first', () => {
    expect(BR_ANOTHER_LINEUPS.shuwa).toEqual({
      stage1: [
        ['sou', 'alex'],
        ['rear', 'remu'],
        ['yo', 'sin'],
      ],
      stage2: [
        ['sww', 'gigi'],
        ['masa', 'times'],
        ['ziro', 'ogi'],
      ],
      stage3: ['zenka', 'dora', 'alpha', 'shinz'],
    });
    expect(BR_LONG_LINEUPS.shuwa).toEqual([
      ['erus', 'hiso'],
      ['sakuya', 'dido'],
      ['giant', 'suneo'],
      ['times', 'masa'],
      ['feng', 'sean'],
      ['aya', 'yinan'],
    ]);
  });

  it('pins TOPPA’s ANOTHER and LONG rows, leader first', () => {
    expect(BR_ANOTHER_LINEUPS.toppa).toEqual({
      stage1: [
        ['zoma', 'ryuko'],
        ['amiro', 'anmc'],
        ['erus', 'hiso'],
      ],
      stage2: [
        ['masa', 'times'],
        ['sww', 'gigi'],
        ['yinan', 'aya'],
      ],
      stage3: ['dora', 'alpha', 'shinz', 'zenka'],
    });
    expect(BR_LONG_LINEUPS.toppa).toEqual([
      ['kiki', 'chung'],
      ['lizard', 'kay'],
      ['masa', 'times'],
      ['ryuko', 'zoma'],
      ['kate', 'gon'],
      ['alex', 'sou'],
    ]);
  });
});
