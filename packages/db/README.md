# @inv/db — Prisma 7 schema

Status: **schema only, M1 (card `t_5b17a8be`)**. There is no migration, no database
connection, no generated client and no seed here yet.

| File | What it is |
|---|---|
| `prisma/schema.prisma` | Canonical Prisma 7 schema: **139 models, 140 enums**, translated 1:1 from `docs/database/schema.draft.prisma` |
| `scripts/verify-schema-parity.mjs` | Dependency-free guard: proves the translation kept every model, field, enum and table name |

Source of truth is the draft plus `docs/database/DATA_MODEL.md`; this package must never
diverge from them silently. The database-level guarantees that Prisma cannot express live in
`docs/database/sql/ledger_and_rls.draft.sql` and land as hand-edited migrations later.

## What was translated, exactly

- **139 models = 139 of the 143 catalogued tables.** The other four are the Better Auth tables
  (`auth_session`, `auth_account`, `auth_verification`, `auth_two_factor`); they come from the
  Better Auth CLI in Phase 5 and are deliberately absent — see the TODO at the top of the schema.
- Model names, fields, field order, types, attributes, relations, enums, enum values and every
  `@@map` are the draft's, unchanged. **No table renamed, no column dropped.**
- Every camelCase field got `@map("<snake_case>")` (1090 fields), so the database columns match
  the final snake_case names used by `docs/database/sql/ledger_and_rls.draft.sql` and
  `DATA_MODEL.md`. Fields that are already one lower-case word (`id`, `name`, `kind`, ...) map to
  themselves and carry no `@map`. Comments from the draft are kept verbatim.
- `analytics_events` and `referral_clicks` are present **for shape only**: they belong to the
  separate analytics database (ADR-012 Amendment 1), exactly as the draft states.

## Prove it (no database needed)

Prisma CLI is pinned to **7.10.1** (`docs/orchestration/PHASE5-READINESS.md` §1); 8.0.0-rc is not
to be used. Run from the repository root:

```console
$ npx --yes prisma@7.10.1 validate --schema packages/db/prisma/schema.prisma
Prisma schema loaded from packages\db\prisma\schema.prisma.
The schema at packages\db\prisma\schema.prisma is valid 🚀
```

Exit code 0. (The CLI also prints an "update available 7.10.1 -> 8.0.0-rc.42" banner; it is
ignored on purpose — the release candidate is not allowed by the pinned baseline.)

```console
$ node packages/db/scripts/verify-schema-parity.mjs
InvitationHub schema parity check (no database, no dependencies)
  draft : docs/database/schema.draft.prisma - 139 models, 140 enums
  final : packages/db/prisma/schema.prisma - 139 models, 140 enums
  fields: 1961 compared (names, types, attributes, order)
  @map  : 1090 columns mapped to snake_case, all verified
  DATA_MODEL: 143 catalogued = 139 modelled + 4 Better Auth (excluded, TODO)
  note  : SQL guard tables checked: 79

PARITY PASS
```

The guard was tested against three deliberately broken copies of the schema (one field deleted,
one `@@map` renamed, one `@map` removed); each run fails with exit 1 and names the offending
model/field. Run it after **every** schema edit; a failure means the schema no longer matches the
draft and must not be migrated.

## Pointing it at a local Postgres

Nothing here connects to a database; this is the setup for the next card.

1. **Postgres 17 or newer, local and throwaway.** Docker is not installed on the owner's machine
   (`PHASE5-READINESS.md` §4.2, `ENVIRONMENTS.md` §3), so use native Postgres 17 or WSL2. Never
   point the CLI at a shared or production database.
2. **The URL never lives in the schema or in git.** `.env` is gitignored (repo `.gitignore`).
   The shape is:

   ```dotenv
   DATABASE_URL="postgresql://USER:ADMIN_PASSWORD@localhost:5432/invitationhub?schema=public"
   ```

   with your own local role and password — no real credentials in any tracked file.
3. **Prisma 7 keeps the URL in `prisma.config.ts`.** The file `prisma init` generates with CLI
   7.10.1 (it names it `prisma7.config.ts`; the content is the same) is:

   ```ts
   import "dotenv/config";
   import { defineConfig } from "prisma/config";

   export default defineConfig({
     schema: "prisma/schema.prisma",
     migrations: { path: "prisma/migrations" },
     datasource: { url: process.env["DATABASE_URL"] },
   });
   ```

   Measured with 7.10.1: the CLI auto-detects `prisma.config.ts`, but it can only load it when
   `prisma` is resolvable from this package (the file imports `prisma/config`). Until the package
   install exists (P5-04), run `npx prisma@7.10.1 … --schema prisma/schema.prisma`; `validate`
   needs no URL at all.

## How migrations will run (not created in M1)

The schema is the single source; migrations are generated, then hand-finished, then reviewed.

1. **Generate, don't hand-write the DDL:** `prisma migrate dev --create-only --name <step>`
   against the throwaway local database, then read the SQL.
2. **Append the guards that Prisma cannot express** for that step, from
   `docs/database/sql/ledger_and_rls.draft.sql`: append-only and immutability triggers (§1–2),
   validity-range exclusion constraints (§3), CHECKs (§4), partial unique indexes (§5), RLS
   policies and roles (§6), monthly partitioning (§7), the gap-free invoice counter (§8) and the
   settings bounds (§9). **RLS is a later card** (P5-01 proves the behaviour in the spike; the
   policies land with the foundation migrations, P5-04 — `PHASE5-READINESS.md` §5); the policies
   in §6 of the SQL draft are not applied by this card.
3. **Every migration is reversible or explicitly marked irreversible** with a documented restore
   path — the SQL draft header requires "a tested down/restore path" for each hand-edited
   migration; expand/contract is the default (`ADR-001` concern table, row Database; `CI_CD.md`
   §6, quoted in `PHASE5-READINESS.md` §1 row 5). Never edit an applied migration.
4. **Apply with `prisma migrate deploy`** on staging/production (`OPERATIONS.md` §10 step 1). After
   apply, `prisma migrate diff` against the schema must be empty (P5-04 acceptance check).
5. **Indexes on populated tables** are created `CONCURRENTLY` in their own migration
   (`OPERATIONS.md` §1.6); new tables arrive with their indexes.
6. **RLS session context is transaction-local:** `SELECT set_config('app.tenant_id', '<uuid>', true)`
   inside every transaction; session-level settings are forbidden because PgBouncer runs in
   transaction mode (`OPERATIONS.md` §3). The connection runtime uses Prisma 7 with
   `@prisma/adapter-pg` behind PgBouncer (`OPERATIONS.md` §3).
7. **Seeds:** reference data only through idempotent migration-time seeds; synthetic dev/test data
   never touches staging or production (`OPERATIONS.md` §8).

## Still missing (explicit)

- Better Auth's four tables and its CLI merge — TODO at the top of the schema (P5-08).
- RLS policies, roles (`app_api`, `app_worker`, `migrator`, `db_resolver`, `db_erasure`) and the
  `resolve_guest_link()` resolver — later cards, from `sql/ledger_and_rls.draft.sql` §6.
- Triggers, exclusion constraints, partial unique indexes, partitioning, `invoice_number_counters`
  and the settings CHECKs — same file, §1–§9.
- `packages/db/package.json`, the `prisma` devDependency and the lockfile entry — P5-04; the root
  workspace itself is P5-03 and is being scaffolded separately. The CLI pin to record there is
  **7.10.1**.
- The generated client (`prisma generate` writes `packages/db/src/generated/prisma`; nothing
  imports it yet) and seeds.
- The analytics instance split (`analytics_events`, `referral_clicks`, `rollup_*`) into its own
  database — ADR-012 Amendment 1; they stay in this schema for shape only until then.

## Open draft ↔ DATA_MODEL disagreements (reported by M1, not resolved here)

The card required reporting exact rows instead of picking a side. These two are open; the schema
follows the **draft** (the card's rule: keep every name exactly as the draft names it), and
neither document was edited:

1. `DATA_MODEL.md` §6, row `guest_link_stats`, lists the key column `distinct_sessions_today`.
   The draft's `GuestLinkStats` has **two** fields, `distinctSessionsDay` (`Int`) and
   `distinctSessionsDate` (`Date`) — there is no `distinct_sessions_today` column anywhere.
2. `DATA_MODEL.md` §3, row `products`, lists `kind (TEMPLATE_LICENSE, MEDIA_DOWNLOAD)`. The
   draft's `ProductKind` also has **`BUNDLE`** (used by `bundle_items` and described in the same
   §3 `bundle_items` row and §13). Same rows disagree on whether `BUNDLE` is a product kind.

Both are documentation inconsistencies; no table or column was added, renamed or dropped for them.

## Rules for the next editor

- Change `prisma/schema.prisma` only together with the parity guard; a red guard means stop.
- A table or column rename is a one-way door: it needs an owner decision in
  `docs/orchestration/OWNER_DECISIONS.md` or an ADR first (R-4).
- Never commit `.env`, a connection string or a `*.db` file.
