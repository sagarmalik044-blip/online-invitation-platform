import {
  errorEnvelopeSchema,
  generateLinksRequestSchema,
  generateLinksResponseSchema,
  hostLinkSchema,
  publicLinkSchema,
  resolveLinkResponseSchema,
  revokeLinkResponseSchema,
  updatePublicLinkRequestSchema,
  z,
} from '@inv/contracts';
import { AppError, type Actor } from '@inv/core';
import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import type { Context } from 'hono';
import type { ApiEnv } from '../http/types.ts';
import type { LinksRepository } from '../modules/links/repository.ts';

/**
 * Personal links, the public link and the internal resolver — P6-06
 * (ENDPOINT_CATALOGUE_R1 §9 lines 153–158 and §10 line 171; PHASE6-PLAN §P6-06;
 * FR-INV-01..04, 07, 10; BR-70…78).
 *
 *   POST /v1/events/{eventId}/links:generate                  (K)  → 201 {generated} | 202 {generated:0, jobId}
 *   GET  /v1/events/{eventId}/guests/{guestId}/link                → 200 host link (access-logged)
 *   POST /v1/events/{eventId}/guests/{guestId}/link/revoke    (N)  → 200 {linkId, state: REVOKED, revokedAt}
 *   POST /v1/events/{eventId}/guests/{guestId}/link/regenerate (K) → 201 host link (old → SUPERSEDED)
 *   GET  /v1/events/{eventId}/public-link                          → 200 {url, enabled}
 *   PUT  /v1/events/{eventId}/public-link                     (N)  → 200 {url, enabled}
 *   GET  /v1/internal/links/{token}/resolve                   (Svc) → 200 resolve body | 410 variant | 404
 *
 * The six host routes are decided by the single policy guard in `app.ts` on the parent event
 * (`link:generate`, `link:read`, `link:revoke`, `link:regenerate`, `public_link:read`,
 * `public_link:update`). The internal resolver is gated by the service guard
 * (`http/service-guard.ts`: interim service credential, `system` actor, `can()` →
 * `link.resolve`). No handler re-checks a permission.
 *
 * The resolver's 410 variants (API_CONVENTIONS §5): REVOKED → `LINK_REVOKED`, SUPERSEDED →
 * `LINK_SUPERSEDED`, ENDED → `LINK_EXPIRED` (the promo-page variant, `details.promoPageKey`),
 * SUSPENDED → `EVENT_ENDED`; `details` carries `{state, eventId, invitationVersionId,
 * promoPageKey}` so the web app can render the friendly page. Unknown or malformed tokens
 * are the uniform `404 NOT_FOUND` (never 400: the format check is part of the lookup, so an
 * enumeration probe cannot tell "bad format" from "not found").
 */

export interface LinkRouteDeps {
  readonly repository: LinksRepository | null;
}

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

const eventParamsSchema = z.strictObject({ eventId: z.uuid() });
const guestParamsSchema = z.strictObject({ eventId: z.uuid(), guestId: z.uuid() });
// The token is deliberately not format-validated here: anything that is not a known
// 22-char base62 token must answer the uniform 404, not a 400 validation error.
const tokenParamsSchema = z.strictObject({ token: z.string().min(1).max(512) });

const idempotencyHeaderSchema = z.object({
  'idempotency-key': z
    .string()
    .regex(IDEMPOTENCY_KEY_PATTERN, 'Idempotency-Key must be 16-64 chars of [A-Za-z0-9_-]'),
});

const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: errorEnvelopeSchema } },
});

const VALIDATION_400 = errorResponse(
  'VALIDATION_FAILED — body, path, query or required header failed validation (details.fields[])',
);
const UNAUTHENTICATED_401 = errorResponse(
  'UNAUTHENTICATED — no session behind the cookie, or the service credential is missing/invalid',
);
const FORBIDDEN_403 = errorResponse(
  'FORBIDDEN — wrong realm, wrong tenant, another event, or the role is not the workspace owner',
);
const NOT_FOUND_404 = errorResponse(
  'NOT_FOUND — the event, guest or link does not exist (uniform: no existence oracle); unknown or malformed tokens answer exactly this',
);
const INTERNAL_500 = errorResponse(
  'INTERNAL — an unexpected failure; no internal detail is returned',
);
const DEPENDENCY_503 = errorResponse(
  'DEPENDENCY_UNAVAILABLE — a dependency is unreachable (Retry-After)',
);
const LINK_STATE_410 = errorResponse(
  'A known but inactive link: 410 LINK_REVOKED | LINK_SUPERSEDED | LINK_EXPIRED (lifetime over — promo page variant, details.promoPageKey) | EVENT_ENDED (event suspended); details carries {state, eventId, invitationVersionId, promoPageKey}',
);

export const generateLinksRoute = createRoute({
  method: 'post',
  path: '/events/{eventId}/links:generate',
  operationId: 'links.generateLinks',
  tags: ['links'],
  summary: 'Generate personal guest links (sync ≤ 500, async above; Idempotency-Key)',
  description:
    'ENDPOINT_CATALOGUE_R1 §9 line 153 (FR-INV-01; BR-70; ADR-002 §1). `{guestIds? (default all ' +
    'without active link)}` → `{generated, jobId?}`. Each link is a 22-char base62 capability ' +
    'token (128 CSPRNG bits); the database stores only its SHA-256 hash and its AES-256-GCM ' +
    'ciphertext (key id, AAD = link id). Guests that already have an ACTIVE link are skipped — ' +
    'a token that may have been sent is never rotated here (regenerate does that). Every link ' +
    'pins the event’s current published invitation version; with no published version the ' +
    'answer is 409 STATE_TRANSITION_INVALID. 500 or fewer links are created in the request ' +
    'transaction (201); more than 500 return `202 {generated: 0, jobId}` and run on the ' +
    '`links` queue as `links.generate-bulk`. Link generation is never delayed by risk scoring ' +
    '(L-18). Idempotency-Key required (`K`).',
  'x-realm': 'customer',
  'x-rate-class': 'host-send',
  'x-idempotent': true,
  'x-fr': ['INV-01'],
  request: {
    params: eventParamsSchema,
    headers: idempotencyHeaderSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: generateLinksRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'The personal links were created synchronously; `generated` is the count',
      content: { 'application/json': { schema: generateLinksResponseSchema } },
    },
    202: {
      description:
        'More than 500 links: the job `links.generate-bulk` was enqueued; poll the guest links',
      content: { 'application/json': { schema: generateLinksResponseSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    409: errorResponse(
      'STATE_TRANSITION_INVALID (INVITATION_NOT_PUBLISHED | EVENT_SUSPENDED | EVENT_ARCHIVED), IDEMPOTENCY_KEY_REUSED or IDEMPOTENCY_IN_PROGRESS',
    ),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const getGuestLinkRoute = createRoute({
  method: 'get',
  path: '/events/{eventId}/guests/{guestId}/link',
  operationId: 'links.getGuestLink',
  tags: ['links'],
  summary: 'Read a guest’s link (decrypted for the host; access-logged)',
  description:
    'ENDPOINT_CATALOGUE_R1 §9 line 154 (FR-INV-01, 07). → `{linkId, url, state, createdAt, ' +
    'invitationVersionId}` — the guest’s most recent GUEST link. `url` is the canonical ' +
    '`https://invite.invitationhub.store/{event-slug}/{token}` (ADR-002 Amendment 4; the slug ' +
    'is decorative, the token is the identity); the token is decrypted from the stored ' +
    'ciphertext and the read is access-logged (a `link_events` PREVIEW_FETCHED row with ' +
    '`meta.by = host` and a `link.url_read` log line carrying the link id, never the token). ' +
    '`state` is evaluated live: ENDED when the lifetime has passed (L-1), SUSPENDED when the ' +
    'event is stopped, REVOKED / SUPERSEDED from the stored link status. No link for the guest ' +
    '→ 404.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': false,
  'x-fr': ['INV-01', 'INV-07'],
  request: { params: guestParamsSchema },
  responses: {
    200: {
      description: 'The guest’s link with its decrypted URL and live state',
      content: { 'application/json': { schema: hostLinkSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const revokeGuestLinkRoute = createRoute({
  method: 'post',
  path: '/events/{eventId}/guests/{guestId}/link/revoke',
  operationId: 'links.revokeGuestLink',
  tags: ['links'],
  summary: 'Revoke a guest’s active link (old token shows the friendly page)',
  description:
    'ENDPOINT_CATALOGUE_R1 §9 line 155 (FR-INV-03, 04; BR-71). Naturally idempotent: the ACTIVE ' +
    'GUEST link becomes REVOKED (`revoked_reason = HOST_REVOKED`), a `link.revoked` outbox row ' +
    'and a `link_events` REVOKED row are appended in the same transaction, and the answer is ' +
    '`{linkId, state: REVOKED, revokedAt}`. Calling it again on an already revoked link returns ' +
    'the same shape without a new event; a guest with no link (or only a superseded one) is ' +
    '404.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['INV-03', 'INV-04'],
  request: { params: guestParamsSchema },
  responses: {
    200: {
      description: 'The link is REVOKED',
      content: { 'application/json': { schema: revokeLinkResponseSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const regenerateGuestLinkRoute = createRoute({
  method: 'post',
  path: '/events/{eventId}/guests/{guestId}/link/regenerate',
  operationId: 'links.regenerateGuestLink',
  tags: ['links'],
  summary: 'Regenerate a guest’s link (new token; the old one becomes SUPERSEDED)',
  description:
    'ENDPOINT_CATALOGUE_R1 §9 line 156 (FR-INV-03; BR-77). Issues a new capability token pinned ' +
    'to the current published invitation version and marks the previous ACTIVE link SUPERSEDED ' +
    '(`superseded_by_id` = the new link) in one transaction — the old token resolves to the ' +
    '410 LINK_SUPERSEDED friendly variant, never a 404. `link.superseded` + `link.created` ' +
    'outbox rows and `link_events` rows are appended in the same transaction. A guest with no ' +
    'active link simply gets a new one. Idempotency-Key required (`K`). 409 ' +
    'STATE_TRANSITION_INVALID when the invitation has no published version or the event is ' +
    'suspended/archived.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['INV-03', 'INV-04'],
  request: {
    params: guestParamsSchema,
    headers: idempotencyHeaderSchema,
  },
  responses: {
    201: {
      description: 'The new ACTIVE link',
      content: { 'application/json': { schema: hostLinkSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    409: errorResponse(
      'STATE_TRANSITION_INVALID (INVITATION_NOT_PUBLISHED | EVENT_SUSPENDED | EVENT_ARCHIVED), IDEMPOTENCY_KEY_REUSED or IDEMPOTENCY_IN_PROGRESS',
    ),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const getPublicLinkRoute = createRoute({
  method: 'get',
  path: '/events/{eventId}/public-link',
  operationId: 'links.getPublicLink',
  tags: ['links'],
  summary: 'Read the event’s public (generic greeting) link',
  description:
    'ENDPOINT_CATALOGUE_R1 §9 line 157 (FR-INV-10). → `{url, enabled}`. `url` is ' +
    '`https://invite.invitationhub.store/e/{token}` (the `/e/[publicCode]` route of ' +
    'FRONTEND_ARCHITECTURE §2.3; the token is the event’s PUBLIC `guest_links` row) while the ' +
    'public link is enabled, null otherwise.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': false,
  'x-fr': ['INV-10'],
  request: { params: eventParamsSchema },
  responses: {
    200: {
      description: 'The event’s public link state',
      content: { 'application/json': { schema: publicLinkSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const updatePublicLinkRoute = createRoute({
  method: 'put',
  path: '/events/{eventId}/public-link',
  operationId: 'links.updatePublicLink',
  tags: ['links'],
  summary: 'Enable or disable the public (generic greeting) link',
  description:
    'ENDPOINT_CATALOGUE_R1 §9 line 158 (FR-INV-10). `{enabled}` → `{url, enabled}`. Naturally ' +
    'idempotent: enabling creates one ACTIVE PUBLIC `guest_links` row pinned to the current ' +
    'published invitation version (409 STATE_TRANSITION_INVALID when there is none, or the ' +
    'event is suspended/archived) and returns its URL; repeating it returns the same link. ' +
    'Disabling revokes the ACTIVE PUBLIC link and returns `{url: null, enabled: false}`; ' +
    'repeating it is a no-op.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['INV-10'],
  request: {
    params: eventParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: updatePublicLinkRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'The public link after the change',
      content: { 'application/json': { schema: publicLinkSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    409: errorResponse(
      'STATE_TRANSITION_INVALID (INVITATION_NOT_PUBLISHED | EVENT_SUSPENDED | EVENT_ARCHIVED)',
    ),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const resolveLinkRoute = createRoute({
  method: 'get',
  path: '/internal/links/{token}/resolve',
  operationId: 'links.resolveLink',
  tags: ['links'],
  summary: 'Resolve a guest link token (service realm only)',
  description:
    'ENDPOINT_CATALOGUE_R1 §10 line 171 (realm Svc; INV-04, INV-05, L-1; ADR-002 §5). ' +
    '`{token}` is the 22-char base62 capability token; it is resolved by SHA-256 against ' +
    '`guest_links.token_hash` through the migration-009 SECURITY DEFINER function ' +
    '`resolve_guest_link()`, which computes the live lifetime at request time. ACTIVE → 200 ' +
    '`{state, eventId, invitationVersionId, og{firstName, eventTitle, imageUrl, brandLine}, ' +
    'locale, promoPageKey}` and nothing else. Known but inactive → 410 variants: REVOKED ' +
    '`LINK_REVOKED`, SUPERSEDED `LINK_SUPERSEDED`, ENDED `LINK_EXPIRED` (lifetime over → the ' +
    'promo page), SUSPENDED `EVENT_ENDED`. Unknown or malformed tokens → the uniform 404 with ' +
    'uniform timing (same query count). Service realm only: interim `Authorization: Bearer ' +
    '<INTERNAL_SERVICE_TOKEN>` until the service JWT lands (G1); a user session is not accepted.',
  'x-realm': 'service',
  'x-rate-class': 'guest-read',
  'x-idempotent': false,
  'x-fr': ['INV-04', 'INV-05', 'L-1'],
  request: { params: tokenParamsSchema },
  responses: {
    200: {
      description: 'The link is ACTIVE — the resolve fields only',
      content: { 'application/json': { schema: resolveLinkResponseSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    404: NOT_FOUND_404,
    410: LINK_STATE_410,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

function requireRepository(deps: LinkRouteDeps): LinksRepository {
  if (deps.repository === null) {
    throw new AppError('DEPENDENCY_UNAVAILABLE');
  }
  return deps.repository;
}

function requireActor(c: Context<ApiEnv>): Actor {
  const actor = c.get('policyActor');
  if (actor === undefined) {
    // The guard sets the actor on every allowed request; fail closed if that invariant breaks.
    throw new AppError('UNAUTHENTICATED');
  }
  return actor;
}

export function registerLinkRoutes(app: OpenAPIHono<ApiEnv>, deps: LinkRouteDeps): void {
  app.openapi(generateLinksRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');
    const headers = c.req.valid('header');
    const body = c.req.valid('json');

    const result = await repository.generateLinks({
      eventId,
      body,
      actor,
      requestId: c.get('requestId'),
      idempotencyKey: headers['idempotency-key'],
    });
    if (result.replayed) c.header('Idempotent-Replayed', 'true');
    if (result.httpStatus === 202) return c.json(result.response, 202);
    return c.json(result.response, 201);
  });

  app.openapi(getGuestLinkRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId, guestId } = c.req.valid('param');
    const link = await repository.getGuestLink({
      eventId,
      guestId,
      actor,
      requestId: c.get('requestId'),
    });
    return c.json(link, 200);
  });

  app.openapi(revokeGuestLinkRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId, guestId } = c.req.valid('param');
    const result = await repository.revokeLink({
      eventId,
      guestId,
      actor,
      requestId: c.get('requestId'),
    });
    return c.json(result, 200);
  });

  app.openapi(regenerateGuestLinkRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId, guestId } = c.req.valid('param');
    const headers = c.req.valid('header');
    const result = await repository.regenerateLink({
      eventId,
      guestId,
      actor,
      requestId: c.get('requestId'),
      idempotencyKey: headers['idempotency-key'],
    });
    if (result.replayed) c.header('Idempotent-Replayed', 'true');
    return c.json(result.link, 201);
  });

  app.openapi(getPublicLinkRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');
    const link = await repository.getPublicLink({ eventId, actor, requestId: c.get('requestId') });
    return c.json(link, 200);
  });

  app.openapi(updatePublicLinkRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');
    const body = c.req.valid('json');
    const link = await repository.updatePublicLink({
      eventId,
      body,
      actor,
      requestId: c.get('requestId'),
    });
    return c.json(link, 200);
  });

  app.openapi(resolveLinkRoute, async (c) => {
    const repository = requireRepository(deps);
    const { token } = c.req.valid('param');
    const result = await repository.resolveLink(token);
    if (result.status === 'resolved') return c.json(result.body, 200);
    if (result.status === 'not_found') throw new AppError('NOT_FOUND');
    throw new AppError(result.errorCode, { details: { ...result.details } });
  });
}
