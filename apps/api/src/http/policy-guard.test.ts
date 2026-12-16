import {
  FixedClock,
  STEP_UP_MAX_AGE_MS,
  idOf,
  type Actor,
  type EventId,
  type TenantId,
  type WorkspaceId,
  type WorkspaceRole,
} from '@inv/core';
import { errorEnvelopeSchema, eventDetailSchema, type EventDetail } from '@inv/contracts';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { AuthHandler, AuthSessionSnapshot } from '../auth/server.ts';
import { registerErrorHandling } from './errors.ts';
import type { Logger, LogFields } from './logger.ts';
import { createPolicyGuard, type PrincipalResolver } from './policy-guard.ts';
import type { ApiEnv } from './types.ts';
import type { EventRepository } from '../modules/events/repository.ts';

/**
 * P5-09 enforcement-point tests: the single guard reads context (`tenant`, `actor`, `realm`,
 * ownership lookup) and refuses with the registry's error code. No route re-implements a check.
 *
 * These run with a stub auth handler and an injected principal resolver + ownership lookup —
 * the same `createApp` the process runs, with the seams `CreateAppOptions` exposes. The real
 * PostgreSQL session/principal path is exercised by `tests/integration/auth-flows.integration.test.ts`.
 */

const NOW = new Date('2026-12-14T00:00:00Z');
const clock = new FixedClock(NOW);

const T1 = idOf<'TenantId'>('01900000-0000-7000-8000-000000000001');
const T2 = idOf<'TenantId'>('01900000-0000-7000-8000-000000000002');
const W1 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000201');
const W2 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000202');
const W3 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000203');
const E1 = idOf<'EventId'>('01900000-0000-7000-8000-000000000501');
const E2 = idOf<'EventId'>('01900000-0000-7000-8000-000000000502');
const E3 = idOf<'EventId'>('01900000-0000-7000-8000-000000000503');

function sessionOf(id: string, tenantId: string, email: string, name: string): AuthSessionSnapshot {
  return {
    user: { id, email, name, emailVerified: true, tenantId },
    session: { id: `sess-${id}`, expiresAt: new Date('2026-12-21T00:00:00Z') },
  };
}

const SESSIONS: Readonly<Record<string, AuthSessionSnapshot>> = {
  alice: sessionOf('alice', T1, 'alice@example.invalid', 'Alice Owner'),
  bob: sessionOf('bob', T1, 'bob@example.invalid', 'Bob Owner'),
  carol: sessionOf('carol', T2, 'carol@example.invalid', 'Carol Other Tenant'),
  dave: sessionOf('dave', T1, 'dave@example.invalid', 'Dave Viewer'),
  staff: sessionOf('staff', T1, 'staff@example.invalid', 'Staff Admin'),
};

function stubAuth(): AuthHandler {
  return {
    handler: async () => new Response(null, { status: 404 }),
    getSession: async (headers) => {
      const cookie = headers.get('cookie') ?? '';
      const match = /(?:^|;\s*)sid=([^;]+)/.exec(cookie);
      const key = match?.[1];
      return key === undefined ? null : (SESSIONS[key] ?? null);
    },
  };
}

const W1_OWNER: WorkspaceRole = 'owner';
const W2_OWNER: WorkspaceRole = 'owner';
const W3_OWNER: WorkspaceRole = 'owner';

const PRINCIPALS: Readonly<Record<string, Actor>> = {
  alice: {
    type: 'user',
    userId: idOf<'UserId'>('alice'),
    tenantId: T1,
    workspaceRoles: { [W1]: W1_OWNER },
  },
  bob: {
    type: 'user',
    userId: idOf<'UserId'>('bob'),
    tenantId: T1,
    workspaceRoles: { [W2]: W2_OWNER },
  },
  carol: {
    type: 'user',
    userId: idOf<'UserId'>('carol'),
    tenantId: T2,
    workspaceRoles: { [W3]: W3_OWNER },
  },
  dave: {
    type: 'user',
    userId: idOf<'UserId'>('dave'),
    tenantId: T1,
    workspaceRoles: { [W1]: 'viewer' },
  },
  staff: {
    type: 'staff',
    staffId: idOf<'UserId'>('staff'),
    roles: ['admin'],
    mfa: true,
    stepUpAt: NOW,
  },
};

const resolvePrincipal: PrincipalResolver = async ({ session }) =>
  PRINCIPALS[session.user.id] ?? null;

const EVENTS = new Map<
  string,
  { tenantId: TenantId; workspaceId: WorkspaceId; eventId: EventId; ownerId: string }
>([
  [E1, { tenantId: T1, workspaceId: W1, eventId: E1, ownerId: 'alice' }],
  [E2, { tenantId: T1, workspaceId: W2, eventId: E2, ownerId: 'bob' }],
  [E3, { tenantId: T2, workspaceId: W3, eventId: E3, ownerId: 'carol' }],
]);

interface CapturedLog {
  readonly level: 'info' | 'warn' | 'error';
  readonly message: string;
  readonly fields: LogFields | undefined;
}

function capturingLogger(): { logger: Logger; entries: CapturedLog[] } {
  const entries: CapturedLog[] = [];
  const push = (level: CapturedLog['level']) => (message: string, fields?: LogFields) => {
    entries.push({ level, message, fields });
  };
  return {
    entries,
    logger: { info: push('info'), warn: push('warn'), error: push('error') },
  };
}

/**
 * P6-02: the events repository seam the routes now use. The policy tests only need the
 * ownership lookup + the GET detail body; every write method is unreachable here and throws.
 */
function fakeEventRepository(): EventRepository {
  const ownerUuid = '01900000-0000-7000-8000-0000000001a1';
  const detailFor = (eventId: string): EventDetail | null => {
    const found = EVENTS.get(eventId);
    if (found === undefined) return null;
    return {
      eventId: found.eventId,
      workspaceId: found.workspaceId,
      ownerUserId: ownerUuid,
      slug: 'test-event',
      title: 'Test Event',
      type: 'wedding',
      childEvent: false,
      timezone: 'Asia/Kolkata',
      startsAt: '2026-12-12T14:00:00.000Z',
      endsAt: null,
      status: 'DRAFT',
      language: 'en',
      lockVersion: 0,
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
      venue: null,
      readiness: {
        items: [
          { key: 'venue', done: false },
          { key: 'ceremonies', done: false },
        ],
        ready: false,
      },
    };
  };
  const unreachable = async (): Promise<never> => {
    throw new Error('not used by the policy-guard tests');
  };
  return {
    loadCreateWorkspaceResource: async () => null,
    loadEventResource: async (eventId) => {
      const found = EVENTS.get(eventId);
      if (found === undefined) return null;
      return { type: 'event', id: found.eventId, ...found };
    },
    getEventDetail: async ({ eventId }) => {
      const detail = detailFor(eventId);
      return detail === null ? null : { event: detail, etag: '"0"' };
    },
    createEvent: unreachable,
    listEvents: unreachable,
    updateEvent: unreachable,
    archiveEvent: unreachable,
    getLinkLifetime: unreachable,
    getCalendar: unreachable,
  };
}

function buildApp() {
  const capture = capturingLogger();
  const app = createApp({
    clock,
    logger: capture.logger,
    settings: null,
    auth: stubAuth(),
    resolvePrincipal,
    events: fakeEventRepository(),
  });
  return { app, logs: capture.logger, entries: capture.entries };
}

function cookieHeader(sid: string): string {
  return `sid=${sid}`;
}

async function errorCodeOf(res: Response): Promise<string> {
  const body = errorEnvelopeSchema.parse(await res.json());
  return body.error.code;
}

describe('protected example GET /v1/events/{eventId} — the policy guard in front', () => {
  it('401 UNAUTHENTICATED without a session, in the Bible §9 envelope with X-Request-Id', async () => {
    const { app } = buildApp();
    const res = await app.request(`/v1/events/${E1}`);

    expect(res.status).toBe(401);
    expect(await errorCodeOf(res)).toBe('UNAUTHENTICATED');
    expect(res.headers.get('x-request-id')).toBeTruthy();
  });

  it('200 for the workspace owner on their own event', async () => {
    const { app } = buildApp();
    const res = await app.request(`/v1/events/${E1}`, {
      headers: { cookie: cookieHeader('alice') },
    });

    expect(res.status).toBe(200);
    // P6-02: the events module replaced the P5-09 example body with the full event detail.
    expect(eventDetailSchema.parse(await res.json()).eventId).toBe(E1);
  });

  it('403 FORBIDDEN for the wrong tenant (owner from another tenant)', async () => {
    const { app, entries } = buildApp();
    const res = await app.request(`/v1/events/${E3}`, {
      headers: { cookie: cookieHeader('alice') },
    });

    expect(res.status).toBe(403);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('FORBIDDEN');
    expect(body.error.details).toBeUndefined();
    expect(body.error.requestId).toBe(res.headers.get('x-request-id'));

    const denied = entries.find((entry) => entry.message === 'policy.denied');
    expect(denied?.fields).toMatchObject({ action: 'event:read', reason: 'denied:other_tenant' });
  });

  it('403 FORBIDDEN for another event in the same tenant', async () => {
    const { app } = buildApp();
    const res = await app.request(`/v1/events/${E2}`, {
      headers: { cookie: cookieHeader('alice') },
    });

    expect(res.status).toBe(403);
    expect(await errorCodeOf(res)).toBe('FORBIDDEN');
  });

  it('403 FORBIDDEN for a viewer of the same workspace (role cell is deny)', async () => {
    const { app } = buildApp();
    const res = await app.request(`/v1/events/${E1}`, {
      headers: { cookie: cookieHeader('dave') },
    });

    expect(res.status).toBe(403);
    expect(await errorCodeOf(res)).toBe('FORBIDDEN');
  });

  it('403 FORBIDDEN for the wrong realm (a customer session on the staff host)', async () => {
    const { app, entries } = buildApp();
    const res = await app.request(`/v1/events/${E1}`, {
      headers: { cookie: cookieHeader('alice'), host: 'admin.localhost' },
    });

    expect(res.status).toBe(403);
    expect(await errorCodeOf(res)).toBe('FORBIDDEN');
    const denied = entries.find((entry) => entry.message === 'policy.denied');
    expect(denied?.fields).toMatchObject({ action: 'event:read', reason: 'wrong_realm' });
  });

  it('403 FORBIDDEN for a staff admin on the customer event route (role not granted)', async () => {
    const { app } = buildApp();
    const res = await app.request(`/v1/events/${E1}`, {
      headers: { cookie: cookieHeader('staff'), host: 'admin.localhost' },
    });

    expect(res.status).toBe(403);
    expect(await errorCodeOf(res)).toBe('FORBIDDEN');
  });

  it('404 NOT_FOUND for an unknown event (uniform, after the guard let the actor through)', async () => {
    const { app } = buildApp();
    const res = await app.request('/v1/events/does-not-exist', {
      headers: { cookie: cookieHeader('alice') },
    });

    expect(res.status).toBe(404);
    expect(await errorCodeOf(res)).toBe('NOT_FOUND');
  });
});

describe('GET /v1/auth/session — the auth endpoint that needs the policy', () => {
  it('200 for the customer session on the customer host', async () => {
    const { app } = buildApp();
    const res = await app.request('/v1/auth/session', {
      headers: { cookie: cookieHeader('alice') },
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { realm: string; user: { email: string } };
    expect(body.realm).toBe('customer');
    expect(body.user.email).toBe('alice@example.invalid');
  });

  it('403 FORBIDDEN when the customer session calls through the staff realm (wrong realm)', async () => {
    const { app } = buildApp();
    const res = await app.request('/v1/auth/session', {
      headers: { cookie: cookieHeader('alice'), host: 'admin.localhost' },
    });

    expect(res.status).toBe(403);
    expect(await errorCodeOf(res)).toBe('FORBIDDEN');
  });

  it('401 UNAUTHENTICATED without a session', async () => {
    const { app } = buildApp();
    const res = await app.request('/v1/auth/session');

    expect(res.status).toBe(401);
    expect(await errorCodeOf(res)).toBe('UNAUTHENTICATED');
  });

  it('never logs a cookie, token or email in the deny line', async () => {
    const { app, entries } = buildApp();
    await app.request('/v1/auth/session', { headers: { cookie: cookieHeader('alice') } });
    await app.request(`/v1/events/${E3}`, { headers: { cookie: cookieHeader('alice') } });

    const denyLines = entries.filter((entry) => entry.message === 'policy.denied');
    expect(denyLines.length).toBeGreaterThan(0);
    const serialised = JSON.stringify(denyLines);
    expect(serialised).not.toContain('alice@example.invalid');
    expect(serialised).not.toContain('sid=alice');
  });
});

describe('guard requirements: step-up (SC-16) and X-Access-Reason (SC-23)', () => {
  function standaloneApp(actor: Actor) {
    const capture = capturingLogger();
    const app = new Hono<ApiEnv>();
    app.use('*', async (c, next) => {
      c.set('requestId', '01900000-0000-7000-8000-0000000009aa');
      await next();
    });
    const guard = createPolicyGuard({
      clock,
      logger: capture.logger,
      auth: stubAuth(),
      resolvePrincipal: async () => actor,
    });
    app.use(
      '/protected',
      guard({
        action: 'events.suspend',
        resource: () => ({
          type: 'event',
          id: E1,
          tenantId: T1,
          workspaceId: W1,
          eventId: E1,
          ownerId: 'alice',
        }),
      }),
    );
    app.get('/protected', (c) => c.json({ suspended: true }));
    registerErrorHandling(app, {
      logger: capture.logger,
      newRequestId: () => '01900000-0000-7000-8000-0000000009ab',
    });
    return app;
  }

  const staffHeaders = { cookie: cookieHeader('alice'), host: 'admin.localhost' };

  it('401 STEP_UP_REQUIRED when the staff admin has no step-up', async () => {
    const actor: Actor = {
      type: 'staff',
      staffId: idOf<'UserId'>('staff'),
      roles: ['admin'],
      mfa: true,
    };
    const res = await standaloneApp(actor).request('/protected', { headers: staffHeaders });
    expect(res.status).toBe(401);
    expect(await errorCodeOf(res)).toBe('STEP_UP_REQUIRED');
  });

  it('401 STEP_UP_REQUIRED when the step-up is older than the window', async () => {
    const actor: Actor = {
      type: 'staff',
      staffId: idOf<'UserId'>('staff'),
      roles: ['admin'],
      mfa: true,
      stepUpAt: new Date(NOW.getTime() - STEP_UP_MAX_AGE_MS - 1),
    };
    const res = await standaloneApp(actor).request('/protected', { headers: staffHeaders });
    expect(res.status).toBe(401);
    expect(await errorCodeOf(res)).toBe('STEP_UP_REQUIRED');
  });

  it('403 ACCESS_REASON_REQUIRED without X-Access-Reason, 200 with it', async () => {
    const actor: Actor = {
      type: 'staff',
      staffId: idOf<'UserId'>('staff'),
      roles: ['admin'],
      mfa: true,
      stepUpAt: NOW,
    };
    const app = standaloneApp(actor);

    const refused = await app.request('/protected', { headers: staffHeaders });
    expect(refused.status).toBe(403);
    expect(await errorCodeOf(refused)).toBe('ACCESS_REASON_REQUIRED');

    const allowed = await app.request('/protected', {
      headers: { ...staffHeaders, 'X-Access-Reason': 'risk case 12' },
    });
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toEqual({ suspended: true });
  });
});
