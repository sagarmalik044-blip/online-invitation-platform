import { describe, expect, it } from 'vitest';
import {
  generateLinksRequestSchema,
  generateLinksResponseSchema,
  hostLinkSchema,
  linkStateSchema,
  publicLinkSchema,
  resolveLinkResponseSchema,
  revokeLinkResponseSchema,
  updatePublicLinkRequestSchema,
} from './schemas/links.ts';

/** P6-06 contract tests: the link shapes (ENDPOINT_CATALOGUE_R1 §9, §10). */

const EVENT = '01900000-0000-7000-8000-000000000501';
const VERSION = '01900000-0000-7000-8000-000000000601';
const LINK = '01900000-0000-7000-8000-000000000701';

describe('personal link contracts (P6-06)', () => {
  it('accepts the documented generate body and rejects unknown or empty-array fields', () => {
    expect(generateLinksRequestSchema.parse({})).toEqual({});
    expect(
      generateLinksRequestSchema.parse({ guestIds: ['01900000-0000-7000-8000-000000000801'] }),
    ).toEqual({ guestIds: ['01900000-0000-7000-8000-000000000801'] });
    expect(generateLinksRequestSchema.safeParse({ guestIds: [] }).success).toBe(false);
    expect(generateLinksRequestSchema.safeParse({ all: true }).success).toBe(false);
    expect(generateLinksResponseSchema.parse({ generated: 3 })).toEqual({ generated: 3 });
    expect(generateLinksResponseSchema.parse({ generated: 0, jobId: 'job-1' })).toEqual({
      generated: 0,
      jobId: 'job-1',
    });
    expect(generateLinksResponseSchema.safeParse({ generated: -1 }).success).toBe(false);
  });

  it('host link shape: url, state (all five values), createdAt and the pinned version id', () => {
    for (const state of ['ACTIVE', 'REVOKED', 'SUPERSEDED', 'ENDED', 'SUSPENDED']) {
      expect(linkStateSchema.parse(state)).toBe(state);
    }
    const link = {
      linkId: LINK,
      url: 'https://invite.invitationhub.store/aarav-weds-meher/7n42DGM5Tflk9n8mt7Fhc7',
      state: 'ACTIVE',
      createdAt: '2026-12-16T10:00:00.000Z',
      invitationVersionId: VERSION,
    };
    expect(hostLinkSchema.parse(link)).toEqual(link);
    // no token/hash field is part of the shape: an extra key is rejected (strict)
    expect(hostLinkSchema.safeParse({ ...link, token: 'x'.repeat(22) }).success).toBe(false);
    expect(hostLinkSchema.safeParse({ ...link, state: 'EXPIRED' }).success).toBe(false);
    expect(
      revokeLinkResponseSchema.parse({
        linkId: LINK,
        state: 'REVOKED',
        revokedAt: '2026-12-16T10:01:00.000Z',
      }).state,
    ).toBe('REVOKED');
    expect(revokeLinkResponseSchema.safeParse({ linkId: LINK, state: 'ACTIVE', revokedAt: 'x' }).success).toBe(false);
  });

  it('public link shape: nullable url, enabled boolean, PUT body {enabled}', () => {
    expect(publicLinkSchema.parse({ url: null, enabled: false })).toEqual({
      url: null,
      enabled: false,
    });
    expect(
      publicLinkSchema.parse({
        url: 'https://invite.invitationhub.store/e/7n42DGM5Tflk9n8mt7Fhc7',
        enabled: true,
      }).enabled,
    ).toBe(true);
    expect(updatePublicLinkRequestSchema.parse({ enabled: true })).toEqual({ enabled: true });
    expect(updatePublicLinkRequestSchema.safeParse({}).success).toBe(false);
    expect(updatePublicLinkRequestSchema.safeParse({ enabled: 'yes' }).success).toBe(false);
  });

  it('resolve response carries exactly the resolve fields (no tenant, guest, hash or token)', () => {
    const body = {
      state: 'ACTIVE',
      eventId: EVENT,
      invitationVersionId: VERSION,
      og: {
        firstName: 'Asha',
        eventTitle: 'Aarav weds Meher',
        imageUrl: null,
        brandLine: null,
      },
      locale: 'en-IN',
      promoPageKey: null,
    };
    expect(resolveLinkResponseSchema.parse(body)).toEqual(body);
    expect(Object.keys(resolveLinkResponseSchema.parse(body)).sort()).toEqual([
      'eventId',
      'invitationVersionId',
      'locale',
      'og',
      'promoPageKey',
      'state',
    ]);
    expect(resolveLinkResponseSchema.safeParse({ ...body, tenantId: EVENT }).success).toBe(false);
    expect(resolveLinkResponseSchema.safeParse({ ...body, guestId: LINK }).success).toBe(false);
    expect(resolveLinkResponseSchema.safeParse({ ...body, token: 'x' }).success).toBe(false);
    expect(
      resolveLinkResponseSchema.safeParse({ ...body, state: 'EXPIRED' }).success,
    ).toBe(false);
    // OG carries first name + event title only (ADR-002 §8) — no phone or email field.
    expect(
      resolveLinkResponseSchema.safeParse({
        ...body,
        og: { ...body.og, email: 'a@b.invalid' },
      }).success,
    ).toBe(false);
  });
});
