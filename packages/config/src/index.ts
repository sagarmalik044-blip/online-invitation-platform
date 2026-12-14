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
