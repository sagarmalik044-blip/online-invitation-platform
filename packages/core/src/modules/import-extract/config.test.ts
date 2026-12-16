import { describe, expect, it } from 'vitest';
import { DEFAULT_EXTRACTION_CONFIG, resolveExtractionConfig } from './config.ts';
import { compileRules } from './fields.ts';

describe('import-extract configuration (R-1)', () => {
  it('ships a valid default config with every rule/threshold in data', () => {
    expect(DEFAULT_EXTRACTION_CONFIG.version).toBe(1);
    expect(DEFAULT_EXTRACTION_CONFIG.caps.maxBytes).toBeGreaterThan(0);
    expect(DEFAULT_EXTRACTION_CONFIG.caps.maxPages).toBeGreaterThan(0);
    expect(DEFAULT_EXTRACTION_CONFIG.caps.filenameMaxLength).toBeGreaterThan(0);
    expect(DEFAULT_EXTRACTION_CONFIG.caps.contentTypeMaxLength).toBeGreaterThan(0);
    expect(DEFAULT_EXTRACTION_CONFIG.timeouts.requestMs).toBeGreaterThan(0);
    expect(DEFAULT_EXTRACTION_CONFIG.pool.size).toBeGreaterThan(0);
    expect(DEFAULT_EXTRACTION_CONFIG.pool.recentSampleCap).toBeGreaterThan(0);
    expect(DEFAULT_EXTRACTION_CONFIG.pool.replacement.initialRetryMs).toBeGreaterThan(0);
    expect(DEFAULT_EXTRACTION_CONFIG.pool.replacement.maxRetryMs).toBeGreaterThan(0);
    expect(DEFAULT_EXTRACTION_CONFIG.pdf.raster.maxBufferBytes).toBeGreaterThan(0);
    expect(DEFAULT_EXTRACTION_CONFIG.ocr.errorMessageMaxChars).toBeGreaterThan(0);
    expect(DEFAULT_EXTRACTION_CONFIG.subprocess.envAllowList).toContain('PATH');
    expect(DEFAULT_EXTRACTION_CONFIG.phone.regex).toContain('(?<!');
    expect(DEFAULT_EXTRACTION_CONFIG.classification.handwritten.minValidPhoneRatio).toBeGreaterThan(
      0,
    );
    expect(() => compileRules(DEFAULT_EXTRACTION_CONFIG)).not.toThrow();
  });

  it('merges partial overrides without mutating the defaults', () => {
    const before = JSON.stringify(DEFAULT_EXTRACTION_CONFIG);
    const custom = resolveExtractionConfig({
      caps: { maxPages: 3 },
      pool: { size: 2 },
      ocr: { languages: ['eng'] },
    });
    expect(custom.caps.maxPages).toBe(3);
    expect(custom.caps.maxBytes).toBe(DEFAULT_EXTRACTION_CONFIG.caps.maxBytes);
    expect(custom.pool.size).toBe(2);
    expect(custom.pool.maxQueue).toBe(DEFAULT_EXTRACTION_CONFIG.pool.maxQueue);
    expect(custom.ocr.languages).toEqual(['eng']);
    expect(JSON.stringify(DEFAULT_EXTRACTION_CONFIG)).toBe(before);
  });

  it('fails closed on an invalid override', () => {
    expect(() => resolveExtractionConfig({ caps: { maxPages: 0 } })).toThrow(TypeError);
    expect(() => resolveExtractionConfig({ phone: { regex: '(' } })).not.toThrow();
    expect(() => compileRules(resolveExtractionConfig({ phone: { regex: '(' } }))).toThrow(
      TypeError,
    );
    expect(() => resolveExtractionConfig({ version: 2 as unknown as 1 })).toThrow(TypeError);
  });

  it('returns independent config objects (no shared mutable state)', () => {
    const a = resolveExtractionConfig({ caps: { maxPages: 5 } });
    const b = resolveExtractionConfig({ caps: { maxPages: 6 } });
    expect(a.caps.maxPages).toBe(5);
    expect(b.caps.maxPages).toBe(6);
    expect(Object.isFrozen(a)).toBe(true);
  });
});
