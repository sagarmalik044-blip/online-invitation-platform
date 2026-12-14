# ADR-009: Privacy, consent, children's data and retention

- Status: **Accepted** (baseline v1.0, 2026-11-10). Read together with its amendments, which take precedence over the original text. ⚖ Counsel/CA review pending for items marked ⚖.
- Date: 2026-11-08
- Deciders: Agent 10, Agent 06, Agent 01, Agent 00

## Context

- Guests are third parties who never signed up.
- Research T-007 indicates the platform is most likely the **Data Fiduciary** for guest data under the DPDP Act 2023.
- The DPDP Rules 2025 obligations apply from about 13 May 2027 (possibly earlier if the timeline is compressed):
  - standalone itemised notice;
  - consent withdrawal as easy as consent;
  - rights requests handled within 90 days;
  - breach reports to the Board within 72 hours;
  - at least 1 year of processing-log retention;
  - verifiable parental consent for children's data, with no profiling of children.
- Birthday, baby and naming-ceremony events will involve children's names and photos.

## Decision

1. **Build to DPDP from R1.** Don't wait for the commencement date.
2. **Notice and consent service** (`modules/privacy`, owned by Agent 10, implemented with Agent 05):
   - versioned notices per audience (host, guest, influencer, uploader);
   - consent records per purpose and channel, recording the notice version shown;
   - withdrawal;
   - a consent-manager integration hook (Rule 4);
   - an audit trail.
3. **Guest data handling** (the "remove me" action below is superseded by Amendment 2: not built now):
   - The host attests at import that they know the guests and are inviting them.
   - Guest data is used only to deliver that event's invitation, RSVP and gallery. No platform marketing to guests unless they opt in.
   - Every invitation shows a short privacy notice link and a **"remove me"** action. That action deletes or suppresses the guest's personal data for that event and notifies the host.
   - No cross-event guest profiles and no device fingerprinting.
   - Uploaded source files (CSV, PDF, images used for AI extraction) are deleted after the import is approved, rejected or expired. Default expiry is 7 days.
4. **Children** (superseded by Amendment 2: adults are profiled with consent; no child profiling):
   - Events are flagged by type (birthday, baby, naming) and by a host checkbox ("this event features a child").
   - For flagged events: no analytics profiling or advertising, gallery defaults to host-approval and private, no public listing, and the host-parent attests consent for the child's data.
   - Minors cannot create accounts.
   - The verifiable parental consent mechanism (Rule 10) for any feature that collects a child's data directly is subject to legal review.
5. **Rights workflow.** Access, correction, erasure, nomination and grievance requests can be submitted from account settings or the invitation footer. They go to a support queue with a 90-day SLA clock and identity verification.
6. **Retention schedule** (PROPOSED; OD-12 and CA confirm the financial items):

| Data | Retention |
|---|---|
| Guest PII (name, phone, email) | Event end + 180 days, then minimised (first name only) or deleted |
| Event content and published invitation | While the host account exists; host can delete |
| Gallery media | Host's paid retention period (default event end + 12 months), then deleted with derivatives |
| AI import source files | 7 days or on import completion |
| Raw analytics events | 13 months |
| Processing and security logs | ≥ 1 year (DPDP Rule 8(3)) |
| Removed UGC and takedown records | 180 days (IT Rules) |
| Financial records, invoices, ledger | Statutory period (CA to confirm; expected 8 years) |
| Audit log | 8 years for financial and permission actions; 1 year otherwise |

7. **Breach operations.** Incident runbook with a 72-hour Board-report clock, templates for affected-principal notices, and an evidence preservation procedure.
8. **Processors register.** Every sub-processor is listed with purpose, data categories, region and agreement status: hosting, email, AI, payments, video, analytics. AI providers are used with zero-retention or no-training settings where available.

## Consequences

- Each module that stores personal data declares its retention class. The `retention` worker enforces it and reports what it deleted.
- Legal review is a launch blocker for notice wording, the guest-data role analysis and children's consent.

## Amendment 1 (T-020 review, 2026-11-08)

- Rights requests: **internal target 30 days**. 90 days is the legal ceiling, not the goal.
- Audit-log retention: 8 years for financial and permission actions (CA to confirm), 1 year otherwise.
- Incident reporting: CERT-In reporting within **6 hours** applies alongside the DPDP 72-hour Board report. See `docs/security/INCIDENT_RESPONSE.md`.
- The gallery launch is gated on a staffed 24×7 content-moderation on-call (IT Rules 2026 timelines).

## Amendment 2: owner decisions (2026-11-10)

- **Guest opt-out / "remove me" list: not built now** (owner decision S-06). The risk is accepted. Revisit before the DPDP core obligations (~13 May 2027), or before any platform-sent bulk messaging ⚖. Data-principal rights requests (access, correction, erasure) are still handled through the rights workflow.
- **Children:**
  - Analytics and ads profiling apply to hosts and adult guests, with consent.
  - No profiling or advertising based on a child's data (DPDP s.9(3)).
  - A parental consent tick for a child's details and photos records the parent's responsibility ⚖.
- **Defaults** (180 days guest data, 13 months raw analytics, 7-day refund) are admin-changeable and can be switched, within legal minimums. A retention rule cannot be removed altogether where the law requires erasure.
- **Influencer KYC data:** PAN hashed, masked and encrypted; bank/UPI as provider tokens; verification evidence retained per the tax-record period ⚖.

## Amendment 3: reconciliation (2026-11-10)

- **Gallery moderation cover.** Amendment 1 required a 24×7 human moderation on-call before the gallery launches. That gate is replaced by three things together:
  - an automated upload-time scan, with rejection;
  - hide-on-report by default;
  - the on-call rota (owner + one person) for escalations and government or court orders within the legal timelines ⚖ (confirm with counsel).
- **Email.** Platform email (auto-send invitations, reminders, consented thank-you) carries a one-click unsubscribe for the email channel, per Gmail and Yahoo bulk-sender rules. The cross-channel opt-out list stays deferred (Amendment 2).

## Amendment 4: the `consents[]` element and who writes it (technical ruling under OD-27, 2026-12-10)

`ENDPOINT_CATALOGUE_R1` §1 shows customer sign-up as `{email, password, name, consents[]}` and defines no element. The element **is** the `POST /privacy/consents` body of that same catalogue, §2 — `{noticeVersionId, purposes[], messageTypes?[{type, channel}], granted}` — and nothing else: one definition, owned by the privacy module (ADR-009 §2, Bible §11).

- **Auth never writes `consent_records`.** The table stores purpose, channel, action, notice version and source (`ConsentRecord` in `schema.prisma`; `ConsentPurpose`, `ConsentAction`, `ConsentSource`), append-only. Under ADR-021 point 3 it carries **no grant** for `app_api` until the privacy module's card adds its grants and RLS, and ADR-004 §3 with Bible §21 forbids another module writing it.
- **P5-08 signs up on `{email, password, name}`**; the field is added additively (API_CONVENTIONS §1: new optional request fields) by the card that brings the privacy module. Sign-up then accepts `consents[]`, validates it against the §2 shape and writes it through the privacy module's public service in the same request.
- **Launch gate, not a product change.** No real-user sign-up is opened before consent capture exists (ADR-009 §1: build to DPDP from R1). Which purposes sign-up must collect, and the notice wording they point at (`privacy_notices`), stay legal/owner items (ADR-009 consequences); this amendment fixes only shape, owner and order.

Rejected: **(a)** a second, auth-specific consent shape — two definitions of one record; **(b)** the auth card writing `consent_records` with a grant of its own — breaks single-module table ownership and ADR-021's rule that grants arrive with the module that uses the table; **(c)** sign-up dropping `consents[]` with no follow-up — leaves an R1 DPDP gap with no owner.
