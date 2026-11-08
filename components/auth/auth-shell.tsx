import Link from 'next/link';
import { ArrowLeft, Check } from 'lucide-react';
import { Wordmark } from '@/components/brand/wordmark';
import { TemplateArt } from '@/components/art/template-art';
import { getTemplate } from '@/lib/templates';
import { OrnamentDivider } from '@/components/art/template-art';

const gulmohar = getTemplate('gulmohar');

export function AuthShell({
  eyebrow,
  title,
  description,
  children,
  footer
}: {
  eyebrow: string;
  title: React.ReactNode;
  description: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-paper lg:grid lg:grid-cols-[1.02fr_0.98fr]">
      <aside className="relative hidden min-h-screen overflow-hidden bg-ink text-paper-light lg:flex lg:flex-col">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.08]">
          <div className="absolute left-1/2 top-0 h-[720px] w-[680px] -translate-x-1/2 rounded-b-[380px] border border-paper" />
          <div className="absolute left-1/2 top-10 h-[760px] w-[600px] -translate-x-1/2 rounded-b-[340px] border border-paper" />
          <div className="absolute inset-0 jaali-grid opacity-30" />
        </div>

        <div className="relative z-10 flex h-full flex-col p-9 xl:p-12">
          <div className="flex items-center justify-between">
            <Wordmark tone="paper" />
            <Link href="/" className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.16em] text-paper/45 transition-colors hover:text-paper">
              <ArrowLeft className="h-3 w-3" /> Back to site
            </Link>
          </div>

          <div className="mt-auto max-w-md pb-10 pt-20">
            <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-marigold">The living invitation</p>
            <h2 className="mt-5 font-display text-[clamp(2.7rem,4.8vw,4.5rem)] leading-[0.9] tracking-[-0.055em]">
              Your celebration
              <br />
              deserves a
              <br />
              <span className="italic-accent text-marigold">first page.</span>
            </h2>
            <p className="mt-5 max-w-sm text-[12px] leading-[1.85] text-paper/50">
              One link for the invitation, RSVP, guest list, meals, wishes, gifting and check-in.
              Built for every Indian celebration.
            </p>
            <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[8px] uppercase tracking-[0.13em] text-paper/35">
              <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-marigold" /> Free to start</span>
              <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-marigold" /> No guest app</span>
              <span className="flex items-center gap-1.5"><Check className="h-3 w-3 text-marigold" /> No card</span>
            </div>
          </div>

          <div className="relative mt-auto">
            <div className="absolute -right-2 -top-24 w-[190px] rotate-[3deg] border border-paper/15 bg-paper-light p-2 shadow-2xl xl:w-[220px]">
              <div className="relative aspect-[4/5] overflow-hidden" style={{ background: gulmohar.palette.bg }}>
                <TemplateArt template={gulmohar} className="absolute inset-0 h-full w-full" />
                <div className="absolute inset-x-0 bottom-0 p-3 text-center" style={{ background: `linear-gradient(transparent, ${gulmohar.palette.bg} 60%)` }}>
                  <p className="font-mono text-[5px] uppercase tracking-[0.18em]" style={{ color: gulmohar.palette.accent }}>Together with their families</p>
                  <p className="mt-1 font-display text-[19px] leading-none" style={{ color: gulmohar.palette.ink }}>Aarav &amp; Meher</p>
                  <p className="mt-1.5 font-mono text-[5px] uppercase tracking-[0.14em]" style={{ color: gulmohar.palette.muted }}>14.12.2026 · Jaipur</p>
                </div>
              </div>
            </div>
            <div className="w-28">
              <OrnamentDivider color="#E7A23A" />
            </div>
            <p className="mt-5 font-mono text-[8px] uppercase tracking-[0.16em] text-paper/30">
              हर उत्सव की एक कहानी होती है।
            </p>
          </div>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between border-b border-line px-5 py-5 lg:hidden">
          <Wordmark />
          <Link href="/" className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint">Back</Link>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8 md:py-16">
          <div className="w-full max-w-[440px]">
            <p className="eyebrow">{eyebrow}</p>
            <h1 className="mt-4 text-[clamp(2.2rem,5vw,3.4rem)] leading-[0.94]">{title}</h1>
            <p className="mt-4 text-[13px] leading-relaxed text-ink-soft">{description}</p>
            <div className="mt-8">{children}</div>
            <div className="mt-7 border-t border-line pt-5 text-center text-[12px] text-ink-soft">{footer}</div>
          </div>
        </div>
        <div className="border-t border-line px-5 py-4 text-center font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint">
          © {new Date().getFullYear()} Katha · Private by design · Made in India
        </div>
      </main>
    </div>
  );
}
