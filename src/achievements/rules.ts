// HPA-771: the pure achievement catalog and evaluator shared by the Worker,
// the game and the profile. ROSTER is the only fighter source; story.ts is
// imported for its Route type only, so no game runtime reaches this module.
import type { Route } from '../game/story';
import { ROSTER } from '../instructions/fighters';

// Boss B.R. ANOTHER normalizes to br-another; B.R. LONG and an ordinary
// unlabelled story (null) earn battle/round rewards but no route.
export type AchievementRoute = Exclude<Route, 'boss-br' | 'br-long'>;

export type FighterId = (typeof ROSTER)[number]['id'];

export type AchievementId =
  | 'first-win'
  | 'cpu-win'
  | 'team-win'
  | 'perfect'
  | 'story-easy'
  | 'story-hard'
  | 'br-zero'
  | 'br-another'
  | 'dora-down'
  | 'br-chaos'
  | 'roster-10'
  | 'all-routes';

export interface Achievement {
  id: AchievementId;
  label: string;
  // One short earning condition per badge, shown on the Profile page.
  criterion: string;
}

const LABELS: Record<AchievementId, string> = {
  'first-win': 'First Blood',
  'cpu-win': 'CPU Slayer',
  'team-win': 'Team Player',
  perfect: 'Perfect',
  'story-easy': 'Story Clear',
  'story-hard': 'Hard Road',
  'br-zero': 'Zero Hour',
  'br-another': 'Another Way',
  'dora-down': 'Pocket Emptied',
  'br-chaos': 'Last One Standing',
  'roster-10': 'Regular',
  'all-routes': 'Completionist',
};

const CRITERIA: Record<AchievementId, string> = {
  'first-win': 'Win a non-practice VS/TEAM VS match or story battle',
  'cpu-win': 'Win a non-team Vs. CPU match',
  'team-win': 'Win a whole TEAM VS match',
  perfect: 'Win a round without taking damage',
  'story-easy': 'Clear STORY on Easy',
  'story-hard': 'Clear STORY on Hard',
  'br-zero': 'Clear B.R. ZERO',
  'br-another': 'Clear B.R. ANOTHER',
  'dora-down': 'Defeat DoraEmon in a won ANOTHER battle',
  'br-chaos': 'Clear B.R. CHAOS',
  'roster-10': 'Clear a qualifying route with ten distinct fighters',
  'all-routes': 'Clear all five routes with one fighter',
};

export const ACHIEVEMENTS: readonly Achievement[] = (
  Object.keys(LABELS) as AchievementId[]
).map((id) => ({ id, label: LABELS[id], criterion: CRITERIA[id] }));

export const isAchievementId = (value: unknown): value is AchievementId =>
  typeof value === 'string' && Object.hasOwn(LABELS, value);

// public/achievements/<id>.png, joined to the Vite public base by the client.
export const badgeFile = (id: AchievementId) => `${id}.png`;
export const LOCKED_BADGE = 'locked.png';

// One exhaustive runtime set backs route validation, canonicalization and the
// Completionist count.
const ROUTE_ACHIEVEMENT: Record<AchievementRoute, AchievementId> = {
  'story-easy': 'story-easy',
  'story-hard': 'story-hard',
  'br-zero': 'br-zero',
  'br-another': 'br-another',
  'br-chaos': 'br-chaos',
};

export const ACHIEVEMENT_ROUTES = Object.keys(
  ROUTE_ACHIEVEMENT,
) as readonly AchievementRoute[];

export const ROSTER_CLEAR_GOAL = 10;

export const isAchievementRoute = (value: unknown): value is AchievementRoute =>
  typeof value === 'string' && Object.hasOwn(ROUTE_ACHIEVEMENT, value);

export const canonicalRoute = (
  route: Route | null,
): AchievementRoute | null => {
  if (route === 'boss-br') return 'br-another';
  return route !== null && isAchievementRoute(route) ? route : null;
};

const FIGHTERS: ReadonlySet<string> = new Set(ROSTER.map(({ id }) => id));

export const isFighter = (value: unknown): value is FighterId =>
  typeof value === 'string' && FIGHTERS.has(value);

const isRoute = (value: unknown): value is Route =>
  isAchievementRoute(value) || value === 'boss-br' || value === 'br-long';

// Only qualifying 1P outcomes: practice, losses and endless runs emit none.
export type AchievementFact =
  | { type: 'round-won'; perfect: boolean }
  | { type: 'match-won'; mode: 'cpu' | 'team' }
  | { type: 'battle-won' }
  | { type: 'enemy-defeated'; who: FighterId; route: 'br-another' }
  | { type: 'route-finished'; who: FighterId; route: Route | null };

export interface RouteClear {
  fighter: FighterId;
  route: AchievementRoute;
}

export interface AchievementUnlock {
  id: AchievementId;
  unlockedAt: string;
}

// The wire body's fact parser; null rejects the whole batch.
export function parseFact(value: unknown): AchievementFact | null {
  if (typeof value !== 'object' || value === null) return null;
  const fact = value as Record<string, unknown>;
  switch (fact.type) {
    case 'round-won':
      return typeof fact.perfect === 'boolean'
        ? { type: 'round-won', perfect: fact.perfect }
        : null;
    case 'match-won':
      return fact.mode === 'cpu' || fact.mode === 'team'
        ? { type: 'match-won', mode: fact.mode }
        : null;
    case 'battle-won':
      return { type: 'battle-won' };
    case 'enemy-defeated':
      return isFighter(fact.who) && fact.route === 'br-another'
        ? { type: 'enemy-defeated', who: fact.who, route: 'br-another' }
        : null;
    case 'route-finished':
      if (!isFighter(fact.who)) return null;
      if (fact.route === null)
        return { type: 'route-finished', who: fact.who, route: null };
      return isRoute(fact.route)
        ? { type: 'route-finished', who: fact.who, route: fact.route }
        : null;
    default:
      return null;
  }
}

// Every achievement this fact batch earns, including the aggregates the
// stored clears already satisfy, in catalog order. Persisted unlocks filter
// repeats with ON CONFLICT DO NOTHING, so candidates never needs them.
export function candidates(
  facts: readonly AchievementFact[],
  clears: readonly RouteClear[],
): AchievementId[] {
  const earned = new Set<AchievementId>();
  const routes = new Map<FighterId, Set<AchievementRoute>>();
  const addClear = (fighter: FighterId, route: AchievementRoute | null) => {
    if (!route) return;
    const distinct = routes.get(fighter) ?? new Set<AchievementRoute>();
    distinct.add(route);
    routes.set(fighter, distinct);
  };
  for (const { fighter, route } of clears)
    addClear(fighter, canonicalRoute(route));

  for (const fact of facts) {
    switch (fact.type) {
      case 'round-won':
        if (fact.perfect) earned.add('perfect');
        break;
      case 'match-won':
        earned.add('first-win');
        earned.add(fact.mode === 'cpu' ? 'cpu-win' : 'team-win');
        break;
      case 'battle-won':
        earned.add('first-win');
        break;
      case 'enemy-defeated':
        if (fact.who === 'dora' && fact.route === 'br-another')
          earned.add('dora-down');
        break;
      case 'route-finished': {
        const route = canonicalRoute(fact.route);
        if (route) {
          earned.add(ROUTE_ACHIEVEMENT[route]);
          addClear(fact.who, route);
        }
        break;
      }
    }
  }

  if (routes.size >= ROSTER_CLEAR_GOAL) earned.add('roster-10');
  if (
    [...routes.values()].some((set) => set.size === ACHIEVEMENT_ROUTES.length)
  )
    earned.add('all-routes');

  return ACHIEVEMENTS.filter(({ id }) => earned.has(id)).map(({ id }) => id);
}
