import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarDays, Plus, Sparkles } from 'lucide-react';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { PageHeader } from '@/components/dashboard/page-header';
import { EventsBrowser } from '@/components/dashboard/events-browser';
import { formatNumber } from '@/lib/format';
import { ButtonLink } from '@/components/ui/button-link';
import type { DashboardEvent } from '@/components/dashboard/event-card';

export const metadata: Metadata = { title: 'Events' };
export const dynamic = 'force-dynamic';

export default async function EventsPage() {
  const user = await requireUser('/dashboard/events');
  const events = await db.event.findMany({
    where: { ownerId: user.id },
    orderBy: [{ startsAt: 'asc' }],
    include: {
      invitation: { select: { templateSlug: true, shareSlug: true, viewCount: true, published: true } },
      _count: { select: { guests: true, wishes: true, checkIns: true } }
    }
  });

  const guests = events.reduce((sum, event) => sum + event._count.guests, 0);
  const live = events.filter((event) => event.status === 'PUBLISHED').length;
  const archived = events.filter((event) => event.status === 'ARCHIVED').length;
  const draft = events.filter((event) => event.status === 'DRAFT').length;

  return (
    <div className="pb-12">
      <PageHeader
        eyebrow="The archive"
        title={
          <>
            Every celebration, <span className="italic-accent text-vermilion">in one place.</span>
          </>
        }
        description="Drafts, live invitations and past celebrations. Open a workspace to manage guests, wishes, check-in or the invitation itself."
        actions={
          <>
            <ButtonLink href="/templates" variant="outline" size="sm" className="h-9 min-h-0">
              <Sparkles className="h-3.5 w-3.5" /> Designs
            </ButtonLink>
            <ButtonLink href="/dashboard/events/new" variant="vermilion" size="sm" className="h-9 min-h-0">
              <Plus className="h-3.5 w-3.5" /> New event
            </ButtonLink>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line px-4 py-3 font-mono text-[8px] uppercase tracking-[0.11em] text-ink-faint md:px-7">
        <span className="inline-flex items-center gap-1.5 text-ink-soft">
          <CalendarDays className="h-3.5 w-3.5 text-vermilion" /> {events.length} celebrations
        </span>
        <span>{live} live</span>
        <span>{draft} drafts</span>
        <span>{archived} archived</span>
        <span className="ml-auto hidden sm:inline">{formatNumber(guests)} guests across your events</span>
      </div>

      {events.length === 0 ? (
        <div className="flex min-h-[440px] flex-col items-center justify-center px-6 text-center">
          <div className="relative grid h-20 w-20 place-items-center rounded-full border border-line bg-paper-light">
            <span className="font-display text-3xl text-vermilion">क</span>
            <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full border border-line bg-marigold" />
          </div>
          <h2 className="mt-6 font-display text-[clamp(2rem,4vw,3rem)] leading-none">A blank first page.</h2>
          <p className="mt-3 max-w-md text-[12px] leading-relaxed text-ink-faint">
            Start with a wedding, a seventh birthday, a housewarming or a company dinner. You can
            change the occasion at any time — the invitation grows with the story.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href="/dashboard/events/new" className="btn btn-vermilion">
              Create your first event
            </Link>
            <Link href="/templates" className="btn btn-outline">
              Browse the collection
            </Link>
          </div>
        </div>
      ) : (
        <EventsBrowser events={events as DashboardEvent[]} />
      )}
    </div>
  );
}
