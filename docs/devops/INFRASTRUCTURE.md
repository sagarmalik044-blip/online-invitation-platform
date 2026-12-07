# Infrastructure

| | |
|---|---|
| Owner | Agent 12 |
| Status | Draft v0.2 (T-029, 2026-11-10). Implements ADR-013 Amendment 3 and owner decision OD-20 (final): production starts on the **near-free stage**. Design and evidence: `docs/devops/HOSTING_COMPARISON.md` §9.8-9.10. |
| Principle | Portable by construction (owner rule R-3): multi-arch containers, PostgreSQL, Redis protocol, S3 API, OpenTelemetry, OpenTofu modules with neutral interfaces. Moving to the next stage changes the provider implementation behind a module, never application code. |
| Accepted risk | Until M1-HA, a VM failure stops RSVP, payments, the dashboard and the portals for **1-2 h**; cached guest pages stay up. NFR-AV targets apply from M1-HA onward (ADR-013 A3). |

## 1. Stages

| Stage | Stack | Monthly cost (estimate, before GST) | Source |
|---|---|---|---|
| **NF: near-free (start)** | One Oracle Cloud Always Free Ampere A1 VM (ARM) running Docker Compose, behind Cloudflare Pro + Tunnel; R2 for photos; pgBackRest to two India repositories | ≈ ₹3k (≈ $32: Cloudflare Pro $25 + ≈ $6-7 usage) | HOSTING_COMPARISON §9.10.5 |
| NF+1: paid Oracle shape | The same VM resized above the Always Free limits (Pay-As-You-Go billing) | NF + per-hour A1 charges (price: ?) | §9.10.6, ADR-013 A3 |
| NF+2: second VM + load balancer | A second app VM behind Cloudflare Load Balancing; Postgres and Valkey stay on VM 1 (optional streaming standby on VM 2) | NF+1 + VM 2 (?) + Cloudflare LB $5 | ADR-013 A3, §9.8.2 |
| M1-HA (+ warm DR) | Lightsail Mumbai: 2 VMs in 2 AZs, managed Postgres HA, ElastiCache Multi-AZ, Cloudflare LB, warm DR in DigitalOcean Bangalore | $280 · ₹26.6k at Launch | §9.8 |
| Scale | Lean managed (option A) or AWS (option B) | §3.3 | §9.9.3 |

Staging and test environments are described in `ENVIRONMENTS.md`. The upgrade triggers are in §8.

## 2. Near-free topology

```
                                Users (India-first)
                                        |
      Cloudflare: DNS, CDN, WAF (Pro: OWASP + managed rulesets), rate rules, Turnstile, Access, Cache Rules
   +---------------------+---------------------------+-------------------------+-------------------------------+
   | invitationhub.store | invite.invitationhub.store | admin.invitationhub.site | partners.invitationhub.site   |
   | (www. redirects)    | guest pages, no cookies    | + Cloudflare Access      | (no Access; app MFA)          |
   +----------+----------+-------------+-------------+------------+------------+---------------+---------------+
              |                        |                          |                            |
              |      api.invitationhub.store (provider webhooks only)       media.invitationhub.store
              |                        |                                     -> R2 (signed URLs only)
              +------------------------+----- Cloudflare Tunnel (outbound-only; no open ports) ------+
                                                         |
   +-----------------------------------------------------v--------------------------------------------------+
   | Oracle Cloud Always Free, Ampere A1 (arm64), 2 OCPU / 12 GB, 200 GB block, home region Mumbai or       |
   | Hyderabad, Pay-As-You-Go tenancy.  Docker Compose:                                                      |
   |                                                                                                         |
   |  cloudflared -> Caddy (or nginx): host routing + blue/green upstream switch                             |
   |       |-> web    (apps/web, Next.js on Node: invitationhub.store + invite.invitationhub.store)           |
   |       |-> admin  (apps/admin, Next.js on Node: admin. + partners.)                                      |
   |       |-> api    (apps/api, Hono on Node)                                                               |
   |  worker (apps/worker; BullMQ; image scan + derivatives; CPU-capped)                                     |
   |  valkey (AOF everysec, noeviction)     postgres (PG 17, OLTP)     analytics-db (PG 17, ADR-012 A1)      |
   |  pgbackrest (async WAL push)           otel-collector             node / postgres / valkey exporters    |
   +----------------------------------+---------------------------------------------+------------------------+
                                      |                                             |
          pgBackRest repo1: OCI Object Storage (home region)       pgBackRest repo2: S3 ap-south-1
          encrypted, same tenancy, own compartment + IAM            encrypted, SEPARATE AWS account
                                      |
   External: Cashfree (primary), Razorpay (secondary, warm), PayU (optional, signed 0% quote only),
             payout provider, Amazon SES Mumbai (email), AI provider (transliteration, image classifier),
             CSAM hash-list provider ⚖, Facebook Login, UPI name-verification provider
   Observability: OTLP -> Grafana Cloud Free; Sentry Developer; Better Stack Free (monitors, status page)
```

**Guest pages during a VM outage.** The accepted risk relies on Cloudflare serving guest pages from cache (`stale-if-error`) while the origin is unreachable. Two items must be closed before go-live (`RELEASE_PROCESS.md` §9):

1. **Cache scope.** ADR-002 Amendment 1 keeps per-token URLs out of the CDN cache in R1 (shell cached server-side). A server-side cache on the VM does not survive the VM. Agent 02 and Agent 00 must either allow CDN caching of the guest-agnostic shell under the guest URL, or bring the ADR-002 edge resolver forward. Until then, "cached guest pages stay up" is not guaranteed.
2. **Serve-stale behaviour** with an unreachable origin (Tunnel down) is unconfirmed (?), and is tested in LT-NF-6 (`docs/testing/PERFORMANCE_AND_LOAD_TESTS.md`).

## 3. Components (near-free stage)

| Layer | Choice | Limits and settings | Constraints to verify |
|---|---|---|---|
| Edge, DNS, WAF | Cloudflare **Pro** on `invitationhub.store`; Free on `invitationhub.site` (staff and partner portals, with Access on `admin.`) | OWASP + managed rulesets, 2 rate rules, Turnstile, Cache Rules (static, ISR, guest shell) | Bot settings must not challenge WhatsApp, Instagram, Facebook or Telegram WebViews on `invite.` (device tests). AI-crawler rules follow the admin toggle (§5). |
| Origin connectivity | Cloudflare Tunnel (`cloudflared`), outbound-only | Two connector replicas on the VM | Tunnel credentials in Doppler; rotated on suspected leak or after a rebuild that cannot fence the old VM (RB-11) |
| Compute | Oracle Always Free **Ampere A1**, 2 OCPU / 12 GB, in the tenancy **home region** | Always Free: 1,500 OCPU-h and 9,000 GB-h a month, 200 GB block, 10 TB egress [§9.10.2] | Home region is fixed at signup. Recommendation: **Hyderabad**, so the S3 repo and the Lightsail fallback (Mumbai) sit in another city; Mumbai is also acceptable (OD-20). "Out of host capacity" can block a rebuild (fallback in RB-11). |
| OS | Ubuntu 24.04 LTS (arm64), Docker CE + Compose plugin, unattended security upgrades | Kernel reboots in a planned 03:00 IST window (not on peak dates); guest pages served from cache during the reboot | Oracle Linux with Ksplice avoids reboots but Docker support there needs checking (?) |
| Reverse proxy | **Caddy** (or nginx) behind `cloudflared` | Routes hostnames to web, admin and api; switches blue/green upstreams for deploys (`CI_CD.md` §7); serves the maintenance page | Weighted upstreams for canary (nginx `weight`, Caddy `weighted_round_robin`: version ?) |
| Web and admin | Next.js on Node (two images: `web`, `admin`) | Full SSR on the VM; no Vercel, no Workers at this stage | Same images run on Lightsail (amd64) |
| API, worker | `api`, `worker` images | Worker `cpus: 0.75`, concurrency 1 for CPU-heavy queues (image scan, derivatives) so the API p95 stays ≤ 150 ms [§9.10.3] | |
| Queue and cache | Valkey 8 in Compose | `maxmemory 400mb`, `maxmemory-policy noeviction`, AOF `everysec` on the data volume | Auth and money endpoints fail closed when Valkey is down (ADR-013 A1) |
| OLTP database | **Postgres 17** in Compose, self-managed | `wal_level = logical` from day one (needed for the zero-downtime M1-HA move, avoids a later restart); `archive_timeout = 30s` (OD-25); pgBackRest | Full design in `docs/operations/BACKUP_AND_DR.md` §3 |
| Analytics database | Second Postgres 17 instance in Compose (ADR-012 Amendment 1) | Raw events 13 months (L-23 default), rollups | Nightly logical backup only (C4: loss of ≤ 24 h tolerated) |
| Photos | Cloudflare **R2** behind `media.invitationhub.store`, signed short-lived URLs (ADR-010) | Buckets: `quarantine`, `originals`, `derivatives`, `preservation-vault` | R2 has no India jurisdiction. Photos are personal data (cross-border allowed under DPDP unless notified); **payment data never goes to R2.** Photos only (OD-13); no video pipeline. |
| Backups | pgBackRest to repo1 (OCI Object Storage, home region) and repo2 (S3 `ap-south-1`, separate AWS account) | Both encrypted; nightly restore test | Not R2 and not Backblaze B2: no India location [§9.10.1] |
| Email | Amazon SES Mumbai (production access approved, up to 96 h) | Separate sending subdomains for transactional and invitation mail (ADR-006); SPF, DKIM, DMARC | |
| Secrets | Doppler (free: 3 users, 4 environments) | Synced to the VM at boot and deploy; never in images, compose files or logs | |
| Observability | OpenTelemetry collector on the VM → Grafana Cloud Free; Sentry Developer; Better Stack Free | `OBSERVABILITY.md` | Free-tier retention is 14 days |

**Memory budget (container limits, 12 GB VM):**

| Container | Memory | CPU cap |
|---|---|---|
| postgres (OLTP) | 3.0 GB | none (priority) |
| analytics-db | 1.0 GB | 0.5 |
| web | 0.75 GB | 1.0 |
| admin | 0.75 GB | 0.5 |
| api | 1.0 GB | 1.0 |
| worker (+ ClamAV signatures) | 2.5 GB (?) | **0.75 (hard)** |
| valkey | 0.5 GB | 0.25 |
| cloudflared ×2, Caddy, otel-collector, exporters, pgbackrest | 0.6 GB | 0.5 |
| **Total** | **≈ 10.1 GB** | |

This leaves about 1.9 GB for the OS, the second colour during a deploy (one app at a time, `CI_CD.md` §7) and the nightly restore test (capped at 1.5 GB, `BACKUP_AND_DR.md` §4). HOSTING_COMPARISON §9.10.3 estimated 9 GB without the analytics database. The memory trigger in §8 is measured on **available** memory (`MemAvailable`), not on the sum of limits.

**Disk:** 200 GB Always Free block storage = boot volume (50 GB) + data volume (150 GB) for Postgres, analytics, Valkey AOF, the pgBackRest spool and the restore-test scratch area. Alerts at 70% and 85% (AL-28).

## 4. Regions and data residency

- **Compute, database, Valkey and backups stay in India:** the Oracle home region (Mumbai or Hyderabad), OCI Object Storage in the same region, and S3 `ap-south-1`.
- **Payment data** (orders, payments, refunds, payouts with provider references, influencer verification evidence) stays in India: the database and both backup repositories. Card data is never held; it stays with the gateways.
- **Restore tests and drills run in India** (on the VM, or on a temporary VM in Mumbai). They never run on CI runners outside India, because a restored database holds production personal and payment data.
- **Photos** sit in R2 (no India jurisdiction, see §3). The nightly copy of originals goes to S3 `ap-south-1` (B5 in `BACKUP_AND_DR.md`).
- **Logs** are archived to OCI Object Storage in the home region (13 months, `OBSERVABILITY.md` §6).
- **Container images** are stored in GHCR. They contain no data.

## 5. Networking, access and TLS

- **Origin lockdown.** The VM has **no open inbound ports**: the OCI security list and the host firewall deny all inbound traffic, including SSH. All traffic arrives through Cloudflare Tunnel.
- **Operator access.** SSH only through Cloudflare Access (short-lived certificates, MFA, owner + one person). The `deploy` user has a forced command that can only run `deploy.sh` (`CI_CD.md` §7). The OCI and AWS consoles require MFA; two admins on every account (owner + one person) with a sealed break-glass procedure.
- **TLS.** Cloudflare edge certificates; TLS 1.2+ (1.3 preferred), HSTS with preload once stable, Always-Use-HTTPS. Tunnel traffic is encrypted to the edge. Staging uses flat hostnames so Universal SSL covers them (`ENVIRONMENTS.md` §1).
- **Trusted client IP.** The API reads the client IP only from `CF-Connecting-IP` on requests that arrived through the Tunnel. It never reads raw `X-Forwarded-For`.
- **Hostnames and cookies** (ADR-002 Amendment 4): session cookies use the `__Host-` prefix; `invite.invitationhub.store`, `api.` and `media.` set no cookies. `admin.invitationhub.site` sits behind Cloudflare Access plus application MFA. `partners.invitationhub.site` is not behind Access.
- **Webhooks.** `api.invitationhub.store` accepts only the webhook paths of the endpoint catalogue (`/v1/webhooks/payments/{provider}`, `/v1/webhooks/payouts/{provider}`, `/v1/webhooks/email/{provider}`); everything else returns 404 at the edge. Signatures are verified per gateway.
- **AI crawlers (L-21).** When the admin toggle is on, marketing pages on `invitationhub.store` allow AI crawlers (robots.txt, `llms.txt`); `invite.`, dashboard, studio, checkout and the portals always send `X-Robots-Tag: noindex` and are disallowed. The Cloudflare AI-bot setting is managed in IaC and must agree with the toggle: an edge rule blocks AI crawlers on non-marketing paths at all times.
- **Egress.** The worker and API call only allow-listed provider hosts (configuration list). Outbound calls are logged.
- **Internal traffic.** Containers talk over a private Compose network; Postgres, Valkey and the analytics database have no published ports. At NF+2, VM 2 reaches VM 1 over the private VCN subnet with TLS, and the security list allows only VM 2.

## 6. Secrets and keys

| Secret | Store | Rotation |
|---|---|---|
| Database roles (`app`, `migrator`, `readonly`, `rls`) | Doppler → VM env at deploy | 90 days; dual-user rotation |
| Session and auth secrets (Better Auth) | Doppler | 180 days; overlap window |
| Token-encryption keys (`kid`-versioned, ADR-002) | Doppler; sealed offline copy | New `kid` yearly or on suspicion (RB-06) |
| Gateway keys and webhook secrets: Cashfree, Razorpay, PayU (only when enabled) | Doppler (`provider_configs` holds references, not secrets) | Webhook secrets rotated with an overlap window; live keys exist only in production |
| Payout provider, UPI name-verification and PAN/bank verification credentials | Doppler | 180 days or on staff change |
| Facebook Login app secret, Turnstile secret keys | Doppler | 180 days |
| pgBackRest `repo1-cipher-pass`, `repo2-cipher-pass` (**different** passphrases) | Doppler + sealed offline copy (two-person) | Only with a new stanza; never lost (see `BACKUP_AND_DR.md` §3) |
| OCI Object Storage key for repo1; AWS IAM key for repo2 | Doppler; each scoped to its bucket only | 90 days |
| Cloudflare Tunnel credentials; Cloudflare API tokens (scoped per zone and purpose) | Doppler | On suspicion, and after any unfenced rebuild |
| CI → VM deploy (Cloudflare Access service token for the `deploy` user) | GitHub environment `production` secret (reviewers required) | 90 days |
| CI → cloud (OCI, AWS, Cloudflare) for IaC | OIDC federation where the provider supports it; otherwise scoped tokens in the `infra` environment | 90 days |

## 7. Infrastructure as code

OpenTofu with remote state (a dedicated S3 `ap-south-1` state bucket, lockfile locking, client-side state encryption). The same module interfaces serve every stage; only the implementation changes.

```
infra/
  modules/
    dns_edge/          Cloudflare zones, records, WAF, rate rules, Cache Rules, Access apps, AI-crawler rules
    tunnel/            Cloudflare Tunnel, ingress rules, connector credentials
    vm_host/           impl: oci_a1 | lightsail_vm   (shape, volumes, security list, cloud-init)
    compose_stack/     compose files, Caddy config, container limits, systemd units, deploy.sh
    postgres_selfhost/ PG 17 config, roles, pgBackRest stanza, restore-test job
    backup_repos/      impl: oci_bucket (repo1, logs archive) | s3_bucket (repo2, separate account)
    object_storage/    R2 buckets, lifecycle, CORS, custom domain
    load_balancer/     Cloudflare Load Balancing pools and monitors (disabled until NF+2)
    secrets/           Doppler projects and service tokens
    observability/     collector config, dashboards and alert rules as code, Better Stack monitors
    email/             SES identities, DNS authentication records
  envs/
    staging/                 free tiers (ENVIRONMENTS.md)
    prod/                    near-free on Oracle (current)
    prod-rebuild-lightsail/  pre-built fallback: Lightsail Mumbai VM (amd64), same compose_stack
    prod-recovery/           isolated recovery environment for PITR drills and clean-room recovery
    m1ha/                    pre-built M1-HA (Lightsail HA PG, ElastiCache, 2 VMs, Cloudflare LB)
  policies/                  conftest checks (no public buckets, no open ingress, TLS required, tags present)
```

**Rules:**

- Every resource is tagged with environment, owner and cost centre.
- `prod` changes go only through a pull request with plan review and manual approval (`CI_CD.md` §1, `infra.yml`).
- Drift is detected by a nightly `plan` against `prod` and `prod-rebuild-lightsail`.
- **Rebuildability is drilled:** a timed rebuild from zero on Oracle and on Lightsail every quarter, and before go-live (`BACKUP_AND_DR.md` §4). The emergency paths (NF+1, NF+2, M1-HA) are written and `plan`-clean before go-live (ADR-013 A3).
- Oracle tenancy: Pay-As-You-Go with budget alerts at ₹1 (safeguard 1, §9.10.6).

## 8. Upgrade path and triggers

**From NF to M1-HA (any one trigger; ADR-013 A3, HOSTING_COMPARISON §9.10.7):**

| Trigger | Measured by |
|---|---|
| First outage longer than 1 h | Incident record (RB-11) |
| Any Oracle capacity, idle-reclamation or suspension notice | AL-30 |
| Peak CPU p95 > 60% | AL-28 |
| Available memory < 20% (memory used > 80%) | AL-28 |
| Disk > 70% | AL-28 |
| Guest-view p95 > 120 ms | SLO dashboard |
| LT-NF cannot reach the design rate (125 opens/s) | `PERFORMANCE_AND_LOAD_TESTS.md` §3a |
| More than about 1,000 events a month, or the first wedding peak season | Business KPI dashboard |
| Any need for a second VM | Capacity review |

AL-31 opens an owner ticket when a trigger holds. Provider moves are one-way-door items and need owner approval (R-4).

**Moves (each reversible, guest pages unaffected):**

1. **NF+1, paid Oracle shape (emergency, hours).** Resize the A1 instance above the free limits (for example 4 OCPU / 24 GB). The resize needs a reboot of a few minutes (?); guest pages serve from cache. Container limits are raised through the Compose overlay. Runbook RB-12 (a).
2. **NF+2, second VM + load balancer (emergency, about a day).** VM 2 (app profile: web, admin, api, worker consumers) with its own Tunnel connector, both origins in a Cloudflare Load Balancing pool with `/ready` health checks. Optional Postgres streaming standby on VM 2 with manual promotion. Postgres and Valkey writes still depend on VM 1. Runbook RB-12 (b).
3. **M1-HA (planned, days).** Build `envs/m1ha` with IaC; logical replication from the self-managed PG 17 to the target (Lightsail lists PG ≤ 16 only, so RDS PG 17 is the safer target, ?); drain and repoint Valkey; add the new origins to the Cloudflare LB pool and shift traffic by weight; R2 does not move; keep the Oracle VM as a cold spare. Runbook RB-12 (c), HOSTING_COMPARISON §6.4.
4. **Growth and Scale.** M1-HA Growth sizing when the Stage 1 triggers in §9.9.3 hold; lean managed (A) or AWS (B) when the Stage 2 triggers hold. Same images, same module interfaces.

## 9. Cost model template (per event)

Fill with real provider prices at provisioning. **No price below is assumed.** Fixed monthly costs for the near-free stage are in HOSTING_COMPARISON §9.10.5 (≈ ₹3k with Cloudflare Pro). Cost drivers come from `docs/product/BRD.md` CD-01..12, volumes from NFR WL-03/07/08/09.

| Driver | Unit | Unit cost (₹) | Qty per median event (150 guests) | Qty per p95 event (800 guests) | Cost per median event |
|---|---|---|---|---|---|
| Guest-path origin requests (guest-view, RSVP, beacons) | 1k requests | ? (inside the VM at NF) | ~0.45 | ~2.4 | = unit × qty |
| VM share (NF: fixed; later stages: compute) | event-month | ? | 1 | 1 | |
| Database storage | GB-month | ? | ~0.01 | ~0.05 | |
| Backup storage and requests (OCI + S3) | GB-month / 1k requests | ? | | | |
| Analytics events | 1M events stored | ? | ~0.0045 (150 × 30) | ~0.024 | |
| Photo storage (R2 + S3 originals copy) | GB-month × retention months | ? | 300 items × ~4 MB | 3,000 items | |
| Upload scan (image classifier) and transliteration (AI) | 1k images / 1k names | ? | 300 / 150 | 3,000 / 800 | |
| Email (SES) | 1k messages | ? | | | |
| Gateway fees (template or photo-download order) | % of GMV, per gateway | ? | 1 order | 1 order | |
| UPI name verification (shagun payee) | per check | ? | 1 | 1 | |
| Support time | minutes | ? | | | |
| **Total** | | | | | Σ, compared against average revenue per event |

Influencer payout transfer fees (₹3-5) are deducted from the influencer's payout (L-13) and are not a platform cost. Video, platform WhatsApp messages and SMS are not built at launch and have no line here.

The model lives in `docs/devops/cost-model.xlsx` (created at provisioning) and is reviewed monthly after launch. It is required before go-live (ADR-013 consequences).
