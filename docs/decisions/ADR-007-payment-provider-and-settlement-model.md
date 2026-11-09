# ADR-007: Payment provider and settlement model

- Status: **Proposed compliance path** for the approved requirement "configurable platform commission on gifts through a legally compliant settlement architecture" (master prompt §4.6). Adopting it is owner decision OD-04, with counsel input. The payment vendor is owner decision OD-23.
- Date: 2026-11-08
- Deciders: Agent 08, Agent 10, Agent 02, Agent 00. Business owner with fintech counsel and a CA.

## Context

- The approved requirement is a configurable platform commission on gifts, settled through a payment provider and a legally compliant settlement architecture, with no informal wallet or unlicensed money transfer.
- Research T-007 found the following (needs legal confirmation):
  - The RBI PA Master Directions (Sep 2025) allow settlement on a merchant's instruction only to parties that directly deal with the customer in the underlying transaction.
  - Razorpay Route now requires the linked account to provide goods or services to the payer, and merchant turnover above ₹40 lakh. Gift splitting to hosts probably does not qualify, and a new company does not meet the turnover gate.
  - A withdrawable stored balance is a PPI and needs RBI authorisation.
- The platform's own sales (templates, entitlements, media downloads sold as principal) are ordinary merchant payments.

## Decision

### Template purchases, entitlements and media downloads

- The platform is the **seller (principal)** and uses Razorpay Orders + Checkout (UPI, cards, netbanking, wallets).
- GST invoices are issued by the platform.
- Media downloads are sold as principal under a licence granted by the host/uploader in the upload terms. The owner share is a **royalty payable** paid through the payouts engine. That keeps the platform out of the marketplace/PA model and outside s.52 TCS. This needs CA and counsel confirmation (⚖).

### Gifts: staged, so the platform never touches gift money

| Stage | Mechanism | Platform revenue | Status |
|---|---|---|---|
| G1 (R2) | **Direct guest → host UPI.** The host registers their own VPA; the guest page opens a UPI intent / QR with amount and note. Money goes bank-to-bank via the guest's UPI app. The platform records a **declared** gift (amount, blessing, display choice) flagged "unverified"; the host can mark "received". | A flat **gifting feature fee** paid by the host as an entitlement (configurable price, not a % of gifts) | PROPOSED |
| G2 (later, conditional) | **Split settlement through a licensed provider** (Route or an equivalent PA/bank product) with a percentage platform commission, **only after** written provider approval of the use case **and** counsel sign-off. The commission engine (ADR-008) is built so G2 is a configuration switch plus an adapter, not a redesign. | Configurable % commission (bps), versioned | BLOCKED on OD-04 |

UPI intent behaviour inside in-app browsers (WhatsApp/Instagram WebViews) is tested on real devices before G1 ships. If the UPI intent cannot open, fall back to a QR code and to copying the VPA.

### Influencer commissions and royalties

- These are the platform's own liabilities, paid from its own current account through **RazorpayX Payouts**. They require:
  - PAN and penny-drop bank verification;
  - TDS under Income-tax Act 2025 s.393 (rates and thresholds as configuration);
  - maker-checker approval;
  - `X-Payout-Idempotency` keys.
- No withdrawable wallet. Earnings are a **payable ledger balance**, not stored value. Any template "credits" are closed-system, non-withdrawable and spendable only on the platform's own goods.

### Provider abstraction

`PaymentProvider` interface:

- `createOrder`
- `verifyCheckout`
- `parseWebhook`
- `refund`
- `fetchPayment`
- `createPayout`
- `fetchSettlements`
- `createLinkedAccount` (G2 only)

Razorpay is the reference candidate adapter; the vendor is owner decision OD-23.

### Truth and safety

Server-side quotes only. Payment state comes only from verified webhooks or a server fetch:

- the webhook secret is distinct from the API secret;
- dedupe on `x-razorpay-event-id`;
- an out-of-order-safe state machine;
- amount and currency cross-checks.

Sandbox mode is impossible in production builds, and the app refuses to start without keys when payments are enabled.

## Alternatives considered

| Option | Why not (now) |
|---|---|
| Keep collecting gifts into the platform account and pay hosts later | PA activity without authorisation. Forbidden by the requirements and by RBI. |
| Hold gifts as a wallet balance the host withdraws | A PPI that needs RBI authorisation. |
| Become a licensed PA | ₹15-25 cr net worth and an authorisation process. Not proportionate at this stage. |

## Consequences

- RS-02 (a percentage gift commission) is **not available at launch**. The business model in Bible section 2 changes accordingly, and the owner must accept this (OD-04).
- The gift UX shows "paid directly to the host via UPI". Host reports separate "declared" from "verified" gifts.

## Amendment 1 (T-020 review, 2026-11-08)

- **One capture path.** The checkout result and the webhook both call the same idempotent `applyCapture`. Webhooks are acknowledged within 2 seconds and processed asynchronously. State moves forward only. An amount or currency mismatch goes to quarantine for finance review.
- **G1 safeguards, gating the R2 release.** All of these must be in place:
  - Changing the host's UPI VPA needs step-up re-authentication and starts a 24-hour cooling period, with notifications on all channels.
  - New accounts get a gifting cool-down.
  - Guest pages have report-and-suspend for fraudulent events.
  - G1 is not committed until the real-device test of the UPI intent in WhatsApp and Instagram in-app browsers (NFR-CP-02) passes. QR and copy-VPA fallbacks are required.
- **TDS timing.** The commission liability and TDS may be due on credit rather than on payment. The ledger supports both timings, and the CA decides which applies (L-TAX-03).
