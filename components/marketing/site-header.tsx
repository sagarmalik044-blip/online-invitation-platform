'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { Wordmark } from '@/components/brand/wordmark';
import { BrandLink } from '@/components/ui/button-link';

const links = [
  { href: '/templates', label: 'Templates' },
  { href: '/occasions', label: 'Occasions' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/about', label: 'Why Katha' }
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-50 border-b border-line/80 bg-paper/88 backdrop-blur-md">
      <div className="shell flex h-[76px] items-center justify-between gap-6">
        <div className="flex items-center gap-8">
          <Wordmark />
          <span aria-hidden className="hidden h-6 w-px bg-line lg:block" />
          <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="link-underline font-mono text-[10px] uppercase tracking-[0.16em] text-ink-soft hover:text-ink"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="hidden items-center gap-3 lg:flex">
          <Link
            href="/login"
            className="link-underline px-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-soft"
          >
            Sign in
          </Link>
          <BrandLink href="/signup" variant="solid" size="sm">
            Create your invite
          </BrandLink>
        </div>

        <button
          type="button"
          className="grid h-10 w-10 place-items-center border border-line text-ink lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open ? (
        <div
          id="mobile-nav"
          className="fixed inset-x-0 bottom-0 top-[76px] z-40 flex flex-col overflow-y-auto bg-paper px-6 pb-10 pt-10 lg:hidden"
        >
          <nav aria-label="Mobile" className="flex flex-col">
            {links.map((link, index) => (
              <Link
                key={link.href}
                href={link.href}
                className="flex items-baseline justify-between border-b border-line py-5"
              >
                <span className="font-display text-3xl tracking-[-0.04em]">{link.label}</span>
                <span className="font-mono text-[9px] text-ink-faint">0{index + 1}</span>
              </Link>
            ))}
            <Link href="/login" className="flex items-baseline justify-between border-b border-line py-5">
              <span className="font-display text-3xl tracking-[-0.04em]">Sign in</span>
              <span className="font-mono text-[9px] text-ink-faint">05</span>
            </Link>
          </nav>
          <div className="mt-8 flex flex-col gap-3">
            <BrandLink href="/signup" variant="vermilion" size="lg">
              Create your invitation
            </BrandLink>
            <BrandLink href="/templates/gulmohar" variant="outline">
              See a live template
            </BrandLink>
          </div>
          <div className="mt-auto pt-12">
            <p className="font-devanagari text-2xl text-vermilion">हर उत्सव की एक कहानी होती है।</p>
            <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.18em] text-ink-faint">
              Every celebration has a story.
            </p>
          </div>
        </div>
      ) : null}
    </header>
  );
}
