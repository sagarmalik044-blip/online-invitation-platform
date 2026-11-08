import Link from 'next/link';
import { ArrowUpRight, CalendarDays, MapPin, Users } from 'lucide-react';
import { TemplateCover } from '@/components/templates/template-card';
import { StatusBadge } from '@/components/ui/badge';
import { getTemplate } from '@/lib/templates';
import { formatEventDate, formatEventTime } from '@/lib/format';
import { getPlan } from '@/lib/plans';

export type DashboardEvent = {
  id: string;
  title: string;
  type: string;
  startsAt: Date;
  timezone: string;
  venueName: string | null;
  city: string | null;
  status: string;
  plan: string;
  invitation: { templateSlug: string; shareSlug: string; viewCount: number; published: boolean } | null;
  _count: { guests: number; wishes: number; checkIns: number };
};

export function EventCard({ event, compact = false }: { event: DashboardEvent; compact?: boolean }) {
  const template = getTemplate(event.invitation?.templateSlug ?? 'gulmohar');
  const plan = getPlan(event.plan);
  const p = template.palette;

  return (
    <article className="group flex flex-col border border-line bg-paper-light transition-shadow hover:shadow-paper">
      <div className="flex gap-4 p-4">
        <Link
          href={`/dashboard/events/${event.id}`}
          aria-label={`Open ${event.title}`}
          className={`relative shrink-0 overflow-hidden border border-line ${compact ? 'h-[92px] w-[74px]' : 'h-[126px] w-[100px]'}`}
        >
          <TemplateCover template={template} className="h-full w-full" showText={false} showStamp={false} />
          <span className="absolute inset-x-0 bottom-0 px-1.5 pb-1 text-center font-mono text-[6px] uppercase tracking-[0.12em]" style={{ color: p.ink, background: `linear-gradient(transparent, ${p.bg})` }}>
            {event.type.replaceAll('_', ' ')}
          </span>
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Link href={`/dashboard/events/${event.id}`} className="block">
                <h3 className={`font-display tracking-[-0.035em] ${compact ? 'text-lg leading-tight' : 'text-[22px] leading-[1.05]'}`}>
                  {event.title}
                </h3>
              </Link>
              <p className="mt-1 flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.1em] text-ink-faint">
                <CalendarDays className="h-3 w-3" />
                {formatEventDate(event.startsAt, event.timezone)} · {formatEventTime(event.startsAt, event.timezone)}
              </p>
            </div>
            <StatusBadge status={event.status} />
          </div>

          <p className="mt-2 flex items-center gap-1.5 truncate text-[10px] text-ink-faint">
            <MapPin className="h-3 w-3 shrink-0" />
            {[event.venueName, event.city].filter(Boolean).join(', ') || 'Venue still being decided'}
          </p>

          <div className={`mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 ${compact ? 'hidden sm:grid' : ''}`}>
            <div>
              <p className="font-display text-lg leading-none">{event._count.guests}</p>
              <p className="mt-1 font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">guests</p>
            </div>
            <div>
              <p className="font-display text-lg leading-none">{event._count.wishes}</p>
              <p className="mt-1 font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">wishes</p>
            </div>
            <div>
              <p className="font-display text-lg leading-none">{event._count.checkIns}</p>
              <p className="mt-1 font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">arrived</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">{template.name}</span>
          <span aria-hidden className="h-2.5 w-px bg-line" />
          <span className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">{plan.name.replace('Katha ', '')}</span>
        </div>
        <div className="flex items-center gap-1">
          <Link
            href={`/studio/${event.id}`}
            className="inline-flex h-7 items-center gap-1 px-2 font-mono text-[7px] uppercase tracking-[0.1em] text-ink-soft transition-colors hover:bg-ink hover:text-paper-light"
          >
            Edit
          </Link>
          <Link
            href={`/dashboard/events/${event.id}`}
            className="inline-flex h-7 items-center gap-1 px-2 font-mono text-[7px] uppercase tracking-[0.1em] text-vermilion transition-colors hover:bg-vermilion hover:text-white"
          >
            Open <ArrowUpRight className="h-2.5 w-2.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function GuestAvatarStack({ names, count }: { names: string[]; count?: number }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex -space-x-1.5">
        {names.slice(0, 4).map((name, index) => (
          <span
            key={`${name}-${index}`}
            className="grid h-7 w-7 place-items-center rounded-full border-2 border-paper-light bg-paper-deep font-mono text-[8px] text-ink-soft"
            title={name}
          >
            {name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('')}
          </span>
        ))}
      </div>
      {typeof count === 'number' ? (
        <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-ink-faint">
          {count} {count === 1 ? 'reply' : 'replies'}
        </span>
      ) : null}
    </div>
  );
}
