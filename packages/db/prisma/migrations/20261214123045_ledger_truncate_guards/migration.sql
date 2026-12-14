-- Migration 004 — ledger TRUNCATE guards (ADR-021 Amendment 2 Decision 2).
-- Card t_c0527080 (FIX-AUD1-04, bot ih-db). The directory name is the identity; the
-- history is ordered by timestamp. Migrations 001, 002, the ledger-core migration
-- (`20261213154912_ledger_core`) and 003 (`20261214105435_auth_grants`) are never edited.
--
-- Why: the ledger is append-only by BEFORE UPDATE OR DELETE row triggers
-- (`20261213154912_ledger_core` section 1), and TRUNCATE bypasses row triggers. The
-- application roles hold no TRUNCATE privilege (42501), but the table owner and the
-- migration role could TRUNCATE the books and bypass the append-only row triggers.
-- SQL draft §1 lines 59–66 defines the two missing statement-level guards; ADR-021
-- Amendment 2 Decision 2 rules them owed and exempts the `CREATE [CONSTRAINT] TRIGGER …
-- BEFORE … TRUNCATE … EXECUTE FUNCTION …` form from the destructive-change detector's
-- TRUNCATE word rule (the detector exempts exactly that form; see
-- `packages/db/scripts/check-destructive-migrations.mjs`).
--
-- What this migration adds
--   1. `ledger_entries_no_truncate` and `ledger_journals_no_truncate`: BEFORE TRUNCATE
--      statement triggers that call the existing `forbid_update_delete()`, which raises
--      `restrict_violation` (23001) "table <name> is append-only (TRUNCATE blocked)" for
--      every role, the table owner and the migration role included. No new function is
--      created; the trigger function's EXECUTE was already revoked from PUBLIC by the
--      ledger-core migration (section 6).
--   2. The grant shape ruled in ADR-005 Amendment 2 Decision 2: `app_api` and `app_worker`
--      keep SELECT, INSERT only on the two guarded tables, `app_report` SELECT only; no
--      application role holds UPDATE, DELETE, TRUNCATE, REFERENCES or TRIGGER. `REVOKE ALL`
--      followed by the exact re-GRANTs makes that shape deterministic even if TRUNCATE had
--      been granted out of band. The grant statements do not spell the word (they use
--      `REVOKE ALL` then the exact re-GRANTs); the detector's Decision 2 exemption covers
--      only the `CREATE TRIGGER … BEFORE TRUNCATE` statements.
--
-- DOWN (manual; Prisma has no down migrations). Reverses exactly what this migration adds:
--   DROP TRIGGER ledger_entries_no_truncate ON ledger_entries;
--   DROP TRIGGER ledger_journals_no_truncate ON ledger_journals;
-- The grant statements below re-apply the grant shape of `20261213154912_ledger_core`
-- section 5 verbatim (SELECT, INSERT for app_api/app_worker; SELECT for app_report), so
-- the down path leaves that shape as it was. Reversibility was executed on the fresh
-- database in a rolled-back transaction: with both triggers dropped the owner TRUNCATE of
-- `ledger_entries` succeeds; after ROLLBACK both triggers and the rows are back and the
-- TRUNCATE is refused again.

-- ============================================================================
-- 1. BEFORE TRUNCATE guards (SQL draft §1 lines 59–66)
-- ============================================================================

CREATE TRIGGER ledger_entries_no_truncate
  BEFORE TRUNCATE ON ledger_entries
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER ledger_journals_no_truncate
  BEFORE TRUNCATE ON ledger_journals
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();

-- ============================================================================
-- 2. Grant shape (ADR-005 Amendment 2 Decision 2; ledger-core migration section 5)
-- ============================================================================

REVOKE ALL ON TABLE ledger_journals, ledger_entries FROM app_api, app_worker, app_report;

GRANT SELECT, INSERT ON TABLE ledger_journals, ledger_entries TO app_api, app_worker;
GRANT SELECT ON TABLE ledger_journals, ledger_entries TO app_report;
