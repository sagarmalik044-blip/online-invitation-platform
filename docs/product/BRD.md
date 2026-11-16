# Business Requirements Document (BRD)

| Field | Value |
|---|---|
| Owner | Agent 01 — Product Discovery & Business Analyst |
| Status | DRAFT v0.2 (T-029: aligned with owner decisions, 2026-11-10). T-037 (2026-11-13): photo-gallery decisions L-24, L-25 and L-28 propagated (RS-03, R-10) |
| Rule | **Every number in this document is "configurable, owner to confirm".** No number here may be hard-coded; all live in versioned admin configuration (prompt 15.3, owner rule R-1). ⚖ = needs counsel or CA sign-off. |

---

## 1. Business model summary

**Decided (OD-02, OD-02b, OD-04, OD-07, 2026-11-09):** InvitationHub earns from **exactly two revenue streams at launch**, both computed server-side and recorded in an append-only ledger. There are **no subscriptions** and **no gift revenue** at launch.

| ID | Stream | Who pays | When | Status |
|---|---|---|---|---|
| RS-01 | Template purchases | Host | Checkout before using a premium template | **Launch** (PROMPT, OD-02) |
| RS-02 | Gift / shagun revenue | — | — | **None at launch** (OD-04). Shagun goes directly from guest to host UPI; the platform holds nothing and charges no fee or commission. Any gift earning method is deferred until after scale, with counsel ⚖ (BR-142) |
| RS-03 | Paid **photo** downloads | Host | Purchase of download access for an event's photos | **Launch stream** (OD-02b, OD-07); in R1 (C-1, which closed OD-03) |
| RS-04 | Subscriptions / entitlements / add-ons | — | — | **Not at launch** (OD-02). The entitlement engine keeps them possible later |

**Influencer commission** (OD-09) is a cost against RS-01 and RS-03, **only for hosts referred** through an influencer link, referral, coupon or promo code. Rates differ per influencer, template and campaign and are versioned. Otherwise 100% stays with the platform. Shares are recorded in the ledger at capture and paid by payout, never split at payment time (RBI PA Directions).

## 2. Revenue streams in detail

### RS-01 Template purchases (CONFIRMED prompt 4.2, 5.2, 5.3; OWNER L-8)
- Each template has a base price and optional sale price, both versioned with validity windows.
- **Pricing toolkit** (admin-managed): MRP and strike-through, % and flat discounts, coupons, promo codes, flash and festival sales with real countdowns, early-bird and scheduled price rises, bundles, first-purchase offers, referral and influencer codes, real limited-quantity offers, region/language pricing (BR-100).
- **Legal guardrails, built into the system:** the strike-through must be the lowest real price of the last 30 days (BR-101); timers never reset (BR-102); no fake stock (BR-103) — CCPA dark-pattern guidelines ⚖.
- Limits: validity window, global usage limit, per-user redemption limit, minimum order amount.
- Free templates allowed (price 0); a free template still creates a zero-value order for entitlement and analytics (PROPOSED).
- Licence scope of a purchase (OD-01, **decided 2026-11-11**): one purchase unlocks the template for one event, including all its functions (OD-01a); unlimited guests at launch, with guest limits per template and pricing to change later from admin (OD-01b); free edits until the guest link lifetime ends, 24 h after the event day (OD-01c, BR-72).
- Refund: 7 days if no guest link was sent (default, admin-changeable within legal minimums; BR-08, BR-133).
- Tax: GST on digital goods; invoices generated automatically for every paid order; rate, invoicing and HSN/SAC handling require CA review ⚖.

### RS-02 Gift / shagun (no revenue at launch; OD-04, ADR-007 Amendment 3)
- The guest pays the host **directly to the host's UPI ID** by QR scan or copied UPI ID (UPI intent where the browser allows). The platform never receives, holds or routes gift money and charges **no fee or commission**.
- The host's UPI payee name is verified and shown to guests ("Goes to: <name>, verified"). UPI changes need step-up re-authentication and a 24 h cooling period; new events get a gifting cool-down (BR-49).
- The dashboard keeps a **shagun ledger** (guest-declared, host-confirmed) as a record only — not a balance and not part of the financial ledger (BR-140).
- Shagun is an engagement and trust feature that feeds thank-you messages (BR-134) and the post-gift call-to-action (growth hooks), not a revenue line.
- **Deferred ⚖:** G2 licensed split settlement with % commission, or a separate guest platform fee (ADR-007 A2). Needs written provider approval, counsel sign-off (drip pricing, GST) and a new owner decision.

### RS-03 Paid photo downloads (CONFIRMED prompt 4.7; OWNER OD-07, OD-08, OD-13, L-24, L-25)
- The gallery is **photos only** at launch; video is a later option.
- Protected photos are view-only for guests. The host sees the event's guest photos locked, with a price tag and a download (purchase) control; buying the download unlocks them (L-25) and gives a zip export. Photos are compressed lightly at upload and only the compressed photo is stored, so the download is that photo, not a camera original; the exact size and quality are admin settings (L-24).
- **Revenue goes to the platform.** There is no host, uploader or media-owner share, and therefore no royalties, no media-owner payables and no royalty TDS (BR-50..53 superseded/withdrawn; BR-56).
- An influencer commission applies only when the buying host was referred (BR-111).
- Pricing model (OD-08, decided 2026-11-12): one flat price per event, admin-set (OD-08a); photos uploaded after the purchase included (uploads close with the link, BR-72); the purchased download is not tied to the link lifetime; no price adjustment for removed photos.

### RS-04 Subscriptions / entitlements (not at launch)
- Not sold at launch (OD-02). Keep the entitlement engine generic (feature flags + entitlement checks) so plans such as "Planner Pro" (multiple events, white-label) can be sold later without rework.

### Growth mechanics (no direct revenue)
- **Guest-to-customer hooks** (GH-1): preview-card brand line, call-to-action after RSVP or shagun, footer and gallery branding with real social proof, guest offer + host reward. All admin-managed (edit, translate, A/B test, toggle, add new).
- **Host reward** is closed-loop platform credit, usable only for InvitationHub purchases and never withdrawable (BR-109 ⚖ PPI exemption).
- **Post-event promo page** (L-1): after the link lifetime, every guest link becomes an admin-managed promotional page with a short purchase funnel (BR-131).
- **Influencer programme** (L-12..L-14): anyone can join instantly; affiliate suite and collaboration campaigns; verification only at the first payout.

## 3. Cost drivers (owner to supply real rates; all PROPOSED placeholders)

| ID | Cost | Driver | Control |
|---|---|---|---|
| CD-01 | Payment gateway fees | % of every order (template purchases, photo downloads); none on shagun (no gateway) | Gateway routing per method (BR-152); PayU only with a signed 0% quote; reconciliation |
| CD-02 | WhatsApp, Instagram, Messenger sending | None: the host sends from their own apps through the tap queue | Platform WhatsApp API is a later option (L-7) |
| CD-03 | SMS | None at launch (no SMS sending, phone OTP off) | DLT registration only if phone OTP or SMS is ever switched on ⚖ |
| CD-04 | Email | Per email above free tier: transactional mail, invitation auto-send, reminders, consented thank-you | Per-host caps; bounce handling |
| CD-05 | Photo storage (R2) | GB-month per event gallery; retention period | Retention policy BR-61; compression; client-side resize |
| CD-06 | Photo egress / CDN | GB served | Signed URLs, preview resolution, CDN caching (R2 egress-free) |
| CD-07 | Video transcoding | None at launch (photos only, OD-13) | Later option behind a flag |
| CD-08 | AI processing | Tokens per import/chat; vision calls per image/PDF page; transliteration; upload-time photo classification | Per-event AI quota; cache; cheaper model for simple tasks |
| CD-09 | Malware scanning / moderation | Per photo scanned; CSAM hash matching; human review of uncertain results | Async queue; in-house rules-based risk scoring (no per-check vendor cost) |
| CD-10 | Infrastructure | Near-free stage: Oracle Cloud Always Free + Cloudflare Pro ≈ ₹3k/month total; later second VM, load balancer, M1-HA | Upgrade triggers (NFR-AV-07); budgets, alerts |
| CD-11 | Influencer commissions | % of attributed sales (referred hosts only) | Versioned rates; refund-window holds; fraud checks. **Payout transfer fee (₹3-5) is deducted from the influencer's payout** (BR-117), so it is not a platform cost |
| CD-12 | Support and on-call | Tickets per event; owner + one more person on call | Self-serve help, good error states, automatic complaint system |
| CD-13 | Verification checks | PAN and bank/UPI name checks at the first payout only | Just-in-time verification (BR-114) |

Unit economics to be measured per event (P2 exit criterion): revenue (RS-01 + RS-03) − (CD-01..CD-13 attributable).

## 4. Conflicts with pre-existing code

None. The pre-existing app in the workspace is out of scope (ADR-017), so its business model places no constraint on this project. The former CF-01..CF-10 analysis is withdrawn.

## 5. Business constraints (CONFIRMED unless marked)

- BC-01 All financial calculations server-side; frontend displays only server quotes.
- BC-02 Never trust frontend payment status; only verified webhooks/server verification change payment state.
- BC-03 Financial ledger is immutable (append-only; corrections are reversing entries).
- BC-04 Commission rules are versioned; historical transactions keep the original agreement.
- BC-05 No informal wallet or unlicensed money transfer; no gift money through the platform (OD-04).
- BC-06 Payout verification (PAN, bank/UPI, TDS) and provider compliance must be in place before the first real payout (finance + legal sign-off) ⚖.
- BC-07 Admin configuration changes never mutate existing events or financial records (link lifetime is the deliberate exception: it is read live, L-1).
- BC-08 AI cannot initiate or modify financial transactions.
- BC-09 No business model or financial rule changes without owner approval (prompt 16; owner rule R-4).
- BC-10 Legal claims (DPDP, RBI, GST, IT Rules, consumer protection) are documented as "requires qualified review" until reviewed.
- BC-11 Nothing hard-coded: every text, offer, hook, price, commission, toggle, language, feature and provider is admin-managed (R-1).
- BC-12 Gateways switchable in one click without downtime (R-2); hosting replaceable without affecting functions (R-3).
- BC-13 Only an admin stops an event; genuine hosts are never blocked (L-17, L-18).

## 6. Reporting needs by stakeholder

| Stakeholder | Reports |
|---|---|
| Finance | Daily settlement reconciliation per gateway (gateway vs ledger), GST summary and invoice register, commission payable, payout register with fees deducted and TDS, refunds/chargebacks |
| Marketing | Pricing-toolkit and campaign performance, influencer performance, collaboration campaigns, funnel (incl. promo page → purchase), traffic sources, SEO/GEO |
| Product | Funnels (purchase, publish, send→open→RSVP), template performance and QA defects, AI import and transliteration accuracy |
| Trust & safety | Risk cases by status and age, reports and takedowns against IT Rules timers, stops and reversals |
| Host | Event-level: sends, opens, RSVPs per function, shagun ledger (declared vs confirmed), blessings, photos |
| Influencer | Clicks, unique visitors, registrations, conversions, revenue, commissions by state, payouts with fees deducted |

## 7. Business risks

| ID | Risk | Mitigation |
|---|---|---|
| R-01 | Regulatory exposure on gift collection | No gift money through the platform (OD-04); any gift earning method deferred with counsel ⚖ |
| R-11 | Shagun fraud (hijacked host account changes the UPI ID; fake events collect money) | Verified payee name, UPI-change cooling period, gifting cool-down, report button, risk scoring, admin-only stop (BR-49, BR-121, BR-122) |
| R-02 | WhatsApp/Instagram account bans from spam-like sending | Host sends from their own accounts through the tap queue; no automation inside personal accounts; soft limits |
| R-03 | Template piracy (clean assets leaked before purchase) | Watermarked previews; server-side gated asset URLs |
| R-04 | Coupon/referral/commission fraud | Velocity limits, self-referral and duplicate PAN/bank checks, refund-window holds, proof-bundle payouts |
| R-05 | Guest data breach | Minimization, encryption, access control, retention deletion |
| R-06 | Photo storage costs grow unbounded | Retention + per-event quotas + compression; photos only |
| R-07 | Withdrawn: media-owner payouts no longer exist (OD-07) | — |
| R-08 | Scope explosion delays launch (many items moved into R1 on 2026-11-09/10) | Phase gates; release plan re-check by Agent 00 |
| R-10 | Inappropriate/illegal UGC in galleries | Upload-time scan, report button on every photo with hide-on-report and a staff queue on the on-call rota (L-28, C-6), takedown within IT Rules timelines ⚖, grievance officer |
| R-12 | Single-VM outage in the near-free stage stops RSVP, payments and dashboard for 1-2 h | Accepted by the owner until M1-HA; cached guest pages stay up; 60 s backups; IaC rebuild; upgrade triggers (NFR-AV-07) |
| R-13 | Dark-pattern enforcement on pricing (CCPA) | Guardrails enforced in code (BR-108) ⚖ |
| R-14 | Fraud case missed while no admin is available (system never stops events itself) | Paging to on-call; accepted by the owner (ADR-019) |
| R-15 | Messaging compliance without an opt-out list (email auto-send, reminders, thank-you) | Consent per message type for platform-initiated messages; revisit L-11 before ~13 May 2027 ⚖ |
