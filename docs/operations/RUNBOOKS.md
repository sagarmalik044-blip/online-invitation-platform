# Runbooks

| | |
|---|---|
| Owner | Agent 12. Domain owners review the runbooks for their module (08 for money, 05 for links/guests, 10 for security). |
| Status | Draft v0.1. Each runbook is rehearsed at least once in staging before R1 launch. Results go to `DRILL_LOG.md`. |
| Conventions | Commands are written for the option-A reference stack (`docs/devops/INFRASTRUCTURE.md`). Provider-specific steps are filled in at provisioning (marked ⟨provider⟩). Every manual data change is done through an audited admin or script path, never ad-hoc SQL on production without a second person reviewing it (two-person rule). |

**Index:**

| ID | Runbook | Alerts |
|---|---|---|
| RB-01 | Database degraded / point-in-time restore | AL-01, AL-12 |
| RB-02 | Failover (database primary, API region, CDN/origin) | AL-01, AL-03 |
| RB-03 | Queue backlog, DLQ replay, outbox lag, Redis evictions, retention-job failure | AL-04, AL-05, AL-06, AL-11, AL-19 |
| RB-04 | Webhook backlog, signature failures, reconciliation mismatch | AL-07, AL-08 |
| RB-05 | Provider outage (payments, WhatsApp/SMS, email, AI, video) | AL-09, AL-13 |
| RB-06 | Token-encryption key rotation (planned and emergency) | Planned / AL-20 |
| RB-07 | Bad template publish rollback | Reports, AL-18 |
| RB-08 | Bad deploy rollback (code) | AL-18, CI_CD §8 triggers |
| RB-09 | Mass link abuse, token enumeration, mass-send spam | AL-10, AL-16 |
| RB-10 | Bad migration or data corruption | AL-12, integrity checks |

---

## RB-01 Database degraded / point-in-time restore

**Symptoms.** Pool wait above budget, slow queries, storage pressure, PITR archive failures, or data loss that needs a restore.

**Immediate actions:**

1. Check the DB dashboard: CPU, connections, top queries (`pg_stat_statements`), locks (`pg_locks` joined with `pg_stat_activity`), storage.
2. If one runaway query or job is the cause: pause the offending queue (`worker:pause <queue>` admin action), or cancel the query (`pg_cancel_backend`; `pg_terminate_backend` only if cancel fails).
3. If connections are exhausted: confirm the pooler is in use; scale the API down **temporarily** if instances exceed the pool sizing; never raise `max_connections` blindly.
4. Guest shells keep serving from the CDN. Confirm the fallback (generic greeting) is working.

**Point-in-time restore** (for data loss or corruption; never restore over production in place):

1. Find the target time (just before the bad event) from audit logs and app logs. Record it in the incident.
2. ⟨provider⟩ Restore PITR to a **new** instance (the recovery environment) at the target time.
3. Verify the restored data: row counts on affected tables, sample records, ledger balance check (`SELECT journal_id FROM ledger_entries GROUP BY journal_id HAVING sum(CASE dr_cr WHEN 'DR' THEN amount ELSE -amount END) <> 0` must return 0 rows).
4. Choose the repair path:
   - **(a) Selective repair** (preferred): export the affected rows from the restored instance and re-apply them to production through an audited, idempotent script (two-person review).
   - **(b) Full cutover** (last resort): stop writes, put the platform in maintenance mode except guest shells, repoint the apps to the restored instance, replay the outbox and webhook events received after the target time from the provider (Razorpay event re-fetch), then reconcile.
5. Run reconciliation (RB-04 step 4) and integrity checks. Lift maintenance mode.

**Verify:** SLO dashboards normal; reconciliation clean; affected hosts notified if their data changed.

---

## RB-02 Failover

| Scenario | Action |
|---|---|
| **Database primary failure** | The managed provider fails over (HA). Watch the failover. The app reconnects through the pooler. Writes queued in the outbox and retried idempotently. After recovery, check for errors in the failover window and that webhook processing has resumed. |
| **API region or platform outage** | (1) Confirm via the provider's status page and synthetic probes. (2) If the outage exceeds 30 min and an option-B warm standby exists: deploy the api/worker images to the standby, point at the DR database replica (promote it **only** if the primary region is declared lost; this accepts the replica lag as data loss), and switch DNS (Cloudflare load balancer pool). (3) Without a standby: maintenance mode for writes; guest shells and the generic greeting keep serving from the CDN; status-page update. |
| **CDN or Cloudflare issue** | Check whether it is a configuration change (recent WAF or rule change → revert via IaC) or a provider incident. The guest domain is the priority. If WebViews are being challenged, relax the bot rules for the guest hostname. |
| **Origin unreachable from the CDN** | Check origin health, certificates and the origin-protection allow-list. Roll back a recent infrastructure change. |

**Communication:** status page within 15 min for P1; host banner; support macro.

---

## RB-03 Queue backlog, DLQ replay, outbox lag, Redis evictions, retention job

1. **Identify the queue:** depth, age, failure rate, consumer count.
2. **Consumers down or crash-looping:** check worker logs for the error class. Roll back the worker (RB-08) if it started after a deploy.
3. **Backlog because of volume:** scale the worker group for that queue (bounded by provider rate limits and DB headroom). Never exceed configured concurrency for money queues (`ledger`, `payouts`, `webhooks`), because ordering and contention matter.
4. **Poison messages:** these move to the DLQ after max attempts. Inspect via the admin "DLQ browser" (payload shown with redaction).
   - Fix the bug first.
   - Then **replay** with `worker:dlq:replay <queue> --ids …` or `--all-since <ts>`. Consumers are idempotent, so a replay is safe.
   - Never delete DLQ messages for money queues without Agent 08 approval and a recorded reason.
5. **Outbox lag:** check the relay process. Restart it if it is stuck. The relay picks up unpublished rows in order and is idempotent by event ID.
6. **Redis evictions (AL-11):** treat as P1.
   - Check `maxmemory-policy` (must be `noeviction`) and memory usage. Scale memory.
   - Jobs may have been lost: compare outbox/DB state against job results (for example orders in PENDING with captured payments) and re-enqueue from the source of truth (outbox or DB), never from memory.
7. **Retention or deletion job failed (AL-19):** rerun for the missed window. It is idempotent. Deletion that is overdue is a compliance item: notify Agent 10, and record it if it exceeds the policy window.

---

## RB-04 Webhook backlog, signature failures, reconciliation mismatch

1. **Signature failures spike:**
   - Check for a recent webhook-secret rotation. Keep the old secret during the overlap window (T-007 §10).
   - Check the source IPs and payloads in `webhook_events` (rejected rows).
   - If it looks like forgery: there is nothing to undo (unverified events were never processed). Notify Agent 10. Add WAF rules.
2. **Processing backlog:** the acknowledgement endpoint must stay fast (it only stores and enqueues). Scale the `webhooks` consumers. Provider retries continue for ~24 h, and dedupe on the provider event ID prevents double effects.
3. **Missed webhooks** (provider outage or our outage beyond the retry window): run `payments:refetch --since <ts>` to fetch payments, refunds, settlements and payouts from the provider API, then process them through the same idempotent handlers.
4. **Reconciliation mismatch (AL-08):**
   - Open the finance task. Categorise each mismatch: missing in ledger, missing at provider, amount or currency mismatch, status mismatch.
   - **Never edit ledger rows.** Corrections are reversing or adjusting journals posted through the finance admin tool with a reason (ADR-008).
   - An amount mismatch on capture stays quarantined (entitlement not granted) until finance resolves it with the provider.
5. **Ledger imbalance (> 0):** this must never happen. Stop the `ledger` consumers, page Agent 08, and find the journal(s). Fix by a correcting journal after root cause. Postmortem required.

---

## RB-05 Provider outage

| Provider | Degradation (Bible §7.4) | Actions |
|---|---|---|
| Payments (Razorpay) | Checkout shows "try again". Invitations, RSVP and gallery are unaffected. | Confirm on the provider's status page. Flip the `payments` kill switch if errors are confusing users. Pending orders expire normally. After recovery: `payments:refetch` for the outage window, then reconcile. |
| WhatsApp API (R2) / SMS | Assisted `wa.me` and share links still work | Pause the API-send queues. Show the host a banner. Resume with rate limits; do not burst the backlog beyond provider quality limits. |
| Email | Retries with backoff; transactional mail is queued | Watch bounce and complaint rates on recovery. Switch to the secondary provider only if one is configured and the domain is authenticated. |
| AI | Deterministic CSV/XLSX import still works; the AI assistant shows "unavailable" | Kill switch `ai`. Imports queued for AI wait or the host is offered manual mapping. |
| Video (Stream/Mux) | Posters and still images are shown; uploads queued | Pause `media` video jobs; resume after recovery. |

---

## RB-06 Token-encryption key rotation

Guest-link tokens are looked up by SHA-256 hash. The encrypted copy (for re-sharing) uses AES-256-GCM with a key ID (ADR-002). **Rotation never changes the tokens themselves**, so sent links keep working.

**Planned (yearly):**

1. Generate the new key (32 random bytes) in the secrets manager as `TOKEN_KEY_<kid>`. Add it to the key ring with status `active-encrypt`. The previous key becomes `decrypt-only`.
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
4. Purge the CDN shells for the affected invitation versions. Verify renders through the template QA harness.
5. Root cause: was a QA matrix cell skipped? Add a regression fixture.

---

## RB-08 Bad deploy rollback (code)

1. Automatic triggers (`docs/devops/CI_CD.md` §8) should already have shifted traffic back. Confirm the active revision.
2. Manual rollback:
   - container platform: route 100% to the previous revision;
   - web/admin: instant rollback;
   - worker: drain, then the previous revision.
3. If the release included an **expand** migration, leave it in place. Old code is compatible.
4. Disable the release's new flags if they were exposed.
5. Record the incident. The fix goes through the normal flow, or the hotfix flow (`docs/deployment/RELEASE_PROCESS.md` §7).

---

## RB-09 Mass link abuse, token enumeration, mass-send spam

| Situation | Action |
|---|---|
| **Enumeration (AL-10)** | Confirm the source (trusted client IP via `CF-Connecting-IP`, ASN, user agent). Apply WAF and rate rules for the source. Uniform responses mean no information leaks. Check whether any *valid* token was hit from that source (resolution outcome logs). If yes, treat those links as exposed: notify the host and offer regeneration. |
| **Forwarded link with unusual open volume** | Show the host the "unusually many opens" signal. The host can enable the event passcode, or revoke and regenerate that guest's link. |
| **Mass-send spam / phishing disguised as invitations (AL-16, report-link spikes)** | Suspend sending for the account (admin action, audited). Put the event's guest pages behind an interstitial if the content is malicious. Preserve evidence for 180 days (IT Rules). Notify Agent 10. If the platform domain's reputation is affected (WhatsApp or email blocking), follow the email/WhatsApp provider escalation and review the per-account caps. |

---

## RB-10 Bad migration or data corruption

1. **Stop the bleeding:**
   - Pause the workers that write the affected tables.
   - Disable the feature flag for the affected module.
   - If writes are corrupting data, put the affected module into read-only mode. Module-level maintenance flags are a foundation requirement.
2. **Determine the scope:** which rows and which time window. Use audit logs, the migration log and the `updated_at` columns.
3. **Expand migration that failed midway:** migrations run in transactions where possible, so re-run after the fix. For non-transactional steps (`CREATE INDEX CONCURRENTLY`), drop the invalid index and retry.
4. **Bad backfill or contract migration that destroyed or altered data:**
   - Restore into the recovery environment by PITR (RB-01) at a time just before the migration (noted per the release checklist).
   - Repair by selective, idempotent copy-back with two-person review.
   - **Ledger tables are never repaired by copy-back over existing rows.** Missing journals are re-posted. Wrong journals are reversed.
5. Run integrity checks (constraint validation, ledger balance, reconciliation, guest/link counts per event) before re-enabling writes.
6. Postmortem. Add a migration-check rule or rehearsal requirement that would have caught it.
