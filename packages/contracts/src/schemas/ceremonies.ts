import { isoDateTimeSchema } from './common.ts';
import { localDateTimeSchema } from './local-time.ts';
import { z } from '../openapi.ts';

/**
 * Events module — the event's functions (ceremonies) (ENDPOINT_CATALOGUE_R1 §5, lines 102–104;
 * FR-EVT-03; L-2; MR-04; DATA_MODEL §5 `ceremonies`).
 *
 * The R1 "Hello module": a wedding's functions (mehendi, sangeet, wedding, reception) are
 * rows of `ceremonies` under an event. The host (workspace owner) creates, edits and removes
 * them; each is independently editable (FR-EVT-03). Paths are the catalogue's:
 *
 *   POST   /events/{eventId}/ceremonies              → ceremony   (Idempotency-Key required)
 *   PATCH  /events/{eventId}/ceremonies/{ceremonyId} → ceremony   (If-Match required)
 *   DELETE /events/{eventId}/ceremonies/{ceremonyId} → 204        (guest ticks removed)
 *
 * Field mapping to the `ceremonies` table (schema.prisma, parity-locked):
 *   name → name, kind → kind, startsAt → starts_at, endsAt → ends_at, venue.venueId → venue_id,
 *   dressCode → dress_code, sort → sort.
 *
 * `venue?` in the catalogue body names the venue of the function. The table stores
 * `venue_id` (FK → venues, same event); the contract carries it as `{ venueId }` so the
 * request says which field is the reference and `null` clears it on PATCH.
 */

/** A venue reference for a function: an existing `venues` row of the same event. */
export const ceremonyVenueSchema = z
  .strictObject({
    venueId: z.uuid(),
  })
  .openapi('CeremonyVenue');

export type CeremonyVenue = z.infer<typeof ceremonyVenueSchema>;

const nameSchema = z.string().min(1).max(200).regex(/\S/, 'name must not be blank');

const kindSchema = z.string().min(1).max(80);

const dressCodeSchema = z.string().min(1).max(200);

/** Sort order within the event; small integer, default 0 in the table. */
const sortSchema = z.number().int().min(0).max(1_000_000);

/**
 * The stored function as the API returns it. Instants are UTC ISO-8601 (`startsAt`, `endsAt`,
 * `createdAt`); the local wall clock the host sent is not echoed — it is the same instant in
 * the event's time zone, and the row does not store the pair.
 */
export const ceremonySchema = z
  .strictObject({
    ceremonyId: z.uuid(),
    eventId: z.uuid(),
    name: z.string().min(1),
    kind: z.string().nullable(),
    startsAt: isoDateTimeSchema,
    endsAt: isoDateTimeSchema.nullable(),
    venue: ceremonyVenueSchema.nullable(),
    dressCode: z.string().nullable(),
    sort: z.number().int(),
    createdAt: isoDateTimeSchema,
  })
  .openapi('Ceremony');

export type Ceremony = z.infer<typeof ceremonySchema>;

/**
 * `POST /events/{eventId}/ceremonies` body (ENDPOINT_CATALOGUE_R1 §5):
 * `{name, kind, startsAt{local,timeZone}, endsAt?, venue?, dressCode?, sort}`.
 *
 * Ordering (`endsAt` after `startsAt`) is checked by the service against the converted
 * instants — and against the stored row on PATCH — so the rule lives once, not in two shapes.
 */
export const createCeremonyRequestSchema = z
  .strictObject({
    name: nameSchema,
    kind: kindSchema.nullable().optional(),
    startsAt: localDateTimeSchema,
    endsAt: localDateTimeSchema.nullable().optional(),
    venue: ceremonyVenueSchema.nullable().optional(),
    dressCode: dressCodeSchema.nullable().optional(),
    sort: sortSchema.optional(),
  })
  .openapi('CreateCeremonyRequest');

export type CreateCeremonyRequest = z.infer<typeof createCeremonyRequestSchema>;

/**
 * `PATCH /events/{eventId}/ceremonies/{ceremonyId}` body: "partial → ceremony". At least one
 * field must be present; `null` clears an optional field (`kind`, `endsAt`, `venue`,
 * `dressCode`). Unknown fields are rejected (API_CONVENTIONS §4).
 */
export const updateCeremonyRequestSchema = z
  .strictObject({
    name: nameSchema.optional(),
    kind: kindSchema.nullable().optional(),
    startsAt: localDateTimeSchema.optional(),
    endsAt: localDateTimeSchema.nullable().optional(),
    venue: ceremonyVenueSchema.nullable().optional(),
    dressCode: dressCodeSchema.nullable().optional(),
    sort: sortSchema.optional(),
  })
  .refine((value) => Object.values(value).some((member) => member !== undefined), {
    message: 'at least one field must be provided',
  })
  .openapi('UpdateCeremonyRequest');

export type UpdateCeremonyRequest = z.infer<typeof updateCeremonyRequestSchema>;
