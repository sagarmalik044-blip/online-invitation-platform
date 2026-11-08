import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, MapPin, Ticket } from 'lucide-react';
import { db } from '@/lib/db';
import { hashToken } from '@/lib/crypto';
import { absoluteUrl, safeJson } from '@/lib/utils';
import { getTemplate, eventTypeLabel } from '@/lib/templates';
import { formatEventDate, formatEventTime } from '@/lib/format';
import { Wordmark } from '@/components/brand/wordmark';
import { PassActions } from '@/components/checkin/pass-actions';

type Props = {
  params: { token: string };
};

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Your guest pass — Katha',
  robots: { index: false, follow: false }
};

export default async function GuestPassPage({ params }: Props) {
  const guest = await db.guest.findFirst({
    where: { tokenHash: hashToken(params.token) },
    include: {
      rsvp: true,
      checkIn: true,
      event: { include: { invitation: true } }
    }
  });

  if (!guest) notFound();

  const { event } = guest;
  const template = getTemplate(event.invitation?.templateSlug ?? 'gulmohar');
  const palette = template.palette;
  const party = guest.rsvp?.attendees ?? (guest.plusOnesAllowed ? guest.plusOnesAllowed + 1 : 1);
  const venue = [event.venueName, event.address, event.city].filter(Boolean).join(', ');
  const passUrl = absoluteUrl(`/checkin/${encodeURIComponent(params.token)}`);
  const inviteUrl = event.invitation
    ? absoluteUrl(`/i/${event.invitation.shareSlug}?g=${encodeURIComponent(params.token)}`)
    : null;
  const mapUrl =
    event.mapUrl ||
    (venue
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue)}`
      : null);
  const checkedInAt = guest.checkIn
    ? new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: event.timezone
      }).format(guest.checkIn.checkedInAt)
    : null;
  const passNumber = guest.id.slice(-6).toUpperCase();
  const hosts = safeJson<string[]>(event.hosts, []);

  return (
    <div
      className="pass-shell min-h-screen bg-paper"
      style={
        {
          '--pass-accent': palette.accent,
          '--pass-ink': palette.ink,
          '--pass-muted': palette.muted,
          '--pass-line': palette.line,
          '--pass-surface': palette.surface
        } as React.CSSProperties
      }
    >
      <header className="no-print mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-5 md:px-8">
        <Wordmark />
        <span className="inline-flex items-center gap-1.5 border border-line bg-paper-light px-2.5 py-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint">
          <Ticket className="h-3 w-3" /> Guest pass
        </span>
      </header>

      <main className="mx-auto w-full max-w-4xl px-4 pb-16 pt-2 md:px-8 md:pt-8">
        <div className="mb-5 flex items-end justify-between gap-4 px-1">
          <div>
            <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-vermilion">
              {eventTypeLabel(event.type)} · {checkedInAt ? 'Checked in' : 'Admit one'}
            </p>
            <p className="mt-1 font-display text-2xl leading-tight tracking-[-0.035em] text-ink">
              {guest.name.split(' ')[0]}’s pass
            </p>
          </div>
          <p className="hidden font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint sm:block">
            No. {passNumber}
          </p>
        </div>

        <article className="pass-card relative overflow-hidden border border-line bg-paper-light shadow-paper">
          <div className="h-[5px] w-full" style={{ background: palette.accent }} />

          <div className="grid md:grid-cols-[minmax(0,1fr)_280px]">
            <div className="p-6 md:p-10">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 px-2 py-1 font-mono text-[7px] uppercase tracking-[0.16em]"
                  style={{ background: `${palette.accent}16`, color: palette.accent }}
                >
                  <span className="status-dot h-1.5 w-1.5" style={{ background: palette.accent }} />
                  {checkedInAt ? 'Entry recorded' : 'Show at the door'}
                </span>
                <span className="font-mono text-[7px] uppercase tracking-[0.14em] text-ink-faint">
                  {template.name} design
                </span>
              </div>

              <p className="mt-8 font-mono text-[8px] uppercase tracking-[0.2em] text-ink-faint">
                This pass belongs to
              </p>
              <h1 className="mt-2 font-display text-[clamp(2.7rem,7vw,4.6rem)] leading-[0.9] tracking-[-0.05em] text-ink">
                {guest.name}
              </h1>

              <div className="my-7 h-px w-full" style={{ background: palette.line }} />

              <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
                <div>
                  <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-ink-faint">The occasion</p>
                  <p className="mt-1.5 font-display text-[22px] leading-tight tracking-[-0.03em] text-ink">
                    {event.title}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-ink-faint">Date &amp; time</p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">
                    {formatEventDate(event.startsAt, event.timezone)}
                    <br />
                    {formatEventTime(event.startsAt, event.timezone)}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-ink-faint">Venue</p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">
                    {venue || 'Venue details will be shared by the host.'}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-ink-faint">Party</p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">
                    {party} {party === 1 ? 'guest' : 'guests'}
                    {guest.rsvp?.mealPreference ? ` · ${guest.rsvp.mealPreference}` : ''}
                  </p>
                </div>
              </div>

              {hosts.length ? (
                <p className="mt-8 font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint">
                  Hosted by {hosts.join(' · ')}
                </p>
              ) : null}

              {checkedInAt ? (
                <div className="mt-6 flex items-start gap-2.5 border border-sage/40 bg-sage/10 px-3 py-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#53604A]" />
                  <div>
                    <p className="text-[11.5px] font-medium text-[#46523d]">You’re checked in</p>
                    <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.08em] text-[#53604A]">
                      {checkedInAt}
                      {guest.checkIn?.checkedInBy ? ` · by ${guest.checkIn.checkedInBy}` : ''}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="mt-7 max-w-md text-[10.5px] leading-relaxed text-ink-faint">
                  Keep this pass handy. Show it at the door — the check-in desk can find you by
                  name. One pass admits the whole party named above.
                </p>
              )}
            </div>

            <aside
              className="relative flex flex-col items-center justify-between gap-6 border-t border-dashed p-6 text-center md:border-l md:border-t-0 md:p-7"
              style={{ borderColor: `${palette.ink}30`, background: `${palette.accent}07` }}
            >
              <span className="absolute -left-2.5 -top-2.5 hidden h-5 w-5 rounded-full border border-line bg-paper md:block" />
              <span className="absolute -bottom-2.5 -left-2.5 hidden h-5 w-5 rounded-full border border-line bg-paper md:block" />

              <div>
                <p className="font-mono text-[7px] uppercase tracking-[0.18em] text-ink-faint">
                  Guest pass
                </p>
                <div className="mt-3 border border-line bg-[#FFFDF8] p-3">
                  <QRCodeSVG
                    value={passUrl}
                    size={158}
                    level="M"
                    bgColor="#FFFDF8"
                    fgColor={palette.ink}
                    includeMargin
                    aria-label={`Guest pass for ${guest.name}`}
                  />
                </div>
                <p className="mt-3 font-mono text-[7px] uppercase tracking-[0.16em] text-ink-faint">
                  {checkedInAt ? 'Pass used' : 'Show at entrance'}
                </p>
              </div>

              <div className="w-full">
                <div className="mx-auto h-px w-16" style={{ background: palette.line }} />
                <p className="mt-3 font-display text-[17px] leading-tight tracking-[-0.02em] text-ink">
                  {party > 1 ? `Admits ${party}` : 'Admit one'}
                </p>
                <p className="mt-1 font-mono text-[7px] uppercase tracking-[0.13em] text-ink-faint">
                  {eventTypeLabel(event.type)} · {passNumber}
                </p>
              </div>
            </aside>
          </div>
        </article>

        <PassActions inviteUrl={inviteUrl} mapUrl={mapUrl} passUrl={passUrl} />

        <div className="no-print mt-8 flex flex-col items-center gap-1.5 text-center">
          <div className="flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint">
            <MapPin className="h-3 w-3" />
            {event.city || 'India'}
          </div>
          <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint/70">
            Personal pass · please do not forward
          </p>
        </div>
      </main>

      <footer className="no-print border-t border-line px-5 py-6 text-center">
        <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-faint">
          Made with Katha · Every celebration has a story.
        </p>
      </footer>
    </div>
  );
}
