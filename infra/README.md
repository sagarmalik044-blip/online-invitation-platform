# infra/ — OpenTofu skeleton (P5-14a, local half)

Authored and type-checked on this machine. **Nothing is applied, planned against a cloud
provider, or deployed**: there is no cloud account yet (owner actions A1–A6 in
`docs/orchestration/PHASE5-READINESS.md` §4.1). `tofu validate` proves the code parses and
type-checks against the pinned provider schemas — it does **not** prove any infrastructure
exists.

Decision sources: `ADR-013` / Amendment 3 (hosting), `ADR-002` Amendment 4/5 (hosts and guest
shell), `ADR-010` §1 (object storage), `ADR-012` Amendment 1–2 (separate analytics DB),
`OD-25` (RPO ≤ 60 s → `archive_timeout = 30`), `docs/devops/ENVIRONMENTS.md`,
`docs/devops/INFRASTRUCTURE.md` §2–§7, `docs/devops/CI_CD.md` §7 (shutdown drain, blue/green),
`OD-11` (hostnames).

## Layout

```
infra/
  modules/
    dns_edge/          Cloudflare zone lookup, DNS records, zone settings, AI-crawler block,
                       guest enumeration rate limit, /_shell/ cache rule, Access apps
    tunnel/            Cloudflare Tunnel + ingress config (the only path to the origin)
    vm_host/           oci_a1 (Oracle Always Free A1, arm64) | lightsail_vm (staging, amd64)
                       behind one interface; NO inbound rule and NO public port
    compose_stack/     renders compose.yaml, Caddyfile, systemd unit, env template (names
                       only), deploy.sh stub, OTel collector config
    postgres_selfhost/ renders postgresql.conf (OLTP) + analytics-postgresql.conf (separate
                       instance, ADR-012 A1) + pg_hba.conf + pgbackrest.conf (repo1/repo2)
    backup_repos/      repo1 = OCI Object Storage bucket; repo2 = S3 ap-south-1 bucket in a
                       separate AWS account (prod only); versioning, public-access block, TLS
    object_storage/    R2 quarantine / originals / derivatives, quarantine expiry, CORS,
                       media custom domain
    secrets/           secret-name contract (always) + Doppler project/config/secrets
                       (only when manage_doppler = true)
  envs/
    staging/           wires all eight modules; Lightsail amd64; local backend
    prod/              wires all eight modules; OCI A1 arm64; local backend
  observability/       Prometheus config for the P5-07 DLQ proof — NOT part of P5-14a
```

Every module has `versions.tf` pinning OpenTofu `1.13.11` and exact provider versions:

| Provider | Source | Version | Used by |
|---|---|---|---|
| cloudflare | `cloudflare/cloudflare` | 5.30.0 | dns_edge, tunnel, object_storage |
| oci | `oracle/oci` | 9.15.0 | vm_host, backup_repos |
| aws | `hashicorp/aws` | 6.75.0 | vm_host (Lightsail), backup_repos (repo2) |
| doppler | `DopplerHQ/doppler` | 1.24.0 | secrets (authored, not applied) |
| local | `hashicorp/local` | 2.9.1 | secrets, compose_stack, postgres_selfhost |

Binary and provider pins are recorded in `tooling/DOWNLOADS.md` rows 22–27 (version, source,
SHA-256, licence, Defender scan date 2026-12-14).

## Environments and state

Both environments use a **local backend** (`infra/envs/<env>/.state/<env>.tfstate`), so no
state leaves this machine. Remote state in S3 `ap-south-1` is P5-14b and needs the owner's
separate AWS account (A4).

Ignored by the root `.gitignore` (verified with `git check-ignore`): `**/.terraform/`,
`*.tfstate*`, `*.tfplan`, `*.tfvars` (with `!*.tfvars.example`), `infra/envs/*/.state/`,
`infra/envs/*/.generated/`, `crash.log`. Only `*.tfvars.example` files are tracked; they list
variable and secret **names** — never values. Secrets have no default and are supplied at run
time as `TF_VAR_*` (or from Doppler at deploy).

Shared zone caution: staging and production both live under `invitationhub.store` /
`invitationhub.site`. Zone-level Cloudflare settings and rulesets are owned by **prod**
(`manage_zone_settings = true`, `manage_rulesets = true`); staging sets both false so the two
environments never fight over the same zone object. Staging's own DNS records and Access
applications are still created by `envs/staging`.

## What the modules must never contradict

- **Tunnel-only origin, no inbound ports:** `vm_host` creates an OCI security list with an
  egress rule and **no ingress rule**, and no Lightsail public-port resource. `tunnel` is the
  only ingress (`http://caddy:80`); `compose_stack` publishes no host port except the worker's
  loopback metrics scrape (`127.0.0.1:9464`). `vm_host.inbound` is an explicit output statement
  the future plan must preserve.
- **Cloudflare in front of every hostname** (OD-20, ADR-013 A3), guest shell cache rule keyed
  on `/_shell/` only — tokens are never a cache key (ADR-002 A5 §5, dns_edge `shell_cache`).
- **Separate analytics database** (ADR-012 A1): `compose_stack` runs `analytics-db` as its own
  Postgres container/volume; `postgres_selfhost` renders a separate
  `analytics-postgresql.conf` with its own buffers and connection limit.
- **Guest host sets no cookies** (ADR-002 A4): no cookie/CORS grant to the guest host is
  written by these modules; the media custom domain is on the derivatives bucket only.
- **RPO ≤ 60 s** (OD-25): `archive_timeout` is validated to 30..60 seconds and rendered into
  `postgresql.conf` with pgBackRest `archive-push`.
- **No credential in the tree:** every credential is a variable with `sensitive = true` and no
  default (`cloudflare_api_token`, `cloudflare_tunnel_secret`, `doppler_token`,
  `secret_values`); the Doppler store half stays off (`manage_doppler = false`) until A6.

## What is proven on this machine (P5-14a)

- `tofu version` → OpenTofu v1.13.11 on windows_amd64.
- `tofu fmt -check -recursive infra/` → exit 0; a planted unformatted file made it exit 3,
  removed → exit 0.
- `tofu validate` → exit 0 for `envs/staging` and `envs/prod`; a planted undefined module
  output made staging validate exit 1, reverted → exit 0.
- Credential grep over `infra/` found no credential-shaped string (patterns listed on the
  card `t_92d7cb7d`).
- `tofu init -backend=false` downloaded the five providers from `registry.opentofu.org`
  (signed, key IDs in `tooling/DOWNLOADS.md`); `.terraform.lock.hcl` pins them.

**Not proven / not run:** `tofu plan` or `apply` (needs the owner's accounts), real DNS,
tunnel creation, R2 bucket creation, Doppler projects, any deploy, any restore timing.

## Owner inputs still missing before a first `tofu plan` can mean anything

| Input | Needs | Source / OQ |
|---|---|---|
| Domain registration + nameservers on Cloudflare | Cloudflare zones must exist | **OQ-05** (`OWNER_QUEUE.md`), Q-P5-5 |
| Cloudflare account id + scoped API token; Cloudflare zone plans | account A3 | **OQ-11** |
| Oracle Cloud tenancy (Pay-As-You-Go), API key + fingerprint, home region **ap-mumbai-1 or ap-hyderabad-1** | account A2 | **OQ-11**; region choice is in OD-20/PHASE5-READINESS §4.1 A2, not fixed by a decision |
| AWS account for repo2 (separate from anything personal) + repo2 bucket name; Lightsail staging bundle + key pair (default `medium_2_0` is PROPOSED, not decided) | accounts A2/A4 | **OQ-11**; VM size/backup targets have **no OQ id** in `OWNER_QUEUE.md` |
| OCI Object Storage bucket (repo1) — namespace comes from the tenancy | account A5 | **OQ-11** |
| Doppler account + environment slugs (`stg`/`prd` defaults are PROPOSED) | account A6 | **OQ-11** |
| Staff/partner IdP + allowed email domains for Cloudflare Access | accounts A3/A7 | **OQ-11**; not named in the queue |
| SSH public key for the ops user; actual secret values for the 15 contract names | owner/deploy | no OQ id |

Existing decisions that were **not** re-litigated: hostnames (OD-11, ADR-002 A4),
Postgres 17 + separate analytics DB (ADR-001/012 A1), R2 + S3 `ap-south-1` repo2 (ADR-010,
ADR-013 A3), 2 OCPU / 12 GB Always Free cap and images promoted unchanged (OD-20, CI_CD §5),
Redis-compatible Valkey 8 `noeviction` (PHASE5-READINESS §1 row 7).

## Next (P5-14b, not this card)

Remote state bucket + locking; provider credentials and first `tofu plan` per environment;
`deploy.sh` implementation for CI_CD.md §7 (refuses to run today — exit 78); staging deploy of
the P5-13 image and `/ready`; plan asserts "no inbound ports, Tunnel-only origin".
