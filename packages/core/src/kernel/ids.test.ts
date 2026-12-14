import { describe, expect, it } from 'vitest';
import { FixedClock } from './clock.ts';
import { createIdGenerator, isUuidV7, uuidv7Timestamp } from './ids.ts';

const EPOCH_MS = Date.UTC(2026, 11, 9, 10, 0, 0); // 2026-12-09T10:00:00Z

function fixedGenerator(): ReturnType<typeof createIdGenerator> {
  return createIdGenerator(new FixedClock(new Date(EPOCH_MS)));
}

describe('uuidv7 ids', () => {
  it('emits canonical version-7 UUIDs (RFC 9562)', () => {
    const id = fixedGenerator().uuidv7();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(isUuidV7(id)).toBe(true);
    expect(id[14]).toBe('7'); // version nibble
    expect(['8', '9', 'a', 'b']).toContain(id[19]); // variant bits 0b10
  });

  it('encodes the clock instant in the first 48 bits', () => {
    const id = fixedGenerator().uuidv7();
    expect(uuidv7Timestamp(id)).toBe(EPOCH_MS);
  });

  it('sorts strictly in creation order even on a frozen clock (sequence counter)', () => {
    const generator = fixedGenerator();
    const ids: string[] = [];
    for (let index = 0; index < 5_000; index += 1) {
      ids.push(generator.uuidv7());
    }

    expect(new Set(ids).size).toBe(ids.length);
    for (let index = 1; index < ids.length; index += 1) {
      expect(ids[index - 1]! < ids[index]!).toBe(true);
    }
  });

  it('keeps ordering across a 12-bit sequence overflow', () => {
    // 4,096 ids exhaust rand_a; the generator must bump the timestamp, not repeat.
    const generator = fixedGenerator();
    const ids = Array.from({ length: 5_000 }, () => generator.uuidv7());
    const sorted = [...ids].sort();
    expect(sorted).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps ordering when the clock stands still or moves backwards', () => {
    const clock = new FixedClock(new Date(EPOCH_MS));
    const generator = createIdGenerator(clock);
    const first = generator.uuidv7();

    clock.set(new Date(EPOCH_MS - 60_000)); // clock skew
    const second = generator.uuidv7();

    expect(first < second).toBe(true);
    expect(uuidv7Timestamp(second)).toBe(EPOCH_MS); // never rewinds the embedded time
  });

  it('advances the embedded timestamp with an advancing clock', () => {
    const clock = new FixedClock(new Date(EPOCH_MS));
    const generator = createIdGenerator(clock);
    const ids: string[] = [];
    for (let index = 0; index < 10; index += 1) {
      clock.set(new Date(EPOCH_MS + index * 1_000));
      ids.push(generator.uuidv7());
    }
    expect(ids.map((id) => uuidv7Timestamp(id))).toEqual(
      Array.from({ length: 10 }, (_, index) => EPOCH_MS + index * 1_000),
    );
  });

  it('uses the injected random source, never Math.random()', () => {
    let calls = 0;
    const generator = createIdGenerator(new FixedClock(new Date(EPOCH_MS)), (length) => {
      calls += 1;
      expect(length).toBe(8);
      return new Uint8Array(length); // all-zero tail
    });
    const first = generator.uuidv7();
    const second = generator.uuidv7();
    expect(calls).toBe(2);
    expect(first === second).toBe(false);
    expect(first.slice(0, 13)).toBe(second.slice(0, 13)); // same ms, different sequence
  });

  it('rejects non-UUIDv7 input when decoding a timestamp', () => {
    expect(isUuidV7('00000000-0000-4000-8000-000000000000')).toBe(false);
    expect(() => uuidv7Timestamp('not-an-id')).toThrow(TypeError);
  });
});
