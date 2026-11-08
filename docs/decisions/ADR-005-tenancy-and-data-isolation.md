# ADR-005: Tenancy and data isolation

- Status: **Proposed**. The owner should confirm OD-18: is white-label / B2B (planners, agencies) in scope, and when?
- Date: 2026-11-08
- Deciders: Agent 02, Agent 06, Agent 10, Agent 00

## Context

- The requirements ask for tenant, user and event isolation, and tenant-level feature availability.
- Today there is no tenant concept: `Event.ownerId` is the only boundary, and an `ADMIN` role bypasses it.
- Most customers are individual hosts (B2C).
- Planners and agencies are a likely later segment. They need workspaces with team members and, possibly, white-label branding and custom domains.

## Decision

1. **Shared database, shared schema, `tenant_id` column** on every tenant-scoped table. A seed creates one default platform tenant for all B2C customers. B2B tenants are added later without a schema change.
2. **Ownership chain.** `tenant → workspace (a host account, or a team) → event → {invitation, guests, links, RSVPs, gifts, media}`. Every row in that chain carries `tenant_id` and `event_id` where applicable. Composite indexes start with `tenant_id` where queries are tenant-scoped.
3. **Authorization in the policy layer (primary).** Every service call takes an actor (user, guest token, influencer, admin role, system job) and checks module policies. Roles:
   - Platform: `super_admin`, `admin`, `finance`, `marketing`, `support`, `template_designer`
   - Workspace: `owner`, `co_host`, `viewer`
   - Plus `influencer`, `guest` (token capability) and `system`.
4. **Postgres Row-Level Security (defence in depth).** RLS applies to the guest, media, gift and financial tables. The API sets `app.tenant_id` and `app.actor_id` per transaction, and policies deny rows outside them. A Phase 5 spike validates this with Prisma 7 transaction-scoped settings before it becomes mandatory.
5. **Admin access to customer data** goes through explicit support or admin permissions. It is logged in the audit log with a reason, and has no silent bypass. This replaces the current `ADMIN` ownership bypass.
6. **Isolation tests.** Each module's test suite includes cross-tenant and cross-event access tests (IDOR) as a release gate.

## Alternatives considered

| Option | Why not |
|---|---|
| Schema-per-tenant or database-per-tenant | Heavy operations at millions of B2C hosts. Only valuable for large enterprise tenants; can be added for specific tenants later. |
| No tenant column until B2B arrives | Retrofitting tenant IDs into financial and guest tables later is expensive and risky. |

## Consequences

- Every query carries a tenant filter. The repository helpers inject it, and lint plus tests check it.

## Amendment 1 (T-020 review, 2026-11-08)

- **Spike first.** The Prisma 7 + RLS spike is the first Phase 5 foundation ticket, because repository code depends on its outcome.
- **If the spike fails:** tenant isolation is enforced in the repository layer (an injected tenant filter plus lint and tests) for all tables. RLS stays **mandatory at minimum** for the money, guest and audit tables, using a session-scoped `SET LOCAL` inside explicit transactions.
