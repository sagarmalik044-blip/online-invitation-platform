import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, Check, MapPin, Sparkles, Users } from 'lucide-react';
import { SiteHeader } from '@/components/marketing/site-header';
import { SiteFooter } from '@/components/marketing/site-footer';
import { BrandLink } from '@/components/ui/button-link';
import { OccasionGlyph } from '@/components/marketing/occasion-glyph';
import { TemplateCover } from '@/components/templates/template-card';
import { TemplateArt } from '@/components/art/template-art';
import { OCCASIONS, TEMPLATES, getOccasion, getTemplate } from '@/lib/templates';
import { absoluteUrl } from '@/lib/utils';

type Props = { params: { slug: string } };

export const dynamicParams = false;

export function generateStaticParams() {
  return OCCASIONS.map((occasion) => ({ slug: occasion.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const occasion = getOccasion(params.slug);
  if (!occasion) return { title: 'Occasion not found' };
  return {
    title: `${occasion.name} — invitations & guest management`,
    description: occasion.description,
    alternates: { canonical: `/occasions/${occasion.slug}` },
    openGraph: {
      title: `${occasion.name} invitations · Katha`,
      description: occasion.description,
      url: absoluteUrl(`/occasions/${occasion.slug}`)
    }
  };
}

const DETAILS: Record<string, { moments: string[]; note: string; demos: { label: string; href: string } | null }> = {
  wedding: {
    moments: ['Save the date', 'Mehndi & haldi', 'Sangeet', 'The wedding', 'Reception'],
    note: 'Built for the week-long wedding, not just the one day. Every ritual can have a time, a place and its own note.',
    demos: { label: 'Walk through a real wedding invite', href: '/i/aarav-weds-meher-demo' }
  },
  nikah: {
    moments: ['The proposal', 'Mehendi night', 'Nikah', 'Walima', 'Family dinner'],
    note: 'A restrained invitation with the grace of a dua, built for bilingual copy and large family groups.',
    demos: null
  },
  engagement: {
    moments: ['The ring', 'Family introductions', 'Dinner', 'After-party'],
    note: 'A tender page for the yes — and a head start on the wedding guest list you will need later.',
    demos: null
  },
  birthday: {
    moments: ['Cake', 'Games', 'Dinner', 'The after-party'],
    note: 'Playful for the small people, composed for milestone birthdays. One page that grows up with the plan.',
    demos: null
  },
  anniversary: {
    moments: ['Cocktails', 'Renewal of vows', 'Dinner', 'Speeches'],
    note: 'Designed around the years, not just the evening. Add the story, the memories that matter and the people who were there.',
    demos: null
  },
  'baby-shower': {
    moments: ['Blessings', 'Lunch', 'Games', 'Dessert'],
    note: 'A calm, generous invitation for godh bharai, with space for every auntie to leave a blessing.',
    demos: null
  },
  housewarming: {
    moments: ['Griha pravesh', 'Puja', 'Lunch', 'The first toast'],
    note: 'Floor plans change, lunch counts change. One link for the new address that updates itself.',
    demos: null
  },
  corporate: {
    moments: ['Arrival', 'Keynote', 'Dinner', 'Open mic'],
    note: 'A polished event page with an agenda, guest lists and a check-in desk your team can actually run.',
    demos: { label: 'See The Long Table live', href: '/i/the-long-table-demo' }
  }
};

const FEATURES = [
  'A personalised invitation link for every guest',
  'RSVP with plus-ones and meal preferences',
  'One editable schedule and venue map',
  'A moderated wish wall',
  'Guest passes & a check-in desk',
  'WhatsApp sharing and calendar links'
];

export default function OccasionDetailPage({ params }: Props) {
  const occasion = getOccasion(params.slug);
  if (!occasion) notFound();
  const template = getTemplate(occasion.templateSlug);
  const details = DETAILS[occasion.slug] ?? DETAILS.wedding;
  const related = OCCASIONS.filter((item) => item.slug !== occasion.slug)
    .filter((item) => item.slug === 'wedding' || item.slug === 'birthday' || item.slug === 'corporate')
    .slice(0, 3);
  const p = template.palette;

  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="relative overflow-hidden border-b border-line">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-45"
            style={{ background: `radial-gradient(ellipse at 80% 32%, ${p.glow} 0%, transparent 60%)` }}
          />
          <div className="shell relative py-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <Link href="/occasions" className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-soft hover:text-vermilion">
                <ArrowLeft className="h-3.5 w-3.5" /> All occasions
              </Link>
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-faint">
                Katha / {occasion.nativeName}
              </span>
            </div>

            <div className="mt-10 grid gap-12 pb-12 md:pb-20 lg:grid-cols-[0.96fr_1.04fr] lg:items-center lg:gap-16">
              <div>
                <div className="flex items-center gap-3">
                  <OccasionGlyph occasion={occasion.slug} className="h-12 w-12 text-vermilion" />
                  <div>
                    <p className="eyebrow">Invitations for</p>
                    <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-faint">
                      {occasion.nativeName}
                    </p>
                  </div>
                </div>
                <h1 className="mt-5 text-[clamp(3.4rem,8.8vw,7.8rem)] leading-[0.84] tracking-[-0.055em]">
                  {occasion.name}
                  <span className="text-vermilion">.</span>
                </h1>
                <p className="mt-6 max-w-md font-display text-[clamp(1.35rem,2.6vw,1.9rem)] leading-[1.24] tracking-[-0.03em] text-ink-soft">
                  {occasion.line}
                </p>
                <p className="mt-5 max-w-md text-[13px] leading-[1.85] text-ink-soft">
                  {occasion.description}
                </p>

                <div className="mt-8 flex flex-wrap gap-3">
                  <BrandLink href={`/signup?template=${template.slug}&type=${occasion.slug}`} variant="vermilion" size="lg">
                    Create your {occasion.name.toLowerCase().replace(/s$/, '')} invite <ArrowUpRight className="h-4 w-4" />
                  </BrandLink>
                  <Link href={`/templates/${template.slug}`} className="btn btn-outline btn-lg">
                    Meet {template.name}
                  </Link>
                </div>

                <div className="mt-8 flex flex-wrap gap-2">
                  <span className="pill">From Free</span>
                  <span className="pill">Up to 3,000 guests</span>
                  <span className="pill">No app for guests</span>
                </div>
              </div>

              <div className="relative mx-auto w-full max-w-[520px]">
                <div aria-hidden className="absolute -inset-8 rounded-full opacity-40 blur-3xl" style={{ background: p.glow }} />
                <div className="relative border p-2.5 shadow-lift" style={{ background: p.surface, borderColor: `${p.ink}30` }}>
                  <TemplateCover template={template} className="aspect-[4/5] w-full" showStamp />
                  <div className="flex items-center justify-between px-1.5 pb-1 pt-3">
                    <span className="font-mono text-[7px] uppercase tracking-[0.18em]" style={{ color: p.muted }}>
                      {template.name} · Katha
                    </span>
                    <span className="font-mono text-[7px] uppercase tracking-[0.18em]" style={{ color: p.accent }}>
                      {occasion.name}
                    </span>
                  </div>
                </div>
                <div className="absolute -bottom-7 -left-3 max-w-[230px] -rotate-2 border border-line bg-paper-light p-4 shadow-paper sm:-left-6">
                  <p className="font-mono text-[7px] uppercase tracking-[0.18em] text-vermilion">The house design</p>
                  <p className="mt-1.5 font-display text-xl leading-tight">{template.name}</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-ink-faint">{template.mood}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section-y">
          <div className="shell">
            <div className="grid gap-12 lg:grid-cols-[0.82fr_1.18fr] lg:gap-20">
              <div>
                <p className="eyebrow">The shape of the day</p>
                <h2 className="mt-5 text-[clamp(2.3rem,4.8vw,4rem)] leading-[0.92]">
                  More than
                  <br />
                  a date and
                  <br />
                  <span className="italic-accent text-vermilion">a venue.</span>
                </h2>
                <p className="mt-6 max-w-sm text-[13px] leading-[1.85] text-ink-soft">{details.note}</p>
                {details.demos ? (
                  <Link href={details.demos.href} className="link-underline mt-7 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.15em]">
                    {details.demos.label} <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <Link href="/i/aarav-weds-meher-demo" className="link-underline mt-7 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.15em]">
                    See how a living invite feels <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>

              <div>
                <div className="border-t border-line">
                  {details.moments.map((moment, index) => (
                    <div key={moment} className="flex items-baseline justify-between gap-5 border-b border-line py-5">
                      <div className="flex items-baseline gap-5">
                        <span className="font-mono text-[9px] tracking-[0.12em] text-ink-faint">0{index + 1}</span>
                        <p className="font-display text-[clamp(1.3rem,2.5vw,1.9rem)] leading-none">{moment}</p>
                      </div>
                      <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">
                        {occasion.name}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-7 flex items-center gap-3">
                  <span className="h-px w-10 bg-vermilion" />
                  <p className="font-devanagari text-xl text-vermilion">आपका स्वागत है।</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-paper-deep/35">
          <div className="shell section-y grid gap-12 lg:grid-cols-[1.02fr_0.98fr] lg:gap-20">
            <div>
              <p className="eyebrow">The works, included</p>
              <h2 className="mt-5 text-[clamp(2.3rem,4.8vw,3.9rem)] leading-[0.93]">
                One link.
                <br />
                Every answer.
              </h2>
              <p className="mt-5 max-w-md text-[13px] leading-[1.85] text-ink-soft">
                A guest opening the {occasion.name.toLowerCase()} invitation should find everything
                they need without asking a single question in the family group.
              </p>
              <div className="mt-8 grid gap-x-6 gap-y-0 sm:grid-cols-2">
                {FEATURES.map((feature) => (
                  <div key={feature} className="flex items-start gap-2.5 border-t border-line py-3.5">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vermilion" />
                    <span className="text-[11px] leading-relaxed text-ink-soft">{feature}</span>
                  </div>
                ))}
              </div>
              <div className="mt-8 flex flex-wrap gap-3">
                <span className="pill"><Users className="h-3 w-3" /> Built for big families</span>
                <span className="pill"><MapPin className="h-3 w-3" /> Map, calendar, directions</span>
                <span className="pill"><Sparkles className="h-3 w-3" /> AI scan for printed invites</span>
              </div>
            </div>

            <div className="relative overflow-hidden border border-line bg-paper-light p-2">
              <div className="relative aspect-[4/3] overflow-hidden" style={{ background: p.bg }}>
                <TemplateArt template={template} className="absolute inset-0 h-full w-full" />
                <div className="absolute inset-x-0 bottom-0 p-6" style={{ background: `linear-gradient(transparent, ${p.bg} 80%)` }}>
                  <p className="font-mono text-[8px] uppercase tracking-[0.2em]" style={{ color: p.accent }}>
                    {template.nativeName} · {template.name}
                  </p>
                  <p className="mt-2 font-display text-3xl leading-none tracking-[-0.04em]" style={{ color: p.ink }}>
                    {occasion.line}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between px-2 py-3">
                <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-ink-faint">Every word editable</p>
                <Link href={`/templates/${template.slug}`} className="font-mono text-[7px] uppercase tracking-[0.16em] text-vermilion">
                  Explore design
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="section-y">
          <div className="shell">
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <p className="eyebrow">Or maybe you're here for</p>
                <h2 className="mt-4 text-[clamp(2.1rem,4.2vw,3.4rem)] leading-none">A different kind of gathering.</h2>
              </div>
              <Link href="/occasions" className="link-underline inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em]">
                All eight occasions <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="mt-9 grid gap-px border border-line bg-line sm:grid-cols-3">
              {related.map((item) => (
                <Link key={item.slug} href={`/occasions/${item.slug}`} className="group bg-paper-light p-6 transition-colors hover:bg-paper-deep/40">
                  <div className="flex items-start justify-between">
                    <OccasionGlyph occasion={item.slug} className="h-10 w-10 text-ink-faint group-hover:text-vermilion" />
                    <ArrowUpRight className="h-4 w-4 text-ink-faint transition-transform group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-vermilion" />
                  </div>
                  <h3 className="mt-10 font-display text-2xl leading-none">{item.name}</h3>
                  <p className="mt-2 text-[11px] leading-relaxed text-ink-soft">{item.line}</p>
                  <p className="mt-4 font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">{item.templateName}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-line">
          <div className="shell grid gap-8 py-16 lg:grid-cols-[1fr_auto] lg:items-center lg:py-20">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-vermilion">The next {occasion.name.toLowerCase().replace(/s$/, '')} starts here</p>
              <h2 className="mt-3 max-w-2xl text-[clamp(2.2rem,4.6vw,3.8rem)] leading-[0.95]">
                Make something they'll
                <span className="italic-accent text-vermilion"> keep.</span>
              </h2>
              <p className="mt-4 max-w-lg text-[13px] leading-relaxed text-ink-soft">
                Start free with 25 guests. Add the details now, change them until the day — the
                invitation and every guest reply stay in one place.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <BrandLink href={`/signup?template=${template.slug}&type=${occasion.slug}`} variant="vermilion" size="lg">
                Create your invitation <ArrowUpRight className="h-4 w-4" />
              </BrandLink>
              <BrandLink href="/pricing" variant="outline" size="lg">
                See what it costs
              </BrandLink>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
