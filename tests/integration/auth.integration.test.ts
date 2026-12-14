import { createApp } from '@inv/api';
import { SystemClock } from '@inv/core';
import { getAuthTables } from 'better-auth/db';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildAuthOptions } from '../../apps/api/src/auth/options.ts';
import { createAuthServer } from '../../apps/api/src/auth/server.ts';
import { createNullLogger } from '../../apps/api/src/http/logger.ts';

/**
 * P5-08a: the Better Auth instance against the real local stack.
 *
 * PostgreSQL 17.12 `ih_p505` with migration 001 + **migration 002** (the four Better Auth
 * tables), the ledger-core migration, migration 003 `auth_grants` (ADR-021 Amendment 1) and
 * the P5-04 seed. The main connection is the owner/migration role `app_dev`. Migration 003
 * gives `app_api` the auth-table privileges; the bottom of this file asserts the granted
 * direction on `auth_session` and the negative control on `auth_two_factor`, which 003
 * deliberately leaves ungranted.
 *
 * Defaults match the machine's local stack; override with DATABASE_URL / APP_API_DATABASE_URL.
 */

const DATABASE_URL = process.env['DATABASE_URL'] ?? 'postgresql://app_dev@127.0.0.1:5432/ih_p505';
const APP_API_DATABASE_URL =
  process.env['APP_API_DATABASE_URL'] ?? 'postgresql://app_api@127.0.0.1:5432/ih_p505';
/** Test-only value, never a deployment secret. */
const TEST_AUTH_SECRET = 'integration-test-secret-0123456789abcdef';
const PLATFORM_TENANT = '01900000-0000-7000-8000-000000000001';

let pool: Pool;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  pool = new Pool({ connectionString: DATABASE_URL, max: 2 });
  await pool.query('select 1');

  const auth = createAuthServer({
    pool,
    secret: TEST_AUTH_SECRET,
    trustedOrigins: [],
    defaultTenantId: PLATFORM_TENANT,
  });

  app = createApp({
    clock: new SystemClock(),
    logger: createNullLogger(),
    settings: null,
    probes: {},
    readyTimeoutMs: 2_000,
    turnstileSiteKey: '1x00000000000000000000AA',
    auth,
  });
});

afterAll(async () => {
  await pool?.end();
});

describe('P5-08a Better Auth wiring on PostgreSQL 17.12', () => {
  it('GET /v1/auth/ok answers through the mounted handler and keeps X-Request-Id', async () => {
    const requestId = '01900000-0000-7000-8000-0000000009f2';
    const res = await app.request('/v1/auth/ok', { headers: { 'X-Request-Id': requestId } });

    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe(requestId);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('GET /v1/auth/get-session answers null without a session cookie (no flow enabled yet)', async () => {
    const res = await app.request('/v1/auth/get-session');

    expect(res.status).toBe(200);
    expect(await res.json()).toBeNull();
  });

  it('rejects an unsafe auth request whose Origin is not trusted (Bible §13, ADR-014 A4)', async () => {
    const res = await app.request('/v1/auth/sign-out', {
      method: 'POST',
      // Better Auth's origin check runs on unsafe requests that carry a cookie (the CSRF
      // threat model; measured in origin-check.mjs line 108), so the probe sends one.
      headers: {
        origin: 'https://evil.example',
        cookie: 'probe=not-a-session',
        'content-type': 'application/json',
      },
      body: '{}',
    });
    const body = await res.text();

    expect(res.status).toBe(403);
    expect(body.toUpperCase()).toContain('ORIGIN');
  });

  it('the runtime auth mapping matches migration 002 column-for-column', async () => {
    const options = buildAuthOptions({
      database: pool,
      secret: TEST_AUTH_SECRET,
      trustedOrigins: [],
      defaultTenantId: PLATFORM_TENANT,
    });
    const tables = getAuthTables(options);

    const mapped: Array<{ key: string; table: string; exact: boolean }> = [
      { key: 'user', table: 'users', exact: false },
      { key: 'session', table: 'auth_session', exact: true },
      { key: 'account', table: 'auth_account', exact: true },
      { key: 'verification', table: 'auth_verification', exact: true },
    ];

    for (const { key, table, exact } of mapped) {
      const model = tables[key];
      if (model === undefined) throw new Error(`Better Auth model ${key} missing`);
      // The model's table name is what the adapter queries; it must be the ADR-021 name.
      expect(model.modelName ?? table).toBe(table);

      const columns = await pool.query<{ column_name: string }>(
        "select column_name from information_schema.columns where table_schema = 'public' and table_name = $1",
        [table],
      );
      const actual = columns.rows.map((row) => row.column_name).sort();
      const expected = new Set(
        Object.entries(model.fields).map(
          ([name, field]) => (field as { fieldName?: string }).fieldName ?? name,
        ),
      );
      // `id` is implicit in the library's model definition but a real column everywhere.
      if (exact) expected.add('id');
      const expectedSorted = [...expected].sort();

      if (exact) {
        expect(actual, `${table} columns vs the runtime mapping`).toEqual(expectedSorted);
      } else {
        // `users` carries columns the auth library does not manage; every field it does map
        // must exist.
        for (const column of expectedSorted) expect(actual).toContain(column);
      }
    }
  });

  it('app_api holds the migration-003 grants and is still denied on auth_two_factor', async () => {
    const apiPool = new Pool({ connectionString: APP_API_DATABASE_URL, max: 1 });
    try {
      await apiPool.query('select 1');
      // Granted by migration 003 (ADR-021 Amendment 1, Decision 4): the application role
      // writes auth_session with no fixture grant, then deletes its probe row.
      const inserted = await apiPool.query<{ id: string }>(
        'insert into auth_session (id, expires_at, token, updated_at, user_id) values (gen_random_uuid(), now(), $1, now(), gen_random_uuid()) returning id',
        [`probe-p508a-${Date.now()}`],
      );
      expect(inserted.rowCount).toBe(1);
      const removed = await apiPool.query('delete from auth_session where id = $1', [
        inserted.rows[0]?.id,
      ]);
      expect(removed.rowCount).toBe(1);

      // The control stays real: auth_two_factor is deliberately ungranted until the staff-MFA
      // card, so app_api must still get SQLSTATE 42501 there after migration 003.
      let code: string | undefined;
      try {
        await apiPool.query(
          "insert into auth_two_factor (id, secret, backup_codes, user_id) values (gen_random_uuid(), 'probe', 'probe', gen_random_uuid())",
        );
      } catch (error) {
        code = (error as { code?: string }).code;
      }
      expect(code).toBe('42501');
    } finally {
      await apiPool.end();
    }
  });
});
