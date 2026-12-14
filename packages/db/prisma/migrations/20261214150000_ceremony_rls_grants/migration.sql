-- Migration 005 — events module, the event's functions (ceremonies) — P5-17 "Hello module".
-- Card t_7f881e3e (ih-api). The tables were created by migration 001 (ADR-021); this
-- hand-written migration makes the module reachable by the application role under least
-- privilege. Migrations 001–004 are never edited. Additive only: RLS, policies and grants;
-- no table shape, column, index, foreign key or enum change, so
-- `prisma migrate diff --from-migrations … --to-schema` stays empty (ADR-021 point 5).
--
-- What the module touches (ENDPOINT_CATALOGUE_R1 §5 lines 102–104; FR-EVT-03; L-2; MR-04):
--   events                 SELECT — the policy guard loads the parent event (tenant, workspace,
--                          owner) to decide `own` / `other_event` before the handler runs.
--   venues                 SELECT — same-event/tenant check of the optional `venue.venueId`
--                          (DATA_MODEL §5: "same-tenant check in service"; the bare FK
--                          ceremonies.venue_id → venues.id would accept another tenant's venue).
--   ceremonies             SELECT, INSERT, UPDATE — create, read, edit and soft delete
--                          (deleted_at; DATA_MODEL §1 "Soft delete"). The API never hard-deletes.
--   guest_ceremony_access  SELECT, DELETE — ENDPOINT_CATALOGUE_R1 §5: DELETE ceremony removes the
--                          guest ticks for it. SELECT is required by PostgreSQL for the WHERE
--                          clause of a DELETE.
--
-- Row-Level Security: all four tables are in the tenant_isolation list of SQL draft §6 and
-- DATA_MODEL §5 marks them RLS = yes. Same shape as the P5-04 foundation tables (migration 001)
-- and the SQL draft policy text verbatim:
--   USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
--   WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant())
-- ENABLE + FORCE. A missing tenant context makes app_tenant() NULL → 0 rows (fail closed);
-- app_api is not the owner, not SUPERUSER and not BYPASSRLS (migration 001 role block).
-- `app_staff_cross_tenant` is the staff-realm switch migration 001 already defines.
--
-- Grants: `app_api` only. ADR-021 point 3: "their RLS and grants arrive with the module card
-- that first uses them." This card is that first use; no Phase 5 worker job or report reads
-- events, venues, ceremonies or guest ticks, so `app_worker` and `app_report` get nothing.
-- Least privilege: no UPDATE/DELETE on `events`, no INSERT/UPDATE/DELETE on `venues`, no DELETE
-- on `ceremonies`, no TRUNCATE/REFERENCES/TRIGGER anywhere.
--
-- DOWN (manual; Prisma has no down migrations). Reverses exactly what is added here:
--   REVOKE SELECT ON TABLE "events" FROM app_api;
--   REVOKE SELECT ON TABLE "venues" FROM app_api;
--   REVOKE SELECT, INSERT, UPDATE ON TABLE "ceremonies" FROM app_api;
--   REVOKE SELECT, DELETE ON TABLE "guest_ceremony_access" FROM app_api;
--   DROP POLICY tenant_isolation ON "events";
--   DROP POLICY tenant_isolation ON "venues";
--   DROP POLICY tenant_isolation ON "ceremonies";
--   DROP POLICY tenant_isolation ON "guest_ceremony_access";
--   ALTER TABLE "events" DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE "venues" DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE "ceremonies" DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE "guest_ceremony_access" DISABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. Row-Level Security (ADR-005 §4; SQL draft §6; foundation pattern, migration 001)
-- ============================================================================

ALTER TABLE "events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "events" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "events"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

ALTER TABLE "venues" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "venues" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "venues"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

ALTER TABLE "ceremonies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ceremonies" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "ceremonies"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

ALTER TABLE "guest_ceremony_access" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "guest_ceremony_access" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "guest_ceremony_access"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

-- ============================================================================
-- 2. Grants — app_api only (ADR-021 point 3; least privilege)
-- ============================================================================

GRANT SELECT ON "events" TO app_api;
GRANT SELECT ON "venues" TO app_api;
GRANT SELECT, INSERT, UPDATE ON "ceremonies" TO app_api;
GRANT SELECT, DELETE ON "guest_ceremony_access" TO app_api;
