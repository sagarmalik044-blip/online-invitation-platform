import { AppError, idOf, type WorkspaceRole } from '@inv/core';
import type { Pool } from 'pg';
import { describe, expect, it } from 'vitest';
import type { HostProvisioner, HostProvisioningResult } from '../modules/tenants/provisioning.ts';
import { createUserPrincipalResolver } from './principal.ts';
import type { AuthSessionSnapshot } from './server.ts';

/**
 * P6-01R §D1–D3 — the DB-backed principal resolver's decisions, with a scripted pool (no
 * database; the real PostgreSQL path is `tests/integration/tenants-provisioning.integration.test.ts`):
 *
 *  - FR-USER-04: a SUSPENDED account is refused with 403 ACCOUNT_SUSPENDED; a DELETED /
 *    soft-deleted / missing user row resolves to `null` (401 UNAUTHENTICATED);
 *  - P6-01R §D1: a host whose OWNER membership was revoked (no active personal-OWNER row) or
 *    whose personal workspace was soft-deleted is never sent to the provisioner again;
 *  - P6-01R §D3: a B2B (non-platform-tenant) actor is never sent to the provisioner; the
 *    resolver issues no `FOR UPDATE` and opens no write transaction;
 *  - the only case that provisions is a platform-tenant account with no personal workspace
 *    row at all (the "hook failed" first request), and the memberships are re-read after it.
 */

const PLATFORM = '01900000-0000-7000-8000-000000000001';
const B2B_TENANT = '01900000-0000-7000-8000-000000000002';
const USER = '01900000-0000-7000-8000-000000000101';
const W1 = '01900000-0000-7000-8000-000000000201';

function sessionFor(userId: string, tenantId: string): AuthSessionSnapshot {
  return {
    user: {
      id: userId,
      email: 'host@example.invalid',
      name: 'Host',
      emailVerified: true,
      tenantId,
    },
    session: { id: 'sess-1', expiresAt: new Date('2026-12-22T00:00:00Z') },
  };
}

const SESSION = sessionFor(USER, PLATFORM);

interface Script {
  readonly user?: readonly Record<string, unknown>[];
  /** One entry per membership query, in order (the confirm read after provisioning is #2). */
  readonly membershipRounds?: readonly (readonly Record<string, unknown>[])[];
  readonly hasPersonalWorkspace?: boolean;
  readonly failOn?: 'users' | 'memberships' | 'onboarding';
}

interface RecordedQuery {
  readonly sql: string;
  readonly params: readonly unknown[] | undefined;
}

function scriptedPool(script: Script): { pool: Pool; queries: RecordedQuery[] } {
  const queries: RecordedQuery[] = [];
  let membershipCall = 0;

  const client = {
    async query(sql: string, params?: readonly unknown[]) {
      queries.push({ sql, params });
      const text = sql.toLowerCase();
      if (text.includes('from users')) {
        if (script.failOn === 'users') throw new Error('scripted users failure');
        return { rows: [...(script.user ?? [])], rowCount: null };
      }
      if (text.includes('from memberships')) {
        if (script.failOn === 'memberships') throw new Error('scripted memberships failure');
        const rounds = script.membershipRounds ?? [[]];
        const rows = rounds[Math.min(membershipCall, rounds.length - 1)] ?? [];
        membershipCall += 1;
        return { rows: [...rows], rowCount: null };
      }
      if (text.includes('select exists')) {
        if (script.failOn === 'onboarding') throw new Error('scripted onboarding failure');
        return {
          rows: [{ has_personal_workspace: script.hasPersonalWorkspace ?? false }],
          rowCount: null,
        };
      }
      return { rows: [], rowCount: null };
    },
    release() {
      // pooled connection returned to the script — nothing to do
    },
  };

  return { pool: { connect: async () => client } as unknown as Pool, queries };
}

interface ProvisionerSpy {
  readonly provisioner: HostProvisioner;
  readonly calls: { readonly userId: string }[];
}

function provisionerSpy(result: HostProvisioningResult | null = null): ProvisionerSpy {
  const calls: { readonly userId: string }[] = [];
  return {
    calls,
    provisioner: {
      platformTenantId: PLATFORM,
      async ensureHostProvisioned(input) {
        calls.push(input);
        return result;
      },
    },
  };
}

const ACTIVE_PLATFORM_USER = [{ status: 'ACTIVE', deleted_at: null, tenant_id: PLATFORM }];
const OWNER_ROW = [{ workspace_id: W1, role: 'OWNER', kind: 'PERSONAL', owner_user_id: USER }];

function hasForUpdate(queries: readonly RecordedQuery[]): boolean {
  return queries.some((query) => /for update/i.test(query.sql));
}

function expectNoWriteTransaction(queries: readonly RecordedQuery[]): void {
  expect(hasForUpdate(queries)).toBe(false);
  expect(queries.some((query) => /\b(insert|update|delete)\b/i.test(query.sql))).toBe(false);
}

async function resolve(
  pool: Pool,
  provisionHost?: HostProvisioner,
  session: AuthSessionSnapshot = SESSION,
) {
  const resolver = createUserPrincipalResolver(
    pool,
    provisionHost === undefined ? {} : { provisionHost },
  );
  return resolver({ session, realm: 'customer', headers: new Headers() });
}

describe('principal resolver — account status (P6-01R §D2; FR-USER-04)', () => {
  it('a SUSPENDED account is refused with 403 ACCOUNT_SUSPENDED before any membership read', async () => {
    const { pool, queries } = scriptedPool({
      user: [{ status: 'SUSPENDED', deleted_at: null, tenant_id: PLATFORM }],
    });
    const spy = provisionerSpy();

    const error = await resolve(pool, spy.provisioner).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ code: 'ACCOUNT_SUSPENDED', httpStatus: 403 });
    expect(spy.calls).toHaveLength(0);
    expect(queries.some((q) => q.sql.toLowerCase().includes('from memberships'))).toBe(false);
    expect(queries.some((q) => q.sql === 'COMMIT')).toBe(true);
  });

  it('a DELETED status, a soft-deleted row or a missing row resolves to null (401)', async () => {
    for (const user of [
      [{ status: 'DELETED', deleted_at: null, tenant_id: PLATFORM }],
      [{ status: 'ACTIVE', deleted_at: new Date('2026-12-15T00:00:00Z'), tenant_id: PLATFORM }],
      [],
    ]) {
      const { pool } = scriptedPool({ user });
      const spy = provisionerSpy();
      expect(await resolve(pool, spy.provisioner)).toBeNull();
      expect(spy.calls).toHaveLength(0);
    }
  });

  it('an ACTIVE account (and a PENDING_DELETION grace-window account) still resolves', async () => {
    for (const status of ['ACTIVE', 'PENDING_DELETION']) {
      const { pool, queries } = scriptedPool({
        user: [{ status, deleted_at: null, tenant_id: PLATFORM }],
        membershipRounds: [OWNER_ROW],
      });
      const actor = await resolve(pool);
      expect(actor?.type).toBe('user');
      if (actor?.type !== 'user') throw new Error('expected a user actor');
      expect(actor.workspaceRoles).toEqual({ [W1]: 'owner' });
      expectNoWriteTransaction(queries);
    }
  });
});

describe('principal resolver — provisioning only for a never-onboarded platform host (P6-01R §D1/§D3)', () => {
  it('active personal-OWNER membership → actor with the role map; provisioner never called; no FOR UPDATE', async () => {
    const { pool, queries } = scriptedPool({
      user: ACTIVE_PLATFORM_USER,
      membershipRounds: [OWNER_ROW],
    });
    const spy = provisionerSpy();

    const actor = await resolve(pool, spy.provisioner);

    expect(actor?.type).toBe('user');
    if (actor?.type !== 'user') throw new Error('expected a user actor');
    expect(actor.tenantId).toBe(idOf<'TenantId'>(PLATFORM));
    expect(actor.workspaceRoles).toEqual({ [W1]: 'owner' as WorkspaceRole });
    expect(spy.calls).toHaveLength(0);
    expect(queries.some((q) => /for update/i.test(q.sql))).toBe(false);
    // One read-only transaction; the ordinary host never triggers the onboarding probe.
    expect(queries.filter((q) => q.sql.toLowerCase().includes('select exists'))).toHaveLength(0);
  });

  it('revoked personal-OWNER membership (workspace still exists) → 0 provisioner calls, empty roles', async () => {
    // `readMembershipRows` filters `revoked_at IS NULL`, so the revoked row is not in the
    // active rows; the workspace row still exists (`hasPersonalWorkspace` = true).
    const { pool, queries } = scriptedPool({
      user: ACTIVE_PLATFORM_USER,
      membershipRounds: [[]],
      hasPersonalWorkspace: true,
    });
    const spy = provisionerSpy({
      tenantId: PLATFORM,
      workspaceId: W1,
      membershipId: '01900000-0000-7000-8000-000000000301',
      workspaceCreated: false,
      membershipCreated: true,
    });

    const actor = await resolve(pool, spy.provisioner);

    expect(spy.calls).toHaveLength(0);
    expect(actor?.type).toBe('user');
    if (actor?.type !== 'user') throw new Error('expected a user actor');
    expect(actor.workspaceRoles).toEqual({});
    expectNoWriteTransaction(queries);
  });

  it('soft-deleted personal workspace (no active membership) → 0 provisioner calls, empty roles', async () => {
    const { pool, queries } = scriptedPool({
      user: ACTIVE_PLATFORM_USER,
      membershipRounds: [[]],
      hasPersonalWorkspace: true,
    });
    const spy = provisionerSpy();

    const actor = await resolve(pool, spy.provisioner);

    expect(spy.calls).toHaveLength(0);
    if (actor?.type !== 'user') throw new Error('expected a user actor');
    expect(actor.workspaceRoles).toEqual({});
    expectNoWriteTransaction(queries);
  });

  it('B2B (non-platform tenant) user → 0 provisioner calls, empty roles, one read-only transaction', async () => {
    const b2bSession = sessionFor(USER, B2B_TENANT);
    const { pool, queries } = scriptedPool({
      user: [{ status: 'ACTIVE', deleted_at: null, tenant_id: B2B_TENANT }],
      membershipRounds: [[]],
      hasPersonalWorkspace: false,
    });
    const spy = provisionerSpy();

    const actor = await resolve(pool, spy.provisioner, b2bSession);

    expect(spy.calls).toHaveLength(0);
    if (actor?.type !== 'user') throw new Error('expected a user actor');
    expect(actor.workspaceRoles).toEqual({});
    expectNoWriteTransaction(queries);
  });

  it('a platform host with no personal workspace at all → provisioner called once, memberships re-read', async () => {
    const { pool, queries } = scriptedPool({
      user: ACTIVE_PLATFORM_USER,
      membershipRounds: [[], OWNER_ROW],
      hasPersonalWorkspace: false,
    });
    const spy = provisionerSpy({
      tenantId: PLATFORM,
      workspaceId: W1,
      membershipId: '01900000-0000-7000-8000-000000000301',
      workspaceCreated: true,
      membershipCreated: true,
    });

    const actor = await resolve(pool, spy.provisioner);

    expect(spy.calls).toEqual([{ userId: USER }]);
    if (actor?.type !== 'user') throw new Error('expected a user actor');
    expect(actor.workspaceRoles).toEqual({ [W1]: 'owner' });
    // The resolver itself never locks a row; the provisioner owns the FOR UPDATE.
    expect(hasForUpdate(queries)).toBe(false);
    expect(queries.filter((q) => q.sql.toLowerCase().includes('from memberships'))).toHaveLength(2);
  });

  it('a provisioner that returns null leaves the actor with no roles and no re-read', async () => {
    const { pool, queries } = scriptedPool({
      user: ACTIVE_PLATFORM_USER,
      membershipRounds: [[], OWNER_ROW],
      hasPersonalWorkspace: false,
    });
    const spy = provisionerSpy(null);

    const actor = await resolve(pool, spy.provisioner);

    expect(spy.calls).toHaveLength(1);
    if (actor?.type !== 'user') throw new Error('expected a user actor');
    expect(actor.workspaceRoles).toEqual({});
    expect(queries.filter((q) => q.sql.toLowerCase().includes('from memberships'))).toHaveLength(1);
  });

  it('without a provisioner option the resolver is read-only (no calls, no provisioning)', async () => {
    const { pool, queries } = scriptedPool({
      user: ACTIVE_PLATFORM_USER,
      membershipRounds: [[]],
      hasPersonalWorkspace: false,
    });

    const actor = await resolve(pool);

    if (actor?.type !== 'user') throw new Error('expected a user actor');
    expect(actor.workspaceRoles).toEqual({});
    expectNoWriteTransaction(queries);
  });

  it('a failing read rolls the transaction back and rethrows (no swallowed error, no actor)', async () => {
    const { pool, queries } = scriptedPool({
      user: ACTIVE_PLATFORM_USER,
      failOn: 'memberships',
    });

    await expect(resolve(pool, provisionerSpy().provisioner)).rejects.toThrow(
      'scripted memberships failure',
    );
    expect(queries.some((q) => q.sql === 'ROLLBACK')).toBe(true);
  });
});
