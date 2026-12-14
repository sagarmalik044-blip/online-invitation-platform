import { createApp } from '@inv/api';
import { SystemClock } from '@inv/core';
import { Redis } from 'ioredis';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCapturingAuthMailer } from '../../apps/api/src/auth/mailer.ts';
import { createAuthServer, type AuthHandler } from '../../apps/api/src/auth/server.ts';
import { createNullLogger } from '../../apps/api/src/http/logger.ts';
import {
  createAuthRateLimit,
  createValkeyRateLimitStore,
} from '../../apps/api/src/http/rate-limit.ts';

/**
 * P5-08c — the end-to-end proof of the credential flows on the real schema.
 *
 * Real PostgreSQL 17.12 (`ih_p505`: migrations 001, 002, the ledger-core migration and
 * migration 003 `auth_grants` per ADR-021 Amendment 1) and real Valkey on localhost:6379.
 * The app connects as **`app_api`** — the role `serve.ts` uses (`DATABASE_URL`), not the
 * owner role — so the test exercises the production privilege path.
 *
 * **Privilege comes from migration 003, not from a fixture.** `app_api` holds SELECT /
 * INSERT / UPDATE / DELETE on `auth_session` and `auth_account` and SELECT / INSERT / DELETE
 * on `auth_verification` as applied by the migration; the positive path below writes those
 * tables with no GRANT run by this test. The negative direction stays real on
 * `auth_two_factor`, the one table the ruling deliberately leaves ungranted (ADR-021
 * Amendment 1 Decision 4): `app_api` must still get SQLSTATE `42501` there.
 *
 * Assertions never print a password, a token or a cookie value: they compare lengths,
 * prefixes and booleans. The cookie is held in memory to be replayed.
 */

const ADMIN_DATABASE_URL =
  process.env['ADMIN_DATABASE_URL'] ?? 'postgresql://app_dev@127.0.0.1:5432/ih_p505';
const APP_DATABASE_URL =
  process.env['APP_DATABASE_URL'] ?? 'postgresql://app_api@127.0.0.1:5432/ih_p505';
const VALKEY_URL = process.env['VALKEY_URL'] ?? 'redis://localhost:6379';
/** Test-only value, never a deployment secret. */
const TEST_AUTH_SECRET = 'integration-test-secret-0123456789abcdef';
const PLATFORM_TENANT = '01900000-0000-7000-8000-000000000001';
const APP_ORIGIN = 'http://app.localhost';

const RUN = Date.now().toString(36);
const PASSWORD = 'test-only-password-1';

let admin: Pool;
let authPool: Pool;
let redis: Redis;
let app: ReturnType<typeof createApp>;
let auth: AuthHandler;
const mailer = createCapturingAuthMailer();

beforeAll(async () => {
  admin = new Pool({ connectionString: ADMIN_DATABASE_URL, max: 2 });
  await admin.query('select 1');

  // The schema must be the migrated one, not something a test created by hand.
  const tables = await admin.query<{ name: string | null }>(
    "select to_regclass('public.auth_session')::text as name",
  );
  expect(tables.rows[0]?.name).toBe('auth_session');

  // Migration 003 (ADR-021 Amendment 1, Decision 4) is the source of the privilege: exact
  // grant sets for app_api, nothing for app_worker / app_report, no RLS on the four tables.
  const grants = await admin.query<{
    tbl: string;
    api_sel: boolean;
    api_ins: boolean;
    api_upd: boolean;
    api_del: boolean;
    api_trunc: boolean;
    wrk_any: boolean;
    rep_any: boolean;
    rls: boolean;
    rls_forced: boolean;
  }>(
    `select t.tbl,
            has_table_privilege('app_api', t.tbl, 'SELECT') as api_sel,
            has_table_privilege('app_api', t.tbl, 'INSERT') as api_ins,
            has_table_privilege('app_api', t.tbl, 'UPDATE') as api_upd,
            has_table_privilege('app_api', t.tbl, 'DELETE') as api_del,
            has_table_privilege('app_api', t.tbl, 'TRUNCATE') as api_trunc,
            (has_table_privilege('app_worker', t.tbl, 'SELECT')
              or has_table_privilege('app_worker', t.tbl, 'INSERT')
              or has_table_privilege('app_worker', t.tbl, 'UPDATE')
              or has_table_privilege('app_worker', t.tbl, 'DELETE')) as wrk_any,
            (has_table_privilege('app_report', t.tbl, 'SELECT')
              or has_table_privilege('app_report', t.tbl, 'INSERT')
              or has_table_privilege('app_report', t.tbl, 'UPDATE')
              or has_table_privilege('app_report', t.tbl, 'DELETE')) as rep_any,
            c.relrowsecurity as rls,
            c.relforcerowsecurity as rls_forced
     from (values ('auth_session'), ('auth_account'), ('auth_verification'), ('auth_two_factor')) t(tbl)
     join pg_class c on c.relname = t.tbl and c.relnamespace = 'public'::regnamespace
     order by t.tbl`,
  );
  expect(grants.rows).toEqual([
    {
      tbl: 'auth_account',
      api_sel: true,
      api_ins: true,
      api_upd: true,
      api_del: true,
      api_trunc: false,
      wrk_any: false,
      rep_any: false,
      rls: false,
      rls_forced: false,
    },
    {
      tbl: 'auth_session',
      api_sel: true,
      api_ins: true,
      api_upd: true,
      api_del: true,
      api_trunc: false,
      wrk_any: false,
      rep_any: false,
      rls: false,
      rls_forced: false,
    },
    {
      tbl: 'auth_two_factor',
      api_sel: false,
      api_ins: false,
      api_upd: false,
      api_del: false,
      api_trunc: false,
      wrk_any: false,
      rep_any: false,
      rls: false,
      rls_forced: false,
    },
    {
      tbl: 'auth_verification',
      api_sel: true,
      api_ins: true,
      api_upd: false,
      api_del: true,
      api_trunc: false,
      wrk_any: false,
      rep_any: false,
      rls: false,
      rls_forced: false,
    },
  ]);

  // Positive probe: app_api writes auth_session with the migration's own privilege (no
  // fixture) and removes its probe row with the granted DELETE.
  const probe = new Pool({ connectionString: APP_DATABASE_URL, max: 1 });
  try {
    const inserted = await probe.query<{ id: string }>(
      'insert into auth_session (id, expires_at, token, updated_at, user_id) values (gen_random_uuid(), now(), $1, now(), gen_random_uuid()) returning id',
      [`probe-${RUN}`],
    );
    expect(inserted.rowCount).toBe(1);
    const removed = await probe.query('delete from auth_session where id = $1', [
      inserted.rows[0]?.id,
    ]);
    expect(removed.rowCount).toBe(1);

    // Negative control: auth_two_factor is deliberately ungranted (Decision 4), so the
    // application role must still be refused with 42501 after migration 003.
    let code: string | undefined;
    try {
      await probe.query(
        "insert into auth_two_factor (id, secret, backup_codes, user_id) values (gen_random_uuid(), 'probe', 'probe', gen_random_uuid())",
      );
    } catch (error) {
      code = (error as { code?: string }).code;
    }
    expect(code).toBe('42501');
  } finally {
    await probe.end();
  }

  authPool = new Pool({ connectionString: APP_DATABASE_URL, max: 4 });
  auth = createAuthServer({
    pool: authPool,
    secret: TEST_AUTH_SECRET,
    baseUrl: APP_ORIGIN,
    trustedOrigins: [APP_ORIGIN],
    defaultTenantId: PLATFORM_TENANT,
    mailer,
  });

  redis = new Redis(VALKEY_URL, { maxRetriesPerRequest: 1 });
  // A previous run's counters must not decide this run's result; the keys are the limiter's.
  const stale = await redis.keys('rl:*');
  if (stale.length > 0) await redis.del(...stale);

  app = createApp({
    clock: new SystemClock(),
    logger: createNullLogger(),
    settings: null,
    probes: {},
    auth,
    authRateLimit: createAuthRateLimit({
      store: createValkeyRateLimitStore(redis),
      clock: new SystemClock(),
    }),
  });
});

afterAll(async () => {
  redis?.disconnect();
  await authPool?.end();
  await admin?.end();
});

/** A browser-ish unsafe call: JSON body + the realm's Origin (ADR-014 A4). */
function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return app.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: APP_ORIGIN, ...headers },
    body: JSON.stringify(body),
  });
}

function sessionCookieOf(response: Response): string {
  const cookies = response.headers.getSetCookie();
  const cookie = cookies.find((value) => value.startsWith('__Host-ws_session='));
  if (cookie === undefined) throw new Error('the response set no __Host-ws_session cookie');
  return cookie;
}

describe('P5-08b — signup → login → protected call → logout → replay', () => {
  const email = `e2e-${RUN}@example.invalid`;
  let cookie = '';

  it('signs up with argon2id and answers 202 with a generic body', async () => {
    const res = await post('/v1/auth/sign-up/email', {
      email,
      password: PASSWORD,
      name: 'E2E Host',
    });

    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ status: true });
    // The catalogue says 202 "verification email sent"; with autoSignIn off, no session cookie.
    expect(res.headers.getSetCookie()).toHaveLength(0);

    const user = await admin.query<{
      id: string;
      tenant_id: string;
      email_verified_at: Date | null;
    }>('select id, tenant_id, email_verified_at from users where email = $1', [email]);
    expect(user.rowCount).toBe(1);
    expect(user.rows[0]?.tenant_id).toBe(PLATFORM_TENANT);
    expect(user.rows[0]?.email_verified_at).toBeNull();

    const account = await admin.query<{ password: string; provider_id: string }>(
      'select password, provider_id from auth_account where user_id = $1',
      [user.rows[0]?.id],
    );
    expect(account.rowCount).toBe(1);
    expect(account.rows[0]?.provider_id).toBe('credential');
    // SC-11, measured on the row that was actually stored.
    expect(account.rows[0]?.password.startsWith('$argon2id$')).toBe(true);
    expect(account.rows[0]?.password).not.toContain(PASSWORD);
  });

  it('answers a duplicate sign-up with the same generic 202 (no account oracle, ADR-014 §4)', async () => {
    const res = await post('/v1/auth/sign-up/email', {
      email,
      password: PASSWORD,
      name: 'E2E Host',
    });
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ status: true });
  });

  it('signs in and sets the __Host- cookie with every documented attribute', async () => {
    const res = await post('/v1/auth/sign-in/email', { email, password: PASSWORD });

    expect(res.status).toBe(200);
    const raw = sessionCookieOf(res);
    cookie = raw.split(';')[0] ?? '';
    expect(cookie.startsWith('__Host-ws_session=')).toBe(true);

    const attributes = raw.toLowerCase();
    expect(attributes).toContain('secure');
    expect(attributes).toContain('httponly');
    expect(attributes).toContain('samesite=lax');
    expect(attributes).toContain('path=/');
    // `__Host-` forbids a Domain attribute outright; a browser would reject the cookie.
    expect(attributes).not.toContain('domain=');
  });

  it('the protected call answers 200 with the signed-in user', async () => {
    const res = await app.request('/v1/auth/session', { headers: { cookie } });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { user: { email: string }; realm: string; roles: unknown[] };
    expect(body.user.email).toBe(email);
    expect(body.realm).toBe('customer');
    expect(body.roles).toEqual([]);
  });

  it('signs out with 204 and clears the cookie', async () => {
    const res = await app.request('/v1/auth/sign-out', {
      method: 'POST',
      headers: { cookie, origin: APP_ORIGIN },
    });

    expect(res.status).toBe(204);
    const cleared = res.headers
      .getSetCookie()
      .find((value) => value.startsWith('__Host-ws_session='));
    expect(cleared).toBeDefined();
    expect(cleared?.toLowerCase()).toContain('max-age=0');
  });

  it('the session row is gone and the replayed old cookie is rejected', async () => {
    const rows = await admin.query('select 1 from auth_session where token = $1', [
      // The cookie's value is the session token. Never printed.
      cookie.slice('__Host-ws_session='.length),
    ]);
    expect(rows.rowCount).toBe(0);

    const replay = await app.request('/v1/auth/session', { headers: { cookie } });
    expect(replay.status).toBe(401);
    const body = (await replay.json()) as { error: { code: string } };
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  it('a wrong password is rejected and mints no cookie', async () => {
    const res = await post('/v1/auth/sign-in/email', { email, password: `${PASSWORD}-wrong` });

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(res.headers.getSetCookie()).toHaveLength(0);
  });
});

describe('P5-08b — magic link is single-use', () => {
  const email = `magic-${RUN}@example.invalid`;
  let token = '';

  it('accepts the request with a generic 202 and captures the link (never logged, never echoed)', async () => {
    const res = await post('/v1/auth/sign-in/magic-link', {
      email,
      callbackURL: `${APP_ORIGIN}/studio`,
    });

    expect(res.status).toBe(202);
    const bodyText = await res.text();
    expect(JSON.parse(bodyText)).toEqual({ status: true });
    expect(mailer.messages).toHaveLength(1);

    const message = mailer.messages[0];
    expect(message?.email).toBe(email);
    const url = new URL(message?.url ?? '');
    token = url.searchParams.get('token') ?? '';
    expect(token.length).toBeGreaterThan(10);
    // The response body must not carry the link or the token.
    expect(bodyText).not.toContain(token);
  });

  it('the database stores a hash, not the emailed token', async () => {
    const rows = await admin.query<{ identifier: string; value: string }>(
      'select identifier, value from auth_verification order by created_at desc limit 1',
    );
    expect(rows.rowCount).toBe(1);
    expect(rows.rows[0]?.value).not.toBe(token);
    expect(rows.rows[0]?.identifier).not.toBe(token);
  });

  it('verifies once, mints a session, and refuses the replay', async () => {
    const verifyPath = `/v1/auth/magic-link/verify?token=${encodeURIComponent(token)}&callbackURL=${encodeURIComponent(`${APP_ORIGIN}/studio`)}`;

    const first = await app.request(verifyPath, { headers: { origin: APP_ORIGIN } });
    // A callbackURL means a redirect after the cookie is set (the library's flow).
    expect([200, 302]).toContain(first.status);
    const cookie = sessionCookieOf(first);

    const session = await app.request('/v1/auth/session', {
      headers: { cookie: cookie.split(';')[0] ?? '' },
    });
    expect(session.status).toBe(200);

    const countSessions = async (): Promise<number> => {
      const result = await admin.query<{ n: number }>(
        'select count(*)::int as n from auth_session s join users u on u.id = s.user_id where u.email = $1',
        [email],
      );
      return result.rows[0]?.n ?? -1;
    };
    expect(await countSessions()).toBe(1);

    // The plugin answers an invalid/consumed token by redirecting to the error URL (it is a
    // browser flow), never by minting a session: 302 + error=INVALID_TOKEN + no Set-Cookie.
    const replay = await app.request(verifyPath, { headers: { origin: APP_ORIGIN } });
    expect(replay.status).toBe(302);
    const location = new URL(replay.headers.get('location') ?? '', APP_ORIGIN);
    expect(location.searchParams.get('error')).toBe('INVALID_TOKEN');
    expect(replay.headers.getSetCookie()).toHaveLength(0);
    expect(await countSessions()).toBe(1);
  });
});

describe('P5-08b — rate limits against real Valkey (API_CONVENTIONS §7)', () => {
  it('the sixth sign-in in the window for one account is 429 and the counter lives in Valkey', async () => {
    const email = `limit-${RUN}@example.invalid`;
    const ip = '198.51.100.42';

    const statuses: number[] = [];
    let blocked: Response | undefined;
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      const res = await post(
        '/v1/auth/sign-in/email',
        { email, password: 'wrong-password-123' },
        { 'cf-connecting-ip': ip },
      );
      statuses.push(res.status);
      if (attempt === 1) {
        expect(res.headers.get('ratelimit-limit')).toBe('5');
        expect(res.headers.get('ratelimit-remaining')).toBe('4');
      }
      if (res.status === 429) blocked = res;
    }

    expect(statuses.slice(0, 5).every((status) => status < 429)).toBe(true);
    expect(statuses[5]).toBe(429);
    // API_CONVENTIONS §7: a 429 carries Retry-After (the 15-minute auth window).
    expect(blocked?.headers.get('retry-after')).toBe('900');

    const counter = await redis.exists(`rl:auth:account:${email}`);
    expect(counter).toBe(1);
    const ttl = await redis.ttl(`rl:auth:account:${email}`);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(900);
  });

  it('an unauthenticated protected call is 401, not a 500', async () => {
    const res = await app.request('/v1/auth/session');
    expect(res.status).toBe(401);
  });
});
