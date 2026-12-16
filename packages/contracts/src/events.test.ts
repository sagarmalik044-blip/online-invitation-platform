import { describe, expect, it } from 'vitest';
import {
  createEventRequestSchema,
  eventDetailSchema,
  eventListResponseSchema,
  eventSchema,
  eventSlugSchema,
  eventStatusSchema,
  linkLifetimeResponseSchema,
  listEventsQuerySchema,
  localDateTimeToUtc,
  mapsUrlSchema,
  updateEventRequestSchema,
  venueSchema,
  venueWriteSchema,
} from './index.ts';

/**
 * P6-02 events-core contracts (ENDPOINT_CATALOGUE_R1 §5 lines 94–105; FR-EVT-01..04, 06..07;
 * L-1; OD-01c): local event time + timeZone, the https-only mapsUrl, the slug rules, the
 * childEvent / parentalConsent pair (ADR-009 Amendment 2), the partial PATCH, the list query
 * and the response shapes.
 */

const startsAt = { local: '2026-12-12T19:30', timeZone: 'Asia/Kolkata' };
const uuidA = '01900000-0000-7000-8000-000000000501';
const uuidB = '01900000-0000-7000-8000-000000000201';
const uuidC = '01900000-0000-7000-8000-000000000101';

const baseCreate = {
  type: 'wedding',
  title: 'Aarav weds Meher',
  slug: 'aarav-weds-meher',
  startsAt,
  childEvent: false,
};

describe('local time + timeZone (API_CONVENTIONS §4: {local, timeZone} → one UTC instant)', () => {
  it('converts the Kolkata wall clock to the stored UTC instant', () => {
    const parsed = createEventRequestSchema.parse(baseCreate);
    expect(localDateTimeToUtc(parsed.startsAt)?.toISOString()).toBe('2026-12-12T14:00:00.000Z');
  });

  it('accepts a DST zone and rejects an unknown zone or a spring-forward gap', () => {
    const ny = { local: '2026-07-04T19:30', timeZone: 'America/New_York' };
    expect(createEventRequestSchema.safeParse({ ...baseCreate, startsAt: ny }).success).toBe(true);

    const badZone = createEventRequestSchema.safeParse({
      ...baseCreate,
      startsAt: { local: '2026-12-12T19:30', timeZone: 'Mars/Olympus' },
    });
    expect(badZone.success).toBe(false);
    expect(badZone.error?.issues[0]?.path).toEqual(['startsAt', 'timeZone']);

    const gap = createEventRequestSchema.safeParse({
      ...baseCreate,
      startsAt: { local: '2026-03-08T02:30', timeZone: 'America/New_York' },
    });
    expect(gap.success).toBe(false);
    expect(gap.error?.issues[0]?.path).toEqual(['startsAt', 'local']);
  });
});

describe('mapsUrl is https only (catalogue §5 PATCH row; DATA_MODEL §5 venues)', () => {
  it('accepts an https URL and rejects http, javascript and garbage', () => {
    expect(mapsUrlSchema.safeParse('https://maps.google.com/?q=IIT+Delhi').success).toBe(true);
    expect(mapsUrlSchema.safeParse('https://maps.app.goo.gl/abc123').success).toBe(true);
    expect(mapsUrlSchema.safeParse('http://maps.google.com/?q=IIT+Delhi').success).toBe(false);
    expect(mapsUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
    expect(mapsUrlSchema.safeParse('maps.google.com').success).toBe(false);
    expect(mapsUrlSchema.safeParse('https://').success).toBe(false);

    expect(
      venueWriteSchema.safeParse({ name: 'Taj Palace', mapsUrl: 'http://insecure.example' })
        .success,
    ).toBe(false);
    expect(
      venueWriteSchema.safeParse({ name: 'Taj Palace', mapsUrl: 'https://maps.example/?q=x' })
        .success,
    ).toBe(true);
    expect(venueWriteSchema.safeParse({ name: 'Taj Palace', mapsUrl: null }).success).toBe(true);
  });
});

describe('slug rules (ADR-002 Amendment 4: {event-slug} is decorative; reserved words blocked)', () => {
  it('accepts lowercase letter/digit/hyphen slugs', () => {
    expect(eventSlugSchema.safeParse('aarav-weds-meher').success).toBe(true);
    expect(eventSlugSchema.safeParse('meher2026').success).toBe(true);
    expect(eventSlugSchema.safeParse('a-b').success).toBe(true);
  });

  it('rejects uppercase, spaces, double hyphens, edges and reserved words', () => {
    for (const bad of [
      'Aarav-Weds-Meher',
      'aarav weds meher',
      'aarav--meher',
      '-aarav',
      'aarav-',
      'a',
      'a'.repeat(81),
      'api',
      'privacy',
      'report',
      'assets',
      'static',
      'i',
      'e',
      'admin',
      'invite',
      '_next',
    ]) {
      expect(eventSlugSchema.safeParse(bad).success, bad).toBe(false);
    }
  });
});

describe('CreateEventRequest (ENDPOINT_CATALOGUE_R1 §5 line 94)', () => {
  it('accepts the catalogue shape; childEvent true requires parentalConsent: true', () => {
    expect(createEventRequestSchema.safeParse(baseCreate).success).toBe(true);
    expect(createEventRequestSchema.safeParse({ ...baseCreate, childEvent: true }).success).toBe(
      false,
    );
    expect(
      createEventRequestSchema.safeParse({
        ...baseCreate,
        childEvent: true,
        parentalConsent: true,
      }).success,
    ).toBe(true);
    // parentalConsent alone is harmless, false is not the `true` literal.
    expect(
      createEventRequestSchema.safeParse({ ...baseCreate, parentalConsent: false }).success,
    ).toBe(false);
  });

  it('rejects unknown fields (strictObject), blank titles and a bad type slug', () => {
    expect(createEventRequestSchema.safeParse({ ...baseCreate, colour: 'red' }).success).toBe(
      false,
    );
    // `templateId?` from the catalogue arrived additively with P6-04 (invitations): a uuid is
    // accepted, anything else is not a template id.
    expect(createEventRequestSchema.safeParse({ ...baseCreate, templateId: uuidA }).success).toBe(
      true,
    );
    expect(
      createEventRequestSchema.safeParse({ ...baseCreate, templateId: 'not-a-uuid' }).success,
    ).toBe(false);
    expect(createEventRequestSchema.safeParse({ ...baseCreate, title: '   ' }).success).toBe(false);
    expect(createEventRequestSchema.safeParse({ ...baseCreate, type: 'Wedding' }).success).toBe(
      false,
    );
    const missing = { ...baseCreate } as Record<string, unknown>;
    delete missing.childEvent;
    expect(createEventRequestSchema.safeParse(missing).success).toBe(false);
  });
});

describe('UpdateEventRequest (PATCH: partial, at least one field, null clears)', () => {
  it('accepts each partial shape and the venue object / null', () => {
    expect(updateEventRequestSchema.safeParse({ title: 'Renamed' }).success).toBe(true);
    expect(updateEventRequestSchema.safeParse({ slug: 'new-slug' }).success).toBe(true);
    expect(updateEventRequestSchema.safeParse({ endsAt: null }).success).toBe(true);
    expect(updateEventRequestSchema.safeParse({ venue: null }).success).toBe(true);
    expect(
      updateEventRequestSchema.safeParse({
        venue: {
          name: 'Taj Palace',
          address: '2 Sardar Patel Marg',
          city: 'New Delhi',
          placeId: 'ChIJ123',
          mapsUrl: 'https://maps.google.com/?cid=1',
        },
      }).success,
    ).toBe(true);
    expect(
      updateEventRequestSchema.safeParse({ childEvent: true, parentalConsent: true }).success,
    ).toBe(true);
  });

  it('rejects an empty body, unknown fields and childEvent true without parentalConsent', () => {
    expect(updateEventRequestSchema.safeParse({}).success).toBe(false);
    expect(updateEventRequestSchema.safeParse({ nope: true }).success).toBe(false);
    expect(updateEventRequestSchema.safeParse({ childEvent: true }).success).toBe(false);
    expect(
      updateEventRequestSchema.safeParse({ venue: { mapsUrl: 'http://x.example' } }).success,
    ).toBe(false);
  });
});

describe('ListEventsQuery (catalogue §5 line 95; API_CONVENTIONS §6)', () => {
  it('accepts filter[status], limit and cursor; coerces limit', () => {
    expect(listEventsQuerySchema.parse({})).toEqual({});
    expect(listEventsQuerySchema.parse({ 'filter[status]': 'DRAFT' })).toEqual({
      'filter[status]': 'DRAFT',
    });
    expect(listEventsQuerySchema.parse({ 'filter[status]': 'DRAFT,PUBLISHED' })).toEqual({
      'filter[status]': 'DRAFT,PUBLISHED',
    });
    expect(listEventsQuerySchema.parse({ limit: '25', cursor: 'abc' }).limit).toBe(25);
  });

  it('rejects an unknown status, an out-of-range limit and undeclared parameters', () => {
    expect(listEventsQuerySchema.safeParse({ 'filter[status]': 'BOGUS' }).success).toBe(false);
    expect(listEventsQuerySchema.safeParse({ 'filter[status]': 'DRAFT,BOGUS' }).success).toBe(
      false,
    );
    expect(listEventsQuerySchema.safeParse({ limit: '0' }).success).toBe(false);
    expect(listEventsQuerySchema.safeParse({ limit: '201' }).success).toBe(false);
    expect(listEventsQuerySchema.safeParse({ 'filter[owner]': 'x' }).success).toBe(false);
    expect(listEventsQuerySchema.safeParse({ q: 'x' }).success).toBe(false);
  });
});

describe('response shapes', () => {
  const venue = {
    venueId: uuidA,
    name: 'Taj Palace',
    address: '2 Sardar Patel Marg',
    city: 'New Delhi',
    placeId: 'ChIJ123',
    mapsUrl: 'https://maps.google.com/?cid=1',
  };
  const event = {
    eventId: uuidA,
    workspaceId: uuidB,
    ownerUserId: uuidC,
    slug: 'aarav-weds-meher',
    title: 'Aarav weds Meher',
    type: 'wedding',
    childEvent: false,
    timezone: 'Asia/Kolkata',
    startsAt: '2026-12-12T14:00:00.000Z',
    endsAt: null,
    status: 'DRAFT',
    language: 'en',
    lockVersion: 0,
    createdAt: '2026-12-14T00:00:00.000Z',
    updatedAt: '2026-12-14T00:00:00.000Z',
    venue: null,
  };

  it('eventSchema round-trips with a null venue and with a venue; rejects unknown fields', () => {
    expect(eventSchema.parse(event)).toEqual(event);
    expect(eventSchema.parse({ ...event, venue }).venue).toEqual(venue);
    expect(eventSchema.safeParse({ ...event, extra: 1 }).success).toBe(false);
    expect(eventSchema.safeParse({ ...event, status: 'DELETED' }).success).toBe(false);
    expect(eventStatusSchema.options).toEqual([
      'DRAFT',
      'PUBLISHED',
      'ENDED',
      'ARCHIVED',
      'SUSPENDED',
    ]);
    expect(venueSchema.safeParse({ ...venue, extra: 1 }).success).toBe(false);
  });

  it('eventDetailSchema = event + readiness; list response = {data, page}; link lifetime', () => {
    const detail = {
      ...event,
      readiness: {
        items: [
          { key: 'venue', done: false },
          { key: 'ceremonies', done: true },
        ],
        ready: false,
      },
    };
    expect(eventDetailSchema.parse(detail)).toEqual(detail);
    expect(eventDetailSchema.safeParse({ ...detail, extra: 1 }).success).toBe(false);
    expect(
      eventListResponseSchema.parse({ data: [event], page: { nextCursor: null, hasMore: false } }),
    ).toEqual({
      data: [event],
      page: { nextCursor: null, hasMore: false },
    });
    expect(eventListResponseSchema.safeParse({ data: [event] }).success).toBe(false);
    expect(linkLifetimeResponseSchema.parse({ linksEndAt: '2026-12-13T18:30:00.000Z' })).toEqual({
      linksEndAt: '2026-12-13T18:30:00.000Z',
    });
    expect(linkLifetimeResponseSchema.safeParse({ linksEndAt: 'tomorrow' }).success).toBe(false);
  });
});
