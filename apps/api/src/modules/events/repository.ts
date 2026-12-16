import {
  eventSchema,
  localDateTimeToUtc,
  type CreateEventRequest,
  type Event,
  type EventDetail,
  type EventListResponse,
  type EventStatus,
  type LinkLifetime,
  type ListEventsQuery,
  type LocalDateTime,
  type UpdateEventRequest,
  type Venue,
} from '@inv/contracts';
import {
  AppError,
  actorIdOf,
  appendOutbox,
  assertTransition,
  createIdGenerator,
  defineMachine,
  idOf,
  idempotencyScope,
  withIdempotency,
  withTenantTx,
  type Actor,
  type Clock,
  type IdGenerator,
  type ResourceRef,
  type SqlPool,
  type SqlQueryable,
  type TenantId,
} from '@inv/core';
import { asDependencyError } from '../../runtime/db-errors.ts';

/**
 * The events core repository (P6-02; ENDPOINT_CATALOGUE_R1 §5 lines 94–105; FR-EVT-01..04,
 * 06..07; L-1; OD-01c; DATA_MODEL §5 `events`, `venues`, `event_types`,
 * `event_slug_history`).
 *
 * Every query runs as `app_api` inside a transaction whose `app.tenant_id` / `app.actor_id`
 * / `app.actor_type` are set transaction-locally (kernel `withTenantTx`) — the
 * `tenant_isolation` policies of migrations 001/005/006 are the second line behind the
 * policy engine, so a missing tenant filter returns 0 rows, never another tenant's rows.
 *
 * What `app_api` holds after migration 006 (least privilege):
 *   events SELECT (005) + INSERT, UPDATE · venues SELECT (005) + INSERT, UPDATE ·
 *   event_types SELECT · event_slug_history SELECT, INSERT · ceremonies SELECT/INSERT/UPDATE ·
 *   guest_ceremony_access SELECT/DELETE. No DELETE on anything here: an event's or venue's
 *   removal is a soft delete (`deleted_at`, DATA_MODEL §1), and a slug-history row is never
 *   updated or deleted (`app_api` holds no UPDATE/DELETE on it).
 *
 * **Optimistic concurrency.** `events.lock_version` is the version column the schema already
 * has (DATA_MODEL §0: "Optimistic concurrency … `lock_version`"). The ETag is
 * `"<lock_version>"`; `PATCH` requires `If-Match` (API_CONVENTIONS §3). The update locks the
 * row with `SELECT … FOR UPDATE` before comparing, then bumps `lock_version` — two concurrent
 * writers with the same `If-Match` serialise on the row lock, so the second re-reads the
 * committed row and gets `412 VERSION_MISMATCH` with the winner's version (the P517-01
 * pattern). No lost update.
 *
 * **Idempotent create.** `POST /events` is marked `K` in the catalogue: `createEvent` runs
 * through the kernel idempotency store, so the event row, the `event.created` outbox row and
 * the stored response commit in one transaction; a replay returns the stored response with
 * `Idempotent-Replayed: true`.
 *
 * **Outbox** (MODULE_SPECS §9): `event.created` on create, `event.updated` on PATCH,
 * `event.archived` on archive — appended in the same transaction as the state change. None
 * of the three has a declared route in `apps/worker/config/worker.json` today, so the relay
 * records the honest unrouted failure (`attempts`, `last_error`, `outbox_unrouted_total`)
 * and never drops the row — the P5-17 behaviour, kept. `event.ended` (the end-scheduler's
 * event, in `apps/worker/src/jobs/events/end-scheduler.ts`) IS routed.
 *
 * **Link lifetime (L-1).** `getLinkLifetime` reads `events.link_lifetime_override_hours`
 * (admin-only; NULL in R1) else the live setting `events.link_lifetime_hours_after_event_day`
 * in the same transaction — nothing is cached or copied — and computes the end of the local
 * event day in the event's timezone plus N hours in SQL. The anchor is the last ceremony's
 * end (L-1 "the day the last ceremony ends"), else `retention_anchor_at`, `ends_at`,
 * `starts_at` — the same COALESCE the SQL draft's `resolve_guest_link()` uses, with the
 * ceremony max computed live because the P5-17 ceremonies module does not write
 * `retention_anchor_at`.
 *
 * **Slug history (BR-71 family).** A slug change inserts the previous slug into
 * `event_slug_history` in the same transaction. A slug that is another event's current slug
 * or any event's retired slug is `409 DUPLICATE` — a retired slug stays reserved so the
 * old URL keeps redirecting.
 */

/**
 * The event lifecycle machine (FR-EVT-02: DRAFT → PUBLISHED → ENDED → ARCHIVED; SUSPENDED
 * is set only by an admin action through `events.suspend`, L-18). P6-02 uses it for
 * `archive` (DRAFT, PUBLISHED and ENDED may archive; an already-ARCHIVED event answers
 * idempotently; a SUSPENDED event is `409 STATE_TRANSITION_INVALID` — only the admin path
 * may change it). Publish (DRAFT → PUBLISHED) is P6-04; the end-scheduler realises
 * PUBLISHED → ENDED; SUSPENDED / reinstate are the staff path (P6-25/P6-27).
 */
export const EVENT_LIFECYCLE_MACHINE = defineMachine<
  'DRAFT' | 'PUBLISHED' | 'ENDED' | 'ARCHIVED' | 'SUSPENDED'
>(
  'event_lifecycle',
  {
    DRAFT: ['PUBLISHED', 'ARCHIVED', 'SUSPENDED'],
    PUBLISHED: ['ENDED', 'ARCHIVED', 'SUSPENDED'],
    ENDED: ['ARCHIVED', 'SUSPENDED'],
    ARCHIVED: [],
    SUSPENDED: [],
  },
  'DRAFT',
);

export interface CreateEventInput {
  readonly body: CreateEventRequest;
  readonly actor: Actor;
  readonly requestId: string;
  readonly idempotencyKey: string;
}

export interface CreateEventResult {
  readonly event: Event;
  readonly etag: string;
  readonly replayed: boolean;
}

export interface ListEventsInput {
  readonly actor: Actor;
  readonly query: ListEventsQuery;
}

export interface UpdateEventInput {
  readonly eventId: string;
  readonly body: UpdateEventRequest;
  readonly actor: Actor;
  readonly requestId: string;
  readonly ifMatch: string;
}

export interface UpdateEventResult {
  readonly event: Event;
  readonly etag: string;
}

export interface ArchiveEventInput {
  readonly eventId: string;
  readonly actor: Actor;
  readonly requestId: string;
}

export interface ArchiveEventResult {
  readonly event: Event;
  readonly etag: string;
}

export interface GetEventResult {
  readonly event: EventDetail;
  readonly etag: string;
}

export interface CalendarCeremonyRow {
  readonly id: string;
  readonly name: string;
  readonly startsAt: Date;
  readonly endsAt: Date | null;
  readonly venueName: string | null;
  readonly venueAddress: string | null;
  readonly venueCity: string | null;
}

export interface EventCalendarData {
  readonly eventId: string;
  readonly title: string;
  readonly timezone: string;
  readonly startsAt: Date;
  readonly endsAt: Date | null;
  readonly venue: Venue | null;
  readonly ceremonies: readonly CalendarCeremonyRow[];
}

export interface EventRepository {
  /**
   * Ownership lookup for `POST /events` and `GET /events`: the caller's personal workspace
   * (PERSONAL, owned by the actor) — the resource the policy decides `event:create` /
   * `event:read` on. When the actor owns no personal workspace, any workspace they hold a
   * role in is returned so the policy answers 403 (a denied role) instead of 404; `null`
   * when the actor holds no workspace at all.
   */
  loadCreateWorkspaceResource(actor: Actor): Promise<ResourceRef | null>;
  /** Ownership lookup for a single event: the event row as a `ResourceRef`, or null. */
  loadEventResource(eventId: string, actor: Actor): Promise<ResourceRef | null>;
  createEvent(input: CreateEventInput): Promise<CreateEventResult>;
  listEvents(input: ListEventsInput): Promise<EventListResponse>;
  getEventDetail(input: { eventId: string; actor: Actor }): Promise<GetEventResult | null>;
  updateEvent(input: UpdateEventInput): Promise<UpdateEventResult>;
  archiveEvent(input: ArchiveEventInput): Promise<ArchiveEventResult>;
  getLinkLifetime(input: { eventId: string; actor: Actor }): Promise<LinkLifetime | null>;
  getCalendar(input: { eventId: string; actor: Actor }): Promise<EventCalendarData | null>;
}

interface EventRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly workspace_id: string;
  readonly owner_user_id: string;
  readonly slug: string;
  readonly title: string;
  readonly event_type_slug: string;
  readonly features_minor: boolean;
  readonly timezone: string;
  readonly starts_at: Date;
  readonly ends_at: Date | null;
  readonly retention_anchor_at: Date | null;
  readonly link_lifetime_override_hours: number | null;
  readonly status: string;
  readonly language: string;
  readonly lock_version: number;
  readonly created_at: Date;
  readonly updated_at: Date;
  readonly venue_id: string | null;
  readonly venue_name: string | null;
  readonly venue_address: string | null;
  readonly venue_city: string | null;
  readonly venue_place_id: string | null;
  readonly venue_maps_url: string | null;
}

interface EventRefRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly workspace_id: string;
  readonly owner_user_id: string;
}

interface LockedEventRow {
  readonly id: string;
  readonly status: string;
  readonly lock_version: number;
  readonly slug: string;
  readonly title: string;
  readonly event_type_id: string;
  readonly features_minor: boolean;
  readonly timezone: string;
  readonly starts_at: Date;
  readonly ends_at: Date | null;
  readonly language: string;
}

interface VenueRow {
  readonly id: string;
  readonly name: string;
  readonly address: string | null;
  readonly city: string | null;
  readonly google_place_id: string | null;
  readonly maps_url: string | null;
}

interface EventTypeRow {
  readonly id: string;
  readonly default_features_minor: boolean;
}

const EVENT_SELECT = `
  SELECT e.id, e.tenant_id, e.workspace_id, e.owner_user_id, e.slug, e.title,
         et.slug AS event_type_slug, e.features_minor, e.timezone, e.starts_at, e.ends_at,
         e.retention_anchor_at, e.link_lifetime_override_hours, e.status, e.language,
         e.lock_version, e.created_at, e.updated_at,
         v.id AS venue_id, v.name AS venue_name, v.address AS venue_address,
         v.city AS venue_city, v.google_place_id AS venue_place_id,
         v.maps_url AS venue_maps_url
    FROM events e
    JOIN event_types et ON et.id = e.event_type_id
    LEFT JOIN LATERAL (
      SELECT id, name, address, city, google_place_id, maps_url
        FROM venues
       WHERE tenant_id = e.tenant_id AND event_id = e.id AND deleted_at IS NULL
       ORDER BY created_at ASC, id ASC
       LIMIT 1
    ) v ON true`;

const LOCKED_EVENT_COLUMNS = `id, status, lock_version, slug, title, event_type_id,
  features_minor, timezone, starts_at, ends_at, language`;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DEFAULT_LINK_LIFETIME_HOURS = 24;
const LINK_LIFETIME_SETTING_KEY = 'events.link_lifetime_hours_after_event_day';

/** `"<lock_version>"` — the strong ETag of an event (API_CONVENTIONS §3). */
export function eventEtag(lockVersion: number): string {
  return `"${lockVersion}"`;
}

/** Compare `If-Match` (API_CONVENTIONS §3: `"<version>"`) with the current ETag. */
function ifMatchMatches(ifMatch: string, currentEtag: string): boolean {
  const trimmed = ifMatch.trim();
  if (trimmed.startsWith('W/')) return false; // weak validators never satisfy If-Match
  const unquoted =
    trimmed.startsWith('"') && trimmed.endsWith('"') ? trimmed.slice(1, -1) : trimmed;
  const current =
    currentEtag.startsWith('"') && currentEtag.endsWith('"')
      ? currentEtag.slice(1, -1)
      : currentEtag;
  return unquoted === current;
}

function toVenue(row: EventRow): Venue | null {
  if (row.venue_id === null) return null;
  return {
    venueId: row.venue_id,
    name: row.venue_name ?? '',
    address: row.venue_address,
    city: row.venue_city,
    placeId: row.venue_place_id,
    mapsUrl: row.venue_maps_url,
  };
}

function toEvent(row: EventRow): Event {
  return {
    eventId: row.id,
    workspaceId: row.workspace_id,
    ownerUserId: row.owner_user_id,
    slug: row.slug,
    title: row.title,
    type: row.event_type_slug,
    childEvent: row.features_minor,
    timezone: row.timezone,
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at === null ? null : row.ends_at.toISOString(),
    status: row.status as EventStatus,
    language: row.language,
    lockVersion: row.lock_version,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    venue: toVenue(row),
  };
}

function toResourceRef(row: EventRefRow): ResourceRef {
  return {
    type: 'event',
    id: row.id,
    tenantId: idOf<'TenantId'>(row.tenant_id),
    workspaceId: idOf<'WorkspaceId'>(row.workspace_id),
    eventId: idOf<'EventId'>(row.id),
    ownerId: row.owner_user_id,
  };
}

function actorTenant(actor: Actor): TenantId | null {
  return actor.type === 'user' ? actor.tenantId : null;
}

/** The kernel's transaction-local context for a transaction opened elsewhere (idempotency). */
async function applyTenantContext(tx: SqlQueryable, actor: Actor): Promise<void> {
  await tx.query(
    `SELECT set_config('app.tenant_id', $1, true),
            set_config('app.actor_id', $2, true),
            set_config('app.actor_type', $3, true)`,
    [actorTenant(actor) ?? '', actorIdOf(actor), actor.type],
  );
}

function validationField(path: string, issue: string): AppError {
  return new AppError('VALIDATION_FAILED', {
    details: { fields: [{ path, issue, code: 'custom' }] },
  });
}

function toUtc(value: LocalDateTime, field: string): Date {
  const instant = localDateTimeToUtc(value);
  if (instant === null) {
    throw validationField(field, 'local is not a valid local date-time in timeZone');
  }
  return instant;
}

function assertEndsAfter(startsAt: Date, endsAt: Date | null): void {
  if (endsAt !== null && endsAt.getTime() <= startsAt.getTime()) {
    throw validationField('endsAt', 'endsAt must be after startsAt');
  }
}

/** Dependency failures become 503 (API_CONVENTIONS §5); unique/FK races become their answer. */
function classify(error: unknown): unknown {
  if (error instanceof AppError) return error;
  const dependency = asDependencyError(error);
  if (dependency !== undefined) return dependency;
  if (typeof error === 'object' && error !== null) {
    const code = (error as { code?: unknown }).code;
    const constraint = (error as { constraint?: unknown }).constraint;
    if (
      code === '23505' &&
      (constraint === 'events_tenant_id_slug_key' ||
        constraint === 'event_slug_history_tenant_id_slug_key')
    ) {
      return new AppError('DUPLICATE', { details: { field: 'slug' } });
    }
    if (code === '23503' && constraint === 'events_event_type_id_fkey') {
      return validationField('type', 'unknown event type');
    }
    if (code === '23503' && constraint === 'events_tenant_id_workspace_id_fkey') {
      throw new AppError('NOT_FOUND');
    }
  }
  return error;
}

interface EventCursor {
  readonly createdAt: Date;
  readonly id: string;
}

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ c: createdAt.toISOString(), i: id }), 'utf8').toString(
    'base64url',
  );
}

function decodeCursor(raw: string): EventCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    throw validationField('cursor', 'cursor is not valid');
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw validationField('cursor', 'cursor is not valid');
  }
  const candidate = parsed as { c?: unknown; i?: unknown };
  if (
    typeof candidate.c !== 'string' ||
    typeof candidate.i !== 'string' ||
    !UUID_RE.test(candidate.i) ||
    Number.isNaN(Date.parse(candidate.c))
  ) {
    throw validationField('cursor', 'cursor is not valid');
  }
  return { createdAt: new Date(candidate.c), id: candidate.i };
}

export interface EventRepositoryOptions {
  readonly clock: Clock;
  readonly ids?: IdGenerator;
  /**
   * P6-04: the customization module's invitation binder. `POST /v1/events` with the additive
   * optional `templateId?` calls it inside the create transaction so the event row, the
   * `invitations` row, its empty `invitation_drafts` row (`"rev-0"`) and the `event.created`
   * outbox row commit together (MODULE_SPECS §10; ADR-004 §3 — the events module calls the
   * owner's service instead of writing the customization tables itself). `null`/omitted: a
   * request that names `templateId` fails closed with `INTERNAL` (the binder is wired in
   * `serve.ts` and in the integration tests).
   */
  readonly bindInvitation?: EventInvitationBinder;
}

/** The customization module's service the events module calls on `POST /v1/events` (P6-04). */
export interface EventInvitationBinder {
  (
    tx: SqlQueryable,
    input: {
      readonly tenantId: TenantId;
      readonly workspaceId: string;
      readonly eventId: string;
      readonly templateId: string;
      readonly actor: Actor;
      readonly now: Date;
    },
  ): Promise<void>;
}

/**
 * The event row fields the customization module's publish path needs (P6-04), read through
 * the events module (ADR-004 §3: no cross-module join). `null` when the event does not exist
 * in the tenant.
 */
export async function readEventPublishState(
  tx: SqlQueryable,
  input: { readonly tenantId: TenantId; readonly eventId: string },
): Promise<{ readonly workspaceId: string; readonly status: string } | null> {
  const result = await tx.query<{ workspace_id: string; status: string }>(
    `SELECT workspace_id, status
       FROM events
      WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
    [input.eventId, input.tenantId],
  );
  const row = result.rows[0];
  return row === undefined ? null : { workspaceId: row.workspace_id, status: row.status };
}

/**
 * DRAFT → PUBLISHED when the invitation's first version is published (P6-02's
 * `EVENT_LIFECYCLE_MACHINE`: "Publish (DRAFT → PUBLISHED) is P6-04"); a republish on an
 * already-PUBLISHED event keeps the status. Called inside the customization module's publish
 * transaction — the events module's own write (ADR-004 §3). An ENDED, ARCHIVED or SUSPENDED
 * event cannot publish: `assertTransition` raises `409 STATE_TRANSITION_INVALID`. The row is
 * locked `FOR UPDATE` so a concurrent archive / end-scheduler tick serialises with publish.
 */
export async function transitionEventToPublishedInTx(
  tx: SqlQueryable,
  input: { readonly tenantId: TenantId; readonly eventId: string; readonly now: Date },
): Promise<void> {
  const locked = await tx.query<{ status: string; lock_version: number }>(
    `SELECT status, lock_version
       FROM events
      WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
        FOR UPDATE`,
    [input.eventId, input.tenantId],
  );
  const row = locked.rows[0];
  if (row === undefined) {
    throw new AppError('NOT_FOUND');
  }
  if (row.status === 'PUBLISHED') return;
  assertTransition(EVENT_LIFECYCLE_MACHINE, row.status, 'PUBLISHED');
  const updated = await tx.query<{ id: string }>(
    `UPDATE events
        SET status = 'PUBLISHED', lock_version = lock_version + 1, updated_at = $3
      WHERE tenant_id = $1 AND id = $2 AND status = $4 AND lock_version = $5
      RETURNING id`,
    [input.tenantId, input.eventId, input.now, row.status, row.lock_version],
  );
  if (updated.rows.length === 0) {
    throw new AppError('INTERNAL', { message: 'event publish transition lost its row lock' });
  }
}

export function createEventRepository(
  db: SqlPool,
  options: EventRepositoryOptions,
): EventRepository {
  const clock = options.clock;
  const ids = options.ids ?? createIdGenerator(clock);
  const kernelDeps = { clock, ids };
  const bindInvitation = options.bindInvitation;

  async function loadEventRow(
    executor: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
  ): Promise<EventRow | undefined> {
    const result = await executor.query<EventRow>(
      `${EVENT_SELECT}
        WHERE e.id = $1 AND e.tenant_id = $2 AND e.deleted_at IS NULL`,
      [eventId, tenantId],
    );
    return result.rows[0];
  }

  /** The caller's personal workspace (PERSONAL, owned by the actor). */
  async function loadOwnedWorkspace(
    executor: SqlQueryable,
    tenantId: TenantId,
    actor: Actor,
  ): Promise<string | undefined> {
    if (actor.type !== 'user') return undefined;
    const result = await executor.query<{ id: string }>(
      `SELECT id
         FROM workspaces
        WHERE tenant_id = $1
          AND owner_user_id = $2
          AND kind = 'PERSONAL'
          AND deleted_at IS NULL
        ORDER BY created_at ASC, id ASC
        LIMIT 1`,
      [tenantId, actor.userId],
    );
    return result.rows[0]?.id;
  }

  async function resolveEventType(
    executor: SqlQueryable,
    slug: string,
  ): Promise<EventTypeRow | undefined> {
    const result = await executor.query<EventTypeRow>(
      `SELECT id, default_features_minor
         FROM event_types
        WHERE slug = $1 AND status = 'ACTIVE'`,
      [slug],
    );
    return result.rows[0];
  }

  async function loadCurrentVenue(
    executor: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
  ): Promise<VenueRow | undefined> {
    const result = await executor.query<VenueRow>(
      `SELECT id, name, address, city, google_place_id, maps_url
         FROM venues
        WHERE tenant_id = $1 AND event_id = $2 AND deleted_at IS NULL
        ORDER BY created_at ASC, id ASC
        LIMIT 1`,
      [tenantId, eventId],
    );
    return result.rows[0];
  }

  async function insertEvent(
    tx: SqlQueryable,
    input: CreateEventInput,
    tenantId: TenantId,
  ): Promise<Event> {
    const workspaceId = await loadOwnedWorkspace(tx, tenantId, input.actor);
    if (workspaceId === undefined) {
      throw new AppError('NOT_FOUND');
    }

    const eventType = await resolveEventType(tx, input.body.type);
    if (eventType === undefined) {
      throw validationField('type', 'unknown event type');
    }

    const startsAt = toUtc(input.body.startsAt, 'startsAt');
    const featuresMinor = input.body.childEvent || eventType.default_features_minor;
    const eventId = ids.uuidv7();
    const now = clock.now();

    await tx.query(
      `INSERT INTO events
         (id, tenant_id, workspace_id, owner_user_id, slug, title, event_type_id,
          features_minor, timezone, starts_at, ends_at, retention_anchor_at,
          link_lifetime_override_hours, status, language, lock_version, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NULL, NULL, NULL, 'DRAFT', 'en', 0, $11, $11)`,
      [
        eventId,
        tenantId,
        workspaceId,
        input.actor.type === 'user' ? input.actor.userId : null,
        input.body.slug,
        input.body.title,
        eventType.id,
        featuresMinor,
        input.body.startsAt.timeZone,
        startsAt,
        now,
      ],
    );

    const row = await loadEventRow(tx, tenantId, eventId);
    if (row === undefined) {
      throw new AppError('INTERNAL', { message: 'event insert returned no row' });
    }

    // P6-04: `templateId?` binds the invitation (and its empty draft, `"rev-0"`) in the same
    // transaction — the customization module's service is called, never its tables written.
    if (input.body.templateId !== undefined) {
      if (bindInvitation === undefined) {
        throw new AppError('INTERNAL', {
          message: 'templateId was supplied but no invitation binder is configured',
        });
      }
      await bindInvitation(tx, {
        tenantId,
        workspaceId,
        eventId,
        templateId: input.body.templateId,
        actor: input.actor,
        now,
      });
    }

    // Same transaction as the state change: the outbox row cannot exist without the event.
    await appendOutbox(tx, kernelDeps, {
      tenantId,
      aggregateType: 'event',
      aggregateId: eventId,
      eventType: 'event.created',
      eventVersion: 1,
      payload: {
        eventId,
        slug: input.body.slug,
        type: input.body.type,
        status: 'DRAFT',
        requestId: input.requestId,
      },
    });

    return toEvent(row);
  }

  /** Shared lock-and-read for PATCH and archive: the row locked FOR UPDATE, or null. */
  async function lockEventRow(
    tx: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
  ): Promise<LockedEventRow | undefined> {
    const result = await tx.query<LockedEventRow>(
      `SELECT ${LOCKED_EVENT_COLUMNS}
         FROM events
        WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
          FOR UPDATE`,
      [eventId, tenantId],
    );
    return result.rows[0];
  }

  async function applySlugChange(
    tx: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
    oldSlug: string,
    newSlug: string,
    now: Date,
  ): Promise<void> {
    if (newSlug === oldSlug) return;
    // A current slug of another event, or any retired slug, is taken: a retired slug stays
    // reserved so the old URL keeps redirecting (BR-71 family).
    const clash = await tx.query<{ taken: number }>(
      `SELECT 1 AS taken FROM events
        WHERE tenant_id = $1 AND slug = $2 AND id <> $3
       UNION ALL
       SELECT 1 AS taken FROM event_slug_history
        WHERE tenant_id = $1 AND slug = $2
       LIMIT 1`,
      [tenantId, newSlug, eventId],
    );
    if (clash.rows.length > 0) {
      throw new AppError('DUPLICATE', { details: { field: 'slug' } });
    }
    // The old slug retires into the history in the same transaction as the rename.
    await tx.query(
      `INSERT INTO event_slug_history (id, tenant_id, event_id, slug, retired_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (tenant_id, slug) DO NOTHING`,
      [ids.uuidv7(), tenantId, eventId, oldSlug, now],
    );
  }

  async function applyVenueChange(
    tx: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
    venue: UpdateEventRequest['venue'],
    now: Date,
  ): Promise<void> {
    if (venue === undefined) return;
    const current = await loadCurrentVenue(tx, tenantId, eventId);

    if (venue === null) {
      if (current !== undefined) {
        await tx.query(`UPDATE venues SET deleted_at = $3 WHERE tenant_id = $1 AND id = $2`, [
          tenantId,
          current.id,
          now,
        ]);
      }
      return;
    }

    if (current === undefined) {
      if (venue.name === undefined) {
        throw validationField('venue.name', 'venue.name is required to create the venue');
      }
      await tx.query(
        `INSERT INTO venues
           (id, tenant_id, event_id, name, address, city, google_place_id, maps_url, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          ids.uuidv7(),
          tenantId,
          eventId,
          venue.name,
          venue.address ?? null,
          venue.city ?? null,
          venue.placeId ?? null,
          venue.mapsUrl ?? null,
          now,
        ],
      );
      return;
    }

    const name = venue.name ?? current.name;
    const address = venue.address === undefined ? current.address : venue.address;
    const city = venue.city === undefined ? current.city : venue.city;
    const placeId = venue.placeId === undefined ? current.google_place_id : venue.placeId;
    const mapsUrl = venue.mapsUrl === undefined ? current.maps_url : venue.mapsUrl;
    await tx.query(
      `UPDATE venues
          SET name = $3, address = $4, city = $5, google_place_id = $6, maps_url = $7
        WHERE tenant_id = $1 AND id = $2`,
      [tenantId, current.id, name, address, city, placeId, mapsUrl],
    );
  }

  return {
    async loadCreateWorkspaceResource(actor) {
      const tenantId = actorTenant(actor);
      if (tenantId === null || actor.type !== 'user') return null;
      try {
        return await withTenantTx(db, { tenantId, actor, clock }, async (tx) => {
          let workspaceId = await loadOwnedWorkspace(tx, tenantId, actor);
          if (workspaceId === undefined) {
            // No personal workspace: fall back to any workspace the actor holds a role in so
            // the policy answers 403 (denied role) rather than 404.
            const roleWorkspaces = Object.keys(actor.workspaceRoles);
            if (roleWorkspaces.length === 0) return null;
            const any = await tx.query<{ id: string }>(
              `SELECT id
                 FROM workspaces
                WHERE tenant_id = $1 AND id = ANY($2::uuid[]) AND deleted_at IS NULL
                ORDER BY created_at ASC, id ASC
                LIMIT 1`,
              [tenantId, roleWorkspaces],
            );
            workspaceId = any.rows[0]?.id;
            if (workspaceId === undefined) return null;
          }
          return {
            type: 'workspace',
            id: workspaceId,
            tenantId,
            workspaceId: idOf<'WorkspaceId'>(workspaceId),
          };
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async loadEventResource(eventId, actor) {
      if (!UUID_RE.test(eventId)) return null;
      try {
        return await withTenantTx(
          db,
          { tenantId: actorTenant(actor), actor, clock },
          async (tx) => {
            const result = await tx.query<EventRefRow>(
              `SELECT id, tenant_id, workspace_id, owner_user_id
                 FROM events
                WHERE id = $1 AND deleted_at IS NULL`,
              [eventId],
            );
            const row = result.rows[0];
            return row === undefined ? null : toResourceRef(row);
          },
        );
      } catch (error) {
        throw classify(error);
      }
    },

    async createEvent(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) {
        throw new AppError('FORBIDDEN');
      }
      try {
        const scope = idempotencyScope('events.create', actorIdOf(input.actor), input.actor.type);
        const outcome = await withIdempotency(
          db,
          kernelDeps,
          { scope, key: input.idempotencyKey, requestBody: input.body },
          async (tx) => {
            // withIdempotency opened the transaction; set the tenant context inside it so the
            // event row, the outbox row and the stored response commit together.
            await applyTenantContext(tx, input.actor);
            const event = await insertEvent(tx, input, tenantId);
            return { status: 201, body: event };
          },
        );
        const parsed = eventSchema.parse(outcome.responseBody);
        return {
          event: parsed,
          etag: eventEtag(parsed.lockVersion),
          replayed: outcome.replayed,
        };
      } catch (error) {
        throw classify(error);
      }
    },

    async listEvents(input) {
      const actor = input.actor;
      if (actor.type !== 'user') {
        throw new AppError('FORBIDDEN');
      }
      const tenantId = actor.tenantId;
      const ownedWorkspaces = Object.entries(actor.workspaceRoles)
        .filter(([, role]) => role === 'owner')
        .map(([workspaceId]) => workspaceId);
      if (ownedWorkspaces.length === 0) {
        return { data: [], page: { nextCursor: null, hasMore: false } };
      }
      const limit = input.query.limit ?? 50;
      const statusFilter = input.query['filter[status]'];
      const statuses = statusFilter === undefined ? null : [...new Set(statusFilter.split(','))];
      const cursor = input.query.cursor === undefined ? null : decodeCursor(input.query.cursor);
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          const result = await tx.query<EventRow>(
            `${EVENT_SELECT}
              WHERE e.tenant_id = $1
                AND e.deleted_at IS NULL
                AND e.workspace_id = ANY($2::uuid[])
                AND ($3::text[] IS NULL OR e.status::text = ANY($3::text[]))
                AND ($4::timestamptz IS NULL OR (e.created_at, e.id) < ($4::timestamptz, $5::uuid))
              ORDER BY e.created_at DESC, e.id DESC
              LIMIT $6`,
            [
              tenantId,
              ownedWorkspaces,
              statuses,
              cursor === null ? null : cursor.createdAt,
              cursor === null ? null : cursor.id,
              limit + 1,
            ],
          );
          const hasMore = result.rows.length > limit;
          const rows = hasMore ? result.rows.slice(0, limit) : result.rows;
          const last = rows[rows.length - 1];
          const nextCursor =
            hasMore && last !== undefined ? encodeCursor(last.created_at, last.id) : null;
          return {
            data: rows.map(toEvent),
            page: { nextCursor, hasMore },
          };
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async getEventDetail(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null || !UUID_RE.test(input.eventId)) return null;
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          const row = await loadEventRow(tx, tenantId, input.eventId);
          if (row === undefined) return null;
          const counts = await tx.query<{ ceremonies: number }>(
            `SELECT count(*)::int AS ceremonies
                 FROM ceremonies
                WHERE tenant_id = $1 AND event_id = $2 AND deleted_at IS NULL`,
            [tenantId, input.eventId],
          );
          const hasVenue = row.venue_id !== null;
          const hasCeremonies = (counts.rows[0]?.ceremonies ?? 0) > 0;
          const items = [
            { key: 'venue', done: hasVenue },
            { key: 'ceremonies', done: hasCeremonies },
          ];
          return {
            event: {
              ...toEvent(row),
              readiness: { items, ready: items.every((item) => item.done) },
            },
            etag: eventEtag(row.lock_version),
          };
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async updateEvent(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) {
        throw new AppError('FORBIDDEN');
      }
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          // Lock the row before comparing the lock_version ETag (P517-01 pattern): the
          // second of two concurrent PATCHes with the same If-Match waits here, re-reads
          // the committed row and gets 412 VERSION_MISMATCH instead of a lost update.
          const existing = await lockEventRow(tx, tenantId, input.eventId);
          if (existing === undefined) {
            throw new AppError('NOT_FOUND');
          }
          const currentEtag = eventEtag(existing.lock_version);
          if (!ifMatchMatches(input.ifMatch, currentEtag)) {
            throw new AppError('VERSION_MISMATCH', {
              details: { currentVersion: currentEtag },
            });
          }

          const body = input.body;
          const now = clock.now();

          let eventTypeId = existing.event_type_id;
          let typeDefaultMinor: boolean | null = null;
          if (body.type !== undefined) {
            const eventType = await resolveEventType(tx, body.type);
            if (eventType === undefined) {
              throw validationField('type', 'unknown event type');
            }
            eventTypeId = eventType.id;
            typeDefaultMinor = eventType.default_features_minor;
          }

          const title = body.title ?? existing.title;
          const slug = body.slug ?? existing.slug;
          const timezone = body.startsAt === undefined ? existing.timezone : body.startsAt.timeZone;
          const startsAt =
            body.startsAt === undefined ? existing.starts_at : toUtc(body.startsAt, 'startsAt');
          const endsAt =
            body.endsAt === undefined
              ? existing.ends_at
              : body.endsAt === null
                ? null
                : toUtc(body.endsAt, 'endsAt');
          assertEndsAfter(startsAt, endsAt);

          const featuresMinor =
            body.childEvent !== undefined
              ? body.childEvent || (typeDefaultMinor ?? false)
              : existing.features_minor;

          await applySlugChange(tx, tenantId, input.eventId, existing.slug, slug, now);
          await applyVenueChange(tx, tenantId, input.eventId, body.venue, now);

          const updated = await tx.query<{ id: string }>(
            `UPDATE events
                  SET title = $3, slug = $4, event_type_id = $5, features_minor = $6,
                      timezone = $7, starts_at = $8, ends_at = $9, updated_at = $10,
                      lock_version = lock_version + 1
                WHERE tenant_id = $1 AND id = $2 AND lock_version = $11
                RETURNING id`,
            [
              tenantId,
              input.eventId,
              title,
              slug,
              eventTypeId,
              featuresMinor,
              timezone,
              startsAt,
              endsAt,
              now,
              existing.lock_version,
            ],
          );
          if (updated.rows.length === 0) {
            throw new AppError('NOT_FOUND');
          }

          const row = await loadEventRow(tx, tenantId, input.eventId);
          if (row === undefined) {
            throw new AppError('INTERNAL', { message: 'event update returned no row' });
          }
          const event = toEvent(row);

          await appendOutbox(tx, kernelDeps, {
            tenantId,
            aggregateType: 'event',
            aggregateId: input.eventId,
            eventType: 'event.updated',
            eventVersion: 1,
            payload: { eventId: input.eventId, requestId: input.requestId },
          });

          return { event, etag: eventEtag(event.lockVersion) };
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async archiveEvent(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) {
        throw new AppError('FORBIDDEN');
      }
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          const existing = await lockEventRow(tx, tenantId, input.eventId);
          if (existing === undefined) {
            throw new AppError('NOT_FOUND');
          }

          // Naturally idempotent (catalogue `N`): an archived event answers with itself.
          if (existing.status === 'ARCHIVED') {
            const row = await loadEventRow(tx, tenantId, input.eventId);
            if (row === undefined) {
              throw new AppError('NOT_FOUND');
            }
            const event = toEvent(row);
            return { event, etag: eventEtag(event.lockVersion) };
          }

          // DRAFT / PUBLISHED / ENDED → ARCHIVED; a SUSPENDED event is the admin path's
          // (409 STATE_TRANSITION_INVALID; FR-EVT-02, L-18).
          assertTransition(EVENT_LIFECYCLE_MACHINE, existing.status, 'ARCHIVED');

          const now = clock.now();
          const updated = await tx.query<{ id: string }>(
            `UPDATE events
                  SET status = 'ARCHIVED', lock_version = lock_version + 1, updated_at = $4
                WHERE tenant_id = $1 AND id = $2 AND status = $3 AND lock_version = $5
                RETURNING id`,
            [tenantId, input.eventId, existing.status, now, existing.lock_version],
          );
          if (updated.rows.length === 0) {
            throw new AppError('NOT_FOUND');
          }

          const row = await loadEventRow(tx, tenantId, input.eventId);
          if (row === undefined) {
            throw new AppError('INTERNAL', { message: 'event archive returned no row' });
          }
          const event = toEvent(row);

          await appendOutbox(tx, kernelDeps, {
            tenantId,
            aggregateType: 'event',
            aggregateId: input.eventId,
            eventType: 'event.archived',
            eventVersion: 1,
            payload: { eventId: input.eventId, requestId: input.requestId },
          });

          return { event, etag: eventEtag(event.lockVersion) };
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async getLinkLifetime(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null || !UUID_RE.test(input.eventId)) return null;
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          const eventRow = await tx.query<{
            timezone: string;
            starts_at: Date;
            ends_at: Date | null;
            retention_anchor_at: Date | null;
            link_lifetime_override_hours: number | null;
          }>(
            `SELECT timezone, starts_at, ends_at, retention_anchor_at, link_lifetime_override_hours
                 FROM events
                WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
            [input.eventId, tenantId],
          );
          const event = eventRow.rows[0];
          if (event === undefined) return null;

          const setting = await tx.query<{ value: unknown }>(
            `SELECT value FROM platform_settings WHERE key = $1`,
            [LINK_LIFETIME_SETTING_KEY],
          );
          let settingHours = DEFAULT_LINK_LIFETIME_HOURS;
          const stored = setting.rows[0];
          if (stored !== undefined) {
            const value = stored.value;
            if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
              // A setting whose stored type contradicts its value_type is data corruption:
              // an unexpected server-side failure (500 INTERNAL), never a client error.
              throw new TypeError(
                `platform_settings.${LINK_LIFETIME_SETTING_KEY} is not an integer`,
              );
            }
            settingHours = value;
          }

          // L-1: end of the local event day in the event's timezone + N hours, read live.
          // N is the admin-only per-event override when set, else the live setting.
          const hours = event.link_lifetime_override_hours ?? settingHours;
          const result = await tx.query<{ links_end_at: Date }>(
            `SELECT (
                  (date_trunc('day',
                     COALESCE(
                       (SELECT max(COALESCE(c.ends_at, c.starts_at))
                          FROM ceremonies c
                         WHERE c.tenant_id = $4
                           AND c.event_id = $1
                           AND c.deleted_at IS NULL),
                       $5::timestamptz, $6::timestamptz, $7::timestamptz
                     ) AT TIME ZONE $2) + interval '1 day'
                  ) AT TIME ZONE $2
                 ) + make_interval(hours => $3) AS links_end_at`,
            [
              input.eventId,
              event.timezone,
              hours,
              tenantId,
              event.retention_anchor_at,
              event.ends_at,
              event.starts_at,
            ],
          );
          const computed = result.rows[0];
          if (computed === undefined) return null;
          return { linksEndAt: computed.links_end_at.toISOString() };
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async getCalendar(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null || !UUID_RE.test(input.eventId)) return null;
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          const row = await loadEventRow(tx, tenantId, input.eventId);
          if (row === undefined) return null;
          const ceremonies = await tx.query<{
            id: string;
            name: string;
            starts_at: Date;
            ends_at: Date | null;
            venue_name: string | null;
            venue_address: string | null;
            venue_city: string | null;
          }>(
            `SELECT c.id, c.name, c.starts_at, c.ends_at,
                      v.name AS venue_name, v.address AS venue_address, v.city AS venue_city
                 FROM ceremonies c
                 LEFT JOIN venues v ON v.id = c.venue_id AND v.deleted_at IS NULL
                WHERE c.tenant_id = $1 AND c.event_id = $2 AND c.deleted_at IS NULL
                ORDER BY c.starts_at ASC, c.sort ASC, c.id ASC`,
            [tenantId, input.eventId],
          );
          const event = toEvent(row);
          return {
            eventId: event.eventId,
            title: event.title,
            timezone: event.timezone,
            startsAt: row.starts_at,
            endsAt: row.ends_at,
            venue: event.venue,
            ceremonies: ceremonies.rows.map((ceremony) => ({
              id: ceremony.id,
              name: ceremony.name,
              startsAt: ceremony.starts_at,
              endsAt: ceremony.ends_at,
              venueName: ceremony.venue_name,
              venueAddress: ceremony.venue_address,
              venueCity: ceremony.venue_city,
            })),
          };
        });
      } catch (error) {
        throw classify(error);
      }
    },
  };
}
