import {
  ceremonySchema,
  localDateTimeToUtc,
  type Ceremony,
  type CreateCeremonyRequest,
  type LocalDateTime,
  type UpdateCeremonyRequest,
} from '@inv/contracts';
import {
  AppError,
  actorIdOf,
  appendOutbox,
  canonicalJson,
  createIdGenerator,
  idOf,
  idempotencyScope,
  sha256Hex,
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
 * The ceremonies repository (P5-17 "Hello module"; ENDPOINT_CATALOGUE_R1 §5; FR-EVT-03, L-2).
 *
 * One table-backed entity (`ceremonies`, DATA_MODEL §5), owned by the workspace owner. Every
 * query runs as `app_api` inside a transaction whose `app.tenant_id` / `app.actor_id` /
 * `app.actor_type` are set transaction-locally (kernel `withTenantTx`) — the RLS policy of
 * migration 005 `tenant_isolation` is the second line behind the policy engine, so a missing
 * tenant filter returns 0 rows, never another tenant's rows.
 *
 * `app_api` holds on these tables exactly what this module uses (migration 005):
 *   events SELECT · venues SELECT · ceremonies SELECT/INSERT/UPDATE · guest_ceremony_access SELECT/DELETE
 *
 * **Idempotent create.** `POST /events/{eventId}/ceremonies` is marked `K` in the catalogue:
 * the handler passes the validated `Idempotency-Key`; `createCeremony` runs through the kernel
 * idempotency store (`idempotency_keys`), so the ceremony row, the outbox row and the stored
 * response commit in one transaction. A replay returns the stored response byte-for-byte
 * (`replayed: true` → `Idempotent-Replayed: true`); the same key with a different request is
 * `409 IDEMPOTENCY_KEY_REUSED`.
 *
 * **Outbox.** The create appends `event.updated` (the events module's declared event family,
 * MODULE_SPECS §9) in the same transaction, with the ceremony id, `change: 'ceremony.created'`
 * and the `requestId` in the payload. The worker relay claims the row on its next pass; no
 * worker job subscribes to `event.updated` yet, so the relay records the honest failure
 * (`attempts`, `last_error`, `outbox_unrouted_total`, AL-06 lag) and never drops it.
 *
 * **ETag / If-Match.** The `ceremonies` row has no `lock_version` column and `schema.prisma`
 * is parity-locked (ADR-021), so the version is a strong ETag over the returned representation
 * — SHA-256 of the canonical JSON of the ceremony. A concurrent edit changes the hash, so
 * `If-Match` gives compare-and-set semantics; a mismatch is `412 VERSION_MISMATCH` with the
 * current version in `details.currentVersion`. The update transaction reads the row with
 * `SELECT … FOR UPDATE` before computing the current ETag (P517-01): under Read Committed a
 * plain SELECT would let two concurrent writers both read the same hash and both pass the
 * check; the row lock serializes them — the second waits for the first to commit, re-reads the
 * committed updated row, compares its hash and gets 412.
 */

export interface CreateCeremonyInput {
  readonly eventId: string;
  readonly body: CreateCeremonyRequest;
  readonly actor: Actor;
  readonly requestId: string;
  readonly idempotencyKey: string;
}

export interface UpdateCeremonyInput {
  readonly eventId: string;
  readonly ceremonyId: string;
  readonly body: UpdateCeremonyRequest;
  readonly actor: Actor;
  readonly requestId: string;
  readonly ifMatch: string;
}

export interface DeleteCeremonyInput {
  readonly eventId: string;
  readonly ceremonyId: string;
  readonly actor: Actor;
  readonly requestId: string;
}

export interface CreateCeremonyResult {
  readonly ceremony: Ceremony;
  readonly etag: string;
  readonly replayed: boolean;
}

export interface UpdateCeremonyResult {
  readonly ceremony: Ceremony;
  readonly etag: string;
}

export interface DeleteCeremonyResult {
  readonly guestTicksRemoved: number;
}

export interface CeremonyRepository {
  /** Ownership lookup for POST: the parent event, or null when it does not exist in the tenant. */
  loadEventResource(eventId: string, actor: Actor): Promise<ResourceRef | null>;
  /**
   * Ownership lookup for PATCH / DELETE: the parent event when the ceremony exists in it
   * (not soft-deleted), else null (uniform 404 from the guard).
   */
  loadCeremonyResource(
    eventId: string,
    ceremonyId: string,
    actor: Actor,
  ): Promise<ResourceRef | null>;
  createCeremony(input: CreateCeremonyInput): Promise<CreateCeremonyResult>;
  updateCeremony(input: UpdateCeremonyInput): Promise<UpdateCeremonyResult>;
  deleteCeremony(input: DeleteCeremonyInput): Promise<DeleteCeremonyResult>;
}

interface EventRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly workspace_id: string;
  readonly owner_user_id: string;
}

interface CeremonyRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly event_id: string;
  readonly name: string;
  readonly kind: string | null;
  readonly starts_at: Date;
  readonly ends_at: Date | null;
  readonly venue_id: string | null;
  readonly dress_code: string | null;
  readonly sort: number;
  readonly created_at: Date;
}

const CEREMONY_COLUMNS = `id, tenant_id, event_id, name, kind, starts_at, ends_at,
  venue_id, dress_code, sort, created_at`;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ceremonyEtag(ceremony: Ceremony): string {
  return `"${sha256Hex(canonicalJson(ceremony))}"`;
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

function toCeremony(row: CeremonyRow): Ceremony {
  return {
    ceremonyId: row.id,
    eventId: row.event_id,
    name: row.name,
    kind: row.kind,
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at === null ? null : row.ends_at.toISOString(),
    venue: row.venue_id === null ? null : { venueId: row.venue_id },
    dressCode: row.dress_code,
    sort: row.sort,
    createdAt: row.created_at.toISOString(),
  };
}

function toResourceRef(row: EventRow): ResourceRef {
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

/** Dependency failures become 503 (API_CONVENTIONS §5); FK races become their client answer. */
function classify(error: unknown): unknown {
  if (error instanceof AppError) return error;
  const dependency = asDependencyError(error);
  if (dependency !== undefined) return dependency;
  if (typeof error === 'object' && error !== null) {
    const code = (error as { code?: unknown }).code;
    const constraint = (error as { constraint?: unknown }).constraint;
    if (code === '23503' && constraint === 'ceremonies_venue_id_fkey') {
      return validationField('venue.venueId', 'venue does not exist on this event');
    }
    if (code === '23503' && constraint === 'ceremonies_tenant_id_event_id_fkey') {
      return new AppError('NOT_FOUND');
    }
  }
  return error;
}

export interface CeremonyRepositoryOptions {
  readonly clock: Clock;
  readonly ids?: IdGenerator;
}

export function createCeremonyRepository(
  db: SqlPool,
  options: CeremonyRepositoryOptions,
): CeremonyRepository {
  const clock = options.clock;
  const ids = options.ids ?? createIdGenerator(clock);
  const kernelDeps = { clock, ids };

  async function loadEventRow(
    executor: SqlQueryable,
    eventId: string,
  ): Promise<EventRow | undefined> {
    const result = await executor.query<EventRow>(
      `SELECT id, tenant_id, workspace_id, owner_user_id
         FROM events
        WHERE id = $1 AND deleted_at IS NULL`,
      [eventId],
    );
    return result.rows[0];
  }

  async function loadCeremonyRow(
    executor: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
    ceremonyId: string,
    options: { readonly forUpdate?: boolean } = {},
  ): Promise<CeremonyRow | undefined> {
    // PATCH locks the row before comparing the content-hash ETag (P517-01): two concurrent
    // writers must not both read the same committed hash and both pass the If-Match check.
    const lockClause = options.forUpdate === true ? '\n        FOR UPDATE' : '';
    const result = await executor.query<CeremonyRow>(
      `SELECT ${CEREMONY_COLUMNS}
         FROM ceremonies
        WHERE tenant_id = $1 AND event_id = $2 AND id = $3 AND deleted_at IS NULL${lockClause}`,
      [tenantId, eventId, ceremonyId],
    );
    return result.rows[0];
  }

  async function assertVenueOnEvent(
    executor: SqlQueryable,
    venueId: string,
    eventId: string,
    tenantId: TenantId,
  ): Promise<void> {
    const venue = await executor.query<{ id: string }>(
      `SELECT id FROM venues
        WHERE id = $1 AND event_id = $2 AND tenant_id = $3 AND deleted_at IS NULL`,
      [venueId, eventId, tenantId],
    );
    if (venue.rows.length === 0) {
      throw validationField('venue.venueId', 'venue does not exist on this event');
    }
  }

  async function insertCeremony(
    tx: SqlQueryable,
    input: CreateCeremonyInput,
    tenantId: TenantId,
  ): Promise<Ceremony> {
    const event = await loadEventRow(tx, input.eventId);
    if (event === undefined || event.tenant_id !== tenantId) {
      throw new AppError('NOT_FOUND');
    }

    const startsAt = toUtc(input.body.startsAt, 'startsAt');
    const endsAt =
      input.body.endsAt === undefined || input.body.endsAt === null
        ? null
        : toUtc(input.body.endsAt, 'endsAt');
    assertEndsAfter(startsAt, endsAt);

    const venueId =
      input.body.venue === undefined || input.body.venue === null ? null : input.body.venue.venueId;
    if (venueId !== null) {
      await assertVenueOnEvent(tx, venueId, input.eventId, tenantId);
    }

    const ceremonyId = ids.uuidv7();
    const inserted = await tx.query<CeremonyRow>(
      `INSERT INTO ceremonies
         (id, tenant_id, event_id, name, kind, starts_at, ends_at, venue_id, dress_code, sort, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING ${CEREMONY_COLUMNS}`,
      [
        ceremonyId,
        tenantId,
        input.eventId,
        input.body.name,
        input.body.kind ?? null,
        startsAt,
        endsAt,
        venueId,
        input.body.dressCode ?? null,
        input.body.sort ?? 0,
        clock.now(),
      ],
    );
    const row = inserted.rows[0];
    if (row === undefined) {
      throw new AppError('INTERNAL', { message: 'ceremony insert returned no row' });
    }

    // Same transaction as the state change: the outbox row cannot exist without the ceremony.
    await appendOutbox(tx, kernelDeps, {
      tenantId,
      aggregateType: 'ceremony',
      aggregateId: row.id,
      eventType: 'event.updated',
      eventVersion: 1,
      payload: {
        eventId: input.eventId,
        ceremonyId: row.id,
        change: 'ceremony.created',
        requestId: input.requestId,
      },
    });

    return toCeremony(row);
  }

  return {
    async loadEventResource(eventId, actor) {
      if (!UUID_RE.test(eventId)) return null;
      try {
        return await withTenantTx(
          db,
          { tenantId: actorTenant(actor), actor, clock },
          async (tx) => {
            const event = await loadEventRow(tx, eventId);
            return event === undefined ? null : toResourceRef(event);
          },
        );
      } catch (error) {
        throw classify(error);
      }
    },

    async loadCeremonyResource(eventId, ceremonyId, actor) {
      if (!UUID_RE.test(eventId) || !UUID_RE.test(ceremonyId)) return null;
      try {
        return await withTenantTx(
          db,
          { tenantId: actorTenant(actor), actor, clock },
          async (tx) => {
            const event = await loadEventRow(tx, eventId);
            if (event === undefined) return null;
            const ceremony = await loadCeremonyRow(
              tx,
              idOf<'TenantId'>(event.tenant_id),
              eventId,
              ceremonyId,
            );
            if (ceremony === undefined) return null;
            return toResourceRef(event);
          },
        );
      } catch (error) {
        throw classify(error);
      }
    },

    async createCeremony(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) {
        throw new AppError('FORBIDDEN');
      }
      try {
        const scope = idempotencyScope(
          'events.ceremony.create',
          actorIdOf(input.actor),
          input.actor.type,
        );
        const outcome = await withIdempotency(
          db,
          kernelDeps,
          {
            scope,
            key: input.idempotencyKey,
            requestBody: { eventId: input.eventId, ...input.body },
          },
          async (tx) => {
            // withIdempotency opened the transaction; set the tenant context inside it so the
            // ceremony row, the outbox row and the stored response commit together.
            await applyTenantContext(tx, input.actor);
            const ceremony = await insertCeremony(tx, input, tenantId);
            return { status: 201, body: ceremony };
          },
        );
        const ceremony = ceremonySchema.parse(outcome.responseBody);
        return { ceremony, etag: ceremonyEtag(ceremony), replayed: outcome.replayed };
      } catch (error) {
        throw classify(error);
      }
    },

    async updateCeremony(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) {
        throw new AppError('FORBIDDEN');
      }
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          // Lock the row in this transaction before reading the current ETag (P517-01). The
          // second of two concurrent PATCHes with the same If-Match waits here for the first
          // to commit; Read Committed then returns the updated row, whose content hash no
          // longer matches → 412 VERSION_MISMATCH instead of a silent lost update. If the
          // winner soft-deleted the row, `deleted_at IS NULL` no longer matches → 404.
          const existing = await loadCeremonyRow(tx, tenantId, input.eventId, input.ceremonyId, {
            forUpdate: true,
          });
          if (existing === undefined) {
            throw new AppError('NOT_FOUND');
          }
          const current = toCeremony(existing);
          const currentEtag = ceremonyEtag(current);
          if (!ifMatchMatches(input.ifMatch, currentEtag)) {
            throw new AppError('VERSION_MISMATCH', {
              details: { currentVersion: currentEtag },
            });
          }

          const body = input.body;
          const name = body.name ?? existing.name;
          const kind = body.kind === undefined ? existing.kind : body.kind;
          const startsAt =
            body.startsAt === undefined ? existing.starts_at : toUtc(body.startsAt, 'startsAt');
          const endsAt =
            body.endsAt === undefined
              ? existing.ends_at
              : body.endsAt === null
                ? null
                : toUtc(body.endsAt, 'endsAt');
          const venueId =
            body.venue === undefined
              ? existing.venue_id
              : body.venue === null
                ? null
                : body.venue.venueId;
          const dressCode = body.dressCode === undefined ? existing.dress_code : body.dressCode;
          const sort = body.sort ?? existing.sort;

          assertEndsAfter(startsAt, endsAt);
          if (venueId !== null && venueId !== existing.venue_id) {
            await assertVenueOnEvent(tx, venueId, input.eventId, tenantId);
          }

          const updated = await tx.query<CeremonyRow>(
            `UPDATE ceremonies
                  SET name = $4, kind = $5, starts_at = $6, ends_at = $7,
                      venue_id = $8, dress_code = $9, sort = $10
                WHERE tenant_id = $1 AND id = $2 AND event_id = $3 AND deleted_at IS NULL
                RETURNING ${CEREMONY_COLUMNS}`,
            [
              tenantId,
              input.ceremonyId,
              input.eventId,
              name,
              kind,
              startsAt,
              endsAt,
              venueId,
              dressCode,
              sort,
            ],
          );
          const row = updated.rows[0];
          if (row === undefined) {
            throw new AppError('NOT_FOUND');
          }
          const ceremony = toCeremony(row);
          return { ceremony, etag: ceremonyEtag(ceremony) };
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async deleteCeremony(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) {
        throw new AppError('FORBIDDEN');
      }
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          // Soft delete (DATA_MODEL §1): the row stays for retention/audit; the repository
          // excludes deleted_at IS NOT NULL on every read.
          const updated = await tx.query<{ id: string }>(
            `UPDATE ceremonies
                  SET deleted_at = $4
                WHERE tenant_id = $1 AND id = $2 AND event_id = $3 AND deleted_at IS NULL
                RETURNING id`,
            [tenantId, input.ceremonyId, input.eventId, clock.now()],
          );
          if (updated.rows.length === 0) {
            throw new AppError('NOT_FOUND');
          }
          // ENDPOINT_CATALOGUE_R1 §5: guest ticks for the removed function are removed.
          const ticks = await tx.query<{ guest_id: string }>(
            `DELETE FROM guest_ceremony_access
                WHERE tenant_id = $1 AND ceremony_id = $2
                RETURNING guest_id`,
            [tenantId, input.ceremonyId],
          );
          return { guestTicksRemoved: ticks.rows.length };
        });
      } catch (error) {
        throw classify(error);
      }
    },
  };
}
