import { describe, expect, it } from 'vitest';
import {
  buildLookCss,
  buildThemeCss,
  composeGuestView,
  geometrySchema,
  LAUNCH_LANGUAGES,
  LAUNCH_LANGUAGE_SCRIPTS,
  motionSchema,
  parseTemplatePackage,
  SCRIPT_CODES,
  scriptForLocale,
  themeSchema,
  THEME_TOKENS_VERSION,
  type ThemeTokens,
} from './index.ts';
import { loadFixture, loadFixturePackageJson } from './testing.ts';

/**
 * Theme tokens v1 tests (TPL-ENGINE-2): palette roles, fonts per script for the seven
 * launch languages (OD-10), geometry/spacing tokens and motion presets with an explicit
 * `prefers-reduced-motion` value — all data, emitted as CSS custom properties (R-1).
 */

type Json = Record<string, unknown>;

function fixtureTheme(): ThemeTokens {
  const parsed = parseTemplatePackage(loadFixturePackageJson());
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return parsed.value.manifest.theme;
}

describe('launch languages and scripts (OD-10, FR-REN-03)', () => {
  it('maps the seven launch languages to their six scripts', () => {
    expect([...LAUNCH_LANGUAGES]).toEqual(['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te']);
    expect([...SCRIPT_CODES]).toEqual([
      'latin',
      'devanagari',
      'gujarati',
      'bengali',
      'tamil',
      'telugu',
    ]);
    expect(LAUNCH_LANGUAGE_SCRIPTS).toEqual({
      en: 'latin',
      hi: 'devanagari',
      mr: 'devanagari',
      gu: 'gujarati',
      bn: 'bengali',
      ta: 'tamil',
      te: 'telugu',
    });
  });

  it('resolves BCP-47 locales (with or without region) and returns null for non-launch languages', () => {
    expect(scriptForLocale('en')).toBe('latin');
    expect(scriptForLocale('en-GB')).toBe('latin');
    expect(scriptForLocale('hi')).toBe('devanagari');
    expect(scriptForLocale('mr-IN')).toBe('devanagari');
    expect(scriptForLocale('gu')).toBe('gujarati');
    expect(scriptForLocale('bn')).toBe('bengali');
    expect(scriptForLocale('ta')).toBe('tamil');
    expect(scriptForLocale('te')).toBe('telugu');
    expect(scriptForLocale('fr')).toBeNull();
    expect(scriptForLocale('')).toBeNull();
  });
});

describe('theme tokens v1 schema', () => {
  it('the fixture theme is v1 and carries palette, fonts, geometry and motion', () => {
    const theme = fixtureTheme();
    expect(THEME_TOKENS_VERSION).toBe('1');
    expect(theme.tokensVersion).toBe('1');
    expect(theme.palette.accent).toBe('#59262f');
    expect(theme.fonts.scripts?.devanagari?.body).toContain('Noto Sans Devanagari');
    expect(theme.geometry.maxWidthRem).toBe(44);
    expect(theme.motion.presets.reveal.durationMs).toBe(450);
    expect(theme.motion.reducedMotion).toEqual({ mode: 'static', durationMs: 0 });
  });

  it('rejects an old theme without tokensVersion and a wrong version', () => {
    const theme = JSON.parse(JSON.stringify(fixtureTheme())) as Json;
    delete theme['tokensVersion'];
    expect(themeSchema.safeParse(theme).success).toBe(false);
    theme['tokensVersion'] = '2';
    expect(themeSchema.safeParse(theme).success).toBe(false);
  });

  it('accepts font pairs for all six scripts and requires both display and body in a script entry', () => {
    const theme = JSON.parse(JSON.stringify(fixtureTheme())) as Json;
    const fonts = theme['fonts'] as Json;
    const scripts: Json = {};
    for (const script of SCRIPT_CODES) {
      scripts[script] = { display: 'Serif Face', body: 'Sans Face' };
    }
    fonts['scripts'] = scripts;
    expect(themeSchema.safeParse(theme).success).toBe(true);

    scripts['devanagari'] = {};
    expect(themeSchema.safeParse(theme).success).toBe(false);
    // TPL-ENGINE-2R F4: a body-only or display-only entry would fall back to the Latin base
    // face for the missing role, so both faces are required.
    scripts['devanagari'] = { body: 'Sans Face' };
    expect(themeSchema.safeParse(theme).success).toBe(false);
    scripts['devanagari'] = { display: 'Serif Face' };
    expect(themeSchema.safeParse(theme).success).toBe(false);
    scripts['devanagari'] = { body: 'Bad; } body{display:none' };
    expect(themeSchema.safeParse(theme).success).toBe(false);
  });

  it('requires a non-Latin script font pair for every non-Latin language a template declares', () => {
    const draft = loadFixturePackageJson();
    const manifest = draft['manifest'] as Json;
    const theme = manifest['theme'] as Json;
    delete (theme['fonts'] as Json)['scripts'];
    const missing = parseTemplatePackage(draft);
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      const issue = missing.issues.find((candidate) =>
        candidate.path.startsWith('manifest.theme.fonts.scripts'),
      );
      expect(issue?.path).toBe('manifest.theme.fonts.scripts.devanagari');
      expect(issue?.message).toContain('hi');
    }

    // A language outside the OD-10 table needs no script font (base fonts apply).
    const french = loadFixturePackageJson();
    const frenchManifest = french['manifest'] as Json;
    frenchManifest['languages'] = ['en', 'fr'];
    frenchManifest['defaultLocale'] = 'en';
    const strings = french['strings'] as Record<string, Record<string, string>>;
    const enBundle = strings['en']!;
    french['strings'] = { en: enBundle, fr: { ...enBundle } };
    const frenchTheme = frenchManifest['theme'] as Json;
    delete (frenchTheme['fonts'] as Json)['scripts'];
    expect(parseTemplatePackage(french).ok).toBe(true);
  });

  it('geometry tokens enforce a non-decreasing scale and sane bounds', () => {
    expect(geometrySchema.safeParse(fixtureTheme().geometry).success).toBe(true);
    const badSpace = JSON.parse(JSON.stringify(fixtureTheme().geometry)) as Json;
    (badSpace['spaceRem'] as Json)['md'] = 0.1;
    expect(geometrySchema.safeParse(badSpace).success).toBe(false);
    const badRadius = JSON.parse(JSON.stringify(fixtureTheme().geometry)) as Json;
    (badRadius['radiusRem'] as Json)['lg'] = 0.1;
    expect(geometrySchema.safeParse(badRadius).success).toBe(false);
    const tooWide = JSON.parse(JSON.stringify(fixtureTheme().geometry)) as Json;
    tooWide['maxWidthRem'] = 500;
    expect(geometrySchema.safeParse(tooWide).success).toBe(false);
  });

  it('motion presets enforce ordering and the static reduced-motion rule', () => {
    expect(motionSchema.safeParse(fixtureTheme().motion).success).toBe(true);

    const badOrder = JSON.parse(JSON.stringify(fixtureTheme().motion)) as Json;
    (badOrder['durationsMs'] as Json)['fast'] = 900;
    expect(motionSchema.safeParse(badOrder).success).toBe(false);

    const badStatic = JSON.parse(JSON.stringify(fixtureTheme().motion)) as Json;
    badStatic['reducedMotion'] = { mode: 'static', durationMs: 100 };
    expect(motionSchema.safeParse(badStatic).success).toBe(false);

    const minimal = JSON.parse(JSON.stringify(fixtureTheme().motion)) as Json;
    minimal['reducedMotion'] = { mode: 'minimal', durationMs: 120 };
    expect(motionSchema.safeParse(minimal).success).toBe(true);

    const badEasing = JSON.parse(JSON.stringify(fixtureTheme().motion)) as Json;
    badEasing['easing'] = 'ease; } body { display: none';
    expect(motionSchema.safeParse(badEasing).success).toBe(false);
  });
});

describe('theme tokens render as CSS custom properties (R-1)', () => {
  it('emits geometry, motion and script font tokens', () => {
    const { template, content, guests } = loadFixture();
    const payload = composeGuestView({
      template,
      content,
      guest: guests['guestAllSections']!,
    });
    const css = buildThemeCss(payload.theme);

    expect(css).toContain('--ih-max-width:44rem');
    expect(css).toContain('--ih-space-xs:0.25rem');
    expect(css).toContain('--ih-space-lg:1.5rem');
    expect(css).toContain('--ih-radius-md:0.5rem');
    expect(css).toContain('--ih-motion-easing:cubic-bezier(0.4, 0, 0.2, 1)');
    expect(css).toContain('--ih-motion-duration-fast:150ms');
    expect(css).toContain('--ih-motion-reveal-ms:450ms');
    expect(css).toContain('--ih-motion-scratch-ms:500ms');
    expect(css).toContain("--ih-font-devanagari-body:'Noto Sans Devanagari'");
    expect(css).toContain('--ih-font-body:Verdana, Arial, sans-serif');
    expect(css).toContain("--ih-font-display:Georgia, 'Times New Roman', serif");
    // Every rule is closed: a missing brace would swallow the reduced-motion block.
    expect(css.split('{').length).toBe(css.split('}').length);
    expect(
      css.endsWith(
        '.ih-inv[data-tier="static"] *{animation:none!important;transition:none!important}',
      ),
    ).toBe(true);
  });

  it('collapses motion tokens under prefers-reduced-motion and on the static tier', () => {
    const { template, content, guests } = loadFixture();
    const payload = composeGuestView({
      template,
      content,
      guest: guests['guestAllSections']!,
    });
    const css = buildThemeCss(payload.theme);
    const mediaStart = css.indexOf('@media (prefers-reduced-motion: reduce)');
    expect(mediaStart).toBeGreaterThan(-1);
    const mediaBlock = css.slice(mediaStart);
    expect(mediaBlock).toContain('--ih-motion-reveal-ms:0ms');
    expect(mediaBlock).toContain('--ih-motion-scroll-ms:0ms');
    expect(mediaBlock).toContain('animation:none!important');
    expect(mediaBlock).toContain('.ih-inv *{animation:none!important;transition:none!important}');
    expect(css).toContain('.ih-inv[data-tier="static"]');
    expect(css).toContain(
      '.ih-inv[data-tier="static"] *{animation:none!important;transition:none!important}',
    );
  });

  it('uses the template reducedMotion value for a minimal reduced-motion preset, and still collapses every animation', () => {
    const draft = loadFixturePackageJson();
    const manifest = draft['manifest'] as Json;
    const motion = (manifest['theme'] as Json)['motion'] as Json;
    motion['reducedMotion'] = { mode: 'minimal', durationMs: 120 };
    const parsed = parseTemplatePackage(draft);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const { content, guests } = loadFixture();
    const payload = composeGuestView({
      template: parsed.value,
      content,
      guest: guests['guestAllSections']!,
    });
    const css = buildThemeCss(payload.theme);
    const mediaStart = css.indexOf('@media (prefers-reduced-motion: reduce)');
    const mediaBlock = css.slice(mediaStart);
    expect(mediaBlock).toContain('--ih-motion-reveal-ms:120ms');
    expect(mediaBlock).toContain('--ih-motion-cover-ms:120ms');
    expect(mediaBlock).not.toContain('--ih-motion-reveal-ms:450ms');
    expect(mediaBlock).toContain('animation:none!important');
  });

  it('switches the effective font pair to the guest locale script', () => {
    const { template, content, guests } = loadFixture();
    const hindi = composeGuestView({ template, content, guest: guests['guestHindiHaldi']! });
    expect(hindi.theme.effectiveFonts.script).toBe('devanagari');
    expect(hindi.theme.effectiveFonts.body).toBe(
      "'Noto Sans Devanagari', 'Nirmala UI', sans-serif",
    );
    expect(hindi.theme.effectiveFonts.display).toBe("'Noto Serif Devanagari', 'Nirmala UI', serif");
    const css = buildThemeCss(hindi.theme);
    expect(css).toContain("--ih-font-body:'Noto Sans Devanagari', 'Nirmala UI', sans-serif");
    expect(css).toContain("--ih-font-devanagari-display:'Noto Serif Devanagari'");

    const english = composeGuestView({
      template,
      content,
      guest: guests['guestAllSections']!,
    });
    expect(english.theme.effectiveFonts.script).toBe('latin');
    expect(english.theme.effectiveFonts.body).toBe('Verdana, Arial, sans-serif');
  });

  it('changes with the template data alone: geometry and motion values are tokens, not renderer code', () => {
    const draft = loadFixturePackageJson();
    const manifest = draft['manifest'] as Json;
    const theme = manifest['theme'] as Json;
    (theme['geometry'] as Json)['maxWidthRem'] = 50;
    ((theme['motion'] as Json)['presets'] as Json)['reveal'] = { durationMs: 777 };
    const parsed = parseTemplatePackage(draft);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const { content, guests } = loadFixture();
    const payload = composeGuestView({
      template: parsed.value,
      content,
      guest: guests['guestAllSections']!,
    });
    const css = buildThemeCss(payload.theme);
    expect(css).toContain('--ih-max-width:50rem');
    expect(css).toContain('--ih-motion-reveal-ms:777ms');
  });

  it('emits every preset delay and easing token, and collapses delays under reduced motion (TPL-ENGINE-2R F3)', () => {
    const draft = loadFixturePackageJson();
    const manifest = draft['manifest'] as Json;
    const motion = (manifest['theme'] as Json)['motion'] as Json;
    const reveal = (motion['presets'] as Json)['reveal'] as Json;
    reveal['delayMs'] = 300;
    reveal['easing'] = 'linear';
    const parsed = parseTemplatePackage(draft);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const { content, guests } = loadFixture();
    const payload = composeGuestView({
      template: parsed.value,
      content,
      guest: guests['guestAllSections']!,
    });
    const css = buildThemeCss(payload.theme);
    expect(css).toContain('--ih-motion-reveal-ms:450ms');
    expect(css).toContain('--ih-motion-reveal-delay:300ms');
    expect(css).toContain('--ih-motion-reveal-easing:linear');
    // Presets without their own delay/easing fall back to 0ms and the theme easing.
    expect(css).toContain('--ih-motion-cover-delay:0ms');
    expect(css).toContain('--ih-motion-cover-easing:cubic-bezier(0.4, 0, 0.2, 1)');

    // Reduced motion collapses the delay to 0ms alongside the duration.
    const mediaStart = css.indexOf('@media (prefers-reduced-motion: reduce)');
    const mediaBlock = css.slice(mediaStart, css.indexOf('.ih-inv[data-tier="static"]'));
    expect(mediaStart).toBeGreaterThan(-1);
    expect(mediaBlock).toContain('--ih-motion-reveal-ms:0ms');
    expect(mediaBlock).toContain('--ih-motion-reveal-delay:0ms');
    expect(mediaBlock).not.toContain('--ih-motion-reveal-delay:300ms');
  });

  it('base sections are static and only the gate cover and royal hero looks animate (TPL-ENGINE-2R F2)', () => {
    const { template, content, guests } = loadFixture();
    const payload = composeGuestView({
      template,
      content,
      guest: guests['guestAllSections']!,
    });

    // A look-less page has no @keyframes; its only `animation:` declarations are the
    // reduced-motion blocks' `animation:none!important` switches.
    const plainCss = buildThemeCss(payload.theme);
    expect(plainCss).not.toContain('@keyframes');
    expect(plainCss).not.toMatch(/animation:(?!none!important)/);

    // The two registered looks that animate use our own keyframes; the other four looks and
    // every base section stay static (registry reduced-motion notes say so).
    const gateAndRoyal = buildLookCss(['cover:gate', 'hero:royal']);
    expect(gateAndRoyal).toContain('@keyframes ih-gate-dust');
    expect(gateAndRoyal).toContain('@keyframes ih-royal-fall');
    for (const key of ['cover:keyhole', 'cover:deco', 'hero:keyhole', 'hero:deco']) {
      const lookCss = buildLookCss([key]);
      expect(lookCss, key).not.toContain('@keyframes');
      expect(lookCss, key).not.toMatch(/animation:(?!none!important)/);
    }

    // Look CSS is appended after the reduced-motion media block; the `!important` in that
    // block still wins over the look's normal `animation:` declaration.
    const fullCss = buildThemeCss(payload.theme, ['cover:gate', 'hero:royal']);
    const mediaStart = fullCss.indexOf('@media (prefers-reduced-motion: reduce)');
    const mediaBlock = fullCss.slice(mediaStart, fullCss.indexOf('.ih-inv[data-tier="static"]'));
    expect(mediaBlock).toContain(
      '.ih-inv,.ih-inv *{animation:none!important;transition:none!important}',
    );
  });
});
