/**
 * Launch languages and their writing scripts (OD-10 — English, Hindi, Marathi, Gujarati,
 * Bengali, Tamil, Telugu; FR-REN-03 — fonts per script with fallback).
 *
 * Zod-free on purpose so the browser entry (`@inv/template-runtime/client`) can resolve the
 * script of the guest's locale without pulling the contract's zod runtime into the bundle
 * (TPL1-01). The theme token schema in `contract.ts` uses the same tables to require a font
 * entry for every non-Latin script a template declares in `manifest.languages`.
 */

/** The seven launch languages of OD-10, as BCP-47 base codes. */
export const LAUNCH_LANGUAGES = ['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te'] as const;

export type LaunchLanguage = (typeof LAUNCH_LANGUAGES)[number];

/** The six scripts the seven launch languages are written in. */
export const SCRIPT_CODES = [
  'latin',
  'devanagari',
  'gujarati',
  'bengali',
  'tamil',
  'telugu',
] as const;

export type ScriptCode = (typeof SCRIPT_CODES)[number];

/** Language → script table for the launch languages (hi and mr share Devanagari). */
export const LAUNCH_LANGUAGE_SCRIPTS: Readonly<Record<LaunchLanguage, ScriptCode>> = {
  en: 'latin',
  hi: 'devanagari',
  mr: 'devanagari',
  gu: 'gujarati',
  bn: 'bengali',
  ta: 'tamil',
  te: 'telugu',
};

const LANGUAGE_SCRIPT_LOOKUP: Readonly<Record<string, ScriptCode>> = LAUNCH_LANGUAGE_SCRIPTS;

/** BCP-47 base language of a locale tag (`hi-IN` → `hi`, `en` → `en`; `''` when empty). */
export function baseLanguage(locale: string): string {
  return locale.split('-')[0]?.toLowerCase() ?? '';
}

/**
 * Script of a BCP-47 locale (`hi`, `hi-IN`, `mr-IN`, …) for the launch languages; `null`
 * for a language outside the OD-10 table (the template's base `display`/`body` fonts apply).
 */
export function scriptForLocale(locale: string): ScriptCode | null {
  return LANGUAGE_SCRIPT_LOOKUP[baseLanguage(locale)] ?? null;
}

/**
 * Base language codes written right-to-left. None of the seven OD-10 launch languages is
 * RTL (all are `ltr`); the table is here so a later language added as data (DATA_MODEL
 * `languages.direction`) still gets the right `dir` without a renderer change.
 */
export const RTL_LANGUAGE_BASES = [
  'ar',
  'ur',
  'fa',
  'he',
  'ps',
  'sd',
  'ug',
  'yi',
  'dv',
  'ckb',
] as const;

const RTL_BASE_SET: ReadonlySet<string> = new Set(RTL_LANGUAGE_BASES);

export type TextDirection = 'ltr' | 'rtl';

/** Writing direction of a BCP-47 locale: `rtl` for the RTL base languages, else `ltr`. */
export function directionForLocale(locale: string): TextDirection {
  return RTL_BASE_SET.has(baseLanguage(locale)) ? 'rtl' : 'ltr';
}
