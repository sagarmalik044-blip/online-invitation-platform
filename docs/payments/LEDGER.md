# Ledger

| Field | Value |
|---|---|
| Owner | Agent 08; physical schema by Agent 06 |
| Status | DRAFT v0.1 (proposed) |
| Decision | ADR-008 |

⚖ means the accounting treatment must be confirmed by the CA before go-live. These are the platform's operational books; statutory books may live in an accounting system fed from this ledger.

## 1. Structure

```
ledger_accounts (id, code, type ASSET|LIABILITY|REVENUE|CONTRA_REVENUE|EXPENSE, owner_type?, owner_id?, currency, created_at)
   unique (code, owner_type, owner_id, currency)
ledger_journals (id, type, source_type, source_id, idempotency_key UNIQUE, occurred_at, posted_at,
                 reverses_journal_id?, rule_versions jsonb /* price, promo, tax, share, agreement ids */, memo)
ledger_entries  (id, journal_id, account_id, direction DR|CR, amount_paise bigint CHECK (amount_paise > 0), currency)
```

- **Balanced:** a deferred constraint trigger checks Σ DR = Σ CR per journal per currency at commit.
- **Immutable:** UPDATE and DELETE on `ledger_*` are revoked from the application role and blocked by trigger. A correction is a new journal with `reverses_journal_id` set.
- **Idempotent:** `idempotency_key = <journal type>:<source id>[:<sub id>]`. Posting twice is a no-op that returns the existing journal.
- **Derived balances:** `account_balances_daily` is a materialised rollup used for reporting. The entries are always the source of truth.
- **Normal balance:** assets and expenses are debit-normal; liabilities, revenue and contra-revenue are credit-normal. A payable can go negative, which represents a receivable offset against future earnings (BR-32).

## 2. Chart of accounts (initial)

| Code | Type | Per-owner? | Purpose |
|---|---|---|---|
| `GATEWAY_CLEARING` | ASSET | no | Captured funds held by the provider, not yet settled |
| `BANK_CURRENT` | ASSET | no | Settled funds in the platform's current account |
| `BANK_PAYOUTS` | ASSET | no | RazorpayX / payout account balance |
| `GST_INPUT_CREDIT` | ASSET | no | GST charged on gateway fees and other inputs ⚖ |
| `DISPUTE_HOLD` | ASSET | no | Amounts debited by the provider for open disputes |
| `PLATFORM_REVENUE:templates` / `:entitlements` / `:media` | REVENUE | no | Taxable value of own sales |
| `GIFT_COMMISSION_REVENUE` | REVENUE | no | G2 only (gated) |
| `REVENUE_REFUNDS:<stream>` | CONTRA_REVENUE | no | Refunds and credit notes by stream |
| `GST_OUTPUT_PAYABLE` | LIABILITY | no | GST collected on sales and fees |
| `TDS_PAYABLE` | LIABILITY | no | TDS withheld, not yet deposited |
| `CUSTOMER_REFUND_PAYABLE` | LIABILITY | no | Refunds initiated, not yet completed; duplicate payments awaiting refund |
| `INFLUENCER_PAYABLE_PENDING` | LIABILITY | influencer | Accrued commission inside the hold window |
| `INFLUENCER_PAYABLE` | LIABILITY | influencer | Approved, credited commission (net of TDS) |
| `ROYALTY_PAYABLE_PENDING` | LIABILITY | media owner | Accrued royalty inside the hold window |
| `ROYALTY_PAYABLE` | LIABILITY | media owner | Approved royalty (net of TDS) |
| `PAYOUT_RESERVED` | LIABILITY | payee | Amounts locked by an open payout request |
| `HOST_GIFT_PAYABLE` | LIABILITY | host | G2 only: host share between capture and transfer ⚖ |
| `GATEWAY_FEES_EXPENSE` | EXPENSE | no | Provider fees |
| `AFFILIATE_COMMISSION_EXPENSE` | EXPENSE | no | Influencer commissions |
| `ROYALTY_EXPENSE` | EXPENSE | no | Media-owner royalties (principal model ⚖) |
| `CHARGEBACK_LOSS` | EXPENSE | no | Lost disputes beyond reversed revenue |

**G1 gifts post no journals.** The money never touches the platform (ADR-007). The platform's revenue from gifting is the host's `GIFTING_FEATURE` entitlement purchase, posted through J-01.

## 3. Journal templates

`T` = order total (GST-inclusive). `X` = taxable value. `G` = GST. `C` = commission. `R` = royalty. `D` = TDS. `F` = gateway fee. `FG` = GST on fee.

| # | Journal type | Trigger | Debit | Credit |
|---|---|---|---|---|
| J-01 | `PURCHASE_CAPTURE` | `applyCapture` on an order | `GATEWAY_CLEARING` T | `PLATFORM_REVENUE:<stream>` X (per line stream); `GST_OUTPUT_PAYABLE` G |
| J-02 | `COMMISSION_ACCRUAL` | Same transaction as J-01, when an attribution exists | `AFFILIATE_COMMISSION_EXPENSE` C | `INFLUENCER_PAYABLE_PENDING[i]` C |
| J-03 | `SETTLEMENT` | Reconciliation matches a provider settlement | `BANK_CURRENT` (gross − F − FG − refunds − dispute debits); `GATEWAY_FEES_EXPENSE` F; `GST_INPUT_CREDIT` FG | `GATEWAY_CLEARING` (gross captured in settlement − refunds netted − dispute debits netted) |
| J-04 | `REFUND_INITIATED` | Refund approved and sent | `REVENUE_REFUNDS:<stream>` X·k; `GST_OUTPUT_PAYABLE` G·k (credit note ⚖) | `CUSTOMER_REFUND_PAYABLE` refund amount |
| J-04b | `REFUND_SETTLED` | `refund.processed` | `CUSTOMER_REFUND_PAYABLE` | `GATEWAY_CLEARING` (provider nets it from settlement) |
| J-04c | `REFUND_FAILED` | `refund.failed` | Reversal of J-04 (`reverses_journal_id`) | |
| J-05 | `COMMISSION_REVERSAL` | Refund or chargeback **before** approval | `INFLUENCER_PAYABLE_PENDING[i]` C·k | `AFFILIATE_COMMISSION_EXPENSE` C·k |
| J-05b | `COMMISSION_ADJUSTMENT` | Refund or chargeback **after** approval or payout (BR-32) | `INFLUENCER_PAYABLE[i]` C·k (may go negative) | `AFFILIATE_COMMISSION_EXPENSE` C·k |
| J-06 | `ROYALTY_ACCRUAL` | Capture of a media-download order | `ROYALTY_EXPENSE` R (per owner) | `ROYALTY_PAYABLE_PENDING[o]` R |
| J-07 | `ROYALTY_APPROVAL` | Hold window passed | `ROYALTY_PAYABLE_PENDING[o]` R | `ROYALTY_PAYABLE[o]` R − D; `TDS_PAYABLE` D (if TDS applies at credit ⚖) |
| J-08 | `COMMISSION_APPROVAL` | Hold window passed, no dispute (BR-30) | `INFLUENCER_PAYABLE_PENDING[i]` C | `INFLUENCER_PAYABLE[i]` C − D; `TDS_PAYABLE` D (at credit ⚖) |
| J-09 | `PAYOUT_RESERVE` | Payout request created | `INFLUENCER_PAYABLE[i]` or `ROYALTY_PAYABLE[o]` N | `PAYOUT_RESERVED[p]` N |
| J-10 | `PAYOUT_PAID` | `payout.processed` | `PAYOUT_RESERVED[p]` N | `BANK_PAYOUTS` N (if TDS was taken at credit; otherwise `BANK_PAYOUTS` N − D and `TDS_PAYABLE` D) |
| J-10b | `PAYOUT_RELEASED` | Request rejected, failed before processing, or `payout.reversed` | Reversal of J-09 (and of J-10 if it was reversed after processing) | |
| J-11 | `TDS_DEPOSIT` | Finance records the challan | `TDS_PAYABLE` | `BANK_CURRENT` |
| J-12 | `GST_REMITTANCE` | Finance records the GST payment | `GST_OUTPUT_PAYABLE` | `GST_INPUT_CREDIT` (utilised); `BANK_CURRENT` (cash) |
| J-13 | `DISPUTE_OPENED` | `payment.dispute.created` and the provider debits the amount | `DISPUTE_HOLD` T | `GATEWAY_CLEARING` T |
| J-13w | `DISPUTE_WON` | `payment.dispute.won` | `GATEWAY_CLEARING` T | `DISPUTE_HOLD` T |
| J-13l | `DISPUTE_LOST` | `payment.dispute.lost` | `REVENUE_REFUNDS:<stream>` X; `GST_OUTPUT_PAYABLE` G (⚖ whether a credit note is allowed); else `CHARGEBACK_LOSS` | `DISPUTE_HOLD` T; plus J-05 or J-05b |
| J-14 | `DUPLICATE_CAPTURE` | Second capture on a PAID order (BR-07) | `GATEWAY_CLEARING` amount | `CUSTOMER_REFUND_PAYABLE` amount (then the refund flow runs) |
| J-15 | `G2_GIFT_SPLIT` (gated ⚖) | G2 gift captured | `GATEWAY_CLEARING` gross | `HOST_GIFT_PAYABLE[h]` host net; `GIFT_COMMISSION_REVENUE` fee taxable; `GST_OUTPUT_PAYABLE` fee GST |
| J-15t | `G2_TRANSFER_SETTLED` | `transfer.processed` | `HOST_GIFT_PAYABLE[h]` host net | `GATEWAY_CLEARING` host net |
| J-16 | `MANUAL_REFUND_PAYOUT` | Refund more than 6 months after capture (via payouts) | `CUSTOMER_REFUND_PAYABLE` | `BANK_PAYOUTS` |
| J-17 | `PAYOUT_ACCOUNT_FUNDING` | Transfer from the current account to the payout account | `BANK_PAYOUTS` | `BANK_CURRENT` |

`k` is the refund ratio (refund amount ÷ captured amount). It is applied per line with the same rounding as ADR-008: payee and contra amounts are floored, and the last line takes the remainder so the totals reconcile exactly.

**TDS timing ⚖.** Under the old s.194H/194J, tax is deducted at credit or payment, whichever is earlier. The design supports both through `tax_rules.tds_timing = CREDIT | PAYMENT`, defaulting to CREDIT.

**Threshold catch-up.** When a payee's financial-year cumulative total first crosses the threshold, TDS for all earlier credits in that year is deducted in the crossing journal. Details are in `TAX_AND_PAYOUT_COMPLIANCE.md`.

## 4. Invariants (enforced by trigger or a scheduled checker, plus property tests)

1. Σ DR = Σ CR per journal and currency.
2. Every journal has exactly one source and a unique idempotency key. Every `applyX` transaction posts exactly the journals listed for its trigger.
3. For every order: J-01 total = `orders.total` = captured amount (amount cross-check).
4. For every payment, Σ refunds ≤ captured amount.
5. Each commission row's J-02 amount equals `commissions.amount_paise`. Its agreement version is stored in `rule_versions`.
6. `PAYOUT_RESERVED[p]` is ≥ 0 at all times. The amount of a non-terminal payout request equals its J-09 amount.
7. The nightly checker verifies that `GATEWAY_CLEARING` equals captured, not-yet-settled amounts per the provider, within the reconciliation tolerance of 0 paise.
8. **No G1 gift journal exists.** The checker asserts that no journal sources a G1 gift.
9. The `ai` module cannot reach the ledger (dependency-cruiser), and only the payments, orders, commissions, payouts, media-sales, gifts and ledger modules can write ledger rows (database grants per schema role, ⚖ Agent 06 to confirm).

## 5. Reporting (examples; run on rollups or read replicas)

```sql
-- Net revenue by stream for a period
SELECT a.code, SUM(CASE WHEN e.direction='CR' THEN e.amount_paise ELSE -e.amount_paise END) AS net_paise
FROM ledger_entries e JOIN ledger_accounts a ON a.id=e.account_id JOIN ledger_journals j ON j.id=e.journal_id
WHERE a.type IN ('REVENUE','CONTRA_REVENUE') AND j.occurred_at >= $1 AND j.occurred_at < $2
GROUP BY a.code;

-- Payable balance per influencer (available for payout)
SELECT a.owner_id, SUM(CASE WHEN e.direction='CR' THEN e.amount_paise ELSE -e.amount_paise END) AS payable_paise
FROM ledger_entries e JOIN ledger_accounts a ON a.id=e.account_id
WHERE a.code='INFLUENCER_PAYABLE' GROUP BY a.owner_id;
```

Standard reports:

| Report | Source |
|---|---|
| Revenue (gross, refunds, net) by stream, template, category, campaign | J-01, J-04 |
| Commission accrued, approved, paid and adjusted by influencer | J-02, J-05/05b, J-08, J-10 |
| Royalty statements | J-06, J-07, J-10 |
| GST output and input summary | Finance export, ⚖ format confirmed by CA |
| TDS withheld per payee per financial year | Return preparation exports |
| Gateway fees | J-03 |
| Open liabilities: refund payable, payout reserved, G2 host payable | Balance queries |

## 6. Reconciliation matching rules

| Provider object | Matched to | Keys | Checks | Exceptions |
|---|---|---|---|---|
| Payment (captured) | `payments` + J-01 / J-14 | `provider_payment_id` | Amount, currency, order linkage, captured status | `MISSING_INTERNAL`, `AMOUNT_MISMATCH`, `STATUS_MISMATCH` |
| Refund | `refunds` + J-04 / J-04b | `provider_refund_id` | Amount, status | `MISSING_INTERNAL`, `REFUND_STUCK` (> 10 days processing) |
| Settlement | J-03 | `settlement_id` → constituent payment, refund and adjustment IDs | Σ constituents = settlement amount; fees and GST on fees | `SETTLEMENT_DIFF` |
| Dispute | J-13* | `dispute_id` | Phase and amount | `DISPUTE_UNTRACKED` |
| Payout | `payouts` + J-10 | `provider_payout_id`, UTR | Amount, status, fund account | `PAYOUT_MISSING`, `PAYOUT_REVERSED_UNHANDLED` |
| Transfer (G2) | J-15t | `transfer_id` | Amount, linked account | `TRANSFER_MISMATCH` |

- Tolerance is 0 paise. Any difference opens a finance task with both records attached.
- Exceptions older than 2 business days page the finance on-call.
- Month-end close freezes a period: further journals for that period post with `occurred_at` in the next open period and carry a back-reference.
