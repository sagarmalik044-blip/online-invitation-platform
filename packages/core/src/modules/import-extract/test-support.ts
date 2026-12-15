/**
 * Local test/benchmark support for the import-extract module.
 *
 * Resolves the golden-set directory and the local OCR tool binaries. The product module
 * itself never guesses paths: its config (`ocr.bin`, `ocr.tessdataDir`, `pdf.raster.bin`)
 * is supplied by the deployment/settings wiring. Tests and the benchmark point that
 * config at the pinned tools installed on this machine:
 *   - Tesseract 5.4.0 + tessdata_best (all 7 launch packs; see docs/ai/IMPORT-EXTRACT.md)
 *   - poppler pdftoppm 24.04.0 (PDF rasteriser)
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DeepPartial, ExtractionConfig } from './config.ts';

export interface LocalToolPaths {
  readonly repoRoot: string;
  readonly goldenDir: string;
  readonly tesseractBin: string;
  readonly tessdataDir: string;
  readonly pdftoppmBin: string;
}

function firstExisting(candidates: readonly string[], what: string): string {
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new TypeError(
    `${what} not found. Looked at: ${candidates.join(', ')}. See docs/ai/IMPORT-EXTRACT.md for the deployment/tool setup.`,
  );
}

export function resolveLocalTools(): LocalToolPaths {
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(moduleDir, '../../../../..');
  const goldenDir = path.join(repoRoot, 'tests', 'golden', 'import-extract');
  const tesseractBin = firstExisting(
    [
      'C:/Program Files/Tesseract-OCR/tesseract.exe',
      '/usr/bin/tesseract',
      '/usr/local/bin/tesseract',
    ],
    'Tesseract binary',
  );
  // tessdata_best is the pack set the OCR-SPIKE-1 numbers were measured with. On this
  // machine the spike folder carries it; a deployment image installs the same files per
  // docs/ai/IMPORT-EXTRACT.md.
  const tessdataDir = firstExisting(
    [
      path.join(repoRoot, 'tests', 'spikes', 'ocr', 'tools', 'tessdata_best'),
      'C:/Program Files/Tesseract-OCR/tessdata_best',
      '/usr/share/tesseract-ocr/tessdata_best',
    ],
    'tessdata_best directory',
  );
  const pdftoppmBin = firstExisting(
    [
      'C:/Program Files/MiKTeX/miktex/bin/x64/pdftoppm.exe',
      '/usr/bin/pdftoppm',
      '/usr/local/bin/pdftoppm',
    ],
    'pdftoppm binary',
  );
  return { repoRoot, goldenDir, tesseractBin, tessdataDir, pdftoppmBin };
}

function mergeOverrides(
  base: DeepPartial<ExtractionConfig>,
  extra: DeepPartial<ExtractionConfig>,
): DeepPartial<ExtractionConfig> {
  const merged: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [key, value] of Object.entries(extra as Record<string, unknown>)) {
    const current = merged[key];
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      current !== null &&
      typeof current === 'object' &&
      !Array.isArray(current)
    ) {
      merged[key] = mergeOverrides(
        current as DeepPartial<ExtractionConfig>,
        value as DeepPartial<ExtractionConfig>,
      );
    } else {
      merged[key] = value;
    }
  }
  return merged as DeepPartial<ExtractionConfig>;
}

/** Config overrides that point the module at the local pinned tools. */
export function localToolOverrides(
  extra: DeepPartial<ExtractionConfig> = {},
): DeepPartial<ExtractionConfig> {
  const tools = resolveLocalTools();
  return mergeOverrides(
    {
      ocr: {
        bin: tools.tesseractBin,
        tessdataDir: tools.tessdataDir,
      },
      pdf: {
        raster: { bin: tools.pdftoppmBin },
      },
    },
    extra,
  );
}

export interface GoldenGroundTruthRow {
  readonly id: number;
  readonly name: string;
  readonly phone_e164: string;
  readonly phone_printed: string;
  readonly persons: number | null;
}

export interface GoldenGroundTruth {
  readonly sample: string;
  readonly file: string;
  readonly kind: string;
  readonly synthetic: boolean;
  readonly required_fields: readonly string[];
  readonly optional_fields: readonly string[];
  readonly language: string;
  readonly rows: readonly GoldenGroundTruthRow[];
}

export interface GoldenSample {
  readonly key: string;
  readonly file: string;
  readonly buffer: Buffer;
  readonly gt: GoldenGroundTruth;
  readonly required: readonly string[];
}

const SAMPLE_KEYS = [
  'a_typed_pdf',
  'b_scanned_pdf',
  'c_printed_photo',
  'd_whatsapp',
  'e_hinglish_devanagari',
  'f_handwritten',
] as const;

export function loadGoldenSamples(): GoldenSample[] {
  const tools = resolveLocalTools();
  return SAMPLE_KEYS.map((key) => {
    const gtPath = path.join(tools.goldenDir, `${key}.gt.json`);
    const gt = JSON.parse(readFileSync(gtPath, 'utf8')) as GoldenGroundTruth;
    const buffer = readFileSync(path.join(tools.goldenDir, gt.file));
    return { key, file: gt.file, buffer, gt, required: gt.required_fields };
  });
}

export function listGoldenFiles(): string[] {
  const tools = resolveLocalTools();
  return readdirSync(tools.goldenDir)
    .filter((name) => name.endsWith('.gt.json'))
    .sort();
}
