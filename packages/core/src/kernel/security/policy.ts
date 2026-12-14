import type { Actor, Realm, RequestContext } from '../context.ts';
import type { EventId, TenantId, WorkspaceId } from '../ids.ts';

/**
 * The policy engine and the authorization matrix (KERNEL.md §9; ADR-014 §3; SC-20; P5-09).
 *
 * One file declares "who may do what to whose thing":
 *
 *   - `POLICY_ROLES`     the roles ADR-005 §3 names: six platform (staff) roles, three workspace
 *                        roles, plus `influencer`, `guest` and `system`;
 *   - `OWNERSHIP_VALUES` the three ownership classes the readiness row names: `own`,
 *                        `other_tenant`, `other_event`;
 *   - `DECLARED_ACTIONS` every action an endpoint can perform (action id + its source);
 *   - `POLICY_MATRIX`    the full roles × ownership decision table, one explicit cell per
 *                        combination (`allow` / `deny`). There is no default-allow cell and no
 *                        wildcard role: a combination that is not declared `allow` is denied.
 *
 * `can(actor, action, resource, ctx)` is pure: actor roles and ownership are derived from the
 * actor and the already-loaded resource (no I/O — the caller loads the resource first, KERNEL.md
 * §9). Unknown action, unknown role, a missing row or an actor with no recognised role are all
 * denied. `events.suspend` is denied to every system/job actor by its rows (L-18; SC-89) and the
 * test suite proves it with a stub.
 *
 * No role inheritance is assumed anywhere: a role is allowed only where a cited document names
 * it for that action. That is why `super_admin` is denied on `events.suspend` (MODULE_SPECS §9
 * names `admin` for `staff:event.suspend`) — a documented role hierarchy, if wanted, is an
 * ih-architect ruling, not a silent policy-engine default.
 */

// ---------------------------------------------------------------------------
// Roles (ADR-005 §3; KERNEL.md §9)
// ---------------------------------------------------------------------------

export const STAFF_ROLES = [
  'super_admin',
  'admin',
  'finance',
  'marketing',
  'support',
  'template_designer',
] as const;

export const WORKSPACE_ROLES = ['owner', 'co_host', 'viewer'] as const;

export const OTHER_ROLES = ['influencer', 'guest', 'system'] as const;

export const POLICY_ROLES = [...WORKSPACE_ROLES, ...STAFF_ROLES, ...OTHER_ROLES] as const;

export type StaffPolicyRole = (typeof STAFF_ROLES)[number];
export type WorkspacePolicyRole = (typeof WORKSPACE_ROLES)[number];
export type PolicyRole = (typeof POLICY_ROLES)[number];

const POLICY_ROLE_SET: ReadonlySet<string> = new Set(POLICY_ROLES);
const STAFF_ROLE_SET: ReadonlySet<string> = new Set(STAFF_ROLES);
const WORKSPACE_ROLE_SET: ReadonlySet<string> = new Set(WORKSPACE_ROLES);

export function isPolicyRole(value: string): value is PolicyRole {
  return POLICY_ROLE_SET.has(value);
}

function isStaffPolicyRole(value: string): value is StaffPolicyRole {
  return STAFF_ROLE_SET.has(value);
}

function isWorkspacePolicyRole(value: string): value is WorkspacePolicyRole {
  return WORKSPACE_ROLE_SET.has(value);
}

// ---------------------------------------------------------------------------
// Ownership (PHASE5-READINESS.md row P5-09; TEST_STRATEGY.md §2)
// ---------------------------------------------------------------------------

export const OWNERSHIP_VALUES = ['own', 'other_tenant', 'other_event'] as const;

export type Ownership = (typeof OWNERSHIP_VALUES)[number];

function isOwnership(value: string): value is Ownership {
  return value === 'own' || value === 'other_tenant' || value === 'other_event';
}

/**
 * A resource the caller has already loaded. `tenantId` is required (KERNEL.md §9): tenancy is
 * always known before a decision is asked for. For a self-only resource (a session, an account)
 * `ownerId` is the actor's own id and `tenantId` is the actor's home tenant.
 */
export interface ResourceRef {
  readonly type: string;
  readonly id?: string;
  readonly tenantId: TenantId;
  readonly workspaceId?: WorkspaceId;
  readonly eventId?: EventId;
  readonly ownerId?: string;
}

// ---------------------------------------------------------------------------
// Actions — every action an endpoint can perform names its source here
// ---------------------------------------------------------------------------

export interface PolicyActionRequirements {
  /** SC-16 / KERNEL.md §9: the action needs step-up re-authentication (staff). */
  readonly stepUp?: boolean;
  /** SC-23 / KERNEL.md §9: staff access to customer data needs X-Access-Reason. */
  readonly auditReason?: boolean;
}

export interface PolicyActionDefinition {
  readonly action: string;
  readonly module: string;
  /** The file + wording the rule comes from; no rule exists without a source. */
  readonly source: string;
  readonly summary: string;
  /** Self-only actions act on the caller's own session/account ("self only", MODULE_SPECS §1). */
  readonly selfOnly?: boolean;
  readonly requires?: PolicyActionRequirements;
}

/**
 * The declared action list. Adding an action here without complete rows in `POLICY_MATRIX`
 * fails both typecheck and the generated matrix test (apps/api/src/policy.matrix.test.ts).
 *
 * Naming: `events.suspend` is the exact action string the readiness row and
 * DEVELOPMENT_STANDARDS §12 use for the L-18 stub; `event:read` follows the `event:*` policy
 * name in MODULE_SPECS §9 (and KERNEL.md §9's `${string}:${string}` action shape).
 */
export const DECLARED_ACTIONS = [
  {
    action: 'auth.session.read',
    module: 'auth',
    source:
      'MODULE_SPECS.md §1 auth ("Policies: self only"); ENDPOINT_CATALOGUE_R1 §1 GET /auth/session (C/S/P)',
    summary: 'Read the calling session — self only, on the caller’s own session resource',
    selfOnly: true,
  },
  {
    action: 'event:read',
    module: 'events',
    source:
      'MODULE_SPECS.md §9 events ("event:* for the workspace owner (co-hosts per their permissions)"); ' +
      'co-host permission list (§3 tenants) names no event-read permission',
    summary: 'Read an event — the workspace owner on their own event only (protected example)',
  },
  {
    action: 'events.suspend',
    module: 'events',
    source:
      'MODULE_SPECS.md §9 events ("staff:event.suspend (admin + step-up)"); SECURITY_CONTROLS SC-89 ' +
      'and SC-16; L-18; ENDPOINT_CATALOGUE_R1 §15 POST /admin/events/{eventId}/suspend (admin ‡)',
    summary:
      'Stop an event — staff admin only, with step-up and an access reason; never a system/job actor (L-18)',
    requires: { stepUp: true, auditReason: true },
  },
  {
    action: 'event:ceremony.create',
    module: 'events',
    source:
      'MODULE_SPECS.md §9 events ("Policies: `event:*` for the workspace owner (co-hosts per their ' +
      'permissions)", interface `addCeremony`); ENDPOINT_CATALOGUE_R1 §5 POST ' +
      '/events/{eventId}/ceremonies (C, user-write); FR-EVT-03, L-2. The co-host permission list ' +
      '(`docs/api/ENDPOINT_CATALOGUE_R1.md` §22: guests.view, guests.edit, content.edit, ' +
      'links.share, rsvp.view, shagun.view, gallery.moderate) names no function-management permission',
    summary:
      'Create a function (ceremony) on an event — the workspace owner on their own event only',
  },
  {
    action: 'event:ceremony.update',
    module: 'events',
    source:
      'MODULE_SPECS.md §9 events ("Policies: `event:*` for the workspace owner (co-hosts per their ' +
      'permissions)", interface `updateCeremony`); ENDPOINT_CATALOGUE_R1 §5 PATCH ' +
      '/events/{eventId}/ceremonies/{ceremonyId} (C, user-write, If-Match); FR-EVT-03, L-2',
    summary: 'Edit a function (ceremony) of an event — the workspace owner on their own event only',
  },
  {
    action: 'event:ceremony.delete',
    module: 'events',
    source:
      'MODULE_SPECS.md §9 events ("Policies: `event:*` for the workspace owner (co-hosts per their ' +
      'permissions)", interface `removeCeremony`); ENDPOINT_CATALOGUE_R1 §5 DELETE ' +
      '/events/{eventId}/ceremonies/{ceremonyId} (C, user-write); FR-EVT-03, L-2',
    summary:
      'Remove a function (ceremony) from an event (soft delete, guest ticks removed) — the workspace owner on their own event only',
  },
] as const satisfies readonly PolicyActionDefinition[];

export type PolicyAction = (typeof DECLARED_ACTIONS)[number]['action'];

const ACTION_INDEX: ReadonlyMap<string, PolicyActionDefinition> = new Map(
  DECLARED_ACTIONS.map((definition) => [definition.action, definition]),
);

export function isPolicyAction(value: string): value is PolicyAction {
  return ACTION_INDEX.has(value);
}

// ---------------------------------------------------------------------------
// The matrix: roles × actions × ownership, declared cell by cell
// ---------------------------------------------------------------------------

export type PolicyCell = 'allow' | 'deny';

export type OwnershipCells = Readonly<Record<Ownership, PolicyCell>>;
export type RoleRow = Readonly<Record<PolicyRole, OwnershipCells>>;

export interface ActionPolicy {
  readonly roles: RoleRow;
}

/**
 * Every cell is written out. `own` means the resource is inside the actor's own scope; for a
 * workspace role that is the same tenant AND a workspace the actor holds a role in; for a guest
 * it is the token's own event; for a partner it is a resource the partner owns; for a staff or
 * system actor `own` is a resource whose `ownerId` is the actor (their own session/account).
 * Platform actors have no tenant ownership: every tenant-scoped resource is `other_tenant` to
 * them, and `other_event` is unreachable for them (kept equal to `other_tenant`; the generated
 * test asserts that).
 *
 * Denials are the point (the card: "a matrix whose every cell is allow proves nothing"):
 * - host/workspace/partner/guest roles are NEVER allowed on another tenant or another event;
 * - `event:read` is allowed ONLY for the workspace owner on their own event;
 * - `events.suspend` is allowed ONLY for staff `admin` (any ownership), never for `system`
 *   or any other role, and requires a fresh step-up plus `X-Access-Reason` (L-18; SC-89).
 */
export const POLICY_MATRIX: Readonly<Record<PolicyAction, ActionPolicy>> = {
  'auth.session.read': {
    roles: {
      owner: { own: 'allow', other_tenant: 'deny', other_event: 'deny' },
      co_host: { own: 'allow', other_tenant: 'deny', other_event: 'deny' },
      viewer: { own: 'allow', other_tenant: 'deny', other_event: 'deny' },
      super_admin: { own: 'allow', other_tenant: 'deny', other_event: 'deny' },
      admin: { own: 'allow', other_tenant: 'deny', other_event: 'deny' },
      finance: { own: 'allow', other_tenant: 'deny', other_event: 'deny' },
      marketing: { own: 'allow', other_tenant: 'deny', other_event: 'deny' },
      support: { own: 'allow', other_tenant: 'deny', other_event: 'deny' },
      template_designer: { own: 'allow', other_tenant: 'deny', other_event: 'deny' },
      influencer: { own: 'allow', other_tenant: 'deny', other_event: 'deny' },
      guest: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      system: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
    },
  },
  'event:read': {
    roles: {
      owner: { own: 'allow', other_tenant: 'deny', other_event: 'deny' },
      co_host: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      viewer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      super_admin: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      admin: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      finance: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      marketing: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      support: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      template_designer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      influencer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      guest: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      system: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
    },
  },
  'events.suspend': {
    roles: {
      owner: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      co_host: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      viewer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      super_admin: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      admin: { own: 'allow', other_tenant: 'allow', other_event: 'allow' },
      finance: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      marketing: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      support: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      template_designer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      influencer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      guest: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      system: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
    },
  },
  // The events module's functions (ceremonies): like `event:read`, the workspace owner on
  // their own event is the only allowed cell. Co-hosts hold no function-management permission
  // (catalogue §22 lists none), staff roles hold no ceremony action in MODULE_SPECS §9, and
  // every other ownership class is denied by the invariant row.
  'event:ceremony.create': {
    roles: {
      owner: { own: 'allow', other_tenant: 'deny', other_event: 'deny' },
      co_host: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      viewer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      super_admin: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      admin: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      finance: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      marketing: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      support: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      template_designer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      influencer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      guest: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      system: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
    },
  },
  'event:ceremony.update': {
    roles: {
      owner: { own: 'allow', other_tenant: 'deny', other_event: 'deny' },
      co_host: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      viewer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      super_admin: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      admin: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      finance: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      marketing: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      support: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      template_designer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      influencer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      guest: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      system: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
    },
  },
  'event:ceremony.delete': {
    roles: {
      owner: { own: 'allow', other_tenant: 'deny', other_event: 'deny' },
      co_host: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      viewer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      super_admin: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      admin: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      finance: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      marketing: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      support: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      template_designer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      influencer: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      guest: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
      system: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
    },
  },
};

// ---------------------------------------------------------------------------
// Decision and engine
// ---------------------------------------------------------------------------

/**
 * SC-16: "Step-up re-authentication (within 5 min)".
 *
 * KERNEL.md §9 says "within 10 minutes" for the same control — a conflict between two baseline
 * documents; the stricter security-control figure (5 min) is used and the discrepancy is
 * recorded as a question to ih-architect on card P5-09 (never silently averaged).
 */
export const STEP_UP_MAX_AGE_MS = 5 * 60 * 1000;

/** Registry error codes the policy layer can refuse with (packages/contracts/src/errors.ts). */
export type PolicyDenyCode =
  'FORBIDDEN' | 'STEP_UP_REQUIRED' | 'MFA_REQUIRED' | 'ACCESS_REASON_REQUIRED';

export type PolicyDecision =
  | {
      readonly allow: true;
      /** KERNEL.md §9: staff access to customer data needs X-Access-Reason. */
      readonly audit?: { readonly reasonRequired: true };
    }
  | {
      readonly allow: false;
      /** Machine-readable internal reason for the deny log; never sent to the caller. */
      readonly reason: string;
      /** The registry code the enforcement point refuses with. */
      readonly code: PolicyDenyCode;
    };

function deny(reason: string, code: PolicyDenyCode = 'FORBIDDEN'): PolicyDecision {
  return { allow: false, reason, code };
}

/** The realm an actor belongs to (ADR-014 §2 realms; KERNEL.md §2). */
export function actorRealm(actor: Actor): Realm {
  switch (actor.type) {
    case 'user':
      return 'customer';
    case 'staff':
      return 'staff';
    case 'partner':
      return 'partner';
    case 'guest':
      return 'guest';
    case 'system':
      return 'system';
  }
}

/** The home tenant of an actor, or null for the actors that carry none (staff/guest/system). */
export function actorTenantId(actor: Actor): TenantId | null {
  return actor.type === 'user' ? actor.tenantId : null;
}

/**
 * The ownership class of `resource` relative to `actor`.
 *
 * - user:   other tenant → `other_tenant`; same tenant but a workspace the actor holds no role
 *           in → `other_event`; otherwise (own workspace, or the actor's own account/session
 *           resource whose `ownerId` is the actor) → `own`.
 * - partner: a resource whose `ownerId` is the partner's user/influencer id → `own`; anything
 *           event-scoped → `other_event`; anything else → `other_tenant`.
 * - guest:  the token's own event → `own`; another event → `other_event`; a non-event resource
 *           → `other_tenant`.
 * - staff:  platform staff own no tenant/event; a resource whose `ownerId` is the staff member
 *           (their own session) → `own`; every tenant-scoped resource → `other_tenant`.
 * - system: jobs own nothing → `other_tenant`.
 */
export function ownershipOf(actor: Actor, resource: ResourceRef): Ownership {
  switch (actor.type) {
    case 'user': {
      if (resource.tenantId !== actor.tenantId) return 'other_tenant';
      if (resource.workspaceId !== undefined) {
        return actor.workspaceRoles[resource.workspaceId] !== undefined ? 'own' : 'other_event';
      }
      if (resource.ownerId !== undefined) {
        return resource.ownerId === actor.userId ? 'own' : 'other_event';
      }
      return 'own';
    }
    case 'partner': {
      if (
        resource.ownerId !== undefined &&
        (resource.ownerId === actor.userId || resource.ownerId === actor.influencerId)
      ) {
        return 'own';
      }
      return resource.eventId !== undefined ? 'other_event' : 'other_tenant';
    }
    case 'guest': {
      if (resource.eventId !== undefined) {
        return resource.eventId === actor.eventId ? 'own' : 'other_event';
      }
      return 'other_tenant';
    }
    case 'staff':
      return resource.ownerId !== undefined && resource.ownerId === actor.staffId
        ? 'own'
        : 'other_tenant';
    case 'system':
      return 'other_tenant';
  }
}

/**
 * The recognised roles an actor holds for this resource. Values that are not declared roles are
 * dropped (an unknown role never grants anything and never throws). For a workspace resource the
 * actor's role in that workspace is the single role; otherwise every workspace role the actor
 * holds is considered and any one allow cell grants (staff may hold several staff roles).
 */
export function rolesOf(actor: Actor, resource: ResourceRef): PolicyRole[] {
  switch (actor.type) {
    case 'user': {
      if (resource.workspaceId !== undefined) {
        const direct = actor.workspaceRoles[resource.workspaceId];
        if (direct !== undefined) {
          return isWorkspacePolicyRole(direct) ? [direct] : [];
        }
      }
      const held = new Set<PolicyRole>();
      for (const role of Object.values(actor.workspaceRoles)) {
        if (isWorkspacePolicyRole(role)) held.add(role);
      }
      return [...held];
    }
    case 'staff': {
      const held = new Set<PolicyRole>();
      for (const role of actor.roles) {
        if (isStaffPolicyRole(role)) held.add(role);
      }
      return [...held];
    }
    case 'partner':
      return ['influencer'];
    case 'guest':
      return ['guest'];
    case 'system':
      return ['system'];
  }
}

function isAuthenticatedSelfPrincipal(actor: Actor): boolean {
  return actor.type === 'user' || actor.type === 'partner';
}

function applyRequirements(
  definition: PolicyActionDefinition,
  actor: Actor,
  ctx: RequestContext,
): PolicyDecision {
  if (definition.requires?.stepUp === true) {
    if (actor.type !== 'staff' || actor.stepUpAt === undefined) {
      return deny('step_up_required', 'STEP_UP_REQUIRED');
    }
    const ageMs = ctx.clock.now().getTime() - actor.stepUpAt.getTime();
    if (ageMs < 0 || ageMs > STEP_UP_MAX_AGE_MS) {
      return deny('step_up_expired', 'STEP_UP_REQUIRED');
    }
  }
  if (definition.requires?.auditReason === true) {
    return { allow: true, audit: { reasonRequired: true } };
  }
  return { allow: true };
}

/**
 * `can(actor, action, resource, ctx)` — KERNEL.md §9, ADR-014 §3, SC-20.
 *
 * Default is deny: an unknown action, an actor with no recognised role, a missing matrix row or
 * an ownership class that is not declared `allow` all return `{ allow: false }`. A staff actor
 * without MFA is refused `MFA_REQUIRED` (ADR-014 §2: mandatory MFA in the staff realm) and an
 * action that declares `requires.stepUp` refuses a missing or stale step-up with
 * `STEP_UP_REQUIRED`. A self-only action on the actor's own resource is granted to any
 * authenticated customer/partner principal even with no workspace membership yet (a fresh
 * sign-up has no workspace row until the tenants module provisions it — P5-08c's E2E is a
 * signed-up user reading `/v1/auth/session`).
 */
export function can(
  actor: Actor,
  action: string,
  resource: ResourceRef,
  ctx: RequestContext,
): PolicyDecision {
  const definition = ACTION_INDEX.get(action);
  if (definition === undefined) {
    return deny('unknown_action');
  }

  if (actor.type === 'staff' && actor.mfa !== true) {
    return deny('mfa_required', 'MFA_REQUIRED');
  }

  const ownership = ownershipOf(actor, resource);
  if (!isOwnership(ownership)) {
    return deny('unknown_ownership');
  }

  const roles = rolesOf(actor, resource);
  if (roles.length === 0) {
    if (
      definition.selfOnly === true &&
      ownership === 'own' &&
      isAuthenticatedSelfPrincipal(actor)
    ) {
      return applyRequirements(definition, actor, ctx);
    }
    return deny('unknown_role');
  }

  const matrix = POLICY_MATRIX[definition.action as PolicyAction];
  if (matrix === undefined) {
    return deny('missing_row');
  }

  let allowed = false;
  for (const role of roles) {
    const row = matrix.roles[role];
    if (row === undefined) return deny('missing_row');
    const cell = row[ownership];
    if (cell === undefined) return deny('missing_row');
    if (cell === 'allow') allowed = true;
  }

  if (!allowed) {
    return deny(`denied:${ownership}`);
  }
  return applyRequirements(definition, actor, ctx);
}
