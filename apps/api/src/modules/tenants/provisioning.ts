import {
  createIdGenerator,
  runInTransaction,
  type Clock,
  type IdGenerator,
  type SqlPool,
} from '@inv/core';

/**
 * Host onboarding — the tenants module's provisioning (P6-01; MODULE_SPECS §3 tenants;
 * ADR-005 §1–2; ADR-021 Amendment 1 Decision 3; PHASE6-PLAN §P6-01 G2).
 *
 * Every signed-up host belongs to the default PLATFORM (B2C) tenant (`users.tenant_id`,
 * `AUTH_DEFAULT_TENANT_ID`) and gets:
 *
 *   PLATFORM tenant → personal workspace (`workspaces.kind = 'PERSONAL'`, owner = the host)
 *                   → `memberships` row (`role = 'OWNER'`, `event_id NULL`)
 *
 * so the policy engine can resolve `own` for every host route (`ownershipOf` looks the
 * workspace up in `actor.workspaceRoles`, which `auth/principal.ts` reads from `memberships`).
 *
 * **No migration.** All four tables are migration-001 foundation tables, already granted to
 * `app_api` (SELECT/INSERT/UPDATE on `tenants`, `workspaces`, `memberships`, `users`) with
 * `ENABLE` + `FORCE ROW LEVEL SECURITY` and the `tenant_isolation` policy on `workspaces` and
 * `memberships` (migration 001 lines 4081–4107). The provisioner runs as `app_api` inside one
 * transaction that sets `app.tenant_id` transaction-locally (`set_config(..., true)`), so the
 * INSERTs pass the policy's `WITH CHECK` only for the host's own tenant.
 *
 * **Idempotent, and safe under a race.** Migration 001 has no unique index on `memberships`
 * beyond the generator's indexes (the partial unique the DATA_MODEL describes is not in the
 * migration), so idempotency cannot lean on a constraint: the transaction locks the user's
 * `users` row (`SELECT … FOR UPDATE`) before the check-then-insert. Two concurrent calls for
 * the same host (the sign-up hook racing the first authenticated request) serialise on that
 * row; the second sees the first's committed workspace and membership and creates nothing.
 *
 * **Onboarding creates; it never undoes a revocation or a deletion (P6-01R §D1).** A host's
 * personal workspace and OWNER membership are created only while none exists. When ANY
 * `PERSONAL` workspace row exists for the host — active or soft-deleted — or ANY `OWNER`
 * membership row exists on it — active or revoked — the provisioner creates nothing more, and
 * returns `null` unless that OWNER membership is still active:
 * - a revoked OWNER membership (`revoked_at IS NOT NULL`) stays revoked. Revoking and
 *   re-granting a personal-workspace owner belong to the cards that own those routes (P6-17
 *   co-hosts / P6-25 admin console); re-creating one on the next request would silently undo
 *   an administrative or ownership decision;
 * - a soft-deleted personal workspace (`deleted_at IS NOT NULL`) is not replaced by a new one
 *   (account deletion / retention owns that state, P6-32).
 *
 * **Account status (P6-01R §D2; FR-USER-04).** Only a usable account is onboarded: a row with
 * `status = 'SUSPENDED'` (FR-USER-04: suspended users cannot log in) or `status = 'DELETED'`
 * (like `deleted_at IS NOT NULL`) returns `null`. `PENDING_DELETION` is the FR-USER-06 grace
 * window and stays provisionable.
 *
 * **Cheap rejection (P6-01R §D3).** Ineligible callers (unknown id, B2B tenant, deleted or
 * suspended account) are answered by one plain `SELECT` on `users` — no transaction and no
 * row lock. Only a provisioning candidate takes the `FOR UPDATE` transaction, and the
 * transaction re-checks every condition after taking the lock (the pre-check is only an
 * optimisation, never the decision).
 *
 * **Where it runs** (both callers are idempotent, so the order does not matter):
 * 1. on sign-up — the Better Auth `databaseHooks.user.create.after` hook (`auth/options.ts`),
 *    wired in `serve.ts`; a failure there is logged (`tenants.provision_failed`) and never
 *    fails the sign-up response (which must stay generic, ADR-014 §4);
 * 2. on the first authenticated request — `auth/principal.ts` calls the provisioner only when
 *    the signed-in user is a platform-tenant account with no active personal-OWNER membership
 *    and no personal workspace row has ever existed (a revoked membership or a deleted
 *    workspace is never re-provisioned);
 * 3. existing users — the one-time backfill script
 *    `apps/api/scripts/backfill-host-provisioning.ts` (same function, per user).
 *
 * Only users whose home tenant is the default PLATFORM tenant are provisioned. A B2B tenant
 * user (R4, OD-18) is not a self-service host and gets `null` — nothing is invented for it.
 *
 * The personal workspace's `name` is the host's own display name (`users.name`): data, not
 * hard-coded product copy (R-1); no baseline document fixes a different default name.
 */

export interface ProvisionHostInput {
  readonly userId: string;
}

export interface HostProvisioningResult {
  readonly tenantId: string;
  readonly workspaceId: string;
  readonly membershipId: string;
  readonly workspaceCreated: boolean;
  readonly membershipCreated: boolean;
}

export interface HostProvisioner {
  /**
   * The default PLATFORM (B2C) tenant this provisioner onboards into — the deployment's
   * `AUTH_DEFAULT_TENANT_ID`. Exposed so the principal resolver can decide from its own read
   * whether a request is a provisioning candidate at all (a B2B tenant user never is) without
   * entering the provisioner's write transaction.
   */
  readonly platformTenantId: string;
  /**
   * Ensure the host has their personal workspace and OWNER membership, creating only what is
   * missing. Returns `null` when the user row is absent/deleted, lives in another tenant, is
   * `SUSPENDED`/`DELETED`, or when onboarding must not touch the host's existing state — a
   * revoked OWNER membership or a soft-deleted personal workspace (never re-created). Never an
   * error: the caller is a sign-up hook, a request path or the backfill script.
   */
  ensureHostProvisioned(input: ProvisionHostInput): Promise<HostProvisioningResult | null>;
}

export interface HostProvisionerOptions {
  readonly clock: Clock;
  readonly ids?: IdGenerator;
  /** The default PLATFORM (B2C) tenant — the deployment's `AUTH_DEFAULT_TENANT_ID`. */
  readonly platformTenantId: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Statuses that must never be onboarded. FR-USER-04: suspended users cannot use the account;
 * a DELETED row is gone like `deleted_at IS NOT NULL`. `PENDING_DELETION` is the FR-USER-06
 * grace window and remains usable.
 */
const UNPROVISIONABLE_STATUSES: ReadonlySet<string> = new Set(['SUSPENDED', 'DELETED']);

interface UserRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly name: string;
  readonly status: string;
  readonly deleted_at: Date | null;
}

interface WorkspaceRow {
  readonly id: string;
  readonly deleted_at: Date | null;
}

interface MembershipRow {
  readonly id: string;
  readonly revoked_at: Date | null;
}

export function createHostProvisioner(
  db: SqlPool,
  options: HostProvisionerOptions,
): HostProvisioner {
  const clock = options.clock;
  const ids = options.ids ?? createIdGenerator(clock);

  const isIneligible = (user: UserRow | undefined): boolean =>
    user === undefined ||
    user.deleted_at !== null ||
    user.tenant_id !== options.platformTenantId ||
    UNPROVISIONABLE_STATUSES.has(user.status);

  return {
    platformTenantId: options.platformTenantId,

    async ensureHostProvisioned(input) {
      if (!UUID_RE.test(input.userId)) return null;

      // Lock-free pre-check (`users` has no RLS): ineligible callers — unknown id, B2B
      // tenant, deleted/suspended account — leave here without opening a transaction or
      // taking any row lock.
      const precheck = await db.query<UserRow>(
        `SELECT id, tenant_id, name, status::text AS status, deleted_at
           FROM users
          WHERE id = $1`,
        [input.userId],
      );
      if (isIneligible(precheck.rows[0])) return null;

      return runInTransaction(db, async (tx) => {
        // Lock the user row first: serialises two provisions for the same host (sign-up hook
        // vs first authenticated request) so the check-then-insert cannot create duplicates.
        // `users` has no RLS (migration 001) and `app_api` holds SELECT + UPDATE on it.
        const userResult = await tx.query<UserRow>(
          `SELECT id, tenant_id, name, status::text AS status, deleted_at
             FROM users
            WHERE id = $1
              FOR UPDATE`,
          [input.userId],
        );
        const user = userResult.rows[0];
        // Re-check every condition after the lock: a concurrent call could have changed the
        // row between the pre-check and here.
        if (user === undefined || isIneligible(user)) return null;

        // RLS context for `workspaces` and `memberships` (migration 001 tenant_isolation):
        // transaction-local, so the pooled connection cannot leak it to the next user.
        await tx.query(
          `SELECT set_config('app.tenant_id', $1, true),
                  set_config('app.actor_id', $2, true),
                  set_config('app.actor_type', 'user', true)`,
          [user.tenant_id, user.id],
        );

        // ANY personal workspace row for this host — active or soft-deleted. A deleted row
        // means the host's personal workspace was removed on purpose; onboarding never
        // creates a replacement (P6-01R §D1).
        const existingWorkspace = await tx.query<WorkspaceRow>(
          `SELECT id, deleted_at
             FROM workspaces
            WHERE tenant_id = $1
              AND owner_user_id = $2
              AND kind = 'PERSONAL'
            ORDER BY (deleted_at IS NULL) DESC, created_at ASC, id ASC
            LIMIT 1`,
          [user.tenant_id, user.id],
        );
        const workspace = existingWorkspace.rows[0];
        if (workspace !== undefined && workspace.deleted_at !== null) return null;

        let workspaceId = workspace?.id;
        let workspaceCreated = false;
        if (workspaceId === undefined) {
          workspaceId = ids.uuidv7();
          const now = clock.now();
          await tx.query(
            `INSERT INTO workspaces (id, tenant_id, kind, name, owner_user_id, created_at, updated_at)
             VALUES ($1, $2, 'PERSONAL', $3, $4, $5, $5)`,
            [workspaceId, user.tenant_id, user.name, user.id, now],
          );
          workspaceCreated = true;
        }

        // ANY OWNER membership row on that workspace — active or revoked. A revoked row
        // (`revoked_at IS NOT NULL`) is a deliberate removal: never insert a second OWNER
        // membership for the same host (P6-01R §D1). A missing row on an existing workspace
        // is repaired, as before.
        const existingMembership = await tx.query<MembershipRow>(
          `SELECT id, revoked_at
             FROM memberships
            WHERE tenant_id = $1
              AND workspace_id = $2
              AND user_id = $3
              AND role = 'OWNER'
              AND event_id IS NULL
            ORDER BY (revoked_at IS NULL) DESC, created_at ASC, id ASC
            LIMIT 1`,
          [user.tenant_id, workspaceId, user.id],
        );
        const membership = existingMembership.rows[0];
        if (membership !== undefined && membership.revoked_at !== null) return null;

        let membershipId = membership?.id;
        let membershipCreated = false;
        if (membershipId === undefined) {
          membershipId = ids.uuidv7();
          await tx.query(
            `INSERT INTO memberships (id, tenant_id, workspace_id, user_id, role, permissions, created_at)
             VALUES ($1, $2, $3, $4, 'OWNER', '{}', $5)`,
            [membershipId, user.tenant_id, workspaceId, user.id, clock.now()],
          );
          membershipCreated = true;
        }

        return {
          tenantId: user.tenant_id,
          workspaceId,
          membershipId,
          workspaceCreated,
          membershipCreated,
        };
      });
    },
  };
}
