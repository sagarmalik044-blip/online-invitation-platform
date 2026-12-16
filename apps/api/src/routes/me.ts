import { errorEnvelopeSchema, updateMeRequestSchema, userProfileSchema, z } from '@inv/contracts';
import { AppError, type Actor } from '@inv/core';
import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import type { Context } from 'hono';
import type { ApiEnv } from '../http/types.ts';
import type { UserProfileRepository } from '../modules/users/repository.ts';

/**
 * The users module's own-profile routes — P6-01 (ENDPOINT_CATALOGUE_R1 §2; FR-USER-01):
 *
 *   GET   /v1/me   → 200 profile        (policy `user:read`,  self only)
 *   PATCH /v1/me   → 200 profile        (policy `user:update`, self only; `{name?, phone?, locale?}`)
 *
 * Neither handler checks a permission: the single policy guard in `app.ts` has resolved the
 * session and the actor and called `can(actor, 'user:read' | 'user:update', own session, ctx)`
 * before the handler runs. The resource is the caller's own session (the guard's default for
 * a self-only action), so `ownershipOf` is `own` only for the actor's own account and the
 * cross-scope columns of the matrix deny every other tenant/event.
 *
 * Errors leave through the one error handler: `VALIDATION_FAILED` (400, details.fields[] —
 * also for a body that is not valid JSON or not an object), `UNAUTHENTICATED` (401 — no
 * session, or a session whose user row is gone), `FORBIDDEN` (403 — wrong realm or a denied
 * ownership cell), `ACCOUNT_SUSPENDED` (403 — the resolver refused a suspended account,
 * FR-USER-04), `DUPLICATE` (409 — the phone belongs to another account),
 * `UNSUPPORTED_MEDIA_TYPE` (415 — the body is not `application/json`), `INTERNAL` (500),
 * `DEPENDENCY_UNAVAILABLE` (503).
 */

export interface MeRouteDeps {
  /**
   * The users profile repository (real PostgreSQL through `serve.ts`; a fake in unit tests).
   * `null` keeps the routes and the OpenAPI document mounted without a database: a guarded
   * request then fails closed with `503 DEPENDENCY_UNAVAILABLE` (a deployment fault).
   */
  readonly repository: UserProfileRepository | null;
}

const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: errorEnvelopeSchema } },
});

const VALIDATION_400 = errorResponse(
  'VALIDATION_FAILED — body or query failed validation (details.fields[])',
);
const UNAUTHENTICATED_401 = errorResponse(
  'UNAUTHENTICATED — no session behind the cookie, or the account no longer exists',
);
const FORBIDDEN_403 = errorResponse(
  'FORBIDDEN — wrong realm, or the caller may not act on this profile',
);
const INTERNAL_500 = errorResponse(
  'INTERNAL — an unexpected failure; no internal detail is returned',
);
const DEPENDENCY_503 = errorResponse(
  'DEPENDENCY_UNAVAILABLE — a dependency is unreachable (Retry-After)',
);
const UNSUPPORTED_MEDIA_415 = errorResponse(
  'UNSUPPORTED_MEDIA_TYPE — the request body must be application/json',
);

export const getMeRoute = createRoute({
  method: 'get',
  path: '/me',
  operationId: 'users.getMe',
  tags: ['users'],
  summary: 'The caller’s own profile',
  description:
    'ENDPOINT_CATALOGUE_R1 §2 GET /me (FR-USER-01). Self only: the profile of the account ' +
    'behind the session cookie. `email` is read-only here (a change needs verification); ' +
    '`phone` is E.164 or null; `locale` is the stored BCP-47 tag.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': false,
  'x-fr': ['USER-01'],
  request: { query: z.strictObject({}) },
  responses: {
    200: {
      description: 'The caller’s profile',
      content: { 'application/json': { schema: userProfileSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const updateMeRoute = createRoute({
  method: 'patch',
  path: '/me',
  operationId: 'users.updateMe',
  tags: ['users'],
  summary: 'Edit the caller’s own profile (partial)',
  description:
    'ENDPOINT_CATALOGUE_R1 §2 PATCH /me (FR-USER-01): `{name?, phone?, locale?}` → profile. ' +
    'Naturally idempotent (`N`): the same body leaves the same stored profile. `phone: null` ' +
    'clears the stored phone; email is not editable here; unknown fields are rejected.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['USER-01'],
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: updateMeRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'The stored profile after the update',
      content: { 'application/json': { schema: userProfileSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    409: errorResponse('DUPLICATE — the phone number already belongs to another account'),
    415: UNSUPPORTED_MEDIA_415,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

function requireRepository(deps: MeRouteDeps): UserProfileRepository {
  if (deps.repository === null) {
    // The route is mounted without a store: a deployment fault, not a missing profile.
    throw new AppError('DEPENDENCY_UNAVAILABLE');
  }
  return deps.repository;
}

function requireActor(c: Context<ApiEnv>): Actor {
  const actor = c.get('policyActor');
  if (actor === undefined) {
    // The policy guard sets the actor on every allowed request; nothing reaches a handler
    // without it. Fail closed if that invariant is ever broken.
    throw new AppError('UNAUTHENTICATED');
  }
  return actor;
}

export function registerMeRoutes(app: OpenAPIHono<ApiEnv>, deps: MeRouteDeps): void {
  app.openapi(getMeRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const profile = await repository.getProfile(actor);
    return c.json(profile, 200);
  });

  app.openapi(updateMeRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const body = c.req.valid('json');
    const profile = await repository.updateProfile({ actor, body });
    return c.json(profile, 200);
  });
}
