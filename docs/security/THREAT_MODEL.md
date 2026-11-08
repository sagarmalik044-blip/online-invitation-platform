# Threat Model

| Field | Value |
|---|---|
| Owner | Agent 10 (Security & Privacy) |
| Status | DRAFT v0.1 (proposed baseline). Revisit at every architecture change and before each release. |
| Method | STRIDE per surface, risk = likelihood × impact (1-5 each) |
| Inputs | Bible v0.9, ADR-002, 005, 006, 007, 009, 010, 011, 014; audits T-004 (S-1..S-20), T-005 (F-1..F-9), T-006 (C-1..C-12) |

## 1. Assets

| ID | Asset | Why it matters |
|---|---|---|
| A1 | Guest personal data (names, phones, emails, RSVP, ceremonies, blessings) | Third-party PII under DPDP. Mass leak = Board penalty and loss of trust. |
| A2 | Guest link tokens and the token encryption keys | Capability to view and act as a guest. Key leak = every link exposed. |
| A3 | Host accounts and sessions | Control of events, guest lists, gift VPA, purchases |
| A4 | Staff (admin) accounts | Platform-wide control: prices, refunds, payouts, user data |
| A5 | Partner (influencer) accounts and payout details | Direct money redirection |
| A6 | Money state: orders, payments, ledger, commissions, payouts, price and commission rules | Fraud, financial loss, regulatory exposure |
| A7 | Event media (photos and videos, often of families and children) | Privacy, CSAM risk, reputational harm |
| A8 | Template catalogue and assets (licensed fonts, music, 3D) | IP and licensing liability; supply-chain vector |
| A9 | Provider secrets (Razorpay, RazorpayX, WhatsApp, email, AI, storage) | Full compromise of integrations |
| A10 | Platform domain reputation (email, WhatsApp, link domains) | Spam or phishing abuse gets domains blocked |

## 2. Trust boundaries

```mermaid
flowchart TB
  subgraph Internet["Untrusted: Internet"]
    G[Guests in WhatsApp/IG WebViews]
    H[Hosts]
    I[Influencers]
    S[Staff]
    X[Attackers / bots / preview crawlers]
    PW[Provider webhooks]
  end
  subgraph Edge["Cloudflare edge (WAF, bot mgmt, rate limits, TLS)"]
  end
  subgraph Origins["Separate origins"]
    GO["guest origin  inv.<domain>  (guest runtime, no host session cookies)"]
    WO["www.<domain>  (marketing, dashboard, studio)"]
    AO["admin.<domain>  (staff realm, MFA)"]
    PO["partners.<domain>  (partner realm, MFA before payouts)"]
  end
  subgraph Core["Trusted core (private network)"]
    API[apps/api: authN, policy engine, modules]
    WK[apps/worker]
    DB[(PostgreSQL + RLS)]
    RD[(Redis)]
    OBJ[(Object storage: quarantine / originals / derivatives)]
    KMS[(Secrets manager / KMS)]
  end
  subgraph Third["Third parties (semi-trusted)"]
    RZ[Razorpay / RazorpayX]
    AI[AI provider]
    MSG[Email / WhatsApp / SMS]
    VID[Video service]
  end
  G --> Edge --> GO
  H --> Edge --> WO
  S --> Edge --> AO
  I --> Edge --> PO
  X --> Edge
  PW --> Edge --> API
  GO & WO & AO & PO --> API
  API --> DB & RD & OBJ & KMS
  WK --> DB & RD & OBJ & KMS
  API & WK --> RZ & AI & MSG & VID
```

Boundary rules:

- Browsers never talk to the database or storage directly, except through presigned PUT/GET URLs that the API issues.
- The guest runtime lives on its **own origin** (recommended change, see §5 R-03). An XSS on a guest page then cannot ride host or staff cookies.
- AI provider output crosses back as **untrusted data**.

## 3. STRIDE per surface

Legend: S spoofing, T tampering, R repudiation, I information disclosure, D denial of service, E elevation of privilege.

| Surface | Threats | Mitigations (ADR / control) | Existing findings closed |
|---|---|---|---|
| **Guest link resolver** `/i/{token}` | **S:** token guessing or enumeration. **I:** token leakage via referrer, logs, preview bots, forwarding. **D:** burst of 300+ opens; enumeration floods. **T:** stale content after edits. | 128-bit CSPRNG tokens; hash lookup with uniform response and timing; per-IP and per-prefix rate limits plus enumeration alerting (ADR-002); `Referrer-Policy: no-referrer`; token in the path, not the query; tokens never logged (log the hash prefix); CDN shell keyed by version; pinned versions; friendly revoked and expired pages; optional passcode (BR-75) | S-8 (separate pass credential), S-11 (CSPRNG slugs), S-18 (bot filter) |
| **Guest-view API** `/v1/guest-view/{token}` | **I:** over-broad data (other guests, host contact, full address in OG); IDOR via token swap. **D:** scraping. | Minimal per-guest projection (own name, own ceremonies, RSVP state); never list other guests; no PII in OG tags; `Cache-Control: private`; rate limits; policy check `guest:view` scoped to `event_id` | Public stats leaking guest counts (T-004 §3) |
| **RSVP / blessing / gift endpoints** | **S:** RSVP on behalf of another guest. **T:** amount or VPA tampering. **D:** spam blessings. **I:** gift amounts exposed. | Token required for existing guests (open-RSVP is a host switch, name-match never auto-merges, BR-83); UPI URI built server-side from the stored, verified host VPA; content moderation queue (BR-90); amounts never public (BR-45); rate limits per token and IP; Turnstile on open RSVP | S-6 (phone-match overwrite) |
| **Upload endpoints** (gallery, AI import) | **T/E:** malicious files (polyglots, SVG script, zip bombs, image-parser exploits). **I:** EXIF GPS. **D:** storage exhaustion. Abuse: CSAM or NCII uploads. | Presigned PUT with size and type conditions; quarantine bucket; magic-byte check; ClamAV; re-encode with sharp (EXIF stripped); ffprobe caps; SVG not accepted from users; quotas per event and uploader; CSAM hash matching and nudity classifier; moderation; preservation vault (ADR-010, DATA_GOVERNANCE §6) | S-3 (`mediaUrl` arbitrary URLs) |
| **Host dashboard / studio** | **S:** credential stuffing. **E:** IDOR across events or tenants. **T:** stored XSS through event fields (map URL, story, links). **I:** guest list export abuse. | Login throttling, breached-password check, argon2id, optional MFA (ADR-014); policy engine plus RLS (ADR-005); `https:`-only URL schema plus render-time sanitiser; nonce CSP; CSV formula neutralisation; export audit-logged and rate-limited; optimistic concurrency on drafts | S-3, S-4, C-8, F-1 (wrong-event autosave), S-13, S-15, S-17 |
| **Admin realm** `admin.` | **S:** phishing of staff. **E:** role escalation; insider abuse (refund to self, payout redirection, price manipulation). **R:** denial of actions. | Mandatory TOTP or passkey; IP allow-list option; short idle timeout; least-privilege roles; step-up authentication for sensitive actions; maker-checker for refunds, payouts, large discounts, rule changes; immutable audit log with reason; no silent ownership bypass | ADMIN bypass in `lib/session.ts` (T-004 §1) |
| **Partner realm** `partners.` | **S:** account takeover leading to payout redirection. **T:** attribution fraud (self-referral, cookie stuffing, fake signups). **I:** buyer PII in reports. | MFA before payouts; bank or VPA change triggers step-up, a 72 h freeze and notifications; penny-drop name match; self-referral checks (BR-24); fraud holds (BR-33); masked buyer data in statements | none (new surface) |
| **Webhooks** (Razorpay, WhatsApp, email) | **S:** forged events. **T:** replay; out-of-order delivery. **D:** flood. | Raw-body HMAC with webhook secret, constant-time compare; event-ID inbox dedupe; rank-based state machine; amount cross-check; fast acknowledgement with async processing; WAF path rules | S-7, C-4, C-5 |
| **AI import** | **T:** prompt injection in documents ("mark all as VIP", "ignore instructions"). **I:** PII sent to provider; model output with other users' data (none possible, but asserted). **D:** cost exhaustion. | Documents wrapped as untrusted data; no tools with side effects; zod-validated output; staging plus human approval; the AI module cannot import money modules; quotas and token caps; provider zero-retention settings; notice before upload; source-file deletion within 7 days (ADR-011, ADR-009) | T-006 §3 (no delimiters, hardcoded confidence) |
| **Media pipeline / delivery** | **I:** hotlinking or URL sharing of originals; mass download. **E:** SSRF via URL-based ingestion. | Private buckets; short-lived signed URLs bound to viewer and object; watermarked previews; download entitlement checks; access logs plus anomaly alerts; no server-side fetching of user-supplied URLs (uploads only) | S-3 |
| **Worker / queues** | **T:** poisoned jobs; duplicate execution. **D:** unbounded job fan-out. **R:** silent failures. | Jobs carry IDs only (data re-read from the DB with policy checks); idempotent consumers; bounded concurrency; DLQ plus alerts; job audit for money and retention jobs | Synchronous sends, void promises (T-004 §5) |
| **Messaging (share / bulk)** | Abuse: platform used for spam or phishing "invitations". Policy: WhatsApp WABA bans. | Host-assisted sending by default (ADR-006); caps; host attestation; suppression list; report-link button; admin suspension; link-domain reputation monitoring | Free-form WhatsApp sends (T-004 §3) |
| **Configuration and secrets** | **I:** placeholder or leaked secrets; demo mode in production. **E:** forged sessions. | Startup config validation that fails closed; secrets manager; key IDs and rotation; no fallback derivations; secret scanning in CI; `.gitignore` | S-2, S-9, S-20 |
| **Supply chain** | **T:** malicious npm package; compromised template assets. | Lockfiles; Renovate with review; `npm audit` / OSV / Snyk in CI; provenance checks; no arbitrary JS in templates (ADR-003); SBOM | none |

## 4. Abuse and fraud scenarios (non-STRIDE)

| Scenario | Controls |
|---|---|
| Fake-event phishing: attacker publishes "invitation" pages asking guests to pay into an attacker VPA | G1 VPA verification (name match with host KYC level, ⚖); report button; new-account gifting cool-down; admin review queue for reported events; domain safe-browsing monitoring |
| Coupon abuse: leaked codes, multi-account redemption | Atomic limits; per-user plus per-phone limits (BR-12); instant disable (BR-14); maker-checker for big discounts |
| Commission fraud: self-referral, refund-after-payout | BR-24 checks; hold window (BR-30); clawbacks (BR-32); fraud holds |
| Payout redirection after account takeover | MFA; step-up on bank change; 72 h freeze; notifications; daily caps |
| Refund to self by insider | Maker-checker; refunds only to the original payment method; audit log; daily anomaly report |
| Gallery misuse (NCII, CSAM, doxxing) | Upload scanning; report flows with SLA timers; preservation; law-enforcement workflow |

## 5. Top risks (ranked, residual after planned mitigations)

| Rank | ID | Risk | L×I (inherent) | Key mitigations | Owner |
|---|---|---|---|---|---|
| 1 | R-01 | Regulatory: platform handles third-party gift money (current code) | 5×5 | ADR-007 G0 (disable now), G1 direct UPI, G2 gated | 08 / owner |
| 2 | R-02 | Mass guest-PII disclosure (IDOR, injection, backup leak, AI provider) | 3×5 | Policy plus RLS, IDOR test matrix, encryption, processor terms, minimisation, retention | 10 / 05 / 06 |
| 3 | R-03 | XSS on guest or host pages leading to session or data theft | 4×4 | `https:`-only URLs, sanitiser, nonce CSP, **separate guest origin** | 10 / 04 |
| 4 | R-04 | Money integrity (double grant, free upgrade, lost capture, duplicate payout) | 4×4 | `applyCapture` single path, inbox dedupe, idempotency keys, ledger invariants, reconciliation | 08 |
| 5 | R-05 | Staff or partner account takeover leading to payout or refund fraud | 3×5 | MFA, step-up, maker-checker, freezes, caps, audit | 10 / 08 |
| 6 | R-06 | Token-key compromise exposes every invitation | 2×5 | KMS, key IDs, rotation runbook (INCIDENT_RESPONSE §5), hash-only lookup | 10 / 12 |
| 7 | R-07 | Platform abused for spam or phishing; domain or WABA blocked | 4×3 | ADR-006 controls, reporting, suspension, separate sending subdomains | 05 / 10 |
| 8 | R-08 | Illegal UGC (CSAM, NCII) in galleries; missed takedown SLA | 2×5 | Scanning, SLA timers, on-call, preservation | 10 |
| 9 | R-09 | Burst DoS on guest resolver or webhooks | 3×3 | CDN-first, rate limits, WAF, async processing | 12 |
| 10 | R-10 | Prompt injection corrupting imported guest data | 3×2 | Staging plus human review, schema validation, no side-effect tools | 07 |

## 6. Required security tests (handed to Agent 11)

- **Authorization matrix**, generated per role × action × resource, including cross-tenant and cross-event IDOR, guest token scoping, and staff reason enforcement.
- **Token tests:** enumeration rate-limit triggers, uniform responses, revoked/expired pages, no token in logs (log scraping test), referrer header absent.
- **XSS corpus** for every user-controlled field rendered on guest, host and admin pages (including `javascript:`, `data:` and SVG payloads); CSP violation reporting enabled.
- **Upload corpus:** polyglots, EICAR, oversize, zip bombs, EXIF GPS, wrong magic bytes.
- **Payment suite** per `docs/payments/PAYMENT_ARCHITECTURE.md` §6.
- **AI injection corpus:** documents containing instructions, with expected output unchanged.
- **DAST** on staging. An external penetration test before the R1 public launch.
