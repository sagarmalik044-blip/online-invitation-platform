import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

/**
 * The one zod instance every contract schema is built from (API_CONVENTIONS §9).
 *
 * `@asteasolutions/zod-to-openapi` adds `.openapi('Name', meta?)` to zod's `ZodType`
 * prototype, which is what makes a schema appear as a named `$ref` component instead of an
 * inline object. `@hono/zod-openapi` — the route layer, in `apps/api` — is built on the same
 * library, so a schema named here is referenced by name in the generated document.
 *
 * Contract modules import `z` from this file, never from `zod` directly, so the extension is
 * applied exactly once, before any schema is declared.
 */
extendZodWithOpenApi(z);

export { z };

/** JSON-schema type of a contract schema, for places that cannot import zod types. */
export type ContractSchema = z.ZodType;
