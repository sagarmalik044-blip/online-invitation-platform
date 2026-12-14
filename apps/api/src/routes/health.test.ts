import { errorEnvelopeSchema, readyResponseSchema } from '@inv/contracts';
import { FixedClock } from '@inv/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import { createNullLogger } from '../http/logger.ts';
import type { ReadinessProbes } from '../runtime/readiness.ts';

const clock = new FixedClock(new Date('2026-12-09T00:00:00Z'));
const up = async () => undefined;

function appWith(probes: ReadinessProbes, readyTimeoutMs = 500) {
  return createApp({ clock, logger: createNullLogger(), probes, readyTimeoutMs });
}

describe('GET /health — liveness (ENVIRONMENTS §4)', () => {
  it('answers from the process alone: every dependency down, still 200', async () => {
    const app = appWith({});
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('answers with probes that all throw (the database-stopped case)', async () => {
    const app = appWith({
      database: async () => {
        throw new Error('connection refused');
      },
      cache: async () => {
        throw new Error('connection refused');
      },
      queue: async () => {
        throw new Error('connection refused');
      },
    });
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('keeps saying ok with a dependency that never answers', async () => {
    const app = appWith({ database: () => new Promise<void>(() => undefined) }, 50);
    const res = await app.request('/health');
    expect(res.status).toBe(200);
  });
});

describe('GET /health/ready — readiness fails closed (ENVIRONMENTS §4)', () => {
  it('200 with all three dependencies up', async () => {
    const app = appWith({ database: up, cache: up, queue: up });
    const res = await app.request('/health/ready');
    expect(res.status).toBe(200);

    const body = readyResponseSchema.parse(await res.json());
    expect(body.status).toBe('ok');
    expect(body.checks).toEqual([
      { name: 'database', status: 'up' },
      { name: 'cache', status: 'up' },
      { name: 'queue', status: 'up' },
    ]);
  });

  it('503 with the error envelope when the database is down', async () => {
    const app = appWith({
      database: async () => {
        throw new Error('ECONNREFUSED 127.0.0.1:5432');
      },
      cache: up,
      queue: up,
    });
    const res = await app.request('/health/ready');

    expect(res.status).toBe(503);
    const text = await res.clone().text();
    const body = errorEnvelopeSchema.parse(JSON.parse(text) as unknown);
    expect(body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(text).not.toContain('ECONNREFUSED');
    expect(body.error.details).toEqual({
      checks: [
        { name: 'database', status: 'down' },
        { name: 'cache', status: 'up' },
        { name: 'queue', status: 'up' },
      ],
    });
  });

  it('503 when a configured dependency is missing — an absent probe is not ready', async () => {
    const app = appWith({ database: up, cache: up });
    const res = await app.request('/health/ready');
    expect(res.status).toBe(503);
  });

  it('503 when a probe exceeds the timeout', async () => {
    const app = appWith(
      { database: up, cache: () => new Promise<void>(() => undefined), queue: up },
      40,
    );
    const res = await app.request('/health/ready');
    expect(res.status).toBe(503);
  });
});
