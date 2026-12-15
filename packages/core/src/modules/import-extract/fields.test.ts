import { describe, expect, it } from 'vitest';
import { resolveExtractionConfig } from './config.ts';
import { compileRules, parseLine, toE164 } from './fields.ts';

const config = resolveExtractionConfig();
const rules = compileRules(config);

const e164 = (tenDigits: string): string => `+91${tenDigits}`;

describe('phone normalisation (libphonenumber-js, IN → E.164)', () => {
  it('accepts the printed Indian mobile formats from the golden set', () => {
    expect(toE164('+91 90000 00001', config)).toBe(e164('9000000001'));
    expect(toE164('9000000002', config)).toBe(e164('9000000002'));
    expect(toE164('+91-90000-00003', config)).toBe(e164('9000000003'));
    expect(toE164('090000 00004', config)).toBe(e164('9000000004'));
    expect(toE164('90000 00005', config)).toBe(e164('9000000005'));
    expect(toE164('90000-00009', config)).toBe(e164('9000000009'));
  });

  it('rejects numbers that are not valid Indian mobiles', () => {
    expect(toE164('12345', config)).toBeNull();
    expect(toE164('999', config)).toBeNull();
    expect(toE164('', config)).toBeNull();
  });

  it('is driven by config: another country code / length changes the result', () => {
    const custom = resolveExtractionConfig({
      phone: { country: 'US', countryCode: '1', nationalLength: 10, trunkPrefix: '1' },
    });
    expect(toE164('6502530000', custom)).toBe('+16502530000');
  });
});

describe('line → fields rules', () => {
  it('parses name, phone and parenthesised persons', () => {
    const row = parseLine('Aarav Mehta +91 90000 00001 (2)', config, rules);
    expect(row).not.toBeNull();
    expect(row?.name).toBe('Aarav Mehta');
    expect(row?.phoneE164).toBe(e164('9000000001'));
    expect(row?.persons).toBe(2);
  });

  it('strips serial numbers, bullets and trailing separators from the name', () => {
    const row = parseLine('12. Sunita Sharma - 9000000002 - 4', config, rules);
    expect(row?.name).toBe('Sunita Sharma');
    expect(row?.phoneE164).toBe(e164('9000000002'));
    expect(row?.persons).toBe(4);
  });

  it('reads a trailing persons count and ignores a WhatsApp timestamp after it', () => {
    const row = parseLine('Shalini Iyer +91 90000 00042 (4) 10:42', config, rules);
    expect(row?.name).toBe('Shalini Iyer');
    expect(row?.persons).toBe(4);
    const trailing = parseLine('3) Rohan Kapoor +91-90000-00003 - 1', config, rules);
    expect(trailing?.name).toBe('Rohan Kapoor');
    expect(trailing?.persons).toBe(1);
  });

  it('parses Devanagari names', () => {
    const row = parseLine('आरव शर्मा 9000000007 (2)', config, rules);
    expect(row?.name).toBe('आरव शर्मा');
    expect(row?.phoneE164).toBe(e164('9000000007'));
    expect(row?.persons).toBe(2);
  });

  it('ignores header lines and lines without a phone-like run', () => {
    expect(parseLine('Name Phone Persons', config, rules)).toBeNull();
    expect(parseLine('Guests coming soon', config, rules)).toBeNull();
    expect(parseLine('', config, rules)).toBeNull();
  });

  it('rejects a name that contains digits or is a header word', () => {
    const row = parseLine('Table 4 9000000006 (1)', config, rules);
    expect(row?.name).toBeNull();
    expect(row?.phoneE164).toBe(e164('9000000006'));
    const header = parseLine('Phone 9000000008', config, rules);
    expect(header?.name).toBeNull();
  });

  it('keeps a garbled phone as a row with phoneE164 null (wrong value, not a silent miss)', () => {
    const row = parseLine('41 40000 00061 2', config, rules);
    expect(row).not.toBeNull();
    expect(row?.phoneE164).toBeNull();
    expect(row?.phoneRaw.replace(/\D/g, '').length).toBeGreaterThanOrEqual(8);
  });

  it('rejects a persons count outside the configured bounds', () => {
    const row = parseLine('Neha Joshi 9000000010 (250)', config, rules);
    expect(row?.persons).toBeNull();
    const ok = parseLine('Neha Joshi 9000000010 (3)', config, rules);
    expect(ok?.persons).toBe(3);
  });
});
