# Tax and Payout Compliance

| Field | Value |
|---|---|
| Owner | Agent 08; compliance review by Agent 10 |
| Status | DRAFT v0.2 (T-029, 2026-11-10). **Every item in this file needs CA review before go-live (⚖).** |
| Decisions | ADR-007 Amendments 2-5, ADR-020, owner decisions OD-07, OD-09a, L-12, L-13, R-06 (automatic GST invoices) |
| Sources | `docs/discovery/T-007-india-compliance-research.md` §3 |

Rates, sections and thresholds below are the research's understanding as of 2026-11-10. They are stored as **configuration in `tax_rules` versions**, never as code constants, so the CA's answers change data, not software.

## 1. Tax rule configuration

```
tax_rules (id, version, kind GST|TDS|TCS, jurisdiction 'IN', code, description,
           rate_bps, threshold_paise?, threshold_period 'FY'|'TXN'|null, no_pan_rate_bps?,
           applies_to {product_kinds[] | payee_types[]}, tds_timing CREDIT|PAYMENT|null,
           section_ref /* e.g. 'IT-2025 s.393 Table Sl.1(ii)' */, sac_code?, enabled, valid_from, valid_to?, approved_by, ca_ref)
```

- Versions are immutable and effective-dated (ADR-008). GST rules are owned by `orders` (`tax_rules_gst`), TDS rules by `payouts` (`tax_rules_tds`).
- Every invoice line, commission credit and payout stores the `tax_rule` version it used.
- Changes need the `finance` role, step-up authentication and a `ca_ref` (the CA's advice reference).

### 1.1 Initial rule set (proposed values; ⚖ every row)

| Code | Kind | Applies to | Rate | Threshold | Status and notes |
|---|---|---|---|---|---|
| `GST_DIGITAL_TEMPLATE` | GST | Template licences and photo downloads (the platform sells as principal) | 18% | n/a | Enabled. SAC 998431 vs 998439 not confirmed. B2C place of supply = buyer's recorded state (IGST s.12(2)). |
| `GST_GIFT_COMMISSION` | GST | — | — | — | **Retired.** No gift fee or commission at launch (OD-04); G2 deferred ⚖ |
| `TDS_COMMISSION` | TDS | Influencer commission, both streams (ex-194H) | **2%** (ADR-020) | ₹20,000 per FY | Enabled. IT Act 2025 s.393 mapping as reported; confirm the sub-item |
| `TDS_PROFESSIONAL` | TDS | If an influencer agreement is a professional or creative fee (ex-194J) | 10% | ₹50,000 per FY | Disabled unless the CA rules a given agreement type falls here |
| `TDS_PERQUISITE` | TDS | Non-cash perks to influencers: free templates, prizes, leaderboard rewards (ex-194R) | 10% | ₹20,000 per FY | Enabled only if perks are given |
| `TDS_ROYALTY` | TDS | — | — | — | **Retired.** No media-owner share, so no royalties (OD-07) |
| `TCS_ECO_S52` | TCS | — | — | — | **Retired.** Only applied to a marketplace model for media, which no longer exists |
| `TDS_ECO_194O` | TDS | — | — | — | **Retired.** Same reason |
| `TDS_NO_PAN` | modifier | Any TDS without a valid PAN | higher rate (20% reported) | n/a | Payouts are blocked until PAN is verified (§3), so this applies only to credits made before verification |
| `GST_PAYOUT_FEE_RECOVERY` | GST | The payout fee deducted from an influencer (L-13) | 18% if taxable | n/a | **Disabled** until the CA decides whether the recovery is a taxable supply or a reimbursement (L-TAX-10) |

Retired codes keep their rows (and IDs) for history; they are never enabled.

## 2. GST invoices: generated automatically

The platform issues a tax invoice for **every** paid order (template licences and photo downloads) with no human step.

| Step | Behaviour |
|---|---|
| Number | Allocated inside `applyCapture` from a gap-free database sequence per (financial year, series). Exactly one invoice per paid order, idempotent by order ID. |
| Render | The worker renders the PDF within minutes, stores it in the private bucket (immutable) and emails it to the buyer. It also appears in the dashboard. Render or email failures retry and alert finance; the number is never re-used. |
| Credit notes | Issued automatically when a refund is processed or a dispute is lost, linked to the original invoice number (⚖ timing limits). |
| Correction | Never an edit: a credit note plus a new invoice. |
| Export | Monthly GSTR-1-ready CSV/JSON for the CA (⚖ format). |

| Field | Source |
|---|---|
| Supplier legal name, address, **GSTIN**, state code | Platform settings (finance-managed) |
| Invoice number and date | As above; date = capture time (IST) |
| Recipient name, email | Buyer account |
| **Recipient state** (place of supply) | Billing state captured at checkout (required, prefilled from profile), stored on the order |
| Recipient GSTIN (optional, B2B) | Checkout field, format-validated. If present the invoice is B2B. Above the e-invoicing AATO threshold (₹5 cr), B2B invoices go to the IRP. |
| Line description, **SAC**, quantity, taxable value, rate, CGST + SGST or IGST | `order_items` + `tax_rules`. Intra-state means CGST/SGST; inter-state means IGST. |
| Discounts and host reward credit | Shown per line (credit treatment ⚖ L-TAX-11) |
| Total in figures and words | Computed |
| Reverse charge | "No" |
| Grievance contact | The published grievance officer and complaint link (DATA_GOVERNANCE §6) |

## 3. Influencer verification, just in time (L-12, ADR-020)

Signup is instant and has no KYC: the influencer gets a promo code, a referral link and a QR immediately, and earnings accrue in the ledger from the first referred sale. Verification happens **only at the first payout** (the trigger is an admin setting).

| Step | Control |
|---|---|
| What the influencer gives | PAN + bank account **or** UPI ID, in the partner portal under an MFA session |
| PAN check | Format check, then the contracted provider's PAN verification API returns the name on the PAN |
| Account check | Penny drop (bank) or UPI ID lookup through the payout rail's validation API; returns the holder name |
| PAN-bank name match | Similarity score between the PAN name and the account holder name; threshold is an admin setting |
| Duplicate checks | Keyed hash of the PAN and of the account, compared across all influencers |
| Self-referral | The influencer's PAN, account, phone, email and device hashes compared against referred buyers (BR-24) |
| Outcome | **AUTO_APPROVED** when the names match and every fraud check passes. Otherwise **MISMATCH**: the case goes to the admin's Mismatch tab with the signup and verification details, so the admin can contact the influencer and then APPROVE or REJECT with a reason. |
| Evidence | Check results, provider reference IDs and timestamps, stored encrypted (`verification_evidence`). PAN is kept hashed, masked and encrypted; bank and UPI details as rail beneficiary tokens plus a masked form (`DATA_GOVERNANCE.md` §10). |
| GST status | Optional GSTIN. If registered, the influencer issues an invoice or the platform generates a self-billed statement (⚖ L-TAX-14). |
| Agreement | The commission agreement version accepted by clickwrap at signup, including the ASCI disclosure obligation and the payout-fee deduction (L-PAY-11). |
| Tax residency | India only at launch. Non-resident payees are blocked (different withholding regime ⚖). |

- Changing bank or UPI details needs step-up authentication, re-runs the account and name checks, starts a **72-hour payout freeze**, and notifies the previous email and the partner portal.
- KYC documents are not collected; provider references and tokens are kept instead. If a document is ever needed for a mismatch case, it goes to the restricted bucket with access logging (Restricted data class).

## 4. TDS computation

1. Each payee has a running financial-year total per TDS code: `payee_tax_ledger(payee_id, fy, code, credited_paise, tds_paise)`.
2. At the **timing point** (`tds_timing`; default CREDIT, meaning commission approval, J-08):
   - If the FY total after this credit is at or below the threshold, TDS is 0.
   - If this credit first crosses the threshold, TDS is due on the **whole FY total so far**; the catch-up for earlier credits is deducted in this journal. ⚖ confirm the catch-up treatment.
   - If the threshold was already crossed, TDS = rate × this credit.
   - Rounding is `round_half_up` to the rupee or the paisa, as the CA confirms.
3. TDS is computed on the commission. The payout fee deduction does not reduce the TDS base ⚖ (L-TAX-10).
4. Without a verified PAN, no payout is made. Credits made before verification carry the no-PAN rate provisionally and are recomputed when the PAN is verified, inside the same financial year ⚖.
5. Deposit (J-11) and quarterly return exports (`payee, PAN, section, amount credited, TDS, date`) go to the CA. Annual TDS certificates are generated as statements once the CA confirms the format. The full PAN is decrypted only by the export job.

## 5. Statements

| Recipient | Content | Cadence |
|---|---|---|
| Influencer | Attributed orders by stream (masked buyer), commission base, rate and agreement version, status, adjustments and clawbacks, TDS, **payout fee deducted**, net paid, UTR | Monthly + on demand (partner portal) |
| Host: purchases | Invoices and credit notes | Per transaction, automatic |
| Host: shagun ledger | Declared gifts (amount, blessing, sender display per the guest's privacy choice), host-confirmed flag, the UPI payee shown at the time, **disclaimer** | On demand (CSV/PDF) |

**Shagun ledger disclaimer** (proposed text; ⚖ counsel, L-TAX-09):

> "This record lists gifts guests declared through this invitation. Gifts were paid directly to your UPI account; InvitationHub did not receive, hold or handle these funds, charged nothing on them, and cannot verify them. Amounts are as declared by guests unless you marked them received. This is not tax advice. Gifts may have tax implications depending on the occasion and your relationship with the giver; please consult a tax adviser."

## 6. Payout operations

- **Modes (OD-09a).** AUTO or MANUAL, an admin toggle with maker-checker. AUTO pays only when every automated check passes and the amount is within the admin-set caps; anything else goes to the manual queue. MANUAL sends every payout to the admin with its proof bundle (`PAYMENT_ARCHITECTURE.md` §5.10).
- **Proof bundle.** Each payout carries an immutable bundle (captured and reconciled payments with settlement IDs, refund window passed, no chargeback, attribution valid, fraud checks, PAN and bank verified, TDS computed, fee applied), hashed and referenced by J-10. The admin can cross-verify every provider ID.
- **Rails.** Cashfree Payouts primary, RazorpayX fallback, selected by `routing_rules` (`product_kind = PAYOUT`). Idempotency key = payout item ID. Mode IMPS or UPI within rail limits, otherwise NEFT. Beneficiaries are registered lazily on the rail that pays.
- **Payout fee (L-13).** The rail's transfer fee (published rail prices ₹3-15, `GATEWAY_RESEARCH.md` §B.2; L-13 assumed ₹3-5) is deducted from the influencer's payout per the active `payout_fee_rules` version (by rail, mode and amount band; admin-changeable, including to zero) and shown on the statement. The platform's own fee cost is booked by J-18.
- **Funding.** Finance tops up each rail's `BANK_PAYOUTS` account (J-17). Payout creation fails with a clear status if the balance is insufficient, and is never retried blindly.
- **Approvals in MANUAL mode.** Maker-checker, with a second approver above the threshold (BR-37). The approver sees the proof bundle, verification status, FY TDS position, the commissions included, risk flags and prior payouts.
- **Minimum and limits.** Minimum ₹500 (BR-34). One open request per payee (BR-35). AUTO caps per payout and per day, plus a platform-wide daily cap, blunt account-takeover damage.
- **Failures.** `payout.failed` or `payout.reversed` releases the reservation (J-10b, including the fee recovery) and asks the payee to fix their details. An UNKNOWN status is resolved on the original rail before any retry.
- **Records.** UTR stored. Every approval, rejection and mode change is audit-logged with a reason.

## 7. Open items for the CA (also in `docs/security/LEGAL_REVIEW_QUESTIONS.md` §F)

1. SAC code and GST treatment for template licences and photo downloads (principal model) (L-TAX-01).
2. Influencer payments: commission (2%) vs professional fee (10%); treatment of perks and bonuses (L-TAX-03, L-TAX-04, L-TAX-13).
3. TDS timing (credit vs payment), threshold catch-up, and provisional no-PAN credits under IT Act 2025 s.393 (L-TAX-03).
4. Self-billing vs payee invoices for GST-registered influencers (L-TAX-14).
5. Credit notes for refunds and lost chargebacks; time limits (L-TAX-07).
6. Statutory retention for invoices, ledger and payout records, including verification evidence (expected 8 years; BR-65) (L-TAX-08).
7. Payout-fee recovery: taxable supply or reimbursement; effect on the TDS base (L-TAX-10).
8. Host reward credit and discounts on the invoice; any provision for unredeemed credit (L-TAX-11).
9. Automatic invoicing: e-invoicing applicability, B2C invoice presentation, place of supply with region pricing (L-TAX-12).
