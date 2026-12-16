/**
 * `@inv/template-runtime` — template package contract v0, validator, per-guest composition,
 * renderer and the host customisation layer (ADR-003; ADR-015; P6-03 / TPL-ENGINE-1).
 *
 * Import through this index (or `@inv/template-runtime/client` for the browser-safe subset).
 */
export {
  assetKindSchema,
  assetLicenceSchema,
  assetRefSchema,
  contentHashSchema,
  fontsSchema,
  geometrySchema,
  hexColorSchema,
  issuesFromZodError,
  languageCodeSchema,
  LICENCE_STATES,
  licenceStateSchema,
  motionPresetSchema,
  motionSchema,
  NOT_LICENCE_CLEAN_NOTE,
  paletteExtraKeySchema,
  paletteExtraSchema,
  paletteSchema,
  parseTemplatePackage,
  perfBudgetSchema,
  scriptFontsSchema,
  semverSchema,
  SLOT_KEYS,
  SLOT_LIBRARY,
  templateDataSchemaSchema,
  templateIdSchema,
  templateKindSchema,
  templateManifestSchema,
  templateMusicSchema,
  templatePackageSchema,
  templateSectionSchema,
  templateSlotSchema,
  templateStringsSchema,
  themeSchema,
  THEME_TOKENS_VERSION,
  variationSchema,
} from './contract.ts';
export type {
  AssetKind,
  AssetLicence,
  AssetRef,
  Fonts,
  GeometryTokens,
  LicenceState,
  MotionPreset,
  MotionTokens,
  Palette,
  PaletteExtra,
  PerfBudget,
  ScriptFonts,
  TemplateDataSchema,
  TemplateKind,
  TemplateManifest,
  TemplateMusic,
  TemplatePackage,
  TemplateSection,
  TemplateSlot,
  TemplateStrings,
  TemplateVariation,
  ThemeTokens,
  SlotKey,
  ValidationIssue,
  ValidationResult,
} from './contract.ts';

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

export {
  contactSchema,
  familyGroupSchema,
  galleryImageSchema,
  hostContentPatchSchema,
  hostContentSchema,
  invitationFunctionSchema,
  storyEntrySchema,
  validateHostContent,
  venueSchema,
} from './content.ts';
export type {
  Contact,
  FamilyGroup,
  GalleryImage,
  HostContent,
  HostContentPatch,
  InvitationFunction,
  StoryEntry,
  Venue,
} from './content.ts';

export { composeGuestView, parseGuestContext, resolveLocale, TEMPLATE_TIERS } from './guest.ts';
export type {
  ComposedSection,
  ComposeGuestViewInput,
  EffectiveFonts,
  GuestAssetRef,
  GuestContext,
  GuestViewPayload,
  ResolvedTheme,
  TemplateTier,
} from './guest.ts';

export { resolveGuestName } from './transliteration.ts';
export type {
  GuestNameInput,
  GuestNameSource,
  GuestNameTranslation,
  ResolvedGuestName,
  ResolvedNameSource,
} from './transliteration.ts';

// The zod schemas of the per-guest fields live in their own module so the browser entry
// (which exports `composeGuestView`) stays zod-free (TPL1-01).
export {
  guestContextSchema,
  guestNameTranslationSchema,
  templateTierSchema,
} from './guest-schema.ts';

export { kindAdapterFor, KIND_ADAPTERS, selectRenderTier } from './kinds.ts';
export type {
  DeviceSignals,
  KindSupport,
  RendererFamily,
  TemplateKindAdapterDefinition,
} from './kinds.ts';

export { buildThemeCss, interpolate, Invitation, InvitationView } from './render.ts';
export type { InvitationProps } from './render.ts';

export {
  renderInvitationByKind,
  renderInvitationDocument,
  renderInvitationToHtml,
} from './server.ts';
export type { RenderByKindResult } from './server.ts';

export { applyHostEdit, createHostDraft, etagForRevision } from './customise.ts';
export type {
  ApplyHostEditInput,
  HostDraft,
  HostDraftResult,
  HostEditResult,
} from './customise.ts';

export {
  SECTION_IDS,
  SECTION_LIBRARY,
  SECTION_REGISTRY_VERSION,
  registeredLookKeys,
  sectionDefinitionFor,
  sectionInstanceKey,
  sectionPropsSchema,
} from './registry.ts';
export type {
  ResolvedSectionDefinition,
  SectionA11yContract,
  SectionDefinition,
  SectionId,
  SectionLookDefinition,
  SectionPropsSchema,
  SectionPropSchema,
  SectionReducedMotion,
  SectionReducedMotionMode,
} from './registry.ts';

export { LOOK_COMPONENTS, lookKeysOf, buildLookCss } from './looks.ts';
export type { LookProps } from './looks.ts';

// TPL-ENGINE-5: asset intake pipeline, licence gate and QA matrix runner (server/engine entry;
// deliberately NOT exported from `@inv/template-runtime/client` — the guest bundle stays lean).
export {
  ASSET_INTAKE_STAGES,
  ASSET_INTAKE_VERSION,
  ASSET_KIND_TO_DB_KIND,
  assetStorageKey,
  createMemoryQuarantine,
  DEFAULT_ASSET_INTAKE_LIMITS,
  devScanStub,
  intakeTemplateAssets,
  licenceKeyFor,
  sha256Hex,
} from './asset-intake.ts';
export type {
  AcceptedTemplateAssets,
  AssetIntakeFile,
  AssetIntakeInput,
  AssetIntakeLimits,
  AssetIntakeResult,
  AssetIntakeStage,
  AssetQuarantine,
  AssetScanHook,
  AssetScanRequest,
  AssetScanVerdict,
  DbAssetKind,
  IntakeAssetTrace,
  LicenceContractRow,
  QuarantineCommit,
  QuarantineStagedAsset,
  TemplateAssetContractRow,
} from './asset-intake.ts';

export {
  createLicenceGateHook,
  evaluateLicenceGate,
  LICENCE_GATE_CODES,
  LICENCE_GATE_MODES,
  LICENCE_GATE_RULES,
} from './licence-gate.ts';
export type {
  LicenceGateCode,
  LicenceGateFinding,
  LicenceGateInput,
  LicenceGateMode,
  LicenceGateModeRule,
  LicenceGateResult,
  LicencePublishGateHook,
} from './licence-gate.ts';

export {
  ceremonyCombinations,
  detectInAppBrowser,
  QA_CEREMONY_COMBINATION_MODES,
  QA_CHECK_TYPES,
  QA_DEVICES,
  QA_IN_APP_BROWSER_PROFILES,
  QA_MATRIX_DEFAULTS,
  QA_MATRIX_VERSION,
  QA_NAME_SAMPLES,
  QA_NAME_SHAPES,
  QA_NETWORK_PROFILES,
  QA_SEVERITIES,
  runTemplateQa,
} from './qa-matrix.ts';
export type {
  QaCeremonyCombination,
  QaCeremonyCombinationMode,
  QaCheckType,
  QaDeviceProfile,
  QaInAppBrowserProfile,
  QaMatrixCell,
  QaMatrixConfig,
  QaMatrixManifest,
  QaMeasurements,
  QaNameSample,
  QaNameShape,
  QaNetworkProfile,
  QaSeverity,
  RunTemplateQaInput,
  TemplateQaFindingRow,
  TemplateQaResult,
  TemplateQaRunRow,
} from './qa-matrix.ts';
