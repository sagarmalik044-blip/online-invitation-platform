import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Wordmark } from '@/components/brand/wordmark';
import { SITE } from '@/lib/utils';

const columns = [
  {
    title: 'Explore',
    links: [
      { label: 'All templates', href: '/templates' },
      { label: 'Occasions', href: '/occasions' },
      { label: 'Pricing', href: '/pricing' },
      { label: 'The demo invite', href: '/i/aarav-weds-meher-demo' }
    ]
  },
  {
    title: 'The host studio',
    links: [
      { label: 'How it works', href: '/about#how' },
      { label: 'Guest Lens', href: '/about#guest-lens' },
      { label: 'Check-in desk', href: '/about#studio' },
      { label: 'AI Atelier', href: '/about#ai' }
    ]
  },
  {
    title: 'Company',
    links: [
      { label: 'About Katha', href: '/about' },
      { label: 'FAQ', href: '/faq' },
      { label: 'Contact', href: `mailto:${SITE.email}` },
      { label: 'Sign in', href: '/login' }
    ]
  },
  {
    title: 'Fine print',
    links: [
      { label: 'Privacy', href: '/legal/privacy' },
      { label: 'Terms', href: '/legal/terms' },
      { label: 'Refunds', href: '/legal/refunds' },
      { label: 'Cookies', href: '/legal/cookies' }
    ]
  }
];

export function SiteFooter() {
  return (
    <footer className="relative overflow-hidden border-t border-line bg-paper-deep/45">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-28 select-none font-devanagari text-[26rem] leading-none text-vermilion/[0.035]">
        क
      </div>
      <div className="shell relative z-10">
        <div className="grid gap-12 py-16 lg:grid-cols-[1.4fr_2.2fr] lg:gap-20 lg:py-20">
          <div>
            <Wordmark showTagline />
            <p className="mt-8 max-w-xs font-display text-[clamp(1.7rem,3vw,2.35rem)] leading-[1.05] tracking-[-0.04em]">
              The invitation is <span className="italic-accent text-vermilion">only the beginning.</span>
            </p>
            <p className="mt-5 max-w-xs text-[13px] leading-relaxed text-ink-soft">
              One living link for the guest list, the RSVPs, the meals, the memories — and every story
              your celebration collects along the way.
            </p>
            <a
              href={`mailto:${SITE.email}`}
              className="mt-7 inline-flex items-center gap-2 border-b border-ink/30 pb-1 font-mono text-[10px] uppercase tracking-[0.16em] text-ink hover:border-vermilion hover:text-vermilion"
            >
              {SITE.email}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
            <p className="mt-6 font-devanagari text-xl text-vermilion/80">हर उत्सव की एक कहानी।</p>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4">
            {columns.map((column) => (
              <div key={column.title}>
                <p className="label mb-5 text-ink-faint">{column.title}</p>
                <ul className="space-y-3">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-[12px] leading-relaxed text-ink-soft transition-colors hover:text-vermilion"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-line py-6 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-faint sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Katha. Made with care in India.</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span>English</span>
            <span className="font-devanagari text-[12px] normal-case tracking-normal text-ink-soft">हिन्दी — जल्द</span>
            <span aria-hidden>·</span>
            <span>{SITE.city}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
