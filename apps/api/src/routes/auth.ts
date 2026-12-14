import {
  LOGIN_METHOD_SETTINGS,
  authMethodsResponseSchema,
  authSessionResponseSchema,
  browserRealmSchema,
  errorEnvelopeSchema,
  type AuthMethodsResponse,
  type AuthSessionResponse,
} from '@inv/contracts';
import { AppError, type FlagClient } from '@inv/core';
import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { z } from '@inv/contracts';
import type { AuthHandler } from '../auth/server.ts';
import type { ApiEnv } from '../http/types.ts';
import { resolveBrowserRealm, type BrowserRealm } from '../http/realm.ts';
import type { SettingsReader } from '../runtime/settings.ts';

/**
 * `GET /v1/auth/methods` (ENDPOINT_CATALOGUE_R1 §1; L-15; owner rule R-1).
 *
 * The contract's first real `/v1` operation, and the skeleton every later module copies:
 * a zod request, a zod response, the declared error responses, and no business rule in the
 * frontend. The method list is data (`platform_settings`) with the launch decision as its
 * documented default, so switching a method on or off never needs a code change.
 */

/**
 * The settings that control each method live in the config registry (P5-10;
 * `packages/contracts/src/config-registry.ts`) — keys and seeded defaults are data, not
 * constants here (owner rule R-1). A row in `platform_settings` overrides the seed default.
 */
export interface AuthRouteDeps {
  readonly settings: SettingsReader | null;
  readonly turnstileSiteKey: string;
  /** The mounted auth handler, or null when the app was built without auth (unit tests). */
  readonly auth: AuthHandler | null;
  /**
   * The feature-flag client (P5-10). The Facebook login is a third-party dependency with a
   * kill switch (`auth.facebook.enabled`); `null` resolves it to the declared safe value.
   */
  readonly flags: FlagClient | null;
}

export function loginMethodsFor(
  realm: BrowserRealm,
  settings: ReadonlyMap<string, boolean>,
): AuthMethodsResponse['methods'] {
  if (realm === 'staff') {
    // Staff authenticate with email+password or SSO and mandatory TOTP/passkey (ADR-014);
    // social login and magic links are not offered in the staff realm.
    return { emailPassword: true, magicLink: false, facebook: false, google: false };
  }

  return {
    emailPassword:
      settings.get(LOGIN_METHOD_SETTINGS.emailPassword.key) ??
      LOGIN_METHOD_SETTINGS.emailPassword.defaultValue,
    magicLink:
      settings.get(LOGIN_METHOD_SETTINGS.magicLink.key) ??
      LOGIN_METHOD_SETTINGS.magicLink.defaultValue,
    facebook:
      settings.get(LOGIN_METHOD_SETTINGS.facebook.key) ??
      LOGIN_METHOD_SETTINGS.facebook.defaultValue,
    google:
      settings.get(LOGIN_METHOD_SETTINGS.google.key) ?? LOGIN_METHOD_SETTINGS.google.defaultValue,
  };
}

export const authMethodsRoute = createRoute({
  method: 'get',
  path: '/auth/methods',
  operationId: 'auth.getMethods',
  tags: ['auth'],
  summary: 'Login methods for the realm of the calling host',
  description:
    'Admin-managed (R-1). Frontends never hard-code the login methods: every method is a ' +
    'boolean the server controls, and a method that is switched off stays present as false.',
  // API_CONVENTIONS §9: every operation declares its realm, rate class, idempotency and FR ids.
  'x-realm': 'public',
  'x-rate-class': 'public-read',
  'x-idempotent': false,
  'x-fr': ['L-15', 'R-1'],
  request: { query: z.strictObject({}) },
  responses: {
    200: {
      description: 'Enabled login methods for this realm',
      content: { 'application/json': { schema: authMethodsResponseSchema } },
    },
    400: {
      description: 'VALIDATION_FAILED — an unknown query parameter was rejected',
      content: { 'application/json': { schema: errorEnvelopeSchema } },
    },
    500: {
      description: 'INTERNAL — an unexpected failure; no internal detail is returned',
      content: { 'application/json': { schema: errorEnvelopeSchema } },
    },
    503: {
      description: 'DEPENDENCY_UNAVAILABLE — the settings store is unreachable',
      content: { 'application/json': { schema: errorEnvelopeSchema } },
    },
  },
});

/**
 * `GET /v1/auth/session` (ENDPOINT_CATALOGUE_R1 §1, AUTH-05) — the canonical protected call.
 *
 * The library's own route is `/v1/auth/get-session`; the catalogue's path is `/auth/session`
 * and paths are canonical, so this route asks the mounted handler for the session behind the
 * caller's cookie and answers with the documented shape. A missing or revoked session is
 * `401 UNAUTHENTICATED` in the Bible §9 envelope — never the library's body.
 */
export const authSessionRoute = createRoute({
  method: 'get',
  path: '/auth/session',
  operationId: 'auth.getSession',
  tags: ['auth'],
  summary: 'The session behind the calling cookie, in the realm of the calling host',
  description:
    'AUTH-05. Session-backed and revocable: a cookie whose session was revoked server-side ' +
    'answers 401 here, which is how "sessions revoke" is proven rather than assumed.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': false,
  'x-fr': ['AUTH-05'],
  request: { query: z.strictObject({}) },
  responses: {
    200: {
      description: 'The session and its user',
      content: { 'application/json': { schema: authSessionResponseSchema } },
    },
    401: {
      description: 'UNAUTHENTICATED — no cookie, an unknown session, or a revoked one',
      content: { 'application/json': { schema: errorEnvelopeSchema } },
    },
    500: {
      description: 'INTERNAL — an unexpected failure; no internal detail is returned',
      content: { 'application/json': { schema: errorEnvelopeSchema } },
    },
    503: {
      description: 'DEPENDENCY_UNAVAILABLE — the database or session store is unreachable',
      content: { 'application/json': { schema: errorEnvelopeSchema } },
    },
  },
});

export function registerAuthRoutes(app: OpenAPIHono<ApiEnv>, deps: AuthRouteDeps): void {
  app.openapi(authMethodsRoute, async (c) => {
    const realm = resolveBrowserRealm(c.req.header('host'));
    if (deps.settings === null) {
      // No settings store configured: a deployment fault, reported as an unavailable
      // dependency. No integration detail goes to the caller.
      throw new AppError('DEPENDENCY_UNAVAILABLE');
    }

    const settings = await deps.settings.getBooleans([
      LOGIN_METHOD_SETTINGS.emailPassword.key,
      LOGIN_METHOD_SETTINGS.magicLink.key,
      LOGIN_METHOD_SETTINGS.facebook.key,
      LOGIN_METHOD_SETTINGS.google.key,
    ]);
    const base = loginMethodsFor(realm, settings);
    // P5-10: the Facebook login is a third-party dependency (Facebook developer app, A9) and
    // has a kill switch flag (MODULE_SPECS §5: every login method; ADR-012 §6: every external
    // dependency). It is read only through the flag client — a missing client, a failed store
    // read or a missing version resolves to the declared safe value (OFF), and email+password
    // login stays available (AU-09: a Facebook outage leaves email login working).
    const facebookFlag =
      realm === 'staff' || deps.flags === null
        ? false
        : await deps.flags.bool('auth.facebook.enabled', {}, false);
    const body: AuthMethodsResponse = {
      realm,
      methods: { ...base, facebook: base.facebook && facebookFlag },
      turnstileSiteKey: deps.turnstileSiteKey,
    };
    return c.json(body, 200);
  });

  app.openapi(authSessionRoute, async (c) => {
    if (deps.auth === null) {
      // No auth handler is mounted: the app cannot answer session questions at all. It is a
      // deployment fault, not a missing login.
      throw new AppError('DEPENDENCY_UNAVAILABLE');
    }

    // The P5-09 policy guard has already resolved the session and the actor for this route
    // (`auth.session.read`); reuse the session it stored instead of reading it twice.
    const session = c.get('policySession') ?? (await deps.auth.getSession(c.req.raw.headers));
    if (session === null) {
      throw new AppError('UNAUTHENTICATED');
    }

    const realm = resolveBrowserRealm(c.req.header('host'));
    const body: AuthSessionResponse = {
      // Only the documented fields leave the API; the home tenant stays internal to the
      // policy actor (authSessionUserSchema is strict).
      user: {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        emailVerified: session.user.emailVerified,
      },
      realm,
      // A self-service host account has no platform role; staff role grants arrive with the
      // staff realm (ADR-014 §2, USER-02). MFA is off until the two-factor card turns it on.
      roles: [],
      mfa: false,
    };
    return c.json(body, 200);
  });
}

export { browserRealmSchema };
