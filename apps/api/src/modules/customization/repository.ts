import {
  invitationDraftSchema,
  invitationStateSchema,
  invitationVersionPublishedPayloadSchema,
  publishInvitationResponseSchema,
  type InvitationDraft,
  type InvitationRevision,
  type InvitationRevisionListResponse,
  type InvitationState,
  type ListInvitationRevisionsQuery,
  type PublishDiffSummary,
  type PublishInvitationRequest,
  type PublishInvitationResponse,
} from '@inv/contracts';
import {
  AppError,
  actorIdOf,
  actorRealm,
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
  type RequestContext,
  type ResourceRef,
  type SqlPool,
  type SqlQueryable,
  type TenantId,
} from '@inv/core';
import {
  applyHostEdit,
  createHostDraft,
  etagForRevision,
  hostContentSchema,
  templateDataSchemaSchema,
  templateManifestSchema,
  validateHostContent,
  type HostContent,
  type HostDraft,
  type TemplateManifest,
  type TemplatePackage,
  type ValidationIssue,
} from '@inv/template-runtime';
import { asDependencyError } from '../../runtime/db-errors.ts';
import { checkTemplateLicense, TEMPLATE_LICENSE_KIND } from '../entitlements/service.ts';
import { readEventPublishState, transitionEventToPublishedInTx } from '../events/repository.ts';
import { assertExternalLinksAllowed } from './links.ts';

/**
 * The customization module's repository (P6-04; MODULE_SPECS §10 "customization";
 * ENDPOINT_CATALOGUE_R1 §6 lines 111–116; PHASE6-PLAN §P6-04; FR-CUST-01, 03, 04, 05, 09;
 * FR-REN-07; DATA_MODEL §5 `invitations`, `invitation_drafts`, `invitation_versions`).
 *
 * Every query runs as `app_api` inside a transaction whose `app.tenant_id` / `app.actor_id` /
 * `app.actor_type` are set transaction-locally (kernel `withTenantTx` / `withIdempotency`) —
 * the migration-007 `tenant_isolation` policies are the second line behind the policy engine.
 *
 * What `app_api` holds after migration 007 (least privilege): `invitations` SELECT/INSERT/
 * UPDATE · `invitation_drafts` SELECT/INSERT/UPDATE · `invitation_versions` **SELECT, INSERT
 * only** (immutable by privilege — no UPDATE, no DELETE) · `entitlements` SELECT (read via
 * the entitlements module service, ADR-004 §3) · `templates` / `template_versions` SELECT
 * (the pinned version's `manifest` + `data_schema` for the engine validator).
 *
 * **The draft and its revisions (an honest reading of the schema).** MODULE_SPECS §10 errata
 * records that "revisions are `invitation_drafts` and `invitation_versions`" — the schema has
 * no `invitation_revisions` table (DATA_MODEL §5; a new table needs a ruling). So the
 * revision history this module exposes is: the current autosave state (the one
 * `invitation_drafts` row, `kind: 'DRAFT'`) plus every immutable published snapshot
 * (`invitation_versions`, `kind: 'PUBLISHED'`). `restore` from a published version writes the
 * version's content into the draft and bumps the draft revision ("restore creates new draft",
 * FR-CUST-04) — the snapshot is never mutated. FR-CUST-04's "each save = revision" is
 * realised as the draft's monotonic `lock_version` / ETag `"rev-<n>"`; a per-save snapshot
 * table for the full "last 100 checkpoints" retention is recorded on the card as a gap for
 * ih-architect.
 *
 * **Creation.** `POST /v1/events` with the additive optional `templateId?` calls
 * `bindInvitationForEvent` inside the event-create transaction: an `invitations` row bound to
 * the template and an **empty** `invitation_drafts` row (`content = {}`, `lock_version = 0`,
 * ETag `"rev-0"`) pinned to the template's current version. The host content requires the
 * couple names, the venue and the functions, so a real first draft cannot be fabricated from
 * event data alone: the first `PUT` carries the full draft (the catalogue's "Full draft"),
 * validated by the engine's `createHostDraft` / `validateHostContent`, and every later
 * autosave is the engine's `applyHostEdit` patch. No content is invented server-side.
 *
 * **Optimistic concurrency (FR-CUST-09).** The draft's strong ETag is the engine's
 * `etagForRevision(invitation_drafts.lock_version)` — `"rev-<n>"`. Every write locks the
 * invitation row then the draft row (`SELECT … FOR UPDATE`) before comparing `If-Match`, so
 * two writers with the same `If-Match` serialise: exactly one 200 and one
 * `412 VERSION_MISMATCH` with `details.currentVersion` (proven on real PostgreSQL).
 *
 * **Publish (FR-CUST-05, FR-REN-07).** `POST …/publish` (`K`) runs through the kernel
 * idempotency store: entitlement check (`403 ENTITLEMENT_REQUIRED`) → engine validation
 * (`422 PUBLISH_VALIDATION_FAILED`) → external-link allow-list (`422 LINK_NOT_ALLOWED`) →
 * event DRAFT → PUBLISHED (the events module's service) → one immutable
 * `invitation_versions` row (`version_no = max + 1`, `content_hash` = SHA-256 of the
 * canonical content) → `invitations.published_version_id` + `lock_version` → the
 * `invitation.version_published` outbox row — all in **one transaction**, so a crash leaves
 * neither a version without its event nor an event without its version. A replay with the
 * same key returns the stored body (`Idempotent-Replayed: true`); the same key with a
 * different body is `409 IDEMPOTENCY_KEY_REUSED`.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface BindInvitationInput {
  readonly tenantId: TenantId;
  readonly workspaceId: string;
  readonly eventId: string;
  readonly templateId: string;
  readonly actor: Actor;
  readonly now: Date;
}

export interface SaveDraftInput {
  readonly eventId: string;
  readonly body: Record<string, unknown>;
  readonly ifMatch: string;
  readonly actor: Actor;
  readonly requestId: string;
}

export interface SaveDraftResult {
  readonly draft: InvitationDraft;
  readonly etag: string;
}

export interface RestoreRevisionInput {
  readonly eventId: string;
  readonly revisionId: string;
  readonly actor: Actor;
  readonly requestId: string;
  readonly idempotencyKey: string;
}

export interface RestoreRevisionResult {
  readonly draft: InvitationDraft;
  readonly etag: string;
  readonly replayed: boolean;
}

export interface PublishInvitationInput {
  readonly eventId: string;
  readonly body: PublishInvitationRequest;
  readonly actor: Actor;
  readonly requestId: string;
  readonly idempotencyKey: string;
}

export interface PublishInvitationResult {
  readonly response: PublishInvitationResponse;
  readonly replayed: boolean;
}

export interface CustomizationRepository {
  /** Called by the events module inside the `POST /v1/events` transaction (P6-04). */
  bindInvitationForEvent(tx: SqlQueryable, input: BindInvitationInput): Promise<void>;
  /** `GET …/invitation/draft`; `null` when the event has no invitation. */
  getDraft(input: { eventId: string; actor: Actor }): Promise<InvitationDraft | null>;
  /** `PUT …/invitation/draft` (`If-Match`). */
  saveDraft(input: SaveDraftInput): Promise<SaveDraftResult>;
  /** `GET …/invitation/revisions`; `null` when the event has no invitation. */
  listRevisions(input: {
    eventId: string;
    actor: Actor;
    query: ListInvitationRevisionsQuery;
  }): Promise<InvitationRevisionListResponse | null>;
  /** `POST …/invitation/revisions/{revisionId}/restore` (`K`). */
  restoreRevision(input: RestoreRevisionInput): Promise<RestoreRevisionResult>;
  /** `POST …/invitation/publish` (`K`). */
  publish(input: PublishInvitationInput): Promise<PublishInvitationResult>;
  /** `POST …/invitation/unpublish` (naturally idempotent). */
  unpublish(input: { eventId: string; actor: Actor; requestId: string }): Promise<InvitationState>;
}

interface InvitationRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly event_id: string;
  readonly template_id: string;
  readonly published_version_id: string | null;
  readonly lock_version: number;
}

interface DraftRow {
  readonly id: string;
  readonly invitation_id: string;
  readonly base_version_id: string | null;
  readonly template_version_id: string;
  readonly content: unknown;
  readonly lock_version: number;
  readonly updated_by: string;
  readonly updated_at: Date;
}

interface TemplateVersionRow {
  readonly id: string;
  readonly template_id: string;
  readonly semver: string;
  readonly manifest: unknown;
  readonly data_schema: unknown;
}

interface VersionRow {
  readonly id: string;
  readonly invitation_id: string;
  readonly version_no: number;
  readonly template_version_id: string;
  readonly content: unknown;
  readonly content_hash: string;
  readonly published_by: string;
  readonly published_at: Date;
  readonly restored_from_version_id: string | null;
}

interface RevisionRow {
  readonly id: string;
  readonly kind: 'PUBLISHED' | 'DRAFT';
  readonly version_no: number | null;
  readonly draft_version: number | null;
  readonly template_version_id: string;
  readonly content_hash: string | null;
  readonly content: unknown;
  readonly created_at: Date;
  readonly created_by: string;
  readonly restored_from_version_id: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function actorTenant(actor: Actor): TenantId | null {
  return actor.type === 'user' ? actor.tenantId : null;
}

function requireUserActor(actor: Actor): { tenantId: TenantId; userId: string } {
  if (actor.type !== 'user') {
    throw new AppError('FORBIDDEN');
  }
  return { tenantId: actor.tenantId, userId: actor.userId };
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

/** Engine issues (`@inv/template-runtime` `ValidationIssue`) as API_CONVENTIONS §5 fields. */
function validationFields(issues: readonly ValidationIssue[]): AppError {
  return new AppError('VALIDATION_FAILED', {
    details: {
      fields: issues.map((issue) => ({ path: issue.path, issue: issue.message, code: issue.code })),
    },
  });
}

function publishValidationFailure(issues: readonly ValidationIssue[]): AppError {
  return new AppError('PUBLISH_VALIDATION_FAILED', {
    details: {
      fields: issues.map((issue) => ({ path: issue.path, issue: issue.message, code: issue.code })),
    },
  });
}

/** The engine's `If-Match` rule: trim, then the value must equal `"rev-<n>"` exactly. */
function ifMatchEquals(ifMatch: string, currentEtag: string): boolean {
  return ifMatch.trim() === currentEtag;
}

/** Dependency failures become 503 (API_CONVENTIONS §5); unique/FK races become their answer. */
function classify(error: unknown): unknown {
  if (error instanceof AppError) return error;
  const dependency = asDependencyError(error);
  if (dependency !== undefined) return dependency;
  if (typeof error === 'object' && error !== null) {
    const code = (error as { code?: unknown }).code;
    if (code === '23505') return new AppError('VERSION_MISMATCH');
  }
  return error;
}

function buildTemplatePackage(row: TemplateVersionRow): TemplatePackage {
  const manifest = templateManifestSchema.safeParse(row.manifest);
  if (!manifest.success) {
    throw new AppError('INTERNAL', {
      message: `template_versions.manifest (${row.id}) is not a valid template manifest`,
    });
  }
  const dataSchema = templateDataSchemaSchema.safeParse(row.data_schema);
  if (!dataSchema.success) {
    throw new AppError('INTERNAL', {
      message: `template_versions.data_schema (${row.id}) is not a valid template data schema`,
    });
  }
  // `strings` is not needed by validateHostContent / applyHostEdit (labels are the renderer's
  // business and live in the template package file); the engine's host-content functions read
  // `manifest` + `dataSchema` only.
  return { manifest: manifest.data, dataSchema: dataSchema.data, strings: {} };
}

function assetsOf(manifest: TemplateManifest): InvitationDraft['assets'] {
  return manifest.assets.map((asset) => ({
    assetId: asset.id,
    kind: asset.kind,
    contentHash: asset.contentHash,
    mime: asset.mime,
    bytes: asset.bytes,
    ...(asset.role === undefined ? {} : { role: asset.role }),
    ...(asset.part === undefined ? {} : { part: asset.part }),
    ...(asset.ceremonyKind === undefined ? {} : { ceremonyKind: asset.ceremonyKind }),
  }));
}

function draftView(params: {
  readonly invitationId: string;
  readonly templateVersionId: string;
  readonly content: unknown;
  readonly lockVersion: number;
  readonly pkg: TemplatePackage;
}): InvitationDraft {
  const content = isRecord(params.content) ? params.content : {};
  const variationRaw = content['variation'];
  const variation =
    typeof variationRaw === 'string' && variationRaw.length > 0
      ? variationRaw
      : params.pkg.manifest.defaultVariation;
  return {
    invitationId: params.invitationId,
    draftVersion: params.lockVersion,
    templateVersionId: params.templateVersionId,
    variation,
    content,
    assets: assetsOf(params.pkg.manifest),
    etag: etagForRevision(params.lockVersion),
  };
}

interface RevisionCursor {
  readonly createdAt: Date;
  readonly id: string;
}

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ c: createdAt.toISOString(), i: id }), 'utf8').toString(
    'base64url',
  );
}

function decodeCursor(raw: string): RevisionCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    throw validationField('cursor', 'cursor is not valid');
  }
  if (!isRecord(parsed)) {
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

function jsonEqual(left: unknown, right: unknown): boolean {
  const l = left === undefined ? null : left;
  const r = right === undefined ? null : right;
  return canonicalJson(l) === canonicalJson(r);
}

/** Dotted content paths that differ between two host contents (arrays compare wholesale). */
export function changedContentPaths(previous: unknown, next: unknown): string[] {
  const paths: string[] = [];
  const walk = (left: unknown, right: unknown, path: string): void => {
    if (jsonEqual(left, right)) return;
    if (isRecord(left) && isRecord(right)) {
      const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
      for (const key of [...keys].sort()) {
        walk(left[key], right[key], path === '' ? key : `${path}.${key}`);
      }
      return;
    }
    if (path.length > 0) paths.push(path);
  };
  walk(previous, next, '');
  return paths;
}

export interface CustomizationRepositoryOptions {
  readonly clock: Clock;
  readonly ids?: IdGenerator;
}

export function createCustomizationRepository(
  db: SqlPool,
  options: CustomizationRepositoryOptions,
): CustomizationRepository {
  const clock = options.clock;
  const ids = options.ids ?? createIdGenerator(clock);
  const kernelDeps = { clock, ids };

  async function loadInvitation(
    tx: SqlQueryable,
    tenantId: TenantId,
    eventId: string,
    forUpdate: boolean,
  ): Promise<InvitationRow | undefined> {
    const result = await tx.query<InvitationRow>(
      `SELECT id, tenant_id, event_id, template_id, published_version_id, lock_version
         FROM invitations
        WHERE event_id = $1 AND tenant_id = $2 AND deleted_at IS NULL
        ${forUpdate ? 'FOR UPDATE' : ''}`,
      [eventId, tenantId],
    );
    return result.rows[0];
  }

  async function loadDraft(
    tx: SqlQueryable,
    tenantId: TenantId,
    invitationId: string,
    forUpdate: boolean,
  ): Promise<DraftRow | undefined> {
    const result = await tx.query<DraftRow>(
      `SELECT id, invitation_id, base_version_id, template_version_id, content, lock_version,
              updated_by, updated_at
         FROM invitation_drafts
        WHERE invitation_id = $1 AND tenant_id = $2
        ${forUpdate ? 'FOR UPDATE' : ''}`,
      [invitationId, tenantId],
    );
    return result.rows[0];
  }

  async function loadTemplateVersion(
    tx: SqlQueryable,
    templateVersionId: string,
    templateId: string,
  ): Promise<TemplateVersionRow | undefined> {
    const result = await tx.query<TemplateVersionRow>(
      `SELECT id, template_id, semver, manifest, data_schema
         FROM template_versions
        WHERE id = $1 AND template_id = $2`,
      [templateVersionId, templateId],
    );
    return result.rows[0];
  }

  async function requireTemplatePackage(
    tx: SqlQueryable,
    templateVersionId: string,
    templateId: string,
  ): Promise<TemplatePackage> {
    const row = await loadTemplateVersion(tx, templateVersionId, templateId);
    if (row === undefined) {
      throw new AppError('INTERNAL', {
        message: `template_versions row ${templateVersionId} for template ${templateId} is missing`,
      });
    }
    return buildTemplatePackage(row);
  }

  async function loadVersion(
    tx: SqlQueryable,
    tenantId: TenantId,
    invitationId: string,
    versionId: string,
  ): Promise<VersionRow | undefined> {
    const result = await tx.query<VersionRow>(
      `SELECT id, invitation_id, version_no, template_version_id, content, content_hash,
              published_by, published_at, restored_from_version_id
         FROM invitation_versions
        WHERE id = $1 AND invitation_id = $2 AND tenant_id = $3`,
      [versionId, invitationId, tenantId],
    );
    return result.rows[0];
  }

  function requestContextFor(actor: Actor, tenantId: TenantId, requestId: string): RequestContext {
    return {
      requestId,
      traceId: '',
      realm: actorRealm(actor),
      actor,
      tenantId,
      locale: 'en-IN',
      clock,
    };
  }

  function eventResourceOf(
    tenantId: TenantId,
    workspaceId: string,
    eventId: string,
    ownerUserId: string,
  ): ResourceRef {
    return {
      type: 'event',
      id: eventId,
      tenantId,
      workspaceId: idOf<'WorkspaceId'>(workspaceId),
      eventId: idOf<'EventId'>(eventId),
      ownerId: ownerUserId,
    };
  }

  return {
    async bindInvitationForEvent(tx, input) {
      if (input.actor.type !== 'user') {
        throw new AppError('FORBIDDEN');
      }
      const template = await tx.query<{
        id: string;
        status: string;
        current_version_id: string | null;
      }>(`SELECT id, status, current_version_id FROM templates WHERE id = $1`, [input.templateId]);
      const templateRow = template.rows[0];
      if (templateRow === undefined) {
        throw validationField('templateId', 'unknown template');
      }
      if (templateRow.status !== 'PUBLISHED') {
        throw validationField('templateId', 'template is not published');
      }
      if (templateRow.current_version_id === null) {
        throw validationField('templateId', 'template has no published version');
      }
      const version = await tx.query<{ id: string }>(
        `SELECT id FROM template_versions WHERE id = $1 AND template_id = $2`,
        [templateRow.current_version_id, input.templateId],
      );
      if (version.rows[0] === undefined) {
        throw validationField('templateId', 'template current version is missing');
      }

      const invitationId = ids.uuidv7();
      await tx.query(
        `INSERT INTO invitations
           (id, tenant_id, event_id, template_id, lock_version, created_at, updated_at)
         VALUES ($1, $2, $3, $4, 0, $5, $5)`,
        [invitationId, input.tenantId, input.eventId, input.templateId, input.now],
      );
      // The working copy starts empty: host content needs the couple names / venue / functions
      // the host supplies on the first save (no content is fabricated here).
      await tx.query(
        `INSERT INTO invitation_drafts
           (id, tenant_id, invitation_id, base_version_id, template_version_id, content,
            lock_version, updated_by, updated_at)
         VALUES ($1, $2, $3, NULL, $4, '{}'::jsonb, 0, $5, $6)`,
        [
          ids.uuidv7(),
          input.tenantId,
          invitationId,
          templateRow.current_version_id,
          input.actor.userId,
          input.now,
        ],
      );
    },

    async getDraft(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null || !UUID_RE.test(input.eventId)) return null;
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          const invitation = await loadInvitation(tx, tenantId, input.eventId, false);
          if (invitation === undefined) return null;
          const draft = await loadDraft(tx, tenantId, invitation.id, false);
          if (draft === undefined) {
            throw new AppError('INTERNAL', { message: 'invitation has no draft row' });
          }
          const pkg = await requireTemplatePackage(
            tx,
            draft.template_version_id,
            invitation.template_id,
          );
          return draftView({
            invitationId: invitation.id,
            templateVersionId: draft.template_version_id,
            content: draft.content,
            lockVersion: draft.lock_version,
            pkg,
          });
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async saveDraft(input) {
      const { tenantId, userId } = requireUserActor(input.actor);
      if (!UUID_RE.test(input.eventId)) {
        throw new AppError('NOT_FOUND');
      }
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          // Lock order invitation → draft (the same order publish and restore take).
          const invitation = await loadInvitation(tx, tenantId, input.eventId, true);
          if (invitation === undefined) {
            throw new AppError('NOT_FOUND');
          }
          const draft = await loadDraft(tx, tenantId, invitation.id, true);
          if (draft === undefined) {
            throw new AppError('INTERNAL', { message: 'invitation has no draft row' });
          }
          const pkg = await requireTemplatePackage(
            tx,
            draft.template_version_id,
            invitation.template_id,
          );
          const now = clock.now();

          // The body is either the catalogue's full draft (ENDPOINT_CATALOGUE_R1 §6 line 112:
          // "Full draft (validated against the template's field schema)") or the engine's
          // host-content patch (`hostContentPatchSchema`: objects merge, arrays replace,
          // unknown keys rejected). A full draft is recognised by its content-only members
          // `schemaVersion` / `templateId` (a GET `content` copy carries both; a patch schema
          // rejects them); the empty working copy always takes the full-draft path. Both
          // paths end in the engine's `validateHostContent` against the pinned template.
          const isFullDraft =
            isRecord(input.body) && ('schemaVersion' in input.body || 'templateId' in input.body);
          const draftIsEmpty =
            draft.lock_version === 0 &&
            isRecord(draft.content) &&
            Object.keys(draft.content).length === 0;

          if (draftIsEmpty || isFullDraft) {
            const currentEtag = etagForRevision(draft.lock_version);
            if (!ifMatchEquals(input.ifMatch, currentEtag)) {
              throw new AppError('VERSION_MISMATCH', {
                details: { currentVersion: currentEtag },
              });
            }
            const candidate = {
              schemaVersion: '0',
              templateId: pkg.manifest.id,
              ...input.body,
            };
            const created = createHostDraft(pkg, candidate);
            if (!created.ok) {
              throw validationFields(created.issues);
            }
            await assertExternalLinksAllowed(tx, created.draft.content);
            const nextRevision = draft.lock_version + 1;
            const updated = await tx.query<{ lock_version: number }>(
              `UPDATE invitation_drafts
                    SET content = $3::jsonb, lock_version = $4, updated_by = $5, updated_at = $6
                  WHERE tenant_id = $1 AND id = $2 AND lock_version = $7
                  RETURNING lock_version`,
              [
                tenantId,
                draft.id,
                JSON.stringify(created.draft.content),
                nextRevision,
                userId,
                now,
                draft.lock_version,
              ],
            );
            if (updated.rows.length === 0) {
              throw new AppError('VERSION_MISMATCH', {
                details: { currentVersion: currentEtag },
              });
            }
            const view = draftView({
              invitationId: invitation.id,
              templateVersionId: draft.template_version_id,
              content: created.draft.content,
              lockVersion: nextRevision,
              pkg,
            });
            return { draft: view, etag: view.etag };
          }

          // Every later autosave: the engine's `applyHostEdit` — If-Match check, patch
          // merge (`hostContentPatchSchema`) and validation against the pinned template.
          const parsedContent = hostContentSchema.safeParse(draft.content);
          if (!parsedContent.success) {
            throw new AppError('INTERNAL', {
              message: 'stored invitation draft content is not valid host content',
            });
          }
          const hostDraft: HostDraft = {
            templateId: pkg.manifest.id,
            templateVersion: pkg.manifest.version,
            revision: draft.lock_version,
            content: parsedContent.data,
          };
          const result = applyHostEdit({
            template: pkg,
            draft: hostDraft,
            ifMatch: input.ifMatch,
            patch: input.body,
          });
          if (!result.ok) {
            if (result.code === 'VERSION_MISMATCH') {
              throw new AppError('VERSION_MISMATCH', {
                details: { currentVersion: result.currentVersion },
              });
            }
            throw validationFields(result.issues);
          }
          await assertExternalLinksAllowed(tx, result.draft.content);
          const updated = await tx.query<{ lock_version: number }>(
            `UPDATE invitation_drafts
                  SET content = $3::jsonb, lock_version = $4, updated_by = $5, updated_at = $6
                WHERE tenant_id = $1 AND id = $2 AND lock_version = $7
                RETURNING lock_version`,
            [
              tenantId,
              draft.id,
              JSON.stringify(result.draft.content),
              result.draft.revision,
              userId,
              now,
              draft.lock_version,
            ],
          );
          if (updated.rows.length === 0) {
            throw new AppError('VERSION_MISMATCH', {
              details: { currentVersion: etagForRevision(draft.lock_version) },
            });
          }
          const view = draftView({
            invitationId: invitation.id,
            templateVersionId: draft.template_version_id,
            content: result.draft.content,
            lockVersion: result.draft.revision,
            pkg,
          });
          return { draft: view, etag: result.etag };
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async listRevisions(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null || !UUID_RE.test(input.eventId)) return null;
      const limit = input.query.limit ?? 50;
      const cursor = input.query.cursor === undefined ? null : decodeCursor(input.query.cursor);
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          const invitation = await loadInvitation(tx, tenantId, input.eventId, false);
          if (invitation === undefined) return null;
          const result = await tx.query<RevisionRow>(
            `SELECT r.id, r.kind, r.version_no, r.draft_version, r.template_version_id,
                    r.content_hash, r.content, r.created_at, r.created_by,
                    r.restored_from_version_id
               FROM (
                 SELECT v.id, 'PUBLISHED'::text AS kind, v.version_no,
                        NULL::int AS draft_version, v.template_version_id,
                        v.content_hash, NULL::jsonb AS content, v.published_at AS created_at,
                        v.published_by AS created_by, v.restored_from_version_id
                   FROM invitation_versions v
                  WHERE v.tenant_id = $1 AND v.invitation_id = $2
                 UNION ALL
                 SELECT d.id, 'DRAFT'::text AS kind, NULL::int AS version_no,
                        d.lock_version AS draft_version, d.template_version_id,
                        NULL::text AS content_hash, d.content, d.updated_at AS created_at,
                        d.updated_by AS created_by, NULL::uuid AS restored_from_version_id
                   FROM invitation_drafts d
                  WHERE d.tenant_id = $1 AND d.invitation_id = $2
               ) r
              WHERE ($3::timestamptz IS NULL OR (r.created_at, r.id) < ($3::timestamptz, $4::uuid))
              ORDER BY r.created_at DESC, r.id DESC
              LIMIT $5`,
            [
              tenantId,
              invitation.id,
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
          const data: InvitationRevision[] = rows.map((row) => ({
            revisionId: row.id,
            kind: row.kind,
            versionNo: row.kind === 'PUBLISHED' ? row.version_no : null,
            draftVersion: row.kind === 'DRAFT' ? row.draft_version : null,
            templateVersionId: row.template_version_id,
            contentHash:
              row.content_hash ??
              sha256Hex(canonicalJson(isRecord(row.content) ? row.content : {})),
            createdAt: row.created_at.toISOString(),
            createdBy: row.created_by,
            restoredFromVersionId: row.restored_from_version_id,
          }));
          return { data, page: { nextCursor, hasMore } };
        });
      } catch (error) {
        throw classify(error);
      }
    },

    async restoreRevision(input) {
      const { tenantId, userId } = requireUserActor(input.actor);
      try {
        const scope = idempotencyScope('invitation.restore', userId, input.actor.type);
        const outcome = await withIdempotency(
          db,
          kernelDeps,
          {
            scope,
            key: input.idempotencyKey,
            requestBody: { eventId: input.eventId, revisionId: input.revisionId },
          },
          async (tx) => {
            await applyTenantContext(tx, input.actor);
            if (!UUID_RE.test(input.eventId)) {
              throw new AppError('NOT_FOUND');
            }
            const invitation = await loadInvitation(tx, tenantId, input.eventId, true);
            if (invitation === undefined) {
              throw new AppError('NOT_FOUND');
            }
            const draft = await loadDraft(tx, tenantId, invitation.id, true);
            if (draft === undefined) {
              throw new AppError('INTERNAL', { message: 'invitation has no draft row' });
            }
            if (!UUID_RE.test(input.revisionId)) {
              throw new AppError('NOT_FOUND');
            }

            const version = await loadVersion(tx, tenantId, invitation.id, input.revisionId);
            if (version === undefined) {
              // Restoring the current draft revision is the draft itself: answer it unchanged.
              if (input.revisionId === draft.id) {
                const pkg = await requireTemplatePackage(
                  tx,
                  draft.template_version_id,
                  invitation.template_id,
                );
                const view = draftView({
                  invitationId: invitation.id,
                  templateVersionId: draft.template_version_id,
                  content: draft.content,
                  lockVersion: draft.lock_version,
                  pkg,
                });
                return { status: 200, body: view };
              }
              throw new AppError('NOT_FOUND');
            }

            const pkg = await requireTemplatePackage(
              tx,
              version.template_version_id,
              invitation.template_id,
            );
            const validated = validateHostContent(pkg, version.content);
            if (!validated.ok) {
              throw new AppError('INTERNAL', {
                message: `published version ${version.id} no longer validates against its template`,
              });
            }
            // A restored draft is a save: the allow-list check applies now, and again at publish.
            await assertExternalLinksAllowed(tx, validated.value);

            const nextLockVersion = draft.lock_version + 1;
            const now = clock.now();
            const updated = await tx.query<{ lock_version: number }>(
              `UPDATE invitation_drafts
                  SET content = $3::jsonb, template_version_id = $4, base_version_id = $5,
                      lock_version = $6, updated_by = $7, updated_at = $8
                WHERE tenant_id = $1 AND id = $2
                RETURNING lock_version`,
              [
                tenantId,
                draft.id,
                JSON.stringify(validated.value),
                version.template_version_id,
                version.id,
                nextLockVersion,
                userId,
                now,
              ],
            );
            if (updated.rows.length === 0) {
              throw new AppError('NOT_FOUND');
            }
            const view = draftView({
              invitationId: invitation.id,
              templateVersionId: version.template_version_id,
              content: validated.value,
              lockVersion: nextLockVersion,
              pkg,
            });
            return { status: 200, body: view };
          },
        );
        const draft = invitationDraftSchema.parse(outcome.responseBody);
        return { draft, etag: draft.etag, replayed: outcome.replayed };
      } catch (error) {
        throw classify(error);
      }
    },

    async publish(input) {
      const { tenantId, userId } = requireUserActor(input.actor);
      try {
        const scope = idempotencyScope('invitation.publish', userId, input.actor.type);
        const outcome = await withIdempotency(
          db,
          kernelDeps,
          {
            scope,
            key: input.idempotencyKey,
            // The scope is per user, so the event id is part of the hashed request: the same
            // key on another event is 409 IDEMPOTENCY_KEY_REUSED, never a replay of event A.
            requestBody: { eventId: input.eventId, body: input.body },
          },
          async (tx) => {
            await applyTenantContext(tx, input.actor);
            if (!UUID_RE.test(input.eventId)) {
              throw new AppError('NOT_FOUND');
            }
            const invitation = await loadInvitation(tx, tenantId, input.eventId, true);
            if (invitation === undefined) {
              throw new AppError('NOT_FOUND');
            }
            const draft = await loadDraft(tx, tenantId, invitation.id, true);
            if (draft === undefined) {
              throw new AppError('INTERNAL', { message: 'invitation has no draft row' });
            }
            const eventState = await readEventPublishState(tx, {
              tenantId,
              eventId: input.eventId,
            });
            if (eventState === null) {
              throw new AppError('NOT_FOUND');
            }
            const now = clock.now();
            const resource = eventResourceOf(
              tenantId,
              eventState.workspaceId,
              input.eventId,
              userId,
            );

            // 1. The event's TEMPLATE_LICENSE entitlement (OD-01a) — 403 when missing.
            const entitlement = await checkTemplateLicense({
              tx,
              actor: input.actor,
              resource,
              ctx: requestContextFor(input.actor, tenantId, input.requestId),
              eventId: input.eventId,
              workspaceId: eventState.workspaceId,
              templateId: invitation.template_id,
              at: now,
            });
            if (!entitlement.allowed) {
              throw new AppError('ENTITLEMENT_REQUIRED', {
                details: { kind: TEMPLATE_LICENSE_KIND },
              });
            }

            // 2. Validate the saved draft against the pinned template version. P6-06 will
            //    resolve the licence against this version (BR-09) and P6-07 shows the field
            //    errors from `details.fields[]`.
            const pkg = await requireTemplatePackage(
              tx,
              draft.template_version_id,
              invitation.template_id,
            );
            const validated = validateHostContent(pkg, draft.content);
            if (!validated.ok) {
              throw publishValidationFailure(validated.issues);
            }
            const content: HostContent = validated.value;

            // 3. External links re-checked at publish (MODULE_SPECS §10).
            const externalLinks = await assertExternalLinksAllowed(tx, content);

            // 4. Event DRAFT → PUBLISHED (the events module's own transition; a republish on
            //    a PUBLISHED event is a no-op; ENDED / ARCHIVED / SUSPENDED → 409).
            await transitionEventToPublishedInTx(tx, {
              tenantId,
              eventId: input.eventId,
              now,
            });

            // 5. The immutable version row: version_no = max + 1 under the invitation lock.
            const next = await tx.query<{ next: number }>(
              `SELECT COALESCE(MAX(version_no), 0) + 1 AS next
                 FROM invitation_versions
                WHERE tenant_id = $1 AND invitation_id = $2`,
              [tenantId, invitation.id],
            );
            const versionNo = next.rows[0]?.next ?? 1;
            const versionId = ids.uuidv7();
            const contentHash = sha256Hex(canonicalJson(content));
            const previousVersionId = invitation.published_version_id;
            const restoredFromVersionId =
              draft.base_version_id !== null && draft.base_version_id !== previousVersionId
                ? draft.base_version_id
                : null;

            await tx.query(
              `INSERT INTO invitation_versions
                 (id, tenant_id, invitation_id, version_no, template_version_id, content,
                  content_hash, published_by, published_at, restored_from_version_id)
               VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10)`,
              [
                versionId,
                tenantId,
                invitation.id,
                versionNo,
                draft.template_version_id,
                JSON.stringify(content),
                contentHash,
                userId,
                now,
                restoredFromVersionId,
              ],
            );

            // 6. The invitation now publishes this version and is bound to the entitlement
            //    that satisfied the check (DATA_MODEL §5 `invitations.entitlement_id`); the
            //    draft is based on the new version.
            await tx.query(
              `UPDATE invitations
                  SET published_version_id = $3, entitlement_id = $5,
                      lock_version = lock_version + 1, updated_at = $4
                WHERE tenant_id = $1 AND id = $2`,
              [tenantId, invitation.id, versionId, now, entitlement.entitlementId],
            );
            await tx.query(
              `UPDATE invitation_drafts
                  SET base_version_id = $3
                WHERE tenant_id = $1 AND id = $2`,
              [tenantId, draft.id, versionId],
            );

            // 7. `invitation.version_published` in the same transaction (MODULE_SPECS §10:
            //    carries the external-link and name fields for risk signals; QUEUES_AND_JOBS:
            //    the job's data names `{invitationVersionId}`).
            const payload = invitationVersionPublishedPayloadSchema.parse({
              invitationVersionId: versionId,
              invitationId: invitation.id,
              eventId: input.eventId,
              versionNo,
              contentHash,
              eventTitle: content.event.title,
              couple: {
                bride: content.couple.bride.name,
                groom: content.couple.groom.name,
              },
              externalLinks,
            });
            await appendOutbox(tx, kernelDeps, {
              tenantId,
              aggregateType: 'invitation',
              aggregateId: invitation.id,
              eventType: 'invitation.version_published',
              eventVersion: 1,
              payload,
            });

            // 8. The diff the studio shows (FR-CUST-05): changed paths vs the previously
            //    published version; a republish warns that guest links are affected.
            let changedPaths: string[] = [];
            if (previousVersionId !== null) {
              const previous = await loadVersion(tx, tenantId, invitation.id, previousVersionId);
              if (previous === undefined) {
                throw new AppError('INTERNAL', {
                  message: 'published_version_id points at a missing invitation_versions row',
                });
              }
              changedPaths = changedContentPaths(previous.content, content);
            }
            const diffSummary: PublishDiffSummary = {
              previousVersionId,
              changedPaths,
              linksWarning: previousVersionId !== null,
              acknowledgeLinksSent: input.body.acknowledgeLinksSent === true,
            };
            const response: PublishInvitationResponse = {
              invitationVersionId: versionId,
              versionNo,
              diffSummary,
            };
            return { status: 200, body: response };
          },
        );
        return {
          response: publishInvitationResponseSchema.parse(outcome.responseBody),
          replayed: outcome.replayed,
        };
      } catch (error) {
        throw classify(error);
      }
    },

    async unpublish(input) {
      const { tenantId } = requireUserActor(input.actor);
      if (!UUID_RE.test(input.eventId)) {
        throw new AppError('NOT_FOUND');
      }
      try {
        return await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          const invitation = await loadInvitation(tx, tenantId, input.eventId, true);
          if (invitation === undefined) {
            throw new AppError('NOT_FOUND');
          }
          const draft = await loadDraft(tx, tenantId, invitation.id, false);
          if (draft === undefined) {
            throw new AppError('INTERNAL', { message: 'invitation has no draft row' });
          }
          let lockVersion = invitation.lock_version;
          const previousVersionId = invitation.published_version_id;
          if (previousVersionId !== null) {
            const now = clock.now();
            const updated = await tx.query<{ lock_version: number }>(
              `UPDATE invitations
                    SET published_version_id = NULL, lock_version = lock_version + 1,
                        updated_at = $3
                  WHERE tenant_id = $1 AND id = $2
                  RETURNING lock_version`,
              [tenantId, invitation.id, now],
            );
            lockVersion = updated.rows[0]?.lock_version ?? invitation.lock_version + 1;
            await appendOutbox(tx, kernelDeps, {
              tenantId,
              aggregateType: 'invitation',
              aggregateId: invitation.id,
              eventType: 'invitation.unpublished',
              eventVersion: 1,
              payload: {
                invitationId: invitation.id,
                eventId: input.eventId,
                previousVersionId,
                requestId: input.requestId,
              },
            });
          }
          // Naturally idempotent (`N`): already unpublished → same state, no second event.
          return invitationStateSchema.parse({
            invitationId: invitation.id,
            eventId: input.eventId,
            templateId: invitation.template_id,
            publishedVersionId: null,
            publishedVersionNo: null,
            draftVersion: draft.lock_version,
            lockVersion,
          });
        });
      } catch (error) {
        throw classify(error);
      }
    },
  };
}
