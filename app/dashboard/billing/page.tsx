import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowUpRight,
  BadgeCheck,
  CalendarDays,
  CreditCard,
  Mail,
  ReceiptText,
  Sparkles,
  Users
} from 'lucide-react';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { getTemplate } from '@/lib/templates';
import { formatCurrency } from '@/lib/format';
import { getPlan, guestLimitFor } from '@/lib/plans';
import { PageHeader } from '@/components/dashboard/page-header';
import { Panel, ProgressBar } from '@/components/dashboard/panel';
import { StatCard } from '@/components/dashboard/stat-card';
import { ButtonLink } from '@/components/ui/button-link';
import { StatusBadge } from '@/components/ui/badge';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Billing & plans'
};

function orderDate(value: Date) {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(value);
}

export default async function BillingPage() {
  const user = await requireUser('/dashboard/billing');

  const [events, orders, guestTotal] = await Promise.all([
    db.event.findMany({
      where: { ownerId: user.id },
      orderBy: { updatedAt: 'desc' },
      include: {
        invitation: { select: { templateSlug: true, shareSlug: true } },
        _count: { select: { guests: true } }
      }
    }),
    db.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      include: { event: { select: { id: true, title: true } } }
    }),
    db.guest.count({ where: { event: { ownerId: user.id } } })
  ]);

  const paidOrders = orders.filter((order) => order.status === 'PAID');
  const totalPaid = paidOrders.reduce((sum, order) => sum + order.amountCents, 0);
  const paidEvents = events.filter((event) => event.plan !== 'FREE');
  const activeEvents = events.filter((event) => event.status !== 'ARCHIVED');

  return (
    <div className="pb-16">
      <PageHeader
        eyebrow="Your account"
        title="Billing & plans"
        description="Plans belong to individual events. One-time payment, no subscription, no per-guest maths. Everything you have paid for lives here."
        actions={
          <>
            <ButtonLink href="/pricing" variant="outline">
              Compare plans
            </ButtonLink>
            <ButtonLink href="/dashboard/events/new" variant="vermilion">
              <Sparkles className="h-3.5 w-3.5" /> New event
            </ButtonLink>
          </>
        }
      />

      <div className="space-y-5 px-4 py-6 md:px-7">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Paid to date"
            value={formatCurrency(totalPaid)}
            detail={`${paidOrders.length} ${paidOrders.length === 1 ? 'payment' : 'payments'}`}
            icon={<CreditCard className="h-4 w-4" />}
            tone="ink"
          />
          <StatCard
            label="Paid events"
            value={paidEvents.length}
            detail={`of ${events.length} ${events.length === 1 ? 'event' : 'events'}`}
            icon={<BadgeCheck className="h-4 w-4" />}
            tone="sage"
          />
          <StatCard
            label="Active events"
            value={activeEvents.length}
            detail="Drafts and live invitations"
            icon={<CalendarDays className="h-4 w-4" />}
          />
          <StatCard
            label="Guests managed"
            value={guestTotal}
            detail="Across every event"
            icon={<Users className="h-4 w-4" />}
            tone="marigold"
          />
        </div>

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-5">
            <Panel eyebrow="Per-event plans" title="Where your events stand">
              {events.length ? (
                <ul className="divide-y divide-line">
                  {events.map((event) => {
                    const plan = getPlan(event.plan);
                    const accent = getTemplate(event.invitation?.templateSlug ?? 'gulmohar').palette.accent;
                    const guests = event._count.guests;
                    const limit = guestLimitFor(event.plan);
                    return (
                      <li key={event.id} className="py-4 first:pt-0 last:pb-0">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-start gap-3">
                            <span aria-hidden className="mt-1 h-9 w-1 shrink-0 rounded-full" style={{ background: accent }} />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <Link
                                  href={`/dashboard/events/${event.id}`}
                                  className="truncate font-display text-lg leading-tight tracking-[-0.025em] transition-colors hover:text-vermilion"
                                >
                                  {event.title}
                                </Link>
                                <StatusBadge status={event.status} />
                              </div>
                              <p className="mt-1 font-mono text-[7.5px] uppercase tracking-[0.09em] text-ink-faint">
                                {plan.name.replace('Katha ', '')} · {guests} / {limit} guests
                              </p>
                              <div className="mt-2 flex max-w-[240px] items-center gap-2">
                                <ProgressBar value={Math.min(100, Math.round((guests / Math.max(limit, 1)) * 100))} className="h-1" />
                                <span className="font-mono text-[7px] tabular-nums text-ink-faint">
                                  {Math.min(100, Math.round((guests / Math.max(limit, 1)) * 100))}%
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2 pl-4 sm:pl-0">
                            <ButtonLink
                              href={`/dashboard/events/${event.id}/billing`}
                              variant={event.plan === 'FREE' ? 'vermilion' : 'outline'}
                              size="sm"
                            >
                              {event.plan === 'FREE' ? 'Upgrade' : 'Manage'}
                            </ButtonLink>
                            <ButtonLink href={`/dashboard/events/${event.id}/settings`} variant="ghost" size="sm">
                              Settings
                            </ButtonLink>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="py-8 text-center">
                  <span className="mx-auto grid h-11 w-11 place-items-center border border-line text-ink-faint">
                    <CalendarDays className="h-4 w-4" />
                  </span>
                  <h3 className="mt-4 font-display text-xl">No events yet</h3>
                  <p className="mx-auto mt-1.5 max-w-sm text-[10.5px] leading-relaxed text-ink-faint">
                    Start with the free plan. Upgrade only when the guest list asks for more room.
                  </p>
                  <ButtonLink href="/dashboard/events/new" variant="vermilion" size="sm" className="mt-4">
                    Create your first event
                  </ButtonLink>
                </div>
              )}
            </Panel>

            <Panel eyebrow="Order history" title="Every payment">
              {orders.length ? (
                <div>
                  <div className="hidden grid-cols-[1.4fr_1fr_0.7fr_0.8fr] gap-3 border-b border-line pb-2 font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint sm:grid">
                    <span>Order</span>
                    <span>Date</span>
                    <span>Amount</span>
                    <span className="text-right">Status</span>
                  </div>
                  <ul className="divide-y divide-line">
                    {orders.map((order) => (
                      <li
                        key={order.id}
                        className="grid gap-2 py-3 sm:grid-cols-[1.4fr_1fr_0.7fr_0.8fr] sm:items-center sm:gap-3"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <ReceiptText className="h-3.5 w-3.5 shrink-0 text-ink-faint" />
                          <div className="min-w-0">
                            <p className="truncate text-[11.5px] leading-tight">
                              {order.event?.title ?? 'Deleted event'}
                            </p>
                            <p className="mt-0.5 font-mono text-[7px] uppercase tracking-[0.08em] text-ink-faint">
                              {getPlan(order.plan).name.replace('Katha ', '')} · {order.provider === 'DEMO' ? 'Demo' : 'Razorpay'}
                            </p>
                          </div>
                        </div>
                        <p className="pl-5 font-mono text-[9px] text-ink-faint sm:pl-0">{orderDate(order.createdAt)}</p>
                        <p className="pl-5 text-[11px] tabular-nums sm:pl-0">{formatCurrency(order.amountCents, order.currency)}</p>
                        <div className="flex items-center justify-between gap-2 pl-5 sm:justify-end sm:pl-0">
                          <StatusBadge status={order.status} />
                          {order.status === 'PAID' ? (
                            <a
                              href={`mailto:hello@katha.events?subject=${encodeURIComponent(`Invoice request ${order.id.slice(-8).toUpperCase()}`)}`}
                              className="font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint underline underline-offset-2 hover:text-vermilion"
                            >
                              Request invoice
                            </a>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                    <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-ink-faint">Total paid</p>
                    <p className="font-display text-xl tabular-nums">{formatCurrency(totalPaid)}</p>
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center">
                  <span className="mx-auto grid h-11 w-11 place-items-center border border-line text-ink-faint">
                    <ReceiptText className="h-4 w-4" />
                  </span>
                  <h3 className="mt-4 font-display text-xl">Nothing here yet</h3>
                  <p className="mx-auto mt-1.5 max-w-sm text-[10.5px] leading-relaxed text-ink-faint">
                    Free events do not create an order. Upgrade an event and its order will appear here.
                  </p>
                </div>
              )}
            </Panel>
          </div>

          <aside className="space-y-4 xl:sticky xl:top-[76px]">
            <section className="border border-line bg-ink p-5 text-paper-light">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-paper/50">The Katha way</p>
                  <h2 className="mt-2 font-display text-2xl leading-tight tracking-[-0.035em]">
                    Pay for the celebration, not the headcount.
                  </h2>
                </div>
                <BadgeCheck className="h-5 w-5 shrink-0 text-marigold" />
              </div>
              <ul className="mt-4 space-y-2 border-t border-paper/15 pt-4 text-[10.5px] leading-relaxed text-paper/65">
                <li className="flex items-start gap-2">
                  <span aria-hidden className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-marigold" />
                  One-time price, fixed at the moment you upgrade.
                </li>
                <li className="flex items-start gap-2">
                  <span aria-hidden className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-marigold" />
                  No auto-renewal, no surprise annual charge.
                </li>
                <li className="flex items-start gap-2">
                  <span aria-hidden className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-marigold" />
                  Upgrade only the event that needs it.
                </li>
              </ul>
              <ButtonLink href="/pricing" variant="paper" size="sm" className="mt-4 w-full">
                See what each plan holds
              </ButtonLink>
            </section>

            <Panel eyebrow="Questions" title="Money, plainly">
              <dl className="space-y-3.5">
                <div>
                  <dt className="text-[11px] font-medium">Do plans renew?</dt>
                  <dd className="mt-1 text-[10px] leading-relaxed text-ink-faint">
                    No. Every plan is a one-time payment for one event. There is nothing to cancel.
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium">Can I upgrade mid-way?</dt>
                  <dd className="mt-1 text-[10px] leading-relaxed text-ink-faint">
                    Yes. Pay only the new plan’s price; your guest list, RSVPs and wishes stay exactly where they are.
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium">Do I get a GST invoice?</dt>
                  <dd className="mt-1 text-[10px] leading-relaxed text-ink-faint">
                    Yes, on request. Write to us with the order number and your GST details.
                  </dd>
                </div>
              </dl>
              <a
                href="mailto:hello@katha.events?subject=Billing%20question"
                className="mt-4 inline-flex items-center gap-1.5 border-t border-line pt-3 font-mono text-[8px] uppercase tracking-[0.12em] text-vermilion"
              >
                <Mail className="h-3 w-3" /> hello@katha.events <ArrowUpRight className="h-3 w-3" />
              </a>
            </Panel>

            <div className="border border-line bg-paper-deep/40 p-4">
              <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-ink-faint">A gentle nudge</p>
              <p className="mt-2 text-[11px] leading-relaxed text-ink-soft">
                The free plan is genuinely useful. Stay on it for a small gathering — upgrade when the
                guest list grows past 25, or when you want the watermark gone and priority support.
              </p>
              <Link
                href="/pricing"
                className="mt-3 inline-flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.12em] text-vermilion underline underline-offset-2"
              >
                Compare plans <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
