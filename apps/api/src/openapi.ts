import type { OpenAPIHono } from '@hono/zod-openapi';
import type { ApiEnv } from './http/types.ts';

/**
 * The generated document (Bible §9; API_CONVENTIONS §9).
 *
 * `docs/api/openapi.v1.json` is produced from the routes and the zod schemas — the schema is
 * the source, and nothing in this file restates a shape. The document is OpenAPI **3.1.0**,
 * which is what the decision (ADR-001: zod → OpenAPI 3.1) requires; the one published tool
 * that cannot read 3.1 is recorded in `tooling/DOWNLOADS.md`.
 */
export const OPENAPI_METADATA = {
  openapi: '3.1.0' as const,
  info: {
    title: 'InvitationHub API',
    version: '1.0.0',
    description:
      'The R1 contract. Paths are relative to `/v1` (API_CONVENTIONS §1). Within `/v1`, ' +
      'changes are additive only: new endpoints, new optional request fields, new response ' +
      'fields. A breaking change is a contract failure caught by `pnpm contracts:check`, ' +
      'never a silent edit.',
    license: { name: 'Proprietary' },
  },
  servers: [
    {
      url: 'http://api.internal:8080',
      description: 'Internal service URL used by the BFF proxies',
    },
    {
      url: 'https://api.invitationhub.store',
      description: 'Public host (webhooks and health only)',
    },
  ],
  tags: [
    { name: 'system', description: 'Health and readiness (ENDPOINT_CATALOGUE_R1 §14)' },
    { name: 'auth', description: 'Auth and session (ENDPOINT_CATALOGUE_R1 §1)' },
    { name: 'events', description: 'Events (ENDPOINT_CATALOGUE_R1 §5) — P5-09 protected example' },
  ],
};

export type OpenApiDocument = ReturnType<OpenAPIHono<ApiEnv>['getOpenAPIDocument']>;

export function buildOpenApiDocument(app: OpenAPIHono<ApiEnv>): OpenApiDocument {
  return app.getOpenAPIDocument(OPENAPI_METADATA);
}

/** Stable bytes for the committed document and for the diff gate. */
export function serializeOpenApiDocument(document: OpenApiDocument): string {
  return `${JSON.stringify(document, null, 2)}\n`;
}
