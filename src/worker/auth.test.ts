import { beforeAll, describe, expect, it, vi } from 'vitest';
import { constants, DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createLocalJWKSet,
  exportJWK,
  errors,
  generateKeyPair,
  jwtVerify,
  SignJWT,
  type JWTVerifyGetKey,
} from 'jose';
import {
  handle,
  type D1Database,
  type D1PreparedStatement,
  type Env,
} from './auth';
import { MISSING_ACHIEVEMENTS_MIGRATION } from './achievements';
import worker from './index';
import { ACHIEVEMENTS } from '../achievements/rules';
import { ROSTER } from '../instructions/fighters';

const CLIENT_ID = 'test.apps.googleusercontent.com';
const SESSION_SECRET = 'local-test-session-secret-0123456789';
const ORIGIN = 'https://scwu-web.test';
const MIGRATIONS_DIR = fileURLToPath(
  new URL('../../migrations/', import.meta.url),
);
const migrationFiles = (): string[] =>
  readdirSync(MIGRATIONS_DIR)
    .sort()
    .map((name) => join(MIGRATIONS_DIR, name));

function sqliteD1(): D1Database & { db: DatabaseSync } {
  const db = new DatabaseSync(':memory:');
  // D1 enables foreign keys; node:sqlite does not by default.
  db.exec('PRAGMA foreign_keys = ON');
  for (const file of migrationFiles()) db.exec(readFileSync(file, 'utf8'));
  const boundStatements = new WeakMap<
    D1PreparedStatement,
    { sql: string; values: unknown[] }
  >();
  const statement = (sql: string, values: unknown[]): D1PreparedStatement => {
    const prepared: D1PreparedStatement = {
      bind: (...next: unknown[]) => statement(sql, next),
      first<T>(colName?: string): Promise<T | null> {
        const row = db.prepare(sql).get(...(values as never[]));
        if (row === undefined || row === null) return Promise.resolve(null);
        return Promise.resolve(
          (colName === undefined
            ? row
            : (row as Record<string, unknown>)[colName]) as T,
        );
      },
      all<T>(): Promise<{ results: T[] }> {
        return Promise.resolve({
          results: db.prepare(sql).all(...(values as never[])) as T[],
        });
      },
      run(): Promise<unknown> {
        return Promise.resolve(db.prepare(sql).run(...(values as never[])));
      },
    };
    // D1 prepares without executing; lazy compilation keeps local permission
    // and missing-table failures inside the batch transaction, as D1 does.
    boundStatements.set(prepared, { sql, values });
    return prepared;
  };
  return {
    db,
    prepare(query: string) {
      return statement(query, []);
    },
    batch<T>(statements: D1PreparedStatement[]) {
      db.exec('BEGIN');
      try {
        const results = statements.map((prepared) => {
          const bound = boundStatements.get(prepared);
          if (!bound) {
            throw new Error(
              'batch statement was not prepared by this database',
            );
          }
          return {
            results: db
              .prepare(bound.sql)
              .all(...(bound.values as never[])) as T[],
          };
        });
        db.exec('COMMIT');
        return Promise.resolve(results);
      } catch (error) {
        db.exec('ROLLBACK');
        return Promise.reject(error);
      }
    },
  };
}

function testEnv(overrides: Partial<Env> = {}): {
  env: Env;
  db: DatabaseSync;
} {
  const d1 = sqliteD1();
  return {
    db: d1.db,
    env: {
      DB: d1,
      GOOGLE_CLIENT_ID: CLIENT_ID,
      SESSION_SECRET,
      ...overrides,
    },
  };
}

const postJson = (path: string, body?: unknown, init?: RequestInit) =>
  new Request(ORIGIN + path, {
    method: 'POST',
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
    body: body === undefined ? null : JSON.stringify(body),
  });

const get = (path: string, init?: RequestInit) =>
  new Request(ORIGIN + path, init);

let privateKey: CryptoKey;
let keys: JWTVerifyGetKey;

beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  privateKey = pair.privateKey;
  const jwk = await exportJWK(pair.publicKey);
  jwk.kid = 'test-key';
  keys = createLocalJWKSet({ keys: [jwk] });
});

async function googleToken(
  claims: {
    iss?: string;
    sub?: string | null;
    aud?: string;
    exp?: number | string;
    name?: string;
    given_name?: string;
    picture?: string;
  } = {},
): Promise<string> {
  const payload: Record<string, unknown> = {};
  for (const claim of ['name', 'given_name', 'picture'] as const) {
    if (claims[claim] !== undefined) payload[claim] = claims[claim];
  }
  const jwt = new SignJWT(payload)
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
    .setIssuer(claims.iss ?? 'https://accounts.google.com')
    .setAudience(claims.aud ?? CLIENT_ID)
    .setIssuedAt()
    .setExpirationTime(claims.exp ?? '1h');
  const sub = claims.sub === undefined ? 'sub-1' : claims.sub;
  if (sub !== null) jwt.setSubject(sub);
  return jwt.sign(privateKey);
}

function tampered(jwt: string): string {
  const parts = jwt.split('.');
  const sig = parts[2];
  const at = Math.floor(sig.length / 2);
  parts[2] =
    sig.slice(0, at) + (sig[at] === 'A' ? 'B' : 'A') + sig.slice(at + 1);
  return parts.join('.');
}

const sessionKey = new TextEncoder().encode(SESSION_SECRET);

async function sessionToken(
  sub: string,
  exp: number | string = '7d',
): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('scwu-web')
    .setAudience('scwu-web')
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(sessionKey);
}

function scwuSession(res: Response): string {
  const pair = (res.headers.get('set-cookie') ?? '').split(';')[0];
  expect(pair.startsWith('scwu_session=')).toBe(true);
  return pair;
}

const seedSub1 = (db: DatabaseSync) => {
  db.prepare(
    "INSERT INTO users (google_sub, display_name, created_at) VALUES ('sub-1', 'Ryuko', '2026-11-06T05:53:34Z')",
  ).run();
};

const seedUser = (db: DatabaseSync, sub: string) => {
  db.prepare('INSERT INTO users (google_sub, display_name) VALUES (?, ?)').run(
    sub,
    sub,
  );
};

const meWithCookie = (env: Env, cookie: string) =>
  handle(get('/api/me', { headers: { cookie } }), env, keys);

describe('POST /api/auth/google', () => {
  async function signIn(
    credential: string,
    env: Env,
    url = `${ORIGIN}/api/auth/google`,
  ) {
    const res = await handle(
      new Request(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential }),
      }),
      env,
      keys,
    );
    return { res, body: await res.json() };
  }

  it.each(['https://accounts.google.com', 'accounts.google.com'])(
    'accepts a valid token with issuer %s',
    async (iss) => {
      const { env } = testEnv();
      const issuedBefore = Math.floor(Date.now() / 1000);
      const { res, body } = await signIn(
        await googleToken({ iss, name: 'Ryuko', picture: 'https://a/b.png' }),
        env,
      );
      const issuedAfter = Math.floor(Date.now() / 1000);
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(body.user.name).toBe('Ryuko');
      expect(body.user.avatarUrl).toBe('https://a/b.png');
      expect(body.user.createdAt).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/,
      );
      const cookie = res.headers.get('set-cookie') ?? '';
      expect(cookie).toContain('scwu_session=');
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');
      expect(cookie).toContain('Path=/');
      expect(cookie).toContain('Secure');
      expect(cookie).toContain('Max-Age=604800');
      const token = cookie.split(';')[0].split('=')[1];
      const { payload } = await jwtVerify(token, sessionKey);
      expect(payload.exp! - issuedAfter).toBeLessThanOrEqual(604800);
      expect(payload.exp! - issuedBefore).toBeGreaterThanOrEqual(604800);
    },
  );

  it('rejects an invalid issuer', async () => {
    const { env } = testEnv();
    const { res } = await signIn(
      await googleToken({ iss: 'https://evil.example.com' }),
      env,
    );
    expect(res.status).toBe(401);
  });

  it('rejects a token for a different audience', async () => {
    const { env } = testEnv();
    const { res } = await signIn(
      await googleToken({ aud: 'someone-else.apps.googleusercontent.com' }),
      env,
    );
    expect(res.status).toBe(401);
  });

  it('rejects an expired token', async () => {
    const { env } = testEnv();
    const { res } = await signIn(
      await googleToken({ exp: Math.floor(Date.now() / 1000) - 60 }),
      env,
    );
    expect(res.status).toBe(401);
  });

  it('rejects a token without an expiration claim', async () => {
    const { env } = testEnv();
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer('https://accounts.google.com')
      .setAudience(CLIENT_ID)
      .setSubject('sub-1')
      .setIssuedAt()
      .sign(privateKey);
    const { res } = await signIn(token, env);
    expect(res.status).toBe(401);
  });

  it('rejects a tampered token', async () => {
    const { env } = testEnv();
    const { res } = await signIn(tampered(await googleToken()), env);
    expect(res.status).toBe(401);
  });

  it('rejects garbage, unknown key IDs, and wrong signers', async () => {
    const { env } = testEnv();
    const parts = (await googleToken()).split('.');
    parts[0] = Buffer.from(
      JSON.stringify({ alg: 'RS256', kid: 'unknown' }),
    ).toString('base64url');
    const wrongKey = await generateKeyPair('RS256');
    const wrongSigner = await new SignJWT({})
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer('https://accounts.google.com')
      .setAudience(CLIENT_ID)
      .setSubject('sub-1')
      .setExpirationTime('1h')
      .sign(wrongKey.privateKey);
    for (const token of ['garbage', parts.join('.'), wrongSigner]) {
      expect((await signIn(token, env)).res.status).toBe(401);
    }
  });

  it('rejects tokens without a key ID when multiple keys match', async () => {
    const { env } = testEnv();
    const second = await generateKeyPair('RS256');
    const firstJwk = await exportJWK(
      (await generateKeyPair('RS256')).publicKey,
    );
    const secondJwk = await exportJWK(second.publicKey);
    const multiKeys = createLocalJWKSet({ keys: [firstJwk, secondJwk] });
    const credential = await new SignJWT({})
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer('https://accounts.google.com')
      .setAudience(CLIENT_ID)
      .setSubject('sub-1')
      .setExpirationTime('1h')
      .sign(privateKey);
    const res = await handle(
      postJson('/api/auth/google', { credential }),
      env,
      multiKeys,
    );
    expect(res.status).toBe(401);
  });

  it('rejects unsupported critical headers', async () => {
    const { env } = testEnv();
    const parts = (await googleToken()).split('.');
    parts[0] = Buffer.from(
      JSON.stringify({
        alg: 'RS256',
        kid: 'test-key',
        crit: ['unknown'],
        unknown: true,
      }),
    ).toString('base64url');
    const { res } = await signIn(parts.join('.'), env);
    expect(res.status).toBe(401);
  });

  it('rejects a non-RS256 token', async () => {
    const { env } = testEnv();
    const hs = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('https://accounts.google.com')
      .setAudience(CLIENT_ID)
      .setSubject('sub-1')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(sessionKey);
    const { res } = await signIn(hs, env);
    expect(res.status).toBe(401);
  });

  it('returns 500 when Google JWKS or network verification fails upstream', async () => {
    const { env } = testEnv();
    const failingKeys: JWTVerifyGetKey = () => {
      throw new Error('network down');
    };
    const req = postJson('/api/auth/google', {
      credential: await googleToken(),
    });
    const res = await handle(req, env, failingKeys);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'internal error' });
  });

  it.each([
    new errors.JWKSTimeout(),
    new errors.JWKSInvalid('invalid set'),
    new errors.JWKInvalid('invalid key'),
    new errors.JOSEError('HTTP failure'),
  ])('returns 500 for upstream key errors', async (error) => {
    const { env } = testEnv();
    const failingKeys: JWTVerifyGetKey = () => {
      throw error;
    };
    const res = await handle(
      postJson('/api/auth/google', { credential: await googleToken() }),
      env,
      failingKeys,
    );
    expect(res.status).toBe(500);
  });

  it.each([{ sub: '' }, { sub: null }])(
    'rejects a token with a missing or empty sub (%o)',
    async ({ sub }) => {
      const { env } = testEnv();
      const { res } = await signIn(await googleToken({ sub }), env);
      expect(res.status).toBe(401);
    },
  );

  it.each([
    [{ name: 'Full Name', given_name: 'Given' }, 'Full Name'],
    [{ given_name: 'Given' }, 'Given'],
    [{}, 'Player'],
    [{ name: '', given_name: 'Given' }, 'Given'],
  ])(
    'falls back through display name claims %o to %s',
    async (claims, expected) => {
      const { env, db } = testEnv();
      const { res } = await signIn(await googleToken(claims), env);
      expect(res.status).toBe(200);
      const row = db
        .prepare('SELECT display_name FROM users WHERE google_sub = ?')
        .get('sub-1') as { display_name: string };
      expect(row.display_name).toBe(expected);
    },
  );

  it('rejects a request without a credential', async () => {
    const { env } = testEnv();
    for (const request of [
      postJson('/api/auth/google', {}),
      postJson('/api/auth/google', { credential: 42 }),
      new Request(`${ORIGIN}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: 'not json',
      }),
    ]) {
      const res = await handle(request, env, keys);
      expect(res.status).toBe(400);
    }
  });

  it('rejects an oversized body without parsing it', async () => {
    const { env } = testEnv();
    const res = await handle(
      postJson('/api/auth/google', {
        credential: 'x',
        pad: Array.from({ length: 20_000 }, () => ({})),
      }),
      env,
      keys,
    );
    expect(res.status).toBe(413);
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(await res.json()).toEqual({ error: 'payload too large' });
  });

  it('rejects an oversized body that lies about its content-length', async () => {
    const { env } = testEnv();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode(
            JSON.stringify({ credential: 'x'.repeat(17 * 1024) }),
          ),
        );
        controller.close();
      },
    });
    const res = await handle(
      new Request(`${ORIGIN}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: stream,
        duplex: 'half',
      } as RequestInit),
      env,
      keys,
    );
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: 'payload too large' });
  });

  it('still processes a body just under the limit', async () => {
    const { env } = testEnv();
    const res = await handle(
      postJson('/api/auth/google', { credential: 'x'.repeat(16_000) }),
      env,
      keys,
    );
    expect(res.status).toBe(401);
  });

  it('upserts on repeat sign-in and preserves created_at', async () => {
    const { env, db } = testEnv();
    await signIn(await googleToken({ name: 'First' }), env);
    db.exec(
      "UPDATE users SET created_at = '2020-01-02T03:04:05Z' WHERE google_sub = 'sub-1'",
    );
    const { res, body } = await signIn(
      await googleToken({ name: 'Renamed', picture: 'https://a/new.png' }),
      env,
    );
    expect(res.status).toBe(200);
    expect(body.user.name).toBe('Renamed');
    expect(body.user.avatarUrl).toBe('https://a/new.png');
    expect(body.user.createdAt).toBe('2020-01-02T03:04:05Z');
    const count = db.prepare('SELECT COUNT(*) AS n FROM users').get() as {
      n: number;
    };
    expect(count.n).toBe(1);
  });

  it('omits Secure on the session cookie over plain HTTP', async () => {
    const { env } = testEnv();
    const { res } = await signIn(
      await googleToken(),
      env,
      'http://127.0.0.1:8787/api/auth/google',
    );
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('scwu_session=');
    expect(cookie).not.toContain('Secure');
  });
});

describe('GET /api/me', () => {
  it('returns {user:null} with no cookie', async () => {
    const { env } = testEnv();
    const res = await handle(get('/api/me'), env, keys);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ user: null });
  });

  it('returns the signed-in user from the session cookie', async () => {
    const { env } = testEnv();
    const signIn = await handle(
      postJson('/api/auth/google', {
        credential: await googleToken({ name: 'Ryuko' }),
      }),
      env,
      keys,
    );
    const res = await handle(
      get('/api/me', { headers: { cookie: scwuSession(signIn) } }),
      env,
      keys,
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user.name).toBe('Ryuko');
    expect(body.user.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('returns {user:null} for a tampered cookie', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const token = await sessionToken('sub-1');
    const valid = await meWithCookie(env, `scwu_session=${token}`);
    expect((await valid.json()).user.name).toBe('Ryuko');
    const res = await meWithCookie(env, `scwu_session=${tampered(token)}`);
    expect(await res.json()).toEqual({ user: null });
  });

  it('returns {user:null} for an expired cookie', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const valid = await meWithCookie(
      env,
      `scwu_session=${await sessionToken('sub-1')}`,
    );
    expect((await valid.json()).user.name).toBe('Ryuko');
    const res = await meWithCookie(
      env,
      `scwu_session=${await sessionToken('sub-1', Math.floor(Date.now() / 1000) - 60)}`,
    );
    expect(await res.json()).toEqual({ user: null });
  });

  it('returns {user:null} for a cookie signed with a different secret', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const valid = await meWithCookie(
      env,
      `scwu_session=${await sessionToken('sub-1')}`,
    );
    expect((await valid.json()).user.name).toBe('Ryuko');
    const foreign = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('scwu-web')
      .setAudience('scwu-web')
      .setSubject('sub-1')
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(new TextEncoder().encode('some-other-secret-with-32-plus-bytes'));
    const res = await meWithCookie(env, `scwu_session=${foreign}`);
    expect(await res.json()).toEqual({ user: null });
  });

  it('returns {user:null} for a cookie with wrong issuer or audience', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const badIssuer = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('other-issuer')
      .setAudience('scwu-web')
      .setSubject('sub-1')
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(sessionKey);
    const resIssuer = await meWithCookie(env, `scwu_session=${badIssuer}`);
    expect(await resIssuer.json()).toEqual({ user: null });

    const badAudience = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('scwu-web')
      .setAudience('other-audience')
      .setSubject('sub-1')
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(sessionKey);
    const resAudience = await meWithCookie(env, `scwu_session=${badAudience}`);
    expect(await resAudience.json()).toEqual({ user: null });
  });

  it('returns {user:null} when the session subject has no user row', async () => {
    const { env } = testEnv();
    const res = await handle(
      get('/api/me', {
        headers: {
          cookie: `scwu_session=${await sessionToken('no-such-sub')}`,
        },
      }),
      env,
      keys,
    );
    expect(await res.json()).toEqual({ user: null });
  });
});

describe('POST /api/auth/signout', () => {
  it('expires the session cookie', async () => {
    const { env } = testEnv();
    const res = await handle(postJson('/api/auth/signout'), env, keys);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ user: null });
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('scwu_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('Max-Age=0');
  });
});

describe('same-origin and content-type enforcement', () => {
  it('rejects a sign-in carrying a foreign Origin', async () => {
    const { env } = testEnv();
    const res = await handle(
      postJson(
        '/api/auth/google',
        { credential: await googleToken() },
        { headers: { origin: 'https://attacker.example' } },
      ),
      env,
      keys,
    );
    expect(res.status).toBe(403);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(await res.json()).toEqual({ error: 'forbidden' });
  });

  it('rejects a sign-in whose Origin differs only by port', async () => {
    const { env } = testEnv();
    const res = await handle(
      new Request('http://127.0.0.1:8787/api/auth/google', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://127.0.0.1:5173',
        },
        body: JSON.stringify({ credential: await googleToken() }),
      }),
      env,
      keys,
    );
    expect(res.status).toBe(403);
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('rejects a sign-in with an opaque Origin', async () => {
    const { env } = testEnv();
    const res = await handle(
      postJson(
        '/api/auth/google',
        { credential: await googleToken() },
        { headers: { origin: 'null' } },
      ),
      env,
      keys,
    );
    expect(res.status).toBe(403);
  });

  it('accepts a same-origin sign-in', async () => {
    const { env } = testEnv();
    const res = await handle(
      postJson(
        '/api/auth/google',
        { credential: await googleToken() },
        { headers: { origin: ORIGIN } },
      ),
      env,
      keys,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toContain('scwu_session=');
  });

  it.each([
    'text/plain',
    'application/x-www-form-urlencoded',
    'multipart/form-data; boundary=x',
  ])('rejects a sign-in sent with content-type %s', async (type) => {
    const { env } = testEnv();
    const res = await handle(
      new Request(`${ORIGIN}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': type, origin: ORIGIN },
        body: JSON.stringify({ credential: await googleToken() }),
      }),
      env,
      keys,
    );
    expect(res.status).toBe(415);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(await res.json()).toEqual({ error: 'unsupported content type' });
  });

  it('rejects a sign-in without a content-type', async () => {
    const { env } = testEnv();
    const res = await handle(
      new Request(`${ORIGIN}/api/auth/google`, {
        method: 'POST',
        body: JSON.stringify({ credential: await googleToken() }),
      }),
      env,
      keys,
    );
    expect(res.status).toBe(415);
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('rejects a cross-origin sign-out', async () => {
    const { env } = testEnv();
    const res = await handle(
      postJson('/api/auth/signout', undefined, {
        headers: { origin: 'https://attacker.example' },
      }),
      env,
      keys,
    );
    expect(res.status).toBe(403);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(await res.json()).toEqual({ error: 'forbidden' });
  });

  it('allows mutation clients that send no Origin header', async () => {
    const { env } = testEnv();
    const res = await handle(
      postJson('/api/auth/google', { credential: await googleToken() }),
      env,
      keys,
    );
    expect(res.status).toBe(200);
  });
});

describe('API failure handling', () => {
  function rejectingD1(): D1Database {
    const statement: D1PreparedStatement = {
      bind: () => statement,
      first: () => Promise.reject(new Error('no such table: users')),
      all: () => Promise.reject(new Error('no such table: users')),
      run: () => Promise.reject(new Error('no such table: users')),
    };
    return {
      prepare: () => statement,
      batch: () => Promise.reject(new Error('no such table: users')),
    };
  }

  function throwingD1(): D1Database {
    return {
      prepare() {
        throw new Error('d1 binding exploded');
      },
      batch() {
        throw new Error('d1 binding exploded');
      },
    };
  }

  // 0001 applied, 0002 not: the users read works, while achievement reads
  // and writes reject exactly as D1 reports an absent table.
  function unmigratedAchievementsD1(): D1Database {
    const missingWrite = new Error(
      'D1_ERROR: no such table: achievement_route_clears: SQLITE_ERROR',
    );
    const statement = (sql: string): D1PreparedStatement => ({
      bind: () => statement(sql),
      first: <T>(): Promise<T | null> =>
        Promise.resolve(
          sql.includes('FROM users')
            ? ({
                display_name: 'Ryuko',
                avatar_url: null,
                created_at: '2026-11-06T05:53:34Z',
              } as T)
            : null,
        ),
      all: () =>
        sql.includes('achievement_')
          ? Promise.reject(
              new Error(
                'D1_ERROR: no such table: achievement_unlocks: SQLITE_ERROR',
              ),
            )
          : Promise.resolve({ results: [] }),
      run: () =>
        sql.includes('achievement_')
          ? Promise.reject(missingWrite)
          : Promise.resolve({}),
    });
    return {
      prepare: statement,
      batch: () => Promise.reject(missingWrite),
    };
  }

  it('returns a JSON 500 when sign-in D1 operations reject', async () => {
    const env: Env = {
      DB: rejectingD1(),
      GOOGLE_CLIENT_ID: CLIENT_ID,
      SESSION_SECRET,
    };
    const res = await handle(
      postJson('/api/auth/google', { credential: await googleToken() }),
      env,
      keys,
    );
    expect(res.status).toBe(500);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.json()).toEqual({ error: 'internal error' });
  });

  it('returns a JSON 500 when /api/me D1 operations reject', async () => {
    const env: Env = {
      DB: rejectingD1(),
      GOOGLE_CLIENT_ID: CLIENT_ID,
      SESSION_SECRET,
    };
    const res = await handle(
      get('/api/me', {
        headers: { cookie: `scwu_session=${await sessionToken('sub-1')}` },
      }),
      env,
      keys,
    );
    expect(res.status).toBe(500);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: 'internal error' });
  });

  it('keeps sign-in available with empty unlocks when the achievements migration is missing', async () => {
    const env: Env = {
      DB: unmigratedAchievementsD1(),
      GOOGLE_CLIENT_ID: CLIENT_ID,
      SESSION_SECRET,
    };
    const res = await handle(
      postJson('/api/auth/google', { credential: await googleToken() }),
      env,
      keys,
    );
    expect(res.status).toBe(200);
    expect((await res.json()).user.unlocks).toEqual([]);
    expect(res.headers.get('set-cookie')).toContain('scwu_session=');
  });

  it('serves /api/me with empty unlocks when the achievements migration is missing', async () => {
    const env: Env = {
      DB: unmigratedAchievementsD1(),
      GOOGLE_CLIENT_ID: CLIENT_ID,
      SESSION_SECRET,
    };
    const res = await handle(
      get('/api/me', {
        headers: { cookie: `scwu_session=${await sessionToken('sub-1')}` },
      }),
      env,
      keys,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect((await res.json()).user.unlocks).toEqual([]);
  });

  it('logs the missing migration and answers achievement reads with a generic 500', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const env: Env = {
        DB: unmigratedAchievementsD1(),
        GOOGLE_CLIENT_ID: CLIENT_ID,
        SESSION_SECRET,
      };
      const res = await handle(
        get('/api/achievements', {
          headers: { cookie: `scwu_session=${await sessionToken('sub-1')}` },
        }),
        env,
        keys,
      );
      expect(res.status).toBe(500);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(await res.json()).toEqual({ error: 'internal error' });
      expect(error).toHaveBeenCalledWith(
        'Achievements migration missing:',
        MISSING_ACHIEVEMENTS_MIGRATION,
        expect.any(Error),
      );
    } finally {
      error.mockRestore();
    }
  });

  it('logs the migration hint and keeps write failures on the generic 500 path', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const env: Env = {
        DB: unmigratedAchievementsD1(),
        GOOGLE_CLIENT_ID: CLIENT_ID,
        SESSION_SECRET,
      };
      const res = await handle(
        postJson(
          '/api/achievements',
          {
            events: [
              { type: 'route-finished', who: 'ryuko', route: 'story-easy' },
            ],
          },
          {
            headers: { cookie: `scwu_session=${await sessionToken('sub-1')}` },
          },
        ),
        env,
        keys,
      );
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: 'internal error' });
      expect(error).toHaveBeenCalledWith(
        'Achievements migration missing:',
        MISSING_ACHIEVEMENTS_MIGRATION,
        expect.any(Error),
      );
    } finally {
      error.mockRestore();
    }
  });

  it('keeps serving /api/me from a migrated database', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const res = await handle(
      get('/api/me', {
        headers: { cookie: `scwu_session=${await sessionToken('sub-1')}` },
      }),
      env,
      keys,
    );
    expect(res.status).toBe(200);
    expect((await res.json()).user.name).toBe('Ryuko');
  });

  it('returns a JSON 500 when prepare() throws synchronously', async () => {
    const env: Env = {
      DB: throwingD1(),
      GOOGLE_CLIENT_ID: CLIENT_ID,
      SESSION_SECRET,
    };
    const res = await handle(
      postJson('/api/auth/google', { credential: await googleToken() }),
      env,
      keys,
    );
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'internal error' });
  });

  it('the worker entry returns the JSON 500 rather than rejecting', async () => {
    const env: Env = {
      DB: rejectingD1(),
      GOOGLE_CLIENT_ID: CLIENT_ID,
      SESSION_SECRET,
    };
    const res = await worker.fetch(
      get('/api/me', {
        headers: { cookie: `scwu_session=${await sessionToken('sub-1')}` },
      }),
      env,
    );
    expect(res.status).toBe(500);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});

describe('configuration guard', () => {
  const requests = () => [
    get('/api/me'),
    postJson('/api/auth/google', { credential: 'x' }),
    postJson('/api/auth/signout'),
    get('/api/achievements'),
    postJson('/api/achievements', { events: [] }),
    get('/api/anything'),
  ];

  it('returns 500 missing DB without a D1 binding', async () => {
    const { env } = testEnv({ DB: undefined });
    for (const request of requests()) {
      const res = await handle(request, env, keys);
      expect(res.status).toBe(500);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(await res.json()).toEqual({ error: 'missing DB' });
    }
  });

  it.each([undefined, ''])(
    'returns 500 missing GOOGLE_CLIENT_ID (%o)',
    async (id) => {
      const { env } = testEnv({ GOOGLE_CLIENT_ID: id });
      for (const request of requests()) {
        const res = await handle(request, env, keys);
        expect(await res.json()).toEqual({ error: 'missing GOOGLE_CLIENT_ID' });
      }
    },
  );

  it.each([undefined, ''])(
    'returns 500 missing SESSION_SECRET (%o)',
    async (secret) => {
      const { env } = testEnv({ SESSION_SECRET: secret });
      for (const request of requests()) {
        const res = await handle(request, env, keys);
        expect(await res.json()).toEqual({ error: 'missing SESSION_SECRET' });
      }
    },
  );

  it('returns 500 for a SESSION_SECRET under 32 UTF-8 bytes', async () => {
    const { env } = testEnv({ SESSION_SECRET: 'x'.repeat(31) });
    for (const request of requests()) {
      const res = await handle(request, env, keys);
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: 'invalid SESSION_SECRET' });
    }
    const multibyte = testEnv({ SESSION_SECRET: 'あ'.repeat(10) });
    const res = await handle(get('/api/me'), multibyte.env, keys);
    expect(res.status).toBe(500);
    const full = testEnv({ SESSION_SECRET: 'あ'.repeat(11) });
    expect((await handle(get('/api/me'), full.env, keys)).status).toBe(200);
  });
});

describe('worker routing', () => {
  it('dispatches /api/* to the handler', async () => {
    const { env } = testEnv({ DB: undefined });
    const res = await worker.fetch(get('/api/me'), env);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'missing DB' });
  });

  it('returns JSON 404 for unsupported API routes', async () => {
    const { env } = testEnv();
    for (const request of [
      get('/api/nope'),
      postJson('/api/me'),
      get('/api/auth/google'),
      get('/api'),
    ]) {
      const res = await worker.fetch(request, env);
      expect(res.status).toBe(404);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('content-type')).toContain('application/json');
    }
  });

  it('does not fall back to an SPA page for non-API misses', async () => {
    const { env } = testEnv();
    const res = await worker.fetch(get('/no-such-page'), env);
    expect(res.status).toBe(404);
  });
});

describe('achievements migration', () => {
  it('applies 0002 over an existing users table with composite and foreign keys', () => {
    const [usersFile, achievementsFile] = migrationFiles();
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON');
    db.exec(readFileSync(usersFile, 'utf8'));
    db.prepare(
      "INSERT INTO users (google_sub, display_name) VALUES ('sub-1', 'Ryuko')",
    ).run();
    db.exec(readFileSync(achievementsFile, 'utf8'));

    db.prepare(
      "INSERT INTO achievement_unlocks (user_sub, achievement_id) VALUES ('sub-1', 'first-win')",
    ).run();
    db.prepare(
      "INSERT INTO achievement_route_clears (user_sub, fighter, route) VALUES ('sub-1', 'ryuko', 'story-easy')",
    ).run();
    const dupUnlock = () =>
      db
        .prepare(
          "INSERT INTO achievement_unlocks (user_sub, achievement_id) VALUES ('sub-1', 'first-win')",
        )
        .run();
    expect(dupUnlock).toThrow();
    const foreignUnlock = () =>
      db
        .prepare(
          "INSERT INTO achievement_unlocks (user_sub, achievement_id) VALUES ('ghost', 'first-win')",
        )
        .run();
    expect(foreignUnlock).toThrow();
    const foreignClear = () =>
      db
        .prepare(
          "INSERT INTO achievement_route_clears (user_sub, fighter, route) VALUES ('ghost', 'ryuko', 'story-easy')",
        )
        .run();
    expect(foreignClear).toThrow();

    const unlock = db
      .prepare('SELECT unlocked_at FROM achievement_unlocks')
      .get() as { unlocked_at: string };
    expect(unlock.unlocked_at).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/,
    );
    const users = db.prepare('SELECT COUNT(*) AS n FROM users').get() as {
      n: number;
    };
    expect(users.n).toBe(1);
  });

  it('deletes achievement rows with their user', () => {
    const { db } = testEnv();
    seedSub1(db);
    db.prepare(
      "INSERT INTO achievement_unlocks (user_sub, achievement_id) VALUES ('sub-1', 'first-win')",
    ).run();
    db.prepare(
      "INSERT INTO achievement_route_clears (user_sub, fighter, route) VALUES ('sub-1', 'ryuko', 'story-easy')",
    ).run();

    expect(() =>
      db.prepare("DELETE FROM users WHERE google_sub = 'sub-1'").run(),
    ).not.toThrow();
    expect(
      db.prepare('SELECT achievement_id FROM achievement_unlocks').all(),
    ).toEqual([]);
    expect(
      db.prepare('SELECT fighter FROM achievement_route_clears').all(),
    ).toEqual([]);
  });
});

describe('achievements API', () => {
  const cookieFor = async (sub: string) =>
    `scwu_session=${await sessionToken(sub)}`;

  const getAchievements = (env: Env, cookie: string) =>
    handle(get('/api/achievements', { headers: { cookie } }), env, keys);

  const postAchievements = (
    env: Env,
    cookie: string,
    body: unknown,
    init?: RequestInit,
  ) =>
    handle(
      postJson('/api/achievements', body, {
        ...init,
        headers: { cookie, ...(init?.headers as Record<string, string>) },
      }),
      env,
      keys,
    );

  const meWith = (env: Env, cookie: string) =>
    handle(get('/api/me', { headers: { cookie } }), env, keys);

  const idsOf = (body: { newlyUnlocked: { id: string }[] }) =>
    body.newlyUnlocked.map(({ id }) => id);

  it('includes unlocks in the sign-in and /api/me answers', async () => {
    const { env } = testEnv();
    const signIn = await handle(
      postJson('/api/auth/google', { credential: await googleToken() }),
      env,
      keys,
    );
    expect(signIn.status).toBe(200);
    expect((await signIn.json()).user.unlocks).toEqual([]);
    const cookie = scwuSession(signIn);

    const posted = await postAchievements(env, cookie, {
      events: [{ type: 'match-won', mode: 'cpu' }],
    });
    expect(posted.status).toBe(200);
    expect(await posted.json()).toEqual({
      newlyUnlocked: [
        { id: 'first-win', unlockedAt: expect.stringMatching(/Z$/) },
        { id: 'cpu-win', unlockedAt: expect.stringMatching(/Z$/) },
      ],
    });

    const body = await (await meWith(env, cookie)).json();
    expect(idsOf({ newlyUnlocked: body.user.unlocks }).sort()).toEqual([
      'cpu-win',
      'first-win',
    ]);
  });

  it('lists unlocks and route clears for the current user', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const cookie = await cookieFor('sub-1');
    await postAchievements(env, cookie, {
      events: [{ type: 'route-finished', who: 'ryuko', route: 'boss-br' }],
    });

    const res = await getAchievements(env, cookie);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      unlocks: expect.arrayContaining([
        { id: 'br-another', unlockedAt: expect.any(String) },
      ]),
      routeClears: [{ fighter: 'ryuko', route: 'br-another' }],
    });
  });

  it('returns only the rows inserted by the request', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const cookie = await cookieFor('sub-1');
    await postAchievements(env, cookie, {
      events: [{ type: 'match-won', mode: 'cpu' }],
    });
    const res = await handle(
      postJson(
        '/api/achievements',
        { events: [{ type: 'match-won', mode: 'team' }] },
        {
          headers: { cookie },
        },
      ),
      env,
      keys,
    );
    expect(res.status).toBe(200);
    expect(idsOf(await res.json())).toEqual(['team-win']);
  });

  it('deduplicates one batch and an empty batch is a no-op', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const cookie = await cookieFor('sub-1');
    const twice = await postAchievements(env, cookie, {
      events: [{ type: 'battle-won' }, { type: 'battle-won' }],
    });
    expect(idsOf(await twice.json())).toEqual(['first-win']);
    const empty = await postAchievements(env, cookie, { events: [] });
    expect(empty.status).toBe(200);
    expect(await empty.json()).toEqual({ newlyUnlocked: [] });
  });

  it('does not write a batch when no fact earns progress', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const cookie = await cookieFor('sub-1');
    if (!env.DB) throw new Error('missing test DB');
    const batch = vi.spyOn(env.DB, 'batch');

    for (const body of [
      { events: [] },
      {
        events: [
          { type: 'round-won', perfect: false },
          { type: 'route-finished', who: 'ryuko', route: null },
        ],
      },
    ]) {
      const res = await postAchievements(env, cookie, body);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ newlyUnlocked: [] });
    }
    expect(batch).not.toHaveBeenCalled();
  });

  it('skips aggregate recomputation without a qualifying route clear', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const cookie = await cookieFor('sub-1');
    if (!env.DB) throw new Error('missing test DB');
    const prepare = vi.spyOn(env.DB, 'prepare');

    const res = await postAchievements(env, cookie, {
      events: [{ type: 'match-won', mode: 'cpu' }],
    });

    expect(res.status).toBe(200);
    expect(idsOf(await res.json())).toEqual(['first-win', 'cpu-win']);
    const queries = prepare.mock.calls.map(([query]) => query);
    expect(queries.some((query) => query.includes("'roster-10'"))).toBe(false);
    expect(queries.some((query) => query.includes("'all-routes'"))).toBe(false);
  });

  it('accepts the largest bounded batch and rejects one more', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const cookie = await cookieFor('sub-1');
    const atBound = await postAchievements(env, cookie, {
      events: Array.from({ length: 32 }, () => ({ type: 'battle-won' })),
    });
    expect(atBound.status).toBe(200);
    expect(idsOf(await atBound.json())).toEqual(['first-win']);

    const overBound = await postAchievements(env, cookie, {
      events: Array.from({ length: 33 }, () => ({ type: 'battle-won' })),
    });
    expect(overBound.status).toBe(400);
    expect(await overBound.json()).toEqual({ error: 'invalid events' });
  });

  it('persists across requests and isolates accounts', async () => {
    const { env, db } = testEnv();
    seedUser(db, 'sub-1');
    seedUser(db, 'sub-2');
    const one = await cookieFor('sub-1');
    const two = await cookieFor('sub-2');

    const first = await postAchievements(env, one, {
      events: [{ type: 'battle-won' }],
    });
    expect(idsOf(await first.json())).toEqual(['first-win']);
    expect((await (await meWith(env, two)).json()).user.unlocks).toEqual([]);

    const second = await postAchievements(env, two, {
      events: [{ type: 'battle-won' }],
    });
    expect(idsOf(await second.json())).toEqual(['first-win']);
    expect(
      (await (await getAchievements(env, one)).json()).unlocks,
    ).toHaveLength(1);
    expect(
      (await (await getAchievements(env, two)).json()).unlocks,
    ).toHaveLength(1);
  });

  it('earns all twelve achievements from one batch', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const cookie = await cookieFor('sub-1');
    const [first, ...others] = ROSTER.slice(0, 10);
    const events = [
      { type: 'round-won', perfect: true },
      { type: 'match-won', mode: 'cpu' },
      { type: 'match-won', mode: 'team' },
      { type: 'enemy-defeated', who: 'dora', route: 'br-another' },
      ...(
        [
          'story-easy',
          'story-hard',
          'br-zero',
          'br-another',
          'br-chaos',
        ] as const
      ).map((route) => ({ type: 'route-finished', who: first.id, route })),
      ...others.map(({ id }) => ({
        type: 'route-finished',
        who: id,
        route: 'story-easy',
      })),
    ];
    const res = await postAchievements(env, cookie, { events });
    expect(res.status).toBe(200);
    expect(idsOf(await res.json()).sort()).toEqual(
      ACHIEVEMENTS.map(({ id }) => id).sort(),
    );
    const meBody = await (await meWith(env, cookie)).json();
    expect(meBody.user.unlocks).toHaveLength(12);
    expect(
      (await (await getAchievements(env, cookie)).json()).routeClears,
    ).toHaveLength(14);
  });

  it('keeps the first unlock timestamp and reports nothing on a repeat', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const cookie = await cookieFor('sub-1');
    await postAchievements(env, cookie, { events: [{ type: 'battle-won' }] });
    db.exec(
      "UPDATE achievement_unlocks SET unlocked_at = '2020-01-02T03:04:05Z' WHERE user_sub = 'sub-1'",
    );

    const retry = await postAchievements(env, cookie, {
      events: [{ type: 'battle-won' }],
    });
    expect(await retry.json()).toEqual({ newlyUnlocked: [] });
    const meBody = await (await meWith(env, cookie)).json();
    expect(meBody.user.unlocks).toEqual([
      { id: 'first-win', unlockedAt: '2020-01-02T03:04:05Z' },
    ]);
  });

  it('recomputes the aggregate once for concurrent clears and retries empty', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const cookie = await cookieFor('sub-1');
    await postAchievements(env, cookie, {
      events: ROSTER.slice(0, 8).map(({ id }) => ({
        type: 'route-finished',
        who: id,
        route: 'story-easy',
      })),
    });

    const ninth = ROSTER[8].id;
    const tenth = ROSTER[9].id;
    const concurrent = () =>
      Promise.all([
        postAchievements(env, cookie, {
          events: [{ type: 'route-finished', who: ninth, route: 'story-hard' }],
        }).then((res) => res.json()),
        postAchievements(env, cookie, {
          events: [{ type: 'route-finished', who: tenth, route: 'br-zero' }],
        }).then((res) => res.json()),
      ]);

    const [a, b] = await concurrent();
    const earned = [...idsOf(a), ...idsOf(b)];
    expect(earned.filter((id) => id === 'roster-10')).toHaveLength(1);
    expect(new Set(earned)).toEqual(
      new Set(['story-hard', 'br-zero', 'roster-10']),
    );

    const [againA, againB] = await concurrent();
    expect([...idsOf(againA), ...idsOf(againB)]).toEqual([]);
    expect(
      (await (await getAchievements(env, cookie)).json()).routeClears,
    ).toHaveLength(10);
  });

  it('recomputes aggregates when a duplicate clear is replayed', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const cookie = await cookieFor('sub-1');
    // Ten clears with the route badge already stored, but no roster-10 row:
    // only a fresh recomputation on the duplicate clear can award it.
    for (const { id } of ROSTER.slice(0, 10)) {
      db.prepare(
        "INSERT INTO achievement_route_clears (user_sub, fighter, route) VALUES ('sub-1', ?, 'story-easy')",
      ).run(id);
    }
    db.exec(
      "INSERT INTO achievement_unlocks (user_sub, achievement_id, unlocked_at) VALUES ('sub-1', 'story-easy', '2020-01-02T03:04:05Z')",
    );

    const replay = () =>
      postAchievements(env, cookie, {
        events: [
          { type: 'route-finished', who: ROSTER[0].id, route: 'story-easy' },
        ],
      }).then((res) => res.json());

    expect(idsOf(await replay())).toEqual(['roster-10']);
    expect(await replay()).toEqual({ newlyUnlocked: [] });
    expect(
      (await (await getAchievements(env, cookie)).json()).routeClears,
    ).toHaveLength(10);
  });

  it('rolls back a route clear when its unlock write fails', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const cookie = await cookieFor('sub-1');
    db.setAuthorizer((action, table) =>
      action === constants.SQLITE_INSERT && table === 'achievement_unlocks'
        ? constants.SQLITE_DENY
        : constants.SQLITE_OK,
    );

    const res = await postAchievements(env, cookie, {
      events: [{ type: 'route-finished', who: 'ryuko', route: 'story-easy' }],
    });

    expect(res.status).toBe(500);
    expect(
      db.prepare('SELECT fighter, route FROM achievement_route_clears').all(),
    ).toEqual([]);
    expect(
      db.prepare('SELECT achievement_id FROM achievement_unlocks').all(),
    ).toEqual([]);
  });

  it('rejects unsigned, expired and unknown sessions with 401', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const unsigned = await getAchievements(env, '');
    expect(unsigned.status).toBe(401);
    for (const cookie of [
      await cookieFor('no-such-sub'),
      `scwu_session=${await sessionToken('sub-1', Math.floor(Date.now() / 1000) - 60)}`,
    ]) {
      expect((await getAchievements(env, cookie)).status).toBe(401);
      const posted = await postAchievements(env, cookie, { events: [] });
      expect(posted.status).toBe(401);
    }
  });

  it('rejects a foreign origin with 403', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const res = await postAchievements(
      env,
      await cookieFor('sub-1'),
      { events: [] },
      { headers: { origin: 'https://attacker.example' } },
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'forbidden' });
  });

  it('rejects missing and non-JSON content types with 415', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const cookie = await cookieFor('sub-1');
    // A string body would make the Request add text/plain itself.
    const missing = new Request(`${ORIGIN}/api/achievements`, {
      method: 'POST',
      headers: { cookie },
      body: new TextEncoder().encode('{"events":[]}'),
    });
    expect(missing.headers.get('content-type')).toBeNull();
    const missingRes = await handle(missing, env, keys);
    expect(missingRes.status).toBe(415);
    expect(missingRes.headers.get('cache-control')).toBe('no-store');

    const headerCases: Record<string, string>[] = [
      { cookie, 'content-type': 'text/plain' },
      { cookie, 'content-type': 'application/x-www-form-urlencoded' },
    ];
    for (const headers of headerCases) {
      const res = await handle(
        new Request(`${ORIGIN}/api/achievements`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ events: [] }),
        }),
        env,
        keys,
      );
      expect(res.status).toBe(415);
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
    const charset = await handle(
      new Request(`${ORIGIN}/api/achievements`, {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ events: [] }),
      }),
      env,
      keys,
    );
    expect(charset.status).toBe(200);
  });

  it('rejects an oversized body with 413', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const res = await postAchievements(env, await cookieFor('sub-1'), {
      events: [],
      pad: 'x'.repeat(17 * 1024),
    });
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: 'payload too large' });
  });

  it.each([
    ['a non-object body', null],
    ['a missing events field', {}],
    ['a non-array events field', { events: 'battle-won' }],
    ['an unknown fact type', { events: [{ type: 'cheated' }] }],
    ['an invalid mode', { events: [{ type: 'match-won', mode: 'practice' }] }],
    [
      'an unknown fighter',
      {
        events: [
          { type: 'route-finished', who: 'nobody', route: 'story-easy' },
        ],
      },
    ],
    [
      'an unknown route',
      { events: [{ type: 'route-finished', who: 'ryuko', route: 'hr' }] },
    ],
    [
      'a malformed perfect flag',
      { events: [{ type: 'round-won', perfect: 1 }] },
    ],
    [
      'a batch over the event bound',
      { events: Array.from({ length: 33 }, () => ({ type: 'battle-won' })) },
    ],
  ])('rejects %s with 400', async (_label, body) => {
    const { env, db } = testEnv();
    seedSub1(db);
    const res = await postAchievements(env, await cookieFor('sub-1'), body);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid events' });
  });

  it('serves the new route through the worker entry', async () => {
    const { env, db } = testEnv();
    seedSub1(db);
    const res = await worker.fetch(
      get('/api/achievements', {
        headers: { cookie: await cookieFor('sub-1') },
      }),
      env,
    );
    expect(res.status).toBe(200);
  });
});
