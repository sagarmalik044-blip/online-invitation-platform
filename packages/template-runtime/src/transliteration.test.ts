import { describe, expect, it } from 'vitest';
import {
  composeGuestView,
  guestContextSchema,
  parseGuestContext,
  resolveGuestName,
  resolveLocale,
  type GuestContext,
} from './index.ts';
import { loadFixture } from './testing.ts';

/**
 * Transliteration hook tests (TPL-ENGINE-4; L-3; FR-GST-13; FR-REN-06;
 * AI_ARCHITECTURE §18): the runtime accepts pre-computed per-language names, the host
 * correction always wins, the fallback chain never renders blank, and the runtime itself
 * never transliterates or calls a model.
 */

describe('resolveGuestName — deterministic priority and fallbacks', () => {
  const base = { firstName: 'Asha' };

  it('prefers the host override over the engine result for the rendered language', () => {
    const resolved = resolveGuestName(
      {
        ...base,
        nameTranslations: [
          { language: 'hi', text: 'आशा', source: 'engine' },
          { language: 'hi', text: 'आशा देवी', source: 'host' },
        ],
      },
      'hi',
      'devanagari',
    );
    expect(resolved).toEqual({ text: 'आशा देवी', source: 'host' });
  });

  it('uses the engine result when there is no host override', () => {
    const resolved = resolveGuestName(
      {
        ...base,
        nameTranslations: [
          { language: 'gu', text: 'આશા', source: 'engine' },
          { language: 'hi', text: 'आशा', source: 'host' },
        ],
      },
      'gu',
      'gujarati',
    );
    expect(resolved).toEqual({ text: 'આશા', source: 'engine' });
  });

  it('matches regional tags by base language', () => {
    const resolved = resolveGuestName(
      {
        ...base,
        nameTranslations: [{ language: 'hi-IN', text: 'आशा', source: 'engine' }],
      },
      'hi',
      'devanagari',
    );
    expect(resolved).toEqual({ text: 'आशा', source: 'engine' });
  });

  it('keeps the legacy nameInScript only for a non-Latin invitation script', () => {
    expect(
      resolveGuestName({ firstName: 'Asha', nameInScript: 'आशा' }, 'hi', 'devanagari'),
    ).toEqual({
      text: 'आशा',
      source: 'nameInScript',
    });
    expect(resolveGuestName({ firstName: 'Asha', nameInScript: 'आशा' }, 'en', 'latin')).toEqual({
      text: 'Asha',
      source: 'original',
    });
    expect(resolveGuestName({ firstName: 'Asha', nameInScript: 'आशा' }, 'fr', null)).toEqual({
      text: 'Asha',
      source: 'original',
    });
  });

  it('falls back to the original name for another language and never renders blank', () => {
    expect(
      resolveGuestName(
        {
          ...base,
          nameTranslations: [{ language: 'ta', text: 'ஆஷா', source: 'host' }],
        },
        'hi',
        'devanagari',
      ),
    ).toEqual({ text: 'Asha', source: 'original' });
    expect(resolveGuestName(base, 'hi', 'devanagari')).toEqual({
      text: 'Asha',
      source: 'original',
    });
  });

  it('is deterministic and never mutates its input', () => {
    const input = {
      firstName: 'Asha',
      nameTranslations: [
        { language: 'hi', text: 'आशा', source: 'engine' as const },
        { language: 'hi', text: 'आशा देवी', source: 'host' as const },
      ],
    };
    const before = JSON.stringify(input);
    const first = resolveGuestName(input, 'hi', 'devanagari');
    const second = resolveGuestName(input, 'hi', 'devanagari');
    expect(first).toEqual(second);
    expect(JSON.stringify(input)).toBe(before);
  });
});

describe('resolveLocale — regional tags and fallback', () => {
  it('resolves exact, base-language regional tags, and falls back to the default', () => {
    const languages = ['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te'];
    expect(resolveLocale(languages, 'hi', 'en')).toBe('hi');
    expect(resolveLocale(languages, 'hi-IN', 'en')).toBe('hi');
    expect(resolveLocale(languages, 'MR-in', 'en')).toBe('mr');
    expect(resolveLocale(languages, 'en-GB', 'en')).toBe('en');
    expect(resolveLocale(languages, 'fr-CA', 'en')).toBe('en');
    expect(resolveLocale(languages, '', 'en')).toBe('en');
  });
});

describe('nameTranslations validation — zod-free parseGuestContext and zod agree', () => {
  const valid: GuestContext = {
    firstName: 'Asha',
    locale: 'hi',
    functionTicks: ['haldi'],
    nameTranslations: [
      { language: 'hi', text: 'आशा', source: 'engine' },
      { language: 'hi', text: 'आशा देवी', source: 'host' },
    ],
  };

  it('accepts a valid per-language list under both validators', () => {
    expect(parseGuestContext(valid)).toEqual(valid);
    expect(guestContextSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects malformed entries under both validators', () => {
    const invalid: unknown[] = [
      { ...valid, nameTranslations: 'hi' },
      { ...valid, nameTranslations: [{ language: 'hi', text: 'आशा' }] },
      { ...valid, nameTranslations: [{ language: 'hi', text: 'आशा', source: 'ai' }] },
      { ...valid, nameTranslations: [{ language: 'hi', text: 'आशा', source: 'host', extra: 1 }] },
      { ...valid, nameTranslations: [{ language: '', text: 'आशा', source: 'host' }] },
      { ...valid, nameTranslations: [{ language: 'hi', text: '   ', source: 'host' }] },
      {
        ...valid,
        nameTranslations: [{ language: 'hi', text: 'आशा', source: 'host' }],
        firstName: '   ',
      },
      { ...valid, firstName: '   ' },
      { ...valid, nameInScript: '  ' },
      {
        ...valid,
        nameTranslations: [
          { language: 'hi', text: 'आशा', source: 'host' },
          { language: 'HI', text: 'आशा 2', source: 'host' },
        ],
      },
      {
        ...valid,
        nameTranslations: Array.from({ length: 15 }, (_, i) => ({
          language: `l${i}`,
          text: 'नाम',
          source: 'engine',
        })),
      },
    ];
    for (const value of invalid) {
      expect(() => parseGuestContext(value), JSON.stringify(value)).toThrow(TypeError);
      expect(guestContextSchema.safeParse(value).success, JSON.stringify(value)).toBe(false);
    }
  });
});

describe('composeGuestView — name, salutation, locale and per-language forms', () => {
  it('renders the host override from the fixture guest and marks its source', () => {
    const { template, content, guests } = loadFixture();
    const payload = composeGuestView({ template, content, guest: guests['guestHostOverride']! });
    expect(payload.locale).toBe('hi');
    expect(payload.guest.name).toBe('आशा देवी');
    expect(payload.guest.nameSource).toBe('host');
    expect(payload.guest.firstName).toBe('Asha');
    expect(payload.guest.salutation).toBe('Shrimati');
  });

  it('picks the rendered locale, not the guest request order, for the name and strings', () => {
    const { template, content } = loadFixture();
    const guest: GuestContext = {
      firstName: 'Asha',
      locale: 'hi-IN',
      functionTicks: ['haldi'],
      nameTranslations: [
        { language: 'mr', text: 'आशा मराठी', source: 'host' },
        { language: 'hi', text: 'आशा हिंदी', source: 'host' },
      ],
    };
    const payload = composeGuestView({ template, content, guest });
    expect(payload.locale).toBe('hi');
    expect(payload.guest.name).toBe('आशा हिंदी');
    expect(payload.guest.nameSource).toBe('host');
    expect(payload.strings['cover.kicker']).toBe('आप आमंत्रित हैं');
  });

  it('takes the engine result when only it exists and falls back to firstName otherwise', () => {
    const { template, content } = loadFixture();
    const engineOnly = composeGuestView({
      template,
      content,
      guest: {
        firstName: 'Asha',
        locale: 'mr',
        functionTicks: ['wedding'],
        nameTranslations: [{ language: 'mr', text: 'आशा', source: 'engine' }],
      },
    });
    expect(engineOnly.guest.name).toBe('आशा');
    expect(engineOnly.guest.nameSource).toBe('engine');

    const original = composeGuestView({
      template,
      content,
      guest: {
        firstName: 'Asha',
        locale: 'ta',
        nameInScript: 'ஆஷா',
        functionTicks: ['wedding'],
      },
    });
    expect(original.locale).toBe('ta');
    expect(original.guest.name).toBe('ஆஷா');
    expect(original.guest.nameSource).toBe('nameInScript');

    const latin = composeGuestView({
      template,
      content,
      guest: { firstName: 'Asha', locale: 'en', nameInScript: 'आशा', functionTicks: ['wedding'] },
    });
    expect(latin.guest.name).toBe('Asha');
    expect(latin.guest.nameSource).toBe('original');
  });
});
