import Link from 'next/link';
import { ArrowUpRight, Check, Heart, MessageSquareQuote, QrCode, Sparkles, Users } from 'lucide-react';
import { JaaliPattern } from '@/components/art/template-art';

function MiniQr() {
  const cells: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < 21; y += 1) {
    for (let x = 0; x < 21; x += 1) {
      const finder =
        (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
      if (finder) continue;
      if ((x * 7 + y * 13 + x * y) % 11 < 5) cells.push({ x, y });
    }
  }
  return (
    <svg viewBox="0 0 21 21" className="h-24 w-24" aria-hidden>
      <rect width="21" height="21" fill="transparent" />
      <g fill="currentColor">
        {cells.map((cell) => (
          <rect key={`${cell.x}-${cell.y}`} x={cell.x} y={cell.y} width="1" height="1" />
        ))}
        <path d="M0 0h7v7H0zm1 1v5h5V1zm1 1h3v3H2zM14 0h7v7h-7zm1 1v5h5V1zm1 1h3v3h-3zM0 14h7v7H0zm1 1v5h5v-5zm1 1h3v3H2z" fillRule="evenodd" />
        <rect x="9.5" y="9.5" width="2" height="2" />
      </g>
    </svg>
  );
}

export function FeatureBento() {
  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <article className="relative overflow-hidden border border-ink bg-ink p-6 text-paper-light md:p-8 lg:col-span-7">
        <div aria-hidden className="absolute -right-20 -top-20 h-72 w-72 opacity-[0.09]">
          <JaaliPattern color="#E7A23A" opacity={1} />
        </div>
        <div className="relative z-10 flex h-full flex-col">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-marigold">
              <Sparkles className="h-3.5 w-3.5" aria-hidden /> Guest Lens
            </span>
            <span className="font-mono text-[9px] text-paper/35">01</span>
          </div>
          <h3 className="mt-8 max-w-md font-display text-[clamp(1.9rem,3.6vw,3rem)] leading-[0.98] tracking-[-0.04em]">
            Every guest walks into a story that already knows their name.
          </h3>
          <p className="mt-4 max-w-md text-[12px] leading-relaxed text-paper/60">
            Each secure link is personal: their name, their plus-ones, their meal choice and
            their reply. No “+1?” messages at midnight.
          </p>

          <div className="mt-8 border border-paper/15 bg-paper/5 p-4 md:max-w-md">
            <div className="flex items-center justify-between border-b border-paper/10 pb-3">
              <span className="font-mono text-[7px] uppercase tracking-[0.18em] text-paper/40">Personal invitation</span>
              <span className="flex items-center gap-1 font-mono text-[7px] uppercase tracking-[0.12em] text-sage">
                <span className="status-dot bg-sage" /> Private link
              </span>
            </div>
            <p className="mt-4 font-devanagari text-sm text-marigold/80">प्रिय रोहन,</p>
            <p className="mt-1 font-display text-2xl leading-tight">We saved you a seat.</p>
            <div className="mt-4 grid gap-2 text-[10px] text-paper/60">
              <span className="flex items-center gap-2"><Check className="h-3 w-3 text-marigold" /> 2 guests included</span>
              <span className="flex items-center gap-2"><Check className="h-3 w-3 text-marigold" /> Jain meal noted</span>
              <span className="flex items-center gap-2"><Check className="h-3 w-3 text-marigold" /> RSVP &amp; pass in one place</span>
            </div>
          </div>

          <div className="mt-auto flex items-center justify-between pt-8">
            <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-paper/35">No other guest can see this</p>
            <Link href="/about#guest-lens" className="link-underline inline-flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.14em] text-paper/70">
              How it works <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </article>

      <article className="relative flex flex-col border border-line bg-paper-light p-6 md:p-8 lg:col-span-5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-vermilion">
            <Users className="h-3.5 w-3.5" aria-hidden /> RSVP, in real time
          </span>
          <span className="font-mono text-[9px] text-ink-faint/50">02</span>
        </div>
        <h3 className="mt-7 font-display text-[clamp(1.7rem,3vw,2.4rem)] leading-[1.02] tracking-[-0.04em]">
          The guest list updates itself.
        </h3>
        <p className="mt-3 max-w-sm text-[12px] leading-relaxed text-ink-soft">
          Replies, plus-ones, meals and notes — all in one place, with a paper trail you can
          actually read.
        </p>

        <div className="mt-auto pt-7">
          <div className="border border-line bg-paper">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint">Aarav &amp; Meher · guest list</span>
              <span className="font-mono text-[8px] text-ink-faint">142 / 168</span>
            </div>
            {[
              ['Rohan Mehta', 'Attending', '2', 'bg-sage'],
              ['Ananya Iyer', 'Attending', '1', 'bg-sage'],
              ['Vikram Rao', 'Maybe', '2', 'bg-marigold'],
              ['Rahul Deshpande', 'Declined', '1', 'bg-vermilion']
            ].map(([name, status, party, dot]) => (
              <div key={name} className="grid grid-cols-[1fr_auto_34px] items-center gap-3 border-b border-line/70 px-4 py-2.5 last:border-0">
                <span className="truncate text-[11px] text-ink">{name}</span>
                <span className="flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.08em] text-ink-faint">
                  <span className={`status-dot ${dot}`} /> {status}
                </span>
                <span className="text-right font-mono text-[9px] text-ink-faint">{party}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">
            Export to CSV whenever you like
          </p>
        </div>
      </article>

      <article className="relative overflow-hidden border border-line bg-marigold/15 p-6 md:p-8 lg:col-span-5">
        <Heart aria-hidden className="absolute -bottom-6 -right-4 h-40 w-40 text-vermilion/[0.06]" fill="currentColor" />
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-[#8A5B16]">
            <MessageSquareQuote className="h-3.5 w-3.5" aria-hidden /> The wish wall
          </span>
          <span className="font-mono text-[9px] text-ink-faint/50">03</span>
        </div>
        <h3 className="mt-7 font-display text-[clamp(1.7rem,3vw,2.4rem)] leading-[1.02] tracking-[-0.04em]">
          The part you’ll read again in twenty years.
        </h3>
        <blockquote className="mt-6 border-l border-vermilion/40 pl-4 font-display text-lg leading-[1.45] text-ink">
          “May your home always be full of loud cousins, too many shoes at the door, and the smell
          of something good in the kitchen.”
        </blockquote>
        <div className="mt-4 flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-vermilion/10 font-mono text-[8px] text-vermilion">AI</span>
          <div>
            <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink">Ananya Iyer</p>
            <p className="mt-0.5 text-[9px] text-ink-faint">Meher’s cousin · 6 wishes</p>
          </div>
        </div>
        <p className="mt-auto pt-8 font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">
          Approve before anything goes public
        </p>
      </article>

      <article className="relative overflow-hidden border border-line bg-paper-deep/50 p-6 md:p-8 lg:col-span-7">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-ink-soft">
            <QrCode className="h-3.5 w-3.5" aria-hidden /> The check-in desk
          </span>
          <span className="font-mono text-[9px] text-ink-faint/50">04</span>
        </div>
        <div className="mt-7 grid items-center gap-8 sm:grid-cols-[1fr_auto]">
          <div>
            <h3 className="font-display text-[clamp(1.8rem,3.2vw,2.6rem)] leading-[1] tracking-[-0.04em]">
              No clipboard. No queue. No “what’s your name again?”
            </h3>
            <p className="mt-3 max-w-sm text-[12px] leading-relaxed text-ink-soft">
              Every guest carries a QR pass. Your team searches a name or pastes a pass code, and
              the room fills up on one calm screen.
            </p>
            <div className="mt-5 grid max-w-sm grid-cols-3 gap-2">
              {[
                ['118', 'checked in'],
                ['50', 'still to come'],
                ['07:12', 'avg. wait']
              ].map(([value, label]) => (
                <div key={label} className="border border-line bg-paper-light px-3 py-3">
                  <p className="font-display text-xl leading-none">{value}</p>
                  <p className="mt-1 font-mono text-[7px] uppercase leading-tight tracking-[0.1em] text-ink-faint">{label}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="mx-auto border border-line bg-paper-light p-4 text-ink">
            <MiniQr />
            <p className="mt-3 text-center font-mono text-[7px] uppercase tracking-[0.14em] text-ink-faint">
              Rohan Mehta · Party of 2
            </p>
            <div className="mt-2 border-t border-line pt-2 text-center">
              <span className="inline-flex items-center gap-1 font-mono text-[7px] uppercase tracking-[0.12em] text-sage">
                <span className="status-dot bg-sage" /> Checked in
              </span>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
