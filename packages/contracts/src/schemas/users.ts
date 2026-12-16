import { z } from '../openapi.ts';

/**
 * Users module — the caller's own profile (ENDPOINT_CATALOGUE_R1 §2; FR-USER-01; P6-01).
 *
 *   GET   /me                             → profile
 *   PATCH /me   {name?, phone?, locale?}  → profile   (naturally idempotent, `N`)
 *
 * Field mapping to the `users` table (schema.prisma, parity-locked):
 *   userId → id, email → email, emailVerified → email_verified_at !== null,
 *   phone → phone_e164, locale → locale.
 *
 * What the contract deliberately does NOT carry:
 * - `email` is read-only here: FR-USER-01 says an email change requires verification, which
 *   is a separate auth flow. The strict body schema rejects `email` as an unknown field.
 * - notification preferences: FR-USER-01 lists them on the profile, but their storage has no
 *   table in the schema yet (PHASE6-PLAN G3) and the catalogue's own endpoint for them is
 *   `/me/notification-preferences` (§2, P6-19). They are not invented here.
 * - `locale` is validated as a BCP-47 tag *shape* only, never against a hard-coded language
 *   list (R-1): the language registry (`languages`, P6-22) decides which locales are offered.
 * - `phone` is E.164 (the `users.phone_e164` column): FR-USER-01 stores it as a contact
 *   detail. Local-format normalisation (default region IN) belongs to the guests import
 *   path (FR-GST-06, P6-05); this body takes the canonical form directly.
 */

/** ITU-T E.164: `+`, a non-zero country digit, then 7–14 more digits (max 15 total). */
export const E164_PHONE_PATTERN = /^\+[1-9]\d{7,14}$/;

/** BCP-47-shaped language tag, e.g. `en-IN`, `hi-IN`, `en`. Shape only — not a language list. */
export const BCP47_LOCALE_PATTERN = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

const nameSchema = z.string().min(1).max(200).regex(/\S/, 'name must not be blank');

const phoneSchema = z.string().regex(E164_PHONE_PATTERN, 'phone must be E.164, e.g. +919876543210');

const localeSchema = z
  .string()
  .min(2)
  .max(35)
  .regex(BCP47_LOCALE_PATTERN, 'locale must be a BCP-47 tag, e.g. en-IN');

/**
 * The stored profile as the API returns it (FR-USER-01). `phone` is nullable (the column is);
 * every other field is always present. Email is part of the profile but not editable here.
 */
export const userProfileSchema = z
  .strictObject({
    userId: z.uuid(),
    email: z.email(),
    emailVerified: z.boolean(),
    name: z.string().min(1),
    phone: phoneSchema.nullable(),
    locale: localeSchema,
  })
  .openapi('UserProfile');

export type UserProfile = z.infer<typeof userProfileSchema>;

/**
 * `PATCH /me` body (ENDPOINT_CATALOGUE_R1 §2): `{name?, phone?, locale?}`. At least one field
 * must be present; `phone: null` clears the stored phone. Unknown fields (including `email`)
 * are rejected (API_CONVENTIONS §4).
 */
export const updateMeRequestSchema = z
  .strictObject({
    name: nameSchema.optional(),
    phone: phoneSchema.nullable().optional(),
    locale: localeSchema.optional(),
  })
  .refine(
    (value) => value.name !== undefined || value.phone !== undefined || value.locale !== undefined,
    { message: 'at least one field must be provided' },
  )
  .openapi('UpdateMeRequest');

export type UpdateMeRequest = z.infer<typeof updateMeRequestSchema>;
