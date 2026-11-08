import { describe, expect, it } from 'vitest';
import {
  aiScanSchema,
  checkinSchema,
  eventCreateSchema,
  giftCheckoutSchema,
  guestCreateSchema,
  guestImportSchema,
  loginSchema,
  passwordChangeSchema,
  rsvpSchema,
  signupSchema,
  wishSchema
} from '@/lib/validation';

describe('validation schemas', () => {
  it('normalises signup email and rejects weak passwords', () => {
    const parsed = signupSchema.safeParse({
      name: '  Meher Kapoor ',
      email: '  MEHER@EXAMPLE.COM ',
      password: 'story123',
      phone: ''
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.name).toBe('Meher Kapoor');
      expect(parsed.data.email).toBe('meher@example.com');
      expect(parsed.data.phone).toBeUndefined();
    }

    expect(signupSchema.safeParse({ name: 'Meher', email: 'meher@example.com', password: 'short' }).success).toBe(
      false
    );
    expect(
      signupSchema.safeParse({ name: 'Meher', email: 'meher@example.com', password: 'onlyletters' }).success
    ).toBe(false);
    expect(
      signupSchema.safeParse({ name: 'Meher', email: 'meher@example.com', password: '12345678' }).success
    ).toBe(false);
  });

  it('normalises login email', () => {
    const parsed = loginSchema.parse({ email: ' DEMO@KATHA.EVENTS ', password: 'demo1234' });
    expect(parsed.email).toBe('demo@katha.events');
  });

  it('applies sensible event defaults and limits hosts', () => {
    const parsed = eventCreateSchema.parse({
      title: '  Aarav & Meher ',
      startsAt: '2026-12-14T19:00'
    });
    expect(parsed.title).toBe('Aarav & Meher');
    expect(parsed.type).toBe('WEDDING');
    expect(parsed.timezone).toBe('Asia/Kolkata');
    expect(parsed.templateSlug).toBe('gulmohar');
    expect(parsed.hosts).toEqual([]);

    expect(
      eventCreateSchema.safeParse({
        title: 'Too many hosts',
        startsAt: '2026-12-14T19:00',
        hosts: Array.from({ length: 7 }, (_, index) => `Host ${index}`)
      }).success
    ).toBe(false);
  });

  it('rejects an invalid occasion type', () => {
    expect(
      eventCreateSchema.safeParse({
        title: 'A party',
        startsAt: '2026-12-14T19:00',
        type: 'POTLUCK'
      }).success
    ).toBe(false);
  });

  it('coerces guest plus-ones and limits guest imports', () => {
    const parsed = guestCreateSchema.parse({
      name: 'Rohan Mehta',
      plusOnesAllowed: '2',
      invitedEvents: ['Mehndi', 'The Wedding']
    });
    expect(parsed.plusOnesAllowed).toBe(2);
    expect(parsed.side).toBe('FAMILY');
    expect(parsed.language).toBe('en');

    expect(
      guestImportSchema.safeParse({
        guests: Array.from({ length: 301 }, (_, index) => ({
          name: `Guest ${index}`
        }))
      }).success
    ).toBe(false);
  });

  it('validates RSVP response, party size and contact details', () => {
    const parsed = rsvpSchema.parse({
      shareSlug: 'aarav-weds-meher-demo',
      name: 'Rohan Mehta',
      response: 'ATTENDING',
      attendees: '2',
      mealPreference: 'Vegetarian'
    });
    expect(parsed.attendees).toBe(2);
    expect(parsed.response).toBe('ATTENDING');

    expect(
      rsvpSchema.safeParse({
        shareSlug: 'aarav-weds-meher-demo',
        name: 'R',
        response: 'ATTENDING',
        attendees: 1
      }).success
    ).toBe(false);

    expect(
      rsvpSchema.safeParse({
        shareSlug: 'aarav-weds-meher-demo',
        name: 'Rohan',
        response: 'ATTENDING',
        attendees: 11
      }).success
    ).toBe(false);
  });

  it('requires a real wish message', () => {
    expect(
      wishSchema.safeParse({
        shareSlug: 'aarav-weds-meher-demo',
        guestName: 'Ananya',
        message: 'x'
      }).success
    ).toBe(false);
  });

  it('validates check-in and gift limits', () => {
    expect(checkinSchema.safeParse({ eventId: 'event-1', guestToken: 'pass' }).success).toBe(true);
    expect(checkinSchema.safeParse({ eventId: 'x' }).success).toBe(false);

    expect(
      giftCheckoutSchema.safeParse({
        shareSlug: 'aarav-weds-meher-demo',
        guestName: 'Farah',
        amountCents: 9_999
      }).success
    ).toBe(false);
    expect(
      giftCheckoutSchema.safeParse({
        shareSlug: 'aarav-weds-meher-demo',
        guestName: 'Farah',
        amountCents: 210_000
      }).success
    ).toBe(true);
  });

  it('accepts only png, jpeg or webp data URLs for AI scans', () => {
    expect(
      aiScanSchema.safeParse({ image: 'data:image/jpeg;base64,abc123' }).success
    ).toBe(true);
    expect(
      aiScanSchema.safeParse({ image: 'data:image/gif;base64,abc123' }).success
    ).toBe(false);
    expect(aiScanSchema.safeParse({ text: 'Wedding at 7pm' }).success).toBe(true);
  });

  it('rejects password reuse rules that are missing a number or letter', () => {
    expect(
      passwordChangeSchema.safeParse({
        currentPassword: 'oldpass1',
        newPassword: 'newpassword'
      }).success
    ).toBe(false);
    expect(
      passwordChangeSchema.safeParse({
        currentPassword: 'oldpass1',
        newPassword: 'newpass123'
      }).success
    ).toBe(true);
  });
});
