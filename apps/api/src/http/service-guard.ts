import {
  AppError,
  can,
  idOf,
  secureEquals,
  type Actor,
  type Clock,
  type RequestContext,
  type ResourceRef,
} from '@inv/core';
import type { MiddlewareHandler } from 'hono';
import type { Logger } from './logger.ts';
import type { ApiEnv } from './types.ts';

/**
 * The service-realm enforcement point (P6-06; ENDPOINT_CATALOGUE_R1 §10 line 171; API_CONVENTIONS
 * §2 "service").
 *
 * **Honest G1 seam.** API_CONVENTIONS §2 defines the service realm as a signed service JWT
 * (EdDSA, 60 s, `aud=api`, `realm` claim), issued by the auth module's `issueServiceToken`
 * (internal) and verified on every BFF → API call. None of that exists yet (PHASE6-PLAN §6
 * G1 — the ruling is owed before P6-07/P6-08/P6-25), and the kernel has no `service` actor
 * kind either (`ActorKind`: USER, STAFF, GUEST_TOKEN, INFLUENCER, SYSTEM). Until the ruling
 * lands, this guard is the one place the internal service routes are gated:
 *
 * 1. the caller presents `Authorization: Bearer <INTERNAL_SERVICE_TOKEN>`; the value is
 *    compared with `secureEquals` (timing-safe) — a missing or wrong credential is
 *    `401 UNAUTHENTICATED`; no service credential configured is `503 DEPENDENCY_UNAVAILABLE`
 *    (fail closed, like a missing auth handler);
 * 2. the service caller is the kernel's `system` actor (`{type:'system', job:'service:…'}`),
 *    the only non-interactive actor the context type has;
 * 3. the decision is still made by the one matrix function `can(actor, action, resource, ctx)`
 *    — `link.resolve` allows only the `system` role — never by this file.
 *
 * When the service JWT is built, the credential check in step 1 is replaced by its verifier
 * and steps 2–3 stay: the action and its matrix row do not change.
 */

export interface ServiceGuardDeps {
  readonly clock: Clock;
  readonly logger: Logger;
  /** The interim service credential; null → the route answers 503 (fail closed). */
  readonly serviceToken: string | null;
}

export interface ServiceGuardRoute {
  readonly action: 'link.resolve';
  /** The system job name recorded on the actor (`system:<job>` in `app.actor_id`). */
  readonly job?: string;
}

const PRE_TENANT_RESOURCE = idOf<'TenantId'>('00000000-0000-0000-0000-000000000000');

function bearerToken(header: string | undefined): string {
  if (header === undefined) return '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() ?? '';
}

export function createServiceGuard(
  deps: ServiceGuardDeps,
  route: ServiceGuardRoute,
): MiddlewareHandler<ApiEnv> {
  const job = route.job ?? `service:${route.action}`;
  return async (c, next) => {
    const requestId = c.get('requestId') ?? '';

    if (deps.serviceToken === null) {
      throw new AppError('DEPENDENCY_UNAVAILABLE', {
        message: 'The service realm is not configured.',
      });
    }

    const presented = bearerToken(c.req.header('authorization'));
    if (presented.length === 0 || !secureEquals(presented, deps.serviceToken)) {
      deps.logger.warn('policy.denied', {
        requestId,
        action: route.action,
        actorType: 'system',
        reason: 'service_credential_missing_or_invalid',
      });
      throw new AppError('UNAUTHENTICATED');
    }

    const actor: Actor = { type: 'system', job };
    // The resolver is pre-tenant by design (the token is the only input), so the resource
    // carries no tenant; `own` for a system actor is never true anyway (ownershipOf → other_tenant).
    const resource: ResourceRef = { type: 'link_resolve', tenantId: PRE_TENANT_RESOURCE };
    const ctx: RequestContext = {
      requestId,
      traceId: '',
      realm: 'system',
      actor,
      tenantId: null,
      locale: 'en-IN',
      clock: deps.clock,
    };

    const decision = can(actor, route.action, resource, ctx);
    if (!decision.allow) {
      deps.logger.warn('policy.denied', {
        requestId,
        action: route.action,
        actorType: actor.type,
        reason: decision.reason,
      });
      throw new AppError(decision.code);
    }

    c.set('policyActor', actor);
    c.set('policyResource', resource);
    await next();
  };
}
