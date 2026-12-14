import { idOf, type Actor, type WorkspaceRole } from '@inv/core';
import type { Pool } from 'pg';
import type { PrincipalResolver } from '../http/policy-guard.ts';

/**
 * The DB-backed principal resolver for `serve.ts` (P5-09).
 *
 * `users.tenant_id` is the actor's home tenant (from the session snapshot); the actor's
 * workspace roles come from `memberships` — the table ADR-021 point 3 grants to `app_api`
 * with RLS (`tenant_isolation` on `app.tenant_id`), so the lookup runs in a transaction with
 * `set_config('app.tenant_id', …, true)` exactly like `withTenantTx` in the kernel. A revoked
 * membership (`revoked_at IS NOT NULL`) is ignored.
 *
 * The table grant exists for the foundation tables today (migration 001), so this resolver
 * works on the real schema; a signed-up user with no membership yet gets no workspace role,
 * which is the `user` actor the policy matrix expects (self-only actions still allowed on
 * their own resource).
 */

const WORKSPACE_ROLE_BY_DB: Readonly<Record<string, WorkspaceRole>> = {
  OWNER: 'owner',
  CO_HOST: 'co_host',
  VIEWER: 'viewer',
};

interface MembershipRow {
  readonly workspace_id: string;
  readonly role: string;
}

export function createUserPrincipalResolver(pool: Pool): PrincipalResolver {
  return async ({ session }) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("select set_config('app.tenant_id', $1, true)", [session.user.tenantId]);
      const { rows } = await client.query<MembershipRow>(
        'select workspace_id, role from memberships where user_id = $1 and revoked_at is null',
        [session.user.id],
      );
      await client.query('COMMIT');

      const workspaceRoles: Record<string, WorkspaceRole> = {};
      for (const row of rows) {
        const role = WORKSPACE_ROLE_BY_DB[row.role];
        if (role !== undefined) workspaceRoles[row.workspace_id] = role;
      }

      const actor: Actor = {
        type: 'user',
        userId: idOf<'UserId'>(session.user.id),
        tenantId: idOf<'TenantId'>(session.user.tenantId),
        workspaceRoles,
      };
      return actor;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  };
}
