import { isoDateTimeSchema, pageSchema } from './common.ts';
import { E164_PHONE_PATTERN } from './users.ts';
import { z } from '../openapi.ts';

/**
 * Guests module contracts (ENDPOINT_CATALOGUE_R1 §7, lines 125–131; FR-GST-01, 06, 07, 08, 09;
 * L-2; DATA_MODEL §6 `guests`, `guest_groups`, `guest_ceremony_access`; PHASE6-PLAN §P6-05).
 *
 * The manual slice of PRD §5.5 — seven canonical operations:
 *
 *   GET    /events/{eventId}/guests                              → {data[], page}   (no token fields)
 *   POST   /events/{eventId}/guests               (K)            → guest            (ETag)
 *   PATCH  /events/{eventId}/guests/{guestId}     (If-Match)     → guest            (ETag)
 *   DELETE /events/{eventId}/guests/{guestId}                    → 204              (soft delete)
 *   POST   /events/{eventId}/guests:bulk-delete   (K)            → {deleted}
 *   PUT    /events/{eventId}/guests/{guestId}/ceremonies         → ticks            (L-2)
 *   POST   /events/{eventId}/guests:set-ceremonies (K)           → {updated}        (bulk ticks)
 *
 * Field mapping to the `guests` table (schema.prisma, parity-locked):
 *   name → display_name (whitespace-collapsed); first_name = first word, last_name = the rest,
 *          both derived from `name` on every write (the table requires first_name and
 *          display_name NOT NULL while the catalogue body carries one `name`);
 *   phone → phone_e164 (always E.164; FR-GST-06; the raw input is normalised by
 *          libphonenumber-js with default region IN — never by a model, ADR-011 §2);
 *   email → email (citext); group → group_id (the `guest_groups` row of (event_id, name),
 *          found or created on write); notes → notes; ceremonyIds → guest_ceremony_access.
 *
 * What the contract deliberately does NOT carry:
 * - any token / link field: the guest list "never exposes token fields" (catalogue §7; §16
 *   "Host endpoints return link URLs only from the dedicated `/link` endpoint"). The guest
 *   representation has no tokenHash, tokenCiphertext or link URL; the link module (P6-06) is
 *   the only place a link URL is returned.
 * - `salutation`, `locale`, `tags`, `source` on the wire as input: the catalogue body is
 *   `{name, phone?, email?, group?, ceremonyIds?[], notes?}`. `source` is returned (MANUAL for
 *   everything this slice creates) and `locale`/`salutation`/`tags` take the table defaults.
 * - total count / offset paging: every list is cursor-paginated (API_CONVENTIONS §6).
 */

// --------------------------------------------------------------------------- enums

/** `guests.status` — the `GuestStatus` enum of schema.prisma (ACTIVE | REMOVED; L-11: no opt-out state). */
export const guestStatusSchema = z.enum(['ACTIVE', 'REMOVED']).openapi('GuestStatus');

export type GuestStatus = z.infer<typeof guestStatusSchema>;

/** `guests.source` — the `GuestSource` enum of schema.prisma. This slice creates MANUAL only. */
export const guestSourceSchema = z
  .enum(['MANUAL', 'CSV', 'XLSX', 'AI_IMPORT', 'OPEN_RSVP'])
  .openapi('GuestSource');

export type GuestSource = z.infer<typeof guestSourceSchema>;

// --------------------------------------------------------------------------- primitives

const guestNameSchema = z.string().min(1).max(200).regex(/\S/, 'name must not be blank');

const groupNameSchema = z.string().min(1).max(80).regex(/\S/, 'group must not be blank');

/**
 * The phone the host types: any national or international format up to 64 characters
 * (`"98765 43210"`, `"+91-9876543210"`, `"09876543210"` — FR-GST-06). The service normalises
 * it to E.164 with `libphonenumber-js` (default region IN) and rejects what does not parse
 * or is not a valid number with `400 VALIDATION_FAILED`, field `phone`.
 */
const guestPhoneInputSchema = z.string().min(1).max(64);

const guestEmailSchema = z.email().max(320);

const guestNotesSchema = z.string().max(2000);

const ceremonyIdListSchema = z.array(z.uuid()).max(200);

const guestIdsSchema = z.array(z.uuid()).min(1).max(1000);

// --------------------------------------------------------------------------- guest

/** The guest's group: the `guest_groups` row of the event (UNIQUE(event_id, name)). */
export const guestGroupSchema = z
  .strictObject({
    groupId: z.uuid(),
    name: z.string().min(1),
  })
  .openapi('GuestGroup');

export type GuestGroup = z.infer<typeof guestGroupSchema>;

/**
 * The stored guest as the API returns it (catalogue §7 "→ guest"). `phone` is E.164 or null;
 * `ceremonyIds` is the sorted list of ticked ceremonies (guest_ceremony_access, L-2). No
 * token or link field exists on this shape — the P6-06 link endpoints own those.
 */
export const guestSchema = z
  .strictObject({
    guestId: z.uuid(),
    eventId: z.uuid(),
    name: z.string().min(1),
    phone: z.string().regex(E164_PHONE_PATTERN).nullable(),
    email: z.email().nullable(),
    group: guestGroupSchema.nullable(),
    status: guestStatusSchema,
    source: guestSourceSchema,
    notes: z.string().nullable(),
    ceremonyIds: z.array(z.uuid()),
    createdAt: isoDateTimeSchema,
    updatedAt: isoDateTimeSchema,
  })
  .openapi('Guest');

export type Guest = z.infer<typeof guestSchema>;

// --------------------------------------------------------------------------- create

/**
 * `POST /events/{eventId}/guests` body (catalogue §7 line 126):
 * `{name, phone?, email?, group?, ceremonyIds?[], notes?}` → guest.
 *
 * `phone` is normalised to E.164; a phone that is already used by a non-deleted guest of the
 * same event is `409 DUPLICATE` carrying `details.existingGuestId` (and `details.field`),
 * and so is a guest with the same normalised `name` in the same group (FR-GST-07). `group`
 * is the group name: the `guest_groups` row is found or created on write. `ceremonyIds` must
 * name functions (ceremonies) of the same event.
 */
export const createGuestRequestSchema = z
  .strictObject({
    name: guestNameSchema,
    phone: guestPhoneInputSchema.nullable().optional(),
    email: guestEmailSchema.nullable().optional(),
    group: groupNameSchema.nullable().optional(),
    ceremonyIds: ceremonyIdListSchema.optional(),
    notes: guestNotesSchema.nullable().optional(),
  })
  .openapi('CreateGuestRequest');

export type CreateGuestRequest = z.infer<typeof createGuestRequestSchema>;

// --------------------------------------------------------------------------- update

/**
 * `PATCH /events/{eventId}/guests/{guestId}` body (catalogue §7 line 127): partial → guest.
 * At least one field must be present; `null` clears `phone`, `email`, `group` or `notes`.
 * `name` cannot be cleared. `ceremonyIds` is NOT here — the ticks have their own endpoints
 * (`PUT …/ceremonies`, `POST …/guests:set-ceremonies`). Unknown fields are rejected
 * (API_CONVENTIONS §4); `If-Match` is required.
 */
export const updateGuestRequestSchema = z
  .strictObject({
    name: guestNameSchema.optional(),
    phone: guestPhoneInputSchema.nullable().optional(),
    email: guestEmailSchema.nullable().optional(),
    group: groupNameSchema.nullable().optional(),
    notes: guestNotesSchema.nullable().optional(),
  })
  .refine((value) => Object.values(value).some((member) => member !== undefined), {
    message: 'at least one field must be provided',
  })
  .openapi('UpdateGuestRequest');

export type UpdateGuestRequest = z.infer<typeof updateGuestRequestSchema>;

// --------------------------------------------------------------------------- list

const GUEST_STATUS_FILTER_PATTERN = /^(ACTIVE|REMOVED)(,(ACTIVE|REMOVED))*$/;

/**
 * `GET /events/{eventId}/guests` query (catalogue §7 line 125; API_CONVENTIONS §6):
 * `?q&filter[status,group,ceremony]&sort&cursor&limit=50`.
 *
 * - `q` — substring of the display name, phone (digits as typed/substring) or email;
 * - `filter[status]` — comma-separated `GuestStatus` values;
 * - `filter[group]` — comma-separated group names (exact, case-insensitive);
 * - `filter[ceremony]` — comma-separated ceremony uuids: guests ticked for ANY of them;
 * - `sort` — one of `name`, `-name`, `createdAt`, `-createdAt` (default `name`);
 * - `cursor` — opaque keyset cursor from the previous page (`limit` 1–200, default 50).
 * Undeclared query parameters or filters are rejected 400 `VALIDATION_FAILED` (`strictObject`).
 */
export const listGuestsQuerySchema = z
  .strictObject({
    q: z.string().min(1).max(120).optional(),
    'filter[status]': z
      .string()
      .regex(
        GUEST_STATUS_FILTER_PATTERN,
        'filter[status] must be comma-separated GuestStatus values',
      )
      .optional(),
    'filter[group]': z.string().min(1).max(400).optional(),
    'filter[ceremony]': z.string().min(1).max(4000).optional(),
    sort: z.enum(['name', '-name', 'createdAt', '-createdAt']).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    cursor: z.string().min(1).max(512).optional(),
  })
  .openapi('ListGuestsQuery');

export type ListGuestsQuery = z.infer<typeof listGuestsQuerySchema>;

/** `GET /events/{eventId}/guests` 200 body: `{data[], page{nextCursor, hasMore}}` (API_CONVENTIONS §4). */
export const guestListResponseSchema = z
  .strictObject({
    data: z.array(guestSchema),
    page: pageSchema,
  })
  .openapi('GuestListResponse');

export type GuestListResponse = z.infer<typeof guestListResponseSchema>;

// --------------------------------------------------------------------------- ceremony ticks

/** `PUT /events/{eventId}/guests/{guestId}/ceremonies` body: the complete tick set (L-2). */
export const setGuestCeremoniesRequestSchema = z
  .strictObject({
    ceremonyIds: ceremonyIdListSchema,
  })
  .openapi('SetGuestCeremoniesRequest');

export type SetGuestCeremoniesRequest = z.infer<typeof setGuestCeremoniesRequestSchema>;

/** The guest's function ticks as returned: `{guestId, ceremonyIds}` (sorted). */
export const guestCeremonyTicksSchema = z
  .strictObject({
    guestId: z.uuid(),
    ceremonyIds: z.array(z.uuid()),
  })
  .openapi('GuestCeremonyTicks');

export type GuestCeremonyTicks = z.infer<typeof guestCeremonyTicksSchema>;

/** `POST /events/{eventId}/guests:set-ceremonies` body (catalogue §7 line 131): bulk ticks. */
export const setGuestsCeremoniesRequestSchema = z
  .strictObject({
    guestIds: guestIdsSchema,
    add: ceremonyIdListSchema,
    remove: ceremonyIdListSchema,
  })
  .refine((value) => {
    const add = new Set(value.add);
    return value.remove.every((id) => !add.has(id));
  }, 'a ceremony id cannot be in both add and remove')
  .openapi('SetGuestsCeremoniesRequest');

export type SetGuestsCeremoniesRequest = z.infer<typeof setGuestsCeremoniesRequestSchema>;

/** `POST /events/{eventId}/guests:set-ceremonies` 200 body: `{updated}` guests whose ticks changed. */
export const setGuestsCeremoniesResponseSchema = z
  .strictObject({
    updated: z.number().int().min(0),
  })
  .openapi('SetGuestsCeremoniesResponse');

export type SetGuestsCeremoniesResponse = z.infer<typeof setGuestsCeremoniesResponseSchema>;

// --------------------------------------------------------------------------- bulk delete

/** `POST /events/{eventId}/guests:bulk-delete` body (catalogue §7 line 129): `{guestIds[]}`. */
export const bulkDeleteGuestsRequestSchema = z
  .strictObject({
    guestIds: guestIdsSchema,
  })
  .openapi('BulkDeleteGuestsRequest');

export type BulkDeleteGuestsRequest = z.infer<typeof bulkDeleteGuestsRequestSchema>;

/** `POST /events/{eventId}/guests:bulk-delete` 200 body: `{deleted}` guests soft-deleted now. */
export const bulkDeleteGuestsResponseSchema = z
  .strictObject({
    deleted: z.number().int().min(0),
  })
  .openapi('BulkDeleteGuestsResponse');

export type BulkDeleteGuestsResponse = z.infer<typeof bulkDeleteGuestsResponseSchema>;
