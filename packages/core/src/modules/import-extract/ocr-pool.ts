/**
 * Pre-warmed OCR pool (OD-37: instant host results, no queue UI, no shared request state).
 *
 * - `size` persistent worker processes are forked at start and kept warm (each worker
 *   boots once and runs a tiny warm-up OCR pass so the tesseract binary and tessdata
 *   language packs sit in the OS page cache before the first host request).
 * - Bounded concurrency = `size`; a bounded wait queue (`maxQueue`) absorbs short bursts.
 *   A request that cannot be served within `acquireTimeoutMs`, or that arrives when the
 *   queue is full, fails fast with a clean retryable `RATE_LIMITED` (429) error — never a
 *   hang, never a queue position.
 * - Per-job timeout: the slot's worker is killed and replaced; the job fails retryable
 *   (`DEPENDENCY_UNAVAILABLE`, 504).
 * - Auto-scale hook: saturation/queue-depth metrics + `evaluateScaleRule()` (see README)
 *   and an `onScaleSignal` callback that says when to add a slot or a node.
 * - Isolation: every job carries its own id and image path; nothing about one request is
 *   held on a worker or in the pool after its promise settles.
 */
import { fork, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { MetricsSink } from '../../kernel/metrics.ts';
import { AppError } from '../../kernel/result.ts';
import type { ExtractionConfig } from './config.ts';
import { subprocessEnv } from './env.ts';
import { engineUnavailable, poolBusy, validationFailed } from './errors.ts';

export interface OcrWordBox {
  readonly text: string;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly conf: number;
}

export interface OcrExecutionResult {
  readonly items: readonly OcrWordBox[];
  readonly wallMs: number;
}

export interface OcrRunner {
  recognize(imagePath: string): Promise<OcrExecutionResult>;
  dispose(): Promise<void>;
}

export interface OcrWorkerHandle {
  recognize(imagePath: string): Promise<OcrExecutionResult>;
  dispose(): Promise<void>;
  isAlive(): boolean;
}

export type OcrWorkerFactory = () => Promise<OcrWorkerHandle>;

export interface AutoscalePolicy {
  readonly saturationHighWatermark: number;
  readonly pressureSamplesToSignal: number;
  readonly signalCooldownMs: number;
  readonly maxSlots: number;
  readonly nodeQueueDepthThreshold: number;
}

export interface PoolSnapshot {
  readonly size: number;
  readonly inFlight: number;
  readonly available: number;
  readonly deadSlots: number;
  readonly queueDepth: number;
  readonly saturation: number;
  readonly completed: number;
  readonly failed: number;
  readonly rejected: number;
  readonly pressureEvents: number;
  readonly replacementFailures: number;
  readonly waitMsP50: number;
  readonly waitMsP95: number;
  readonly jobMsP50: number;
  readonly jobMsP95: number;
}

export type ScaleAction = 'none' | 'add_slot' | 'add_node' | 'hold_at_max';

export interface ScaleEvaluation {
  readonly action: ScaleAction;
  readonly reason: string;
}

export interface ScaleSignal {
  readonly action: 'add_slot' | 'add_node';
  readonly reason: string;
  readonly snapshot: PoolSnapshot;
}

export const POOL_METRICS = Object.freeze({
  size: 'import_extract_pool_size',
  inFlight: 'import_extract_pool_in_flight',
  available: 'import_extract_pool_available',
  deadSlots: 'import_extract_pool_dead_slots',
  queueDepth: 'import_extract_pool_queue_depth',
  saturation: 'import_extract_pool_saturation',
  waitMs: 'import_extract_pool_wait_ms',
  jobMs: 'import_extract_ocr_job_ms',
  completed: 'import_extract_pool_completed',
  failed: 'import_extract_pool_failed',
  rejected: 'import_extract_pool_rejected',
  replacementFailures: 'import_extract_pool_slot_replacement_failures',
  scaleSignal: 'import_extract_pool_scale_signal',
});

function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index] ?? 0;
}

/**
 * The documented auto-scale rule (printed by the benchmark, exported for an operator):
 *
 * 1. Pressure = saturation (`inFlight / size`) >= `saturationHighWatermark` OR any job is
 *    waiting (`queueDepth > 0`).
 * 2. After `pressureSamplesToSignal` pressure observations (cooldown `signalCooldownMs`):
 *    - if `size < maxSlots` -> `add_slot` (one more warm worker slot on this node);
 *    - else if `queueDepth >= nodeQueueDepthThreshold` -> `add_node` (another API/OCR node);
 *    - else -> `hold_at_max` (already at max slots; wait for the queue to deepen).
 */
export function evaluateScaleRule(
  snapshot: PoolSnapshot,
  policy: AutoscalePolicy,
  nowMs: number,
  lastSignalAtMs: number,
): ScaleEvaluation {
  const pressured =
    snapshot.saturation >= policy.saturationHighWatermark || snapshot.queueDepth > 0;
  if (!pressured) {
    return { action: 'none', reason: 'no pressure: saturation below watermark and queue empty' };
  }
  if (snapshot.pressureEvents < policy.pressureSamplesToSignal) {
    return {
      action: 'none',
      reason: `pressure samples ${snapshot.pressureEvents}/${policy.pressureSamplesToSignal} below trigger`,
    };
  }
  if (nowMs - lastSignalAtMs < policy.signalCooldownMs) {
    return { action: 'none', reason: 'scale-signal cooldown active' };
  }
  if (snapshot.size < policy.maxSlots) {
    return {
      action: 'add_slot',
      reason: `saturation ${snapshot.saturation.toFixed(2)} with ${snapshot.queueDepth} queued and size ${snapshot.size} < maxSlots ${policy.maxSlots} -> add one warm slot`,
    };
  }
  if (snapshot.queueDepth >= policy.nodeQueueDepthThreshold) {
    return {
      action: 'add_node',
      reason: `at maxSlots ${policy.maxSlots} with queueDepth ${snapshot.queueDepth} >= ${policy.nodeQueueDepthThreshold} -> add a node`,
    };
  }
  return {
    action: 'hold_at_max',
    reason: `at maxSlots ${policy.maxSlots}; queueDepth ${snapshot.queueDepth} below node threshold ${policy.nodeQueueDepthThreshold}`,
  };
}

/** Human-readable copy of the rule above (printed by the benchmark, documented in README). */
export function describeScaleRule(policy: AutoscalePolicy): string {
  return [
    'auto-scale rule (config.pool.autoscale):',
    `  1. pressure = saturation >= ${policy.saturationHighWatermark} OR queueDepth > 0`,
    `  2. after ${policy.pressureSamplesToSignal} pressure samples (cooldown ${policy.signalCooldownMs} ms):`,
    `     - size < maxSlots (${policy.maxSlots}) -> add_slot (one warm worker slot)`,
    `     - else queueDepth >= nodeQueueDepthThreshold (${policy.nodeQueueDepthThreshold}) -> add_node (another node)`,
    '     - else hold_at_max',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Tesseract worker-child handle + factory
// ---------------------------------------------------------------------------

interface WorkerErrorPayload {
  readonly kind: 'invalid_input' | 'engine_error';
  readonly timedOut: boolean;
  readonly exitCode: number | null;
  readonly message: string;
}

type WorkerMessage =
  | {
      readonly type: 'ready';
      readonly ok: boolean;
      readonly warmupMs?: number | null;
      readonly error?: string;
    }
  | {
      readonly type: 'result';
      readonly id: number;
      readonly ok: boolean;
      readonly items?: readonly OcrWordBox[];
      readonly wallMs?: number;
      readonly error?: WorkerErrorPayload;
    };

interface PendingJob {
  readonly id: number;
  readonly resolve: (result: OcrExecutionResult) => void;
  readonly reject: (error: AppError) => void;
}

function workerFailure(error: WorkerErrorPayload): AppError {
  if (error.kind === 'invalid_input') {
    return validationFailed('The file could not be read as an image.', { reason: 'invalid_image' });
  }
  if (error.timedOut) {
    return engineUnavailable('The OCR engine timed out.', {
      timedOut: true,
      details: { reason: 'ocr_job_timeout' },
    });
  }
  return engineUnavailable('The OCR engine failed to process the image.', {
    details: { reason: 'ocr_engine_error', exitCode: error.exitCode },
  });
}

export interface TesseractWorkerOptions {
  readonly ocr: ExtractionConfig['ocr'];
  readonly warmup: ExtractionConfig['pool']['warmup'];
  readonly ocrJobMs: number;
  readonly workerStartMs: number;
  /**
   * Allow-listed environment variables for the OCR worker process and the tesseract child
   * it spawns (AUD3-07 #1). Nothing else from the API process environment is inherited.
   */
  readonly envAllowList: readonly string[];
  /** Bound for the stderr text returned in a worker error payload. */
  readonly errorMessageMaxChars: number;
}

/**
 * Fork options for the OCR worker process: its own environment is the narrow allow-list
 * (AUD3-07 #1). Node's default for `fork()` is the full parent `process.env`; passing
 * this instead keeps DATABASE_URL/AUTH_SECRET/VALKEY_URL out of the worker process, and
 * the worker in turn forwards only the same allow-list (+ OMP_THREAD_LIMIT) to Tesseract.
 */
export function workerForkOptions(envAllowList: readonly string[]): {
  readonly stdio: ['ignore', 'ignore', 'ignore', 'ipc'];
  readonly windowsHide: boolean;
  readonly env: NodeJS.ProcessEnv;
} {
  return {
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    windowsHide: true,
    env: subprocessEnv(envAllowList),
  };
}

export function createTesseractWorkerFactory(options: TesseractWorkerOptions): OcrWorkerFactory {
  const workerUrl = new URL('./ocr-worker.mjs', import.meta.url);
  const workerPath = fileURLToPath(workerUrl);
  return () =>
    new Promise<OcrWorkerHandle>((resolve, reject) => {
      let proc: ChildProcess;
      try {
        proc = fork(workerPath, [], workerForkOptions(options.envAllowList));
      } catch (error) {
        reject(
          engineUnavailable('The OCR worker could not be started.', {
            details: { reason: 'worker_spawn_failed' },
            cause: error,
          }),
        );
        return;
      }

      let ready = false;
      let disposed = false;
      let nextJobId = 1;
      let pending: PendingJob | null = null;

      const failPending = (error: AppError): void => {
        const current = pending;
        pending = null;
        if (current !== null) current.reject(error);
      };

      const startTimer = setTimeout(() => {
        if (ready) return;
        disposed = true;
        proc.kill();
        reject(
          engineUnavailable('The OCR worker did not start in time.', {
            timedOut: true,
            details: { reason: 'worker_start_timeout' },
          }),
        );
      }, options.workerStartMs);

      const handle: OcrWorkerHandle = {
        recognize(imagePath: string): Promise<OcrExecutionResult> {
          if (disposed || !ready || proc.exitCode !== null || pending !== null) {
            return Promise.reject(
              engineUnavailable('The OCR worker is not available.', {
                details: { reason: 'worker_not_ready' },
              }),
            );
          }
          const id = nextJobId;
          nextJobId += 1;
          return new Promise<OcrExecutionResult>((res, rej) => {
            pending = { id, resolve: res, reject: rej };
            proc.send({ type: 'job', id, imagePath, timeoutMs: options.ocrJobMs });
          });
        },
        dispose(): Promise<void> {
          if (disposed) return Promise.resolve();
          disposed = true;
          failPending(
            engineUnavailable('The OCR worker was shut down.', {
              details: { reason: 'worker_disposed' },
            }),
          );
          if (proc.exitCode === null) proc.kill();
          return Promise.resolve();
        },
        isAlive(): boolean {
          return !disposed && proc.exitCode === null && proc.signalCode === null;
        },
      };

      const onMessage = (message: unknown): void => {
        const msg = message as WorkerMessage;
        if (msg === null || typeof msg !== 'object') return;
        if (msg.type === 'ready') {
          if (ready) return;
          ready = true;
          clearTimeout(startTimer);
          if (!msg.ok) {
            disposed = true;
            if (proc.exitCode === null) proc.kill();
            reject(
              engineUnavailable('The OCR engine is unavailable.', {
                details: {
                  reason: 'worker_init_failed',
                  ...(msg.error === undefined ? {} : { warmupError: msg.error }),
                },
              }),
            );
            return;
          }
          resolve(handle);
          return;
        }
        if (msg.type === 'result') {
          const current = pending;
          if (current === null || current.id !== msg.id) return;
          pending = null;
          if (msg.ok) {
            current.resolve({ items: msg.items ?? [], wallMs: msg.wallMs ?? 0 });
          } else {
            current.reject(
              workerFailure(
                msg.error ?? { kind: 'engine_error', timedOut: false, exitCode: null, message: '' },
              ),
            );
          }
        }
      };

      const onExit = (): void => {
        clearTimeout(startTimer);
        if (!ready) {
          reject(
            engineUnavailable('The OCR worker exited during start-up.', {
              details: { reason: 'worker_start_failed' },
            }),
          );
          return;
        }
        failPending(
          engineUnavailable('The OCR worker exited unexpectedly.', {
            details: { reason: 'worker_exited' },
          }),
        );
      };

      proc.on('message', onMessage);
      proc.on('exit', onExit);
      proc.on('error', (error) => {
        clearTimeout(startTimer);
        if (!ready) {
          reject(
            engineUnavailable('The OCR worker could not be started.', {
              details: { reason: 'worker_spawn_failed' },
              cause: error,
            }),
          );
          return;
        }
        failPending(
          engineUnavailable('The OCR worker failed.', {
            details: { reason: 'worker_error' },
            cause: error,
          }),
        );
      });

      const initConfig = {
        bin: options.ocr.bin,
        tessdataDir: options.ocr.tessdataDir,
        languages: options.ocr.languages,
        psm: options.ocr.psm,
        ompThreadLimit: options.ocr.ompThreadLimit,
        extraArgs: options.ocr.extraArgs,
        maxStdoutBytes: options.ocr.maxStdoutBytes,
        errorMessageMaxChars: options.errorMessageMaxChars,
        inputErrorPattern: options.ocr.inputErrorPattern,
        envAllowList: options.envAllowList,
      };
      proc.send({
        type: 'init',
        config: initConfig,
        warmup: options.warmup,
        timeoutMs: options.ocrJobMs,
      });
    });
}

// ---------------------------------------------------------------------------
// Pool
// ---------------------------------------------------------------------------

export interface OcrPoolOptions {
  readonly size: number;
  readonly maxQueue: number;
  readonly acquireTimeoutMs: number;
  readonly jobTimeoutMs: number;
  readonly recentSampleCap: number;
  readonly replacementRetry: {
    readonly initialRetryMs: number;
    readonly maxRetryMs: number;
  };
  readonly autoscale: AutoscalePolicy;
  readonly factory: OcrWorkerFactory;
  readonly metrics?: MetricsSink;
  readonly onScaleSignal?: (signal: ScaleSignal) => void;
}

interface PoolJob {
  readonly id: number;
  readonly imagePath: string;
  readonly enqueuedAt: number;
  readonly resolve: (result: OcrExecutionResult) => void;
  readonly reject: (error: AppError) => void;
  acquireTimer: ReturnType<typeof setTimeout> | null;
  jobTimer: ReturnType<typeof setTimeout> | null;
}

interface PoolSlot {
  handle: OcrWorkerHandle | null;
  busy: boolean;
  job: PoolJob | null;
  replacing: boolean;
  /** A request arrived while a replacement attempt was in flight -> retry at once on failure. */
  replacementRequested: boolean;
  replacementFailures: number;
  retryTimer: ReturnType<typeof setTimeout> | null;
}

export class OcrPool implements OcrRunner {
  private readonly slots: PoolSlot[] = [];
  private readonly queue: PoolJob[] = [];
  private readonly maxQueue: number;
  private readonly acquireTimeoutMs: number;
  private readonly jobTimeoutMs: number;
  private readonly recentSampleCap: number;
  private readonly replacementRetry: {
    readonly initialRetryMs: number;
    readonly maxRetryMs: number;
  };
  private readonly autoscale: AutoscalePolicy;
  private readonly factory: OcrWorkerFactory;
  private readonly metrics: MetricsSink | undefined;
  private readonly onScaleSignal: ((signal: ScaleSignal) => void) | undefined;
  private readonly waitSamples: number[] = [];
  private readonly jobSamples: number[] = [];
  private readonly configuredSize: number;
  private started = false;
  private disposed = false;
  private nextJobId = 1;
  private completedCount = 0;
  private failedCount = 0;
  private rejectedCount = 0;
  private pressureEvents = 0;
  private replacementFailureCount = 0;
  private lastSignalAt = Number.NEGATIVE_INFINITY;

  constructor(options: OcrPoolOptions) {
    this.maxQueue = options.maxQueue;
    this.acquireTimeoutMs = options.acquireTimeoutMs;
    this.jobTimeoutMs = options.jobTimeoutMs;
    this.recentSampleCap = options.recentSampleCap;
    this.replacementRetry = options.replacementRetry;
    this.autoscale = options.autoscale;
    this.factory = options.factory;
    this.metrics = options.metrics;
    this.onScaleSignal = options.onScaleSignal;
    this.configuredSize = Math.max(1, options.size);
  }

  async start(): Promise<void> {
    if (this.started) return;
    if (this.disposed) {
      throw engineUnavailable('The OCR pool has been shut down.');
    }
    const size = this.configuredSize;
    const results = await Promise.allSettled(Array.from({ length: size }, () => this.factory()));
    const handles: OcrWorkerHandle[] = [];
    let failure: unknown = null;
    for (const result of results) {
      if (result.status === 'fulfilled') handles.push(result.value);
      else if (failure === null) failure = result.reason;
    }
    if (failure !== null || handles.length !== size) {
      await Promise.allSettled(handles.map((handle) => handle.dispose()));
      if (failure instanceof AppError) throw failure;
      throw engineUnavailable('The OCR engine is unavailable.', {
        details: { reason: 'pool_start_failed' },
        cause: failure,
      });
    }
    for (const handle of handles) {
      this.slots.push({
        handle,
        busy: false,
        job: null,
        replacing: false,
        replacementRequested: false,
        replacementFailures: 0,
        retryTimer: null,
      });
    }
    this.started = true;
    this.emitGauges();
  }

  async recognize(imagePath: string): Promise<OcrExecutionResult> {
    if (this.disposed) {
      throw engineUnavailable('The extraction engine has been shut down.', {
        details: { reason: 'pool_disposed' },
      });
    }
    if (!this.started) {
      throw engineUnavailable('The OCR pool is not started.', {
        details: { reason: 'pool_not_started' },
      });
    }

    this.recordPressureIfAny();
    this.retryDeadSlots();

    const hasFreeSlot = this.slots.some(
      (slot) => !slot.busy && slot.handle !== null && slot.handle.isAlive(),
    );
    if (!hasFreeSlot && this.queue.length >= this.maxQueue) {
      this.rejectedCount += 1;
      this.metrics?.counter(POOL_METRICS.rejected, 1, { reason: 'queue_full' });
      throw poolBusy(this.retryAfterSeconds(), { reason: 'queue_full' });
    }

    return new Promise<OcrExecutionResult>((resolve, reject) => {
      const job: PoolJob = {
        id: this.nextJobId,
        imagePath,
        enqueuedAt: performance.now(),
        resolve,
        reject,
        acquireTimer: null,
        jobTimer: null,
      };
      this.nextJobId += 1;
      if (this.acquireTimeoutMs >= 0) {
        job.acquireTimer = setTimeout(() => {
          const index = this.queue.indexOf(job);
          if (index === -1) return;
          this.queue.splice(index, 1);
          this.rejectedCount += 1;
          this.metrics?.counter(POOL_METRICS.rejected, 1, { reason: 'acquire_timeout' });
          reject(poolBusy(this.retryAfterSeconds(), { reason: 'acquire_timeout' }));
        }, this.acquireTimeoutMs);
      }
      this.queue.push(job);
      this.dispatch();
    });
  }

  private retryAfterSeconds(): number {
    return Math.max(1, Math.ceil(Math.max(this.acquireTimeoutMs, 1) / 1000));
  }

  private dispatch(): void {
    for (const slot of this.slots) {
      if (slot.busy || slot.handle === null) continue;
      if (!slot.handle.isAlive()) {
        void this.replaceSlot(slot);
        continue;
      }
      const job = this.queue.shift();
      if (job === undefined) break;
      if (job.acquireTimer !== null) {
        clearTimeout(job.acquireTimer);
        job.acquireTimer = null;
      }
      const waitMs = performance.now() - job.enqueuedAt;
      this.pushSample(this.waitSamples, waitMs);
      this.metrics?.gauge(POOL_METRICS.waitMs, waitMs);
      slot.busy = true;
      slot.job = job;
      job.jobTimer = setTimeout(() => {
        this.handleJobTimeout(slot, job);
      }, this.jobTimeoutMs);
      slot.handle.recognize(job.imagePath).then(
        (result) => this.completeJob(slot, job, result),
        (error: unknown) => this.failJob(slot, job, error),
      );
    }
    this.emitGauges();
  }

  private completeJob(slot: PoolSlot, job: PoolJob, result: OcrExecutionResult): void {
    if (slot.job !== job) return;
    if (job.jobTimer !== null) {
      clearTimeout(job.jobTimer);
      job.jobTimer = null;
    }
    slot.busy = false;
    slot.job = null;
    this.completedCount += 1;
    this.pushSample(this.jobSamples, result.wallMs);
    this.metrics?.counter(POOL_METRICS.completed, 1);
    this.metrics?.gauge(POOL_METRICS.jobMs, result.wallMs);
    job.resolve(result);
    this.dispatch();
  }

  private failJob(slot: PoolSlot, job: PoolJob, error: unknown): void {
    if (slot.job !== job) return;
    if (job.jobTimer !== null) {
      clearTimeout(job.jobTimer);
      job.jobTimer = null;
    }
    slot.busy = false;
    slot.job = null;
    this.failedCount += 1;
    this.metrics?.counter(POOL_METRICS.failed, 1);
    const appError =
      error instanceof AppError
        ? error
        : engineUnavailable('The OCR engine failed.', {
            details: { reason: 'ocr_runner_error' },
            cause: error,
          });
    job.reject(appError);
    if (slot.handle === null || !slot.handle.isAlive()) {
      void this.replaceSlot(slot);
    }
    this.dispatch();
  }

  private handleJobTimeout(slot: PoolSlot, job: PoolJob): void {
    if (slot.job !== job) return;
    slot.job = null;
    slot.busy = false;
    if (job.jobTimer !== null) {
      clearTimeout(job.jobTimer);
      job.jobTimer = null;
    }
    this.failedCount += 1;
    this.metrics?.counter(POOL_METRICS.failed, 1, { reason: 'job_timeout' });
    job.reject(
      engineUnavailable('The OCR engine timed out. Please try again.', {
        timedOut: true,
        details: { reason: 'ocr_job_timeout' },
      }),
    );
    void this.replaceSlot(slot);
    this.dispatch();
  }

  /**
   * Replace a dead slot's worker. AUD3-07 #3: a failed factory call is retried with
   * exponential backoff (config `pool.replacement`), and `recognize()` re-attempts any
   * dead slot immediately — capacity never shrinks permanently.
   */
  private async replaceSlot(slot: PoolSlot): Promise<void> {
    if (this.disposed || slot.replacing) return;
    slot.replacing = true;
    if (slot.retryTimer !== null) {
      clearTimeout(slot.retryTimer);
      slot.retryTimer = null;
    }
    const old = slot.handle;
    slot.handle = null;
    if (old !== null) {
      try {
        await old.dispose();
      } catch {
        // A dead worker is already the state we want after a timeout.
      }
    }
    if (this.disposed) {
      slot.replacing = false;
      return;
    }
    try {
      const handle = await this.factory();
      if (this.disposed) {
        slot.replacing = false;
        try {
          await handle.dispose();
        } catch {
          // ignore dispose errors during shutdown
        }
        return;
      }
      slot.handle = handle;
      slot.replacing = false;
      slot.replacementFailures = 0;
      slot.replacementRequested = false;
      this.emitGauges();
      this.dispatch();
    } catch {
      slot.replacing = false;
      slot.handle = null;
      slot.replacementFailures += 1;
      this.replacementFailureCount += 1;
      this.metrics?.counter(POOL_METRICS.replacementFailures, 1, {
        failures: String(slot.replacementFailures),
      });
      if (slot.replacementRequested) {
        // A request arrived while this replacement attempt was in flight (the microtask
        // window before this catch ran): re-attempt right away instead of waiting for the
        // backoff timer, the same way the next request would.
        slot.replacementRequested = false;
        this.emitGauges();
        void this.replaceSlot(slot);
        this.dispatch();
        return;
      }
      this.scheduleReplacementRetry(slot);
      this.emitGauges();
      this.dispatch();
    }
  }

  private scheduleReplacementRetry(slot: PoolSlot): void {
    if (this.disposed || slot.retryTimer !== null) return;
    const exponent = Math.min(Math.max(slot.replacementFailures - 1, 0), 16);
    const delayMs = Math.min(
      this.replacementRetry.maxRetryMs,
      this.replacementRetry.initialRetryMs * 2 ** exponent,
    );
    const timer = setTimeout(() => {
      slot.retryTimer = null;
      if (this.disposed) return;
      void this.replaceSlot(slot);
    }, delayMs);
    timer.unref();
    slot.retryTimer = timer;
  }

  /** Re-attempt every dead (or dead-handled) slot on the next request. */
  private retryDeadSlots(): void {
    for (const slot of this.slots) {
      if (slot.busy) continue;
      if (slot.replacing) {
        // A replacement attempt is already in flight; if it fails, re-attempt immediately
        // rather than leaving this request to the backoff timer.
        if (slot.handle === null) slot.replacementRequested = true;
        continue;
      }
      if (slot.handle === null || !slot.handle.isAlive()) {
        void this.replaceSlot(slot);
      }
    }
  }

  private recordPressureIfAny(): void {
    const snap = this.snapshot();
    const pressured =
      snap.saturation >= this.autoscale.saturationHighWatermark || snap.queueDepth > 0;
    if (!pressured) return;
    this.pressureEvents += 1;
    const now = performance.now();
    const evaluation = evaluateScaleRule(this.snapshot(), this.autoscale, now, this.lastSignalAt);
    if (evaluation.action === 'add_slot' || evaluation.action === 'add_node') {
      this.pressureEvents = 0;
      this.lastSignalAt = now;
      const signal: ScaleSignal = {
        action: evaluation.action,
        reason: evaluation.reason,
        snapshot: this.snapshot(),
      };
      this.metrics?.counter(POOL_METRICS.scaleSignal, 1, { action: evaluation.action });
      this.onScaleSignal?.(signal);
    }
  }

  private pushSample(list: number[], value: number): void {
    list.push(value);
    if (list.length > this.recentSampleCap) list.shift();
  }

  private emitGauges(): void {
    if (this.metrics === undefined) return;
    const snap = this.snapshot();
    this.metrics.gauge(POOL_METRICS.size, snap.size);
    this.metrics.gauge(POOL_METRICS.inFlight, snap.inFlight);
    this.metrics.gauge(POOL_METRICS.available, snap.available);
    this.metrics.gauge(POOL_METRICS.deadSlots, snap.deadSlots);
    this.metrics.gauge(POOL_METRICS.queueDepth, snap.queueDepth);
    this.metrics.gauge(POOL_METRICS.saturation, snap.saturation);
  }

  snapshot(): PoolSnapshot {
    const size = this.slots.length;
    const inFlight = this.slots.filter((slot) => slot.busy).length;
    const available = this.slots.filter(
      (slot) => !slot.busy && slot.handle !== null && slot.handle.isAlive(),
    ).length;
    const deadSlots = this.slots.filter(
      (slot) => slot.handle === null || !slot.handle.isAlive(),
    ).length;
    return {
      size,
      inFlight,
      available,
      deadSlots,
      queueDepth: this.queue.length,
      saturation: size === 0 ? 0 : inFlight / size,
      completed: this.completedCount,
      failed: this.failedCount,
      rejected: this.rejectedCount,
      pressureEvents: this.pressureEvents,
      replacementFailures: this.replacementFailureCount,
      waitMsP50: percentile(this.waitSamples, 50),
      waitMsP95: percentile(this.waitSamples, 95),
      jobMsP50: percentile(this.jobSamples, 50),
      jobMsP95: percentile(this.jobSamples, 95),
    };
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    for (const job of this.queue.splice(0)) {
      if (job.acquireTimer !== null) clearTimeout(job.acquireTimer);
      job.reject(
        engineUnavailable('The extraction engine is shutting down.', {
          details: { reason: 'pool_disposed' },
        }),
      );
    }
    for (const slot of this.slots) {
      if (slot.retryTimer !== null) {
        clearTimeout(slot.retryTimer);
        slot.retryTimer = null;
      }
      slot.replacing = false;
      slot.replacementRequested = false;
      const busyJob = slot.job;
      if (busyJob !== null) {
        if (busyJob.jobTimer !== null) clearTimeout(busyJob.jobTimer);
        busyJob.reject(
          engineUnavailable('The extraction engine is shutting down.', {
            details: { reason: 'pool_disposed' },
          }),
        );
      }
      slot.job = null;
      slot.busy = false;
      const handle = slot.handle;
      slot.handle = null;
      if (handle !== null) {
        try {
          await handle.dispose();
        } catch {
          // ignore dispose errors during shutdown
        }
      }
    }
    this.slots.length = 0;
  }
}

/** Convenience constructor that wires the pool size into the slot count. */
export function createOcrPool(options: OcrPoolOptions): OcrPool {
  return new OcrPool(options);
}
