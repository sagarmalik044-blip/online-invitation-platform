'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  BadgeCheck,
  Check,
  CreditCard,
  Download,
  Gift,
  HelpCircle,
  Loader2,
  Lock,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Zap
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { PageHeader } from '@/components/dashboard/page-header';
import { Panel } from '@/components/dashboard/panel';
import { StatusBadge } from '@/components/ui/badge';
import { PLANS, getPlan, planRank, type PlanId } from '@/lib/plans';
import { formatCurrency } from '@/lib/format';
import { loadRazorpayCheckout, type RazorpayPaymentResponse } from '@/lib/razorpay-client';
import { cn } from '@/lib/utils';

type OrderRow = {
  id: string;
  plan: string;
  amountCents: number;
  currency: string;
  status: string;
  provider: string;
  createdAt: string;
};

function orderDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(new Date(value));
}

export function EventBilling({
  eventId,
  eventTitle,
  currentPlan,
  guestCount,
  orders,
  paymentsLive,
  customer
}: {
  eventId: string;
  eventTitle: string;
  currentPlan: PlanId;
  guestCount: number;
  orders: OrderRow[];
  paymentsLive: boolean;
  customer: { name: string; email: string; phone: string | null };
}) {
  const router = useRouter();
  const [busyPlan, setBusyPlan] = useState<PlanId | null>(null);
  const plan = getPlan(currentPlan);
  const usedPercent = Math.min(100, Math.round((guestCount / Math.max(plan.guestLimit, 1)) * 100));
  const paidOrders = orders.filter((order) => order.status === 'PAID');
  const totalPaid = paidOrders.reduce((sum, order) => sum + order.amountCents, 0);

  async function verifyPayment(orderId: string, payment?: RazorpayPaymentResponse) {
    const response = await fetch('/api/payments/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId,
        paymentId: payment?.razorpay_payment_id,
        signature: payment?.razorpay_signature
      })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload?.error || 'We could not verify the payment.');
    return payload;
  }

  async function choosePlan(nextPlan: PlanId) {
    if (busyPlan || planRank(nextPlan) <= planRank(currentPlan)) return;
    setBusyPlan(nextPlan);

    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, plan: nextPlan })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not start the upgrade.');

      if (payload.demo) {
        await verifyPayment(payload.orderId);
        toast.success(`${getPlan(nextPlan).name} is now active.`, {
          description: 'Demo mode — no money was charged. Add Razorpay keys to take live payments.'
        });
        setBusyPlan(null);
        router.refresh();
        return;
      }

      const ready = await loadRazorpayCheckout();
      if (!ready || !window.Razorpay) {
        throw new Error('Could not open Razorpay. Check your connection and try again.');
      }

      const checkout = new window.Razorpay({
        key: payload.keyId,
        amount: payload.order.amount,
        currency: payload.order.currency,
        name: 'Katha',
        description: `${eventTitle} · ${getPlan(nextPlan).name}`,
        image: '/icon.svg',
        order_id: payload.order.id,
        prefill: {
          name: customer.name,
          email: customer.email,
          contact: customer.phone ?? ''
        },
        notes: { eventId, plan: nextPlan },
        theme: { color: '#C7462D' },
        modal: {
          ondismiss: () => {
            setBusyPlan(null);
            toast.info('Payment not completed. Your plan has not changed.');
          }
        },
        handler: async (payment: RazorpayPaymentResponse) => {
          try {
            await verifyPayment(payload.orderId, payment);
            toast.success(`${getPlan(nextPlan).name} is now active.`, {
              description: 'Your event has been upgraded. The order is in your billing history.'
            });
            setBusyPlan(null);
            router.refresh();
          } catch (error) {
            setBusyPlan(null);
            toast.error(error instanceof Error ? error.message : 'Payment verification failed.');
          }
        }
      });

      checkout.on('payment.failed', () => {
        setBusyPlan(null);
        toast.error('The payment failed. You can try again safely.');
      });
      checkout.open();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not start the upgrade.');
      setBusyPlan(null);
    }
  }

  return (
    <div className="pb-16">
      <PageHeader
        eyebrow="Plan & billing"
        title="One event. One price. No surprises."
        description="Every plan is a one-time payment for this event — never a subscription, never a per-guest charge. Upgrade whenever the guest list grows."
        actions={
          <>
            <ButtonLink href={`/dashboard/events/${eventId}`} variant="outline">
              Back to overview
            </ButtonLink>
            <ButtonLink href={`/dashboard/events/${eventId}/guests`} variant="outline">
              Manage guests
            </ButtonLink>
          </>
        }
      />

      <div className="space-y-5 px-4 py-6 md:px-7">
        {!paymentsLive ? (
          <div className="flex items-start gap-3 border border-marigold/50 bg-marigold/10 px-4 py-3">
            <Zap className="mt-0.5 h-4 w-4 shrink-0 text-marigold-dark" />
            <div>
              <p className="text-[11.5px] font-medium text-[#5f451a]">Payments are in demo mode</p>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-[#755a29]">
                No Razorpay keys are configured, so upgrades activate instantly without charging. Add
                <code className="mx-1 bg-paper-light/60 px-1 font-mono text-[9px]">RAZORPAY_KEY_ID</code>
                and <code className="mx-1 bg-paper-light/60 px-1 font-mono text-[9px]">RAZORPAY_KEY_SECRET</code>
                to go live.
              </p>
            </div>
          </div>
        ) : null}

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-5">
            <section className="relative overflow-hidden border border-line bg-ink text-paper-light">
              <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full border border-paper/10" />
              <div className="absolute -right-4 -top-6 h-24 w-24 rounded-full border border-paper/10" />
              <div className="relative p-5 md:p-6">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-paper/50">Current plan</p>
                    <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h2 className="font-display text-[clamp(2rem,4vw,2.8rem)] leading-none tracking-[-0.045em]">
                        {plan.name.replace('Katha ', '')}
                      </h2>
                      <span className="font-devanagari text-lg text-marigold">{plan.hindi}</span>
                    </div>
                    <p className="mt-2 max-w-md text-[11px] leading-relaxed text-paper/60">{plan.tagline}</p>
                  </div>
                  <div className="shrink-0 sm:text-right">
                    <p className="font-display text-3xl leading-none tabular-nums">
                      {plan.priceCents === 0 ? 'Free' : formatCurrency(plan.priceCents)}
                    </p>
                    <p className="mt-1 font-mono text-[7px] uppercase tracking-[0.12em] text-paper/45">
                      {plan.priceCents === 0 ? 'no card needed' : 'one-time · this event'}
                    </p>
                  </div>
                </div>

                <div className="mt-6 border-t border-paper/15 pt-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-mono text-[7px] uppercase tracking-[0.13em] text-paper/45">
                      Guest allowance
                    </p>
                    <p className="font-mono text-[8px] tabular-nums text-paper/65">
                      {guestCount} / {plan.guestLimit}
                    </p>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden bg-paper/15">
                    <div
                      className={cn('h-full transition-[width]', usedPercent >= 90 ? 'bg-marigold' : 'bg-sage-light')}
                      style={{ width: `${Math.max(usedPercent, guestCount > 0 ? 2 : 0)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[10px] leading-relaxed text-paper/45">
                    {guestCount >= plan.guestLimit
                      ? 'You have reached this plan’s guest limit. Upgrade to keep adding guests.'
                      : `${plan.guestLimit - guestCount} more guests fit on this plan.`}
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap gap-1.5">
                  {(plan.id === 'FREE'
                    ? ['Living invite', 'RSVP', 'Wishes', '25 guests', 'Watermark']
                    : plan.id === 'UTSAV'
                      ? ['300 guests', 'No watermark', 'Priority support']
                      : ['3,000 guests', 'No watermark', 'Design review']
                  ).map((feature) => (
                    <span
                      key={feature}
                      className="border border-paper/20 px-2 py-1 font-mono text-[7px] uppercase tracking-[0.09em] text-paper/65"
                    >
                      {feature}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            <div>
              <div className="flex flex-wrap items-end justify-between gap-3 px-1">
                <div>
                  <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-vermilion">Upgrade the story</p>
                  <h2 className="mt-1 font-display text-2xl leading-tight tracking-[-0.035em]">Choose a bigger canvas</h2>
                </div>
                <p className="max-w-sm text-[10.5px] leading-relaxed text-ink-faint">
                  Plans apply to this event only. Prices below are one-time, inclusive of everything on the card.
                </p>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-3">
                {PLANS.map((item) => {
                  const current = item.id === currentPlan;
                  const lower = planRank(item.id) < planRank(currentPlan);
                  const available = !current && !lower;
                  const Icon = item.id === 'FREE' ? Sparkles : item.id === 'UTSAV' ? Gift : BadgeCheck;
                  return (
                    <article
                      key={item.id}
                      className={cn(
                        'relative flex flex-col border p-4',
                        current
                          ? 'border-vermilion bg-vermilion/[0.035]'
                          : item.highlighted
                            ? 'border-ink/25 bg-paper-light'
                            : 'border-line bg-paper-light'
                      )}
                    >
                      {item.highlighted ? (
                        <span className="absolute -top-2.5 left-4 bg-marigold px-2 py-0.5 font-mono text-[7px] uppercase tracking-[0.12em] text-[#3d2a0a]">
                          Most chosen
                        </span>
                      ) : null}
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <Icon className="h-3.5 w-3.5 text-vermilion" />
                            <h3 className="font-display text-xl leading-none tracking-[-0.03em]">
                              {item.name.replace('Katha ', '')}
                            </h3>
                          </div>
                          <p className="mt-1.5 font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">
                            {item.id === 'FREE' ? 'Up to 25 guests' : `Up to ${item.guestLimit.toLocaleString('en-IN')} guests`}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-display text-xl tabular-nums leading-none">
                            {item.priceCents === 0 ? 'Free' : formatCurrency(item.priceCents)}
                          </p>
                          <p className="mt-1 font-mono text-[6.5px] uppercase tracking-[0.08em] text-ink-faint">
                            {item.priceCents === 0 ? 'always' : 'one-time'}
                          </p>
                        </div>
                      </div>

                      <p className="mt-3 text-[10px] leading-relaxed text-ink-faint">{item.tagline}</p>

                      <ul className="mt-3.5 flex-1 space-y-1.5 border-t border-line pt-3">
                        {item.features.slice(0, 5).map((feature) => (
                          <li key={feature} className="flex items-start gap-1.5 text-[10.5px] leading-snug text-ink-soft">
                            <Check className="mt-[2px] h-3 w-3 shrink-0 text-sage" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="mt-4">
                        {current ? (
                          <Button variant="outline" className="w-full" disabled>
                            <Check className="h-3.5 w-3.5" /> Your current plan
                          </Button>
                        ) : lower ? (
                          <Button variant="ghost" className="w-full" disabled>
                            Included in your plan
                          </Button>
                        ) : (
                          <Button
                            variant={item.highlighted ? 'vermilion' : 'solid'}
                            className="w-full"
                            onClick={() => choosePlan(item.id)}
                            loading={busyPlan === item.id}
                            disabled={Boolean(busyPlan)}
                          >
                            {busyPlan === item.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CreditCard className="h-3.5 w-3.5" />
                            )}
                            {item.id === 'UTSAV' ? 'Choose Utsav' : item.id === 'ATELIER' ? 'Choose Atelier' : 'Start free'}
                          </Button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
              {currentPlan === 'ATELIER' ? (
                <p className="mt-3 inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.1em] text-sage">
                  <BadgeCheck className="h-3.5 w-3.5" /> You are on our highest plan. Nothing more to buy.
                </p>
              ) : null}
            </div>

            <Panel eyebrow="Orders" title="Every payment">
              {orders.length ? (
                <div>
                  <div className="hidden grid-cols-[1.2fr_1fr_0.7fr_0.8fr] gap-3 border-b border-line pb-2 font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint sm:grid">
                    <span>Order</span>
                    <span>Date</span>
                    <span>Amount</span>
                    <span className="text-right">Status</span>
                  </div>
                  <ul className="divide-y divide-line">
                    {orders.map((order) => (
                      <li
                        key={order.id}
                        className="grid gap-2 py-3 sm:grid-cols-[1.2fr_1fr_0.7fr_0.8fr] sm:items-center sm:gap-3"
                      >
                        <div className="flex items-center gap-2">
                          <ReceiptText className="h-3.5 w-3.5 shrink-0 text-ink-faint" />
                          <div>
                            <p className="text-[11.5px] leading-tight">{getPlan(order.plan).name.replace('Katha ', '')}</p>
                            <p className="mt-0.5 font-mono text-[7px] uppercase tracking-[0.08em] text-ink-faint">
                              {order.id.slice(-8).toUpperCase()} · {order.provider === 'DEMO' ? 'Demo' : 'Razorpay'}
                            </p>
                          </div>
                        </div>
                        <p className="pl-5 font-mono text-[9px] text-ink-faint sm:pl-0">{orderDate(order.createdAt)}</p>
                        <p className="pl-5 text-[11px] tabular-nums sm:pl-0">{formatCurrency(order.amountCents, order.currency)}</p>
                        <div className="flex items-center justify-between gap-2 pl-5 sm:justify-end sm:pl-0">
                          <StatusBadge status={order.status} />
                          {order.status === 'PAID' ? (
                            <a
                              href={`mailto:hello@katha.events?subject=${encodeURIComponent(`Invoice request ${order.id.slice(-8).toUpperCase()} — ${eventTitle}`)}`}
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
                    <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-ink-faint">Paid to date</p>
                    <p className="font-display text-xl tabular-nums">{formatCurrency(totalPaid)}</p>
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center">
                  <span className="mx-auto grid h-11 w-11 place-items-center border border-line text-ink-faint">
                    <ReceiptText className="h-4 w-4" />
                  </span>
                  <h3 className="mt-4 font-display text-xl leading-tight">No payments yet</h3>
                  <p className="mx-auto mt-1.5 max-w-sm text-[10.5px] leading-relaxed text-ink-faint">
                    This event is on the free plan. When you upgrade, its order will live here.
                  </p>
                </div>
              )}
            </Panel>
          </div>

          <aside className="space-y-4 xl:sticky xl:top-[76px]">
            <Panel eyebrow="The promise" title="No fine print">
              <ul className="space-y-3">
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage" />
                  <div>
                    <p className="text-[11.5px] font-medium">One-time, not a subscription</p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-ink-faint">
                      Pay once for this event. It stays live through every function and every thank-you note.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-sage" />
                  <div>
                    <p className="text-[11.5px] font-medium">No per-guest fees</p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-ink-faint">
                      Bring 25 or 3,000 guests. The price never moves with the guest list.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <Download className="mt-0.5 h-4 w-4 shrink-0 text-sage" />
                  <div>
                    <p className="text-[11.5px] font-medium">Your guest list is yours</p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-ink-faint">
                      Export to CSV whenever you like. No lock-in, no hostage data.
                    </p>
                  </div>
                </li>
              </ul>
            </Panel>

            <Panel eyebrow="Secure payments" title="Powered by Razorpay">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center border border-line bg-paper">
                  <Lock className="h-4 w-4 text-ink-soft" />
                </span>
                <div>
                  <p className="text-[11.5px] font-medium">256-bit secure checkout</p>
                  <p className="mt-0.5 font-mono text-[7px] uppercase tracking-[0.08em] text-ink-faint">
                    Cards · UPI · Netbanking · Wallets
                  </p>
                </div>
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-ink-faint">
                Payments are processed by Razorpay. Katha never sees or stores your card details.
                GST invoices are available on request.
              </p>
            </Panel>

            <div className="border border-line bg-paper-deep/40 p-4">
              <p className="flex items-center gap-1.5 font-mono text-[7px] uppercase tracking-[0.13em] text-ink-faint">
                <HelpCircle className="h-3 w-3" /> Need help choosing?
              </p>
              <p className="mt-2 text-[11px] leading-relaxed text-ink-soft">
                Tell us the guest count and the shape of the event. We will tell you honestly which
                plan you need — including if the answer is free.
              </p>
              <a
                href={`mailto:hello@katha.events?subject=${encodeURIComponent(`Plan help — ${eventTitle}`)}`}
                className="mt-3 inline-flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.12em] text-vermilion underline underline-offset-2"
              >
                Ask a human <ArrowUpRight className="h-3 w-3" />
              </a>
            </div>

            <ButtonLink href="/pricing" variant="ghost" className="w-full">
              Compare all plans <ArrowUpRight className="h-3.5 w-3.5" />
            </ButtonLink>
          </aside>
        </div>
      </div>
    </div>
  );
}
