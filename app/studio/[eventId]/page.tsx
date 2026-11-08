import type { Metadata } from 'next';
import { db } from '@/lib/db';
import { requireEvent } from '@/lib/session';
import { getPlan, guestLimitFor } from '@/lib/plans';
import { parseDesign } from '@/lib/invite';
import { toDateTimeLocal } from '@/lib/format';
import { absoluteUrl, safeJson } from '@/lib/utils';
import { StudioEditor } from '@/components/studio/studio-editor';
import type { StudioForm } from '@/components/studio/types';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const { event } = await requireEvent(params.id, `/studio/${params.id}`);
  return {
    title: `Studio · ${event.title}`,
    robots: { index: false, follow: false }
  };
}

export default async function StudioPage({ params }: { params: { id: string } }) {
  const { user, event } = await requireEvent(params.id, `/studio/${params.id}`);
  const plan = getPlan(event.plan);
  const design = parseDesign(event.invitation?.design);
  const guestCount = await db.guest.count({ where: { eventId: event.id } });
  const shareSlug = event.invitation?.shareSlug ?? '';
  const shareUrl = shareSlug ? absoluteUrl(`/i/${shareSlug}`) : '';

  const initialForm: StudioForm = {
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
    templateSlug: event.invitation?.templateSlug ?? 'gulmohar',
    eyebrow: design.eyebrow ?? '',
    message: design.message || event.invitation?.message || '',
    quote: design.quote ?? '',
    dressCode: design.dressCode ?? '',
    hashtag: design.hashtag ?? '',
    agenda: Array.isArray(design.agenda)
      ? design.agenda.map((item) => ({
          time: item.time ?? '',
          title: item.title ?? '',
          note: item.note ?? ''
        }))
      : [],
    allowRsvp: event.invitation?.allowRsvp ?? true,
    allowWishes: event.invitation?.allowWishes ?? true,
    allowGifts: event.invitation?.allowGifts ?? false,
    rsvpDeadline: event.invitation?.rsvpDeadline
      ? toDateTimeLocal(event.invitation.rsvpDeadline, event.timezone).slice(0, 10)
      : ''
  };

  return (
    <StudioEditor
      eventId={event.id}
      shareSlug={shareSlug}
      shareUrl={shareUrl}
      initialPublished={Boolean(event.invitation?.published)}
      initialStatus={event.status}
      planName={plan.name.replace('Katha ', '')}
      watermark={plan.watermark}
      guestLimit={guestLimitFor(event.plan)}
      guestCount={guestCount}
      userName={user.name}
      initialForm={initialForm}
    />
  );
}
