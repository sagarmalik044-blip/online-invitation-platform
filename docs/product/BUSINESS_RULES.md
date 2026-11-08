# Business Rules Catalogue

| Field | Value |
|---|---|
| Owner | Agent 01 — Product Discovery & Business Analyst |
| Status | DRAFT v0.1 |
| Status values | **CONFIRMED** (stated in master prompt) · **PROPOSED** (reasonable default, reversible) · **OWNER DECISION** (must be approved before build) |
| Rule | All numeric values are configurable, versioned admin settings. A rule change creates a new version with an effective date; past transactions keep the version they were computed with. |

ID ranges: 01-09 pricing · 10-19 coupons · 20-29 attribution · 30-39 commission & payout · 40-49 gifts · 50-59 media downloads · 60-69 data retention & import · 70-79 guest links · 80-89 RSVP · 90-99 moderation & display.

---

## Pricing (01-09)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-01 | All money is stored and computed as integer minor units (paise) with an ISO currency code. No floating point anywhere in money paths. | Avoid rounding drift | PROPOSED (industry standard) |
| BR-02 | Prices, discounts, taxes, commissions and splits are computed only on the server. Clients render server quotes. | Prompt 5.3, 15.4 | CONFIRMED |
| BR-03 | Discount order: (1) sale price replaces base price if within validity, (2) one automatic campaign offer (best for customer), (3) **one** code (coupon/promo/referral/influencer) — codes do not stack with each other, (4) tax on the discounted amount. Campaign + code stacking allowed only if the campaign is flagged `stackable`. | Predictable, prevents abuse | PROPOSED |
| BR-04 | Rounding: percentage discounts computed per line, rounded half-up to the paisa; total never below 0; price floor configurable per template (default 0). | Deterministic | PROPOSED |
| BR-05 | A quote is valid for 30 minutes (configurable); payment against an expired quote requires a re-quote. | Prices may change | PROPOSED |
| BR-06 | Displayed "original price" must be a price at which the template was actually offered for a meaningful period, or the list price; no fictitious MRP. | Consumer protection / dark-pattern rules | PROPOSED (legal review) |
| BR-07 | Duplicate payment for the same order is auto-refunded or flagged to finance within 24 h; the customer receives one entitlement only. | Idempotency | PROPOSED |
| BR-08 | Refund of a template purchase revokes the entitlement for new events; already-published events stay live with a watermark or stay unchanged — **owner decision**. | Guests already hold links | OWNER DECISION (recommend: event stays live, no new events) |
| BR-09 | A buyer keeps access to the template version they purchased even if the template is later unpublished or archived. Upgrades to new versions are free/opt-in (owner may change). | Trust; link permanence | PROPOSED |

## Coupons and promotions (10-19)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-10 | A coupon has: type (% or fixed), value, max discount cap, validity window, global usage limit, per-user limit, minimum order amount, applicable templates/categories, first-purchase-only flag. | Prompt 5.3 | CONFIRMED (fields) |
| BR-11 | Redemption is reserved atomically at order creation and finalised on payment capture; reservations expire with the quote. | Prevent over-redemption | PROPOSED |
| BR-12 | Per-user limit counts finalised redemptions by account and by verified phone (to limit multi-account abuse). | Abuse prevention | PROPOSED |
| BR-13 | Codes are case-insensitive, 4-20 chars, A-Z0-9 and hyphen. | Usability | PROPOSED |
| BR-14 | Disabling a coupon takes effect immediately; in-flight checkouts are revalidated at payment-order creation. | Leaked codes | PROPOSED |
| BR-15 | Discounts above a configurable threshold (default 50% or ₹ X) require a second admin approval to activate. | Maker-checker | PROPOSED |
| BR-16 | Refunded orders restore the coupon usage count only if the coupon is still valid (owner may choose never). | Fairness | PROPOSED |

## Attribution (20-29)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-20 | Attribution window: 30 days from last qualifying click (configurable per agreement). | Common affiliate practice | PROPOSED |
| BR-21 | Model: **last valid influencer touch** (click or code) wins. Attribution stored server-side against session and, after signup, against the account. Requires analytics/marketing consent for cookie-based click attribution; code-based attribution works without cookies. | Transparent, explainable | PROPOSED |
| BR-22 | An influencer code entered at checkout overrides click attribution to another influencer. | Explicit customer intent | PROPOSED |
| BR-23 | Attribution is evaluated at order creation and frozen on the order. | Auditability | PROPOSED |
| BR-24 | No commission when buyer = influencer, buyer shares payment instrument/phone with influencer, or influencer is suspended. | Self-referral fraud | PROPOSED |
| BR-25 | Commission rate precedence: campaign-specific > template-specific > influencer default > platform default. | Prompt 6.3 | PROPOSED (fields CONFIRMED) |
| BR-26 | Influencer-specific discount and commission are configured together on the agreement; the commission base is the net amount paid excluding tax. | Clear base | PROPOSED |

## Commission and payout (30-39)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-30 | Commission is PENDING until the refund window (default 7 days after purchase, matching the refund policy) passes, then APPROVED. | Avoid paying on refunded sales | PROPOSED |
| BR-31 | Each commission row stores the agreement version id, rate, base amount and computed amount; it is never recomputed with newer rules. | Prompt 6.3 | CONFIRMED |
| BR-32 | Refund/chargeback before payout → commission REVERSED. After payout → negative ledger adjustment against future earnings; no automatic debit from the influencer's bank. | Prompt 6.3 | CONFIRMED (adjust) / PROPOSED (mechanics) |
| BR-33 | Commissions flagged by fraud signals are HELD until manual review. | Abuse | PROPOSED |
| BR-34 | Minimum payout: ₹ 500 (configurable); payout requests below minimum are rejected. | Fee efficiency | PROPOSED |
| BR-35 | One open payout request per payee; the requested amount is reserved in the ledger until paid, rejected or failed. | Prompt 6.5 duplicate prevention | CONFIRMED (intent) |
| BR-36 | Payouts require completed KYC and tax details; tax deduction at source per CA-approved rules is recorded on the statement. | Compliance | OWNER DECISION (CA review) |
| BR-37 | Payouts above a threshold require two approvers (finance + admin). | Maker-checker | PROPOSED |

## Gifts and shagun (40-49)

Gifting is **staged** (ADR-007, ARCHITECTURE_REVIEW #4, #20, #27):

| Stage | Release | Money path | Platform revenue | Status |
|---|---|---|---|---|
| **G0** | now | Real-money gifting **off** in the current Katha app (hotfix B-02). Blessings without money keep working. | none | CONFIRMED |
| **G1** | R2 | Guest pays the host **directly** by UPI intent/QR to the host's own VPA. The platform never receives, holds or routes gift money. | Flat **gifting-feature fee** bought by the host as an entitlement | CONFIRMED (model) |
| **G2** | gated | Licensed split settlement with a % platform commission | Configurable bps commission | BLOCKED on OD-04 (written provider approval **and** counsel sign-off) |

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-40 | Gift money never touches a platform account or balance. G0: gifting off. G1: the guest's UPI app pays the host's own VPA bank-to-bank; the platform only records a **declared** gift (amount, blessing, display choice) flagged unverified. States: DECLARED → HOST_CONFIRMED (host marks "received") or DISPUTED_BY_HOST (host marks "not received"). G2 replaces the money path with licensed split settlement only after OD-04 approvals. No stage uses a platform wallet or stored balance. | Prompt 4.6; RBI PA/PPI limits (ADR-007) | CONFIRMED |
| BR-41 | Gift revenue: at G1, a **flat gifting-feature fee** bought by the host as an entitlement through the normal purchase flow (price configurable, owner to confirm, OD-05); no % of any gift. Rules live in the versioned `gift_fee_rules` table (separate from media `revenue_share_rules`), holding the G1 flat fee and a G2 bps rate. The bps rate applies **only when the stage is G2**. Each G2 gift would store its rule version and computed amounts. Katha's env `PLATFORM_GIFT_CUT_PCT` is retired. | Prompt 4.6 (configurable); ADR-008 | CONFIRMED (model) / OWNER DECISION (fee price; G2 rate) |
| BR-42 | Gateway fees: G1 has **no gateway fee on gifts** (direct UPI); the gifting-feature fee is an ordinary platform sale. At G2 the fee bearer is an owner decision (OD-05) among (a) guest pays on top, (b) deducted from the host's share, (c) absorbed within the commission. | Affects displayed amounts | G1 CONFIRMED / G2 OWNER DECISION (recommend b, disclosed) |
| BR-43 | Amount presets (e.g., ₹ 501, 1,100, 2,100, 5,100) and custom amount between min ₹ 101 and max ₹ 1,00,000, all configurable. At G1 the server pre-fills the amount in the UPI intent; the guest can still change it in their UPI app, so the recorded amount is a declaration, not a verified figure. | Cultural norm (odd amounts), risk limits | PROPOSED |
| BR-44 | Guest may give anonymously: the name is hidden from the host's dashboard view and from public display. At G1 the guest is told before paying that **their UPI app may still show their name/VPA to the host**, because the platform cannot control that. | Prompt 4.6; honest disclosure | CONFIRMED (option) / PROPOSED (disclosure) |
| BR-45 | Public display defaults: amounts **never** public; sender names and messages hidden until the host enables display; the host can hide individual items. Declared (unverified) amounts are never shown as received or verified anywhere. Host reports keep "declared" and "host-confirmed" totals separate. | Prompt 4.6 privacy; no false claims | PROPOSED |
| BR-46 | Gift refunds: at G1 the platform **cannot refund gifts**, because it never held the money. Guest–host disputes go to the parties and the guest's bank or UPI app; the platform offers report-and-suspend (BR-49). Refunds of the gifting-feature fee follow the entitlement refund policy (OD-15). At G2, finance-only reversals on documented request, where the provider allows, with proportional commission reversal (OD-06). | No money held at G1 | G1 CONFIRMED / G2 OWNER DECISION |
| BR-47 | Gifting is available only when **all** hold: the event is PUBLISHED; the host has an active gifting-feature entitlement; a VPA is registered and validated and not in a cooling period (BR-49); the account has passed the new-account cool-down (BR-49); gifting is not suspended; and the date is within the gifting window (closes N days after the event, default 30). | Limits exposure | PROPOSED |
| BR-48 | For events of minors, the payee VPA must belong to the adult host (host attests). | Children | PROPOSED |
| BR-49 | G1 safeguards; R2 does not ship without all of them. (a) A VPA change needs step-up re-authentication, then a **24-hour cooling period** with notifications on every host channel. The previous VPA stays effective until the period ends, and the host can cancel the change. (b) **New-account cool-down**: gifting cannot be enabled until the account is N hours old (default 72, configurable) with a verified phone. (c) **Report-and-suspend**: every guest page has "Report this event"; admin action, or a report count at or above the threshold, suspends gifting at once pending review. (d) **In-app-browser fallback**: if the UPI intent cannot open, show a QR code plus a copyable VPA (then an "open in browser" hint). G1 is not committed until the NFR-CP-02 real-device test passes in the WhatsApp and Instagram WebViews. | Hijacked host account or fake events redirecting gifts (review #20, #27) | CONFIRMED (safeguards) / PROPOSED (N values) |

## Media downloads (50-59)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-50 | Revenue split for media download sales is a versioned rule; example from prompt: 60% to configured host/media-owner share, remainder per platform rules. | Prompt 4.7 | CONFIRMED (configurable) |
| BR-51 | "Media owner" = the uploader of each item (PROPOSED). Split is computed per item proportionally to items included in the purchase. | Defines who earns | OWNER DECISION |
| BR-52 | Items whose owner is the buyer generate no owner share (no self-payment). | Avoid circular payments | PROPOSED |
| BR-53 | Owner earnings follow the payout rules (BR-34..BR-37), including KYC; unclaimed earnings after N months follow an owner-approved policy. | Compliance | OWNER DECISION |
| BR-54 | Guests have no download for protected media; host-purchased downloads are full resolution; previews are reduced resolution and may be watermarked. | Prompt 4.7 | CONFIRMED |
| BR-55 | Product copy may say "downloads are restricted"; it must not claim screenshots or screen recording are prevented. | Prompt 4.7 | CONFIRMED |

## Data retention and import (60-69)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-60 | Guest PII (name, phone, email) is deleted or anonymised 180 days after the event end date unless the host extends (max 2 years) or exports; aggregates kept. | Guests are third parties | PROPOSED (legal review) |
| BR-61 | Event media retained 12 months after the event; host warned 30 days before deletion; paid extension possible (owner decision). | Storage cost CD-05 | PROPOSED / OWNER DECISION (extension pricing) |
| BR-62 | Raw analytics events retained 13 months; aggregated metrics indefinitely; IPs never stored raw in analytics. | Privacy | PROPOSED |
| BR-63 | Uploader can delete their own media at any time; deletion propagates to galleries and future exports, not to exports already downloaded. | Fairness | PROPOSED |
| BR-64 | AI import staging data and uploaded source files are deleted 7 days after approval/abandonment. | Minimization | PROPOSED |
| BR-65 | Financial records retained for the statutory period (to be confirmed by CA, typically 8 years in India) with pseudonymised identity after account deletion. | Tax law | OWNER DECISION (CA) |
| BR-66 | An approved import batch can be undone within 24 h if no links from it have been shared. | Mistakes | PROPOSED |
| BR-67 | The host must attest that they have the right to upload guest contacts and that guests expect to be contacted for this event. | Consent | PROPOSED (legal wording review) |

## Guest links (70-79)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-70 | Each guest link is a capability token: CSPRNG, ≥ 128 bits, not derived from guest data, stored hashed for lookup. Canonical URL is on the dedicated guest domain, `https://invite.<domain>/i/{token}` (final name OD-11; ADR-002). The legacy Katha form `/i/{slug}?g=` is redirect-only (OD-17). The check-in pass is a **separate credential**, so revoking or leaking one does not affect the other. | Prompt 4.4; XSS boundary (review #1, #3) | CONFIRMED (non-guessable, guest domain, separate pass) / PROPOSED (bits) |
| BR-71 | Known tokens never 404: REVOKED → "link no longer active"; EXPIRED / event ended → "this event has ended" (+ memories link if gallery enabled); event SUSPENDED → neutral unavailable page. | Link permanence | PROPOSED |
| BR-72 | Default expiry: links stay ACTIVE until 90 days after the last ceremony, then EXPIRED (host-configurable). | Limits exposure | PROPOSED |
| BR-73 | Forwarding allowed by default; RSVP stays tied to the original guest; host alerted when opens per link exceed a threshold (default 10 distinct sessions/day); no fingerprinting. | Real-world forwarding | PROPOSED |
| BR-74 | A link shows the latest **published** version of the invitation; drafts are never visible to guests. Republishing after links were shared requires host confirmation. | Avoid silent changes | PROPOSED |
| BR-75 | Optional event passcode; 5 failed attempts per link per 15 min → temporary lockout. | Brute force | PROPOSED |
| BR-76 | If the host account is suspended or deleted, its invitations show a neutral unavailable page; RSVP/gift submission disabled. | Abuse / deletion | PROPOSED |
| BR-77 | Regenerating a link revokes the previous token immediately. | Leaked link | CONFIRMED (prompt 4.4) |

## RSVP (80-89)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-80 | RSVP deadline optional; if set, must be before the first ceremony; after the deadline RSVPs are read-only and show host contact. | Existing behaviour | PROPOSED |
| BR-81 | Party size ≤ 1 + plus-ones allowed for that guest. | Host control | EXISTS |
| BR-82 | Latest RSVP wins; history retained for the host. | Edits | PROPOSED |
| BR-83 | Public-link RSVPs require a name; matched to an existing guest only on exact normalized phone or host confirmation. | Avoid wrong merges | PROPOSED |

## Moderation and display (90-99)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-90 | Default moderation: gallery uploads and media comments PENDING until host approval; blessings/wishes visible after host approval (host may switch to auto-approve). Katha currently defaults wishes to `approved = true` — must change or be confirmed. | Abuse, safety | PROPOSED |
| BR-91 | Likes show the liker's display name (first name + initial by default). | Prompt 4.7 | CONFIRMED (show name) / PROPOSED (format) |
| BR-92 | Reported content is hidden from public view pending review once report count ≥ threshold (default 3) or immediately for severe categories. | Safety | PROPOSED |
| BR-93 | Galleries of events for minors default to "guests with link only", uploads require approval, and are never indexed. | Children | PROPOSED |
| BR-94 | Testimonials on marketing pages are real, consented and attributable; no generated testimonials. | Honesty | CONFIRMED (prompt 15) |
| BR-95 | "Trending" labels are computed from real engagement over a disclosed period; editorial picks are labelled "Editor's pick". | Dark-pattern rules | PROPOSED |
