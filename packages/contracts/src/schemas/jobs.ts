import { z } from '../openapi.ts';

/**
 * Job payload contract (docs/backend/QUEUES_AND_JOBS.md, "Rules for every job").
 *
 * Every BullMQ job carries the same four fields — `jobVersion`, `tenantId`,
 * `causationId` and an idempotency key — plus a `data` object that holds **IDs only**.
 * Payloads never hold secrets, tokens, PAN or bank details, or full PII (QUEUES_AND_JOBS).
 *
 * The per-job `data` shape is declared by its job adapter (`apps/worker/src/jobs/<queue>/<job>.ts`)
 * and validated there; this envelope is what every producer and every consumer agrees on.
 */
export const jobEnvelopeSchema = z
  .strictObject({
    /** Payload version of this job contract; a breaking shape change bumps it. */
    jobVersion: z.number().int().min(1),
    /** The tenant the job acts for; `null` only for platform-wide jobs. */
    tenantId: z.uuid().nullable(),
    /** The requestId or eventId that caused this job (KERNEL.md §2). */
    causationId: z.string().min(1),
    /** Payload idempotency key (QUEUES_AND_JOBS, "Rules for every job"). */
    idempotencyKey: z.string().min(1),
    /** IDs and routing facts for the adapter. Never a data blob. */
    data: z.record(z.string(), z.unknown()),
  })
  .openapi('JobEnvelope');

export type JobEnvelope = z.infer<typeof jobEnvelopeSchema>;

/**
 * `data` of a job the outbox relay produced. `eventId` is the idempotency key of the
 * publish (QUEUES_AND_JOBS "Outbox relay": Event ID; consumers dedupe through
 * `processed_events`) and the id the consumer passes to `consumeEventOnce`.
 */
export const outboxJobDataSchema = z
  .strictObject({
    eventId: z.uuid(),
    /** `<aggregate>.<past-tense verb>`, e.g. `order.paid` (KERNEL.md §5). */
    eventType: z
      .string()
      .regex(/^[a-z0-9_]+(\.[a-z0-9_]+)+$/, 'eventType must be <aggregate>.<verb>'),
    eventVersion: z.number().int().min(1),
    aggregateType: z.string().min(1),
    aggregateId: z.string().min(1),
    /** The outbox row's `created_at`, ISO-8601 UTC. */
    occurredAt: z.iso.datetime(),
    /** The event payload is validated by the consuming module's contract, not here. */
    payload: z.unknown(),
  })
  .openapi('OutboxJobData');

export type OutboxJobData = z.infer<typeof outboxJobDataSchema>;

/** The envelope every outbox-produced job on a queue carries. */
export const outboxJobEnvelopeSchema = jobEnvelopeSchema
  .extend({ data: outboxJobDataSchema })
  .openapi('OutboxJobEnvelope');

export type OutboxJobEnvelope = z.infer<typeof outboxJobEnvelopeSchema>;
