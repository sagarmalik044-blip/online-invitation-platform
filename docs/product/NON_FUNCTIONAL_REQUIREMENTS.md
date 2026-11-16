# Non-Functional Requirements

| Field | Value |
|---|---|
| Owner | Agent 01 — Product Discovery & Business Analyst (targets) · Agent 02/12 (feasibility) |
| Status | DRAFT v0.2 (T-029: aligned with owner decisions, 2026-11-10; T-037, 2026-11-13: L-24 and L-27 in WL-07, NFR-PF-09 and NFR-SE-06) — **every target below is a PROPOSAL** until load tests and owner review confirm it |
| Rule | No capacity, availability or performance claim may be made externally until measured (prompt 9, 15.15) |
| Hosting stage | Production starts near-free on Oracle Cloud Always Free with Cloudflare in front (OD-20 final, ADR-013 Amendment 3). The availability exception in NFR-AV-07 applies until M1-HA. |

---

## 1. Workload model (assumptions to validate)

| ID | Assumption | Proposed value | Basis / to validate with |
|---|---|---|---|
| WL-01 | Registered accounts, year 3 | 2-5 million | Design ceiling; not a forecast |
| WL-02 | Published events / month at peak season | 50,000 | Indian wedding season (Oct-Feb, auspicious dates cluster) |
| WL-03 | Guests per event | median 150, p95 800, max 5,000 | Indian weddings skew large |
| WL-04 | Send burst | A host sends 300 links in 10 minutes through the tap queue or email auto-send; 70% open within 30 minutes | Prompt 9 "high invitation-link traffic" |
| WL-05 | Peak-day concurrency | 5% of the season's events send on the same auspicious date: ~2,500 events × 300 guests ≈ 750,000 opens in a 6-hour window. **Average ≈ 35 opens/s** (750,000 ÷ 21,600 s). **Design rate ≈ 125 opens/s sustained**, about 3.6× the average, because sends cluster in evening hours and ~70% of opens land within 30 min of each send (WL-04). **Spike test ≈ 1,250 opens/s** (10× the design rate). Capacity is sized to the design rate, not the average. The near-free stage is sized by its own load test and the upgrade triggers in NFR-AV-07. | Load test profile LT-01 |
| WL-06 | Gateway payment bursts | **≤ 50 payments/s platform-wide** is the ceiling for purchase bursts (template purchases and photo downloads; e.g. a flash sale or coupon spike). Shagun does **not** touch any gateway (direct guest → host UPI, BR-40); shagun declarations (≤ 20% of guests) are ordinary writes, counted with RSVP write load. Re-model before any gift earning method (G2, BR-142). | Load test profile LT-03 |
| WL-07 | Photo uploads per event (gallery) | Photos only (OD-13): median 300 photos, p95 3,000; the file picked on the phone averages about 4 MB before client-side resize (workload assumption for upload bandwidth and scan load only); every photo scanned at upload, then compressed lightly, to about the level Instagram uses, and only the compressed photo is stored and later downloaded by the host (L-24); the stored size and quality per photo are admin settings, with the admin-set default as the storage basis | Storage and scan cost model |
| WL-08 | Analytics events | ~30 events per guest session; peak 40,000 events/s ingestion during spikes (batched) | Ingestion design |
| WL-09 | AI work | 10% of events use AI import (1-20 pages each); every imported or edited guest name is transliterated (batched); every photo is classified at upload | AI quota and cost |
| WL-10 | Read:write ratio on guest paths | ≥ 50:1 | Cache-first resolver |

## 2. Availability (SLOs, monthly)

The SLOs below apply **from M1-HA onward**. Until then, NFR-AV-07 governs.

| ID | Surface | SLO | Notes |
|---|---|---|---|
| NFR-AV-01 | Guest invitation resolver + guest page shell | 99.95% | Highest; served cache-first so it survives API/DB degradation |
| NFR-AV-02 | RSVP + blessing + shagun declaration submission | 99.9% | Queue-backed writes acceptable with confirmation |
| NFR-AV-03 | Payments (checkout for template purchases and photo downloads) | 99.9% (excluding gateway and UPI-network outages) | Automatic failover between gateways (FR-PAY-13); graceful "try again" when every gateway fails; shagun has no gateway dependency |
| NFR-AV-04 | Host dashboard + studio | 99.5% | |
| NFR-AV-05 | Admin/influencer portal | 99.5% | |
| NFR-AV-06 | Background jobs (email sends, reminders, imports, photo processing and scans, thank-you dispatch) | 99% of jobs complete within their SLA (NFR-LT-08) | Failures visible, retried, alerted — never silent |
| NFR-AV-07 | **Near-free stage exception (accepted by the owner)** | Until M1-HA: a single-VM failure may stop RSVP, payments, shagun declarations and the dashboard for **1-2 h**, while **cached guest pages stay up** (Cloudflare serves the published shell stale-if-error, with the generic greeting). NFR-AV-01..06 apply from M1-HA. | OD-20 final, ADR-013 A3. Mitigations during the stage: pgBackRest every 60 s to two encrypted stores in India, nightly restore test, IaC rebuild on Oracle or Lightsail inside the 1-2 h window, Cloudflare Tunnel. Upgrade when any trigger fires: first outage over 1 h, an Oracle capacity or suspension warning, CPU above 60% at peak, guest-view p95 above 120 ms, more than ~1,000 events a month, or the first wedding season (`docs/devops/HOSTING_COMPARISON.md` §9.9-9.10). |

## 3. Latency (server-side unless noted; measured at the edge/API)

| ID | Operation | p95 | p99 |
|---|---|---|---|
| NFR-LT-01 | Guest page HTML shell (cache hit) | 100 ms | 250 ms |
| NFR-LT-02 | Guest personalized data API (`guest-view`, incl. per-guest section composition) | 150 ms | 400 ms |
| NFR-LT-03 | RSVP submit (incl. Turnstile verification) | 300 ms | 800 ms |
| NFR-LT-04 | Price quote / coupon apply | 300 ms | 800 ms |
| NFR-LT-05 | Payment order creation (excl. gateway) | 400 ms | 1 s |
| NFR-LT-06 | Dashboard list APIs (paginated) | 400 ms | 1 s |
| NFR-LT-07 | Studio preview update (client, mid-range laptop) | 300 ms | 600 ms |
| NFR-LT-08 | Async SLAs: CSV/XLSX import 1,000 rows < 30 s; transliteration of 1,000 names < 60 s; AI PDF 10 pages < 2 min; **upload-time photo scan < 10 s p95** (uploader sees accept/reject); photo thumbnail < 30 s; webhook processing < 10 s; email auto-send of 300 invitations queued < 60 s; link-lifetime CDN purge < 5 min after expiry | — | — |
| NFR-LT-09 | Post-event promo page (cache hit) | 100 ms | 250 ms |
| NFR-LT-10 | Gateway failover: new checkouts on the next healthy gateway after health checks breach the threshold | 60 s | 120 s |

## 4. Recovery and data loss

| ID | Data | RPO | RTO |
|---|---|---|---|
| NFR-RC-01 | Financial ledger, orders, payments, shagun ledger | ≤ 1 min strict (OD-25; pgBackRest WAL archive every 30 s / PITR; the nightly restore test fails above 60 s) | ≤ 1 h from M1-HA; ≤ 2 h in the near-free stage (NFR-AV-07) |
| NFR-RC-02 | Events, guests, RSVPs, links | ≤ 1 min (same backups) | ≤ 1 h from M1-HA; ≤ 2 h in the near-free stage |
| NFR-RC-03 | Photos (R2) | ≤ 24 h (versioned storage) | ≤ 4 h |
| NFR-RC-04 | Analytics raw events | ≤ 24 h (loss tolerable) | ≤ 24 h |
| NFR-RC-05 | Restore tests | Automated **nightly** restore test; quarterly timed full drill, documented | — |
| NFR-RC-06 | Backup encryption and separation | Two encrypted backup stores in India (Oracle Object Storage and S3 Mumbai in a separate account) | — |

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
| NFR-PF-05 | Guest invitation (2D tier) | ≤ 150 KB | ≤ 600 KB before user interaction | 3D, music and gallery photos lazy after tap; language switcher and mute button included in the budget |
| NFR-PF-06 | Homepage (without 3D) | ≤ 200 KB | ≤ 1 MB | 3D assets lazy, tiered |
| NFR-PF-07 | 3D scene assets per tier | low: none · mid: ≤ 1.5 MB · high: ≤ 4 MB | Draco/KTX2 compression |
| NFR-PF-08 | Fonts per script | ≤ 120 KB per script on first render (subset, `font-display: swap`); only the active language's script is loaded; switching language loads the new script lazily | Six scripts for the seven launch languages (Hindi and Marathi share Devanagari) |
| NFR-PF-09 | Photos (gallery and invitation photos) | Thumbnail ≤ 40 KB (AVIF/WebP); preview ≤ 250 KB at 1080 px; gallery initial view ≤ 1 MB with lazy loading; the stored photo (the compressed upload, L-24) is never sent to guests, who get previews only; the host's purchased download is that stored photo, whose size and quality are admin settings (L-24, R-1) | Photos only (OD-13); L-24 |
| NFR-PF-10 | Invitation music | ≤ 1.5 MB per track (compressed, streamed); loaded only after the tap-to-open gesture; never preloaded in data-saver mode | FR-REN-10 |
| NFR-PF-11 | Per-route JS budgets: marketplace and template detail; dashboard and studio; admin and partner portals (desktop profile) | ≤ 220 KB; ≤ 350 KB; ≤ 400 KB | Route-specific (see PERFORMANCE_AND_LOAD_TESTS §6) | Enforced by Lighthouse CI budgets; `FRONTEND_ARCHITECTURE.md` §9 cites this row (C-9) |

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

Measurement: real devices per tier (at least one physical device each), recorded with performance traces; not emulation only (prompt 10). Automatic template QA (FR-REN-11) enforces NFR-PF-05, -07, -08 and -10 per template version.

## 6. Scalability

| ID | Requirement |
|---|---|
| NFR-SC-01 | Stateless app instances; horizontal scaling behind a load balancer from the second-VM stage; no in-process state that breaks with >1 instance (rate limits, sessions, caches in Valkey) — required even while the near-free stage runs one VM, so the upgrade needs no code change |
| NFR-SC-02 | Guest resolver path serves from CDN/edge cache keyed by published invitation version, not by guest; per-guest section composition happens in `guest-view`, never in the shared cache |
| NFR-SC-03 | All heavy/slow work (imports, AI, transliteration, photo scans, email sends, reminders, thank-you dispatch, exports, reconciliation) runs in bounded, queue-based workers with concurrency limits, retries with backoff, dead-letter queues |
| NFR-SC-04 | Database: connection pooling, indexed access paths for every list query, read replicas only when measured need, partitioning for analytics/link-event tables when > 100 M rows |
| NFR-SC-05 | Photos served from object storage (R2) + CDN on `media.invitationhub.store`; app servers never proxy media bytes |
| NFR-SC-06 | Load test profiles before any capacity claim: LT-01 send burst (WL-05), LT-02 homepage/marketplace campaign spike, LT-03 payment burst, LT-04 analytics ingestion spike, LT-05 endurance 24 h, LT-06 recovery (kill the VM / DB primary / cache / queue), LT-07 gateway failover |

## 7. Security

| ID | Requirement |
|---|---|
| NFR-SE-01 | OWASP ASVS Level 2 as target for Website A; Level 2 + MFA for Website B; payment flows reviewed against provider security guidelines |
| NFR-SE-02 | TLS 1.2+ everywhere; HSTS; encryption at rest for DB, backups and object storage |
| NFR-SE-03 | Secrets in a secrets manager; none in repo, images or logs; rotation procedure |
| NFR-SE-04 | Rate limits on auth, magic links, OTP (only while enabled), token resolution, coupon apply, RSVP, reports, uploads, AI, media URL issuance; Turnstile on signup, login, RSVP and report forms (FR-AUTH-11); limits for hosts are soft (BR-120) except bot-like speed |
| NFR-SE-05 | Token enumeration resistance: ≥ 128-bit tokens, uniform responses, alert on resolution failure spikes |
| NFR-SE-06 | CSP, frame-ancestors none on guest pages, Referrer-Policy strict, X-Content-Type-Options; `invite.invitationhub.store` sets no cookies and receives only the privilege-free host viewer hint, which grants nothing (ADR-002 Amendment 6, L-27); staff and partner portals on the separate `invitationhub.site` domain |
| NFR-SE-07 | Upload pipeline: verified images only (magic bytes, re-encode), size limits, malware scan, upload-time content scan (FR-MED-09), no SVG, no other files or APKs |
| NFR-SE-08 | Dependency and container scanning in CI; critical CVEs block release |
| NFR-SE-09 | Security review gate before production for auth, tokens, payments, uploads, guest data (prompt 3.2 Agent 10) |
| NFR-SE-10 | Least-privilege staff roles; access to guest PII, full PAN and risk investigations by staff is logged (FR-AUD-03) |
| NFR-SE-11 | Influencer verification evidence and PAN encrypted with a separate key; PAN masked in every UI and export by default |

## 8. Privacy and data protection

| ID | Requirement |
|---|---|
| NFR-PR-01 | Data minimization: guests store only name (and its transliteration), phone/email (optional), group, function ticks, RSVP data, messages, shagun declarations; no birthdate, no government id |
| NFR-PR-02 | Notice and consent: host attests lawful basis to upload guest contacts; guests see a privacy notice on the invitation footer |
| NFR-PR-03 | Consent management for non-essential cookies/analytics; default off until consent |
| NFR-PR-04 | Retention schedule enforced by automated jobs (BR-60..BR-62); defaults 180 days guest data and 13 months raw analytics, admin-changeable within legal minimums (BR-133) |
| NFR-PR-05 | Data-principal rights requests (access/export, correction, erasure): **internal target 30 days**, **legal ceiling 90 days** (ADR-009). Requests open longer than 30 days alert the privacy owner. Exact statutory obligation pending legal review |
| NFR-PR-06 | Children's data (L-9): analytics and ads profiling only for hosts and adult guests, with consent; no profiling or ads based on a child's data; parental-consent tick recorded on children's events (FR-EVT-09); legal review of verifiable-consent requirements ⚖ |
| NFR-PR-07 | No raw IP storage beyond security needs; analytics IPs truncated/hashed with rotating salt |
| NFR-PR-08 | Breach response runbook with notification timelines per applicable law (legal review) |
| NFR-PR-09 | AI providers: no training on customer data (contractual); PII sent only when needed (names for transliteration, photos for scanning); region and retention documented |
| NFR-PR-10 | Consent for platform-initiated messages captured per message type and channel (FR-NTF-06). A guest opt-out list is not built now (L-11); revisit before the DPDP core obligations (~13 May 2027) or any platform-sent bulk messaging ⚖ |

## 9. Accessibility and compatibility

| ID | Requirement |
|---|---|
| NFR-AC-01 | WCAG 2.2 AA for Website A and B (including focus, contrast, keyboard, screen reader, target size) |
| NFR-AC-02 | Reduced motion; alt text required for uploaded template imagery; captions for any video with speech once video exists (later option) |
| NFR-AC-03 | Minimum body text 16 px on guest pages; rendering tested in all six launch scripts (Latin, Devanagari, Gujarati, Bengali, Tamil, Telugu); `lang` attribute set per language |
| NFR-AC-04 | **Language switcher accessibility:** keyboard reachable and operable; accessible name in every language ("Language / भाषा …"); each option labelled in its own script with `lang`; target ≥ 24×24 CSS px (WCAG 2.5.8); the start-of-visit glow lasts ≤ 5 s and then stops (WCAG 2.2.2), and is off under `prefers-reduced-motion`; never hides focused content (WCAG 2.4.11); the change is announced to screen readers and keeps the scroll position |
| NFR-AC-05 | Music mute button: accessible name and state (pressed/not pressed), keyboard operable, target ≥ 24×24 CSS px, does not overlap other controls at 320 px width |
| NFR-CP-01 | Browsers: latest 2 versions of Chrome, Safari (iOS/macOS), Edge, Firefox, Samsung Internet; Android 9+ WebView; iOS 15+ |
| NFR-CP-02 | In-app browsers: WhatsApp, Instagram, Facebook, Telegram on Android and iOS. Real-device test is mandatory before release. Includes Turnstile, Facebook Login, the language switcher, music after tap, and the shagun UPI intent → QR → copy-UPI-ID fallback ladder, which gates shagun (BR-49 d) |
| NFR-CP-03 | Viewports 320 px to 2560 px; touch, mouse and keyboard |

## 10. Observability and operations

| ID | Requirement |
|---|---|
| NFR-OB-01 | Structured logs with requestId/correlationId, userId (when present), no secrets/PII payloads |
| NFR-OB-02 | Metrics: RED (rate, errors, duration) per route; queue depth/age; DB slow queries; cache hit ratio; payment success rate per gateway and method; webhook lag |
| NFR-OB-03 | Distributed tracing across web → API → worker → provider calls |
| NFR-OB-04 | Alerts on SLO burn, payment failure spike, gateway failover, unreviewed kill switch (24 h), webhook backlog, reconciliation mismatch, dead-letter growth, token-resolution failure spike, high-risk cases, VM health and backup/restore-test failure |
| NFR-OB-05 | Business monitors: orders/hour vs baseline, shagun declarations/hour, RSVP submissions, send volume, report volume |
| NFR-OB-06 | Error tracking with release tagging and source maps (private) |
| NFR-OP-01 | Zero-downtime deploys; expand-contract DB migrations; rollback ≤ 15 min |
| NFR-OP-02 | Separate environments: local, dev, staging, production with separate data, keys and domains |
| NFR-OP-03 | Runbooks for payment outage and gateway failover, webhook backlog, photo pipeline failure, mass-send abuse, VM loss and rebuild, data restore |
| NFR-OP-04 | Feature-flag/config changes (incl. link lifetime, login toggles, AI-crawler toggle) propagate ≤ 60 s; last-known-good on config outage |
| NFR-OP-05 | Human on-call from launch: the owner + one more person on the alert rota (names and numbers in admin settings) (L-22) |

## 11. Maintainability

| ID | Requirement |
|---|---|
| NFR-MT-01 | Modular monolith with enforced module boundaries (lint rule / dependency check); modules communicate via published interfaces/events |
| NFR-MT-02 | Every module: README, contract, tests, owner (AGENT_REGISTRY) |
| NFR-MT-03 | Test coverage, enforced in CI. **Money and rules code ≥ 95% branch coverage**: pricing/quotes, pricing-toolkit guardrails, coupons/promotions, ledger, influencer commissions, payouts and `payout_fee_rules`, gateway routing, tax rules, entitlements, risk scoring, link lifetime. Money math also gets property tests. **Everything else ≥ 70% line coverage.** |
| NFR-MT-04 | Architecture decisions recorded as ADRs; docs updated in the same change as code |
