# Payment Architecture

| Field | Value |
|---|---|
| Owner | Agent 08 (Payment & Revenue); security review by Agent 10 |
| Status | DRAFT v0.1, part of the proposed baseline (Bible v0.9) |
| Decisions | ADR-007 (provider and settlement), ADR-008 (ledger and versioned rules), ADR-004 (outbox), ADR-014 (step-up auth) |
| Related | `PRICING_AND_PROMOTIONS.md`, `LEDGER.md`, `TAX_AND_PAYOUT_COMPLIANCE.md`, `docs/discovery/T-006-*`, `docs/discovery/T-007-*` |

⚖ marks an item that needs counsel or CA confirmation before it goes live.

## 1. Principles

1. **The server is the only source of truth.**
   - Prices, discounts, attribution, tax, fees and splits are computed in `modules/orders` and `modules/promotions`, then snapshotted onto the order.
   - The browser only renders quotes and opens checkout.
   - The client's "payment succeeded" callback is a display hint that triggers a server verify. It never grants anything.
2. **The platform never holds third-party money** (ADR-007).
   - The platform sells its own goods (templates, entitlements, media downloads) as principal.
   - Gifts go from guest to host directly (G1), or later through a licensed split-settlement product (G2, gated).
   - There is no withdrawable wallet.
3. **Idempotent at every step.** Every external call and every state transition is keyed by one of:
   - an idempotency key;
   - a provider order, payment or refund ID;
   - the provider event ID (`x-razorpay-event-id`).

   A retry can never charge twice, grant twice or post twice.
4. **One transaction per money event.** State transition, ledger journal, entitlement or adjustment, and outbox row are written together or not at all. This fixes S-7 (paid but not upgraded).
5. **Forward-only state machines.** Out-of-order webhooks are handled by rank: a lower-rank event arriving after a higher-rank one is recorded and ignored. Nothing silently regresses (fixes C-3, where a downgrade was possible).
6. **Production can never be in sandbox.**
   - When `NODE_ENV=production`, the config loader refuses to start if test keys (`rzp_test_`), a missing webhook secret, or `PAYMENTS_SANDBOX=true` is present.
   - Demo or sandbox orders are a separate `provider = SANDBOX` value that production code paths reject (fixes S-2).

## 2. Provider abstraction

```ts
// packages/core/src/modules/payments/provider.ts  (contract; Razorpay is adapter #1)
interface PaymentProvider {
  readonly id: 'RAZORPAY' | 'SANDBOX';
  createOrder(input: { amountPaise: bigint; currency: 'INR'; receipt: string; notes: Record<string,string>;
                       idempotencyKey: string; transfers?: TransferSpec[] /* G2 only */ }): Promise<ProviderOrder>;
  verifyCheckoutSignature(input: { providerOrderId: string; providerPaymentId: string; signature: string }): boolean;
  parseWebhook(rawBody: Buffer, headers: Headers): VerifiedWebhookEvent;   // throws on bad HMAC
  fetchPayment(providerPaymentId: string): Promise<ProviderPayment>;       // server-side truth
  refund(input: { providerPaymentId: string; amountPaise: bigint; idempotencyKey: string;
                  speed: 'normal' | 'optimum'; reverseTransfers?: boolean }): Promise<ProviderRefund>;
  createPayout(input: { fundAccountId: string; amountPaise: bigint; mode: 'IMPS'|'NEFT'|'UPI';
                        purpose: 'payout'|'commission'|'royalty'; idempotencyKey: string; narration: string }): Promise<ProviderPayout>;
  validateFundAccount(input: { accountRef: BankOrVpa }): Promise<PennyDropResult>;
  fetchSettlements(range: { from: Date; to: Date }): AsyncIterable<ProviderSettlement>;
  createLinkedAccount?(input: LinkedAccountSpec): Promise<ProviderLinkedAccount>;  // G2 only, behind flag
}
```

Adapter rules:

- **Webhook verification.** HMAC-SHA256 over the **raw** request body, using the **webhook secret** (distinct from the API key secret), compared in constant time.
- **Secret rotation.** During rotation both the current and the previous secret are accepted.
- **Outbound calls.** Each has a 10 s timeout, retries with jitter only for idempotent calls, and a circuit breaker per provider.
- **Logging.** Never log card data, full VPA/bank numbers, or signatures. Provider payload snapshots are stored redacted.

## 3. Data model (owned by `payments`, `orders`, `promotions`, `gifts`, `media-sales`, `commissions`, `payouts`, `ledger`)

The physical schema is owned by Agent 06; this section lists the entities and their key fields.

| Entity | Key fields |
|---|---|
| `orders` | `id`, `tenant_id`, `buyer_user_id`, `event_id?`, `status`, `currency`, `subtotal`, `discount`, `taxable`, `tax`, `total`, `quote_id`, `attribution_id?`, `idempotency_key` (unique per buyer), `expires_at`, `price_reference_snapshot` (jsonb, display only) |
| `order_items` | `product_id`, `product_price_version_id`, `qty`, `unit`, `line_discount`, `line_taxable`, `line_tax`, `line_total`, `promotion_version_id?`, `tax_rule_version_id` |
| `payments` | Polymorphic owner: exactly one of `order_id`, `media_purchase_id`, `gift_id` (G2). Plus `provider`, `provider_order_id` (unique), `amount`, `currency`, `status`, `captured_at` |
| `payment_attempts` | `provider_payment_id` (unique), `method`, `error_code`, `error_reason`, `raw_redacted` |
| `webhook_events` | `provider`, `provider_event_id` (unique), `event_type`, `payload_hash`, `received_at`, `processed_at`, `result`, `attempts` |
| `refunds` | `payment_id`, `amount`, `reason`, `status`, `provider_refund_id` (unique), `requested_by`, `approved_by`, `idempotency_key` |
| `entitlements` | `holder` (user/workspace), `kind` (TEMPLATE_LICENSE, GIFTING_FEATURE, MEDIA_DOWNLOAD, GUEST_CAP, …), `scope_event_id?`, `source_order_item_id`, `status`, `valid_until` |
| Gifts, commissions, payouts, ledger | Defined in the sections below and in `LEDGER.md` |

## 4. Flows

### 4.1 Pricing quote (template / entitlement / media download)

```mermaid
sequenceDiagram
  autonumber
  participant C as Browser (web)
  participant API as apps/api
  participant PR as promotions
  participant AT as affiliates
  participant OR as orders
  C->>API: POST /v1/quotes {items[], code?} (session)
  API->>OR: buildQuote(actor, items)
  OR->>OR: resolve active product_price version per item (validity window)
  OR->>AT: resolveAttribution(session, account, code?)  (BR-21..23)
  OR->>PR: evaluate(campaigns, code, buyer, items)  (BR-03, BR-10, BR-12)
  PR-->>OR: applied promotion versions + per-line discounts
  OR->>OR: tax by tax_rule version (GST-inclusive display), rounding (BR-04)
  OR-->>API: quote {lines, totals, referencePrice30d, expiresAt=+30m, quoteId}
  API-->>C: 200 quote (display only, no client math)
```

- A quote is stored server-side with `expires_at` (BR-05).
- Any later step uses `quote_id`, never client-supplied amounts. The legacy `checkout/quote` route trusted the client and is not carried forward.

### 4.2 Purchase: order → checkout → capture → entitlement

```mermaid
sequenceDiagram
  autonumber
  participant C as Browser
  participant API as apps/api
  participant DB as Postgres
  participant RZ as Razorpay
  participant W as apps/worker
  C->>API: POST /v1/orders {quoteId} + Idempotency-Key
  API->>DB: tx: re-validate quote + promotions (BR-14), reserve redemption (BR-11), insert order PENDING_PAYMENT
  API->>RZ: createOrder(amount=order.total, receipt=order.id, idempotencyKey)
  RZ-->>API: provider_order_id
  API->>DB: insert payments(CREATED, provider_order_id)
  API-->>C: {razorpayOrderId, keyId, amount}  (amount echoed for display only)
  C->>RZ: Checkout (UPI/card/netbanking)
  RZ-->>C: handler(payment_id, order_id, signature)
  C->>API: POST /v1/payments/confirm {payment_id, order_id, signature}
  API->>API: verifyCheckoutSignature (proves authorization only)
  API->>RZ: fetchPayment(payment_id)  -> status, amount, currency, order_id
  alt captured && amount==expected && currency==expected && order matches
    API->>DB: tx: payment CAPTURED, order PAID, journal(PURCHASE_CAPTURE), entitlement GRANTED, redemption CONSUMED, outbox(order.paid)
  else authorized-not-captured / mismatch
    API->>DB: record attempt; order stays PENDING_PAYMENT (mismatch -> quarantine + finance alert)
  end
  RZ-->>API: webhook payment.captured / order.paid (async, may arrive first or twice)
  API->>DB: insert webhook_events (unique provider_event_id) -> enqueue
  W->>DB: same idempotent capture transition (no-op if already PAID)
```

Rules:

- `confirm` and the webhook share **one** function, `applyCapture(providerPaymentId)`. Whichever runs first wins; the second is a no-op. This resolves the T-004 finding that verify and webhook behave differently.
- **Capture policy.** Orders are created with auto-capture. An `authorized` payment that is not captured within the provider window is left for the provider to auto-refund, and is reconciled.
- **Duplicate payment** for an already-PAID order (two payment IDs on one order): the second is auto-refunded through the refund flow and flagged to finance (BR-07). The entitlement is granted once.
- **Expiry.** An order that is unpaid at `expires_at` becomes EXPIRED; its redemption is released and the provider order is ignored. A late capture on an EXPIRED order is still honoured: the order is re-opened to PAID if its quote amounts still match. Otherwise it is auto-refunded and finance is alerted.
- **Entitlement grant** happens only inside `applyCapture`. There is no other code path. The order also stores the grant, which prevents downgrades (C-3).

### 4.3 Webhook processing

```mermaid
flowchart LR
  A[POST /v1/webhooks/razorpay] --> B{HMAC valid on raw body?}
  B -- no --> X[401, log + alert on spike]
  B -- yes --> C[INSERT webhook_events ON CONFLICT (provider,provider_event_id) DO NOTHING]
  C --> D[200 within 2s]
  C --> E[enqueue webhooks queue]
  E --> F[worker: load entity by provider id]
  F --> G{rank(new) > rank(current)?}
  G -- no --> H[mark processed: ignored_out_of_order]
  G -- yes --> I[cross-check amount + currency + linkage]
  I -- mismatch --> Q[quarantine + finance task, no state change]
  I -- ok --> J[tx: transition + journal + outbox; processed_at]
  J --> K[downstream consumers idempotent by event id]
```

| Event family | Handling |
|---|---|
| `payment.authorized` | Recorded only |
| `payment.captured`, `order.paid` | Calls `applyCapture` |
| `payment.failed` | Records the attempt. The order stays PENDING until it expires. |
| `refund.created`, `refund.processed`, `refund.failed` | Calls `applyRefundState` |
| `payment.dispute.*` | Calls `applyDispute`. Holds related commissions and posts a dispute journal on loss. |
| `payout.processed`, `payout.reversed`, `payout.failed` | Calls `applyPayoutState` |
| `transfer.*`, `settlement.processed` | Calls `applyTransferState` (G2) and feeds reconciliation |

- Unknown event types are stored and acknowledged, never failed.
- **DLQ.** After 8 failed processing attempts the event goes to the dead-letter queue, alerts on-call, and appears in the finance console. The provider retries delivery for about 24 hours; our inbox makes those retries harmless.

### 4.4 Refunds

```mermaid
sequenceDiagram
  autonumber
  participant S as Support/Finance (admin)
  participant API as apps/api
  participant DB as Postgres
  participant RZ as Razorpay
  S->>API: POST /v1/admin/refunds {paymentId, amount, reason} + Idempotency-Key (step-up auth)
  API->>DB: check Σ(processed+pending refunds)+amount <= captured; policy (OD-15)
  API->>DB: refund REQUESTED; if amount > threshold -> needs second approver (maker-checker)
  S->>API: approve (different user)
  API->>RZ: refund(paymentId, amount, idempotencyKey, speed=optimum)
  RZ-->>API: provider_refund_id (status pending/processed)
  API->>DB: tx: refund PROCESSING, journal(REFUND_INITIATED), entitlement REVOKED per BR-08, commission REVERSED/adjusted (BR-32), redemption restore per BR-16, outbox
  RZ-->>API: webhook refund.processed / refund.failed
  API->>DB: tx: refund PROCESSED (journal REFUND_SETTLED) | FAILED (reverse REFUND_INITIATED, finance task)
```

- Partial refunds are allowed. Each refund posts proportional reversals of revenue and GST (`LEDGER.md` J-04).
- Provider normal refunds are not possible after 6 months. After that, the refund is processed as a manual bank payout through `payouts` with purpose `refund`. This is maker-checker approved and journaled in the same way.

### 4.5 Gift G1: direct UPI guest → host (R2 default)

The platform never touches the money.

```mermaid
sequenceDiagram
  autonumber
  participant G as Guest (WhatsApp WebView)
  participant WEB as apps/web guest page
  participant API as apps/api
  participant UPI as Guest's UPI app
  participant H as Host dashboard
  G->>WEB: tap "Send shagun"
  WEB->>API: GET /v1/guest-view/{token}/gifting  -> {enabled, payeeName, vpaMasked, presets}
  Note over API: enabled only if event PUBLISHED, host GIFTING_FEATURE entitlement active, host VPA verified (penny/VPA validation), not past BR-47 window
  G->>WEB: choose amount + blessing + display prefs (anonymous? show name/message?)
  WEB->>API: POST /v1/guest-view/{token}/gifts {amount, message, displayName?, anonymous} (rate-limited)
  API-->>WEB: {giftId, upiUri: upi://pay?pa=<host vpa>&pn=<name>&am=<amount>&cu=INR&tn=<event ref + giftId short>}
  WEB->>UPI: open intent (Android) / show QR + "copy UPI ID" (iOS & WebViews that block intents)
  UPI-->>G: guest approves in own app; money moves bank-to-bank
  G->>WEB: "I've paid" (optional) -> gift DECLARED
  H->>API: host marks "received" / "not received" -> gift HOST_CONFIRMED | DISPUTED_BY_HOST
```

Rules:

- **Amount bounds and presets** come from BR-43. The UPI URI is built server-side, with all parameters URL-encoded.
- The `tn` note carries a short gift reference so the host can match the payment. It never carries guest PII.
- **Records are declarations.** Gift records are flagged `verified = false` everywhere. Host reports show "declared" and "host-confirmed" totals separately (Bible L-01).
- **No ledger revenue** is posted for G1 gifts; they are not platform money. The platform's revenue is the host's GIFTING_FEATURE entitlement purchase, which follows the normal purchase flow in 4.2.
- **WebView fallback ladder:**
  1. `upi://` intent (Android Chrome and most WebViews);
  2. `intent://` with an explicit chooser for Android WebViews that block custom schemes;
  3. QR code (for scanning from another phone) plus a copyable VPA;
  4. "Open in browser" hint.

  Every rung is tested on a real device (QA device matrix).
- **Host VPA changes** need step-up re-authentication and a 24 h cooling period before gifting resumes. A notification goes to the host's email and phone. This guards against a hijacked host account redirecting gifts.
- **Display** follows BR-44 and BR-45: amounts are never public, and names and messages are shown only when the host enables it.
- **Gifts for children's events** (BR-48): the payee VPA must belong to the adult host. The host attests this.

### 4.6 Gift G2: licensed split settlement (future, gated)

**Blocked on OD-04 / B-03.** It is built only after written approval of the use case from the provider and counsel sign-off (⚖).

```mermaid
sequenceDiagram
  autonumber
  participant G as Guest
  participant API as apps/api
  participant RZ as Razorpay (Route or equivalent)
  participant W as worker
  Note over API: host has ACTIVE linked account (KYC by provider); flag gifts.g2 ON for tenant
  G->>API: POST gift quote -> server computes fee by revenue_share_rule version (bps, floor to host)
  API->>RZ: createOrder(amount, transfers=[{account: host_linked, amount: hostNet, on_hold: until event+X?}])
  RZ-->>G: checkout; capture
  RZ-->>API: payment.captured, transfer.processed (webhooks)
  W->>W: tx: gift CAPTURED, journal(G2_GIFT_SPLIT), outbox gift.captured
```

The flag and adapter exist from R2 so that G2 is a configuration switch. The code path stays dark and is covered by sandbox tests only.

### 4.7 Media download purchase and royalty accrual (R3)

- The host (or another buyer, per OD-07) buys a `MEDIA_DOWNLOAD` entitlement through flow 4.2. The platform is the principal seller (⚖ CA/counsel).
- On capture, in the same transaction:
  - royalty is computed per item owner with the `revenue_share_rules` version (BR-50, BR-51);
  - the owner share is floored and the remainder goes to the platform;
  - items owned by the buyer earn no royalty (BR-52);
  - `royalty_accruals` rows are created (PENDING) and journal J-06 is posted.
- After the refund window, accruals move to PAYABLE (journal J-07). A refund before that reverses them; a refund after it creates negative adjustments.
- Payees must complete KYC and tax details before payout (BR-53). Unclaimed earnings follow an owner-approved policy.

### 4.8 Influencer commission lifecycle (R3)

```mermaid
stateDiagram-v2
  [*] --> PENDING: order.paid with attribution (agreement version frozen, BR-23/31)
  PENDING --> HELD: fraud signal (BR-33) / dispute opened
  HELD --> PENDING: review cleared
  PENDING --> REVERSED: refund/chargeback before approval (BR-32)
  PENDING --> APPROVED: hold window elapsed (BR-30) & no open dispute
  APPROVED --> PAYABLE: influencer ACTIVE + KYC complete (BR-36)
  PAYABLE --> RESERVED: included in payout request (BR-35)
  RESERVED --> PAYABLE: payout rejected/failed
  RESERVED --> PAID: payout.processed
  APPROVED --> ADJUSTED: refund after approval -> negative adjustment row
  PAID --> ADJUSTED: refund/chargeback after payout -> negative adjustment against future earnings
```

- Commission base = net amount paid, excluding GST (BR-26). Rate precedence is campaign > template > influencer default > platform default (BR-25).
- The computation floors to the paisa, and the agreement version ID is stored on the row (BR-31).
- Self-referral and shared-instrument checks run before the commission is created (BR-24).
- Gifts never create commission (OD-09). This is enforced in the `commissions` consumer by product kind, and a test asserts it.

### 4.9 Payout: request → maker-checker → RazorpayX → webhook

```mermaid
sequenceDiagram
  autonumber
  participant P as Influencer/Royalty payee (partners.)
  participant API as apps/api
  participant F1 as Finance maker
  participant F2 as Finance/Admin checker
  participant RX as RazorpayX Payouts
  P->>API: POST /v1/partner/payout-requests {amount} + Idempotency-Key (MFA session)
  API->>API: check KYC complete, fund account validated, min ₹ (BR-34), no open request (BR-35), amount <= payable
  API->>API: tx: request REQUESTED, reserve commissions/royalties (RESERVED), journal(PAYOUT_RESERVE)
  F1->>API: approve (verify records)  -> APPROVED_1
  F2->>API: approve (different user; required above threshold BR-37) -> APPROVED
  API->>API: compute TDS per tax_rule version + FY cumulative (TAX doc) ; net = gross - TDS
  API->>RX: createPayout(net, fundAccount, idempotencyKey=request.id)   (X-Payout-Idempotency)
  RX-->>API: payout id (queued/processing)
  RX-->>API: webhook payout.processed (UTR) | payout.reversed | payout.failed
  API->>API: tx: PAID + journal(PAYOUT_PAID, TDS_WITHHELD) | FAILED -> release reservation, reverse PAYOUT_RESERVE
```

- The requester can never approve their own request. The two approvers must be different users (enforced by policy and a database check constraint).
- Changing bank details or the VPA requires step-up re-authentication and a 72 h payout freeze, plus a notification to the old contact channels.
- A partial unique index allows only one non-terminal payout request per payee (BR-35). Each commission can belong to only one non-failed payout item.

### 4.10 Daily reconciliation

The `reconciliation` queue runs daily at 02:00 IST, plus on demand.

1. Pull provider payments, refunds, settlements and payouts (and transfers for G2) for D-1, with a 3-day overlap.
2. Match each item to `payments`, `refunds` or `payouts` by provider ID, then compare amount, currency and status.
3. Match settlements to the `GATEWAY_CLEARING` balance movement, with fees posted to `GATEWAY_FEES_EXPENSE` (journal J-03).
4. Classify every exception and open a finance task. **Nothing is auto-corrected.** Exception types:
   - missing internally (provider has it, we don't);
   - missing at the provider;
   - amount mismatch;
   - status mismatch;
   - orphan webhook.
5. Publish a reconciliation report. An alert fires if unresolved exceptions are older than 2 days, or if the amount exceeds a threshold.

## 5. State machines (summary)

| Entity | States (forward-only) | Terminal |
|---|---|---|
| Order | DRAFT → PENDING_PAYMENT → PAID → PART_REFUNDED → REFUNDED; PENDING_PAYMENT → CANCELLED / EXPIRED (EXPIRED → PAID only via late-capture rule 4.2) | REFUNDED, CANCELLED |
| Payment | CREATED → AUTHORIZED → CAPTURED → PART_REFUNDED → REFUNDED; CREATED/AUTHORIZED → FAILED; CAPTURED → DISPUTED → (WON → CAPTURED \| LOST) | REFUNDED, FAILED, LOST |
| Refund | REQUESTED → APPROVED → PROCESSING → PROCESSED \| FAILED; REQUESTED → REJECTED | PROCESSED, FAILED, REJECTED |
| Commission | see 4.8 | PAID (+ adjustments), REVERSED |
| PayoutRequest | REQUESTED → APPROVED_1 → APPROVED → PROCESSING → PAID \| FAILED; REQUESTED/APPROVED_1 → REJECTED | PAID, FAILED, REJECTED |
| Gift (G1) | INITIATED → DECLARED → HOST_CONFIRMED \| DISPUTED_BY_HOST; INITIATED → ABANDONED (24 h) | HOST_CONFIRMED, ABANDONED |
| Gift (G2) | CREATED → CAPTURED → TRANSFERRED → (REFUNDED) ; CREATED → FAILED | TRANSFERRED, REFUNDED, FAILED |

Transitions go through the kernel `transition(entity, to, cause)` helper. It rejects illegal moves and writes an audit row.

## 6. Production-safety rules (release gate items)

1. Config validation fails closed: in production, startup requires live keys, a webhook secret and a payout account. `SANDBOX` is impossible.
2. There is no endpoint that marks an order PAID or grants an entitlement except `applyCapture`. A test asserts this by scanning call sites.
3. Every money mutation endpoint requires `Idempotency-Key`. The key store is retained for 7 days.
4. Admin money actions need step-up authentication and an audit log entry with a reason. Over-threshold actions need maker-checker approval.
5. **Kill switches** (ADR-012): `payments.checkout`, `gifts.g1`, `gifts.g2`, `payouts.create`, `refunds.create`. Turning one off produces a friendly message and preserves all state.
6. Money and rules code needs at least 95% branch coverage, plus property tests (Σ splits = gross; Σ DR = Σ CR).
7. A sandbox end-to-end suite in CI covers:
   - capture before and after the webhook;
   - duplicate webhooks;
   - out-of-order events;
   - amount mismatch;
   - expired-order late capture;
   - double payment;
   - partial and full refunds;
   - dispute won and lost;
   - payout failure and reversal.
