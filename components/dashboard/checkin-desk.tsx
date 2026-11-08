'use client';

import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardPaste,
  Clock3,
  Printer,
  RotateCcw,
  ScanLine,
  Search,
  Ticket,
  UserCheck,
  Users,
  UtensilsCrossed,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { PageHeader } from '@/components/dashboard/page-header';
import { Panel, ProgressBar } from '@/components/dashboard/panel';
import { StatCard } from '@/components/dashboard/stat-card';
import { formatPhone } from '@/lib/guest-types';
import { cn, initials, percent } from '@/lib/utils';

export type CheckinRow = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  groupName: string | null;
  side: string | null;
  status: string;
  plusOnesAllowed: number;
  mealPreference: string | null;
  party: number | null;
  rsvpResponse: string | null;
  checkedInAt: string | null;
  checkedInBy: string | null;
};

const FILTERS = [
  { value: 'ALL', label: 'Everyone' },
  { value: 'AWAITING', label: 'Awaiting' },
  { value: 'CHECKED_IN', label: 'Checked in' }
] as const;

const SIDES = [
  { value: 'ALL', label: 'All sides' },
  { value: 'BRIDE', label: 'Bride’s side' },
  { value: 'GROOM', label: 'Groom’s side' },
  { value: 'FAMILY', label: 'Family' },
  { value: 'FRIENDS', label: 'Friends' },
  { value: 'WORK', label: 'Work' },
  { value: 'OTHER', label: 'Other' }
] as const;

function clockTime(value: string | null) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })
    .format(new Date(value))
    .replace(' ', '');
}

function partyLabel(guest: CheckinRow) {
  const size = guest.party ?? (guest.plusOnesAllowed ? guest.plusOnesAllowed + 1 : 1);
  if (size <= 1) return 'Just them';
  return `${size} guests`;
}

function extractToken(raw: string) {
  let value = raw.trim();
  if (!value) return '';
  try {
    if (/^https?:\/\//i.test(value)) {
      const url = new URL(value);
      const guest = url.searchParams.get('g');
      if (guest) {
        value = guest;
      } else {
        const parts = url.pathname.split('/').filter(Boolean);
        value = parts[parts.length - 1] ?? '';
      }
    }
  } catch {
    // A plain pass code is fine too.
  }
  value = value.split(/[?#]/)[0] ?? value;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function CheckinDesk({
  eventId,
  eventTitle,
  eventMeta,
  venue,
  guests: initialGuests,
  staffName
}: {
  eventId: string;
  eventTitle: string;
  eventMeta: string;
  venue: string | null;
  guests: CheckinRow[];
  staffName: string;
}) {
  const [guests, setGuests] = useState(initialGuests);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['value']>('AWAITING');
  const [side, setSide] = useState<(typeof SIDES)[number]['value']>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [passCode, setPassCode] = useState('');
  const [passBusy, setPassBusy] = useState(false);
  const [passError, setPassError] = useState('');

  const checkedIn = guests.filter((guest) => guest.checkedInAt);
  const expected = guests.filter(
    (guest) => guest.status === 'ATTENDING' || guest.rsvpResponse === 'ATTENDING' || guest.checkedInAt
  );
  const headcount = checkedIn.reduce((sum, guest) => sum + (guest.party ?? 1), 0);
  const arrivedPercent = percent(checkedIn.length, expected.length || guests.length);

  const recent = useMemo(
    () =>
      [...checkedIn]
        .sort((a, b) => new Date(b.checkedInAt ?? 0).getTime() - new Date(a.checkedInAt ?? 0).getTime())
        .slice(0, 6),
    [checkedIn]
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return guests
      .filter((guest) => {
        if (filter === 'AWAITING') return !guest.checkedInAt;
        if (filter === 'CHECKED_IN') return Boolean(guest.checkedInAt);
        return true;
      })
      .filter((guest) => side === 'ALL' || guest.side === side)
      .filter((guest) => {
        if (!needle) return true;
        return [guest.name, guest.phone, guest.email, guest.groupName]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(needle));
      })
      .sort((a, b) => {
        if (a.checkedInAt && !b.checkedInAt) return 1;
        if (!a.checkedInAt && b.checkedInAt) return -1;
        return a.name.localeCompare(b.name);
      });
  }, [guests, query, filter, side]);

  function applyCheckin(id: string, checkedInAt: string) {
    setGuests((current) =>
      current.map((guest) =>
        guest.id === id ? { ...guest, checkedInAt, checkedInBy: staffName } : guest
      )
    );
  }

  async function checkIn(guest: CheckinRow) {
    if (guest.checkedInAt || busyId) return;
    setBusyId(guest.id);
    try {
      const response = await fetch('/api/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, guestId: guest.id })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not check this guest in.');
      applyCheckin(guest.id, payload.checkedInAt ?? new Date().toISOString());
      if (payload.already) {
        toast.info(`${guest.name} was already checked in.`);
      } else {
        toast.success(`${guest.name} is in.`, {
          description: `${checkedIn.length + 1} of ${expected.length || guests.length} expected households arrived.`
        });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not check this guest in.');
    } finally {
      setBusyId(null);
    }
  }

  async function undo(guest: CheckinRow) {
    setBusyId(guest.id);
    try {
      const response = await fetch('/api/checkin', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guestId: guest.id })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not undo this check-in.');
      setGuests((current) =>
        current.map((item) =>
          item.id === guest.id ? { ...item, checkedInAt: null, checkedInBy: null } : item
        )
      );
      toast.success(`Check-in undone for ${guest.name}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not undo this check-in.');
    } finally {
      setBusyId(null);
    }
  }

  async function submitPass(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = extractToken(passCode);
    if (!token) {
      setPassError('Paste a guest pass code or link first.');
      return;
    }
    setPassError('');
    setPassBusy(true);
    try {
      const response = await fetch('/api/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, guestToken: token })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'That pass could not be found.');
      const id = payload.guest?.id as string | undefined;
      const checkedInAt = (payload.checkedInAt as string | undefined) ?? new Date().toISOString();
      if (id) applyCheckin(id, checkedInAt);
      setPassCode('');
      if (payload.already) {
        toast.info(`${payload.guest?.name ?? 'This guest'} was already checked in.`);
      } else {
        toast.success(`${payload.guest?.name ?? 'Guest'} is in.`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'That pass could not be found.';
      setPassError(message);
      toast.error(message);
    } finally {
      setPassBusy(false);
    }
  }

  return (
    <div className="pb-16">
      <div className="print:hidden">
        <PageHeader
          eyebrow="Door desk"
          title="Check-in"
          description="Search a name, tap once, and the guest is in. Works beautifully on the phone at the door and on the laptop at the desk."
          actions={
            <>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print roster
              </Button>
              <ButtonLink href={`/dashboard/events/${eventId}/guests`} variant="outline">
                <Users className="h-3.5 w-3.5" /> Guest list
              </ButtonLink>
            </>
          }
        />

        <div className="space-y-5 px-4 py-6 md:px-7">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Arrived"
              value={checkedIn.length}
              detail={`of ${expected.length || guests.length} expected households`}
              icon={<UserCheck className="h-4 w-4" />}
              tone="sage"
            />
            <StatCard
              label="Still awaited"
              value={Math.max((expected.length || guests.length) - checkedIn.length, 0)}
              detail="Guests we are holding a seat for"
              icon={<Clock3 className="h-4 w-4" />}
            />
            <StatCard
              label="Seats filled"
              value={headcount}
              detail="Including plus-ones on checked-in passes"
              icon={<Users className="h-4 w-4" />}
              tone="marigold"
            />
            <StatCard
              label="Invited total"
              value={guests.length}
              detail="Households on the guest list"
              icon={<Ticket className="h-4 w-4" />}
              tone="ink"
            />
          </div>

          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-3">
              <div className="sticky top-[60px] z-20 border border-line bg-paper-light/95 p-3 shadow-sm backdrop-blur md:top-[64px] md:p-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search a name, phone or group…"
                    className="input h-12 min-h-0 pl-10 pr-12 text-[15px]"
                    aria-label="Search guests"
                  />
                  {query ? (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="absolute right-3 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center text-ink-faint hover:text-ink"
                      aria-label="Clear search"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  ) : (
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2">
                      <ScanLine className="h-4 w-4 text-ink-faint/60" />
                    </span>
                  )}
                </div>

                <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="no-scrollbar -mx-0.5 flex gap-1 overflow-x-auto">
                    {FILTERS.map((item) => (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setFilter(item.value)}
                        data-active={filter === item.value}
                        className={cn(
                          'shrink-0 border px-3 py-2 font-mono text-[8px] uppercase tracking-[0.12em] transition-colors',
                          filter === item.value
                            ? 'border-ink bg-ink text-paper-light'
                            : 'border-line bg-paper text-ink-faint hover:border-ink/40 hover:text-ink'
                        )}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <select
                    value={side}
                    onChange={(event) => setSide(event.target.value as (typeof SIDES)[number]['value'])}
                    className="input h-9 min-h-0 w-full py-0 font-mono text-[9px] uppercase tracking-[0.08em] sm:w-auto"
                    aria-label="Filter by side"
                  >
                    {SIDES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-3 flex items-center justify-between gap-3">
                  <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">
                    {filtered.length} {filtered.length === 1 ? 'guest' : 'guests'} shown
                  </p>
                  <div className="flex items-center gap-2">
                    <div className="h-1 w-24 overflow-hidden bg-paper-deep">
                      <div className="h-full bg-sage" style={{ width: `${arrivedPercent}%` }} />
                    </div>
                    <span className="font-mono text-[8px] tabular-nums text-ink-faint">{arrivedPercent}%</span>
                  </div>
                </div>
              </div>

              <div className="border border-line bg-paper-light">
                {filtered.length ? (
                  <ul className="divide-y divide-line">
                    {filtered.map((guest) => (
                      <li
                        key={guest.id}
                        className={cn(
                          'flex flex-col gap-3 px-4 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between md:px-5',
                          guest.checkedInAt ? 'bg-sage/[0.045]' : 'hover:bg-ink/[0.02]'
                        )}
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            className={cn(
                              'relative grid h-10 w-10 shrink-0 place-items-center rounded-full font-mono text-[11px]',
                              guest.checkedInAt
                                ? 'bg-sage text-white'
                                : 'bg-paper-deep text-ink-soft'
                            )}
                          >
                            {guest.checkedInAt ? (
                              <Check className="h-4 w-4" />
                            ) : (
                              initials(guest.name)
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <p className="font-display text-[18px] leading-tight tracking-[-0.025em]">
                                {guest.name}
                              </p>
                              {guest.checkedInAt ? (
                                <span className="inline-flex items-center gap-1 bg-sage/15 px-1.5 py-0.5 font-mono text-[7px] uppercase tracking-[0.1em] text-[#53604A]">
                                  In · {clockTime(guest.checkedInAt)}
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[8px] uppercase tracking-[0.08em] text-ink-faint">
                              <span>{partyLabel(guest)}</span>
                              {guest.phone ? (
                                <>
                                  <span aria-hidden>·</span>
                                  <span>{formatPhone(guest.phone)}</span>
                                </>
                              ) : null}
                              {guest.groupName ? (
                                <>
                                  <span aria-hidden>·</span>
                                  <span>{guest.groupName}</span>
                                </>
                              ) : null}
                            </p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {guest.mealPreference ? (
                                <span className="inline-flex items-center gap-1 border border-line px-1.5 py-0.5 font-mono text-[7px] uppercase tracking-[0.08em] text-ink-faint">
                                  <UtensilsCrossed className="h-2.5 w-2.5" /> {guest.mealPreference}
                                </span>
                              ) : null}
                              {guest.rsvpResponse && guest.rsvpResponse !== 'ATTENDING' ? (
                                <span className="border border-marigold/40 bg-marigold/10 px-1.5 py-0.5 font-mono text-[7px] uppercase tracking-[0.08em] text-[#8A5B16]">
                                  RSVP {guest.rsvpResponse.toLowerCase()}
                                </span>
                              ) : null}
                              {guest.plusOnesAllowed > 0 ? (
                                <span className="border border-line px-1.5 py-0.5 font-mono text-[7px] uppercase tracking-[0.08em] text-ink-faint">
                                  +{guest.plusOnesAllowed} allowed
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2 pl-[52px] sm:pl-0">
                          {guest.checkedInAt ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-10 min-h-0"
                              onClick={() => undo(guest)}
                              loading={busyId === guest.id}
                            >
                              <RotateCcw className="h-3.5 w-3.5" /> Undo
                            </Button>
                          ) : (
                            <Button
                              variant="vermilion"
                              size="sm"
                              className="h-11 min-h-0 w-full px-5 sm:w-auto"
                              onClick={() => checkIn(guest)}
                              loading={busyId === guest.id}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Check in
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="px-6 py-14 text-center">
                    <span className="mx-auto grid h-11 w-11 place-items-center border border-line text-ink-faint">
                      <Search className="h-4 w-4" />
                    </span>
                    <h3 className="mt-4 font-display text-2xl tracking-[-0.03em]">
                      {guests.length === 0 ? 'No guests on this list yet' : 'No one matches that search'}
                    </h3>
                    <p className="mx-auto mt-2 max-w-sm text-[11.5px] leading-relaxed text-ink-faint">
                      {guests.length === 0
                        ? 'Add guests from the guest list and they will appear here for the door team.'
                        : 'Try a different spelling, a phone number, or clear the filters.'}
                    </p>
                    <div className="mt-4 flex justify-center gap-2">
                      {query ? (
                        <Button variant="outline" size="sm" onClick={() => setQuery('')}>
                          Clear search
                        </Button>
                      ) : null}
                      <Button variant="outline" size="sm" onClick={() => setFilter('ALL')}>
                        Show everyone
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <p className="px-1 font-mono text-[8px] uppercase leading-relaxed tracking-[0.1em] text-ink-faint">
                Check-ins sync to this event only. Undo is always available if someone arrives by mistake.
              </p>
            </div>

            <aside className="space-y-4 xl:sticky xl:top-[76px]">
              <Panel eyebrow="Fast lane" title="Check in by pass code">
                <p className="text-[11px] leading-relaxed text-ink-faint">
                  Open the pass link from the guest, or paste the pass code below.
                </p>
                <form onSubmit={submitPass} className="mt-3.5 space-y-2.5">
                  <div className="relative">
                    <ClipboardPaste className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
                    <input
                      value={passCode}
                      onChange={(event) => {
                        setPassCode(event.target.value);
                        if (passError) setPassError('');
                      }}
                      placeholder="Paste pass code or link"
                      className="input min-h-11 py-2.5 pl-9 font-mono text-[11px]"
                      aria-label="Guest pass code"
                    />
                  </div>
                  {passError ? <p className="text-[10px] leading-relaxed text-vermilion">{passError}</p> : null}
                  <Button type="submit" variant="solid" className="w-full" loading={passBusy}>
                    <Ticket className="h-3.5 w-3.5" /> Check in pass
                  </Button>
                </form>
                <div className="mt-4 border-t border-line pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-[7px] uppercase tracking-[0.13em] text-ink-faint">Door progress</p>
                    <p className="font-mono text-[8px] tabular-nums text-ink-soft">{arrivedPercent}%</p>
                  </div>
                  <ProgressBar value={arrivedPercent} className="mt-2" />
                  <p className="mt-2 text-[10px] leading-relaxed text-ink-faint">
                    {checkedIn.length} arrived · {Math.max((expected.length || guests.length) - checkedIn.length, 0)} still expected
                  </p>
                </div>
              </Panel>

              <Panel eyebrow="Latest" title="Recently arrived">
                {recent.length ? (
                  <ul className="space-y-3">
                    {recent.map((guest) => (
                      <li key={guest.id} className="flex items-center gap-2.5">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sage/15 font-mono text-[8px] text-[#53604A]">
                          {initials(guest.name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11.5px] leading-tight">{guest.name}</p>
                          <p className="mt-0.5 font-mono text-[7px] uppercase tracking-[0.09em] text-ink-faint">
                            {clockTime(guest.checkedInAt)}
                            {guest.checkedInBy ? ` · ${guest.checkedInBy}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => undo(guest)}
                          className="font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint underline underline-offset-2 transition-colors hover:text-vermilion"
                        >
                          Undo
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="py-4 text-center">
                    <span className="mx-auto grid h-10 w-10 place-items-center border border-line text-ink-faint">
                      <UserCheck className="h-4 w-4" />
                    </span>
                    <p className="mt-3 font-display text-lg leading-tight">The door is quiet</p>
                    <p className="mt-1 text-[10.5px] leading-relaxed text-ink-faint">
                      The first arrival will appear here with the exact time.
                    </p>
                  </div>
                )}
              </Panel>

              <div className="border border-line bg-paper-deep/40 px-4 py-3.5">
                <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-ink-faint">On duty</p>
                <p className="mt-1.5 text-[11.5px]">{staffName}</p>
                <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.08em] text-ink-faint">
                  {eventMeta}
                  {venue ? ` · ${venue}` : ''}
                </p>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <div className="print-roster hidden print:block">
        <div className="mb-7 flex items-start justify-between gap-8 border-b-2 border-ink pb-5">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.2em]">Katha · Door roster</p>
            <h1 className="mt-2 font-display text-4xl leading-none tracking-[-0.04em]">{eventTitle}</h1>
            <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em]">
              {eventMeta}
              {venue ? ` · ${venue}` : ''}
            </p>
          </div>
          <div className="text-right font-mono text-[8px] uppercase leading-relaxed tracking-[0.1em]">
            <p>{checkedIn.length} of {guests.length} checked in</p>
            <p>Printed {new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date())}</p>
          </div>
        </div>

        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-ink/40">
              <th className="w-8 py-2 font-mono text-[8px] uppercase tracking-[0.1em]">✓</th>
              <th className="py-2 font-mono text-[8px] uppercase tracking-[0.1em]">Guest</th>
              <th className="py-2 font-mono text-[8px] uppercase tracking-[0.1em]">Party</th>
              <th className="py-2 font-mono text-[8px] uppercase tracking-[0.1em]">Phone</th>
              <th className="py-2 font-mono text-[8px] uppercase tracking-[0.1em]">Group / side</th>
              <th className="py-2 font-mono text-[8px] uppercase tracking-[0.1em]">Time</th>
            </tr>
          </thead>
          <tbody>
            {[...guests]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((guest) => (
                <tr key={guest.id} className="break-inside-avoid border-b border-ink/15">
                  <td className="py-2.5 font-mono text-[12px]">{guest.checkedInAt ? '✓' : '□'}</td>
                  <td className="py-2.5 pr-3 text-[12px] font-medium">{guest.name}</td>
                  <td className="py-2.5 pr-3 text-[11px]">{partyLabel(guest)}</td>
                  <td className="py-2.5 pr-3 font-mono text-[10px]">{guest.phone ? formatPhone(guest.phone) : '—'}</td>
                  <td className="py-2.5 pr-3 text-[10px]">
                    {[guest.groupName, guest.side?.toLowerCase()].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="py-2.5 font-mono text-[10px]">{clockTime(guest.checkedInAt) || '—'}</td>
                </tr>
              ))}
          </tbody>
        </table>
        <p className="mt-6 font-mono text-[8px] uppercase tracking-[0.1em] text-ink-faint">
          Katha · Every celebration has a story.
        </p>
      </div>
    </div>
  );
}
