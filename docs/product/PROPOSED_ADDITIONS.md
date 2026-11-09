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

## 1. Pending owner approval

| ID | Item | Source | Where it appears | Recommendation | Decision |
|---|---|---|---|---|---|
| S-01 | Link permanence: links pin a published version; revoked or expired links show a friendly page, never a raw 404 | INFERRED-SKILL | ADR-002 §4-5, BR-71..77, MR-05 | Approve: guests hold links that cannot be recalled | PENDING |
| S-02 | Video invitations | INFERRED-SKILL | MR-01, OD-13, FR-REN-08 | Defer to R4 | PENDING |
| S-03 | Per-guest link-preview (Open Graph) cards | INFERRED-SKILL | MR-02, FR-INV-05, ADR-002 §8 | Approve for R1: the preview card is the first thing a guest sees in WhatsApp | PENDING |
| S-04 | WhatsApp/Instagram in-app browser compatibility layer | INFERRED-SKILL | MR-03, FR-INV-12, ADR-015 | Approve for R1 | PENDING |
| S-05 | Multi-ceremony events with per-guest ceremony access | INFERRED-SKILL | MR-04, FR-EVT-03, FR-GST-09, FR-RSVP-03 | Approve for R2; keep the data model ready | PENDING |
| S-06 | Guest opt-out and suppression list | INFERRED-SKILL (also needed for messaging compliance) | MR-06, FR-GST-10, ADR-006 | Approve for R1 | PENDING |
| S-07 | Name transliteration across scripts | INFERRED-SKILL | MR-07 | R2 | PENDING |
| S-08 | Post-event memories and thank-you messages | INFERRED-SKILL | MR-09 | R2, with the gallery | PENDING |
| S-09 | Asset, font and music licensing registry (blocks unlicensed templates) | INFERRED-SKILL | MR-10 | Approve as a publishing gate | PENDING |
| S-10 | Template QA matrix and per-template performance budget | INFERRED-SKILL | MR-17, ADR-003 | Approve as a publishing gate | PENDING |
| S-11 | R1 exit criteria (50-guest CSV import, 300 opens in 2 minutes, restore drill, real-device WhatsApp tests) and the R1-R4 release model | INFERRED-SKILL | Bible §25.2, `ACCEPTANCE_MATRIX_R1.md` X-1..X-7 | Approve, or replace with owner criteria | PENDING |
| R-01 | Staged gifting: G1 direct guest → host UPI with a flat gifting-feature fee, then G2 % commission through licensed split settlement after provider and counsel approval | INFERRED-RESEARCH | ADR-007, BR-40..49, FR-GIFT-01..10 | Decide with counsel (OD-04). The approved requirement remains "configurable commission through compliant settlement". | PENDING |
| R-02 | Host-assisted sending as the default; platform WhatsApp only for opted-in guests | INFERRED-RESEARCH | ADR-006, OD-14 | Approve (platform policy) | PENDING |
| R-03 | Content report and takedown workflow with legal timelines | INFERRED-RESEARCH | FR-SOC-06, `DATA_GOVERNANCE.md` | Approve before the gallery launches | PENDING |
| R-04 | Strike-through prices only against the lowest price of the last 30 days | INFERRED-RESEARCH | ADR-008 §5, `PRICING_AND_PROMOTIONS.md` | Approve (consumer-protection rules from 1 Jan 2027) | PENDING |
| R-05 | Children's-data guard (no profiling on children's events, private gallery defaults) | INFERRED-RESEARCH | MR-12, ADR-009 | Approve | PENDING |
| R-06 | TRAI DLT registration for SMS; GST invoices; grievance officer; host KYC where money is received | INFERRED-RESEARCH | MR-11, MR-13, MR-14, MR-15 | Approve as compliance tasks | PENDING |
| R-07 | Media downloads sold by the platform as principal, with the owner share paid as a royalty | INFERRED-RESEARCH | ADR-007, Bible §2 RS-03 | Decide with the CA (OD-07) | PENDING |
| A-01 | Co-hosts with scoped permissions and concurrent-edit protection | INFERRED-AGENT | FR-USER-03, FR-CUST-09, MR-18 | R2 | PENDING |
| A-02 | RSVP reminders to non-responders | INFERRED-AGENT | FR-RSVP-05, MR-19 | R2 | PENDING |
| A-03 | "Create your own invitation" growth link on guest pages | INFERRED-AGENT | MR-20 | R2; must stay subtle | PENDING |
| A-04 | Short-link domain for SMS and QR | INFERRED-AGENT | MR-21, OD-11 | Decide with the brand (OD-11) | PENDING |
| A-05 | Abuse report button on invitation pages | INFERRED-AGENT | MR-16 | Approve for R1 | PENDING |
| A-06 | Dedicated guest-invitation domain as a security boundary | INFERRED-AGENT | ADR-002 Amendment 1, OD-11 | Approve (security) | PENDING |
| A-07 | Policy for AI crawlers on marketing pages | INFERRED-AGENT | OD-21 | Allow on marketing pages; block on guest and app domains | PENDING |
| A-08 | Human on-call from R1 launch | INFERRED-AGENT | OD-22 | Approve and name people | PENDING |
| A-09 | Numeric defaults: guest data kept 180 days after the event; 7-day template refund window; edits until event end + 30 days; raw analytics kept 13 months | INFERRED-AGENT | BR catalogue, ADR-009, OD-01, OD-12, OD-15 | Owner sets each number | PENDING |
| A-10 | Influencer commission never applies to gifts | INFERRED-AGENT (first seen in the out-of-scope Vivaah prototype, V-01) | OD-09, BRD §1 | Owner decides (OD-09) | PENDING |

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
