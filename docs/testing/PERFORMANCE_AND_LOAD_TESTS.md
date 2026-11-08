# Performance and Load Tests

| | |
|---|---|
| Owner | Agent 12 (load, infrastructure), Agent 11 (execution, reporting) |
| Status | Draft v0.1, derived from NFR workload model WL-01..10 and targets NFR-LT, NFR-PF, NFR-AV, NFR-SC-06 |
| Rule | **No capacity claim** (internal or external) without a passing report from this plan (NFR-SC-06; Bible §17) |

## 1. Rules of engagement

- Load tests run against **staging** sized like production for the test window. Never against production, and never against third-party providers.
- Third-party providers are replaced by **stubs** that reproduce latency and error profiles: Razorpay, WhatsApp, email, AI, video. A separate low-rate functional run in provider test mode verifies the real integration. This is necessary because provider sandboxes are rate-limited and load-testing them breaches their terms.
- Load through the CDN (Cloudflare) is coordinated in advance: notify the provider if required, and exclude the load-generator IPs from bot challenges for the test zone only.
- Load generators: k6 (open source) on VMs in the Mumbai region, close to users, plus one generator outside India to observe edge behaviour. k6 Cloud is optional.
- Synthetic data volume in staging before any run:
  - 10,000 published events;
  - 3,000,000 guests and links (median 150, p95 800, max 5,000 per event, WL-03);
  - 2,000 templates;
  - 200,000 orders;
  - 50 M analytics events (partitioned).

## 2. Workload arithmetic (shared assumptions)

| Item | Value | Source |
|---|---|---|
| Peak-day events sending | 2,500 events × 300 guests = 750,000 invitation opens in a 6 h window | WL-05 |
| Mean open rate over the window | 750,000 / 21,600 s ≈ **35 opens/s** | Derived |
| Design sustained open rate | **125 opens/s**. WL-05's value covers clustering on auspicious hours (~3.6× the mean). | WL-05 (see review note R-1) |
| Spike open rate | **1,250 opens/s** for 2-5 min | WL-05 (10×) |
| Requests per open | 1 HTML shell (CDN; origin only on miss) + 1 `GET /v1/guest-view/{token}` + 1-2 `POST /v1/collect` batches + static assets (CDN) | ADR-002, ADR-012 |
| Link-preview crawler fetches | ~1 per shared link: 750,000 per 6 h ≈ 35/s, spiking with sends | ADR-002 §8 |
| RSVP | 30% of opens submit in-session: ~38/s sustained, ~375/s spike | Assumption (validate with RUM after R1) |
| Read:write on guest paths | ≥ 50:1 | WL-10 |

## 3. Load profiles

### LT-01: Invitation send burst (guest path)

| | |
|---|---|
| Shape | Ramp 0 → 125 opens/s over 5 min, hold 30 min, then **3 spikes to 1,250 opens/s for 3 min**, then cool-down 5 min. Crawler traffic at 35 req/s throughout. 70% of tokens are first opens (cache shell warm per invitation version, guest-view uncached); 30% are re-opens. |
| Mix | 60% Android WebView UA, 30% iOS WebView UA, 10% desktop. 5% invalid tokens (enumeration noise). 2% revoked tokens. |
| Pass criteria | |

| Metric | Target |
|---|---|
| Shell, cache hit | p95 ≤ 100 ms, p99 ≤ 250 ms (NFR-LT-01) |
| `guest-view` | p95 ≤ 150 ms, p99 ≤ 400 ms (NFR-LT-02) |
| RSVP submit | p95 ≤ 300 ms, p99 ≤ 800 ms (NFR-LT-03) |
| Error rate | < 0.1% (5xx + timeouts), excluding intended 404/410 for invalid or revoked tokens |
| CDN | shell cache hit ratio ≥ 95% after first view per invitation version |
| Database | CPU < 70%, pool wait p95 < 10 ms, no lock waits > 100 ms |
| Async | open-event queue age < 60 s at spike end; drains within 5 min |
| Abuse | enumeration alert fires for the invalid-token source without blocking legitimate traffic |

The R1 exit scenario X-5 (300 opens in 2 minutes) is a subset run at the beginning of LT-01, with the same latency criteria.

### LT-02: Campaign spike (homepage, marketplace, checkout start)

| | |
|---|---|
| Shape | An influencer or campaign drop: 0 → 600 page requests/s within 60 s, hold 15 min. 70% homepage and category pages, 25% template detail, 5% search. Dynamic API at 200 req/s (prices, search, coupon validation 30 req/s, quote 20 req/s). |
| Pass criteria | |

| Metric | Target |
|---|---|
| Static/ISR pages | Served from CDN with origin miss rate < 5%; origin p95 ≤ 400 ms on miss |
| Quote / coupon | p95 ≤ 300 ms, p99 ≤ 800 ms (NFR-LT-04) |
| Search | p95 ≤ 300 ms |
| Error rate | < 0.1% |
| Attribution | Every attributed landing (`?ref=`) is recorded once: count check after the run |

### LT-03: Payment burst (template and entitlement purchases + webhooks)

Under ADR-007 G1, gifts do not pass through the payment gateway, so WL-06's 50 payments/s is used as a **ceiling** for platform purchases.

| | |
|---|---|
| Shape | 50 order creations/s for 10 min against the Razorpay **stub**. Stub webhooks arrive 0.5-5 s later. 5% are duplicated, 3% arrive out of order, 1% have mismatched amounts, 2% are failed payments. |
| Pass criteria | |

| Metric | Target |
|---|---|
| Order creation (excluding gateway) | p95 ≤ 400 ms, p99 ≤ 1 s (NFR-LT-05) |
| Webhook acknowledgement | p95 < 200 ms (ack before processing) |
| Webhook processing | < 10 s end to end (NFR-LT-08) |
| **Exactly-once effects** | Count of PAID orders = count of unique captured stub payments; zero duplicate entitlements or journals |
| Ledger | Σ DR = Σ CR for every journal; reconciliation job reports only the injected mismatches |
| Error rate | < 0.1% on order creation |

### LT-04: Analytics ingestion spike

| | |
|---|---|
| Shape | 40,000 events/s for 5 min (WL-08), sent as batches of 25 → 1,600 `POST /v1/collect`/s, on top of LT-01 sustained traffic |
| Pass criteria | |

| Metric | Target |
|---|---|
| Collect endpoint | p95 ≤ 100 ms (validate + enqueue only) |
| Delivery | Zero event loss: count in = count stored ± rejected-by-catalogue count |
| Queue | Backlog drains within 15 min after the spike |
| **OLTP isolation** | `guest-view` and RSVP p95 regress by < 10% versus LT-01 alone |
| Retention of raw writes | Partition writes do not exceed DB write IOPS headroom of 30% |

If the OLTP isolation criterion fails, that is the trigger to move ingestion to a separate database or columnar store (ADR-012 §5).

### LT-05: Endurance (24 h)

| | |
|---|---|
| Shape | 24 h at 30% of LT-01 sustained (≈ 38 opens/s), plus LT-02 at 10%, plus background jobs: imports every 5 min (1,000 rows), media ingest (R2+), reconciliation hourly, retention job nightly |
| Pass criteria | Memory growth per instance < 10% after warm-up; no connection, file-handle or socket leaks; error rate stable (no upward trend); queue age bounded; no disk growth beyond the projection; scheduled jobs complete on time |

### LT-06: Recovery and degradation

Run during LT-01 at the sustained rate. Each fault is injected separately, with recovery measured.

| Fault | Expected behaviour (Bible §7.4) | Pass criteria |
|---|---|---|
| Kill the DB primary (managed failover) | Shells keep serving from CDN with the generic greeting; writes fail with a clear message and retry | Shell availability ≥ 99.95% over the window; writes recover ≤ provider failover time + 60 s; no lost committed writes; no duplicate RSVPs |
| Restart Redis / Valkey | Rate limits fail safe (stricter defaults); flags use last-known-good; sessions re-read from DB | No 5xx spike > 1% for > 60 s |
| Stop the queue consumers for 10 min | API accepts writes into the outbox; backlog grows | Zero loss; drains ≤ 15 min after restart; DLQ empty except injected poison messages |
| Payment stub returns 5xx / timeouts | Checkout shows "try again"; invitation, RSVP and gallery unaffected | Guest-path SLOs unaffected |
| AI stub down | Deterministic CSV/XLSX import still works | Import SLA met for CSV |
| CDN purge of all guest shells | Origin absorbs the cold cache | Origin p95 ≤ 1 s during warm-up; no errors |

## 4. Reporting

Each run produces `docs/testing/reports/{YYYY-MM-DD}-{LT-xx}-{release}.md` containing:

- build SHAs per deployable, environment sizing and data volumes;
- the k6 script version and the profile parameters;
- the k6 summary (p50/p95/p99, error rate, throughput);
- Grafana snapshot links (API, DB, Redis, queue, CDN);
- pass/fail per criterion with actual values;
- bottlenecks found, tickets opened, and whether a re-run is required.

A capacity statement may only quote the profile and numbers of the latest passing report, for example: "passed LT-01 at 1,250 opens/s spikes on 2026-xx-xx with release vX".

## 5. When to run

| Profile | Run on |
|---|---|
| LT-01, LT-03 | Every release candidate touching the guest path, links, RSVP, payments or infrastructure; before R1 exit |
| LT-02 | Before marketing campaigns; release candidates touching marketplace or pricing |
| LT-04 | Release candidates touching analytics; quarterly |
| LT-05 | Before R1 launch; quarterly; after major dependency upgrades |
| LT-06 | Before R1 launch; after infrastructure changes; quarterly with the DR drill |

## 6. Lighthouse CI budgets (lab, per PR)

Lighthouse CI runs on PR previews using mobile emulation (slow 4G, 4× CPU throttle) and desktop. Budgets come from NFR-PF-01..07. A violation fails the PR check, and overrides need Agent 12 plus Agent 04 approval logged in the PR.

| Route (mobile) | LCP | TBT (INP proxy) | CLS | JS (gz) | Total transfer before interaction |
|---|---|---|---|---|---|
| `/i/[token]` guest invitation, 2D tier | ≤ 2.5 s | ≤ 200 ms | ≤ 0.1 | ≤ 150 KB | ≤ 600 KB |
| `/` homepage, without 3D (3D lazy after viewport entry) | ≤ 2.5 s | ≤ 200 ms | ≤ 0.1 | ≤ 200 KB | ≤ 1 MB |
| `/templates`, `/templates/[slug]`, category pages | ≤ 2.5 s | ≤ 200 ms | ≤ 0.1 | ≤ 220 KB | ≤ 1.2 MB |
| `/dashboard/**`, `/studio/[eventId]` | ≤ 3.0 s | ≤ 300 ms | ≤ 0.1 | ≤ 350 KB | n/a |
| Admin portal key pages (desktop profile) | ≤ 2.5 s | ≤ 300 ms | ≤ 0.1 | ≤ 400 KB | n/a |

**3D asset budgets** are checked by an asset-size step, not Lighthouse:

- mid tier ≤ 1.5 MB;
- high tier ≤ 4 MB (NFR-PF-07);
- low tier ships no 3D.

**Lab vs field:** Lighthouse is a lab proxy. The binding targets are p75 field values from RUM (web-vitals) on staging with synthetic traffic, then in production. INP is measured only in the field.
