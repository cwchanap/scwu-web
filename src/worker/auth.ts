import {
  createRemoteJWKSet,
  errors,
  jwtVerify,
  SignJWT,
  type JWTVerifyGetKey,
} from 'jose';
import type { AchievementUnlock } from '../achievements/rules';
import {
  MissingAchievementsMigration,
  parseEvents,
  progressOf,
  recordFacts,
  unlocksOf,
} from './achievements';

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  // The D1Result shape; INSERT ... RETURNING rows arrive here too.
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = Record<string, unknown>>(
    statements: D1PreparedStatement[],
  ): Promise<{ results: T[] }[]>;
}

export interface Env {
  DB?: D1Database;
  GOOGLE_CLIENT_ID?: string;
  SESSION_SECRET?: string;
}

type Configured = Required<Env>;

interface UserRow {
  display_name: string;
  avatar_url: string | null;
  created_at: string;
}

interface ProfileUser {
  name: string;
  avatarUrl: string | null;
  createdAt: string;
  unlocks: AchievementUnlock[];
}

const SESSION_COOKIE = 'scwu_session';
const SESSION_MAX_AGE = 7 * 24 * 60 * 60;
const SESSION_ISSUER = 'scwu-web';
const SESSION_AUDIENCE = 'scwu-web';
const MAX_BODY_BYTES = 16 * 1024;
const TOO_LARGE: unique symbol = Symbol('too-large');
const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const SELECT_USER_SQL =
  'SELECT display_name, avatar_url, created_at FROM users WHERE google_sub = ?';

let remoteKeys: JWTVerifyGetKey | undefined;

function googleKeys(): JWTVerifyGetKey {
  remoteKeys ??= createRemoteJWKSet(
    new URL('https://www.googleapis.com/oauth2/v3/certs'),
  );
  return remoteKeys;
}

export async function handle(
  request: Request,
  env: Env,
  keys: JWTVerifyGetKey = googleKeys(),
): Promise<Response> {
  const unconfigured = configError(env);
  if (unconfigured) {
    console.error(`Auth configuration error: ${unconfigured}`);
    return json({ error: unconfigured }, 500);
  }
  try {
    const configured = env as Configured;
    const { pathname } = new URL(request.url);
    if (pathname === '/api/auth/google' && request.method === 'POST') {
      if (!isSameOrigin(request)) return json({ error: 'forbidden' }, 403);
      return await signInWithGoogle(request, configured, keys);
    }
    if (pathname === '/api/auth/signout' && request.method === 'POST') {
      if (!isSameOrigin(request)) return json({ error: 'forbidden' }, 403);
      return signOut(request);
    }
    if (pathname === '/api/me' && request.method === 'GET') {
      return await me(request, configured);
    }
    if (pathname === '/api/achievements') {
      if (request.method === 'GET') {
        return await achievementsGet(request, configured);
      }
      if (request.method === 'POST') {
        if (!isSameOrigin(request)) return json({ error: 'forbidden' }, 403);
        return await achievementsPost(request, configured);
      }
    }
    return json({ error: 'not found' }, 404);
  } catch (error) {
    if (error instanceof MissingAchievementsMigration) {
      console.error(
        'Achievements migration missing:',
        error.message,
        error.cause,
      );
      return json({ error: 'internal error' }, 500);
    }
    console.error('Unhandled auth error:', error);
    return json({ error: 'internal error' }, 500);
  }
}

function configError(env: Env): string | null {
  if (!env.DB) return 'missing DB';
  if (!env.GOOGLE_CLIENT_ID) return 'missing GOOGLE_CLIENT_ID';
  if (!env.SESSION_SECRET) return 'missing SESSION_SECRET';
  if (new TextEncoder().encode(env.SESSION_SECRET).length < 32) {
    return 'invalid SESSION_SECRET';
  }
  return null;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  });
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin === null) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  const contentLength = Number(request.headers.get('content-length'));
  if (contentLength > maxBytes) return TOO_LARGE;
  if (request.body === null) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return TOO_LARGE;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

async function signInWithGoogle(
  request: Request,
  env: Configured,
  keys: JWTVerifyGetKey,
): Promise<Response> {
  if (!hasJsonContentType(request)) {
    return json({ error: 'unsupported content type' }, 415);
  }
  const body = await readJson(request, MAX_BODY_BYTES);
  if (body === TOO_LARGE) return json({ error: 'payload too large' }, 413);
  const credential =
    body !== null &&
    typeof body === 'object' &&
    typeof (body as { credential?: unknown }).credential === 'string'
      ? (body as { credential: string }).credential
      : null;
  if (!credential) return json({ error: 'missing credential' }, 400);

  let sub: string;
  let name: string;
  let avatarUrl: string | null;
  try {
    const { payload } = await jwtVerify(credential, keys, {
      issuer: GOOGLE_ISSUERS,
      audience: env.GOOGLE_CLIENT_ID,
      algorithms: ['RS256'],
      requiredClaims: ['sub', 'exp'],
    });
    if (!payload.sub) return json({ error: 'invalid token' }, 401);
    sub = payload.sub;
    name =
      stringClaim(payload.name) ?? stringClaim(payload.given_name) ?? 'Player';
    avatarUrl = stringClaim(payload.picture) ?? null;
  } catch (error) {
    const isTokenError =
      error instanceof errors.JOSEError &&
      error.code !== errors.JOSEError.code &&
      !(error instanceof errors.JWKSTimeout) &&
      !(error instanceof errors.JWKSInvalid) &&
      !(error instanceof errors.JWKInvalid);

    if (isTokenError) {
      console.warn('Google sign-in rejected: invalid token');
      return json({ error: 'invalid token' }, 401);
    }
    console.error('Google token verification failed upstream:', error);
    return json({ error: 'internal error' }, 500);
  }

  await env.DB.prepare(
    'INSERT INTO users (google_sub, display_name, avatar_url) VALUES (?, ?, ?) ' +
      'ON CONFLICT (google_sub) DO UPDATE SET ' +
      'display_name = excluded.display_name, avatar_url = excluded.avatar_url',
  )
    .bind(sub, name, avatarUrl)
    .run();
  const row = await env.DB.prepare(SELECT_USER_SQL).bind(sub).first<UserRow>();
  if (!row) {
    console.error('Google sign-in failed: user write failed');
    return json({ error: 'user write failed' }, 500);
  }

  const session = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(SESSION_ISSUER)
    .setAudience(SESSION_AUDIENCE)
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(sessionKey(env.SESSION_SECRET));
  const res = json({ user: await profileUser(env.DB, sub, row) });
  res.headers.set(
    'set-cookie',
    sessionCookie(session, isSecure(request), SESSION_MAX_AGE),
  );
  return res;
}

async function me(request: Request, env: Configured): Promise<Response> {
  const session = await sessionUser(request, env);
  return json({
    user: session ? await profileUser(env.DB, session.sub, session.row) : null,
  });
}

// The cookie is the sole account authority; the row check turns a session
// whose user no longer exists into a signed-out answer.
async function sessionUser(
  request: Request,
  env: Configured,
): Promise<{ sub: string; row: UserRow } | null> {
  const sub = await sessionSub(request, env);
  if (!sub) return null;
  const row = await env.DB.prepare(SELECT_USER_SQL).bind(sub).first<UserRow>();
  return row ? { sub, row } : null;
}

async function achievementsGet(
  request: Request,
  env: Configured,
): Promise<Response> {
  const session = await sessionUser(request, env);
  if (!session) return json({ error: 'unauthorized' }, 401);
  return json(await progressOf(env.DB, session.sub));
}

async function achievementsPost(
  request: Request,
  env: Configured,
): Promise<Response> {
  const session = await sessionUser(request, env);
  if (!session) return json({ error: 'unauthorized' }, 401);
  if (!hasJsonContentType(request)) {
    return json({ error: 'unsupported content type' }, 415);
  }
  const body = await readJson(request, MAX_BODY_BYTES);
  if (body === TOO_LARGE) return json({ error: 'payload too large' }, 413);
  const events = parseEvents(body);
  if (!events) return json({ error: 'invalid events' }, 400);
  return json({
    newlyUnlocked: await recordFacts(env.DB, session.sub, events),
  });
}

function hasJsonContentType(request: Request): boolean {
  const contentType = request.headers.get('content-type');
  return (
    contentType !== null &&
    contentType.split(';', 1)[0].trim().toLowerCase() === 'application/json'
  );
}

function signOut(request: Request): Response {
  const res = json({ user: null });
  res.headers.set('set-cookie', sessionCookie('', isSecure(request), 0));
  return res;
}

async function sessionSub(
  request: Request,
  env: Configured,
): Promise<string | null> {
  const header = request.headers.get('cookie');
  if (!header) return null;
  const token = cookieValue(header, SESSION_COOKIE);
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionKey(env.SESSION_SECRET), {
      issuer: SESSION_ISSUER,
      audience: SESSION_AUDIENCE,
      algorithms: ['HS256'],
      requiredClaims: ['sub', 'exp'],
    });
    return payload.sub || null;
  } catch {
    return null;
  }
}

function sessionKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

function sessionCookie(value: string, secure: boolean, maxAge: number): string {
  const cookie = `${SESSION_COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
  return secure ? `${cookie}; Secure` : cookie;
}

function cookieValue(header: string, name: string): string | null {
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

function isSecure(request: Request): boolean {
  return new URL(request.url).protocol === 'https:';
}

function stringClaim(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

// Identity does not depend on the achievements schema; the achievements
// endpoints still fail closed while 0002 is missing.
async function profileUser(
  db: D1Database,
  sub: string,
  row: UserRow,
): Promise<ProfileUser> {
  let unlocks: AchievementUnlock[];
  try {
    unlocks = await unlocksOf(db, sub);
  } catch (error) {
    if (!(error instanceof MissingAchievementsMigration)) throw error;
    console.error(
      'Achievements migration missing:',
      error.message,
      error.cause,
    );
    unlocks = [];
  }
  return {
    name: row.display_name,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at,
    unlocks,
  };
}
