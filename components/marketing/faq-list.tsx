import Link from 'next/link';
import { ArrowUpRight, Plus } from 'lucide-react';
import { FAQ_ITEMS } from '@/lib/faq';

export function FaqList({ items = FAQ_ITEMS, showCategory = false }: { items?: typeof FAQ_ITEMS; showCategory?: boolean }) {
  return (
    <div className="border-t border-line">
      {items.map((item, index) => (
        <details key={item.question} className="group border-b border-line">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-5 md:py-6 [&::-webkit-details-marker]:hidden">
            <div className="flex items-start gap-4 md:gap-8">
              <span className="mt-1 shrink-0 font-mono text-[9px] tracking-[0.1em] text-ink-faint">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div>
                {showCategory ? (
                  <span className="mb-1.5 block font-mono text-[8px] uppercase tracking-[0.14em] text-vermilion">
                    {item.category}
                  </span>
                ) : null}
                <h3 className="font-display text-[clamp(1.15rem,2.2vw,1.55rem)] leading-snug tracking-[-0.025em]">
                  {item.question}
                </h3>
              </div>
            </div>
            <span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line transition-transform duration-300 group-open:rotate-45 group-open:border-vermilion group-open:text-vermilion">
              <Plus aria-hidden className="h-3.5 w-3.5" />
            </span>
          </summary>
          <div className="pb-6 pl-8 md:pl-16">
            <p className="max-w-3xl text-[13px] leading-[1.8] text-ink-soft">{item.answer}</p>
          </div>
        </details>
      ))}
    </div>
  );
}

export function FaqPreview() {
  return (
    <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
      <div>
        <p className="eyebrow">Questions, answered</p>
        <h2 className="mt-5 text-[clamp(2.4rem,4.6vw,4rem)] leading-[0.94]">
          The things
          <br />
          hosts ask us
          <br />
          <span className="italic-accent text-vermilion">first.</span>
        </h2>
        <p className="mt-5 max-w-sm text-[13px] leading-relaxed text-ink-soft">
          Still curious? The full FAQ covers guests, gifts, privacy and what happens after the
          last plate is cleared.
        </p>
        <Link
          href="/faq"
          className="link-underline mt-6 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em]"
        >
          Read all questions <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <FaqList items={FAQ_ITEMS.slice(0, 6)} />
    </div>
  );
}
