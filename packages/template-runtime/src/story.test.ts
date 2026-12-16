import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { describe, expect, it } from 'vitest';
import { renderInvitationDocument, SECTION_IDS } from './index.ts';
import { loadFixture } from './testing.ts';

/**
 * Story / fixture page guard (TPL-ENGINE-2): `fixture-web2d/story.all-sections.html` is the
 * all-sections fixture page rendered through the one renderer. It must match the renderer
 * output for the `guestAllSections` guest — formatted with the repository's Prettier config,
 * exactly as `render-story.mjs` writes it, so regenerating never breaks `pnpm format:check`
 * (TPL-ENGINE-2R F1) — and show every non-injected registry section. Regenerate with
 * `node packages/template-runtime/scripts/render-story.mjs`.
 */

const STORY_PAGE = new URL(
  '../../../tests/fixtures/templates/fixture-web2d/story.all-sections.html',
  import.meta.url,
);

describe('story / fixture page rendering all sections', () => {
  it('matches the Prettier-formatted renderer output and contains every registered section', async () => {
    const { template, content, guests } = loadFixture();
    const guest = guests['guestAllSections'];
    if (guest === undefined) throw new Error('fixture guest guestAllSections is missing');

    const rendered = renderInvitationDocument({ template, content, guest });
    const prettierConfig = (await resolveConfig(fileURLToPath(STORY_PAGE))) ?? {};
    const expected = await format(rendered, { ...prettierConfig, parser: 'html' });
    const onDisk = readFileSync(STORY_PAGE, 'utf8');
    expect(onDisk).toBe(expected);
    expect(onDisk.startsWith('<!doctype html>')).toBe(true);
    expect(onDisk).toContain('data-tokens-version="1"');

    for (const id of SECTION_IDS) {
      if (id === 'functionsEmpty') continue;
      expect(onDisk, id).toContain(`data-section="${id}"`);
    }
    expect(onDisk).not.toContain('data-section="functionsEmpty"');
  });
});
