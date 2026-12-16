import { randomUUID } from 'node:crypto';
import { createApp } from '@inv/api';
import {
  errorEnvelopeSchema,
  guestCeremonyTicksSchema,
  guestListResponseSchema,
  guestSchema,
  type CreateGuestRequest,
  type Guest,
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
import { createGuestsRepository } from '../../apps/api/src/modules/guests/repository.ts';

/**
 * P6-05 — guests core on the real local stack: PostgreSQL 17.12 `ih_p505` (migrations
 * 001–008 + seed) as `app_api` and `app_dev`, Valkey 9.0.6 reachable, Better Auth sessions,
 * the real policy guard, the real repository (migration-008 RLS tenant context per
 * transaction) and the worker's outbox relay.
 *
 * What is proven, end to end:
 *  - POST /guests: E.164 normalisation through HTTP (FR-GST-06), name split, find-or-create
 *    group, ceremony ticks, `guest.added` outbox row, idempotent replay / 409 reuse;
 *  - duplicate detection: same phone (any national format) → 409 DUPLICATE with the existing
 *    guest id, same normalised name + group → 409 DUPLICATE field name, same phone in another
 *    event allowed, soft-deleted phone allowed again, null phone never dedupes;
 *  - the migration-008 partial unique index `guests_event_phone_unique` (exact definition,
 *    `app_api` direct duplicate INSERT → SQLSTATE 23505 on that index, NULL and soft-deleted
 *    rows unconstrained), two concurrent creates of one phone → one 201 + one 409, and a
 *    writer outside the advisory lock that wins the race → the loser's 23505 maps to the
 *    same 409 DUPLICATE with the existing id;
 *  - GET list: no token fields, q / filter[status] / filter[group] / filter[ceremony] / sort
 *    / keyset cursor;
 *  - PATCH with content-hash ETag + If-Match (412 VERSION_MISMATCH with currentVersion; 5
 *    concurrent rounds → exactly one 200 and one 412, the winner's row stored);
 *  - DELETE soft delete (`deleted_at` + `status REMOVED`, ticks removed, list excludes,
 *    repeat 404, phone reusable) and bulk delete (`{deleted}`, replay, skipped ids);
 *  - PUT ceremonies (complete tick-set replace, idempotent) and POST guests:set-ceremonies
 *    (bulk add/remove, `{updated}` = guests whose ticks changed);
 *  - cross-tenant 404 / same-tenant other-host 403 / 401; RLS 0 rows for another tenant and
 *    for no context; staff switch widens; WITH CHECK refuses a cross-tenant INSERT (42501);
 *    the migration-008 grant matrix measured from the catalogue;
 *  - the worker relay routes `guest.added` to `localization.transliterate` and records the
 *    honest unrouted failure for `guest.removed` (no declared route yet; P6-06 adds it).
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
const REQUEST_ID = '01900000-0000-7000-8000-0000000009ab';

const clock = new SystemClock();
const ids: IdGenerator = createIdGenerator(clock);
const SYSTEM_ACTOR: Actor = { type: 'system', job: 'p605-guests-integration' };

let admin: Pool;
let authPool: Pool;
let appPool: Pool;
let db: SqlPool;
let redis: Redis;
let auth: AuthHandler;
let guestsRepository: ReturnType<typeof createGuestsRepository>;
let eventsRepository: ReturnType<typeof createEventRepository>;
let ceremoniesRepository: ReturnType<typeof createCeremonyRepository>;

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
let eventMain2 = '';
let eventList = '';
let eventBulk = '';
let c1 = '';
let c2 = '';
let c3 = '';
let c4 = '';
let c5 = '';

let guestAshaId = '';
let guestAshaEtag = '';
let guestAsha: Guest | null = null;
let guestNoGroupId = '';
let guestOtherEventId = '';

const createdGuestIds: string[] = [];

function buildApp() {
  return createApp({
    clock,
    logger: createNullLogger(),
    settings: null,
    probes: {},
    auth,
    resolvePrincipal: createUserPrincipalResolver(authPool),
    events: eventsRepository,
    ceremonies: ceremoniesRepository,
    guests: guestsRepository,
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

function patch(path: string, body: unknown, headers: Record<string, string> = {}) {
  return buildApp().request(path, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', origin: APP_ORIGIN, ...headers },
    body: JSON.stringify(body),
  });
}

function put(path: string, body: unknown, headers: Record<string, string> = {}) {
  return buildApp().request(path, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', origin: APP_ORIGIN, ...headers },
    body: JSON.stringify(body),
  });
}

async function errorOf(res: Response) {
  const envelope = errorEnvelopeSchema.parse(await res.json());
  return envelope.error;
}

async function signUpAndSignIn(label: string) {
  const email = `p605-${label}-${RUN}@example.invalid`;
  const signup = await post('/v1/auth/sign-up/email', {
    email,
    password: PASSWORD,
    name: `P6-05 ${label}`,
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

async function adminCreateGuest(
  event: string,
  input: { name: string; phone?: string; ceremonyIds?: string[] },
): Promise<string> {
  const res = await post(
    `/v1/events/${event}/guests`,
    {
      name: input.name,
      ...(input.phone === undefined ? {} : { phone: input.phone }),
      ...(input.ceremonyIds === undefined ? {} : { ceremonyIds: input.ceremonyIds }),
    },
    { cookie: ownerCookie, 'idempotency-key': `p605-setup-${randomUUID()}` },
  );
  expect(res.status).toBe(201);
  const guest = guestSchema.parse(await res.json());
  createdGuestIds.push(guest.guestId);
  return guest.guestId;
}

beforeAll(async () => {
  admin = new Pool({ connectionString: ADMIN_DATABASE_URL, max: 4 });
  await admin.query('select 1');
  authPool = new Pool({ connectionString: APP_DATABASE_URL, max: 4 });
  appPool = new Pool({ connectionString: APP_DATABASE_URL, max: 6 });
  db = fromPgPool(appPool);
  redis = new Redis(VALKEY_URL, { maxRetriesPerRequest: 1 });

  const migrated = await admin.query<{ present: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM _prisma_migrations
        WHERE migration_name = '20261216180000_guests_core_grants' AND finished_at IS NOT NULL
     ) AS present`,
  );
  if (migrated.rows[0]?.present !== true) {
    throw new Error(
      `Database ${ADMIN_DATABASE_URL} is missing migration 008 (guests_core_grants). ` +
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
  guestsRepository = createGuestsRepository(db, { clock, ids });
  eventsRepository = createEventRepository(db, { clock, ids });
  ceremoniesRepository = createCeremonyRepository(db, { clock, ids });

  const owner = await signUpAndSignIn('owner');
  ownerCookie = owner.cookie;
  ownerUserId = owner.userId;
  const otherHost = await signUpAndSignIn('otherhost');
  otherHostCookie = otherHost.cookie;
  otherHostUserId = otherHost.userId;
  const otherTenant = await signUpAndSignIn('othertenant');
  otherTenantCookie = otherTenant.cookie;
  otherTenantUserId = otherTenant.userId;

  const ws = await admin.query<{ id: string }>(
    `insert into workspaces (id, tenant_id, kind, name, owner_user_id, created_at, updated_at)
     values (gen_random_uuid(), $1, 'PERSONAL', $2, $3, now(), now()) returning id`,
    [PLATFORM_TENANT, `P6-05 owner ${RUN}`, ownerUserId],
  );
  workspaceId = ws.rows[0]?.id ?? '';
  await admin.query(
    `insert into memberships (id, tenant_id, workspace_id, user_id, role, permissions, created_at)
     values (gen_random_uuid(), $1, $2, $3, 'OWNER', '{}', now())`,
    [PLATFORM_TENANT, workspaceId, ownerUserId],
  );
  const ws2 = await admin.query<{ id: string }>(
    `insert into workspaces (id, tenant_id, kind, name, owner_user_id, created_at, updated_at)
     values (gen_random_uuid(), $1, 'PERSONAL', $2, $3, now(), now()) returning id`,
    [PLATFORM_TENANT, `P6-05 other ${RUN}`, otherHostUserId],
  );
  otherWorkspaceId = ws2.rows[0]?.id ?? '';
  await admin.query(
    `insert into memberships (id, tenant_id, workspace_id, user_id, role, permissions, created_at)
     values (gen_random_uuid(), $1, $2, $3, 'OWNER', '{}', now())`,
    [PLATFORM_TENANT, otherWorkspaceId, otherHostUserId],
  );
  await admin.query('update users set tenant_id = $1 where id = $2', [
    AGENCY_TENANT,
    otherTenantUserId,
  ]);

  const et = await admin.query<{ id: string }>(
    `insert into event_types (id, slug, name_i18n, sort, created_at)
     values (gen_random_uuid(), $1, '{"en":"Wedding"}'::jsonb, 0, now()) returning id`,
    [`p605-${RUN}`],
  );
  eventTypeId = et.rows[0]?.id ?? '';

  const mkEvent = async (slugSuffix: string): Promise<string> => {
    const ev = await admin.query<{ id: string }>(
      `insert into events
         (id, tenant_id, workspace_id, owner_user_id, slug, title, event_type_id, timezone, starts_at, updated_at)
       values (gen_random_uuid(), $1, $2, $3, $4, 'P6-05 integration event', $5, 'Asia/Kolkata', $6, now())
       returning id`,
      [
        PLATFORM_TENANT,
        workspaceId,
        ownerUserId,
        `p605-${slugSuffix}-${RUN}`,
        eventTypeId,
        '2026-12-20T14:00:00.000Z',
      ],
    );
    return ev.rows[0]?.id ?? '';
  };
  eventId = await mkEvent('main');
  eventMain2 = await mkEvent('main2');
  eventList = await mkEvent('list');
  eventBulk = await mkEvent('bulk');

  const mkCeremony = async (event: string, name: string): Promise<string> => {
    const cer = await admin.query<{ id: string }>(
      `insert into ceremonies (id, tenant_id, event_id, name, starts_at, sort, created_at)
       values (gen_random_uuid(), $1, $2, $3, $4, 0, now()) returning id`,
      [PLATFORM_TENANT, event, name, '2026-12-20T14:00:00.000Z'],
    );
    return cer.rows[0]?.id ?? '';
  };
  c1 = await mkCeremony(eventId, 'Mehendi');
  c2 = await mkCeremony(eventId, 'Sangeet');
  c3 = await mkCeremony(eventList, 'Haldi');
  c4 = await mkCeremony(eventBulk, 'Wedding');
  c5 = await mkCeremony(eventBulk, 'Reception');
  expect([
    ownerUserId,
    workspaceId,
    otherWorkspaceId,
    eventTypeId,
    eventId,
    eventMain2,
    eventList,
    eventBulk,
    c1,
    c2,
    c3,
    c4,
    c5,
  ]).not.toContain('');
});

afterAll(async () => {
  try {
    const eventIds = [eventId, eventMain2, eventList, eventBulk].filter((value) => value !== '');
    if (eventIds.length > 0) {
      const idsInEvents = await admin?.query<{ id: string }>(
        'select id from guests where event_id = any($1::uuid[])',
        [eventIds],
      );
      const guestIds = (idsInEvents?.rows ?? []).map((row) => row.id);
      for (const id of [...guestIds, ...createdGuestIds]) {
        if (!guestIds.includes(id)) guestIds.push(id);
      }
      if (guestIds.length > 0) {
        await admin?.query('delete from outbox_events where aggregate_id = any($1::text[])', [
          guestIds,
        ]);
        await admin?.query('delete from guest_ceremony_access where guest_id = any($1::uuid[])', [
          guestIds,
        ]);
      }
      const scopes = [ownerUserId, otherHostUserId].flatMap((userId) => [
        `guests.create:user:${userId}`,
        `guests.bulk_delete:user:${userId}`,
        `guests.set_ceremonies:user:${userId}`,
      ]);
      await admin?.query('delete from idempotency_keys where scope = any($1::text[])', [scopes]);
      await admin?.query('delete from guests where event_id = any($1::uuid[])', [eventIds]);
      await admin?.query('delete from guest_groups where event_id = any($1::uuid[])', [eventIds]);
      await admin?.query('delete from ceremonies where event_id = any($1::uuid[])', [eventIds]);
      await admin?.query('delete from events where id = any($1::uuid[])', [eventIds]);
    }
    if (eventTypeId !== '') {
      await admin?.query('delete from event_types where id = $1', [eventTypeId]);
    }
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

describe('P6-05 guests module on the real stack (PostgreSQL 17.12 + Valkey)', () => {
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

  it('POST creates a guest: E.164 phone, name split, group, ceremony ticks and the guest.added outbox row', async () => {
    const body: CreateGuestRequest = {
      name: 'Asha Sharma',
      phone: '98765 43210',
      email: 'Asha@Example.invalid',
      group: 'Family',
      ceremonyIds: [c1],
      notes: 'Vegetarian',
    };
    const res = await post(`/v1/events/${eventId}/guests`, body, {
      cookie: ownerCookie,
      'idempotency-key': `p605-create-${RUN}`,
      'x-request-id': REQUEST_ID,
    });
    expect(res.status).toBe(201);
    expect(res.headers.get('x-request-id')).toBe(REQUEST_ID);
    expect(res.headers.get('idempotent-replayed')).toBeNull();
    guestAsha = guestSchema.parse(await res.json());
    guestAshaId = guestAsha.guestId;
    createdGuestIds.push(guestAshaId);
    guestAshaEtag = res.headers.get('etag') ?? '';
    expect(guestAshaEtag).toMatch(/^"[0-9a-f]{64}"$/);

    expect(guestAsha).toMatchObject({
      eventId,
      name: 'Asha Sharma',
      phone: '+919876543210',
      email: 'Asha@Example.invalid',
      group: { name: 'Family' },
      status: 'ACTIVE',
      source: 'MANUAL',
      notes: 'Vegetarian',
      ceremonyIds: [c1],
    });
    expect(guestAsha.group?.groupId).toBeTruthy();

    // The stored row: first/last/display split, E.164 phone, ACTIVE/MANUAL, group linked.
    const stored = await admin.query<{
      first_name: string;
      last_name: string | null;
      display_name: string;
      phone_e164: string;
      status: string;
      source: string;
      group_id: string;
      group_name: string;
      group_kind: string;
    }>(
      `select g.first_name, g.last_name, g.display_name, g.phone_e164, g.status, g.source,
              g.group_id, gr.name as group_name, gr.kind as group_kind
         from guests g join guest_groups gr on gr.id = g.group_id
        where g.id = $1`,
      [guestAshaId],
    );
    expect(stored.rows[0]).toEqual({
      first_name: 'Asha',
      last_name: 'Sharma',
      display_name: 'Asha Sharma',
      phone_e164: '+919876543210',
      status: 'ACTIVE',
      source: 'MANUAL',
      group_id: guestAsha.group?.groupId,
      group_name: 'Family',
      group_kind: 'CUSTOM',
    });

    const ticks = await admin.query<{ ceremony_id: string }>(
      'select ceremony_id from guest_ceremony_access where guest_id = $1',
      [guestAshaId],
    );
    expect(ticks.rows.map((row) => row.ceremony_id)).toEqual([c1]);

    // Outbox row committed in the same transaction: guest.added, guest aggregate, request id.
    const outbox = await admin.query<{
      tenant_id: string;
      aggregate_type: string;
      aggregate_id: string;
      event_type: string;
      event_version: number;
      payload: Record<string, unknown>;
      published_at: Date | null;
      attempts: number;
    }>(
      `select tenant_id, aggregate_type, aggregate_id, event_type, event_version, payload,
              published_at, attempts
         from outbox_events where aggregate_id = $1`,
      [guestAshaId],
    );
    expect(outbox.rows).toHaveLength(1);
    expect(outbox.rows[0]).toMatchObject({
      tenant_id: PLATFORM_TENANT,
      aggregate_type: 'guest',
      aggregate_id: guestAshaId,
      event_type: 'guest.added',
      event_version: 1,
      published_at: null,
      attempts: 0,
    });
    expect(outbox.rows[0]?.payload).toMatchObject({
      eventId,
      guestId: guestAshaId,
      requestId: REQUEST_ID,
    });
  });

  it('idempotency: replay returns the stored response; same key + different body is 409; relay routes guest.added to localization.transliterate', async () => {
    const body: CreateGuestRequest = {
      name: 'Asha Sharma',
      phone: '98765 43210',
      email: 'Asha@Example.invalid',
      group: 'Family',
      ceremonyIds: [c1],
      notes: 'Vegetarian',
    };
    const replay = await post(`/v1/events/${eventId}/guests`, body, {
      cookie: ownerCookie,
      'idempotency-key': `p605-create-${RUN}`,
      'x-request-id': REQUEST_ID,
    });
    expect(replay.status).toBe(201);
    expect(replay.headers.get('idempotent-replayed')).toBe('true');
    expect(replay.headers.get('etag')).toBe(guestAshaEtag);
    expect(guestSchema.parse(await replay.json())).toEqual(guestAsha);

    const reused = await post(
      `/v1/events/${eventId}/guests`,
      { ...body, name: 'Different guest' },
      { cookie: ownerCookie, 'idempotency-key': `p605-create-${RUN}` },
    );
    expect(reused.status).toBe(409);
    expect((await errorOf(reused)).code).toBe('IDEMPOTENCY_KEY_REUSED');

    const counts = await admin.query<{ guests: number; outbox: number }>(
      `select (select count(*)::int from guests where id = $1::uuid) as guests,
              (select count(*)::int from outbox_events where aggregate_id = $1::text) as outbox`,
      [guestAshaId],
    );
    expect(counts.rows[0]).toEqual({ guests: 1, outbox: 1 });

    // Relay: guest.added has a declared route (worker.json) → a job lands on `localization`.
    const added: { name: string; data: unknown; opts: unknown }[] = [];
    const fakeLocalizationQueue = {
      add: async (name: string, data: unknown, opts: unknown) => {
        added.push({ name, data, opts });
        return { id: (opts as { jobId?: string } | undefined)?.jobId ?? name };
      },
    } as unknown as Queue;
    const metrics = createRecordingMetrics();
    const publisher = createOutboxPublisher({
      config: loadWorkerConfig(),
      queues: new Map<string, Queue>([['localization', fakeLocalizationQueue]]),
      metrics,
      logger: createWorkerNullLogger(),
    });
    const relayResult = await relayOutboxOnce(db, { clock, ids }, { publisher, limit: 500 });
    console.log(`relay pass: ${JSON.stringify(relayResult)}`);
    expect(relayResult.claimed).toBeGreaterThanOrEqual(1);

    const ourJob = added.find((job) => job.name === 'localization.transliterate');
    expect(ourJob).toBeDefined();
    expect((ourJob?.opts as { jobId?: string } | undefined)?.jobId).toMatch(
      /^[0-9a-f-]+\.localization\.transliterate$/,
    );
    expect(
      (ourJob?.data as { data?: { eventType?: string; aggregateId?: string } }).data,
    ).toMatchObject({ eventType: 'guest.added', aggregateType: 'guest', aggregateId: guestAshaId });

    const outboxAfter = await admin.query<{ published_at: Date | null; last_error: string | null }>(
      'select published_at, last_error from outbox_events where aggregate_id = $1',
      [guestAshaId],
    );
    expect(outboxAfter.rows[0]?.published_at).not.toBeNull();
    expect(outboxAfter.rows[0]?.last_error).toBeNull();
  });

  it('invalid phones are rejected 400 VALIDATION_FAILED on field phone and write nothing', async () => {
    for (const phone of ['12345', 'abc', '987654321', '+91 00000 00000']) {
      const res = await post(
        `/v1/events/${eventId}/guests`,
        { name: `Bad Phone ${randomUUID().slice(0, 6)}`, phone },
        { cookie: ownerCookie, 'idempotency-key': `p605-badphone-${randomUUID()}` },
      );
      expect(res.status, `phone ${phone}`).toBe(400);
      const error = await errorOf(res);
      expect(error.code).toBe('VALIDATION_FAILED');
      expect(
        (error.details?.['fields'] as { path: string }[]).map((field) => field.path),
      ).toContain('phone');
    }
    const rows = await admin.query<{ n: number }>(
      "select count(*)::int as n from guests where event_id = $1 and display_name like 'Bad Phone%'",
      [eventId],
    );
    expect(rows.rows[0]?.n).toBe(0);

    const unknownField = await post(
      `/v1/events/${eventId}/guests`,
      { name: 'Extra Field', token: 'forged' },
      { cookie: ownerCookie, 'idempotency-key': `p605-extra-${randomUUID()}` },
    );
    expect(unknownField.status).toBe(400);
  });

  it('duplicate detection: phone (any format) → 409 DUPLICATE existingGuestId; name+group → 409; other event / deleted / null phone allowed', async () => {
    for (const phone of ['+91-9876543210', '09876543210', '+91 98765 43210']) {
      const res = await post(
        `/v1/events/${eventId}/guests`,
        { name: `Dup Phone ${randomUUID().slice(0, 6)}`, phone },
        { cookie: ownerCookie, 'idempotency-key': `p605-dup-${randomUUID()}` },
      );
      expect(res.status, `phone ${phone}`).toBe(409);
      const error = await errorOf(res);
      expect(error.code).toBe('DUPLICATE');
      expect(error.details).toEqual({
        field: 'phone',
        existingGuestId: guestAshaId,
      });
    }

    // Same normalised name + same group (case/whitespace-insensitive group match).
    const nameDup = await post(
      `/v1/events/${eventId}/guests`,
      { name: '  asha   SHARMA ', group: 'family' },
      { cookie: ownerCookie, 'idempotency-key': `p605-namedup-${randomUUID()}` },
    );
    expect(nameDup.status).toBe(409);
    expect((await errorOf(nameDup)).details).toEqual({
      field: 'name',
      existingGuestId: guestAshaId,
    });

    // Same name, no group → a different (name, group) pair, allowed.
    const noGroup = await post(
      `/v1/events/${eventId}/guests`,
      { name: 'Asha Sharma' },
      { cookie: ownerCookie, 'idempotency-key': `p605-nogroup-${randomUUID()}` },
    );
    expect(noGroup.status).toBe(201);
    const noGroupGuest = guestSchema.parse(await noGroup.json());
    guestNoGroupId = noGroupGuest.guestId;
    createdGuestIds.push(guestNoGroupId);
    expect(noGroupGuest.group).toBeNull();
    expect(noGroupGuest.phone).toBeNull();

    // The same phone in another event of the same host is a different event's guest → allowed.
    const otherEvent = await post(
      `/v1/events/${eventMain2}/guests`,
      { name: 'Asha Other Event', phone: '98765 43210' },
      { cookie: ownerCookie, 'idempotency-key': `p605-otherevent-${randomUUID()}` },
    );
    expect(otherEvent.status).toBe(201);
    const otherEventGuest = guestSchema.parse(await otherEvent.json());
    guestOtherEventId = otherEventGuest.guestId;
    createdGuestIds.push(guestOtherEventId);

    // Null phones never collide with each other.
    const noPhoneOne = await post(
      `/v1/events/${eventId}/guests`,
      { name: 'No Phone One' },
      { cookie: ownerCookie, 'idempotency-key': `p605-nophone1-${randomUUID()}` },
    );
    expect(noPhoneOne.status).toBe(201);
    createdGuestIds.push(guestSchema.parse(await noPhoneOne.json()).guestId);
    const noPhoneTwo = await post(
      `/v1/events/${eventId}/guests`,
      { name: 'No Phone Two' },
      { cookie: ownerCookie, 'idempotency-key': `p605-nophone2-${randomUUID()}` },
    );
    expect(noPhoneTwo.status).toBe(201);
    createdGuestIds.push(guestSchema.parse(await noPhoneTwo.json()).guestId);
  });

  it('migration 008 partial unique index guests_event_phone_unique: exact definition, app_api direct duplicate INSERT → 23505, NULL and soft-deleted rows unconstrained', async () => {
    const index = await admin.query<{ indexdef: string }>(
      `select indexdef from pg_indexes
        where schemaname = 'public' and tablename = 'guests'
          and indexname = 'guests_event_phone_unique'`,
    );
    expect(index.rows).toHaveLength(1);
    expect(index.rows[0]?.indexdef).toBe(
      'CREATE UNIQUE INDEX guests_event_phone_unique ON public.guests USING btree (event_id, phone_e164) WHERE ((phone_e164 IS NOT NULL) AND (deleted_at IS NULL))',
    );

    const indexPhoneOne = ['+91', '9000000101'].join('');
    const indexPhoneTwo = ['+91', '9000000102'].join('');
    const client = await appPool.connect();
    try {
      await client.query('BEGIN');
      await client.query("select set_config('app.tenant_id', $1, true)", [PLATFORM_TENANT]);

      // First direct INSERT as app_api — the API's advisory lock and pre-check are not involved.
      const first = await client.query<{ id: string }>(
        `insert into guests (id, tenant_id, event_id, first_name, display_name, phone_e164, updated_at)
         values (gen_random_uuid(), $1, $2, 'Index Probe', 'Index Probe One', $3, now()) returning id`,
        [PLATFORM_TENANT, eventId, indexPhoneOne],
      );
      expect(first.rows[0]?.id).toBeTruthy();

      // Second direct INSERT of the same phone: the database index itself answers 23505.
      await expect(
        client.query(
          `insert into guests (id, tenant_id, event_id, first_name, display_name, phone_e164, updated_at)
           values (gen_random_uuid(), $1, $2, 'Index Probe', 'Index Probe Two', $3, now())`,
          [PLATFORM_TENANT, eventId, indexPhoneOne],
        ),
      ).rejects.toMatchObject({ code: '23505', constraint: 'guests_event_phone_unique' });
      await client.query('ROLLBACK');

      // Partial predicate: NULL phones never collide and a soft-deleted guest's phone is reusable.
      await client.query('BEGIN');
      await client.query("select set_config('app.tenant_id', $1, true)", [PLATFORM_TENANT]);
      const live = await client.query<{ id: string }>(
        `insert into guests (id, tenant_id, event_id, first_name, display_name, phone_e164, updated_at)
         values (gen_random_uuid(), $1, $2, 'Index Probe', 'Index Probe Live', $3, now()) returning id`,
        [PLATFORM_TENANT, eventId, indexPhoneTwo],
      );
      const liveId = live.rows[0]?.id ?? '';
      expect(liveId).toBeTruthy();
      const softDeleted = await client.query(
        `update guests set deleted_at = now(), status = 'REMOVED' where id = $1`,
        [liveId],
      );
      expect(softDeleted.rowCount).toBe(1);
      const reused = await client.query<{ id: string }>(
        `insert into guests (id, tenant_id, event_id, first_name, display_name, phone_e164, updated_at)
         values (gen_random_uuid(), $1, $2, 'Index Probe', 'Index Probe Reused', $3, now()) returning id`,
        [PLATFORM_TENANT, eventId, indexPhoneTwo],
      );
      expect(reused.rows[0]?.id).toBeTruthy();
      expect(reused.rows[0]?.id).not.toBe(liveId);
      for (const label of ['Null One', 'Null Two']) {
        const noPhone = await client.query<{ id: string }>(
          `insert into guests (id, tenant_id, event_id, first_name, display_name, phone_e164, updated_at)
           values (gen_random_uuid(), $1, $2, 'Index Probe', $3, null, now()) returning id`,
          [PLATFORM_TENANT, eventId, `Index Probe ${label}`],
        );
        expect(noPhone.rows[0]?.id).toBeTruthy();
      }
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  it('two concurrent creates with the same phone: exactly one 201 and one 409 DUPLICATE with the winner id, one row', async () => {
    const app = buildApp();
    for (let round = 1; round <= 3; round += 1) {
      const phone = `98000${10000 + round}`;
      const e164 = `+91${phone}`;
      const url = `/v1/events/${eventId}/guests`;
      const create = (label: 'A' | 'B') =>
        app.request(url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: APP_ORIGIN,
            cookie: ownerCookie,
            'idempotency-key': `p605-race-${round}-${label}-${RUN}`,
          },
          body: JSON.stringify({ name: `Race Guest ${round} ${label}`, phone }),
        });
      const [a, b] = await Promise.all([create('A'), create('B')]);
      const statuses = [a.status, b.status].sort((x, y) => x - y);
      expect(statuses, `round ${round} statuses`).toEqual([201, 409]);

      const winner = a.status === 201 ? a : b;
      const loser = a.status === 409 ? a : b;
      const winnerGuest = guestSchema.parse(await winner.json());
      createdGuestIds.push(winnerGuest.guestId);
      const error = await errorOf(loser);
      expect(error.code).toBe('DUPLICATE');
      expect(error.details).toEqual({ field: 'phone', existingGuestId: winnerGuest.guestId });

      const rows = await admin.query<{ n: number }>(
        `select count(*)::int as n from guests
          where event_id = $1 and phone_e164 = $2 and deleted_at is null`,
        [eventId, e164],
      );
      expect(rows.rows[0]?.n, `round ${round} rows`).toBe(1);
    }
  });

  it('23505 on guests_event_phone_unique from a writer outside the advisory lock is mapped to 409 DUPLICATE with the existing id', async () => {
    const phone = ['+91', '9000000150'].join('');
    const direct = await admin.connect();
    let committed = false;
    try {
      await direct.query('BEGIN');
      const inserted = await direct.query<{ id: string }>(
        `insert into guests (id, tenant_id, event_id, first_name, display_name, phone_e164, updated_at)
         values (gen_random_uuid(), $1, $2, 'Direct', 'Direct Writer', $3, now()) returning id`,
        [PLATFORM_TENANT, eventId, phone],
      );
      const directId = inserted.rows[0]?.id ?? '';
      expect(directId).not.toBe('');

      const responsePromise = Promise.resolve(
        post(
          `/v1/events/${eventId}/guests`,
          { name: 'HTTP Loses The Race', phone: '90000 00150' },
          { cookie: ownerCookie, 'idempotency-key': `p605-23505-${RUN}` },
        ),
      );

      // The direct row is uncommitted, so the API's pre-check cannot see it: the API
      // transaction passes the pre-check and blocks on the unique-index entry until COMMIT.
      const early = await Promise.race([
        responsePromise,
        new Promise<'pending'>((resolve) => setTimeout(() => resolve('pending'), 400)),
      ]);
      expect(early).toBe('pending');

      await direct.query('COMMIT');
      committed = true;
      const res = await responsePromise;
      expect(res.status).toBe(409);
      const error = await errorOf(res);
      expect(error.code).toBe('DUPLICATE');
      expect(error.details).toEqual({ field: 'phone', existingGuestId: directId });
      const rows = await admin.query<{ n: number }>(
        `select count(*)::int as n from guests
          where event_id = $1 and phone_e164 = $2 and deleted_at is null`,
        [eventId, phone],
      );
      expect(rows.rows[0]?.n).toBe(1);
    } finally {
      if (!committed) await direct.query('ROLLBACK').catch(() => undefined);
      direct.release();
    }
  });

  it('PATCH with If-Match: 400 without the header, 412 stale, 200 new ETag; name/phone/group/notes edits; duplicate phone on PATCH is 409', async () => {
    // Missing If-Match → 400 at the edge.
    const noHeader = await buildApp().request(`/v1/events/${eventId}/guests/${guestNoGroupId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', origin: APP_ORIGIN, cookie: ownerCookie },
      body: JSON.stringify({ notes: 'x' }),
    });
    expect(noHeader.status).toBe(400);

    // A wrong If-Match on Asha → 412 with the current content-hash ETag.
    const wrong = await patch(
      `/v1/events/${eventId}/guests/${guestAshaId}`,
      { notes: 'wrong etag' },
      {
        cookie: ownerCookie,
        'if-match': '"0000000000000000000000000000000000000000000000000000000000000000"',
      },
    );
    expect(wrong.status).toBe(412);
    const wrongError = await errorOf(wrong);
    expect(wrongError.code).toBe('VERSION_MISMATCH');
    expect(wrongError.details).toEqual({ currentVersion: guestAshaEtag });

    // Correct If-Match: name change updates display_name and the first/last split; notes set.
    const updatedRes = await patch(
      `/v1/events/${eventId}/guests/${guestAshaId}`,
      { name: 'Asha Sharma-Rao', notes: 'VIP' },
      { cookie: ownerCookie, 'if-match': guestAshaEtag },
    );
    expect(updatedRes.status).toBe(200);
    const updated = guestSchema.parse(await updatedRes.json());
    const updatedEtag = updatedRes.headers.get('etag') ?? '';
    expect(updatedEtag).toMatch(/^"[0-9a-f]{64}"$/);
    expect(updatedEtag).not.toBe(guestAshaEtag);
    expect(updated).toMatchObject({ name: 'Asha Sharma-Rao', notes: 'VIP' });
    expect(updated.phone).toBe('+919876543210');

    const nameRow = await admin.query<{ first_name: string; last_name: string }>(
      'select first_name, last_name from guests where id = $1',
      [guestAshaId],
    );
    expect(nameRow.rows[0]).toEqual({ first_name: 'Asha', last_name: 'Sharma-Rao' });

    // The old ETag is now stale → 412 with the new current version.
    const stale = await patch(
      `/v1/events/${eventId}/guests/${guestAshaId}`,
      { notes: 'stale write' },
      { cookie: ownerCookie, 'if-match': guestAshaEtag },
    );
    expect(stale.status).toBe(412);
    expect((await errorOf(stale)).details).toEqual({ currentVersion: updatedEtag });
    guestAshaEtag = updatedEtag;

    // Phone normalisation on PATCH (international format) + group clear.
    const phoneRes = await patch(
      `/v1/events/${eventId}/guests/${guestAshaId}`,
      { phone: '+44 20 7946 0958', group: null },
      { cookie: ownerCookie, 'if-match': guestAshaEtag },
    );
    expect(phoneRes.status).toBe(200);
    const phoneGuest = guestSchema.parse(await phoneRes.json());
    expect(phoneGuest.phone).toBe('+442079460958');
    expect(phoneGuest.group).toBeNull();
    guestAshaEtag = phoneRes.headers.get('etag') ?? '';

    // PATCH a phone that already belongs to another guest of the event → 409 DUPLICATE.
    const noGroupRes = await buildApp().request(`/v1/events/${eventId}/guests/${guestNoGroupId}`, {
      headers: { cookie: ownerCookie },
    });
    expect(noGroupRes.status).toBe(404); // there is no single-guest GET (catalogue G8)
    const ownPhone = await patch(
      `/v1/events/${eventId}/guests/${guestNoGroupId}`,
      { phone: '9876543210' },
      { cookie: ownerCookie, 'if-match': '"abc"' },
    );
    expect(ownPhone.status).toBe(412);
    const currentNoGroupEtag = (await errorOf(ownPhone)).details?.['currentVersion'];
    expect(typeof currentNoGroupEtag).toBe('string');
    const noGroupPatched = await patch(
      `/v1/events/${eventId}/guests/${guestNoGroupId}`,
      { phone: '9876543210' },
      { cookie: ownerCookie, 'if-match': String(currentNoGroupEtag) },
    );
    expect(noGroupPatched.status).toBe(200);
    expect(guestSchema.parse(await noGroupPatched.json()).phone).toBe('+919876543210');

    // Asha's phone is now '+442079460958' — no collision with No Group. Give No Group the
    // same phone another way: patch "No Phone One" to 9876543210 → DUPLICATE existing id.
    const noPhoneRow = await admin.query<{ id: string }>(
      "select id from guests where event_id = $1 and display_name = 'No Phone One'",
      [eventId],
    );
    const noPhoneId = noPhoneRow.rows[0]?.id ?? '';
    const noPhoneEtagProbe = await patch(
      `/v1/events/${eventId}/guests/${noPhoneId}`,
      { notes: 'probe' },
      { cookie: ownerCookie, 'if-match': '"abc"' },
    );
    const noPhoneEtag = String((await errorOf(noPhoneEtagProbe)).details?.['currentVersion']);
    const clash = await patch(
      `/v1/events/${eventId}/guests/${noPhoneId}`,
      { phone: '98765 43210' },
      { cookie: ownerCookie, 'if-match': noPhoneEtag },
    );
    expect(clash.status).toBe(409);
    expect((await errorOf(clash)).details).toEqual({
      field: 'phone',
      existingGuestId: guestNoGroupId,
    });
  });

  it('two concurrent PATCHes with the same If-Match: exactly one 200, one 412; the stored row is the winner', async () => {
    const app = buildApp();
    const url = `/v1/events/${eventId}/guests/${guestAshaId}`;
    let etag = guestAshaEtag;
    for (let round = 1; round <= 5; round += 1) {
      const send = (label: 'A' | 'B') =>
        app.request(url, {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            origin: APP_ORIGIN,
            cookie: ownerCookie,
            'if-match': etag,
          },
          body: JSON.stringify({ notes: `Race ${round}${label}` }),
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
      const winnerBody = guestSchema.parse(await winner.json());
      const winnerEtag = winner.headers.get('etag') ?? '';
      expect(winnerEtag).toMatch(/^"[0-9a-f]{64}"$/);
      expect((await errorOf(loser)).details).toEqual({ currentVersion: winnerEtag });

      const stored = await admin.query<{ notes: string | null }>(
        'select notes from guests where id = $1',
        [guestAshaId],
      );
      expect(stored.rows[0]?.notes).toBe(winnerBody.notes);
      etag = winnerEtag;
    }
    guestAshaEtag = etag;
  });

  it('PUT ceremonies: complete tick-set replace, idempotent, empty clears; unknown ceremony 400; guest.access_changed outbox', async () => {
    const url = `/v1/events/${eventId}/guests/${guestAshaId}/ceremonies`;
    const sorted = [c1, c2].sort();

    const both = await put(url, { ceremonyIds: [c2, c1] }, { cookie: ownerCookie });
    expect(both.status).toBe(200);
    expect(guestCeremonyTicksSchema.parse(await both.json())).toEqual({
      guestId: guestAshaId,
      ceremonyIds: sorted,
    });
    const rows = await admin.query<{ ceremony_id: string }>(
      'select ceremony_id from guest_ceremony_access where guest_id = $1 order by ceremony_id',
      [guestAshaId],
    );
    expect(rows.rows.map((row) => row.ceremony_id)).toEqual(sorted);

    // Repeat the same set — naturally idempotent, same answer.
    const again = await put(url, { ceremonyIds: [c1, c2] }, { cookie: ownerCookie });
    expect(again.status).toBe(200);
    expect(guestCeremonyTicksSchema.parse(await again.json())).toEqual({
      guestId: guestAshaId,
      ceremonyIds: sorted,
    });

    // Replace with a smaller set: the unlisted ceremony's tick is removed.
    const one = await put(url, { ceremonyIds: [c2] }, { cookie: ownerCookie });
    expect(one.status).toBe(200);
    expect(guestCeremonyTicksSchema.parse(await one.json()).ceremonyIds).toEqual([c2]);

    // Empty list clears every tick.
    const none = await put(url, { ceremonyIds: [] }, { cookie: ownerCookie });
    expect(none.status).toBe(200);
    expect(guestCeremonyTicksSchema.parse(await none.json()).ceremonyIds).toEqual([]);
    const after = await admin.query<{ n: number }>(
      'select count(*)::int as n from guest_ceremony_access where guest_id = $1',
      [guestAshaId],
    );
    expect(after.rows[0]?.n).toBe(0);

    // A ceremony from another event is rejected on `ceremonyIds`.
    const foreignCeremony = await put(url, { ceremonyIds: [c3] }, { cookie: ownerCookie });
    expect(foreignCeremony.status).toBe(400);
    const error = await errorOf(foreignCeremony);
    expect(error.code).toBe('VALIDATION_FAILED');
    expect((error.details?.['fields'] as { path: string }[]).map((field) => field.path)).toContain(
      'ceremonyIds',
    );

    // Unknown guest → 404.
    const unknownGuest = await put(
      `/v1/events/${eventId}/guests/${randomUUID()}/ceremonies`,
      { ceremonyIds: [c1] },
      { cookie: ownerCookie },
    );
    expect(unknownGuest.status).toBe(404);

    const outbox = await admin.query<{ payload: Record<string, unknown> }>(
      `select payload from outbox_events
        where aggregate_id = $1 and event_type = 'guest.access_changed'
        order by created_at asc`,
      [guestAshaId],
    );
    expect(outbox.rows.length).toBeGreaterThanOrEqual(4);
    expect(outbox.rows[0]?.payload).toMatchObject({
      eventId,
      guestId: guestAshaId,
      ceremonyIds: sorted,
    });

    // Restore [c1] so the later delete test sees a tick to remove.
    const restore = await put(url, { ceremonyIds: [c1] }, { cookie: ownerCookie });
    expect(restore.status).toBe(200);
  });

  it('POST guests:set-ceremonies: bulk add/remove, {updated} = guests whose ticks changed, overlap 400, idempotent replay', async () => {
    const g1 = await adminCreateGuest(eventBulk, { name: 'Bulk One' });
    const g2 = await adminCreateGuest(eventBulk, { name: 'Bulk Two' });
    const g3 = await adminCreateGuest(eventBulk, { name: 'Bulk Three' });
    const url = `/v1/events/${eventBulk}/guests:set-ceremonies`;

    const add = await post(
      url,
      { guestIds: [g1, g2], add: [c4], remove: [] },
      { cookie: ownerCookie, 'idempotency-key': `p605-setc-add-${RUN}` },
    );
    expect(add.status).toBe(200);
    expect(await add.json()).toEqual({ updated: 2 });

    const tickCount = async (guestId: string): Promise<string[]> => {
      const r = await admin.query<{ ceremony_id: string }>(
        'select ceremony_id from guest_ceremony_access where guest_id = $1 order by ceremony_id',
        [guestId],
      );
      return r.rows.map((row) => row.ceremony_id);
    };
    expect(await tickCount(g1)).toEqual([c4]);
    expect(await tickCount(g2)).toEqual([c4]);
    expect(await tickCount(g3)).toEqual([]);

    // Replay the same key → stored response, replayed header.
    const replay = await post(
      url,
      { guestIds: [g1, g2], add: [c4], remove: [] },
      { cookie: ownerCookie, 'idempotency-key': `p605-setc-add-${RUN}` },
    );
    expect(replay.status).toBe(200);
    expect(replay.headers.get('idempotent-replayed')).toBe('true');
    expect(await replay.json()).toEqual({ updated: 2 });

    // Same operation with a new key → nothing changes → updated 0.
    const noop = await post(
      url,
      { guestIds: [g1, g2], add: [c4], remove: [] },
      { cookie: ownerCookie, 'idempotency-key': `p605-setc-noop-${randomUUID()}` },
    );
    expect(noop.status).toBe(200);
    expect(await noop.json()).toEqual({ updated: 0 });

    // Add c5 to g2 and remove c4 from g2 in one call; g3 already has no c4 (not counted).
    const mixed = await post(
      url,
      { guestIds: [g2, g3], add: [c5], remove: [c4] },
      { cookie: ownerCookie, 'idempotency-key': `p605-setc-mixed-${randomUUID()}` },
    );
    expect(mixed.status).toBe(200);
    expect(await mixed.json()).toEqual({ updated: 2 });
    expect(await tickCount(g2)).toEqual([c5]);
    expect(await tickCount(g3)).toEqual([c5]);

    // Unknown guest id is skipped silently.
    const unknown = await post(
      url,
      { guestIds: [randomUUID()], add: [c4], remove: [] },
      { cookie: ownerCookie, 'idempotency-key': `p605-setc-unknown-${randomUUID()}` },
    );
    expect(unknown.status).toBe(200);
    expect(await unknown.json()).toEqual({ updated: 0 });

    // add ∩ remove is rejected at the edge.
    const overlap = await post(
      url,
      { guestIds: [g1], add: [c4], remove: [c4] },
      { cookie: ownerCookie, 'idempotency-key': `p605-setc-overlap-${randomUUID()}` },
    );
    expect(overlap.status).toBe(400);
    expect((await errorOf(overlap)).code).toBe('VALIDATION_FAILED');

    // A ceremony of another event is rejected.
    const foreign = await post(
      url,
      { guestIds: [g1], add: [c1], remove: [] },
      { cookie: ownerCookie, 'idempotency-key': `p605-setc-foreign-${randomUUID()}` },
    );
    expect(foreign.status).toBe(400);
    expect((await errorOf(foreign)).code).toBe('VALIDATION_FAILED');
  });

  it('GET list: no token fields, q / filters / sort / cursor pagination', async () => {
    const zoya = await adminCreateGuest(eventList, {
      name: 'Zoya Khan',
      phone: '9812345670',
      ceremonyIds: [c3],
    });
    const yash = await adminCreateGuest(eventList, { name: 'Yash Mehta' });
    const xena = await adminCreateGuest(eventList, { name: 'Xena Dsouza' });
    expect(new Set([zoya, yash, xena]).size).toBe(3);
    // Put groups on two of them via PATCH (If-Match from a 412 probe would be awkward; use
    // the repository's own ETag through a first PATCH miss then a correct PATCH).
    const setGroup = async (guestId: string, group: string) => {
      const probe = await patch(
        `/v1/events/${eventList}/guests/${guestId}`,
        { group },
        { cookie: ownerCookie, 'if-match': '"x"' },
      );
      const current = String((await errorOf(probe)).details?.['currentVersion']);
      const ok = await patch(
        `/v1/events/${eventList}/guests/${guestId}`,
        { group },
        { cookie: ownerCookie, 'if-match': current },
      );
      expect(ok.status).toBe(200);
    };
    await setGroup(zoya, 'Friends');
    await setGroup(yash, 'Family');

    const list = await buildApp().request(`/v1/events/${eventList}/guests`, {
      headers: { cookie: ownerCookie },
    });
    expect(list.status).toBe(200);
    const listBody = guestListResponseSchema.parse(await list.json());
    expect(listBody.data.map((guest) => guest.name)).toEqual([
      'Xena Dsouza',
      'Yash Mehta',
      'Zoya Khan',
    ]);
    expect(listBody.page).toEqual({ nextCursor: null, hasMore: false });
    const raw = JSON.stringify(listBody);
    expect(raw).not.toMatch(/token|ciphertext|tokenHash|linkUrl/i);

    const q = await buildApp().request(`/v1/events/${eventList}/guests?q=zOyA`, {
      headers: { cookie: ownerCookie },
    });
    expect(q.status).toBe(200);
    expect(guestListResponseSchema.parse(await q.json()).data.map((g) => g.name)).toEqual([
      'Zoya Khan',
    ]);

    const byGroup = await buildApp().request(
      `/v1/events/${eventList}/guests?filter[group]=friends`,
      { headers: { cookie: ownerCookie } },
    );
    expect(guestListResponseSchema.parse(await byGroup.json()).data.map((g) => g.guestId)).toEqual([
      zoya,
    ]);

    const byCeremony = await buildApp().request(
      `/v1/events/${eventList}/guests?filter[ceremony]=${c3}`,
      { headers: { cookie: ownerCookie } },
    );
    expect(
      guestListResponseSchema.parse(await byCeremony.json()).data.map((g) => g.guestId),
    ).toEqual([zoya]);

    const active = await buildApp().request(
      `/v1/events/${eventList}/guests?filter[status]=ACTIVE`,
      { headers: { cookie: ownerCookie } },
    );
    expect(guestListResponseSchema.parse(await active.json()).data).toHaveLength(3);

    const removed = await buildApp().request(
      `/v1/events/${eventList}/guests?filter[status]=REMOVED`,
      { headers: { cookie: ownerCookie } },
    );
    expect(guestListResponseSchema.parse(await removed.json()).data).toHaveLength(0);

    const desc = await buildApp().request(`/v1/events/${eventList}/guests?sort=-name`, {
      headers: { cookie: ownerCookie },
    });
    expect(
      guestListResponseSchema.parse(await desc.json()).data.map((guest) => guest.name),
    ).toEqual(['Zoya Khan', 'Yash Mehta', 'Xena Dsouza']);

    // Cursor pagination: limit=1, follow nextCursor until hasMore is false.
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 5; page += 1) {
      const query: string =
        cursor === null ? 'limit=1' : `limit=1&cursor=${encodeURIComponent(cursor)}`;
      const res: Response = await buildApp().request(`/v1/events/${eventList}/guests?${query}`, {
        headers: { cookie: ownerCookie },
      });
      expect(res.status).toBe(200);
      const body = guestListResponseSchema.parse(await res.json());
      expect(body.data.length).toBeLessThanOrEqual(1);
      for (const guest of body.data) seen.push(guest.guestId);
      if (!body.page.hasMore) {
        expect(body.page.nextCursor).toBeNull();
        break;
      }
      cursor = body.page.nextCursor;
      expect(cursor).not.toBeNull();
    }
    expect(seen).toHaveLength(3);
    expect(new Set(seen).size).toBe(3);

    const badCursor = await buildApp().request(
      `/v1/events/${eventList}/guests?cursor=not-a-cursor`,
      { headers: { cookie: ownerCookie } },
    );
    expect(badCursor.status).toBe(400);
    const badSort = await buildApp().request(`/v1/events/${eventList}/guests?sort=phone`, {
      headers: { cookie: ownerCookie },
    });
    expect(badSort.status).toBe(400);
  });

  it('DELETE soft-deletes: deleted_at + status REMOVED, ticks removed, list excludes, repeat 404, phone reusable, guest.removed outbox', async () => {
    const res = await buildApp().request(`/v1/events/${eventId}/guests/${guestAshaId}`, {
      method: 'DELETE',
      headers: { origin: APP_ORIGIN, cookie: ownerCookie, 'x-request-id': REQUEST_ID },
    });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(res.headers.get('x-request-id')).toBe(REQUEST_ID);

    const row = await admin.query<{ deleted_at: Date | null; status: string }>(
      'select deleted_at, status from guests where id = $1',
      [guestAshaId],
    );
    expect(row.rows[0]?.deleted_at).not.toBeNull();
    expect(row.rows[0]?.status).toBe('REMOVED');
    const ticks = await admin.query<{ n: number }>(
      'select count(*)::int as n from guest_ceremony_access where guest_id = $1',
      [guestAshaId],
    );
    expect(ticks.rows[0]?.n).toBe(0);

    // Excluded from the list; repeat DELETE and PATCH → uniform 404.
    const list = await buildApp().request(`/v1/events/${eventId}/guests`, {
      headers: { cookie: ownerCookie },
    });
    expect(
      guestListResponseSchema.parse(await list.json()).data.map((guest) => guest.guestId),
    ).not.toContain(guestAshaId);
    const repeat = await buildApp().request(`/v1/events/${eventId}/guests/${guestAshaId}`, {
      method: 'DELETE',
      headers: { origin: APP_ORIGIN, cookie: ownerCookie },
    });
    expect(repeat.status).toBe(404);
    const patchDeleted = await patch(
      `/v1/events/${eventId}/guests/${guestAshaId}`,
      { notes: 'ghost' },
      { cookie: ownerCookie, 'if-match': guestAshaEtag },
    );
    expect(patchDeleted.status).toBe(404);

    // The partial-unique semantics: a soft-deleted guest's phone can be added again.
    const reused = await post(
      `/v1/events/${eventId}/guests`,
      { name: 'Asha Again', phone: '+44 20 7946 0958' },
      { cookie: ownerCookie, 'idempotency-key': `p605-reuse-${randomUUID()}` },
    );
    expect(reused.status).toBe(201);
    const reusedGuest = guestSchema.parse(await reused.json());
    createdGuestIds.push(reusedGuest.guestId);
    expect(reusedGuest.guestId).not.toBe(guestAshaId);

    // guest.removed outbox row exists and — with no declared route — stays unpublished with
    // the honest failure after a relay pass.
    const removedOutbox = await admin.query<{
      id: string;
      payload: Record<string, unknown>;
      published_at: Date | null;
      last_error: string | null;
    }>(
      `select id, payload, published_at, last_error from outbox_events
        where aggregate_id = $1 and event_type = 'guest.removed'`,
      [guestAshaId],
    );
    expect(removedOutbox.rows).toHaveLength(1);
    expect(removedOutbox.rows[0]?.payload).toMatchObject({ eventId, guestId: guestAshaId });

    const metrics = createRecordingMetrics();
    const unroutedPublisher = createOutboxPublisher({
      config: loadWorkerConfig(),
      queues: new Map<string, Queue>(),
      metrics,
      logger: createWorkerNullLogger(),
    });
    const pass = await relayOutboxOnce(
      db,
      { clock, ids },
      { publisher: unroutedPublisher, limit: 500 },
    );
    expect(pass.failed).toBeGreaterThanOrEqual(1);
    const afterPass = await admin.query<{ published_at: Date | null; last_error: string | null }>(
      'select published_at, last_error from outbox_events where aggregate_id = $1 and event_type = $2',
      [guestAshaId, 'guest.removed'],
    );
    expect(afterPass.rows[0]?.published_at).toBeNull();
    expect(afterPass.rows[0]?.last_error).toContain('has no declared route');
    expect(metrics.samples).toContainEqual({
      kind: 'counter',
      name: 'worker_outbox_unrouted_total',
      value: 1,
      tags: { eventType: 'guest.removed' },
    });
  });

  it('POST guests:bulk-delete: {deleted}, replay, idempotent second call, skipped ids, rows soft-deleted', async () => {
    const rows = await admin.query<{ id: string; display_name: string }>(
      `select id, display_name from guests
        where event_id = $1 and display_name like 'Bulk %' and deleted_at is null
        order by display_name asc`,
      [eventBulk],
    );
    const [bulkOne, bulkTwo, bulkThree] = rows.rows.map((row) => row.id) as [
      string,
      string,
      string,
    ];
    expect(bulkOne).toBeTruthy();
    expect(bulkThree).toBeTruthy();

    const url = `/v1/events/${eventBulk}/guests:bulk-delete`;
    const key = `p605-bulkdel-${RUN}`;
    const unknownId = randomUUID();
    const res = await post(
      url,
      { guestIds: [bulkOne, bulkTwo, unknownId] },
      { cookie: ownerCookie, 'idempotency-key': key },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: 2 });

    const rowsAfter = await admin.query<{
      id: string;
      deleted_at: Date | null;
      status: string;
    }>(`select id, deleted_at, status from guests where id = any($1::uuid[]) order by id`, [
      [bulkOne, bulkTwo, bulkThree],
    ]);
    const byId = new Map(rowsAfter.rows.map((row) => [row.id, row]));
    for (const id of [bulkOne, bulkTwo]) {
      expect(byId.get(id)?.deleted_at).not.toBeNull();
      expect(byId.get(id)?.status).toBe('REMOVED');
    }
    expect(byId.get(bulkThree)?.deleted_at).toBeNull();
    expect(byId.get(bulkThree)?.status).toBe('ACTIVE');

    // Ticks of the deleted guests went with them.
    const ticks = await admin.query<{ n: number }>(
      'select count(*)::int as n from guest_ceremony_access where guest_id = any($1::uuid[])',
      [[bulkOne, bulkTwo]],
    );
    expect(ticks.rows[0]?.n).toBe(0);

    const replay = await post(
      url,
      { guestIds: [bulkOne, bulkTwo, unknownId] },
      { cookie: ownerCookie, 'idempotency-key': key },
    );
    expect(replay.status).toBe(200);
    expect(replay.headers.get('idempotent-replayed')).toBe('true');
    expect(await replay.json()).toEqual({ deleted: 2 });

    // Repeating with a new key deletes nothing (already removed).
    const again = await post(
      url,
      { guestIds: [bulkOne] },
      { cookie: ownerCookie, 'idempotency-key': `p605-bulkdel-again-${randomUUID()}` },
    );
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ deleted: 0 });

    // A guest of another event of the same host is not touched.
    const otherEventBefore = await admin.query<{ deleted_at: Date | null }>(
      'select deleted_at from guests where id = $1',
      [guestOtherEventId],
    );
    expect(otherEventBefore.rows[0]?.deleted_at).toBeNull();
  });

  it('cross-tenant 404 / same-tenant other-host 403 / 401 across all seven guest routes', async () => {
    const guestId = guestNoGroupId;
    const paths: { label: string; call: (cookie: string | null) => Promise<Response> }[] = [
      {
        label: 'GET list',
        call: async (cookie) =>
          buildApp().request(`/v1/events/${eventId}/guests`, {
            headers: cookie === null ? {} : { cookie },
          }),
      },
      {
        label: 'POST create',
        call: async (cookie) =>
          post(
            `/v1/events/${eventId}/guests`,
            { name: 'Outsider Guest' },
            {
              ...(cookie === null ? {} : { cookie }),
              'idempotency-key': `p605-outsider-${randomUUID()}`,
            },
          ),
      },
      {
        label: 'PATCH guest',
        call: async (cookie) =>
          patch(
            `/v1/events/${eventId}/guests/${guestId}`,
            { notes: 'outsider' },
            { ...(cookie === null ? {} : { cookie }), 'if-match': '"x"' },
          ),
      },
      {
        label: 'DELETE guest',
        call: async (cookie) =>
          buildApp().request(`/v1/events/${eventId}/guests/${guestId}`, {
            method: 'DELETE',
            headers: cookie === null ? {} : { cookie },
          }),
      },
      {
        label: 'POST bulk-delete',
        call: async (cookie) =>
          post(
            `/v1/events/${eventId}/guests:bulk-delete`,
            { guestIds: [guestId] },
            {
              ...(cookie === null ? {} : { cookie }),
              'idempotency-key': `p605-outsider-bulk-${randomUUID()}`,
            },
          ),
      },
      {
        label: 'PUT ceremonies',
        call: async (cookie) =>
          put(
            `/v1/events/${eventId}/guests/${guestId}/ceremonies`,
            { ceremonyIds: [c1] },
            cookie === null ? {} : { cookie },
          ),
      },
      {
        label: 'POST set-ceremonies',
        call: async (cookie) =>
          post(
            `/v1/events/${eventId}/guests:set-ceremonies`,
            { guestIds: [guestId], add: [c1], remove: [] },
            {
              ...(cookie === null ? {} : { cookie }),
              'idempotency-key': `p605-outsider-setc-${randomUUID()}`,
            },
          ),
      },
    ];

    for (const entry of paths) {
      const otherHost = await entry.call(otherHostCookie);
      expect(otherHost.status, `${entry.label}: same tenant other host`).toBe(403);
      expect((await errorOf(otherHost)).code).toBe('FORBIDDEN');

      const otherTenant = await entry.call(otherTenantCookie);
      expect(otherTenant.status, `${entry.label}: other tenant`).toBe(404);
      expect((await errorOf(otherTenant)).code).toBe('NOT_FOUND');

      const anonymous = await entry.call(null);
      expect(anonymous.status, `${entry.label}: anonymous`).toBe(401);
      expect((await errorOf(anonymous)).code).toBe('UNAUTHENTICATED');
    }

    // Nothing was written or removed by any refused call.
    const row = await admin.query<{ deleted_at: Date | null; notes: string | null }>(
      'select deleted_at, notes from guests where id = $1',
      [guestId],
    );
    expect(row.rows[0]?.deleted_at).toBeNull();
    expect(row.rows[0]?.notes).toBeNull();
    const created = await admin.query<{ n: number }>(
      "select count(*)::int as n from guests where event_id = $1 and display_name = 'Outsider Guest'",
      [eventId],
    );
    expect(created.rows[0]?.n).toBe(0);
  });

  it('RLS proof as app_api: 0 rows without context and for another tenant; own tenant sees the rows; staff switch widens; WITH CHECK 42501; grant matrix', async () => {
    const countAll = async (
      tenantId: TenantId | null,
      staffSwitch = false,
    ): Promise<{ guests: number; groups: number; ticks: number } | undefined> =>
      withTenantTx(db, { tenantId, actor: SYSTEM_ACTOR, clock }, async (tx) => {
        if (staffSwitch) {
          await tx.query("select set_config('app.staff_cross_tenant', 'on', true)");
        }
        const result = await tx.query<{ guests: number; groups: number; ticks: number }>(
          `select (select count(*)::int from guests) as guests,
                  (select count(*)::int from guest_groups) as groups,
                  (select count(*)::int from guest_ceremony_access) as ticks`,
        );
        return result.rows[0];
      });

    const platform = idOf<'TenantId'>(PLATFORM_TENANT);
    const agency = idOf<'TenantId'>(AGENCY_TENANT);

    const noContext = await countAll(null);
    console.log(`RLS no context: ${JSON.stringify(noContext)}`);
    expect(noContext).toEqual({ guests: 0, groups: 0, ticks: 0 });

    const otherTenant = await countAll(agency);
    console.log(`RLS agency tenant: ${JSON.stringify(otherTenant)}`);
    expect(otherTenant).toEqual({ guests: 0, groups: 0, ticks: 0 });

    const ownTenant = await countAll(platform);
    console.log(`RLS platform tenant: ${JSON.stringify(ownTenant)}`);
    expect(ownTenant?.guests).toBeGreaterThanOrEqual(3);
    expect(ownTenant?.groups).toBeGreaterThanOrEqual(2);

    // Control: the staff switch widens the same query (the zeros are the policy).
    const widened = await countAll(agency, true);
    expect(widened).toEqual(ownTenant);

    // WITH CHECK: app_api cannot INSERT a guest for another tenant (42501).
    const wrongTenantInsert = await (async () => {
      const client = await appPool.connect();
      try {
        await client.query('BEGIN');
        await client.query("select set_config('app.tenant_id', $1, true)", [AGENCY_TENANT]);
        await client.query(
          `insert into guests
             (id, tenant_id, event_id, first_name, display_name, updated_at)
           values (gen_random_uuid(), $1, $2, 'Evil', 'Evil Guest', now())`,
          [PLATFORM_TENANT, eventId],
        );
        await client.query('COMMIT');
        return 'committed';
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        return (error as { code?: string }).code ?? 'error';
      } finally {
        client.release();
      }
    })();
    expect(wrongTenantInsert).toBe('42501');

    // app_api holds no DELETE on guests: the soft-delete grant is SELECT/INSERT/UPDATE only.
    const deleteAttempt = await (async () => {
      const client = await appPool.connect();
      try {
        await client.query('BEGIN');
        await client.query("select set_config('app.tenant_id', $1, true)", [PLATFORM_TENANT]);
        await client.query('delete from guests where id = $1', [guestNoGroupId]);
        await client.query('COMMIT');
        return 'committed';
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        return (error as { code?: string }).code ?? 'error';
      } finally {
        client.release();
      }
    })();
    expect(deleteAttempt).toBe('42501');

    // RLS flags: guests / guest_groups ENABLE + FORCE + one tenant_isolation policy each;
    // guest_ceremony_access keeps migration 005's policy.
    const rls = await admin.query<{
      tbl: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
      policies: number;
    }>(
      `select c.relname as tbl, c.relrowsecurity, c.relforcerowsecurity,
              (select count(*)::int from pg_policies p
                where p.schemaname = 'public' and p.tablename = c.relname) as policies
         from pg_class c
        where c.relname = any($1::text[]) and c.relkind = 'r'`,
      [['guests', 'guest_groups', 'guest_ceremony_access']],
    );
    for (const row of rls.rows) {
      expect(row, row.tbl).toMatchObject({
        relrowsecurity: true,
        relforcerowsecurity: true,
        policies: 1,
      });
    }

    // The migration-008 grant matrix measured from the catalogue.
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
              (values ('guests'), ('guest_groups'), ('guest_ceremony_access')) as t(tbl)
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
    expectPriv('app_api', 'guests', { sel: true, ins: true, upd: true, del: false });
    expectPriv('app_api', 'guest_groups', { sel: true, ins: true, upd: false, del: false });
    expectPriv('app_api', 'guest_ceremony_access', {
      sel: true,
      ins: true,
      upd: false,
      del: true,
    });
    // P6-06 (migration 009): `app_worker` now reads `guests` (SELECT only) for
    // `links.generate-bulk`; the P6-05 matrix predates that grant. The other two tables are
    // unchanged.
    expectPriv('app_worker', 'guests', { sel: true, ins: false, upd: false, del: false });
    for (const tbl of ['guest_groups', 'guest_ceremony_access']) {
      expectPriv('app_worker', tbl, { sel: false, ins: false, upd: false, del: false });
    }
    for (const tbl of ['guests', 'guest_groups', 'guest_ceremony_access']) {
      expectPriv('app_report', tbl, { sel: false, ins: false, upd: false, del: false });
    }
  });
});
