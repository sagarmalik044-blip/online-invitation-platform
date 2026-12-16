/**
 * `@inv/worker` — the worker runtime (P5-07 skeleton).
 *
 * Exported for the integration proof and for product job adapters; the process entry point
 * is `src/main.ts`. Import through this index only (the boundary rules apply to apps too).
 */
export {
  DEFAULT_CONFIG_URL,
  loadWorkerConfig,
  workerConfigSchema,
} from './config/worker-config.ts';
export type {
  EventRoute,
  JobConfig,
  QueueConfig,
  ScheduleDeclaration,
  WorkerConfig,
} from './config/worker-config.ts';

export {
  createFullJitterBackoff,
  fullJitterCeiling,
  fullJitterDelay,
  FULL_JITTER_BACKOFF,
} from './runtime/backoff.ts';
export { createWorkerConnections } from './runtime/connections.ts';
export type { WorkerConnections, WorkerConnectionsOptions } from './runtime/connections.ts';
export {
  buildDlqPayload,
  dlqDecision,
  dlqQueueName,
  isDlqQueueName,
  NonRetryableJobError,
} from './runtime/dlq.ts';
export type { DlqDecision, DlqPayload, DlqReason } from './runtime/dlq.ts';
export { effectiveIdempotencyKey, runJobIdempotent } from './runtime/idempotent-job.ts';
export type { JobIdempotencyDeps, RunJobResult } from './runtime/idempotent-job.ts';
export { JobHandlerRegistry, registerJob } from './runtime/job-registry.ts';
export type {
  JobContext,
  JobHandler,
  JobRuntimeDeps,
  RegisterJobOptions,
} from './runtime/job-registry.ts';
export {
  eventsEndScheduler,
  invitationsPublishFanout,
  registerProductHandlers,
} from './jobs/index.ts';
export type { ProductJobOptions } from './jobs/index.ts';
export { createLinksGenerateBulk } from './jobs/links/generate-bulk.ts';
export { linksRecordOpen } from './jobs/links/record-open.ts';
export { linksLifetimeTransition } from './jobs/links/lifetime-transition.ts';
export { linksLifetimeRecompute } from './jobs/links/lifetime-recompute.ts';
export { createTokensReencrypt } from './jobs/tokens/reencrypt.ts';
export { createJsonLogger, createNullLogger } from './runtime/logger.ts';
export type { Logger, LogFields, LogLevel } from './runtime/logger.ts';
export { MetricsRegistry, WORKER_METRICS, sanitizeMetricName } from './runtime/metrics.ts';
export type { MetricsSnapshotSample } from './runtime/metrics.ts';
export { startMetricsServer } from './runtime/metrics-server.ts';
export type { MetricsServer } from './runtime/metrics-server.ts';
export {
  createOutboxPublisher,
  listenForOutboxNotifications,
  OutboxRelay,
} from './runtime/outbox-relay.ts';
export type {
  OutboxListener,
  OutboxPublisherOptions,
  OutboxRelayOptions,
} from './runtime/outbox-relay.ts';
export {
  getJobConfig,
  getQueueConfig,
  idempotencyTtlMs,
  isAnalyticsQueue,
  isMoneyQueue,
  jobOptionsFor,
  queueNames,
  queuesWithHandlers,
} from './runtime/queue-catalogue.ts';
export { loadRuntimeEnvironment, startWorkerRuntime } from './runtime/runtime.ts';
export type { WorkerRuntime, WorkerRuntimeOptions } from './runtime/runtime.ts';
export { SchedulerManager } from './runtime/schedulers.ts';
export type { SchedulerManagerOptions, SchedulerStatus } from './runtime/schedulers.ts';
export { JobTimeoutError, WorkerHost } from './runtime/worker-host.ts';
export type { DrainResult, WorkerHostOptions } from './runtime/worker-host.ts';
