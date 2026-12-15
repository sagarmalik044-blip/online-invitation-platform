import { baseLanguage, type ScriptCode } from './scripts.ts';

/**
 * Per-guest name transliteration hook (L-3; FR-GST-13; AI_ARCHITECTURE §18;
 * TPL-ENGINE-4).
 *
 * The runtime does NOT transliterate, call a model or touch the network. The host-side
 * `localization.transliterate` job (P6-22) pre-computes each guest name per language
 * (deterministic dictionary/rule engine first, host correction always allowed) into
 * `name_transliterations` rows and passes them in as `GuestContext.nameTranslations`
 * (`{ language, text, source: 'engine' | 'host' }`).
 *
 * Resolution is deterministic and never blank (FR-REN-06, FRONTEND_ARCHITECTURE §6):
 *
 *   1. a `host` entry for the rendered invitation locale (the host correction always wins);
 *   2. an `engine` entry for the rendered invitation locale (the pre-computed result);
 *   3. the legacy single `nameInScript` field, ONLY when the rendered locale's script is a
 *      non-Latin launch script (it is "the name in the invitation's script", not a name
 *      for an English/Latin invitation);
 *   4. the guest's original `firstName` (Latin or whatever was entered) — never a blank.
 *
 * Zod-free on purpose: the module is part of the browser entry
 * (`@inv/template-runtime/client`). The matching zod rules live in `guest-schema.ts`.
 */

/** Who produced one pre-computed name form. `host` always beats `engine`. */
export type GuestNameSource = 'engine' | 'host';

/** One pre-computed per-language form of a guest's name (a `name_transliterations` row). */
export interface GuestNameTranslation {
  /** BCP-47 language code of the invitation this form is for (e.g. `hi`, `mr`, `gu`). */
  readonly language: string;
  /** The pre-computed name text (never blank; 1–80 characters). */
  readonly text: string;
  /** `host` = host correction (wins); `engine` = pre-computed deterministic/AI result. */
  readonly source: GuestNameSource;
}

/** Which input supplied the name the renderer shows. */
export type ResolvedNameSource = GuestNameSource | 'nameInScript' | 'original';

export interface ResolvedGuestName {
  readonly text: string;
  readonly source: ResolvedNameSource;
}

export interface GuestNameInput {
  readonly firstName: string;
  readonly nameInScript?: string | undefined;
  readonly nameTranslations?: readonly GuestNameTranslation[] | undefined;
}

function matchesLanguage(entryLanguage: string, resolvedLocale: string): boolean {
  return baseLanguage(entryLanguage) === baseLanguage(resolvedLocale);
}

/**
 * Pick the guest name to render for one resolved invitation locale. Pure and
 * deterministic: same inputs → same output; the input object is never mutated.
 */
export function resolveGuestName(
  input: GuestNameInput,
  resolvedLocale: string,
  resolvedScript: ScriptCode | null,
): ResolvedGuestName {
  const entries = (input.nameTranslations ?? []).filter((entry) =>
    matchesLanguage(entry.language, resolvedLocale),
  );
  const host = entries.find((entry) => entry.source === 'host');
  if (host !== undefined) return { text: host.text, source: 'host' };
  const engine = entries.find((entry) => entry.source === 'engine');
  if (engine !== undefined) return { text: engine.text, source: 'engine' };
  if (input.nameInScript !== undefined && resolvedScript !== null && resolvedScript !== 'latin') {
    return { text: input.nameInScript, source: 'nameInScript' };
  }
  return { text: input.firstName, source: 'original' };
}
