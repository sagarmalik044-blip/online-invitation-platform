/**
 * The config registry (DEVELOPMENT_STANDARDS §13; P5-10).
 *
 * Every flag key and every admin settings key the API/worker code reads is declared here as
 * data: owner module, type, the seeded default, the **declared safe value**, the admin screen
 * that edits it and the governance its change needs. `pnpm config:check` reads this file:
 *
 *  - a flag key passed to `flags.bool(...)` / `flags.variant(...)` that is not declared here fails;
 *  - a declared entry with no matching seed row in `packages/db/scripts/seed.mjs` (or a seed
 *    default that differs from the declared one) fails;
 *  - a kill switch whose declared safe value is not OFF (`false`) fails.
 *
 * Scope of this card: the flag catalogue (seed.mjs line 118: "the flag catalogue is P5-10's,
 * not a schema object") and the login-method toggles `GET /v1/auth/methods` reads. Further
 * settings, translation namespaces and provider ports join with the modules that own them.
 */

export type FlagType = 'BOOLEAN' | 'VARIANT' | 'NUMBER';
export type SettingValueType = 'BOOLEAN' | 'INTEGER' | 'STRING' | 'JSON';
export type ConfigValue = boolean | string | number | null;

export interface FlagDefinition {
  readonly kind: 'flag';
  readonly key: string;
  readonly ownerModule: string;
  readonly type: FlagType;
  /** The seed value of `feature_flags.default_value`: the declared default (evaluation tier 3). */
  readonly defaultValue: ConfigValue;
  /**
   * The declared safe value: returned on an unknown flag, a failed store read or a missing
   * version (KERNEL.md §11; P5-10 card). For a kill switch it is always OFF (`false`) —
   * never `true` by accident.
   */
  readonly safeValue: ConfigValue;
  readonly killSwitch: boolean;
  /** Admin screen route that edits it (FRONTEND_ARCHITECTURE §2 admin routes). */
  readonly adminScreen: string;
  /** `admin ‡` in ENDPOINT_CATALOGUE_R1 §15: ‡ means step-up re-authentication. */
  readonly requiresStepUp: boolean;
  readonly requiresMakerChecker: boolean;
}

export interface SettingDefinition {
  readonly kind: 'setting';
  readonly key: string;
  readonly ownerModule: string;
  readonly valueType: SettingValueType;
  readonly defaultValue: ConfigValue;
  readonly adminScreen: string;
  readonly requiresStepUp: boolean;
  readonly requiresMakerChecker: boolean;
  readonly note: string;
}

/**
 * The flag catalogue (P5-10). The six kill switches of ADR-012 §6 / the P5-04 seed
 * (external dependencies + the 3D tier) plus the kill switch for the third-party Facebook
 * login (MODULE_SPECS §5: every launch feature, including each login method, has a flag and
 * a kill switch; ADR-012 §6: a kill switch for every external dependency).
 *
 * Order is the seed order; key names follow the seed's `<module>.<feature>.enabled` style.
 */
export const FLAG_REGISTRY = [
  {
    kind: 'flag',
    key: 'payments.enabled',
    ownerModule: 'payments',
    type: 'BOOLEAN',
    defaultValue: true,
    safeValue: false,
    killSwitch: true,
    adminScreen: '/features',
    requiresStepUp: true,
    requiresMakerChecker: false,
  },
  {
    kind: 'flag',
    key: 'gifts.enabled',
    ownerModule: 'gifts',
    type: 'BOOLEAN',
    defaultValue: true,
    safeValue: false,
    killSwitch: true,
    adminScreen: '/features',
    requiresStepUp: true,
    requiresMakerChecker: false,
  },
  {
    kind: 'flag',
    key: 'ai.enabled',
    ownerModule: 'ai',
    type: 'BOOLEAN',
    defaultValue: true,
    safeValue: false,
    killSwitch: true,
    adminScreen: '/features',
    requiresStepUp: true,
    requiresMakerChecker: false,
  },
  {
    kind: 'flag',
    key: 'uploads.enabled',
    ownerModule: 'media',
    type: 'BOOLEAN',
    defaultValue: true,
    safeValue: false,
    killSwitch: true,
    adminScreen: '/features',
    requiresStepUp: true,
    requiresMakerChecker: false,
  },
  {
    kind: 'flag',
    key: 'three_d.enabled',
    ownerModule: 'templates',
    type: 'BOOLEAN',
    defaultValue: true,
    safeValue: false,
    killSwitch: true,
    adminScreen: '/features',
    requiresStepUp: true,
    requiresMakerChecker: false,
  },
  {
    kind: 'flag',
    key: 'whatsapp_api.enabled',
    ownerModule: 'notifications',
    type: 'BOOLEAN',
    defaultValue: false,
    safeValue: false,
    killSwitch: true,
    adminScreen: '/features',
    requiresStepUp: true,
    requiresMakerChecker: false,
  },
  {
    kind: 'flag',
    key: 'auth.facebook.enabled',
    ownerModule: 'auth',
    type: 'BOOLEAN',
    defaultValue: true,
    safeValue: false,
    killSwitch: true,
    adminScreen: '/features',
    requiresStepUp: true,
    requiresMakerChecker: false,
  },
] as const satisfies readonly FlagDefinition[];

export type FlagDefinitionEntry = (typeof FLAG_REGISTRY)[number];
export type FlagKey = FlagDefinitionEntry['key'];

export function getFlagDefinition(key: string): FlagDefinition | undefined {
  return FLAG_REGISTRY.find((entry) => entry.key === key);
}

export function isRegisteredFlagKey(key: string): key is FlagKey {
  return FLAG_REGISTRY.some((entry) => entry.key === key);
}

/**
 * The login-method toggles `GET /v1/auth/methods` reads from `platform_settings`
 * (ENDPOINT_CATALOGUE_R1 §1; L-15; owner rule R-1). Keys and defaults live here so the route
 * has no hand-written key strings or defaults; the values are seeded data
 * (`packages/db/scripts/seed.mjs`).
 */
export const LOGIN_METHOD_SETTINGS = {
  emailPassword: { key: 'auth.email_password_enabled', defaultValue: true },
  magicLink: { key: 'auth.magic_link_enabled', defaultValue: true },
  facebook: { key: 'auth.facebook_enabled', defaultValue: true },
  google: { key: 'auth.google_enabled', defaultValue: false },
} as const satisfies Record<string, { readonly key: string; readonly defaultValue: boolean }>;

const LOGIN_METHOD_ADMIN_SCREEN = '/settings/platform';

export const SETTING_REGISTRY: readonly SettingDefinition[] = [
  {
    kind: 'setting',
    key: LOGIN_METHOD_SETTINGS.emailPassword.key,
    ownerModule: 'auth',
    valueType: 'BOOLEAN',
    defaultValue: LOGIN_METHOD_SETTINGS.emailPassword.defaultValue,
    adminScreen: LOGIN_METHOD_ADMIN_SCREEN,
    requiresStepUp: true,
    requiresMakerChecker: false,
    note: 'Email + password login toggle (L-15; ADR-014 Amendment 2).',
  },
  {
    kind: 'setting',
    key: LOGIN_METHOD_SETTINGS.magicLink.key,
    ownerModule: 'auth',
    valueType: 'BOOLEAN',
    defaultValue: LOGIN_METHOD_SETTINGS.magicLink.defaultValue,
    adminScreen: LOGIN_METHOD_ADMIN_SCREEN,
    requiresStepUp: true,
    requiresMakerChecker: false,
    note: 'Magic-link login toggle (L-15; ADR-014 Amendment 2).',
  },
  {
    kind: 'setting',
    key: LOGIN_METHOD_SETTINGS.facebook.key,
    ownerModule: 'auth',
    valueType: 'BOOLEAN',
    defaultValue: LOGIN_METHOD_SETTINGS.facebook.defaultValue,
    adminScreen: LOGIN_METHOD_ADMIN_SCREEN,
    requiresStepUp: true,
    requiresMakerChecker: false,
    note: 'Facebook login toggle (L-15); the kill switch flag is `auth.facebook.enabled`.',
  },
  {
    kind: 'setting',
    key: LOGIN_METHOD_SETTINGS.google.key,
    ownerModule: 'auth',
    valueType: 'BOOLEAN',
    defaultValue: LOGIN_METHOD_SETTINGS.google.defaultValue,
    adminScreen: LOGIN_METHOD_ADMIN_SCREEN,
    requiresStepUp: true,
    requiresMakerChecker: false,
    note: 'Google login toggle, off at launch (L-15).',
  },
];
