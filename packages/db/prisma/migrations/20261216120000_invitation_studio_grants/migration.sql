-- Migration 007 — studio backend (customization module): invitations, invitation_drafts,
-- invitation_versions + read-only entitlements + the pinned template version's manifest.
-- Card P6-04 t_96df9f21 (ih-api).
--
-- The tables were created by migration 001 (ADR-021). Migrations 001–006 are never edited.
-- This hand-written migration is additive only: RLS policies and grants; no table shape,
-- column, index, foreign key, trigger or enum change, so
-- `prisma migrate diff --from-migrations … --to-schema` stays empty (ADR-021 point 5) and the
-- destructive-change detector finds no DROP / rename / TRUNCATE.
--
-- What the module touches (ENDPOINT_CATALOGUE_R1 §6 lines 111–116; PHASE6-PLAN §P6-04;
-- FR-CUST-01..05, 09; FR-REN-07; DATA_MODEL §5):
--   invitations          SELECT, INSERT, UPDATE — POST /v1/events with `templateId` creates the
--                        invitation row; publish / unpublish move `published_version_id` and
--                        bump `lock_version`. The API never hard-deletes (DATA_MODEL §1 soft
--                        delete `deleted_at`), so no DELETE.
--   invitation_drafts    SELECT, INSERT, UPDATE — one editable working copy per invitation
--                        (PUT draft, restore, publish's `base_version_id`). No DELETE.
--   invitation_versions  SELECT, INSERT ONLY — published snapshots are immutable: no UPDATE
--                        and no DELETE is granted to any application role, so immutability is
--                        enforced by privilege (an UPDATE as app_api fails 42501; proven in the
--                        integration test). The draft-SQL AFTER trigger
--                        `invitation_versions_immutable` (docs/database/sql/ledger_and_rls.
--                        draft.sql §2) is NOT part of migration 001 and needs the `db_erasure`
--                        role of the retention card (P6-32); it arrives there.
--   entitlements         SELECT ONLY — publish requires the event's TEMPLATE_LICENSE
--                        entitlement via the entitlements module service (ADR-004 §3: no
--                        cross-module join). Writes belong to the orders card (P6-13, which
--                        grants `orders` INSERT/UPDATE); nothing here writes an entitlement.
--   templates,           SELECT ONLY — the studio reads the pinned template version's
--   template_versions    `manifest` and `data_schema` to validate the draft content
--                        (`@inv/template-runtime` `validateHostContent`). The templates module
--                        (P6-28) owns writes; app_api only reads.
--
-- Row-Level Security: `invitations`, `invitation_drafts`, `invitation_versions` and
-- `entitlements` are all in the `tenant_isolation` list of SQL draft §6 and DATA_MODEL
-- §5/§3 marks them RLS = yes. Same shape as migration 005 (the SQL draft policy text
-- verbatim): ENABLE + FORCE, `USING` / `WITH CHECK` =
-- `tenant_id = app_tenant() OR app_staff_cross_tenant()`. A missing tenant context makes
-- app_tenant() NULL → 0 rows (fail closed). `app_api` is not the owner, not SUPERUSER and not
-- BYPASSRLS (migration 001 role block). `templates` and `template_versions` are tenant-less
-- catalogue tables (DATA_MODEL §2: RLS = no) — SELECT only, no policy.
--
-- Grants: `app_api` plus exactly the background-job verbs the card's own worker job needs.
-- ADR-021 point 3: "their RLS and grants arrive with the module card that first uses them."
--   app_worker  SELECT ON invitation_versions — the `invitations.publish-fanout` handler
--               (route `invitation.version_published`) reads the published snapshot it warms;
--               nothing else (no invitations, no drafts, no entitlements, no templates).
--   app_report  nothing.
-- Least privilege: no DELETE anywhere, no TRUNCATE / REFERENCES / TRIGGER, no `GRANT ALL`.
--
-- DOWN (manual; Prisma has no down migrations). Reverses exactly what is added here:
--   REVOKE SELECT, INSERT, UPDATE ON TABLE "invitations" FROM app_api;
--   REVOKE SELECT, INSERT, UPDATE ON TABLE "invitation_drafts" FROM app_api;
--   REVOKE SELECT, INSERT ON TABLE "invitation_versions" FROM app_api;
--   REVOKE SELECT ON TABLE "entitlements" FROM app_api;
--   REVOKE SELECT ON TABLE "templates" FROM app_api;
--   REVOKE SELECT ON TABLE "template_versions" FROM app_api;
--   REVOKE SELECT ON TABLE "invitation_versions" FROM app_worker;
--   DROP POLICY tenant_isolation ON "invitations";
--   DROP POLICY tenant_isolation ON "invitation_drafts";
--   DROP POLICY tenant_isolation ON "invitation_versions";
--   DROP POLICY tenant_isolation ON "entitlements";
--   ALTER TABLE "invitations" DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE "invitation_drafts" DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE "invitation_versions" DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE "entitlements" DISABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. Row-Level Security (ADR-005 §4; SQL draft §6; migration-005 pattern)
-- ============================================================================

ALTER TABLE "invitations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invitations" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "invitations"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

ALTER TABLE "invitation_drafts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invitation_drafts" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "invitation_drafts"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

ALTER TABLE "invitation_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invitation_versions" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "invitation_versions"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

ALTER TABLE "entitlements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "entitlements" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "entitlements"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

-- ============================================================================
-- 2. Grants — least privilege (ADR-021 point 3)
-- ============================================================================

-- The API role: the studio backend writes.
GRANT SELECT, INSERT, UPDATE ON "invitations" TO app_api;
GRANT SELECT, INSERT, UPDATE ON "invitation_drafts" TO app_api;
-- Immutable by privilege: no UPDATE, no DELETE on a published snapshot.
GRANT SELECT, INSERT ON "invitation_versions" TO app_api;
-- The entitlement check is read-only here; orders (P6-13) grants the writes.
GRANT SELECT ON "entitlements" TO app_api;
-- The pinned template version's manifest + data_schema (draft validation); read-only.
GRANT SELECT ON "templates" TO app_api;
GRANT SELECT ON "template_versions" TO app_api;

-- The background-job role: only the invitations.publish-fanout handler's verb (card item 4).
GRANT SELECT ON "invitation_versions" TO app_worker;
