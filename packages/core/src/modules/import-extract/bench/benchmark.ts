/**
 * Load / capacity proof for the instant extraction path (OD-37).
 *
 * Run from the repository root:
 *   node packages/core/src/modules/import-extract/bench/benchmark.ts \
 *        [--pool-size=4] [--single-runs=5] [--concurrency=8,32] [--rounds=auto]
 *
 * What it measures on this machine, against the golden printed-photo sample
 * (c_printed_photo.jpg, 12 rows, skew-aware OCR path):
 *   (a) one image at a time on the warm pool -> p50 / p95 latency;
 *   (b) N concurrent requests (default 8 and 32) -> p50 / p95 latency and throughput;
 *   (c) the auto-scale rule + the pool snapshot's recommendation after each level.
 *
 * The benchmark config raises the acquire/request timeouts so queued requests can be
 * measured instead of rejected; production defaults live in default-config.json.
 */
import { cpus } from 'node:os';
import { performance } from 'node:perf_hooks';
import {
  createImportExtractService,
  describeScaleRule,
  evaluateScaleRule,
  type ExtractionResult,
  type PoolSnapshot,
  type ScaleSignal,
} from '../index.ts';
import { loadGoldenSamples, localToolOverrides } from '../test-support.ts';

interface Args {
  readonly poolSize: number;
  readonly singleRuns: number;
  readonly concurrency: readonly number[];
  readonly rounds: number | null;
}

function parseArgs(argv: readonly string[]): Args {
  let poolSize = 4;
  let singleRuns = 5;
  let concurrency: number[] = [8, 32];
  let rounds: number | null = null;
  for (const arg of argv) {
    if (arg.startsWith('--pool-size=')) poolSize = Number(arg.slice('--pool-size='.length));
    else if (arg.startsWith('--single-runs=')) {
      singleRuns = Number(arg.slice('--single-runs='.length));
    } else if (arg.startsWith('--concurrency=')) {
      concurrency = arg
        .slice('--concurrency='.length)
        .split(',')
        .map((value) => Number(value.trim()));
    } else if (arg.startsWith('--rounds=')) {
      rounds = Number(arg.slice('--rounds='.length));
    }
  }
  if (!Number.isInteger(poolSize) || poolSize < 1) throw new TypeError('--pool-size must be >= 1');
  if (!Number.isInteger(singleRuns) || singleRuns < 1) {
    throw new TypeError('--single-runs must be >= 1');
  }
  if (concurrency.some((value) => !Number.isInteger(value) || value < 1)) {
    throw new TypeError('--concurrency must be a comma list of positive integers');
  }
  if (rounds !== null && (!Number.isInteger(rounds) || rounds < 1)) {
    throw new TypeError('--rounds must be >= 1');
  }
  return { poolSize, singleRuns, concurrency, rounds };
}

function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index] ?? 0;
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

interface LevelResult {
  readonly concurrency: number;
  readonly rounds: number;
  readonly requests: number;
  readonly errors: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly wallSeconds: number;
  readonly throughputRps: number;
  readonly snapshot: PoolSnapshot | null;
}

interface Outcome {
  readonly ms: number;
  readonly ok: boolean;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const samples = loadGoldenSamples();
  const sample = samples.find((entry) => entry.key === 'c_printed_photo');
  if (sample === undefined) throw new TypeError('golden sample c_printed_photo is missing');

  const overrides = localToolOverrides({
    pool: { size: args.poolSize },
    timeouts: { poolAcquireMs: 600_000, requestMs: 600_000, ocrJobMs: 60_000 },
  });
  const signals: { phase: string; signal: ScaleSignal }[] = [];
  let phase = 'warmup';
  const service = createImportExtractService(overrides, {
    onScaleSignal: (signal) => signals.push({ phase, signal }),
  });
  const autoscale = service.config.pool.autoscale;

  try {
    const warmupStart = performance.now();
    await service.warmup();
    const warmupMs = performance.now() - warmupStart;
    console.log(
      `warm pool ready: poolSize=${args.poolSize} warmup=${round(warmupMs)} ms; sample=${sample.file} (${sample.gt.rows.length} rows)`,
    );

    // Untimed verification run: proves the pool serves the sample correctly before timing.
    const verify = await service.extractInstant({ buffer: sample.buffer, filename: sample.file });
    if (verify.rows.length !== sample.gt.rows.length || verify.counts.validPhones !== 12) {
      throw new TypeError(
        `verification failed: rows=${verify.rows.length} validPhones=${verify.counts.validPhones}`,
      );
    }

    // (a) one image at a time on the warm pool
    const singleLatencies: number[] = [];
    for (let i = 0; i < args.singleRuns; i += 1) {
      const startedAt = performance.now();
      const result = await service.extractInstant({ buffer: sample.buffer, filename: sample.file });
      singleLatencies.push(performance.now() - startedAt);
      if (result.rows.length !== 12) throw new TypeError('single-run row count mismatch');
    }
    const single = {
      runs: args.singleRuns,
      p50Ms: round(percentile(singleLatencies, 50)),
      p95Ms: round(percentile(singleLatencies, 95)),
      minMs: round(Math.min(...singleLatencies)),
      maxMs: round(Math.max(...singleLatencies)),
    };
    console.log(
      `(a) single image, warm pool: n=${single.runs} p50=${single.p50Ms} ms p95=${single.p95Ms} ms (min ${single.minMs}, max ${single.maxMs})`,
    );

    // (b) concurrent requests
    const levels: LevelResult[] = [];
    for (const level of args.concurrency) {
      phase = `concurrency-${level}`;
      const rounds = args.rounds ?? (level <= 8 ? 2 : 1);
      const latencies: number[] = [];
      let errors = 0;
      let wallMs = 0;
      for (let roundIndex = 0; roundIndex < rounds; roundIndex += 1) {
        const roundStart = performance.now();
        const outcomes = await Promise.all(
          Array.from({ length: level }, async (): Promise<Outcome> => {
            const requestStart = performance.now();
            try {
              const result: ExtractionResult = await service.extractInstant({
                buffer: sample.buffer,
                filename: sample.file,
              });
              const ok = result.rows.length === 12 && result.counts.validPhones === 12;
              return { ms: performance.now() - requestStart, ok };
            } catch {
              return { ms: performance.now() - requestStart, ok: false };
            }
          }),
        );
        wallMs += performance.now() - roundStart;
        for (const outcome of outcomes) {
          latencies.push(outcome.ms);
          if (!outcome.ok) errors += 1;
        }
      }
      const wallSeconds = wallMs / 1000;
      const requests = level * rounds;
      const snapshot = service.poolSnapshot();
      const entry: LevelResult = {
        concurrency: level,
        rounds,
        requests,
        errors,
        p50Ms: round(percentile(latencies, 50)),
        p95Ms: round(percentile(latencies, 95)),
        wallSeconds: round(wallSeconds),
        throughputRps: round(requests / Math.max(wallSeconds, 0.001)),
        snapshot,
      };
      levels.push(entry);
      console.log(
        `(b) ${level} concurrent x ${rounds} round(s): ${requests} requests, errors=${errors}, ` +
          `p50=${entry.p50Ms} ms p95=${entry.p95Ms} ms, wall=${entry.wallSeconds} s, throughput=${entry.throughputRps} req/s`,
      );
      if (snapshot !== null) {
        const levelSignals = signals.filter((entry) => entry.phase === phase);
        const addSlot = levelSignals.filter((entry) => entry.signal.action === 'add_slot').length;
        const addNode = levelSignals.filter((entry) => entry.signal.action === 'add_node').length;
        const recommendation = evaluateScaleRule(snapshot, autoscale, performance.now(), 0);
        console.log(
          `    pool snapshot: size=${snapshot.size} inFlight=${snapshot.inFlight} queue=${snapshot.queueDepth} ` +
            `saturation=${round(snapshot.saturation, 3)} waitP95=${round(snapshot.waitMsP95)} ms ` +
            `jobP50=${round(snapshot.jobMsP50)} ms jobP95=${round(snapshot.jobMsP95)} ms ` +
            `pressureEvents=${snapshot.pressureEvents}`,
        );
        console.log(
          `    auto-scale hook fired during this level: add_slot=${addSlot} add_node=${addNode}` +
            (levelSignals[0] === undefined ? '' : ` (first: ${levelSignals[0].signal.reason})`),
        );
        console.log(
          `    idle-snapshot evaluation: ${recommendation.action} — ${recommendation.reason}`,
        );
      }
    }

    // (c) the auto-scale rule itself
    console.log(describeScaleRule(autoscale));

    const finalSnapshot = service.poolSnapshot();
    console.log(
      `\nJSON_SUMMARY ${JSON.stringify({
        machine: {
          platform: process.platform,
          arch: process.arch,
          cpus: cpus().length,
          node: process.version,
        },
        poolSize: args.poolSize,
        warmupMs: round(warmupMs),
        single,
        concurrency: levels,
        autoscaleRule: describeScaleRule(autoscale),
        scaleSignals: signals.map((entry) => ({
          phase: entry.phase,
          action: entry.signal.action,
          reason: entry.signal.reason,
          size: entry.signal.snapshot.size,
          queueDepth: entry.signal.snapshot.queueDepth,
        })),
        finalSnapshot,
        timeouts: service.config.timeouts,
        autoscale: service.config.pool.autoscale,
      })}`,
    );
  } finally {
    await service.shutdown();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
