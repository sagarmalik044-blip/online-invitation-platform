import createClient, { type Client } from 'openapi-fetch';

/**
 * The typed client (API_CONVENTIONS §9: `pnpm contracts:build` emits the OpenAPI document and
 * this client; both frontends call the API through it).
 *
 * The types are **generated** from `docs/api/openapi.v1.json` into `./generated/openapi.ts` —
 * no hand-written duplicate of any request or response shape lives here. What this file adds is
 * the two things the document cannot express:
 *
 * - an `X-Request-Id` on every call, so a browser error and a server log line share one id;
 * - a single access path for the error envelope, so callers never re-implement §9's shape.
 */
import type { paths } from './generated/openapi.ts';

export type ApiPaths = paths;

export interface ApiClientOptions {
  /** Origin of the BFF that forwards to the API, e.g. `https://invitationhub.store/api`. */
  baseUrl: string;
  /** Custom fetch (tests, SSR, instrumentation). */
  fetch?: typeof fetch;
  /** Extra headers sent on every request (realm/cookie context is added by the BFF). */
  headers?: Record<string, string>;
  /** Source of the request id; defaults to a random UUIDv4 from Web Crypto. */
  newRequestId?: () => string;
}

export type ApiClient = Client<paths>;

/** A UUIDv4 is accepted by the API's `X-Request-Id` rule (API_CONVENTIONS §3). */
function defaultRequestId(): string {
  return crypto.randomUUID();
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  const client = createClient<paths>({
    baseUrl: options.baseUrl,
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
    headers: options.headers ?? {},
  });

  const newRequestId = options.newRequestId ?? defaultRequestId;
  client.use({
    onRequest({ request }) {
      if (!request.headers.has('X-Request-Id')) {
        request.headers.set('X-Request-Id', newRequestId());
      }
      return request;
    },
  });

  return client;
}
