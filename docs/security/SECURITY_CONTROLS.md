# Security Controls Catalogue

| Field | Value |
|---|---|
| Owner | Agent 10 |
| Status | DRAFT v0.2 (T-029, 2026-11-10): owner-approved abuse, login, payment and stage-hardening controls added |
| Target | OWASP ASVS 4.0.3 / 5.0 Level 2 for the website and API; L2 + MFA for the admin and partner portals (NFR-SE-01) |
| Decisions | ADR-013 A3, ADR-014 A2, ADR-019, ADR-020, ADR-007 A2-A3; owner decisions L-12..L-19, OD-20 |
| Map | Each control has an ID (SC-xx), an owner and a verification method. IDs are stable; new controls are added at the end of their group. |

⚖ marks a control whose legal basis or wording needs counsel.

## V1 / Architecture

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-01 | Only `api` and `worker` hold database credentials. Frontends use the typed API client (ADR-001). | 02 | dependency-cruiser rule; infrastructure review |
| SC-02 | **Cookie-less guest host.** Guest runtime on `invite.invitationhub.store` sets no cookies; the only cookie it receives is the host viewer hint (`Domain=invitationhub.store`, HMAC-signed, HttpOnly, no privilege; ADR-002 Amendment 6, L-27). Website and portal sessions use `__Host-` host-only cookies; state changes need own-origin `Origin` plus a CSRF token; CORS own-origin only; no dangling DNS. Portals on the separate domain `invitationhub.site`. | 02 / 04 | Config test; cookie-scope test; a forged or missing viewer hint changes nothing but the locked gallery view (A04-10, A04-11); DNS audit |
| SC-03 | Module boundary: `ai` cannot import money modules. Only `payments`, `orders`, `commissions`, `payouts` and `ledger` write ledger tables (database grants). | 02 / 06 | CI boundary check; grant test |

## V2 Authentication / V3 Session

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-10 | Better Auth in the API; separate realms and cookies for customer, staff and partner (ADR-014) | 05 | Integration tests |
| SC-11 | Passwords use argon2id (memory ≥ 19 MiB, t=2, p=1), hashed off the request thread. | 05 | Unit and load test |
| SC-12 | Login, magic-link and password-reset requests are throttled in Valkey: per account (5 failures per 15 min, then progressive delay), per IP, per device cookie. Generic error messages. Phone OTP is off at launch; if the admin enables it, the same limits apply. | 05 | Abuse tests |
| SC-13 | Breached-password check (k-anonymity range API) at signup and password change. Minimum length 10. No composition rules. | 05 | Unit test |
| SC-14 | MFA (TOTP or passkey) is **mandatory for staff**. It is required for partners before their first payout (at verification). Optional for hosts, and prompted when a host sets up a shagun UPI ID. | 05 | Policy test |
| SC-15 | Sessions are database-backed and revocable. Cookies are HttpOnly, Secure, SameSite=Lax, scoped to the realm host. Idle timeout 30 min for staff, 30 days rolling for customers. A password change or a UPI-change cancel revokes the account's other sessions. | 05 | Tests |
| SC-16 | Step-up re-authentication (within 5 min) for: UPI ID change, influencer bank/UPI change, refund approval, payout approval, payout-mode change, price/commission/tax/fee-rule change, gateway switch, kill switch or credential change, event stop and unstop, retention-setting change, role grant, data export, account deletion | 05 / 08 | Policy test |
| SC-17 | **Bot protection (Cloudflare Turnstile)** on signup, login, RSVP and report forms, plus open RSVP and passcode entry (L-16). Tested in WhatsApp, Instagram, Facebook and Telegram in-app browsers. On an RSVP with a valid guest token, a Turnstile failure never blocks the guest; it becomes a bot-score signal (SC-88). | 04 / 05 | E2E on real devices |
| SC-18 | **Login methods (L-15, ADR-014 A2).** Customer and partner realms: email (password or magic link) and Facebook Login at launch. Google sign-in and phone OTP are implemented as providers but **off**; only an admin toggle (audited) turns them on. A social login links to an existing account only when the provider reports a verified email; no auto-merge on unverified email. Staff realm unchanged. | 05 | Integration tests; toggle audit test |
| SC-19 | **Partner signup is instant** (L-12): email or Facebook login gives a promo code, referral link and QR at once, with no KYC and no admin approval. Payouts stay locked until just-in-time verification (SC-105) and MFA (SC-14). | 05 / 08 | Policy test |

## V4 Access control

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-20 | Policy engine `can(actor, action, resource)`. Every service function calls it. Default is deny. | 02 / 05 | Generated allow/deny matrix tests (release gate) |
| SC-21 | Tenant, workspace, event and co-host scoping injected by repository helpers. Postgres RLS on guest, media, gift, money, KYC, risk and audit tables, using `app.tenant_id` / `app.actor_id` set per transaction (ADR-005). | 06 | RLS tests with a deliberately unscoped query |
| SC-22 | Guest token is a scoped capability: one event and one guest, limited actions (view own functions, RSVP, blessing, shagun declaration, photo upload when enabled, like, report). It never reaches host APIs. | 05 | Tests |
| SC-23 | Staff access to customer data needs a permission plus a reason, and is audit-logged. There is no implicit bypass. | 05 | Tests |
| SC-24 | **Maker-checker** on: refunds above a threshold; payouts in MANUAL mode above the threshold (BR-37); every payout-mode change; discounts at or above BR-15; financial rule changes; gateway routing, provider and credential changes; role grants. The requester can never be the approver (database check). The only one-person money action is the gateway kill switch or rollback, which carries a 24 h review (SC-101). | 08 | Tests |
| SC-25 | Only the API issues object-storage access, as presigned URLs bound to object and method, with TTL ≤ 5 min (GET) or ≤ 15 min (PUT) | 05 | Tests |
| SC-26 | **Restricted views** (Risk tab evidence, deep-investigation analytics, Mismatch tab, verification evidence, preserved content) need a named role (`risk`, `finance`, `trust_safety`), a reason per session, and are audit-logged. Exports are watermarked with the viewer and time. | 05 / 10 | Policy test; audit test |

## V5 Validation, sanitisation, encoding

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-30 | zod contracts on every input, with bounds on every string, array and record | 05 | Contract tests |
| SC-31 | URL fields accept `https:` only, via an explicit regex plus `URL` parse with a protocol allow-list, validated again at render (`safeHref`). Map URLs restricted to a host allow-list. | 05 / 04 | XSS corpus |
| SC-32 | React escaping is the default. `dangerouslySetInnerHTML` is banned except through a reviewed sanitiser (DOMPurify, strict profile) for template rich text | 04 | ESLint rule |
| SC-33 | Template variables are escaped and length-bounded, and fall back when missing (ADR-003) | 04 | Template QA corpus |
| SC-34 | CSV/XLSX export neutralises formulas: cells starting with `= + - @ \t \r` are prefixed with `'` | 05 | Unit test |
| SC-35 | Dates are ISO-8601 validated, and timezones come from an IANA allow-list | 05 | Contract tests |
| SC-36 | No server-side fetching of user-supplied URLs (SSRF). If ever needed: allow-list, DNS-rebinding protection, egress proxy. | 05 / 12 | Code review |
| SC-37 | **External links in invitation text** (L-18 / ADR-019): only domains on the admin-managed allow-list (e.g. Maps, official venue sites) are rendered as links; anything else renders as plain text. Every allowed link is checked against a URL-reputation service by **lookup**, not by fetching, at save time and again on a schedule. Always blocked: URL shorteners, IP-literal hosts, punycode look-alikes, file extensions such as `.apk`, `.exe`, `.zip`, `.pdf`. A blocked attempt is shown to the host with a reason and raises the risk score. | 05 / 10 | Link corpus |
| SC-38 | **No file or APK uploads.** Anything shown to guests accepts verified images only (JPEG, PNG, WebP, HEIC → re-encoded), checked by magic bytes and re-encoded; SVG, documents, archives, APKs and executables are rejected. AI-import source files (CSV, XLSX, PDF, image) stay private to the host's import, are never shown or downloadable by anyone else, and are deleted within 7 days. | 05 | Upload corpus |

## V8 Data protection / V9 Communications

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-40 | TLS 1.2+ everywhere. HSTS (`max-age=63072000; includeSubDomains; preload` after validation). Origin traffic only through Cloudflare Tunnel (SC-90). | 12 | Scanner |
| SC-41 | Encryption at rest for the database volume, backups (SC-93) and buckets | 12 | Infra review |
| SC-42 | Token ciphertexts use AES-256-GCM with **AAD = guest_link_id** and a stored `kid`. Keys in the secrets manager or KMS. Rotation re-encrypts lazily; old keys kept for decrypt only until re-encryption completes. | 10 / 05 | Unit tests; rotation drill |
| SC-43 | No PII or secrets in logs. The structured logger redacts by key list (phone, email, token, signature, upi, vpa, account, pan). Tokens logged as hash prefix only. | 02 | Log-scrape test |
| SC-44 | Guest pages set `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow` and `Cache-Control: private` (per-guest JSON) | 04 | Header test |
| SC-45 | Personal data minimisation per DATA_GOVERNANCE §2. Export and deletion workflows. | 10 | Tests |
| SC-46 | **Influencer KYC data** (DATA_GOVERNANCE §10): PAN stored as a keyed hash (HMAC-SHA256 with a secret pepper, for duplicate detection), a masked form for display, and an AES-256-GCM ciphertext (AAD = influencer ID) decryptable only by the TDS export job and `finance` with step-up. Bank and UPI details as rail beneficiary tokens plus masked forms; any full account number needed for lazy registration on a second rail is encrypted the same way. Verification evidence encrypted. All reads audit-logged. | 05 / 10 | Unit tests; access-log test |
| SC-47 | Host UPI IDs stored encrypted with a masked display form; the verified name is stored with its provider reference and time. | 05 | Unit test |

## V14 Configuration / headers

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-50 | **Nonce-based CSP** per response: `script-src 'nonce-…' 'strict-dynamic'`; `object-src 'none'`; `base-uri 'none'`; `frame-ancestors 'none'`; `img-src` limited to own CDN, media host and Maps; `connect-src` limited to the API and Turnstile. No `unsafe-inline`. Report-only first, then enforce. | 04 / 10 | Header test plus CSP reports |
| SC-51 | Other headers: `X-Content-Type-Options: nosniff`, `Permissions-Policy` (camera and microphone off except on upload pages), `Cross-Origin-Opener-Policy: same-origin` | 04 | Header test |
| SC-52 | Startup config validation (zod) **fails closed**. In production: no sandbox or demo mode, no test keys for any provider, no placeholder secrets, required secrets present. | 02 / 08 | Boot test |
| SC-53 | `.gitignore` covers `.env*`, `*.db`, build output. Secret scanning (gitleaks) pre-commit and in CI. | 12 | CI |
| SC-54 | Seed scripts are dev-only. Production images exclude seed tooling; no fixed credential or token. | 06 / 12 | Image scan |
| SC-55 | Health endpoint is minimal publicly (status only). Integration detail requires authentication. | 05 | Test |
| SC-56 | `api.invitationhub.store` serves **webhooks only**: one path per provider, signature-verified, WAF-restricted; every other path returns 404. | 05 / 12 | Route test; WAF review |

## Rate limits and smart soft limits

Owner rule L-17: genuine hosts are never blocked. **SOFT** limits raise the risk score and alert the admin; only **HARD** limits (bot-like speed, or credential attacks) block at once. Every threshold is admin-set in `soft_limit_rules` (versioned, audited). Limits run in Valkey and fail closed for auth and money (ADR-013 A1).

| Class | Key | HARD (blocks) | SOFT (score + alert) | Endpoints |
|---|---|---|---|---|
| RL-AUTH | account + IP + device | 5 failures / 15 min / account; 20 / 15 min / IP | New-device logins, geo jumps | login, magic link, reset |
| RL-TOKEN | IP + token-hash prefix | > 20 unknown tokens / min / IP (enumeration) | Unusual open volume | guest link, guest-view |
| RL-GUEST-WRITE | token + IP | Bot-speed bursts (e.g. > 5 / s) | > 10 RSVP changes / h / token; > 20 blessings / h / IP | RSVP, blessing, shagun declaration |
| RL-UPLOAD | token or user + event | Bot-speed bursts; event storage quota | > 50 photos / h / uploader | upload init |
| RL-MONEY | user | Bot-speed bursts | > 10 quotes / min; > 5 orders / 10 min | quote, order, coupon apply |
| RL-COUPON | user + IP | > 30 code attempts / h | > 10 code attempts / h | coupon validate |
| RL-AI | user + tenant | Daily quota; token caps | — | AI import, transliteration |
| RL-MEDIA-URL | viewer | > 1,000 signed URLs / 10 min | > 300 / 10 min | media URL issuance |
| RL-EXPORT | user | — | > 5 exports / h | guest/CSV exports |
| RL-WEBHOOK | provider IP ranges + WAF | Edge rule | — | webhooks |
| RL-SIGNUP | IP + device | Bot-speed bursts | Many accounts per device or IP | signup (customer, partner) |
| RL-SEND | user + event | Bot-speed link generation | Link and email velocity unusual for account age | tap queue, email auto-send |
| RL-REPORT | IP + device + token | Bot-speed bursts | > 10 reports / h / reporter | report forms |
| RL-UPI | user | > 3 UPI change attempts / day | Any change from a new device | UPI payee settings |

Defaults are proposals; the admin changes them. Host links and sending are never delayed by a SOFT limit. The client IP comes **only** from `CF-Connecting-IP`; client `X-Forwarded-For` is ignored, and the origin is reachable only through the Tunnel.

## V7 Logging / audit

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-60 | `audit_log` is append-only and partitioned monthly. Fields: actor, realm, action, resource, before/after diff (PII-minimised), reason, request ID, IP (truncated), time. Covers money, permissions, publishing, price and rule changes, gateway switches and kill switches, payout-mode changes, event stop/unstop, retention changes, exports, restricted-view access, deletions. | 05 | Tests |
| SC-61 | Security events (auth failures, enumeration, CSP reports, webhook signature failures, rate-limit trips, blocked links, upload rejections) go to dashboards with alerts | 12 | Alert tests |
| SC-62 | Processing logs retained ≥ 1 year (DPDP Rule 8(3)). Access to logs is restricted and logged. | 12 | Config review |
| SC-63 | **Evidence preservation** for risk cases, reports and rejected uploads: case evidence (timeline, linked accounts, links, payments metadata, report text) is frozen on case close or stop, kept in the restricted store per DATA_GOVERNANCE §8 (R-RISK, R-UGC-PRES) and exportable for law-enforcement requests under legal review. | 10 / 05 | Tests |

## V10 / V14 Supply chain and CI

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-70 | Lockfiles committed. Dependency updates by pull request with review. No install scripts from untrusted packages (allow-list `onlyBuiltDependencies`). | 12 | CI |
| SC-71 | SCA (OSV/npm audit) blocks on high/critical. SAST (Semgrep ruleset for TS/React/Node). Container image scan (Trivy). IaC scan. SBOM per image. Images built for arm64 and amd64. | 12 | CI gates |
| SC-72 | DAST (OWASP ZAP baseline) on staging for every release candidate | 11 | CI |
| SC-73 | Templates are data only (ADR-003): no uploaded JS; asset types allow-listed; music licence check before publishing | 04 | Validator tests |

## Abuse prevention and trust and safety (ADR-019, L-16..L-19)

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-80 | **Upload-time photo scan.** Every photo is scanned before it is accepted: the `ai` module's image classifier (nudity, violence, other violations) plus **CSAM hash matching** through a specialist service ⚖. A failing photo is rejected with the message "This content violates the rules and cannot be shared." Uncertain results go to a review queue and are not shown until reviewed. A CSAM match is blocked, never shown to anyone including the host, preserved, reported per law, and the uploader is suspended. Every result is stored in `moderation_scans`. Thresholds are admin-set. | 05 / 10 | Classifier test set; vendor test hashes |
| SC-81 | **Report button** on every invitation and every photo, with categories (fraud or fake event, impersonation, nudity, harassment, child safety, spam, other). Reports open trust-and-safety tickets with SLA timers (DATA_GOVERNANCE §6). | 04 / 05 | E2E |
| SC-82 | **Reported photos are hidden pending review by default** (L-19). The admin can switch to threshold mode (hide at N reports, immediate for severe categories, BR-92). Hiding invalidates signed URLs and purges the CDN. Review follows the IT Rules timelines. | 05 / 10 | Tests |
| SC-83 | **UPI verified-name display.** When a host registers a UPI ID, a payout rail's UPI lookup returns the holder name; guests see "goes to: <name>, verified" next to the intent button, the QR and "Copy UPI ID" (OD-04a; the `upi://pay` intent is expected to fail under NPCI OC-76A, its failures are tracked for the admin, and the sheet falls back to QR and copy). A mismatch between that name and the host's account name or the invitation's names raises the risk score; it never blocks the host. | 08 / 05 | Tests |
| SC-84 | **UPI change protection.** Changing the UPI ID needs step-up re-authentication, then a **24 h cooling period**; alerts go to every host channel with a one-click "this wasn't me" that cancels the change and revokes other sessions. The previous verified UPI ID stays in effect until cooling ends. | 05 / 08 | Tests |
| SC-85 | **Gifting cool-down** for new events: the shagun panel appears only after an admin-set period from publishing. Invitation links are never delayed. | 05 | Tests |
| SC-86 | **Guest disclaimer** on the shagun panel: shagun goes directly to the host; InvitationHub does not receive, hold or refund it; check the name before paying ⚖ (L-PAY-09). Shown in the invitation's language. | 04 / 10 | Content review |
| SC-87 | **Smart soft limits** (L-17): see the rate-limit table. Unusual activity raises the risk score and alerts the admin; only bot-like speed is blocked at once. | 05 / 10 | Abuse tests |
| SC-88 | **Risk scoring** (`risk` module): per account and per event, from account age, link and guest velocity, sensitive names (celebrity, bank, government; admin-managed list), UPI-name mismatch, blocked or suspicious links, reports, Cloudflare bot score and similarity to confirmed fraud. Rules-based and in-house; weights and thresholds are admin-set and versioned. Cases above threshold appear in the admin **Risk tab** with evidence, and admins have **deep-investigation** views (timeline, linked accounts, events, links, reports, payment metadata, similar cases) with export (SC-26). | 10 design / 05 build | Rule tests; replay of seeded cases |
| SC-89 | **Admin-only stop.** Only an authenticated staff action, with step-up and a reason, can stop an event (`events.suspend`). The system **never** stops an event or delays host links by itself; scores, limits and reports only alert. A stop hides the shagun panel and shows guests a neutral unavailable page; it is reversible (unstop) and audit-logged. Allowed automatic actions are limited to the owner-approved ones: rejecting a violating upload (SC-80), hiding a reported photo (SC-82), blocking bot-like speed (SC-87), holding a suspicious commission (BR-33). | 05 / 10 | Static call-site test; runtime test |

## Near-free stage hardening (ADR-013 A3, `HOSTING_COMPARISON.md` §9.10.6)

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-90 | **Origin locked to Cloudflare.** The VM is reachable only through Cloudflare Tunnel: no inbound ports open (host firewall and Oracle security list deny all inbound), no public database or Valkey port. SSH only through Cloudflare Access with keys and MFA. | 12 | External port scan; config review |
| SC-91 | **MFA everywhere.** Staff (SC-14) plus every infrastructure and provider console: Oracle, AWS (backup account), Cloudflare, Cashfree, Razorpay, PayU, payout rails, domain registrar, GitHub, secrets manager, email provider, Facebook developer app. Passkey or TOTP; break-glass credentials sealed and tested. | 12 / 10 | Quarterly access review |
| SC-92 | **Container limits and hardening.** CPU and memory limits per container; worker concurrency caps (e.g. `cpus: 0.75`, concurrency 1 for image jobs); non-root users; read-only root filesystems where possible; no Docker socket mounts; internal networks for Postgres and Valkey; disk alerts at 70%. | 12 | Compose lint; load test |
| SC-93 | **Two encrypted India backup stores.** pgBackRest with `archive_timeout = 30s` (OD-25) to OCI Object Storage (home region) and S3 `ap-south-1` in a **separate AWS account**, repository encryption on, passphrase injected from the secrets manager. Backup credentials are write-only (no delete); versioning or object lock where available. A **nightly automated restore test** runs the ledger invariants. | 12 / 06 | Nightly restore report |
| SC-94 | **Cloudflare Pro** in front: OWASP managed ruleset, rate rules, Turnstile, cache rules with `stale-if-error`; AI crawlers allowed on marketing pages only (admin toggle), always blocked on guest and app hosts. | 12 | Config review |
| SC-95 | **Patching.** Unattended OS security updates; container images rebuilt weekly and scanned (SC-71); Postgres and Valkey minor updates monthly. | 12 | Patch report |
| SC-96 | **Rebuild, don't clean.** IaC rebuilds the stack on Oracle or Lightsail; drilled quarterly. A suspected VM compromise is answered by rebuild plus secret rotation, never by in-place cleanup. | 12 | Drill record |
| SC-97 | **Secrets at runtime.** Secrets are injected from the secrets manager at container start; none in compose files, images or the repository; separate secrets per environment. | 12 | Image scan; gitleaks |

## Payments and payouts (ADR-007 A2-A3, ADR-020)

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-100 | **Per-provider credentials and webhook secrets** live in the secrets manager and are referenced from `provider_configs` by key ID only. Test credentials are refused in production (SC-52). | 08 / 12 | Boot test |
| SC-101 | **Gateway switch governance.** One-click switches, new providers, weights and credential changes need maker-checker and step-up. The **kill switch** and rollback can be pulled by one admin with a mandatory reason; a second admin must review within 24 h, or the owner is paged. Every change is audit-logged with before/after and can be rolled back in one click. | 08 / 10 | Policy tests; drill |
| SC-102 | **Bounded auto-failover.** Health breakers move only new checkouts and unsubmitted payout batches, and only among providers an admin already ENABLED. Automation cannot enable a provider or change credentials. | 08 | Failover tests |
| SC-103 | **Original-gateway pinning.** Refunds, disputes, settlements and UNKNOWN payouts are always handled on the originating provider; refunds go only to the original payment method. | 08 | Payment suite |
| SC-104 | **Payout controls.** AUTO or MANUAL mode (maker-checker to change). AUTO pays only when every automated check passes and the amount is within per-payout and daily caps; anything else goes to the manual queue. Each payout carries an immutable, SHA-256-hashed proof bundle referenced by its ledger journal. | 08 | Payment suite |
| SC-105 | **Just-in-time influencer verification.** At the first payout: PAN check, bank/UPI holder name, PAN-bank name match, duplicate PAN/bank, self-referral. Auto-approve only when names match and every fraud check passes; otherwise the Mismatch tab (SC-26). | 08 / 05 | Tests |
| SC-106 | **Influencer bank/UPI change**: step-up, re-verification, 72 h payout freeze, notifications to the previous channels. | 08 / 05 | Tests |
| SC-107 | **Web push keys (L-30).** The VAPID private key lives in the secrets manager, never in config or the client, is rotated with the other secrets, and only the notifications worker reads it. A push carries only the notice text (no guest names, photos or links with tokens); a subscription is deleted when the push service reports it gone and with the account. | 05 / 10 | Secret scan; payload test; subscription clean-up test |

## Penetration test plan

| When | Scope | Who |
|---|---|---|
| Before the R1 public launch | Website, API, guest host, auth (email, Facebook), payments on every adapter (sandbox), gateway admin controls, uploads and scanning, link allow-list, UPI safety, risk tooling, the Tunnel-only VM | External CERT-In-empanelled or equivalent firm ⚖ |
| Before influencer payouts go live | Partner realm, verification, payouts and proof bundles, admin realm, ledger APIs | External |
| Annually, and after a major architecture change (e.g. the move to M1-HA) | Full scope | External |

Findings are tracked in `TASK_REGISTRY.md`. Critical and high findings block release.

## Release security gate checklist (Agent 10 signs; required for production)

- [ ] Authorization matrix tests green, including co-host scopes and per-guest function composition; no untested route
- [ ] IDOR and cross-tenant suite green
- [ ] XSS and link corpus green on guest, host and admin pages; CSP enforced (not report-only)
- [ ] Upload corpus green; no non-image upload accepted; classifier and CSAM-hash pipeline active before the gallery ships ⚖
- [ ] Report button live on invitations and photos; hide-on-report default verified
- [ ] UPI verified-name, change cooling and gifting cool-down tests green
- [ ] Admin-only stop test green (no automated caller of `events.suspend`)
- [ ] Turnstile verified in WhatsApp, Instagram, Facebook and Telegram WebViews
- [ ] Token tests green; no tokens in logs
- [ ] Payment suite green on every enabled adapter; switch, kill-switch, rollback and failover drill done; config fail-closed boot test green in a production-like environment
- [ ] Secrets in the manager; gitleaks clean; no default or seed credentials
- [ ] Stage hardening: port scan clean (Tunnel only), MFA on every console, container limits set, both backup stores receiving WAL, last nightly restore green
- [ ] SCA/SAST/container/IaC scans: no open critical/high
- [ ] DAST baseline clean or risk-accepted with an owner and a date
- [ ] Rate and soft limits configured; enumeration alert tested
- [ ] Audit log covers the action list in SC-60 (test)
- [ ] Privacy controls from DATA_GOVERNANCE §3 due for this release implemented
- [ ] Incident runbooks reviewed; on-call (owner + one person) paging tested
- [ ] Penetration test (if due) completed; criticals and highs closed
