# T-006 Commerce, AI and Legacy Audit

> **Out of scope (ADR-017, 2026-11-09).** This audit describes the pre-existing Katha app, which the owner ruled out of scope. It is kept as a historical record of the investigation only. Nothing in it is a requirement, a design input or a task for this project.


Agents 07 + 08. Date: 2026-11-08. Read-only audit of the existing Katha code and the `legacy/` prototype. Tests run: `tests/ai.test.ts`, `tests/razorpay.test.ts`, `tests/plans.test.ts`, 15/15 pass.

## 1. What the current app sells

The app sells one-time **per-event plan upgrades**. There are no template purchases: the 8 templates are free and have no price field.

| Plan | Price | Guests |
|---|---|---|
| FREE | ₹0 | 25 |
| UTSAV | ₹1,999 | 300 |
| ATELIER | ₹4,999 | 3,000 |

## 2. Critical findings

| # | Severity | Finding | Reference |
|---|---|---|---|
| C-1 | Critical (compliance) | **Gift money settles 100% into the platform's own Razorpay merchant account.** There is no Route, no linked accounts, no transfers, no host KYC and no payout. The host dashboard shows the gross amount as if the host had received it. This is the "informal wallet / pooled collection" pattern the requirements forbid, and a likely RBI payment-aggregator problem. | `lib/razorpay.ts:48-60`, `app/api/gifts/checkout`, `app/dashboard/events/[id]/page.tsx:61,195` |
| C-2 | High | **Unsafe production default.** If `DEMO_MODE` is unset, the app is in demo mode, every order is a DEMO order, and `/api/payments/verify` activates paid plans for free. | `lib/env.ts:8,32-38`, `app/api/payments/verify/route.ts:35-43` |
| C-3 | High | Verify and webhook set `event.plan = order.plan` with no rank check. Paying an older or cheaper order downgrades the event. | `checkout/route.ts:25`, `verify:45-46`, `webhook:44-46` |
| C-4 | Medium | Idempotency is a read-then-update status guard only. There is no transaction around the order and event updates, and no stored webhook event IDs. | `verify:19-46`, `webhook:37-72` |
| C-5 | Medium | The webhook handles only `payment.captured` and `order.paid`. Failed, refund and dispute events are ignored. There is no amount or currency cross-check. | `webhooks/razorpay`, `razorpay.ts:28-30` |
| C-6 | Medium | Gift commission: `PLATFORM_GIFT_CUT_PCT` from env feeds `splitGift`, but nothing calls it. The guest UI hardcodes "5% platform fee". No fee is computed or stored. | `lib/env.ts:18`, `lib/razorpay.ts:104-111`, `components/invite/gift-panel.tsx:178` |
| C-7 | Medium | Prices are hardcoded twice in `lib/plans.ts` (lines 49, 66 and 93-97). | `lib/plans.ts` |
| C-8 | Medium | **CSV formula injection** in guest export: `csvEscape` does not neutralise a leading `= + - @`, and guest names can come from public RSVPs. | `lib/utils.ts:53-57`, `guests-workspace.tsx:417-444` |
| C-9 | Medium | Guest import: count-then-create plan-limit check outside a transaction (concurrent imports can exceed the limit); sequential creates without a transaction (partial imports); no dedupe and no unique `(eventId, phone)`. | `app/api/events/[id]/guests/route.ts:100-148` |
| C-10 | Low | Phone normalisation is heuristic: anything else becomes `+<digits>`, there is no libphonenumber, and `optionalPhone` has no regex. | `lib/slug.ts:50-56`, `lib/validation.ts:10-15` |
| C-11 | Medium | **Migration drift.** The only migration contains the legacy schema, not Katha's. The app relies on `prisma db push`. | `prisma/migrations/20260924085950_init/migration.sql` |
| C-12 | n/a | None of these exist: refunds, a ledger, reconciliation, GST invoices. | n/a |

## 3. AI today

- It extracts **event details** only (title, type, hosts, date, venue, message) from pasted text or a single image. There is **no guest extraction**, and no CSV, XLSX or PDF input.
- It calls OpenAI over raw fetch, with no provider abstraction. The AI confidence is hardcoded to `high`. There is no zod schema on the output, and `startsAt` is not validated.
- Prompt-injection exposure is low: the user only injects into their own form, and there are no tools or writes. User text is interpolated into the prompt without delimiters, though.
- PII goes to the provider with no notice in the dialog.
- Human review exists: the result fills the editable form, and nothing is written to the database.
- The offline parser:
  - assumes IST and DD/MM dates;
  - only recognises capitalised ASCII names, so it fails on Devanagari and lowercase Hinglish;
  - knows only 26 cities;
  - silently ignores an uploaded image in demo mode.
- `legacy/src/ai/engine.ts` has an `LLMAdapter` interface worth reusing as a design reference.

## 4. Legacy prototype verdict

| Item | Verdict |
|---|---|
| Legacy schema (Template price, Coupon, separate TemplateSaleLedger / GiftLedger, InfluencerProfile, Payout) | **Design input only.** The ledgers are mutable summary rows, not double-entry; the commission is a mutable Int with no versioning; the coupon usage count is racy. |
| `commission.ts` rule "influencer commission only on template sales; gifts carry a platform-only fee" | **Keep the rule**, rewrite the code (the 5% is hardcoded, NaN is unguarded, commission is on gross). |
| `checkout/quote` route | Reject: it trusts client-supplied price and commission. |
| Feature flags plugin (`flags.ts`) | Reject as code: it fails open and has no targeting. The `onOrderPaid` / `onGiftReceived` hook idea is a good shape for domain events. |
| Currency conversion | Reject: hardcoded FX. Use per-currency price lists. |
| Admin and influencer pages | Static mocks; UX notes only. |

## 5. Proposed commerce domain model (input to Agent 06 and the payments architecture)

Global invariants:

- **Money:** integer paise plus currency, rates in basis points. No floats.
- **Splits:** payee shares are floored and the remainder goes to the platform. Σ splits = gross.
- **Pricing:** prices, discounts and commissions are resolved server-side from versioned database rules and snapshotted onto the order.
- **Ledger:** append-only (database trigger blocks UPDATE/DELETE). Corrections are reversing journals.
- **Uniqueness and idempotency:** every external provider ID is unique, and every webhook event ID is stored. Every mutating money endpoint takes an idempotency key.
- **Separation:** gifts never produce influencer commission. AI modules have no write path to commerce tables.

Entities:

- **Pricing:** Product, ProductPrice (versioned).
- **Discounts:** Promotion, Coupon, Redemption (reserve, consume, release).
- **Orders and payments:** Order, OrderItem, Payment, PaymentAttempt, WebhookEvent, Refund.
- **Ledger:** LedgerAccount, Journal, Entry (double-entry).
- **Gifts and media:** Gift (fee rule version, linked account, transfer ID), MediaDownloadPurchase, RevenueShareRule (versioned, bps sum 10000).
- **Influencers:** Influencer (KYC and TDS status), ReferralLink, Attribution (one per order, frozen), CommissionAgreement (versioned; precedence campaign > template > default), Commission + CommissionAdjustment.
- **Payouts:** PayoutRequest, Payout, PayoutItem. Maker-checker rule: the requester cannot also approve. A commission belongs to at most one non-failed payout.

The full field list is carried into `docs/payments/` and `docs/database/`.
