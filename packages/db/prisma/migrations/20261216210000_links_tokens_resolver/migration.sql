-- Migration 009 — invitations module: personal links (P6-06) — guest_links, guest_link_stats,
-- link_events (monthly partitions), the pre-tenant resolver `resolve_guest_link()`, grants and
-- RLS.
-- Card t_c9450d23 (ih-api). The tables were created by migration 001 (ADR-021); migrations
-- 001–008 are never edited. Additive only: RLS, policies, grants, one partial unique index, the
-- link_events monthly partition DDL owed by ADR-021 point 4, and the SECURITY DEFINER resolver
-- from docs/database/sql/ledger_and_rls.draft.sql §6 with its helper functions (SQL draft §6,
-- §7). No column, enum or data change. `prisma migrate diff --from-migrations … --to-schema`
-- stays empty: measured on this tree with the pinned Prisma 7.10.1 — a partitioned link_events
-- (parent + monthly partitions + the pre-2026-12 legacy partition) prints `-- This is an empty
-- migration.` exit 0, because Prisma does not model partition children or PARTITION BY.
--
-- What the module touches (ENDPOINT_CATALOGUE_R1 §9 lines 153–158, §10 line 171;
-- PHASE6-PLAN §P6-06; ADR-002 §1, §5; DATA_MODEL §5 (link lifetime), §6 (guest_links,
-- link_events, guest_link_stats); MODULE_SPECS §12; SC-42):
--   guest_links       SELECT, INSERT, UPDATE for app_api — generate, host link read, revoke,
--                     regenerate, public link. No DELETE: the row is kept (BR-71) and the
--                     ciphertext is nulled on erasure (DATA_MODEL §6).
--   guest_link_stats  SELECT, INSERT, UPDATE for app_api and app_worker (record-open).
--   link_events       SELECT, INSERT for app_api and app_worker (activity log; partitioned).
--   guests            SELECT for app_worker — links.generate-bulk reads the event's guests.
--   invitations       SELECT for app_worker — links.generate-bulk pins the current
--                     `published_version_id`.
--   app_report        nothing (no report reads these tables in Phase 6).
--
-- ---------------------------------------------------------------------------
-- link_events monthly partition DDL (ADR-021 point 4: owed while the table is empty)
-- ---------------------------------------------------------------------------
-- Migration 001 created `link_events` as a plain table with PRIMARY KEY (occurred_at, id) and
-- index (link_id, occurred_at). PostgreSQL has no `ALTER TABLE … PARTITION BY`; converting a
-- plain table to a range-partitioned one normally means create-new + copy + DROP old — and
-- `DROP TABLE` is a destructive statement the ADR-021 Amendment 2 detector refuses (and the
-- history is a one-way door). This migration therefore converts WITHOUT any DROP:
--   1. rename the existing (empty) table to `link_events_legacy` and its two indexes so the
--      canonical names are free;
--   2. create the partitioned `link_events` with the exact migration-001 column list, defaults
--      and `link_events_pkey PRIMARY KEY (occurred_at, id)`, `PARTITION BY RANGE (occurred_at)`;
--   3. ATTACH the legacy table as the `MINVALUE → 2026-12-01` partition (it is empty and stays
--      empty: new rows land in the monthly partitions below; it has no grants of its own and
--      is unreachable by any application role — privileges on a partitioned parent are not
--      inherited by its partitions, and RLS on the parent governs parent access);
--   4. create monthly partitions 2026_12, 2027_01, 2027_02, 2027_03 (the current month and
--      three months ahead — OPERATIONS §"partition maintenance") and the composite index on
--      the parent (PostgreSQL creates the matching child indexes);
--   5. provide `ensure_month_partition(table, month)` (SQL draft §7 verbatim) for the future
--      `partitions.maintain` job. That job is not in this card (it is not one of the five
--      link/token handlers and is not in `apps/worker/config/worker.json`); until it lands the
--      explicit months above are the only writable ones, and an insert outside them fails
--      loudly ("no partition of relation link_events found for row") rather than silently.
-- Measured: migration replay in a throwaway shadow database + `prisma migrate diff
-- --from-migrations … --to-schema` → `-- This is an empty migration.`, exit 0.
--
-- ---------------------------------------------------------------------------
-- resolve_guest_link() — SECURITY DEFINER rules (SQL draft §6 lines 774–826)
-- ---------------------------------------------------------------------------
-- Guest-link resolution happens before the tenant is known (the token hash is the only input),
-- and `guest_links` / `events` / `ceremonies` use ENABLE + FORCE ROW LEVEL SECURITY. The
-- function is therefore owned by the NOLOGIN role `db_resolver` (NOSUPERUSER, NOBYPASSRLS,
-- NOCREATEDB, NOCREATEROLE) which holds SELECT only on guest_links, events, ceremonies and
-- platform_settings, plus read policies of its own (`resolver_read`, USING (true)). Rules kept:
--   - SECURITY DEFINER, owned by db_resolver — never a superuser or a BYPASSRLS role, so the
--     same definition works on a managed PostgreSQL;
--   - fixed `search_path = public` (SET clause, not a session setting);
--   - no dynamic SQL anywhere in the function; a single plain SELECT by `token_hash`;
--   - returns only the narrow resolve tuple — link_id, tenant_id, event_id, guest_id, status,
--     event_status, live_until, pinned_invitation_version_id. The API sets `app.tenant_id`
--     from tenant_id and performs every follow-up read under RLS;
--   - EXECUTE: PUBLIC revoked, `app_api` granted only (no app_worker, no app_report);
--   - live lifetime (L-1, ADR-018; DATA_MODEL §5): `live_until` is computed on every call as
--     end of the local event day + N hours, N = events.link_lifetime_override_hours else the
--     live setting events.link_lifetime_hours_after_event_day else 24. Nothing is stored.
--     The event-day anchor is `max(coalesce(ceremonies.ends_at, ceremonies.starts_at))` over
--     the event's live ceremonies first, then retention_anchor_at, ends_at, starts_at — the
--     same live anchor P6-02's `GET /events/{eventId}/link-lifetime` and the end-scheduler use
--     (the ceremonies module does not write events.retention_anchor_at; without the subquery
--     the resolver and the events endpoint would disagree, and DATA_MODEL §5's rule is "the
--     day the last ceremony ends"). `ceremonies` is granted to db_resolver + a resolver_read
--     policy for that subquery only. This is the one deliberate extension of the draft §6 SQL.
--
-- ---------------------------------------------------------------------------
-- RLS and grants
-- ---------------------------------------------------------------------------
-- Row-Level Security: guest_links, guest_link_stats and link_events are all in the
-- tenant_isolation list of SQL draft §6 and DATA_MODEL §6 marks them RLS = yes. Same shape as
-- migrations 005/007/008: ENABLE + FORCE, `tenant_id = app_tenant() OR app_staff_cross_tenant()`
-- USING and WITH CHECK. A missing tenant context makes app_tenant() NULL → 0 rows (fail closed).
-- `app_api` / `app_worker` are not owners, not SUPERUSER and not BYPASSRLS.
-- Grants follow ADR-021 point 3 (least privilege, at first use). No TRUNCATE, REFERENCES or
-- TRIGGER for any application role; no DELETE on guest_links (rows are kept), no UPDATE on
-- link_events (append-only activity log by privilege).
--
-- Partial unique index (SQL draft §5 lines 590–593): exactly one ACTIVE personal link per guest.
--
-- DOWN (manual; Prisma has no down migrations). Reverses what is added here:
--   REVOKE SELECT, INSERT, UPDATE ON TABLE "guest_links" FROM app_api, app_worker;
--   REVOKE SELECT, INSERT, UPDATE ON TABLE "guest_link_stats" FROM app_api, app_worker;
--   REVOKE SELECT, INSERT ON TABLE "link_events" FROM app_api, app_worker;
--   REVOKE SELECT ON TABLE "guests" FROM app_worker;
--   REVOKE SELECT ON TABLE "invitations" FROM app_worker;
--   DROP INDEX "guest_links_one_active_per_guest";
--   DROP POLICY tenant_isolation ON "guest_links";
--   DROP POLICY tenant_isolation ON "guest_link_stats";
--   DROP POLICY tenant_isolation ON "link_events";
--   ALTER TABLE "guest_links" DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE "guest_link_stats" DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE "link_events" DISABLE ROW LEVEL SECURITY;
--   DROP POLICY resolver_read ON "guest_links";
--   DROP POLICY resolver_read ON "events";
--   DROP POLICY resolver_read ON "ceremonies";
--   DROP FUNCTION resolve_guest_link(bytea);
--   DROP FUNCTION event_day_ends_at(timestamptz, text);
--   DROP FUNCTION setting_int(text);
--   DROP FUNCTION ensure_month_partition(text, date);
--   REVOKE SELECT ON TABLE "guest_links", "events", "ceremonies", "platform_settings" FROM db_resolver;
--   REVOKE USAGE ON SCHEMA public FROM db_resolver;
--   (db_resolver owns no objects left; DROP ROLE db_resolver;)
--   -- the partition conversion is one-way: manual down = create the plain table, copy, drop
--   -- the partitioned parent and its partitions (maintenance window, table must be empty).

-- ============================================================================
-- 1. link_events — monthly range partitions (ADR-021 point 4; SQL draft §7)
-- ============================================================================

ALTER TABLE "link_events" RENAME TO "link_events_legacy";
ALTER INDEX "link_events_pkey" RENAME TO "link_events_legacy_pkey";
ALTER INDEX "link_events_link_id_occurred_at_idx"
  RENAME TO "link_events_legacy_link_id_occurred_at_idx";

CREATE TABLE "link_events" (
    "id" UUID NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "tenant_id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "guest_id" UUID,
    "type" "LinkEventType" NOT NULL,
    "channel" "Channel",
    "is_bot" BOOLEAN NOT NULL DEFAULT false,
    "meta" JSONB,

    CONSTRAINT "link_events_pkey" PRIMARY KEY ("occurred_at","id")
) PARTITION BY RANGE ("occurred_at");

ALTER TABLE "link_events" ATTACH PARTITION "link_events_legacy"
  FOR VALUES FROM (MINVALUE) TO ('2026-12-01');

CREATE TABLE "link_events_2026_12" PARTITION OF "link_events"
  FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');
CREATE TABLE "link_events_2027_01" PARTITION OF "link_events"
  FOR VALUES FROM ('2027-01-01') TO ('2027-02-01');
CREATE TABLE "link_events_2027_02" PARTITION OF "link_events"
  FOR VALUES FROM ('2027-02-01') TO ('2027-03-01');
CREATE TABLE "link_events_2027_03" PARTITION OF "link_events"
  FOR VALUES FROM ('2027-03-01') TO ('2027-04-01');

CREATE INDEX "link_events_link_id_occurred_at_idx"
  ON "link_events" ("link_id", "occurred_at");

-- SQL draft §7 verbatim. SECURITY INVOKER (default): the caller needs the owner's right to
-- create tables, so only the migration/owner role or a future maintenance card's role can run
-- it; EXECUTE is not granted to any application role here.
CREATE OR REPLACE FUNCTION ensure_month_partition(p_table text, p_month date)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_from date := date_trunc('month', p_month)::date;
  v_to   date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_name text := format('%s_%s', p_table, to_char(v_from, 'YYYY_MM'));
BEGIN
  EXECUTE format(
    'CREATE TABLE IF NOT EXISTS %I PARTITION OF %I FOR VALUES FROM (%L) TO (%L)',
    v_name, p_table, v_from, v_to);
END $$;
REVOKE ALL ON FUNCTION ensure_month_partition(text, date) FROM PUBLIC;

-- ============================================================================
-- 2. Row-Level Security (ADR-005 §4; SQL draft §6; migration-005 pattern)
-- ============================================================================

ALTER TABLE "guest_links" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "guest_links" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "guest_links"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

ALTER TABLE "guest_link_stats" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "guest_link_stats" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "guest_link_stats"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

ALTER TABLE "link_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "link_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "link_events"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

-- ============================================================================
-- 3. Grants — app_api + the one worker the link/token jobs need (ADR-021 point 3)
-- ============================================================================

GRANT SELECT, INSERT, UPDATE ON "guest_links" TO app_api;
GRANT SELECT, INSERT, UPDATE ON "guest_link_stats" TO app_api;
GRANT SELECT, INSERT ON "link_events" TO app_api;

GRANT SELECT, INSERT, UPDATE ON "guest_links" TO app_worker;
GRANT SELECT, INSERT, UPDATE ON "guest_link_stats" TO app_worker;
GRANT SELECT, INSERT ON "link_events" TO app_worker;
GRANT SELECT ON "guests" TO app_worker;
GRANT SELECT ON "invitations" TO app_worker;

-- ============================================================================
-- 4. Partial unique index — exactly one ACTIVE personal link per guest
--    (SQL draft §5 lines 590–593; DATA_MODEL §6; BR-77)
-- ============================================================================

CREATE UNIQUE INDEX guest_links_one_active_per_guest
  ON guest_links (guest_id)
  WHERE status = 'ACTIVE' AND kind = 'GUEST';

-- ============================================================================
-- 5. Pre-tenant resolver — db_resolver role, policies, helpers, resolve_guest_link()
--    (SQL draft §6 lines 774–826)
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'db_resolver') THEN
    CREATE ROLE db_resolver NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO db_resolver;
GRANT SELECT ON TABLE "guest_links", "events", "ceremonies", "platform_settings" TO db_resolver;

CREATE POLICY resolver_read ON "guest_links" FOR SELECT TO db_resolver USING (true);
CREATE POLICY resolver_read ON "events" FOR SELECT TO db_resolver USING (true);
CREATE POLICY resolver_read ON "ceremonies" FOR SELECT TO db_resolver USING (true);

-- Live settings helper (SQL draft §6).
CREATE OR REPLACE FUNCTION setting_int(p_key text)
RETURNS int LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT (value #>> '{}')::int FROM platform_settings WHERE key = p_key
$$;

-- End of the local event day in the event's timezone (SQL draft §6).
CREATE OR REPLACE FUNCTION event_day_ends_at(p_anchor timestamptz, p_tz text)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT (date_trunc('day', p_anchor AT TIME ZONE p_tz) + interval '1 day') AT TIME ZONE p_tz
$$;

CREATE OR REPLACE FUNCTION resolve_guest_link(p_token_hash bytea)
RETURNS TABLE (link_id uuid, tenant_id uuid, event_id uuid, guest_id uuid,
               status text, event_status text, live_until timestamptz,
               pinned_invitation_version_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT l.id, l.tenant_id, l.event_id, l.guest_id, l.status::text, e.status::text,
         event_day_ends_at(
           coalesce(
             (SELECT max(coalesce(c.ends_at, c.starts_at))
                FROM ceremonies c
               WHERE c.tenant_id = e.tenant_id
                 AND c.event_id = e.id
                 AND c.deleted_at IS NULL),
             e.retention_anchor_at, e.ends_at, e.starts_at),
           e.timezone)
           + make_interval(hours => coalesce(e.link_lifetime_override_hours,
                                             setting_int('events.link_lifetime_hours_after_event_day'),
                                             24)),
         l.pinned_invitation_version_id
  FROM guest_links l
  JOIN events e ON e.id = l.event_id
  WHERE l.token_hash = p_token_hash
$$;

ALTER FUNCTION resolve_guest_link(bytea) OWNER TO db_resolver;
REVOKE ALL ON FUNCTION resolve_guest_link(bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_guest_link(bytea) TO app_api;

REVOKE ALL ON FUNCTION setting_int(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION event_day_ends_at(timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION setting_int(text) TO db_resolver;
GRANT EXECUTE ON FUNCTION event_day_ends_at(timestamptz, text) TO db_resolver;
