import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, Check, Layers, PenLine, Sparkles } from 'lucide-react';
import { SiteHeader } from '@/components/marketing/site-header';
import { SiteFooter } from '@/components/marketing/site-footer';
import { BrandLink } from '@/components/ui/button-link';
import { Reveal } from '@/components/ui/reveal';
import { TemplateArt } from '@/components/art/template-art';
import { TemplateCard } from '@/components/templates/template-card';
import { TEMPLATES, getOccasion, getTemplate } from '@/lib/templates';
import { absoluteUrl } from '@/lib/utils';

type Props = { params: { slug: string } };

export const dynamicParams = false;

export function generateStaticParams() {
  return TEMPLATES.map((template) => ({ slug: template.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const template = TEMPLATES.find((item) => item.slug === params.slug);
  if (!template) return { title: 'Template not found' };

  return {
    title: `${template.name} — ${template.occasionLabel} invitation`,
    description: template.description,
    alternates: { canonical: `/templates/${template.slug}` },
    openGraph: {
      title: `${template.name} — a Katha ${template.occasionLabel.toLowerCase()} invitation`,
      description: template.description,
      url: absoluteUrl(`/templates/${template.slug}`)
    }
  };
}

const INCLUDED = [
  'A personalised living invitation link',
  'RSVP, meals and plus-one tracking',
  'Guest list, groups and private guest links',
  'Schedule, dress code and venue map',
  'Wish wall with host moderation',
  'Add-to-calendar and WhatsApp sharing',
  'Guest passes & a check-in desk',
  'Full studio editing, right up to the event'
];

export default function TemplateDetailPage({ params }: Props) {
  const template = TEMPLATES.find((item) => item.slug === params.slug);
  if (!template) notFound();

  const occasion = getOccasion(template.occasion);
  const related = TEMPLATES.filter((item) => item.slug !== template.slug)
    .sort((a, b) => (a.occasion === template.occasion ? -1 : 1))
    .slice(0, 3);
  const demo =
    template.slug === 'gulmohar'
      ? '/i/aarav-weds-meher-demo'
      : template.slug === 'studio-27'
        ? '/i/the-long-table-demo'
        : null;

  const p = template.palette;

  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="relative overflow-hidden border-b border-line">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{ background: `radial-gradient(ellipse at 78% 32%, ${p.glow} 0%, transparent 58%)` }}
          />
          <div className="shell relative py-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <Link
                href="/templates"
                className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-soft hover:text-vermilion"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> The collection
              </Link>
              <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-faint">
                <span>{occasion?.name ?? template.occasionLabel}</span>
                <span aria-hidden>/</span>
                <span>K{String(TEMPLATES.indexOf(template) + 1).padStart(2, '0')}</span>
              </div>
            </div>

            <div className="mt-10 grid gap-12 pb-12 md:pb-20 lg:grid-cols-[0.86fr_1.14fr] lg:items-center lg:gap-16">
              <div>
                <div className="flex items-center gap-3">
                  <span className="eyebrow">An original Katha design</span>
                  {template.nativeName ? (
                    <span className="font-devanagari text-sm text-ink-faint">{template.nativeName}</span>
                  ) : null}
                </div>
                <h1 className="mt-5 text-[clamp(3.4rem,8.8vw,8rem)] leading-[0.83] tracking-[-0.055em]">
                  {template.name}
                  <span className="text-vermilion">.</span>
                </h1>
                <p className="mt-6 max-w-md font-display text-[clamp(1.3rem,2.5vw,1.85rem)] leading-[1.22] tracking-[-0.03em] text-ink-soft">
                  {template.description}
                </p>
                <div className="mt-7 flex flex-wrap gap-2">
                  <span className="pill">{template.occasionLabel}</span>
                  <span className="pill">{template.displayStyle === 'serif' ? 'Editorial serif' : 'Modern sans'}</span>
                  <span className="pill">{template.motif} motif</span>
                  {template.badge ? <span className="pill border-vermilion/30 text-vermilion">{template.badge}</span> : null}
                </div>

                <div className="mt-9 flex flex-wrap gap-3">
                  <BrandLink href={`/signup?template=${template.slug}&type=${template.occasion}`} variant="vermilion" size="lg">
                    Start with {template.name} <ArrowUpRight className="h-4 w-4" />
                  </BrandLink>
                  {demo ? (
                    <Link
                      href={demo}
                      className="btn btn-outline btn-lg"
                    >
                      See it live
                    </Link>
                  ) : (
                    <a href="#details" className="btn btn-outline btn-lg">
                      Explore the design
                    </a>
                  )}
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint">
                  <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-sage" /> Free to start</span>
                  <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-sage" /> Editable forever</span>
                  <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-sage" /> No guest app</span>
                </div>
              </div>

              <div id="details" className="relative mx-auto w-full max-w-[520px]">
                <div
                  aria-hidden
                  className="absolute -inset-6 rounded-[40%] opacity-40 blur-3xl"
                  style={{ background: p.glow }}
                />
                <Reveal>
                  <div
                    className="relative rotate-[1.4deg] border p-2.5 shadow-lift"
                    style={{ background: p.surface, borderColor: `${p.ink}30` }}
                  >
                    <div className="relative aspect-[4/5] overflow-hidden" style={{ background: p.bg }}>
                      <TemplateArt template={template} className="absolute inset-0 h-full w-full" />
                      <div
                        aria-hidden
                        className="absolute inset-x-0 bottom-0 h-[58%]"
                        style={{ background: `linear-gradient(to top, ${p.bg} 12%, ${p.bg}DD 35%, transparent 100%)` }}
                      />
                      <div className="absolute inset-x-0 top-0 flex items-start justify-between p-5">
                        <span className="font-mono text-[8px] uppercase tracking-[0.2em]" style={{ color: p.muted }}>
                          Katha · No. {String(TEMPLATES.indexOf(template) + 1).padStart(2, '0')}
                        </span>
                        <span
                          className="border px-2 py-1 font-mono text-[7px] uppercase tracking-[0.16em]"
                          style={{ borderColor: `${p.ink}33`, color: p.accent }}
                        >
                          {template.nativeName}
                        </span>
                      </div>
                      <div className="absolute inset-x-0 bottom-0 p-7 text-center md:p-9">
                        <p className="font-mono text-[8px] uppercase tracking-[0.22em]" style={{ color: p.muted }}>
                          {template.preview.eyebrow}
                        </p>
                        <p
                          className={`mt-3 leading-[0.9] tracking-[-0.05em] ${
                            template.displayStyle === 'serif'
                              ? 'font-display text-[clamp(2.6rem,5vw,4.2rem)]'
                              : 'font-sans text-[clamp(2.2rem,4.4vw,3.6rem)] font-semibold'
                          }`}
                          style={{ color: p.ink }}
                        >
                          {template.preview.title}
                        </p>
                        <p className="mx-auto mt-4 max-w-[270px] text-[12px] leading-relaxed" style={{ color: p.muted }}>
                          {template.preview.subtitle}
                        </p>
                        <div className="mx-auto mt-5 h-px w-14" style={{ background: p.accent, opacity: 0.7 }} />
                        <p className="mt-4 font-mono text-[8px] uppercase tracking-[0.18em]" style={{ color: p.ink }}>
                          {template.preview.date} · {template.preview.venue}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between px-1.5 pb-1 pt-3">
                      <span className="font-mono text-[7px] uppercase tracking-[0.18em]" style={{ color: p.muted }}>
                        {template.name} · living invitation
                      </span>
                      <span className="font-mono text-[7px] uppercase tracking-[0.18em]" style={{ color: p.accent }}>
                        Volume 01
                      </span>
                    </div>
                  </div>
                </Reveal>

                <div
                  className="absolute -bottom-6 -left-4 hidden w-[220px] -rotate-2 border p-4 shadow-lg sm:block"
                  style={{ background: p.deep, borderColor: `${p.accent2}55`, color: p.bg }}
                >
                  <p className="font-mono text-[7px] uppercase tracking-[0.22em]" style={{ color: p.accent2 }}>
                    The mood
                  </p>
                  <p className="mt-1.5 font-display text-lg leading-tight">{template.mood}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section-y">
          <div className="shell grid gap-12 lg:grid-cols-[0.72fr_1.28fr] lg:gap-20">
            <div>
              <p className="eyebrow">The thinking</p>
              <h2 className="mt-5 text-[clamp(2.2rem,4.5vw,3.7rem)] leading-[0.94]">
                Why {template.name}
                <br />
                exists.
              </h2>
              <div className="mt-8 flex gap-2">
                {Object.entries(p).slice(0, 7).map(([name, value]) => (
                  <span
                    key={name}
                    title={`${name}: ${value}`}
                    className="h-9 w-9 rounded-full border-2 border-paper-light outline outline-1 outline-line"
                    style={{ background: value }}
                  />
                ))}
              </div>
              <div className="mt-5 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint">
                {p.accent} · {p.accent2} · {p.deep}
              </div>
            </div>

            <div>
              <p className="font-display text-[clamp(1.6rem,3.1vw,2.5rem)] leading-[1.25] tracking-[-0.03em]">
                {template.story}
              </p>
              <div className="mt-10 grid gap-px border border-line bg-line sm:grid-cols-2">
                <div className="bg-paper-light p-5">
                  <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-vermilion">Best for</p>
                  <p className="mt-3 text-[13px] leading-relaxed text-ink-soft">
                    {occasion?.description ?? template.description}
                  </p>
                </div>
                <div className="bg-paper-light p-5">
                  <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-vermilion">Design language</p>
                  <p className="mt-3 text-[13px] leading-relaxed text-ink-soft">{template.mood} A {template.displayStyle} composition with room for bilingual copy and an open-ended schedule.</p>
                </div>
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Link href={`/occasions/${template.occasion}`} className="link-underline inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em]">
                  More for {occasion?.name.toLowerCase() ?? template.occasionLabel.toLowerCase()} <ArrowUpRight className="h-3 w-3" />
                </Link>
                <span className="font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint">
                  Palette customisable in studio
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-paper-deep/35">
          <div className="shell section-y grid gap-12 lg:grid-cols-[1fr_1fr] lg:gap-20">
            <div>
              <p className="eyebrow">What comes with it</p>
              <h2 className="mt-5 text-[clamp(2.2rem,4.6vw,3.9rem)] leading-[0.93]">
                The whole
                <br />
                celebration,
                <br />
                <span className="italic-accent text-vermilion">included.</span>
              </h2>
              <p className="mt-6 max-w-sm text-[13px] leading-[1.8] text-ink-soft">
                This isn't a downloadable file. Choosing {template.name} creates a complete event
                workspace in the Katha host studio.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <BrandLink href={`/signup?template=${template.slug}`} variant="vermilion">
                  Create with {template.name}
                </BrandLink>
                <BrandLink href="/pricing" variant="outline">
                  See pricing
                </BrandLink>
              </div>
            </div>
            <div>
              <ul className="grid gap-x-8 gap-y-0 sm:grid-cols-2">
                {INCLUDED.map((item, index) => (
                  <li key={item} className={`flex items-start gap-3 border-b border-line py-4 ${index < 2 ? 'sm:border-t sm:border-line' : ''}`}>
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vermilion" />
                    <span className="text-[12px] leading-relaxed text-ink-soft">{item}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex items-center gap-3 border border-line bg-paper-light p-4">
                <Sparkles className="h-4 w-4 shrink-0 text-marigold" />
                <p className="text-[11px] leading-relaxed text-ink-soft">
                  Every line, date and colour is editable in the studio. The design is the first
                  draft, not the final word.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="section-y">
          <div className="shell">
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <p className="eyebrow">Keep looking</p>
                <h2 className="mt-4 text-[clamp(2rem,4vw,3.2rem)] leading-none">
                  Three more ways in.
                </h2>
              </div>
              <Link href="/templates" className="link-underline inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em]">
                View all eight <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="mt-9 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((item) => (
                <TemplateCard key={item.slug} template={item} index={TEMPLATES.indexOf(item)} />
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-line">
          <div className="shell grid gap-10 py-16 lg:grid-cols-[1.2fr_0.8fr] lg:items-center lg:py-20">
            <div>
              <div className="flex items-center gap-3 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-faint">
                <Layers className="h-3.5 w-3.5 text-vermilion" /> Made as one complete system
              </div>
              <h2 className="mt-4 max-w-2xl text-[clamp(2.3rem,5vw,4.3rem)] leading-[0.93]">
                One design. One link.
                <br />
                <span className="italic-accent text-vermilion">Everything else handled.</span>
              </h2>
              <p className="mt-5 max-w-lg text-[13px] leading-relaxed text-ink-soft">
                Create the invitation in twenty minutes, share a personal link with every guest, and
                watch replies, meals and wishes arrive in one quiet studio. Change anything, any
                time before the celebration begins.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <BrandLink href={`/signup?template=${template.slug}`} variant="solid" size="lg">
                Create your invitation <PenLine className="h-4 w-4" />
              </BrandLink>
              {demo ? (
                <BrandLink href={demo} variant="outline" size="lg">
                  Walk through the live one
                </BrandLink>
              ) : (
                <BrandLink href="/pricing" variant="outline" size="lg">
                  Choose a plan later
                </BrandLink>
              )}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
