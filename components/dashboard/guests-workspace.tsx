'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  Loader2,
  MessageCircle,
  Pencil,
  QrCode,
  Search,
  Send,
  Square,
  Trash2,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Label, FieldError, FieldHint } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import type { GuestRow } from '@/lib/guest-types';
import {
  GUEST_SIDES,
  GUEST_STATUSES,
  GUEST_SIDE_LABELS,
  formatPhone,
  guestStatusLabel
} from '@/lib/guest-types';
import { cn, initials, percent, toCsv } from '@/lib/utils';

type GuestForm = {
  name: string;
  phone: string;
  email: string;
  groupName: string;
  side: string;
  plusOnesAllowed: number;
  mealPreference: string;
  notes: string;
  status: string;
};

const EMPTY_FORM: GuestForm = {
  name: '',
  phone: '',
  email: '',
  groupName: '',
  side: 'FRIENDS',
  plusOnesAllowed: 0,
  mealPreference: '',
  notes: '',
  status: 'PENDING'
};

type ResultRow = {
  guestId: string;
  guestName: string;
  status: string;
  shareUrl: string;
  error?: string;
};

export function GuestsWorkspace({
  eventId,
  eventTitle,
  shareSlug,
  guests: initialGuests,
  guestLimit,
  planName
}: {
  eventId: string;
  eventTitle: string;
  shareSlug: string;
  guests: GuestRow[];
  guestLimit: number;
  planName: string;
}) {
  const [guests, setGuests] = useState(initialGuests);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sideFilter, setSideFilter] = useState('ALL');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editGuest, setEditGuest] = useState<GuestRow | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [form, setForm] = useState<GuestForm>(EMPTY_FORM);
  const [editForm, setEditForm] = useState<GuestForm>(EMPTY_FORM);
  const [addError, setAddError] = useState<string | null>(null);
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);
  const [messageResults, setMessageResults] = useState<ResultRow[] | null>(null);
  const [messageDemo, setMessageDemo] = useState(false);

  const attendingGuests = guests
    .filter((guest) => (guest.rsvp?.response ?? guest.status) === 'ATTENDING')
    .reduce((sum, guest) => sum + (guest.rsvp?.attendees ?? 1), 0);
  const attendingHouseholds = guests.filter(
    (guest) => (guest.rsvp?.response ?? guest.status) === 'ATTENDING'
  ).length;
  const pending = guests.filter((guest) => ['PENDING', 'OPENED'].includes(guest.status) && !guest.rsvp).length;
  const declined = guests.filter((guest) => (guest.rsvp?.response ?? guest.status) === 'DECLINED').length;
  const checkedIn = guests.filter((guest) => Boolean(guest.checkedInAt)).length;
  const meals = guests.filter((guest) => (guest.rsvp?.response ?? guest.status) === 'ATTENDING' && (guest.rsvp?.mealPreference || guest.mealPreference));

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return guests.filter((guest) => {
      const response = guest.rsvp?.response ?? guest.status;
      const matchesQuery =
        !needle ||
        guest.name.toLowerCase().includes(needle) ||
        (guest.phone ?? '').toLowerCase().includes(needle) ||
        (guest.email ?? '').toLowerCase().includes(needle) ||
        (guest.groupName ?? '').toLowerCase().includes(needle);
      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'CHECKED_IN' ? Boolean(guest.checkedInAt) : response === statusFilter);
      const matchesSide = sideFilter === 'ALL' || guest.side === sideFilter;
      return matchesQuery && matchesStatus && matchesSide;
    });
  }, [guests, query, statusFilter, sideFilter]);

  const allVisibleSelected = filtered.length > 0 && filtered.every((guest) => selected.has(guest.id));

  const parsedImport = useMemo(() => {
    return importText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name = '', phone = '', groupName = '', plus = '0'] = line.split(/\t|,/).map((part) => part.trim());
        return {
          name,
          phone,
          groupName,
          plusOnesAllowed: Math.max(0, Math.min(8, Number(plus) || 0))
        };
      })
      .filter((guest) => guest.name.length >= 2)
      .slice(0, 300);
  }, [importText]);

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (allVisibleSelected) {
      setSelected((current) => {
        const next = new Set(current);
        filtered.forEach((guest) => next.delete(guest.id));
        return next;
      });
    } else {
      setSelected((current) => {
        const next = new Set(current);
        filtered.forEach((guest) => next.add(guest.id));
        return next;
      });
    }
  }

  function updateForm(key: keyof GuestForm, value: string | number) {
    setForm((current) => ({ ...current, [key]: value }));
    setAddError(null);
  }

  function updateEditForm(key: keyof GuestForm, value: string | number) {
    setEditForm((current) => ({ ...current, [key]: value }));
  }

  function openEdit(guest: GuestRow) {
    setEditGuest(guest);
    setEditForm({
      name: guest.name,
      phone: guest.phone ?? '',
      email: guest.email ?? '',
      groupName: guest.groupName ?? '',
      side: guest.side ?? 'FRIENDS',
      plusOnesAllowed: guest.plusOnesAllowed,
      mealPreference: guest.rsvp?.mealPreference ?? guest.mealPreference ?? '',
      notes: guest.notes ?? '',
      status: guest.rsvp?.response ?? guest.status
    });
  }

  async function addGuest() {
    if (form.name.trim().length < 2) {
      setAddError('Add the guest’s name.');
      return;
    }
    setBusy('add');
    setAddError(null);
    try {
      const response = await fetch(`/api/events/${eventId}/guests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guests: [
            {
              name: form.name.trim(),
              phone: form.phone.trim() || undefined,
              email: form.email.trim() || undefined,
              groupName: form.groupName.trim() || undefined,
              side: form.side,
              plusOnesAllowed: Number(form.plusOnesAllowed) || 0,
              invitedEvents: [],
              language: 'en'
            }
          ]
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not add the guest.');
      const created: GuestRow[] = payload.guests ?? [];
      setGuests((current) => [...created, ...current]);
      setAddOpen(false);
      setForm(EMPTY_FORM);
      toast.success(`${created[0]?.name ?? 'Guest'} added to the list`);
    } catch (error) {
      setAddError(error instanceof Error ? error.message : 'Could not add the guest.');
    } finally {
      setBusy(null);
    }
  }

  async function saveGuest() {
    if (!editGuest) return;
    if (editForm.name.trim().length < 2) return;
    setBusy('edit');
    try {
      const response = await fetch(`/api/events/${eventId}/guests/${editGuest.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editForm.name.trim(),
          phone: editForm.phone.trim() || null,
          email: editForm.email.trim() || null,
          groupName: editForm.groupName.trim() || null,
          side: editForm.side,
          status: editForm.status,
          plusOnesAllowed: Number(editForm.plusOnesAllowed) || 0,
          mealPreference: editForm.mealPreference.trim() || null,
          notes: editForm.notes.trim() || null
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not save the guest.');
      setGuests((current) =>
        current.map((guest) =>
          guest.id === editGuest.id
            ? {
                ...guest,
                ...payload.guest,
                passUrl: guest.passUrl,
                guestUrl: payload.guest?.guestUrl ?? guest.guestUrl
              }
            : guest
        )
      );
      setEditGuest(null);
      toast.success('Guest updated');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save the guest.');
    } finally {
      setBusy(null);
    }
  }

  async function removeGuest(guest: GuestRow) {
    if (!window.confirm(`Remove ${guest.name} from the guest list? Their RSVP and check-in will also be removed.`)) return;
    setBusy(`delete-${guest.id}`);
    try {
      const response = await fetch(`/api/events/${eventId}/guests/${guest.id}`, { method: 'DELETE' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not remove the guest.');
      setGuests((current) => current.filter((item) => item.id !== guest.id));
      setSelected((current) => {
        const next = new Set(current);
        next.delete(guest.id);
        return next;
      });
      setEditGuest(null);
      toast.success('Guest removed');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not remove the guest.');
    } finally {
      setBusy(null);
    }
  }

  async function importGuests() {
    if (!parsedImport.length) {
      toast.error('Add at least one guest name.');
      return;
    }
    setImporting(true);
    try {
      const response = await fetch(`/api/events/${eventId}/guests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guests: parsedImport.map((guest) => ({
            name: guest.name,
            phone: guest.phone || undefined,
            groupName: guest.groupName || undefined,
            side: 'FRIENDS',
            plusOnesAllowed: guest.plusOnesAllowed,
            invitedEvents: [],
            language: 'en'
          }))
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not import the guest list.');
      const created: GuestRow[] = payload.guests ?? [];
      setGuests((current) => [...created, ...current]);
      setImportOpen(false);
      setImportText('');
      toast.success(`${created.length} ${created.length === 1 ? 'guest' : 'guests'} added`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not import the guest list.');
    } finally {
      setImporting(false);
    }
  }

  async function sendInvites(ids: string[], label: string) {
    if (!ids.length) {
      toast.error('No guests to message.');
      return;
    }
    setBusy('send');
    try {
      const response = await fetch(`/api/events/${eventId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guestIds: ids.slice(0, 100) })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not prepare the messages.');
      const results: ResultRow[] = payload.results ?? [];
      setMessageResults(results);
      setMessageDemo(Boolean(payload.demo));
      if (payload.demo) {
        toast.message('Demo mode: messages are ready to open.');
      } else {
        toast.success(`${payload.sent ?? 0} ${payload.sent === 1 ? 'message' : 'messages'} sent`);
      }
      if (ids.length > 100) toast.message('Only the first 100 guests were included in this batch.');
      void label;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not prepare the messages.');
    } finally {
      setBusy(null);
    }
  }

  async function sendSingle(guest: GuestRow) {
    if (!guest.guestUrl) {
      toast.error('This guest link is not available.');
      return;
    }
    setBusy(`send-${guest.id}`);
    try {
      const response = await fetch(`/api/events/${eventId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guestIds: [guest.id] })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not prepare the message.');
      const first = payload.results?.[0];
      if (first?.shareUrl) window.open(first.shareUrl, '_blank', 'noopener,noreferrer');
      toast.success(payload.demo ? 'WhatsApp chat opened — press send there.' : 'Invitation sent');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not prepare the message.');
    } finally {
      setBusy(null);
    }
  }

  async function copyText(value: string, message = 'Copied') {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(message);
    } catch {
      toast.error('Could not copy. Select and copy manually.');
    }
  }

  function copySelectedLinks() {
    const links = guests
      .filter((guest) => selected.has(guest.id) && guest.guestUrl)
      .map((guest) => guest.guestUrl as string);
    if (!links.length) {
      toast.error('No personal links in the selection.');
      return;
    }
    void copyText(links.join('\n'), `${links.length} personal links copied`);
  }

  function exportCsv() {
    const rows = (selected.size ? guests.filter((guest) => selected.has(guest.id)) : guests).map((guest) => ({
      Name: guest.name,
      Phone: guest.phone ?? '',
      Email: guest.email ?? '',
      Group: guest.groupName ?? '',
      Side: guest.side ? GUEST_SIDE_LABELS[guest.side] ?? guest.side : '',
      Status: guestStatusLabel(guest.rsvp?.response ?? guest.status),
      Seats: guest.rsvp?.attendees ?? '',
      'Plus ones allowed': guest.plusOnesAllowed,
      Meal: guest.rsvp?.mealPreference ?? guest.mealPreference ?? '',
      'Checked in': guest.checkedInAt ? new Date(guest.checkedInAt).toLocaleString('en-IN') : '',
      'Personal link': guest.guestUrl ?? '',
      Notes: guest.notes ?? ''
    }));
    if (!rows.length) {
      toast.error('There is nothing to export.');
      return;
    }
    const blob = new Blob([`\ufeff${toCsv(rows)}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `katha-${eventTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-guests.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    toast.success('Guest list exported');
  }

  function sendPending() {
    const targets = guests
      .filter((guest) => !guest.rsvp && ['PENDING', 'OPENED'].includes(guest.status))
      .map((guest) => guest.id);
    if (!targets.length) {
      toast.message('Every guest has replied. Nothing to chase.');
      return;
    }
    if (!window.confirm(`Prepare WhatsApp invitations for ${Math.min(targets.length, 100)} guests who haven’t replied?`)) return;
    void sendInvites(targets, 'pending');
  }

  const selectedCount = selected.size;
  const planUsage = percent(guests.length, guestLimit);

  return (
    <div>
      <div className="border-b border-line px-4 py-5 md:px-7 md:py-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-vermilion">Guest Lens · {planName}</p>
            <h2 className="mt-2 font-display text-[clamp(1.8rem,3.4vw,2.8rem)] leading-[0.96] tracking-[-0.045em]">
              The guest list.
            </h2>
            <p className="mt-2 max-w-xl text-[12px] leading-relaxed text-ink-soft">
              Every guest gets a personal link that greets them by name. No codes to remember, no
              spreadsheet forwarded at midnight.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {shareSlug ? (
              <Link href={`/i/${shareSlug}`} target="_blank" className="btn btn-ghost btn-sm h-9 min-h-0">
                View invitation <ExternalLink className="h-3 w-3" />
              </Link>
            ) : null}
            <Button type="button" variant="outline" size="sm" className="h-9 min-h-0" onClick={() => setImportOpen(true)}>
              <FileUp className="h-3.5 w-3.5" /> Paste list
            </Button>
            <Button type="button" variant="outline" size="sm" className="h-9 min-h-0" onClick={exportCsv}>
              <Download className="h-3.5 w-3.5" /> Export
            </Button>
            <Button type="button" variant="vermilion" size="sm" className="h-9 min-h-0" onClick={() => setAddOpen(true)}>
              <UserPlus className="h-3.5 w-3.5" /> Add guest
            </Button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: 'Invited', value: guests.length, detail: `${guestLimit - guests.length} seats left on ${planName}` },
            { label: 'Attending', value: attendingGuests, detail: `${attendingHouseholds} households` },
            { label: 'Awaiting reply', value: pending, detail: 'A gentle nudge works' },
            { label: 'Declined', value: declined, detail: `${checkedIn} checked in so far` }
          ].map((stat) => (
            <div key={stat.label} className="border border-line bg-paper-light px-3.5 py-3">
              <p className="font-mono text-[7px] uppercase tracking-[0.13em] text-ink-faint">{stat.label}</p>
              <p className="mt-2 font-display text-2xl leading-none tabular-nums tracking-[-0.04em]">{stat.value}</p>
              <p className="mt-1.5 text-[8.5px] leading-snug text-ink-faint">{stat.detail}</p>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 border border-line bg-paper-light px-3.5 py-2.5">
          <p className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">
            {planName} · {guests.length} / {guestLimit} guests
          </p>
          <div className="h-1 min-w-[120px] flex-1 bg-paper-deep">
            <div className="h-full bg-vermilion" style={{ width: `${Math.min(100, planUsage)}%` }} />
          </div>
          {planUsage >= 80 ? (
            <Link
              href={`/dashboard/events/${eventId}/billing`}
              className="inline-flex items-center gap-1 font-mono text-[7px] uppercase tracking-[0.1em] text-vermilion"
            >
              {planUsage >= 100 ? 'Limit reached · upgrade' : 'Almost full · upgrade'} <ArrowUpRight className="h-2.5 w-2.5" />
            </Link>
          ) : (
            <span className="font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">{planUsage}% used</span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 border-b border-line px-4 py-3 md:flex-row md:items-center md:justify-between md:px-7">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-[280px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, phone, group…"
              aria-label="Search guests"
              className="input h-9 min-h-0 bg-paper pl-9 pr-3 text-[12px]"
            />
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1 sm:flex-none">
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="input h-9 min-h-0 w-full bg-paper py-0 pr-8 text-[11px] sm:w-[150px]"
              >
                <option value="ALL">All replies</option>
                {GUEST_STATUSES.map((status) => (
                  <option key={status.value} value={status.value}>{status.label}</option>
                ))}
                <option value="CHECKED_IN">Checked in</option>
              </select>
            </div>
            <div className="relative flex-1 sm:flex-none">
              <select
                aria-label="Filter by side"
                value={sideFilter}
                onChange={(event) => setSideFilter(event.target.value)}
                className="input h-9 min-h-0 w-full bg-paper py-0 pr-8 text-[11px] sm:w-[150px]"
              >
                <option value="ALL">All sides</option>
                {GUEST_SIDES.map((side) => (
                  <option key={side.value} value={side.value}>{side.label}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={sendPending}
            disabled={busy === 'send'}
            className="inline-flex h-8 items-center gap-1.5 border border-line bg-paper px-2.5 font-mono text-[7.5px] uppercase tracking-[0.1em] text-ink-soft transition-colors hover:border-ink/30 disabled:opacity-50"
          >
            {busy === 'send' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
            Nudge pending
          </button>
          <span className="font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">
            {filtered.length} shown
          </span>
        </div>
      </div>

      {selectedCount ? (
        <div className="sticky top-[60px] z-20 flex flex-wrap items-center gap-2 border-b border-ink bg-ink px-4 py-2.5 text-paper-light md:top-[64px] md:px-7">
          <button type="button" onClick={() => setSelected(new Set())} className="mr-1 grid h-5 w-5 place-items-center border border-paper/25" aria-label="Clear selection">
            <X className="h-3 w-3" />
          </button>
          <span className="font-mono text-[8px] uppercase tracking-[0.11em]">
            {selectedCount} selected
          </span>
          <span aria-hidden className="mx-1 h-3 w-px bg-paper/20" />
          <button type="button" onClick={() => void sendInvites(Array.from(selected), 'selected')} disabled={busy === 'send'} className="inline-flex items-center gap-1.5 px-2 py-1 font-mono text-[7.5px] uppercase tracking-[0.1em] text-paper/80 transition-colors hover:bg-paper/10 hover:text-paper">
            {busy === 'send' ? <Loader2 className="h-3 w-3 animate-spin" /> : <MessageCircle className="h-3 w-3" />} WhatsApp
          </button>
          <button type="button" onClick={copySelectedLinks} className="inline-flex items-center gap-1.5 px-2 py-1 font-mono text-[7.5px] uppercase tracking-[0.1em] text-paper/80 transition-colors hover:bg-paper/10 hover:text-paper">
            <Copy className="h-3 w-3" /> Copy links
          </button>
          <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 px-2 py-1 font-mono text-[7.5px] uppercase tracking-[0.1em] text-paper/80 transition-colors hover:bg-paper/10 hover:text-paper">
            <Download className="h-3 w-3" /> Export
          </button>
        </div>
      ) : null}

      <div className="px-4 py-4 md:px-7 md:py-5">
        {guests.length === 0 ? (
          <div className="flex min-h-[340px] flex-col items-center justify-center border border-dashed border-line bg-paper-light/60 px-6 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full border border-line text-vermilion">
              <Users className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-display text-2xl">A seat for everyone.</h3>
            <p className="mt-2 max-w-sm text-[12px] leading-relaxed text-ink-faint">
              Add guests one at a time or paste a whole list from your family group. Each one gets a
              private invitation link automatically.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => setAddOpen(true)} className="btn btn-vermilion btn-sm">Add a guest</button>
              <button type="button" onClick={() => setImportOpen(true)} className="btn btn-outline btn-sm">Paste a list</button>
            </div>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto border border-line bg-paper-light md:block">
              <table className="data-table w-full min-w-[840px]">
                <thead>
                  <tr>
                    <th className="w-10">
                      <button type="button" onClick={toggleAll} aria-label="Select all visible guests" className="text-ink-faint hover:text-ink">
                        {allVisibleSelected ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}
                      </button>
                    </th>
                    <th>Guest</th>
                    <th>Reply</th>
                    <th>Party</th>
                    <th>Meal</th>
                    <th>Invited</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((guest) => {
                    const response = guest.rsvp?.response ?? guest.status;
                    const isSelected = selected.has(guest.id);
                    return (
                      <tr key={guest.id} className={isSelected ? 'bg-paper-deep/40' : undefined}>
                        <td>
                          <button type="button" onClick={() => toggleSelected(guest.id)} aria-label={`Select ${guest.name}`} className="text-ink-faint hover:text-ink">
                            {isSelected ? <CheckSquare className="h-4 w-4 text-vermilion" /> : <Square className="h-4 w-4" />}
                          </button>
                        </td>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-paper-deep font-mono text-[9px] text-ink-soft">
                              {initials(guest.name)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[12px] font-medium leading-snug">{guest.name}</p>
                              <p className="mt-0.5 flex items-center gap-1.5 text-[9px] text-ink-faint">
                                {guest.groupName ? <span className="truncate">{guest.groupName}</span> : null}
                                {guest.groupName && guest.phone ? <span aria-hidden>·</span> : null}
                                {guest.phone ? <span className="font-mono">{formatPhone(guest.phone)}</span> : null}
                                {!guest.groupName && !guest.phone ? 'No contact details yet' : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="flex items-center gap-1.5">
                            <StatusBadge status={response} />
                            {guest.checkedInAt ? (
                              <span title={`Checked in ${new Date(guest.checkedInAt).toLocaleString('en-IN')}`} className="text-[#68785A]">
                                <QrCode className="h-3.5 w-3.5" />
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td>
                          <p className="text-[11px]">
                            {guest.rsvp?.attendees ?? (response === 'ATTENDING' ? 1 : '—')}
                            {guest.plusOnesAllowed ? <span className="text-ink-faint"> · +{guest.plusOnesAllowed}</span> : null}
                          </p>
                        </td>
                        <td>
                          <p className="max-w-[150px] truncate text-[10.5px] text-ink-soft">
                            {guest.rsvp?.mealPreference || guest.mealPreference || '—'}
                          </p>
                        </td>
                        <td>
                          <p className="font-mono text-[8px] uppercase tracking-[0.08em] text-ink-faint">
                            {new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(new Date(guest.createdAt))}
                          </p>
                          {guest.lastOpenedAt ? (
                            <p className="mt-0.5 text-[8px] text-ink-faint/80">opened</p>
                          ) : null}
                        </td>
                        <td>
                          <div className="flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              onClick={() => guest.guestUrl && copyText(guest.guestUrl, 'Personal invitation link copied')}
                              disabled={!guest.guestUrl}
                              className="grid h-8 w-8 place-items-center text-ink-faint transition-colors hover:bg-ink/[0.05] hover:text-ink disabled:opacity-30"
                              aria-label={`Copy invitation link for ${guest.name}`}
                              title="Copy personal link"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void sendSingle(guest)}
                              disabled={busy === `send-${guest.id}`}
                              className="grid h-8 w-8 place-items-center text-ink-faint transition-colors hover:bg-ink/[0.05] hover:text-ink disabled:opacity-30"
                              aria-label={`WhatsApp ${guest.name}`}
                              title="WhatsApp invitation"
                            >
                              {busy === `send-${guest.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageCircle className="h-3.5 w-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(guest)}
                              className="grid h-8 w-8 place-items-center text-ink-faint transition-colors hover:bg-ink/[0.05] hover:text-ink"
                              aria-label={`Edit ${guest.name}`}
                              title="Edit guest"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="space-y-2 md:hidden">
              {filtered.map((guest) => {
                const response = guest.rsvp?.response ?? guest.status;
                const isSelected = selected.has(guest.id);
                return (
                  <article key={guest.id} className={cn('border border-line bg-paper-light p-3.5', isSelected && 'border-vermilion/40 bg-vermilion/[0.03]')}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <button type="button" onClick={() => toggleSelected(guest.id)} aria-label={`Select ${guest.name}`} className="text-ink-faint">
                          {isSelected ? <CheckSquare className="h-4 w-4 text-vermilion" /> : <Square className="h-4 w-4" />}
                        </button>
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-paper-deep font-mono text-[9px] text-ink-soft">
                          {initials(guest.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-medium">{guest.name}</p>
                          <p className="mt-0.5 truncate text-[9px] text-ink-faint">
                            {[guest.groupName, guest.phone ? formatPhone(guest.phone) : null].filter(Boolean).join(' · ') || 'No contact details'}
                          </p>
                        </div>
                      </div>
                      <StatusBadge status={response} />
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-2.5">
                      <div>
                        <p className="font-mono text-[6.5px] uppercase tracking-[0.1em] text-ink-faint">Party</p>
                        <p className="mt-0.5 text-[10.5px]">{guest.rsvp?.attendees ?? (response === 'ATTENDING' ? 1 : '—')}{guest.plusOnesAllowed ? ` · +${guest.plusOnesAllowed}` : ''}</p>
                      </div>
                      <div>
                        <p className="font-mono text-[6.5px] uppercase tracking-[0.1em] text-ink-faint">Meal</p>
                        <p className="mt-0.5 truncate text-[10.5px]">{guest.rsvp?.mealPreference || guest.mealPreference || '—'}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-[6.5px] uppercase tracking-[0.1em] text-ink-faint">Checked in</p>
                        <p className="mt-0.5 text-[10.5px]">{guest.checkedInAt ? 'Yes' : '—'}</p>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="flex gap-1">
                        <button type="button" onClick={() => guest.guestUrl && copyText(guest.guestUrl, 'Personal link copied')} className="inline-flex h-8 items-center gap-1 border border-line px-2 font-mono text-[7px] uppercase tracking-[0.08em] text-ink-soft">
                          <Copy className="h-3 w-3" /> Link
                        </button>
                        <button type="button" onClick={() => void sendSingle(guest)} className="inline-flex h-8 items-center gap-1 border border-line px-2 font-mono text-[7px] uppercase tracking-[0.08em] text-[#53604a]">
                          <MessageCircle className="h-3 w-3" /> WhatsApp
                        </button>
                      </div>
                      <button type="button" onClick={() => openEdit(guest)} className="inline-flex h-8 items-center gap-1 px-2 font-mono text-[7px] uppercase tracking-[0.08em] text-vermilion">
                        Edit <ArrowUpRight className="h-3 w-3" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {!filtered.length ? (
              <div className="border border-line bg-paper-light px-6 py-12 text-center">
                <Search className="mx-auto h-5 w-5 text-ink-faint" />
                <h3 className="mt-3 font-display text-xl">No guests in this view.</h3>
                <p className="mt-1.5 text-[11px] text-ink-faint">Try another search or clear the filters.</p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setStatusFilter('ALL');
                    setSideFilter('ALL');
                  }}
                  className="btn btn-outline btn-sm mt-4"
                >
                  Clear filters
                </button>
              </div>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">
              <span>{filtered.length} of {guests.length} guests shown</span>
              <span>{meals.length} meal preferences · {checkedIn} checked in</span>
            </div>
          </>
        )}
      </div>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} title="Add a guest" description="One person or household. They’ll get a personal invitation link.">
        <div className="space-y-4">
          <div>
            <Label htmlFor="add-name">Name *</Label>
            <input
              id="add-name"
              value={form.name}
              onChange={(event) => updateForm('name', event.target.value)}
              placeholder="Rohan Mehta"
              className="input"
              autoFocus
            />
            <FieldError>{addError}</FieldError>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="add-phone" hint="For WhatsApp">Phone</Label>
              <input
                id="add-phone"
                value={form.phone}
                onChange={(event) => updateForm('phone', event.target.value)}
                placeholder="+91 98200 45678"
                className="input"
                inputMode="tel"
              />
            </div>
            <div>
              <Label htmlFor="add-email" hint="Optional">Email</Label>
              <input
                id="add-email"
                type="email"
                value={form.email}
                onChange={(event) => updateForm('email', event.target.value)}
                placeholder="rohan@example.com"
                className="input"
              />
            </div>
            <div>
              <Label htmlFor="add-group" hint="Optional">Group</Label>
              <input
                id="add-group"
                value={form.groupName}
                onChange={(event) => updateForm('groupName', event.target.value)}
                placeholder="The Bombay gang"
                className="input"
              />
            </div>
            <div>
              <Label htmlFor="add-side">Side</Label>
              <select
                id="add-side"
                value={form.side}
                onChange={(event) => updateForm('side', event.target.value)}
                className="input"
              >
                {GUEST_SIDES.map((side) => (
                  <option key={side.value} value={side.value}>{side.label}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="add-plus" hint="How many extra people can they bring?">Plus ones allowed</Label>
              <select
                id="add-plus"
                value={form.plusOnesAllowed}
                onChange={(event) => updateForm('plusOnesAllowed', Number(event.target.value))}
                className="input"
              >
                {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((value) => (
                  <option key={value} value={value}>{value === 0 ? 'Just them' : `Up to ${value}`}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="ghost" size="sm" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="button" variant="vermilion" size="sm" onClick={addGuest} loading={busy === 'add'}>Add guest</Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={importOpen} onClose={() => setImportOpen(false)} title="Paste a guest list" description="One guest per line. Separate name, phone, group and plus-ones with commas." size="lg">
        <div className="space-y-4">
          <div className="border border-line bg-paper px-3 py-2 font-mono text-[9px] leading-relaxed text-ink-faint">
            Rohan Mehta, +91 98200 45678, The Bombay gang, 1<br />
            Ananya Iyer, +91 98450 11223, Meher’s cousins, 0
          </div>
          <div>
            <Label htmlFor="import-text" hint={`${parsedImport.length} guests recognised`}>The list</Label>
            <textarea
              id="import-text"
              value={importText}
              onChange={(event) => setImportText(event.target.value)}
              rows={9}
              placeholder={'Rohan Mehta, +91 98200 45678, The Bombay gang, 1\nAnanya Iyer, +91 98450 11223, Meher’s cousins, 0'}
              className="input font-mono text-[12px]"
            />
            <FieldHint>Max 300 guests per import. Phone, group and plus-ones are optional.</FieldHint>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
            <p className="font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">
              {guests.length + parsedImport.length > guestLimit
                ? `${guests.length + parsedImport.length} would exceed the ${guestLimit}-guest limit`
                : `${guestLimit - guests.length - parsedImport.length} seats left after import`}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setImportOpen(false)}>Cancel</Button>
              <Button type="button" variant="vermilion" size="sm" onClick={importGuests} loading={importing} disabled={!parsedImport.length}>
                Import {parsedImport.length || ''}
              </Button>
            </div>
          </div>
        </div>
      </Dialog>

      <Dialog open={Boolean(editGuest)} onClose={() => setEditGuest(null)} title="Edit guest" description={editGuest ? `${editGuest.name} · personal guest record` : undefined} size="lg">
        {editGuest ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="edit-name">Name</Label>
                <input id="edit-name" value={editForm.name} onChange={(event) => updateEditForm('name', event.target.value)} className="input" />
              </div>
              <div>
                <Label htmlFor="edit-phone">Phone</Label>
                <input id="edit-phone" value={editForm.phone} onChange={(event) => updateEditForm('phone', event.target.value)} className="input" inputMode="tel" />
              </div>
              <div>
                <Label htmlFor="edit-email">Email</Label>
                <input id="edit-email" type="email" value={editForm.email} onChange={(event) => updateEditForm('email', event.target.value)} className="input" />
              </div>
              <div>
                <Label htmlFor="edit-group">Group</Label>
                <input id="edit-group" value={editForm.groupName} onChange={(event) => updateEditForm('groupName', event.target.value)} className="input" />
              </div>
              <div>
                <Label htmlFor="edit-side">Side</Label>
                <select id="edit-side" value={editForm.side} onChange={(event) => updateEditForm('side', event.target.value)} className="input">
                  {GUEST_SIDES.map((side) => (
                    <option key={side.value} value={side.value}>{side.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="edit-status">Status</Label>
                <select id="edit-status" value={editForm.status} onChange={(event) => updateEditForm('status', event.target.value)} className="input">
                  {GUEST_STATUSES.map((status) => (
                    <option key={status.value} value={status.value}>{status.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="edit-plus">Plus ones allowed</Label>
                <select id="edit-plus" value={editForm.plusOnesAllowed} onChange={(event) => updateEditForm('plusOnesAllowed', Number(event.target.value))} className="input">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((value) => (
                    <option key={value} value={value}>{value === 0 ? 'Just them' : `Up to ${value}`}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="edit-meal">Meal preference</Label>
                <input id="edit-meal" value={editForm.mealPreference} onChange={(event) => updateEditForm('mealPreference', event.target.value)} placeholder="Jain / Vegan / Non-vegetarian" className="input" />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="edit-notes">Private notes</Label>
                <textarea id="edit-notes" value={editForm.notes} onChange={(event) => updateEditForm('notes', event.target.value)} rows={3} className="input" placeholder="Prefers a quiet corner; arriving late." />
              </div>
            </div>

            <div className="grid gap-2 border-t border-line pt-4 sm:grid-cols-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => editGuest.guestUrl && copyText(editGuest.guestUrl, 'Personal link copied')}
                  className="inline-flex h-8 items-center gap-1.5 border border-line px-2.5 font-mono text-[7.5px] uppercase tracking-[0.1em] text-ink-soft"
                >
                  <Copy className="h-3 w-3" /> Personal link
                </button>
                <Link href={editGuest.passUrl ?? '#'} target="_blank" className="inline-flex h-8 items-center gap-1.5 border border-line px-2.5 font-mono text-[7.5px] uppercase tracking-[0.1em] text-ink-soft">
                  <QrCode className="h-3 w-3" /> Guest pass
                </Link>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void removeGuest(editGuest)}
                  disabled={busy === `delete-${editGuest.id}`}
                  className="inline-flex h-8 items-center gap-1.5 px-2.5 font-mono text-[7.5px] uppercase tracking-[0.1em] text-vermilion disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" /> Remove
                </button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setEditGuest(null)}>Cancel</Button>
                <Button type="button" variant="vermilion" size="sm" onClick={saveGuest} loading={busy === 'edit'}>Save guest</Button>
              </div>
            </div>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(messageResults)}
        onClose={() => setMessageResults(null)}
        title={messageDemo ? 'Messages ready to send' : 'Invitations sent'}
        description={
          messageDemo
            ? 'WhatsApp is not connected in this demo, so each chat is ready for you to open and press send.'
            : 'Your WhatsApp invitations are on their way.'
        }
        size="lg"
      >
        <div className="space-y-2">
          {(messageResults ?? []).map((result) => (
            <div key={result.guestId} className="flex items-center justify-between gap-3 border border-line px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className={cn('h-2 w-2 shrink-0 rounded-full', result.status === 'FAILED' ? 'bg-vermilion' : 'bg-sage')} />
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-medium">{result.guestName}</p>
                  <p className="font-mono text-[7px] uppercase tracking-[0.09em] text-ink-faint">
                    {result.status === 'FAILED' ? result.error ?? 'Failed' : result.status === 'SENT' ? 'Sent' : 'Ready'}
                  </p>
                </div>
              </div>
              {result.shareUrl ? (
                <a
                  href={result.shareUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-7 shrink-0 items-center gap-1.5 border border-line px-2 font-mono text-[7px] uppercase tracking-[0.09em] text-ink-soft transition-colors hover:border-ink/30"
                >
                  Open <ExternalLink className="h-2.5 w-2.5" />
                </a>
              ) : null}
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
          <p className="max-w-md font-mono text-[7px] uppercase leading-relaxed tracking-[0.1em] text-ink-faint">
            {messageDemo ? 'Connect WhatsApp Cloud API in .env to send automatically.' : 'Delivery receipts are logged against each guest.'}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => copyText((messageResults ?? []).map((result) => result.shareUrl).filter(Boolean).join('\n'), 'Share links copied')}
              className="btn btn-outline btn-sm h-8 min-h-0"
            >
              <Copy className="h-3 w-3" /> Copy links
            </button>
            <Button type="button" variant="vermilion" size="sm" className="h-8 min-h-0" onClick={() => setMessageResults(null)}>
              Done
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
