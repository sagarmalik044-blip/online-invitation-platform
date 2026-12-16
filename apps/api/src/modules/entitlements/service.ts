import {
  AppError,
  can,
  type Actor,
  type RequestContext,
  type ResourceRef,
  type SqlQueryable,
} from '@inv/core';

/**
 * The entitlements module's read service (MODULE_SPECS §6; P6-04).
 *
 * MODULE_SPECS §6: "Interface: `check(ctx, subject, entitlementKey)` … Policies: read own …
 * Failure modes: `check` on a database error → deny with `DEPENDENCY_UNAVAILABLE`; never
 * grant by default." ADR-004 §3: customization reads entitlements through this module's
 * service — no cross-module join in a repository.
 *
 * What P6-04 needs is one concrete check: does the event hold a **TEMPLATE_LICENSE**
 * entitlement (OD-01a: one template purchase covers one event)? Until P6-13 grants the row on
 * `order.paid`, the integration tests insert a fixture `entitlements` row (the card's own
 * instruction); nothing here ever creates or writes an entitlement — `app_api` holds SELECT
 * only (migration 007) and the writes belong to orders (P6-13).
 *
 * The check runs inside the caller's transaction (`tx`), after the policy layer already
 * allowed `invitation:publish`; it asks the policy engine's internal `entitlement:check`
 * action on the same event resource (owner own only — the matrix denies every other cell)
 * and then reads the entitlement row under RLS. A database error propagates out of the
 * transaction: the route classifies a connectivity failure as `503 DEPENDENCY_UNAVAILABLE`
 * and anything else as `500 INTERNAL` — either way it is never granted.
 */

/** The entitlement kind a publish needs (DATA_MODEL §3 enum `EntitlementKind`). */
export const TEMPLATE_LICENSE_KIND = 'TEMPLATE_LICENSE' as const;

export interface TemplateLicenseCheckInput {
  readonly tx: SqlQueryable;
  readonly actor: Actor;
  /** The event resource the policy decision is made on (workspaceId + eventId + owner). */
  readonly resource: ResourceRef;
  readonly ctx: RequestContext;
  readonly eventId: string;
  readonly workspaceId: string;
  readonly templateId: string;
  /** The injected clock's instant — `starts_at <= at` and `ends_at IS NULL OR ends_at > at`. */
  readonly at: Date;
}

export interface EntitlementCheckResult {
  readonly allowed: boolean;
  /** The ACTIVE entitlement row that satisfied the check (bound to the invitation later). */
  readonly entitlementId: string | null;
}

/**
 * `check(ctx, subject, 'TEMPLATE_LICENSE')` for one event. Never throws for "no entitlement"
 * (returns `{allowed: false, entitlementId: null}`); a denied policy decision is `FORBIDDEN`
 * and a database failure escapes so the transaction reports the dependency failure.
 */
export async function checkTemplateLicense(
  input: TemplateLicenseCheckInput,
): Promise<EntitlementCheckResult> {
  const decision = can(input.actor, 'entitlement:check', input.resource, input.ctx);
  if (!decision.allow) {
    throw new AppError(decision.code);
  }

  const result = await input.tx.query<{ id: string }>(
    `SELECT id
       FROM entitlements
      WHERE tenant_id = $1
        AND workspace_id = $2
        AND event_id = $3
        AND template_id = $4
        AND kind = 'TEMPLATE_LICENSE'
        AND status = 'ACTIVE'
        AND starts_at <= $5
        AND (ends_at IS NULL OR ends_at > $5)
      ORDER BY starts_at DESC, id DESC
      LIMIT 1`,
    [input.resource.tenantId, input.workspaceId, input.eventId, input.templateId, input.at],
  );
  const row = result.rows[0];
  return row === undefined
    ? { allowed: false, entitlementId: null }
    : { allowed: true, entitlementId: row.id };
}
