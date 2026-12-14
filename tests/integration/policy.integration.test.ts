import { randomUUID } from 'node:crypto';
import { createApp } from '@inv/api';
import { errorEnvelopeSchema, eventReadExampleResponseSchema } from '@inv/contracts';
import { SystemClock, idOf, type ResourceRef } from '@inv/core';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createUserPrincipalResolver } from '../../apps/api/src/auth/principal.ts';
import { createAuthServer, type AuthHandler } from '../../apps/api/src/auth/server.ts';
import { createNullLogger } from '../../apps/api/src/http/logger.ts';

/**
 * P5-09 — the policy guard on the real stack.
 *
 * PostgreSQL 17.12 `ih_p505` (migrations 001–003 + seed) and `app_api` only: Better Auth
 * mints a real session, `createUserPrincipalResolver` reads the user's membership through the
 * RLS-protected `memberships` table with the transaction-local `app.tenant_id` (the exact
 * resolver `serve.ts` wires), and the single guard on `GET /v1/events/{eventId}` answers the
 * policy decision. Synthetic data only; the workspace and the user are removed in afterAll.
 */

const ADMIN_DATABASE_URL =
  process.env['ADMIN_DATABASE_URL'] ?? 'postgresql://app_dev@127.0.0.1:5432/ih_p505';
const APP_DATABASE_URL =
  process.env['APP_DATABASE_URL'] ?? 'postgresql://app_api@127.0.0.1:5432/ih_p505';
const PLATFORM_TENANT = '01900000-0000-7000-8000-000000000001';
const OTHER_TENANT = '01900000-0000-7000-8000-000000000002';
/** Test-only value, never a deployment secret. */
const TEST_AUTH_SECRET = 'integration-test-secret-0123456789abcdef';
const APP_ORIGIN = 'http://app.localhost';
const RUN = Date.now().toString(36);
const PASSWORD = 'test-only-password-1';

let admin: Pool;
let authPool: Pool;
let auth: AuthHandler;
let cookie = '';
let userId = '';
let workspaceId = '';
let ownEventId = '';
let otherTenantEventId = '';
const eventResources = new Map<string, ResourceRef>();

function buildApp() {
  return createApp({
    clock: new SystemClock(),
    logger: createNullLogger(),
    settings: null,
    probes: {},
    auth,
    resolvePrincipal: createUserPrincipalResolver(authPool),
    eventResource: async (eventId) => eventResources.get(eventId) ?? null,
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

beforeAll(async () => {
  admin = new Pool({ connectionString: ADMIN_DATABASE_URL, max: 2 });
  await admin.query('select 1');
  authPool = new Pool({ connectionString: APP_DATABASE_URL, max: 3 });

  auth = createAuthServer({
    pool: authPool,
    secret: TEST_AUTH_SECRET,
    baseUrl: APP_ORIGIN,
    trustedOrigins: [APP_ORIGIN],
    defaultTenantId: PLATFORM_TENANT,
  });
  const bootstrap = buildApp();
  const email = `policy-${RUN}@example.invalid`;

  const signup = await post(bootstrap, '/v1/auth/sign-up/email', {
    email,
    password: PASSWORD,
    name: 'Policy IT Host',
  });
  expect(signup.status).toBe(202);

  const signin = await post(bootstrap, '/v1/auth/sign-in/email', { email, password: PASSWORD });
  expect(signin.status).toBe(200);
  const raw = signin.headers.getSetCookie().find((value) => value.startsWith('__Host-ws_session='));
  if (raw === undefined) throw new Error('sign-in set no __Host-ws_session cookie');
  cookie = raw.split(';')[0] ?? '';
  expect(cookie.length).toBeGreaterThan('__Host-ws_session='.length);

  const user = await admin.query<{ id: string }>('select id from users where email = $1', [email]);
  userId = user.rows[0]?.id ?? '';
  expect(userId).not.toBe('');

  // A personal workspace + OWNER membership for this synthetic user. `app_api` cannot see
  // this row without the tenant context the resolver sets; the guard's resolver reads it.
  const workspace = await admin.query<{ id: string }>(
    `insert into workspaces (id, tenant_id, kind, name, owner_user_id, created_at, updated_at)
     values (gen_random_uuid(), $1, 'PERSONAL', $2, $3, now(), now()) returning id`,
    [PLATFORM_TENANT, `Policy IT ${RUN}`, userId],
  );
  workspaceId = workspace.rows[0]?.id ?? '';
  expect(workspaceId).not.toBe('');
  await admin.query(
    `insert into memberships (id, tenant_id, workspace_id, user_id, role, permissions, created_at)
     values (gen_random_uuid(), $1, $2, $3, 'OWNER', '{}', now())`,
    [PLATFORM_TENANT, workspaceId, userId],
  );

  ownEventId = randomUUID();
  otherTenantEventId = randomUUID();
  eventResources.set(ownEventId, {
    type: 'event',
    id: ownEventId,
    tenantId: idOf<'TenantId'>(PLATFORM_TENANT),
    workspaceId: idOf<'WorkspaceId'>(workspaceId),
    eventId: idOf<'EventId'>(ownEventId),
    ownerId: userId,
  });
  eventResources.set(otherTenantEventId, {
    type: 'event',
    id: otherTenantEventId,
    tenantId: idOf<'TenantId'>(OTHER_TENANT),
    workspaceId: idOf<'WorkspaceId'>(randomUUID()),
    eventId: idOf<'EventId'>(otherTenantEventId),
    ownerId: randomUUID(),
  });
});

afterAll(async () => {
  try {
    await admin?.query('delete from workspaces where id = $1', [workspaceId]);
    if (userId !== '') {
      await admin.query('delete from auth_session where user_id = $1', [userId]);
      await admin.query('delete from auth_account where user_id = $1', [userId]);
      await admin.query('delete from users where id = $1', [userId]);
    }
  } finally {
    await authPool?.end();
    await admin?.end();
  }
});

describe('P5-09 policy guard on the real stack (app_api, real session, RLS membership read)', () => {
  it('the real session resolves through the guard on GET /v1/auth/session', async () => {
    const res = await buildApp().request('/v1/auth/session', { headers: { cookie } });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { realm: string; user: { id: string } };
    expect(body.realm).toBe('customer');
    expect(body.user.id).toBe(userId);
  });

  it('the OWNER membership read under RLS allows event:read on the own event → 200', async () => {
    const res = await buildApp().request(`/v1/events/${ownEventId}`, { headers: { cookie } });

    expect(res.status).toBe(200);
    expect(eventReadExampleResponseSchema.parse(await res.json())).toEqual({
      eventId: ownEventId,
    });
  });

  it('refuses another tenant’s event with 403 FORBIDDEN', async () => {
    const res = await buildApp().request(`/v1/events/${otherTenantEventId}`, {
      headers: { cookie },
    });

    expect(res.status).toBe(403);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('refuses an unauthenticated request with 401 UNAUTHENTICATED', async () => {
    const res = await buildApp().request(`/v1/events/${ownEventId}`);

    expect(res.status).toBe(401);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });
});
