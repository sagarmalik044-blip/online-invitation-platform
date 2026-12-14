import { randomUUID } from 'node:crypto';
import { createApp } from '@inv/api';
import { FLAG_REGISTRY, authMethodsResponseSchema, type FlagKey } from '@inv/contracts';
import {
  FixedClock,
  createFlagClient,
  createFlagProvider,
  createFlagVersionStore,
  type FlagClient,
  type FlagEvaluationFailure,
  type OpenFeatureProvider,
  type SqlQueryable,
} from '@inv/core';
import { createDbClient, type DbClient } from '@inv/db';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createNullLogger } from '../../apps/api/src/http/logger.ts';
import { createSettingsReader } from '../../apps/api/src/runtime/settings.ts';

/**
 * P5-10 — flags on the real stack.
 *
 * PostgreSQL 17.12 `ih_p505` (migrations 001–003 + the P5-04 seed + P5-10's seed rows):
 *  - the API/worker role `app_api` reads `feature_flags` + `flag_versions` (SELECT grants,
 *    migration 001) through the same `createFlagVersionStore` → `createFlagProvider` →
 *    `createFlagClient` wiring `serve.ts` uses;
 *  - the seeded catalogue (`FLAG_REGISTRY`) evaluates to its declared default;
 *  - a real published `flag_versions` row with tenant overrides gives two tenants two
 *    different results;
 *  - a real failed store read (database `ih_no_such_database`) returns the declared safe
 *    value (`false`) and does not throw;
 *  - `GET /v1/auth/methods` proves the one flag wired end to end (`auth.facebook.enabled`):
 *    seeded default OFF (CODE-1 / L-15 / X-6: no provider yet), admin-turned-on true, fail-safe
 *    false, email login unaffected.
 *
 * Synthetic data only; the temporary version 2 row is deleted and the seed version restored
 * in `finally`.
 */

const ADMIN_DATABASE_URL =
  process.env['ADMIN_DATABASE_URL'] ?? 'postgresql://app_dev@127.0.0.1:5432/ih_p505';
const APP_DATABASE_URL =
  process.env['APP_DATABASE_URL'] ?? 'postgresql://app_api@127.0.0.1:5432/ih_p505';
const MISSING_DATABASE_URL = 'postgresql://app_api@127.0.0.1:5432/ih_no_such_database';

const PLATFORM_TENANT = '01900000-0000-7000-8000-000000000001';
const AGENCY_TENANT = '01900000-0000-7000-8000-000000000002';
const SEED_OWNER_USER = '01900000-0000-7000-8000-000000000101';
/** P5-04 seed: payments.enabled is index 0 → flag id …0401, published version …0501. */
const PAYMENTS_FLAG_ID = '01900000-0000-7000-8000-000000000401';
const PAYMENTS_SEED_VERSION_ID = '01900000-0000-7000-8000-000000000501';
const NOW = '2026-12-14T00:00:00.000Z';

let admin: Pool;
let db: DbClient;

function makeClient(
  dbClient: SqlQueryable,
  onError?: (failure: FlagEvaluationFailure) => void,
): FlagClient {
  const provider: OpenFeatureProvider = createFlagProvider({
    store: createFlagVersionStore(dbClient),
    clock: new FixedClock(new Date(NOW)),
    ...(onError === undefined ? {} : { onError }),
  });
  return createFlagClient({ provider });
}

beforeAll(async () => {
  admin = new Pool({ connectionString: ADMIN_DATABASE_URL, max: 2 });
  db = createDbClient(APP_DATABASE_URL, { max: 2 });
  const probe = await db.query<{ key: string }>(
    `select key from feature_flags where key = 'auth.facebook.enabled'`,
  );
  if (probe.rows.length !== 1) {
    throw new Error(
      `Database ${APP_DATABASE_URL} is missing the P5-10 seed rows (auth.facebook.enabled). ` +
        'Run `DATABASE_URL=… pnpm --dir packages/db seed` first.',
    );
  }
});

afterAll(async () => {
  await db?.close();
  await admin?.end();
});

describe('P5-10 flags on the real PostgreSQL stack (app_api, real flag_versions read)', () => {
  it('evaluates every registered flag to its seeded declared default through the provider', async () => {
    const client = makeClient(db);

    for (const entry of FLAG_REGISTRY) {
      expect(await client.bool(entry.key, {}, false)).toBe(entry.defaultValue);
    }

    const details = await client.provider.resolveBooleanEvaluation('payments.enabled', false, {});
    expect(details).toEqual({
      value: true,
      variant: 'default',
      reason: 'DEFAULT',
      flagMetadata: { flagVersion: 1 },
    });
  });

  it('unknown flag returns the declared safe value and does not throw', async () => {
    const failures: FlagEvaluationFailure[] = [];
    const client = makeClient(db, (failure) => failures.push(failure));

    const value = await client.bool('does.not.exist' as FlagKey, {}, false);
    expect(value).toBe(false);
    expect(failures).toEqual([
      {
        flagKey: 'does.not.exist',
        errorCode: 'FLAG_NOT_FOUND',
        errorMessage: 'flag is not declared in feature_flags',
      },
    ]);
  });

  it('evaluates a flag for two tenants with different overrides from a real flag_versions row', async () => {
    const versionId = randomUUID();
    await admin.query('update feature_flags set published_version_id = $1 where id = $2', [
      PAYMENTS_SEED_VERSION_ID,
      PAYMENTS_FLAG_ID,
    ]);
    await admin.query('delete from flag_versions where flag_id = $1 and version = 2', [
      PAYMENTS_FLAG_ID,
    ]);
    await admin.query(
      `insert into flag_versions
         (id, flag_id, version, rules, status, published_by, published_at, reason, created_at)
       values ($1, $2, 2, $3::jsonb, 'PUBLISHED', $4, $5, $6, $5)`,
      [
        versionId,
        PAYMENTS_FLAG_ID,
        JSON.stringify({
          tenants: { [PLATFORM_TENANT]: false, [AGENCY_TENANT]: true },
        }),
        SEED_OWNER_USER,
        NOW,
        'P5-10 integration test: tenant overrides',
      ],
    );
    await admin.query('update feature_flags set published_version_id = $1 where id = $2', [
      versionId,
      PAYMENTS_FLAG_ID,
    ]);

    try {
      const client = makeClient(db);
      const platformResult = await client.bool(
        'payments.enabled',
        { tenantId: PLATFORM_TENANT },
        false,
      );
      const agencyResult = await client.bool(
        'payments.enabled',
        { tenantId: AGENCY_TENANT },
        false,
      );
      const otherTenant = await client.bool(
        'payments.enabled',
        { tenantId: '01900000-0000-7000-8000-0000000099ff' },
        false,
      );

      // Both overrides: platform tenant → false, agency tenant → true.
      expect(platformResult).toBe(false);
      expect(agencyResult).toBe(true);
      // No override for a third tenant → the declared default (true).
      expect(otherTenant).toBe(true);
    } finally {
      await admin.query('update feature_flags set published_version_id = $1 where id = $2', [
        PAYMENTS_SEED_VERSION_ID,
        PAYMENTS_FLAG_ID,
      ]);
      await admin.query('delete from flag_versions where id = $1', [versionId]);
    }
  });

  it('store failure returns the declared safe value (false) and does not throw — real failed read', async () => {
    const brokenDb = createDbClient(MISSING_DATABASE_URL, { max: 1 });
    const failures: FlagEvaluationFailure[] = [];
    const client = makeClient(brokenDb, (failure) => failures.push(failure));

    try {
      // payments.enabled seeded default is true; the declared safe value is false.
      const value = await client.bool('payments.enabled', {}, false);
      expect(value).toBe(false);
      expect(failures).toEqual([
        {
          flagKey: 'payments.enabled',
          errorCode: 'GENERAL',
          errorMessage: 'flag store read failed',
        },
      ]);

      const details = await client.provider.resolveBooleanEvaluation('payments.enabled', false, {});
      expect(details).toMatchObject({
        value: false,
        reason: 'ERROR',
        errorCode: 'GENERAL',
      });
    } finally {
      await brokenDb.close();
    }
  });

  it('GET /v1/auth/methods — the wired kill switch: seeded default OFF, admin on turns it on, fail-safe false on store failure', async () => {
    const settings = createSettingsReader(db);
    const baseOptions = {
      clock: new FixedClock(new Date(NOW)),
      logger: createNullLogger(),
      settings,
      turnstileSiteKey: '1x00000000000000000000AA',
    } as const;

    // Seeded defaults (CODE-1 / L-15 / X-6): the login setting and the kill-switch default are
    // both off and no Facebook provider exists, so the endpoint does not offer Facebook.
    const app = createApp({ ...baseOptions, flags: makeClient(db) });
    const res = await app.request('/v1/auth/methods');
    expect(res.status).toBe(200);
    const body = authMethodsResponseSchema.parse(await res.json());
    expect(body.methods).toEqual({
      emailPassword: true,
      magicLink: true,
      facebook: false,
      google: false,
    });

    // Admin turns the switch on (data only, no code change): setting on + flag default on.
    await admin.query(
      `update platform_settings set value = 'true'::jsonb where key = 'auth.facebook_enabled'`,
    );
    await admin.query(
      `update feature_flags set default_value = 'true'::jsonb where key = 'auth.facebook.enabled'`,
    );
    try {
      const enabledApp = createApp({ ...baseOptions, flags: makeClient(db) });
      const enabledRes = await enabledApp.request('/v1/auth/methods');
      expect(enabledRes.status).toBe(200);
      const enabledBody = authMethodsResponseSchema.parse(await enabledRes.json());
      expect(enabledBody.methods).toEqual({
        emailPassword: true,
        magicLink: true,
        facebook: true,
        google: false,
      });
    } finally {
      await admin.query(
        `update platform_settings set value = 'false'::jsonb where key = 'auth.facebook_enabled'`,
      );
      await admin.query(
        `update feature_flags set default_value = 'false'::jsonb where key = 'auth.facebook.enabled'`,
      );
    }

    const brokenDb = createDbClient(MISSING_DATABASE_URL, { max: 1 });
    try {
      const brokenApp = createApp({ ...baseOptions, flags: makeClient(brokenDb) });
      const brokenRes = await brokenApp.request('/v1/auth/methods');
      expect(brokenRes.status).toBe(200);
      const brokenBody = authMethodsResponseSchema.parse(await brokenRes.json());
      // The flag store failed → the declared safe value keeps Facebook off; email login works.
      expect(brokenBody.methods).toEqual({
        emailPassword: true,
        magicLink: true,
        facebook: false,
        google: false,
      });
    } finally {
      await brokenDb.close();
    }
  });
});
