import { errorEnvelopeSchema, eventReadExampleResponseSchema, z } from '@inv/contracts';
import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import type { ApiEnv } from '../http/types.ts';

/**
 * `GET /v1/events/{eventId}` — the **P5-09 protected example** (ENDPOINT_CATALOGUE_R1 §5,
 * EVT-01).
 *
 * It exists so the policy layer has one resource endpoint it can refuse for the wrong realm,
 * the wrong tenant and another event, through the single guard (`event:read`). The guard runs
 * as middleware, declared in `app.ts`; this handler does no permission check of its own — by
 * the time it runs, `can(actor, 'event:read', resource, ctx)` has allowed the call.
 *
 * Honest scope: the events module replaces this handler and wires a real ownership lookup (the
 * `events` table grant arrives with that module — ADR-021 point 3). Until then `serve.ts`
 * passes no lookup, so every event resolves to `404 NOT_FOUND`; the 200 shape carries only the
 * authorised event id, and the events module extends it additively.
 */
export const eventReadExampleRoute = createRoute({
  method: 'get',
  path: '/events/{eventId}',
  operationId: 'events.getEvent',
  tags: ['events'],
  summary: 'Read an event (P5-09 protected example: policy guard `event:read`)',
  description:
    'ENDPOINT_CATALOGUE_R1 §5 EVT-01. Protected example for the P5-09 policy engine: the ' +
    'workspace owner may read their own event; another tenant, another event, another role ' +
    'or the wrong realm is refused 403 FORBIDDEN. Until the events module supplies the event ' +
    'store, an authenticated caller gets 404 NOT_FOUND for every event.',
  'x-realm': 'customer',
  'x-rate-class': 'user-write',
  'x-idempotent': false,
  'x-fr': ['EVT-01'],
  request: {
    params: z.strictObject({ eventId: z.string().min(1) }),
  },
  responses: {
    200: {
      description: 'The event the caller owns',
      content: { 'application/json': { schema: eventReadExampleResponseSchema } },
    },
    400: {
      description: 'VALIDATION_FAILED — the event id is missing or malformed',
      content: { 'application/json': { schema: errorEnvelopeSchema } },
    },
    401: {
      description: 'UNAUTHENTICATED — no session behind the cookie',
      content: { 'application/json': { schema: errorEnvelopeSchema } },
    },
    403: {
      description:
        'FORBIDDEN — wrong realm, wrong tenant, another event, or the role is not allowed',
      content: { 'application/json': { schema: errorEnvelopeSchema } },
    },
    404: {
      description: 'NOT_FOUND — the event does not exist (uniform: no existence oracle)',
      content: { 'application/json': { schema: errorEnvelopeSchema } },
    },
    500: {
      description: 'INTERNAL — an unexpected failure; no internal detail is returned',
      content: { 'application/json': { schema: errorEnvelopeSchema } },
    },
    503: {
      description: 'DEPENDENCY_UNAVAILABLE — no auth handler or a dependency is unreachable',
      content: { 'application/json': { schema: errorEnvelopeSchema } },
    },
  },
});

export function registerEventReadExampleRoutes(app: OpenAPIHono<ApiEnv>): void {
  app.openapi(eventReadExampleRoute, (c) => {
    const resource = c.get('policyResource');
    const eventId = resource?.id ?? c.req.param('eventId');
    return c.json({ eventId }, 200);
  });
}
