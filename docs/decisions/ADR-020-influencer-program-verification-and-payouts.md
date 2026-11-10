# ADR-020: Influencer program, just-in-time verification and payouts

- Status: **Accepted** (owner decisions OD-09, OD-09a, L-12..L-14; 2026-11-10)
- Date: 2026-11-10
- Deciders: business owner, Agents 00, 08, 05 and 10

## Context

- Anyone can be an influencer.
- Influencers must be able to start in seconds: come to the dashboard, take a promo code, promote.
- Neither the influencer nor the admin should carry verification work.
- Every detail must remain available for later cross-checks.
- Commissions cannot be split at payment time (RBI PA Directions). TDS requires a PAN.

## Decision

1. **Instant signup.**
   - The influencer logs in with email or Facebook and receives a promo code, a referral link and a QR code at once.
   - Social handles are optional (Instagram, Facebook, YouTube, others).
   - Earnings accrue in the ledger as PENDING from the first referred sale.

2. **Commission scope.** Template purchases and photo downloads, for hosts referred through the influencer's link, referral, coupon or promo code. Rates are versioned per influencer, template and campaign. Each commission stores the agreement version it used.

3. **Verification just in time**, at the first payout request (the trigger is an admin setting):
   - The influencer submits PAN + bank account **or** UPI ID.
   - Automatic checks:
     - the PAN is valid and the name on it;
     - the bank/UPI account holder's name (penny drop or VPA validation);
     - the PAN-bank name match score;
     - duplicate PAN or bank across influencers;
     - self-referral and same-instrument purchases.
   - The influencer is **auto-approved** when the names match and every fraud check passes.
   - **Mismatch cases** go to a separate admin tab that shows the signup and verification details for contact.
   - Evidence (results, provider reference IDs, timestamps) is stored encrypted. PAN is stored hashed, masked and encrypted. Bank/UPI details are kept as provider tokens.

4. **Payouts.**
   - **AUTO or MANUAL mode** is an admin toggle with maker-checker.
   - A payout runs only after automated checks, which produce a proof bundle the admin can cross-verify:
     - captured and reconciled payment;
     - refund window passed;
     - no chargeback;
     - valid attribution;
     - verified PAN/bank;
     - TDS at 2%, computed.
   - Payouts go through Cashfree Payouts (RazorpayX as fallback) with idempotency keys.
   - The ₹3-5 transfer fee is **deducted from the influencer's payout** and shown on the statement (admin-changeable).

5. **Collaboration and affiliate suite.**
   - Collaboration campaigns: influencers promote InvitationHub's own social channels.
   - Marketing kit: assets, captions with the ASCI disclosure helper, deep links and QR codes.
   - Tiers, leaderboards and bonuses.
   - Real-time analytics: clicks, signups, sales, commission states.
   - Detailed feature design happens in Phase 4.

## Consequences

- Verification cost is incurred only for influencers who reach a payout.
- The admin's workload is limited to mismatch and risk cases.
- TDS deposit and returns are filed by a CA from system-generated reports ⚖.
