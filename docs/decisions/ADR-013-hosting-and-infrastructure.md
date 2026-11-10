# ADR-013: Hosting and infrastructure

- Status: **Accepted** (baseline v1.0, 2026-11-10). Read together with its amendments, which take precedence over the original text.
- Date: 2026-11-08
- Deciders: Agent 12, Agent 02, Agent 10, Agent 00, business owner

## Context

Requirements and constraints:

- Horizontal scale, a CDN-first guest path and high availability for the guest resolver.
- An India-first audience, with payment-related data kept in India.
- Cost discipline before product-market fit.
- No vendor lock-in that makes later moves expensive.
- Docker is not installed on the development machine.
- Supabase and Cloudflare connectors are available to agents in this workspace.

## Decision

**Portable container baseline.** Every deployable (web, admin, api, worker) is a container image built in CI, with 12-factor configuration. State lives only in:

- PostgreSQL;
- a Redis-compatible store;
- S3-compatible object storage.

**Primary region: India (Mumbai).** Cloudflare sits in front of all hostnames for DNS, CDN, WAF, bot management and Turnstile.

Recommended path:

| Layer | Option A: lean managed (recommended for R1-R2) | Option B: AWS enterprise (move when justified) |
|---|---|---|
| web / admin | Vercel or Cloudflare (OpenNext) | ECS Fargate behind ALB + CloudFront |
| api / worker | Fly.io, Render or AWS App Runner (Mumbai) | ECS Fargate services with autoscaling |
| PostgreSQL | Supabase (ap-south-1) or Neon. PITR, pooled connections. | RDS PostgreSQL Multi-AZ + PITR + read replica when measured |
| Redis | Upstash or provider-managed Redis/Valkey | ElastiCache (Valkey) |
| Object storage | Cloudflare R2 (zero egress for media) | S3 + CloudFront |
| Video | Cloudflare Stream or Mux (signed playback) | Same, or MediaConvert + S3 |
| Secrets | Provider secrets + Doppler/Infisical | AWS Secrets Manager + KMS |
| Observability | Grafana Cloud or Axiom/Better Stack (OpenTelemetry) | CloudWatch + Grafana / OpenTelemetry collector |
| IaC | Terraform/OpenTofu | Terraform/OpenTofu |

When to move from A to B:

- sustained load beyond the plan limits of the managed providers;
- enterprise customer or compliance requirements (an SDF designation, data-residency audits);
- unit costs per event exceeding target.

Because every layer is portable (containers, Postgres, Redis protocol, S3 API, OpenTelemetry), the move is operational, not a rewrite.

**Environments:** `dev`, `test` (CI ephemeral), `staging`, `prod`. Each has a separate database, storage buckets, secrets, domains and provider sandbox or live keys. Production data never goes to lower environments; staging uses synthetic seed data.

## Consequences

- Agent 12 writes Terraform modules for option A first, keeping the module interfaces cloud-neutral.
- A cost model per event (storage, transcoding, messaging, AI, payment fees) is produced before R1 launch (BRD CD-01..12).

## Amendment 1 (T-020 review, 2026-11-08)

- **Redis is a critical dependency.** Auth, OTP and money rate limits fail closed when it is down. Requirement: a highly available, persistent Redis/Valkey with the `noeviction` policy and fixed-capacity pricing. A per-command-priced serverless Redis is not the default queue store under BullMQ load.
- **Candidates must be verified before the owner decides OD-20:**
  - a Mumbai region for each component;
  - database PITR that actually meets RPO ≤ 1 minute for financial data;
  - private networking between api, worker, database and Redis.
  Render, Railway and similar providers are listed only once Mumbai availability is confirmed. Fly.io, Google Cloud Run and AWS offer Mumbai.
- **A separate analytics database instance** is required (ADR-012 Amendment 1).

## Amendment 2: hosting research (2026-11-09)

- `docs/devops/HOSTING_COMPARISON.md` corrects this ADR: Fly.io, Neon, Render and Railway have no confirmed India region, and App Runner is closed to new customers.
- The owner asked for a production-grade stack at minimal cost, photos only (no video at launch), and the ability to switch providers later without functional change.
- The proposed minimal stack is **M1** (Cloudflare + Workers via OpenNext + Lightsail Mumbai VM + Lightsail managed Postgres HA + R2 + off-account S3 backups), at about ₹10k/month at launch. Its high-availability variant is under review.
- OD-20 is still pending.

## Amendment 3: production starts near-free (owner decision, 2026-11-09)

- Production starts on Oracle Cloud Always Free (Pay-As-You-Go account, Mumbai/Hyderabad), on one ARM VM with Docker Compose. Cloudflare (Pro recommended) sits in front, with R2 for photos.
- The mandatory safeguards are those in `docs/devops/HOSTING_COMPARISON.md` §9.10.
- **Availability exception accepted by the owner:** until the move to M1-HA, a VM failure can stop RSVP, payments and the dashboard for 1-2 hours; cached guest pages stay up. NFR-AV targets apply from M1-HA onward.
- Upgrade triggers (any one): the first outage over 1 hour, an Oracle capacity or suspension warning, CPU above 60% at peak, guest-view p95 above 120 ms, more than about 1,000 events a month, or the first wedding season.
- The emergency path is pre-built in IaC: paid Oracle shape, second VM plus load balancer, then M1-HA or another platform, without downtime.
