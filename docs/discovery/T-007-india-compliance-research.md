# T-007 India Compliance and External Platform Research

Agents 01 + 08 + 10, researched on 2026-11-08 from official and reputable secondary sources. **This is not legal or tax advice.** Every item marked ⚖ needs review by qualified counsel or a CA before launch.

Confidence levels: H = high, M = medium, L = low.

## 1. Data protection: DPDP Act 2023 and DPDP Rules 2025

The Rules were notified as G.S.R. 846(E) on 13 Nov 2025.

### Commencement timeline

| Rules | In force from | Confidence |
|---|---|---|
| Rules 1, 2, 17-21 (Board) | Immediately | H |
| Rule 4 (Consent Managers) | ~13 Nov 2026 | H |
| Rules 3, 5-16, 22, 23 (notice, security, breach, retention, children, SDF, rights, cross-border) | ~13 May 2027 | H |

In early 2026 MeitY consulted on compressing the timeline to 12 months, which would make it ~13 Nov 2026. No amendment had been notified at the time of research (L). ⚖ Check the Gazette.

### Obligations that matter here

| Topic | Obligation |
|---|---|
| Notice (Rule 3) | Standalone and plain language. Itemised data with purposes, withdrawal as easy as giving consent, how to exercise rights, how to complain to the Board. |
| Rights (Rule 14) | Respond within ≤ 90 days. |
| Breach (Rule 7) | Inform affected principals "without delay". Initial notice to the Board without delay, detailed report within 72 hours. No materiality threshold. |
| Retention (Rule 8) | Keep personal data, traffic data and processing logs at least 1 year. Erase once the purpose is served. The 3-year inactivity erasure rule applies only to very large platforms. |
| Children (under 18) | Verifiable parental consent (Rule 10 methods). No tracking, behavioural monitoring or targeted ads aimed at children (s.9(3)). |
| SDF (Significant Data Fiduciary) | Designated by government notification; there is no numeric threshold. |
| Cross-border transfer | Allowed unless a country is on the negative list (none notified yet). RBI payment-data localisation still applies. |
| Penalties | Up to ₹250 cr. |

### Who is the Data Fiduciary for guest data

- An individual host processing for personal or domestic purposes is likely outside the Act (s.3(c)(i)).
- The **platform** determines means and its own purposes, so it is most likely the **Data Fiduciary for guest data** (M). ⚖
- Business hosts (planners, corporates) are fiduciaries, with the platform as their processor.

## 2. Gifts, escrow, wallet, payouts

**RBI Payment Aggregator Master Directions, 15 Sep 2025:**

- Escrow at a scheduled bank.
- A PA may not run a marketplace.
- Settlement on the merchant's instruction is allowed only to entities that directly deal with the customer in the underlying transaction.
- Non-bank PAs had to apply by 31 Dec 2025.

**Consequence:** collecting guest money into the platform's own account and paying hosts later is PA activity, which the platform must not do. This is exactly what Katha does today (C-1 / S-1).

**Razorpay Route after the Directions (H):**

- The merchant needs turnover > ₹40 lakh domestic (GST-3B proof) in FY25 or FY26.
- Payer-payee transparency: a linked account must "directly interface with your customers to provide goods or services".
- Razorpay reviews the written use case. Non-compliant accounts lost Route on 1 Jan 2026.
- **A host receiving shagun provides no goods or services to the guest, so gift splitting probably fails this test, and a new company fails the turnover gate.** (M) ⚖

**Other findings:**

- Linked accounts: penny-tested bank account or VPA; settlement in about 2 working days; refund-and-reverse supported.
- UPI P2P *collect* requests stopped from 1 Oct 2025. P2P by intent or QR still works.
- **Wallet:**
  - A stored, withdrawable or third-party-spendable balance is a PPI and needs RBI authorisation.
  - A closed-system PPI (spendable only on the platform's own goods, no cash-out) needs no authorisation.
  - An April 2026 draft PPI Direction may tighten this.
- **Influencer payouts:** paying the platform's own liabilities (commission) from its own current account via RazorpayX Payouts is an ordinary vendor payment (H).
- **Media revenue share:** if the platform collects money *for* uploaders (marketplace model), the PA issue reappears. If the platform sells as **principal** under a licence and pays royalties, it is an ordinary payable (M). ⚖

## 3. Tax ⚖ (CA review)

**GST:**

- Domestic online digital content / templates: 18% GST (SAC 998431 or 998439 to be confirmed).
- B2C place of supply is the recipient's location on record, so the buyer's state must be stored.
- Commission on gifts: GST on the commission only.

**E-commerce operator (s.52 / s.24):**

- Under the **marketplace** model the platform is an ECO: compulsory registration and 0.5% TCS (GSTR-8).
- Under the **principal** model there is no s.52 TCS. Gifts are outside s.52.

**Income-tax Act 2025** (payments from 1 Apr 2026, TDS consolidated in s.393):

| Payment | TDS rate | Threshold per FY |
|---|---|---|
| Affiliate commission (ex-194H) | 2% | ₹20,000 |
| Professional / creative fees (ex-194J) | 10% | ₹50,000 |
| Perks / free goods (ex-194R) | 10% | ₹20,000 |
| E-commerce TDS (ex-194-O) | 0.1% | marketplace model only |

Payees without a PAN attract a higher rate.

**Other tax points:**

- **E-invoicing:** B2B once aggregate turnover (AATO) exceeds ₹5 cr; B2C is excluded.
- **Gifts received by hosts:** gifts from non-relatives above ₹50,000 are taxable, except on the recipient's own marriage. The platform gives a gift statement and a disclaimer, and **no tax advice**.

## 4. Consumer protection

**E-Commerce Rules 2020:**

- Entity details and a grievance officer.
- Complaints acknowledged within 48 hours and resolved within 1 month.
- Total price shown with all charges.
- Refund and cancellation terms disclosed.

**Consumer Protection (E-Commerce) Amendment Rules 2026** (notified Sep 2026, in force **1 Jan 2027**; M-H, ⚖ read the Gazette text):

- A discounted price must be shown next to the **lowest price of the preceding 30 days**.
- Sponsored listings must be disclosed.
- Annual dark-pattern self-audit, with the certificate displayed.
- Express consent for data use.
- Integration with the National Consumer Helpline (NCH).

**CCPA Dark Patterns Guidelines 2023** ban 13 patterns. Those most relevant here: false urgency, drip pricing, basket sneaking, confirm-shaming, interface interference, disguised ads.

**Consequence for the product:**

- A "Trending" label needs real data behind it.
- No fake timers and no "only N left" on digital goods.
- GST-inclusive price shown upfront.
- No pre-ticked add-ons.

## 5. IT Act intermediary obligations (gallery UGC)

**IT Rules 2021:**

- Terms, privacy policy and grievance officer.
- Preserve removed content and records for 180 days.

**IT (Amendment) Rules 2026** (notified 10 Feb 2026, in force 20 Feb 2026; ⚖ confirm the sub-rules):

| Item | Time limit |
|---|---|
| Government or court takedown order | 3 hours |
| Grievance disposal | 7 days |
| Urgent complaint | 36 hours |
| Specified content (e.g. non-consensual intimate images) | 2 hours |
| User reminder of terms | At least every 3 months |

**Synthetically generated information (SGI):** an AI tool that creates or alters realistic media must label it prominently and embed permanent metadata or an identifier (C2PA).

**CSAM:** prohibited. Storing it is an offence. Report to police or cybercrime.gov.in and preserve the material.

## 6. Influencer advertising

- **ASCI guidelines:** disclose a material connection upfront, and affiliate commission counts as one. Use labels such as "Ad", "Collaboration" or "Partnership", superimposed on images and stories. The advertiser (the platform) shares responsibility.
- **CCPA endorsement guidance:** penalties up to ₹10 lakh (₹50 lakh for repeat offences) and endorsement bans.

## 7. Messaging

**WhatsApp Business Platform** (H):

- Priced per delivered template message since 1 Jul 2025.
- From 1 Oct 2026, utility messages inside the service window, and service messages beyond 1,000 free per month, are charged.
- **Opt-in is required**: the person must give their number and opt in to messages from the named business.
- **Meta lists "invitation to a celebration" as a marketing example.**
- If the platform's own WABA sends to guests who never opted in, that is a policy violation and risks quality drops and bans.
- `wa.me` click-to-chat from the host's own WhatsApp is the compliant default. Automating personal WhatsApp is prohibited.

**SMS (TRAI TCCCPR):**

- Register the entity, header and templates on DLT.
- Header suffixes `-P/-S/-T/-G` since May 2025.
- URLs in templates must be whitelisted (M).

**Email:**

- Gmail bulk senders (5,000+/day): SPF, DKIM, aligned DMARC and RFC 8058 one-click unsubscribe. Enforcement moved to rejections in Nov 2025.
- Outlook and Yahoo have similar rules.

## 8. Social APIs

**Instagram content publishing:**

- Professional (Business or Creator) accounts only.
- ~100 API posts per 24 hours.
- Media must be on a public URL.

**Facebook:** Pages only.

**YouTube:**

- Uploads from unaudited API projects are locked to private.
- An upload costs ~1,600 of the 10,000 default daily quota units.

**Prohibited across platforms:** automated likes, follows or comments; scraping; posting without an explicit user action.

**Default:** native share intents. API publishing is opt-in, with preview and confirmation per post.

## 9. Google Maps

- The Maps Embed API is free (key restricted by referrer). Maps URLs are free and need no key.
- Caching: Place IDs may be stored indefinitely, latitude/longitude for up to 30 days (M).
- Store the address and Place ID, embed the iframe, and use a QR code or Maps URL in downloadable invites.

## 10. Razorpay specifics (H)

**Webhooks:**

- HMAC-SHA256 of the raw body with the **webhook secret**.
- Expect duplicates; dedupe on `x-razorpay-event-id`. Order is not guaranteed.
- Retries for ~24 hours.
- Keep the old secret during rotation.

**Signatures and idempotency:**

- Checkout signature: HMAC(`order_id|payment_id`, key_secret).
- `X-Payout-Idempotency` is mandatory on payouts.

**Refunds:**

- Normal refunds take 5-7 working days. Instant ("optimum") refunds are available.
- No normal refund after 6 months.

**Settlement:** T+2 working days.

**Cards:** never stored; tokenised by Razorpay.

## Top compliance-driven architecture requirements

1. **The platform never holds guest gift money.** R1/R2 gifting goes guest → host directly by UPI intent or QR. Route split settlement only after written approval from the provider and counsel. No withdrawable wallet.
2. **Consent and notice service:** versioned notices, consent per purpose and per channel, withdrawal, a consent-manager hook, and audit.
3. **Data-principal rights workflow** (90-day SLA), host import attestation, and a "remove me" link on every invite.
4. **Children's-data guard:** event-type flag, no profiling or ads, a parental-consent path, and host-parent control of child media.
5. **Breach and logging operations:** 72-hour breach clock, 1-year processing-log retention, and a retention/erasure scheduler. AI source files are deleted after extraction.
6. **UGC trust and safety:**
   - report button;
   - SLA timers (2 h / 36 h / 3 h / 7 days);
   - CSAM hash matching and a nudity classifier;
   - 180-day preservation vault;
   - SGI labelling plus C2PA metadata.
7. **Messaging gateway with a consent registry:**
   - assisted sending by default;
   - WhatsApp API only for opted-in guests;
   - DLT-registered SMS;
   - email authentication and one-click unsubscribe.
8. **Pricing integrity:**
   - 30-day price history for strike-through prices;
   - GST-inclusive totals;
   - no false urgency;
   - annual dark-pattern self-audit artefact.
9. **Tax and payout engine:**
   - PAN and penny-drop checks;
   - configurable GST/TDS/TCS rules;
   - per-payee TDS thresholds;
   - invoices with the buyer's state;
   - idempotent payouts;
   - media sales on the principal model.
10. **Payment integration hardening:**
    - raw-body HMAC verification;
    - event-ID dedupe;
    - out-of-order state machine;
    - idempotency keys;
    - settlement reconciliation;
    - no card storage.

## Sources (selected)

- DPDP:
  - https://www.scconline.com/blog/post/2025/11/14/meity-notified-digital-personal-data-protection-rules-2025/
  - https://www.dpdpa.com/dpdparules/rule7.html
  - https://www.dpdpa.com/dpdparules/rule8.html
  - https://www.dpdpa.com/dpdparules/rule10.html
  - https://www.dpdpa.com/dpdparules/rule14.html
  - https://www.storyboard18.com/digital/meity-seeks-industry-views-on-fast-tracking-dpdp-act-rollout-proposes-12-month-compliance-timeline-88332.htm
- RBI PA Directions:
  - https://www.medianama.com/2025/09/223-explained-rbi-master-direction-payment-aggregators/
  - https://indiacorplaw.in/2025/10/09/decoding-rbis-overhaul-of-the-payment-aggregator-directions/
- Razorpay:
  - https://razorpay.com/docs/payments/route.md
  - https://razorpay.com/docs/payments/route/faqs.md
  - https://razorpay.com/docs/webhooks/validate-test.md
  - https://razorpay.com/docs/api/x/payout-idempotency/make-request.md
  - https://razorpay.com/docs/payments/refunds/refund-speed.md
  - https://razorpay.com/docs/payments/settlements.md
- PPI: https://www.azbpartners.com/bank/decoding-the-key-changes-proposed-under-the-simplified-master-direction-on-prepaid-payment-instruments-issued-by-the-rbi/
- Tax:
  - https://india-briefing.com/news/section-393-income-tax-act-2025-tds-rules-rates-compliance-guide-44450.html/
  - https://www.terra-insight.com/insights/new-income-tax-act-2025-tds-section-mapping
  - https://tallysolutions.com/gst/e-invoicing-threshold/
- Consumer protection:
  - https://www.livelaw.in/consumer-cases/government-amends-e-commerce-rules-to-strengthen-consumer-protection-550184
  - https://www.indialaw.in/blog/consumer/consumer-protection-e-commerce-amendment-rules-2026/
- IT Rules 2026:
  - https://www.barandbench.com/amp/story/news/law-policy/centre-amends-it-rules-to-regulate-ai-generated-content-takedown-timelines-reduced
  - https://www.hlc.com/en/publications/india-introduces-mandatory-labelling-for-ai-and-3hour-takedown-for-illegal-content
- WhatsApp:
  - https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing.md
  - https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in.md
  - https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization.md
- Email: https://support.google.com/a/answer/81126
- Social and maps:
  - https://developers.facebook.com/docs/instagram-platform/content-publishing
  - https://developers.google.com/maps/documentation/embed/usage-and-billing
