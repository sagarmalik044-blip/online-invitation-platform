import { describe, expect, it } from 'vitest';
import { ENV_KEYS, envSchema, parseEnv } from './index.ts';

describe('parseEnv', () => {
  it('applies safe defaults', () => {
    expect(parseEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      GIT_COMMIT: 'unknown',
      // P5-06: optional infrastructure keys stay absent until a deployment sets them, so a
      // unit test can import the app without a database; the readiness timeout has a default.
      DATABASE_URL: undefined,
      VALKEY_URL: undefined,
      ANALYTICS_DATABASE_URL: undefined,
      TURNSTILE_SITE_KEY: undefined,
      READY_TIMEOUT_MS: 2000,
      // P5-07: the worker's loopback Prometheus endpoint has a default.
      WORKER_METRICS_PORT: 9464,
      // P5-08a: auth wiring keys stay absent until a deployment sets them.
      AUTH_SECRET: undefined,
      AUTH_BASE_URL: undefined,
      AUTH_TRUSTED_ORIGINS: undefined,
      AUTH_DEFAULT_TENANT_ID: undefined,
    });
  });

  it('rejects an invalid port and an invalid readiness timeout', () => {
    expect(() => parseEnv({ PORT: '70000' })).toThrow(/Invalid environment/);
    expect(() => parseEnv({ READY_TIMEOUT_MS: '5' })).toThrow(/Invalid environment/);
  });

  it('keeps ENV_KEYS and the schema shape identical', () => {
    expect([...ENV_KEYS].sort()).toEqual(Object.keys(envSchema.shape).sort());
  });
});
