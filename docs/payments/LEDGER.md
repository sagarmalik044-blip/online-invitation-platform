# Ledger

| Field | Value |
|---|---|
| Owner | Agent 08; physical schema by Agent 06 |
| Status | DRAFT v0.2 (T-029, 2026-11-10): royalties and the media-owner share removed (OD-07); per-provider accounts (OD-23); payout fee journal (L-13) |
| Decision | ADR-008; ADR-007 Amendments 2-5; ADR-020 |

⚖ means the accounting treatment must be confirmed by the CA before go-live. These are the platform's operational books; statutory books may live in an accounting system fed from this ledger.

## 1. Structure

```
ledger_accounts (id, code, type ASSET|LIABILITY|REVENUE|CONTRA_REVENUE|EXPENSE, owner_type?, owner_id?, currency, created_at)
   unique (code, owner_type, owner_id, currency)
ledger_journals (id, type, source_type, source_id, idempotency_key UNIQUE, occurred_at, posted_at,
                 reverses_journal_id?, provider?, rule_versions jsonb /* price, promo, tax, agreement, fee rule, proof bundle ids */, memo)
ledger_entries  (id, journal_id, account_id, direction DR|CR, amount_paise bigint CHECK (amount_paise > 0), currency)
```

- **Balanced:** a deferred constraint trigger checks Σ DR = Σ CR per journal per currency at commit.
- **Immutable:** UPDATE and DELETE on `ledger_*` are revoked from the application role and blocked by trigger. A correction is a new journal with `reverses_journal_id` set.
- **Idempotent:** `idempotency_key = <journal type>:<source id>[:<sub id>]`. Posting twice is a no-op that returns the existing journal.
- **Derived balances:** `account_balances_daily` is a materialised rollup for reporting. Entries are always the source of truth.
- **Normal balance:** assets, expenses and contra-revenue (`REVENUE_REFUNDS:*`) are debit-normal, which is why J-04 debits contra-revenue; liabilities and revenue are credit-normal. An influencer payable can go negative, which represents an amount offset against future earnings (BR-32).
- **Per provider.** Accounts that mirror a gateway or payout rail are per-owner with `owner_type = provider` (`CASHFREE`, `RAZORPAY`, `PAYU`), so each provider reconciles on its own (OD-23).

## 2. Chart of accounts

| Code | Type | Per-owner? | Purpose |
|---|---|---|---|
| `GATEWAY_CLEARING` | ASSET | provider | Captured funds held by that provider, not yet settled |
| `BANK_CURRENT` | ASSET | no | Settled funds in the platform's current account |
| `BANK_PAYOUTS` | ASSET | provider (rail) | Balance in that rail's payout account (Cashfree Payouts, RazorpayX) |
| `GST_INPUT_CREDIT` | ASSET | no | GST charged on gateway fees, payout fees and other inputs ⚖ |
| `DISPUTE_HOLD` | ASSET | provider | Amounts debited by that provider for open disputes |
| `PLATFORM_REVENUE:templates` | REVENUE | no | Taxable value of template sales |
| `PLATFORM_REVENUE:photos` | REVENUE | no | Taxable value of photo-download sales |
| `REVENUE_REFUNDS:<stream>` | CONTRA_REVENUE | no | Refunds and credit notes by stream (`templates`, `photos`) |
| `PAYOUT_FEE_RECOVERED` | REVENUE | no | Payout transfer fees deducted from influencer payouts (L-13). Other income vs reimbursement ⚖ (L-TAX-10) |
| `GST_OUTPUT_PAYABLE` | LIABILITY | no | GST collected on sales (and on the fee recovery, only if the CA says it is a supply) |
| `TDS_PAYABLE` | LIABILITY | no | TDS withheld, not yet deposited |
| `CUSTOMER_REFUND_PAYABLE` | LIABILITY | no | Refunds initiated, not yet completed; duplicate payments awaiting refund |
| `INFLUENCER_PAYABLE_PENDING` | LIABILITY | influencer | Commission accrued at capture, inside the refund window |
| `INFLUENCER_PAYABLE` | LIABILITY | influencer | Approved commission (net of TDS when TDS is taken at credit) |
| `PAYOUT_RESERVED` | LIABILITY | influencer | Amounts locked by an open payout request |
| `GATEWAY_FEES_EXPENSE` | EXPENSE | provider | Collection fees charged by that provider |
| `PAYOUT_FEES_EXPENSE` | EXPENSE | provider (rail) | Transfer fees charged by that payout rail |
| `AFFILIATE_COMMISSION_EXPENSE` | EXPENSE | no | Influencer commissions, both streams |
| `CHARGEBACK_LOSS` | EXPENSE | no | Lost disputes beyond reversed revenue |

**Removed** (OD-07, OD-04, T-029): `ROYALTY_PAYABLE_PENDING`, `ROYALTY_PAYABLE`, `ROYALTY_EXPENSE` (no media-owner share); `PLATFORM_REVENUE:entitlements` (no paid entitlements besides the two streams); `GIFT_COMMISSION_REVENUE` and `HOST_GIFT_PAYABLE` (no gift revenue at launch; G2 deferred ⚖). They are not created. If G2 is approved later, its accounts come back through an ADR-008 amendment.

**Shagun posts no journals.** The money goes from guest to host by UPI and never touches the platform (OD-04). The shagun ledger in the `gifts` module is a record, not part of these books.

**Host reward credit** (ADR-018) is not a ledger balance. It lives in `growth.host_reward_credits`; when applied at checkout it reduces the order total like a discount, so J-01 posts revenue at the net amount. Whether unredeemed credit needs a provision ⚖ (L-TAX-11).

## 3. Journal templates

`T` = order total (GST-inclusive). `X` = taxable value. `G` = GST. `C` = commission. `D` = TDS. `F` = gateway fee. `FG` = GST on a fee. `N` = payout gross. `R` = payout fee recovered from the influencer. `PF` = payout fee charged by the rail. `[p]` = per provider.

| # | Journal type | Trigger | Debit | Credit |
|---|---|---|---|---|
| J-01 | `PURCHASE_CAPTURE` | `applyCapture` on an order | `GATEWAY_CLEARING[p]` T | `PLATFORM_REVENUE:<stream>` X (per line: `templates` or `photos`); `GST_OUTPUT_PAYABLE` G |
| J-02 | `COMMISSION_ACCRUAL` | Same transaction as J-01, when a valid influencer attribution exists; either stream | `AFFILIATE_COMMISSION_EXPENSE` C | `INFLUENCER_PAYABLE_PENDING[i]` C |
| J-03 | `SETTLEMENT` | Reconciliation matches a settlement of provider p | `BANK_CURRENT` (gross − F − FG − refunds − dispute debits); `GATEWAY_FEES_EXPENSE[p]` F; `GST_INPUT_CREDIT` FG | `GATEWAY_CLEARING[p]` (gross captured in the settlement − refunds netted − dispute debits netted) |
| J-04 | `REFUND_INITIATED` | Refund approved and sent to the original provider | `REVENUE_REFUNDS:<stream>` X·k; `GST_OUTPUT_PAYABLE` G·k (credit note ⚖) | `CUSTOMER_REFUND_PAYABLE` refund amount |
| J-04b | `REFUND_SETTLED` | `refund.processed` | `CUSTOMER_REFUND_PAYABLE` | `GATEWAY_CLEARING[p]` (the provider nets it from settlement) |
| J-04c | `REFUND_FAILED` | `refund.failed` | Reversal of J-04 (`reverses_journal_id`), only for a refund that has a J-04. A failed refund of a duplicate capture (J-14, no J-04) posts nothing here: the payable stays credited and the refund is retried or paid by J-16 (review below ⚖) | |
| J-05 | `COMMISSION_REVERSAL` | Refund or chargeback **before** approval | `INFLUENCER_PAYABLE_PENDING[i]` C·k | `AFFILIATE_COMMISSION_EXPENSE` C·k |
| J-05b | `COMMISSION_ADJUSTMENT` | Refund or chargeback **after** approval or payout (BR-32) | `INFLUENCER_PAYABLE[i]` C·k (may go negative) | `AFFILIATE_COMMISSION_EXPENSE` C·k |
| J-06 | *Retired* (was `ROYALTY_ACCRUAL`) | — | — | ID reserved, never reused (OD-07) |
| J-07 | *Retired* (was `ROYALTY_APPROVAL`) | — | — | ID reserved, never reused (OD-07) |
| J-08 | `COMMISSION_APPROVAL` | Refund window passed, no dispute (BR-30) | `INFLUENCER_PAYABLE_PENDING[i]` C | `INFLUENCER_PAYABLE[i]` C − D; `TDS_PAYABLE` D (if TDS at credit ⚖) |
| J-09 | `PAYOUT_RESERVE` | Payout request created | `INFLUENCER_PAYABLE[i]` N | `PAYOUT_RESERVED[i]` N |
| J-10 | `PAYOUT_PAID` | `payout.processed` on rail r. `rule_versions` holds the proof bundle ID and hash and the fee rule version | `PAYOUT_RESERVED[i]` N | `BANK_PAYOUTS[r]` N − R (TDS at credit) or N − D − R (TDS at payment); `TDS_PAYABLE` D (TDS at payment only); `PAYOUT_FEE_RECOVERED` R (or R − RG and `GST_OUTPUT_PAYABLE` RG if the CA treats the recovery as a taxable supply ⚖) |
| J-10b | `PAYOUT_RELEASED` | Request rejected, failed before processing, or `payout.reversed` | Reversal of J-09 (and of J-10 including its fee-recovery line, if reversed after processing) | |
| J-11 | `TDS_DEPOSIT` | Finance records the challan | `TDS_PAYABLE` | `BANK_CURRENT` |
| J-12 | `GST_REMITTANCE` | Finance records the GST payment | `GST_OUTPUT_PAYABLE` | `GST_INPUT_CREDIT` (utilised); `BANK_CURRENT` (cash) |
| J-13 | `DISPUTE_OPENED` | Dispute created and the provider debits the amount | `DISPUTE_HOLD[p]` T | `GATEWAY_CLEARING[p]` T |
| J-13w | `DISPUTE_WON` | Dispute won | `GATEWAY_CLEARING[p]` T | `DISPUTE_HOLD[p]` T |
| J-13l | `DISPUTE_LOST` | Dispute lost | `REVENUE_REFUNDS:<stream>` X; `GST_OUTPUT_PAYABLE` G (⚖ whether a credit note is allowed); else `CHARGEBACK_LOSS` | `DISPUTE_HOLD[p]` T; plus J-05 or J-05b |
| J-14 | `DUPLICATE_CAPTURE` | Second capture on a PAID order, on any provider (BR-07) | `GATEWAY_CLEARING[p]` amount | `CUSTOMER_REFUND_PAYABLE` amount (then the refund flow runs on that provider **without J-04**, because the payable is already credited here; only J-04b follows, and J-04c does not apply. Finance review written below, 2026-12-06; the CA confirms ⚖) |
| J-15 | *Retired* (was `G2_GIFT_SPLIT`) | — | — | ID reserved for a future, counsel-approved G2 ⚖ |
| J-15t | *Retired* (was `G2_TRANSFER_SETTLED`) | — | — | Same |
| J-16 | `MANUAL_REFUND_PAYOUT` | Refund the provider can no longer process, paid via a rail | `CUSTOMER_REFUND_PAYABLE` | `BANK_PAYOUTS[r]` |
| J-17 | `PAYOUT_ACCOUNT_FUNDING` | Transfer from the current account to a rail's payout account | `BANK_PAYOUTS[r]` | `BANK_CURRENT` |
| J-18 | `PAYOUT_FEE_CHARGED` | Reconciliation matches the rail's fee for a payout (or a monthly fee invoice) | `PAYOUT_FEES_EXPENSE[r]` PF; `GST_INPUT_CREDIT` PFG | `BANK_PAYOUTS[r]` PF + PFG |

`k` is the refund ratio (refund amount ÷ captured amount), applied per line with the ADR-008 rounding: payee and contra amounts are floored, and the last line takes the remainder so totals reconcile exactly.

**Duplicate capture (J-14): guards that already exist.** A capture that has already been applied and arrives again (checkout confirm plus webhook, or a replayed webhook) is not a second capture. Both paths call the one `applyCapture(provider, providerPaymentId)`, and the second call is a no-op (`PAYMENT_ARCHITECTURE.md` §5.2). A webhook whose `(provider, provider_event_id)` is already in the `webhook_events` inbox is not inserted again, and an event whose rank is not higher than the entity's current state is recorded and ignored (`PAYMENT_ARCHITECTURE.md` §5.3). Posting a journal whose idempotency key already exists returns the existing journal (§1 above; unique idempotency key, ADR-008 Decision 1). The duplicate is refunded on its own provider (`PAYMENT_ARCHITECTURE.md` §3.6), and a refund can never exceed the captured amount of its `payments` row (trigger `refunds_within_capture`, `ledger_and_rls.draft.sql` §4). The SQL draft has no constraint that enforces the "without J-04" rule of J-14. That rule rests on the posting code and on the sandbox suite case "double payment across two providers" (`PAYMENT_ARCHITECTURE.md` §7 item 7) until the finance review (T-038 d ⚖) is decided.

**Finance review of J-14 and J-04 (T-038 d, written 2026-12-06 for the CA ⚖).** The question: can a duplicate capture ever credit `CUSTOMER_REFUND_PAYABLE` twice, or move revenue or GST it should not?

1. **The design is right in principle.** A second capture on a PAID order is not a sale: no supply, no invoice, no revenue line, no GST output (⚖ the CA confirms that no credit note is needed). J-14 books it straight to the payable (Dr `GATEWAY_CLEARING[p]`, Cr `CUSTOMER_REFUND_PAYABLE`), and the refund on the same provider clears it with J-04b (Dr `CUSTOMER_REFUND_PAYABLE`, Cr `GATEWAY_CLEARING[p]`). Net effect zero, revenue and GST untouched. Posting J-04 as well would credit the payable a second time and wrongly reduce revenue and GST: hence "without J-04".
2. **A gap found in this review:** J-04c (`REFUND_FAILED`) reverses J-04. In the duplicate path there is no J-04, so a failed refund of a duplicate must not reverse anything; reversing J-14 instead would move the money back to clearing while the customer is still owed. Fixed in the J-04c row above: the payable stays credited, the refund is retried, or paid out by J-16 (`MANUAL_REFUND_PAYOUT`) when the provider can no longer process it.
3. **Guards to build (Phase 5, Agent 08 with Agent 06), so the rule does not rest on posting code alone:**
   - `refunds.kind` = `CUSTOMER_REFUND` | `DUPLICATE_CAPTURE`, set from the `payments` row the refund belongs to (a capture J-14 booked is marked as duplicate on that row).
   - A trigger rejects a J-04 (or a J-04c) whose refund has kind `DUPLICATE_CAPTURE`, and a J-14 for a payment that already has one (one J-14 per duplicate `payments` row, by the journal's idempotency key).
   - The scheduled checker (§4) adds an invariant: for every duplicate `payments` row, the credits to `CUSTOMER_REFUND_PAYABLE` that reference it equal its amount exactly once, and its debits (J-04b or J-16) never exceed that.
   - Sandbox cases: duplicate across two providers (already in `PAYMENT_ARCHITECTURE.md` §7 item 7), a duplicate whose refund fails and is then paid by J-16, a duplicate settled to the bank before its refund (J-03 nets it later), and a replayed `refund.failed` webhook.
4. **For the CA to confirm ⚖:** that a duplicate capture needs no invoice or credit note and no GST entry; that the gateway fee on the duplicate (if the provider keeps it) is a platform expense booked by J-03 and never charged to the customer; and the treatment if a customer disputes the duplicate instead of waiting for the refund (J-13 on that `payments` row, with the J-14 payable released when the dispute debit lands).

**Payout fee (L-13).** The amount deducted from the influencer (R) comes from the `payout_fee_rules` version in force when the payout is approved; it is shown on the statement. The rail's actual charge (PF) is booked separately by J-18, so reports show fees charged against fees recovered. If a payout fails or is reversed, J-10b reverses the recovery; any fee the rail still charges stays a platform expense and is never charged to the influencer twice.

**TDS timing ⚖.** The design supports deduction at credit or at payment through `tax_rules.tds_timing = CREDIT | PAYMENT`, defaulting to CREDIT. TDS is computed on the commission, not on the amount after the payout fee ⚖ (L-TAX-10).

**Threshold catch-up.** When a payee's financial-year cumulative total first crosses the threshold, TDS for all earlier credits that year is deducted in the crossing journal (`TAX_AND_PAYOUT_COMPLIANCE.md` §4).

## 4. Invariants (enforced by trigger or a scheduled checker, plus property tests)

1. Σ DR = Σ CR per journal and currency.
2. Every journal has exactly one source and a unique idempotency key. Every `applyX` transaction posts exactly the journals listed for its trigger.
3. For every order: J-01 total = `orders.total` = captured amount, and J-01's provider = `payments.provider`.
4. For every payment, Σ refunds ≤ captured amount, and every refund journal uses the payment's own provider accounts.
5. Each commission row's J-02 amount equals `commissions.amount_paise`; its agreement version is in `rule_versions`. J-02 exists only for lines of kind `TEMPLATE_LICENSE` or `PHOTO_DOWNLOAD` with a valid attribution.
6. `PAYOUT_RESERVED[i]` ≥ 0 at all times. A non-terminal payout request's amount equals its J-09 amount.
7. Every J-10 references an existing, hash-verified proof bundle and a fee rule version; `N − D − R ≥ 0`.
8. The nightly checker verifies that each `GATEWAY_CLEARING[p]` equals captured, not-yet-settled amounts per provider p, with a tolerance of 0 paise.
9. **No shagun journal exists.** The checker asserts that no journal is sourced from a `gifts` record.
10. **No retired journal type** (J-06, J-07, J-15, J-15t) and no removed account is ever posted.
11. The `ai` module cannot reach the ledger (dependency-cruiser). Only `payments`, `orders`, `commissions`, `payouts` and `ledger` can write ledger rows (database grants per schema role, ⚖ Agent 06 to confirm).

## 5. Reporting (examples; run on rollups or a read replica)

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

| Report | Source |
|---|---|
| Revenue (gross, refunds, net) by stream (templates, photos), template, category, campaign, region | J-01, J-04 |
| Commission accrued, approved, paid and adjusted by influencer and by stream | J-02, J-05/05b, J-08, J-10 |
| Payout fees: charged by rail vs recovered from influencers | J-18, J-10 |
| GST output and input summary | Finance export, ⚖ format confirmed by CA |
| TDS withheld per payee per financial year | Return-preparation exports |
| Gateway fees per provider | J-03 |
| Open liabilities: refund payable, payout reserved, influencer payable | Balance queries |

## 6. Reconciliation matching rules (per provider)

| Provider object | Matched to | Keys | Checks | Exceptions |
|---|---|---|---|---|
| Payment (captured) | `payments` + J-01 / J-14 | `(provider, provider_payment_id)` | Amount, currency, order linkage, captured status, provider pin | `MISSING_INTERNAL`, `AMOUNT_MISMATCH`, `STATUS_MISMATCH`, `PROVIDER_PIN_MISMATCH` |
| Refund | `refunds` + J-04 / J-04b | `(provider, provider_refund_id)` | Amount, status | `MISSING_INTERNAL`, `REFUND_STUCK` (> 10 days processing) |
| Settlement | J-03 | `(provider, settlement_id)` → constituent payment, refund and adjustment IDs | Σ constituents = settlement amount; fees and GST on fees | `SETTLEMENT_DIFF` |
| Dispute | J-13* | `(provider, dispute_id)` | Phase and amount | `DISPUTE_UNTRACKED` |
| Payout | `payout_items` + J-10 | `(rail, provider_payout_id)`, UTR | Amount, status, beneficiary | `PAYOUT_MISSING`, `PAYOUT_REVERSED_UNHANDLED`, `PAYOUT_UNKNOWN_STALE` |
| Payout fee | J-18 | `(rail, provider_payout_id)` or fee invoice | Fee and GST per the rail's rate card | `PAYOUT_FEE_DIFF` |

- Tolerance is 0 paise. Any difference opens a finance task with both records attached.
- Each provider has its own daily run and report. A DRAINING provider keeps its run until it has no open items.
- Exceptions older than 2 business days page the finance on-call.
- Month-end close freezes a period: later journals for that period post with `occurred_at` in the next open period and carry a back-reference.
