import {
  bulkDeleteGuestsRequestSchema,
  bulkDeleteGuestsResponseSchema,
  createGuestRequestSchema,
  errorEnvelopeSchema,
  guestCeremonyTicksSchema,
  guestListResponseSchema,
  guestSchema,
  listGuestsQuerySchema,
  setGuestCeremoniesRequestSchema,
  setGuestsCeremoniesRequestSchema,
  setGuestsCeremoniesResponseSchema,
  updateGuestRequestSchema,
  z,
} from '@inv/contracts';
import { AppError, type Actor } from '@inv/core';
import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import type { Context } from 'hono';
import type { ApiEnv } from '../http/types.ts';
import type { GuestsRepository } from '../modules/guests/repository.ts';

/**
 * The guests core routes — P6-05 (ENDPOINT_CATALOGUE_R1 §7 lines 125–131; PHASE6-PLAN §P6-05;
 * FR-GST-01, 06, 07, 08, 09; L-2).
 *
 *   GET    /v1/events/{eventId}/guests                              → 200 {data[], page}  `guest:read`
 *   POST   /v1/events/{eventId}/guests               (K)            → 201 guest (ETag)    `guest:create`
 *   PATCH  /v1/events/{eventId}/guests/{guestId}     (If-Match)     → 200 guest (ETag)    `guest:update`
 *   DELETE /v1/events/{eventId}/guests/{guestId}                    → 204                 `guest:delete`
 *   POST   /v1/events/{eventId}/guests:bulk-delete   (K)            → 200 {deleted}       `guest:delete`
 *   PUT    /v1/events/{eventId}/guests/{guestId}/ceremonies         → 200 ticks           `guest:ceremony.set`
 *   POST   /v1/events/{eventId}/guests:set-ceremonies (K)           → 200 {updated}       `guest:ceremony.set`
 *
 * None of these handlers checks a permission: the single policy guard in `app.ts` resolves
 * the parent event and calls `can(actor, action, event, ctx)` before the handler runs. A
 * guest id that is not in the event (or was soft-deleted) answers 404 NOT_FOUND from the
 * repository — uniform, no existence oracle.
 *
 * 404 paths are 400 `VALIDATION_FAILED` (the ids are uuids — anything else never reaches
 * PostgreSQL), 401 `UNAUTHENTICATED`, 403 `FORBIDDEN`, 404 `NOT_FOUND`, 409 `DUPLICATE`
 * (`details.existingGuestId`, `details.field`) or `IDEMPOTENCY_KEY_REUSED` /
 * `IDEMPOTENCY_IN_PROGRESS`, 412 `VERSION_MISMATCH` (`details.currentVersion`),
 * 500 `INTERNAL`, 503 `DEPENDENCY_UNAVAILABLE`.
 *
 * Note on the custom-method paths (`guests:bulk-delete`, `guests:set-ceremonies`): the colon
 * is part of one path segment, not a route parameter — Hono treats a segment that does not
 * begin with `:` as a literal, so the canonical catalogue paths route as written.
 */

export interface GuestRouteDeps {
  /**
   * The guests repository (real PostgreSQL through `serve.ts`; a fake in unit tests).
   * `null` keeps the routes and the OpenAPI document mounted without a database; a request
   * the guard lets through then answers `503 DEPENDENCY_UNAVAILABLE` (fail closed).
   */
  readonly repository: GuestsRepository | null;
}

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

/** Path params: ids are UUIDs (the `@db.Uuid` columns); anything else is a 400, not a DB error. */
const eventParamsSchema = z.strictObject({ eventId: z.uuid() });
const guestParamsSchema = z.strictObject({ eventId: z.uuid(), guestId: z.uuid() });

const idempotencyHeaderSchema = z.object({
  'idempotency-key': z
    .string()
    .regex(IDEMPOTENCY_KEY_PATTERN, 'Idempotency-Key must be 16-64 chars of [A-Za-z0-9_-]'),
});
const ifMatchHeaderSchema = z.object({
  'if-match': z.string().min(1, 'If-Match is required on PATCH of a guest (the ETag)'),
});

const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: errorEnvelopeSchema } },
});

const VALIDATION_400 = errorResponse(
  'VALIDATION_FAILED — body, path, query or required header failed validation (details.fields[])',
);
const UNAUTHENTICATED_401 = errorResponse('UNAUTHENTICATED — no session behind the cookie');
const FORBIDDEN_403 = errorResponse(
  'FORBIDDEN — wrong realm, wrong tenant, another event, or the role is not the workspace owner',
);
const NOT_FOUND_404 = errorResponse(
  'NOT_FOUND — the event or guest does not exist (uniform: no existence oracle)',
);
const INTERNAL_500 = errorResponse(
  'INTERNAL — an unexpected failure; no internal detail is returned',
);
const DEPENDENCY_503 = errorResponse(
  'DEPENDENCY_UNAVAILABLE — a dependency is unreachable (Retry-After)',
);

export const listGuestsRoute = createRoute({
  method: 'get',
  path: '/events/{eventId}/guests',
  operationId: 'guests.listGuests',
  tags: ['guests'],
  summary: 'List the event’s guests (cursor; no token fields)',
  description:
    'ENDPOINT_CATALOGUE_R1 §7 line 125 (FR-GST-08). Cursor list of the event’s guests, ' +
    'soft-deleted guests excluded; the guest representation carries no token or link field. ' +
    '`?q&filter[status]&filter[group]&filter[ceremony]&sort&limit&cursor` — `sort` is one of ' +
    '`name`, `-name`, `createdAt`, `-createdAt` (default `name`); `limit` defaults to 50 ' +
    '(max 200). Workspace owner only, on their own event.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': false,
  'x-fr': ['GST-08'],
  request: {
    params: eventParamsSchema,
    query: listGuestsQuerySchema,
  },
  responses: {
    200: {
      description: 'The guests of the event, one page at a time',
      content: { 'application/json': { schema: guestListResponseSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const createGuestRoute = createRoute({
  method: 'post',
  path: '/events/{eventId}/guests',
  operationId: 'guests.createGuest',
  tags: ['guests'],
  summary: 'Add a guest to an event (E.164 phone, duplicate detection)',
  description:
    'ENDPOINT_CATALOGUE_R1 §7 line 126 (FR-GST-01, 06, 07). `{name, phone?, email?, group?, ' +
    'ceremonyIds?[], notes?}` → guest. `phone` is normalised to E.164 with libphonenumber-js ' +
    '(default region IN; never a model — ADR-011 §2); an invalid number is 400 on `phone`. ' +
    'A phone already on a non-deleted guest of the event — or the same normalised name in the ' +
    'same group — is `409 DUPLICATE` with `details.existingGuestId` (and `details.field`). ' +
    '`group` is found-or-created in `guest_groups`. Idempotency-Key required (`K`): a replay ' +
    'answers the stored response with `Idempotent-Replayed: true`. Returns the guest and its ' +
    '`ETag` (the strong content hash PATCH takes in `If-Match`).',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['GST-01', 'GST-06', 'GST-07'],
  request: {
    params: eventParamsSchema,
    headers: idempotencyHeaderSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: createGuestRequestSchema } },
    },
  },
  responses: {
    201: {
      description:
        'The created guest; the `ETag` header carries the current version (If-Match for PATCH)',
      content: { 'application/json': { schema: guestSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    409: errorResponse(
      'DUPLICATE (details.field = phone|name, details.existingGuestId), IDEMPOTENCY_KEY_REUSED or IDEMPOTENCY_IN_PROGRESS',
    ),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const updateGuestRoute = createRoute({
  method: 'patch',
  path: '/events/{eventId}/guests/{guestId}',
  operationId: 'guests.updateGuest',
  tags: ['guests'],
  summary: 'Edit a guest (partial; If-Match)',
  description:
    'ENDPOINT_CATALOGUE_R1 §7 line 127 (FR-GST-01). Partial update, workspace owner only. ' +
    '`If-Match` is required with the current `ETag` (API_CONVENTIONS §3): a stale or missing ' +
    'value is `412 VERSION_MISMATCH` carrying `details.currentVersion`. `null` clears ' +
    '`phone`, `email`, `group` or `notes`. `phone` is normalised to E.164; a collision is ' +
    '`409 DUPLICATE` with `details.existingGuestId`.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['GST-01', 'GST-06', 'GST-07'],
  request: {
    params: guestParamsSchema,
    headers: ifMatchHeaderSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: updateGuestRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'The updated guest; the `ETag` header carries the new version',
      content: { 'application/json': { schema: guestSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    409: errorResponse('DUPLICATE — details.field = phone|name, details.existingGuestId'),
    412: errorResponse(
      'VERSION_MISMATCH — the guest changed; details.currentVersion carries the current ETag',
    ),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const deleteGuestRoute = createRoute({
  method: 'delete',
  path: '/events/{eventId}/guests/{guestId}',
  operationId: 'guests.deleteGuest',
  tags: ['guests'],
  summary: 'Soft-delete a guest (status REMOVED)',
  description:
    'ENDPOINT_CATALOGUE_R1 §7 line 128 (FR-GST-01, INV-03). Soft delete only: `deleted_at` ' +
    'is set and `status` becomes `REMOVED`, the guest’s function ticks are removed and a ' +
    '`guest.removed` outbox row is appended in the same transaction (P6-06 revokes the active ' +
    'link on that event). The guest disappears from the list; the phone can be added again. ' +
    'Answers 204; a repeat or unknown guest is 404 NOT_FOUND.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['GST-01', 'INV-03'],
  request: {
    params: guestParamsSchema,
  },
  responses: {
    204: { description: 'The guest was soft-deleted (status REMOVED)' },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const bulkDeleteGuestsRoute = createRoute({
  method: 'post',
  path: '/events/{eventId}/guests:bulk-delete',
  operationId: 'guests.bulkDeleteGuests',
  tags: ['guests'],
  summary: 'Soft-delete several guests (bulk; Idempotency-Key)',
  description:
    'ENDPOINT_CATALOGUE_R1 §7 line 129 (FR-GST-01). `{guestIds[]}` → `{deleted}`: the number ' +
    'of guests soft-deleted by this call (`deleted_at` + `status REMOVED`, ticks removed, one ' +
    '`guest.removed` outbox row per guest). Ids that are unknown, already deleted or not in ' +
    'this event are skipped and not counted — repeating the call with a new key answers ' +
    '`{deleted: 0}`. Idempotency-Key required (`K`).',
  'x-realm': 'customer',
  'x-rate-class': 'bulk',
  'x-idempotent': true,
  'x-fr': ['GST-01'],
  request: {
    params: eventParamsSchema,
    headers: idempotencyHeaderSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: bulkDeleteGuestsRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'How many guests this call soft-deleted',
      content: { 'application/json': { schema: bulkDeleteGuestsResponseSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    409: errorResponse('IDEMPOTENCY_KEY_REUSED or IDEMPOTENCY_IN_PROGRESS'),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const setGuestCeremoniesRoute = createRoute({
  method: 'put',
  path: '/events/{eventId}/guests/{guestId}/ceremonies',
  operationId: 'guests.setGuestCeremonies',
  tags: ['guests'],
  summary: 'Set a guest’s function ticks (the complete list; L-2)',
  description:
    'ENDPOINT_CATALOGUE_R1 §7 line 130 (FR-GST-09, L-2). `{ceremonyIds[]}` → the guest’s ' +
    'function ticks `{guestId, ceremonyIds}`. The list is the complete set: ticks not listed ' +
    'are removed, missing ones are inserted (naturally idempotent). Every id must be a ' +
    'non-deleted function of the same event — anything else is 400 on `ceremonyIds`.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['GST-09', 'L-2'],
  request: {
    params: guestParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: setGuestCeremoniesRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'The guest’s function ticks after the replace',
      content: { 'application/json': { schema: guestCeremonyTicksSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const setGuestsCeremoniesRoute = createRoute({
  method: 'post',
  path: '/events/{eventId}/guests:set-ceremonies',
  operationId: 'guests.setGuestsCeremonies',
  tags: ['guests'],
  summary: 'Set function ticks for several guests (bulk; Idempotency-Key)',
  description:
    'ENDPOINT_CATALOGUE_R1 §7 line 131 (FR-GST-09, L-2). `{guestIds[], add[], remove[]}` → ' +
    '`{updated}`: the number of guests whose tick set actually changed. Every guest id must ' +
    'belong to the event (unknown or deleted ids are skipped); `add` and `remove` name ' +
    'functions of the same event and must not overlap (400). Idempotency-Key required (`K`).',
  'x-realm': 'customer',
  'x-rate-class': 'bulk',
  'x-idempotent': true,
  'x-fr': ['GST-09', 'L-2'],
  request: {
    params: eventParamsSchema,
    headers: idempotencyHeaderSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: setGuestsCeremoniesRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'How many guests’ tick sets changed',
      content: { 'application/json': { schema: setGuestsCeremoniesResponseSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    409: errorResponse('IDEMPOTENCY_KEY_REUSED or IDEMPOTENCY_IN_PROGRESS'),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

function requireRepository(deps: GuestRouteDeps): GuestsRepository {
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

export function registerGuestRoutes(app: OpenAPIHono<ApiEnv>, deps: GuestRouteDeps): void {
  app.openapi(listGuestsRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');
    const query = c.req.valid('query');
    const result = await repository.listGuests({ eventId, actor, query });
    return c.json(result, 200);
  });

  app.openapi(createGuestRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');
    const headers = c.req.valid('header');
    const body = c.req.valid('json');

    const result = await repository.createGuest({
      eventId,
      body,
      actor,
      requestId: c.get('requestId'),
      idempotencyKey: headers['idempotency-key'],
    });
    c.header('ETag', result.etag);
    if (result.replayed) c.header('Idempotent-Replayed', 'true');
    return c.json(result.guest, 201);
  });

  app.openapi(updateGuestRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId, guestId } = c.req.valid('param');
    const headers = c.req.valid('header');
    const body = c.req.valid('json');

    const result = await repository.updateGuest({
      eventId,
      guestId,
      body,
      actor,
      requestId: c.get('requestId'),
      ifMatch: headers['if-match'],
    });
    c.header('ETag', result.etag);
    return c.json(result.guest, 200);
  });

  app.openapi(deleteGuestRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId, guestId } = c.req.valid('param');

    await repository.deleteGuest({
      eventId,
      guestId,
      actor,
      requestId: c.get('requestId'),
    });
    return c.body(null, 204);
  });

  app.openapi(bulkDeleteGuestsRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');
    const headers = c.req.valid('header');
    const body = c.req.valid('json');

    const result = await repository.bulkDeleteGuests({
      eventId,
      body,
      actor,
      requestId: c.get('requestId'),
      idempotencyKey: headers['idempotency-key'],
    });
    if (result.replayed) c.header('Idempotent-Replayed', 'true');
    return c.json({ deleted: result.deleted }, 200);
  });

  app.openapi(setGuestCeremoniesRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId, guestId } = c.req.valid('param');
    const body = c.req.valid('json');

    const ticks = await repository.setGuestCeremonies({
      eventId,
      guestId,
      body,
      actor,
      requestId: c.get('requestId'),
    });
    return c.json(ticks, 200);
  });

  app.openapi(setGuestsCeremoniesRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');
    const headers = c.req.valid('header');
    const body = c.req.valid('json');

    const result = await repository.setGuestsCeremonies({
      eventId,
      body,
      actor,
      requestId: c.get('requestId'),
      idempotencyKey: headers['idempotency-key'],
    });
    if (result.replayed) c.header('Idempotent-Replayed', 'true');
    return c.json({ updated: result.updated }, 200);
  });
}
