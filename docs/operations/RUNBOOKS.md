# Runbooks

| | |
|---|---|
| Owner | Agent 12. Domain owners review the runbooks for their module (08 money and gateways, 05 links and guests, 10 security, trust and safety). |
| Status | Draft v0.2 (T-029, 2026-11-10). Each runbook is rehearsed at least once before go-live (RB-11, RB-13, RB-15 and RB-16 are go-live gate items). Results go to `DRILL_LOG.md`. |
| Conventions | Written for the **near-free stage**: one Oracle A1 VM running Docker Compose behind Cloudflare Tunnel (`docs/devops/INFRASTRUCTURE.md` §2). Steps that change at M1-HA are marked **(M1-HA)**. Every manual data change goes through an audited admin or script path, never ad-hoc SQL on production without a second person reviewing it (two-person rule). On-call is the owner + one person (L-22). |

**Index:**

| ID | Runbook | Alerts |
|---|---|---|
| RB-01 | Database degraded / point-in-time restore | AL-01, AL-12 |
| RB-02 | Failover (database, origin, CDN) | AL-01, AL-03 |
| RB-03 | Queue backlog, DLQ replay, outbox lag, Valkey evictions, retention-job failure | AL-04, AL-05, AL-06, AL-11, AL-19 |
| RB-04 | Webhook backlog, signature failures, reconciliation mismatch | AL-07, AL-08 |
| RB-05 | Provider outage (email, AI, Facebook Login, verification providers) | AL-09, AL-13, AL-33 |
| RB-06 | Token-encryption key rotation (planned and emergency) | Planned / AL-20 |
| RB-07 | Bad template publish rollback | Reports, AL-18 |
| RB-08 | Bad deploy rollback (code) | AL-18, `CI_CD.md` §8 triggers |
| RB-09 | Mass link abuse, token enumeration, mass-send spam, bot-speed blocks | AL-10, AL-16, AL-32 |
| RB-10 | Bad migration or data corruption | Integrity checks |
| RB-11 | VM failure: rebuild (target 1-2 h) | AL-29, AL-28, AL-01 |
| RB-12 | Emergency upgrade: paid Oracle shape, second VM + load balancer, M1-HA | AL-28, AL-30, AL-31 |
| RB-13 | Gateway switch, automatic failover and kill switch | AL-09, AL-21, AL-22 |
| RB-14 | Fraud case handling (admin-only stop) | AL-23, Risk tab |
| RB-15 | Content report and takedown | AL-24, AL-25 |
| RB-16 | Restore from pgBackRest | AL-14, AL-26, AL-27, RB-01, RB-10, RB-11 |

---

## RB-01 Database degraded / point-in-time restore

**Symptoms.** Pool wait above budget, slow queries, storage pressure, or data loss that needs a restore.

**Immediate actions:**

1. Check the DB and VM dashboards: CPU, available memory, connections, top queries (`pg_stat_statements`), locks (`pg_locks` joined with `pg_stat_activity`), disk.
2. If one runaway query or job is the cause: pause the offending queue (`worker:pause <queue>` admin action), or cancel the query (`pg_cancel_backend`; `pg_terminate_backend` only if cancel fails).
3. If connections are exhausted: check the pool settings of api and worker; never raise `max_connections` blindly (memory budget, `INFRASTRUCTURE.md` §3).
4. If the CPU is shared with a heavy job (image scans, the restore test), confirm the worker CPU cap holds; pause the `media` queue during a guest burst if needed.
5. Guest shells keep serving from the CDN. Confirm the generic-greeting fallback works.

**Point-in-time restore** (data loss or corruption; never restore over production in place): follow **RB-16 (B)** into the recovery environment, then:

1. Verify the restored data: row counts on affected tables, sample records, ledger balance check (`SELECT journal_id FROM ledger_entries GROUP BY journal_id HAVING sum(CASE dr_cr WHEN 'DR' THEN amount ELSE -amount END) <> 0` must return 0 rows).
2. Choose the repair path:
   - **(a) Selective repair** (preferred): export the affected rows from the recovery instance and re-apply them to production through an audited, idempotent script (two-person review).
   - **(b) Full cutover** (last resort): maintenance mode except guest shells, restore production itself to the target time by RB-16 (A) with `--type=time`, re-fetch payments, refunds and payouts from **every active gateway** since the target time, replay webhooks, then reconcile.
3. Replay the deletion log for the restored window (ADR-009), so erased personal data does not come back.
4. Run reconciliation (RB-04 step 4) and integrity checks. Lift maintenance mode.

**Verify:** dashboards normal; reconciliation clean; affected hosts notified if their data changed.

---

## RB-02 Failover

| Scenario | Action |
|---|---|
| **Postgres container crashed or will not start (VM healthy)** | Check `docker compose logs postgres` and disk space. Restart the container; Postgres runs crash recovery from WAL. If the data directory is corrupt, restore in place from the latest backup (RB-16 (A)). Writes queue in the outbox only if the database is up; otherwise the API returns a clear error and guest shells keep serving. **(M1-HA:** managed HA failover; watch it and check webhook processing after.) |
| **Whole VM lost** | RB-11. |
| **Origin unreachable from Cloudflare (VM healthy)** | Check `cloudflared` connector status and logs, Caddy, and recent Tunnel or DNS changes. Restart the connectors. Revert the last infrastructure change through IaC. |
| **Cloudflare configuration problem** | Check for a recent WAF, Cache Rule, bot or Access change and revert it through IaC. The guest host is the priority: if WebViews are being challenged, relax bot rules for `invite.invitationhub.store`. |
| **Cloudflare provider outage** | No low-cost mitigation (HOSTING_COMPARISON §9.8.6). Update the status page (Better Stack, off Cloudflare) and wait. |
| **Oracle home-region outage** | RB-11 step 2 (rebuild on Lightsail Mumbai from repo2). |

**Communication:** status page within 15 min for P1; host banner when the app is back; support macro.

---

## RB-03 Queue backlog, DLQ replay, outbox lag, Valkey evictions, retention job

1. **Identify the queue:** depth, age, failure rate, consumer count.
2. **Consumers down or crash-looping:** check worker logs for the error class. Roll back the worker (RB-08) if it started after a deploy.
3. **Backlog because of volume:** at the near-free stage the worker has a hard CPU cap (0.75) to protect the API. Raise concurrency only for I/O-bound queues and only if the VM has headroom; otherwise let the backlog drain, or use RB-12 (a). Never exceed the configured concurrency for money queues (`ledger`, `payouts`, `webhooks`), because ordering and contention matter.
4. **Poison messages:** these move to the DLQ after max attempts. Inspect via the admin "DLQ browser" (payload shown with redaction).
   - Fix the bug first.
   - Then **replay** with `worker:dlq:replay <queue> --ids …` or `--all-since <ts>`. Consumers are idempotent, so a replay is safe.
   - Never delete DLQ messages for money queues without Agent 08 approval and a recorded reason.
5. **Outbox lag:** check the relay process. Restart it if it is stuck. The relay picks up unpublished rows in order and is idempotent by event ID.
6. **Valkey evictions (AL-11):** treat as P1.
   - Check `maxmemory-policy` (must be `noeviction`) and memory usage. Raise `maxmemory` within the VM budget, or use RB-12 (a).
   - Jobs may have been lost: compare outbox/DB state against job results (for example orders in PENDING with captured payments) and re-enqueue from the source of truth (outbox or DB), never from memory.
7. **Retention or deletion job failed (AL-19):** rerun for the missed window. It is idempotent. Deletion that is overdue is a compliance item: notify Agent 10, and record it if it exceeds the policy window.

---

## RB-04 Webhook backlog, signature failures, reconciliation mismatch

1. **Signature failures spike:**
   - Check for a recent webhook-secret rotation on that gateway. Keep the old secret during the overlap window.
   - Check the source IPs and payloads in `webhook_events` (rejected rows).
   - If it looks like forgery: there is nothing to undo (unverified events were never processed). Notify Agent 10. Add WAF rules for `api.invitationhub.store`.
2. **Processing backlog:** the acknowledgement endpoint must stay fast (store and enqueue only). Gateways retry for hours, and dedupe on the provider event ID prevents double effects.
3. **Missed webhooks** (a gateway outage, or our outage beyond the retry window): run `payments:refetch --provider <cashfree|razorpay|payu> --since <ts>` for **each gateway that was active** in the window, then process through the same idempotent handlers. Do the same for payouts with the payout provider.
4. **Reconciliation mismatch (AL-08):**
   - Open the finance task. Categorise each mismatch per gateway: missing in ledger, missing at provider, amount or currency mismatch, status mismatch, captured on the wrong gateway after a switch.
   - **Never edit ledger rows.** Corrections are reversing or adjusting journals posted through the finance admin tool with a reason (ADR-008).
   - An amount mismatch on capture stays quarantined (entitlement not granted) until finance resolves it with the gateway.
5. **Ledger imbalance (> 0):** this must never happen. Stop the `ledger` consumers, page Agent 08, and find the journal(s). Fix by a correcting journal after root cause. Postmortem required.

---

## RB-05 Provider outage

Payment gateway outages follow **RB-13** (failover, switch or kill switch).

| Provider | Degradation (Bible §7.4) | Actions |
|---|---|---|
| Email (SES) | Transactional mail and email auto-send are queued with retries; the tap queue (WhatsApp, Instagram DM, Messenger deep links) keeps working because it uses no provider | Watch the queue. On recovery, release the backlog within SES rate limits and watch bounce and complaint rates (AL-33). Switch to a secondary sender only if one is configured and the domain is authenticated. |
| AI: transliteration | Names show as typed by the host; transliteration jobs wait; sending is never blocked | Kill switch `ai` if errors confuse users. Jobs resume after recovery; host corrections are never overwritten. |
| AI: image classifier (upload scan) | **Uploads fail closed** ("try again later"); nothing is published unscanned; reports still accepted | P1 (AL-24). Kill switch `uploads` if needed; review the report queue manually (RB-15). |
| Facebook Login | Email login (password or magic link) keeps working | Show a banner on the login page suggesting email login. Nothing else to do. |
| UPI name verification | New or changed host UPI IDs stay unverified and are **not shown to guests** until verified; existing verified IDs keep working | Retry after recovery; tell affected hosts. |
| PAN / bank verification, payout provider | Influencer verifications and payouts wait; nothing is paid unverified | Payouts stay held with the reason; resume after recovery (idempotent). |
| Cloudflare Turnstile | Signup, login, RSVP and report forms cannot verify | Follow Cloudflare's guidance; do not disable Turnstile globally. If the outage is long, the admin may switch the affected form to rate-limit-only mode (audited) and back. |

---

## RB-06 Token-encryption key rotation

Guest-link tokens are looked up by SHA-256 hash. The encrypted copy (for re-sharing) uses AES-256-GCM with a key ID (ADR-002). **Rotation never changes the tokens themselves**, so sent links keep working.

**Planned (yearly):**

1. Generate the new key (32 random bytes) in Doppler as `TOKEN_KEY_<kid>`. Add it to the key ring with status `active-encrypt`. The previous key becomes `decrypt-only`.
2. Deploy api and worker with the new key ring. Validate at boot.
3. Run the `tokens:reencrypt` job: batched and idempotent, re-encrypting ciphertexts that still carry the old `kid`. Watch the progress metric.
4. When 0 rows reference the old `kid`, keep the old key `decrypt-only` for 30 more days, then retire it.

**Emergency (suspected key leak):**

1. Rotate immediately as above, prioritising the re-encrypt job.
2. A leaked encryption key alone does not grant access, because ciphertexts are in the DB. If the **database and the key** are both suspected leaked, the tokens themselves are compromised:
   - Run the "regenerate all active links" job **per event, with host notification**. Old links show the "replaced, contact host" page.
   - This is the only case where sent links change. Agent 00 and the business owner decide, and it is handled as a breach (ADR-009 72 h clock).

---

## RB-07 Bad template publish rollback

1. Identify the template version and the affected events: those that adopted it, or received it as an auto-applied patch version.
2. In the admin template workflow: **set the previous version as the catalogue default** and **unpublish** the bad version. Published versions are immutable, so nothing is edited in place.
3. For events pinned to the bad version, run the "repin to version X" job. Hosts who explicitly chose the bad version are notified rather than silently repinned, unless the version is broken (renders fail), in which case repin and notify.
4. Purge the CDN shells for the affected invitation versions.
5. Re-run the system template QA on the restored version and attach the defect report.
6. Root cause: which QA matrix cell missed the defect? Add a regression fixture to the template QA matrix.

---

## RB-08 Bad deploy rollback (code)

1. Automatic triggers (`docs/devops/CI_CD.md` §8) should already have switched the proxy back. Confirm the active colour and digest on the VM (`deploy.sh status`).
2. Manual rollback:
   - api, web, admin: `deploy.sh rollback <app>` switches the proxy to the previous colour, or starts the previous digest kept on the VM;
   - worker: drain, then the previous digest.
3. If the release included an **expand** migration, leave it in place. Old code is compatible.
4. Disable the release's new flags if they were exposed.
5. Record the incident. The fix goes through the normal flow, or the hotfix flow (`docs/deployment/RELEASE_PROCESS.md` §7).

---

## RB-09 Mass link abuse, token enumeration, mass-send spam, bot-speed blocks

**Principle (L-17, L-18):** genuine hosts are never blocked and host links are never delayed. The system raises the risk score and alerts; only bot-like speed is blocked automatically. Every other action here is an admin action.

| Situation | Action |
|---|---|
| **Enumeration (AL-10)** | Confirm the source (trusted client IP via `CF-Connecting-IP`, ASN, user agent). Apply WAF and rate rules for the source. Uniform responses mean no information leaks. Check whether any *valid* token was hit from that source (resolution outcome logs). If yes, treat those links as exposed: notify the host and offer regeneration. |
| **Forwarded link with unusual open volume** | Show the host the "unusually many opens" signal. The host can enable the event passcode, or revoke and regenerate that guest's link. |
| **Mass-send spam or phishing disguised as invitations (AL-16, report spikes)** | Open or update the Risk case (RB-14). An admin may stop the event or the account's sending (audited). Preserve evidence for 180 days (IT Rules). Notify Agent 10. If the email sending domain's reputation is affected, follow the SES escalation and review per-account caps. |
| **Bot-speed blocks hitting real users, or Turnstile failures in a WebView (AL-32)** | Check the block reason and the in-app browser. Raise the admin-set threshold or adjust the Turnstile mode for that form (audited). Never switch off the bot-speed block entirely. |

---

## RB-10 Bad migration or data corruption

1. **Stop the bleeding:**
   - Pause the workers that write the affected tables.
   - Disable the feature flag for the affected module.
   - If writes are corrupting data, put the affected module into read-only mode. Module-level maintenance flags are a foundation requirement.
2. **Determine the scope:** which rows and which time window. Use audit logs, the migration log and the `updated_at` columns.
3. **Expand migration that failed midway:** migrations run in transactions where possible, so re-run after the fix. For non-transactional steps (`CREATE INDEX CONCURRENTLY`), drop the invalid index and retry.
4. **Bad backfill or contract migration that destroyed or altered data:**
   - Restore into the recovery environment with RB-16 (B), targeting the release's restore point (`release-<tag>`, recorded by `promote.yml`).
   - Repair by selective, idempotent copy-back with two-person review.
   - **Ledger tables are never repaired by copy-back over existing rows.** Missing journals are re-posted. Wrong journals are reversed.
5. Run integrity checks (constraint validation, ledger balance, reconciliation per gateway, guest/link counts per event) before re-enabling writes.
6. Postmortem. Add a migration-check rule or rehearsal requirement that would have caught it.

---

## RB-11 VM failure: rebuild (target 1-2 h)

**Accepted risk (ADR-013 A3).** Until M1-HA, losing the VM stops RSVP, payments, the dashboard and the portals. Guest pages keep loading from the Cloudflare cache (subject to the cache-scope item in `INFRASTRUCTURE.md` §2). Target: service restored in **1-2 h**. Any outage longer than 1 h fires the upgrade trigger.

**Detection:** AL-29 (heartbeat missing, Tunnel down, external origin check), AL-01.

| Time | Step |
|---|---|
| T+0 | Both on-call people paged. Incident lead acknowledges. |
| T+15 min | Status page updated ("guest invitations are available; RSVP, payments and dashboards are being restored"). |
| T+15-30 min | Decision: restart in place, or rebuild (step 2). |
| T+60-120 min | Service restored and verified. |

**Steps:**

1. **Triage (≤ 15 min).**
   - OCI console or CLI: instance state, recent maintenance or capacity notices, budget or suspension notices (AL-30).
   - If the instance is stopped, hung or out of memory: reboot it **once**. If it returns within 15 min with its volumes intact, go to step 6 (Postgres runs crash recovery; Valkey reloads its AOF).
2. **Choose the rebuild target.**
   - **Oracle, same home region (default):** `tofu apply` in `envs/prod` creates a new A1 instance. If the data volume is intact, attach it (no database restore needed). Otherwise attach a new volume and restore (step 4).
   - **Lightsail Mumbai (fallback):** use `envs/prod-rebuild-lightsail` if "Out of host capacity" persists after 3 attempts or 15 min, if the account is suspended, or if the home region is down. Restore from **repo2** (S3). The amd64 images are the same tags.
3. **Fence the old VM before anything goes live.** Terminate or stop the old instance through the OCI API. If fencing cannot be confirmed (API down, region down), **rotate the Tunnel credentials** in Doppler so the old connector cannot rejoin, and change the database passwords. This prevents two databases from taking writes.
4. **Restore the database** (if no intact volume): RB-16 (A), to the end of the archived WAL. Analytics DB: restore the last nightly logical dump (C4 tolerates up to 24 h of loss). Valkey: reuse the AOF if the volume survived; otherwise start empty. Sessions are lost (users sign in again); rate-limit counters reset; jobs are re-enqueued from the outbox (RB-03 step 6).
5. **Bring up the stack with traffic closed.** Cloud-init installs Docker, Compose, pgBackRest and `cloudflared`, and pulls secrets from Doppler with a machine token issued through the break-glass procedure. Start Postgres, Valkey and the analytics DB, then api, worker (queues paused), web and admin. Caddy serves the maintenance page; `cloudflared` stays stopped.
6. **Verify:** `/ready` on every app; the ledger balance query returns 0 rows; the latest order, payment and RSVP timestamps against the last archived WAL (record the RPO); guest-view for a synthetic canary event; admin login with MFA; `pgbackrest check` on both repositories (a new timeline after a restore needs a new full backup soon).
7. **Open traffic:** start `cloudflared` (or switch Caddy from maintenance to the apps). Resume queues gradually, money queues first.
8. **Recover money and events:**
   - `payments:refetch --since <outage start − 5 min>` for every active gateway, and for the payout provider; then reconcile (RB-04);
   - check that gateway webhooks resumed;
   - list events with a ceremony today or tomorrow and contact those hosts if RSVPs may have failed.
9. **After:**
   - Record RTO and RPO in `DRILL_LOG.md` (incident row).
   - If the outage exceeded 1 h, the upgrade trigger has fired: open RB-12 (c) with the owner.
   - If rebuilt on Lightsail, decide with the owner whether to stay there, return to Oracle, or move straight to M1-HA.
   - Postmortem within 5 working days.

---

## RB-12 Emergency upgrade

Use when a trigger in `INFRASTRUCTURE.md` §8 fires (AL-28, AL-30, AL-31), before a peak season whose forecast exceeds half of the measured ceiling, or after RB-11. Stage and provider changes need owner approval (R-4); in an emergency, the on-call owner approves in the incident channel.

| Path | When | Guest impact | Steps |
|---|---|---|---|
| **(a) Paid Oracle shape** | CPU, memory or disk pressure; a peak within days | A reboot of a few minutes (?), with guest pages from cache | 1. Confirm the Pay-As-You-Go budget alert. 2. Take an incremental pgBackRest backup. 3. Change the A1 shape (for example 4 OCPU / 24 GB) in `envs/prod` and apply in the 03:00 IST window. 4. Raise container limits through the Compose overlay. 5. Verify (RB-11 step 6). 6. Record the new monthly cost. |
| **(b) Second VM + load balancer** | App tier saturated even after (a); need for redundancy of web and api | None (traffic shifts by health check) | 1. Apply a second `vm_host` instance with the app profile of `compose_stack` (web, admin, api, worker consumers) and its own Tunnel connector. 2. Allow VM 2 to reach Postgres and Valkey on VM 1 over the private VCN subnet only, with TLS. 3. Enable `load_balancer` (Cloudflare Load Balancing, two origins, `/ready` monitors, $5/month). 4. Optional: a Postgres streaming standby on VM 2 (manual promotion with RB-16 notes). 5. Deploys now go one VM at a time (`CI_CD.md` §7). VM 1 is still a single point of failure for database writes. |
| **(c) Move to M1-HA** | Any §8 trigger sustained, the first outage > 1 h, any Oracle capacity or suspension notice | None for guests; a 2-5 min write pause at cut-over | Follow HOSTING_COMPARISON §9.10.7 and §6.4: build `envs/m1ha`; logical replication from PG 17 (`wal_level = logical` is already set) to the target (RDS PG 17 is safer than Lightsail PG 16, ?); verify row counts and ledger invariants; drain and repoint Valkey; add the new origins to the Cloudflare LB pool and shift by weight; `db.writePause` for cut-over; keep the Oracle VM as a cold spare for 14 days. Update this document and `BACKUP_AND_DR.md` to the managed-database procedures. |
| **(d) Lean managed or AWS** | Stage 2 triggers (HOSTING_COMPARISON §9.9.3) | As (c) | Same images and module interfaces; HOSTING_COMPARISON §9.7 steps. |

---

## RB-13 Gateway switch, automatic failover and kill switch

**Set-up (OD-23, R-2):** Cashfree primary, Razorpay secondary (warm), PayU optional third UPI route, enabled only with a signed 0% quote. All sit behind `PaymentProvider`; configuration lives in `provider_configs`, `routing_rules` (per method) and `provider_health`. Refunds and disputes always stay on the original gateway. Shagun is unaffected by all of this: it goes directly to the host's UPI.

**A. Planned one-click switch (maker-checker)**

1. Maker selects the new routing in the admin gateway page (for example UPI → Razorpay, cards → Cashfree) and gives a reason.
2. Checker approves in one click. A new routing version is published and reaches every instance in ≤ 60 s (NFR-OP-04). No restart and no downtime.
3. Orders created before the switch complete on their original gateway.
4. Verify: new checkouts land on the new gateway (dashboard), its webhooks arrive and verify, and the next daily reconciliation is clean for both gateways.
5. Payout batches switch only if the payout routing was part of the change.

**B. Automatic failover (AL-21, AL-22)**

1. The health check (success rate, latency, error codes per method, provider status) marks a gateway unhealthy for a method; routing moves that method to the next healthy gateway. AL-22 pages.
2. A person confirms within 30 min: check the gateway's status page and our error codes. If the failover was wrong (our own bug), fix forward or switch back through A.
3. **Failback is manual** through A after the primary has been healthy for at least 30 min (avoids flapping; proposal, confirm with Agent 08).
4. Afterwards: `payments:refetch` on the failed gateway for the window; check for **double captures** (a customer paid on both gateways for one order): the second capture is refunded automatically or queued for finance; never two entitlements.

**C. Kill switch (one person)**

1. Any authorised admin can stop all new checkouts, or one gateway, instantly. Checkout shows "try again later". Invitations, RSVP, gallery and shagun are unaffected; in-flight webhooks are still processed.
2. A second admin must review within **24 h** (AL-22 reminds at 20 h): confirm with a reason, or revert.
3. On release: watch the first 20 checkouts per method.

**D. Starting a dormant gateway (for example PayU)**

1. Confirm the signed 0% quote reference is recorded in its provider config.
2. Live keys and webhook secret in Doppler; webhook endpoint `api.invitationhub.store/v1/webhooks/payu` verified.
3. Rehearse in staging with its sandbox first; then enable for one method at a small share and watch.

---

## RB-14 Fraud case handling (admin-only stop)

**Principles (L-17, L-18):** the system never stops an event by itself and never delays host links. Risk scoring only raises the score, records evidence and alerts. **Only an admin stops an event**, through `events.suspend`. Only bot-like speed is blocked automatically (RB-09). All thresholds are admin-set.

1. **Open the case** in the Risk tab (from AL-23, a report spike, or support). The evidence shows each signal: account age, link velocity, sensitive names (celebrity, bank, government), UPI-name mismatch, external links, reports, bot score.
2. **Investigate** with the deep-investigation analytics: related accounts (same device, UPI ID, PAN, payment instrument), open geography and timing, report texts, the guest page as guests see it. Add notes to the case.
3. **Decide and record the reason:**
   - **False positive:** close the case with a note (feeds threshold tuning). Nothing changes for the host.
   - **Unclear:** contact the host by email; the event stays live.
   - **Fraud:** admin one-click stop. The event becomes SUSPENDED (audited, reason required). Guest pages show a neutral safety notice (never a raw 404); the shagun UPI details are removed from the page; links are not deleted. The host is told why and how to appeal. A second admin reviews the stop within 24 h.
4. **Protect guests:** the platform holds no gift money. If guests may have paid a fraudster's UPI ID, the notice page tells them to contact their bank or UPI app and the national cybercrime helpline ⚖ (wording from Agent 10).
5. **Preserve evidence** in the preservation vault for 180 days (IT Rules); longer under legal hold. Law-enforcement requests go to Agent 10 ⚖.
6. **Influencer fraud** (self-referral, duplicate PAN or bank, fake traffic): commissions move to `HELD`; payouts stay blocked; the verification case appears in the Mismatch tab.
7. **Reinstate** (if the appeal succeeds): admin un-suspends with a reason; the host is notified.

---

## RB-15 Content report and takedown

**Timers** (IT Rules as amended 2026, from `docs/security/DATA_GOVERNANCE.md` §6 ⚖ confirm sub-rules):

| Trigger | Timer |
|---|---|
| Government or court takedown order | **3 hours** |
| Complaint about specified content (NCII, nudity, impersonation) | **2 hours** |
| Urgent complaint | 36 hours |
| Other grievance | 7 days |
| CSAM hash match or confirmed CSAM | Immediate |

**Upload-time scan (L-19).** Every photo is scanned before it is accepted. Nudity or violating content is rejected with "this content violates the rules and cannot be shared". No human step is needed. Appeals of false rejections go through the grievance system.

**Report flow:**

1. A report arrives from the report button on an invitation or a photo (Turnstile-protected). The SLA timer starts (AL-25 at 50% and at breach).
2. **Reported photos are hidden pending review by default** (L-19). The admin can switch this default off; check the current setting in the moderation queue header.
3. Review in the moderation queue:
   - **Remove:** the item moves to the preservation vault (180 days); the reporter and uploader are told; the host is told if their event is affected.
   - **Restore:** visible again; the reporter is told.
4. Invitation-level reports (text, external links, impersonation, fraud): remove the offending content, or open a Risk case and use RB-14 if the event itself is fraudulent.
5. **Government or court order:** the on-call person acknowledges, legal checks authenticity ⚖, the content is removed within 3 h, preserved and recorded in the grievance log.
6. **CSAM:** blocked at once and never shown to anyone, including the host; preserved; reported to the authorities as set out in `DATA_GOVERNANCE.md` ⚖; the uploader account is flagged and an admin suspends it. Staff never download or forward the material.
7. **Classifier outage:** uploads fail closed (RB-05); reports are still accepted and reviewed manually against the timers.
8. Close: grievance log entry with timestamps, decision and reason (feeds the monthly compliance report).

---

## RB-16 Restore from pgBackRest

Design and repositories: `BACKUP_AND_DR.md` §3. Stanza `main`. **repo1** = OCI Object Storage (home region, fastest for Oracle rebuilds); **repo2** = S3 `ap-south-1` in the separate AWS account (use for Lightsail rebuilds, or whenever repo1 or the Oracle account is unavailable). Passphrases come from Doppler, or the sealed offline copy (two people).

**0. Check the repositories:**

```
pgbackrest --stanza=main --repo=1 info
pgbackrest --stanza=main --repo=2 info
```

**(A) Full restore to the latest point (VM rebuild, RB-11):**

```
# Postgres stopped, empty or stale data directory on the data volume
pgbackrest --stanza=main --repo=<1|2> --delta restore
# start Postgres; it replays archived WAL to the end and promotes
```

**(B) Point-in-time restore into the recovery environment (data loss or corruption, RB-01, RB-10):**

```
pgbackrest --stanza=main --repo=2 --type=time \
  --target="2026-12-01 10:41:00+05:30" --target-action=promote \
  --pg1-path=/srv/recovery/pgdata restore
# or --type=name --target=release-<tag> for a release restore point
```

The recovery environment is the isolated restore container on the VM (small restores) or `envs/prod-recovery` (a temporary VM in India). It never runs on CI runners and is destroyed afterwards.

**(C) Nightly restore test:** automated; see `BACKUP_AND_DR.md` §4.

**After every restore:**

1. Wait for recovery to finish; check the server log for the final WAL replayed.
2. `pg_amcheck` on the hot tables; the ledger balance query returns 0 rows; row counts are plausible.
3. Record the RPO: the newest `ledger_entries.created_at` and `rsvps.updated_at` against the incident start.
4. For (B) restored back into production data: replay the deletion log for the window (ADR-009).
5. For (A): `pgbackrest --stanza=main check`, then a new full backup within 1 h (new timeline).

**Cross-architecture restore** (arm64 backup onto the amd64 Lightsail fallback) is not a documented PostgreSQL guarantee (?). It is proven in the quarterly Lightsail drill. If it fails, restore the nightly logical dump (B3) instead and replay payments from the gateways (RPO up to 24 h for non-payment data, owner decision at the time).
