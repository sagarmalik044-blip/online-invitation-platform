import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '@inv/api';
import {
  errorEnvelopeSchema,
  eventSchema,
  invitationDraftSchema,
  invitationRevisionListResponseSchema,
  invitationStateSchema,
  invitationVersionPublishedPayloadSchema,
  publishInvitationResponseSchema,
  type InvitationRevision,
} from '@inv/contracts';
import {
  SystemClock,
  canonicalJson,
  createIdGenerator,
  createRecordingMetrics,
  fromPgPool,
  idOf,
  relayOutboxOnce,
  sha256Hex,
  withTenantTx,
  type Actor,
  type Clock,
  type IdGenerator,
  type SqlPool,
  type TenantId,
} from '@inv/core';
import {
  createNullLogger as createWorkerNullLogger,
  createOutboxPublisher,
  loadWorkerConfig,
  type JobContext,
} from '@inv/worker';
import type { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createUserPrincipalResolver } from '../../apps/api/src/auth/principal.ts';
import { createAuthServer, type AuthHandler } from '../../apps/api/src/auth/server.ts';
import { createNullLogger } from '../../apps/api/src/http/logger.ts';
import { createCustomizationRepository } from '../../apps/api/src/modules/customization/repository.ts';
import { createEventRepository } from '../../apps/api/src/modules/events/repository.ts';
import {
  createInvitationsPublishFanout,
  type InvitationShellWarmInput,
} from '../../apps/worker/src/jobs/invitations/publish-fanout.ts';

/**
 * P6-04 — studio backend on the real local stack: PostgreSQL 17.12 `ih_p505` (migrations
 * 001–007 + seed) as `app_api` / `app_dev`, Valkey 9.0.6, Better Auth sessions, the real
 * policy guard, the real events + customization repositories (RLS tenant context per
 * transaction) and the real `invitations.publish-fanout` job handler.
 *
 * Fixture template: `tests/fixtures/templates/fixture-web2d/template.package.json` — the
 * test-only fixture of P6-03 (never a product template; templates stay INCOMPLETE, L-39).
 * Its `templates` / `template_versions` rows are inserted by this test and removed in
 * `afterAll`; the `TEMPLATE_LICENSE` entitlement is a fixture row (the card's own
 * instruction) until P6-13 grants it on `order.paid`.
 *
 * What is proven, end to end:
 *  - `POST /v1/events` with the additive `templateId?` binds `invitations` + an empty
 *    `invitation_drafts` row (`content {}`, `"rev-0"`) in the create transaction; without it
 *    `GET …/invitation/draft` is 404; an unpublished/unknown template is 400;
 *  - `GET …/invitation/draft`: `"rev-0"`, `defaultVariation`, the manifest `assets[]`;
 *  - `PUT …/invitation/draft` (If-Match): content that fails the fixture `data_schema` is 400
 *    `VALIDATION_FAILED` (`details.fields[]`: `REQUIRED_SLOT`, `SLOT_TOO_LONG`); a stale ETag
 *    is 412 `VERSION_MISMATCH` with `details.currentVersion`; an external link outside
 *    `trust_safety.external_link_allowlist` is 422 `LINK_NOT_ALLOWED` (fail closed while the
 *    setting is absent); with the allow-list row the full draft saves (`"rev-1"`) and a patch
 *    save bumps to `"rev-2"`; unknown patch keys 400; two concurrent writers with the same
 *    If-Match yield exactly one 200 and one 412 in every round (5 rounds, stored row = the
 *    winner's);
 *  - `POST …/invitation/publish` (Idempotency-Key): without the event's `TEMPLATE_LICENSE`
 *    entitlement 403 `ENTITLEMENT_REQUIRED` and nothing is written; with the fixture
 *    entitlement row one transaction writes the immutable `invitation_versions` row, sets
 *    `invitations.published_version_id` / `entitlement_id` / `lock_version`, moves the event
 *    DRAFT → PUBLISHED and appends the `invitation.version_published` outbox row; a replay
 *    with the same key returns the stored body (`Idempotent-Replayed: true`) and writes
 *    nothing; the same key with another body is 409 `IDEMPOTENCY_KEY_REUSED`;
 *  - republish v2 (diffSummary previousVersionId + changedPaths + linksWarning); restore v1 →
 *    new draft (base v1), replay of the restore idempotent, `restore creates a new draft`;
 *    publish v3 carries `restored_from_version_id = v1`;
 *  - `GET …/invitation/revisions` lists PUBLISHED versions and the DRAFT;
 *  - unpublish clears `published_version_id`, bumps `lock_version` once and appends one
 *    `invitation.unpublished` row; a second call is a no-op;
 *  - publish validation: a stored draft that fails `data_schema` → 422
 *    `PUBLISH_VALIDATION_FAILED` (`details.fields[]`), nothing written; ARCHIVED event → 409
 *    `STATE_TRANSITION_INVALID`;
 *  - RLS + migration-007 privilege matrix: 0 rows without context / for the other tenant, the
 *    staff switch widens, WITH CHECK refuses a wrong-tenant insert (42501),
 *    `invitation_versions` is immutable by privilege (UPDATE and DELETE → 42501), and each
 *    role holds exactly the granted verbs;
 *  - `invitations.publish-fanout`: the relay routes `invitation.version_published` to the
 *    `invitations` queue (job id `<outboxId>.invitations.publish-fanout`); the handler runs
 *    as `app_worker` under RLS, checks the snapshot against the payload, calls the shell-warm
 *    hook exactly once across duplicate deliveries (same event key), rejects a foreign-tenant
 *    envelope, and a hook failure retries (FAILED key taken over).
 *
 * Synthetic data only; every row created here is removed in afterAll.
 */

const ADMIN_DATABASE_URL =
  process.env['ADMIN_DATABASE_URL'] ?? 'postgresql://app_dev@127.0.0.1:5432/ih_p505';
const APP_DATABASE_URL =
  process.env['APP_DATABASE_URL'] ?? 'postgresql://app_api@127.0.0.1:5432/ih_p505';
const VALKEY_URL = process.env['VALKEY_URL'] ?? 'redis://localhost:6379';
const FIXTURE_PACKAGE = fileURLToPath(
  new URL('../fixtures/templates/fixture-web2d/template.package.json', import.meta.url),
);
const FIXTURE_CONTENT = fileURLToPath(
  new URL('../fixtures/templates/fixture-web2d/content.valid.json', import.meta.url),
);

const PLATFORM_TENANT = '01900000-0000-7000-8000-000000000001';
const AGENCY_TENANT = '01900000-0000-7000-8000-000000000002';
const TEST_AUTH_SECRET = 'integration-test-secret-0123456789abcdef';
const APP_ORIGIN = 'http://app.localhost';
const PASSWORD = 'test-only-password-1';
const RUN = randomUUID().slice(0, 8);
const REQUEST_ID = '01900000-0000-7000-8000-0000000009d1';

const TEMPLATE_ID = '01900000-0000-7000-8000-0000000007a1';
const TEMPLATE_VERSION_ID = '01900000-0000-7000-8000-0000000007b1';
const TEMPLATE_UNPUBLISHED_ID = '01900000-0000-7000-8000-0000000007a2';
const ALLOWLIST_KEY = 'trust_safety.external_link_allowlist';
const ALLOWLIST_SETTING_ID = '01900000-0000-7000-8000-0000000009e1';

const clock: Clock = new SystemClock();
const ids: IdGenerator = createIdGenerator(clock);
const SYSTEM_ACTOR: Actor = { type: 'system', job: 'p604-invitations-integration' };

const fixturePackage = JSON.parse(readFileSync(FIXTURE_PACKAGE, 'utf8')) as {
  manifest: Record<string, unknown>;
  dataSchema: Record<string, unknown>;
};
const fixtureContent = JSON.parse(readFileSync(FIXTURE_CONTENT, 'utf8')) as Record<string, unknown>;

let admin: Pool;
let authPool: Pool;
let appPool: Pool;
let db: SqlPool;
let redis: Redis;
let auth: AuthHandler;
let eventsRepository: ReturnType<typeof createEventRepository>;
let customizationRepository: ReturnType<typeof createCustomizationRepository>;

let ownerCookie = '';
let otherHostCookie = '';
let otherTenantCookie = '';
let ownerUserId = '';
let otherHostUserId = '';
let otherTenantUserId = '';
let workspaceId = '';
let otherWorkspaceId = '';
let otherTenantWorkspaceId = '';

const createdEventIds: string[] = [];
const createdEventSlugs: string[] = [];
const createdInvitationIds: string[] = [];
const createdWorkflowUserIds: string[] = [];
const createdEntitlementIds: string[] = [];

let evMain = '';
let evNoTemplate = '';
let evOtherHost = '';
let evOtherTenant = '';
let evBad = '';
let evArchived = '';
let mainInvitationId = '';
let mainRev = 0;
let mainEtag = '';
let mainContent: Record<string, unknown> = {};
let v1Id = '';
let v2Id = '';
let v3Id = '';
let draftRowId = '';
let mainEntitlementId = '';
let publishKey1 = '';
let publishKey2 = '';
let publishKey3 = '';

function buildApp(options: { clock?: Clock } = {}) {
  return createApp({
    clock: options.clock ?? clock,
    logger: createNullLogger(),
    settings: null,
    probes: {},
    auth,
    resolvePrincipal: createUserPrincipalResolver(authPool),
    events: eventsRepository,
    customization: customizationRepository,
    newRequestId: () => ids.uuidv7(),
  });
}

function request(
  method: 'GET' | 'PUT' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  options: {
    body?: unknown;
    headers?: Record<string, string>;
    app?: ReturnType<typeof createApp>;
  } = {},
) {
  const headers: Record<string, string> = { origin: APP_ORIGIN, ...options.headers };
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  return (options.app ?? buildApp()).request(path, {
    method,
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
}

async function errorOf(res: Response) {
  return errorEnvelopeSchema.parse(await res.json()).error;
}

async function signUpAndSignIn(label: string) {
  const email = `p604-${label}-${RUN}@example.invalid`;
  const signup = await request('POST', '/v1/auth/sign-up/email', {
    body: { email, password: PASSWORD, name: `P6-04 ${label}` },
  });
  expect(signup.status).toBe(202);
  const signin = await request('POST', '/v1/auth/sign-in/email', {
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

async function insertFixtureTemplate(options: {
  id: string;
  versionId: string | null;
  status: 'PUBLISHED' | 'DRAFT';
  createdBy: string;
}): Promise<void> {
  await admin.query(
    `insert into templates (id, slug, status, current_version_id, created_by, created_at, updated_at)
     values ($1, $2, $3::"TemplateStatus", null, $4, now(), now())`,
    [options.id, `p604-fixture-${options.id.slice(-4)}-${RUN}`, options.status, options.createdBy],
  );
  if (options.versionId !== null) {
    await admin.query(
      `insert into template_versions
         (id, template_id, semver, status, manifest, data_schema, languages, styles, tiers,
          perf_budget, content_hash, patch_compatible, created_at)
       values ($1, $2, '1.0.0', 'PUBLISHED'::"TemplateVersionStatus", $3::jsonb, $4::jsonb,
               $5::text[], $6::text[], $7::text[], $8::jsonb, $9, false, now())`,
      [
        options.versionId,
        options.id,
        JSON.stringify(fixturePackage.manifest),
        JSON.stringify(fixturePackage.dataSchema),
        ['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te'],
        ['classic'],
        ['2d'],
        JSON.stringify({ guestJsGzipKb: 150, lcpMs: 2500 }),
        sha256Hex(canonicalJson(fixturePackage)),
      ],
    );
    await admin.query('update templates set current_version_id = $2 where id = $1', [
      options.id,
      options.versionId,
    ]);
  }
}

async function insertEntitlement(eventId: string): Promise<string> {
  const id = ids.uuidv7();
  await admin.query(
    `insert into entitlements
       (id, tenant_id, workspace_id, user_id, kind, template_id, purchased_template_version_id,
        event_id, source_order_item_id, status, starts_at, ends_at, created_at)
     values ($1, $2, $3, $4, 'TEMPLATE_LICENSE'::"EntitlementKind", $5, $6, $7, null,
             'ACTIVE'::"EntitlementStatus", now() - interval '1 hour', null, now())`,
    [id, PLATFORM_TENANT, workspaceId, ownerUserId, TEMPLATE_ID, TEMPLATE_VERSION_ID, eventId],
  );
  createdEntitlementIds.push(id);
  return id;
}

async function countRowsFor(eventId: string) {
  const r = await admin.query<{
    versions: number;
    outbox_published: number;
    outbox_unpublished: number;
  }>(
    `select
       (select count(*)::int from invitation_versions v
          join invitations i on i.id = v.invitation_id
         where i.event_id = $1) as versions,
       (select count(*)::int from outbox_events o
          join invitations i on i.id::text = o.aggregate_id
         where i.event_id = $1 and o.event_type = 'invitation.version_published') as outbox_published,
       (select count(*)::int from outbox_events o
          join invitations i on i.id::text = o.aggregate_id
         where i.event_id = $1 and o.event_type = 'invitation.unpublished') as outbox_unpublished`,
    [eventId],
  );
  return r.rows[0] ?? { versions: 0, outbox_published: 0, outbox_unpublished: 0 };
}

async function outboxForInvitation(invitationId: string) {
  const result = await admin.query<{
    id: string;
    tenant_id: string;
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
    [invitationId],
  );
  return result.rows;
}

async function draftRow() {
  const r = await admin.query<{
    id: string;
    content: Record<string, unknown>;
    lock_version: number;
    base_version_id: string | null;
    template_version_id: string;
  }>(
    `select id, content, lock_version, base_version_id, template_version_id
       from invitation_drafts where invitation_id = $1`,
    [mainInvitationId],
  );
  return r.rows[0];
}

beforeAll(async () => {
  admin = new Pool({ connectionString: ADMIN_DATABASE_URL, max: 6 });
  await admin.query('select 1');
  authPool = new Pool({ connectionString: APP_DATABASE_URL, max: 4 });
  appPool = new Pool({ connectionString: APP_DATABASE_URL, max: 6 });
  db = fromPgPool(appPool);
  redis = new Redis(VALKEY_URL, { maxRetriesPerRequest: 1 });

  const migrated = await admin.query<{ present: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM _prisma_migrations
        WHERE migration_name = '20261216120000_invitation_studio_grants' AND finished_at IS NOT NULL
     ) AS present`,
  );
  if (migrated.rows[0]?.present !== true) {
    throw new Error(
      `Database ${ADMIN_DATABASE_URL} is missing migration 007 (invitation_studio_grants). ` +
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
  customizationRepository = createCustomizationRepository(db, { clock, ids });
  eventsRepository = createEventRepository(db, {
    clock,
    ids,
    bindInvitation: (tx, input) => customizationRepository.bindInvitationForEvent(tx, input),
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
    [PLATFORM_TENANT, `P6-04 owner ${RUN}`, ownerUserId],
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
    [PLATFORM_TENANT, `P6-04 other ${RUN}`, otherHostUserId],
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
  const ws3 = await admin.query<{ id: string }>(
    `insert into workspaces (id, tenant_id, kind, name, owner_user_id, created_at, updated_at)
     values (gen_random_uuid(), $1, 'PERSONAL', $2, $3, now(), now()) returning id`,
    [AGENCY_TENANT, `P6-04 agency ${RUN}`, otherTenantUserId],
  );
  otherTenantWorkspaceId = ws3.rows[0]?.id ?? '';
  await admin.query(
    `insert into memberships (id, tenant_id, workspace_id, user_id, role, permissions, created_at)
     values (gen_random_uuid(), $1, $2, $3, 'OWNER', '{}', now())`,
    [AGENCY_TENANT, otherTenantWorkspaceId, otherTenantUserId],
  );

  // Test-only fixture template (P6-03 fixture-web2d; never a product template).
  await insertFixtureTemplate({
    id: TEMPLATE_ID,
    versionId: TEMPLATE_VERSION_ID,
    status: 'PUBLISHED',
    createdBy: ownerUserId,
  });
  await insertFixtureTemplate({
    id: TEMPLATE_UNPUBLISHED_ID,
    versionId: null,
    status: 'DRAFT',
    createdBy: ownerUserId,
  });

  expect([ownerUserId, otherHostUserId, workspaceId, otherWorkspaceId]).not.toContain('');
});

afterAll(async () => {
  try {
    const allEventIds = [
      ...createdEventIds,
      evMain,
      evNoTemplate,
      evOtherHost,
      evOtherTenant,
      evBad,
      evArchived,
    ].filter((value) => value !== '');
    const uniqueEvents = [...new Set(allEventIds)];

    const invitationIds = await admin?.query<{ id: string }>(
      'select id from invitations where event_id = any($1::uuid[])',
      [uniqueEvents],
    );
    const allInvitationIds = [
      ...new Set([...createdInvitationIds, ...(invitationIds?.rows.map((r) => r.id) ?? [])]),
    ];

    await admin?.query('delete from outbox_events where aggregate_id = any($1::text[])', [
      [...uniqueEvents, ...allInvitationIds],
    ]);
    await admin?.query('delete from idempotency_keys where scope = $1', [
      'job:invitations.invitations.publish-fanout',
    ]);
    for (const userId of createdWorkflowUserIds) {
      if (userId === '') continue;
      await admin?.query(
        `delete from idempotency_keys
          where scope in ($1, $2, $3)`,
        [
          `events.create:user:${userId}`,
          `invitation.publish:user:${userId}`,
          `invitation.restore:user:${userId}`,
        ],
      );
    }

    if (allInvitationIds.length > 0) {
      // invitations.published_version_id references invitation_versions (RESTRICT) — clear
      // it before deleting the snapshots.
      await admin?.query(
        'update invitations set published_version_id = null where id = any($1::uuid[])',
        [allInvitationIds],
      );
      await admin?.query(
        'update invitations set entitlement_id = null where id = any($1::uuid[])',
        [allInvitationIds],
      );
      await admin?.query('delete from invitation_versions where invitation_id = any($1::uuid[])', [
        allInvitationIds,
      ]);
      await admin?.query('delete from invitation_drafts where invitation_id = any($1::uuid[])', [
        allInvitationIds,
      ]);
      await admin?.query('delete from invitations where id = any($1::uuid[])', [allInvitationIds]);
    }
    if (uniqueEvents.length > 0) {
      await admin?.query('delete from entitlements where event_id = any($1::uuid[])', [
        uniqueEvents,
      ]);
      await admin?.query('delete from events where id = any($1::uuid[])', [uniqueEvents]);
    }
    if (createdEntitlementIds.length > 0) {
      await admin?.query('delete from entitlements where id = any($1::uuid[])', [
        createdEntitlementIds,
      ]);
    }
    // Any entitlement still pointing at the fixture template versions (e.g. left by an
    // aborted earlier run of this file) must go before the versions can be deleted.
    await admin?.query('delete from entitlements where template_id = any($1::uuid[])', [
      [TEMPLATE_ID, TEMPLATE_UNPUBLISHED_ID],
    ]);
    await admin?.query(
      'update templates set current_version_id = null where id = any($1::uuid[])',
      [[TEMPLATE_ID, TEMPLATE_UNPUBLISHED_ID]],
    );
    await admin?.query('delete from template_versions where template_id = any($1::uuid[])', [
      [TEMPLATE_ID, TEMPLATE_UNPUBLISHED_ID],
    ]);
    await admin?.query('delete from templates where id = any($1::uuid[])', [
      [TEMPLATE_ID, TEMPLATE_UNPUBLISHED_ID],
    ]);

    // The allow-list row is a fixture this test inserts (the seed ships no such setting);
    // removing it restores the seeded state.
    await admin?.query('delete from platform_settings where key = $1', [ALLOWLIST_KEY]);

    const workspaces = [workspaceId, otherWorkspaceId, otherTenantWorkspaceId].filter(
      (value) => value !== '',
    );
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

describe('P6-04 studio backend on the real stack (PostgreSQL 17.12 + Valkey)', () => {
  it('runs on PostgreSQL 17.12, reaches Valkey, and migration 007 is applied', async () => {
    const version = await admin.query<{ version: string; db: string }>(
      "select current_setting('server_version') as version, current_database() as db",
    );
    console.log(`stack: PostgreSQL ${version.rows[0]?.version} db=${version.rows[0]?.db}`);
    expect(version.rows[0]?.version).toMatch(/^17\.12/);
    expect(await redis.ping()).toBe('PONG');
    const table = await admin.query<{ present: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM _prisma_migrations
        WHERE migration_name = '20261216120000_invitation_studio_grants' AND finished_at IS NOT NULL) AS present`,
    );
    expect(table.rows[0]?.present).toBe(true);
  });

  it('POST /v1/events with templateId binds the invitation + empty draft (`"rev-0"`); without it the draft is 404; a bad templateId is 400', async () => {
    // 1. With templateId: event + invitation + empty draft in one transaction.
    const created = await request('POST', '/v1/events', {
      headers: { cookie: ownerCookie, 'idempotency-key': `p604-create-main-${RUN}` },
      body: {
        type: 'wedding',
        title: 'Fixture Wedding Celebration (test only)',
        slug: `p604-main-${RUN}`,
        startsAt: { local: '2026-12-18T19:30', timeZone: 'Asia/Kolkata' },
        templateId: TEMPLATE_ID,
        childEvent: false,
      },
    });
    expect(created.status).toBe(201);
    const ev = eventSchema.parse(await created.json());
    evMain = ev.eventId;
    createdEventIds.push(evMain);
    createdEventSlugs.push(`p604-main-${RUN}`);

    const invRow = await admin.query<{ id: string; template_id: string }>(
      'select id, template_id from invitations where event_id = $1',
      [evMain],
    );
    expect(invRow.rows).toHaveLength(1);
    expect(invRow.rows[0]?.template_id).toBe(TEMPLATE_ID);
    mainInvitationId = invRow.rows[0]?.id ?? '';
    createdInvitationIds.push(mainInvitationId);
    const dRow = await draftRow();
    expect(dRow?.content).toEqual({});
    expect(dRow?.lock_version).toBe(0);
    expect(dRow?.template_version_id).toBe(TEMPLATE_VERSION_ID);
    expect(dRow?.base_version_id).toBeNull();
    draftRowId = dRow?.id ?? '';

    // 2. GET draft: `"rev-0"`, empty content, the template's default variation, assets[].
    const getDraft = await request('GET', `/v1/events/${evMain}/invitation/draft`, {
      headers: { cookie: ownerCookie, 'x-request-id': REQUEST_ID },
    });
    expect(getDraft.status).toBe(200);
    expect(getDraft.headers.get('etag')).toBe('"rev-0"');
    expect(getDraft.headers.get('x-request-id')).toBe(REQUEST_ID);
    const draft = invitationDraftSchema.parse(await getDraft.json());
    expect(draft).toMatchObject({
      invitationId: mainInvitationId,
      draftVersion: 0,
      templateVersionId: TEMPLATE_VERSION_ID,
      variation: 'maroon',
      content: {},
      etag: '"rev-0"',
    });
    expect(draft.assets.map((a) => a.assetId).sort()).toEqual(
      [
        'fixture-gallery-1',
        'fixture-gallery-2',
        'fixture-haldi-image',
        'fixture-reception-image',
        'fixture-sangeet-image',
        'fixture-wedding-image',
      ].sort(),
    );
    mainRev = 0;
    mainEtag = '"rev-0"';

    // 3. Without templateId: the event exists, the invitation does not → 404.
    const noTpl = await request('POST', '/v1/events', {
      headers: { cookie: ownerCookie, 'idempotency-key': `p604-create-notpl-${RUN}` },
      body: {
        type: 'wedding',
        title: 'No template event (test only)',
        slug: `p604-notpl-${RUN}`,
        startsAt: { local: '2026-12-18T19:30', timeZone: 'Asia/Kolkata' },
        childEvent: false,
      },
    });
    expect(noTpl.status).toBe(201);
    evNoTemplate = eventSchema.parse(await noTpl.json()).eventId;
    createdEventIds.push(evNoTemplate);
    createdEventSlugs.push(`p604-notpl-${RUN}`);
    const noTplDraft = await request('GET', `/v1/events/${evNoTemplate}/invitation/draft`, {
      headers: { cookie: ownerCookie },
    });
    expect(noTplDraft.status).toBe(404);
    expect((await errorOf(noTplDraft)).code).toBe('NOT_FOUND');

    // 4. Unpublished template and unknown template id → 400 VALIDATION_FAILED, field templateId.
    for (const templateId of [TEMPLATE_UNPUBLISHED_ID, '01900000-0000-7000-8000-0000000007ff']) {
      const bad = await request('POST', '/v1/events', {
        headers: {
          cookie: ownerCookie,
          'idempotency-key': `p604-create-badtpl-${RUN}-${templateId.slice(-4)}`,
        },
        body: {
          type: 'wedding',
          title: 'Bad template event (test only)',
          slug: `p604-badtpl-${templateId.slice(-4)}-${RUN}`,
          startsAt: { local: '2026-12-18T19:30', timeZone: 'Asia/Kolkata' },
          templateId,
          childEvent: false,
        },
      });
      expect(bad.status, templateId).toBe(400);
      const err = await errorOf(bad);
      expect(err.code).toBe('VALIDATION_FAILED');
      expect(JSON.stringify(err.details)).toContain('templateId');
    }
    const noBadEvent = await admin.query<{ n: number }>(
      'select count(*)::int as n from events where slug like $1',
      [`p604-badtpl-%${RUN}`],
    );
    expect(noBadEvent.rows[0]?.n).toBe(0);
  });

  it('PUT draft: fixture data_schema 400 (REQUIRED_SLOT, SLOT_TOO_LONG), stale If-Match 412, LINK_NOT_ALLOWED 422 fail-closed before the allow-list exists', async () => {
    // 1. Missing venue → the fixture data_schema requires venue.name / venue.address.
    const noVenue = { ...fixtureContent } as Record<string, unknown>;
    delete noVenue['venue'];
    const r1 = await request('PUT', `/v1/events/${evMain}/invitation/draft`, {
      headers: { cookie: ownerCookie, 'if-match': mainEtag },
      body: noVenue,
    });
    expect(r1.status).toBe(400);
    const e1 = await errorOf(r1);
    expect(e1.code).toBe('VALIDATION_FAILED');
    expect(JSON.stringify(e1.details)).toContain('venue.name');
    expect(JSON.stringify(e1.details)).toContain('REQUIRED_SLOT');

    // 2. A 101-char title is valid for the canonical host-content schema (max 120) but
    //    exceeds this template's data_schema slot limit (maxLength 100) → SLOT_TOO_LONG.
    const longTitle = {
      ...fixtureContent,
      event: {
        ...(fixtureContent['event'] as Record<string, unknown>),
        title: 'T'.repeat(101),
      },
    };
    const r2 = await request('PUT', `/v1/events/${evMain}/invitation/draft`, {
      headers: { cookie: ownerCookie, 'if-match': mainEtag },
      body: longTitle,
    });
    expect(r2.status).toBe(400);
    const e2 = await errorOf(r2);
    expect(e2.code).toBe('VALIDATION_FAILED');
    expect(JSON.stringify(e2.details)).toContain('SLOT_TOO_LONG');
    expect(JSON.stringify(e2.details)).toContain('event.title');

    // 3. Stale If-Match → 412 VERSION_MISMATCH with details.currentVersion.
    const stale = await request('PUT', `/v1/events/${evMain}/invitation/draft`, {
      headers: { cookie: ownerCookie, 'if-match': '"rev-9"' },
      body: fixtureContent,
    });
    expect(stale.status).toBe(412);
    const eStale = await errorOf(stale);
    expect(eStale.code).toBe('VERSION_MISMATCH');
    expect(eStale.details).toEqual({ currentVersion: '"rev-0"' });

    // 4. The fixture content carries https://maps.example.com/... links. With no
    //    `trust_safety.external_link_allowlist` setting the allow-list is empty → fail closed.
    const absentSetting = await admin.query('select 1 from platform_settings where key = $1', [
      ALLOWLIST_KEY,
    ]);
    expect(absentSetting.rows).toHaveLength(0);
    const blocked = await request('PUT', `/v1/events/${evMain}/invitation/draft`, {
      headers: { cookie: ownerCookie, 'if-match': mainEtag },
      body: fixtureContent,
    });
    expect(blocked.status).toBe(422);
    const eBlocked = await errorOf(blocked);
    expect(eBlocked.code).toBe('LINK_NOT_ALLOWED');
    expect(eBlocked.details).toEqual({
      links: expect.arrayContaining([
        { url: 'https://maps.example.com/fixture-banquet', host: 'maps.example.com' },
        { url: 'https://maps.example.com/fixture-garden-hall', host: 'maps.example.com' },
      ]),
    });

    // 5. A link outside the allow-list rejects the whole save and names the blocked link.
    await admin.query(
      `insert into platform_settings
         (id, key, owner_module, value_type, value, default_value, requires_approval,
          apply_delay_hours, version, description, created_at, updated_at)
       values ($1, $2, 'trust-safety', 'JSON'::"SettingValueType", $3::jsonb, $3::jsonb, true, 0, 1,
               'P6-04 integration fixture: approved external link domains', now(), now())`,
      [ALLOWLIST_SETTING_ID, ALLOWLIST_KEY, JSON.stringify(['maps.example.com'])],
    );
    const evil = {
      ...fixtureContent,
      venue: {
        ...(fixtureContent['venue'] as Record<string, unknown>),
        mapsUrl: 'https://evil.example.org/phish',
      },
    };
    const rEvil = await request('PUT', `/v1/events/${evMain}/invitation/draft`, {
      headers: { cookie: ownerCookie, 'if-match': mainEtag },
      body: evil,
    });
    expect(rEvil.status).toBe(422);
    const eEvil = await errorOf(rEvil);
    expect(eEvil.code).toBe('LINK_NOT_ALLOWED');
    expect(eEvil.details).toEqual({
      links: [{ url: 'https://evil.example.org/phish', host: 'evil.example.org' }],
    });

    // Nothing was saved by any rejected attempt: the draft is still empty at rev 0.
    const stored = await draftRow();
    expect(stored?.content).toEqual({});
    expect(stored?.lock_version).toBe(0);
  });

  it('PUT draft: full save (`"rev-1"`), patch save (`"rev-2"`), unknown patch key 400; stored content is the validated host content', async () => {
    // Full draft save (fixture content; links now on the allow-list).
    const full = await request('PUT', `/v1/events/${evMain}/invitation/draft`, {
      headers: { cookie: ownerCookie, 'if-match': mainEtag },
      body: fixtureContent,
    });
    expect(full.status).toBe(200);
    expect(full.headers.get('etag')).toBe('"rev-1"');
    const saved1 = invitationDraftSchema.parse(await full.json());
    expect(saved1).toMatchObject({ draftVersion: 1, variation: 'maroon', etag: '"rev-1"' });
    expect(saved1.content).toEqual(fixtureContent);
    mainRev = 1;
    mainEtag = '"rev-1"';
    mainContent = saved1.content;

    // Patch save: the engine's host-content patch merges into the current content.
    const patch = await request('PUT', `/v1/events/${evMain}/invitation/draft`, {
      headers: { cookie: ownerCookie, 'if-match': mainEtag },
      body: { event: { title: 'Fixture Wedding Celebration (test only) — edited' } },
    });
    expect(patch.status).toBe(200);
    expect(patch.headers.get('etag')).toBe('"rev-2"');
    const saved2 = invitationDraftSchema.parse(await patch.json());
    expect(saved2.draftVersion).toBe(2);
    expect((saved2.content['event'] as Record<string, unknown>)['title']).toBe(
      'Fixture Wedding Celebration (test only) — edited',
    );
    // Untouched fields survive the patch merge.
    expect(saved2.content['couple']).toEqual(fixtureContent['couple']);
    expect(saved2.content['functions']).toEqual(fixtureContent['functions']);
    mainRev = 2;
    mainEtag = '"rev-2"';
    mainContent = saved2.content;

    // Unknown keys are rejected (hostContentPatchSchema strict) and the draft is untouched.
    const bogus = await request('PUT', `/v1/events/${evMain}/invitation/draft`, {
      headers: { cookie: ownerCookie, 'if-match': mainEtag },
      body: { bogusField: true },
    });
    expect(bogus.status).toBe(400);
    expect((await errorOf(bogus)).code).toBe('VALIDATION_FAILED');
    const stored = await draftRow();
    expect(stored?.lock_version).toBe(2);
    expect(stored?.content).toEqual(mainContent);

    // A missing If-Match header is 400 (required header).
    const noIfMatch = await request('PUT', `/v1/events/${evMain}/invitation/draft`, {
      headers: { cookie: ownerCookie },
      body: { event: { title: 'No header' } },
    });
    expect(noIfMatch.status).toBe(400);
    expect((await errorOf(noIfMatch)).code).toBe('VALIDATION_FAILED');
  });

  it('two concurrent writers with the same If-Match: exactly one 200 and one 412 per round (5 rounds), stored row = winner', async () => {
    for (let round = 1; round <= 5; round += 1) {
      const ifMatch = mainEtag;
      const titleA = `Writer A round ${round}`;
      const titleB = `Writer B round ${round}`;
      const [resA, resB] = await Promise.all([
        request('PUT', `/v1/events/${evMain}/invitation/draft`, {
          headers: { cookie: ownerCookie, 'if-match': ifMatch },
          body: { event: { title: titleA } },
        }),
        request('PUT', `/v1/events/${evMain}/invitation/draft`, {
          headers: { cookie: ownerCookie, 'if-match': ifMatch },
          body: { event: { title: titleB } },
        }),
      ]);
      const statuses = [resA.status, resB.status].sort((a, b) => a - b);
      expect(statuses, `round ${round} statuses`).toEqual([200, 412]);
      const winner = resA.status === 200 ? resA : resB;
      const loser = resA.status === 200 ? resB : resA;
      const winnerTitle = resA.status === 200 ? titleA : titleB;

      const winnerBody = invitationDraftSchema.parse(await winner.json());
      const loserErr = await errorOf(loser);
      expect(loserErr.code).toBe('VERSION_MISMATCH');
      expect(loserErr.details).toEqual({ currentVersion: winnerBody.etag });
      expect(winnerBody.draftVersion).toBe(mainRev + 1);

      const stored = await draftRow();
      expect(stored?.lock_version).toBe(mainRev + 1);
      expect((stored?.content['event'] as Record<string, unknown>)['title']).toBe(winnerTitle);

      mainRev = winnerBody.draftVersion;
      mainEtag = winnerBody.etag;
      mainContent = winnerBody.content;
    }
    expect(mainRev).toBe(7);
    expect(mainEtag).toBe('"rev-7"');
  });

  it('publish without entitlement → 403 ENTITLEMENT_REQUIRED and nothing written; with the fixture entitlement one transaction writes version + outbox + event PUBLISHED; replay returns the stored body; key reuse 409', async () => {
    publishKey1 = `p604-publish-1-${RUN}`;

    // 1. No TEMPLATE_LICENSE entitlement yet → 403, and the whole transaction rolled back.
    const denied = await request('POST', `/v1/events/${evMain}/invitation/publish`, {
      headers: { cookie: ownerCookie, 'idempotency-key': publishKey1 },
      body: {},
    });
    expect(denied.status).toBe(403);
    const deniedErr = await errorOf(denied);
    expect(deniedErr.code).toBe('ENTITLEMENT_REQUIRED');
    expect(deniedErr.details).toEqual({ kind: 'TEMPLATE_LICENSE' });
    expect(await countRowsFor(evMain)).toEqual({
      versions: 0,
      outbox_published: 0,
      outbox_unpublished: 0,
    });
    const evAfterDeny = await admin.query<{ status: string; lock_version: number }>(
      'select status, lock_version from events where id = $1',
      [evMain],
    );
    expect(evAfterDeny.rows[0]).toEqual({ status: 'DRAFT', lock_version: 0 });

    // 2. Fixture entitlement row (until P6-13 grants it on order.paid) — the same key is
    //    retried (FAILED idempotency row is taken over) and the publish succeeds.
    mainEntitlementId = await insertEntitlement(evMain);
    const published = await request('POST', `/v1/events/${evMain}/invitation/publish`, {
      headers: { cookie: ownerCookie, 'idempotency-key': publishKey1 },
      body: {},
    });
    expect(published.status).toBe(200);
    expect(published.headers.get('idempotent-replayed')).toBeNull();
    const body1 = publishInvitationResponseSchema.parse(await published.json());
    v1Id = body1.invitationVersionId;
    expect(body1.versionNo).toBe(1);
    expect(body1.diffSummary).toEqual({
      previousVersionId: null,
      changedPaths: [],
      linksWarning: false,
      acknowledgeLinksSent: false,
    });

    // Version row: immutable snapshot of the draft content, hash of canonical content.
    const versionRow = await admin.query<{
      id: string;
      version_no: number;
      template_version_id: string;
      content: Record<string, unknown>;
      content_hash: string;
      published_by: string;
      published_at: Date;
      restored_from_version_id: string | null;
    }>(
      `select id, version_no, template_version_id, content, content_hash, published_by,
              published_at, restored_from_version_id
         from invitation_versions where id = $1`,
      [v1Id],
    );
    expect(versionRow.rows[0]).toMatchObject({
      version_no: 1,
      template_version_id: TEMPLATE_VERSION_ID,
      content_hash: sha256Hex(canonicalJson(mainContent)),
      published_by: ownerUserId,
      restored_from_version_id: null,
    });
    expect(versionRow.rows[0]?.content).toEqual(mainContent);

    // Invitation state, draft base, event PUBLISHED — all in the same transaction.
    const invAfter = await admin.query<{
      published_version_id: string | null;
      entitlement_id: string | null;
      lock_version: number;
    }>('select published_version_id, entitlement_id, lock_version from invitations where id = $1', [
      mainInvitationId,
    ]);
    expect(invAfter.rows[0]).toEqual({
      published_version_id: v1Id,
      entitlement_id: mainEntitlementId,
      lock_version: 1,
    });
    const draftAfter = await draftRow();
    expect(draftAfter?.base_version_id).toBe(v1Id);
    expect(draftAfter?.lock_version).toBe(7);
    const evAfter = await admin.query<{ status: string; lock_version: number }>(
      'select status, lock_version from events where id = $1',
      [evMain],
    );
    expect(evAfter.rows[0]).toEqual({ status: 'PUBLISHED', lock_version: 1 });

    // Outbox row `invitation.version_published` with the contract payload (risk-signal names
    // + the allow-listed external links).
    const outbox = await outboxForInvitation(mainInvitationId);
    expect(outbox.filter((row) => row.event_type === 'invitation.version_published')).toHaveLength(
      1,
    );
    const versionOutbox = outbox.find((row) => row.event_type === 'invitation.version_published');
    expect(versionOutbox).toMatchObject({
      tenant_id: PLATFORM_TENANT,
      aggregate_type: 'invitation',
      aggregate_id: mainInvitationId,
      event_version: 1,
      published_at: null,
    });
    const payload = invitationVersionPublishedPayloadSchema.parse(versionOutbox?.payload);
    expect(payload).toEqual({
      invitationVersionId: v1Id,
      invitationId: mainInvitationId,
      eventId: evMain,
      versionNo: 1,
      contentHash: sha256Hex(canonicalJson(mainContent)),
      eventTitle: (mainContent['event'] as Record<string, unknown>)['title'],
      couple: { bride: 'Meera Kapoor', groom: 'Aarav Sethi' },
      externalLinks: [
        'https://maps.example.com/fixture-banquet',
        'https://maps.example.com/fixture-garden-hall',
      ],
    });

    // 3. Replay: the stored body is returned, nothing new is written.
    const replay = await request('POST', `/v1/events/${evMain}/invitation/publish`, {
      headers: { cookie: ownerCookie, 'idempotency-key': publishKey1 },
      body: {},
    });
    expect(replay.status).toBe(200);
    expect(replay.headers.get('idempotent-replayed')).toBe('true');
    expect(publishInvitationResponseSchema.parse(await replay.json())).toEqual(body1);
    expect((await countRowsFor(evMain)).versions).toBe(1);
    expect(
      (await outboxForInvitation(mainInvitationId)).filter(
        (row) => row.event_type === 'invitation.version_published',
      ),
    ).toHaveLength(1);

    // 4. Same key, different body → 409 IDEMPOTENCY_KEY_REUSED.
    const reused = await request('POST', `/v1/events/${evMain}/invitation/publish`, {
      headers: { cookie: ownerCookie, 'idempotency-key': publishKey1 },
      body: { acknowledgeLinksSent: true },
    });
    expect(reused.status).toBe(409);
    expect((await errorOf(reused)).code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('republish v2 (diffSummary); restore v1 creates a new draft; restore replay; publish v3 carries restored_from_version_id; revisions list', async () => {
    // Edit the draft after v1 → rev 8, then republish as v2.
    const edit = await request('PUT', `/v1/events/${evMain}/invitation/draft`, {
      headers: { cookie: ownerCookie, 'if-match': mainEtag },
      body: { event: { title: 'Draft edit after publish' } },
    });
    expect(edit.status).toBe(200);
    const edited = invitationDraftSchema.parse(await edit.json());
    expect(edited.draftVersion).toBe(8);
    mainRev = 8;
    mainEtag = edited.etag;
    mainContent = edited.content;

    publishKey2 = `p604-publish-2-${RUN}`;
    const pub2 = await request('POST', `/v1/events/${evMain}/invitation/publish`, {
      headers: { cookie: ownerCookie, 'idempotency-key': publishKey2 },
      body: { acknowledgeLinksSent: true },
    });
    expect(pub2.status).toBe(200);
    const body2 = publishInvitationResponseSchema.parse(await pub2.json());
    v2Id = body2.invitationVersionId;
    expect(body2.versionNo).toBe(2);
    expect(body2.diffSummary).toEqual({
      previousVersionId: v1Id,
      changedPaths: ['event.title'],
      linksWarning: true,
      acknowledgeLinksSent: true,
    });
    // Republish keeps the event PUBLISHED and does not re-run the DRAFT → PUBLISHED edge.
    const evAfter = await admin.query<{ status: string; lock_version: number }>(
      'select status, lock_version from events where id = $1',
      [evMain],
    );
    expect(evAfter.rows[0]).toEqual({ status: 'PUBLISHED', lock_version: 1 });
    const invAfter = await admin.query<{ published_version_id: string; lock_version: number }>(
      'select published_version_id, lock_version from invitations where id = $1',
      [mainInvitationId],
    );
    expect(invAfter.rows[0]).toEqual({ published_version_id: v2Id, lock_version: 2 });

    // Restore v1 → the draft becomes v1's content as a NEW draft revision (rev 9), base v1.
    const restoreKey = `p604-restore-1-${RUN}`;
    const restore = await request(
      'POST',
      `/v1/events/${evMain}/invitation/revisions/${v1Id}/restore`,
      { headers: { cookie: ownerCookie, 'idempotency-key': restoreKey } },
    );
    expect(restore.status).toBe(200);
    expect(restore.headers.get('etag')).toBe('"rev-9"');
    expect(restore.headers.get('idempotent-replayed')).toBeNull();
    const restored = invitationDraftSchema.parse(await restore.json());
    expect(restored.draftVersion).toBe(9);
    expect(restored.etag).toBe('"rev-9"');
    expect(restored.content).toEqual(
      // v1's content: the title is the concurrency winner's, not the post-publish edit.
      expect.objectContaining({
        event: expect.objectContaining({
          title: expect.stringMatching(/^Writer [AB] round 5$/),
        }),
      }),
    );
    const v1Row = await admin.query<{ content: Record<string, unknown> }>(
      'select content from invitation_versions where id = $1',
      [v1Id],
    );
    expect(restored.content).toEqual(v1Row.rows[0]?.content);
    const draftAfterRestore = await draftRow();
    expect(draftAfterRestore?.lock_version).toBe(9);
    expect(draftAfterRestore?.base_version_id).toBe(v1Id);
    // The published snapshots are untouched by the restore.
    const v2Row = await admin.query<{ content: Record<string, unknown> }>(
      'select content from invitation_versions where id = $1',
      [v2Id],
    );
    expect((v2Row.rows[0]?.content['event'] as Record<string, unknown>)['title']).toBe(
      'Draft edit after publish',
    );
    mainRev = 9;
    mainEtag = '"rev-9"';
    mainContent = restored.content;

    // Restore replay: same key, same revision → stored body, no second draft bump.
    const restoreReplay = await request(
      'POST',
      `/v1/events/${evMain}/invitation/revisions/${v1Id}/restore`,
      { headers: { cookie: ownerCookie, 'idempotency-key': restoreKey } },
    );
    expect(restoreReplay.status).toBe(200);
    expect(restoreReplay.headers.get('idempotent-replayed')).toBe('true');
    expect(invitationDraftSchema.parse(await restoreReplay.json())).toEqual(restored);
    expect((await draftRow())?.lock_version).toBe(9);

    // Same key, a different revision → 409 IDEMPOTENCY_KEY_REUSED.
    const restoreReuse = await request(
      'POST',
      `/v1/events/${evMain}/invitation/revisions/${v2Id}/restore`,
      { headers: { cookie: ownerCookie, 'idempotency-key': restoreKey } },
    );
    expect(restoreReuse.status).toBe(409);
    expect((await errorOf(restoreReuse)).code).toBe('IDEMPOTENCY_KEY_REUSED');

    // Unknown revision → 404; restoring the current draft revision answers it unchanged.
    const unknownRestore = await request(
      'POST',
      `/v1/events/${evMain}/invitation/revisions/01900000-0000-7000-8000-0000000008ff/restore`,
      { headers: { cookie: ownerCookie, 'idempotency-key': `p604-restore-404-${RUN}` } },
    );
    expect(unknownRestore.status).toBe(404);
    expect((await errorOf(unknownRestore)).code).toBe('NOT_FOUND');
    const currentDraftRestore = await request(
      'POST',
      `/v1/events/${evMain}/invitation/revisions/${draftRowId}/restore`,
      { headers: { cookie: ownerCookie, 'idempotency-key': `p604-restore-draft-${RUN}` } },
    );
    expect(currentDraftRestore.status).toBe(200);
    expect(invitationDraftSchema.parse(await currentDraftRestore.json()).draftVersion).toBe(9);

    // Revisions list: v2, v1 and the current DRAFT; newest first; cursor paging works.
    const listRes = await request('GET', `/v1/events/${evMain}/invitation/revisions?limit=50`, {
      headers: { cookie: ownerCookie },
    });
    expect(listRes.status).toBe(200);
    const list = invitationRevisionListResponseSchema.parse(await listRes.json());
    const publishedRev = list.data.filter((r) => r.kind === 'PUBLISHED');
    expect(publishedRev.map((r) => r.versionNo).sort()).toEqual([1, 2]);
    const draftRev = list.data.find((r) => r.kind === 'DRAFT');
    expect(draftRev).toMatchObject({ revisionId: draftRowId, draftVersion: 9 });
    const times = list.data.map((r) => Date.parse(r.createdAt));
    expect([...times].sort((a, b) => b - a)).toEqual(times);

    const page1 = await request('GET', `/v1/events/${evMain}/invitation/revisions?limit=2`, {
      headers: { cookie: ownerCookie },
    });
    const page1Body = invitationRevisionListResponseSchema.parse(await page1.json());
    expect(page1Body.data).toHaveLength(2);
    expect(page1Body.page.hasMore).toBe(true);
    expect(page1Body.page.nextCursor).toBeTruthy();
    const page2 = await request(
      'GET',
      `/v1/events/${evMain}/invitation/revisions?limit=2&cursor=${encodeURIComponent(page1Body.page.nextCursor ?? '')}`,
      { headers: { cookie: ownerCookie } },
    );
    const page2Body = invitationRevisionListResponseSchema.parse(await page2.json());
    const seen: InvitationRevision[] = [...page1Body.data, ...page2Body.data];
    expect(new Set(seen.map((r) => r.revisionId)).size).toBe(seen.length);
    expect(seen.some((r) => r.revisionId === draftRowId)).toBe(true);

    // Publish v3 from the restored draft: restored_from_version_id = v1 (base ≠ previous v2).
    publishKey3 = `p604-publish-3-${RUN}`;
    const pub3 = await request('POST', `/v1/events/${evMain}/invitation/publish`, {
      headers: { cookie: ownerCookie, 'idempotency-key': publishKey3 },
      body: {},
    });
    expect(pub3.status).toBe(200);
    const body3 = publishInvitationResponseSchema.parse(await pub3.json());
    v3Id = body3.invitationVersionId;
    expect(body3.versionNo).toBe(3);
    expect(body3.diffSummary.previousVersionId).toBe(v2Id);
    expect(body3.diffSummary.changedPaths).toEqual(['event.title']);
    const v3Row = await admin.query<{ restored_from_version_id: string | null }>(
      'select restored_from_version_id from invitation_versions where id = $1',
      [v3Id],
    );
    expect(v3Row.rows[0]?.restored_from_version_id).toBe(v1Id);
  });

  it('unpublish: clears published_version_id, bumps lock_version once, one invitation.unpublished row; a second call is a no-op', async () => {
    const first = await request('POST', `/v1/events/${evMain}/invitation/unpublish`, {
      headers: { cookie: ownerCookie },
    });
    expect(first.status).toBe(200);
    const state1 = invitationStateSchema.parse(await first.json());
    expect(state1).toEqual({
      invitationId: mainInvitationId,
      eventId: evMain,
      templateId: TEMPLATE_ID,
      publishedVersionId: null,
      publishedVersionNo: null,
      draftVersion: 9,
      lockVersion: 4,
    });
    const invRow = await admin.query<{
      published_version_id: string | null;
      lock_version: number;
    }>('select published_version_id, lock_version from invitations where id = $1', [
      mainInvitationId,
    ]);
    expect(invRow.rows[0]).toEqual({ published_version_id: null, lock_version: 4 });
    const outbox = await outboxForInvitation(mainInvitationId);
    const unpublishedRows = outbox.filter((row) => row.event_type === 'invitation.unpublished');
    expect(unpublishedRows).toHaveLength(1);
    expect(unpublishedRows[0]).toMatchObject({
      tenant_id: PLATFORM_TENANT,
      aggregate_type: 'invitation',
      aggregate_id: mainInvitationId,
      event_version: 1,
      published_at: null,
    });
    // The event stays PUBLISHED — unpublish is an invitation state, not an event end.
    const evStatus = await admin.query<{ status: string }>(
      'select status from events where id = $1',
      [evMain],
    );
    expect(evStatus.rows[0]?.status).toBe('PUBLISHED');

    // Second call: same state, no second outbox row, no lock bump.
    const second = await request('POST', `/v1/events/${evMain}/invitation/unpublish`, {
      headers: { cookie: ownerCookie },
    });
    expect(second.status).toBe(200);
    expect(invitationStateSchema.parse(await second.json())).toEqual(state1);
    expect(
      (await outboxForInvitation(mainInvitationId)).filter(
        (row) => row.event_type === 'invitation.unpublished',
      ),
    ).toHaveLength(1);
    // Published versions remain in the history after unpublish.
    const revs = invitationRevisionListResponseSchema.parse(
      await (
        await request('GET', `/v1/events/${evMain}/invitation/revisions`, {
          headers: { cookie: ownerCookie },
        })
      ).json(),
    );
    expect(
      revs.data
        .filter((r) => r.kind === 'PUBLISHED')
        .map((r) => r.versionNo)
        .sort(),
    ).toEqual([1, 2, 3]);
  });

  it('publish validation: a stored draft that fails data_schema → 422 PUBLISH_VALIDATION_FAILED, nothing written; ARCHIVED event → 409 STATE_TRANSITION_INVALID', async () => {
    // 1. Second event, valid draft via the API, entitlement, then a draft corrupted directly
    //    in the database (as if the pinned template's data_schema had tightened).
    const created = await request('POST', '/v1/events', {
      headers: { cookie: ownerCookie, 'idempotency-key': `p604-create-bad-${RUN}` },
      body: {
        type: 'wedding',
        title: 'Bad draft event (test only)',
        slug: `p604-bad-${RUN}`,
        startsAt: { local: '2026-12-20T10:00', timeZone: 'Asia/Kolkata' },
        templateId: TEMPLATE_ID,
        childEvent: false,
      },
    });
    expect(created.status).toBe(201);
    evBad = eventSchema.parse(await created.json()).eventId;
    createdEventIds.push(evBad);
    createdEventSlugs.push(`p604-bad-${RUN}`);
    const badInv = await admin.query<{ id: string }>(
      'select id from invitations where event_id = $1',
      [evBad],
    );
    const badInvitationId = badInv.rows[0]?.id ?? '';
    createdInvitationIds.push(badInvitationId);

    const saveBad = await request('PUT', `/v1/events/${evBad}/invitation/draft`, {
      headers: { cookie: ownerCookie, 'if-match': '"rev-0"' },
      body: fixtureContent,
    });
    expect(saveBad.status).toBe(200);
    await insertEntitlement(evBad);

    const broken = { ...fixtureContent } as Record<string, unknown>;
    delete broken['venue'];
    await admin.query(
      'update invitation_drafts set content = $2::jsonb, lock_version = lock_version + 1 where invitation_id = $1',
      [badInvitationId, JSON.stringify(broken)],
    );
    const invalid = await request('POST', `/v1/events/${evBad}/invitation/publish`, {
      headers: { cookie: ownerCookie, 'idempotency-key': `p604-publish-bad-${RUN}` },
      body: {},
    });
    expect(invalid.status).toBe(422);
    const invalidErr = await errorOf(invalid);
    expect(invalidErr.code).toBe('PUBLISH_VALIDATION_FAILED');
    expect(JSON.stringify(invalidErr.details)).toContain('venue.name');
    expect(JSON.stringify(invalidErr.details)).toContain('REQUIRED_SLOT');
    const badState = await admin.query<{ status: string }>(
      'select status from events where id = $1',
      [evBad],
    );
    expect(badState.rows[0]?.status).toBe('DRAFT');
    expect(await countRowsFor(evBad)).toEqual({
      versions: 0,
      outbox_published: 0,
      outbox_unpublished: 0,
    });

    // Restore the draft to valid content → publish succeeds (the failed key could be reused,
    // a fresh key is used here for clarity).
    const fixed = await request('PUT', `/v1/events/${evBad}/invitation/draft`, {
      headers: { cookie: ownerCookie, 'if-match': '"rev-2"' },
      body: fixtureContent,
    });
    expect(fixed.status).toBe(200);
    const ok = await request('POST', `/v1/events/${evBad}/invitation/publish`, {
      headers: { cookie: ownerCookie, 'idempotency-key': `p604-publish-bad-fixed-${RUN}` },
      body: {},
    });
    expect(ok.status).toBe(200);
    expect(publishInvitationResponseSchema.parse(await ok.json()).versionNo).toBe(1);

    // 2. An ARCHIVED event cannot publish: 409 STATE_TRANSITION_INVALID, nothing written.
    const archCreated = await request('POST', '/v1/events', {
      headers: { cookie: ownerCookie, 'idempotency-key': `p604-create-arch-${RUN}` },
      body: {
        type: 'wedding',
        title: 'Archived event (test only)',
        slug: `p604-arch-${RUN}`,
        startsAt: { local: '2026-12-20T10:00', timeZone: 'Asia/Kolkata' },
        templateId: TEMPLATE_ID,
        childEvent: false,
      },
    });
    expect(archCreated.status).toBe(201);
    evArchived = eventSchema.parse(await archCreated.json()).eventId;
    createdEventIds.push(evArchived);
    createdEventSlugs.push(`p604-arch-${RUN}`);
    const archInv = await admin.query<{ id: string }>(
      'select id from invitations where event_id = $1',
      [evArchived],
    );
    createdInvitationIds.push(archInv.rows[0]?.id ?? '');
    const archSave = await request('PUT', `/v1/events/${evArchived}/invitation/draft`, {
      headers: { cookie: ownerCookie, 'if-match': '"rev-0"' },
      body: fixtureContent,
    });
    expect(archSave.status).toBe(200);
    await insertEntitlement(evArchived);
    await admin.query(
      'update events set status = \'ARCHIVED\'::"EventStatus", lock_version = lock_version + 1 where id = $1',
      [evArchived],
    );
    const archPublish = await request('POST', `/v1/events/${evArchived}/invitation/publish`, {
      headers: { cookie: ownerCookie, 'idempotency-key': `p604-publish-arch-${RUN}` },
      body: {},
    });
    expect(archPublish.status).toBe(409);
    expect((await errorOf(archPublish)).code).toBe('STATE_TRANSITION_INVALID');
    expect(await countRowsFor(evArchived)).toEqual({
      versions: 0,
      outbox_published: 0,
      outbox_unpublished: 0,
    });
  });

  it('RLS + migration-007 privilege matrix: 0 rows without context / other tenant, staff switch widens, WITH CHECK refuses, invitation_versions immutable by privilege', async () => {
    // A second event, owned by another host (same tenant) and one by the AGENCY-tenant host.
    const hostEvent = await request('POST', '/v1/events', {
      headers: { cookie: otherHostCookie, 'idempotency-key': `p604-create-otherhost-${RUN}` },
      body: {
        type: 'wedding',
        title: 'Other host event (test only)',
        slug: `p604-otherhost-${RUN}`,
        startsAt: { local: '2026-12-20T10:00', timeZone: 'Asia/Kolkata' },
        templateId: TEMPLATE_ID,
        childEvent: false,
      },
    });
    expect(hostEvent.status).toBe(201);
    evOtherHost = eventSchema.parse(await hostEvent.json()).eventId;
    createdEventIds.push(evOtherHost);
    createdEventSlugs.push(`p604-otherhost-${RUN}`);
    const hostInv = await admin.query<{ id: string }>(
      'select id from invitations where event_id = $1',
      [evOtherHost],
    );
    createdInvitationIds.push(hostInv.rows[0]?.id ?? '');

    const tenantEvent = await request('POST', '/v1/events', {
      headers: { cookie: otherTenantCookie, 'idempotency-key': `p604-create-othertenant-${RUN}` },
      body: {
        type: 'wedding',
        title: 'Agency tenant event (test only)',
        slug: `p604-othertenant-${RUN}`,
        startsAt: { local: '2026-12-20T10:00', timeZone: 'Asia/Kolkata' },
        templateId: TEMPLATE_ID,
        childEvent: false,
      },
    });
    expect(tenantEvent.status).toBe(201);
    evOtherTenant = eventSchema.parse(await tenantEvent.json()).eventId;
    createdEventIds.push(evOtherTenant);
    createdEventSlugs.push(`p604-othertenant-${RUN}`);
    const tenantInv = await admin.query<{ id: string }>(
      'select id from invitations where event_id = $1',
      [evOtherTenant],
    );
    createdInvitationIds.push(tenantInv.rows[0]?.id ?? '');

    // HTTP: another host (same tenant) → 403; another tenant → 404 (its event is invisible
    // under RLS to the owner's lookup, so the guard cannot even load the resource).
    for (const path of [
      `/v1/events/${evOtherHost}/invitation/draft`,
      `/v1/events/${evOtherHost}/invitation/revisions`,
    ]) {
      const res = await request('GET', path, { headers: { cookie: ownerCookie } });
      expect(res.status, path).toBe(403);
      expect((await errorOf(res)).code, path).toBe('FORBIDDEN');
    }
    const otherTenantDraft = await request('GET', `/v1/events/${evOtherTenant}/invitation/draft`, {
      headers: { cookie: ownerCookie },
    });
    expect(otherTenantDraft.status).toBe(404);
    expect((await errorOf(otherTenantDraft)).code).toBe('NOT_FOUND');
    const otherHostPublish = await request('POST', `/v1/events/${evMain}/invitation/publish`, {
      headers: {
        cookie: otherHostCookie,
        'idempotency-key': `p604-publish-otherhost-${RUN}`,
      },
      body: {},
    });
    expect(otherHostPublish.status).toBe(403);
    expect((await errorOf(otherHostPublish)).code).toBe('FORBIDDEN');
    const otherTenantDraftOwn = await request(
      'GET',
      `/v1/events/${evOtherTenant}/invitation/draft`,
      { headers: { cookie: otherTenantCookie } },
    );
    expect(otherTenantDraftOwn.status).toBe(200);

    // RLS counts as app_api inside a tenant transaction.
    const countAll = async (tenantId: TenantId | null, staffSwitch = false) =>
      withTenantTx(db, { tenantId, actor: SYSTEM_ACTOR, clock }, async (tx) => {
        if (staffSwitch) {
          await tx.query("select set_config('app.staff_cross_tenant', 'on', true)");
        }
        const result = await tx.query<{
          invitations: number;
          drafts: number;
          versions: number;
          entitlements: number;
          templates: number;
          template_versions: number;
          platform_invitations: number;
        }>(
          `select (select count(*)::int from invitations) as invitations,
                  (select count(*)::int from invitation_drafts) as drafts,
                  (select count(*)::int from invitation_versions) as versions,
                  (select count(*)::int from entitlements) as entitlements,
                  (select count(*)::int from templates) as templates,
                  (select count(*)::int from template_versions) as template_versions,
                  (select count(*)::int from invitations where tenant_id = $1) as platform_invitations`,
          [PLATFORM_TENANT],
        );
        return (
          result.rows[0] ?? {
            invitations: 0,
            drafts: 0,
            versions: 0,
            entitlements: 0,
            templates: 0,
            template_versions: 0,
            platform_invitations: 0,
          }
        );
      });

    const platform = idOf<'TenantId'>(PLATFORM_TENANT);
    const agency = idOf<'TenantId'>(AGENCY_TENANT);

    const noContext = await countAll(null);
    console.log(`RLS no context: ${JSON.stringify(noContext)}`);
    expect(noContext.invitations).toBe(0);
    expect(noContext.drafts).toBe(0);
    expect(noContext.versions).toBe(0);
    expect(noContext.entitlements).toBe(0);
    // templates / template_versions are tenant-less catalogue tables (no RLS), SELECT only.
    expect(noContext.templates).toBeGreaterThanOrEqual(2);
    expect(noContext.template_versions).toBeGreaterThanOrEqual(1);

    const agencyRows = await countAll(agency);
    console.log(`RLS agency tenant: ${JSON.stringify(agencyRows)}`);
    expect(agencyRows.platform_invitations).toBe(0);
    expect(agencyRows.invitations).toBe(1); // its own event's invitation
    expect(agencyRows.versions).toBe(0); // the platform tenant's published versions are hidden

    const platformRows = await countAll(platform);
    console.log(`RLS platform tenant: ${JSON.stringify(platformRows)}`);
    expect(platformRows.platform_invitations).toBeGreaterThanOrEqual(4);
    expect(platformRows.versions).toBeGreaterThanOrEqual(4);

    // Control: the staff switch widens the same query to both tenants.
    const widened = await countAll(agency, true);
    expect(widened.invitations).toBe(platformRows.invitations + agencyRows.invitations);
    expect(widened.versions).toBe(platformRows.versions);

    // WITH CHECK: app_api cannot INSERT an invitation for another tenant (42501).
    const wrongTenantInsert = await (async () => {
      const client = await appPool.connect();
      try {
        await client.query('BEGIN');
        await client.query("select set_config('app.tenant_id', $1, true)", [AGENCY_TENANT]);
        await client.query(
          `insert into invitations
             (id, tenant_id, event_id, template_id, lock_version, created_at, updated_at)
           values (gen_random_uuid(), $1, $2, $3, 0, now(), now())`,
          [PLATFORM_TENANT, evMain, TEMPLATE_ID],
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

    // Immutable by privilege: app_api holds SELECT, INSERT only on invitation_versions; an
    // UPDATE or DELETE is refused by PostgreSQL itself (42501), the snapshot cannot change.
    const versionMutation = async (sql: string) => {
      const client = await appPool.connect();
      try {
        await client.query('BEGIN');
        await client.query("select set_config('app.tenant_id', $1, true)", [PLATFORM_TENANT]);
        await client.query(sql, [v1Id]);
        await client.query('COMMIT');
        return 'committed';
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        return (error as { code?: string }).code ?? 'error';
      } finally {
        client.release();
      }
    };
    expect(
      await versionMutation("update invitation_versions set content_hash = 'x' where id = $1"),
    ).toBe('42501');
    expect(await versionMutation('delete from invitation_versions where id = $1')).toBe('42501');

    // The migration-007 privilege matrix, measured from the catalogue.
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
              (values ('invitations'), ('invitation_drafts'), ('invitation_versions'),
                      ('entitlements'), ('templates'), ('template_versions')) as t(tbl)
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
    expectPriv('app_api', 'invitations', { sel: true, ins: true, upd: true, del: false });
    expectPriv('app_api', 'invitation_drafts', { sel: true, ins: true, upd: true, del: false });
    expectPriv('app_api', 'invitation_versions', { sel: true, ins: true, upd: false, del: false });
    expectPriv('app_api', 'entitlements', { sel: true, ins: false, upd: false, del: false });
    expectPriv('app_api', 'templates', { sel: true, ins: false, upd: false, del: false });
    expectPriv('app_api', 'template_versions', { sel: true, ins: false, upd: false, del: false });
    // P6-06 (migration 009): `app_worker` now reads `invitations` (SELECT only) for
    // `links.generate-bulk` (it pins the current published version); the P6-04 matrix below
    // predates that grant. The other five tables keep the migration-007 shape.
    expectPriv('app_worker', 'invitations', { sel: true, ins: false, upd: false, del: false });
    expectPriv('app_worker', 'invitation_versions', {
      sel: true,
      ins: false,
      upd: false,
      del: false,
    });
    for (const tbl of ['invitation_drafts', 'entitlements', 'templates', 'template_versions']) {
      expectPriv('app_worker', tbl, { sel: false, ins: false, upd: false, del: false });
    }
    for (const tbl of [
      'invitations',
      'invitation_drafts',
      'invitation_versions',
      'entitlements',
      'templates',
      'template_versions',
    ]) {
      expectPriv('app_report', tbl, { sel: false, ins: false, upd: false, del: false });
    }

    // RLS enabled + forced with the tenant_isolation policy on the four tenant tables;
    // templates/template_versions carry no RLS.
    const rls = await admin.query<{
      tbl: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
      policies: number;
    }>(
      `select c.relname as tbl, c.relrowsecurity, c.relforcerowsecurity,
              (select count(*)::int from pg_policies p
                where p.schemaname = 'public' and p.tablename = c.relname) as policies
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname in ('invitations','invitation_drafts','invitation_versions',
                            'entitlements','templates','template_versions')`,
    );
    const rlsByTable = new Map(rls.rows.map((row) => [row.tbl, row]));
    for (const tbl of ['invitations', 'invitation_drafts', 'invitation_versions', 'entitlements']) {
      expect(rlsByTable.get(tbl), tbl).toMatchObject({
        relrowsecurity: true,
        relforcerowsecurity: true,
        policies: 1,
      });
    }
    for (const tbl of ['templates', 'template_versions']) {
      expect(rlsByTable.get(tbl), tbl).toMatchObject({ relrowsecurity: false, policies: 0 });
    }

    // As app_worker under RLS: another tenant sees 0 invitation_versions rows.
    const workerPool = roleSqlPool(admin, 'app_worker');
    const workerAgency = await withTenantTx(
      workerPool,
      { tenantId: agency, actor: SYSTEM_ACTOR, clock },
      async (tx) => {
        const r = await tx.query<{ n: number }>(
          'select count(*)::int as n from invitation_versions',
        );
        return r.rows[0]?.n ?? -1;
      },
    );
    expect(workerAgency).toBe(0);
    const workerPlatform = await withTenantTx(
      workerPool,
      { tenantId: platform, actor: SYSTEM_ACTOR, clock },
      async (tx) => {
        const r = await tx.query<{ n: number }>(
          'select count(*)::int as n from invitation_versions',
        );
        return r.rows[0]?.n ?? -1;
      },
    );
    expect(workerPlatform).toBeGreaterThanOrEqual(4);
  });

  it('invitations.publish-fanout: relay routes the event to the invitations queue; the handler runs as app_worker, calls the shell-warm hook once across duplicate deliveries, rejects a foreign tenant, retries after a hook failure', async () => {
    // 1. The relay publishes our invitation.version_published rows to `invitations.publish-fanout`.
    const added: { name: string; data: unknown; opts: unknown }[] = [];
    const fakeInvitationsQueue = {
      add: async (name: string, data: unknown, opts: unknown) => {
        added.push({ name, data, opts });
        return { id: (opts as { jobId?: string } | undefined)?.jobId ?? name };
      },
    } as unknown as Queue;
    const metrics = createRecordingMetrics();
    const publisher = createOutboxPublisher({
      config: loadWorkerConfig(),
      queues: new Map<string, Queue>([['invitations', fakeInvitationsQueue]]),
      metrics,
      logger: createWorkerNullLogger(),
    });
    const relayResult = await relayOutboxOnce(db, { clock, ids }, { publisher, limit: 500 });
    console.log(`relay pass: ${JSON.stringify(relayResult)}`);
    expect(relayResult.claimed).toBeGreaterThanOrEqual(1);

    const fanoutJobs = added.filter((job) => job.name === 'invitations.publish-fanout');
    const jobForVersion = (versionId: string) =>
      fanoutJobs.find(
        (job) =>
          (job.data as { data?: { payload?: { invitationVersionId?: string } } }).data?.payload
            ?.invitationVersionId === versionId,
      );
    const v3Job = jobForVersion(v3Id);
    const v2Job = jobForVersion(v2Id);
    const v1Job = jobForVersion(v1Id);
    expect(v3Job).toBeDefined();
    expect(v2Job).toBeDefined();
    expect(v1Job).toBeDefined();

    const v3Outbox = (await outboxForInvitation(mainInvitationId)).find(
      (row) =>
        row.event_type === 'invitation.version_published' &&
        (row.payload['invitationVersionId'] as string) === v3Id,
    );
    expect(v3Outbox).toBeDefined();
    expect((v3Job?.opts as { jobId?: string } | undefined)?.jobId).toBe(
      `${v3Outbox?.id ?? ''}.invitations.publish-fanout`,
    );
    expect(
      (v3Job?.data as { data?: { eventType?: string; aggregateId?: string } }).data,
    ).toMatchObject({
      eventType: 'invitation.version_published',
      aggregateType: 'invitation',
      aggregateId: mainInvitationId,
    });
    const v3OutboxAfter = (await outboxForInvitation(mainInvitationId)).find(
      (row) => row.id === v3Outbox?.id,
    );
    expect(v3OutboxAfter?.published_at).not.toBeNull();
    expect(v3OutboxAfter?.last_error).toBeNull();

    // The unrouted invitation.unpublished row keeps its honest failure (no declared route).
    const unpublishedOutbox = (await outboxForInvitation(mainInvitationId)).find(
      (row) => row.event_type === 'invitation.unpublished',
    );
    expect(unpublishedOutbox?.published_at).toBeNull();
    expect(unpublishedOutbox?.last_error).toContain('has no declared route');

    // 2. Run the handler as app_worker with the relayed envelope.
    const workerDb = roleSqlPool(admin, 'app_worker');
    const contextFromJob = (job: { data: unknown; opts: unknown }): JobContext => {
      const opts = job.opts as { jobId?: string };
      const data = job.data as {
        jobVersion: number;
        tenantId: string | null;
        causationId: string;
        idempotencyKey: string;
        data: Record<string, unknown>;
      };
      return {
        queue: 'invitations',
        jobName: 'invitations.publish-fanout',
        jobId: opts.jobId ?? 'job-1',
        attempt: 1,
        envelope: {
          jobVersion: data.jobVersion,
          tenantId: data.tenantId,
          causationId: data.causationId,
          idempotencyKey: data.idempotencyKey,
          data: data.data,
        },
        clock,
        ids,
        logger: createWorkerNullLogger(),
        metrics: createRecordingMetrics(),
        db: workerDb,
        analyticsDb: null,
        flags: null as never,
        signal: new AbortController().signal,
      };
    };

    const warmed: InvitationShellWarmInput[] = [];
    const recordingWarm = async (input: InvitationShellWarmInput): Promise<void> => {
      warmed.push(input);
    };
    const handler = createInvitationsPublishFanout({ warmShell: recordingWarm });
    const v3Context = contextFromJob(v3Job as { data: unknown; opts: unknown });

    await handler(v3Context);
    expect(warmed).toHaveLength(1);
    expect(warmed[0]).toEqual({
      tenantId: idOf<'TenantId'>(PLATFORM_TENANT),
      invitationVersionId: v3Id,
      invitationId: mainInvitationId,
      eventId: evMain,
      versionNo: 3,
      contentHash: sha256Hex(canonicalJson(mainContent)),
    });

    // Duplicate delivery (same job id / same outbox event key) → deduplicated, hook not called.
    await handler(v3Context);
    expect(warmed).toHaveLength(1);
    // A re-delivered job under a NEW BullMQ job id still carries the outbox event key → dedupe.
    await handler({ ...v3Context, jobId: `redelivered-${RUN}` });
    expect(warmed).toHaveLength(1);

    const deduped = await admin.query<{ status: string }>(
      `select status from idempotency_keys
        where scope = 'job:invitations.invitations.publish-fanout' and key = $1`,
      [(v3Outbox as { id: string }).id],
    );
    expect(deduped.rows[0]?.status).toBe('COMPLETED');

    // 3. A foreign-tenant envelope cannot read the snapshot: RLS hides it → INTERNAL (DLQ).
    const v1Context = contextFromJob(v1Job as { data: unknown; opts: unknown });
    const foreignContext: JobContext = {
      ...v1Context,
      envelope: { ...v1Context.envelope, tenantId: AGENCY_TENANT },
    };
    await expect(handler(foreignContext)).rejects.toMatchObject({ code: 'INTERNAL' });
    expect(warmed).toHaveLength(1);

    // 4. Hook failure retries: the FAILED idempotency row is taken over by the next attempt.
    let hookAttempts = 0;
    const flaky = async (): Promise<void> => {
      hookAttempts += 1;
      if (hookAttempts === 1) throw new Error('shell cache warming failed (test)');
    };
    const flakyHandler = createInvitationsPublishFanout({ warmShell: flaky });
    const v2Context = contextFromJob(v2Job as { data: unknown; opts: unknown });
    await expect(flakyHandler(v2Context)).rejects.toThrow('shell cache warming failed (test)');
    expect(hookAttempts).toBe(1);
    // Second attempt succeeds and warms v2 exactly once; a third delivery is deduplicated.
    await flakyHandler(v2Context);
    expect(hookAttempts).toBe(2);
    await flakyHandler(v2Context);
    expect(hookAttempts).toBe(2);

    // 5. The v1 event was never processed (only probed under the wrong tenant); the proper
    //    tenant delivery (FAILED key taken over) warms it once.
    const v1Warmed: string[] = [];
    const v1Handler = createInvitationsPublishFanout({
      warmShell: async (input) => {
        v1Warmed.push(input.invitationVersionId);
      },
    });
    await v1Handler(v1Context);
    await v1Handler(v1Context);
    expect(v1Warmed).toEqual([v1Id]);
  });
});
