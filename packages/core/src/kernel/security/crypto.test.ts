import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  CAPABILITY_TOKEN_ALPHABET,
  CAPABILITY_TOKEN_LENGTH,
  createSecretBox,
  generateCapabilityToken,
  hashCapabilityToken,
  isCapabilityToken,
  parseTokenKeyRing,
  secureEquals,
  type EntropySource,
} from './crypto.ts';

/**
 * P6-06 — capability token format/entropy and the secret box (ADR-002 §1; SC-42;
 * KERNEL.md §13).
 */

function deterministicEntropy(bytes: Buffer): EntropySource {
  return () => Buffer.from(bytes);
}

describe('capability tokens (ADR-002 §1: 128 bits, 22-char base62)', () => {
  it('generates 22 base62 characters', () => {
    for (let i = 0; i < 200; i += 1) {
      const token = generateCapabilityToken();
      expect(token).toHaveLength(CAPABILITY_TOKEN_LENGTH);
      expect(isCapabilityToken(token)).toBe(true);
      for (const ch of token) expect(CAPABILITY_TOKEN_ALPHABET).toContain(ch);
    }
  });

  it('encodes the 128 bits big-endian in base62, padded on the left with 0', () => {
    const zeros = Buffer.alloc(16, 0);
    expect(generateCapabilityToken(deterministicEntropy(zeros))).toBe('0'.repeat(22));
    const one = Buffer.alloc(16, 0);
    one[15] = 1;
    expect(generateCapabilityToken(deterministicEntropy(one))).toBe(`${'0'.repeat(21)}1`);
    const max = Buffer.alloc(16, 0xff);
    const token = generateCapabilityToken(deterministicEntropy(max));
    expect(token).toHaveLength(22);
    // 2^128 - 1 in base62 (measured; 62^22 > 2^128 > 62^21).
    expect(token).toBe('7n42DGM5Tflk9n8mt7Fhc7');
  });

  it('rejects anything that is not exactly 22 base62 characters', () => {
    for (const bad of [
      '',
      'short',
      '0'.repeat(21),
      '0'.repeat(23),
      `${'0'.repeat(21)}-`,
      `${'0'.repeat(21)}_`,
      `${'0'.repeat(21)} `,
      'ab/DEFGHIJKLMNOPQRSTUV',
    ]) {
      expect(isCapabilityToken(bad), JSON.stringify(bad)).toBe(false);
    }
  });

  it('has 128 bits of entropy: distinct 16-byte inputs give distinct tokens and the output covers the space', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 5000; i += 1) {
      seen.add(generateCapabilityToken());
    }
    // Collision probability at 5000 draws from 2^128 is ~0; a weak generator would repeat.
    expect(seen.size).toBe(5000);
    // No character is missing across the sample: all 62 alphabet characters occur.
    const chars = new Set<string>();
    for (const token of seen) for (const ch of token) chars.add(ch);
    expect(chars.size).toBe(62);
    // 2^128 / 62^21 = 7.79, so the first character is one of the first 8 alphabet characters
    // ('0'..'7') and the sample covers all of them; a weak or misaligned generator would not.
    const firstChars = new Set([...seen].map((t) => t.charAt(0)));
    expect(firstChars.size).toBe(8);
    expect([...firstChars].every((ch) => CAPABILITY_TOKEN_ALPHABET.indexOf(ch) <= 7)).toBe(true);
  });

  it('hashes to the 32-byte SHA-256 of the token string (hash-only lookup)', () => {
    const token = generateCapabilityToken();
    const hash = hashCapabilityToken(token);
    expect(hash).toHaveLength(32);
    expect(hashCapabilityToken(token).equals(hash)).toBe(true);
    expect(
      hashCapabilityToken(`${token.slice(0, 21)}${token[21] === 'A' ? 'B' : 'A'}`).equals(hash),
    ).toBe(false);
  });

  it('secureEquals compares in constant time semantics (equal → true, different length → false)', () => {
    expect(secureEquals('token-value-123', 'token-value-123')).toBe(true);
    expect(secureEquals('token-value-123', 'token-value-124')).toBe(false);
    expect(secureEquals('short', 'longer-value')).toBe(false);
  });
});

describe('secret box (AES-256-GCM, key id prefix, AAD = link id — SC-42)', () => {
  const kid1 = Buffer.alloc(32, 1);
  const kid2 = Buffer.alloc(32, 2);
  const ring = parseTokenKeyRing({
    keysJson: JSON.stringify({
      k1: kid1.toString('base64'),
      k2: kid2.toString('base64'),
    }),
    activeKid: 'k2',
  });
  const box = createSecretBox(ring);

  it('parses the key ring and refuses malformed input without echoing key material', () => {
    expect(box.activeKid).toBe('k2');
    expect([...box.keyIds].sort()).toEqual(['k1', 'k2']);

    const bad = [
      { keysJson: 'not json', activeKid: 'k1' },
      { keysJson: '[]', activeKid: 'k1' },
      { keysJson: JSON.stringify({ k1: 'not base64!!' }), activeKid: 'k1' },
      { keysJson: JSON.stringify({ k1: Buffer.alloc(31, 1).toString('base64') }), activeKid: 'k1' },
      { keysJson: JSON.stringify({ k1: kid1.toString('base64') }), activeKid: 'k9' },
      { keysJson: JSON.stringify({}), activeKid: 'k1' },
      { keysJson: JSON.stringify({ 'bad kid': kid1.toString('base64') }), activeKid: 'k1' },
    ];
    for (const input of bad) {
      expect(() => parseTokenKeyRing(input), JSON.stringify(input)).toThrow(TypeError);
    }
    try {
      parseTokenKeyRing({
        keysJson: JSON.stringify({ k1: Buffer.alloc(31, 7).toString('base64') }),
        activeKid: 'k1',
      });
    } catch (error) {
      expect((error as Error).message).not.toContain(Buffer.alloc(31, 7).toString('base64'));
    }
  });

  it('round-trips a token with AAD = link id and stores the kid prefix', () => {
    const linkId = '01900000-0000-7000-8000-000000000702';
    const token = generateCapabilityToken();
    const { keyId, ciphertext } = box.encrypt(Buffer.from(token, 'utf8'), linkId);
    expect(keyId).toBe('k2');
    expect(box.keyIdOf(ciphertext)).toBe('k2');
    expect(ciphertext.subarray(0, 6).toString('utf8')).toBe('v1:k2:');
    expect(ciphertext.toString('latin1')).not.toContain(token);
    const out = box.decrypt(ciphertext, linkId);
    expect(out.keyId).toBe('k2');
    expect(out.plaintext.toString('utf8')).toBe(token);
  });

  it('binds the ciphertext to the link id (AAD) and detects tampering', () => {
    const token = 'A'.repeat(22);
    const { ciphertext } = box.encrypt(Buffer.from(token, 'utf8'), 'link-a');
    expect(() => box.decrypt(ciphertext, 'link-b')).toThrow();
    const tampered = Buffer.from(ciphertext);
    const last = tampered.length - 1;
    tampered[last] = (tampered[last] ?? 0) ^ 0x01;
    expect(() => box.decrypt(tampered, 'link-a')).toThrow();
    expect(() => box.decrypt(Buffer.from('not-an-envelope', 'utf8'), 'link-a')).toThrow();
  });

  it('decrypts an old kid after rotation and re-encrypts under the active kid', () => {
    const linkId = 'link-rotation';
    const token = 'B'.repeat(22);
    const old = box.encrypt(Buffer.from(token, 'utf8'), linkId, 'k1');
    expect(old.keyId).toBe('k1');
    const decrypted = box.decrypt(old.ciphertext, linkId);
    expect(decrypted.plaintext.toString('utf8')).toBe(token);
    const reencrypted = box.encrypt(decrypted.plaintext, linkId);
    expect(reencrypted.keyId).toBe('k2');
    expect(box.decrypt(reencrypted.ciphertext, linkId).plaintext.toString('utf8')).toBe(token);

    // A ring without k1 cannot decrypt the old ciphertext: that is why RB-06 keeps the old
    // key readable until the re-encrypt job reports zero rows on it.
    const onlyK2 = createSecretBox(
      parseTokenKeyRing({
        keysJson: JSON.stringify({ k2: kid2.toString('base64') }),
        activeKid: 'k2',
      }),
    );
    expect(() => onlyK2.decrypt(old.ciphertext, linkId)).toThrow(/not in the key ring/);
  });

  it('uses a fresh random 96-bit IV per encryption', () => {
    const a = box.encrypt(Buffer.from('same', 'utf8'), 'link-a');
    const b = box.encrypt(Buffer.from('same', 'utf8'), 'link-a');
    expect(a.ciphertext.equals(b.ciphertext)).toBe(false);
    // 6-byte prefix + 12-byte IV
    expect(a.ciphertext.subarray(6, 18).equals(b.ciphertext.subarray(6, 18))).toBe(false);
    expect(randomBytes(1).length).toBe(1);
  });
});
