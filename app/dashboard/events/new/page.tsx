import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { requireUser } from '@/lib/session';
import { EventWizard } from '@/components/dashboard/event-wizard';

export const metadata: Metadata = { title: 'New event' };
export const dynamic = 'force-dynamic';

export default async function NewEventPage({
  searchParams
}: {
  searchParams: { type?: string; template?: string; plan?: string };
}) {
  await requireUser('/dashboard/events/new');

  return (
    <div className="pb-12">
      <div className="border-b border-line px-4 py-5 md:px-7 md:py-6">
        <Link
          href="/dashboard/events"
          className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint transition-colors hover:text-vermilion"
        >
          <ArrowLeft className="h-3 w-3" /> All events
        </Link>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-vermilion">A new chapter</p>
            <h1 className="mt-2 font-display text-[clamp(2.2rem,4.2vw,3.4rem)] leading-[0.94] tracking-[-0.05em]">
              Start with a <span className="italic-accent text-vermilion">story.</span>
            </h1>
            <p className="mt-2 max-w-xl text-[12px] leading-relaxed text-ink-soft">
              Four small steps. A name, a date, a face — then the studio opens up and you can take
              your time with the rest.
            </p>
          </div>
          <p className="max-w-xs font-mono text-[7px] uppercase leading-relaxed tracking-[0.11em] text-ink-faint sm:text-right">
            Free to begin · 25 guests · publish only when ready
          </p>
        </div>
      </div>
      <EventWizard
        initialType={searchParams.type}
        initialTemplate={searchParams.template}
        initialPlan={searchParams.plan}
      />
    </div>
  );
}
