import { errorEnvelopeSchema, resolveLinkResponseSchema } from '@inv/contracts';
import {
  AppError,
  FixedClock,
  idOf,
  type Actor,
  type ResourceRef,
  type TenantId,
  type WorkspaceId,
  type WorkspaceRole,
} from '@inv/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { AuthHandler, AuthSessionSnapshot } from '../auth/server.ts';
import { createNullLogger } from '../http/logger.ts';
import type { PrincipalResolver } from '../http/policy-guard.ts';
import type {
  GenerateLinksInput,
  GenerateLinksResult,
  GuestLinkInput,
  LinksRepository,
  PublicLinkInput,
  RegenerateLinkInput,
  ResolveLinkResult,
  UpdatePublicLinkInput,
} from '../modules/links/repository.ts';

/**
 * P6-06 unit tests: the seven link routes behind the one policy guard (host routes) and the
 * service guard (internal resolver), with a stub auth handler and an in-memory repository
 * (no database). The real PostgreSQL + RLS + resolver-function path is
 * `tests/integration/links.integration.test.ts`; the generated matrix is
 * `policy.matrix.test.ts`.
 */

const NOW = new Date('2026-12-16T10:00:00Z');
const clock = new FixedClock(NOW);
const SERVICE_TOKEN = 'test-internal-service-token-0001';

const T1 = idOf<'TenantId'>('01900000-0000-7000-8000-000000000001');
const T2 = idOf<'TenantId'>('01900000-0000-7000-8000-000000000002');
const W1 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000201');
const W2 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000202');
const W3 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000203');
const E1 = idOf<'EventId'>('01900000-0000-7000-8000-000000000501');
const E2 = idOf<'EventId'>('01900000-0000-7000-8000-000000000502');
const E3 = idOf<'EventId'>('01900000-0000-7000-8000-000000000503');
const G1 = '01900000-0000-7000-8000-000000000701';
const LINK = '01900000-0000-7000-8000-000000000702';
const VERSION = '01900000-0000-7000-8000-000000000601';
const REQUEST_ID = '01900000-0000-7000-8000-0000000009bb';
const IDEMPOTENCY_KEY = 'p606-idem-key-0001';
const TOKEN = '7n42DGM5Tflk9n8mt7Fhc7';

function sessionOf(id: string, tenantId: string, email: string): AuthSessionSnapshot {
  return {
    user: { id, email, name: id, emailVerified: true, tenantId },
    session: { id: `sess-${id}`, expiresAt: new Date('2026-12-21T00:00:00Z') },
  };
}

const SESSIONS: Readonly<Record<string, AuthSessionSnapshot>> = {
  alice: sessionOf('alice', T1, 'alice@example.invalid'),
  bob: sessionOf('bob', T1, 'bob@example.invalid'),
  carol: sessionOf('carol', T2, 'carol@example.invalid'),
  dave: sessionOf('dave', T1, 'dave@example.invalid'),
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

const PRINCIPALS: Readonly<Record<string, Actor>> = {
  alice: {
    type: 'user',
    userId: idOf<'UserId'>('alice'),
    tenantId: T1,
    workspaceRoles: { [W1]: 'owner' as WorkspaceRole },
  },
  bob: {
    type: 'user',
    userId: idOf<'UserId'>('bob'),
    tenantId: T1,
    workspaceRoles: { [W2]: 'owner' as WorkspaceRole },
  },
  carol: {
    type: 'user',
    userId: idOf<'UserId'>('carol'),
    tenantId: T2,
    workspaceRoles: { [W3]: 'owner' as WorkspaceRole },
  },
  dave: {
    type: 'user',
    userId: idOf<'UserId'>('dave'),
    tenantId: T1,
    workspaceRoles: { [W1]: 'viewer' as WorkspaceRole },
  },
};

const resolvePrincipal: PrincipalResolver = async ({ session }) =>
  PRINCIPALS[session.user.id] ?? null;

const EVENTS = new Map<string, { tenantId: TenantId; workspaceId: WorkspaceId; ownerId: string }>([
  [E1, { tenantId: T1, workspaceId: W1, ownerId: 'alice' }],
  [E2, { tenantId: T1, workspaceId: W2, ownerId: 'bob' }],
  [E3, { tenantId: T2, workspaceId: W3, ownerId: 'carol' }],
]);

const HOST_LINK = {
  linkId: LINK,
  url: `https://invite.invitationhub.store/aarav-weds-meher/${TOKEN}`,
  state: 'ACTIVE' as const,
  createdAt: NOW.toISOString(),
  invitationVersionId: VERSION,
};

interface FakeCalls {
  generate: GenerateLinksInput[];
  getLink: GuestLinkInput[];
  revoke: GuestLinkInput[];
  regenerate: RegenerateLinkInput[];
  getPublic: PublicLinkInput[];
  updatePublic: UpdatePublicLinkInput[];
  resolve: string[];
}

interface FakeOptions {
  readonly replayed?: boolean;
  readonly generateStatus?: 201 | 202;
  readonly generateError?: unknown;
  readonly linkError?: unknown;
  readonly resolveResult?: ResolveLinkResult;
}

function fakeRepository(options: FakeOptions = {}): {
  repository: LinksRepository;
  calls: FakeCalls;
} {
  const calls: FakeCalls = {
    generate: [],
    getLink: [],
    revoke: [],
    regenerate: [],
    getPublic: [],
    updatePublic: [],
    resolve: [],
  };
  const replayed = options.replayed === true;

  const loadEvent = async (eventId: string, actor: Actor): Promise<ResourceRef | null> => {
    if (actor.type !== 'user') return null;
    const found = EVENTS.get(eventId);
    if (found === undefined || found.tenantId !== actor.tenantId) return null;
    return {
      type: 'event',
      id: eventId,
      tenantId: found.tenantId,
      workspaceId: found.workspaceId,
      eventId: idOf<'EventId'>(eventId),
      ownerId: found.ownerId,
    };
  };

  const repository: LinksRepository = {
    loadEventResource: loadEvent,
    async generateLinks(input): Promise<GenerateLinksResult> {
      calls.generate.push(input);
      if (options.generateError !== undefined) throw options.generateError;
      const httpStatus = options.generateStatus ?? 201;
      return {
        response: httpStatus === 202 ? { generated: 0, jobId: 'job-1' } : { generated: 2 },
        httpStatus,
        replayed,
      };
    },
    async getGuestLink(input) {
      calls.getLink.push(input);
      if (options.linkError !== undefined) throw options.linkError;
      if (input.guestId !== G1) throw new AppError('NOT_FOUND');
      return HOST_LINK;
    },
    async revokeLink(input) {
      calls.revoke.push(input);
      if (options.linkError !== undefined) throw options.linkError;
      return { linkId: LINK, state: 'REVOKED', revokedAt: NOW.toISOString() };
    },
    async regenerateLink(input) {
      calls.regenerate.push(input);
      if (options.linkError !== undefined) throw options.linkError;
      return { link: HOST_LINK, replayed };
    },
    async getPublicLink(input) {
      calls.getPublic.push(input);
      return { url: null, enabled: false };
    },
    async updatePublicLink(input) {
      calls.updatePublic.push(input);
      return input.body.enabled
        ? { url: `https://invite.invitationhub.store/e/${TOKEN}`, enabled: true }
        : { url: null, enabled: false };
    },
    async resolveLink(token) {
      calls.resolve.push(token);
      if (options.resolveResult !== undefined) return options.resolveResult;
      return {
        status: 'resolved',
        body: {
          state: 'ACTIVE',
          eventId: E1,
          invitationVersionId: VERSION,
          og: {
            firstName: 'Asha',
            eventTitle: 'Aarav weds Meher',
            imageUrl: null,
            brandLine: null,
          },
          locale: 'en-IN',
          promoPageKey: null,
        },
      };
    },
  };
  return { repository, calls };
}

function buildApp(
  options: {
    repository?: LinksRepository | null;
    replayed?: boolean;
    generateStatus?: 201 | 202;
    generateError?: unknown;
    linkError?: unknown;
    resolveResult?: ResolveLinkResult;
    serviceToken?: string | null;
  } = {},
) {
  const fake = fakeRepository({
    ...(options.replayed === undefined ? {} : { replayed: options.replayed }),
    ...(options.generateStatus === undefined ? {} : { generateStatus: options.generateStatus }),
    ...(options.generateError === undefined ? {} : { generateError: options.generateError }),
    ...(options.linkError === undefined ? {} : { linkError: options.linkError }),
    ...(options.resolveResult === undefined ? {} : { resolveResult: options.resolveResult }),
  });
  const repository = options.repository === undefined ? fake.repository : options.repository;
  const app = createApp({
    clock,
    logger: createNullLogger(),
    settings: null,
    auth: stubAuth(),
    resolvePrincipal,
    links: repository,
    internalServiceToken: options.serviceToken === undefined ? SERVICE_TOKEN : options.serviceToken,
  });
  return { app, calls: fake.calls };
}

async function errorOf(res: Response) {
  const envelope = errorEnvelopeSchema.parse(await res.json());
  return envelope.error;
}

function request(
  app: ReturnType<typeof createApp>,
  path: string,
  options: {
    method?: string;
    sid?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
) {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    origin: 'http://app.localhost',
    'x-request-id': REQUEST_ID,
    ...(options.sid === undefined ? {} : { cookie: `sid=${options.sid}` }),
    ...options.headers,
  };
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  return app.request(path, {
    method,
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
}

describe('P6-06 personal link routes — host realm', () => {
  it('POST links:generate: 201 {generated}; Idempotency-Key required (400); 202 async; replay header', async () => {
    const { app, calls } = buildApp();
    const res = await request(app, `/v1/events/${E1}/links:generate`, {
      method: 'POST',
      sid: 'alice',
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
      body: {},
    });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ generated: 2 });
    expect(res.headers.get('idempotent-replayed')).toBeNull();
    expect(calls.generate).toHaveLength(1);
    expect(calls.generate[0]?.idempotencyKey).toBe(IDEMPOTENCY_KEY);

    // Missing Idempotency-Key → 400 VALIDATION_FAILED.
    const missing = await request(app, `/v1/events/${E1}/links:generate`, {
      method: 'POST',
      sid: 'alice',
      body: {},
    });
    expect(missing.status).toBe(400);
    expect((await errorOf(missing)).code).toBe('VALIDATION_FAILED');

    // Unknown body field → 400 (strict schema).
    const unknown = await request(app, `/v1/events/${E1}/links:generate`, {
      method: 'POST',
      sid: 'alice',
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
      body: { all: true },
    });
    expect(unknown.status).toBe(400);

    // 202 + jobId for the async bulk path.
    const asyncApp = buildApp({ generateStatus: 202 });
    const asyncRes = await request(asyncApp.app, `/v1/events/${E1}/links:generate`, {
      method: 'POST',
      sid: 'alice',
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
      body: {},
    });
    expect(asyncRes.status).toBe(202);
    expect(await asyncRes.json()).toEqual({ generated: 0, jobId: 'job-1' });

    // Replay sets Idempotent-Replayed: true.
    const replayApp = buildApp({ replayed: true });
    const replay = await request(replayApp.app, `/v1/events/${E1}/links:generate`, {
      method: 'POST',
      sid: 'alice',
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
      body: {},
    });
    expect(replay.headers.get('idempotent-replayed')).toBe('true');

    // 409 STATE_TRANSITION_INVALID from the repository passes through with its code.
    const conflictApp = buildApp({
      generateError: new AppError('STATE_TRANSITION_INVALID', {
        details: { reason: 'INVITATION_NOT_PUBLISHED' },
      }),
    });
    const conflict = await request(conflictApp.app, `/v1/events/${E1}/links:generate`, {
      method: 'POST',
      sid: 'alice',
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
      body: {},
    });
    expect(conflict.status).toBe(409);
    expect((await errorOf(conflict)).code).toBe('STATE_TRANSITION_INVALID');
  });

  it('six host link routes: 401 without a session, 403 viewer/other host, 404 other tenant, 200/201 for the owner', async () => {
    const { app, calls } = buildApp();
    const routes: { method: string; path: string; body?: unknown; ok: number }[] = [
      {
        method: 'POST',
        path: `/v1/events/${E1}/links:generate`,
        body: {},
        ok: 201,
      },
      { method: 'GET', path: `/v1/events/${E1}/guests/${G1}/link`, ok: 200 },
      { method: 'POST', path: `/v1/events/${E1}/guests/${G1}/link/revoke`, ok: 200 },
      { method: 'POST', path: `/v1/events/${E1}/guests/${G1}/link/regenerate`, ok: 201 },
      { method: 'GET', path: `/v1/events/${E1}/public-link`, ok: 200 },
      {
        method: 'PUT',
        path: `/v1/events/${E1}/public-link`,
        body: { enabled: true },
        ok: 200,
      },
    ];
    for (const route of routes) {
      const headers =
        route.method === 'POST' && route.path.endsWith(':generate')
          ? { 'idempotency-key': IDEMPOTENCY_KEY }
          : route.path.endsWith('/regenerate')
            ? { 'idempotency-key': IDEMPOTENCY_KEY }
            : {};
      const anon = await request(app, route.path, {
        method: route.method,
        ...(route.body === undefined ? {} : { body: route.body }),
        headers,
      });
      expect(anon.status, `anon ${route.method} ${route.path}`).toBe(401);
      const viewer = await request(app, route.path, {
        method: route.method,
        sid: 'dave',
        ...(route.body === undefined ? {} : { body: route.body }),
        headers,
      });
      expect(viewer.status, `viewer ${route.method} ${route.path}`).toBe(403);
      const otherHost = await request(app, route.path, {
        method: route.method,
        sid: 'bob',
        ...(route.body === undefined ? {} : { body: route.body }),
        headers,
      });
      expect(otherHost.status, `other host ${route.method} ${route.path}`).toBe(403);
      const otherTenant = await request(app, route.path, {
        method: route.method,
        sid: 'carol',
        ...(route.body === undefined ? {} : { body: route.body }),
        headers,
      });
      expect(otherTenant.status, `other tenant ${route.method} ${route.path}`).toBe(404);
      const owner = await request(app, route.path, {
        method: route.method,
        sid: 'alice',
        ...(route.body === undefined ? {} : { body: route.body }),
        headers,
      });
      expect(owner.status, `owner ${route.method} ${route.path}`).toBe(route.ok);
    }
    expect(calls.generate).toHaveLength(1);
    expect(calls.getLink).toHaveLength(1);
    expect(calls.revoke).toHaveLength(1);
    expect(calls.regenerate).toHaveLength(1);
    expect(calls.getPublic).toHaveLength(1);
    expect(calls.updatePublic).toHaveLength(1);
  });

  it('GET guest link: 404 unknown guest; response is the host link shape with no extra field', async () => {
    const { app } = buildApp();
    const ok = await request(app, `/v1/events/${E1}/guests/${G1}/link`, { sid: 'alice' });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual([
      'createdAt',
      'invitationVersionId',
      'linkId',
      'state',
      'url',
    ]);
    expect(body.url).toBe(HOST_LINK.url);
    const missing = await request(app, `/v1/events/${E1}/guests/${G1.replace('701', '7ff')}/link`, {
      sid: 'alice',
    });
    expect(missing.status).toBe(404);
    expect((await errorOf(missing)).code).toBe('NOT_FOUND');
  });

  it('regenerate: replay sets Idempotent-Replayed and the body is the new link', async () => {
    const { app } = buildApp({ replayed: true });
    const res = await request(app, `/v1/events/${E1}/guests/${G1}/link/regenerate`, {
      method: 'POST',
      sid: 'alice',
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(res.status).toBe(201);
    expect(res.headers.get('idempotent-replayed')).toBe('true');
    expect(((await res.json()) as { linkId: string }).linkId).toBe(LINK);
  });

  it('public link: GET disabled → {url:null, enabled:false}; PUT enabled → url; PUT requires {enabled}', async () => {
    const { app } = buildApp();
    const get = await request(app, `/v1/events/${E1}/public-link`, { sid: 'alice' });
    expect(await get.json()).toEqual({ url: null, enabled: false });
    const put = await request(app, `/v1/events/${E1}/public-link`, {
      method: 'PUT',
      sid: 'alice',
      body: { enabled: true },
    });
    expect(await put.json()).toEqual({
      url: `https://invite.invitationhub.store/e/${TOKEN}`,
      enabled: true,
    });
    const bad = await request(app, `/v1/events/${E1}/public-link`, {
      method: 'PUT',
      sid: 'alice',
      body: {},
    });
    expect(bad.status).toBe(400);
  });

  it('a route mounted without a repository answers 503 DEPENDENCY_UNAVAILABLE (fail closed)', async () => {
    const { app } = buildApp({ repository: null });
    const res = await request(app, `/v1/events/${E1}/guests/${G1}/link`, { sid: 'alice' });
    // With no repository the ownership lookup returns null → 404 NOT_FOUND (guard fails closed
    // before the handler); the internal resolver reaches the handler and answers 503.
    expect(res.status).toBe(404);
    const internal = await request(app, `/v1/internal/links/${TOKEN}/resolve`, {
      headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
    });
    expect(internal.status).toBe(503);
  });
});

describe('P6-06 internal resolver — service realm', () => {
  it('requires the service credential: no header → 401, wrong token → 401, user session → 401', async () => {
    const { app, calls } = buildApp();
    const none = await request(app, `/v1/internal/links/${TOKEN}/resolve`);
    expect(none.status).toBe(401);
    expect((await errorOf(none)).code).toBe('UNAUTHENTICATED');
    const wrong = await request(app, `/v1/internal/links/${TOKEN}/resolve`, {
      headers: { authorization: 'Bearer wrong-token-wrong-token' },
    });
    expect(wrong.status).toBe(401);
    const user = await request(app, `/v1/internal/links/${TOKEN}/resolve`, { sid: 'alice' });
    expect(user.status).toBe(401);
    expect(calls.resolve).toHaveLength(0);
  });

  it('answers 503 when no service credential is configured (fail closed, G1 seam)', async () => {
    const { app } = buildApp({ serviceToken: null });
    const res = await request(app, `/v1/internal/links/${TOKEN}/resolve`, {
      headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
    });
    expect(res.status).toBe(503);
    expect((await errorOf(res)).code).toBe('DEPENDENCY_UNAVAILABLE');
  });

  it('200 ACTIVE: exactly the resolve fields; token reaches the repository unchanged', async () => {
    const { app, calls } = buildApp();
    const res = await request(app, `/v1/internal/links/${TOKEN}/resolve`, {
      headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    const parsed = resolveLinkResponseSchema.parse(body);
    expect(Object.keys(body).sort()).toEqual([
      'eventId',
      'invitationVersionId',
      'locale',
      'og',
      'promoPageKey',
      'state',
    ]);
    expect(parsed.state).toBe('ACTIVE');
    expect(calls.resolve).toEqual([TOKEN]);
  });

  it('unknown token → uniform 404 NOT_FOUND; malformed token → the same 404 (not 400)', async () => {
    const unknown = buildApp({ resolveResult: { status: 'not_found' } });
    for (const token of [TOKEN, 'not-a-token', 'x']) {
      const res = await request(unknown.app, `/v1/internal/links/${token}/resolve`, {
        headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
      });
      expect(res.status, token).toBe(404);
      expect((await errorOf(res)).code).toBe('NOT_FOUND');
    }
  });

  it('inactive links → 410 variants with details', async () => {
    const cases = [
      ['REVOKED', 'LINK_REVOKED'],
      ['SUPERSEDED', 'LINK_SUPERSEDED'],
      ['ENDED', 'LINK_EXPIRED'],
      ['SUSPENDED', 'EVENT_ENDED'],
    ] as const;
    for (const [state, code] of cases) {
      const { app } = buildApp({
        resolveResult: {
          status: 'inactive',
          errorCode: code,
          details: { state, eventId: E1, invitationVersionId: VERSION, promoPageKey: null },
        },
      });
      const res = await request(app, `/v1/internal/links/${TOKEN}/resolve`, {
        headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
      });
      expect(res.status, state).toBe(410);
      const error = await errorOf(res);
      expect(error.code, state).toBe(code);
      expect(error.details).toMatchObject({ state, eventId: E1, invitationVersionId: VERSION });
    }
  });
});
