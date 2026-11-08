import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, CalendarDays, MapPin, Users } from 'lucide-react';
import { db } from '@/lib/db';
import { requireEvent } from '@/lib/session';
import { getTemplate, eventTypeLabel } from '@/lib/templates';
import { formatEventDate, formatEventTime } from '@/lib/format';
import { getPlan } from '@/lib/plans';
import { absoluteUrl } from '@/lib/utils';
import { EventActions } from '@/components/dashboard/event-actions';
import { EventTabs } from '@/components/dashboard/event-tabs';
import { StatusBadge } from '@/components/ui/badge';

type Props = {
  children: React.ReactNode;
  params: { id: string };
};

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const { event } = await requireEvent(params.id);
  return { title: event.title };
}

export default async function EventLayout({ children, params }: Props) {
  const { event } = await requireEvent(params.id, `/dashboard/events/${params.id}`);
  const template = getTemplate(event.invitation?.templateSlug ?? 'gulmohar');
  const plan = getPlan(event.plan);
  const shareSlug = event.invitation?.shareSlug ?? null;
  const inviteUrl = absoluteUrl(shareSlug ? `/i/${shareSlug}` : '/dashboard');

  const [guestCount, wishCount, pendingCount] = await Promise.all([
    db.guest.count({ where: { eventId: event.id } }),
    db.wish.count({ where: { eventId: event.id } }),
    db.guest.count({ where: { eventId: event.id, status: { in: ['PENDING', 'OPENED'] } } })
  ]);

  return (
    <div>
      <div className="h-[4px] w-full print:hidden" style={{ background: template.palette.accent }} />
      <div className="border-b border-line bg-paper-light print:hidden">
        <div className="px-4 pb-5 pt-4 md:px-7 md:pb-6 md:pt-5">
          <Link
            href="/dashboard/events"
            className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint transition-colors hover:text-vermilion"
          >
            <ArrowLeft className="h-3 w-3" /> All events
          </Link>

          <div className="mt-4 flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={event.status} />
                <span className="font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint">
                  {eventTypeLabel(event.type)}
                </span>
                <span aria-hidden className="h-2.5 w-px bg-line" />
                <span className="font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint">
                  {plan.name.replace('Katha ', '')} plan
                </span>
              </div>
              <h1 className="mt-2.5 font-display text-[clamp(2rem,4.4vw,3.6rem)] leading-[0.94] tracking-[-0.05em]">
                {event.title}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-ink-soft">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-vermilion" />
                  {formatEventDate(event.startsAt, event.timezone)} · {formatEventTime(event.startsAt, event.timezone)}
                </span>
                {event.venueName || event.city ? (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-vermilion" />
                    {[event.venueName, event.city].filter(Boolean).join(', ')}
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-vermilion" />
                  {guestCount} guests invited
                </span>
              </div>
            </div>
            <EventActions
              eventId={event.id}
              status={event.status}
              shareSlug={shareSlug}
              inviteUrl={inviteUrl}
              published={Boolean(event.invitation?.published)}
            />
          </div>
        </div>

        <EventTabs
          eventId={event.id}
          counts={{ guests: guestCount, wishes: wishCount, pending: pendingCount }}
        />
      </div>

      <div>{children}</div>
    </div>
  );
}
