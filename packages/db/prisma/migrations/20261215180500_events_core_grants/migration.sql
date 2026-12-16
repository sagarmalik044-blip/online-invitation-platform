-- Migration 006 — events core: events, venues, event_types (reference), event_slug_history
-- — P6-02 "Events core". Card t_8ab1f8fc (ih-api).
--
-- The five tables were created by migration 001 (ADR-021). Migrations 001–005 are never
-- edited. This hand-written migration is additive only: one RLS policy and grants; no table
-- shape, column, index, foreign key or enum change, so
-- `prisma migrate diff --from-migrations … --to-schema` stays empty (ADR-021 point 5) and
-- the destructive-change detector finds no DROP / rename / TRUNCATE.
--
-- What the module touches (ENDPOINT_CATALOGUE_R1 §5 lines 94–105; FR-EVT-01..04, 06..07;
-- L-1; OD-01c; DATA_MODEL §5):
--   events              SELECT already from 005 → ADD INSERT, UPDATE. Create (INSERT, status
--                       DRAFT), edit / archive / venue changes (UPDATE, soft delete via
--                       `deleted_at`), the end-scheduler's PUBLISHED → ENDED (UPDATE). The API
--                       never hard-deletes an event, so no DELETE.
--   venues              SELECT already from 005 → ADD INSERT, UPDATE. `PATCH /events/{id}`
--                       upserts the event's venue and `venue: null` soft-deletes it
--                       (`deleted_at`); no DELETE.
--   event_types         reference table (DATA_MODEL §5: taxonomy, RLS = no, admin-managed):
--                       SELECT to app_api so `type` (the slug) resolves on create / edit and
--                       the response joins the slug. No writes — the taxonomy is the seed's
--                       (`packages/db/scripts/seed.mjs`, idempotent); admin management is a
--                       later card's grant.
--   event_slug_history  NEW grants + RLS: SELECT, INSERT. A slug change appends the old slug
--                       here (BR-71 family: old slugs keep redirecting, never 404); rows are
--                       never updated or deleted by the API, so no UPDATE / DELETE.
--   ceremonies          already SELECT, INSERT, UPDATE from migration 005 — unchanged here;
--                       the P5-17 module is reused untouched.
--
-- Row-Level Security: `events`, `venues`, `ceremonies` already carry
-- `ENABLE` + `FORCE ROW LEVEL SECURITY` and the `tenant_isolation` policy from migration
-- 005 (`USING` / `WITH CHECK`: `tenant_id = app_tenant() OR app_staff_cross_tenant()`) —
-- not recreated here. `event_slug_history` is in the tenant_isolation list of SQL draft §6
-- and DATA_MODEL §5 marks it RLS = yes; it gets the same policy now. A missing tenant
-- context makes app_tenant() NULL → 0 rows (fail closed). `app_api` is not the owner, not
-- SUPERUSER and not BYPASSRLS (migration 001 role block).
--
-- Grants: `app_api` plus exactly the background-job verbs the card's own worker job needs.
-- ADR-021 point 3: "their RLS and grants arrive with the module card that first uses them."
-- The card's `events.end-scheduler` handler (cron `*/15`: PUBLISHED → ENDED, `event.ended`
-- outbox row) runs as the background-job role `app_worker` (migration 001 role block;
-- OPERATIONS §9), so `app_worker` gets exactly what that handler reads and writes:
--   events      SELECT, UPDATE   — find the due PUBLISHED events, transition them to ENDED
--   ceremonies  SELECT           — the end anchor is "the last ceremony's end" (L-1), the
--                                  same COALESCE the SQL draft's resolve_guest_link() uses
-- Nothing else: no venues / event_types / event_slug_history for app_worker; `tenants`
-- SELECT and `outbox_events` SELECT/INSERT/UPDATE are already granted by migration 001; RLS
-- binds it (the job sets `app.tenant_id` per tenant in its transaction). `app_report` gets
-- nothing.
-- Least privilege: no DELETE anywhere, no TRUNCATE / REFERENCES / TRIGGER, no `GRANT ALL`.
--
-- DOWN (manual; Prisma has no down migrations). Reverses exactly what is added here:
--   REVOKE INSERT, UPDATE ON TABLE "events" FROM app_api;
--   REVOKE INSERT, UPDATE ON TABLE "venues" FROM app_api;
--   REVOKE SELECT ON TABLE "event_types" FROM app_api;
--   REVOKE SELECT, INSERT ON TABLE "event_slug_history" FROM app_api;
--   REVOKE SELECT, UPDATE ON TABLE "events" FROM app_worker;
--   REVOKE SELECT ON TABLE "ceremonies" FROM app_worker;
--   DROP POLICY tenant_isolation ON "event_slug_history";
--   ALTER TABLE "event_slug_history" DISABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. Row-Level Security — event_slug_history (events, venues, ceremonies: migration 005)
-- ============================================================================

ALTER TABLE "event_slug_history" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "event_slug_history" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "event_slug_history"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

-- ============================================================================
-- 2. Grants — least privilege (ADR-021 point 3)
-- ============================================================================

-- The API role: the events core writes.
GRANT INSERT, UPDATE ON "events" TO app_api;
GRANT INSERT, UPDATE ON "venues" TO app_api;
GRANT SELECT ON "event_types" TO app_api;
GRANT SELECT, INSERT ON "event_slug_history" TO app_api;

-- The background-job role: only the events.end-scheduler handler's verbs (card item 4).
GRANT SELECT, UPDATE ON "events" TO app_worker;
GRANT SELECT ON "ceremonies" TO app_worker;
