import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, Check, PenLine, ScanLine, Send, X } from 'lucide-react';
import { SiteHeader } from '@/components/marketing/site-header';
import { SiteFooter } from '@/components/marketing/site-footer';
import { Hero } from '@/components/marketing/hero';
import { Marquee } from '@/components/ui/marquee';
import { SectionHeading } from '@/components/ui/section-heading';
import { Reveal } from '@/components/ui/reveal';
import { OccasionGrid } from '@/components/marketing/occasion-grid';
import { TemplateCard } from '@/components/templates/template-card';
import { TEMPLATES } from '@/lib/templates';
import { FeatureBento } from '@/components/marketing/feature-bento';
import { AiAtelier } from '@/components/marketing/ai-atelier';
import { PricingCards } from '@/components/marketing/pricing-cards';
import { FaqPreview } from '@/components/marketing/faq-list';
import { FinalCta } from '@/components/marketing/final-cta';
import { FAQ_ITEMS } from '@/lib/faq';
import { absoluteUrl } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Katha — The living invitation for every celebration',
  description:
    'One beautiful link for the invitation, RSVP, guest list, meals, wishes, gifting and check-in. Built for Indian weddings, birthdays, nikah, baby showers and every celebration in between.',
  alternates: { canonical: '/' },
  openGraph: {
    title: 'Katha — The living invitation for every celebration',
    description:
      'One beautiful link for the invitation, RSVP, guest list, meals, wishes, gifting and check-in.',
    url: absoluteUrl('/')
  }
};

const OLD_WAY = [
  {
    before: 'The guest list lives in three phones, two aunties and a Google Sheet.',
    after: 'One live list with every reply, plus-one, meal and note in its place.'
  },
  {
    before: 'The “invitation” is a 9 MB video nobody can forward without a fight.',
    after: 'A link that opens in a second, updates itself and looks like a magazine.'
  },
  {
    before: 'The venue pin gets lost under 400 messages about a missed sangeet.',
    after: 'Date, map, schedule, dress code and guest pass — all on one page.'
  }
];

const STEPS = [
  {
    icon: ScanLine,
    number: '01',
    title: 'Start with a scan.',
    body: 'Upload the printer’s draft or paste the text. AI Atelier pulls out the names, dates and venue so you can stop copying things into forms.'
  },
  {
    icon: PenLine,
    number: '02',
    title: 'Make it sound like you.',
    body: 'Choose one of eight original designs, then edit the words, rituals, dress code and guest list until the page feels like your family wrote it.'
  },
  {
    icon: Send,
    number: '03',
    title: 'Send one living link.',
    body: 'Share it on WhatsApp with personal guest links. Replies, meals, wishes and check-ins flow back into the host studio in real time.'
  }
];

const HOME_FAQ = FAQ_ITEMS.slice(0, 6);

export default function HomePage() {
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        name: 'Katha',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        description:
          'A living invitation platform for Indian celebrations with RSVP, guest management, wishes, gifting and check-in.',
        offers: [
          { '@type': 'Offer', price: '0', priceCurrency: 'INR', name: 'Katha Free' },
          { '@type': 'Offer', price: '1999', priceCurrency: 'INR', name: 'Utsav' },
          { '@type': 'Offer', price: '4999', priceCurrency: 'INR', name: 'Atelier' }
        ]
      },
      {
        '@type': 'FAQPage',
        mainEntity: HOME_FAQ.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: { '@type': 'Answer', text: item.answer }
        }))
      }
    ]
  };

  return (
    <>
      <SiteHeader />
      <main id="main">
        <Marquee
          items={[
            'One living link',
            'Weddings · Nikah · Birthdays · Anniversaries',
            'RSVP without the group-chat chaos',
            'Wishes worth keeping',
            'Check-in without clipboards'
          ]}
          dark
        />
        <Hero />

        <section className="section-y">
          <div className="shell">
            <div className="grid gap-12 lg:grid-cols-[0.84fr_1.16fr] lg:gap-20">
              <Reveal>
                <p className="eyebrow">Why Katha exists</p>
                <h2 className="mt-5 text-[clamp(2.6rem,5.4vw,4.9rem)] leading-[0.92] tracking-[-0.05em]">
                  A wedding is
                  <br />
                  not a group
                  <br />
                  <span className="italic-accent text-vermilion">chat.</span>
                </h2>
                <p className="mt-6 max-w-sm text-[13px] leading-[1.85] text-ink-soft">
                  We built Katha because the most important day of your life deserves better than
                  a forwarded JPEG, a spreadsheet called “FINAL_final_v3”, and a hundred messages
                  asking what time dinner starts.
                </p>
                <p className="mt-4 max-w-sm text-[13px] leading-[1.85] text-ink-soft">
                  The invitation should be the front door to the whole celebration — not a file
                  that gets lost on the way.
                </p>
                <Link
                  href="/about"
                  className="link-underline mt-7 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em]"
                >
                  Read our story <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Reveal>

              <Reveal delay={120}>
                <div className="border border-line bg-paper-light">
                  <div className="grid grid-cols-[1fr_1fr] border-b border-line">
                    <div className="border-r border-line px-5 py-4">
                      <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-faint">The old way</p>
                    </div>
                    <div className="bg-ink px-5 py-4 text-paper-light">
                      <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-marigold">With Katha</p>
                    </div>
                  </div>
                  {OLD_WAY.map((row, index) => (
                    <div key={row.before} className="grid grid-cols-[1fr_1fr] border-b border-line last:border-0">
                      <div className="flex gap-3 border-r border-line px-5 py-6">
                        <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-faint/70" aria-hidden />
                        <p className="text-[12px] leading-relaxed text-ink-faint">{row.before}</p>
                      </div>
                      <div className="flex gap-3 bg-paper-deep/30 px-5 py-6">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sage" aria-hidden />
                        <p className="text-[12px] leading-relaxed text-ink-soft">{row.after}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-right font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint">
                  The best compliment? “I already RSVP’d.”
                </p>
              </Reveal>
            </div>
          </div>
        </section>

        <section id="occasions" className="border-y border-line bg-paper-deep/35">
          <div className="shell section-y">
            <SectionHeading
              eyebrow="Every celebration"
              title={
                <>
                  One platform for
                  <br />
                  the whole <span className="italic-accent text-vermilion">calendar.</span>
                </>
              }
              description="The colours change, the rituals change, the guest list changes. The calm underneath stays the same."
              action={{ label: 'Explore occasions', href: '/occasions' }}
              className="mb-12"
            />
            <OccasionGrid />
          </div>
        </section>

        <section id="templates" className="section-y">
          <div className="shell">
            <SectionHeading
              eyebrow="The collection"
              title={
                <>
                  Eight original designs.
                  <br />
                  Written for <span className="italic-accent text-vermilion">real</span> families.
                </>
              }
              description="Editorial type, hand-drawn motifs and room for every ritual. No stock flowers, no clip-art mandalas, no template-shaped celebrations."
              action={{ label: 'View all templates', href: '/templates' }}
              className="mb-12"
            />
            <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
              {TEMPLATES.filter((template) => template.featured).slice(0, 4).map((template, index) => (
                <Reveal key={template.slug} delay={index * 80}>
                  <TemplateCard template={template} index={TEMPLATES.indexOf(template)} />
                </Reveal>
              ))}
            </div>
            <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-line pt-5 sm:flex-row sm:items-center">
              <p className="max-w-xl text-[12px] leading-relaxed text-ink-soft">
                Every design is built in-house and endlessly editable. Use one as your first
                draft, then bend it until it sounds like your family.
              </p>
              <Link
                href="/templates"
                className="inline-flex items-center gap-2 border-b border-ink pb-1 font-mono text-[10px] uppercase tracking-[0.16em]"
              >
                See the other four <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>

        <section id="why" className="border-y border-line bg-paper-deep/35">
          <div className="shell section-y">
            <SectionHeading
              eyebrow="The host studio"
              title={
                <>
                  More than a
                  <br />
                  pretty <span className="italic-accent text-vermilion">link.</span>
                </>
              }
              description="The page guests see is the beginning. Behind it is a quiet set of tools that keeps the whole celebration in one place."
              action={{ label: 'Take the studio tour', href: '/about#studio' }}
              className="mb-12"
            />
            <Reveal>
              <FeatureBento />
            </Reveal>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint">
              <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-sage" /> Private guest data</span>
              <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-sage" /> Paste import &amp; CSV export</span>
              <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-sage" /> Works on every phone</span>
              <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-sage" /> No app downloads</span>
            </div>
          </div>
        </section>

        <section id="how" className="section-y">
          <div className="shell">
            <SectionHeading
              eyebrow="How it works"
              title={
                <>
                  From an idea
                  <br />
                  to <span className="italic-accent text-vermilion">“I’m coming.”</span>
                </>
              }
              description="A host should be planning a celebration, not managing software. Katha is built to disappear into the background."
              className="mb-12"
            />
            <div className="grid gap-px border border-line bg-line md:grid-cols-3">
              {STEPS.map((step, index) => (
                <div key={step.number} className="flex flex-col bg-paper-light p-7 md:p-9">
                  <div className="flex items-start justify-between">
                    <step.icon className="h-7 w-7 text-vermilion" aria-hidden strokeWidth={1.2} />
                    <span className="font-mono text-[10px] tracking-[0.12em] text-ink-faint">{step.number}</span>
                  </div>
                  <h3 className="mt-12 font-display text-[clamp(1.5rem,2.6vw,2.1rem)] leading-tight tracking-[-0.04em]">
                    {step.title}
                  </h3>
                  <p className="mt-3 text-[12px] leading-[1.8] text-ink-soft">{step.body}</p>
                  {index === 1 ? (
                    <span className="mt-6 inline-flex w-fit items-center gap-1.5 border border-line px-2.5 py-1 font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">
                      <span className="status-dot bg-saffron" style={{ background: '#E7A23A' }} /> 8 designs included
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
            <p className="mt-6 text-center font-mono text-[8px] uppercase tracking-[0.16em] text-ink-faint">
              About twenty minutes to a first draft. The memories last considerably longer.
            </p>
          </div>
        </section>

        <section id="ai" className="relative overflow-hidden border-y border-line bg-paper-deep/35">
          <div className="shell section-y">
            <Reveal>
              <AiAtelier />
            </Reveal>
          </div>
        </section>

        <section id="pricing" className="section-y">
          <div className="shell">
            <SectionHeading
              eyebrow="Pricing"
              title={
                <>
                  Priced for the
                  <br />
                  <span className="italic-accent text-vermilion">celebration,</span> not the headcount.
                </>
              }
              description="One-time pricing per event. No subscriptions, no per-guest fees, no surprise upgrade prompts while you are choosing a sangeet outfit."
              action={{ label: 'Compare every feature', href: '/pricing' }}
              className="mb-12"
            />
            <PricingCards />
            <div className="mt-5 flex flex-col justify-between gap-2 font-mono text-[8px] uppercase tracking-[0.11em] text-ink-faint sm:flex-row">
              <span>Prices in INR · GST may apply at checkout · Razorpay secured</span>
              <span>Cancel nothing. There is no subscription.</span>
            </div>
          </div>
        </section>

        <section id="faq" className="border-t border-line bg-paper-deep/35">
          <div className="shell section-y">
            <FaqPreview />
          </div>
        </section>

        <FinalCta />
      </main>
      <SiteFooter />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />
    </>
  );
}
