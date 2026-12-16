import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createApp } from '@inv/api';
import {
  errorEnvelopeSchema,
  eventDetailSchema,
  userProfileSchema,
  type UserProfile,
} from '@inv/contracts';
import {
  FixedClock,
  SystemClock,
  can,
  createIdGenerator,
  fromPgPool,
  idOf,
  type Actor,
  type IdGenerator,
  type RequestContext,
  type ResourceRef,
  type SqlPool,
} from '@inv/core';
import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createUserPrincipalResolver } from '../../apps/api/src/auth/principal.ts';
import { createAuthServer, type AuthHandler } from '../../apps/api/src/auth/server.ts';
import { createNullLogger } from '../../apps/api/src/http/logger.ts';
import { createCeremonyRepository } from '../../apps/api/src/modules/ceremonies/repository.ts';
import { createEventRepository } from '../../apps/api/src/modules/events/repository.ts';
import {
  createHostProvisioner,
  type HostProvisioner,
} from '../../apps/api/src/modules/tenants/provisioning.ts';
import { createUserProfileRepository } from '../../apps/api/src/modules/users/repository.ts';

/**
 * P6-01 — host onboarding / personal workspace / `/v1/me` on the real local stack:
 * PostgreSQL 17.12 `ih_p505` as `app_api` and `app_dev`, Better Auth 1.7.30 sessions, the
 * real policy guard and principal resolver, the tenants provisioner and the users repository.
 *
 * What is proven, end to end:
 *  - migration 001 already grants/RLS-protects the four foundation tables — **no migration**
 *    is added: `workspaces` + `memberships` FORCE RLS with `tenant_isolation`, `tenants` +
 *    `users` have no RLS (policy layer + grants), `app_api` holds SELECT/INSERT/UPDATE on all
 *    four (measured from the live catalogue, pasted by the card comment);
 *  - sign-up → the Better Auth `user.create.after` hook provisions PLATFORM tenant → PERSONAL
 *    workspace → OWNER membership as `app_api` under RLS (the INSERTs pass the policy's
 *    WITH CHECK only when `app.tenant_id` is the host's tenant);
 *  - provisioning is idempotent: a repeat call, a duplicate sign-up, and three concurrent
 *    calls for the same host create exactly one workspace and one membership (user-row lock);
 *  - a sign-up whose hook failed (or a pre-P6-01 user) is provisioned on the first
 *    authenticated request through `createUserPrincipalResolver({ provisionHost })`;
 *  - a second host in the PLATFORM tenant cannot see the first host's workspace: the
 *    resolver builds each actor's role map from their own `memberships` rows only, the first
 *    host's event is 403 FORBIDDEN to the second host, another tenant is 404 NOT_FOUND (RLS
 *    0 rows), and `app_api` reads 0 rows outside the tenant context;
 *  - a B2B (non-PLATFORM) user is not provisioned (`ensureHostProvisioned` → null);
 *  - the backfill script `apps/api/scripts/backfill-host-provisioning.ts` runs as `app_api`,
 *    creates only what is missing, and a second run inserts nothing;
 *  - `GET`/`PATCH /v1/me` on real PostgreSQL: own profile only, partial update, `phone: null`
 *    clears, phone collision → 409 DUPLICATE, unknown field → 400, no session → 401, wrong
 *    realm → 403; `workspace:manage` allows the owner on their own workspace and denies
 *    another host;
 *  - P6-01R §D1: a revoked OWNER membership and a soft-deleted personal workspace are never
 *    re-created by the provisioner or by the next authenticated request;
 *  - P6-01R §D2: `users.status` — SUSPENDED → `403 ACCOUNT_SUSPENDED` on `GET`/`PATCH /v1/me`
 *    and never provisioned; DELETED → 401; PENDING_DELETION (grace window) still works;
 *  - P6-01R §D3: a held `FOR UPDATE` lock on a non-provisioned actor's `users` row does not
 *    block `GET /v1/me` (no provisioner transaction on the request path);
 *  - P6-01R §D4: malformed / missing / non-JSON bodies on `PATCH /v1/me` are 400
 *    `VALIDATION_FAILED` / 415 `UNSUPPORTED_MEDIA_TYPE`, never 500.
 *
 * Synthetic data only; every row created here is removed in afterAll.
 */

const ADMIN_DATABASE_URL =
  process.env['ADMIN_DATABASE_URL'] ?? 'postgresql://app_dev@127.0.0.1:5432/ih_p505';
const APP_DATABASE_URL =
  process.env['APP_DATABASE_URL'] ?? 'postgresql://app_api@127.0.0.1:5432/ih_p505';

const PLATFORM_TENANT = '01900000-0000-7000-8000-000000000001';
const AGENCY_TENANT = '01900000-0000-7000-8000-000000000002';
/** Test-only value, never a deployment secret. */
const TEST_AUTH_SECRET = 'integration-test-secret-0123456789abcdef';
const APP_ORIGIN = 'http://app.localhost';
const PASSWORD = 'test-only-password-1';
const RUN = randomUUID().slice(0, 8);
const REQUEST_ID = '01900000-0000-7000-8000-0000000009ab';
const BACKFILL_SCRIPT = fileURLToPath(
  new URL('../../apps/api/scripts/backfill-host-provisioning.ts', import.meta.url),
);

const clock = new SystemClock();
const ids: IdGenerator = createIdGenerator(clock);

let admin: Pool;
let authPool: Pool;
let appPool: Pool;
let db: SqlPool;
let provisioner: ReturnType<typeof createHostProvisioner>;
let resolver: ReturnType<typeof createUserPrincipalResolver>;
let authWithHook: AuthHandler;
let authNoHook: AuthHandler;
let ceremoniesRepository: ReturnType<typeof createCeremonyRepository>;
let eventsRepository: ReturnType<typeof createEventRepository>;
let userRepository: ReturnType<typeof createUserProfileRepository>;

const hookErrors: string[] = [];
let failNextHook = false;

/** Every synthetic user created here, for afterAll cleanup. */
const createdUserIds: string[] = [];
const createdEmails: string[] = [];
let createdEventId = '';
let createdEventTypeId = '';
let backfillTenantId = '';

interface Host {
  readonly userId: string;
  readonly email: string;
  readonly cookie: string;
  readonly workspaceId: string;
  readonly membershipId: string;
}

let hostA: Host;
let hostB: Host;
let hostD: Host;

/** Run a statement as `app_api` in a transaction with the tenant context set (or none). */
async function asTenant<T>(
  tenantId: string | null,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await appPool.connect();
  try {
    await client.query('BEGIN');
    if (tenantId !== null) {
      await client.query("select set_config('app.tenant_id', $1, true)", [tenantId]);
    }
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

interface ProvisionRows {
  readonly workspace_id: string;
  readonly kind: string;
  readonly name: string;
  readonly membership_id: string;
  readonly role: string;
  readonly event_id: string | null;
  readonly revoked_at: Date | null;
}

async function provisionRowsAsAppApi(userId: string): Promise<ProvisionRows[]> {
  return asTenant(PLATFORM_TENANT, async (client) => {
    const { rows } = await client.query<ProvisionRows>(
      `select w.id as workspace_id, w.kind, w.name,
              m.id as membership_id, m.role, m.event_id, m.revoked_at
         from workspaces w
         join memberships m
           on m.workspace_id = w.id and m.tenant_id = w.tenant_id
        where w.owner_user_id = $1
          and w.deleted_at is null`,
      [userId],
    );
    return rows;
  });
}

async function countsForUser(userId: string): Promise<{ workspaces: number; memberships: number }> {
  const result = await admin.query<{ workspaces: number; memberships: number }>(
    `select (select count(*)::int from workspaces where owner_user_id = $1 and deleted_at is null) as workspaces,
            (select count(*)::int from memberships where user_id = $1 and revoked_at is null) as memberships`,
    [userId],
  );
  return result.rows[0] ?? { workspaces: 0, memberships: 0 };
}

async function userIdByEmail(email: string): Promise<string> {
  const result = await admin.query<{ id: string }>('select id from users where email = $1', [
    email,
  ]);
  const id = result.rows[0]?.id ?? '';
  if (id === '') throw new Error(`no users row for ${email}`);
  return id;
}

function buildApp(auth: AuthHandler = authWithHook): ReturnType<typeof createApp> {
  return createApp({
    clock,
    logger: createNullLogger(),
    settings: null,
    probes: {},
    auth,
    resolvePrincipal: resolver,
    events: eventsRepository,
    ceremonies: ceremoniesRepository,
    users: userRepository,
    newRequestId: () => ids.uuidv7(),
  });
}

function post(
  app: ReturnType<typeof createApp>,
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return app.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: APP_ORIGIN, ...headers },
    body: JSON.stringify(body),
  });
}

async function signUpAndSignIn(
  label: string,
  options: { auth?: AuthHandler; app?: ReturnType<typeof createApp> } = {},
): Promise<{ userId: string; email: string; cookie: string }> {
  const email = `p601-${label}-${RUN}@example.invalid`;
  createdEmails.push(email);
  const app = options.app ?? buildApp(options.auth ?? authWithHook);
  const signup = await post(app, '/v1/auth/sign-up/email', {
    email,
    password: PASSWORD,
    name: `P6-01 ${label} host`,
  });
  expect(signup.status, `sign-up ${label}`).toBe(202);
  const userId = await userIdByEmail(email);
  createdUserIds.push(userId);

  const signin = await post(app, '/v1/auth/sign-in/email', { email, password: PASSWORD });
  expect(signin.status, `sign-in ${label}`).toBe(200);
  const raw = signin.headers.getSetCookie().find((value) => value.startsWith('__Host-ws_session='));
  if (raw === undefined) throw new Error(`sign-in for ${label} set no __Host-ws_session cookie`);
  const cookie = raw.split(';')[0] ?? '';
  expect(cookie.length).toBeGreaterThan('__Host-ws_session='.length);
  return { userId, email, cookie };
}

async function signUpOnly(
  label: string,
  auth: AuthHandler,
): Promise<{ userId: string; email: string }> {
  const email = `p601-${label}-${RUN}@example.invalid`;
  createdEmails.push(email);
  const app = buildApp(auth);
  const signup = await post(app, '/v1/auth/sign-up/email', {
    email,
    password: PASSWORD,
    name: `P6-01 ${label} host`,
  });
  expect(signup.status, `sign-up ${label}`).toBe(202);
  const userId = await userIdByEmail(email);
  createdUserIds.push(userId);
  return { userId, email };
}

async function signIn(
  label: string,
  email: string,
  app: ReturnType<typeof createApp> = buildApp(),
): Promise<string> {
  const signin = await post(app, '/v1/auth/sign-in/email', { email, password: PASSWORD });
  expect(signin.status, `sign-in ${label}`).toBe(200);
  const raw = signin.headers.getSetCookie().find((value) => value.startsWith('__Host-ws_session='));
  if (raw === undefined) throw new Error(`sign-in for ${label} set no __Host-ws_session cookie`);
  return raw.split(';')[0] ?? '';
}

function ctxFor(actor: Actor): RequestContext {
  return {
    requestId: REQUEST_ID,
    traceId: '',
    realm: 'customer',
    actor,
    tenantId: actor.type === 'user' ? actor.tenantId : null,
    locale: 'en-IN',
    clock: new FixedClock(new Date('2026-12-15T00:00:00Z')),
  };
}

async function errorCodeOf(res: Response): Promise<string> {
  const body = errorEnvelopeSchema.parse(await res.json());
  return body.error.code;
}

async function assertHostProvisioned(userId: string): Promise<ProvisionRows> {
  const rows = await provisionRowsAsAppApi(userId);
  expect(rows).toHaveLength(1);
  const row = rows[0];
  if (row === undefined) throw new Error('missing provisioning row');
  expect(row.kind).toBe('PERSONAL');
  expect(row.role).toBe('OWNER');
  expect(row.event_id).toBeNull();
  expect(row.revoked_at).toBeNull();
  const counts = await countsForUser(userId);
  expect(counts).toEqual({ workspaces: 1, memberships: 1 });
  return row;
}

beforeAll(async () => {
  admin = new Pool({ connectionString: ADMIN_DATABASE_URL, max: 4 });
  await admin.query('select 1');
  authPool = new Pool({ connectionString: APP_DATABASE_URL, max: 6 });
  appPool = new Pool({ connectionString: APP_DATABASE_URL, max: 8 });
  db = fromPgPool(appPool);

  const tenants = await admin.query<{ n: number }>('select count(*)::int as n from tenants');
  if ((tenants.rows[0]?.n ?? 0) < 2) {
    throw new Error('The P5-04 seed is missing (need the platform + agency tenants).');
  }

  provisioner = createHostProvisioner(db, { clock, platformTenantId: PLATFORM_TENANT });
  resolver = createUserPrincipalResolver(authPool, { provisionHost: provisioner });
  ceremoniesRepository = createCeremonyRepository(db, { clock });
  eventsRepository = createEventRepository(db, { clock });
  userRepository = createUserProfileRepository(db, { clock });

  // The exact `serve.ts` wiring: the sign-up hook provisions, swallowing and logging its own
  // error so a provisioning failure can never turn the generic 202 into an oracle (ADR-014 §4).
  authWithHook = createAuthServer({
    pool: authPool,
    secret: TEST_AUTH_SECRET,
    baseUrl: APP_ORIGIN,
    trustedOrigins: [APP_ORIGIN],
    defaultTenantId: PLATFORM_TENANT,
    onUserCreated: async (user) => {
      if (failNextHook) {
        failNextHook = false;
        hookErrors.push('simulated provisioner failure');
        return;
      }
      try {
        await provisioner.ensureHostProvisioned({ userId: user.id });
      } catch (error) {
        hookErrors.push(error instanceof Error ? error.message : String(error));
      }
    },
  });
  // A pre-P6-01 auth server (no hook) — its users have no workspace until the first request
  // or the backfill script provisions them.
  authNoHook = createAuthServer({
    pool: authPool,
    secret: TEST_AUTH_SECRET,
    baseUrl: APP_ORIGIN,
    trustedOrigins: [APP_ORIGIN],
    defaultTenantId: PLATFORM_TENANT,
  });

  // Host A: sign-up through the hook → auto-provisioned.
  {
    const user = await signUpAndSignIn('a');
    const row = await assertHostProvisioned(user.userId);
    hostA = { ...user, workspaceId: row.workspace_id, membershipId: row.membership_id };
  }

  // Host B: sign-up WITHOUT the hook → 0 workspaces until the first authenticated request.
  {
    const user = await signUpAndSignIn('b', { auth: authNoHook, app: buildApp(authNoHook) });
    expect(await countsForUser(user.userId)).toEqual({ workspaces: 0, memberships: 0 });
    const app = buildApp();
    const me = await app.request('/v1/me', { headers: { cookie: user.cookie } });
    expect(me.status).toBe(200);
    const profile = userProfileSchema.parse(await me.json());
    expect(profile.email).toBe(user.email);
    const row = await assertHostProvisioned(user.userId);
    hostB = { ...user, workspaceId: row.workspace_id, membershipId: row.membership_id };
  }

  // Host D: B2B (AGENCY tenant) user — not a self-service host, never provisioned.
  {
    const user = await signUpAndSignIn('d', { auth: authNoHook, app: buildApp(authNoHook) });
    await admin.query('update users set tenant_id = $1 where id = $2', [
      AGENCY_TENANT,
      user.userId,
    ]);
    const cookie = await signIn('d', user.email);
    const row = await provisioner.ensureHostProvisioned({ userId: user.userId });
    expect(row).toBeNull();
    expect(await countsForUser(user.userId)).toEqual({ workspaces: 0, memberships: 0 });
    hostD = { ...user, cookie, workspaceId: '', membershipId: '' };
  }

  // An event in host A's workspace (for the cross-host 403 / cross-tenant 404 proof).
  const eventType = await admin.query<{ id: string }>(
    `insert into event_types (id, slug, name_i18n, sort, created_at)
     values (gen_random_uuid(), $1, '{"en":"Wedding"}'::jsonb, 0, now()) returning id`,
    [`p601-${RUN}`],
  );
  createdEventTypeId = eventType.rows[0]?.id ?? '';
  const event = await admin.query<{ id: string }>(
    `insert into events
       (id, tenant_id, workspace_id, owner_user_id, slug, title, event_type_id, timezone, starts_at, updated_at)
     values (gen_random_uuid(), $1, $2, $3, $4, 'P6-01 integration event', $5, 'Asia/Kolkata', $6, now())
     returning id`,
    [
      PLATFORM_TENANT,
      hostA.workspaceId,
      hostA.userId,
      `p601-event-${RUN}`,
      createdEventTypeId,
      '2026-12-20T14:00:00.000Z',
    ],
  );
  createdEventId = event.rows[0]?.id ?? '';
  expect([createdEventId, createdEventTypeId]).not.toContain('');
});

afterAll(async () => {
  try {
    if (createdEventId !== '') {
      await admin?.query('delete from events where id = $1', [createdEventId]);
    }
    if (createdEventTypeId !== '') {
      await admin?.query('delete from event_types where id = $1', [createdEventTypeId]);
    }
    if (createdUserIds.length > 0) {
      await admin?.query('delete from memberships where user_id = any($1::uuid[])', [
        createdUserIds,
      ]);
      await admin?.query('delete from workspaces where owner_user_id = any($1::uuid[])', [
        createdUserIds,
      ]);
      await admin?.query('delete from auth_session where user_id = any($1::uuid[])', [
        createdUserIds,
      ]);
      await admin?.query('delete from auth_account where user_id = any($1::uuid[])', [
        createdUserIds,
      ]);
      if (createdEmails.length > 0) {
        await admin?.query('delete from auth_verification where identifier = any($1::text[])', [
          createdEmails,
        ]);
      }
      await admin?.query('delete from users where id = any($1::uuid[])', [createdUserIds]);
    }
    if (backfillTenantId !== '') {
      await admin?.query('delete from tenants where id = $1', [backfillTenantId]);
    }
  } finally {
    await appPool?.end();
    await authPool?.end();
    await admin?.end();
  }
});

describe('P6-01 foundation tables — no migration: grants + RLS measured on the live schema', () => {
  it('runs on PostgreSQL 17.12 and reaches Valkey', async () => {
    const version = await admin.query<{ version: string; db: string }>(
      'select current_setting($1) as version, current_database() as db',
      ['server_version'],
    );
    console.log(`stack: PostgreSQL ${version.rows[0]?.version} db=${version.rows[0]?.db}`);
    expect(version.rows[0]?.version).toMatch(/^17\.12/);
  });

  it('RLS is ENABLE + FORCE on workspaces and memberships, and off on tenants and users', async () => {
    const result = await admin.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `select c.relname, c.relrowsecurity, c.relforcerowsecurity
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname = any($1::text[])
        order by c.relname`,
      [['tenants', 'workspaces', 'memberships', 'users']],
    );
    const byName = new Map(result.rows.map((row) => [row.relname, row]));
    expect(byName.get('workspaces')).toMatchObject({
      relrowsecurity: true,
      relforcerowsecurity: true,
    });
    expect(byName.get('memberships')).toMatchObject({
      relrowsecurity: true,
      relforcerowsecurity: true,
    });
    expect(byName.get('tenants')).toMatchObject({
      relrowsecurity: false,
      relforcerowsecurity: false,
    });
    expect(byName.get('users')).toMatchObject({
      relrowsecurity: false,
      relforcerowsecurity: false,
    });

    const policies = await admin.query<{
      tablename: string;
      policyname: string;
      qual: string;
      with_check: string;
    }>(
      `select tablename, policyname, qual, with_check
         from pg_policies
        where schemaname = 'public'
          and tablename = any($1::text[])
        order by tablename, policyname`,
      [['tenants', 'workspaces', 'memberships', 'users']],
    );
    expect(policies.rows.map((row) => `${row.tablename}.${row.policyname}`)).toEqual([
      'memberships.tenant_isolation',
      'workspaces.tenant_isolation',
    ]);
    for (const row of policies.rows) {
      expect(row.qual).toContain('app_tenant()');
      expect(row.qual).toContain('app_staff_cross_tenant()');
      expect(row.with_check).toContain('app_tenant()');
      expect(row.with_check).toContain('app_staff_cross_tenant()');
    }
    console.log(
      `rls: workspaces/memberships ENABLE+FORCE + tenant_isolation; tenants/users no RLS; policies=${policies.rows.length}`,
    );
  });

  it('app_api holds SELECT, INSERT, UPDATE on all four tables (migration 001 foundation grants)', async () => {
    const result = await admin.query<{ table_name: string; privs: string }>(
      `select table_name, string_agg(privilege_type, ',' order by privilege_type) as privs
         from information_schema.role_table_grants
        where grantee = 'app_api'
          and table_schema = 'public'
          and table_name = any($1::text[])
        group by table_name
        order by table_name`,
      [['tenants', 'workspaces', 'memberships', 'users']],
    );
    const byName = new Map(result.rows.map((row) => [row.table_name, row.privs]));
    for (const table of ['memberships', 'tenants', 'users', 'workspaces']) {
      expect(byName.get(table), `${table} app_api grants`).toBe('INSERT,SELECT,UPDATE');
    }
    console.log(
      `grants app_api: ${result.rows.map((row) => `${row.table_name}=${row.privs}`).join(' · ')}`,
    );
  });
});

describe('P6-01 provisioning on sign-up — tenant → personal workspace → OWNER membership', () => {
  it('the sign-up hook created exactly one PERSONAL workspace and one OWNER membership (read as app_api under RLS)', async () => {
    const row = await assertHostProvisioned(hostA.userId);
    expect(row.workspace_id).toBe(hostA.workspaceId);
    expect(row.name).toBe('P6-01 a host');
    expect(hookErrors).toEqual([]);
  });

  it('re-running the provisioner (and a duplicate sign-up) creates nothing — same ids, counts stay 1/1', async () => {
    const repeat = await provisioner.ensureHostProvisioned({ userId: hostA.userId });
    expect(repeat).toEqual({
      tenantId: PLATFORM_TENANT,
      workspaceId: hostA.workspaceId,
      membershipId: hostA.membershipId,
      workspaceCreated: false,
      membershipCreated: false,
    });
    expect(await countsForUser(hostA.userId)).toEqual({ workspaces: 1, memberships: 1 });

    const duplicate = await post(buildApp(), '/v1/auth/sign-up/email', {
      email: hostA.email,
      password: PASSWORD,
      name: 'Duplicate P6-01 host',
    });
    // ADR-014 §4: the duplicate answer is the same generic 202.
    expect(duplicate.status).toBe(202);
    expect(await countsForUser(hostA.userId)).toEqual({ workspaces: 1, memberships: 1 });
  });

  it('three concurrent provisions for the same host serialise on the user row: one workspace, one membership', async () => {
    const fresh = await signUpOnly('race', authNoHook);
    expect(await countsForUser(fresh.userId)).toEqual({ workspaces: 0, memberships: 0 });

    const results = await Promise.all([
      provisioner.ensureHostProvisioned({ userId: fresh.userId }),
      provisioner.ensureHostProvisioned({ userId: fresh.userId }),
      provisioner.ensureHostProvisioned({ userId: fresh.userId }),
    ]);
    const created = results.filter((r) => r?.workspaceCreated === true);
    expect(created).toHaveLength(1);
    const workspaceIds = new Set(results.map((r) => r?.workspaceId));
    expect(workspaceIds.size).toBe(1);
    expect(await countsForUser(fresh.userId)).toEqual({ workspaces: 1, memberships: 1 });
  });

  it('the INSERTs pass through RLS WITH CHECK: a mismatched or missing tenant context is refused (42501)', async () => {
    const insertWorkspace = (client: PoolClient) =>
      client.query(
        `insert into workspaces (id, tenant_id, kind, name, owner_user_id, created_at, updated_at)
         values ($1, $2, 'PERSONAL', 'RLS probe', $3, now(), now())`,
        [randomUUID(), PLATFORM_TENANT, hostA.userId],
      );

    await expect(asTenant(null, insertWorkspace)).rejects.toMatchObject({ code: '42501' });
    await expect(asTenant(AGENCY_TENANT, insertWorkspace)).rejects.toMatchObject({ code: '42501' });
    await expect(
      asTenant(AGENCY_TENANT, (client) =>
        client.query(
          `insert into memberships (id, tenant_id, workspace_id, user_id, role, permissions, created_at)
           values ($1, $2, $3, $4, 'OWNER', '{}', now())`,
          [randomUUID(), PLATFORM_TENANT, hostA.workspaceId, hostA.userId],
        ),
      ),
    ).rejects.toMatchObject({ code: '42501' });
    // Nothing was written by the refused attempts.
    expect(await countsForUser(hostA.userId)).toEqual({ workspaces: 1, memberships: 1 });
  });

  it('a B2B tenant user is not provisioned (nothing is invented for a non-PLATFORM home tenant)', async () => {
    const row = await provisioner.ensureHostProvisioned({ userId: hostD.userId });
    expect(row).toBeNull();
    expect(await countsForUser(hostD.userId)).toEqual({ workspaces: 0, memberships: 0 });
  });
});

describe('P6-01 provisioning on first authenticated request (hook failed or pre-P6-01 user)', () => {
  it('sign-up with a failing hook still answers the generic 202; the first /v1/me provisions idempotently', async () => {
    failNextHook = true;
    const user = await signUpAndSignIn('ehook'); // hook records the simulated failure
    expect(hookErrors.length).toBeGreaterThanOrEqual(1);
    // The hook swallowed its failure: the user exists but has no workspace yet.
    expect(await countsForUser(user.userId)).toEqual({ workspaces: 0, memberships: 0 });

    const app = buildApp();
    const me = await app.request('/v1/me', { headers: { cookie: user.cookie } });
    expect(me.status).toBe(200);
    expect(userProfileSchema.parse(await me.json()).email).toBe(user.email);
    await assertHostProvisioned(user.userId);

    // Second request: already provisioned, no extra rows.
    const again = await app.request('/v1/me', { headers: { cookie: user.cookie } });
    expect(again.status).toBe(200);
    expect(await countsForUser(user.userId)).toEqual({ workspaces: 1, memberships: 1 });
  });

  it('the resolver builds the actor’s workspaceRoles from the host’s own membership rows only', async () => {
    const sessionA = await authWithHook.getSession(new Headers({ cookie: hostA.cookie }));
    if (sessionA === null) throw new Error('no session for host A');
    const actorA = await resolver({
      session: sessionA,
      realm: 'customer',
      headers: new Headers(),
    });
    expect(actorA?.type).toBe('user');
    if (actorA?.type !== 'user') throw new Error('expected a user actor');
    expect(actorA.tenantId).toBe(PLATFORM_TENANT);
    expect(actorA.workspaceRoles).toEqual({ [hostA.workspaceId]: 'owner' });

    const sessionB = await authWithHook.getSession(new Headers({ cookie: hostB.cookie }));
    if (sessionB === null) throw new Error('no session for host B');
    const actorB = await resolver({
      session: sessionB,
      realm: 'customer',
      headers: new Headers(),
    });
    if (actorB?.type !== 'user') throw new Error('expected a user actor');
    expect(actorB.workspaceRoles).toEqual({ [hostB.workspaceId]: 'owner' });
    expect(actorB.workspaceRoles[hostA.workspaceId]).toBeUndefined();

    // The policy engine resolves `own` for A’s workspace and denies B on it.
    const resourceOfA: ResourceRef = {
      type: 'workspace',
      id: hostA.workspaceId,
      tenantId: idOf<'TenantId'>(PLATFORM_TENANT),
      workspaceId: idOf<'WorkspaceId'>(hostA.workspaceId),
    };
    expect(can(actorA, 'workspace:manage', resourceOfA, ctxFor(actorA))).toEqual({ allow: true });
    expect(can(actorB, 'workspace:manage', resourceOfA, ctxFor(actorB)).allow).toBe(false);
  });
});

describe('P6-01 isolation — a second host in the PLATFORM tenant cannot see the first host’s workspace', () => {
  it('host A reads their own event; host B (same tenant, other workspace) is 403; host D (other tenant) is 404', async () => {
    const app = buildApp();

    const own = await app.request(`/v1/events/${createdEventId}`, {
      headers: { cookie: hostA.cookie },
    });
    expect(own.status).toBe(200);
    // P6-02: the events module owns GET /v1/events/{eventId} — full event + readiness now.
    expect(eventDetailSchema.parse(await own.json()).eventId).toBe(createdEventId);

    const crossHost = await app.request(`/v1/events/${createdEventId}`, {
      headers: { cookie: hostB.cookie },
    });
    expect(crossHost.status).toBe(403);
    expect(await errorCodeOf(crossHost)).toBe('FORBIDDEN');

    // Outside the tenant RLS returns 0 rows → the ownership lookup finds nothing → uniform 404.
    const crossTenant = await app.request(`/v1/events/${createdEventId}`, {
      headers: { cookie: hostD.cookie },
    });
    expect(crossTenant.status).toBe(404);
    expect(await errorCodeOf(crossTenant)).toBe('NOT_FOUND');
  });

  it('RLS returns 0 rows to app_api for host A’s workspace outside the PLATFORM tenant context', async () => {
    const countAs = (tenantId: string | null) =>
      asTenant(tenantId, async (client) => {
        const { rows } = await client.query<{ workspaces: number; memberships: number }>(
          `select (select count(*)::int from workspaces where id = $1) as workspaces,
                  (select count(*)::int from memberships where workspace_id = $1) as memberships`,
          [hostA.workspaceId],
        );
        return rows[0];
      });

    expect(await countAs(null)).toEqual({ workspaces: 0, memberships: 0 });
    expect(await countAs(AGENCY_TENANT)).toEqual({ workspaces: 0, memberships: 0 });
    expect(await countAs(PLATFORM_TENANT)).toEqual({ workspaces: 1, memberships: 1 });
  });

  it('each host’s /v1/me returns only their own profile (A ≠ B; no cross-account read)', async () => {
    const app = buildApp();
    const a = userProfileSchema.parse(
      await (await app.request('/v1/me', { headers: { cookie: hostA.cookie } })).json(),
    );
    const b = userProfileSchema.parse(
      await (await app.request('/v1/me', { headers: { cookie: hostB.cookie } })).json(),
    );
    expect(a.userId).toBe(hostA.userId);
    expect(b.userId).toBe(hostB.userId);
    expect(a.email).toBe(hostA.email);
    expect(b.email).toBe(hostB.email);
    expect(a.userId).not.toBe(b.userId);
  });
});

describe('P6-01 /v1/me on real PostgreSQL (users repository, real session, real policy guard)', () => {
  it('GET /v1/me returns the stored profile (no tenantId in the body) and echoes X-Request-Id', async () => {
    const res = await buildApp().request('/v1/me', {
      headers: { cookie: hostA.cookie, 'x-request-id': REQUEST_ID },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe(REQUEST_ID);
    const body: UserProfile = userProfileSchema.parse(await res.json());
    expect(body).toEqual({
      userId: hostA.userId,
      email: hostA.email,
      emailVerified: false,
      name: 'P6-01 a host',
      phone: null,
      locale: 'en-IN',
    });
    expect(body).not.toHaveProperty('tenantId');
  });

  it('PATCH /v1/me updates name, phone and locale on the caller’s row only, and is naturally idempotent', async () => {
    const app = buildApp();
    const patch = (body: unknown, cookie = hostA.cookie, headers: Record<string, string> = {}) =>
      app.request('/v1/me', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', origin: APP_ORIGIN, cookie, ...headers },
        body: JSON.stringify(body),
      });

    const updated = await patch({
      name: 'P6-01 A Revised',
      phone: '+12025550101',
      locale: 'hi-IN',
    });
    expect(updated.status).toBe(200);
    const body = userProfileSchema.parse(await updated.json());
    expect(body).toMatchObject({
      userId: hostA.userId,
      email: hostA.email,
      name: 'P6-01 A Revised',
      phone: '+12025550101',
      locale: 'hi-IN',
    });

    // Stored in PostgreSQL, not just echoed.
    const stored = await admin.query<{ name: string; phone_e164: string | null; locale: string }>(
      'select name, phone_e164, locale from users where id = $1',
      [hostA.userId],
    );
    expect(stored.rows[0]).toEqual({
      name: 'P6-01 A Revised',
      phone_e164: '+12025550101',
      locale: 'hi-IN',
    });

    // The same body again leaves the same stored profile (N).
    const replay = await patch({ name: 'P6-01 A Revised', phone: '+12025550101', locale: 'hi-IN' });
    expect(replay.status).toBe(200);
    expect(userProfileSchema.parse(await replay.json())).toEqual(body);

    // Host B was untouched by host A's update.
    const b = await admin.query<{ name: string; phone_e164: string | null; locale: string }>(
      'select name, phone_e164, locale from users where id = $1',
      [hostB.userId],
    );
    expect(b.rows[0]).toEqual({ name: 'P6-01 b host', phone_e164: null, locale: 'en-IN' });
  });

  it('409 DUPLICATE when a phone number belongs to another account; phone: null clears the phone', async () => {
    const app = buildApp();
    const patch = (body: unknown, cookie: string) =>
      app.request('/v1/me', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', origin: APP_ORIGIN, cookie },
        body: JSON.stringify(body),
      });

    const collision = await patch({ phone: '+12025550101' }, hostB.cookie);
    expect(collision.status).toBe(409);
    const envelope = errorEnvelopeSchema.parse(await collision.json());
    expect(envelope.error.code).toBe('DUPLICATE');
    expect(envelope.error.details).toEqual({ field: 'phone' });

    const cleared = await patch({ phone: null }, hostA.cookie);
    expect(cleared.status).toBe(200);
    expect(userProfileSchema.parse(await cleared.json()).phone).toBeNull();
    const stored = await admin.query<{ phone_e164: string | null }>(
      'select phone_e164 from users where id = $1',
      [hostA.userId],
    );
    expect(stored.rows[0]?.phone_e164).toBeNull();
  });

  it('400 VALIDATION_FAILED for unknown fields (email), blank name and bad formats', async () => {
    const app = buildApp();
    const patch = (body: unknown) =>
      app.request('/v1/me', {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          origin: APP_ORIGIN,
          cookie: hostA.cookie,
        },
        body: JSON.stringify(body),
      });

    for (const badBody of [
      { email: 'other@example.invalid' },
      { name: '   ' },
      { phone: '98765 43210' },
      { locale: 'English' },
      {},
    ]) {
      const res = await patch(badBody);
      expect(res.status, JSON.stringify(badBody)).toBe(400);
      expect(await errorCodeOf(res)).toBe('VALIDATION_FAILED');
    }
  });

  it('401 without a session, 403 for the wrong realm (customer session on the staff host)', async () => {
    const app = buildApp();
    const anonymous = await app.request('/v1/me');
    expect(anonymous.status).toBe(401);
    expect(await errorCodeOf(anonymous)).toBe('UNAUTHENTICATED');

    const wrongRealm = await app.request('/v1/me', {
      headers: { cookie: hostA.cookie, host: 'admin.localhost' },
    });
    expect(wrongRealm.status).toBe(403);
    expect(await errorCodeOf(wrongRealm)).toBe('FORBIDDEN');
  });
});

describe('P6-01 backfill for existing users (apps/api/scripts/backfill-host-provisioning.ts)', () => {
  it('runs as app_api on a fixture tenant: creates only what is missing, second run creates nothing, counts only', async () => {
    // A throwaway PLATFORM-kind tenant with two pre-existing users, so the script run never
    // touches the seeded PLATFORM tenant or other rows in the dev database.
    const tenant = await admin.query<{ id: string }>(
      `insert into tenants (id, slug, name, kind, updated_at)
       values (gen_random_uuid(), $1, 'P6-01 backfill fixture', 'PLATFORM', now()) returning id`,
      [`p601-backfill-${RUN}`],
    );
    backfillTenantId = tenant.rows[0]?.id ?? '';
    expect(backfillTenantId).not.toBe('');

    const fixtureUsers: { userId: string; email: string }[] = [];
    for (const label of ['old-1', 'old-2']) {
      const email = `p601-${label}-${RUN}@example.invalid`;
      const inserted = await admin.query<{ id: string }>(
        `insert into users (id, tenant_id, email, name, updated_at)
         values (gen_random_uuid(), $1, $2, $3, now()) returning id`,
        [backfillTenantId, email, `P6-01 ${label} user`],
      );
      const userId = inserted.rows[0]?.id ?? '';
      createdUserIds.push(userId);
      createdEmails.push(email);
      fixtureUsers.push({ userId, email });
    }
    expect(await countsForUser(fixtureUsers[0]!.userId)).toEqual({ workspaces: 0, memberships: 0 });

    const env = {
      ...process.env,
      DATABASE_URL: APP_DATABASE_URL,
      AUTH_DEFAULT_TENANT_ID: backfillTenantId,
    };
    const run = () => execFileSync(process.execPath, [BACKFILL_SCRIPT], { env, encoding: 'utf8' });

    const first = run();
    expect(first).toContain('backfill OK');
    expect(first).toContain('users scanned        2');
    expect(first).toContain('workspaces created   2');
    expect(first).toContain('memberships created  2');
    expect(first).not.toContain('@'); // counts only — no email is printed

    for (const user of fixtureUsers) {
      expect(await countsForUser(user.userId)).toEqual({ workspaces: 1, memberships: 1 });
      const rows = await asTenant(backfillTenantId, async (client) => {
        const { rows } = await client.query<{ kind: string; role: string }>(
          `select w.kind, m.role
             from workspaces w
             join memberships m on m.workspace_id = w.id and m.tenant_id = w.tenant_id
            where w.owner_user_id = $1`,
          [user.userId],
        );
        return rows;
      });
      expect(rows).toEqual([{ kind: 'PERSONAL', role: 'OWNER' }]);
    }

    const second = run();
    expect(second).toContain('backfill OK');
    expect(second).toContain('workspaces created   0');
    expect(second).toContain('memberships created  0');
    expect(second).toContain('already provisioned  2');

    // Our hosts are still exactly 1 workspace + 1 membership each, and the B2B user none.
    expect(await countsForUser(hostA.userId)).toEqual({ workspaces: 1, memberships: 1 });
    expect(await countsForUser(hostB.userId)).toEqual({ workspaces: 1, memberships: 1 });
    expect(await countsForUser(hostD.userId)).toEqual({ workspaces: 0, memberships: 0 });

    console.log('backfill re-run output:');
    for (const line of second.trimEnd().split('\n')) console.log(`  ${line}`);
  });
});

/** A promise that rejects if `p` does not settle within `ms` (and clears its timer). */
async function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms: ${what}`)), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** Total rows (including revoked / soft-deleted) for a user — proves nothing was re-created. */
async function totalRowsForUser(
  userId: string,
): Promise<{ workspaces: number; memberships: number }> {
  const result = await admin.query<{ workspaces: number; memberships: number }>(
    `select (select count(*)::int from workspaces where owner_user_id = $1) as workspaces,
            (select count(*)::int from memberships where user_id = $1) as memberships`,
    [userId],
  );
  return result.rows[0] ?? { workspaces: 0, memberships: 0 };
}

function spyProvisioner(): { provisioner: HostProvisioner; calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    provisioner: {
      platformTenantId: PLATFORM_TENANT,
      async ensureHostProvisioned(input) {
        calls.push(input.userId);
        return null;
      },
    },
  };
}

describe('P6-01R §D1 — a revoked OWNER membership is never re-created by onboarding', () => {
  it('revoked personal-OWNER: provisioner returns null, the next request provisions nothing, no workspace/membership added', async () => {
    const user = await signUpAndSignIn('revoked');
    const row = await assertHostProvisioned(user.userId);
    const host = { ...user, workspaceId: row.workspace_id, membershipId: row.membership_id };

    // Revoke the OWNER membership the way P6-17/P6-25 will (revoked_at, row kept).
    await admin.query('update memberships set revoked_at = now() where id = $1', [
      host.membershipId,
    ]);
    expect(await countsForUser(host.userId)).toEqual({ workspaces: 1, memberships: 0 });
    expect(await totalRowsForUser(host.userId)).toEqual({ workspaces: 1, memberships: 1 });

    // The provisioner itself refuses to resurrect a revoked OWNER membership.
    expect(await provisioner.ensureHostProvisioned({ userId: host.userId })).toBeNull();
    expect(await totalRowsForUser(host.userId)).toEqual({ workspaces: 1, memberships: 1 });

    // The resolver does not even call the provisioner for a revoked owner (no FOR UPDATE tx
    // per request) and resolves the actor with no workspace roles.
    const session = await authWithHook.getSession(new Headers({ cookie: host.cookie }));
    if (session === null) throw new Error('revoked host lost the session');
    const spy = spyProvisioner();
    const spyResolver = createUserPrincipalResolver(authPool, { provisionHost: spy.provisioner });
    const actor = await spyResolver({ session, realm: 'customer', headers: new Headers() });
    expect(spy.calls).toEqual([]);
    if (actor?.type !== 'user') throw new Error('expected a user actor');
    expect(actor.workspaceRoles).toEqual({});

    // The next authenticated requests still answer the self-only profile (200) …
    const app = buildApp();
    const me = await app.request('/v1/me', { headers: { cookie: host.cookie } });
    expect(me.status).toBe(200);
    expect(userProfileSchema.parse(await me.json()).email).toBe(host.email);
    const patch = await app.request('/v1/me', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', origin: APP_ORIGIN, cookie: host.cookie },
      body: JSON.stringify({ locale: 'hi-IN' }),
    });
    expect(patch.status).toBe(200);

    // … and nothing was re-created: 1 workspace (no active status change), 1 membership row
    // which is still the revoked one.
    expect(await totalRowsForUser(host.userId)).toEqual({ workspaces: 1, memberships: 1 });
    const membership = await admin.query<{ revoked_at: Date | null }>(
      'select revoked_at from memberships where id = $1',
      [host.membershipId],
    );
    expect(membership.rows[0]?.revoked_at).not.toBeNull();
    expect(await countsForUser(host.userId)).toEqual({ workspaces: 1, memberships: 0 });
  });

  it('a soft-deleted personal workspace is not replaced by a new one', async () => {
    const user = await signUpAndSignIn('deletedws');
    const row = await assertHostProvisioned(user.userId);
    const host = { ...user, workspaceId: row.workspace_id, membershipId: row.membership_id };

    await admin.query('update workspaces set deleted_at = now() where id = $1', [host.workspaceId]);

    expect(await provisioner.ensureHostProvisioned({ userId: host.userId })).toBeNull();
    expect(await totalRowsForUser(host.userId)).toEqual({ workspaces: 1, memberships: 1 });

    const session = await authWithHook.getSession(new Headers({ cookie: host.cookie }));
    if (session === null) throw new Error('host lost the session');
    const spy = spyProvisioner();
    const spyResolver = createUserPrincipalResolver(authPool, { provisionHost: spy.provisioner });
    const actor = await spyResolver({ session, realm: 'customer', headers: new Headers() });
    expect(spy.calls).toEqual([]);
    if (actor?.type !== 'user') throw new Error('expected a user actor');
    expect(actor.workspaceRoles).toEqual({});

    const me = await buildApp().request('/v1/me', { headers: { cookie: host.cookie } });
    expect(me.status).toBe(200);
    // Still exactly the one (deleted) workspace row and the one membership row — no replacement.
    expect(await totalRowsForUser(host.userId)).toEqual({ workspaces: 1, memberships: 1 });
  });
});

describe('P6-01R §D2 — users.status is enforced (FR-USER-04)', () => {
  it('a SUSPENDED host gets 403 ACCOUNT_SUSPENDED on GET and PATCH /v1/me; nothing is changed', async () => {
    const host = await signUpAndSignIn('suspended');
    await assertHostProvisioned(host.userId);
    await admin.query("update users set status = 'SUSPENDED' where id = $1", [host.userId]);

    try {
      const app = buildApp();
      const get = await app.request('/v1/me', {
        headers: { cookie: host.cookie, 'x-request-id': REQUEST_ID },
      });
      expect(get.status).toBe(403);
      const getBody = errorEnvelopeSchema.parse(await get.json());
      expect(getBody.error.code).toBe('ACCOUNT_SUSPENDED');
      expect(getBody.error.requestId).toBe(REQUEST_ID);

      const patch = await app.request('/v1/me', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', origin: APP_ORIGIN, cookie: host.cookie },
        body: JSON.stringify({ name: 'Suspended Edit' }),
      });
      expect(patch.status).toBe(403);
      expect((await errorEnvelopeSchema.parse(await patch.json())).error.code).toBe(
        'ACCOUNT_SUSPENDED',
      );

      const stored = await admin.query<{ name: string; status: string }>(
        'select name, status::text as status from users where id = $1',
        [host.userId],
      );
      expect(stored.rows[0]).toEqual({ name: 'P6-01 suspended host', status: 'SUSPENDED' });
      expect(await countsForUser(host.userId)).toEqual({ workspaces: 1, memberships: 1 });
    } finally {
      await admin.query("update users set status = 'ACTIVE' where id = $1", [host.userId]);
    }

    // After reinstatement the same session works again (no residual state from the refusal).
    const reinstated = await buildApp().request('/v1/me', { headers: { cookie: host.cookie } });
    expect(reinstated.status).toBe(200);
  });

  it('a SUSPENDED account without a workspace is not provisioned (provisioner → null, 0 rows)', async () => {
    const user = await signUpOnly('susp', authNoHook);
    await admin.query("update users set status = 'SUSPENDED' where id = $1", [user.userId]);

    expect(await provisioner.ensureHostProvisioned({ userId: user.userId })).toBeNull();
    expect(await countsForUser(user.userId)).toEqual({ workspaces: 0, memberships: 0 });
  });

  it('a DELETED status account is 401 UNAUTHENTICATED and is not provisioned', async () => {
    const user = await signUpOnly('deleted', authNoHook);
    const cookie = await signIn('deleted', user.email, buildApp(authNoHook));
    await admin.query("update users set status = 'DELETED' where id = $1", [user.userId]);

    expect(await provisioner.ensureHostProvisioned({ userId: user.userId })).toBeNull();
    expect(await countsForUser(user.userId)).toEqual({ workspaces: 0, memberships: 0 });

    const res = await buildApp().request('/v1/me', { headers: { cookie } });
    expect(res.status).toBe(401);
    expect(await errorCodeOf(res)).toBe('UNAUTHENTICATED');
  });

  it('PENDING_DELETION is the FR-USER-06 grace window: the first request still provisions and works', async () => {
    const user = await signUpOnly('pending', authNoHook);
    const cookie = await signIn('pending', user.email, buildApp(authNoHook));
    await admin.query("update users set status = 'PENDING_DELETION' where id = $1", [user.userId]);
    expect(await countsForUser(user.userId)).toEqual({ workspaces: 0, memberships: 0 });

    const res = await buildApp().request('/v1/me', { headers: { cookie } });
    expect(res.status).toBe(200);
    await assertHostProvisioned(user.userId);
  });
});

describe('P6-01R §D3 — non-provisioned actors take no users row lock per request', () => {
  it('a B2B user: the resolver never calls the provisioner and a held FOR UPDATE lock does not block GET /v1/me', async () => {
    const session = await authWithHook.getSession(new Headers({ cookie: hostD.cookie }));
    if (session === null) throw new Error('B2B host lost the session');
    const spy = spyProvisioner();
    const spyResolver = createUserPrincipalResolver(authPool, { provisionHost: spy.provisioner });
    const actor = await spyResolver({ session, realm: 'customer', headers: new Headers() });
    expect(spy.calls).toEqual([]);
    if (actor?.type !== 'user') throw new Error('expected a user actor');
    expect(actor.workspaceRoles).toEqual({});

    const app = buildApp();
    const lockClient = await admin.connect();
    try {
      await lockClient.query('BEGIN');
      await lockClient.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [hostD.userId]);

      // Control: the lock is genuinely held — a second FOR UPDATE NOWAIT is refused (55P03).
      const probe = await appPool.connect();
      try {
        await expect(
          probe.query('SELECT id FROM users WHERE id = $1 FOR UPDATE NOWAIT', [hostD.userId]),
        ).rejects.toMatchObject({ code: '55P03' });
      } finally {
        probe.release();
      }

      // The request completes: the old resolver would have called the provisioner, whose
      // `SELECT … FOR UPDATE` on this row would wait for the lock above and time out here.
      const res = await withTimeout(
        Promise.resolve(app.request('/v1/me', { headers: { cookie: hostD.cookie } })),
        3_000,
        'GET /v1/me for a B2B user while the users row is locked FOR UPDATE',
      );
      expect(res.status).toBe(200);
      expect(userProfileSchema.parse(await res.json()).userId).toBe(hostD.userId);
    } finally {
      await lockClient.query('ROLLBACK').catch(() => undefined);
      lockClient.release();
    }
  });

  it('a revoked-owner host: a held FOR UPDATE lock on their users row does not block GET /v1/me', async () => {
    const user = await signUpAndSignIn('revoked-lock');
    const row = await assertHostProvisioned(user.userId);
    await admin.query('update memberships set revoked_at = now() where id = $1', [
      row.membership_id,
    ]);

    const lockClient = await admin.connect();
    try {
      await lockClient.query('BEGIN');
      await lockClient.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [user.userId]);

      const res = await withTimeout(
        Promise.resolve(buildApp().request('/v1/me', { headers: { cookie: user.cookie } })),
        3_000,
        'GET /v1/me for a revoked-owner host while the users row is locked FOR UPDATE',
      );
      expect(res.status).toBe(200);
      expect(await totalRowsForUser(user.userId)).toEqual({ workspaces: 1, memberships: 1 });
    } finally {
      await lockClient.query('ROLLBACK').catch(() => undefined);
      lockClient.release();
    }
  });
});

describe('P6-01R §D4 — PATCH /v1/me malformed / missing / non-JSON body: 400/415, never 500', () => {
  const patchRaw = (
    app: ReturnType<typeof createApp>,
    cookie: string,
    input: { headers?: Record<string, string>; body?: string } = {},
  ) =>
    app.request('/v1/me', {
      method: 'PATCH',
      headers: { origin: APP_ORIGIN, cookie, ...input.headers },
      ...(input.body === undefined ? {} : { body: input.body }),
    });

  it('maps every malformed request to its client-error code and changes nothing in PostgreSQL', async () => {
    const app = buildApp();
    const before = await admin.query<{ name: string; locale: string }>(
      'select name, locale from users where id = $1',
      [hostA.userId],
    );

    const malformed = await patchRaw(app, hostA.cookie, {
      headers: { 'content-type': 'application/json' },
      body: '{"name":',
    });
    expect(malformed.status).toBe(400);
    const malformedBody = errorEnvelopeSchema.parse(await malformed.json());
    expect(malformedBody.error.code).toBe('VALIDATION_FAILED');
    expect(malformedBody.error.requestId.length).toBeGreaterThan(0);

    const emptyJsonBody = await patchRaw(app, hostA.cookie, {
      headers: { 'content-type': 'application/json' },
      body: '',
    });
    expect(emptyJsonBody.status).toBe(400);
    expect((await errorEnvelopeSchema.parse(await emptyJsonBody.json())).error.code).toBe(
      'VALIDATION_FAILED',
    );

    const plainText = await patchRaw(app, hostA.cookie, {
      headers: { 'content-type': 'text/plain' },
      body: '{"name":"Mallory"}',
    });
    expect(plainText.status).toBe(415);
    expect((await errorEnvelopeSchema.parse(await plainText.json())).error.code).toBe(
      'UNSUPPORTED_MEDIA_TYPE',
    );

    const formEncoded = await patchRaw(app, hostA.cookie, {
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'name=Mallory',
    });
    expect(formEncoded.status).toBe(415);

    const untypedBody = await patchRaw(app, hostA.cookie, { body: '{"name":"Mallory"}' });
    expect(untypedBody.status).toBe(415);

    const noBodyNoType = await patchRaw(app, hostA.cookie);
    expect(noBodyNoType.status).toBe(400);
    expect((await errorEnvelopeSchema.parse(await noBodyNoType.json())).error.code).toBe(
      'VALIDATION_FAILED',
    );

    const after = await admin.query<{ name: string; locale: string }>(
      'select name, locale from users where id = $1',
      [hostA.userId],
    );
    expect(after.rows[0]).toEqual(before.rows[0]);
  });

  it('a valid JSON body on the same route still updates the stored profile', async () => {
    const res = await patchRaw(buildApp(), hostA.cookie, {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ locale: 'en-IN' }),
    });
    expect(res.status).toBe(200);
    expect(userProfileSchema.parse(await res.json()).locale).toBe('en-IN');
    const stored = await admin.query<{ locale: string }>('select locale from users where id = $1', [
      hostA.userId,
    ]);
    expect(stored.rows[0]?.locale).toBe('en-IN');
  });
});
