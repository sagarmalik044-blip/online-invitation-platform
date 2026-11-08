# Observability

| | |
|---|---|
| Owner | Agent 12. Each module owner defines its business metrics; Agent 10 defines the security signals. |
| Status | Draft v0.1 (NFR-OB-01..06, NFR-AV, NFR-LT, Bible §18) |
| Rule | No silent failure. Every queue, webhook, scheduled job and external dependency has a metric, a dashboard panel and an alert with a runbook. |

## 1. OpenTelemetry setup

| Deployable | Instrumentation |
|---|---|
| apps/web, apps/admin (Next.js 16) | Built-in Next.js OpenTelemetry support via `instrumentation.ts`; fetch spans to the API carry `traceparent` |
| apps/api (Hono on Node) | `@opentelemetry/sdk-node` with HTTP/undici auto-instrumentation; Hono middleware creating the server span with **route template** names (never raw paths); Prisma instrumentation; Redis instrumentation |
| apps/worker | Same SDK. BullMQ jobs carry `traceparent` in job data; consumer spans link to the producer span. The outbox relay creates a span per batch. |
| Browser | `web-vitals` plus the frame-time sampler (`docs/testing/DEVICE_AND_BROWSER_MATRIX.md` §7), JS error capture; sent via `/v1/collect` (consent-gated where required) |

**Collector.** An OpenTelemetry Collector sits between the apps and the backend (Grafana Cloud or Axiom; ADR-013). It handles batching, PII-attribute scrubbing, tail sampling and routing.

**Sampling:**

| Traffic | Rate |
|---|---|
| Default | 10% head sampling |
| Errors and slow requests (> p99 target) | 100% (tail sampling) |
| Payment, refund, payout and webhook flows | 100% |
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
| `service`, `env`, `version` | `api`, `production`, git SHA |
| `request_id`, `trace_id`, `span_id`, `correlation_id` | |
| `tenant_id` | UUID (non-PII identifier) |
| `actor_type`, `actor_id` | `host` / `staff` / `influencer` / `guest_link` / `system`, plus an internal UUID. For guests: **`link_id`, never the token**. |
| `module`, `route`, `method`, `status`, `duration_ms` | `route` is the template (`/v1/guest-view/:token`), never the concrete path |
| `error_code`, `error_class` | Stable codes from the kernel error catalogue |
| `queue`, `job_id`, `attempt`, `event_id` | For worker logs |
| `msg` | Human-readable; no interpolated PII |

**Redaction (NFR-OB-01, ADR-009):**

- A logger-level deny-list removes `password`, `token`, `authorization`, `cookie`, `phone`, `email`, `name`, `address`, `vpa`, `pan`, `account`, `card`, `payload`, `body`.
- Pattern scrubbers (E.164 numbers, emails, 22-character base62 tokens, PAN format) run in the collector as a second line of defence.
- Provider webhook payloads are stored only in `webhook_events` with access control, never in logs.
- **Edge (CDN) logs still contain `/i/{token}` paths.** Raw edge logs have restricted access and 30-day retention. Only aggregated edge metrics are kept longer (see review note R-6).

## 3. Metrics

| Domain | Metrics |
|---|---|
| HTTP (RED) | `http.server.request.duration` histogram by service/route/status; request rate; error rate |
| Guest path | Token resolution outcomes (valid, invalid, revoked, expired, superseded) per minute; guest-view latency; CDN shell cache-hit ratio; generic-greeting fallback count; crawler fetches |
| Queues (per queue) | Depth, oldest-job age, processed/s, failure rate, retries, **DLQ depth**, consumer count |
| Outbox | Unpublished rows, oldest-unpublished age (outbox lag) |
| Webhooks | Received, signature failures, dedup hits, processing lag, failures by provider and event type |
| Payments | Orders created, checkout success rate, failures by reason code, refunds, mismatches quarantined |
| Ledger and reconciliation | Journals posted, imbalance check (must be 0), daily reconciliation mismatches |
| Database | Connections and pool wait, slow queries (`pg_stat_statements` top N), CPU, IOPS, storage, replication lag (when replicas exist), lock waits, dead tuples on hot tables |
| Redis | Memory, **evictions (must be 0)**, command latency, connected clients |
| Rate limiting and abuse | Limit hits by route class; WAF blocks; enumeration detector triggers |
| Auth | Logins, failures, MFA failures, lockouts, password resets |
| Business monitors (NFR-OB-05) | Orders/hour vs the same hour last 7 days; RSVPs/hour; sends marked/hour; imports/hour; gifts declared/hour (R2) |
| Frontend RUM | LCP, INP, CLS p75 by route and device tier; frame-time p95 by tier and refresh rate; JS error rate; 3D tier distribution and WebGL fallback count |
| AI | Requests, latency, failures, tokens, cost per tenant, schema-validation failures |
| Flags and config | Active flag snapshot version per instance; config load failures |

## 4. SLOs and error budgets (30-day window, from NFR-AV and NFR-LT)

| SLO | SLI | Target | Error budget per 30 days |
|---|---|---|---|
| Guest invitation availability (NFR-AV-01) | Share of valid guest shell + guest-view requests that return a good response (2xx/3xx, or the intended friendly 410 page) within 1 s, measured at the CDN and API, plus synthetic probes from 3 Indian cities | 99.95% | 21.6 min |
| Guest latency (NFR-LT-01/02) | guest-view p95 ≤ 150 ms, shell p95 ≤ 100 ms | 99% of 5-min windows meet the target | 7.2 h of windows |
| RSVP / blessing (NFR-AV-02) | Successful submissions / valid submissions | 99.9% | 43.2 min |
| Payments (NFR-AV-03) | Order-creation and webhook-processing success, excluding gateway-side outages (classified by error code) | 99.9% | 43.2 min |
| Dashboard and studio (NFR-AV-04) | Good responses / valid requests | 99.5% | 3.6 h |
| Admin and partner portals (NFR-AV-05) | Good responses / valid requests | 99.5% | 3.6 h |
| Background jobs (NFR-AV-06) | Jobs completed within their SLA (NFR-LT-08) | 99% | n/a (count-based) |

**Error-budget policy:**

- **Over 50% of a budget consumed in the window:** releases touching that surface need Agent 00 approval.
- **Budget exhausted:** feature releases to that surface stop. Only reliability fixes and hotfixes ship until the budget recovers.

## 5. Dashboards (as code, in `infra/modules/observability`)

1. **Guest path:** opens/s, resolution outcomes, guest-view latency, cache hit, fallback count, crawler traffic, RSVP rate, SLO burn.
2. **Commerce:** orders, checkout funnel, payment success, webhook lag, mismatches, refunds, reconciliation status.
3. **Workers and queues:** one row per queue (`imports`, `ai`, `media`, `notifications`, `webhooks`, `ledger`, `reconciliation`, `payouts`, `analytics`, `retention`, `seo`) with depth, age, failures, DLQ; plus outbox lag.
4. **Data stores:** Postgres, Redis, object storage error rates.
5. **Edge:** CDN requests, cache ratio, WAF actions, bot score distribution on the guest domain.
6. **Frontend performance:** web vitals and frame time by tier, WebGL fallback.
7. **Studio and dashboard:** API latency for editor, import and studio routes.
8. **Admin and partner portals.**
9. **Security:** auth failures, MFA, lockouts, enumeration triggers, rate-limit hits, staff PII access events.
10. **Business KPIs** (read-only for operations; product analytics lives in the admin portal).
11. **AI:** usage and cost per tenant, failure modes.

## 6. Retention

| Signal | Hot | Archive | Reason |
|---|---|---|---|
| Application logs | 30 days | 13 months in object storage (Mumbai), compressed, access-restricted | DPDP Rule 8(3): processing logs kept ≥ 1 year (ADR-009) |
| Security and audit-relevant logs (auth, staff access, admin actions) | 90 days | 13 months (the audit table in the DB is separate and governed by ADR-009) | Investigations, DPDP |
| Raw edge (CDN) logs | 30 days | none (aggregates only) | Contain guest tokens in paths |
| Traces | 14 days | none | Cost |
| Metrics | 13 months, downsampled after 30 days | n/a | Trend and capacity |
| RUM | 13 months aggregated | n/a | |

## 7. Alert catalogue

Severity levels:

- **P1** pages immediately, 24×7.
- **P2** pages during 08:00-23:00 IST and is otherwise a ticket.
- **P3** is a ticket.

Every alert links to a runbook in `docs/operations/RUNBOOKS.md`.

| ID | Alert | Condition | Sev | Runbook |
|---|---|---|---|---|
| AL-01 | Guest SLO fast burn | Burn rate > 14.4 over 1 h and 5 min | P1 | RB-01 / RB-02 |
| AL-02 | Guest SLO slow burn | Burn rate > 6 over 6 h and 30 min | P2 | RB-01 |
| AL-03 | Any other SLO fast burn | As AL-01, per surface | P1 (payments, RSVP) / P2 (portals) | per surface |
| AL-04 | Queue age | Oldest job older than 5× the queue's SLA for 10 min | P2 (P1 for `webhooks`, `payouts`) | RB-03 |
| AL-05 | DLQ depth | > 0 new DLQ messages on `webhooks`, `ledger`, `payouts`; > 50 in 10 min on other queues | P1 for money queues / P2 | RB-03 |
| AL-06 | Outbox lag | Oldest unpublished row > 2 min | P2 | RB-03 |
| AL-07 | Webhook failures | Signature failures > 5 in 5 min (possible attack or secret mismatch), or processing failures > 1% for 5 min, or lag > 60 s | P1 | RB-04 |
| AL-08 | Reconciliation mismatch | Any unexplained mismatch in the daily run; ledger imbalance > 0 at any time | P1 for imbalance / P2 for mismatch | RB-04 + finance |
| AL-09 | Payment failure rate | Checkout success rate drops > 20% vs the same hour over 7 days, or order-creation failures > 5% for 5 min | P1 | RB-05 |
| AL-10 | Token enumeration | Invalid-token resolutions > 50/min from one source or > 5× baseline platform-wide | P2 (P1 if > 20× baseline) | RB-09 |
| AL-11 | Redis evictions | Any eviction | P1 (BullMQ data loss risk) | RB-03 |
| AL-12 | DB health | Pool wait p95 > 50 ms for 10 min; storage > 80%; replication lag > 30 s; failed PITR archive | P1 for archive failure / P2 others | RB-01 |
| AL-13 | Provider outage | Error rate > 20% for 5 min on a provider (WhatsApp, email, AI, video) | P2 | RB-05 |
| AL-14 | Backup failure | Snapshot, logical backup or off-account copy missed | P1 | `BACKUP_AND_DR.md` |
| AL-15 | Certificate or DNS | Certificate expiry < 14 days; DNS resolution failures in synthetic probes | P2 | n/a |
| AL-16 | Mass-send abuse | One account's sends or invalid-number rate > 5× its cap or baseline; spike in "report link" submissions | P2 | RB-09 |
| AL-17 | Business anomaly | Orders/hour < 30% of the same hour over 7 days (during expected traffic), or RSVPs/hour drop > 70% during an active burst | P2 | n/a (investigate) |
| AL-18 | Error tracking | New error class in production with > 50 events in 10 min after a release | P2 | `RELEASE_PROCESS.md` rollback |
| AL-19 | Retention job | The retention or deletion job failed, or deleted 0 rows when > 0 were due | P2 | RB-03 |
| AL-20 | Possible data breach signal | Mass export or PII access by one staff account beyond threshold; WAF data-exfiltration rules | P1 | Breach runbook (`docs/security/`), with the 72 h clock in ADR-009 |

## 8. On-call basics

- **Rotation.** A human on-call engineer is required from R1 launch. Assumption A-3 says there is no dedicated ops team pre-R1, so the owner must nominate on-call people (review note R-8). AI agents may assist with triage but are not the accountable responder.
- **Response targets:**

| Severity | Acknowledge | Mitigate |
|---|---|---|
| P1 | 15 min | Within 1 h, with updates every 30 min |
| P2 | 1 h (in hours) | n/a |

- **Incident roles:** incident lead, communications (hosts first; an event-day incident is customer-critical), scribe.
- **Communication:** a status page (`status.<domain>`); in-app banners for hosts; a support macro.
- **Postmortems:** blameless, within 5 working days for P1 incidents. Actions go to `TASK_REGISTRY.md`, and the record goes to `docs/operations/incidents/`.
- **Peak-date readiness.** For auspicious wedding dates (calendar maintained by Marketing):
  - a change freeze;
  - pre-scaled capacity;
  - an on-call buddy;
  - pre-warmed CDN shells for published invitations.
