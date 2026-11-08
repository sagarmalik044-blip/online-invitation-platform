# Queues and Jobs

Owner: Agent 05. The runtime (BullMQ bootstrap, schedulers, outbox relay) is owned by Agent 12. Status: Proposed.

## Rules for every job

- **Queues, workers and code location.** BullMQ runs on Redis. One worker process type hosts all queues, and the number of replicas scales on queue depth and age. Job adapters live in `apps/worker/src/jobs/<queue>/<job>.ts`. They parse the payload with its zod contract (`packages/contracts/jobs`) and call **one** module function.
- **Payload contract.** Every payload carries:
  - `jobVersion`
  - `tenantId`
  - `causationId` (the requestId or eventId that caused it)
  - an idempotency key

  Payloads hold **IDs, not data blobs**. They never hold secrets, tokens or full PII.
- **Idempotency.** Every job is idempotent on its key. Where re-execution would cause a side effect, the module records `processed_jobs(job, key)` in the same transaction as the side effect.
- **Retry defaults.** Exponential backoff with full jitter, `base 2s, cap 10m`, and `attempts` set per job. Non-retryable `AppError`s (`retryable: false`) fail immediately to the DLQ.
- **Dead-letter queues.** Each queue has a DLQ (`<queue>.dlq`). A DLQ item:
  - appears on the ops dashboard;
  - can be replayed by an admin action (`admin:jobs.replay`, audited);
  - raises an alert above a threshold.

  Nothing is dropped silently.
- **Timeouts and shutdown.** Every job has a timeout, past which it is marked failed and retried. Graceful shutdown drains in-flight jobs for up to 30 s.
- **Fair use.** Concurrency is set per queue and per instance. Jobs are grouped by tenant (BullMQ groups) so that one large host cannot starve the others.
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

C means concurrency per instance. Retry is shown as attempts / backoff.

| Queue → job | Trigger | Payload (IDs) | C | Retry | Timeout | Idempotency key | DLQ handling | Alert |
|---|---|---|---|---|---|---|---|---|
| **webhooks** → `webhooks.process` | Insert into `webhook_events` | `{webhookEventId}` | 8 | 10 / exp, up to ~6 h | 30 s | provider event ID | Finance queue. The event stays RECEIVED or QUARANTINED, and can be replayed after a fix. | DLQ > 0 (page). Quarantine count > 0 (finance). |
| **payments** → `payments.fetch-status` | Checkout-result call; stale PENDING_PAYMENT orders older than 15 min | `{orderId}` | 8 | 5 / exp | 15 s | `fetch:{orderId}:{attemptWindow}` | Drop after the order expires, then reconciliation picks it up | Failure rate > 5% |
| **payments** → `payments.expire-orders` | Cron every 5 min | `{}` | 1 | 3 | 60 s | Cron window | n/a | Job missed twice |
| **payments** → `payments.execute-refund` | Refund APPROVED | `{refundId}` | 4 | 8 / exp | 30 s | `refund:{refundId}` (provider idempotent refund) | Finance task | DLQ > 0 (page) |
| **reconciliation** → `reconciliation.daily` | Cron 03:30 IST | `{date}` | 1 | 5 / 30 min | 30 min | `recon:{date}` | Finance alert | Mismatches > 0 (finance). Job not completed by 06:00. |
| **ledger** → `ledger.daily-balances` | Cron 02:00 IST | `{date}` | 1 | 5 | 20 min | `bal:{date}` | Retry next run | Trial balance ≠ 0 (page) |
| **orders** → `orders.issue-invoice` | `order.paid` | `{orderId}` | 4 | 8 / exp | 60 s | `invoice:{orderId}` | Finance task | DLQ > 0 |
| **notifications** → `notifications.email` | Module enqueue | `{outboundMessageId}` | 16 | 6 / exp, up to 1 h | 15 s | `outboundMessageId` | Marked FAILED and visible to the host or support | Failure rate > 2%; bounce or complaint spike |
| **notifications** → `notifications.host-digest` | `rsvp.submitted` (debounced 10 min per event) | `{eventId, windowStart}` | 4 | 5 | 30 s | `digest:{eventId}:{window}` | Skip with a log entry | n/a |
| **notifications** → `notifications.whatsapp` (R2) | Send for an opted-in guest | `{outboundMessageId}` | 8, plus a provider rate limiter | 5 / exp | 15 s | `outboundMessageId` | FAILED status for that guest | Template rejection; quality rating drop |
| **notifications** → `notifications.sms` (R2) | Same as WhatsApp | `{outboundMessageId}` | 8 | 5 | 15 s | `outboundMessageId` | FAILED | DLT rejection |
| **notifications** → `notifications.delivery-event` | Email or WhatsApp delivery webhook | `{webhookEventId}` | 8 | 5 | 15 s | provider event ID | n/a | n/a |
| **imports** → `imports.parse` | Host starts an import | `{batchId}` | 4, grouped per tenant | 3 / exp | 5 min | `parse:{batchId}:{revision}` | Batch FAILED with a user-visible reason | Failure rate > 5%; p95 > 30 s for 1k rows |
| **ai** → `ai.extract-event-details` | Studio upload or paste | `{aiJobId}` | 8 (bulkhead), quota-checked | 3 / exp | 60 s | `aiJobId` | Job FAILED, so the UI offers "fill manually" | Provider error rate > 10%; spend over budget |
| **ai** → `ai.extract-guests` (R2) | Import of a PDF or image | `{batchId, sourceRef}` | 4 | 3 / exp | 3 min (10 pages) | `aiguests:{batchId}` | Batch "needs manual entry" | Same as above |
| **ai** → `ai.suggest-mapping` | XLSX/CSV import with unmapped columns | `{batchId}` | 8 | 2 | 20 s | `map:{batchId}` | Fall back to manual mapping | n/a |
| **links** → `links.generate-bulk` | Generate request for more than 500 guests | `{eventId, guestIds[] or "all", requestId}` | 2, grouped per tenant | 5 | 5 min | `links:{eventId}:{idemKey}` | Host notified; partial state is safe because of the unique active link per guest | DLQ > 0 |
| **links** → `links.record-open` | `link.opened` | `{linkId, at, uaClass}` | 32 | 5 | 5 s | `open:{linkId}:{minuteBucket}` | Drop after max attempts (analytics loss is tolerable) | Lag > 5 min |
| **tokens** → `tokens.reencrypt` (`tokens:reencrypt`) | Admin key rotation (new `kid` active), or a lazy re-encrypt backlog above threshold | `{kidFrom, kidTo, cursor?, batchSize: 1000}` | 1 (sequential batches; self-re-enqueues with the next cursor) | 10 / exp | 5 min per batch | `reencrypt:{kidFrom}:{kidTo}:{cursor}` | Rotation stays in progress. The old key is kept readable until the job reports zero rows on `kidFrom`, so links never break. | Stuck > 1 h; rows still on a retired `kid` past the rotation deadline (page) |
| **trust-safety** → `trust-safety.sla-check` | Cron every 5 min | `{asOf}` | 1 | 3 | 2 min | `tssla:{window}` | Retry next run | Any report within 25% of its SLA deadline (page for 2 h / 3 h bases); job missed twice (page) |
| **links** → `links.og-image` | First crawler hit, or invitation republish | `{linkId or invitationVersionId}` | 4 | 3 | 20 s | `og:{linkId}:{versionId}` | Use the generic OG image | Failure rate > 10% |
| **invitations** → `invitations.publish-fanout` | `invitation.version_published` | `{invitationVersionId}` | 4 | 5 | 2 min | `fanout:{versionId}` | Retry. Caches go cold, which is not a correctness problem. | DLQ > 0 |
| **templates** → `templates.validate-version` | Designer validate | `{versionId}` | 2 | 2 | 10 min | `validate:{versionId}:{packageHash}` | Version stays VALIDATING with a report | Stuck > 30 min |
| **templates** → `templates.qa-render` | Submit QA | `{versionId, matrixId}` | 2, using a headless browser pool | 2 | 20 min | `qa:{versionId}:{matrixId}` | QA FAILED | n/a |
| **media** → `media.ingest` (R2) | Object created in quarantine | `{objectKey, mediaItemId}` | 4 (CPU) | 4 / exp | 10 min | `ingest:{mediaItemId}` | Item stays QUARANTINED; uploader told "processing failed" | p95 > 30 s for images; CSAM match (page, incident) |
| **media** → `media.transcode-callback` (R2) | Video service webhook | `{webhookEventId}` | 8 | 5 | 15 s | provider event ID | n/a | Transcode failures > 5% |
| **media** → `media.export-zip` (R3) | Download purchase paid | `{purchaseId}` | 2 | 4 | 30 min | `zip:{purchaseId}` | Finance/support task with a refund path | DLQ > 0 |
| **commissions** → `commissions.accrue` (R3) | `order.paid` | `{orderId}` | 4 | 8 | 30 s | `accrue:{orderItemId}` | Finance task | DLQ > 0 |
| **commissions** → `commissions.mature` (R3) | Cron hourly | `{asOf}` | 1 | 5 | 10 min | `mature:{hour}` | Retry next run | Missed twice |
| **commissions** → `commissions.adjust` (R3) | `order.refunded` | `{refundId}` | 4 | 8 | 30 s | `adjust:{refundId}` | Finance task | DLQ > 0 |
| **payouts** → `payouts.execute` (R3) | Payout APPROVED | `{payoutId}` | 2 | 6 / exp | 30 s | `payout:{payoutId}` (= `X-Payout-Idempotency`) | Finance task. Never auto-retried after a provider "processing" response; waits for the webhook. | DLQ > 0 (page) |
| **analytics** → `analytics.ingest` | `/v1/collect` batches; outbox mapping | `{batchRef}` | 8 | 5 | 30 s | `batchRef` | Drop after max attempts, counted | Lag > 15 min; drop rate > 1% |
| **analytics** → `analytics.rollup-hourly` / `daily` | Cron | `{window}` | 1 | 5 | 15 / 60 min | `rollup:{grain}:{window}` | Retry next run | Missed twice |
| **retention** → `retention.guest-pii` | Cron daily | `{asOf}` | 1 | 5 | 60 min | `ret:guest:{date}` | Retry; report counts | Not run in 48 h |
| **retention** → `retention.import-files` | Cron hourly; import commit or discard | `{batchId?}` | 2 | 5 | 10 min | `ret:import:{batchId}` | Retry | Files older than 7 days found |
| **retention** → `retention.media-expiry` (R2) | Cron daily | `{asOf}` | 1 | 5 | 60 min | `ret:media:{date}` | Retry | Not run in 48 h |
| **retention** → `retention.analytics-purge` | Cron monthly | `{month}` | 1 | 3 | 2 h | `ret:anl:{month}` | Retry | n/a |
| **retention** → `retention.account-deletion` | Grace period elapsed | `{deletionRequestId}` | 2 | 8 | 30 min | `del:{deletionRequestId}` | Support task | Pending past SLA |
| **privacy** → `privacy.guest-removal` | `privacy.guest_removal_requested` | `{linkId}` | 4 | 8 | 60 s | `rm:{linkId}` | Support task | DLQ > 0 |
| **privacy** → `privacy.sla-check` | Cron daily | `{asOf}` | 1 | 3 | 5 min | `sla:{date}` | n/a | Request within 10 days of its 90-day SLA |
| **users** → `users.export` | Export request | `{exportJobId}` | 2 | 4 | 20 min | `exportJobId` | User notified of failure | DLQ > 0 |
| **seo** → `seo.build-sitemaps` | Cron 6-hourly; `template.version_published` (debounced) | `{}` | 1 | 3 | 10 min | `sitemap:{window}` | Serve the previous sitemap | Stale > 24 h |
| **seo** → `seo.broken-links` / `seo.search-console-sync` (R2) | Cron daily | `{date}` | 1 | 3 | 30 min | `seo:{job}:{date}` | Stale snapshot, labelled | n/a |
| **events** → `events.end-scheduler` | Cron every 15 min | `{asOf}` | 1 | 3 | 5 min | `end:{window}` | Retry | n/a |

## Scheduling

- Cron jobs use BullMQ repeatable jobs, with a **single active scheduler** guaranteed by a Redis lock.
- Times are in Asia/Kolkata for business-day jobs and in UTC for technical ones.
- Every cron job writes a heartbeat row (`job_heartbeats`). The "missed" alerts above read that table.
