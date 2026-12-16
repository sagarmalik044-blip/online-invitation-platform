import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { intakeTemplateAssets } from './asset-intake.ts';
import { NOT_LICENCE_CLEAN_NOTE, parseTemplatePackage, type TemplatePackage } from './contract.ts';
import { validateHostContent, type HostContent } from './content.ts';
import { applyHostEdit, createHostDraft, etagForRevision } from './customise.ts';
import { composeGuestView, type GuestContext } from './guest.ts';
import { evaluateLicenceGate } from './licence-gate.ts';
import { buildLookCss, lookKeysOf, sectionDefinitionFor } from './index.ts';
import { runTemplateQa } from './qa-matrix.ts';
import { renderInvitationDocument } from './server.ts';

/**
 * TPL-COPY-1 — the copied-template packages (`templates/<id>/`): OD-35 copy path,
 * local/prototype only. These tests pin the facts that keep the copies safe:
 *
 *  - every package parses under the strict contract (data, never code);
 *  - every asset file on disk matches the manifest content hash and byte count
 *    (content-addressed art — §4.3 step 4);
 *  - every asset carries the OD-35 licence row and the "not licence-clean" note;
 *  - the licence gate allows `local_prototype` and BLOCKS `public_launch` for each row
 *    (the "not publishable to public" flag, checked by a rule, not a promise);
 *  - the asset intake pipeline accepts the packages and emits the DB-contract rows;
 *  - the deterministic QA matrix runs PASSED in local mode;
 *  - host edits (names, date, colour variation, sections on/off) and the per-guest
 *    composition (own name, ticked-only functions/ceremony assets) render through the
 *    one renderer, including the second language (hi) and the art layer.
 */

const COPIES_DIR = new URL('../../../templates/', import.meta.url);
const SLUGS = [
  'invitima-royal-gateway',
  'loveinvite-chateau-keyhole',
  'taptopromise-midnight-royale',
] as const;

interface CopySet {
  readonly slug: string;
  readonly template: TemplatePackage;
  readonly content: HostContent;
  readonly guests: Readonly<Record<string, GuestContext>>;
}

function loadCopy(slug: string): CopySet {
  const dir = new URL(`${slug}/`, COPIES_DIR);
  const packageJson = JSON.parse(
    readFileSync(new URL('template.package.json', dir), 'utf8'),
  ) as unknown;
  const parsed = parseTemplatePackage(packageJson);
  if (!parsed.ok) {
    throw new Error(`${slug}: package invalid — ${JSON.stringify(parsed.issues)}`);
  }
  const contentJson = JSON.parse(
    readFileSync(new URL('examples/content.json', dir), 'utf8'),
  ) as unknown;
  const content = validateHostContent(parsed.value, contentJson);
  if (!content.ok) {
    throw new Error(`${slug}: content invalid — ${JSON.stringify(content.issues)}`);
  }
  const guests = JSON.parse(readFileSync(new URL('examples/guests.json', dir), 'utf8')) as Record<
    string,
    GuestContext
  >;
  return { slug, template: parsed.value, content: content.value, guests };
}

const COPIES = SLUGS.map((slug) => loadCopy(slug));

function guestFor(copy: CopySet, name: string): GuestContext {
  const guest = copy.guests[name];
  if (guest === undefined) throw new Error(`${copy.slug}: example guest '${name}' missing`);
  return guest;
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** contentHash → file URL for the art layer (the caller-side resolver, P6-08's job). */
function assetUrlsFor(copy: CopySet, prefix = 'assets/'): Readonly<Record<string, string>> {
  const urls: Record<string, string> = {};
  for (const asset of copy.template.manifest.assets) {
    const ext = asset.mime === 'image/jpeg' ? 'jpg' : asset.mime.split('/')[1];
    urls[asset.contentHash] = `${prefix}${asset.id}.${ext}`;
  }
  return urls;
}

describe('TPL-COPY-1 copied template packages (OD-35, local-only)', () => {
  test('all three packages parse under the strict contract', () => {
    expect(COPIES).toHaveLength(3);
    for (const copy of COPIES) {
      const { manifest } = copy.template;
      expect(manifest.kind).toBe('web2d');
      expect(manifest.languages).toEqual(['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te']);
      expect(manifest.defaultLocale).toBe('en');
      expect(manifest.music.defaultTrackId).toBeNull();
      expect(manifest.sections.length).toBeGreaterThanOrEqual(10);
      expect(manifest.assets.length).toBeGreaterThanOrEqual(4);
      // every role names a real section and ceremony roles carry their kind
      for (const asset of manifest.assets) {
        if (asset.role === undefined) continue;
        expect(manifest.sections.some((s) => s.id === asset.role)).toBe(true);
        if (asset.role === 'ceremonyCard' || asset.role === 'ceremonyScroll') {
          expect(asset.ceremonyKind).toBeTruthy();
        }
      }
    }
  });

  test('every asset file on disk matches the manifest content hash and bytes', () => {
    let checked = 0;
    for (const copy of COPIES) {
      const dir = new URL(`${copy.slug}/assets/`, COPIES_DIR);
      const files = new Set(readdirSync(dir));
      for (const asset of copy.template.manifest.assets) {
        const ext = asset.mime === 'image/jpeg' ? 'jpg' : asset.mime.split('/')[1];
        const candidate = `${asset.id}.${ext}`;
        expect(files.has(candidate), `${copy.slug}/${candidate}`).toBe(true);
        const bytes = readFileSync(new URL(candidate, dir));
        expect(bytes.length).toBe(asset.bytes);
        expect(createHash('sha256').update(bytes).digest('hex')).toBe(asset.contentHash);
        checked += 1;
      }
    }
    expect(checked).toBe(35);
  });

  test('every asset carries the OD-35 licence row with the not-licence-clean note', () => {
    for (const copy of COPIES) {
      for (const asset of copy.template.manifest.assets) {
        expect(asset.licence?.state).toBe('third_party_authorised');
        expect(asset.licence?.source.startsWith('https://')).toBe(true);
        expect(NOT_LICENCE_CLEAN_NOTE.test(asset.licence?.allowedUse ?? '')).toBe(true);
      }
    }
  });

  test('licence gate: local prototype allowed, public launch blocked per asset', () => {
    for (const copy of COPIES) {
      const local = evaluateLicenceGate({
        template: copy.template,
        mode: 'local_prototype',
        asOf: '2026-12-15',
      });
      expect(local.ok).toBe(true);
      expect(local.checkedAssets).toBe(copy.template.manifest.assets.length);
      expect(local.findings.every((f) => f.severity === 'INFO')).toBe(true);
      expect(local.findings.every((f) => f.code === 'LICENCE_THIRD_PARTY_LOCAL_ONLY')).toBe(true);

      const publicLaunch = evaluateLicenceGate({
        template: copy.template,
        mode: 'public_launch',
        asOf: '2026-12-15',
      });
      expect(publicLaunch.ok).toBe(false);
      expect(
        publicLaunch.findings.every(
          (f) => f.severity === 'BLOCKER' && f.code === 'LICENCE_STATE_NOT_ALLOWED',
        ),
      ).toBe(true);
    }
  });

  test('asset intake accepts the packages and emits the DB-contract rows', async () => {
    for (const copy of COPIES) {
      const files = copy.template.manifest.assets.map((asset) => {
        const ext = asset.mime === 'image/jpeg' ? 'jpg' : asset.mime.split('/')[1];
        return {
          assetId: asset.id,
          bytes: readFileSync(new URL(`${copy.slug}/assets/${asset.id}.${ext}`, COPIES_DIR)),
        };
      });
      const scanned: string[] = [];
      const result = await intakeTemplateAssets({
        package: copy.template,
        files,
        scan: (request) => {
          scanned.push(`${request.assetId}:${request.sha256 === sha256Hex(request.bytes)}`);
          return { clean: true, scanner: 'test-scanner' };
        },
      });
      expect(result.ok, result.ok ? '' : JSON.stringify(result.issues)).toBe(true);
      if (!result.ok) return;
      const value = result.value;
      expect(value.templateAssets).toHaveLength(copy.template.manifest.assets.length);
      for (const row of value.templateAssets) {
        expect(row.storageKey).toBe(`assets/sha256/${row.contentHash}`);
        expect(row.clearanceState).toBe('third_party_authorised');
      }
      expect(value.licenses.every((row) => row.clearanceState === 'third_party_authorised')).toBe(
        true,
      );
      expect(scanned).toHaveLength(copy.template.manifest.assets.length);
    }
  });

  test(
    'the deterministic QA matrix runs; only the recorded perf limits fail',
    { timeout: 30_000 },
    () => {
      // The engine matrix measures the honest limits of the exact copied art: the slow-3g
      // pre-interaction transfer budget (600 KB / 15 s, NFR-PF-05) is exceeded by the
      // reference art's byte size, and the licence rows are INFO local-only rows. The run
      // is therefore FAILED — these templates are not publishable until ART-2 art or
      // compression. This test pins that the findings are exactly those two kinds (the
      // engine checks pass), and that no finding hides behind an untested dimension.
      const statuses: string[] = [];
      for (const copy of COPIES) {
        const result = runTemplateQa({
          template: copy.template,
          content: copy.content,
          mode: 'local_prototype',
          asOf: '2026-12-15',
          measurements: { guestJsGzipBytes: 19_572 },
        });
        statuses.push(result.run.status);
        expect(result.run.status === 'FAILED' || result.run.status === 'PASSED').toBe(true);
        for (const finding of result.findings) {
          const known =
            finding.checkType === 'licence' ||
            (finding.checkType === 'perf_budget' && finding.severity === 'BLOCKER');
          expect(known, JSON.stringify(finding)).toBe(true);
        }
        expect(result.run.matrix.cells.length).toBeGreaterThan(0);
      }
      // The exact copied art exceeds the slow-3g budget for the two image-heavy templates
      // (FAILED) and fits it for the 4-asset midnight template (PASSED) — the engine
      // measures the real difference instead of flattening it.
      expect(statuses).toContain('FAILED');
      expect(statuses).toContain('PASSED');
    },
  );

  test('host edits: names, date, colour variation, sections on/off render through the renderer', () => {
    for (const copy of COPIES) {
      const created = createHostDraft(copy.template, copy.content);
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      const variationId = copy.template.manifest.variations[1]?.id;
      if (variationId === undefined) throw new Error(`${copy.slug}: no second variation`);
      const hidable = copy.slug === 'loveinvite-chateau-keyhole' ? 'letter' : 'scratchReveal';
      const edited = applyHostEdit({
        template: copy.template,
        draft: created.draft,
        ifMatch: etagForRevision(created.draft.revision),
        patch: {
          couple: { bride: { name: 'Edited Bride' }, groom: { name: 'Edited Groom' } },
          event: {
            title: 'Edited Celebration',
            date: { local: '2028-05-20T18:00', timeZone: 'Asia/Kolkata' },
          },
          variation: variationId,
          sections: { hidden: [hidable] },
        },
      });
      expect(
        edited.ok,
        edited.ok ? '' : 'issues' in edited ? JSON.stringify(edited.issues) : edited.code,
      ).toBe(true);
      if (!edited.ok) return;
      expect(edited.draft.revision).toBe(1);

      const html = renderInvitationDocument({
        template: copy.template,
        content: edited.draft.content,
        guest: guestFor(copy, 'guest-en'),
        assetUrls: assetUrlsFor(copy),
      });
      expect(html).toContain('Edited Bride');
      expect(html).toContain('Edited Groom');
      expect(html).toContain('Edited Celebration');
      expect(html).not.toContain(copy.content.couple.bride.name);
      expect(html).not.toContain(`data-section="${hidable}"`);
      expect(html).toContain(`data-variation="${variationId}"`);
    }
  });

  test('second language: a hi guest renders the hi bundle with lang and dir', () => {
    for (const copy of COPIES) {
      const html = renderInvitationDocument({
        template: copy.template,
        content: copy.content,
        guest: guestFor(copy, 'guest-hi'),
        assetUrls: assetUrlsFor(copy),
      });
      expect(html).toContain('lang="hi"');
      expect(html).toContain('dir="ltr"');
      // Probe the first rendered string of the template's hi bundle (a look string key
      // that has no placeholder) — every template renders at least one.
      const hi = copy.template.strings['hi'] ?? {};
      let probe: string | undefined;
      for (const section of copy.template.manifest.sections) {
        for (const key of sectionDefinitionFor(section).stringKeys) {
          const value = hi[key];
          if (value !== undefined && value.length > 3 && !value.includes('{')) {
            probe = value;
            break;
          }
        }
        if (probe !== undefined) break;
      }
      expect(probe, copy.slug).toBeDefined();
      expect(html).toContain(probe ?? '');
    }
  });

  test('per-guest composition: ticked-only functions, sections and ceremony assets', () => {
    for (const copy of COPIES) {
      const single = guestFor(copy, 'guest-ceremony-only');
      const tickedKinds = new Set(
        copy.content.functions
          .filter((fn) => single.functionTicks.includes(fn.id))
          .map((fn) => fn.kind),
      );
      const payload = composeGuestView({
        template: copy.template,
        content: copy.content,
        guest: single,
      });

      // ticked-only functions and ceremony sections
      expect(payload.functions.map((fn) => fn.id)).toEqual([...single.functionTicks]);
      expect(
        payload.sections
          .filter((s) => s.ceremonyKind !== undefined)
          .every((s) => s.ceremonyKind !== undefined && tickedKinds.has(s.ceremonyKind)),
      ).toBe(true);
      // unticked ceremony assets never reach the payload
      for (const asset of payload.assets) {
        if (asset.ceremonyKind !== undefined)
          expect(tickedKinds.has(asset.ceremonyKind)).toBe(true);
      }
      // own name present, unticked function data absent from the rendered page
      const urls = assetUrlsFor(copy);
      const html = renderInvitationDocument({
        template: copy.template,
        content: copy.content,
        guest: single,
        assetUrls: urls,
      });
      expect(html).toContain(single.firstName);
      for (const fn of copy.content.functions) {
        if (!single.functionTicks.includes(fn.id)) {
          expect(html).not.toContain(fn.name);
        }
      }
    }
  });

  test('zero ticks renders the engine-injected functionsEmpty section', () => {
    for (const copy of COPIES) {
      const html = renderInvitationDocument({
        template: copy.template,
        content: copy.content,
        guest: guestFor(copy, 'guest-zero'),
      });
      expect(html).toContain('data-section="functionsEmpty"');
      const none = copy.template.strings['en']?.['functions.none'];
      if (none === undefined) throw new Error(`${copy.slug}: functions.none missing`);
      expect(html).toContain(none);
    }
  });

  test('the art layer paints only when the caller resolves asset URLs', () => {
    for (const copy of COPIES) {
      const withArt = renderInvitationDocument({
        template: copy.template,
        content: copy.content,
        guest: guestFor(copy, 'guest-en'),
        assetUrls: assetUrlsFor(copy),
      });
      expect(withArt).toContain('class="ih-section ih-has-art"');
      expect(withArt).toContain('class="ih-art"');
      if (copy.template.manifest.sections.some((s) => s.id === 'gallery')) {
        expect(withArt).toContain('class="ih-gallery-img"');
      }

      const withoutArt = renderInvitationDocument({
        template: copy.template,
        content: copy.content,
        guest: guestFor(copy, 'guest-en'),
      });
      expect(withoutArt).not.toContain('class="ih-section ih-has-art"');
      expect(withoutArt).not.toContain('class="ih-gallery-img"');
      // the placeholder remains accessible without URLs
      if (copy.template.manifest.sections.some((s) => s.id === 'gallery')) {
        expect(withoutArt).toContain('data-asset-id=');
      }
    }
  });

  test('art role rules reject duplicates and mismatched ceremony kinds', () => {
    const base = structuredClone(
      JSON.parse(
        readFileSync(new URL('invitima-royal-gateway/template.package.json', COPIES_DIR), 'utf8'),
      ) as Record<string, unknown>,
    );
    const assets = (base.manifest as Record<string, unknown>)['assets'] as Array<
      Record<string, unknown>
    >;

    const duplicate = structuredClone(base);
    (duplicate.manifest as Record<string, unknown>)['assets'] = [
      ...assets,
      { ...assets[0], id: 'duplicate-cover-art' },
    ];
    const duplicateResult = parseTemplatePackage(duplicate);
    expect(duplicateResult.ok).toBe(false);
    if (!duplicateResult.ok) {
      expect(duplicateResult.issues.some((i) => i.path.includes('role'))).toBe(true);
    }

    const noKind = structuredClone(base);
    (noKind.manifest as Record<string, unknown>)['assets'] = [
      ...assets,
      {
        id: 'orphan-ceremony-art',
        kind: 'image',
        contentHash: 'a'.repeat(64),
        mime: 'image/webp',
        bytes: 100,
        role: 'ceremonyCard',
        licence: {
          state: 'third_party_authorised',
          source: 'https://example.com/x',
          allowedUse: 'not licence-clean (test)',
        },
      },
    ];
    const noKindResult = parseTemplatePackage(noKind);
    expect(noKindResult.ok).toBe(false);
    if (!noKindResult.ok) {
      expect(noKindResult.issues.some((i) => i.path.includes('role'))).toBe(true);
    }

    const nonCeremonyWithKind = structuredClone(base);
    (nonCeremonyWithKind.manifest as Record<string, unknown>)['assets'] = [
      ...assets,
      {
        id: 'misbound-art',
        kind: 'image',
        contentHash: 'b'.repeat(64),
        mime: 'image/webp',
        bytes: 100,
        role: 'cover',
        ceremonyKind: 'wedding',
        licence: {
          state: 'third_party_authorised',
          source: 'https://example.com/x',
          allowedUse: 'not licence-clean (test)',
        },
      },
    ];
    const misbound = parseTemplatePackage(nonCeremonyWithKind);
    expect(misbound.ok).toBe(false);
    if (!misbound.ok) {
      expect(misbound.issues.some((i) => i.path.includes('role'))).toBe(true);
    }
  });
});

describe('TPL-COPY-1 round 2 — registered looks, measured order, contrast (OD-35)', () => {
  const EXPECTED_ORDER: Record<string, string[]> = {
    'invitima-royal-gateway': [
      'cover',
      'hero',
      'letter',
      'countdown',
      'scratchReveal',
      'couple',
      'story',
      'family',
      'ceremonyCard:haldi',
      'ceremonyCard:mehndi',
      'ceremonyCard:sangeet',
      'ceremonyScroll:wedding',
      'ceremonyCard:reception',
      'gallery',
      'venue',
      'rsvp',
      'blessings',
      'contacts',
      'finale',
    ],
    'loveinvite-chateau-keyhole': [
      'cover',
      'hero',
      'letter',
      'countdown',
      'ceremonyScroll:ceremony',
      'ceremonyScroll:cocktail',
      'ceremonyScroll:gala',
      'ceremonyScroll:dance',
      'venue',
      'shagun',
      'rsvp',
      'contacts',
      'finale',
    ],
    'taptopromise-midnight-royale': [
      'cover',
      'hero',
      'countdown',
      'scratchReveal',
      'gallery',
      'ceremonyCard:katb',
      'ceremonyCard:ceremony',
      'ceremonyCard:reception',
      'ceremonyCard:brunch',
      'rsvp',
      'finale',
    ],
  };

  test('sections follow the measured reference order, with the registered look on cover + hero', () => {
    for (const copy of COPIES) {
      const order = copy.template.manifest.sections.map((section) =>
        section.ceremonyKind === undefined ? section.id : `${section.id}:${section.ceremonyKind}`,
      );
      expect(order, copy.slug).toEqual(EXPECTED_ORDER[copy.slug]);
      const cover = copy.template.manifest.sections.find((section) => section.id === 'cover');
      const hero = copy.template.manifest.sections.find((section) => section.id === 'hero');
      expect(cover?.look, copy.slug).toBeDefined();
      expect(hero?.look, copy.slug).toBeDefined();
      // midnight's measured reference has no letter section.
      if (copy.slug === 'taptopromise-midnight-royale') expect(order).not.toContain('letter');
    }
  });

  test('the designed look screens render their art parts and their CSS stays token-only', () => {
    const PAINTED: Record<string, string[]> = {
      'invitima-royal-gateway': [
        'assets/cover-peacock-gate.webp',
        'assets/cover-peacock-left.webp',
        'assets/cover-peacock-right.webp',
        'assets/hero-sky.webp',
        'assets/hero-grand-palace.webp',
        'assets/ornament-ganesh.webp',
      ],
      'loveinvite-chateau-keyhole': ['assets/couple-watercolor.webp'],
      'taptopromise-midnight-royale': [
        'assets/ground-marble.webp',
        'assets/hero-couple-art.webp',
        'assets/ornament-deco-frame.webp',
      ],
    };
    for (const copy of COPIES) {
      const payload = composeGuestView({
        template: copy.template,
        content: copy.content,
        guest: guestFor(copy, 'guest-en'),
      });
      const html = renderInvitationDocument({
        template: copy.template,
        content: copy.content,
        guest: guestFor(copy, 'guest-en'),
        assetUrls: assetUrlsFor(copy),
      });
      expect(html).toContain('class="ih-inv ih-inv-looks"');
      expect(html).toContain('ih-section-look');
      expect(html).toMatch(/data-section="cover" data-section-look="(gate|keyhole|deco)"/);
      expect(html).toMatch(/data-section="hero" data-section-look="(royal|keyhole|deco)"/);
      for (const painted of PAINTED[copy.slug] ?? []) {
        expect(html, `${copy.slug} ${painted}`).toContain(painted);
      }
      // the look CSS names no colour literal (R-1): every colour comes from a --ih-* token.
      const css = buildLookCss(lookKeysOf(payload.sections));
      expect(css.length, copy.slug).toBeGreaterThan(100);
      expect(css, copy.slug).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css, copy.slug).toContain('var(--ih-color-');
    }
  });

  test('every declared variation keeps WCAG AA text contrast on the template palette', () => {
    const lum = (hex: string): number => {
      const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      const rgb = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]!;
    };
    const ratio = (a: string, b: string): number => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
      return (hi + 0.05) / (lo + 0.05);
    };
    for (const copy of COPIES) {
      const base = copy.template.manifest.theme.palette;
      for (const variation of copy.template.manifest.variations) {
        const o = variation.palette;
        const palette = {
          ground: o.ground ?? base.ground,
          surface: o.surface ?? base.surface,
          ink: o.ink ?? base.ink,
          inkMuted: o.inkMuted ?? base.inkMuted,
          accent: o.accent ?? base.accent,
          accentInk: o.accentInk ?? base.accentInk,
        };
        const pairs: [string, string, string][] = [
          ['ink on ground', palette.ink, palette.ground],
          ['ink on surface', palette.ink, palette.surface],
          ['inkMuted on ground', palette.inkMuted, palette.ground],
          ['inkMuted on surface', palette.inkMuted, palette.surface],
          ['accent on ground', palette.accent, palette.ground],
          ['accent on surface', palette.accent, palette.surface],
          ['accentInk on accent', palette.accentInk, palette.accent],
        ];
        for (const [label, fg, bg] of pairs) {
          expect(
            ratio(fg, bg),
            `${copy.slug}/${variation.id} ${label} ${fg}/${bg}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});

describe('TPL-COPY-1 round 3 — exact-copy residuals (TPLC1-08..14)', () => {
  const copyOf = (slug: string): CopySet => {
    const found = COPIES.find((copy) => copy.slug === slug);
    if (found === undefined) throw new Error(`missing copy ${slug}`);
    return found;
  };

  const renderEn = (copy: CopySet): string =>
    renderInvitationDocument({
      template: copy.template,
      content: copy.content,
      guest: guestFor(copy, 'guest-en'),
      assetUrls: assetUrlsFor(copy),
    });

  test('midnight hero: B&W photo filter, measured frame, photo box, names below the first screen (TPLC1-08/09)', () => {
    const copy = copyOf('taptopromise-midnight-royale');
    const payload = composeGuestView({
      template: copy.template,
      content: copy.content,
      guest: guestFor(copy, 'guest-en'),
    });
    const css = buildLookCss(lookKeysOf(payload.sections));
    // TPLC1-08 — the live pre-reveal layer: grayscale(1) contrast(1.08) brightness(0.78)
    expect(css).toContain('filter:grayscale(1) contrast(1.08) brightness(0.78)');
    // TPLC1-09 — frame: 350 px at 390 (89.74vw), 380 px cap at 1440 (live .md-frame 380x635)
    expect(css).toContain('width:min(89.74vw,23.75rem)');
    // photo box = live .md-photo insets (left/right 6.4 %, top 17.9 %, bottom 3.5 %)
    expect(css).toMatch(
      /\.ih-dh-photo\{position:absolute;left:6\.4%;right:6\.4%;top:17\.9%;bottom:3\.5%/,
    );
    // first screen wraps tagline + frame; names/date come after 100svh (below the 390 fold)
    expect(css).toContain(
      '.ih-inv .ih-dh-first{position:relative;z-index:1;width:100%;min-height:100svh;',
    );
    const html = renderEn(copy);
    const first = html.indexOf('class="ih-dh-first"');
    const names = html.indexOf('class="ih-dh-names"');
    expect(first).toBeGreaterThan(-1);
    expect(names).toBeGreaterThan(first);
    const between = html.slice(first, names);
    expect(between).toContain('ih-dh-tagline');
    expect(between).toContain('ih-dh-stage');
    expect(between).not.toContain('ih-dh-date');
  });

  test('midnight keeps one couple order — bride first in title, monogram, sr heading and hero (TPLC1-12)', () => {
    const copy = copyOf('taptopromise-midnight-royale');
    expect(copy.content.event.title.startsWith('Layla & Omar')).toBe(true);
    const html = renderEn(copy);
    const mono = [...html.matchAll(/class="ih-deco-mono"[^>]*>([^<]+)<\/text>/g)].map(
      (match) => match[1],
    );
    expect(mono).toEqual(['L', 'O']);
    expect(html).toContain('<h1 id="ih-title" class="ih-sr">Layla &amp; Omar</h1>');
    expect(html).toMatch(
      /<h2 id="ih-hero" class="ih-dh-names"><span>Layla<\/span>.*<span>Omar<\/span><\/h2>/,
    );
    expect(html).not.toContain('Omar &amp; Layla');
    expect(html).not.toContain('Omar & Layla');
  });

  test('château keyhole backdrop paints the measured ambient petals from tokens (TPLC1-10)', () => {
    const copy = copyOf('loveinvite-chateau-keyhole');
    const extra = copy.template.manifest.theme.paletteExtra;
    expect(extra?.['khPetal']).toBe('#f4d6d4');
    expect(extra?.['khPetalWarm']).toBe('#f0e1d0');
    const css = buildLookCss(['cover:keyhole', 'hero:keyhole']);
    expect(css).toContain('var(--ih-x-khPetal,var(--ih-color-accent))');
    expect(css).toContain('var(--ih-x-khPetalWarm,var(--ih-color-accent))');
    expect(css).toMatch(
      /\.ih-inv\.ih-inv-looks:has\(\.ih-look-keyhole,\.ih-look-kh-hero\)::before\{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient/,
    );
    // the page backdrop is emitted once even when only one keyhole look is used
    expect(buildLookCss(['hero:keyhole'])).toContain(
      ':has(.ih-look-keyhole,.ih-look-kh-hero)::before',
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  test('royal gateway gate cover keeps the measured pre-animation frame tone (TPLC1-11)', () => {
    const css = buildLookCss(['cover:gate']);
    expect(css).toContain('opacity:.135}');
    expect(css).toContain('@media (min-width:768px){.ih-inv .ih-gate-frame{opacity:.166}}');
    expect(css).toContain('.ih-inv .ih-gate-vignette{position:absolute;inset:0;opacity:.55;');
    expect(css).toContain('.ih-inv .ih-gate-fade{');
    expect(renderEn(copyOf('invitima-royal-gateway'))).toContain('class="ih-gate-fade"');
  });

  test('no reference demo names in any copied package; sample guests are our own (TPLC1-14)', () => {
    for (const copy of COPIES) {
      const dir = new URL(`${copy.slug}/`, COPIES_DIR);
      for (const file of [
        'template.package.json',
        'examples/content.json',
        'examples/guests.json',
      ]) {
        const text = readFileSync(new URL(file, dir), 'utf8');
        expect(text, `${copy.slug}/${file}`).not.toMatch(
          /\b(Fares|Dana|Lucas|Sophia|Rahul|Priya)\b/,
        );
      }
    }
    expect(guestFor(copyOf('taptopromise-midnight-royale'), 'guest-zero').firstName).toBe(
      'Noor Khalil',
    );
  });
});
