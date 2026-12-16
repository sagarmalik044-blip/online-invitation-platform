import type {
  AssetRef,
  Fonts,
  GeometryTokens,
  MotionTokens,
  Palette,
  TemplateKind,
  TemplatePackage,
} from './contract.ts';
import type {
  Contact,
  FamilyGroup,
  GalleryImage,
  HostContent,
  InvitationFunction,
  StoryEntry,
  Venue,
} from './content.ts';
import {
  sectionDefinitionFor,
  sectionInstanceKey,
  SECTION_LIBRARY,
  type SectionId,
} from './registry.ts';
import {
  baseLanguage,
  directionForLocale,
  scriptForLocale,
  type ScriptCode,
  type TextDirection,
} from './scripts.ts';
import type { LocalDateTime } from './time.ts';
import {
  resolveGuestName,
  type GuestNameTranslation,
  type ResolvedGuestName,
  type ResolvedNameSource,
} from './transliteration.ts';

/**
 * Per-guest composition (ADR-003 Amendment 1; FR-REN-09; L-2; FRONTEND_ARCHITECTURE §4.5).
 *
 * `composeGuestView` turns the pinned host content + the template package + one guest into
 * the only payload the guest renderer sees. The rules:
 *
 *  - `functions` holds ONLY the functions this guest is ticked to; unticked functions (and
 *    their venues, dress codes and dates) never enter the payload;
 *  - a ceremony-bound template section (`ceremonyKind`) is listed in `sections` only when
 *    the guest has at least one ticked function of that kind — unticked ceremony sections
 *    are never in the payload and their assets/sections are never requested;
 *  - the guest's name is resolved deterministically from the pre-computed per-language
 *    forms (`nameTranslations`: host correction first, then the engine result, then the
 *    legacy `nameInScript` for a non-Latin invitation script, then the original
 *    `firstName`) — the runtime never transliterates or calls a model itself;
 *  - the guest's locale picks the template's string bundle (a regional tag such as
 *    `hi-IN` matches the declared base language `hi`); an unsupported locale falls back to
 *    the template's default locale; `direction` is `ltr`/`rtl` from the locale;
 *  - `assets` carries the manifest assets this guest needs: common assets plus the assets
 *    bound (`ceremonyKind`) to a function kind the guest is ticked to — unticked
 *    ceremony assets never enter the payload (FR-REN-09);
 *  - with zero ticked functions the payload carries the common sections plus the
 *    engine-injected `functionsEmpty` section (the template's neutral line) — never a gap.
 *
 * This module is deliberately zod-free: it is in the browser entry
 * (`@inv/template-runtime/client`) so the guest bundle carries no validation library
 * (TPL1-01). `parseGuestContext` is the hand-written strict validator for the per-guest
 * fields; the zod schema with the same rules lives in `guest-schema.ts` (server entry only)
 * and `guest.test.ts` proves both agree.
 *
 * This function is the server-side filter of FRONTEND_ARCHITECTURE §4.5: P6-08's
 * `GET /v1/guest-view/{token}` returns this payload, and the fixture renderer consumes it.
 */

export const TEMPLATE_TIERS = ['static', '2d', '3d-low', '3d-high'] as const;
export type TemplateTier = (typeof TEMPLATE_TIERS)[number];

export interface GuestContext {
  readonly firstName: string;
  readonly nameInScript?: string | undefined;
  readonly salutation?: string | undefined;
  readonly locale: string;
  readonly functionTicks: readonly string[];
  /** Pre-computed per-language name forms (`name_transliterations`); host beats engine. */
  readonly nameTranslations?: readonly GuestNameTranslation[] | undefined;
  readonly viewerIsHost?: boolean | undefined;
}

const GUEST_KEYS = new Set([
  'firstName',
  'nameInScript',
  'salutation',
  'locale',
  'functionTicks',
  'nameTranslations',
  'viewerIsHost',
]);

function failGuest(key: string, message: string): never {
  throw new TypeError(`invalid guest context: '${key}' ${message}`);
}

function optionalString(
  source: Record<string, unknown>,
  key: string,
  min: number,
  max: number,
): string | undefined {
  const value = source[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') failGuest(key, 'must be a string');
  if (value.length < min || value.length > max) {
    failGuest(key, `must be ${min}-${max} characters`);
  }
  return value;
}

function nonBlankString(value: unknown, key: string, min: number, max: number): string {
  if (typeof value !== 'string') failGuest(key, 'must be a string');
  if (value.length < min || value.length > max) {
    failGuest(key, `must be ${min}-${max} characters`);
  }
  if (!/\S/.test(value)) failGuest(key, 'must not be blank');
  return value;
}

function parseNameTranslations(input: unknown): GuestNameTranslation[] | undefined {
  if (input === undefined) return undefined;
  if (!Array.isArray(input)) failGuest('nameTranslations', 'must be an array');
  if (input.length > 14) failGuest('nameTranslations', 'must have at most 14 items');
  const seen = new Set<string>();
  return input.map((entry, index) => {
    const prefix = `nameTranslations.${index}`;
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      failGuest(prefix, 'must be an object');
    }
    const record = entry as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      if (key !== 'language' && key !== 'text' && key !== 'source') {
        failGuest(`${prefix}.${key}`, 'is not a name translation field');
      }
    }
    const language = nonBlankString(record['language'], `${prefix}.language`, 1, 15);
    const text = nonBlankString(record['text'], `${prefix}.text`, 1, 80);
    const source = record['source'];
    if (source !== 'engine' && source !== 'host') {
      failGuest(`${prefix}.source`, "must be 'engine' or 'host'");
    }
    const key = `${language.toLowerCase()}|${source}`;
    if (seen.has(key)) {
      failGuest(prefix, `duplicates language '${language}' (${source})`);
    }
    seen.add(key);
    return { language, text, source };
  });
}

/**
 * Hand-written strict validation of the per-guest fields (`GuestContext`): unknown keys,
 * wrong types and out-of-range values throw a `TypeError`. Mirrors `guestContextSchema`
 * (same min/max bounds) without zod; parity is tested in `guest.test.ts`.
 */
export function parseGuestContext(input: unknown): GuestContext {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    failGuest('guest', 'must be an object');
  }
  const source = input as Record<string, unknown>;
  for (const key of Object.keys(source)) {
    if (!GUEST_KEYS.has(key)) failGuest(key, 'is not a guest field');
  }

  const firstName = nonBlankString(source['firstName'], 'firstName', 1, 80);
  const nameInScript =
    source['nameInScript'] === undefined
      ? undefined
      : nonBlankString(source['nameInScript'], 'nameInScript', 1, 80);
  const salutation = optionalString(source, 'salutation', 1, 40);
  const nameTranslations = parseNameTranslations(source['nameTranslations']);

  const locale = source['locale'];
  if (typeof locale !== 'string') failGuest('locale', 'must be a string');
  if (locale.length > 15) failGuest('locale', 'must be at most 15 characters');

  const rawTicks = source['functionTicks'];
  if (!Array.isArray(rawTicks)) failGuest('functionTicks', 'must be an array');
  if (rawTicks.length > 30) failGuest('functionTicks', 'must have at most 30 items');
  const functionTicks: string[] = rawTicks.map((tick, index) => {
    if (typeof tick !== 'string') failGuest(`functionTicks.${index}`, 'must be a string');
    if (tick.length < 1 || tick.length > 64) {
      failGuest(`functionTicks.${index}`, 'must be 1-64 characters');
    }
    return tick;
  });

  const viewerIsHost = source['viewerIsHost'];
  if (viewerIsHost !== undefined && typeof viewerIsHost !== 'boolean') {
    failGuest('viewerIsHost', 'must be a boolean');
  }

  return {
    firstName,
    ...(nameInScript !== undefined ? { nameInScript } : {}),
    ...(salutation !== undefined ? { salutation } : {}),
    locale,
    functionTicks,
    ...(nameTranslations !== undefined ? { nameTranslations } : {}),
    ...(viewerIsHost !== undefined ? { viewerIsHost } : {}),
  };
}

/** The font pair actually applied to this guest: the locale script's face when declared. */
export interface EffectiveFonts {
  readonly display: string;
  readonly body: string;
  /** Accent/script face for this locale (script display for non-Latin, else `fonts.accent`). */
  readonly accent: string;
  /** UI face for this locale (script body for non-Latin, else `fonts.ui`). */
  readonly ui: string;
  readonly script: ScriptCode | null;
}

export interface ResolvedTheme {
  readonly palette: Palette;
  /** Extra named colours (`--ih-x-<key>`) for designed looks; empty when the theme has none. */
  readonly paletteExtra: Readonly<Record<string, string>>;
  /** The manifest's full font token data (base pair + per-script pairs). */
  readonly fonts: Fonts;
  /** The pair the renderer emits as `--ih-font-display` / `--ih-font-body` for this locale. */
  readonly effectiveFonts: EffectiveFonts;
  readonly geometry: GeometryTokens;
  readonly motion: MotionTokens;
}

export interface ComposedSection {
  readonly key: string;
  readonly id: SectionId;
  /** Registered design look of this section instance (e.g. `gate`, `keyhole`, `deco`). */
  readonly look?: string | undefined;
  readonly ceremonyKind?: string | undefined;
  readonly version: number;
}

/**
 * The asset reference as the guest browser receives it: content-addressed fields only. The
 * licence metadata (`licence`: source, termsUrl, allowedUse, clearance state) stays in the
 * manifest/DB and never enters the guest payload (TPL-ENGINE-5).
 */
export type GuestAssetRef = Omit<AssetRef, 'licence'>;

export interface GuestViewPayload {
  readonly schemaVersion: '0';
  readonly template: {
    readonly id: string;
    readonly kind: TemplateKind;
    readonly version: string;
  };
  readonly locale: string;
  readonly defaultLocale: string;
  readonly languages: readonly string[];
  /** Writing direction of the resolved locale (`ltr` for all seven OD-10 languages). */
  readonly direction: TextDirection;
  readonly tier: TemplateTier;
  readonly variation: string;
  readonly guest: {
    readonly firstName: string;
    readonly name: string;
    readonly nameInScript?: string | undefined;
    readonly salutation?: string | undefined;
    /** Which input supplied `name` (host correction, engine result, legacy or original). */
    readonly nameSource: ResolvedNameSource;
  };
  readonly couple: {
    readonly bride: { readonly name: string };
    readonly groom: { readonly name: string };
  };
  readonly event: {
    readonly title: string;
    readonly date: LocalDateTime;
  };
  readonly venue?: Venue | undefined;
  readonly functions: readonly InvitationFunction[];
  readonly sections: readonly ComposedSection[];
  /** Assets needed for this guest: common + the ticked ceremony kinds only (FR-REN-09). */
  readonly assets: readonly GuestAssetRef[];
  readonly families?: readonly FamilyGroup[] | undefined;
  readonly gallery?: readonly GalleryImage[] | undefined;
  readonly story?: readonly StoryEntry[] | undefined;
  readonly contacts?: readonly Contact[] | undefined;
  readonly music: {
    readonly source: 'templateDefault' | 'track' | 'none';
    readonly trackId?: string | undefined;
    readonly defaultTrackId: string | null;
    /** L-5 / ADR-003 Amendment 1: the mute button is always present when the engine renders. */
    readonly muteButton: true;
  };
  readonly theme: ResolvedTheme;
  readonly strings: Readonly<Record<string, string>>;
  readonly viewerIsHost: boolean;
}

export interface ComposeGuestViewInput {
  readonly template: TemplatePackage;
  readonly content: HostContent;
  readonly guest: GuestContext;
  readonly tier?: TemplateTier | undefined;
}

function resolveTheme(
  template: TemplatePackage,
  content: HostContent,
  locale: string,
): ResolvedTheme {
  const { manifest } = template;
  const variation =
    manifest.variations.find((candidate) => candidate.id === content.variation) ??
    manifest.variations.find((candidate) => candidate.id === manifest.defaultVariation);
  // `validateTemplatePackage`/`validateHostContent` guarantee one of the two exists.
  const override = variation?.palette ?? {};
  const base = manifest.theme.palette;
  const { fonts, geometry, motion } = manifest.theme;
  const script = scriptForLocale(locale);
  const scriptEntry = script !== null ? fonts.scripts?.[script] : undefined;
  const baseDisplay = scriptEntry?.display ?? fonts.display;
  const baseBody = scriptEntry?.body ?? fonts.body;
  return {
    palette: {
      ground: override.ground ?? base.ground,
      surface: override.surface ?? base.surface,
      ink: override.ink ?? base.ink,
      inkMuted: override.inkMuted ?? base.inkMuted,
      accent: override.accent ?? base.accent,
      accentInk: override.accentInk ?? base.accentInk,
      border: override.border ?? base.border,
    },
    paletteExtra: { ...(manifest.theme.paletteExtra ?? {}) },
    fonts,
    effectiveFonts: {
      display: baseDisplay,
      body: baseBody,
      // A non-Latin script uses its own display/body faces for the accent and UI roles so
      // Devanagari/Tamil/… never fall through to a Latin-only script face (FR-REN-03).
      accent: scriptEntry !== undefined ? baseDisplay : (fonts.accent ?? fonts.display),
      ui: scriptEntry !== undefined ? baseBody : (fonts.ui ?? fonts.body),
      script,
    },
    geometry,
    motion,
  };
}

/**
 * Resolve the guest's requested locale to one the template declares: exact match first, then
 * the BCP-47 base language (`hi-IN` → `hi`, `mr-IN` → `mr`), else the template default.
 */
export function resolveLocale(
  languages: readonly string[],
  requested: string,
  defaultLocale: string,
): string {
  if (languages.includes(requested)) return requested;
  const base = baseLanguage(requested);
  if (base.length > 0) {
    const match = languages.find((language) => baseLanguage(language) === base);
    if (match !== undefined) return match;
  }
  return defaultLocale;
}

function resolveStrings(
  template: TemplatePackage,
  locale: string,
): Readonly<Record<string, string>> {
  const { manifest, strings } = template;
  const bundle = strings[locale] ?? strings[manifest.defaultLocale] ?? {};
  return { ...bundle };
}

function insertEmptyFunctionsSection(
  sections: ComposedSection[],
  order: readonly string[] | undefined,
): ComposedSection[] {
  const result = [...sections];
  if (order !== undefined) {
    const rank = new Map(order.map((key, index) => [key, index] as const));
    result.sort((a, b) => (rank.get(a.key) ?? order.length) - (rank.get(b.key) ?? order.length));
  }
  const heroIndex = result.findIndex((section) => section.id === 'hero');
  const insertAt = heroIndex === -1 ? 0 : heroIndex + 1;
  // The neutral line is engine-injected and appears exactly once, only at zero ticked
  // functions; `composeGuestView` never copies a manifest `functionsEmpty` listing here.
  if (!result.some((section) => section.id === 'functionsEmpty')) {
    result.splice(insertAt, 0, {
      key: 'functionsEmpty',
      id: 'functionsEmpty',
      version: SECTION_LIBRARY.functionsEmpty.version,
    });
  }
  return result;
}

export function composeGuestView(input: ComposeGuestViewInput): GuestViewPayload {
  const guest = parseGuestContext(input.guest);
  const { template, content } = input;
  const { manifest } = template;

  const locale = resolveLocale(manifest.languages, guest.locale, manifest.defaultLocale);
  const script = scriptForLocale(locale);
  const resolvedName: ResolvedGuestName = resolveGuestName(guest, locale, script);

  const ticked = new Set(guest.functionTicks);
  const allowedFunctions = content.functions.filter((fn) => ticked.has(fn.id));
  const tickedKinds = new Set(allowedFunctions.map((fn) => fn.kind));

  const hidden = new Set(content.sections?.hidden ?? []);
  const composed: ComposedSection[] = [];
  for (const section of manifest.sections) {
    // `functionsEmpty` is engine-injected only; the manifest contract rejects it (TPL1-02)
    // and this skip keeps a hand-built package from producing the neutral line or a duplicate.
    if (section.id === 'functionsEmpty') continue;
    const key = sectionInstanceKey(section);
    if (hidden.has(key)) continue;
    if (section.ceremonyKind !== undefined) {
      const hasTickedKind = allowedFunctions.some((fn) => fn.kind === section.ceremonyKind);
      if (!hasTickedKind) continue;
      composed.push({
        key,
        id: section.id,
        ...(section.look !== undefined ? { look: section.look } : {}),
        ceremonyKind: section.ceremonyKind,
        version: section.version ?? sectionDefinitionFor(section).version,
      });
    } else {
      composed.push({
        key,
        id: section.id,
        ...(section.look !== undefined ? { look: section.look } : {}),
        version: section.version ?? sectionDefinitionFor(section).version,
      });
    }
  }
  const sections =
    allowedFunctions.length === 0
      ? insertEmptyFunctionsSection(composed, content.sections?.order)
      : (() => {
          const order = content.sections?.order;
          if (order === undefined) return composed;
          const rank = new Map(order.map((key, index) => [key, index] as const));
          return [...composed].sort(
            (a, b) => (rank.get(a.key) ?? order.length) - (rank.get(b.key) ?? order.length),
          );
        })();

  const sectionIds = new Set(sections.map((section) => section.id));
  // Per-guest asset filter (FR-REN-09): common assets (no ceremonyKind) + assets bound to
  // a function kind this guest is ticked to. An unticked ceremony's assets never enter
  // the payload the browser receives. Licence metadata is stripped (GuestAssetRef).
  const assets: GuestAssetRef[] = manifest.assets
    .filter((asset) => asset.ceremonyKind === undefined || tickedKinds.has(asset.ceremonyKind))
    .map((asset) => ({
      id: asset.id,
      kind: asset.kind,
      contentHash: asset.contentHash,
      mime: asset.mime,
      bytes: asset.bytes,
      ...(asset.ceremonyKind !== undefined ? { ceremonyKind: asset.ceremonyKind } : {}),
      ...(asset.role !== undefined ? { role: asset.role } : {}),
      ...(asset.part !== undefined ? { part: asset.part } : {}),
    }));
  const assetIds = new Set(assets.map((asset) => asset.id));
  const gallery =
    content.gallery === undefined
      ? undefined
      : content.gallery.filter((image) => assetIds.has(image.assetId));
  const variation = resolveTheme(template, content, locale);

  const payload: GuestViewPayload = {
    schemaVersion: '0',
    template: { id: manifest.id, kind: manifest.kind, version: manifest.version },
    locale,
    defaultLocale: manifest.defaultLocale,
    languages: [...manifest.languages],
    direction: directionForLocale(locale),
    tier: input.tier ?? '2d',
    variation: content.variation,
    guest: {
      firstName: guest.firstName,
      name: resolvedName.text,
      ...(guest.nameInScript !== undefined ? { nameInScript: guest.nameInScript } : {}),
      ...(guest.salutation !== undefined ? { salutation: guest.salutation } : {}),
      nameSource: resolvedName.source,
    },
    couple: {
      bride: { name: content.couple.bride.name },
      groom: { name: content.couple.groom.name },
    },
    event: { title: content.event.title, date: content.event.date },
    ...(content.venue !== undefined ? { venue: content.venue } : {}),
    functions: allowedFunctions,
    sections,
    assets,
    ...(content.families !== undefined && sectionIds.has('family')
      ? { families: content.families }
      : {}),
    ...(gallery !== undefined && gallery.length > 0 && sectionIds.has('gallery')
      ? { gallery }
      : {}),
    ...(content.story !== undefined && sectionIds.has('story') ? { story: content.story } : {}),
    ...(content.contacts !== undefined && sectionIds.has('contacts')
      ? { contacts: content.contacts }
      : {}),
    music: {
      source: content.music.source,
      ...(content.music.trackId !== undefined ? { trackId: content.music.trackId } : {}),
      defaultTrackId: manifest.music.defaultTrackId,
      muteButton: true,
    },
    theme: variation,
    strings: resolveStrings(template, locale),
    viewerIsHost: guest.viewerIsHost ?? false,
  };

  return payload;
}
