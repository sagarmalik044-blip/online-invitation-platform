import { describe, expect, it } from 'vitest';
import {
  buildEventSlug,
  buildShareSlug,
  isReservedSlug,
  normalizePhone,
  randomSuffix,
  slugify
} from '@/lib/slug';

describe('slug helpers', () => {
  it('creates readable, lowercase slugs', () => {
    expect(slugify('  Aarav & Meher!  ')).toBe('aarav-meher');
    expect(slugify('The Long Table — Mumbai')).toBe('the-long-table-mumbai');
    expect(slugify('Maya turns 7')).toBe('maya-turns-7');
    expect(slugify('A'.repeat(80))).toHaveLength(48);
  });

  it('falls back for empty or reserved slugs', () => {
    expect(slugify('')).toBe('celebration');
    expect(slugify('!!!')).toBe('celebration');
    expect(slugify('Admin')).toBe('celebration');
    expect(slugify('Dashboard')).toBe('celebration');
    expect(isReservedSlug('studio')).toBe(true);
    expect(isReservedSlug('aarav-meher')).toBe(false);
  });

  it('does not pretend to transliterate scripts it cannot handle', () => {
    expect(slugify('शादी')).toBe('celebration');
    expect(slugify('Café Noir')).toBe('cafe-noir');
  });

  it('generates short, URL-safe suffixes', () => {
    for (let i = 0; i < 50; i += 1) {
      const suffix = randomSuffix(8);
      expect(suffix).toHaveLength(8);
      expect(suffix).toMatch(/^[abcdefghjkmnpqrstuvwxyz23456789]+$/);
    }
  });

  it('builds unique-looking event and share slugs', () => {
    const event = buildEventSlug('Aarav & Meher');
    const share = buildShareSlug('Aarav & Meher');
    expect(event).toMatch(/^aarav-meher-[a-z2-9]{5}$/);
    expect(share).toMatch(/^aarav-meher-[a-z2-9]{6}$/);
    expect(event).not.toBe(share);
  });

  it('normalises Indian phone numbers without inventing a country', () => {
    expect(normalizePhone('98765 43210')).toBe('+919876543210');
    expect(normalizePhone('+91 98765 43210')).toBe('+919876543210');
    expect(normalizePhone('09876543210')).toBe('+919876543210');
    expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958');
    expect(normalizePhone('')).toBe('');
  });
});
