import { serve } from '@hono/node-server';
import { parseEnv } from '@inv/config';
import { SystemClock, fromPgPool } from '@inv/core';
import { Pool } from 'pg';
import { createApp, TURNSTILE_TEST_SITE_KEY } from './app.ts';
import { createLoggingAuthMailer } from './auth/mailer.ts';
import { parseTrustedOrigins } from './auth/options.ts';
import { createUserPrincipalResolver } from './auth/principal.ts';
import { createAuthServer } from './auth/server.ts';
import { createJsonLogger } from './http/logger.ts';
import { createAuthRateLimit, createValkeyRateLimitStore } from './http/rate-limit.ts';
import { nextRequestId } from './http/request-id.ts';
import { createCeremonyRepository } from './modules/ceremonies/repository.ts';
import { createRuntimeStack } from './runtime/stack.ts';

/**
 * The process entry point (ENVIRONMENTS §4: configuration is parsed once and fails closed).
 *
 * The only module that opens connections; it hands them to `createApp` and owns shutdown.
 * A key the process needs but does not have stops the boot with a redacted line — never a
 * half-working server.
 */

const env = parseEnv(process.env);
const clock = new SystemClock();
const logger = createJsonLogger(clock);

function failClosed(key: string): never {
  logger.error('config.missing', { key });
  process.exit(1);
}

if (env.DATABASE_URL === undefined) failClosed('DATABASE_URL');
if (env.VALKEY_URL === undefined) failClosed('VALKEY_URL');
if (
  env.TURNSTILE_SITE_KEY === undefined &&
  (env.NODE_ENV === 'staging' || env.NODE_ENV === 'production')
) {
  // A test sitekey must never reach staging or production (ENVIRONMENTS §4 boot checks).
  failClosed('TURNSTILE_SITE_KEY');
}
// P5-08a: auth is part of the process now. A missing signing secret or home tenant stops
// the boot — Better Auth's fallback dev secret must never serve a real deployment.
if (env.AUTH_SECRET === undefined) failClosed('AUTH_SECRET');
if (env.AUTH_DEFAULT_TENANT_ID === undefined) failClosed('AUTH_DEFAULT_TENANT_ID');

const stack = createRuntimeStack({
  databaseUrl: env.DATABASE_URL,
  valkeyUrl: env.VALKEY_URL,
  clock,
  onDependencyError: (source, error) => {
    // A dependency can fail between requests; the process stays up and readiness turns red.
    logger.error('dependency.error', { dependency: source, cause: error.message });
  },
  onFlagError: (failure) => {
    // P5-10: a flag evaluation failure is observable (store down, unknown key, bad rules);
    // the caller already received its declared safe value. Flag key + code only — no context.
    logger.warn('flags.evaluation_failed', {
      flag_key: failure.flagKey,
      error_code: failure.errorCode,
    });
  },
});

// Better Auth talks to PostgreSQL through its own pool: `BetterAuthOptions.database` accepts
// a `pg` Pool and the library wraps it in Kysely (P5-08a). Same connection string as the
// stack, bounded separately so an auth burst cannot starve the settings/readiness queries.
const authPool = new Pool({ connectionString: env.DATABASE_URL, max: 5 });
authPool.on('error', (error: Error) => {
  // The P5-06 lesson applies to every pool: an unhandled idle-client 'error' kills the
  // process. Auth is not a readiness probe; the failure is observed here and the process stays up.
  logger.error('dependency.error', { dependency: 'auth_database', cause: error.message });
});
const authSecret = env.AUTH_SECRET;
const auth = createAuthServer({
  pool: authPool,
  secret: authSecret,
  ...(env.AUTH_BASE_URL === undefined ? {} : { baseUrl: env.AUTH_BASE_URL }),
  trustedOrigins: parseTrustedOrigins(env.AUTH_TRUSTED_ORIGINS),
  defaultTenantId: env.AUTH_DEFAULT_TENANT_ID,
  // Until the notifications module provides a real sender, the link is suppressed and never
  // logged (a magic-link URL is a live credential). See `auth/mailer.ts`.
  mailer: createLoggingAuthMailer(logger),
});

// API_CONVENTIONS §7: the auth/signup class limits live in Valkey and fail closed.
const authRateLimit = createAuthRateLimit({
  store: createValkeyRateLimitStore(stack.cache),
  clock,
});

// P5-17 "Hello module": the events module's functions (ceremonies) read and write PostgreSQL
// as `app_api` in a transaction that sets `app.tenant_id` transaction-locally (kernel
// `withTenantTx`), so the migration-005 RLS policy binds every statement. Its own pool, so an
// auth burst cannot starve module queries; the error handler keeps the process alive when an
// idle connection dies (the P5-06 lesson).
const appPool = new Pool({ connectionString: env.DATABASE_URL, max: 10 });
appPool.on('error', (error: Error) => {
  logger.error('dependency.error', { dependency: 'app_database', cause: error.message });
});
const ceremonies = createCeremonyRepository(fromPgPool(appPool), { clock });

const app = createApp({
  clock,
  logger,
  settings: stack.settings,
  probes: stack.probes,
  readyTimeoutMs: env.READY_TIMEOUT_MS,
  turnstileSiteKey: env.TURNSTILE_SITE_KEY ?? TURNSTILE_TEST_SITE_KEY,
  commit: env.GIT_COMMIT,
  newRequestId: nextRequestId,
  auth,
  authRateLimit,
  // P5-09: the policy guard's actor resolution reads memberships through the same app_api
  // pool as auth (RLS tenant context set per transaction in `auth/principal.ts`).
  resolvePrincipal: createUserPrincipalResolver(authPool),
  // P5-17: the protected example's event lookup is now real (migration 005 grants `events`
  // SELECT to app_api with RLS); the ceremonies module owns the repository.
  eventResource: (eventId, actor) => ceremonies.loadEventResource(eventId, actor),
  ceremonies,
  // P5-10: the OpenFeature-compatible flag client, backed by `flag_versions` with the 15 s
  // in-process cache; a failed read resolves to the caller's declared safe value.
  flags: stack.flags,
});

const server = serve({ fetch: app.fetch, port: env.PORT, hostname: '127.0.0.1' }, (info) => {
  logger.info('api.listening', {
    port: info.port,
    nodeEnv: env.NODE_ENV,
    commit: env.GIT_COMMIT,
    readyTimeoutMs: env.READY_TIMEOUT_MS,
  });
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('api.shutdown', { signal });
  server.close();
  try {
    await stack.close();
  } catch (error) {
    logger.error('api.shutdown_failed', {
      cause: error instanceof Error ? error.message : String(error),
    });
  }
  try {
    await authPool.end();
  } catch (error) {
    logger.error('api.shutdown_failed', {
      dependency: 'auth_database',
      cause: error instanceof Error ? error.message : String(error),
    });
  }
  try {
    await appPool.end();
  } catch (error) {
    logger.error('api.shutdown_failed', {
      dependency: 'app_database',
      cause: error instanceof Error ? error.message : String(error),
    });
  }
  process.exit(0);
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
