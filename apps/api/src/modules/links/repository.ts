import type {
  GenerateLinksRequest,
  GenerateLinksResponse,
  HostLink,
  LinkState,
  PublicLink,
  ResolveLinkResponse,
  RevokeLinkResponse,
  UpdatePublicLinkRequest,
} from '@inv/contracts';
import {
  AppError,
  actorIdOf,
  appendOutbox,
  createIdGenerator,
  generateCapabilityToken,
  hashCapabilityToken,
  idempotencyScope,
  idOf,
  isCapabilityToken,
  withIdempotency,
  withTenantTx,
  type Actor,
  type Clock,
  type IdGenerator,
  type ResourceRef,
  type SecretBox,
  type SqlPool,
  type SqlQueryable,
  type TenantId,
} from '@inv/core';
import { asDependencyError } from '../../runtime/db-errors.ts';

/**
 * The personal-links repository — P6-06 (ENDPOINT_CATALOGUE_R1 §9 lines 153–158, §10 line 171;
 * PHASE6-PLAN §P6-06; FR-INV-01..04, 07, 10; BR-70…78; ADR-002 §1, §5; DATA_MODEL §6).
 *
 * **Tokens** (ADR-002 §1). 128 CSPRNG bits → 22-char base62 (`generateCapabilityToken`,
 * `@inv/core`). The database indexes only `token_hash = SHA-256(token)`; the token itself is
 * stored as AES-256-GCM `token_ciphertext` with key id `token_key_id`, AAD = the guest_link id
 * (SC-42), so the host can re-share a link and the key ring can rotate (RB-06). A ciphertext
 * whose key id is missing from the ring fails loudly; it never silently re-issues a token.
 *
 * **One ACTIVE GUEST link per guest** — the migration-009 partial unique index
 * `guest_links_one_active_per_guest (guest_id) WHERE status = 'ACTIVE' AND kind = 'GUEST'` is
 * the database guarantee. Generation selects only guests without an active link; regenerate
 * supersedes the old row (status SUPERSEDED, superseded_by_id) before inserting the new ACTIVE
 * row in the same transaction.
 *
 * **Pinned invitation version.** Every link pins the event's current
 * `invitations.published_version_id` at creation. Drafts never appear here; a link never moves
 * to a newer version by itself (BR-74; ADR-002 §4: guests see a change only when the host
 * republishes). A link cannot be created while the invitation has no published version —
 * `409 STATE_TRANSITION_INVALID {reason: 'INVITATION_NOT_PUBLISHED'}`.
 *
 * **Lifetime is live** (L-1; DATA_MODEL §5). Nothing is stored: every state view (host link
 * `GET`, resolver) asks the migration-009 `resolve_guest_link(token_hash)` function, which
 * computes `live_until` = end of the local event day (last ceremony, event timezone) + N hours
 * (event override, else the live setting `events.link_lifetime_hours_after_event_day`, else
 * 24). Changing the settings row changes the state immediately with no event write.
 *
 * **States** (ADR-002 §5): REVOKED and SUPERSEDED come from `guest_links.status`; SUSPENDED
 * from `events.status`; ENDED when `now > live_until` or the event is ARCHIVED ("links keep
 * showing the friendly page", catalogue §5); otherwise ACTIVE. The resolver maps them to one
 * 200 shape or four 410 variants (`LINK_REVOKED`, `LINK_SUPERSEDED`, `LINK_EXPIRED`,
 * `EVENT_ENDED`). Unknown OR malformed tokens take the same path — hash, one resolver query,
 * one fixed follow-up query — and answer the uniform `404 NOT_FOUND` (ADR-002 §5).
 *
 * **Access logging.** The decrypted link URL is returned only by `GET …/guests/{guestId}/link`
 * (and the public link by its own endpoint). Each personal-link read appends a `link_events`
 * row `PREVIEW_FETCHED` with `meta { by: 'host' }` — the closest LinkEventType for "the host
 * viewed the link to copy it" — and logs `link.url_read` with the link id and request id,
 * never the token. No list or guest shape carries a token, hash or URL.
 *
 * **Outbox** (MODULE_SPECS §12): `link.created`, `link.revoked`, `link.superseded` on the
 * state changes; `link.opened` on a resolver call for a known ACTIVE or ENDED link (the
 * `links.record-open` handler turns it into `link_events` + `guest_link_stats` — the resolver
 * itself does no open bookkeeping). `link.opened` is routed in worker.json; the other three
 * have no declared route yet, so the relay records the honest unrouted failure and never
 * drops the row (the P5-17/P6-04/P6-05 behaviour).
 *
 * **Bulk generate** (catalogue §9 line 153; QUEUES_AND_JOBS line 70). More than 500 guests to
 * generate returns `202 {generated: 0, jobId}` and enqueues `links.generate-bulk` on the
 * `links` queue with the envelope `{jobVersion: 1, tenantId, causationId: requestId,
 * idempotencyKey: links:<eventId>:<Idempotency-Key>, data: {eventId, guestIds | "all",
 * requestId}}`. The enqueue is at-least-once: the job is idempotent (`job:links.links.generate-
 * bulk` + the one-ACTIVE-link index) and skips guests that already have an active link.
 *
 * Role: `app_api` under migration 009's RLS (`guest_links`, `guest_link_stats`, `link_events`
 * tenant_isolation; `guests`, `invitations`, `events`, `invitation_versions` from 004–008).
 * Every write transaction sets `app.tenant_id` / `app.actor_id` / `app.actor_type`
 * transaction-locally (kernel `withTenantTx` / `withIdempotency`).
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// SC-42: the AES-256-GCM additional authenticated data is the guest_link row id.
const CREATE_LINK_QUOTA_SYNC = 500;

export interface LinkBulkQueue {
  /** Enqueue `links.generate-bulk`; resolves with the BullMQ job id. */
  enqueueGenerateBulk(input: {
    readonly tenantId: string;
    readonly requestId: string;
    readonly idempotencyKey: string;
    readonly eventId: string;
    readonly guestIds: readonly string[] | 'all';
  }): Promise<{ jobId: string }>;
}

export interface LinkLogSink {
  info(
    event: string,
    fields: Readonly<Record<string, string | number | boolean | null | undefined>>,
  ): void;
}

export interface GenerateLinksInput {
  readonly eventId: string;
  readonly body: GenerateLinksRequest;
  readonly actor: Actor;
  readonly requestId: string;
  readonly idempotencyKey: string;
}

export interface GuestLinkInput {
  readonly eventId: string;
  readonly guestId: string;
  readonly actor: Actor;
  readonly requestId: string;
}

export interface RegenerateLinkInput extends GuestLinkInput {
  readonly idempotencyKey: string;
}

export interface PublicLinkInput {
  readonly eventId: string;
  readonly actor: Actor;
  readonly requestId: string;
}

export interface UpdatePublicLinkInput extends PublicLinkInput {
  readonly body: UpdatePublicLinkRequest;
}

export type ResolveLinkResult =
  | { readonly status: 'resolved'; readonly body: ResolveLinkResponse }
  | {
      readonly status: 'inactive';
      readonly errorCode: 'LINK_REVOKED' | 'LINK_SUPERSEDED' | 'LINK_EXPIRED' | 'EVENT_ENDED';
      readonly details: {
        readonly state: Exclude<LinkState, 'ACTIVE'>;
        readonly eventId: string;
        readonly invitationVersionId: string;
        readonly promoPageKey: string | null;
      };
    }
  | { readonly status: 'not_found' };

export interface GenerateLinksResult {
  readonly response: GenerateLinksResponse;
  readonly httpStatus: 201 | 202;
  readonly replayed: boolean;
}

export interface LinksRepository {
  /** Ownership lookup for the six host routes: the parent event, or null when invisible. */
  loadEventResource(eventId: string, actor: Actor): Promise<ResourceRef | null>;
  generateLinks(input: GenerateLinksInput): Promise<GenerateLinksResult>;
  getGuestLink(input: GuestLinkInput): Promise<HostLink>;
  revokeLink(input: GuestLinkInput): Promise<RevokeLinkResponse>;
  regenerateLink(input: RegenerateLinkInput): Promise<{ link: HostLink; replayed: boolean }>;
  getPublicLink(input: PublicLinkInput): Promise<PublicLink>;
  updatePublicLink(input: UpdatePublicLinkInput): Promise<PublicLink>;
  resolveLink(token: string): Promise<ResolveLinkResult>;
}

export interface LinksRepositoryOptions {
  readonly clock: Clock;
  readonly ids?: IdGenerator;
  /** The token key ring (AES-256-GCM, kid prefix, AAD = link id). */
  readonly secretBox: SecretBox;
  /** Guest-site origin; default the ADR-002 Amendment 4 host. */
  readonly inviteBaseUrl?: string;
  /** `links.generate-bulk` producer; null → >500 guests answers 503. */
  readonly bulkQueue?: LinkBulkQueue | null;
  /** Access-log sink for `link.url_read` (never receives the token). */
  readonly logger?: LinkLogSink;
  /** Test seam for token generation (default: CSPRNG 128-bit base62). */
  readonly generateToken?: () => string;
}

interface EventRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly workspace_id: string;
  readonly owner_user_id: string;
  readonly slug: string;
  readonly status: string;
}

interface LinkRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly event_id: string;
  readonly guest_id: string | null;
  readonly kind: string;
  readonly token_hash: Buffer;
  readonly token_ciphertext: Buffer | null;
  readonly token_key_id: string | null;
  readonly pinned_invitation_version_id: string;
  readonly status: 'ACTIVE' | 'REVOKED' | 'SUPERSEDED';
  readonly revoked_at: Date | null;
  readonly created_at: Date;
}

interface ResolveRow {
  readonly link_id: string;
  readonly tenant_id: string;
  readonly event_id: string;
  readonly guest_id: string | null;
  readonly status: string;
  readonly event_status: string;
  readonly live_until: Date;
  readonly pinned_invitation_version_id: string;
}

export const DEFAULT_INVITE_BASE_URL = 'https://invite.invitationhub.store';

function actorTenant(actor: Actor): TenantId | null {
  return actor.type === 'user' ? actor.tenantId : null;
}

function validationField(path: string, issue: string): AppError {
  return new AppError('VALIDATION_FAILED', {
    details: { fields: [{ path, issue, code: 'custom' }] },
  });
}

function transitionInvalid(reason: string, message: string): AppError {
  return new AppError('STATE_TRANSITION_INVALID', { message, details: { reason } });
}

/** Dependency failures become 503; unique/FK races become their answer; everything else 500. */
function classify(error: unknown): unknown {
  if (error instanceof AppError) return error;
  const dependency = asDependencyError(error);
  if (dependency !== undefined) return dependency;
  if (typeof error === 'object' && error !== null) {
    const code = (error as { code?: unknown }).code;
    const constraint = (error as { constraint?: unknown }).constraint;
    if (code === '23505' && constraint === 'guest_links_one_active_per_guest') {
      // A concurrent writer created the guest's active link; the caller may retry.
      return new AppError('CONFLICT', {
        message: 'The guest already has an active link; retry the request',
      });
    }
    if (code === '23503' && constraint === 'guest_links_pinned_invitation_version_id_fkey') {
      return transitionInvalid('INVITATION_NOT_PUBLISHED', 'Publish the invitation before generating links.');
    }
  }
  return error;
}

async function applyTenantContext(tx: SqlQueryable, actor: Actor): Promise<void> {
  await tx.query(
    `SELECT set_config('app.tenant_id', $1, true),
            set_config('app.actor_id', $2, true),
            set_config('app.actor_type', $3, true)`,
    [actorTenant(actor) ?? '', actorIdOf(actor), actor.type],
  );
}

/** The resolver's state vocabulary from the stored status, the event status and live_until. */
export function mapLinkState(
  status: string,
  eventStatus: string,
  liveUntil: Date,
  now: Date,
): LinkState {
  if (status === 'REVOKED') return 'REVOKED';
  if (status === 'SUPERSEDED') return 'SUPERSEDED';
  if (eventStatus === 'SUSPENDED') return 'SUSPENDED';
  if (eventStatus === 'ARCHIVED') return 'ENDED';
  if (now.getTime() > liveUntil.getTime()) return 'ENDED';
  return 'ACTIVE';
}

export type InactiveState = Exclude<LinkState, 'ACTIVE'>;
export type InactiveErrorCode = 'LINK_REVOKED' | 'LINK_SUPERSEDED' | 'LINK_EXPIRED' | 'EVENT_ENDED';

const INACTIVE_CODES: Readonly<Record<InactiveState, InactiveErrorCode>> = {
  REVOKED: 'LINK_REVOKED',
  SUPERSEDED: 'LINK_SUPERSEDED',
  ENDED: 'LINK_EXPIRED',
  SUSPENDED: 'EVENT_ENDED',
};

export function createLinksRepository(
  db: SqlPool,
  options: LinksRepositoryOptions,
): LinksRepository {
  const clock = options.clock;
  const ids = options.ids ?? createIdGenerator(clock);
  const secretBox = options.secretBox;
  const baseUrl = (options.inviteBaseUrl ?? DEFAULT_INVITE_BASE_URL).replace(/\/+$/, '');
  const bulkQueue = options.bulkQueue ?? null;
  const logger = options.logger;
  const generateToken = options.generateToken ?? (() => generateCapabilityToken());
  const kernelDeps = { clock, ids };

  const aadOf = (linkId: string): string => linkId;

  const personalUrl = (slug: string, token: string): string =>
    `${baseUrl}/${encodeURIComponent(slug)}/${token}`;
  const publicUrl = (token: string): string => `${baseUrl}/e/${token}`;

  async function loadEventRow(
    executor: SqlQueryable,
    eventId: string,
    forUpdate = false,
  ): Promise<EventRow | undefined> {
    const result = await executor.query<EventRow>(
      `SELECT id, tenant_id, workspace_id, owner_user_id, slug, status
         FROM events
        WHERE id = $1 AND deleted_at IS NULL${forUpdate ? '\n        FOR UPDATE' : ''}`,
      [eventId],
    );
    return result.rows[0];
  }

  async function requireEvent(
    tx: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
    forUpdate = false,
  ): Promise<EventRow> {
    const event = await loadEventRow(tx, eventId, forUpdate);
    if (event === undefined || event.tenant_id !== tenantId) {
      throw new AppError('NOT_FOUND');
    }
    return event;
  }

  /** The pinned version for a new link: the invitation's current published version, or 409. */
  async function requirePublishedVersion(
    tx: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
  ): Promise<string> {
    const result = await tx.query<{ published_version_id: string | null }>(
      `SELECT published_version_id FROM invitations WHERE tenant_id = $1 AND event_id = $2`,
      [tenantId, eventId],
    );
    const versionId = result.rows[0]?.published_version_id ?? null;
    if (versionId === null) {
      throw transitionInvalid(
        'INVITATION_NOT_PUBLISHED',
        'Publish the invitation before generating links.',
      );
    }
    return versionId;
  }

  function assertEventAllowsLinks(event: EventRow): void {
    if (event.status === 'SUSPENDED') {
      throw transitionInvalid('EVENT_SUSPENDED', 'A suspended event cannot issue links.');
    }
    if (event.status === 'ARCHIVED') {
      throw transitionInvalid('EVENT_ARCHIVED', 'An archived event cannot issue links.');
    }
  }

  async function requireLiveGuest(
    tx: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
    guestId: string,
    forUpdate = false,
  ): Promise<{ id: string; group_id: string | null }> {
    const result = await tx.query<{ id: string; group_id: string | null }>(
      `SELECT id, group_id
         FROM guests
        WHERE tenant_id = $1 AND event_id = $2 AND id = $3 AND deleted_at IS NULL${
          forUpdate ? '\n        FOR UPDATE' : ''
        }`,
      [tenantId, eventId, guestId],
    );
    const row = result.rows[0];
    if (row === undefined) throw new AppError('NOT_FOUND');
    return row;
  }

  async function loadActiveGuestLink(
    tx: SqlQueryable,
    tenantId: TenantId,
    guestId: string,
    forUpdate = false,
  ): Promise<LinkRow | undefined> {
    const result = await tx.query<LinkRow>(
      `SELECT id, tenant_id, event_id, guest_id, kind, token_hash, token_ciphertext,
              token_key_id, pinned_invitation_version_id, status, revoked_at, created_at
         FROM guest_links
        WHERE tenant_id = $1 AND guest_id = $2 AND kind = 'GUEST' AND status = 'ACTIVE'${
          forUpdate ? '\n        FOR UPDATE' : ''
        }`,
      [tenantId, guestId],
    );
    return result.rows[0];
  }

  /** Insert the guest_links row, its CREATED link_events row and the link.created outbox row. */
  async function insertLink(
    tx: SqlQueryable,
    input: {
      readonly tenantId: TenantId;
      readonly eventId: string;
      readonly guestId: string | null;
      readonly groupId: string | null;
      readonly kind: 'GUEST' | 'PUBLIC';
      readonly pinnedInvitationVersionId: string;
      readonly createdBy: string;
      readonly now: Date;
    },
  ): Promise<{ readonly linkId: string; readonly token: string }> {
    const linkId = ids.uuidv7();
    const token = generateToken();
    const tokenHash = hashCapabilityToken(token);
    const { keyId, ciphertext } = secretBox.encrypt(
      Buffer.from(token, 'utf8'),
      aadOf(linkId),
    );

    await tx.query(
      `INSERT INTO guest_links
         (id, tenant_id, event_id, guest_id, group_id, kind, token_hash, token_ciphertext,
          token_key_id, pinned_invitation_version_id, status, created_by, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'ACTIVE', $11, $12)`,
      [
        linkId,
        input.tenantId,
        input.eventId,
        input.guestId,
        input.groupId,
        input.kind,
        tokenHash,
        ciphertext,
        keyId,
        input.pinnedInvitationVersionId,
        input.createdBy,
        input.now,
      ],
    );

    await tx.query(
      `INSERT INTO link_events
         (id, occurred_at, tenant_id, link_id, event_id, guest_id, type, channel, is_bot, meta)
       VALUES ($1, $2, $3, $4, $5, $6, 'CREATED', NULL, false, $7::jsonb)`,
      [
        ids.uuidv7(),
        input.now,
        input.tenantId,
        linkId,
        input.eventId,
        input.guestId,
        JSON.stringify({ kind: input.kind }),
      ],
    );

    await appendOutbox(tx, kernelDeps, {
      tenantId: input.tenantId,
      aggregateType: 'link',
      aggregateId: linkId,
      eventType: 'link.created',
      eventVersion: 1,
      payload: {
        linkId,
        eventId: input.eventId,
        guestId: input.guestId,
        kind: input.kind,
        invitationVersionId: input.pinnedInvitationVersionId,
      },
    });

    return { linkId, token };
  }

  async function appendLinkEvent(
    tx: SqlQueryable,
    input: {
      readonly tenantId: TenantId;
      readonly linkId: string;
      readonly eventId: string;
      readonly guestId: string | null;
      readonly type:
        | 'CREATED'
        | 'SHARED'
        | 'DELIVERED'
        | 'OPENED_FIRST'
        | 'OPENED'
        | 'RSVP_SUBMITTED'
        | 'REVOKED'
        | 'EXPIRED_OPEN'
        | 'PREVIEW_FETCHED';
      readonly occurredAt: Date;
      readonly meta?: Record<string, unknown>;
    },
  ): Promise<void> {
    await tx.query(
      `INSERT INTO link_events
         (id, occurred_at, tenant_id, link_id, event_id, guest_id, type, channel, is_bot, meta)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, false, $8::jsonb)`,
      [
        ids.uuidv7(),
        input.occurredAt,
        input.tenantId,
        input.linkId,
        input.eventId,
        input.guestId,
        input.type,
        input.meta === undefined ? null : JSON.stringify(input.meta),
      ],
    );
  }

  async function resolveByHash(hash: Buffer): Promise<ResolveRow | undefined> {
    const result = await db.query<ResolveRow>(
      `SELECT link_id, tenant_id, event_id, guest_id, status, event_status, live_until,
              pinned_invitation_version_id
         FROM resolve_guest_link($1::bytea)`,
      [hash],
    );
    return result.rows[0];
  }

  async function loadResolveRowByLinkId(
    tx: SqlQueryable,
    tenantId: TenantId,
    linkId: string,
  ): Promise<ResolveRow | undefined> {
    const result = await tx.query<ResolveRow>(
      `SELECT r.link_id, r.tenant_id, r.event_id, r.guest_id, r.status, r.event_status,
              r.live_until, r.pinned_invitation_version_id
         FROM guest_links l
        CROSS JOIN LATERAL resolve_guest_link(l.token_hash) r
        WHERE l.tenant_id = $1 AND l.id = $2`,
      [tenantId, linkId],
    );
    return result.rows[0];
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
            if (event === undefined) return null;
            return {
              type: 'event',
              id: event.id,
              tenantId: idOf<'TenantId'>(event.tenant_id),
              workspaceId: idOf<'WorkspaceId'>(event.workspace_id),
              eventId: idOf<'EventId'>(event.id),
              ownerId: event.owner_user_id,
            } satisfies ResourceRef;
          },
        );
      } catch (error) {
        throw classify(error);
      }
    },

    async generateLinks(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) throw new AppError('FORBIDDEN');
      try {
        const scope = idempotencyScope('links.generate', actorIdOf(input.actor), input.actor.type);
        const outcome = await withIdempotency(
          db,
          kernelDeps,
          {
            scope,
            key: input.idempotencyKey,
            requestBody: { eventId: input.eventId, guestIds: input.body.guestIds ?? null },
          },
          async (tx) => {
            await applyTenantContext(tx, input.actor);
            const event = await requireEvent(tx, tenantId, input.eventId);
            assertEventAllowsLinks(event);
            const publishedVersionId = await requirePublishedVersion(tx, tenantId, input.eventId);
            const now = clock.now();

            let targets: { id: string; group_id: string | null }[];
            let requestedIds: readonly string[] | 'all';

            if (input.body.guestIds !== undefined) {
              const unique = [...new Set(input.body.guestIds)];
              const found = await tx.query<{ id: string; group_id: string | null }>(
                `SELECT id, group_id
                   FROM guests
                  WHERE tenant_id = $1 AND event_id = $2
                    AND id = ANY($3::uuid[]) AND deleted_at IS NULL`,
                [tenantId, input.eventId, unique],
              );
              if (found.rows.length !== unique.length) {
                throw validationField(
                  'guestIds',
                  'every guest id must be a live guest of this event',
                );
              }
              // Never rotate a token that already has an ACTIVE link: those guests are skipped.
              const active = await tx.query<{ guest_id: string }>(
                `SELECT guest_id
                   FROM guest_links
                  WHERE tenant_id = $1 AND event_id = $2
                    AND guest_id = ANY($3::uuid[])
                    AND kind = 'GUEST' AND status = 'ACTIVE'`,
                [tenantId, input.eventId, unique],
              );
              const hasActive = new Set(active.rows.map((row) => row.guest_id));
              const byId = new Map(found.rows.map((row) => [row.id, row]));
              targets = unique
                .filter((id) => !hasActive.has(id))
                .map((id) => {
                  const row = byId.get(id);
                  if (row === undefined) throw new AppError('INTERNAL', { message: 'guest vanished' });
                  return row;
                });
              requestedIds = unique;
            } else {
              const candidates = await tx.query<{ id: string; group_id: string | null }>(
                `SELECT g.id, g.group_id
                   FROM guests g
                  WHERE g.tenant_id = $1 AND g.event_id = $2 AND g.deleted_at IS NULL
                    AND NOT EXISTS (
                      SELECT 1 FROM guest_links l
                       WHERE l.tenant_id = g.tenant_id AND l.guest_id = g.id
                         AND l.kind = 'GUEST' AND l.status = 'ACTIVE')
                  ORDER BY g.created_at ASC, g.id ASC`,
                [tenantId, input.eventId],
              );
              targets = candidates.rows;
              requestedIds = 'all';
            }

            if (targets.length > CREATE_LINK_QUOTA_SYNC) {
              if (bulkQueue === null) {
                throw new AppError('DEPENDENCY_UNAVAILABLE', {
                  message: 'Bulk link generation is unavailable: the links queue is not configured.',
                });
              }
              const { jobId } = await bulkQueue.enqueueGenerateBulk({
                tenantId,
                requestId: input.requestId,
                idempotencyKey: input.idempotencyKey,
                eventId: input.eventId,
                guestIds: requestedIds,
              });
              return { status: 202, body: { generated: 0, jobId } };
            }

            const createdBy = actorIdOf(input.actor);
            for (const target of targets) {
              await insertLink(tx, {
                tenantId,
                eventId: input.eventId,
                guestId: target.id,
                groupId: target.group_id,
                kind: 'GUEST',
                pinnedInvitationVersionId: publishedVersionId,
                createdBy: createdBy,
                now,
              });
            }
            return { status: 201, body: { generated: targets.length } };
          },
        );
        const body = outcome.responseBody as GenerateLinksResponse;
        return {
          response: body,
          httpStatus: outcome.responseStatus === 202 ? 202 : 201,
          replayed: outcome.replayed,
        };
      } catch (error) {
        throw classify(error);
      }
    },

    async getGuestLink(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) throw new AppError('FORBIDDEN');
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          const event = await requireEvent(tx, tenantId, input.eventId);
          await requireLiveGuest(tx, tenantId, input.eventId, input.guestId);

          const latest = await tx.query<LinkRow>(
            `SELECT id, tenant_id, event_id, guest_id, kind, token_hash, token_ciphertext,
                    token_key_id, pinned_invitation_version_id, status, revoked_at, created_at
               FROM guest_links
              WHERE tenant_id = $1 AND event_id = $2 AND guest_id = $3 AND kind = 'GUEST'
              ORDER BY created_at DESC, id DESC
              LIMIT 1`,
            [tenantId, input.eventId, input.guestId],
          );
          const link = latest.rows[0];
          if (link === undefined) throw new AppError('NOT_FOUND');
          if (link.token_ciphertext === null) {
            // DATA_MODEL §6: ciphertext is nulled on guest erasure; the guest itself is live
            // here, so a missing ciphertext is a data fault, never a friendly state.
            throw new AppError('INTERNAL', { message: 'guest link ciphertext is missing' });
          }
          const decrypted = secretBox.decrypt(link.token_ciphertext, aadOf(link.id));
          const token = decrypted.plaintext.toString('utf8');
          if (!isCapabilityToken(token) || !hashCapabilityToken(token).equals(link.token_hash)) {
            throw new AppError('INTERNAL', { message: 'guest link ciphertext does not match its hash' });
          }

          const resolved = await loadResolveRowByLinkId(tx, tenantId, link.id);
          if (resolved === undefined) {
            throw new AppError('INTERNAL', { message: 'resolved link row disappeared' });
          }
          const state = mapLinkState(
            resolved.status,
            resolved.event_status,
            resolved.live_until,
            clock.now(),
          );

          // Access log: link_events row (closest type: PREVIEW_FETCHED, meta.by = host) + log
          // line with the link id and request id — never the token.
          await appendLinkEvent(tx, {
            tenantId,
            linkId: link.id,
            eventId: input.eventId,
            guestId: input.guestId,
            type: 'PREVIEW_FETCHED',
            occurredAt: clock.now(),
            meta: { by: 'host' },
          });
          logger?.info('link.url_read', {
            linkId: link.id,
            eventId: input.eventId,
            guestId: input.guestId,
            requestId: input.requestId,
            actorType: input.actor.type,
          });

          const body: HostLink = {
            linkId: link.id,
            url: personalUrl(event.slug, token),
            state,
            createdAt: link.created_at.toISOString(),
            invitationVersionId: link.pinned_invitation_version_id,
          };
          return body;
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async revokeLink(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) throw new AppError('FORBIDDEN');
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          await requireEvent(tx, tenantId, input.eventId);
          await requireLiveGuest(tx, tenantId, input.eventId, input.guestId, true);
          const now = clock.now();

          const active = await loadActiveGuestLink(tx, tenantId, input.guestId, true);
          if (active !== undefined) {
            await tx.query(
              `UPDATE guest_links
                  SET status = 'REVOKED', revoked_at = $3, revoked_reason = 'HOST_REVOKED'
                WHERE tenant_id = $1 AND id = $2 AND status = 'ACTIVE'`,
              [tenantId, active.id, now],
            );
            await appendLinkEvent(tx, {
              tenantId,
              linkId: active.id,
              eventId: input.eventId,
              guestId: input.guestId,
              type: 'REVOKED',
              occurredAt: now,
              meta: { reason: 'HOST_REVOKED' },
            });
            await appendOutbox(tx, kernelDeps, {
              tenantId,
              aggregateType: 'link',
              aggregateId: active.id,
              eventType: 'link.revoked',
              eventVersion: 1,
              payload: {
                linkId: active.id,
                eventId: input.eventId,
                guestId: input.guestId,
                reason: 'HOST_REVOKED',
                requestId: input.requestId,
              },
            });
            return {
              linkId: active.id,
              state: 'REVOKED',
              revokedAt: now.toISOString(),
            } satisfies RevokeLinkResponse;
          }

          // Nothing active: a previously revoked latest link answers the same 200 (the
          // catalogue marks revoke naturally idempotent); anything else is "no link" → 404.
          const latest = await tx.query<LinkRow>(
            `SELECT id, tenant_id, event_id, guest_id, kind, token_hash, token_ciphertext,
                    token_key_id, pinned_invitation_version_id, status, revoked_at, created_at
               FROM guest_links
              WHERE tenant_id = $1 AND event_id = $2 AND guest_id = $3 AND kind = 'GUEST'
              ORDER BY created_at DESC, id DESC
              LIMIT 1`,
            [tenantId, input.eventId, input.guestId],
          );
          const link = latest.rows[0];
          if (link !== undefined && link.status === 'REVOKED') {
            return {
              linkId: link.id,
              state: 'REVOKED',
              revokedAt: (link.revoked_at ?? link.created_at).toISOString(),
            } satisfies RevokeLinkResponse;
          }
          throw new AppError('NOT_FOUND');
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async regenerateLink(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) throw new AppError('FORBIDDEN');
      try {
        const scope = idempotencyScope(
          'links.regenerate',
          actorIdOf(input.actor),
          input.actor.type,
        );
        const outcome = await withIdempotency(
          db,
          kernelDeps,
          {
            scope,
            key: input.idempotencyKey,
            requestBody: { eventId: input.eventId, guestId: input.guestId },
          },
          async (tx) => {
            await applyTenantContext(tx, input.actor);
            const event = await requireEvent(tx, tenantId, input.eventId);
            assertEventAllowsLinks(event);
            const publishedVersionId = await requirePublishedVersion(tx, tenantId, input.eventId);
            const guest = await requireLiveGuest(tx, tenantId, input.eventId, input.guestId, true);
            const old = await loadActiveGuestLink(tx, tenantId, input.guestId, true);
            const now = clock.now();
            const createdBy = actorIdOf(input.actor);

            // Supersede first: the partial unique index admits only one ACTIVE GUEST link.
            let newLinkId = '';
            if (old !== undefined) {
              newLinkId = ids.uuidv7();
              await tx.query(
                `UPDATE guest_links
                    SET status = 'SUPERSEDED', superseded_by_id = $3,
                        revoked_at = $4, revoked_reason = 'REGENERATED'
                  WHERE tenant_id = $1 AND id = $2 AND status = 'ACTIVE'`,
                [tenantId, old.id, newLinkId, now],
              );
            }
            const linkId = newLinkId;
            if (old === undefined) {
              const created = await insertLink(tx, {
                tenantId,
                eventId: input.eventId,
                guestId: guest.id,
                groupId: guest.group_id,
                kind: 'GUEST',
                pinnedInvitationVersionId: publishedVersionId,
                createdBy,
                now,
              });
              return {
                status: 201,
                body: {
                  linkId: created.linkId,
                  url: personalUrl(event.slug, created.token),
                  state: 'ACTIVE',
                  createdAt: now.toISOString(),
                  invitationVersionId: publishedVersionId,
                },
              };
            }

            // Insert the new row with the id the superseded row already points at.
            const token = generateToken();
            const tokenHash = hashCapabilityToken(token);
            const { keyId, ciphertext } = secretBox.encrypt(
              Buffer.from(token, 'utf8'),
              aadOf(linkId),
            );
            await tx.query(
              `INSERT INTO guest_links
                 (id, tenant_id, event_id, guest_id, group_id, kind, token_hash, token_ciphertext,
                  token_key_id, pinned_invitation_version_id, status, created_by, created_at)
               VALUES ($1, $2, $3, $4, $5, 'GUEST', $6, $7, $8, $9, 'ACTIVE', $10, $11)`,
              [
                linkId,
                tenantId,
                input.eventId,
                guest.id,
                guest.group_id,
                tokenHash,
                ciphertext,
                keyId,
                publishedVersionId,
                createdBy,
                now,
              ],
            );
            await appendLinkEvent(tx, {
              tenantId,
              linkId,
              eventId: input.eventId,
              guestId: guest.id,
              type: 'CREATED',
              occurredAt: now,
              meta: { kind: 'GUEST', regeneratedFrom: old.id },
            });
            await appendOutbox(tx, kernelDeps, {
              tenantId,
              aggregateType: 'link',
              aggregateId: linkId,
              eventType: 'link.created',
              eventVersion: 1,
              payload: {
                linkId,
                eventId: input.eventId,
                guestId: guest.id,
                kind: 'GUEST',
                invitationVersionId: publishedVersionId,
                regeneratedFrom: old.id,
              },
            });
            await appendLinkEvent(tx, {
              tenantId,
              linkId: old.id,
              eventId: input.eventId,
              guestId: guest.id,
              type: 'REVOKED',
              occurredAt: now,
              meta: { reason: 'SUPERSEDED', supersededById: linkId },
            });
            await appendOutbox(tx, kernelDeps, {
              tenantId,
              aggregateType: 'link',
              aggregateId: old.id,
              eventType: 'link.superseded',
              eventVersion: 1,
              payload: {
                linkId: old.id,
                supersededById: linkId,
                eventId: input.eventId,
                guestId: guest.id,
              },
            });
            return {
              status: 201,
              body: {
                linkId,
                url: personalUrl(event.slug, token),
                state: 'ACTIVE',
                createdAt: now.toISOString(),
                invitationVersionId: publishedVersionId,
              },
            };
          },
        );
        const link = outcome.responseBody as HostLink;
        return { link, replayed: outcome.replayed };
      } catch (error) {
        throw classify(error);
      }
    },

    async getPublicLink(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) throw new AppError('FORBIDDEN');
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          await requireEvent(tx, tenantId, input.eventId);
          const result = await tx.query<{ id: string; token_ciphertext: Buffer | null }>(
            `SELECT id, token_ciphertext
               FROM guest_links
              WHERE tenant_id = $1 AND event_id = $2 AND kind = 'PUBLIC' AND status = 'ACTIVE'
              ORDER BY created_at DESC, id DESC
              LIMIT 1`,
            [tenantId, input.eventId],
          );
          const row = result.rows[0];
          if (row === undefined || row.token_ciphertext === null) {
            return { url: null, enabled: false } satisfies PublicLink;
          }
          const token = secretBox.decrypt(row.token_ciphertext, aadOf(row.id)).plaintext.toString('utf8');
          return { url: publicUrl(token), enabled: true } satisfies PublicLink;
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async updatePublicLink(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) throw new AppError('FORBIDDEN');
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          // Lock the event row: two concurrent enable calls create one PUBLIC link, not two.
          const event = await requireEvent(tx, tenantId, input.eventId, true);
          const existing = await tx.query<{ id: string; token_ciphertext: Buffer | null }>(
            `SELECT id, token_ciphertext
               FROM guest_links
              WHERE tenant_id = $1 AND event_id = $2 AND kind = 'PUBLIC' AND status = 'ACTIVE'
              ORDER BY created_at DESC, id DESC
              LIMIT 1`,
            [tenantId, input.eventId],
          );
          const activeRow = existing.rows[0];
          const now = clock.now();

          if (input.body.enabled) {
            if (activeRow !== undefined && activeRow.token_ciphertext !== null) {
              const token = secretBox
                .decrypt(activeRow.token_ciphertext, aadOf(activeRow.id))
                .plaintext.toString('utf8');
              return { url: publicUrl(token), enabled: true } satisfies PublicLink;
            }
            assertEventAllowsLinks(event);
            const publishedVersionId = await requirePublishedVersion(tx, tenantId, input.eventId);
            const created = await insertLink(tx, {
              tenantId,
              eventId: input.eventId,
              guestId: null,
              groupId: null,
              kind: 'PUBLIC',
              pinnedInvitationVersionId: publishedVersionId,
              createdBy: actorIdOf(input.actor),
              now,
            });
            return { url: publicUrl(created.token), enabled: true } satisfies PublicLink;
          }

          if (activeRow !== undefined) {
            await tx.query(
              `UPDATE guest_links
                  SET status = 'REVOKED', revoked_at = $3, revoked_reason = 'HOST_DISABLED'
                WHERE tenant_id = $1 AND id = $2 AND status = 'ACTIVE'`,
              [tenantId, activeRow.id, now],
            );
            await appendLinkEvent(tx, {
              tenantId,
              linkId: activeRow.id,
              eventId: input.eventId,
              guestId: null,
              type: 'REVOKED',
              occurredAt: now,
              meta: { reason: 'HOST_DISABLED', kind: 'PUBLIC' },
            });
            await appendOutbox(tx, kernelDeps, {
              tenantId,
              aggregateType: 'link',
              aggregateId: activeRow.id,
              eventType: 'link.revoked',
              eventVersion: 1,
              payload: {
                linkId: activeRow.id,
                eventId: input.eventId,
                guestId: null,
                kind: 'PUBLIC',
                reason: 'HOST_DISABLED',
                requestId: input.requestId,
              },
            });
          }
          return { url: null, enabled: false } satisfies PublicLink;
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async resolveLink(token) {
      try {
        // The token is hashed whether or not it matches the format (isCapabilityToken below):
        // malformed and unknown tokens take the identical path — one resolver query plus one
        // fixed follow-up query — and answer the uniform 404 with uniform timing (ADR-002 §5).
        const hash = hashCapabilityToken(token);
        const row = await resolveByHash(hash);
        if (row === undefined) {
          await db.query('SELECT 1');
          return { status: 'not_found' };
        }
        const now = clock.now();
        const state = mapLinkState(row.status, row.event_status, row.live_until, now);

        if (state !== 'ACTIVE') {
          const promoPageKey = null; // the growth promo pages arrive with P6-31
          // An ENDED link (lifetime passed / event archived) still counts as an open for the
          // activity log: the resolver appends `link.opened` and `links.record-open` records
          // it as EXPIRED_OPEN when `at > live_until` (DATA_MODEL §6 LinkEventType). Revoked,
          // superseded and suspended links are not opens of a page.
          if (state === 'ENDED') {
            await appendOutbox(db, kernelDeps, {
              tenantId: idOf<'TenantId'>(row.tenant_id),
              aggregateType: 'link',
              aggregateId: row.link_id,
              eventType: 'link.opened',
              eventVersion: 1,
              payload: { linkId: row.link_id, at: now.toISOString(), uaClass: null },
            });
          }
          return {
            status: 'inactive',
            errorCode: INACTIVE_CODES[state],
            details: {
              state,
              eventId: row.event_id,
              invitationVersionId: row.pinned_invitation_version_id,
              promoPageKey,
            },
          };
        }

        const tenantId = idOf<'TenantId'>(row.tenant_id);
        const followUp = await withTenantTx(
          db,
          { tenantId, actor: { type: 'system', job: 'service:link.resolve' }, clock },
          async (tx) => {
            const eventResult = await tx.query<{ title: string; language: string }>(
              `SELECT title, language FROM events WHERE tenant_id = $1 AND id = $2`,
              [tenantId, row.event_id],
            );
            const event = eventResult.rows[0];
            let guest: { first_name: string; locale: string } | undefined;
            if (row.guest_id !== null) {
              const guestResult = await tx.query<{ first_name: string; locale: string }>(
                `SELECT first_name, locale FROM guests
                  WHERE tenant_id = $1 AND event_id = $2 AND id = $3`,
                [tenantId, row.event_id, row.guest_id],
              );
              guest = guestResult.rows[0];
            }
            return { event, guest };
          },
        );
        if (followUp.event === undefined) {
          // The link row resolved but its event is gone (hard deleted out of band): treat as
          // unknown rather than leaking a half-answer.
          return { status: 'not_found' };
        }

        // `link.opened` (QUEUES_AND_JOBS line 71 → links.record-open): the resolver records
        // the open attempt; the worker owns link_events + guest_link_stats. Minimal payload —
        // linkId + time; there is no user agent class at this boundary (nullable).
        await appendOutbox(db, kernelDeps, {
          tenantId,
          aggregateType: 'link',
          aggregateId: row.link_id,
          eventType: 'link.opened',
          eventVersion: 1,
          payload: { linkId: row.link_id, at: now.toISOString(), uaClass: null },
        });

        const body: ResolveLinkResponse = {
          state: 'ACTIVE',
          eventId: row.event_id,
          invitationVersionId: row.pinned_invitation_version_id,
          og: {
            firstName: followUp.guest?.first_name ?? null,
            eventTitle: followUp.event.title,
            imageUrl: null,
            brandLine: null,
          },
          locale: followUp.guest?.locale ?? followUp.event.language,
          promoPageKey: null,
        };
        return { status: 'resolved', body };
      } catch (error) {
        throw classify(error);
      }
    },
  };
}
