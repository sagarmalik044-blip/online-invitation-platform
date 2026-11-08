import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual
} from 'crypto';
import { tokenEncryptionKey } from './env';

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString('base64url');
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN).toString('base64url');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string) {
  try {
    const [scheme, salt, expected] = stored.split('$');
    if (scheme !== 'scrypt' || !salt || !expected) return false;
    const derived = scryptSync(password, salt, SCRYPT_KEYLEN);
    const expectedBuffer = Buffer.from(expected, 'base64url');
    if (derived.length !== expectedBuffer.length) return false;
    return timingSafeEqual(derived, expectedBuffer);
  } catch {
    return false;
  }
}

export function randomToken(bytes = 18) {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export function encryptSecret(plain: string) {
  const key = tokenEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

export function decryptSecret(payload: string) {
  try {
    const data = Buffer.from(payload, 'base64url');
    const iv = data.subarray(0, 12);
    const tag = data.subarray(12, 28);
    const encrypted = data.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', tokenEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function hashIp(ip: string | undefined | null) {
  if (!ip) return null;
  return createHash('sha256')
    .update(`katha-ip:${ip}:${process.env.NEXTAUTH_SECRET ?? 'local'}`)
    .digest('hex')
    .slice(0, 32);
}
