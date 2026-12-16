import { z } from '@inv/contracts';
import {
  SECTION_IDS,
  SECTION_LIBRARY,
  sectionDefinitionFor,
  sectionInstanceKey,
} from './registry.ts';
import { scriptForLocale } from './scripts.ts';
import { SLOT_KEYS, SLOT_LIBRARY, type SlotKey } from './slots.ts';

export { sectionInstanceKey };
export { SLOT_KEYS, SLOT_LIBRARY };
export type { SlotKey };

/**
 * Template package contract v0 (ADR-003; FR-REN-01; P6-03).
 *
 * A template version is immutable data (ADR-003 "Templates are data, not code"):
 *
 *   manifest    identity (id, kind, semver), languages, ordered sections from the section
 *               registry, theme tokens, colour variations, asset references, default music,
 *               performance budget.
 *   dataSchema  the typed slots the host fills (`couple.bride.name`, `event.date`,
 *               `functions`, ...) — declared from the canonical slot library (`SLOT_LIBRARY`).
 *   strings     every user-facing label the template's sections render, per declared language
 *               (`<section>.<key>`); no literal copy lives in the renderer (R-1).
 *
 * Kinds are the four the owner named in L-39 / OD-35: `web2d`, `web3d`, `video`, `pdf`.
 * Only `web2d` (and the `web3d` 2D fallback) has a renderer in this card; the extension
 * points for the others are declared in `kinds.ts` and `docs/templates/ENGINE.md`.
 *
 * Validation is strict at every level: an unknown manifest field, an unknown section id, a
 * colour outside the six-digit hex form, a budget above the NFR ceiling, a missing string
 * for a declared language, or a duplicate slot all fail `safeParse`.
 */

export const templateKindSchema = z.enum(['web3d', 'web2d', 'video', 'pdf']);
export type TemplateKind = z.infer<typeof templateKindSchema>;

export const templateIdSchema = z
  .string()
  .min(3)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'template id must be lower-case kebab');

export const semverSchema = z
  .string()
  .max(40)
  .regex(
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/,
    'version must be semver (MAJOR.MINOR.PATCH)',
  );

export const languageCodeSchema = z
  .string()
  .max(15)
  .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/, 'language must be a BCP-47 code such as en or hi');

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'colour must be a six-digit hex value such as #faf6f0');

export const contentHashSchema = z
  .string()
  .regex(/^[0-9a-f]{64}$/, 'contentHash must be a lower-case hex sha256');

const fontFamilySchema = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[A-Za-z0-9 "'_,.-]+$/, 'font family must be a plain CSS font-family list');

const slugSchema = z
  .string()
  .min(1)
  .max(40)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be lower-case kebab');

/** A validation problem in the one shape every engine function returns. */
export interface ValidationIssue {
  readonly path: string;
  readonly code: string;
  readonly message: string;
}

export type ValidationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

function issuePath(path: ReadonlyArray<PropertyKey>): string {
  return path.map((part) => String(part)).join('.');
}

/** Convert a zod error into the engine's issue list. */
export function issuesFromZodError(error: z.ZodError): ValidationIssue[] {
  return error.issues.map((issue) => ({
    path: issuePath(issue.path),
    code: issue.code.toUpperCase(),
    message: issue.message,
  }));
}

// ---------------------------------------------------------------------------- theme tokens

/**
 * The palette roles every template must define. The renderer never names a colour: it emits
 * these tokens as CSS custom properties (`--ih-color-<role>`), so swapping the values is a
 * template change, not a renderer change.
 */
export const paletteSchema = z.strictObject({
  ground: hexColorSchema,
  surface: hexColorSchema,
  ink: hexColorSchema,
  inkMuted: hexColorSchema,
  accent: hexColorSchema,
  accentInk: hexColorSchema,
  border: hexColorSchema,
});

export type Palette = z.infer<typeof paletteSchema>;

const paletteOverrideSchema = z
  .strictObject({
    ground: hexColorSchema.optional(),
    surface: hexColorSchema.optional(),
    ink: hexColorSchema.optional(),
    inkMuted: hexColorSchema.optional(),
    accent: hexColorSchema.optional(),
    accentInk: hexColorSchema.optional(),
    border: hexColorSchema.optional(),
  })
  .refine((palette) => Object.values(palette).some((value) => value !== undefined), {
    message: 'a variation must override at least one palette token',
  });

export const THEME_TOKENS_VERSION = '1' as const;

/**
 * One script's font pair: both `display` and `body` are required (TPL-ENGINE-2R F4). An entry
 * with only one of the two would silently fall back to the Latin base face for the missing
 * role, so the contract refuses it instead.
 */
export const scriptFontsSchema = z.strictObject({
  display: fontFamilySchema,
  body: fontFamilySchema,
});

export type ScriptFonts = z.infer<typeof scriptFontsSchema>;

/**
 * Theme fonts v1: the base `display`/`body` pair (Latin) plus per-script pairs for the six
 * scripts of the seven launch languages (OD-10; FR-REN-03). The package contract requires a
 * complete non-Latin script font pair (both `display` and `body`) for every non-Latin
 * language a template declares, so a template in Hindi has to name a Devanagari face rather
 * than fall through to tofu.
 */
export const fontsSchema = z.strictObject({
  display: fontFamilySchema,
  body: fontFamilySchema,
  /** Accent/script face (e.g. the names script); falls back to display. TPL-COPY-1 r2. */
  accent: fontFamilySchema.optional(),
  /** UI face (small caps labels, buttons); falls back to body. TPL-COPY-1 r2. */
  ui: fontFamilySchema.optional(),
  scripts: z
    .strictObject({
      latin: scriptFontsSchema.optional(),
      devanagari: scriptFontsSchema.optional(),
      gujarati: scriptFontsSchema.optional(),
      bengali: scriptFontsSchema.optional(),
      tamil: scriptFontsSchema.optional(),
      telugu: scriptFontsSchema.optional(),
    })
    .optional(),
});

export type Fonts = z.infer<typeof fontsSchema>;

/**
 * Named extra colours beyond the seven palette roles (TPL-COPY-1 r2): a template's designed
 * screens need exact measured tones (a night gate indigo, a marble warm black, a gold
 * hairline) that are not one of the seven roles. Data only — emitted as
 * `--ih-x-<key>` custom properties; a look component never names a colour literal (R-1).
 */
export const paletteExtraKeySchema = z
  .string()
  .min(1)
  .max(24)
  .regex(/^[a-z][a-zA-Z0-9]*$/, 'paletteExtra key must be camelCase starting lower-case');

export const paletteExtraSchema = z
  .record(paletteExtraKeySchema, hexColorSchema)
  .refine((extra) => Object.keys(extra).length <= 48, {
    message: 'paletteExtra allows at most 48 named colours',
  });

export type PaletteExtra = z.infer<typeof paletteExtraSchema>;

/**
 * Geometry / spacing tokens v1: the page measure, the spacing scale and the corner radii —
 * rem numbers, emitted as CSS custom properties (`--ih-max-width`, `--ih-space-*`,
 * `--ih-radius-*`) so layout values are template data (R-1), not renderer literals.
 */
export const geometrySchema = z
  .strictObject({
    maxWidthRem: z.number().min(20).max(80),
    spaceRem: z.strictObject({
      xs: z.number().min(0).max(8),
      sm: z.number().min(0).max(8),
      md: z.number().min(0).max(8),
      lg: z.number().min(0).max(12),
      xl: z.number().min(0).max(16),
    }),
    radiusRem: z.strictObject({
      sm: z.number().min(0).max(8),
      md: z.number().min(0).max(8),
      lg: z.number().min(0).max(8),
    }),
  })
  .superRefine((geometry, ctx) => {
    const s = geometry.spaceRem;
    if (!(s.xs <= s.sm && s.sm <= s.md && s.md <= s.lg && s.lg <= s.xl)) {
      ctx.addIssue({
        code: 'custom',
        path: ['spaceRem'],
        message: 'spaceRem must be non-decreasing: xs ≤ sm ≤ md ≤ lg ≤ xl',
      });
    }
    const r = geometry.radiusRem;
    if (!(r.sm <= r.md && r.md <= r.lg)) {
      ctx.addIssue({
        code: 'custom',
        path: ['radiusRem'],
        message: 'radiusRem must be non-decreasing: sm ≤ md ≤ lg',
      });
    }
  });

export type GeometryTokens = z.infer<typeof geometrySchema>;

const motionDurationMsSchema = z.number().int().min(0).max(20_000);

const easingSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(
    /^[A-Za-z0-9(),.% -]+$/,
    'easing must be a CSS timing function such as ease or cubic-bezier(...)',
  );

/** One named motion preset (durations in ms; optional delay and easing override). */
export const motionPresetSchema = z.strictObject({
  durationMs: motionDurationMsSchema,
  delayMs: z.number().int().min(0).max(10_000).optional(),
  easing: easingSchema.optional(),
});

export type MotionPreset = z.infer<typeof motionPresetSchema>;

/**
 * Motion presets v1 (ADR-015 §6): the token durations, easing and the named presets the
 * sections use, plus the explicit `prefers-reduced-motion` values the renderer emits in a
 * `@media (prefers-reduced-motion: reduce)` block. `mode: 'static'` must use durationMs 0,
 * so "reduced motion" can never silently keep a long animation.
 */
export const motionSchema = z
  .strictObject({
    durationsMs: z.strictObject({
      fast: motionDurationMsSchema,
      base: motionDurationMsSchema,
      slow: motionDurationMsSchema,
    }),
    easing: easingSchema,
    presets: z.strictObject({
      cover: motionPresetSchema,
      reveal: motionPresetSchema,
      scroll: motionPresetSchema,
      scratch: motionPresetSchema,
    }),
    reducedMotion: z.strictObject({
      mode: z.enum(['static', 'minimal']),
      durationMs: z.number().int().min(0).max(250),
    }),
  })
  .superRefine((motion, ctx) => {
    const d = motion.durationsMs;
    if (!(d.fast <= d.base && d.base <= d.slow)) {
      ctx.addIssue({
        code: 'custom',
        path: ['durationsMs'],
        message: 'durationsMs must be non-decreasing: fast ≤ base ≤ slow',
      });
    }
    if (motion.reducedMotion.mode === 'static' && motion.reducedMotion.durationMs !== 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['reducedMotion', 'durationMs'],
        message: "reducedMotion.mode 'static' must use durationMs 0",
      });
    }
  });

export type MotionTokens = z.infer<typeof motionSchema>;

/** Theme tokens v1: palette roles + fonts per script + geometry/spacing + motion presets. */
export const themeSchema = z.strictObject({
  tokensVersion: z.literal('1'),
  palette: paletteSchema,
  /** Optional named extra colours for designed looks (`--ih-x-<key>`), TPL-COPY-1 r2. */
  paletteExtra: paletteExtraSchema.optional(),
  fonts: fontsSchema,
  geometry: geometrySchema,
  motion: motionSchema,
});

export type ThemeTokens = z.infer<typeof themeSchema>;

export const variationSchema = z.strictObject({
  id: slugSchema,
  palette: paletteOverrideSchema,
});

export type TemplateVariation = z.infer<typeof variationSchema>;

// ------------------------------------------------------------------------ manifest sections

const ceremonyKindSchema = slugSchema;

/**
 * One manifest section entry. Sections come from the registered library (`SECTION_IDS`);
 * a `ceremonyKind` binds the entry to the functions of that kind, so the per-guest
 * composition includes it only when the guest is ticked to at least one such function.
 */
export const templateSectionSchema = z.strictObject({
  id: z.enum(SECTION_IDS),
  optional: z.boolean(),
  ceremonyKind: ceremonyKindSchema.optional(),
  /** Registered design look of that section (e.g. `gate`, `keyhole`, `deco`). */
  look: slugSchema.optional(),
  /** Pinned section version; when omitted the registry's current version is used. */
  version: z.number().int().min(1).max(999).optional(),
});

export type TemplateSection = z.infer<typeof templateSectionSchema>;

// ------------------------------------------------------------------------------ assets/music

export const assetKindSchema = z.enum([
  'image',
  'font',
  'audio',
  'model',
  'previewImage',
  'previewVideo',
]);
export type AssetKind = z.infer<typeof assetKindSchema>;

/**
 * Art roles v1 (TPL-COPY-1): a section id names the section whose art an image paints. The
 * renderer resolves one image per role (plus `ceremonyKind` for the two ceremony-bound
 * sections) and paints it behind the section's own registered component — the template
 * stays data (an asset id, a content hash and a role), never code. Roles are the 17
 * template sections (the engine-injected `functionsEmpty` has no art).
 */
export const ART_ROLE_IDS = [
  'cover',
  'letter',
  'hero',
  'countdown',
  'scratchReveal',
  'couple',
  'family',
  'story',
  'ceremonyCard',
  'ceremonyScroll',
  'gallery',
  'venue',
  'rsvp',
  'blessings',
  'shagun',
  'contacts',
  'finale',
] as const;
export const artRoleSchema = z.enum(ART_ROLE_IDS);
export type ArtRole = z.infer<typeof artRoleSchema>;

/**
 * Licence clearance state of one template asset (TPL-ENGINE-5; OD-35; OD-29; L-6; FR-REN-12).
 *
 *   licence_clean            a readable licence (OFL, CC0, commercial-use terms) — termsUrl required.
 *   third_party_authorised   third-party design/artwork the owner authorised (OD-35) — this is
 *                            NOT licence-clean; `allowedUse` must carry the "not licence-clean" note
 *                            and the licence gate allows it in `local_prototype` mode only.
 *   own                      our own artwork (ART-2) — publishable.
 *
 * The state is the machine-readable field research §3.3-3 flagged as missing from the
 * `licenses` table (`licenses.allowed_use` is free text). The DB card that follows P6-28 adds
 * the column; the engine contract carries the state from today and the gap is listed on the card.
 */
export const LICENCE_STATES = ['licence_clean', 'third_party_authorised', 'own'] as const;
export type LicenceState = (typeof LICENCE_STATES)[number];
export const licenceStateSchema = z.enum(LICENCE_STATES);

/** The OD-35 / OD-29 rights note marker a `third_party_authorised` row must carry. */
export const NOT_LICENCE_CLEAN_NOTE = /not\s+licen[cs]e[- ]clean/i;

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD');

const termsUrlSchema = z
  .string()
  .min(8)
  .max(500)
  .regex(/^https:\/\/\S+$/, 'termsUrl must be an https URL');

/**
 * The licence row of one asset (`licenses` shape: source, terms_url, allowed_use, attribution,
 * expires_at + the structured clearance state).
 */
export const assetLicenceSchema = z
  .strictObject({
    state: licenceStateSchema,
    source: z.string().min(1).max(240),
    termsUrl: termsUrlSchema.optional(),
    allowedUse: z.string().min(1).max(400),
    attribution: z.string().min(1).max(240).optional(),
    expiresAt: isoDateSchema.optional(),
  })
  .superRefine((licence, ctx) => {
    if (
      licence.state === 'third_party_authorised' &&
      !NOT_LICENCE_CLEAN_NOTE.test(licence.allowedUse)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['allowedUse'],
        message:
          "third_party_authorised requires the OD-35/OD-29 rights note: allowedUse must say 'not licence-clean' (local/prototype only)",
      });
    }
    if (licence.state === 'licence_clean' && licence.termsUrl === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['termsUrl'],
        message:
          'licence_clean requires a termsUrl (the licence the asset was read from; FR-REN-12)',
      });
    }
  });

export type AssetLicence = z.infer<typeof assetLicenceSchema>;

/**
 * An asset reference: content-addressed (sha256), never a URL — storage keys and signed
 * URLs are object-storage concerns (ADR-010), the package only names hashes so the same
 * manifest is portable across hosting.
 *
 * `ceremonyKind` (optional, TPL-ENGINE-4) binds the asset to one function kind: per-guest
 * composition includes it in the guest payload only when the guest is ticked to a function
 * of that kind, so an unticked ceremony's assets never reach the browser (FR-REN-09).
 *
 * `licence` (TPL-ENGINE-5) is the asset's licence row and clearance state. It is optional in
 * the parse contract only so an in-progress draft manifest can be read: the asset intake
 * pipeline (`intakeTemplateAssets`) refuses a package whose asset has no licence state and
 * the licence gate (`evaluateLicenceGate`) blocks publish — `licence` is never stripped
 * from `manifest.assets` in an accepted package. The guest payload carries a narrower
 * `GuestAssetRef` (no licence metadata).
 */
export const assetRefSchema = z.strictObject({
  id: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  kind: assetKindSchema,
  contentHash: contentHashSchema,
  mime: z
    .string()
    .min(3)
    .max(100)
    .regex(/^[a-z]+\/[a-z0-9.+-]+$/, 'mime must be a lower-case type/subtype'),
  bytes: z.number().int().min(1).max(50_000_000),
  ceremonyKind: ceremonyKindSchema.optional(),
  /** Section whose art this image paints (TPL-COPY-1); unique per role (+ part + ceremonyKind). */
  role: artRoleSchema.optional(),
  /**
   * Named art part inside one role (TPL-COPY-1 r2): a designed look paints several pieces
   * of art (e.g. cover `backdrop`, `doorLeft`, `doorRight`, `doorMask`). Unique per
   * role + part + ceremonyKind; a role with no part is the plain single image of a section.
   */
  part: z
    .string()
    .min(1)
    .max(32)
    .regex(/^[a-z][a-zA-Z0-9]*$/, 'art part must be camelCase starting lower-case')
    .optional(),
  licence: assetLicenceSchema.optional(),
});

export type AssetRef = z.infer<typeof assetRefSchema>;

/** The template's default track. `defaultTrackId: null` means the template ships no music. */
export const templateMusicSchema = z.strictObject({
  defaultTrackId: z.string().min(1).max(64).nullable(),
  startOffsetMs: z.number().int().min(0).max(600_000).optional(),
  volumeBps: z.number().int().min(0).max(10_000).optional(),
  fadeInMs: z.number().int().min(0).max(60_000).optional(),
});

export type TemplateMusic = z.infer<typeof templateMusicSchema>;

/**
 * The template's own performance budget. The ceilings are the decided NFR limits
 * (NFR-PF-01 LCP ≤ 2.5 s; NFR-PF-05 guest invitation 2D JS ≤ 150 KB gz; ADR-015 §5) — a
 * template may declare a stricter budget, never a looser one.
 */
export const perfBudgetSchema = z.strictObject({
  guestJsGzipKb: z.number().int().min(1).max(150),
  lcpMs: z.number().int().min(1).max(2500),
});

export type PerfBudget = z.infer<typeof perfBudgetSchema>;

// ------------------------------------------------------------------------------------ manifest

export const templateManifestSchema = z
  .strictObject({
    schemaVersion: z.literal('0'),
    id: templateIdSchema,
    kind: templateKindSchema,
    version: semverSchema,
    languages: z.array(languageCodeSchema).min(1).max(7),
    defaultLocale: languageCodeSchema,
    sections: z.array(templateSectionSchema).min(1).max(40),
    theme: themeSchema,
    variations: z.array(variationSchema).min(1).max(12),
    defaultVariation: slugSchema,
    assets: z.array(assetRefSchema).max(200),
    music: templateMusicSchema,
    perfBudget: perfBudgetSchema,
  })
  .superRefine((manifest, ctx) => {
    const seenLanguages = new Set<string>();
    manifest.languages.forEach((language, index) => {
      if (seenLanguages.has(language)) {
        ctx.addIssue({
          code: 'custom',
          path: ['languages', index],
          message: `language '${language}' is declared twice`,
        });
      }
      seenLanguages.add(language);
    });
    if (!manifest.languages.includes(manifest.defaultLocale)) {
      ctx.addIssue({
        code: 'custom',
        path: ['defaultLocale'],
        message: `defaultLocale '${manifest.defaultLocale}' is not in languages[]`,
      });
    }

    // Theme fonts v1: every non-Latin script among the declared languages needs its own
    // font pair (the base display/body pair covers Latin) — FR-REN-03, OD-10.
    manifest.languages.forEach((language) => {
      const script = scriptForLocale(language);
      if (script !== null && script !== 'latin') {
        const scriptEntry = manifest.theme.fonts.scripts?.[script];
        if (scriptEntry === undefined) {
          ctx.addIssue({
            code: 'custom',
            path: ['theme', 'fonts', 'scripts', script],
            message: `language '${language}' is written in ${script} and needs theme.fonts.scripts.${script}`,
          });
        }
      }
    });

    const seenSections = new Set<string>();
    manifest.sections.forEach((section, index) => {
      const key = sectionInstanceKey(section);
      if (seenSections.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['sections', index],
          message: `section '${key}' is listed twice`,
        });
      }
      seenSections.add(key);

      // `functionsEmpty` is engine-injected when a guest has zero ticked functions
      // (FRONTEND_ARCHITECTURE §4.5; TPL1-02): a manifest that lists it would show the
      // neutral line to a guest who does have functions and duplicate it at zero ticks.
      if (section.id === 'functionsEmpty') {
        ctx.addIssue({
          code: 'custom',
          path: ['sections', index, 'id'],
          message:
            "section 'functionsEmpty' is engine-injected when a guest has zero ticked functions and cannot be listed in manifest.sections",
        });
      }

      const definition = SECTION_LIBRARY[section.id];
      if (section.look !== undefined && definition.looks?.[section.look] === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['sections', index, 'look'],
          message: `section '${section.id}' has no registered look '${section.look}'`,
        });
      }
      const effective = sectionDefinitionFor(section);
      if (section.version !== undefined && section.version !== effective.version) {
        ctx.addIssue({
          code: 'custom',
          path: ['sections', index, 'version'],
          message: `section '${section.id}' version ${section.version} is not registered (v${effective.version} is)`,
        });
      }

      // Ceremony-bound sections (ceremonyCard / ceremonyScroll) render the functions of
      // their `ceremonyKind`; without one they would render an empty section, and a
      // non-ceremony section must not be bound to a function kind either.
      if (definition.ceremonyBound && section.ceremonyKind === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['sections', index, 'ceremonyKind'],
          message: `section '${section.id}' requires a ceremonyKind (it is ceremony-bound)`,
        });
      }
      if (!definition.ceremonyBound && section.ceremonyKind !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['sections', index, 'ceremonyKind'],
          message: `section '${section.id}' is not ceremony-bound; ceremonyKind is only allowed on ceremony sections`,
        });
      }
    });

    const seenVariations = new Set<string>();
    manifest.variations.forEach((variation, index) => {
      if (seenVariations.has(variation.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['variations', index, 'id'],
          message: `variation '${variation.id}' is declared twice`,
        });
      }
      seenVariations.add(variation.id);
    });
    if (!seenVariations.has(manifest.defaultVariation)) {
      ctx.addIssue({
        code: 'custom',
        path: ['defaultVariation'],
        message: `defaultVariation '${manifest.defaultVariation}' is not a declared variation`,
      });
    }

    const seenAssets = new Set<string>();
    const seenArtRoles = new Set<string>();
    manifest.assets.forEach((asset, index) => {
      if (seenAssets.has(asset.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['assets', index, 'id'],
          message: `asset '${asset.id}' is declared twice`,
        });
      }
      seenAssets.add(asset.id);

      // Art roles (TPL-COPY-1): one image per section role (+ optional part), and the two
      // ceremony-bound sections take their art per ceremonyKind (so each kind can have its
      // own painting).
      if (asset.role !== undefined) {
        const ceremonyBound = asset.role === 'ceremonyCard' || asset.role === 'ceremonyScroll';
        if (ceremonyBound && asset.ceremonyKind === undefined) {
          ctx.addIssue({
            code: 'custom',
            path: ['assets', index, 'role'],
            message: `art role '${asset.role}' requires a ceremonyKind`,
          });
        }
        if (!ceremonyBound && asset.ceremonyKind !== undefined) {
          ctx.addIssue({
            code: 'custom',
            path: ['assets', index, 'role'],
            message: `art role '${asset.role}' is not ceremony-bound; ceremonyKind is only allowed on ceremony art`,
          });
        }
        const partLabel = asset.part === undefined ? '' : ` part '${asset.part}'`;
        const key = `${asset.role}|${asset.part ?? ''}|${asset.ceremonyKind ?? ''}`;
        if (seenArtRoles.has(key)) {
          ctx.addIssue({
            code: 'custom',
            path: ['assets', index, 'role'],
            message: `art role '${asset.role}'${partLabel}${asset.ceremonyKind !== undefined ? ` (${asset.ceremonyKind})` : ''} is already assigned to another asset`,
          });
        }
        seenArtRoles.add(key);
      }
    });
  });

export type TemplateManifest = z.infer<typeof templateManifestSchema>;

// ------------------------------------------------------------------------------- slot library
//
// `SLOT_LIBRARY`, `SLOT_KEYS` and `SlotKey` live in the zod-free `slots.ts` (imported and
// re-exported at the top of this file) so the section registry can build section props
// schemas without touching zod. `templateSlotSchema` / `templateDataSchemaSchema` below use
// them unchanged.

export const templateSlotSchema = z.strictObject({
  key: z.enum(SLOT_KEYS),
  required: z.boolean(),
  maxLength: z.number().int().min(1).max(100_000).optional(),
});

export type TemplateSlot = z.infer<typeof templateSlotSchema>;

export const templateDataSchemaSchema = z
  .strictObject({
    schemaVersion: z.literal('0'),
    slots: z.array(templateSlotSchema).min(1).max(SLOT_KEYS.length),
  })
  .superRefine((dataSchema, ctx) => {
    const seen = new Set<string>();
    dataSchema.slots.forEach((slot, index) => {
      if (seen.has(slot.key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['slots', index, 'key'],
          message: `slot '${slot.key}' is declared twice`,
        });
      }
      seen.add(slot.key);
      if (slot.maxLength !== undefined) {
        const definition = SLOT_LIBRARY[slot.key];
        if (definition.valueType !== 'text') {
          ctx.addIssue({
            code: 'custom',
            path: ['slots', index, 'maxLength'],
            message: `maxLength is only allowed on text slots; '${slot.key}' is ${definition.valueType}`,
          });
        } else if (slot.maxLength > definition.maxLength) {
          ctx.addIssue({
            code: 'custom',
            path: ['slots', index, 'maxLength'],
            message: `maxLength ${slot.maxLength} exceeds the slot library ceiling ${definition.maxLength}`,
          });
        }
      }
    });
  });

export type TemplateDataSchema = z.infer<typeof templateDataSchemaSchema>;

// ----------------------------------------------------------------------------------- strings

export const stringKeySchema = z
  .string()
  .min(3)
  .max(80)
  .regex(/^[a-z0-9]+(?:\.[A-Za-z0-9]+)+$/, 'string key must be <section>.<key>');

/** `locale -> key -> text`. A template supplies every label its sections render. */
export const templateStringsSchema = z.record(
  languageCodeSchema,
  z.record(stringKeySchema, z.string().min(1).max(600)),
);

export type TemplateStrings = z.infer<typeof templateStringsSchema>;

// --------------------------------------------------------------------------- package (root)

export const templatePackageSchema = z
  .strictObject({
    manifest: templateManifestSchema,
    dataSchema: templateDataSchemaSchema,
    strings: templateStringsSchema,
  })
  .superRefine((pkg, ctx) => {
    const { manifest, strings } = pkg;
    const declared = new Set(manifest.languages);

    for (const locale of Object.keys(strings)) {
      if (!declared.has(locale)) {
        ctx.addIssue({
          code: 'custom',
          path: ['strings', locale],
          message: `strings has locale '${locale}' that manifest.languages does not declare`,
        });
      }
    }

    let referenceKeys: string[] | undefined;
    for (const locale of manifest.languages) {
      const bundle = strings[locale];
      if (bundle === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['strings', locale],
          message: `manifest declares language '${locale}' but strings has no bundle for it`,
        });
        continue;
      }
      const keys = Object.keys(bundle).sort();
      if (referenceKeys === undefined) {
        referenceKeys = keys;
      } else if (
        keys.length !== referenceKeys.length ||
        keys.some((k, i) => k !== referenceKeys?.[i])
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['strings', locale],
          message: `strings bundle for '${locale}' must have the same keys as '${manifest.defaultLocale}'`,
        });
      }
    }

    // The engine injects the `functionsEmpty` section when a guest has zero ticked
    // functions (FRONTEND_ARCHITECTURE §4.5), so its neutral-line key is always required.
    const requiredKeys = new Set<string>(SECTION_LIBRARY.functionsEmpty.stringKeys);
    for (const section of manifest.sections) {
      for (const key of sectionDefinitionFor(section).stringKeys) requiredKeys.add(key);
    }
    for (const locale of manifest.languages) {
      const bundle = strings[locale];
      if (bundle === undefined) continue;
      for (const key of requiredKeys) {
        if (bundle[key] === undefined) {
          ctx.addIssue({
            code: 'custom',
            path: ['strings', locale, key],
            message: `section library requires string key '${key}' for locale '${locale}'`,
          });
        }
      }
    }

    // Section props come from `data_schema`: every slot a listed section reads must be one
    // the template declares (a typo in dataSchema would otherwise fail open at render time).
    const declaredSlots = new Set<string>(pkg.dataSchema.slots.map((slot) => slot.key));
    manifest.sections.forEach((section, index) => {
      for (const slot of sectionDefinitionFor(section).allowedSlots) {
        if (!declaredSlots.has(slot)) {
          ctx.addIssue({
            code: 'custom',
            path: ['manifest', 'sections', index, 'id'],
            message: `section '${section.id}' reads slot '${slot}' which dataSchema does not declare`,
          });
        }
      }
    });
  });

export type TemplatePackage = z.infer<typeof templatePackageSchema>;

/** Parse an untrusted value as a template package and report every problem as issues. */
export function parseTemplatePackage(input: unknown): ValidationResult<TemplatePackage> {
  const parsed = templatePackageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: issuesFromZodError(parsed.error) };
  return { ok: true, value: parsed.data };
}
