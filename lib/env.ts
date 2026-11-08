import { createHash } from 'crypto';

export const serverEnv = {
  appUrl: (process.env.APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000').replace(
    /\/$/,
    ''
  ),
  demoMode: process.env.DEMO_MODE !== 'false',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID ?? '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET ?? '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? '',
  whatsappToken: process.env.WHATSAPP_TOKEN ?? '',
  whatsappPhoneId: process.env.WHATSAPP_PHONE_ID ?? '',
  resendKey: process.env.RESEND_API_KEY ?? '',
  emailFrom: process.env.EMAIL_FROM || 'Katha <hello@katha.events>',
  openaiKey: process.env.OPENAI_API_KEY ?? '',
  openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  giftCutPct: Number(process.env.PLATFORM_GIFT_CUT_PCT || 5)
};

export function isDummyKey(value: string) {
  const normalized = value.toLowerCase();
  return (
    !value ||
    normalized.includes('dummy') ||
    normalized.includes('replace') ||
    normalized.includes('xxx') ||
    normalized.includes('local_only')
  );
}

export function razorpayConfigured() {
  return (
    !serverEnv.demoMode &&
    !isDummyKey(serverEnv.razorpayKeyId) &&
    !isDummyKey(serverEnv.razorpayKeySecret)
  );
}

export function whatsappConfigured() {
  return (
    !serverEnv.demoMode &&
    !isDummyKey(serverEnv.whatsappToken) &&
    !isDummyKey(serverEnv.whatsappPhoneId)
  );
}

export function aiConfigured() {
  return !serverEnv.demoMode && !isDummyKey(serverEnv.openaiKey);
}

export function emailConfigured() {
  return !serverEnv.demoMode && !isDummyKey(serverEnv.resendKey);
}

/**
 * Derives a stable 32-byte token encryption key. Prefer TOKEN_ENCRYPTION_KEY
 * (base64, 32 bytes) in every environment. The fallback keeps local setups
 * working while making it obvious that a real secret should be configured.
 */
export function tokenEncryptionKey() {
  const raw = process.env.TOKEN_ENCRYPTION_KEY ?? '';
  if (raw) {
    try {
      const decoded = Buffer.from(raw, 'base64');
      if (decoded.length === 32) return decoded;
    } catch {
      // fall through
    }
  }
  const seed = process.env.NEXTAUTH_SECRET || 'katha-local-development-key';
  return createHash('sha256').update(`katha-token:${seed}`).digest();
}
