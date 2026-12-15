import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppError } from '../../kernel/result.ts';
import type { ExtractionResult } from './contracts.ts';
import type { ImportExtractService } from './service.ts';
import { createImportExtractService } from './service.ts';
import { loadGoldenSamples, localToolOverrides, type GoldenSample } from './test-support.ts';

async function captureError(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
    throw new TypeError('expected the promise to reject');
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
}

describe('crash safety on truncated / corrupt files (real PDF reader + OCR worker)', () => {
  let service: ImportExtractService;
  let samples: GoldenSample[];

  beforeAll(async () => {
    samples = loadGoldenSamples();
    service = createImportExtractService(
      localToolOverrides({
        pool: { size: 1 },
        timeouts: { requestMs: 30_000, ocrJobMs: 15_000 },
      }),
    );
    await service.warmup();
  }, 120_000);

  afterAll(async () => {
    await service.shutdown();
  });

  function sampleFor(key: string): GoldenSample {
    const sample = samples.find((entry) => entry.key === key);
    if (sample === undefined) throw new TypeError(`missing sample ${key}`);
    return sample;
  }

  it('truncated PDF fails with a clean non-retryable VALIDATION_FAILED', async () => {
    const pdf = sampleFor('a_typed_pdf').buffer;
    const truncated = pdf.subarray(0, Math.floor(pdf.length * 0.5));
    const startedAt = performance.now();
    const error = await captureError(
      service.extractInstant({ buffer: truncated, filename: 'truncated.pdf' }),
    );
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(error.retryable).toBe(false);
    expect(performance.now() - startedAt).toBeLessThan(10_000);
  }, 30_000);

  it('truncated JPEG fails cleanly and does not poison the worker', async () => {
    const jpg = sampleFor('c_printed_photo').buffer;
    const truncated = jpg.subarray(0, 120);
    const startedAt = performance.now();
    const error = await captureError(
      service.extractInstant({ buffer: truncated, filename: 'truncated.jpg' }),
    );
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(error.retryable).toBe(false);
    expect(performance.now() - startedAt).toBeLessThan(15_000);
  }, 60_000);

  it('a corrupt PNG (valid signature, broken body) fails cleanly', async () => {
    const corrupt = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const error = await captureError(
      service.extractInstant({ buffer: corrupt, filename: 'corrupt.png' }),
    );
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(error.retryable).toBe(false);
  }, 60_000);

  it('an all-zero JPEG-signature file does not crash or hang the request', async () => {
    const zeros = new Uint8Array(64);
    zeros.set([0xff, 0xd8, 0xff], 0);
    let outcome: 'resolved' | 'rejected' = 'resolved';
    let result: ExtractionResult | null = null;
    try {
      result = await service.extractInstant({ buffer: zeros, filename: 'empty-body.jpg' });
    } catch (error) {
      outcome = 'rejected';
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe('VALIDATION_FAILED');
    }
    if (outcome === 'resolved') {
      // A readable-but-empty result is also acceptable: it must demand host review.
      expect(result?.rows.length).toBe(0);
      expect(result?.needsReview).toBe(true);
    }
  }, 60_000);

  it('a real request still succeeds after the corrupt files (pool healthy)', async () => {
    const sample = sampleFor('d_whatsapp');
    const startedAt = performance.now();
    const result = await service.extractInstant({
      buffer: sample.buffer,
      filename: sample.file,
    });
    expect(result.rows).toHaveLength(12);
    expect(result.counts.validPhones).toBe(12);
    expect(result.documentClass).toBe('ocr');
    expect(performance.now() - startedAt).toBeLessThan(20_000);
  }, 60_000);
});
