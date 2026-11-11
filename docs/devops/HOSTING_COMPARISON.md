# Hosting Comparison

| | |
|---|---|
| Owner | Agent 12 (DevOps, Infrastructure & Performance) |
| Status | Research input for owner decision OD-20 and ADR-013. **Not a decision.** |
| Verified | 2026-11-09, against the pages in §10. List USD, on-demand, before 18% GST. |
| Update | Owner feedback on 2026-11-09: the lean stack is too expensive for launch. **§9 (G) adds a minimal-cost production stack and replaces §7.1 as the launch recommendation.** §9.8 adds M1-HA (no single point of failure inside the region) and DR options. §9.9 adds the owner-approved staged path: a free testing stack, the go-live gate, then Launch, Growth and Scale. §9.10 assesses near-free production on Oracle Always Free. |
| FX | ₹95 = $1 (assumption; last dated close ₹95.46 on 25 Aug 2026 [S38]). |

> **Orchestrator note (2026-11-10):** per ADR-012 Amendment 2, the near-free VM also runs a separate analytics Postgres database (same server, separate database and role). Size the VM memory budget for it.

| Confidence | **H** official page read today · **M** official but partial, or third party derived from the AWS price list · **L** our estimate · **?** unknown: confirm with vendor |

## 0. Short answer

1. **Updated:** launch on the **minimal stack M1** in §9: Lightsail Mumbai, managed HA Postgres, Workers, R2. It costs about **₹10k ($105) a month at Launch and ₹45k ($473) at Growth**. Option A (lean managed, §7.1, about ₹48-60k a month) becomes the first upgrade target.
2. **Do not start on Firebase**: it cannot hold the ledger safely (§4). **Do not use Supabase as the whole backend**: its Auth, Storage and Edge Functions lock you in (§5). Use it only as Postgres.
3. **AWS costs about the same for the core platform** (§3.3), but needs ops skills the team lacks today. Move when a trigger in §7.3 fires.
4. **Changing provider later is an operations project, not a rewrite**, if the §6 rules are enforced in CI. Guests see no downtime. Host and payment writes pause once, for 2-5 minutes.
5. **No candidate meets "PITR RPO ≤ 1 min" with PITR alone.** Worst cases: Supabase 2 min, RDS 5 min, Aiven 5 min. The ledger needs the journal in §6.3 (or Aurora later). The owner must approve rewording NFR-RC-01.

## 1. Findings that change ADR-013

| ADR-013 assumption | Finding | Conf. | Src |
|---|---|---|---|
| Fly.io offers Mumbai | The current regions page lists 17 regions and no `bom`. 2025 forum posts showed restricted deploys there. | M, ? | S11 |
| AWS App Runner is an option | Closed to new customers since 30 Apr 2026. AWS points to ECS Express Mode. | H | S16, S17 |
| Neon, Render, Railway | None has an India region. | H | S10, S12, S13 |
| Supabase PITR meets RPO ≤ 1 min | WAL is archived every 2 min, and the stated worst-case RPO is 2 min. | H | S2 |
| Supabase is highly available | No automatic failover in GA. Replicas are a warm standby. Multigres is a private alpha. An uptime SLA comes only with Enterprise. | H | S7, S1 |
| ElastiCache has no persistence | Valkey durability (synchronous Multi-AZ log) since Jun 2026. Needs Valkey 9.0+, node-based clusters. | H | S22 |
| Cloud Run can run the worker | Yes, as a worker pool. Worker pools **do not autoscale**: you set the instance count. | H | S15 |
| Versioned media (NFR-RC-03) | R2 has no bucket versioning or object lock. Supabase Storage has no versioning. | H | S26, S9 |

## 2. Option table (A)

| Option | Mumbai per component | Postgres | PITR / achievable RPO | HA Redis | Long-running worker | Lock-in | India residency | Free tier | Ops effort |
|---|---|---|---|---|---|---|---|---|---|
| **A. Lean managed** | Vercel `bom1` functions [S35]. Cloud Run `asia-south1` [S14]. Supabase `ap-south-1` [S4]. Aiven Mumbai [S33]. R2: no India. | Yes | 2 min worst case [S2]; async replica: seconds (?) | Aiven Business, 2-node HA [S33]. Upstash HA needs a +$200 Prod Pack [S32]. | Cloud Run worker pool [S15] | Low with §6 | Data and compute in Mumbai. R2 has no India jurisdiction [S25], so no payment data in R2. | Vercel Hobby is non-commercial [S35]. Supabase Free pauses after 1 week [S1]. | Low to medium: 5-6 vendors |
| **B. AWS from the start** | All in `ap-south-1` [S18] | RDS or Aurora | RDS: logs every 5 min [S19]. Multi-AZ sync standby: RPO 0 on zone loss. Aurora: continuous logs [S20]. | ElastiCache Valkey, sync durability [S22] | ECS service | Low to medium | All in India. DR in Hyderabad. | Free Tier: ? | High: VPC, NAT, IAM, ALB |
| **C1. Supabase full backend** | Database `ap-south-1`. Edge Function region: ? | Yes | As A | None (pgmq means rewriting the jobs) | Edge Functions: 400 s wall, 2 s CPU [S6]. A container is still needed. | Medium to high | Storage region: ? | 500 MB, 2 projects [S1] | Low |
| **C2. Firebase** | Firestore, Functions and Storage in `asia-south1` [S36]. Auth location not selectable (?). | No (NoSQL). Data Connect adds Cloud SQL [S36]. | 1-min PITR, 7 days [S36] | None | Functions: 60 min HTTP, 9 min event [S36] | Very high | Auth: ? | 50k reads and 20k writes a day [S36] | Low infra, high app effort |
| C3. Appwrite | No India region; Bangalore "coming soon" [S37] | No direct Postgres (?) | ? | none | Functions | High | Fails | Free plan | **Excluded** |
| C4. Neon + Vercel | Neon: no India region [S10] | Yes | n/a | n/a | n/a | Low | Fails | n/a | **Excluded** |

## 3. Monthly cost estimates (B)

All figures in this section are **estimates** for production infrastructure only.

### 3.1 Assumptions

| Driver | Launch | Growth | Scale |
|---|---|---|---|
| Events and opens (brief) | 5k, 150k | 50k, 1.5M | 500k, 15M |
| Media stored (brief) | 200 GB | 2 TB | 20 TB |
| Per open | 1.5 MB of images, 30 CDN requests, 0.5 min of video at about 15 MB/min | same | same |
| Video: 1 new min per event, kept 2 months | 10k stored, 75k delivered | 100k, 750k | 1M, 7.5M |
| Object writes and origin reads | 0.5M, 1.5M | 5M, 15M | 50M, 150M |
| Database: primary, analytics | 10 GB, 20 GB | 200 GB, 500 GB | 1 TB, 2 TB |
| API, average instances (vCPU/GB) | 2 × 1/2 | 4 × 2/4 | 15 × 2/4 |
| Worker instances (vCPU/GB) | 1 × 1/2 | 3 × 2/4 | 10 × 2/4 |

The instance counts are placeholders until load tests LT-01 and LT-05 run.

**Excluded:** staging and dev (add 25-40%), observability, email, WhatsApp and SMS, AI, payment fees, support plans and GST.

### 3.2 Unit prices used

| Item | Rate | Src | Conf. |
|---|---|---|---|
| Cloud Run, Tier 1, instance-based | $0.000018/vCPU-s, $0.000002/GiB-s (= **$47.30 per vCPU-month**) | S14 | M (page did not render) |
| Fargate ARM, Mumbai | $0.02383/vCPU-h, $0.00261/GB-h (= **$17.40 per vCPU-month**) | S18 | H |
| Supabase | Pro $25 (incl. $10 credit). Compute: Small $15, Large $110, XL $210, 2XL $410. PITR 7 d $100, 14 d $200. Disk $0.125/GB. Egress $0.09/GB over 250 GB. Team $599. | S1, S3, S5 | H |
| RDS PG, Mumbai, single-AZ per month | t4g.medium $61, m7g.large $175, r7g.xlarge $397. Multi-AZ ≈ 2×. gp3 assumed $0.131/GB. | S21 | M (gp3: L) |
| ElastiCache Valkey, Mumbai | t4g.medium $0.0648/h. m7g.large $0.1312/h + $0.0236 sync durability. r7g.xlarge $0.3592/h + $0.0647. | S18 | H |
| Aiven Valkey Business | From $70/month. Larger sizes not published. | S33 | H / ? |
| Upstash fixed (cross-check) | 1 GB $20, 5 GB $100, 10 GB $200, + $200 Prod Pack | S32 | H |
| R2 Standard | $0.015/GB-month. Class A $4.50/M, Class B $0.36/M. Egress free. | S24 | H |
| S3 and CloudFront, India | S3 $0.025/GB-month. CloudFront $0.109/GB for the first 10 TB, then $0.085 and $0.082. Flat-rate plans $15-$1,000+. | S18, S23 | H |
| ALB and NAT | ALB $0.0239/h + LCUs (assumed $0.008/h). NAT estimated at $90-300 a month. | S18 | H / L |
| Cloudflare | Pro $25 per zone, Business $250 (monthly billing). Workers $5. | S29, S28 | M |
| Vercel Pro `bom1` | $20/seat with 1 TB included. Then $0.20/GB, $0.14/h Active CPU. | S35 | H |
| Video | Stream: $5 per 1k min stored, $1 per 1k delivered. Mux: storage $0.003/min-month, delivery $0.001/min after 100k free. MediaConvert HD: $0.015 per output min × 3 renditions. | S27, S31, S18 | H |

### 3.3 Results (estimates)

| Option | Launch | Growth | Scale |
|---|---|---|---|
| **A core** (no video) | $498 · ₹47k | $1,899 · ₹1.8 L | $8,843 · ₹8.4 L |
| **A + Mux** | **$508 · ₹48k** | **$2,829 · ₹2.7 L** | **$19,223 · ₹18.3 L** |
| A + Stream | $623 · ₹59k | $3,149 · ₹3.0 L | $21,343 · ₹20.3 L |
| B core (no video) | $546 · ₹52k | $1,816 · ₹1.7 L | $9,182 · ₹8.7 L |
| B + MediaConvert + CloudFront video | $803 · ₹76k | $5,166 · ₹4.9 L | $41,581 · ₹39.5 L |
| C1 Supabase full + Stream | $507 · ₹48k | $2,738 · ₹2.6 L | $20,155 · ₹19.1 L |
| C2 Firebase core (L) | ~$300 | ~$1,500 + BigQuery | ~$8,500 + video |
| Self-transcoding to HLS on R2, instead of Stream or Mux (L) | +$10 | +$100 | +$900 |

**Core breakdown, Launch / Growth / Scale:**

- **A:**
  - Cloudflare $55 / $55 / $505
  - Vercel $40 / $250 / $1,400
  - Cloud Run $173 / $809 / $2,891
  - Supabase (incl. replica, PITR, analytics project; Team plan at Scale) $157 / $535 / $2,777
  - Aiven $70 / $200? / $700?
  - R2 $3 / $50 / $571
- **B:**
  - Fargate $106 / $424 / $1,739
  - ALB and NAT $119 / $167 / $493
  - RDS Multi-AZ $157 / $643 / $3,037
  - ElastiCache $95 / $226 / $619
  - S3 and CloudFront images $14 / $301 / $2,790

**How to read this:**

- The core platform costs about the same on A and B.
- Cloud Run costs about 2.7× more per vCPU than Fargate ARM.
- **From Growth on, video is the biggest cost.** The cheapest lever is self-transcoding to R2, not changing host. (Cloudflare's CDN terms for video served from R2: ?)

## 4. Firebase and Firestore fit (C)

- **Ledger.** Firestore transactions are atomic. But there are no CHECK, foreign-key or unique constraints, no joins, and no `SUM … GROUP BY` inside a transaction. Balance documents become write hot-spots. Limits: 270 s per transaction, 1 MiB per document [S36]. **Verdict: not suitable as the system of record for a double-entry ledger** (ADR-008).
- **RLS and reporting.** Security Rules cannot express the ADR-005 staff, tenant and analytics policies. GST, payout and reconciliation reports would need BigQuery exports.
- **Prisma does not support Firestore.** The data model and every repository would be redesigned.
- **Data Connect** puts Cloud SQL behind GraphQL [S36]. That gains nothing over plain Postgres.
- **Moving off Firestore later** means a new schema, ETL with ID remapping, a rewritten data layer and a dual run. Estimate: 3-6 months (L).
- **One genuine strength:** minute-granularity PITR. It does not outweigh the rest.

## 5. Supabase fit (D)

| Part | Lock-in | Why | Use? |
|---|---|---|---|
| Postgres 17, PITR, replicas | **Low** | Standard Postgres. Logical replication out is documented [S8]. | **Yes** |
| Supavisor pooler | Low | Postgres wire protocol. `SET LOCAL` works in transaction mode (ADR-005). | Yes |
| Auth | **High** | `auth` schema, Supabase JWTs, `auth.uid()` in policies | **No** (Better Auth, ADR-014) |
| Storage | Medium | S3-compatible, but no versioning or lifecycle [S9]. RLS in the `storage` schema. | No (R2 or S3) |
| Edge Functions | Medium to high | Deno runtime, 400 s / 2 s CPU [S6] | No (Hono API) |
| Realtime, Queues, `supabase-js`/PostgREST | Medium to high | Ties the app to RLS-as-API | Not for core paths |

**Keeping the exit door open:**

1. Use only the app's own schemas. No foreign keys to `auth.*` or `storage.*`.
2. Allow only extensions that RDS also offers, checked in CI (list: ?).
3. Prisma connects through `DATABASE_URL` and `DIRECT_URL`. `@supabase/*` is banned in the api and worker.
4. Run a quarterly **exit drill**: replicate staging into vanilla `postgres:17` and run the test suite.

## 6. Portability plan (E)

### 6.1 Rules

| Layer | Rule | How to switch | CI guard |
|---|---|---|---|
| Compute | OCI images, 12-factor configuration, no platform SDKs | Same image on the new platform, then a weighted origin shift | Build once, promote |
| Postgres | Prisma migrations, allow-listed extensions, RLS via `current_setting('app.*')` | Logical replication (§6.4) | Tests on vanilla `postgres:17` |
| Redis | ioredis, Redis protocol only (no `@upstash/redis`) | Pause BullMQ, drain, repoint, resume | Tests on a `valkey` container |
| Object storage | S3 SDK with a configurable endpoint, signed URLs | Dual-write, rclone backfill, read new with fallback, switch | Tests on MinIO |
| Video | One `VideoProvider` interface | Flag switch, re-encode on demand | Adapter contract tests |
| Telemetry | OpenTelemetry over OTLP to a collector | Change exporter configuration | n/a |
| IaC | OpenTofu modules with neutral interfaces (`INFRASTRUCTURE.md` §6) | New implementation behind the same module | Nightly `plan` |
| Edge | Every hostname proxied by Cloudflare. Clients see only anycast IPs [S30]. | Change the origin, or Load Balancing pools (add-on, health-checked failover [S30]). Client DNS does not change. | n/a |
| Frontend | No Vercel KV, Blob or Queues, and no D1, KV or Durable Objects as a system of record | Redeploy via OpenNext or a container | Lint for banned imports |

### 6.2 Feature flags for cutover

Flags propagate within ≤ 60 s (NFR-OP-04): `db.writePause`, `db.shadowRead`, `storage.writeTo` (dual), `storage.readFrom` (new, then old), `video.provider`, `queue.drain`.

### 6.3 RPO compensating control (financial data)

1. Each ledger posting writes an outbox row in the same transaction.
2. The worker ships outbox batches **every ≤ 30 s** to S3 `ap-south-1` with Object Lock, in a separate account in India.
3. After a restore, replay newer entries. Replay is idempotent by entry ID.
4. Razorpay reconciliation rebuilds orders and payments.

Effective ledger RPO: ≤ 1 min (L; prove it in the NFR-RC-05 drill).

### 6.4 Runbook outline: zero-downtime database migration

1. **Prepare.** Target on the same major version. Matching parameters, extensions and roles. Network path from Supabase (IPv6 or the IPv4 add-on [S8]).
2. **Schema.** Run `prisma migrate deploy` on the target. Freeze DDL, because logical replication does not carry it [S8].
3. **Replica identity.** Every table has a primary key or `REPLICA IDENTITY FULL`.
4. **Replicate.** Publication and slot on the source; subscription with `copy_data = true` on the target. Alert on lag and slot WAL retention.
5. **Verify.** Row counts, ledger invariants (debits equal credits, balance snapshots), hashed samples, 24-48 h of `db.shadowRead`.
6. **Rehearse** twice in staging, timed.
7. **Cut over:**
   1. Turn `db.writePause` on. Host writes return `503 Retry-After`, RSVP writes queue, and guest pages serve from cache.
   2. Wait for lag to reach 0.
   3. Sync sequences, then drop the subscription.
   4. Switch the secret and do a rolling restart.
   5. Run smoke tests, then turn the pause off.

   Target: **2-5 minutes.**
8. **Rollback window.** Keep a reverse subscription or a read-only source for 7 days.
9. **Close.** Enable PITR on the target, run a restore drill, update `RUNBOOKS.md`, decommission the source at 14 days.

## 7. Recommendation (F)

### 7.1 Starting stack

| Layer | Start with | Launch size |
|---|---|---|
| Edge | Cloudflare Pro on both zones: DNS, CDN, WAF, Turnstile | Pro × 2 |
| Frontends | Vercel Pro, functions pinned to `bom1` | 2 seats |
| API | Cloud Run `asia-south1` service, instance-based billing, minimum 2 | 2 × 1 vCPU / 2 GiB |
| Worker | Cloud Run worker pool, fixed count (ClamAV needs ≥ 2 GB) | 1 × 1 vCPU / 2 GiB |
| Postgres | Supabase Pro `ap-south-1`, **Postgres only**: PITR 7 days, 1 read replica, separate analytics project | Small + Small replica, Micro analytics |
| Redis | Aiven for Valkey Business, `google-asia-south1` (HA, fixed price, `noeviction`) | Smallest Business |
| Media | R2, plus a nightly copy of originals to versioned S3 `ap-south-1` | n/a |
| Video | Mux (cheapest published), or Stream to keep one edge vendor. Self-transcode from Growth. | n/a |
| Ledger journal | S3 `ap-south-1` with Object Lock (§6.3) | n/a |

**Alternative:** if Cloud Run to Supabase round-trip time exceeds 5 ms, or compute passes about $1,000 a month, run the same images on **ECS Express Mode** in `ap-south-1` [S17].

**If automatic database failover is required at launch:** use Aiven PostgreSQL Business (HA, from $180, 5-min WAL [S33]) or RDS Multi-AZ.

### 7.2 Avoid at the start

- **Firebase**, for the ledger (§4).
- **Supabase Auth, Storage and Edge Functions** (§5).
- **Neon, Fly.io, Render, Railway and Appwrite**: no confirmed Mumbai region.
- **App Runner**: closed to new customers.
- **Upstash pay-as-you-go for BullMQ**: per-command billing.
- **Proprietary Vercel and Cloudflare data stores** in core paths.
- **AWS from day one**: the VPC, NAT and IAM operational burden comes before there is a DevOps hire.

### 7.3 Triggers for moving to AWS (any one)

- **Database:** more than Supabase XL (4 vCPU) needed sustained; or automatic failover becomes mandatory (a payments SLO breach, or before G2) while Multigres is not yet GA; or a regulator or customer requires an SLA.
- **Cost:** Cloud Run above about $1,000 a month (Fargate ARM is about 37% of the Cloud Run price per vCPU), or cost per event above the BRD target.
- **Compliance:** SDF designation or a data-residency audit.
- **Team:** an SRE or DevOps engineer is hired.
- **Video:** spend above about $2,000 a month. Self-transcode to R2 first.

### 7.4 Migration effort, A to B (L)

| Step | Effort | Visible downtime |
|---|---|---|
| api and worker to ECS Fargate | 1 week | none (weighted origin) |
| Redis to ElastiCache | 2-3 days | none (queue drain) |
| Postgres to RDS or Aurora (§6.4) | 2-3 weeks with rehearsals | 2-5 min write pause |
| R2 to S3, frontends to Fargate (both optional) | 1-2 weeks each | none |
| IaC, observability, runbooks | 1-2 weeks | none |
| **Total** | **6-10 engineer-weeks over 2-3 months** | Guests: none |

## 8. Confirm with vendors before OD-20

1. **Fly.io:** is `bom` still a region?
2. **Supabase:** replica promotion speed; PrivateLink or IP allow-listing; Storage and Edge Function regions; Multigres GA date.
3. **Aiven:** Valkey prices above the smallest size; VPC peering to Cloud Run; `noeviction`.
4. **Upstash and Redis Cloud:** `noeviction`; Redis Cloud in Mumbai.
5. **Google:** Cloud Run worker-pool pricing; Cloud NAT cost.
6. **AWS:** NAT and gp3 prices in Mumbai; CloudFront flat-rate plans for video; AISPL INR billing.
7. **Cloudflare:** terms for serving video from R2; Stream storage residency. **Vercel:** its position on a proxy in front.
8. **Firebase:** Auth data location.

## 9. Minimal-cost production stack (G)

**Scope change from the owner:** photos only at launch, with no video. Video stays a later option (behind the `VideoProvider` interface, priced in §3.2) and is costed at **$0** here. The portability rules in §6 still apply.

### 9.1 Production-grade floor (every stack must meet this)

| Need | How the stacks meet it |
|---|---|
| HTTPS | Cloudflare at the edge. The origin is reachable only through Cloudflare Tunnel (outbound-only, no open ports [S51]; Tunnel pricing: ?) or a Cloudflare IP allow-list. |
| Backups / PITR | PITR on the database, **plus** a nightly encrypted `pg_dump` and the ledger journal (§6.3), both sent to S3 `ap-south-1` in a **separate AWS account** |
| No single point of total data loss | Database data lives in the database, its PITR and the off-account copy. Photos live in R2 plus a nightly copy of originals to S3 `ap-south-1`. |
| Monitoring | Grafana Cloud Free: 10k metric series, 50 GB logs, 50 GB traces, 14-day retention [S48]. Sentry Developer: 5k errors, 1 user [S48]. Better Stack Free: 10 monitors, Slack and email alerts [S48]. Logs are also archived to object storage for the 1-year DPDP log rule. |
| Secrets | Doppler Developer: free for 3 users and 4 environments [S50]. Nothing stored in images or the repo. |
| WAF | Cloudflare Free includes only the Free Managed Ruleset and 1 rate-limiting rule (IP-based, 10 s window) [S51]. Pro adds the OWASP and Managed Rulesets [S51]. App rate limits stay in Valkey. |

### 9.2 Verified building blocks (India)

| Provider | India region | Relevant prices | PITR / HA | Src | Conf. |
|---|---|---|---|---|---|
| **AWS Lightsail** | Mumbai | VMs: 2 GB $12, 4 GB $24, 8 GB $44 (Mumbai plans get **half** the data-transfer allowance). Load balancer $18. Block storage $0.10/GB. | Managed Postgres: Standard 2 GB $30, HA 2 GB $60, HA 4 GB $120. PITR in **5-minute increments for 7 days**. The HA standby replicates synchronously. Docs list **PostgreSQL up to 16 only** (?). The $15 plan has no encryption at rest. | S42 | H (version ?) |
| **DigitalOcean** | Bangalore (BLR1): Droplets, Managed PG, Valkey, Spaces | Droplets: 2 GB $12, 4 GB $24, 8 GB $48 | Managed PG: 1 GB $15.15, 2 GB $30.45, 4 GB $60.90. PITR window 7 days, granularity ?. PG 15-18. **From 30 Nov 2026, new Standard clusters cannot add standby nodes**; HA needs Advanced Edition from $130/node. Valkey from $15. Spaces $5 (250 GB + 1 TiB). | S39-S41 | H |
| Akamai (Linode) | Mumbai `ap-west`, Chennai `in-maa` | 1 GB $5, 2 GB $12, 4 GB $24 (regional pricing exists: ?) | Managed PG 3-node 1 GB $37 (cheap HA). India availability and PITR: ? | S43 | M, ? |
| Vultr | Mumbai | 1 GB $5, 2 GB $10; managed PG from $15-18 (third-party figures; official page blocked) | ? | S44 | L, ? |
| OVHcloud | Mumbai data centre | VPS-1 (2 vCore, 4 GB): ₹420/month, daily backups included | Mumbai VPS availability not confirmed (only dedicated servers confirmed) | S45 | M, ? |
| Hetzner | **No India** (nearest is Singapore) | n/a | The database must stay in India for payment data, so every query would cross borders. **Excluded.** | S46 | H |

Self-managed Postgres fits too. `archive_timeout` of "a minute or so" bounds the age of unarchived WAL [S47]. pgBackRest supports S3-compatible repositories, encryption and PITR [S47].

### 9.3 Three minimal stacks

All three share the same edge and supporting services:

- Cloudflare: Free at Launch, Pro on the customer zone at Growth.
- Both Next.js apps on **Cloudflare Workers via OpenNext** ($5 Workers Paid). OpenNext supports Next.js 14-16; Node Middleware is not yet supported [S51].
- Photos in R2.
- Email through Amazon SES Mumbai ($0.10 per 1k [S49]). Resend Free (100 a day [S49]) is too small.
- The free observability and secrets tiers from §9.1.

| Layer | **M1: Lightsail Mumbai, managed Postgres** | M2: self-managed on 2 VMs (DO BLR1 or Lightsail) | M3: Cloud Run + Supabase |
|---|---|---|---|
| api + worker + Valkey | One 4 GB VM running Docker Compose: api, worker, Valkey (AOF everysec, `noeviction`), analytics PG, OTel collector | Same | Cloud Run api (min 1 instance) + worker pool (1). Aiven Valkey. |
| Postgres | Lightsail managed, HA 2 GB, PITR | PG 17 on a 2nd VM. pgBackRest with `archive_timeout = 30s` (OD-25) to S3 `ap-south-1`. | Supabase Pro + PITR |
| Growth changes | 2 api VMs + Lightsail LB, separate worker VM, analytics VM, HA 4 GB DB | Primary + streaming standby (manual promote), 2 api VMs, worker VM | More instances, Aiven Business (HA) |

### 9.4 Itemised monthly cost (estimates, before GST)

Assumptions are those in §3.1, with three differences:

- No video.
- Primary database 10 GB at Launch and 100 GB at Growth: open events are rolled up into analytics, and raw events are kept 90 days.
- Workers usage at Growth: 15M requests at about 15 ms CPU each (L).

| Item | M1 Launch | M1 Growth | M2 Launch | M2 Growth | M3 Launch | M3 Growth |
|---|---|---|---|---|---|---|
| Cloudflare plan | $0 | $25 | $0 | $25 | $0 | $25 |
| Workers (frontends) | 5 | 10 | 5 | 10 | 5 | 10 |
| App VMs or Cloud Run | 24 | 116 | 24 | 120 | 110 | 405 |
| Load balancer | n/a | 18 | n/a | 12 (?) | n/a | n/a |
| Postgres | 60 (HA) | 120 (HA) | 12 | 96 (primary + standby) | 135 | 164 |
| Valkey | on VM | on VM | on VM | on VM | 19 | 70 |
| Analytics storage, snapshots, WAL | 4 | 20 | 3 | 20 | incl. | incl. |
| R2 photos | 3 | 50 | 3 | 50 | 3 | 50 |
| Off-account DB dumps, journal, log archive | 2 | 15 | 2 | 15 | 2 | 15 |
| Photo-originals copy (S3 Mumbai) | 5 | 50 | 5 | 50 | 5 | 50 |
| SES email | 2 | 20 | 2 | 20 | 2 | 20 |
| Observability (Sentry Team at Growth) | 0 | 29 | 0 | 29 | 0 | 29 |
| Secrets, TLS | 0 | 0 | 0 | 0 | 0 | 0 |
| **Total USD** | **$105** | **$473** | **$56** | **$447** | **$281** | **$838** |
| **Total INR (₹95/$)** | **₹10.0k** | **₹44.9k** | **₹5.3k** | **₹42.5k** | **₹26.7k** | **₹79.6k** |

**Price sources:**

- Lightsail [S42]; DigitalOcean [S39-S41]; Cloud Run [S14]; Supabase [S1, S3]; Aiven [S33]; R2 [S24]; S3 [S18]; SES [S49]; observability [S48]; Doppler [S50].
- Lines without a published price (marked ? or L): the DigitalOcean load balancer, VM sizing, Workers usage, and snapshot and WAL volume.

**Cheaper variant:** M1 with a Standard (single-AZ) database is **$75 / ₹7.1k** at Launch.

For comparison, the lean stack core in §3.3 was $498 at Launch and $1,899 at Growth.

### 9.5 Risks each stack accepts compared with the lean stack

| Risk | M1 | M2 | M3 |
|---|---|---|---|
| Database failover | Automatic (HA plan with a sync standby) | **Manual promotion** of the standby (Growth); none at Launch | None (Supabase, as in lean) |
| PITR RPO (before the §6.3 journal) | 5 min | ~1 min | 2 min |
| App tier | **One VM at Launch** is a single point of failure. Guest pages stay up from the edge cache; the dashboard, RSVP writes and payments stop until a rebuild (~30 min, L). | Same | Multi-zone |
| Valkey | **Self-hosted on the app VM, not HA.** AOF everysec loses ≤ 1 s. While it is down, auth, OTP and money endpoints fail closed (ADR-013 Amendment 1). | Same | Single node at Launch |
| Region | Mumbai only | Bangalore only | Mumbai |
| Manual ops | OS and Docker patching, Valkey, analytics PG | **Plus Postgres upgrades, backups, failover and restore drills** | Low |
| Postgres version | **Up to 16 on Lightsail** (?), against 17+ in ADR-001 | 17/18 | 17 |
| Exit path for the database | `pg_dump` with a write pause, unless Lightsail allows logical replication (?) | Logical replication (§6.4) | Logical replication |
| WAF | Free ruleset only until Growth | Same | Same |

### 9.6 Recommendation for launch

**Choose M1.** It costs **$105 (₹10k) a month at Launch and about $473 (₹45k) at Growth**, about 20-25% of the lean stack. Reasons:

- The Mumbai database is managed, with synchronous HA and 5-minute PITR.
- No database administration is needed, which matters with no DevOps hire.
- It sits in the same AWS region as the later AWS target.

M2 saves only about $20-50 a month. In exchange it makes the team run Postgres, which is the riskiest thing to self-manage for a ledger.

**Before OD-20, three checks:**

1. Confirm a `postgres_17` blueprint in Mumbai (`aws lightsail get-relational-database-blueprints`). If none exists, Agent 02 decides between PG 16 and running M2's self-managed PG 17 on Lightsail.
2. Confirm whether Lightsail allows logical replication.
3. Confirm Mumbai's halved transfer allowance is enough.

### 9.7 Upgrade triggers and steps (no functional change)

**Triggers (any one):**

- At peak, app VM CPU stays above 60%, or LT-01 (125 opens/s) misses the NFR-LT p95 targets.
- Queue-age SLAs (NFR-LT-08) are breached.
- The database passes 70% of its plan's storage or CPU.
- More than 4 hours a month go to manual ops, or any incident takes longer than RTO 1 h.
- A compliance event (SDF designation, audit).
- Video is enabled. This needs only the `VideoProvider` adapter (Mux or Stream), not a host move.

**Steps (one at a time, each reversible):**

1. **Compute.** Run the same images on Cloud Run or ECS Fargate (Mumbai). Shift the Cloudflare origin or Tunnel by weight; roll back by shifting it back.
2. **Valkey.** Move to a managed HA service (Aiven or ElastiCache): `queue.drain`, pause BullMQ, repoint, resume. Rate-limit counters reset, which is acceptable.
3. **Postgres.**
   - From Lightsail to RDS Multi-AZ, Supabase or Aurora: use logical replication per §6.4 if Lightsail permits it. Otherwise `pg_dump`/`pg_restore` during `db.writePause`, which takes roughly 10-30 min at 10-30 GB (L). **Do this move early, while the database is small.**
   - From M2, use logical replication.
4. **Photos (R2) and frontends (Workers)** do not need to move.
5. **Observability and IaC.** Change only the OTLP exporter and add module implementations behind the existing interfaces.

### 9.8 M1-HA: no single point of failure, minimal cost

**Bottom line.** M1-HA removes every single point of failure *inside one AWS region*. Warm DR in DigitalOcean Bangalore covers the loss of AWS Mumbai or the AWS account. Neither can make the service "never stop" (§9.8.6).

Likelihood scale (estimates, L): **L** = less than once in 3 years, **M** = about once a year, **H** = several times a year.

#### 9.8.1 Risk register for M1

| # | Hazard | Likelihood | Impact | What users see on M1 | Mitigation in M1-HA |
|---|---|---|---|---|---|
| 1 | App VM failure | M | High | Guest pages served from cache; personal data, RSVP, payments and dashboard fail | 2 VMs in 2 AZs behind Cloudflare Load Balancing; IaC rebuild of the failed VM |
| 2 | Valkey failure | M | High | Auth, OTP and payment endpoints **fail closed**; queues stop | ElastiCache Multi-AZ replica: failover "typically just a few seconds" [S56]. Jobs are idempotent and re-enqueued from the outbox. |
| 3 | Database AZ failure | L | High | Already covered by the M1 HA plan (synchronous standby, automatic failover [S42]). Failover time not published (?). | Unchanged; app retries with backoff |
| 4 | Lightsail / AWS Mumbai region outage | L (a whole AWS region failed on 19-20 Oct 2025 in us-east-1 [S54]) | Critical | Everything except cached guest shells | DR in DO Bangalore (§9.8.3) |
| 5 | Cloudflare outage | L-M (global outages on 18 Nov and 5 Dec 2025 [S54]) | Critical | Everything: DNS, CDN, Workers, R2 | **No low-cost mitigation.** A status page hosted off Cloudflare (Better Stack free) keeps users informed. |
| 6 | Workers / OpenNext limits | M | Medium | Errors on uncached SSR routes. Limits: 128 MB memory, CPU time default 30 s [S51]; Node Middleware unsupported [S51]. | Run LT-01 and LT-02 against Workers. Fallback: the Next.js container behind the same load balancer. |
| 7 | Bad deploy | H | Medium-High | Errors after a release | Kamal health-checked "gapless" deploys and `kamal rollback` to the previous image [S55]; one VM at a time; expand-contract migrations; flags |
| 8 | Disk full | M | High | Database writes stop, or a VM crashes | Alerts at 70% and 85%; log rotation. Lightsail databases **only scale by snapshot to a new database** [S42], which needs a write pause, so keep 2× headroom. |
| 9 | DDoS or abuse (OTP/SMS pumping, scraping) | M | Medium-High | Slow pages, blocked users, SMS bills | Cloudflare Pro (OWASP ruleset, 2 rate rules [S51]), Turnstile, Valkey rate limits, per-account send quotas |
| 10 | Expired certificate or domain | L | Critical | Site unreachable | Cloudflare-managed edge certificates; Tunnel or a long-lived Origin CA certificate; registrar auto-renew with two payment methods; expiry monitors |
| 11 | Secrets leak | M | High | Possible data or money loss | Doppler; gitleaks in CI; least privilege; MFA; rotation per `INFRASTRUCTURE.md` §5 |
| 12 | Backup corrupt or unrestorable | L-M | Critical, and found only when needed | Unrecoverable data | **Nightly automated restore test** (dump into a scratch PG, then check ledger invariants); quarterly DR drill; S3 Object Lock |
| 13 | Payment gateway outage | M | Medium | Checkout fails and shows "try again" | Webhook retry and reconciliation. G1 UPI intent does not use the gateway (NFR-AV-03). A second gateway is a business decision. |
| 14 | Email provider outage | M | Low | Emails delayed | Queue with retry; Resend Free as fallback sender (100 a day [S49]) |
| 15 | Single operator (bus factor, lockout, missed alert) | H | Critical | Long outages at night | 2 admins on every account (AWS, Cloudflare, DO, Doppler, registrar) with MFA and break-glass; phone paging; written runbooks; managed services first |
| 16 | Account suspension or billing failure at one provider | L | Critical | Everything on that provider | Backup payment method; off-account and off-provider backups; DR at a second provider |

#### 9.8.2 The M1-HA design

| Concern | Choice | Rejected alternative | Src |
|---|---|---|---|
| Traffic steering | **Cloudflare Load Balancing**: $5/month for 2 endpoints, +$5 per extra endpoint, 60 s health checks (30 s costs +$10). It can also hold the DR pool at another provider. | Lightsail LB, $18 and same-region only [S42] | S52 |
| App tier | 2 × Lightsail 4 GB VMs in different AZs, each running api + worker (BullMQ consumers active on both). The Lightsail docs describe no auto-scaling or auto-replacement [S53] (?): an alert triggers a GitHub Actions run of `tofu apply` that rebuilds the VM (≈ 10-15 min, L) while the LB uses the healthy one. | 1 VM | S42, S53 |
| Valkey | **ElastiCache Valkey Multi-AZ**, reached through Lightsail VPC peering with the default VPC [S53]. 2 × t4g.micro = $23/month at Launch; 2 × t4g.small = $48 at Growth [S18]. Replication is asynchronous, so failover can lose a few writes [S56]. | Sentinel on 2 VMs plus a $5 third node (needs 3 independent Sentinels; acknowledged writes can be lost [S58]). Aiven Business: $70 [S33]. | S18, S53, S56 |
| Postgres | Lightsail HA (already in M1) | n/a | S42 |
| Guest pages | Edge-cached shell with `stale-while-revalidate` and `stale-if-error`. Cloudflare serves stale content on origin `5xx`, but these are ignored if `s-maxage` or Always Online is set [S57]. Behaviour on unreachable origins is unconfirmed (?), so test it. Personal greeting and RSVP need the API; the RSVP form retries from the browser. | n/a | S57 |
| Deploys | Kamal rolling across the 2 VMs with the `/up` health check; rollback to the image already on the host [S55]; Workers redeploy the previous version | n/a | S55 |
| Monitoring and alerting | Grafana Cloud Free, Sentry, Better Stack Free monitors and status page, plus **phone/SMS paging** via Better Stack Responder ($29/month billed yearly [S48]) | Email-only alerts | S48 |
| Rebuildability | OpenTofu for Cloudflare, Lightsail, ElastiCache and DO. A quarterly rebuild-from-zero drill in staging. | n/a | n/a |

#### 9.8.3 DR for a region-wide or provider-wide outage

DR runs in **DigitalOcean Bangalore**: a different provider in a different city, and still in India for payment data [S41].

**Prerequisite for every option:**

- Nightly dumps and the 30-second ledger journal are shipped to **both** S3 Mumbai and DO Spaces BLR1. If Mumbai is down, the S3 copy is down too.
- Images are kept in a registry outside AWS.
- The OpenTofu DO module exists and is tested.

| Option | Running in BLR1 | RTO (L) | RPO | Standby cost, Launch / Growth |
|---|---|---|---|---|
| Cold | Spaces only. Rebuild with IaC, restore the dump, replay the journal. | 4-8 h | Ledger ≤ 1 min. Other data: the dump interval (hourly at Launch, 4-hourly at Growth). | $5 / $6 |
| Pilot light | + DO Managed PG single node (2 GB $30.45 / 4 GB $60.90 + storage [S40]), kept current by logical replication from Lightsail (? if not allowed, by hourly dump restores) | 1-2 h | Seconds with logical replication, else ≤ 1 h. Ledger ≤ 1 min. | $35 / $76 |
| **Warm** | + 1 running droplet (4 GB $24 / 8 GB $48 [S39]) as a standby pool in Cloudflare LB (+$5) | **15-30 min** (failover is automatic for traffic; database promotion is a runbook step) | Same as pilot light | **$64 / $129** |

#### 9.8.4 Itemised monthly cost (estimates, before GST, ₹95/$)

| Line | M1-HA Launch | M1-HA Growth |
|---|---|---|
| Cloudflare Pro (customer zone) + Load Balancing | 25 + 5 | 25 + 5 |
| Workers (frontends) | 5 | 10 |
| App VMs: 2 × 4 GB (Launch); 2 × 4 GB api + 2 × 8 GB workers + 4 GB analytics + 100 GB block (Growth) | 48 | 170 |
| ElastiCache Valkey Multi-AZ pair | 23 | 48 |
| Lightsail Postgres HA (2 GB / 4 GB) | 60 | 120 |
| Snapshots (L) | 8 | 15 |
| R2, off-account copies (DB, journal, photos), SES | 12 | 135 |
| Sentry Team, phone paging | 0 + 29 | 29 + 29 |
| **M1-HA total** | **$215** · ₹20.5k | **$586** · ₹55.7k |

| Stack | Launch | Growth |
|---|---|---|
| M1 (§9.4) | $105 · ₹10.0k | $473 · ₹44.9k |
| **M1-HA** | **$215 · ₹20.5k** | **$586 · ₹55.7k** |
| M1-HA + cold DR | $220 · ₹20.9k | $592 · ₹56.2k |
| M1-HA + pilot-light DR | $251 · ₹23.8k | $661 · ₹62.8k |
| **M1-HA + warm DR** | **$280 · ₹26.6k** | **$714 · ₹67.9k** |

#### 9.8.5 Which surfaces stay up under M1-HA

✓ = stays up. ~ = degraded. ✗ = down.

| Failure | Guest pages | RSVP | Payments | Host dashboard | Admin |
|---|---|---|---|---|---|
| One app VM or AZ lost | ✓ (≤ ~2 min of errors on that VM) | ✓ | ✓ (webhooks retried) | ✓ | ✓ |
| Valkey primary lost | ✓ | ✓ after seconds | ~ seconds fail-closed | ~ seconds | ~ seconds |
| Database primary AZ lost | ✓ shell; ~ personal data | ~ browser retry | ✗ until failover (?) | ~ writes paused | ~ writes paused |
| AWS Mumbai or Lightsail down, no DR | ~ cached shells only | ✗ | ✗ | ✗ | ✗ |
| Same, with warm DR | ✓ | ✓ after 15-30 min | ✓ after 15-30 min | ✓ after 15-30 min | ✓ after 15-30 min |
| Cloudflare global outage | ✗ | ✗ | ✗ | ✗ | ✗ |
| Payment gateway outage | ✓ | ✓ | ✗ (G1 UPI intent still works) | ✓ | ✓ |
| Bad deploy | ✓ if it fails the health check; otherwise ~ until rollback (≤ 15 min) | same | same | same | same |

#### 9.8.6 What cannot be guaranteed

1. **Cloudflare is a shared single dependency.** Removing it needs multi-CDN and secondary DNS, which is beyond minimal cost (?).
2. **Regional DR is not instant.** Even warm DR means 15-30 minutes of downtime, with a manual database promotion.
3. **Asynchronous replicas lose seconds of data.** This applies to Valkey always, and to cross-provider DR. Only the ledger has a ≤ 1 min bound (the journal).
4. **Third parties** (Razorpay, SES, WhatsApp) go down independently.
5. **A single operator** remains the largest practical risk.

**Realistic target:** 99.95% for guest pages and 99.9% for RSVP, payments and the dashboard, excluding Cloudflare and gateway outages, matching NFR-AV-01 to AV-03. Prove it with the LT-06 recovery tests and quarterly DR drills.

**Recommendation:**

- Launch on **M1-HA + warm DR**: $280 (₹26.6k) a month at Launch, $714 (₹67.9k) at Growth.
- Warm DR is the only DR option that meets RTO ≤ 1 h for a region-wide outage (NFR-RC-01). It costs only about $29 more a month than pilot light at Launch.
- If budget forces a cut, drop to pilot light ($251 / ₹23.8k) and accept 1-2 h of downtime in a regional outage.
- **First, confirm whether Lightsail allows logical replication.** Without it, the DR RPO for non-ledger data is about an hour, and moving the database to RDS Multi-AZ becomes the better fix.

### 9.9 Staged path from free to scale

**Owner decision (2026-11-09):** start free for complete testing, then expand with load balancing as load grows, with no compromise on security or speed.

**Rule for every stage:**

- the **same multi-arch container images** (amd64 + arm64, because Oracle's free VMs are ARM);
- the **same OpenTofu module interfaces**;
- the **same portability rules** (§6.1).

Only the provider implementation behind each module changes.

#### 9.9.1 Stage 0: free testing stack (pre-launch, synthetic data only)

| Component | Free service | Limits (verified 2026-11-09) | Catch | Src |
|---|---|---|---|---|
| DNS, CDN, TLS, WAF | Cloudflare Free | Free Managed Ruleset; 1 rate rule (IP, 10 s) | Put staging behind Cloudflare Access so it is never public. Access free-seat count: ?. | S51 |
| Next.js frontends | Workers Free | 100k requests/day; **10 ms CPU per request** | OpenNext SSR will likely exceed 10 ms CPU. **Workers Paid ($5) is the one recommended paid item.** Alternative: run the Next.js container on the VM. | S28, S51 |
| api, worker, Valkey, Postgres 17, analytics PG, OTel | **Oracle Cloud Always Free** Ampere A1: 2 OCPU / 12 GB total, 200 GB block, 10 TB egress | Compute must be in the **home region**, chosen at signup (pick Mumbai or Hyderabad [S33]). Idle VMs are **reclaimed** if CPU, network and (A1) memory stay under 20% for 7 days. "Out of host capacity" errors happen. | ARM only, so images must be multi-arch. Rebuild with IaC if reclaimed. | S59 |
| Production rehearsal (final 4-6 weeks) | **AWS Free plan credits**: $100, plus up to $100 more | The Free plan account **closes after 6 months or when credits run out**. It covers select services only. | Run the real M1-HA stack (Lightsail Mumbai) for load tests and DR drills. **Production goes in a separate Paid account.** | S60 |
| Photos (synthetic) | R2 free: 10 GB, 1M Class A, 10M Class B, free egress | n/a | n/a | S24 |
| Database alternative | Supabase Free (Mumbai is selectable) | 500 MB; pauses after 1 week idle; 2 projects; **no automatic backups** | Prefer Postgres 17 in a container, matching the production version. | S1, S2, S4 |
| Redis alternative | Upstash Free: 500K commands/month, ap-south-1 | n/a | BullMQ polling will exhaust 500K commands, so **use the Valkey container instead**. | S32 |
| Email | SES sandbox: verified recipients only, 200/day, 1/s. Resend Free: 3k/month, 100/day. | n/a | The SES sandbox suits testing. Production access needs approval (up to 96 h). | S64, S49 |
| Observability | Grafana Cloud Free (includes 500 k6 VU-hours), Sentry Developer (1 user), Better Stack Free (10 monitors) | n/a | 14-day retention | S48 |
| CI/CD | GitHub Actions on private repos: $12/month of included compute (about 2,000 Linux 2-core minutes) | n/a | E2E and device runs use minutes up quickly; public repos are free. | S61 |
| Secrets | Doppler Developer: 3 users, 4 environments. Infisical Free: 5 identities, 3 environments, no versioning. | n/a | Use Doppler (4 environments). | S50, S63 |
| Payments | Razorpay Test Mode: separate test keys, no real money. Cashfree sandbox: test cards, test UPI VPAs, webhooks. | n/a | n/a | S62 |
| **Not allowed** | **Vercel Hobby** is "personal, non-commercial use" | n/a | Never host the product there | S35 |

**Security is not reduced in Stage 0:**

- TLS end to end: Cloudflare at the edge and Tunnel to the origin.
- WAF on, with staging behind Access.
- All secrets in Doppler. Least-privilege IAM: scoped Cloudflare API tokens, OCI and AWS policies, CI through OIDC.
- **MFA on every console.**
- Backups encrypted (pgBackRest `repo-cipher-type`) and restore-tested.
- Dependency and container scanning in CI.
- **Synthetic data and sandbox keys only.**

**Monthly cost: $0, or $5 (₹475) with Workers Paid.** The production rehearsal runs on AWS credits.

#### 9.9.2 Go-live gate (all items must be true before real users or real money)

> **Free tiers are for testing only.** They have no SLA. Some have no backups (Supabase Free), and some pause or reclaim resources (Supabase, Oracle). They must never hold real customer data or payments.

1. **Paid production accounts:** AWS Paid plan, Cloudflare Pro, Workers Paid. Built fresh from IaC. No data or secrets carried over from staging.
2. **M1-HA live in Mumbai:**
   - Lightsail HA Postgres with PITR;
   - ElastiCache Multi-AZ;
   - 2 VMs in 2 AZs behind Cloudflare Load Balancing;
   - warm DR in Bangalore (§9.8).
3. **Backups proven:**
   - the nightly automated restore test is green;
   - one timed full restore met RTO ≤ 1 h;
   - the ledger journal was replayed;
   - one DR failover drill passed.
4. **Monitoring and paging:** SLO dashboards, burn-rate alerts, phone paging to 2 people, public status page, runbooks (NFR-OP-03).
5. **Load tests passed on the M1-HA rehearsal:**
   - LT-01: 125 opens/s sustained and 1,250 opens/s spike;
   - LT-03: 50 payments/s;
   - LT-05: 24 h endurance;
   - LT-06: kill the VM, Valkey and DB primary.

   All with the §9.9.4 targets met.
6. **Security:**
   - security review gate passed (NFR-SE-09);
   - **external penetration test** to OWASP ASVS L2 with no open high or critical findings;
   - CVE scans clean;
   - production secrets newly generated;
   - MFA and least-privilege review done.
7. **Payments:** gateway KYC done, live keys only in production secrets, webhook signatures verified, reconciliation tested end to end.
8. **Open vendor checks closed:** Lightsail Postgres version and logical replication; Cloudflare serve-stale behaviour when the origin is unreachable.

#### 9.9.3 Stages, triggers and moves

| Stage | Stack | Monthly cost (estimate) | Move up when any of these holds (sustained 7 days, or before a peak season) |
|---|---|---|---|
| 0 Test | Free stack (§9.9.1) | $0-5 | Every go-live gate item is true |
| 1 Launch | M1-HA + warm DR, **load-balanced from day one** | $280 · ₹26.6k | Peak above 50% of tested capacity (more than about 60 opens/s sustained); app CPU above 60% at peak; guest-view p95 above 120 ms (80% of budget); database above 60% of CPU or storage; more than about 15k events/month |
| 2 Growth | M1-HA Growth sizing + warm DR | $714 · ₹67.9k | Lightsail ceilings (needs more than about 4 app VMs, read replicas, or a DB beyond the largest HA plan); more than about 100k events or 5M opens a month; an autoscaling need; an SDF or compliance event; ops above 4 h/month |
| 3 Scale | Lean managed (A) or AWS (B) | Core $8.8-9.2k at Scale volume (§3.3), plus video if enabled | n/a |

**Zero-downtime moves:**

- **0 → 1:** production is a new, empty environment, so no data moves. Point the Cloudflare LB pools at the production origins.
- **1 → 2:** add VMs to the Cloudflare LB pool (+$5 per extra endpoint). Resizing a Lightsail database requires snapshot → new database [S42]. Use logical replication (?) or a scheduled write pause; guest pages are unaffected. **To avoid this resize, launch on HA 4 GB (+$60/month).**
- **2 → 3:** containers move to ECS or Cloud Run by weighted LB shift. Postgres follows the §6.4 runbook. ElastiCache stays as-is if the target is AWS. R2 and Workers do not move.

#### 9.9.4 Performance baseline every stage must meet

**Targets** (proposals until owner review):

- Guest shell p95 100 ms (NFR-LT-01).
- Guest-view API p95 150 ms, p99 400 ms (NFR-LT-02).
- RSVP p95 300 ms (NFR-LT-03).
- Payment order p95 400 ms (NFR-LT-05).
- Guest page LCP ≤ 2.5 s on 4G mid-range Android, INP ≤ 200 ms, CLS ≤ 0.1 (NFR-PF-01).
- Guest JS ≤ 150 KB (NFR-PF-05).
- Availability 99.95% / 99.9% (NFR-AV-01 to AV-03).

| Stage | How it is verified |
|---|---|
| 0 | Lighthouse CI budgets on every PR (throttled mobile); real-device runs (NFR-CP-02); k6 LT-01 to LT-06 **on the AWS-credit rehearsal, not on Oracle Free** (not representative) |
| 1 | Field Core Web Vitals p75 (RUM); India synthetic checks (Grafana Free: 100k API checks); SLO burn alerts; LT-01 re-run before each wedding season |
| 2 | As Stage 1, plus a load test before every tier change, with ≥ 2× headroom over the design rate |
| 3 | As Stage 2, plus autoscaling tests and quarterly LT-06 chaos drills |

### 9.10 Near-free production (owner request)

**Owner request:** real users and real payments on free tiers, with full SSR and no security shortcuts.

**Verdict:** **viable only as a conditional "Stage 1-lite" for Launch volume.** It requires the mandatory safeguards in §9.10.6 and owner acceptance of **1-2 h (possibly longer) outages** when the VM or Oracle fails. It is **not** "never stops" and not "no lag" under all conditions. That needs M1-HA (§9.8).

#### 9.10.1 Design

1. **One Oracle Always Free Ampere A1 VM** in the home region (Mumbai or Hyderabad [S33]), running Docker Compose: both Next.js apps (Node SSR), api, worker, Valkey (AOF everysec, `noeviction`) and Postgres 17. Caddy is optional because Cloudflare Tunnel terminates TLS to the origin.
2. **Cloudflare Pro in front** (OD-20; §9.10.6 item 7; the research baseline was Cloudflare Free). Cache Rules for static assets, ISR output and guest shells, with `stale-while-revalidate` / `stale-if-error` [S57]. The OWASP managed ruleset, 2 rate rules [S51], and Turnstile.
3. **Postgres backups:** pgBackRest with `archive_timeout = 30s` (RPO within 1 min, OD-25 [S47]), async archive, encrypted, **two repositories** [S47]:
   - **OCI Object Storage in the home region**: 20 GB and 50k requests a month free [S59];
   - **S3 `ap-south-1` in a separate AWS account**.

   **Not R2 or Backblaze B2.** R2 has no India jurisdiction [S25], B2 lists no India region [S70], and payment data must stay in India (`INFRASTRUCTURE.md` §2). B2's free 10 GB is fine only for non-payment data.
4. **Photos in R2**:
   - 200 GB costs **$3 (₹270)** a month;
   - 2 TB costs **$50 (₹4.7k)** a month (storage plus Class A/B operations, §3.3 method [S24]).
5. **Supporting services:**
   - Better Stack, Sentry and Grafana free tiers [S48];
   - SES in production mode, which needs approval taking up to 96 h [S64];
   - Doppler free [S50].

#### 9.10.2 Oracle terms, verified

| Question | Answer | Src | Conf. |
|---|---|---|---|
| Commercial production use | Not forbidden in the docs found. Oracle says that "as you move … to production scenarios, you may need to use resources outside of Always Free limits." The full Cloud Services Agreement was not reviewed (?). | S66 | M |
| Limits | A1: 1,500 OCPU-hours and 9,000 GB-hours a month, which is **2 OCPU / 12 GB** (down from 4 / 24 per 2026 blogs). 200 GB block storage. **10 TB/month egress.** One flexible LB capped at 10 Mbps. 20 GB object storage. | S59, S71 | H |
| Region and capacity | Compute only in the **home region**, chosen at signup [S65]. "Out of host capacity" errors happen and **can block a rebuild**. A community report cites about 50 Mbps public throughput on an A1 in Mumbai (?). | S59, S65, S71 | H / L |
| Idle reclamation | Reclaimed only if CPU p95, network **and** (A1) memory are **all** under 20% for 7 days [S59]. Postgres plus Node use well over 20% of memory, so the risk is low but not zero. Whether upgrading to Pay As You Go exempts the VM is **not documented (?)**. | S59 | H / ? |
| Upgrade to Pay As You Go | No commitment. Always Free resources stay available and are not charged; only usage above the limits is billed [S65, S59]. **Avoids the A1 over-limit deletion rule** (A1 instances above the limit are disabled, then deleted after 30 days) [S65]. | S65 | H |
| SLA and support | **No SLA** found [S65]. Always-Free-only customers are **not eligible for Oracle Support**; a My Oracle Support request needs paid status [S66]. | S65, S66 | M |
| Termination | Accounts idle for 30+ days may be suspended or terminated [S66]. Treat the account as able to disappear: keep backups and IaC off-provider. | S66 | M |

#### 9.10.3 Can one VM carry Launch load? (estimate, L)

**Load:** 150k opens a month. A burst of 300 opens in 2 minutes is **2.5 opens/s**.

**Origin requests per open:** with HTML shells and static assets cached and photos served from R2, about **1-3** (the personal `guest-view` JSON, plus RSVP and beacons). That is **≈ 3-8 requests/s at burst**.

**Capacity:**

- A 2-core Node + Postgres box should serve indexed JSON lookups at **hundreds of requests/s**, so there is more than 20× headroom.
- The binding limits are uncached SSR (dashboard) and CPU-heavy jobs on the same 2 cores (sharp, ClamAV). Cap the worker with `cpus: 0.75` and concurrency 1 so the API p95 stays ≤ 150 ms.

**Memory** (about 9 of 12 GB): Postgres 3, Next.js 2 × 0.75, api 1, worker + ClamAV ~2.5 (?), Valkey 0.5, Tunnel/OTel 0.5.

**NFR design rate** (125 opens/s, the Growth peak season) is at the edge of this box. **LT-NF must pass on this exact VM before go-live (`PERFORMANCE_AND_LOAD_TESTS.md` §3a).**

#### 9.10.4 Accepted risks compared with M1-HA, and the RTO

| Risk | Near-free | M1-HA |
|---|---|---|
| VM, host or AZ failure | **Everything except cached guest shells stops** | LB fails over in about 1-2 min |
| RTO for VM loss | Rebuild with IaC + pgBackRest restore + WAL replay: **≈ 1-2 h (L)**. **Unbounded if Oracle has no A1 capacity**; then rebuild on Lightsail M1 from the S3 copy (≈ 2 h, L). | Minutes |
| RPO | ≤ 1 min strict (WAL every 30 s, two repos; OD-25) | 5 min PITR + journal |
| SLA, support, account | None, none, can be suspended | AWS SLA and support, Paid account |
| Ops | Self-managed Postgres, Valkey, OS: patching, upgrades, vacuum, disk | Managed database and Valkey |
| WAF | Free ruleset, 1 rate rule | Pro: OWASP, 2 rules |
| Noisy neighbour | API, SSR, jobs and database share 2 cores | Separated |

**What users see when the VM dies:**

- Guest invitation shells keep loading from the Cloudflare cache (confirm `stale-if-error` with an unreachable origin: ?).
- The personal greeting, RSVP, payments, dashboard and admin show an error page until the rebuild.
- Payments are not lost: the gateway completes them and webhooks are retried and reconciled after recovery.

#### 9.10.5 Monthly cost (estimate, before GST)

| Line | Launch |
|---|---|
| Oracle VM, block storage, egress (inside Always Free; Pay As You Go account) | $0 |
| OCI Object Storage (WAL ≈ 43k PUTs/month at 1/min, near the 50k free requests; overage price ?) | ≈ $0-1 |
| S3 Mumbai second backup repo, ~20 GB + requests [S18] | ≈ $1 |
| R2 photos, 200 GB | $3 |
| SES, about 20k emails [S49] | $2 |
| Cloudflare, Workers, observability, secrets | $0 |
| **Total** | **≈ $6-7 · ₹570-670** |
| **Recommended for real payments: Cloudflare Pro** (OWASP ruleset, 2 rate rules) | **+$25 → ≈ $32 · ₹3.0k** |

Payment gateways have **no fixed fees**:

- **Razorpay:** setup ₹0, AMC ₹0, 2% per transaction plus 18% GST [S67].
- **Cashfree:** "ZERO setup fees", standard 1.95% plus GST. AMC applies only to premium services [S68].

#### 9.10.6 Mandatory safeguards (the conditions behind the "yes")

1. **Upgrade the Oracle tenancy to Pay As You Go** (free resources stay free). Set budget alerts at ₹1.
2. **Two encrypted India backup repositories**: OCI plus S3 Mumbai in a separate account. Plus a **nightly automated restore test** with ledger invariants.
3. **Rebuild IaC for both Oracle and Lightsail M1**, drilled quarterly. Images built for amd64 and arm64.
4. **Origin lockdown:** Cloudflare Tunnel only, no open ports; SSH through Tunnel or Access with keys and MFA.
5. **Container CPU and memory limits**; worker concurrency caps; disk alerts at 70%.
6. **Every go-live gate item in §9.9.2** except HA and warm DR: penetration test, security review, LT-NF on this VM, paging to 2 people, payment KYC.
7. **Cloudflare Pro**, to honour "no security shortcut".

#### 9.10.7 Upgrade triggers to M1-HA (any one) and the move

**Triggers:**

- The first outage longer than RTO 1 h, or any Oracle capacity, reclamation or suspension notice.
- Peak CPU p95 above 60%, memory above 80%, disk above 70%, or guest-view p95 above 120 ms.
- LT-01 cannot reach the design rate.
- More than about 1,000 events a month, or the first wedding peak season.
- Any need for a second VM (above the Always Free limits).

**Move (zero downtime for guests):**

1. Build M1-HA with IaC.
2. Postgres: **logical replication** from the self-managed PG 17 (full control) to the target (§6.4).
   - Lightsail lists PG up to 16 only (§9.2). Replicating from 17 into 16 works only if the schema avoids 17-only features, so RDS PG 17 is the safer target (?).
3. Valkey: drain and repoint.
4. Add the new origins to a Cloudflare LB pool ($5) and shift traffic by weight.
5. R2 does not move.
6. Keep the Oracle VM as a cold spare.

## 10. Sources (fetched 2026-11-09)

- S1 https://supabase.com/pricing
- S2 https://supabase.com/docs/guides/platform/backups
- S3 https://supabase.com/docs/guides/platform/manage-your-usage/point-in-time-recovery
- S4 https://supabase.com/docs/guides/platform/regions
- S5 https://supabase.com/docs/guides/platform/compute-and-disk
- S6 https://supabase.com/docs/guides/functions/limits
- S7 https://supabase.com/docs/guides/database/multigres, https://supabase.com/blog/multigres-private-alpha, https://supabase.com/docs/guides/platform/manage-your-usage/read-replicas
- S8 https://supabase.com/docs/guides/database/postgres/setup-replication-external
- S9 https://supabase.com/docs/guides/storage/s3/compatibility
- S10 https://neon.com/docs/introduction/regions
- S11 https://docs.fly.io/reference/regions, https://community.fly.io/t/region-bom-cannot-host-your-machine-because-your-organization-is-on-a-legacy-or-non-paid-plan/26006, https://docs.fly.io/about/pricing
- S12 https://render.com/docs/regions
- S13 https://docs.railway.com/reference/regions
- S14 https://docs.cloud.google.com/run/docs/locations, https://cloud.google.com/run/pricing
- S15 https://docs.cloud.google.com/run/docs/deploy-worker-pools
- S16 https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html
- S17 https://docs.aws.amazon.com/AmazonECS/latest/developerguide/express-service-overview.html
- S18 AWS Price List API: `https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/{AmazonECS|AmazonElastiCache|AmazonS3|AWSElementalMediaConvert|AWSELB|AmazonVPC}/current/ap-south-1/index.json` and `AmazonCloudFront/current/index.json` (published 2026-09-11 to 2026-11-05)
- S19 https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html
- S20 https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-pitr.html
- S21 https://www.bytebase.com/dbcost/rds/instance/db.t4g.medium.md (also `db.m7g.large.md`, `db.r7g.xlarge.md`)
- S22 https://aws.amazon.com/about-aws/whats-new/2026/06/durability-amazon-elasticache
- S23 https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/flat-rate-pricing-plan.html
- S24 https://developers.cloudflare.com/r2/pricing/
- S25 https://developers.cloudflare.com/r2/reference/data-location/
- S26 https://developers.cloudflare.com/r2/api/s3/api/
- S27 https://developers.cloudflare.com/stream/pricing/
- S28 https://developers.cloudflare.com/workers/platform/pricing/
- S29 https://www.cloudflare.com/plans/
- S30 https://developers.cloudflare.com/dns/proxy-status/, https://developers.cloudflare.com/load-balancing/
- S31 https://www.mux.com/pricing
- S32 https://upstash.com/pricing/redis, https://upstash.com/docs/redis/features/globaldatabase
- S33 https://aiven.io/pricing/valkey, https://aiven.io/pricing?product=pg, https://aiven.io/docs/platform/reference/list_of_clouds, https://aiven.io/docs/products/postgresql/concepts/pg-backups
- S34 https://redis.io/pricing/
- S35 https://vercel.com/pricing, https://vercel.com/docs/pricing/regional-pricing/bom1
- S36 https://firebase.google.com/pricing, https://cloud.google.com/firestore/pricing, https://firebase.google.com/docs/firestore/pitr, https://firebase.google.com/docs/firestore/quotas, https://firebase.google.com/docs/functions/quotas
- S37 https://appwrite.io/docs/products/network/regions
- S38 https://hdfcsky.com/news/rupee-rises-24-paise-to-close-at-95-46-against-us-dollar
- S39 https://www.digitalocean.com/pricing/droplets
- S40 https://www.digitalocean.com/pricing/managed-databases, https://docs.digitalocean.com/products/databases/postgresql/details/pricing/, https://docs.digitalocean.com/products/databases/postgresql/how-to/restore-from-backups/, https://docs.digitalocean.com/products/databases/postgresql/details/limits/
- S41 https://docs.digitalocean.com/platform/regional-availability/, https://www.digitalocean.com/pricing/spaces-object-storage
- S42 https://aws.amazon.com/lightsail/pricing/, https://docs.aws.amazon.com/lightsail/latest/userguide/understanding-regions-and-availability-zones-in-amazon-lightsail.html, https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-creating-a-database-from-point-in-time-backup.html, https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-faq-databases.html, https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-choosing-a-database.html
- S43 https://www.akamai.com/cloud/pricing/cpu, https://www.akamai.com/cloud/pricing/databases, https://www.akamai.com/why-akamai/global-infrastructure/availability
- S44 https://www.vpsbenchmarks.com/announcements/vultr-managed-databases-features-and-prices-01 (third party; https://www.vultr.com/pricing/ returned 403)
- S45 https://www.ovhcloud.com/en-in/vps/, https://community.ovhcloud.com/t/mumbai-vps-data-center-availability/678
- S46 https://docs.hetzner.com/cloud/general/locations/
- S47 https://www.postgresql.org/docs/17/runtime-config-wal.html, https://pgbackrest.org/user-guide.html
- S48 https://grafana.com/pricing/, https://sentry.io/pricing/, https://betterstack.com/pricing
- S49 https://aws.amazon.com/ses/pricing/, https://docs.aws.amazon.com/general/latest/gr/ses.html, https://resend.com/pricing
- S50 https://www.doppler.com/pricing
- S51 https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/, https://developers.cloudflare.com/waf/managed-rules/, https://developers.cloudflare.com/waf/rate-limiting-rules/, https://opennext.js.org/cloudflare, https://developers.cloudflare.com/workers/platform/limits/
- S52 Cloudflare Load Balancing pricing: https://www.cloudflare.com/plans/ (add-ons), https://developers.cloudflare.com/load-balancing/ (M: price read from the search snippet of the plans page)
- S53 https://docs.aws.amazon.com/lightsail/latest/userguide/understanding-lightsail-load-balancers.html, https://docs.aws.amazon.com/lightsail/latest/userguide/lightsail-how-to-set-up-vpc-peering-with-aws-resources.html, https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-high-availability-databases.html
- S54 https://blog.cloudflare.com/18-november-2025-outage/, https://blog.cloudflare.com/5-december-2025-outage/, https://aws.amazon.com/premiumsupport/technology/pes/ (DynamoDB us-east-1, 19-20 Oct 2025)
- S55 https://kamal-deploy.org/docs/configuration/proxy/, https://kamal-deploy.org/docs/commands/rollback/
- S56 https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/AutoFailover.html
- S57 https://developers.cloudflare.com/cache/concepts/cache-control/
- S58 https://valkey.io/topics/sentinel/
- S59 https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- S60 https://aws.amazon.com/free/, https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html
- S61 https://docs.github.com/en/billing/concepts/product-billing/github-actions
- S62 https://razorpay.com/docs/payments/dashboard/test-live-modes/, https://www.cashfree.com/docs/payments/online/resources/sandbox-environment
- S63 https://infisical.com/pricing
- S64 https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html
- S65 https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm
- S66 https://www.oracle.com/cloud/free/faq/ (returned 403 to direct fetch; content taken from search snippets of the official FAQ pages: production-use, support-eligibility and idle-account statements. Confidence M.)
- S67 https://razorpay.com/pricing/
- S68 https://www.cashfree.com/payment-gateway-charges/
- S69 https://developers.cloudflare.com/cache/how-to/cache-rules/
- S70 https://www.backblaze.com/cloud-storage/pricing
- S71 Community and blog reports (L): https://autokaam.pages.dev/tutorials/oracle-arm-always-free-tier-2026-real-limits/, https://forums.oracle.com/ords/apexds/post/always-free-vm-standard-a1-flex-shapes-not-visible-after-de-9147, https://community.oracle.com/customerconnect/categories/oci-arm-compute/
