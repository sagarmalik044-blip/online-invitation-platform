# Blockers and Owner Decisions

Owner: Agent 00. Last updated: 2026-11-11 (C-9: OD-02b, OD-10a, OD-04a, OD-12a, OD-25 and OD-26 added to the OD table).

Items here stop a phase gate. Each has its impact, a recommended default, and what it blocks. Defaults are reversible engineering proposals; the business owner decides.

## A. Blockers needing owner approval now

| ID | Blocker | Why it matters | Recommendation | Blocks |
|---|---|---|---|---|
| B-01 | **Resolved 2026-11-09.** Git repository initialised on `main` with a root `.gitignore`. `.env`, `*.db`, builds and `node_modules` are ignored. The three unrelated game folders are excluded through `.gitignore` instead of being moved. First commit `d925e28` made 2026-11-09. | n/a | Optionally move the game folders out. | n/a |
| B-02 | **Withdrawn (ADR-017).** The hotfix bundle concerned the pre-existing Katha app, which is out of scope. Whoever operates that app should note the defects recorded in `docs/discovery/T-004..T-006`. | n/a | n/a | n/a |
| B-03 | **Resolved 2026-11-09 (OD-04).** No gift money passes through the platform at launch, so the RBI payment-aggregator constraint does not apply. | n/a | Revisit with counsel before any gift earning model. | n/a |
| B-04 | **Legal and tax review not yet engaged** | Needed for: | Engage a fintech/privacy lawyer and a CA before R1 public launch. Agents prepare questions in `docs/security/LEGAL_REVIEW_QUESTIONS.md`. | R1 launch |
| | | • DPDP role analysis, notice wording, children's consent | | |
| | | • gift settlement model | | |
| | | • principal vs marketplace model for media | | |
| | | • GST SAC and TDS sections | | |
| | | • IT Rules applicability to private galleries | | |
| | | • Consumer Protection Amendment 2026 pricing display | | |
| B-05 | **Resolved 2026-11-09.** The Katha app was moved out of the repository to `C:\Users\sagar\Downloads\katha-app`, as the owner approved. Its git history stays in commit `d925e28`. | n/a | Commit the removal when the owner asks. | n/a |

## B. Owner decisions (OD)

OD-01 to OD-16 come from Agent 01. Their impact and rationale are in `docs/product/DISCOVERY_FINDINGS.md`. OD-17 to OD-24 were added by Agent 00. The binding record of every decision is `docs/orchestration/OWNER_DECISIONS.md`.

| ID | Decision | Recommended default | Blocks |
|---|---|---|---|
| OD-01 | What one template purchase covers | **DECIDED 2026-11-11:** one event with all its functions (OD-01a); guests unlimited at launch, with per-template guest limits and pricing later (OD-01b); free edits until the guest link lifetime ends (OD-01c) | none |
| OD-02 | Monetisation mix | **DECIDED 2026-11-09:** template purchases only at launch | none |
| OD-02b | Revenue streams at launch | **DECIDED 2026-11-09:** exactly two, template purchases and photo downloads; influencer share on both for referred hosts | none |
| OD-03 | Gallery and paid downloads timing | **DECIDED (C-1):** both in R1 | none |
| OD-04 | Shagun money flow | **DECIDED 2026-11-09:** direct UPI to host; no gift fee at launch. **OD-04a (2026-11-11):** UPI intent button kept with QR / Copy UPI ID fallback and admin failure tracking | none |
| OD-05 | Who bears gateway fees on gifts | Moot for G1; decide with G2 | G2 |
| OD-06 | Gift refund policy | G1: none (peer-to-peer). G2: finance-only on documented request. | G2 |
| OD-07 | Media download revenue | **DECIDED 2026-11-09:** platform revenue; no host or uploader share | none |
| OD-08 | Media download pricing | **DECIDED 2026-11-12:** one flat price per event, whatever the photo count; photos uploaded after the purchase included (uploads close with the link, BR-72); the purchased download is not tied to the link lifetime; removed photos excluded with no price adjustment. OD-08a: prices admin-set and changeable at any time | Photo downloads (R1, WP-11) |
| OD-09 | Influencer commission scope | **DECIDED 2026-11-09:** all revenue for referred hosts; additive cut on gift-related amounts only if gift revenue is introduced later, so no gift cut at launch (C-2); AUTO/MANUAL payouts with proofs | none |
| OD-10 | Languages | **DECIDED 2026-11-09:** en, hi, mr, gu, bn, ta, te at launch | none |
| OD-10a | Language switcher | **DECIDED 2026-11-09:** sticky, always visible, one click, brief glow at the start of a visit, reduced-motion aware, admin-configurable | none |
| OD-11 | Brand and domains | **DECIDED 2026-11-09:** InvitationHub; `invitationhub.store`, `invite.invitationhub.store`, `admin.invitationhub.site`, `partners.invitationhub.site`; link `https://invite.invitationhub.store/{event-slug}/{token}` | none |
| OD-12 | Guest data retention and consent wording | **DECIDED (A-09, L-23):** 180 days after the event by default, admin-changeable within legal minimums; the wording needs lawyer review ⚖. **OD-12a (2026-11-11):** the shagun ledger is kept while the host account exists, with safeguards | none (wording: B-04) |
| OD-13 | Video | **DECIDED 2026-11-09:** photos only at launch; video later. **2026-12-06, L-39:** video invitations wanted as a template format, release open (L-39a); the gallery stays photos only | L-39a (owner) |
| OD-14 | Sending channels (platform WhatsApp Business API) | **DECIDED (L-7):** tap queue (WhatsApp, Instagram DM, Messenger) + email auto-send at launch; platform WhatsApp API and SMS later, as admin toggles | none |
| OD-15 | Template refund policy | **DECIDED (A-09, L-23):** 7 days if no guest link was sent; admin-changeable | none |
| OD-16 | Support tooling | Integrate an external helpdesk; build only the unified customer view | Support (R2) |
| OD-17 | Withdrawn (ADR-017): there are no earlier guest links for this project | none | none |
| OD-18 | B2B / white-label (planners, agencies) scope and timing | R4; schema is tenant-ready now | ADR-005 |
| OD-19 | Is a third-party product-analytics tool acceptable? | First-party pipeline only in R1 | ADR-012 |
| OD-20 | Hosting | **DECIDED 2026-11-09 (final):** production starts near-free on Oracle Cloud Always Free + Cloudflare (Pro recommended), about ₹3k/month, with mandatory safeguards; staged upgrades to M1-HA and beyond (ADR-013 A3) | none |
| OD-21 | Allow AI crawlers (GPTBot, ClaudeBot and others) on marketing pages | **DECIDED (A-07, L-21):** allowed on marketing pages with full GEO; admin toggle; guest and app pages blocked | none |
| OD-22 | Human on-call for production from R1 launch | **DECIDED (A-08, L-22):** owner + one more person | none |
| OD-23 | Payment gateway combo | **DECIDED 2026-11-09:** Cashfree + Razorpay (+PayU optional) | none |
| OD-24 | Inferred requirements review | **RESOLVED 2026-11-10:** all items reviewed one by one | none |
| OD-25 | Database RPO | **DECIDED 2026-11-11:** 1 minute strict for all data; `archive_timeout` 30 s; restore test fails above 60 s | none |
| OD-26 | Release slot of the extended affiliate suite and the SEO centre | **DECIDED 2026-11-11:** both R2 (Bible §3); admin-set commission stays R1 | none |

## C. Known limitations accepted by the proposed design

| ID | Limitation | Reason |
|---|---|---|
| L-01 | G1 gifts cannot be verified by the platform (they are declared) | The platform does not touch the money, by design |
| L-02 | Bulk invitation sending is host-assisted, not fully automated | WhatsApp opt-in policy; personal-account automation is prohibited |
| L-03 | No screenshot or screen-recording prevention | Impossible in browsers. Protected viewing uses no downloads, watermarks, signed URLs and logging. |
| L-04 | Capacity numbers are targets until load-tested | No capacity claim without a report (Bible section 17) |

## D. Accepted risks to watch (2026-11-10)

| ID | Risk | Mitigation |
|---|---|---|
| L-R1 | A two-person on-call against the 2 h / 3 h takedown timers and night incidents creates fatigue and missed-alert risk | Automated scan and hide-on-report cover most cases. Add a third person or paid moderation support when gallery volume grows; measure alert response time monthly. |
| L-R2 | Near-free stage: a VM failure stops RSVP, payments and the dashboard for 1-2 h | Upgrade triggers in ADR-013 A3; tested rebuild IaC; nightly restore test. |
| L-R3 | Guest opt-out list deferred | Revisit before ~13 May 2027 (DPDP core obligations) or before platform-sent bulk messaging ⚖. |
