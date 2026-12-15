import { readFileSync } from 'node:fs';
import { parseTemplatePackage, type TemplatePackage } from './contract.ts';
import { validateHostContent, type HostContent } from './content.ts';
import type { GuestContext } from './guest.ts';

/**
 * Test-support loader for the single fixture template of `tests/fixtures/templates/
 * fixture-web2d/` (test-only, never a product template — P6-03). Not exported from the
 * package index.
 */

const FIXTURE_DIR = new URL('../../../tests/fixtures/templates/fixture-web2d/', import.meta.url);

function readJson(fileName: string): unknown {
  return JSON.parse(readFileSync(new URL(fileName, FIXTURE_DIR), 'utf8')) as unknown;
}

export interface FixtureSet {
  readonly template: TemplatePackage;
  readonly content: HostContent;
  readonly guests: Readonly<Record<string, GuestContext>>;
}

export function loadFixture(): FixtureSet {
  const packageJson = readJson('template.package.json');
  const parsed = parseTemplatePackage(packageJson);
  if (!parsed.ok) {
    throw new Error(`fixture package invalid: ${JSON.stringify(parsed.issues)}`);
  }

  const contentJson = readJson('content.valid.json');
  const content = validateHostContent(parsed.value, contentJson);
  if (!content.ok) {
    throw new Error(`fixture content invalid: ${JSON.stringify(content.issues)}`);
  }

  const guests = readJson('guests.json') as Record<string, GuestContext>;
  return { template: parsed.value, content: content.value, guests };
}

/** Raw JSON copies for negative tests (so one mutation never leaks into another test). */
export function loadFixturePackageJson(): Record<string, unknown> {
  return structuredClone(readJson('template.package.json')) as Record<string, unknown>;
}

export function loadFixtureContentJson(): Record<string, unknown> {
  return structuredClone(readJson('content.valid.json')) as Record<string, unknown>;
}
