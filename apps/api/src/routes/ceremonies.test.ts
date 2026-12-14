import {
  ceremonySchema,
  errorEnvelopeSchema,
  localDateTimeToUtc,
  type Ceremony,
  type CreateCeremonyRequest,
} from '@inv/contracts';
import {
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
  CeremonyRepository,
  CreateCeremonyInput,
  CreateCeremonyResult,
  DeleteCeremonyInput,
  DeleteCeremonyResult,
  UpdateCeremonyInput,
  UpdateCeremonyResult,
} from '../modules/ceremonies/repository.ts';

/**
 * P5-17 unit tests: the ceremony routes behind the one policy guard, with a stub auth handler
 * and an in-memory repository (no database). The real PostgreSQL + RLS path is
 * `tests/integration/ceremonies.integration.test.ts`; the generated matrix is
 * `policy.matrix.test.ts`.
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
const C1 = '01900000-0000-7000-8000-000000000601';
const C_UNKNOWN = '01900000-0000-7000-8000-0000000006ff';
const VENUE = '01900000-0000-7000-8000-000000000901';
const REQUEST_ID = '01900000-0000-7000-8000-0000000009aa';
const IDEMPOTENCY_KEY = 'p517-idem-key-0001';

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
  staff: sessionOf('staff', T1, 'staff@example.invalid'),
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

const EVENTS = new Map<string, { tenantId: TenantId; workspaceId: WorkspaceId; ownerId: string }>([
  [E1, { tenantId: T1, workspaceId: W1, ownerId: 'alice' }],
  [E2, { tenantId: T1, workspaceId: W2, ownerId: 'bob' }],
  [E3, { tenantId: T2, workspaceId: W3, ownerId: 'carol' }],
]);

interface FakeCalls {
  create: CreateCeremonyInput[];
  update: UpdateCeremonyInput[];
  remove: DeleteCeremonyInput[];
}

/**
 * In-memory repository that mimics the RLS contract: the lookup sees an event only when its
 * tenant is the actor's tenant, and 0 rows otherwise (the real policy does this in PostgreSQL).
 */
function fakeRepository(options: { replayed?: boolean } = {}): {
  repository: CeremonyRepository;
  calls: FakeCalls;
} {
  const calls: FakeCalls = { create: [], update: [], remove: [] };
  let ceremony: Ceremony | null = null;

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

  const repository: CeremonyRepository = {
    loadEventResource: loadEvent,
    async loadCeremonyResource(eventId, ceremonyId, actor) {
      const resource = await loadEvent(eventId, actor);
      if (resource === null) return null;
      if (ceremonyId === C1) return resource;
      if (ceremony !== null && ceremony.ceremonyId === ceremonyId) return resource;
      return null;
    },
    async createCeremony(input: CreateCeremonyInput): Promise<CreateCeremonyResult> {
      calls.create.push(input);
      const startsAt = localDateTimeToUtc(input.body.startsAt);
      const endsAt =
        input.body.endsAt === undefined || input.body.endsAt === null
          ? null
          : localDateTimeToUtc(input.body.endsAt);
      if (startsAt === null || (input.body.endsAt != null && endsAt === null)) {
        throw new TypeError('test fixture received an unconvertible time');
      }
      ceremony = {
        ceremonyId: C1,
        eventId: input.eventId,
        name: input.body.name,
        kind: input.body.kind ?? null,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt === null ? null : endsAt.toISOString(),
        venue:
          input.body.venue === undefined || input.body.venue === null ? null : input.body.venue,
        dressCode: input.body.dressCode ?? null,
        sort: input.body.sort ?? 0,
        createdAt: NOW.toISOString(),
      };
      return { ceremony, etag: '"etag-1"', replayed: options.replayed === true };
    },
    async updateCeremony(input: UpdateCeremonyInput): Promise<UpdateCeremonyResult> {
      calls.update.push(input);
      const base: Ceremony = ceremony ?? {
        ceremonyId: C1,
        eventId: input.eventId,
        name: 'Sangeet',
        kind: 'sangeet',
        startsAt: '2026-12-12T14:00:00.000Z',
        endsAt: '2026-12-12T17:30:00.000Z',
        venue: { venueId: VENUE },
        dressCode: 'Indian festive',
        sort: 1,
        createdAt: NOW.toISOString(),
      };
      ceremony = { ...base, name: input.body.name ?? base.name };
      return { ceremony, etag: '"etag-2"' };
    },
    async deleteCeremony(input: DeleteCeremonyInput): Promise<DeleteCeremonyResult> {
      calls.remove.push(input);
      return { guestTicksRemoved: 1 };
    },
  };
  return { repository, calls };
}

function buildApp(options: { repository?: CeremonyRepository | null; replayed?: boolean } = {}) {
  const fake = fakeRepository(options.replayed === undefined ? {} : { replayed: options.replayed });
  const repository = options.repository === undefined ? fake.repository : options.repository;
  const app = createApp({
    clock,
    logger: createNullLogger(),
    settings: null,
    auth: stubAuth(),
    resolvePrincipal,
    // The P5-09 example's lookup is deliberately dead here: ceremony routes must not run
    // through the `event:read` guard (proves the middleware path match is exact).
    eventResource: async () => null,
    ceremonies: repository,
  });
  return { app, calls: fake.calls };
}

function cookieHeader(sid: string): string {
  return `sid=${sid}`;
}

const validBody: CreateCeremonyRequest = {
  name: 'Sangeet',
  kind: 'sangeet',
  startsAt: { local: '2026-12-12T19:30', timeZone: 'Asia/Kolkata' },
  endsAt: { local: '2026-12-12T23:00', timeZone: 'Asia/Kolkata' },
  venue: { venueId: VENUE },
  dressCode: 'Indian festive',
  sort: 1,
};

function postCeremony(
  app: ReturnType<typeof createApp>,
  options: {
    sid?: string;
    body?: unknown;
    headers?: Record<string, string>;
    eventId?: string;
  } = {},
) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    origin: 'http://app.localhost',
    'idempotency-key': IDEMPOTENCY_KEY,
    'x-request-id': REQUEST_ID,
    ...(options.sid === undefined ? {} : { cookie: cookieHeader(options.sid) }),
    ...options.headers,
  };
  return app.request(`/v1/events/${options.eventId ?? E1}/ceremonies`, {
    method: 'POST',
    headers,
    body: JSON.stringify(options.body ?? validBody),
  });
}

async function errorCodeOf(res: Response): Promise<string> {
  const body = errorEnvelopeSchema.parse(await res.json());
  return body.error.code;
}

describe('POST /v1/events/{eventId}/ceremonies — create a function', () => {
  it('201 for the workspace owner: ceremony body, ETag, X-Request-Id, repository got actor + key', async () => {
    const { app, calls } = buildApp();
    const res = await postCeremony(app, { sid: 'alice' });

    expect(res.status).toBe(201);
    const body = ceremonySchema.parse(await res.json());
    expect(body).toMatchObject({
      ceremonyId: C1,
      eventId: E1,
      name: 'Sangeet',
      kind: 'sangeet',
      startsAt: '2026-12-12T14:00:00.000Z',
      endsAt: '2026-12-12T17:30:00.000Z',
      venue: { venueId: VENUE },
      dressCode: 'Indian festive',
      sort: 1,
    });
    expect(res.headers.get('etag')).toBe('"etag-1"');
    expect(res.headers.get('x-request-id')).toBe(REQUEST_ID);
    expect(res.headers.get('idempotent-replayed')).toBeNull();

    expect(calls.create).toHaveLength(1);
    expect(calls.create[0]?.eventId).toBe(E1);
    expect(calls.create[0]?.idempotencyKey).toBe(IDEMPOTENCY_KEY);
    expect(calls.create[0]?.requestId).toBe(REQUEST_ID);
    expect(calls.create[0]?.actor).toEqual(PRINCIPALS['alice']);
  });

  it('replays with Idempotent-Replayed: true', async () => {
    const { app } = buildApp({ replayed: true });
    const res = await postCeremony(app, { sid: 'alice' });

    expect(res.status).toBe(201);
    expect(res.headers.get('idempotent-replayed')).toBe('true');
    ceremonySchema.parse(await res.json());
  });

  it('401 UNAUTHENTICATED without a session, in the §9 envelope with the request id', async () => {
    const { app, calls } = buildApp();
    const res = await postCeremony(app);

    expect(res.status).toBe(401);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('UNAUTHENTICATED');
    expect(body.error.requestId).toBe(REQUEST_ID);
    expect(calls.create).toHaveLength(0);
  });

  it('403 FORBIDDEN for a viewer of the same workspace and for another host in the same tenant', async () => {
    const { app, calls } = buildApp();

    const viewer = await postCeremony(app, { sid: 'dave' });
    expect(viewer.status).toBe(403);
    expect(await errorCodeOf(viewer)).toBe('FORBIDDEN');

    const otherHost = await postCeremony(app, { sid: 'bob' });
    expect(otherHost.status).toBe(403);
    expect(await errorCodeOf(otherHost)).toBe('FORBIDDEN');

    expect(calls.create).toHaveLength(0);
  });

  it('403 FORBIDDEN for the wrong realm (customer session on the staff host)', async () => {
    const { app } = buildApp();
    const res = await postCeremony(app, { sid: 'alice', headers: { host: 'admin.localhost' } });

    expect(res.status).toBe(403);
    expect(await errorCodeOf(res)).toBe('FORBIDDEN');
  });

  it('404 NOT_FOUND for another tenant (the lookup returns 0 rows under RLS) and for an unknown event', async () => {
    const { app, calls } = buildApp();

    const otherTenant = await postCeremony(app, { sid: 'carol' });
    expect(otherTenant.status).toBe(404);
    expect(await errorCodeOf(otherTenant)).toBe('NOT_FOUND');

    const unknown = await postCeremony(app, {
      sid: 'alice',
      eventId: '01900000-0000-7000-8000-0000000005ff',
    });
    expect(unknown.status).toBe(404);
    expect(await errorCodeOf(unknown)).toBe('NOT_FOUND');
    expect(calls.create).toHaveLength(0);
  });

  it('400 VALIDATION_FAILED when Idempotency-Key is missing or malformed', async () => {
    const { app, calls } = buildApp();

    const missing = await postCeremony(app, {
      sid: 'alice',
      headers: { 'idempotency-key': '' },
    });
    expect(missing.status).toBe(400);
    const missingBody = errorEnvelopeSchema.parse(await missing.json());
    expect(missingBody.error.code).toBe('VALIDATION_FAILED');
    const fields = missingBody.error.details?.['fields'] as { path: string }[];
    expect(fields.some((field) => field.path.includes('idempotency-key'))).toBe(true);

    const short = await postCeremony(app, {
      sid: 'alice',
      headers: { 'idempotency-key': 'too-short' },
    });
    expect(short.status).toBe(400);
    expect(await errorCodeOf(short)).toBe('VALIDATION_FAILED');
    expect(calls.create).toHaveLength(0);
  });

  it('400 VALIDATION_FAILED for an invalid body (bad time zone, missing name, unknown field)', async () => {
    const { app, calls } = buildApp();

    const badZone = await postCeremony(app, {
      sid: 'alice',
      body: { name: 'Mehendi', startsAt: { local: '2026-12-12T19:30', timeZone: 'No/Where' } },
    });
    expect(badZone.status).toBe(400);
    const badZoneBody = errorEnvelopeSchema.parse(await badZone.json());
    expect(badZoneBody.error.code).toBe('VALIDATION_FAILED');
    const fields = badZoneBody.error.details?.['fields'] as { path: string }[];
    expect(fields.map((field) => field.path)).toContain('startsAt.timeZone');

    const missingName = await postCeremony(app, {
      sid: 'alice',
      body: { startsAt: validBody.startsAt },
    });
    expect(missingName.status).toBe(400);
    expect(await errorCodeOf(missingName)).toBe('VALIDATION_FAILED');

    const extraField = await postCeremony(app, {
      sid: 'alice',
      body: { ...validBody, colour: 'red' },
    });
    expect(extraField.status).toBe(400);
    expect(await errorCodeOf(extraField)).toBe('VALIDATION_FAILED');

    expect(calls.create).toHaveLength(0);
  });

  it('a non-UUID event id is NOT_FOUND (the guard treats it as an unknown resource, never a DB error)', async () => {
    const { app } = buildApp();
    const res = await postCeremony(app, { sid: 'alice', eventId: 'not-a-uuid' });

    expect(res.status).toBe(404);
    expect(await errorCodeOf(res)).toBe('NOT_FOUND');
  });

  it('404 NOT_FOUND when the app has no repository wired (guard lookup returns null)', async () => {
    const { app } = buildApp({ repository: null });
    const res = await postCeremony(app, { sid: 'alice' });

    // With no repository the guard's ownership lookup returns null → 404 (no store = no event).
    expect(res.status).toBe(404);
    expect(await errorCodeOf(res)).toBe('NOT_FOUND');
  });
});

describe('PATCH /v1/events/{eventId}/ceremonies/{ceremonyId} — edit a function (If-Match)', () => {
  function patchCeremony(
    app: ReturnType<typeof createApp>,
    options: { sid?: string; body?: unknown; headers?: Record<string, string> } = {},
  ) {
    return app.request(`/v1/events/${E1}/ceremonies/${C1}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        origin: 'http://app.localhost',
        'if-match': '"etag-1"',
        'x-request-id': REQUEST_ID,
        ...(options.sid === undefined ? {} : { cookie: cookieHeader(options.sid) }),
        ...options.headers,
      },
      body: JSON.stringify(options.body ?? { name: 'Sangeet (revised)' }),
    });
  }

  it('200 for the owner with the matching If-Match: new body and ETag, repository got the header', async () => {
    const { app, calls } = buildApp();
    const res = await patchCeremony(app, { sid: 'alice' });

    expect(res.status).toBe(200);
    const body = ceremonySchema.parse(await res.json());
    expect(body.name).toBe('Sangeet (revised)');
    expect(res.headers.get('etag')).toBe('"etag-2"');
    expect(calls.update).toHaveLength(1);
    expect(calls.update[0]?.ifMatch).toBe('"etag-1"');
    expect(calls.update[0]?.ceremonyId).toBe(C1);
  });

  it('400 VALIDATION_FAILED when If-Match is missing or the body is empty', async () => {
    const { app, calls } = buildApp();

    const noIfMatch = await patchCeremony(app, { sid: 'alice', headers: { 'if-match': '' } });
    expect(noIfMatch.status).toBe(400);
    const body = errorEnvelopeSchema.parse(await noIfMatch.json());
    expect(body.error.code).toBe('VALIDATION_FAILED');
    const fields = body.error.details?.['fields'] as { path: string }[];
    expect(fields.some((field) => field.path.includes('if-match'))).toBe(true);

    const emptyBody = await patchCeremony(app, { sid: 'alice', body: {} });
    expect(emptyBody.status).toBe(400);
    expect(await errorCodeOf(emptyBody)).toBe('VALIDATION_FAILED');
    expect(calls.update).toHaveLength(0);
  });

  it('403 for another host / viewer, 404 for an unknown ceremony or another tenant', async () => {
    const { app, calls } = buildApp();

    expect((await patchCeremony(app, { sid: 'bob' })).status).toBe(403);
    expect((await patchCeremony(app, { sid: 'dave' })).status).toBe(403);
    expect((await patchCeremony(app, { sid: 'carol' })).status).toBe(404);

    const unknown = await app.request(`/v1/events/${E1}/ceremonies/${C_UNKNOWN}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        origin: 'http://app.localhost',
        'if-match': '"etag-1"',
        cookie: cookieHeader('alice'),
      },
      body: JSON.stringify({ name: 'Nope' }),
    });
    expect(unknown.status).toBe(404);
    expect(await errorCodeOf(unknown)).toBe('NOT_FOUND');
    expect(calls.update).toHaveLength(0);
  });
});

describe('DELETE /v1/events/{eventId}/ceremonies/{ceremonyId} — remove a function', () => {
  function deleteCeremony(app: ReturnType<typeof createApp>, sid: string) {
    return app.request(`/v1/events/${E1}/ceremonies/${C1}`, {
      method: 'DELETE',
      headers: { origin: 'http://app.localhost', cookie: cookieHeader(sid) },
    });
  }

  it('204 for the owner, no body, repository called once', async () => {
    const { app, calls } = buildApp();
    const res = await deleteCeremony(app, 'alice');

    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(calls.remove).toHaveLength(1);
    expect(calls.remove[0]?.ceremonyId).toBe(C1);
  });

  it('403 for another host and a viewer; 404 for another tenant; 401 without a session', async () => {
    const { app, calls } = buildApp();

    expect((await deleteCeremony(app, 'bob')).status).toBe(403);
    expect((await deleteCeremony(app, 'dave')).status).toBe(403);
    expect((await deleteCeremony(app, 'carol')).status).toBe(404);
    const anonymous = await app.request(`/v1/events/${E1}/ceremonies/${C1}`, {
      method: 'DELETE',
    });
    expect(anonymous.status).toBe(401);
    expect(calls.remove).toHaveLength(0);
  });
});
