# Analytics Architecture

Owner: Agent 09.

- Status: **Proposed**, revised in T-029 (2026-11-10)
- Date: 2026-11-08
- Baseline: ADR-012 (Amendments 1-2), ADR-009 (Amendment 2), ADR-004, ADR-013 (Amendment 3), ADR-018, ADR-019, ADR-020; owner decisions L-9, L-18, L-21, L-23; FR-ANL-01..07; BR-20..23; NFR-PR-03, NFR-PR-07; `EVENT_CATALOGUE.md`.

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
- **Where it runs in the near-free stage (ADR-012 Amendment 2, ADR-013 Amendment 3).** The analytics database is a **separate Postgres database on the same Oracle VM** as the OLTP database, never tables inside the OLTP database.
  - It has its own role, connection pool and statement timeout, so a heavy query cannot starve RSVP or checkout.
  - Ingestion inserts in batches; rollup jobs run in the worker at low priority under the worker's CPU cap.
  - It is backed up with the other databases (pgBackRest to the two encrypted India stores). Revenue and order tiles never depend on it: they read ledger and order read models (§5).
  - Whether it is a second database in the main Postgres cluster or a second Postgres container is Agent 12's call within the VM memory budget. It becomes a separate instance at M1-HA, and the client contract does not change.
- **Retention.**
  - Raw events: 13 months by default (admin-changeable within legal minimums, L-23), then partitions are dropped.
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
- **Guest invitation pages** (`invite.invitationhub.store`) set no cookies at all and show no banner by default (a logged-in host's browser does send the privilege-free host viewer hint cookie (ADR-002 Amendment 6, L-27), which is never used for analytics). Guest events are ESS host-feature facts disclosed in the invitation privacy notice, or ESS-AGG counters with no identifiers (hook impressions, language switches, mute). This is to be confirmed in the legal review (B-04).

### 2.1 Profiling adults with consent; never children (L-9, ADR-009 Amendment 2)

- **Hosts and influencers** (platform users) may be profiled for analytics (ANL) and ads (MKT) only with the matching consent. Consent is recorded server-side with its notice version and can be withdrawn at any time from the footer or account settings.
- **Adult guests** may be profiled only if the admin switches guest profiling on **and** the guest gives consent in a compact prompt on the guest page, shown after the invitation content, which includes an "I am 18 or older" affirmation ⚖. With no cookies on the invite host, the consent is stored server-side against the link.
  - Without that consent, guest data stays ESS: per event, never joined across events.
  - A guest becomes cross-event only by creating a platform account on `invitationhub.store` and consenting there.
- **Children: no profiling and no ads based on a child's data.** Events flagged as featuring a child, and guests the host marks as children, emit only ESS and ESS-AGG events, even if an adult on the device has consented. The parental consent tick records the parent's responsibility for the child's details and photos ⚖.
- Profiles use only catalogued events, and only for the purposes named in the notice (product analytics, own-platform marketing). No profile is sold or shared with ad networks; no ad pixel is planned for launch.

## 3. Identity

| ID | Scope | Set when |
|---|---|---|
| `session_id` | Server session or tab session | Always (essential) |
| `anon_id` | First-party, 13-month max | Only with analytics consent |
| `user_id` | Platform user (host, influencer, staff) | Logged in |
| `guest_id`, `link_id` | Guest within one event | Invitation surface only; never joined across events (§2.1) |

- Stitching: on login or signup, the `anon_id` → `user_id` link is recorded only if analytics consent exists.
- No device fingerprinting.
- IPs are used transiently for geo and abuse checks, then discarded (NFR-PR-07). Abuse systems may keep a salted hash with daily rotation.

## 4. Attribution model

Proposed, aligned with BR-20..23. The owner confirms commercial terms in the influencer agreement.

1. **Touches:**
   - **click**: a referral link visit (`/r/{code}` → 302 to the landing page), stored server-side against the session, and in a first-party cookie only with MKT consent;
   - **code**: an influencer or promo code entered at checkout. This works without cookies.
   - **growth ref**: an opaque `growth_ref` carried from a hook or promo-page CTA into the `/start` funnel (ADR-018). It records the hook variant or promo page and the originating event, for the guest offer and the host reward.
2. **Model: last valid influencer touch wins** within the attribution window (default 30 days, configurable per agreement, BR-20). A code at checkout overrides an earlier click for a different influencer (BR-22). UTM campaign attribution is reported separately for marketing analytics (last non-direct touch).
3. **Freezing:** attribution is evaluated **at order creation** and stored as an `attributions` row (one per order, BR-23). Later clicks never change past orders. Influencer attribution covers both revenue streams (template purchases and photo downloads) and applies only to hosts who came through the influencer's link, referral, coupon or promo code. Growth attribution (`growth_conversion_recorded`) is stored alongside and does not replace it.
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
| Funnel F2 (activation) | purchase → event_created → invitation_published → guest_import_committed or first `link_created` → first `invitation_shared`, per event |
| Funnel F3 (guest loop) | links created → shared → opened (`first_open`) → RSVP, per event and in aggregate |
| AOV | Net revenue / paid orders |
| Gross / net revenue | Σ `total_paise` captured; net = gross − refunds − GST (ledger-reconciled; ADR-008) |
| LTV (host) | Cumulative net revenue per user over 12 months, by acquisition cohort; predictive LTV deferred |
| Cohorts | Users grouped by registration week or month and acquisition channel; retention = share with a qualifying action (purchase or new event) in period N |
| Retention | Monthly active hosts with ≥ 1 qualifying action / cohort size |
| Payment failure rate | `purchase_failed` / (`purchase_succeeded` + `purchase_failed`) by stage and method |
| Template performance | Impressions → previews (CTR) → selections → purchases → revenue per template and version |
| Influencer performance | Clicks, unique visitors, signups, purchases, conversion, attributed net revenue, discounts used, commission by state |
| Shagun KPI | From the shagun ledger: declared count and amount, and the host-confirmed share. Always labelled "declared, not verified by the platform". Gifts go directly to the host's UPI; the platform earns nothing on them. |
| Hook CTR and conversion | `hook_clicked` / `hook_impression` per placement, variant and language; conversions = `growth_conversion_recorded` per hook variant |
| Promo funnel | `promo_page_viewed` → `promo_cta_clicked` → template chosen → customised → checkout started → `purchase_succeeded` with a `growth_ref`, per page version and variant |
| Language switch rate | `language_switched` / page views, per surface, from→to pair, and `during_glow` vs after |
| Mute rate | `music_muted` (muted) / `invitation_media_started` (audio), per track and template |
| Tap-queue speed | Sends per minute and completion rate (`tap_queue_completed`), per channel |
| Reminder uplift | RSVP rate within 72 h of `reminder_sent` vs non-reminded non-responders of similar events |
| Thank-you reach | `thank_you_dispatched` by channel; share of interacting guests reached |
| Moderation | Reject, review and accept rates; appeal overturn rate; median scan latency |
| Reports and SLA | Reports per 1,000 opens; share actioned within the IT Rules timelines |
| Risk | Cases opened per day; share cleared vs stopped; time to admin decision |
| Gateway health | Success rate and p95 latency per provider and method; switches and failovers; kill-switch reviews within 24 h |
| Influencer funnel | Signup → first share → first referred sale → verification (auto-approved vs mismatch) → first payout; median time per step |
| Engagement (host event) | Open rate (opened / shared), RSVP rate, median time to RSVP, gallery uploads and likes |

**Dashboard reconciliation (FR-ANL-04).** Revenue and order tiles are computed from ledger and orders read models, not from client events. Every tile shows its "as of" time and links to its definition.

## 6. Dashboards

| Audience | Dashboard | Filters |
|---|---|---|
| Admin | Executive KPIs (Bible §5.1 list) | Date, campaign, event category, template, country/region, device, channel |
| Admin | Acquisition and SEO (traffic sources, landing pages, search queries, CWV) | Date, page type |
| Admin | Marketplace and template performance | Category, template, version, language |
| Admin | Funnels F1/F2/F3 and cohorts and retention | Cohort period, channel |
| Admin | Revenue and finance (gross/net, refunds, failures, photo download sales, declared shagun) | Date, product |
| Admin | Growth: hooks, experiments, promo funnels, host reward credit | Placement, variant, language, page version |
| Admin | Risk and investigation (§10) | Band, signal, subject |
| Admin | Payments gateways (health, routing, switches, failovers) | Provider, method |
| Admin | Influencer verification and payouts (auto-approval, mismatches, proof bundles) | Status, mode |
| Admin | Languages and experience (switch rates, mute rates, transliteration overrides) | Language, surface |
| Admin | Influencer programme (leaderboard, fraud flags, payables) | Influencer, campaign |
| Admin | AI operations (imports, correction rates, cost, failures) | Task, model |
| Admin | Trust and safety (reports, moderation SLA timers, upload-scan rates, appeals, Turnstile pass rates) | Event, reason, class |
| Host | Event analytics: shared, opened, RSVP by ceremony, reminders, blessings, shagun ledger totals, gallery, thank-you reach | Ceremony, group |
| Influencer | Links/codes performance, campaigns, tier and leaderboard, earnings by state, payout history | Campaign, date |

Charts follow the shared data-visualisation rules: accessible table fallback, colour-blind-safe palette, both themes.

## 7. Privacy controls

- The catalogue forbids N2 properties. The ingestion validator rejects unknown properties and strings matching phone or email patterns (defence in depth).
- Small-number suppression: host and admin breakdowns hide cells with k < 5 where the cell could identify an individual guest. This does not apply to the host's own named guest list, which is a product feature, not analytics.
- Children: only ESS and ESS-AGG events for events that feature a child and for guests marked as children, even with consent. No profiling or ads based on a child's data (§2.1).
- Social proof shows only rollup values above their floors (§9).
- Deep-investigation access is permissioned, reasoned and audited (§10).
- Data-principal requests: deleting a user deletes their raw events by `user_id` / `anon_id` (partition scan job). Rollups stay aggregate.
- Exports are CSV, formula-safe and audit-logged.

## 8. Scale path

| Stage | Trigger | Change |
|---|---|---|
| S0 (R1, near-free) | n/a | A separate Postgres database on the same Oracle VM: partitions + rollups (§1) |
| S0.5 (M1-HA) | Any ADR-013 Amendment 3 upgrade trigger | The analytics database moves to its own instance |
| S1 | Raw events > ~50 M/month, or rollup jobs > 15 min, or insert p95 > 50 ms | Dual-write from the worker to a columnar store (ClickHouse Cloud or BigQuery, India region if available). Dashboards read rollups from the columnar store. Postgres keeps 30 days hot. |
| S2 | Self-serve exploration demanded (OD-19) | Product-analytics tool fed **only** catalogued, consented events |

The client contract (`/v1/collect`, catalogue) does not change across stages.

## 9. Social proof from real rollups only (GH-1, ADR-018 §3)

Hooks, the gallery brand line, promo pages and marketing pages may show social proof ("1,240 families invited guests this month"). Every such number:

1. **Comes from a named rollup** in the analytics database through a token (for example `{invitations_sent_this_month}`, `{events_created_in_city_this_week}`). Each token has a versioned definition in `METRICS.md`, its source rollup and an "as of" time.
2. **Is filled by the server.** The CMS and the client cannot supply a literal number for a token.
3. **Has a floor.** Below the floor (default 50, admin-set), the sentence is not shown. Values are rounded down (for example 1,247 → "1,200+"), never up.
4. **Is never invented, extrapolated or "seeded".** If the rollup is missing or stale beyond its freshness limit (default 48 h), the sentence is dropped.
5. **Never counts children's events** in any city-level or small-area token, and never shows a breakdown that could identify a guest (k ≥ 5 per cell).
6. **Never implies scarcity or urgency** that the data does not support (CCPA dark-pattern rules). A limited-quantity or countdown claim comes only from the pricing toolkit's real counters and end times.

Testimonials are a separate content type and appear only when the person consented.

## 10. Deep-investigation analytics for the Risk tab (L-18, ADR-019)

The admin can pull detailed analytics on a risk case from the Risk tab (`FRONTEND_ARCHITECTURE.md` §11.2). The **purpose is limited** to fraud and abuse investigation, and the only action available is the admin's one-click stop. The system never stops an event by itself.

### 10.1 Views

| View | Contents | Source |
|---|---|---|
| Timeline | Signup (method, coarse geo, device class, Turnstile score), logins, event created, payee added or changed, links generated, sends, reports, payments, admin actions | OLTP read models + `risk_signals` |
| Velocity | Links, guests and sends per minute against the soft-limit baselines for similar new hosts | Analytics database (raw events, 13 months) |
| Opens | Opens per hour, distinct links opened, coarse geo and device-class mix, in-app browser mix. Guest identities are not shown. | Analytics database |
| Shagun | Count of declarations and host confirmations; payee verification results and changes. Amounts are shown only as totals. | `shagun_ledger`, `host_upi_payees` |
| Linked accounts | Accounts sharing a payee UPI ID, a payment instrument token, a salted IP hash within its rotation window, or a confirmed-fraud text/image similarity. No device fingerprinting. | OLTP + `risk_signals` |
| Similar cases | Earlier cases with similar text or images and their outcomes | `risk` module |
| Reports | Reports on the subject with categories, SLA status and decisions | `trust-safety` |

### 10.2 Controls

- **Permission:** `risk.investigate`. Opening a case's investigation view asks for a reason and writes an audit entry.
- **Masking:** personal data (phones, emails, names of guests) is masked by default. A per-field reveal needs a reason and is audited. PAN and bank details never appear here.
- **Exports:** CSV, formula-safe, reason required, audited, watermarked with the staff ID.
- **Retention:** investigation views read data within the normal retention periods. When an admin stops an event or a legal request arrives, the evidence set is copied to the preservation vault under legal hold (IT Rules: 180 days) ⚖.
- **Children's events:** the same views are available for fraud investigation, but they never feed a profile.
