# Security Controls Catalogue

| Field | Value |
|---|---|
| Owner | Agent 10 |
| Status | DRAFT v0.1 (proposed) |
| Target | OWASP ASVS 4.0.3 / 5.0 Level 2 for Website A and the API; L2 + MFA for Website B (NFR-SE-01) |
| Map | Each control has an ID (SC-xx), an ASVS chapter, an owner and a verification method |

## V1 / Architecture

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-01 | Only `apps/api` and `apps/worker` hold database credentials. Frontends use the typed API client (ADR-001). | 02 | dependency-cruiser rule; infrastructure review |
| SC-02 | **Separate guest origin.** The guest runtime is served from a dedicated host (e.g. `inv.<domain>`, decided with OD-11). It has no host or staff cookies, and its CSP `connect-src` is limited to the API. | 02 / 04 | Config test; cookie-scope test |
| SC-03 | Module boundary: `ai` cannot import money modules. Only money modules write ledger tables (database grants). | 02 / 06 | CI boundary check; grant test |

## V2 Authentication / V3 Session

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-10 | Better Auth in the API; separate realms and cookies for customer, staff and partner (ADR-014) | 05 | Integration tests |
| SC-11 | Passwords use argon2id (memory ≥ 19 MiB, t=2, p=1, per OWASP guidance), hashed asynchronously off the request thread. Legacy scrypt is re-hashed on login. | 05 | Unit and load test (fixes S-4 event-loop blocking) |
| SC-12 | Login, OTP and password-reset are throttled in Redis: per account (5 failures per 15 min, then progressive delay), per IP, per device cookie. Generic error messages. | 05 | Abuse tests (fixes S-4, S-16) |
| SC-13 | Breached-password check (k-anonymity range API) at signup and password change. Minimum length 10. No composition rules. | 05 | Unit test |
| SC-14 | MFA (TOTP or passkey) is mandatory for staff. It is required for partners before payouts are enabled, and optional for hosts. | 05 | Policy test |
| SC-15 | Sessions are database-backed and revocable. Cookies are HttpOnly, Secure, SameSite=Lax, scoped to the realm host. Idle timeout is 30 min for staff and 30 days rolling for customers. Changing the password revokes the account's other sessions. | 05 | Tests (fixes S-17) |
| SC-16 | Step-up re-authentication (within 5 min) for: bank/VPA change, refund approval, payout approval, price/commission/tax-rule change, role grant, data export, account deletion | 05 / 08 | Policy test |
| SC-17 | Bot protection (Turnstile) on signup, open RSVP and passcode entry | 04 / 05 | E2E |

## V4 Access control

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-20 | Policy engine `can(actor, action, resource)`. Every service function calls it. Default is deny. | 02 / 05 | Generated allow/deny matrix tests (release gate) |
| SC-21 | Tenant, workspace and event scoping injected by repository helpers. Postgres RLS on guest, media, gift, money and audit tables, using `app.tenant_id` / `app.actor_id` set per transaction (ADR-005; spike in Phase 5). | 06 | RLS tests with a deliberately unscoped query |
| SC-22 | Guest token is a scoped capability: one event and one guest, limited actions (view, RSVP, blessing, gift-declare, upload when enabled, like). It never reaches host APIs. | 05 | Tests |
| SC-23 | Staff access to customer data needs a permission plus a reason, and is audit-logged. There is no implicit bypass (replaces the `ADMIN` bypass). | 05 | Tests |
| SC-24 | Maker-checker on refunds above a threshold, all payouts, discounts at or above BR-15, financial rule changes, and role grants. The requester can never be the approver (database check). | 08 | Tests |
| SC-25 | Only the API issues object-storage access, as presigned URLs bound to object and method, with TTL ≤ 5 min (GET) or ≤ 15 min (PUT) | 05 | Tests |

## V5 Validation, sanitisation, encoding

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-30 | zod contracts on every input, with bounds on every string, array and record (fixes the unbounded `design` record) | 05 | Contract tests |
| SC-31 | URL fields accept `https:` only, via an explicit regex plus `URL` parse with a protocol allow-list. Validated again at render (`safeHref`). Map URLs restricted to a host allow-list (Google Maps). | 05 / 04 | XSS corpus (fixes S-3) |
| SC-32 | React escaping is the default. `dangerouslySetInnerHTML` is banned except through a reviewed sanitiser (DOMPurify, strict profile) for template rich text | 04 | ESLint rule |
| SC-33 | Template variables are escaped and length-bounded, and fall back when missing (ADR-003) | 04 | Template QA corpus |
| SC-34 | CSV/XLSX export neutralises formulas: cells starting with `= + - @ \t \r` are prefixed with `'` | 05 | Unit test (fixes C-8) |
| SC-35 | Dates are ISO-8601 validated, and timezones come from an IANA allow-list | 05 | Contract tests |
| SC-36 | No server-side fetching of user-supplied URLs (SSRF). If ever needed: allow-list, DNS-rebinding protection, egress proxy. | 05 / 12 | Code review |

## V8 Data protection / V9 Communications

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-40 | TLS 1.2+ everywhere. HSTS (`max-age=63072000; includeSubDomains; preload` after validation). TLS between services. | 12 | Scanner |
| SC-41 | Encryption at rest for the database, backups and buckets (provider-managed keys minimum, KMS keys for backups) | 12 | Infra review |
| SC-42 | Token ciphertexts use AES-256-GCM with **AAD = guest_link_id** and a stored `kid`. Keys live in KMS or the secrets manager. Rotation re-encrypts lazily; old keys are kept for decrypt only until re-encryption completes. | 10 / 05 | Unit tests; rotation drill (fixes S-9 fallback, adds AAD and kid) |
| SC-43 | No PII or secrets in logs. A structured logger redacts by key list (phone, email, token, signature, vpa, account). Tokens are logged as hash prefix only. | 02 | Log-scrape test |
| SC-44 | Guest pages set `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow` and `Cache-Control: private` (per-guest JSON) | 04 | Header test |
| SC-45 | Personal data minimisation per DATA_GOVERNANCE §2. Export and deletion workflows. | 10 | Tests |

## V14 Configuration / headers

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-50 | **Nonce-based CSP** per response: `script-src 'nonce-…' 'strict-dynamic'`; `object-src 'none'`; `base-uri 'none'`; `frame-ancestors 'none'`; `img-src` limited to own CDN, media CDN and Maps; `connect-src` limited to the API. No `unsafe-inline`. Report-only first, then enforce. | 04 / 10 | Header test plus CSP reports (fixes S-19) |
| SC-51 | Other headers: `X-Content-Type-Options: nosniff`, `Permissions-Policy` (camera and microphone off except on upload pages), `Cross-Origin-Opener-Policy: same-origin` | 04 | Header test |
| SC-52 | Startup config validation (zod) **fails closed**. In production: no sandbox or demo mode, no test keys, no placeholder secrets, required secrets present. | 02 / 08 | Boot test (fixes S-2, S-9) |
| SC-53 | `.gitignore` covers `.env*`, `*.db`, build output. Secret scanning (gitleaks) runs pre-commit and in CI. | 12 | CI (fixes S-20) |
| SC-54 | Seed scripts are dev-only. Production images exclude seed tooling, and there is no fixed credential or token. | 06 / 12 | Image scan |
| SC-55 | Health endpoint is minimal publicly (status only). Integration detail requires authentication. | 05 | Test (fixes S-16) |

## Rate limiting classes (Redis, trusted client IP from the edge only)

| Class | Key | Default limit (configurable) | Endpoints |
|---|---|---|---|
| RL-AUTH | account + IP + device | 5 failures / 15 min / account; 20 / 15 min / IP | login, OTP, reset |
| RL-TOKEN | IP + token-hash prefix | 60 req / min / IP; enumeration alert at > 20 unknown tokens / min / IP | `/i/*`, `/v1/guest-view/*` |
| RL-GUEST-WRITE | token + IP | 10 RSVP changes / h / token; 20 blessings / h / IP | RSVP, blessing, gift-declare |
| RL-UPLOAD | token or user + event | 50 files / h / uploader; event quota by entitlement | upload init |
| RL-MONEY | user | 10 quotes / min; 5 orders / 10 min | quote, order, coupon apply |
| RL-COUPON | user + IP | 10 code attempts / h | coupon validate |
| RL-AI | user + tenant | Daily quota by entitlement; token caps | AI import, assistant |
| RL-MEDIA-URL | viewer | 300 signed URLs / 10 min | media URL issuance |
| RL-EXPORT | user | 5 exports / h | guest/CSV exports |
| RL-WEBHOOK | provider IP ranges + WAF | Edge rule | webhooks |

The client IP is taken **only** from the edge-provided header (e.g. `CF-Connecting-IP`), with origin access restricted to edge IP ranges. `X-Forwarded-For` from clients is ignored (fixes S-5).

## V7 Logging / audit

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-60 | `audit_log` is append-only and partitioned monthly. Fields: actor, realm, action, resource, before/after diff (PII-minimised), reason, request ID, IP (truncated), time. Covers money, permissions, publishing, price and rule changes, exports, staff data access, deletions. | 05 | Tests |
| SC-61 | Security events (auth failures, enumeration, CSP reports, webhook HMAC failures, rate-limit trips) go to SIEM-style dashboards with alerts | 12 | Alert tests |
| SC-62 | Processing logs are retained ≥ 1 year (DPDP Rule 8(3)). Access to logs is restricted and logged. | 12 | Config review |

## V10 / V14 Supply chain and CI

| ID | Control | Owner | Verify |
|---|---|---|---|
| SC-70 | Lockfiles committed. Renovate pull requests with review. No install scripts from untrusted packages (allow-list `onlyBuiltDependencies`). | 12 | CI |
| SC-71 | SCA (OSV/npm audit) blocks on high/critical. SAST (Semgrep ruleset for TS/React/Node). Container image scan (Trivy). IaC scan (Checkov/tfsec). SBOM per image. | 12 | CI gates |
| SC-72 | DAST (OWASP ZAP baseline) on staging on every release candidate | 11 | CI |
| SC-73 | Templates are data only (ADR-003): no uploaded JS, and asset types are allow-listed | 04 | Validator tests |

## Penetration test plan

| When | Scope | Who |
|---|---|---|
| Before the R1 public launch | Website A, API, guest origin, auth, payments (sandbox), uploads | External CERT-In-empanelled or equivalent firm ⚖ |
| Before R3 (partner payouts, media sales) | Partner realm, payouts, admin realm, ledger APIs | External |
| Annually, and after major architecture change | Full scope | External |

Findings are tracked in `TASK_REGISTRY.md`. Critical and high findings block release.

## Release security gate checklist (Agent 10 signs; required for production)

- [ ] Authorization matrix tests green; no untested route
- [ ] IDOR and cross-tenant suite green
- [ ] XSS corpus green on guest, host and admin pages; CSP enforced (not report-only)
- [ ] Upload corpus green; ClamAV signatures current; CSAM hashing active (when gallery ships)
- [ ] Token tests green; no tokens in logs (scrape test)
- [ ] Payment suite green; config fail-closed boot test green in a production-like environment
- [ ] Secrets in the manager; gitleaks clean; no default or seed credentials
- [ ] SCA/SAST/container/IaC scans: no open critical/high
- [ ] DAST baseline clean or risk-accepted with an owner and a date
- [ ] Rate limits configured per class; enumeration alert tested
- [ ] Audit log covers the action list in SC-60 (test)
- [ ] Privacy controls from DATA_GOVERNANCE §3 that are due for this release are implemented
- [ ] Incident runbooks reviewed; on-call configured
- [ ] Penetration test (if due) completed; criticals and highs closed
