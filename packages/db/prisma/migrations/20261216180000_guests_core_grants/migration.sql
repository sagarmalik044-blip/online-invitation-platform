-- Migration 008 — guests module (P6-05): guests, guest_groups, guest_ceremony_access INSERT,
-- and the SQL draft §5 partial unique index guests_event_phone_unique.
-- Card t_22d7ac9a (ih-api). The tables were created by migration 001 (ADR-021); this
-- hand-written migration makes the module reachable by the application role under least
-- privilege and adds the phone-dedupe constraint the draft places on `guests`. Migrations
-- 001–007 are never edited. Additive only: RLS, policies, grants and one partial unique
-- index; no table shape, column, foreign key or enum change. The partial unique index keeps
-- `prisma migrate diff --from-migrations … --to-schema` empty: measured on this tree with
-- the pinned Prisma 7.10.1 it prints `-- This is an empty migration.` (exit 0) because
-- Prisma does not model partial indexes (`WHERE` predicate); the same method detects its
-- controls (a plain `CREATE INDEX` → `-- DropIndex …`, an extra column → `-- AlterTable …
-- DROP COLUMN …`). P5-11's non-empty diff was a non-partial `NULLS NOT DISTINCT` unique
-- index on `ledger_accounts` (packages/db/README.md, "The ledger-core migration") — not a
-- partial index.
--
-- What the module touches (ENDPOINT_CATALOGUE_R1 §7; PHASE6-PLAN §P6-05; FR-GST-01, 06..09;
-- L-2; DATA_MODEL §6):
--   guests                 SELECT, INSERT, UPDATE — list, create, edit, soft delete
--                          (`deleted_at` + `status = REMOVED`; DATA_MODEL §1 "Soft delete").
--                          The API never hard-deletes, so no DELETE.
--   guest_groups           SELECT, INSERT — find-or-create the guest's group by
--                          (event_id, name) (UNIQUE(event_id, name), migration 001). The
--                          catalogue has no group rename/delete endpoint, so no UPDATE/DELETE.
--   guest_ceremony_access  INSERT — per-guest function ticks (L-2). SELECT and DELETE arrived
--                          with migration 005 (ceremony removal removes the ticks, and SELECT
--                          is what the DELETE's WHERE needs); this card adds the tick writes.
--                          RLS is already ENABLE + FORCE + tenant_isolation (migration 005),
--                          so no policy is created again here.
--
-- Row-Level Security: `guests` and `guest_groups` are in the tenant_isolation list of SQL draft
-- §6 and DATA_MODEL §6 marks both RLS = yes. Same shape as migration 005 / 007 (SQL draft
-- policy text verbatim): ENABLE + FORCE, USING / WITH CHECK =
-- `tenant_id = app_tenant() OR app_staff_cross_tenant()`. A missing tenant context makes
-- app_tenant() NULL → 0 rows (fail closed); `app_api` is not the owner, not SUPERUSER and not
-- BYPASSRLS (migration 001 role block). `app_staff_cross_tenant` is the staff-realm switch
-- migration 001 already defines.
--
-- Grants: `app_api` only. ADR-021 point 3: "their RLS and grants arrive with the module card
-- that first uses them." No Phase 6 worker job or report reads guests, guest_groups or the
-- ticks yet — the `guest.added` / `guest.updated` routes target localization.transliterate
-- (P6-22), which adds its own grants when its handler lands — so `app_worker` and
-- `app_report` get nothing here. Least privilege: no DELETE on `guests`/`guest_groups`, no
-- TRUNCATE / REFERENCES / TRIGGER anywhere.
--
-- Phone dedupe (FR-GST-07; DATA_MODEL §6; SQL draft §5 lines 584–586): the partial unique
-- index below is the database guarantee for every writer — the API, P6-23's import (rows
-- committed "in one transaction with a dedupe check", ADR-011 §4) and any future job. The
-- guests repository still takes a transaction-scoped advisory lock on (event_id, phone_e164)
-- and SELECTs the existing non-deleted row first, so the normal path answers
-- 409 DUPLICATE {field:'phone', existingGuestId} without a constraint error; a SQLSTATE
-- 23505 on `guests_event_phone_unique` is mapped to that same 409 inside the transaction.
-- NULL phones never collide and a soft-deleted guest's phone is reusable — the index
-- predicate is the DATA_MODEL §6 semantics.
--
-- DOWN (manual; Prisma has no down migrations). Reverses exactly what is added here:
--   DROP INDEX "guests_event_phone_unique";
--   REVOKE SELECT, INSERT, UPDATE ON TABLE "guests" FROM app_api;
--   REVOKE SELECT, INSERT ON TABLE "guest_groups" FROM app_api;
--   REVOKE INSERT ON TABLE "guest_ceremony_access" FROM app_api;
--   DROP POLICY tenant_isolation ON "guests";
--   DROP POLICY tenant_isolation ON "guest_groups";
--   ALTER TABLE "guests" DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE "guest_groups" DISABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. Row-Level Security (ADR-005 §4; SQL draft §6; migration-005 pattern)
-- ============================================================================

ALTER TABLE "guests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "guests" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "guests"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

ALTER TABLE "guest_groups" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "guest_groups" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "guest_groups"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

-- ============================================================================
-- 2. Grants — app_api only (ADR-021 point 3; least privilege)
-- ============================================================================

GRANT SELECT, INSERT, UPDATE ON "guests" TO app_api;
GRANT SELECT, INSERT ON "guest_groups" TO app_api;
GRANT INSERT ON "guest_ceremony_access" TO app_api;

-- ============================================================================
-- 3. Partial unique index — guest phone unique per live guest of an event
--    (SQL draft §5 lines 584–586; DATA_MODEL §6; FR-GST-07)
-- ============================================================================

CREATE UNIQUE INDEX guests_event_phone_unique
  ON guests (event_id, phone_e164)
  WHERE phone_e164 IS NOT NULL AND deleted_at IS NULL;
