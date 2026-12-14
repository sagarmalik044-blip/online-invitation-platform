import { errorEnvelopeSchema } from './common.ts';
import { z } from '../openapi.ts';

/**
 * Events contracts (ENDPOINT_CATALOGUE_R1 §5).
 *
 * P5-09 adds only the **protected example** route `GET /v1/events/{eventId}`. Its 200 body
 * carries the authorised event id; the events module replaces the handler and extends the
 * response additively with the full event and readiness checklist (the `events` table grant
 * arrives with that module — ADR-021 point 3).
 */
export const eventReadExampleResponseSchema = z
  .strictObject({
    eventId: z.string().min(1),
  })
  .openapi('EventReadExampleResponse');

export type EventReadExampleResponse = z.infer<typeof eventReadExampleResponseSchema>;

export { errorEnvelopeSchema };
