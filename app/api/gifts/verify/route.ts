import { NextRequest } from 'next/server';
import { apiError, isSameOrigin, json, readJson } from '@/lib/api';
import { db } from '@/lib/db';
import { razorpayConfigured, verifyRazorpaySignature } from '@/lib/razorpay';

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const body = await readJson(req);
  const orderId = typeof body?.orderId === 'string' ? body.orderId : '';
  const paymentId = typeof body?.paymentId === 'string' ? body.paymentId : '';
  const signature = typeof body?.signature === 'string' ? body.signature : '';
  const giftId = typeof body?.giftId === 'string' ? body.giftId : '';
  if (!orderId || !paymentId || !signature || !giftId) return apiError('Payment details are incomplete', 422);

  const gift = await db.gift.findFirst({ where: { id: giftId, providerOrderId: orderId } });
  if (!gift) return apiError('Gift not found', 404);
  if (gift.status === 'PAID') return json({ paid: true, already: true });

  if (!razorpayConfigured() || !verifyRazorpaySignature(orderId, paymentId, signature)) {
    return apiError('We could not verify this gift payment.', 400);
  }

  await db.gift.update({
    where: { id: gift.id },
    data: { status: 'PAID', providerPaymentId: paymentId }
  });

  return json({ paid: true, guestName: gift.guestName, amountCents: gift.amountCents });
}
