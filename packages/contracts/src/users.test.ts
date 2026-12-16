import { describe, expect, it } from 'vitest';
import { updateMeRequestSchema, userProfileSchema } from './index.ts';

describe('GET /v1/me profile shape (ENDPOINT_CATALOGUE_R1 §2; FR-USER-01)', () => {
  const valid = {
    userId: '01900000-0000-7000-8000-000000000101',
    email: 'host@example.invalid',
    emailVerified: false,
    name: 'Host Example',
    phone: '+919876543210',
    locale: 'en-IN',
  };

  it('accepts the contract shape with a phone and with a null phone', () => {
    expect(userProfileSchema.safeParse(valid).success).toBe(true);
    expect(userProfileSchema.safeParse({ ...valid, phone: null }).success).toBe(true);
  });

  it('rejects an unknown field, a bad email, a non-E.164 phone and a bad locale shape', () => {
    expect(userProfileSchema.safeParse({ ...valid, tenantId: 'x' }).success).toBe(false);
    expect(userProfileSchema.safeParse({ ...valid, email: 'not-an-email' }).success).toBe(false);
    expect(userProfileSchema.safeParse({ ...valid, phone: '9876543210' }).success).toBe(false);
    expect(userProfileSchema.safeParse({ ...valid, phone: '+0123456789' }).success).toBe(false);
    expect(userProfileSchema.safeParse({ ...valid, locale: 'English' }).success).toBe(false);
    expect(userProfileSchema.safeParse({ ...valid, locale: 'e' }).success).toBe(false);
  });
});

describe('PATCH /v1/me body (ENDPOINT_CATALOGUE_R1 §2: {name?, phone?, locale?})', () => {
  it('accepts each documented field alone and together, including phone: null to clear', () => {
    expect(updateMeRequestSchema.safeParse({ name: 'New Name' }).success).toBe(true);
    expect(updateMeRequestSchema.safeParse({ phone: '+919876543210' }).success).toBe(true);
    expect(updateMeRequestSchema.safeParse({ phone: null }).success).toBe(true);
    expect(updateMeRequestSchema.safeParse({ locale: 'hi-IN' }).success).toBe(true);
    expect(
      updateMeRequestSchema.safeParse({
        name: 'Asha Sharma',
        phone: null,
        locale: 'mr-IN',
      }).success,
    ).toBe(true);
  });

  it('rejects an empty body, a blank name and unknown fields (email is not editable here)', () => {
    expect(updateMeRequestSchema.safeParse({}).success).toBe(false);
    expect(updateMeRequestSchema.safeParse({ name: '' }).success).toBe(false);
    expect(updateMeRequestSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(updateMeRequestSchema.safeParse({ email: 'other@example.invalid' }).success).toBe(false);
    expect(updateMeRequestSchema.safeParse({ name: 'X', tenantId: 't' }).success).toBe(false);
    expect(updateMeRequestSchema.safeParse({ phone: '12345' }).success).toBe(false);
    expect(updateMeRequestSchema.safeParse({ locale: 42 }).success).toBe(false);
    expect(updateMeRequestSchema.safeParse({ name: null }).success).toBe(false);
  });

  it('strips nothing: strict object rejects an extra key next to a valid field', () => {
    expect(updateMeRequestSchema.safeParse({ name: 'Asha', role: 'admin' }).success).toBe(false);
  });
});
