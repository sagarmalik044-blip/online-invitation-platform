import Link from 'next/link';
import { ArrowUpRight, Check, ScanLine, Sparkles } from 'lucide-react';
import { getTemplate } from '@/lib/templates';
import { TemplateArt } from '@/components/art/template-art';

const template = getTemplate('noor');

export function AiAtelier() {
  return (
    <div className="grid items-center gap-12 lg:grid-cols-[1fr_0.95fr] lg:gap-20">
      <div>
        <p className="eyebrow">AI Atelier</p>
        <h2 className="mt-5 text-[clamp(2.5rem,5vw,4.6rem)] leading-[0.94] tracking-[-0.045em]">
          Paste the messiest
          <br />
          invitation. We’ll do
          <br />
          the <span className="italic-accent text-vermilion">typing.</span>
        </h2>
        <p className="mt-6 max-w-lg text-[14px] leading-[1.8] text-ink-soft">
          A photo from the printer. A WhatsApp forward. A paragraph your uncle wrote at 1 a.m.
          Katha’s AI Atelier reads it, finds the names, date, venue and rituals, and fills your
          invitation in seconds.
        </p>
        <ul className="mt-7 space-y-3">
          {[
            'Reads invitation text and image uploads',
            'Fills names, hosts, dates, venue and event type',
            'You review everything before it goes live',
            'Offline parser included — no AI key required for typical invites'
          ].map((item) => (
            <li key={item} className="flex gap-2.5 text-[12px] leading-relaxed text-ink-soft">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vermilion" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Link href="/signup" className="btn btn-vermilion">
            Try AI Atelier <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
          <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">
            Included in every plan · Free to try
          </span>
        </div>
      </div>

      <div className="relative">
        <div className="absolute -inset-6 -z-10 rounded-full bg-marigold/20 blur-3xl" />
        <div className="relative mx-auto max-w-[520px]">
          <div className="relative border border-line bg-paper-light p-2 shadow-paper">
            <div className="relative aspect-[4/3] overflow-hidden border border-line">
              <TemplateArt template={template} className="absolute inset-0 h-full w-full" />
              <div className="absolute inset-0 bg-ink/10" />
              <div className="scan-line absolute inset-x-0 z-10 h-px bg-vermilion shadow-[0_0_18px_rgba(199,70,45,0.7)]" />
              <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-ink/75 px-3 py-2 text-paper-light backdrop-blur-sm">
                <span className="flex items-center gap-1.5 font-mono text-[7px] uppercase tracking-[0.16em]">
                  <ScanLine className="h-3 w-3" /> Reading invitation
                </span>
                <span className="flex items-center gap-1 font-mono text-[7px] uppercase tracking-[0.12em] text-marigold">
                  <span className="status-dot animate-pulseSoft bg-marigold" /> 4.2s
                </span>
              </div>
              <div className="absolute inset-x-3 bottom-3 border border-paper/20 bg-ink/75 p-2.5 text-paper-light backdrop-blur-sm">
                <p className="font-mono text-[6px] uppercase tracking-[0.18em] text-paper/50">Scanned source</p>
                <p className="mt-1 truncate font-display text-lg">Noor Nikah Invitation · Card 02</p>
              </div>
            </div>
            <div className="flex items-center justify-between px-2 py-2 font-mono text-[7px] uppercase tracking-[0.14em] text-ink-faint">
              <span>invitation-scan.jpg</span>
              <span>2.4 MB</span>
            </div>
          </div>

          <div className="relative -mt-6 ml-auto w-[88%] border border-line bg-paper-light p-5 shadow-lift">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <span className="flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.14em] text-ink">
                <Sparkles className="h-3 w-3 text-vermilion" /> Extracted details
              </span>
              <span className="font-mono text-[7px] uppercase tracking-[0.12em] text-sage">Ready to review</span>
            </div>
            {[
              ['Event', 'Zoya & Faiz — Nikah'],
              ['Hosts', 'Zoya Ali & Faiz Sheikh'],
              ['Date', '21 November 2026 · 6:30 PM'],
              ['Venue', 'Haveli Noor, Hyderabad'],
              ['Meal', 'Dinner · Mughlai'],
              ['Style', 'Noor · indigo & brass']
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-4 border-b border-line/60 py-2 last:border-0">
                <span className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">{label}</span>
                <span className="flex items-center gap-1.5 text-right text-[10px] text-ink">
                  <Check className="h-3 w-3 text-sage" aria-hidden /> {value}
                </span>
              </div>
            ))}
            <div className="mt-4 flex items-center justify-between">
              <span className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">1 field left to check</span>
              <span className="inline-flex h-7 items-center bg-ink px-3 font-mono text-[7px] uppercase tracking-[0.12em] text-paper">
                Review &amp; publish
              </span>
            </div>
          </div>
        </div>
        <p className="mt-5 text-center font-mono text-[7px] uppercase leading-relaxed tracking-[0.12em] text-ink-faint">
          Demo mode uses the offline parser · Connect OpenAI for live vision OCR
        </p>
      </div>
    </div>
  );
}
