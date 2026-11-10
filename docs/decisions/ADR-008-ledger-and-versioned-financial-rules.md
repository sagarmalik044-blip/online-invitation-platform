# ADR-008: Ledger and versioned financial rules

- Status: **Accepted** (baseline v1.0, 2026-11-10). Read together with its amendments, which take precedence over the original text.
- Date: 2026-11-08
- Deciders: Agent 08, Agent 06, Agent 02, Agent 00

## Context

- The requirements call for:
  - immutable financial ledger records;
  - versioned commission rules, where historical transactions keep their original agreement;
  - configurable revenue shares;
  - idempotent, auditable transactions;
  - reconciliation.

## Decision

1. **Double-entry, append-only ledger** in PostgreSQL:
   - `ledger_accounts` (code + owner);
   - `ledger_journals` (type, source reference, unique idempotency key);
   - `ledger_entries` (journal, account, DR or CR, amount in paise > 0).

   Rules:
   - Σ DR = Σ CR per journal and currency, enforced by a deferred constraint trigger.
   - UPDATE and DELETE are revoked by trigger and by database grants. Corrections are reversing journals.
   - Balances are derived (materialised per account per day for reporting), never stored as the source of truth.
2. **Chart of accounts** (initial; detail in `docs/payments/LEDGER.md`):
   - `GATEWAY_CLEARING`
   - `PLATFORM_REVENUE:templates`, `PLATFORM_REVENUE:entitlements`, `PLATFORM_REVENUE:media`
   - `GST_OUTPUT_PAYABLE`
   - `GATEWAY_FEES_EXPENSE`
   - `INFLUENCER_PAYABLE:{id}`
- ~~`ROYALTY_PAYABLE:{owner}`~~ (withdrawn, Amendment 2)
   - `TDS_PAYABLE`
   - `REFUNDS_CLEARING`
   - `BANK:current`
   - `GIFT_COMMISSION_REVENUE` (G2 only)
3. **Money types.**
   - Amounts are `bigint` paise with a currency column.
   - Rates are integer basis points (0-10000).
   - A single kernel `money` helper. No floats anywhere.
   - Splits: payee shares are floored and the remainder goes to the platform. A property test asserts Σ splits = gross.
4. **Versioned business configuration.** These tables hold immutable versions with validity windows and no overlaps per scope:
   - `product_prices`
   - `promotions`
   - `revenue_share_rules` (owner bps + platform bps = 10000)
   - `commission_agreements` (precedence campaign > template > default; base = net of discount and GST, proposed)
   - `tax_rules` (GST and TDS sections, rates, thresholds)

   Every order, order item and commission row (royalty and gift rows are withdrawn at launch, Amendments 2-3) stores the **version IDs** it used, plus the computed amounts as a snapshot.
5. **Price history.** Every price version is retained. The storefront's "original price" reference is the **lowest price in the preceding 30 days**, as required by the Consumer Protection (E-Commerce) Amendment Rules 2026 (from 1 Jan 2027; confirm the exact text with counsel).
6. **State machines** (kernel helper, transitions only forward and audited):

| Entity | States |
|---|---|
| Order | DRAFT → PENDING_PAYMENT → PAID → PART_REFUNDED / REFUNDED, or CANCELLED / EXPIRED |
| Payment | CREATED → AUTHORIZED → CAPTURED → REFUNDED, or FAILED |
| Refund | REQUESTED → APPROVED → PROCESSING → PROCESSED / FAILED |
| Commission | PENDING → APPROVED → PAYABLE → PAID, or REVERSED (+ adjustments) |
| PayoutRequest | REQUESTED → APPROVED / REJECTED → PROCESSING → PAID / FAILED |

7. **Atomicity.** Each money event (capture, refund, commission approval, payout) is processed in **one database transaction**:
   - state change;
   - ledger journal;
   - entitlement or adjustment;
   - outbox row.

   It is keyed by the provider event ID or an idempotency key, so retries are no-ops.
8. **Reconciliation.** A daily worker job matches ledger journals against provider payments, refunds, settlements and payouts by provider ID and amount. Mismatches open finance tasks. Nothing is auto-corrected.
9. **Admin changes** to any financial configuration:
   - require the `finance` or `marketing` role, according to type;
   - require a reason;
   - are audit-logged;
   - take effect only for transactions created after `valid_from`.

## Consequences

- Reports such as revenue, payables and TDS are queries over the ledger, so they reconcile by construction.
- A small ledger library with property-based tests is a Phase 5 foundation item owned by Agent 08.

## Amendment 1 (T-020 review, 2026-11-08)

Rule tables are split so that no two money modules share one:

| Table | Owned by |
|---|---|
| `tax_rules_gst` | orders |
| `tax_rules_tds` | payouts |
| `gift_fee_rules` | gifts (G1 flat fee, G2 bps) |
| `revenue_share_rules` | media-sales |
| `commission_agreements` | commissions |

The quote contract returns the server-computed `referencePrice` (the lowest price in the preceding 30 days) next to the current price.

## Amendment 2: owner money model (2026-11-09/10)

- **Revenue at launch:** template sales and photo downloads only.
- **Royalties and the media-owner share are removed** (OD-07): the accounts `ROYALTY_PAYABLE:*` and the royalty TDS journals are withdrawn, and `revenue_share_rules` no longer has an owner share.
- **Gifts:** at launch, no gift journals exist, because gift money never touches the platform (OD-04). The shagun ledger is a record only, not part of double-entry accounting.
- **Influencer commission** accrues at capture for referred hosts only. The payout transfer fee is deducted from the influencer's payout, with its own journal.
- **Pricing toolkit** rules are versioned like prices. The strike-through reference is the lowest real price in the previous 30 days.

## Amendment 3: dormant structures (2026-11-10)

The chart of accounts in the main text is superseded where it conflicts with Amendment 2. The accounts `ROYALTY_PAYABLE:*`, `GIFT_COMMISSION_REVENUE` and gift journals are not created at launch. `gift_fee_rules` stays dormant: no version can be activated until the owner introduces gift revenue with counsel. The authoritative journal set is `docs/payments/LEDGER.md` v0.2.
