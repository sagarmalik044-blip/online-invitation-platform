# Blockers and Owner Decisions

Owner: Agent 00. Last updated: 2026-11-08.

Items here stop a phase gate. Each has its impact, a recommended default, and what it blocks. Defaults are reversible engineering proposals; the business owner decides.

## A. Blockers needing owner approval now

| ID | Blocker | Why it matters | Recommendation | Blocks |
|---|---|---|---|---|
| B-01 | **Resolved 2026-11-09.** Git repository initialised on `main` with a root `.gitignore`. `.env`, `*.db`, builds and `node_modules` are ignored. The three unrelated game folders are excluded through `.gitignore` instead of being moved. No commit yet. | n/a | Remaining: first commit when the owner asks; optionally move the game folders out. | n/a |
| B-02 | **Live defects in the existing Katha code** (frozen during discovery) | These are real bugs in working code: | One hotfix bundle on the current code before migration, then re-run typecheck and tests: | Any real-user use of the current app |
| | | • F-1: the studio opens and autosaves into the wrong event (`params.id` vs `[eventId]`). | • fix F-1 (one line) | |
| | | • S-2: an unset `DEMO_MODE` grants free plan upgrades. | • fail-closed demo mode in production (S-2) | |
| | | • S-3: stored XSS via `javascript:` map and media URLs. | • `https:`-only URL validation (S-3) | |
| | | • C-8: CSV formula injection. | • neutralise CSV formulas (C-8) | |
| | | • S-1: gift money is pooled in the platform account. | • add `.gitignore` (S-20) | |
| | | | • turn off real-money gifts (S-1) | |
| B-03 | **Gift settlement is legally constrained** (ADR-007). The RBI PA Directions (Sep 2025) and Razorpay Route's eligibility rules likely exclude splitting shagun to hosts. | The prompt's "platform commission on gifts" cannot launch as a % split without a licensed settlement path. | Accept staged gifting: G1 direct UPI to the host plus a flat gifting-feature fee; G2 % commission only after written provider approval and counsel sign-off. | Gift module design freeze (R2) |
| B-04 | **Legal and tax review not yet engaged** | Needed for: | Engage a fintech/privacy lawyer and a CA before R1 public launch. Agents prepare questions in `docs/security/LEGAL_REVIEW_QUESTIONS.md`. | R1 launch |
| | | • DPDP role analysis, notice wording, children's consent | | |
| | | • gift settlement model | | |
| | | • principal vs marketplace model for media | | |
| | | • GST SAC and TDS sections | | |
| | | • IT Rules applicability to private galleries | | |
| | | • Consumer Protection Amendment 2026 pricing display | | |

## B. Owner decisions (OD)

OD-01 to OD-16 come from Agent 01. Their impact and rationale are in `docs/product/DISCOVERY_FINDINGS.md`. OD-17 to OD-20 were added by Agent 00.

| ID | Decision | Recommended default | Blocks |
|---|---|---|---|
| OD-01 | What one template purchase covers | One event, unlimited guests, edits until event end + 30 days | Entitlement model (R1) |
| OD-02 | Template purchase vs existing per-event plans | Template purchase is primary. Guest caps and watermark become entitlements. Existing paid events are grandfathered. | Pricing, orders, marketing copy (R1) |
| OD-03 | Gallery and paid downloads timing | Gallery R2, downloads R3 | Roadmap |
| OD-04 | Gift model (see B-03) | Staged G1 → G2 | Gift module (R2) |
| OD-05 | Who bears gateway fees on gifts | Moot for G1; decide with G2 | G2 |
| OD-06 | Gift refund policy | G1: none (peer-to-peer). G2: finance-only on documented request. | G2 |
| OD-07 | Who is the "media owner" for revenue share | The uploader; only verified accounts are paid; royalty model | Media sales (R3) |
| OD-08 | Media download pricing | Tiered flat price per event by item count | Media sales (R3) |
| OD-09 | Streams that pay influencer commission | Template sales and future subscriptions, never gifts | Commissions (R3) |
| OD-10 | Markets, currency, languages | India, INR, English + Hindi UI; multi-currency-ready data model | i18n, tax (R1) |
| OD-11 | Brand name and domains: main site, **dedicated guest-invitation domain** (security boundary, ADR-002 Amendment 1), optional short-link domain | Decide **before the first real guest link is sent** | ADR-002 freeze (R1) |
| OD-12 | Guest data retention and consent wording | 180 days after the event; lawyer review | ADR-009 (R1) |
| OD-13 | Video invitations | Not in R1-R3; evaluate for R4 | Roadmap |
| OD-14 | Platform WhatsApp Business API sending | R1 assisted only; R2 platform WABA only for opted-in guests, metered | ADR-006 (R2) |
| OD-15 | Template refund policy | 7 days if no guest links were shared; published events stay live | Payments (R1) |
| OD-16 | Support tooling | Integrate an external helpdesk; build only the unified customer view | Support (R2) |
| OD-17 | Have any real guest links been sent with the current Katha `?g=` scheme? | Assume no; keep the legacy redirect anyway | ADR-002 freeze |
| OD-18 | B2B / white-label (planners, agencies) scope and timing | R4; schema is tenant-ready now | ADR-005 |
| OD-19 | Is a third-party product-analytics tool acceptable? | First-party pipeline only in R1 | ADR-012 |
| OD-20 | Hosting provider, accounts and monthly budget; self-hosted vs managed identity | Option A lean managed in Mumbai, after Agent 12 verifies Mumbai region, PITR (RPO ≤ 1 min) and HA Redis for each candidate; Better Auth self-hosted | ADR-013, ADR-014 (Phase 5) |
| OD-21 | Allow AI crawlers (GPTBot, ClaudeBot and others) on marketing pages | Allow on marketing pages; disallow on guest and app domains | SEO/GEO robots policy (R1) |
| OD-22 | Human on-call for production from R1 launch | Name at least two people and a rota before launch | R1 launch |

## C. Known limitations accepted by the proposed design

| ID | Limitation | Reason |
|---|---|---|
| L-01 | G1 gifts cannot be verified by the platform (they are declared) | The platform does not touch the money, by design |
| L-02 | Bulk invitation sending is host-assisted, not fully automated | WhatsApp opt-in policy; personal-account automation is prohibited |
| L-03 | No screenshot or screen-recording prevention | Impossible in browsers. Protected viewing uses no downloads, watermarks, signed URLs and logging. |
| L-04 | Capacity numbers are targets until load-tested | No capacity claim without a report (Bible section 17) |
