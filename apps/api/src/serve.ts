import { serve } from '@hono/node-server';
import { parseEnv } from '@inv/config';
import { jobEnvelopeSchema } from '@inv/contracts';
import { SystemClock, createSecretBox, fromPgPool, parseTokenKeyRing } from '@inv/core';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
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
import { createCustomizationRepository } from './modules/customization/repository.ts';
import { createEventRepository } from './modules/events/repository.ts';
import { createGuestsRepository } from './modules/guests/repository.ts';
import { createLinksRepository, type LinkBulkQueue } from './modules/links/repository.ts';
import { createHostProvisioner } from './modules/tenants/provisioning.ts';
import { createUserProfileRepository } from './modules/users/repository.ts';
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
// P6-06: the token key ring is required for the links module (ADR-002 §1; RB-06). A missing
// or malformed ring stops the boot — a link must never be written with a key the process
// cannot decrypt again.
if (env.TOKEN_ENCRYPTION_KEYS === undefined) failClosed('TOKEN_ENCRYPTION_KEYS');
if (env.TOKEN_ENCRYPTION_ACTIVE_KID === undefined) failClosed('TOKEN_ENCRYPTION_ACTIVE_KID');
let tokenSecretBox: ReturnType<typeof createSecretBox>;
try {
  tokenSecretBox = createSecretBox(
    parseTokenKeyRing({
      keysJson: env.TOKEN_ENCRYPTION_KEYS,
      activeKid: env.TOKEN_ENCRYPTION_ACTIVE_KID,
    }),
  );
} catch (error) {
  // parseTokenKeyRing names only the offending kid/field — never key material.
  logger.error('token_key_ring_invalid', {
    cause: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
}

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

// P6-01: the module pool (`app_api`, same `DATABASE_URL` as the API role) and the tenants
// module's host provisioner. The provisioner runs its own transaction with the RLS tenant
// context set transaction-locally (`modules/tenants/provisioning.ts`), so a fresh sign-up
// gets the PLATFORM tenant → personal workspace → OWNER membership, idempotently.
const appPool = new Pool({ connectionString: env.DATABASE_URL, max: 10 });
appPool.on('error', (error: Error) => {
  logger.error('dependency.error', { dependency: 'app_database', cause: error.message });
});
const appDb = fromPgPool(appPool);
const hostProvisioner = createHostProvisioner(appDb, {
  clock,
  platformTenantId: env.AUTH_DEFAULT_TENANT_ID,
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
  // P6-01: host onboarding on sign-up. Better Auth runs the hook after its sign-up
  // transaction commits. A failure is logged and never fails the generic 202 sign-up: the
  // first authenticated request provisions again, idempotently (see `auth/principal.ts`).
  onUserCreated: async (user) => {
    try {
      await hostProvisioner.ensureHostProvisioned({ userId: user.id });
    } catch (error) {
      logger.error('tenants.provision_failed', {
        stage: 'sign_up',
        user_id: user.id,
        cause: error instanceof Error ? error.message : String(error),
      });
    }
  },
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
const ceremonies = createCeremonyRepository(appDb, { clock });
// P6-04: the customization repository (invitations, drafts, versions, entitlements read via
// its service, template version manifest read-only) — migration 007 grants its verbs under
// RLS. Its `bindInvitationForEvent` is the service the events module calls inside the
// `POST /v1/events` transaction when the additive `templateId?` is supplied.
const customization = createCustomizationRepository(appDb, { clock });
// P6-02: the events core repository (events, venues, event_types, event_slug_history) on the
// same `app_api` pool; migration 006 grants its verbs under RLS.
const events = createEventRepository(appDb, {
  clock,
  bindInvitation: (tx, input) => customization.bindInvitationForEvent(tx, input),
});
// P6-01: the users module's own-profile repository (`GET`/`PATCH /v1/me`) on the same pool.
const users = createUserProfileRepository(appDb, { clock });
// P6-05: the guests module (manual CRUD, E.164 phone, dedupe, soft delete, ceremony ticks) on
// the same `app_api` pool; migration 008 grants its verbs under RLS.
const guests = createGuestsRepository(appDb, { clock });

// P6-06: the invitations module's personal links, public link and resolver on the same
// `app_api` pool (migration 009: RLS on guest_links/link_events/guest_link_stats, grants,
// the partial unique one-ACTIVE-GUEST-link index and the resolve_guest_link() definer). The
// bulk path (>500 guests) enqueues `links.generate-bulk` on the `links` queue — its own
// ioredis client because BullMQ needs `maxRetriesPerRequest: null`. The internal service
// routes answer 503 until INTERNAL_SERVICE_TOKEN is configured (G1 seam; fail closed).
const linksQueueRedis = new Redis(env.VALKEY_URL, {
  maxRetriesPerRequest: null,
  connectTimeout: 2_000,
});
linksQueueRedis.on('error', (error: Error) => {
  logger.error('dependency.error', { dependency: 'links_queue', cause: error.message });
});
const linksQueue = new Queue('links', { connection: linksQueueRedis, prefix: 'bull' });
const linkBulkQueue: LinkBulkQueue = {
  async enqueueGenerateBulk(input) {
    // Envelope contract from @inv/contracts (`jobEnvelopeSchema`): IDs only, no secrets.
    const envelope = jobEnvelopeSchema.parse({
      jobVersion: 1,
      tenantId: input.tenantId,
      causationId: input.requestId,
      idempotencyKey: `links:${input.eventId}:${input.idempotencyKey}`,
      data: {
        eventId: input.eventId,
        guestIds: input.guestIds === 'all' ? 'all' : [...input.guestIds],
        requestId: input.requestId,
      },
    });
    // BullMQ 6 forbids `:` in custom job ids; the Idempotency-Key charset is [A-Za-z0-9_-],
    // so the deterministic id is `${job}.${Idempotency-Key}` (a duplicate add is a no-op).
    const job = await linksQueue.add('links.generate-bulk', envelope, {
      attempts: 5,
      backoff: { type: 'exponential', delay: 2_000 },
      jobId: `links.generate-bulk.${input.idempotencyKey}`,
    });
    return { jobId: String(job.id) };
  },
};
const links = createLinksRepository(appDb, {
  clock,
  secretBox: tokenSecretBox,
  inviteBaseUrl: env.INVITE_BASE_URL ?? 'https://invite.invitationhub.store',
  bulkQueue: linkBulkQueue,
  logger,
});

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
  // pool as auth (RLS tenant context set per transaction in `auth/principal.ts`). P6-01
  // adds the tenants module's provisioner: the first authenticated request of a host who
  // has no personal workspace yet provisions it, idempotently.
  resolvePrincipal: createUserPrincipalResolver(authPool, { provisionHost: hostProvisioner }),
  // P6-02: the events core repository owns `GET /v1/events/{eventId}` and the rest of
  // catalogue §5; `events` was granted SELECT/INSERT/UPDATE to `app_api` by migration 006.
  events,
  ceremonies,
  users,
  customization,
  guests,
  links,
  internalServiceToken: env.INTERNAL_SERVICE_TOKEN ?? null,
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
    await linksQueue.close();
    linksQueueRedis.disconnect();
  } catch (error) {
    logger.error('api.shutdown_failed', {
      dependency: 'links_queue',
      cause: error instanceof Error ? error.message : String(error),
    });
  }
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
