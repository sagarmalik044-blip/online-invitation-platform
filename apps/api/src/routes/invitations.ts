import {
  errorEnvelopeSchema,
  invitationDraftPatchSchema,
  invitationDraftSchema,
  invitationRevisionListResponseSchema,
  invitationStateSchema,
  listInvitationRevisionsQuerySchema,
  publishInvitationRequestSchema,
  publishInvitationResponseSchema,
  z,
} from '@inv/contracts';
import { AppError, type Actor } from '@inv/core';
import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import type { Context } from 'hono';
import type { ApiEnv } from '../http/types.ts';
import type { CustomizationRepository } from '../modules/customization/repository.ts';

/**
 * The studio backend routes — P6-04 (ENDPOINT_CATALOGUE_R1 §6 lines 111–116; PHASE6-PLAN
 * §P6-04; FR-CUST-01, 03, 04, 05, 09; FR-REN-07).
 *
 *   GET    /v1/events/{eventId}/invitation/draft                            → 200 draft (ETag)          `invitation:read`
 *   PUT    /v1/events/{eventId}/invitation/draft             (If-Match)    → 200 draft (new ETag)      `invitation:edit`
 *   GET    /v1/events/{eventId}/invitation/revisions                        → 200 {data[], page}        `invitation:read`
 *   POST   /v1/events/{eventId}/invitation/revisions/{revisionId}/restore (K) → 200 draft (new ETag)   `invitation:edit`
 *   POST   /v1/events/{eventId}/invitation/publish           (K)           → 200 version + diffSummary `invitation:publish`
 *   POST   /v1/events/{eventId}/invitation/unpublish                        → 200 invitation state      `invitation:unpublish`
 *
 * None of these handlers checks a permission: the single policy guard in `app.ts` resolves
 * the event resource (through the events module's ownership lookup) and calls `can(actor,
 * action, resource, ctx)` before the handler runs. The entitlement check publish needs is the
 * internal `entitlement:check` inside the repository's transaction (the entitlements module
 * service), never a route policy.
 *
 * Errors leave through the one error handler: `VALIDATION_FAILED` (400, `details.fields[]`),
 * `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `ENTITLEMENT_REQUIRED` (403 on publish without
 * the event's TEMPLATE_LICENSE), `NOT_FOUND` (404 — unknown event, no invitation, unknown
 * revision), `IDEMPOTENCY_KEY_REUSED` / `IDEMPOTENCY_IN_PROGRESS` / `STATE_TRANSITION_INVALID`
 * (409), `VERSION_MISMATCH` (412 with `details.currentVersion`), `LINK_NOT_ALLOWED` (422),
 * `PUBLISH_VALIDATION_FAILED` (422, `details.fields[]`), `DEPENDENCY_UNAVAILABLE` (503).
 */

export interface InvitationRouteDeps {
  /**
   * The customization repository (real PostgreSQL through `serve.ts`; a fake in unit tests).
   * `null` keeps the routes and the OpenAPI document mounted without a database; a request
   * the guard lets through then answers `503 DEPENDENCY_UNAVAILABLE` (fail closed).
   */
  readonly repository: CustomizationRepository | null;
}

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

const eventParamsSchema = z.strictObject({ eventId: z.string().min(1) });
const revisionParamsSchema = z.strictObject({
  eventId: z.string().min(1),
  revisionId: z.string().min(1),
});

const idempotencyHeaderSchema = z.object({
  'idempotency-key': z
    .string()
    .regex(IDEMPOTENCY_KEY_PATTERN, 'Idempotency-Key must be 16-64 chars of [A-Za-z0-9_-]'),
});
const ifMatchHeaderSchema = z.object({
  'if-match': z.string().min(1, 'If-Match is required on the invitation draft (the ETag)'),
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
  'FORBIDDEN — wrong realm, wrong tenant, another event, or the role is not the workspace owner; on publish also ENTITLEMENT_REQUIRED (the event has no TEMPLATE_LICENSE entitlement)',
);
const NOT_FOUND_404 = errorResponse(
  'NOT_FOUND — the event, its invitation or the revision does not exist (uniform: no existence oracle)',
);
const INTERNAL_500 = errorResponse(
  'INTERNAL — an unexpected failure; no internal detail is returned',
);
const DEPENDENCY_503 = errorResponse(
  'DEPENDENCY_UNAVAILABLE — a dependency is unreachable (Retry-After)',
);

export const getInvitationDraftRoute = createRoute({
  method: 'get',
  path: '/events/{eventId}/invitation/draft',
  operationId: 'customization.getInvitationDraft',
  tags: ['customization'],
  summary: 'Read the invitation draft (working copy + ETag)',
  description:
    'ENDPOINT_CATALOGUE_R1 §6 line 111 (FR-CUST-01). → `{invitationId, draftVersion, ' +
    'templateVersionId, variation, content, assets[], etag}`; the `ETag` header carries the ' +
    'strong draft ETag `"rev-<draftVersion>"` the PUT takes in `If-Match`. The draft starts ' +
    'empty (`content: {}`, `"rev-0"`) when the event was created with a `templateId?`. The ' +
    'workspace owner only, on their own event; no invitation yet is 404 NOT_FOUND.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': false,
  'x-fr': ['CUST-01'],
  request: {
    params: eventParamsSchema,
  },
  responses: {
    200: {
      description: 'The invitation draft; the `ETag` header carries the draft version',
      content: { 'application/json': { schema: invitationDraftSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const saveInvitationDraftRoute = createRoute({
  method: 'put',
  path: '/events/{eventId}/invitation/draft',
  operationId: 'customization.saveInvitationDraft',
  tags: ['customization'],
  summary: 'Save the invitation draft (autosave; If-Match on the draft ETag)',
  description:
    'ENDPOINT_CATALOGUE_R1 §6 line 112 (FR-CUST-01, 03, 09). The autosave target: the first ' +
    'save carries the full host content, every later save is a host-content patch — both ' +
    'validated against the pinned template version’s `data_schema` by `@inv/template-runtime` ' +
    '(`validateHostContent`). `If-Match` is required; a missing, weak or stale value is ' +
    '`412 VERSION_MISMATCH` with `details.currentVersion`, and two writers with the same ' +
    '`If-Match` yield exactly one 200 and one 412. A link outside ' +
    '`trust_safety.external_link_allowlist` is `422 LINK_NOT_ALLOWED`; content the template ' +
    'rejects is `400 VALIDATION_FAILED` with `details.fields[]`. The answer carries the new ' +
    '`ETag` (`"rev-<n+1>"`) and `Idempotency` is natural (`N`, no key).',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['CUST-01', 'CUST-03', 'CUST-09'],
  request: {
    params: eventParamsSchema,
    headers: ifMatchHeaderSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: invitationDraftPatchSchema } },
    },
  },
  responses: {
    200: {
      description: 'The saved draft; the `ETag` header carries the new draft version',
      content: { 'application/json': { schema: invitationDraftSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    412: errorResponse(
      'VERSION_MISMATCH — the draft changed; details.currentVersion carries the current ETag',
    ),
    422: errorResponse(
      'LINK_NOT_ALLOWED — an external link is not on the admin allow-list (details.links[])',
    ),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const listInvitationRevisionsRoute = createRoute({
  method: 'get',
  path: '/events/{eventId}/invitation/revisions',
  operationId: 'customization.listInvitationRevisions',
  tags: ['customization'],
  summary: 'List the invitation revisions (autosave state and published versions)',
  description:
    'ENDPOINT_CATALOGUE_R1 §6 line 113 (FR-CUST-04). Cursor list of the draft (the current ' +
    'autosave state, `kind: "DRAFT"`) and every published version (`kind: "PUBLISHED"`, ' +
    'immutable `invitation_versions` rows), newest first. `?limit=50&cursor=` (API_CONVENTIONS ' +
    '§6: default 50, max 200; undeclared parameters are 400). `revisionId` is the id ' +
    '`POST …/revisions/{revisionId}/restore` takes.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': false,
  'x-fr': ['CUST-04'],
  request: {
    params: eventParamsSchema,
    query: listInvitationRevisionsQuerySchema,
  },
  responses: {
    200: {
      description: 'The revision history, newest first',
      content: { 'application/json': { schema: invitationRevisionListResponseSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const restoreInvitationRevisionRoute = createRoute({
  method: 'post',
  path: '/events/{eventId}/invitation/revisions/{revisionId}/restore',
  operationId: 'customization.restoreInvitationRevision',
  tags: ['customization'],
  summary: 'Restore a revision into the draft (creates a new draft revision)',
  description:
    'ENDPOINT_CATALOGUE_R1 §6 line 114 (FR-CUST-04: "restore creates new draft; publish = ' +
    'immutable version"). `Idempotency-Key` required (`K`). Restoring a published version ' +
    'copies its content into the draft and bumps the draft revision (new `ETag`); the version ' +
    'itself is never mutated. Restoring the current draft revision answers the draft ' +
    'unchanged. An unknown revision is 404 NOT_FOUND.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['CUST-04'],
  request: {
    params: revisionParamsSchema,
    headers: idempotencyHeaderSchema,
  },
  responses: {
    200: {
      description: 'The draft after the restore; the `ETag` header carries the new revision',
      content: { 'application/json': { schema: invitationDraftSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    409: errorResponse(
      'IDEMPOTENCY_KEY_REUSED (same key, different request) or IDEMPOTENCY_IN_PROGRESS (retry after 2 s)',
    ),
    422: errorResponse(
      'LINK_NOT_ALLOWED — the revision holds an external link no longer on the admin allow-list',
    ),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const publishInvitationRoute = createRoute({
  method: 'post',
  path: '/events/{eventId}/invitation/publish',
  operationId: 'customization.publishInvitation',
  tags: ['customization'],
  summary: 'Publish the draft as an immutable invitation version (Idempotency-Key)',
  description:
    'ENDPOINT_CATALOGUE_R1 §6 line 115 (FR-CUST-05, FR-REN-07). `Idempotency-Key` required ' +
    '(`K`). `{acknowledgeLinksSent?}` → `{invitationVersionId, versionNo, diffSummary}`; a ' +
    'replay returns the stored body with `Idempotent-Replayed: true`. Requires the event’s ' +
    '`TEMPLATE_LICENSE` entitlement (`403 ENTITLEMENT_REQUIRED`); content that fails the ' +
    'template `data_schema` is `422 PUBLISH_VALIDATION_FAILED` (`details.fields[]`); a link ' +
    'outside the allow-list is `422 LINK_NOT_ALLOWED`. Writes the immutable ' +
    '`invitation_versions` row, sets `invitations.published_version_id`, moves the event ' +
    'DRAFT → PUBLISHED and appends the `invitation.version_published` outbox row in one ' +
    'transaction. A republish (previous version published) sets `diffSummary.linksWarning` ' +
    'and lists `changedPaths`.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['CUST-05', 'REN-07'],
  request: {
    params: eventParamsSchema,
    headers: idempotencyHeaderSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: publishInvitationRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'The published version and what changed against the previous version',
      content: { 'application/json': { schema: publishInvitationResponseSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: errorResponse(
      'FORBIDDEN (not the workspace owner) or ENTITLEMENT_REQUIRED (the event has no ACTIVE TEMPLATE_LICENSE entitlement)',
    ),
    404: NOT_FOUND_404,
    409: errorResponse(
      'STATE_TRANSITION_INVALID (the event is ENDED, ARCHIVED or SUSPENDED), IDEMPOTENCY_KEY_REUSED or IDEMPOTENCY_IN_PROGRESS',
    ),
    422: errorResponse(
      'PUBLISH_VALIDATION_FAILED (details.fields[]) or LINK_NOT_ALLOWED (details.links[])',
    ),
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

export const unpublishInvitationRoute = createRoute({
  method: 'post',
  path: '/events/{eventId}/invitation/unpublish',
  operationId: 'customization.unpublishInvitation',
  tags: ['customization'],
  summary: 'Unpublish the invitation (guest links show temporarily unavailable)',
  description:
    'ENDPOINT_CATALOGUE_R1 §6 line 116 (FR-CUST-05). Naturally idempotent (`N`): clears ' +
    '`invitations.published_version_id` and appends `invitation.unpublished` on the first ' +
    'call only; a second call answers the same state. Guest links then show "temporarily ' +
    'unavailable" (the guest resolver is P6-06/P6-08). The event status is unchanged ' +
    '(a PUBLISHED event stays PUBLISHED).',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': true,
  'x-fr': ['CUST-05'],
  request: {
    params: eventParamsSchema,
  },
  responses: {
    200: {
      description: 'The invitation state after unpublishing (publishedVersionId: null)',
      content: { 'application/json': { schema: invitationStateSchema } },
    },
    400: VALIDATION_400,
    401: UNAUTHENTICATED_401,
    403: FORBIDDEN_403,
    404: NOT_FOUND_404,
    500: INTERNAL_500,
    503: DEPENDENCY_503,
  },
});

function requireRepository(deps: InvitationRouteDeps): CustomizationRepository {
  if (deps.repository === null) {
    // The routes are mounted without a store: a deployment fault, not a missing resource.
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

export function registerInvitationRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: InvitationRouteDeps,
): void {
  app.openapi(getInvitationDraftRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');

    const draft = await repository.getDraft({ eventId, actor });
    if (draft === null) {
      throw new AppError('NOT_FOUND');
    }
    c.header('ETag', draft.etag);
    return c.json(draft, 200);
  });

  app.openapi(saveInvitationDraftRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');
    const headers = c.req.valid('header');
    const body = c.req.valid('json');

    const result = await repository.saveDraft({
      eventId,
      body,
      ifMatch: headers['if-match'],
      actor,
      requestId: c.get('requestId'),
    });
    c.header('ETag', result.etag);
    return c.json(result.draft, 200);
  });

  app.openapi(listInvitationRevisionsRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');
    const query = c.req.valid('query');

    const result = await repository.listRevisions({ eventId, actor, query });
    if (result === null) {
      throw new AppError('NOT_FOUND');
    }
    return c.json(result, 200);
  });

  app.openapi(restoreInvitationRevisionRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId, revisionId } = c.req.valid('param');
    const headers = c.req.valid('header');

    const result = await repository.restoreRevision({
      eventId,
      revisionId,
      actor,
      requestId: c.get('requestId'),
      idempotencyKey: headers['idempotency-key'],
    });
    c.header('ETag', result.etag);
    if (result.replayed) c.header('Idempotent-Replayed', 'true');
    return c.json(result.draft, 200);
  });

  app.openapi(publishInvitationRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');
    const headers = c.req.valid('header');
    const body = c.req.valid('json');

    const result = await repository.publish({
      eventId,
      body,
      actor,
      requestId: c.get('requestId'),
      idempotencyKey: headers['idempotency-key'],
    });
    if (result.replayed) c.header('Idempotent-Replayed', 'true');
    return c.json(result.response, 200);
  });

  app.openapi(unpublishInvitationRoute, async (c) => {
    const repository = requireRepository(deps);
    const actor = requireActor(c);
    const { eventId } = c.req.valid('param');

    const state = await repository.unpublish({
      eventId,
      actor,
      requestId: c.get('requestId'),
    });
    return c.json(state, 200);
  });
}
