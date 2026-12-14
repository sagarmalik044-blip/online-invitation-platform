import { createApp } from '@inv/api';
import { SystemClock } from '@inv/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createNullLogger } from '../../apps/api/src/http/logger.ts';
import type { RuntimeStack } from '../../apps/api/src/runtime/stack.ts';
import { createRuntimeStack } from '../../apps/api/src/runtime/stack.ts';
import {
  authMethodsResponseSchema,
  errorEnvelopeSchema,
  readyResponseSchema,
} from '@inv/contracts';

/**
 * P5-06: the skeleton against the real local stack, wired by the same `createRuntimeStack`
 * that `serve.ts` runs.
 *
 * PostgreSQL 17.12 `ih_p505` (migration 001 + the P5-04 seed) as the API role `app_api`,
 * Valkey 9.0.6 and a BullMQ queue — the three dependencies `/health/ready` may touch. No
 * external service is called anywhere in this file.
 *
 * Defaults match the machine's local stack; override with DATABASE_URL / VALKEY_URL.
 */

const DATABASE_URL = process.env['DATABASE_URL'] ?? 'postgresql://app_api@127.0.0.1:5432/ih_p505';
const VALKEY_URL = process.env['VALKEY_URL'] ?? 'redis://localhost:6379';

let stack: RuntimeStack;

beforeAll(async () => {
  const probe = createRuntimeStack({
    databaseUrl: DATABASE_URL,
    valkeyUrl: VALKEY_URL,
    poolMax: 2,
  });
  const { rows } = await probe.settings
    .getBooleans(['auth.google_enabled'])
    .then((values) => ({ rows: values.size }))
    .catch((error: unknown) => {
      throw new Error(
        `Database ${DATABASE_URL} is not the migrated + seeded P5-04 schema (${String(error)}). ` +
          'Start PostgreSQL 17.12 and run `DATABASE_URL=… pnpm --dir packages/db migrate:deploy` + `seed`.',
      );
    });
  if (rows === 0) {
    throw new Error(
      `Database ${DATABASE_URL} has no seeded platform_settings; run the P5-04 seed.`,
    );
  }
  await probe.close();
  stack = createRuntimeStack({ databaseUrl: DATABASE_URL, valkeyUrl: VALKEY_URL, poolMax: 2 });
});

afterAll(async () => {
  await stack?.close();
});

function buildApp(runtime: RuntimeStack = stack) {
  return createApp({
    clock: new SystemClock(),
    logger: createNullLogger(),
    settings: runtime.settings,
    probes: runtime.probes,
    readyTimeoutMs: 2_000,
    turnstileSiteKey: '1x00000000000000000000AA',
  });
}

describe('P5-06 skeleton on the real local stack', () => {
  it('GET /health answers 200 from the process', async () => {
    const res = await buildApp().request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('GET /health/ready reports database, cache and queue up', async () => {
    const res = await buildApp().request('/health/ready');
    const body = readyResponseSchema.parse(await res.json());
    expect(res.status).toBe(200);
    expect(body.checks).toEqual([
      { name: 'database', status: 'up' },
      { name: 'cache', status: 'up' },
      { name: 'queue', status: 'up' },
    ]);
  });

  it('GET /v1/auth/methods reads the seeded platform_settings', async () => {
    const res = await buildApp().request('/v1/auth/methods');
    expect(res.status).toBe(200);
    const body = authMethodsResponseSchema.parse(await res.json());
    expect(body.realm).toBe('customer');
    // The P5-04 seed writes auth.google_enabled = false and auth.phone_otp_enabled = false.
    expect(body.methods.google).toBe(false);
    expect(body.methods.emailPassword).toBe(true);
  });

  it('rejects an unknown query parameter with VALIDATION_FAILED', async () => {
    const res = await buildApp().request('/v1/auth/methods?realm=staff');
    expect(res.status).toBe(400);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('VALIDATION_FAILED');
  });

  it('goes red on readiness when the database is unreachable, and stays live', async () => {
    const broken = createRuntimeStack({
      databaseUrl: 'postgresql://app_api@127.0.0.1:5432/ih_no_such_database',
      valkeyUrl: VALKEY_URL,
      poolMax: 1,
    });
    try {
      const app = buildApp(broken);
      const ready = await app.request('/health/ready');
      expect(ready.status).toBe(503);
      const body = errorEnvelopeSchema.parse(await ready.json());
      expect(body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
      expect(JSON.stringify(body.error.details)).toContain('"name":"database","status":"down"');

      const health = await app.request('/health');
      expect(health.status).toBe(200);
    } finally {
      await broken.close();
    }
  });
});
