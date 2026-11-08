import type { Metadata } from 'next';
import { ArrowUpRight, MessageCircle } from 'lucide-react';
import { SiteHeader } from '@/components/marketing/site-header';
import { SiteFooter } from '@/components/marketing/site-footer';
import { FaqList } from '@/components/marketing/faq-list';
import { BrandLink } from '@/components/ui/button-link';
import { FinalCta } from '@/components/marketing/final-cta';
import { FAQ_ITEMS } from '@/lib/faq';
import { absoluteUrl } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Frequently asked questions',
  description:
    'Everything hosts ask about Katha: invites, guests, Guest Lens, RSVP, payments, gifts, privacy, check-in and what happens after the celebration.',
  alternates: { canonical: '/faq' },
  openGraph: {
    title: 'Katha — frequently asked questions',
    description: 'Invites, guests, payments, privacy and the small details. Answered.',
    url: absoluteUrl('/faq')
  }
};

const CATEGORIES = ['Product', 'Guests', 'Payments', 'Privacy'] as const;

const CATEGORY_NOTES: Record<(typeof CATEGORIES)[number], string> = {
  Product: "What Katha is, what it isn't, and how the invitation actually works.",
  Guests: 'Guest links, RSVP, plus-ones, meals and the check-in desk.',
  Payments: 'Pricing, Razorpay, gifting and what happens if you change your mind.',
  Privacy: 'Your guest list, your data, and how we keep it private.'
};

export default function FaqPage() {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_ITEMS.map((item) => ({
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
            <span className="absolute -right-8 top-1/2 hidden -translate-y-1/2 select-none font-devanagari text-[19rem] leading-none text-indigo/[0.035] lg:block">
              प्रश्न
            </span>
            <div className="absolute bottom-0 left-0 h-56 w-56 dot-grid opacity-25" />
          </div>
          <div className="shell relative grid gap-10 pb-14 pt-12 md:pb-20 md:pt-16 lg:grid-cols-[1.12fr_0.88fr] lg:items-end">
            <div>
              <p className="eyebrow">Questions, answered</p>
              <h1 className="mt-6 max-w-4xl text-[clamp(3.2rem,8vw,7.6rem)] leading-[0.84] tracking-[-0.055em]">
                The things
                <br />
                hosts ask us
                <br />
                <span className="italic-accent text-vermilion">first.</span>
              </h1>
            </div>
            <div className="lg:pb-3">
              <p className="max-w-md text-[14px] leading-[1.8] text-ink-soft">
                If it concerns the invitation, the guest list, the money, or the data, it's probably
                here. If it isn't, write to us — a human will answer.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <a href="mailto:hello@katha.events" className="btn btn-outline btn-sm">
                  <MessageCircle className="h-3.5 w-3.5" /> Ask a human
                </a>
                <span className="font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint">Usually within one working day</span>
              </div>
            </div>
          </div>
        </section>

        <section className="section-y">
          <div className="shell grid gap-12 lg:grid-cols-[0.32fr_0.68fr] lg:gap-20">
            <aside className="lg:sticky lg:top-28 lg:self-start">
              <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-faint">On this page</p>
              <nav className="mt-5 flex flex-col border-t border-line">
                {CATEGORIES.map((category) => (
                  <a
                    key={category}
                    href={`#${category.toLowerCase()}`}
                    className="group flex items-baseline justify-between border-b border-line py-3.5"
                  >
                    <span className="font-display text-xl tracking-[-0.03em] transition-colors group-hover:text-vermilion">{category}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-ink-faint transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-vermilion" />
                  </a>
                ))}
              </nav>
              <div className="mt-7 border border-line bg-paper-light p-4">
                <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-vermilion">Still curious?</p>
                <p className="mt-2 text-[11px] leading-relaxed text-ink-soft">
                  Tell us about the celebration and the guest count. We'll give you a straight
                  answer, not a sales deck.
                </p>
                <a href="mailto:hello@katha.events" className="link-underline mt-3 inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.13em]">
                  hello@katha.events <ArrowUpRight className="h-3 w-3" />
                </a>
              </div>
            </aside>

            <div>
              {CATEGORIES.map((category, index) => {
                const items = FAQ_ITEMS.filter((item) => item.category === category);
                return (
                  <section key={category} id={category.toLowerCase()} className={index === 0 ? '' : 'mt-14 scroll-mt-28'}>
                    <div className="flex items-end justify-between gap-5 border-b border-ink/30 pb-3">
                      <div>
                        <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-vermilion">0{index + 1}</p>
                        <h2 className="mt-2 font-display text-[clamp(1.9rem,3.5vw,2.8rem)] leading-none">{category}</h2>
                      </div>
                      <p className="hidden max-w-[220px] text-right text-[10px] leading-relaxed text-ink-faint sm:block">
                        {CATEGORY_NOTES[category]}
                      </p>
                    </div>
                    <FaqList items={items} />
                  </section>
                );
              })}

              <section className="mt-14 border border-line bg-paper-light p-6 md:p-8">
                <div className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div>
                    <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-vermilion">One more thing</p>
                    <h2 className="mt-2 font-display text-2xl leading-tight">The fastest way to understand Katha is to open one.</h2>
                    <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">
                      No signup needed. The demo invitation is fully interactive — RSVP, wishes,
                      gifts and all.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <BrandLink href="/i/aarav-weds-meher-demo" variant="solid">Open the demo</BrandLink>
                    <BrandLink href="/signup" variant="outline">Create yours</BrandLink>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </section>

        <FinalCta />
      </main>
      <SiteFooter />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
    </>
  );
}
