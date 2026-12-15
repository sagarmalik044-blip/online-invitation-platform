import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  buildThemeCss,
  composeGuestView,
  Invitation,
  parseTemplatePackage,
  renderInvitationDocument,
  renderInvitationToHtml,
  validateHostContent,
  type GuestContext,
  type TemplatePackage,
} from './index.ts';
import { loadFixture, loadFixtureContentJson, loadFixturePackageJson } from './testing.ts';

/**
 * Renderer tests (P6-03): an unticked function never renders, the guest's name and
 * language appear, every user-facing word and colour comes from package data (R-1), and
 * untrusted values are escaped by React.
 */

type Json = Record<string, unknown>;

function htmlFor(guestKey: string, mutate?: (content: Json) => void): string {
  const { template, content, guests } = loadFixture();
  const draft = JSON.parse(JSON.stringify(content)) as Json;
  mutate?.(draft);
  const validated = validateHostContent(template, draft);
  if (!validated.ok) throw new Error(JSON.stringify(validated.issues));
  return renderInvitationToHtml({ template, content: validated.value, guest: guests[guestKey]! });
}

function mutatedTemplate(mutate: (draft: Json) => void): TemplatePackage {
  const draft = loadFixturePackageJson();
  mutate(draft);
  const parsed = parseTemplatePackage(draft);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return parsed.value;
}

describe('per-guest render', () => {
  it('renders the ticked functions with their details', () => {
    const html = htmlFor('guestTickedSangeetWedding');
    expect(html).toContain('Fixture Wedding Celebration (test only)');
    expect(html).toContain('Sangeet Night');
    expect(html).toContain('Wedding Ceremony');
    expect(html).toContain('Test Guest');
    expect(html).toContain('Shri');
    expect(html).toContain('Fixture Banquet');
    expect(html).toContain('data-ceremony-kind="sangeet"');
    expect(html).toContain('data-ceremony-kind="wedding"');
  });

  it('never renders an unticked function, its venue, its date or its dress code', () => {
    const html = htmlFor('guestTickedSangeetWedding');
    expect(html).not.toContain('Haldi');
    expect(html).not.toContain('Reception');
    expect(html).not.toContain('Fixture Courtyard');
    expect(html).not.toContain('Fixture Terrace');
    expect(html).not.toContain('data-ceremony-kind="haldi"');
    expect(html).not.toContain('data-ceremony-kind="reception"');
    expect(html).not.toContain('Yellow');
    expect(html).not.toContain('Formal');
  });

  it('renders the neutral line and no ceremony card when nothing is ticked', () => {
    const html = htmlFor('guestZeroTicks');
    expect(html).toContain('No functions are listed for you yet.');
    expect(html).not.toContain('data-ceremony-kind');
    expect(html).not.toContain('Sangeet Night');
    expect(html).not.toContain('Haldi');
  });

  it('renders the guest in their language and script', () => {
    const html = htmlFor('guestHindiHaldi');
    expect(html).toContain('lang="hi"');
    expect(html).toContain('आप आमंत्रित हैं');
    expect(html).toContain('आशा');
    expect(html).toContain('समारोह में शामिल हों');
    expect(html).not.toContain('You are invited');
  });

  it('hides optional sections the host hid and keeps the required ones', () => {
    const html = htmlFor('guestTickedSangeetWedding', (content) => {
      content['sections'] = { hidden: ['story', 'shagun'] };
    });
    expect(html).not.toContain('data-section="story"');
    expect(html).not.toContain('data-section="shagun"');
    expect(html).toContain('data-section="cover"');
    expect(html).toContain('data-section="rsvp"');
  });
});

describe('template = data (R-1)', () => {
  it('emits theme tokens as CSS custom properties and changes with the template data', () => {
    const html = htmlFor('guestTickedSangeetWedding');
    expect(html).toContain('--ih-color-accent:#59262f');
    expect(html).toContain('--ih-font-display:Georgia');

    const custom = htmlFor('guestTickedSangeetWedding', (content) => {
      content['variation'] = 'sapphire';
    });
    expect(custom).toContain('--ih-color-accent:#1e3a8a');
    expect(custom).not.toContain('--ih-color-accent:#59262f');

    // Changing only the template manifest changes the rendered look — no renderer edit.
    const template = mutatedTemplate((draft) => {
      const theme = (draft['manifest'] as Json)['theme'] as Json;
      (theme['palette'] as Json)['ground'] = '#101820';
      (theme['palette'] as Json)['ink'] = '#f5f5f5';
    });
    const { content, guests } = loadFixture();
    const html2 = renderInvitationToHtml({
      template,
      content,
      guest: guests['guestTickedSangeetWedding']!,
    });
    expect(html2).toContain('--ih-color-ground:#101820');
    expect(html2).toContain('--ih-color-ink:#f5f5f5');
  });

  it('renders every label from the package strings bundle', () => {
    const template = mutatedTemplate((draft) => {
      const strings = draft['strings'] as Record<string, Record<string, string>>;
      const en = strings['en']!;
      const hi = strings['hi']!;
      en['rsvp.label'] = 'Will you attend?';
      en['finale.thanks'] = 'With love from the fixture';
      hi['rsvp.label'] = 'क्या आप आएँगे?';
    });
    const { content, guests } = loadFixture();
    const html = renderInvitationToHtml({
      template,
      content,
      guest: guests['guestTickedSangeetWedding']!,
    });
    expect(html).toContain('Will you attend?');
    expect(html).toContain('With love from the fixture');
    expect(html).not.toContain('>RSVP<');
  });
});

describe('safety and semantics', () => {
  it('escapes guest and host text — a script tag in a name renders as text', () => {
    const { template } = loadFixture();
    const draft = JSON.parse(JSON.stringify(loadFixtureContentJson())) as Json;
    (draft['couple'] as Json)['bride'] = { name: '<script>alert("x")</script>' };
    const validated = validateHostContent(template, draft);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const guest: GuestContext = {
      firstName: '<img src=x onerror=alert(1)>',
      locale: 'en',
      functionTicks: ['wedding'],
    };
    const html = renderInvitationToHtml({ template, content: validated.value, guest });
    expect(html).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toContain('<img');
  });

  it('renders dates with <time datetime> and the external map link safely', () => {
    const html = htmlFor('guestTickedSangeetWedding');
    expect(html).toMatch(/<time dateTime="2026-12-18T14:00:00\.000Z">/);
    expect(html).toContain('href="https://maps.example.com/fixture-garden-hall"');
    expect(html).toContain('rel="noopener noreferrer nofollow ugc"');
  });

  it('keeps the document structure: one h1, a main landmark, template data attributes', () => {
    const { template, content, guests } = loadFixture();
    const doc = renderInvitationDocument({
      template,
      content,
      guest: guests['guestTickedSangeetWedding']!,
    });
    expect(doc.startsWith('<!doctype html>')).toBe(true);
    expect(doc).toContain('<html lang="en" dir="ltr">');
    expect(doc).toContain('<title>Fixture Wedding Celebration (test only)</title>');
    expect(doc).toContain('<main class="ih-inv" lang="en" dir="ltr"');
    expect(doc).toContain('data-template-id="fixture-web2d"');
    expect(doc).toContain('data-template-kind="web2d"');
    expect(doc).toContain('data-variation="maroon"');
    expect(doc).toContain('data-tier="2d"');
    expect(doc.match(/<h1\b/g)).toHaveLength(1);
  });

  it('the Invitation element composes the same payload (style + main) as static markup', () => {
    const { template, content, guests } = loadFixture();
    const guest = guests['guestTickedSangeetWedding']!;
    const payload = composeGuestView({ template, content, guest });
    expect(buildThemeCss(payload.theme)).toContain('--ih-color-border:#ebdcc8');

    const markup = renderToStaticMarkup(Invitation({ template, content, guest }));
    expect(markup).toContain('<style>');
    expect(markup).toContain('<main class="ih-inv"');
    expect(markup).toContain('Sangeet Night');
    expect(markup).not.toContain('Haldi');
  });

  it('renders long, short, Indic and emoji names without throwing', () => {
    const { template, content } = loadFixture();
    for (const firstName of ['A', 'आशा', '🌸🌼🌺', 'Very Long Guest Name '.repeat(3).trim()]) {
      const html = renderInvitationToHtml({
        template,
        content,
        guest: { firstName, locale: 'en', functionTicks: ['wedding'] },
      });
      expect(html).toContain('Fixture Wedding Celebration (test only)');
    }
  });
});

describe('every ticked function renders; the neutral line never leaks (TPL1-02, TPL1-03)', () => {
  it('renders every function kind the contract-valid content carries when the guest is ticked to it', () => {
    const { template, content } = loadFixture();
    for (const fn of content.functions) {
      const html = renderInvitationToHtml({
        template,
        content,
        guest: { firstName: 'Ticked Guest', locale: 'en', functionTicks: [fn.id] },
      });
      expect(html, fn.id).toContain(fn.name);
      expect(html, fn.id).toContain(`data-ceremony-kind="${fn.kind}"`);
      expect(html, fn.id).not.toContain('No functions are listed for you yet.');
    }
  });

  it('never shows the neutral line to a ticked guest even if a package lists functionsEmpty, and shows it once at zero ticks', () => {
    const { template, content, guests } = loadFixture();
    const draft = JSON.parse(JSON.stringify(template)) as TemplatePackage;
    // parseTemplatePackage rejects this manifest (contract.test.ts); this proves the
    // composition guard holds even for a hand-built package object.
    draft.manifest.sections.push({ id: 'functionsEmpty', optional: true });

    const tickedHtml = renderInvitationToHtml({
      template: draft,
      content,
      guest: guests['guestTickedSangeetWedding']!,
    });
    expect(tickedHtml).not.toContain('No functions are listed for you yet.');
    expect(tickedHtml).not.toContain('data-section="functionsEmpty"');

    const zeroHtml = renderInvitationToHtml({
      template: draft,
      content,
      guest: guests['guestZeroTicks']!,
    });
    expect(zeroHtml.match(/data-section="functionsEmpty"/g) ?? []).toHaveLength(1);
    expect(zeroHtml.split('No functions are listed for you yet.').length - 1).toBe(1);
  });
});
