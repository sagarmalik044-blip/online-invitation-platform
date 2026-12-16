import { isoDateTimeSchema, pageSchema } from './common.ts';
import { localDateTimeSchema } from './local-time.ts';
import { z } from '../openapi.ts';

/**
 * Events module contracts (ENDPOINT_CATALOGUE_R1 §5, lines 94–105; FR-EVT-01..04, 06..07; L-1;
 * OD-01c; DATA_MODEL §5 `events`, `venues`, `event_types`, `event_slug_history`).
 *
 * P6-02 adds the events core: the workspace owner creates, reads, edits and archives events;
 * event types are the seeded `event_types` reference table (`type` on the wire is the event
 * type's `slug`, e.g. `wedding`); the venue is the event's `venues` row; the host link
 * lifetime is computed live from the admin setting (L-1); the calendar is an RFC 5545 file
 * with one VEVENT per function (FR-EVT-06); the slug history keeps old slugs redirecting
 * (BR-71 family).
 *
 * Paths (canonical, catalogue §5):
 *
 *   POST   /events                                 → event (DRAFT)     (Idempotency-Key)
 *   GET    /events                                 → {data[], page}    (filter[status], cursor)
 *   GET    /events/{eventId}                       → event + readiness checklist
 *   PATCH  /events/{eventId}                       → event             (If-Match; lock_version)
 *   POST   /events/{eventId}/archive               → event (ARCHIVED)
 *   GET    /events/{eventId}/link-lifetime         → {linksEndAt}      (computed live, L-1)
 *   GET    /events/{eventId}/calendar.ics          → text/calendar     (FR-EVT-06)
 *
 * Honest scope of `PATCH /events/{eventId}`: the catalogue row names "hosts, venue (placeId,
 * address, mapsUrl **https only**), contacts, privacy (publicLink, passcode), RSVP settings".
 * P6-02's migration 006 grants the tables this slice owns — `events`, `venues`,
 * `event_types`, `event_slug_history` (plus the existing `ceremonies`). The invitation /
 * privacy / RSVP settings live on `invitations`, whose grants arrive with P6-04 (migration
 * 007); hosts and contacts have no table in the schema at all. This contract therefore
 * accepts the fields the slice can store honestly — `type`, `title`, `slug`, `startsAt`,
 * `endsAt`, `childEvent` (+ `parentalConsent`), `venue` — and rejects every unknown field
 * (`strictObject`, API_CONVENTIONS §4). The remaining catalogue groups are added additively
 * (optional fields) by the cards that own their tables.
 *
 * `POST /events` catalogue body also names an optional `templateId?`: the template lives on
 * `invitations.template_id`, which is NOT NULL and not granted until P6-04; the optional field
 * arrived additively with P6-04 (the create transaction inserts the invitation and its empty
 * draft bound to the template's current version).
 */

// --------------------------------------------------------------------------- event status

/**
 * `events.status` — the `EventStatus` enum of `schema.prisma` (parity-locked). Not a new
 * enum: DRAFT → PUBLISHED → ENDED → ARCHIVED, plus SUSPENDED (admin only, through
 * `events.suspend` — never a host action; L-18; FR-EVT-02).
 */
export const eventStatusSchema = z
  .enum(['DRAFT', 'PUBLISHED', 'ENDED', 'ARCHIVED', 'SUSPENDED'])
  .openapi('EventStatus');

export type EventStatus = z.infer<typeof eventStatusSchema>;

// --------------------------------------------------------------------------- slug

/**
 * Slug rules (ADR-002 Amendment 4: `{event-slug}` is decorative; reserved words are
 * blocked). Lowercase ASCII letters, digits and single hyphens; 2–80 characters. The words
 * ADR-002 A4 names (`i`, `e`, `api`, `privacy`, `report`, `assets`, `static`, `_next`) and
 * the platform host labels of that amendment's table (`www`, `admin`, `invite`, `media`,
 * `partners`, plus `health`) are reserved. `_next` is already outside the pattern.
 */
export const EVENT_SLUG_RESERVED: readonly string[] = [
  'i',
  'e',
  'api',
  'privacy',
  'report',
  'assets',
  'static',
  '_next',
  'www',
  'admin',
  'invite',
  'media',
  'partners',
  'health',
];

export const eventSlugSchema = z
  .string()
  .min(2)
  .max(80)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'slug must be lowercase letters, digits and single hyphens (e.g. aarav-weds-meher)',
  )
  .refine((value) => !EVENT_SLUG_RESERVED.includes(value), {
    message: 'slug is a reserved word',
  })
  .openapi('EventSlug');

const eventTitleSchema = z.string().min(1).max(200).regex(/\S/, 'title must not be blank');

const eventTypeSlugSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'type must be an event_types slug');

// --------------------------------------------------------------------------- venue

/**
 * `mapsUrl` is https only (DATA_MODEL §5 `venues`: CHECK `maps_url ~ '^https://'`; the
 * catalogue's PATCH row: `mapsUrl` **https only**). Schema.prisma is parity-locked and
 * migration 001 carries no CHECK for it, so the edge schema is the enforcement point.
 */
export const mapsUrlSchema = z
  .string()
  .max(2048)
  .refine((value) => {
    if (!value.startsWith('https://')) return false;
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' && parsed.hostname.length > 0;
    } catch {
      return false;
    }
  }, 'mapsUrl must be an https:// URL')
  .openapi('MapsUrl');

/** The event's venue as returned (DATA_MODEL §5 `venues`; `placeId` = `google_place_id`). */
export const venueSchema = z
  .strictObject({
    venueId: z.uuid(),
    name: z.string().min(1),
    address: z.string().nullable(),
    city: z.string().nullable(),
    placeId: z.string().nullable(),
    mapsUrl: z.string().nullable(),
  })
  .openapi('Venue');

export type Venue = z.infer<typeof venueSchema>;

/**
 * `PATCH /events/{eventId}` `venue` object: creates the event's venue when none exists
 * (`name` then required — the column is NOT NULL) or updates the existing one. `null`
 * clears (soft-deletes) the venue. `null` on `address`/`city`/`placeId`/`mapsUrl` clears
 * that field; a missing field leaves it unchanged.
 */
export const venueWriteSchema = z
  .strictObject({
    name: z.string().min(1).max(200).regex(/\S/, 'name must not be blank').optional(),
    address: z.string().min(1).max(500).nullable().optional(),
    city: z.string().min(1).max(120).nullable().optional(),
    placeId: z.string().min(1).max(300).nullable().optional(),
    mapsUrl: mapsUrlSchema.nullable().optional(),
  })
  .openapi('VenueWrite');

export type VenueWrite = z.infer<typeof venueWriteSchema>;

// --------------------------------------------------------------------------- event

/**
 * The stored event as the API returns it. Instants are UTC ISO-8601; `timezone` is the
 * event's IANA zone (the one the host sent with `startsAt`); `type` is the `event_types`
 * slug; `childEvent` is `events.features_minor` (ADR-009: the event type's
 * `default_features_minor` pre-sets it — birthday / baby announcement — and the host's
 * `childEvent` tick sets it too); `lockVersion` is the optimistic-concurrency column and
 * the ETag the PATCH takes in `If-Match` (`"<lockVersion>"`).
 */
export const eventSchema = z
  .strictObject({
    eventId: z.uuid(),
    workspaceId: z.uuid(),
    ownerUserId: z.uuid(),
    slug: z.string().min(1),
    title: z.string().min(1),
    type: z.string().min(1),
    childEvent: z.boolean(),
    timezone: z.string().min(1),
    startsAt: isoDateTimeSchema,
    endsAt: isoDateTimeSchema.nullable(),
    status: eventStatusSchema,
    language: z.string().min(1),
    lockVersion: z.number().int().min(0),
    createdAt: isoDateTimeSchema,
    updatedAt: isoDateTimeSchema,
    venue: venueSchema.nullable(),
  })
  .openapi('Event');

export type Event = z.infer<typeof eventSchema>;

/**
 * One readiness item on `GET /events/{eventId}` (the catalogue's "event + readiness
 * checklist"). No baseline document fixes the item list; P6-02 derives it from the data the
 * events module owns at this slice — `venue` (a venue row exists) and `ceremonies` (at least
 * one function) — and later cards extend `items[]` additively.
 */
export const eventReadinessItemSchema = z
  .strictObject({
    key: z.string().min(1),
    done: z.boolean(),
  })
  .openapi('EventReadinessItem');

export type EventReadinessItem = z.infer<typeof eventReadinessItemSchema>;

export const eventReadinessSchema = z
  .strictObject({
    items: z.array(eventReadinessItemSchema),
    ready: z.boolean(),
  })
  .openapi('EventReadiness');

export type EventReadiness = z.infer<typeof eventReadinessSchema>;

/** `GET /events/{eventId}` 200 body: the event plus its readiness checklist. */
export const eventDetailSchema = eventSchema
  .extend({ readiness: eventReadinessSchema })
  .openapi('EventDetail');

export type EventDetail = z.infer<typeof eventDetailSchema>;

// --------------------------------------------------------------------------- create

/**
 * `POST /events` body (ENDPOINT_CATALOGUE_R1 §5 line 94; FR-EVT-01):
 * `{type, title, slug, startsAt{local,timeZone}, templateId?, childEvent, parentalConsent?}` →
 * event (DRAFT). `parentalConsent: true` is required when `childEvent` is true (ADR-009
 * Amendment 2). `type` is an ACTIVE `event_types.slug`; the service resolves it (unknown →
 * 400 `VALIDATION_FAILED`, field `type`). `templateId?` (P6-04, additive): the template the
 * invitation is bound to — the create transaction inserts the `invitations` row and the empty
 * `invitation_drafts` row (`"rev-0"`) bound to the template's current version; an unknown
 * template or one without a current version is 400 `VALIDATION_FAILED`, field `templateId`.
 * Without `templateId` the event has no invitation yet (`GET .../invitation/draft` is 404).
 */
export const createEventRequestSchema = z
  .strictObject({
    type: eventTypeSlugSchema,
    title: eventTitleSchema,
    slug: eventSlugSchema,
    startsAt: localDateTimeSchema,
    templateId: z.uuid().optional(),
    childEvent: z.boolean(),
    parentalConsent: z.literal(true).optional(),
  })
  .refine((value) => !(value.childEvent && value.parentalConsent !== true), {
    message: 'parentalConsent must be true when childEvent is true (ADR-009 Amendment 2)',
    path: ['parentalConsent'],
  })
  .openapi('CreateEventRequest');

export type CreateEventRequest = z.infer<typeof createEventRequestSchema>;

// --------------------------------------------------------------------------- update

/**
 * `PATCH /events/{eventId}` body: partial; `If-Match` is required. At least one field must
 * be present; `null` clears `endsAt` or the venue (`venue: null` soft-deletes the venue
 * row). `endsAt` must be after `startsAt` (checked against the stored instants on PATCH).
 * `slug` changes append the old slug to `event_slug_history` (old slugs keep redirecting —
 * BR-71 family). A slug already used by another event, or retired in the slug history of
 * another event, is `409 DUPLICATE`.
 */
export const updateEventRequestSchema = z
  .strictObject({
    type: eventTypeSlugSchema.optional(),
    title: eventTitleSchema.optional(),
    slug: eventSlugSchema.optional(),
    startsAt: localDateTimeSchema.optional(),
    endsAt: localDateTimeSchema.nullable().optional(),
    childEvent: z.boolean().optional(),
    parentalConsent: z.literal(true).optional(),
    venue: venueWriteSchema.nullable().optional(),
  })
  .refine((value) => Object.values(value).some((member) => member !== undefined), {
    message: 'at least one field must be provided',
  })
  .refine((value) => !(value.childEvent === true && value.parentalConsent !== true), {
    message: 'parentalConsent must be true when childEvent is true (ADR-009 Amendment 2)',
    path: ['parentalConsent'],
  })
  .openapi('UpdateEventRequest');

export type UpdateEventRequest = z.infer<typeof updateEventRequestSchema>;

// --------------------------------------------------------------------------- list

const STATUS_FILTER_PATTERN =
  /^(DRAFT|PUBLISHED|ENDED|ARCHIVED|SUSPENDED)(,(DRAFT|PUBLISHED|ENDED|ARCHIVED|SUSPENDED))*$/;

/**
 * `GET /events` query (ENDPOINT_CATALOGUE_R1 §5 line 95; API_CONVENTIONS §6):
 * `?filter[status]=DRAFT,PUBLISHED&limit=50&cursor=<opaque>`. Undeclared filters or query
 * parameters are rejected 400 `VALIDATION_FAILED` (`strictObject`). `limit` defaults to 50,
 * maximum 200. The cursor encodes `(sortKey, id)` and is opaque to the client.
 */
export const listEventsQuerySchema = z
  .strictObject({
    'filter[status]': z
      .string()
      .regex(STATUS_FILTER_PATTERN, 'filter[status] must be comma-separated EventStatus values')
      .optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    cursor: z.string().min(1).max(512).optional(),
  })
  .openapi('ListEventsQuery');

export type ListEventsQuery = z.infer<typeof listEventsQuerySchema>;

/** `GET /events` 200 body: `{data[], page{nextCursor, hasMore}}` (API_CONVENTIONS §4). */
export const eventListResponseSchema = z
  .strictObject({
    data: z.array(eventSchema),
    page: pageSchema,
  })
  .openapi('EventListResponse');

export type EventListResponse = z.infer<typeof eventListResponseSchema>;

// --------------------------------------------------------------------------- link lifetime

/**
 * `GET /events/{eventId}/link-lifetime` → `{linksEndAt}` (ENDPOINT_CATALOGUE_R1 §5 line
 * 105; L-1; BR-72; ADR-018). Computed at request time: the end of the local event day (the
 * day the last ceremony ends, in the event's timezone) plus N hours, where N is the event's
 * admin-only override else the live admin setting `events.link_lifetime_hours_after_event_day`
 * (default 24). Nothing is stored, so a setting change applies at once to existing events.
 */
export const linkLifetimeResponseSchema = z
  .strictObject({
    linksEndAt: isoDateTimeSchema,
  })
  .openapi('LinkLifetime');

export type LinkLifetime = z.infer<typeof linkLifetimeResponseSchema>;
