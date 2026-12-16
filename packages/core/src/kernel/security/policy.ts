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
      'MODULE_SPECS.md §9 events ("Policies: `event:*` for the workspace owner (co-hosts per their permissions)", ' +
      'interfaces `getEvent`, `listEvents`); ENDPOINT_CATALOGUE_R1 §5 GET /events and ' +
      'GET /events/{eventId} (event + readiness checklist), GET /events/{eventId}/link-lifetime, ' +
      'GET /events/{eventId}/calendar.ics; FR-EVT-01, 06; L-1; co-host permission list (§22) names ' +
      'no event-read permission',
    summary:
      'Read an event, its readiness checklist, its link lifetime and its calendar — the workspace owner on their own event only',
  },
  // P6-02 (PHASE6-PLAN §P6-02): the events core writes. Like `event:read`, the workspace owner
  // on their own event is the only allowed cell (MODULE_SPECS §9: "`event:*` for the workspace
  // owner"); co-hosts hold no event-level permission in the catalogue §22 list and every other
  // ownership class is denied by the invariant row.
  {
    action: 'event:create',
    module: 'events',
    source:
      'MODULE_SPECS.md §9 events ("Policies: `event:*` for the workspace owner (co-hosts per their ' +
      'permissions)", interface `createEvent`); ENDPOINT_CATALOGUE_R1 §5 POST /events (C, ' +
      'Idempotency-Key); FR-EVT-01; ADR-009 (children flag)',
    summary:
      'Create an event in the caller’s personal workspace — the workspace owner on their own workspace only',
  },
  {
    action: 'event:update',
    module: 'events',
    source:
      'MODULE_SPECS.md §9 events ("Policies: `event:*` for the workspace owner (co-hosts per their ' +
      'permissions)", interface `updateEvent`); ENDPOINT_CATALOGUE_R1 §5 PATCH /events/{eventId} ' +
      '(C, If-Match); FR-EVT-01, EVT-04',
    summary:
      'Edit an event (details, venue, slug, dates) — the workspace owner on their own event only',
  },
  {
    action: 'event:archive',
    module: 'events',
    source:
      'MODULE_SPECS.md §9 events ("Policies: `event:*` for the workspace owner (co-hosts per their ' +
      'permissions)", interface `archive`); ENDPOINT_CATALOGUE_R1 §5 POST /events/{eventId}/archive ' +
      '(C, naturally idempotent); FR-EVT-02',
    summary:
      'Archive an event (DRAFT, PUBLISHED or ENDED → ARCHIVED) — the workspace owner on their own event only',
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
  // P6-04 (PHASE6-PLAN §P6-04): the customization module — the invitation studio. MODULE_SPECS
  // §10 names `invitation:edit|publish` for the workspace owner and says a co-host with
  // `content.edit` may edit but not publish; the policy engine cannot express co-host scoped
  // permissions yet (PHASE6-PLAN §6 G7 — the engine extension lands with P6-17), so until then
  // every co-host cell is denied (safe by default) and the workspace owner on their own event
  // is the single allowed cell per action. `invitation:read` and `invitation:unpublish` are
  // the card's two PROPOSED companions of the named pair; `entitlement:check` is the internal
  // entitlement module check publish calls (MODULE_SPECS §6: "Policies: read own").
  {
    action: 'invitation:read',
    module: 'customization',
    source:
      'MODULE_SPECS.md §10 customization (interfaces `getDraft`, `listRevisions`; "Policies: ' +
      '`invitation:edit|publish` for the workspace owner (co-host with `content.edit` may edit, ' +
      'not publish)"); ENDPOINT_CATALOGUE_R1 §6 GET /events/{eventId}/invitation/draft and ' +
      'GET /events/{eventId}/invitation/revisions; PHASE6-PLAN §P6-04; FR-CUST-01, 04',
    summary:
      'Read the invitation draft and its revisions — the workspace owner on their own event only',
  },
  {
    action: 'invitation:edit',
    module: 'customization',
    source:
      'MODULE_SPECS.md §10 customization ("Policies: `invitation:edit|publish` for the workspace ' +
      'owner (co-host with `content.edit` may edit, not publish)"; interfaces `saveDraft`, ' +
      '`restoreRevision`); ENDPOINT_CATALOGUE_R1 §6 PUT /events/{eventId}/invitation/draft ' +
      '(If-Match) and POST /events/{eventId}/invitation/revisions/{revisionId}/restore; ' +
      'PHASE6-PLAN §P6-04; FR-CUST-01, 03, 04, 09',
    summary:
      'Edit the invitation draft (autosave, If-Match) and restore a revision — the workspace owner on their own event only',
  },
  {
    action: 'invitation:publish',
    module: 'customization',
    source:
      'MODULE_SPECS.md §10 customization ("Policies: `invitation:edit|publish` for the workspace ' +
      'owner"; "publish requires the template entitlement (`entitlements.check`)"; interface ' +
      '`publish`); ENDPOINT_CATALOGUE_R1 §6 POST /events/{eventId}/invitation/publish ' +
      '(Idempotency-Key); PHASE6-PLAN §P6-04; FR-CUST-05, FR-REN-07',
    summary:
      'Publish the invitation draft as an immutable version (and republish) — the workspace owner on their own event only',
  },
  {
    action: 'invitation:unpublish',
    module: 'customization',
    source:
      'MODULE_SPECS.md §10 customization (interface `unpublish`; event `invitation.unpublished`); ' +
      'ENDPOINT_CATALOGUE_R1 §6 POST /events/{eventId}/invitation/unpublish (naturally ' +
      'idempotent); PHASE6-PLAN §P6-04; FR-CUST-05',
    summary:
      'Unpublish the invitation (links show temporarily unavailable) — the workspace owner on their own event only',
  },
  {
    action: 'entitlement:check',
    module: 'entitlements',
    source:
      'MODULE_SPECS.md §6 entitlements ("Interface: `check(ctx, subject, entitlementKey)`"; ' +
      '"Policies: read own; staff read with reason"); MODULE_SPECS §10 customization ("publish ' +
      'requires the template entitlement (`entitlements.check`)"); PHASE6-PLAN §P6-04 (internal ' +
      '`entitlement:check`). Internal service check — no route mounts it; the staff read with ' +
      'reason arrives with the staff console (P6-25/P6-26)',
    summary:
      'Internal service check — does the actor’s own event hold the required entitlement (TEMPLATE_LICENSE); never routed',
  },
  // P6-01 (PHASE6-PLAN §P6-01): the users module's own-profile actions. Both are "self"
  // (MODULE_SPECS §2 users), so like `auth.session.read` they are allowed for every
  // authenticated customer/partner principal on their OWN profile only — never another
  // account, never another tenant — and denied to guest/system actors.
  {
    action: 'user:read',
    module: 'users',
    source:
      'MODULE_SPECS.md §2 users ("Policies: `user:read|update` self"); ENDPOINT_CATALOGUE_R1 §2 ' +
      'GET /me (C, user-write); FR-USER-01',
    summary: 'Read the caller’s own profile — self only (never another account or tenant)',
    selfOnly: true,
  },
  {
    action: 'user:update',
    module: 'users',
    source:
      'MODULE_SPECS.md §2 users ("Policies: `user:read|update` self"); ENDPOINT_CATALOGUE_R1 §2 ' +
      'PATCH /me (C, user-write, naturally idempotent); FR-USER-01',
    summary: 'Edit the caller’s own profile (name, phone, locale) — self only',
    selfOnly: true,
  },
  // P6-01 declares `workspace:manage` now for the later workspace/co-host cards (P6-17):
  // MODULE_SPECS §3 tenants names it for the workspace owner only. No route mounts it yet —
  // it is recorded as a stub in `apps/api/src/http/route-policies.ts`, like `events.suspend`.
  {
    action: 'workspace:manage',
    module: 'tenants',
    source:
      'MODULE_SPECS.md §3 tenants ("Policies: `workspace:manage` and `cohost:manage` for the owner ' +
      'only"); PHASE6-PLAN §P6-01 ("`workspace:manage` (owner only, for later cards)"); no ' +
      'catalogue route mounts it yet',
    summary:
      'Manage a workspace (members, settings) — workspace owner on their own workspace only; declared stub for later cards',
  },
  // P6-05 (PHASE6-PLAN §P6-05): the guests module — manual guest CRUD, soft delete, per-guest
  // ceremony ticks (ENDPOINT_CATALOGUE_R1 §7 lines 125–131). MODULE_SPECS §11 guests:
  // "Policies: `guest:*` for the workspace owner (co-hosts per permissions); `staff:guest.read`
  // with reason (access-logged)." The policy engine cannot express co-host scoped permissions
  // yet (PHASE6-PLAN §6 G7 — the engine extension lands with P6-17: `guests.view` /
  // `guests.edit`), so until then every co-host cell is denied (safe by default) and the
  // workspace owner on their own event is the single allowed cell per action. The five action
  // names are the PROPOSED names of PHASE6-PLAN §P6-05 derived from that `guest:*` line; the
  // staff read-with-reason action arrives with the staff console (P6-25).
  {
    action: 'guest:read',
    module: 'guests',
    source:
      'MODULE_SPECS.md §11 guests ("Policies: `guest:*` for the workspace owner (co-hosts per ' +
      'permissions)", interface `listGuests`); ENDPOINT_CATALOGUE_R1 §7 GET /events/{eventId}/guests ' +
      '(C, user-write, no token fields); PHASE6-PLAN §P6-05; FR-GST-08',
    summary:
      'List an event’s guests (search, filters, sort, cursor) — the workspace owner on their own event only',
  },
  {
    action: 'guest:create',
    module: 'guests',
    source:
      'MODULE_SPECS.md §11 guests ("Policies: `guest:*` for the workspace owner (co-hosts per ' +
      'permissions)", interface `addGuest`); ENDPOINT_CATALOGUE_R1 §7 POST /events/{eventId}/guests ' +
      '(C, Idempotency-Key); PHASE6-PLAN §P6-05; FR-GST-01, 06, 07',
    summary:
      'Add a guest (E.164 phone, duplicate detection) — the workspace owner on their own event only',
  },
  {
    action: 'guest:update',
    module: 'guests',
    source:
      'MODULE_SPECS.md §11 guests ("Policies: `guest:*` for the workspace owner (co-hosts per ' +
      'permissions)", interface `updateGuest`); ENDPOINT_CATALOGUE_R1 §7 PATCH ' +
      '/events/{eventId}/guests/{guestId} (C, If-Match); PHASE6-PLAN §P6-05; FR-GST-01',
    summary:
      'Edit a guest (name, phone, email, group, notes; If-Match) — the workspace owner on their own event only',
  },
  {
    action: 'guest:delete',
    module: 'guests',
    source:
      'MODULE_SPECS.md §11 guests ("Policies: `guest:*` for the workspace owner (co-hosts per ' +
      'permissions)", interface `removeGuest`); ENDPOINT_CATALOGUE_R1 §7 DELETE ' +
      '/events/{eventId}/guests/{guestId} and POST /events/{eventId}/guests:bulk-delete ' +
      '(C); PHASE6-PLAN §P6-05; FR-GST-01, INV-03',
    summary:
      'Soft-delete guests (single or bulk; status REMOVED, ticks removed) — the workspace owner on their own event only',
  },
  {
    action: 'guest:ceremony.set',
    module: 'guests',
    source:
      'MODULE_SPECS.md §11 guests ("Policies: `guest:*` for the workspace owner (co-hosts per ' +
      'permissions)", interfaces `setCeremonyAccess`, `bulkSetCeremonyAccess`); ' +
      'ENDPOINT_CATALOGUE_R1 §7 PUT /events/{eventId}/guests/{guestId}/ceremonies and POST ' +
      '/events/{eventId}/guests:set-ceremonies (C); PHASE6-PLAN §P6-05; FR-GST-09, L-2',
    summary:
      'Set a guest’s function ticks (single or bulk, L-2) — the workspace owner on their own event only',
  },
  // P6-06 (PHASE6-PLAN §P6-06): the invitations module — personal links, the public link and
  // the internal resolver (ENDPOINT_CATALOGUE_R1 §9 lines 153–158, §10 line 171;
  // MODULE_SPECS §12: "host manages its own event's links (co-host with `links.share`)").
  // The six host actions are the PROPOSED names of the plan; the policy engine cannot express
  // co-host scoped permissions yet (PHASE6-PLAN §6 G7 — the engine extension lands with
  // P6-17), so every co-host cell is denied and the workspace owner on their own event is the
  // single allowed cell per action. `link.resolve` is the Svc-realm resolver: the kernel has
  // no service actor kind (ActorKind: USER, STAFF, GUEST_TOKEN, INFLUENCER, SYSTEM) and the
  // signed service JWT is not built yet (G1), so the service caller is the kernel's `system`
  // actor — the only allowed role — and every interactive role is denied; the internal route
  // enforces the service credential before `can()` is asked (`http/service-guard.ts`).
  {
    action: 'link:generate',
    module: 'invitations',
    source:
      'MODULE_SPECS.md §12 invitations (interface `generateLinks(eventId, guestIds?)`; ' +
      '"Policies: host manages its own event\'s links (co-host with `links.share`)"); ' +
      'ENDPOINT_CATALOGUE_R1 §9 line 153 POST /events/{eventId}/links:generate (C, ' +
      'Idempotency-Key, host-send); PHASE6-PLAN §P6-06; FR-INV-01',
    summary:
      'Generate personal guest links for an event (sync ≤ 500, async above) — the workspace owner on their own event only',
  },
  {
    action: 'link:read',
    module: 'invitations',
    source:
      'MODULE_SPECS.md §12 invitations (interface `getLinkForHost`); ENDPOINT_CATALOGUE_R1 §9 ' +
      'line 154 GET /events/{eventId}/guests/{guestId}/link (C, decrypted for the host, ' +
      'access-logged); PHASE6-PLAN §P6-06; FR-INV-01, 07',
    summary:
      'Read a guest’s link (the decrypted URL, access-logged) — the workspace owner on their own event only',
  },
  {
    action: 'link:revoke',
    module: 'invitations',
    source:
      'MODULE_SPECS.md §12 invitations (interface `revoke`; events → `link.revoked`); ' +
      'ENDPOINT_CATALOGUE_R1 §9 line 155 POST /events/{eventId}/guests/{guestId}/link/revoke ' +
      '(C, naturally idempotent); PHASE6-PLAN §P6-06; FR-INV-03, 04',
    summary:
      'Revoke a guest’s active link (REVOKED; the old token shows the friendly page) — the workspace owner on their own event only',
  },
  {
    action: 'link:regenerate',
    module: 'invitations',
    source:
      'MODULE_SPECS.md §12 invitations (interfaces `regenerate`, `generateLinks`; events → ' +
      '`link.created`, `link.superseded`); ENDPOINT_CATALOGUE_R1 §9 line 156 POST ' +
      '/events/{eventId}/guests/{guestId}/link/regenerate (C, Idempotency-Key); PHASE6-PLAN ' +
      '§P6-06; FR-INV-03; BR-77',
    summary:
      'Regenerate a guest’s link (new token; the old one becomes SUPERSEDED) — the workspace owner on their own event only',
  },
  {
    action: 'public_link:read',
    module: 'invitations',
    source:
      'MODULE_SPECS.md §12 invitations ("public event link", `publicView(slug)`); ' +
      'ENDPOINT_CATALOGUE_R1 §9 line 157 GET /events/{eventId}/public-link (C); PHASE6-PLAN ' +
      '§P6-06; FR-INV-10',
    summary:
      'Read the event’s public (generic greeting) link — the workspace owner on their own event only',
  },
  {
    action: 'public_link:update',
    module: 'invitations',
    source:
      'MODULE_SPECS.md §12 invitations ("public event link"); ENDPOINT_CATALOGUE_R1 §9 line 158 ' +
      'PUT /events/{eventId}/public-link (C, naturally idempotent); PHASE6-PLAN §P6-06; FR-INV-10',
    summary:
      'Enable or disable the event’s public (generic greeting) link — the workspace owner on their own event only',
  },
  {
    action: 'link.resolve',
    module: 'invitations',
    source:
      'MODULE_SPECS.md §12 invitations (interface `resolve(token)`; "guest capability covers ' +
      'view only for its own link"); ENDPOINT_CATALOGUE_R1 §10 line 171 GET ' +
      '/internal/links/{token}/resolve (realm Svc, service realm only); PHASE6-PLAN §P6-06 ' +
      '("`link.resolve` (service actor only)"); ADR-002 §5; G1 (service JWT not built: the ' +
      'service caller is the kernel system actor until the ruling)',
    summary:
      'Resolve a guest link token before any tenant is known — the service actor (system) only, never an interactive role',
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
  // P6-02 (PHASE6-PLAN §P6-02): the events core writes — `event:create`, `event:update`,
  // `event:archive`. MODULE_SPECS §9: "`event:*` for the workspace owner"; the catalogue §22
  // co-host permission list names no event-level permission, and no staff role holds one.
  // The single allow cell per action is owner × own; every other cell is denied.
  'event:create': {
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
  'event:update': {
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
  'event:archive': {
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
  // P6-04 (PHASE6-PLAN §P6-04): the customization module's five actions. Like `event:read`,
  // the workspace owner on their own event is the single allowed cell; every other role and
  // ownership class is denied (co-host `content.edit` is wired with P6-17's engine extension,
  // PHASE6-PLAN §6 G7 — deny until then). `entitlement:check` is the internal read-own check
  // publish calls (MODULE_SPECS §6) — owner own only here as well; external/other-tenant is
  // always denied.
  'invitation:read': {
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
  'invitation:edit': {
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
  'invitation:publish': {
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
  'invitation:unpublish': {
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
  'entitlement:check': {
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
  // P6-01: the users module's own-profile actions — self only (MODULE_SPECS §2). Like
  // `auth.session.read`, every authenticated principal role is allowed on its OWN profile
  // resource (`own`) and nothing else: every other tenant/event/resource is denied, and the
  // guest and system actors are denied in every ownership class.
  'user:read': {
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
  'user:update': {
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
  // P6-01: tenants module — workspace management is the OWNER's alone (MODULE_SPECS §3:
  // "`workspace:manage` and `cohost:manage` for the owner only"). One allow cell: owner on
  // their own workspace; every other role and ownership class is denied. No route yet.
  'workspace:manage': {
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
  // P6-05 (PHASE6-PLAN §P6-05): the guests module's five actions. Like `event:read`, the
  // workspace owner on their own event is the single allowed cell; every other role and
  // ownership class is denied (co-host `guests.view` / `guests.edit` is wired with P6-17's
  // engine extension, PHASE6-PLAN §6 G7 — deny until then). No staff role holds a guest action
  // in MODULE_SPECS §11 (`staff:guest.read` with reason arrives with P6-25).
  'guest:read': {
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
  'guest:create': {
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
  'guest:update': {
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
  'guest:delete': {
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
  'guest:ceremony.set': {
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
  // P6-06: the six host link actions — the workspace owner on their own event is the single
  // allowed cell per action; co-host `links.share` waits for P6-17's engine extension (G7) and
  // every other role/ownership class is denied.
  'link:generate': {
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
  'link:read': {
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
  'link:revoke': {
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
  'link:regenerate': {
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
  'public_link:read': {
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
  'public_link:update': {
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
  // P6-06: `link.resolve` — the service actor (`system`) is the only allowed role, in every
  // ownership class (the resolver is pre-tenant: there is no tenant to own); every
  // interactive role is denied. `system`'s three cells must agree (generated invariant).
  'link.resolve': {
    roles: {
      owner: { own: 'deny', other_tenant: 'deny', other_event: 'deny' },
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
      system: { own: 'allow', other_tenant: 'allow', other_event: 'allow' },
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
