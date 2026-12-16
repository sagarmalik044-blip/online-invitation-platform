import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createApp } from '@inv/api';
import {
  errorEnvelopeSchema,
  eventDetailSchema,
  eventListResponseSchema,
  eventSchema,
  linkLifetimeResponseSchema,
} from '@inv/contracts';
import {
  FixedClock,
  SystemClock,
  createFlagClient,
  createFlagProvider,
  createFlagVersionStore,
  createIdGenerator,
  createRecordingMetrics,
  fromPgPool,
  idOf,
  relayOutboxOnce,
  withTenantTx,
  type Actor,
  type Clock,
  type FlagClient,
  type IdGenerator,
  type SqlPool,
  type TenantId,
} from '@inv/core';
import {
  createNullLogger as createWorkerNullLogger,
  createOutboxPublisher,
  loadWorkerConfig,
} from '@inv/worker';
import type { JobContext } from '@inv/worker';
import type { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createUserPrincipalResolver } from '../../apps/api/src/auth/principal.ts';
import { createAuthServer, type AuthHandler } from '../../apps/api/src/auth/server.ts';
import { createNullLogger } from '../../apps/api/src/http/logger.ts';
import { createCeremonyRepository } from '../../apps/api/src/modules/ceremonies/repository.ts';
import { createEventRepository } from '../../apps/api/src/modules/events/repository.ts';
import { eventsEndScheduler } from '../../apps/worker/src/jobs/events/end-scheduler.ts';

/**
 * P6-02 — events core on the real local stack: PostgreSQL 17.12 `ih_p505`
 * (migrations 001–006 + seed) as `app_api` / `app_dev`, Valkey 9.0.6, Better Auth sessions,
 * the real policy guard, the real repositories (RLS tenant context per transaction) and the
 * real `events.end-scheduler` job handler.
 *
 * What is proven, end to end:
 *  - the seeded `event_types` taxonomy (8 slugs, birthday / baby-announcement
 *    `default_features_minor`) and that the seed script is idempotent;
 *  - `POST /v1/events`: create (DRAFT), `event.created` outbox row in the same transaction,
 *    Idempotency-Key replay (`Idempotent-Replayed: true`) and reuse (`409`), `childEvent` /
 *    `parentalConsent` (ADR-009), the type's children-flag default, slug uniqueness;
 *  - `GET /v1/events` cursor list + `filter[status]`, own workspaces only;
 *  - `GET /v1/events/{eventId}`: event + readiness checklist (venue, ceremonies);
 *  - `PATCH /v1/events/{eventId}` with `If-Match` on `lock_version`: stale → 412 with
 *    `details.currentVersion`; two concurrent writers with the same `If-Match` → one 200
 *    and one 412 in every round (5 rounds, the stored row is the winner's); https-only
 *    `mapsUrl`; venue upsert / clear; slug rename appends `event_slug_history` and a taken
 *    or retired slug is 409 DUPLICATE;
 *  - `POST /v1/events/{eventId}/archive`: DRAFT → ARCHIVED, naturally idempotent,
 *    SUSPENDED → 409 STATE_TRANSITION_INVALID, `event.archived` outbox row;
 *  - `GET /v1/events/{eventId}/link-lifetime` computed live (L-1): the admin setting
 *    `events.link_lifetime_hours_after_event_day` changes it at once, the last ceremony's day
 *    and the admin override column move it, nothing is stored;
 *  - `GET /v1/events/{eventId}/calendar.ics`: an exact RFC 5545 golden file with fixed
 *    fixture ids and a fixed clock; one VEVENT per ceremony;
 *  - cross-host 403, cross-tenant 404, RLS 0 rows to `app_api` without context / in another
 *    tenant, the staff switch widens (control), the migration-006 grant matrix (incl. the
 *    single `app_worker` grant) and a WITH CHECK refusal (`42501`);
 *  - the `events.end-scheduler` handler runs as `app_worker` (`SET ROLE`): PUBLISHED + past
 *    anchor → ENDED + `event.ended` outbox row; DRAFT / SUSPENDED / ARCHIVED / future /
 *    late-ceremony rows untouched; a second tick changes nothing; the relay publishes
 *    `event.ended` to `notifications.thank-you-plan` and keeps the honest unrouted failure
 *    of `event.updated`.
 *
 * Synthetic data only; every row created here is removed in afterAll.
 */

const ADMIN_DATABASE_URL =
  process.env['ADMIN_DATABASE_URL'] ?? 'postgresql://app_dev@127.0.0.1:5432/ih_p505';
const APP_DATABASE_URL =
  process.env['APP_DATABASE_URL'] ?? 'postgresql://app_api@127.0.0.1:5432/ih_p505';
const VALKEY_URL = process.env['VALKEY_URL'] ?? 'redis://localhost:6379';
const SEED_SCRIPT = fileURLToPath(new URL('../../packages/db/scripts/seed.mjs', import.meta.url));

const PLATFORM_TENANT = '01900000-0000-7000-8000-000000000001';
const AGENCY_TENANT = '01900000-0000-7000-8000-000000000002';
const TEST_AUTH_SECRET = 'integration-test-secret-0123456789abcdef';
const APP_ORIGIN = 'http://app.localhost';
const PASSWORD = 'test-only-password-1';
const RUN = randomUUID().slice(0, 8);
const REQUEST_ID = '01900000-0000-7000-8000-0000000009c1';
const FIXED_ICS_CLOCK = new FixedClock(new Date('2026-12-14T00:00:00.000Z'));

const EVENT_TYPES = {
  wedding: '01900000-0000-7000-8000-000000000901',
  birthday: '01900000-0000-7000-8000-000000000902',
  babyAnnouncement: '01900000-0000-7000-8000-000000000904',
} as const;

/** Fixed-id fixtures for the exact ICS golden and the link-lifetime / scheduler proofs. */
const ICS_EVENT = '01900000-0000-7000-8000-000000000e01';
const ICS_VENUE = '01900000-0000-7000-8000-000000000e11';
const ICS_CEREMONY = '01900000-0000-7000-8000-000000000e21';
const LT_EVENT = '01900000-0000-7000-8000-000000000e02';
const LT_CEREMONY = '01900000-0000-7000-8000-000000000e22';
const SCHED_PAST = '01900000-0000-7000-8000-000000000f01';
const SCHED_FUTURE = '01900000-0000-7000-8000-000000000f02';
const SCHED_DRAFT_PAST = '01900000-0000-7000-8000-000000000f03';
const SCHED_SUSPENDED_PAST = '01900000-0000-7000-8000-000000000f04';
const SCHED_ARCHIVED_PAST = '01900000-0000-7000-8000-000000000f05';
const SCHED_LATE_CEREMONY = '01900000-0000-7000-8000-000000000f06';
const SCHED_FUTURE_END = '01900000-0000-7000-8000-000000000f07';
const SCHED_FIXTURES = [
  SCHED_PAST,
  SCHED_FUTURE,
  SCHED_DRAFT_PAST,
  SCHED_SUSPENDED_PAST,
  SCHED_ARCHIVED_PAST,
  SCHED_LATE_CEREMONY,
  SCHED_FUTURE_END,
] as const;

const clock = new SystemClock();
const ids: IdGenerator = createIdGenerator(clock);
const SYSTEM_ACTOR: Actor = { type: 'system', job: 'p602-events-integration' };

let admin: Pool;
let authPool: Pool;
let appPool: Pool;
let db: SqlPool;
let redis: Redis;
let auth: AuthHandler;
let eventsRepository: ReturnType<typeof createEventRepository>;
let ceremoniesRepository: ReturnType<typeof createCeremonyRepository>;
let flags: FlagClient;

let ownerCookie = '';
let otherHostCookie = '';
let otherTenantCookie = '';
let ownerUserId = '';
let otherHostUserId = '';
let otherTenantUserId = '';
let workspaceId = '';
let otherWorkspaceId = '';

const createdEventIds: string[] = [];
const createdEventSlugs: string[] = [];
const createdCeremonyIds: string[] = [];
const createdWorkflowUserIds: string[] = [];

let evA = '';
let evAEtag = '';
let evB = '';
let evOther1 = '';
let evOther2 = '';
let evIcsNoCeremony = '';

function buildApp(options: { clock?: Clock } = {}) {
  return createApp({
    clock: options.clock ?? clock,
    logger: createNullLogger(),
    settings: null,
    probes: {},
    auth,
    resolvePrincipal: createUserPrincipalResolver(authPool),
    events: eventsRepository,
    ceremonies: ceremoniesRepository,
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

function patchEvent(
  eventId: string,
  body: unknown,
  headers: Record<string, string> = {},
  app: ReturnType<typeof createApp> = buildApp(),
) {
  return app.request(`/v1/events/${eventId}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', origin: APP_ORIGIN, ...headers },
    body: JSON.stringify(body),
  });
}

function get(path: string, headers: Record<string, string> = {}) {
  return buildApp().request(path, { headers });
}

async function errorOf(res: Response) {
  return errorEnvelopeSchema.parse(await res.json()).error;
}

async function signUpAndSignIn(label: string) {
  const email = `p602-${label}-${RUN}@example.invalid`;
  const signup = await post('/v1/auth/sign-up/email', {
    email,
    password: PASSWORD,
    name: `P6-02 ${label}`,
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

/**
 * A `SqlPool` whose every checked-out connection runs `SET ROLE <role>` first and resets it
 * before returning to the pool. `app_worker` is NOLOGIN (migration 001 role block), so the
 * only way to exercise its grants from a superuser test connection is `SET ROLE` — which
 * drops the superuser attributes and makes the RLS policies and table privileges bind.
 */
function roleSqlPool(pgPool: Pool, role: 'app_worker'): SqlPool {
  const applyRole = async (client: PoolClient): Promise<void> => {
    await client.query(`SET ROLE ${role}`);
  };
  return {
    async query<T = Record<string, unknown>>(
      text: string,
      values?: readonly unknown[],
    ): Promise<{ rows: T[]; rowCount: number | null }> {
      const client = await pgPool.connect();
      try {
        await applyRole(client);
        const result = await client.query(text, values === undefined ? undefined : [...values]);
        return { rows: result.rows as T[], rowCount: result.rowCount };
      } finally {
        await client.query('RESET ROLE').catch(() => undefined);
        client.release();
      }
    },
    async connect() {
      const client = await pgPool.connect();
      await applyRole(client);
      return {
        async query<T = Record<string, unknown>>(text: string, values?: readonly unknown[]) {
          const result = await client.query(text, values === undefined ? undefined : [...values]);
          return { rows: result.rows as T[], rowCount: result.rowCount };
        },
        release() {
          // Reset before handing the connection back so the next caller never inherits the role.
          client
            .query('RESET ROLE')
            .catch(() => undefined)
            .finally(() => client.release());
        },
      };
    },
  };
}

async function insertEventRow(options: {
  id?: string;
  workspaceId: string;
  ownerUserId: string;
  slug: string;
  title?: string;
  typeId?: string;
  status?: string;
  startsAt: string;
  endsAt?: string | null;
  timezone?: string;
  featuresMinor?: boolean;
}): Promise<string> {
  const row = await admin.query<{ id: string }>(
    `INSERT INTO events
       (id, tenant_id, workspace_id, owner_user_id, slug, title, event_type_id, features_minor,
        timezone, starts_at, ends_at, status, language, lock_version, created_at, updated_at)
     VALUES (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
             $12::"EventStatus", 'en', 0, now(), now())
     RETURNING id`,
    [
      options.id ?? null,
      PLATFORM_TENANT,
      options.workspaceId,
      options.ownerUserId,
      options.slug,
      options.title ?? 'Fixture event',
      options.typeId ?? EVENT_TYPES.wedding,
      options.featuresMinor ?? false,
      options.timezone ?? 'Asia/Kolkata',
      options.startsAt,
      options.endsAt ?? null,
      options.status ?? 'DRAFT',
    ],
  );
  const id = row.rows[0]?.id ?? '';
  createdEventIds.push(id);
  createdEventSlugs.push(options.slug);
  return id;
}

async function insertCeremonyRow(options: {
  id?: string;
  eventId: string;
  name: string;
  startsAt: string;
  endsAt?: string | null;
  venueId?: string | null;
}): Promise<string> {
  const row = await admin.query<{ id: string }>(
    `INSERT INTO ceremonies
       (id, tenant_id, event_id, name, kind, starts_at, ends_at, venue_id, dress_code, sort, created_at)
     VALUES (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4, 'fixture', $5, $6, $7, NULL, 0, now())
     RETURNING id`,
    [
      options.id ?? null,
      PLATFORM_TENANT,
      options.eventId,
      options.name,
      options.startsAt,
      options.endsAt ?? null,
      options.venueId ?? null,
    ],
  );
  return row.rows[0]?.id ?? '';
}

async function outboxRowsFor(aggregateId: string) {
  const result = await admin.query<{
    id: string;
    tenant_id: string | null;
    aggregate_type: string;
    aggregate_id: string;
    event_type: string;
    event_version: number;
    payload: Record<string, unknown>;
    published_at: Date | null;
    attempts: number;
    last_error: string | null;
  }>(
    `SELECT id, tenant_id, aggregate_type, aggregate_id, event_type, event_version,
            payload, published_at, attempts, last_error
       FROM outbox_events
      WHERE aggregate_id = $1
      ORDER BY created_at ASC, id ASC`,
    [aggregateId],
  );
  return result.rows;
}

beforeAll(async () => {
  admin = new Pool({ connectionString: ADMIN_DATABASE_URL, max: 6 });
  await admin.query('select 1');
  authPool = new Pool({ connectionString: APP_DATABASE_URL, max: 4 });
  appPool = new Pool({ connectionString: APP_DATABASE_URL, max: 4 });
  db = fromPgPool(appPool);
  redis = new Redis(VALKEY_URL, { maxRetriesPerRequest: 1 });

  const migrated = await admin.query<{ present: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM _prisma_migrations
        WHERE migration_name = '20261215180500_events_core_grants' AND finished_at IS NOT NULL
     ) AS present`,
  );
  if (migrated.rows[0]?.present !== true) {
    throw new Error(
      `Database ${ADMIN_DATABASE_URL} is missing migration 006 (events_core_grants). ` +
        'Run `DATABASE_URL=… pnpm --dir packages/db migrate:deploy` first.',
    );
  }
  const tenants = await admin.query<{ n: number }>('select count(*)::int as n from tenants');
  if ((tenants.rows[0]?.n ?? 0) < 2) {
    throw new Error('The seed is missing (need the platform + agency tenants).');
  }

  auth = createAuthServer({
    pool: authPool,
    secret: TEST_AUTH_SECRET,
    baseUrl: APP_ORIGIN,
    trustedOrigins: [APP_ORIGIN],
    defaultTenantId: PLATFORM_TENANT,
  });
  eventsRepository = createEventRepository(db, { clock, ids });
  ceremoniesRepository = createCeremonyRepository(db, { clock, ids });
  flags = createFlagClient({
    provider: createFlagProvider({ store: createFlagVersionStore(db), clock }),
  });

  const owner = await signUpAndSignIn('owner');
  ownerCookie = owner.cookie;
  ownerUserId = owner.userId;
  const otherHost = await signUpAndSignIn('otherhost');
  otherHostCookie = otherHost.cookie;
  otherHostUserId = otherHost.userId;
  const otherTenant = await signUpAndSignIn('othertenant');
  otherTenantCookie = otherTenant.cookie;
  otherTenantUserId = otherTenant.userId;
  createdWorkflowUserIds.push(ownerUserId, otherHostUserId, otherTenantUserId);

  const ws = await admin.query<{ id: string }>(
    `insert into workspaces (id, tenant_id, kind, name, owner_user_id, created_at, updated_at)
     values (gen_random_uuid(), $1, 'PERSONAL', $2, $3, now(), now()) returning id`,
    [PLATFORM_TENANT, `P6-02 owner ${RUN}`, ownerUserId],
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
    [PLATFORM_TENANT, `P6-02 other ${RUN}`, otherHostUserId],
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

  expect([ownerUserId, otherHostUserId, workspaceId, otherWorkspaceId]).not.toContain('');
});

afterAll(async () => {
  try {
    const allEventIds = [...createdEventIds, ICS_EVENT, LT_EVENT, ...SCHED_FIXTURES];
    // Event rows AND the ceremonies the API ceremonies route wrote (its outbox rows carry the
    // ceremony id as aggregate_id — P5-17's `event.updated`).
    await admin?.query('delete from outbox_events where aggregate_id = any($1::text[])', [
      [...allEventIds, ...createdCeremonyIds],
    ]);
    await admin?.query('delete from idempotency_keys where scope like $1', [
      'job:events.events.end-scheduler',
    ]);
    for (const userId of createdWorkflowUserIds) {
      if (userId === '') continue;
      await admin?.query('delete from idempotency_keys where scope like $1', [
        `events.create:user:${userId}`,
      ]);
    }
    await admin?.query('delete from idempotency_keys where scope like $1', [
      `events.ceremony.create:user:${ownerUserId}`,
    ]);
    if (allEventIds.length > 0) {
      // venues, ceremonies and event_slug_history cascade from events.
      await admin?.query('delete from events where id = any($1::uuid[])', [allEventIds]);
    }
    await admin?.query(
      `delete from platform_setting_versions
        where setting_id in (select id from platform_settings where key = $1)
          and version > 1`,
      ['events.link_lifetime_hours_after_event_day'],
    );
    await admin?.query(
      `update platform_settings
          set value = '24'::jsonb, version = 1
        where key = $1`,
      ['events.link_lifetime_hours_after_event_day'],
    );
    const workspaces = [workspaceId, otherWorkspaceId].filter((value) => value !== '');
    if (workspaces.length > 0) {
      await admin?.query('delete from memberships where workspace_id = any($1::uuid[])', [
        workspaces,
      ]);
      await admin?.query('delete from workspaces where id = any($1::uuid[])', [workspaces]);
    }
    for (const userId of createdWorkflowUserIds) {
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

const baseCreate = {
  type: 'wedding',
  title: 'Aarav weds Meher',
  slug: `aarav-weds-meher-${RUN}`,
  startsAt: { local: '2026-12-12T19:30', timeZone: 'Asia/Kolkata' },
  childEvent: false,
};

describe('P6-02 events core on the real stack (PostgreSQL 17.12 + Valkey)', () => {
  it('runs on PostgreSQL 17.12, reaches Valkey, and migration 006 is applied', async () => {
    const version = await admin.query<{ version: string; db: string }>(
      'select current_setting($1) as version, current_database() as db',
      ['server_version'],
    );
    console.log(`stack: PostgreSQL ${version.rows[0]?.version} db=${version.rows[0]?.db}`);
    expect(version.rows[0]?.version).toMatch(/^17\.12/);
    expect(await redis.ping()).toBe('PONG');
    const table = await admin.query<{ present: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM _prisma_migrations
        WHERE migration_name = '20261215180500_events_core_grants' AND finished_at IS NOT NULL) AS present`,
    );
    expect(table.rows[0]?.present).toBe(true);
  });

  it('the event_types taxonomy is seeded (8 slugs, children flag presets) and the seed is idempotent', async () => {
    const allTypeIds: string[] = [
      ...Object.values(EVENT_TYPES),
      '01900000-0000-7000-8000-000000000903',
      '01900000-0000-7000-8000-000000000905',
      '01900000-0000-7000-8000-000000000906',
      '01900000-0000-7000-8000-000000000907',
      '01900000-0000-7000-8000-000000000908',
    ];
    const rows = await admin.query<{
      slug: string;
      default_features_minor: boolean;
      status: string;
      name_i18n: { en?: string };
    }>(
      `SELECT slug, default_features_minor, status, name_i18n
         FROM event_types WHERE id = ANY($1::uuid[]) ORDER BY sort ASC`,
      [allTypeIds],
    );
    const bySlug = new Map(rows.rows.map((row) => [row.slug, row]));
    expect([...bySlug.keys()].sort()).toEqual(
      [
        'anniversary',
        'baby-announcement',
        'birthday',
        'engagement',
        'other',
        'party',
        'religious-cultural',
        'wedding',
      ].sort(),
    );
    expect(bySlug.get('wedding')?.status).toBe('ACTIVE');
    expect(bySlug.get('wedding')?.default_features_minor).toBe(false);
    expect(bySlug.get('birthday')?.default_features_minor).toBe(true);
    expect(bySlug.get('baby-announcement')?.default_features_minor).toBe(true);
    expect(bySlug.get('wedding')?.name_i18n.en).toBe('Wedding');

    // Run the seed script twice: the second run inserts nothing (idempotent).
    const env = { ...process.env, DATABASE_URL: ADMIN_DATABASE_URL };
    const first = execFileSync(process.execPath, [SEED_SCRIPT], { env, encoding: 'utf8' });
    const second = execFileSync(process.execPath, [SEED_SCRIPT], { env, encoding: 'utf8' });
    expect(first).toContain('dev seed OK');
    expect(second).toMatch(/event_types\s+8 rows \(0 inserted this run\)/);
  });

  it('POST /v1/events creates a DRAFT: local time → UTC, outbox event.created, replay + reuse + DUPLICATE', async () => {
    const idemKey = `p602-idem-create-${RUN}-01`;
    const res = await post('/v1/events', baseCreate, {
      cookie: ownerCookie,
      'idempotency-key': idemKey,
      'x-request-id': REQUEST_ID,
    });
    expect(res.status).toBe(201);
    expect(res.headers.get('x-request-id')).toBe(REQUEST_ID);
    expect(res.headers.get('etag')).toBe('"0"');
    expect(res.headers.get('idempotent-replayed')).toBeNull();
    const created = eventSchema.parse(await res.json());
    evA = created.eventId;
    evAEtag = '"0"';
    createdEventIds.push(evA);
    createdEventSlugs.push(baseCreate.slug);

    expect(created).toMatchObject({
      workspaceId,
      ownerUserId,
      slug: baseCreate.slug,
      title: 'Aarav weds Meher',
      type: 'wedding',
      childEvent: false,
      timezone: 'Asia/Kolkata',
      status: 'DRAFT',
      language: 'en',
      lockVersion: 0,
      venue: null,
    });
    // 2026-12-12T19:30 Asia/Kolkata = 14:00Z (API_CONVENTIONS §4).
    expect(created.startsAt).toBe('2026-12-12T14:00:00.000Z');
    expect(created.endsAt).toBeNull();

    // Stored row readable as app_api inside the tenant context.
    const stored = await withTenantTx(
      db,
      { tenantId: idOf<'TenantId'>(PLATFORM_TENANT), actor: SYSTEM_ACTOR, clock },
      async (tx) => {
        const r = await tx.query<{
          id: string;
          status: string;
          starts_at: Date;
          lock_version: number;
        }>('select id, status, starts_at, lock_version from events where id = $1', [evA]);
        return r.rows[0];
      },
    );
    expect(stored?.status).toBe('DRAFT');
    expect(stored?.starts_at.toISOString()).toBe('2026-12-12T14:00:00.000Z');
    expect(stored?.lock_version).toBe(0);

    // Outbox row committed with the event.
    const outbox = await outboxRowsFor(evA);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({
      tenant_id: PLATFORM_TENANT,
      aggregate_type: 'event',
      aggregate_id: evA,
      event_type: 'event.created',
      event_version: 1,
      published_at: null,
    });
    expect(outbox[0]?.payload).toMatchObject({
      eventId: evA,
      slug: baseCreate.slug,
      type: 'wedding',
      status: 'DRAFT',
      requestId: REQUEST_ID,
    });

    // Idempotent replay: stored response, same ETag, Idempotent-Replayed: true.
    const replay = await post('/v1/events', baseCreate, {
      cookie: ownerCookie,
      'idempotency-key': idemKey,
      'x-request-id': REQUEST_ID,
    });
    expect(replay.status).toBe(201);
    expect(replay.headers.get('idempotent-replayed')).toBe('true');
    expect(replay.headers.get('etag')).toBe('"0"');
    expect(eventSchema.parse(await replay.json())).toEqual(created);
    const counts = await admin.query<{ events: number; outbox: number }>(
      `select (select count(*)::int from events where slug = $1) as events,
              (select count(*)::int from outbox_events where aggregate_id = $2) as outbox`,
      [baseCreate.slug, evA],
    );
    expect(counts.rows[0]).toEqual({ events: 1, outbox: 1 });

    // Same key, different body → 409 IDEMPOTENCY_KEY_REUSED.
    const reused = await post(
      '/v1/events',
      { ...baseCreate, title: 'Different title' },
      { cookie: ownerCookie, 'idempotency-key': idemKey },
    );
    expect(reused.status).toBe(409);
    expect((await errorOf(reused)).code).toBe('IDEMPOTENCY_KEY_REUSED');

    // Same slug, new key → 409 DUPLICATE (field slug).
    const duplicate = await post('/v1/events', baseCreate, {
      cookie: ownerCookie,
      'idempotency-key': `p602-idem-dup-${RUN}-01`,
    });
    expect(duplicate.status).toBe(409);
    const duplicateError = await errorOf(duplicate);
    expect(duplicateError.code).toBe('DUPLICATE');
    expect(duplicateError.details).toEqual({ field: 'slug' });

    // Unknown event type → 400 VALIDATION_FAILED on `type`.
    const unknownType = await post(
      '/v1/events',
      { ...baseCreate, slug: `unknown-type-${RUN}`, type: 'not-a-type' },
      { cookie: ownerCookie, 'idempotency-key': `p602-idem-badtype-${RUN}` },
    );
    expect(unknownType.status).toBe(400);
    const unknownTypeError = await errorOf(unknownType);
    expect(unknownTypeError.code).toBe('VALIDATION_FAILED');
    expect(
      (unknownTypeError.details?.['fields'] as { path: string }[]).map((f) => f.path),
    ).toContain('type');
  });

  it('childEvent + parentalConsent (ADR-009) and the type’s default children flag', async () => {
    const noConsent = await post(
      '/v1/events',
      { ...baseCreate, slug: `child-no-consent-${RUN}`, childEvent: true },
      { cookie: ownerCookie, 'idempotency-key': `p602-idem-consent-${RUN}` },
    );
    expect(noConsent.status).toBe(400);
    const noConsentError = await errorOf(noConsent);
    expect(noConsentError.code).toBe('VALIDATION_FAILED');
    expect((noConsentError.details?.['fields'] as { path: string }[]).map((f) => f.path)).toContain(
      'parentalConsent',
    );

    // birthday pre-sets the children flag (event_types.default_features_minor = true).
    const birthdayRes = await post(
      '/v1/events',
      {
        type: 'birthday',
        title: 'Priya turns six',
        slug: `priya-birthday-${RUN}`,
        startsAt: { local: '2026-12-20T17:00', timeZone: 'Asia/Kolkata' },
        childEvent: false,
        parentalConsent: true,
      },
      { cookie: ownerCookie, 'idempotency-key': `p602-idem-bday-${RUN}` },
    );
    expect(birthdayRes.status).toBe(201);
    const birthday = eventSchema.parse(await birthdayRes.json());
    evB = birthday.eventId;
    createdEventIds.push(evB);
    createdEventSlugs.push(`priya-birthday-${RUN}`);
    expect(birthday.childEvent).toBe(true);
    expect(birthday.type).toBe('birthday');

    const rows = await admin.query<{ features_minor: boolean }>(
      'select features_minor from events where id = $1',
      [evB],
    );
    expect(rows.rows[0]?.features_minor).toBe(true);
  });

  it('GET /v1/events lists only the caller’s workspaces’ events (filter[status] + cursor)', async () => {
    // Two events for the other host (own workspace) — the owner must never see them.
    const other1 = await post(
      '/v1/events',
      { ...baseCreate, slug: `other-host-one-${RUN}`, title: 'Other host one' },
      { cookie: otherHostCookie, 'idempotency-key': `p602-idem-other1-${RUN}` },
    );
    expect(other1.status).toBe(201);
    evOther1 = eventSchema.parse(await other1.json()).eventId;
    createdEventIds.push(evOther1);
    createdEventSlugs.push(`other-host-one-${RUN}`);

    const other2 = await post(
      '/v1/events',
      { ...baseCreate, slug: `other-host-two-${RUN}`, title: 'Other host two' },
      { cookie: otherHostCookie, 'idempotency-key': `p602-idem-other2-${RUN}` },
    );
    expect(other2.status).toBe(201);
    evOther2 = eventSchema.parse(await other2.json()).eventId;
    createdEventIds.push(evOther2);
    createdEventSlugs.push(`other-host-two-${RUN}`);

    const ownerList = await get('/v1/events', { cookie: ownerCookie });
    expect(ownerList.status).toBe(200);
    const ownerBody = eventListResponseSchema.parse(await ownerList.json());
    const ownerIds = ownerBody.data.map((event) => event.eventId);
    expect(ownerIds).toContain(evA);
    expect(ownerIds).toContain(evB);
    expect(ownerIds).not.toContain(evOther1);
    expect(ownerIds).not.toContain(evOther2);
    // Newest first: evB (created after evA) comes before evA.
    expect(ownerIds.indexOf(evB)).toBeLessThan(ownerIds.indexOf(evA));

    // filter[status]=DRAFT keeps both; filter[status]=ARCHIVED drops them (none archived yet).
    const drafts = eventListResponseSchema.parse(
      await (await get('/v1/events?filter[status]=DRAFT', { cookie: ownerCookie })).json(),
    );
    expect(drafts.data.map((event) => event.eventId)).toContain(evA);
    const archived = eventListResponseSchema.parse(
      await (await get('/v1/events?filter[status]=ARCHIVED', { cookie: ownerCookie })).json(),
    );
    expect(archived.data.map((event) => event.eventId)).not.toContain(evA);

    // Cursor pagination on the other host: 2 events, limit 1 → 2 pages, no overlap.
    const page1Res = await get('/v1/events?limit=1', { cookie: otherHostCookie });
    const page1 = eventListResponseSchema.parse(await page1Res.json());
    expect(page1.data).toHaveLength(1);
    expect(page1.page.hasMore).toBe(true);
    expect(page1.page.nextCursor).not.toBeNull();
    const page2Res = await get(
      `/v1/events?limit=1&cursor=${encodeURIComponent(page1.page.nextCursor ?? '')}`,
      { cookie: otherHostCookie },
    );
    const page2 = eventListResponseSchema.parse(await page2Res.json());
    expect(page2.data).toHaveLength(1);
    expect(page2.page.hasMore).toBe(false);
    expect(page2.page.nextCursor).toBeNull();
    expect(new Set([page1.data[0]?.eventId, page2.data[0]?.eventId])).toEqual(
      new Set([evOther1, evOther2]),
    );

    // Invalid cursor / unknown filter → 400 VALIDATION_FAILED.
    const badCursor = await get('/v1/events?cursor=not-a-cursor', { cookie: ownerCookie });
    expect(badCursor.status).toBe(400);
    expect((await errorOf(badCursor)).code).toBe('VALIDATION_FAILED');
    const badFilter = await get('/v1/events?filter[owner]=x', { cookie: ownerCookie });
    expect(badFilter.status).toBe(400);

    // Refusals: no session 401, another tenant 404 (lookup under RLS returns null).
    expect((await get('/v1/events')).status).toBe(401);
    const otherTenant = await get('/v1/events', { cookie: otherTenantCookie });
    expect(otherTenant.status).toBe(404);
  });

  it('GET /v1/events/{eventId}: event + readiness checklist; cross-host 403; cross-tenant 404', async () => {
    const res = await get(`/v1/events/${evA}`, { cookie: ownerCookie });
    expect(res.status).toBe(200);
    expect(res.headers.get('etag')).toBe('"0"');
    const detail = eventDetailSchema.parse(await res.json());
    expect(detail.eventId).toBe(evA);
    expect(detail.readiness).toEqual({
      items: [
        { key: 'venue', done: false },
        { key: 'ceremonies', done: false },
      ],
      ready: false,
    });

    const otherHost = await get(`/v1/events/${evA}`, { cookie: otherHostCookie });
    expect(otherHost.status).toBe(403);
    expect((await errorOf(otherHost)).code).toBe('FORBIDDEN');

    const otherTenant = await get(`/v1/events/${evA}`, { cookie: otherTenantCookie });
    expect(otherTenant.status).toBe(404);
    expect((await errorOf(otherTenant)).code).toBe('NOT_FOUND');

    const unknown = await get('/v1/events/01900000-0000-7000-8000-000000000fff', {
      cookie: ownerCookie,
    });
    expect(unknown.status).toBe(404);
    const anonymous = await get(`/v1/events/${evA}`);
    expect(anonymous.status).toBe(401);
  });

  it('PATCH with If-Match: venue + https-only mapsUrl + title/endsAt; stale ETag 412; outbox event.updated', async () => {
    const res = await patchEvent(
      evA,
      {
        title: 'Aarav weds Meher (revised)',
        endsAt: { local: '2026-12-12T23:30', timeZone: 'Asia/Kolkata' },
        venue: {
          name: 'Taj Palace',
          address: '2 Sardar Patel Marg',
          city: 'New Delhi',
          placeId: 'ChIJ123',
          mapsUrl: 'https://maps.google.com/?cid=1',
        },
      },
      { cookie: ownerCookie, 'if-match': evAEtag, 'x-request-id': REQUEST_ID },
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe(REQUEST_ID);
    const newEtag = res.headers.get('etag') ?? '';
    expect(newEtag).toBe('"1"');
    const updated = eventSchema.parse(await res.json());
    expect(updated).toMatchObject({
      eventId: evA,
      title: 'Aarav weds Meher (revised)',
      lockVersion: 1,
      status: 'DRAFT',
      endsAt: '2026-12-12T18:00:00.000Z',
    });
    expect(updated.venue).toMatchObject({
      name: 'Taj Palace',
      address: '2 Sardar Patel Marg',
      city: 'New Delhi',
      placeId: 'ChIJ123',
      mapsUrl: 'https://maps.google.com/?cid=1',
    });
    evAEtag = newEtag;

    const storedVenue = await admin.query<{ maps_url: string; name: string }>(
      'select maps_url, name from venues where event_id = $1 and deleted_at is null',
      [evA],
    );
    expect(storedVenue.rows).toHaveLength(1);
    expect(storedVenue.rows[0]?.maps_url).toBe('https://maps.google.com/?cid=1');

    const outbox = await outboxRowsFor(evA);
    expect(outbox.filter((row) => row.event_type === 'event.updated')).toHaveLength(1);
    expect(outbox.find((row) => row.event_type === 'event.updated')?.payload).toMatchObject({
      eventId: evA,
      requestId: REQUEST_ID,
    });

    // Stale If-Match (the previous version) → 412 VERSION_MISMATCH with details.currentVersion.
    const stale = await patchEvent(
      evA,
      { title: 'Stale write' },
      { cookie: ownerCookie, 'if-match': '"0"' },
    );
    expect(stale.status).toBe(412);
    const staleError = await errorOf(stale);
    expect(staleError.code).toBe('VERSION_MISMATCH');
    expect(staleError.details).toEqual({ currentVersion: '"1"' });

    // mapsUrl http:// → 400 VALIDATION_FAILED (catalogue §5 PATCH row: https only).
    const httpMaps = await patchEvent(
      evA,
      { venue: { name: 'Taj Palace', mapsUrl: 'http://maps.google.com/?cid=1' } },
      { cookie: ownerCookie, 'if-match': '"1"' },
    );
    expect(httpMaps.status).toBe(400);
    const httpMapsError = await errorOf(httpMaps);
    expect(httpMapsError.code).toBe('VALIDATION_FAILED');
    expect(
      (httpMapsError.details?.['fields'] as { path: string }[]).map((f) => f.path).join(','),
    ).toContain('venue.mapsUrl');

    // endsAt before startsAt → 400 on endsAt.
    const badEnds = await patchEvent(
      evA,
      { endsAt: { local: '2026-12-12T18:00', timeZone: 'Asia/Kolkata' } },
      { cookie: ownerCookie, 'if-match': '"1"' },
    );
    expect(badEnds.status).toBe(400);
    expect(
      ((await errorOf(badEnds)).details?.['fields'] as { path: string }[]).map((f) => f.path),
    ).toContain('endsAt');

    // Nothing invalid moved the row.
    const still = await admin.query<{ title: string; lock_version: number; maps_url: string }>(
      `select e.title, e.lock_version, v.maps_url
         from events e join venues v on v.event_id = e.id and v.deleted_at is null
        where e.id = $1`,
      [evA],
    );
    expect(still.rows[0]).toEqual({
      title: 'Aarav weds Meher (revised)',
      lock_version: 1,
      maps_url: 'https://maps.google.com/?cid=1',
    });
  });

  it('adding a ceremony (P5-17, untouched) flips the readiness checklist and keeps the event ETag', async () => {
    const ceremonyRes = await post(
      `/v1/events/${evA}/ceremonies`,
      {
        name: 'Sangeet',
        kind: 'sangeet',
        startsAt: { local: '2026-12-12T20:00', timeZone: 'Asia/Kolkata' },
      },
      {
        cookie: ownerCookie,
        'idempotency-key': `p602-idem-ceremony-${RUN}`,
      },
    );
    expect(ceremonyRes.status).toBe(201);
    const ceremony = (await ceremonyRes.json()) as { ceremonyId: string };
    createdCeremonyIds.push(ceremony.ceremonyId);

    const detailRes = await get(`/v1/events/${evA}`, { cookie: ownerCookie });
    expect(detailRes.status).toBe(200);
    const detail = eventDetailSchema.parse(await detailRes.json());
    expect(detail.readiness).toEqual({
      items: [
        { key: 'venue', done: true },
        { key: 'ceremonies', done: true },
      ],
      ready: true,
    });

    // PATCH venue: null clears (soft delete) → readiness venue false again.
    const cleared = await patchEvent(
      evA,
      { venue: null },
      { cookie: ownerCookie, 'if-match': evAEtag },
    );
    expect(cleared.status).toBe(200);
    evAEtag = cleared.headers.get('etag') ?? '';
    expect(eventSchema.parse(await cleared.json()).venue).toBeNull();
    const venueRows = await admin.query<{ deleted_at: Date | null }>(
      'select deleted_at from venues where event_id = $1 order by created_at asc',
      [evA],
    );
    expect(venueRows.rows).toHaveLength(1);
    expect(venueRows.rows[0]?.deleted_at).not.toBeNull();

    const detailAfter = eventDetailSchema.parse(
      await (await get(`/v1/events/${evA}`, { cookie: ownerCookie })).json(),
    );
    expect(detailAfter.readiness.items).toEqual([
      { key: 'venue', done: false },
      { key: 'ceremonies', done: true },
    ]);
    expect(detailAfter.readiness.ready).toBe(false);
    void ceremony;
  });

  it('two concurrent PATCHes with the same If-Match: exactly one 200 and one 412 per round', async () => {
    const app = buildApp();
    const rounds = 5;
    let etag = evAEtag;
    const outcomes: string[] = [];

    for (let round = 1; round <= rounds; round += 1) {
      const send = (label: 'A' | 'B') =>
        patchEvent(
          evA,
          { title: `Race ${round}${label}` },
          { cookie: ownerCookie, 'if-match': etag },
          app,
        );
      const [first, second] = await Promise.all([send('A'), send('B')]);
      const responses = [first, second] as const;
      const statuses = responses.map((res) => res.status).sort((a, b) => a - b);
      expect(statuses, `round ${round} statuses`).toEqual([200, 412]);

      const winner = responses.find((res) => res.status === 200);
      const loser = responses.find((res) => res.status === 412);
      if (winner === undefined || loser === undefined) {
        throw new Error(`round ${round}: expected one 200 and one 412, got ${statuses.join(',')}`);
      }
      const winnerBody = eventSchema.parse(await winner.json());
      const winnerEtag = winner.headers.get('etag') ?? '';
      expect(winnerEtag).toMatch(/^"\d+"$/);
      expect(winnerEtag).not.toBe(etag);
      expect(winnerBody.title).toMatch(new RegExp(`^Race ${round}[AB]$`));

      const loserError = await errorOf(loser);
      expect(loserError.code).toBe('VERSION_MISMATCH');
      expect(loserError.details).toEqual({ currentVersion: winnerEtag });

      const stored = await admin.query<{ title: string; lock_version: number }>(
        'select title, lock_version from events where id = $1',
        [evA],
      );
      expect(stored.rows[0]).toEqual({
        title: winnerBody.title,
        lock_version: winnerBody.lockVersion,
      });

      outcomes.push(`round ${round}: 200=${winnerBody.title} · 412 currentVersion=${winnerEtag}`);
      etag = winnerEtag;
    }
    console.log(`concurrent PATCH (lock_version), ${rounds} rounds — one 200 + one 412 each:`);
    for (const outcome of outcomes) console.log(`  ${outcome}`);
    evAEtag = etag;
  });

  it('slug rename appends event_slug_history; a taken or retired slug is 409 DUPLICATE', async () => {
    const oldSlug = baseCreate.slug;
    const newSlug = `aarav-meher-wedding-${RUN}`;
    const res = await patchEvent(
      evA,
      { slug: newSlug },
      { cookie: ownerCookie, 'if-match': evAEtag },
    );
    expect(res.status).toBe(200);
    evAEtag = res.headers.get('etag') ?? '';
    expect(eventSchema.parse(await res.json()).slug).toBe(newSlug);

    const history = await admin.query<{
      tenant_id: string;
      event_id: string;
      slug: string;
      retired_at: Date | null;
    }>('select tenant_id, event_id, slug, retired_at from event_slug_history where event_id = $1', [
      evA,
    ]);
    expect(history.rows).toHaveLength(1);
    expect(history.rows[0]).toMatchObject({
      tenant_id: PLATFORM_TENANT,
      event_id: evA,
      slug: oldSlug,
    });
    expect(history.rows[0]?.retired_at).not.toBeNull();

    // The other host's current slug is taken → 409 DUPLICATE.
    const taken = await patchEvent(
      evA,
      { slug: `other-host-one-${RUN}` },
      { cookie: ownerCookie, 'if-match': evAEtag },
    );
    expect(taken.status).toBe(409);
    const takenError = await errorOf(taken);
    expect(takenError.code).toBe('DUPLICATE');
    expect(takenError.details).toEqual({ field: 'slug' });

    // A retired slug stays reserved (old URL keeps redirecting) → 409 DUPLICATE.
    const retired = await patchEvent(
      evA,
      { slug: oldSlug },
      { cookie: ownerCookie, 'if-match': evAEtag },
    );
    expect(retired.status).toBe(409);
    expect((await errorOf(retired)).code).toBe('DUPLICATE');

    const still = await admin.query<{ slug: string; lock_version: number }>(
      'select slug, lock_version from events where id = $1',
      [evA],
    );
    expect(still.rows[0]?.slug).toBe(newSlug);
  });

  it('archive: DRAFT → ARCHIVED, idempotent on repeat, SUSPENDED → 409, outbox event.archived', async () => {
    const firstRes = await post(`/v1/events/${evB}/archive`, undefined, {
      cookie: ownerCookie,
      'x-request-id': REQUEST_ID,
    });
    // `post` JSON.stringifies undefined → no body; the archive route takes no body.
    expect(firstRes.status).toBe(200);
    expect(firstRes.headers.get('x-request-id')).toBe(REQUEST_ID);
    const first = eventSchema.parse(await firstRes.json());
    expect(first.status).toBe('ARCHIVED');
    expect(first.lockVersion).toBe(1);
    expect(firstRes.headers.get('etag')).toBe('"1"');

    const outboxAfterFirst = await outboxRowsFor(evB);
    expect(outboxAfterFirst.filter((row) => row.event_type === 'event.archived')).toHaveLength(1);

    // Repeat: naturally idempotent — same body, same ETag, no second outbox row.
    const repeatRes = await post(`/v1/events/${evB}/archive`, undefined, {
      cookie: ownerCookie,
    });
    expect(repeatRes.status).toBe(200);
    expect(eventSchema.parse(await repeatRes.json())).toEqual(first);
    expect(repeatRes.headers.get('etag')).toBe('"1"');
    expect(
      (await outboxRowsFor(evB)).filter((row) => row.event_type === 'event.archived'),
    ).toHaveLength(1);

    // A SUSPENDED event (admin-only state) cannot be archived by its host → 409.
    const suspendedId = await insertEventRow({
      workspaceId,
      ownerUserId,
      slug: `p602-suspended-${RUN}`,
      title: 'Suspended event',
      status: 'SUSPENDED',
      startsAt: '2026-12-12T14:00:00.000Z',
    });
    const suspendedRes = await post(`/v1/events/${suspendedId}/archive`, undefined, {
      cookie: ownerCookie,
    });
    expect(suspendedRes.status).toBe(409);
    const suspendedError = await errorOf(suspendedRes);
    expect(suspendedError.code).toBe('STATE_TRANSITION_INVALID');
    expect(suspendedError.details).toMatchObject({
      machine: 'event_lifecycle',
      from: 'SUSPENDED',
      to: 'ARCHIVED',
    });
    const suspendedStill = await admin.query<{ status: string }>(
      'select status from events where id = $1',
      [suspendedId],
    );
    expect(suspendedStill.rows[0]?.status).toBe('SUSPENDED');

    // Refusals: other host 403, other tenant 404.
    const otherHost = await post(`/v1/events/${evB}/archive`, undefined, {
      cookie: otherHostCookie,
    });
    expect(otherHost.status).toBe(403);
    const otherTenant = await post(`/v1/events/${evB}/archive`, undefined, {
      cookie: otherTenantCookie,
    });
    expect(otherTenant.status).toBe(404);

    // The archived event is still readable, and filter[status]=ARCHIVED lists it.
    expect((await get(`/v1/events/${evB}`, { cookie: ownerCookie })).status).toBe(200);
    const archivedList = eventListResponseSchema.parse(
      await (await get('/v1/events?filter[status]=ARCHIVED', { cookie: ownerCookie })).json(),
    );
    expect(archivedList.data.map((event) => event.eventId)).toContain(evB);
  });

  it('link-lifetime (L-1) is computed live: setting change, last-ceremony day and override move it', async () => {
    await insertEventRow({
      id: LT_EVENT,
      workspaceId,
      ownerUserId,
      slug: `p602-lifetime-${RUN}`,
      title: 'Link lifetime fixture',
      startsAt: '2026-12-12T14:00:00.000Z',
    });

    const expectLifetime = async (expected: string) => {
      const res = await get(`/v1/events/${LT_EVENT}/link-lifetime`, { cookie: ownerCookie });
      expect(res.status).toBe(200);
      const body = linkLifetimeResponseSchema.parse(await res.json());
      expect(body.linksEndAt).toBe(expected);
    };

    // 2026-12-12 19:30 Asia/Kolkata → local day ends 2026-12-12T18:30Z + 24 h.
    await expectLifetime('2026-12-13T18:30:00.000Z');

    // Change the admin setting as app_dev: applies at once, nothing stored on the event.
    const original = await admin.query<{ value: unknown; version: number }>(
      'select value, version from platform_settings where key = $1',
      ['events.link_lifetime_hours_after_event_day'],
    );
    expect(original.rows[0]?.value).toBe(24);
    try {
      await admin.query("update platform_settings set value = '48'::jsonb where key = $1", [
        'events.link_lifetime_hours_after_event_day',
      ]);
      await expectLifetime('2026-12-14T18:30:00.000Z');
    } finally {
      await admin.query("update platform_settings set value = '24'::jsonb where key = $1", [
        'events.link_lifetime_hours_after_event_day',
      ]);
    }
    await expectLifetime('2026-12-13T18:30:00.000Z');

    // A later function moves the anchor day: 2026-12-15 10:00 IST → day end 18:30Z + 24 h.
    await insertCeremonyRow({
      id: LT_CEREMONY,
      eventId: LT_EVENT,
      name: 'Reception',
      startsAt: '2026-12-15T04:30:00.000Z',
    });
    await expectLifetime('2026-12-16T18:30:00.000Z');

    // The admin-only override column wins over the setting (6 h after the day end).
    await admin.query('update events set link_lifetime_override_hours = 6 where id = $1', [
      LT_EVENT,
    ]);
    await expectLifetime('2026-12-16T00:30:00.000Z');
    await admin.query('update events set link_lifetime_override_hours = null where id = $1', [
      LT_EVENT,
    ]);
    await expectLifetime('2026-12-16T18:30:00.000Z');

    // Refusals: other host 403, other tenant 404, anonymous 401.
    expect(
      (await get(`/v1/events/${LT_EVENT}/link-lifetime`, { cookie: otherHostCookie })).status,
    ).toBe(403);
    expect(
      (await get(`/v1/events/${LT_EVENT}/link-lifetime`, { cookie: otherTenantCookie })).status,
    ).toBe(404);
    expect((await get(`/v1/events/${LT_EVENT}/link-lifetime`)).status).toBe(401);
  });

  it('calendar.ics: exact RFC 5545 golden file (fixed ids + fixed clock), one VEVENT per ceremony', async () => {
    await insertEventRow({
      id: ICS_EVENT,
      workspaceId,
      ownerUserId,
      slug: `p602-ics-${RUN}`,
      title: 'Aarav weds Meher',
      startsAt: '2026-12-12T14:00:00.000Z',
    });
    await admin.query(
      `insert into venues (id, tenant_id, event_id, name, address, city, google_place_id, maps_url, created_at)
       values ($1, $2, $3, 'Taj Palace', '2 Sardar Patel Marg', 'New Delhi', 'ChIJ123',
               'https://maps.google.com/?cid=1', now())`,
      [ICS_VENUE, PLATFORM_TENANT, ICS_EVENT],
    );
    await insertCeremonyRow({
      id: ICS_CEREMONY,
      eventId: ICS_EVENT,
      name: 'Wedding Ceremony',
      startsAt: '2026-12-12T14:00:00.000Z',
      endsAt: '2026-12-12T17:30:00.000Z',
      venueId: ICS_VENUE,
    });

    const fixedApp = buildApp({ clock: FIXED_ICS_CLOCK });
    const res = await fixedApp.request(`/v1/events/${ICS_EVENT}/calendar.ics`, {
      headers: { cookie: ownerCookie },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="event.ics"');

    const expected = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//InvitationHub//Event Calendar//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Aarav weds Meher',
      'X-WR-TIMEZONE:Asia/Kolkata',
      'BEGIN:VEVENT',
      `UID:${ICS_CEREMONY}@invitationhub.store`,
      'DTSTAMP:20261214T000000Z',
      'DTSTART:20261212T140000Z',
      'DTEND:20261212T173000Z',
      'SUMMARY:Wedding Ceremony',
      'LOCATION:Taj Palace\\, 2 Sardar Patel Marg\\, New Delhi',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    expect(await res.text()).toBe(`${expected}\r\n`);

    // An event with no functions → one VEVENT for the event itself.
    const noCeremonyRes = await post(
      '/v1/events',
      {
        type: 'wedding',
        title: 'Meher & family lunch',
        slug: `ics-no-ceremony-${RUN}`,
        startsAt: { local: '2026-12-12T19:30', timeZone: 'Asia/Kolkata' },
        childEvent: false,
      },
      { cookie: ownerCookie, 'idempotency-key': `p602-idem-ics-${RUN}` },
    );
    expect(noCeremonyRes.status).toBe(201);
    evIcsNoCeremony = eventSchema.parse(await noCeremonyRes.json()).eventId;
    createdEventIds.push(evIcsNoCeremony);
    createdEventSlugs.push(`ics-no-ceremony-${RUN}`);

    const ics2 = await (
      await fixedApp.request(`/v1/events/${evIcsNoCeremony}/calendar.ics`, {
        headers: { cookie: ownerCookie },
      })
    ).text();
    expect(ics2).toContain(`UID:${evIcsNoCeremony}@invitationhub.store`);
    expect(ics2).toContain('DTSTART:20261212T140000Z');
    expect(ics2).toContain('SUMMARY:Meher & family lunch');
    expect(ics2.match(/BEGIN:VEVENT/g)).toHaveLength(1);

    // Refusals.
    expect(
      (await get(`/v1/events/${ICS_EVENT}/calendar.ics`, { cookie: otherHostCookie })).status,
    ).toBe(403);
    expect(
      (await get(`/v1/events/${ICS_EVENT}/calendar.ics`, { cookie: otherTenantCookie })).status,
    ).toBe(404);
  });

  it('RLS + migration-006 privilege matrix: 0 rows without context / other tenant, staff switch widens, WITH CHECK refuses', async () => {
    const countAll = async (
      tenantId: TenantId | null,
      staffSwitch = false,
    ): Promise<{
      events: number;
      venues: number;
      slug_history: number;
      event_types: number;
      ceremonies: number;
    }> =>
      withTenantTx(db, { tenantId, actor: SYSTEM_ACTOR, clock }, async (tx) => {
        if (staffSwitch) {
          await tx.query("select set_config('app.staff_cross_tenant', 'on', true)");
        }
        const result = await tx.query<{
          events: number;
          venues: number;
          slug_history: number;
          event_types: number;
          ceremonies: number;
        }>(
          `select (select count(*)::int from events) as events,
                  (select count(*)::int from venues) as venues,
                  (select count(*)::int from event_slug_history) as slug_history,
                  (select count(*)::int from event_types) as event_types,
                  (select count(*)::int from ceremonies) as ceremonies`,
        );
        return (
          result.rows[0] ?? { events: 0, venues: 0, slug_history: 0, event_types: 0, ceremonies: 0 }
        );
      });

    const platform = idOf<'TenantId'>(PLATFORM_TENANT);
    const agency = idOf<'TenantId'>(AGENCY_TENANT);

    const noContext = await countAll(null);
    console.log(`RLS no context: ${JSON.stringify(noContext)}`);
    expect(noContext.events).toBe(0);
    expect(noContext.venues).toBe(0);
    expect(noContext.slug_history).toBe(0);
    expect(noContext.ceremonies).toBe(0);
    // event_types is a reference table: no RLS (DATA_MODEL §5) — readable without a tenant.
    expect(noContext.event_types).toBeGreaterThanOrEqual(8);

    const otherTenant = await countAll(agency);
    console.log(`RLS agency tenant: ${JSON.stringify(otherTenant)}`);
    expect(otherTenant.events).toBe(0);
    expect(otherTenant.venues).toBe(0);
    expect(otherTenant.slug_history).toBe(0);

    const ownTenant = await countAll(platform);
    console.log(`RLS platform tenant: ${JSON.stringify(ownTenant)}`);
    expect(ownTenant.events).toBeGreaterThanOrEqual(1);
    expect(ownTenant.slug_history).toBeGreaterThanOrEqual(1);

    // Control: the staff switch widens the same query (the zeros are the policy).
    const widened = await countAll(agency, true);
    expect(widened.events).toBe(ownTenant.events);

    // WITH CHECK: app_api cannot INSERT an event for another tenant (42501).
    const wrongTenantInsert = await appPool.connect().then(async (client) => {
      try {
        await client.query('BEGIN');
        await client.query("select set_config('app.tenant_id', $1, true)", [AGENCY_TENANT]);
        await client.query(
          `insert into events
               (id, tenant_id, workspace_id, owner_user_id, slug, title, event_type_id,
                features_minor, timezone, starts_at, status, language, lock_version, created_at, updated_at)
             values (gen_random_uuid(), $1, $2, $3, $4, 'rls probe', $5, false, 'Asia/Kolkata', now(),
                     'DRAFT', 'en', 0, now(), now())`,
          [PLATFORM_TENANT, workspaceId, ownerUserId, `p602-rls-probe-${RUN}`, EVENT_TYPES.wedding],
        );
        await client.query('COMMIT');
        return 'committed';
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        return (error as { code?: string }).code ?? 'error';
      } finally {
        client.release();
      }
    });
    expect(wrongTenantInsert).toBe('42501');

    // The migration-006 grant matrix, measured from the catalogue.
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
              (values ('events'), ('venues'), ('event_types'), ('event_slug_history'), ('ceremonies')) as t(tbl)
        order by r.role, t.tbl`,
    );
    const priv = new Map(privileges.rows.map((row) => [`${row.role}:${row.tbl}`, row]));
    const expectPriv = (
      role: string,
      tbl: string,
      expected: { sel: boolean; ins: boolean; upd: boolean; del: boolean },
    ) => {
      expect(priv.get(`${role}:${tbl}`), `${role} on ${tbl}`).toMatchObject({
        ...expected,
        trunc: false,
      });
    };
    expectPriv('app_api', 'events', { sel: true, ins: true, upd: true, del: false });
    expectPriv('app_api', 'venues', { sel: true, ins: true, upd: true, del: false });
    expectPriv('app_api', 'event_types', { sel: true, ins: false, upd: false, del: false });
    expectPriv('app_api', 'event_slug_history', { sel: true, ins: true, upd: false, del: false });
    expectPriv('app_api', 'ceremonies', { sel: true, ins: true, upd: true, del: false });
    // app_worker: only the events.end-scheduler verbs — SELECT, UPDATE on events and SELECT
    // on ceremonies (the last-ceremony anchor); nothing on venues / event_types / slug history.
    expectPriv('app_worker', 'events', { sel: true, ins: false, upd: true, del: false });
    expectPriv('app_worker', 'ceremonies', { sel: true, ins: false, upd: false, del: false });
    for (const tbl of ['venues', 'event_types', 'event_slug_history']) {
      expectPriv('app_worker', tbl, { sel: false, ins: false, upd: false, del: false });
    }
    for (const tbl of ['events', 'venues', 'event_types', 'event_slug_history', 'ceremonies']) {
      expectPriv('app_report', tbl, { sel: false, ins: false, upd: false, del: false });
    }

    // Under SET ROLE app_worker the RLS policy binds too: no rows for another tenant.
    const workerPool = roleSqlPool(admin, 'app_worker');
    const workerAgencyCount = await withTenantTx(
      workerPool,
      { tenantId: agency, actor: SYSTEM_ACTOR, clock },
      async (tx) => {
        const result = await tx.query<{ n: number }>('select count(*)::int as n from events');
        return result.rows[0]?.n ?? -1;
      },
    );
    expect(workerAgencyCount).toBe(0);
  });

  it('events.end-scheduler runs as app_worker: PUBLISHED + past anchor → ENDED + event.ended; others untouched; second tick no-op', async () => {
    // Fixtures (all in the owner's workspace, tenant PLATFORM).
    await insertEventRow({
      id: SCHED_PAST,
      workspaceId,
      ownerUserId,
      slug: `p602-sched-past-${RUN}`,
      title: 'Scheduler past PUBLISHED',
      status: 'PUBLISHED',
      startsAt: '2026-12-01T09:00:00.000Z',
    });
    await insertEventRow({
      id: SCHED_FUTURE,
      workspaceId,
      ownerUserId,
      slug: `p602-sched-future-${RUN}`,
      title: 'Scheduler future PUBLISHED',
      status: 'PUBLISHED',
      startsAt: '2027-01-10T09:00:00.000Z',
    });
    await insertEventRow({
      id: SCHED_DRAFT_PAST,
      workspaceId,
      ownerUserId,
      slug: `p602-sched-draft-${RUN}`,
      title: 'Scheduler past DRAFT',
      status: 'DRAFT',
      startsAt: '2026-12-01T09:00:00.000Z',
    });
    await insertEventRow({
      id: SCHED_SUSPENDED_PAST,
      workspaceId,
      ownerUserId,
      slug: `p602-sched-suspended-${RUN}`,
      title: 'Scheduler past SUSPENDED',
      status: 'SUSPENDED',
      startsAt: '2026-12-01T09:00:00.000Z',
    });
    await insertEventRow({
      id: SCHED_ARCHIVED_PAST,
      workspaceId,
      ownerUserId,
      slug: `p602-sched-archived-${RUN}`,
      title: 'Scheduler past ARCHIVED',
      status: 'ARCHIVED',
      startsAt: '2026-12-01T09:00:00.000Z',
    });
    await insertEventRow({
      id: SCHED_LATE_CEREMONY,
      workspaceId,
      ownerUserId,
      slug: `p602-sched-late-ceremony-${RUN}`,
      title: 'Scheduler late ceremony',
      status: 'PUBLISHED',
      startsAt: '2026-12-01T09:00:00.000Z',
    });
    await insertCeremonyRow({
      eventId: SCHED_LATE_CEREMONY,
      name: 'Late function',
      startsAt: '2027-02-01T10:00:00.000Z',
      endsAt: '2027-02-01T14:00:00.000Z',
    });
    await insertEventRow({
      id: SCHED_FUTURE_END,
      workspaceId,
      ownerUserId,
      slug: `p602-sched-future-end-${RUN}`,
      title: 'Scheduler future endsAt',
      status: 'PUBLISHED',
      startsAt: '2026-12-01T09:00:00.000Z',
      endsAt: '2027-03-01T09:00:00.000Z',
    });

    const workerDb = roleSqlPool(admin, 'app_worker');
    const asOf = '2026-12-14T00:00:00.000Z';
    const contextFor = (jobId: string): JobContext => ({
      queue: 'events',
      jobName: 'events.end-scheduler',
      jobId,
      attempt: 1,
      envelope: {
        jobVersion: 1,
        tenantId: null,
        causationId: 'scheduler:events.end-scheduler',
        idempotencyKey: 'scheduler:events.end-scheduler',
        data: { asOf },
      },
      clock,
      ids,
      logger: createWorkerNullLogger(),
      metrics: createRecordingMetrics(),
      db: workerDb,
      analyticsDb: null,
      flags,
      signal: new AbortController().signal,
    });

    // Tick 1 — as app_worker (SET ROLE drops the superuser attributes).
    await eventsEndScheduler(contextFor(`tick-1-${RUN}`));

    const statusOf = async (id: string) =>
      (
        await admin.query<{ status: string; lock_version: number }>(
          'select status, lock_version from events where id = $1',
          [id],
        )
      ).rows[0];

    expect(await statusOf(SCHED_PAST)).toEqual({ status: 'ENDED', lock_version: 1 });
    expect(await statusOf(SCHED_FUTURE)).toEqual({ status: 'PUBLISHED', lock_version: 0 });
    expect(await statusOf(SCHED_DRAFT_PAST)).toEqual({ status: 'DRAFT', lock_version: 0 });
    expect(await statusOf(SCHED_SUSPENDED_PAST)).toEqual({ status: 'SUSPENDED', lock_version: 0 });
    expect(await statusOf(SCHED_ARCHIVED_PAST)).toEqual({ status: 'ARCHIVED', lock_version: 0 });
    expect(await statusOf(SCHED_LATE_CEREMONY)).toEqual({ status: 'PUBLISHED', lock_version: 0 });
    expect(await statusOf(SCHED_FUTURE_END)).toEqual({ status: 'PUBLISHED', lock_version: 0 });

    const endedOutbox = await outboxRowsFor(SCHED_PAST);
    expect(endedOutbox.filter((row) => row.event_type === 'event.ended')).toHaveLength(1);
    const endedRow = endedOutbox.find((row) => row.event_type === 'event.ended');
    expect(endedRow).toMatchObject({
      tenant_id: PLATFORM_TENANT,
      aggregate_type: 'event',
      aggregate_id: SCHED_PAST,
      event_version: 1,
      published_at: null,
    });
    expect(endedRow?.payload).toMatchObject({
      eventId: SCHED_PAST,
      endedAt: asOf,
    });
    // Nothing else got an event.ended row.
    for (const id of [
      SCHED_FUTURE,
      SCHED_DRAFT_PAST,
      SCHED_SUSPENDED_PAST,
      SCHED_ARCHIVED_PAST,
      SCHED_LATE_CEREMONY,
      SCHED_FUTURE_END,
    ]) {
      expect(
        (await outboxRowsFor(id)).filter((row) => row.event_type === 'event.ended'),
        id,
      ).toHaveLength(0);
    }

    // Same tick delivered again (same BullMQ job id) → replayed, nothing changes.
    await eventsEndScheduler(contextFor(`tick-1-${RUN}`));
    expect(await outboxRowsFor(SCHED_PAST)).toHaveLength(1);

    // Next tick (new job id) → the ended event is no longer PUBLISHED: still one outbox row.
    await eventsEndScheduler(contextFor(`tick-2-${RUN}`));
    expect(await statusOf(SCHED_PAST)).toEqual({ status: 'ENDED', lock_version: 1 });
    expect(await outboxRowsFor(SCHED_PAST)).toHaveLength(1);
  });

  it('the relay publishes event.ended to notifications.thank-you-plan and keeps event.updated unrouted', async () => {
    const added: { name: string; data: unknown; opts: unknown }[] = [];
    const fakeNotificationsQueue = {
      add: async (name: string, data: unknown, opts: unknown) => {
        added.push({ name, data, opts });
        return { id: (opts as { jobId?: string } | undefined)?.jobId ?? name };
      },
    } as unknown as Queue;
    const metrics = createRecordingMetrics();
    const publisher = createOutboxPublisher({
      config: loadWorkerConfig(),
      queues: new Map<string, Queue>([['notifications', fakeNotificationsQueue]]),
      metrics,
      logger: createWorkerNullLogger(),
    });
    const result = await relayOutboxOnce(db, { clock, ids }, { publisher, limit: 500 });
    console.log(`relay pass: ${JSON.stringify(result)}`);
    expect(result.claimed).toBeGreaterThanOrEqual(1);

    const endedOutboxRow = (await outboxRowsFor(SCHED_PAST)).find(
      (row) => row.event_type === 'event.ended',
    );
    expect(endedOutboxRow).toBeDefined();

    const endedJobs = added.filter((job) => job.name === 'notifications.thank-you-plan');
    const endedJob = endedJobs.find(
      (job) =>
        (job.data as { data?: { aggregateId?: string; payload?: { eventId?: string } } }).data
          ?.aggregateId === SCHED_PAST,
    );
    expect(endedJob).toBeDefined();
    // The relay's job id is `<outbox event id>.<job>` (QUEUES_AND_JOBS "Outbox relay").
    expect((endedJob?.opts as { jobId?: string } | undefined)?.jobId).toBe(
      `${endedOutboxRow?.id ?? ''}.notifications.thank-you-plan`,
    );
    expect(
      (endedJob?.data as { data?: { payload?: { eventId?: string; endedAt?: string } } }).data
        ?.payload,
    ).toMatchObject({ eventId: SCHED_PAST, endedAt: '2026-12-14T00:00:00.000Z' });

    // event.updated has no declared route: the row stays unpublished with the honest failure.
    const updatedRows = await outboxRowsFor(evA);
    const updated = updatedRows.find((row) => row.event_type === 'event.updated');
    expect(updated).toBeDefined();
    expect(updated?.published_at).toBeNull();
    expect(updated?.attempts).toBeGreaterThanOrEqual(1);
    expect(updated?.last_error).toContain('has no declared route');
    expect(
      metrics.samples.some(
        (sample) =>
          sample.name === 'worker_outbox_unrouted_total' &&
          sample.tags['eventType'] === 'event.updated',
      ),
    ).toBe(true);
  });
});
