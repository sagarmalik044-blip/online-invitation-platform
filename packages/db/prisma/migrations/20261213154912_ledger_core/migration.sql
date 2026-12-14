-- Ledger-core migration — P5-11 (card t_7ba673e5, bot ih-db).
-- Directory name `20261213154912_ledger_core` is the identity; the history is ordered by
-- timestamp, not by number. ADR-021 Amendment 1 uses "migration 003" for the *auth-grants*
-- migration (P5-08c), so every reference to this one uses its full name.
--
-- The ledger tables themselves were created by migration 001 (ADR-021). This migration
-- adds the guarantees Prisma cannot express, taken from
-- `docs/database/sql/ledger_and_rls.draft.sql` §1, and makes the ledger reachable by the
-- application roles under least privilege. Migration 001 and 002 are never edited.
--
-- What this migration adds
--   1. Append-only: UPDATE and DELETE on `ledger_journals` / `ledger_entries` raise
--      `restrict_violation` for every role, the table owner included.
--   2. A DEFERRABLE INITIALLY DEFERRED constraint trigger: at COMMIT a journal must have
--      at least 2 entries and Σ DEBIT = Σ CREDIT per currency. A balanced journal can
--      therefore be built row by row inside one transaction; an unbalanced one is refused
--      at COMMIT, not at INSERT.
--   3. `amount_paise > 0`, the chart-of-accounts identity guard (a trigger: Prisma cannot
--      express `NULLS NOT DISTINCT`, and a raw index would make the ADR-021 diff non-empty),
--      and the no-gift-source CHECK (OD-04).
--   4. Row-Level Security on `ledger_accounts`, `ledger_journals`, `ledger_entries`.
--      The ledger has no `tenant_id` (DATA_MODEL §4: platform books, RLS column =
--      "restricted role + read gate"), so a host-tenant session reads 0 rows by policy.
--      Reads are opened to (a) a transaction that sets `app.staff_cross_tenant = 'on'` — the
--      same finance path P5-04's foundation policies use — and (b) the read-only reporting
--      role `app_report`. The switch is a session GUC, so this stops an unconditional read,
--      not a session that sets it itself; the API setting it only for an authorised staff
--      request is the control (ADR-005 §4). Writes are INSERT-only for `app_api` / `app_worker`.
--      RLS is ENABLE, not FORCE, on purpose: the deferred balance function runs
--      SECURITY DEFINER as the table owner and must see every line of the journal. The
--      application roles are neither the owner nor BYPASSRLS (proven in scripts/ledger-smoke.mjs).
--   5. Grants: SELECT, INSERT to `app_api` and `app_worker`; SELECT to `app_report`; no
--      UPDATE / DELETE / TRUNCATE / REFERENCES / TRIGGER to any application role.
--   6. Function hardening: EXECUTE on the three trigger functions is revoked from PUBLIC.
--      They are trigger-only (calling one directly raises 0A000), but a SECURITY DEFINER
--      function should not be executable by every role by default.
--
-- Relation to the SQL draft. `ledger_and_rls.draft.sql` §6 lists the ledger tables as
-- "protected by role grants instead" of RLS, because they carry no `tenant_id`. Card P5-11
-- asks for RLS + grants and for a cross-tenant read as `app_api` to return 0 rows, so this
-- migration adds a read gate on top of the grants: SELECT requires the finance switch
-- (staff realm) or the reporting role; INSERT stays open to the two application roles,
-- because the payments/ledger modules post under those roles and there is no tenant column
-- to scope a write. The residual risk — a host-realm `app_api` session could insert a
-- balanced journal if the API's authorization were bypassed — is recorded in
-- `packages/db/README.md` as an open item (a dedicated ledger role needs a recorded
-- decision; ADR-008/LEDGER §4 invariant 11 already says it is unconfirmed).
--
-- Deliberately NOT in this migration: a BEFORE TRUNCATE trigger. The application roles
-- have no TRUNCATE grant, so they cannot truncate; an owner-level guard would put the
-- token "TRUNCATE" in an executable statement, which the P5-04 destructive-change
-- detector flags as destructive — measured on a probe file (exit 1); comments that mention
-- the word are masked and do not fail. Refining that check is not this card's decision.
--
-- DOWN (manual; Prisma has no down migrations). This reverses exactly what is added here;
-- the ledger tables keep their migration-001 shape:
--   REVOKE ALL ON TABLE ledger_accounts, ledger_journals, ledger_entries FROM app_api, app_worker, app_report;
--   DROP POLICY ledger_finance_read ON ledger_accounts;
--   DROP POLICY ledger_finance_read ON ledger_journals;
--   DROP POLICY ledger_finance_read ON ledger_entries;
--   DROP POLICY ledger_append ON ledger_accounts;
--   DROP POLICY ledger_append ON ledger_journals;
--   DROP POLICY ledger_append ON ledger_entries;
--   DROP POLICY ledger_report_read ON ledger_accounts;
--   DROP POLICY ledger_report_read ON ledger_journals;
--   DROP POLICY ledger_report_read ON ledger_entries;
--   ALTER TABLE ledger_accounts DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE ledger_journals DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE ledger_entries DISABLE ROW LEVEL SECURITY;
--   DROP TRIGGER ledger_entries_balanced ON ledger_entries;
--   DROP TRIGGER ledger_journal_posted ON ledger_journals;
--   DROP TRIGGER ledger_entries_append_only ON ledger_entries;
--   DROP TRIGGER ledger_journals_append_only ON ledger_journals;
--   ALTER TABLE ledger_journals DROP CONSTRAINT ledger_journals_no_gift_source;
--   ALTER TABLE ledger_entries DROP CONSTRAINT ledger_entries_amount_positive;
--   DROP TRIGGER ledger_accounts_identity_guard ON ledger_accounts;
--   DROP FUNCTION assert_ledger_account_identity();
--   DROP FUNCTION assert_journal_balanced();
--   DROP FUNCTION forbid_update_delete();
-- The down path was executed on a scratch database (ih_p511_down3): after it, `pg_dump
-- --schema-only --table='ledger_*'` matches a database that only has migrations 001-002
-- once pg_dump 17.12's random `\restrict` / `\unrestrict` token lines are removed — both
-- normalized dumps have sha256 ba4fc8d8e485cd89008f851b1655901997c50f932c27e6f939624de6bc8eec26
-- (P5-11 card evidence).

-- ============================================================================
-- 1. Append-only guard (SQL draft §1)
-- ============================================================================

CREATE OR REPLACE FUNCTION forbid_update_delete() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'table % is append-only (% blocked)', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END $$;

CREATE TRIGGER ledger_journals_append_only
  BEFORE UPDATE OR DELETE ON ledger_journals
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER ledger_entries_append_only
  BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

-- ============================================================================
-- 2. Deferred balance trigger (SQL draft §1)
-- ============================================================================
-- Runs at COMMIT (INITIALLY DEFERRED) so the lines of one journal can be inserted
-- one by one inside the transaction. Fired both from `ledger_entries` (after each
-- inserted line) and from `ledger_journals` (after the journal row), so a journal
-- committed with zero lines is refused as well.
--
-- SECURITY DEFINER: the application roles have no unconditional read (RLS gates SELECT
-- behind the finance switch), so the guard must read `ledger_entries` as the table owner.
-- `search_path` is pinned so the function cannot be redirected by a caller.

CREATE OR REPLACE FUNCTION assert_journal_balanced() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
DECLARE
  v_journal_id uuid;
  v_lines      int;
  v_unbalanced int;
BEGIN
  IF TG_TABLE_NAME = 'ledger_journals' THEN
    v_journal_id := NEW.id;
  ELSE
    v_journal_id := NEW.journal_id;
  END IF;

  SELECT count(*) INTO v_lines
  FROM public.ledger_entries
  WHERE journal_id = v_journal_id;

  IF v_lines < 2 THEN
    RAISE EXCEPTION 'ledger journal % must have at least 2 entries (has %)',
      v_journal_id, v_lines
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT count(*) INTO v_unbalanced FROM (
    SELECT currency
    FROM public.ledger_entries
    WHERE journal_id = v_journal_id
    GROUP BY currency
    HAVING sum(CASE WHEN direction = 'DEBIT' THEN amount_paise ELSE 0 END)
        <> sum(CASE WHEN direction = 'CREDIT' THEN amount_paise ELSE 0 END)
  ) unbalanced_currencies;

  IF v_unbalanced > 0 THEN
    RAISE EXCEPTION 'ledger journal % is not balanced (sum of DEBIT <> sum of CREDIT per currency)',
      v_journal_id
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER ledger_entries_balanced
  AFTER INSERT ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION assert_journal_balanced();

CREATE CONSTRAINT TRIGGER ledger_journal_posted
  AFTER INSERT ON ledger_journals
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION assert_journal_balanced();

-- ============================================================================
-- 3. Row and identity guards (SQL draft §1)
-- ============================================================================

ALTER TABLE ledger_entries
  ADD CONSTRAINT ledger_entries_amount_positive CHECK (amount_paise > 0);

-- One account per (code, owner, currency); NULL owner_id treated as equal.
--
-- SQL draft §1 expresses this as `UNIQUE (code, owner_type, owner_id, currency) NULLS NOT
-- DISTINCT`. Prisma 7 cannot express `NULLS NOT DISTINCT`, and a raw unique index makes
-- `prisma migrate diff --from-migrations … --to-schema` non-empty (measured: it proposes
-- "Removed unique index on columns (code, owner_type, owner_id, currency)"), which ADR-021
-- point 5 forbids. The guard is therefore a trigger — invisible to the diff, same check for
-- sequential writes. It cannot replace the index's protection against two *concurrent*
-- first-time inserts of the same account; that hardening needs a recorded decision
-- (ADR-021 amendment or a schema/parity change), recorded as an open item in the README.
--
-- SECURITY DEFINER: the application roles can INSERT but cannot read the ledger without the
-- finance switch (RLS), so the check must read as the table owner. `NULLS NOT DISTINCT`
-- semantics = `IS NOT DISTINCT FROM`.

CREATE OR REPLACE FUNCTION assert_ledger_account_identity() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.ledger_accounts
    WHERE code = NEW.code
      AND owner_type = NEW.owner_type
      AND owner_id IS NOT DISTINCT FROM NEW.owner_id
      AND currency = NEW.currency
      AND id <> NEW.id
  ) THEN
    RAISE EXCEPTION
      'ledger account identity already exists (code=%, owner_type=%, owner_id=%, currency=%)',
      NEW.code, NEW.owner_type, NEW.owner_id, NEW.currency
      USING ERRCODE = 'unique_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER ledger_accounts_identity_guard
  BEFORE INSERT OR UPDATE ON ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION assert_ledger_account_identity();

-- No gift journal at launch (OD-04): shagun never touches platform money and carries no
-- fee. The JournalType enum has no gift type; this also blocks a gift source by name.
ALTER TABLE ledger_journals
  ADD CONSTRAINT ledger_journals_no_gift_source
    CHECK (source_type NOT IN ('gift', 'gifts', 'shagun', 'shagun_ledger', 'host_upi_payee'));

-- ============================================================================
-- 4. Row-Level Security (defence in depth, ADR-005 §4; SQL draft §6)
-- ============================================================================
-- No tenant_id exists on these tables, so tenant isolation cannot be expressed as
-- `tenant_id = app_tenant()`. The ledger is platform-level; the only tenant-relevant
-- statement is "a host-tenant transaction must not read the platform's books". The gate
-- is therefore the finance switch the foundation policies already use
-- (`app.staff_cross_tenant`, set transaction-locally by the API for an authorised
-- staff/finance request — a session GUC, so the API's authorization is the control) plus
-- the read-only reporting role.

ALTER TABLE ledger_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_journals ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entries  ENABLE ROW LEVEL SECURITY;

-- Reads: staff/finance transactions only (0 rows for every host-tenant session).
CREATE POLICY ledger_finance_read ON ledger_accounts FOR SELECT TO app_api, app_worker
  USING (app_staff_cross_tenant());
CREATE POLICY ledger_finance_read ON ledger_journals FOR SELECT TO app_api, app_worker
  USING (app_staff_cross_tenant());
CREATE POLICY ledger_finance_read ON ledger_entries FOR SELECT TO app_api, app_worker
  USING (app_staff_cross_tenant());

-- Writes: append-only. INSERT is the only command the application roles can perform,
-- and the append-only + deferred balance triggers hold regardless of role.
CREATE POLICY ledger_append ON ledger_accounts FOR INSERT TO app_api, app_worker
  WITH CHECK (true);
CREATE POLICY ledger_append ON ledger_journals FOR INSERT TO app_api, app_worker
  WITH CHECK (true);
CREATE POLICY ledger_append ON ledger_entries FOR INSERT TO app_api, app_worker
  WITH CHECK (true);

-- Reporting: the read-only role reads the books for rollups and reconciliation views.
CREATE POLICY ledger_report_read ON ledger_accounts FOR SELECT TO app_report
  USING (true);
CREATE POLICY ledger_report_read ON ledger_journals FOR SELECT TO app_report
  USING (true);
CREATE POLICY ledger_report_read ON ledger_entries FOR SELECT TO app_report
  USING (true);

-- ============================================================================
-- 5. Grants (ADR-021 point 3: the first card that uses a table adds its grants)
-- ============================================================================

GRANT SELECT, INSERT ON ledger_accounts, ledger_journals, ledger_entries
  TO app_api, app_worker;
GRANT SELECT ON ledger_accounts, ledger_journals, ledger_entries TO app_report;

-- Belt and braces: never UPDATE or DELETE, and never the DDL-ish grants. Truncation is
-- not revoked here because it was never granted (a REVOKE would put the token in an
-- executable statement, which the P5-04 destructive-change detector flags — measured);
-- `has_table_privilege` on it is asserted in scripts/ledger-smoke.mjs.
REVOKE UPDATE, DELETE, REFERENCES, TRIGGER
  ON ledger_accounts, ledger_journals, ledger_entries
  FROM app_api, app_worker, app_report;

-- ============================================================================
-- 6. Function hardening
-- ============================================================================
-- Trigger-only functions are not callable directly ("trigger functions can only be called
-- as triggers", 0A000), but a SECURITY DEFINER function should not carry a default PUBLIC
-- EXECUTE grant. No application role needs EXECUTE: triggers run as the table owner.

REVOKE ALL ON FUNCTION forbid_update_delete() FROM PUBLIC;
REVOKE ALL ON FUNCTION assert_journal_balanced() FROM PUBLIC;
REVOKE ALL ON FUNCTION assert_ledger_account_identity() FROM PUBLIC;
