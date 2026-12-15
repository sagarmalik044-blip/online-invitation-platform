import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderInvitationDocument, SECTION_IDS } from './index.ts';
import { loadFixture } from './testing.ts';

/**
 * Story / fixture page guard (TPL-ENGINE-2): `fixture-web2d/story.all-sections.html` is the
 * all-sections fixture page rendered through the one renderer. It must match the renderer
 * output for the `guestAllSections` guest (regenerate with
 * `node packages/template-runtime/scripts/render-story.mjs`) and show every non-injected
 * registry section.
 */

const STORY_PAGE = new URL(
  '../../../tests/fixtures/templates/fixture-web2d/story.all-sections.html',
  import.meta.url,
);

describe('story / fixture page rendering all sections', () => {
  it('matches the renderer output and contains every registered section', () => {
    const { template, content, guests } = loadFixture();
    const guest = guests['guestAllSections'];
    if (guest === undefined) throw new Error('fixture guest guestAllSections is missing');

    const expected = renderInvitationDocument({ template, content, guest });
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
