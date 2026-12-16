import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '@inv/api';
import {
  errorEnvelopeSchema,
  generateLinksResponseSchema,
  hostLinkSchema,
  publicLinkSchema,
  resolveLinkResponseSchema,
  revokeLinkResponseSchema,
} from '@inv/contracts';
import {
  FixedClock,
  createIdGenerator,
  createRecordingMetrics,
  createSecretBox,
  fromPgPool,
  generateCapabilityToken,
  hashCapabilityToken,
  idOf,
  parseTokenKeyRing,
  relayOutboxOnce,
  withTenantTx,
  type Actor,
  type IdGenerator,
  type SecretBox,
  type SqlPool,
} from '@inv/core';
import {
  createLinksGenerateBulk,
  createNullLogger as createWorkerNullLogger,
  createOutboxPublisher,
  createTokensReencrypt,
  linksLifetimeRecompute,
  linksLifetimeTransition,
  linksRecordOpen,
  loadWorkerConfig,
  type JobContext,
  type Logger as WorkerLogger,
} from '@inv/worker';
import type { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createUserPrincipalResolver } from '../../apps/api/src/auth/principal.ts';
import { createAuthServer, type AuthHandler } from '../../apps/api/src/auth/server.ts';
import { createNullLogger } from '../../apps/api/src/http/logger.ts';
import { createEventRepository } from '../../apps/api/src/modules/events/repository.ts';
import { createGuestsRepository } from '../../apps/api/src/modules/guests/repository.ts';
import {
  createLinksRepository,
  type LinkBulkQueue,
  type LinksRepository,
} from '../../apps/api/src/modules/links/repository.ts';

/**
 * P6-06 — personal links, public link, resolver and link lifetime on the real local stack:
 * PostgreSQL 17.12 `ih_p505` (migrations 001–009 + seed) as `app_api` / `app_worker` /
 * `app_dev`, Valkey 9.0.6, Better Auth sessions, the real policy guard, the service guard
 * (interim bearer credential) and the real repositories (RLS tenant context per transaction).
 *
 * What is proven, end to end:
 *  - migration 009: `link_events` is a partitioned table with monthly partitions
 *    (2026_12 … 2027_03) + the pre-2026-12 legacy partition, inserts land in the month's
 *    partition, an insert outside the range fails loudly, `ensure_month_partition()` works;
 *    `resolve_guest_link()` is SECURITY DEFINER owned by the NOLOGIN `db_resolver`
 *    (no login/bypassrls/superuser), fixed `search_path = public`, EXECUTE only `app_api`
 *    (PUBLIC and `app_worker` refused), returns only the 8 resolve columns; the partial
 *    unique index `guest_links_one_active_per_guest` + RLS ENABLE/FORCE on guest_links,
 *    guest_link_stats, link_events; the exact grant matrix for app_api / app_worker /
 *    app_report;
 *  - tokens: 22-char base62; the row stores ONLY `token_hash = SHA-256(token)` and the
 *    AES-256-GCM ciphertext with `token_key_id` + AAD = link id; the host link endpoint
 *    decrypts it and returns the canonical URL; access logging (link_events
 *    PREVIEW_FETCHED + `link.url_read` log line without the token); no list carries a token;
 *  - POST links:generate: sync 201 {generated}, skipped already-active guests, idempotent
 *    replay + key reuse 409, unknown guest 400, no published invitation 409; >500 guests →
 *    202 {jobId} enqueue through the injected bulk queue and the `links.generate-bulk`
 *    handler creates all 501 links as `app_worker` (duplicate delivery deduplicated);
 *  - one ACTIVE GUEST link per guest (partial unique index — app_api duplicate INSERT →
 *    23505 on `guest_links_one_active_per_guest`);
 *  - revoke (idempotent), regenerate (old → SUPERSEDED, new token), public-link enable /
 *    disable (PUBLIC guest_links row, `/e/{token}` URL), guest delete revokes the active link;
 *  - the resolver: 200 ACTIVE with exactly the resolve fields, 410 variants for
 *    REVOKED/SUPERSEDED/ENDED/SUSPENDED (+ ARCHIVED → ENDED), uniform 404 for unknown and
 *    malformed tokens (identical body, identical query count, indistinguishable timing),
 *    service realm gate (401/503);
 *  - lifetime computed live (L-1): resolver boundary == GET /link-lifetime, changing the
 *    settings row flips resolve ACTIVE → 410 LINK_EXPIRED with NO event/row write; ceremony
 *    anchor (last ceremony day) respected;
 *  - outbox: link.created / link.revoked / link.superseded / link.opened / event.links_ended /
 *    link.expired_open rows; relay → links.record-open runs as app_worker and writes
 *    link_events OPENED_FIRST → OPENED → EXPIRED_OPEN + guest_link_stats counters;
 *    links.lifetime-transition emits event.links_ended once; links.lifetime-recompute counts
 *    the flipping events; tokens.reencrypt re-encrypts k1 → k2 keeping every token valid;
 *  - cross-tenant 404 / same-tenant other-host 403 / 401; RLS 0 rows without context and for
 *    another tenant, staff switch widens, WITH CHECK refuses a cross-tenant INSERT (42501).
 *
 * Synthetic data only; every row created here is removed in afterAll (the settings row is
 * restored to 24 h).
 */

const ADMIN_DATABASE_URL =
  process.env['ADMIN_DATABASE_URL'] ?? 'postgresql://app_dev@127.0.0.1:5432/ih_p505';
const APP_DATABASE_URL =
  process.env['APP_DATABASE_URL'] ?? 'postgresql://app_api@127.0.0.1:5432/ih_p505';
const VALKEY_URL = process.env['VALKEY_URL'] ?? 'redis://localhost:6379';
const MIGRATION_009_SQL = fileURLToPath(
  new URL(
    '../../packages/db/prisma/migrations/20261216210000_links_tokens_resolver/migration.sql',
    import.meta.url,
  ),
);

const PLATFORM_TENANT = '01900000-0000-7000-8000-000000000001';
const AGENCY_TENANT = '01900000-0000-7000-8000-000000000002';
const TEST_AUTH_SECRET = 'integration-test-secret-0123456789abcdef';
const APP_ORIGIN = 'http://app.localhost';
const PASSWORD = 'test-only-password-1';
const SERVICE_TOKEN = 'p606-integration-service-token-0001';
const INVITE_BASE = 'https://invite.invitationhub.store';
const SETTING_KEY = 'events.link_lifetime_hours_after_event_day';
const RUN = randomUUID().slice(0, 8);
const REQUEST_ID = '01900000-0000-7000-8000-0000000009c1';
const T0 = new Date('2026-12-16T10:00:00Z');

const clock = new FixedClock(T0);
const idsGenerator: IdGenerator = createIdGenerator(clock);
const SYSTEM_ACTOR: Actor = { type: 'system', job: 'p606-links-integration' };

const now0 = (): string => clock.now().toISOString();

let admin: Pool;
let authPool: Pool;
let appPool: Pool;
let db: SqlPool;
let redis: Redis;
let auth: AuthHandler;
let secretBox: SecretBox;
let eventsRepository: ReturnType<typeof createEventRepository>;
let guestsRepository: ReturnType<typeof createGuestsRepository>;
let linksRepository: LinksRepository;
const linkLogLines: { message: string; fields: Record<string, unknown> }[] = [];

let ownerCookie = '';
let otherHostCookie = '';
let otherTenantCookie = '';
let ownerUserId = '';
let otherHostUserId = '';
let otherTenantUserId = '';
let workspaceId = '';
let otherWorkspaceId = '';
let eventTypeId = '';
let templateId = '';
let templateVersionId = '';
let mainVersionId = '';
let evMain = '';
let evNoInvite = '';
let evSuspended = '';
let evArchived = '';
let evBulk = '';
let evOtherHost = '';
let evOtherTenant = '';
let cerMain = '';
let guestAsha = '';
let guestRavi = '';
let guestNoLink = '';
let linkAshaId = '';
let linkAshaToken = '';
const createdEventIds: string[] = [];
const createdGuestIds: string[] = [];
const createdSettingVersionIds: string[] = [];

function buildApp(options: { clock?: FixedClock; links?: LinksRepository } = {}) {
  return createApp({
    clock: options.clock ?? clock,
    logger: createNullLogger(),
    settings: null,
    probes: {},
    auth,
    resolvePrincipal: createUserPrincipalResolver(authPool),
    events: eventsRepository,
    guests: guestsRepository,
    links: options.links ?? linksRepository,
    internalServiceToken: SERVICE_TOKEN,
    newRequestId: () => idsGenerator.uuidv7(),
  });
}

async function api(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  options: {
    cookie?: string;
    body?: unknown;
    headers?: Record<string, string>;
    app?: ReturnType<typeof createApp>;
  } = {},
): Promise<Response> {
  const app = options.app ?? buildApp();
  const headers: Record<string, string> = {
    origin: APP_ORIGIN,
    'x-request-id': REQUEST_ID,
    ...(options.cookie === undefined ? {} : { cookie: options.cookie }),
    ...options.headers,
  };
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  return app.request(path, {
    method,
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
}

async function errorOf(res: Response) {
  return errorEnvelopeSchema.parse(await res.json()).error;
}

function serviceHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return { authorization: `Bearer ${SERVICE_TOKEN}`, ...extra };
}

async function signUpAndSignIn(label: string) {
  const email = `p606-${label}-${RUN}@example.invalid`;
  const signup = await api('POST', '/v1/auth/sign-up/email', {
    body: { email, password: PASSWORD, name: `P6-06 ${label}` },
  });
  expect(signup.status).toBe(202);
  const signin = await api('POST', '/v1/auth/sign-in/email', {
    body: { email, password: PASSWORD },
  });
  expect(signin.status).toBe(200);
  const raw = signin.headers.getSetCookie().find((value) => value.startsWith('__Host-ws_session='));
  if (raw === undefined) throw new Error(`sign-in for ${label} set no __Host-ws_session cookie`);
  const cookie = raw.split(';')[0] ?? '';
  const user = await admin.query<{ id: string }>('select id from users where email = $1', [email]);
  const id = user.rows[0]?.id ?? '';
  expect(id).not.toBe('');
  return { cookie, userId: id, email };
}

/** A `SqlPool` whose connections run `SET ROLE app_worker` (NOLOGIN role, migration 001). */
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
          client
            .query('RESET ROLE')
            .catch(() => undefined)
            .finally(() => client.release());
        },
      };
    },
  };
}

function workerContext(options: {
  queue: string;
  jobName: string;
  jobId: string;
  envelope: JobContext['envelope'];
  dbPool?: SqlPool;
  logger?: WorkerLogger;
  metrics?: ReturnType<typeof createRecordingMetrics>;
}): JobContext {
  return {
    queue: options.queue,
    jobName: options.jobName,
    jobId: options.jobId,
    attempt: 1,
    envelope: options.envelope,
    clock,
    ids: idsGenerator,
    logger: options.logger ?? createWorkerNullLogger(),
    metrics: options.metrics ?? createRecordingMetrics(),
    db: options.dbPool ?? roleSqlPool(admin, 'app_worker'),
    analyticsDb: null,
    flags: null as never,
    signal: new AbortController().signal,
  };
}

function capturingLogger(): {
  logger: WorkerLogger;
  lines: { message: string; fields: Record<string, unknown> }[];
} {
  const lines: { message: string; fields: Record<string, unknown> }[] = [];
  const push = (
    message: string,
    fields?: Record<string, string | number | boolean | null | undefined>,
  ) => {
    lines.push({ message, fields: { ...(fields ?? {}) } });
  };
  return { lines, logger: { info: push, warn: push, error: push } };
}

interface OutboxRow {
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
}

async function outboxFor(aggregateId: string): Promise<OutboxRow[]> {
  const result = await admin.query<OutboxRow>(
    `select id, tenant_id, aggregate_type, aggregate_id, event_type, event_version, payload,
            published_at, attempts, last_error
       from outbox_events
      where aggregate_id = $1
      order by created_at asc, id asc`,
    [aggregateId],
  );
  return result.rows;
}

async function createEvent(
  slugSuffix: string,
  options: {
    ownerUserId?: string;
    workspaceId?: string;
    tenantId?: string;
    status?: string;
    startsAt?: string;
    endsAt?: string;
  } = {},
): Promise<string> {
  const result = await admin.query<{ id: string }>(
    `insert into events
       (id, tenant_id, workspace_id, owner_user_id, slug, title, event_type_id, timezone,
        starts_at, ends_at, status, updated_at)
     values (gen_random_uuid(), $1, $2, $3, $4, 'Aarav weds Meher', $5, 'Asia/Kolkata', $6, $7,
             $8::"EventStatus", now())
     returning id`,
    [
      options.tenantId ?? PLATFORM_TENANT,
      options.workspaceId ?? workspaceId,
      options.ownerUserId ?? ownerUserId,
      `p606-${slugSuffix}-${RUN}`,
      eventTypeId,
      options.startsAt ?? '2026-12-15T14:00:00.000Z',
      options.endsAt ?? '2026-12-15T14:00:00.000Z',
      options.status ?? 'PUBLISHED',
    ],
  );
  const id = result.rows[0]?.id ?? '';
  expect(id).not.toBe('');
  createdEventIds.push(id);
  return id;
}

async function attachPublishedInvitation(
  eventId: string,
): Promise<{ invitationId: string; versionId: string }> {
  const invitationId = idsGenerator.uuidv7();
  const versionId = idsGenerator.uuidv7();
  await admin.query(
    `insert into invitations (id, tenant_id, event_id, template_id, created_at, updated_at)
     values ($1, $2, $3, $4, now(), now())`,
    [invitationId, PLATFORM_TENANT, eventId, templateId],
  );
  await admin.query(
    `insert into invitation_versions
       (id, tenant_id, invitation_id, version_no, template_version_id, content, content_hash,
        published_by, published_at)
     values ($1, $2, $3, 1, $4, '{}'::jsonb, $5, $6, now())`,
    [versionId, PLATFORM_TENANT, invitationId, templateVersionId, `hash-${versionId}`, ownerUserId],
  );
  await admin.query('update invitations set published_version_id = $2 where id = $1', [
    invitationId,
    versionId,
  ]);
  return { invitationId, versionId };
}

async function insertGuest(eventId: string, firstName: string, locale = 'en-IN'): Promise<string> {
  const result = await admin.query<{ id: string }>(
    `insert into guests
       (id, tenant_id, event_id, first_name, display_name, locale, status, source, created_at, updated_at)
     values (gen_random_uuid(), $1, $2, $3, $3, $4, 'ACTIVE', 'MANUAL', now(), now())
     returning id`,
    [PLATFORM_TENANT, eventId, firstName, locale],
  );
  const id = result.rows[0]?.id ?? '';
  createdGuestIds.push(id);
  return id;
}

/** Parse the 22-char token out of a host link URL and check the format. */
function tokenFromUrl(url: string): string {
  const parts = url.split('/');
  const token = parts[parts.length - 1] ?? '';
  expect(token).toMatch(/^[0-9A-Za-z]{22}$/);
  return token;
}

beforeAll(async () => {
  admin = new Pool({ connectionString: ADMIN_DATABASE_URL, max: 8 });
  await admin.query('select 1');
  authPool = new Pool({ connectionString: APP_DATABASE_URL, max: 4 });
  appPool = new Pool({ connectionString: APP_DATABASE_URL, max: 8 });
  db = fromPgPool(appPool);
  redis = new Redis(VALKEY_URL, { maxRetriesPerRequest: 1 });

  const migrated = await admin.query<{ present: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM _prisma_migrations
        WHERE migration_name = '20261216210000_links_tokens_resolver' AND finished_at IS NOT NULL
     ) AS present`,
  );
  if (migrated.rows[0]?.present !== true) {
    throw new Error(
      `Database ${ADMIN_DATABASE_URL} is missing migration 009 (links_tokens_resolver). ` +
        'Run `DATABASE_URL=… pnpm --dir packages/db migrate:deploy` first.',
    );
  }
  const tenants = await admin.query<{ n: number }>('select count(*)::int as n from tenants');
  if ((tenants.rows[0]?.n ?? 0) < 2) {
    throw new Error('The P5-04 seed is missing (need the platform + agency tenants).');
  }

  const keysJson = JSON.stringify({
    k1: randomBytes(32).toString('base64'),
    k2: randomBytes(32).toString('base64'),
  });
  secretBox = createSecretBox(parseTokenKeyRing({ keysJson, activeKid: 'k1' }));

  auth = createAuthServer({
    pool: authPool,
    secret: TEST_AUTH_SECRET,
    baseUrl: APP_ORIGIN,
    trustedOrigins: [APP_ORIGIN],
    defaultTenantId: PLATFORM_TENANT,
  });

  eventsRepository = createEventRepository(db, { clock, ids: idsGenerator });
  guestsRepository = createGuestsRepository(db, { clock, ids: idsGenerator });
  linksRepository = createLinksRepository(db, {
    clock,
    ids: idsGenerator,
    secretBox,
    inviteBaseUrl: INVITE_BASE,
    bulkQueue: null,
    logger: {
      info(message, fields) {
        linkLogLines.push({ message, fields: { ...fields } });
      },
    },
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

  const ws = await admin.query<{ id: string }>(
    `insert into workspaces (id, tenant_id, kind, name, owner_user_id, created_at, updated_at)
     values (gen_random_uuid(), $1, 'PERSONAL', $2, $3, now(), now()) returning id`,
    [PLATFORM_TENANT, `P6-06 owner ${RUN}`, ownerUserId],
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
    [PLATFORM_TENANT, `P6-06 other ${RUN}`, otherHostUserId],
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
    [`p606-${RUN}`],
  );
  eventTypeId = et.rows[0]?.id ?? '';

  // Template + version fixture rows (templates stay INCOMPLETE, L-39 — this is a fixture only).
  templateId = idsGenerator.uuidv7();
  templateVersionId = idsGenerator.uuidv7();
  await admin.query(
    `insert into templates (id, slug, status, current_version_id, created_by, created_at, updated_at)
     values ($1, $2, 'PUBLISHED'::"TemplateStatus", null, $3, now(), now())`,
    [templateId, `p606-fixture-${RUN}`, ownerUserId],
  );
  await admin.query(
    `insert into template_versions
       (id, template_id, semver, status, manifest, data_schema, languages, styles, tiers,
        perf_budget, content_hash, patch_compatible, created_at)
     values ($1, $2, '1.0.0', 'PUBLISHED'::"TemplateVersionStatus", '{}'::jsonb, '{}'::jsonb,
             array['en'], array['classic'], array['2d'], '{}'::jsonb, $3, false, now())`,
    [templateVersionId, templateId, `template-hash-${RUN}`],
  );
  await admin.query('update templates set current_version_id = $2 where id = $1', [
    templateId,
    templateVersionId,
  ]);

  // Main event: PUBLISHED, anchor day 2026-12-15 IST, but the last ceremony runs on
  // 2026-12-16 IST → the live boundary uses the ceremony day (2026-12-16 local end =
  // 2026-12-16T18:30:00Z, +24 h = 2026-12-17T18:30:00Z).
  evMain = await createEvent('main');
  const cer = await admin.query<{ id: string }>(
    `insert into ceremonies (id, tenant_id, event_id, name, starts_at, ends_at, sort, created_at)
     values (gen_random_uuid(), $1, $2, 'Wedding', $3, $4, 0, now()) returning id`,
    [PLATFORM_TENANT, evMain, '2026-12-16T10:00:00.000Z', '2026-12-16T14:00:00.000Z'],
  );
  cerMain = cer.rows[0]?.id ?? '';
  const mainInvite = await attachPublishedInvitation(evMain);
  mainVersionId = mainInvite.versionId;

  evNoInvite = await createEvent('noinvite');
  evSuspended = await createEvent('suspended');
  await attachPublishedInvitation(evSuspended);
  evArchived = await createEvent('archived');
  await attachPublishedInvitation(evArchived);
  evBulk = await createEvent('bulk');
  await attachPublishedInvitation(evBulk);
  evOtherHost = await createEvent('otherhost', { workspaceId: otherWorkspaceId });
  await admin.query('update events set owner_user_id = $2 where id = $1', [
    evOtherHost,
    otherHostUserId,
  ]);
  const otherTenantWorkspace = await admin.query<{ id: string }>(
    `insert into workspaces (id, tenant_id, kind, name, owner_user_id, created_at, updated_at)
     values (gen_random_uuid(), $1, 'PERSONAL', $2, $3, now(), now()) returning id`,
    [AGENCY_TENANT, `P6-06 agency ${RUN}`, otherTenantUserId],
  );
  const agencyWorkspaceId = otherTenantWorkspace.rows[0]?.id ?? '';
  await admin.query(
    `insert into memberships (id, tenant_id, workspace_id, user_id, role, permissions, created_at)
     values (gen_random_uuid(), $1, $2, $3, 'OWNER', '{}', now())`,
    [AGENCY_TENANT, agencyWorkspaceId, otherTenantUserId],
  );
  evOtherTenant = await createEvent('othertenant', {
    tenantId: AGENCY_TENANT,
    workspaceId: agencyWorkspaceId,
    ownerUserId: otherTenantUserId,
  });

  guestAsha = await insertGuest(evMain, 'Asha', 'hi-IN');
  guestRavi = await insertGuest(evMain, 'Ravi', 'en-IN');
  guestNoLink = await insertGuest(evMain, 'Neel');

  expect(
    [
      ownerUserId,
      workspaceId,
      otherWorkspaceId,
      eventTypeId,
      templateId,
      templateVersionId,
      evMain,
      evNoInvite,
      evSuspended,
      evArchived,
      evBulk,
      evOtherHost,
      evOtherTenant,
      cerMain,
      guestAsha,
      guestRavi,
    ].every((v) => v !== ''),
  ).toBe(true);
});

afterAll(async () => {
  try {
    // Restore the live setting and remove the test setting versions.
    await admin
      ?.query(
        `update platform_settings set value = '24'::jsonb, updated_at = now()
          where key = 'events.link_lifetime_hours_after_event_day'`,
      )
      .catch(() => undefined);
    if (createdSettingVersionIds.length > 0) {
      await admin?.query('delete from platform_setting_versions where id = any($1::uuid[])', [
        createdSettingVersionIds,
      ]);
    }
    await admin?.query('drop table if exists link_events_2027_04').catch(() => undefined);

    if (createdEventIds.length > 0) {
      const links = await admin?.query<{ id: string }>(
        'select id from guest_links where event_id = any($1::uuid[])',
        [createdEventIds],
      );
      const linkIds = (links?.rows ?? []).map((row) => row.id);
      const guestsAll = await admin?.query<{ id: string }>(
        'select id from guests where event_id = any($1::uuid[])',
        [createdEventIds],
      );
      const guestIds = [
        ...new Set([...(guestsAll?.rows ?? []).map((row) => row.id), ...createdGuestIds]),
      ];
      const aggregateIds = [...linkIds, ...guestIds, ...createdEventIds];
      await admin?.query('delete from outbox_events where aggregate_id = any($1::text[])', [
        aggregateIds,
      ]);
      if (linkIds.length > 0) {
        await admin?.query('delete from guest_link_stats where link_id = any($1::uuid[])', [
          linkIds,
        ]);
        await admin?.query('delete from link_events where link_id = any($1::uuid[])', [linkIds]);
      }
      await admin?.query('delete from guest_links where event_id = any($1::uuid[])', [
        createdEventIds,
      ]);
      await admin?.query('delete from guest_ceremony_access where guest_id = any($1::uuid[])', [
        guestIds,
      ]);
      await admin?.query('delete from guests where event_id = any($1::uuid[])', [createdEventIds]);
      await admin?.query('delete from ceremonies where event_id = any($1::uuid[])', [
        createdEventIds,
      ]);
      const invitationIds = await admin?.query<{ id: string }>(
        'select id from invitations where event_id = any($1::uuid[])',
        [createdEventIds],
      );
      const invIds = (invitationIds?.rows ?? []).map((row) => row.id);
      if (invIds.length > 0) {
        await admin?.query(
          'update invitations set published_version_id = null where id = any($1::uuid[])',
          [invIds],
        );
        await admin?.query(
          'delete from invitation_versions where invitation_id = any($1::uuid[])',
          [invIds],
        );
        await admin?.query('delete from invitations where id = any($1::uuid[])', [invIds]);
      }
      await admin?.query('delete from events where id = any($1::uuid[])', [createdEventIds]);
    }
    if (templateId !== '') {
      await admin?.query('update templates set current_version_id = null where id = $1', [
        templateId,
      ]);
      await admin?.query('delete from template_versions where template_id = $1', [templateId]);
      await admin?.query('delete from templates where id = $1', [templateId]);
    }
    if (eventTypeId !== '') {
      await admin?.query('delete from event_types where id = $1', [eventTypeId]);
    }
    const scopes = [
      `links.generate:user:${ownerUserId}`,
      `links.regenerate:user:${ownerUserId}`,
      `guests.create:user:${ownerUserId}`,
      'job:links.links.generate-bulk',
      'job:links.links.record-open',
      'job:links.links.lifetime-transition',
      'job:links.links.lifetime-recompute',
      'job:tokens.tokens.reencrypt',
    ];
    await admin?.query('delete from idempotency_keys where scope = any($1::text[])', [scopes]);
    if (workspaceId !== '') {
      await admin?.query('delete from memberships where workspace_id = $1', [workspaceId]);
      await admin?.query('delete from workspaces where id = $1', [workspaceId]);
    }
    if (otherWorkspaceId !== '') {
      await admin?.query('delete from memberships where workspace_id = $1', [otherWorkspaceId]);
      await admin?.query('delete from workspaces where id = $1', [otherWorkspaceId]);
    }
    if (otherTenantUserId !== '') {
      const ws = await admin?.query<{ id: string }>(
        'select id from workspaces where owner_user_id = $1',
        [otherTenantUserId],
      );
      const ids2 = (ws?.rows ?? []).map((row) => row.id);
      if (ids2.length > 0) {
        await admin?.query('delete from memberships where workspace_id = any($1::uuid[])', [ids2]);
        await admin?.query('delete from workspaces where id = any($1::uuid[])', [ids2]);
      }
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

describe('P6-06 links module on the real stack (PostgreSQL 17.12 + Valkey)', () => {
  it('runs on PostgreSQL 17.12, reaches Valkey, and has migration 009 applied with its checksum', async () => {
    const version = await admin.query<{ version: string }>(
      "select current_setting('server_version') as version",
    );
    console.log(`stack: PostgreSQL ${version.rows[0]?.version}`);
    expect(version.rows[0]?.version).toMatch(/^17\.12/);
    expect(await redis.ping()).toBe('PONG');

    const fileHash = createHash('sha256').update(readFileSync(MIGRATION_009_SQL)).digest('hex');
    const applied = await admin.query<{ checksum: string }>(
      `select checksum from _prisma_migrations
        where migration_name = '20261216210000_links_tokens_resolver'`,
    );
    expect(applied.rows[0]?.checksum).toBe(fileHash);
  });

  it('migration 009: partitions, resolver definer + rules, partial unique index, RLS, grant matrix', async () => {
    // --- link_events is a partitioned table with the monthly partitions + legacy partition ---
    const part = await admin.query<{ partstrat: string; partexpr: string }>(
      `select partstrat::text as partstrat, pg_get_partkeydef(c.oid) as partexpr
         from pg_partitioned_table pt join pg_class c on c.oid = pt.partrelid
        where c.relname = 'link_events'`,
    );
    expect(part.rows[0]?.partstrat).toBe('r');
    expect(part.rows[0]?.partexpr).toMatch(/RANGE \(occurred_at\)/);
    const partitions = await admin.query<{ relname: string }>(
      `select c.relname
         from pg_class c join pg_inherits i on i.inhrelid = c.oid
         join pg_class p on p.oid = i.inhparent
        where p.relname = 'link_events' order by c.relname`,
    );
    expect(partitions.rows.map((row) => row.relname)).toEqual([
      'link_events_2026_12',
      'link_events_2027_01',
      'link_events_2027_02',
      'link_events_2027_03',
      'link_events_legacy',
    ]);

    // --- resolve_guest_link(): SECURITY DEFINER, db_resolver, fixed search_path, no dynamic SQL ---
    const fn = await admin.query<{
      prosecdef: boolean;
      proconfig: string[] | null;
      prosrc: string;
      rolname: string;
      rolcanlogin: boolean;
      rolsuper: boolean;
      rolbypassrls: boolean;
      result_columns: number;
      result_names: string[];
    }>(
      `select p.prosecdef, p.proconfig, p.prosrc, r.rolname, r.rolcanlogin, r.rolsuper,
              r.rolbypassrls,
              p.proallargtypes is not null as has_all, p.proargnames,
              (select count(*)::int from unnest(p.proallargtypes) x) as result_columns,
              (select array_agg(n order by ord) from unnest(p.proargnames) with ordinality as t(n, ord)
                where ord > p.pronargs) as result_names
         from pg_proc p join pg_roles r on r.oid = p.proowner
        where p.proname = 'resolve_guest_link'`,
    );
    const f = fn.rows[0];
    expect(f?.prosecdef).toBe(true);
    expect(f?.rolname).toBe('db_resolver');
    expect(f?.rolcanlogin).toBe(false);
    expect(f?.rolsuper).toBe(false);
    expect(f?.rolbypassrls).toBe(false);
    expect(f?.proconfig).toContain('search_path=public');
    expect(f?.prosrc).not.toMatch(/EXECUTE\s+/i);
    expect(f?.result_names).toEqual([
      'link_id',
      'tenant_id',
      'event_id',
      'guest_id',
      'status',
      'event_status',
      'live_until',
      'pinned_invitation_version_id',
    ]);

    const exec = await admin.query<{
      app_api: boolean;
      app_worker: boolean;
      app_report: boolean;
      public_exec: boolean;
    }>(
      `select has_function_privilege('app_api', 'resolve_guest_link(bytea)', 'EXECUTE') as app_api,
              has_function_privilege('app_worker', 'resolve_guest_link(bytea)', 'EXECUTE') as app_worker,
              has_function_privilege('app_report', 'resolve_guest_link(bytea)', 'EXECUTE') as app_report,
              has_function_privilege('public', 'resolve_guest_link(bytea)', 'EXECUTE') as public_exec`,
    );
    expect(exec.rows[0]).toEqual({
      app_api: true,
      app_worker: false,
      app_report: false,
      public_exec: false,
    });
    const workerAttempt = roleSqlPool(admin, 'app_worker').query(
      'select * from resolve_guest_link($1::bytea)',
      [Buffer.alloc(32)],
    );
    await expect(workerAttempt).rejects.toMatchObject({ code: '42501' });

    // --- partial unique index: one ACTIVE GUEST link per guest ---
    const index = await admin.query<{ indexdef: string }>(
      `select indexdef from pg_indexes where tablename = 'guest_links' and indexname = 'guest_links_one_active_per_guest'`,
    );
    expect(index.rows[0]?.indexdef).toContain(
      'CREATE UNIQUE INDEX guest_links_one_active_per_guest',
    );
    expect(index.rows[0]?.indexdef).toContain('(guest_id)');
    expect(index.rows[0]?.indexdef).toContain(
      'WHERE ((status = \'ACTIVE\'::"LinkStatus") AND (kind = \'GUEST\'::"LinkKind"))',
    );

    // --- RLS ENABLE + FORCE on the three tables ---
    const rls = await admin.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `select relname, relrowsecurity, relforcerowsecurity from pg_class
        where relname in ('guest_links', 'guest_link_stats', 'link_events') order by relname`,
    );
    expect(rls.rows).toEqual([
      { relname: 'guest_link_stats', relrowsecurity: true, relforcerowsecurity: true },
      { relname: 'guest_links', relrowsecurity: true, relforcerowsecurity: true },
      { relname: 'link_events', relrowsecurity: true, relforcerowsecurity: true },
    ]);

    // --- grant matrix measured ---
    const priv = async (role: string, table: string, verb: string): Promise<boolean> => {
      const r = await admin.query<{ ok: boolean }>('select has_table_privilege($1, $2, $3) as ok', [
        role,
        table,
        verb,
      ]);
      return r.rows[0]?.ok === true;
    };
    for (const verb of ['SELECT', 'INSERT', 'UPDATE']) {
      expect(await priv('app_api', 'guest_links', verb), `app_api guest_links ${verb}`).toBe(true);
      expect(await priv('app_worker', 'guest_links', verb), `app_worker guest_links ${verb}`).toBe(
        true,
      );
    }
    for (const role of ['app_api', 'app_worker']) {
      expect(await priv(role, 'guest_links', 'DELETE'), `${role} guest_links DELETE`).toBe(false);
      expect(await priv(role, 'guest_link_stats', 'SELECT')).toBe(true);
      expect(await priv(role, 'guest_link_stats', 'INSERT')).toBe(true);
      expect(await priv(role, 'guest_link_stats', 'UPDATE')).toBe(true);
      expect(await priv(role, 'guest_link_stats', 'DELETE'), `${role} stats DELETE`).toBe(false);
      expect(await priv(role, 'link_events', 'SELECT'), `${role} link_events SELECT`).toBe(true);
      expect(await priv(role, 'link_events', 'INSERT'), `${role} link_events INSERT`).toBe(true);
      expect(await priv(role, 'link_events', 'UPDATE'), `${role} link_events UPDATE`).toBe(false);
      expect(await priv(role, 'link_events', 'DELETE'), `${role} link_events DELETE`).toBe(false);
      expect(await priv(role, 'guest_links', 'TRUNCATE'), `${role} guest_links TRUNCATE`).toBe(
        false,
      );
    }
    expect(await priv('app_worker', 'guests', 'SELECT')).toBe(true);
    expect(await priv('app_worker', 'guests', 'INSERT')).toBe(false);
    expect(await priv('app_worker', 'invitations', 'SELECT')).toBe(true);
    expect(await priv('app_worker', 'invitations', 'INSERT')).toBe(false);
    for (const table of ['guest_links', 'guest_link_stats', 'link_events']) {
      expect(await priv('app_report', table, 'SELECT'), `app_report ${table}`).toBe(false);
    }
  });

  it('POST links:generate: creates token links (hash only + ciphertext), outbox, CREATED link_events in the month partition, idempotent replay', async () => {
    const res = await api('POST', `/v1/events/${evMain}/links:generate`, {
      cookie: ownerCookie,
      headers: { 'idempotency-key': `p606-gen-${RUN}-0001` },
      body: { guestIds: [guestAsha, guestRavi, guestNoLink] },
    });
    expect(res.status).toBe(201);
    const body = generateLinksResponseSchema.parse(await res.json());
    expect(body.generated).toBe(3);
    expect(res.headers.get('idempotent-replayed')).toBeNull();

    const links = await admin.query<{
      id: string;
      guest_id: string;
      kind: string;
      status: string;
      token_hash: Buffer;
      token_ciphertext: Buffer;
      token_key_id: string;
      pinned_invitation_version_id: string;
      created_by: string;
    }>(
      `select id, guest_id, kind, status, token_hash, token_ciphertext, token_key_id,
              pinned_invitation_version_id, created_by
         from guest_links where event_id = $1 order by created_at asc, id asc`,
      [evMain],
    );
    expect(links.rows).toHaveLength(3);
    for (const row of links.rows) {
      expect(row.kind).toBe('GUEST');
      expect(row.status).toBe('ACTIVE');
      expect(row.token_hash).toHaveLength(32);
      expect(row.token_key_id).toBe('k1');
      expect(row.pinned_invitation_version_id).toBe(mainVersionId);
      expect(row.created_by).toBe(ownerUserId);
      expect(row.token_ciphertext?.subarray(0, 6).toString('utf8')).toBe('v1:k1:');
      expect(secretBox.keyIdOf(row.token_ciphertext ?? Buffer.alloc(0))).toBe('k1');
    }
    const ashaLink = links.rows.find((row) => row.guest_id === guestAsha);
    expect(ashaLink).toBeDefined();
    linkAshaId = ashaLink?.id ?? '';
    // hash-only lookup: the row stores no plaintext token; ciphertext is not the token.
    const columns = await admin.query<{ column_name: string }>(
      `select column_name from information_schema.columns where table_name = 'guest_links'`,
    );
    expect(columns.rows.map((row) => row.column_name)).not.toContain('token');
    expect(columns.rows.map((row) => row.column_name)).toEqual(
      expect.arrayContaining(['token_hash', 'token_ciphertext', 'token_key_id']),
    );

    // Every link got a link.created outbox row and a CREATED link_events row.
    for (const row of links.rows) {
      const outbox = await outboxFor(row.id);
      expect(outbox.map((o) => o.event_type)).toEqual(['link.created']);
      expect(outbox[0]?.payload).toMatchObject({
        linkId: row.id,
        eventId: evMain,
        guestId: row.guest_id,
        kind: 'GUEST',
        invitationVersionId: mainVersionId,
      });
      const events = await admin.query<{ type: string; tableoid: string; partition: string }>(
        `select type::text as type, tableoid::text as tableoid, tableoid::regclass::text as partition
           from link_events where link_id = $1`,
        [row.id],
      );
      expect(events.rows).toHaveLength(1);
      expect(events.rows[0]?.type).toBe('CREATED');
      // Partition insert: occurred_at is "now" (2026-12-16) → the 2026_12 partition.
      expect(events.rows[0]?.partition).toBe('link_events_2026_12');
    }

    // Replay with the same Idempotency-Key: stored body, Idempotent-Replayed, no new rows.
    const replay = await api('POST', `/v1/events/${evMain}/links:generate`, {
      cookie: ownerCookie,
      headers: { 'idempotency-key': `p606-gen-${RUN}-0001` },
      body: { guestIds: [guestAsha, guestRavi, guestNoLink] },
    });
    expect(replay.status).toBe(201);
    expect(replay.headers.get('idempotent-replayed')).toBe('true');
    expect(await replay.json()).toEqual({ generated: 3 });
    const countAfterReplay = await admin.query<{ n: number }>(
      'select count(*)::int as n from guest_links where event_id = $1',
      [evMain],
    );
    expect(countAfterReplay.rows[0]?.n).toBe(3);

    // Same key, different body → 409 IDEMPOTENCY_KEY_REUSED.
    const reused = await api('POST', `/v1/events/${evMain}/links:generate`, {
      cookie: ownerCookie,
      headers: { 'idempotency-key': `p606-gen-${RUN}-0001` },
      body: { guestIds: [guestAsha] },
    });
    expect(reused.status).toBe(409);
    expect((await errorOf(reused)).code).toBe('IDEMPOTENCY_KEY_REUSED');

    // Default "all without active link": everyone already has a link → {generated: 0}.
    const again = await api('POST', `/v1/events/${evMain}/links:generate`, {
      cookie: ownerCookie,
      headers: { 'idempotency-key': `p606-gen-${RUN}-0002` },
      body: {},
    });
    expect(again.status).toBe(201);
    expect(await again.json()).toEqual({ generated: 0 });

    // Unknown guest id → 400 VALIDATION_FAILED on guestIds.
    const unknown = await api('POST', `/v1/events/${evMain}/links:generate`, {
      cookie: ownerCookie,
      headers: { 'idempotency-key': `p606-gen-${RUN}-0003` },
      body: { guestIds: ['01900000-0000-7000-8000-00000000ffff'] },
    });
    expect(unknown.status).toBe(400);
    const unknownErr = await errorOf(unknown);
    expect(unknownErr.code).toBe('VALIDATION_FAILED');
    expect(JSON.stringify(unknownErr.details)).toContain('guestIds');

    // No published invitation → 409 STATE_TRANSITION_INVALID (INVITATION_NOT_PUBLISHED).
    const noInvite = await api('POST', `/v1/events/${evNoInvite}/links:generate`, {
      cookie: ownerCookie,
      headers: { 'idempotency-key': `p606-gen-${RUN}-0004` },
      body: {},
    });
    expect(noInvite.status).toBe(409);
    const noInviteErr = await errorOf(noInvite);
    expect(noInviteErr.code).toBe('STATE_TRANSITION_INVALID');
    expect(noInviteErr.details).toMatchObject({ reason: 'INVITATION_NOT_PUBLISHED' });
  });

  it('one ACTIVE GUEST link per guest — the partial unique index refuses a second app_api INSERT (23505)', async () => {
    const hash = hashCapabilityToken(generateCapabilityToken());
    const tenantId = idOf<'TenantId'>(PLATFORM_TENANT);
    const attempt = withTenantTx(db, { tenantId, actor: SYSTEM_ACTOR, clock }, (tx) =>
      tx.query(
        `insert into guest_links
             (id, tenant_id, event_id, guest_id, kind, token_hash, token_ciphertext, token_key_id,
              pinned_invitation_version_id, status, created_by, created_at)
           values (gen_random_uuid(), $1, $2, $3, 'GUEST', $4, $5, 'k1', $6, 'ACTIVE', $7, now())`,
        [
          PLATFORM_TENANT,
          evMain,
          guestAsha,
          hash,
          Buffer.from('not-a-real-envelope'),
          mainVersionId,
          ownerUserId,
        ],
      ),
    );
    await expect(attempt).rejects.toMatchObject({
      code: '23505',
      constraint: 'guest_links_one_active_per_guest',
    });
  });

  it('GET guest link: decrypted canonical URL, ACTIVE state, access-logged (link_events + log line, never the token), absent from lists', async () => {
    const res = await api('GET', `/v1/events/${evMain}/guests/${guestAsha}/link`, {
      cookie: ownerCookie,
    });
    expect(res.status).toBe(200);
    const link = hostLinkSchema.parse(await res.json());
    expect(Object.keys(link).sort()).toEqual([
      'createdAt',
      'invitationVersionId',
      'linkId',
      'state',
      'url',
    ]);
    expect(link.linkId).toBe(linkAshaId);
    expect(link.state).toBe('ACTIVE');
    expect(link.invitationVersionId).toBe(mainVersionId);
    expect(link.url.startsWith(`${INVITE_BASE}/p606-main-${RUN}/`)).toBe(true);
    const token = tokenFromUrl(link.url);
    linkAshaToken = token;

    // The stored hash matches SHA-256(token); 22-char base62 (128-bit format).
    const row = await admin.query<{ token_hash: Buffer }>(
      'select token_hash from guest_links where id = $1',
      [linkAshaId],
    );
    expect(row.rows[0]?.token_hash.equals(hashCapabilityToken(token))).toBe(true);

    // Access log: link_events PREVIEW_FETCHED with meta.by = host; the log line has the
    // link id and request id but never the token.
    const events = await admin.query<{ type: string; meta: Record<string, unknown> }>(
      `select type::text as type, meta from link_events
        where link_id = $1 and type = 'PREVIEW_FETCHED' order by occurred_at desc limit 1`,
      [linkAshaId],
    );
    expect(events.rows[0]?.meta).toEqual({ by: 'host' });
    const urlReadLogs = linkLogLines.filter((line) => line.message === 'link.url_read');
    expect(urlReadLogs.length).toBeGreaterThanOrEqual(1);
    const lastLog = urlReadLogs[urlReadLogs.length - 1];
    expect(lastLog?.fields.linkId).toBe(linkAshaId);
    expect(lastLog?.fields.requestId).toBe(REQUEST_ID);
    expect(JSON.stringify(lastLog?.fields)).not.toContain(token);

    // The guest list carries no token, URL or ciphertext field (absent from lists).
    const list = await api('GET', `/v1/events/${evMain}/guests?limit=200`, { cookie: ownerCookie });
    expect(list.status).toBe(200);
    const listText = await list.text();
    expect(listText).not.toContain(token);
    expect(listText).not.toMatch(/token_hash|tokenCiphertext|ciphertext|"url"/i);
    expect(listText).not.toContain(linkAshaId);

    // No link yet / unknown guest → 404.
    const none = await api('GET', `/v1/events/${evMain}/guests/${guestNoLink}/link`, {
      cookie: ownerCookie,
    });
    expect(none.status).toBe(200); // guestNoLink got a link in the generate test
    const unknownGuest = await api(
      'GET',
      `/v1/events/${evMain}/guests/01900000-0000-7000-8000-00000000ffff/link`,
      { cookie: ownerCookie },
    );
    expect(unknownGuest.status).toBe(404);
  });

  it('resolver: 200 ACTIVE with exactly the resolve fields; service realm gate; link.opened outbox row', async () => {
    // No credential / wrong credential / a user session → 401; a valid bearer → 200.
    const none = await api('GET', `/v1/internal/links/${linkAshaToken}/resolve`);
    expect(none.status).toBe(401);
    const wrong = await api('GET', `/v1/internal/links/${linkAshaToken}/resolve`, {
      headers: { authorization: 'Bearer wrong-service-token-0000000000' },
    });
    expect(wrong.status).toBe(401);
    const user = await api('GET', `/v1/internal/links/${linkAshaToken}/resolve`, {
      cookie: ownerCookie,
    });
    expect(user.status).toBe(401);

    const before = (await outboxFor(linkAshaId)).length;
    const res = await api('GET', `/v1/internal/links/${linkAshaToken}/resolve`, {
      headers: serviceHeaders(),
    });
    expect(res.status).toBe(200);
    const raw = (await res.json()) as Record<string, unknown>;
    const body = resolveLinkResponseSchema.parse(raw);
    expect(Object.keys(raw).sort()).toEqual([
      'eventId',
      'invitationVersionId',
      'locale',
      'og',
      'promoPageKey',
      'state',
    ]);
    expect(body).toEqual({
      state: 'ACTIVE',
      eventId: evMain,
      invitationVersionId: mainVersionId,
      og: { firstName: 'Asha', eventTitle: 'Aarav weds Meher', imageUrl: null, brandLine: null },
      locale: 'hi-IN',
      promoPageKey: null,
    });
    // Only the resolve fields: no tenant, guest id, hash, ciphertext or token echo.
    for (const forbidden of [
      'tenantId',
      'guestId',
      'token',
      'tokenHash',
      'tokenCiphertext',
      linkAshaToken,
    ]) {
      expect(JSON.stringify(raw)).not.toContain(forbidden === 'guestId' ? '"guestId"' : forbidden);
    }

    // The resolver appended a link.opened outbox row for the worker (payload: ids + time only).
    const after = await outboxFor(linkAshaId);
    expect(after.length).toBe(before + 1);
    const opened = after[after.length - 1];
    expect(opened?.event_type).toBe('link.opened');
    expect(opened?.payload).toEqual({ linkId: linkAshaId, at: now0(), uaClass: null });
  });

  it('unknown and malformed tokens: uniform 404 body + uniform timing (same two queries)', async () => {
    // Counting wrapper around the real pool so the query count is deterministic.
    const queryLog: string[] = [];
    const countingDb: SqlPool = {
      async query<T>(text: string, values?: readonly unknown[]) {
        queryLog.push(text);
        return db.query<T>(text, values);
      },
      connect: () => db.connect(),
    };
    const countingRepo = createLinksRepository(countingDb, {
      clock,
      ids: idsGenerator,
      secretBox,
      inviteBaseUrl: INVITE_BASE,
    });
    const countingApp = buildApp({ links: countingRepo });

    const unknownToken = '0'.repeat(22); // valid 22-char base62, never issued
    const malformed = 'not-a-valid-token';

    queryLog.length = 0;
    const unknownRes = await api('GET', `/v1/internal/links/${unknownToken}/resolve`, {
      app: countingApp,
      headers: serviceHeaders({ 'x-request-id': REQUEST_ID }),
    });
    const unknownQueries = queryLog.length;
    expect(unknownRes.status).toBe(404);
    const unknownBody = await unknownRes.text();
    expect(errorEnvelopeSchema.parse(JSON.parse(unknownBody)).error.code).toBe('NOT_FOUND');

    queryLog.length = 0;
    const malformedRes = await api('GET', `/v1/internal/links/${malformed}/resolve`, {
      app: countingApp,
      headers: serviceHeaders({ 'x-request-id': REQUEST_ID }),
    });
    const malformedQueries = queryLog.length;
    expect(malformedRes.status).toBe(404);
    const malformedBody = await malformedRes.text();

    // Identical status and body (same X-Request-Id), identical query count (2: resolver + a
    // fixed follow-up SELECT 1 — never a 400 and never a short-circuit).
    expect(malformedRes.status).toBe(unknownRes.status);
    expect(malformedBody).toBe(unknownBody);
    expect(unknownQueries).toBe(2);
    expect(malformedQueries).toBe(2);

    // Timing: interleaved samples of both paths; the medians must be indistinguishable
    // within a generous bound on loopback (and both complete promptly).
    const samplesUnknown: number[] = [];
    const samplesMalformed: number[] = [];
    const measure = async (path: string): Promise<number> => {
      const started = performance.now();
      const res = await countingApp.request(path, {
        method: 'GET',
        headers: {
          origin: APP_ORIGIN,
          'x-request-id': REQUEST_ID,
          ...serviceHeaders(),
        },
      });
      const elapsed = performance.now() - started;
      expect(res.status).toBe(404);
      await res.text();
      return elapsed;
    };
    for (let i = 0; i < 15; i += 1) {
      samplesUnknown.push(await measure(`/v1/internal/links/${unknownToken}/resolve`));
      samplesMalformed.push(await measure(`/v1/internal/links/${malformed}/resolve`));
    }
    const median = (values: number[]): number => {
      const sorted = [...values].sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)] ?? 0;
    };
    const medianUnknown = median(samplesUnknown);
    const medianMalformed = median(samplesMalformed);
    console.log(
      `uniform 404 timing: unknown median ${medianUnknown.toFixed(2)} ms, malformed median ${medianMalformed.toFixed(2)} ms`,
    );
    expect(medianUnknown).toBeLessThan(100);
    expect(medianMalformed).toBeLessThan(100);
    expect(Math.abs(medianUnknown - medianMalformed)).toBeLessThan(15);
  });

  it('state mapping: REVOKED and SUPERSEDED → 410 variants (revoke idempotent; regenerate supersedes the old token)', async () => {
    // --- revoke guestRavi's link ---
    const raviLink = await api('GET', `/v1/events/${evMain}/guests/${guestRavi}/link`, {
      cookie: ownerCookie,
    });
    const ravi = hostLinkSchema.parse(await raviLink.json());
    const raviToken = tokenFromUrl(ravi.url);

    const revoked = await api('POST', `/v1/events/${evMain}/guests/${guestRavi}/link/revoke`, {
      cookie: ownerCookie,
    });
    expect(revoked.status).toBe(200);
    const revokedBody = revokeLinkResponseSchema.parse(await revoked.json());
    expect(revokedBody).toEqual({
      linkId: ravi.linkId,
      state: 'REVOKED',
      revokedAt: now0(),
    });
    const row = await admin.query<{ status: string; revoked_reason: string }>(
      'select status::text as status, revoked_reason from guest_links where id = $1',
      [ravi.linkId],
    );
    expect(row.rows[0]).toEqual({ status: 'REVOKED', revoked_reason: 'HOST_REVOKED' });
    const revokedOutbox = await outboxFor(ravi.linkId);
    expect(revokedOutbox.map((o) => o.event_type)).toEqual(['link.created', 'link.revoked']);
    expect(revokedOutbox[1]?.payload).toMatchObject({
      linkId: ravi.linkId,
      eventId: evMain,
      guestId: guestRavi,
      reason: 'HOST_REVOKED',
    });
    const revokedEvents = await admin.query<{ type: string }>(
      `select type::text as type from link_events
        where link_id = $1 and type in ('CREATED', 'REVOKED')
        order by occurred_at, id`,
      [ravi.linkId],
    );
    expect(revokedEvents.rows.map((r) => r.type)).toEqual(['CREATED', 'REVOKED']);

    // Resolve REVOKED → 410 LINK_REVOKED with details; no new link.opened row.
    const openedBefore = (await outboxFor(ravi.linkId)).filter(
      (o) => o.event_type === 'link.opened',
    ).length;
    const revokedResolve = await api('GET', `/v1/internal/links/${raviToken}/resolve`, {
      headers: serviceHeaders(),
    });
    expect(revokedResolve.status).toBe(410);
    const revokedErr = await errorOf(revokedResolve);
    expect(revokedErr.code).toBe('LINK_REVOKED');
    expect(revokedErr.details).toEqual({
      state: 'REVOKED',
      eventId: evMain,
      invitationVersionId: mainVersionId,
      promoPageKey: null,
    });
    const openedAfter = (await outboxFor(ravi.linkId)).filter(
      (o) => o.event_type === 'link.opened',
    ).length;
    expect(openedAfter).toBe(openedBefore);

    // Revoke again: idempotent 200, same shape, no new outbox row.
    const revokedAgain = await api('POST', `/v1/events/${evMain}/guests/${guestRavi}/link/revoke`, {
      cookie: ownerCookie,
    });
    expect(revokedAgain.status).toBe(200);
    expect(revokeLinkResponseSchema.parse(await revokedAgain.json())).toEqual(revokedBody);
    expect((await outboxFor(ravi.linkId)).length).toBe(2);

    // --- regenerate guestNoLink's link: old → SUPERSEDED, new token works ---
    const oldLinkRes = await api('GET', `/v1/events/${evMain}/guests/${guestNoLink}/link`, {
      cookie: ownerCookie,
    });
    const oldLink = hostLinkSchema.parse(await oldLinkRes.json());
    const oldToken = tokenFromUrl(oldLink.url);

    const regenKey = `p606-regen-${RUN}-0001`;
    const regen = await api('POST', `/v1/events/${evMain}/guests/${guestNoLink}/link/regenerate`, {
      cookie: ownerCookie,
      headers: { 'idempotency-key': regenKey },
    });
    expect(regen.status).toBe(201);
    const newLink = hostLinkSchema.parse(await regen.json());
    expect(newLink.linkId).not.toBe(oldLink.linkId);
    expect(newLink.state).toBe('ACTIVE');
    expect(newLink.invitationVersionId).toBe(mainVersionId);
    const newToken = tokenFromUrl(newLink.url);
    expect(newToken).not.toBe(oldToken);

    const oldRow = await admin.query<{ status: string; superseded_by_id: string }>(
      'select status::text as status, superseded_by_id from guest_links where id = $1',
      [oldLink.linkId],
    );
    expect(oldRow.rows[0]).toEqual({ status: 'SUPERSEDED', superseded_by_id: newLink.linkId });
    const oldOutbox = await outboxFor(oldLink.linkId);
    expect(oldOutbox.map((o) => o.event_type)).toEqual(['link.created', 'link.superseded']);
    expect(oldOutbox[1]?.payload).toMatchObject({
      linkId: oldLink.linkId,
      supersededById: newLink.linkId,
      eventId: evMain,
      guestId: guestNoLink,
    });

    const supersededResolve = await api('GET', `/v1/internal/links/${oldToken}/resolve`, {
      headers: serviceHeaders(),
    });
    expect(supersededResolve.status).toBe(410);
    const supersededErr = await errorOf(supersededResolve);
    expect(supersededErr.code).toBe('LINK_SUPERSEDED');
    expect(supersededErr.details).toMatchObject({ state: 'SUPERSEDED', eventId: evMain });

    const newResolve = await api('GET', `/v1/internal/links/${newToken}/resolve`, {
      headers: serviceHeaders(),
    });
    expect(newResolve.status).toBe(200);
    expect(resolveLinkResponseSchema.parse(await newResolve.json()).state).toBe('ACTIVE');

    // Replay of regenerate with the same key → same new link, Idempotent-Replayed, no rows added.
    const regenReplay = await api(
      'POST',
      `/v1/events/${evMain}/guests/${guestNoLink}/link/regenerate`,
      { cookie: ownerCookie, headers: { 'idempotency-key': regenKey } },
    );
    expect(regenReplay.status).toBe(201);
    expect(regenReplay.headers.get('idempotent-replayed')).toBe('true');
    expect(hostLinkSchema.parse(await regenReplay.json()).linkId).toBe(newLink.linkId);
    const activeCount = await admin.query<{ n: number }>(
      `select count(*)::int as n from guest_links
        where guest_id = $1 and kind = 'GUEST' and status = 'ACTIVE'`,
      [guestNoLink],
    );
    expect(activeCount.rows[0]?.n).toBe(1);
  });

  it('lifetime is live (L-1): resolver boundary == GET link-lifetime; changing the settings row flips ENDED with no event write', async () => {
    // Resolver boundary and GET /link-lifetime agree: 2026-12-16 IST day end
    // (2026-12-16T18:30:00Z) + 24 h = 2026-12-17T18:30:00Z, from the ceremony anchor.
    const lifetimeRes = await api('GET', `/v1/events/${evMain}/link-lifetime`, {
      cookie: ownerCookie,
    });
    expect(lifetimeRes.status).toBe(200);
    const lifetime = (await lifetimeRes.json()) as { linksEndAt: string };
    expect(lifetime.linksEndAt).toBe('2026-12-17T18:30:00.000Z');
    const fnBoundary = await admin.query<{ live_until: Date }>(
      `select live_until from resolve_guest_link($1::bytea)`,
      [hashCapabilityToken(linkAshaToken)],
    );
    expect(fnBoundary.rows[0]?.live_until.toISOString()).toBe(lifetime.linksEndAt);

    // Move the clock past the 24 h boundary but inside a longer setting: at 19:00Z on the
    // 16th, 24 h → ACTIVE (until 18:30Z on the 17th), 0 h → ENDED (18:30Z on the 16th).
    const eventBefore = await admin.query<{
      lock_version: number;
      updated_at: Date;
      status: string;
    }>('select lock_version, updated_at, status::text as status from events where id = $1', [
      evMain,
    ]);
    try {
      clock.set(new Date('2026-12-16T19:00:00Z'));
      const active = await api('GET', `/v1/internal/links/${linkAshaToken}/resolve`, {
        headers: serviceHeaders(),
      });
      expect(active.status).toBe(200);

      const outboxBefore = await admin.query<{ n: number }>(
        `select count(*)::int as n from outbox_events where event_type in ('event.links_ended', 'link_lifetime.changed')`,
      );
      const linksBefore = await admin.query<{ n: number }>(
        'select count(*)::int as n from guest_links where event_id = $1',
        [evMain],
      );

      // Change the live settings row (no API, no event): the resolve changes at once.
      await admin.query(
        `update platform_settings set value = '0'::jsonb, updated_at = now() where key = $1`,
        [SETTING_KEY],
      );

      const ended = await api('GET', `/v1/internal/links/${linkAshaToken}/resolve`, {
        headers: serviceHeaders(),
      });
      expect(ended.status).toBe(410);
      const endedErr = await errorOf(ended);
      expect(endedErr.code).toBe('LINK_EXPIRED');
      expect(endedErr.details).toEqual({
        state: 'ENDED',
        eventId: evMain,
        invitationVersionId: mainVersionId,
        promoPageKey: null,
      });

      // The setting change wrote no event and touched no link/event row (invariant 11).
      const outboxAfter = await admin.query<{ n: number }>(
        `select count(*)::int as n from outbox_events where event_type in ('event.links_ended', 'link_lifetime.changed')`,
      );
      expect(outboxAfter.rows[0]?.n).toBe(outboxBefore.rows[0]?.n);
      const linksAfter = await admin.query<{ n: number }>(
        'select count(*)::int as n from guest_links where event_id = $1',
        [evMain],
      );
      expect(linksAfter.rows[0]?.n).toBe(linksBefore.rows[0]?.n);
      const eventAfter = await admin.query<{
        lock_version: number;
        updated_at: Date;
        status: string;
      }>('select lock_version, updated_at, status::text as status from events where id = $1', [
        evMain,
      ]);
      expect(eventAfter.rows[0]).toEqual(eventBefore.rows[0]);

      // Restore the setting → ACTIVE again, live.
      await admin.query(
        `update platform_settings set value = '24'::jsonb, updated_at = now() where key = $1`,
        [SETTING_KEY],
      );
      const backToActive = await api('GET', `/v1/internal/links/${linkAshaToken}/resolve`, {
        headers: serviceHeaders(),
      });
      expect(backToActive.status).toBe(200);
      expect(resolveLinkResponseSchema.parse(await backToActive.json()).state).toBe('ACTIVE');

      // And past the 24 h boundary the live state is ENDED without any stored change.
      clock.set(new Date('2026-12-17T18:31:00Z'));
      const past = await api('GET', `/v1/internal/links/${linkAshaToken}/resolve`, {
        headers: serviceHeaders(),
      });
      expect(past.status).toBe(410);
      expect((await errorOf(past)).code).toBe('LINK_EXPIRED');
    } finally {
      clock.set(T0);
      await admin.query(
        `update platform_settings set value = '24'::jsonb, updated_at = now() where key = $1`,
        [SETTING_KEY],
      );
    }
  });

  it('SUSPENDED and ARCHIVED events: SUSPENDED → 410 EVENT_ENDED; ARCHIVED → ENDED variant; generate on a stopped event 409', async () => {
    // A guest with a link on evSuspended while the event is still PUBLISHED.
    const suspGuest = await insertGuest(evSuspended, 'Suspended Guest');
    const suspGen = await api('POST', `/v1/events/${evSuspended}/links:generate`, {
      cookie: ownerCookie,
      headers: { 'idempotency-key': `p606-susp-${RUN}-0001` },
      body: { guestIds: [suspGuest] },
    });
    expect(suspGen.status).toBe(201);
    const suspGuestLink = hostLinkSchema.parse(
      await (
        await api('GET', `/v1/events/${evSuspended}/guests/${suspGuest}/link`, {
          cookie: ownerCookie,
        })
      ).json(),
    );
    const suspToken = tokenFromUrl(suspGuestLink.url);
    await admin.query(`update events set status = 'SUSPENDED'::"EventStatus" where id = $1`, [
      evSuspended,
    ]);
    const suspResolve = await api('GET', `/v1/internal/links/${suspToken}/resolve`, {
      headers: serviceHeaders(),
    });
    expect(suspResolve.status).toBe(410);
    const suspErr = await errorOf(suspResolve);
    expect(suspErr.code).toBe('EVENT_ENDED');
    expect(suspErr.details).toMatchObject({ state: 'SUSPENDED', eventId: evSuspended });

    const suspGenerateAfter = await api('POST', `/v1/events/${evSuspended}/links:generate`, {
      cookie: ownerCookie,
      headers: { 'idempotency-key': `p606-susp-${RUN}-0003` },
      body: {},
    });
    expect(suspGenerateAfter.status).toBe(409);
    expect((await errorOf(suspGenerateAfter)).details).toMatchObject({ reason: 'EVENT_SUSPENDED' });

    // ARCHIVED event: link resolves to the ENDED variant (friendly page), never 404.
    const archGuest = await insertGuest(evArchived, 'Archived Guest');
    const archGen = await api('POST', `/v1/events/${evArchived}/links:generate`, {
      cookie: ownerCookie,
      headers: { 'idempotency-key': `p606-arch-${RUN}-0001` },
      body: { guestIds: [archGuest] },
    });
    expect(archGen.status).toBe(201);
    const archLink = hostLinkSchema.parse(
      await (
        await api('GET', `/v1/events/${evArchived}/guests/${archGuest}/link`, {
          cookie: ownerCookie,
        })
      ).json(),
    );
    const archToken = tokenFromUrl(archLink.url);
    await admin.query(`update events set status = 'ARCHIVED'::"EventStatus" where id = $1`, [
      evArchived,
    ]);
    const archResolve = await api('GET', `/v1/internal/links/${archToken}/resolve`, {
      headers: serviceHeaders(),
    });
    expect(archResolve.status).toBe(410);
    const archErr = await errorOf(archResolve);
    expect(archErr.code).toBe('LINK_EXPIRED');
    expect(archErr.details).toMatchObject({ state: 'ENDED', eventId: evArchived });
  });

  it('public link: enable / disable (PUBLIC guest_links row, /e/{token}), idempotent PUT, resolve of the public token', async () => {
    const initial = await api('GET', `/v1/events/${evMain}/public-link`, { cookie: ownerCookie });
    expect(initial.status).toBe(200);
    expect(publicLinkSchema.parse(await initial.json())).toEqual({ url: null, enabled: false });

    const enabled = await api('PUT', `/v1/events/${evMain}/public-link`, {
      cookie: ownerCookie,
      body: { enabled: true },
    });
    expect(enabled.status).toBe(200);
    const enabledBody = publicLinkSchema.parse(await enabled.json());
    expect(enabledBody.enabled).toBe(true);
    expect(enabledBody.url?.startsWith(`${INVITE_BASE}/e/`)).toBe(true);
    const publicToken = (enabledBody.url ?? '').split('/').pop() ?? '';
    expect(publicToken).toMatch(/^[0-9A-Za-z]{22}$/);

    // Repeat PUT enabled → same url (naturally idempotent; one ACTIVE PUBLIC row).
    const repeat = await api('PUT', `/v1/events/${evMain}/public-link`, {
      cookie: ownerCookie,
      body: { enabled: true },
    });
    expect(publicLinkSchema.parse(await repeat.json())).toEqual(enabledBody);
    const publicRows = await admin.query<{
      id: string;
      kind: string;
      guest_id: string | null;
      status: string;
    }>(
      `select id, kind::text as kind, guest_id, status::text as status
         from guest_links where event_id = $1 and kind = 'PUBLIC' order by created_at`,
      [evMain],
    );
    expect(publicRows.rows).toHaveLength(1);
    expect(publicRows.rows[0]).toMatchObject({ kind: 'PUBLIC', guest_id: null, status: 'ACTIVE' });
    const publicLinkId = publicRows.rows[0]?.id ?? '';
    const publicOutbox = await outboxFor(publicLinkId);
    expect(publicOutbox.map((o) => o.event_type)).toEqual(['link.created']);
    expect(publicOutbox[0]?.payload).toMatchObject({ kind: 'PUBLIC', guestId: null });

    // The public token resolves ACTIVE with no guest first name and the event language.
    const resolve = await api('GET', `/v1/internal/links/${publicToken}/resolve`, {
      headers: serviceHeaders(),
    });
    expect(resolve.status).toBe(200);
    const resolveBody = resolveLinkResponseSchema.parse(await resolve.json());
    expect(resolveBody.state).toBe('ACTIVE');
    expect(resolveBody.og.firstName).toBeNull();
    expect(resolveBody.og.eventTitle).toBe('Aarav weds Meher');
    expect(resolveBody.invitationVersionId).toBe(mainVersionId);
    expect(resolveBody.locale).toBe('en');

    // Disable → revoked PUBLIC row, url null; repeat is a no-op.
    const disabled = await api('PUT', `/v1/events/${evMain}/public-link`, {
      cookie: ownerCookie,
      body: { enabled: false },
    });
    expect(publicLinkSchema.parse(await disabled.json())).toEqual({ url: null, enabled: false });
    const disabledAgain = await api('PUT', `/v1/events/${evMain}/public-link`, {
      cookie: ownerCookie,
      body: { enabled: false },
    });
    expect(publicLinkSchema.parse(await disabledAgain.json())).toEqual({
      url: null,
      enabled: false,
    });
    const revokedRow = await admin.query<{ status: string; revoked_reason: string }>(
      'select status::text as status, revoked_reason from guest_links where id = $1',
      [publicLinkId],
    );
    expect(revokedRow.rows[0]).toEqual({ status: 'REVOKED', revoked_reason: 'HOST_DISABLED' });
    const revokedResolve = await api('GET', `/v1/internal/links/${publicToken}/resolve`, {
      headers: serviceHeaders(),
    });
    expect(revokedResolve.status).toBe(410);
    expect((await errorOf(revokedResolve)).code).toBe('LINK_REVOKED');

    // Enabling on an event with no published invitation → 409.
    const noInvite = await api('PUT', `/v1/events/${evNoInvite}/public-link`, {
      cookie: ownerCookie,
      body: { enabled: true },
    });
    expect(noInvite.status).toBe(409);
    expect((await errorOf(noInvite)).details).toMatchObject({ reason: 'INVITATION_NOT_PUBLISHED' });
  });

  it('guest delete revokes the active personal link in the same transaction', async () => {
    const created = await api('POST', `/v1/events/${evMain}/guests`, {
      cookie: ownerCookie,
      headers: { 'idempotency-key': `p606-guest-${RUN}-0001` },
      body: { name: 'To Remove' },
    });
    expect(created.status).toBe(201);
    const guestId = ((await created.json()) as { guestId: string }).guestId;
    createdGuestIds.push(guestId);

    const gen = await api('POST', `/v1/events/${evMain}/links:generate`, {
      cookie: ownerCookie,
      headers: { 'idempotency-key': `p606-del-gen-${RUN}-0001` },
      body: { guestIds: [guestId] },
    });
    expect(gen.status).toBe(201);
    const linkRes = await api('GET', `/v1/events/${evMain}/guests/${guestId}/link`, {
      cookie: ownerCookie,
    });
    const link = hostLinkSchema.parse(await linkRes.json());
    const token = tokenFromUrl(link.url);

    const deleted = await api('DELETE', `/v1/events/${evMain}/guests/${guestId}`, {
      cookie: ownerCookie,
    });
    expect(deleted.status).toBe(204);
    const row = await admin.query<{
      status: string;
      revoked_reason: string;
      revoked_at: Date | null;
    }>('select status::text as status, revoked_reason, revoked_at from guest_links where id = $1', [
      link.linkId,
    ]);
    expect(row.rows[0]?.status).toBe('REVOKED');
    expect(row.rows[0]?.revoked_reason).toBe('GUEST_REMOVED');
    expect(row.rows[0]?.revoked_at).not.toBeNull();
    const outbox = await outboxFor(link.linkId);
    expect(outbox.map((o) => o.event_type)).toEqual(['link.created', 'link.revoked']);
    expect(outbox[1]?.payload).toMatchObject({
      linkId: link.linkId,
      guestId,
      reason: 'GUEST_REMOVED',
    });
    const revokedEvent = await admin.query<{ meta: Record<string, unknown> }>(
      `select meta from link_events where link_id = $1 and type = 'REVOKED'`,
      [link.linkId],
    );
    expect(revokedEvent.rows[0]?.meta).toMatchObject({ reason: 'GUEST_REMOVED' });

    // The old token now resolves to the 410 LINK_REVOKED friendly variant.
    const resolve = await api('GET', `/v1/internal/links/${token}/resolve`, {
      headers: serviceHeaders(),
    });
    expect(resolve.status).toBe(410);
    expect((await errorOf(resolve)).code).toBe('LINK_REVOKED');

    // The deleted guest's link endpoint is 404 (guest soft-deleted).
    const afterDelete = await api('GET', `/v1/events/${evMain}/guests/${guestId}/link`, {
      cookie: ownerCookie,
    });
    expect(afterDelete.status).toBe(404);
  });

  it('>500 guests: 202 {jobId} through the bulk queue; links.generate-bulk creates all 501 as app_worker (deduplicated)', async () => {
    const bulkGuest = await admin.query<{ n: number }>(
      `insert into guests (id, tenant_id, event_id, first_name, display_name, status, source, created_at, updated_at)
       select gen_random_uuid(), $1, $2, 'Bulk ' || g, 'Bulk ' || g, 'ACTIVE', 'MANUAL', now(), now()
         from generate_series(1, 501) g`,
      [PLATFORM_TENANT, evBulk],
    );
    expect(bulkGuest.rowCount).toBe(501);

    const enqueued: Parameters<LinkBulkQueue['enqueueGenerateBulk']>[0][] = [];
    const fakeQueue: LinkBulkQueue = {
      async enqueueGenerateBulk(input) {
        enqueued.push(input);
        return { jobId: 'job-bulk-1' };
      },
    };
    const bulkRepo = createLinksRepository(db, {
      clock,
      ids: idsGenerator,
      secretBox,
      inviteBaseUrl: INVITE_BASE,
      bulkQueue: fakeQueue,
    });
    const bulkApp = buildApp({ links: bulkRepo });
    const idemKey = `p606-bulk-${RUN}-0001`;
    const res = await api('POST', `/v1/events/${evBulk}/links:generate`, {
      cookie: ownerCookie,
      app: bulkApp,
      headers: { 'idempotency-key': idemKey },
      body: {},
    });
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ generated: 0, jobId: 'job-bulk-1' });
    expect(enqueued).toEqual([
      {
        tenantId: PLATFORM_TENANT,
        requestId: REQUEST_ID,
        idempotencyKey: idemKey,
        eventId: evBulk,
        guestIds: 'all',
      },
    ]);
    const noneYet = await admin.query<{ n: number }>(
      'select count(*)::int as n from guest_links where event_id = $1',
      [evBulk],
    );
    expect(noneYet.rows[0]?.n).toBe(0);

    // Run the job handler as app_worker with the envelope the API would enqueue.
    const handler = createLinksGenerateBulk({ secretBox });
    const context = workerContext({
      queue: 'links',
      jobName: 'links.generate-bulk',
      jobId: `links.generate-bulk.${idemKey}`,
      envelope: {
        jobVersion: 1,
        tenantId: PLATFORM_TENANT,
        causationId: REQUEST_ID,
        idempotencyKey: `links:${evBulk}:${idemKey}`,
        data: { eventId: evBulk, guestIds: 'all', requestId: REQUEST_ID },
      },
    });
    await handler(context);
    const created = await admin.query<{ n: number; key_ids: string[] }>(
      `select count(*)::int as n, array_agg(distinct token_key_id) as key_ids
         from guest_links where event_id = $1 and kind = 'GUEST' and status = 'ACTIVE'`,
      [evBulk],
    );
    expect(created.rows[0]?.n).toBe(501);
    expect(created.rows[0]?.key_ids).toEqual(['k1']);
    const createdBy = await admin.query<{ created_by: string }>(
      'select distinct created_by from guest_links where event_id = $1',
      [evBulk],
    );
    expect(createdBy.rows).toEqual([{ created_by: ownerUserId }]);
    const evs = await admin.query<{ n: number }>(
      `select count(*)::int as n from link_events le
         join guest_links l on l.id = le.link_id
        where l.event_id = $1 and le.type = 'CREATED'`,
      [evBulk],
    );
    expect(evs.rows[0]?.n).toBe(501);

    // Re-delivery of the same job (same envelope key) is deduplicated; a new job id with the
    // same envelope key is still deduplicated by the idempotency store.
    await handler({ ...context, jobId: 'redelivered-bulk-1' });
    const still = await admin.query<{ n: number }>(
      'select count(*)::int as n from guest_links where event_id = $1',
      [evBulk],
    );
    expect(still.rows[0]?.n).toBe(501);
  });

  it('links.record-open via the relay: link.opened → OPENED_FIRST / OPENED / EXPIRED_OPEN + guest_link_stats', async () => {
    // A dedicated guest + link so the open bookkeeping starts from zero.
    const openGuest = await insertGuest(evMain, 'Opener');
    const gen = await api('POST', `/v1/events/${evMain}/links:generate`, {
      cookie: ownerCookie,
      headers: { 'idempotency-key': `p606-open-gen-${RUN}-0001` },
      body: { guestIds: [openGuest] },
    });
    expect(gen.status).toBe(201);
    const openLink = hostLinkSchema.parse(
      await (
        await api('GET', `/v1/events/${evMain}/guests/${openGuest}/link`, { cookie: ownerCookie })
      ).json(),
    );
    const openToken = tokenFromUrl(openLink.url);

    const config = loadWorkerConfig();
    const publisherFactory = () => {
      const added: { queue: string; job: string; data: unknown; opts: Record<string, unknown> }[] =
        [];
      const queues = new Map<string, Queue>();
      for (const queueName of Object.keys(config.queues)) {
        queues.set(queueName, {
          add: async (job: string, data: unknown, opts: Record<string, unknown>) => {
            added.push({ queue: queueName, job, data, opts });
            return { id: opts.jobId };
          },
        } as unknown as Queue);
      }
      const publisher = createOutboxPublisher({
        config,
        queues,
        metrics: createRecordingMetrics(),
        logger: createWorkerNullLogger(),
      });
      return { publisher, added };
    };
    const jobFrom = (added: { data: unknown; opts: Record<string, unknown> }): JobContext => {
      const data = added.data as {
        jobVersion: number;
        tenantId: string | null;
        causationId: string;
        idempotencyKey: string;
        data: Record<string, unknown>;
      };
      return workerContext({
        queue: 'links',
        jobName: 'links.record-open',
        jobId: String(added.opts.jobId ?? 'job'),
        envelope: {
          jobVersion: data.jobVersion,
          tenantId: data.tenantId,
          causationId: data.causationId,
          idempotencyKey: data.idempotencyKey,
          data: data.data,
        },
      });
    };
    const relayAndFindOpenJob = async (): Promise<
      { data: unknown; opts: Record<string, unknown> } | undefined
    > => {
      const { publisher, added } = publisherFactory();
      // A large limit: unrouted rows stay unpublished (honest failure) and would otherwise
      // fill the default 500-row batch window ahead of this event.
      for (let pass = 0; pass < 4; pass += 1) {
        const result = await relayOutboxOnce(
          db,
          { clock, ids: idsGenerator },
          { publisher, limit: 5000 },
        );
        const found = added.find((job) => {
          const data = job.data as { data?: { eventType?: string; aggregateId?: string } };
          return (
            data.data?.eventType === 'link.opened' && data.data?.aggregateId === openLink.linkId
          );
        });
        if (found !== undefined) return found;
        if (result.claimed === 0) break;
      }
      return undefined;
    };

    // 1. First open: resolve ACTIVE → link.opened outbox → relay job → handler.
    const firstResolve = await api('GET', `/v1/internal/links/${openToken}/resolve`, {
      headers: serviceHeaders(),
    });
    expect(firstResolve.status).toBe(200);
    const firstJob = await relayAndFindOpenJob();
    expect(firstJob).toBeDefined();
    // The relay job carries the outbox event id as its key and jobId `<eventId>.links.record-open`.
    const firstJobData = firstJob?.data as {
      data: { eventId: string; eventType: string };
      idempotencyKey: string;
    };
    expect(firstJobData.data.eventType).toBe('link.opened');
    expect(firstJobData.idempotencyKey).toBe(firstJobData.data.eventId);
    expect(String(firstJob?.opts.jobId)).toBe(`${firstJobData.data.eventId}.links.record-open`);

    await linksRecordOpen(jobFrom(firstJob as { data: unknown; opts: Record<string, unknown> }));
    const eventsAfterFirst = await admin.query<{ type: string }>(
      `select type::text as type from link_events
        where link_id = $1 and type in ('CREATED', 'OPENED_FIRST', 'OPENED', 'EXPIRED_OPEN')
        order by occurred_at, id`,
      [openLink.linkId],
    );
    expect(eventsAfterFirst.rows.map((r) => r.type)).toEqual(['CREATED', 'OPENED_FIRST']);
    const stats1 = await admin.query<{
      open_count: number;
      first_opened_at: Date | null;
      last_opened_at: Date | null;
      distinct_sessions_day: number;
    }>(
      `select open_count, first_opened_at, last_opened_at, distinct_sessions_day
         from guest_link_stats where link_id = $1`,
      [openLink.linkId],
    );
    expect(stats1.rows[0]?.open_count).toBe(1);
    expect(stats1.rows[0]?.first_opened_at?.toISOString()).toBe(now0());
    expect(stats1.rows[0]?.last_opened_at?.toISOString()).toBe(now0());
    expect(stats1.rows[0]?.distinct_sessions_day).toBe(1);

    // 2. Duplicate delivery of the same job (same outbox event key) is deduplicated.
    await linksRecordOpen(jobFrom(firstJob as { data: unknown; opts: Record<string, unknown> }));
    const statsDup = await admin.query<{ open_count: number }>(
      'select open_count from guest_link_stats where link_id = $1',
      [openLink.linkId],
    );
    expect(statsDup.rows[0]?.open_count).toBe(1);

    // 3. A second open → new outbox event → new job → OPENED, counter 2.
    const secondResolve = await api('GET', `/v1/internal/links/${openToken}/resolve`, {
      headers: serviceHeaders(),
    });
    expect(secondResolve.status).toBe(200);
    const secondJob = await relayAndFindOpenJob();
    expect(secondJob).toBeDefined();
    await linksRecordOpen(jobFrom(secondJob as { data: unknown; opts: Record<string, unknown> }));
    const eventsAfterSecond = await admin.query<{ type: string }>(
      `select type::text as type from link_events
        where link_id = $1 and type in ('OPENED_FIRST', 'OPENED')
        order by occurred_at, id`,
      [openLink.linkId],
    );
    expect(eventsAfterSecond.rows.map((r) => r.type)).toEqual(['OPENED_FIRST', 'OPENED']);
    const stats2 = await admin.query<{ open_count: number; distinct_sessions_day: number }>(
      'select open_count, distinct_sessions_day from guest_link_stats where link_id = $1',
      [openLink.linkId],
    );
    expect(stats2.rows[0]).toEqual({ open_count: 2, distinct_sessions_day: 2 });

    // 4. EXPIRED_OPEN: at a clock past live_until the resolver answers 410 LINK_EXPIRED and
    //    still appends link.opened; the handler records EXPIRED_OPEN + link.expired_open.
    try {
      clock.set(new Date('2026-12-18T00:00:00Z'));
      const ended = await api('GET', `/v1/internal/links/${openToken}/resolve`, {
        headers: serviceHeaders(),
      });
      expect(ended.status).toBe(410);
      expect((await errorOf(ended)).code).toBe('LINK_EXPIRED');
      const expiredJob = await relayAndFindOpenJob();
      expect(expiredJob).toBeDefined();
      await linksRecordOpen(
        jobFrom(expiredJob as { data: unknown; opts: Record<string, unknown> }),
      );
      const expiredEvents = await admin.query<{ type: string }>(
        `select type::text as type from link_events
          where link_id = $1 and type in ('OPENED_FIRST', 'OPENED', 'EXPIRED_OPEN')
          order by occurred_at, id`,
        [openLink.linkId],
      );
      expect(expiredEvents.rows.map((r) => r.type)).toEqual([
        'OPENED_FIRST',
        'OPENED',
        'EXPIRED_OPEN',
      ]);
      const expiredOutbox = (await outboxFor(openLink.linkId)).find(
        (o) => o.event_type === 'link.expired_open',
      );
      expect(expiredOutbox).toBeDefined();
      expect(expiredOutbox?.payload).toMatchObject({
        linkId: openLink.linkId,
        eventId: evMain,
        at: '2026-12-18T00:00:00.000Z',
      });
    } finally {
      clock.set(T0);
    }

    // 5. Unrouted events keep the honest relay failure (link.expired_open has no route).
    const expiredRow = (await outboxFor(openLink.linkId)).find(
      (o) => o.event_type === 'link.expired_open',
    );
    const { publisher: publisher4 } = publisherFactory();
    await relayOutboxOnce(db, { clock, ids: idsGenerator }, { publisher: publisher4, limit: 5000 });
    const afterRelay = (await outboxFor(openLink.linkId)).find((o) => o.id === expiredRow?.id);
    expect(afterRelay?.last_error).toContain('has no declared route');
  });

  it('links.lifetime-transition emits event.links_ended once for links whose live boundary fell in the window', async () => {
    const logger = capturingLogger();
    const metrics = createRecordingMetrics();
    const context = (jobId: string) =>
      workerContext({
        queue: 'links',
        jobName: 'links.lifetime-transition',
        jobId,
        logger: logger.logger,
        metrics,
        envelope: {
          jobVersion: 1,
          tenantId: null,
          causationId: 'scheduler:links.lifetime-transition',
          idempotencyKey: 'scheduler:links.lifetime-transition',
          data: { windowStart: '2026-12-17T18:25:00.000Z', windowEnd: '2026-12-17T18:35:00.000Z' },
        },
      });

    await linksLifetimeTransition(context('tick-1'));
    const ended = await admin.query<{ id: string; payload: Record<string, unknown> }>(
      `select id, payload from outbox_events
        where event_type = 'event.links_ended' and aggregate_id = $1`,
      [evMain],
    );
    expect(ended.rows).toHaveLength(1);
    expect(ended.rows[0]?.payload).toMatchObject({
      eventId: evMain,
      linkEndsAt: '2026-12-17T18:30:00.000Z',
    });
    const line = logger.lines.find((l) => l.message === 'links.lifetime_transition');
    expect(line?.fields.cache_purge).toBe('not_configured');

    // Another tick with a new job id over the same window: no duplicate event.links_ended.
    await linksLifetimeTransition(context('tick-2'));
    const endedAgain = await admin.query<{ n: number }>(
      `select count(*)::int as n from outbox_events
        where event_type = 'event.links_ended' and aggregate_id = $1`,
      [evMain],
    );
    expect(endedAgain.rows[0]?.n).toBe(1);
  });

  it('links.lifetime-recompute counts the events whose boundary flips when the setting changes', async () => {
    const setting = await admin.query<{ id: string; version: number }>(
      'select id, version from platform_settings where key = $1',
      [SETTING_KEY],
    );
    const settingId = setting.rows[0]?.id ?? '';
    const nextVersion = (setting.rows[0]?.version ?? 1) + 1;
    const versionId = idsGenerator.uuidv7();
    const changedBy = ownerUserId;
    await admin.query(
      `insert into platform_setting_versions
         (id, setting_id, version, value, effective_at, changed_by, approved_by, reason, created_at)
       values ($1, $2, $3, '6'::jsonb, now(), $4, null, 'p606 integration test', now())`,
      [versionId, settingId, nextVersion, changedBy],
    );
    createdSettingVersionIds.push(versionId);

    const logger = capturingLogger();
    const metrics = createRecordingMetrics();
    try {
      // At 2026-12-17T04:30Z: 24 h → not ended (boundary 18:30Z on the 17th); 6 h → ended
      // (boundary 00:30Z on the 17th) → evMain flips.
      clock.set(new Date('2026-12-17T04:30:00Z'));
      const context = workerContext({
        queue: 'links',
        jobName: 'links.lifetime-recompute',
        jobId: `recompute-${RUN}`,
        logger: logger.logger,
        metrics,
        envelope: {
          jobVersion: 1,
          tenantId: null,
          causationId: versionId,
          idempotencyKey: `lifetimerecalc:${versionId}`,
          data: {
            eventId: versionId,
            eventType: 'link_lifetime.changed',
            eventVersion: 1,
            aggregateType: 'platform_setting_version',
            aggregateId: versionId,
            occurredAt: now0(),
            payload: { settingVersionId: versionId },
          },
        },
      });
      await linksLifetimeRecompute(context);
      const line = logger.lines.find((l) => l.message === 'links.lifetime_recompute');
      expect(line).toBeDefined();
      expect(line?.fields.old_hours).toBe(24);
      expect(line?.fields.new_hours).toBe(6);
      expect(Number(line?.fields.flips)).toBeGreaterThanOrEqual(1);
      expect(line?.fields.cache_purge).toBe('not_configured');
      const recorded = metrics.samples.find(
        (s) => s.name === 'worker_link_lifetime_recompute_total',
      );
      expect(recorded?.value).toBeGreaterThanOrEqual(1);
    } finally {
      clock.set(T0);
      await admin.query('delete from platform_setting_versions where id = $1', [versionId]);
      createdSettingVersionIds.pop();
    }
  });

  it('tokens.reencrypt: k1 → k2 keeps the token and the link working; a second run is a no-op', async () => {
    const before = await admin.query<{
      token_hash: Buffer;
      token_ciphertext: Buffer;
      token_key_id: string;
    }>('select token_hash, token_ciphertext, token_key_id from guest_links where id = $1', [
      linkAshaId,
    ]);
    expect(before.rows[0]?.token_key_id).toBe('k1');
    const tokenBefore = linkAshaToken;

    const handler = createTokensReencrypt({ secretBox });
    const logger = capturingLogger();
    const context = workerContext({
      queue: 'tokens',
      jobName: 'tokens.reencrypt',
      jobId: `reencrypt-${RUN}`,
      logger: logger.logger,
      envelope: {
        jobVersion: 1,
        tenantId: null,
        causationId: `reencrypt-${RUN}`,
        idempotencyKey: `reencrypt:k1:k2:${RUN}`,
        data: { kidFrom: 'k1', kidTo: 'k2', batchSize: 1000 },
      },
    });
    await handler(context);
    const after = await admin.query<{
      token_hash: Buffer;
      token_ciphertext: Buffer;
      token_key_id: string;
    }>('select token_hash, token_ciphertext, token_key_id from guest_links where id = $1', [
      linkAshaId,
    ]);
    expect(after.rows[0]?.token_key_id).toBe('k2');
    expect(
      after.rows[0]?.token_ciphertext.equals(before.rows[0]?.token_ciphertext ?? Buffer.alloc(0)),
    ).toBe(false);
    expect(after.rows[0]?.token_ciphertext.subarray(0, 6).toString('utf8')).toBe('v1:k2:');
    expect(after.rows[0]?.token_hash.equals(before.rows[0]?.token_hash ?? Buffer.alloc(0))).toBe(
      true,
    );
    // The token is unchanged: the host link still decrypts to the same URL and resolves.
    const host = await api('GET', `/v1/events/${evMain}/guests/${guestAsha}/link`, {
      cookie: ownerCookie,
    });
    expect(host.status).toBe(200);
    expect(tokenFromUrl(hostLinkSchema.parse(await host.json()).url)).toBe(tokenBefore);
    const resolve = await api('GET', `/v1/internal/links/${tokenBefore}/resolve`, {
      headers: serviceHeaders(),
    });
    expect(resolve.status).toBe(200);
    const line = logger.lines.find((l) => l.message === 'tokens.reencrypt');
    expect(line?.fields.kid_from).toBe('k1');
    expect(line?.fields.kid_to).toBe('k2');
    expect(Number(line?.fields.updated)).toBeGreaterThanOrEqual(1);
    expect(line?.fields.remaining).toBe(0);

    // Second run (new job id and new idempotency key): nothing left on k1 → updated 0.
    const context2 = workerContext({
      queue: 'tokens',
      jobName: 'tokens.reencrypt',
      jobId: `reencrypt2-${RUN}`,
      logger: logger.logger,
      envelope: {
        jobVersion: 1,
        tenantId: null,
        causationId: `reencrypt2-${RUN}`,
        idempotencyKey: `reencrypt:k1:k2:${RUN}-2`,
        data: { kidFrom: 'k1', kidTo: 'k2', batchSize: 1000 },
      },
    });
    await handler(context2);
    const lastLine = logger.lines.filter((l) => l.message === 'tokens.reencrypt').pop();
    expect(lastLine?.fields.updated).toBe(0);
    expect(lastLine?.fields.remaining).toBe(0);
  });

  it('partitions: an insert outside the created months fails loudly; ensure_month_partition() adds one', async () => {
    let failed = false;
    try {
      await withTenantTx(
        db,
        { tenantId: idOf<'TenantId'>(PLATFORM_TENANT), actor: SYSTEM_ACTOR, clock },
        (tx) =>
          tx.query(
            `insert into link_events
             (id, occurred_at, tenant_id, link_id, event_id, guest_id, type, channel, is_bot, meta)
           values (gen_random_uuid(), '2027-06-01T00:00:00Z', $1, $2, $3, null, 'OPENED', null, false, null)`,
            [PLATFORM_TENANT, linkAshaId, evMain],
          ),
      );
    } catch (error) {
      failed = true;
      expect((error as { message?: string }).message ?? '').toMatch(/no partition of relation/);
    }
    expect(failed).toBe(true);

    await admin.query(`select ensure_month_partition('link_events', '2027-04-01')`);
    const created = await admin.query<{ relname: string }>(
      `select relname from pg_class where relname = 'link_events_2027_04'`,
    );
    expect(created.rows).toHaveLength(1);
    // Clean up the probe partition (test-only DDL, run as the schema owner).
    await admin.query('drop table link_events_2027_04');
  });

  it('cross-tenant 404 / same-tenant other-host 403 / 401, RLS 0 rows, staff switch, WITH CHECK 42501', async () => {
    const paths: {
      method: 'GET' | 'POST' | 'PUT';
      path: string;
      body?: unknown;
      idem?: boolean;
    }[] = [
      { method: 'GET', path: `/v1/events/${evMain}/guests/${guestAsha}/link` },
      { method: 'POST', path: `/v1/events/${evMain}/guests/${guestAsha}/link/revoke` },
      {
        method: 'POST',
        path: `/v1/events/${evMain}/guests/${guestAsha}/link/regenerate`,
        idem: true,
      },
      { method: 'GET', path: `/v1/events/${evMain}/public-link` },
      { method: 'PUT', path: `/v1/events/${evMain}/public-link`, body: { enabled: false } },
      {
        method: 'POST',
        path: `/v1/events/${evMain}/links:generate`,
        body: {},
        idem: true,
      },
    ];
    let crossSeq = 0;
    for (const entry of paths) {
      crossSeq += 1;
      const headers = entry.idem ? { 'idempotency-key': `p606-cross-${RUN}-${crossSeq}` } : {};
      const anon = await api(entry.method, entry.path, {
        ...(entry.body === undefined ? {} : { body: entry.body }),
        headers,
      });
      expect(anon.status, `anon ${entry.method} ${entry.path}`).toBe(401);
      const otherHost = await api(entry.method, entry.path, {
        cookie: otherHostCookie,
        ...(entry.body === undefined ? {} : { body: entry.body }),
        headers,
      });
      expect(otherHost.status, `other host ${entry.method} ${entry.path}`).toBe(403);
      const otherTenant = await api(entry.method, entry.path, {
        cookie: otherTenantCookie,
        ...(entry.body === undefined ? {} : { body: entry.body }),
        headers,
      });
      expect(otherTenant.status, `other tenant ${entry.method} ${entry.path}`).toBe(404);
    }
    // And the owner of the other event/tenant cannot see evMain's links either way.
    const agencyOwn = await api('GET', `/v1/events/${evMain}/guests/${guestAsha}/link`, {
      cookie: otherTenantCookie,
    });
    expect(agencyOwn.status).toBe(404);

    // RLS: 0 rows without a tenant context and for another tenant.
    const noCtx = await withTenantTx(db, { tenantId: null, actor: SYSTEM_ACTOR, clock }, (tx) =>
      tx.query<{ n: number }>('select count(*)::int as n from guest_links where event_id = $1', [
        evMain,
      ]),
    );
    expect(noCtx.rows[0]?.n).toBe(0);
    const agencyCtx = await withTenantTx(
      db,
      { tenantId: idOf<'TenantId'>(AGENCY_TENANT), actor: SYSTEM_ACTOR, clock },
      (tx) =>
        tx.query<{ n: number }>('select count(*)::int as n from guest_links where event_id = $1', [
          evMain,
        ]),
    );
    expect(agencyCtx.rows[0]?.n).toBe(0);
    const agencyEvents = await withTenantTx(
      db,
      { tenantId: idOf<'TenantId'>(AGENCY_TENANT), actor: SYSTEM_ACTOR, clock },
      (tx) => tx.query<{ n: number }>('select count(*)::int as n from link_events'),
    );
    expect(agencyEvents.rows[0]?.n).toBe(0);

    // Staff switch widens the same query.
    const session = await appPool.connect();
    try {
      await session.query('BEGIN');
      await session.query(
        `select set_config('app.tenant_id', $1, true), set_config('app.staff_cross_tenant', 'on', true)`,
        [AGENCY_TENANT],
      );
      const widened = await session.query<{ n: number }>(
        'select count(*)::int as n from guest_links where event_id = $1',
        [evMain],
      );
      expect(widened.rows[0]?.n).toBeGreaterThanOrEqual(1);
      await session.query('ROLLBACK');
    } finally {
      session.release();
    }

    // WITH CHECK refuses a cross-tenant INSERT as app_api.
    let withCheckDenied = false;
    try {
      await withTenantTx(
        db,
        { tenantId: idOf<'TenantId'>(PLATFORM_TENANT), actor: SYSTEM_ACTOR, clock },
        (tx) =>
          tx.query(
            `insert into guest_links
               (id, tenant_id, event_id, kind, token_hash, pinned_invitation_version_id, status,
                created_by, created_at)
             values (gen_random_uuid(), $1, $2, 'PUBLIC', $3, $4, 'ACTIVE', $5, now())`,
            [
              AGENCY_TENANT,
              evMain,
              hashCapabilityToken(generateCapabilityToken()),
              mainVersionId,
              ownerUserId,
            ],
          ),
      );
    } catch (error) {
      withCheckDenied = (error as { code?: string }).code === '42501';
    }
    expect(withCheckDenied).toBe(true);
  });
});
