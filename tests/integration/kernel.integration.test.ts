import { errorEnvelopeSchema } from '@inv/contracts';
import {
  AppError,
  FixedClock,
  appendOutbox,
  canonicalJson,
  consumeEventOnce,
  createIdGenerator,
  createRecordingMetrics,
  emitOutboxLagMetrics,
  fromPgPool,
  idOf,
  idempotencyScope,
  measureOutboxLag,
  relayOutboxOnce,
  sha256Hex,
  withIdempotency,
  withTenantTx,
} from '@inv/core';
import type { Actor, IdGenerator, OutboxEventRow, SqlPool, SqlQueryable } from '@inv/core';
import { Hono } from 'hono';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * P5-05 kernel integration on a real PostgreSQL 17.12 (the P5-01/P5-04 install),
 * database `ih_p505`: migration 001 applied by `prisma migrate deploy`, then P5-04's
 * deterministic seed. Override with DATABASE_URL (same role layout).
 *
 * Covers the card's acceptance items that need a database:
 *  - tenant context is set transaction-locally and RLS honours it (as `app_api`);
 *  - idempotency replay returns the stored response byte-for-byte, a reused key with a
 *    different body answers 409 with the real Bible §9 body;
 *  - outbox row + state change commit atomically, a rollback leaves neither, the relay
 *    publishes once, a duplicate consumer changes nothing, the 60 s AL-06 metric fires.
 */

const RUN = 'p505-kernel';
const DATABASE_URL = process.env['DATABASE_URL'] ?? 'postgresql://app_dev@127.0.0.1:5432/ih_p505';
const APP_API_URL =
  process.env['APP_API_DATABASE_URL'] ?? 'postgresql://app_api@127.0.0.1:5432/ih_p505';

// P5-04 seed's fixed identifiers (packages/db/scripts/seed.mjs).
const PLATFORM_TENANT = idOf<'TenantId'>('01900000-0000-7000-8000-000000000001');
const AGENCY_TENANT = idOf<'TenantId'>('01900000-0000-7000-8000-000000000002');
const PLATFORM_WORKSPACE = '01900000-0000-7000-8000-000000000201';
const AGENCY_WORKSPACE = '01900000-0000-7000-8000-000000000202';

const REQUEST_ID = '01j-p5-05-integration-test';
const FIXED_NOW = new Date('2026-12-09T12:00:00.000Z');

const SYSTEM_ACTOR: Actor = { type: 'system', job: 'kernel-integration-test' };

let pool: Pool;
let db: SqlPool;
let appApiPool: Pool;
let appApiDb: SqlPool;
let clock: FixedClock;
let ids: IdGenerator;

beforeAll(async () => {
  pool = new Pool({ connectionString: DATABASE_URL, max: 4 });
  appApiPool = new Pool({ connectionString: APP_API_URL, max: 2 });
  db = fromPgPool(pool);
  appApiDb = fromPgPool(appApiPool);
  clock = new FixedClock(FIXED_NOW);
  ids = createIdGenerator(clock);

  const migrated = await db.query<{ present: boolean }>(
    `SELECT to_regclass('public.outbox_events') IS NOT NULL
        AND to_regclass('public.idempotency_keys') IS NOT NULL
        AND to_regclass('public.processed_events') IS NOT NULL AS present`,
  );
  if (migrated.rows[0]?.present !== true) {
    throw new Error(
      `Database ${DATABASE_URL} has no P5-04 tables. Create it and run ` +
        `'DATABASE_URL=… pnpm --dir packages/db migrate:deploy' first.`,
    );
  }

  const seeded = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM tenants`);
  if ((seeded.rows[0]?.n ?? 0) < 2) {
    throw new Error(
      'The P5-04 seed is missing (need the platform + agency tenants). Run ' +
        "'DATABASE_URL=… pnpm --dir packages/db seed'.",
    );
  }
});

afterAll(async () => {
  // Everything this file created carries the RUN marker; leave the database as we found it.
  await db.query(`DELETE FROM outbox_events WHERE aggregate_id LIKE $1`, [`${RUN}%`]);
  await db.query(`DELETE FROM idempotency_keys WHERE scope LIKE $1`, [`${RUN}%`]);
  await db.query(`DELETE FROM processed_events WHERE consumer LIKE $1`, [`${RUN}%`]);
  await db.query(`DELETE FROM tenants WHERE slug LIKE $1`, [`${RUN}%`]);
  await pool.end();
  await appApiPool.end();
});

describe('context: tenant settings are transaction-local (P5-04 SET LOCAL tenancy)', () => {
  it('sets app.tenant_id / app.actor_id / app.actor_type inside the transaction only', async () => {
    const workerId = '01900000-0000-7000-8000-000000000102';

    const seen = await withTenantTx(
      db,
      {
        tenantId: PLATFORM_TENANT,
        actor: {
          type: 'staff',
          staffId: idOf<'UserId'>(workerId),
          roles: ['admin'],
          mfa: true,
        },
        clock,
      },
      async (tx) => {
        const result = await tx.query<{
          tenant: string | null;
          actor: string | null;
          actorType: string | null;
        }>(
          `SELECT current_setting('app.tenant_id', true) AS tenant,
                  current_setting('app.actor_id', true) AS actor,
                  current_setting('app.actor_type', true) AS actor_type`,
        );
        return result.rows[0];
      },
    );

    expect(seen).toEqual({
      tenant: PLATFORM_TENANT,
      actor: workerId,
      actor_type: 'staff',
    });

    // Pooled connection afterwards: the transaction-local setting is gone.
    const after = await db.query<{ tenant: string }>(
      `SELECT coalesce(current_setting('app.tenant_id', true), '') AS tenant`,
    );
    expect(after.rows[0]?.tenant).toBe('');
  });

  it('RLS as app_api: no context sees nothing, own tenant sees its row, cross-tenant sees none', async () => {
    const countWorkspaces = async (tenantId: typeof PLATFORM_TENANT | null) =>
      withTenantTx(appApiDb, { tenantId, actor: SYSTEM_ACTOR, clock }, async (tx) => {
        const result = await tx.query<{ n: number }>(`SELECT count(*)::int AS n FROM workspaces`);
        return result.rows[0]?.n;
      });

    expect(await countWorkspaces(null)).toBe(0);
    expect(await countWorkspaces(PLATFORM_TENANT)).toBe(1);
    expect(await countWorkspaces(AGENCY_TENANT)).toBe(1);

    const crossTenant = await withTenantTx(
      appApiDb,
      { tenantId: AGENCY_TENANT, actor: SYSTEM_ACTOR, clock },
      async (tx) => {
        const result = await tx.query<{ id: string }>(`SELECT id FROM workspaces WHERE id = $1`, [
          PLATFORM_WORKSPACE,
        ]);
        return result.rows;
      },
    );
    expect(crossTenant).toEqual([]);

    const ownRow = await withTenantTx(
      appApiDb,
      { tenantId: PLATFORM_TENANT, actor: SYSTEM_ACTOR, clock },
      async (tx) => {
        const result = await tx.query<{ id: string }>(
          `SELECT id FROM workspaces WHERE id = ANY($1::uuid[]) ORDER BY id`,
          [[PLATFORM_WORKSPACE, AGENCY_WORKSPACE]],
        );
        return result.rows.map((row) => row.id);
      },
    );
    expect(ownRow).toEqual([PLATFORM_WORKSPACE]);
  });
});

describe('idempotency store on idempotency_keys', () => {
  const scope = idempotencyScope(
    `${RUN}.orders.create`,
    '01900000-0000-7000-8000-000000000101',
    'user',
  );
  const requestBody = { eventId: 'evt-1', amountMinor: '199900', currency: 'INR' };

  it('runs once, stores the response, and replays it byte-for-byte', async () => {
    let calls = 0;
    const work = async () => {
      calls += 1;
      return {
        status: 201,
        body: { orderId: 'ord-1', amountMinor: '199900', nested: { b: 2, a: 1 } },
      };
    };

    const first = await withIdempotency(
      db,
      { clock, ids },
      { scope, key: 'key-1', requestBody },
      work,
    );
    expect(first.replayed).toBe(false);
    expect(first.responseStatus).toBe(201);
    expect(calls).toBe(1);

    const firstText = JSON.stringify(first.responseBody);

    const replay = await withIdempotency(
      db,
      { clock, ids },
      { scope, key: 'key-1', requestBody },
      work,
    );
    expect(replay.replayed).toBe(true);
    expect(replay.responseStatus).toBe(201);
    expect(calls).toBe(1); // the work did not run again
    expect(JSON.stringify(replay.responseBody)).toBe(firstText); // byte-for-byte

    const row = await db.query<{ status: string; response_status: number; request_sha256: string }>(
      `SELECT status, response_status, request_sha256 FROM idempotency_keys WHERE scope = $1 AND key = $2`,
      [scope, 'key-1'],
    );
    expect(row.rows[0]).toEqual({
      status: 'COMPLETED',
      response_status: 201,
      request_sha256: sha256Hex(canonicalJson(requestBody)),
    });
  });

  it('same key with a different body gets 409 IDEMPOTENCY_KEY_REUSED, body pasted', async () => {
    const app = new Hono();
    app.post('/v1/orders', async (c) => {
      try {
        const result = await withIdempotency(
          db,
          { clock, ids },
          {
            scope,
            key: c.req.header('Idempotency-Key') ?? '',
            requestBody: await c.req.json(),
          },
          async () => ({ status: 201, body: { orderId: 'ord-2' } }),
        );
        c.header('Idempotent-Replayed', result.replayed ? 'true' : 'false');
        return c.body(JSON.stringify(result.responseBody), result.responseStatus as 400, {
          'content-type': 'application/json',
        });
      } catch (error) {
        const appError =
          error instanceof AppError
            ? error
            : new AppError('INTERNAL', { cause: error, message: 'unexpected' });
        return c.body(JSON.stringify(appError.toEnvelope(REQUEST_ID)), appError.httpStatus as 400, {
          'content-type': 'application/json',
        });
      }
    });

    const changed = { ...requestBody, amountMinor: '200000' };
    const response = await app.request('/v1/orders', {
      method: 'POST',
      headers: { 'Idempotency-Key': 'key-1', 'content-type': 'application/json' },
      body: JSON.stringify(changed),
    });

    expect(response.status).toBe(409);
    const text = await response.text();
    // The actual response body, pasted in the card:
    console.log(`409 response body: ${text}`);
    const body = errorEnvelopeSchema.parse(JSON.parse(text) as unknown);
    expect(body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(body.error.requestId).toBe(REQUEST_ID);
    expect(body.error.details).toEqual({ scope, key: 'key-1' });
  });

  it('answers 409 IDEMPOTENCY_IN_PROGRESS while the reservation lock is held', async () => {
    const key = 'key-locked';
    const hash = sha256Hex(canonicalJson(requestBody));
    await db.query(
      `INSERT INTO idempotency_keys
         (id, scope, key, request_sha256, status, locked_until, created_at, expires_at)
       VALUES ($1, $2, $3, $4, 'IN_PROGRESS', $5, $6, $7)`,
      [
        ids.uuidv7(),
        scope,
        key,
        hash,
        new Date(FIXED_NOW.getTime() + 30_000),
        FIXED_NOW,
        new Date(FIXED_NOW.getTime() + 24 * 60 * 60 * 1000),
      ],
    );

    await expect(
      withIdempotency(db, { clock, ids }, { scope, key, requestBody }, async () => ({
        status: 200,
        body: {},
      })),
    ).rejects.toMatchObject({
      code: 'IDEMPOTENCY_IN_PROGRESS',
      httpStatus: 409,
      retryAfterSeconds: 2,
    });
  });

  it('takes over an expired lock, and a failed attempt can be retried', async () => {
    const key = 'key-expired';
    const hash = sha256Hex(canonicalJson(requestBody));
    await db.query(
      `INSERT INTO idempotency_keys
         (id, scope, key, request_sha256, status, locked_until, created_at, expires_at)
       VALUES ($1, $2, $3, $4, 'IN_PROGRESS', $5, $6, $7)`,
      [
        ids.uuidv7(),
        scope,
        key,
        hash,
        new Date(FIXED_NOW.getTime() - 1_000), // lock already expired
        FIXED_NOW,
        new Date(FIXED_NOW.getTime() + 24 * 60 * 60 * 1000),
      ],
    );

    let calls = 0;
    const result = await withIdempotency(
      db,
      { clock, ids },
      { scope, key, requestBody },
      async () => {
        calls += 1;
        return { status: 200, body: { replay: true } };
      },
    );
    expect(result.replayed).toBe(false);
    expect(calls).toBe(1);

    // A failing attempt is marked FAILED and the same key may run again.
    const failingKey = 'key-fails-once';
    let attempts = 0;
    await expect(
      withIdempotency(db, { clock, ids }, { scope, key: failingKey, requestBody }, async () => {
        attempts += 1;
        throw new AppError('CONFLICT', { message: 'transient business conflict' });
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });

    const failedRow = await db.query<{ status: string }>(
      `SELECT status FROM idempotency_keys WHERE scope = $1 AND key = $2`,
      [scope, failingKey],
    );
    expect(failedRow.rows[0]?.status).toBe('FAILED');

    const retried = await withIdempotency(
      db,
      { clock, ids },
      { scope, key: failingKey, requestBody },
      async () => {
        attempts += 1;
        return { status: 200, body: { ok: true } };
      },
    );
    expect(retried.replayed).toBe(false);
    expect(attempts).toBe(2);
  });
});

describe('outbox: atomic append, relay exactly once, duplicate consumer is a no-op, AL-06', () => {
  const insertTenant = async (tx: SqlQueryable, slug: string) => {
    await tx.query(
      `INSERT INTO tenants (id, slug, name, kind, created_at, updated_at)
       VALUES ($1, $2, $3, 'BUSINESS', $4, $4)`,
      [ids.uuidv7(), slug, `P5-05 ${slug}`, clock.now()],
    );
  };

  const outboxRows = async () =>
    db.query<{
      id: string;
      published_at: Date | null;
      attempts: number;
      last_error: string | null;
    }>(
      `SELECT id, published_at, attempts, last_error FROM outbox_events WHERE aggregate_id LIKE $1 ORDER BY created_at, id`,
      [`${RUN}%`],
    );

  it('commits the state change and the outbox row together, and a rollback leaves neither', async () => {
    const committedSlug = `${RUN}-atomic-commit`;
    const rolledBackSlug = `${RUN}-atomic-rollback`;

    await withTenantTx(
      db,
      { tenantId: PLATFORM_TENANT, actor: SYSTEM_ACTOR, clock },
      async (tx) => {
        await insertTenant(tx, committedSlug);
        await appendOutbox(
          tx,
          { clock, ids },
          {
            tenantId: PLATFORM_TENANT,
            aggregateType: 'tenant',
            aggregateId: `${RUN}-atomic`,
            eventType: 'tenant.created',
            eventVersion: 1,
            payload: { slug: committedSlug },
          },
        );
      },
    );

    await expect(
      withTenantTx(db, { tenantId: PLATFORM_TENANT, actor: SYSTEM_ACTOR, clock }, async (tx) => {
        await insertTenant(tx, rolledBackSlug);
        await appendOutbox(
          tx,
          { clock, ids },
          {
            tenantId: PLATFORM_TENANT,
            aggregateType: 'tenant',
            aggregateId: `${RUN}-atomic`,
            eventType: 'tenant.created',
            eventVersion: 1,
            payload: { slug: rolledBackSlug },
          },
        );
        throw new Error('rollback on purpose');
      }),
    ).rejects.toThrow('rollback on purpose');

    const tenants = await db.query<{ slug: string }>(
      `SELECT slug FROM tenants WHERE slug = ANY($1::text[])`,
      [[committedSlug, rolledBackSlug]],
    );
    expect(tenants.rows.map((row) => row.slug)).toEqual([committedSlug]);

    const rows = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM outbox_events WHERE aggregate_id = $1`,
      [`${RUN}-atomic`],
    );
    expect(rows.rows[0]?.n).toBe(1); // the rolled-back append is gone with the state change
  });

  it('relays each row exactly once; a failed publish stays unpublished for the next pass', async () => {
    const publishedIds: string[] = [];
    const failingIds = new Set<string>();

    const publisher = {
      async publish(event: OutboxEventRow): Promise<void> {
        if (failingIds.has(event.id)) {
          throw new Error('queue unavailable');
        }
        publishedIds.push(event.id);
      },
    };

    // Start from a clean outbox for this file: publish whatever earlier tests appended.
    await relayOutboxOnce(db, { clock, ids }, { publisher: { publish: async () => undefined } });

    // Three new rows, one of which the first pass cannot publish.
    const appended: string[] = [];
    await withTenantTx(
      db,
      { tenantId: PLATFORM_TENANT, actor: SYSTEM_ACTOR, clock },
      async (tx) => {
        for (let index = 0; index < 3; index += 1) {
          appended.push(
            await appendOutbox(
              tx,
              { clock, ids },
              {
                tenantId: PLATFORM_TENANT,
                aggregateType: 'guest',
                aggregateId: `${RUN}-relay-${index}`,
                eventType: 'guest.imported',
                eventVersion: 1,
                payload: { index },
              },
            ),
          );
        }
      },
    );

    failingIds.add(appended[1]!);

    const firstPass = await relayOutboxOnce(db, { clock, ids }, { publisher });
    expect(firstPass).toEqual({ claimed: 3, published: 2, failed: 1 });
    expect(publishedIds.sort()).toEqual([appended[0]!, appended[2]!].sort());

    const afterFirst = await outboxRows();
    const failedRow = afterFirst.rows.find((row) => row.id === appended[1]);
    expect(failedRow?.published_at).toBeNull();
    expect(failedRow?.attempts).toBe(1);
    expect(failedRow?.last_error).toBe('queue unavailable');

    failingIds.clear();
    const secondPass = await relayOutboxOnce(db, { clock, ids }, { publisher });
    expect(secondPass).toEqual({ claimed: 1, published: 1, failed: 0 });

    const thirdPass = await relayOutboxOnce(db, { clock, ids }, { publisher });
    expect(thirdPass).toEqual({ claimed: 0, published: 0, failed: 0 });

    // Exactly one publish per row across all passes.
    expect(publishedIds).toHaveLength(3);
    expect(new Set(publishedIds).size).toBe(3);
    const publishedTimes = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM outbox_events WHERE aggregate_id LIKE $1 AND published_at IS NOT NULL`,
      [`${RUN}%`],
    );
    expect(publishedTimes.rows[0]?.n).toBeGreaterThanOrEqual(3);
  });

  it('a duplicate consumer delivery changes nothing (processed_events dedupe)', async () => {
    const consumer = `${RUN}.consumer`;
    const eventId = ids.uuidv7();
    let effects = 0;

    const deliver = () =>
      withTenantTx(db, { tenantId: PLATFORM_TENANT, actor: SYSTEM_ACTOR, clock }, async (tx) =>
        consumeEventOnce(tx, { clock, ids }, consumer, eventId, async (handlerTx) => {
          effects += 1;
          await handlerTx.query(
            `INSERT INTO tenants (id, slug, name, kind, created_at, updated_at)
             VALUES ($1, $2, $3, 'BUSINESS', $4, $4)`,
            [ids.uuidv7(), `${RUN}-consumed-${effects}`, 'P5-05 consumer effect', clock.now()],
          );
          return effects;
        }),
      );

    const first = await deliver();
    expect(first).toEqual({ applied: true, value: 1 });

    const second = await deliver();
    expect(second).toEqual({ applied: false });

    expect(effects).toBe(1);
    const dedupe = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM processed_events WHERE consumer = $1 AND event_id = $2`,
      [consumer, eventId],
    );
    expect(dedupe.rows[0]?.n).toBe(1);
    const sideEffects = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM tenants WHERE slug LIKE $1`,
      [`${RUN}-consumed-%`],
    );
    expect(sideEffects.rows[0]?.n).toBe(1);
  });

  it('raises the AL-06 metric when the oldest unpublished row is older than 60 s', async () => {
    // A planted stale row (61 s) and a fresh one (5 s), both unpublished.
    const staleId = ids.uuidv7();
    const freshId = ids.uuidv7();
    await db.query(
      `INSERT INTO outbox_events (id, tenant_id, aggregate_type, aggregate_id, event_type, event_version, payload, created_at)
       VALUES ($1, $2, 'guest', $3, 'guest.imported', 1, '{}'::jsonb, $4),
              ($5, $2, 'guest', $6, 'guest.imported', 1, '{}'::jsonb, $7)`,
      [
        staleId,
        PLATFORM_TENANT,
        `${RUN}-lag-stale`,
        new Date(FIXED_NOW.getTime() - 61_000),
        freshId,
        `${RUN}-lag-fresh`,
        new Date(FIXED_NOW.getTime() - 5_000),
      ],
    );

    const lag = await measureOutboxLag(db, clock);
    expect(lag.alerting).toBe(true);
    expect(lag.oldestAgeSeconds).toBe(61);
    expect(lag.thresholdSeconds).toBe(60);
    expect(lag.unpublished).toBeGreaterThanOrEqual(2);

    const metrics = createRecordingMetrics();
    emitOutboxLagMetrics(lag, metrics);
    console.log(
      `AL-06 samples: ${JSON.stringify(metrics.samples.filter((sample) => sample.name.startsWith('outbox.')))}`,
    );

    expect(metrics.samples).toContainEqual({
      kind: 'gauge',
      name: 'outbox.oldest_unpublished_seconds',
      value: 61,
      tags: {},
    });
    expect(metrics.samples).toContainEqual({
      kind: 'counter',
      name: 'outbox.lag_alarm',
      value: 1,
      tags: { alert: 'AL-06', thresholdSeconds: '60' },
    });

    // Drain everything so a later run starts clean; the fresh row alone must not alert.
    await relayOutboxOnce(db, { clock, ids }, { publisher: { publish: async () => undefined } });
    const afterDrain = await measureOutboxLag(db, clock);
    expect(afterDrain.alerting).toBe(false);
    expect(afterDrain.unpublished).toBe(0);
  });
});
