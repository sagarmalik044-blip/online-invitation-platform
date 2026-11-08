import type { Metadata } from 'next';
import { db } from '@/lib/db';
import { requireEvent } from '@/lib/session';
import { formatEventDate, formatEventTime } from '@/lib/format';
import { CheckinDesk, type CheckinRow } from '@/components/dashboard/checkin-desk';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const { event } = await requireEvent(params.id, `/dashboard/events/${params.id}/checkin`);
  return { title: `Check-in · ${event.title}` };
}

export default async function CheckinPage({ params }: { params: { id: string } }) {
  const { user, event } = await requireEvent(params.id, `/dashboard/events/${params.id}/checkin`);
  const guests = await db.guest.findMany({
    where: { eventId: event.id },
    include: { rsvp: true, checkIn: true },
    orderBy: { name: 'asc' }
  });

  const rows: CheckinRow[] = guests.map((guest) => ({
    id: guest.id,
    name: guest.name,
    phone: guest.phone,
    email: guest.email,
    groupName: guest.groupName,
    side: guest.side,
    status: guest.status,
    plusOnesAllowed: guest.plusOnesAllowed,
    mealPreference: guest.mealPreference ?? guest.rsvp?.mealPreference ?? null,
    party: guest.rsvp?.attendees ?? null,
    rsvpResponse: guest.rsvp?.response ?? null,
    checkedInAt: guest.checkIn?.checkedInAt.toISOString() ?? null,
    checkedInBy: guest.checkIn?.checkedInBy ?? null
  }));

  return (
    <CheckinDesk
      eventId={event.id}
      eventTitle={event.title}
      eventMeta={`${formatEventDate(event.startsAt, event.timezone)} · ${formatEventTime(event.startsAt, event.timezone)}`}
      venue={[event.venueName, event.city].filter(Boolean).join(', ') || null}
      guests={rows}
      staffName={user.name}
    />
  );
}
