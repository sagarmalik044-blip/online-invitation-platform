import { describe, expect, it } from 'vitest';
import { createRecordingMetrics } from '../../kernel/metrics.ts';
import { AppError } from '../../kernel/result.ts';
import type {
  AutoscalePolicy,
  OcrExecutionResult,
  OcrPoolOptions,
  OcrWorkerFactory,
  OcrWorkerHandle,
  PoolSnapshot,
  ScaleSignal,
} from './ocr-pool.ts';
import { createOcrPool, evaluateScaleRule, POOL_METRICS } from './ocr-pool.ts';

const BASE_POLICY: AutoscalePolicy = {
  saturationHighWatermark: 0.8,
  pressureSamplesToSignal: 8,
  signalCooldownMs: 10_000,
  maxSlots: 16,
  nodeQueueDepthThreshold: 8,
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function item(text: string): OcrExecutionResult {
  return {
    items: [{ text, x0: 0, y0: 0, x1: 100, y1: 20, conf: 0.9 }],
    wallMs: 1,
  };
}

interface Behaviour {
  readonly recognize: (imagePath: string) => Promise<OcrExecutionResult>;
}

function factoryOf(create: (index: number) => Behaviour): {
  factory: OcrWorkerFactory;
  calls: () => number;
  disposed: number[];
} {
  let calls = 0;
  const disposed: number[] = [];
  const factory: OcrWorkerFactory = async () => {
    const index = calls;
    calls += 1;
    const behaviour = create(index);
    const handle: OcrWorkerHandle = {
      recognize: behaviour.recognize,
      dispose: async () => {
        disposed.push(index);
      },
      isAlive: () => true,
    };
    return handle;
  };
  return { factory, calls: () => calls, disposed };
}

function makePool(options: Partial<OcrPoolOptions> & { factory: OcrWorkerFactory }) {
  return createOcrPool({
    size: 2,
    maxQueue: 16,
    acquireTimeoutMs: 2000,
    jobTimeoutMs: 5000,
    autoscale: BASE_POLICY,
    ...options,
  });
}

async function captureError(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
    throw new TypeError('expected the promise to reject');
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
}

async function waitUntil(predicate: () => boolean, timeoutMs: number): Promise<void> {
  const startedAt = performance.now();
  while (!predicate()) {
    if (performance.now() - startedAt > timeoutMs) {
      throw new TypeError('condition not reached in time');
    }
    await sleep(5);
  }
}

describe('OcrPool: bounded concurrency and isolation', () => {
  it('runs at most `size` jobs at once and returns each job its own result', async () => {
    let active = 0;
    let maxActive = 0;
    const { factory } = factoryOf(() => ({
      recognize: async (imagePath: string) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        const n = Number(imagePath.split('-')[1] ?? '0');
        await sleep(15 + (n % 4) * 10);
        active -= 1;
        return item(`result-for-${imagePath}`);
      },
    }));
    const pool = makePool({ size: 2, maxQueue: 32, factory });
    await pool.start();
    try {
      const paths = Array.from({ length: 12 }, (_, i) => `job-${i}`);
      const results = await Promise.all(paths.map((p) => pool.recognize(p)));
      expect(maxActive).toBeLessThanOrEqual(2);
      expect(maxActive).toBe(2);
      for (let i = 0; i < paths.length; i += 1) {
        expect(results[i]?.items[0]?.text).toBe(`result-for-${paths[i]}`);
        expect(JSON.stringify(results[i])).not.toContain(`job-${(i + 1) % paths.length}`);
      }
      const snap = pool.snapshot();
      expect(snap.completed).toBe(12);
      expect(snap.size).toBe(2);
      expect(snap.queueDepth).toBe(0);
      expect(snap.saturation).toBe(0);
    } finally {
      await pool.dispose();
    }
  });
});

describe('OcrPool: overload fails fast and retryable (no queue UI, no hang)', () => {
  it('rejects immediately when the queue is full and after acquireTimeoutMs when it is not', async () => {
    const { factory } = factoryOf(() => ({
      recognize: async (imagePath: string) => {
        await sleep(120);
        return item(imagePath);
      },
    }));
    const pool = makePool({
      size: 1,
      maxQueue: 1,
      acquireTimeoutMs: 40,
      jobTimeoutMs: 5000,
      factory,
    });
    await pool.start();
    try {
      const startedAt = performance.now();
      const first = pool.recognize('one');
      const second = pool.recognize('two');
      const secondError = captureError(second);
      const thirdError = await captureError(pool.recognize('three'));

      expect(thirdError.code).toBe('RATE_LIMITED');
      expect(thirdError.httpStatus).toBe(429);
      expect(thirdError.retryable).toBe(true);
      expect(thirdError.retryAfterSeconds).toBeGreaterThanOrEqual(1);
      expect(performance.now() - startedAt).toBeLessThan(200);

      const queuedError = await secondError;
      expect(queuedError.code).toBe('RATE_LIMITED');
      expect(queuedError.retryable).toBe(true);
      expect(queuedError.retryAfterSeconds).toBeGreaterThanOrEqual(1);

      const firstResult = await first;
      expect(firstResult.items[0]?.text).toBe('one');
      expect(performance.now() - startedAt).toBeLessThan(600);
      const snap = pool.snapshot();
      expect(snap.rejected).toBe(2);
      expect(snap.completed).toBe(1);
    } finally {
      await pool.dispose();
    }
  });

  it('fails a hung job with a retryable 504, kills the slot and replaces the worker', async () => {
    const { factory, calls, disposed } = factoryOf((index) =>
      index === 0
        ? { recognize: () => new Promise<OcrExecutionResult>(() => undefined) }
        : { recognize: async (imagePath: string) => item(imagePath) },
    );
    const pool = makePool({ size: 1, jobTimeoutMs: 40, factory });
    await pool.start();
    try {
      const hung = await captureError(pool.recognize('hang'));
      expect(hung.code).toBe('DEPENDENCY_UNAVAILABLE');
      expect(hung.httpStatus).toBe(504);
      expect(hung.retryable).toBe(true);
      expect(disposed).toContain(0);
      await waitUntil(() => calls() >= 2 && pool.snapshot().available === 1, 1000);
      const result = await pool.recognize('after-timeout');
      expect(result.items[0]?.text).toBe('after-timeout');
    } finally {
      await pool.dispose();
    }
  });

  it('rejects work after dispose instead of hanging', async () => {
    const { factory } = factoryOf(() => ({ recognize: async () => item('x') }));
    const pool = makePool({ size: 1, factory });
    await pool.start();
    await pool.dispose();
    const error = await captureError(pool.recognize('late'));
    expect(error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(error.retryable).toBe(true);
  });
});

describe('OcrPool: auto-scale hook', () => {
  const poolPolicy: AutoscalePolicy = {
    saturationHighWatermark: 0.5,
    pressureSamplesToSignal: 2,
    signalCooldownMs: 0,
    maxSlots: 2,
    nodeQueueDepthThreshold: 1,
  };

  it('emits add_slot when pressure persists below maxSlots', async () => {
    const signals: ScaleSignal[] = [];
    const { factory } = factoryOf(() => ({
      recognize: async (imagePath: string) => {
        await sleep(25);
        return item(imagePath);
      },
    }));
    const pool = makePool({
      size: 1,
      maxQueue: 8,
      autoscale: poolPolicy,
      factory,
      onScaleSignal: (signal) => signals.push(signal),
    });
    await pool.start();
    try {
      await Promise.all(Array.from({ length: 4 }, (_, i) => pool.recognize(`p-${i}`)));
      expect(signals.some((signal) => signal.action === 'add_slot')).toBe(true);
      expect(signals[0]?.snapshot.size).toBe(1);
    } finally {
      await pool.dispose();
    }
  });

  it('emits add_node at maxSlots when the queue deepens', async () => {
    const signals: ScaleSignal[] = [];
    const { factory } = factoryOf(() => ({
      recognize: async (imagePath: string) => {
        await sleep(25);
        return item(imagePath);
      },
    }));
    const pool = makePool({
      size: 1,
      maxQueue: 8,
      autoscale: { ...poolPolicy, maxSlots: 1, nodeQueueDepthThreshold: 1 },
      factory,
      onScaleSignal: (signal) => signals.push(signal),
    });
    await pool.start();
    try {
      await Promise.all(Array.from({ length: 4 }, (_, i) => pool.recognize(`n-${i}`)));
      expect(signals.some((signal) => signal.action === 'add_node')).toBe(true);
    } finally {
      await pool.dispose();
    }
  });

  it('evaluateScaleRule covers every branch', () => {
    const base: PoolSnapshot = {
      size: 4,
      inFlight: 4,
      available: 0,
      queueDepth: 2,
      saturation: 1,
      completed: 0,
      failed: 0,
      rejected: 0,
      pressureEvents: 8,
      waitMsP50: 0,
      waitMsP95: 0,
      jobMsP50: 0,
      jobMsP95: 0,
    };
    const now = 100_000;
    expect(evaluateScaleRule({ ...base, queueDepth: 0, inFlight: 0, saturation: 0 }, BASE_POLICY, now, 0).action).toBe('none');
    expect(evaluateScaleRule({ ...base, pressureEvents: 1 }, BASE_POLICY, now, 0).action).toBe('none');
    expect(evaluateScaleRule(base, BASE_POLICY, now, now - 500).action).toBe('none'); // cooldown
    expect(evaluateScaleRule(base, BASE_POLICY, now, 0).action).toBe('add_slot');
    expect(
      evaluateScaleRule(base, { ...BASE_POLICY, maxSlots: 4, nodeQueueDepthThreshold: 2 }, now, 0).action,
    ).toBe('add_node');
    expect(
      evaluateScaleRule(base, { ...BASE_POLICY, maxSlots: 4, nodeQueueDepthThreshold: 8 }, now, 0).action,
    ).toBe('hold_at_max');
  });
});

describe('OcrPool: metrics', () => {
  it('emits saturation/queue gauges and completion counters', async () => {
    const metrics = createRecordingMetrics();
    const { factory } = factoryOf(() => ({ recognize: async (imagePath: string) => item(imagePath) }));
    const pool = makePool({ size: 1, factory, metrics });
    await pool.start();
    try {
      await pool.recognize('m-1');
      const names = metrics.samples.map((sample) => sample.name);
      expect(names).toContain(POOL_METRICS.size);
      expect(names).toContain(POOL_METRICS.saturation);
      expect(names).toContain(POOL_METRICS.queueDepth);
      expect(
        metrics.samples.some(
          (sample) => sample.name === POOL_METRICS.completed && sample.kind === 'counter',
        ),
      ).toBe(true);
    } finally {
      await pool.dispose();
    }
  });
});
