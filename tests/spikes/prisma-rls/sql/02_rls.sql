-- SPIKE ONLY — RLS guards, copied in shape from docs/database/sql/ledger_and_rls.draft.sql §6.
-- That file is a DRAFT and is not applied by this card; this is the spike's throwaway copy of
-- the same idea, narrowed to `events` and `guests` (the two tenant-scoped tables in this schema).

CREATE OR REPLACE FUNCTION app_tenant() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.tenant_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app_staff_cross_tenant() RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT coalesce(current_setting('app.staff_cross_tenant', true), 'off') = 'on'
$$;

ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON events;
CREATE POLICY tenant_isolation ON events
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

ALTER TABLE guests ENABLE ROW LEVEL SECURITY;
ALTER TABLE guests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON guests;
CREATE POLICY tenant_isolation ON guests
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());
