import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppError } from '../../kernel/result.ts';
import type { ExtractStreamEvent, ExtractionResult } from './contracts.ts';
import type { DeepPartial, ExtractionConfig } from './config.ts';
import type { OcrExecutionResult, OcrWorkerFactory } from './ocr-pool.ts';
import { createOcrPool } from './ocr-pool.ts';
import { createImportExtractService, type ImportExtractService } from './service.ts';

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Minimal PNG-signature buffer carrying a 1-byte request marker at offset 8. */
function pngWithMarker(marker: number): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set(PNG_MAGIC, 0);
  bytes[8] = marker;
  return bytes;
}

function phoneForMarker(marker: number): string {
  return `90000000${String(marker).padStart(2, '0')}`;
}

interface FakeRunnerOptions {
  readonly delayMs?: (marker: number) => number;
  readonly lines?: (marker: number) => string[];
  readonly neverResolve?: boolean;
}

function fakeRunnerFactory(options: FakeRunnerOptions = {}): OcrWorkerFactory {
  return async () => ({
    recognize: async (imagePath: string): Promise<OcrExecutionResult> => {
      if (options.neverResolve === true) {
        return new Promise<OcrExecutionResult>(() => undefined);
      }
      const bytes = await readFile(imagePath);
      const marker = bytes[8] ?? 0;
      const delay = options.delayMs?.(marker) ?? 0;
      if (delay > 0) await sleep(delay);
      const lines = options.lines?.(marker) ?? [`Guest Name ${phoneForMarker(marker)} (2)`];
      const items = lines.map((text, index) => ({
        text,
        x0: 10,
        y0: 10 + index * 30,
        x1: 300,
        y1: 30 + index * 30,
        conf: 0.95,
      }));
      return { items, wallMs: delay };
    },
    dispose: async () => undefined,
    isAlive: () => true,
  });
}

interface FakeService {
  readonly service: ImportExtractService;
  readonly shutdown: () => Promise<void>;
}

async function makeFakeService(
  overrides: DeepPartial<ExtractionConfig> = {},
  runner: FakeRunnerOptions = {},
): Promise<FakeService> {
  const pool = createOcrPool({
    size: 4,
    maxQueue: 64,
    acquireTimeoutMs: 2000,
    jobTimeoutMs: 5000,
    recentSampleCap: 200,
    replacementRetry: { initialRetryMs: 250, maxRetryMs: 5000 },
    autoscale: {
      saturationHighWatermark: 0.8,
      pressureSamplesToSignal: 8,
      signalCooldownMs: 10000,
      maxSlots: 16,
      nodeQueueDepthThreshold: 8,
    },
    factory: fakeRunnerFactory(runner),
  });
  await pool.start();
  const service = createImportExtractService(overrides, { runner: pool });
  return {
    service,
    shutdown: async () => {
      await pool.dispose();
    },
  };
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

describe('extractInstant with a fake OCR runner', () => {
  it('returns typed rows for one request', async () => {
    const { service, shutdown } = await makeFakeService();
    try {
      const result = await service.extractInstant({ buffer: pngWithMarker(1), filename: 'a.png' });
      expect(result.rows).toHaveLength(1);
      const row = result.rows[0];
      expect(row?.name).toBe('Guest Name');
      expect(row?.phoneE164).toBe(`+91${phoneForMarker(1)}`);
      expect(row?.phoneRaw).toBe(phoneForMarker(1));
      expect(row?.persons).toBe(2);
      expect(row?.confidence).toBeCloseTo(0.95, 5);
      expect(row?.issues).toEqual([]);
      expect(row?.needsReview).toBe(false);
      expect(row?.sourceLine).toBe(`Guest Name ${phoneForMarker(1)} (2)`);
      expect(row?.page).toBe(1);
      expect(result.documentClass).toBe('ocr');
      expect(result.needsReview).toBe(false);
      expect(result.counts).toMatchObject({
        pages: 1,
        ocrPages: 1,
        textLayerPages: 0,
        candidateRows: 1,
        validPhones: 1,
        rows: 1,
        duplicatesRemoved: 0,
      });
    } finally {
      await shutdown();
    }
  });

  it('keeps concurrent requests isolated: nothing of request A leaks into B', async () => {
    const { service, shutdown } = await makeFakeService(
      { pool: { size: 4 } },
      {
        delayMs: (marker) => ((17 - marker) % 5) * 12,
      },
    );
    try {
      const markers = Array.from({ length: 16 }, (_, i) => i + 1);
      const results = await Promise.all(
        markers.map((marker) =>
          service.extractInstant({ buffer: pngWithMarker(marker), filename: `m${marker}.png` }),
        ),
      );
      const seenPhones = new Set<string>();
      for (let i = 0; i < markers.length; i += 1) {
        const marker = markers[i] ?? 0;
        const result = results[i] as ExtractionResult;
        expect(result.rows).toHaveLength(1);
        const expectedPhone = `+91${phoneForMarker(marker)}`;
        expect(result.rows[0]?.phoneE164).toBe(expectedPhone);
        expect(result.rows[0]?.sourceLine).toBe(`Guest Name ${phoneForMarker(marker)} (2)`);
        expect(seenPhones.has(expectedPhone)).toBe(false);
        seenPhones.add(expectedPhone);
        for (const other of markers) {
          if (other === marker) continue;
          expect(JSON.stringify(result)).not.toContain(phoneForMarker(other));
        }
      }
      // A later request sees none of the earlier request's rows.
      const after = await service.extractInstant({
        buffer: pngWithMarker(3),
        filename: 'again.png',
      });
      expect(after.rows[0]?.phoneE164).toBe(`+91${phoneForMarker(3)}`);
      expect(JSON.stringify(after)).not.toContain(phoneForMarker(1));
    } finally {
      await shutdown();
    }
  });

  it('is idempotent: the same input gives the same output, with fresh objects', async () => {
    const { service, shutdown } = await makeFakeService();
    try {
      const input = { buffer: pngWithMarker(2), filename: 'same.png' };
      const first = await service.extractInstant(input);
      const second = await service.extractInstant(input);
      expect(second).toEqual(first);
      expect(second.rows[0]).not.toBe(first.rows[0]);
    } finally {
      await shutdown();
    }
  });

  it('surfaces a request timeout as a clean retryable 504 (never a hang)', async () => {
    const { service, shutdown } = await makeFakeService(
      { timeouts: { requestMs: 60 } },
      { delayMs: () => 400 },
    );
    try {
      const startedAt = performance.now();
      const error = await captureError(
        service.extractInstant({ buffer: pngWithMarker(4), filename: 'slow.png' }),
      );
      const elapsed = performance.now() - startedAt;
      expect(error.code).toBe('DEPENDENCY_UNAVAILABLE');
      expect(error.httpStatus).toBe(504);
      expect(error.retryable).toBe(true);
      expect(elapsed).toBeLessThan(350);
    } finally {
      await shutdown();
    }
  });

  it('fails validation cleanly before touching the pool', async () => {
    const { service, shutdown } = await makeFakeService({ caps: { maxBytes: 30 } });
    try {
      const unsupported = await captureError(
        service.extractInstant({ buffer: pngWithMarker(1), filename: 'notes.txt' }),
      );
      expect(unsupported.code).toBe('UNSUPPORTED_MEDIA_TYPE');

      const empty = await captureError(
        service.extractInstant({ buffer: new Uint8Array(0), filename: 'empty.png' }),
      );
      expect(empty.code).toBe('VALIDATION_FAILED');

      const oversized = new Uint8Array(40);
      oversized.set(PNG_MAGIC, 0);
      oversized[8] = 1;
      const tooLarge = await captureError(
        service.extractInstant({ buffer: oversized, filename: 'big.png' }),
      );
      expect(tooLarge.code).toBe('PAYLOAD_TOO_LARGE');
      expect(tooLarge.retryable).toBe(false);

      const garbage = await captureError(
        service.extractInstant({
          buffer: Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
          filename: 'garbage.png',
        }),
      );
      expect(garbage.code).toBe('VALIDATION_FAILED');

      const mismatch = await captureError(
        service.extractInstant({ buffer: pngWithMarker(1), filename: 'mismatch.pdf' }),
      );
      expect(mismatch.code).toBe('VALIDATION_FAILED');

      const badInput = await captureError(
        service.extractInstant({
          buffer: 'not-bytes' as unknown as Uint8Array,
          filename: 'x.png',
        }),
      );
      expect(badInput.code).toBe('VALIDATION_FAILED');
    } finally {
      await shutdown();
    }
  });
});

describe('extractStream', () => {
  it('yields rows as they are parsed, then one complete summary', async () => {
    const { service, shutdown } = await makeFakeService(
      {},
      {
        lines: (marker) => [
          `First Guest ${phoneForMarker(marker)} (2)`,
          `Second Guest 9000000099 (3)`,
        ],
      },
    );
    try {
      const events: ExtractStreamEvent[] = [];
      for await (const event of service.extractStream({
        buffer: pngWithMarker(5),
        filename: 'stream.png',
      })) {
        events.push(event);
      }
      expect(events.map((event) => event.kind)).toEqual(['row', 'row', 'complete']);
      const first = events[0];
      const second = events[1];
      const complete = events[2];
      if (first?.kind !== 'row' || second?.kind !== 'row' || complete?.kind !== 'complete') {
        throw new TypeError('unexpected stream event order');
      }
      expect(first.row.name).toBe('First Guest');
      expect(second.row.name).toBe('Second Guest');
      expect(complete.summary.counts.rows).toBe(2);
      expect(complete.summary.needsReview).toBe(false);
      expect(complete.summary.documentClass).toBe('ocr');

      const instant = await service.extractInstant({
        buffer: pngWithMarker(5),
        filename: 'stream.png',
      });
      expect(instant.rows).toEqual([first.row, second.row]);
    } finally {
      await shutdown();
    }
  });

  it('flags handwritten_suspected documents row by row (no auto-extract)', async () => {
    // Fake OCR returns candidate rows with garbled phones and low word confidence.
    const pool = createOcrPool({
      size: 1,
      maxQueue: 4,
      acquireTimeoutMs: 1000,
      jobTimeoutMs: 5000,
      recentSampleCap: 200,
      replacementRetry: { initialRetryMs: 250, maxRetryMs: 5000 },
      autoscale: {
        saturationHighWatermark: 0.8,
        pressureSamplesToSignal: 8,
        signalCooldownMs: 10000,
        maxSlots: 16,
        nodeQueueDepthThreshold: 8,
      },
      factory: async () => ({
        recognize: async (): Promise<OcrExecutionResult> => ({
          items: [1, 2, 3, 4].map((index) => ({
            text: `Note ${index} 40000000${String(index).padStart(2, '0')} (2)`,
            x0: 10,
            y0: 10 + index * 30,
            x1: 300,
            y1: 30 + index * 30,
            conf: 0.42,
          })),
          wallMs: 1,
        }),
        dispose: async () => undefined,
        isAlive: () => true,
      }),
    });
    const service = createImportExtractService({}, { runner: pool });
    await pool.start();
    try {
      const result = await service.extractInstant({
        buffer: pngWithMarker(1),
        filename: 'notes.png',
      });
      expect(result.documentClass).toBe('handwritten_suspected');
      expect(result.needsReview).toBe(true);
      expect(result.issues).toContain('handwritten_suspected');
      expect(result.rows.length).toBeGreaterThanOrEqual(3);
      for (const row of result.rows) {
        expect(row.needsReview).toBe(true);
        expect(row.issues).toContain('handwritten_suspected');
        expect(row.phoneE164).toBeNull();
      }
    } finally {
      await service.shutdown();
    }
  });
});

describe('warmup fail-closed (AUD3-07 #2)', () => {
  it('fails warmup loudly when the OCR binary is missing', async () => {
    const service = createImportExtractService({
      ocr: { bin: path.join(tmpdir(), 'ih-missing-ocr-bin', 'tesseract.exe') },
      pool: { size: 1 },
    });
    try {
      const error = await captureError(service.warmup());
      expect(error.code).toBe('DEPENDENCY_UNAVAILABLE');
      expect(error.retryable).toBe(true);
      expect(error.details?.reason).toBe('worker_init_failed');
      expect(String(error.details?.warmupError)).toContain('warm-up');
    } finally {
      await service.shutdown();
    }
  }, 30_000);

  it('fails the first request loudly too when warmup was never called', async () => {
    const service = createImportExtractService({
      ocr: { bin: path.join(tmpdir(), 'ih-missing-ocr-bin', 'tesseract.exe') },
      pool: { size: 1 },
    });
    try {
      const error = await captureError(
        service.extractInstant({ buffer: pngWithMarker(1), filename: 'missing-engine.png' }),
      );
      expect(error.code).toBe('DEPENDENCY_UNAVAILABLE');
      expect(error.retryable).toBe(true);
      expect(error.details?.reason).toBe('worker_init_failed');
    } finally {
      await service.shutdown();
    }
  }, 30_000);
});
