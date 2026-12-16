import { describe, expect, it } from 'vitest';
import {
  bulkDeleteGuestsRequestSchema,
  createGuestRequestSchema,
  guestSchema,
  listGuestsQuerySchema,
  setGuestCeremoniesRequestSchema,
  setGuestsCeremoniesRequestSchema,
  updateGuestRequestSchema,
} from './index.ts';

const GUEST_ID = '01900000-0000-7000-8000-000000000701';
const EVENT_ID = '01900000-0000-7000-8000-000000000501';
const GROUP_ID = '01900000-0000-7000-8000-000000000801';
const CEREMONY_A = '01900000-0000-7000-8000-000000000601';
const CEREMONY_B = '01900000-0000-7000-8000-000000000602';

describe('guest representation (ENDPOINT_CATALOGUE_R1 §7; no token fields)', () => {
  const valid = {
    guestId: GUEST_ID,
    eventId: EVENT_ID,
    name: 'Asha Sharma',
    phone: '+919876543210',
    email: 'asha@example.invalid',
    group: { groupId: GROUP_ID, name: 'Family' },
    status: 'ACTIVE',
    source: 'MANUAL',
    notes: 'Vegetarian',
    ceremonyIds: [CEREMONY_A],
    createdAt: '2026-12-16T10:00:00.000Z',
    updatedAt: '2026-12-16T10:00:00.000Z',
  };

  it('accepts the contract shape with a phone/group and with nulls', () => {
    expect(guestSchema.safeParse(valid).success).toBe(true);
    expect(
      guestSchema.safeParse({ ...valid, phone: null, email: null, group: null, notes: null })
        .success,
    ).toBe(true);
  });

  it('rejects unknown fields — a token field cannot ride along', () => {
    expect(guestSchema.safeParse({ ...valid, tokenHash: 'x' }).success).toBe(false);
    expect(guestSchema.safeParse({ ...valid, tokenCiphertext: 'x' }).success).toBe(false);
    expect(guestSchema.safeParse({ ...valid, linkUrl: 'https://x.invalid' }).success).toBe(false);
  });

  it('rejects a non-E.164 phone and an unknown status/source', () => {
    expect(guestSchema.safeParse({ ...valid, phone: '9876543210' }).success).toBe(false);
    expect(guestSchema.safeParse({ ...valid, status: 'OPTED_OUT' }).success).toBe(false);
    expect(guestSchema.safeParse({ ...valid, source: 'VOICE' }).success).toBe(false);
  });
});

describe('POST /v1/events/{eventId}/guests body (catalogue §7: {name, phone?, email?, group?, ceremonyIds?[], notes?})', () => {
  it('accepts the documented fields alone and together', () => {
    expect(createGuestRequestSchema.safeParse({ name: 'Asha Sharma' }).success).toBe(true);
    expect(
      createGuestRequestSchema.safeParse({
        name: 'Asha Sharma',
        phone: '98765 43210',
        email: 'asha@example.invalid',
        group: 'Family',
        ceremonyIds: [CEREMONY_A, CEREMONY_B],
        notes: 'Vegetarian',
      }).success,
    ).toBe(true);
  });

  it('accepts raw national phone formats (normalisation happens in the service)', () => {
    for (const phone of ['98765 43210', '+91-9876543210', '09876543210']) {
      expect(createGuestRequestSchema.safeParse({ name: 'Asha', phone }).success).toBe(true);
    }
    expect(createGuestRequestSchema.safeParse({ name: 'Asha', phone: null }).success).toBe(true);
  });

  it('rejects a blank name, an unknown field and a bad email', () => {
    expect(createGuestRequestSchema.safeParse({ name: '' }).success).toBe(false);
    expect(createGuestRequestSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(createGuestRequestSchema.safeParse({ name: 'Asha', token: 'x' }).success).toBe(false);
    expect(createGuestRequestSchema.safeParse({ name: 'Asha', email: 'nope' }).success).toBe(false);
    expect(createGuestRequestSchema.safeParse({ name: 'Asha', ceremonyIds: ['x'] }).success).toBe(
      false,
    );
    expect(createGuestRequestSchema.safeParse({}).success).toBe(false);
  });
});

describe('PATCH /v1/events/{eventId}/guests/{guestId} body', () => {
  it('accepts each field alone, including null to clear', () => {
    expect(updateGuestRequestSchema.safeParse({ name: 'Asha S.' }).success).toBe(true);
    expect(updateGuestRequestSchema.safeParse({ phone: null }).success).toBe(true);
    expect(updateGuestRequestSchema.safeParse({ email: null }).success).toBe(true);
    expect(updateGuestRequestSchema.safeParse({ group: null }).success).toBe(true);
    expect(updateGuestRequestSchema.safeParse({ notes: null }).success).toBe(true);
  });

  it('rejects an empty body, a null name and unknown fields (ticks have their own endpoints)', () => {
    expect(updateGuestRequestSchema.safeParse({}).success).toBe(false);
    expect(updateGuestRequestSchema.safeParse({ name: null }).success).toBe(false);
    expect(updateGuestRequestSchema.safeParse({ ceremonyIds: [CEREMONY_A] }).success).toBe(false);
    expect(updateGuestRequestSchema.safeParse({ status: 'REMOVED' }).success).toBe(false);
  });
});

describe('GET /v1/events/{eventId}/guests query', () => {
  it('accepts the catalogue params and defaults absent', () => {
    expect(listGuestsQuerySchema.safeParse({}).success).toBe(true);
    expect(
      listGuestsQuerySchema.safeParse({
        q: 'asha',
        'filter[status]': 'ACTIVE',
        'filter[group]': 'Family',
        'filter[ceremony]': CEREMONY_A,
        sort: '-name',
        limit: '25',
        cursor: 'abc',
      }).success,
    ).toBe(true);
  });

  it('rejects an undeclared filter, a bad sort and a bad status list', () => {
    expect(listGuestsQuerySchema.safeParse({ 'filter[phone]': '+919876543210' }).success).toBe(
      false,
    );
    expect(listGuestsQuerySchema.safeParse({ sort: 'phone' }).success).toBe(false);
    expect(listGuestsQuerySchema.safeParse({ 'filter[status]': 'OPTED_OUT' }).success).toBe(false);
    expect(listGuestsQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
  });
});

describe('ceremony ticks and bulk bodies', () => {
  it('PUT ceremonies takes the complete ceremony id list (empty allowed)', () => {
    expect(setGuestCeremoniesRequestSchema.safeParse({ ceremonyIds: [] }).success).toBe(true);
    expect(setGuestCeremoniesRequestSchema.safeParse({ ceremonyIds: [CEREMONY_A] }).success).toBe(
      true,
    );
    expect(setGuestCeremoniesRequestSchema.safeParse({}).success).toBe(false);
  });

  it('set-ceremonies takes guestIds + add + remove and rejects an overlap', () => {
    expect(
      setGuestsCeremoniesRequestSchema.safeParse({
        guestIds: [GUEST_ID],
        add: [CEREMONY_A],
        remove: [],
      }).success,
    ).toBe(true);
    expect(
      setGuestsCeremoniesRequestSchema.safeParse({
        guestIds: [GUEST_ID],
        add: [CEREMONY_A],
        remove: [CEREMONY_A],
      }).success,
    ).toBe(false);
    expect(
      setGuestsCeremoniesRequestSchema.safeParse({ guestIds: [], add: [], remove: [] }).success,
    ).toBe(false);
  });

  it('bulk-delete requires at least one guest id', () => {
    expect(bulkDeleteGuestsRequestSchema.safeParse({ guestIds: [GUEST_ID] }).success).toBe(true);
    expect(bulkDeleteGuestsRequestSchema.safeParse({ guestIds: [] }).success).toBe(false);
    expect(bulkDeleteGuestsRequestSchema.safeParse({}).success).toBe(false);
  });
});
