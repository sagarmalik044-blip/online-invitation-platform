# Queues and Jobs

Owner: Agent 05. The runtime (BullMQ bootstrap, schedulers, outbox relay) is owned by Agent 12. Status: Proposed (updated for T-029). R1 is the launch release.

## Rules for every job

- **Queues, workers and code location.** BullMQ runs on Redis (Valkey). One worker process type hosts all queues, and the number of replicas scales on queue depth and age. Job adapters live in `apps/worker/src/jobs/<queue>/<job>.ts`. They parse the payload with its zod contract (`packages/contracts/jobs`) and call **one** module function.
- **Payload contract.** Every payload carries:
  - `jobVersion`
  - `tenantId`
  - `causationId` (the requestId or eventId that caused it)
  - an idempotency key

  Payloads hold **IDs, not data blobs**. They never hold secrets, tokens, PAN or bank details, or full PII.
- **Idempotency.** Every job is idempotent on its key. Where re-execution would cause a side effect, the module records `processed_jobs(job, key)` in the same transaction as the side effect.
- **Retry defaults.** Exponential backoff with full jitter, `base 2s, cap 10m`, and `attempts` set per job. Non-retryable `AppError`s (`retryable: false`) fail immediately to the DLQ.
- **Dead-letter queues.** Each queue has a DLQ (`<queue>.dlq`). A DLQ item:
  - appears on the ops dashboard;
  - can be replayed by an admin action (`admin:jobs.replay`, audited);
  - raises an alert above a threshold.

  Nothing is dropped silently.
- **Timeouts and shutdown.** Every job has a timeout, past which it is marked failed and retried. Graceful shutdown drains in-flight jobs for up to 30 s.
- **Fair use.** Concurrency is set per queue and per instance. Jobs are grouped by tenant (BullMQ groups) so that one large host cannot starve the others.
- **Nothing hard-coded (R-1).** Concurrency, schedules, intervals, thresholds and alert levels below are defaults held in configuration, not code constants.
- **Near-free stage (one Oracle ARM VM, ADR-013 Amendment 3).** The worker container has CPU and memory limits (`cpus: 0.75` as the starting point). CPU-heavy queues (`media`, `trust-safety` scans) run at concurrency 1 so the API p95 stays within budget (`HOSTING_COMPARISON.md` §9.10.3). The values in the table apply from the second VM onward.
- **Risk never blocks.** No job in this catalogue delays link generation, sending or guest pages because of a risk score (L-18). Risk jobs only score, open cases and alert.
- **Metrics.** Each queue reports these metrics, and the alerts below use them:
  - waiting count
  - active count
  - p95 job age
  - p95 duration
  - failure rate
  - DLQ depth

## Outbox relay (not a BullMQ job)

| Item | Value |
|---|---|
| Trigger | Polling every 250 ms, plus Postgres `LISTEN outbox_new` |
| Work | Select unpublished rows `FOR UPDATE SKIP LOCKED LIMIT 500`, publish to the topic queue for each `event_type`, set `published_at` |
| Ordering | Per `aggregate_id`, using BullMQ groups (KERNEL §5) |
| Idempotency | Event ID. Consumers dedupe through `processed_events`. |
| Alert | Oldest unpublished row older than 60 s (warning), older than 300 s (page); relay instance down |

## Job catalogue

C means concurrency per instance. Retry is shown as attempts / backoff. Rows added in T-029 are at the end of the table.

| Queue → job | Trigger | Payload (IDs) | C | Retry | Timeout | Idempotency key | DLQ handling | Alert |
|---|---|---|---|---|---|---|---|---|
| **webhooks** → `webhooks.process` | Insert into `webhook_events` (any gateway: Cashfree, Razorpay, PayU) | `{webhookEventId}` | 8 | 10 / exp, up to ~6 h | 30 s | provider + provider event ID | Finance queue. The event stays RECEIVED or QUARANTINED, and can be replayed after a fix. | DLQ > 0 (page). Quarantine count > 0 (finance). |
| **payments** → `payments.fetch-status` | Checkout-result call; stale PENDING_PAYMENT orders older than 15 min | `{orderId}` | 8 | 5 / exp | 15 s | `fetch:{orderId}:{attemptWindow}` | Drop after the order expires, then reconciliation picks it up. Always queries the order's original provider. | Failure rate > 5% |
| **payments** → `payments.expire-orders` | Cron every 5 min | `{}` | 1 | 3 | 60 s | Cron window | n/a | Job missed twice |
| **payments** → `payments.execute-refund` | Refund APPROVED | `{refundId}` | 4 | 8 / exp | 30 s | `refund:{refundId}` (provider idempotent refund) | Finance task. Refunds always run on the payment's original gateway. | DLQ > 0 (page) |
| **reconciliation** → `reconciliation.daily` | Cron 03:30 IST, one run per enabled provider | `{provider, date}` | 1 | 5 / 30 min | 30 min | `recon:{provider}:{date}` | Finance alert | Mismatches > 0 (finance). Job not completed by 06:00. |
| **ledger** → `ledger.daily-balances` | Cron 02:00 IST | `{date}` | 1 | 5 | 20 min | `bal:{date}` | Retry next run | Trial balance ≠ 0 (page) |
| **orders** → `orders.issue-invoice` | `order.paid` | `{orderId}` | 4 | 8 / exp | 60 s | `invoice:{orderId}` | Finance task | DLQ > 0 |
| **notifications** → `notifications.email` | Module enqueue (invitation auto-send, reminders, thank-you, receipts, co-host invites, staff alerts) | `{outboundMessageId}` | 16 | 6 / exp, up to 1 h | 15 s | `outboundMessageId` | Marked FAILED and visible to the host or support | Failure rate > 2%; bounce or complaint spike |
| **notifications** → `notifications.host-digest` | `rsvp.submitted` (debounced 10 min per event) | `{eventId, windowStart}` | 4 | 5 | 30 s | `digest:{eventId}:{window}` | Skip with a log entry | n/a |
| **notifications** → `notifications.host-photo-notice` | `media.ready`, coalesced per event over `notifications.coalesce_window` (L-26, L-30) | `{eventId, windowStart}` | 4 | 5 / exp | 30 s | `photonotice:{eventId}:{window}` | Skip with a log entry; the in-app badge still counts from the data | DLQ > 0 |
| **notifications** → `notifications.web-push` | A host notice on a channel the host allows (L-30) | `{notificationId, subscriptionId}` | 8 | 5 / exp | 15 s | `push:{notificationId}:{subscriptionId}` | A 404 or 410 from the push service deletes the subscription; other failures FAILED | Failure rate > 5 % |
| **notifications** → `notifications.whatsapp` (later option, admin toggle) | Platform WhatsApp API send for a consenting guest | `{outboundMessageId}` | 8, plus a provider rate limiter | 5 / exp | 15 s | `outboundMessageId` | FAILED status for that guest | Template rejection; quality rating drop |
| **notifications** → `notifications.sms` (later option, admin toggle; needs TRAI DLT) | Same as WhatsApp | `{outboundMessageId}` | 8 | 5 | 15 s | `outboundMessageId` | FAILED | DLT rejection |
| **notifications** → `notifications.delivery-event` | Email (or later WhatsApp) delivery webhook | `{webhookEventId}` | 8 | 5 | 15 s | provider event ID | n/a | n/a |
| **imports** → `imports.parse` | Host starts an import | `{batchId}` | 4, grouped per tenant | 3 / exp | 5 min | `parse:{batchId}:{revision}` | Batch FAILED with a user-visible reason | Failure rate > 5%; p95 > 30 s for 1k rows |
| **ai** → `ai.extract-event-details` | Studio upload or paste | `{aiJobId}` | 8 (bulkhead), quota-checked | 3 / exp | 60 s | `aiJobId` | Job FAILED, so the UI offers "fill manually" | Provider error rate > 10%; spend over budget |
| **ai** → `ai.extract-guests` (behind its flag) | Import of a PDF or image | `{batchId, sourceRef}` | 4 | 3 / exp | 3 min (10 pages) | `aiguests:{batchId}` | Batch "needs manual entry" | Same as above |
| **ai** → `ai.suggest-mapping` | XLSX/CSV import with unmapped columns | `{batchId}` | 8 | 2 | 20 s | `map:{batchId}` | Fall back to manual mapping | n/a |
| **links** → `links.generate-bulk` | Generate request for more than 500 guests | `{eventId, guestIds[] or "all", requestId}` | 2, grouped per tenant | 5 | 5 min | `links:{eventId}:{idemKey}` | Host notified; partial state is safe because of the unique active link per guest | DLQ > 0 |
| **links** → `links.record-open` | `link.opened` | `{linkId, at, uaClass}` | 32 | 5 | 5 s | `open:{linkId}:{minuteBucket}` | Drop after max attempts (analytics loss is tolerable) | Lag > 5 min |
| **tokens** → `tokens.reencrypt` (`tokens:reencrypt`) | Admin key rotation (new `kid` active), or a lazy re-encrypt backlog above threshold | `{kidFrom, kidTo, cursor?, batchSize: 1000}` | 1 (sequential batches; self-re-enqueues with the next cursor) | 10 / exp | 5 min per batch | `reencrypt:{kidFrom}:{kidTo}:{cursor}` | Rotation stays in progress. The old key is kept readable until the job reports zero rows on `kidFrom`, so links never break. | Stuck > 1 h; rows still on a retired `kid` past the rotation deadline (page) |
| **trust-safety** → `trust-safety.sla-check` | Cron every 5 min | `{asOf}` | 1 | 3 | 2 min | `tssla:{window}` | Retry next run | Any report within 25% of its SLA deadline (page for 2 h / 3 h bases); job missed twice (page) |
| **links** → `links.og-image` | First crawler hit, or invitation republish, or a new `preview_card_brand` variant | `{linkId or invitationVersionId}` | 4 | 3 | 20 s | `og:{linkId}:{versionId}:{brandVariantId}` | Use the generic OG image | Failure rate > 10% |
| **invitations** → `invitations.publish-fanout` | `invitation.version_published` | `{invitationVersionId}` | 4 | 5 | 2 min | `fanout:{versionId}` | Retry. Caches go cold, which is not a correctness problem. | DLQ > 0 |
| **templates** → `templates.validate-version` | Designer validate (includes the licence check for fonts, images and music) | `{versionId}` | 2 | 2 | 10 min | `validate:{versionId}:{packageHash}` | Version stays VALIDATING with a report | Stuck > 30 min |
| **templates** → `templates.qa-render` | Submit QA (matrix: devices, in-app browsers, 7 languages, long and short names, slow network, function combinations, budgets) | `{versionId, matrixId}` | 2, using a headless browser pool | 2 | 20 min | `qa:{versionId}:{matrixId}` | QA FAILED with the defect report; publishing stays blocked | n/a |
| **media** → `media.ingest` | Photo object created in quarantine (guest gallery or host asset); the photo is compressed lightly to the admin-set size and quality and only that is kept (L-24) | `{objectKey, mediaItemId}` | 4 (CPU) | 4 / exp | 10 min | `ingest:{mediaItemId}` | Item stays QUARANTINED; uploader told "processing failed" | p95 > 30 s for images |
| **media** → `media.transcode-callback` (later option, `media.video` flag) | Video service webhook | `{webhookEventId}` | 8 | 5 | 15 s | provider event ID | n/a | Transcode failures > 5% |
| **media** → `media.export-zip` | Photo download purchase paid | `{purchaseId}` | 2 | 4 | 30 min | `zip:{purchaseId}` | Finance/support task with a refund path | DLQ > 0 |
| **commissions** → `commissions.accrue` | `order.paid` with a frozen influencer attribution (template purchase or photo download) | `{orderId}` | 4 | 8 | 30 s | `accrue:{orderItemId}` | Finance task | DLQ > 0 |
| **commissions** → `commissions.mature` | Cron hourly | `{asOf}` | 1 | 5 | 10 min | `mature:{hour}` | Retry next run | Missed twice |
| **commissions** → `commissions.adjust` | `order.refunded` | `{refundId}` | 4 | 8 | 30 s | `adjust:{refundId}` | Finance task | DLQ > 0 |
| **payouts** → `payouts.execute` | Payout APPROVED (by AUTO mode after every check passed, or by a finance approver) | `{payoutId}` | 2 | 6 / exp | 30 s | `payout:{payoutId}` (provider payout idempotency key) | Finance task. Never auto-retried after a provider "processing" response; waits for the webhook. | DLQ > 0 (page) |
| **analytics** → `analytics.ingest` | `/v1/collect` batches; outbox mapping | `{batchRef}` | 8 | 5 | 30 s | `batchRef` | Drop after max attempts, counted | Lag > 15 min; drop rate > 1% |
| **analytics** → `analytics.rollup-hourly` / `daily` | Cron | `{window}` | 1 | 5 | 15 / 60 min | `rollup:{grain}:{window}` | Retry next run | Missed twice |
| **retention** → `retention.guest-pii` | Cron daily (guest data 180 days after the event by default, admin-set) | `{asOf}` | 1 | 5 | 60 min | `ret:guest:{date}` | Retry; report counts | Not run in 48 h |
| **retention** → `retention.import-files` | Cron hourly; import commit or discard | `{batchId?}` | 2 | 5 | 10 min | `ret:import:{batchId}` | Retry | Files older than 7 days found |
| **retention** → `retention.media-expiry` | Cron daily | `{asOf}` | 1 | 5 | 60 min | `ret:media:{date}` | Retry | Not run in 48 h |
| **retention** → `retention.analytics-purge` | Cron monthly (raw analytics 13 months by default, admin-set) | `{month}` | 1 | 3 | 2 h | `ret:anl:{month}` | Retry | n/a |
| **retention** → `retention.account-deletion` | Grace period elapsed | `{deletionRequestId}` | 2 | 8 | 30 min | `del:{deletionRequestId}` | Support task | Pending past SLA |
| **privacy** → `privacy.sla-check` | Cron daily | `{asOf}` | 1 | 3 | 5 min | `sla:{date}` | n/a | Request past the 30-day internal target; within 10 days of the 90-day legal ceiling (page) |
| **users** → `users.export` | Export request | `{exportJobId}` | 2 | 4 | 20 min | `exportJobId` | User notified of failure | DLQ > 0 |
| **seo** → `seo.build-sitemaps` | Cron 6-hourly; `template.version_published` (debounced) | `{}` | 1 | 3 | 10 min | `sitemap:{window}` | Serve the previous sitemap | Stale > 24 h |
| **seo** → `seo.broken-links` / `seo.search-console-sync` (R2) | Cron daily | `{date}` | 1 | 3 | 30 min | `seo:{job}:{date}` | Stale snapshot, labelled | n/a |
| **events** → `events.end-scheduler` | Cron every 15 min | `{asOf}` | 1 | 3 | 5 min | `end:{window}` | Retry | n/a |
| **trust-safety** → `trust-safety.scan-upload` | Enqueued by `media.ingest` after magic bytes, ClamAV and the sharp re-encode, for every photo and host image | `{mediaItemId}` | 4 (classifier bulkhead; 1 on the near-free VM) | 4 / exp | 60 s | `scan:{mediaItemId}` | Item stays QUARANTINED; the uploader sees "still processing"; support task | CSAM match (page, incident); classifier error rate > 5%; p95 > 20 s |
| **media** → `media.finalize` | `moderation.scan_completed` | `{mediaItemId, scanId}` | 4 | 4 / exp | 5 min | `finalize:{mediaItemId}` | Item stays QUARANTINED | DLQ > 0 |
| **risk** → `risk.score-subject` | Risk-relevant domain events (sign-up, link creation, sends, publish, UPI-name mismatch, payee change, reports, bot-check failures, soft-limit exceedances), debounced 1 min per subject | `{subjectType, subjectId}` | 8 | 5 / exp | 30 s | `risk:{subjectType}:{subjectId}:{minuteBucket}` | Retry; scoring lags, nothing is blocked | Lag > 10 min; DLQ > 0 |
| **risk** → `risk.sweep` | Cron every 15 min | `{asOf}` | 1 | 3 | 5 min | `risksweep:{window}` | Retry next run | Missed twice; high-score case unassigned > 2 h |
| **risk** → `risk.publish-soft-limits` | `soft_limits.published` | `{ruleVersionId}` | 1 | 10 / exp | 30 s | `softlim:{ruleVersionId}` | The previous rule version stays active | Not applied within 2 min |
| **notifications** → `notifications.reminder-plan` | Cron every 15 min | `{asOf}` | 1 | 3 | 5 min | `remplan:{window}` | Retry next run | Missed twice |
| **notifications** → `notifications.thank-you-plan` | Delayed job: `event.ended` + the admin-set delay | `{eventId}` | 2 | 5 | 2 min | `typlan:{eventId}` | Retry; support task | DLQ > 0 |
| **notifications** → `notifications.thank-you-dispatch` | A planned `thank_you_dispatches` row | `{dispatchId}` | 8 | 6 / exp | 15 s | `dispatchId` | Dispatch FAILED, visible to the host; the on-page thank-you still shows | Failure rate > 2% |
| **links** → `links.lifetime-transition` | Cron every 5 min | `{windowStart, windowEnd}` | 1 | 5 | 5 min | `lifetime:{windowEnd}` | Retry. The resolver already returns `ENDED` live, so only a stale cache is at risk. | Purge failures > 0; missed twice |
| **links** → `links.lifetime-recompute` | `link_lifetime.changed` | `{settingVersionId}` | 1 | 5 | 15 min | `lifetimerecalc:{settingVersionId}` | Retry | Not done within 30 min |
| **payments** → `payments.health-check` | Repeatable every 30 s per provider and method | `{provider, method?}` | 4 | 1 (the next tick retries) | 10 s | `health:{provider}:{method}:{tick}` | n/a | Provider DEGRADED or DOWN (page on-call and finance) |
| **payments** → `payments.failover` | Health state crosses the admin threshold | `{method, fromProvider, healthSampleId}` | 1 (serialised per method) | 5 | 30 s | `failover:{method}:{healthSampleId}` | Routing unchanged; page on-call | Every failover pages; no healthy provider for a method (page) |
| **payments** → `payments.kill-switch-review` | Cron hourly | `{asOf}` | 1 | 3 | 60 s | `ksreview:{hour}` | n/a | Any kill switch unreviewed after 24 h (page) |
| **influencers** → `influencers.verify` | Verification submitted (first payout) | `{verificationId}` | 2 (provider rate limit) | 8 / exp, up to ~6 h | 60 s | `verify:{verificationId}` | Status stays PENDING; finance task; payout stays held | Provider error rate > 10%; MISMATCH rate spike; DLQ > 0 |
| **payouts** → `payouts.build-batch` | Cron on the admin-set schedule; payout requests | `{asOf}` | 1 | 5 | 30 min | `batch:{asOf}` | Retry next run | Missed; held count above threshold |
| **payouts** → `payouts.verify` | Payout created by a batch or a request | `{payoutId}` | 4 | 5 / exp | 60 s | `pverify:{payoutId}` | Payout HELD in the manual queue with the failed check named | Held payouts older than 3 days |
| **gifts** → `gifts.verify-payee` | UPI payee added or changed | `{payeeId}` | 2 | 8 / exp | 30 s | `payee:{payeeId}` | Payee stays PENDING_VERIFICATION and the shagun sheet stays hidden | Name mismatch (risk signal); DLQ > 0 |
| **gifts** → `gifts.activate-payee` | Delayed job at the end of the 24 h cooling period | `{payeeId, changeId}` | 2 | 5 | 30 s | `activate:{changeId}` | Retry; the old payee stays active | Not activated 1 h after due |
| **localization** → `localization.transliterate` | `guest.added`, `guest.imported`, `guest.updated` (batched per event) | `{eventId, guestIds[], script}` | 4 | 3 / exp | 60 s | `translit:{eventId}:{batchHash}` | Original names shown; the host can type them | AI error rate > 10% |
| **analytics** → `analytics.social-proof-snapshot` | Cron hourly | `{hour}` | 1 | 3 | 5 min | `sp:{hour}` | The previous snapshot serves until its TTL, then social proof is hidden | Stale > 6 h |
| **growth** → `growth.reward-grant` / `growth.reward-reverse` | `order.paid` / `order.refunded` with a frozen `referralContext` | `{orderId}` or `{refundId}` | 4 | 8 | 30 s | `reward:{orderId}` / `rewardrev:{refundId}` | Growth task | DLQ > 0 |

### What the T-029 jobs do

- **`trust-safety.scan-upload`** runs CSAM hash matching, then the `ai` image classifier. It writes `moderation_scans` and publishes `moderation.scan_completed`. Then `media.finalize` either moves an `ALLOW` item to `originals` and builds the derivatives, or rejects it with the message "this content violates the rules and cannot be shared". A CSAM `BLOCK` goes to the preservation and reporting path and is never stored in `originals` (ADR-010, L-19).
- **`risk.score-subject`** recomputes the score from the signal weights in `soft_limit_rules` and opens or updates a case above the admin threshold. It never stops an event: only an admin stop through `events.suspend` does that (L-18).
- **`risk.sweep`** evaluates the time-window signals (velocity windows, account age) and alerts on stale cases.
- **`risk.publish-soft-limits`** compiles the published rule version into the kernel rate limiter's Redis configuration. Only the bot-speed class blocks at once (L-17).
- **`notifications.reminder-plan`** finds due `reminder_schedules` and selects non-responders (`rsvp.nonResponders`). It then:
  - prepares a tap-queue share batch and tells the host it is ready;
  - enqueues `notifications.email` for guests with an email address that is not suppressed, within the admin caps.

  It never sends from the host's personal accounts.
- **`notifications.thank-you-plan`** creates `thank_you_dispatches` only for guests with an interaction marker (shagun, photo upload, like or comment, blessing). Guests without consent for the thank-you message type get the on-page thank-you only (L-4).
- **`notifications.thank-you-dispatch`** sends by email at launch. Platform WhatsApp is used only once that later option is switched on and the guest has consented.
- **`links.lifetime-transition`** finds events whose `linkEndsAt` (end of the event day plus the current `link_lifetime`) fell in the window. For each one it publishes `event.links_ended` and purges the CDN and server-side shell caches by cache tag. The guest URL then serves the growth promo page (L-1).
- **`links.lifetime-recompute`** runs when the admin changes the lifetime. It finds events whose state flips in either direction and purges their caches, because the value applies live to existing events.
- **`payments.health-check`** combines an authenticated read probe per provider with rolling success and latency from real checkouts, and writes `provider_health`.
- **`payments.failover`** switches routing for **new checkouts** of that method to the next healthy provider in `routing_rules`. In-flight orders, refunds and disputes stay on their original gateway. Failback is manual by default (admin setting).
- **`influencers.verify`** runs, through the `VerificationProvider` port: PAN check, bank/UPI name check, PAN-bank name match, duplicate PAN or bank, and self-referral (open `fraud.signal_raised`). The result is `AUTO_APPROVED` or `MISMATCH` (admin tab). Evidence is stored encrypted, and PAN is only ever shown masked (L-12).
- **`payouts.build-batch`** collects payable commissions per verified influencer above the minimum and creates payouts. An unverified influencer's first payout is held with `VERIFICATION_REQUIRED`.
- **`payouts.verify`** builds the proof bundle: captured and reconciled payment, refund window passed, no chargeback, attribution valid, fraud checks, PAN and bank/UPI verified, TDS computed. In AUTO mode a payout that passes every check is approved (within the optional AUTO caps); anything else is HELD for the manual queue (FR-PO-06/07).
- **`payouts.execute`** pays the **net** amount: gross commission − TDS − the transfer fee from the stored `payout_fee_rules` version. The fee appears on the statement and has its own ledger journal (L-13, ADR-008 Amendment 2).

## Removed in T-029

- **Royalty jobs:** none remain. Media downloads carry no host or uploader share, so nothing accrues or is paid as a royalty (OD-07).
- **`privacy.guest-removal`:** removed, because the guest opt-out ("remove me") list is not built (L-11). Erasure requests go through the rights workflow and `privacy.sla-check`.

## Scheduling

- Cron jobs use BullMQ repeatable jobs, with a **single active scheduler** guaranteed by a Redis lock.
- Times are in Asia/Kolkata for business-day jobs and in UTC for technical ones.
- Every cron job writes a heartbeat row (`job_heartbeats`). The "missed" alerts above read that table.
- Delayed jobs (the thank-you plan, payee activation at the end of cooling) can be rebuilt from the database: each has a due time held by its module (the event end, the payee's cooling end). A startup reconciliation re-enqueues any that are missing, so a VM rebuild on the near-free stage loses no scheduled work.
