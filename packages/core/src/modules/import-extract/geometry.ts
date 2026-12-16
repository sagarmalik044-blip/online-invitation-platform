/**
 * Skew-aware line geometry: word/line boxes in, ordered text lines out.
 *
 * Ported from the OCR-SPIKE-1 rules pipeline (`tests/spikes/ocr/scripts/pipeline/lib.mjs`)
 * with every factor and limit moved into `config.geometry` (R-1). No OCR here; works for
 * Tesseract word boxes (source 'image') and pdf.js text items (source 'text_layer').
 */
import type { ExtractionConfig } from './config.ts';

export interface GeometryItem {
  readonly text: string;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly conf: number;
}

export interface TextLine {
  readonly text: string;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly conf: number;
}

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/**
 * Estimate the row slope k (dy/dx) from horizontally adjacent boxes: for each box, pair
 * it with a nearby box to its right whose vertical offset fits a small rotation, and take
 * the median slope. A screenshot with right-hand timestamps cannot fool it because
 * aligned rows give slope 0.
 */
export function estimateSkew(
  items: readonly GeometryItem[],
  height: number,
  config: ExtractionConfig,
): number {
  const skew = config.geometry.skew;
  const byX = [...items].sort((a, b) => a.x0 - b.x0);
  const slopes: number[] = [];
  for (let i = 0; i < byX.length; i += 1) {
    const a = byX[i];
    if (a === undefined) continue;
    const axc = (a.x0 + a.x1) / 2;
    const ayc = (a.y0 + a.y1) / 2;
    let best: { gap: number; slope: number } | null = null;
    for (let j = 0; j < byX.length; j += 1) {
      if (j === i) continue;
      const b = byX[j];
      if (b === undefined) continue;
      if (b.x0 < a.x1 - skew.overlapSlackPx) continue; // must start to the right of a
      const dx = (b.x0 + b.x1) / 2 - axc;
      if (dx < height * skew.minPairHorizontalGapFactor) continue;
      const dy = (b.y0 + b.y1) / 2 - ayc;
      if (Math.abs(dy) > skew.dySlackDxFactor * dx + height * skew.dySlackHeightFactor) continue;
      const gap = b.x0 - a.x1;
      if (best === null || gap < best.gap) best = { gap, slope: dy / dx };
    }
    if (best !== null) slopes.push(best.slope);
  }
  if (slopes.length < skew.minPairs) return 0;
  slopes.sort((x, y) => x - y);
  const med = slopes[Math.floor(slopes.length / 2)] ?? 0;
  if (Math.abs(med) < skew.deadbandSlope) return 0;
  return Math.max(-skew.maxAbsSlope, Math.min(skew.maxAbsSlope, med));
}

interface CleanItem {
  readonly text: string;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly conf: number;
}

/**
 * Shear y by the estimated slope, cluster boxes into lines by vertical proximity, and
 * join each line left to right. Lines come back in page order (top to bottom).
 */
export function itemsToLines(
  rawItems: readonly unknown[],
  options: { readonly source: 'image' | 'text_layer' },
  config: ExtractionConfig,
): TextLine[] {
  const clean: CleanItem[] = [];
  for (const raw of rawItems) {
    if (raw === null || typeof raw !== 'object') continue;
    const it = raw as Record<string, unknown>;
    if (typeof it.text !== 'string') continue;
    const text = it.text.trim();
    if (text.length === 0) continue;
    const x0 = Number(it.x0);
    const y0 = Number(it.y0);
    const x1 = Number(it.x1);
    const y1 = Number(it.y1);
    const rawConf = it.conf;
    const conf = rawConf === null || rawConf === undefined ? 1 : Number(rawConf);
    if (![x0, y0, x1, y1].every(Number.isFinite) || x1 <= x0 || y1 <= y0) continue;
    if (!Number.isFinite(conf)) continue;
    clean.push({ text, x0, y0, x1, y1, conf });
  }
  if (clean.length === 0) return [];

  const height = median(clean.map((it) => it.y1 - it.y0)) || config.geometry.defaultLineHeightPx;
  const slope = options.source === 'text_layer' ? 0 : estimateSkew(clean, height, config);
  const tolerance = height * config.geometry.clustering.lineToleranceHeightFactor;

  const points = clean.map((it) => {
    const xc = (it.x0 + it.x1) / 2;
    const yc = (it.y0 + it.y1) / 2;
    return { it, yp: yc - slope * xc };
  });
  points.sort((a, b) => a.yp - b.yp);

  interface Cluster {
    sum: number;
    n: number;
    items: CleanItem[];
  }
  const clusters: Cluster[] = [];
  for (const point of points) {
    const last = clusters[clusters.length - 1];
    if (
      last !== undefined &&
      Math.abs(point.yp - last.sum / last.n) <=
        tolerance * config.geometry.clustering.clusterLinkFactor
    ) {
      last.items.push(point.it);
      last.sum += point.yp;
      last.n += 1;
    } else {
      clusters.push({ sum: point.yp, n: 1, items: [point.it] });
    }
  }

  return clusters.map((cluster) => {
    const parts = cluster.items.sort((a, b) => a.x0 - b.x0);
    const text = parts
      .map((part) => part.text)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      text,
      x0: Math.min(...parts.map((part) => part.x0)),
      y0: Math.min(...parts.map((part) => part.y0)),
      x1: Math.max(...parts.map((part) => part.x1)),
      y1: Math.max(...parts.map((part) => part.y1)),
      conf: parts.reduce((sum, part) => sum + part.conf, 0) / parts.length,
    };
  });
}
