import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { isSettledRazorpayEvent, verifyRazorpayWebhook } from '@/lib/razorpay';

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const signature = req.headers.get('x-razorpay-signature');
  if (!verifyRazorpayWebhook(raw, signature)) {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
  }

  let payload: {
    event?: string;
    payload?: {
      payment?: { entity?: { id?: string; order_id?: string; amount?: number; status?: string } };
      order?: { entity?: { id?: string } };
    };
  };
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const eventName = payload.event ?? '';
  const payment = payload.payload?.payment?.entity;
  const orderId = payment?.order_id ?? payload.payload?.order?.entity?.id;
  if (!orderId) return NextResponse.json({ received: true, ignored: true });

  // Only a captured payment or a paid order is settled money. An authorized
  // payment can still be captured later or fail to capture, so it must never
  // unlock a plan or mark a gift as paid.
  if (!isSettledRazorpayEvent(eventName)) {
    return NextResponse.json({ received: true, ignored: true });
  }

  const order = await db.order.findFirst({ where: { providerOrderId: orderId } });
  if (order) {
    if (order.status !== 'PAID') {
      await db.order.update({
        where: { id: order.id },
        data: { status: 'PAID', providerPaymentId: payment?.id ?? null }
      });
      if (order.eventId) {
        await db.event.update({ where: { id: order.eventId }, data: { plan: order.plan } });
      }
    } else if (payment?.id && !order.providerPaymentId) {
      // A captured event can arrive after order.paid; keep the payment id for
      // reconciliation without re-activating the plan.
      await db.order.update({
        where: { id: order.id },
        data: { providerPaymentId: payment.id }
      });
    }
    return NextResponse.json({ received: true, type: 'plan' });
  }

  const gift = await db.gift.findFirst({ where: { providerOrderId: orderId } });
  if (gift) {
    if (gift.status !== 'PAID') {
      await db.gift.update({
        where: { id: gift.id },
        data: { status: 'PAID', providerPaymentId: payment?.id ?? null }
      });
    } else if (payment?.id && !gift.providerPaymentId) {
      await db.gift.update({
        where: { id: gift.id },
        data: { providerPaymentId: payment.id }
      });
    }
    return NextResponse.json({ received: true, type: 'gift' });
  }

  return NextResponse.json({ received: true, unmatched: true });
}
