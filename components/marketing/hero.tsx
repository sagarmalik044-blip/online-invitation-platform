import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight, Check, Sparkles } from 'lucide-react';
import { TemplateArt, PetalField } from '@/components/art/template-art';
import { getTemplate } from '@/lib/templates';
import { BrandLink } from '@/components/ui/button-link';

const gulmohar = getTemplate('gulmohar');

function PhoneMock() {
  return (
    <div className="relative mx-auto w-[268px] sm:w-[310px] lg:w-[336px]" aria-hidden>
      <div className="absolute -inset-10 -z-10 rounded-full bg-marigold/20 blur-3xl" />
      <div className="relative rotate-[-2.5deg] rounded-[42px] border-[9px] border-ink bg-ink shadow-lift">
        <div className="relative aspect-[9/18.6] overflow-hidden rounded-[33px]" style={{ background: gulmohar.palette.bg }}>
          <TemplateArt template={gulmohar} className="absolute inset-0 h-full w-full opacity-95" />
          <div
            className="absolute inset-x-0 bottom-0 top-[20%]"
            style={{
              background: `linear-gradient(to bottom, transparent 0%, ${gulmohar.palette.bg}55 30%, ${gulmohar.palette.bg} 78%)`
            }}
          />
          <div className="absolute left-1/2 top-2.5 h-5 w-24 -translate-x-1/2 rounded-full bg-ink/90" />
          <div className="absolute inset-0 flex flex-col p-5 pt-10">
            <div className="flex items-center justify-between">
              <span
                className="font-display text-[11px] tracking-[-0.02em]"
                style={{ color: gulmohar.palette.muted }}
              >
                katha<span style={{ color: gulmohar.palette.accent }}>.</span>
              </span>
              <span
                className="font-mono text-[6px] uppercase tracking-[0.2em]"
                style={{ color: gulmohar.palette.muted }}
              >
                Living invite
              </span>
            </div>

            <div className="mt-auto pb-1 text-center">
              <p
                className="font-mono text-[6px] uppercase tracking-[0.22em]"
                style={{ color: gulmohar.palette.accent }}
              >
                Together with their families
              </p>
              <p
                className="mt-3 font-display text-[34px] leading-[0.92] tracking-[-0.05em]"
                style={{ color: gulmohar.palette.ink }}
              >
                Aarav
                <span className="mx-1.5 italic" style={{ color: gulmohar.palette.accent }}>
                  &
                </span>
                <br />
                Meher
              </p>
              <p
                className="mx-auto mt-3 max-w-[190px] font-mono text-[6.5px] uppercase leading-relaxed tracking-[0.16em]"
                style={{ color: gulmohar.palette.muted }}
              >
                14 December 2026 · Jaipur
              </p>
              <div className="mx-auto mt-4 h-px w-10" style={{ background: gulmohar.palette.accent, opacity: 0.6 }} />
              <div className="mt-4 flex items-center justify-center gap-2">
                <span
                  className="inline-flex h-8 items-center px-5 font-mono text-[7px] uppercase tracking-[0.14em]"
                  style={{ background: gulmohar.palette.accent, color: '#FFF9F0' }}
                >
                  RSVP
                </span>
                <span
                  className="inline-flex h-8 items-center border px-3 font-mono text-[7px] uppercase tracking-[0.14em]"
                  style={{ borderColor: `${gulmohar.palette.ink}44`, color: gulmohar.palette.ink }}
                >
                  Details
                </span>
              </div>
            </div>

            <div
              className="mt-5 flex items-center justify-between border-t pt-3"
              style={{ borderColor: `${gulmohar.palette.ink}22` }}
            >
              <div className="flex -space-x-1.5">
                {['R', 'A', 'V'].map((letter, index) => (
                  <span
                    key={letter}
                    className="grid h-5 w-5 place-items-center rounded-full border font-mono text-[6px]"
                    style={{
                      borderColor: gulmohar.palette.bg,
                      background: index === 1 ? gulmohar.palette.accent2 : gulmohar.palette.ink,
                      color: gulmohar.palette.bg
                    }}
                  >
                    {letter}
                  </span>
                ))}
              </div>
              <span
                className="font-mono text-[6px] uppercase tracking-[0.1em]"
                style={{ color: gulmohar.palette.muted }}
              >
                168 joining
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="absolute -left-6 top-20 w-[188px] rotate-[-4deg] border border-line bg-paper-light p-3.5 shadow-paper sm:-left-16 lg:-left-24">
        <div className="flex items-center gap-2 border-b border-line pb-2">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-[#25D366]/15 text-[9px] text-[#128C7E]">✆</span>
          <span className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">WhatsApp · now</span>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-ink-soft">
          <span className="font-semibold text-ink">Meher</span> sent you a living invitation.
        </p>
        <p className="mt-1.5 truncate font-mono text-[7px] text-ink-faint">katha.events/i/aarav-meher</p>
        <span className="mt-2 inline-flex items-center gap-1 font-mono text-[7px] uppercase tracking-[0.14em] text-vermilion">
          Open invitation <ArrowUpRight className="h-2.5 w-2.5" />
        </span>
      </div>

      <div className="absolute -right-5 bottom-24 w-[170px] rotate-[3deg] border border-line bg-paper-light p-3.5 shadow-paper sm:-right-12 lg:-right-20">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">RSVP · just now</span>
          <span className="grid h-5 w-5 place-items-center rounded-full bg-sage/20 text-sage">
            <Check className="h-3 w-3" />
          </span>
        </div>
        <p className="mt-2 font-display text-[17px] leading-tight">Rohan &amp; guest</p>
        <p className="mt-1 text-[9px] leading-relaxed text-ink-faint">Attending · Vegetarian meal</p>
        <div className="mt-2 flex items-center gap-1">
          <span className="status-dot bg-sage" />
          <span className="font-mono text-[6px] uppercase tracking-[0.1em] text-ink-faint">Added to guest list</span>
        </div>
      </div>

      <div className="absolute -right-2 -top-5 rotate-[6deg] border border-vermilion bg-paper-light px-3 py-2 sm:-right-6">
        <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-vermilion">1 link · 0 PDFs</p>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-line">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -right-32 top-0 hidden h-[720px] w-[560px] rounded-b-[280px] border border-line/70 md:block" />
        <div className="absolute -right-20 top-16 hidden h-[760px] w-[520px] rounded-b-[260px] border border-line/40 md:block" />
        <div className="absolute right-0 top-0 h-full w-1/2 dot-grid opacity-30" />
        <span className="absolute -bottom-24 left-1/2 select-none font-devanagari text-[18rem] leading-none text-vermilion/[0.035] lg:text-[28rem]">
          कथा
        </span>
      </div>
      <PetalField color="#C7462D" opacity={0.3} />

      <div className="shell relative grid items-center gap-14 pb-14 pt-12 md:pb-20 md:pt-16 lg:grid-cols-[1.08fr_0.92fr] lg:gap-8 lg:pb-24 lg:pt-20">
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <span className="eyebrow">The living invitation platform</span>
            <span className="hidden h-px w-8 bg-line sm:block" />
            <span className="font-devanagari text-sm text-vermilion">हर उत्सव की कहानी</span>
          </div>

          <h1 className="mt-7 text-[clamp(3.4rem,7.8vw,7.6rem)] leading-[0.85] tracking-[-0.055em]">
            The invitation
            <br />
            is only the
            <br />
            <span className="italic-accent relative inline-block text-vermilion">
              beginning
              <svg
                aria-hidden
                viewBox="0 0 400 24"
                preserveAspectRatio="none"
                className="absolute -bottom-2 left-0 h-3 w-full text-vermilion/35"
              >
                <path d="M4 18C110 6 242 4 396 12" stroke="currentColor" strokeWidth="2" fill="none" />
              </svg>
            </span>
            .
          </h1>

          <p className="mt-8 max-w-xl text-[14px] leading-[1.75] text-ink-soft md:text-[15px]">
            One beautiful link for the whole celebration — the invite, the RSVP, the guest list, the
            meals, the wishes, the gifts and the check-in. For weddings, birthdays and every
            gloriously loud Indian gathering in between.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <BrandLink href="/signup" variant="vermilion" size="lg">
              Create your invitation
              <ArrowUpRight aria-hidden className="h-4 w-4" />
            </BrandLink>
            <Link
              href="/i/aarav-weds-meher-demo"
              className="group inline-flex min-h-[56px] items-center gap-2 border border-ink/25 px-5 font-mono text-[10px] uppercase tracking-[0.16em] transition-colors hover:border-ink"
            >
              <span className="grid h-6 w-6 place-items-center rounded-full border border-ink/30 transition-colors group-hover:bg-ink group-hover:text-paper">
                <ArrowDownRight className="h-3 w-3" />
              </span>
              See a live invitation
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-faint">
            <span className="flex items-center gap-1.5">
              <Check className="h-3 w-3 text-vermilion" /> No app for guests
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="h-3 w-3 text-vermilion" /> Free to start
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="h-3 w-3 text-vermilion" /> Hindi-ready content
            </span>
          </div>
        </div>

        <div className="relative z-10 lg:pl-10">
          <PhoneMock />
          <div className="mt-10 flex items-center justify-center gap-2 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint lg:mt-8">
            <Sparkles className="h-3 w-3 text-marigold" aria-hidden />
            A living page, not a downloaded video
          </div>
        </div>
      </div>

      <div className="shell relative">
        <div className="grid grid-cols-2 border-t border-line md:grid-cols-4">
          {[
            ['08', 'original designs'],
            ['01', 'link for everything'],
            ['00', 'guest downloads'],
            ['₹0', 'to start']
          ].map(([value, label], index) => (
            <div
              key={label}
              className={`flex items-baseline gap-3 py-5 md:py-6 ${index % 2 === 1 ? 'border-l border-line pl-5' : ''} ${
                index > 1 ? 'border-t border-line md:border-t-0 md:border-l md:pl-6' : ''
              }`}
            >
              <span className="font-display text-2xl tracking-[-0.04em] md:text-3xl">{value}</span>
              <span className="font-mono text-[8px] uppercase leading-relaxed tracking-[0.13em] text-ink-faint">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
