# Incident Response

| Field | Value |
|---|---|
| Owner | Agent 10 (security, privacy, trust and safety); Agent 12 (operational); Agent 08 (payments) |
| Status | DRAFT v0.2 (T-029, 2026-11-10): on-call set to the owner + one person (L-22); fraud-case handling and takedown timelines added |
| Related | `docs/operations/` runbooks (Agent 12), `DATA_GOVERNANCE.md`, `THREAT_MODEL.md`, `SECURITY_CONTROLS.md`, ADR-019 |

## 1. Severity levels and on-call

| Sev | Definition | Examples | Response | Update cadence |
|---|---|---|---|---|
| **SEV-1** | Confirmed or likely personal-data breach; money loss or integrity failure; guest invitations down platform-wide; legal takedown order or CSAM; active fraud campaign | Guest list exfiltration, token-key leak, double payouts, VM loss, government order, a fake-wedding shagun campaign spreading | Page both on-call people at once; IC named within 15 min | Every 30 min internally |
| **SEV-2** | Major feature degraded or limited security exposure | Checkout failing on one gateway, webhook backlog > 1 h, XSS with no evidence of exploitation, spam campaign, high-risk case in the Risk tab | Page on-call; IC within 30 min | Hourly |
| **SEV-3** | Minor degradation, single-customer issue, low-risk vulnerability | One host's import failing, CSP report spike | Next business day | Daily |

**On-call (L-22): the owner + one more person.** Names and numbers are kept in admin settings, not in this document.

- Both are on the paging rota 24×7, including for trust and safety once the gallery is live (ADR-009 A1). Paging escalates to the second person if the first does not acknowledge within 10 minutes.
- With two people, roles are combined: the first responder is **IC and ops lead**; the second is **comms lead and scribe**. The owner is always the decision-maker for money, legal notices and event stops in SEV-1.
- External contacts on file: privacy and IT counsel, fintech counsel, the CA, each gateway's risk team, Cloudflare support, the CSAM-hash vendor.
- **Load trigger:** if pages exceed an agreed weekly count, or two SEV-1s overlap, the owner adds a third person or a paid moderation service. A two-person rota is a known fatigue risk for the 2-hour and 3-hour takedown timers.

## 2. Universal steps

1. **Declare.** Open an incident channel and doc. Record the time of awareness: **T0 (starts the regulatory clocks)**.
2. **Contain.** Kill switches (ADR-012), payout MANUAL mode, gateway kill switch, revoke credentials or sessions, block at the WAF. An event is stopped only by an admin (SC-89).
3. **Preserve evidence.** Log snapshots, DB snapshot, object versions, the risk case (SC-63). Do not destroy data.
4. **Assess** scope: data classes, principals, children involved?, money impact, systems.
5. **Eradicate and recover.** Patch, rotate, restore, verify. A compromised VM is rebuilt from IaC, never cleaned in place (SC-96).
6. **Notify** per §3 to §9.
7. **Post-incident review** within 5 business days: timeline, root cause, actions as `TASK_REGISTRY` tickets. Blameless.

## 3. Personal-data breach runbook (DPDP Rule 7)

| Clock (from T0) | Action | Owner |
|---|---|---|
| 0-1 h | Contain; preserve; IC and DPO contact engaged; start breach log | IC, 10 |
| ≤ 6 h (internal target) | Preliminary scope: data categories (incl. Restricted: PAN, bank/UPI, UPI payees), principals affected (hosts, guests, influencers, children?), cause, ongoing risk | 10, 06 |
| **Without delay** (target ≤ 24 h) | **Initial intimation to the Data Protection Board** through the prescribed channel ⚖ | Comms + DPO |
| **Without delay** | **Intimation to each affected Data Principal**: description, consequences, mitigations, steps they can take, contact. For guests, via the host's channel or directly where we hold contact data. In the principal's language. ⚖ wording | Comms |
| **≤ 72 h** | **Detailed report to the Board** | DPO + 10 |
| ≤ 6 h (if applicable) | CERT-In cyber-incident report (CERT-In Directions 2022) ⚖ confirm applicability | 10 |
| As required | Notify business hosts (where we are their processor); the affected gateway or payout rail if payment or KYC data is involved; the income-tax side via the CA if PAN data leaked | Comms, 08 |

Templates live in `docs/operations/templates/` (Phase 10): Board initial intimation; Board 72-hour report; Data Principal notice (seven launch languages); host notice; influencer notice; internal status update.

## 4. Token-key leak / mass token exposure

Trigger: the token encryption key (`kid`) is exposed, a database dump with `token_ciphertext` leaks, or tokens appear in logs or third-party systems.

1. **SEV-1.** Contain the source (revoke access, rotate leaked credentials).
2. **Assess.** A leaked `token_hash` column alone does not open links. A leaked **key plus ciphertexts** exposes every active token.
3. **Rotate the key.** New `kid`, re-encrypt all ciphertexts in a batch job, then disable the old key for decryption.
4. **If tokens are exposed:** the bulk **regenerate** job revokes old tokens for affected events (BR-77; old links show the "link replaced, contact host" page). Hosts get a one-click "reshare new links" flow through the tap queue.
5. Treat it as a personal-data breach (§3) if guest data was accessible.
6. **Verify.** Old tokens show the friendly page, new tokens resolve, the resolver SLO holds.

## 5. Payment incident

Triggers: reconciliation mismatch above threshold; duplicate grants or payouts; webhook signature failures spike; a provider breaker opens; payment failure rate above 3× baseline; provider outage; suspected refund or payout fraud; unexpected routing or credential change.

| Step | Action |
|---|---|
| Contain | **Payouts first:** switch payouts to MANUAL mode (`payouts.auto_mode` off) and, if needed, `payouts.create` off. For a gateway problem: let auto-failover act, or pull the **kill switch** for that provider (one admin, mandatory reason, second-admin review within 24 h) or "all to secondary". `refunds.create` or `payments.checkout` off only as a last resort (friendly message). Rotate the webhook secret if forgery is suspected. For an unexpected routing or credential change: roll back in one click, then investigate the approver pair. |
| Assess | The ledger is the source of truth. Run invariants (LEDGER §4) and reconciliation **per provider** for the window. Identify affected orders, payouts and payees. In-flight items stay on their original provider. |
| Remediate | Corrections are **reversing journals only**. Request provider reversal of duplicate payouts; resolve UNKNOWN payouts on the original rail before any retry. Recover via negative adjustments (BR-32). Refund duplicate captures on their own provider (BR-07). |
| Notify | Affected customers and influencers; the provider for fraud or outage coordination; the owner and CA if tax records are affected. |
| Recover | Re-enable progressively (half-open breakers, then routing weights, then AUTO mode); monitor 24 h; close the kill-switch review task; post-incident review. |

## 6. Mass abuse: spam, phishing or APK campaigns through the platform

Triggers: a spike in reports; risk cases clustering (same UPI name, link, template or device); WhatsApp or mailbox complaints; email complaint rate above 0.1%; safe-browsing flags on a platform domain; blocked-link attempts surging.

1. **Admin stops** the offending events (SC-89); invitations show the neutral unavailable page and the shagun panel disappears. Accounts are suspended by admin decision.
2. Add the abused domains to the link block list and tighten soft-limit thresholds (configuration). Block bot patterns at the WAF.
3. Request review or delisting from safe-browsing services once clean; protect the sending domain.
4. Preserve evidence (SC-63). Report to authorities when fraud or malware is involved.
5. Review onboarding signals (gifting cool-down, UPI-name mismatch weight, sensitive-name list).

## 7. Takedown and content-report timelines (IT Rules)

| Trigger | Target | Steps |
|---|---|---|
| **Government or court order** | **≤ 3 h** to disable access | 0 min: order logged (time, authority, content) and on-call paged. ≤ 60 min: validate authenticity and scope, locate content. ≤ 3 h: disable access (hidden from all, CDN purge, signed URLs invalidated), preserve in the vault (180 days or longer per the order), record completion. ≤ 24 h: respond to the authority; notify the uploader and host where permitted. |
| **Specified-content complaint** (NCII, nudity, impersonation) | **≤ 2 h** | Remove pending review, preserve, respond |
| **Reported photo** (any category) | Hidden at once by default (SC-82) | Review within the category timer; restore or remove; notify the reporter |
| **CSAM** (hash match, classifier or report) | Immediate | Block, never shown to the host, preserve, report to authorities (POCSO, cybercrime.gov.in) ⚖, suspend the uploader, SEV-1 |
| **Urgent complaint** | ≤ 36 h | Review and act |
| **Other grievance** | ≤ 7 days | Resolve and respond through the automatic complaint system |

⚖ confirm the categories and the sub-rule mapping (L-IT-01).

## 8. Communication templates (outline)

- **Status page:** "We are investigating issues with {surface}. Invitations you have already sent {are / are not} affected. Next update by {time}."
- **Host notice (data incident):** what happened, what data, when, what we have done, what you should do, how we will help your guests, contact.
- **Host notice (event stopped):** the event is paused pending review, the reason category, how to respond, no admission of wrongdoing assumed.
- **Guest notice:** short, plain language, in the invitation's language, no blame, contact and rights.
- **Guest fraud advisory** (shown on a stopped event when fraud is confirmed): "This invitation was stopped after reports of fraud. If you sent money, contact your bank and call the National Cyber Crime Helpline 1930 or report at cybercrime.gov.in. InvitationHub never receives shagun and cannot refund it." ⚖ wording.
- **Influencer notice (payout issue):** affected payout, status, expected resolution, steps to take.
- **Regulator submissions:** structured per the Board's prescribed form (⚖, to be obtained).

## 9. Fraud-case handling (ADR-019)

**Sources:** Risk tab cases above threshold; invitation reports (fraud, impersonation); UPI-change alerts the host flags "this wasn't me"; bank, police or provider notices; influencer verification mismatches with fraud signals.

| Step | Target | Action |
|---|---|---|
| Triage | High-risk score or any fraud report on an event with the shagun panel live: **≤ 1 h**, 24×7. Others: next business day. | On-call opens the case in the Risk tab and reads the evidence (score breakdown, account age, velocity, UPI verified name vs host and invitation names, links, reports, bot score, similar cases). |
| Investigate | Same shift | Deep-investigation views: timeline, linked accounts (device, payment instrument, UPI name), other events, payments metadata. Contact the host if the case is ambiguous. |
| Decide | — | **Only an admin decides**: no action, monitor, or **stop the event** (step-up, reason). The system never stops an event or delays links by itself. Related influencer commissions can be HELD (BR-33). |
| Act on a stop | Immediately | Invitation shows the neutral page; shagun panel removed; guest fraud advisory shown if fraud is confirmed; host notified with the appeal route; evidence frozen (SC-63). |
| Account takeover (UPI changed) | Immediately | Cancel the pending UPI change (the previous verified UPI was still active during cooling); revoke sessions; force a password reset; prompt MFA; notify the host on every channel. |
| Report | ≤ 24 h for confirmed fraud | Report to cybercrime.gov.in; answer law-enforcement requests through counsel; never send guest data to anyone not authorised by law. |
| Appeal / unstop | ≤ 2 business days | A second admin reviews the host's appeal; unstop is audit-logged; scoring rules are tuned if it was a false positive. |
| Close | — | Case outcome recorded; confirmed patterns (UPI name, link, template, device) feed the similarity signal. |

## 10. Infrastructure incident (near-free stage)

- **VM or Oracle loss** (owner-accepted 1-2 h outage until M1-HA): guest shells keep serving from the Cloudflare cache; RSVP, payments and dashboard show a maintenance page. Rebuild from IaC on Oracle or Lightsail and restore from the nearest healthy backup store; replay WAL; run ledger invariants before reopening payments; reconcile every provider for the outage window. Operational detail is in `docs/operations/` (Agent 12).
- **Suspected VM compromise:** SEV-1. Isolate (Tunnel off), snapshot for evidence, rotate **every** secret (gateways, payout rails, token keys, backup credentials, Facebook app, Turnstile, email), rebuild clean, restore, then treat as a breach (§3) if data was reachable.
- **Backup store failure:** the other store keeps receiving WAL; restore redundancy within 24 h; the nightly restore test must pass before closing.

## 11. Readiness checklist (before R1 production)

- [ ] On-call rota (owner + one person) and paging configured; escalation after 10 minutes tested.
- [ ] Kill switches, payout MANUAL mode and the gateway kill switch tested in staging; a production failover drill done.
- [ ] Key-rotation drill done (§4).
- [ ] Breach tabletop exercise done (§3), with timings recorded.
- [ ] Fraud-case tabletop (fake-wedding scam and UPI takeover) done (§9).
- [ ] Takedown drill against the 3-hour and 2-hour timers done (§7).
- [ ] VM rebuild and restore drill done (§10).
- [ ] Templates drafted and counsel-reviewed.
- [ ] Grievance officer published; automatic complaint system live; mailbox monitored.
- [ ] Evidence-preservation procedure tested (snapshot plus vault).
