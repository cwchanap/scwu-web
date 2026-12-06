// HPA-771: achievement persistence for the Worker. HTTP guards stay in
// auth.ts; this module owns the SQL and the bounded event-body validation.
import {
  ACHIEVEMENT_ROUTES,
  candidates,
  canonicalRoute,
  isAchievementId,
  isAchievementRoute,
  isFighter,
  parseFact,
  ROSTER_CLEAR_GOAL,
} from '../achievements/rules';
import type {
  AchievementFact,
  AchievementUnlock,
  RouteClear,
} from '../achievements/rules';
import type { D1Database, D1PreparedStatement } from './auth';

// One batch arrives per game tick, but the 16 KiB body cap alone still fits
// hundreds of tiny facts, so the array gets its own bound. D1 Free allows 50
// queries per invocation: 1 user lookup + 32 clear inserts + at most 12
// unlock inserts stays under it (worst case 45).
const MAX_EVENTS = 32;

// Migration 0002 unapplied: D1 answers the first read with "no such table".
// The read boundary below raises the operator action; handle() maps it to a
// 500. Writes keep D1's raw failure on the generic 500 path, with the same
// operator hint logged where the batch fails.
export const MISSING_ACHIEVEMENTS_MIGRATION =
  'achievements storage is not migrated: apply migrations/0002_achievements.sql ' +
  '(bunx wrangler d1 migrations apply DB --remote), verify, then redeploy';

const isMissingAchievementsTable = (error: unknown): boolean =>
  /no such table: achievement_/.test(String(error));

export class MissingAchievementsMigration extends Error {
  constructor(options?: ErrorOptions) {
    super(MISSING_ACHIEVEMENTS_MIGRATION, options);
    this.name = 'MissingAchievementsMigration';
  }
}

// Every achievements read goes through here, so an absent table becomes the
// explicit migration error at this boundary and nowhere else.
async function readAchievements<T>(
  db: D1Database,
  query: string,
  sub: string,
): Promise<T[]> {
  try {
    const { results } = await db.prepare(query).bind(sub).all<T>();
    return results;
  } catch (error) {
    if (isMissingAchievementsTable(error)) {
      throw new MissingAchievementsMigration({ cause: error });
    }
    throw error;
  }
}

interface UnlockRow {
  achievement_id: string;
  unlocked_at: string;
}

interface ClearRow {
  fighter: string;
  route: string;
}

const SELECT_UNLOCKS_SQL =
  'SELECT achievement_id, unlocked_at FROM achievement_unlocks ' +
  'WHERE user_sub = ? ORDER BY unlocked_at, achievement_id';
const SELECT_CLEARS_SQL =
  'SELECT fighter, route FROM achievement_route_clears WHERE user_sub = ?';

const INSERT_CLEAR_SQL =
  'INSERT INTO achievement_route_clears (user_sub, fighter, route) VALUES (?, ?, ?) ' +
  'ON CONFLICT (user_sub, fighter, route) DO NOTHING';
const UNLOCK_WRITE_SQL =
  'ON CONFLICT (user_sub, achievement_id) DO NOTHING ' +
  'RETURNING achievement_id, unlocked_at';
const INSERT_UNLOCK_SQL =
  'INSERT INTO achievement_unlocks (user_sub, achievement_id) VALUES (?, ?) ' +
  UNLOCK_WRITE_SQL;
// The aggregate INSERTs run after the batch's clear inserts and read the
// clear table inside the same transaction, preserving the recompute behavior
// without a separate read that a failed write could strand.
const INSERT_ROSTER_UNLOCK_SQL =
  'INSERT INTO achievement_unlocks (user_sub, achievement_id) ' +
  "SELECT ?, 'roster-10' " +
  'WHERE (SELECT COUNT(DISTINCT fighter) FROM achievement_route_clears ' +
  'WHERE user_sub = ?) >= ? ' +
  UNLOCK_WRITE_SQL;
const INSERT_ALL_ROUTES_UNLOCK_SQL =
  'INSERT INTO achievement_unlocks (user_sub, achievement_id) ' +
  "SELECT ?, 'all-routes' " +
  'WHERE EXISTS (SELECT 1 FROM achievement_route_clears ' +
  'WHERE user_sub = ? GROUP BY fighter HAVING COUNT(DISTINCT route) >= ?) ' +
  UNLOCK_WRITE_SQL;

// A batch is valid only when every fact is; one bad event rejects it whole.
export function parseEvents(body: unknown): AchievementFact[] | null {
  if (typeof body !== 'object' || body === null) return null;
  const { events } = body as { events?: unknown };
  if (!Array.isArray(events) || events.length > MAX_EVENTS) return null;
  const facts: AchievementFact[] = [];
  for (const event of events) {
    const fact = parseFact(event);
    if (!fact) return null;
    facts.push(fact);
  }
  return facts;
}

// Rows only ever come from the validated writes above; the id checks keep a
// hand-edited row from breaking every profile read.
export async function unlocksOf(
  db: D1Database,
  sub: string,
): Promise<AchievementUnlock[]> {
  const results = await readAchievements<UnlockRow>(
    db,
    SELECT_UNLOCKS_SQL,
    sub,
  );
  return results.flatMap(({ achievement_id, unlocked_at }) =>
    isAchievementId(achievement_id)
      ? [{ id: achievement_id, unlockedAt: unlocked_at }]
      : [],
  );
}

async function routeClearsOf(
  db: D1Database,
  sub: string,
): Promise<RouteClear[]> {
  const results = await readAchievements<ClearRow>(db, SELECT_CLEARS_SQL, sub);
  return results.flatMap(({ fighter, route }) =>
    isFighter(fighter) && isAchievementRoute(route) ? [{ fighter, route }] : [],
  );
}

export const progressOf = async (
  db: D1Database,
  sub: string,
): Promise<{ unlocks: AchievementUnlock[]; routeClears: RouteClear[] }> => ({
  unlocks: await unlocksOf(db, sub),
  routeClears: await routeClearsOf(db, sub),
});

export async function recordFacts(
  db: D1Database,
  sub: string,
  facts: readonly AchievementFact[],
): Promise<AchievementUnlock[]> {
  const insertClear = db.prepare(INSERT_CLEAR_SQL);
  const insertUnlock = db.prepare(INSERT_UNLOCK_SQL);
  const statements: D1PreparedStatement[] = [];
  for (const fact of facts) {
    if (fact.type !== 'route-finished') continue;
    const route = canonicalRoute(fact.route);
    if (route) statements.push(insertClear.bind(sub, fact.who, route));
  }

  // Facts earn their own badges without a read. The two clear aggregates are
  // INSERT SELECTs in the same atomic batch, so a failed batch commits neither
  // a clear nor the unlocks derived from it.
  const firstUnlock = statements.length;
  for (const id of candidates(facts, [])) {
    if (id !== 'roster-10' && id !== 'all-routes') {
      statements.push(insertUnlock.bind(sub, id));
    }
  }
  if (firstUnlock > 0) {
    statements.push(
      db.prepare(INSERT_ROSTER_UNLOCK_SQL).bind(sub, sub, ROSTER_CLEAR_GOAL),
      db
        .prepare(INSERT_ALL_ROUTES_UNLOCK_SQL)
        .bind(sub, sub, ACHIEVEMENT_ROUTES.length),
    );
  }
  if (statements.length === 0) return [];

  let batch: { results: UnlockRow[] }[];
  try {
    batch = await db.batch<UnlockRow>(statements);
  } catch (error) {
    if (isMissingAchievementsTable(error)) {
      console.error(
        'Achievements migration missing:',
        MISSING_ACHIEVEMENTS_MIGRATION,
        error,
      );
    }
    throw error;
  }
  return batch
    .slice(firstUnlock)
    .flatMap(({ results }) =>
      results.flatMap(({ achievement_id, unlocked_at }) =>
        isAchievementId(achievement_id)
          ? [{ id: achievement_id, unlockedAt: unlocked_at }]
          : [],
      ),
    );
}
