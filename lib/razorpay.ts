import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { razorpayConfigured, serverEnv } from './env';

export { razorpayConfigured } from './env';

export type RazorpayOrder = {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
  demo: boolean;
  keyId?: string;
};

function authHeader() {
  return `Basic ${Buffer.from(`${serverEnv.razorpayKeyId}:${serverEnv.razorpayKeySecret}`).toString('base64')}`;
}

export function demoOrderId() {
  return `demo_${randomBytes(8).toString('hex')}`;
}

/**
 * Razorpay webhook events that represent settled money. An authorization is
 * not settlement: it can still be captured later or fail to capture.
 */
export function isSettledRazorpayEvent(eventName: string) {
  return eventName === 'payment.captured' || eventName === 'order.paid';
}

export async function createRazorpayOrder(params: {
  amountCents: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrder> {
  if (!razorpayConfigured()) {
    return {
      id: demoOrderId(),
      amount: params.amountCents,
      currency: 'INR',
      receipt: params.receipt,
      status: 'created',
      demo: true
    };
  }

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader()
    },
    body: JSON.stringify({
      amount: params.amountCents,
      currency: 'INR',
      receipt: params.receipt.slice(0, 40),
      notes: params.notes ?? {},
      payment_capture: 1
    }),
    cache: 'no-store'
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Razorpay order failed (${response.status}): ${body.slice(0, 200)}`);
  }

  const order = (await response.json()) as {
    id: string;
    amount: number;
    currency: string;
    receipt: string;
    status: string;
  };

  return { ...order, demo: false, keyId: serverEnv.razorpayKeyId };
}

export function verifyRazorpaySignature(orderId: string, paymentId: string, signature: string) {
  if (!razorpayConfigured()) return false;
  const expected = createHmac('sha256', serverEnv.razorpayKeySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

export function verifyRazorpayWebhook(rawBody: string, signature: string | null) {
  if (!serverEnv.razorpayWebhookSecret || !signature) return false;
  const expected = createHmac('sha256', serverEnv.razorpayWebhookSecret)
    .update(rawBody)
    .digest('hex');
  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

export function splitGift(amountCents: number) {
  const platformFee = Math.round((amountCents * serverEnv.giftCutPct) / 100);
  return {
    platformFee,
    hostAmount: amountCents - platformFee,
    currency: 'INR'
  };
}

export function isDemoPaymentAllowed() {
  return !razorpayConfigured();
}
