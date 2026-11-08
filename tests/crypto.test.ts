import { afterEach, describe, expect, it } from 'vitest';
import {
  decryptSecret,
  encryptSecret,
  hashIp,
  hashPassword,
  hashToken,
  randomToken,
  verifyPassword
} from '@/lib/crypto';

const originalKey = process.env.TOKEN_ENCRYPTION_KEY;
const originalSecret = process.env.NEXTAUTH_SECRET;

afterEach(() => {
  if (originalKey === undefined) delete process.env.TOKEN_ENCRYPTION_KEY;
  else process.env.TOKEN_ENCRYPTION_KEY = originalKey;
  if (originalSecret === undefined) delete process.env.NEXTAUTH_SECRET;
  else process.env.NEXTAUTH_SECRET = originalSecret;
});

describe('password hashing', () => {
  it('creates a salted scrypt hash that verifies', () => {
    const stored = hashPassword('demo1234');
    expect(stored).toMatch(/^scrypt\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    expect(verifyPassword('demo1234', stored)).toBe(true);
    expect(verifyPassword('wrong-password', stored)).toBe(false);
  });

  it('uses a fresh salt for every hash', () => {
    expect(hashPassword('demo1234')).not.toBe(hashPassword('demo1234'));
  });

  it('rejects malformed stored hashes instead of throwing', () => {
    expect(verifyPassword('demo1234', '')).toBe(false);
    expect(verifyPassword('demo1234', 'bcrypt$salt$hash')).toBe(false);
    expect(verifyPassword('demo1234', 'scrypt$only-salt')).toBe(false);
  });
});

describe('guest tokens and secret encryption', () => {
  it('creates random URL-safe tokens and stable hashes', () => {
    const token = randomToken(18);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token.length).toBeGreaterThan(20);
    expect(hashToken(token)).toHaveLength(64);
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(`${token}x`)).not.toBe(hashToken(token));
  });

  it('encrypts and decrypts a guest token with AES-GCM', () => {
    process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
    const payload = encryptSecret('demo-guest-rohan-2026');
    expect(payload).not.toContain('demo-guest-rohan-2026');
    expect(decryptSecret(payload)).toBe('demo-guest-rohan-2026');
  });

  it('returns null for a tampered payload', () => {
    process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
    const payload = encryptSecret('secret');
    const tampered = `${payload.slice(0, -2)}aa`;
    expect(decryptSecret(tampered)).toBeNull();
    expect(decryptSecret('not-a-valid-payload')).toBeNull();
  });

  it('derives a stable IP hash without exposing the raw address', () => {
    process.env.NEXTAUTH_SECRET = 'test-secret';
    const hash = hashIp('203.0.113.42');
    expect(hash).toHaveLength(32);
    expect(hash).not.toContain('203.0.113.42');
    expect(hashIp('203.0.113.42')).toBe(hash);
    expect(hashIp('203.0.113.43')).not.toBe(hash);
    expect(hashIp(null)).toBeNull();
  });
});
