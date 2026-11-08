# Non-Functional Requirements

| Field | Value |
|---|---|
| Owner | Agent 01 — Product Discovery & Business Analyst (targets) · Agent 02/12 (feasibility) |
| Status | DRAFT v0.1 — **every target below is a PROPOSAL** until load tests and owner review confirm it |
| Rule | No capacity, availability or performance claim may be made externally until measured (prompt 9, 15.15) |

---

## 1. Workload model (assumptions to validate)

| ID | Assumption | Proposed value | Basis / to validate with |
|---|---|---|---|
| WL-01 | Registered accounts, year 3 | 2-5 million | Design ceiling; not a forecast |
| WL-02 | Published events / month at peak season | 50,000 | Indian wedding season (Oct-Feb, auspicious dates cluster) |
| WL-03 | Guests per event | median 150, p95 800, max 5,000 | Indian weddings skew large |
| WL-04 | Send burst | A host sends 300 links in 10 minutes; 70% open within 30 minutes | Prompt 9 "high invitation-link traffic" |
| WL-05 | Peak-day concurrency | 5% of the season's events send on the same auspicious date: ~2,500 events × 300 guests ≈ 750,000 opens in a 6-hour window. **Average ≈ 35 opens/s** (750,000 ÷ 21,600 s). **Design rate ≈ 125 opens/s sustained**, about 3.6× the average, because sends cluster in evening hours and ~70% of opens land within 30 min of each send (WL-04). **Spike test ≈ 1,250 opens/s** (10× the design rate). Capacity is sized to the design rate, not the average. | Load test profile LT-01 |
| WL-06 | Gateway payment bursts | **≤ 50 payments/s platform-wide** is the ceiling for purchase bursts (templates, entitlements incl. the gifting-feature fee, media downloads; e.g. a campaign or coupon spike). G1 gifts do **not** hit the gateway (direct guest → host UPI, BR-40). Gift declarations (≤ 20% of guests) are ordinary writes, counted with RSVP write load. Re-model before enabling G2, which would add gift captures to this ceiling. | Load test profile LT-03 |
| WL-07 | Media uploads per event (P2) | median 300 items, p95 3,000; 20% video; avg image 4 MB, video 80 MB | Storage cost model |
| WL-08 | Analytics events | ~30 events per guest session; peak 40,000 events/s ingestion during spikes (batched) | Ingestion design |
| WL-09 | AI imports | 10% of events use AI import; 1-20 pages each | AI quota |
| WL-10 | Read:write ratio on guest paths | ≥ 50:1 | Cache-first resolver |

## 2. Availability (SLOs, monthly)

| ID | Surface | SLO | Notes |
|---|---|---|---|
| NFR-AV-01 | Guest invitation resolver + guest page shell | 99.95% | Highest; served cache-first so it survives API/DB degradation |
| NFR-AV-02 | RSVP + blessing submission | 99.9% | Queue-backed writes acceptable with confirmation |
| NFR-AV-03 | Payments (checkout; gift captures only at G2) and G1 gift declaration | 99.9% (excluding gateway and UPI-network outages) | Graceful "try again" on gateway failure; the G1 UPI intent/QR does not depend on the gateway |
| NFR-AV-04 | Host dashboard + studio | 99.5% | |
| NFR-AV-05 | Admin/influencer portal | 99.5% | |
| NFR-AV-06 | Background jobs (sends, imports, media processing) | 99% of jobs complete within their SLA (NFR-LT-08) | Failures visible, retried, alerted — never silent |

## 3. Latency (server-side unless noted; measured at the edge/API)

| ID | Operation | p95 | p99 |
|---|---|---|---|
| NFR-LT-01 | Guest page HTML shell (cache hit) | 100 ms | 250 ms |
| NFR-LT-02 | Guest personalized data API (`guest-view`) | 150 ms | 400 ms |
| NFR-LT-03 | RSVP submit | 300 ms | 800 ms |
| NFR-LT-04 | Price quote / coupon apply | 300 ms | 800 ms |
| NFR-LT-05 | Payment order creation (excl. gateway) | 400 ms | 1 s |
| NFR-LT-06 | Dashboard list APIs (paginated) | 400 ms | 1 s |
| NFR-LT-07 | Studio preview update (client, mid-range laptop) | 300 ms | 600 ms |
| NFR-LT-08 | Async SLAs: CSV/XLSX import 1,000 rows < 30 s; AI PDF 10 pages < 2 min; image thumbnail < 30 s; video transcode < 2× duration; webhook processing < 10 s | — | — |

## 4. Recovery and data loss

| ID | Data | RPO | RTO |
|---|---|---|---|
| NFR-RC-01 | Financial ledger, orders, payments, gifts | ≤ 1 min (PITR) | ≤ 1 h |
| NFR-RC-02 | Events, guests, RSVPs, links | ≤ 5 min | ≤ 1 h |
| NFR-RC-03 | Media objects | ≤ 24 h (versioned storage) | ≤ 4 h |
| NFR-RC-04 | Analytics raw events | ≤ 24 h (loss tolerable) | ≤ 24 h |
| NFR-RC-05 | Restore drill | Quarterly, documented, timed | — |
| NFR-RC-06 | Backup encryption and off-account copy | Required | — |

## 5. Frontend performance

### 5.1 Core Web Vitals (real-user p75, mobile)
| ID | Surface | LCP | INP | CLS |
|---|---|---|---|---|
| NFR-PF-01 | Guest invitation page | ≤ 2.5 s on 4G mid-range Android | ≤ 200 ms | ≤ 0.1 |
| NFR-PF-02 | Marketing homepage | ≤ 2.5 s | ≤ 200 ms | ≤ 0.1 |
| NFR-PF-03 | Marketplace/category/detail | ≤ 2.5 s | ≤ 200 ms | ≤ 0.1 |
| NFR-PF-04 | Dashboard/studio | ≤ 3.0 s | ≤ 200 ms | ≤ 0.1 |

### 5.2 Weight budgets (compressed, initial route)
| ID | Surface | JS | Total initial | Notes |
|---|---|---|---|---|
| NFR-PF-05 | Guest invitation (2D tier) | ≤ 150 KB | ≤ 600 KB before user interaction | 3D/audio/video lazy after tap |
| NFR-PF-06 | Homepage (without 3D) | ≤ 200 KB | ≤ 1 MB | 3D assets lazy, tiered |
| NFR-PF-07 | 3D scene assets per tier | low: none · mid: ≤ 1.5 MB · high: ≤ 4 MB | Draco/KTX2 compression |

### 5.3 Frame-time budgets per device tier
Animation must be frame-rate independent (delta-time based, `requestAnimationFrame`), GPU-friendly (transform/opacity), and adapt quality at runtime.

| ID | Tier (example devices) | Target refresh | Frame budget | 3D policy | Long tasks |
|---|---|---|---|---|---|
| NFR-FT-01 | Low-end mobile (2-3 GB RAM, Android Go / ~₹8-10k phones) | 60 Hz | 16.7 ms; ≥ 95% frames on time for 2D | 3D off; static/2D only | none > 100 ms after load |
| NFR-FT-02 | Mid-range mobile | 60-90 Hz | 11.1-16.7 ms | Simplified 3D (low poly, DPR ≤ 1.5, no post-processing) | none > 50 ms during scroll |
| NFR-FT-03 | High-end mobile | 90-120 Hz | 8.3-11.1 ms | Full 3D, DPR ≤ 2 | none > 50 ms |
| NFR-FT-04 | Standard desktop/laptop | 60 Hz | 16.7 ms | Full 3D | none > 50 ms |
| NFR-FT-05 | High-refresh desktop | 120-165+ Hz | 6.1-8.3 ms | Full 3D with adaptive resolution; drop effects before dropping frames | none > 50 ms |
| NFR-FT-06 | All tiers | — | — | WebGL context loss/failure → automatic 2D fallback without blank screen | — |
| NFR-FT-07 | All tiers | — | — | Pause rendering when tab hidden or canvas off-screen | — |

Measurement: real devices per tier (at least one physical device each), recorded with performance traces; not emulation only (prompt 10).

## 6. Scalability

| ID | Requirement |
|---|---|
| NFR-SC-01 | Stateless app instances; horizontal scaling behind a load balancer; no in-process state that breaks with >1 instance (rate limits, sessions, caches move to shared stores) |
| NFR-SC-02 | Guest resolver path serves from CDN/edge cache keyed by published invitation version, not by guest |
| NFR-SC-03 | All heavy/slow work (imports, AI, media, sends, exports, reconciliation) runs in bounded, queue-based workers with concurrency limits, retries with backoff, dead-letter queues |
| NFR-SC-04 | Database: connection pooling, indexed access paths for every list query, read replicas only when measured need, partitioning for analytics/link-event tables when > 100 M rows |
| NFR-SC-05 | Media served from object storage + CDN; app servers never proxy media bytes |
| NFR-SC-06 | Load test profiles before any capacity claim: LT-01 send burst (WL-05), LT-02 homepage/marketplace campaign spike, LT-03 payment burst, LT-04 analytics ingestion spike, LT-05 endurance 24 h, LT-06 recovery (kill DB primary / cache / queue) |

## 7. Security

| ID | Requirement |
|---|---|
| NFR-SE-01 | OWASP ASVS Level 2 as target for Website A; Level 2 + MFA for Website B; payment flows reviewed against provider security guidelines |
| NFR-SE-02 | TLS 1.2+ everywhere; HSTS; encryption at rest for DB, backups and object storage |
| NFR-SE-03 | Secrets in a secrets manager; none in repo, images or logs; rotation procedure |
| NFR-SE-04 | Rate limits on auth, OTP, token resolution, coupon apply, RSVP, uploads, AI, media URL issuance |
| NFR-SE-05 | Token enumeration resistance: ≥ 128-bit tokens, uniform responses, alert on resolution failure spikes |
| NFR-SE-06 | CSP, frame-ancestors none on guest pages, Referrer-Policy strict, X-Content-Type-Options |
| NFR-SE-07 | Upload pipeline: content-type sniffing, size limits, malware scan, image re-encoding, no SVG execution |
| NFR-SE-08 | Dependency and container scanning in CI; critical CVEs block release |
| NFR-SE-09 | Security review gate before production for auth, tokens, payments, uploads, guest data (prompt 3.2 Agent 10) |
| NFR-SE-10 | Least-privilege staff roles; access to guest PII by staff is logged (FR-AUD-03) |

## 8. Privacy and data protection

| ID | Requirement |
|---|---|
| NFR-PR-01 | Data minimization: guests store only name, phone/email (optional), group, RSVP data, messages; no birthdate, no government id |
| NFR-PR-02 | Notice and consent: host attests lawful basis to upload guest contacts; guests see a privacy notice on the invitation footer |
| NFR-PR-03 | Consent management for non-essential cookies/analytics; default off until consent |
| NFR-PR-04 | Retention schedule enforced by automated jobs (BR-60..BR-62) |
| NFR-PR-05 | Data-principal rights requests (access/export, correction, erasure): **internal target 30 days**, **legal ceiling 90 days** (ADR-009). Requests open longer than 30 days alert the privacy owner. Exact statutory obligation pending legal review |
| NFR-PR-06 | Children's data: events for minors (birthday/baby) collect no child PII beyond what the host enters for display; no profiling; legal review of verifiable-consent requirements |
| NFR-PR-07 | No raw IP storage beyond security needs; analytics IPs truncated/hashed with rotating salt |
| NFR-PR-08 | Breach response runbook with notification timelines per applicable law (legal review) |
| NFR-PR-09 | AI providers: no training on customer data (contractual); PII sent only when needed; region and retention documented |

## 9. Accessibility and compatibility

| ID | Requirement |
|---|---|
| NFR-AC-01 | WCAG 2.2 AA for Website A and B (including focus, contrast, keyboard, screen reader, target size) |
| NFR-AC-02 | Reduced motion, captions for videos with speech, alt text required for uploaded template imagery |
| NFR-AC-03 | Minimum body text 16 px on guest pages; Devanagari rendering tested |
| NFR-CP-01 | Browsers: latest 2 versions of Chrome, Safari (iOS/macOS), Edge, Firefox, Samsung Internet; Android 9+ WebView; iOS 15+ |
| NFR-CP-02 | In-app browsers: WhatsApp, Instagram, Facebook, Telegram on Android and iOS. Real-device test is mandatory before release. Includes the G1 UPI intent → QR → copy-VPA fallback ladder, which gates G1 (BR-49 d) |
| NFR-CP-03 | Viewports 320 px to 2560 px; touch, mouse and keyboard |

## 10. Observability and operations

| ID | Requirement |
|---|---|
| NFR-OB-01 | Structured logs with requestId/correlationId, userId (when present), no secrets/PII payloads |
| NFR-OB-02 | Metrics: RED (rate, errors, duration) per route; queue depth/age; DB slow queries; cache hit ratio; payment success rate; webhook lag |
| NFR-OB-03 | Distributed tracing across web → API → worker → provider calls |
| NFR-OB-04 | Alerts on SLO burn, payment failure spike, webhook backlog, reconciliation mismatch, dead-letter growth, token-resolution failure spike |
| NFR-OB-05 | Business monitors: orders/hour vs baseline, gifts/hour, RSVP submissions, send volume |
| NFR-OB-06 | Error tracking with release tagging and source maps (private) |
| NFR-OP-01 | Zero-downtime deploys; expand-contract DB migrations; rollback ≤ 15 min |
| NFR-OP-02 | Separate environments: local, dev, staging, production with separate data, keys and domains |
| NFR-OP-03 | Runbooks for payment outage, webhook backlog, media pipeline failure, mass-send abuse, data restore |
| NFR-OP-04 | Feature-flag/config changes propagate ≤ 60 s; last-known-good on config outage |

## 11. Maintainability

| ID | Requirement |
|---|---|
| NFR-MT-01 | Modular monolith with enforced module boundaries (lint rule / dependency check); modules communicate via published interfaces/events |
| NFR-MT-02 | Every module: README, contract, tests, owner (AGENT_REGISTRY) |
| NFR-MT-03 | Test coverage, enforced in CI. **Money and rules code ≥ 95% branch coverage**: pricing/quotes, coupons/promotions, ledger, commissions, payouts, `gift_fee_rules`, `revenue_share_rules`, tax rules, entitlements. Money math also gets property tests. **Everything else ≥ 70% line coverage.** |
| NFR-MT-04 | Architecture decisions recorded as ADRs; docs updated in the same change as code |
