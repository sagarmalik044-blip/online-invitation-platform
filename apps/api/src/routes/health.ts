import type { HealthResponse } from '@inv/contracts';
import { errorEnvelopeSchema, livenessResponseSchema, readyResponseSchema } from '@inv/contracts';
import { AppError } from '@inv/core';
import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import type { ApiEnv } from '../http/types.ts';
import type { ReadinessProbes } from '../runtime/readiness.ts';
import { runReadiness } from '../runtime/readiness.ts';

/**
 * Health routes (ENVIRONMENTS §4; ENDPOINT_CATALOGUE_R1 §14).
 *
 * `/health` is liveness: it answers from the process alone and must keep answering with the
 * database stopped, so it has no dependencies at all.
 *
 * `/health/ready` is the deploy signal: DB, Valkey and queue, nothing external, and it fails
 * closed — a missing probe is `down`, not `ready`.
 *
 * Realm: `ENDPOINT_CATALOGUE_R1` §14 marks readiness `Svc`, while `ENVIRONMENTS` §4 says both
 * endpoints are public and that deploys and the load balancer use them. Until the service-token
 * middleware exists (P5-08 auth) both answer publicly and reveal check names only — no
 * integration mode, host, version or latency ever leaves the process.
 */

export interface HealthRouteDeps {
  readonly probes: ReadinessProbes;
  readonly readyTimeoutMs: number;
  readonly commit: string;
}

export const livenessRoute = createRoute({
  method: 'get',
  path: '/health',
  operationId: 'system.getHealth',
  tags: ['system'],
  summary: 'Liveness: process only, no dependency is touched',
  'x-realm': 'public',
  'x-rate-class': 'none',
  'x-idempotent': true,
  'x-fr': [],
  responses: {
    200: {
      description: 'The process is alive',
      content: { 'application/json': { schema: livenessResponseSchema } },
    },
  },
});

export const readinessRoute = createRoute({
  method: 'get',
  path: '/health/ready',
  operationId: 'system.getReadiness',
  tags: ['system'],
  summary: 'Readiness: PostgreSQL, Valkey and the queue; nothing external',
  'x-realm': 'public',
  'x-rate-class': 'none',
  'x-idempotent': true,
  'x-fr': [],
  responses: {
    200: {
      description: 'Every dependency is up',
      content: { 'application/json': { schema: readyResponseSchema } },
    },
    503: {
      description: 'At least one dependency is down (DEPENDENCY_UNAVAILABLE)',
      content: { 'application/json': { schema: errorEnvelopeSchema } },
    },
  },
});

export function registerHealthRoutes(app: OpenAPIHono<ApiEnv>, deps: HealthRouteDeps): void {
  app.openapi(livenessRoute, (c) => c.json({ status: 'ok' as const }, 200));

  app.openapi(readinessRoute, async (c) => {
    const { ready, checks } = await runReadiness(deps.probes, deps.readyTimeoutMs);
    if (!ready) {
      throw new AppError('DEPENDENCY_UNAVAILABLE', {
        message: 'The service is not ready.',
        details: { checks },
      });
    }
    return c.json({ status: 'ok' as const, checks: [...checks] }, 200);
  });

  // M0's probe, kept additive (the scaffold's own test asserts this body). Deliberately a
  // plain route: it is not part of the v1 contract document.
  app.get('/healthz', (c) => {
    const body: HealthResponse = { status: 'ok', commit: deps.commit };
    return c.json(body);
  });
}
