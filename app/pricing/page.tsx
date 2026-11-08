import { Fragment } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, Check, Minus, ShieldCheck } from 'lucide-react';
import { SiteHeader } from '@/components/marketing/site-header';
import { SiteFooter } from '@/components/marketing/site-footer';
import { PricingCards } from '@/components/marketing/pricing-cards';
import { FaqList } from '@/components/marketing/faq-list';
import { FinalCta } from '@/components/marketing/final-cta';
import { FAQ_ITEMS } from '@/lib/faq';
import { PLANS } from '@/lib/plans';
import { absoluteUrl } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Pricing — one event, one price',
  description:
    'Katha pricing for Indian celebrations. Start free with 25 guests. Utsav is ₹1,999 per event for 300 guests. Atelier is ₹4,999 per event for 3,000 guests. One-time pricing, no subscriptions, no per-guest fees.',
  alternates: { canonical: '/pricing' },
  openGraph: {
    title: 'Katha pricing — the celebration, not the headcount',
    description: 'One-time pricing per event. No subscriptions. No per-guest fees.',
    url: absoluteUrl('/pricing')
  }
};

const COMPARISON: Array<{ group: string; rows: Array<{ label: string; values: [boolean | string, boolean | string, boolean | string] }> }> = [
  {
    group: 'The invitation',
    rows: [
      { label: 'Original Katha designs', values: ['All 8', 'All 8', 'All 8'] },
      { label: 'Living invitation link', values: [true, true, true] },
      { label: 'Guest Lens personal links', values: [true, true, true] },
      { label: 'Removes Katha watermark', values: [false, true, true] },
      { label: 'Bilingual invite content', values: [true, true, true] },
      { label: 'Custom domain', values: [false, 'Soon', 'Soon'] }
    ]
  },
  {
    group: 'Guests & replies',
    rows: [
      { label: 'Guest limit', values: ['25', '300', '3,000'] },
      { label: 'RSVP, plus-ones & meals', values: [true, true, true] },
      { label: 'Wishes wall with moderation', values: [true, true, true] },
      { label: 'WhatsApp sharing', values: [true, true, true] },
      { label: 'Paste guest list + CSV export', values: [true, true, true] },
      { label: 'QR guest passes & check-in desk', values: [true, true, true] }
    ]
  },
  {
    group: 'The celebration',
    rows: [
      { label: 'Gifting with Razorpay', values: [true, true, true] },
      { label: 'AI Atelier invite scan', values: [true, true, true] },
      { label: 'Priority WhatsApp support', values: [false, true, true] },
      { label: 'Design review on request', values: [false, false, true] }
    ]
  }
];

const PRICING_FAQ = FAQ_ITEMS.filter((item) => item.category === 'Payments' || item.category === 'Product').slice(0, 6);

export default function PricingPage() {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: PRICING_FAQ.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer }
    }))
  };

  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="relative overflow-hidden border-b border-line">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <span className="absolute -right-10 top-1/2 hidden -translate-y-1/2 select-none font-devanagari text-[20rem] leading-none text-vermilion/[0.045] lg:block">
              शुभ
            </span>
            <div className="absolute bottom-0 left-0 h-60 w-60 dot-grid opacity-25" />
          </div>
          <div className="shell relative grid gap-10 pb-14 pt-12 md:pb-20 md:pt-16 lg:grid-cols-[1.14fr_0.86fr] lg:items-end lg:pb-20">
            <div>
              <p className="eyebrow">Pricing, without the small print</p>
              <h1 className="mt-6 max-w-4xl text-[clamp(3.1rem,7.8vw,7.5rem)] leading-[0.84] tracking-[-0.055em]">
                Priced for the
                <br />
                <span className="italic-accent text-vermilion">celebration.</span>
                <br />
                Not the headcount.
              </h1>
            </div>
            <div className="lg:pb-3">
              <p className="max-w-md text-[14px] leading-[1.8] text-ink-soft">
                One price per event. No subscription that quietly renews, no per-guest charges that
                punish you for having a big family. Start free and upgrade only if the guest list
                asks you to.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint">
                <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-sage" /> Razorpay secured</span>
                <span>Prices in INR</span>
                <span>GST may apply</span>
              </div>
            </div>
          </div>
        </section>

        <section className="section-y">
          <div className="shell">
            <PricingCards />
            <div className="mt-6 flex flex-col justify-between gap-2 font-mono text-[8px] uppercase tracking-[0.11em] text-ink-faint sm:flex-row">
              <span>One-time payment · The event stays live until you archive it</span>
              <span>Need more than one event? Ask about planner pricing.</span>
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-paper-deep/35">
          <div className="shell section-y">
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <p className="eyebrow">Compare every feature</p>
                <h2 className="mt-4 text-[clamp(2.1rem,4.5vw,3.7rem)] leading-[0.94]">
                  The same calm.
                  <br />
                  More <span className="italic-accent text-vermilion">room.</span>
                </h2>
              </div>
              <p className="max-w-xs text-[12px] leading-relaxed text-ink-soft sm:text-right">
                Every plan includes a complete, shareable invitation. Higher plans add reach,
                polish and hands-on help.
              </p>
            </div>

            <div className="mt-10 overflow-x-auto border border-line bg-paper-light">
              <table className="w-full min-w-[720px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-line">
                    <th className="w-[44%] px-5 py-5 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint">What's included</th>
                    {PLANS.map((plan) => (
                      <th key={plan.id} className={`px-5 py-5 ${plan.highlighted ? 'bg-ink text-paper-light' : ''}`}>
                        <span className="block font-display text-xl tracking-[-0.035em]">{plan.name}</span>
                        <span className={`mt-1 block font-mono text-[8px] uppercase tracking-[0.12em] ${plan.highlighted ? 'text-paper/45' : 'text-ink-faint'}`}>
                          {plan.priceCents === 0 ? 'Free' : `₹${(plan.priceCents / 100).toLocaleString('en-IN')} · one-time`}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON.map((group) => (
                    <Fragment key={group.group}>
                      <tr key={`${group.group}-heading`}>
                        <td colSpan={4} className="border-b border-line bg-paper-deep/35 px-5 py-3 font-mono text-[8px] uppercase tracking-[0.16em] text-vermilion">
                          {group.group}
                        </td>
                      </tr>
                      {group.rows.map((row) => (
                        <tr key={row.label} className="border-b border-line last:border-b-0">
                          <td className="px-5 py-3.5 text-[12px] text-ink-soft">{row.label}</td>
                          {row.values.map((value, index) => (
                            <td key={index} className={`px-5 py-3.5 ${PLANS[index]?.highlighted ? 'bg-paper-deep/25' : ''}`}>
                              {value === true ? (
                                <Check className="h-4 w-4 text-sage" aria-label="Included" />
                              ) : value === false ? (
                                <Minus className="h-4 w-4 text-ink-faint/50" aria-label="Not included" />
                              ) : (
                                <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-ink-soft">{value}</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="section-y">
          <div className="shell grid gap-12 lg:grid-cols-[0.72fr_1.28fr] lg:gap-20">
            <div>
              <p className="eyebrow">The honest bit</p>
              <h2 className="mt-5 text-[clamp(2rem,4vw,3.2rem)] leading-[0.94]">
                No surprise
                <br />
                <span className="italic-accent text-vermilion">upgrade prompts.</span>
              </h2>
              <p className="mt-5 max-w-sm text-[13px] leading-[1.85] text-ink-soft">
                If your guest list outgrows the Free plan, we'll tell you before you send, not after
                your guests start replying. You can upgrade from inside the studio whenever you are
                ready.
              </p>
              <div className="mt-7 space-y-3">
                {[
                  'Your content stays yours. Export your guest list as CSV anytime.',
                  'Deleting an event permanently removes its guest data.',
                  'Gift payments settle separately from your plan purchase.'
                ].map((item) => (
                  <p key={item} className="flex items-start gap-2.5 text-[11px] leading-relaxed text-ink-soft">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vermilion" />
                    {item}
                  </p>
                ))}
              </div>
              <Link href="/legal/refunds" className="link-underline mt-7 inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em]">
                Read the refund policy <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
            <div>
              <FaqList items={PRICING_FAQ} showCategory />
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-paper-deep/35">
          <div className="shell grid gap-10 py-14 lg:grid-cols-[1fr_1fr_1fr] lg:py-16">
            {[
              {
                label: 'Planners & studios',
                title: 'Running multiple celebrations?',
                body: 'We offer planner pricing for event studios and wedding planners. Write to us with roughly how many events you run a year.',
                href: 'mailto:hello@katha.events?subject=Planner%20pricing',
                cta: 'Ask about planner pricing'
              },
              {
                label: 'Free plan',
                title: 'Really, actually free.',
                body: 'Twenty-five guests, all eight designs, RSVP, wishes and a quiet watermark. No card, no trial clock, no forced demo call.',
                href: '/signup',
                cta: 'Start free'
              },
              {
                label: 'Need help deciding?',
                title: 'Tell us about the event.',
                body: 'A short note about the occasion and guest count is enough. A human will reply with a straight recommendation, not a sales deck.',
                href: 'mailto:hello@katha.events',
                cta: 'Talk to a human'
              }
            ].map((card) => (
              <div key={card.label} className="flex flex-col border-t border-ink/20 pt-5">
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-vermilion">{card.label}</p>
                <h3 className="mt-4 font-display text-[clamp(1.5rem,2.6vw,2rem)] leading-tight">{card.title}</h3>
                <p className="mt-3 flex-1 text-[12px] leading-[1.8] text-ink-soft">{card.body}</p>
                <Link href={card.href} className="link-underline mt-5 inline-flex w-fit items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em]">
                  {card.cta} <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
            ))}
          </div>
        </section>

        <FinalCta />
      </main>
      <SiteFooter />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
    </>
  );
}
