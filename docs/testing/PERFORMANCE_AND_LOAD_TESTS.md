# Performance and Load Tests

| | |
|---|---|
| Owner | Agent 12 (load, infrastructure), Agent 11 (execution, reporting) |
| Status | Draft v0.2 (T-029, 2026-11-10), derived from NFR workload model WL-01..10, targets NFR-LT, NFR-PF, NFR-AV, NFR-SC-06, and the near-free stage (ADR-013 Amendment 3, HOSTING_COMPARISON §9.10.3) |
| Rule | **No capacity claim** (internal or external) without a passing report from this plan (NFR-SC-06; Bible §17) |

## 1. Rules of engagement

- **Test on the exact shape that serves production.** At the near-free stage that is one Oracle A1 VM, 2 OCPU / 12 GB, arm64, with the production Compose file, container limits and Cloudflare Pro configuration (`docs/devops/INFRASTRUCTURE.md` §3).
  - **Before go-live:** the runs use the production VM itself, while it holds only synthetic data. Afterwards the VM is rebuilt from IaC and no test data or secrets remain (go-live gate G-1, G-4).
  - **After go-live:** the runs use a temporary A1 VM of the same shape built from the same IaC in the Pay-As-You-Go tenancy (billed per hour above Always Free, price: ?), on a test hostname. **Never against live production.**
  - Staging (amd64, free tiers) is used for functional and resilience rehearsals, not for capacity numbers.
  - From M1-HA onward, the profiles LT-01..06 run on the M1-HA rehearsal environment.
- Third-party providers are replaced by **stubs** that reproduce latency and error profiles: Cashfree, Razorpay, PayU, payout and verification providers, SES, AI (transliteration, image classifier). A separate low-rate functional run in each provider's test mode verifies the real integration. Provider sandboxes are rate-limited, and load-testing them breaches their terms.
- Load through Cloudflare is coordinated in advance; load-generator IPs are excluded from rate rules and bot challenges for the test hostname only.
- Load generators: Grafana Cloud k6 (free tier: 500 VU-hours; Mumbai load zone: ?) or k6 OSS on a temporary VM in Mumbai, plus one generator outside India to observe edge behaviour.
- **Synthetic data volume** before any run:

| Seed | Near-free runs (§3a) | M1-HA and later (LT-01..06) |
|---|---|---|
| Published events | 12,000 (a year at the ~1,000 events/month trigger) | 10,000+ |
| Guests and links | 1,800,000 (median 150, p95 800, max 5,000 per event, WL-03) | 3,000,000 |
| Templates | 500 | 2,000 |
| Orders | 20,000 | 200,000 |
| Analytics events | 5 M (partitioned) | 50 M |
| Photos (R2 test bucket) | 50,000 | 500,000 |

## 2. Workload arithmetic (shared assumptions)

| Item | Value | Source |
|---|---|---|
| **Launch volume (near-free)** | 150,000 opens a month; a send burst of **300 opens in 2 minutes = 2.5 opens/s** | HOSTING_COMPARISON §9.10.3 |
| Origin requests per open at Launch | About 1-3 (personal `guest-view` JSON, RSVP, beacons), with shells and static assets from the CDN and photos from R2: **≈ 3-8 requests/s at burst** | §9.10.3 |
| Peak-day events sending (Growth) | 2,500 events × 300 guests = 750,000 opens in a 6 h window | WL-05 |
| Mean open rate over the window | 750,000 / 21,600 s ≈ **35 opens/s** | Derived |
| **Design sustained open rate** | **125 opens/s**: clustering on auspicious hours (~3.6× the mean) | WL-05 (review note R-1) |
| Spike open rate | **1,250 opens/s** for 2-5 min | WL-05 (10×) |
| Requests per open | 1 HTML shell (CDN; origin only on miss) + 1 `GET /v1/guest-view/{token}` + 1-2 `POST /v1/collect` batches + static assets (CDN) | ADR-002, ADR-012 |
| Link-preview crawler fetches | ~1 per shared link: 750,000 per 6 h ≈ 35/s, spiking with sends | ADR-002 §8 |
| RSVP | 30% of opens submit in-session: ~38/s at the design rate, ~375/s at spike | Assumption (validate with RUM after launch) |
| Read:write on guest paths | ≥ 50:1 | WL-10 |

The near-free VM has more than 20× headroom over the Launch burst, but the design rate is at the edge of the box (§9.10.3). That is why LT-NF records a measured ceiling.

## 3. Load profiles

### 3a. LT-NF: near-free VM profile (go-live gate G-4, R1 exit X-5)

Runs on the exact VM shape (§1). Uncached dashboard SSR and CPU-heavy jobs share the same 2 cores as the guest path, so every step runs with background load: worker at its cap (photo scans and derivatives at concurrency 1, `cpus: 0.75`), dashboard and studio traffic at 5 requests/s, and pgBackRest archiving.

| Step | Shape | Pass criteria |
|---|---|---|
| **NF-1 Burst (X-5)** | 300 opens in 2 minutes (2.5 opens/s), 30% RSVP, 10% shagun views, crawler fetches for every link, per-guest composition on multi-ceremony events | Shell p95 ≤ 100 ms; guest-view p95 ≤ 150 ms, p99 ≤ 400 ms; RSVP p95 ≤ 300 ms; error rate < 0.1%; VM CPU p95 < 60% |
| **NF-2 Step ramp to the design rate** | 10 → 25 → 50 → 75 → 100 → 125 opens/s, 5 min per step, crawler traffic at 10% of opens | **Go-live requires 125 opens/s sustained** within the NFR-LT targets and error < 0.1%. The highest step that meets every target is recorded as the **measured ceiling**. |
| **NF-3 Spike probe** | 1,250 opens/s for 60 s (measured, not a go-live gate at this stage) | Shells served from the edge (cache hit ≥ 95%); the origin sheds load gracefully (guest-view may return 429/503 and the shell shows the generic greeting); no crash, no OOM; recovery to normal latency within 2 min |
| **NF-4 Noisy neighbour** | NF-1 while 50 guests upload photos, a pgBackRest differential backup runs and the dashboard serves 10 requests/s | Guest-view p95 stays ≤ 150 ms; uploads finish within the job SLA (NFR-LT-08) |
| **NF-5 Payment burst** | 10 order creations/s for 10 min against the gateway stubs, with a mid-run failover from the Cashfree stub to the Razorpay stub | Order creation p95 ≤ 400 ms; exactly-once effects across gateways; ledger balanced |
| **NF-6 VM loss** | Stop the VM during NF-1, then rebuild with RB-11 | Guest shells keep loading from the Cloudflare cache (confirms serve-stale with an unreachable origin, ?, and the guest-shell cache scope in `INFRASTRUCTURE.md` §2); service restored within 2 h; RPO ≈ 1 min measured |
| **NF-7 Soak** | 12 h at 30% of the measured ceiling, with background jobs and the nightly restore test | Available memory stays > 20%; no OOM kill; no memory growth > 10% after warm-up; disk growth within projection |

**When to upgrade** (`INFRASTRUCTURE.md` §8, alerts AL-28 and AL-31):

| Signal | Threshold | Action |
|---|---|---|
| NF-2 does not reach 125 opens/s | Before go-live | Upgrade before go-live: paid Oracle shape (RB-12 (a)) or a second VM (RB-12 (b)), then re-run NF-2 |
| Production peak CPU p95 | > 60% | Plan RB-12; M1-HA trigger |
| Available memory | < 20% | Plan RB-12; M1-HA trigger |
| Disk | > 70% | Plan RB-12; M1-HA trigger |
| Production guest-view p95 | > 120 ms (80% of budget) | Plan RB-12; M1-HA trigger |
| Forecast peak for the coming season | > 50% of the measured ceiling | Upgrade before the season |
| Volume | > about 1,000 events a month, or the first wedding peak season | M1-HA trigger |
| Outage | First outage longer than 1 h | M1-HA trigger |

**Forecast method (before each wedding season):** events scheduled on the busiest auspicious date × average guests × share of opens in the busiest hour ÷ 3,600 × 3.6 (clustering factor, WL-05). Compare with the measured ceiling.

### LT-01: Invitation send burst (guest path; M1-HA and later)

| | |
|---|---|
| Shape | Ramp 0 → 125 opens/s over 5 min, hold 30 min, then **3 spikes to 1,250 opens/s for 3 min**, then cool-down 5 min. Crawler traffic at 35 req/s throughout. 70% of tokens are first opens (cache shell warm per invitation version, guest-view uncached); 30% are re-opens. |
| Mix | 60% Android WebView UA (WhatsApp, Instagram, Facebook), 30% iOS WebView UA, 10% desktop. 5% invalid tokens (enumeration noise). 2% revoked tokens. 5% post-lifetime links (promotional page). |
| Pass criteria | |

| Metric | Target |
|---|---|
| Shell, cache hit | p95 ≤ 100 ms, p99 ≤ 250 ms (NFR-LT-01) |
| `guest-view` | p95 ≤ 150 ms, p99 ≤ 400 ms (NFR-LT-02) |
| RSVP submit | p95 ≤ 300 ms, p99 ≤ 800 ms (NFR-LT-03) |
| Error rate | < 0.1% (5xx + timeouts), excluding intended friendly pages for invalid or revoked tokens |
| CDN | Shell cache hit ratio ≥ 95% after first view per invitation version |
| Database | CPU < 70%, pool wait p95 < 10 ms, no lock waits > 100 ms |
| Async | Open-event queue age < 60 s at spike end; drains within 5 min |
| Abuse | Enumeration alert fires for the invalid-token source without blocking legitimate traffic; no genuine guest hits the bot-speed block |

### LT-02: Campaign spike (homepage, marketplace, checkout start)

| | |
|---|---|
| Shape | An influencer or campaign drop: 0 → 600 page requests/s within 60 s, hold 15 min. 70% homepage and category pages, 25% template detail, 5% search. Dynamic API at 200 req/s (prices, search, coupon and promo-code validation 30 req/s, quote 20 req/s). At the near-free stage, run at 10% of this shape and record the result. |
| Pass criteria | |

| Metric | Target |
|---|---|
| Static/ISR pages | Served from CDN with origin miss rate < 5%; origin p95 ≤ 400 ms on miss |
| Quote / coupon | p95 ≤ 300 ms, p99 ≤ 800 ms (NFR-LT-04) |
| Search | p95 ≤ 300 ms |
| Error rate | < 0.1% |
| Attribution | Every attributed landing (`?ref=`) is recorded once: count check after the run |

### LT-03: Payment burst (template and photo-download purchases + webhooks)

Shagun goes directly to the host's UPI (OD-04), so no gift traffic reaches the gateways. WL-06's 50 payments/s is a **ceiling** for platform purchases.

| | |
|---|---|
| Shape | 50 order creations/s for 10 min against the gateway **stubs** (Cashfree primary, Razorpay secondary). Stub webhooks arrive 0.5-5 s later. 5% are duplicated, 3% arrive out of order, 1% have mismatched amounts, 2% are failed payments. At minute 5 the primary stub degrades and routing fails over. |
| Pass criteria | |

| Metric | Target |
|---|---|
| Order creation (excluding gateway) | p95 ≤ 400 ms, p99 ≤ 1 s (NFR-LT-05) |
| Webhook acknowledgement | p95 < 200 ms (ack before processing) |
| Webhook processing | < 10 s end to end (NFR-LT-08) |
| **Exactly-once effects** | Count of PAID orders = count of unique captured stub payments across both gateways; zero duplicate entitlements or journals |
| Failover | New orders move to the secondary within the health-check window; no order lost |
| Ledger | Σ DR = Σ CR for every journal; reconciliation reports only the injected mismatches |
| Error rate | < 0.1% on order creation, excluding the injected failure window |

### LT-04: Analytics ingestion spike

| | |
|---|---|
| Shape | 40,000 events/s for 5 min (WL-08), sent as batches of 25 → 1,600 `POST /v1/collect`/s, on top of LT-01 sustained traffic. At the near-free stage, run at 5% of this shape. |
| Pass criteria | |

| Metric | Target |
|---|---|
| Collect endpoint | p95 ≤ 100 ms (validate + enqueue only) |
| Delivery | Zero event loss: count in = count stored ± rejected-by-catalogue count |
| Queue | Backlog drains within 15 min after the spike |
| **OLTP isolation** | `guest-view` and RSVP p95 regress by < 10% versus LT-01 alone |
| Analytics DB | Writes stay within its CPU and memory limits; the OLTP database is not slowed |

If the OLTP isolation criterion fails, that is the trigger to move ingestion off the VM (ADR-012 §5).

### LT-05: Endurance (24 h)

| | |
|---|---|
| Shape | 24 h at 30% of LT-01 sustained (≈ 38 opens/s), plus LT-02 at 10%, plus background jobs: imports every 5 min (1,000 rows), photo ingest and scans, transliteration, reminders, reconciliation hourly, retention job nightly. At the near-free stage, NF-7 replaces it. |
| Pass criteria | Memory growth per instance < 10% after warm-up; no connection, file-handle or socket leaks; error rate stable (no upward trend); queue age bounded; no disk growth beyond the projection; scheduled jobs complete on time |

### LT-06: Recovery and degradation

Run during LT-01 at the sustained rate (near-free: during NF-1). Each fault is injected separately, with recovery measured.

| Fault | Expected behaviour (Bible §7.4) | Pass criteria |
|---|---|---|
| Kill the DB primary (M1-HA: managed failover) / restart the Postgres container (near-free) | Shells keep serving from the CDN with the generic greeting; writes fail with a clear message and retry | Shell availability ≥ 99.95% over the window; writes recover ≤ failover time + 60 s; no lost committed writes; no duplicate RSVPs |
| Kill the whole VM (near-free) | NF-6 | NF-6 criteria |
| Restart Valkey | Rate limits fail safe (stricter defaults); flags use last-known-good; sessions re-read from DB | No 5xx spike > 1% for > 60 s |
| Stop the queue consumers for 10 min | API accepts writes into the outbox; backlog grows | Zero loss; drains ≤ 15 min after restart; DLQ empty except injected poison messages |
| Primary gateway stub returns 5xx / timeouts | Automatic failover; checkout continues on the secondary | Guest-path SLOs unaffected; failover alert fires |
| All gateway stubs down (kill switch) | Checkout shows "try again"; invitation, RSVP, gallery and shagun unaffected | Guest-path SLOs unaffected |
| Image-classifier stub down | Uploads fail closed with a clear message | Nothing published unscanned; guest path unaffected |
| AI transliteration stub down | Names shown as typed; import and sending unaffected | Import SLA met for CSV |
| CDN purge of all guest shells | Origin absorbs the cold cache | Origin p95 ≤ 1 s during warm-up; no errors |
| One backup repository unreachable for 30 min | WAL queues in the spool; archiving catches up | AL-26 fires; no PITR gap after recovery |

### LT-07: Gateway failover (NFR-SC-06, NFR-LT-10)

Run together with the LT-03 payment burst. The primary gateway stub is switched to 5xx and timeouts; new checkouts must move to the secondary within the NFR-LT-10 window with no duplicate capture; the kill switch is exercised once.

| Step | Pass criteria |
|---|---|
| Primary gateway stub returns 5xx / timeouts for 10 min during LT-03 | New checkouts on the secondary within 60 s (limit 120 s, NFR-LT-10); zero duplicate captures; webhook replay reconciles; the failover alert (AL-21) fires |
| Kill switch on, then off | Checkout shows "try again" within 60 s; guest-path SLOs unaffected; checkouts resume within 60 s of switching back |
| Failover during a refund in flight | The refund completes on the original gateway (drain mode); ledger balanced |

## 4. Reporting

Each run produces `docs/testing/reports/{YYYY-MM-DD}-{LT-xx}-{release}.md` containing:

- build SHAs per deployable, image architecture, VM shape and container limits, data volumes;
- the k6 script version and the profile parameters;
- the k6 summary (p50/p95/p99, error rate, throughput);
- Grafana snapshot links (VM, API, DB, Valkey, queue, CDN);
- pass/fail per criterion with actual values, and the **measured ceiling** for LT-NF;
- bottlenecks found, tickets opened, and whether a re-run is required.

A capacity statement may only quote the profile and numbers of the latest passing report, for example: "passed LT-NF at 125 opens/s on the 2 OCPU / 12 GB A1 shape on 2026-xx-xx with release vX".

## 5. When to run

| Profile | Run on |
|---|---|
| LT-NF (all steps) | Before go-live on the production VM; before each wedding season and after any shape or Compose-limit change, on a temporary VM of the same shape |
| LT-NF NF-1 and NF-2 | Release candidates touching the guest path, links, RSVP, composition or infrastructure |
| LT-01, LT-03 | From M1-HA: every release candidate touching the guest path, links, RSVP, payments or infrastructure |
| LT-02 | Before marketing or influencer campaigns; release candidates touching marketplace or pricing |
| LT-04 | Release candidates touching analytics; quarterly |
| LT-05 | From M1-HA: before each tier change; quarterly; after major dependency upgrades |
| LT-06 | Before go-live; after infrastructure changes; quarterly with the DR drill |

## 6. Lighthouse CI budgets (lab, per PR)

Lighthouse CI runs against the in-runner stack (`docs/devops/CI_CD.md` §2) using mobile emulation (slow 4G, 4× CPU throttle) and desktop. Budgets come from NFR-PF-01..07. A violation fails the PR check, and overrides need Agent 12 plus Agent 04 approval logged in the PR.

| Route (mobile) | LCP | TBT (INP proxy) | CLS | JS (gz) | Total transfer before interaction |
|---|---|---|---|---|---|
| Guest invitation `invite.…/{event-slug}/{token}`, 2D tier (music lazy-loaded after a tap) | ≤ 2.5 s | ≤ 200 ms | ≤ 0.1 | ≤ 150 KB | ≤ 600 KB |
| Post-event promotional page | ≤ 2.5 s | ≤ 200 ms | ≤ 0.1 | ≤ 150 KB | ≤ 600 KB |
| `/` homepage, without 3D (3D lazy after viewport entry) | ≤ 2.5 s | ≤ 200 ms | ≤ 0.1 | ≤ 200 KB | ≤ 1 MB |
| `/templates`, `/templates/[slug]`, category pages | ≤ 2.5 s | ≤ 200 ms | ≤ 0.1 | ≤ 220 KB | ≤ 1.2 MB |
| `/dashboard/**`, `/studio/[eventId]` | ≤ 3.0 s | ≤ 300 ms | ≤ 0.1 | ≤ 350 KB | n/a |
| Admin and partner portal key pages (desktop profile) | ≤ 2.5 s | ≤ 300 ms | ≤ 0.1 | ≤ 400 KB | n/a |

The language switcher counts towards every budget above and must add no layout shift.

**3D asset budgets** are checked by an asset-size step (and by the system template QA), not Lighthouse:

- mid tier ≤ 1.5 MB;
- high tier ≤ 4 MB (NFR-PF-07);
- low tier ships no 3D.

**Lab vs field:** Lighthouse is a lab proxy. The binding targets are p75 field values from RUM (web-vitals) on staging with synthetic traffic, then in production. INP is measured only in the field.
