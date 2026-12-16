import { describe, expect, it } from 'vitest';
import { DEFAULT_PHONE_REGION, normalisePhoneToE164 } from './phone.ts';

/**
 * FR-GST-06 / ADR-011 §2 / ENDPOINT_CATALOGUE_R1 §7 line 126 — phone normalisation table.
 * The default region is IN; libphonenumber-js decides validity (never a model).
 * Synthetic numbers only.
 */
describe('normalisePhoneToE164 (FR-GST-06, default region IN)', () => {
  it('defaults to the IN region (MODULE_SPECS §11 config)', () => {
    expect(DEFAULT_PHONE_REGION).toBe('IN');
  });

  it.each([
    ['98765 43210', '+919876543210'],
    ['9876543210', '+919876543210'],
    ['09876543210', '+919876543210'],
    ['+91-9876543210', '+919876543210'],
    ['+91 98765 43210', '+919876543210'],
    ['91 9876543210', '+919876543210'],
    ['0091 98765 43210', '+919876543210'],
    [' 98765-43210 ', '+919876543210'],
    ['(98765) 43210', '+919876543210'],
  ])('normalises the Indian formats of %j to E.164', (raw, expected) => {
    expect(normalisePhoneToE164(raw)).toBe(expected);
  });

  it('honours an explicit international number typed with +', () => {
    expect(normalisePhoneToE164('+44 20 7946 0958')).toBe('+442079460958');
    expect(normalisePhoneToE164('+1 415 555 2671')).toBe('+14155552671');
  });

  it.each([
    '12345',
    '987654321',
    '+91 98765 4321',
    'abc',
    '',
    '   ',
    '+',
    '+91 00000 00000',
    '+91 98765 4321a',
    '++919876543210',
  ])('rejects %j', (raw) => {
    expect(normalisePhoneToE164(raw)).toBeNull();
  });

  it('a different default region only affects national formats', () => {
    expect(normalisePhoneToE164('9876543210', 'IN')).toBe('+919876543210');
    expect(normalisePhoneToE164('9876543210', 'GB')).toBeNull();
    expect(normalisePhoneToE164('+919876543210', 'GB')).toBe('+919876543210');
  });
});
