/**
 * `@inv/template-runtime/client` — the browser-safe surface: the composed payload, the
 * React renderer, per-guest composition and the tier rule. It carries **no
 * `react-dom/server` and no zod** (no `@inv/contracts` runtime import either — the date
 * helper is the zod-free `src/time.ts`), which the bundle-size gate measures and asserts
 * (NFR-PF-05; TPL1-01).
 *
 * `guestContextSchema` / `templateTierSchema` (zod) live in `guest-schema.ts` and are
 * exported from the package index only; this entry exposes the zod-free `parseGuestContext`.
 */
export { buildThemeCss, interpolate, Invitation, InvitationView } from './render.ts';
export type { InvitationProps } from './render.ts';
export {
  composeGuestView,
  parseGuestContext,
  resolveLocale,
  TEMPLATE_TIERS,
  type ComposedSection,
  type ComposeGuestViewInput,
  type EffectiveFonts,
  type GuestAssetRef,
  type GuestContext,
  type GuestViewPayload,
  type ResolvedTheme,
  type TemplateTier,
} from './guest.ts';
export { resolveGuestName } from './transliteration.ts';
export type {
  GuestNameInput,
  GuestNameSource,
  GuestNameTranslation,
  ResolvedGuestName,
  ResolvedNameSource,
} from './transliteration.ts';
export { kindAdapterFor, KIND_ADAPTERS, selectRenderTier } from './kinds.ts';
export type {
  DeviceSignals,
  KindSupport,
  RendererFamily,
  TemplateKindAdapterDefinition,
} from './kinds.ts';
export {
  SECTION_IDS,
  SECTION_LIBRARY,
  SECTION_REGISTRY_VERSION,
  sectionInstanceKey,
  sectionPropsSchema,
} from './registry.ts';
export type {
  SectionA11yContract,
  SectionDefinition,
  SectionId,
  SectionPropsSchema,
  SectionPropSchema,
  SectionReducedMotion,
  SectionReducedMotionMode,
} from './registry.ts';
export {
  LAUNCH_LANGUAGES,
  LAUNCH_LANGUAGE_SCRIPTS,
  RTL_LANGUAGE_BASES,
  SCRIPT_CODES,
  baseLanguage,
  directionForLocale,
  scriptForLocale,
} from './scripts.ts';
export type { LaunchLanguage, ScriptCode, TextDirection } from './scripts.ts';
export type {
  AssetRef,
  Fonts,
  GeometryTokens,
  MotionTokens,
  Palette,
  TemplateKind,
} from './contract.ts';
export type {
  Contact,
  FamilyGroup,
  GalleryImage,
  HostContent,
  InvitationFunction,
  StoryEntry,
  Venue,
} from './content.ts';
