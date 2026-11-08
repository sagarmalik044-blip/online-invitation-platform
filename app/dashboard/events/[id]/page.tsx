import Link from 'next/link';
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Eye,
  Heart,
  MapPin,
  MessageCircle,
  PencilLine,
  Send,
  Sparkles,
  TicketCheck,
  UserRoundCheck,
  Users
} from 'lucide-react';
import { db } from '@/lib/db';
import { requireEvent } from '@/lib/session';
import { getTemplate, eventTypeLabel } from '@/lib/templates';
import { getPlan } from '@/lib/plans';
import { formatCurrency, formatEventDate, formatEventTime, formatNumber, percent, plural } from '@/lib/format';
import { defaultAgenda, parseDesign } from '@/lib/invite';
import { absoluteUrl, relativeTime } from '@/lib/utils';
import { StatCard } from '@/components/dashboard/stat-card';
import { Panel, PanelLink, ProgressBar } from '@/components/dashboard/panel';
import { StatusBadge } from '@/components/ui/badge';
import { TemplateCover } from '@/components/templates/template-card';
import { CopyButton } from '@/components/ui/copy-button';
import { ButtonLink } from '@/components/ui/button-link';

export const dynamic = 'force-dynamic';

export default async function EventOverviewPage({ params }: { params: { id: string } }) {
  const { event } = await requireEvent(params.id, `/dashboard/events/${params.id}`);
  const template = getTemplate(event.invitation?.templateSlug ?? 'gulmohar');
  const plan = getPlan(event.plan);
  const design = parseDesign(event.invitation?.design);

  const [
    statusGroups,
    attendingAggregate,
    guestCount,
    checkInCount,
    wishCount,
    giftAggregate,
    orders,
    recentReplies,
    latestWishes,
    messages,
    mealGroups
  ] = await Promise.all([
    db.guest.groupBy({ by: ['status'], where: { eventId: event.id }, _count: { _all: true } }),
    db.rsvp.aggregate({
      where: { response: 'ATTENDING', guest: { eventId: event.id } },
      _sum: { attendees: true }
    }),
    db.guest.count({ where: { eventId: event.id } }),
    db.checkIn.count({ where: { eventId: event.id } }),
    db.wish.count({ where: { eventId: event.id } }),
    db.gift.aggregate({ where: { eventId: event.id, status: 'PAID' }, _sum: { amountCents: true }, _count: { _all: true } }),
    db.order.findMany({ where: { eventId: event.id }, orderBy: { createdAt: 'desc' }, take: 3 }),
    db.guest.findMany({
      where: { eventId: event.id, rsvp: { isNot: null } },
      orderBy: { updatedAt: 'desc' },
      take: 5,
      include: { rsvp: true }
    }),
    db.wish.findMany({
      where: { eventId: event.id },
      orderBy: { createdAt: 'desc' },
      take: 3
    }),
    db.messageLog.findMany({
      where: { eventId: event.id },
      orderBy: { createdAt: 'desc' },
      take: 4,
      include: { guest: { select: { name: true } } }
    }),
    db.rsvp.groupBy({
      by: ['mealPreference'],
      where: { guest: { eventId: event.id }, response: 'ATTENDING' },
      _count: { _all: true }
    })
  ]);

  const statusCount = (status: string) =>
    statusGroups.find((group) => group.status === status)?._count._all ?? 0;
  const attendingHouseholds = statusCount('ATTENDING');
  const attendingGuests = attendingAggregate._sum.attendees ?? attendingHouseholds;
  const declined = statusCount('DECLINED');
  const maybe = statusCount('MAYBE');
  const pending = statusCount('PENDING') + statusCount('OPENED');
  const replyRate = percent(attendingHouseholds + declined + maybe, guestCount);
  const attendingRate = percent(attendingHouseholds, guestCount);
  const agenda = defaultAgenda({
    event: {
      id: event.id,
      title: event.title,
      type: event.type,
      tagline: event.tagline,
      hosts: [],
      story: null,
      startsAt: event.startsAt.toISOString(),
      endsAt: null,
      timezone: event.timezone,
      venueName: event.venueName,
      address: event.address,
      city: event.city,
      mapUrl: event.mapUrl,
      language: event.language
    },
    invitation: {
      templateSlug: event.invitation?.templateSlug ?? 'gulmohar',
      shareSlug: event.invitation?.shareSlug ?? '',
      message: event.invitation?.message ?? null,
      design,
      allowRsvp: event.invitation?.allowRsvp ?? true,
      allowWishes: event.invitation?.allowWishes ?? true,
      allowGifts: event.invitation?.allowGifts ?? false,
      rsvpDeadline: null
    },
    template,
    guest: null,
    wishes: [],
    stats: {
      attendingHouseholds: 0,
      attendingGuests: 0,
      invitedHouseholds: guestCount,
      wishCount: 0
    },
    labels: {
      date: formatEventDate(event.startsAt, event.timezone),
      time: formatEventTime(event.startsAt, event.timezone),
      dateRange: formatEventDate(event.startsAt, event.timezone),
      day: '',
      month: '',
      year: '',
      weekday: ''
    },
    preview: true,
    hostName: '',
    plan: {
      id: plan.id,
      name: plan.name,
      watermark: plan.watermark
    }
  });

  const shareSlug = event.invitation?.shareSlug ?? '';
  const inviteUrl = absoluteUrl(`/i/${shareSlug}`);
  const paidOrders = orders.filter((order) => order.status === 'PAID');

  const checklist = [
    {
      label: 'Invitation published',
      done: event.status === 'PUBLISHED' && Boolean(event.invitation?.published),
      href: `/studio/${event.id}`,
      cta: 'Publish'
    },
    { label: 'Guest list started', done: guestCount > 0, href: `/dashboard/events/${event.id}/guests`, cta: 'Add guests' },
    { label: 'Venue and map added', done: Boolean(event.venueName), href: `/studio/${event.id}`, cta: 'Add details' },
    { label: 'RSVP deadline set', done: Boolean(event.invitation?.rsvpDeadline), href: `/studio/${event.id}`, cta: 'Set a date' },
    { label: 'Wish wall enabled', done: Boolean(event.invitation?.allowWishes), href: `/studio/${event.id}`, cta: 'Turn on' }
  ];
  const doneCount = checklist.filter((item) => item.done).length;

  const mealLabel = (value: string | null) => value || 'Not specified';

  return (
    <div className="space-y-5 px-4 py-5 md:px-7 md:py-6">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard
          label="Guests invited"
          value={formatNumber(guestCount)}
          detail={`${attendingGuests} attending · ${pending} awaiting a reply`}
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          label="Reply rate"
          value={`${replyRate}%`}
          detail={`${plural(attendingHouseholds, 'household')} said yes · ${declined} declined`}
          icon={<UserRoundCheck className="h-4 w-4" />}
          tone="sage"
        />
        <StatCard
          label="Invitation views"
          value={formatNumber(event.invitation?.viewCount ?? 0)}
          detail={`${wishCount} wishes · ${checkInCount} checked in`}
          icon={<Eye className="h-4 w-4" />}
          tone="marigold"
        />
        <StatCard
          label="Gifts received"
          value={formatCurrency(giftAggregate._sum.amountCents ?? 0)}
          detail={`${giftAggregate._count._all} gifts · ${paidOrders.length} plan payments`}
          icon={<Heart className="h-4 w-4" />}
          tone="ink"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.42fr_0.78fr]">
        <div className="space-y-5">
          <Panel
            eyebrow="The room, so far"
            title="RSVP, without the group-chat archaeology"
            action={<PanelLink href={`/dashboard/events/${event.id}/guests`}>Guest list →</PanelLink>}
          >
            <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
              <div>
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="font-display text-[clamp(2.8rem,6vw,4.5rem)] leading-[0.8] tracking-[-0.06em]">
                      {attendingGuests}
                    </p>
                    <p className="mt-2 text-[11px] text-ink-faint">
                      guests attending, including plus-ones
                    </p>
                  </div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-vermilion">{attendingRate}%</p>
                </div>
                <div className="mt-4 flex h-3 w-full gap-px overflow-hidden rounded-[1px] bg-paper-deep">
                  <span className="h-full bg-[#68785A]" style={{ width: `${percent(attendingHouseholds, guestCount)}%` }} />
                  <span className="h-full bg-marigold" style={{ width: `${percent(maybe, guestCount)}%` }} />
                  <span className="h-full bg-vermilion/70" style={{ width: `${percent(declined, guestCount)}%` }} />
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#68785A]" /> {attendingHouseholds} attending
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-marigold" /> {maybe} maybe
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-vermilion/70" /> {declined} declined
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#a99b87]" /> {pending} pending
                  </span>
                </div>

                <div className="mt-6 border-t border-line pt-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint">Meals to plan</p>
                    <Link href={`/dashboard/events/${event.id}/guests`} className="font-mono text-[7px] uppercase text-vermilion">
                      Details
                    </Link>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {mealGroups.length ? (
                      mealGroups.slice(0, 4).map((group) => {
                        const count = group._count._all;
                        return (
                          <div key={group.mealPreference ?? 'none'} className="flex items-center gap-3">
                            <span className="w-24 shrink-0 truncate text-[10px] text-ink-soft">
                              {mealLabel(group.mealPreference)}
                            </span>
                            <div className="h-1 flex-1 bg-paper-deep">
                              <div
                                className="h-full bg-brass"
                                style={{ width: `${percent(count, Math.max(1, attendingHouseholds))}%` }}
                              />
                            </div>
                            <span className="w-5 text-right font-mono text-[8px] tabular-nums text-ink-faint">{count}</span>
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-[10px] text-ink-faint">Meal preferences will appear as guests reply.</p>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint">Latest replies</p>
                  <Send className="h-3.5 w-3.5 text-ink-faint" />
                </div>
                {recentReplies.length ? (
                  <ol className="mt-2 divide-y divide-line">
                    {recentReplies.map((guest) => (
                      <li key={guest.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-[12px] font-medium leading-snug">{guest.name}</p>
                            <p className="mt-0.5 text-[9.5px] text-ink-faint">
                              {guest.rsvp?.mealPreference || guest.mealPreference || 'Meal not specified'}
                              {guest.groupName ? ` · ${guest.groupName}` : ''}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <StatusBadge status={guest.rsvp?.response ?? guest.status} />
                            <span className="font-mono text-[7px] text-ink-faint">
                              {guest.rsvp?.attendees ?? 1} {(guest.rsvp?.attendees ?? 1) === 1 ? 'seat' : 'seats'}
                            </span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-4 text-[10px] leading-relaxed text-ink-faint">
                    No replies yet. Share the invitation link to get the first one.
                  </p>
                )}
              </div>
            </div>
          </Panel>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel eyebrow="The running order" title="A gentle schedule" action={<Link href={`/studio/${event.id}`} className="font-mono text-[8px] uppercase tracking-[0.12em] text-vermilion">Edit →</Link>}>
              <ol className="space-y-3.5">
                {agenda.slice(0, 5).map((item, index) => (
                  <li key={`${item.title}-${index}`} className="flex gap-3">
                    <span className="mt-1 font-mono text-[8px] tabular-nums text-vermilion">{String(index + 1).padStart(2, '0')}</span>
                    <div>
                      <p className="text-[12px] font-medium leading-snug">{item.title}</p>
                      <p className="mt-0.5 font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">
                        {item.time}
                        {item.note ? ` · ${item.note}` : ''}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>

            <Panel eyebrow="What guests are saying" title="From the wish wall" action={<PanelLink href={`/dashboard/events/${event.id}/wishes`}>All wishes →</PanelLink>}>
              {latestWishes.length ? (
                <div className="space-y-4">
                  {latestWishes.map((wish) => (
                    <blockquote key={wish.id} className="border-l border-vermilion/40 pl-3">
                      <p className="line-clamp-3 text-[11.5px] italic leading-relaxed text-ink-soft">“{wish.message}”</p>
                      <footer className="mt-1.5 font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">
                        {wish.guestName} · {relativeTime(wish.createdAt)}
                      </footer>
                    </blockquote>
                  ))}
                </div>
              ) : (
                <p className="text-[10px] leading-relaxed text-ink-faint">
                  No wishes yet. They usually arrive with the first RSVPs.
                </p>
              )}
            </Panel>
          </div>

          <Panel
            eyebrow="Housekeeping"
            title="Messages & delivery"
            action={<PanelLink href={`/dashboard/events/${event.id}/guests`}>Send invites →</PanelLink>}
          >
            {messages.length ? (
              <ul className="divide-y divide-line">
                {messages.map((message) => (
                  <li key={message.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-paper-deep text-ink-soft">
                        <MessageCircle className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[11.5px] leading-snug">
                          {message.guest?.name ?? message.to ?? 'Guest'} · {message.channel.toLowerCase()}
                        </p>
                        <p className="font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">
                          {relativeTime(message.createdAt)}
                          {message.error ? ` · ${message.error.slice(0, 60)}` : ''}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={message.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[10px] leading-relaxed text-ink-faint">
                No messages sent yet. You can send personalised WhatsApp invitations to every guest
                from the guest list.
              </p>
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          <section className="overflow-hidden border border-line bg-paper-light">
            <div className="relative h-[230px]">
              <TemplateCover template={template} className="absolute inset-0 h-full w-full" showText={false} showStamp={false} />
              <div className="absolute inset-0" style={{ background: `linear-gradient(to top, ${template.palette.bg} 0%, transparent 65%)` }} />
              <div className="absolute inset-x-0 bottom-0 p-5" style={{ color: template.palette.ink }}>
                <p className="font-mono text-[7px] uppercase tracking-[0.18em]" style={{ color: template.palette.accent }}>
                  {eventTypeLabel(event.type)} · {template.name}
                </p>
                <p className="mt-1.5 font-display text-3xl leading-[0.95] tracking-[-0.04em]">{event.title}</p>
                <p className="mt-1.5 text-[10px]" style={{ color: template.palette.muted }}>
                  {formatEventDate(event.startsAt, event.timezone)} · {event.city || 'Venue TBC'}
                </p>
              </div>
            </div>
            <div className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">
                  {event.invitation?.published ? 'Live link' : 'Draft link'}
                </span>
                {event.invitation?.published ? (
                  <StatusBadge status="PUBLISHED" />
                ) : (
                  <StatusBadge status="DRAFT" />
                )}
              </div>
              <div className="flex overflow-hidden border border-line bg-paper">
                <code className="min-w-0 flex-1 truncate px-2.5 py-2 font-mono text-[9px] text-ink-faint">
                  {shareSlug ? `/i/${shareSlug}` : 'No share link yet'}
                </code>
                {shareSlug ? <CopyButton value={inviteUrl} label="Copy" copiedLabel="Copied" variant="ghost" size="sm" className="min-h-0 border-l border-line" /> : null}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <ButtonLink href={`/studio/${event.id}`} size="sm" className="h-9 min-h-0">
                  <PencilLine className="h-3.5 w-3.5" /> Edit
                </ButtonLink>
                <ButtonLink
                  href={shareSlug ? `/i/${shareSlug}${event.invitation?.published ? '' : '?preview=1'}` : '#'}
                  target="_blank"
                  variant="outline"
                  size="sm"
                  className="h-9 min-h-0"
                >
                  <Eye className="h-3.5 w-3.5" /> {event.invitation?.published ? 'View live' : 'Preview'}
                </ButtonLink>
              </div>
            </div>
          </section>

          <Panel eyebrow="The essentials" title="Event details">
            <dl className="space-y-3.5 text-[11px]">
              <div className="flex gap-3">
                <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vermilion" />
                <div>
                  <dt className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">When</dt>
                  <dd className="mt-0.5 leading-relaxed">
                    {formatEventDate(event.startsAt, event.timezone)} · {formatEventTime(event.startsAt, event.timezone)}
                  </dd>
                </div>
              </div>
              <div className="flex gap-3">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vermilion" />
                <div>
                  <dt className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">Where</dt>
                  <dd className="mt-0.5 leading-relaxed">
                    {event.venueName || 'Venue to be decided'}
                    <span className="block text-[10px] text-ink-faint">
                      {[event.address, event.city].filter(Boolean).join(', ') || 'Address to be added'}
                    </span>
                  </dd>
                </div>
              </div>
              <div className="flex gap-3">
                <TicketCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vermilion" />
                <div>
                  <dt className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">Plan</dt>
                  <dd className="mt-0.5 leading-relaxed">
                    {plan.name} · {formatNumber(guestCount)} / {formatNumber(plan.guestLimit)} guests
                    <span className="block text-[10px] text-ink-faint">
                      {plan.watermark ? 'Includes a quiet Katha watermark' : 'Watermark-free invitation'}
                    </span>
                  </dd>
                </div>
              </div>
            </dl>
            <Link
              href={`/dashboard/events/${event.id}/settings`}
              className="mt-4 block border-t border-line pt-3 font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint transition-colors hover:text-vermilion"
            >
              Edit event settings →
            </Link>
          </Panel>

          <Panel
            title="The readiness list"
            eyebrow={`${doneCount} of ${checklist.length} complete`}
            action={<span className="font-display text-2xl tabular-nums text-ink-soft">{percent(doneCount, checklist.length)}%</span>}
          >
            <ProgressBar value={percent(doneCount, checklist.length)} />
            <ul className="mt-4 space-y-2.5">
              {checklist.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="group flex items-center gap-2.5 text-[11px] text-ink-soft transition-colors hover:text-ink"
                  >
                    {item.done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#68785A]" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-ink-faint/60" />
                    )}
                    <span className={item.done ? 'line-through decoration-ink-faint/40' : ''}>{item.label}</span>
                    {!item.done ? (
                      <span className="ml-auto font-mono text-[7px] uppercase tracking-[0.1em] text-vermilion opacity-0 transition-opacity group-hover:opacity-100">
                        {item.cta}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>

          <div className="border border-line bg-[#e9e4d6] p-5">
            <Sparkles className="h-4 w-4 text-vermilion" />
            <h2 className="mt-3 font-display text-2xl leading-tight">Need a second pair of hands?</h2>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-soft">
              Every plan includes AI Atelier, Guest Lens and the check-in desk. A higher plan adds
              a larger guest allowance, removes the watermark and brings priority support.
            </p>
            <Link href={`/dashboard/events/${event.id}/billing`} className="mt-4 inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.13em] text-vermilion">
              Compare plans <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
