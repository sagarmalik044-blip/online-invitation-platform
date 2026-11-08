'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUpRight,
  CalendarDays,
  Clock,
  MapPin,
  Menu,
  Sparkles,
  X
} from 'lucide-react';
import type { InviteViewModel } from '@/lib/invite';
import { defaultAgenda, eventTypeCopy } from '@/lib/invite';
import { absoluteUrl } from '@/lib/utils';
import { JaaliPattern, OrnamentDivider, PetalField, TemplateArt } from '@/components/art/template-art';
import { RsvpForm } from './rsvp-form';
import { WishesWall } from './wishes-wall';
import { GiftPanel } from './gift-panel';
import { ShareInvite } from './share-invite';
import { googleCalendarUrl } from '@/lib/calendar';

function monogram(data: InviteViewModel) {
  const hosts = data.event.hosts.length ? data.event.hosts : data.event.title.split(/\s*&\s*/);
  return hosts
    .slice(0, 2)
    .map((name) => name.trim()[0]?.toUpperCase() ?? '')
    .join('');
}

function Countdown({ target, palette }: { target: string; palette: InviteViewModel['template']['palette'] }) {
  const [parts, setParts] = useState<{ days: number; hours: number; minutes: number; seconds: number } | null>(null);

  useEffect(() => {
    function tick() {
      const diff = Math.max(0, new Date(target).getTime() - Date.now());
      setParts({
        days: Math.floor(diff / 86_400_000),
        hours: Math.floor((diff % 86_400_000) / 3_600_000),
        minutes: Math.floor((diff % 3_600_000) / 60_000),
        seconds: Math.floor((diff % 60_000) / 1000)
      });
    }
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [target]);

  const cells = [
    { label: 'Days', value: parts?.days },
    { label: 'Hours', value: parts?.hours },
    { label: 'Minutes', value: parts?.minutes },
    { label: 'Seconds', value: parts?.seconds }
  ];

  const ended = parts && parts.days === 0 && parts.hours === 0 && parts.minutes === 0 && parts.seconds === 0;

  return (
    <section
      id="countdown"
      className="relative overflow-hidden border-y"
      style={{ background: palette.deep, color: palette.bg, borderColor: `${palette.bg}1A` }}
    >
      <div aria-hidden className="absolute inset-0 opacity-[0.08]">
        <JaaliPattern color={palette.accent2} opacity={0.9} />
      </div>
      <div className="relative mx-auto max-w-6xl px-5 py-10 md:px-10 md:py-12">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.24em]" style={{ color: palette.accent2 }}>
              {ended ? 'Today is the day' : 'The celebration begins in'}
            </p>
            <p className="mt-2 font-display text-2xl tracking-[-0.03em] md:text-3xl">
              {ended ? 'See you there.' : 'Save the date. Bring your people.'}
            </p>
          </div>
          <div className="grid w-full grid-cols-4 divide-x md:w-auto" style={{ borderColor: `${palette.bg}22` }}>
            {cells.map((cell) => (
              <div
                key={cell.label}
                className="border-l px-3 py-1 text-center first:border-l-0 md:min-w-[92px] md:px-6"
                style={{ borderColor: `${palette.bg}22` }}
              >
                <div className="font-display text-[clamp(1.7rem,5vw,3.2rem)] leading-none tabular-nums tracking-[-0.05em]">
                  {cell.value === undefined ? '—' : String(cell.value).padStart(2, '0')}
                </div>
                <div className="mt-2 font-mono text-[8px] uppercase tracking-[0.18em]" style={{ color: `${palette.bg}99` }}>
                  {cell.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function MapArt({ palette }: { palette: InviteViewModel['template']['palette'] }) {
  return (
    <svg viewBox="0 0 560 380" role="img" aria-label="A decorative map of the venue" className="h-full w-full">
      <rect width="560" height="380" fill={palette.surface} />
      <g stroke={palette.line} strokeWidth="1" fill="none">
        <path d="M-20 92C90 70 160 130 250 112s180-50 330-4" />
        <path d="M-20 196C96 174 154 232 266 214s184-52 320-8" />
        <path d="M-20 300C110 278 190 332 298 314s166-34 290-6" />
        <path d="M92-20C74 82 138 154 116 246s-36 112-18 170" />
        <path d="M256-20C238 88 300 154 280 236s-30 110-10 184" />
        <path d="M420-20C402 72 464 162 444 248s-26 108-8 168" />
      </g>
      <g fill={palette.bg} stroke={palette.line} strokeWidth="0.8">
        <rect x="132" y="118" width="74" height="48" rx="2" />
        <rect x="298" y="124" width="94" height="58" rx="2" />
        <rect x="150" y="242" width="88" height="42" rx="2" />
        <rect x="330" y="252" width="70" height="38" rx="2" />
        <rect x="456" y="120" width="64" height="46" rx="2" />
      </g>
      <g fill="none" stroke={palette.line} strokeWidth="0.7" opacity="0.8">
        <circle cx="92" cy="70" r="18" />
        <circle cx="472" cy="312" r="26" />
        <path d="M58 320h52v28H58zM420 58h58v22h-58z" />
      </g>
      <path
        d="M300 74c42 0 76 34 76 76 0 56-76 136-76 136s-76-80-76-136c0-42 34-76 76-76z"
        fill={palette.accent}
        opacity="0.95"
      />
      <circle cx="300" cy="150" r="23" fill={palette.bg} />
      <circle cx="300" cy="150" r="9" fill={palette.accent2} />
      <g fill={palette.muted} fontFamily="var(--font-mono), monospace" fontSize="7" letterSpacing="2" opacity="0.65">
        <text x="40" y="364">THE WAY THERE</text>
        <text x="432" y="30">KATHA / MAP</text>
      </g>
      <path d="M34 24h34M34 24v34M526 24h-34M526 24v34M34 356h34M34 356v-34M526 356h-34M526 356v-34" stroke={palette.accent2} strokeWidth="1.2" opacity="0.75" />
    </svg>
  );
}

export function InviteExperience({ data }: { data: InviteViewModel }) {
  const p = data.template.palette;
  const copy = eventTypeCopy(data.event.type);
  const agenda = defaultAgenda(data);
  const hosts = data.event.hosts.length ? data.event.hosts : [data.event.title];
  const hostLine = hosts.length > 1 ? `${hosts[0]} & ${hosts[1]}` : hosts[0];
  const initials = monogram(data);
  const [shareUrl, setShareUrl] = useState(absoluteUrl(`/i/${data.invitation.shareSlug}`));
  const [mobileMenu, setMobileMenu] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setShareUrl(`${window.location.origin}/i/${data.invitation.shareSlug}`);
    }
  }, [data.invitation.shareSlug]);

  useEffect(() => {
    document.body.style.overflow = mobileMenu ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenu]);

  const shareMessage = useMemo(
    () =>
      [
        `${hostLine} invite you to ${data.event.title}.`,
        `${data.labels.dateRange}${data.event.venueName ? ` · ${data.event.venueName}` : ''}`,
        '',
        'Open the living invitation:'
      ].join('\n'),
    [hostLine, data.event.title, data.labels.dateRange, data.event.venueName]
  );

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${shareMessage} ${shareUrl}`)}`;
  const mapQuery = [data.event.venueName, data.event.address, data.event.city].filter(Boolean).join(', ');
  const mapHref = data.event.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
  const dressCode = data.invitation.design.dressCode;
  const hashtag = data.invitation.design.hashtag;
  const message = data.invitation.design.message || data.invitation.message;
  const story = data.event.story;
  const eyebrow =
    data.invitation.design.eyebrow ||
    (data.event.type === 'WEDDING'
      ? 'Together with their families'
      : data.event.type === 'NIKAH'
        ? 'In the name of the Most Gracious'
        : data.event.type === 'BIRTHDAY'
          ? 'You are invited to celebrate'
          : `${copy.formal.charAt(0).toUpperCase()}${copy.formal.slice(1)}`);
  const tagline =
    data.event.tagline || `${hostLine} ${copy.verb.startsWith('are') || copy.verb.startsWith('invite') ? copy.verb : 'invite you'}`;
  const titleParts = data.event.title.split(/\s*&\s*/);
  const guestFirst = data.guest?.name.split(' ')[0];
  const currentResponse = data.guest?.rsvp?.response;
  const eventMonth = new Intl.DateTimeFormat('en-IN', {
    month: '2-digit',
    timeZone: data.event.timezone
  }).format(new Date(data.event.startsAt));

  const navItems = [
    { href: '#invitation', label: 'The invite' },
    { href: '#schedule', label: 'Schedule' },
    { href: '#venue', label: 'Venue' },
    { href: '#rsvp', label: 'RSVP' },
    ...(data.invitation.allowWishes ? [{ href: '#wishes', label: 'Wishes' }] : [])
  ];

  return (
    <div
      className="invite-shell min-h-screen"
      data-display={data.template.displayStyle}
      style={
        {
          '--k-bg': p.bg,
          '--k-surface': p.surface,
          '--k-ink': p.ink,
          '--k-muted': p.muted,
          '--k-accent': p.accent,
          '--k-accent2': p.accent2,
          '--k-line': p.line,
          '--k-deep': p.deep,
          '--k-glow': p.glow
        } as React.CSSProperties
      }
    >
      <PetalField color={p.accent} opacity={0.28} />

      {data.preview ? (
        <div className="relative z-50 flex items-center justify-between gap-3 bg-ink px-4 py-2 text-paper-light">
          <p className="font-mono text-[9px] uppercase tracking-[0.16em]">
            Preview · only you can see this draft
          </p>
          <Link href={`/studio/${data.event.id}`} className="font-mono text-[9px] uppercase tracking-[0.14em] underline underline-offset-2">
            Back to studio
          </Link>
        </div>
      ) : null}

      <header
        className="sticky top-0 z-40 border-b backdrop-blur-md"
        style={{ background: `${p.bg}E8`, borderColor: `${p.ink}18`, color: p.ink }}
      >
        <div className="mx-auto flex h-[64px] max-w-6xl items-center justify-between gap-4 px-5 md:h-[72px] md:px-10">
          <a href="#top" className="flex items-center gap-3">
            <span
              className="grid h-9 w-9 place-items-center border font-display text-[11px] tracking-[-0.02em]"
              style={{ borderColor: `${p.ink}44`, background: p.bg, color: p.accent }}
            >
              {initials}
            </span>
            <span className="hidden flex-col sm:flex">
              <span className="font-display text-[15px] leading-none tracking-[-0.03em]">{data.event.title}</span>
              <span className="mt-1 font-mono text-[7px] uppercase tracking-[0.18em]" style={{ color: p.muted }}>
                {data.labels.date} · {data.event.city || data.event.venueName || 'India'}
              </span>
            </span>
          </a>

          <nav className="hidden items-center gap-6 md:flex" aria-label="Invitation sections">
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="font-mono text-[9px] uppercase tracking-[0.16em] transition-opacity hover:opacity-60"
                style={{ color: p.muted }}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <ShareInvite
              url={shareUrl}
              message={`${hostLine} invite you to ${data.event.title}.`}
              iconOnly
              className="hidden h-9 w-9 place-items-center border transition-opacity hover:opacity-70 sm:grid"
              label="Share"
            />
            {data.invitation.allowRsvp ? (
              <a
                href="#rsvp"
                className="hidden h-9 items-center px-4 font-mono text-[9px] uppercase tracking-[0.14em] sm:inline-flex"
                style={{ background: p.ink, color: p.bg }}
              >
                RSVP
              </a>
            ) : null}
            <button
              type="button"
              aria-label="Open sections menu"
              aria-expanded={mobileMenu}
              onClick={() => setMobileMenu(true)}
              className="grid h-9 w-9 place-items-center border md:hidden"
              style={{ borderColor: `${p.ink}33` }}
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {mobileMenu ? (
        <div
          className="fixed inset-0 z-50 flex flex-col p-6"
          style={{ background: p.bg, color: p.ink }}
          role="dialog"
          aria-modal="true"
          aria-label="Invitation sections"
        >
          <div className="flex items-center justify-between">
            <span className="font-display text-xl">{initials}</span>
            <button
              type="button"
              onClick={() => setMobileMenu(false)}
              aria-label="Close menu"
              className="grid h-10 w-10 place-items-center border"
              style={{ borderColor: `${p.ink}33` }}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <nav className="mt-12 flex flex-col" aria-label="Invitation sections">
            {navItems.map((item, index) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenu(false)}
                className="flex items-baseline justify-between border-b py-5"
                style={{ borderColor: `${p.ink}1F` }}
              >
                <span className="invite-display text-3xl">{item.label}</span>
                <span className="font-mono text-[9px]" style={{ color: p.muted }}>0{index + 1}</span>
              </a>
            ))}
          </nav>
          <div className="mt-8">
            <a
              href="#rsvp"
              onClick={() => setMobileMenu(false)}
              className="invite-button w-full"
              style={{ background: p.accent, borderColor: p.accent, color: '#FFF9F0' }}
            >
              Send your RSVP
            </a>
          </div>
          <p className="mt-auto pt-10 font-devanagari text-2xl" style={{ color: `${p.accent}CC` }}>
            आपका स्वागत है।
          </p>
        </div>
      ) : null}

      <main id="main" className="pb-24 md:pb-0">
        <section id="top" className="relative overflow-hidden px-5 pb-14 pt-8 md:px-10 md:pb-24 md:pt-12">
          <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16">
            <div className="relative z-10 order-2 lg:order-1">
              {data.guest ? (
                <div
                  className="mb-6 inline-flex flex-wrap items-center gap-2 border px-3 py-2"
                  style={{ borderColor: `${p.accent}55`, background: `${p.glow}44` }}
                >
                  <span className="status-dot" style={{ background: p.accent, width: 6, height: 6 }} />
                  <span className="font-mono text-[8px] uppercase tracking-[0.15em]" style={{ color: p.muted }}>
                    {currentResponse === 'ATTENDING'
                      ? `You’re attending · ${data.guest.rsvp?.attendees ?? 1} guest${(data.guest.rsvp?.attendees ?? 1) > 1 ? 's' : ''}`
                      : `A seat saved for ${guestFirst}`}
                  </span>
                </div>
              ) : null}

              <p className="font-mono text-[9px] uppercase tracking-[0.24em]" style={{ color: p.accent }}>
                {eyebrow}
              </p>
              <h1 className="invite-display mt-5 text-[clamp(3.2rem,9.5vw,7.4rem)] font-medium leading-[0.84]">
                {titleParts.length === 2 ? (
                  <>
                    {titleParts[0]}
                    <span className="mx-2 italic" style={{ color: p.accent }}>
                      &
                    </span>
                    <br className="hidden sm:block" />
                    {titleParts[1]}
                  </>
                ) : (
                  data.event.title
                )}
              </h1>
              <p
                className="invite-body mt-5 max-w-lg text-[14px] leading-relaxed md:text-[15px]"
                style={{ color: p.muted }}
              >
                {tagline}
              </p>

              <div className="mt-8 max-w-md">
                <OrnamentDivider color={p.accent} />
              </div>

              <div className="mt-7 flex flex-wrap items-stretch gap-x-7 gap-y-4">
                <div className="flex items-center gap-4">
                  <span className="font-display text-[clamp(2.6rem,6vw,4rem)] leading-[0.82]" style={{ color: p.accent }}>
                    {data.labels.day}
                  </span>
                  <span className="border-l pl-4" style={{ borderColor: `${p.ink}26` }}>
                    <span className="block font-mono text-[9px] uppercase tracking-[0.18em]">
                      {data.labels.month} {data.labels.year}
                    </span>
                    <span className="mt-1 block font-display text-lg">{data.labels.weekday}</span>
                    <span className="mt-0.5 block font-mono text-[9px] tracking-[0.08em]" style={{ color: p.muted }}>
                      {data.labels.time} onwards
                    </span>
                  </span>
                </div>
                <div className="flex items-center gap-2 border-l pl-4 text-[12px] leading-snug" style={{ borderColor: `${p.ink}26`, color: p.muted }}>
                  <MapPin className="h-4 w-4 shrink-0" aria-hidden style={{ color: p.accent }} />
                  <span>
                    {data.event.venueName}
                    {data.event.city ? <span className="block text-[11px]">{data.event.city}</span> : null}
                  </span>
                </div>
              </div>

              <div className="mt-9 flex flex-wrap items-center gap-3">
                {data.invitation.allowRsvp ? (
                  <a
                    href="#rsvp"
                    className="invite-button"
                    style={{ background: p.accent, borderColor: p.accent, color: '#FFF9F0' }}
                  >
                    {currentResponse === 'ATTENDING' ? 'Update your RSVP' : 'Respond to the invitation'}
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                  </a>
                ) : null}
                <a
                  href="#invitation"
                  className="invite-button invite-button-outline"
                  style={{ borderColor: `${p.ink}44`, color: p.ink }}
                >
                  Read the invitation
                </a>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[8px] uppercase tracking-[0.14em]" style={{ color: p.muted }}>
                <span>
                  {data.stats.attendingGuests || data.stats.attendingHouseholds
                    ? `${data.stats.attendingGuests || data.stats.attendingHouseholds} guests joining`
                    : 'Be among the first to reply'}
                </span>
                {data.stats.wishCount ? <span>{data.stats.wishCount} wishes on the wall</span> : null}
                <span>{data.template.name} design</span>
              </div>
            </div>

            <div className="relative order-1 lg:order-2">
              <div className="relative mx-auto max-w-[460px]">
                <div
                  className="relative overflow-hidden border p-2"
                  style={{ borderColor: `${p.ink}33`, background: p.surface }}
                >
                  <div
                    className="relative overflow-hidden"
                    style={{ background: p.bg }}
                  >
                    <div className="relative aspect-[4/5]">
                      <div className="absolute inset-0">
                        <TemplateArt template={data.template} className="h-full w-full" />
                      </div>
                      <div
                        aria-hidden
                        className="absolute inset-x-0 bottom-0 h-[46%]"
                        style={{ background: `linear-gradient(to top, ${p.bg} 12%, transparent)` }}
                      />
                      <div className="absolute inset-x-0 bottom-0 z-10 p-5 text-center">
                        <p className="font-mono text-[7px] uppercase tracking-[0.22em]" style={{ color: p.muted }}>
                          {data.template.nativeName}
                        </p>
                        <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.16em]" style={{ color: p.accent }}>
                          {data.template.occasionLabel} · {data.template.name}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-1 pb-1 pt-2">
                    <span className="font-mono text-[7px] uppercase tracking-[0.18em]" style={{ color: p.muted }}>
                      {data.template.name} · {data.template.nativeName}
                    </span>
                    <span className="font-mono text-[7px] uppercase tracking-[0.18em]" style={{ color: p.accent }}>
                      Living invite
                    </span>
                  </div>
                </div>
                <div
                  className="absolute -bottom-5 -left-3 max-w-[210px] border px-4 py-3 shadow-lg md:-left-8"
                  style={{ background: p.deep, color: p.bg, borderColor: `${p.accent2}55` }}
                >
                  <p className="font-mono text-[7px] uppercase tracking-[0.2em]" style={{ color: p.accent2 }}>
                    With love
                  </p>
                  <p className="mt-1 font-display text-lg leading-tight">{hostLine}</p>
                </div>
                <div
                  className="absolute -right-2 -top-4 rotate-3 border px-3 py-2 md:-right-5"
                  style={{ background: p.accent, color: '#FFF9F0', borderColor: p.accent }}
                >
                  <p className="font-mono text-[7px] uppercase tracking-[0.18em]">Save the date</p>
                  <p className="mt-0.5 font-display text-xl leading-none">{data.labels.day}.{eventMonth}.{data.labels.year.slice(2)}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <Countdown target={data.event.startsAt} palette={p} />

        <section id="invitation" className="relative scroll-mt-24 px-5 py-16 md:px-10 md:py-24">
          <div className="mx-auto max-w-6xl">
            <div className="grid gap-12 lg:grid-cols-[0.34fr_0.66fr] lg:gap-20">
              <aside>
                <p className="invite-mono" style={{ color: p.accent }}>01 / The invitation</p>
                <div
                  className="mt-8 grid h-24 w-24 place-items-center rounded-full border font-display text-3xl"
                  style={{ borderColor: `${p.ink}33`, color: p.accent, background: `${p.glow}55` }}
                >
                  {initials}
                </div>
                <p className="mt-6 font-display text-2xl leading-tight">{hostLine}</p>
                <p className="mt-2 text-[12px] leading-relaxed" style={{ color: p.muted }}>
                  {data.event.city ? `${data.event.city}, India` : 'With love, from India'}
                </p>
                {data.event.hosts.length > 2 ? (
                  <p className="mt-5 text-[11px] leading-relaxed" style={{ color: p.muted }}>
                    With {data.event.hosts.slice(2).join(', ')}
                  </p>
                ) : null}
              </aside>

              <div>
                <p className="invite-display text-[clamp(1.75rem,4.2vw,3.2rem)] leading-[1.13]">
                  {message || `With full hearts, we invite you to share in the story of ${data.event.title}.`}
                </p>
                {story ? (
                  <div className="mt-8 max-w-2xl space-y-4 text-[13px] leading-[1.85]" style={{ color: p.muted }}>
                    {story
                      .split(/\n+/)
                      .filter(Boolean)
                      .slice(0, 4)
                      .map((paragraph, index) => (
                        <p key={index}>{paragraph}</p>
                      ))}
                  </div>
                ) : null}

                <div className="mt-10 grid gap-px border" style={{ borderColor: `${p.ink}22`, background: `${p.ink}22` }}>
                  <div className="grid sm:grid-cols-2" style={{ background: p.surface }}>
                    <div className="border-b p-5 sm:border-b-0 sm:border-r" style={{ borderColor: `${p.ink}1A` }}>
                      <p className="invite-mono" style={{ color: p.accent }}>When</p>
                      <p className="mt-2 font-display text-lg leading-snug">{data.labels.dateRange}</p>
                      <p className="mt-1 text-[11px]" style={{ color: p.muted }}>
                        {data.labels.weekday} · {data.labels.time} onwards
                      </p>
                    </div>
                    <div className="p-5">
                      <p className="invite-mono" style={{ color: p.accent }}>Where</p>
                      <p className="mt-2 font-display text-lg leading-snug">{data.event.venueName || 'Venue to be announced'}</p>
                      <p className="mt-1 text-[11px]" style={{ color: p.muted }}>
                        {[data.event.address, data.event.city].filter(Boolean).join(', ')}
                      </p>
                    </div>
                  </div>
                  {(dressCode || hashtag) ? (
                    <div className="grid sm:grid-cols-2" style={{ background: p.surface }}>
                      {dressCode ? (
                        <div className="border-b p-5 sm:border-b-0 sm:border-r" style={{ borderColor: `${p.ink}1A` }}>
                          <p className="invite-mono" style={{ color: p.accent }}>Dress code</p>
                          <p className="mt-2 text-[12px] leading-relaxed">{dressCode}</p>
                        </div>
                      ) : <div />}
                      {hashtag ? (
                        <div className="p-5">
                          <p className="invite-mono" style={{ color: p.accent }}>Share your pictures</p>
                          <p className="mt-2 font-display text-lg">{hashtag}</p>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className="mt-8 flex items-center gap-3">
                  <span className="h-px w-10" style={{ background: p.accent }} />
                  <p className="font-devanagari text-xl" style={{ color: p.accent }}>
                    आपकी उपस्थिति हमारा सौभाग्य है
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="schedule"
          className="relative scroll-mt-24 border-y px-5 py-16 md:px-10 md:py-24"
          style={{ borderColor: `${p.ink}1A`, background: `${p.surface}88` }}
        >
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <p className="invite-mono" style={{ color: p.accent }}>02 / The celebration</p>
                <h2 className="invite-display mt-3 text-[clamp(2.2rem,5vw,4rem)] leading-[0.94]">
                  The days, in order.
                </h2>
              </div>
              <p className="max-w-sm text-[12px] leading-relaxed" style={{ color: p.muted }}>
                A loose plan, held with love. Come for one ritual or stay for all of them — there is
                a place for you at every table.
              </p>
            </div>

            <div className="mt-10 border-t" style={{ borderColor: `${p.ink}24` }}>
              {agenda.map((item, index) => (
                <div
                  key={`${item.title}-${index}`}
                  className="grid gap-3 border-b py-6 sm:grid-cols-[120px_1fr_auto] sm:items-baseline sm:gap-6"
                  style={{ borderColor: `${p.ink}1F` }}
                >
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: p.accent }}>
                    {item.time}
                  </div>
                  <div>
                    <h3 className="font-display text-[clamp(1.3rem,2.4vw,1.9rem)] leading-tight">{item.title}</h3>
                    {item.note ? <p className="mt-1.5 max-w-xl text-[12px] leading-relaxed" style={{ color: p.muted }}>{item.note}</p> : null}
                  </div>
                  <span className="font-mono text-[9px]" style={{ color: `${p.ink}66` }}>
                    0{index + 1}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href={googleCalendarUrl(data)}
                target="_blank"
                rel="noreferrer"
                className="invite-button invite-button-outline"
                style={{ borderColor: `${p.ink}3D`, color: p.ink }}
              >
                <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                Add to Google Calendar
              </a>
              <span className="flex items-center gap-2 text-[10px]" style={{ color: p.muted }}>
                <Sparkles className="h-3.5 w-3.5" aria-hidden style={{ color: p.accent2 }} />
                Timings are local to {data.event.city || 'the venue'}
              </span>
            </div>
          </div>
        </section>

        <section id="venue" className="relative scroll-mt-24 px-5 py-16 md:px-10 md:py-24">
          <div className="mx-auto max-w-6xl">
            <div className="grid gap-10 lg:grid-cols-[0.42fr_0.58fr] lg:items-center lg:gap-16">
              <div>
                <p className="invite-mono" style={{ color: p.accent }}>03 / The venue</p>
                <h2 className="invite-display mt-3 text-[clamp(2.2rem,5vw,4rem)] leading-[0.94]">
                  Where the story unfolds.
                </h2>
                <div className="mt-7 space-y-4">
                  <div className="flex gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden style={{ color: p.accent }} />
                    <div>
                      <p className="font-display text-xl leading-tight">{data.event.venueName || 'The venue'}</p>
                      <p className="mt-1 text-[12px] leading-relaxed" style={{ color: p.muted }}>
                        {[data.event.address, data.event.city].filter(Boolean).join(', ') || 'Address will be shared soon'}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden style={{ color: p.accent }} />
                    <div>
                      <p className="text-[12px] leading-relaxed" style={{ color: p.muted }}>
                        {data.labels.weekday}, {data.labels.date}
                      </p>
                      <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.12em]" style={{ color: p.ink }}>
                        {data.labels.time} onwards
                      </p>
                    </div>
                  </div>
                </div>
                <div className="mt-8 flex flex-wrap gap-3">
                  <a
                    href={mapHref}
                    target="_blank"
                    rel="noreferrer"
                    className="invite-button"
                    style={{ background: p.ink, borderColor: p.ink, color: p.bg }}
                  >
                    Open in Maps
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                  </a>
                  <a
                    href="#rsvp"
                    className="invite-button invite-button-outline"
                    style={{ borderColor: `${p.ink}3D`, color: p.ink }}
                  >
                    Tell us you’re coming
                  </a>
                </div>
              </div>
              <div className="overflow-hidden border p-2" style={{ borderColor: `${p.ink}33`, background: p.surface }}>
                <div className="relative aspect-[16/11] overflow-hidden">
                  <MapArt palette={p} />
                </div>
                <div className="flex items-center justify-between px-1 pb-1 pt-2 font-mono text-[7px] uppercase tracking-[0.16em]" style={{ color: p.muted }}>
                  <span>{data.event.city || 'India'}</span>
                  <span>{data.event.venueName}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {data.invitation.allowRsvp ? (
          <section
            id="rsvp"
            className="relative scroll-mt-24 border-y px-5 py-16 md:px-10 md:py-24"
            style={{ borderColor: `${p.ink}1A`, background: `${p.glow}40` }}
          >
            <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[0.42fr_0.58fr] lg:gap-16">
              <div>
                <p className="invite-mono" style={{ color: p.accent }}>04 / Your reply</p>
                <h2 className="invite-display mt-3 text-[clamp(2.4rem,5.4vw,4.4rem)] leading-[0.92]">
                  {guestFirst ? `Will you join us, ${guestFirst}?` : 'Will you join us?'}
                </h2>
                <p className="mt-5 max-w-md text-[13px] leading-relaxed" style={{ color: p.muted }}>
                  Every chair is planned, every plate is chosen, every name is read aloud. Your reply
                  is the difference between “maybe” and a place waiting for you.
                </p>
                {data.invitation.rsvpDeadline ? (
                  <p className="mt-5 inline-flex items-center gap-2 border px-3 py-2 font-mono text-[8px] uppercase tracking-[0.14em]" style={{ borderColor: `${p.ink}33`, color: p.muted }}>
                    <Clock className="h-3 w-3" aria-hidden />
                    Kindly reply by {new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(new Date(data.invitation.rsvpDeadline))}
                  </p>
                ) : null}
                <div className="mt-8 border-t pt-5" style={{ borderColor: `${p.ink}1F` }}>
                  <p className="font-devanagari text-2xl" style={{ color: p.accent }}>आपका इंतज़ार रहेगा।</p>
                  <p className="mt-2 text-[11px] leading-relaxed" style={{ color: p.muted }}>
                    Your reply goes straight to the hosts. You can update it any time before the RSVP deadline.
                  </p>
                </div>
              </div>
              <RsvpForm data={data} />
            </div>
          </section>
        ) : null}

        {data.invitation.allowWishes ? (
          <section id="wishes" className="relative scroll-mt-24 px-5 py-16 md:px-10 md:py-24">
            <div className="mx-auto max-w-6xl">
              <WishesWall data={data} />
            </div>
          </section>
        ) : null}

        {data.invitation.allowGifts ? (
          <section className="px-5 pb-16 md:px-10 md:pb-24">
            <div className="mx-auto max-w-6xl">
              <GiftPanel data={data} />
            </div>
          </section>
        ) : null}

        <section
          className="relative overflow-hidden border-t px-5 py-16 md:px-10 md:py-24"
          style={{ borderColor: `${p.ink}1A`, background: p.surface }}
        >
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.05]">
            <JaaliPattern color={p.accent} opacity={0.8} />
          </div>
          <div className="relative mx-auto flex max-w-6xl flex-col items-center text-center">
            <span
              className="grid h-14 w-14 place-items-center rounded-full border font-display text-lg"
              style={{ borderColor: `${p.accent}55`, color: p.accent }}
            >
              {initials}
            </span>
            <p className="invite-mono mt-6" style={{ color: p.accent }}>With love, from {data.event.city || 'India'}</p>
            <h2 className="invite-display mt-3 max-w-3xl text-[clamp(2.6rem,7vw,6rem)] leading-[0.9]">
              See you there.
            </h2>
            <p className="mt-4 max-w-md text-[12px] leading-relaxed" style={{ color: p.muted }}>
              {hostLine} · {data.labels.dateRange} · {data.event.venueName}
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              {data.invitation.allowRsvp ? (
                <a
                  href="#rsvp"
                  className="invite-button"
                  style={{ background: p.accent, borderColor: p.accent, color: '#FFF9F0' }}
                >
                  {currentResponse ? 'Update your RSVP' : 'RSVP now'}
                </a>
              ) : null}
              <ShareInvite
                url={shareUrl}
                message={`${hostLine} invite you to ${data.event.title}.`}
                className="invite-button invite-button-outline"
                label="Share the invite"
              />
              <a
                href={whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="invite-button invite-button-outline"
                style={{ borderColor: `${p.ink}3D`, color: p.ink }}
              >
                WhatsApp
              </a>
            </div>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 font-mono text-[8px] uppercase tracking-[0.14em]" style={{ color: p.muted }}>
              <span>{data.stats.invitedHouseholds} households invited</span>
              <span aria-hidden>·</span>
              <span>{data.stats.wishCount} wishes collected</span>
              <span aria-hidden>·</span>
              <span>Managed with Katha</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t px-5 py-8 md:px-10" style={{ borderColor: `${p.ink}1A` }}>
        <div className="mx-auto max-w-6xl">
          {data.plan.watermark ? (
            <div
              className="mb-6 flex flex-col items-center justify-between gap-2 border border-dashed px-4 py-3 text-center sm:flex-row sm:text-left"
              style={{ borderColor: `${p.ink}26`, background: `${p.surface}99` }}
            >
              <p className="flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.16em]" style={{ color: p.muted }}>
                <Sparkles className="h-3 w-3" style={{ color: p.accent }} aria-hidden />
                This free invitation is made with Katha
              </p>
              <Link
                href="/signup"
                className="font-mono text-[8px] uppercase tracking-[0.12em] underline underline-offset-2"
                style={{ color: p.accent }}
              >
                Create your own invitation →
              </Link>
            </div>
          ) : null}
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <Link href="/" className="flex items-baseline gap-2" aria-label="Katha home">
              <span className="font-display text-2xl tracking-[-0.05em]">katha</span>
              <span className="font-devanagari text-sm" style={{ color: p.accent }}>कथा</span>
            </Link>
            <p className="font-mono text-[7px] uppercase tracking-[0.16em]" style={{ color: p.muted }}>
              Every celebration has a story · Made in India
            </p>
            <div className="flex items-center gap-4 font-mono text-[8px] uppercase tracking-[0.12em]" style={{ color: p.muted }}>
              <Link href="/legal/privacy" className="hover:opacity-70">Privacy</Link>
              <Link href="/signup" className="hover:opacity-70">Create yours</Link>
            </div>
          </div>
        </div>
      </footer>

      {data.invitation.allowRsvp ? (
        <div
          className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 border-t px-3 py-3 backdrop-blur-md md:hidden"
          style={{ background: `${p.bg}F2`, borderColor: `${p.ink}1F`, paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
        >
          <a
            href="#rsvp"
            className="invite-button flex-1"
            style={{ background: p.accent, borderColor: p.accent, color: '#FFF9F0' }}
          >
            {currentResponse ? 'Update RSVP' : 'RSVP to the invitation'}
          </a>
          <ShareInvite
            url={shareUrl}
            message={`${hostLine} invite you to ${data.event.title}.`}
            iconOnly
            label="Share"
            className="grid h-[46px] w-[46px] place-items-center border"
          />
        </div>
      ) : null}
    </div>
  );
}
