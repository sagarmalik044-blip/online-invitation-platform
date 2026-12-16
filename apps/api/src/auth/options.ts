import { createIdGenerator, SystemClock, type Clock, type IdGenerator } from '@inv/core';
import type { BetterAuthOptions } from 'better-auth';
import { magicLink } from 'better-auth/plugins';
import type { AuthMailer } from './mailer.ts';
import { authModelOptions } from './model.ts';
import { hashPassword, verifyPassword } from './password.ts';

/**
 * Better Auth's options for InvitationHub (P5-08a; ADR-014, ADR-021 point 2, DATA_MODEL §1).
 *
 * This module is deliberately pure: it builds the option object and touches no database, no
 * clock and no environment. `server.ts` binds a `pg` pool; `scripts/better-auth.config.ts`
 * hands the same object to the Better Auth CLI so the generated schema and the runtime read
 * one definition (`auth/model.ts` documents the two non-obvious column mappings).
 *
 * What P5-08b switched on (the flows P5-08a deliberately left unreachable):
 * - **email + password** with the argon2id hasher of `auth/password.ts` and no bcrypt path;
 *   SC-11's cost floor is asserted in `password.test.ts`.
 * - **magic link** (L-15, ADR-014 Amendment 2) as the library's own plugin: single-use
 *   tokens (the plugin deletes the row atomically before minting a session), 5-minute life,
 *   stored hashed so a database read cannot be replayed as a login.
 * - **the `__Host-` session cookie** (API_CONVENTIONS §2; SC-15): `Secure`, `Path=/`, no
 *   `Domain`, `HttpOnly`, `SameSite=Lax`. The name is the customer realm's
 *   `__Host-ws_session`; the staff and partner realm cookies arrive with the staff realm.
 * - **bounded sessions** (API_CONVENTIONS §2: 7-day idle): a session expires 7 days after its
 *   last refresh, and a use older than a day refreshes it. The 30-day absolute cap in the same
 *   table needs a second field the library does not keep; recorded as a named follow-up.
 *
 * Deliberately **not** delegated to the library: rate limiting (the documented class limits
 * are enforced by `http/rate-limit.ts` against Valkey, API_CONVENTIONS §7) and the Origin
 * check (pinned on — see `advanced.disableOriginCheck`).
 */

export interface AuthOptionsInput {
  /** A `pg` Pool or any Kysely-compatible database handle (Better Auth 1.7.30). */
  readonly database: NonNullable<BetterAuthOptions['database']>;
  /** Better Auth signing secret. Never a literal in the repo: `AUTH_SECRET` at boot. */
  readonly secret: string;
  /** Public origin the auth endpoints answer on, e.g. `https://api.invitationhub.store`. */
  readonly baseUrl?: string;
  /**
   * The Origin allow-list for unsafe requests (Bible §13; API_CONVENTIONS §2). Better Auth
   * rejects an unsafe request whose `Origin` is not on this list.
   */
  readonly trustedOrigins: readonly string[];
  /** Home tenant of every self-service sign-up (the seeded `PLATFORM` tenant). */
  readonly defaultTenantId: string;
  /** Injectable for a test; the process uses `@inv/core`'s UUIDv7 generator. */
  readonly ids?: IdGenerator;
  /** Injectable clock for a test; the process uses the system clock (P5-05). */
  readonly clock?: Clock;
  /**
   * Outbound-email seam for the magic link. The process passes the logging mailer; a test
   * passes a capturing one. Without a mailer the plugin is not registered, so a deployment
   * that forgot the wiring cannot hand out links nobody receives.
   */
  readonly mailer?: AuthMailer;
  /**
   * P6-01: called once after a new user row commits on sign-up (`databaseHooks.user.create.after`,
   * after Better Auth's own transaction — verified in `@better-auth/core` `runWithTransaction`).
   * `serve.ts` wires the tenants module's host provisioner here; the caller must catch its own
   * errors (a sign-up failure must stay the generic 202, ADR-014 §4) — the first authenticated
   * request provisions again, idempotently, if this call did not succeed. Omitted in tests and
   * scripts that do not provision.
   */
  readonly onUserCreated?: (user: { readonly id: string }) => Promise<void>;
}

/** Path the auth handler answers on (ENDPOINT_CATALOGUE_R1 §1 keeps everything under /v1). */
export const AUTH_BASE_PATH = '/v1/auth';

/** API_CONVENTIONS §2: the customer realm's session cookie. */
export const CUSTOMER_SESSION_COOKIE = '__Host-ws_session';

/** API_CONVENTIONS §2: 7-day idle timeout, refreshed at most daily (rolling). */
export const SESSION_IDLE_SECONDS = 7 * 24 * 60 * 60;
export const SESSION_REFRESH_SECONDS = 24 * 60 * 60;

/** L-15: magic-link lifetime. Five minutes is the library's documented default; pinned here. */
export const MAGIC_LINK_TTL_SECONDS = 5 * 60;

/** SC-13: minimum password length, no composition rules. */
export const MIN_PASSWORD_LENGTH = 10;

/**
 * `AUTH_TRUSTED_ORIGINS` is a comma-separated list because it is infrastructure (env), not
 * business configuration (R-1). Empty entries are dropped; an empty result is an empty
 * allow-list, which fails closed: Better Auth rejects an unsafe request that carries an
 * Origin it does not trust (Bible §13; API_CONVENTIONS §2).
 */
export function parseTrustedOrigins(value: string | undefined): string[] {
  if (value === undefined) return [];
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

export function buildAuthOptions(input: AuthOptionsInput): BetterAuthOptions {
  const clock = input.clock ?? new SystemClock();
  const ids = input.ids ?? createIdGenerator(clock);
  const mailer = input.mailer;

  return {
    appName: 'InvitationHub',
    basePath: AUTH_BASE_PATH,
    database: input.database,
    secret: input.secret,
    ...(input.baseUrl === undefined ? {} : { baseURL: input.baseUrl }),
    trustedOrigins: [...input.trustedOrigins],
    /**
     * Primary keys are UUIDv7 (DATA_MODEL §0) instead of Better Auth's default random
     * string, because `users.id` and every auth table's `id` are `uuid` columns keyed by the
     * kernel generator (`@inv/core`). `generateId` is called for the auth tables *and* for a
     * new `users` row, so one generator serves both.
     */
    advanced: {
      database: {
        generateId: () => ids.uuidv7(),
      },
      /**
       * Better Auth disables the Origin/CSRF check when `NODE_ENV=test` unless this option is
       * set explicitly (`create-context.mjs` line 212: `isTest() ? true : false`). Pin it off
       * so the test suite exercises exactly the protection production runs — a check that is
       * skipped in tests proves nothing (Bible §13; ADR-014 Amendment 4).
       */
      disableOriginCheck: false,
      /**
       * The `__Host-` session cookie (API_CONVENTIONS §2; SC-15): host-only by construction —
       * `Secure`, `Path=/` and no `Domain` are exactly the three attributes the prefix
       * enforces, and a browser rejects the cookie otherwise. `sameSite: 'lax'` matches
       * API_CONVENTIONS §2; `httpOnly` keeps the token away from script.
       *
       * `useSecureCookies` is **false** on purpose: the library uses it to prepend its own
       * `__Secure-` prefix, which would turn the contract's `__Host-ws_session` into
       * `__Secure-__Host-ws_session`. The `__Host-` prefix already implies `Secure`, so the
       * automatic prefix is off and `secure: true` is set explicitly below.
       */
      useSecureCookies: false,
      defaultCookieAttributes: {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
      },
      cookies: {
        session_token: {
          name: CUSTOMER_SESSION_COOKIE,
        },
      },
    },
    /**
     * Email + password (P5-08b; ADR-014 §1, §5; SC-11, SC-13).
     *
     * `requireEmailVerification` stays off: the catalogue's sign-up sends a verification
     * email but does not say an unverified account may not sign in, and turning it on
     * without a mailer would lock every new account out. The verification sender arrives
     * with the notifications module. `autoSignIn: false` matches the catalogue's sign-up
     * contract (202 "verification email sent"), not a session; sign-in is its own call.
     */
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
      autoSignIn: false,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: 128,
      password: {
        hash: (password) => hashPassword(password),
        verify: ({ hash, password }) => verifyPassword(hash, password),
      },
    },
    /**
     * Session lifetime (API_CONVENTIONS §2). `expiresIn` is the idle window; `updateAge` is
     * how stale a session may be before a use refreshes it.
     */
    session: {
      expiresIn: SESSION_IDLE_SECONDS,
      updateAge: SESSION_REFRESH_SECONDS,
    },
    /**
     * P6-01: host onboarding on sign-up. Better Auth runs `user.create.after` once the
     * sign-up transaction has committed, so the provisioner (its own transaction, its own
     * pool) sees the committed user row. Only the id is forwarded; the tenants module reads
     * the row itself, so the hook does not depend on the library's field mapping.
     */
    ...(input.onUserCreated === undefined
      ? {}
      : {
          databaseHooks: {
            user: {
              create: {
                after: async (user: { id: string }): Promise<void> => {
                  await input.onUserCreated?.({ id: user.id });
                },
              },
            },
          },
        }),
    /**
     * Magic link (L-15; ENDPOINT_CATALOGUE_R1 §1). Registered only when a mailer exists: a
     * link nobody can deliver is worse than an endpoint that does not exist, and an
     * unreachable credential flow must not be mounted.
     *
     * `storeToken: 'hashed'` means the database never holds the token that was emailed, so a
     * database read cannot be replayed as a login. Single use is the plugin's own behaviour:
     * verification deletes the row atomically before minting a session.
     */
    ...(mailer === undefined
      ? {}
      : {
          plugins: [
            magicLink({
              expiresIn: MAGIC_LINK_TTL_SECONDS,
              storeToken: 'hashed',
              sendMagicLink: async (data) => {
                await mailer.sendMagicLink({ email: data.email, url: data.url, token: data.token });
              },
            }),
          ],
        }),
    ...authModelOptions({ defaultTenantId: input.defaultTenantId, now: () => clock.now() }),
  };
}
