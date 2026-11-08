import type { Metadata } from 'next';
import { db } from '@/lib/db';
import { requireEvent } from '@/lib/session';
import { getTemplate, eventTypeLabel } from '@/lib/templates';
import { formatEventDate, formatEventTime, toDateTimeLocal } from '@/lib/format';
import { getPlan, guestLimitFor } from '@/lib/plans';
import { absoluteUrl, safeJson } from '@/lib/utils';
import { EventSettings } from '@/components/dashboard/event-settings';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const { event } = await requireEvent(params.id, `/dashboard/events/${params.id}/settings`);
  return { title: `Settings · ${event.title}` };
}

export default async function EventSettingsPage({ params }: { params: { id: string } }) {
  const { event } = await requireEvent(params.id, `/dashboard/events/${params.id}/settings`);
  const template = getTemplate(event.invitation?.templateSlug ?? 'gulmohar');
  const plan = getPlan(event.plan);
  const guestCount = await db.guest.count({ where: { eventId: event.id } });
  const shareSlug = event.invitation?.shareSlug ?? '';

  return (
    <EventSettings
      eventId={event.id}
      shareSlug={shareSlug}
      published={Boolean(event.invitation?.published)}
      templateName={template.name}
      planName={plan.name.replace('Katha ', '')}
      guestLimit={guestLimitFor(event.plan)}
      guestCount={guestCount}
      event={{
        title: event.title,
        status: event.status,
        inviteUrl: absoluteUrl(shareSlug ? `/i/${shareSlug}` : '/dashboard'),
        startsAtLabel: `${formatEventDate(event.startsAt, event.timezone)} · ${formatEventTime(event.startsAt, event.timezone)} · ${eventTypeLabel(event.type)}`
      }}
      initial={{
        title: event.title,
        type: event.type,
        tagline: event.tagline ?? '',
        hosts: safeJson<string[]>(event.hosts, []).join(', '),
        story: event.story ?? '',
        startsAt: toDateTimeLocal(event.startsAt, event.timezone),
        endsAt: event.endsAt ? toDateTimeLocal(event.endsAt, event.timezone) : '',
        timezone: event.timezone,
        venueName: event.venueName ?? '',
        address: event.address ?? '',
        city: event.city ?? '',
        mapUrl: event.mapUrl ?? '',
        language: event.language,
        allowRsvp: event.invitation?.allowRsvp ?? true,
        allowWishes: event.invitation?.allowWishes ?? true,
        allowGifts: event.invitation?.allowGifts ?? false,
        rsvpDeadline: event.invitation?.rsvpDeadline
          ? toDateTimeLocal(event.invitation.rsvpDeadline, event.timezone).slice(0, 10)
          : ''
      }}
    />
  );
}
