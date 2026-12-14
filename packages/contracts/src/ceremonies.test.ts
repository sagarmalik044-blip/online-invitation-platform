import { describe, expect, it } from 'vitest';
import {
  ceremonySchema,
  createCeremonyRequestSchema,
  isValidTimeZone,
  localDateTimeSchema,
  localDateTimeToUtc,
  updateCeremonyRequestSchema,
} from './index.ts';

/**
 * The events module's function (ceremony) contracts (P5-17; ENDPOINT_CATALOGUE_R1 §5 lines
 * 102–104; FR-EVT-03, L-2) and the local-time primitive of API_CONVENTIONS §4.
 */

describe('local event times (API_CONVENTIONS §4: {local, timeZone} → one UTC instant)', () => {
  it('converts a Kolkata wall-clock time to UTC (no DST: +05:30 all year)', () => {
    const utc = localDateTimeToUtc({ local: '2026-12-12T19:30', timeZone: 'Asia/Kolkata' });
    expect(utc?.toISOString()).toBe('2026-12-12T14:00:00.000Z');
  });

  it('handles a DST zone on both sides of the change', () => {
    // America/New_York: EDT (UTC-4) in July, EST (UTC-5) in December.
    expect(
      localDateTimeToUtc({
        local: '2026-07-04T19:30',
        timeZone: 'America/New_York',
      })?.toISOString(),
    ).toBe('2026-07-04T23:30:00.000Z');
    expect(
      localDateTimeToUtc({
        local: '2026-12-12T19:30',
        timeZone: 'America/New_York',
      })?.toISOString(),
    ).toBe('2026-12-13T00:30:00.000Z');
  });

  it('accepts seconds and rejects a wall time that does not exist (spring-forward gap)', () => {
    expect(
      localDateTimeToUtc({
        local: '2026-06-01T08:15:30',
        timeZone: 'Asia/Kolkata',
      })?.toISOString(),
    ).toBe('2026-06-01T02:45:30.000Z');
    // 2026-03-08 02:30 does not exist in America/New_York (clocks jump 02:00 → 03:00).
    expect(
      localDateTimeToUtc({ local: '2026-03-08T02:30', timeZone: 'America/New_York' }),
    ).toBeNull();
  });

  it('rejects impossible dates, bad formats and unknown zones', () => {
    expect(localDateTimeToUtc({ local: '2026-02-30T10:00', timeZone: 'Asia/Kolkata' })).toBeNull();
    expect(localDateTimeToUtc({ local: '2026-12-12T25:00', timeZone: 'Asia/Kolkata' })).toBeNull();
    expect(localDateTimeToUtc({ local: '12/12/2026 19:30', timeZone: 'Asia/Kolkata' })).toBeNull();
    expect(localDateTimeToUtc({ local: '2026-12-12T19:30', timeZone: 'Mars/Olympus' })).toBeNull();
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidTimeZone('Not/AZone')).toBe(false);
  });

  it('the zod schema validates the pair at the edge', () => {
    expect(
      localDateTimeSchema.safeParse({ local: '2026-12-12T19:30', timeZone: 'Asia/Kolkata' })
        .success,
    ).toBe(true);

    const badZone = localDateTimeSchema.safeParse({
      local: '2026-12-12T19:30',
      timeZone: 'Not/AZone',
    });
    expect(badZone.success).toBe(false);
    expect(badZone.error?.issues[0]?.path).toEqual(['timeZone']);

    const gap = localDateTimeSchema.safeParse({
      local: '2026-03-08T02:30',
      timeZone: 'America/New_York',
    });
    expect(gap.success).toBe(false);
    expect(gap.error?.issues[0]?.path).toEqual(['local']);

    expect(
      localDateTimeSchema.safeParse({
        local: '2026-12-12T19:30',
        timeZone: 'Asia/Kolkata',
        extra: true,
      }).success,
    ).toBe(false);
  });
});

describe('CreateCeremonyRequest / UpdateCeremonyRequest (ENDPOINT_CATALOGUE_R1 §5)', () => {
  const startsAt = { local: '2026-12-12T19:30', timeZone: 'Asia/Kolkata' };

  it('accepts the catalogue shape with the optional fields and nulls to clear them', () => {
    const full = {
      name: 'Sangeet',
      kind: 'sangeet',
      startsAt,
      endsAt: { local: '2026-12-12T23:00', timeZone: 'Asia/Kolkata' },
      venue: { venueId: '01900000-0000-7000-8000-000000000901' },
      dressCode: 'Indian festive',
      sort: 2,
    };
    expect(createCeremonyRequestSchema.safeParse(full).success).toBe(true);
    expect(createCeremonyRequestSchema.safeParse({ name: 'Mehendi', startsAt }).success).toBe(true);
    expect(
      createCeremonyRequestSchema.safeParse({
        name: 'Mehendi',
        startsAt,
        kind: null,
        endsAt: null,
        venue: null,
        dressCode: null,
      }).success,
    ).toBe(true);
  });

  it('rejects unknown fields, blank names, a malformed venue and a bad zone', () => {
    expect(
      createCeremonyRequestSchema.safeParse({ name: 'Sangeet', startsAt, colour: 'red' }).success,
    ).toBe(false);
    expect(createCeremonyRequestSchema.safeParse({ name: '   ', startsAt }).success).toBe(false);
    expect(
      createCeremonyRequestSchema.safeParse({ name: 'Sangeet', startsAt, venue: 'taj' }).success,
    ).toBe(false);
    expect(
      createCeremonyRequestSchema.safeParse({
        name: 'Sangeet',
        startsAt: { local: '2026-12-12T19:30', timeZone: 'No/Where' },
      }).success,
    ).toBe(false);
    expect(
      createCeremonyRequestSchema.safeParse({ name: 'Sangeet', startsAt, sort: -1 }).success,
    ).toBe(false);
    expect(
      createCeremonyRequestSchema.safeParse({ name: 'Sangeet', startsAt, sort: 1.5 }).success,
    ).toBe(false);
  });

  it('PATCH is partial, requires at least one field and still rejects unknown fields', () => {
    expect(updateCeremonyRequestSchema.safeParse({}).success).toBe(false);
    expect(updateCeremonyRequestSchema.safeParse({ name: 'Reception' }).success).toBe(true);
    expect(updateCeremonyRequestSchema.safeParse({ venue: null }).success).toBe(true);
    expect(updateCeremonyRequestSchema.safeParse({ kind: null }).success).toBe(true);
    expect(updateCeremonyRequestSchema.safeParse({ startsAt }).success).toBe(true);
    expect(updateCeremonyRequestSchema.safeParse({ nope: true }).success).toBe(false);
  });
});

describe('Ceremony response schema', () => {
  const ceremony = {
    ceremonyId: '01900000-0000-7000-8000-000000000a01',
    eventId: '01900000-0000-7000-8000-000000000501',
    name: 'Wedding',
    kind: 'wedding',
    startsAt: '2026-12-14T02:45:00.000Z',
    endsAt: '2026-12-14T06:00:00.000Z',
    venue: { venueId: '01900000-0000-7000-8000-000000000901' },
    dressCode: null,
    sort: 0,
    createdAt: '2026-12-14T14:00:00.000Z',
  };

  it('accepts nulls for the optional fields and round-trips the shape', () => {
    expect(ceremonySchema.parse(ceremony)).toEqual(ceremony);
    expect(
      ceremonySchema.safeParse({ ...ceremony, kind: null, endsAt: null, venue: null }).success,
    ).toBe(true);
  });

  it('rejects an unknown field, a missing field and a non-UTC timestamp', () => {
    expect(ceremonySchema.safeParse({ ...ceremony, extra: 1 }).success).toBe(false);
    const withoutSort: Record<string, unknown> = { ...ceremony };
    delete withoutSort.sort;
    expect(ceremonySchema.safeParse(withoutSort).success).toBe(false);
    expect(ceremonySchema.safeParse({ ...ceremony, startsAt: 'yesterday' }).success).toBe(false);
  });
});
