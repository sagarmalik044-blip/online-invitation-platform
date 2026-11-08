import type { Metadata } from 'next';
import { db } from '@/lib/db';
import { requireEvent } from '@/lib/session';
import { getPlan } from '@/lib/plans';
import { razorpayConfigured } from '@/lib/razorpay';
import { EventBilling } from '@/components/dashboard/event-billing';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const { event } = await requireEvent(params.id, `/dashboard/events/${params.id}/billing`);
  return { title: `Plan & billing · ${event.title}` };
}

export default async function EventBillingPage({ params }: { params: { id: string } }) {
  const { user, event } = await requireEvent(params.id, `/dashboard/events/${params.id}/billing`);
  const [guestCount, orders, profile] = await Promise.all([
    db.guest.count({ where: { eventId: event.id } }),
    db.order.findMany({
      where: { eventId: event.id, userId: user.id },
      orderBy: { createdAt: 'desc' }
    }),
    db.user.findUnique({ where: { id: user.id }, select: { phone: true } })
  ]);

  return (
    <EventBilling
      eventId={event.id}
      eventTitle={event.title}
      currentPlan={getPlan(event.plan).id}
      guestCount={guestCount}
      paymentsLive={razorpayConfigured()}
      customer={{
        name: user.name,
        email: user.email,
        phone: profile?.phone ?? null
      }}
      orders={orders.map((order) => ({
        id: order.id,
        plan: order.plan,
        amountCents: order.amountCents,
        currency: order.currency,
        status: order.status,
        provider: order.provider,
        createdAt: order.createdAt.toISOString()
      }))}
    />
  );
}
