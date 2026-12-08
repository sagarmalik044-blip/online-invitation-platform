-- SPIKE ONLY — the application role. Mirrors docs/database/sql/ledger_and_rls.draft.sql §0:
-- no BYPASSRLS, no table ownership, no superuser.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_api') THEN
    CREATE ROLE app_api LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE INHERIT;
  END IF;
END
$$;
