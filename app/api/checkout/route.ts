import { NextRequest } from 'next/server';
import { apiError, enforceRateLimit, isSameOrigin, json, readJson, requireSession } from '@/lib/api';
import { db } from '@/lib/db';
import { PLAN_PRICES } from '@/lib/plans';
import { createRazorpayOrder } from '@/lib/razorpay';
import { checkoutSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to upgrade', 401);
  const limited = enforceRateLimit(req, `checkout:${session.id}`, 20, 60 * 60 * 1000);
  if (limited) return limited;

  const body = await readJson(req);
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) return apiError('Choose a valid plan', 422, parsed.error.flatten().fieldErrors);
  const { eventId, plan } = parsed.data;

  const event = await db.event.findFirst({
    where: { id: eventId, ownerId: session.id },
    select: { id: true, title: true, plan: true }
  });
  if (!event) return apiError('Event not found', 404);
  if (event.plan === plan) return apiError('This event is already on that plan.', 409);

  const amountCents = PLAN_PRICES[plan];
  if (!amountCents) return apiError('That plan is not available for purchase.', 422);

  try {
    const razorpayOrder = await createRazorpayOrder({
      amountCents,
      receipt: `katha-${event.id.slice(-8)}-${Date.now().toString().slice(-6)}`,
      notes: { eventId: event.id, plan, userId: session.id }
    });

    const order = await db.order.create({
      data: {
        userId: session.id,
        eventId: event.id,
        plan,
        amountCents,
        currency: 'INR',
        status: 'CREATED',
        provider: razorpayOrder.demo ? 'DEMO' : 'RAZORPAY',
        providerOrderId: razorpayOrder.id
      }
    });

    return json({
      orderId: order.id,
      demo: razorpayOrder.demo,
      keyId: razorpayOrder.demo ? null : process.env.RAZORPAY_KEY_ID,
      order: {
        id: razorpayOrder.id,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency
      },
      plan,
      eventTitle: event.title
    });
  } catch (error) {
    console.error('checkout failed', error);
    return apiError('Could not start the payment. Please try again.', 502);
  }
}
