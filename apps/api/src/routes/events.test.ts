import {
  errorEnvelopeSchema,
  eventDetailSchema,
  eventListResponseSchema,
  eventSchema,
  linkLifetimeResponseSchema,
  type Event,
  type EventDetail,
  type EventReadiness,
  type Venue,
} from '@inv/contracts';
import {
  AppError,
  FixedClock,
  assertTransition,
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
import {
  EVENT_LIFECYCLE_MACHINE,
  type ArchiveEventInput,
  type ArchiveEventResult,
  type CreateEventInput,
  type CreateEventResult,
  type EventCalendarData,
  type EventRepository,
  type GetEventResult,
  type ListEventsInput,
  type UpdateEventInput,
  type UpdateEventResult,
} from '../modules/events/repository.ts';

/**
 * P6-02 unit tests: the seven events-core routes behind the one policy guard, with a stub
 * auth handler and an in-memory repository (no database). The real PostgreSQL + RLS +
 * lock_version path is `tests/integration/events.integration.test.ts`; the generated matrix
 * is `policy.matrix.test.ts`.
 */

const NOW = new Date('2026-12-14T00:00:00.000Z');
const clock = new FixedClock(NOW);

const T1 = idOf<'TenantId'>('01900000-0000-7000-8000-000000000001');
const T2 = idOf<'TenantId'>('01900000-0000-7000-8000-000000000002');
const W1 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000201');
const W2 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000202');
const W3 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000203');
const E1 = '01900000-0000-7000-8000-000000000501';
const E2 = '01900000-0000-7000-8000-000000000502';
const E3 = '01900000-0000-7000-8000-000000000503';
const E_UNKNOWN = '01900000-0000-7000-8000-0000000005ff';
const E_SUSPENDED = '01900000-0000-7000-8000-000000000504';
const NEW_EVENT = '01900000-0000-7000-8000-0000000005aa';
const REQUEST_ID = '01900000-0000-7000-8000-0000000009aa';
const IDEMPOTENCY_KEY = 'p602-idem-key-0001';
const OWNER_UUID = '01900000-0000-7000-8000-000000000101';
const VENUE = '01900000-0000-7000-8000-000000000901';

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

const EVENTS = new Map<
  string,
  { tenantId: TenantId; workspaceId: WorkspaceId; ownerId: string; status: Event['status'] }
>([
  [E1, { tenantId: T1, workspaceId: W1, ownerId: 'alice', status: 'DRAFT' }],
  [E2, { tenantId: T1, workspaceId: W2, ownerId: 'bob', status: 'DRAFT' }],
  [E3, { tenantId: T2, workspaceId: W3, ownerId: 'carol', status: 'DRAFT' }],
  [E_SUSPENDED, { tenantId: T1, workspaceId: W1, ownerId: 'alice', status: 'SUSPENDED' }],
]);

const WORKSPACE_BY_USER: Readonly<Record<string, WorkspaceId>> = {
  alice: W1,
  bob: W2,
  carol: W3,
  dave: W1,
};

const VENUE_BODY: Venue = {
  venueId: VENUE,
  name: 'Taj Palace',
  address: '2 Sardar Patel Marg',
  city: 'New Delhi',
  placeId: 'ChIJ123',
  mapsUrl: 'https://maps.google.com/?cid=1',
};

function eventOf(eventId: string): Event | null {
  const found = EVENTS.get(eventId);
  if (found === undefined) return null;
  return {
    eventId,
    workspaceId: found.workspaceId,
    ownerUserId: OWNER_UUID,
    slug: 'aarav-weds-meher',
    title: 'Aarav weds Meher',
    type: 'wedding',
    childEvent: false,
    timezone: 'Asia/Kolkata',
    startsAt: '2026-12-12T14:00:00.000Z',
    endsAt: null,
    status: found.status,
    language: 'en',
    lockVersion: 0,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    venue: null,
  };
}

function detailOf(eventId: string): EventDetail | null {
  const event = eventOf(eventId);
  if (event === null) return null;
  const readiness: EventReadiness = {
    items: [
      { key: 'venue', done: event.venue !== null },
      { key: 'ceremonies', done: false },
    ],
    ready: event.venue !== null,
  };
  return { ...event, readiness };
}

interface FakeCalls {
  create: CreateEventInput[];
  update: UpdateEventInput[];
  archive: ArchiveEventInput[];
  list: ListEventsInput[];
}

function fakeRepository(options: { replayed?: boolean } = {}): {
  repository: EventRepository;
  calls: FakeCalls;
} {
  const calls: FakeCalls = { create: [], update: [], archive: [], list: [] };

  const loadResource = async (eventId: string, actor: Actor): Promise<ResourceRef | null> => {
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

  const repository: EventRepository = {
    async loadCreateWorkspaceResource(actor) {
      if (actor.type !== 'user') return null;
      const workspaceId = WORKSPACE_BY_USER[actor.userId];
      if (workspaceId === undefined) return null;
      return { type: 'workspace', id: workspaceId, tenantId: actor.tenantId, workspaceId };
    },
    loadEventResource: loadResource,
    async createEvent(input: CreateEventInput): Promise<CreateEventResult> {
      calls.create.push(input);
      EVENTS.set(NEW_EVENT, {
        tenantId: T1,
        workspaceId: W1,
        ownerId: 'alice',
        status: 'DRAFT',
      });
      return {
        event: {
          eventId: NEW_EVENT,
          workspaceId: W1,
          ownerUserId: OWNER_UUID,
          slug: input.body.slug,
          title: input.body.title,
          type: input.body.type,
          childEvent: input.body.childEvent,
          timezone: input.body.startsAt.timeZone,
          startsAt: '2026-12-12T14:00:00.000Z',
          endsAt: null,
          status: 'DRAFT',
          language: 'en',
          lockVersion: 0,
          createdAt: NOW.toISOString(),
          updatedAt: NOW.toISOString(),
          venue: null,
        },
        etag: '"0"',
        replayed: options.replayed === true,
      };
    },
    async listEvents(input: ListEventsInput) {
      calls.list.push(input);
      const event = eventOf(E1);
      return {
        data: event === null ? [] : [event],
        page: { nextCursor: null, hasMore: false },
      };
    },
    async getEventDetail({ eventId }): Promise<GetEventResult | null> {
      const detail = detailOf(eventId);
      return detail === null ? null : { event: detail, etag: '"0"' };
    },
    async updateEvent(input: UpdateEventInput): Promise<UpdateEventResult> {
      calls.update.push(input);
      if (input.ifMatch !== '"0"') {
        throw new AppError('VERSION_MISMATCH', { details: { currentVersion: '"1"' } });
      }
      const base = eventOf(input.eventId);
      if (base === null) throw new AppError('NOT_FOUND');
      return {
        event: {
          ...base,
          title: input.body.title ?? base.title,
          slug: input.body.slug ?? base.slug,
          lockVersion: 1,
        },
        etag: '"1"',
      };
    },
    async archiveEvent(input: ArchiveEventInput): Promise<ArchiveEventResult> {
      calls.archive.push(input);
      const found = EVENTS.get(input.eventId);
      if (found === undefined) throw new AppError('NOT_FOUND');
      if (found.status !== 'ARCHIVED') {
        assertTransition(EVENT_LIFECYCLE_MACHINE, found.status, 'ARCHIVED');
        found.status = 'ARCHIVED';
      }
      const event = eventOf(input.eventId);
      if (event === null) throw new AppError('NOT_FOUND');
      return { event, etag: `"${event.lockVersion}"` };
    },
    async getLinkLifetime({ eventId }) {
      if (EVENTS.get(eventId) === undefined) return null;
      return { linksEndAt: '2026-12-13T18:30:00.000Z' };
    },
    async getCalendar({ eventId }): Promise<EventCalendarData | null> {
      if (EVENTS.get(eventId) === undefined) return null;
      return {
        eventId,
        title: 'Aarav weds Meher',
        timezone: 'Asia/Kolkata',
        startsAt: new Date('2026-12-12T14:00:00.000Z'),
        endsAt: null,
        venue: VENUE_BODY,
        ceremonies: [
          {
            id: '01900000-0000-7000-8000-000000000a01',
            name: 'Mehendi',
            startsAt: new Date('2026-12-11T08:00:00.000Z'),
            endsAt: new Date('2026-12-11T12:00:00.000Z'),
            venueName: 'Taj Palace',
            venueAddress: '2 Sardar Patel Marg',
            venueCity: 'New Delhi',
          },
        ],
      };
    },
  };
  return { repository, calls };
}

function buildApp(options: { repository?: EventRepository | null; replayed?: boolean } = {}) {
  const fake = fakeRepository(options.replayed === undefined ? {} : { replayed: options.replayed });
  const repository = options.repository === undefined ? fake.repository : options.repository;
  const app = createApp({
    clock,
    logger: createNullLogger(),
    settings: null,
    auth: stubAuth(),
    resolvePrincipal,
    events: repository,
  });
  return { app, calls: fake.calls };
}

function cookieHeader(sid: string): string {
  return `sid=${sid}`;
}

async function errorCodeOf(res: Response): Promise<string> {
  const body = errorEnvelopeSchema.parse(await res.json());
  return body.error.code;
}

const validCreate = {
  type: 'wedding',
  title: 'Aarav weds Meher',
  slug: 'aarav-weds-meher',
  startsAt: { local: '2026-12-12T19:30', timeZone: 'Asia/Kolkata' },
  childEvent: false,
};

function postCreate(
  app: ReturnType<typeof createApp>,
  options: { sid?: string; body?: unknown; headers?: Record<string, string> } = {},
) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    origin: 'http://app.localhost',
    'idempotency-key': IDEMPOTENCY_KEY,
    'x-request-id': REQUEST_ID,
    ...(options.sid === undefined ? {} : { cookie: cookieHeader(options.sid) }),
    ...options.headers,
  };
  return app.request('/v1/events', {
    method: 'POST',
    headers,
    body: JSON.stringify(options.body ?? validCreate),
  });
}

describe('POST /v1/events — create an event', () => {
  it('201 for the workspace owner: event body, ETag, X-Request-Id, repository got actor + key', async () => {
    const { app, calls } = buildApp();
    const res = await postCreate(app, { sid: 'alice' });

    expect(res.status).toBe(201);
    const body = eventSchema.parse(await res.json());
    expect(body).toMatchObject({
      eventId: NEW_EVENT,
      workspaceId: W1,
      slug: 'aarav-weds-meher',
      title: 'Aarav weds Meher',
      type: 'wedding',
      status: 'DRAFT',
      childEvent: false,
      lockVersion: 0,
    });
    expect(res.headers.get('etag')).toBe('"0"');
    expect(res.headers.get('x-request-id')).toBe(REQUEST_ID);
    expect(res.headers.get('idempotent-replayed')).toBeNull();
    expect(calls.create).toHaveLength(1);
    expect(calls.create[0]?.idempotencyKey).toBe(IDEMPOTENCY_KEY);
    expect(calls.create[0]?.actor).toEqual(PRINCIPALS['alice']);
  });

  it('replay sets Idempotent-Replayed: true', async () => {
    const { app } = buildApp({ replayed: true });
    const res = await postCreate(app, { sid: 'alice' });
    expect(res.status).toBe(201);
    expect(res.headers.get('idempotent-replayed')).toBe('true');
    expect(eventSchema.parse(await res.json()).eventId).toBe(NEW_EVENT);
  });

  it('401 without a session; 403 for a viewer; 400 for the missing Idempotency-Key and invalid bodies', async () => {
    const { app } = buildApp();

    const anonymous = await postCreate(app);
    expect(anonymous.status).toBe(401);
    expect((await errorEnvelopeSchema.parse(await anonymous.json())).error.code).toBe(
      'UNAUTHENTICATED',
    );

    const viewer = await postCreate(app, { sid: 'dave' });
    expect(viewer.status).toBe(403);
    expect(await errorCodeOf(viewer)).toBe('FORBIDDEN');

    const wrongRealm = await postCreate(app, {
      sid: 'alice',
      headers: { host: 'admin.localhost' },
    });
    expect(wrongRealm.status).toBe(403);
    expect(await errorCodeOf(wrongRealm)).toBe('FORBIDDEN');

    const staffOnCustomer = await postCreate(app, { sid: 'staff' });
    expect(staffOnCustomer.status).toBe(403);

    const headers: Record<string, string> = {
      'content-type': 'application/json',
      origin: 'http://app.localhost',
      cookie: cookieHeader('alice'),
    };
    const noKey = await app.request('/v1/events', {
      method: 'POST',
      headers,
      body: JSON.stringify(validCreate),
    });
    expect(noKey.status).toBe(400);
    const noKeyBody = errorEnvelopeSchema.parse(await noKey.json());
    expect(noKeyBody.error.code).toBe('VALIDATION_FAILED');
    expect(
      (noKeyBody.error.details?.['fields'] as { path: string }[]).some((f) =>
        f.path.includes('idempotency-key'),
      ),
    ).toBe(true);

    const noConsent = await postCreate(app, {
      sid: 'alice',
      body: { ...validCreate, childEvent: true },
    });
    expect(noConsent.status).toBe(400);
    const noConsentBody = errorEnvelopeSchema.parse(await noConsent.json());
    expect(noConsentBody.error.code).toBe('VALIDATION_FAILED');
    expect(
      (noConsentBody.error.details?.['fields'] as { path: string }[]).map((f) => f.path),
    ).toContain('parentalConsent');

    const unknownField = await postCreate(app, {
      sid: 'alice',
      body: { ...validCreate, colour: 'red' },
    });
    expect(unknownField.status).toBe(400);
    expect(await errorCodeOf(unknownField)).toBe('VALIDATION_FAILED');

    const reservedSlug = await postCreate(app, {
      sid: 'alice',
      body: { ...validCreate, slug: 'api' },
    });
    expect(reservedSlug.status).toBe(400);

    const badZone = await postCreate(app, {
      sid: 'alice',
      body: { ...validCreate, startsAt: { local: '2026-12-12T19:30', timeZone: 'No/Where' } },
    });
    expect(badZone.status).toBe(400);
  });
});

describe('GET /v1/events — list and single read', () => {
  it('lists the caller’s events with {data, page}; 401 anonymous, 403 viewer', async () => {
    const { app, calls } = buildApp();
    const res = await app.request('/v1/events', {
      headers: { cookie: cookieHeader('alice'), 'x-request-id': REQUEST_ID },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe(REQUEST_ID);
    const body = eventListResponseSchema.parse(await res.json());
    expect(body.data.map((event) => event.eventId)).toEqual([E1]);
    expect(body.page).toEqual({ nextCursor: null, hasMore: false });
    expect(calls.list[0]?.query).toEqual({});

    const filtered = await app.request('/v1/events?filter[status]=DRAFT,PUBLISHED&limit=10', {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(filtered.status).toBe(200);
    expect(calls.list[1]?.query).toEqual({
      'filter[status]': 'DRAFT,PUBLISHED',
      limit: 10,
    });

    const anonymous = await app.request('/v1/events');
    expect(anonymous.status).toBe(401);
    const viewer = await app.request('/v1/events', {
      headers: { cookie: cookieHeader('dave') },
    });
    expect(viewer.status).toBe(403);

    const badFilter = await app.request('/v1/events?filter[status]=BOGUS', {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(badFilter.status).toBe(400);
    expect(await errorCodeOf(badFilter)).toBe('VALIDATION_FAILED');

    const undeclared = await app.request('/v1/events?filter[owner]=x', {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(undeclared.status).toBe(400);
  });

  it('GET /v1/events/{eventId}: 200 event + readiness + ETag; 403 other host; 404 other tenant and unknown', async () => {
    const { app } = buildApp();

    const own = await app.request(`/v1/events/${E1}`, {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(own.status).toBe(200);
    expect(own.headers.get('etag')).toBe('"0"');
    const detail = eventDetailSchema.parse(await own.json());
    expect(detail.eventId).toBe(E1);
    expect(detail.readiness.items.map((item) => item.key)).toEqual(['venue', 'ceremonies']);
    expect(detail.readiness.ready).toBe(false);

    const otherHost = await app.request(`/v1/events/${E2}`, {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(otherHost.status).toBe(403);
    expect(await errorCodeOf(otherHost)).toBe('FORBIDDEN');

    const otherTenant = await app.request(`/v1/events/${E1}`, {
      headers: { cookie: cookieHeader('carol') },
    });
    expect(otherTenant.status).toBe(404);
    expect(await errorCodeOf(otherTenant)).toBe('NOT_FOUND');

    const unknown = await app.request(`/v1/events/${E_UNKNOWN}`, {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(unknown.status).toBe(404);

    // A malformed id is an unknown event (uniform 404), not a 400.
    const garbage = await app.request('/v1/events/does-not-exist', {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(garbage.status).toBe(404);
    expect(await errorCodeOf(garbage)).toBe('NOT_FOUND');

    const anonymous = await app.request(`/v1/events/${E1}`);
    expect(anonymous.status).toBe(401);
  });
});

describe('PATCH /v1/events/{eventId} — If-Match on lock_version', () => {
  function patch(
    app: ReturnType<typeof createApp>,
    options: { sid?: string; ifMatch?: string; body?: unknown; eventId?: string } = {},
  ) {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      origin: 'http://app.localhost',
      ...(options.sid === undefined ? {} : { cookie: cookieHeader(options.sid) }),
      ...(options.ifMatch === undefined ? {} : { 'if-match': options.ifMatch }),
    };
    return app.request(`/v1/events/${options.eventId ?? E1}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(options.body ?? { title: 'Renamed' }),
    });
  }

  it('200 with the updated event and new ETag; ETag is the lock_version', async () => {
    const { app, calls } = buildApp();
    const res = await patch(app, { sid: 'alice', ifMatch: '"0"' });
    expect(res.status).toBe(200);
    expect(res.headers.get('etag')).toBe('"1"');
    const body = eventSchema.parse(await res.json());
    expect(body.title).toBe('Renamed');
    expect(body.lockVersion).toBe(1);
    expect(calls.update[0]?.ifMatch).toBe('"0"');
  });

  it('412 VERSION_MISMATCH with details.currentVersion on a stale If-Match', async () => {
    const { app } = buildApp();
    const res = await patch(app, { sid: 'alice', ifMatch: '"0"' });
    // The fake answers 412 for any If-Match that is not "0"; a second write with "0" is the
    // stale case only when the stored version moved — emulate with a literal stale value.
    expect(res.status).toBe(200);

    const stale = await patch(app, { sid: 'alice', ifMatch: '"stale"' });
    expect(stale.status).toBe(412);
    const body = errorEnvelopeSchema.parse(await stale.json());
    expect(body.error.code).toBe('VERSION_MISMATCH');
    expect(body.error.details).toEqual({ currentVersion: '"1"' });
  });

  it('400 without If-Match and on invalid bodies; 403 other host; 401 anonymous; 404 unknown', async () => {
    const { app } = buildApp();

    const noIfMatch = await patch(app, { sid: 'alice' });
    expect(noIfMatch.status).toBe(400);
    const noIfMatchBody = errorEnvelopeSchema.parse(await noIfMatch.json());
    expect(noIfMatchBody.error.code).toBe('VALIDATION_FAILED');
    expect(
      (noIfMatchBody.error.details?.['fields'] as { path: string }[]).some((f) =>
        f.path.includes('if-match'),
      ),
    ).toBe(true);

    const empty = await patch(app, { sid: 'alice', ifMatch: '"0"', body: {} });
    expect(empty.status).toBe(400);

    const httpMaps = await patch(app, {
      sid: 'alice',
      ifMatch: '"0"',
      body: { venue: { name: 'Taj', mapsUrl: 'http://maps.example' } },
    });
    expect(httpMaps.status).toBe(400);
    expect(await errorCodeOf(httpMaps)).toBe('VALIDATION_FAILED');

    const otherHost = await patch(app, { sid: 'alice', ifMatch: '"0"', eventId: E2 });
    expect(otherHost.status).toBe(403);

    const anonymous = await patch(app, { ifMatch: '"0"' });
    expect(anonymous.status).toBe(401);

    const unknown = await patch(app, { sid: 'alice', ifMatch: '"0"', eventId: E_UNKNOWN });
    expect(unknown.status).toBe(404);
  });
});

describe('POST /v1/events/{eventId}/archive — event:archive', () => {
  it('200 ARCHIVED, naturally idempotent; 409 for a SUSPENDED event; 403/404/401', async () => {
    const { app } = buildApp();

    const first = await app.request(`/v1/events/${E1}/archive`, {
      method: 'POST',
      headers: { cookie: cookieHeader('alice'), origin: 'http://app.localhost' },
    });
    expect(first.status).toBe(200);
    expect(eventSchema.parse(await first.json()).status).toBe('ARCHIVED');

    const second = await app.request(`/v1/events/${E1}/archive`, {
      method: 'POST',
      headers: { cookie: cookieHeader('alice'), origin: 'http://app.localhost' },
    });
    expect(second.status).toBe(200);
    expect(eventSchema.parse(await second.json()).status).toBe('ARCHIVED');

    const suspended = await app.request(`/v1/events/${E_SUSPENDED}/archive`, {
      method: 'POST',
      headers: { cookie: cookieHeader('alice'), origin: 'http://app.localhost' },
    });
    expect(suspended.status).toBe(409);
    const suspendedBody = errorEnvelopeSchema.parse(await suspended.json());
    expect(suspendedBody.error.code).toBe('STATE_TRANSITION_INVALID');

    const otherHost = await app.request(`/v1/events/${E2}/archive`, {
      method: 'POST',
      headers: { cookie: cookieHeader('alice'), origin: 'http://app.localhost' },
    });
    expect(otherHost.status).toBe(403);

    const otherTenant = await app.request(`/v1/events/${E1}/archive`, {
      method: 'POST',
      headers: { cookie: cookieHeader('carol'), origin: 'http://app.localhost' },
    });
    expect(otherTenant.status).toBe(404);

    const anonymous = await app.request(`/v1/events/${E1}/archive`, { method: 'POST' });
    expect(anonymous.status).toBe(401);
  });
});

describe('GET /v1/events/{eventId}/link-lifetime and calendar.ics', () => {
  it('link-lifetime returns {linksEndAt}; guard refusals apply', async () => {
    const { app } = buildApp();
    const res = await app.request(`/v1/events/${E1}/link-lifetime`, {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(res.status).toBe(200);
    expect(linkLifetimeResponseSchema.parse(await res.json())).toEqual({
      linksEndAt: '2026-12-13T18:30:00.000Z',
    });

    const otherHost = await app.request(`/v1/events/${E2}/link-lifetime`, {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(otherHost.status).toBe(403);

    const otherTenant = await app.request(`/v1/events/${E1}/link-lifetime`, {
      headers: { cookie: cookieHeader('carol') },
    });
    expect(otherTenant.status).toBe(404);
  });

  it('calendar.ics answers text/calendar with one VEVENT per function and private no-store', async () => {
    const { app } = buildApp();
    const res = await app.request(`/v1/events/${E1}/calendar.ics`, {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(res.headers.get('content-disposition')).toContain('event.ics');
    const text = await res.text();
    expect(text.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(text).toContain('DTSTART:20261211T080000Z');
    expect(text).toContain('SUMMARY:Mehendi');
    expect(text).toContain('DTSTAMP:20261214T000000Z');
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(1);

    const anonymous = await app.request(`/v1/events/${E1}/calendar.ics`);
    expect(anonymous.status).toBe(401);
    const otherHost = await app.request(`/v1/events/${E2}/calendar.ics`, {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(otherHost.status).toBe(403);
  });
});
