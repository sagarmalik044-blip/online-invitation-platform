# Business Rules Catalogue

| Field | Value |
|---|---|
| Owner | Agent 01 — Product Discovery & Business Analyst |
| Status | DRAFT v0.2 (T-029: aligned with owner decisions, 2026-11-10). T-037 (2026-11-13): photo-gallery decisions L-24..L-30 propagated (BR-54, BR-63, BR-90, BR-93, BR-134) |
| Status values | **CONFIRMED** (stated in master prompt) · **OWNER** (owner decision, ID in brackets) · **PROPOSED** (reasonable default, reversible) · **OWNER DECISION** (must be approved before build) · **SUPERSEDED** / **WITHDRAWN** (kept for traceability, not a rule) · ⚖ = needs counsel or CA sign-off |
| Rule | All numeric values are configurable, versioned admin settings (owner rule R-1). A rule change creates a new version with an effective date; past transactions keep the version they were computed with. |

ID ranges: 01-09 pricing · 10-19 coupons · 20-29 attribution · 30-39 commission & payout · 40-49 gifts · 50-59 media downloads · 60-69 data retention & import · 70-79 guest links · 80-89 RSVP · 90-99 moderation & display · **100-109 pricing toolkit** · **110-119 influencer programme** · **120-129 abuse, risk and soft limits** · **130-139 post-event, messaging, defaults and children** · **140-149 shagun (continued)** · **150-159 payment gateways**.

Owner decisions in `docs/orchestration/OWNER_DECISIONS.md` (OD-02..OD-23, L-1..L-23, and the later entries up to L-30 and OD-26) override any rule below that conflicts with them.

---

## Pricing (01-09)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-01 | All money is stored and computed as integer minor units (paise) with an ISO currency code. No floating point anywhere in money paths. | Avoid rounding drift | PROPOSED (industry standard) |
| BR-02 | Prices, discounts, taxes, commissions and splits are computed only on the server. Clients render server quotes. | Prompt 5.3, 15.4 | CONFIRMED |
| BR-03 | Discount order: (1) sale price replaces base price if within validity, (2) one automatic campaign offer (best for customer), (3) **one** code (coupon/promo/referral/influencer) — codes do not stack with each other, (4) tax on the discounted amount. Campaign + code stacking allowed only if the campaign is flagged `stackable`. | Predictable, prevents abuse | PROPOSED |
| BR-04 | Rounding: percentage discounts computed per line, rounded half-up to the paisa; total never below 0; price floor configurable per template (default 0). | Deterministic | PROPOSED |
| BR-05 | A quote is valid for 30 minutes (configurable); payment against an expired quote requires a re-quote. | Prices may change | PROPOSED |
| BR-06 | A displayed "original price" must be a real price; the precise rule is BR-101 (lowest real price of the last 30 days). No fictitious MRP. | Consumer protection / dark-pattern rules | OWNER (L-8) ⚖ |
| BR-07 | Duplicate payment for the same order is auto-refunded or flagged to finance within 24 h; the customer receives one entitlement only. | Idempotency | PROPOSED |
| BR-08 | Template refund: default window **7 days, only if no guest link of the event was sent** (admin-changeable within legal minimums, BR-133). A refund revokes the entitlement for new events; an already-published event stays live. | Guests already hold links | OWNER (L-23, A-09) |
| BR-09 | A buyer keeps access to the template version they purchased even if the template is later unpublished or archived. Upgrades to new versions are free/opt-in (owner may change). | Trust; link permanence | PROPOSED |

## Coupons and promotions (10-19)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-10 | A coupon has: type (% or fixed), value, max discount cap, validity window, global usage limit, per-user limit, minimum order amount, applicable templates/categories, first-purchase-only flag. | Prompt 5.3 | CONFIRMED (fields) |
| BR-11 | Redemption is reserved atomically at order creation and finalised on payment capture; reservations expire with the quote. | Prevent over-redemption | PROPOSED |
| BR-12 | Per-user limit counts finalised redemptions by account, verified email and payment instrument (gateway token), to limit multi-account abuse. Phone is not used, because phone OTP is off at launch (L-15). | Abuse prevention | PROPOSED |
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
| BR-24 | No commission when buyer = influencer, buyer shares payment instrument, PAN, bank account or UPI ID with the influencer, or the influencer is suspended. | Self-referral fraud | PROPOSED |
| BR-25 | Commission rate precedence: campaign-specific > template-specific > influencer default > platform default. | Prompt 6.3 | PROPOSED (fields CONFIRMED) |
| BR-26 | Influencer-specific discount and commission are configured together on the agreement; the commission base is the net amount paid excluding tax. | Clear base | PROPOSED |

## Commission and payout (30-39)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-30 | Commission is PENDING until the refund window (default 7 days after purchase, matching BR-08) passes, then APPROVED. | Avoid paying on refunded sales | PROPOSED |
| BR-31 | Each commission row stores the agreement version id, rate, base amount and computed amount; it is never recomputed with newer rules. | Prompt 6.3 | CONFIRMED |
| BR-32 | Refund/chargeback before payout → commission REVERSED. After payout → negative ledger adjustment against future earnings; no automatic debit from the influencer's bank. | Prompt 6.3 | CONFIRMED (adjust) / PROPOSED (mechanics) |
| BR-33 | Commissions flagged by fraud signals are HELD until manual review. | Abuse | PROPOSED |
| BR-34 | Minimum payout: ₹ 500 (configurable); payout requests below minimum are rejected. | Fee efficiency | PROPOSED |
| BR-35 | One open payout request per payee; the requested amount is reserved in the ledger until paid, rejected or failed. | Prompt 6.5 duplicate prevention | CONFIRMED (intent) |
| BR-36 | Payouts require just-in-time verification (BR-114) with status AUTO_APPROVED or APPROVED, and tax details; TDS (2%, BR-118) is recorded on the statement. | Compliance | OWNER (L-12) ⚖ (CA: TDS section and rate) |
| BR-37 | Payouts above a threshold require two approvers (finance + admin). | Maker-checker | PROPOSED |

## Gifts and shagun (40-49)

**Decided (OD-04, 2026-11-09; ADR-007 Amendment 3).** At launch the guest pays the host **directly to the host's own UPI ID**. The platform holds no gift money and charges **no fee or commission** on gifts. The dashboard keeps a **shagun ledger** (BR-140) as a record only. Gift earnings (G2) are deferred until after scale and need counsel ⚖ (BR-142). The former G1 "gifting-feature fee" model is superseded.

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-40 | Gift money never touches a platform account, wallet, balance or gateway. The guest pays the host's own UPI ID bank-to-bank through the UPI intent button, the QR code or the copied UPI ID (OD-04a: the intent is expected to fail in most apps under NPCI OC-76A, the sheet falls back to QR and copy, and the failures are tracked for the admin). The platform records only the guest's **declaration** (amount, blessing, display choice) in the shagun ledger (BR-140); it posts nothing to the financial ledger. | Prompt 4.6; RBI PA/PPI limits (ADR-007) | OWNER (OD-04) |
| BR-41 | **No fee or commission on gifts at launch.** There is no gifting-feature entitlement and no guest platform fee. No gift-fee table exists at launch (removed in T-029); a G2 fee would need a new owner decision, counsel and a new table. | Owner choice; legal simplicity | OWNER (OD-04) |
| BR-42 | No gateway fees arise on gifts, because no gateway is involved. No influencer commission applies to gifts, because gifts produce no platform revenue. | Follows from BR-40/41 | OWNER (OD-04) |
| BR-43 | Amount presets (e.g., ₹ 501, 1,100, 2,100, 5,100) and custom amount between min ₹ 101 and max ₹ 1,00,000, all configurable. The server pre-fills the amount in the UPI QR/intent; the guest can still change it in their UPI app, so the recorded amount is a declaration, not a verified figure. | Cultural norm (odd amounts), risk limits | PROPOSED |
| BR-44 | Guest may give anonymously: the name is hidden from the host's dashboard view and from public display. The guest is told before paying that **their UPI app may still show their name/UPI ID to the host**, because the platform cannot control that. | Prompt 4.6; honest disclosure | CONFIRMED (option) / PROPOSED (disclosure) |
| BR-45 | Public display defaults: amounts **never** public; sender names and messages hidden until the host enables display; the host can hide individual items. Declared amounts are never shown as received or verified anywhere. Host reports keep "declared" and "host-confirmed" totals separate. | Prompt 4.6 privacy; no false claims | PROPOSED |
| BR-46 | The platform **cannot refund gifts**, because it never held the money. Guest–host disputes go to the parties and the guest's bank or UPI app; the platform offers the report button and admin review (BR-49 c). | No money held | OWNER (OD-04) |
| BR-47 | Shagun is shown only when **all** hold: the event is PUBLISHED and within its link lifetime (BR-72); shagun is switched on for the event and globally; the host's UPI ID is registered, its payee name verified (BR-141) and not in a cooling period (BR-49 a); the event has passed its gifting cool-down (BR-49 b); shagun is not suspended by an admin. | Limits exposure | OWNER (OD-04, A-05) / PROPOSED (conditions) |
| BR-48 | For children's events, the payee UPI ID must belong to the adult host, who confirms this with the parental-consent tick (BR-137). | Children | PROPOSED |
| BR-49 | Shagun safeguards; shagun does not ship without all of them. (a) A UPI ID change needs step-up re-authentication, then a **24-hour cooling period** with alerts on every host channel; the previous UPI ID stays in use until the period ends, and the host can cancel the change. (b) **Gifting cool-down for new events:** shagun opens only after an admin-set period from the event's first publish (default for the owner to set; PROPOSED 24 h); the invitation itself is never delayed. (c) **Report button** on every invitation: a report raises the risk score and alerts the admin; **only an admin** suspends shagun or stops the event (BR-122). (d) **In-app-browser fallback:** QR code plus copyable UPI ID, then an "open in browser" hint; shagun ships only after the NFR-CP-02 real-device test passes. (e) **Verified payee name** shown to guests: "Goes to: <name>, verified" (BR-141). | Hijacked host accounts or fake events collecting money (ADR-019) | OWNER (A-05, L-18) / PROPOSED (default values) |

## Media downloads (50-59)

**Decided (OD-07, OD-02b):** photo downloads are platform revenue. There is no host, uploader or media-owner share, so there are no royalties.

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-50 | (Former) revenue split for media download sales with a 60% host/media-owner share. | Prompt 4.7 | SUPERSEDED by OD-07 (2026-11-09): no media-owner share; see BR-56 |
| BR-51 | (Former) "media owner" = uploader; split per item. | Defined who earns | WITHDRAWN (OD-07) |
| BR-52 | (Former) no owner share on the buyer's own items. | Avoided circular payments | WITHDRAWN (OD-07): no owner share exists |
| BR-53 | (Former) owner earnings follow the payout rules; unclaimed earnings policy. | Compliance | WITHDRAWN (OD-07): no owner earnings or royalty TDS |
| BR-54 | Guests have no download for protected media; a host-purchased download is the compressed photo stored at upload (only that photo is stored; the exact size and quality are admin settings); previews are reduced resolution and may be watermarked. | Prompt 4.7; L-24 | CONFIRMED / OWNER (L-24) — replaces the former "full resolution" |
| BR-55 | Product copy may say "downloads are restricted"; it must not claim screenshots or screen recording are prevented. | Prompt 4.7 | CONFIRMED |
| BR-56 | Photo download revenue goes 100% to the platform, minus the influencer share only when the buying host was referred (BR-111). | Two launch revenue streams | OWNER (OD-07, OD-09, OD-02b) |

## Data retention and import (60-69)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-60 | Guest PII (name, phone, email) is deleted or anonymised **180 days** after the event end date (default, admin-changeable within legal minimums, BR-133) unless the host exports; aggregates kept. The host may extend guest retention up to the admin-set maximum (default 730 days, BR-133 bounds). The shagun ledger is kept while the host account exists, with safeguards (OD-12a). | Guests are third parties | OWNER (L-23, OD-12a) ⚖ |
| BR-61 | Event photos retained 12 months after the event; host warned 30 days before deletion; paid extension possible (owner decision). | Storage cost CD-05 | PROPOSED / OWNER DECISION (extension pricing) |
| BR-62 | Raw analytics events retained **13 months** (default, admin-changeable within legal minimums); aggregated metrics indefinitely; IPs never stored raw in analytics. | Privacy | OWNER (L-23) |
| BR-63 | Uploader can delete their own photos at any time; deletion propagates to galleries and future exports, not to exports already downloaded. | Fairness | OWNER (L-28: uploader self-delete confirmed by the owner) / PROPOSED (propagation) |
| BR-64 | AI import staging data and uploaded source files are deleted 7 days after approval/abandonment. | Minimization | PROPOSED |
| BR-65 | Financial records and influencer verification evidence retained for the statutory period (to be confirmed by CA, typically 8 years in India) with pseudonymised identity after account deletion. | Tax law | OWNER DECISION (CA) ⚖ |
| BR-66 | An approved import batch can be undone within 24 h if no links from it have been shared. | Mistakes | PROPOSED |
| BR-67 | The host must attest that they have the right to upload guest contacts and that guests expect to be contacted for this event. This attestation covers host-instructed messages (invitation, RSVP reminder); platform-initiated messages need guest consent (BR-134). | Consent | PROPOSED (legal wording review ⚖) |

## Guest links (70-79)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-70 | Each guest link is a capability token: CSPRNG, ≥ 128 bits, not derived from guest data, stored hashed for lookup. Canonical URL: `https://invite.invitationhub.store/{event-slug}/{token}`; the slug is decorative; `/i/{token}` is the short alias; the guest's name is never in the URL. | Prompt 4.4; XSS boundary | OWNER (OD-11a) / CONFIRMED (non-guessable) |
| BR-71 | Known tokens never 404: REVOKED → "link no longer active"; EXPIRED (lifetime over) → post-event page (thank-you for guests who interacted, then the promo page, BR-131); event SUSPENDED → neutral unavailable page. | Link permanence | OWNER (L-1) |
| BR-72 | **Link lifetime:** a guest link is live until **24 h after the event day ends** (event timezone; for multi-ceremony events, the last function's day). The value is a global admin setting with an optional per-event override, read at request time, so a change applies live to existing events. RSVP and shagun close when the lifetime ends. | Owner choice; limits exposure | OWNER (L-1) — replaces the former 90-day default |
| BR-73 | Forwarding allowed by default; RSVP stays tied to the original guest; host alerted when opens per link exceed a threshold (default 10 distinct sessions/day); the open count also feeds the risk score (BR-121); no fingerprinting. | Real-world forwarding | PROPOSED |
| BR-74 | A link shows the latest **published** version of the invitation; drafts are never visible to guests. Republishing after links were shared requires host confirmation. | Avoid silent changes | PROPOSED |
| BR-75 | Optional event passcode; 5 failed attempts per link per 15 min → temporary lockout. | Brute force | PROPOSED |
| BR-76 | If the host account is suspended or deleted, its invitations show a neutral unavailable page; RSVP and shagun are disabled. | Abuse / deletion | PROPOSED |
| BR-77 | Regenerating a link revokes the previous token immediately. | Leaked link | CONFIRMED (prompt 4.4) |
| BR-78 | A guest sees only the functions ticked for them; details and assets of other functions are never sent to that guest (per-guest composition). | Multi-ceremony privacy | OWNER (L-2) |

## RSVP (80-89)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-80 | RSVP deadline optional; if set, must be before the first function; after the deadline RSVPs are read-only and show host contact. | Clarity | PROPOSED |
| BR-82 | Latest RSVP per function wins; history retained for the host. | Edits | PROPOSED |
| BR-83 | Public-link RSVPs require a name; matched to an existing guest only on exact normalized phone or host confirmation. | Avoid wrong merges | PROPOSED |
| BR-84 | **RSVP reminders** go only to non-responders of functions ticked for them; maximum frequency admin-set and the host chooses within it; sent by the host's tap queue or email auto-send; none after the deadline or the link lifetime. | Higher RSVP rate without spam | OWNER (A-02, L-20) |
| BR-85 | **Co-hosts** act only within the scopes the host grants; a co-host can never change the UPI payee, delete the event or manage co-hosts unless granted "manage"; every action is attributed. | Families plan together; protect the payee | OWNER (A-01, L-20) |

## Moderation and display (90-99)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-90 | Default moderation: every photo first passes the upload-time scan (BR-124); a photo that passes appears in the guest gallery at once, with **no host approval step**; every photo carries a report button (BR-123). There are **no comments on photos** (likes only, BR-91). Blessings/wishes on the invitation are visible after host approval (host may switch to auto-approve). If host approval of photos is ever wanted again, it returns as a per-event toggle, default off (L-28, R-1). | Abuse, safety | OWNER (L-28, L-29) for photos — replaces the former host pre-approval of uploads and comment moderation / PROPOSED (blessings) |
| BR-91 | Likes show the liker's display name (first name + initial by default). | Prompt 4.7 | CONFIRMED (show name) / PROPOSED (format) |
| BR-92 | Reported **photos** are hidden pending review by default (BR-123). Reported invitations are not hidden automatically (BR-122). | Safety | OWNER (L-19) — replaces the former report-count threshold |
| BR-93 | Galleries of children's events default to "guests with link only" and are never indexed. Uploads follow BR-90: scanned at upload, no host approval step, a report button on every photo. | Children | PROPOSED. Agent 00 consequence of L-28, not a separate owner decision: the former default "uploads require approval" for children's events disappeared together with the host pre-approval mode. ⚖ Owner to confirm for children's events (alternative: the per-event approval toggle of BR-90, default on for children's events only) |
| BR-94 | Testimonials on marketing pages are real, consented and attributable; no generated testimonials. | Honesty | CONFIRMED (prompt 15) |
| BR-95 | "Trending" labels are computed from real engagement over a disclosed period; editorial picks are labelled "Editor's pick". | Dark-pattern rules | PROPOSED |

## Pricing toolkit (100-109)

Admin-managed (L-8). Every mechanic below is allowed; the guardrails are enforced by the system, not by policy alone (CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023 ⚖).

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-100 | Allowed mechanics: MRP and strike-through, % and flat discounts, coupons, promo codes, flash and festival sales with real countdowns, early-bird and scheduled price rises, bundles, first-purchase offers, referral and influencer codes, real limited-quantity offers, region and language pricing. Each is versioned with a validity window. | Full toolkit | OWNER (L-8) |
| BR-101 | The strike-through reference price is the **lowest price actually offered for that item in the preceding 30 days**, computed by the server from price history. If the current price is not lower, no strike-through is shown. The admin cannot type a reference price. | No fake reference prices | OWNER (L-8, R-04) ⚖ |
| BR-102 | A countdown shows the real end time of a real offer, the same for every visitor; it never restarts per visit, session or device. When it ends, the price reverts as announced. Extending a sale creates a new offer version; copy such as "last chance" is not allowed on an extended sale. | No resetting timers | OWNER (L-8) |
| BR-103 | A limited-quantity offer has a real cap enforced atomically; the remaining count shown is the real one; the offer ends at zero. No fake stock and no invented "people viewing" counts. | No fake scarcity | OWNER (L-8) |
| BR-104 | Early-bird prices are really available for the stated period; a scheduled price rise happens at the stated time; a "price rises on" message exists only while a rise is scheduled. | Honest urgency | OWNER (L-8) |
| BR-105 | A bundle's price is less than or equal to the sum of its parts; its reference price is the sum of the parts' current real prices. | Honest bundles | OWNER (L-8) |
| BR-106 | Region and language pricing uses only region and UI language; the server picks the rule and one quote shows one price. No other personal data drives price. | Fair pricing | OWNER (L-8) ⚖ |
| BR-107 | First-purchase eligibility is decided on the server by account and payment instrument. | Abuse prevention | PROPOSED |
| BR-108 | The admin portal and API reject any configuration that would create a fake reference price, a resetting or endless timer, an uncapped "limited" offer, or unbacked social-proof numbers. | Guardrails built in | OWNER (L-8) |
| BR-109 | The guest offer's **host reward** is closed-loop platform credit: usable only for InvitationHub purchases, never withdrawable or transferable, with an admin-set expiry. | Not stored value | OWNER (GH-1) ⚖ (PPI exemption check) |

## Influencer programme (110-119)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-110 | **Anyone** can become an influencer. Signup is instant with no KYC and returns a promo code and referral link immediately. Social handles (Instagram, Facebook, YouTube or any other) are optional. | Low-friction growth | OWNER (L-12, L-14) |
| BR-111 | Influencer commission applies to **both launch revenue streams** (template purchases and photo downloads), **only for hosts referred** through an influencer link, referral, coupon or promo code (attribution per BR-20..23). Otherwise 100% goes to the platform. | Owner choice | OWNER (OD-09, OD-02b) |
| BR-112 | Rates differ per influencer, template and campaign (precedence BR-25) and are **versioned**; each commission keeps the version it used (BR-31). | Auditability | OWNER (OD-09) |
| BR-113 | Influencer shares are recorded in the ledger at capture as payable and paid only by payout. They are **never split at payment time** (RBI PA Directions). | Regulatory | OWNER (ADR-007 A2) |
| BR-114 | **Just-in-time verification** at the first payout: the influencer gives PAN and a bank account or UPI ID. Automatic checks: PAN validity and name, bank/UPI holder name, PAN name ↔ bank/UPI name match, duplicate PAN or bank across influencers, self-referral. Statuses: NOT_REQUIRED (no payout yet) → PENDING → AUTO_APPROVED (names match and fraud checks pass), or MISMATCH → APPROVED / REJECTED by an admin. | No friction until money moves | OWNER (L-12) |
| BR-115 | **Mismatch handling:** a MISMATCH case goes to the admin Mismatch tab with signup and verification details so the admin can contact the influencer. Commissions keep accruing, but no payout runs until APPROVED. On REJECTED, pending commissions are held under an owner-approved policy ⚖. | Fair to genuine name variants | OWNER (L-12) / OWNER DECISION (held-commission policy) |
| BR-116 | Verification evidence (check results, gateway reference IDs, timestamps) is stored encrypted; PAN is always shown masked; full PAN is visible only to FINANCE with a reason, and the access is logged. | Data protection | OWNER (L-12) |
| BR-117 | The payout **transfer fee** (default ₹3-5, admin-set, versioned in `payout_fee_rules`) is **deducted from the influencer's payout** and shown on the statement. No fee is charged on a failed or reversed payout. | Owner choice | OWNER (L-13) |
| BR-118 | Payout mode AUTO or MANUAL is an admin toggle (maker-checker). AUTO pays only when every proof-bundle check passes (captured and reconciled payment, refund window passed, no chargeback, attribution valid, fraud checks, verification approved, TDS 2% computed); any failure routes to the manual queue. | Safe automation | OWNER (OD-09a) ⚖ (TDS) |
| BR-119 | **Collaboration campaigns** let influencers promote InvitationHub's own social channels for a reward set per campaign; rewards are paid only for approved submissions that carry the ASCI disclosure, and follow the payout rules. | Brand reach; ASCI | OWNER (L-14) |

## Abuse, risk and soft limits (120-129)

ADR-019. Genuine hosts are never blocked or delayed.

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-120 | **Smart soft limits:** crossing an admin-set soft limit raises the risk score and alerts the admin; it never blocks. Only bot-like speed (an admin-set rate beyond human capability) is blocked at once, with a clear message and automatic release. | Zero friction for genuine hosts | OWNER (L-17) |
| BR-121 | **Risk score** per account and event from: account age, link and guest velocity, sensitive names or keywords (celebrity, bank, government; admin-managed list), UPI payee-name mismatch, external links, report counts, bot score, similarity to confirmed fraud. Weights and thresholds are admin-set and versioned. | Automatic detection | OWNER (L-18) |
| BR-122 | **Only an admin stops an event** (one click, reason required, audited, reversible). The system never suspends an event or shagun, and never delays or holds host links, by itself. | Owner rule | OWNER (L-18, A-05) |
| BR-123 | A **reported photo** is hidden pending review by default (admin toggle). Review and takedown follow IT Rules timelines; removed content is preserved for 180 days. | IT Rules | OWNER (L-19, L-10) ⚖ |
| BR-124 | Every photo is **scanned at upload**. A violating photo is rejected with "This content violates the rules and cannot be shared"; uncertain results stay hidden until reviewed; a CSAM hash match is blocked, preserved and reported as the law requires. | Safety | OWNER (L-19) ⚖ (CSAM procedure) |
| BR-125 | Only verified images are accepted for publishable content (JPEG, PNG, WebP, HEIC, re-encoded). No other files and no APKs. | Phishing/APK fraud | OWNER (A-05) |
| BR-126 | External links in invitation text are limited to an admin-managed allow-list and safety-checked; other URLs render as plain text. | Phishing | OWNER (A-05) |
| BR-127 | Cloudflare Turnstile protects signup, login, RSVP and report forms in invisible/managed mode; if it is unreachable, RSVP and report stay available under tighter rate limits. | Bots without friction | OWNER (L-16) |

## Post-event, messaging, defaults and children (130-139)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-130 | Sending: the platform never sends automatically from a host's personal WhatsApp, Instagram or Facebook. Sending is the host's fast tap queue (WhatsApp, Instagram DM, Messenger) plus email auto-send. The platform WhatsApp API and SMS are later options. | Platform policies; account bans | OWNER (L-7) |
| BR-131 | After the link lifetime (BR-72) the same URL shows the **post-event page**: thank-you and memories first for guests who interacted (BR-134), then the admin-managed promotional page (benefits, offers, a funnel of at most three steps before payment). The page never shows a raw 404 and carries no data from the expired invitation beyond that guest's thank-you. | Keep the referral chain going | OWNER (L-1) |
| BR-132 | Purchases from a promo page are attributed to the originating event and host, so the guest offer can credit the host reward (BR-109). | Closed loop | OWNER (GH-1, L-1) |
| BR-133 | **Defaults**, each admin-changeable within legal minimums (floors and ceilings set by the privacy/finance owner; out-of-range values are rejected): guest data kept 180 days after the event (BR-60), template refund 7 days if no link was sent (BR-08), raw analytics kept 13 months (BR-62). Changes are versioned and audited. | Owner choice | OWNER (L-23) ⚖ (floors) |
| BR-134 | **Thank-you and memories** go only to guests who interacted (declared shagun, uploaded a photo, liked a photo, left a blessing). They are always shown on the guest's page; an email or WhatsApp message is sent only if the guest ticked consent for that message type. Guests who did not interact receive nothing. | Respectful messaging | OWNER (L-4; "commented" removed by L-29) |
| BR-135 | Consent for platform-initiated messages is captured per message type and channel, unticked by default, withdrawable at any time. A guest **opt-out list is not built now**; revisit before the DPDP core obligations (~13 May 2027) or before any platform-sent bulk messaging. | DPDP readiness | OWNER (L-11) ⚖ |
| BR-136 | Gallery and downloads are **photos only** at launch; video is a later option behind a flag. | Cost and scope | OWNER (OD-13) |
| BR-137 | **Children's data:** analytics and ads profiling only for hosts and adult guests, with consent; no profiling or ads based on a child's data; a children's event needs a parental-consent tick that records responsibility with the parent. | DPDP children's provisions | OWNER (L-9) ⚖ |
| BR-138 | **AI crawlers** may read marketing pages (full GEO) while the admin toggle is on; guest, promo, app, admin and partner pages are always blocked to AI crawlers; link-preview bots keep access to guest OG tags. | Visibility in AI search | OWNER (L-21) |
| BR-139 | **Multi-ceremony and transliteration at launch:** the host ticks functions per guest (BR-78); guest names are transliterated into the invitation's script and the host's correction always wins. | Indian weddings | OWNER (L-2, L-3) |

## Shagun, continued (140-149)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-140 | **Shagun ledger:** entries are guest-declared and host-confirmed. States: DECLARED → HOST_CONFIRMED (host marks "received") or DISPUTED_BY_HOST (host marks "not received"). It is a record only: not a balance, not part of the financial double-entry ledger, never summed as "received". The host can export it. | History and reports without holding money | OWNER (OD-04) |
| BR-141 | **Verified payee name:** obtained by validating the host's UPI ID through the active gateway's VPA-verify service (no money moved) and shown to guests as "Goes to: <name>, verified". A mismatch with the host's account name is a risk signal (BR-121), not a block. | Guests see who receives the money | OWNER (A-05) |
| BR-142 | **G2 deferred ⚖:** any gift earning method (licensed split settlement with a % commission, or a guest platform fee) is deferred until after scale and needs written provider approval, counsel sign-off and a new owner decision. The OD-09 "additive influencer cut on gift-related amounts" applies only if such revenue ever exists. | Regulatory | OWNER (OD-04) ⚖ |

## Payment gateways (150-159)

| ID | Rule | Rationale | Status |
|---|---|---|---|
| BR-150 | Gateway combo: **Cashfree primary, Razorpay secondary (warm), PayU optional** third UPI route used only with a signed 0% quote. All sit behind `PaymentProvider`. | Resilience, cost | OWNER (OD-23) |
| BR-151 | The admin switches or starts a gateway in one click with maker-checker. A one-person kill switch is allowed in an emergency and must be reviewed by a second admin within 24 h. | Owner rule R-2 | OWNER (R-2) |
| BR-152 | Routing is per payment method; automatic failover moves **new** checkouts to the next healthy gateway when health checks fall below admin-set thresholds. A checkout in progress is never moved. | No downtime | OWNER (OD-23) |
| BR-153 | Refunds, disputes and reconciliation stay on the gateway that captured the payment. | Provider rules | OWNER (ADR-007 A2) |
