# GATEWAY_RESEARCH.md: payment gateway and split-settlement research

> **Owner decisions after this research (2026-11-09).** OD-04: gifts go directly to the host's UPI with **no gift fee** (no host gifting fee and no guest fee at launch). OD-23: Cashfree + Razorpay (+PayU). The fee recommendations in §E.1, §E.3, §F.5 and §G are kept as research only. OD-04a (2026-11-11) keeps a UPI intent button with QR / copy fallback despite §A.3, with failure tracking. See `docs/orchestration/OWNER_DECISIONS.md`.


| Field | Value |
|---|---|
| Owner | Agent 08 (Payment & Revenue) |
| Date checked | **2026-11-09** (every source in §Sources was read on this date, except S33, S74 and S76, which returned 403 or were not opened, as noted there) |
| Status | Decision research. **Not legal advice.** **COUNSEL** = needs a written opinion from Indian payments counsel. |
| Related | `PAYMENT_ARCHITECTURE.md` §2, `LEDGER.md`, `TAX_AND_PAYOUT_COMPLIANCE.md`, `BUSINESS_RULES.md` (BR-40..49) |

Confidence: **H** = primary official text; **M** = official vendor docs or consistent reports; **L** = single, secondary or conflicting source. `UNKNOWN: confirm with sales` = no published figure, so none is given.

**Bottom line.** The owner's gift model (the gateway splits each gift at payment time into X% for the platform, Y% for the influencer and the rest for the host) **cannot be built on the current RBI text with any mainstream payment aggregator (PA)**. Template and media sales work on any gateway, but influencer shares must be paid **later, from the platform's own account**. The compliant gift path is G1: the guest pays the host **directly over UPI P2P**, and the host pays the platform a separate fee.

---

## A. Regulatory feasibility

### A.1 What the RBI text says

The source is the RBI (Regulation of Payment Aggregators) Directions, 2025, RBI/DPSS/2025-26/141, dated 15 Sep 2025 [S1].

| Provision | Effect on InvitationHub | Conf. |
|---|---|---|
| Para 4(i): a PA aggregates customer payments to merchants "for purchase of goods, services or investment products". Para 4(f): a merchant sells goods or services. | A gift is not a purchase, and the host sells nothing. | H (text), M (reading) |
| Para 16(a), Table 1, escrow debit (i): pay onboarded merchants "towards sale of goods/services/investments". | A host is payable under (i) only as a merchant making a sale. | H |
| Table 1, debit (iv): pay a third party on the merchant's direction only if merchant turnover is above ₹40 lakh **and** the third party "is the payee that interfaces with the payer for purchase / delivery of goods, services…". | The host and the influencer both fail the second condition. A new InvitationHub probably fails the ₹40 lakh turnover test too. | H |
| Para 13(a)-(b): merchant CDD under the KYC Master Direction (CKYCR; below ₹40 lakh turnover: PAN + contact-point verification + OVD). | A PA-settled host becomes a KYC'd merchant. | H |
| Para 10(c): extra charges must be shown to the payer before payment. | Any guest convenience fee must be disclosed. | H |
| Para 5(b) and 6(a): a non-bank PA needs RBI authorisation and ₹15 crore net worth (₹25 crore by year 3). | Collecting gifts and disbursing them would be unauthorised aggregation. | H |
| Razorpay Route: a linked account "must directly interface with your customers to provide goods or services". Turnover above ₹40 lakh, proven by GST-3B. Non-compliant accounts lost Route on 1 Jan 2026 [S2][S3]. | The reading is applied in practice. | H |

### A.2 Answers

1. **Can a PA split a gift to a non-selling individual host?** As written, **no**. The host fits neither debit (i) nor debit (iv) [S1][S2]. Razorpay's VPA page still lists "affiliate payouts" and `individual` accounts [S4], which contradicts its FAQ, so get the position in writing. Other PAs publish nothing but are bound by the same Directions: `UNKNOWN: confirm with compliance`. Conf. M-H. **COUNSEL.**
2. **Is the host a sub-merchant needing KYC?** If a PA agreed to settle to the host, yes: PAN, bank or VPA verification and CDD [S1 §13][S12]. KYC does not turn a gift into a sale. Conf. H.
3. **Can influencers be split at payment time?** **No**, because they do not interface with the payer [S1][S2]. The platform keeps 100%, books Y% as its own liability, and pays it after the refund window through Payouts. TDS applies under s.393(1) of the Income-tax Act 2025 (formerly 194H) at 2% above ₹20,000 per year [S39]. Confirm with a CA. Conf. H.
4. **Alternatives:**

| Option | Assessment | Verdict |
|---|---|---|
| Host as merchant of record | Fails the "sale" test. Per-host KYC. | Not viable without a PA's written approval. **COUNSEL** |
| Bank escrow or "nodal" product | PA escrow debits are restricted [S1]. A bank escrow for P2P gifts is untested; terms `UNKNOWN: confirm with bank`. | Research later. **COUNSEL** |
| Platform collects, then disburses | Unauthorised PA activity [S1 §5-6]. | **Do not build** |
| **Direct UPI P2P to the host's VPA, platform fee charged separately (G1)** | P2P is free [S32 Q16]. The platform never touches the money. | **Recommended** |

### A.3 UPI rules that shape G1

- P2P **collect** requests ended on 1 Oct 2025, so the platform cannot request money for the host [S36]. Conf. M.
- **P2P intent is disallowed.** Payer PSPs must block initiation modes 04/05 under NPCI OC-76A of 12 Mar 2024 [S37]. Use **a scannable QR plus "copy UPI ID"**, not a `upi://pay` button. Conf. M (secondary copy; confirm on npci.org.in).
- QR "share & pay" (uploading a screenshot) has a ₹2,000 cap [S37]. Conf. L-M.
- There is no payment callback, so gifts are guest-declared and host-confirmed.

### A.4 For counsel

(a) Any structure that lets a PA settle gifts to a non-selling host. (b) Whether displaying a host's VPA and QR creates any payment-system obligation. (c) A bank-escrow alternative. (d) Whether PA "platform fees" on UPI ≤₹2,000 and RuPay debit fit the 14 Sep 2026 notification barring "direct or indirect" charges [S34]. (e) Gift tax disclosures for hosts.

---

## B. Gateway comparison

### B.1 Split products

| Gateway | Product | Eligibility | Individuals? | UPI ID recipient? | Onboarding / KYC | Settlement | Refunds | API · sandbox |
|---|---|---|---|---|---|---|---|---|
| **Razorpay** [S2-S5][S8] | Route; RazorpayX Payouts | Turnover >₹40 lakh (GST-3B) **and** recipient supplies goods or services; review 5-7 business days | `individual` type exists; FAQ excludes non-suppliers | **Yes**, ₹1 lakh per transfer and per day; live mode only | Account → stakeholder → product config; penny drop or VPA name match | VPA <60 s (P95); bank per schedule; holds possible | Transfer reversal by API or dashboard | Yes · webhooks · test mode |
| **Cashfree** [S11-S14] | Easy Split; Payouts | Account manager enables; RBI criteria unpublished: `UNKNOWN` | Yes | **Yes** (bank or VPA) | PAN; GSTIN above ₹20 lakh; KYC review | T+1 default; instant cycles; ≤5 vendors per order; hold ≤45 days | Pro-rata vendor debit | Yes · webhooks · self-serve sandbox |
| **PayU** [S15][S16] | Split Settlements (child merchants) | `UNKNOWN` | Not stated | Not stated | Child-merchant API (PAN, bank) | T+1 | Capped at each party's share; split cannot be cancelled | Yes · UAT |
| **PhonePe PG** [S18] | Split Settlements | `UNKNOWN` | "Sub-merchant" | Not stated | `UNKNOWN` | "Moment payment is confirmed" | `UNKNOWN` | REST/SDK · sandbox `UNKNOWN` |
| **Paytm PG** [S20] | Split Settlement | Account manager enables on the MID | Business PAN required | Not stated | PAN, penny drop | T+1 | `splitRefundInfo` | Yes |
| **Easebuzz** [S22] | Slices; Wire | `UNKNOWN` (RBI CoA 252/2025) | Not stated | Not stated | KYC API | "Instant or scheduled" | Dashboard | API · webhooks |
| **CCAvenue** [S24] | Split Payments, Sub-ID | `UNKNOWN` | Not stated | Not stated | `UNKNOWN` | T+1 / T+2 | `UNKNOWN` | `UNKNOWN` |
| **Juspay** [S26][S29] | Orchestrator; own PA (HyperPG) | Splits only within **one** PA, which onboards recipients | Per PA | Per PA | By the PA | Per PA | Full and partial | Yes |

Stripe India is excluded: invite-only since May 2024, and "separate charges and transfers" is not supported [S30][S31].

### B.2 Charges (published list prices, excluding GST)

| Gateway | UPI | RuPay debit | Other cards | Netbanking | Split fee | Payout per transfer | Setup / AMC | GST |
|---|---|---|---|---|---|---|---|---|
| Razorpay [S5-S7] | 2% "platform fee"; QR 0.99% | 2% | 2% (corporate 2.15%, international up to 3%) | 2% | Pricing page "0.1% + Platform Fees"; docs example 0.25%: **confirm** | IMPS/UPI ₹4 / ₹6 / ₹9 (<₹1,000 / ≤₹25,000 / above); NEFT ₹5 | ₹0 / ₹0 | 18% |
| Cashfree [S9][S10] | 1.95%; **0%** for new sign-ups from 21 Jul 2026 to 31 Mar 2027, up to ₹20 lakh GMV (GST still charged on 1.95%) | 1.95% | 1.95% (international 2.99%) | 1.95% | 0.20% ("per split"); page also shows 0.25% | IMPS/UPI ₹6 / ₹8 / ₹15; NEFT ₹3 / ₹5 / ₹8 (page undated) | ₹0 / ₹0 | 18% |
| PayU [S17] | "Varies": `UNKNOWN` | `UNKNOWN` | 2% (Amex/Diners 3%) | 2% | `UNKNOWN` | `UNKNOWN` | ₹0 / ₹0 | "Extra" |
| PhonePe [S19] | 1.99%; "FREE*" offer (undated) | Not itemised | 1.99% | 1.99% | `UNKNOWN` | `UNKNOWN` | ₹0 / ₹0 | Not stated |
| Paytm [S21] | 1.99% on all methods | Same | Same | Same | `UNKNOWN` | `UNKNOWN` | ₹0 / ₹0 | 18% |
| Easebuzz [S23] | Custom, disclosed after the agreement: `UNKNOWN` | | | | | | | |
| CCAvenue [S25] | Not listed | 2% (page dated 2020) | 2% (international 4.99%) | 2% | `UNKNOWN` | `UNKNOWN` | ₹0; ₹1,200/yr ASUC | "As applicable" |
| Juspay | Pricing page returns 404: `UNKNOWN` | | | | | | | |

---

## C. "Zero extra charges": the reality

1. **MDR in 2026.** UPI P2P is free [S32 Q16]. UPI P2M **≤₹2,000** and **RuPay debit** remain zero-MDR under the gazette notification of 14 Sep 2026 [S34]. NPCI announced **0.4% MDR, capped at ₹300**, on UPI P2M **above ₹2,000** from 15 Oct 2026; it may not be passed to buyers [S32 Q3, Q5, Q34][S33]. On 13 Oct 2026 NPCI **deferred** it to "immediately post Diwali on a date to be notified separately" [S44]. As of 6 Nov 2026 no date had been announced, and the Supreme Court had declined to stay the framework [S43]. Plan for the MDR to arrive. Conf. M. A Bill removing the statutory zero-MDR rule was introduced in Aug 2026 [S41].
2. **Gateway fees are separate from MDR.** Razorpay calls its 2% "a platform/technology fee, not MDR" [S6]. Every gateway with a published price charges about 1.95-2% plus 18% GST, even on UPI. Its legality is item A.4(d).
3. **No gateway offers free splits or payouts.** Split fees run 0.1-0.25%, and payouts cost ₹3-₹15 plus GST each. Only UPI P2P (G1) is truly zero. Cashfree's 0% offer is time-limited and still charges GST.

| Cost per transaction (list price, with 18% GST) | Razorpay | Cashfree | Paytm |
|---|---|---|---|
| ₹999 template via UPI | **₹23.58** | ₹22.99; on the offer **₹3.51** | ₹23.46 |
| Influencer payout (<₹1,000, batched monthly) | ₹4.72 | ₹7.08 | `UNKNOWN` |
| ₹1,000 gift via G1 (direct P2P) | **₹0** | **₹0** | **₹0** |
| ₹1,000 gift via split (hypothetical, *if* approved) | ₹23.60 + ₹1.11 to ₹2.77 = **₹24.7-26.4** | ₹21.40 + GST = **₹25.25** (fee base unconfirmed) | n/a |

In the hypothetical split, fees would eat about half of the platform's ₹50 commission. If the fees came out of the host's share instead, the host would receive about ₹914, not ₹940.

---

## D. Switchable gateway

### D.1 What is portable

| Item | Portable? | Note |
|---|---|---|
| Merchant account and KYC | No | Onboard on both gateways in advance. |
| Host linked accounts (G2) | **No** | Each PA runs its own KYC [S1 §13]. |
| Influencer beneficiaries | Data yes; registration no | Keep verified details in our DB and register them lazily [S12]. |
| G1 host VPAs | **Yes** | No provider is involved. |
| Saved cards and tokens | No | A token is unique to card + token requestor + merchant [S38]. Low impact. |
| Balances, settlements, pending refunds, disputes | No | They complete on the **originating** provider. |
| Webhooks and IDs | No | Normalise them in the adapter. |

### D.2 Juspay: not now (Conf. M)

- Razorpay and Cashfree (Jan 2025) [S27] and Paytm (Mar 2025) [S28] said they would stop integrating through third-party orchestrators. Juspay's docs still list them [S26], so that is `UNKNOWN: confirm`.
- Splits cannot span two PAs.
- Juspay is also a competing PA [S29].
- Pricing is unpublished.
- Two direct adapters are cheaper at our volume.

### D.3 Architecture (extends `PaymentProvider` in `PAYMENT_ARCHITECTURE.md` §2)

1. **Neutral model.** Internal IDs are canonical. Rows carry `(provider, provider_ref)`. Amounts are in paise. The ledger is the source of truth.
2. **Adapter.** Capability flags (`split`, `vpaPayout`, `upiIntent`), normalised status, error and event enums, one webhook endpoint per provider, idempotency on `(provider, event_id)`, and polling as a fallback.
3. **Routing rules.** Config-driven by product, method and health, with weights. The provider is **pinned to the order** for life.
4. **Dual onboarding.** Merchant and payout accounts are live on both providers. Send 2-5% of traffic to the fallback to keep it warm.
5. **Kill switch.** A per-provider `accepting_new` flag plus an error-rate circuit breaker. New orders fail over within seconds.
6. **Drain mode.** The old provider keeps handling webhooks, refunds, chargebacks and reconciliation for at least 120 days.
7. **Contract tests** run against both sandboxes in CI, plus a quarterly failover drill.

---

## E. Recommendation

### E.1 Choice (Conf. M)

- **Primary: Cashfree** (PG + Payouts). Lowest published rate (1.95%), a 0% UPI offer until 31 Mar 2027, published split and payout prices, individual and VPA vendors, and a self-serve sandbox [S9-S14]. Caveat: RBI fined Cashfree ₹3.1 lakh in Mar 2026 for a non-permissible escrow debit [S40].
- **Fallback: Razorpay** (PG + RazorpayX). The clearest written criteria, instant VPA settlement, and ₹4 small payouts [S2][S4][S7].
- **Gifts: G1** on neither gateway. The gifting-feature fee is a normal platform sale, and the influencer's Y% applies to it.
- **The section F scan does not change the primary or fallback.** Before signing, get written quotes from **PayU** (its pages conflict on UPI: 0%, 0.45% or "varies" [S17][S48]), **PhonePe PG** (offer terms unverifiable), and **Airpay** (lowest published debit-card rate [S49]). Move the primary to whichever written quote beats Cashfree's 1.95% for UPI once Cashfree's offer ends on 31 Mar 2027.
- **Routing and switching:** see the combo in **H.4-H.5**.
- **Host-wallet idea:** not lawful without a licence; see **G**.

### E.2 Questions to send to gateways in writing

1. Under RBI PA Directions 2025, Table 1 debit (i) or (iv), will you approve settling a **gift** (no goods or services) to the host's bank account or VPA, with our commission retained? Under which MCC?
2. If yes: what KYC (PAN, CKYCR, CPV, OVD) and turnaround apply to an individual host with no GST?
3. Does any split product require **our** turnover above ₹40 lakh? How do you assess a first-year company, and is a self-declaration accepted?
4. Can a referring influencer who never interacts with the payer be a linked account or vendor? If not, confirm that Payouts from our own balance is acceptable.
5. Please give full pricing in writing: fee by method (UPI ≤/>₹2,000, RuPay debit, other debit, credit, netbanking), the split fee **and its base**, payout fees by slab, setup, AMC and minimums, GST, and each offer's end date.
6. Do you add the 0.4% UPI MDR on top of your platform fee? On what basis do you charge on UPI ≤₹2,000 and RuPay debit after the 14 Sep 2026 notification?
7. For VPA recipients: what are the limits, the name-match rule, the fee and the failure handling?
8. After a settled split, how is a refund recovered? What are the timelines, the partial-refund rules and the chargeback liability?
9. What are the settlement timelines (T+n), the cost of instant settlement and the hold rules?
10. Is the split product in sandbox with VPA recipients? Please list the webhook events and rate limits.
11. If the contract ends, how long will you keep processing refunds, chargebacks and settlements? Can recipient KYC be reused through CKYCR?
12. Are there any exclusivity, minimum-volume or anti-orchestrator clauses?

### E.3 If no gateway approves the gift split

Ship **G1** permanently:

- **Payment.** The host's VPA is shown as a QR plus "copy UPI ID", with no intent link [S37].
- **Fee (research only; superseded by OD-04: no gift fee at launch).** The host pays a flat or tiered gifting fee. A percentage of gifts cannot be enforced, because the platform never sees the money.
- **Records.** Gifts are guest-declared and host-confirmed.
- **No wallet.** Never build collect-then-disburse [S1 §5-6].
- **Owner update.** Tell the owner that the X% + Y% cut at payment time is unavailable for gifts.
- **Revisit** only with a PA's signed approval or counsel-approved bank escrow (gated G2).

---

## F. Wider provider scan (owner follow-up, checked 2026-11-09)

This section adds 14 providers and goes deeper on the ones already in B-C. Prices exclude 18% GST. No provider publishes a separate UPI price above ₹2,000. The network MDR on those payments has been deferred (C.1).

### F.1 Price and settlement

| Provider | UPI | RuPay debit · other debit · credit · netbanking | Setup / AMC | Settlement · instant fee | Conf. |
|---|---|---|---|---|---|
| Razorpay [S6][S45] | 2% (QR 0.99%) | 2% · 2% · 2% · 2% | ₹0 / ₹0 | T+1. Same-day **+0.15-0.20%**; on-demand **0.20-0.30%** | H |
| Cashfree [S9][S10] | 1.95%; **0%** offer to 31 Mar 2027 (new merchants, ₹20 lakh GMV) | 1.95% on all | ₹0 / ₹0 | T+1 default; instant **0.30%** | H |
| PhonePe PG [S19] | 1.99%; "FREE*" offer, terms undated | 1.99% (not itemised) | ₹0 / ₹0 | `UNKNOWN` | L |
| Paytm PG [S21][S46] | 1.99% "on all transactions" | Same | ₹0 / ₹0 | Batch T+n; real-time settlement claimed at "no additional charges" | M |
| PayU [S17][S48] | **Conflict**: pricing page says "varies"; plugin page says **0%** | Plugin page: 0% · 0.90% · 1.95% · 1.95%. Pricing page: 2% cards and netbanking | ₹0 / ₹0 | T+2 "generally"; same-day at a "nominal charge" | L |
| Easebuzz [S23] | Custom, after agreement | Custom | `UNKNOWN` | `UNKNOWN` | L |
| Pine Labs Online (Plural) [S53] | "Custom pricing based on volumes" | Custom | `UNKNOWN` | `UNKNOWN` | M |
| Juspay HyperPG [S54] | Not published | — | — | — | L |
| Zaakpay [S60] | No official rate card; a third party reports 0% | Third party reports about 1.9% | AMC reports conflict | `UNKNOWN` | L |
| BillDesk [S61] | Quote-only; enterprise focus | — | — | — | L |
| Airpay [S49][S50] | **Not listed** | Debit **0.45%** (<₹2,000) / 0.95% (>₹2,000) · credit 1.90% · netbanking 1.45-1.75% | "One time or recurring rental fees as applicable" | Next working day; instant `UNKNOWN` | M (PDF undated) |
| Instamojo [S51] | 2% + **₹3** per transaction | Same; corporate cards 3% + ₹3 | ₹0 on basic plans; paid plans ₹4,999-₹12,999 a year | T+3; faster for a "nominal extra fee" | M |
| CCAvenue [S24][S25] | See B.2 | 2% | ₹0; ₹1,200 a year ASUC | T+1 / T+2 | L |
| Setu [S55] | UPI deep links only; price unpublished; collect flow being deprecated | n/a | `UNKNOWN` | As configured | L |

### F.2 Licence, penalties, payouts, splits, API and support

Authorisation dates are from RBI's certificate list, published 30 Oct 2026 [S42]. Penalties: only Cashfree's surfaced in searches of RBI and press for 2025-26, so check RBI's enforcement releases before signing. No independent, comparable support-quality data exists, so the last column uses operational signals only.

| Provider | RBI PA-O final authorisation | 2025-26 penalty | Payouts (fee) | Split (fee) | API: webhooks · idempotency · sandbox | Support / operations signal |
|---|---|---|---|---|---|---|
| Razorpay | 19 Dec 2023 | None found | RazorpayX ₹4/₹6/₹9 IMPS-UPI; ₹5 NEFT [S7] | Route 0.1% or 0.25% (B.2) | Yes · idempotency header **required** on payouts [S58] · test mode | Self-serve; extensive public docs |
| Cashfree | 19 Dec 2023 | **₹3.1 lakh, 9 Mar 2026** [S40] | ₹3-₹15 [S9] | Easy Split 0.2% | Yes · `x-idempotency-key` on writes [S57] · sandbox | Self-serve |
| PhonePe PG | 19 Sep 2025 | None found | Exists; fee `UNKNOWN` [S18] | Exists; fee `UNKNOWN` | Webhooks can repeat, so dedupe [S59] · UAT sandbox | New licence; offer terms opaque |
| Paytm (PPSL) | 26 Nov 2025 | None found | `UNKNOWN` | Exists; fee `UNKNOWN` [S20] | Webhooks and idempotency not stated | Was barred from onboarding new merchants from Nov 2022 until 2025 [S47]: backlog risk |
| PayU | 13 May 2025 | None found | `UNKNOWN` | Exists; fee `UNKNOWN` [S15] | UAT environment [S16] | Its own pricing pages conflict |
| Easebuzz | 10 Feb 2025 | None found | Wire; fee unstated [S23] | Slices [S22] | Webhooks · sandbox `UNKNOWN` | Quote-only |
| Pine Labs Online | 9 May 2025 | None found | Exists; fee unpublished [S53] | `UNKNOWN` | `UNKNOWN` | Quote-only |
| Juspay (HyperPG) | 6 Feb 2024 | None found | `UNKNOWN` | Only within one PA [S26] | Strong orchestration docs | A competing PA (D.2) |
| Zaakpay | 30 Apr 2025 | None found | `UNKNOWN` | `UNKNOWN` | `UNKNOWN` | No official rate card online |
| BillDesk | 31 May 2024 | None found | `UNKNOWN` | `UNKNOWN` | "Requires approval" [S61] | Not aimed at small merchants |
| Airpay | 22 Nov 2024 | None found | Exists; fee `UNKNOWN` [S50] | "Auto-split"; fee `UNKNOWN` | APIs; webhooks and sandbox not stated | Phone and email support published |
| AvenuesAI (CCAvenue) | 4 Mar 2024 | None found | `UNKNOWN` | Split Payments [S24] | `UNKNOWN` | Annual fee |
| Instamojo | **Not on the list**; its application was returned in 2023 [S42][S52] | n/a | — | — | — | Relies on an unnamed partner PA: **exclude** |
| Setu | **Not on the PA list** [S42] | n/a | — | — | SDKs | UPI-only service provider: **exclude** |

### F.3 Ranking for InvitationHub's flows

| Flow | 1 | 2 | 3 | Why |
|---|---|---|---|---|
| Template sales (₹499-₹2,999, mostly UPI) | **Cashfree** | **Razorpay** | **PhonePe PG** | Cashfree: lowest published UPI rate plus the offer, and an idempotent API. Razorpay: best docs, instant settlement at 0.20-0.30%. PhonePe: UPI-native, 1.99% with an offer. PayU moves up if a written quote confirms 0% UPI. |
| Media downloads | Cashfree | Razorpay | PhonePe PG | Same reasons. Avoid fixed per-transaction fees on small tickets: Instamojo's ₹3 is 3% on a ₹99 sale. |
| Influencer payouts (our liability, TDS) | **Cashfree Payouts**, NEFT ₹3-₹5 | **RazorpayX**, ₹4-₹9, mandatory idempotency | **Bank bulk NEFT** (bank tariff: `UNKNOWN`, confirm with bank) | Payouts are monthly, so instant rails are unnecessary. TDS and the ledger stay in-house whichever rail is used [S39]. |

### F.4 Cheapest realistic cost per ₹999 sale (with 18% GST)

- **UPI:** **₹3.51** on Cashfree's offer (GST only, until 31 Mar 2027 or ₹20 lakh GMV). **₹0** if PayU confirms 0% UPI in writing (its pages conflict). After the offers: Razorpay UPI QR at 0.99% is **₹11.67** (desktop QR only); the standard rate is **₹22.99** (Cashfree 1.95%).
- **Card:** a debit card on Airpay at 0.45% is **₹5.30**; PayU's plugin-page Visa/Mastercard debit rate of 0.90% is ₹10.61. Credit cards cost about **₹22.40** (Airpay 1.90%) to ₹22.99 (Cashfree 1.95%).

### F.5 Can anyone lawfully take a % of a guest's shagun before it reaches the host?

| Structure | Legality | Feasibility · UX · cost | Verdict |
|---|---|---|---|
| Bank escrow product | A bank needs no PA authorisation but follows the same Directions when it does PA business, including the Table 1 debits [S1 §3(a), §5(a)]. A tripartite escrow outside PA business, used for public micro-gifts, is untested. **COUNSEL** | Low: KYC per event, uncertain bank appetite; guest pays into a virtual account and waits for release; fees unpublished | No for launch |
| PA "gifting" or "donation/collections" use case | Donations work because the payee is an onboarded entity merchant. A gift to an individual is not a purchase [S1 §4(f), §4(i)]. No PA publishes an individual-gifting category. **COUNSEL** | Low: host KYC; about 2% + GST + split fee (C) | Only with a PA's signed approval (E.2 Q1) |
| Host as sub-merchant of a marketplace | Marketplace payees must be onboarded sellers [S1 §13(f)]. Calling a gift a "sale" would misdescribe it. | — | **No** |
| Guest pays a separate "gifting service fee" to the platform; gift goes P2P to the host | The fee is the price of a platform service, payable under debit (i) if shown before payment [S1 §10(c)]. It is not an MDR surcharge, because the gift never passes through the platform [S43]. Watch consumer-protection rules on drip pricing and on implying the fee is required to give a gift. **COUNSEL** | High · two steps per gift, lower conversion, guests can skip it · a ₹20 fee costs about ₹0.47 to collect, plus 18% output GST | **Viable add-on.** Use a flat fee, not a % of the gift, which cannot be verified |
| Closed-loop gift voucher | A closed-system PPI is exempt only if redeemable for the issuer's own goods and services, with **no cash withdrawal** [S56 §2.1]. A semi-closed gift PPI needs a PPI licence (₹5 crore net worth), is capped at ₹10,000 and is non-reloadable [S56 §4.5, §10.1]. | The host never receives money | **No**: it is not shagun |

**Plain answer: no.** No provider or licensed structure found on 2026-11-09 lets InvitationHub lawfully deduct a percentage from a guest's shagun before it reaches the host. The only exception would be a PA approving it case by case in writing, and none publishes such a use case. The lawful substitutes are a **host-paid gifting fee (G1)** and, optionally, a **flat, disclosed, guest-paid service fee** charged as a separate payment.

---

## G. Host-wallet shagun model (owner proposal, checked 2026-11-09)

**The proposal:** the guest pays the gift plus a ₹5-10 fee. The gift sits in a "wallet" in the host's dashboard. The host later withdraws the balance, less the fee, to a bank account.

**Straight answer:** InvitationHub cannot hold gift money in a host wallet without RBI authorisation. A host wallet only becomes lawful if a **licensed entity** holds the money and the money stays in **that entity's** product, not ours. No licensed provider publishes a "shagun to host" product today.

### G.1 Why a platform-held wallet is unlawful

| Rule | What it means here | Conf. |
|---|---|---|
| PA Directions 2025, §4(i) and §5(b): collecting customer payments and settling them onward is PA business, and a non-bank needs RBI authorisation [S1] | Collecting gifts and later paying them to hosts is exactly this activity. | H |
| §10(b): "A PA business shall not carry out marketplace business" [S1] | Even a licensed InvitationHub would need a **separate entity** for the PA, apart from the template marketplace. | H |
| Unauthorised aggregators must stop and close escrow accounts; new applicants "cannot start until authorised" [S64] | There is no grace period for starting first. | M |
| PPI Master Directions 2021: stored value usable later is a PPI. Only closed-system PPIs (issuer's own goods, **no cash withdrawal**) are exempt [S56 §2.1] | A wallet whose balance is withdrawn to a bank is not closed-system, so it needs a PPI licence. | H |
| Draft PPI Master Direction of 22 Apr 2026 (not final) [S62][S63]: keeps closed-system PPIs outside regulation; marketplace-issued PPIs need authorisation; full-KYC PPIs capped at ₹2 lakh balance and ₹2 lakh monthly debits; PPI-to-bank P2P capped at ₹25,000/month per one reading; gift PPIs non-reloadable, no cash-out, ₹10,000 cap | The draft tightens rules rather than opening a route. | M (draft; secondary summaries) |

### G.2 Ways to make it lawful

| Variant | Requirements | UX | Cost per ₹1,000 gift | Time to launch | Verdict |
|---|---|---|---|---|---|
| **(a1) Own PA licence** | Separate company. ₹15 crore net worth when applying, ₹25 crore by year 3. Escrow, audits and merchant KYC [S1 §6]. Queue: of 32 pending applications, 11 were authorised within a year; 12 were still waiting [S64]. | Best: one checkout | Gateway or bank acquiring cost plus ₹2-6 per withdrawal payout. Exact costs `UNKNOWN`. | 12-24+ months | Works in theory; not realistic now |
| **(a2) Own PPI licence** (host holds a full-KYC wallet) | ₹5 crore net worth, rising to ₹15 crore in 3 years. Escrow at a scheduled bank [S56 §4.5][S62]. Host must pass full KYC. Balance cap ₹2 lakh (draft), which large weddings can exceed [S63]. | Host does video KYC; withdrawals are limit-bound | `UNKNOWN` | 12+ months | Works in theory; the caps clash with large shagun totals. **COUNSEL** |
| **(b1) Licensed PPI partner** (co-branded host wallets) | An issuer that holds both PPI and PA authorisation: e.g. **EnKash** (Nehat Tech: PPI 17 Dec 2024, PA-O 19 Dec 2023) [S42], which markets co-branded wallets for "bill payments, campus ecosystems, and loyalty" [S65]. Other authorised PPI issuers include Transcorp, Pine Labs, PhonePe, Amazon Pay, MobiKwik, Junio [S42]. Under co-branding the **issuer** holds funds and stays liable; the partner only markets [S56]. **No issuer publishes a shagun or P2P-gift use case.** | Host completes the issuer's full KYC; guests load the host's wallet (UPI interoperable); host withdraws to own bank | Issuer fees `UNKNOWN: confirm`. Our ₹5-10 fee must be the issuer's disclosed charge or a separate sale. | 2-6 months **if** an issuer agrees | **Works only with a licensed partner, and none has been confirmed.** **COUNSEL** |
| **(b2) Bank escrow or escrow-as-a-service** | Banks need no PA authorisation but follow the Directions when doing PA business [S1 §5(a)]. **Castler** is not on RBI's PA or PPI list [S42]; it runs escrow through partner banks (ICICI, Yes Bank) [S66] for deals between KYC'd parties, not mass consumer gifts. Bank virtual accounts land money in **our** account, which is the same problem as a platform wallet. | Guest pays a virtual account; release waits on instructions | Escrow fees `UNKNOWN` | Months; bank appetite unknown | Untested. **COUNSEL** |
| **(c) Gateway delayed settlement** (Route `on_hold`, Easy Split hold ≤45 days) | Still a settlement to a third party, so the "interfaces with the payer for goods or services" test applies [S1 Table 1 (iv)][S2][S11]. | — | — | — | **Not lawful** for gifts |
| **(d) Shagun ledger only** (the dashboard tracks declared and confirmed gifts; no money held) | Same as G1: gift goes by UPI P2P to the host. | A "wallet-like" view with no withdraw button | ₹0 | Weeks | **Works** |

### G.3 The separate ₹5-10 guest fee

The fee works as the platform's own service fee, disclosed up front and paid through the gateway to InvitationHub, with the gift going straight to the host by UPI.

- **Payments law: fine.** It is the price of our own service, payable under debit (i), and must be shown before payment [S1 §10(c)]. It is not an MDR surcharge, because the gift never passes through us [S43].
- **Two payments, not one.** A UPI payment has a single payee, so the guest makes one fee payment to us and one UPI payment to the host.
- **Consumer law.** The CCPA Dark Patterns Guidelines (30 Nov 2023) list **drip pricing**, meaning price elements "not revealed upfront", as a prohibited pattern for platforms and sellers [S67][S76]. The E-Commerce Rules 2020 require a total price with a breakup of charges [S68]. So: show "Gift ₹X to host + ₹10 InvitationHub service fee" on the **first** screen, never add it at the last step, and say clearly that it is optional or what it buys. **COUNSEL** on whether it may be mandatory for a P2P gift.
- **GST.** Expect 18% output GST on the fee. A ₹10 inclusive fee is about ₹8.47 revenue plus ₹1.53 GST. Confirm the SAC code and rate with a CA (`UNKNOWN`, no primary source checked).
- **Cost per ₹1,000 gift.** The gift costs ₹0. Collecting the ₹10 fee costs ₹0.23 on Cashfree at 1.95% + GST (₹0.04 GST-only on the offer) or ₹0.24 on Razorpay. The platform nets about **₹8.2 per gift**. Avoid gateways with a fixed fee per transaction: Instamojo's ₹3 would take 30% of the fee [S51].

**G verdict:** do not build a platform wallet. Ship **(d) + G.3** (G1 with an optional disclosed guest fee and a host-paid fee). Explore **(b1)** only through written approach letters to EnKash and other PPI issuers, with counsel.

---

## H. Zero-fee UPI, PayU deep-dive and a switchable combo (checked 2026-11-09)

### H.1 Zero-fee UPI offers from RBI-authorised PAs

GST at 18% is charged on the notional fee in every confirmed case.

| PA (authorised [S42]) | Offer | Scope | Cap / duration | Eligibility | Status · Conf. |
|---|---|---|---|---|---|
| **Cashfree** [S10][S70] | 0% platform fee | Help page: UPI only. Blog: "qualifying domestic" excluding Amex, Diners, corporate cards, EMI, prepaid, Pay Later. **These conflict.** | ₹20 lakh one-time GMV; until 31 Mar 2027 | Sign-up on or after 21 Jul 2026; first MID per PAN; partner-referred merchants and some MCCs excluded; withdrawn if credit cards are ≥60% of GMV | **Live**; GST on 1.95% still charged · M |
| **Razorpay** [S69] | 0% platform fee | UPI and standard domestic cards; excludes Amex, Diners, corporate, prepaid, EMI | ₹5 lakh GMV or 90 days from activation | Activated on or after 1 Jul 2026; first MID per PAN; ₹199 + tax KYC fee not waived | **Live** (blog of 24 Aug 2026; official terms not read) · M |
| **PayU** [S17][S48] | "0% per transaction* UPI Payments and Rupay Debit Card Payments" (plugin page) | Unclear | No dates | — | **Conflicting** (H.2) · L |
| PhonePe PG [S72] | "1.99% FREE* - Limited Period Offer" | Not stated | No dates or caps on the page; no offer T&C link | — | **Unverifiable** · L |
| Easebuzz [S71] | Zero transaction fee | — | ₹1 lakh GMV or 30 days | Sign-up 13 Jun 2025 to 31 Mar 2026 | **Expired** · M |
| Paytm PG [S21][S75] | None. 1.99% "applicable on all transactions", which can change "without notice" | — | — | — | No offer found · M |
| Airpay [S49] | UPI not on the rate card | — | — | — | `UNKNOWN` |

**Best zero-UPI option:** Cashfree's offer (₹20 lakh, until 31 Mar 2027). For a permanent 0%, only PayU's plugin page claims it, and it must be confirmed in writing.

### H.2 PayU deep-dive

| Item | Finding | Conf. |
|---|---|---|
| Authorisation | PA-O final authorisation, 13 May 2025 [S42] | H |
| UPI price: three conflicting official statements | (1) payu.in/pricing: "Pricing varies by business type and transaction volume." [S17]. (2) payu.in/plugins/payment-gateway-for-woocommerce-plugin, main list: "0%per transaction* UPI Payments and Rupay Debit Card Payments" [S48]. (3) The same page's FAQ, "Exclusive pricing for WooCommerce customer": "UPI: 0.45%" [S48]. **Unresolved: get a signed rate card.** | H (that they conflict) |
| Cards | Pricing page: Visa/Mastercard 2%; Amex, Diners, EMI, international 3% [S17]. Plugin page: Visa/Mastercard debit 0.90%; domestic credit 1.95%; Amex/Diners/international 2.85% [S48] | L |
| Netbanking · wallets | 2% [S17] vs 1.95% · 1.85% [S48] | L |
| Setup / AMC | "No setup, onboarding, or annual fees"; "GST applicable extra" [S17] | M |
| Settlement | "Standard settlement is T+2." Same-day and priority "may have a nominal fee" [S17] | M |
| Payouts | Product exists; fees unpublished `UNKNOWN` | L |
| Refunds | `cancel_refund_transaction` with a token per request; a duplicate returns "token already used or request pending". A v2 refund API takes a unique token. Refund-status callback exists [S73] | M |
| Idempotency on payment creation | Not documented in what was read `UNKNOWN` | L |
| Webhooks | Docs page exists, but its content could not be retrieved; refund callback documented [S73] | L |
| Sandbox | test.payu.in / apitest.payu.in; UAT onboarding [S16][S73] | M |
| Split | Split Settlements; a split cannot be cancelled [S15] | M |
| Outages and penalties 2025-26 | None PayU-specific found. The national UPI outages of Mar/Apr 2025 hit all PAs. No RBI penalty found [S42] | M |
| Support | A published escalation matrix (Jun 2026) [S74]; no independent quality data | L |

**PayU verdict:** a credible, authorised candidate and possibly the cheapest permanent UPI. But its own pages conflict three ways, default settlement is T+2, and its API docs are thinner than Cashfree's or Razorpay's. Use it as a **tertiary UPI route only after a signed 0% quote**.

### H.3 Re-checks

- **PhonePe PG.** PA-O authorised 19 Sep 2025 and also a PPI issuer [S42]. The offer is undated with no caps (H.1); the standard rate is 1.99% and Enterprise is custom [S19]. Webhooks can replay, and UAT webhooks are set up via the integration team [S59]. No penalty found.
- **Paytm (PPSL).** PA-O authorised 26 Nov 2025 [S42], after an onboarding ban from Nov 2022 [S47]. Rate is 1.99% + 18% GST, with no setup fee or AMC. Rates can change without notice and differ by category [S21][S75]. Settlement options: batch T+n, same-day virtual account, on-demand, and real-time "no additional charges" [S46].
- **Easebuzz.** PA-O authorised 10 Feb 2025 [S42]. Pricing is disclosed only after the agreement [S23], and its offer has expired [S71].
- **Airpay.** PA-O authorised 22 Nov 2024 [S42]. Cheapest published card rates: debit 0.45% (<₹2,000), credit 1.90%. UPI is not listed, and "rental fees as applicable" may apply [S49]. Settlement is next working day; webhooks and sandbox are not stated [S50].

### H.4 Switchable multi-gateway "combo" (admin portal)

| Area | Design |
|---|---|
| **Switches instantly** | New checkouts (per method, product or amount band) and new payout batches. They flip within seconds through a versioned routing config, cached with a TTL of 30 s or less. |
| **Cannot switch** | Payments already initiated or pending, refunds, disputes and chargebacks, settlement reconciliation: all stay on the **originating** gateway (D.1). A payout stuck in an "unknown" state must be resolved on its original rail **before** any retry elsewhere, to prevent a double payout. |
| **Routing rules** | Ordered rules: `method` (UPI / card / netbanking) → `amount band` (e.g. UPI >₹2,000 once MDR applies) → `product` → weighted split (e.g. 95/5 to keep the fallback warm). The order is pinned to its provider. |
| **Health and auto-failover** | Per provider and method, track a rolling 10-minute success rate against a 7-day baseline, API 5xx rate and p95 latency, and webhook lag. A breaker opens on a breach (e.g. success rate down 15 percentage points, or 5xx above 5%) and moves **new checkouts** to the next rule. It probes half-open before restoring. Payouts auto-fail over only for not-yet-submitted batches. |
| **Admin controls** | Provider enable/disable, routing table editor with a preview of the traffic share, weights, a global "all to secondary" kill switch, drain mode, and the payout-provider selector. **Maker-checker:** a second admin approves every change. The kill switch can be pulled by one admin with a mandatory reason and is reviewed within 24 h. Every change goes to an append-only audit log (actor, before/after, reason, time) with one-click rollback to the previous version. |
| **Onboard in advance with each gateway** | Merchant KYC and website review; each payment method enabled; offer enrolment; live and test keys in the secret manager; webhook URLs, secrets and IP allow-lists; settlement bank verified; payouts account funded and beneficiary validation tested; refund and chargeback contacts; contract tests passing in sandbox; GST invoicing set up. |

### H.5 Recommended combo (Conf. M)

| Role | Provider | Routing |
|---|---|---|
| **Primary** | **Cashfree** | **UPI → Cashfree** (0% until 31 Mar 2027 or ₹20 lakh); **cards and netbanking → Cashfree** (1.95%); **payouts → Cashfree Payouts NEFT** (₹3-₹5) |
| **Secondary (warm 5%)** | **Razorpay** | Takes everything on failover. Activating it gives a 90-day 0% window (₹5 lakh) [S69]. Payouts fallback: RazorpayX. |
| Tertiary (optional) | PayU (UPI only, after a signed 0% quote) or Airpay (debit cards, if card volume justifies it) | Add only after written terms arrive. Each extra gateway adds KYC, reconciliation and support work. |

After 31 Mar 2027, re-route UPI to whichever **signed** quote is lowest.

---

## Sources (all checked 2026-11-09)

- S1 RBI PA Directions 2025: https://rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12896
- S2 Razorpay Route FAQ: https://razorpay.com/docs/payments/route/faqs.md
- S3 Razorpay Route: https://razorpay.com/docs/payments/route.md
- S4 Razorpay VPA settlements: https://razorpay.com/docs/payments/route/linked-account/vpa-settlements.md
- S5 Razorpay transfer-fee example: https://razorpay.com/docs/payments/route/transfer-fees-example.md
- S6 Razorpay pricing: https://razorpay.com/pricing/
- S7 RazorpayX payouts: https://razorpay.com/x/payouts_x/
- S8 Razorpay Route integration: https://razorpay.com/docs/payments/route/integration-guide.md
- S9 Cashfree charges: https://www.cashfree.com/payment-gateway-charges/
- S10 Cashfree pricing help: https://www.cashfree.com/docs/help/account/pricing
- S11 Cashfree Easy Split FAQ: https://www.cashfree.com/docs/help/easy-split/faqs/faqs
- S12 Cashfree add vendor: https://www.cashfree.com/docs/payments/split/vendor/add
- S13 Cashfree vendor API: https://www.cashfree.com/docs/api-reference/payments/latest/split/vendors/create.md
- S14 Cashfree split overview: https://www.cashfree.com/docs/payments/split/overview
- S15 PayU split FAQ: https://docs.payu.in/docs/faqs-for-split-settlements
- S16 PayU child merchants: https://docs.payu.in/docs/introduction-split-settlements
- S17 PayU pricing: https://payu.in/pricing/
- S18 PhonePe split: https://business.phonepe.com/split-settlements
- S19 PhonePe pricing: https://business.phonepe.com/payment-gateway/pricing
- S20 Paytm split: https://www.paytmpayments.com/docs/split-settlement
- S21 Paytm pricing: https://www.paytmpayments.com/pricing
- S22 Easebuzz Slices: https://easebuzz.in/slices/
- S23 Easebuzz pricing: https://easebuzz.in/pricing/
- S24 CCAvenue marketplace: https://www.ccavenue.com/article/Manage-Payments-to-Multiple-Sellers-&-Distributors-Efficiently-with-CCAvenue-Marketplace-Settlements
- S25 CCAvenue pricing: https://www.ccavenue.com/shopify_pricing.jsp
- S26 Juspay split settlements: https://juspay.io/in/docs/split-settlements
- S27 Inc42, 21 Jan 2025: https://inc42.com/buzz/razorpay-cashfree-to-discontinue-partnership-with-juspay/
- S28 Medianama, Mar 2025: https://www.medianama.com/2025/03/223-paytm-ends-third-party-integration-juspay/
- S29 HyperPG (Juspay PA, CoA 6 Feb 2024): https://sandbox.hyperpg.in/legal/merchantGrievance
- S30 Stripe invite-only: https://support.stripe.com/questions/moving-to-invite-only-in-india
- S31 Stripe India marketplaces: https://support.stripe.com/questions/stripe-india-support-for-marketplaces
- S32 NPCI MDR FAQ, 15 Sep 2026: https://financialservices.gov.in/sites/default/files/2026-09/FAQs---Merchant-Discount-Rate--MDR--on-Select-UPI--P2M--Transactions_0.pdf
- S33 PIB, 15 Sep 2026 (headline only; page returned 403): https://www.pib.gov.in/PressReleasePage.aspx?PRID=2310586
- S34 KNN, 15 Sep 2026 (gazette notification): https://knnindia.co.in/news/newsdetails/sectors/financefintech/centre-bars-charges-on-upi-transactions-up-to-rs-2000-rupay-debit-card-payments
- S36 Business Today (P2P collect ends): https://www.businesstoday.in/personal-finance/banking/story/npci-to-tighten-upi-rules-peer-to-peer-collect-feature-to-end-in-october-489244-2025-08-13
- S37 NPCI OC-76A (TaxGuru reproduction): https://taxguru.in/finance/npci-circular-revision-transaction-limits-upi-merchants.html
- S38 RBI CoFT: https://website.rbi.org.in/web/rbi/-/notifications/tokenisation-card-transactions-permitting-card-on-file-tokenisation-coft-services-12159
- S39 TDS s.393(1): https://blog.tdsman.com/2026/06/tds-on-brokerage-and-commission-section-3931-section-194h/
- S40 RBI fine on Cashfree: https://inc42.com/buzz/rbi-fines-cashfree-for-flouting-payment-aggregator-norms/
- S41 Business Today, 4 Aug 2026 (Bill): https://www.businesstoday.in/india/story/no-extra-charges-for-consumers-yet-govts-new-bill-opens-door-for-mdr-on-upi-and-rupay-transactions-at-large-merchants-547029-2026-08-04
- S42 RBI Certificates of Authorisation (PA-O list): https://www.rbi.org.in/Scripts/PublicationsView.aspx?id=12043
- S43 Outlook Money, 6 Nov 2026 (Supreme Court; MDR not yet in effect): https://www.outlookmoney.com/banking/merchants-cannot-recover-upi-mdr-charges-from-customers-npci-assures-supreme-court
- S44 ThePrint/PTI, 13 Oct 2026 (NPCI defers MDR): https://theprint.in/economy/npci-defers-levy-of-mdr-on-upi-transactions-no-new-date-announced-for-implementation/3070301/
- S45 Razorpay settlements: https://razorpay.com/settlement/
- S46 Paytm settlements: https://www.paytmpayments.com/settlements
- S47 Entrackr (PPSL final authorisation): https://entrackr.com/snippets/paytm-gets-final-rbi-nod-to-operate-as-a-payment-aggregator-10815461
- S48 PayU WooCommerce plugin page (rates, T+2): https://payu.in/plugins/payment-gateway-for-woocommerce-plugin
- S49 Airpay pricing PDF: https://airpay.co.in/resources/doc/pricing.pdf
- S50 Airpay payment gateway: https://airpay.co.in/online/payment-gateway
- S51 Instamojo pricing: https://www.instamojo.com/pricing/
- S52 Inc42 (Instamojo PA application returned): https://inc42.com/buzz/mastercard-backed-instamojo-shuts-core-payments-biz-after-rbi-rejects-its-application
- S53 Pine Labs online payments: https://www.pinelabs.com/online-payments
- S54 HyperPG: https://hyperpg.in/
- S55 Setu UPI DeepLinks: https://docs.setu.co/payments/upi-deeplinks
- S56 RBI PPI Master Directions: https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12156
- S57 Cashfree API best practices (idempotency): https://www.cashfree.com/docs/api-reference/api-best-practices
- S58 RazorpayX payout idempotency: https://razorpay.com/docs/api/x/payout-idempotency/make-request/
- S59 PhonePe PG webhooks: https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/api-reference/webhook
- S60 Zaakpay (third-party listing, L): https://techjockey.com/detail/zaakpay
- S61 BillDesk (third-party review, L): https://www.taxscan.in/news-updates/best-cheapest-payment-gateways-for-small-businesses-in-india-2026-1447178
- S62 MediaNama, 24 Apr 2026 (draft PPI MD): https://www.medianama.com/2026/04/223-rbi-prepaid-payment-instruments-rules-wallet-limits-escrow-norms/
- S63 AZB & Partners, 1 Jun 2026 (draft PPI MD analysis): https://www.azbpartners.com/bank/decoding-the-key-changes-proposed-under-the-simplified-master-direction-on-prepaid-payment-instruments-issued-by-the-rbi/
- S64 HaiPay, 20 Oct 2026 (PA authorisation queue): https://www.haipay.net/news/rbi-online-payment-aggregator-authorisation-queue
- S65 Tribune/PTI, 25 Nov 2025 (EnKash co-branded wallets): https://www.tribuneindia.com/news/business/enkash-launches-full-stack-co-branded-digital-wallet-infrastructure-for-b2c-businesses
- S66 Castler and Yes Bank escrow (secondary, L): https://currentaffairs.adda247.com/castler-tie-up-with-yes-bank-for-digital-escrow-services
- S67 SCC Online (CCPA Dark Patterns Guidelines, 30 Nov 2023): https://www.scconline.com/blog/post/2023/12/04/ccpa-notifies-guidelines-for-prevention-and-regulation-of-dark-patterns-2023-legal-news/
- S68 LKS (E-Commerce Rules 2020, price breakup): https://www.lkslaw.com/insights/news/e-commerce-consumer-protection-e-commerce-rules-2020-notified
- S69 Razorpay 0% 90-day offer (24 Aug 2026): https://razorpay.com/blog/razorpay-0-percent-platform-fee-offer-90-days-new-merchants-2026/
- S70 Cashfree offers blog: https://www.cashfree.com/blog/payment-gateway-offers/
- S71 Easebuzz SmartSTART offer: https://campaign.easebuzz.in/easebuzz-godrej-nirmaan-msme-payment-solutions
- S72 PhonePe UPI PG page: https://business.phonepe.com/upi-payment-gateway
- S73 PayU refund API: https://docs.payu.in/docs/refund-transaction-api
- S74 PayU escalation matrix (Jun 2026; not opened, L): https://devguide.payu.in/website-assets/uploads/2026/06/Escalation-Matrix.pdf
- S75 Paytm pricing T&C: https://www.paytmpayments.com/pricing-tnc
- S76 JSA (drip-pricing definition; page returned 403, wording from search excerpt, M): https://www.jsalaw.com/newsletters-and-updates/ccpa-issues-guidelines-for-prevention-and-regulation-of-dark-patterns-2023/
