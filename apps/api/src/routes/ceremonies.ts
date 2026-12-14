import {
  ceremonySchema,
  createCeremonyRequestSchema,
  errorEnvelopeSchema,
  updateCeremonyRequestSchema,
  z,
} from '@inv/contracts';
import { AppError, type Actor } from '@inv/core';
import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import type { Context } from 'hono';
import type { ApiEnv } from '../http/types.ts';
import type { CeremonyRepository } from '../modules/ceremonies/repository.ts';

/**
 * The events module's functions (ceremonies) — the P5-17 "Hello module" routes
 * (ENDPOINT_CATALOGUE_R1 §5 lines 102–104; FR-EVT-03; L-2; MR-04).
 *
 *   POST   /v1/events/{eventId}/ceremonies               → 201 ceremony  (Idempotency-Key)
 *   PATCH  /v1/events/{eventId}/ceremonies/{ceremonyId}  → 200 ceremony  (If-Match, ETag)
 *   DELETE /v1/events/{eventId}/ceremonies/{ceremonyId}  → 204           (guest ticks removed)
 *
 * None of these handlers checks a permission: the single policy guard in `app.ts` has already
 * resolved the actor and the parent event and called `can(actor, 'event:ceremony.*', event, ctx)`
 * before the handler runs. A denied call never reaches this file.
 *
 * Errors leave through the one error handler: `VALIDATION_FAILED` (400, details.fields[]),
 * `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404 — unknown event or ceremony,
 * uniform), `IDEMPOTENCY_KEY_REUSED` / `IDEMPOTENCY_IN_PROGRESS` (409), `VERSION_MISMATCH`
 * (412 with `details.currentVersion`), `DEPENDENCY_UNAVAILABLE` (503).
 */

export interface CeremonyRouteDeps {
  /**
   * The ceremonies repository (real PostgreSQL through `serve.ts`; a fake in unit tests).
   * `null` keeps the routes and the OpenAPI document mounted without a database — the guard's
   * ownership lookup resolves every event to not-found, exactly like the P5-09 example.
   */
  readonly repository: CeremonyRepository | null;
}

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

/** Path params: ids are UUIDs (the `@db.Uuid` columns); anything else is a 400, not a DB error. */
const eventParamsSchema = z.strictObject({ eventId: z.uuid() });
const ceremonyParamsSchema = z.strictObject({ eventId: z.uuid(), ceremonyId: z.uuid() });

/**
 * Required headers are validated at the edge through the same zod → 400 `VALIDATION_FAILED`
 * path as the body (API_CONVENTIONS §3: `Idempotency-Key` format 16–64 chars `[A-Za-z0-9_-]`;
 * `If-Match: "<version>"` on PATCH). Non-strict `z.object` because the request carries many
 * other headers; declared keys are required, unknown ones are ignored.
 */
const idempotencyHeaderSchema = z.object({
  'idempotency-key': z
    .string()
    .regex(IDEMPOTENCY_KEY_PATTERN, 'Idempotency-Key must be 16-64 chars of [A-Za-z0-9_-]'),
});
const ifMatchHeaderSchema = z.object({
  'if-match': z.string().min(1, 'If-Match is required on PATCH of a versioned resource'),
});

const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: errorEnvelopeSchema } },
});

const VALIDATION_400 = errorResponse(
  'VALIDATION_FAILED — body, path or required header failed validation (details.fields[])',
);
const UNAUTHENTICATED_401 = errorResponse('UNAUTHENTICATED — no session behind the cookie');
const FORBIDDEN_403 = errorResponse(
  'FORBIDDEN — wrong realm, wrong tenant, another event, or the role is not the workspace owner',
);
const NOT_FOUND_404 = errorResponse(
  'NOT_FOUND — the event or function does not exist (uniform: no existence oracle)',
);
const INTERNAL_500 = errorResponse(
  'INTERNAL — an unexpected failure; no internal detail is returned',
);
const DEPENDENCY_503 = errorResponse(
  'DEPENDENCY_UNAVAILABLE — a dependency is unreachable (Retry-After)',
);

export const createCeremonyRoute = createRoute({
  method: 'post',
  path: '/events/{eventId}/ceremonies',
  operationId: 'events.createCeremony',
  tags: ['events'],
  summary: 'Add a function (ceremony) to an event',
  description:
    'ENDPOINT_CATALOGUE_R1 §5 line 102 (FR-EVT-03, L-2; multi-ceremony functions). Workspace ' +
    'owner only on their own event. Idempotency-Key required (`K`): a replay answers the ' +
    'stored response with `Idempotent-Replayed: true`. Returns the ceremony and its `ETag` ' +
    '(the strong content hash PATCH takes in `If-Match`). The outbox event `event.updated` is ' +
    'appended in the same transaction.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['EVT-03', 'L-2'],
  request: {
    params: eventParamsSchema,
    headers: idempotencyHeaderSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: createCeremonyRequestSchema } },
    },
  },
  responses: {
    201: {
      description:
        'The created function; the `ETag` header carries the current version (If-Match for PATCH)',
      content: { 'application/json': { schema: ceremonySchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    409: errorResponse(
      'IDEMPOTENCY_KEY_REUSED (same key, different request) or IDEMPOTENCY_IN_PROGRESS (retry after 2 s)',
    ),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const updateCeremonyRoute = createRoute({
  method: 'patch',
  path: '/events/{eventId}/ceremonies/{ceremonyId}',
  operationId: 'events.updateCeremony',
  tags: ['events'],
  summary: 'Edit a function (ceremony) of an event (partial; If-Match)',
  description:
    'ENDPOINT_CATALOGUE_R1 §5 line 103 (FR-EVT-03, L-2). Partial update, workspace owner only. ' +
    '`If-Match` is required with the current `ETag` (API_CONVENTIONS §3): a stale value is ' +
    '`412 VERSION_MISMATCH` carrying `details.currentVersion`. `null` clears `kind`, `endsAt`, ' +
    '`venue` or `dressCode`.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['EVT-03', 'L-2'],
  request: {
    params: ceremonyParamsSchema,
    headers: ifMatchHeaderSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: updateCeremonyRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'The updated function; the `ETag` header carries the new version',
      content: { 'application/json': { schema: ceremonySchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    412: errorResponse(
      'VERSION_MISMATCH — the function changed; details.currentVersion carries the current ETag',
    ),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const deleteCeremonyRoute = createRoute({
  method: 'delete',
  path: '/events/{eventId}/ceremonies/{ceremonyId}',
  operationId: 'events.deleteCeremony',
  tags: ['events'],
  summary: 'Remove a function (ceremony) from an event',
  description:
    'ENDPOINT_CATALOGUE_R1 §5 line 104 (FR-EVT-03, L-2). Soft delete (`deleted_at`, DATA_MODEL ' +
    '§1) and the guest ticks for the function (`guest_ceremony_access`) are removed in the same ' +
    'transaction. Workspace owner only; answers 204.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['EVT-03', 'L-2'],
  request: {
    params: ceremonyParamsSchema,
  },
  responses: {
    204: { description: 'The function was removed and its guest ticks were removed' },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

function requireRepository(deps: CeremonyRouteDeps): CeremonyRepository {
  if (deps.repository === null) {
    // The route is mounted without a store: a deployment fault, not a missing resource.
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

export function registerCeremonyRoutes(app: OpenAPIHono<ApiEnv>, deps: CeremonyRouteDeps): void {
  app.openapi(createCeremonyRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');
    const headers = c.req.valid('header');
    const body = c.req.valid('json');

    const result = await repository.createCeremony({
      eventId,
      body,
      actor,
      requestId: c.get('requestId'),
      idempotencyKey: headers['idempotency-key'],
    });
    c.header('ETag', result.etag);
    if (result.replayed) c.header('Idempotent-Replayed', 'true');
    return c.json(result.ceremony, 201);
  });

  app.openapi(updateCeremonyRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId, ceremonyId } = c.req.valid('param');
    const headers = c.req.valid('header');
    const body = c.req.valid('json');

    const result = await repository.updateCeremony({
      eventId,
      ceremonyId,
      body,
      actor,
      requestId: c.get('requestId'),
      ifMatch: headers['if-match'],
    });
    c.header('ETag', result.etag);
    return c.json(result.ceremony, 200);
  });

  app.openapi(deleteCeremonyRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId, ceremonyId } = c.req.valid('param');

    await repository.deleteCeremony({
      eventId,
      ceremonyId,
      actor,
      requestId: c.get('requestId'),
    });
    return c.body(null, 204);
  });
}
