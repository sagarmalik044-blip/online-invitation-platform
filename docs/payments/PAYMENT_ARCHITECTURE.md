# Payment Architecture

| Field | Value |
|---|---|
| Owner | Agent 08 (Payments & Revenue); security review by Agent 10 |
| Status | DRAFT v0.2 (T-029, 2026-11-10): aligned with the owner decisions for the baseline v1.0 freeze |
| Decisions | ADR-007 Amendments 2-5 (money model, gateway combo, UPI intent with fallback), ADR-008 (ledger and versioned rules), ADR-020 (influencer verification and payouts), ADR-019 (UPI safety), ADR-004 (outbox), ADR-014 (step-up auth) |
| Owner decisions | OD-02b (two revenue streams), OD-04 (shagun direct to host), OD-07 (no media-owner share), OD-09 / OD-09a (influencer share, AUTO/MANUAL payouts), OD-23 (gateway combo), L-8 (pricing toolkit), L-12 / L-13 (just-in-time verification, payout fee), R-1 / R-2 (nothing hard-coded, one-click gateway switch) |
| Related | `PRICING_AND_PROMOTIONS.md`, `LEDGER.md`, `TAX_AND_PAYOUT_COMPLIANCE.md`, `GATEWAY_RESEARCH.md` §D, §E, §H |

⚖ marks an item that needs counsel or CA confirmation before it goes live.

## 1. Principles

1. **Two revenue streams at launch** (OD-02b): template purchases (`TEMPLATE_LICENSE`) and photo downloads (`PHOTO_DOWNLOAD`). There are no subscriptions and no other paid entitlements. Product kinds are data (R-1), so adding a stream later is a catalogue change plus an owner decision, not a code change.
2. **All revenue belongs to the platform** (OD-07). There is no host, uploader or media-owner share, so there are no royalties. The only payee is a referring influencer (OD-09).
3. **The platform never holds third-party money** (ADR-007 A3).
   - The platform sells its own digital goods as principal.
   - Shagun goes from the guest **directly to the host's UPI ID**. The platform records it in the shagun ledger as a record only, charges no fee or commission on it, and posts no journal.
   - Gift earning methods (G2 split settlement, a guest fee) are **deferred until after scale, with counsel** ⚖.
   - There is no wallet and no withdrawable balance. Host reward credit is closed-loop and non-withdrawable (ADR-018).
4. **Influencer shares are never split at payment time** (RBI PA Directions). They accrue in the ledger at capture and are paid later by payout from the platform's own account.
5. **The server is the only source of truth.**
   - Prices, discounts, attribution, tax and commission are computed in `orders` and `promotions` and snapshotted on the order.
   - The browser renders quotes and opens checkout. The client's "payment succeeded" callback is a display hint that triggers a server fetch; it never grants anything.
6. **Every gateway sits behind `PaymentProvider`** (§2). No module outside `payments` imports a gateway SDK. Which gateway serves which payment method is configuration (§3), switchable in one click (R-2).
7. **Idempotent at every step.** Every external call and every state transition is keyed by an idempotency key, a provider order, payment, refund or payout ID, or `(provider, provider_event_id)`. A retry can never charge, grant, post or pay twice.
8. **One transaction per money event.** State transition, ledger journal, entitlement, invoice number and outbox row are written together or not at all.
9. **Forward-only state machines.** A lower-rank event arriving after a higher-rank one is recorded and ignored.
10. **Production can never run in sandbox.** In production the config loader refuses to start if any enabled provider has test credentials or a test base URL, a webhook secret is missing, or `PAYMENTS_SANDBOX=true`. `provider = SANDBOX` rows are rejected by production code paths.
11. **Nothing hard-coded** (R-1). Prices, rates, fees, routing, thresholds, refund windows and modes are versioned configuration, changed from the admin portal with an audit trail.

## 2. Provider abstraction

```ts
// packages/core/src/modules/payments/provider.ts  (contract; one adapter per gateway)
type ProviderId = 'CASHFREE' | 'RAZORPAY' | 'PAYU' | 'SANDBOX';
type Method = 'UPI' | 'CARD' | 'NETBANKING' | 'WALLET';

interface ProviderCapabilities {
  methods: Method[];          // methods enabled on our merchant account
  payouts: boolean;           // the adapter also implements PayoutRail
  vpaValidation: boolean;     // returns the UPI ID holder's name
  bankValidation: boolean;    // penny drop that returns the account holder's name
  panVerification: boolean;   // PAN name lookup, where contracted
  idempotentCreate: boolean;  // provider honours an idempotency key on create
  split: false;               // G2 deferred: never true at launch
}

interface PaymentProvider {
  readonly id: ProviderId;
  readonly capabilities: ProviderCapabilities;
  createOrder(input: { orderRef: string; amountPaise: bigint; currency: 'INR'; method: Method;
                       idempotencyKey: string; returnUrl: string; notes: Record<string, string> }): Promise<ProviderOrder>;
  checkoutParams(order: ProviderOrder): CheckoutParams;                    // what the browser SDK needs; never a secret
  confirmCheckout(input: ProviderCallback): Promise<ProviderPaymentRef>;   // signature or hash check where offered; never grants
  parseWebhook(rawBody: Buffer, headers: Headers): VerifiedWebhookEvent;   // throws on a bad signature
  fetchPayment(ref: ProviderPaymentRef): Promise<ProviderPayment>;         // server-side truth
  refund(input: { payment: ProviderPaymentRef; amountPaise: bigint; idempotencyKey: string }): Promise<ProviderRefund>;
  fetchRefund(providerRefundId: string): Promise<ProviderRefund>;
  fetchSettlements(range: { from: Date; to: Date }): AsyncIterable<ProviderSettlement>;
  fetchDisputes(range: { from: Date; to: Date }): AsyncIterable<ProviderDispute>;
  healthProbe(method: Method): Promise<ProbeResult>;                      // authenticated, moves no money
}

interface PayoutRail {        // implemented by adapters with capabilities.payouts
  readonly id: ProviderId;
  registerBeneficiary(input: { payeeRef: string; account: BankOrVpa; name: string }): Promise<BeneficiaryToken>; // lazy, per rail
  validateAccount(input: { account: BankOrVpa }): Promise<NameCheckResult>;  // penny drop or UPI ID lookup
  verifyPan?(input: { pan: string }): Promise<PanCheckResult>;
  createPayout(input: { beneficiary: BeneficiaryToken; amountPaise: bigint; mode: 'IMPS' | 'NEFT' | 'UPI';
                        purpose: 'commission' | 'refund'; idempotencyKey: string; narration: string }): Promise<ProviderPayout>;
  fetchPayout(providerPayoutId: string): Promise<ProviderPayout>;
}
```

| Adapter | Role (OD-23) | Collects | Payout rail | Webhook verification | Create idempotency | Notes |
|---|---|---|---|---|---|---|
| **Cashfree** | Primary | UPI, cards, netbanking | **Cashfree Payouts** (primary rail) | Signature header, HMAC-SHA256 over timestamp + raw body | `x-idempotency-key` on writes | 0% UPI offer to 31 Mar 2027 or ₹20 lakh GMV (`GATEWAY_RESEARCH.md` §H.1) |
| **Razorpay** | Secondary, kept warm | UPI, cards, netbanking, wallets | **RazorpayX** (fallback rail) | `X-Razorpay-Signature`, HMAC-SHA256 over the raw body; dedupe on the event ID header | Payout idempotency header required; orders keyed by `receipt` | 90-day 0% window from activation |
| **PayU** | Optional third route, **UPI only** | UPI | none | Response hash plus server fetch | Not documented, so the adapter fetches status before any retry | Can be ENABLED only with a signed 0% quote on file (`provider_configs.contract_ref`) |
| SANDBOX | Tests only | — | — | — | — | Refused by the production config loader |

Exact header names, signature inputs and event names are pinned by the **contract tests** that run against each provider's sandbox in CI. The table records the design intent; the tests are the source of truth.

Adapter rules:

- **Webhook verification.** Signature over the **raw** request body with the provider's **webhook secret** (distinct from the API secret), compared in constant time. During rotation both the current and the previous secret are accepted.
- **Normalisation.** Each adapter maps provider statuses, error codes and event names to the internal enums. Internal IDs are canonical; every row stores `(provider, provider_ref)`. Amounts are paise.
- **Outbound calls.** 10 s timeout, retries with jitter only for idempotent calls, a circuit breaker per provider and method (§3.4).
- **Logging.** Never log card data, full UPI IDs or bank numbers, PANs, signatures or secrets. Provider payload snapshots are stored redacted.
- **No G2 code path at launch.** `split` is always `false`. The gifts data model keeps nullable G2 fields so a later, counsel-approved G2 needs no migration of history ⚖.

## 3. Gateway combo: routing, switching and failover

### 3.1 Roles (OD-23)

| Role | Provider | Collections | Payouts |
|---|---|---|---|
| Primary | Cashfree | UPI, cards, netbanking | Cashfree Payouts (NEFT/IMPS/UPI) |
| Secondary (warm) | Razorpay | Takes every method on failover; 2-5% weighted share in normal operation keeps it warm | RazorpayX, fallback rail |
| Optional third | PayU | UPI only, after a signed 0% quote | none |

After 31 Mar 2027, the admin re-routes UPI to whichever **signed** quote is lowest. That is a routing change (§3.5), not a code change.

### 3.2 Tables (owned by `payments`)

| Table | Key fields | Notes |
|---|---|---|
| `provider_configs` | `provider`, `environment` (LIVE/TEST), `status` (DISABLED → ENABLED → DRAINING → RETIRED), `accepting_new` (bool), `capabilities` (jsonb), `credentials_ref`, `webhook_secret_ref` (secret-manager key IDs, never the secrets), `payouts_enabled`, `contract_ref` (e.g. the signed PayU quote), `drain_until`, `version`, `maker_id`, `checker_id`, `reason`, `valid_from` | Versioned and immutable; an edit creates a version. A provider cannot be ENABLED without credentials that pass a live health probe and, for PayU, a `contract_ref`. |
| `routing_rules` | `ruleset_version`, `priority`, `match` (`method`, `product_kind`, `amount_band_min/max`, `channel?`), `targets` (ordered `[{provider, weight}]`), `fallback` (ordered providers), `status` (DRAFT → PENDING_APPROVAL → ACTIVE → SUPERSEDED), `maker_id`, `checker_id`, `reason`, `activated_at` | Exactly one ACTIVE ruleset. Rules are evaluated in priority order; the first match wins. Payout routing uses `product_kind = PAYOUT`. |
| `provider_health` | `provider`, `method`, `window_start`, `attempts`, `success_rate`, `baseline_success_rate` (7-day), `api_5xx_rate`, `p95_latency_ms`, `webhook_lag_s`, `breaker_state` (CLOSED / OPEN / HALF_OPEN), `opened_at`, `open_reason` | Rolling 10-minute windows written by the worker; the router reads the latest row through a cache. |

Every change to these tables is also written to the append-only `audit_log` (actor, before/after, reason, time).

### 3.3 Routing a new checkout

1. The checkout page shows **our** method picker (UPI, card, netbanking). The buyer's choice is the routing key.
2. The router loads the ACTIVE ruleset (cached, TTL ≤ 30 s), takes the first rule whose `match` fits (method → amount band → product kind), and drops any target that is not `ENABLED + accepting_new` or whose breaker for that method is OPEN.
3. Among the remaining targets it picks by weight. If none remain, it walks `fallback`. If nothing is available, checkout shows a friendly "payments are busy, try again in a minute" message and on-call is alerted.
4. The order's payment row is **pinned to that provider for life** (`payments.provider`, `payments.routing_ruleset_version`). The provider checkout is opened restricted to the chosen method where the provider supports it. If the buyer pays with another method anyway, the payment is accepted: routing is an optimisation, not a control.
5. A buyer who retries after a failed attempt may be routed to another provider. That creates a **new** `payments` row on the same order. Only one capture can pay the order; a second capture is auto-refunded on its own provider (§5.2).

### 3.4 Health checks and automatic failover

| Signal (per provider × method) | Breaker opens when (defaults, admin-set) |
|---|---|
| Success rate, rolling 10 min, minimum 30 attempts | ≥ 15 percentage points below the 7-day baseline |
| API 5xx rate | > 5% |
| p95 API latency | > 3 s |
| Webhook lag (capture seen by fetch, webhook not yet received) | > 10 min |
| Health probe | 3 consecutive failures |

- **Open:** new checkouts for that method skip the provider within seconds. On-call is paged with the signal values.
- **Half-open:** after a cool-off (default 5 min) the router sends a small share (default 5%) of eligible traffic. Restored after 20 consecutive successes; re-opened on any breach.
- **Bounds.** Auto-failover only moves new checkouts among providers that an admin has already ENABLED. It can never enable a provider, change credentials or touch in-flight items (§3.6). Payout failover applies only to batches **not yet submitted**.
- The admin can pin a breaker OPEN or CLOSED; a pin is a kill-switch-class action (§3.5).

### 3.5 Admin controls: one-click switch, maker-checker and the kill switch

| Action | Who | Approval | Takes effect |
|---|---|---|---|
| **One-click switch**: "make Cashfree / Razorpay / PayU primary for UPI / cards / netbanking / everything", change weights, start a provider (ENABLED, `accepting_new = true`), set the payout rail | `finance` or `admin`, step-up auth | **Maker-checker**: a second admin approves. The editor shows a preview of the resulting traffic share. | Within 30 s of approval (cache TTL). No restart, no deploy, the website keeps running (R-2). |
| **Kill switch**: "stop provider X now" (`accepting_new = false`) or "all to secondary" | Any one `finance` or `admin` user, step-up auth | One person, with a **mandatory reason**. A review task is opened at once and must be closed by a second admin **within 24 h**; unreviewed after 24 h pages the owner. The switch stays in force while under review. | Immediately (cache bypass event) |
| **Rollback** to the previous ACTIVE ruleset or config version | Any one `finance` or `admin` user | Treated as a kill-switch action: reason plus 24 h review | Immediately |
| **Drain** a provider (DRAINING) | Maker-checker | — | New orders stop; webhooks, refunds, disputes, settlements and reconciliation continue until `drain_until` (≥ 120 days) and zero open items |
| Change credentials or webhook secrets (`*_ref`) | `admin`, step-up | Maker-checker | Next request; previous secret accepted for webhooks during rotation |

Every action writes `audit_log` (actor, before/after, reason, time) and posts to the on-call channel. A quarterly **failover drill** (switch, kill, rollback, drain) runs in production with small real payments ⚖ (CA: test-payment refunds).

### 3.6 What never switches

These always finish on the **originating** provider, whatever the routing says:

- payments already created, authorised or pending;
- refunds (`refund()` is always called on `payments.provider`);
- disputes and chargebacks, including evidence submission;
- settlements and their reconciliation;
- a payout in an UNKNOWN state, which is resolved on its original rail **before** any retry anywhere else, to prevent a double payout.

A provider moved to DRAINING keeps its webhook endpoint, credentials and reconciliation job until it has no open items.

### 3.7 Readiness per provider (before ENABLED in production)

Merchant KYC and website review; each payment method enabled; offer enrolment; live and test keys in the secret manager; webhook URLs (`https://api.invitationhub.store/v1/webhooks/payments/{provider}`, and `/v1/webhooks/payouts/{provider}` for payouts), secret and IP allow-list; settlement bank verified; payout account funded and beneficiary validation tested (rails only); refund and chargeback contacts; contract tests green in sandbox; GST invoicing from the provider received; a health probe green from production.

## 4. Data model (owned by `payments`, `orders`, `promotions`, `gifts`, `commissions`, `influencers`, `payouts`, `ledger`)

The physical schema is owned by Agent 06; this section lists the entities and key fields.

| Entity | Owner | Key fields |
|---|---|---|
| `orders` | orders | `id`, `tenant_id`, `buyer_user_id`, `event_id?`, `status`, `currency`, `subtotal`, `discount`, `credit_applied`, `taxable`, `tax`, `total`, `quote_id`, `attribution_id?`, `idempotency_key` (unique per buyer), `expires_at`, `price_reference_snapshot` (jsonb, display only), `billing_state` |
| `order_items` | orders | `product_id`, `product_kind` (`TEMPLATE_LICENSE` / `PHOTO_DOWNLOAD`), `product_price_version_id`, `qty`, `line_discount`, `line_taxable`, `line_tax`, `line_total`, `promotion_version_id?`, `tax_rule_version_id` |
| `payments` | payments | `order_id`, `provider`, `routing_ruleset_version`, `provider_order_id` (unique per provider), `method`, `amount`, `currency`, `status`, `captured_at` |
| `payment_attempts` | payments | `provider`, `provider_payment_id` (unique per provider), `method`, `error_code`, `error_reason`, `raw_redacted` |
| `webhook_events` | payments | `provider`, `provider_event_id` (unique together), `event_type`, `payload_hash`, `received_at`, `processed_at`, `result`, `attempts` |
| `refunds` | payments | `payment_id`, `provider` (= the payment's), `amount`, `reason`, `status`, `provider_refund_id` (unique per provider), `requested_by`, `approved_by`, `idempotency_key` |
| `provider_configs`, `routing_rules`, `provider_health` | payments | §3.2 |
| `entitlements` | orders | `holder`, `kind` (`TEMPLATE_LICENSE` / `PHOTO_DOWNLOAD`), `scope_event_id?`, `source_order_item_id`, `status`, `valid_until` |
| `invoices`, `credit_notes` | orders | §5.10 and `TAX_AND_PAYOUT_COMPLIANCE.md` §2 |
| `host_upi_payees` | gifts | `host_user_id`, `event_id?`, `upi_id_ciphertext`, `upi_id_masked`, `verified_name`, `verified_at`, `verification_provider`, `verification_ref`, `status` (PENDING / ACTIVE / COOLING / SUPERSEDED), `cooling_until`, `previous_payee_id` |
| `shagun_ledger` | gifts | `event_id`, `guest_id?`, `display_name`, `declared_amount_paise`, `blessing?`, `anonymous`, `status` (§6), `declared_at`, `host_confirmed_at?`, `payee_id` (the UPI payee shown at the time). Nullable G2 fields kept for later ⚖. No fee, no journal. |
| `commissions` | commissions | `order_item_id`, `influencer_id`, `stream`, `agreement_version_id`, `base_paise`, `rate_bps`, `amount_paise`, `status` (§5.8), `hold_reason?` |
| `influencer_verifications`, `verification_evidence` | influencers | §5.9 |
| `payout_requests`, `payout_items`, `payout_proof_bundles`, `payout_fee_rules`, `payout_settings` (mode AUTO/MANUAL, caps, cadence) | payouts | §5.10 |
| Ledger | ledger | `LEDGER.md` |

## 5. Flows

### 5.1 Pricing quote (template or photo download)

```mermaid
sequenceDiagram
  autonumber
  participant C as Browser (invitationhub.store)
  participant API as apps/api
  participant PR as promotions
  participant AT as attribution
  participant OR as orders
  C->>API: POST /v1/quotes {items[], code?, applyCredit?} (session)
  API->>OR: buildQuote(actor, items)
  OR->>OR: resolve active product_price version per item and scope (region, language)
  OR->>AT: resolveAttribution(session, account, code?)  (BR-21..23)
  OR->>PR: evaluate(campaigns, code, buyer, items)  (PRICING §2)
  PR-->>OR: applied promotion versions + per-line discounts
  OR->>OR: host reward credit (if chosen), tax by tax_rule version, rounding (BR-04)
  OR-->>API: quote {lines, totals, referencePrice30d, expiresAt=+30m, quoteId}
  API-->>C: 200 quote (display only, no client math)
```

- A quote is stored server-side with `expires_at` (BR-05). Later steps use `quote_id`, never client-supplied amounts.

### 5.2 Purchase: order → routed checkout → capture → entitlement

```mermaid
sequenceDiagram
  autonumber
  participant C as Browser
  participant API as apps/api
  participant RT as payments.router
  participant DB as Postgres
  participant P as Provider P (pinned)
  participant W as apps/worker
  C->>API: POST /v1/orders {quoteId, method} + Idempotency-Key
  API->>DB: tx: re-validate quote + promotions (BR-14), reserve redemption (BR-11), order PENDING_PAYMENT
  API->>RT: route(method, productKind, amount)  (§3.3)
  RT-->>API: provider P + ruleset version
  API->>P: createOrder(amount=order.total, orderRef, method, idempotencyKey)
  P-->>API: provider_order_id
  API->>DB: insert payments(CREATED, provider=P, provider_order_id)
  API-->>C: checkoutParams (amount echoed for display only)
  C->>P: provider checkout (UPI / card / netbanking)
  C->>API: POST /v1/orders/{orderId}/checkout-result {provider callback}
  API->>P: confirmCheckout + fetchPayment  -> status, amount, currency, order ref
  alt captured && amount, currency and order match
    API->>DB: tx: applyCapture -> payment CAPTURED, order PAID, journals (J-01, J-02 if attributed), invoice number, entitlement GRANTED, redemption CONSUMED, outbox(order.paid)
  else not captured / mismatch
    API->>DB: record attempt; order stays PENDING_PAYMENT (mismatch -> quarantine + finance alert)
  end
  P-->>API: webhook (async; may arrive first or twice)
  API->>DB: insert webhook_events (unique provider, provider_event_id) -> enqueue
  W->>DB: same idempotent applyCapture (no-op if already PAID)
```

Rules:

- `confirm` and the webhook share **one** function, `applyCapture(provider, providerPaymentId)`. Whichever runs first wins; the second is a no-op.
- **Capture policy.** Auto-capture. An authorised payment that is not captured within the provider window is left for the provider to auto-refund, and reconciled.
- **Duplicate payment** for an already-PAID order (two captures, possibly on two providers after a retry): the second is auto-refunded **on its own provider** and flagged to finance (BR-07). The entitlement is granted once.
- **Expiry.** An unpaid order at `expires_at` becomes EXPIRED and its redemption is released. A late capture on an EXPIRED order re-opens it to PAID if the quote amounts still match; otherwise it is auto-refunded and finance is alerted.
- **Entitlement grant, invoice number and commission accrual** happen only inside `applyCapture`. There is no other code path.

### 5.3 Webhook processing

One endpoint per provider, served only on the webhook host: `https://api.invitationhub.store/v1/webhooks/payments/{provider}`, where `{provider}` is `cashfree`, `razorpay` or `payu`.

```mermaid
flowchart LR
  A[POST /v1/webhooks/payments/:provider] --> B{provider ENABLED or DRAINING, and signature valid on raw body?}
  B -- no --> X[401, log + alert on spike]
  B -- yes --> C[INSERT webhook_events ON CONFLICT provider, provider_event_id DO NOTHING]
  C --> D[200 within 2 s]
  C --> E[enqueue webhooks queue]
  E --> F[worker: adapter normalises -> load entity by provider + provider id]
  F --> G{rank new > rank current?}
  G -- no --> H[processed: ignored_out_of_order]
  G -- yes --> I[cross-check amount + currency + linkage + provider pin]
  I -- mismatch --> Q[quarantine + finance task, no state change]
  I -- ok --> J[tx: transition + journal + outbox; processed_at]
```

| Normalised event family | Handling |
|---|---|
| `payment.authorized` | Recorded only |
| `payment.captured` / `order.paid` | `applyCapture` |
| `payment.failed` | Records the attempt; feeds `provider_health`. The order stays PENDING until it expires. |
| `refund.processed` / `refund.failed` | `applyRefundState` |
| `dispute.*` | `applyDispute`: holds related commissions; dispute journals (J-13*) |
| `payout.processed` / `payout.failed` / `payout.reversed` | `applyPayoutState` |
| `settlement.*` | Feeds reconciliation (§5.11) |

- An event whose provider differs from the entity's pinned provider is quarantined, never applied.
- Unknown event types are stored and acknowledged, never failed.
- **DLQ.** After 8 failed processing attempts the event goes to the dead-letter queue, alerts on-call and appears in the finance console.

### 5.4 Refunds

```mermaid
sequenceDiagram
  autonumber
  participant S as Support/Finance (admin.)
  participant API as apps/api
  participant DB as Postgres
  participant P as Original provider (payments.provider)
  S->>API: POST /v1/admin/refunds {paymentId, amount, reason} + Idempotency-Key (step-up)
  API->>DB: check Σ(processed+pending)+amount <= captured; refund policy version
  API->>DB: refund REQUESTED; above threshold -> second approver (maker-checker)
  S->>API: approve (different user)
  API->>P: refund(payment, amount, idempotencyKey)   (never re-routed)
  P-->>API: provider_refund_id
  API->>DB: tx: refund PROCESSING, J-04, entitlement REVOKED (BR-08), commission J-05/J-05b, redemption restore (BR-16), outbox
  P-->>API: webhook refund.processed / refund.failed
  API->>DB: tx: PROCESSED (J-04b, credit note issued) | FAILED (J-04c reversal, finance task)
```

- **Refund policy default:** a template purchase is refundable within **7 days if no guest link was sent** (A-09). The window and conditions are an admin setting, versioned, and cannot go below legal minimums ⚖ (L-PAY-07). Photo-download refunds follow the same versioned policy table.
- A self-service refund that meets the policy (template, no link sent, inside the window) needs no human approval; everything else goes through the admin flow above.
- Partial refunds are allowed, with proportional reversals (`LEDGER.md` J-04).
- If the provider can no longer refund (provider age limit), the refund is paid as a manual bank payout (`purpose = refund`), maker-checker approved (J-16).

### 5.5 Shagun: direct UPI from guest to host (launch)

The platform never touches the money, charges nothing on it and posts no journal (OD-04).

```mermaid
sequenceDiagram
  autonumber
  participant G as Guest (WhatsApp / IG / FB in-app browser)
  participant WEB as invite.invitationhub.store
  participant API as apps/api
  participant UPI as Guest's UPI app
  participant H as Host dashboard
  G->>WEB: tap "Send shagun"
  WEB->>API: GET /v1/guest/{token}/shagun -> {enabled, verifiedName, upiIdMasked, presets, qr}
  Note over API: enabled only if event PUBLISHED, payee ACTIVE (verified, not cooling), event past gifting cool-down, event not stopped by admin
  WEB-->>G: "Goes to: <verified name>, verified" + "Pay with UPI app" (intent) + QR + "Copy UPI ID" + disclaimer
  G->>UPI: scan QR (another phone) or paste UPI ID; pays bank-to-bank
  G->>WEB: optional "I've sent shagun" {amount, blessing, displayName?, anonymous}
  WEB->>API: POST /v1/guest/{token}/shagun (Turnstile, soft limits)
  API-->>WEB: shagun_ledger row DECLARED; post_gift_cta hook (growth)
  H->>API: host marks "received" / "not received" -> HOST_CONFIRMED | DISPUTED_BY_HOST
```

Rules:

- **UPI intent button with QR and "Copy UPI ID" fallback (OD-04a).** NPCI OC-76A requires payer apps to decline P2P intent initiation (`GATEWAY_RESEARCH.md` §A.3), so the `upi://pay` intent is expected to fail in most apps; after a failed or abandoned intent the sheet shows the QR and the copy button. Every step emits analytics events (`shagun_intent_clicked`, `shagun_app_opened`, `shagun_intent_failed` (guest taps "payment did not work"), `shagun_qr_shown`, `shagun_copy_clicked`, `shagun_declared` with `method`), and the admin panel reports intent failure rates per OS, app and in-app browser. An admin toggle (`gifts.upi_intent_button`, live setting) hides the button without a deploy (R-1). ⚖ confirm the circular on npci.org.in before build. The QR is generated server-side from the stored, verified UPI ID; all parameters are URL-encoded. The note field carries a short reference so the host can match the payment, never guest PII.
- **Verified payee name.** When the host registers a UPI ID, `gifts` calls `validateAccount` on a payout rail (UPI ID lookup) and stores the returned holder name. Guests see "goes to: <name>, verified". A mismatch between that name and the host's account name or the names on the invitation **raises the risk score** (ADR-019); it does not block a genuine host.
- **UPI ID change** needs step-up re-authentication, then a **24 h cooling period** with alerts on every host channel and a one-click "this wasn't me" cancel. The previous verified UPI ID stays in effect until the period ends (BR-49).
- **Gifting cool-down** on new events (default set by admin) before the shagun panel appears. Invitation links themselves are never delayed.
- **Records are declarations.** The shagun ledger shows "declared" and "host-confirmed" totals separately, and never shows a declared amount as received or verified (BR-45). Amounts are never public.
- **Guest disclaimer** (wording ⚖, L-PAY-09): "Shagun goes directly to the host's UPI account. InvitationHub does not receive, hold or refund it. Check the name above before you pay."
- **Children's events:** the payee must be the adult host (BR-48); the host attests this.
- **Platform revenue from shagun: none.** There is no gifting fee, no guest fee and no commission at launch, so shagun never creates influencer commission.

### 5.6 Gift earning methods (G2 and the guest-fee variant): deferred ⚖

- **Status:** deferred until after scale, with counsel (ADR-007 A3). Nothing is built at launch: no split-settlement adapter, no gift checkout, no gift fee rules, no gift journals.
- **Kept for later:** nullable G2 fields on `shagun_ledger`; the research in `GATEWAY_RESEARCH.md` §E.2-E.3, §F.5 and §G; legal questions L-PAY-01 and L-PAY-03.
- **If revived:** a new owner decision and counsel sign-off first, then an ADR-007 amendment. OD-09's additive influencer cut would then apply to the platform's gift fee.

### 5.7 Photo-download purchase

- The buyer buys a `PHOTO_DOWNLOAD` product (single photo, pack or bundle) through flow 5.2. The platform is the principal seller and keeps 100% of the revenue less any influencer commission (OD-07). Uploaders' licence terms are a counsel item ⚖ (L-PAY-08).
- There is no royalty, no owner share and no per-uploader computation.
- Photos only at launch; video downloads stay behind a flag (OD-13).

### 5.8 Influencer commission lifecycle (both streams)

Commission applies to template purchases **and** photo downloads, only when the buying host was referred through an influencer link, referral, coupon or promo code (OD-09). Otherwise 100% goes to the platform.

```mermaid
stateDiagram-v2
  [*] --> PENDING: applyCapture with attribution (agreement version frozen, J-02)
  PENDING --> HELD: fraud signal (BR-33) / dispute opened
  HELD --> PENDING: review cleared
  PENDING --> REVERSED: refund/chargeback before approval (J-05)
  PENDING --> APPROVED: refund window elapsed and no open dispute (J-08)
  APPROVED --> PAYABLE: influencer verification AUTO_APPROVED or APPROVED
  PAYABLE --> RESERVED: included in a payout item
  RESERVED --> PAYABLE: payout rejected / failed
  RESERVED --> PAID: payout.processed
  APPROVED --> ADJUSTED: refund after approval (J-05b)
  PAID --> ADJUSTED: refund/chargeback after payout -> negative adjustment against future earnings
```

- **Accrual at capture.** The commission row and its journal (J-02) are written inside `applyCapture`, from the first referred sale, before the influencer has done any verification.
- **Base and rate.** Base = net amount paid excluding GST (BR-26), after discounts and host reward credit. Rates are versioned per influencer, template and campaign; precedence is campaign > template > influencer default > platform default (BR-25). The amount is floored to the paisa and the agreement version is stored (BR-31).
- **Checks before creation.** Self-referral and shared-instrument checks (BR-24). A failed check creates no commission and writes a risk signal.

### 5.9 Influencer verification, just in time (L-12, ADR-020)

Signup is instant and asks for no KYC: the influencer logs in (email or Facebook) and immediately receives a promo code, a referral link and a QR. Verification happens only when it is needed.

```mermaid
sequenceDiagram
  autonumber
  participant I as Influencer (partners.invitationhub.site)
  participant API as apps/api (influencers)
  participant R as Payout rail / verification API
  participant A as Admin (Mismatch tab)
  I->>API: first payout request (trigger is an admin setting)
  API-->>I: verification needed: PAN + bank account OR UPI ID (MFA session)
  I->>API: submit PAN, account
  API->>R: verifyPan(pan) -> name on PAN
  API->>R: validateAccount(account) -> holder name (penny drop / UPI ID lookup)
  API->>API: name-match score PAN vs bank; duplicate PAN/bank (keyed hash); self-referral; risk score
  alt names match (score >= threshold) and every fraud check passes
    API->>API: status AUTO_APPROVED; commissions APPROVED -> PAYABLE
  else any mismatch or failed check
    API->>A: status MISMATCH -> Mismatch tab (signup + verification details)
    A->>API: APPROVED or REJECTED (reason, step-up), after contacting the influencer
  end
  API->>API: evidence (results, provider reference IDs, timestamps) stored encrypted
```

- **Statuses** (`influencer_verifications.status`): `NOT_REQUIRED` (no payout yet), `PENDING`, `AUTO_APPROVED`, `MISMATCH`, `APPROVED`, `REJECTED`.
- **Mismatch tab** shows: signup details (login method, email, optional social handles, signup time, promo code, referral volume) and verification details (masked PAN, name on PAN, holder name on account, match score, duplicate hits, self-referral hits, risk score, evidence references). Access needs the `finance` or `risk` role, a reason, and is audit-logged.
- **Data handling** (`DATA_GOVERNANCE.md` §10): PAN stored as a keyed hash (duplicate detection), a masked form (display) and a ciphertext (TDS returns only); bank and UPI details as rail beneficiary tokens plus a masked form; evidence encrypted.
- **Changing bank or UPI details** later needs step-up, triggers re-verification and a 72 h payout freeze, and notifies the previous contact channels.
- Name-match threshold, trigger point and check list are admin settings (R-1).

### 5.10 Payouts: AUTO / MANUAL mode, proof bundle and payout fee (OD-09a, L-13)

```mermaid
sequenceDiagram
  autonumber
  participant I as Influencer
  participant API as apps/api (payouts)
  participant CK as Automated checks
  participant A as Admin (finance)
  participant RL as Payout rail (Cashfree Payouts; RazorpayX fallback)
  I->>API: payout request (or scheduled cycle) >= minimum (BR-34), one open request (BR-35)
  API->>API: tx: request REQUESTED, commissions RESERVED, J-09
  API->>CK: run checks per commission and per payee
  CK-->>API: results -> proof bundle (immutable, SHA-256 hash)
  alt mode = AUTO and every check passes and amount within AUTO caps
    API->>API: APPROVED (system, bundle hash recorded)
  else mode = MANUAL, or any check failed, or over cap
    API->>A: manual queue with proof bundle
    A->>API: approve / reject with reason (maker-checker above threshold, BR-37)
  end
  API->>API: TDS per tax_rule version + FY cumulative; fee per payout_fee_rules version; net = gross - TDS - fee
  API->>RL: createPayout(net, beneficiary, idempotencyKey = payout_item.id)
  RL-->>API: payout.processed (UTR) | failed | reversed
  API->>API: tx: PAID + J-10 (fee recovery line) | FAILED -> release reservation (J-10b)
```

**Automated checks** (each recorded in the bundle with its result and inputs):

| Check | Passes when |
|---|---|
| Payment captured and reconciled | Each commission's payment is CAPTURED and matched to a provider **settlement** in reconciliation (§5.11) |
| Refund window passed | Now > capture + refund window of the policy version used |
| No chargeback | No open or lost dispute on any included payment |
| Attribution valid | Attribution evidence (touch type, code or link, time, window) is consistent; no override conflict |
| Fraud checks | No self-referral, shared instrument, duplicate PAN/bank, or open risk case above threshold |
| PAN and bank verified | Verification `AUTO_APPROVED` or `APPROVED`, details unchanged since, no active 72 h freeze |
| TDS computed | TDS at the configured rate (default 2%, ⚖) with FY cumulative and threshold catch-up |
| Fee applied | Payout fee from the active `payout_fee_rules` version; net > 0 |

**Proof bundle** (`payout_proof_bundles`): commission IDs, order and invoice numbers, provider payment and settlement IDs, refund-window end times, dispute status, attribution evidence, check results with timestamps, verification status and evidence references (masked), TDS computation and rule version, fee rule version, gross, TDS, fee and net amounts, the mode used, and a SHA-256 hash. It is immutable; J-10 stores its ID and hash. The admin can open it, follow each provider ID to the provider dashboard to **cross-verify**, and export it as PDF.

**Modes:**

- **AUTO**: pays without human approval only when every check passes and the amount is within the admin-set per-payout and daily platform caps. Anything else goes to the manual queue.
- **MANUAL**: every payout waits for admin approval of its bundle; maker-checker above the threshold (BR-37).
- Switching mode is a maker-checker action, audit-logged. In a payment incident the first containment step is MANUAL mode (`INCIDENT_RESPONSE.md` §5).

**Payout fee (L-13):** the rail's transfer fee (published rail prices run ₹3-15, `GATEWAY_RESEARCH.md` §B.2 and §F.2; L-13 assumed ₹3-5; the actual value comes from `payout_fee_rules`, versioned by rail, mode and amount band) is **deducted from the influencer's payout** and shown as its own line on the statement. The admin can change or zero it. Journals: J-10 (recovery line) and J-18 (fee charged by the rail), `LEDGER.md` §3. GST and TDS treatment of the recovery ⚖ (L-TAX-10).

**Rails:** payout routing uses `routing_rules` with `product_kind = PAYOUT`: Cashfree Payouts primary, RazorpayX fallback. Beneficiaries are registered lazily on whichever rail pays. A payout in an UNKNOWN state is resolved on its original rail before any retry (§3.6).

### 5.11 Reconciliation (per provider)

The `reconciliation` queue runs daily at 02:00 IST per provider (ENABLED or DRAINING), plus on demand.

1. Pull payments, refunds, settlements, disputes and payouts for D-1 from each provider, with a 3-day overlap.
2. Match each item to `payments`, `refunds` or `payout_items` by `(provider, provider_ref)`, then compare amount, currency and status.
3. Match each settlement to the movement of that provider's `GATEWAY_CLEARING` account; fees go to `GATEWAY_FEES_EXPENSE` (J-03). Payout-rail statements are matched to that rail's `BANK_PAYOUTS` account and fees (J-18).
4. Classify every exception and open a finance task. **Nothing is auto-corrected.** Types: missing internally, missing at the provider, amount mismatch, status mismatch, orphan webhook, provider-pin mismatch.
5. Mark matched captures as **reconciled**; payout checks (§5.10) read this flag.
6. Publish a per-provider report. Alert if unresolved exceptions are older than 2 days or exceed an amount threshold.

### 5.12 Automatic GST invoices

- The invoice number is allocated **inside `applyCapture`** from a gap-free sequence per (financial year, series), so every paid order has exactly one invoice.
- The worker renders the PDF, stores it in the private bucket, emails it and shows it in the dashboard within minutes. No human step.
- Refunds and lost disputes issue credit notes automatically, linked to the original invoice.
- Fields, place of supply and exports: `TAX_AND_PAYOUT_COMPLIANCE.md` §2.

## 6. State machines (summary)

| Entity | States (forward-only) | Terminal |
|---|---|---|
| Order | DRAFT → PENDING_PAYMENT → PAID → PART_REFUNDED → REFUNDED; PENDING_PAYMENT → CANCELLED / EXPIRED (EXPIRED → PAID only via the late-capture rule) | REFUNDED, CANCELLED |
| Payment | CREATED → AUTHORIZED → CAPTURED → PART_REFUNDED → REFUNDED; CREATED/AUTHORIZED → FAILED; CAPTURED → DISPUTED → (WON → CAPTURED \| LOST) | REFUNDED, FAILED, LOST |
| Refund | REQUESTED → APPROVED → PROCESSING → PROCESSED \| FAILED; REQUESTED → REJECTED | PROCESSED, FAILED, REJECTED |
| Commission | §5.8 | PAID (+ adjustments), REVERSED |
| InfluencerVerification | NOT_REQUIRED → PENDING → AUTO_APPROVED \| MISMATCH; MISMATCH → APPROVED \| REJECTED; any approved → PENDING on bank/UPI change | REJECTED (re-submission opens a new row) |
| PayoutRequest | REQUESTED → CHECKING → APPROVED (AUTO) \| MANUAL_REVIEW → APPROVED \| REJECTED; APPROVED → PROCESSING → PAID \| FAILED \| UNKNOWN; UNKNOWN → PAID \| FAILED (resolved on the original rail) | PAID, FAILED, REJECTED |
| Shagun record | INITIATED → DECLARED → HOST_CONFIRMED \| DISPUTED_BY_HOST; INITIATED → ABANDONED (24 h) | HOST_CONFIRMED, DISPUTED_BY_HOST, ABANDONED |
| UPI payee | PENDING → ACTIVE; ACTIVE → (change requested) new payee COOLING → ACTIVE, old → SUPERSEDED; COOLING → CANCELLED (host "this wasn't me") | SUPERSEDED, CANCELLED |
| Provider config | DISABLED → ENABLED → DRAINING → RETIRED; ENABLED ↔ accepting_new on/off | RETIRED |

Transitions go through the kernel `transition(entity, to, cause)` helper, which rejects illegal moves and writes an audit row.

## 7. Production-safety rules (release gate items)

1. Config validation fails closed: in production every ENABLED provider needs live credentials, a webhook secret and a passing health probe. `SANDBOX` is impossible.
2. No endpoint marks an order PAID, grants an entitlement or issues an invoice except `applyCapture`. A test asserts this by scanning call sites.
3. Every money mutation endpoint requires `Idempotency-Key`. The key store is retained for 7 days.
4. Admin money actions need step-up authentication and an audit entry with a reason. Routing changes, provider changes, payout-mode changes and over-threshold refunds or payouts need maker-checker. The kill switch is one person plus a 24 h review.
5. **Kill switches** (ADR-012): `payments.checkout`, `payments.provider.<id>.accepting_new`, `payments.routing.all_to_secondary`, `gifts.shagun_panel`, `payouts.create`, `payouts.auto_mode`, `refunds.create`. Turning one off shows a friendly message and preserves all state.
6. Money and rules code needs at least 95% branch coverage, plus property tests (Σ splits = gross; Σ DR = Σ CR; net payout = gross − TDS − fee ≥ 0).
7. A sandbox end-to-end suite in CI runs **against every adapter** and covers: capture before and after the webhook; duplicate and out-of-order webhooks; amount mismatch; expired-order late capture; double payment across two providers; partial and full refunds on the original provider after a routing switch; dispute won and lost; payout failure, reversal and UNKNOWN resolution; auto-failover open, half-open and close; kill switch and rollback.
8. A test asserts that no ledger journal is ever sourced from a shagun record and that no royalty journal type exists.
