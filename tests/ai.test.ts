import { describe, expect, it } from 'vitest';
import { demoScan, scanInvitation } from '@/lib/ai';

describe('offline invitation parser', () => {
  it('reads a typical wedding card', () => {
    const result = demoScan(
      [
        'Aarav & Meher',
        'request the pleasure of your company',
        '14 December 2026 at 7:00 pm',
        'Venue: The Courtyard, Jaipur'
      ].join('\n')
    );

    expect(result.title).toBe('Aarav & Meher');
    expect(result.type).toBe('WEDDING');
    expect(result.hosts).toEqual(['Aarav', 'Meher']);
    expect(result.startsAt).toBe('2026-12-14T13:30:00.000Z');
    expect(result.venueName).toBe('The Courtyard, Jaipur');
    expect(result.city).toBe('Jaipur');
    expect(result.source).toBe('demo');
    expect(result.confidence).toBe('high');
  });

  it('recognises nikah, birthday and housewarming language', () => {
    expect(demoScan('Zoya & Faiz invite you to their Nikah').type).toBe('NIKAH');
    expect(demoScan('Maya turns 7 on 3 May 2027').type).toBe('BIRTHDAY');
    expect(demoScan('Join us for our Griha Pravesh').type).toBe('HOUSEWARMING');
    expect(demoScan('A product launch and keynote').type).toBe('CORPORATE');
  });

  it('extracts a birthday title and date', () => {
    const result = demoScan('Maya turns 7\n3 May 2027 at 3:30 pm\nVenue: The Garden Room');
    expect(result.title).toBe('Maya turns 7');
    expect(result.type).toBe('BIRTHDAY');
    expect(result.startsAt).toBe('2027-05-03T10:00:00.000Z');
  });

  it('handles month-first and numeric dates', () => {
    expect(demoScan('December 14, 2026 at 7:00 pm').startsAt).toBe('2026-12-14T13:30:00.000Z');
    expect(demoScan('14/12/2026 at 7:00 pm').startsAt).toBe('2026-12-14T13:30:00.000Z');
  });

  it('explains what it could not find', () => {
    const result = demoScan('A celebration invitation');
    expect(result.startsAt).toBeNull();
    expect(result.notes).toContain('We could not find a date. Add it in the next step.');
    expect(result.confidence).toBe('low');
  });

  it('falls back to the offline parser when OpenAI is not configured', async () => {
    const result = await scanInvitation({ text: 'Aarav & Meher wedding on 14 December 2026' });
    expect(result.source).toBe('demo');
    expect(result.notes.join(' ')).toMatch(/Demo mode/);
  });
});
