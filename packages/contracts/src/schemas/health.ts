import { z } from '../openapi.ts';

/**
 * Health contracts (ENVIRONMENTS §4; ENDPOINT_CATALOGUE_R1 §14).
 *
 * Liveness is process-only and reports `{status}` and nothing else — it must answer with the
 * database down, so it touches no dependency. Readiness is the deploy/load-balancer signal:
 * it checks PostgreSQL, Valkey and the queue, calls nothing external, and fails closed.
 */

/** `GET /healthz` — the M0 scaffold probe, kept additive: it also reports the commit. */
export const healthResponseSchema = z
  .strictObject({
    status: z.literal('ok'),
    commit: z.string().min(1),
  })
  .openapi('HealthzResponse');

export type HealthResponse = z.infer<typeof healthResponseSchema>;

/** `GET /health` — liveness: process only, no integration detail (catalogue §14). */
export const livenessResponseSchema = z
  .strictObject({
    status: z.literal('ok'),
  })
  .openapi('HealthResponse');

export type LivenessResponse = z.infer<typeof livenessResponseSchema>;

/** The three dependencies readiness is allowed to touch. Nothing external is on this list. */
export const readyCheckNameSchema = z
  .enum(['database', 'cache', 'queue'])
  .openapi('ReadyCheckName');

export type ReadyCheckName = z.infer<typeof readyCheckNameSchema>;

export const readyCheckSchema = z
  .strictObject({
    name: readyCheckNameSchema,
    status: z.enum(['up', 'down']),
  })
  .openapi('ReadyCheck');

export type ReadyCheck = z.infer<typeof readyCheckSchema>;

/** `GET /health/ready` → 200. A failing check answers 503 with the error envelope instead. */
export const readyResponseSchema = z
  .strictObject({
    status: z.literal('ok'),
    checks: z.array(readyCheckSchema),
  })
  .openapi('ReadyResponse');

export type ReadyResponse = z.infer<typeof readyResponseSchema>;
