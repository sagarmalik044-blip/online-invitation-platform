/**
 * PDF path: text layer first (pdfjs-dist), rasterise + OCR fallback per page.
 *
 * A page with enough text-layer characters is used directly (no OCR call); a page with
 * no usable text layer is rasterised with `pdftoppm` (poppler, external binary from the
 * deployment image — configured in `pdf.raster.bin`) and handed to the OCR pool.
 */
import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { AppError } from '../../kernel/result.ts';
import type { ExtractionConfig } from './config.ts';
import { subprocessEnv } from './env.ts';
import { engineUnavailable, validationFailed } from './errors.ts';
import type { GeometryItem } from './geometry.ts';

export interface OpenedPdf {
  readonly doc: PDFDocumentProxy;
  readonly version: string;
  /** Releases pdf.js resources (loading task destroy). Safe to call in a finally. */
  readonly destroy: () => Promise<void>;
}

export interface PdfTextPage {
  readonly items: readonly GeometryItem[];
  readonly chars: number;
}

/** Open a PDF from bytes with pdf.js. A broken/truncated file becomes VALIDATION_FAILED. */
export async function openPdf(buffer: Uint8Array): Promise<OpenedPdf> {
  let pdfjs: typeof import('pdfjs-dist/legacy/build/pdf.mjs');
  try {
    pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  } catch (error) {
    throw engineUnavailable('The PDF reader is unavailable.', {
      details: { reason: 'pdfjs_unavailable' },
      cause: error,
    });
  }
  // Copy the bytes: pdf.js may transfer/detach the buffer it is given, and the caller's
  // buffer must stay reusable (idempotent retry on the same input).
  const data = new Uint8Array(buffer);
  try {
    const task = pdfjs.getDocument({ data, useSystemFonts: true, disableFontFace: true });
    const doc = await task.promise;
    return { doc, version: pdfjs.version, destroy: () => task.destroy() };
  } catch (error) {
    throw validationFailed('The PDF file could not be read.', { reason: 'invalid_pdf' }, error);
  }
}

/** Extracted text-layer words with top-down coordinates (so line order is page order). */
export async function extractTextLayerPage(
  page: PDFPageProxy,
  config: ExtractionConfig,
): Promise<PdfTextPage> {
  const spec = config.pdf.textLayer;
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const items: GeometryItem[] = [];
  let chars = 0;
  for (const it of content.items) {
    if (!('str' in it)) continue;
    const raw = typeof it.str === 'string' ? it.str : '';
    const text = raw.trim();
    if (text.length === 0) continue;
    const transform = it.transform;
    if (!Array.isArray(transform) || transform.length < 6) continue;
    const c = Number(transform[2]);
    const d = Number(transform[3]);
    const e = Number(transform[4]);
    const f = Number(transform[5]);
    if (![c, d, e, f].every(Number.isFinite)) continue;
    const fontHeight = Math.hypot(c, d) || Number(it.height) || spec.fallbackFontHeightPx;
    const width = Number(it.width) || text.length * fontHeight * spec.widthFallbackFactor;
    items.push({
      text,
      x0: e,
      y0: viewport.height - (f + fontHeight),
      x1: e + width,
      y1: viewport.height - f,
      conf: 1,
    });
    chars += text.length;
  }
  return { items, chars };
}

function runPdftoppm(config: ExtractionConfig, args: readonly string[]): Promise<void> {
  const timeoutMs = config.timeouts.pdfRasterMs;
  const env = subprocessEnv(config.subprocess.envAllowList);
  return new Promise((resolve, reject) => {
    execFile(
      config.pdf.raster.bin,
      [...args],
      {
        timeout: timeoutMs,
        windowsHide: true,
        maxBuffer: config.pdf.raster.maxBufferBytes,
        env,
      },
      (error) => {
        if (error === null) {
          resolve();
          return;
        }
        const err = error as NodeJS.ErrnoException & { killed?: boolean; code?: string | number };
        if (err.code === 'ENOENT') {
          reject(
            engineUnavailable('The PDF rasteriser is not installed.', {
              details: { reason: 'rasteriser_missing' },
              cause: error,
            }),
          );
          return;
        }
        if (err.killed === true) {
          reject(
            engineUnavailable('The PDF rasteriser timed out.', {
              timedOut: true,
              details: { reason: 'raster_timeout' },
              cause: error,
            }),
          );
          return;
        }
        reject(
          validationFailed(
            'The PDF page could not be rasterised.',
            { reason: 'raster_failed', exitCode: typeof err.code === 'number' ? err.code : null },
            error,
          ),
        );
      },
    );
  });
}

/**
 * Rasterise one PDF page to a PNG inside the request's temp dir. Returns the PNG path.
 * `outBase` must be unique to this request page; the output file is `<outBase>.png`.
 */
export async function rasterisePdfPage(
  pdfPath: string,
  pageNumber: number,
  outBase: string,
  config: ExtractionConfig,
): Promise<string> {
  const raster = config.pdf.raster;
  await runPdftoppm(config, [
    '-r',
    String(raster.dpi),
    '-f',
    String(pageNumber),
    '-l',
    String(pageNumber),
    '-png',
    '-singlefile',
    pdfPath,
    outBase,
  ]);
  const pngPath = `${outBase}.png`;
  try {
    const info = await stat(pngPath);
    if (!info.isFile() || info.size === 0) {
      throw engineUnavailable('The PDF rasteriser produced no image.', {
        details: { reason: 'raster_output_missing' },
      });
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw engineUnavailable('The PDF rasteriser produced no image.', {
      details: { reason: 'raster_output_missing' },
      cause: error,
    });
  }
  return pngPath;
}
