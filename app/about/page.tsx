import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, Check, Heart, ScanLine, Sparkles } from 'lucide-react';
import { SiteHeader } from '@/components/marketing/site-header';
import { SiteFooter } from '@/components/marketing/site-footer';
import { FeatureBento } from '@/components/marketing/feature-bento';
import { FinalCta } from '@/components/marketing/final-cta';
import { BrandLink } from '@/components/ui/button-link';
import { Reveal } from '@/components/ui/reveal';
import { OrnamentDivider } from '@/components/art/template-art';
import { absoluteUrl } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Why Katha',
  description:
    'Katha is a living invitation platform built in India for every celebration — not a wedding template with a birthday page attached. Read the thinking behind the product, the studio and the guest experience.',
  alternates: { canonical: '/about' },
  openGraph: {
    title: 'Why Katha exists',
    description: 'The invitation is only the beginning. Our thinking on celebrations, software and Indian hospitality.',
    url: absoluteUrl('/about')
  }
};

const TIMELINE = [
  {
    year: '2024',
    title: 'A folder full of “final” PDFs.',
    body: "It started with a cousin's wedding, four WhatsApp groups, a spreadsheet with three spellings of the same aunt, and an invitation video nobody's phone could open."
  },
  {
    year: '2025',
    title: 'One link instead of nine attachments.',
    body: "We built the first living invite for a friend's mehndi. Then a nikah. Then a seventieth birthday where the guest list was managed by a retired uncle with admirable rigor."
  },
  {
    year: '2026',
    title: 'A studio for every host.',
    body: 'Katha became a full host workspace: personal guest links, meal counts, wishes, gifting, check-in — for every kind of Indian celebration, not just weddings.'
  },
  {
    year: 'Now',
    title: 'Eight designs. One calm place.',
    body: 'A small, deliberate collection and a studio built to disappear into the background of your celebration. There is much more we want to make.'
  }
];

const PRINCIPLES = [
  {
    number: '01',
    title: 'The guest is not a data point.',
    body: 'A guest should open one link and immediately feel expected. Their name is already there. Their plus-ones are known. Their meal preference from last time is not a mystery.'
  },
  {
    number: '02',
    title: 'The host deserves quiet.',
    body: "Software should absorb the small anxieties — who replied, who hasn't, whose meal is Jain — so the host can be present for the actual occasion."
  },
  {
    number: '03',
    title: 'India is not one aesthetic.',
    body: 'Marigold and maroon is one story. So is indigo geometry, terracotta thresholds, powder teal, and a strict corporate grid. We design for all of them.'
  },
  {
    number: '04',
    title: 'No lock-in, no hostage data.',
    body: 'Your words, your guest list, your celebration. Export it, edit it, delete it. A platform should earn the next event, not trap you in the last one.'
  }
];

export default function AboutPage() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="relative overflow-hidden border-b border-line">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute right-0 top-0 h-full w-[48%] dot-grid opacity-25" />
            <div className="absolute -right-40 top-20 h-[560px] w-[520px] rounded-b-[260px] border border-line/60" />
            <span className="absolute -bottom-20 left-[36%] select-none font-devanagari text-[17rem] leading-none text-vermilion/[0.045] lg:text-[24rem]">
              कहानी
            </span>
          </div>
          <div className="shell relative py-14 md:py-20 lg:py-24">
            <div className="grid gap-12 lg:grid-cols-[1.16fr_0.84fr] lg:items-end">
              <div>
                <p className="eyebrow">A note from the studio</p>
                <h1 className="mt-6 max-w-4xl text-[clamp(3.2rem,8.2vw,8rem)] leading-[0.83] tracking-[-0.055em]">
                  We didn't set out
                  <br />
                  to digitise
                  <br />
                  a <span className="italic-accent text-vermilion">PDF.</span>
                </h1>
              </div>
              <div className="lg:pb-4">
                <p className="max-w-md font-display text-[clamp(1.3rem,2.4vw,1.7rem)] leading-[1.35] tracking-[-0.025em] text-ink-soft">
                  We set out to give the invitation back its proper job: to make someone feel
                  expected.
                </p>
                <p className="mt-5 max-w-md text-[13px] leading-[1.85] text-ink-soft">
                  Katha is a living invitation platform for Indian celebrations, built by a small
                  team who have spent too long in the “FINAL_final_v3” folder. Weddings, nikah,
                  birthdays, anniversaries, baby showers, housewarmings, corporate dinners — same
                  care, different colours.
                </p>
                <div className="mt-7 flex items-center gap-3">
                  <OrnamentDivider color="#A47C45" className="w-24" />
                  <span className="font-mono text-[8px] uppercase tracking-[0.15em] text-ink-faint">Made in India</span>
                </div>
              </div>
            </div>

            <div className="mt-14 grid grid-cols-2 gap-y-2 border-t border-line pt-6 md:grid-cols-4">
              {[
                ['08', 'original designs'],
                ['01', 'living link per event'],
                ['3000', 'guests on Atelier'],
                ['00', 'guest downloads']
              ].map(([number, label]) => (
                <div key={label} className="flex items-baseline gap-3">
                  <span className="font-display text-3xl tracking-[-0.05em] md:text-4xl">{number}</span>
                  <span className="font-mono text-[8px] uppercase leading-relaxed tracking-[0.13em] text-ink-faint">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section-y">
          <div className="shell grid gap-12 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
            <Reveal>
              <p className="eyebrow">The manifesto</p>
              <h2 className="mt-5 text-[clamp(2.4rem,5vw,4.2rem)] leading-[0.92]">
                A celebration
                <br />
                is a form of
                <br />
                <span className="italic-accent text-vermilion">hospitality.</span>
              </h2>
              <p className="mt-6 max-w-sm text-[13px] leading-[1.85] text-ink-soft">
                The invitation is the first act of it. It says: we have thought about you. There is
                a seat. We remembered what you eat. Come as you are.
              </p>
              <p className="mt-4 max-w-sm text-[13px] leading-[1.85] text-ink-soft">
                A forwarded video cannot say all that. A well-made link can.
              </p>
            </Reveal>

            <div className="border-t border-line">
              {[
                {
                  title: 'The old way treats guests as distribution.',
                  body: 'A 9 MB file, sent 14 times, with no idea who opened it, who is coming, or what they eat. The host becomes a help desk for their own celebration.'
                },
                {
                  title: 'A living invitation can be generous.',
                  body: 'It knows the guest, answers their questions before they ask, collects the reply, remembers the meal, shows the map, and gives them something worth screenshotting.'
                },
                {
                  title: 'The back office should disappear.',
                  body: 'The best host software is the kind you check for a minute and then forget. It should make the list clearer, not create a new job.'
                }
              ].map((item, index) => (
                <div key={item.title} className="grid gap-4 border-b border-line py-6 sm:grid-cols-[60px_1fr] sm:gap-7">
                  <span className="font-mono text-[9px] tracking-[0.12em] text-ink-faint">0{index + 1}</span>
                  <div>
                    <h3 className="font-display text-[clamp(1.3rem,2.4vw,1.8rem)] leading-tight">{item.title}</h3>
                    <p className="mt-2 max-w-xl text-[12px] leading-[1.8] text-ink-soft">{item.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-paper-deep/35">
          <div className="shell section-y">
            <div className="grid gap-12 lg:grid-cols-[0.65fr_1.35fr] lg:gap-20">
              <div>
                <p className="eyebrow">How we got here</p>
                <h2 className="mt-5 text-[clamp(2.2rem,4.5vw,3.5rem)] leading-[0.93]">
                  A short
                  <br />
                  history of
                  <br />
                  <span className="italic-accent text-vermilion">Katha.</span>
                </h2>
              </div>
              <div>
                {TIMELINE.map((item) => (
                  <div key={item.year} className="grid gap-4 border-t border-line py-6 sm:grid-cols-[100px_1fr] sm:gap-8">
                    <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-vermilion">{item.year}</span>
                    <div>
                      <h3 className="font-display text-[clamp(1.35rem,2.4vw,1.8rem)] leading-tight">{item.title}</h3>
                      <p className="mt-2 max-w-xl text-[12px] leading-[1.8] text-ink-soft">{item.body}</p>
                    </div>
                  </div>
                ))}
                <div className="border-t border-line pt-6">
                  <p className="font-devanagari text-2xl text-vermilion">अभी तो शुरुआत है।</p>
                  <p className="mt-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint">This is still the beginning.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="studio" className="section-y">
          <div className="shell">
            <div className="grid gap-10 lg:grid-cols-[0.82fr_1.18fr] lg:items-end">
              <div>
                <p className="eyebrow">The host studio</p>
                <h2 className="mt-5 text-[clamp(2.5rem,5.3vw,4.8rem)] leading-[0.9]">
                  The page is the
                  <br />
                  <span className="italic-accent text-vermilion">beginning.</span>
                </h2>
              </div>
              <p className="max-w-md text-[13px] leading-[1.85] text-ink-soft lg:ml-auto">
                Behind every invitation is a quiet workspace: the guest list, the replies, the
                meals, the wishes, the gifts and the door. One place to look, instead of eight.
              </p>
            </div>
            <div className="mt-12">
              <FeatureBento />
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint">
              <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-sage" /> Private guest data</span>
              <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-sage" /> Paste import &amp; CSV export</span>
              <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-sage" /> Works on every phone</span>
            </div>
          </div>
        </section>

        <section id="guest-lens" className="border-y border-line bg-paper-deep/35">
          <div className="shell section-y grid gap-12 lg:grid-cols-[1fr_1fr] lg:gap-20">
            <div>
              <p className="eyebrow">Guest Lens</p>
              <h2 className="mt-5 text-[clamp(2.2rem,4.8vw,3.9rem)] leading-[0.93]">
                Every guest
                <br />
                walks into a
                <br />
                <span className="italic-accent text-vermilion">different room.</span>
              </h2>
              <p className="mt-6 max-w-md text-[13px] leading-[1.85] text-ink-soft">
                Each guest gets their own private link. The invitation greets them by name,
                includes the right number of seats and remembers their meal and reply. A cousin in
                London and a neighbour in Jaipur open the same wedding and still feel personally
                expected.
              </p>
              <div className="mt-8 space-y-3">
                {[
                  'No login, password or app for guests.',
                  'Private links use random, hashed tokens.',
                  'The public guest list is never exposed.',
                  'Reply or change a meal right up to the deadline.'
                ].map((item) => (
                  <p key={item} className="flex items-start gap-2.5 text-[11px] leading-relaxed text-ink-soft">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vermilion" />
                    {item}
                  </p>
                ))}
              </div>
              <Link href="/i/aarav-weds-meher-demo?g=demo-guest-rohan-2026" className="link-underline mt-7 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.15em]">
                See a personalised demo invite <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="relative">
              <div className="border border-line bg-paper-light p-5 md:p-7">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <span className="font-mono text-[8px] uppercase tracking-[0.15em] text-ink-faint">A private guest link</span>
                  <span className="pill">Demo</span>
                </div>
                <div className="mt-5 rounded-sm border border-line bg-vermilion/[0.04] p-5">
                  <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-vermilion">A seat saved for</p>
                  <p className="mt-2 font-display text-4xl tracking-[-0.045em]">Rohan</p>
                  <p className="mt-1 text-[12px] text-ink-soft">+1 guest · Vegetarian · The Bombay gang</p>
                </div>
                <div className="mt-4 space-y-2.5">
                  {[
                    ['Party', '2 guests · 1 plus-one'],
                    ['Reply', 'Attending · 2 guests'],
                    ['Meal', 'Vegetarian'],
                    ['Pass', 'QR ready at the door']
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-start justify-between gap-5 border-t border-line pt-2.5">
                      <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">{label}</span>
                      <span className="text-right text-[11px] text-ink-soft">{value}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="absolute -bottom-5 -right-3 border border-line bg-ink px-4 py-3 text-paper-light shadow-paper md:-right-6">
                <p className="font-mono text-[7px] uppercase tracking-[0.18em] text-marigold">Guest Lens</p>
                <p className="mt-1 font-display text-lg leading-none">Expected, by name.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="ai" className="section-y">
          <div className="shell grid gap-12 lg:grid-cols-[0.78fr_1.22fr] lg:gap-20">
            <div>
              <p className="eyebrow">AI Atelier</p>
              <h2 className="mt-5 text-[clamp(2.2rem,4.8vw,3.8rem)] leading-[0.93]">
                The printer's
                <br />
                draft, finally
                <br />
                <span className="italic-accent text-vermilion">useful.</span>
              </h2>
              <p className="mt-6 max-w-sm text-[13px] leading-[1.85] text-ink-soft">
                Paste the text or upload a photo of the invitation card. Katha pulls out the names,
                date, venue and event type, then turns it into the first draft of the living
                invitation. You fix the details and make it sound human.
              </p>
              <div className="mt-6 flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint">
                <Sparkles className="h-3.5 w-3.5 text-marigold" />
                Text parsing works offline · Image OCR needs a connected key
              </div>
            </div>
            <div className="relative overflow-hidden border border-line bg-ink p-6 text-paper-light md:p-8">
              <div aria-hidden className="pointer-events-none absolute inset-0 jaali-grid opacity-[0.06]" />
              <div className="relative">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.18em] text-paper/50">
                    <ScanLine className="h-3.5 w-3.5 text-marigold" /> AI Atelier / Scan
                  </div>
                  <span className="border border-paper/20 px-2 py-1 font-mono text-[7px] uppercase tracking-[0.14em] text-paper/50">Demo</span>
                </div>
                <div className="mt-6 border border-paper/15 bg-paper-light/[0.04] p-4">
                  <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-marigold">Extracted from the card</p>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {[
                      ['Event', 'Aarav & Meher'],
                      ['Type', 'Wedding'],
                      ['Date', '14 December 2026'],
                      ['Time', '7:00 PM'],
                      ['Venue', 'Rambagh Palace'],
                      ['City', 'Jaipur']
                    ].map(([label, value]) => (
                      <div key={label} className="border-b border-paper/10 pb-2">
                        <p className="font-mono text-[7px] uppercase tracking-[0.13em] text-paper/40">{label}</p>
                        <p className="mt-1 font-display text-lg leading-tight">{value}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <p className="max-w-xs text-[10px] leading-relaxed text-paper/45">
                    A scan is a starting point, never a final word. Every field stays editable before
                    you publish.
                  </p>
                  <span className="inline-flex items-center gap-1.5 border border-marigold/40 px-3 py-2 font-mono text-[7px] uppercase tracking-[0.14em] text-marigold">
                    <Heart className="h-3 w-3" /> Keep the handwriting
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-paper-deep/35">
          <div className="shell section-y">
            <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
              <div>
                <p className="eyebrow">What we believe</p>
                <h2 className="mt-5 text-[clamp(2.2rem,4.5vw,3.6rem)] leading-[0.94]">
                  Four things
                  <br />
                  we keep
                  <br />
                  <span className="italic-accent text-vermilion">relearning.</span>
                </h2>
              </div>
              <div className="grid gap-px border border-line bg-line sm:grid-cols-2">
                {PRINCIPLES.map((principle) => (
                  <div key={principle.number} className="bg-paper-light p-6">
                    <span className="font-mono text-[9px] tracking-[0.12em] text-ink-faint">{principle.number}</span>
                    <h3 className="mt-8 font-display text-[1.45rem] leading-tight">{principle.title}</h3>
                    <p className="mt-2.5 text-[11px] leading-[1.8] text-ink-soft">{principle.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="section-y">
          <div className="shell grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div>
              <p className="eyebrow">The people behind it</p>
              <h2 className="mt-5 text-[clamp(2.2rem,4.8vw,4rem)] leading-[0.92]">
                Small team.
                <br />
                Long <span className="italic-accent text-vermilion">tables.</span>
              </h2>
              <p className="mt-5 max-w-lg text-[13px] leading-[1.85] text-ink-soft">
                Katha is made by designers, engineers and one very opinionated event planner. We
                work from Jaipur and Mumbai, test everything on real family celebrations, and answer
                support emails ourselves. If you are planning something with heart, we would love
                to hear about it.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <BrandLink href="/signup" variant="vermilion">Start your invitation</BrandLink>
                <a href="mailto:hello@katha.events" className="btn btn-outline">
                  Say hello <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
            <div className="border border-line bg-paper-light p-7">
              <p className="font-devanagari text-4xl leading-none text-vermilion">कथा</p>
              <p className="mt-5 font-display text-2xl leading-tight tracking-[-0.03em]">
                “Every celebration has a story. The invitation is the first page.”
              </p>
              <div className="mt-6 border-t border-line pt-4 font-mono text-[8px] uppercase leading-relaxed tracking-[0.14em] text-ink-faint">
                Katha Studio · Jaipur &amp; Mumbai<br />
                hello@katha.events
              </div>
            </div>
          </div>
        </section>

        <FinalCta />
      </main>
      <SiteFooter />
    </>
  );
}
