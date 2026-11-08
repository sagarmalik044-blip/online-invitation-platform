# Infrastructure

| | |
|---|---|
| Owner | Agent 12 |
| Status | Draft v0.1, implementing ADR-013 option A ("lean managed"). The provider, account and budget choice is owner decision OD-20. |
| Principle | Portable by construction: containers, PostgreSQL, Redis protocol, S3 API, OpenTelemetry. Moving to option B (AWS) is an operational change, not a rewrite. |

## 1. Option A topology (reference instantiation)

```
                               Users (India-first)
                                       |
                    Cloudflare: DNS, CDN, WAF, bot mgmt, Turnstile, rate rules
       +------------------+------------------+-------------------+------------------+
       | www.<domain>     | admin.<domain>   | partners.<domain> | <guest-domain>    | media.<domain>
       | apps/web         | apps/admin       | apps/admin        | apps/web guest    | R2 / Stream
       |                  | (+ Cloudflare    | (partner realm)   | routes, or a      | (signed URLs only)
       |                  |  Access for staff)|                  | separate deployable)|
       +--------+---------+---------+--------+---------+---------+---------+--------+
                |                   |                  |                   |
           Next.js hosting (Vercel, functions pinned to the Mumbai region), or OpenNext on Cloudflare
                |                   |                  |
                +---- HTTPS + service token ----------+
                                    |
                          api.<domain>  apps/api (containers, Mumbai, autoscaled 2..N)
                                    |
        +------------------+--------+---------+--------------------+
        |                  |                  |                    |
   PostgreSQL (Mumbai)  Redis/Valkey      Object storage        apps/worker (containers, Mumbai, 1..N
   PITR, pooler,        (noeviction,      quarantine /          per queue group; ffmpeg, ClamAV,
   daily snapshots      persistence)      originals /           sharp sidecar-free image)
                                          derivatives
        |
   Off-account encrypted logical backups (weekly) -> separate provider/account bucket
                                    |
          External: Razorpay, WhatsApp Cloud API (R2), SMS DLT provider (R2), email (Resend/SES),
          AI provider (Claude), video (Cloudflare Stream or Mux), Search Console
                                    |
          Observability: OpenTelemetry collector -> traces / metrics / logs backend (Grafana Cloud or Axiom)
```

## 2. Components and choices (option A)

| Layer | Recommended | Acceptable alternatives | Constraints to verify at provisioning |
|---|---|---|---|
| Edge, CDN, WAF, DNS | Cloudflare (Pro or Business plan per zone) | none (single edge vendor) | WAF managed rules on; bot fight mode off for the guest domain if it blocks WebViews (test on devices) |
| web / admin hosting | Vercel with function region pinned to Mumbai | Cloudflare Workers via OpenNext; containers on the api platform | Next.js 16 feature support; function region co-located with the API |
| api / worker containers | A container platform **with a Mumbai region**: Google Cloud Run (`asia-south1`), Fly.io (`bom`), AWS App Runner / ECS (`ap-south-1`) | none | **The platform must offer an India region.** Render and Railway did not list a Mumbai region at the time of writing (verify). Worker needs ≥ 2 GB RAM per instance with ClamAV signatures loaded. |
| PostgreSQL | Supabase (Mumbai, `ap-south-1`) with PITR add-on, or managed Postgres on the chosen cloud in Mumbai | Neon only if an India region is available | **PITR archive interval must meet RPO ≤ 1 min for financial data (NFR-RC-01)**; confirm the provider's WAL archiving granularity before choosing. Connection pooler in transaction mode; RLS session settings use `SET LOCAL` inside transactions (ADR-005). |
| Redis-compatible | A fixed-capacity managed Redis/Valkey in Mumbai (e.g. Aiven for Valkey, Redis Cloud, or the cloud's managed Redis) | Upstash fixed plan | BullMQ needs `maxmemory-policy noeviction` and persistence (AOF). **Avoid per-command pricing**, because BullMQ polling makes it expensive. |
| Object storage | Cloudflare R2 (zero egress) | S3 `ap-south-1` | R2 has no India jurisdiction option; media is personal data (allowed cross-border under DPDP unless a country is notified). Payment data must **not** be stored in R2. |
| Video | Cloudflare Stream or Mux, signed playback | ffmpeg workers + HLS on R2 | Per-minute cost in the cost model; signed URL TTL ≤ 5 min (ADR-010) |
| Secrets | Doppler or Infisical as the source of truth, synced to each runtime | Cloud secret manager | Versioned keys with key IDs for the token-encryption key (ADR-002); no secrets in images or build logs |
| Email | Resend or Amazon SES (Mumbai) | none | SPF, DKIM, DMARC on separate transactional and invitation subdomains (ADR-006) |
| Observability | Grafana Cloud (Tempo, Mimir, Loki) or Axiom, fed by an OpenTelemetry collector | Better Stack | Log retention tiers that meet DPDP's 1-year processing-log rule cheaply (see `OBSERVABILITY.md` §6) |
| Error tracking | Sentry (with release tagging and private source maps) | none | PII scrubbing on |

## 3. Regions and data residency

- **Primary region: Mumbai** for compute, database, Redis, logs and backups of payment-related records.
- **Payment data** (order, payment and refund records with provider references) stays in India: database plus backups in India regions. The card data itself is never held, because it is tokenised by Razorpay (T-007 §10).
- **DR region:** a second Indian region (Hyderabad, where the provider offers it) for off-account backups and an option-B warm standby. Cross-border backup copies are not used for payment data.

## 4. Networking and TLS

- All public hostnames are proxied by Cloudflare: TLS 1.2+ minimum (1.3 preferred), HSTS with preload once stable, Always-Use-HTTPS.
- **Origin protection.** The API and Next.js origins accept traffic only from Cloudflare: authenticated origin pulls or mTLS, or IP allow-listing plus a secret header. Origins are not reachable directly.
- **Internal calls.** web/admin → api over HTTPS with a short-lived signed service token plus the forwarded user session. api → database, Redis and object storage over TLS on private networking where the platform supports it.
- **Trusted client IP.** The API reads the client IP only from `CF-Connecting-IP`, and only when the request came through Cloudflare. It never reads raw `X-Forwarded-For` (fix for S-5).
- **Staff portal.** `admin.<domain>` sits behind Cloudflare Access (Zero Trust) in addition to the application MFA (ADR-014). `partners.<domain>` is not behind Access.
- **Guest domain.** A separate registrable domain or subdomain for guest invitations (OD-11; Bible §13). Its own CSP. No cookies from the main site.
- **Egress.** Workers call only allow-listed provider hosts (configuration list). Outbound is logged.

## 5. Secrets and keys

| Secret | Store | Rotation |
|---|---|---|
| Database credentials | Secrets manager → runtime env | 90 days; dual-user rotation |
| Session and auth secrets (Better Auth) | Secrets manager | 180 days; overlap window |
| Token-encryption keys (`kid`-versioned, ADR-002) | Secrets manager; option B: KMS envelope | New `kid` yearly or on suspicion; old keys kept for decryption, with lazy re-encryption |
| Razorpay key secret, webhook secret | Secrets manager | Webhook secret rotated with an overlap (keep the old one for retries, T-007 §10) |
| Provider API keys (AI, email, WhatsApp, video) | Secrets manager | 180 days or on staff change |
| CI deploy credentials | OIDC federation from GitHub Actions (no long-lived keys) | n/a |

## 6. Infrastructure as code layout

Terraform / OpenTofu, with remote state and locking (S3-compatible backend with state locking, or HCP Terraform):

```
infra/
  modules/
    dns_edge/            Cloudflare zones, records, WAF rules, rate rules, Access apps
    web_app/             Next.js project (Vercel or OpenNext), env bindings, domains
    container_service/   api and worker services (provider-specific implementation behind one interface)
    postgres/            instance, pooler, PITR, backups, extensions, roles (app, migrator, readonly, rls)
    redis/               instance, persistence, eviction policy
    object_storage/      buckets (quarantine, originals, derivatives, backups, logs-archive), lifecycle, CORS
    video/               Stream or Mux config, signing keys
    secrets/             Doppler/Infisical projects and syncs
    observability/       OpenTelemetry collector config, dashboards-as-code, alert rules
    email/               sending domains, DNS auth records
  envs/
    dev/  staging/  prod/   main.tf, variables, per-environment sizing
  policies/               OPA/conftest checks (no public buckets, TLS required, tags present)
```

Rules:

- Every resource is tagged with environment, owner and cost centre.
- `prod` changes go only through a pull request plus plan review and manual approval in CI.
- Drift is detected by a nightly `plan`.

## 7. Cost model template (per event)

Fill this with real provider prices at provisioning time. **No price below is assumed.** Cost drivers come from `docs/product/BRD.md` CD-01..12, and volumes from NFR WL-03/07/08/09.

| Driver | Unit | Unit cost (₹) | Qty per median event (150 guests) | Qty per p95 event (800 guests) | Cost per median event |
|---|---|---|---|---|---|
| Guest-path requests (shell CDN + guest-view API) | 1k requests | ? | ~0.6 | ~3.2 | = unit × qty |
| API compute | vCPU-hour share | ? | from LT-05 | from LT-05 | |
| Database storage + IOPS | GB-month | ? | ~0.01 | ~0.05 | |
| Analytics events | 1M events stored | ? | ~0.0045 (150 × 30) | ~0.024 | |
| Media storage (R2+) | GB-month × retention months | ? | 300 items × ~4 MB (+ video) | 3,000 items | |
| Video transcode + delivery (R2+) | minutes encoded / viewed | ? | 20% of items | | |
| Email | 1k messages | ? | | | |
| WhatsApp API (R2, opted-in only) | message (utility/marketing) | ? | | | |
| SMS (R2, DLT) | message | ? | | | |
| AI import (10% of events) | 1M tokens or page | ? | | | |
| Payment fees (template purchase) | % of GMV | ? | 1 order | 1 order | |
| Support time | minutes | ? | | | |
| **Total** | | | | | Σ, compared against average revenue per event |

The model lives as a spreadsheet in `docs/devops/cost-model.xlsx` (to be created at provisioning) and is reviewed monthly after launch. It is required before the R1 launch (ADR-013 consequences).

## 8. Path to option B (AWS enterprise)

**Triggers** (ADR-013):

- managed-provider plan limits reached in LT reports or production;
- an enterprise or compliance requirement (SDF designation, residency audit);
- cost per event above target.

**Migration order** (each step reversible, one at a time):

1. Object storage: R2 → S3 `ap-south-1`. Dual-write, then backfill, then switch reads.
2. api and worker containers → ECS Fargate. The same images, behind an ALB; switch with a weighted DNS cutover.
3. Redis → ElastiCache (Valkey). Drain the queues before the switch; rate-limit state is ephemeral.
4. PostgreSQL → RDS Multi-AZ. Logical replication from the old primary, verify row counts and ledger balances, cut over during a low-traffic window with writes paused (< 5 min), and keep the old instance read-only for 7 days.
5. web/admin → CloudFront + Fargate, or stay on Vercel. Optional.
6. KMS envelope encryption for token keys, with a re-encryption job.

Every step has a runbook entry in `docs/operations/RUNBOOKS.md` before it runs.
