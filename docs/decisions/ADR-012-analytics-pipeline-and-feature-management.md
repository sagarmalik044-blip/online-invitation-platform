# ADR-012: Analytics pipeline and feature management

- Status: **Accepted** (baseline v1.0, 2026-11-10). Read together with its amendments, which take precedence over the original text.
- Date: 2026-11-08
- Deciders: Agent 09, Agent 02, Agent 10, Agent 00

## Context

- Admins need funnels, cohorts, retention, LTV, attribution, device and geographic analytics, and influencer performance.
- The requirements also demand privacy-conscious, consent-managed, data-minimised analytics.
- Feature management needs per-tenant or per-segment targeting, gradual rollout, rollback, and versioned configuration that never corrupts existing events or financial records.

## Decision: analytics

1. **First-party, event-driven pipeline.**
   - Browser and server emit events through `packages/analytics-client`.
   - Events go to `POST /v1/collect`, then onto the queue, then into PostgreSQL `analytics_events`, partitioned by month.
   - Nightly and hourly rollup tables feed dashboards.
   - Server-side events (purchase succeeded, RSVP submitted, gift captured) are emitted from domain events. They are never trusted from the client.
2. **Event catalogue.** Every event is defined in `docs/analytics/EVENT_CATALOGUE.md` with name, version, properties, PII class, consent category and owner. Events not in the catalogue are rejected at ingestion.
3. **Identity and privacy.**
   - The ID is a pseudonymous `anon_id` (first-party cookie or local storage, only after analytics consent where consent is required). A logged-in host also gets a `user_id`.
   - Guests are tracked only with what the host-facing features need (opened, RSVP). There is no cross-event guest profile and no fingerprinting.
   - IP addresses are reduced to a coarse geo (city or region) at ingestion and never stored raw.
   - Retention defaults: raw events 13 months, rollups kept.
4. **Attribution.** UTM, referral code and influencer link are captured on landing. Attribution is resolved server-side at order creation and frozen on the order (ADR-007).
5. **Scale path.** When raw events exceed what Postgres handles comfortably (watch insert latency and partition size), stream the same events to a columnar store (ClickHouse or BigQuery) without changing the client contract.
6. **Search and SEO data** come from official APIs (Google Search Console, Bing Webmaster) stored as daily snapshots. AI-search visibility is shown only where it can be measured: referrals from AI assistants identified by referrer or UTM, and manual citation checks marked as such. Nothing is estimated or fabricated.
7. **Optional tool.** A self-hosted or EU/India-region product-analytics tool (for example PostHog) can be added for exploration. It must receive only the catalogued, consented events.

## Decision: feature management

1. **In-house flag service** in `modules/features`, exposed through the OpenFeature interface so a vendor can be swapped in later.
2. **Data.**
   - `feature_flags` holds key, type, default and an owning module.
   - `flag_versions` holds immutable rule sets: targeting by tenant, segment, user, percentage hash and environment.
   - `flag_assignments_audit` records changes. *(Corrected by Amendment 3: no such table exists in any source; the audit is `audit_log` and the immutable rule set is the `flag_versions` row.)*
3. **Evaluation.** Flags are evaluated in the API and cached in Redis with a short TTL plus pub/sub invalidation. The client receives only the evaluated values it needs.
4. **Rollback** is publishing the previous version. Every change is audit-logged with actor and reason.
5. **Business configuration is versioned separately.** Prices, commissions, revenue shares and coupon rules do not live in flags. They live in versioned business-config tables (ADR-008), and each transaction stores the version it used. This is what guarantees that "a configuration change never corrupts an existing event or financial record".
6. **Kill switches** for every external dependency (payments, WhatsApp, AI, uploads) and for expensive UX (3D tier).

## Consequences

- Dashboards are built in the admin app from rollup tables, not ad-hoc queries on OLTP tables.
- Consent management (a CMP banner with categories necessary, analytics and marketing) is required on the customer website before analytics cookies are set.

## Amendment 1 (T-020 review, 2026-11-08)

- **Separate analytics database from R1.** `analytics_events` and rollups live in a **separate PostgreSQL instance**, not the OLTP primary. This isolates the ingestion peak (WL-08) from live traffic. The move to a columnar store stays as originally specified.
- **Consent classes.** Server-side business facts needed for host features (opens, RSVPs, purchases) are proposed as *essential*. Behavioural analytics needs consent. Counsel must confirm (B-04).
- **Children's events.** Analytics on children's events is limited to essential events. No profiling.

## Amendment 2: owner decisions (2026-11-10)

- **Near-free stage.** The analytics database is a separate Postgres database on the same VM. It becomes a separate instance at the M1-HA stage.
- **Profiling.** Hosts and adult guests are profiled only with consent. No child profiling. Social proof uses real rollups only.
- **Deep-investigation analytics** for the Risk tab (ADR-019).
- **AI crawlers** may read marketing pages (full GEO), with an admin toggle. Guest, promo and app pages stay blocked or noindex.
- **Everything is admin-managed:** hooks, experiments, flags and settings (owner rule R-1).

## Amendment 3: `flag_assignments_audit` name correction (DOC-1, 2026-12-09)

- **What changes.** §2's bullet "`flag_assignments_audit` records changes" names a table that exists in no baseline source. Corrected reading of §2: **the immutable rule set is the `flag_versions` row, and every flag change is recorded in `audit_log`** — the mechanism this ADR's §4 already states ("Every change is audit-logged with actor and reason").
- **Measured, not remembered (DOC-1 `t_4232b571`).** `docs/database/schema.draft.prisma` has **139 models** and no such model; its flag/audit models are `AuditLog` (line 2011), `FeatureFlag` (line 2034) and `FlagVersion` (line 2051). `packages/db/prisma/schema.prisma` has **139 models at the time of DOC-1; 143 today** after P5-08a added the 4 Better Auth models, and none either (`AuditLog` line 1987, `FeatureFlag` line 2010, `FlagVersion` line 2027). `DATA_MODEL.md` catalogues `audit_log` and `flag_versions` (§11) and never this table. `sql/ledger_and_rls.draft.sql` lines 200–211 freeze a published `flag_versions` row (`flag_version_freeze()`), which is what makes the rule set immutable.
- **Where the audit lives.** `audit_log` carries actor (`actor_kind`, `actor_id`, `actor_role`), `action`, `resource_type`/`resource_id`, `before`/`after` (redacted), `reason`, `request_id` and `ip_prefix_hash`; the retention class is per row (`DATA_MODEL.md` §11). The `flag_versions` row carries `published_by`, `published_at` and `reason` (`DATA_MODEL.md` §11; schema lines 2033–2035), so a published version is attributable without a second audit table.
- **Scope.** A name correction, not a decision: no table is added to `schema.prisma` (that file is the schema-parity guard's, and a hand-written model fails `verify-schema-parity.mjs`), no flag behaviour changes, and nothing a host or guest sees changes. The frozen §2 bullet is kept and now carries a one-line pointer to this amendment (`docs/decisions/README.md`: after freeze, no in-place rewrite).
