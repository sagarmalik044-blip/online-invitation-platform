'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CreditCard,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  Sparkles,
  X
} from 'lucide-react';
import { Wordmark } from '@/components/brand/wordmark';
import { cn, initials } from '@/lib/utils';

export type DashboardEventLink = {
  id: string;
  title: string;
  status: string;
  accent: string;
  type: string;
};

const PRIMARY = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/dashboard/events', label: 'Events', icon: CalendarDays },
  { href: '/dashboard/billing', label: 'Billing', icon: CreditCard },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings }
];

export function DashboardShell({
  user,
  events,
  children
}: {
  user: { name: string; email: string };
  events: DashboardEventLink[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const userRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    setUserOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  useEffect(() => {
    function onPointer(event: MouseEvent) {
      if (!userRef.current?.contains(event.target as Node)) setUserOpen(false);
    }
    document.addEventListener('mousedown', onPointer);
    return () => document.removeEventListener('mousedown', onPointer);
  }, []);

  const isActive = (href: string) =>
    href === '/dashboard' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  const eventActiveId = pathname.match(/\/dashboard\/events\/([^/]+)/)?.[1];
  const studioActiveId = pathname.match(/\/studio\/([^/]+)/)?.[1];
  const activeEventId = eventActiveId ?? studioActiveId;

  const navigation = (
    <div className="flex h-full flex-col">
      <div className="flex h-[76px] items-center justify-between border-b border-line px-5">
        <Wordmark />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="grid h-9 w-9 place-items-center border border-line text-ink-soft lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="border-b border-line px-3 py-4">
        <div className="flex items-center justify-between px-2">
          <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-faint">Host studio</p>
          <span className="font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">Live</span>
        </div>
        <nav className="mt-2.5 space-y-0.5" aria-label="Dashboard">
          {PRIMARY.map((item) => (
            <Link key={item.href} href={item.href} className="dash-link" data-active={isActive(item.href)}>
              <item.icon className="h-4 w-4 shrink-0" strokeWidth={1.6} />
              <span>{item.label}</span>
              {isActive(item.href) ? <ChevronRight className="ml-auto h-3.5 w-3.5 opacity-60" /> : null}
            </Link>
          ))}
        </nav>
        <Link
          href="/dashboard/events/new"
          className="btn btn-vermilion mt-3 w-full"
        >
          <Plus className="h-3.5 w-3.5" /> New event
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5">
        <div className="flex items-center justify-between px-2">
          <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-faint">Your events</p>
          <span className="font-mono text-[8px] text-ink-faint">{events.length}</span>
        </div>
        <div className="mt-3 space-y-1">
          {events.map((event) => {
            const active = activeEventId === event.id;
            return (
              <Link
                key={event.id}
                href={`/dashboard/events/${event.id}`}
                className={cn(
                  'group flex items-start gap-2.5 rounded-[3px] px-2.5 py-2.5 transition-colors',
                  active ? 'bg-paper-light shadow-sm' : 'hover:bg-ink/[0.035]'
                )}
              >
                <span
                  aria-hidden
                  className="mt-1 h-6 w-1 shrink-0 rounded-full"
                  style={{ background: event.accent }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-[13px] leading-tight tracking-[-0.02em]">{event.title}</span>
                  <span className="mt-1 flex items-center gap-1.5 font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">
                    <span className={cn('status-dot', event.status === 'PUBLISHED' ? 'bg-sage' : 'bg-ink-faint/50')} />
                    {event.status === 'PUBLISHED' ? 'Live' : event.status === 'ARCHIVED' ? 'Archived' : 'Draft'}
                    <span aria-hidden>·</span>
                    {event.type.replaceAll('_', ' ').toLowerCase()}
                  </span>
                </span>
              </Link>
            );
          })}
          {!events.length ? (
            <div className="px-2.5 py-4">
              <p className="text-[11px] leading-relaxed text-ink-faint">
                Your first celebration will appear here.
              </p>
            </div>
          ) : null}
        </div>

        <div className="mt-7 border-t border-line pt-4">
          <Link href="/templates" className="dash-link">
            <Sparkles className="h-4 w-4" /> Browse designs
          </Link>
          <Link href="/faq" className="dash-link">
            <HelpCircle className="h-4 w-4" /> Help &amp; FAQ
          </Link>
        </div>
      </div>

      <div className="border-t border-line p-3">
        <div ref={userRef} className="relative">
          <button
            type="button"
            onClick={() => setUserOpen((value) => !value)}
            className="flex w-full items-center gap-2.5 rounded-[3px] px-2 py-2 text-left transition-colors hover:bg-ink/[0.04]"
            aria-expanded={userOpen}
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink font-mono text-[10px] text-paper-light">
              {initials(user.name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-medium">{user.name}</span>
              <span className="block truncate font-mono text-[7px] uppercase tracking-[0.08em] text-ink-faint">{user.email}</span>
            </span>
            <ChevronDown className={cn('h-3.5 w-3.5 text-ink-faint transition-transform', userOpen && 'rotate-180')} />
          </button>
          {userOpen ? (
            <div className="absolute bottom-[calc(100%+6px)] left-0 right-0 z-50 border border-line bg-paper-light p-1.5 shadow-paper">
              <Link href="/dashboard/settings" className="dash-link text-[12px]">
                <Settings className="h-3.5 w-3.5" /> Account settings
              </Link>
              <Link href="/templates" className="dash-link text-[12px]">
                <Sparkles className="h-3.5 w-3.5" /> Design gallery
              </Link>
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: '/' })}
                className="dash-link w-full text-[12px]"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f3eddf] lg:flex">
      <aside className="sticky top-0 hidden h-screen w-[266px] shrink-0 border-r border-line bg-paper print:hidden lg:block">
        {navigation}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-[70] print:hidden lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button
            type="button"
            className="absolute inset-0 bg-ink/40 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation overlay"
          />
          <aside className="absolute inset-y-0 left-0 w-[286px] max-w-[86vw] border-r border-line bg-paper shadow-2xl">
            {navigation}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-[60px] items-center justify-between gap-4 border-b border-line bg-paper/90 px-4 backdrop-blur-md print:hidden md:h-[64px] md:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="grid h-9 w-9 place-items-center border border-line text-ink-soft lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden items-center gap-2 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint sm:flex">
              <span>Katha</span>
              <span aria-hidden>/</span>
              <span className="text-ink-soft">
                {pathname.startsWith('/studio') ? 'Studio' : pathname.includes('/events/') ? 'Event workspace' : 'Host studio'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard/events/new"
              className="hidden h-9 items-center gap-1.5 border border-line bg-paper-light px-3 font-mono text-[8px] uppercase tracking-[0.12em] text-ink-soft transition-colors hover:border-ink/40 sm:flex"
            >
              <Plus className="h-3 w-3" /> New event
            </Link>
            <Link href="/" className="btn btn-outline btn-sm h-9 min-h-0">
              View site
            </Link>
            <span className="hidden h-6 w-px bg-line sm:block" />
            <span className="grid h-9 w-9 place-items-center rounded-full bg-ink font-mono text-[10px] text-paper-light">
              {initials(user.name)}
            </span>
          </div>
        </header>

        <main id="main" className="min-w-0 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
