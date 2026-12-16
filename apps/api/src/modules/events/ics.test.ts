import { describe, expect, it } from 'vitest';
import { buildEventCalendarIcs, escapeIcsText, foldIcsLine, formatIcsUtc } from './ics.ts';

/**
 * P6-02: the event calendar ICS builder (ENDPOINT_CATALOGUE_R1 §5 line 101; FR-EVT-06) —
 * golden test plus the RFC 5545 rules (UTC form, text escaping, 75-octet folding, CRLF).
 */

const NOW = new Date('2026-12-14T00:00:00.000Z');

describe('RFC 5545 primitives', () => {
  it('formats a Date as the UTC DATE-TIME form', () => {
    expect(formatIcsUtc(new Date('2026-12-12T14:00:00.000Z'))).toBe('20261212T140000Z');
    expect(formatIcsUtc(new Date('2026-12-12T14:00:05.123Z'))).toBe('20261212T140005Z');
  });

  it('escapes backslash, semicolon, comma and newlines (RFC 5545 §3.3.11)', () => {
    expect(escapeIcsText('a;b,c\\d')).toBe('a\\;b\\,c\\\\d');
    expect(escapeIcsText('line1\nline2\r\nline3')).toBe('line1\\nline2\\nline3');
    expect(escapeIcsText('plain text')).toBe('plain text');
  });

  it('folds at 75 octets with CRLF + space, never splitting a multi-byte character', () => {
    const long = 'a'.repeat(100);
    const folded = foldIcsLine(long);
    const parts = folded.split('\r\n ');
    expect(parts).toEqual(['a'.repeat(75), 'a'.repeat(25)]);

    // 80 × 'é' = 160 UTF-8 octets: a naive slice would split a 2-byte character.
    const accents = 'é'.repeat(80);
    const foldedAccents = foldIcsLine(accents);
    const encoder = new TextEncoder();
    const segments = foldedAccents.split('\r\n ');
    for (const segment of segments) {
      expect(encoder.encode(segment).length).toBeLessThanOrEqual(75);
    }
    // Unfolding (CRLF + space → nothing) restores the original text.
    expect(foldedAccents.replace(/\r\n /g, '')).toBe(accents);
  });
});

describe('buildEventCalendarIcs — golden test', () => {
  it('emits the exact bytes for a two-ceremony event (UTC instants, escaped location, CRLF)', () => {
    const ics = buildEventCalendarIcs({
      calendarName: 'Aarav weds Meher',
      timeZone: 'Asia/Kolkata',
      now: NOW,
      events: [
        {
          uid: '01900000-0000-7000-8000-000000000a01@invitationhub.store',
          summary: 'Mehendi',
          startsAt: new Date('2026-12-11T08:00:00.000Z'),
          endsAt: new Date('2026-12-11T12:00:00.000Z'),
          location: 'Taj Palace, 2 Sardar Patel Marg, New Delhi',
        },
        {
          uid: '01900000-0000-7000-8000-000000000a02@invitationhub.store',
          summary: 'Sangeet',
          startsAt: new Date('2026-12-12T14:00:00.000Z'),
          endsAt: null,
          location: null,
        },
      ],
    });

    const expected = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//InvitationHub//Event Calendar//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Aarav weds Meher',
      'X-WR-TIMEZONE:Asia/Kolkata',
      'BEGIN:VEVENT',
      'UID:01900000-0000-7000-8000-000000000a01@invitationhub.store',
      'DTSTAMP:20261214T000000Z',
      'DTSTART:20261211T080000Z',
      'DTEND:20261211T120000Z',
      'SUMMARY:Mehendi',
      'LOCATION:Taj Palace\\, 2 Sardar Patel Marg\\, New Delhi',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:01900000-0000-7000-8000-000000000a02@invitationhub.store',
      'DTSTAMP:20261214T000000Z',
      'DTSTART:20261212T140000Z',
      'SUMMARY:Sangeet',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    expect(ics).toBe(`${expected}\r\n`);
    expect(ics.endsWith('\r\n')).toBe(true);
    // 19:30 Asia/Kolkata = 14:00Z: the same instant, written in the RFC 5545 UTC form.
    expect(ics).toContain('DTSTART:20261212T140000Z');
    // Every physical line is within the 75-octet limit.
    for (const line of ics.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
  });

  it('handles an empty event list (header + footer only) without throwing', () => {
    const ics = buildEventCalendarIcs({
      calendarName: 'Empty',
      timeZone: 'UTC',
      now: NOW,
      events: [],
    });
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).not.toContain('BEGIN:VEVENT');
  });
});
