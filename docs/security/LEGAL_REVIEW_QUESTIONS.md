# Questions for Qualified Counsel and the CA

| Field | Value |
|---|---|
| Owner | Agent 10 (privacy and IT law), Agent 08 (payments and tax) |
| Status | Ready to send (v0.2, T-029, 2026-11-10). Blocker B-04. |
| Context pack | Attach: Bible §2, §13, §14, §23; ADR-006, ADR-007 (with Amendments 2-3), ADR-009, ADR-018, ADR-019, ADR-020; `docs/discovery/T-007-india-compliance-research.md`; `docs/payments/*`; `docs/security/DATA_GOVERNANCE.md` |

Each question states our current design assumption so counsel can confirm or correct it. Answers are recorded against the question ID and linked from the relevant ADR. IDs are stable: withdrawn questions keep their ID, and new questions are added at the end of each group.

## A. Payments and RBI (fintech counsel + gateway compliance teams)

| ID | Question | Our current assumption |
|---|---|---|
| L-PAY-01 | *Deferred.* Under the RBI PA Directions (15 Sep 2025), can a licensed provider settle guest shagun to hosts minus a platform fee (split settlement, "G2")? | Not pursued at launch (OD-04). Kept for after scale. |
| L-PAY-02 | Is our launch gifting design compliant? The guest pays the host's own UPI ID by **scanning a QR or copying the UPI ID** shown on the invitation (no `upi://pay` intent button, per NPCI OC-76A). The platform never receives the funds, charges **no fee or commission**, and records a guest-declared, host-confirmed entry in a shagun ledger. Does generating the QR or showing the UPI ID create any payment-system obligation for us? | Compliant; the platform is not in the flow of funds. |
| L-PAY-03 | *Deferred.* If gift earnings are pursued after scale, which licensed structures are viable (PA approval, bank escrow, PPI partner), and what host KYC applies? | To be advised later (`GATEWAY_RESEARCH.md` §F.5, §G). |
| L-PAY-04 | Is a non-withdrawable, platform-only credit (host reward credit from the guest-offer hook, referral credit) a closed-system PPI needing no authorisation? Does the April 2026 draft PPI Direction change this? | Closed-system; no authorisation. |
| L-PAY-05 | *Withdrawn (OD-07).* Media downloads with a royalty share to uploaders. | The platform keeps all photo-download revenue; no royalty. See L-PAY-08. |
| L-PAY-06 | Do RBI payment-data storage requirements apply to the transaction metadata we keep (provider IDs, amounts, buyer contact)? | We keep it in India regardless (database and both backup stores in India). |
| L-PAY-07 | Refund policy and consumer protection: is "refund within 7 days if no guest link was sent; none after links are sent" acceptable for digital goods? Which minimums bind the admin when the window is changed? | Acceptable if disclosed before purchase; no statutory minimum for digital goods. |
| L-PAY-08 | **Photo downloads sold by the platform** with no share to uploaders (OD-07): what licence must hosts and guests grant in the upload terms for us to sell downloads of their photos? Do people depicted (including children) need to consent to the sale? | Licence in the upload terms; downloads sold only to the event's host and guests; depicted persons can request removal. |
| L-PAY-09 | **Direct-UPI gifting disclaimers and liability.** What must the shagun panel say (e.g. "goes directly to the host; InvitationHub does not receive, hold or refund it; check the verified name")? Does showing "verified" next to a UPI holder name create liability if a fraudster's real name is shown? Does intermediary safe harbour cover fake-wedding scams run through invitations? | Disclaimer plus "verified" meaning only "name returned by the bank network" protects us; safe harbour applies with due diligence. |
| L-PAY-10 | **Multi-gateway combo.** Any restriction on holding live merchant accounts with Cashfree, Razorpay and PayU at once, routing by method, warm-standby traffic, and automatic failover? Any anti-orchestrator or exclusivity clauses to watch in the contracts? | Permitted; review each contract (GATEWAY_RESEARCH E.2 Q12). |
| L-PAY-11 | **Payout fee deducted from influencers** (₹3-5 per transfer, admin-changeable): what must the agreement and statement disclose? | Clickwrap disclosure plus a statement line suffices. |
| L-PAY-12 | **Just-in-time influencer verification** using a gateway's PAN check, penny drop and UPI name lookup, with automatic approval on a name match: any KYC rule we must meet as the payer, beyond the rail's own beneficiary checks? | None beyond PAN for TDS and the rail's checks. |

## B. Data protection: DPDP Act 2023 and Rules 2025 (privacy counsel)

| ID | Question | Our current assumption |
|---|---|---|
| L-DP-01 | When an individual host uploads guests' names and contacts, is the **platform** the Data Fiduciary for that guest data, or a processor? What lawful basis applies without guests' prior consent? | Platform is Data Fiduciary; relies on host attestation, purpose limitation and a first-touch notice with a "Privacy · Contact" route. |
| L-DP-02 | For business hosts (planners, corporates), confirm the platform is a processor and the contract terms needed. | Processor; DPA in business terms. |
| L-DP-03 | Is the guest-facing notice on the invitation page (short notice, link to full notice, privacy contact) sufficient given the guest never interacted with us before? | First-touch notice suffices. |
| L-DP-04 | Children's events: is the host's **parental consent tick** (parent or guardian, recorded with time, notice version and identity; responsibility recorded with the parent) sufficient "verifiable parental consent" under Rule 10 for the child's name and photos? Which Rule 10 method fits? | The tick plus the host's verified account suffices for an invitation. |
| L-DP-05 | Gallery photos of guests (including minors) uploaded by other guests: whose consent is needed, and what takedown and erasure obligations do we owe people depicted? | Upload-time scan, no host approval (L-28: the uploader can delete and the host can remove a photo), report-and-hide, erasure path for depicted persons. |
| L-DP-06 | Confirm the commencement timeline (Rule 4 ~13 Nov 2026; core obligations ~13 May 2027) and any compressed-timeline notification. | As stated; build to compliance from R1. |
| L-DP-07 | Is deleting guest PII 180 days after the event acceptable, and may the admin shorten or lengthen it? Any minimum that conflicts (Rule 8(3) 1-year logs)? | Yes; logs minimised but kept 1 year. |
| L-DP-08 | Sending uploaded guest lists to an AI provider (possibly outside India): cross-border and processor terms? | s.16 permits; DPA plus zero retention; notice to the host. |
| L-DP-09 | Breach notification: the Board's prescribed channel and format; does CERT-In 6-hour reporting also apply? | Both apply; runbook prepared. |
| L-DP-10 | Analytics on guest invitation pages shown to the host: guest consent needed, or within the invitation purpose? Cookie consent for visitors? And the host viewer hint (L-27: a first-party, privilege-free cookie set only at a host's sign-in so that guest links of the host's own event show the locked gallery view): strictly necessary, or does it need consent? | Within purpose for host-facing basics; consent for anything beyond. The viewer hint is strictly necessary for a feature the signed-in host uses, so no consent banner; counsel to confirm ⚖. |
| L-DP-11 | **Children's ads profiling.** We profile hosts and adult guests for analytics and ads **only with consent**, and never use a child's data. Is targeting an adult based on attending a child-flagged event (e.g. a naming ceremony) "processing a child's data" for targeted advertising under s.9(3)? | Yes, so such signals are excluded from adult profiles and audiences. |
| L-DP-12 | **Deferring the guest opt-out list** (owner decision L-11): with no one-click "remove me" and no cross-event suppression, but rights requests via a footer link and consent per message type, are we compliant (a) now and (b) after core obligations start ~13 May 2027? What is the minimum we must add, and by when? | Compliant now; revisit before 13 May 2027 or before any platform-sent bulk messaging. |
| L-DP-13 | **Influencer KYC data**: lawful basis for PAN and bank/UPI checks at first payout; may we keep verification evidence (results, provider reference IDs, timestamps) for influencers never paid, and for how long? Notice content? | Legal obligation (TDS) plus contract; 1 year if never paid; 8 years once any payout is made (L-TAX-08). |
| L-DP-14 | **Shagun ledger retention**: the host's record of guest display names, declared amounts and blessings. May it be kept for the host account's life rather than the 180-day guest-data period? | Yes, as the host's own record, minimised (no guest contacts). |
| L-DP-15 | **Fraud risk scoring** of hosts and influencers, deep-investigation analytics, and evidence kept for law enforcement: is this a legitimate use without consent? What notice is needed, and may we share evidence with police without a formal order? | Legitimate use for fraud prevention; notice in the privacy policy; share only on lawful request. |
| L-DP-16 | **Admin-changeable retention defaults** (180 days guest data, 13 months raw analytics, 7-day refund): which legal floors and ceilings must the validator enforce? | Floors: 1 year logs, statutory financial period, 180 days preserved UGC; no fixed ceilings. |

## C. IT Act and intermediary obligations (IT/tech counsel)

| ID | Question | Our current assumption |
|---|---|---|
| L-IT-01 | Are private, link-only galleries and invitations "intermediary" services under IT Rules 2021 with the Feb 2026 amendments (3 h government orders, 2 h specified content, 36 h urgent, 7-day grievance)? Which sub-rules map to which timeline? | Yes; we comply. |
| L-IT-02 | SGI rules: do AI features (AI wording, transliteration, any future AI photo styling) require labelling or metadata? | Label plus C2PA for AI-generated or altered media; text needs no label (⚖). |
| L-IT-03 | Grievance officer requirements for our size: residency, publication, response formats; does our automatic complaint system (auto-acknowledgement, SLA timers) meet them? | Published grievance officer in India; yes. |
| L-IT-04 | CSAM: reporting procedure and preservation duty under POCSO and IT Rules; may we use international hash-list services? | Report to police / cybercrime.gov.in; preserve; use hash matching. |
| L-IT-05 | **Upload-time scanning with automatic rejection** (image classifier plus CSAM hash matching), and **hiding a reported photo by default** before review: any legal issue with automated rejection without human review, with the rejection message, or with how long we keep rejected uploads? | Lawful; keep rejected CSAM under preservation rules, delete other rejected uploads promptly. |
| L-IT-06 | **External-link allow-list and APK/file ban**: do these meet due diligence against phishing and malware distribution? Any duty to notify guests who opened a link later found malicious? | Meets due diligence; no duty beyond takedown and reporting. |
| L-IT-07 | **Admin-only stop**: the system never suspends an event automatically; it scores, alerts and an admin decides. Does relying on human decision (with paging, 24×7 on-call of two people) satisfy IT Rules due diligence and our safe-harbour position? | Yes, with documented SLAs. |

## D. Consumer protection and advertising

| ID | Question | Our current assumption |
|---|---|---|
| L-CP-01 | Do the Consumer Protection (E-Commerce) Amendment Rules 2026 (from 1 Jan 2027) apply to a seller of its own digital goods? Is the "prior price" the lowest price in the preceding 30 days, and per region or language scope? | Applies; 30-day lowest per scope. |
| L-CP-02 | Is an annual dark-pattern self-audit certificate required for us, and where must it be displayed? | Yes, if the Amendment applies. |
| L-CP-03 | Influencer programme: what must our agreement require for ASCI and CCPA endorsement compliance? Is the platform liable for an influencer's non-disclosure? | Mandatory disclosure clause, disclosure helper, monitoring and clawback; shared liability. |
| L-CP-04 | Are host-shared invitation pages with growth hooks (brand line, post-RSVP call-to-action, guest offer) "advertisements"? Must the host reward for a used guest offer be disclosed to guests? | Not ads for the host; hooks labelled as InvitationHub; reward disclosed in the offer terms. |
| L-CP-05 | **Pricing toolkit**: confirm each mechanic is lawful as designed: "MRP" label on digital goods (Legal Metrology); strike-through only against the 30-day lowest price; flash and festival countdowns tied to a real end time and never extended while shown; early-bird and announced price rises; bundles' "save ₹X" from current component prices; first-purchase offers; "N left" only from a real quantity cap; region and language pricing. | Lawful with these guardrails; avoid the word "MRP" if counsel prefers "Price". |
| L-CP-06 | E-Commerce Rules 2020: do the grievance-officer, acknowledgement (48 h) and redress (1 month) duties apply to us as a seller, alongside the IT Rules timelines? | Yes; the complaint system meets the stricter of the two. |

## E. Messaging

| ID | Question | Our current assumption |
|---|---|---|
| L-MSG-01 | Under TRAI TCCCPR 2018 (and 2025 amendments), is an invitation SMS sent by the platform on a host's behalf promotional, service or transactional? | Not relevant at launch: no SMS and no phone OTP. Revisit if enabled. |
| L-MSG-02 | WhatsApp: is our design (no platform sending from personal accounts; a tap queue the host operates; platform WhatsApp API later and only for opted-in guests) consistent with WhatsApp Business policy and Indian law? | Yes. |
| L-MSG-03 | Email invitations auto-sent through our infrastructure on a host's explicit action: any consent issue? | Low risk; sent on the host's instruction. |
| L-MSG-04 | Without an opt-out list (L-11), must invitation, reminder and thank-you emails carry a one-click unsubscribe now (law or mailbox-provider rules)? Thank-you and reminder messages go only to guests who ticked consent. | Not legally required for host-initiated invitations; provider bounce and complaint suppression kept; revisit with L-DP-12. |

## F. Tax (CA)

| ID | Question | Our current assumption |
|---|---|---|
| L-TAX-01 | SAC code and GST rate for template licences and photo downloads sold B2C in India: 998431 vs 998439, 18%? Place of supply when the billing state is captured at checkout? | 18%; SAC to confirm; buyer state on record. |
| L-TAX-02 | GST-inclusive B2C pricing with back-calculated tax: acceptable invoice presentation and rounding? | Yes. |
| L-TAX-03 | Influencer commission TDS under IT Act 2025 s.393: commission (2%, ₹20,000) vs professional fees (10%, ₹50,000)? Timing (credit vs payment), threshold catch-up, and provisional no-PAN credits recomputed on verification? | Commission at 2%, at credit, with catch-up. |
| L-TAX-04 | Perks (free templates, prizes) for influencers: TDS (ex-194R) and valuation. | 10% above ₹20,000 per FY. |
| L-TAX-05 | *Withdrawn (OD-07).* Royalties to media owners. | No royalties. |
| L-TAX-06 | Confirm no s.52 TCS / ex-194-O TDS (no marketplace model), and that shagun paid directly to hosts is outside our GST and TDS scope. | Confirmed by assumption. |
| L-TAX-07 | Credit notes for refunds and lost chargebacks: timing limits and GSTR reporting. | Standard credit-note rules. |
| L-TAX-08 | Statutory retention for invoices, ledgers, payout records and influencer verification evidence (BR-65). | 8 years. |
| L-TAX-09 | Shagun ledger export disclaimer wording (`TAX_AND_PAYOUT_COMPLIANCE.md` §5): adequate? Any reporting obligation for gifts we never handle? | Adequate; no obligation. |
| L-TAX-10 | **Payout-fee recovery**: is the ₹3-5 deducted from an influencer's payout a taxable supply by us (18% GST) or a reimbursement? Is TDS computed on the commission before the fee? | Reimbursement-like other income, GST to confirm; TDS on the gross commission. |
| L-TAX-11 | **Host reward credit and discounts**: GST treatment when closed-loop credit reduces an order's price; any provision for unredeemed credit? | Treated as a discount; no provision until material. |
| L-TAX-12 | **Automatic GST invoices**: e-invoicing applicability below and above the AATO threshold; B2C invoice presentation; place of supply under region pricing. | No e-invoicing until the threshold; buyer's state is the place of supply. |
| L-TAX-13 | Cash bonuses and leaderboard prizes for influencers: commission (same TDS code) or a separate section? | Commission. |
| L-TAX-14 | Self-billing vs payee invoices for GST-registered influencers. | Payee invoices; self-billing only if the CA advises. |

## Added by the orchestrator (2026-11-10)

| ID | Question | For |
|---|---|---|
| L-ORCH-01 | GST treatment when the payout transfer fee is recovered from the influencer's payout: is it a supply by the platform, and is GST due on the recovered fee? | CA ⚖ |
| L-ORCH-02 | TDS base for influencer commission: is it the gross commission, or the commission net of the recovered transfer fee? | CA ⚖ |
| L-ORCH-03 | Accounting and GST treatment of the closed-loop host reward credit (ADR-018): a discount, a liability, or neither? Confirm it is not a PPI. | CA + counsel ⚖ |
| L-ORCH-04 | Is the gallery moderation cover (automated scan, hide-on-report, two-person on-call) enough for the IT Rules 2026 timelines at launch volumes? | Counsel ⚖ |
