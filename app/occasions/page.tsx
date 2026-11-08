import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, CalendarHeart, Check, ListChecks, Users } from 'lucide-react';
import { SiteHeader } from '@/components/marketing/site-header';
import { SiteFooter } from '@/components/marketing/site-footer';
import { FinalCta } from '@/components/marketing/final-cta';
import { OccasionGrid } from '@/components/marketing/occasion-grid';
import { OccasionGlyph } from '@/components/marketing/occasion-glyph';
import { Reveal } from '@/components/ui/reveal';
import { absoluteUrl } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Every occasion',
  description:
    'Weddings, nikah, engagements, birthdays, anniversaries, baby showers, housewarmings and corporate gatherings — each with its own design language, all run from one calm host studio.',
  alternates: { canonical: '/occasions' },
  openGraph: {
    title: 'Every occasion · Katha',
    description: 'One platform for the whole celebration calendar.',
    url: absoluteUrl('/occasions')
  }
};

const UNIVERSAL = [
  {
    icon: Users,
    title: 'A guest list that thinks ahead.',
    body: 'Groups, sides, plus-ones, private links and meal notes. Built for Indian guest lists that arrive in batches and grow until the last week.'
  },
  {
    icon: CalendarHeart,
    title: 'An invitation that keeps up.',
    body: 'Change the venue, time or dress code once. The link every guest already has updates itself — no “please ignore the previous PDF”.'
  },
  {
    icon: ListChecks,
    title: 'A host desk, not a group chat.',
    body: 'Replies, wishes, gifts and check-ins arrive in one place, with a clear view of what still needs your attention.'
  }
];

const OCCASION_LINES = [
  ['wedding', 'Mehndi to vidaai. One invitation, every ritual.'],
  ['nikah', 'A quiet dua, held beautifully.'],
  ['engagement', 'The yes that started the next chapter.'],
  ['birthday', 'Every age gets the party it deserves.'],
  ['anniversary', 'The years that deserve their own page.'],
  ['baby-shower', 'A soft landing for a very big beginning.'],
  ['housewarming', 'A warm threshold and a guest list to match.'],
  ['corporate', 'Launch nights that look the part.']
] as const;

export default function OccasionsPage() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="relative overflow-hidden border-b border-line">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <span className="absolute -left-8 top-1/2 hidden -translate-y-1/2 select-none font-devanagari text-[24rem] leading-none text-indigo/[0.035] lg:block">
              उत्सव
            </span>
            <div className="absolute right-0 top-0 h-full w-1/3 dot-grid opacity-25" />
          </div>
          <div className="shell relative py-14 md:py-20 lg:py-24">
            <div className="grid gap-10 lg:grid-cols-[1.16fr_0.84fr] lg:items-end">
              <div>
                <p className="eyebrow">The celebration calendar</p>
                <h1 className="mt-6 max-w-4xl text-[clamp(3.2rem,8vw,7.8rem)] leading-[0.84] tracking-[-0.055em]">
                  Every
                  <br />
                  occasion.
                  <br />
                  <span className="italic-accent text-vermilion">One home.</span>
                </h1>
              </div>
              <div className="lg:pb-3">
                <p className="max-w-md text-[14px] leading-[1.8] text-ink-soft">
                  Katha isn't a wedding product with a birthday page bolted on. Each occasion gets
                  its own visual language, copy and guest rhythm — while the host tools stay
                  quietly consistent.
                </p>
                <div className="mt-7 grid grid-cols-2 gap-px border border-line">
                  {[
                    ['08', 'occasions'],
                    ['01', 'living link'],
                    ['00', 'guest apps'],
                    ['∞', 'edits until the day']
                  ].map(([value, label]) => (
                    <div key={label} className="bg-paper-light p-4">
                      <p className="font-display text-2xl tracking-[-0.04em]">{value}</p>
                      <p className="mt-1 font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">{label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-12 grid gap-6 border-t border-line pt-6 sm:grid-cols-2 lg:grid-cols-4">
              {OCCASION_LINES.map(([occasion, line]) => (
                <a
                  key={occasion}
                  href={`#${occasion}`}
                  className="group flex items-center gap-3 text-[12px] leading-snug text-ink-soft transition-colors hover:text-vermilion"
                >
                  <OccasionGlyph occasion={occasion} className="h-6 w-6 shrink-0 text-ink-faint transition-colors group-hover:text-vermilion" />
                  {line}
                </a>
              ))}
            </div>
          </div>
        </section>

        <section className="section-y">
          <div className="shell">
            <div className="mb-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <p className="eyebrow">Browse by celebration</p>
                <h2 className="mt-4 text-[clamp(2.2rem,4.8vw,3.9rem)] leading-[0.94]">
                  What are we
                  <br />
                  celebrating?
                </h2>
              </div>
              <p className="max-w-sm text-[13px] leading-[1.8] text-ink-soft sm:text-right">
                Start with the occasion. We'll pair it with a design, and you can change either
                one later.
              </p>
            </div>
            <OccasionGrid />
          </div>
        </section>

        <section className="border-y border-line bg-paper-deep/35">
          <div className="shell section-y">
            <div className="grid gap-12 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
              <Reveal>
                <p className="eyebrow">What stays the same</p>
                <h2 className="mt-5 text-[clamp(2.4rem,5vw,4.3rem)] leading-[0.92]">
                  The colours
                  <br />
                  change. The
                  <br />
                  <span className="italic-accent text-vermilion">calm doesn't.</span>
                </h2>
                <p className="mt-6 max-w-sm text-[13px] leading-[1.85] text-ink-soft">
                  Whatever the celebration, the host should get the same simple answer to “how are
                  the arrangements going?” — one page, everything up to date.
                </p>
              </Reveal>
              <div className="grid gap-px border border-line bg-line">
                {UNIVERSAL.map((item, index) => (
                  <div key={item.title} className="grid gap-5 bg-paper-light p-6 sm:grid-cols-[auto_1fr_auto] sm:items-start sm:p-8">
                    <item.icon className="h-7 w-7 text-vermilion" strokeWidth={1.2} />
                    <div>
                      <h3 className="font-display text-[clamp(1.45rem,2.4vw,1.9rem)] leading-tight">{item.title}</h3>
                      <p className="mt-2 max-w-xl text-[12px] leading-[1.8] text-ink-soft">{item.body}</p>
                    </div>
                    <span className="font-mono text-[9px] tracking-[0.1em] text-ink-faint">0{index + 1}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="section-y">
          <div className="shell">
            <div className="grid gap-8 border border-line bg-paper-light p-7 md:grid-cols-[1fr_auto] md:items-center md:p-10">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-vermilion">Not on the list?</p>
                <h2 className="mt-3 font-display text-[clamp(1.8rem,3.4vw,2.7rem)] leading-tight">
                  A naming ceremony, a retirement, a just-because dinner.
                </h2>
                <p className="mt-2 max-w-xl text-[12px] leading-relaxed text-ink-soft">
                  Pick the closest occasion, or choose “other” in the studio. The invitation and the
                  guest tools are yours to bend.
                </p>
              </div>
              <Link href="/signup" className="btn btn-vermilion">
                Start a custom event <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint">
              <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-sage" /> No subscription</span>
              <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-sage" /> Free for 25 guests</span>
              <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-sage" /> Upgrade only when you need it</span>
            </div>
          </div>
        </section>

        <FinalCta />
      </main>
      <SiteFooter />
    </>
  );
}
