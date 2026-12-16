import type { SecretBox } from '@inv/core';
import { registerJob, type JobHandlerRegistry } from '../runtime/job-registry.ts';
import { eventsEndScheduler } from './events/end-scheduler.ts';
import { invitationsPublishFanout } from './invitations/publish-fanout.ts';
import { createLinksGenerateBulk } from './links/generate-bulk.ts';
import { linksLifetimeRecompute } from './links/lifetime-recompute.ts';
import { linksLifetimeTransition } from './links/lifetime-transition.ts';
import { linksRecordOpen } from './links/record-open.ts';
import { createTokensReencrypt } from './tokens/reencrypt.ts';

/**
 * Product job adapters register here (`apps/worker/src/main.ts` calls this once at boot).
 * Each adapter lives at `apps/worker/src/jobs/<queue>/<job>.ts` (QUEUES_AND_JOBS, "Queues,
 * workers and code location") and names only jobs that already exist in the catalogue
 * (`apps/worker/config/worker.json`); `queue-catalogue.test.ts` keeps the two in parity.
 *
 * Registered today:
 *   events.end-scheduler        (P6-02) — cron every 15 min: PUBLISHED → ENDED + `event.ended` outbox.
 *   invitations.publish-fanout  (P6-04) — `invitation.version_published`: snapshot check +
 *                               shell-warm hook (P6-08 supplies the real warmer).
 *   links.generate-bulk         (P6-06) — >500 guests link generation (`links` queue).
 *   links.record-open           (P6-06) — `link.opened` → link_events + guest_link_stats.
 *   links.lifetime-transition   (P6-06) — cron every 5 min: `event.links_ended` for events
 *                               whose live boundary fell in the window.
 *   links.lifetime-recompute    (P6-06) — `link_lifetime.changed`: count flipping events
 *                               (cache purge hook; no CDN yet).
 *   tokens.reencrypt            (P6-06) — key-rotation batch: re-encrypt guest-link
 *                               ciphertexts from kidFrom to kidTo (tokens unchanged).
 *
 * A job with no handler stays unregistered — the scheduler manager logs it as
 * `waiting_for_handler` and never runs a fake tick.
 */

export interface ProductJobOptions {
  /**
   * The token key ring (P6-06, ADR-002 §1). `links.generate-bulk` and `tokens.reencrypt`
   * need it; when it is null those handlers fail with DEPENDENCY_UNAVAILABLE instead of
   * writing or rewriting a ciphertext the process could not decrypt.
   */
  readonly secretBox?: SecretBox | null;
}

export function registerProductHandlers(
  registry: JobHandlerRegistry,
  options: ProductJobOptions = {},
): void {
  const secretBox = options.secretBox ?? null;
  registerJob(registry, {
    queue: 'events',
    job: 'events.end-scheduler',
    handler: eventsEndScheduler,
  });
  registerJob(registry, {
    queue: 'invitations',
    job: 'invitations.publish-fanout',
    handler: invitationsPublishFanout,
  });
  registerJob(registry, {
    queue: 'links',
    job: 'links.generate-bulk',
    handler: createLinksGenerateBulk({ secretBox }),
  });
  registerJob(registry, {
    queue: 'links',
    job: 'links.record-open',
    handler: linksRecordOpen,
  });
  registerJob(registry, {
    queue: 'links',
    job: 'links.lifetime-transition',
    handler: linksLifetimeTransition,
  });
  registerJob(registry, {
    queue: 'links',
    job: 'links.lifetime-recompute',
    handler: linksLifetimeRecompute,
  });
  registerJob(registry, {
    queue: 'tokens',
    job: 'tokens.reencrypt',
    handler: createTokensReencrypt({ secretBox }),
  });
}

export { eventsEndScheduler };
export { invitationsPublishFanout } from './invitations/publish-fanout.ts';
