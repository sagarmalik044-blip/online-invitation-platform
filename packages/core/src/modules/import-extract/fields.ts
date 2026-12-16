/**
 * Field rules: Indian phone regex → libphonenumber-js (region IN) → E.164, name rules,
 * persons/count rules. Ported from the OCR-SPIKE-1 pipeline; every pattern and limit is
 * read from config (R-1). No model is involved: phones are *always* normalised by
 * libphonenumber-js (ADR-011 §2).
 */
import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
import type { ExtractionConfig } from './config.ts';

export interface CompiledRules {
  readonly phoneFirst: RegExp;
  readonly garbledFirst: RegExp;
  readonly inputError: RegExp;
  readonly leadingBullets: RegExp;
  readonly leadingSerial: RegExp;
  readonly leadingSerialSpace: RegExp;
  readonly trailingSeparators: RegExp;
  readonly edgeQuotes: RegExp;
  readonly personsParenthesised: RegExp;
  readonly personsTrailing: RegExp;
  readonly headerWords: ReadonlySet<string>;
}

function compile(source: string, flags: string, label: string): RegExp {
  try {
    return new RegExp(source, flags);
  } catch (error) {
    throw new TypeError(`Invalid regex in import-extract config (${label})`, { cause: error });
  }
}

export function compileRules(config: ExtractionConfig): CompiledRules {
  const phoneFlags = config.phone.regexFlags.replace(/g/g, '');
  return {
    phoneFirst: compile(config.phone.regex, phoneFlags, 'phone.regex'),
    garbledFirst: compile(config.phone.garbledRegex, '', 'phone.garbledRegex'),
    inputError: compile(config.ocr.inputErrorPattern, '', 'ocr.inputErrorPattern'),
    leadingBullets: compile(
      config.name.patterns.leadingBullets,
      '',
      'name.patterns.leadingBullets',
    ),
    leadingSerial: compile(config.name.patterns.leadingSerial, '', 'name.patterns.leadingSerial'),
    leadingSerialSpace: compile(
      config.name.patterns.leadingSerialSpace,
      '',
      'name.patterns.leadingSerialSpace',
    ),
    trailingSeparators: compile(
      config.name.patterns.trailingSeparators,
      '',
      'name.patterns.trailingSeparators',
    ),
    edgeQuotes: compile(config.name.patterns.edgeQuotes, '', 'name.patterns.edgeQuotes'),
    personsParenthesised: compile(
      config.persons.parenthesisedRegex,
      '',
      'persons.parenthesisedRegex',
    ),
    personsTrailing: compile(config.persons.trailingRegex, '', 'persons.trailingRegex'),
    headerWords: new Set(config.name.headerWords.map((word) => word.toLowerCase())),
  };
}

/** Normalise a phone candidate (national formats from the regex) to E.164, or null. */
export function toE164(raw: string, config: ExtractionConfig): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  const { countryCode, nationalLength, trunkPrefix, country } = config.phone;
  let candidate: string | null = null;
  if (digits.length === nationalLength) {
    candidate = `+${countryCode}${digits}`;
  } else if (
    digits.length === nationalLength + trunkPrefix.length &&
    digits.startsWith(trunkPrefix)
  ) {
    candidate = `+${countryCode}${digits.slice(trunkPrefix.length)}`;
  } else if (
    digits.length === countryCode.length + nationalLength &&
    digits.startsWith(countryCode)
  ) {
    candidate = `+${digits}`;
  }
  if (candidate === null) return null;
  try {
    const parsed = parsePhoneNumberFromString(candidate, country as CountryCode);
    if (parsed !== undefined && parsed.isValid()) return parsed.number; // E.164
    return null;
  } catch {
    return null;
  }
}

function cleanNamePart(
  prefix: string,
  config: ExtractionConfig,
  rules: CompiledRules,
): string | null {
  let s = prefix.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < config.name.stripIterations; i += 1) {
    const before = s;
    s = s.replace(rules.leadingBullets, '');
    s = s.replace(rules.leadingSerial, '');
    s = s.replace(rules.leadingSerialSpace, '');
    if (s === before) break;
  }
  s = s.replace(rules.trailingSeparators, '');
  s = s.replace(rules.edgeQuotes, '');
  s = s.replace(/\s+/g, ' ').trim();
  if (s.length === 0) return null;
  if (s.length > config.name.maxLength) return null;
  if (/\d/.test(s)) return null;
  if (!/\p{L}/u.test(s)) return null;
  if (rules.headerWords.has(s.toLowerCase())) return null;
  return s;
}

function parsePersons(
  suffix: string,
  config: ExtractionConfig,
  rules: CompiledRules,
): number | null {
  if (!suffix) return null;
  const s = suffix.replace(/\s+/g, ' ').trim();
  if (s.length === 0) return null;
  const paren = rules.personsParenthesised.exec(s);
  if (paren !== null) {
    const value = Number(paren[1]);
    return Number.isInteger(value) && value >= config.persons.min && value <= config.persons.max
      ? value
      : null;
  }
  const match = rules.personsTrailing.exec(s);
  if (match === null) return null;
  const value = Number(match[1]);
  return Number.isInteger(value) && value >= config.persons.min && value <= config.persons.max
    ? value
    : null;
}

export interface ParsedFields {
  readonly name: string | null;
  readonly phoneRaw: string;
  readonly phoneE164: string | null;
  readonly persons: number | null;
  readonly rawLine: string;
}

/**
 * Parse one text line into guest-row fields. Returns null when the line has no phone-like
 * content. A line with a garbled digit-run (≥ minGarbledDigits) still becomes a row so a
 * bad phone counts as a wrong value for review, never as a silent miss.
 */
export function parseLine(
  text: string,
  config: ExtractionConfig,
  rules: CompiledRules,
): ParsedFields | null {
  const s = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length === 0) return null;

  let rawPhone: string;
  let start: number;
  let end: number;
  const phoneMatch = rules.phoneFirst.exec(s);
  if (phoneMatch !== null) {
    rawPhone = phoneMatch[0];
    start = phoneMatch.index;
    end = phoneMatch.index + phoneMatch[0].length;
  } else {
    const fallback = rules.garbledFirst.exec(s);
    if (fallback === null) return null;
    const digits = fallback[0].replace(/\D/g, '');
    if (digits.length < config.phone.minGarbledDigits) return null;
    rawPhone = fallback[0];
    start = fallback.index;
    end = fallback.index + fallback[0].length;
  }

  const prefix = s.slice(0, start);
  const suffix = s.slice(end);
  const name = cleanNamePart(prefix, config, rules);
  const phoneE164 = toE164(rawPhone, config);
  const persons = parsePersons(suffix, config, rules);
  return { name, phoneRaw: rawPhone, phoneE164, persons, rawLine: s };
}
