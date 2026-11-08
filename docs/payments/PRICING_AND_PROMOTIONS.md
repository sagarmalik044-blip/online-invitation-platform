# Pricing and Promotions

| Field | Value |
|---|---|
| Owner | Agent 08; business rules owned by Agent 01 (`docs/product/BUSINESS_RULES.md` BR-01..BR-26) |
| Status | DRAFT v0.1 (proposed) |
| Decisions | ADR-008 (versioned financial rules) |

⚖ = counsel or CA confirmation needed. **OD** = owner decision.

## 1. Price model

| Concept | Rule |
|---|---|
| Product | Anything sellable: `TEMPLATE_LICENSE` (per template), `ENTITLEMENT` (gifting feature, guest-cap uplift, watermark removal, media retention extension), `MEDIA_DOWNLOAD` (event pack). Products reference a catalogue item and never hold a price themselves. |
| Price version | `product_prices(id, product_id, version, currency, list_price, sale_price?, sale_from?, sale_to?, valid_from, valid_to?, created_by, reason)`. **Immutable.** An edit creates a new version. Validity windows never overlap per (product, currency), enforced by an exclusion constraint. |
| Display basis | B2C prices are stored and shown **GST-inclusive** (PROPOSED ⚖). The taxable value and GST are back-calculated at quote time with the `tax_rules` version, so the inclusive total the customer saw is exactly the total charged. |
| No hardcoding | No price literal in code. The current `lib/plans.ts` constants (C-7) are migrated to price versions. CI lint rule: no `Paise`/`price` numeric literals in `apps/*` outside tests. |
| Currency | INR at launch (OD-10). Multi-currency comes from per-currency price versions, never runtime FX conversion (the legacy `currency.ts` is rejected). |

### 1.1 Reference ("original") price: the 30-day lowest-price rule

The Consumer Protection (E-Commerce) Amendment Rules 2026 take effect from 1 Jan 2027 (⚖ confirm the text). We apply the rule from launch:

- A strike-through or "was" price may be shown **only** if the current price is lower than the **lowest price at which the product was actually offered during the preceding 30 days**. That lowest price is the reference.
- `referencePrice30d = min(effective price over [now − 30d, now))`. It is computed from price-version history, using effective sale prices, and cached per product per day.
- When no price history covers the full 30 days (a new product), no strike-through is shown. The product shows "Launch price" or nothing (BR-06).
- The discount percentage shown is `round_half_up((reference − current) / reference × 100)`. It is never computed on the client.
- Code-specific discounts (coupon, influencer) appear as a separate line at checkout. They never inflate the catalogue strike-through.
- An admin preview shows the exact reference price and its source version before publishing a sale.

## 2. Quote computation (server only, BR-02)

The order of operations (BR-03, PROPOSED; **OD** confirm):

1. **Base.** Take the active price version per line. A sale price replaces the list price if it falls inside its window.
2. **Automatic campaign.** Apply at most one automatic campaign offer per line, choosing the best value for the customer among eligible campaigns.
3. **One code.** Apply at most one code per order: coupon, promo, referral or influencer. Codes do not stack with each other. A campaign stacks with a code only if the campaign is flagged `stackable`.
4. **Caps and floors.** A percentage discount respects `max_discount`. No line goes below the price floor (default 0). The order total is never below 0.
5. **Tax.** Back-calculate GST from the discounted inclusive line amount with the `tax_rules` version (see 2.1).
6. **Snapshot.** Store the quote with all version IDs and `expires_at` (+30 min, BR-05).

### 2.1 Rounding (BR-04, deterministic)

| Step | Rule |
|---|---|
| Percentage discount per line | `round_half_up(line_amount × bps / 10000)` to the paisa, then capped by `max_discount` |
| Fixed discount across lines | Allocate pro-rata by line amount using the largest-remainder method, so the line discounts sum exactly to the fixed value |
| Back-calculated GST per line | `taxable = round_half_up(inclusive × 10000 / (10000 + rate_bps))`, `tax = inclusive − taxable`, so the inclusive amount is preserved exactly |
| Splits (royalty, commission, G2 fee) | Payee share uses `floor`, and the platform gets the remainder (ADR-008) |

All of this arithmetic lives in the kernel `money` module, with property tests: totals are non-negative, the sum of lines equals the total, and results are idempotent on recomputation.

## 3. Promotions

### 3.1 Types

| Source | Applied how | Notes |
|---|---|---|
| CAMPAIGN | Automatically, if eligible | Admin-scheduled, e.g. "Diwali collection 20%" |
| COUPON | Code at checkout | Public or private codes |
| PROMO | Code at checkout | Single-use bulk codes (generated batches) |
| REFERRAL | Code or link (customer → customer) | Referral reward rules: **OD**, R3 |
| INFLUENCER | Code or link | Configured on the commission agreement (BR-26) |

### 3.2 Promotion version fields (BR-10, CONFIRMED fields)

`promotion_versions(promotion_id, version, source, discount_type PCT|FIXED, value_bps|value_paise, max_discount_paise?, min_order_paise?, starts_at, ends_at, global_limit?, per_user_limit?, first_purchase_only, scope {all|templates[]|categories[]|products[]}, stackable, influencer_id?, campaign_id?, requires_second_approval (BR-15), status)`

- `coupons(code_normalized unique, promotion_id)`. Codes are case-insensitive, 4-20 characters, `[A-Z0-9-]` (BR-13).
- Bulk PROMO codes are generated with a CSPRNG, at least 10 characters, and stored hashed if they are single-use bearer codes.

### 3.3 Atomic limit enforcement (BR-11, BR-12, BR-14, BR-16)

```
redemptions(id, promotion_id, coupon_id?, order_id unique, buyer_user_id, buyer_phone_e164?, status RESERVED|CONSUMED|RELEASED, reserved_until)
```

- **Reserve at order creation**, inside the order transaction: `SELECT … FOR UPDATE` on a per-promotion counter row, then check:
  - `consumed + live_reserved < global_limit`;
  - per-user count (by account **and** verified phone) `< per_user_limit`.

  Then insert RESERVED. The legacy racy `usedCount++` (T-006) is not carried forward.
- **Consume** inside `applyCapture`. **Release** on order expiry or cancellation, or on payment failure after the quote expires.
- **Disable** takes effect immediately. In-flight orders are re-validated when the provider order is created (BR-14).
- **Refund:** the usage count is restored only if the promotion is still valid (BR-16; **OD** may choose never).
- **Maker-checker:** discounts at or above the configured threshold (default 50% or ₹X) need a second approver before they can go ACTIVE (BR-15).

### 3.4 Precedence: coupon vs referral vs influencer (BR-21..BR-25)

| Situation | Outcome |
|---|---|
| Influencer code entered at checkout | That influencer is attributed. It overrides click attribution to a different influencer (BR-22). The code's discount applies. |
| Influencer link clicked (within the 30-day window, BR-20) and a public coupon entered | One code only. The customer gets the better discount of the two (the influencer link's attached discount vs the coupon). **Attribution stays with the last valid influencer touch** (BR-21), even if the coupon's discount is used. PROPOSED, **OD** confirm. |
| Referral code and influencer link | One code only. Attribution goes to the influencer per last valid touch. Referral reward rules: **OD**. |
| Buyer is the influencer, or shares a phone or payment instrument with them | No commission (BR-24). The discount still applies only if the code is public. |

Attribution is frozen on the order at creation (BR-23).

## 4. Dark-pattern guardrails checklist

Based on the CCPA Dark Patterns Guidelines 2023 and the E-Commerce Rules 2020/2026. Agent 11 runs this in UI review, and the annual self-audit uses it.

- [ ] **No false urgency.** Countdown timers only for real promotion end times taken from `ends_at`. No "only N left" on digital goods. No fake "X people viewing".
- [ ] **"Trending", "Bestseller" and "Popular"** are computed from real engagement over a disclosed period. Editorial picks are labelled "Editor's pick" (BR-95).
- [ ] **No drip pricing.** The total, inclusive of GST and all charges, is shown on the product page and the quote. No fee appears for the first time at payment.
- [ ] **No basket sneaking.** No pre-ticked add-ons, entitlements or donations.
- [ ] **No confirm-shaming** ("No thanks, I don't love my family"). Decline options are neutral.
- [ ] **Strike-through prices** only per §1.1.
- [ ] **No subscription traps.** If subscriptions arrive (RS-04), cancellation must be as easy as signup, with renewal reminders.
- [ ] **No interface interference.** The decline or cancel action is as visible as accept.
- [ ] **Disguised ads.** Sponsored or affiliate placements and influencer content are labelled (ASCI).
- [ ] **Refund policy** is shown at checkout before payment (OD-15).
- [ ] **Testimonials** are real and consented (BR-94).
- [ ] **Annual self-audit** artefact stored in `docs/operations/` (owner: Agent 09 + 10). Display of the compliance certificate follows the 2026 Amendment once counsel confirms applicability ⚖.

## 5. Admin controls (Website B)

| Action | Role | Safeguards |
|---|---|---|
| Create or edit a price version | `marketing` (draft), `finance` (publish) | Preview of the reference price, a reason is required, `valid_from` ≥ now, audit log |
| Create or schedule a campaign or coupon | `marketing` | Maker-checker above threshold (BR-15), simulated quote preview, audit |
| Disable a coupon | `marketing`, `support` (emergency) | Immediate effect, audit |
| Edit an influencer discount/commission agreement | `finance` | New version only, effective-dated, step-up auth |

## 6. Open items

- **OD:** confirm BR-03 stacking order and §3.4 precedence.
- **OD:** referral programme rewards (credit vs discount). Any credit must be closed-system and non-withdrawable (ADR-007).
- ⚖ GST-inclusive display and back-calculation approach; applicability of the 2026 reference-price rule to digital goods.
