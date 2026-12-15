import { describe, expect, it } from 'vitest';
import { composeGuestView } from './index.ts';
import { loadFixture, loadFixturePackageJson, loadFixtureContentJson } from './testing.ts';
import { parseTemplatePackage, validateHostContent } from './index.ts';
import { guestContextSchema, parseGuestContext, type TemplatePackage } from './index.ts';

/**
 * Per-guest composition tests (ADR-003 Amendment 1; FR-REN-09; L-2; P6-03): a guest only
 * sees their ticked functions, their name and their language — and nothing else enters
 * the payload.
 */

type Json = Record<string, unknown>;

describe('per-guest function composition', () => {
  it('includes only ticked functions and their ceremony sections in the payload', () => {
    const { template, content, guests } = loadFixture();
    const payload = composeGuestView({
      template,
      content,
      guest: guests['guestTickedSangeetWedding']!,
    });

    expect(payload.functions.map((fn) => fn.id)).toEqual(['sangeet', 'wedding']);
    expect(payload.sections.map((section) => section.key)).toContain('ceremonyCard:sangeet');
    expect(payload.sections.map((section) => section.key)).toContain('ceremonyScroll:wedding');
    expect(payload.sections.map((section) => section.key)).not.toContain('ceremonyCard:haldi');
    expect(payload.sections.map((section) => section.key)).not.toContain('ceremonyCard:reception');
  });

  it('never puts an unticked function (or its venue/date/dress code) in the payload', () => {
    const { template, content, guests } = loadFixture();
    const payload = composeGuestView({
      template,
      content,
      guest: guests['guestTickedSangeetWedding']!,
    });
    const serialized = JSON.stringify(payload);

    expect(serialized).not.toContain('Haldi');
    expect(serialized).not.toContain('haldi');
    expect(serialized).not.toContain('Reception');
    expect(serialized).not.toContain('Fixture Courtyard');
    expect(serialized).not.toContain('Fixture Terrace');
    expect(serialized).not.toContain('2026-12-16T10:00');
    expect(serialized).not.toContain('2026-12-19T20:00');
    expect(serialized).not.toContain('Yellow');
    expect(serialized).not.toContain('Formal');
  });

  it('drops every ceremony section and adds the neutral line when no function is ticked', () => {
    const { template, content, guests } = loadFixture();
    const payload = composeGuestView({ template, content, guest: guests['guestZeroTicks']! });

    expect(payload.functions).toEqual([]);
    expect(payload.sections.map((section) => section.id)).not.toContain('ceremonyCard');
    expect(payload.sections.map((section) => section.id)).toContain('functionsEmpty');
    expect(payload.sections.map((section) => section.id)).toContain('cover');
    expect(payload.sections.map((section) => section.id)).toContain('finale');

    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain('Sangeet Night');
    expect(serialized).not.toContain('Haldi');
  });

  it('respects the host hiding optional sections and the host section order', () => {
    const { template, content, guests } = loadFixture();
    const hiddenContent = validateHostContent(template, {
      ...(JSON.parse(JSON.stringify(content)) as Json),
      sections: { hidden: ['story', 'shagun'] },
    });
    expect(hiddenContent.ok).toBe(true);
    if (!hiddenContent.ok) return;

    const payload = composeGuestView({
      template,
      content: hiddenContent.value,
      guest: guests['guestTickedSangeetWedding']!,
    });
    const keys = payload.sections.map((section) => section.key);
    expect(keys).not.toContain('story');
    expect(keys).not.toContain('shagun');
    expect(payload.story).toBeUndefined();

    const manifestKeys = template.manifest.sections.map((section) =>
      section.ceremonyKind === undefined ? section.id : `${section.id}:${section.ceremonyKind}`,
    );
    const reordered = validateHostContent(template, {
      ...(JSON.parse(JSON.stringify(content)) as Json),
      sections: { hidden: [], order: [...manifestKeys].reverse() },
    });
    expect(reordered.ok).toBe(true);
    if (!reordered.ok) return;
    const orderedPayload = composeGuestView({
      template,
      content: reordered.value,
      guest: guests['guestTickedSangeetWedding']!,
    });
    expect(orderedPayload.sections[0]?.key).toBe('finale');
    expect(orderedPayload.sections.at(-1)?.key).toBe('cover');
  });
});

describe('per-guest name and language', () => {
  it('uses the name in the invitation script when present and keeps the salutation', () => {
    const { template, content, guests } = loadFixture();
    const hindi = composeGuestView({ template, content, guest: guests['guestHindiHaldi']! });
    expect(hindi.locale).toBe('hi');
    expect(hindi.guest.name).toBe('आशा');
    expect(hindi.guest.firstName).toBe('Asha');
    expect(hindi.functions.map((fn) => fn.id)).toEqual(['haldi']);
    expect(hindi.sections.map((section) => section.key)).toContain('ceremonyCard:haldi');
    expect(hindi.sections.map((section) => section.key)).not.toContain('ceremonyCard:sangeet');
    expect(hindi.strings['cover.kicker']).toBe('आप आमंत्रित हैं');

    const english = composeGuestView({
      template,
      content,
      guest: guests['guestTickedSangeetWedding']!,
    });
    expect(english.guest.name).toBe('Test Guest');
    expect(english.guest.salutation).toBe('Shri');
  });

  it('falls back to the default locale and bundle for an unsupported guest locale', () => {
    const { template, content } = loadFixture();
    const payload = composeGuestView({
      template,
      content,
      guest: { firstName: 'Guest', locale: 'fr', functionTicks: ['wedding'] },
    });
    expect(payload.locale).toBe('en');
    expect(payload.strings['cover.kicker']).toBe('You are invited');
  });

  it('resolves the variation palette and carries the mute marker and tier', () => {
    const { template, content, guests } = loadFixture();
    const maroon = composeGuestView({
      template,
      content,
      guest: guests['guestTickedSangeetWedding']!,
    });
    expect(maroon.theme.palette.accent).toBe('#59262f');
    expect(maroon.variation).toBe('maroon');
    expect(maroon.music.muteButton).toBe(true);
    expect(maroon.music.source).toBe('templateDefault');
    expect(maroon.music.defaultTrackId).toBe('fixture-default-track');
    expect(maroon.tier).toBe('2d');

    const sapphireContent = validateHostContent(template, {
      ...(JSON.parse(JSON.stringify(content)) as Json),
      variation: 'sapphire',
    });
    expect(sapphireContent.ok).toBe(true);
    if (!sapphireContent.ok) return;
    const sapphire = composeGuestView({
      template,
      content: sapphireContent.value,
      guest: guests['guestTickedSangeetWedding']!,
      tier: 'static',
    });
    expect(sapphire.theme.palette.accent).toBe('#1e3a8a');
    expect(sapphire.theme.palette.ground).toBe('#faf6f0');
    expect(sapphire.tier).toBe('static');
  });

  it('produces a plain JSON payload (no functions, no class instances)', () => {
    const { template, content, guests } = loadFixture();
    const payload = composeGuestView({
      template,
      content,
      guest: guests['guestTickedSangeetWedding']!,
    });
    const roundTripped = JSON.parse(JSON.stringify(payload)) as unknown;
    expect(roundTripped).toEqual(payload);
    expect(payload.template).toEqual({ id: 'fixture-web2d', kind: 'web2d', version: '1.0.0' });
  });
});

describe('contract ↔ composition smoke', () => {
  it('the fixture package parses and the fixture content validates (test setup sanity)', () => {
    const template = parseTemplatePackage(loadFixturePackageJson());
    expect(template.ok).toBe(true);
    if (!template.ok) return;
    expect(validateHostContent(template.value, loadFixtureContentJson()).ok).toBe(true);
  });
});

describe('guest context validation without zod (TPL1-01)', () => {
  it('parseGuestContext and the zod guestContextSchema agree on fixture guests and invalid input', () => {
    const { guests } = loadFixture();
    for (const [key, guest] of Object.entries(guests)) {
      expect(parseGuestContext(guest), key).toEqual(guest);
      expect(guestContextSchema.safeParse(guest).success, key).toBe(true);
    }

    const invalid: unknown[] = [
      null,
      [],
      'guest',
      { firstName: '', locale: 'en', functionTicks: [] },
      { firstName: 'A'.repeat(81), locale: 'en', functionTicks: [] },
      { firstName: 'A', locale: 'en', functionTicks: [], extra: 1 },
      { firstName: 'A', locale: 'en', functionTicks: [1] },
      { firstName: 'A', locale: 'en', functionTicks: ['x'.repeat(65)] },
      { firstName: 'A', locale: 'en', functionTicks: Array.from({ length: 31 }, () => 't') },
      { firstName: 'A', locale: 'x'.repeat(16), functionTicks: [] },
      { firstName: 'A', locale: 'en', functionTicks: [], viewerIsHost: 'yes' },
      { firstName: 'A', locale: 'en', functionTicks: [], salutation: 'x'.repeat(41) },
      { firstName: 'A', locale: 'en', functionTicks: [], nameInScript: '' },
    ];
    for (const value of invalid) {
      expect(() => parseGuestContext(value), JSON.stringify(value)).toThrow(TypeError);
      expect(guestContextSchema.safeParse(value).success, JSON.stringify(value)).toBe(false);
    }

    const boundary = { firstName: 'A'.repeat(80), locale: 'e'.repeat(15), functionTicks: ['t'] };
    expect(parseGuestContext(boundary)).toEqual(boundary);
    expect(guestContextSchema.safeParse(boundary).success).toBe(true);
  });

  it('composeGuestView rejects an invalid guest context with a TypeError', () => {
    const { template, content } = loadFixture();
    expect(() =>
      composeGuestView({
        template,
        content,
        guest: { firstName: '', locale: 'en', functionTicks: [] },
      }),
    ).toThrow(TypeError);
  });
});

describe('the engine-injected functionsEmpty section never duplicates (TPL1-02)', () => {
  it('a hand-built package listing functionsEmpty shows no neutral line to a ticked guest and one at zero ticks', () => {
    const { template, content, guests } = loadFixture();
    const draft = JSON.parse(JSON.stringify(template)) as TemplatePackage;
    draft.manifest.sections.push({ id: 'functionsEmpty', optional: true });

    const ticked = composeGuestView({
      template: draft,
      content,
      guest: guests['guestTickedSangeetWedding']!,
    });
    expect(ticked.sections.map((section) => section.id)).not.toContain('functionsEmpty');

    const zero = composeGuestView({
      template: draft,
      content,
      guest: guests['guestZeroTicks']!,
    });
    expect(zero.sections.filter((section) => section.id === 'functionsEmpty')).toHaveLength(1);
  });
});

describe('per-guest assets and ceremony ticks (TPL-ENGINE-4; FR-REN-09)', () => {
  function assetIds(payload: ReturnType<typeof composeGuestView>): string[] {
    return payload.assets.map((asset) => asset.id);
  }

  it('includes only common assets plus the assets of ticked ceremony kinds', () => {
    const { template, content, guests } = loadFixture();
    const payload = composeGuestView({
      template,
      content,
      guest: guests['guestTickedSangeetWedding']!,
    });
    const ids = assetIds(payload);
    expect(ids).toEqual(
      expect.arrayContaining([
        'fixture-gallery-1',
        'fixture-gallery-2',
        'fixture-sangeet-image',
        'fixture-wedding-image',
      ]),
    );
    expect(ids).not.toContain('fixture-haldi-image');
    expect(ids).not.toContain('fixture-reception-image');

    const serialized = JSON.stringify(payload);
    for (const unticked of ['fixture-haldi-image', 'fixture-reception-image']) {
      expect(serialized, unticked).not.toContain(unticked);
    }
    for (const untickedAsset of template.manifest.assets.filter(
      (asset) => asset.ceremonyKind === 'haldi' || asset.ceremonyKind === 'reception',
    )) {
      expect(serialized, untickedAsset.id).not.toContain(untickedAsset.contentHash);
    }
  });

  it('carries only common assets at zero ticks and all assets for the all-functions guest', () => {
    const { template, content, guests } = loadFixture();
    const zero = composeGuestView({ template, content, guest: guests['guestZeroTicks']! });
    expect(assetIds(zero)).toEqual(['fixture-gallery-1', 'fixture-gallery-2']);
    expect(JSON.stringify(zero)).not.toContain('fixture-haldi-image');

    const all = composeGuestView({ template, content, guest: guests['guestAllSections']! });
    expect(assetIds(all)).toEqual([
      'fixture-gallery-1',
      'fixture-gallery-2',
      'fixture-haldi-image',
      'fixture-sangeet-image',
      'fixture-wedding-image',
      'fixture-reception-image',
    ]);
  });

  it('ignores unknown ticks and still yields the neutral line', () => {
    const { template, content } = loadFixture();
    const payload = composeGuestView({
      template,
      content,
      guest: { firstName: 'Ghost Tick', locale: 'en', functionTicks: ['ghost', 'haldi'] },
    });
    expect(payload.functions.map((fn) => fn.id)).toEqual(['haldi']);
    expect(payload.sections.map((section) => section.id)).not.toContain('functionsEmpty');

    const unknownOnly = composeGuestView({
      template,
      content,
      guest: { firstName: 'Ghost Tick', locale: 'en', functionTicks: ['ghost'] },
    });
    expect(unknownOnly.functions).toEqual([]);
    expect(unknownOnly.sections.map((section) => section.id)).toContain('functionsEmpty');
    expect(assetIds(unknownOnly)).toEqual(['fixture-gallery-1', 'fixture-gallery-2']);
  });

  it('drops gallery images whose ceremony-bound asset is not ticked for this guest', () => {
    const { template, content } = loadFixture();
    const withCeremonyGallery = validateHostContent(template, {
      ...(JSON.parse(JSON.stringify(content)) as Json),
      gallery: [
        { assetId: 'fixture-gallery-1', alt: 'Common fixture image' },
        { assetId: 'fixture-haldi-image', alt: 'Synthetic haldi ceremony image' },
      ],
    });
    expect(withCeremonyGallery.ok).toBe(true);
    if (!withCeremonyGallery.ok) return;

    const withoutHaldi = composeGuestView({
      template,
      content: withCeremonyGallery.value,
      guest: { firstName: 'No Haldi', locale: 'en', functionTicks: ['wedding'] },
    });
    expect(withoutHaldi.gallery?.map((image) => image.assetId)).toEqual(['fixture-gallery-1']);

    const withHaldi = composeGuestView({
      template,
      content: withCeremonyGallery.value,
      guest: { firstName: 'With Haldi', locale: 'en', functionTicks: ['haldi'] },
    });
    expect(withHaldi.gallery?.map((image) => image.assetId)).toEqual([
      'fixture-gallery-1',
      'fixture-haldi-image',
    ]);
  });
});

describe('per-guest locale, name and direction hardening (TPL-ENGINE-4)', () => {
  it('matches a regional locale tag by base language and falls back otherwise', () => {
    const { template, content } = loadFixture();
    const hindi = composeGuestView({
      template,
      content,
      guest: { firstName: 'Asha', locale: 'hi-IN', functionTicks: ['wedding'] },
    });
    expect(hindi.locale).toBe('hi');
    expect(hindi.direction).toBe('ltr');
    expect(hindi.strings['cover.kicker']).toBe('आप आमंत्रित हैं');

    const marathi = composeGuestView({
      template,
      content,
      guest: { firstName: 'Sneha', locale: 'mr-IN', functionTicks: ['wedding'] },
    });
    expect(marathi.locale).toBe('mr');
    expect(marathi.strings['cover.kicker']).toBe('आपण आमंत्रित आहात');

    const french = composeGuestView({
      template,
      content,
      guest: { firstName: 'Guest', locale: 'fr-CA', functionTicks: ['wedding'] },
    });
    expect(french.locale).toBe('en');
    expect(french.direction).toBe('ltr');
  });

  it('applies the host override, keeps the source marker and falls back to the original name', () => {
    const { template, content, guests } = loadFixture();
    const overridden = composeGuestView({
      template,
      content,
      guest: guests['guestHostOverride']!,
    });
    expect(overridden.guest.name).toBe('आशा देवी');
    expect(overridden.guest.nameSource).toBe('host');
    expect(overridden.guest.salutation).toBe('Shrimati');

    const engineOnly = composeGuestView({
      template,
      content,
      guest: {
        firstName: 'Asha',
        locale: 'hi',
        functionTicks: ['haldi'],
        nameTranslations: [{ language: 'hi', text: 'आशा', source: 'engine' }],
      },
    });
    expect(engineOnly.guest.name).toBe('आशा');
    expect(engineOnly.guest.nameSource).toBe('engine');
  });
});
