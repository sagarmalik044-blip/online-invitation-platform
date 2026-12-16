import { randomUUID } from 'node:crypto';
import { createApp } from '@inv/api';
import {
  ceremonySchema,
  errorEnvelopeSchema,
  eventDetailSchema,
  localDateTimeToUtc,
  type Ceremony,
  type CreateCeremonyRequest,
} from '@inv/contracts';
import {
  SystemClock,
  createIdGenerator,
  createRecordingMetrics,
  fromPgPool,
  idOf,
  relayOutboxOnce,
  withTenantTx,
  type Actor,
  type IdGenerator,
  type OutboxEventRow,
  type SqlPool,
  type TenantId,
} from '@inv/core';
import {
  createNullLogger as createWorkerNullLogger,
  createOutboxPublisher,
  loadWorkerConfig,
} from '@inv/worker';
import type { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createUserPrincipalResolver } from '../../apps/api/src/auth/principal.ts';
import { createAuthServer, type AuthHandler } from '../../apps/api/src/auth/server.ts';
import { createNullLogger } from '../../apps/api/src/http/logger.ts';
import { createCeremonyRepository } from '../../apps/api/src/modules/ceremonies/repository.ts';
import { createEventRepository } from '../../apps/api/src/modules/events/repository.ts';

/**
 * P5-17 "Hello module" integration proof — the event's functions (ceremonies) on the real
 * local stack: PostgreSQL 17.12 `ih_p505` (migrations 001–005 + seed) as `app_api` and
 * `app_dev`, Valkey 9.0.6 reachable, Better Auth sessions, the real policy guard, the real
 * repository (RLS tenant context per transaction) and the worker's outbox publisher.
 *
 * What is proven, end to end:
 *  - create → read own (GET /v1/events/{eventId} for the owner) → PATCH with If-Match →
 *    concurrent PATCH race (same If-Match: one 200, one 412) → DELETE with guest ticks removed;
 *  - another host in the same tenant: 403 FORBIDDEN; another tenant: 404 NOT_FOUND (RLS
 *    returns 0 rows, uniform answer) and, at the database, 0 rows as `app_api`;
 *  - invalid input → 400 VALIDATION_FAILED with the registry code and `details.fields[]`;
 *  - the outbox row committed with the ceremony (`event.updated`, request id in the payload),
 *    claimed by the worker relay: the real publisher records the honest unrouted failure
 *    (attempts / last_error / metric — nothing dropped), then a recording publisher stamps
 *    `published_at` exactly once;
 *  - the idempotent replay returns the stored response (`Idempotent-Replayed: true`) and the
 *    same key with a different body is 409 IDEMPOTENCY_KEY_REUSED;
 *  - X-Request-Id is echoed and carried into the error body and the outbox payload.
 *
 * Synthetic data only; every row created here is removed in afterAll.
 */

const ADMIN_DATABASE_URL =
  process.env['ADMIN_DATABASE_URL'] ?? 'postgresql://app_dev@127.0.0.1:5432/ih_p505';
const APP_DATABASE_URL =
  process.env['APP_DATABASE_URL'] ?? 'postgresql://app_api@127.0.0.1:5432/ih_p505';
const VALKEY_URL = process.env['VALKEY_URL'] ?? 'redis://localhost:6379';

const PLATFORM_TENANT = '01900000-0000-7000-8000-000000000001';
const AGENCY_TENANT = '01900000-0000-7000-8000-000000000002';
const TEST_AUTH_SECRET = 'integration-test-secret-0123456789abcdef';
const APP_ORIGIN = 'http://app.localhost';
const PASSWORD = 'test-only-password-1';
const RUN = randomUUID().slice(0, 8);
const REQUEST_ID = '01900000-0000-7000-8000-0000000009aa';
const IDEM_KEY = `p517-idem-${RUN}`;

const clock = new SystemClock();
const ids: IdGenerator = createIdGenerator(clock);
const SYSTEM_ACTOR: Actor = { type: 'system', job: 'p517-ceremonies-integration' };

let admin: Pool;
let authPool: Pool;
let appPool: Pool;
let db: SqlPool;
let redis: Redis;
let auth: AuthHandler;
let repository: ReturnType<typeof createCeremonyRepository>;
let eventsRepository: ReturnType<typeof createEventRepository>;

let ownerCookie = '';
let otherHostCookie = '';
let otherTenantCookie = '';
let ownerUserId = '';
let otherHostUserId = '';
let otherTenantUserId = '';
let workspaceId = '';
let otherWorkspaceId = '';
let eventTypeId = '';
let eventId = '';
let venueId = '';
let guestId = '';

let ceremonyId = '';
let ceremonyEtag = '';
let ceremonyBody: Ceremony | null = null;
const createdCeremonyIds: string[] = [];

function buildApp() {
  return createApp({
    clock,
    logger: createNullLogger(),
    settings: null,
    probes: {},
    auth,
    resolvePrincipal: createUserPrincipalResolver(authPool),
    events: eventsRepository,
    ceremonies: repository,
    newRequestId: () => ids.uuidv7(),
  });
}

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return buildApp().request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: APP_ORIGIN, ...headers },
    body: JSON.stringify(body),
  });
}

async function errorOf(res: Response) {
  const envelope = errorEnvelopeSchema.parse(await res.json());
  return envelope.error;
}

async function signUpAndSignIn(label: string) {
  const email = `p517-${label}-${RUN}@example.invalid`;
  const signup = await post('/v1/auth/sign-up/email', {
    email,
    password: PASSWORD,
    name: `P5-17 ${label}`,
  });
  expect(signup.status).toBe(202);
  const signin = await post('/v1/auth/sign-in/email', { email, password: PASSWORD });
  expect(signin.status).toBe(200);
  const raw = signin.headers.getSetCookie().find((value) => value.startsWith('__Host-ws_session='));
  if (raw === undefined) throw new Error(`sign-in for ${label} set no __Host-ws_session cookie`);
  const cookie = raw.split(';')[0] ?? '';
  const user = await admin.query<{ id: string }>('select id from users where email = $1', [email]);
  const id = user.rows[0]?.id ?? '';
  expect(id).not.toBe('');
  return { cookie, userId: id, email };
}

const validBody: CreateCeremonyRequest = {
  name: 'Sangeet',
  kind: 'sangeet',
  startsAt: { local: '2026-12-12T19:30', timeZone: 'Asia/Kolkata' },
  endsAt: { local: '2026-12-12T23:00', timeZone: 'Asia/Kolkata' },
  venue: { venueId: '' },
  dressCode: 'Indian festive',
  sort: 2,
};

beforeAll(async () => {
  admin = new Pool({ connectionString: ADMIN_DATABASE_URL, max: 4 });
  await admin.query('select 1');
  authPool = new Pool({ connectionString: APP_DATABASE_URL, max: 4 });
  appPool = new Pool({ connectionString: APP_DATABASE_URL, max: 4 });
  db = fromPgPool(appPool);
  redis = new Redis(VALKEY_URL, { maxRetriesPerRequest: 1 });

  const migrated = await admin.query<{ present: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM _prisma_migrations
        WHERE migration_name = '20261214150000_ceremony_rls_grants' AND finished_at IS NOT NULL
     ) AS present`,
  );
  if (migrated.rows[0]?.present !== true) {
    throw new Error(
      `Database ${ADMIN_DATABASE_URL} is missing migration 005 (ceremony_rls_grants). ` +
        'Run `DATABASE_URL=… pnpm --dir packages/db migrate:deploy` first.',
    );
  }
  const tenants = await admin.query<{ n: number }>('select count(*)::int as n from tenants');
  if ((tenants.rows[0]?.n ?? 0) < 2) {
    throw new Error('The P5-04 seed is missing (need the platform + agency tenants).');
  }

  auth = createAuthServer({
    pool: authPool,
    secret: TEST_AUTH_SECRET,
    baseUrl: APP_ORIGIN,
    trustedOrigins: [APP_ORIGIN],
    defaultTenantId: PLATFORM_TENANT,
  });
  repository = createCeremonyRepository(db, { clock, ids });
  eventsRepository = createEventRepository(db, { clock, ids });

  const owner = await signUpAndSignIn('owner');
  ownerCookie = owner.cookie;
  ownerUserId = owner.userId;
  const otherHost = await signUpAndSignIn('otherhost');
  otherHostCookie = otherHost.cookie;
  otherHostUserId = otherHost.userId;
  const otherTenant = await signUpAndSignIn('othertenant');
  otherTenantCookie = otherTenant.cookie;
  otherTenantUserId = otherTenant.userId;

  // Owner workspace + OWNER membership (same shape as tests/integration/policy.integration.test.ts).
  const ws = await admin.query<{ id: string }>(
    `insert into workspaces (id, tenant_id, kind, name, owner_user_id, created_at, updated_at)
     values (gen_random_uuid(), $1, 'PERSONAL', $2, $3, now(), now()) returning id`,
    [PLATFORM_TENANT, `P5-17 owner ${RUN}`, ownerUserId],
  );
  workspaceId = ws.rows[0]?.id ?? '';
  await admin.query(
    `insert into memberships (id, tenant_id, workspace_id, user_id, role, permissions, created_at)
     values (gen_random_uuid(), $1, $2, $3, 'OWNER', '{}', now())`,
    [PLATFORM_TENANT, workspaceId, ownerUserId],
  );

  // Another host in the same tenant (its own workspace): a valid workspace owner, not this event's.
  const ws2 = await admin.query<{ id: string }>(
    `insert into workspaces (id, tenant_id, kind, name, owner_user_id, created_at, updated_at)
     values (gen_random_uuid(), $1, 'PERSONAL', $2, $3, now(), now()) returning id`,
    [PLATFORM_TENANT, `P5-17 other ${RUN}`, otherHostUserId],
  );
  otherWorkspaceId = ws2.rows[0]?.id ?? '';
  await admin.query(
    `insert into memberships (id, tenant_id, workspace_id, user_id, role, permissions, created_at)
     values (gen_random_uuid(), $1, $2, $3, 'OWNER', '{}', now())`,
    [PLATFORM_TENANT, otherWorkspaceId, otherHostUserId],
  );

  // The third user belongs to the AGENCY tenant (the other tenant for RLS).
  await admin.query('update users set tenant_id = $1 where id = $2', [
    AGENCY_TENANT,
    otherTenantUserId,
  ]);

  const et = await admin.query<{ id: string }>(
    `insert into event_types (id, slug, name_i18n, sort, created_at)
     values (gen_random_uuid(), $1, '{"en":"Wedding"}'::jsonb, 0, now()) returning id`,
    [`p517-${RUN}`],
  );
  eventTypeId = et.rows[0]?.id ?? '';
  const event = await admin.query<{ id: string }>(
    `insert into events
       (id, tenant_id, workspace_id, owner_user_id, slug, title, event_type_id, timezone, starts_at, updated_at)
     values (gen_random_uuid(), $1, $2, $3, $4, 'P5-17 integration event', $5, 'Asia/Kolkata', $6, now())
     returning id`,
    [
      PLATFORM_TENANT,
      workspaceId,
      ownerUserId,
      `p517-event-${RUN}`,
      eventTypeId,
      '2026-12-12T14:00:00.000Z',
    ],
  );
  eventId = event.rows[0]?.id ?? '';
  const venue = await admin.query<{ id: string }>(
    `insert into venues (id, tenant_id, event_id, name, created_at)
     values (gen_random_uuid(), $1, $2, $3, now()) returning id`,
    [PLATFORM_TENANT, eventId, `P5-17 venue ${RUN}`],
  );
  venueId = venue.rows[0]?.id ?? '';
  validBody.venue = { venueId };
  expect([eventId, venueId, workspaceId, eventTypeId]).not.toContain('');
});

afterAll(async () => {
  try {
    if (createdCeremonyIds.length > 0) {
      // outbox_events.aggregate_id is text (migration 001) — compare as text[].
      await admin?.query('delete from outbox_events where aggregate_id = any($1::text[])', [
        createdCeremonyIds,
      ]);
    }
    await admin?.query('delete from idempotency_keys where scope like $1', [
      `events.ceremony.create:user:${ownerUserId}`,
    ]);
    if (guestId !== '') await admin?.query('delete from guests where id = $1', [guestId]);
    if (eventId !== '') await admin?.query('delete from events where id = $1', [eventId]);
    if (eventTypeId !== '')
      await admin?.query('delete from event_types where id = $1', [eventTypeId]);
    const workspaces = [workspaceId, otherWorkspaceId].filter((value) => value !== '');
    if (workspaces.length > 0) {
      await admin?.query('delete from memberships where workspace_id = any($1::uuid[])', [
        workspaces,
      ]);
      await admin?.query('delete from workspaces where id = any($1::uuid[])', [workspaces]);
    }
    for (const userId of [ownerUserId, otherHostUserId, otherTenantUserId]) {
      if (userId === '') continue;
      await admin?.query('delete from auth_session where user_id = $1', [userId]);
      await admin?.query('delete from auth_account where user_id = $1', [userId]);
      await admin?.query('delete from users where id = $1', [userId]);
    }
  } finally {
    redis?.disconnect();
    await appPool?.end();
    await authPool?.end();
    await admin?.end();
  }
});

describe('P5-17 ceremonies module on the real stack (PostgreSQL 17.12 + Valkey)', () => {
  it('runs on PostgreSQL 17.12 and reaches Valkey', async () => {
    const version = await admin.query<{ version: string; db: string }>(
      'select current_setting($1) as version, current_database() as db',
      ['server_version'],
    );
    console.log(`stack: PostgreSQL ${version.rows[0]?.version} db=${version.rows[0]?.db}`);
    expect(version.rows[0]?.version).toMatch(/^17\.12/);
    const pong = await redis.ping();
    expect(pong).toBe('PONG');
  });

  it('POST creates a function; the owner reads the event back; outbox row commits with it', async () => {
    const res = await post(`/v1/events/${eventId}/ceremonies`, validBody, {
      cookie: ownerCookie,
      'idempotency-key': IDEM_KEY,
      'x-request-id': REQUEST_ID,
    });

    expect(res.status).toBe(201);
    expect(res.headers.get('x-request-id')).toBe(REQUEST_ID);
    expect(res.headers.get('idempotent-replayed')).toBeNull();
    ceremonyBody = ceremonySchema.parse(await res.json());
    ceremonyId = ceremonyBody.ceremonyId;
    createdCeremonyIds.push(ceremonyId);
    ceremonyEtag = res.headers.get('etag') ?? '';
    expect(ceremonyEtag).toMatch(/^"[0-9a-f]{64}"$/);

    expect(ceremonyBody).toMatchObject({
      eventId,
      name: 'Sangeet',
      kind: 'sangeet',
      // 2026-12-12T19:30 Asia/Kolkata = 14:00Z; endsAt 23:00 = 17:30Z (API_CONVENTIONS §4).
      startsAt: localDateTimeToUtc(validBody.startsAt)?.toISOString(),
      endsAt: localDateTimeToUtc(validBody.endsAt ?? validBody.startsAt)?.toISOString(),
      venue: { venueId },
      dressCode: 'Indian festive',
      sort: 2,
    });
    expect(ceremonyBody.startsAt).toBe('2026-12-12T14:00:00.000Z');
    expect(ceremonyBody.endsAt).toBe('2026-12-12T17:30:00.000Z');

    // Read own: the GET /v1/events/{eventId} route now belongs to the P6-02 events module
    // (full event + readiness); the ceremony row above is reflected in its ceremony count.
    const readOwn = await buildApp().request(`/v1/events/${eventId}`, {
      headers: { cookie: ownerCookie },
    });
    expect(readOwn.status).toBe(200);
    const ownDetail = eventDetailSchema.parse(await readOwn.json());
    expect(ownDetail.eventId).toBe(eventId);
    expect(ownDetail.readiness.items).toContainEqual({ key: 'ceremonies', done: true });

    // The ceremony row is readable in the owner's tenant context as app_api.
    const stored = await withTenantTx(
      db,
      { tenantId: idOf<'TenantId'>(PLATFORM_TENANT), actor: SYSTEM_ACTOR, clock },
      async (tx) => {
        const r = await tx.query<{ id: string; name: string; starts_at: Date }>(
          'select id, name, starts_at from ceremonies where id = $1',
          [ceremonyId],
        );
        return r.rows[0];
      },
    );
    expect(stored?.id).toBe(ceremonyId);
    expect(stored?.starts_at.toISOString()).toBe('2026-12-12T14:00:00.000Z');

    // Outbox row in the same transaction: event.updated, ceremony aggregate, request id carried.
    const outbox = await admin.query<{
      id: string;
      tenant_id: string;
      aggregate_type: string;
      aggregate_id: string;
      event_type: string;
      event_version: number;
      payload: Record<string, unknown>;
      published_at: Date | null;
      attempts: number;
    }>(
      `select id, tenant_id, aggregate_type, aggregate_id, event_type, event_version,
              payload, published_at, attempts
         from outbox_events where aggregate_id = $1`,
      [ceremonyId],
    );
    expect(outbox.rows).toHaveLength(1);
    const row = outbox.rows[0];
    console.log(`outbox row: ${JSON.stringify(row)}`);
    expect(row).toMatchObject({
      tenant_id: PLATFORM_TENANT,
      aggregate_type: 'ceremony',
      aggregate_id: ceremonyId,
      event_type: 'event.updated',
      event_version: 1,
      published_at: null,
      attempts: 0,
    });
    expect(row?.payload).toMatchObject({
      eventId,
      ceremonyId,
      change: 'ceremony.created',
      requestId: REQUEST_ID,
    });
  });

  it('invalid input answers 400 VALIDATION_FAILED with the registry code and details.fields[]', async () => {
    const app = buildApp();

    const badZone = await post(
      `/v1/events/${eventId}/ceremonies`,
      { name: 'Mehendi', startsAt: { local: '2026-12-12T10:00', timeZone: 'No/Where' } },
      {
        cookie: ownerCookie,
        'idempotency-key': `p517-bad-zone-${RUN}`,
        'x-request-id': REQUEST_ID,
      },
    );
    expect(badZone.status).toBe(400);
    const badZoneBody = errorEnvelopeSchema.parse(await badZone.json());
    expect(badZoneBody.error.code).toBe('VALIDATION_FAILED');
    expect(badZoneBody.error.requestId).toBe(REQUEST_ID);
    expect(
      (badZoneBody.error.details?.['fields'] as { path: string }[]).map((f) => f.path),
    ).toContain('startsAt.timeZone');

    const missingName = await post(
      `/v1/events/${eventId}/ceremonies`,
      { startsAt: validBody.startsAt },
      { cookie: ownerCookie, 'idempotency-key': `p517-no-name-${RUN}` },
    );
    expect(missingName.status).toBe(400);
    expect((await errorOf(missingName)).code).toBe('VALIDATION_FAILED');

    const unknownField = await post(
      `/v1/events/${eventId}/ceremonies`,
      { ...validBody, colour: 'red' },
      { cookie: ownerCookie, 'idempotency-key': `p517-extra-${RUN}` },
    );
    expect(unknownField.status).toBe(400);
    expect((await errorOf(unknownField)).code).toBe('VALIDATION_FAILED');

    const endsBeforeStarts = await post(
      `/v1/events/${eventId}/ceremonies`,
      {
        name: 'Reception',
        startsAt: { local: '2026-12-13T19:00', timeZone: 'Asia/Kolkata' },
        endsAt: { local: '2026-12-13T18:00', timeZone: 'Asia/Kolkata' },
      },
      { cookie: ownerCookie, 'idempotency-key': `p517-ends-${RUN}` },
    );
    expect(endsBeforeStarts.status).toBe(400);
    const endsBody = errorEnvelopeSchema.parse(await endsBeforeStarts.json());
    expect(endsBody.error.code).toBe('VALIDATION_FAILED');
    expect((endsBody.error.details?.['fields'] as { path: string }[]).map((f) => f.path)).toContain(
      'endsAt',
    );

    const unknownVenue = await post(
      `/v1/events/${eventId}/ceremonies`,
      { name: 'Haldi', startsAt: validBody.startsAt, venue: { venueId: randomUUID() } },
      { cookie: ownerCookie, 'idempotency-key': `p517-venue-${RUN}` },
    );
    expect(unknownVenue.status).toBe(400);
    const venueBody = errorEnvelopeSchema.parse(await unknownVenue.json());
    expect(venueBody.error.code).toBe('VALIDATION_FAILED');
    expect(
      (venueBody.error.details?.['fields'] as { path: string }[]).map((f) => f.path),
    ).toContain('venue.venueId');

    const noIdempotencyKey = await app.request(`/v1/events/${eventId}/ceremonies`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: APP_ORIGIN, cookie: ownerCookie },
      body: JSON.stringify(validBody),
    });
    expect(noIdempotencyKey.status).toBe(400);
    const noKeyBody = errorEnvelopeSchema.parse(await noIdempotencyKey.json());
    expect(noKeyBody.error.code).toBe('VALIDATION_FAILED');
    expect(
      (noKeyBody.error.details?.['fields'] as { path: string }[]).some((f) =>
        f.path.includes('idempotency-key'),
      ),
    ).toBe(true);

    const patchNoIfMatch = await app.request(`/v1/events/${eventId}/ceremonies/${ceremonyId}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        origin: APP_ORIGIN,
        cookie: ownerCookie,
      },
      body: JSON.stringify({ name: 'Sangeet revised' }),
    });
    expect(patchNoIfMatch.status).toBe(400);
    expect((await errorOf(patchNoIfMatch)).code).toBe('VALIDATION_FAILED');

    // Nothing invalid was written.
    const count = await admin.query<{ n: number }>(
      'select count(*)::int as n from ceremonies where event_id = $1',
      [eventId],
    );
    expect(count.rows[0]?.n).toBe(1);
  });

  it('another host in the same tenant gets 403 FORBIDDEN; another tenant gets 404 NOT_FOUND', async () => {
    const app = buildApp();
    const body = { name: 'Sangeet', startsAt: validBody.startsAt };

    const otherHostCreate = await post(`/v1/events/${eventId}/ceremonies`, body, {
      cookie: otherHostCookie,
      'idempotency-key': `p517-otherhost-${RUN}`,
    });
    expect(otherHostCreate.status).toBe(403);
    expect((await errorOf(otherHostCreate)).code).toBe('FORBIDDEN');

    const otherHostPatch = await app.request(`/v1/events/${eventId}/ceremonies/${ceremonyId}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        origin: APP_ORIGIN,
        cookie: otherHostCookie,
        'if-match': ceremonyEtag,
      },
      body: JSON.stringify({ name: 'Hijacked' }),
    });
    expect(otherHostPatch.status).toBe(403);
    expect((await errorOf(otherHostPatch)).code).toBe('FORBIDDEN');

    const otherHostDelete = await app.request(`/v1/events/${eventId}/ceremonies/${ceremonyId}`, {
      method: 'DELETE',
      headers: { origin: APP_ORIGIN, cookie: otherHostCookie },
    });
    expect(otherHostDelete.status).toBe(403);

    // Different tenant: RLS returns 0 rows to the guard's lookup → uniform 404.
    const otherTenantCreate = await post(`/v1/events/${eventId}/ceremonies`, body, {
      cookie: otherTenantCookie,
      'idempotency-key': `p517-othertenant-${RUN}`,
    });
    expect(otherTenantCreate.status).toBe(404);
    expect((await errorOf(otherTenantCreate)).code).toBe('NOT_FOUND');

    const otherTenantPatch = await app.request(`/v1/events/${eventId}/ceremonies/${ceremonyId}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        origin: APP_ORIGIN,
        cookie: otherTenantCookie,
        'if-match': ceremonyEtag,
      },
      body: JSON.stringify({ name: 'Hijacked' }),
    });
    expect(otherTenantPatch.status).toBe(404);

    const otherTenantDelete = await app.request(`/v1/events/${eventId}/ceremonies/${ceremonyId}`, {
      method: 'DELETE',
      headers: { origin: APP_ORIGIN, cookie: otherTenantCookie },
    });
    expect(otherTenantDelete.status).toBe(404);

    const otherTenantRead = await app.request(`/v1/events/${eventId}`, {
      headers: { cookie: otherTenantCookie },
    });
    expect(otherTenantRead.status).toBe(404);

    // The ceremony row is untouched by every refused call.
    const still = await admin.query<{ name: string; deleted_at: Date | null }>(
      'select name, deleted_at from ceremonies where id = $1',
      [ceremonyId],
    );
    expect(still.rows[0]).toEqual({ name: 'Sangeet', deleted_at: null });
  });

  it('RLS proof as app_api: 0 rows without context and for another tenant; own tenant sees the row; staff switch widens (control)', async () => {
    const countAll = async (
      tenantId: TenantId | null,
      staffSwitch = false,
    ): Promise<{ ceremonies: number; events: number; venues: number; ticks: number } | undefined> =>
      withTenantTx(db, { tenantId, actor: SYSTEM_ACTOR, clock }, async (tx) => {
        if (staffSwitch) {
          await tx.query("select set_config('app.staff_cross_tenant', 'on', true)");
        }
        const result = await tx.query<{
          ceremonies: number;
          events: number;
          venues: number;
          ticks: number;
        }>(
          `select (select count(*)::int from ceremonies) as ceremonies,
                  (select count(*)::int from events) as events,
                  (select count(*)::int from venues) as venues,
                  (select count(*)::int from guest_ceremony_access) as ticks`,
        );
        return result.rows[0];
      });

    const platform = idOf<'TenantId'>(PLATFORM_TENANT);
    const agency = idOf<'TenantId'>(AGENCY_TENANT);

    const noContext = await countAll(null);
    console.log(`RLS no context: ${JSON.stringify(noContext)}`);
    expect(noContext).toEqual({ ceremonies: 0, events: 0, venues: 0, ticks: 0 });

    const otherTenant = await countAll(agency);
    console.log(`RLS agency tenant: ${JSON.stringify(otherTenant)}`);
    expect(otherTenant).toEqual({ ceremonies: 0, events: 0, venues: 0, ticks: 0 });

    const ownTenant = await countAll(platform);
    console.log(`RLS platform tenant: ${JSON.stringify(ownTenant)}`);
    expect(ownTenant?.ceremonies).toBeGreaterThanOrEqual(1);
    expect(ownTenant?.events).toBeGreaterThanOrEqual(1);
    expect(ownTenant?.venues).toBeGreaterThanOrEqual(1);

    // Control: the same query widens when the staff switch is on (the zeros are the policy).
    const widened = await countAll(agency, true);
    console.log(`RLS agency + staff switch: ${JSON.stringify(widened)}`);
    expect(widened?.ceremonies).toBe(ownTenant?.ceremonies);
    expect(widened?.events).toBe(ownTenant?.events);

    // Least privilege: the grant matrix of migration 005 (ceremonies slice) as extended by
    // migration 006 (P6-02 events core: events/venues INSERT+UPDATE, ceremonies SELECT for
    // the background end-scheduler) and migration 008 (P6-05 guests core: INSERT on
    // guest_ceremony_access for the per-guest function ticks — L-2). Re-measured from the
    // live catalogue.
    const privileges = await admin.query<{
      role: string;
      tbl: string;
      sel: boolean;
      ins: boolean;
      upd: boolean;
      del: boolean;
      trunc: boolean;
    }>(
      `select r.role, t.tbl,
              has_table_privilege(r.role, t.tbl, 'SELECT') as sel,
              has_table_privilege(r.role, t.tbl, 'INSERT') as ins,
              has_table_privilege(r.role, t.tbl, 'UPDATE') as upd,
              has_table_privilege(r.role, t.tbl, 'DELETE') as del,
              has_table_privilege(r.role, t.tbl, 'TRUNCATE') as trunc
         from (values ('app_api'), ('app_worker'), ('app_report')) as r(role),
              (values ('events'), ('venues'), ('ceremonies'), ('guest_ceremony_access')) as t(tbl)
        order by r.role, t.tbl`,
    );
    const priv = new Map(privileges.rows.map((row) => [`${row.role}:${row.tbl}`, row]));
    const expectPriv = (
      role: string,
      tbl: string,
      expected: { sel: boolean; ins: boolean; upd: boolean; del: boolean },
    ) => {
      const row = priv.get(`${role}:${tbl}`);
      expect(row, `${role} on ${tbl}`).toMatchObject({ ...expected, trunc: false });
    };
    expectPriv('app_api', 'events', { sel: true, ins: true, upd: true, del: false });
    expectPriv('app_api', 'venues', { sel: true, ins: true, upd: true, del: false });
    expectPriv('app_api', 'ceremonies', { sel: true, ins: true, upd: true, del: false });
    expectPriv('app_api', 'guest_ceremony_access', {
      sel: true,
      ins: true,
      upd: false,
      del: true,
    });
    // app_worker (migration 006): SELECT + UPDATE on events and SELECT on ceremonies — the
    // events.end-scheduler verbs only; nothing on venues or guest ticks.
    expectPriv('app_worker', 'events', { sel: true, ins: false, upd: true, del: false });
    expectPriv('app_worker', 'ceremonies', { sel: true, ins: false, upd: false, del: false });
    for (const tbl of ['venues', 'guest_ceremony_access']) {
      expectPriv('app_worker', tbl, { sel: false, ins: false, upd: false, del: false });
    }
    for (const tbl of ['events', 'venues', 'ceremonies', 'guest_ceremony_access']) {
      expectPriv('app_report', tbl, { sel: false, ins: false, upd: false, del: false });
    }
  });

  it('idempotency: replay returns the stored response; same key + different body is 409; relay sees the row', async () => {
    // Replay of the create from the first test (same key, same body) returns the stored response.
    const replay = await post(`/v1/events/${eventId}/ceremonies`, validBody, {
      cookie: ownerCookie,
      'idempotency-key': IDEM_KEY,
      'x-request-id': REQUEST_ID,
    });
    expect(replay.status).toBe(201);
    expect(replay.headers.get('idempotent-replayed')).toBe('true');
    expect(replay.headers.get('etag')).toBe(ceremonyEtag);
    expect(ceremonySchema.parse(await replay.json())).toEqual(ceremonyBody);

    // Same key, different body → 409 IDEMPOTENCY_KEY_REUSED (no second ceremony, no second outbox row).
    const reused = await post(
      `/v1/events/${eventId}/ceremonies`,
      { ...validBody, name: 'Different ceremony' },
      { cookie: ownerCookie, 'idempotency-key': IDEM_KEY },
    );
    expect(reused.status).toBe(409);
    expect((await errorOf(reused)).code).toBe('IDEMPOTENCY_KEY_REUSED');

    const counts = await admin.query<{ ceremonies: number; outbox: number }>(
      `select (select count(*)::int from ceremonies where event_id = $1) as ceremonies,
              (select count(*)::int from outbox_events where aggregate_id = $2) as outbox`,
      [eventId, ceremonyId],
    );
    expect(counts.rows[0]).toEqual({ ceremonies: 1, outbox: 1 });

    // The worker relay claims the unpublished row. The real publisher (worker config, no
    // routes mocked) finds no job declared for `event.updated`: it records the honest failure
    // instead of dropping the row (attempts + last_error + outbox_unrouted_total, AL-06 lag).
    const unpublishedBefore = await admin.query<{ n: number }>(
      'select count(*)::int as n from outbox_events where published_at is null',
    );
    expect(unpublishedBefore.rows[0]?.n).toBe(1);

    const metrics = createRecordingMetrics();
    const realPublisher = createOutboxPublisher({
      config: loadWorkerConfig(),
      queues: new Map<string, Queue>(),
      metrics,
      logger: createWorkerNullLogger(),
    });
    const firstPass = await relayOutboxOnce(
      db,
      { clock, ids },
      { publisher: realPublisher, limit: 500 },
    );
    expect(firstPass).toEqual({ claimed: 1, published: 0, failed: 1 });
    expect(metrics.samples).toContainEqual({
      kind: 'counter',
      name: 'worker_outbox_unrouted_total',
      value: 1,
      tags: { eventType: 'event.updated' },
    });
    const failedRow = await admin.query<{
      published_at: Date | null;
      attempts: number;
      last_error: string | null;
    }>('select published_at, attempts, last_error from outbox_events where aggregate_id = $1', [
      ceremonyId,
    ]);
    console.log(`outbox after failed publish: ${JSON.stringify(failedRow.rows[0])}`);
    expect(failedRow.rows[0]?.published_at).toBeNull();
    expect(failedRow.rows[0]?.attempts).toBe(1);
    expect(failedRow.rows[0]?.last_error).toContain('has no declared route');

    // A recording publisher then publishes the same row exactly once (published_at stamped).
    const published: string[] = [];
    const recording = {
      async publish(event: OutboxEventRow): Promise<void> {
        published.push(event.id);
      },
    };
    const secondPass = await relayOutboxOnce(
      db,
      { clock, ids },
      { publisher: recording, limit: 500 },
    );
    expect(secondPass).toEqual({ claimed: 1, published: 1, failed: 0 });
    expect(published).toHaveLength(1);
    const publishedRow = await admin.query<{ published_at: Date | null; attempts: number }>(
      'select published_at, attempts from outbox_events where aggregate_id = $1',
      [ceremonyId],
    );
    expect(publishedRow.rows[0]?.published_at).not.toBeNull();
    expect(publishedRow.rows[0]?.attempts).toBe(2);

    const thirdPass = await relayOutboxOnce(
      db,
      { clock, ids },
      { publisher: recording, limit: 500 },
    );
    expect(thirdPass).toEqual({ claimed: 0, published: 0, failed: 0 });
  });

  it('PATCH with If-Match updates; a stale ETag is 412 VERSION_MISMATCH with the current version', async () => {
    const app = buildApp();
    const patchRes = await app.request(`/v1/events/${eventId}/ceremonies/${ceremonyId}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        origin: APP_ORIGIN,
        cookie: ownerCookie,
        'if-match': ceremonyEtag,
        'x-request-id': REQUEST_ID,
      },
      body: JSON.stringify({ name: 'Sangeet (revised)', sort: 3, dressCode: null }),
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.headers.get('x-request-id')).toBe(REQUEST_ID);
    const updated = ceremonySchema.parse(await patchRes.json());
    expect(updated).toMatchObject({
      ceremonyId,
      eventId,
      name: 'Sangeet (revised)',
      sort: 3,
      dressCode: null,
      kind: 'sangeet',
      venue: { venueId },
    });
    expect(updated.startsAt).toBe('2026-12-12T14:00:00.000Z');
    const newEtag = patchRes.headers.get('etag') ?? '';
    expect(newEtag).toMatch(/^"[0-9a-f]{64}"$/);
    expect(newEtag).not.toBe(ceremonyEtag);

    // Stale If-Match (the previous ETag) → 412 VERSION_MISMATCH with the current version.
    const stale = await app.request(`/v1/events/${eventId}/ceremonies/${ceremonyId}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        origin: APP_ORIGIN,
        cookie: ownerCookie,
        'if-match': ceremonyEtag,
      },
      body: JSON.stringify({ name: 'Stale write' }),
    });
    expect(stale.status).toBe(412);
    const staleBody = errorEnvelopeSchema.parse(await stale.json());
    expect(staleBody.error.code).toBe('VERSION_MISMATCH');
    expect(staleBody.error.details).toEqual({ currentVersion: newEtag });

    const unchanged = await admin.query<{ name: string }>(
      'select name from ceremonies where id = $1',
      [ceremonyId],
    );
    expect(unchanged.rows[0]?.name).toBe('Sangeet (revised)');
    ceremonyEtag = newEtag;
  });

  it('two concurrent PATCHes with the same If-Match: exactly one 200, one 412; the row is the winner', async () => {
    // P517-01: the update transaction locks the ceremony row (SELECT … FOR UPDATE) before it
    // compares the content-hash ETag. Without the lock, both writers read the same committed
    // hash and both answered 200 in the review probe (9 of 10 rounds). Every round here sends
    // two real HTTP PATCHes with the same If-Match and asserts serialised compare-and-set.
    const app = buildApp();
    const url = `/v1/events/${eventId}/ceremonies/${ceremonyId}`;
    const rounds = 5;
    let etag = ceremonyEtag;
    const outcomes: string[] = [];

    for (let round = 1; round <= rounds; round += 1) {
      const send = (label: 'A' | 'B') =>
        app.request(url, {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            origin: APP_ORIGIN,
            cookie: ownerCookie,
            'if-match': etag,
          },
          body: JSON.stringify({ name: `Race ${round}${label}`, sort: 100 + round }),
        });

      const [first, second] = await Promise.all([send('A'), send('B')]);
      const responses = [first, second] as const;
      const statuses = responses.map((res) => res.status).sort((a, b) => a - b);
      expect(statuses, `round ${round} statuses`).toEqual([200, 412]);

      const winner = responses.find((res) => res.status === 200);
      const loser = responses.find((res) => res.status === 412);
      if (winner === undefined || loser === undefined) {
        throw new Error(`round ${round}: expected one 200 and one 412, got ${statuses.join(',')}`);
      }

      const winnerBody = ceremonySchema.parse(await winner.json());
      const winnerEtag = winner.headers.get('etag') ?? '';
      expect(winnerEtag).toMatch(/^"[0-9a-f]{64}"$/);
      expect(winnerEtag).not.toBe(etag);
      expect(winnerBody.name).toMatch(new RegExp(`^Race ${round}[AB]$`));

      const loserEnvelope = errorEnvelopeSchema.parse(await loser.json());
      expect(loserEnvelope.error.code).toBe('VERSION_MISMATCH');
      expect(loserEnvelope.error.details).toEqual({ currentVersion: winnerEtag });

      // The stored row is the winner's write; the loser wrote nothing.
      const stored = await admin.query<{ name: string; sort: number }>(
        'select name, sort from ceremonies where id = $1',
        [ceremonyId],
      );
      expect(stored.rows[0]).toEqual({ name: winnerBody.name, sort: winnerBody.sort });

      outcomes.push(`round ${round}: 200=${winnerBody.name} · 412 currentVersion=${winnerEtag}`);
      etag = winnerEtag;
    }

    console.log(
      `concurrent PATCH, same If-Match, ${rounds} rounds — exactly one 200 + one 412 each:`,
    );
    for (const outcome of outcomes) console.log(`  ${outcome}`);
    ceremonyEtag = etag;
  });

  it('DELETE soft-deletes the function and removes its guest ticks (204), then 404 on repeat', async () => {
    // A guest tick for the function, as the owner role (admin pool).
    const guest = await admin.query<{ id: string }>(
      `insert into guests (id, tenant_id, event_id, first_name, display_name, updated_at)
       values (gen_random_uuid(), $1, $2, 'Test', 'Test Guest', now()) returning id`,
      [PLATFORM_TENANT, eventId],
    );
    guestId = guest.rows[0]?.id ?? '';
    await admin.query(
      `insert into guest_ceremony_access (tenant_id, guest_id, ceremony_id)
       values ($1, $2, $3)`,
      [PLATFORM_TENANT, guestId, ceremonyId],
    );

    const app = buildApp();
    const res = await app.request(`/v1/events/${eventId}/ceremonies/${ceremonyId}`, {
      method: 'DELETE',
      headers: { origin: APP_ORIGIN, cookie: ownerCookie, 'x-request-id': REQUEST_ID },
    });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(res.headers.get('x-request-id')).toBe(REQUEST_ID);

    const row = await admin.query<{ deleted_at: Date | null }>(
      'select deleted_at from ceremonies where id = $1',
      [ceremonyId],
    );
    expect(row.rows[0]?.deleted_at).not.toBeNull();
    const ticks = await admin.query<{ n: number }>(
      'select count(*)::int as n from guest_ceremony_access where ceremony_id = $1',
      [ceremonyId],
    );
    expect(ticks.rows[0]?.n).toBe(0);

    // Repeat: the function is gone → uniform 404.
    const repeat = await app.request(`/v1/events/${eventId}/ceremonies/${ceremonyId}`, {
      method: 'DELETE',
      headers: { origin: APP_ORIGIN, cookie: ownerCookie },
    });
    expect(repeat.status).toBe(404);
    expect((await errorOf(repeat)).code).toBe('NOT_FOUND');

    // The event itself is untouched.
    const eventStill = await app.request(`/v1/events/${eventId}`, {
      headers: { cookie: ownerCookie },
    });
    expect(eventStill.status).toBe(200);
  });
});
