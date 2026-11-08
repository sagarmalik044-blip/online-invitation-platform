'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Archive,
  ArrowUpRight,
  ExternalLink,
  Save,
  Sparkles,
  Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { CopyButton } from '@/components/ui/copy-button';
import { Dialog } from '@/components/ui/dialog';
import { FieldError, FieldHint, Label } from '@/components/ui/field';
import { PageHeader } from '@/components/dashboard/page-header';
import { Panel } from '@/components/dashboard/panel';
import { StatusBadge } from '@/components/ui/badge';
import { EVENT_TYPES } from '@/lib/templates';
import { zonedDateTimeToIso } from '@/lib/format';
import { cn } from '@/lib/utils';

const TIMEZONES = [
  { value: 'Asia/Kolkata', label: 'India · IST' },
  { value: 'Asia/Dubai', label: 'Dubai · GST' },
  { value: 'Asia/Singapore', label: 'Singapore · SGT' },
  { value: 'Asia/Tokyo', label: 'Tokyo · JST' },
  { value: 'Europe/London', label: 'London · GMT/BST' },
  { value: 'Europe/Paris', label: 'Paris · CET' },
  { value: 'America/New_York', label: 'New York · ET' },
  { value: 'America/Los_Angeles', label: 'Los Angeles · PT' },
  { value: 'Australia/Sydney', label: 'Sydney · AEST' },
  { value: 'UTC', label: 'UTC' }
];

type EventForm = {
  title: string;
  type: string;
  tagline: string;
  hosts: string;
  story: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  venueName: string;
  address: string;
  city: string;
  mapUrl: string;
  language: string;
  allowRsvp: boolean;
  allowWishes: boolean;
  allowGifts: boolean;
  rsvpDeadline: string;
};

function Toggle({
  checked,
  onChange,
  label,
  description
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-4 last:border-b-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-[12px] font-medium">{label}</p>
        <p className="mt-1 text-[10.5px] leading-relaxed text-ink-faint">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-colors',
          checked ? 'border-vermilion bg-vermilion' : 'border-line bg-paper-deep'
        )}
      >
        <span
          className={cn(
            'absolute top-[3px] h-[18px] w-[18px] rounded-full bg-paper-light shadow-sm transition-transform',
            checked ? 'translate-x-[23px]' : 'translate-x-[3px]'
          )}
        />
      </button>
    </div>
  );
}

export function EventSettings({
  eventId,
  shareSlug,
  published,
  templateName,
  planName,
  guestLimit,
  guestCount,
  event,
  initial
}: {
  eventId: string;
  shareSlug: string;
  published: boolean;
  templateName: string;
  planName: string;
  guestLimit: number;
  guestCount: number;
  event: {
    title: string;
    status: string;
    inviteUrl: string;
    startsAtLabel: string;
  };
  initial: EventForm;
}) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [baseline, setBaseline] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [dangerBusy, setDangerBusy] = useState(false);

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(baseline), [form, baseline]);

  function update<K extends keyof EventForm>(key: K, value: EventForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
  }

  function validate() {
    const errors: Record<string, string[]> = {};
    if (form.title.trim().length < 2) errors.title = ['Give your event a name of at least 2 characters.'];
    const startsAt = zonedDateTimeToIso(form.startsAt, form.timezone);
    if (!startsAt) errors.startsAt = ['Choose a valid date and time.'];
    const endsAt = form.endsAt ? zonedDateTimeToIso(form.endsAt, form.timezone) : null;
    if (form.endsAt && !endsAt) errors.endsAt = ['Choose a valid end date and time.'];
    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      errors.endsAt = ['The end time must be after the start time.'];
    }
    if (form.mapUrl.trim() && !/^https?:\/\//i.test(form.mapUrl.trim())) {
      errors.mapUrl = ['Use a full link starting with https://'];
    }
    setFieldErrors(errors);
    return { errors, startsAt, endsAt };
  }

  async function save() {
    if (saving) return;
    const { errors, startsAt, endsAt } = validate();
    if (Object.keys(errors).length) {
      toast.error('Please check the highlighted fields.');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(`/api/events/${eventId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title.trim(),
          type: form.type,
          tagline: form.tagline.trim() || null,
          hosts: form.hosts
            .split(',')
            .map((host) => host.trim())
            .filter(Boolean)
            .slice(0, 6),
          story: form.story.trim() || null,
          startsAt,
          endsAt,
          timezone: form.timezone,
          venueName: form.venueName.trim() || null,
          address: form.address.trim() || null,
          city: form.city.trim() || null,
          mapUrl: form.mapUrl.trim() || null,
          language: form.language,
          invitation: {
            allowRsvp: form.allowRsvp,
            allowWishes: form.allowWishes,
            allowGifts: form.allowGifts,
            rsvpDeadline: form.rsvpDeadline
              ? zonedDateTimeToIso(`${form.rsvpDeadline}T23:59`, form.timezone)
              : null
          }
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (payload?.details) setFieldErrors(payload.details);
        throw new Error(payload?.error || 'Could not save the event settings.');
      }
      setBaseline(form);
      router.refresh();
      toast.success('Event settings saved.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save the event settings.');
    } finally {
      setSaving(false);
    }
  }

  async function archiveEvent() {
    setDangerBusy(true);
    try {
      const response = await fetch(`/api/events/${eventId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'ARCHIVED' })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not archive the event.');
      setArchiveOpen(false);
      router.refresh();
      toast.success('Event archived.', {
        description: 'The invitation is no longer live. You can restore it any time.'
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not archive the event.');
    } finally {
      setDangerBusy(false);
    }
  }

  async function restoreEvent() {
    setDangerBusy(true);
    try {
      const response = await fetch(`/api/events/${eventId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'DRAFT' })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not restore the event.');
      router.refresh();
      toast.success('Event restored as a draft.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not restore the event.');
    } finally {
      setDangerBusy(false);
    }
  }

  async function deleteEvent() {
    if (deleteConfirm.trim() !== event.title.trim()) return;
    setDangerBusy(true);
    try {
      const response = await fetch(`/api/events/${eventId}`, { method: 'DELETE' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not delete the event.');
      toast.success('Event deleted.');
      router.push('/dashboard/events');
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete the event.');
      setDangerBusy(false);
    }
  }

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Event settings"
        title="The details behind the invite"
        description="Dates, venue, guest controls and the practical bits. Your design and story live in the studio."
        actions={
          <>
            {event.status === 'ARCHIVED' ? (
              <Button variant="outline" onClick={restoreEvent} loading={dangerBusy}>
                <Archive className="h-3.5 w-3.5" /> Restore event
              </Button>
            ) : null}
            <ButtonLink href={`/studio/${eventId}`} variant="outline">
              <Sparkles className="h-3.5 w-3.5" /> Open studio
            </ButtonLink>
            <Button variant="vermilion" onClick={save} loading={saving} disabled={!dirty}>
              <Save className="h-3.5 w-3.5" /> Save changes
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-5 px-4 py-6 md:px-7 lg:grid-cols-[minmax(0,1fr)_320px]">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
          className="space-y-5"
        >
          <Panel eyebrow="01 · The basics" title="Name, occasion & host">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="event-title">Event name</Label>
                <input
                  id="event-title"
                  value={form.title}
                  onChange={(event) => update('title', event.target.value)}
                  className="input"
                  required
                />
                <FieldError>{fieldErrors.title?.[0]}</FieldError>
              </div>
              <div>
                <Label htmlFor="event-type">Occasion</Label>
                <select
                  id="event-type"
                  value={form.type}
                  onChange={(event) => update('type', event.target.value)}
                  className="input"
                >
                  {EVENT_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                  <option value="OTHER">Other celebration</option>
                </select>
              </div>
              <div>
                <Label htmlFor="event-language">Invitation language</Label>
                <select
                  id="event-language"
                  value={form.language}
                  onChange={(event) => update('language', event.target.value)}
                  className="input"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi · हिन्दी</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="event-tagline" hint={`${form.tagline.length}/140`}>
                  One-line promise
                </Label>
                <input
                  id="event-tagline"
                  value={form.tagline}
                  onChange={(event) => update('tagline', event.target.value.slice(0, 140))}
                  className="input"
                  placeholder="A garden wedding at golden hour, with everyone we love."
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="event-hosts" hint="Separate names with commas">
                  Hosted by
                </Label>
                <input
                  id="event-hosts"
                  value={form.hosts}
                  onChange={(event) => update('hosts', event.target.value)}
                  className="input"
                  placeholder="Aarav Sharma, Meher Kapoor"
                />
                <FieldHint>These names appear in the invitation and on guest passes.</FieldHint>
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="event-story" hint={`${form.story.length}/4000`}>
                  The story
                </Label>
                <textarea
                  id="event-story"
                  value={form.story}
                  onChange={(event) => update('story', event.target.value.slice(0, 4000))}
                  className="input min-h-[130px] resize-y"
                  placeholder="The proposal, the family, the reason everyone is gathering…"
                />
                <FieldHint>A short, honest paragraph is more memorable than a long one.</FieldHint>
              </div>
            </div>
          </Panel>

          <Panel eyebrow="02 · When & where" title="The practical details">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="event-start">Starts</Label>
                <input
                  id="event-start"
                  type="datetime-local"
                  value={form.startsAt}
                  onChange={(event) => update('startsAt', event.target.value)}
                  className="input"
                  required
                />
                <FieldError>{fieldErrors.startsAt?.[0]}</FieldError>
              </div>
              <div>
                <Label htmlFor="event-end" hint="Optional">
                  Ends
                </Label>
                <input
                  id="event-end"
                  type="datetime-local"
                  value={form.endsAt}
                  onChange={(event) => update('endsAt', event.target.value)}
                  className="input"
                />
                <FieldError>{fieldErrors.endsAt?.[0]}</FieldError>
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="event-timezone">Timezone</Label>
                <select
                  id="event-timezone"
                  value={form.timezone}
                  onChange={(event) => update('timezone', event.target.value)}
                  className="input"
                >
                  {TIMEZONES.map((zone) => (
                    <option key={zone.value} value={zone.value}>
                      {zone.label}
                    </option>
                  ))}
                  {!TIMEZONES.some((zone) => zone.value === form.timezone) ? (
                    <option value={form.timezone}>{form.timezone}</option>
                  ) : null}
                </select>
                <FieldHint>Guests see the time in this timezone, wherever they open the invite.</FieldHint>
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="event-venue">Venue name</Label>
                <input
                  id="event-venue"
                  value={form.venueName}
                  onChange={(event) => update('venueName', event.target.value)}
                  className="input"
                  placeholder="The Rose Garden, Rambagh Palace"
                />
              </div>
              <div>
                <Label htmlFor="event-city">City</Label>
                <input
                  id="event-city"
                  value={form.city}
                  onChange={(event) => update('city', event.target.value)}
                  className="input"
                  placeholder="Jaipur"
                />
              </div>
              <div>
                <Label htmlFor="event-map" hint="Google Maps link">
                  Map link
                </Label>
                <input
                  id="event-map"
                  value={form.mapUrl}
                  onChange={(event) => update('mapUrl', event.target.value)}
                  className="input"
                  placeholder="https://maps.google.com/…"
                  inputMode="url"
                />
                <FieldError>{fieldErrors.mapUrl?.[0]}</FieldError>
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="event-address">Full address</Label>
                <textarea
                  id="event-address"
                  value={form.address}
                  onChange={(event) => update('address', event.target.value.slice(0, 300))}
                  className="input min-h-[80px] resize-y"
                  placeholder="Bhawani Singh Road, C-Scheme, Jaipur, Rajasthan 302001"
                />
              </div>
            </div>
          </Panel>

          <Panel eyebrow="03 · Guest experience" title="What guests can do">
            <div>
              <Toggle
                checked={form.allowRsvp}
                onChange={(value) => update('allowRsvp', value)}
                label="RSVP & meal preferences"
                description="Guests can accept, decline, say how many are coming and choose a meal."
              />
              <Toggle
                checked={form.allowWishes}
                onChange={(value) => update('allowWishes', value)}
                label="Wishes wall"
                description="A moderated wall of notes and blessings from your guests."
              />
              <Toggle
                checked={form.allowGifts}
                onChange={(value) => update('allowGifts', value)}
                label="Gifting"
                description="Let guests contribute to a gift fund. Powered by Razorpay when configured."
              />
            </div>
            <div className="mt-5 border-t border-line pt-4">
              <Label htmlFor="event-rsvp-deadline" hint="Optional">
                RSVP deadline
              </Label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  id="event-rsvp-deadline"
                  type="date"
                  value={form.rsvpDeadline}
                  onChange={(event) => update('rsvpDeadline', event.target.value)}
                  className="input sm:max-w-[220px]"
                />
                {form.rsvpDeadline ? (
                  <button
                    type="button"
                    onClick={() => update('rsvpDeadline', '')}
                    className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint underline underline-offset-2 hover:text-vermilion"
                  >
                    Clear deadline
                  </button>
                ) : null}
              </div>
              <FieldHint>
                After this date the form stays open, but guests see a gentle note that the host is finalising numbers.
              </FieldHint>
            </div>
          </Panel>

          <Panel eyebrow="04 · The fine print" title="Archive or delete">
            <div className="space-y-4">
              <div className="flex flex-col gap-3 border border-line bg-paper px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[12px] font-medium">Archive this event</p>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-ink-faint">
                    Takes the invitation offline and moves it out of your active list. Nothing is deleted.
                  </p>
                </div>
                {event.status === 'ARCHIVED' ? (
                  <Button variant="outline" size="sm" onClick={restoreEvent} loading={dangerBusy}>
                    Restore
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" onClick={() => setArchiveOpen(true)}>
                    <Archive className="h-3.5 w-3.5" /> Archive
                  </Button>
                )}
              </div>

              <div className="flex flex-col gap-3 border border-vermilion/30 bg-vermilion/[0.035] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[12px] font-medium text-vermilion">Delete this event for ever</p>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-ink-faint">
                    Removes the invitation, guest list, RSVPs, wishes and check-ins. This cannot be undone.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setDeleteOpen(true)} className="border-vermilion/40 text-vermilion hover:border-vermilion hover:bg-vermilion hover:text-white">
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </Button>
              </div>
            </div>
          </Panel>
        </form>

        <aside className="space-y-4">
          <Panel eyebrow="Live invitation" title={templateName}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">
                {published ? 'Publicly live' : 'Private draft'}
              </span>
              <StatusBadge status={published ? 'PUBLISHED' : 'DRAFT'} />
            </div>
            <p className="mt-3 font-display text-xl leading-tight tracking-[-0.03em]">{event.title}</p>
            <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.1em] text-ink-faint">
              {event.startsAtLabel}
            </p>

            <div className="mt-4 flex overflow-hidden border border-line bg-paper">
              <code className="min-w-0 flex-1 truncate px-2.5 py-2 font-mono text-[9px] text-ink-faint">
                {shareSlug ? `/i/${shareSlug}` : 'No share link yet'}
              </code>
              {shareSlug ? (
                <CopyButton
                  value={event.inviteUrl}
                  label="Copy"
                  copiedLabel="Copied"
                  variant="ghost"
                  size="sm"
                  className="min-h-0 border-l border-line"
                />
              ) : null}
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2">
              <ButtonLink href={`/studio/${eventId}`} size="sm" className="h-9 min-h-0">
                <Sparkles className="h-3.5 w-3.5" /> Studio
              </ButtonLink>
              <ButtonLink
                href={shareSlug ? `/i/${shareSlug}${published ? '' : '?preview=1'}` : '#'}
                target="_blank"
                variant="outline"
                size="sm"
                className="h-9 min-h-0"
              >
                <ExternalLink className="h-3.5 w-3.5" /> {published ? 'View' : 'Preview'}
              </ButtonLink>
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-ink-faint">
              Design, words and template live in the studio. This page handles the facts.
            </p>
          </Panel>

          <Panel eyebrow="Plan" title={planName}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-display text-3xl tabular-nums leading-none">
                {guestCount}
                <span className="text-lg text-ink-faint">/{guestLimit}</span>
              </p>
              <p className="font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">guests</p>
            </div>
            <div className="mt-3 h-1.5 w-full overflow-hidden bg-paper-deep">
              <div
                className="h-full bg-vermilion"
                style={{ width: `${Math.min(100, Math.round((guestCount / Math.max(guestLimit, 1)) * 100))}%` }}
              />
            </div>
            <ButtonLink href={`/dashboard/events/${eventId}/billing`} variant="outline" size="sm" className="mt-4 w-full">
              <ArrowUpRight className="h-3.5 w-3.5" /> Plan & billing
            </ButtonLink>
          </Panel>

          <div className="border border-line bg-paper-deep/40 p-4">
            <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-ink-faint">A small reminder</p>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-soft">
              Guest links are personal. If you change the date or venue, use the guest list to send a
              WhatsApp update — everyone with a pass sees the same living invitation.
            </p>
            <Link
              href={`/dashboard/events/${eventId}/guests`}
              className="mt-3 inline-flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.12em] text-vermilion underline underline-offset-2"
            >
              Open guest list <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </aside>
      </div>

      <div className="sticky bottom-0 z-30 flex items-center justify-between gap-3 border-t border-line bg-paper-light/95 px-4 py-3 backdrop-blur md:px-7">
        <div className="min-w-0">
          <p className="font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint">
            {dirty ? 'You have unsaved changes' : 'Everything is saved'}
          </p>
          <p className="mt-0.5 hidden text-[10px] text-ink-faint sm:block">
            {dirty ? 'Save before leaving this page.' : 'Last saved just now.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {dirty ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setForm(baseline);
                setFieldErrors({});
              }}
            >
              Discard
            </Button>
          ) : null}
          <Button variant="vermilion" onClick={save} loading={saving} disabled={!dirty}>
            <Save className="h-3.5 w-3.5" /> Save changes
          </Button>
        </div>
      </div>

      <Dialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        title="Archive this event?"
        description="The public invite will stop working immediately. Guests who already have the link will see a gentle ‘invitation closed’ page."
        size="sm"
      >
        <div className="flex items-start gap-3 border border-marigold/40 bg-marigold/10 px-3 py-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-marigold-dark" />
          <p className="text-[11px] leading-relaxed text-ink-soft">
            Nothing is deleted. You can restore the event as a draft from this page at any time.
          </p>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setArchiveOpen(false)}>
            Keep it live
          </Button>
          <Button variant="vermilion" onClick={archiveEvent} loading={dangerBusy}>
            <Archive className="h-3.5 w-3.5" /> Archive event
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          setDeleteConfirm('');
        }}
        title="Delete this event for ever?"
        description="This removes the invitation, guest list, RSVPs, wishes, gifts and check-ins. We cannot bring it back."
        size="sm"
      >
        <div className="flex items-start gap-3 border border-vermilion/30 bg-vermilion/[0.04] px-3 py-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-vermilion" />
          <p className="text-[11px] leading-relaxed text-ink-soft">
            This is permanent. If you only need a pause, archive the event instead.
          </p>
        </div>
        <div className="mt-4">
          <Label htmlFor="delete-confirm">
            Type <span className="normal-case tracking-normal text-ink">{event.title}</span> to confirm
          </Label>
          <input
            id="delete-confirm"
            value={deleteConfirm}
            onChange={(event) => setDeleteConfirm(event.target.value)}
            className="input"
            autoComplete="off"
          />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              setDeleteOpen(false);
              setDeleteConfirm('');
            }}
          >
            Cancel
          </Button>
          <Button
            variant="vermilion"
            onClick={deleteEvent}
            loading={dangerBusy}
            disabled={deleteConfirm.trim() !== event.title.trim()}
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete for ever
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
