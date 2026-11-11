# ADR-007: Payment provider and settlement model

- Status: **Accepted** (baseline v1.0, 2026-11-10). Read together with its amendments, which take precedence over the original text. ⚖ Counsel/CA review pending for items marked ⚖.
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
- Media downloads are sold by the platform as principal. *(Superseded by Amendment 2: there is no owner share and no royalty; revenue goes to the platform, and the influencer share applies only for referred hosts.)*

### Gifts: staged, so the platform never touches gift money

| Stage | Mechanism | Platform revenue | Status |
|---|---|---|---|
| G1 (**R1**, Amendments 3-4) | **Direct guest → host UPI.** The guest page shows the host's verified UPI payee via QR or copied UPI ID; money moves bank to bank. The platform records a guest-declared gift in the shagun ledger, which the host confirms. | **None at launch** (no fee, no commission) | DECIDED (OD-04) |
| G2 (later, conditional) | **Split settlement through a licensed provider** (Route or an equivalent PA/bank product) with a percentage platform commission, **only after** written provider approval of the use case **and** counsel sign-off. The commission engine (ADR-008) is built so G2 is a configuration switch plus an adapter, not a redesign. | Configurable % commission (bps), versioned | BLOCKED on OD-04 |

UPI intent behaviour inside in-app browsers (WhatsApp/Instagram WebViews) is measured on real devices before G1 ships (Amendment 5). If the UPI intent cannot open or the payment is declined, the sheet falls back to a QR code and to copying the VPA.

### Influencer commissions (royalties withdrawn by Amendment 2)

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
  - The real-device test of the UPI intent in WhatsApp and Instagram in-app browsers (NFR-CP-02) measures the failure rate and feeds the admin report; it is a measurement, not a gate (Amendment 5). QR and copy-VPA fallbacks are required.
- **TDS timing.** The commission liability and TDS may be due on credit rather than on payment. The ledger supports both timings, and the CA decides which applies (L-TAX-03).

## Amendment 2: owner decisions (2026-11-09)

- **Template purchases only** at launch (OD-02).
- **Media downloads (OD-07):** the platform sells and keeps the revenue. There is no host or uploader share, so the royalty-payable model is withdrawn.
- **Influencer share (OD-09):** applies to all platform revenue, only when the host was referred through an influencer link, referral, coupon or promo code. The owner chose an *additive* cut on gift-related amounts. Influencer shares cannot be split at payment time (RBI PA Directions), so they are recorded in the ledger at capture and paid by payout.
- **Influencer payouts:** AUTO or MANUAL mode, toggled by the admin with maker-checker. A payout runs only after automated verification:
  - captured payment and settlement reconciled with the gateway;
  - refund window passed, no chargeback;
  - attribution valid, fraud checks passed;
  - PAN and bank verified, TDS computed.

  Each payout produces a proof bundle (gateway IDs, settlement IDs, check results, timestamps) that the admin can cross-verify.
- **Multi-gateway combo (owner rule 2):** a one-click switch in the admin portal for new checkouts and payout batches. Per-method routing and automatic failover. In-flight refunds and disputes stay on the original gateway. The proposed combo is in `docs/payments/GATEWAY_RESEARCH.md` §H; the vendor is OD-23.
- **Shagun (OD-04, pending):** the owner's host-wallet idea is not lawful without an RBI PA or PPI licence. The lawful option under consideration: the gift goes directly to the host's UPI, the dashboard keeps a shagun ledger (record only), and a separate, upfront ₹5-10 guest platform fee is paid through the gateway. Needs counsel on drip-pricing rules; GST at 18% on the fee.

## Amendment 3: final money model for launch (owner decisions, 2026-11-09)

- **Revenue streams at launch: two.** Template purchases and photo downloads.
- **Gifts:** the guest pays the host directly by UPI (intent button with QR scan or copy UPI ID as the fallback, Amendment 5). The platform holds nothing and charges no fee or commission on gifts. G2 and the guest-fee variant are deferred until after scale, with counsel.
- **Gift records:** the dashboard keeps a shagun ledger (guest-declared, host-confirmed) for gift history and reports. It is a record only, not a balance.
- **Gateways (OD-23):** Cashfree primary, Razorpay secondary (warm), PayU optional third UPI route only with a signed 0% quote. All three sit behind `PaymentProvider`, with a one-click admin switch and automatic failover.

## Amendment 4: reconciliation (2026-11-10)

The additive influencer cut on gift amounts (Amendment 2) applies only if gift revenue is introduced later. At launch the platform has no gift revenue, so there is no influencer cut on gifts. Influencer commission applies to template sales and photo downloads.

## Amendment 5: UPI intent kept with fallback and failure tracking (owner decision OD-04a, 2026-11-11)

The shagun sheet keeps a "Pay with UPI app" intent button, with the QR code and "Copy UPI ID" as the fallback after a failed or abandoned intent. NPCI circular NPCI/UPI/2023-24/OC/76A (effective 1 April 2024) requires payer apps to decline P2P intent transactions (initiation modes 04 and 05), so the intent is expected to fail in most apps; the owner accepts this. Every step is instrumented (intent clicked, app opened, "payment did not work", QR shown, copy clicked, gift declared by method), and the admin panel shows the failure data per OS, app and in-app browser. A live admin setting hides the button without a deploy (R-1). This supersedes the "QR scan or copy UPI ID" wording of Amendment 3 and turns the real-device intent test of §G1 into a measurement rather than a gate. No gift fee at launch (OD-04 unchanged). ⚖ The circular text was confirmed from two secondary sources on 2026-11-11 and must be checked on npci.org.in before build.
