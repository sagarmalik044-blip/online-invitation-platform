-- =============================================================================
-- DRAFT. DO NOT APPLY. Owner: Agent 06. Companion to ../schema.draft.prisma.
-- Database-level guarantees that Prisma cannot express. In Phase 5 these go into
-- hand-edited migrations (`prisma migrate dev --create-only`, then append this SQL),
-- each with a tested down/restore path.
-- Column names are the final snake_case names.
-- T-029 (2026-11-10): royalty, media-owner share and royalty TDS removed (OD-07); no gift
-- fee and no gift journal (OD-04); guards for the launch tables added; the link lifetime
-- is computed live (section 9). Portable to managed Postgres: nothing here needs a
-- superuser or session_replication_role.
-- T-036 (2026-11-11): guards for the 37 tables drafted after the freeze (media, trust and
-- safety, influencer program and payouts, privacy, ledger reporting, platform): append-only
-- triggers (section 2), TDS and commission-agreement exclusions (3), CHECKs (4), the R1
-- payout indexes and constraints now enabled (5), RLS on the new tenant tables (6),
-- media_access_log and referral_clicks partitions (7), credit-note numbering (8).
-- T-037 (2026-11-13): media_comments guards removed (L-29, likes only); push_subscriptions
-- guards and RLS added (L-30, host web push).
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
-- owner_type is PLATFORM or INFLUENCER only: no royalty owner (OD-07), no host account (OD-04).
CREATE UNIQUE INDEX ledger_accounts_identity
  ON ledger_accounts (code, owner_type, owner_id, currency) NULLS NOT DISTINCT;

-- No gift journal at launch (OD-04): shagun never touches platform money and carries no fee.
-- The JournalType enum has no gift type; this guard also blocks a gift source by name.
-- Dropped only by a counsel-approved G2 migration.
ALTER TABLE ledger_journals
  ADD CONSTRAINT ledger_journals_no_gift_source
    CHECK (source_type NOT IN ('gift', 'gifts', 'shagun', 'shagun_ledger', 'host_upi_payee'));

-- Payout journals: gross = TDS + transfer fee recovered from the payee + net (L-13).
-- Enforced on payouts (R1 payouts section, below) and by the J-PAYOUT posting in the ledger service.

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

-- Erasure is the only path allowed to change immutable rows that hold personal data.
-- erase_personal_rows(...) is SECURITY DEFINER and owned by the NOLOGIN role db_erasure,
-- so current_user = 'db_erasure' only inside that function. This replaces the earlier
-- session_replication_role approach, which needs superuser and fails on managed Postgres.
-- CREATE ROLE db_erasure NOLOGIN;
CREATE OR REPLACE FUNCTION forbid_update_delete_except_erasure() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF current_user = 'db_erasure' THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  RAISE EXCEPTION 'table % is immutable (% blocked)', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END $$;

-- Fully immutable tables (new version = new row).
CREATE TRIGGER invitation_versions_immutable
  BEFORE UPDATE OR DELETE ON invitation_versions
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete_except_erasure();

CREATE TRIGGER product_prices_immutable
  BEFORE UPDATE OR DELETE ON product_prices
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER consent_records_append_only
  BEFORE UPDATE OR DELETE ON consent_records
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete_except_erasure();

-- T-029 append-only / immutable tables. A correction is a new row (REVERSE credit, new
-- rule version, new note). Retention removes old rows by DETACH or by db_erasure only.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'host_reward_credits', 'risk_signals', 'risk_case_notes', 'verification_evidence',
    'platform_setting_versions', 'payout_fee_rules',
    -- T-036 tables (2026-11-11)
    'media_moderation_actions', 'media_access_log', 'takedown_actions', 'attributions',
    'commission_agreements', 'commission_adjustments', 'tax_rules_tds', 'credit_notes'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I
         FOR EACH ROW EXECUTE FUNCTION forbid_update_delete_except_erasure()',
      t || '_append_only', t);
  END LOOP;
END $$;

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
-- erased by the retention job via the SECURITY DEFINER function
-- `erase_personal_rows(...)` owned by db_erasure (see above). That is the only path
-- allowed past these triggers, and every run is recorded in retention_runs.
-- The ledger keeps forbid_update_delete(): not even erasure may change it.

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

-- T-029 versioned rule tables (drafted in schema.draft.prisma).
-- scope_key ('UPI:CASHFREE', 'UPI:*', '*:*') stands in for the nullable method/provider pair,
-- because an enum-to-text cast is not immutable and cannot appear in an index expression.
ALTER TABLE payout_fee_rules
  ADD CONSTRAINT payout_fee_rules_fee_nonneg CHECK (fee_paise >= 0),
  ADD CONSTRAINT payout_fee_rules_scope_key CHECK (
    scope_key = coalesce(method::text, '*') || ':' || coalesce(provider::text, '*')),
  ADD CONSTRAINT payout_fee_rules_maker_checker CHECK (approved_by IS NULL OR approved_by <> created_by),
  ADD CONSTRAINT payout_fee_rules_no_overlap EXCLUDE USING gist (
    scope_key WITH =,
    tstzrange(valid_from, coalesce(valid_to, 'infinity'::timestamptz), '[)') WITH &&
  );

ALTER TABLE soft_limit_rules
  ADD CONSTRAINT soft_limit_rules_key_format CHECK (key ~ '^[a-z][a-z0-9_.]{2,60}$'),
  ADD CONSTRAINT soft_limit_rules_block_only_bots
    CHECK (action <> 'RATE_LIMIT' OR rule_class = 'BOT_SPEED'),          -- L-17: genuine hosts never blocked
  ADD CONSTRAINT soft_limit_rules_positive CHECK (window_seconds > 0 AND threshold > 0),
  ADD CONSTRAINT soft_limit_rules_maker_checker CHECK (approved_by IS NULL OR approved_by <> created_by),
  ADD CONSTRAINT soft_limit_rules_no_overlap EXCLUDE USING gist (
    key WITH =,
    tstzrange(valid_from, coalesce(valid_to, 'infinity'::timestamptz), '[)') WITH &&
  ) WHERE (status = 'ACTIVE');

ALTER TABLE routing_rules
  ADD CONSTRAINT routing_rules_weight CHECK (weight_bps BETWEEN 0 AND 10000),
  ADD CONSTRAINT routing_rules_maker_checker CHECK (approved_by IS NULL OR approved_by <> created_by),
  ADD CONSTRAINT routing_rules_no_overlap EXCLUDE USING gist (
    purpose WITH =, method WITH =, priority WITH =,
    tstzrange(valid_from, coalesce(valid_to, 'infinity'::timestamptz), '[)') WITH &&
  ) WHERE (status = 'ACTIVE');

-- T-036: TDS rule versions never overlap per code. Influencer commission TDS only; no
-- royalty TDS (OD-07).
ALTER TABLE tax_rules_tds
  ADD CONSTRAINT tax_rules_tds_no_overlap EXCLUDE USING gist (
    code WITH =,
    tstzrange(valid_from, coalesce(valid_to, 'infinity'::timestamptz), '[)') WITH &&
  );

-- T-036: one ACTIVE commission agreement per scope key at a time. NULL target columns are
-- part of the key (coalesced to the nil uuid), so the platform default, each influencer
-- default and each template or campaign rate form their own series.
ALTER TABLE commission_agreements
  ADD CONSTRAINT commission_agreements_no_overlap EXCLUDE USING gist (
    scope::text WITH =,
    coalesce(influencer_id, '00000000-0000-0000-0000-000000000000'::uuid) WITH =,
    coalesce(template_id,   '00000000-0000-0000-0000-000000000000'::uuid) WITH =,
    coalesce(campaign_id,   '00000000-0000-0000-0000-000000000000'::uuid) WITH =,
    tstzrange(valid_from, coalesce(valid_to, 'infinity'::timestamptz), '[)') WITH &&
  ) WHERE (status = 'ACTIVE');
-- Removed by T-029: gift_fee_rules (no gift fee at launch, OD-04) and revenue_share_rules
-- (no media-owner share, OD-07).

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

-- payments.order_id is NOT NULL: no gift payments through the gateway at launch (OD-04).
ALTER TABLE payments
  ADD CONSTRAINT payments_amount_positive CHECK (amount_paise > 0);

ALTER TABLE refunds
  ADD CONSTRAINT refunds_amount_positive CHECK (amount_paise > 0);

ALTER TABLE venues
  ADD CONSTRAINT venues_maps_url_https CHECK (maps_url IS NULL OR maps_url ~ '^https://');

ALTER TABLE guests
  ADD CONSTRAINT guests_phone_e164 CHECK (phone_e164 IS NULL OR phone_e164 ~ '^\+[1-9][0-9]{6,14}$');

-- (rsvps_attendees_nonneg removed: party size was withdrawn, K-08, and rsvps has no attendees column.)

ALTER TABLE blessings
  ADD CONSTRAINT blessings_message_len CHECK (char_length(message) BETWEEN 1 AND 1000);

-- ---- T-029 launch tables ----------------------------------------------------
-- co-hosts (L-20): a CO_HOST is scoped to one event; permissions come from an allow-list
-- that never includes billing, payouts, the UPI payee or ownership transfer.
ALTER TABLE memberships
  ADD CONSTRAINT memberships_cohost_scoped CHECK (role <> 'CO_HOST' OR event_id IS NOT NULL),
  ADD CONSTRAINT memberships_permissions_allowed CHECK (permissions <@ ARRAY[
    'guests.view', 'guests.edit', 'content.edit', 'links.share',
    'rsvp.view', 'shagun.view', 'gallery.moderate']::text[]);

ALTER TABLE membership_invites
  ADD CONSTRAINT membership_invites_cohost_only CHECK (role = 'CO_HOST'),
  ADD CONSTRAINT membership_invites_permissions_allowed CHECK (permissions <@ ARRAY[
    'guests.view', 'guests.edit', 'content.edit', 'links.share',
    'rsvp.view', 'shagun.view', 'gallery.moderate']::text[]),
  ADD CONSTRAINT membership_invites_accepted_shape CHECK (
    (status = 'ACCEPTED') = (accepted_at IS NOT NULL AND accepted_by_user_id IS NOT NULL)),
  ADD CONSTRAINT membership_invites_expiry CHECK (expires_at > created_at);

-- gifts: a record only. No fee, net, payment or transfer columns exist (OD-04).
ALTER TABLE shagun_ledger
  ADD CONSTRAINT shagun_ledger_amount_positive CHECK (declared_amount_paise > 0),
  ADD CONSTRAINT shagun_ledger_currency CHECK (currency = 'INR'),
  ADD CONSTRAINT shagun_ledger_confirmed_shape CHECK (
    (host_confirmation = 'UNCONFIRMED') = (host_confirmed_at IS NULL));

ALTER TABLE host_upi_payees
  ADD CONSTRAINT host_upi_payees_cooling CHECK (cooling_until >= changed_at AND step_up_auth_at <= changed_at),
  ADD CONSTRAINT host_upi_payees_active_verified CHECK (
    status <> 'ACTIVE' OR (verified_payee_name IS NOT NULL AND name_verified_at IS NOT NULL)),
  ADD CONSTRAINT host_upi_payees_no_g2 CHECK (provider_linked_account_id IS NULL);  -- G2 not approved

-- growth: closed-loop credit, internal CTAs only, real promotions behind offers.
ALTER TABLE host_reward_credits
  ADD CONSTRAINT host_reward_credits_amount_positive CHECK (amount_paise > 0),
  ADD CONSTRAINT host_reward_credits_shape CHECK (
       (kind = 'GRANT'   AND source_order_id IS NOT NULL AND redeemed_order_id IS NULL)
    OR (kind = 'REDEEM'  AND redeemed_order_id IS NOT NULL AND source_order_id IS NULL)
    OR (kind = 'EXPIRE'  AND source_order_id IS NULL AND redeemed_order_id IS NULL)
    OR (kind = 'REVERSE' AND reverses_credit_id IS NOT NULL));

ALTER TABLE growth_hooks
  ADD CONSTRAINT growth_hooks_placement_format CHECK (placement ~ '^[a-z][a-z0-9_]{2,40}$'),
  ADD CONSTRAINT growth_hooks_reward_shape CHECK (
    host_reward_paise IS NULL OR (host_reward_paise > 0 AND offer_promotion_id IS NOT NULL)),
  ADD CONSTRAINT growth_hooks_maker_checker CHECK (approved_by IS NULL OR approved_by <> created_by);

ALTER TABLE growth_hook_variants
  ADD CONSTRAINT growth_hook_variants_internal_cta CHECK (cta_path IS NULL OR cta_path ~ '^/[^/]'),
  ADD CONSTRAINT growth_hook_variants_weight CHECK (weight_bps BETWEEN 0 AND 10000);

ALTER TABLE growth_experiments
  ADD CONSTRAINT growth_experiments_one_target CHECK (num_nonnulls(hook_id, promo_page_id) = 1);

ALTER TABLE promo_page_blocks
  ADD CONSTRAINT promo_page_blocks_offer_is_real CHECK (kind <> 'OFFER' OR promotion_id IS NOT NULL);

-- risk: the system never stops an event; only a named human admin can (L-18, ADR-019).
ALTER TABLE risk_cases
  ADD CONSTRAINT risk_cases_human_action CHECK (
    action = 'NONE' OR (action_by IS NOT NULL AND action_at IS NOT NULL AND event_id IS NOT NULL));

ALTER TABLE risk_scores
  ADD CONSTRAINT risk_scores_range CHECK (score BETWEEN 0 AND 1000);

-- notifications: a thank-you message needs consent for that message type (L-4).
ALTER TABLE thank_you_dispatches
  ADD CONSTRAINT thank_you_dispatches_consent CHECK (channel = 'ON_PAGE' OR consent_record_id IS NOT NULL);

-- influencers
ALTER TABLE influencer_verifications
  ADD CONSTRAINT influencer_verifications_decided CHECK (
    status NOT IN ('APPROVED', 'REJECTED') OR (decided_by IS NOT NULL AND decided_at IS NOT NULL)),
  ADD CONSTRAINT influencer_verifications_pan_masked CHECK (pan_masked !~ '^[A-Z]{5}[0-9]{4}[A-Z]$');  -- never a full PAN

ALTER TABLE influencer_social_profiles
  ADD CONSTRAINT influencer_social_profiles_https CHECK (url IS NULL OR url ~ '^https://');

ALTER TABLE collab_submissions
  ADD CONSTRAINT collab_submissions_https CHECK (post_url ~ '^https://'),
  ADD CONSTRAINT collab_submissions_reward_nonneg CHECK (reward_paise >= 0);

-- payments: maker-checker, kill-switch review within 24 h, PayU only with a signed 0% quote (OD-23).
ALTER TABLE provider_configs
  ADD CONSTRAINT provider_configs_maker_checker CHECK (approved_by IS NULL OR approved_by <> changed_by),
  ADD CONSTRAINT provider_configs_kill_switch CHECK (
    state <> 'KILLED' OR (kill_switch_by IS NOT NULL AND kill_switch_at IS NOT NULL
      AND kill_switch_review_due_at = kill_switch_at + interval '24 hours')),
  ADD CONSTRAINT provider_configs_payu_quote CHECK (
    provider <> 'PAYU' OR state NOT IN ('ACTIVE', 'WARM_STANDBY') OR zero_fee_quote_ref IS NOT NULL);

-- media: music volume and template defaults.
ALTER TABLE event_music
  ADD CONSTRAINT event_music_shape CHECK (
    (source = 'NONE') = (music_track_id IS NULL) AND volume_bps BETWEEN 0 AND 10000);

ALTER TABLE name_transliterations
  ADD CONSTRAINT name_transliterations_one_subject CHECK (num_nonnulls(guest_id, field_key) = 1);

-- ---- T-036 tables (2026-11-11) ----------------------------------------------
-- media (WP-11): one uploader reference, matching uploader_kind; sizes positive.
ALTER TABLE media_items
  ADD CONSTRAINT media_items_uploader_shape CHECK (
       (uploader_kind = 'GUEST' AND uploader_guest_id IS NOT NULL AND uploader_user_id IS NULL)
    OR (uploader_kind IN ('HOST', 'CO_HOST') AND uploader_user_id IS NOT NULL AND uploader_guest_id IS NULL)),
  ADD CONSTRAINT media_items_bytes_positive CHECK (bytes > 0),
  ADD CONSTRAINT media_items_video_flagged CHECK (kind = 'IMAGE' OR duration_ms IS NOT NULL);  -- VIDEO stays behind a flag (OD-13)

ALTER TABLE media_derivatives
  ADD CONSTRAINT media_derivatives_bytes_positive CHECK (bytes > 0);

ALTER TABLE media_likes
  ADD CONSTRAINT media_likes_one_liker CHECK (num_nonnulls(liker_guest_id, liker_user_id) = 1);

-- (media_comments CHECKs removed by T-037: photo comments are not built, L-29.)

ALTER TABLE media_download_purchases
  ADD CONSTRAINT media_download_purchases_counts CHECK (
    item_count >= 0 AND download_count >= 0 AND (download_limit IS NULL OR download_limit > 0)),
  ADD CONSTRAINT media_download_purchases_ready_shape CHECK (
    status <> 'READY' OR (export_storage_key IS NOT NULL AND expires_at IS NOT NULL));

-- trust and safety: SLA clock after creation; legal orders carry a reference.
ALTER TABLE content_reports
  ADD CONSTRAINT content_reports_sla_after_create CHECK (sla_due_at > created_at),
  ADD CONSTRAINT content_reports_resolved_shape CHECK (
    status NOT IN ('ACTIONED', 'REJECTED') OR (resolved_by IS NOT NULL AND resolved_at IS NOT NULL));

ALTER TABLE takedown_actions
  ADD CONSTRAINT takedown_actions_order_ref CHECK (
    basis NOT IN ('GOVT_ORDER', 'COURT_ORDER') OR order_ref IS NOT NULL),
  ADD CONSTRAINT takedown_actions_report_basis CHECK (basis <> 'REPORT' OR report_id IS NOT NULL);

ALTER TABLE takedown_preservations
  ADD CONSTRAINT takedown_preservations_window CHECK (preserved_until > created_at);

-- influencers (WP-12): internal link targets; one of rate / flat; scope matches its target;
-- maker-checker on rates; non-negative money.
ALTER TABLE referral_links
  ADD CONSTRAINT referral_links_internal_path CHECK (destination_path ~ '^/([^/]|$)'),
  ADD CONSTRAINT referral_links_code_format CHECK (code::text ~ '^[A-Z0-9-]{4,20}$');  -- same rule as coupons (BR-13)

ALTER TABLE attributions
  ADD CONSTRAINT attributions_window_positive CHECK (window_days > 0),
  ADD CONSTRAINT attributions_touch_shape CHECK (touch_type <> 'CLICK' OR referral_link_id IS NOT NULL);

ALTER TABLE commission_agreements
  ADD CONSTRAINT commission_agreements_rate_or_flat CHECK (num_nonnulls(rate_bps, flat_paise) = 1),
  ADD CONSTRAINT commission_agreements_rate_range CHECK (rate_bps IS NULL OR rate_bps BETWEEN 0 AND 10000),
  ADD CONSTRAINT commission_agreements_flat_nonneg CHECK (flat_paise IS NULL OR flat_paise >= 0),
  ADD CONSTRAINT commission_agreements_hold_nonneg CHECK (hold_days >= 0),
  ADD CONSTRAINT commission_agreements_scope_shape CHECK (
       (scope = 'PLATFORM_DEFAULT'   AND influencer_id IS NULL     AND template_id IS NULL     AND campaign_id IS NULL)
    OR (scope = 'INFLUENCER_DEFAULT' AND influencer_id IS NOT NULL AND template_id IS NULL     AND campaign_id IS NULL)
    OR (scope = 'TEMPLATE'           AND template_id IS NOT NULL   AND campaign_id IS NULL)
    OR (scope = 'CAMPAIGN'           AND campaign_id IS NOT NULL   AND template_id IS NULL)),
  ADD CONSTRAINT commission_agreements_maker_checker CHECK (approved_by IS NULL OR approved_by <> created_by),
  ADD CONSTRAINT commission_agreements_active_approved CHECK (status <> 'ACTIVE' OR approved_by IS NOT NULL);

ALTER TABLE commissions
  ADD CONSTRAINT commissions_amounts_nonneg CHECK (base_paise >= 0 AND amount_paise >= 0);

ALTER TABLE tax_rules_tds
  ADD CONSTRAINT tax_rules_tds_rates CHECK (
    rate_bps BETWEEN 0 AND 10000 AND rate_no_pan_bps BETWEEN rate_bps AND 10000 AND threshold_paise >= 0);

ALTER TABLE payee_tds_ledger
  ADD CONSTRAINT payee_tds_ledger_nonneg CHECK (cumulative_paise >= 0 AND tds_deducted_paise >= 0);

ALTER TABLE payout_requests
  ADD CONSTRAINT payout_requests_amount_positive CHECK (amount_paise > 0),
  ADD CONSTRAINT payout_requests_reviewer_not_requester CHECK (reviewed_by IS NULL OR reviewed_by <> requested_by),
  ADD CONSTRAINT payout_requests_approved_shape CHECK (
    status NOT IN ('APPROVED', 'REJECTED') OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL));

ALTER TABLE payouts
  ADD CONSTRAINT payouts_nonneg CHECK (gross_paise >= 0 AND tds_paise >= 0 AND transfer_fee_paise >= 0),
  ADD CONSTRAINT payouts_paid_shape CHECK (status <> 'PAID' OR (provider_payout_id IS NOT NULL AND processed_at IS NOT NULL)),
  ADD CONSTRAINT payouts_proof_before_paid CHECK (status NOT IN ('PROCESSING', 'PAID') OR checks_passed_at IS NOT NULL);  -- OD-09a

ALTER TABLE payout_items
  ADD CONSTRAINT payout_items_amount_positive CHECK (amount_paise > 0);

-- notifications (T-037, L-30): web-push subscriptions. endpoint_hash is UNIQUE in the Prisma
-- draft; the endpoint URL and browser keys are stored only as ciphertext.
ALTER TABLE push_subscriptions
  ADD CONSTRAINT push_subscriptions_failures_nonneg CHECK (failure_count >= 0),
  ADD CONSTRAINT push_subscriptions_hash_len CHECK (octet_length(endpoint_hash) = 32);  -- SHA-256

-- privacy: DPDP clocks derive from receipt (ADR-009 Amendment 1).
ALTER TABLE rights_requests
  ADD CONSTRAINT rights_requests_clocks CHECK (
    target_at = received_at + interval '30 days' AND due_at = received_at + interval '90 days');

-- ledger reporting and GST documents.
ALTER TABLE credit_notes
  ADD CONSTRAINT credit_notes_nonneg CHECK (
    taxable_paise >= 0 AND cgst_paise >= 0 AND sgst_paise >= 0 AND igst_paise >= 0);

ALTER TABLE account_daily_balances
  ADD CONSTRAINT account_daily_balances_nonneg CHECK (debit_paise >= 0 AND credit_paise >= 0);

ALTER TABLE reconciliation_runs
  ADD CONSTRAINT reconciliation_runs_counts CHECK (matched_count >= 0 AND mismatch_count >= 0);

-- platform.
ALTER TABLE ai_usage
  ADD CONSTRAINT ai_usage_nonneg CHECK (input_tokens >= 0 AND output_tokens >= 0 AND cost_minor >= 0);

ALTER TABLE redirects
  ADD CONSTRAINT redirects_not_self CHECK (from_path <> to_path),
  ADD CONSTRAINT redirects_status_code CHECK (status_code IN (301, 302, 308)),
  ADD CONSTRAINT redirects_paths CHECK (from_path ~ '^/' AND (to_path ~ '^/' OR to_path ~ '^https://'));

ALTER TABLE search_console_snapshots
  ADD CONSTRAINT search_console_snapshots_nonneg CHECK (
    clicks >= 0 AND impressions >= 0 AND ctr_bps BETWEEN 0 AND 10000 AND position_x100 >= 0);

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
-- Guest phone unique per event while the guest exists (dedupe).
CREATE UNIQUE INDEX guests_event_phone_unique
  ON guests (event_id, phone_e164)
  WHERE phone_e164 IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX guests_display_name_trgm ON guests USING gin (display_name gin_trgm_ops);

-- Exactly one ACTIVE personal link per guest (ADR-002, BR-77).
CREATE UNIQUE INDEX guest_links_one_active_per_guest
  ON guest_links (guest_id)
  WHERE status = 'ACTIVE' AND kind = 'GUEST';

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

-- ---- T-029 launch tables ----------------------------------------------------
-- co-hosts: one live membership per user per workspace scope (event or whole workspace);
-- one pending invite per email per event.
CREATE UNIQUE INDEX memberships_one_live
  ON memberships (workspace_id, user_id, event_id) NULLS NOT DISTINCT WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX membership_invites_one_pending
  ON membership_invites (event_id, invitee_email) WHERE status = 'PENDING';

-- gifts: one ACTIVE and at most one COOLING UPI payee per workspace. During cooling the
-- previous ACTIVE payee stays shown to guests (a hijacked account cannot redirect shagun).
CREATE UNIQUE INDEX host_upi_payees_one_active  ON host_upi_payees (workspace_id) WHERE status = 'ACTIVE';
CREATE UNIQUE INDEX host_upi_payees_one_cooling ON host_upi_payees (workspace_id) WHERE status = 'COOLING';

-- growth
CREATE UNIQUE INDEX host_reward_credits_one_grant_per_order
  ON host_reward_credits (source_order_id) WHERE kind = 'GRANT';
CREATE UNIQUE INDEX growth_experiments_one_running_hook
  ON growth_experiments (hook_id) WHERE status = 'RUNNING' AND hook_id IS NOT NULL;
CREATE UNIQUE INDEX growth_experiments_one_running_page
  ON growth_experiments (promo_page_id) WHERE status = 'RUNNING' AND promo_page_id IS NOT NULL;
CREATE UNIQUE INDEX promo_pages_one_default
  ON promo_pages (kind) WHERE is_default AND status = 'ACTIVE';

-- risk: one open case per subject.
CREATE UNIQUE INDEX risk_cases_one_open
  ON risk_cases (subject_type, subject_id) WHERE status IN ('OPEN', 'INVESTIGATING');

-- influencers: one open verification per influencer; an approved PAN or payout destination
-- belongs to one influencer only (duplicate checks route the second one to MISMATCH first).
CREATE UNIQUE INDEX influencer_verifications_one_open
  ON influencer_verifications (influencer_id) WHERE status IN ('PENDING', 'MISMATCH');
CREATE UNIQUE INDEX influencer_verifications_pan_once
  ON influencer_verifications (pan_hash) WHERE status IN ('AUTO_APPROVED', 'APPROVED');
CREATE UNIQUE INDEX influencer_verifications_dest_once
  ON influencer_verifications (destination_hash) WHERE status IN ('AUTO_APPROVED', 'APPROVED');
CREATE INDEX influencer_verifications_pan_lookup ON influencer_verifications (pan_hash);
CREATE INDEX influencer_verifications_dest_lookup ON influencer_verifications (destination_hash);
-- (pan_once is per verification row; the service supersedes an influencer's older approved
-- row before approving a new attempt, so the index holds across attempts.)
CREATE UNIQUE INDEX influencer_social_profiles_handle
  ON influencer_social_profiles (platform, handle_normalised) WHERE deleted_at IS NULL;

-- localization
CREATE UNIQUE INDEX languages_one_default ON languages (is_default) WHERE is_default;
CREATE UNIQUE INDEX translation_entries_one_published
  ON translation_entries (namespace, key, language_code) WHERE status = 'PUBLISHED';
CREATE UNIQUE INDEX name_transliterations_identity
  ON name_transliterations (event_id, guest_id, field_key, target_script) NULLS NOT DISTINCT;

-- R1 payouts (influencer payouts are in R1, OD-09a). Enabled by T-036 (2026-11-11) together
-- with the payouts tables in schema.draft.prisma:
CREATE UNIQUE INDEX payout_requests_one_open ON payout_requests (payee_id)
  WHERE status IN ('REQUESTED', 'APPROVED', 'PROCESSING');                         -- BR-35
CREATE UNIQUE INDEX payout_items_commission_once ON payout_items (commission_id)
  WHERE active AND commission_id IS NOT NULL;
CREATE UNIQUE INDEX payout_items_collab_once ON payout_items (collab_submission_id)
  WHERE active AND collab_submission_id IS NOT NULL;
ALTER TABLE payout_items ADD CONSTRAINT payout_items_one_source
  CHECK (num_nonnulls(commission_id, collab_submission_id) = 1);   -- no royalty source (OD-07)
ALTER TABLE payouts ADD CONSTRAINT payouts_math
  CHECK (gross_paise = tds_paise + transfer_fee_paise + net_paise AND net_paise >= 0);  -- L-13
ALTER TABLE payout_requests ADD CONSTRAINT payout_requests_maker_checker
  CHECK (reviewed_by IS NULL OR second_approver_id IS NULL OR reviewed_by <> second_approver_id);
ALTER TABLE payees ADD CONSTRAINT payees_influencer_only CHECK (kind = 'INFLUENCER');  -- no media owner

-- T-036: media likes (one like per liker per photo), notification bursts, gallery dedupe.
CREATE UNIQUE INDEX media_likes_guest_once
  ON media_likes (media_item_id, liker_guest_id) WHERE liker_guest_id IS NOT NULL;
CREATE UNIQUE INDEX media_likes_user_once
  ON media_likes (media_item_id, liker_user_id) WHERE liker_user_id IS NOT NULL;
-- L-30 (found in the T-037 review): one "guests added photos" notice goes out on up to three
-- channels (IN_APP, EMAIL, WEB_PUSH), one row per channel, so the burst key is per user AND channel.
CREATE UNIQUE INDEX notifications_pending_dedupe
  ON notifications (user_id, channel, dedupe_key) WHERE dedupe_key IS NOT NULL AND status = 'PENDING';
-- media_items (event_id, sha256) is a plain unique in the Prisma draft (dedupe, FR-MED-08).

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
-- (R1 core, the T-029 launch tables and the T-036 tables).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'workspaces', 'memberships', 'events', 'event_slug_history', 'venues', 'ceremonies',
    'invitations', 'invitation_drafts', 'invitation_versions',
    'guest_groups', 'guests', 'guest_ceremony_access', 'guest_links', 'guest_link_stats',
    'link_events', 'rsvps', 'blessings',
    'share_batches', 'share_messages', 'consent_records', 'host_import_attestations',
    'import_batches', 'orders', 'order_items', 'invoices', 'entitlements', 'payments', 'payment_attempts', 'refunds',
    'promotions', 'promotion_scopes', 'promotion_usage', 'coupons', 'redemptions',
    -- T-029 tenant-scoped launch tables
    'membership_invites', 'shagun_ledger', 'host_upi_payees', 'host_reward_credits', 'moderation_scans',
    'name_transliterations', 'event_music', 'reminder_schedules', 'thank_you_dispatches',
    'influencer_social_profiles', 'influencer_verifications', 'verification_evidence',
    'collab_submissions',
    -- T-036 tenant-scoped tables (2026-11-11)
    'media_items', 'media_derivatives', 'media_moderation_actions', 'media_likes',
    'media_access_log', 'media_download_purchases', 'media_download_purchase_items',
    'content_reports', 'takedown_actions',
    'influencers', 'referral_links', 'attributions', 'commission_agreements', 'commissions',
    'commission_adjustments', 'payee_tds_ledger', 'payees', 'payout_requests', 'payouts', 'payout_items',
    'notifications', 'credit_notes', 'support_case_links',
    -- T-037 (2026-11-13): host web-push subscriptions (L-30); media_comments removed (L-29)
    'push_subscriptions'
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
-- C-9: two tables need a policy of their own. suppression_entries has a nullable tenant_id
-- (null = global suppression visible to every tenant); import_rows inherits its tenant from
-- its batch.
ALTER TABLE suppression_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppression_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_or_global ON suppression_entries
  USING (tenant_id IS NULL OR tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id IS NULL OR tenant_id = app_tenant() OR app_staff_cross_tenant());
ALTER TABLE import_rows ENABLE ROW LEVEL SECURITY;
ALTER TABLE import_rows FORCE ROW LEVEL SECURITY;
CREATE POLICY via_batch ON import_rows
  USING (EXISTS (SELECT 1 FROM import_batches b WHERE b.id = batch_id
                   AND (b.tenant_id = app_tenant() OR app_staff_cross_tenant())))
  WITH CHECK (EXISTS (SELECT 1 FROM import_batches b WHERE b.id = batch_id
                   AND (b.tenant_id = app_tenant() OR app_staff_cross_tenant())));
-- Tables without tenant_id (ledger_*, webhook_events, idempotency_keys, outbox_events,
-- audit_log, analytics_events) are protected by role grants instead.
-- T-036 staff-only or platform-wide tables, also by role grants: takedown_preservations
-- (isolated bucket, restricted role), rights_requests, retention_runs, account_daily_balances,
-- reconciliation_runs, reconciliation_items (finance roles); tax_rules_tds, seo_pages,
-- seo_page_versions, redirects, search_console_snapshots (catalogue, admin service writes);
-- ai_usage has a nullable tenant_id (platform-level calls) and is read by the quota service
-- only. referral_clicks lives in the analytics instance with analytics_events.
-- Staff-only T-029 tables are protected by role grants (app_staff role, staff realm only;
-- never app_report, never the host API):
--   risk_signals, risk_scores, risk_cases, risk_case_notes, soft_limit_rules,
--   provider_configs, routing_rules, provider_health, platform_settings (write),
--   platform_setting_versions. verification_evidence additionally needs step-up auth in
--   the API and is decrypted only for the Mismatch tab and the payout proof bundle.
-- Catalogue tables (languages, translation_entries, music_tracks, template_music_defaults,
-- growth_*, promo_page*, collab_campaigns, payout_fee_rules) are platform-wide and
-- readable by app_api; only the admin service writes them.
-- import_rows: the via_batch policy above implements the batch inheritance.

-- Token format: 22-char base62 (ADR-002). The API validates the format, then passes
-- SHA-256(token string).
-- Guest-link resolution happens before the tenant is known (the token is the only
-- input). A narrow SECURITY DEFINER function returns only what the resolver needs;
-- the API then sets app.tenant_id for all follow-up queries.
--
-- Link lifetime (L-1, ADR-018): a link is live until the end of the local event day
-- (the day on which the last ceremony ends, in the event's timezone) plus N hours, where
-- N = events.link_lifetime_override_hours, else the live setting
-- events.link_lifetime_hours_after_event_day (default 24). Nothing is stored, so a
-- setting change applies at once to existing events. After live_until the guest URL
-- serves the promo page (growth module); it never returns a raw 404.

-- Live settings helper (section 9 holds the bounds).
CREATE OR REPLACE FUNCTION setting_int(p_key text)
RETURNS int LANGUAGE sql STABLE AS $$
  SELECT (value #>> '{}')::int FROM platform_settings WHERE key = p_key
$$;

CREATE OR REPLACE FUNCTION event_day_ends_at(p_anchor timestamptz, p_tz text)
RETURNS timestamptz LANGUAGE sql STABLE AS $$
  SELECT (date_trunc('day', p_anchor AT TIME ZONE p_tz) + interval '1 day') AT TIME ZONE p_tz
$$;

CREATE OR REPLACE FUNCTION resolve_guest_link(p_token_hash bytea)
RETURNS TABLE (link_id uuid, tenant_id uuid, event_id uuid, guest_id uuid,
               status text, event_status text, live_until timestamptz,
               pinned_invitation_version_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT l.id, l.tenant_id, l.event_id, l.guest_id, l.status::text, e.status::text,
         event_day_ends_at(coalesce(e.retention_anchor_at, e.ends_at, e.starts_at), e.timezone)
           + make_interval(hours => coalesce(e.link_lifetime_override_hours,
                                             setting_int('events.link_lifetime_hours_after_event_day'),
                                             24)),
         l.pinned_invitation_version_id
  FROM guest_links l
  JOIN events e ON e.id = l.event_id
  WHERE l.token_hash = p_token_hash
$$;
REVOKE ALL ON FUNCTION resolve_guest_link(bytea) FROM PUBLIC;
-- GRANT EXECUTE ON FUNCTION resolve_guest_link(bytea) TO app_api;
-- guest_links and events use FORCE ROW LEVEL SECURITY, which also binds the function
-- owner. The function is therefore owned by the NOLOGIN role db_resolver, which has
-- SELECT on guest_links, events and platform_settings only, plus a read policy of its own.
-- No BYPASSRLS and no superuser, so this works unchanged on managed Postgres.
-- CREATE ROLE db_resolver NOLOGIN;
-- GRANT SELECT ON guest_links, events, platform_settings TO db_resolver;
-- ALTER FUNCTION resolve_guest_link(bytea) OWNER TO db_resolver;
CREATE POLICY resolver_read ON guest_links FOR SELECT TO db_resolver USING (true);
CREATE POLICY resolver_read ON events      FOR SELECT TO db_resolver USING (true);
-- The API shows: REVOKED/SUPERSEDED -> friendly page; event SUSPENDED -> notice page;
-- now() > live_until -> thank-you/memories for guests who interacted, then the promo page.
-- A scheduled job purges the CDN cache for events whose live_until has just passed.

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
-- T-036: media_access_log is partitioned monthly by issued_at in the OLTP instance (RC-LOG);
-- referral_clicks is partitioned monthly by occurred_at in the analytics instance.
CREATE INDEX media_access_log_item_time ON media_access_log (media_item_id, issued_at);
CREATE INDEX referral_clicks_link_time ON referral_clicks (referral_link_id, occurred_at);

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

  -- e.g. 'IH/2627/000123' (14 chars). GST invoice numbers are at most 16 characters
  -- and unique per FY; the CA confirms the prefix and format ⚖.
  RETURN format('%s/%s/%s', p_prefix, p_fy, lpad(v::text, 6, '0'));
END $$;
-- T-036: credit notes use the same function with their own counter key and prefix, e.g.
-- next_invoice_number('CN2627', 'IHCN'), so each document type has its own gap-free series ⚖.

-- -----------------------------------------------------------------------------
-- 9. Live admin settings (owner rule R-1; L-1, L-23)
-- -----------------------------------------------------------------------------
-- platform_settings holds one row per key; platform_setting_versions is the append-only
-- history (section 2). The API caches values for at most 60 s and drops the cache on the
-- `settings.changed` outbox event; SQL readers (resolve_guest_link, retention jobs) read
-- the table directly, so they always see the current value.

-- Numeric settings must stay inside their legal or safety bounds.
ALTER TABLE platform_settings
  ADD CONSTRAINT platform_settings_key_format CHECK (key ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$'),
  ADD CONSTRAINT platform_settings_within_bounds CHECK (
    value_type <> 'INTEGER' OR (
      jsonb_typeof(value) = 'number'
      AND (min_value IS NULL OR (value #>> '{}')::numeric >= (min_value #>> '{}')::numeric)
      AND (max_value IS NULL OR (value #>> '{}')::numeric <= (max_value #>> '{}')::numeric))),
  ADD CONSTRAINT platform_settings_delay_nonneg CHECK (apply_delay_hours >= 0);

ALTER TABLE platform_setting_versions
  ADD CONSTRAINT platform_setting_versions_maker_checker
    CHECK (approved_by IS NULL OR approved_by <> changed_by);

-- Seeded keys and bounds are listed in DATA_MODEL.md section 11 (platform_settings).
-- Retention floors are ⚖: counsel confirms the legal minimums before go-live.
