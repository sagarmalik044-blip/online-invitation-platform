# Analytics Architecture

Owner: Agent 09.

- Status: **Proposed**
- Date: 2026-11-08
- Baseline: ADR-012, ADR-009, ADR-004; FR-ANL-01..07; BR-20..23; NFR-PR-03, NFR-PR-07; `EVENT_CATALOGUE.md`.

## 1. Pipeline

```
browser (analytics-client)          domain modules (server)
  track(name, props)                   outbox event (e.g. order.paid)
  └─ consent gate                         └─ analytics projector maps → catalogue event
  └─ batch (≤20 events / 5 s, sendBeacon on unload)
        │                                       │
        ▼                                       ▼
  POST /v1/collect  ──────────────►  queue "analytics" ──► worker: validate (catalogue zod),
  (rate-limited, 64 KB max,                                 enrich (geo from IP → discard IP,
   bot filter, schema check)                                device class, UA family), dedupe by event_id,
                                                            insert analytics_events (monthly partitions)
                                                                   │
                                     hourly/nightly rollup jobs ◄──┘
                                     (rollup_* tables, idempotent per window)
                                                                   │
                                     admin / host / partner dashboards (API read models)
```

- **Authoritative facts come from the server.** Purchases, refunds, RSVPs, gifts, links and commissions are projected from domain events in the outbox (ADR-004 §4). The client can neither create nor alter them.
- **Ingestion guarantees.**
  - At-least-once delivery, with dedupe by `event_id`.
  - Late events up to 72 h are accepted into their correct partition, and the affected rollup windows are recomputed.
  - Events older than 72 h are dropped and counted.
- **Storage.** `analytics_events` holds the envelope columns plus `props jsonb`, validated against the versioned catalogue schema. It is partitioned by month on `occurred_at`. Indexes are `(tenant_id, name, occurred_at)` and `(user_id)` / `(anon_id)` as partial indexes.
- **Retention.**
  - Raw events: 13 months, then partitions are dropped.
  - Rollups: kept, since they hold no personal data at granularity below aggregates.
  - Guest-surface events: deleted with the guest under ADR-009 retention, after which rollups keep only counts.

## 2. Consent gating (CMP)

| Category | Default | Gates |
|---|---|---|
| Necessary / essential (ESS) | Always on | Session cookies, security, server-side business facts, aggregate performance beacons (classification to be confirmed by Agent 10 and legal) |
| Analytics (ANL) | **Off until consent** (NFR-PR-03) | `anon_id` cookie/storage, client behaviour events (impressions, previews, section views, search) |
| Marketing (MKT) | **Off until consent** | Attribution cookie for influencer and UTM click persistence beyond the session; any ad pixel (none planned for R1) |

- The banner offers equal-weight "Accept all", "Reject non-essential" and "Customise" (no dark patterns, CCPA guidelines). Preferences are reachable from the footer.
- The consent record is stored server-side through the privacy module (ADR-009 §2) with the notice version, and is emitted as `consent_updated`.
- Without ANL consent, the client sends only ESS events: no `anon_id` and no session stitching beyond the server session.
- **Guest invitation pages** show no banner by default because they set no non-essential cookies. Guest events are ESS host-feature facts disclosed in the invitation privacy notice. This is to be confirmed in the legal review (B-04).

## 3. Identity

| ID | Scope | Set when |
|---|---|---|
| `session_id` | Server session or tab session | Always (essential) |
| `anon_id` | First-party, 13-month max | Only with analytics consent |
| `user_id` | Platform user (host, influencer, staff) | Logged in |
| `guest_id`, `link_id` | Guest within one event | Invitation surface only; never joined across events |

- Stitching: on login or signup, the `anon_id` → `user_id` link is recorded only if analytics consent exists.
- No device fingerprinting.
- IPs are used transiently for geo and abuse checks, then discarded (NFR-PR-07). Abuse systems may keep a salted hash with daily rotation.

## 4. Attribution model

Proposed, aligned with BR-20..23. The owner confirms commercial terms in the influencer agreement.

1. **Touches:**
   - **click**: a referral link visit (`/r/{code}` → 302 to the landing page), stored server-side against the session, and in a first-party cookie only with MKT consent;
   - **code**: an influencer or promo code entered at checkout. This works without cookies.
2. **Model: last valid influencer touch wins** within the attribution window (default 30 days, configurable per agreement, BR-20). A code at checkout overrides an earlier click for a different influencer (BR-22). UTM campaign attribution is reported separately for marketing analytics (last non-direct touch).
3. **Freezing:** attribution is evaluated **at order creation** and stored as an `attributions` row (one per order, BR-23). Later clicks never change past orders.
4. **Exclusions:**
   - self-referral (the influencer's own account or payment instrument);
   - orders that are refunded inside the hold window (the commission is reversed, and attribution stays for reporting);
   - accounts flagged by fraud rules: click bursts, many signups from one IP hash, coupon abuse.
5. **Transparency:** the partner portal shows the rules in plain language and per-order attribution details, without customer PII.

## 5. Rollups and metric definitions

All money is in paise, reported net of refunds unless labelled "gross". Every metric definition is versioned in `docs/analytics/METRICS.md` (to be created with the dashboards); a definition change creates a new metric version.

| Metric | Definition |
|---|---|
| Visitors (unique) | Distinct `anon_id` (consented) plus distinct sessions without consent, labelled "estimated" |
| Registration conversion | `user_registered` / unique visitors, same period and attribution source |
| Purchase conversion | Distinct users with `purchase_succeeded` / unique visitors (session-based variant also shown) |
| Funnel F1 (acquisition) | home → template_previewed → template_selected → checkout_started → purchase_succeeded, per user within 7 days |
| Funnel F2 (activation) | purchase → event_created → invitation_published → guest_import_committed or guest added → first `invitation_shared`, per event |
| Funnel F3 (guest loop) | links created → shared → opened (`first_open`) → RSVP, per event and in aggregate |
| AOV | Net revenue / paid orders |
| Gross / net revenue | Σ `total_paise` captured; net = gross − refunds − GST (ledger-reconciled; ADR-008) |
| LTV (host) | Cumulative net revenue per user over 12 months, by acquisition cohort; predictive LTV deferred |
| Cohorts | Users grouped by registration week or month and acquisition channel; retention = share with a qualifying action (purchase or new event) in period N |
| Retention | Monthly active hosts with ≥ 1 qualifying action / cohort size |
| Payment failure rate | `purchase_failed` / (`purchase_succeeded` + `purchase_failed`) by stage and method |
| Template performance | Impressions → previews (CTR) → selections → purchases → revenue per template and version |
| Influencer performance | Clicks, unique visitors, signups, purchases, conversion, attributed net revenue, discounts used, commission by state |
| Gift KPI | Declared gift count and amount; host-confirmed share (G1); always labelled "declared, not verified by the platform" |
| Engagement (host event) | Open rate (opened / shared), RSVP rate, median time to RSVP, gallery uploads and likes |

**Dashboard reconciliation (FR-ANL-04).** Revenue and order tiles are computed from ledger and orders read models, not from client events. Every tile shows its "as of" time and links to its definition.

## 6. Dashboards

| Audience | Dashboard | Filters |
|---|---|---|
| Admin | Executive KPIs (Bible §5.1 list) | Date, campaign, event category, template, country/region, device, channel |
| Admin | Acquisition and SEO (traffic sources, landing pages, search queries, CWV) | Date, page type |
| Admin | Marketplace and template performance | Category, template, version, language |
| Admin | Funnels F1/F2/F3 and cohorts and retention | Cohort period, channel |
| Admin | Revenue and finance (gross/net, refunds, failures, media sales, declared gifts) | Date, product |
| Admin | Influencer programme (leaderboard, fraud flags, payables) | Influencer, campaign |
| Admin | AI operations (imports, correction rates, cost, failures) | Task, model |
| Admin | Trust and safety (reports, moderation SLA timers) | Event, reason |
| Host | Event analytics: shared, opened, RSVP by ceremony, blessings, declared gifts, gallery | Ceremony, group |
| Influencer | Links/codes performance, earnings by state, payout history | Campaign, date |

Charts follow the shared data-visualisation rules: accessible table fallback, colour-blind-safe palette, both themes.

## 7. Privacy controls

- The catalogue forbids N2 properties. The ingestion validator rejects unknown properties and strings matching phone or email patterns (defence in depth).
- Small-number suppression: host and admin breakdowns hide cells with k < 5 where the cell could identify an individual guest. This does not apply to the host's own named guest list, which is a product feature, not analytics.
- Children's events: only ESS events, no ANL events even with consent.
- Data-principal requests: deleting a user deletes their raw events by `user_id` / `anon_id` (partition scan job). Rollups stay aggregate.
- Exports are CSV, formula-safe (C-8 fix) and audit-logged.

## 8. Scale path

| Stage | Trigger | Change |
|---|---|---|
| S0 (R1) | n/a | Postgres partitions + rollups |
| S1 | Raw events > ~50 M/month, or rollup jobs > 15 min, or insert p95 > 50 ms | Dual-write from the worker to a columnar store (ClickHouse Cloud or BigQuery, India region if available). Dashboards read rollups from the columnar store. Postgres keeps 30 days hot. |
| S2 | Self-serve exploration demanded (OD-19) | Product-analytics tool fed **only** catalogued, consented events |

The client contract (`/v1/collect`, catalogue) does not change across stages.
