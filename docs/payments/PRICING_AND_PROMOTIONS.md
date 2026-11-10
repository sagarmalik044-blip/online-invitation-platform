# Pricing and Promotions

| Field | Value |
|---|---|
| Owner | Agent 08; business rules owned by Agent 01 (`docs/product/BUSINESS_RULES.md` BR-01..BR-26) |
| Status | DRAFT v0.2 (T-029, 2026-11-10): aligned with OD-02b and L-8 |
| Decisions | ADR-008 (versioned financial rules), ADR-018 (growth hooks, host reward credit), owner decisions OD-02b, OD-09, L-8, R-1 |

⚖ = counsel or CA confirmation needed. **OD** = owner decision.

## 1. Price model

| Concept | Rule |
|---|---|
| Products | Exactly two kinds at launch (OD-02b): `TEMPLATE_LICENSE` (per template) and `PHOTO_DOWNLOAD` (single photo, event pack or bundle). Products reference a catalogue item and never hold a price themselves. Product kinds are data, so a new stream is a catalogue change plus an owner decision (R-1). |
| Price version | `product_prices(id, product_id, version, scope {region?, language?}, currency, list_price, sale_price?, sale_from?, sale_to?, valid_from, valid_to?, created_by, reason)`. **Immutable**: an edit creates a new version. Validity windows never overlap per (product, scope, currency), enforced by an exclusion constraint. |
| Regular price ("MRP") | `list_price` is the regular selling price the admin sets. It is shown as the price, never as a struck-through "was" price unless it passes the 30-day rule (§1.1). Whether the label "MRP" may be used for digital goods ⚖ (L-CP-05). |
| Region and language pricing | A price version may be scoped to a region (billing state or zone) and/or an invitation language. The most specific active version wins; a version with an empty scope is the default. The scope is published, so every buyer in that scope sees the same price. There is no hidden per-person pricing. |
| Display basis | B2C prices are stored and shown **GST-inclusive** (PROPOSED ⚖). Taxable value and GST are back-calculated at quote time with the `tax_rules` version, so the total the customer saw is exactly the total charged. |
| No hard-coding | No price literal in code. CI lint rule: no `Paise`/`price` numeric literals in `apps/*` outside tests. |
| Currency | INR at launch. Multi-currency comes from per-currency price versions, never runtime FX conversion. |

### 1.1 Reference ("original") price: the 30-day lowest-price rule

The Consumer Protection (E-Commerce) Amendment Rules 2026 take effect from 1 Jan 2027 (⚖ confirm the text). We apply the rule from launch:

- A strike-through or "was" price may be shown **only** if the current price is lower than the **lowest price at which the product was actually offered in the same scope during the preceding 30 days**. That lowest price is the reference.
- `referencePrice30d = min(effective price over [now − 30d, now))`, computed from price-version history using effective sale prices, cached per product and scope per day.
- The admin **cannot type** a reference price. The system computes it, and the admin preview shows the value and its source version before a sale is published.
- With less than 30 days of history (a new product), no strike-through is shown; the product shows "Launch price" or nothing (BR-06).
- The discount percentage shown is `round_half_up((reference − current) / reference × 100)`, computed on the server only.
- Code-specific discounts (coupon, promo, influencer, referral) and host reward credit appear as separate lines at checkout. They never inflate the catalogue strike-through.

## 2. Quote computation (server only, BR-02)

Order of operations (BR-03, PROPOSED; **OD** confirm):

1. **Base.** The active price version per line for the buyer's scope. A sale price replaces the list price inside its window.
2. **Automatic offer.** At most one automatic offer per line (campaign, flash or festival sale, early-bird, first-purchase, bundle), choosing the best value for the customer among eligible ones.
3. **One code.** At most one code per order: coupon, promo, referral, influencer or guest-offer code. Codes do not stack with each other. An automatic offer stacks with a code only if the offer is flagged `stackable`.
4. **Caps and floors.** A percentage discount respects `max_discount`. No line goes below its price floor (default 0). The order total is never below 0.
5. **Host reward credit** (ADR-018), if the buyer chooses to apply it: closed-loop, non-withdrawable, capped at the remaining total. Shown as its own line. GST treatment as a discount ⚖ (L-TAX-11).
6. **Tax.** Back-calculate GST from the final inclusive line amount with the `tax_rules` version (§2.1).
7. **Snapshot.** Store the quote with every version ID and `expires_at` (+30 min, BR-05).

The influencer commission base is the net amount paid after steps 1-5, excluding GST (BR-26). It applies to both streams for referred hosts only (OD-09).

### 2.1 Rounding (BR-04, deterministic)

| Step | Rule |
|---|---|
| Percentage discount per line | `round_half_up(line_amount × bps / 10000)` to the paisa, then capped by `max_discount` |
| Fixed discount or credit across lines | Allocated pro-rata by line amount with the largest-remainder method, so line amounts sum exactly to the fixed value |
| Back-calculated GST per line | `taxable = round_half_up(inclusive × 10000 / (10000 + rate_bps))`, `tax = inclusive − taxable`, so the inclusive amount is preserved exactly |
| Commission | `floor`; the platform keeps the remainder (ADR-008) |

All of this lives in the kernel `money` module, with property tests: totals are non-negative, lines sum to the total, and recomputation is idempotent.

## 3. Pricing toolkit (L-8)

Every mechanic below is admin-managed, versioned, schedulable and switchable (R-1). Each has a built-in guardrail, so the dark patterns in §4 cannot be configured.

| ID | Mechanic | How it works | Guardrail (enforced by the system) |
|---|---|---|---|
| PT-01 | Regular price and strike-through | `list_price` per version; strike-through computed per §1.1 | Strike-through only against the real 30-day lowest price in the same scope |
| PT-02 | Percentage and flat discounts | `discount_type PCT \| FIXED` on a promotion version | `max_discount`, price floor, total ≥ 0 |
| PT-03 | Coupons | Public or private codes at checkout | Atomic global and per-user limits (§5.3) |
| PT-04 | Promo codes | Single-use bulk codes (CSPRNG, ≥ 10 characters, stored hashed) | One use each; instant disable |
| PT-05 | Flash and festival sales with countdowns | Automatic offer with `starts_at` / `ends_at`; the countdown renders server time against `ends_at` | **No resetting timers.** The countdown is the same for every visitor and never restarts per session or visit. A live sale with a shown countdown cannot be extended; another sale needs a new campaign, and its strike-through still follows §1.1. When `ends_at` passes, the price reverts and the timer disappears. |
| PT-06 | Early-bird offers and scheduled price rises | A future `product_prices` version with `valid_from`; "price rises on {date}" is shown only when that version exists and is approved | Cancelling an announced rise needs maker-checker and is logged; the message disappears the moment the version is withdrawn |
| PT-07 | Bundles | A bundle product with component products and its own price | "Save ₹X" is computed from the **current** prices of the components, never from inflated ones |
| PT-08 | First-purchase offers | `first_purchase_only` on a promotion version | Eligibility by account plus verified email and payment-instrument hash, to block repeat claims |
| PT-09 | Referral codes (customer → customer) | Code or link; reward rules **OD** | Any reward credit is closed-loop and non-withdrawable (ADR-007, ADR-018) |
| PT-10 | Influencer codes and links | Configured on the versioned commission agreement (BR-26); rates differ per influencer, template and campaign | Attribution frozen on the order (BR-23); self-referral blocked (BR-24) |
| PT-11 | Real limited-quantity offers | `global_limit` on a promotion version, reserved atomically | **No fake stock.** "N left" may be shown only from the live counter (`global_limit − consumed − live_reserved`); the offer ends when it reaches 0 |
| PT-12 | Region and language pricing | Scoped price versions (§1) | Published per scope; no hidden per-person pricing; never priced from a child's data (L-9) |
| PT-13 | Guest offer and host reward (growth hook `guest_offer`) | A guest discount code shown on invitations; the host earns closed-loop reward credit when it is used | Credit is non-withdrawable and usable only for InvitationHub purchases ⚖ (L-PAY-04) |

## 4. Not built (dark-pattern guardrails)

Based on the CCPA Dark Patterns Guidelines 2023 and the E-Commerce Rules 2020/2026 (L-8). The admin portal offers no setting that could produce any of these. Agent 11 checks them in UI review, and the annual self-audit uses this list.

- [ ] **No fake reference prices.** Strike-through only per §1.1; the admin cannot enter a "was" price.
- [ ] **No resetting or fake timers.** Countdowns only for a real `ends_at`; identical for every visitor; never extended while shown.
- [ ] **No fake stock or scarcity.** "Only N left" only from a real limited-quantity counter (PT-11). No "X people viewing", no invented demand.
- [ ] **"Trending", "Bestseller" and "Popular"** computed from real engagement over a disclosed period. Editorial picks labelled "Editor's pick" (BR-95). Social proof reads analytics rollups only (ADR-018).
- [ ] **No drip pricing.** The GST-inclusive total is shown on the product page and the quote. No fee appears for the first time at payment.
- [ ] **No basket sneaking.** No pre-ticked add-ons.
- [ ] **No confirm-shaming.** Decline options are neutral.
- [ ] **No subscription traps.** If subscriptions ever arrive, cancellation is as easy as signup, with renewal reminders.
- [ ] **No interface interference.** Decline or cancel is as visible as accept.
- [ ] **Disguised ads.** Sponsored, affiliate and influencer content is labelled (ASCI disclosure helper in the partner portal).
- [ ] **Refund policy** shown at checkout before payment (default: 7 days if no guest link was sent; A-09).
- [ ] **Testimonials** are real and consented (BR-94).
- [ ] **Annual self-audit** stored in `docs/operations/` (Agents 09 + 10). Display of a compliance certificate follows the 2026 Amendment once counsel confirms applicability ⚖.

## 5. Promotions engine

### 5.1 Sources

| Source | Applied how | Notes |
|---|---|---|
| CAMPAIGN | Automatically, if eligible | Flash, festival, early-bird, first-purchase, bundle (PT-05..08) |
| COUPON | Code at checkout | Public or private |
| PROMO | Code at checkout | Single-use bulk codes |
| REFERRAL | Code or link (customer → customer) | Reward rules **OD** |
| INFLUENCER | Code or link | From the commission agreement (BR-26) |
| GUEST_OFFER | Code from an invitation hook | Host reward credit on use (ADR-018) |

### 5.2 Promotion version fields (BR-10)

`promotion_versions(promotion_id, version, source, discount_type PCT|FIXED, value_bps|value_paise, max_discount_paise?, min_order_paise?, starts_at, ends_at, show_countdown, global_limit?, show_remaining, per_user_limit?, first_purchase_only, scope {all|templates[]|categories[]|products[]|regions[]|languages[]}, stackable, influencer_id?, campaign_id?, requires_second_approval (BR-15), status)`

- `coupons(code_normalized unique, promotion_id)`. Codes are case-insensitive, 4-20 characters, `[A-Z0-9-]` (BR-13).
- `show_countdown` requires `ends_at`; `show_remaining` requires `global_limit`. The validator rejects anything else.

### 5.3 Atomic limit enforcement (BR-11, BR-12, BR-14, BR-16)

```
redemptions(id, promotion_id, coupon_id?, order_id unique, buyer_user_id, buyer_instrument_hash?, status RESERVED|CONSUMED|RELEASED, reserved_until)
```

- **Reserve at order creation**, inside the order transaction: `SELECT … FOR UPDATE` on a per-promotion counter row, then check `consumed + live_reserved < global_limit` and the per-user count (by account, verified email and instrument hash) `< per_user_limit`. Then insert RESERVED.
- **Consume** inside `applyCapture`. **Release** on order expiry, cancellation, or payment failure after the quote expires.
- **Disable** takes effect immediately. In-flight orders are re-validated when the provider order is created (BR-14).
- **Refund:** the usage count is restored only if the promotion is still valid (BR-16; **OD** may choose never).
- **Maker-checker:** discounts at or above the configured threshold (default 50% or ₹X) need a second approver before going ACTIVE (BR-15).

### 5.4 Precedence: coupon vs referral vs influencer (BR-21..BR-25)

| Situation | Outcome |
|---|---|
| Influencer code entered at checkout | That influencer is attributed. It overrides click attribution to a different influencer (BR-22). The code's discount applies. |
| Influencer link clicked (within the 30-day window, BR-20) and a public coupon entered | One code only. The customer gets the better discount of the two. **Attribution stays with the last valid influencer touch** (BR-21). PROPOSED, **OD** confirm. |
| Referral or guest-offer code and an influencer link | One code only. Attribution goes to the influencer per last valid touch. Referral and host-reward rules: **OD**. |
| Buyer is the influencer, or shares a phone or payment instrument with them | No commission (BR-24). The discount applies only if the code is public. |

Attribution is frozen on the order at creation (BR-23). Commission then accrues at capture for either stream (`PAYMENT_ARCHITECTURE.md` §5.8).

## 6. Admin controls (`admin.invitationhub.site`)

| Action | Role | Safeguards |
|---|---|---|
| Create or edit a price version (any scope) | `marketing` (draft), `finance` (publish) | Reference-price preview, reason required, `valid_from` ≥ now, audit log |
| Create or schedule a campaign, sale, bundle, coupon or promo batch | `marketing` | Guardrail validator (§3, §4), maker-checker above threshold (BR-15), simulated quote preview, audit |
| Cancel an announced price rise or end a sale early | `marketing` + second approver | Logged; storefront messages withdrawn at once |
| Disable a coupon or offer | `marketing`, `support` (emergency) | Immediate effect, audit |
| Edit an influencer discount or commission agreement | `finance` | New version only, effective-dated, step-up auth |
| Change the refund policy version | `finance` + second approver | Cannot go below legal minimums ⚖; applies to orders created after `valid_from` |

## 7. Open items

- **OD:** confirm BR-03 stacking order and §5.4 precedence.
- **OD:** referral and host-reward rules (credit vs discount; credit is closed-loop and non-withdrawable).
- ⚖ GST-inclusive display; reference-price rule for digital goods; "MRP" label; region/language pricing; countdown and early-bird practices (L-CP-01, L-CP-05).
