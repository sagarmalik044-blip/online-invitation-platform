# Incident Response

| Field | Value |
|---|---|
| Owner | Agent 10 (security and privacy incidents); Agent 12 (operational incidents); Agent 08 (payment incidents) |
| Status | DRAFT v0.1. Contact lists and on-call rota are filled at Phase 10. |
| Related | `docs/operations/` runbooks (Agent 12), `DATA_GOVERNANCE.md`, `THREAT_MODEL.md` |

## 1. Severity levels

| Sev | Definition | Examples | Response | Update cadence |
|---|---|---|---|---|
| **SEV-1** | Confirmed or likely personal-data breach; money loss or integrity failure; guest invitations down platform-wide; legal takedown order received | Guest list exfiltration, token-key leak, double payouts, guest resolver outage, government order | Page on-call immediately; incident commander (IC) named within 15 min; all hands | Every 30 min internally |
| **SEV-2** | Major feature degraded or limited security exposure | Checkout failing, webhook backlog > 1 h, XSS found with no evidence of exploitation, spam campaign using the platform | Page on-call; IC within 30 min | Hourly |
| **SEV-3** | Minor degradation, single-customer issue, low-risk vulnerability | One host's import failing, CSP report spike | Next business day | Daily |

Roles:

- **IC** (incident commander): coordinates and decides.
- **Ops lead**: hands on keyboard.
- **Comms lead**: internal, customer and regulator communication.
- **Scribe**: timeline in the incident doc.
- **Legal/DPO contact** for any personal-data incident.

## 2. Universal steps

1. **Declare.** Open an incident channel and doc. Record the time of awareness: **T0 (this starts the regulatory clocks)**.
2. **Contain.** Use kill switches (ADR-012) and revoke credentials or sessions. Block at the WAF.
3. **Preserve evidence.** Take log snapshots, DB snapshots and object versions. Do not destroy data.
4. **Assess** scope: data classes, number of principals, money impact, systems.
5. **Eradicate and recover.** Patch, rotate, restore, verify.
6. **Notify** per §3 / §4 / §6.
7. **Post-incident review** within 5 business days: timeline, root cause, actions as `TASK_REGISTRY` tickets. Blameless.

## 3. Personal-data breach runbook (DPDP Rule 7)

| Clock (from T0) | Action | Owner |
|---|---|---|
| 0-1 h | Contain; preserve; IC and DPO contact engaged; start breach log | IC, 10 |
| ≤ 6 h (internal target) | Preliminary scope: data categories, principals affected (count, types: hosts, guests, children?), cause, ongoing risk | 10, 06 |
| **Without delay** (target ≤ 24 h) | **Initial intimation to the Data Protection Board** (nature, extent, timing, location, likely impact) through the prescribed channel ⚖ | Comms + DPO |
| **Without delay** | **Intimation to each affected Data Principal**: description, consequences, mitigations, steps they can take, contact. Sent through their channel on record. For guests, via the host's invitation channel or directly if we hold contact data. ⚖ wording. | Comms |
| **≤ 72 h** | **Detailed report to the Board**: updated facts, circumstances, cause, mitigations, findings on the person responsible, remedial measures, report of notifications made | DPO + 10 |
| ≤ 6 h (if applicable) | CERT-In cyber-incident report (CERT-In Directions 2022 require reporting within 6 hours for listed incident types) ⚖ confirm applicability | 10 |
| As required | Notify affected business hosts (where the platform is their processor). Notify the payment provider if payment data is involved. | Comms, 08 |

Templates are kept in `docs/operations/templates/` (to be written in Phase 10):

- Board initial intimation;
- Board 72-hour detailed report;
- Data Principal notice (English and Hindi);
- host notice;
- internal status update.

## 4. Token-key leak / mass token exposure

Trigger: the token encryption key (`kid`) is exposed, a database dump with `token_ciphertext` leaks, or tokens appear in logs or third-party systems.

1. **SEV-1.** Contain the source (revoke access, rotate any leaked credentials).
2. **Assess.** Hash-only lookup means a leaked `token_hash` column alone does not let anyone open links. A leaked **key plus ciphertexts** exposes every active token.
3. **Rotate the key.** Create a new `kid` in KMS, re-encrypt all ciphertexts in a batch job, then disable the old key for decryption.
4. **If tokens themselves are exposed:** the bulk **regenerate** job for affected events revokes old tokens (BR-77; old links show the "link replaced, contact host" page). Notify hosts with a one-click "reshare new links" flow.
5. Treat it as a personal-data breach (§3) if guest data was accessible.
6. **Verify.** Old tokens return the friendly revoked page, new tokens resolve, and there are no errors in the resolver SLO.

## 5. Payment incident

Triggers:

- reconciliation mismatch above the threshold;
- duplicate grants or payouts detected;
- webhook HMAC failures spike;
- payment failure rate above 3× baseline;
- provider outage;
- suspected fraud (refund or payout abuse).

| Step | Action |
|---|---|
| Contain | Kill switches as needed: `payouts.create` off (always first for payout anomalies), `refunds.create` off, `payments.checkout` off (friendly maintenance message). Rotate the webhook secret if forgery is suspected. |
| Assess | The ledger is the source of truth. Run invariant checks (LEDGER §4) and reconciliation for the window. Identify affected orders, payouts and payees. |
| Remediate | Corrections are **reversing journals only**. Request provider reversal of duplicate payouts. Recover via negative adjustments (BR-32). Refund duplicate captures (BR-07). |
| Notify | Affected customers and payees. Notify the provider for fraud or outage coordination. The owner and CA if tax records are affected. |
| Recover | Re-enable switches progressively, monitor for 24 h, post-incident review. |

## 6. Mass abuse / spam / phishing through the platform

Triggers: a spike in reports, WhatsApp quality-rating drops, email complaint rate above 0.1%, safe-browsing flags on the link domain, or invitation pages asking for payment to an unverified VPA.

1. Suspend the offending events and accounts (invitations then show the neutral unavailable page, BR-76). Disable their gifting.
2. Block patterns at the WAF. Tighten sending caps globally if needed (configuration).
3. Request a review or delisting from safe-browsing services once the domain is clean. Protect the sending subdomains.
4. Preserve evidence. Report to authorities if fraud is involved.
5. Review onboarding controls (new-account cool-downs, VPA name matching).

## 7. Takedown order handling (IT Rules: 3 hours)

| Time from receipt | Action |
|---|---|
| 0 min | Order received by the grievance/legal mailbox or portal. Logged with time, issuing authority and the content identified. Pager to trust-and-safety on-call (24×7 rota required once the gallery is live). |
| ≤ 60 min | Validate the order's authenticity and scope. Locate the content (event, media IDs). |
| **≤ 3 h** | Disable access to the content (hidden from all viewers, CDN purge, signed URLs invalidated). Preserve it in the vault (180 days or longer per the order). Record completion time. |
| ≤ 24 h | Respond to the authority with action taken. Notify the uploader and host where permitted. |

Specified content complaints (e.g. NCII) follow the same flow with a **2-hour** target. ⚖ confirm the categories and the sub-rule mapping.

## 8. Communication templates (outline)

- **Status page** (public): "We are investigating issues with {surface}. Invitations you have already sent {are / are not} affected. Next update by {time}."
- **Host notice (data incident):** what happened, what data, when, what we've done, what you should do, how we will help your guests, contact.
- **Guest notice (data incident; via host channel or direct):** short, plain language, Hindi and English, no blame, contact and rights.
- **Payee notice (payout issue):** affected payout, status, expected resolution, no action needed or the steps to take.
- **Regulator submissions:** structured per the Board's prescribed form (⚖, to be obtained).

## 9. Readiness checklist (before R1 production)

- [ ] On-call rota and paging configured. Trust-and-safety 24×7 rota defined before the gallery launches (R2).
- [ ] Kill switches tested in staging.
- [ ] Key-rotation drill done (§4).
- [ ] Breach tabletop exercise done (§3), with timings recorded.
- [ ] Templates drafted and counsel-reviewed.
- [ ] Grievance officer published; mailbox monitored.
- [ ] Evidence-preservation procedure tested (snapshot plus vault).
