# Tax and Payout Compliance

| Field | Value |
|---|---|
| Owner | Agent 08; compliance review by Agent 10 |
| Status | DRAFT v0.1. **Every item in this file needs CA review before go-live (⚖).** |
| Sources | `docs/discovery/T-007-india-compliance-research.md` §3 |

Rates, sections and thresholds below are the research's understanding as of 2026-11-08. They are stored as **configuration in `tax_rules` versions**, never as code constants, so the CA's answers change data, not software.

## 1. Tax rule configuration

```
tax_rules (id, version, kind GST|TDS|TCS, jurisdiction 'IN', code, description,
           rate_bps, threshold_paise?, threshold_period 'FY'|'TXN'|null, no_pan_rate_bps?,
           applies_to {product_kinds[] | payee_types[]}, tds_timing CREDIT|PAYMENT|null,
           section_ref /* e.g. 'IT-2025 s.393 Table Sl.1(ii)' */, sac_code?, valid_from, valid_to?, approved_by, ca_ref)
```

- Versions are immutable and effective-dated (ADR-008).
- Every invoice line, commission credit and payout stores the `tax_rule` version it used.
- Changes need the `finance` role, step-up authentication and a `ca_ref`: the CA's advice reference.

### 1.1 Initial rule set (proposed values; ⚖ every row)

| Code | Kind | Applies to | Rate | Threshold | Notes |
|---|---|---|---|---|---|
| `GST_DIGITAL_TEMPLATE` | GST | Template licences, entitlements, media downloads (principal model) | 18% | n/a | SAC 998431 vs 998439 not confirmed. B2C place of supply = buyer's recorded state (IGST s.12(2)). |
| `GST_GIFT_COMMISSION` | GST | G2 platform fee only | 18% | n/a | The gift itself is not consideration (G2 gated) |
| `TDS_COMMISSION` | TDS | Influencer commission (ex-194H) | 2% | ₹20,000 per FY | IT Act 2025 s.393 mapping as reported; confirm sub-item |
| `TDS_PROFESSIONAL` | TDS | If the influencer agreement is a professional or creative fee (ex-194J) | 10% | ₹50,000 per FY | The CA decides which applies, per agreement type |
| `TDS_PERQUISITE` | TDS | Free templates, perks or credits given to influencers (ex-194R) | 10% | ₹20,000 per FY | Applies if perks are given |
| `TDS_ROYALTY` | TDS | Media-owner royalty (principal model) | per CA | per CA | Characterisation is pending |
| `TCS_ECO_S52` | TCS | **Only if** the marketplace model is chosen for media | 0.5% | n/a | Principal model means not applicable; kept disabled |
| `TDS_ECO_194O` | TDS | **Only if** marketplace model | 0.1% | ₹5 lakh (individual) | Disabled under the principal model |
| `TDS_NO_PAN` | modifier | Any TDS without a valid PAN | higher rate (20% reported) | n/a | Payout blocked by default until PAN is verified (see §3) |

## 2. GST invoices

The platform issues a tax invoice for every paid order: template licences, entitlements, media downloads.

| Field | Source |
|---|---|
| Supplier legal name, address, **GSTIN**, state code | Platform settings (finance-managed) |
| Invoice number | Sequential, unique per financial year and series, gap-free per series. Generated inside the capture transaction from a database sequence per (FY, series). |
| Invoice date | Capture time (IST) |
| Recipient name, email | Buyer account |
| **Recipient state** (place of supply) | Billing state captured at checkout (required field, prefilled from profile). Stored on the order. |
| Recipient GSTIN (optional, B2B) | Checkout field, format-validated. If present, invoice is B2B. Above the e-invoicing AATO threshold (₹5 cr), B2B invoices go to the IRP. |
| Line description, **SAC**, quantity, taxable value, rate, CGST+SGST or IGST split | `order_items` + `tax_rules`. Intra-state means CGST/SGST; inter-state means IGST. |
| Discounts | Shown per line |
| Total in figures and words | Computed |
| Reverse charge | "No" |

- **Credit notes** are issued for refunds and lost disputes, linked to the original invoice number (⚖ timing limits).
- Invoices are rendered as PDF by the worker, stored in the private bucket, and emailed. They are immutable. A correction is a credit note plus a new invoice.
- Export: monthly GSTR-1-ready CSV/JSON for the CA (⚖ format).

## 3. Payee onboarding (influencers and royalty payees)

| Step | Control |
|---|---|
| Identity | Legal name, PAN (format check plus provider PAN verification API where available ⚖), date of birth if required |
| Bank or VPA | Added in the partner portal under an MFA session. **Penny-drop** validation through the provider's fund-account validation. Name match with PAN name scored; mismatches go to manual review. |
| GST status | Optional GSTIN. If registered, the payee issues an invoice, or the platform generates a self-billed statement (⚖). Required above the payee's turnover threshold. |
| Agreement | Signed commission or royalty agreement version. ASCI disclosure obligation acknowledged. |
| Tax residency | India only at launch. Non-resident payees are blocked (different withholding regime ⚖). |
| Status | `KYC_PENDING → VERIFIED → (SUSPENDED)`. Payouts are possible only when VERIFIED (BR-36). |

- Changing bank details needs step-up authentication, a 72-hour payout freeze, and notifications to the previous email and phone.
- KYC documents are stored only as provider references or tokens where possible. Uploaded documents go to a restricted bucket with access logging (Restricted data class).

## 4. TDS computation

1. Each payee has a running financial-year total per TDS code: `payee_tax_ledger(payee_id, fy, code, credited_paise, tds_paise)`.
2. At the **timing point** (`tds_timing`; default CREDIT, meaning commission or royalty approval, J-07/J-08):
   - If the FY total after this credit is at or below the threshold, TDS is 0.
   - If this credit first crosses the threshold, TDS is due on the **whole FY total so far**. The catch-up for earlier credits is deducted in this journal. ⚖ confirm the catch-up treatment.
   - If the threshold was already crossed, TDS = rate × this credit.
   - Rounding is `round_half_up` to the rupee or the paisa, as the CA confirms.
3. If there is no valid PAN, the no-PAN rate applies, and **payout is blocked by default** until PAN is verified (configurable).
4. Deposit (J-11) and quarterly return exports (`payee, PAN, section, amount credited, TDS, date`) go to the CA. Annual TDS certificates are generated as statements once the CA confirms the format.

## 5. Statements

| Recipient | Content | Cadence |
|---|---|---|
| Influencer | Attributed orders (masked buyer), commission base, rate/agreement version, status, adjustments and clawbacks, TDS, payouts with UTR | Monthly + on demand (partner portal) |
| Royalty payee | Media items sold, share rule version, gross royalty, TDS, payouts | Monthly + on demand |
| Host: purchases | Invoices, credit notes | Per transaction |
| Host: gifts (G1) | Declared gifts (amount, blessing, sender display per privacy choice), host-confirmed flag, **disclaimer** | On demand (CSV/PDF) |

**Host gift statement disclaimer** (proposed text; ⚖ counsel):

> "This statement lists gifts guests declared through this invitation. Gifts were paid directly to your UPI account; the platform did not receive or handle these funds and cannot verify them. Amounts are as declared by guests unless you marked them received. This is not tax advice. Gifts may have tax implications depending on the occasion and the relationship with the giver; please consult a tax adviser."

## 6. Payout operations

- **Rail.** RazorpayX Payouts from the platform's own current account. `X-Payout-Idempotency` = payout request ID. Mode is IMPS or UPI under the provider limits, otherwise NEFT.
- **Funding.** Finance tops up `BANK_PAYOUTS` (J-17). Payout creation fails with a clear status if the balance is insufficient, and is never retried blindly.
- **Approvals.** Maker-checker (BR-37), with a second approver for amounts above the threshold. Finance sees: payee KYC status, FY TDS position, the commissions or royalties included, fraud flags, and prior payouts.
- **Minimum and limits.** Minimum ₹500 (BR-34). One open request per payee (BR-35). A daily total cap per payee and platform-wide (configurable) blunts account-takeover damage.
- **Failures.** `payout.failed` or `payout.reversed` releases the reservation (J-10b) and notifies the payee to fix their details.
- **Records.** UTR is stored. Audit log entries record every approval and rejection with a reason.

## 7. Open items for the CA (also in `docs/security/LEGAL_REVIEW_QUESTIONS.md`)

1. SAC code and GST treatment for template licences, entitlements and media downloads (principal model).
2. Influencer payments: commission (2%) vs professional fee (10%); treatment of perks.
3. Royalty characterisation for media owners, and the TDS section.
4. TDS timing (credit vs payment) and threshold catch-up mechanics under IT Act 2025 s.393.
5. Self-billing vs payee invoices for GST-registered influencers.
6. Credit notes for refunds and lost chargebacks; time limits.
7. Statutory retention period for invoices and ledger records (expected 8 years; BR-65).
8. Accounting treatment of G2 gift flows, if ever enabled.
