import {
  DECLARED_ACTIONS,
  POLICY_MATRIX,
  FixedClock,
  isPolicyAction,
  type PolicyAction,
} from '@inv/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { AuthHandler } from '../auth/server.ts';
import { createNullLogger } from './logger.ts';
import { buildOpenApiDocument } from '../openapi.ts';
import { LIBRARY_ROUTE_PATTERNS, ROUTE_POLICIES, STUB_ACTIONS } from './route-policies.ts';

/**
 * "Every action an endpoint can perform must map to a row; a route without a policy is a bug."
 *
 * The app's OpenAPI operations are compared with the route-policy manifest, and the manifest's
 * actions are compared with the one matrix declaration. A new route without an entry, an entry
 * naming an action without matrix rows, or a declared action used by neither a route nor a
 * recorded stub all fail here.
 */

const app = createApp({
  clock: new FixedClock(new Date('2026-12-14T00:00:00Z')),
  logger: createNullLogger(),
  settings: null,
  auth: {
    handler: async () => new Response(null, { status: 404 }),
    getSession: async () => null,
  } satisfies AuthHandler,
});

const doc = buildOpenApiDocument(app);

function operationKeys(): string[] {
  const keys: string[] = [];
  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    const operations = item as Record<string, unknown>;
    for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
      if (operations[method] !== undefined) keys.push(`${method.toUpperCase()} ${path}`);
    }
  }
  return keys.sort();
}

const manifestKeys = ROUTE_POLICIES.map((entry) => `${entry.method} ${entry.path}`).sort();

describe('route → policy coverage (P5-09)', () => {
  it('every OpenAPI operation has a route-policy entry', () => {
    const missing = operationKeys().filter((key) => !manifestKeys.includes(key));
    expect(missing).toEqual([]);
  });

  it('every manifest entry is a real contract operation or the documented /healthz probe', () => {
    const operations = operationKeys();
    const stale = manifestKeys.filter((key) => !operations.includes(key) && key !== 'GET /healthz');
    expect(stale).toEqual([]);
    expect(manifestKeys).toContain('GET /healthz');
    expect(operations).not.toContain('GET /healthz');
  });

  it('every non-public policy is an action declared in the matrix', () => {
    for (const entry of ROUTE_POLICIES) {
      if (entry.policy === 'public') continue;
      expect(isPolicyAction(entry.policy), `${entry.method} ${entry.path}`).toBe(true);
      expect(POLICY_MATRIX[entry.policy], `${entry.policy} matrix`).toBeDefined();
    }
  });

  it('every declared action is applied to a route or recorded as a required stub', () => {
    const applied = new Set<PolicyAction>();
    for (const entry of ROUTE_POLICIES) {
      if (entry.policy !== 'public') applied.add(entry.policy);
    }
    for (const definition of DECLARED_ACTIONS) {
      const used = applied.has(definition.action) || STUB_ACTIONS.includes(definition.action);
      expect(used, `${definition.action} is neither routed nor a recorded stub`).toBe(true);
    }
  });

  it('every stub action is declared, has matrix rows and has no route yet', () => {
    const routed = new Set(
      ROUTE_POLICIES.filter((entry) => entry.policy !== 'public').map((entry) => entry.policy),
    );
    for (const action of STUB_ACTIONS) {
      expect(isPolicyAction(action)).toBe(true);
      expect(POLICY_MATRIX[action]).toBeDefined();
      expect(routed.has(action)).toBe(false);
    }
  });

  it('the guarded contract operations are auth/session, /v1/me, the seven events-core routes, the three ceremony routes, the six studio routes, the seven guest routes and the seven P6-06 link routes', () => {
    const guarded = ROUTE_POLICIES.filter((entry) => entry.policy !== 'public');
    expect(guarded.map((entry) => `${entry.method} ${entry.path}`).sort()).toEqual([
      'DELETE /v1/events/{eventId}/ceremonies/{ceremonyId}',
      'DELETE /v1/events/{eventId}/guests/{guestId}',
      'GET /v1/auth/session',
      'GET /v1/events',
      'GET /v1/events/{eventId}',
      'GET /v1/events/{eventId}/calendar.ics',
      'GET /v1/events/{eventId}/guests',
      'GET /v1/events/{eventId}/guests/{guestId}/link',
      'GET /v1/events/{eventId}/invitation/draft',
      'GET /v1/events/{eventId}/invitation/revisions',
      'GET /v1/events/{eventId}/link-lifetime',
      'GET /v1/events/{eventId}/public-link',
      'GET /v1/internal/links/{token}/resolve',
      'GET /v1/me',
      'PATCH /v1/events/{eventId}',
      'PATCH /v1/events/{eventId}/ceremonies/{ceremonyId}',
      'PATCH /v1/events/{eventId}/guests/{guestId}',
      'PATCH /v1/me',
      'POST /v1/events',
      'POST /v1/events/{eventId}/archive',
      'POST /v1/events/{eventId}/ceremonies',
      'POST /v1/events/{eventId}/guests',
      'POST /v1/events/{eventId}/guests/{guestId}/link/regenerate',
      'POST /v1/events/{eventId}/guests/{guestId}/link/revoke',
      'POST /v1/events/{eventId}/guests:bulk-delete',
      'POST /v1/events/{eventId}/guests:set-ceremonies',
      'POST /v1/events/{eventId}/invitation/publish',
      'POST /v1/events/{eventId}/invitation/revisions/{revisionId}/restore',
      'POST /v1/events/{eventId}/invitation/unpublish',
      'POST /v1/events/{eventId}/links:generate',
      'PUT /v1/events/{eventId}/guests/{guestId}/ceremonies',
      'PUT /v1/events/{eventId}/invitation/draft',
      'PUT /v1/events/{eventId}/public-link',
    ]);
  });

  it('documents the one non-contract route family handled by the auth library', () => {
    expect(LIBRARY_ROUTE_PATTERNS.map((entry) => entry.pattern)).toContain('/v1/auth/*');
  });
});
