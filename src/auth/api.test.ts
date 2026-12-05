import { describe, expect, it } from 'vitest';
import {
  readMe,
  signInGoogle,
  signOut,
  submitAchievements,
  type FetchLike,
  type ProfileUser,
} from './api';

const USER: ProfileUser = {
  name: 'Ryuko',
  avatarUrl: 'https://example.test/avatar.png',
  createdAt: '2026-11-06T05:53:34Z',
  unlocks: [],
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const stubFetch = (respond: () => Response | Promise<Response>) => {
  const calls: { input: string; init?: RequestInit }[] = [];
  const fetchImpl: FetchLike = async (input, init) => {
    calls.push({ input, init });
    return respond();
  };
  return { calls, fetchImpl };
};

const rejectingFetch =
  (error: Error): FetchLike =>
  () =>
    Promise.reject(error);

describe('readMe', () => {
  it('reports ok with the signed-in user', async () => {
    const { fetchImpl } = stubFetch(() => jsonResponse({ user: USER }));
    expect(await readMe(fetchImpl)).toEqual({ ok: true, user: USER });
  });

  it('reports ok with null for an authoritative signed-out body', async () => {
    const { fetchImpl } = stubFetch(() => jsonResponse({ user: null }));
    expect(await readMe(fetchImpl)).toEqual({ ok: true, user: null });
  });

  it('requests /api/me as a credentialed same-origin GET', async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse({ user: null }));
    await readMe(fetchImpl);
    expect(calls).toHaveLength(1);
    expect(calls[0].input).toBe('/api/me');
    expect(calls[0].init?.method ?? 'GET').toBe('GET');
    expect(calls[0].init?.credentials).toBe('same-origin');
  });

  it('fails on a network error', async () => {
    expect(await readMe(rejectingFetch(new TypeError('fetch failed')))).toEqual(
      { ok: false, user: null },
    );
  });

  it.each([401, 403, 404, 500])(
    'fails on a non-2xx response (%i)',
    async (status) => {
      const { fetchImpl } = stubFetch(() =>
        jsonResponse({ error: 'missing DB' }, status),
      );
      expect(await readMe(fetchImpl)).toEqual({ ok: false, user: null });
    },
  );

  it("fails on Vite's HTML fallback body", async () => {
    const { fetchImpl } = stubFetch(
      () =>
        new Response('<!doctype html><html></html>', {
          headers: { 'content-type': 'text/html' },
        }),
    );
    expect(await readMe(fetchImpl)).toEqual({ ok: false, user: null });
  });

  it.each([
    ['a JSON error body', { error: 'missing DB' }],
    ['a JSON array', []],
    ['a JSON string', '"signed in"'],
    ['a missing user', {}],
    ['a non-object user', { user: 42 }],
    ['a non-string name', { user: { ...USER, name: 7 } }],
    ['a non-string avatarUrl', { user: { ...USER, avatarUrl: 3 } }],
    ['a non-string createdAt', { user: { ...USER, createdAt: null } }],
    ['a non-date createdAt', { user: { ...USER, createdAt: 'not-a-date' } }],
    ['an empty createdAt', { user: { ...USER, createdAt: '' } }],
    [
      'an out-of-range createdAt',
      { user: { ...USER, createdAt: '2026-13-40T99:99:99Z' } },
    ],
    ['missing unlocks', { user: { ...USER, unlocks: undefined } }],
    ['non-array unlocks', { user: { ...USER, unlocks: {} } }],
    [
      'a non-string unlock date',
      { user: { ...USER, unlocks: [{ id: 'first-win', unlockedAt: 7 }] } },
    ],
    [
      'an invalid unlock date',
      { user: { ...USER, unlocks: [{ id: 'first-win', unlockedAt: 'soon' }] } },
    ],
  ])('fails on %s rather than reporting signed out', async (_label, body) => {
    const { fetchImpl } = stubFetch(() => jsonResponse(body));
    expect(await readMe(fetchImpl)).toEqual({ ok: false, user: null });
  });

  it('skips unlock ids this bundle does not know', async () => {
    const user = {
      ...USER,
      unlocks: [
        { id: 'future-badge', unlockedAt: USER.createdAt },
        { id: 'first-win', unlockedAt: USER.createdAt },
      ],
    };
    const { fetchImpl } = stubFetch(() => jsonResponse({ user }));
    expect(await readMe(fetchImpl)).toEqual({
      ok: true,
      user: {
        ...USER,
        unlocks: [{ id: 'first-win', unlockedAt: USER.createdAt }],
      },
    });
  });

  it.each([
    '2026-11-06T05:53:34.123Z',
    '2026-11-06T07:53:34+02:00',
    '2028-02-29T05:53:34Z',
    '2000-02-29T00:00:00Z',
  ])('accepts valid date format %s', async (createdAt) => {
    const user = { ...USER, createdAt };
    const { fetchImpl } = stubFetch(() => jsonResponse({ user }));
    expect(await readMe(fetchImpl)).toEqual({ ok: true, user });
  });

  it.each([
    ['2026-11-06 05:53:34', '2026-11-06T05:53:34Z'],
    ['2026-11-06 05:53:34.123', '2026-11-06T05:53:34.123Z'],
  ])(
    'normalizes SQLite UTC timestamp %s to ISO',
    async (createdAt, expected) => {
      const { fetchImpl } = stubFetch(() =>
        jsonResponse({ user: { ...USER, createdAt } }),
      );
      expect(await readMe(fetchImpl)).toEqual({
        ok: true,
        user: { ...USER, createdAt: expected },
      });
    },
  );

  it('sends an abort signal so a stalled read times out', async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse({ user: null }));
    await readMe(fetchImpl);
    expect(calls[0].init?.signal).toBeInstanceOf(AbortSignal);
    expect(calls[0].init?.signal?.aborted).toBe(false);
  });
});

describe('signInGoogle', () => {
  it('POSTs the credential as JSON to /api/auth/google', async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse({ user: USER }));
    await signInGoogle('id-token', fetchImpl);
    expect(calls).toHaveLength(1);
    const { input, init } = calls[0];
    expect(input).toBe('/api/auth/google');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('same-origin');
    expect((init?.headers as Record<string, string>)['content-type']).toBe(
      'application/json',
    );
    expect(JSON.parse(init?.body as string)).toEqual({
      credential: 'id-token',
    });
  });

  it('returns the signed-in user on success', async () => {
    const { fetchImpl } = stubFetch(() => jsonResponse({ user: USER }));
    expect(await signInGoogle('id-token', fetchImpl)).toEqual(USER);
  });

  it('normalizes SQLite-dated unlocks in the signed-in user', async () => {
    const user = {
      ...USER,
      unlocks: [{ id: 'first-win', unlockedAt: '2026-11-06 05:53:34' }],
    };
    const { fetchImpl } = stubFetch(() => jsonResponse({ user }));
    expect(await signInGoogle('id-token', fetchImpl)).toEqual({
      ...user,
      unlocks: [{ id: 'first-win', unlockedAt: '2026-11-06T05:53:34Z' }],
    });
  });

  it.each([400, 401, 415, 500])(
    'returns null when the exchange fails (%i)',
    async (status) => {
      const { fetchImpl } = stubFetch(() =>
        jsonResponse({ error: 'invalid token' }, status),
      );
      expect(await signInGoogle('id-token', fetchImpl)).toBeNull();
    },
  );

  it('returns null on a network error or non-JSON body', async () => {
    expect(
      await signInGoogle('id-token', rejectingFetch(new Error('down'))),
    ).toBeNull();
    const { fetchImpl } = stubFetch(
      () => new Response('OK', { headers: { 'content-type': 'text/plain' } }),
    );
    expect(await signInGoogle('id-token', fetchImpl)).toBeNull();
  });
});

describe('signOut', () => {
  it('POSTs to /api/auth/signout and reports success', async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse({ user: null }));
    expect(await signOut(fetchImpl)).toBe(true);
    expect(calls[0].input).toBe('/api/auth/signout');
    expect(calls[0].init?.method).toBe('POST');
    expect(calls[0].init?.credentials).toBe('same-origin');
  });

  it.each([500, 404])('reports failure on a non-2xx (%i)', async (status) => {
    const { fetchImpl } = stubFetch(() => jsonResponse({}, status));
    expect(await signOut(fetchImpl)).toBe(false);
  });

  it('reports failure on a network error', async () => {
    expect(await signOut(rejectingFetch(new Error('down')))).toBe(false);
  });

  it('sends an abort signal so a stalled sign-out times out', async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse({ user: null }));
    await signOut(fetchImpl);
    expect(calls[0].init?.signal).toBeInstanceOf(AbortSignal);
    expect(calls[0].init?.signal?.aborted).toBe(false);
  });
});

describe('submitAchievements', () => {
  const EVENTS = [
    { type: 'match-won', mode: 'cpu' },
    { type: 'round-won', perfect: true },
  ] as const;

  const UNLOCKS = [
    { id: 'first-win', unlockedAt: '2026-11-06T05:53:34Z' },
    { id: 'perfect', unlockedAt: '2026-11-07T05:53:34Z' },
  ] as const;

  it('POSTs the fact batch as cookie-credentialed JSON', async () => {
    const { calls, fetchImpl } = stubFetch(() =>
      jsonResponse({ newlyUnlocked: UNLOCKS }),
    );
    await submitAchievements([...EVENTS], fetchImpl);
    expect(calls).toHaveLength(1);
    const { input, init } = calls[0];
    expect(input).toBe('/api/achievements');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('same-origin');
    expect((init?.headers as Record<string, string>)['content-type']).toBe(
      'application/json',
    );
    expect(JSON.parse(init?.body as string)).toEqual({ events: EVENTS });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.signal?.aborted).toBe(false);
  });

  it('returns the newly unlocked badges, normalizing dates', async () => {
    const { fetchImpl } = stubFetch(() =>
      jsonResponse({
        newlyUnlocked: [
          { id: 'first-win', unlockedAt: '2026-11-06 05:53:34' },
          { id: 'perfect', unlockedAt: '2026-11-07T05:53:34Z' },
        ],
      }),
    );
    expect(await submitAchievements([...EVENTS], fetchImpl)).toEqual([
      { id: 'first-win', unlockedAt: '2026-11-06T05:53:34Z' },
      { id: 'perfect', unlockedAt: '2026-11-07T05:53:34Z' },
    ]);
  });

  it('skips unknown newly unlocked ids this bundle does not know', async () => {
    const { fetchImpl } = stubFetch(() =>
      jsonResponse({
        newlyUnlocked: [
          { id: 'future-badge', unlockedAt: UNLOCKS[0].unlockedAt },
          UNLOCKS[0],
        ],
      }),
    );
    expect(await submitAchievements([...EVENTS], fetchImpl)).toEqual([
      UNLOCKS[0],
    ]);
  });

  it.each([401, 403, 413, 500])(
    'returns no unlocks on a failed response (%i)',
    async (status) => {
      const { fetchImpl } = stubFetch(() =>
        jsonResponse({ error: 'nope' }, status),
      );
      expect(await submitAchievements([...EVENTS], fetchImpl)).toEqual([]);
    },
  );

  it('returns no unlocks on a network error', async () => {
    expect(
      await submitAchievements(
        [...EVENTS],
        rejectingFetch(new TypeError('fetch failed')),
      ),
    ).toEqual([]);
  });

  it.each([
    ['a malformed body', { newlyUnlocked: 'none' }],
    ['a bad date', { newlyUnlocked: [{ id: 'perfect', unlockedAt: 'soon' }] }],
    ['a JSON error body', { error: 'internal error' }],
    ['a JSON array', []],
  ])('returns no unlocks for %s', async (_label, body) => {
    const { fetchImpl } = stubFetch(() => jsonResponse(body));
    expect(await submitAchievements([...EVENTS], fetchImpl)).toEqual([]);
  });

  it('returns no unlocks for a non-JSON body', async () => {
    const { fetchImpl } = stubFetch(
      () => new Response('OK', { headers: { 'content-type': 'text/plain' } }),
    );
    expect(await submitAchievements([...EVENTS], fetchImpl)).toEqual([]);
  });
});
