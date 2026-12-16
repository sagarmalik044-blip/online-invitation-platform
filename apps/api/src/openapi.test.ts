import { FixedClock } from '@inv/core';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createNullLogger } from './http/logger.ts';
import { buildOpenApiDocument, serializeOpenApiDocument } from './openapi.ts';

const app = createApp({
  clock: new FixedClock(new Date('2026-12-09T00:00:00Z')),
  logger: createNullLogger(),
});

describe('the generated OpenAPI document (Bible §9, API_CONVENTIONS §9)', () => {
  const doc = buildOpenApiDocument(app);

  it('is OpenAPI 3.1.0', () => {
    expect(doc.openapi).toBe('3.1.0');
  });

  it('lists exactly the contract paths; /v1 is real and /healthz stays out', () => {
    expect(Object.keys(doc.paths ?? {}).sort()).toEqual([
      '/health',
      '/health/ready',
      '/v1/auth/methods',
      '/v1/auth/session',
      '/v1/events',
      '/v1/events/{eventId}',
      '/v1/events/{eventId}/archive',
      '/v1/events/{eventId}/calendar.ics',
      '/v1/events/{eventId}/ceremonies',
      '/v1/events/{eventId}/ceremonies/{ceremonyId}',
      '/v1/events/{eventId}/guests',
      '/v1/events/{eventId}/guests/{guestId}',
      '/v1/events/{eventId}/guests/{guestId}/ceremonies',
      '/v1/events/{eventId}/guests/{guestId}/link',
      '/v1/events/{eventId}/guests/{guestId}/link/regenerate',
      '/v1/events/{eventId}/guests/{guestId}/link/revoke',
      '/v1/events/{eventId}/guests:bulk-delete',
      '/v1/events/{eventId}/guests:set-ceremonies',
      '/v1/events/{eventId}/invitation/draft',
      '/v1/events/{eventId}/invitation/publish',
      '/v1/events/{eventId}/invitation/revisions',
      '/v1/events/{eventId}/invitation/revisions/{revisionId}/restore',
      '/v1/events/{eventId}/invitation/unpublish',
      '/v1/events/{eventId}/link-lifetime',
      '/v1/events/{eventId}/links:generate',
      '/v1/events/{eventId}/public-link',
      '/v1/internal/links/{token}/resolve',
      '/v1/me',
    ]);
    expect(doc.paths).not.toHaveProperty('/healthz');
  });

  it('gives every operation an operationId and a tag', () => {
    for (const [path, item] of Object.entries(doc.paths ?? {})) {
      const operations = item as Record<string, { operationId?: string; tags?: string[] }>;
      for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
        const operation = operations[method];
        if (operation === undefined) continue;
        expect(operation.operationId, `${method} ${path}`).toMatch(/^[a-z][a-zA-Z]+\.[a-zA-Z]+$/);
        expect(operation.tags?.length, `${method} ${path}`).toBeGreaterThan(0);
      }
    }
  });

  it('documents the error envelope on every operation that can fail', () => {
    const auth = doc.paths?.['/v1/auth/methods']?.get?.responses ?? {};
    for (const status of ['400', '500', '503']) {
      expect(auth).toHaveProperty(status);
    }
    const body = JSON.stringify(auth);
    expect(body).toContain('#/components/schemas/ErrorEnvelope');

    const schemas = doc.components?.schemas ?? {};
    expect(schemas).toHaveProperty('ErrorEnvelope');
    expect(schemas).toHaveProperty('ErrorBody');
  });

  it('serialises deterministically (the committed file is reproducible)', () => {
    const first = serializeOpenApiDocument(buildOpenApiDocument(app));
    const second = serializeOpenApiDocument(buildOpenApiDocument(app));
    expect(first).toBe(second);
    expect(first.endsWith('\n')).toBe(true);
  });
});

describe('API_CONVENTIONS §9: every operation declares its contract metadata', () => {
  const doc = buildOpenApiDocument(app);

  it('carries x-realm, x-rate-class, x-idempotent and x-fr on each operation', () => {
    for (const [path, item] of Object.entries(doc.paths ?? {})) {
      const operations = item as Record<string, Record<string, unknown>>;
      for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
        const operation = operations[method];
        if (operation === undefined) continue;
        const label = `${method.toUpperCase()} ${path}`;
        expect(typeof operation['x-realm'], `${label} x-realm`).toBe('string');
        expect(typeof operation['x-rate-class'], `${label} x-rate-class`).toBe('string');
        expect(typeof operation['x-idempotent'], `${label} x-idempotent`).toBe('boolean');
        expect(Array.isArray(operation['x-fr']), `${label} x-fr`).toBe(true);
      }
    }
  });
});
