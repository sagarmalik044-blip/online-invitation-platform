import { describe, expect, it } from 'vitest';
import {
  authMethodsResponseSchema,
  errorEnvelopeSchema,
  moneySchema,
  pageSchema,
  requestIdSchema,
} from './index.ts';

describe('shared contract primitives (API_CONVENTIONS §3-§6)', () => {
  it('X-Request-Id accepts a UUID or a ULID and nothing else', () => {
    expect(requestIdSchema.safeParse('018f5b3c-9c1b-7a3e-8c1a-2b3c4d5e6f70').success).toBe(true);
    expect(requestIdSchema.safeParse('01J2ZK3M4N5P6Q7R8S9T0V1W2X').success).toBe(true);
    expect(requestIdSchema.safeParse('123').success).toBe(false);
  });

  it('money is an integer string, never a JSON number (§4)', () => {
    expect(moneySchema.safeParse({ amountMinor: '199900', currency: 'INR' }).success).toBe(true);
    expect(moneySchema.safeParse({ amountMinor: 199900, currency: 'INR' }).success).toBe(false);
    expect(moneySchema.safeParse({ amountMinor: '19.99', currency: 'INR' }).success).toBe(false);
    expect(moneySchema.safeParse({ amountMinor: '199900', currency: 'rupee' }).success).toBe(false);
  });

  it('a page is a cursor and a has-more flag, nothing else', () => {
    expect(pageSchema.safeParse({ nextCursor: null, hasMore: false }).success).toBe(true);
    expect(pageSchema.safeParse({ nextCursor: 'c1', hasMore: true }).success).toBe(true);
    expect(pageSchema.safeParse({ nextCursor: 'c1', hasMore: true, total: 10 }).success).toBe(
      false,
    );
  });
});

describe('the error envelope (Bible §9)', () => {
  it('accepts a registry code with and without details', () => {
    expect(
      errorEnvelopeSchema.safeParse({
        error: { code: 'NOT_FOUND', message: 'Not found.', requestId: 'x' },
      }).success,
    ).toBe(true);
    expect(
      errorEnvelopeSchema.safeParse({
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Bad.',
          details: { fields: [] },
          requestId: 'x',
        },
      }).success,
    ).toBe(true);
  });

  it('rejects an unknown code and any extra top-level key', () => {
    expect(
      errorEnvelopeSchema.safeParse({ error: { code: 'MADE_UP', message: 'x', requestId: 'y' } })
        .success,
    ).toBe(false);
    expect(
      errorEnvelopeSchema.safeParse({
        error: { code: 'NOT_FOUND', message: 'x', requestId: 'y', stack: 'nope' },
      }).success,
    ).toBe(false);
  });
});

describe('GET /v1/auth/methods response (ENDPOINT_CATALOGUE_R1 §1)', () => {
  const valid = {
    realm: 'customer',
    methods: { emailPassword: true, magicLink: true, facebook: true, google: false },
    turnstileSiteKey: '1x00000000000000000000AA',
  };

  it('accepts the contract shape', () => {
    expect(authMethodsResponseSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects an unknown realm, an unknown method and a missing field', () => {
    expect(authMethodsResponseSchema.safeParse({ ...valid, realm: 'guest' }).success).toBe(false);
    expect(
      authMethodsResponseSchema.safeParse({
        ...valid,
        methods: { ...valid.methods, phoneOtp: true },
      }).success,
    ).toBe(false);
    const withoutKey = { realm: valid.realm, methods: valid.methods };
    expect(authMethodsResponseSchema.safeParse(withoutKey).success).toBe(false);
  });
});
