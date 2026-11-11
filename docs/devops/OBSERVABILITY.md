# Observability

| | |
|---|---|
| Owner | Agent 12. Each module owner defines its business metrics; Agent 10 defines the security signals; Agent 08 the payment and payout signals. |
| Status | Draft v0.2 (T-029, 2026-11-10; NFR-OB-01..06, NFR-AV, NFR-LT, Bible §18, ADR-013 Amendment 3) |
| Rule | No silent failure. Every queue, webhook, scheduled job, backup and external dependency has a metric, a dashboard panel and an alert with a runbook. |

## 0. Tooling at the near-free stage (free tiers)

| Need | Tool | Free-tier limits (HOSTING_COMPARISON §9.1, §9.9.1) | Notes |
|---|---|---|---|
| Metrics, logs, traces | Grafana Cloud Free, fed by an OpenTelemetry collector on the VM | 10k metric series, 50 GB logs, 50 GB traces, **14-day retention**; 100k synthetic API checks; 500 k6 VU-hours | Collector memory-capped (`INFRASTRUCTURE.md` §3). Long-term retention in §6. |
| Errors | Sentry Developer | 5k errors, **1 user** | Release tagging, private source maps, PII scrubbing. The second on-call person receives Sentry alerts through the paging route, not a Sentry seat. |
| Uptime, heartbeat, status page | Better Stack Free | 10 monitors, Slack and email alerts, status page | Monitors run from outside Cloudflare and the VM: public URLs, the origin through the Tunnel, and a **heartbeat** pushed by the VM every minute (detects total VM loss even when metrics stop). |
| Paging | Grafana Cloud alerting / IRM free tier (mobile push), with Better Stack as the second route | Phone/SMS calls on the free tiers: ? | **Pages the owner + one person (L-22).** Names and numbers live in admin settings (A-08) and are synced to the paging tool. If no free tier can phone both people, use Better Stack Responder ($29/month, HOSTING_COMPARISON §9.8.2). The go-live gate requires a tested page to both people. |
| VM and container metrics | node exporter, cAdvisor, postgres exporter, Valkey exporter, pgBackRest status script | n/a | Scraped by the collector |

## 1. OpenTelemetry setup

| Deployable | Instrumentation |
|---|---|
| apps/web, apps/admin (Next.js on Node) | Built-in Next.js OpenTelemetry support via `instrumentation.ts`; fetch spans to the API carry `traceparent` |
| apps/api (Hono on Node) | `@opentelemetry/sdk-node` with HTTP/undici auto-instrumentation; Hono middleware creating the server span with **route template** names (never raw paths); Prisma instrumentation; Valkey instrumentation |
| apps/worker | Same SDK. BullMQ jobs carry `traceparent` in job data; consumer spans link to the producer span. The outbox relay creates a span per batch. |
| Browser | `web-vitals` plus the frame-time sampler (`docs/testing/DEVICE_AND_BROWSER_MATRIX.md` §7), JS error capture, Turnstile outcome by in-app browser; sent via `/v1/collect` (consent-gated where required) |

**Collector.** One OpenTelemetry Collector on the VM handles batching, PII-attribute scrubbing, tail sampling and routing (OTLP to Grafana Cloud). Moving stage changes only the exporter configuration.

**Sampling:**

| Traffic | Rate |
|---|---|
| Default | 10% head sampling |
| Errors and slow requests (> p99 target) | 100% (tail sampling) |
| Payment, refund, payout, gateway-routing and webhook flows | 100% |
| Guest path (`guest-view`) | 1%, plus 100% of errors (high volume) |

**Correlation.**

- `X-Request-Id` is generated at the edge or API if absent and returned in every response and error body (Bible §9).
- `trace_id` appears in every log line.
- Domain events and outbox rows carry `correlation_id`.

## 2. Log schema (structured JSON)

| Field | Example / rule |
|---|---|
| `ts` | RFC 3339 UTC |
| `level` | `debug` (local only), `info`, `warn`, `error` |
| `service`, `env`, `version`, `arch`, `deploy_target` | `api`, `production`, git SHA, `arm64`, `oracle-a1` |
| `request_id`, `trace_id`, `span_id`, `correlation_id` | |
| `tenant_id` | UUID (non-PII identifier) |
| `actor_type`, `actor_id` | `host` / `co_host` / `staff` / `influencer` / `guest_link` / `system`, plus an internal UUID. For guests: **`link_id`, never the token**. |
| `module`, `route`, `method`, `status`, `duration_ms` | `route` is the template (`/v1/guest-view/:token`), never the concrete path |
| `error_code`, `error_class` | Stable codes from the kernel error catalogue |
| `queue`, `job_id`, `attempt`, `event_id` | For worker logs |
| `provider`, `routing_version` | For payment and payout logs (which gateway, which routing configuration) |
| `msg` | Human-readable; no interpolated PII |

**Redaction (NFR-OB-01, ADR-009):**

- A logger-level deny-list removes `password`, `token`, `authorization`, `cookie`, `phone`, `email`, `name`, `address`, `vpa`, `upi`, `pan`, `account`, `ifsc`, `card`, `payload`, `body`.
- Pattern scrubbers (E.164 numbers, emails, 22-character base62 tokens, PAN format, UPI IDs) run in the collector as a second line of defence.
- Provider webhook payloads are stored only in `webhook_events` with access control, never in logs.
- Influencer verification evidence and UPI name checks are never logged; only their status and reference IDs are.
- **Edge (CDN) logs** may contain guest tokens in paths. Raw edge log export is not available on Cloudflare Pro (Logpush is an Enterprise feature, ?), so the platform holds no raw edge logs; only Cloudflare's aggregated analytics are used.

## 3. Metrics

| Domain | Metrics |
|---|---|
| HTTP (RED) | `http.server.request.duration` histogram by service/route/status; request rate; error rate |
| Guest path | Token resolution outcomes (valid, invalid, revoked, expired, superseded, post-event promo page) per minute; guest-view latency; CDN shell cache-hit ratio; generic-greeting fallback count; crawler fetches; per-guest composition (functions per guest) |
| VM (near-free) | CPU p95 and steal, load, **available memory**, swap, disk % per volume, OOM kills, container restarts, network, Tunnel connector status and origin errors |
| Queues (per queue) | Depth, oldest-job age, processed/s, failure rate, retries, **DLQ depth**, consumer count |
| Outbox | Unpublished rows, oldest-unpublished age (outbox lag) |
| Webhooks | Received, signature failures, dedup hits, processing lag, failures by provider and event type |
| Payments and gateways | Orders created, checkout success rate by gateway and method, failures by reason code, refunds, mismatches quarantined; **gateway health score** per provider and method; automatic failovers; active routing version; kill-switch state |
| Ledger and reconciliation | Journals posted, imbalance check (must be 0), daily reconciliation mismatches per gateway |
| Influencers and payouts | Signups, verifications by status (`AUTO_APPROVED`, `MISMATCH`, …), mismatch-tab queue age, payout mode (AUTO/MANUAL), proof-bundle check failures, payouts paid and failed, transfer fees deducted |
| Database | Connections and pool wait, slow queries (`pg_stat_statements` top N), CPU, storage, lock waits, dead tuples on hot tables, replication lag (from NF+2) |
| Backups (pgBackRest) | Age of the last archived WAL per repository, archive-push errors and spool size, last full/diff backup age, repository size, **nightly restore-test result and duration**, RPO measured by the restore test |
| Valkey | Memory, **evictions (must be 0)**, command latency, connected clients, AOF status |
| Trust and safety | Upload scans by result and category, rejects per event/account, CSAM matches, reports per hour, photos hidden pending review, takedown SLA timers (open, near breach, breached), risk signals per minute, risk cases by score band, admin stops |
| Abuse and limits | Soft-limit hits (risk score raised), bot-speed blocks, WAF blocks, enumeration detector triggers, Turnstile solve and failure rate by in-app browser |
| Auth | Logins by method (email password, magic link, Facebook), failures, MFA failures, lockouts, password resets |
| Sending and notifications | Tap-queue links marked sent per hour, email auto-sends, bounces and complaints (SES), reminders scheduled and sent, thank-you dispatches (consented only) |
| Business monitors (NFR-OB-05) | Orders/hour vs the same hour over the last 7 days; RSVPs/hour; sends marked/hour; imports/hour; shagun declarations/hour |
| Frontend RUM | LCP, INP, CLS p75 by route and device tier; frame-time p95 by tier and refresh rate; JS error rate; 3D tier distribution and WebGL fallback count |
| AI | Requests, latency, failures, cost per tenant, schema-validation failures; transliteration host-override rate; image-classifier availability |
| Template QA | Runs, defects by rule and severity, blocked publishes |
| Flags and config | Active flag snapshot version per instance; config load failures; link-lifetime setting changes |

## 4. SLOs and error budgets (30-day window, from NFR-AV and NFR-LT)

| SLO | SLI | Target | Error budget per 30 days |
|---|---|---|---|
| Guest invitation availability (NFR-AV-01) | Share of valid guest shell + guest-view requests that return a good response (2xx/3xx, or the intended friendly page) within 1 s, measured at the CDN and API, plus synthetic probes from 3 Indian cities | 99.95% | 21.6 min |
| Guest latency (NFR-LT-01/02) | guest-view p95 ≤ 150 ms, shell p95 ≤ 100 ms | 99% of 5-min windows meet the target | 7.2 h of windows |
| RSVP / blessing (NFR-AV-02) | Successful submissions / valid submissions | 99.9% | 43.2 min |
| Payments (NFR-AV-03) | Order-creation and webhook-processing success, excluding gateway-side outages (classified by error code) | 99.9% | 43.2 min |
| Dashboard and studio (NFR-AV-04) | Good responses / valid requests | 99.5% | 3.6 h |
| Admin and partner portals (NFR-AV-05) | Good responses / valid requests | 99.5% | 3.6 h |
| Background jobs (NFR-AV-06) | Jobs completed within their SLA (NFR-LT-08) | 99% | n/a (count-based) |

**Near-free stage exception (ADR-013 Amendment 3).** Every SLI above is measured from day one. The availability targets and the error-budget release policy below apply **from M1-HA onward**. Until then:

- a VM failure may stop RSVP, payments, the dashboard and the portals for 1-2 h (target RTO ≤ 2 h, RB-11), while cached guest pages stay up;
- every outage longer than 1 h fires the upgrade trigger (`INFRASTRUCTURE.md` §8);
- latency SLOs (guest-view p95 ≤ 150 ms; trigger at 120 ms) apply in full.

**Error-budget policy (from M1-HA):**

- **Over 50% of a budget consumed in the window:** releases touching that surface need Agent 00 approval.
- **Budget exhausted:** feature releases to that surface stop. Only reliability fixes and hotfixes ship until the budget recovers.

## 5. Dashboards (as code, in `infra/modules/observability`)

1. **Guest path:** opens/s, resolution outcomes, guest-view latency, cache hit, fallback count, crawler traffic, RSVP rate, promo-page serves, SLO burn.
2. **Near-free VM and backups:** CPU, memory available, disk, OOM and restarts, Tunnel status; WAL archive age per repo, last backups, nightly restore-test history; upgrade-trigger panel (§8 of `INFRASTRUCTURE.md`).
3. **Commerce and gateways:** orders, checkout funnel, success by gateway and method, gateway health, failovers, kill switch, webhook lag, mismatches, refunds, reconciliation per gateway.
4. **Workers and queues:** one row per queue (`imports`, `ai`, `media`, `notifications`, `webhooks`, `ledger`, `reconciliation`, `payouts`, `analytics`, `retention`, `seo`, `risk`, `moderation`) with depth, age, failures, DLQ; plus outbox lag.
5. **Data stores:** Postgres, analytics DB, Valkey, R2 error rates.
6. **Edge:** CDN requests, cache ratio, WAF actions, bot score distribution and Turnstile outcomes on the guest host.
7. **Trust and safety:** scans and rejects, reports, hidden photos, takedown SLA timers, risk cases and admin stops.
8. **Influencers and payouts:** verification statuses, mismatch queue, payout mode, proof-bundle failures.
9. **Frontend performance:** web vitals and frame time by tier, WebGL fallback.
10. **Studio and dashboard:** API latency for editor, import and studio routes.
11. **Security:** auth failures by method, MFA, lockouts, enumeration triggers, rate-limit hits, staff PII access events.
12. **Business KPIs** (read-only for operations; product analytics lives in the admin portal).
13. **AI:** usage and cost per tenant, failure modes, transliteration overrides.

## 6. Retention

| Signal | Hot | Archive | Reason |
|---|---|---|---|
| Application logs | 14 days (Grafana Cloud Free) | 13 months in OCI Object Storage (home region), compressed, access-restricted | DPDP Rule 8(3): processing logs kept ≥ 1 year (ADR-009) |
| Security and audit-relevant logs (auth, staff access, admin actions, gateway switches, admin stops) | 14 days hot | 13 months (the audit table in the DB is separate and governed by ADR-009) | Investigations, DPDP |
| Raw edge (CDN) logs | Not held (§2) | none | Would contain guest tokens in paths |
| Traces | 14 days | none | Cost |
| Metrics | 14 days at full resolution | Daily capacity rollups (VM, DB, queues, guest path) written by a nightly job to the analytics database, kept 13 months | Trend, capacity and upgrade triggers |
| RUM | 13 months aggregated (analytics DB) | n/a | |

## 7. Alert catalogue

Severity levels:

- **P1** pages immediately, 24×7.
- **P2** pages during 08:00-23:00 IST and is otherwise a ticket.
- **P3** is a ticket.

Every alert links to a runbook in `docs/operations/RUNBOOKS.md`. IDs AL-01..AL-20 are unchanged; AL-21 onward were added in T-029.

| ID | Alert | Condition | Sev | Runbook |
|---|---|---|---|---|
| AL-01 | Guest SLO fast burn | Burn rate > 14.4 over 1 h and 5 min | P1 | RB-01 / RB-02 / RB-11 |
| AL-02 | Guest SLO slow burn | Burn rate > 6 over 6 h and 30 min | P2 | RB-01 |
| AL-03 | Any other SLO fast burn | As AL-01, per surface | P1 (payments, RSVP) / P2 (portals) | per surface |
| AL-04 | Queue age | Oldest job older than 5× the queue's SLA for 10 min | P2 (P1 for `webhooks`, `payouts`) | RB-03 |
| AL-05 | DLQ depth | > 0 new DLQ messages on `webhooks`, `ledger`, `payouts`; > 50 in 10 min on other queues | P1 for money queues / P2 | RB-03 |
| AL-06 | Outbox lag | Oldest unpublished row > 2 min | P2 | RB-03 |
| AL-07 | Webhook failures | Signature failures > 5 in 5 min (possible attack or secret mismatch), or processing failures > 1% for 5 min, or lag > 60 s | P1 | RB-04 |
| AL-08 | Reconciliation mismatch | Any unexplained mismatch in the daily run; ledger imbalance > 0 at any time | P1 for imbalance / P2 for mismatch | RB-04 + finance |
| AL-09 | Payment failure rate | Checkout success rate drops > 20% vs the same hour over 7 days, or order-creation failures > 5% for 5 min | P1 | RB-05 / RB-13 |
| AL-10 | Token enumeration | Invalid-token resolutions > 50/min from one source or > 5× baseline platform-wide | P2 (P1 if > 20× baseline) | RB-09 |
| AL-11 | Valkey evictions | Any eviction | P1 (BullMQ data loss risk) | RB-03 |
| AL-12 | DB health | Pool wait p95 > 50 ms for 10 min; storage > 80%; replication lag > 30 s (from NF+2) | P2 | RB-01 |
| AL-13 | Provider outage | Error rate > 20% for 5 min on a provider (email, AI transliteration, image classifier, Facebook Login, UPI/PAN verification, payout provider) | P2 (P1 for the image classifier: uploads fail closed) | RB-05 |
| AL-14 | Backup failure | Full or differential pgBackRest backup missed on either repository; nightly logical dump or photo-originals copy missed | P1 | RB-16 / `BACKUP_AND_DR.md` |
| AL-15 | Certificate or DNS | Certificate expiry < 14 days; DNS resolution failures in synthetic probes; domain expiry < 30 days | P2 | n/a |
| AL-16 | Mass-send abuse | One account's sends or invalid-number rate > 5× its cap or baseline; spike in report submissions | P2 | RB-09 |
| AL-17 | Business anomaly | Orders/hour < 30% of the same hour over 7 days (during expected traffic), or RSVPs/hour drop > 70% during an active burst | P2 | n/a (investigate) |
| AL-18 | Error tracking | New error class in production with > 50 events in 10 min after a release | P2 | `RELEASE_PROCESS.md` rollback |
| AL-19 | Retention job | The retention or deletion job failed, or deleted 0 rows when > 0 were due | P2 | RB-03 |
| AL-20 | Possible data breach signal | Mass export or PII access by one staff account beyond threshold; WAF data-exfiltration rules | P1 | Breach runbook (`docs/security/`), with the 72 h clock in ADR-009 |
| AL-21 | Gateway health degraded | Health score for a gateway and method below the admin-set threshold (success rate, latency, error codes, provider status) for 5 min | P1 (active primary) / P2 (warm secondary) | RB-13 |
| AL-22 | Gateway routing changed | Automatic failover executed; one-click switch published; kill switch on (reminder at 20 h if the 24 h review is not done) | P1 for failover and kill switch / P3 for a planned switch | RB-13 |
| AL-23 | Risk spike | High-score risk cases > admin-set rate per hour, or one event crosses the critical score while shagun is enabled. **Alert only: the system never stops an event.** | P2 (P1 for critical + shagun) | RB-14 |
| AL-24 | Moderation | Any CSAM hash match (P1); upload rejects for one event or account > 5× baseline (P2); image classifier unavailable (P1, uploads fail closed) | P1 / P2 | RB-15 |
| AL-25 | Takedown SLA timer | Government or court order received; complaint about specified content; any timer at 50% of its SLA without action; any breach | P1 | RB-15 |
| AL-26 | WAL archiving | Last archived WAL older than 3 min on either repository, archive-push errors, or spool above 50% of `archive-push-queue-max` | P1 | RB-16 |
| AL-27 | Restore test | Nightly restore test failed, did not run, or measured RPO > 60 s (OD-25) | P1 | `BACKUP_AND_DR.md` §4 |
| AL-28 | VM resources | CPU p95 > 60% for 30 min (P2); available memory < 20% (P2) or < 10% (P1); disk > 70% (P2) or > 85% (P1); OOM kill or container restart loop (P1) | P1 / P2 | RB-11 / RB-12 |
| AL-29 | Origin down | VM heartbeat missing for 2 min, Tunnel connectors down, or origin health check failing from outside | P1 | RB-11 |
| AL-30 | Oracle account notice | Capacity, idle-reclamation, suspension or termination notice; budget alert above ₹1 | P1 (suspension, reclamation) / P2 | RB-12 |
| AL-31 | Upgrade trigger | Any trigger in `INFRASTRUCTURE.md` §8 holds (sustained 7 days, or before a peak season) | P3 (owner ticket) | RB-12 |
| AL-32 | Turnstile in WebViews | Turnstile failure rate in any in-app browser > 1% for 30 min, or > 5× baseline | P2 | RB-09 |
| AL-33 | Email deliverability | SES bounce rate > 5% or complaint rate > 0.1% | P2 | RB-05 |

## 8. On-call basics

- **Rotation (L-22).** The owner + one more person, from go-live. Weekly primary/secondary alternation; a P1 not acknowledged in 15 min escalates to the other person. AI agents may assist with triage but are not the accountable responder.
- **Response targets:**

| Severity | Acknowledge | Mitigate |
|---|---|---|
| P1 | 15 min | Within 1 h, with updates every 30 min. Government takedown orders: action within 3 h (RB-15). VM loss: service restored within 1-2 h (RB-11). |
| P2 | 1 h (in hours) | n/a |

- **Incident roles:** incident lead, communications (hosts first; an event-day incident is customer-critical), scribe. With two people, the second person takes communications.
- **Communication:** the status page `status.invitationhub.store` is hosted by Better Stack, off the VM; it is also reachable at Better Stack's own URL if Cloudflare DNS is the problem. Cloudflare custom error pages tell users the service is being restored. In-app banners once the app is back.
- **Postmortems:** blameless, within 5 working days for P1 incidents. Actions go to `TASK_REGISTRY.md`, and the record goes to `docs/operations/incidents/`.
- **Peak-date readiness.** For auspicious wedding dates (calendar maintained by Marketing):
  - a change freeze;
  - capacity checked against the measured ceiling (`PERFORMANCE_AND_LOAD_TESTS.md` §3a); upgrade first if the forecast peak exceeds half of it;
  - both on-call people available;
  - pre-warmed CDN shells for published invitations.
