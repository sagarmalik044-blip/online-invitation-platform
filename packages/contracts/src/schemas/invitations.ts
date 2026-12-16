import { isoDateTimeSchema, pageSchema } from './common.ts';
import { z } from '../openapi.ts';

/**
 * Studio / customization contracts — ENDPOINT_CATALOGUE_R1 §6 lines 111–116 (P6-04;
 * PHASE6-PLAN §P6-04; FR-CUST-01, 03, 04, 05, 09; FR-REN-07; DATA_MODEL §5 `invitations`,
 * `invitation_drafts`, `invitation_versions`).
 *
 * Paths (canonical, catalogue §6):
 *
 *   GET    /events/{eventId}/invitation/draft                          → draft (ETag)
 *   PUT    /events/{eventId}/invitation/draft            (If-Match)    → draft (new ETag)
 *   GET    /events/{eventId}/invitation/revisions                      → cursor list
 *   POST   /events/{eventId}/invitation/revisions/{revisionId}/restore (K) → draft
 *   POST   /events/{eventId}/invitation/publish          (K)           → version + diffSummary
 *   POST   /events/{eventId}/invitation/unpublish                      → invitation state
 *
 * **The draft body is the template-runtime host-content patch.** The canonical host content
 * (`invitation_drafts.content` / `invitation_versions.content`, shape v0) and its edit-patch
 * schema live in `@inv/template-runtime` (`hostContentSchema`, `hostContentPatchSchema`,
 * `validateHostContent` — TPL-ENGINE-1/2, ADR-003), which itself builds on `@inv/contracts`;
 * the contracts package cannot import it back without a cycle. The OpenAPI body is therefore
 * documented as the open JSON object it is, and the customization repository validates it with
 * the engine (`createHostDraft` on the first save, `applyHostEdit` after) — a body the engine
 * rejects is `400 VALIDATION_FAILED` with `details.fields[]`.
 *
 * **ETag / If-Match.** The draft's strong ETag is the engine's `etagForRevision(lock_version)`
 * — `"rev-<n>"`. The initial (empty) draft answers `"rev-0"`; each accepted save bumps the
 * revision by one ("each save = revision", FR-CUST-04). A missing, weak or stale `If-Match`
 * is `412 VERSION_MISMATCH` with `details.currentVersion`.
 */

// --------------------------------------------------------------------------- assets

/**
 * One template asset the draft refers to (manifest `assets[]` subset: no licence metadata —
 * that is the template module's business). `assetId` is the content-addressed id the host
 * content's `gallery[].assetId` names; storage URLs are resolved by the media/template
 * modules (P6-08, P6-24, P6-28) later.
 */
export const invitationAssetSchema = z
  .strictObject({
    assetId: z.string().min(1).max(64),
    kind: z.enum(['image', 'font', 'audio', 'model', 'previewImage', 'previewVideo']),
    contentHash: z.string().regex(/^[0-9a-f]{64}$/),
    mime: z.string().min(3).max(100),
    bytes: z.number().int().min(1),
    role: z.string().min(1).max(64).optional(),
    part: z.string().min(1).max(32).optional(),
    ceremonyKind: z.string().min(1).max(40).optional(),
  })
  .openapi('InvitationAsset');

export type InvitationAsset = z.infer<typeof invitationAssetSchema>;

// --------------------------------------------------------------------------- draft

/**
 * `GET /events/{eventId}/invitation/draft` and the save / restore answers
 * (ENDPOINT_CATALOGUE_R1 §6 line 111: `{draftVersion, templateVersionId, variation, content,
 * assets[], ETag}`; `invitationId` is additive). `draftVersion` is
 * `invitation_drafts.lock_version`; `variation` is `content.variation` when a content has been
 * saved, else the pinned template version's `defaultVariation`; `etag` repeats the `ETag`
 * header; `content` is `{}` until the first save.
 */
export const invitationDraftSchema = z
  .strictObject({
    invitationId: z.uuid(),
    draftVersion: z.number().int().min(0),
    templateVersionId: z.uuid(),
    variation: z.string().min(1).max(40),
    content: z.record(z.string(), z.unknown()),
    assets: z.array(invitationAssetSchema),
    etag: z.string().min(1),
  })
  .openapi('InvitationDraft');

export type InvitationDraft = z.infer<typeof invitationDraftSchema>;

/**
 * `PUT /events/{eventId}/invitation/draft` body (ENDPOINT_CATALOGUE_R1 §6 line 112: "Full
 * draft (validated against the template's field schema)"). Two shapes are accepted, both
 * validated by `@inv/template-runtime` against the pinned template version's `data_schema` +
 * manifest:
 *
 *  - a **full draft**: the complete host content (`{schemaVersion, templateId, couple,
 *    event, venue?, functions, variation, music, …}` — the `content` object
 *    `GET …/draft` returns). Recognised by the content-only members `schemaVersion` /
 *    `templateId`; `schemaVersion: "0"` and the pinned `templateId` are filled in when
 *    omitted. This is the first save on the empty working copy and an allowed later save;
 *  - a **host-content patch**: the engine's `hostContentPatchSchema` partial (objects merge,
 *    arrays replace, `null` clears optional subtrees, unknown keys rejected) — every later
 *    autosave.
 *
 * A body the engine rejects is `400 VALIDATION_FAILED` with `details.fields[]`.
 */
export const invitationDraftPatchSchema = z
  .record(z.string(), z.unknown())
  .openapi('InvitationDraftPatch');

export type InvitationDraftPatch = z.infer<typeof invitationDraftPatchSchema>;

// --------------------------------------------------------------------------- revisions

/**
 * One entry of `GET /events/{eventId}/invitation/revisions` — an **autosave/draft state**
 * (`kind: 'DRAFT'`, the current `invitation_drafts` row) or a **published version**
 * (`kind: 'PUBLISHED'`, an immutable `invitation_versions` row). MODULE_SPECS §10 errata:
 * "revisions are `invitation_drafts` and `invitation_versions`" — the schema has no
 * `invitation_revisions` table (DATA_MODEL §5), so these two are the revision history.
 * `revisionId` is the `id` either row carries and is what `restore` takes.
 */
export const invitationRevisionSchema = z
  .strictObject({
    revisionId: z.uuid(),
    kind: z.enum(['PUBLISHED', 'DRAFT']),
    /** The immutable version number (PUBLISHED only). */
    versionNo: z.number().int().min(1).nullable(),
    /** The draft's lock_version at listing time (DRAFT only). */
    draftVersion: z.number().int().min(0).nullable(),
    templateVersionId: z.uuid(),
    /** SHA-256 of the canonical JSON content (`invitation_versions.content_hash` for a version). */
    contentHash: z.string().regex(/^[0-9a-f]{64}$/),
    createdAt: isoDateTimeSchema,
    createdBy: z.uuid(),
    restoredFromVersionId: z.uuid().nullable(),
  })
  .openapi('InvitationRevision');

export type InvitationRevision = z.infer<typeof invitationRevisionSchema>;

/** `GET /events/{eventId}/invitation/revisions` 200 body: newest first, cursor-paginated. */
export const invitationRevisionListResponseSchema = z
  .strictObject({
    data: z.array(invitationRevisionSchema),
    page: pageSchema,
  })
  .openapi('InvitationRevisionListResponse');

export type InvitationRevisionListResponse = z.infer<typeof invitationRevisionListResponseSchema>;

/** `GET /events/{eventId}/invitation/revisions` query (API_CONVENTIONS §6: limit 50, max 200). */
export const listInvitationRevisionsQuerySchema = z
  .strictObject({
    limit: z.coerce.number().int().min(1).max(200).optional(),
    cursor: z.string().min(1).max(512).optional(),
  })
  .openapi('ListInvitationRevisionsQuery');

export type ListInvitationRevisionsQuery = z.infer<typeof listInvitationRevisionsQuerySchema>;

// --------------------------------------------------------------------------- publish

/**
 * `POST /events/{eventId}/invitation/publish` body (ENDPOINT_CATALOGUE_R1 §6 line 115). On a
 * republish (a previous version is published) `diffSummary.linksWarning` is true — guest
 * links show the latest published version only after republish (FR-CUST-05);
 * `acknowledgeLinksSent` is the host's confirmation and is echoed back. The API never blocks a
 * republish on it (the catalogue says "Warns").
 */
export const publishInvitationRequestSchema = z
  .strictObject({
    acknowledgeLinksSent: z.boolean().optional(),
  })
  .openapi('PublishInvitationRequest');

export type PublishInvitationRequest = z.infer<typeof publishInvitationRequestSchema>;

/**
 * What changed against the previously published version (FR-CUST-05 "publish / republish with
 * diff"). `previousVersionId` is `null` on the first publish (then `changedPaths` is empty);
 * `changedPaths` lists the dotted content paths that differ (arrays compare wholesale);
 * `linksWarning` is true when a previous version existed (republish — guests may already hold
 * links); `acknowledgeLinksSent` echoes the request.
 */
export const publishDiffSummarySchema = z
  .strictObject({
    previousVersionId: z.uuid().nullable(),
    changedPaths: z.array(z.string()),
    linksWarning: z.boolean(),
    acknowledgeLinksSent: z.boolean(),
  })
  .openapi('PublishDiffSummary');

export type PublishDiffSummary = z.infer<typeof publishDiffSummarySchema>;

/** `POST /events/{eventId}/invitation/publish` 200 body. */
export const publishInvitationResponseSchema = z
  .strictObject({
    invitationVersionId: z.uuid(),
    versionNo: z.number().int().min(1),
    diffSummary: publishDiffSummarySchema,
  })
  .openapi('PublishInvitationResponse');

export type PublishInvitationResponse = z.infer<typeof publishInvitationResponseSchema>;

/**
 * The `invitation.version_published` outbox payload (MODULE_SPECS §10: "carries external-link
 * and name fields for risk signals"; QUEUES_AND_JOBS: the job's `data` names
 * `{invitationVersionId}`). Validation runs at both ends: the publish transaction builds it
 * through this schema and the `invitations.publish-fanout` handler parses it again.
 */
export const invitationVersionPublishedPayloadSchema = z
  .strictObject({
    invitationVersionId: z.uuid(),
    invitationId: z.uuid(),
    eventId: z.uuid(),
    versionNo: z.number().int().min(1),
    contentHash: z.string().regex(/^[0-9a-f]{64}$/),
    eventTitle: z.string().min(1).max(200),
    couple: z.strictObject({
      bride: z.string().min(1).max(80),
      groom: z.string().min(1).max(80),
    }),
    /**
     * External URLs present in the published content (allow-listed) — risk signal input.
     * No array cap here: the host content itself bounds every string, so a cap would turn an
     * otherwise valid publish into a schema failure inside the transaction.
     */
    externalLinks: z.array(z.string().min(1).max(2048)),
  })
  .openapi('InvitationVersionPublishedPayload');

export type InvitationVersionPublishedPayload = z.infer<
  typeof invitationVersionPublishedPayloadSchema
>;

// --------------------------------------------------------------------------- unpublish

/**
 * `POST /events/{eventId}/invitation/unpublish` 200 body: the invitation's published state
 * after the call (`publishedVersionId: null` — guest links show "temporarily unavailable",
 * P6-06/P6-08 render it). Naturally idempotent: a second call answers the same state and
 * appends no second event.
 */
export const invitationStateSchema = z
  .strictObject({
    invitationId: z.uuid(),
    eventId: z.uuid(),
    templateId: z.uuid(),
    publishedVersionId: z.uuid().nullable(),
    publishedVersionNo: z.number().int().min(1).nullable(),
    draftVersion: z.number().int().min(0),
    lockVersion: z.number().int().min(0),
  })
  .openapi('InvitationState');

export type InvitationState = z.infer<typeof invitationStateSchema>;
