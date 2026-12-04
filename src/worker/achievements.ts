// HPA-771: achievement persistence for the Worker. HTTP guards stay in
// auth.ts; this module owns the SQL and the bounded event-body validation.
import {
  candidates,
  canonicalRoute,
  isAchievementId,
  isAchievementRoute,
  isFighter,
  parseFact,
} from '../achievements/rules';
import type {
  AchievementFact,
  AchievementUnlock,
  RouteClear,
} from '../achievements/rules';
import type { D1Database } from './auth';

// One batch arrives per game tick, but the 16 KiB body cap alone still fits
// hundreds of tiny facts, so the array gets its own bound. D1 Free allows 50
// queries per invocation: 1 user lookup + 32 clear inserts + 1 clear read +
// at most 12 unlock inserts stays under it (worst case 46).
const MAX_EVENTS = 32;

// Migration 0002 unapplied: D1 answers the first read with "no such table".
// The read boundary below raises the operator action; handle() maps it to a
// 500. Writes keep D1's raw failure on the generic 500 path — only a read
// proves the deployed database is missing its schema.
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
const INSERT_UNLOCK_SQL =
  'INSERT INTO achievement_unlocks (user_sub, achievement_id) VALUES (?, ?) ' +
  'ON CONFLICT (user_sub, achievement_id) DO NOTHING ' +
  'RETURNING achievement_id, unlocked_at';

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
  for (const fact of facts) {
    if (fact.type !== 'route-finished') continue;
    const route = canonicalRoute(fact.route);
    if (route) {
      await db.prepare(INSERT_CLEAR_SQL).bind(sub, fact.who, route).run();
    }
  }

  // Read after the inserts: repeated facts and aggregates are evaluated
  // against every clear the account has, not just this batch.
  const clears = await routeClearsOf(db, sub);
  const newlyUnlocked: AchievementUnlock[] = [];
  for (const id of candidates(facts, clears)) {
    const { results } = await db
      .prepare(INSERT_UNLOCK_SQL)
      .bind(sub, id)
      .all<UnlockRow>();
    // Only the row this request inserted, so concurrent batches each return
    // an unlock to one response and the stored timestamp never changes.
    for (const { unlocked_at } of results) {
      newlyUnlocked.push({ id, unlockedAt: unlocked_at });
    }
  }
  return newlyUnlocked;
}
