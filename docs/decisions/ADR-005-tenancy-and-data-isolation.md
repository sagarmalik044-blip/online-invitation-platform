# ADR-005: Tenancy and data isolation

- Status: **Accepted** (baseline v1.0, 2026-11-10). Read together with its amendments, which take precedence over the original text.
- Date: 2026-11-08
- Deciders: Agent 02, Agent 06, Agent 10, Agent 00

## Context

- The requirements ask for tenant, user and event isolation, and tenant-level feature availability.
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
5. **Admin access to customer data** goes through explicit support or admin permissions. It is logged in the audit log with a reason, and has no silent bypass.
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

## Amendment 2: the ledger read gate and the ledger write role (technical ruling under OD-27, 2026-12-13)

- Status: **Accepted as an amendment to this ADR** — a bot-level technical ruling under the OD-27 delegation, **not an owner decision**.
- Requested by: card AR-3 `t_f2f74284` (raised by ih-db on P5-11 `t_7ba673e5`).
- Read together with: ADR-005 §3, §4 and Amendment 1; ADR-004; ADR-008 Decision 1 and point 8; ADR-021 and its Amendment 1; `docs/database/sql/ledger_and_rls.draft.sql` §0 and §6; `docs/payments/LEDGER.md` §4 invariant 11; `docs/database/OPERATIONS.md` §9; `docs/database/DATA_MODEL.md` §4.

### Context

P5-11's card required "cross-tenant read of ledger rows returns 0 rows as `app_api`", so its migration added an RLS read gate on the three ledger tables keyed on the finance switch `app.staff_cross_tenant` (`packages/db/prisma/migrations/20261213154912_ledger_core/migration.sql`, section 4). SQL draft §6 instead lists `ledger_*` as "protected by role grants instead", and P5-11 measured the gate's honest limit: the switch is a session GUC that an `app_api` session can set itself. The ledger has no `tenant_id` (`DATA_MODEL.md` §4), so no tenant predicate can be written. Two questions were routed here: keep, drop or replace the gate, and whether R1 gets a dedicated ledger write role.

### Decision 1 — the read gate stays; it is a missing-filter guard, not a privilege boundary

- **Ruling: keep it as written.** The three `ledger_finance_read` policies (migration section 4, lines 239–244) stay: a host-tenant `app_api` session reads 0 rows; the finance switch or `app_report` opens them. It is the same shape as migration 001's foundation policies (ADR-005 §4) — one model, not two — and the only mechanism that makes P5-11's "0 rows" acceptance true against a role that holds `SELECT`.
- **What it does not do, stated plainly:** `app.staff_cross_tenant` is a session GUC and an `app_api` session can set it itself (P5-11's smoke and integration test do exactly that). A custom `app.*` parameter has USERSET context in PostgreSQL, so no such setting can be made unsettable by the role. The gate stops an **unconditional** read — the failure mode of a query path that forgot its context — not a compromised API process.
- **What stops widening:** at the database layer, nothing; the control is ADR-005 §3's policy layer. The switch is set transaction-locally (`set_config(..., true)`; P5-11's raw run shows the setting empty and the query back to 0 rows after COMMIT, so a pooled connection cannot inherit it) only by the finance-authorised path, and that path is audit-logged (SQL draft §0, lines 34–39). No other role reaches the rows: `app_worker` is the only other SELECT holder, `app_report` is read-only reporting and never the request path, and no application role owns the tables or has `BYPASSRLS`.
- **The privilege gate is `app_staff`, already named in the baseline** — SQL draft §6 lines 763–764 ("app_staff role, staff realm only; never app_report, never the host API"), `OPERATIONS.md` §9 line 212, and migration 001 line 4110 ("the app_staff role and its write grant arrive with the staff console card"). When that card lands, finance reads use the `app_staff` pool and one additive migration drops `app_api` from the three policies' `TO` list and revokes its `SELECT`. Until then the gate is the strongest control that exists, and nothing here claims it is a boundary.
- **Rejected:** (a) dropping the gate to match SQL draft §6 literally — grant-only protection cannot return 0 rows to a role holding `SELECT`, and it would reduce today's protection; (b) a `SECURITY DEFINER` resolver on the `resolve_guest_link()` pattern — that exists to bypass FORCE RLS *before* a tenant is known; the ledger read has no pre-tenant problem, and a definer function granted to `app_api` moves the capability into a function any `app_api` session can call (the reasoning in ADR-021 Amendment 1 Decision 2, rejected (d)); (c) `FORCE` RLS or a second GUC now — FORCE binds the `SECURITY DEFINER` balance and identity guards that must read as the owner (migration header lines 29–31), and a second GUC is settable for the same reason as the first.

### Decision 2 — no dedicated ledger write role in R1; the compensations are written down

- **Ruling: `app_api` and `app_worker` keep INSERT-only on the three ledger tables** (migration section 5; no `UPDATE`, `DELETE` or `TRUNCATE`); **no `app_ledger` role in R1.** This answers `LEDGER.md` §4 invariant 11's "database grants per schema role (⚖ Agent 06 to confirm)" — that marker asks for the schema owner's confirmation, not the CA, and this is the recorded confirmation.
- **Why a role now would be theatre:** every module runs in one process on one pool (`DATABASE_URL` as `app_api`, `apps/api/README.md` line 32); a role split without a separate credential and pool leaves every module able to post as the same login — the objection that rejected `app_auth` in ADR-021 Amendment 1 Decision 1. A write `WITH CHECK` keyed on a GUC fails for the same reason as the read gate's limit above.
- **What compensates (real controls, just not a role):** the append-only triggers fire for the table owner too; the deferred balance trigger refuses an unbalanced journal at COMMIT; `amount_paise > 0`, the account-identity guard and the no-gift CHECK hold for every role; the grants are INSERT-only and the table owner is `app_dev`, never an application role (P5-11: `ledger-smoke.mjs` 64 PASS, each guard proven by removal). Attribution: every journal carries `created_by` and a unique `idempotency_key` (`LEDGER.md` §1), and posting happens in the same transaction as the state change and its outbox event (ADR-008 point 7). The module boundary is ADR-004 + Bible §21 + `pnpm boundary` (P5-03 proved a planted cross-module import fails the gate).
- **Recorded upgrade path, not built:** when the ledger/payments path gets its own process or pool — the finance console / staff realm card, or any service split — the role is `app_ledger`: INSERT on `ledger_accounts`, `ledger_journals`, `ledger_entries` only, no `SELECT`, no `UPDATE`/`DELETE`/`TRUNCATE`, NOLOGIN like the other roles, credential provisioned by P5-14; the same additive migration removes INSERT from `app_api` and `app_worker`.
- **Rejected:** (a) `app_ledger` now — a second credential and pool with no card and no provisioning path, while the same-process boundary is unchanged; (b) revoking INSERT from `app_worker` — settlement and reconciliation journals (J-03/J-18, ADR-008 point 8) are posted by the worker; (c) revoking INSERT from `app_api` — capture posts J-01 inside the request transaction (ADR-008 point 7).

### What this does not decide

No owner decision is missing for either answer. Nothing here changes what a host or guest sees, a money flow, a price, legal or consent wording, or a threshold; no link format, provider or credential is touched (R-4). The staff console card inherits the `app_staff` obligation stated in Decision 1, and a future service split inherits Decision 2's `app_ledger` shape. `DATA_MODEL.md` §4 and `packages/db/README.md` still call the write side an open item — those are ih-db's files and were not edited; this amendment is the recorded decision both point to.

### Evidence

- Migration, grants, policies and header: `packages/db/prisma/migrations/20261213154912_ledger_core/migration.sql` (lines 21–53 and 234–277), read whole.
- P5-11's measured facts quoted above are on card `t_7ba673e5` (comment of 2026-12-13: 0 rows without the switch; 10 rows with it; `TRUNCATE`, `UPDATE` and `DELETE` as `app_api` → `42501`; owner UPDATE/DELETE → `23001`; after COMMIT the settings are empty). This ruling re-read the files and did **not** re-run the smoke — documents only, per the card.
- `python -I tools/xref_check.py` → PASS, 0 errors after the edits (the pre-existing WARN/INFO are unchanged).
