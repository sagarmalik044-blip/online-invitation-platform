import {
  createEventRequestSchema,
  errorEnvelopeSchema,
  eventDetailSchema,
  eventListResponseSchema,
  eventSchema,
  linkLifetimeResponseSchema,
  listEventsQuerySchema,
  updateEventRequestSchema,
  z,
} from '@inv/contracts';
import { AppError, type Actor, type Clock } from '@inv/core';
import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import type { Context } from 'hono';
import type { ApiEnv } from '../http/types.ts';
import { buildEventCalendarIcs, type IcsEventInput } from '../modules/events/ics.ts';
import type { EventCalendarData, EventRepository } from '../modules/events/repository.ts';

/**
 * The events core routes — P6-02 (ENDPOINT_CATALOGUE_R1 §5 lines 94–105; FR-EVT-01..04,
 * 06..07; L-1; OD-01c).
 *
 *   POST   /v1/events                            → 201 event          (Idempotency-Key; ETag)
 *   GET    /v1/events                            → 200 {data[], page} (filter[status], cursor)
 *   GET    /v1/events/{eventId}                  → 200 event + readiness checklist (ETag)
 *   PATCH  /v1/events/{eventId}                  → 200 event          (If-Match; ETag)
 *   POST   /v1/events/{eventId}/archive          → 200 event (ARCHIVED; naturally idempotent)
 *   GET    /v1/events/{eventId}/link-lifetime    → 200 {linksEndAt}   (computed live, L-1)
 *   GET    /v1/events/{eventId}/calendar.ics     → 200 text/calendar  (FR-EVT-06)
 *
 * None of these handlers checks a permission: the single policy guard in `app.ts` has
 * already resolved the actor and the resource and called `can(actor, 'event:create' |
 * 'event:read' | 'event:update' | 'event:archive', resource, ctx)` before the handler runs.
 * A denied call never reaches this file. Creation is decided on the caller's personal
 * workspace (`event:create`), every per-event route on the event row (`event:read` /
 * `event:update` / `event:archive`).
 *
 * Errors leave through the one error handler: `VALIDATION_FAILED` (400, details.fields[]),
 * `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404 — unknown event, uniform),
 * `DUPLICATE` / `STATE_TRANSITION_INVALID` / `IDEMPOTENCY_KEY_REUSED` /
 * `IDEMPOTENCY_IN_PROGRESS` (409), `VERSION_MISMATCH` (412 with details.currentVersion),
 * `DEPENDENCY_UNAVAILABLE` (503).
 */

export interface EventRouteDeps {
  /**
   * The events repository (real PostgreSQL through `serve.ts`; a fake in unit tests).
   * `null` keeps the routes and the OpenAPI document mounted without a database: the guard's
   * ownership lookup resolves every resource to not-found (404), and a handler that is
   * reached anyway fails closed with `503 DEPENDENCY_UNAVAILABLE`.
   */
  readonly repository: EventRepository | null;
  /** The injected clock (DTSTAMP of the ICS file; deterministic in tests). */
  readonly clock: Clock;
}

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

/**
 * Path params. The event id is an opaque string at the edge (API_CONVENTIONS §4: "IDs are
 * opaque strings"): a non-uuid value is not a validation error but an unknown event — the
 * guard's lookup returns null and the answer is the uniform `404 NOT_FOUND` (no existence
 * oracle), exactly as the P5-09 protected example answered before this module replaced it.
 */
const eventParamsSchema = z.strictObject({ eventId: z.string().min(1) });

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
  'NOT_FOUND — the event does not exist (uniform: no existence oracle)',
);
const INTERNAL_500 = errorResponse(
  'INTERNAL — an unexpected failure; no internal detail is returned',
);
const DEPENDENCY_503 = errorResponse(
  'DEPENDENCY_UNAVAILABLE — a dependency is unreachable (Retry-After)',
);

export const createEventRoute = createRoute({
  method: 'post',
  path: '/events',
  operationId: 'events.createEvent',
  tags: ['events'],
  summary: 'Create an event (DRAFT) in the caller’s personal workspace',
  description:
    'ENDPOINT_CATALOGUE_R1 §5 line 94 (FR-EVT-01). `{type, title, slug, startsAt{local,timeZone}, ' +
    'childEvent, parentalConsent?}` → event (DRAFT). Workspace owner only. `type` is an ACTIVE ' +
    '`event_types` slug (the seeded taxonomy); `parentalConsent: true` is required when ' +
    '`childEvent` is true (ADR-009 Amendment 2). Idempotency-Key required (`K`): a replay ' +
    'answers the stored response with `Idempotent-Replayed: true`. Returns the event and its ' +
    '`ETag` (`"<lockVersion>"`, the `If-Match` PATCH takes). `event.created` is appended to ' +
    'the outbox in the same transaction.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['EVT-01'],
  request: {
    headers: idempotencyHeaderSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: createEventRequestSchema } },
    },
  },
  responses: {
    201: {
      description:
        'The created event; the `ETag` header carries the current version (If-Match for PATCH)',
      content: { 'application/json': { schema: eventSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: errorResponse('NOT_FOUND — the caller has no workspace to create the event in'),
    409: errorResponse(
      'DUPLICATE (slug already taken or retired), IDEMPOTENCY_KEY_REUSED (same key, different request) or IDEMPOTENCY_IN_PROGRESS (retry after 2 s)',
    ),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const listEventsRoute = createRoute({
  method: 'get',
  path: '/events',
  operationId: 'events.listEvents',
  tags: ['events'],
  summary: 'List the caller’s events (cursor-paginated; filter[status])',
  description:
    'ENDPOINT_CATALOGUE_R1 §5 line 95 (FR-EVT-01). `?filter[status]=DRAFT,PUBLISHED&limit=50&cursor=` ' +
    '→ `{data[], page{nextCursor, hasMore}}` (API_CONVENTIONS §6: limit default 50, max 200; ' +
    'undeclared filters or parameters are 400 VALIDATION_FAILED). Workspace owner only: the ' +
    'list covers the workspaces where the caller holds the OWNER role, newest first.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': false,
  'x-fr': ['EVT-01'],
  request: {
    query: listEventsQuerySchema,
  },
  responses: {
    200: {
      description: 'The caller’s events, newest first',
      content: { 'application/json': { schema: eventListResponseSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: errorResponse('NOT_FOUND — the caller has no workspace'),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const getEventRoute = createRoute({
  method: 'get',
  path: '/events/{eventId}',
  operationId: 'events.getEvent',
  tags: ['events'],
  summary: 'Read an event with its readiness checklist',
  description:
    'ENDPOINT_CATALOGUE_R1 §5 line 96 (FR-EVT-01, EVT-07). The event plus the readiness ' +
    'checklist (P6-02’s items: `venue`, `ceremonies`; later cards extend `items[]` additively). ' +
    'Workspace owner only on their own event; another host in the same tenant is 403 FORBIDDEN, ' +
    'another tenant 404 NOT_FOUND (RLS returns 0 rows). The `ETag` header carries the current ' +
    'version (`"<lockVersion>"`).',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': false,
  'x-fr': ['EVT-01', 'EVT-07'],
  request: {
    params: eventParamsSchema,
  },
  responses: {
    200: {
      description: 'The event and its readiness checklist; the `ETag` header carries the version',
      content: { 'application/json': { schema: eventDetailSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const updateEventRoute = createRoute({
  method: 'patch',
  path: '/events/{eventId}',
  operationId: 'events.updateEvent',
  tags: ['events'],
  summary: 'Edit an event (partial; If-Match on lock_version)',
  description:
    'ENDPOINT_CATALOGUE_R1 §5 line 97 (FR-EVT-01, EVT-04). Partial update of `type`, `title`, ' +
    '`slug`, `startsAt`, `endsAt`, `childEvent` (+ `parentalConsent`), `venue` (`placeId`, ' +
    'address, city, `mapsUrl` https only; `null` clears the venue). `If-Match` is required with ' +
    'the current `ETag` (`"<lockVersion>"`); a stale value is `412 VERSION_MISMATCH` carrying ' +
    '`details.currentVersion`, and two concurrent writers with the same `If-Match` yield ' +
    'exactly one 200 and one 412 (row lock + `lock_version` compare-and-set). A slug change ' +
    'appends the old slug to `event_slug_history`; a slug taken or retired is `409 DUPLICATE`. ' +
    '`event.updated` is appended to the outbox in the same transaction.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['EVT-01', 'EVT-04'],
  request: {
    params: eventParamsSchema,
    headers: ifMatchHeaderSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: updateEventRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'The updated event; the `ETag` header carries the new version',
      content: { 'application/json': { schema: eventSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    409: errorResponse('DUPLICATE — the slug is already taken or retired for this tenant'),
    412: errorResponse(
      'VERSION_MISMATCH — the event changed; details.currentVersion carries the current ETag',
    ),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const archiveEventRoute = createRoute({
  method: 'post',
  path: '/events/{eventId}/archive',
  operationId: 'events.archiveEvent',
  tags: ['events'],
  summary: 'Archive an event (DRAFT, PUBLISHED or ENDED → ARCHIVED)',
  description:
    'ENDPOINT_CATALOGUE_R1 §5 line 98 (FR-EVT-02). Workspace owner only. Naturally idempotent ' +
    '(`N`): archiving an already-ARCHIVED event answers 200 with the stored event. A SUSPENDED ' +
    'event is `409 STATE_TRANSITION_INVALID` — only the staff path changes it (L-18). Links ' +
    'keep showing the friendly page (BR-71). `event.archived` is appended to the outbox in the ' +
    'same transaction; `lock_version` is bumped.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['EVT-02'],
  request: {
    params: eventParamsSchema,
  },
  responses: {
    200: {
      description: 'The archived event; the `ETag` header carries the new version',
      content: { 'application/json': { schema: eventSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    409: errorResponse(
      'STATE_TRANSITION_INVALID — a SUSPENDED event cannot be archived by its host',
    ),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const linkLifetimeRoute = createRoute({
  method: 'get',
  path: '/events/{eventId}/link-lifetime',
  operationId: 'events.getLinkLifetime',
  tags: ['events'],
  summary: 'When the event’s guest links stop being live (computed live, L-1)',
  description:
    'ENDPOINT_CATALOGUE_R1 §5 line 105 (L-1; BR-72; ADR-018). `{linksEndAt}`: the end of the ' +
    'local event day (the day the last ceremony ends, in the event’s timezone) plus N hours, ' +
    'where N is the admin-only per-event override else the live setting ' +
    '`events.link_lifetime_hours_after_event_day` (default 24). Read at request time and never ' +
    'stored, so an admin setting change applies at once to existing events.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': false,
  'x-fr': ['EVT-01', 'L-1'],
  request: {
    params: eventParamsSchema,
  },
  responses: {
    200: {
      description: 'When the guest links end (UTC instant)',
      content: { 'application/json': { schema: linkLifetimeResponseSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const eventCalendarRoute = createRoute({
  method: 'get',
  path: '/events/{eventId}/calendar.ics',
  operationId: 'events.getEventCalendar',
  tags: ['events'],
  summary: 'The event calendar (ICS; one VEVENT per function)',
  description:
    'ENDPOINT_CATALOGUE_R1 §5 line 101 (FR-EVT-06). An RFC 5545 `text/calendar` file: one ' +
    'VEVENT per function (ceremony), or one VEVENT for the event itself when it has no ' +
    'functions yet. Instants are UTC (`DTSTART:…Z`), so every calendar app shows the correct ' +
    'local time; the event’s zone travels in `X-WR-TIMEZONE`. The file is private, no-store.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': false,
  'x-fr': ['EVT-06'],
  request: {
    params: eventParamsSchema,
  },
  responses: {
    200: {
      description: 'The event calendar file (RFC 5545)',
      content: { 'text/calendar': { schema: z.string() } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

function requireRepository(deps: EventRouteDeps): EventRepository {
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

function locationOf(parts: readonly (string | null)[]): string | null {
  const joined = parts
    .filter((part): part is string => part !== null && part.length > 0)
    .join(', ');
  return joined.length === 0 ? null : joined;
}

/** Map the event + ceremonies to the ICS entries: one per ceremony, else the event itself. */
export function icsEntriesOf(data: EventCalendarData): IcsEventInput[] {
  if (data.ceremonies.length > 0) {
    return data.ceremonies.map((ceremony) => ({
      uid: `${ceremony.id}@invitationhub.store`,
      summary: ceremony.name,
      startsAt: ceremony.startsAt,
      endsAt: ceremony.endsAt,
      location: locationOf([ceremony.venueName, ceremony.venueAddress, ceremony.venueCity]),
    }));
  }
  return [
    {
      uid: `${data.eventId}@invitationhub.store`,
      summary: data.title,
      startsAt: data.startsAt,
      endsAt: data.endsAt,
      location:
        data.venue === null
          ? null
          : locationOf([data.venue.name, data.venue.address, data.venue.city]),
    },
  ];
}

export function registerEventRoutes(app: OpenAPIHono<ApiEnv>, deps: EventRouteDeps): void {
  app.openapi(createEventRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const headers = c.req.valid('header');
    const body = c.req.valid('json');

    const result = await repository.createEvent({
      body,
      actor,
      requestId: c.get('requestId'),
      idempotencyKey: headers['idempotency-key'],
    });
    c.header('ETag', result.etag);
    if (result.replayed) c.header('Idempotent-Replayed', 'true');
    return c.json(result.event, 201);
  });

  app.openapi(listEventsRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const query = c.req.valid('query');

    const result = await repository.listEvents({ actor, query });
    return c.json(result, 200);
  });

  app.openapi(getEventRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');

    const result = await repository.getEventDetail({ eventId, actor });
    if (result === null) {
      throw new AppError('NOT_FOUND');
    }
    c.header('ETag', result.etag);
    return c.json(result.event, 200);
  });

  app.openapi(updateEventRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');
    const headers = c.req.valid('header');
    const body = c.req.valid('json');

    const result = await repository.updateEvent({
      eventId,
      body,
      actor,
      requestId: c.get('requestId'),
      ifMatch: headers['if-match'],
    });
    c.header('ETag', result.etag);
    return c.json(result.event, 200);
  });

  app.openapi(archiveEventRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');

    const result = await repository.archiveEvent({
      eventId,
      actor,
      requestId: c.get('requestId'),
    });
    c.header('ETag', result.etag);
    return c.json(result.event, 200);
  });

  app.openapi(linkLifetimeRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');

    const result = await repository.getLinkLifetime({ eventId, actor });
    if (result === null) {
      throw new AppError('NOT_FOUND');
    }
    return c.json(result, 200);
  });

  app.openapi(eventCalendarRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');

    const data = await repository.getCalendar({ eventId, actor });
    if (data === null) {
      throw new AppError('NOT_FOUND');
    }
    const ics = buildEventCalendarIcs({
      calendarName: data.title,
      timeZone: data.timezone,
      now: deps.clock.now(),
      events: icsEntriesOf(data),
    });
    return c.body(ics, 200, {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="event.ics"',
      'Cache-Control': 'private, no-store',
    });
  });
}
