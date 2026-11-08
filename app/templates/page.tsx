import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowDown, ArrowUpRight, Feather, Frame, Infinity as InfinityIcon } from 'lucide-react';
import { SiteHeader } from '@/components/marketing/site-header';
import { SiteFooter } from '@/components/marketing/site-footer';
import { FinalCta } from '@/components/marketing/final-cta';
import { TemplateGallery } from '@/components/templates/template-gallery';
import { Reveal } from '@/components/ui/reveal';
import { TEMPLATES } from '@/lib/templates';
import { absoluteUrl } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'The template collection',
  description:
    'Eight original invitation designs for Indian celebrations — editorial type, hand-drawn motifs and room for every ritual. Wedding, nikah, birthday, anniversary, baby shower, housewarming and corporate.',
  alternates: { canonical: '/templates' },
  openGraph: {
    title: 'The Katha template collection',
    description: 'Eight original designs. Written for real families.',
    url: absoluteUrl('/templates')
  }
};

const PRINCIPLES = [
  {
    icon: Feather,
    number: '01',
    title: 'Type with a point of view.',
    body: 'Every design starts with a display face and a rhythm — not a stock illustration. The words should feel like they were set for your family, not dropped into a template.'
  },
  {
    icon: Frame,
    number: '02',
    title: 'Room for the ritual.',
    body: 'Mehndi at home. Cake at four. The office party with a strict 9:30 finish. Each design has space for the schedule, dress code, food and stories that make your event yours.'
  },
  {
    icon: InfinityIcon,
    number: '03',
    title: 'Never actually finished.',
    body: 'Templates are a first draft, not a cage. Swap the palette, the words, the agenda, the image — even the occasion. The invitation grows with the celebration.'
  }
];

export default function TemplatesPage() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="relative overflow-hidden border-b border-line">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <span className="absolute -right-10 top-1/2 hidden -translate-y-1/2 select-none font-devanagari text-[22rem] leading-none text-vermilion/[0.045] lg:block">
              कला
            </span>
            <div className="absolute bottom-0 right-0 h-64 w-64 dot-grid opacity-30" />
          </div>
          <div className="shell relative grid gap-10 pb-14 pt-12 md:pb-20 md:pt-16 lg:grid-cols-[1.2fr_0.8fr] lg:items-end lg:pb-24">
            <div>
              <p className="eyebrow">The Katha collection · Vol. 01</p>
              <h1 className="mt-6 max-w-4xl text-[clamp(3.2rem,8.4vw,8rem)] leading-[0.84] tracking-[-0.055em]">
                Eight ways
                <br />
                to begin a <span className="italic-accent text-vermilion">story.</span>
              </h1>
            </div>
            <div className="lg:pb-3">
              <p className="max-w-md text-[14px] leading-[1.8] text-ink-soft">
                A small, deliberate collection. Each design is drawn and built in-house for a
                different kind of Indian gathering — then left deliberately open for you to bend.
              </p>
              <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint">
                <span>08 original designs</span>
                <span aria-hidden>·</span>
                <span>1 living invite each</span>
                <span aria-hidden>·</span>
                <span>endlessly editable</span>
              </div>
              <a
                href="#collection"
                className="mt-7 inline-flex items-center gap-2 border-b border-ink pb-1 font-mono text-[9px] uppercase tracking-[0.16em]"
              >
                Browse the collection <ArrowDown className="h-3 w-3" />
              </a>
            </div>
          </div>
        </section>

        <section id="collection" className="section-y">
          <div className="shell">
            <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-vermilion">The invitation archive</p>
                <h2 className="mt-3 font-display text-[clamp(2rem,4.2vw,3.4rem)] leading-none tracking-[-0.045em]">
                  Find the one that sounds like you.
                </h2>
              </div>
              <p className="max-w-xs font-mono text-[8px] uppercase leading-relaxed tracking-[0.13em] text-ink-faint sm:text-right">
                Every design includes RSVP, guest management,
                wishes, maps, calendar and publishing.
              </p>
            </div>
            <TemplateGallery templates={TEMPLATES} />
          </div>
        </section>

        <section className="border-y border-line bg-paper-deep/35">
          <div className="shell section-y">
            <div className="grid gap-12 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
              <Reveal>
                <p className="eyebrow">How we design</p>
                <h2 className="mt-5 text-[clamp(2.4rem,5vw,4.4rem)] leading-[0.92]">
                  A template
                  <br />
                  should never
                  <br />
                  <span className="italic-accent text-vermilion">feel templated.</span>
                </h2>
                <p className="mt-6 max-w-sm text-[13px] leading-[1.85] text-ink-soft">
                  We're not in the business of filling a gallery. Each of these eight directions
                  exists for a reason, and each can hold a seriously different celebration.
                </p>
                <Link
                  href="/occasions"
                  className="link-underline mt-7 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em]"
                >
                  Shop by occasion <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Reveal>
              <div className="grid gap-px border border-line bg-line md:grid-cols-3">
                {PRINCIPLES.map((principle) => (
                  <div key={principle.number} className="flex flex-col bg-paper-light p-6">
                    <div className="flex items-start justify-between">
                      <principle.icon aria-hidden strokeWidth={1.2} className="h-6 w-6 text-vermilion" />
                      <span className="font-mono text-[9px] tracking-[0.1em] text-ink-faint">{principle.number}</span>
                    </div>
                    <h3 className="mt-12 font-display text-[clamp(1.4rem,2.2vw,1.8rem)] leading-tight">{principle.title}</h3>
                    <p className="mt-3 text-[11px] leading-[1.75] text-ink-soft">{principle.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="section-y">
          <div className="shell grid gap-10 lg:grid-cols-[0.92fr_1.08fr] lg:items-center">
            <div>
              <p className="eyebrow">Design-to-details ratio</p>
              <h2 className="mt-5 text-[clamp(2.4rem,5.1vw,4.5rem)] leading-[0.92]">
                Pretty on the
                <br />
                surface. Useful
                <br />
                <span className="italic-accent text-vermilion">underneath.</span>
              </h2>
              <p className="mt-6 max-w-md text-[13px] leading-[1.85] text-ink-soft">
                Under every cover is a complete host workspace: RSVP tracking, meal preferences,
                guest links, a moderated wish wall, gifting and check-in. You shouldn't have to buy
                a second tool to run the party.
              </p>
            </div>
            <div className="grid grid-cols-2 border border-line bg-paper-light md:grid-cols-3">
              {[
                ['01', 'Living invite'],
                ['02', 'Guest CRM'],
                ['03', 'RSVP tracker'],
                ['04', 'Meal notes'],
                ['05', 'Wish wall'],
                ['06', 'Gifting'],
                ['07', 'Check-in desk'],
                ['08', 'Calendar'],
                ['09', 'AI Atelier']
              ].map(([number, label], index) => (
                <div
                  key={label}
                  className={`p-5 ${index % 2 === 0 ? '' : 'border-l'} ${index >= 2 ? 'border-t' : ''} ${
                    index % 3 !== 2 ? 'md:border-r' : 'md:border-r-0'
                  } md:border-t`}
                >
                  <span className="font-mono text-[8px] tracking-[0.12em] text-ink-faint">{number}</span>
                  <p className="mt-6 text-[12px] font-medium text-ink">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <FinalCta />
      </main>
      <SiteFooter />
    </>
  );
}
