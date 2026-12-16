import {
  errorEnvelopeSchema,
  userProfileSchema,
  type UpdateMeRequest,
  type UserProfile,
} from '@inv/contracts';
import { AppError, FixedClock, idOf, type Actor, type WorkspaceRole } from '@inv/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { AuthHandler, AuthSessionSnapshot } from '../auth/server.ts';
import { createNullLogger } from '../http/logger.ts';
import type { PrincipalResolver } from '../http/policy-guard.ts';
import type { UpdateProfileInput, UserProfileRepository } from '../modules/users/repository.ts';

/**
 * P6-01 unit tests: `GET`/`PATCH /v1/me` behind the one policy guard, with a stub auth
 * handler and an in-memory profile repository (no database). The real PostgreSQL + RLS +
 * provisioning path is `tests/integration/tenants-provisioning.integration.test.ts`; the
 * generated roles × actions × ownership matrix is `policy.matrix.test.ts`.
 */

const NOW = new Date('2026-12-15T00:00:00Z');
const clock = new FixedClock(NOW);
const REQUEST_ID = '01900000-0000-7000-8000-0000000009aa';

const T1 = idOf<'TenantId'>('01900000-0000-7000-8000-000000000001');
const T2 = idOf<'TenantId'>('01900000-0000-7000-8000-000000000002');
const W1 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000201');
const W2 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000202');

function sessionOf(id: string, tenantId: string, email: string): AuthSessionSnapshot {
  return {
    user: { id, email, name: id, emailVerified: true, tenantId },
    session: { id: `sess-${id}`, expiresAt: new Date('2026-12-22T00:00:00Z') },
  };
}

const SESSIONS: Readonly<Record<string, AuthSessionSnapshot>> = {
  alice: sessionOf('alice', T1, 'alice@example.invalid'),
  bob: sessionOf('bob', T1, 'bob@example.invalid'),
  carol: sessionOf('carol', T2, 'carol@example.invalid'),
  fresh: sessionOf('fresh', T1, 'fresh@example.invalid'),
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
    workspaceRoles: {},
  },
  // A brand-new host with no membership row yet (the P6-01 "self only" case: the action
  // must be allowed on the caller's own profile before any workspace exists).
  fresh: {
    type: 'user',
    userId: idOf<'UserId'>('fresh'),
    tenantId: T1,
    workspaceRoles: {},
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

const PROFILES: Readonly<Record<string, UserProfile>> = {
  alice: {
    userId: '01900000-0000-7000-8000-000000000101',
    email: 'alice@example.invalid',
    emailVerified: true,
    name: 'Alice Host',
    phone: '+919876543210',
    locale: 'en-IN',
  },
  bob: {
    userId: '01900000-0000-7000-8000-000000000102',
    email: 'bob@example.invalid',
    emailVerified: false,
    name: 'Bob Host',
    phone: null,
    locale: 'en-IN',
  },
  carol: {
    userId: '01900000-0000-7000-8000-000000000103',
    email: 'carol@example.invalid',
    emailVerified: false,
    name: 'Carol Host',
    phone: null,
    locale: 'hi-IN',
  },
  fresh: {
    userId: '01900000-0000-7000-8000-000000000104',
    email: 'fresh@example.invalid',
    emailVerified: false,
    name: 'Fresh Host',
    phone: null,
    locale: 'en-IN',
  },
};

interface FakeCalls {
  get: Actor[];
  update: UpdateProfileInput[];
}

/**
 * In-memory repository that mimics the self-only contract: the profile returned is always
 * the actor's own (`actor.userId`), never a path parameter — there is none — and a phone
 * number already held by another account is `409 DUPLICATE`.
 */
function fakeRepository(options: { failWith?: AppError } = {}): {
  repository: UserProfileRepository;
  calls: FakeCalls;
  profiles: Map<string, UserProfile>;
} {
  const calls: FakeCalls = { get: [], update: [] };
  const profiles = new Map<string, UserProfile>(Object.entries(PROFILES));

  const repository: UserProfileRepository = {
    async getProfile(actor) {
      calls.get.push(actor);
      if (options.failWith !== undefined) throw options.failWith;
      if (actor.type !== 'user') throw new AppError('FORBIDDEN');
      const profile = profiles.get(actor.userId);
      if (profile === undefined) throw new AppError('UNAUTHENTICATED');
      return profile;
    },
    async updateProfile(input) {
      calls.update.push(input);
      if (options.failWith !== undefined) throw options.failWith;
      if (input.actor.type !== 'user') throw new AppError('FORBIDDEN');
      const current = profiles.get(input.actor.userId);
      if (current === undefined) throw new AppError('UNAUTHENTICATED');
      const nextPhone = input.body.phone === undefined ? current.phone : input.body.phone;
      if (nextPhone !== null) {
        for (const [id, profile] of profiles) {
          if (id !== input.actor.userId && profile.phone === nextPhone) {
            throw new AppError('DUPLICATE', { details: { field: 'phone' } });
          }
        }
      }
      const updated: UserProfile = {
        ...current,
        name: input.body.name ?? current.name,
        phone: nextPhone,
        locale: input.body.locale ?? current.locale,
      };
      profiles.set(input.actor.userId, updated);
      return updated;
    },
  };
  return { repository, calls, profiles };
}

function buildApp(
  options: { repository?: UserProfileRepository | null; failWith?: AppError } = {},
) {
  const fake = fakeRepository(options.failWith === undefined ? {} : { failWith: options.failWith });
  const repository = options.repository === undefined ? fake.repository : options.repository;
  const app = createApp({
    clock,
    logger: createNullLogger(),
    settings: null,
    auth: stubAuth(),
    resolvePrincipal,
    users: repository,
  });
  return { app, calls: fake.calls, profiles: fake.profiles };
}

function request(
  app: ReturnType<typeof createApp>,
  path: string,
  options: { sid?: string; method?: string; body?: unknown; headers?: Record<string, string> } = {},
) {
  const headers: Record<string, string> = {
    'x-request-id': REQUEST_ID,
    ...(options.sid === undefined ? {} : { cookie: `sid=${options.sid}` }),
    ...(options.body === undefined
      ? {}
      : { 'content-type': 'application/json', origin: 'http://app.localhost' }),
    ...options.headers,
  };
  return app.request(path, {
    method: options.method ?? 'GET',
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
}

async function errorCodeOf(res: Response): Promise<string> {
  const body = errorEnvelopeSchema.parse(await res.json());
  return body.error.code;
}

describe('GET /v1/me — the caller’s own profile (policy user:read, self only)', () => {
  it('200 for a signed-in host: the profile body, X-Request-Id, repository got the actor', async () => {
    const { app, calls } = buildApp();
    const res = await request(app, '/v1/me', { sid: 'alice' });

    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe(REQUEST_ID);
    const body = userProfileSchema.parse(await res.json());
    expect(body).toEqual(PROFILES['alice']);
    expect(body).not.toHaveProperty('tenantId');
    expect(calls.get).toHaveLength(1);
    expect(calls.get[0]).toEqual(PRINCIPALS['alice']);
  });

  it('200 for a fresh host with no workspace membership yet (self-only is not workspace-gated)', async () => {
    const { app } = buildApp();
    const res = await request(app, '/v1/me', { sid: 'fresh' });

    expect(res.status).toBe(200);
    expect(userProfileSchema.parse(await res.json()).email).toBe('fresh@example.invalid');
  });

  it('each host sees only their own profile (alice ≠ bob ≠ carol; no cross-account read)', async () => {
    const { app } = buildApp();
    const alice = userProfileSchema.parse(
      await (await request(app, '/v1/me', { sid: 'alice' })).json(),
    );
    const bob = userProfileSchema.parse(
      await (await request(app, '/v1/me', { sid: 'bob' })).json(),
    );
    const carol = userProfileSchema.parse(
      await (await request(app, '/v1/me', { sid: 'carol' })).json(),
    );
    expect(alice.userId).toBe(PROFILES['alice']?.userId);
    expect(bob.userId).toBe(PROFILES['bob']?.userId);
    expect(carol.userId).toBe(PROFILES['carol']?.userId);
    expect(new Set([alice.userId, bob.userId, carol.userId]).size).toBe(3);
  });

  it('401 UNAUTHENTICATED without a session, in the §9 envelope with the request id', async () => {
    const { app, calls } = buildApp();
    const res = await request(app, '/v1/me');

    expect(res.status).toBe(401);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('UNAUTHENTICATED');
    expect(body.error.requestId).toBe(REQUEST_ID);
    expect(calls.get).toHaveLength(0);
  });

  it('403 FORBIDDEN for the wrong realm (customer session on the staff host)', async () => {
    const { app, calls } = buildApp();
    const res = await request(app, '/v1/me', {
      sid: 'alice',
      headers: { host: 'admin.localhost' },
    });

    expect(res.status).toBe(403);
    expect(await errorCodeOf(res)).toBe('FORBIDDEN');
    expect(calls.get).toHaveLength(0);
  });

  it('400 VALIDATION_FAILED for an undeclared query parameter', async () => {
    const { app, calls } = buildApp();
    const res = await request(app, '/v1/me?filter[status]=ACTIVE', { sid: 'alice' });

    expect(res.status).toBe(400);
    expect(await errorCodeOf(res)).toBe('VALIDATION_FAILED');
    expect(calls.get).toHaveLength(0);
  });

  it('503 DEPENDENCY_UNAVAILABLE when the app has no repository wired', async () => {
    const { app } = buildApp({ repository: null });
    const res = await request(app, '/v1/me', { sid: 'alice' });

    expect(res.status).toBe(503);
    expect(await errorCodeOf(res)).toBe('DEPENDENCY_UNAVAILABLE');
  });

  it('a repository failure maps through the one error handler (503 for a dependency error)', async () => {
    const { app } = buildApp({ failWith: new AppError('DEPENDENCY_UNAVAILABLE') });
    const res = await request(app, '/v1/me', { sid: 'alice' });

    expect(res.status).toBe(503);
    expect(await errorCodeOf(res)).toBe('DEPENDENCY_UNAVAILABLE');
  });
});

describe('PATCH /v1/me — partial edit of own name/phone/locale (policy user:update, self only)', () => {
  const patch = (
    app: ReturnType<typeof createApp>,
    options: { sid?: string; body?: unknown; headers?: Record<string, string> } = {},
  ) => request(app, '/v1/me', { ...options, method: 'PATCH' });

  it('200 for the signed-in host: updates only the caller’s own profile and returns the stored row', async () => {
    const { app, calls, profiles } = buildApp();
    const res = await patch(app, {
      sid: 'alice',
      body: { name: 'Alice Sharma', phone: '+919812345678', locale: 'mr-IN' },
    });

    expect(res.status).toBe(200);
    const body = userProfileSchema.parse(await res.json());
    expect(body).toMatchObject({
      userId: PROFILES['alice']?.userId,
      email: 'alice@example.invalid',
      name: 'Alice Sharma',
      phone: '+919812345678',
      locale: 'mr-IN',
    });
    expect(res.headers.get('x-request-id')).toBe(REQUEST_ID);
    expect(calls.update).toHaveLength(1);
    expect(calls.update[0]?.actor).toEqual(PRINCIPALS['alice']);
    expect(calls.update[0]?.body).toEqual({
      name: 'Alice Sharma',
      phone: '+919812345678',
      locale: 'mr-IN',
    });
    // Bob's profile is untouched by Alice's edit.
    expect(profiles.get('bob')).toEqual(PROFILES['bob']);
  });

  it('phone: null clears the stored phone; name alone leaves phone/locale as they were', async () => {
    const { app } = buildApp();

    const cleared = await patch(app, { sid: 'alice', body: { phone: null } });
    expect(cleared.status).toBe(200);
    const clearedBody = userProfileSchema.parse(await cleared.json());
    expect(clearedBody.phone).toBeNull();
    expect(clearedBody.name).toBe('Alice Host');

    const renamed = await patch(app, { sid: 'bob', body: { name: 'Bob Revised' } });
    expect(renamed.status).toBe(200);
    const bob = userProfileSchema.parse(await renamed.json());
    expect(bob.name).toBe('Bob Revised');
    expect(bob.phone).toBeNull();
    expect(bob.locale).toBe('en-IN');
  });

  it('409 DUPLICATE when the phone belongs to another account (details.field = phone)', async () => {
    const { app } = buildApp();
    const res = await patch(app, { sid: 'bob', body: { phone: '+919876543210' } });

    expect(res.status).toBe(409);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('DUPLICATE');
    expect(body.error.details).toEqual({ field: 'phone' });
  });

  it('400 VALIDATION_FAILED for an empty body, an unknown field (email) and bad formats', async () => {
    const { app, calls } = buildApp();

    const empty = await patch(app, { sid: 'alice', body: {} });
    expect(empty.status).toBe(400);
    expect(await errorCodeOf(empty)).toBe('VALIDATION_FAILED');

    const email = await patch(app, { sid: 'alice', body: { email: 'other@example.invalid' } });
    expect(email.status).toBe(400);
    const emailBody = errorEnvelopeSchema.parse(await email.json());
    expect(emailBody.error.code).toBe('VALIDATION_FAILED');
    const emailFields = emailBody.error.details?.['fields'] as {
      path: string;
      issue: string;
      code: string;
    }[];
    expect(
      emailFields.some((f) => f.code === 'unrecognized_keys' && f.issue.includes('email')),
    ).toBe(true);

    const badPhone = await patch(app, { sid: 'alice', body: { phone: '98765 43210' } });
    expect(badPhone.status).toBe(400);
    expect(await errorCodeOf(badPhone)).toBe('VALIDATION_FAILED');

    const badLocale = await patch(app, { sid: 'alice', body: { locale: 'English' } });
    expect(badLocale.status).toBe(400);
    expect(await errorCodeOf(badLocale)).toBe('VALIDATION_FAILED');

    const blankName = await patch(app, { sid: 'alice', body: { name: '   ' } });
    expect(blankName.status).toBe(400);
    expect(await errorCodeOf(blankName)).toBe('VALIDATION_FAILED');

    expect(calls.update).toHaveLength(0);
  });

  it('401 without a session; 403 for the wrong realm; 503 with no repository', async () => {
    const { app, calls } = buildApp();

    const anonymous = await patch(app, { body: { name: 'Nope' } });
    expect(anonymous.status).toBe(401);
    expect(await errorCodeOf(anonymous)).toBe('UNAUTHENTICATED');

    const wrongRealm = await patch(app, {
      sid: 'alice',
      body: { name: 'Nope' },
      headers: { host: 'admin.localhost' },
    });
    expect(wrongRealm.status).toBe(403);
    expect(await errorCodeOf(wrongRealm)).toBe('FORBIDDEN');
    expect(calls.update).toHaveLength(0);

    const noRepo = buildApp({ repository: null });
    const unavailable = await patch(noRepo.app, { sid: 'alice', body: { name: 'Alice' } });
    expect(unavailable.status).toBe(503);
    expect(await errorCodeOf(unavailable)).toBe('DEPENDENCY_UNAVAILABLE');
  });

  it('the body type is the contract UpdateMeRequest (compile-time check)', () => {
    const value: UpdateMeRequest = { name: 'Asha', locale: 'hi-IN' };
    expect(Object.keys(value).sort()).toEqual(['locale', 'name']);
  });
});

describe('PATCH /v1/me — request body parsing (P6-01R §D4): a client mistake is 400/415, never 500', () => {
  const rawPatch = (
    app: ReturnType<typeof createApp>,
    input: { headers?: Record<string, string>; body?: string } = {},
  ) =>
    app.request('/v1/me', {
      method: 'PATCH',
      headers: { cookie: 'sid=alice', 'x-request-id': REQUEST_ID, ...input.headers },
      ...(input.body === undefined ? {} : { body: input.body }),
    });

  it('malformed JSON with application/json → 400 VALIDATION_FAILED in the §9 envelope; repository untouched', async () => {
    const { app, calls } = buildApp();
    const res = await rawPatch(app, {
      headers: { 'content-type': 'application/json' },
      body: '{"name": ',
    });

    expect(res.status).toBe(400);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('VALIDATION_FAILED');
    expect(body.error.requestId).toBe(REQUEST_ID);
    expect(res.headers.get('x-request-id')).toBe(REQUEST_ID);
    expect(calls.update).toHaveLength(0);
  });

  it('empty body with application/json → 400 VALIDATION_FAILED (not 500)', async () => {
    const { app, calls } = buildApp();
    const res = await rawPatch(app, {
      headers: { 'content-type': 'application/json' },
      body: '',
    });

    expect(res.status).toBe(400);
    expect(await errorCodeOf(res)).toBe('VALIDATION_FAILED');
    expect(calls.update).toHaveLength(0);
  });

  it('non-JSON content types (text/plain, form-encoded) → 415 UNSUPPORTED_MEDIA_TYPE', async () => {
    const { app, calls } = buildApp();
    for (const contentType of ['text/plain', 'application/x-www-form-urlencoded']) {
      const res = await rawPatch(app, {
        headers: { 'content-type': contentType },
        body: '{"name":"Mallory"}',
      });
      expect(res.status, contentType).toBe(415);
      expect(await errorCodeOf(res), contentType).toBe('UNSUPPORTED_MEDIA_TYPE');
    }
    expect(calls.update).toHaveLength(0);
  });

  it('a body with no content-type → 415; no body and no content-type → 400 VALIDATION_FAILED', async () => {
    const { app, calls } = buildApp();

    const noType = await rawPatch(app, { body: '{"name":"Mallory"}' });
    expect(noType.status).toBe(415);
    expect(await errorCodeOf(noType)).toBe('UNSUPPORTED_MEDIA_TYPE');

    const nothing = await rawPatch(app);
    expect(nothing.status).toBe(400);
    expect(await errorCodeOf(nothing)).toBe('VALIDATION_FAILED');
    expect(calls.update).toHaveLength(0);
  });

  it('valid JSON that is not an object (null, array, string) → 400 VALIDATION_FAILED', async () => {
    const { app, calls } = buildApp();
    for (const payload of ['null', '[]', '"Alice"']) {
      const res = await rawPatch(app, {
        headers: { 'content-type': 'application/json' },
        body: payload,
      });
      expect(res.status, payload).toBe(400);
      expect(await errorCodeOf(res), payload).toBe('VALIDATION_FAILED');
    }
    expect(calls.update).toHaveLength(0);
  });

  it('a valid JSON body still updates the profile (the happy path is unchanged)', async () => {
    const { app } = buildApp();
    const res = await rawPatch(app, {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Alice Parsed' }),
    });

    expect(res.status).toBe(200);
    expect(userProfileSchema.parse(await res.json()).name).toBe('Alice Parsed');
  });
});
