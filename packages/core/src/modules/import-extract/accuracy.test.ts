import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AppError } from '../../kernel/result.ts';
import type { ExtractStreamEvent, ExtractedRow, ExtractionResult } from './contracts.ts';
import type { ImportExtractService } from './service.ts';
import { createImportExtractService } from './service.ts';
import type { GoldenGroundTruth, GoldenSample } from './test-support.ts';
import { loadGoldenSamples, localToolOverrides } from './test-support.ts';

/** OD-34: required-field accuracy must be at least 98 % before any AI fallback is proposed. */
const OD34_GATE_PCT = 98;

interface FieldStats {
  total: number;
  attempts: number;
  correct: number;
  wrong: number;
  missed: number;
  wrongValues: { gt: string; got: string }[];
}

interface Evaluation {
  stats: Record<'name' | 'phone' | 'persons', FieldStats>;
  coreAccuracyPct: number;
  nameAccuracyPct: number;
  phoneAccuracyPct: number;
  personsAccuracyPct: number;
  extraRows: number;
  expectedRows: number;
}

function normalizeName(value: string | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .normalize('NFC')
    .replace(/[\u2018\u2019\u201C\u201D]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:!?|/\\\-–—]+/, '')
    .replace(/[\s.,;:!?|/\\\-–—]+$/, '')
    .toLowerCase()
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = cur[j] ?? 0;
  }
  return prev[b.length] ?? 0;
}

function nameSimilarity(a: string | null, b: string): number {
  const x = normalizeName(a);
  const y = normalizeName(b);
  if (x.length === 0 || y.length === 0) return 0;
  const d = levenshtein(x, y);
  return 1 - d / Math.max(x.length, y.length);
}

/** The OCR-SPIKE-1 greedy 1:1 row match and per-field tally, ported unchanged. */
function evaluate(extracted: readonly ExtractedRow[], gt: GoldenGroundTruth): Evaluation {
  const rows = gt.rows;
  const empty = (): FieldStats => ({
    total: 0,
    attempts: 0,
    correct: 0,
    wrong: 0,
    missed: 0,
    wrongValues: [],
  });
  const stats: Record<'name' | 'phone' | 'persons', FieldStats> = {
    name: empty(),
    phone: empty(),
    persons: empty(),
  };
  const pairs: { gi: number; ej: number; sc: number }[] = [];
  for (let gi = 0; gi < rows.length; gi += 1) {
    for (let ej = 0; ej < extracted.length; ej += 1) {
      const g = rows[gi];
      const e = extracted[ej];
      if (g === undefined || e === undefined) continue;
      let sc = 0;
      if (e.phoneE164 !== null && e.phoneE164 === g.phone_e164) sc += 100;
      if (normalizeName(e.name).length > 0 && normalizeName(e.name) === normalizeName(g.name))
        sc += 60;
      const sim = nameSimilarity(e.name, g.name);
      if (sim >= 0.5) sc += sim * 30;
      if (g.persons !== null && e.persons === g.persons) sc += 5;
      sc += Math.max(0, 3 - Math.abs(gi - ej) * 0.5);
      pairs.push({ gi, ej, sc });
    }
  }
  pairs.sort((a, b) => b.sc - a.sc || a.gi - b.gi || a.ej - b.ej);
  const usedG = new Set<number>();
  const usedE = new Set<number>();
  const match = new Map<number, number>();
  for (const pair of pairs) {
    if (pair.sc < 12) continue;
    if (usedG.has(pair.gi) || usedE.has(pair.ej)) continue;
    usedG.add(pair.gi);
    usedE.add(pair.ej);
    match.set(pair.gi, pair.ej);
  }
  let extraRows = 0;
  for (let ej = 0; ej < extracted.length; ej += 1) {
    if (!usedE.has(ej)) extraRows += 1;
  }
  for (let gi = 0; gi < rows.length; gi += 1) {
    const g = rows[gi];
    if (g === undefined) continue;
    const ej = match.get(gi);
    const e = ej === undefined ? undefined : extracted[ej];
    // name
    stats.name.total += 1;
    if (e === undefined || e.name === null) {
      stats.name.missed += 1;
    } else {
      stats.name.attempts += 1;
      if (normalizeName(e.name) === normalizeName(g.name)) stats.name.correct += 1;
      else {
        stats.name.wrong += 1;
        stats.name.wrongValues.push({ gt: g.name, got: e.name });
      }
    }
    // phone
    stats.phone.total += 1;
    if (e === undefined || e.phoneE164 === null) {
      stats.phone.missed += 1;
    } else {
      stats.phone.attempts += 1;
      if (e.phoneE164 === g.phone_e164) stats.phone.correct += 1;
      else {
        stats.phone.wrong += 1;
        stats.phone.wrongValues.push({ gt: g.phone_e164, got: e.phoneE164 });
      }
    }
    // persons (optional, reported)
    if (g.persons !== null) {
      stats.persons.total += 1;
      if (e === undefined || e.persons === null) {
        stats.persons.missed += 1;
      } else {
        stats.persons.attempts += 1;
        if (e.persons === g.persons) stats.persons.correct += 1;
        else {
          stats.persons.wrong += 1;
          stats.persons.wrongValues.push({ gt: String(g.persons), got: String(e.persons) });
        }
      }
    }
  }
  const pct = (correct: number, total: number): number =>
    total === 0 ? 0 : Math.round(((100 * correct) / total) * 100) / 100;
  return {
    stats,
    coreAccuracyPct: pct(
      stats.name.correct + stats.phone.correct,
      stats.name.total + stats.phone.total,
    ),
    nameAccuracyPct: pct(stats.name.correct, stats.name.total),
    phoneAccuracyPct: pct(stats.phone.correct, stats.phone.total),
    personsAccuracyPct: pct(stats.persons.correct, stats.persons.total),
    extraRows,
    expectedRows: rows.length,
  };
}

describe('golden set — OD-34 98 % gate on the required fields (classes a–e)', () => {
  let service: ImportExtractService;
  let samples: GoldenSample[];
  let results: Map<string, ExtractionResult>;
  let evaluations: Map<string, Evaluation>;

  beforeAll(async () => {
    samples = loadGoldenSamples();
    service = createImportExtractService(
      localToolOverrides({
        pool: { size: 3 },
        // Accuracy is not a latency check: give queued requests room on a loaded machine.
        timeouts: { poolAcquireMs: 180_000, requestMs: 180_000 },
      }),
    );
    await service.warmup();
    const entries = await Promise.all(
      samples.map(async (sample) => {
        const result = await service.extractInstant({
          buffer: sample.buffer,
          filename: sample.file,
        });
        return [sample.key, result] as const;
      }),
    );
    results = new Map(entries);
    evaluations = new Map();
    for (const sample of samples) {
      const result = results.get(sample.key);
      if (result === undefined) throw new TypeError(`missing result for ${sample.key}`);
      evaluations.set(sample.key, evaluate(result.rows, sample.gt));
    }
  }, 240_000);

  afterAll(async () => {
    await service.shutdown();
  });

  it('a–e meet the 98 % required-field gate (name + phone, persons reported)', () => {
    const nonHandwritten = samples.filter((sample) => !sample.key.startsWith('f_'));
    expect(nonHandwritten.map((sample) => sample.key)).toEqual([
      'a_typed_pdf',
      'b_scanned_pdf',
      'c_printed_photo',
      'd_whatsapp',
      'e_hinglish_devanagari',
    ]);

    let nameCorrect = 0;
    let nameTotal = 0;
    let phoneCorrect = 0;
    let phoneTotal = 0;
    let personsCorrect = 0;
    let personsTotal = 0;
    let extraRows = 0;

    for (const sample of nonHandwritten) {
      const evaluation = evaluations.get(sample.key);
      if (evaluation === undefined) throw new TypeError(`no evaluation for ${sample.key}`);
      nameCorrect += evaluation.stats.name.correct;
      nameTotal += evaluation.stats.name.total;
      phoneCorrect += evaluation.stats.phone.correct;
      phoneTotal += evaluation.stats.phone.total;
      personsCorrect += evaluation.stats.persons.correct;
      personsTotal += evaluation.stats.persons.total;
      extraRows += evaluation.extraRows;

      const result = results.get(sample.key);
      expect(result).toBeDefined();
      expect(result?.documentClass).not.toBe('handwritten_suspected');
      if (sample.key === 'a_typed_pdf') {
        expect(result?.documentClass).toBe('text_layer_pdf');
        expect(result?.counts.ocrPages).toBe(0);
      } else {
        expect(result?.documentClass).toBe('ocr');
        expect(result?.counts.ocrPages).toBeGreaterThan(0);
      }
    }

    const pct = (correct: number, total: number): number =>
      total === 0 ? 0 : Math.round(((100 * correct) / total) * 100) / 100;
    const combinedPct = pct(nameCorrect + phoneCorrect, nameTotal + phoneTotal);
    const namePct = pct(nameCorrect, nameTotal);
    const phonePct = pct(phoneCorrect, phoneTotal);
    const personsPct = pct(personsCorrect, personsTotal);
    // Traceable output (OD-34 point 4): the measured numbers appear in the test log.
    console.log(
      `[import-extract] golden a–e: combined ${combinedPct}% (${nameCorrect + phoneCorrect}/${nameTotal + phoneTotal}), ` +
        `name ${namePct}% (${nameCorrect}/${nameTotal}), phone ${phonePct}% (${phoneCorrect}/${phoneTotal}), ` +
        `persons ${personsPct}% (${personsCorrect}/${personsTotal}), extra rows ${extraRows}`,
    );

    expect(combinedPct).toBeGreaterThanOrEqual(OD34_GATE_PCT);
    expect(namePct).toBeGreaterThanOrEqual(OD34_GATE_PCT);
    expect(phonePct).toBeGreaterThanOrEqual(OD34_GATE_PCT);
    // Persons is an optional field in the golden ground truth; kept as a regression guard.
    expect(personsPct).toBeGreaterThanOrEqual(OD34_GATE_PCT);
  });

  it('f (handwritten-class) is flagged needsReview on every row — no auto-extract', () => {
    const sample = samples.find((entry) => entry.key === 'f_handwritten');
    const result = results.get('f_handwritten');
    const evaluation = evaluations.get('f_handwritten');
    if (sample === undefined || result === undefined || evaluation === undefined) {
      throw new TypeError('missing handwritten sample result');
    }
    console.log(
      `[import-extract] golden f handwritten: flagged=${String(result.documentClass)}, rows=${result.rows.length}, ` +
        `measured core ${evaluation.coreAccuracyPct}% (expected below the gate — host review, not auto-extract)`,
    );
    expect(result.documentClass).toBe('handwritten_suspected');
    expect(result.needsReview).toBe(true);
    expect(result.issues).toContain('handwritten_suspected');
    expect(result.rows.length).toBeGreaterThan(0);
    for (const row of result.rows) {
      expect(row.needsReview).toBe(true);
      expect(row.issues).toContain('handwritten_suspected');
    }
    // The measured accuracy on f is expected to be well below the gate; the gate applies to a–e.
    expect(evaluation.coreAccuracyPct).toBeLessThan(OD34_GATE_PCT);
  });

  it('includes the text-layer path for the typed PDF and OCR for the scanned PDF', () => {
    const a = results.get('a_typed_pdf');
    const b = results.get('b_scanned_pdf');
    expect(a?.rows).toHaveLength(12);
    expect(a?.counts.textLayerPages).toBe(1);
    expect(a?.counts.ocrPages).toBe(0);
    expect(b?.rows).toHaveLength(12);
    expect(b?.counts.textLayerPages).toBe(0);
    expect(b?.counts.ocrPages).toBe(1);
  });

  it('is idempotent on retry: the same file returns the same rows and summary', async () => {
    const sample = samples.find((entry) => entry.key === 'c_printed_photo');
    if (sample === undefined) throw new TypeError('missing c sample');
    const first = results.get('c_printed_photo');
    const retry = await service.extractInstant({
      buffer: sample.buffer,
      filename: sample.file,
    });
    expect(retry.rows).toEqual(first?.rows);
    expect(retry.counts).toEqual(first?.counts);
    expect(retry.documentClass).toBe(first?.documentClass);
    expect(retry.needsReview).toBe(first?.needsReview);
  }, 120_000);

  it('streams rows then a complete summary, matching the instant result', async () => {
    const sample = samples.find((entry) => entry.key === 'a_typed_pdf');
    if (sample === undefined) throw new TypeError('missing a sample');
    const events: ExtractStreamEvent[] = [];
    for await (const event of service.extractStream({
      buffer: sample.buffer,
      filename: sample.file,
    })) {
      events.push(event);
    }
    const rowEvents = events.filter((event) => event.kind === 'row');
    const completeEvents = events.filter((event) => event.kind === 'complete');
    expect(rowEvents).toHaveLength(12);
    expect(completeEvents).toHaveLength(1);
    expect(events[events.length - 1]?.kind).toBe('complete');
    const streamedRows = rowEvents.map((event) => (event.kind === 'row' ? event.row : null));
    const instant = results.get('a_typed_pdf');
    expect(streamedRows).toEqual(instant?.rows ?? null);
  }, 60_000);
});

describe('warmup fail-closed on a missing tessdata directory (AUD3-07 #2)', () => {
  it('fails warmup loudly instead of booting a misconfigured deployment', async () => {
    const service = createImportExtractService(
      localToolOverrides({
        ocr: {
          tessdataDir: path.join(tmpdir(), 'ih-missing-tessdata-dir'),
          languages: ['eng'],
        },
        pool: { size: 1 },
      }),
    );
    try {
      let caught: unknown = null;
      try {
        await service.warmup();
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(AppError);
      const appError = caught as AppError;
      expect(appError.code).toBe('DEPENDENCY_UNAVAILABLE');
      expect(appError.retryable).toBe(true);
      expect(appError.details?.reason).toBe('worker_init_failed');
      expect(String(appError.details?.warmupError)).toContain('warm-up');
    } finally {
      await service.shutdown();
    }
  }, 60_000);
});
