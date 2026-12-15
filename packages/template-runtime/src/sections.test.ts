import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  composeGuestView,
  InvitationView,
  renderInvitationDocument,
  renderInvitationToHtml,
  SECTION_IDS,
  SECTION_LIBRARY,
  type SectionId,
  validateHostContent,
} from './index.ts';
import { loadFixture, loadFixtureContentJson } from './testing.ts';

/**
 * Per-section render tests (TPL-ENGINE-2): one snapshot per registered section, the a11y
 * contract the registry declares for each section checked against the markup it renders,
 * the alt-text slots, and the keyboard focus order of the all-sections fixture page.
 */

function allFixtures() {
  return loadFixture();
}

function payloadForGuest(guestKey: string) {
  const { template, content, guests } = allFixtures();
  return composeGuestView({ template, content, guest: guests[guestKey]! });
}

/** Markup of one section instance (the whole `main` with only that section's wrappers). */
function sectionMarkup(id: SectionId): string {
  const full = payloadForGuest(id === 'functionsEmpty' ? 'guestZeroTicks' : 'guestAllSections');
  const sections = full.sections.filter((section) => section.id === id);
  expect(sections.length, `section '${id}' should render on the fixture`).toBeGreaterThan(0);
  const payload = { ...full, sections };
  return renderToStaticMarkup(h(InvitationView, { payload }));
}

/** Slice from the section wrapper div to the end (only one section is in that payload). */
function sectionWrapper(id: SectionId, markup: string): string {
  const marker = `data-section="${id}"`;
  const markerIndex = markup.indexOf(marker);
  expect(markerIndex, marker).toBeGreaterThan(-1);
  const divStart = markup.lastIndexOf('<div', markerIndex);
  return markup.slice(divStart);
}

describe('section registry v1 — per-section snapshots', () => {
  for (const id of SECTION_IDS) {
    it(`renders section '${id}' v1`, () => {
      expect(sectionMarkup(id)).toMatchSnapshot();
    });
  }
});

describe('section a11y contracts match the rendered markup', () => {
  for (const id of SECTION_IDS) {
    const definition = SECTION_LIBRARY[id];
    it(`section '${id}' renders its declared region, heading, label, focusability and reduced-motion hook`, () => {
      const wrapper = sectionWrapper(id, sectionMarkup(id));
      const { a11y } = definition;

      expect(wrapper).toContain('data-section-version="1"');
      expect(wrapper).toContain(`data-reduced-motion="${definition.reducedMotion.mode}"`);

      const openMatch = new RegExp(`<${a11y.region}\\b[^>]*>`).exec(wrapper);
      expect(openMatch, `${id}: <${a11y.region}>`).not.toBeNull();
      const openTag = openMatch?.[0] ?? '';

      if (a11y.heading === 'none') {
        expect(wrapper, `${id}: no heading`).not.toMatch(/<h[1-6][\s>]/);
      } else {
        expect(wrapper, `${id}: ${a11y.heading}`).toMatch(new RegExp(`<${a11y.heading}\\b`));
      }

      if (a11y.labelledBy === 'heading') {
        const labelledBy = /aria-labelledby="([^"]+)"/.exec(openTag);
        expect(labelledBy, `${id}: aria-labelledby`).not.toBeNull();
        expect(wrapper, `${id}: heading id`).toContain(`id="${labelledBy?.[1] ?? ''}"`);
      } else if (a11y.labelledBy === 'aria-label') {
        expect(openTag, `${id}: aria-label`).toContain('aria-label="');
      } else {
        expect(openTag, `${id}: no aria-label`).not.toContain('aria-label');
      }

      if (a11y.focusable) {
        expect(wrapper, `${id}: focusable link`).toContain('<a ');
      } else {
        expect(wrapper, `${id}: no link`).not.toContain('<a ');
      }

      for (const anchor of wrapper.match(/<a\b[^>]*>/g) ?? []) {
        expect(anchor, `${id}: https only`).toMatch(/href="https:\/\//);
        expect(anchor, `${id}: rel`).toContain('rel="noopener noreferrer nofollow ugc"');
      }
    });
  }
});

describe('every registered section renders on the all-sections fixture page', () => {
  it('lists and renders every non-injected section for the all-functions guest; functionsEmpty only at zero ticks', () => {
    const { template, content, guests } = allFixtures();
    const payload = composeGuestView({
      template,
      content,
      guest: guests['guestAllSections']!,
    });
    const ids = payload.sections.map((section) => section.id);

    for (const id of SECTION_IDS) {
      if (id === 'functionsEmpty') {
        expect(ids).not.toContain(id);
      } else {
        expect(ids, id).toContain(id);
      }
    }

    const html = renderInvitationDocument({
      template,
      content,
      guest: guests['guestAllSections']!,
    });
    for (const id of SECTION_IDS) {
      if (id === 'functionsEmpty') continue;
      expect(html, id).toContain(`data-section="${id}"`);
    }
    expect(html).not.toContain('data-section="functionsEmpty"');

    const zero = renderInvitationDocument({
      template,
      content,
      guest: guests['guestZeroTicks']!,
    });
    expect(zero).toContain('data-section="functionsEmpty"');
    for (const id of SECTION_IDS) {
      if (id === 'functionsEmpty') continue;
      if (SECTION_LIBRARY[id].ceremonyBound) {
        expect(zero, id).not.toContain(`data-section="${id}"`);
      }
    }
  });
});

describe('section content and alt-text slots', () => {
  it('renders the invitation letter with the guest name and the couple names', () => {
    const html = renderInvitationToHtml({
      template: allFixtures().template,
      content: allFixtures().content,
      guest: allFixtures().guests['guestAllSections']!,
    });
    expect(html).toContain(
      'Dear All Sections Guest, you are warmly invited to the celebration of Meera Kapoor and Aarav Sethi.',
    );
    expect(html).toContain('The couple');
  });

  it('renders the scratch-reveal date as text and the family groups under their side headings', () => {
    const html = sectionMarkup('scratchReveal');
    expect(html).toContain('Scratch to reveal the date.');
    expect(html).toMatch(/<time dateTime="2026-12-18T14:00:00\.000Z">/);

    const family = sectionMarkup('family');
    expect(family).toContain('<h3 id="ih-family-groom">Groom&#x27;s family</h3>');
    expect(family).toContain('Fixture Groom Parents');
    expect(family).toContain('<h3 id="ih-family-bride">Bride&#x27;s family</h3>');
    expect(family).toContain('Fixture Bride Parents');
  });

  it('renders the ceremony scroll as an ordered timeline of ticked functions', () => {
    const html = sectionMarkup('ceremonyScroll');
    expect(html).toContain('data-layout="scroll"');
    expect(html).toContain('<ol class="ih-timeline">');
    expect(html).toContain('Wedding Ceremony');
    expect(html).toContain('data-ceremony-kind="wedding"');
    expect(html).not.toContain('Sangeet Night');
  });

  it('renders every gallery image with its alt text as the tile accessible name', () => {
    const html = sectionMarkup('gallery');
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Synthetic fixture gallery image one"');
    expect(html).toContain('data-asset-id="fixture-gallery-1"');
    expect(html).toContain('aria-label="Synthetic fixture gallery image two"');
    expect(html).toContain('data-asset-id="fixture-gallery-2"');
  });

  it('renders the blessings section and the story entry title as h3 under the section h2', () => {
    expect(sectionMarkup('blessings')).toContain('Leave a blessing for the couple.');
    const story = sectionMarkup('story');
    expect(story).toContain('<h2 id="ih-story" class="ih-kicker">Our story</h2>');
    expect(story).toContain('<h3>How we met</h3>');
  });

  it('escapes a script tag in the gallery alt text slot', () => {
    const { template } = allFixtures();
    const draft = JSON.parse(JSON.stringify(loadFixtureContentJson())) as Record<string, unknown>;
    draft['gallery'] = [{ assetId: 'fixture-gallery-1', alt: '<script>alert("alt")</script>' }];
    const validated = validateHostContent(template, draft);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    const html = renderInvitationToHtml({
      template,
      content: validated.value,
      guest: allFixtures().guests['guestAllSections']!,
    });
    expect(html).toContain('&lt;script&gt;alert(&quot;alt&quot;)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert');
  });
});

describe('keyboard focus order', () => {
  it('keeps map links in section order, https-only with rel, and never sets a positive tabindex', () => {
    const { template, content, guests } = allFixtures();
    const html = renderInvitationToHtml({
      template,
      content,
      guest: guests['guestAllSections']!,
    });
    const hrefs = [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((match) => match[1]);
    expect(hrefs).toEqual([
      'https://maps.example.com/fixture-banquet',
      'https://maps.example.com/fixture-garden-hall',
      'https://maps.example.com/fixture-garden-hall',
    ]);
    expect(html).not.toMatch(/tabindex="[1-9]/);
    for (const anchor of html.match(/<a\b[^>]*>/g) ?? []) {
      expect(anchor).toContain('rel="noopener noreferrer nofollow ugc"');
    }
  });
});
