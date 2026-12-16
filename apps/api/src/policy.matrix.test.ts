import {
  DECLARED_ACTIONS,
  FixedClock,
  OWNERSHIP_VALUES,
  POLICY_MATRIX,
  POLICY_ROLES,
  STAFF_ROLES,
  STEP_UP_MAX_AGE_MS,
  WORKSPACE_ROLES,
  can,
  idOf,
  ownershipOf,
  type Actor,
  type Ownership,
  type PolicyRole,
  type RequestContext,
  type ResourceRef,
  type StaffRole,
  type WorkspaceRole,
} from '@inv/core';
import { describe, expect, it } from 'vitest';

/**
 * The **generated authorization matrix test** (P5-09; PHASE5-READINESS row P5-09;
 * TEST_STRATEGY.md §2).
 *
 * Everything below is generated from the declaration in
 * `packages/core/src/kernel/security/policy.ts`: `DECLARED_ACTIONS` × `POLICY_ROLES` ×
 * `OWNERSHIP_VALUES`. No cell is written by hand here.
 *
 * It fails when:
 * - an action is declared without matrix rows, or a role/ownership cell is missing (the
 *   completeness block);
 * - `can()` disagrees with the declared cell for any (action, role, ownership) combination;
 * - an independent ownership invariant is broken — host/workspace/partner/guest roles allowed
 *   on another tenant or another event, a staff role whose two cross-scope columns differ, or
 *   `events.suspend` allowed to anyone but staff `admin` (L-18).
 *
 * It lives in `apps/api` on purpose: the CI `authz` job (.github/workflows/ci.yml) runs
 * `pnpm turbo test --filter=@inv/api` when any `policy.ts` path changes, so this file runs
 * exactly then (and in `pnpm test:unit` / `pnpm turbo test`).
 */

const NOW = new Date('2026-12-14T00:00:00Z');

const T1 = idOf<'TenantId'>('01900000-0000-7000-8000-000000000001');
const T2 = idOf<'TenantId'>('01900000-0000-7000-8000-000000000002');
const W1 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000201');
const W2 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000202');
const E1 = idOf<'EventId'>('01900000-0000-7000-8000-000000000501');
const E2 = idOf<'EventId'>('01900000-0000-7000-8000-000000000502');
const E3 = idOf<'EventId'>('01900000-0000-7000-8000-000000000503');
const U1 = idOf<'UserId'>('01900000-0000-7000-8000-000000000101');
const U2 = idOf<'UserId'>('01900000-0000-7000-8000-000000000102');
const STAFF_ID = idOf<'UserId'>('01900000-0000-7000-8000-000000000104');
const PARTNER_USER = idOf<'UserId'>('01900000-0000-7000-8000-000000000105');
const INFLUENCER_ID = idOf<'InfluencerId'>('01900000-0000-7000-8000-000000000601');
const GUEST_ID = idOf<'GuestId'>('01900000-0000-7000-8000-000000000701');
const LINK_ID = idOf<'LinkId'>('01900000-0000-7000-8000-000000000702');

function ctxFor(actor: Actor, now: Date = NOW): RequestContext {
  return {
    requestId: '01900000-0000-7000-8000-000000000901',
    traceId: '',
    realm: 'customer',
    actor,
    tenantId: actor.type === 'user' ? actor.tenantId : null,
    locale: 'en-IN',
    clock: new FixedClock(now),
  };
}

function isStaffPolicyRole(role: PolicyRole): boolean {
  return (STAFF_ROLES as readonly string[]).includes(role);
}

function actorFor(role: PolicyRole): Actor {
  if ((WORKSPACE_ROLES as readonly string[]).includes(role)) {
    return {
      type: 'user',
      userId: U1,
      tenantId: T1,
      workspaceRoles: { [W1]: role as WorkspaceRole },
    };
  }
  if (role === 'influencer') {
    return {
      type: 'partner',
      influencerId: INFLUENCER_ID,
      userId: PARTNER_USER,
      payoutsEnabled: true,
    };
  }
  if (role === 'guest') {
    return {
      type: 'guest',
      linkId: LINK_ID,
      guestId: GUEST_ID,
      eventId: E1,
      capabilities: ['view_invitation'],
    };
  }
  if (role === 'system') {
    return { type: 'system', job: 'risk.score-subject' };
  }
  return {
    type: 'staff',
    staffId: STAFF_ID,
    roles: [role as StaffRole],
    mfa: true,
    stepUpAt: NOW,
  };
}

/**
 * A resource that `ownershipOf` classifies as the requested ownership for this role's actor
 * (the generated test asserts that for the ownership-scoped roles, so a fixture cannot silently
 * exercise the wrong column). For platform staff and system actors, `other_event` is
 * unreachable by construction (they own no tenant/event) and maps to the `other_tenant` class —
 * the invariant block requires those two columns to agree.
 */
function resourceFor(role: PolicyRole, ownership: Ownership): ResourceRef {
  if (role === 'guest') {
    if (ownership === 'own') return { type: 'guest_view', tenantId: T1, eventId: E1 };
    if (ownership === 'other_event') return { type: 'guest_view', tenantId: T1, eventId: E2 };
    return { type: 'user', tenantId: T1 };
  }
  if (role === 'influencer') {
    if (ownership === 'own')
      return { type: 'influencer_profile', tenantId: T1, ownerId: PARTNER_USER };
    if (ownership === 'other_event')
      return { type: 'event', tenantId: T1, eventId: E2, ownerId: U2 };
    return { type: 'influencer_profile', tenantId: T1, ownerId: 'someone-else' };
  }
  if (isStaffPolicyRole(role) || role === 'system') {
    if (ownership === 'own') {
      return {
        type: 'session',
        id: 'sess-1',
        tenantId: T1,
        ownerId: role === 'system' ? 'system:risk.score-subject' : STAFF_ID,
      };
    }
    return { type: 'event', id: E1, tenantId: T1, workspaceId: W1, eventId: E1, ownerId: U1 };
  }
  // Workspace roles.
  if (ownership === 'own') {
    return { type: 'event', id: E1, tenantId: T1, workspaceId: W1, eventId: E1, ownerId: U1 };
  }
  if (ownership === 'other_tenant') {
    return { type: 'event', id: E3, tenantId: T2, workspaceId: W2, eventId: E3, ownerId: U2 };
  }
  return { type: 'event', id: E2, tenantId: T1, workspaceId: W2, eventId: E2, ownerId: U2 };
}

// ---------------------------------------------------------------------------
// 1. The generated table: every role × action × ownership combination
// ---------------------------------------------------------------------------

const COMBINATIONS = DECLARED_ACTIONS.flatMap((definition) =>
  POLICY_ROLES.flatMap((role) =>
    OWNERSHIP_VALUES.map((ownership) => ({
      action: definition.action,
      role,
      ownership,
    })),
  ),
);

const EXPECTED_COMBINATIONS =
  DECLARED_ACTIONS.length * POLICY_ROLES.length * OWNERSHIP_VALUES.length;

describe('generated authorization matrix — every role × action × ownership', () => {
  it(`enumerates all declared combinations (${DECLARED_ACTIONS.length} actions × ${POLICY_ROLES.length} roles × ${OWNERSHIP_VALUES.length} ownerships = ${EXPECTED_COMBINATIONS})`, () => {
    expect(COMBINATIONS).toHaveLength(EXPECTED_COMBINATIONS);
    const keys = new Set(COMBINATIONS.map((c) => `${c.action}|${c.role}|${c.ownership}`));
    expect(keys.size).toBe(EXPECTED_COMBINATIONS);
  });

  for (const { action, role, ownership } of COMBINATIONS) {
    it(`${action} · ${role} · ${ownership}`, () => {
      const actor = actorFor(role);
      const resource = resourceFor(role, ownership);

      // The fixture must really be the ownership class it claims (ownership-scoped roles).
      if (!isStaffPolicyRole(role) && role !== 'system') {
        expect(ownershipOf(actor, resource)).toBe(ownership);
      }

      const expected = POLICY_MATRIX[action]?.roles[role]?.[ownership];
      expect(['allow', 'deny']).toContain(expected);

      const decision = can(actor, action, resource, ctxFor(actor));
      expect(decision.allow, `${action} ${role} ${ownership}`).toBe(expected === 'allow');
    });
  }
});

// ---------------------------------------------------------------------------
// 2. Declaration completeness: a missing row or an action without rows fails here
// ---------------------------------------------------------------------------

describe('matrix declaration completeness', () => {
  it('declared actions are unique and exactly the matrix keys', () => {
    const declared = DECLARED_ACTIONS.map((definition) => definition.action);
    expect(new Set(declared).size).toBe(declared.length);
    expect(Object.keys(POLICY_MATRIX).sort()).toEqual([...declared].sort());
  });

  it('every action has exactly one row per role and one cell per ownership value', () => {
    const problems: string[] = [];
    for (const definition of DECLARED_ACTIONS) {
      const policy: (typeof POLICY_MATRIX)[keyof typeof POLICY_MATRIX] | undefined =
        POLICY_MATRIX[definition.action];
      if (policy === undefined) {
        problems.push(`${definition.action}: no matrix entry`);
        continue;
      }
      const roleKeys = Object.keys(policy.roles);
      const extraRoles = roleKeys.filter(
        (key) => !(POLICY_ROLES as readonly string[]).includes(key),
      );
      if (extraRoles.length > 0) {
        problems.push(`${definition.action}: undeclared role rows ${extraRoles.join(', ')}`);
      }
      for (const role of POLICY_ROLES) {
        const cells: Readonly<Record<string, string>> | undefined = policy.roles[role];
        if (cells === undefined) {
          problems.push(`${definition.action} × ${role}: missing row`);
          continue;
        }
        const ownershipKeys = Object.keys(cells).sort();
        if (ownershipKeys.join(',') !== [...OWNERSHIP_VALUES].sort().join(',')) {
          problems.push(
            `${definition.action} × ${role}: ownership cells are [${ownershipKeys.join(', ')}], expected [${[...OWNERSHIP_VALUES].sort().join(', ')}]`,
          );
        }
        for (const ownership of OWNERSHIP_VALUES) {
          const value = cells[ownership];
          if (value !== 'allow' && value !== 'deny') {
            problems.push(`${definition.action} × ${role} × ${ownership}: invalid cell`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 3. Independent invariants — derived from what ownership MEANS, not from the cells
// ---------------------------------------------------------------------------

describe('authorization invariants (independent of the declared cells)', () => {
  const SCOPED_ROLES: readonly PolicyRole[] = [...WORKSPACE_ROLES, 'influencer', 'guest'];

  it('workspace, partner and guest roles are never allowed on another tenant or another event', () => {
    const violations: string[] = [];
    for (const definition of DECLARED_ACTIONS) {
      for (const role of SCOPED_ROLES) {
        for (const ownership of ['other_tenant', 'other_event'] as const) {
          if (POLICY_MATRIX[definition.action].roles[role][ownership] !== 'deny') {
            violations.push(`${definition.action} · ${role} · ${ownership}`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('staff roles: the two cross-scope columns agree (staff own no tenant or event)', () => {
    const violations: string[] = [];
    for (const definition of DECLARED_ACTIONS) {
      for (const role of STAFF_ROLES) {
        const cells = POLICY_MATRIX[definition.action].roles[role];
        if (cells.other_event !== cells.other_tenant) {
          violations.push(
            `${definition.action} · ${role}: other_event=${cells.other_event}, other_tenant=${cells.other_tenant}`,
          );
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('system: the three ownership cells agree for every declared action', () => {
    const violations: string[] = [];
    for (const definition of DECLARED_ACTIONS) {
      const cells = POLICY_MATRIX[definition.action].roles.system;
      if (!(cells.own === cells.other_tenant && cells.other_tenant === cells.other_event)) {
        violations.push(
          `${definition.action} · system: ${cells.own}/${cells.other_tenant}/${cells.other_event}`,
        );
      }
    }
    expect(violations).toEqual([]);
  });

  it('every declared action has at least one deny cell and at least one allow cell', () => {
    for (const definition of DECLARED_ACTIONS) {
      const cells = POLICY_ROLES.flatMap((role) =>
        OWNERSHIP_VALUES.map(
          (ownership) => POLICY_MATRIX[definition.action].roles[role][ownership],
        ),
      );
      expect(
        cells.filter((cell) => cell === 'allow').length,
        `${definition.action} allows`,
      ).toBeGreaterThan(0);
      expect(
        cells.filter((cell) => cell === 'deny').length,
        `${definition.action} denies`,
      ).toBeGreaterThan(0);
    }
  });

  it('event:read is allowed ONLY for the workspace owner on their own event', () => {
    for (const role of POLICY_ROLES) {
      for (const ownership of OWNERSHIP_VALUES) {
        const expected = role === 'owner' && ownership === 'own' ? 'allow' : 'deny';
        expect(POLICY_MATRIX['event:read'].roles[role][ownership], `${role} · ${ownership}`).toBe(
          expected,
        );
      }
    }
  });

  it('the ceremony actions are allowed ONLY for the workspace owner on their own event (P5-17)', () => {
    const ceremonyActions = [
      'event:ceremony.create',
      'event:ceremony.update',
      'event:ceremony.delete',
    ] as const;
    for (const action of ceremonyActions) {
      expect(POLICY_MATRIX[action], `${action} matrix`).toBeDefined();
      for (const role of POLICY_ROLES) {
        for (const ownership of OWNERSHIP_VALUES) {
          const expected = role === 'owner' && ownership === 'own' ? 'allow' : 'deny';
          expect(
            POLICY_MATRIX[action].roles[role][ownership],
            `${action} · ${role} · ${ownership}`,
          ).toBe(expected);
        }
      }
    }
  });

  it('the events-core write actions (P6-02): event:create, event:update, event:archive are allowed ONLY for the workspace owner on `own`', () => {
    const eventActions = ['event:create', 'event:update', 'event:archive'] as const;
    for (const action of eventActions) {
      expect(POLICY_MATRIX[action], `${action} matrix`).toBeDefined();
      for (const role of POLICY_ROLES) {
        for (const ownership of OWNERSHIP_VALUES) {
          const expected = role === 'owner' && ownership === 'own' ? 'allow' : 'deny';
          expect(
            POLICY_MATRIX[action].roles[role][ownership],
            `${action} · ${role} · ${ownership}`,
          ).toBe(expected);
        }
      }
    }
  });

  it('user:read and user:update (P6-01): every authenticated role on `own` only; guest and system denied everywhere', () => {
    for (const action of ['user:read', 'user:update'] as const) {
      expect(POLICY_MATRIX[action], `${action} matrix`).toBeDefined();
      for (const role of POLICY_ROLES) {
        for (const ownership of OWNERSHIP_VALUES) {
          const expected =
            ownership === 'own' && role !== 'guest' && role !== 'system' ? 'allow' : 'deny';
          expect(
            POLICY_MATRIX[action].roles[role][ownership],
            `${action} · ${role} · ${ownership}`,
          ).toBe(expected);
        }
      }
    }
  });

  it('workspace:manage (P6-01 stub): the workspace owner on their own workspace is the only allowed cell', () => {
    expect(POLICY_MATRIX['workspace:manage'], 'workspace:manage matrix').toBeDefined();
    for (const role of POLICY_ROLES) {
      for (const ownership of OWNERSHIP_VALUES) {
        const expected = role === 'owner' && ownership === 'own' ? 'allow' : 'deny';
        expect(
          POLICY_MATRIX['workspace:manage'].roles[role][ownership],
          `workspace:manage · ${role} · ${ownership}`,
        ).toBe(expected);
      }
    }
  });

  it('every declared guest action (P6-05) is allowed ONLY for the workspace owner on `own`', () => {
    const guestActions = [
      'guest:read',
      'guest:create',
      'guest:update',
      'guest:delete',
      'guest:ceremony.set',
    ] as const;
    for (const action of guestActions) {
      expect(POLICY_MATRIX[action], `${action} matrix`).toBeDefined();
      for (const role of POLICY_ROLES) {
        for (const ownership of OWNERSHIP_VALUES) {
          const expected = role === 'owner' && ownership === 'own' ? 'allow' : 'deny';
          expect(
            POLICY_MATRIX[action].roles[role][ownership],
            `${action} · ${role} · ${ownership}`,
          ).toBe(expected);
        }
      }
    }
  });

  it('events.suspend: admin is the only allowed role, system is denied in every ownership (L-18)', () => {
    for (const role of POLICY_ROLES) {
      for (const ownership of OWNERSHIP_VALUES) {
        const expected = role === 'admin' ? 'allow' : 'deny';
        expect(
          POLICY_MATRIX['events.suspend'].roles[role][ownership],
          `${role} · ${ownership}`,
        ).toBe(expected);
      }
    }
  });

  it('every declared link action (P6-06) is allowed ONLY for the workspace owner on `own`', () => {
    const linkActions = [
      'link:generate',
      'link:read',
      'link:revoke',
      'link:regenerate',
      'public_link:read',
      'public_link:update',
    ] as const;
    for (const action of linkActions) {
      expect(POLICY_MATRIX[action], `${action} matrix`).toBeDefined();
      for (const role of POLICY_ROLES) {
        for (const ownership of OWNERSHIP_VALUES) {
          const expected = role === 'owner' && ownership === 'own' ? 'allow' : 'deny';
          expect(
            POLICY_MATRIX[action].roles[role][ownership],
            `${action} · ${role} · ${ownership}`,
          ).toBe(expected);
        }
      }
    }
  });

  it('link.resolve (P6-06): the service actor (system) is the only allowed role; every interactive role is denied', () => {
    expect(POLICY_MATRIX['link.resolve'], 'link.resolve matrix').toBeDefined();
    for (const role of POLICY_ROLES) {
      for (const ownership of OWNERSHIP_VALUES) {
        const expected = role === 'system' ? 'allow' : 'deny';
        expect(
          POLICY_MATRIX['link.resolve'].roles[role][ownership],
          `link.resolve · ${role} · ${ownership}`,
        ).toBe(expected);
      }
    }
    const system: Actor = { type: 'system', job: 'service:link.resolve' };
    const resource: ResourceRef = {
      type: 'link_resolve',
      tenantId: idOf<'TenantId'>('00000000-0000-0000-0000-000000000000'),
    };
    expect(can(system, 'link.resolve', resource, ctxFor(system)).allow).toBe(true);
    for (const role of ['owner', 'co_host', 'viewer', 'admin', 'guest', 'influencer'] as const) {
      const actor = actorFor(role);
      expect(can(actor, 'link.resolve', resource, ctxFor(actor)).allow, role).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// 4. Deny by default: unknown action, unknown role, missing role
// ---------------------------------------------------------------------------

describe('deny by default', () => {
  const ownEvent: ResourceRef = {
    type: 'event',
    id: E1,
    tenantId: T1,
    workspaceId: W1,
    eventId: E1,
    ownerId: U1,
  };

  it('an unknown action is denied with FORBIDDEN', () => {
    const owner = actorFor('owner');
    expect(can(owner, 'billing.refund', ownEvent, ctxFor(owner))).toEqual({
      allow: false,
      reason: 'unknown_action',
      code: 'FORBIDDEN',
    });
  });

  it('an unknown staff role is denied (nothing is granted to an undeclared role)', () => {
    const actor: Actor = {
      type: 'staff',
      staffId: STAFF_ID,
      roles: ['intruder'] as unknown as StaffRole[],
      mfa: true,
      stepUpAt: NOW,
    };
    const decision = can(actor, 'event:read', ownEvent, ctxFor(actor));
    expect(decision).toMatchObject({ allow: false, reason: 'unknown_role', code: 'FORBIDDEN' });
  });

  it('an unknown workspace role is denied', () => {
    const actor: Actor = {
      type: 'user',
      userId: U1,
      tenantId: T1,
      workspaceRoles: { [W1]: 'intruder' as unknown as WorkspaceRole },
    };
    const decision = can(actor, 'event:read', ownEvent, ctxFor(actor));
    expect(decision).toMatchObject({ allow: false, reason: 'unknown_role', code: 'FORBIDDEN' });
  });

  it('an actor with no workspace role is denied a resource action, allowed only its own session', () => {
    const fresh: Actor = { type: 'user', userId: U1, tenantId: T1, workspaceRoles: {} };
    expect(can(fresh, 'event:read', ownEvent, ctxFor(fresh)).allow).toBe(false);
    const ownSession: ResourceRef = { type: 'session', id: 'sess-1', tenantId: T1, ownerId: U1 };
    expect(can(fresh, 'auth.session.read', ownSession, ctxFor(fresh)).allow).toBe(true);
    const otherSession: ResourceRef = { type: 'session', id: 'sess-2', tenantId: T1, ownerId: U2 };
    expect(can(fresh, 'auth.session.read', otherSession, ctxFor(fresh)).allow).toBe(false);
  });

  it('self-only profile actions (P6-01): a fresh host with no workspace role reads/edits only their own profile', () => {
    const fresh: Actor = { type: 'user', userId: U1, tenantId: T1, workspaceRoles: {} };
    const ownProfile: ResourceRef = { type: 'session', id: 'sess-1', tenantId: T1, ownerId: U1 };
    const otherProfile: ResourceRef = { type: 'session', id: 'sess-2', tenantId: T1, ownerId: U2 };
    const otherTenantProfile: ResourceRef = {
      type: 'session',
      id: 'sess-3',
      tenantId: T2,
      ownerId: U1,
    };
    for (const action of ['user:read', 'user:update'] as const) {
      expect(can(fresh, action, ownProfile, ctxFor(fresh)).allow, `${action} own`).toBe(true);
      expect(can(fresh, action, otherProfile, ctxFor(fresh)).allow, `${action} other`).toBe(false);
      expect(
        can(fresh, action, otherTenantProfile, ctxFor(fresh)).allow,
        `${action} other tenant`,
      ).toBe(false);
    }
    const guest = actorFor('guest');
    expect(can(guest, 'user:read', ownProfile, ctxFor(guest)).allow).toBe(false);
    const system = actorFor('system');
    expect(can(system, 'user:update', ownProfile, ctxFor(system)).allow).toBe(false);
  });

  it('a staff actor without MFA is refused MFA_REQUIRED even on an allowed cell', () => {
    const actor: Actor = {
      type: 'staff',
      staffId: STAFF_ID,
      roles: ['admin'],
      mfa: false,
      stepUpAt: NOW,
    };
    expect(can(actor, 'events.suspend', ownEvent, ctxFor(actor))).toMatchObject({
      allow: false,
      reason: 'mfa_required',
      code: 'MFA_REQUIRED',
    });
  });
});

// ---------------------------------------------------------------------------
// 5. The L-18 stub: events.suspend is denied to every system/job actor
// ---------------------------------------------------------------------------

describe('events.suspend stub (L-18, SC-89, SC-16)', () => {
  const eventInT2: ResourceRef = {
    type: 'event',
    id: E3,
    tenantId: T2,
    workspaceId: W2,
    eventId: E3,
    ownerId: U2,
  };

  /** A stub of the risk module's `stopEvent(caseId, reason)` path: it only asks `can()`. */
  function stopEventStub(
    actor: Actor,
    resource: ResourceRef,
  ): { readonly stopped: boolean; readonly code?: string } {
    const decision = can(actor, 'events.suspend', resource, ctxFor(actor));
    if (decision.allow) return { stopped: true };
    return { stopped: false, code: decision.code };
  }

  it('denies every system/job actor, whatever the job name', () => {
    const jobs = [
      'risk.score-subject',
      'risk.case_open',
      'outbox.relay',
      'events.suspend',
      'payouts.execute',
      'retention.purge',
      '*',
    ];
    for (const job of jobs) {
      const actor: Actor = { type: 'system', job };
      expect(can(actor, 'events.suspend', eventInT2, ctxFor(actor))).toMatchObject({
        allow: false,
        code: 'FORBIDDEN',
      });
      expect(stopEventStub(actor, eventInT2)).toEqual({ stopped: false, code: 'FORBIDDEN' });
    }
  });

  it('allows staff admin with a fresh step-up and asks for X-Access-Reason', () => {
    const admin: Actor = {
      type: 'staff',
      staffId: STAFF_ID,
      roles: ['admin'],
      mfa: true,
      stepUpAt: NOW,
    };
    expect(can(admin, 'events.suspend', eventInT2, ctxFor(admin))).toEqual({
      allow: true,
      audit: { reasonRequired: true },
    });
  });

  it('refuses staff admin without step-up or with a stale step-up (SC-16)', () => {
    const noStepUp: Actor = {
      type: 'staff',
      staffId: STAFF_ID,
      roles: ['admin'],
      mfa: true,
    };
    expect(can(noStepUp, 'events.suspend', eventInT2, ctxFor(noStepUp))).toMatchObject({
      allow: false,
      reason: 'step_up_required',
      code: 'STEP_UP_REQUIRED',
    });

    const stale: Actor = {
      type: 'staff',
      staffId: STAFF_ID,
      roles: ['admin'],
      mfa: true,
      stepUpAt: new Date(NOW.getTime() - STEP_UP_MAX_AGE_MS - 1),
    };
    expect(can(stale, 'events.suspend', eventInT2, ctxFor(stale))).toMatchObject({
      allow: false,
      reason: 'step_up_expired',
      code: 'STEP_UP_REQUIRED',
    });
  });

  it('denies every non-admin role, including the other staff roles', () => {
    for (const role of POLICY_ROLES) {
      if (role === 'admin') continue;
      const actor = actorFor(role);
      expect(can(actor, 'events.suspend', eventInT2, ctxFor(actor)).allow, role).toBe(false);
    }
  });
});
