-- =============================================================================
-- DRAFT. DO NOT APPLY. Owner: Agent 06. Companion to ../schema.draft.prisma.
-- Database-level guarantees that Prisma cannot express. In Phase 5 these go into
-- hand-edited migrations (`prisma migrate dev --create-only`, then append this SQL),
-- each with a tested down/restore path.
-- Column names are the final snake_case names.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Extensions and roles
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Application roles. The migration role owns the tables; app roles get only DML.
-- app_api:    API service. RLS applies.
-- app_worker: background jobs. RLS applies; sets app.tenant_id per job.
-- app_report: read-only reporting (rollups, ledger views). No access to guest PII tables.
-- Neither app role has BYPASSRLS or table ownership.
-- CREATE ROLE app_api NOLOGIN;  CREATE ROLE app_worker NOLOGIN;  CREATE ROLE app_report NOLOGIN;

-- Session context, set at the start of every transaction by the API and worker:
--   SELECT set_config('app.tenant_id', '<uuid>', true);          -- transaction-local
--   SELECT set_config('app.actor_id', '<uuid>', true);
--   SELECT set_config('app.staff_cross_tenant', 'on', true);     -- ONLY for staff-realm calls
--                                                                -- with permission; audit-logged
--                                                                -- by the API

-- -----------------------------------------------------------------------------
-- 1. Ledger: append-only + balanced journals (ADR-008)
-- -----------------------------------------------------------------------------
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

-- TRUNCATE bypasses row triggers, so block it explicitly.
CREATE TRIGGER ledger_entries_no_truncate
  BEFORE TRUNCATE ON ledger_entries
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER ledger_journals_no_truncate
  BEFORE TRUNCATE ON ledger_journals
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();

ALTER TABLE ledger_entries ADD CONSTRAINT ledger_entries_amount_positive CHECK (amount_paise > 0);

-- Defence in depth: app roles can never UPDATE or DELETE.
-- REVOKE UPDATE, DELETE, TRUNCATE ON ledger_journals, ledger_entries FROM app_api, app_worker;

-- Balanced-journal check, deferred to COMMIT so all lines of a journal can be
-- inserted within the transaction first.
CREATE OR REPLACE FUNCTION assert_journal_balanced() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_lines int;
  v_unbalanced int;
BEGIN
  SELECT count(*) INTO v_lines FROM ledger_entries WHERE journal_id = NEW.journal_id;
  IF v_lines < 2 THEN
    RAISE EXCEPTION 'journal % has fewer than 2 lines', NEW.journal_id;
  END IF;

  SELECT count(*) INTO v_unbalanced FROM (
    SELECT currency
    FROM ledger_entries
    WHERE journal_id = NEW.journal_id
    GROUP BY currency
    HAVING sum(CASE WHEN direction = 'DEBIT' THEN amount_paise ELSE 0 END)
        <> sum(CASE WHEN direction = 'CREDIT' THEN amount_paise ELSE 0 END)
  ) t;
  IF v_unbalanced > 0 THEN
    RAISE EXCEPTION 'journal % is not balanced', NEW.journal_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER ledger_entries_balanced
  AFTER INSERT ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION assert_journal_balanced();

-- One account per (code, owner, currency); NULL owner_id treated as equal.
CREATE UNIQUE INDEX ledger_accounts_identity
  ON ledger_accounts (code, owner_type, owner_id, currency) NULLS NOT DISTINCT;

-- -----------------------------------------------------------------------------
-- 2. Immutability of versioned / historical rows
-- -----------------------------------------------------------------------------
-- Published template versions: manifest and data_schema frozen. Only status may
-- move PUBLISHED -> RETIRED.
CREATE OR REPLACE FUNCTION template_version_freeze() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'PUBLISHED' AND (
       NEW.manifest IS DISTINCT FROM OLD.manifest
    OR NEW.data_schema IS DISTINCT FROM OLD.data_schema
    OR NEW.semver IS DISTINCT FROM OLD.semver
    OR NEW.content_hash IS DISTINCT FROM OLD.content_hash
    OR (NEW.status <> 'PUBLISHED' AND NEW.status <> 'RETIRED')) THEN
    RAISE EXCEPTION 'published template_version % is immutable', OLD.id;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER template_versions_freeze
  BEFORE UPDATE ON template_versions
  FOR EACH ROW EXECUTE FUNCTION template_version_freeze();

CREATE TRIGGER template_versions_no_delete
  BEFORE DELETE ON template_versions
  FOR EACH ROW WHEN (OLD.status IN ('PUBLISHED', 'RETIRED'))
  EXECUTE FUNCTION forbid_update_delete();

-- Fully immutable tables (new version = new row).
CREATE TRIGGER invitation_versions_immutable
  BEFORE UPDATE OR DELETE ON invitation_versions
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER product_prices_immutable
  BEFORE UPDATE OR DELETE ON product_prices
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER consent_records_append_only
  BEFORE UPDATE OR DELETE ON consent_records
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER privacy_notices_immutable
  BEFORE UPDATE OR DELETE ON privacy_notices
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE OR REPLACE FUNCTION flag_version_freeze() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'DRAFT' AND NEW.rules IS DISTINCT FROM OLD.rules THEN
    RAISE EXCEPTION 'flag_version % is published and immutable', OLD.id;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER flag_versions_freeze
  BEFORE UPDATE ON flag_versions
  FOR EACH ROW EXECUTE FUNCTION flag_version_freeze();

-- NOTE: invitation_versions / consent_records rows that hold personal data are
-- erased by the retention job via a dedicated SECURITY DEFINER function
-- `erase_personal_rows(...)` owned by the migration role. That is the only path
-- allowed to bypass these triggers (it disables them per statement with
-- session_replication_role), and every run is recorded in retention_runs.

-- -----------------------------------------------------------------------------
-- 3. Validity-range exclusion constraints (no overlapping versions)
-- -----------------------------------------------------------------------------
ALTER TABLE product_prices
  ADD CONSTRAINT product_prices_sale_le_base
    CHECK (sale_paise IS NULL OR (sale_paise >= 0 AND sale_paise <= base_paise)),
  ADD CONSTRAINT product_prices_base_nonneg CHECK (base_paise >= 0),
  ADD CONSTRAINT product_prices_no_overlap EXCLUDE USING gist (
    product_id WITH =, currency WITH =,
    tstzrange(valid_from, coalesce(valid_to, 'infinity'::timestamptz), '[)') WITH &&
  );

ALTER TABLE tax_rules_gst
  ADD CONSTRAINT tax_rules_gst_no_overlap EXCLUDE USING gist (
    code WITH =,
    tstzrange(valid_from, coalesce(valid_to, 'infinity'::timestamptz), '[)') WITH &&
  );

-- R2/R3 tables follow the same pattern:
-- tax_rules_tds (payouts)      (code)
-- gift_fee_rules (gifts)       (mode, scope, coalesce(scope_id, '00000000-0000-0000-0000-000000000000'))
-- revenue_share_rules (media)  (scope, coalesce(scope_id, ...)) + CHECK (owner_bps + platform_bps = 10000)
-- commission_agreements (influencer_id, scope, template_id, campaign_id)

-- -----------------------------------------------------------------------------
-- 4. CHECK constraints (money arithmetic, formats, https-only URLs)
-- -----------------------------------------------------------------------------
ALTER TABLE orders
  ADD CONSTRAINT orders_amounts_nonneg CHECK (
    subtotal_paise >= 0 AND discount_paise >= 0 AND tax_paise >= 0 AND total_paise >= 0),
  ADD CONSTRAINT orders_total_math CHECK (
    total_paise = subtotal_paise - discount_paise + tax_paise);

ALTER TABLE order_items
  ADD CONSTRAINT order_items_math CHECK (
    quantity > 0
    AND line_total_paise = unit_paise * quantity - discount_paise + tax_paise
    AND line_total_paise >= 0);

ALTER TABLE promotions
  ADD CONSTRAINT promotions_value_shape CHECK (
       (discount_type = 'PERCENT' AND value_bps BETWEEN 1 AND 10000 AND value_paise IS NULL)
    OR (discount_type = 'FIXED' AND value_paise > 0 AND value_bps IS NULL)),
  ADD CONSTRAINT promotions_maker_checker CHECK (approved_by IS NULL OR approved_by <> created_by);

ALTER TABLE promotion_scopes
  ADD CONSTRAINT promotion_scopes_one_target CHECK (num_nonnulls(template_id, category_id) = 1);

ALTER TABLE promotion_usage
  ADD CONSTRAINT promotion_usage_nonneg CHECK (reserved_count >= 0 AND consumed_count >= 0);

ALTER TABLE coupons
  ADD CONSTRAINT coupons_code_format CHECK (code::text ~ '^[A-Z0-9-]{4,20}$');  -- BR-13 (stored upper-case)

ALTER TABLE payments
  ADD CONSTRAINT payments_one_target CHECK (num_nonnulls(order_id, gift_id) = 1),
  ADD CONSTRAINT payments_amount_positive CHECK (amount_paise > 0);

ALTER TABLE refunds
  ADD CONSTRAINT refunds_amount_positive CHECK (amount_paise > 0);

ALTER TABLE venues
  ADD CONSTRAINT venues_maps_url_https CHECK (maps_url IS NULL OR maps_url ~ '^https://');  -- S-3

ALTER TABLE guests
  ADD CONSTRAINT guests_plus_ones_range CHECK (plus_ones_allowed BETWEEN 0 AND 20),
  ADD CONSTRAINT guests_phone_e164 CHECK (phone_e164 IS NULL OR phone_e164 ~ '^\+[1-9][0-9]{6,14}$');

ALTER TABLE rsvps
  ADD CONSTRAINT rsvps_attendees_nonneg CHECK (attendees >= 0);

ALTER TABLE blessings
  ADD CONSTRAINT blessings_message_len CHECK (char_length(message) BETWEEN 1 AND 1000);

-- Refunds may never exceed the captured amount.
CREATE OR REPLACE FUNCTION assert_refund_within_capture() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_captured bigint;
  v_refunded bigint;
BEGIN
  SELECT amount_paise INTO v_captured FROM payments WHERE id = NEW.payment_id FOR UPDATE;
  SELECT coalesce(sum(amount_paise), 0) INTO v_refunded
    FROM refunds
    WHERE payment_id = NEW.payment_id
      AND status IN ('APPROVED', 'PROCESSING', 'PROCESSED')
      AND id <> NEW.id;
  IF NEW.status IN ('APPROVED', 'PROCESSING', 'PROCESSED')
     AND v_refunded + NEW.amount_paise > v_captured THEN
    RAISE EXCEPTION 'refund exceeds captured amount for payment %', NEW.payment_id;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER refunds_within_capture
  BEFORE INSERT OR UPDATE OF status, amount_paise ON refunds
  FOR EACH ROW EXECUTE FUNCTION assert_refund_within_capture();

-- -----------------------------------------------------------------------------
-- 5. Partial / special unique indexes
-- -----------------------------------------------------------------------------
-- Guest phone unique per event while the guest exists (C-9 dedupe).
CREATE UNIQUE INDEX guests_event_phone_unique
  ON guests (event_id, phone_e164)
  WHERE phone_e164 IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX guests_display_name_trgm ON guests USING gin (display_name gin_trgm_ops);

-- Exactly one ACTIVE personal link per guest (ADR-002, BR-77).
CREATE UNIQUE INDEX guest_links_one_active_per_guest
  ON guest_links (guest_id)
  WHERE status = 'ACTIVE' AND kind = 'GUEST';

-- One ACTIVE check-in pass per guest (S-8).
CREATE UNIQUE INDEX check_in_passes_one_active
  ON check_in_passes (guest_id)
  WHERE status = 'ACTIVE';

-- One live check-in per guest per ceremony (NULL ceremony = whole event).
CREATE UNIQUE INDEX check_ins_one_live
  ON check_ins (guest_id, ceremony_id) NULLS NOT DISTINCT
  WHERE undone_at IS NULL;

-- One current RSVP per guest per ceremony (BR-82).
CREATE UNIQUE INDEX rsvps_one_current
  ON rsvps (guest_id, ceremony_id) NULLS NOT DISTINCT
  WHERE is_current;

-- One active grant per staff role.
CREATE UNIQUE INDEX staff_role_grants_active
  ON staff_role_grants (user_id, role)
  WHERE revoked_at IS NULL;

-- Suppression lookups.
CREATE UNIQUE INDEX suppression_identity
  ON suppression_entries (contact_hash, channel, scope_event_id) NULLS NOT DISTINCT;

-- Outbox relay scan.
CREATE INDEX outbox_unpublished ON outbox_events (id) WHERE published_at IS NULL;

-- R3 payouts (same file, applied with those tables):
-- CREATE UNIQUE INDEX payout_requests_one_open ON payout_requests (payee_id)
--   WHERE status IN ('REQUESTED', 'APPROVED', 'PROCESSING');                         -- BR-35
-- CREATE UNIQUE INDEX payout_items_commission_once ON payout_items (commission_id)
--   WHERE active AND commission_id IS NOT NULL;
-- CREATE UNIQUE INDEX payout_items_royalty_once ON payout_items (royalty_id)
--   WHERE active AND royalty_id IS NOT NULL;
-- ALTER TABLE payout_items ADD CONSTRAINT payout_items_one_source
--   CHECK (num_nonnulls(commission_id, royalty_id) = 1);
-- ALTER TABLE payout_requests ADD CONSTRAINT payout_requests_maker_checker
--   CHECK (reviewed_by IS NULL OR second_approver_id IS NULL OR reviewed_by <> second_approver_id);

-- -----------------------------------------------------------------------------
-- 6. Row-Level Security (defence in depth, ADR-005)
-- -----------------------------------------------------------------------------
-- Primary authorization stays in the policy layer. RLS ensures that a missing
-- tenant filter in application code returns zero rows instead of another tenant's data.
CREATE OR REPLACE FUNCTION app_tenant() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.tenant_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app_staff_cross_tenant() RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT coalesce(current_setting('app.staff_cross_tenant', true), 'off') = 'on'
$$;

-- Apply to every tenant-scoped table that holds guest, media or financial data
-- (R1 list; R2/R3 tables are added with their migrations).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'workspaces', 'memberships', 'events', 'event_slug_history', 'venues', 'ceremonies',
    'invitations', 'invitation_drafts', 'invitation_versions',
    'guest_groups', 'guests', 'guest_ceremony_access', 'guest_links', 'guest_link_stats',
    'link_events', 'check_in_passes', 'check_ins', 'rsvps', 'blessings',
    'share_batches', 'share_messages', 'consent_records', 'host_import_attestations',
    'import_batches', 'orders', 'order_items', 'invoices', 'entitlements', 'payments', 'refunds',
    'promotions', 'promotion_scopes', 'promotion_usage', 'coupons', 'redemptions'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY tenant_isolation ON %I
        USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
        WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant())
    $p$, t);
  END LOOP;
END $$;
-- Tables without tenant_id (import_rows, ledger_*, webhook_events, idempotency_keys,
-- outbox_events, audit_log, analytics_events) are protected by role grants instead.
-- import_rows inherits via its batch: policy USING (EXISTS (SELECT 1 FROM import_batches b
--   WHERE b.id = batch_id AND (b.tenant_id = app_tenant() OR app_staff_cross_tenant()))).

-- Token formats: 22-char base62 (new) and 24-char base64url (migrated Katha). The API
-- validates the format, then passes SHA-256(token string); both formats share this lookup.
-- Guest-link resolution happens before the tenant is known (the token is the only
-- input). A narrow SECURITY DEFINER function returns only what the resolver needs;
-- the API then sets app.tenant_id for all follow-up queries.
CREATE OR REPLACE FUNCTION resolve_guest_link(p_token_hash bytea)
RETURNS TABLE (link_id uuid, tenant_id uuid, event_id uuid, guest_id uuid,
               status text, expires_at timestamptz, pinned_invitation_version_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, tenant_id, event_id, guest_id, status::text, expires_at, pinned_invitation_version_id
  FROM guest_links
  WHERE token_hash = p_token_hash
$$;
REVOKE ALL ON FUNCTION resolve_guest_link(bytea) FROM PUBLIC;
-- GRANT EXECUTE ON FUNCTION resolve_guest_link(bytea) TO app_api;

-- -----------------------------------------------------------------------------
-- 7. Monthly partitioning (high-volume append tables)
-- -----------------------------------------------------------------------------
-- Prisma generates CREATE TABLE for these models. The migration is edited to
-- create them PARTITIONED instead. The PK includes the partition key.
-- analytics_events lives in the SEPARATE analytics instance (ADR-012 Amendment 1);
-- link_events and audit_log are partitioned the same way in the OLTP instance.
-- Example for analytics_events:
--
-- CREATE TABLE analytics_events (
--   id uuid NOT NULL, occurred_at timestamptz NOT NULL, received_at timestamptz NOT NULL DEFAULT now(),
--   name text NOT NULL, schema_version int NOT NULL, source "AnalyticsSource" NOT NULL,
--   anon_id text, user_id uuid, tenant_id uuid, session_id text, props jsonb NOT NULL,
--   consent_category text NOT NULL, geo_country char(2), geo_region text, geo_city text,
--   device_class text, ua_family text,
--   PRIMARY KEY (occurred_at, id)
-- ) PARTITION BY RANGE (occurred_at);

CREATE OR REPLACE FUNCTION ensure_month_partition(p_table text, p_month date)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_from date := date_trunc('month', p_month)::date;
  v_to   date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_name text := format('%s_%s', p_table, to_char(v_from, 'YYYY_MM'));
BEGIN
  EXECUTE format(
    'CREATE TABLE IF NOT EXISTS %I PARTITION OF %I FOR VALUES FROM (%L) TO (%L)',
    v_name, p_table, v_from, v_to);
END $$;

-- The worker job `partitions.maintain` runs daily. It creates partitions 3 months
-- ahead and detaches/drops partitions past retention (analytics 13 months,
-- link_events per RC-GUEST, audit_log per class: LOG partitions after 1 year;
-- AUDIT_FIN rows are kept in a separate yearly-partitioned table, see OPERATIONS.md).
-- pg_partman is an acceptable replacement if the managed Postgres provider supports it.

CREATE INDEX analytics_events_name_time ON analytics_events (name, occurred_at);
CREATE INDEX analytics_events_brin_time ON analytics_events USING brin (occurred_at);
CREATE INDEX link_events_link_time ON link_events (link_id, occurred_at);
CREATE INDEX audit_log_resource ON audit_log (resource_type, resource_id, occurred_at);

CREATE TRIGGER audit_log_append_only
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
-- Partition DETACH/DROP by the maintenance job is the only way old audit rows leave.

-- -----------------------------------------------------------------------------
-- 8. Gap-free invoice numbering per financial year (GST)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS invoice_number_counters (
  financial_year text PRIMARY KEY,  -- short form, e.g. '2627' for FY 2026-27
  next_value bigint NOT NULL
);

CREATE OR REPLACE FUNCTION next_invoice_number(p_fy text, p_prefix text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE v bigint;
BEGIN
  INSERT INTO invoice_number_counters (financial_year, next_value)
  VALUES (p_fy, 1)
  ON CONFLICT (financial_year) DO NOTHING;

  UPDATE invoice_number_counters
     SET next_value = next_value + 1
   WHERE financial_year = p_fy
  RETURNING next_value - 1 INTO v;  -- row lock serialises callers; same tx as the invoice insert

  -- e.g. 'KT/2627/000123' (14 chars). GST invoice numbers are at most 16 characters
  -- and unique per FY; the CA confirms the prefix and format.
  RETURN format('%s/%s/%s', p_prefix, p_fy, lpad(v::text, 6, '0'));
END $$;
