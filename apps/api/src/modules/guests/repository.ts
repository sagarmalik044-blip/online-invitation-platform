import {
  guestSchema,
  type BulkDeleteGuestsRequest,
  type CreateGuestRequest,
  type Guest,
  type GuestCeremonyTicks,
  type GuestListResponse,
  type ListGuestsQuery,
  type SetGuestCeremoniesRequest,
  type SetGuestsCeremoniesRequest,
  type UpdateGuestRequest,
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
import { normalisePhoneToE164 } from './phone.ts';

/**
 * The guests repository (P6-05; ENDPOINT_CATALOGUE_R1 §7 lines 125–131; PHASE6-PLAN §P6-05;
 * FR-GST-01, 06, 07, 08, 09; L-2; DATA_MODEL §6 `guests`, `guest_groups`,
 * `guest_ceremony_access`).
 *
 * Every query runs as `app_api` inside a transaction whose `app.tenant_id` / `app.actor_id` /
 * `app.actor_type` are set transaction-locally (kernel `withTenantTx` / `withIdempotency`) —
 * the migration-008 `tenant_isolation` policies (guests, guest_groups) and migration-005's
 * (guest_ceremony_access) are the second line behind the policy engine, so a missing tenant
 * filter returns 0 rows, never another tenant's rows.
 *
 * What `app_api` holds after migration 008 (least privilege): `guests` SELECT/INSERT/UPDATE ·
 * `guest_groups` SELECT/INSERT · `guest_ceremony_access` SELECT/DELETE (005) + **INSERT**
 * (008) · `ceremonies` SELECT (005; tick validation) · `events` SELECT (005; the policy
 * guard's ownership lookup). No DELETE on `guests`/`guest_groups`: removal is a soft delete
 * (`deleted_at` + `status = REMOVED`, DATA_MODEL §1).
 *
 * **Phone normalisation** (FR-GST-06, ADR-011 §2): `normalisePhoneToE164` (libphonenumber-js,
 * default region IN). An unparseable / invalid number is `400 VALIDATION_FAILED` on `phone`.
 *
 * **Dedupe** (FR-GST-07; catalogue: "`DUPLICATE` returns the existing ID"). Backed by the SQL
 * draft §5 partial unique index `guests_event_phone_unique` that migration 008 creates
 * (`UNIQUE (event_id, phone_e164) WHERE phone_e164 IS NOT NULL AND deleted_at IS NULL`) —
 * the database guarantee for every writer (API, P6-23 import, future jobs). A phone already
 * on a non-deleted guest of the same event is `409 DUPLICATE` with
 * `details: { field: 'phone', existingGuestId }`; the same normalised name in the same group
 * is `409 DUPLICATE` with `details: { field: 'name', existingGuestId }`. In the write
 * transaction the phone path takes `pg_advisory_xact_lock` per `(event_id, phone_e164)` and
 * SELECTs the existing row, so the normal path answers the 409 with the existing id without
 * a constraint error; the INSERT/UPDATE itself runs under a SAVEPOINT and a SQLSTATE 23505
 * on `guests_event_phone_unique` (a writer that did not take the lock) is mapped to the
 * same 409 by reading the conflicting non-deleted row in the same transaction. Soft-deleted
 * guests are excluded from both checks and from the index, so a removed guest's phone can
 * be added again — the `WHERE phone_e164 IS NOT NULL AND deleted_at IS NULL` semantics of
 * DATA_MODEL §6. NULL phones never collide.
 *
 * **ETag / If-Match** (P5-17 strategy): `guests` has no `lock_version` column and
 * `schema.prisma` is parity-locked, so the version is a strong ETag over the returned
 * representation — SHA-256 of the canonical JSON of the guest (`guestEtag`). The update
 * transaction reads the guest row with `SELECT … FOR UPDATE OF g` before comparing the ETag,
 * so two concurrent PATCHes with the same `If-Match` serialise: the second waits for the
 * first to commit, re-reads the updated row (new `updated_at` → new hash) and gets
 * `412 VERSION_MISMATCH` with `details.currentVersion`.
 *
 * **Idempotent writes** (`K` in the catalogue): `POST /guests` → scope `guests.create`,
 * `POST /guests:bulk-delete` → `guests.bulk_delete`, `POST /guests:set-ceremonies` →
 * `guests.set_ceremonies` — each runs through the kernel idempotency store, so the rows, the
 * outbox rows and the stored response commit in one transaction; a replay returns the stored
 * body (`Idempotent-Replayed: true`), the same key with a different body is
 * `409 IDEMPOTENCY_KEY_REUSED`.
 *
 * **Outbox** (MODULE_SPECS §11): `guest.added` on create, `guest.updated` on PATCH,
 * `guest.removed` on delete and bulk delete, `guest.access_changed` on tick writes — all
 * appended in the same transaction as the state change, IDs only (QUEUES_AND_JOBS).
 * `guest.added` / `guest.updated` already have a declared route (`localization.transliterate`,
 * P6-22); `guest.removed` and `guest.access_changed` have none yet, so the relay records the
 * honest unrouted failure (`attempts`, `last_error`, `outbox_unrouted_total`) and never drops
 * the row — the P5-17 behaviour, kept. P6-06 adds the `guest.removed` consumer (link revoke).
 *
 * **Ticks** (L-2): `PUT …/ceremonies` replaces the guest's complete tick set (delete the
 * rows not in the list, insert the missing ones with `ON CONFLICT DO NOTHING`), serialised by
 * a `FOR UPDATE` lock on the guest row; `POST …/guests:set-ceremonies` applies `add[]` and
 * `remove[]` to every listed guest in one transaction and answers the number of guests whose
 * tick set changed (`updated`). Every ceremony id must be a non-deleted function of the same
 * event (`400 VALIDATION_FAILED`, field `ceremonyIds`).
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ListGuestsInput {
  readonly eventId: string;
  readonly actor: Actor;
  readonly query: ListGuestsQuery;
}

export interface CreateGuestInput {
  readonly eventId: string;
  readonly body: CreateGuestRequest;
  readonly actor: Actor;
  readonly requestId: string;
  readonly idempotencyKey: string;
}

export interface UpdateGuestInput {
  readonly eventId: string;
  readonly guestId: string;
  readonly body: UpdateGuestRequest;
  readonly actor: Actor;
  readonly requestId: string;
  readonly ifMatch: string;
}

export interface DeleteGuestInput {
  readonly eventId: string;
  readonly guestId: string;
  readonly actor: Actor;
  readonly requestId: string;
}

export interface BulkDeleteGuestsInput {
  readonly eventId: string;
  readonly body: BulkDeleteGuestsRequest;
  readonly actor: Actor;
  readonly requestId: string;
  readonly idempotencyKey: string;
}

export interface SetGuestCeremoniesInput {
  readonly eventId: string;
  readonly guestId: string;
  readonly body: SetGuestCeremoniesRequest;
  readonly actor: Actor;
  readonly requestId: string;
}

export interface SetGuestsCeremoniesInput {
  readonly eventId: string;
  readonly body: SetGuestsCeremoniesRequest;
  readonly actor: Actor;
  readonly requestId: string;
  readonly idempotencyKey: string;
}

export interface CreateGuestResult {
  readonly guest: Guest;
  readonly etag: string;
  readonly replayed: boolean;
}

export interface UpdateGuestResult {
  readonly guest: Guest;
  readonly etag: string;
}

export interface BulkDeleteGuestsResult {
  readonly deleted: number;
  readonly replayed: boolean;
}

export interface SetGuestsCeremoniesResult {
  readonly updated: number;
  readonly replayed: boolean;
}

export interface GuestsRepository {
  /** Ownership lookup for every guest route: the parent event, or null when invisible. */
  loadEventResource(eventId: string, actor: Actor): Promise<ResourceRef | null>;
  listGuests(input: ListGuestsInput): Promise<GuestListResponse>;
  createGuest(input: CreateGuestInput): Promise<CreateGuestResult>;
  updateGuest(input: UpdateGuestInput): Promise<UpdateGuestResult>;
  deleteGuest(input: DeleteGuestInput): Promise<void>;
  bulkDeleteGuests(input: BulkDeleteGuestsInput): Promise<BulkDeleteGuestsResult>;
  setGuestCeremonies(input: SetGuestCeremoniesInput): Promise<GuestCeremonyTicks>;
  setGuestsCeremonies(input: SetGuestsCeremoniesInput): Promise<SetGuestsCeremoniesResult>;
}

interface EventRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly workspace_id: string;
  readonly owner_user_id: string;
}

interface GuestRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly event_id: string;
  readonly group_id: string | null;
  readonly first_name: string;
  readonly last_name: string | null;
  readonly display_name: string;
  readonly phone_e164: string | null;
  readonly email: string | null;
  readonly notes: string | null;
  readonly status: 'ACTIVE' | 'REMOVED';
  readonly source: string;
  readonly created_at: Date;
  readonly updated_at: Date;
  readonly group_name: string | null;
}

const GUEST_COLUMNS = `g.id, g.tenant_id, g.event_id, g.group_id, g.first_name, g.last_name,
  g.display_name, g.phone_e164, g.email, g.notes, g.status, g.source, g.created_at,
  g.updated_at, gr.name AS group_name`;

const GUEST_FROM = `FROM guests g
  LEFT JOIN guest_groups gr ON gr.id = g.group_id AND gr.tenant_id = g.tenant_id`;

export function guestEtag(guest: Guest): string {
  return `"${sha256Hex(canonicalJson(guest))}"`;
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

function splitName(name: string): {
  displayName: string;
  firstName: string;
  lastName: string | null;
} {
  const displayName = name.replace(/\s+/g, ' ').trim();
  const parts = displayName.split(' ');
  const firstName = parts[0] ?? displayName;
  const lastName = parts.length > 1 ? parts.slice(1).join(' ') : null;
  return { displayName, firstName, lastName };
}

function normaliseGroupName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function normaliseEmail(raw: string): string {
  return raw.trim();
}

function toGuest(row: GuestRow, ceremonyIds: readonly string[]): Guest {
  return {
    guestId: row.id,
    eventId: row.event_id,
    name: row.display_name,
    phone: row.phone_e164,
    email: row.email,
    group: row.group_id === null ? null : { groupId: row.group_id, name: row.group_name ?? '' },
    status: row.status,
    source: row.source as Guest['source'],
    notes: row.notes,
    ceremonyIds: [...new Set(ceremonyIds)].sort(),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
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

/** Dependency failures become 503 (API_CONVENTIONS §5); unique/FK races become their answer. */
function classify(error: unknown): unknown {
  if (error instanceof AppError) return error;
  const dependency = asDependencyError(error);
  if (dependency !== undefined) return dependency;
  if (typeof error === 'object' && error !== null) {
    const code = (error as { code?: unknown }).code;
    const constraint = (error as { constraint?: unknown }).constraint;
    if (code === '23503') {
      if (constraint === 'guests_tenant_id_event_id_fkey') {
        return new AppError('NOT_FOUND');
      }
      if (constraint === 'guest_ceremony_access_tenant_id_ceremony_id_fkey') {
        return validationField('ceremonyIds', 'ceremony does not exist on this event');
      }
      if (constraint === 'guests_group_id_fkey') {
        return validationField('group', 'group does not exist');
      }
    }
    if (code === '23505' && constraint === 'guest_groups_event_id_name_key') {
      return new AppError('DUPLICATE', { details: { field: 'group' } });
    }
    if (code === '23505' && constraint === 'guests_event_phone_unique') {
      // Backstop only: insertGuest / updateGuest run the write under a SAVEPOINT and answer
      // with the conflicting guest id (withPhoneUniqueMapping); a violation from any other
      // path is still a duplicate phone, never a 500.
      return new AppError('DUPLICATE', { details: { field: 'phone' } });
    }
  }
  return error;
}

/** True for the SQLSTATE 23505 raised by migration 008's `guests_event_phone_unique` index. */
function isPhoneUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { code?: unknown; constraint?: unknown };
  return candidate.code === '23505' && candidate.constraint === 'guests_event_phone_unique';
}

interface GuestCursor {
  readonly sort: GuestSortKey;
  readonly key: string;
  readonly id: string;
}

type GuestSortKey = 'name' | '-name' | 'createdAt' | '-createdAt';

function encodeCursor(sort: GuestSortKey, key: string, id: string): string {
  return Buffer.from(JSON.stringify({ s: sort, k: key, i: id }), 'utf8').toString('base64url');
}

function decodeCursor(raw: string, sort: GuestSortKey): GuestCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    throw validationField('cursor', 'cursor is not valid');
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw validationField('cursor', 'cursor is not valid');
  }
  const candidate = parsed as { s?: unknown; k?: unknown; i?: unknown };
  if (
    candidate.s !== sort ||
    typeof candidate.k !== 'string' ||
    typeof candidate.i !== 'string' ||
    !UUID_RE.test(candidate.i)
  ) {
    throw validationField('cursor', 'cursor is not valid for this sort');
  }
  if (sort === 'createdAt' || sort === '-createdAt') {
    if (Number.isNaN(Date.parse(candidate.k))) {
      throw validationField('cursor', 'cursor is not valid for this sort');
    }
  }
  return { sort, key: candidate.k, id: candidate.i };
}

/** Escape LIKE metacharacters for a `%…%` substring pattern (ESCAPE '\'). */
function likePattern(raw: string): string {
  return `%${raw.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
}

function digitsOnly(raw: string): string {
  return raw.replace(/\D/g, '');
}

export interface GuestsRepositoryOptions {
  readonly clock: Clock;
  readonly ids?: IdGenerator;
}

export function createGuestsRepository(
  db: SqlPool,
  options: GuestsRepositoryOptions,
): GuestsRepository {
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

  async function requireEvent(
    tx: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
  ): Promise<EventRow> {
    const event = await loadEventRow(tx, eventId);
    if (event === undefined || event.tenant_id !== tenantId) {
      throw new AppError('NOT_FOUND');
    }
    return event;
  }

  async function loadGuestRow(
    executor: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
    guestId: string,
    options: { readonly forUpdate?: boolean } = {},
  ): Promise<GuestRow | undefined> {
    const lockClause = options.forUpdate === true ? '\n        FOR UPDATE OF g' : '';
    const result = await executor.query<GuestRow>(
      `SELECT ${GUEST_COLUMNS}
         ${GUEST_FROM}
        WHERE g.tenant_id = $1 AND g.event_id = $2 AND g.id = $3 AND g.deleted_at IS NULL${lockClause}`,
      [tenantId, eventId, guestId],
    );
    return result.rows[0];
  }

  async function loadTicks(
    executor: SqlQueryable,
    tenantId: TenantId,
    guestIds: readonly string[],
  ): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (guestIds.length === 0) return map;
    const result = await executor.query<{ guest_id: string; ceremony_id: string }>(
      `SELECT guest_id, ceremony_id
         FROM guest_ceremony_access
        WHERE tenant_id = $1 AND guest_id = ANY($2::uuid[])
        ORDER BY ceremony_id ASC`,
      [tenantId, guestIds],
    );
    for (const row of result.rows) {
      const list = map.get(row.guest_id);
      if (list === undefined) map.set(row.guest_id, [row.ceremony_id]);
      else list.push(row.ceremony_id);
    }
    return map;
  }

  /**
   * Serialise phone-dedupe checks per (event_id, phone_e164) for the rest of this transaction:
   * two concurrent creates of the same phone queue here, so the second one's SELECT sees the
   * first one's committed row and answers 409 with the existing id instead of a constraint
   * error. The migration-008 partial unique index `guests_event_phone_unique` is the
   * database-level guarantee behind this for writers that do not take the lock.
   */
  async function lockPhoneKey(tx: SqlQueryable, eventId: string, phone: string): Promise<void> {
    await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0::bigint))', [
      `guests.phone:${eventId}:${phone}`,
    ]);
  }

  /** The non-deleted guest of this event already holding `phone` (the index's live rows). */
  async function findPhoneDuplicate(
    tx: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
    phone: string,
    excludeGuestId: string | null,
  ): Promise<string | null> {
    const result = await tx.query<{ id: string }>(
      `SELECT id
         FROM guests
        WHERE tenant_id = $1 AND event_id = $2 AND phone_e164 = $3
          AND deleted_at IS NULL
          AND ($4::uuid IS NULL OR id <> $4::uuid)
        ORDER BY created_at ASC, id ASC
        LIMIT 1`,
      [tenantId, eventId, phone, excludeGuestId],
    );
    return result.rows[0]?.id ?? null;
  }

  async function assertNoPhoneDuplicate(
    tx: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
    phone: string,
    excludeGuestId: string | null,
  ): Promise<void> {
    const existingGuestId = await findPhoneDuplicate(tx, tenantId, eventId, phone, excludeGuestId);
    if (existingGuestId !== null) {
      throw new AppError('DUPLICATE', {
        details: { field: 'phone', existingGuestId },
      });
    }
  }

  /**
   * Run the guests INSERT/UPDATE under a SAVEPOINT so a 23505 on the migration-008 partial
   * unique index `guests_event_phone_unique` does not poison the transaction: roll back to
   * the savepoint, read the committed conflicting guest in the same transaction and throw the
   * same `409 DUPLICATE {field:'phone', existingGuestId}` the advisory-lock + SELECT pre-check
   * answers. Any other error propagates unchanged (the outer ROLLBACK handles it).
   */
  async function withPhoneUniqueMapping<T>(
    tx: SqlQueryable,
    scope: {
      readonly tenantId: TenantId;
      readonly eventId: string;
      readonly phone: string | null;
      readonly excludeGuestId: string | null;
    },
    run: () => Promise<T>,
  ): Promise<T> {
    if (scope.phone === null) return run();
    await tx.query('SAVEPOINT guests_event_phone_unique');
    let result: T;
    try {
      result = await run();
    } catch (error) {
      if (!isPhoneUniqueViolation(error)) throw error;
      await tx.query('ROLLBACK TO SAVEPOINT guests_event_phone_unique');
      const existingGuestId = await findPhoneDuplicate(
        tx,
        scope.tenantId,
        scope.eventId,
        scope.phone,
        scope.excludeGuestId,
      );
      throw new AppError('DUPLICATE', {
        details:
          existingGuestId === null ? { field: 'phone' } : { field: 'phone', existingGuestId },
      });
    }
    await tx.query('RELEASE SAVEPOINT guests_event_phone_unique');
    return result;
  }

  async function assertNoNameDuplicate(
    tx: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
    displayName: string,
    groupId: string | null,
    excludeGuestId: string | null,
  ): Promise<void> {
    const result = await tx.query<{ id: string }>(
      `SELECT id
         FROM guests
        WHERE tenant_id = $1 AND event_id = $2
          AND deleted_at IS NULL
          AND lower(display_name) = lower($3)
          AND group_id IS NOT DISTINCT FROM $4::uuid
          AND ($5::uuid IS NULL OR id <> $5::uuid)
        ORDER BY created_at ASC, id ASC
        LIMIT 1`,
      [tenantId, eventId, displayName, groupId, excludeGuestId],
    );
    const existing = result.rows[0];
    if (existing !== undefined) {
      throw new AppError('DUPLICATE', {
        details: { field: 'name', existingGuestId: existing.id },
      });
    }
  }

  /**
   * P6-06: a soft-deleted guest's ACTIVE personal link is revoked in the same transaction
   * (`status = REVOKED`, `revoked_reason = GUEST_REMOVED`), with a `link_events` REVOKED row
   * and a `link.revoked` outbox row per link — "guest delete revokes the active link"
   * (catalogue §7 line 128; FR-INV-03). The `guest.removed` event itself stays unrouted (no
   * declared job consumes it), so the revoke cannot be left to an absent worker job.
   */
  async function revokeActiveLinksForGuests(
    tx: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
    guestIds: readonly string[],
    now: Date,
    requestId: string,
  ): Promise<void> {
    if (guestIds.length === 0) return;
    const revoked = await tx.query<{ id: string; guest_id: string }>(
      `UPDATE guest_links
          SET status = 'REVOKED', revoked_at = $4, revoked_reason = 'GUEST_REMOVED'
        WHERE tenant_id = $1 AND event_id = $2 AND guest_id = ANY($3::uuid[])
          AND kind = 'GUEST' AND status = 'ACTIVE'
        RETURNING id, guest_id`,
      [tenantId, eventId, guestIds, now],
    );
    for (const row of revoked.rows) {
      await tx.query(
        `INSERT INTO link_events
           (id, occurred_at, tenant_id, link_id, event_id, guest_id, type, channel, is_bot, meta)
         VALUES ($1, $2, $3, $4, $5, $6, 'REVOKED', NULL, false, $7::jsonb)`,
        [
          ids.uuidv7(),
          now,
          tenantId,
          row.id,
          eventId,
          row.guest_id,
          JSON.stringify({ reason: 'GUEST_REMOVED' }),
        ],
      );
      await appendOutbox(tx, kernelDeps, {
        tenantId,
        aggregateType: 'link',
        aggregateId: row.id,
        eventType: 'link.revoked',
        eventVersion: 1,
        payload: {
          linkId: row.id,
          eventId,
          guestId: row.guest_id,
          reason: 'GUEST_REMOVED',
          requestId,
        },
      });
    }
  }

  async function resolveGroup(
    tx: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
    rawName: string,
  ): Promise<{ readonly groupId: string; readonly name: string }> {
    const name = normaliseGroupName(rawName);
    const found = await tx.query<{ id: string; name: string }>(
      `SELECT id, name
         FROM guest_groups
        WHERE tenant_id = $1 AND event_id = $2 AND lower(name) = lower($3)
        ORDER BY created_at ASC, id ASC
        LIMIT 1`,
      [tenantId, eventId, name],
    );
    const existing = found.rows[0];
    if (existing !== undefined) return { groupId: existing.id, name: existing.name };

    const inserted = await tx.query<{ id: string; name: string }>(
      `INSERT INTO guest_groups (id, tenant_id, event_id, name, kind, created_at)
       VALUES ($1, $2, $3, $4, 'CUSTOM', $5)
       ON CONFLICT (event_id, name) DO NOTHING
       RETURNING id, name`,
      [ids.uuidv7(), tenantId, eventId, name, clock.now()],
    );
    const row = inserted.rows[0];
    if (row !== undefined) return { groupId: row.id, name: row.name };

    const again = await tx.query<{ id: string; name: string }>(
      `SELECT id, name FROM guest_groups WHERE tenant_id = $1 AND event_id = $2 AND name = $3`,
      [tenantId, eventId, name],
    );
    const winner = again.rows[0];
    if (winner === undefined) {
      throw new AppError('INTERNAL', { message: 'guest group upsert returned no row' });
    }
    return { groupId: winner.id, name: winner.name };
  }

  /** Every listed ceremony id must be a live function of this event; returns sorted unique ids. */
  async function assertCeremoniesOnEvent(
    tx: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
    ceremonyIds: readonly string[],
  ): Promise<string[]> {
    const unique = [...new Set(ceremonyIds)].sort();
    if (unique.length === 0) return unique;
    const found = await tx.query<{ id: string }>(
      `SELECT id
         FROM ceremonies
        WHERE tenant_id = $1 AND event_id = $2 AND deleted_at IS NULL
          AND id = ANY($3::uuid[])`,
      [tenantId, eventId, unique],
    );
    const have = new Set(found.rows.map((row) => row.id));
    if (unique.some((id) => !have.has(id))) {
      throw validationField('ceremonyIds', 'ceremony does not exist on this event');
    }
    return unique;
  }

  async function insertGuest(
    tx: SqlQueryable,
    input: CreateGuestInput,
    tenantId: TenantId,
  ): Promise<Guest> {
    await requireEvent(tx, tenantId, input.eventId);

    const rawPhone = input.body.phone;
    let phone: string | null = null;
    if (rawPhone !== undefined && rawPhone !== null) {
      phone = normalisePhoneToE164(rawPhone);
      if (phone === null) {
        throw validationField('phone', 'phone is not a valid phone number (default region IN)');
      }
    }

    const { displayName, firstName, lastName } = splitName(input.body.name);

    let group: { readonly groupId: string; readonly name: string } | null = null;
    if (input.body.group !== undefined && input.body.group !== null) {
      group = await resolveGroup(tx, tenantId, input.eventId, input.body.group);
    }
    const groupId = group === null ? null : group.groupId;

    const ceremonyIds =
      input.body.ceremonyIds === undefined
        ? []
        : await assertCeremoniesOnEvent(tx, tenantId, input.eventId, input.body.ceremonyIds);

    if (phone !== null) {
      await lockPhoneKey(tx, input.eventId, phone);
      await assertNoPhoneDuplicate(tx, tenantId, input.eventId, phone, null);
    }
    await assertNoNameDuplicate(tx, tenantId, input.eventId, displayName, groupId, null);

    const guestId = ids.uuidv7();
    const now = clock.now();
    const email =
      input.body.email === undefined || input.body.email === null
        ? null
        : normaliseEmail(input.body.email);
    const notes =
      input.body.notes === undefined || input.body.notes === null ? null : input.body.notes;

    await withPhoneUniqueMapping(
      tx,
      { tenantId, eventId: input.eventId, phone, excludeGuestId: null },
      () =>
        tx.query(
          `INSERT INTO guests
             (id, tenant_id, event_id, group_id, first_name, last_name, display_name, phone_e164,
              email, notes, status, source, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'ACTIVE', 'MANUAL', $11, $11)`,
          [
            guestId,
            tenantId,
            input.eventId,
            groupId,
            firstName,
            lastName,
            displayName,
            phone,
            email,
            notes,
            now,
          ],
        ),
    );
    for (const ceremonyId of ceremonyIds) {
      await tx.query(
        `INSERT INTO guest_ceremony_access (tenant_id, guest_id, ceremony_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (guest_id, ceremony_id) DO NOTHING`,
        [tenantId, guestId, ceremonyId],
      );
    }

    await appendOutbox(tx, kernelDeps, {
      tenantId,
      aggregateType: 'guest',
      aggregateId: guestId,
      eventType: 'guest.added',
      eventVersion: 1,
      payload: { eventId: input.eventId, guestId, requestId: input.requestId },
    });

    const row = await loadGuestRow(tx, tenantId, input.eventId, guestId);
    if (row === undefined) {
      throw new AppError('INTERNAL', { message: 'guest insert returned no row' });
    }
    return toGuest(row, ceremonyIds);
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

    async listGuests(input) {
      const actor = input.actor;
      if (actor.type !== 'user') throw new AppError('FORBIDDEN');
      const tenantId = actor.tenantId;
      const query = input.query;
      const limit = query.limit ?? 50;
      const sort: GuestSortKey = query.sort ?? 'name';

      const statuses =
        query['filter[status]'] === undefined
          ? null
          : [...new Set(query['filter[status]'].split(','))];
      let groups: string[] | null = null;
      if (query['filter[group]'] !== undefined) {
        groups = [
          ...new Set(
            query['filter[group]']
              .split(',')
              .map((value) => normaliseGroupName(value))
              .filter((value) => value.length > 0)
              .map((value) => value.toLowerCase()),
          ),
        ];
        if (groups.length === 0) {
          throw validationField('filter[group]', 'filter[group] must name at least one group');
        }
      }
      let ceremonyFilter: string[] | null = null;
      if (query['filter[ceremony]'] !== undefined) {
        const raw = query['filter[ceremony]'].split(',');
        for (const id of raw) {
          if (!UUID_RE.test(id)) {
            throw validationField(
              'filter[ceremony]',
              'filter[ceremony] must be comma-separated ceremony ids',
            );
          }
        }
        ceremonyFilter = [...new Set(raw)];
      }

      let like: string | null = null;
      let phoneLike: string | null = null;
      if (query.q !== undefined) {
        const trimmed = query.q.trim();
        if (trimmed.length === 0) throw validationField('q', 'q must not be blank');
        like = likePattern(trimmed);
        const digits = digitsOnly(trimmed);
        phoneLike = digits.length >= 3 ? `%${digits}%` : null;
      }

      const cursor = query.cursor === undefined ? null : decodeCursor(query.cursor, sort);

      try {
        return await withTenantTx(db, { tenantId, actor, clock }, async (tx) => {
          const cursorKey =
            cursor === null
              ? null
              : sort === 'createdAt' || sort === '-createdAt'
                ? new Date(cursor.key)
                : cursor.key;
          const cursorId = cursor === null ? null : cursor.id;
          const params: unknown[] = [
            tenantId,
            input.eventId,
            statuses,
            groups,
            ceremonyFilter,
            like,
            phoneLike,
            cursorKey,
            cursorId,
            limit + 1,
          ];

          let cursorPredicate: string;
          let orderBy: string;
          switch (sort) {
            case 'name':
              cursorPredicate =
                '($8::text IS NULL OR (g.display_name, g.id) > ($8::text, $9::uuid))';
              orderBy = 'g.display_name ASC, g.id ASC';
              break;
            case '-name':
              cursorPredicate =
                '($8::text IS NULL OR (g.display_name, g.id) < ($8::text, $9::uuid))';
              orderBy = 'g.display_name DESC, g.id DESC';
              break;
            case 'createdAt':
              cursorPredicate =
                '($8::timestamptz IS NULL OR (g.created_at, g.id) > ($8::timestamptz, $9::uuid))';
              orderBy = 'g.created_at ASC, g.id ASC';
              break;
            case '-createdAt':
              cursorPredicate =
                '($8::timestamptz IS NULL OR (g.created_at, g.id) < ($8::timestamptz, $9::uuid))';
              orderBy = 'g.created_at DESC, g.id DESC';
              break;
          }

          const result = await tx.query<GuestRow>(
            `SELECT ${GUEST_COLUMNS}
               ${GUEST_FROM}
              WHERE g.tenant_id = $1
                AND g.event_id = $2
                AND g.deleted_at IS NULL
                AND ($3::text[] IS NULL OR g.status::text = ANY($3::text[]))
                AND ($4::text[] IS NULL OR EXISTS (
                      SELECT 1 FROM guest_groups fg
                       WHERE fg.id = g.group_id AND fg.tenant_id = g.tenant_id
                         AND lower(fg.name) = ANY($4::text[])))
                AND ($5::uuid[] IS NULL OR EXISTS (
                      SELECT 1 FROM guest_ceremony_access fca
                       WHERE fca.tenant_id = g.tenant_id AND fca.guest_id = g.id
                         AND fca.ceremony_id = ANY($5::uuid[])))
                AND ($6::text IS NULL
                     OR g.display_name ILIKE $6 ESCAPE '\\'
                     OR g.email::text ILIKE $6 ESCAPE '\\'
                     OR ($7::text IS NOT NULL AND g.phone_e164 LIKE $7))
                AND ${cursorPredicate}
              ORDER BY ${orderBy}
              LIMIT $10`,
            params,
          );
          const hasMore = result.rows.length > limit;
          const rows = hasMore ? result.rows.slice(0, limit) : result.rows;
          const ticks = await loadTicks(
            tx,
            tenantId,
            rows.map((row) => row.id),
          );
          const last = rows[rows.length - 1];
          let nextCursor: string | null = null;
          if (hasMore && last !== undefined) {
            nextCursor =
              sort === 'createdAt' || sort === '-createdAt'
                ? encodeCursor(sort, last.created_at.toISOString(), last.id)
                : encodeCursor(sort, last.display_name, last.id);
          }
          return {
            data: rows.map((row) => toGuest(row, ticks.get(row.id) ?? [])),
            page: { nextCursor, hasMore },
          };
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async createGuest(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) throw new AppError('FORBIDDEN');
      try {
        const scope = idempotencyScope('guests.create', actorIdOf(input.actor), input.actor.type);
        const outcome = await withIdempotency(
          db,
          kernelDeps,
          {
            scope,
            key: input.idempotencyKey,
            requestBody: { eventId: input.eventId, ...input.body },
          },
          async (tx) => {
            await applyTenantContext(tx, input.actor);
            const guest = await insertGuest(tx, input, tenantId);
            return { status: 201, body: guest };
          },
        );
        const guest = guestSchema.parse(outcome.responseBody);
        return { guest, etag: guestEtag(guest), replayed: outcome.replayed };
      } catch (error) {
        throw classify(error);
      }
    },

    async updateGuest(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) throw new AppError('FORBIDDEN');
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          await requireEvent(tx, tenantId, input.eventId);
          const existing = await loadGuestRow(tx, tenantId, input.eventId, input.guestId, {
            forUpdate: true,
          });
          if (existing === undefined) throw new AppError('NOT_FOUND');

          const currentTicks = await loadTicks(tx, tenantId, [existing.id]);
          const current = toGuest(existing, currentTicks.get(existing.id) ?? []);
          const currentEtag = guestEtag(current);
          if (!ifMatchMatches(input.ifMatch, currentEtag)) {
            throw new AppError('VERSION_MISMATCH', {
              details: { currentVersion: currentEtag },
            });
          }

          const body = input.body;
          const names =
            body.name === undefined
              ? {
                  displayName: existing.display_name,
                  firstName: existing.first_name,
                  lastName: existing.last_name,
                }
              : splitName(body.name);

          let phone = existing.phone_e164;
          if (body.phone !== undefined) {
            if (body.phone === null) {
              phone = null;
            } else {
              const normalised = normalisePhoneToE164(body.phone);
              if (normalised === null) {
                throw validationField(
                  'phone',
                  'phone is not a valid phone number (default region IN)',
                );
              }
              phone = normalised;
            }
          }

          const email =
            body.email === undefined
              ? existing.email
              : body.email === null
                ? null
                : normaliseEmail(body.email);
          const notes = body.notes === undefined ? existing.notes : body.notes;

          let groupId = existing.group_id;
          if (body.group !== undefined) {
            if (body.group === null) {
              groupId = null;
            } else {
              const group = await resolveGroup(tx, tenantId, input.eventId, body.group);
              groupId = group.groupId;
            }
          }

          if (body.phone !== undefined && phone !== null && phone !== existing.phone_e164) {
            await lockPhoneKey(tx, input.eventId, phone);
            await assertNoPhoneDuplicate(tx, tenantId, input.eventId, phone, input.guestId);
          }
          if (body.name !== undefined || body.group !== undefined) {
            await assertNoNameDuplicate(
              tx,
              tenantId,
              input.eventId,
              names.displayName,
              groupId,
              input.guestId,
            );
          }

          const now = clock.now();
          await withPhoneUniqueMapping(
            tx,
            {
              tenantId,
              eventId: input.eventId,
              phone,
              excludeGuestId: input.guestId,
            },
            () =>
              tx.query(
                `UPDATE guests
                    SET first_name = $4, last_name = $5, display_name = $6, phone_e164 = $7,
                        email = $8, group_id = $9, notes = $10, updated_at = $11
                  WHERE tenant_id = $1 AND event_id = $2 AND id = $3 AND deleted_at IS NULL`,
                [
                  tenantId,
                  input.eventId,
                  input.guestId,
                  names.firstName,
                  names.lastName,
                  names.displayName,
                  phone,
                  email,
                  groupId,
                  notes,
                  now,
                ],
              ),
          );

          const changedFields: string[] = [];
          if (names.displayName !== existing.display_name) changedFields.push('name');
          if (phone !== existing.phone_e164) changedFields.push('phone');
          if ((email ?? null) !== (existing.email ?? null)) changedFields.push('email');
          if ((groupId ?? null) !== (existing.group_id ?? null)) changedFields.push('group');
          if ((notes ?? null) !== (existing.notes ?? null)) changedFields.push('notes');

          await appendOutbox(tx, kernelDeps, {
            tenantId,
            aggregateType: 'guest',
            aggregateId: input.guestId,
            eventType: 'guest.updated',
            eventVersion: 1,
            payload: {
              eventId: input.eventId,
              guestId: input.guestId,
              requestId: input.requestId,
              changedFields,
            },
          });

          const row = await loadGuestRow(tx, tenantId, input.eventId, input.guestId);
          if (row === undefined) throw new AppError('NOT_FOUND');
          const guest = toGuest(row, currentTicks.get(existing.id) ?? []);
          return { guest, etag: guestEtag(guest) };
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async deleteGuest(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) throw new AppError('FORBIDDEN');
      try {
        await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          await requireEvent(tx, tenantId, input.eventId);
          const now = clock.now();
          const updated = await tx.query<{ id: string }>(
            `UPDATE guests
                SET deleted_at = $4, status = 'REMOVED', updated_at = $4
              WHERE tenant_id = $1 AND event_id = $2 AND id = $3 AND deleted_at IS NULL
              RETURNING id`,
            [tenantId, input.eventId, input.guestId, now],
          );
          if (updated.rows.length === 0) throw new AppError('NOT_FOUND');

          // The guest's function ticks go with the soft-deleted guest.
          await tx.query(
            `DELETE FROM guest_ceremony_access WHERE tenant_id = $1 AND guest_id = $2`,
            [tenantId, input.guestId],
          );
          // P6-06: guest delete revokes the active personal link in the same transaction.
          await revokeActiveLinksForGuests(
            tx,
            tenantId,
            input.eventId,
            [input.guestId],
            now,
            input.requestId,
          );
          await appendOutbox(tx, kernelDeps, {
            tenantId,
            aggregateType: 'guest',
            aggregateId: input.guestId,
            eventType: 'guest.removed',
            eventVersion: 1,
            payload: {
              eventId: input.eventId,
              guestId: input.guestId,
              requestId: input.requestId,
            },
          });
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async bulkDeleteGuests(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) throw new AppError('FORBIDDEN');
      try {
        const scope = idempotencyScope(
          'guests.bulk_delete',
          actorIdOf(input.actor),
          input.actor.type,
        );
        const outcome = await withIdempotency(
          db,
          kernelDeps,
          {
            scope,
            key: input.idempotencyKey,
            requestBody: { eventId: input.eventId, guestIds: input.body.guestIds },
          },
          async (tx) => {
            await applyTenantContext(tx, input.actor);
            await requireEvent(tx, tenantId, input.eventId);
            const guestIds = [...new Set(input.body.guestIds)];
            const now = clock.now();
            const updated = await tx.query<{ id: string }>(
              `UPDATE guests
                  SET deleted_at = $4, status = 'REMOVED', updated_at = $4
                WHERE tenant_id = $1 AND event_id = $2
                  AND id = ANY($3::uuid[]) AND deleted_at IS NULL
                RETURNING id`,
              [tenantId, input.eventId, guestIds, now],
            );
            const deletedIds = updated.rows.map((row) => row.id);
            if (deletedIds.length > 0) {
              await tx.query(
                `DELETE FROM guest_ceremony_access
                  WHERE tenant_id = $1 AND guest_id = ANY($2::uuid[])`,
                [tenantId, deletedIds],
              );
              await revokeActiveLinksForGuests(
                tx,
                tenantId,
                input.eventId,
                deletedIds,
                now,
                input.requestId,
              );
              for (const guestId of deletedIds) {
                await appendOutbox(tx, kernelDeps, {
                  tenantId,
                  aggregateType: 'guest',
                  aggregateId: guestId,
                  eventType: 'guest.removed',
                  eventVersion: 1,
                  payload: { eventId: input.eventId, guestId, requestId: input.requestId },
                });
              }
            }
            return { status: 200, body: { deleted: deletedIds.length } };
          },
        );
        const body = outcome.responseBody as { deleted?: unknown };
        const deleted = typeof body.deleted === 'number' ? body.deleted : 0;
        return { deleted, replayed: outcome.replayed };
      } catch (error) {
        throw classify(error);
      }
    },

    async setGuestCeremonies(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) throw new AppError('FORBIDDEN');
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          await requireEvent(tx, tenantId, input.eventId);
          const guest = await loadGuestRow(tx, tenantId, input.eventId, input.guestId, {
            forUpdate: true,
          });
          if (guest === undefined) throw new AppError('NOT_FOUND');

          const ceremonyIds = await assertCeremoniesOnEvent(
            tx,
            tenantId,
            input.eventId,
            input.body.ceremonyIds,
          );

          // Replace the complete tick set: remove rows no longer ticked, insert the new ones.
          await tx.query(
            `DELETE FROM guest_ceremony_access
              WHERE tenant_id = $1 AND guest_id = $2
                AND NOT (ceremony_id = ANY($3::uuid[]))`,
            [tenantId, input.guestId, ceremonyIds],
          );
          for (const ceremonyId of ceremonyIds) {
            await tx.query(
              `INSERT INTO guest_ceremony_access (tenant_id, guest_id, ceremony_id)
               VALUES ($1, $2, $3)
               ON CONFLICT (guest_id, ceremony_id) DO NOTHING`,
              [tenantId, input.guestId, ceremonyId],
            );
          }

          await appendOutbox(tx, kernelDeps, {
            tenantId,
            aggregateType: 'guest',
            aggregateId: input.guestId,
            eventType: 'guest.access_changed',
            eventVersion: 1,
            payload: {
              eventId: input.eventId,
              guestId: input.guestId,
              ceremonyIds,
              requestId: input.requestId,
            },
          });

          return { guestId: input.guestId, ceremonyIds };
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async setGuestsCeremonies(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) throw new AppError('FORBIDDEN');
      try {
        const scope = idempotencyScope(
          'guests.set_ceremonies',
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
            await applyTenantContext(tx, input.actor);
            await requireEvent(tx, tenantId, input.eventId);

            const add = await assertCeremoniesOnEvent(tx, tenantId, input.eventId, input.body.add);
            const remove = await assertCeremoniesOnEvent(
              tx,
              tenantId,
              input.eventId,
              input.body.remove,
            );
            const removeSet = new Set(remove);
            if (add.some((id) => removeSet.has(id))) {
              throw validationField('remove', 'a ceremony id cannot be in both add and remove');
            }

            const guestIds = [...new Set(input.body.guestIds)];
            const targets = await tx.query<{ id: string }>(
              `SELECT id
                 FROM guests
                WHERE tenant_id = $1 AND event_id = $2
                  AND id = ANY($3::uuid[]) AND deleted_at IS NULL
                  FOR UPDATE`,
              [tenantId, input.eventId, guestIds],
            );
            const targetIds = targets.rows.map((row) => row.id);
            const changed = new Set<string>();

            if (targetIds.length > 0 && add.length > 0) {
              const inserted = await tx.query<{ guest_id: string }>(
                `INSERT INTO guest_ceremony_access (tenant_id, guest_id, ceremony_id)
                 SELECT $1, g.guest_id, c.ceremony_id
                   FROM unnest($2::uuid[]) AS g(guest_id)
                  CROSS JOIN unnest($3::uuid[]) AS c(ceremony_id)
                 ON CONFLICT (guest_id, ceremony_id) DO NOTHING
                 RETURNING guest_id`,
                [tenantId, targetIds, add],
              );
              for (const row of inserted.rows) changed.add(row.guest_id);
            }
            if (targetIds.length > 0 && remove.length > 0) {
              const deleted = await tx.query<{ guest_id: string }>(
                `DELETE FROM guest_ceremony_access
                  WHERE tenant_id = $1 AND guest_id = ANY($2::uuid[])
                    AND ceremony_id = ANY($3::uuid[])
                  RETURNING guest_id`,
                [tenantId, targetIds, remove],
              );
              for (const row of deleted.rows) changed.add(row.guest_id);
            }

            for (const guestId of [...changed].sort()) {
              await appendOutbox(tx, kernelDeps, {
                tenantId,
                aggregateType: 'guest',
                aggregateId: guestId,
                eventType: 'guest.access_changed',
                eventVersion: 1,
                payload: { eventId: input.eventId, guestId, requestId: input.requestId },
              });
            }

            return { status: 200, body: { updated: changed.size } };
          },
        );
        const body = outcome.responseBody as { updated?: unknown };
        const updated = typeof body.updated === 'number' ? body.updated : 0;
        return { updated, replayed: outcome.replayed };
      } catch (error) {
        throw classify(error);
      }
    },
  };
}
