#!/usr/bin/env node
/**
 * Renders the story / fixture page (TPL-ENGINE-2): every registry section v1 rendered for the
 * all-sections fixture guest through the one renderer into a static HTML document.
 *
 * Test-only data under `tests/fixtures/templates/fixture-web2d/` — never a product template
 * (L-39). The rendered document is formatted with the repository's Prettier config before it
 * is written, so the committed fixture stays Prettier-clean (`pnpm format:check`) after every
 * regeneration (TPL-ENGINE-2R F1); `story.test.ts` formats the renderer output the same way
 * and compares byte-for-byte. Re-run after a renderer or fixture change:
 *
 *   node packages/template-runtime/scripts/render-story.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { renderInvitationDocument } from '../src/index.ts';
import { loadFixture } from '../src/testing.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..', '..');
const fixturePath = path.join(
  repoRoot,
  'tests',
  'fixtures',
  'templates',
  'fixture-web2d',
  'story.all-sections.html',
);
const outPath = process.argv[2] ?? fixturePath;

const { template, content, guests } = loadFixture();
const guest = guests['guestAllSections'];
if (guest === undefined) {
  console.error('fixture guest guestAllSections is missing');
  process.exit(1);
}

const rendered = renderInvitationDocument({ template, content, guest });
// Resolve the Prettier config from the fixture path, so the output stays repo-formatted even
// when a custom output path is passed.
const prettierConfig = (await resolveConfig(fixturePath)) ?? {};
const html = await format(rendered, { ...prettierConfig, parser: 'html' });
mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, html, 'utf8');
console.log(
  `story page written: ${outPath} (${Buffer.byteLength(html, 'utf8')} bytes, prettier-formatted)`,
);
