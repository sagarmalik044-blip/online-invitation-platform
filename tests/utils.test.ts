import { afterEach, describe, expect, it } from 'vitest';
import {
  absoluteUrl,
  clamp,
  csvEscape,
  initials,
  safeJson,
  toCsv,
  truncate
} from '@/lib/utils';
import { formatPhone, guestStatusLabel, GUEST_SIDES } from '@/lib/guest-types';

const originalBaseUrl = process.env.NEXT_PUBLIC_BASE_URL;
const originalAppUrl = process.env.APP_URL;

afterEach(() => {
  if (originalBaseUrl === undefined) delete process.env.NEXT_PUBLIC_BASE_URL;
  else process.env.NEXT_PUBLIC_BASE_URL = originalBaseUrl;
  if (originalAppUrl === undefined) delete process.env.APP_URL;
  else process.env.APP_URL = originalAppUrl;
});

describe('general utilities', () => {
  it('builds absolute URLs and normalises slashes', () => {
    process.env.NEXT_PUBLIC_BASE_URL = 'https://katha.events/';
    expect(absoluteUrl('/i/aarav')).toBe('https://katha.events/i/aarav');
    expect(absoluteUrl('pricing')).toBe('https://katha.events/pricing');
    expect(absoluteUrl()).toBe('https://katha.events/');
  });

  it('falls back to APP_URL when the public base URL is absent', () => {
    delete process.env.NEXT_PUBLIC_BASE_URL;
    process.env.APP_URL = 'https://staging.katha.events';
    expect(absoluteUrl('/faq')).toBe('https://staging.katha.events/faq');
  });

  it('escapes CSV cells with commas, quotes and newlines', () => {
    expect(csvEscape('plain')).toBe('plain');
    expect(csvEscape('Meher, Aarav')).toBe('"Meher, Aarav"');
    expect(csvEscape('She said "yes"')).toBe('"She said ""yes"""');
    expect(csvEscape('line one\nline two')).toBe('"line one\nline two"');
    expect(csvEscape(null)).toBe('');
  });

  it('exports a stable CSV table', () => {
    const csv = toCsv([
      { name: 'Rohan', meal: 'Vegetarian' },
      { name: 'Farah, Zoya', meal: 'Non-vegetarian' }
    ]);
    expect(csv).toBe(
      'name,meal\r\nRohan,Vegetarian\r\n"Farah, Zoya",Non-vegetarian'
    );
    expect(toCsv([])).toBe('');
  });

  it('parses safe JSON with a fallback', () => {
    expect(safeJson<string[]>('["Mehndi","Sangeet"]', [])).toEqual(['Mehndi', 'Sangeet']);
    expect(safeJson('not json', { safe: true })).toEqual({ safe: true });
    expect(safeJson(null, [])).toEqual([]);
  });

  it('formats names and clamps values', () => {
    expect(initials('Aarav Khanna')).toBe('AK');
    expect(initials('  meher ')).toBe('M');
    expect(initials('')).toBe('');
    expect(clamp(5, 1, 3)).toBe(3);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(truncate('Every celebration has a story.', 20)).toBe('Every celebration h…');
    expect(truncate('short', 20)).toBe('short');
  });
});

describe('guest display helpers', () => {
  it('labels every guest status', () => {
    expect(guestStatusLabel('ATTENDING')).toBe('Attending');
    expect(guestStatusLabel('PENDING')).toBe('Invited');
    expect(guestStatusLabel('SOMETHING_ELSE')).toBe('SOMETHING_ELSE');
  });

  it('formats Indian phone numbers for display', () => {
    expect(formatPhone('+919820045678')).toBe('+91 98200 45678');
    expect(formatPhone('9820045678')).toBe('98200 45678');
    expect(formatPhone(null)).toBe('');
  });

  it('exposes a complete set of guest sides', () => {
    expect(GUEST_SIDES.map((side) => side.value)).toEqual([
      'FAMILY',
      'FRIENDS',
      'BRIDE',
      'GROOM',
      'WORK',
      'OTHER'
    ]);
  });
});
