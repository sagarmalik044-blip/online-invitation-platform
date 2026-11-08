import { NextRequest } from 'next/server';
import { apiError, enforceRateLimit, isSameOrigin, json, readJson } from '@/lib/api';
import { db } from '@/lib/db';
import { createRazorpayOrder } from '@/lib/razorpay';
import { giftCheckoutSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const limited = enforceRateLimit(req, 'gift-checkout', 15, 60 * 60 * 1000);
  if (limited) return limited;

  const body = await readJson(req);
  const parsed = giftCheckoutSchema.safeParse(body);
  if (!parsed.success) return apiError('Please check the gift details', 422, parsed.error.flatten().fieldErrors);
  const input = parsed.data;

  const invitation = await db.invitation.findUnique({
    where: { shareSlug: input.shareSlug },
    include: { event: true }
  });
  if (!invitation || !invitation.published) return apiError('This invitation is not available.', 404);
  if (!invitation.allowGifts) return apiError('The hosts have not enabled gifting.', 403);

  try {
    const order = await createRazorpayOrder({
      amountCents: input.amountCents,
      receipt: `gift-${invitation.eventId.slice(-8)}-${Date.now().toString().slice(-6)}`,
      notes: {
        eventId: invitation.eventId,
        guestName: input.guestName,
        type: 'gift'
      }
    });

    const gift = await db.gift.create({
      data: {
        eventId: invitation.eventId,
        guestName: input.guestName,
        amountCents: input.amountCents,
        currency: 'INR',
        message: input.message || null,
        provider: order.demo ? 'DEMO' : 'RAZORPAY',
        providerOrderId: order.id,
        status: order.demo ? 'DEMO' : 'CREATED'
      }
    });

    return json({
      demo: order.demo,
      giftId: gift.id,
      keyId: order.demo ? null : process.env.RAZORPAY_KEY_ID,
      order: {
        id: order.id,
        amount: order.amount,
        currency: order.currency
      }
    });
  } catch (error) {
    console.error('gift checkout failed', error);
    return apiError('Could not start the gift payment. Please try again.', 502);
  }
}
