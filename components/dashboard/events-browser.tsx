'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, SlidersHorizontal } from 'lucide-react';
import { EventCard, type DashboardEvent } from './event-card';
import { cn } from '@/lib/utils';

const FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'PUBLISHED', label: 'Live' },
  { value: 'DRAFT', label: 'Drafts' },
  { value: 'ARCHIVED', label: 'Archive' }
] as const;

export function EventsBrowser({ events }: { events: DashboardEvent[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['value']>('ALL');
  const [query, setQuery] = useState('');

  const counts = useMemo(
    () => ({
      ALL: events.length,
      PUBLISHED: events.filter((event) => event.status === 'PUBLISHED').length,
      DRAFT: events.filter((event) => event.status === 'DRAFT').length,
      ARCHIVED: events.filter((event) => event.status === 'ARCHIVED').length
    }),
    [events]
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return events.filter((event) => {
      const statusOK = filter === 'ALL' || event.status === filter;
      const searchOK =
        !needle ||
        event.title.toLowerCase().includes(needle) ||
        (event.venueName ?? '').toLowerCase().includes(needle) ||
        (event.city ?? '').toLowerCase().includes(needle) ||
        event.type.toLowerCase().includes(needle);
      return statusOK && searchOK;
    });
  }, [events, filter, query]);

  return (
    <div>
      <div className="flex flex-col gap-3 border-b border-line px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between md:px-7">
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Filter events">
          {FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={filter === item.value}
              onClick={() => setFilter(item.value)}
              className={cn(
                'inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] px-3 py-2 font-mono text-[8px] uppercase tracking-[0.12em] transition-colors',
                filter === item.value
                  ? 'bg-ink text-paper-light'
                  : 'text-ink-faint hover:bg-ink/[0.05] hover:text-ink'
              )}
            >
              {item.label}
              <span className={cn('tabular-nums', filter === item.value ? 'text-paper/60' : 'text-ink-faint/70')}>
                {counts[item.value]}
              </span>
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-[260px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search events…"
            aria-label="Search events"
            className="input h-9 min-h-0 bg-paper pl-9 pr-3 text-[12px]"
          />
        </div>
      </div>

      <div className="px-4 py-5 md:px-7">
        {filtered.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        ) : (
          <div className="flex min-h-[320px] flex-col items-center justify-center border border-dashed border-line bg-paper-light/50 px-6 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full border border-line text-ink-faint">
              <SlidersHorizontal className="h-5 w-5" />
            </span>
            <h2 className="mt-4 font-display text-2xl">Nothing in this drawer.</h2>
            <p className="mt-2 max-w-sm text-[12px] leading-relaxed text-ink-faint">
              {query
                ? `No events match “${query}”. Try a different name, city or occasion.`
                : 'There are no events with this status yet. Try another filter or start something new.'}
            </p>
            <Link href="/dashboard/events/new" className="btn btn-vermilion btn-sm mt-5">
              Create an event
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
