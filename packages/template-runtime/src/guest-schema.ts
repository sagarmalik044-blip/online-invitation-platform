import { z } from '@inv/contracts';

/**
 * The zod schema of the per-guest fields (`GuestContext`) and the tier enum — the server
 * entry's contract for what a `guest-view` request may carry.
 *
 * Kept out of `guest.ts` on purpose: `composeGuestView` is exported from the browser entry
 * (`@inv/template-runtime/client`), so the module it lives in must not import zod
 * (TPL1-01). `parseGuestContext` in `guest.ts` implements the same rules without zod and
 * `guest.test.ts` proves both agree; the fixture guest set validates under both.
 */

/**
 * `nameTranslations` (TPL-ENGINE-4) carries the pre-computed per-language name forms from
 * `name_transliterations` (`{ language, text, source: 'engine' | 'host' }`); `host` always
 * wins. The runtime never calls a model or the network for it (`transliteration.ts`).
 */
export const guestNameTranslationSchema = z.strictObject({
  language: z.string().min(1).max(15).regex(/\S/, 'language must not be blank'),
  text: z.string().min(1).max(80).regex(/\S/, 'name text must not be blank'),
  source: z.enum(['engine', 'host']),
});

export const guestContextSchema = z.strictObject({
  firstName: z.string().min(1).max(80).regex(/\S/, 'firstName must not be blank'),
  nameInScript: z.string().min(1).max(80).regex(/\S/, 'nameInScript must not be blank').optional(),
  salutation: z.string().min(1).max(40).optional(),
  locale: z.string().max(15),
  functionTicks: z.array(z.string().min(1).max(64)).max(30),
  nameTranslations: z
    .array(guestNameTranslationSchema)
    .max(14)
    .refine(
      (entries) => {
        const seen = new Set<string>();
        for (const entry of entries) {
          const key = `${entry.language.toLowerCase()}|${entry.source}`;
          if (seen.has(key)) return false;
          seen.add(key);
        }
        return true;
      },
      { message: 'nameTranslations has a duplicate language/source entry' },
    )
    .optional(),
  viewerIsHost: z.boolean().optional(),
});

export const templateTierSchema = z.enum(['static', '2d', '3d-low', '3d-high']);
