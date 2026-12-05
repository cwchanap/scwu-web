import {
  isAchievementId,
  type AchievementFact,
  type AchievementUnlock,
} from '../achievements/rules';

export interface ProfileUser {
  name: string;
  avatarUrl: string | null;
  createdAt: string;
  unlocks: AchievementUnlock[];
}

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

const browserFetch: FetchLike = (input, init) => fetch(input, init);

// A stalled connection would otherwise leave the profile on
// "Checking sign-in…" or an auth action pending forever.
const REQUEST_TIMEOUT_MS = 10_000;

const isValidDate = (value: string): boolean =>
  value.length > 0 && !Number.isNaN(Date.parse(value));

// SQLite's default timestamp shape ('YYYY-MM-DD HH:MM:SS') is UTC, but
// Date parses the space-separated form as local time; make the zone explicit.
const normalizeCreatedAt = (value: string): string =>
  value.replace(
    /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}(?:\.\d+)?)$/,
    '$1T$2Z',
  );

export interface MeResult {
  ok: boolean;
  user: ProfileUser | null;
}

// Shared by /api/me and the POST result. A newer badge id is skipped so an
// older bundle keeps its session; a malformed record still fails the list.
const parseUnlocks = (value: unknown): AchievementUnlock[] | null => {
  if (!Array.isArray(value)) return null;
  const unlocks: AchievementUnlock[] = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) return null;
    const { id, unlockedAt } = entry as Record<string, unknown>;
    if (typeof id !== 'string' || typeof unlockedAt !== 'string') return null;
    if (!isAchievementId(id)) continue;
    const at = normalizeCreatedAt(unlockedAt);
    if (!isValidDate(at)) return null;
    unlocks.push({ id, unlockedAt: at });
  }
  return unlocks;
};

const parseMe = (body: unknown): MeResult => {
  if (typeof body !== 'object' || body === null)
    return { ok: false, user: null };
  const { user } = body as { user?: unknown };
  if (user === null) return { ok: true, user: null };
  if (typeof user !== 'object') return { ok: false, user: null };
  const {
    name,
    avatarUrl,
    createdAt,
    unlocks: unlockRecords,
  } = user as Record<string, unknown>;
  if (typeof name !== 'string' || typeof createdAt !== 'string')
    return { ok: false, user: null };
  const at = normalizeCreatedAt(createdAt);
  if (!isValidDate(at)) return { ok: false, user: null };
  if (avatarUrl !== null && typeof avatarUrl !== 'string')
    return { ok: false, user: null };
  const unlocks = parseUnlocks(unlockRecords);
  if (!unlocks) return { ok: false, user: null };
  return { ok: true, user: { name, avatarUrl, createdAt: at, unlocks } };
};

const request = async (
  path: string,
  init: RequestInit,
  fetchImpl: FetchLike,
): Promise<MeResult> => {
  try {
    const response = await fetchImpl(path, {
      credentials: 'same-origin',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ...init,
    });
    if (!response.ok) return { ok: false, user: null };
    return parseMe(await response.json());
  } catch {
    return { ok: false, user: null };
  }
};

export const readMe = (
  fetchImpl: FetchLike = browserFetch,
): Promise<MeResult> => request('/api/me', { cache: 'no-store' }, fetchImpl);

export const signInGoogle = async (
  credential: string,
  fetchImpl: FetchLike = browserFetch,
): Promise<ProfileUser | null> => {
  const result = await request(
    '/api/auth/google',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ credential }),
    },
    fetchImpl,
  );
  return result.ok ? result.user : null;
};

export const signOut = async (
  fetchImpl: FetchLike = browserFetch,
): Promise<boolean> => {
  try {
    const response = await fetchImpl('/api/auth/signout', {
      method: 'POST',
      credentials: 'same-origin',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
};

// A fact batch is fire-and-forget: a 401 after expiry, a network failure or
// a malformed answer simply yields no toast. The cookie owns the account.
export const submitAchievements = async (
  events: readonly AchievementFact[],
  fetchImpl: FetchLike = browserFetch,
): Promise<AchievementUnlock[]> => {
  try {
    const response = await fetchImpl('/api/achievements', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ events }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return [];
    const body: unknown = await response.json();
    if (typeof body !== 'object' || body === null) return [];
    return (
      parseUnlocks((body as { newlyUnlocked?: unknown }).newlyUnlocked) ?? []
    );
  } catch {
    return [];
  }
};
