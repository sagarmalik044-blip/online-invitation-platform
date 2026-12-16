import { z } from 'zod';

// Environment wiring only; business configuration is versioned data, never env
// (DEVELOPMENT_STANDARDS §7). Parse once at process start — invalid config must
// stop the process (fail closed).
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  GIT_COMMIT: z.string().min(1).default('unknown'),

  // --- P5-06 (API skeleton). Infrastructure only: no business setting lives in env
  // (ENVIRONMENTS §4; owner rule R-1). Each one is optional in the schema because the
  // unit tests import the app without a database; `apps/api/src/serve.ts` refuses to
  // start when one the process needs is missing (fail closed at boot, not at import).
  /** PostgreSQL connection string. The API never reads it from a committed file. */
  DATABASE_URL: z.string().min(1).optional(),
  /** Valkey/Redis-compatible URL (sessions, rate limits, BullMQ queues). */
  VALKEY_URL: z.string().min(1).optional(),
  /**
   * Analytics PostgreSQL instance (ADR-012 Amendment 1: a separate database). The worker
   * gives this pool only to jobs on `analyticsQueues`; product jobs never receive it.
   */
  ANALYTICS_DATABASE_URL: z.string().min(1).optional(),
  /** Cloudflare Turnstile site key (public by nature). Test keys are local/staging only. */
  TURNSTILE_SITE_KEY: z.string().min(1).optional(),
  /** Per-dependency timeout for /health/ready probes, milliseconds. */
  READY_TIMEOUT_MS: z.coerce.number().int().min(50).max(60_000).default(2_000),

  // --- P5-08a (Better Auth wiring). Infrastructure only, like the keys above; each is
  // optional here because unit tests import the app without auth, and `serve.ts` refuses
  // to boot when one the process needs is missing (fail closed at boot, not at import).
  /** Better Auth signing/encryption secret. 32+ characters; never a committed value. */
  AUTH_SECRET: z.string().min(32).optional(),
  /** Public origin the auth endpoints answer on; omitted, Better Auth infers it. */
  AUTH_BASE_URL: z.string().url().optional(),
  /** Comma-separated Origin allow-list for unsafe auth requests (Bible §13). */
  AUTH_TRUSTED_ORIGINS: z.string().optional(),
  /** Home tenant of a self-service sign-up (the seeded PLATFORM tenant). */
  AUTH_DEFAULT_TENANT_ID: z.string().uuid().optional(),

  // --- P5-07 (worker skeleton). Infrastructure only: the worker exposes its Prometheus
  // metrics on the loopback interface; everything business-shaped is data in
  // apps/worker/config/worker.json (QUEUES_AND_JOBS; owner rule R-1).
  /** Loopback port of the worker's `/metrics` endpoint (Prometheus scrape target). */
  WORKER_METRICS_PORT: z.coerce.number().int().min(1).max(65_535).default(9_464),

  // --- P6-06 (personal links). Infrastructure only, like the keys above; each is optional
  // here because unit tests and the OpenAPI emitter import the app without a database or a
  // key ring, and `apps/api/src/serve.ts` refuses to boot when one the process needs is
  // missing (fail closed at boot, not at import).
  /**
   * Token-encryption key ring for guest-link ciphertexts (ADR-002 §1; RUNBOOKS RB-06 names
   * `TOKEN_KEY_<kid>` entries in the secret manager — the deployment composes them into this
   * one JSON value): `{"<kid>": "<base64 of 32 random bytes>"}`. Decrypt-only keys stay in the
   * ring until the `tokens.reencrypt` job reports zero rows on their `kid` (RB-06 step 4).
   * G10: the final secret-manager key naming is an ih-architect ruling; this env pair is the
   * process-side contract until then.
   */
  TOKEN_ENCRYPTION_KEYS: z.string().min(1).optional(),
  /** The key id used to encrypt new link ciphertexts; must exist in TOKEN_ENCRYPTION_KEYS. */
  TOKEN_ENCRYPTION_ACTIVE_KID: z.string().min(1).optional(),
  /**
   * Interim service credential for the internal service routes (`/v1/internal/*`, P6-06): the
   * signed service JWT of API_CONVENTIONS §2 is not built yet (PHASE6-PLAN §6 G1), so until
   * that ruling lands a caller presents `Authorization: Bearer <value>` and the API compares
   * it in constant time. Unset → the internal routes answer 503 DEPENDENCY_UNAVAILABLE.
   */
  INTERNAL_SERVICE_TOKEN: z.string().min(16).optional(),
  /**
   * Public origin of the guest invitation site — the base of every guest link URL
   * `https://invite.invitationhub.store/{event-slug}/{token}` (ADR-002 Amendment 4) and of
   * the public link `/e/{token}` (FRONTEND_ARCHITECTURE §2.3). Per-environment infrastructure
   * (ENVIRONMENTS §1), so it is env config and not business data (R-1). `serve.ts` falls back
   * to the ADR-002 Amendment 4 host when unset.
   */
  INVITE_BASE_URL: z.url().optional(),
});

export type Env = z.infer<typeof envSchema>;

// The declared environment keys, as data: `pnpm config:check` compares every keyed
// `process.env` read in apps/ and packages/ against this list, and checks the config
// registry (flags + login-method settings) and its seed defaults (P5-10).
export const ENV_KEYS = Object.freeze(Object.keys(envSchema.shape) as (keyof Env)[]);

export function parseEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment: ${result.error.message}`);
  }
  return result.data;
}
