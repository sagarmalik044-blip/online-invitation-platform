# Data Governance

| Field | Value |
|---|---|
| Owner | Agent 10; physical retention jobs by Agents 06 and 12 |
| Status | DRAFT v0.2 (T-029, 2026-11-10). The role analysis, notice wording, children's consent and the deferred opt-out list need privacy-counsel review (⚖). |
| Decisions | ADR-009, ADR-010 A1, ADR-011, ADR-012, ADR-018, ADR-019, ADR-020; owner decisions L-9 (children), L-11 (no opt-out list now), L-12 (influencer verification), L-19 (photo moderation), L-23 (defaults) |
| Law | DPDP Act 2023 and DPDP Rules 2025 (G.S.R. 846(E)); IT Rules 2021 + 2026 amendment; RBI payment-data storage; Income-tax Act 2025 (TDS records). See `docs/discovery/T-007-*`. |

## 1. Classification

| Class | Definition | Examples | Handling |
|---|---|---|---|
| **Restricted** | Compromise causes direct financial or legal harm | Provider secrets, token keys, PAN, bank and UPI details, verification evidence, host UPI IDs, risk-case evidence, preserved content | Secrets manager or encrypted columns / restricted bucket. Never in logs or analytics. Access logged, named roles only (SC-26). |
| **Confidential-PII** | Personal data of identifiable people | Guest names (incl. transliterations), phones, emails, RSVPs, functions invited to, blessings, shagun records, photos of people, host and influencer profiles, social handles, IP addresses | Purpose-limited; retention-bound; export and delete supported; encrypted at rest; minimised in logs |
| **Confidential-Business** | Commercially sensitive, non-personal | Prices, rule versions, routing config, revenue reports, templates in draft | Role-based access |
| **Internal** | Operational | Pseudonymous analytics, metrics, audit records (PII-minimised), aggregate risk statistics | Retention-bound |
| **Public** | Intended to be public | Marketing content, catalogue metadata | n/a |

## 2. Data inventory (per module)

Role: **DF** = the platform is Data Fiduciary. **DP** = processor for a business host. ⚖ marks a role that needs confirmation.

| Module | Personal data | Purpose | Data principal | Role | Retention class | Processors |
|---|---|---|---|---|---|---|
| auth / users | Name, email, password hash, Facebook user ID (if used), sessions, IP (truncated), MFA factors | Account, security | Host, co-host, staff, influencer | DF | Account life + R-LOG | Email provider, Facebook (login) |
| tenants | Co-host emails and scopes | Collaboration | Co-hosts | DF | Account life | none |
| events | Host names, venue address, story text, cover photo, child-event flag and parental consent tick | Invitation content | Host and named people | DF | Account life (host deletes) | CDN |
| guests | Guest name, phone, email, group, functions invited to, notes | Deliver this event's invitation only | Guest (third party) | **DF ⚖** (DP for business hosts) | **R-GUEST** | none |
| localization | Transliterated guest and host names | Show names in the invitation's script | Guest, host | DF | R-GUEST | AI provider (zero retention) |
| invitations (links) | Token hash and ciphertext, open events (time, coarse UA class, coarse geo) | Link delivery, host-facing tracking | Guest | DF | R-GUEST | none |
| rsvp | Response, message | Host planning | Guest | DF | R-GUEST | none |
| gifts | **Shagun ledger** (guest display name, declared amount, blessing, anonymous flag, host-confirmed flag); **host UPI payees** (UPI ID encrypted, verified name, cooling state) | Host's gift record; safe gifting | Guest, host | DF | **R-SHAGUN** (ledger) ⚖; UPI payees: account life + R-RISK for superseded IDs | Payout rail (UPI name lookup) |
| media / social | Photos (faces, possibly children; stored only as the lightly compressed upload, L-24), uploader display name, likes (no comments, L-29) | Event gallery | Guests, uploaders, people depicted | DF ⚖ | **R-MEDIA** | Storage (R2), CSAM-hash service |
| trust-safety | `moderation_scans` (scan verdicts, hash-match flags), reports (reporter, category, text) | Safety, legal duty | Uploaders, reporters, people depicted | DF | R-UGC-PRES for removed content; scans 1 y | Classifier (via `ai`), CSAM-hash service |
| risk | `risk_signals`, `risk_scores`, `risk_cases`, `risk_case_notes` (account and event IDs, velocity, UPI name match, link verdicts, bot score, report counts) | Fraud prevention and investigation | Hosts, influencers | DF (legitimate use ⚖ L-DP-15) | **R-RISK** | Cloudflare (bot score) |
| ai | Uploaded import files, extracted rows | Guest import | Guests | DF | **R-AI-SRC**: 7 d | AI provider (zero retention) |
| notifications | Recipient address, message log, delivery status, consent per message type, reminder schedules, thank-you dispatches, host notices (in-app, email, web push) and web-push subscriptions (endpoint and keys, L-30) | Send and prove consent | Guest, host | DF | R-LOG; consent records per §3; a web-push subscription is deleted when the push service reports it gone, when the host turns web push off, and with the account | Email provider |
| growth | Hook impressions and clicks (consented analytics), promo-page funnel events, host reward credits | Growth hooks and rewards | Visitors, hosts | DF | R-ANL; credits: account life | none |
| orders / payments / ledger | Buyer name, email, billing state, GSTIN, provider IDs (no card data) | Sale, tax, accounting | Host, buyer | DF | **R-FIN** (pseudonymised after account deletion) | Cashfree, Razorpay, PayU (if enabled) |
| influencers / payouts | Login identity, optional social handles, PAN (hashed, masked, encrypted), bank/UPI (tokens, masked), verification evidence, statements | Payouts, TDS | Influencer | DF | **R-KYC** / R-FIN | Cashfree Payouts, RazorpayX, PAN-verification provider |
| analytics | Pseudonymous `anon_id`, user ID (hosts), events, coarse geo, device class | Product analytics and ads profiling **for adults, with consent** | Visitors, hosts, adult guests | DF | **R-ANL** | Optional analytics tool (OD-19) |
| support / grievance | Ticket text, attachments | Support, complaints | Any | DF | 2 y after closure (proposed) | Helpdesk (OD-16) |
| audit | Actor ID, action, minimised diff | Accountability | Staff, users | DF | R-AUDIT | none |
| privacy | Consent records, notice versions, rights requests, parental consent ticks | Compliance proof | All | DF | Life of relationship + 3 y (proposed ⚖) | none |

**Rules**

1. Every new table declares its class and retention class in its module README. CI fails if a model lacks a `/// @retention <class>` doc comment (Agent 06).
2. No guest data in prompts for marketing or analytics. No cross-event guest profiles.
3. No raw IPs in analytics. Security logs keep truncated IPs (/24 IPv4, /48 IPv6) unless an incident requires otherwise.
4. Data from child-flagged events never enters profiles, ad audiences or pricing (§4).

## 3. DPDP obligation → control mapping

| Obligation | Source | Control | Release |
|---|---|---|---|
| Notice: standalone, plain language, itemised data and purposes, withdrawal method, rights, how to complain to the Board | Act s.5; Rule 3 | `privacy` module: versioned notices per audience (host, guest, influencer, uploader) in the seven launch languages; shown before collection; version recorded with each consent | R1 |
| Consent: free, specific, informed, withdrawable as easily as given | s.6 | Consent records per purpose, channel and **message type** (analytics, ads profiling, marketing, thank-you, reminders, AI processing notice); one-click withdrawal in settings and the footer | R1 |
| Guest data supplied by the host (lawful basis) | s.4-7 ⚖ | Host attestation at import (BR-67); purpose limitation to the event; first-touch notice on the invitation; "Privacy · Contact" link on every invitation opening a rights request (§5); no marketing to guests without opt-in. **No self-service opt-out list** at launch (owner decision, §9) ⚖ | R1 |
| Consent managers | Rule 4 (~13 Nov 2026) | Integration hook: accept consent artefacts and withdrawals from registered consent managers | R2 (hook designed in R1) |
| Reasonable security safeguards | s.8(5); Rule 6 | SECURITY_CONTROLS, including stage hardening SC-90..SC-97 | R1 |
| Breach intimation | s.8(6); Rule 7 | INCIDENT_RESPONSE §3 | R1 |
| Retention and erasure; logs ≥ 1 year | s.8(7); Rule 8 | Retention scheduler per class (§8), admin-set within legal floors | R1 |
| Data principal rights (access, correction, erasure, grievance, nomination; ≤ 90 days) | s.11-14; Rule 14 | Rights workflow (§5); internal target 30 days | R1 |
| Children: verifiable parental consent; no tracking, behavioural monitoring or targeted ads | s.9; Rule 10 | Children's-data guard (§4) ⚖ | R1 |
| Processor obligations | s.8(2) | Processor register (§7); DPAs; zero-retention AI | R1 |
| Significant Data Fiduciary duties | s.10; Rule 13 | Not designated. Monitor. | Watch |
| Cross-border transfer | s.16; Rule 15 | Processor register records region. Payment and financial data stay in India (backups in OCI and S3 Mumbai). Photos in R2 (no India jurisdiction) ⚖. | R1 |

## 4. Children's-data guard (L-9)

Flagged events: birthday, baby announcement and naming ceremony by type, plus any event where the host ticks "This event features a child".

| Area | Rule |
|---|---|
| Accounts | Minors cannot create accounts. Signup asks for an 18+ attestation. |
| Adults | Hosts and **adult** guests may be included in analytics and ads profiling **only with their consent**. |
| Children | **No profiling and no ads based on a child's data.** A child's name, age, birthday, photos and the event's child flag never enter analytics profiles, ad audiences, look-alike lists, growth targeting or pricing. Signals from flagged events ("attended a naming ceremony") are excluded from adult profiles and audiences too ⚖ (L-DP-11). |
| Parental consent tick | At event creation the host ticks: "I am the child's parent or guardian (or have their consent) and I consent to the child's details and photos being used for this invitation." The tick, time, notice version and host identity are recorded, and responsibility is recorded with the parent. Whether this suffices as verifiable parental consent under Rule 10 ⚖ (L-DP-04). |
| Guest pages | No third-party ads on any guest page. First-party growth hooks may appear but are never targeted with child data. |
| Gallery | Defaults for flagged events: private to link holders, never indexed; host pre-approval was dropped for all events by L-28, and whether children's events keep a per-event approval toggle is an open owner question (BR-93). Upload-time scanning applies to every event (SC-80). |
| Shagun | Payee is the adult host only (BR-48). |

## 5. Rights, export and deletion workflows

**Intake:** account settings ("Privacy & data"), the "Privacy · Contact" link on every invitation, or the published grievance email. Each request becomes a `privacy_requests` row with type, principal, verification state, `due_at` (internal target 30 days; legal ceiling 90 days) and status.

| Request | Who | Process |
|---|---|---|
| Access / export | Host, influencer | Async ZIP: profile, events, guest lists, RSVPs, blessings, shagun ledger, orders, invoices, media index, consents; influencers also get statements and masked verification status. Signed link valid 24 h. Audit-logged. |
| Access (guest) | Guest | The guest proves control via their invitation token (or an email code where we hold the email). They receive their own data for that event. |
| Correction | Any | Self-service where possible (hosts correct transliterations), otherwise a support task |
| Erasure: host account | Host | 14-day grace (cancellable), then cross-module deletion via `user.deleted`. Invitations show a neutral unavailable page (BR-76). Financial records are pseudonymised and kept (R-FIN). Backups age out. |
| Erasure: guest | Guest | Submitted through "Privacy · Contact" and verified by token. That guest's PII for the event is erased (name replaced with "Removed guest"; phone, email, transliteration and blessings deleted; RSVP kept as an anonymous count; shagun record anonymised). Host notified. **There is no one-click "remove me" and no cross-event suppression list at launch** (§9). |
| Erasure: uploader media | Uploader | Their photos are deleted from the gallery and future exports (BR-63) |
| Erasure: influencer | Influencer | Account and profile deleted; PAN, payout and TDS records kept under R-FIN/R-KYC for the statutory period, then deleted |
| Grievance | Any | Automatic complaint system (§6) |

Erasure propagates to search indexes, caches (CDN purge) and the analytics `user_id` mapping. Each module acknowledges with `erasure.completed`; the request closes when all have.

## 6. UGC trust and safety (photos and blessings; no comments on photos, L-29)

**Pipeline (L-19):** upload → quarantine → magic-byte check and re-encode with light compression (images only, SC-38; only the compressed photo is kept, L-24) → ClamAV → **CSAM hash match** ⚖ → **image classifier** → reject with a message, or review queue, or accept → published at once (no host approval, L-28; every photo has a report button, the uploader can delete it and the host can remove it). Nothing is shown before the scan finishes.

| Trigger | SLA timer (IT Rules as amended 2026 ⚖ confirm sub-rules) | Action |
|---|---|---|
| Government or court takedown order | **3 hours** | On-call removes it, preserves it, records it |
| Complaint about specified content (e.g. NCII, nudity, impersonation) | **2 hours** | Remove pending review; preserve |
| Urgent complaint | **36 hours** | Review and act |
| Other grievance | **7 days** | Resolve and respond |
| CSAM hash match or confirmed CSAM | Immediate | Block, never shown to the host, preserve, report to authorities (POCSO; cybercrime.gov.in), suspend the uploader |
| User report on a photo | Immediate | **Hidden pending review by default**; the admin can switch to threshold mode (BR-92). Reviewed within the timers above. |
| User report on an invitation (fraud, impersonation, spam) | Risk case at once; admin review | Raises the risk score and appears in the Risk tab; **only an admin stops the event** (SC-89) |

- **Automatic complaint system.** Every report and grievance becomes a ticket with an automatic acknowledgement in the complainant's language, a ticket number, SLA timers per category, escalation to on-call before breach, and a closing response with the action taken. An SLA dashboard is visible to the admin.
- **Grievance officer.** Name and contact published on the website, in invoices and in notices.
- **Preservation vault.** Removed content and associated records go to a restricted bucket for **180 days** (IT Rules), longer under legal hold. Access restricted to trust-and-safety roles and logged.
- **SGI labelling.** Media produced or altered by platform AI tools carries a visible label and C2PA metadata or another permanent identifier. User uploads are not altered beyond re-encoding.
- **Terms reminder.** Users receive the terms and acceptable-use reminder at least every 3 months while active (2026 amendment ⚖).

## 7. Processor register (template; maintained in `docs/security/PROCESSOR_REGISTER.md` once contracts are signed)

| Processor | Purpose | Data categories | Region | Transfer basis | DPA signed | Owner |
|---|---|---|---|---|---|---|
| Oracle Cloud | Hosting (VM, block storage), backup store 1 | Everything in the database | India (Mumbai or Hyderabad) | Domestic | ☐ | 12 |
| AWS (separate account) | Backup store 2 (S3 `ap-south-1`) | Encrypted database backups | India | Domestic | ☐ | 12 |
| Cloudflare | CDN, WAF, Tunnel, Turnstile, R2 (photos) | Traffic metadata, photos | Global edge; R2 has no India jurisdiction ⚖ | s.16 | ☐ | 12 |
| Cashfree | Payments, payouts, UPI name lookup, verification | Buyer contact, payment metadata, payee details | India | Domestic | ☐ | 08 |
| Razorpay | Secondary payments, RazorpayX payouts | Same | India | Domestic | ☐ | 08 |
| PayU (only if enabled) | Optional UPI route | Buyer contact, payment metadata | India | Domestic | ☐ | 08 |
| PAN-verification provider (contracted gateway) | PAN name check | PAN, name | India | Domestic | ☐ | 08 |
| Facebook (Meta) | Login | Login identity | per vendor | s.16 | ☐ | 05 |
| CSAM hash service | Hash matching | Image hashes (not images, where the vendor allows) | per vendor ⚖ | s.16 | ☐ | 10 |
| AI provider | Classifier, transliteration, import | Images, names, uploaded lists | per vendor | s.16 | ☐ | 07 |
| Email provider | Transactional and invitation email | Email, name | per vendor | s.16 | ☐ | 05 |
| Analytics tool, helpdesk | n/a | n/a | n/a | n/a | ☐ | 09 / 05 |

## 8. Retention classes (enforced by the `retention` worker)

**Defaults are admin-changeable within legal minimums** (L-23). Values live in `retention_settings` (versioned, step-up, reason, audit). The validator refuses any value below the floor. A change applies from the next retention run, including to existing data; shortening a period never deletes data under legal hold.

| Class | Default | Legal floor / note | Job behaviour |
|---|---|---|---|
| R-GUEST | Event end (last function) + **180 d**; host may extend to max 2 y (BR-60, within the BR-133 bounds) | No statutory minimum; must not exceed purpose ⚖ | Minimise: keep first name and anonymous RSVP counts; delete phone, email, notes, blessings, transliterations |
| R-MEDIA | Event + 12 months; 30-day warning (BR-61) | — | Delete originals and derivatives; CDN purge |
| R-AI-SRC | 7 d after import approved, rejected or abandoned (BR-64) | — | Delete source files and staging rows |
| R-ANL | Raw analytics **13 months** (BR-62) | — | Drop partitions; aggregates kept |
| R-LOG | Processing and security logs ≥ 1 y | **Floor 1 year** (DPDP Rule 8(3)) | Drop after the period |
| R-FIN | Statutory (8 y ⚖) | **Floor = statutory period** (CA) | Keep; pseudonymise identity after account deletion |
| R-KYC | Verification evidence linked to any payout: R-FIN. Evidence for influencers never paid: 1 y after the last attempt or on account deletion ⚖ | TDS-record floor for paid payees | Delete or keep per link to payouts; legal hold wins |
| R-SHAGUN | While the host account exists, or until the host deletes the record ⚖ (L-DP-14; OD-12a: the guest's name becomes "Removed guest" on a guest erasure request, the amount stays) | — | Guest contact details are never part of the record; deleted with the host account |
| R-RISK | Closed cases without action: 1 y; cases with a stop, fraud or law-enforcement link: 3 y or legal hold ⚖ | — | Delete or anonymise |
| R-UGC-PRES | 180 d (or legal hold) | **Floor 180 days** (IT Rules) | Delete from the vault after expiry unless on hold |
| R-AUDIT | 8 y financial and permission actions; 1 y other | Floor per ADR-009 A1 | Partition drop |
| Refund window | **7 days** if no guest link was sent (A-09) | Not below consumer-law minimums ⚖ | Policy setting, not a deletion job |

Each run writes a deletion report (class, counts, duration, errors). Failures alert. Jobs are idempotent and resumable.

## 9. Owner decision: guest opt-out list not built now (L-11, S-06) ⚖

| Field | Record |
|---|---|
| Decision | No self-service guest opt-out ("remove me") button and no cross-event suppression list at launch. Decided by the owner on 2026-11-09 (S-06 REJECTED for now; L-11). |
| What still exists | Guests' DPDP rights are unaffected: any guest can request access, correction or erasure through "Privacy · Contact" (§5), handled within 30 days (target). Consent for platform messages (thank-you, reminders, marketing) is captured **per message type**, and a guest who did not consent gets no platform message. Email auto-send keeps the email provider's bounce and complaint suppression for deliverability; that is not the opt-out list. |
| Risk | (a) Without one-click erasure, the DPDP requirement that withdrawal and rights be as easy as consent may not be met once core obligations apply ⚖. (b) A guest who does not want invitations from a platform user has no fast route, raising complaint and reputational risk. (c) Mailbox providers may expect one-click unsubscribe on invitation emails at volume ⚖ (L-MSG-04). Rated R-16 (3×3) in the threat model. |
| Mitigations | Rights requests via the footer link; per-message-type consent; host-assisted sending (the platform sends nothing from personal accounts); complaint tickets with SLAs; admin can stop abusive events. |
| Revisit by | **~13 May 2027** (DPDP core obligations), **or earlier** before any platform-sent bulk messaging (e.g. the platform WhatsApp API), or if complaints rise. Owner: business owner, with Agent 10 and counsel (L-DP-12). |
| Design readiness | `notifications` keeps a nullable suppression hook so the list can be added without a schema redesign. |

## 10. Influencer KYC data (L-12, ADR-020)

| Item | Rule |
|---|---|
| Collected when | Only at the first payout (just in time). Signup collects login identity and optional social handles only. |
| PAN | Keyed hash (duplicate detection), masked form (display: last 4 characters), AES-256-GCM ciphertext (AAD = influencer ID). Decrypted only by the TDS export job and `finance` with step-up; every read logged (SC-46). |
| Bank / UPI | Rail beneficiary tokens plus masked form. A full account number needed to register on a second rail is encrypted like the PAN. |
| Evidence | `verification_evidence`: check results, name-match score, provider reference IDs, timestamps, the admin's decision and reason. Encrypted; visible only in the Mismatch tab and proof bundles, masked (SC-26). |
| Not collected | Aadhaar, document images, selfies, unless counsel requires them for a specific mismatch case. |
| Retention | R-KYC (§8): with any payout, the statutory financial period; otherwise 1 year after the last attempt ⚖. |
| Rights | The influencer can see their masked details and verification status, correct them (re-verification and 72 h freeze), and request erasure subject to tax-record retention. |
| Notice | The influencer notice explains each check, the providers used and retention before PAN is submitted ⚖ (L-DP-13). |
