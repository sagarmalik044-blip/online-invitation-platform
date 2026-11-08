import { db } from '@/lib/db';
import { requireEvent } from '@/lib/session';
import { decryptSecret } from '@/lib/crypto';
import { guestLimitFor, getPlan } from '@/lib/plans';
import { absoluteUrl } from '@/lib/utils';
import type { GuestRow } from '@/lib/guest-types';
import { GuestsWorkspace } from '@/components/dashboard/guests-workspace';

export const dynamic = 'force-dynamic';

export default async function GuestsPage({ params }: { params: { id: string } }) {
  const { event } = await requireEvent(params.id, `/dashboard/events/${params.id}/guests`);
  const guests = await db.guest.findMany({
    where: { eventId: event.id },
    include: { rsvp: true, checkIn: true },
    orderBy: [{ createdAt: 'desc' }]
  });

  const shareSlug = event.invitation?.shareSlug ?? '';
  const rows: GuestRow[] = guests.map((guest) => {
    const token = decryptSecret(guest.tokenEnc);
    return {
      id: guest.id,
      name: guest.name,
      phone: guest.phone,
      email: guest.email,
      groupName: guest.groupName,
      side: guest.side,
      status: guest.status,
      plusOnesAllowed: guest.plusOnesAllowed,
      mealPreference: guest.mealPreference,
      notes: guest.notes,
      createdAt: guest.createdAt.toISOString(),
      lastOpenedAt: guest.lastOpenedAt?.toISOString() ?? null,
      rsvp: guest.rsvp
        ? {
            response: guest.rsvp.response,
            attendees: guest.rsvp.attendees,
            mealPreference: guest.rsvp.mealPreference,
            message: guest.rsvp.message
          }
        : null,
      checkedInAt: guest.checkIn?.checkedInAt.toISOString() ?? null,
      guestUrl: token
        ? absoluteUrl(`/i/${shareSlug}?g=${encodeURIComponent(token)}`)
        : null,
      passUrl: token ? absoluteUrl(`/checkin/${encodeURIComponent(token)}`) : null
    };
  });

  const plan = getPlan(event.plan);

  return (
    <GuestsWorkspace
      eventId={event.id}
      eventTitle={event.title}
      shareSlug={shareSlug}
      guests={rows}
      guestLimit={guestLimitFor(event.plan)}
      planName={plan.name}
    />
  );
}
