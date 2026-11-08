# Data Governance

| Field | Value |
|---|---|
| Owner | Agent 10; physical retention jobs by Agent 06 and 12 |
| Status | DRAFT v0.1. The role analysis, notice wording and children's consent need privacy-counsel review (⚖). |
| Decisions | ADR-009, ADR-010, ADR-011, ADR-012 |
| Law | DPDP Act 2023 and DPDP Rules 2025 (G.S.R. 846(E)); IT Rules 2021 + 2026 amendment; RBI payment-data storage. See `docs/discovery/T-007-*`. |

## 1. Classification

| Class | Definition | Examples | Handling |
|---|---|---|---|
| **Restricted** | Compromise causes direct financial or legal harm | Provider secrets, token keys, KYC docs and refs, bank/VPA details, PAN | Secrets manager / restricted bucket. Never in logs or analytics. Access logged, with named roles only. |
| **Confidential-PII** | Personal data of identifiable people | Guest names, phones, emails, RSVPs, blessings, media of people, host and influencer profiles, IP addresses | Purpose-limited; retention-bound; export and delete supported; encrypted at rest; minimised in logs |
| **Confidential-Business** | Commercially sensitive, non-personal | Prices, rule versions, revenue reports, templates in draft | Role-based access |
| **Internal** | Operational | Pseudonymous analytics, metrics, audit records (PII-minimised) | Retention-bound |
| **Public** | Intended to be public | Published marketing content, catalogue metadata | n/a |

## 2. Data inventory (per module)

Role: **DF** = the platform is Data Fiduciary. **DP** = the platform is a processor for a business host. ⚖ marks a role that needs confirmation.

| Module | Personal data | Purpose | Data principal | Role | Retention class | Processors |
|---|---|---|---|---|---|---|
| auth / users | Name, email, phone, password hash, sessions, IP (truncated) | Account, security | Host, staff, influencer | DF | Account life + 1 y logs | Email/SMS provider |
| tenants | Workspace member emails | Collaboration | Co-hosts | DF | Account life | none |
| events | Host names, venue address, story text, cover photo | Invitation content | Host and named people (e.g. couple) | DF | Account life (host deletes) | CDN |
| guests | Guest name, phone (E.164), email, group, ceremonies, notes | Deliver the invitation for this event only | Guest (third party) | **DF ⚖** (DP for business hosts) | **R-GUEST**: event end + 180 d (BR-60) | none |
| invitations (links) | Token hash/ciphertext, open events (time, coarse UA class, coarse geo) | Link delivery, host-facing tracking | Guest | DF | R-GUEST | none |
| rsvp | Response, party size, meal choice, message | Host planning | Guest | DF | R-GUEST | none |
| gifts (G1) | Declared amount, blessing, sender display choices | Host record | Guest | DF | R-GUEST (blessings) / R-FIN-LITE (declared gift record: 8 y? ⚖) | none |
| media / social | Photos and videos (faces, possibly children), uploader display name, likes, comments | Event gallery | Guests, uploaders, people depicted | DF ⚖ | **R-MEDIA**: host retention (default event + 12 mo, BR-61) | Storage, video service, CSAM-hash service |
| ai | Uploaded source files, extracted rows | Guest import | Guests | DF | **R-AI-SRC**: 7 d (BR-64) | AI provider (zero-retention setting) |
| notifications | Recipient address, message log, delivery status, consent and suppression state | Send and prove consent | Guest, host | DF | 1 y (logs); suppression indefinite (minimal: hashed address) | Email, WhatsApp, SMS |
| orders / payments / ledger | Buyer name, email, billing state, GSTIN, provider IDs (no card data) | Sale, tax, accounting | Host | DF | **R-FIN**: statutory (8 y ⚖, BR-65), pseudonymised after account deletion | Razorpay |
| influencers / payouts | Legal name, PAN, bank/VPA (tokenised at provider), social handles, KYC status | Payouts, tax | Influencer, royalty payee | DF | R-FIN | Razorpay/RazorpayX, PAN verification |
| analytics | Pseudonymous `anon_id`, user ID (hosts), events, coarse geo, device class | Product analytics (consented) | Visitors, hosts | DF | **R-ANL**: raw 13 mo (BR-62) | Optional analytics tool (OD-19) |
| support | Ticket text, attachments | Support | Any | DF | 2 y after closure (proposed) | Helpdesk (OD-16) |
| audit | Actor ID, action, minimised diff | Accountability | Staff, users | DF | 8 y financial and permission actions; 1 y other | none |
| privacy | Consent records, notice versions, rights requests | Compliance proof | All | DF | Life of relationship + 3 y (proposed ⚖) | none |

**Rules**

1. Every new table declares its class and retention class in its module README. CI fails if a Prisma model lacks a `/// @retention <class>` doc comment (Agent 06 to implement).
2. No guest data in prompts for marketing or analytics. No cross-event guest profiles.
3. No raw IPs in analytics. Security logs keep truncated IPs (/24 for IPv4, /48 for IPv6) unless an incident requires otherwise.

## 3. DPDP obligation → control mapping

| Obligation | Source | Control | Release |
|---|---|---|---|
| Notice: standalone, plain language, itemised data and purposes, withdrawal method, rights, how to complain to the Board | Act s.5; Rule 3 | `privacy` module: versioned notices per audience (host, guest, influencer, uploader), in English and Hindi; shown before collection; version recorded with each consent | R1 |
| Consent: free, specific, informed, withdrawable as easily as given | s.6 | Consent records per purpose and channel (analytics, marketing, WhatsApp opt-in, AI processing notice); a one-click withdrawal in settings and footer | R1 |
| Guest data supplied by the host (lawful basis) | s.4-7 ⚖ | Host attestation at import (BR-67); purpose limitation to the event; first-touch notice on the invitation; **"remove me"** on every invitation, which erases or suppresses that guest's data for the event and notifies the host; no marketing to guests without opt-in | R1 |
| Consent managers | Rule 4 (~13 Nov 2026) | Integration hook: accept consent artefacts and withdrawals from registered consent managers; maps to internal consent records | R2 (hook designed in R1) |
| Reasonable security safeguards | s.8(5); Rule 6 | SECURITY_CONTROLS (encryption, access control, logging, backups, incident response) | R1 |
| Breach intimation: principals without delay; Board initial without delay and detailed within 72 h | s.8(6); Rule 7 | INCIDENT_RESPONSE §3 runbook, templates, clock | R1 |
| Retention and erasure when purpose is served; logs ≥ 1 year | s.8(7); Rule 8 | Retention scheduler (`retention` queue) per class; erasure reports; processing logs ≥ 1 y | R1 |
| Data principal rights: access, correction, erasure, grievance, nomination; response ≤ 90 days | s.11-14; Rule 14 | Rights request workflow (§5); identity verification; SLA clock; published grievance contact | R1 |
| Children: verifiable parental consent; no tracking, behavioural monitoring or targeted ads | s.9; Rule 10 | Children's-data guard (§4) | R1 policy; R2 gallery |
| Processor obligations | s.8(2) | Processor register (§7); DPAs; zero-retention AI settings | R1 |
| Significant Data Fiduciary duties | s.10; Rule 13 | Not designated. Monitor notifications. If designated: DPO in India, audits, DPIA, algorithmic due diligence. | Watch |
| Cross-border transfer | s.16; Rule 15 | Processor register records region. Payment data stays in India (RBI). Prefer India regions. | R1 |

## 4. Children's-data guard

Flagged events are birthday, baby announcement and naming ceremony by type, plus any event where the host ticks "This event features a child".

| Area | Rule |
|---|---|
| Accounts | Minors cannot create accounts. Signup asks for date of birth or an 18+ attestation. |
| Analytics | Guest-page analytics for flagged events record only host-facing operational events (opened, RSVP), with no behavioural profiling. No marketing pixels on flagged events. |
| Advertising | None on any guest page (platform policy). Never targeted at children. |
| Gallery | Defaults for flagged events: private to link holders, uploads need host approval, never indexed, no public profile of the child. Downloads follow the normal entitlement rules. |
| Consent | The host (parent or guardian) attests at event creation that they consent to the child's data being processed for this event. Verifiable parental consent per Rule 10 is needed for any feature that collects data **from** a child directly, which we avoid. ⚖ counsel to confirm the attestation suffices. |
| Gifts | Payee is the adult host only (BR-48) |

## 5. Rights, export and deletion workflows

**Intake** happens through account settings ("Privacy & data"), the invitation footer ("Privacy · Remove me · Contact") or the published grievance email. Each request becomes a `privacy_requests` row with type, principal, verification state, `due_at` (+90 d) and status.

| Request | Who | Process |
|---|---|---|
| Access / export | Host, influencer | Async job builds a ZIP: profile, events, guest lists, RSVPs, blessings, orders, invoices, media index, consents. Signed link valid 24 h. Audit-logged. |
| Access (guest) | Guest | The guest proves control via their invitation token or an OTP to the stored phone or email. They receive their own data for that event. |
| Correction | Any | Self-service where possible, otherwise a support task |
| Erasure: host account | Host | 14-day grace period (cancellable), then cross-module deletion via `user.deleted`. Published invitations show a neutral unavailable page (BR-76). Financial records are pseudonymised and kept (R-FIN). Backups age out. |
| Erasure: "remove me" (guest) | Guest | Immediate suppression and erasure of that guest's PII for the event (name replaced with "Removed guest"; phone and email deleted; RSVP kept as an anonymous count; blessings removed). Host notified. Address added to the suppression list as a hash. |
| Erasure: uploader media | Uploader | Their items are deleted from the gallery and future exports (BR-63) |
| Grievance | Any | Ticket with SLA. Escalation path to the Board disclosed in the notice. |

Erasure propagates to search indexes, caches (CDN purge) and the analytics `user_id` mapping. Each module publishes an `erasure.completed` acknowledgement, and the request closes only when every owning module has acknowledged.

## 6. UGC trust and safety (event galleries, blessings, comments)

**Pipeline:** upload → quarantine → ClamAV → CSAM perceptual-hash match (industry hash list provider ⚖) → nudity/violence classifier → host moderation (default PENDING, BR-90) → published.

| Trigger | SLA timer (IT Rules as amended 2026 ⚖ confirm sub-rules) | Action |
|---|---|---|
| Government or court takedown order | **3 hours** | On-call legal/ops removes it, preserves it, records it |
| Complaint about specified content (e.g. NCII, nudity, impersonation) | **2 hours** | Remove pending review; preserve |
| Urgent complaint | **36 hours** | Review and act |
| Other grievance | **7 days** | Resolve and respond |
| CSAM hash match or confirmed CSAM | Immediate | Block, do not show to the host, preserve, report to authorities (POCSO; cybercrime.gov.in), suspend the uploader |
| User reports (BR-92) | Auto-hide at ≥ 3 reports, or at 1 for severe categories | Moderation queue |

- **Preservation vault.** Removed content and associated records go to a restricted bucket for **180 days** (IT Rules), longer under legal hold. Access is restricted to legal/trust-and-safety roles and logged.
- **SGI labelling.** Any AI-generated or AI-altered media produced by platform tools carries a visible label and C2PA metadata or another permanent identifier. User-uploaded media is not altered.
- **Terms reminder.** Users receive the terms and acceptable-use reminder at least every 3 months while active (2026 amendment ⚖).
- **Grievance officer.** Name and contact are published on the website. The ticket system has an SLA dashboard.

## 7. Processor register (template; maintained in `docs/security/PROCESSOR_REGISTER.md` once vendors are chosen)

| Processor | Purpose | Data categories | Region | Transfer basis | DPA signed | Retention at processor | Owner |
|---|---|---|---|---|---|---|---|
| e.g. Razorpay | Payments, payouts | Buyer contact, payment metadata, payee KYC | India | Domestic | ☐ | Provider policy | 08 |
| e.g. AI provider | Guest extraction | Uploaded lists (names, phones) | per vendor | s.16 (no negative list) | ☐ | Zero-retention setting | 07 |
| e.g. Email provider | Transactional email | Email, name | per vendor | s.16 | ☐ | n/a | 05 |
| Hosting, DB, storage, CDN, video, analytics, helpdesk, CSAM hash service | n/a | n/a | n/a | n/a | ☐ | n/a | 12 |

## 8. Retention classes (enforced by the `retention` worker)

| Class | Rule | Job behaviour |
|---|---|---|
| R-GUEST | Event end (last ceremony) + 180 d; host may extend to max 2 y (BR-60) | Minimise: keep first name and anonymous RSVP counts; delete phone, email, notes, blessings text. Report counts. |
| R-MEDIA | Host retention (default event + 12 mo); 30-day warning (BR-61) | Delete originals and derivatives; CDN purge |
| R-AI-SRC | 7 d after import approved, rejected or abandoned (BR-64) | Delete source files and staging rows |
| R-ANL | Raw 13 months (BR-62) | Drop partitions |
| R-LOG | ≥ 1 y processing and security logs | Drop after the retention period |
| R-FIN | Statutory (8 y ⚖) | Keep; pseudonymise identity after account deletion |
| R-UGC-PRES | 180 d (or legal hold) | Delete from the vault after expiry, unless on hold |
| R-AUDIT | 8 y (financial and permission actions), 1 y other | Partition drop |

Each job run writes a deletion report (class, counts, duration, errors). Failures alert. Jobs are idempotent and resumable.
