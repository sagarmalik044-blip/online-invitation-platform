import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  buildThemeCss,
  composeGuestView,
  directionForLocale,
  InvitationView,
  LAUNCH_LANGUAGES,
  LAUNCH_LANGUAGE_SCRIPTS,
  parseTemplatePackage,
  renderInvitationDocument,
  RTL_LANGUAGE_BASES,
  SCRIPT_CODES,
  scriptForLocale,
  type GuestContext,
  type LaunchLanguage,
  type TemplatePackage,
} from './index.ts';
import { loadFixture, loadFixturePackageJson } from './testing.ts';

/**
 * 7 launch languages × script fonts (TPL-ENGINE-4; OD-10; FR-REN-03; FR-REN-06):
 * every launch language renders with its per-script font tokens, the right `lang`/`dir`,
 * the right string bundle and a never-blank name — for short, long, hyphenated and
 * initial-only names.
 */

type Json = Record<string, unknown>;

const SCRIPT_RANGES: Readonly<Record<string, readonly [number, number]>> = {
  devanagari: [0x0900, 0x097f],
  gujarati: [0x0a80, 0x0aff],
  bengali: [0x0980, 0x09ff],
  tamil: [0x0b80, 0x0bff],
  telugu: [0x0c00, 0x0c7f],
};

function containsScript(text: string, script: string): boolean {
  const range = SCRIPT_RANGES[script];
  if (range === undefined) return /[A-Za-z]/.test(text);
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code >= range[0] && code <= range[1]) return true;
  }
  return false;
}

const LANGUAGE_NAMES: Readonly<Record<LaunchLanguage, string>> = {
  en: 'Asha',
  hi: 'आशा',
  mr: 'आशा',
  gu: 'આશા',
  bn: 'আশা',
  ta: 'ஆஷா',
  te: 'ఆశా',
};

function guestFor(language: LaunchLanguage): GuestContext {
  return {
    firstName: 'Asha',
    salutation: 'Shri',
    locale: language,
    functionTicks: ['haldi', 'wedding'],
    nameTranslations: [{ language, text: LANGUAGE_NAMES[language], source: 'host' }],
  };
}

function textBetweenTimeTags(html: string): string {
  const match = /<time dateTime="[^"]+">([^<]*)<\/time>/.exec(html);
  return match?.[1] ?? '';
}

/** A minimal two-language template that declares an RTL language (`ur`) next to English. */
function rtlTemplate(): TemplatePackage {
  const draft = loadFixturePackageJson();
  const manifest = draft['manifest'] as Json;
  manifest['languages'] = ['en', 'ur'];
  manifest['defaultLocale'] = 'en';
  const strings = draft['strings'] as Record<string, Record<string, string>>;
  const enBundle = strings['en']!;
  draft['strings'] = { en: enBundle, ur: { ...enBundle } };
  const parsed = parseTemplatePackage(draft);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return parsed.value;
}

describe('fixture declares the seven OD-10 launch languages with script coverage', () => {
  it('declares en, hi, mr, gu, bn, ta, te and a strings bundle for each', () => {
    const { template } = loadFixture();
    expect(template.manifest.languages).toEqual(['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te']);
    expect(Object.keys(template.strings)).toEqual(['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te']);
    const referenceKeys = Object.keys(template.strings['en']!).sort();
    for (const language of LAUNCH_LANGUAGES) {
      expect(Object.keys(template.strings[language]!).sort(), language).toEqual(referenceKeys);
      expect(scriptForLocale(language), language).toBe(LAUNCH_LANGUAGE_SCRIPTS[language]);
    }
  });

  it('every string in a non-Latin bundle contains a character of its own script; English is Latin', () => {
    const { template } = loadFixture();
    for (const language of LAUNCH_LANGUAGES) {
      const script = LAUNCH_LANGUAGE_SCRIPTS[language];
      for (const [key, value] of Object.entries(template.strings[language]!)) {
        expect(containsScript(value, script), `${language} ${key}: ${value}`).toBe(true);
      }
    }
  });

  it('declares a font pair for every one of the six scripts and every non-Latin language maps to one', () => {
    const { template } = loadFixture();
    for (const script of SCRIPT_CODES) {
      const entry = template.manifest.theme.fonts.scripts?.[script];
      expect(entry, script).toBeDefined();
      expect(entry?.display, script).toBeTruthy();
      expect(entry?.body, script).toBeTruthy();
    }
  });
});

describe('directionForLocale — lang/dir for the launch languages and RTL tags', () => {
  it('all seven launch languages are ltr; RTL base languages and their regional tags are rtl', () => {
    for (const language of LAUNCH_LANGUAGES) {
      expect(directionForLocale(language), language).toBe('ltr');
      expect(directionForLocale(`${language}-IN`), language).toBe('ltr');
    }
    for (const base of RTL_LANGUAGE_BASES) {
      expect(directionForLocale(base), base).toBe('rtl');
      expect(directionForLocale(`${base}-XX`), base).toBe('rtl');
    }
    expect(directionForLocale('ur-PK')).toBe('rtl');
    expect(directionForLocale('')).toBe('ltr');
  });
});

describe('7 languages × script fonts — per-script tokens and lang/dir in the render', () => {
  for (const language of LAUNCH_LANGUAGES) {
    const script = LAUNCH_LANGUAGE_SCRIPTS[language];

    it(`renders '${language}' with the ${script} font tokens, its strings bundle and lang/dir`, () => {
      const { template, content } = loadFixture();
      const payload = composeGuestView({ template, content, guest: guestFor(language) });
      const css = buildThemeCss(payload.theme);
      const fonts = template.manifest.theme.fonts;
      const expected = fonts.scripts?.[script] ?? { display: fonts.display, body: fonts.body };

      expect(payload.locale).toBe(language);
      expect(payload.direction).toBe('ltr');
      expect(payload.theme.effectiveFonts.script).toBe(script);
      expect(payload.theme.effectiveFonts.display).toBe(expected.display ?? fonts.display);
      expect(payload.theme.effectiveFonts.body).toBe(expected.body ?? fonts.body);

      // Every declared script pair is emitted, and the effective pair is this locale's script.
      for (const code of SCRIPT_CODES) {
        const entry = fonts.scripts?.[code];
        expect(entry, code).toBeDefined();
        expect(css).toContain(`--ih-font-${code}-body:`);
      }
      expect(css).toContain(`--ih-font-body:${expected.body ?? fonts.body}`);

      const html = renderToStaticMarkup(h(InvitationView, { payload }));
      expect(html).toContain(`lang="${language}" dir="ltr"`);
      expect(html).toContain(`data-script="${script}"`);
      expect(html).toContain(template.strings[language]!['cover.kicker']!);
      expect(html).toContain(LANGUAGE_NAMES[language]);
      expect(html).toContain('Shri');
      expect(textBetweenTimeTags(html).length).toBeGreaterThan(0);
      if (language !== 'en') {
        expect(html).not.toContain('You are invited');
      }
      if (language !== 'hi') {
        expect(html).not.toContain(template.strings['hi']!['cover.kicker']!);
      }
    });

    it(`snapshots the cover + letter for '${language}' with a hyphenated name`, () => {
      const { template, content } = loadFixture();
      const payload = composeGuestView({
        template,
        content,
        guest: {
          firstName: 'Lakshmi-Narasimha',
          salutation: 'Shri',
          locale: language,
          functionTicks: ['wedding'],
          nameTranslations: [
            { language, text: `${LANGUAGE_NAMES[language]} Lakshmi-Narasimha`, source: 'host' },
          ],
        },
      });
      const sections = payload.sections.filter(
        (section) => section.id === 'cover' || section.id === 'letter',
      );
      const markup = renderToStaticMarkup(h(InvitationView, { payload: { ...payload, sections } }));
      expect(markup).toMatchSnapshot();
    });
  }
});

describe('long, short, hyphenated and initial-only names in every language', () => {
  const names = [
    'A',
    'K. R. Iyer',
    'Lakshmi-Narasimha',
    'Lakshmi-Narasimha Venkata Subramanian-Rajagopalan Iyer',
    'A'.repeat(80),
  ];

  it('renders every shape without throwing, without a literal placeholder and without a blank name', () => {
    const { template, content } = loadFixture();
    for (const language of LAUNCH_LANGUAGES) {
      for (const name of names) {
        const payload = composeGuestView({
          template,
          content,
          guest: {
            firstName: name,
            salutation: 'Shri',
            locale: language,
            functionTicks: ['wedding'],
            nameTranslations: [{ language, text: name, source: 'host' }],
          },
        });
        const html = renderToStaticMarkup(h(InvitationView, { payload }));
        expect(html, `${language} ${name}`).not.toContain('{name}');
        expect(html, `${language} ${name}`).toContain(name);
      }
    }
  });
});

describe('RTL language renders dir="rtl" in the document and on main', () => {
  it('uses the declared direction for an Urdu template', () => {
    const template = rtlTemplate();
    const { content } = loadFixture();
    const guest: GuestContext = { firstName: 'Asha', locale: 'ur', functionTicks: ['wedding'] };
    const payload = composeGuestView({ template, content, guest });
    expect(payload.locale).toBe('ur');
    expect(payload.direction).toBe('rtl');
    const markup = renderToStaticMarkup(h(InvitationView, { payload }));
    expect(markup).toContain('lang="ur" dir="rtl"');

    // The full document carries the same lang/dir on <html>.
    const doc = renderInvitationDocument({ template, content, guest });
    expect(doc).toContain('<html lang="ur" dir="rtl">');
    expect(doc).toContain('<main class="ih-inv" lang="ur" dir="rtl"');
  });
});
