import { issuesFromZodError, type TemplatePackage, type ValidationIssue } from './contract.ts';
import {
  hostContentPatchSchema,
  validateHostContent,
  type HostContent,
  type HostContentPatch,
} from './content.ts';

/**
 * The customisation layer (ours) — host editing of one invitation draft (OD-35: the
 * customisation layer stays ours; ADR-003: the template never contains business logic).
 *
 * This is the pure engine half of `PUT /v1/events/{eventId}/invitation/draft` (P6-04):
 *
 *  - `revision` mirrors `invitation_drafts.lock_version` (integer, starts at 0);
 *  - the strong ETag is `"rev-<revision>"` — the value the HTTP layer returns as `ETag`
 *    and requires back in `If-Match` (API_CONVENTIONS §3: weak validators never satisfy
 *    `If-Match`; a stale value is `412 VERSION_MISMATCH` with `currentVersion`);
 *  - a patch is validated as a `hostContentPatchSchema` (unknown keys rejected), merged
 *    into the draft, and the merged content is validated against the template package
 *    (`validateHostContent`: required slots, text limits, variations, sections, music);
 *  - only an accepted edit bumps the revision. A rejected edit returns the issues and
 *    leaves the draft untouched (pure functions — the input draft is never mutated).
 *
 * P6-04 persists the returned draft inside its `withTenantTx` transaction and re-checks
 * `lock_version` with `SELECT … FOR UPDATE` (the P5-17 pattern); this module is the
 * deterministic part that both the studio and its tests share.
 */

export interface HostDraft {
  readonly templateId: string;
  readonly templateVersion: string;
  readonly revision: number;
  readonly content: HostContent;
}

/** The strong ETag for a draft revision (`"rev-3"`). */
export function etagForRevision(revision: number): string {
  return `"rev-${revision}"`;
}

export type HostDraftResult =
  | { readonly ok: true; readonly draft: HostDraft }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

/** Start a draft from host content (validated against the template package). */
export function createHostDraft(template: TemplatePackage, content: unknown): HostDraftResult {
  const validated = validateHostContent(template, content);
  if (!validated.ok) return { ok: false, issues: validated.issues };
  return {
    ok: true,
    draft: {
      templateId: template.manifest.id,
      templateVersion: template.manifest.version,
      revision: 0,
      content: validated.value,
    },
  };
}

export type HostEditResult =
  | { readonly ok: true; readonly draft: HostDraft; readonly etag: string }
  | {
      readonly ok: false;
      readonly code: 'VERSION_MISMATCH';
      readonly currentVersion: string;
    }
  | {
      readonly ok: false;
      readonly code: 'VALIDATION_FAILED';
      readonly issues: readonly ValidationIssue[];
    };

export interface ApplyHostEditInput {
  readonly template: TemplatePackage;
  readonly draft: HostDraft;
  /** The request's `If-Match` header verbatim; `undefined`/`null` when absent. */
  readonly ifMatch: string | undefined | null;
  /** The request body — untrusted until `hostContentPatchSchema` accepts it. */
  readonly patch: unknown;
}

function buildMusic(
  current: HostContent['music'],
  patch: NonNullable<HostContentPatch['music']>,
): HostContent['music'] {
  const source = patch.source;
  if (source !== 'track') {
    return { source };
  }
  const trackId = patch.trackId === null ? undefined : (patch.trackId ?? current.trackId);
  return trackId === undefined ? { source } : { source, trackId };
}

function mergeHostContent(current: HostContent, patch: HostContentPatch): unknown {
  const merged: Record<string, unknown> = { ...current };

  if (patch.couple !== undefined) {
    merged['couple'] = {
      bride: { name: patch.couple.bride?.name ?? current.couple.bride.name },
      groom: { name: patch.couple.groom?.name ?? current.couple.groom.name },
    };
  }
  if (patch.event !== undefined) {
    merged['event'] = {
      title: patch.event.title ?? current.event.title,
      date: patch.event.date ?? current.event.date,
    };
  }
  if (patch.venue !== undefined) {
    if (patch.venue === null) delete merged['venue'];
    else merged['venue'] = patch.venue;
  }
  if (patch.functions !== undefined) merged['functions'] = patch.functions;
  if (patch.families !== undefined) {
    if (patch.families === null) delete merged['families'];
    else merged['families'] = patch.families;
  }
  if (patch.gallery !== undefined) {
    if (patch.gallery === null) delete merged['gallery'];
    else merged['gallery'] = patch.gallery;
  }
  if (patch.story !== undefined) {
    if (patch.story === null) delete merged['story'];
    else merged['story'] = patch.story;
  }
  if (patch.contacts !== undefined) {
    if (patch.contacts === null) delete merged['contacts'];
    else merged['contacts'] = patch.contacts;
  }
  if (patch.variation !== undefined) merged['variation'] = patch.variation;
  if (patch.sections !== undefined) {
    if (patch.sections === null) {
      delete merged['sections'];
    } else {
      const hidden = patch.sections.hidden ?? current.sections?.hidden ?? [];
      const order =
        patch.sections.order === null
          ? undefined
          : (patch.sections.order ?? current.sections?.order);
      const sections: Record<string, unknown> = { hidden };
      if (order !== undefined) sections['order'] = order;
      merged['sections'] = sections;
    }
  }
  if (patch.music !== undefined) {
    merged['music'] = buildMusic(current.music, patch.music);
  }
  return merged;
}

/**
 * Apply one host edit under optimistic concurrency: `If-Match` must equal the draft's
 * current ETag, then the patch is schema-validated, merged and validated against the
 * template package. Accepted: `{ ok: true, draft: revision + 1, etag }`.
 */
export function applyHostEdit(input: ApplyHostEditInput): HostEditResult {
  const currentEtag = etagForRevision(input.draft.revision);
  const ifMatch = typeof input.ifMatch === 'string' ? input.ifMatch.trim() : '';
  if (ifMatch.length === 0 || ifMatch !== currentEtag) {
    return { ok: false, code: 'VERSION_MISMATCH', currentVersion: currentEtag };
  }

  const parsedPatch = hostContentPatchSchema.safeParse(input.patch);
  if (!parsedPatch.success) {
    return { ok: false, code: 'VALIDATION_FAILED', issues: issuesFromZodError(parsedPatch.error) };
  }

  const candidate = mergeHostContent(input.draft.content, parsedPatch.data);
  const validated = validateHostContent(input.template, candidate);
  if (!validated.ok) {
    return { ok: false, code: 'VALIDATION_FAILED', issues: validated.issues };
  }

  const draft: HostDraft = {
    templateId: input.draft.templateId,
    templateVersion: input.draft.templateVersion,
    revision: input.draft.revision + 1,
    content: validated.value,
  };
  return { ok: true, draft, etag: etagForRevision(draft.revision) };
}
