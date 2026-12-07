# Threat Model

| Field | Value |
|---|---|
| Owner | Agent 10 (Security & Privacy) |
| Status | DRAFT v0.2 (T-029, 2026-11-10): abuse scenarios and owner-approved controls added. Revisit at every architecture change and before each release. |
| Method | STRIDE per surface, plus abuse and fraud scenarios; risk = likelihood × impact (1-5 each) |
| Inputs | Bible; ADR-002, 005, 006, 007 (A2-A3), 009, 010, 011, 013 (A3), 014 (A2), 018, 019, 020; owner decisions L-12..L-19 |

Control IDs (SC-xx) refer to `SECURITY_CONTROLS.md`.

## 1. Assets

| ID | Asset | Why it matters |
|---|---|---|
| A1 | Guest personal data (names, phones, emails, RSVP, functions invited to, blessings, transliterated names) | Third-party PII under DPDP. Mass leak = Board penalty and loss of trust. |
| A2 | Guest link tokens and the token encryption keys | Capability to view and act as a guest. Key leak = every link exposed. |
| A3 | Host accounts and sessions | Control of events, guest lists, the shagun UPI ID, purchases |
| A4 | Staff (admin) accounts | Platform-wide control: prices, refunds, payouts, gateway routing, event stop, user data |
| A5 | Partner (influencer) accounts and payout details | Direct money redirection |
| A6 | Money state: orders, payments, ledger, commissions, payouts, price, commission, routing and fee rules | Fraud, financial loss, regulatory exposure |
| A7 | Event photos (often of families and children; video later behind a flag) | Privacy, CSAM risk, harassment, reputational harm |
| A8 | Template catalogue and assets (licensed fonts, music, 3D) | IP and licensing liability; supply-chain vector |
| A9 | Provider secrets (Cashfree, Razorpay, PayU, payout rails, Facebook Login app, Turnstile, email, AI, storage, backup stores) | Full compromise of integrations |
| A10 | Platform domain reputation (`invitationhub.store`, `invite.`, sending domains) | Spam, phishing or APK abuse gets domains blocked by WhatsApp, browsers and mailbox providers |
| A11 | Host UPI payees (UPI ID, verified name, cooling state) and the shagun ledger | A changed UPI ID silently redirects guests' gifts; the ledger holds guest names and amounts |
| A12 | Influencer KYC data (PAN, bank/UPI, name-match results, verification evidence) | Restricted data; identity theft and payout fraud |
| A13 | Risk signals, risk cases and moderation evidence (incl. preserved content) | Needed for law-enforcement requests; sensitive; misuse could harm genuine hosts |
| A14 | Backups (pgBackRest repositories in OCI and S3 Mumbai) and IaC | A full copy of every asset above; also the recovery path |

## 2. Trust boundaries

```mermaid
flowchart TB
  subgraph Internet["Untrusted: Internet"]
    G[Guests in WhatsApp / IG / FB / Telegram WebViews]
    H[Hosts and co-hosts]
    I[Influencers]
    S[Staff]
    X[Attackers / bots / preview crawlers]
    PW[Provider webhooks]
  end
  subgraph Edge["Cloudflare edge (Pro WAF, Turnstile, rate rules, cache, TLS)"]
  end
  subgraph Hosts["Separate hostnames"]
    WO["invitationhub.store (website, dashboard, studio, checkout)"]
    GO["invite.invitationhub.store (guest runtime, sets no cookies)"]
    MO["media.invitationhub.store (signed media)"]
    WH["api.invitationhub.store (webhooks only)"]
    AO["admin.invitationhub.site (staff realm, MFA)"]
    PO["partners.invitationhub.site (partner realm, MFA before payouts)"]
  end
  subgraph VM["Oracle Always Free VM, reachable only through Cloudflare Tunnel (no inbound ports)"]
    API[api: authN, policy engine, modules]
    WK[worker]
    DB[(Postgres 17 + RLS)]
    RD[(Valkey)]
    KMS[(Secrets manager, injected at runtime)]
  end
  subgraph Store["Storage outside the VM"]
    R2[(R2: photos)]
    BK[(Backups: OCI Object Storage + S3 Mumbai, separate account)]
  end
  subgraph Third["Third parties (semi-trusted)"]
    PAY[Cashfree / Razorpay / PayU + payout rails]
    AI[AI provider: classifier, transliteration, import]
    CS[CSAM hash service]
    MSG[Email provider]
    FB[Facebook Login]
  end
  G --> Edge --> GO
  H --> Edge --> WO
  S --> Edge --> AO
  I --> Edge --> PO
  X --> Edge
  PW --> Edge --> WH
  G & H --> Edge --> MO
  GO & WO & AO & PO & WH & MO --> API
  API --> DB & RD & KMS & R2
  WK --> DB & RD & R2 & BK
  API & WK --> PAY & AI & CS & MSG & FB
```

Boundary rules:

- Browsers never talk to the database or storage directly, except through presigned URLs that the API issues.
- The guest runtime lives on its **own hostname** and sets no cookies, so an XSS on a guest page cannot ride host or staff cookies (SC-02). The only cookie it receives is the privilege-free, HMAC-signed host viewer hint (L-27), which grants nothing: it only switches the gallery of the host's own event to the locked view.
- The origin accepts traffic **only** through Cloudflare Tunnel (SC-90). The single VM is one trust zone at this stage; containers are isolated and resource-limited (SC-92) but a VM compromise is treated as total (R-12).
- AI provider output (classifier verdicts, transliterations, extracted rows) crosses back as **untrusted data**.

## 3. STRIDE per surface

Legend: S spoofing, T tampering, R repudiation, I information disclosure, D denial of service, E elevation of privilege.

| Surface | Threats | Mitigations |
|---|---|---|
| **Guest link resolver** `invite.invitationhub.store/{event-slug}/{token}` and `/i/{token}` | **S:** token guessing or enumeration. **I:** token leakage via referrer, logs, preview bots, forwarding. **D:** burst of 300+ opens; enumeration floods. **T:** stale content after edits. | 128-bit CSPRNG tokens; the slug is decorative and never authorises; hash lookup with uniform response and timing; enumeration rate limits and alerting (RL-TOKEN); `Referrer-Policy: no-referrer`; token in the path; tokens never logged; CDN shell keyed by version; friendly expired page and post-event promo page, never a raw 404 |
| **Guest-view API** | **I:** over-broad data (other guests, functions the guest is not invited to, host contact, address in OG); IDOR via token swap. **D:** scraping. | Minimal per-guest projection composed **per guest** (only invited functions; excluded details and assets never sent); never list other guests; no PII in OG tags; `Cache-Control: private`; policy check scoped to `event_id` |
| **RSVP / blessing / shagun panel / report** | **S:** RSVP on behalf of another guest. **T:** UPI ID swap. **D:** spam blessings or reports. **I:** gift amounts exposed. | Token required for existing guests (BR-83); shagun QR built server-side from the stored **verified** UPI ID (SC-83), no intent link; amounts never public (BR-45); Turnstile (SC-17); soft limits plus hard bot-speed limits (SC-87) |
| **Upload endpoints** (gallery photos, AI import) | **T/E:** malicious files (APKs, polyglots, SVG script, archives, image-parser exploits). **I:** EXIF GPS. **D:** storage exhaustion. **Abuse:** CSAM, NCII, harassment. | **Images only, no files or APKs** (SC-38); presigned PUT with size and type conditions; quarantine; magic-byte check; ClamAV; re-encode with sharp (EXIF stripped); **upload-time scan with rejection** (SC-80); quotas; report and hide (SC-81, SC-82); preservation vault |
| **Invitation text and links** | **T:** phishing or APK links in event text; stored XSS via links, map URLs, story text | External-link **allow-list plus safety checks** (SC-37); `https:`-only URL schema plus render-time sanitiser (SC-31); nonce CSP (SC-50) |
| **Host dashboard / studio** | **S:** credential stuffing, Facebook-login account linking abuse. **E:** IDOR across events, tenants and co-host scopes. **I:** guest list export abuse. | Email + Facebook login only (SC-18); throttling, breached-password check, argon2id, optional MFA prompted when gifting is set up; policy engine plus RLS (ADR-005); co-host scopes; CSV formula neutralisation; export audit and rate limits |
| **Host UPI payee settings** | **T/E:** account takeover changes the UPI ID to redirect shagun | Step-up, 24 h cooling, alerts on every channel and one-click cancel; previous UPI stays active; new name verified and shown to guests (SC-83, SC-84) |
| **Admin realm** `admin.invitationhub.site` | **S:** phishing of staff. **E:** role escalation; insider abuse (refund to self, payout redirection, price manipulation, gateway account swap). **R:** denial of actions. | Mandatory TOTP or passkey (SC-14); short idle timeout; least-privilege roles; step-up (SC-16); maker-checker (SC-24, SC-101, SC-104); one-person kill switch with 24 h review; immutable audit log; restricted views need role + reason (SC-26) |
| **Partner realm** `partners.invitationhub.site` | **S:** account takeover leading to payout redirection. **T:** attribution fraud (self-referral, fake buyers, borrowed PAN, mule accounts). **I:** buyer PII in reports. | Instant signup but payouts gated by just-in-time verification and MFA (SC-19, SC-105); bank/UPI change triggers step-up, re-verification, 72 h freeze, notifications (SC-106); self-referral and duplicate checks; masked buyer data |
| **Webhooks** (`api.invitationhub.store/v1/webhooks/{provider}`) | **S:** forged events. **T:** replay, out-of-order, cross-provider confusion. **D:** flood. | Webhook-only host (SC-56); per-provider raw-body signature with the webhook secret, constant-time compare; `(provider, event_id)` inbox dedupe; provider-pin check; rank-based state machine; amount cross-check; fast ack and async processing |
| **Gateway routing and admin switch** | **T:** malicious or mistaken switch or kill; credential swap to an attacker-controlled merchant account. **D:** provider outage. | Maker-checker on switches and credential changes; credentials only by secret-manager reference; one-person kill switch with reason and 24 h review; rollback; bounded auto-failover (SC-101, SC-102); refunds and disputes pinned to the original provider (SC-103) |
| **Payouts** | **T:** paying unverified, refunded or fraudulent commissions; double payout on UNKNOWN status | AUTO only when every check passes and within caps; immutable hashed proof bundle; UNKNOWN resolved on the original rail first (SC-104) |
| **AI import / classifier / transliteration** | **T:** prompt injection in documents; adversarial images evading the classifier. **I:** PII sent to the provider. **D:** cost exhaustion. | Documents wrapped as untrusted data; no side-effect tools; zod-validated output; staging plus human approval; classifier uncertainty routes to review (SC-80); quotas; zero-retention settings; source deletion within 7 days |
| **Media delivery** (`media.invitationhub.store`) | **I:** hotlinking, URL sharing, mass download; reported photo still reachable | Private buckets; short-lived signed URLs; download entitlement checks; hidden-on-report invalidates URLs and purges the CDN (SC-82); no server-side fetching of user URLs |
| **Worker / queues** | **T:** poisoned jobs; duplicate execution. **D:** fan-out. **R:** silent failures. | Jobs carry IDs only; idempotent consumers; bounded concurrency and container limits (SC-92); DLQ plus alerts |
| **Messaging** (tap queue, email auto-send, thank-you, reminders) | **Abuse:** platform used for spam or phishing "invitations"; domain blocked | No platform sending from personal accounts; tap queue for WhatsApp/IG/Messenger; email caps and soft limits (SC-87); thank-you and reminders only to consenting guests; link-domain reputation monitoring |
| **Infrastructure (single VM stage)** | **E:** VM or container compromise; exposed SSH or database port. **D:** VM loss. **I:** backup theft. | Tunnel-only origin (SC-90); MFA everywhere (SC-91); container limits and hardening (SC-92); two encrypted India backup stores with write-only credentials and a nightly restore test (SC-93); IaC rebuild drill (SC-96) |
| **Configuration and secrets** | **I:** leaked secrets; test keys in production. **E:** forged sessions. | Fail-closed config (SC-52); secrets injected at runtime (SC-97); key IDs and rotation; secret scanning in CI |
| **Supply chain** | **T:** malicious npm package; compromised template assets. | Lockfiles; reviewed updates; SCA, SAST, image scans; no arbitrary JS in templates (ADR-003); SBOM |

## 4. Abuse and fraud scenarios

| ID | Scenario | Controls (approved) | Residual |
|---|---|---|---|
| AB-01 | **Fake-wedding shagun scam** through direct UPI: an attacker publishes a convincing invitation (copied couple, invented wedding, celebrity) and circulates it widely so guests send shagun to the attacker's UPI ID | Verified payee name shown to guests (SC-83); risk score from UPI-name mismatch with the host and the invitation names, account age, link velocity, sensitive names, reports, bot score and similarity to past fraud (SC-88); new-event gifting cool-down (SC-85); guest disclaimer (SC-86); report button (SC-81); admin Risk tab and one-click stop, which hides the shagun panel (SC-89); fraud-case runbook (`INCIDENT_RESPONSE.md` §9) | Owner-accepted false-negative window until an admin acts (ADR-019). The platform cannot refund gifts it never held. ⚖ L-PAY-09 |
| AB-02 | **APK / phishing links**: invitation text or a "download your card" prompt leads to a malicious APK or a credential-phishing page | No file or APK uploads, images only (SC-38); external links only from the allow-list, safety-checked at save and render, blocked attempts scored (SC-37, SC-88); OG preview cards carry no external links; report (SC-81); admin stop (SC-89) | A newly weaponised allow-listed domain until reputation feeds catch it |
| AB-03 | **Spam**: mass unsolicited "invitations" for promotion, or scripted event creation | No platform bulk sending from personal accounts; email auto-send caps; smart soft limits raise the score and alert, only bot-like speed is blocked (SC-87); Turnstile on signup and login (SC-17); velocity scoring (SC-88); domain reputation monitoring | Low-and-slow spam by a real account until reports or the score surface it |
| AB-04 | **Impersonation** of a bank, government body, celebrity, brand or a real family | Admin-managed sensitive-name list feeds the score (SC-88); UPI-name mismatch (SC-83); report with an impersonation category (SC-81); takedown timelines (`DATA_GOVERNANCE.md` §6); admin stop (SC-89) | Novel names not on the list |
| AB-05 | **Harassment** through photos or blessings (NCII, morphed photos, abuse of a guest; no comments on photos, L-29) | Upload-time scan rejects violating images (SC-80); reported photos hidden pending review by default (SC-82); host removal, with no approval step (L-28); uploader block; takedown SLAs; preservation vault | Text abuse that passes filters until reported |
| AB-06 | **Account takeover changes the UPI ID** to redirect shagun | Step-up re-authentication; 24 h cooling with alerts on every channel and one-click "this wasn't me"; the previous verified UPI stays active during cooling; new name verified and shown to guests (SC-83, SC-84); login throttling and breached-password check (SC-12, SC-13); Facebook accounts linked only on a verified email (SC-18); UPI change from a new device raises the score (SC-88) | An attacker who controls the host's email and stays undetected for 24 h |
| AB-07 | **Report-button abuse**: mass false reports to hide a genuine host's photos | Reporter rate limits and Turnstile (RL-REPORT, SC-17); reports weighted by reporter signals; admin toggle between hide-on-first-report and threshold mode (SC-82); review queue with SLA; reports never stop an event (SC-89) | Photos hidden until review under the default setting (owner choice) |
| AB-08 | **Coupon abuse**: leaked codes, multi-account redemption | Atomic limits; per-user, email and instrument limits; instant disable (BR-14); maker-checker for large discounts | — |
| AB-09 | **Commission fraud**: self-referral, fake referred buyers, refund after payout | BR-24 checks; hold until the refund window passes (BR-30); clawbacks (BR-32); payout checks and proof bundle (SC-104); risk holds (BR-33) | — |
| AB-10 | **Influencer identity fraud**: borrowed or stolen PAN, mule bank accounts, one person with many partner accounts | Just-in-time verification: PAN check, account holder name, PAN-bank name match, duplicate PAN/bank, self-referral; auto-approve only on match, else Mismatch tab (SC-105); encrypted evidence (SC-46) | A real PAN holder colluding knowingly |
| AB-11 | **Payout redirection** after partner account takeover | MFA before payouts; step-up, re-verification and 72 h freeze on bank/UPI change, notifications to old channels (SC-106); AUTO caps (SC-104) | — |
| AB-12 | **Insider abuse**: refund or payout to self, price manipulation, swapping a gateway to an account the insider controls | Maker-checker (SC-24, SC-101, SC-104); credentials only by reference and changed under maker-checker; refunds only to the original payment method on the original provider (SC-103); immutable audit; daily anomaly report | Collusion of two admins (with a two-person team this is the owner plus one: accepted) |
| AB-13 | **Gateway outage, misrouting or a rogue kill switch** | Health-based breakers and bounded auto-failover (SC-102); kill switch needs a reason and a second-admin review within 24 h; one-click rollback (SC-101); per-provider reconciliation | Short checkout failures during detection (seconds to minutes) |
| AB-14 | **CSAM upload** | CSAM hash matching ⚖ and classifier at upload (SC-80); block, never shown to the host; preserve; report to authorities; suspend the uploader | Novel material not in hash lists, caught by the classifier or reports |
| AB-15 | **False positives on genuine hosts** from scoring | The system never stops an event and never delays links (SC-89); soft limits only alert (SC-87); admin investigation before any stop; unstop and appeal path | Admin workload on noisy rules (tuned via `soft_limit_rules`) |
| AB-16 | **Forged or copied host viewer hint** (L-27) used to see the locked view of someone else's event or to reach photos | HMAC-signed and privilege-free: it only switches the guest page of the host's own event to the locked view; photos and downloads are served only on `invitationhub.store` against the real session (SC-02); forgeries are logged (A04-10) | A private window or another browser shows the guest view: the soft lock the owner accepted (L-27) |

## 5. Top risks (ranked, residual after planned mitigations)

| Rank | ID | Risk | L×I (inherent) | Key mitigations | Owner |
|---|---|---|---|---|---|
| 1 | R-01 | Regulatory exposure from gift money flows | 5×5 | By design the platform never receives, holds or charges on gifts: direct UPI to the host, shagun ledger as record only, no wallet; G2 and any gift fee deferred with counsel ⚖ | 08 / owner |
| 2 | R-11 | Shagun fraud through fake or impersonated events (AB-01, AB-04, AB-06) | 4×4 | SC-83..SC-89, fraud-case runbook | 10 / 05 |
| 3 | R-02 | Mass guest-PII disclosure (IDOR, injection, backup leak, AI provider) | 3×5 | Policy plus RLS, IDOR test matrix, encryption, processor terms, minimisation, retention | 10 / 05 / 06 |
| 4 | R-12 | Single-VM stage: compromise or loss of the one Oracle VM | 3×5 | Tunnel-only origin, MFA everywhere, container limits, two encrypted India backup stores, nightly restore test, IaC rebuild; owner-accepted 1-2 h outage (ADR-013 A3) | 12 / 10 |
| 5 | R-03 | XSS on guest or host pages leading to session or data theft | 4×4 | `https:`-only URLs, link allow-list, sanitiser, nonce CSP, cookie-less guest host | 10 / 04 |
| 6 | R-04 | Money integrity (double grant, lost capture, duplicate payout, cross-provider confusion) | 4×4 | `applyCapture` single path, `(provider, event_id)` dedupe, provider pinning, ledger invariants, per-provider reconciliation | 08 |
| 7 | R-05 | Staff or partner account takeover leading to payout, refund or routing fraud | 3×5 | MFA, step-up, maker-checker, freezes, caps, audit | 10 / 08 |
| 8 | R-08 | Illegal UGC (CSAM, NCII) in galleries; missed takedown SLA with a two-person on-call | 2×5 | Upload-time scan, hide on report, SLA timers, paging, preservation | 10 |
| 9 | R-07 | Platform abused for spam, phishing or APK distribution; domain blocked | 4×3 | Images only, link allow-list, soft limits, reporting, admin stop, sending caps | 05 / 10 |
| 10 | R-13 | Gateway outage, misrouting or rogue switch | 3×4 | Breakers, bounded failover, maker-checker, kill-switch review, rollback | 08 |
| 11 | R-06 | Token-key compromise exposes every invitation | 2×5 | KMS, key IDs, rotation runbook (`INCIDENT_RESPONSE.md` §4), hash-only lookup | 10 / 12 |
| 12 | R-14 | Influencer KYC data leak or identity fraud | 2×4 | PAN hashed, masked and encrypted; tokens; restricted views; just-in-time checks | 10 / 08 |
| 13 | R-15 | A child's data used for profiling or ads | 2×5 | Children's-data guard (`DATA_GOVERNANCE.md` §4): child-event signals excluded from profiles and audiences | 10 / 09 |
| 14 | R-16 | **Accepted (owner, L-11):** no guest opt-out list until revisited | 3×3 | Rights requests still honoured via the privacy contact; consent per message type; revisit by ~13 May 2027 or before platform-sent bulk messaging ⚖ (`DATA_GOVERNANCE.md` §9) | owner / 10 |
| 15 | R-09 | Burst DoS on the guest resolver or webhooks | 3×3 | CDN-first, rate limits, WAF, async processing | 12 |
| 16 | R-10 | Prompt injection corrupting imported guest data | 3×2 | Staging plus human review, schema validation, no side-effect tools | 07 |

## 6. Required security tests (handed to Agent 11)

- **Authorization matrix**, generated per role × action × resource, including cross-tenant and cross-event IDOR, co-host scopes, guest token scoping, per-guest function composition (excluded functions never in the payload), and staff reason enforcement on restricted views.
- **Token tests:** enumeration rate limits, uniform responses, expired and promo pages, no token in logs, referrer header absent.
- **XSS and link corpus** for every user-controlled field on guest, host and admin pages (`javascript:`, `data:`, SVG, punycode look-alikes, shorteners, IP-literal hosts, `.apk` and other file links); CSP violation reporting enabled.
- **Upload corpus:** APK, ZIP, PDF and SVG renamed as images, polyglots, EICAR, oversize, EXIF GPS, wrong magic bytes; classifier test set (nudity, violence) with expected reject or review; CSAM hash pipeline tested only with the vendor's test hashes, never real material.
- **UPI safety:** change requires step-up; cooling period honoured; previous UPI served during cooling; alerts sent; cancel works; gifting cool-down on new events.
- **Admin-only stop:** a static and runtime test asserts that `events.suspend` is reachable only from an authenticated staff action with a reason; no job, rule or score can call it; host links are never delayed by scoring.
- **Turnstile** on signup, login, RSVP and report forms in WhatsApp, Instagram, Facebook and Telegram WebViews; a Turnstile failure on a valid-token RSVP never blocks the guest.
- **Payment suite** per `docs/payments/PAYMENT_ARCHITECTURE.md` §7, including switch, kill switch, rollback, failover and payout proof-bundle tests.
- **AI injection corpus:** documents containing instructions, with expected output unchanged.
- **Infrastructure:** external port scan of the VM shows nothing open; origin unreachable except through the Tunnel; backup credentials cannot delete; restore drill passes ledger invariants.
- **DAST** on staging. An external penetration test before the R1 public launch.
