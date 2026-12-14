import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { app } from '../src/index.ts';
import { buildOpenApiDocument, serializeOpenApiDocument } from '../src/openapi.ts';

/**
 * `pnpm --filter @inv/api openapi:emit` — write `docs/api/openapi.v1.json` from the code.
 *
 * The document is an artifact of the routes and the zod schemas, never hand-edited. It is
 * committed so `pnpm contracts:check` can diff the working tree against the published
 * contract, and so `openapi-typescript` can generate the typed client without booting the API.
 */

const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
// The gate (`tooling/contract-diff`) writes the candidate to a temp path; a normal run writes
// the published document. Only a path is configurable, never the content.
const target =
  process.env.EMIT_OPENAPI_TARGET ?? join(repositoryRoot, 'docs', 'api', 'openapi.v1.json');

const document = buildOpenApiDocument(app);
const text = serializeOpenApiDocument(document);

mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, text, 'utf8');

const paths = Object.keys(document.paths ?? {});
const operations = paths.reduce((total, path) => {
  const item = (document.paths ?? {})[path] as Record<string, unknown> | undefined;
  if (item === undefined) return total;
  return (
    total +
    ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'].filter((m) => m in item).length
  );
}, 0);

console.log(`openapi: wrote ${relative(repositoryRoot, target).split(sep).join('/')}`);
console.log(`  openapi ${document.openapi} · ${paths.length} paths · ${operations} operations`);
console.log(`  sha256 ${createHash('sha256').update(text).digest('hex')}`);
