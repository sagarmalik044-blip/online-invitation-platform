import type { PolicyAction } from '@inv/core';

/**
 * The route → policy manifest (P5-09).
 *
 * "Every action an endpoint can perform must map to a row; a route without a policy is a bug."
 * This file is the list of every route the API mounts and the policy that governs it: either
 * `public` (no actor exists) or a `PolicyAction` from the one matrix file
 * (`packages/core/src/kernel/security/policy.ts`). `route-policies.test.ts` compares it against
 * the app's OpenAPI operations: a new route without an entry fails the test, and an entry that
 * names an action the matrix does not declare fails too.
 *
 * Better Auth's `/v1/auth/*` wildcard is not an OpenAPI operation: its credential flows
 * (sign-up, sign-in, magic-link, password reset, social callback) are pre-authentication and
 * guarded by the library's Origin check, the JSON-only body rule and the rate limits, while
 * its authenticated handlers (`sign-out`, `get-session`) are guarded by the library's own
 * session check. The two contract routes `/v1/auth/methods` (public) and `/v1/auth/session`
 * (policy guard, self-only) are registered before the wildcard and win over it.
 */
export interface RoutePolicyEntry {
  readonly method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  readonly path: string;
  readonly policy: 'public' | PolicyAction;
  readonly note: string;
}

export const ROUTE_POLICIES: readonly RoutePolicyEntry[] = [
  {
    method: 'GET',
    path: '/health',
    policy: 'public',
    note: 'Liveness — process only, no actor (ENDPOINT_CATALOGUE_R1 §14)',
  },
  {
    method: 'GET',
    path: '/health/ready',
    policy: 'public',
    note: 'Readiness — dependency probes, no actor (ENDPOINT_CATALOGUE_R1 §14); the Svc gate is P5-08 follow-up',
  },
  {
    method: 'GET',
    path: '/healthz',
    policy: 'public',
    note: 'M0 probe, deliberately outside the contract document',
  },
  {
    method: 'GET',
    path: '/v1/auth/methods',
    policy: 'public',
    note: 'Login methods per realm (L-15, R-1); no actor required',
  },
  {
    method: 'GET',
    path: '/v1/auth/session',
    policy: 'auth.session.read',
    note: 'Policy guard — self only, own session resource',
  },
  {
    method: 'GET',
    path: '/v1/events/{eventId}',
    policy: 'event:read',
    note: 'P5-09 protected example — workspace owner on their own event; wrong realm/tenant/event 403 FORBIDDEN',
  },
  {
    method: 'POST',
    path: '/v1/events/{eventId}/ceremonies',
    policy: 'event:ceremony.create',
    note: 'P5-17 Hello module — workspace owner on their own event; parent event is the resource; Idempotency-Key required',
  },
  {
    method: 'PATCH',
    path: '/v1/events/{eventId}/ceremonies/{ceremonyId}',
    policy: 'event:ceremony.update',
    note: 'P5-17 Hello module — workspace owner on their own event; If-Match (ETag) required',
  },
  {
    method: 'DELETE',
    path: '/v1/events/{eventId}/ceremonies/{ceremonyId}',
    policy: 'event:ceremony.delete',
    note: 'P5-17 Hello module — workspace owner on their own event; soft delete and guest ticks removed',
  },
];

/**
 * Declared actions that exist in the matrix as required stubs before their route lands. The
 * readiness row P5-09 requires `events.suspend` to be declared and proven denied to every
 * system/job actor (L-18) even though the staff admin route arrives with the events module.
 */
export const STUB_ACTIONS: readonly PolicyAction[] = ['events.suspend'];

/** Non-contract routes handled by the auth library (see the file comment). */
export const LIBRARY_ROUTE_PATTERNS: readonly {
  readonly pattern: string;
  readonly note: string;
}[] = [
  {
    pattern: '/v1/auth/*',
    note: 'Better Auth pre-auth credential flows (library Origin check + JSON-only + rate limits) and the library-managed session handlers; the static contract routes above win over the wildcard',
  },
];
