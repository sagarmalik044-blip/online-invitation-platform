import { AppError, idOf, type Actor, type WorkspaceRole } from '@inv/core';
import type { Pool } from 'pg';
import type { HostProvisioner } from '../modules/tenants/provisioning.ts';
import type { PrincipalResolver } from '../http/policy-guard.ts';

/**
 * The DB-backed principal resolver for `serve.ts` (P5-09; host provisioning added P6-01;
 * P6-01R §D1–D3 hardening).
 *
 * `users.tenant_id` is the actor's home tenant (from the session snapshot); the actor's
 * workspace roles come from `memberships` — the table ADR-021 point 3 grants to `app_api`
 * with RLS (`tenant_isolation` on `app.tenant_id`), so the lookup runs in a transaction with
 * `set_config('app.tenant_id', …, true)` exactly like `withTenantTx` in the kernel. A revoked
 * membership (`revoked_at IS NOT NULL`) is ignored, and so is a membership of a soft-deleted
 * workspace (the join filters `workspaces.deleted_at IS NULL`).
 *
 * **Account status (P6-01R §D2; FR-USER-04).** The same transaction reads `users.status` and
 * `users.deleted_at` (`users` has no RLS): a session whose user row is gone, soft-deleted or
 * `DELETED` resolves to `null` → 401 `UNAUTHENTICATED`; a `SUSPENDED` account is refused with
 * the registry's `403 ACCOUNT_SUSPENDED` (FR-USER-04: suspended users cannot use the account).
 * `PENDING_DELETION` stays usable — it is the FR-USER-06 grace window.
 *
 * **P6-01 — provisioning on the first authenticated request.** The same query carries the
 * workspace's `kind` and `owner_user_id`. A platform-tenant host who has never had a personal
 * workspace (a sign-up whose hook failed, or a user created before the tenants module existed)
 * gets `provisionHost.ensureHostProvisioned` called once — idempotent, serialised by the
 * provisioner's user-row lock — and the memberships are then read again.
 *
 * Provisioning is never called for anyone else (P6-01R §D1/§D3):
 * - an active personal-OWNER membership is present → nothing to do (the ordinary request still
 *   costs one read-only transaction with the membership query only);
 * - a personal workspace row already exists — including one whose OWNER membership was revoked
 *   (`revoked_at IS NOT NULL`) or which was soft-deleted — → never re-provisioned; a revoked
 *   owner or a deleted workspace is a deliberate state that onboarding must not undo;
 * - the user is not in the provisioner's platform tenant (B2B user) → never a candidate.
 * So a B2B, co-host-only or revoked actor takes no `FOR UPDATE` transaction and no write lock:
 * the request's read is the same plain tenant-scoped read as before. Without the option (unit
 * tests, older integration tests) the resolver is read-only, exactly as in P5-09.
 */

const WORKSPACE_ROLE_BY_DB: Readonly<Record<string, WorkspaceRole>> = {
  OWNER: 'owner',
  CO_HOST: 'co_host',
  VIEWER: 'viewer',
};

interface MembershipRow {
  readonly workspace_id: string;
  readonly role: string;
  readonly kind: string;
  readonly owner_user_id: string;
}

interface UserRow {
  readonly status: string;
  readonly deleted_at: Date | null;
  readonly tenant_id: string;
}

interface PrincipalState {
  readonly user: UserRow | undefined;
  readonly rows: MembershipRow[];
  readonly hasPersonalWorkspace: boolean;
}

export interface UserPrincipalResolverOptions {
  /** P6-01: the tenants module's host provisioner; omitted means read-only resolution. */
  readonly provisionHost?: HostProvisioner;
}

const ACTIVE_MEMBERSHIP_ROWS_SQL = `select m.workspace_id, m.role, w.kind, w.owner_user_id
   from memberships m
   join workspaces w
     on w.id = m.workspace_id and w.tenant_id = m.tenant_id
  where m.user_id = $1
    and m.revoked_at is null
    and w.deleted_at is null`;

/**
 * One read-only transaction with the tenant context set: the account row (`users` has no RLS)
 * and the active membership rows (RLS `tenant_isolation`). When there is no active
 * personal-OWNER row, a third read answers whether ANY personal workspace row exists for
 * this host — active or soft-deleted — so the caller can tell a never-onboarded host (the
 * only case provisioning runs for) from a revoked owner or a deleted workspace.
 */
async function readPrincipalState(
  pool: Pool,
  userId: string,
  tenantId: string,
): Promise<PrincipalState> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("select set_config('app.tenant_id', $1, true)", [tenantId]);
    const userResult = await client.query<UserRow>(
      `select status::text as status, deleted_at, tenant_id
         from users
        where id = $1`,
      [userId],
    );
    const user = userResult.rows[0];
    if (
      user === undefined ||
      user.deleted_at !== null ||
      user.status === 'SUSPENDED' ||
      user.status === 'DELETED'
    ) {
      await client.query('COMMIT');
      return { user, rows: [], hasPersonalWorkspace: false };
    }
    const { rows } = await client.query<MembershipRow>(ACTIVE_MEMBERSHIP_ROWS_SQL, [userId]);
    const ownsPersonalWorkspace = rows.some(
      (row) => row.role === 'OWNER' && row.kind === 'PERSONAL' && row.owner_user_id === userId,
    );
    let hasPersonalWorkspace = false;
    if (!ownsPersonalWorkspace) {
      const onboarding = await client.query<{ has_personal_workspace: boolean }>(
        `select exists (
           select 1
             from workspaces w
            where w.tenant_id = $1
              and w.owner_user_id = $2
              and w.kind = 'PERSONAL'
         ) as has_personal_workspace`,
        [tenantId, userId],
      );
      hasPersonalWorkspace = onboarding.rows[0]?.has_personal_workspace === true;
    }
    await client.query('COMMIT');
    return { user, rows, hasPersonalWorkspace };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function readMembershipRows(
  pool: Pool,
  userId: string,
  tenantId: string,
): Promise<MembershipRow[]> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("select set_config('app.tenant_id', $1, true)", [tenantId]);
    const { rows } = await client.query<MembershipRow>(ACTIVE_MEMBERSHIP_ROWS_SQL, [userId]);
    await client.query('COMMIT');
    return rows;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export function createUserPrincipalResolver(
  pool: Pool,
  options: UserPrincipalResolverOptions = {},
): PrincipalResolver {
  return async ({ session }) => {
    const userId = session.user.id;
    const tenantId = session.user.tenantId;

    const state = await readPrincipalState(pool, userId, tenantId);
    const user = state.user;
    // A session whose user row is gone, soft-deleted or DELETED is an authentication
    // failure, not an actor (401 UNAUTHENTICATED).
    if (user === undefined || user.deleted_at !== null || user.status === 'DELETED') return null;
    // FR-USER-04: suspended users cannot use the account. The registry's own code (403).
    if (user.status === 'SUSPENDED') throw new AppError('ACCOUNT_SUSPENDED');

    let rows = state.rows;
    const ownsPersonalWorkspace = rows.some(
      (row) => row.role === 'OWNER' && row.kind === 'PERSONAL' && row.owner_user_id === userId,
    );
    const provisionHost = options.provisionHost;
    if (
      !ownsPersonalWorkspace &&
      provisionHost !== undefined &&
      user.tenant_id === provisionHost.platformTenantId &&
      !state.hasPersonalWorkspace
    ) {
      // Own transaction in the provisioner (it locks the users row); never nested inside the
      // read above, whose transaction has already committed.
      const provisioned = await provisionHost.ensureHostProvisioned({ userId });
      if (provisioned !== null) {
        rows = await readMembershipRows(pool, userId, tenantId);
      }
    }

    const workspaceRoles: Record<string, WorkspaceRole> = {};
    for (const row of rows) {
      const role = WORKSPACE_ROLE_BY_DB[row.role];
      if (role !== undefined) workspaceRoles[row.workspace_id] = role;
    }

    const actor: Actor = {
      type: 'user',
      userId: idOf<'UserId'>(userId),
      tenantId: idOf<'TenantId'>(tenantId),
      workspaceRoles,
    };
    return actor;
  };
}
