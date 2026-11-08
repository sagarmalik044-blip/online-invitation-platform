'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const TABS = [
  { key: 'overview', label: 'Overview', href: '' },
  { key: 'guests', label: 'Guests', href: '/guests' },
  { key: 'invitation', label: 'Invitation', href: '/invitation' },
  { key: 'wishes', label: 'Wishes', href: '/wishes' },
  { key: 'checkin', label: 'Check-in', href: '/checkin' },
  { key: 'billing', label: 'Plan', href: '/billing' },
  { key: 'settings', label: 'Settings', href: '/settings' }
];

export function EventTabs({
  eventId,
  counts
}: {
  eventId: string;
  counts?: { guests?: number; wishes?: number; pending?: number };
}) {
  const pathname = usePathname();
  const base = `/dashboard/events/${eventId}`;

  return (
    <div className="no-scrollbar overflow-x-auto">
      <nav className="flex min-w-max items-center gap-1 px-4 md:px-7" aria-label="Event workspace">
        {TABS.map((tab) => {
          const href =
            tab.key === 'invitation' ? `/studio/${eventId}` : `${base}${tab.href}`;
          const active =
            tab.key === 'overview'
              ? pathname === base
              : pathname.startsWith(`${base}${tab.href}`);
          const count =
            tab.key === 'guests'
              ? counts?.guests
              : tab.key === 'wishes'
                ? counts?.wishes
                : tab.key === 'checkin'
                  ? counts?.pending
                  : undefined;
          return (
            <Link
              key={tab.key}
              href={href}
              target={tab.key === 'invitation' ? '_blank' : undefined}
              data-active={active}
              className={cn(
                'studio-tab inline-flex items-center gap-1.5 border-b-[1.5px] px-2.5 py-3.5',
                active ? 'border-vermilion text-ink' : 'border-transparent text-ink-faint'
              )}
            >
              {tab.label}
              {typeof count === 'number' && count > 0 ? (
                <span
                  className={cn(
                    'grid h-4 min-w-4 place-items-center rounded-full px-1 font-mono text-[7px] tabular-nums',
                    active ? 'bg-vermilion text-white' : 'bg-paper-deep text-ink-faint'
                  )}
                >
                  {count > 99 ? '99+' : count}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
