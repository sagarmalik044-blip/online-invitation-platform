-- SPIKE ONLY — DML grants for app_api. Ownership stays with app_dev (the migration role),
-- exactly as the draft's §0 comment says ("The migration role owns the tables; app roles get only DML").
GRANT USAGE ON SCHEMA public TO app_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenants, events, guests TO app_api;
-- the control table is intentionally readable too, so the negative control can run as app_api
GRANT SELECT ON _control_no_rls TO app_api;
