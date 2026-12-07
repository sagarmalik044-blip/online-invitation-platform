# Proposed Additions Register

| Field | Value |
|---|---|
| Owner | Business owner (decides). Agent 01 maintains it. |
| Created | 2026-11-09, by ADR-017 after `PROJECT_SCOPE_AUDIT.md` |
| Rule | Only items marked **APPROVED** are requirements. **PENDING** items are proposals; build work may not depend on them. **WITHDRAWN** items are not requirements, and they come back only if the owner adds them as new requirements. |

Source tags:

- **PROMPT**: the master build prompt.
- **OWNER**: a later owner decision.
- **INFERRED-SKILL**: the invitation-platform guidance skill loaded on 2026-11-08.
- **INFERRED-RESEARCH**: the compliance research T-007.
- **INFERRED-AGENT**: proposals by the orchestrator or the agents.
- **LEGACY**: the out-of-scope Katha app or the Vivaah 3D prototype.

## 1. Reviewed by the owner (OD-24, resolved 2026-11-10)

| ID | Item | Source | Where it appears | Recommendation | Decision |
|---|---|---|---|---|---|
| S-01 | Link permanence: links pin a published version; revoked or expired links show a friendly page, never a raw 404 | INFERRED-SKILL | ADR-002 §4-5, BR-71..77, MR-05 | Approve: guests hold links that cannot be recalled | **APPROVED, modified (owner)**: no raw 404; version pinning kept. Link stays live until **24 h after the event day ends** (admin-configurable; changes apply live to existing events). It then becomes a dynamic, admin-managed **promotional page** (benefits, offers, few-step purchase funnel) that keeps the chain going. |
| S-02 | Video invitations | INFERRED-SKILL | MR-01, OD-13, FR-REN-08 | Defer to R4 | **DEFERRED** by owner (OD-13): photos only at launch. **Superseded 2026-12-06 by L-39:** video invitations are wanted as a template format; release open (L-39a) |
| S-03 | Per-guest link-preview (Open Graph) cards | INFERRED-SKILL | MR-02, FR-INV-05, ADR-002 §8 | Approve for R1: the preview card is the first thing a guest sees in WhatsApp | **APPROVED** by owner (2026-11-09), with admin-managed brand line |
| S-04 | WhatsApp/Instagram in-app browser compatibility layer | INFERRED-SKILL | MR-03, FR-INV-12, ADR-015 | Approve for R1 | **APPROVED**: WhatsApp, Instagram **and Facebook** in-app browsers (plus Telegram) |
| S-05 | Multi-ceremony events with per-guest ceremony access | INFERRED-SKILL | MR-04, FR-EVT-03, FR-GST-09, FR-RSVP-03 | Approve for R2; keep the data model ready | **APPROVED for launch (R1)**: host ticks per guest which functions they are invited to; the guest sees only those template sections (animated/3D sections composed per guest; excluded details and assets never sent) |
| S-06 | Guest opt-out and suppression list | INFERRED-SKILL (also needed for messaging compliance) | MR-06, FR-GST-10, ADR-006 | Approve for R1 | **REJECTED for now (owner)**: add later if problems arise. Note: revisit before DPDP core obligations (~13 May 2027) or before any platform-sent messaging |
| S-07 | Name transliteration across scripts | INFERRED-SKILL | MR-07 | R2 | **APPROVED for launch (R1)**, host can correct |
| S-08 | Post-event memories and thank-you messages | INFERRED-SKILL | MR-09 | R2, with the gallery | **APPROVED, modified (owner)**: thank-you and memories only for guests who interacted (gift/shagun, photo upload, social features); sent automatically by the platform. Shown on the page; a WhatsApp/email message only if the guest ticked consent |
| S-09 | Asset, font and music licensing registry (blocks unlicensed templates) | INFERRED-SKILL | MR-10 | Approve as a publishing gate | **APPROVED + extended (owner)**: automatic licence check before publishing; copyright-free music library; host can change a template's music; guest mute button in a bottom corner |
| S-10 | Template QA matrix and per-template performance budget | INFERRED-SKILL | MR-17, ADR-003 | Approve as a publishing gate | **APPROVED + extended (owner)**: the system tests every template automatically and reports the defects; failed templates cannot publish |
| S-11 | R1 exit criteria (50-guest CSV import, 300 opens in 2 minutes, restore drill, real-device WhatsApp tests) and the R1-R4 release model | INFERRED-SKILL | Bible §25.2, `ACCEPTANCE_MATRIX_R1.md` X-1..X-7 | Approve, or replace with owner criteria | **APPROVED** |
| R-01 | Staged gifting: G1 direct guest → host UPI with a flat gifting-feature fee, then G2 % commission through licensed split settlement after provider and counsel approval | INFERRED-RESEARCH | ADR-007, BR-40..49, FR-GIFT-01..10 | Decide with counsel (OD-04). The approved requirement remains "configurable commission through compliant settlement". | **DECIDED (OD-04)**: direct UPI to host, no gift fee at launch |
| R-02 | Host-assisted sending as the default; platform WhatsApp only for opted-in guests | INFERRED-RESEARCH | ADR-006, OD-14 | Approve (platform policy) | **APPROVED + extended (owner)**: host-assisted sending as a fast tap queue for WhatsApp, Instagram DM and Messenger (personal links), plus email auto-send. Fully automatic sending from personal accounts is prohibited by those apps |
| R-03 | Content report and takedown workflow with legal timelines | INFERRED-RESEARCH | FR-SOC-06, `DATA_GOVERNANCE.md` | Approve before the gallery launches | **APPROVED** |
| R-04 | Strike-through prices only against the lowest price of the last 30 days | INFERRED-RESEARCH | ADR-008 §5, `PRICING_AND_PROMOTIONS.md` | Approve (consumer-protection rules from 1 Jan 2027) | **APPROVED + extended (owner)**: full pricing toolkit for admin (MRP/strike-through, % and flat discounts, coupons, promo codes, flash/festival sales with real countdowns, early-bird and scheduled price rises, bundles, first-purchase, referral and influencer codes, real limited-quantity, region/language pricing). Fake reference prices, resetting timers and fake stock are blocked by law and not built |
| R-05 | Children's-data guard (no profiling on children's events, private gallery defaults) | INFERRED-RESEARCH | MR-12, ADR-009 | Approve | **APPROVED (owner design)**: host and adult-guest analytics and ads profiling with consent; no profiling or ads based on a child's data; parental consent tick, responsibility recorded with the parent |
| R-06 | TRAI DLT registration for SMS; GST invoices; grievance officer; host KYC where money is received | INFERRED-RESEARCH | MR-11, MR-13, MR-14, MR-15 | Approve as compliance tasks | **APPROVED (owner, 2026-11-10)**: GST invoices generated automatically; grievance officer named on the site with an automatic complaint system; influencer PAN + bank/UPI verification just in time (L-12). TRAI DLT is not needed now (no SMS or phone OTP). Host KYC is not needed (gifts go direct to the host). |
| R-07 | Media downloads sold by the platform as principal, with the owner share paid as a royalty | INFERRED-RESEARCH | ADR-007, Bible §2 RS-03 | Decide with the CA (OD-07) | **SUPERSEDED** by OD-07: no media-owner share, so no royalties |
| A-01 | Co-hosts with scoped permissions and concurrent-edit protection | INFERRED-AGENT | FR-USER-03, FR-CUST-09, MR-18 | R2 | **APPROVED for launch (R1)**: co-hosts with scoped permissions and concurrent-edit protection |
| A-02 | RSVP reminders to non-responders | INFERRED-AGENT | FR-RSVP-05, MR-19 | R2 | **APPROVED for launch (R1)**: reminders prepared by the platform; sent by host tap queue or email auto-send; frequency set by admin/host |
| A-03 | "Create your own invitation" growth link on guest pages | INFERRED-AGENT | MR-20 | R2; must stay subtle | **APPROVED** by owner (2026-11-09) as admin-managed hooks (FR-EXP-08) |
| A-04 | Short-link domain for SMS and QR | INFERRED-AGENT | MR-21, OD-11 | Decide with the brand (OD-11) | **CLOSED**: `/i/{token}` alias on the guest subdomain covers QR and SMS |
| A-05 | Abuse report button on invitation pages | INFERRED-AGENT | MR-16 | Approve for R1 | **APPROVED, expanded (owner)**: report button; upload-time photo scan (nudity/violations rejected with a message); UPI name verification + shagun safeguards; no file/APK uploads and external-link restrictions with safety checks; bot protection; smart soft limits; automatic fraud risk scoring with a Risk tab and deep-investigation analytics. **Only the admin stops an event**; the system never stops one automatically |
| A-06 | Dedicated guest-invitation domain as a security boundary | INFERRED-AGENT | ADR-002 Amendment 1, OD-11 | Approve (security) | **APPROVED** as subdomain `invite.invitationhub.store` (ADR-002 A4) |
| A-07 | Policy for AI crawlers on marketing pages | INFERRED-AGENT | OD-21 | Allow on marketing pages; block on guest and app domains | **APPROVED**: marketing pages open to AI crawlers with full GEO so AI assistants can recommend InvitationHub; guest and app pages always blocked; admin on/off |
| A-08 | Human on-call from R1 launch | INFERRED-AGENT | OD-22 | Approve and name people | **APPROVED**: owner + one more person on the alert rota (names and numbers in admin settings) |
| A-09 | Numeric defaults: guest data kept 180 days after the event; 7-day template refund window; edits until event end + 30 days (superseded by OD-01c: free edits until the guest link lifetime ends); raw analytics kept 13 months | INFERRED-AGENT | BR catalogue, ADR-009, OD-01, OD-12, OD-15 | Owner sets each number | **APPROVED (owner)**: defaults 180 days guest data, 7-day refund if no link sent, 13 months raw analytics. All changeable and switchable from admin, within legal minimums |
| A-10 | Influencer commission never applies to gifts | INFERRED-AGENT (first seen in the out-of-scope Vivaah prototype, V-01) | OD-09, BRD §1 | Owner decides (OD-09) | **REJECTED** by owner (OD-09): influencer share applies to all revenue for referred hosts |

## 2. Withdrawn: came from the out-of-scope Katha app (ADR-017)

| ID | Item | Former location | Decision |
|---|---|---|---|
| K-01 | Brand name "Katha" | Bible title, PRD A-07 | WITHDRAWN. The brand is OD-11. |
| K-02 | Legacy guest-link compatibility (second token format, `?g=` redirects) | ADR-002 §10 and Amendment 2 | WITHDRAWN |
| K-03 | Migration of the Katha app, data and QA scripts | ADR-016, `MIGRATION_PLAN.md` | WITHDRAWN |
| K-04 | Migration of Katha users' passwords | ADR-014 §5 | WITHDRAWN |
| K-05 | Grandfathering Katha customers and their pricing promises | Bible §2, OD-02, BRD CF-09 | WITHDRAWN |
| K-06 | Katha plan mechanics (guest caps, watermark) as entitlements | BRD CF-05/06, OD-02 | WITHDRAWN. The owner may define entitlements fresh under OD-02. |
| K-07 | Day-of check-in desk and QR guest passes | FR-EVT-05, UJ-14, MR-08 | WITHDRAWN. Can be re-proposed. |
| K-08 | Guest sides, plus-ones, meal preference, party size | FR-GST-01, FR-RSVP-01, BR-81 | WITHDRAWN. Can be re-proposed. |
| K-09 | Katha visual language as the design baseline | `DESIGN_SYSTEM.md` | WITHDRAWN. Placeholder values remain until Phase 4. |
| K-10 | Katha's 8 designs as pilot templates | ADR-016, Bible WP-1 | WITHDRAWN |
| K-11 | Katha event types (nikah, housewarming, corporate) | `DATA_MODEL.md` | WITHDRAWN. The seed list now follows the prompt's categories. |
| K-12 | Razorpay as a given vendor | ADR-007, Bible §14 | WITHDRAWN as a given. Now a candidate under OD-23. |
| K-13 | Requirements framed as EXISTS/PARTIAL relative to Katha | FR, PRD, INTEGRATION_STATUS | WITHDRAWN. Source tags replace it. |
| K-14 | English + Hindi as the default launch languages | OD-10 | WITHDRAWN as a default. Owner chooses. |
| K-15 | Katha hotfix bundle treated as project work | B-02 | WITHDRAWN |
| K-16 | Archive of Katha's real-money gifts | `MIGRATION_PLAN.md` | WITHDRAWN |
| K-17 | Paste-a-list guest import regression | `ACCEPTANCE_MATRIX_R1.md` | WITHDRAWN |

## 3. Awaiting owner decision

Registered after the OD-24 review. Each item stays **PENDING** until the owner decides; build work may not depend on it.

| ID | Item | Source | Where it appears | Recommendation | Decision |
|---|---|---|---|---|---|
| S-12 | Group/family link: one link for a household instead of one link per guest | INFERRED-SKILL | FR-INV-11 (P2); registered by T-038 (c) after the C-9 audit | Owner decides whether to build it and in which release. If approved, the design must settle how RSVP, function ticks, shagun declarations and thank-you messages work for several people behind one link | **PENDING**: awaiting owner decision |
