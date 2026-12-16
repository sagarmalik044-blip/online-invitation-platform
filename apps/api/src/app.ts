import { SystemClock, type Actor, type Clock, type FlagClient, type ResourceRef } from '@inv/core';
import { OpenAPIHono } from '@hono/zod-openapi';
import type { AuthHandler } from './auth/server.ts';
import { registerErrorHandling, validationAppError } from './http/errors.ts';
import { jsonOnlyAuthBodies } from './http/json-only.ts';
import { createJsonLogger, type Logger } from './http/logger.ts';
import {
  createDefaultPrincipalResolver,
  createPolicyGuard,
  type PrincipalResolver,
} from './http/policy-guard.ts';
import type { AuthRateLimit } from './http/rate-limit.ts';
import { nextRequestId, redactPath, resolveRequestId } from './http/request-id.ts';
import { createServiceGuard } from './http/service-guard.ts';
import type { ApiEnv } from './http/types.ts';
import type { CeremonyRepository } from './modules/ceremonies/repository.ts';
import type { CustomizationRepository } from './modules/customization/repository.ts';
import type { EventRepository } from './modules/events/repository.ts';
import type { GuestsRepository } from './modules/guests/repository.ts';
import type { LinksRepository } from './modules/links/repository.ts';
import type { UserProfileRepository } from './modules/users/repository.ts';
import { registerAuthRoutes } from './routes/auth.ts';
import { registerCeremonyRoutes } from './routes/ceremonies.ts';
import { registerEventRoutes } from './routes/events.ts';
import { registerGuestRoutes } from './routes/guests.ts';
import { registerHealthRoutes } from './routes/health.ts';
import { registerInvitationRoutes } from './routes/invitations.ts';
import { registerLinkRoutes } from './routes/links.ts';
import { registerMeRoutes } from './routes/me.ts';
import type { ReadinessProbes } from './runtime/readiness.ts';
import type { SettingsReader } from './runtime/settings.ts';

/**
 * The API application (Bible §9; API_CONVENTIONS §1, §5, §9).
 *
 * Everything the app needs from the outside world arrives through `CreateAppOptions`, so a
 * test builds the same app with fakes and nothing is read from a global. `src/serve.ts` is the
 * only place that binds real PostgreSQL, Valkey and BullMQ.
 *
 * Cross-cutting behaviour, in order:
 * 1. `X-Request-Id` resolved and echoed on every response, including errors and 404s;
 * 2. one structured log line per request, with a redacted path;
 * 3. all product routes under `/v1` — the prefix is real, and a breaking change inside it is a
 *    contract failure caught by `pnpm contracts:check`, never a new route;
 * 4. every failure leaves through `errorResponse`, so the body is always Bible §9's envelope.
 */

export interface CreateAppOptions {
  readonly clock?: Clock;
  readonly logger?: Logger;
  readonly settings?: SettingsReader | null;
  readonly probes?: ReadinessProbes;
  readonly readyTimeoutMs?: number;
  readonly turnstileSiteKey?: string;
  readonly commit?: string;
  readonly newRequestId?: () => string;
  /**
   * The mounted auth handler (P5-08a). `serve.ts` passes the Better Auth instance; a unit
   * test passes a stub. `null`/omitted means no auth routes are mounted, which keeps the
   * P5-06 tests and the OpenAPI emitter free of a database.
   */
  readonly auth?: AuthHandler | null;
  /**
   * The auth rate limiter (P5-08b; API_CONVENTIONS §7). `serve.ts` passes the Valkey-backed
   * one; an app built without it (unit tests, the OpenAPI emitter) has no limits — the
   * integration test builds the real one, because a limiter that is never exercised is not
   * a control.
   */
  readonly authRateLimit?: AuthRateLimit | null;
  /**
   * Policy actor resolver (P5-09): turns an authenticated session into the kernel `Actor`
   * (tenant + workspace roles). Default: a customer `user` actor in the session's home tenant
   * with no workspace roles; `serve.ts` passes the DB-backed resolver (`auth/principal.ts`)
   * that adds the user's memberships. Tests inject one to exercise any role or realm.
   */
  readonly resolvePrincipal?: PrincipalResolver;
  /**
   * The events core repository (P6-02), wired in `serve.ts` to PostgreSQL as `app_api`
   * (RLS tenant context per transaction). `null`/omitted keeps the routes and the OpenAPI
   * document mounted without a database: the guard's ownership lookup resolves every
   * resource to not-found (404).
   */
  readonly events?: EventRepository | null;
  /**
   * The feature-flag client (P5-10), wired in `serve.ts` to `stack.flags` (provider backed
   * by `flag_versions` with a 15 s in-process cache). `null`/omitted means a flag check
   * resolves to its declared safe value (`false` for kill switches) — never `true` by accident.
   */
  readonly flags?: FlagClient | null;
  /**
   * The events module's functions (ceremonies) repository (P5-17), wired in `serve.ts` to
   * PostgreSQL as `app_api` (RLS tenant context per transaction). `null`/omitted keeps the
   * routes and the OpenAPI document mounted without a database: the guard's ownership lookup
   * resolves every event to not-found (404), like the P5-09 example before its store landed.
   */
  readonly ceremonies?: CeremonyRepository | null;
  /**
   * The users module's own-profile repository (P6-01), wired in `serve.ts` to PostgreSQL as
   * `app_api`. `null`/omitted keeps `GET`/`PATCH /v1/me` mounted in the OpenAPI document
   * without a database; a guarded request then answers `503 DEPENDENCY_UNAVAILABLE`.
   */
  readonly users?: UserProfileRepository | null;
  /**
   * The customization module's repository (P6-04: the invitation draft, revisions, publish,
   * unpublish), wired in `serve.ts` to PostgreSQL as `app_api` under migration 007's RLS and
   * grants. `null`/omitted keeps the six studio routes and the OpenAPI document mounted
   * without a database; a guarded request then answers `503 DEPENDENCY_UNAVAILABLE`.
   */
  readonly customization?: CustomizationRepository | null;
  /**
   * The guests module's repository (P6-05: manual guest CRUD, E.164 phone, dedupe, soft
   * delete, per-guest ceremony ticks), wired in `serve.ts` to PostgreSQL as `app_api` under
   * migration 008's RLS and grants. `null`/omitted keeps the seven guest routes and the
   * OpenAPI document mounted without a database; a guarded request then answers
   * `503 DEPENDENCY_UNAVAILABLE`.
   */
  readonly guests?: GuestsRepository | null;
  /**
   * The invitations module's links repository (P6-06: personal links, public link, resolver),
   * wired in `serve.ts` to PostgreSQL as `app_api` under migration 009's RLS and grants.
   * `null`/omitted keeps the seven link routes and the OpenAPI document mounted without a
   * database; a request the guard lets through then answers `503 DEPENDENCY_UNAVAILABLE`.
   */
  readonly links?: LinksRepository | null;
  /**
   * The interim service credential for `/v1/internal/*` (P6-06; PHASE6-PLAN §6 G1): the value
   * of `INTERNAL_SERVICE_TOKEN`. `null`/omitted → the internal routes answer 503 (fail closed).
   */
  readonly internalServiceToken?: string | null;
}

/** Cloudflare's published always-pass test sitekey (ENVIRONMENTS §1: test keys locally). */
export const TURNSTILE_TEST_SITE_KEY = '1x00000000000000000000AA';

/**
 * Shape the library's success responses to the catalogue (P5-08b).
 *
 * Two operations have a documented response the library does not produce on its own, and the
 * catalogue is canonical:
 * - `POST /auth/sign-up/email` → **202** with a generic body (ENDPOINT_CATALOGUE_R1 §1:
 *   "202 (verification email sent). The response is always generic"). A duplicate address is
 *   answered the same way: ADR-014 §4 requires that a caller cannot learn whether an account
 *   exists, and a 422 here would be exactly that oracle.
 * - `POST /auth/sign-out` → **204**.
 *
 * Every other status and body passes through: the library's typed 4xx bodies are its client
 * contract, and mapping them onto the registry codes is a separate, recorded change.
 */
async function shapeAuthResponse(path: string, response: Response): Promise<Response> {
  const genericAccepted = (): Response => {
    const headers = new Headers(response.headers);
    headers.set('content-type', 'application/json; charset=utf-8');
    void response.body?.cancel();
    return new Response(JSON.stringify({ status: true }), { status: 202, headers });
  };

  // ENDPOINT_CATALOGUE_R1 §1: both of these answer `202` with a generic body.
  if (path === '/v1/auth/sign-in/magic-link' && response.ok) return genericAccepted();

  if (path === '/v1/auth/sign-up/email') {
    if (response.ok) return genericAccepted();
    if (response.status === 422) {
      try {
        const body: unknown = await response.clone().json();
        if (
          typeof body === 'object' &&
          body !== null &&
          (body as { code?: unknown }).code === 'USER_ALREADY_EXISTS'
        ) {
          return genericAccepted();
        }
      } catch {
        // A body that is not JSON is not the duplicate-address answer; fall through.
      }
    }
    return response;
  }

  if (path === '/v1/auth/sign-out' && response.ok) {
    const headers = new Headers(response.headers);
    headers.delete('content-type');
    headers.delete('content-length');
    void response.body?.cancel();
    return new Response(null, { status: 204, headers });
  }

  return response;
}

export function createApp(options: CreateAppOptions = {}): OpenAPIHono<ApiEnv> {
  const clock = options.clock ?? new SystemClock();
  const logger = options.logger ?? createJsonLogger(clock);
  const newRequestId = options.newRequestId ?? nextRequestId;
  const deps = {
    logger,
    newRequestId,
    settings: options.settings ?? null,
    probes: options.probes ?? {},
    readyTimeoutMs: options.readyTimeoutMs ?? 2_000,
    turnstileSiteKey: options.turnstileSiteKey ?? TURNSTILE_TEST_SITE_KEY,
    commit: options.commit ?? 'unknown',
    auth: options.auth ?? null,
    authRateLimit: options.authRateLimit ?? null,
    flags: options.flags ?? null,
    users: options.users ?? null,
  };

  const app = new OpenAPIHono<ApiEnv>({
    defaultHook: (result) => {
      // Validation failures are client errors with a stable code (API_CONVENTIONS §5), and
      // they leave through the same handler as every other failure.
      if (!result.success) {
        throw validationAppError(result.error);
      }
    },
  });

  app.use('*', async (c, next) => {
    const resolved = resolveRequestId(c.req.header('X-Request-Id'));
    c.set('requestId', resolved.requestId);
    c.header('X-Request-Id', resolved.requestId);

    const startedAt = performance.now();
    try {
      await next();
    } finally {
      logger.info('request.completed', {
        requestId: resolved.requestId,
        requestIdSource: resolved.source,
        method: c.req.method,
        path: redactPath(c.req.path),
        status: c.res.status,
        durationMs: Math.round((performance.now() - startedAt) * 1000) / 1000,
      });
    }
  });

  registerHealthRoutes(app, {
    probes: deps.probes,
    readyTimeoutMs: deps.readyTimeoutMs,
    commit: deps.commit,
  });

  const v1 = new OpenAPIHono<ApiEnv>({
    defaultHook: (result) => {
      if (!result.success) {
        throw validationAppError(result.error);
      }
    },
  });
  // P5-08b: the controls ADR-014 Amendment 4 keeps in `apps/api` besides the library's own
  // Origin check — JSON-only bodies and the documented rate limits of API_CONVENTIONS §7.
  // Mounted on `/auth/*` before the routes so every auth route, including the static
  // `/auth/methods` and the library's wildcard, passes through them.
  v1.use('/auth/*', jsonOnlyAuthBodies());
  const authRateLimit = deps.authRateLimit;
  if (authRateLimit !== null) {
    v1.use('/auth/*', authRateLimit.middleware);
  }

  // P5-09: the single policy enforcement point. Every protected route declares its action
  // here and nowhere re-implements the check; `can()` owns the decision.
  const guard = createPolicyGuard({
    clock,
    logger,
    auth: deps.auth,
    resolvePrincipal: options.resolvePrincipal ?? createDefaultPrincipalResolver(),
  });
  // The canonical protected call (ENDPOINT_CATALOGUE_R1 §1, AUTH-05): self only.
  v1.use('/auth/session', guard({ action: 'auth.session.read' }));

  registerAuthRoutes(v1, {
    settings: deps.settings,
    turnstileSiteKey: deps.turnstileSiteKey,
    auth: deps.auth,
    flags: deps.flags,
  });
  const auth = deps.auth;
  if (auth !== null) {
    // Better Auth's own routes (P5-08a) sit behind the same `app.use('*')` chain as every
    // other request: the request id is resolved, the completion line is logged, and a thrown
    // failure leaves through `registerErrorHandling` as the Bible §9 envelope. The static
    // `/auth/methods` and `/auth/session` routes above win over this wildcard (proven in
    // auth.test.ts).
    v1.all('/auth/*', async (c) => {
      const response = await auth.handler(c.req.raw);
      const shaped = await shapeAuthResponse(c.req.path, response);
      // The library returns its own Response, which bypasses the `c.header` call the
      // middleware makes before `next()`. Copy it (status, body stream and every header,
      // including Set-Cookie) and add the request id the caller and the log line share.
      const withRequestId = new Response(shaped.body, shaped);
      withRequestId.headers.set('X-Request-Id', c.get('requestId'));
      return withRequestId;
    });
  }

  // P6-02: the events core (ENDPOINT_CATALOGUE_R1 §5 lines 94–105) — seven guarded routes.
  // POST/GET on the collection are decided on the caller's personal workspace (`event:create`
  // / `event:read`); every per-event route on the event row the repository loads under RLS
  // (`event:read`, `event:update`, `event:archive`). The guard is the single enforcement
  // point; the handlers never re-check.
  const events = options.events ?? null;
  const eventResourceLookup = (eventId: string, actor: Actor): Promise<ResourceRef | null> =>
    events === null ? Promise.resolve(null) : events.loadEventResource(eventId, actor);
  const workspaceResourceLookup = (actor: Actor): Promise<ResourceRef | null> =>
    events === null ? Promise.resolve(null) : events.loadCreateWorkspaceResource(actor);

  const eventsCollectionReadGuard = guard({
    action: 'event:read',
    resource: ({ actor }) => workspaceResourceLookup(actor),
  });
  const eventsCollectionCreateGuard = guard({
    action: 'event:create',
    resource: ({ actor }) => workspaceResourceLookup(actor),
  });
  v1.use('/events', async (c, next) => {
    if (c.req.path !== '/v1/events') {
      await next();
      return;
    }
    if (c.req.method === 'GET') return eventsCollectionReadGuard(c, next);
    if (c.req.method === 'POST') return eventsCollectionCreateGuard(c, next);
    await next();
  });

  const eventReadGuard = guard({
    action: 'event:read',
    resource: ({ c, actor }) => eventResourceLookup(c.req.param('eventId') ?? '', actor),
  });
  const eventUpdateGuard = guard({
    action: 'event:update',
    resource: ({ c, actor }) => eventResourceLookup(c.req.param('eventId') ?? '', actor),
  });
  const eventArchiveGuard = guard({
    action: 'event:archive',
    resource: ({ c, actor }) => eventResourceLookup(c.req.param('eventId') ?? '', actor),
  });
  v1.use('/events/:eventId', async (c, next) => {
    if (c.req.method === 'GET') return eventReadGuard(c, next);
    if (c.req.method === 'PATCH') return eventUpdateGuard(c, next);
    await next();
  });
  v1.use('/events/:eventId/archive', eventArchiveGuard);
  v1.use('/events/:eventId/link-lifetime', eventReadGuard);
  v1.use('/events/:eventId/calendar.ics', eventReadGuard);
  registerEventRoutes(v1, { repository: events, clock });

  // P6-04: the studio backend — the invitation draft, revisions, publish and unpublish
  // (ENDPOINT_CATALOGUE_R1 §6 lines 111–116). The resource each action is decided on is the
  // parent event (the events module's ownership lookup: workspace owner on their own event);
  // `invitation:read` / `invitation:edit` / `invitation:publish` / `invitation:unpublish` are
  // the customization module's four actions. The entitlement check publish needs is internal
  // (`entitlement:check` in the entitlements service inside the publish transaction).
  const customization = options.customization ?? null;
  const invitationReadGuard = guard({
    action: 'invitation:read',
    resource: ({ c, actor }) => eventResourceLookup(c.req.param('eventId') ?? '', actor),
  });
  const invitationEditGuard = guard({
    action: 'invitation:edit',
    resource: ({ c, actor }) => eventResourceLookup(c.req.param('eventId') ?? '', actor),
  });
  const invitationPublishGuard = guard({
    action: 'invitation:publish',
    resource: ({ c, actor }) => eventResourceLookup(c.req.param('eventId') ?? '', actor),
  });
  const invitationUnpublishGuard = guard({
    action: 'invitation:unpublish',
    resource: ({ c, actor }) => eventResourceLookup(c.req.param('eventId') ?? '', actor),
  });
  v1.use('/events/:eventId/invitation/draft', async (c, next) => {
    if (c.req.method === 'GET') return invitationReadGuard(c, next);
    if (c.req.method === 'PUT') return invitationEditGuard(c, next);
    await next();
  });
  v1.use('/events/:eventId/invitation/revisions', invitationReadGuard);
  v1.use('/events/:eventId/invitation/revisions/:revisionId/restore', invitationEditGuard);
  v1.use('/events/:eventId/invitation/publish', invitationPublishGuard);
  v1.use('/events/:eventId/invitation/unpublish', invitationUnpublishGuard);
  registerInvitationRoutes(v1, { repository: customization });

  // P6-05: the guests core — manual guest CRUD, soft delete, per-guest ceremony ticks
  // (ENDPOINT_CATALOGUE_R1 §7 lines 125–131). Every action is decided on the parent event
  // (the guests repository's ownership lookup under RLS); a guest id that is not in the
  // event answers 404 from the repository. The path checks keep each guard exact: the
  // `/guests` middleware must not catch `/guests/{guestId}` or `/guests:bulk-delete`, and
  // the `/guests/{guestId}` middleware must not catch `/guests/{guestId}/ceremonies`.
  const GUEST_COLLECTION_PATH = /^\/v1\/events\/[^/]+\/guests$/;
  const GUEST_ITEM_PATH = /^\/v1\/events\/[^/]+\/guests\/[^/]+$/;
  const guests = options.guests ?? null;
  const guestEventLookup = (eventId: string, actor: Actor): Promise<ResourceRef | null> =>
    guests === null ? Promise.resolve(null) : guests.loadEventResource(eventId, actor);
  const guestReadGuard = guard({
    action: 'guest:read',
    resource: ({ c, actor }) => guestEventLookup(c.req.param('eventId') ?? '', actor),
  });
  const guestCreateGuard = guard({
    action: 'guest:create',
    resource: ({ c, actor }) => guestEventLookup(c.req.param('eventId') ?? '', actor),
  });
  const guestUpdateGuard = guard({
    action: 'guest:update',
    resource: ({ c, actor }) => guestEventLookup(c.req.param('eventId') ?? '', actor),
  });
  const guestDeleteGuard = guard({
    action: 'guest:delete',
    resource: ({ c, actor }) => guestEventLookup(c.req.param('eventId') ?? '', actor),
  });
  const guestCeremonyGuard = guard({
    action: 'guest:ceremony.set',
    resource: ({ c, actor }) => guestEventLookup(c.req.param('eventId') ?? '', actor),
  });
  v1.use('/events/:eventId/guests', async (c, next) => {
    if (!GUEST_COLLECTION_PATH.test(c.req.path)) {
      await next();
      return;
    }
    if (c.req.method === 'GET') return guestReadGuard(c, next);
    if (c.req.method === 'POST') return guestCreateGuard(c, next);
    await next();
  });
  v1.use('/events/:eventId/guests/:guestId', async (c, next) => {
    if (!GUEST_ITEM_PATH.test(c.req.path)) {
      await next();
      return;
    }
    if (c.req.method === 'PATCH') return guestUpdateGuard(c, next);
    if (c.req.method === 'DELETE') return guestDeleteGuard(c, next);
    await next();
  });
  v1.use('/events/:eventId/guests/:guestId/ceremonies', guestCeremonyGuard);
  v1.use('/events/:eventId/guests:bulk-delete', guestDeleteGuard);
  v1.use('/events/:eventId/guests:set-ceremonies', guestCeremonyGuard);
  registerGuestRoutes(v1, { repository: guests });

  // P6-06: the invitations module's links (ENDPOINT_CATALOGUE_R1 §9 lines 153–158, §10 line
  // 171). The six host routes are decided on the parent event (the links repository's
  // ownership lookup under RLS): `link:generate` / `link:read` / `link:revoke` /
  // `link:regenerate` / `public_link:read` / `public_link:update` — owner on own event only.
  // The internal resolver is gated by the service guard: interim bearer credential
  // (`INTERNAL_SERVICE_TOKEN`, G1 seam), `system` actor, `can()` → `link.resolve`.
  const links = options.links ?? null;
  const linkEventLookup = (eventId: string, actor: Actor): Promise<ResourceRef | null> =>
    links === null ? Promise.resolve(null) : links.loadEventResource(eventId, actor);
  const linkGenerateGuard = guard({
    action: 'link:generate',
    resource: ({ c, actor }) => linkEventLookup(c.req.param('eventId') ?? '', actor),
  });
  const linkReadGuard = guard({
    action: 'link:read',
    resource: ({ c, actor }) => linkEventLookup(c.req.param('eventId') ?? '', actor),
  });
  const linkRevokeGuard = guard({
    action: 'link:revoke',
    resource: ({ c, actor }) => linkEventLookup(c.req.param('eventId') ?? '', actor),
  });
  const linkRegenerateGuard = guard({
    action: 'link:regenerate',
    resource: ({ c, actor }) => linkEventLookup(c.req.param('eventId') ?? '', actor),
  });
  const publicLinkReadGuard = guard({
    action: 'public_link:read',
    resource: ({ c, actor }) => linkEventLookup(c.req.param('eventId') ?? '', actor),
  });
  const publicLinkUpdateGuard = guard({
    action: 'public_link:update',
    resource: ({ c, actor }) => linkEventLookup(c.req.param('eventId') ?? '', actor),
  });
  v1.use('/events/:eventId/links:generate', linkGenerateGuard);
  v1.use('/events/:eventId/guests/:guestId/link', linkReadGuard);
  v1.use('/events/:eventId/guests/:guestId/link/revoke', linkRevokeGuard);
  v1.use('/events/:eventId/guests/:guestId/link/regenerate', linkRegenerateGuard);
  v1.use('/events/:eventId/public-link', async (c, next) => {
    if (c.req.method === 'GET') return publicLinkReadGuard(c, next);
    if (c.req.method === 'PUT') return publicLinkUpdateGuard(c, next);
    await next();
  });
  v1.use(
    '/internal/links/:token/resolve',
    createServiceGuard(
      { clock, logger, serviceToken: options.internalServiceToken ?? null },
      { action: 'link.resolve', job: 'service:link.resolve' },
    ),
  );
  registerLinkRoutes(v1, { repository: links });

  // P5-17 "Hello module": the event's functions (ceremonies) — three guarded operations.
  // The parent event is the resource the policy decides on; the ownership lookup is the
  // repository read under RLS (tenant context = the actor's home tenant). POST is guarded on
  // the parent event alone; PATCH and DELETE additionally require the ceremony to exist in
  // that event (uniform 404 otherwise), still deciding ownership on the parent event.
  const ceremonies = options.ceremonies ?? null;
  v1.use(
    '/events/:eventId/ceremonies',
    guard({
      action: 'event:ceremony.create',
      resource: ({ c, actor }) =>
        ceremonies === null
          ? null
          : ceremonies.loadEventResource(c.req.param('eventId') ?? '', actor),
    }),
  );
  const ceremonyItemMiddleware = (action: 'event:ceremony.update' | 'event:ceremony.delete') =>
    guard({
      action,
      resource: ({ c, actor }) =>
        ceremonies === null
          ? null
          : ceremonies.loadCeremonyResource(
              c.req.param('eventId') ?? '',
              c.req.param('ceremonyId') ?? '',
              actor,
            ),
    });
  const updateCeremonyGuard = ceremonyItemMiddleware('event:ceremony.update');
  const deleteCeremonyGuard = ceremonyItemMiddleware('event:ceremony.delete');
  v1.use('/events/:eventId/ceremonies/:ceremonyId', async (c, next) => {
    if (c.req.method === 'PATCH') return updateCeremonyGuard(c, next);
    if (c.req.method === 'DELETE') return deleteCeremonyGuard(c, next);
    await next();
  });
  registerCeremonyRoutes(v1, { repository: ceremonies });

  // P6-01: `GET`/`PATCH /v1/me` — the caller's own profile (ENDPOINT_CATALOGUE_R1 §2;
  // FR-USER-01). Both are self-only (`user:read` / `user:update`): the guard's default
  // resource is the caller's own session, so the decision is made on the actor's own
  // account. The path check keeps this exact: a future `/me/...` sub-route (orders,
  // exports, ...) gets its own policy row instead of inheriting these.
  const meReadGuard = guard({ action: 'user:read' });
  const meUpdateGuard = guard({ action: 'user:update' });
  v1.use('/me', async (c, next) => {
    if (c.req.path !== '/v1/me') {
      await next();
      return;
    }
    if (c.req.method === 'GET') return meReadGuard(c, next);
    if (c.req.method === 'PATCH') return meUpdateGuard(c, next);
    await next();
  });
  registerMeRoutes(v1, { repository: deps.users });
  app.route('/v1', v1);

  registerErrorHandling(app, { logger, newRequestId });

  return app;
}
