import {
  AppError,
  actorIdOf,
  actorRealm,
  actorTenantId,
  can,
  idOf,
  type Actor,
  type Clock,
  type PolicyAction,
  type RequestContext,
  type ResourceRef,
} from '@inv/core';
import type { Context, MiddlewareHandler } from 'hono';
import type { AuthHandler, AuthSessionSnapshot } from '../auth/server.ts';
import type { Logger } from './logger.ts';
import { resolveBrowserRealm, type BrowserRealm } from './realm.ts';
import type { ApiEnv } from './types.ts';

/**
 * The one enforcement point for authorization (P5-09; KERNEL.md §9; SC-20).
 *
 * No route re-implements a permission check. A route declares the action it performs (and, for
 * resource actions, an ownership lookup that loads the `ResourceRef`); this middleware:
 *
 * 1. resolves the browser realm from the Host header (ADR-001 Amendment 1; ADR-014 §2);
 * 2. reads the session and resolves the policy `Actor` through the injected principal resolver
 *    (`tenant`, roles, staff MFA state — a fresh sign-up is a customer `user` actor in its home
 *    tenant with no workspace roles yet);
 * 3. refuses an actor whose realm is not the realm of the request (`FORBIDDEN` — a customer
 *    session presented on the staff host is the wrong realm, ADR-014 §1–2);
 * 4. loads the resource (ownership lookup) or the caller's own session resource; a missing
 *    resource is `404 NOT_FOUND` (uniform: it does not confirm existence);
 * 5. calls `can(actor, action, resource, ctx)` from `@inv/core` — the only decision function;
 * 6. throws the registry's error code: `UNAUTHENTICATED` (401) when there is no session,
 *    `FORBIDDEN` (403) on a denied cell, `STEP_UP_REQUIRED` (401) / `MFA_REQUIRED` (401) from
 *    `can`, `ACCESS_REASON_REQUIRED` (403) when the rule needs `X-Access-Reason` (KERNEL.md §9)
 *    and the header is missing/blank, `DEPENDENCY_UNAVAILABLE` (503) when the app has no auth
 *    handler at all;
 * 7. logs every refusal as `policy.denied` with the action, actor type and machine reason (no
 *    PII, no token), then on allow stores the actor/resource/session on the Hono context for
 *    the handler.
 *
 * The middleware itself makes no policy decision: it reads the context and enforces what
 * `PolicyMatrix` (`packages/core/src/kernel/security/policy.ts`) declares.
 */

export interface PrincipalResolutionInput {
  readonly session: AuthSessionSnapshot;
  readonly realm: BrowserRealm;
  readonly headers: Headers;
}

/** Resolves the policy actor behind an authenticated session. `null` means unresolved. */
export type PrincipalResolver = (input: PrincipalResolutionInput) => Promise<Actor | null>;

/**
 * Default resolver: a customer `user` actor in the session's home tenant with no workspace
 * roles. `serve.ts` passes the DB-backed resolver that adds the user's memberships
 * (`auth/principal.ts`); unit tests may inject any actor to exercise a role/realm.
 */
export function createDefaultPrincipalResolver(): PrincipalResolver {
  return async ({ session }) => ({
    type: 'user',
    userId: idOf<'UserId'>(session.user.id),
    tenantId: idOf<'TenantId'>(session.user.tenantId),
    workspaceRoles: {},
  });
}

export interface PolicyGuardDeps {
  readonly clock: Clock;
  readonly logger: Logger;
  readonly auth: AuthHandler | null;
  readonly resolvePrincipal: PrincipalResolver;
}

export interface PolicyGuardRoute {
  readonly action: PolicyAction;
  /**
   * Ownership lookup for a resource action: the already-loaded resource, or `null` when it does
   * not exist. Omitted for a self-only action — the caller's own session is the resource.
   */
  readonly resource?: (input: {
    readonly c: Context<ApiEnv>;
    readonly actor: Actor;
    readonly session: AuthSessionSnapshot;
  }) => Promise<ResourceRef | null> | ResourceRef | null;
}

export type PolicyGuard = (route: PolicyGuardRoute) => MiddlewareHandler<ApiEnv>;

export function createPolicyGuard(deps: PolicyGuardDeps): PolicyGuard {
  return (route) => async (c, next) => {
    const requestId = c.get('requestId') ?? '';

    if (deps.auth === null) {
      // No auth handler is mounted: the app cannot authenticate anyone at all. A deployment
      // fault, not a missing login (keeps the P5-06 `503 DEPENDENCY_UNAVAILABLE` behaviour).
      throw new AppError('DEPENDENCY_UNAVAILABLE');
    }

    const requestRealm = resolveBrowserRealm(c.req.header('host'));
    const session = await deps.auth.getSession(c.req.raw.headers);
    const actor =
      session === null
        ? null
        : await deps.resolvePrincipal({
            session,
            realm: requestRealm,
            headers: c.req.raw.headers,
          });

    if (session === null || actor === null) {
      deps.logger.warn('policy.denied', {
        requestId,
        action: route.action,
        reason: 'unauthenticated',
      });
      throw new AppError('UNAUTHENTICATED');
    }

    if (actorRealm(actor) !== requestRealm) {
      deps.logger.warn('policy.denied', {
        requestId,
        action: route.action,
        actorType: actor.type,
        reason: 'wrong_realm',
      });
      throw new AppError('FORBIDDEN');
    }

    let resource: ResourceRef;
    if (route.resource === undefined) {
      const homeTenant = actorTenantId(actor);
      resource = {
        type: 'session',
        id: session.session.id,
        tenantId: homeTenant ?? idOf<'TenantId'>(''),
        ownerId: actorIdOf(actor),
      };
    } else {
      const loaded = await route.resource({ c, actor, session });
      if (loaded === null) {
        throw new AppError('NOT_FOUND');
      }
      resource = loaded;
    }

    const ctx: RequestContext = {
      requestId,
      traceId: '',
      realm: requestRealm,
      actor,
      tenantId: actorTenantId(actor),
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

    if (decision.audit?.reasonRequired === true) {
      const reason = (c.req.header('X-Access-Reason') ?? '').trim();
      if (reason.length === 0) {
        deps.logger.warn('policy.denied', {
          requestId,
          action: route.action,
          actorType: actor.type,
          reason: 'access_reason_missing',
        });
        throw new AppError('ACCESS_REASON_REQUIRED');
      }
    }

    c.set('policyActor', actor);
    c.set('policyResource', resource);
    c.set('policySession', session);
    await next();
  };
}
