import { NextRequest } from 'next/server';
import { apiError, isSameOrigin, json, readJson, requireSession } from '@/lib/api';
import { db } from '@/lib/db';
import { razorpayConfigured, verifyRazorpaySignature } from '@/lib/razorpay';

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to confirm the payment', 401);
  const body = await readJson(req);
  const orderId = typeof body?.orderId === 'string' ? body.orderId : '';
  if (!orderId) return apiError('orderId is required', 422);

  const order = await db.order.findFirst({
    where: { id: orderId, userId: session.id },
    include: { event: { select: { id: true } } }
  });
  if (!order) return apiError('Order not found', 404);
  if (order.status === 'PAID') return json({ paid: true, already: true, plan: order.plan });

  const isDemo = order.provider === 'DEMO';
  if (!isDemo) {
    const paymentId = typeof body?.paymentId === 'string' ? body.paymentId : '';
    const signature = typeof body?.signature === 'string' ? body.signature : '';
    if (!paymentId || !signature || !order.providerOrderId) {
      return apiError('Payment details are incomplete', 422);
    }
    if (!razorpayConfigured() || !verifyRazorpaySignature(order.providerOrderId, paymentId, signature)) {
      return apiError('We could not verify this payment.', 400);
    }
    await db.order.update({
      where: { id: order.id },
      data: { status: 'PAID', providerPaymentId: paymentId }
    });
  } else {
    if (process.env.DEMO_MODE === 'false') {
      return apiError('Demo activation is disabled.', 403);
    }
    await db.order.update({
      where: { id: order.id },
      data: { status: 'PAID', providerPaymentId: `demo_${order.id}` }
    });
  }

  if (order.eventId) {
    await db.event.update({ where: { id: order.eventId }, data: { plan: order.plan } });
  }

  return json({ paid: true, plan: order.plan, demo: isDemo });
}
