import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowUpRight,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Eye,
  Heart,
  MapPin,
  MessageCircle,
  Plus,
  Sparkles,
  TicketCheck,
  UserRoundCheck,
  Users
} from 'lucide-react';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { getTemplate } from '@/lib/templates';
import { formatEventDate, formatEventTime, formatNumber, percent } from '@/lib/format';
import { getPlan } from '@/lib/plans';
import { countdownParts } from '@/lib/format';
import { relativeTime } from '@/lib/utils';
import { PageHeader } from '@/components/dashboard/page-header';
import { StatCard } from '@/components/dashboard/stat-card';
import { Panel, PanelLink, ProgressBar, EmptyState } from '@/components/dashboard/panel';
import { EventCard, type DashboardEvent } from '@/components/dashboard/event-card';
import { TemplateCover } from '@/components/templates/template-card';
import { StatusBadge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';

export const metadata: Metadata = { title: 'Overview' };
export const dynamic = 'force-dynamic';

function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date())
  );
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default async function DashboardPage() {
  const user = await requireUser('/dashboard');

  const events = await db.event.findMany({
    where: { ownerId: user.id },
    orderBy: [{ startsAt: 'asc' }],
    include: {
      invitation: { select: { templateSlug: true, shareSlug: true, viewCount: true, published: true } },
      _count: { select: { guests: true, wishes: true, checkIns: true } }
    }
  });

  const [rsvpAggregate, pendingCount, attendingHouseholds, latestRsvps, latestWishes, latestCheckins] =
    await Promise.all([
      db.rsvp.aggregate({
        where: { response: 'ATTENDING', guest: { event: { ownerId: user.id } } },
        _sum: { attendees: true }
      }),
      db.guest.count({
        where: { event: { ownerId: user.id }, status: { in: ['PENDING', 'OPENED'] } }
      }),
      db.guest.count({ where: { event: { ownerId: user.id }, status: 'ATTENDING' } }),
      db.rsvp.findMany({
        where: { guest: { event: { ownerId: user.id } } },
        orderBy: { updatedAt: 'desc' },
        take: 5,
        include: {
          guest: {
            select: {
              name: true,
              event: { select: { id: true, title: true, invitation: { select: { shareSlug: true } } } }
            }
          }
        }
      }),
      db.wish.findMany({
        where: { event: { ownerId: user.id } },
        orderBy: { createdAt: 'desc' },
        take: 4,
        include: { event: { select: { id: true, title: true } } }
      }),
      db.checkIn.findMany({
        where: { event: { ownerId: user.id } },
        orderBy: { checkedInAt: 'desc' },
        take: 4,
        include: {
          guest: { select: { name: true } },
          event: { select: { id: true, title: true } }
        }
      })
    ]);

  const invitedGuests = events.reduce((sum, event) => sum + event._count.guests, 0);
  const attendingGuests = rsvpAggregate._sum.attendees ?? attendingHouseholds;
  const wishes = events.reduce((sum, event) => sum + event._count.wishes, 0);
  const views = events.reduce((sum, event) => sum + (event.invitation?.viewCount ?? 0), 0);
  const liveEvents = events.filter((event) => event.status === 'PUBLISHED').length;
  const drafts = events.filter((event) => event.status === 'DRAFT');
  const archived = events.filter((event) => event.status === 'ARCHIVED');
  const now = new Date();
  const upcoming = events
    .filter((event) => event.status !== 'ARCHIVED' && new Date(event.startsAt) >= now)
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0];
  const nextEvent = upcoming ?? events.find((event) => event.status !== 'ARCHIVED') ?? events[0];
  const nextTemplate = getTemplate(nextEvent?.invitation?.templateSlug ?? 'gulmohar');
  const countdown = nextEvent ? countdownParts(nextEvent.startsAt) : null;

  const activity = [
    ...latestRsvps.map((rsvp) => ({
      id: `rsvp-${rsvp.id}`,
      kind: 'rsvp' as const,
      title: `${rsvp.guest.name} ${rsvp.response === 'ATTENDING' ? 'is coming' : rsvp.response === 'DECLINED' ? 'sent regrets' : 'replied maybe'}`,
      detail: `${rsvp.guest.event.title} · ${rsvp.attendees} ${rsvp.attendees === 1 ? 'seat' : 'seats'}`,
      at: rsvp.updatedAt,
      href: `/dashboard/events/${rsvp.guest.event.id}/guests`
    })),
    ...latestWishes.map((wish) => ({
      id: `wish-${wish.id}`,
      kind: 'wish' as const,
      title: `${wish.guestName} left a wish`,
      detail: wish.event.title,
      at: wish.createdAt,
      href: `/dashboard/events/${wish.event.id}/wishes`
    })),
    ...latestCheckins.map((checkIn) => ({
      id: `checkin-${checkIn.id}`,
      kind: 'checkin' as const,
      title: `${checkIn.guest.name} checked in`,
      detail: checkIn.event.title,
      at: checkIn.checkedInAt,
      href: `/dashboard/events/${checkIn.event.id}/checkin`
    }))
  ]
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 7);

  const eventCards: DashboardEvent[] = events.slice(0, 4);
  const currentPlan = getPlan(
    [...events].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())[0]?.plan ?? 'FREE'
  );
  const largestGuestCount = events.reduce((max, event) => Math.max(max, event._count.guests), 0);
  const planUsage = percent(largestGuestCount, currentPlan.guestLimit);

  const tasks: Array<{ label: string; detail: string; href: string; tone: 'red' | 'gold' | 'neutral' }> = [];
  if (drafts.length) {
    tasks.push({
      label: `Finish ${drafts.length === 1 ? drafts[0].title : `${drafts.length} drafts`}`,
      detail: 'A draft is invisible to guests until you publish.',
      href: `/studio/${drafts[0].id}`,
      tone: 'gold'
    });
  }
  if (pendingCount > 0) {
    tasks.push({
      label: `${formatNumber(pendingCount)} guests haven’t replied`,
      detail: 'Send a gentle WhatsApp reminder from the guest list.',
      href: nextEvent ? `/dashboard/events/${nextEvent.id}/guests` : '/dashboard/events',
      tone: 'red'
    });
  }
  if (wishes > 0) {
    tasks.push({
      label: `${formatNumber(wishes)} wishes on the wall`,
      detail: 'Read them, approve them, or keep them as a keepsake.',
      href: nextEvent ? `/dashboard/events/${nextEvent.id}/wishes` : '/dashboard/events',
      tone: 'neutral'
    });
  }
  if (nextEvent && !nextEvent.venueName) {
    tasks.push({
      label: 'Add the venue',
      detail: 'Guests need a place to point their maps at.',
      href: `/studio/${nextEvent.id}`,
      tone: 'gold'
    });
  }

  return (
    <div className="pb-12">
      <PageHeader
        eyebrow={`${greeting()} · ${new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)}`}
        title={
          <>
            {greeting()}, <span className="italic-accent text-vermilion">{user.name.split(' ')[0]}.</span>
          </>
        }
        description="One calm place for every invitation, every reply and every small detail of the celebration."
        actions={
          <>
            <ButtonLink href="/templates" variant="outline" size="sm" className="h-9 min-h-0">
              <Sparkles className="h-3.5 w-3.5" /> Browse designs
            </ButtonLink>
            <ButtonLink href="/dashboard/events/new" variant="vermilion" size="sm" className="h-9 min-h-0">
              <Plus className="h-3.5 w-3.5" /> New event
            </ButtonLink>
          </>
        }
      />

      <div className="px-4 pt-5 md:px-7">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <StatCard
            label="Live invitations"
            value={formatNumber(liveEvents)}
            detail={`${events.length} ${events.length === 1 ? 'celebration' : 'celebrations'} in your studio`}
            icon={<CalendarCheck className="h-4 w-4" />}
          />
          <StatCard
            label="Guests attending"
            value={formatNumber(attendingGuests)}
            detail={`${formatNumber(invitedGuests)} invited · ${formatNumber(pendingCount)} awaiting a reply`}
            icon={<Users className="h-4 w-4" />}
          />
          <StatCard
            label="Invitation views"
            value={formatNumber(views)}
            detail="Every open is a seat being considered"
            icon={<Eye className="h-4 w-4" />}
            tone="marigold"
          />
          <StatCard
            label="Wishes collected"
            value={formatNumber(wishes)}
            detail="Words worth keeping long after the day"
            icon={<Heart className="h-4 w-4" />}
            tone="ink"
          />
        </div>
      </div>

      <div className="mt-5 grid gap-5 px-4 md:px-7 xl:grid-cols-[1.55fr_0.85fr]">
        <div className="space-y-5">
          {nextEvent ? (
            <section className="relative overflow-hidden border border-line bg-paper-light">
              <div className="grid md:grid-cols-[220px_1fr]">
                <div className="relative hidden min-h-[260px] md:block">
                  <TemplateCover template={nextTemplate} className="absolute inset-0 h-full w-full" showText={false} showStamp={false} />
                  <div className="absolute inset-x-0 bottom-0 p-4" style={{ color: nextTemplate.palette.ink }}>
                    <p className="font-mono text-[7px] uppercase tracking-[0.16em]" style={{ color: nextTemplate.palette.muted }}>
                      {nextTemplate.name} · {nextTemplate.nativeName}
                    </p>
                  </div>
                </div>
                <div className="relative p-5 md:p-7">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-vermilion">
                        {countdown?.ended ? 'Happening now' : 'Your next celebration'}
                      </p>
                      <h2 className="mt-2 font-display text-[clamp(2rem,4vw,3.2rem)] leading-[0.93] tracking-[-0.05em]">
                        {nextEvent.title}
                      </h2>
                    </div>
                    <StatusBadge status={nextEvent.status} />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-ink-soft">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5 text-vermilion" />
                      {formatEventDate(nextEvent.startsAt, nextEvent.timezone)} · {formatEventTime(nextEvent.startsAt, nextEvent.timezone)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-vermilion" />
                      {[nextEvent.venueName, nextEvent.city].filter(Boolean).join(', ') || 'Venue to be decided'}
                    </span>
                  </div>

                  {countdown && !countdown.ended ? (
                    <div className="mt-6 grid max-w-md grid-cols-4 divide-x divide-line border-y border-line py-3">
                      {[
                        ['Days', countdown.days],
                        ['Hours', countdown.hours],
                        ['Mins', countdown.minutes],
                        ['Secs', countdown.seconds]
                      ].map(([label, value]) => (
                        <div key={String(label)} className="px-2 text-center first:pl-0 last:pr-0">
                          <p className="font-display text-2xl leading-none tabular-nums tracking-[-0.04em]">
                            {String(value).padStart(2, '0')}
                          </p>
                          <p className="mt-1 font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">{label}</p>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[8px] uppercase tracking-[0.11em] text-ink-faint">
                    <span>{nextEvent._count.guests} guests</span>
                    <span aria-hidden>·</span>
                    <span>{nextEvent._count.wishes} wishes</span>
                    <span aria-hidden>·</span>
                    <span>{getPlan(nextEvent.plan).name.replace('Katha ', '')} plan</span>
                  </div>

                  <div className="mt-6 flex flex-wrap gap-2">
                    <ButtonLink href={`/dashboard/events/${nextEvent.id}`} size="sm" className="h-9 min-h-0">
                      Open workspace <ArrowUpRight className="h-3.5 w-3.5" />
                    </ButtonLink>
                    <ButtonLink href={`/studio/${nextEvent.id}`} variant="outline" size="sm" className="h-9 min-h-0">
                      Edit invitation
                    </ButtonLink>
                    <ButtonLink
                      href={nextEvent.invitation?.shareSlug ? `/i/${nextEvent.invitation.shareSlug}?preview=1` : '#'}
                      variant="ghost"
                      size="sm"
                      className="h-9 min-h-0"
                    >
                      <Eye className="h-3.5 w-3.5" /> Preview
                    </ButtonLink>
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <Panel>
              <EmptyState
                title="Every story starts with a hello."
                body="Create your first celebration, choose a design, and we’ll help you take it from a draft to a room full of people."
                icon={<Sparkles className="h-5 w-5" />}
                action={
                  <ButtonLink href="/dashboard/events/new" variant="vermilion" size="sm">
                    <Plus className="h-3.5 w-3.5" /> Create your first event
                  </ButtonLink>
                }
              />
            </Panel>
          )}

          <div>
            <div className="mb-3 flex items-end justify-between gap-4">
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-faint">The archive</p>
                <h2 className="mt-1.5 font-display text-2xl tracking-[-0.035em]">Your celebrations</h2>
              </div>
              <PanelLink href="/dashboard/events">View all {events.length > 4 ? `(${events.length})` : ''} →</PanelLink>
            </div>
            {eventCards.length ? (
              <div className="grid gap-3 lg:grid-cols-2">
                {eventCards.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
            ) : null}
            {archived.length ? (
              <p className="mt-3 font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">
                {archived.length} archived {archived.length === 1 ? 'celebration' : 'celebrations'} kept safely in the archive
              </p>
            ) : null}
          </div>
        </div>

        <div className="space-y-5">
          <Panel
            eyebrow="Small, useful next steps"
            title="A little attention here"
            action={<PanelLink href="/dashboard/events">All events →</PanelLink>}
          >
            {tasks.length ? (
              <ol className="divide-y divide-line">
                {tasks.map((task, index) => (
                  <li key={task.label}>
                    <Link href={task.href} className="group flex items-start gap-3 py-3.5 first:pt-0 last:pb-0">
                      <span
                        className={`mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full border font-mono text-[8px] ${
                          task.tone === 'red'
                            ? 'border-vermilion/30 bg-vermilion/10 text-vermilion'
                            : task.tone === 'gold'
                              ? 'border-marigold/40 bg-marigold/10 text-[#8a5b16]'
                              : 'border-sage/40 bg-sage/10 text-[#53604a]'
                        }`}
                      >
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[12px] font-medium leading-snug group-hover:text-vermilion">
                          {task.label}
                        </span>
                        <span className="mt-1 block text-[10px] leading-relaxed text-ink-faint">{task.detail}</span>
                      </span>
                      <ArrowUpRight className="mt-1 h-3.5 w-3.5 shrink-0 text-ink-faint transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="flex items-start gap-3 py-2">
                <CheckCircle2 className="mt-0.5 h-5 w-5 text-[#68785A]" />
                <div>
                  <p className="text-[12px] font-medium">All caught up.</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-ink-faint">
                    No drafts, no unanswered tasks. Enjoy the quiet before the celebration.
                  </p>
                </div>
              </div>
            )}
          </Panel>

          <Panel eyebrow="Live from your events" title="The latest" action={<PanelLink href="/dashboard/events">Events →</PanelLink>}>
            {activity.length ? (
              <ol className="space-y-4">
                {activity.map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} className="group flex items-start gap-3">
                      <span
                        className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${
                          item.kind === 'rsvp'
                            ? 'bg-sage/15 text-[#53604a]'
                            : item.kind === 'wish'
                              ? 'bg-vermilion/10 text-vermilion'
                              : 'bg-marigold/15 text-[#8a5b16]'
                        }`}
                      >
                        {item.kind === 'rsvp' ? (
                          <UserRoundCheck className="h-3.5 w-3.5" />
                        ) : item.kind === 'wish' ? (
                          <MessageCircle className="h-3.5 w-3.5" />
                        ) : (
                          <TicketCheck className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11.5px] leading-snug group-hover:text-vermilion">{item.title}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[7px] uppercase tracking-[0.08em] text-ink-faint">
                          {relativeTime(item.at)} · {item.detail}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="py-4 text-[11px] leading-relaxed text-ink-faint">
                Nothing yet. The first RSVP, wish or check-in will appear here.
              </p>
            )}
          </Panel>

          <Panel eyebrow="Your plan" title={currentPlan.name.replace('Katha ', '')}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-display text-3xl leading-none">
                {formatNumber(largestGuestCount)}
                <span className="ml-1 font-sans text-[11px] font-normal text-ink-faint">
                  / {formatNumber(currentPlan.guestLimit)} guests
                </span>
              </p>
              <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">{planUsage}%</span>
            </div>
            <ProgressBar value={planUsage} className="mt-3" />
            <p className="mt-3 text-[10px] leading-relaxed text-ink-faint">
              Guest limits are per event. One-time pricing, no per-guest fees, no subscription.
            </p>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
              <Link href="/dashboard/billing" className="link-static font-mono text-[8px] uppercase tracking-[0.13em]">
                Billing &amp; invoices
              </Link>
              <Link href={nextEvent ? `/dashboard/events/${nextEvent.id}/billing` : '/pricing'} className="link-static font-mono text-[8px] uppercase tracking-[0.13em] text-vermilion">
                Upgrade →
              </Link>
            </div>
          </Panel>

          <div className="border border-line bg-[#e9e4d6] p-5">
            <p className="font-mono text-[7px] uppercase tracking-[0.18em] text-ink-faint">Guest Lens</p>
            <h2 className="mt-2 font-display text-2xl leading-tight tracking-[-0.035em]">
              One link. Every guest greeted by name.
            </h2>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-soft">
              Personal guest links remember who they are, who they’re bringing and how they eat. No
              spreadsheets passed around at the mehndi.
            </p>
            <Link
              href={nextEvent ? `/dashboard/events/${nextEvent.id}/guests` : '/dashboard/events'}
              className="mt-4 inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-vermilion"
            >
              See your guest list <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-3 px-4 sm:grid-cols-3 md:px-7">
        {[
          {
            icon: ClipboardList,
            title: 'Build the list',
            body: 'Add guests individually or paste a whole family WhatsApp list. Personal links are created automatically.',
            href: nextEvent ? `/dashboard/events/${nextEvent.id}/guests` : '/dashboard/events/new',
            label: 'Manage guests'
          },
          {
            icon: CalendarDays,
            title: 'Shape the invitation',
            body: 'Swap designs, write the story, add the schedule and preview it before anyone sees it.',
            href: nextEvent ? `/studio/${nextEvent.id}` : '/dashboard/events/new',
            label: 'Open the studio'
          },
          {
            icon: Heart,
            title: 'Keep the words',
            body: 'Every wish is a keepsake. Approve them for the wall or export them after the celebration.',
            href: nextEvent ? `/dashboard/events/${nextEvent.id}/wishes` : '/dashboard/events/new',
            label: 'Read the wishes'
          }
        ].map((item) => (
          <Link
            key={item.title}
            href={item.href}
            className="group border border-line bg-paper-light p-4 transition-colors hover:border-ink/30 hover:bg-paper"
          >
            <div className="flex items-start justify-between">
              <item.icon className="h-4 w-4 text-vermilion" strokeWidth={1.5} />
              <ArrowUpRight className="h-3.5 w-3.5 text-ink-faint transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </div>
            <h3 className="mt-7 font-display text-xl leading-tight">{item.title}</h3>
            <p className="mt-2 text-[10.5px] leading-relaxed text-ink-faint">{item.body}</p>
            <p className="mt-4 font-mono text-[8px] uppercase tracking-[0.13em] text-ink-soft">{item.label}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
