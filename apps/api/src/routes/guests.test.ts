import {
  errorEnvelopeSchema,
  guestCeremonyTicksSchema,
  guestListResponseSchema,
  guestSchema,
  type Guest,
} from '@inv/contracts';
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
  BulkDeleteGuestsInput,
  BulkDeleteGuestsResult,
  CreateGuestInput,
  CreateGuestResult,
  DeleteGuestInput,
  GuestsRepository,
  ListGuestsInput,
  SetGuestCeremoniesInput,
  SetGuestsCeremoniesInput,
  SetGuestsCeremoniesResult,
  UpdateGuestInput,
  UpdateGuestResult,
} from '../modules/guests/repository.ts';

/**
 * P6-05 unit tests: the guest routes behind the one policy guard, with a stub auth handler
 * and an in-memory repository (no database). The real PostgreSQL + RLS path is
 * `tests/integration/guests.integration.test.ts`; the generated matrix is
 * `policy.matrix.test.ts`.
 */

const NOW = new Date('2026-12-16T00:00:00Z');
const clock = new FixedClock(NOW);

const T1 = idOf<'TenantId'>('01900000-0000-7000-8000-000000000001');
const T2 = idOf<'TenantId'>('01900000-0000-7000-8000-000000000002');
const W1 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000201');
const W2 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000202');
const W3 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000203');
const E1 = idOf<'EventId'>('01900000-0000-7000-8000-000000000501');
const E2 = idOf<'EventId'>('01900000-0000-7000-8000-000000000502');
const E3 = idOf<'EventId'>('01900000-0000-7000-8000-000000000503');
const G1 = '01900000-0000-7000-8000-000000000701';
const G_UNKNOWN = '01900000-0000-7000-8000-0000000007ff';
const GROUP = '01900000-0000-7000-8000-000000000801';
const C1 = '01900000-0000-7000-8000-000000000601';
const REQUEST_ID = '01900000-0000-7000-8000-0000000009aa';
const IDEMPOTENCY_KEY = 'p605-idem-key-0001';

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

const GUEST: Guest = {
  guestId: G1,
  eventId: E1,
  name: 'Asha Sharma',
  phone: '+919876543210',
  email: 'asha@example.invalid',
  group: { groupId: GROUP, name: 'Family' },
  status: 'ACTIVE',
  source: 'MANUAL',
  notes: null,
  ceremonyIds: [C1],
  createdAt: NOW.toISOString(),
  updatedAt: NOW.toISOString(),
};

interface FakeCalls {
  list: ListGuestsInput[];
  create: CreateGuestInput[];
  update: UpdateGuestInput[];
  remove: DeleteGuestInput[];
  bulkDelete: BulkDeleteGuestsInput[];
  setCeremonies: SetGuestCeremoniesInput[];
  bulkSetCeremonies: SetGuestsCeremoniesInput[];
}

interface FakeOptions {
  readonly replayed?: boolean;
  readonly createError?: unknown;
  readonly updateError?: unknown;
  readonly deleteError?: unknown;
  readonly ceremoniesError?: unknown;
  readonly unknownGuest?: boolean;
}

function fakeRepository(options: FakeOptions = {}): {
  repository: GuestsRepository;
  calls: FakeCalls;
} {
  const calls: FakeCalls = {
    list: [],
    create: [],
    update: [],
    remove: [],
    bulkDelete: [],
    setCeremonies: [],
    bulkSetCeremonies: [],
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

  const missingGuest = (guestId: string): boolean =>
    options.unknownGuest === true || guestId === G_UNKNOWN;

  const repository: GuestsRepository = {
    loadEventResource: loadEvent,
    async listGuests(input) {
      calls.list.push(input);
      return { data: [GUEST], page: { nextCursor: null, hasMore: false } };
    },
    async createGuest(input): Promise<CreateGuestResult> {
      calls.create.push(input);
      if (options.createError !== undefined) throw options.createError;
      return { guest: GUEST, etag: '"etag-1"', replayed };
    },
    async updateGuest(input): Promise<UpdateGuestResult> {
      calls.update.push(input);
      if (options.updateError !== undefined) throw options.updateError;
      if (missingGuest(input.guestId)) throw new AppError('NOT_FOUND');
      return {
        guest: { ...GUEST, name: input.body.name ?? GUEST.name },
        etag: '"etag-2"',
      };
    },
    async deleteGuest(input) {
      calls.remove.push(input);
      if (options.deleteError !== undefined) throw options.deleteError;
      if (missingGuest(input.guestId)) throw new AppError('NOT_FOUND');
    },
    async bulkDeleteGuests(input): Promise<BulkDeleteGuestsResult> {
      calls.bulkDelete.push(input);
      return { deleted: input.body.guestIds.length, replayed };
    },
    async setGuestCeremonies(input) {
      calls.setCeremonies.push(input);
      if (options.ceremoniesError !== undefined) throw options.ceremoniesError;
      if (missingGuest(input.guestId)) throw new AppError('NOT_FOUND');
      return { guestId: input.guestId, ceremonyIds: [...input.body.ceremonyIds].sort() };
    },
    async setGuestsCeremonies(input): Promise<SetGuestsCeremoniesResult> {
      calls.bulkSetCeremonies.push(input);
      return { updated: input.body.guestIds.length, replayed };
    },
  };
  return { repository, calls };
}

function buildApp(options: { repository?: GuestsRepository | null; replayed?: boolean } = {}) {
  const fake = fakeRepository(options.replayed === undefined ? {} : { replayed: options.replayed });
  const repository = options.repository === undefined ? fake.repository : options.repository;
  const app = createApp({
    clock,
    logger: createNullLogger(),
    settings: null,
    auth: stubAuth(),
    resolvePrincipal,
    guests: repository,
  });
  return { app, calls: fake.calls };
}

function cookieHeader(sid: string): string {
  return `sid=${sid}`;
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
    ...(options.sid === undefined ? {} : { cookie: cookieHeader(options.sid) }),
    ...options.headers,
  };
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  return app.request(path, {
    method,
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
}

describe('GET /v1/events/{eventId}/guests — the guest list', () => {
  it('200 for the owner: {data[], page}; query reaches the repository; no token field in the body', async () => {
    const { app, calls } = buildApp();
    const res = await request(app, `/v1/events/${E1}/guests?filter[status]=ACTIVE&sort=-name`, {
      sid: 'alice',
    });
    expect(res.status).toBe(200);
    const body = guestListResponseSchema.parse(await res.json());
    expect(body.data).toHaveLength(1);
    expect(body.data[0]?.guestId).toBe(G1);
    const raw = JSON.stringify(body);
    expect(raw).not.toMatch(/token|Ciphertext|ciphertext|linkUrl/i);
    expect(calls.list).toHaveLength(1);
    expect(calls.list[0]?.eventId).toBe(E1);
    expect(calls.list[0]?.query.sort).toBe('-name');
    expect(calls.list[0]?.query['filter[status]']).toBe('ACTIVE');
  });

  it('401 without a session; 403 for a viewer or another host; 404 for another tenant', async () => {
    const { app, calls } = buildApp();
    const anonymous = await request(app, `/v1/events/${E1}/guests`);
    expect(anonymous.status).toBe(401);
    expect((await errorOf(anonymous)).code).toBe('UNAUTHENTICATED');

    expect((await request(app, `/v1/events/${E1}/guests`, { sid: 'dave' })).status).toBe(403);
    expect((await request(app, `/v1/events/${E1}/guests`, { sid: 'bob' })).status).toBe(403);
    const otherTenant = await request(app, `/v1/events/${E1}/guests`, { sid: 'carol' });
    expect(otherTenant.status).toBe(404);
    expect((await errorOf(otherTenant)).code).toBe('NOT_FOUND');
    expect(calls.list).toHaveLength(0);
  });

  it('400 for an undeclared filter or a bad sort (strict query schema)', async () => {
    const { app, calls } = buildApp();
    const badFilter = await request(app, `/v1/events/${E1}/guests?filter[phone]=%2B919876543210`, {
      sid: 'alice',
    });
    expect(badFilter.status).toBe(400);
    expect((await errorOf(badFilter)).code).toBe('VALIDATION_FAILED');

    const badSort = await request(app, `/v1/events/${E1}/guests?sort=phone`, { sid: 'alice' });
    expect(badSort.status).toBe(400);
    expect((await errorOf(badSort)).code).toBe('VALIDATION_FAILED');
    expect(calls.list).toHaveLength(0);
  });
});

describe('POST /v1/events/{eventId}/guests — add a guest', () => {
  const body = { name: 'Asha Sharma', phone: '98765 43210', group: 'Family' };

  it('201 for the owner: guest body, ETag, repository got actor + key + requestId', async () => {
    const { app, calls } = buildApp();
    const res = await request(app, `/v1/events/${E1}/guests`, {
      method: 'POST',
      sid: 'alice',
      body,
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(res.status).toBe(201);
    const guest = guestSchema.parse(await res.json());
    expect(guest.guestId).toBe(G1);
    expect(res.headers.get('etag')).toBe('"etag-1"');
    expect(res.headers.get('idempotent-replayed')).toBeNull();
    expect(res.headers.get('x-request-id')).toBe(REQUEST_ID);
    expect(calls.create).toHaveLength(1);
    expect(calls.create[0]?.eventId).toBe(E1);
    expect(calls.create[0]?.idempotencyKey).toBe(IDEMPOTENCY_KEY);
    expect(calls.create[0]?.requestId).toBe(REQUEST_ID);
    expect(calls.create[0]?.actor).toEqual(PRINCIPALS['alice']);
  });

  it('replays with Idempotent-Replayed: true and the same ETag', async () => {
    const { app } = buildApp({ replayed: true });
    const res = await request(app, `/v1/events/${E1}/guests`, {
      method: 'POST',
      sid: 'alice',
      body,
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(res.status).toBe(201);
    expect(res.headers.get('idempotent-replayed')).toBe('true');
    expect(res.headers.get('etag')).toBe('"etag-1"');
    guestSchema.parse(await res.json());
  });

  it('409 DUPLICATE carries details.existingGuestId and details.field from the repository', async () => {
    const duplicate = new AppError('DUPLICATE', {
      details: { field: 'phone', existingGuestId: G1 },
    });
    const fake = fakeRepository({ createError: duplicate });
    const { app } = buildApp({ repository: fake.repository });
    const res = await request(app, `/v1/events/${E1}/guests`, {
      method: 'POST',
      sid: 'alice',
      body,
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(res.status).toBe(409);
    const error = await errorOf(res);
    expect(error.code).toBe('DUPLICATE');
    expect(error.details).toEqual({ field: 'phone', existingGuestId: G1 });
  });

  it('a repository VALIDATION_FAILED (bad phone) surfaces as 400 with details.fields[]', async () => {
    const invalidPhone = new AppError('VALIDATION_FAILED', {
      details: { fields: [{ path: 'phone', issue: 'bad', code: 'custom' }] },
    });
    const fake = fakeRepository({ createError: invalidPhone });
    const { app } = buildApp({ repository: fake.repository });
    const res = await request(app, `/v1/events/${E1}/guests`, {
      method: 'POST',
      sid: 'alice',
      body: { name: 'Asha', phone: '12345' },
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(res.status).toBe(400);
    const error = await errorOf(res);
    expect(error.code).toBe('VALIDATION_FAILED');
    expect((error.details?.['fields'] as { path: string }[])[0]?.path).toBe('phone');
  });

  it('401 without a session; 403 viewer / other host; 404 other tenant', async () => {
    const { app, calls } = buildApp();
    const headers = { 'idempotency-key': IDEMPOTENCY_KEY };
    const anonymous = await request(app, `/v1/events/${E1}/guests`, {
      method: 'POST',
      body,
      headers,
    });
    expect(anonymous.status).toBe(401);
    expect(
      (
        await request(app, `/v1/events/${E1}/guests`, {
          method: 'POST',
          sid: 'dave',
          body,
          headers,
        })
      ).status,
    ).toBe(403);
    expect(
      (await request(app, `/v1/events/${E1}/guests`, { method: 'POST', sid: 'bob', body, headers }))
        .status,
    ).toBe(403);
    expect(
      (
        await request(app, `/v1/events/${E1}/guests`, {
          method: 'POST',
          sid: 'carol',
          body,
          headers,
        })
      ).status,
    ).toBe(404);
    expect(calls.create).toHaveLength(0);
  });

  it('400 for a missing/malformed Idempotency-Key and for an invalid body', async () => {
    const { app, calls } = buildApp();

    const noKey = await request(app, `/v1/events/${E1}/guests`, {
      method: 'POST',
      sid: 'alice',
      body,
      headers: { 'idempotency-key': '' },
    });
    expect(noKey.status).toBe(400);
    const noKeyError = await errorOf(noKey);
    expect(noKeyError.code).toBe('VALIDATION_FAILED');
    expect(
      (noKeyError.details?.['fields'] as { path: string }[]).some((field) =>
        field.path.includes('idempotency-key'),
      ),
    ).toBe(true);

    const shortKey = await request(app, `/v1/events/${E1}/guests`, {
      method: 'POST',
      sid: 'alice',
      body,
      headers: { 'idempotency-key': 'short' },
    });
    expect(shortKey.status).toBe(400);

    const blankName = await request(app, `/v1/events/${E1}/guests`, {
      method: 'POST',
      sid: 'alice',
      body: { name: '   ' },
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(blankName.status).toBe(400);
    expect((await errorOf(blankName)).code).toBe('VALIDATION_FAILED');

    const extraField = await request(app, `/v1/events/${E1}/guests`, {
      method: 'POST',
      sid: 'alice',
      body: { name: 'Asha', token: 'forged' },
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(extraField.status).toBe(400);
    expect(calls.create).toHaveLength(0);
  });

  it('a non-UUID event id is 404 (the guard treats it as an unknown resource)', async () => {
    const { app } = buildApp();
    const res = await request(app, '/v1/events/not-a-uuid/guests', {
      method: 'POST',
      sid: 'alice',
      body,
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(res.status).toBe(404);
    expect((await errorOf(res)).code).toBe('NOT_FOUND');
  });
});

describe('PATCH /v1/events/{eventId}/guests/{guestId} — edit a guest (If-Match)', () => {
  it('200 for the owner: new body and ETag, repository got the If-Match header', async () => {
    const { app, calls } = buildApp();
    const res = await request(app, `/v1/events/${E1}/guests/${G1}`, {
      method: 'PATCH',
      sid: 'alice',
      body: { name: 'Asha S.' },
      headers: { 'if-match': '"etag-1"' },
    });
    expect(res.status).toBe(200);
    const guest = guestSchema.parse(await res.json());
    expect(guest.name).toBe('Asha S.');
    expect(res.headers.get('etag')).toBe('"etag-2"');
    expect(calls.update).toHaveLength(1);
    expect(calls.update[0]?.ifMatch).toBe('"etag-1"');
    expect(calls.update[0]?.guestId).toBe(G1);
  });

  it('412 VERSION_MISMATCH carries details.currentVersion', async () => {
    const mismatch = new AppError('VERSION_MISMATCH', {
      details: { currentVersion: '"etag-current"' },
    });
    const fake = fakeRepository({ updateError: mismatch });
    const { app } = buildApp({ repository: fake.repository });
    const res = await request(app, `/v1/events/${E1}/guests/${G1}`, {
      method: 'PATCH',
      sid: 'alice',
      body: { notes: 'x' },
      headers: { 'if-match': '"etag-old"' },
    });
    expect(res.status).toBe(412);
    const error = await errorOf(res);
    expect(error.code).toBe('VERSION_MISMATCH');
    expect(error.details).toEqual({ currentVersion: '"etag-current"' });
  });

  it('400 when If-Match is missing or the body is empty', async () => {
    const { app, calls } = buildApp();
    const noIfMatch = await request(app, `/v1/events/${E1}/guests/${G1}`, {
      method: 'PATCH',
      sid: 'alice',
      body: { notes: 'x' },
      headers: { 'if-match': '' },
    });
    expect(noIfMatch.status).toBe(400);
    const error = await errorOf(noIfMatch);
    expect(
      (error.details?.['fields'] as { path: string }[]).some((field) =>
        field.path.includes('if-match'),
      ),
    ).toBe(true);

    const emptyBody = await request(app, `/v1/events/${E1}/guests/${G1}`, {
      method: 'PATCH',
      sid: 'alice',
      body: {},
      headers: { 'if-match': '"etag-1"' },
    });
    expect(emptyBody.status).toBe(400);
    expect(calls.update).toHaveLength(0);
  });

  it('403 for a viewer/another host, 404 for another tenant or an unknown guest', async () => {
    const { app, calls } = buildApp();
    const headers = { 'if-match': '"etag-1"' };
    expect(
      (
        await request(app, `/v1/events/${E1}/guests/${G1}`, {
          method: 'PATCH',
          sid: 'dave',
          body: { notes: 'x' },
          headers,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app, `/v1/events/${E1}/guests/${G1}`, {
          method: 'PATCH',
          sid: 'bob',
          body: { notes: 'x' },
          headers,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app, `/v1/events/${E1}/guests/${G1}`, {
          method: 'PATCH',
          sid: 'carol',
          body: { notes: 'x' },
          headers,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app, `/v1/events/${E1}/guests/${G_UNKNOWN}`, {
          method: 'PATCH',
          sid: 'alice',
          body: { notes: 'x' },
          headers,
        })
      ).status,
    ).toBe(404);
    // The 403/404 calls were refused before the handler; only the owner's unknown-guest
    // request reached the repository (and it answered NOT_FOUND).
    expect(calls.update.map((call) => call.guestId)).toEqual([G_UNKNOWN]);
  });
});

describe('DELETE /v1/events/{eventId}/guests/{guestId} — soft delete', () => {
  it('204 for the owner, empty body, repository called once; repeat is 404', async () => {
    const { app, calls } = buildApp();
    const res = await request(app, `/v1/events/${E1}/guests/${G1}`, {
      method: 'DELETE',
      sid: 'alice',
    });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(calls.remove).toHaveLength(1);
    expect(calls.remove[0]?.guestId).toBe(G1);

    const repeat = await request(app, `/v1/events/${E1}/guests/${G_UNKNOWN}`, {
      method: 'DELETE',
      sid: 'alice',
    });
    expect(repeat.status).toBe(404);
  });

  it('403 viewer/another host, 404 another tenant, 401 without a session', async () => {
    const { app, calls } = buildApp();
    expect(
      (await request(app, `/v1/events/${E1}/guests/${G1}`, { method: 'DELETE', sid: 'dave' }))
        .status,
    ).toBe(403);
    expect(
      (await request(app, `/v1/events/${E1}/guests/${G1}`, { method: 'DELETE', sid: 'bob' }))
        .status,
    ).toBe(403);
    expect(
      (await request(app, `/v1/events/${E1}/guests/${G1}`, { method: 'DELETE', sid: 'carol' }))
        .status,
    ).toBe(404);
    expect((await request(app, `/v1/events/${E1}/guests/${G1}`, { method: 'DELETE' })).status).toBe(
      401,
    );
    expect(calls.remove).toHaveLength(0);
  });
});

describe('POST /v1/events/{eventId}/guests:bulk-delete — the custom-method path routes', () => {
  it('200 {deleted} for the owner; the canonical `:bulk-delete` segment is matched literally', async () => {
    const { app, calls } = buildApp();
    const res = await request(app, `/v1/events/${E1}/guests:bulk-delete`, {
      method: 'POST',
      sid: 'alice',
      body: { guestIds: [G1] },
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: 1 });
    expect(calls.bulkDelete).toHaveLength(1);
    expect(calls.bulkDelete[0]?.body.guestIds).toEqual([G1]);
    expect(calls.create).toHaveLength(0);
  });

  it('replay sets Idempotent-Replayed; 400 on empty guestIds or a missing key; 403 viewer', async () => {
    const { app } = buildApp({ replayed: true });
    const replayed = await request(app, `/v1/events/${E1}/guests:bulk-delete`, {
      method: 'POST',
      sid: 'alice',
      body: { guestIds: [G1] },
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(replayed.status).toBe(200);
    expect(replayed.headers.get('idempotent-replayed')).toBe('true');

    const empty = await request(app, `/v1/events/${E1}/guests:bulk-delete`, {
      method: 'POST',
      sid: 'alice',
      body: { guestIds: [] },
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(empty.status).toBe(400);

    const noKey = await request(app, `/v1/events/${E1}/guests:bulk-delete`, {
      method: 'POST',
      sid: 'alice',
      body: { guestIds: [G1] },
    });
    expect(noKey.status).toBe(400);

    const viewer = await request(app, `/v1/events/${E1}/guests:bulk-delete`, {
      method: 'POST',
      sid: 'dave',
      body: { guestIds: [G1] },
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(viewer.status).toBe(403);
  });
});

describe('PUT /v1/events/{eventId}/guests/{guestId}/ceremonies and POST …/guests:set-ceremonies', () => {
  it('PUT returns the guest’s ticks; an unknown ceremony from the repository is 400 on ceremonyIds', async () => {
    const { app, calls } = buildApp();
    const res = await request(app, `/v1/events/${E1}/guests/${G1}/ceremonies`, {
      method: 'PUT',
      sid: 'alice',
      body: { ceremonyIds: [C1] },
    });
    expect(res.status).toBe(200);
    expect(guestCeremonyTicksSchema.parse(await res.json())).toEqual({
      guestId: G1,
      ceremonyIds: [C1],
    });
    expect(calls.setCeremonies).toHaveLength(1);
    expect(calls.setCeremonies[0]?.body.ceremonyIds).toEqual([C1]);

    const invalid = new AppError('VALIDATION_FAILED', {
      details: { fields: [{ path: 'ceremonyIds', issue: 'bad', code: 'custom' }] },
    });
    const fake = fakeRepository({ ceremoniesError: invalid });
    const { app: app2 } = buildApp({ repository: fake.repository });
    const bad = await request(app2, `/v1/events/${E1}/guests/${G1}/ceremonies`, {
      method: 'PUT',
      sid: 'alice',
      body: { ceremonyIds: [C1] },
    });
    expect(bad.status).toBe(400);
    expect((await errorOf(bad)).code).toBe('VALIDATION_FAILED');
  });

  it('403 for a viewer, 404 for another tenant or an unknown guest', async () => {
    const { app, calls } = buildApp();
    expect(
      (
        await request(app, `/v1/events/${E1}/guests/${G1}/ceremonies`, {
          method: 'PUT',
          sid: 'dave',
          body: { ceremonyIds: [] },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app, `/v1/events/${E1}/guests/${G1}/ceremonies`, {
          method: 'PUT',
          sid: 'carol',
          body: { ceremonyIds: [] },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app, `/v1/events/${E1}/guests/${G_UNKNOWN}/ceremonies`, {
          method: 'PUT',
          sid: 'alice',
          body: { ceremonyIds: [] },
        })
      ).status,
    ).toBe(404);
    // Only the owner's unknown-guest request reached the repository; the 403/404 refusals did not.
    expect(calls.setCeremonies.map((call) => call.guestId)).toEqual([G_UNKNOWN]);
  });

  it('POST set-ceremonies returns {updated}, replays, and rejects an add/remove overlap with 400', async () => {
    const { app, calls } = buildApp();
    const res = await request(app, `/v1/events/${E1}/guests:set-ceremonies`, {
      method: 'POST',
      sid: 'alice',
      body: { guestIds: [G1], add: [C1], remove: [] },
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ updated: 1 });
    expect(calls.bulkSetCeremonies).toHaveLength(1);

    const overlap = await request(app, `/v1/events/${E1}/guests:set-ceremonies`, {
      method: 'POST',
      sid: 'alice',
      body: { guestIds: [G1], add: [C1], remove: [C1] },
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(overlap.status).toBe(400);
    expect((await errorOf(overlap)).code).toBe('VALIDATION_FAILED');

    const replayed = buildApp({ replayed: true });
    const again = await request(replayed.app, `/v1/events/${E1}/guests:set-ceremonies`, {
      method: 'POST',
      sid: 'alice',
      body: { guestIds: [G1], add: [], remove: [] },
      headers: { 'idempotency-key': IDEMPOTENCY_KEY },
    });
    expect(again.status).toBe(200);
    expect(again.headers.get('idempotent-replayed')).toBe('true');
  });
});
