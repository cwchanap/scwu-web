import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { ROSTER } from '../instructions/fighters';
import {
  ACHIEVEMENT_IDS,
  ACHIEVEMENT_ROUTES,
  LOCKED_BADGE,
  badgeFile,
  candidates,
  canonicalRoute,
  isAchievementId,
  isAchievementRoute,
  parseFact,
} from './rules';
import type {
  AchievementFact,
  AchievementId,
  AchievementRoute,
  FighterId,
  RouteClear,
} from './rules';

const FIGHTERS: FighterId[] = ROSTER.map(({ id }) => id);
const clear = (fighter: FighterId, route: AchievementRoute): RouteClear => ({
  fighter,
  route,
});
const clearsFor = (fighters: readonly FighterId[], route: AchievementRoute) =>
  fighters.map((fighter) => clear(fighter, route));

const CATALOG: readonly (readonly [AchievementId, string, string])[] = [
  [
    'first-win',
    'First Blood',
    'Win a non-practice VS/TEAM VS match or story battle',
  ],
  ['cpu-win', 'CPU Slayer', 'Win a non-team Vs. CPU match'],
  ['team-win', 'Team Player', 'Win a whole TEAM VS match'],
  ['perfect', 'Perfect', 'Win a round without taking damage'],
  ['story-easy', 'Story Clear', 'Clear STORY on Easy'],
  ['story-hard', 'Hard Road', 'Clear STORY on Hard'],
  ['br-zero', 'Zero Hour', 'Clear B.R. ZERO'],
  ['br-another', 'Another Way', 'Clear B.R. ANOTHER'],
  ['dora-down', 'Pocket Emptied', 'Defeat DoraEmon in a won ANOTHER battle'],
  ['br-chaos', 'Last One Standing', 'Clear B.R. CHAOS'],
  [
    'roster-10',
    'Regular',
    'Clear a qualifying route with ten distinct fighters',
  ],
  ['all-routes', 'Completionist', 'Clear all five routes with one fighter'],
];

describe('achievement catalog', () => {
  it('lists the twelve labels and criteria in spec order', () => {
    expect(ACHIEVEMENT_IDS).toEqual(CATALOG.map(([id]) => id));
    // The English texts are the dictionary's (src/i18n/en.ts).
    expect(
      CATALOG.map(([id]) => [
        id,
        en.achievements[id].name,
        en.achievements[id].criterion,
      ]),
    ).toEqual(CATALOG);
  });

  it('validates ids against the catalog', () => {
    for (const [id] of CATALOG) expect(isAchievementId(id)).toBe(true);
    for (const value of ['', 'FIRST-WIN', 'locked', null, 12, {}])
      expect(isAchievementId(value)).toBe(false);
  });

  it('names each badge after its id, plus the locked badge', () => {
    const dir = new URL('../../public/achievements/', import.meta.url);
    for (const [id] of CATALOG) {
      expect(badgeFile(id)).toBe(`${id}.png`);
      expect(existsSync(new URL(badgeFile(id), dir)), id).toBe(true);
    }
    expect(LOCKED_BADGE).toBe('locked.png');
    expect(existsSync(new URL(LOCKED_BADGE, dir))).toBe(true);
  });
});

describe('routes', () => {
  it('counts exactly the five canonical routes', () => {
    expect(ACHIEVEMENT_ROUTES).toEqual([
      'story-easy',
      'story-hard',
      'br-zero',
      'br-another',
      'br-chaos',
    ]);
    for (const route of ACHIEVEMENT_ROUTES)
      expect(isAchievementRoute(route)).toBe(true);
    for (const value of ['boss-br', 'br-long', '', null, 1])
      expect(isAchievementRoute(value)).toBe(false);
  });

  it('normalizes boss-br to Another and excludes LONG and null', () => {
    expect(canonicalRoute('boss-br')).toBe('br-another');
    expect(canonicalRoute('br-long')).toBeNull();
    expect(canonicalRoute(null)).toBeNull();
    for (const route of ACHIEVEMENT_ROUTES)
      expect(canonicalRoute(route)).toBe(route);
  });
});

describe('fact validation', () => {
  const valid: AchievementFact[] = [
    { type: 'round-won', perfect: true },
    { type: 'round-won', perfect: false },
    { type: 'match-won', mode: 'cpu' },
    { type: 'match-won', mode: 'team' },
    { type: 'battle-won' },
    { type: 'enemy-defeated', who: 'dora', route: 'br-another' },
    { type: 'route-finished', who: 'ryuko', route: 'story-easy' },
    { type: 'route-finished', who: 'dora', route: 'boss-br' },
    { type: 'route-finished', who: 'ryuko', route: 'br-long' },
    { type: 'route-finished', who: 'training', route: null },
  ];

  it('parses every fact of the union', () => {
    for (const fact of valid) expect(parseFact(fact)).toEqual(fact);
  });

  it('accepts exactly the ROSTER as fighter keys', () => {
    for (const { id } of ROSTER) {
      expect(
        parseFact({ type: 'route-finished', who: id, route: 'story-easy' }),
        id,
      ).not.toBeNull();
      expect(
        parseFact({ type: 'enemy-defeated', who: id, route: 'br-another' }),
        id,
      ).not.toBeNull();
    }
    expect(
      parseFact({
        type: 'route-finished',
        who: 'missing',
        route: 'story-easy',
      }),
    ).toBeNull();
    expect(
      parseFact({
        type: 'route-finished',
        who: 'toString',
        route: 'story-easy',
      }),
    ).toBeNull();
  });

  it('rejects malformed facts', () => {
    const invalid = [
      null,
      undefined,
      [],
      {},
      'battle-won',
      { type: 'round-won' },
      { type: 'round-won', perfect: 'yes' },
      { type: 'match-won', mode: 'practice' },
      { type: 'match-won', mode: 'vs' },
      { type: 'enemy-defeated', who: 'dora', route: 'br-chaos' },
      { type: 'enemy-defeated', who: 'missing', route: 'br-another' },
      { type: 'route-finished', who: 'missing', route: 'story-easy' },
      { type: 'route-finished', who: 'ryuko', route: 'another' },
      { type: 'unknown' },
    ];
    for (const value of invalid)
      expect(parseFact(value), JSON.stringify(value)).toBeNull();
  });
});

describe('candidates', () => {
  const table: readonly {
    name: string;
    facts: readonly AchievementFact[];
    clears?: readonly RouteClear[];
    earned: readonly AchievementId[];
  }[] = [
    {
      name: 'first-win from a completed Vs. CPU match',
      facts: [{ type: 'match-won', mode: 'cpu' }],
      earned: ['first-win', 'cpu-win'],
    },
    {
      name: 'first-win from a story battle',
      facts: [{ type: 'battle-won' }],
      earned: ['first-win'],
    },
    {
      name: 'team-win from a TEAM VS win',
      facts: [{ type: 'match-won', mode: 'team' }],
      earned: ['first-win', 'team-win'],
    },
    {
      name: 'perfect from a flawless round',
      facts: [{ type: 'round-won', perfect: true }],
      earned: ['perfect'],
    },
    {
      name: 'story-easy from an Easy ending',
      facts: [{ type: 'route-finished', who: 'ryuko', route: 'story-easy' }],
      earned: ['story-easy'],
    },
    {
      name: 'story-hard from a Hard ending',
      facts: [{ type: 'route-finished', who: 'ryuko', route: 'story-hard' }],
      earned: ['story-hard'],
    },
    {
      name: 'br-zero from a ZERO ending',
      facts: [{ type: 'route-finished', who: 'ryuko', route: 'br-zero' }],
      earned: ['br-zero'],
    },
    {
      name: 'br-another from an ANOTHER ending',
      facts: [{ type: 'route-finished', who: 'ryuko', route: 'br-another' }],
      earned: ['br-another'],
    },
    {
      name: 'dora-down from a defeated native Dora',
      facts: [{ type: 'enemy-defeated', who: 'dora', route: 'br-another' }],
      earned: ['dora-down'],
    },
    {
      name: 'br-chaos from a CHAOS ending',
      facts: [{ type: 'route-finished', who: 'ryuko', route: 'br-chaos' }],
      earned: ['br-chaos'],
    },
    {
      name: 'roster-10 at ten distinct fighters',
      facts: [],
      clears: clearsFor(FIGHTERS.slice(0, 10), 'story-easy'),
      earned: ['roster-10'],
    },
    {
      name: 'all-routes at five routes for one fighter',
      facts: [],
      clears: ACHIEVEMENT_ROUTES.map((route) => clear('ryuko', route)),
      earned: ['all-routes'],
    },
  ];

  it('earns each achievement from its qualifying fact', () => {
    for (const { name, facts, clears = [], earned } of table)
      expect(candidates(facts, clears), name).toEqual(earned);
  });

  it('awards CPU Slayer for Vs. CPU but not TEAM VS', () => {
    expect(candidates([{ type: 'match-won', mode: 'cpu' }], [])).toEqual([
      'first-win',
      'cpu-win',
    ]);
    expect(candidates([{ type: 'match-won', mode: 'team' }], [])).toEqual([
      'first-win',
      'team-win',
    ]);
  });

  it('ignores a round won with damage taken', () => {
    expect(candidates([{ type: 'round-won', perfect: false }], [])).toEqual([]);
  });

  it('awards Dora only for native Dora on Another', () => {
    expect(
      candidates(
        [{ type: 'enemy-defeated', who: 'dora', route: 'br-another' }],
        [],
      ),
    ).toEqual(['dora-down']);
    expect(
      candidates(
        [{ type: 'enemy-defeated', who: 'zoma', route: 'br-another' }],
        [],
      ),
    ).toEqual([]);
    const wrongRoute = {
      type: 'enemy-defeated',
      who: 'dora',
      route: 'br-chaos',
    } as unknown as AchievementFact;
    expect(candidates([wrongRoute], [])).toEqual([]);
  });

  it('counts boss-br as Another for the ending and the clear', () => {
    expect(
      candidates(
        [{ type: 'route-finished', who: 'dora', route: 'boss-br' }],
        [],
      ),
    ).toEqual(['br-another']);
    const four = ACHIEVEMENT_ROUTES.filter(
      (route) => route !== 'br-another',
    ).map((route) => clear('ryuko', route));
    expect(
      candidates(
        [{ type: 'route-finished', who: 'ryuko', route: 'boss-br' }],
        [...four],
      ),
    ).toEqual(['br-another', 'all-routes']);
  });

  it('counts distinct fighters for Regular at ten', () => {
    const nine = clearsFor(FIGHTERS.slice(0, 9), 'story-easy');
    expect(candidates([], nine)).toEqual([]);
    expect(candidates([], [...nine, clear(FIGHTERS[9], 'br-another')])).toEqual(
      ['roster-10'],
    );
    expect(
      candidates(
        [{ type: 'route-finished', who: FIGHTERS[9], route: 'story-easy' }],
        nine,
      ),
    ).toEqual(['story-easy', 'roster-10']);
    expect(candidates([], clearsFor(FIGHTERS.slice(0, 9), 'br-chaos'))).toEqual(
      [],
    );
  });

  it('counts five distinct routes for one fighter for Completionist', () => {
    const four = ACHIEVEMENT_ROUTES.slice(0, 4).map((route) =>
      clear('ryuko', route),
    );
    expect(candidates([], four)).toEqual([]);
    expect(candidates([], [...four, clear('ryuko', 'br-chaos')])).toEqual([
      'all-routes',
    ]);
  });

  it('never mixes routes across fighters for Completionist', () => {
    const spread = ACHIEVEMENT_ROUTES.map((route, i) =>
      clear(FIGHTERS[i], route),
    );
    expect(candidates([], spread)).toEqual([]);
  });

  it('deduplicates repeated facts and clears', () => {
    const cpu: AchievementFact = { type: 'match-won', mode: 'cpu' };
    expect(candidates([cpu, cpu], [])).toEqual(['first-win', 'cpu-win']);
    const ending: AchievementFact = {
      type: 'route-finished',
      who: 'ryuko',
      route: 'br-zero',
    };
    expect(candidates([ending, ending], [])).toEqual(['br-zero']);
    const ten = clearsFor(FIGHTERS.slice(0, 10), 'story-easy');
    expect(candidates([], [...ten, ...ten])).toEqual(['roster-10']);
    // A repeated clear never stands in for the missing fighter or route:
    // nine fighters repeated stay nine, and four routes repeated stay four.
    const nineTwice = clearsFor(FIGHTERS.slice(0, 9), 'story-easy').flatMap(
      (entry) => [entry, entry],
    );
    expect(candidates([], nineTwice)).toEqual([]);
    const fourTwice = ACHIEVEMENT_ROUTES.slice(0, 4).flatMap((route) => [
      clear('ryuko', route),
      clear('ryuko', route),
    ]);
    expect(candidates([], fourTwice)).toEqual([]);
  });

  it('excludes br-long and null endings', () => {
    const four = ACHIEVEMENT_ROUTES.slice(0, 4).map((route) =>
      clear('ryuko', route),
    );
    expect(
      candidates(
        [{ type: 'route-finished', who: 'ryuko', route: 'br-long' }],
        four,
      ),
    ).toEqual([]);
    expect(
      candidates([{ type: 'route-finished', who: 'ryuko', route: null }], four),
    ).toEqual([]);
  });

  it('returns all twelve when every qualifying outcome is present', () => {
    const facts: AchievementFact[] = [
      { type: 'round-won', perfect: true },
      { type: 'match-won', mode: 'cpu' },
      { type: 'match-won', mode: 'team' },
      { type: 'enemy-defeated', who: 'dora', route: 'br-another' },
      ...ACHIEVEMENT_ROUTES.map((route): AchievementFact => ({
        type: 'route-finished',
        who: 'ryuko',
        route,
      })),
    ];
    const clears = clearsFor(
      FIGHTERS.filter((fighter) => fighter !== 'ryuko').slice(0, 10),
      'story-easy',
    );
    expect(candidates(facts, clears)).toEqual([...ACHIEVEMENT_IDS]);
  });
});
