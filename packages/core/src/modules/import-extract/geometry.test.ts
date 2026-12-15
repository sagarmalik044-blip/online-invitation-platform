import { describe, expect, it } from 'vitest';
import { resolveExtractionConfig } from './config.ts';
import type { GeometryItem } from './geometry.ts';
import { estimateSkew, itemsToLines } from './geometry.ts';

const config = resolveExtractionConfig();

function box(text: string, x0: number, y0: number, w = 40, h = 18): GeometryItem {
  return { text, x0, y0, x1: x0 + w, y1: y0 + h, conf: 0.95 };
}

describe('skew-aware line geometry', () => {
  it('groups aligned boxes into lines and joins them left to right', () => {
    const items = [
      box('World', 60, 10),
      box('Hello', 10, 10),
      box('Second', 10, 50),
      box('Line', 70, 50),
    ];
    const lines = itemsToLines(items, { source: 'image' }, config);
    expect(lines.map((line) => line.text)).toEqual(['Hello World', 'Second Line']);
  });

  it('estimates the slope of rotated rows and keeps each rotated row as one line', () => {
    const k = 0.06;
    const items: GeometryItem[] = [];
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        const x = 40 + col * 120;
        const y = 100 + row * 60 + k * x;
        items.push(box(`r${row}c${col}`, x, y));
      }
    }
    const slope = estimateSkew(items, 18, config);
    expect(slope).toBeGreaterThan(0.04);
    expect(slope).toBeLessThan(0.08);
    const lines = itemsToLines(items, { source: 'image' }, config);
    expect(lines).toHaveLength(3);
    expect(lines[0]?.text).toBe('r0c0 r0c1 r0c2 r0c3');
    expect(lines[1]?.text).toBe('r1c0 r1c1 r1c2 r1c3');
  });

  it('treats a text layer as unskewed and ignores non-box noise', () => {
    const items = [
      box('Typed', 10, 10),
      box('Header', 80, 10),
      { text: '   ', x0: 0, y0: 0, x1: 10, y1: 10, conf: 1 },
      { text: 'bad', x0: 5, y0: 5, x1: 5, y1: 5, conf: 1 },
      null,
    ];
    const lines = itemsToLines(items, { source: 'text_layer' }, config);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.text).toBe('Typed Header');
    expect(lines[0]?.conf).toBe(0.95);
  });

  it('returns no lines for an empty input', () => {
    expect(itemsToLines([], { source: 'image' }, config)).toEqual([]);
  });
});
