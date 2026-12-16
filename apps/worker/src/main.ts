import { SystemClock } from '@inv/core';
import { registerProductHandlers } from './jobs/index.ts';
import { createJsonLogger } from './runtime/logger.ts';
import { JobHandlerRegistry } from './runtime/job-registry.ts';
import { loadRuntimeEnvironment, startWorkerRuntime } from './runtime/runtime.ts';

/**
 * Worker entry point (QUEUES_AND_JOBS: one worker process type hosts all queues).
 *
 * Configuration is parsed once and fails closed (ENVIRONMENTS §4). Product job adapters —
 * `apps/worker/src/jobs/<queue>/<job>.ts` — register in `registerProductHandlers()` as
 * their module cards land; the skeleton starts with an empty registry, says so in the boot
 * log, and still runs the outbox relay and the schedulers so the infrastructure is
 * observable before the first product job exists.
 */
async function main(): Promise<void> {
  const clock = new SystemClock();
  const logger = createJsonLogger(clock);

  let environment: ReturnType<typeof loadRuntimeEnvironment>;
  try {
    environment = loadRuntimeEnvironment(process.env);
  } catch (error) {
    logger.error('worker.config_invalid', {
      cause: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }

  const handlers = new JobHandlerRegistry();
  // Product adapters live under `src/jobs/<queue>/<job>.ts` and register here as their
  // module cards land (P6-02 events.end-scheduler; P6-04 publish-fanout; P6-06 the five
  // links/token handlers). The token key ring (when configured) is what links.generate-bulk
  // and tokens.reencrypt encrypt/decrypt with.
  registerProductHandlers(handlers, { secretBox: environment.tokenSecretBox });

  const runtime = await startWorkerRuntime({
    config: environment.config,
    databaseUrl: environment.databaseUrl,
    valkeyUrl: environment.valkeyUrl,
    ...(environment.analyticsDatabaseUrl !== undefined
      ? { analyticsDatabaseUrl: environment.analyticsDatabaseUrl }
      : {}),
    metricsPort: environment.metricsPort,
    handlers,
    logger,
    clock,
    onDependencyError: (source, error) => {
      // A dependency can fail while the process keeps running; readiness/lag alerts are
      // the signal, and the queue retries when it recovers (P5-06's idle-pool lesson).
      logger.error('dependency.error', { dependency: source, cause: error.message });
    },
  });

  let shuttingDown = false;
  const stop = (reason: string, exitCode: number): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    void runtime
      .shutdown(reason)
      .then(({ durationMs }) => {
        logger.info('worker.exit', { reason, duration_ms: durationMs, exit_code: exitCode });
        process.exit(exitCode);
      })
      .catch((error: unknown) => {
        logger.error('worker.shutdown_failed', {
          cause: error instanceof Error ? error.message : String(error),
        });
        process.exit(1);
      });
  };

  process.on('SIGTERM', () => stop('SIGTERM', 0));
  process.on('SIGINT', () => stop('SIGINT', 0));
  process.on('uncaughtException', (error) => {
    logger.error('worker.uncaught_exception', {
      cause: error.message,
      stack: error.stack ?? '',
    });
    stop('uncaughtException', 1);
  });
  process.on('unhandledRejection', (reason) => {
    logger.error('worker.unhandled_rejection', {
      cause: reason instanceof Error ? reason.message : String(reason),
    });
    stop('unhandledRejection', 1);
  });
}

await main();
