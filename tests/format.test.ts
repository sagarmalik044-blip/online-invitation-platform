import { describe, expect, it } from 'vitest';
import {
  countdownParts,
  formatCurrency,
  formatDateRange,
  formatEventDate,
  formatEventTime,
  maskPhone,
  percent,
  plural,
  safeTimezone,
  toDateTimeLocal,
  zonedDateTimeToIso
} from '@/lib/format';

describe('timezone and date formatting', () => {
  it('converts an Indian wall-clock time to UTC', () => {
    expect(zonedDateTimeToIso('2026-12-14T19:00', 'Asia/Kolkata')).toBe('2026-12-14T13:30:00.000Z');
    expect(zonedDateTimeToIso('2027-01-01T00:00', 'Asia/Kolkata')).toBe('2026-12-31T18:30:00.000Z');
  });

  it('round-trips a UTC instant back to the event timezone', () => {
    expect(toDateTimeLocal('2026-12-14T13:30:00.000Z', 'Asia/Kolkata')).toBe('2026-12-14T19:00');
  });

  it('falls back to Asia/Kolkata for unknown timezones', () => {
    expect(safeTimezone('Not/AZone')).toBe('Asia/Kolkata');
    expect(safeTimezone(null)).toBe('Asia/Kolkata');
    expect(safeTimezone('Asia/Kolkata')).toBe('Asia/Kolkata');
  });

  it('formats event dates and times in the event timezone', () => {
    const date = '2026-12-14T13:30:00.000Z';
    expect(formatEventDate(date, 'Asia/Kolkata')).toContain('14 December 2026');
    expect(formatEventTime(date, 'Asia/Kolkata')).toMatch(/7:00\s?PM/i);
  });

  it('formats same-month, cross-month and cross-year ranges', () => {
    expect(
      formatDateRange('2026-12-14T13:30:00.000Z', '2026-12-15T16:00:00.000Z', 'Asia/Kolkata')
    ).toBe('14–15 December 2026');
    expect(
      formatDateRange('2026-12-31T13:30:00.000Z', '2027-01-01T16:00:00.000Z', 'Asia/Kolkata')
    ).toBe('31 December 2026 — 1 January 2027');
    expect(formatDateRange('2026-12-14T13:30:00.000Z', null, 'Asia/Kolkata')).toContain(
      '14 December 2026'
    );
  });

  it('rejects malformed local datetime strings', () => {
    expect(zonedDateTimeToIso('14/12/2026 7pm')).toBeNull();
    expect(zonedDateTimeToIso('')).toBeNull();
  });
});

describe('display helpers', () => {
  it('formats INR without paise noise', () => {
    expect(formatCurrency(199_900)).toContain('1,999');
    expect(formatCurrency(0)).toContain('0');
  });

  it('pluralises with Indian number formatting', () => {
    expect(plural(1, 'guest')).toBe('1 guest');
    expect(plural(2, 'guest')).toBe('2 guests');
    expect(plural(1_200, 'guest')).toBe('1,200 guests');
  });

  it('calculates safe percentages', () => {
    expect(percent(1, 4)).toBe(25);
    expect(percent(0, 0)).toBe(0);
    expect(percent(9, 3)).toBe(300);
  });

  it('counts down without going negative', () => {
    const now = new Date('2026-12-14T13:30:00.000Z');
    const target = new Date('2026-12-16T15:31:05.000Z');
    expect(countdownParts(target, now)).toEqual({
      days: 2,
      hours: 2,
      minutes: 1,
      seconds: 5,
      ended: false
    });
    expect(countdownParts(new Date('2020-01-01T00:00:00.000Z'), now)).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      ended: true
    });
  });

  it('masks phone numbers for the dashboard', () => {
    expect(maskPhone('+919820045678')).toBe('+91·····678');
    expect(maskPhone(null)).toBe('—');
    expect(maskPhone('12')).toBe('12');
  });
});
