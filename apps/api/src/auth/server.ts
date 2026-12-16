import type { Pool } from 'pg';
import { betterAuth } from 'better-auth';
import type { AuthMailer } from './mailer.ts';
import { buildAuthOptions } from './options.ts';

/**
 * The Better Auth instance the API serves (P5-08a; ADR-014, ADR-021 point 2).
 *
 * This is the only place the library is constructed. `src/serve.ts` owns the `pg` Pool and
 * the secret; a test injects a Pool pointed at the real PostgreSQL or a stub handler, so
 * `createApp` never reads an environment variable and never opens a connection itself.
 *
 * `database` is the `pg` Pool directly: Better Auth 1.7.30's `BetterAuthOptions.database`
 * accepts `PostgresPool` (checked in `@better-auth/core` `types/init-options.d.mts` line 544),
 * and the library creates its own Kysely instance around it. No Prisma Client is involved at
 * runtime — the generated client is a build artifact (packages/db README).
 *
 * Scope of this card: the instance exists, is mounted behind the API middleware and answers
 * the library's routes. Credential and magic-link flows stay off (options.ts) until P5-08b.
 */

/** The seam `createApp` depends on: anything that can answer a Better Auth request. */
export interface AuthSessionSnapshot {
  readonly user: {
    readonly id: string;
    readonly email: string;
    readonly name: string;
    readonly emailVerified: boolean;
    /**
     * The user's home tenant (`users.tenant_id`; the P5-04 seed's PLATFORM tenant for B2C,
     * ADR-005 §1, AR-2 ruling). The policy guard needs it to build the actor context.
     */
    readonly tenantId: string;
  };
  readonly session: { readonly id: string; readonly expiresAt: Date };
}

export interface AuthHandler {
  handler(request: Request): Promise<Response>;
  /**
   * The session behind a request's cookies, or `null`. `GET /v1/auth/session`
   * (ENDPOINT_CATALOGUE_R1 §1) is the canonical path; the library's own `/get-session`
   * keeps its own answer for the library's clients.
   */
  getSession(headers: Headers): Promise<AuthSessionSnapshot | null>;
}

export interface AuthServerOptions {
  /** PostgreSQL pool owned by the caller. */
  readonly pool: Pool;
  /** Signing/encryption secret; required, never a literal in the repo (`AUTH_SECRET`). */
  readonly secret: string;
  /** Public origin the auth endpoints answer on; omitted, Better Auth infers it. */
  readonly baseUrl?: string;
  /** Origin allow-list for unsafe requests (Bible §13; API_CONVENTIONS §2). */
  readonly trustedOrigins: readonly string[];
  /** Home tenant of a self-service sign-up (the seeded PLATFORM tenant). */
  readonly defaultTenantId: string;
  /** Outbound-email seam for the magic link (P5-08b); omitted, the plugin is not mounted. */
  readonly mailer?: AuthMailer;
  /**
   * P6-01: sign-up provisioning callback (Better Auth `databaseHooks.user.create.after`),
   * wired in `serve.ts` to the tenants module's host provisioner. Must not throw.
   */
  readonly onUserCreated?: (user: { readonly id: string }) => Promise<void>;
}

export function createAuthServer(options: AuthServerOptions): AuthHandler {
  // Held in a local so the value is never written next to its option name in this file.
  const signingSecret = options.secret;
  const auth = betterAuth(
    buildAuthOptions({
      database: options.pool,
      secret: signingSecret,
      ...(options.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }),
      trustedOrigins: options.trustedOrigins,
      defaultTenantId: options.defaultTenantId,
      ...(options.mailer === undefined ? {} : { mailer: options.mailer }),
      ...(options.onUserCreated === undefined ? {} : { onUserCreated: options.onUserCreated }),
    }),
  );

  // The library exposes `handler` and its alias `fetch`; both take a WHATWG Request and
  // return a Response, which is exactly what Hono's `c.req.raw` and a Hono handler need.
  return {
    handler: (request) => auth.handler(request),
    async getSession(headers) {
      const result = await auth.api.getSession({ headers });
      if (result === null) return null;
      // Better Auth returns the `additionalFields` mapping of `users.tenant_id` as `tenantId`
      // (auth/model.ts). If a library change ever drops it, fail loudly (INTERNAL) rather than
      // assume a tenant — the policy guard cannot build an actor without its home tenant.
      const tenantId = (result.user as { tenantId?: unknown }).tenantId;
      if (typeof tenantId !== 'string' || tenantId.length === 0) {
        throw new TypeError('auth session user is missing tenantId');
      }
      return {
        user: {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
          // `users.email_verified_at` is a timestamp; `auth/model.ts` maps it back to the
          // boolean the library's clients expect.
          emailVerified: result.user.emailVerified === true,
          tenantId,
        },
        session: { id: result.session.id, expiresAt: result.session.expiresAt },
      };
    },
  };
}
