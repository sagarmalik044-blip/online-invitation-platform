#!/usr/bin/env node
/**
 * Renders the story / fixture page (TPL-ENGINE-2): every registry section v1 rendered for the
 * all-sections fixture guest through the one renderer into a static HTML document.
 *
 * Test-only data under `tests/fixtures/templates/fixture-web2d/` — never a product template
 * (L-39). Re-run after a renderer or fixture change:
 *
 *   node packages/template-runtime/scripts/render-story.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderInvitationDocument } from '../src/index.ts';
import { loadFixture } from '../src/testing.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..', '..');
const outPath =
  process.argv[2] ??
  path.join(repoRoot, 'tests', 'fixtures', 'templates', 'fixture-web2d', 'story.all-sections.html');

const { template, content, guests } = loadFixture();
const guest = guests['guestAllSections'];
if (guest === undefined) {
  console.error('fixture guest guestAllSections is missing');
  process.exit(1);
}

const html = renderInvitationDocument({ template, content, guest });
mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, html, 'utf8');
console.log(`story page written: ${outPath} (${Buffer.byteLength(html, 'utf8')} bytes)`);
