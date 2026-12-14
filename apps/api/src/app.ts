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
import type { ApiEnv } from './http/types.ts';
import type { CeremonyRepository } from './modules/ceremonies/repository.ts';
import { registerAuthRoutes } from './routes/auth.ts';
import { registerCeremonyRoutes } from './routes/ceremonies.ts';
import { registerEventReadExampleRoutes } from './routes/events-example.ts';
import { registerHealthRoutes } from './routes/health.ts';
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
   * Ownership lookup for the protected example route `GET /v1/events/{eventId}` (P5-09).
   * P5-17 wires `serve.ts` to the ceremonies repository (migration 005 grants `events` SELECT
   * to `app_api` with RLS); an app built without a lookup resolves every event to not-found.
   * The actor is passed so the store can run the read inside its tenant context.
   */
  readonly eventResource?: (eventId: string, actor: Actor) => Promise<ResourceRef | null>;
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

  // P5-09 protected example: `GET /v1/events/{eventId}` (ENDPOINT_CATALOGUE_R1 §5). The
  // ownership lookup is injected; a missing lookup resolves every event to not-found.
  const eventResource = options.eventResource ?? (async () => null);
  v1.use(
    '/events/:eventId',
    guard({
      action: 'event:read',
      resource: ({ c, actor }) => eventResource(c.req.param('eventId') ?? '', actor),
    }),
  );
  registerEventReadExampleRoutes(v1);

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
  app.route('/v1', v1);

  registerErrorHandling(app, { logger, newRequestId });

  return app;
}
