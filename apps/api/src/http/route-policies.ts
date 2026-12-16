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
    path: '/v1/me',
    policy: 'user:read',
    note: 'P6-01 — self only: the caller’s own profile; unknown fields rejected (ENDPOINT_CATALOGUE_R1 §2)',
  },
  {
    method: 'PATCH',
    path: '/v1/me',
    policy: 'user:update',
    note: 'P6-01 — self only: edit own name/phone/locale; naturally idempotent (ENDPOINT_CATALOGUE_R1 §2)',
  },
  {
    method: 'POST',
    path: '/v1/events',
    policy: 'event:create',
    note: 'P6-02 — workspace owner on their own personal workspace; Idempotency-Key required (ENDPOINT_CATALOGUE_R1 §5)',
  },
  {
    method: 'GET',
    path: '/v1/events',
    policy: 'event:read',
    note: 'P6-02 — workspace owner lists their own workspaces’ events; cursor + filter[status] (ENDPOINT_CATALOGUE_R1 §5)',
  },
  {
    method: 'GET',
    path: '/v1/events/{eventId}',
    policy: 'event:read',
    note: 'P6-02 — workspace owner on their own event: event + readiness checklist; wrong realm/tenant/event 403 FORBIDDEN, other tenant 404',
  },
  {
    method: 'PATCH',
    path: '/v1/events/{eventId}',
    policy: 'event:update',
    note: 'P6-02 — workspace owner on their own event; If-Match (lock_version ETag) required',
  },
  {
    method: 'POST',
    path: '/v1/events/{eventId}/archive',
    policy: 'event:archive',
    note: 'P6-02 — workspace owner on their own event; DRAFT/PUBLISHED/ENDED → ARCHIVED, naturally idempotent',
  },
  {
    method: 'GET',
    path: '/v1/events/{eventId}/link-lifetime',
    policy: 'event:read',
    note: 'P6-02 — workspace owner on their own event; linksEndAt computed live from the admin setting (L-1)',
  },
  {
    method: 'GET',
    path: '/v1/events/{eventId}/calendar.ics',
    policy: 'event:read',
    note: 'P6-02 — workspace owner on their own event; RFC 5545 calendar, one VEVENT per function (FR-EVT-06)',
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
  {
    method: 'GET',
    path: '/v1/events/{eventId}/invitation/draft',
    policy: 'invitation:read',
    note: 'P6-04 — workspace owner on their own event; draft working copy + ETag (ENDPOINT_CATALOGUE_R1 §6)',
  },
  {
    method: 'PUT',
    path: '/v1/events/{eventId}/invitation/draft',
    policy: 'invitation:edit',
    note: 'P6-04 — workspace owner on their own event; If-Match required; autosave target validated against the template data_schema',
  },
  {
    method: 'GET',
    path: '/v1/events/{eventId}/invitation/revisions',
    policy: 'invitation:read',
    note: 'P6-04 — workspace owner on their own event; cursor list of the draft and the published versions',
  },
  {
    method: 'POST',
    path: '/v1/events/{eventId}/invitation/revisions/{revisionId}/restore',
    policy: 'invitation:edit',
    note: 'P6-04 — workspace owner on their own event; Idempotency-Key required; restore writes a new draft revision',
  },
  {
    method: 'POST',
    path: '/v1/events/{eventId}/invitation/publish',
    policy: 'invitation:publish',
    note: 'P6-04 — workspace owner on their own event; Idempotency-Key required; TEMPLATE_LICENSE entitlement checked internally (entitlement:check)',
  },
  {
    method: 'POST',
    path: '/v1/events/{eventId}/invitation/unpublish',
    policy: 'invitation:unpublish',
    note: 'P6-04 — workspace owner on their own event; naturally idempotent; links show temporarily unavailable',
  },
  {
    method: 'GET',
    path: '/v1/events/{eventId}/guests',
    policy: 'guest:read',
    note: 'P6-05 — workspace owner on their own event; cursor list with q/filters/sort; no token fields (ENDPOINT_CATALOGUE_R1 §7)',
  },
  {
    method: 'POST',
    path: '/v1/events/{eventId}/guests',
    policy: 'guest:create',
    note: 'P6-05 — workspace owner on their own event; Idempotency-Key required; E.164 phone, DUPLICATE returns the existing id',
  },
  {
    method: 'PATCH',
    path: '/v1/events/{eventId}/guests/{guestId}',
    policy: 'guest:update',
    note: 'P6-05 — workspace owner on their own event; If-Match (content-hash ETag) required',
  },
  {
    method: 'DELETE',
    path: '/v1/events/{eventId}/guests/{guestId}',
    policy: 'guest:delete',
    note: 'P6-05 — workspace owner on their own event; soft delete (deleted_at + status REMOVED), ticks removed',
  },
  {
    method: 'POST',
    path: '/v1/events/{eventId}/guests:bulk-delete',
    policy: 'guest:delete',
    note: 'P6-05 — workspace owner on their own event; bulk soft delete; Idempotency-Key required',
  },
  {
    method: 'PUT',
    path: '/v1/events/{eventId}/guests/{guestId}/ceremonies',
    policy: 'guest:ceremony.set',
    note: 'P6-05 — workspace owner on their own event; complete tick set replace (L-2), naturally idempotent',
  },
  {
    method: 'POST',
    path: '/v1/events/{eventId}/guests:set-ceremonies',
    policy: 'guest:ceremony.set',
    note: 'P6-05 — workspace owner on their own event; bulk add/remove ticks (L-2); Idempotency-Key required',
  },
  {
    method: 'POST',
    path: '/v1/events/{eventId}/links:generate',
    policy: 'link:generate',
    note: 'P6-06 — workspace owner on their own event; Idempotency-Key required; >500 guests enqueues links.generate-bulk (202)',
  },
  {
    method: 'GET',
    path: '/v1/events/{eventId}/guests/{guestId}/link',
    policy: 'link:read',
    note: 'P6-06 — workspace owner on their own event; decrypted link URL, access-logged (link_events PREVIEW_FETCHED + link.url_read)',
  },
  {
    method: 'POST',
    path: '/v1/events/{eventId}/guests/{guestId}/link/revoke',
    policy: 'link:revoke',
    note: 'P6-06 — workspace owner on their own event; naturally idempotent; old token shows the friendly page',
  },
  {
    method: 'POST',
    path: '/v1/events/{eventId}/guests/{guestId}/link/regenerate',
    policy: 'link:regenerate',
    note: 'P6-06 — workspace owner on their own event; Idempotency-Key required; old link → SUPERSEDED',
  },
  {
    method: 'GET',
    path: '/v1/events/{eventId}/public-link',
    policy: 'public_link:read',
    note: 'P6-06 — workspace owner on their own event; generic greeting link {url, enabled} (FR-INV-10)',
  },
  {
    method: 'PUT',
    path: '/v1/events/{eventId}/public-link',
    policy: 'public_link:update',
    note: 'P6-06 — workspace owner on their own event; naturally idempotent; enables/disables the PUBLIC guest_links row',
  },
  {
    method: 'GET',
    path: '/v1/internal/links/{token}/resolve',
    policy: 'link.resolve',
    note: 'P6-06 — service realm only (Svc): interim bearer credential (INTERNAL_SERVICE_TOKEN, G1 seam) → system actor → matrix link.resolve; uniform 404 for unknown tokens',
  },
];

/**
 * Declared actions that exist in the matrix as required stubs before their route lands. The
 * readiness row P5-09 requires `events.suspend` to be declared and proven denied to every
 * system/job actor (L-18) even though the staff admin route arrives with the events module.
 * P6-01 declares `workspace:manage` (owner only, MODULE_SPECS §3 tenants) the same way for
 * the later workspace / co-host cards (P6-17): no route mounts it yet. P6-04's
 * `entitlement:check` is an internal service check (the entitlements module check `publish`
 * calls inside its transaction, MODULE_SPECS §6/§10) — deliberately never a route, recorded
 * here so the manifest stays complete.
 */
export const STUB_ACTIONS: readonly PolicyAction[] = [
  'events.suspend',
  'workspace:manage',
  'entitlement:check',
];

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
