'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe2,
  ListMusic,
  Loader2,
  MapPin,
  Palette,
  PenLine,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Users
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { CopyButton } from '@/components/ui/copy-button';
import { FieldError, FieldHint, Label } from '@/components/ui/field';
import { StatusBadge } from '@/components/ui/badge';
import { TemplateCover } from '@/components/templates/template-card';
import { EVENT_TYPES, TEMPLATES, eventTypeLabel, getTemplate } from '@/lib/templates';
import { toDateTimeLocal, zonedDateTimeToIso } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ScanResult } from '@/lib/validation';
import { StudioPreview } from './studio-preview';
import { AiScanDialog } from './ai-scan-dialog';
import type { StudioAgendaItem, StudioForm } from './types';

const TABS = [
  { id: 'design', label: 'Design', icon: Palette },
  { id: 'words', label: 'Words', icon: PenLine },
  { id: 'details', label: 'Details', icon: MapPin },
  { id: 'schedule', label: 'Schedule', icon: ListMusic },
  { id: 'guests', label: 'Guests & RSVP', icon: Users }
] as const;

type TabId = (typeof TABS)[number]['id'];

const TIMEZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
  'UTC'
];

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

export function StudioEditor({
  eventId,
  shareSlug,
  shareUrl,
  initialPublished,
  initialStatus,
  planName,
  watermark,
  guestLimit,
  guestCount,
  userName,
  initialForm
}: {
  eventId: string;
  shareSlug: string;
  shareUrl: string;
  initialPublished: boolean;
  initialStatus: string;
  planName: string;
  watermark: boolean;
  guestLimit: number;
  guestCount: number;
  userName: string;
  initialForm: StudioForm;
}) {
  const [form, setForm] = useState(initialForm);
  const [tab, setTab] = useState<TabId>('design');
  const [published, setPublished] = useState(initialPublished);
  const [status, setStatus] = useState(initialStatus);
  const [publishing, setPublishing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [aiOpen, setAiOpen] = useState(false);

  const formRef = useRef(form);
  useEffect(() => {
    formRef.current = form;
  }, [form]);

  const lastSavedRef = useRef(JSON.stringify(initialForm));
  const savePromiseRef = useRef<Promise<boolean> | null>(null);
  const [lastSavedJson, setLastSavedJson] = useState(JSON.stringify(initialForm));

  const dirty = useMemo(() => JSON.stringify(form) !== lastSavedJson, [form, lastSavedJson]);
  const template = getTemplate(form.templateSlug);
  const previewHref = shareSlug
    ? `/i/${shareSlug}${published ? '' : '?preview=1'}`
    : `/dashboard/events/${eventId}`;
  const publicHref = shareSlug ? `/i/${shareSlug}` : `/dashboard/events/${eventId}`;

  function update<K extends keyof StudioForm>(key: K, value: StudioForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    if (saveError) setSaveError('');
  }

  function updateAgenda(index: number, patch: Partial<StudioAgendaItem>) {
    setForm((current) => ({
      ...current,
      agenda: current.agenda.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item
      )
    }));
    if (saveError) setSaveError('');
  }

  function addAgenda() {
    setForm((current) => ({
      ...current,
      agenda: [...current.agenda, { time: '', title: '', note: '' }]
    }));
    if (saveError) setSaveError('');
  }

  function removeAgenda(index: number) {
    setForm((current) => ({
      ...current,
      agenda: current.agenda.filter((_, itemIndex) => itemIndex !== index)
    }));
    if (saveError) setSaveError('');
  }

  function moveAgenda(index: number, direction: -1 | 1) {
    setForm((current) => {
      const next = [...current.agenda];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, agenda: next };
    });
    if (saveError) setSaveError('');
  }

  function buildPayload(snapshot: StudioForm) {
    const nextErrors: Record<string, string[]> = {};
    if (snapshot.title.trim().length < 2) {
      nextErrors.title = ['Give your event a name of at least 2 characters.'];
    }
    const startsAt = zonedDateTimeToIso(snapshot.startsAt, snapshot.timezone);
    if (!startsAt) nextErrors.startsAt = ['Choose a valid date and time.'];
    const endsAt = snapshot.endsAt ? zonedDateTimeToIso(snapshot.endsAt, snapshot.timezone) : null;
    if (snapshot.endsAt && !endsAt) nextErrors.endsAt = ['Choose a valid end date and time.'];
    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      nextErrors.endsAt = ['The end time must be after the start time.'];
    }
    if (snapshot.mapUrl.trim() && !/^https?:\/\//i.test(snapshot.mapUrl.trim())) {
      nextErrors.mapUrl = ['Use a full link starting with https://'];
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return null;

    return {
      title: snapshot.title.trim(),
      type: snapshot.type,
      tagline: snapshot.tagline.trim() || null,
      hosts: snapshot.hosts
        .split(',')
        .map((host) => host.trim())
        .filter(Boolean)
        .slice(0, 6),
      story: snapshot.story.trim() || null,
      startsAt,
      endsAt,
      timezone: snapshot.timezone,
      venueName: snapshot.venueName.trim() || null,
      address: snapshot.address.trim() || null,
      city: snapshot.city.trim() || null,
      mapUrl: snapshot.mapUrl.trim() || null,
      language: snapshot.language,
      invitation: {
        templateSlug: snapshot.templateSlug,
        message: snapshot.message.trim() || null,
        allowRsvp: snapshot.allowRsvp,
        allowWishes: snapshot.allowWishes,
        allowGifts: snapshot.allowGifts,
        rsvpDeadline: snapshot.rsvpDeadline
          ? zonedDateTimeToIso(`${snapshot.rsvpDeadline}T23:59`, snapshot.timezone)
          : null,
        design: {
          eyebrow: snapshot.eyebrow.trim(),
          message: snapshot.message.trim(),
          quote: snapshot.quote.trim(),
          dressCode: snapshot.dressCode.trim(),
          hashtag: snapshot.hashtag.trim(),
          agenda: snapshot.agenda.filter((item) => item.title.trim())
        }
      }
    };
  }

  function persist(): Promise<boolean> {
    if (savePromiseRef.current) return savePromiseRef.current;

    const snapshot = formRef.current;
    const snapshotJson = JSON.stringify(snapshot);
    if (snapshotJson === lastSavedRef.current) return Promise.resolve(true);

    const payload = buildPayload(snapshot);
    if (!payload) {
      setSaveError('Please fix the highlighted details before saving.');
      return Promise.resolve(false);
    }

    setSaving(true);
    setSaveError('');
    const request = (async () => {
      try {
        const response = await fetch(`/api/events/${eventId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (body?.details) setErrors(body.details);
          throw new Error(body?.error || 'Could not save your changes.');
        }
        lastSavedRef.current = snapshotJson;
        setLastSavedJson(snapshotJson);
        setErrors({});
        return true;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not save your changes.';
        setSaveError(message);
        toast.error(message);
        return false;
      } finally {
        setSaving(false);
        savePromiseRef.current = null;
      }
    })();

    savePromiseRef.current = request;
    return request;
  }

  async function flushSave() {
    let ok = await persist();
    if (JSON.stringify(formRef.current) !== lastSavedRef.current) {
      ok = await persist();
    }
    return ok && JSON.stringify(formRef.current) === lastSavedRef.current;
  }

  useEffect(() => {
    if (!dirty || saveError) return;
    const timer = window.setTimeout(() => {
      void persist();
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [form, dirty, saveError]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void persist();
      }
    }
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (JSON.stringify(formRef.current) !== lastSavedRef.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  async function publish() {
    setPublishing(true);
    try {
      const saved = await flushSave();
      if (!saved) {
        toast.error('Save the invitation before publishing.');
        return;
      }
      const response = await fetch(`/api/events/${eventId}/publish`, { method: 'POST' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not publish this invitation.');
      setPublished(true);
      setStatus('PUBLISHED');
      toast.success('Your invitation is live.', {
        description: 'The link is ready to share with every guest.'
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not publish this invitation.');
    } finally {
      setPublishing(false);
    }
  }

  async function unpublish() {
    if (!window.confirm('Take this invitation offline? The link will stop working until you publish again.')) {
      return;
    }
    setPublishing(true);
    try {
      const response = await fetch(`/api/events/${eventId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'DRAFT' })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not unpublish this invitation.');
      setPublished(false);
      setStatus('DRAFT');
      toast.success('Invitation moved back to draft.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not unpublish this invitation.');
    } finally {
      setPublishing(false);
    }
  }

  function applyScan(result: ScanResult) {
    setForm((current) => ({
      ...current,
      title: result.title || current.title,
      type: result.type || current.type,
      hosts: result.hosts.length ? result.hosts.join(', ') : current.hosts,
      tagline: result.tagline || current.tagline,
      message: result.message || current.message,
      startsAt: result.startsAt ? toDateTimeLocal(result.startsAt, current.timezone) : current.startsAt,
      venueName: result.venueName || current.venueName,
      city: result.city || current.city,
      address: result.address || current.address
    }));
    setTab('words');
    setSaveError('');
  }

  const selectedTemplate = template;
  const saveLabel = saving
    ? 'Saving…'
    : saveError
      ? 'Save failed'
      : dirty
        ? 'Unsaved'
        : 'Saved';

  return (
    <div className="min-h-screen bg-[#f3eddf]">
      <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur-md">
        <div className="flex h-[64px] items-center gap-2 px-3 sm:gap-3 sm:px-5">
          <Link href="/dashboard" className="flex shrink-0 items-center gap-2" aria-label="Katha dashboard">
            <span className="grid h-8 w-8 place-items-center border border-ink/60 bg-vermilion font-devanagari text-[13px] leading-none text-paper-light">
              क
            </span>
            <span className="hidden font-display text-[23px] leading-none tracking-[-0.05em] md:block">
              katha<span className="text-vermilion">.</span>
            </span>
          </Link>

          <span aria-hidden className="hidden h-5 w-px bg-line sm:block" />

          <Link
            href={`/dashboard/events/${eventId}`}
            className="grid h-8 w-8 shrink-0 place-items-center border border-line text-ink-soft transition-colors hover:border-ink/40 hover:text-ink"
            aria-label="Back to event"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate font-display text-[15px] leading-tight tracking-[-0.02em] sm:text-[17px]">
                {form.title || 'Untitled event'}
              </p>
              <span className="hidden sm:block">
                <StatusBadge status={status} />
              </span>
            </div>
            <p className="mt-0.5 hidden truncate font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint sm:block">
              Studio · {planName} · {guestCount}/{guestLimit} guests · {userName}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void persist()}
            className={cn(
              'hidden h-8 shrink-0 items-center gap-1.5 border px-2.5 font-mono text-[7.5px] uppercase tracking-[0.1em] transition-colors sm:flex',
              saveError
                ? 'border-vermilion/40 bg-vermilion/5 text-vermilion'
                : dirty
                  ? 'border-marigold/50 bg-marigold/10 text-[#7a5419]'
                  : 'border-line bg-paper-light text-ink-faint'
            )}
            title="Save now (Ctrl+S)"
          >
            {saving ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : saveError ? (
              <AlertTriangle className="h-3 w-3" />
            ) : dirty ? (
              <span className="h-1.5 w-1.5 rounded-full bg-marigold" />
            ) : (
              <Check className="h-3 w-3 text-sage" />
            )}
            {saveLabel}
          </button>

          <Button
            variant="outline"
            size="sm"
            className="h-9 min-h-0 shrink-0"
            onClick={() => setAiOpen(true)}
          >
            <Sparkles className="h-3.5 w-3.5 text-vermilion" />
            <span className="hidden md:inline">AI Atelier</span>
          </Button>

          <ButtonLink
            href={previewHref}
            target="_blank"
            variant="outline"
            size="sm"
            className="h-9 min-h-0 shrink-0"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{published ? 'View live' : 'Preview'}</span>
          </ButtonLink>

          {published ? (
            <ButtonLink
              href={publicHref}
              target="_blank"
              variant="vermilion"
              size="sm"
              className="h-9 min-h-0 shrink-0"
            >
              <Globe2 className="h-3.5 w-3.5" /> Live
            </ButtonLink>
          ) : (
            <Button
              variant="vermilion"
              size="sm"
              className="h-9 min-h-0 shrink-0"
              onClick={publish}
              loading={publishing}
            >
              <Send className="h-3.5 w-3.5" />
              <span className="hidden xs:inline sm:inline">Publish</span>
            </Button>
          )}
        </div>

        <nav className="no-scrollbar overflow-x-auto border-t border-line bg-paper-light" aria-label="Editor sections">
          <div className="flex min-w-max items-center px-2 sm:px-4">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                data-active={tab === item.id}
                className={cn(
                  'studio-tab inline-flex items-center gap-1.5 border-b-[1.5px] px-2.5 py-3',
                  tab === item.id ? 'border-vermilion text-ink' : 'border-transparent text-ink-faint'
                )}
              >
                <item.icon className="h-3.5 w-3.5" strokeWidth={1.7} />
                {item.label}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <div className="grid xl:grid-cols-[minmax(0,500px)_minmax(0,1fr)]">
        <section className="min-w-0 border-line bg-paper-light xl:border-r">
          <div className="mx-auto max-w-[560px] px-4 py-6 sm:px-6">
            {tab === 'design' ? (
              <div className="space-y-5">
                <div>
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-vermilion">01 · Design</p>
                  <h2 className="mt-1.5 font-display text-[clamp(1.8rem,4vw,2.5rem)] leading-[0.95] tracking-[-0.045em]">
                    Pick the world it lives in
                  </h2>
                  <p className="mt-2 max-w-md text-[11.5px] leading-relaxed text-ink-faint">
                    Eight original editions, drawn for Indian celebrations. Switching a design keeps
                    every word you have written.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {TEMPLATES.map((item) => {
                    const active = item.slug === form.templateSlug;
                    return (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => update('templateSlug', item.slug)}
                        className={cn(
                          'group relative border p-1.5 text-left transition-all',
                          active
                            ? 'border-vermilion bg-vermilion/[0.035]'
                            : 'border-line bg-paper-light hover:border-ink/30'
                        )}
                        aria-pressed={active}
                      >
                        <div className="relative aspect-[4/3] overflow-hidden">
                          <TemplateCover
                            template={item}
                            className="absolute inset-0 h-full w-full"
                            showText={false}
                            showStamp={false}
                          />
                          {active ? (
                            <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-vermilion text-white shadow-sm">
                              <Check className="h-3 w-3" />
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-end justify-between gap-2 px-1 pb-0.5 pt-2">
                          <div>
                            <p className="font-display text-[15px] leading-none tracking-[-0.025em]">{item.name}</p>
                            <p className="mt-1 font-mono text-[6px] uppercase tracking-[0.09em] text-ink-faint">
                              {item.occasionLabel}
                            </p>
                          </div>
                          <span className="mb-0.5 flex shrink-0 gap-0.5">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: item.palette.accent }} />
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: item.palette.accent2 }} />
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: item.palette.ink }} />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="border border-line bg-paper p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-ink-faint">Current edition</p>
                      <div className="mt-1.5 flex items-baseline gap-2">
                        <h3 className="font-display text-2xl leading-none tracking-[-0.035em]">{selectedTemplate.name}</h3>
                        {selectedTemplate.nativeName ? (
                          <span className="font-devanagari text-sm text-ink-faint">{selectedTemplate.nativeName}</span>
                        ) : null}
                      </div>
                    </div>
                    <Link
                      href={`/templates/${selectedTemplate.slug}`}
                      target="_blank"
                      className="inline-flex shrink-0 items-center gap-1 font-mono text-[8px] uppercase tracking-[0.1em] text-vermilion underline underline-offset-2"
                    >
                      View <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-ink-soft">{selectedTemplate.mood}</p>
                  <p className="mt-2 border-t border-line pt-2 text-[10px] leading-relaxed text-ink-faint">
                    {selectedTemplate.description}
                  </p>
                </div>
              </div>
            ) : null}

            {tab === 'words' ? (
              <div className="space-y-5">
                <div>
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-vermilion">02 · Words</p>
                  <h2 className="mt-1.5 font-display text-[clamp(1.8rem,4vw,2.5rem)] leading-[0.95] tracking-[-0.045em]">
                    Say it like you would
                  </h2>
                  <p className="mt-2 max-w-md text-[11.5px] leading-relaxed text-ink-faint">
                    A little warmth, a little detail. The best invitations sound like the host, not a
                    greeting card.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => setAiOpen(true)}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-vermilion" /> Draft from a real invitation
                  </Button>
                </div>

                <div>
                  <Label htmlFor="studio-eyebrow" hint={`${form.eyebrow.length}/80`}>
                    Opening line
                  </Label>
                  <input
                    id="studio-eyebrow"
                    value={form.eyebrow}
                    onChange={(event) => update('eyebrow', event.target.value.slice(0, 80))}
                    className="input"
                    placeholder="Together with their families"
                  />
                  <FieldHint>The small line above the names.</FieldHint>
                </div>

                <div>
                  <Label htmlFor="studio-message" hint={`${form.message.length}/500`}>
                    Invitation message
                  </Label>
                  <textarea
                    id="studio-message"
                    value={form.message}
                    onChange={(event) => update('message', event.target.value.slice(0, 500))}
                    className="input min-h-[120px] resize-y"
                    placeholder="With full hearts and the blessings of our families, we invite you to celebrate…"
                  />
                  <FieldHint>Two or three sentences is perfect. This appears under the names.</FieldHint>
                </div>

                <div>
                  <Label htmlFor="studio-story" hint={`${form.story.length}/4000`}>
                    Your story
                  </Label>
                  <textarea
                    id="studio-story"
                    value={form.story}
                    onChange={(event) => update('story', event.target.value.slice(0, 4000))}
                    className="input min-h-[160px] resize-y"
                    placeholder="The first meeting, the proposal, the family that made it all happen…"
                  />
                  <FieldHint>Your own words, used on the invitation and event page.</FieldHint>
                </div>

                <div>
                  <Label htmlFor="studio-quote" hint={`${form.quote.length}/200`}>
                    A line to remember
                  </Label>
                  <textarea
                    id="studio-quote"
                    value={form.quote}
                    onChange={(event) => update('quote', event.target.value.slice(0, 200))}
                    className="input min-h-[76px] resize-y"
                    placeholder="Some stories are written in the stars; ours in the people around us."
                  />
                  <FieldHint>A short quote, couplet or blessing. Optional.</FieldHint>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="studio-dress" hint="Optional">
                      Dress code
                    </Label>
                    <input
                      id="studio-dress"
                      value={form.dressCode}
                      onChange={(event) => update('dressCode', event.target.value.slice(0, 70))}
                      className="input"
                      placeholder="Indian festive"
                    />
                  </div>
                  <div>
                    <Label htmlFor="studio-hashtag" hint="Optional">
                      Hashtag
                    </Label>
                    <input
                      id="studio-hashtag"
                      value={form.hashtag}
                      onChange={(event) => update('hashtag', event.target.value.slice(0, 40))}
                      className="input"
                      placeholder="#AaravMeher2026"
                    />
                  </div>
                </div>

                <p className="border border-marigold/40 bg-marigold/10 px-3 py-2.5 text-[10.5px] leading-relaxed text-ink-soft">
                  Tip: read it out loud. If you stumble, your guests will too.
                </p>
              </div>
            ) : null}

            {tab === 'details' ? (
              <div className="space-y-5">
                <div>
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-vermilion">03 · Details</p>
                  <h2 className="mt-1.5 font-display text-[clamp(1.8rem,4vw,2.5rem)] leading-[0.95] tracking-[-0.045em]">
                    The facts guests need
                  </h2>
                  <p className="mt-2 max-w-md text-[11.5px] leading-relaxed text-ink-faint">
                    Names, date, venue. These also power check-in passes and the calendar reminder.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Label htmlFor="studio-title">Event name</Label>
                    <input
                      id="studio-title"
                      value={form.title}
                      onChange={(event) => update('title', event.target.value)}
                      className="input"
                    />
                    <FieldError>{errors.title?.[0]}</FieldError>
                  </div>
                  <div>
                    <Label htmlFor="studio-type">Occasion</Label>
                    <select
                      id="studio-type"
                      value={form.type}
                      onChange={(event) => update('type', event.target.value)}
                      className="input"
                    >
                      {EVENT_TYPES.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                      <option value="OTHER">Other celebration</option>
                    </select>
                  </div>
                  <div>
                    <Label htmlFor="studio-language">Language</Label>
                    <select
                      id="studio-language"
                      value={form.language}
                      onChange={(event) => update('language', event.target.value)}
                      className="input"
                    >
                      <option value="en">English</option>
                      <option value="hi">Hindi · हिन्दी</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="studio-hosts" hint="Separate with commas">
                      Hosts
                    </Label>
                    <input
                      id="studio-hosts"
                      value={form.hosts}
                      onChange={(event) => update('hosts', event.target.value)}
                      className="input"
                      placeholder="Aarav Sharma, Meher Kapoor"
                    />
                    <FieldHint>These names lead the invitation and appear on passes.</FieldHint>
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="studio-tagline" hint={`${form.tagline.length}/140`}>
                      One-line promise
                    </Label>
                    <input
                      id="studio-tagline"
                      value={form.tagline}
                      onChange={(event) => update('tagline', event.target.value.slice(0, 140))}
                      className="input"
                      placeholder="A garden wedding at golden hour, with everyone we love."
                    />
                  </div>
                  <div>
                    <Label htmlFor="studio-start">Starts</Label>
                    <input
                      id="studio-start"
                      type="datetime-local"
                      value={form.startsAt}
                      onChange={(event) => update('startsAt', event.target.value)}
                      className="input"
                    />
                    <FieldError>{errors.startsAt?.[0]}</FieldError>
                  </div>
                  <div>
                    <Label htmlFor="studio-end" hint="Optional">
                      Ends
                    </Label>
                    <input
                      id="studio-end"
                      type="datetime-local"
                      value={form.endsAt}
                      onChange={(event) => update('endsAt', event.target.value)}
                      className="input"
                    />
                    <FieldError>{errors.endsAt?.[0]}</FieldError>
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="studio-timezone">Timezone</Label>
                    <select
                      id="studio-timezone"
                      value={form.timezone}
                      onChange={(event) => update('timezone', event.target.value)}
                      className="input"
                    >
                      {TIMEZONES.map((zone) => (
                        <option key={zone} value={zone}>
                          {zone.replaceAll('_', ' ')}
                        </option>
                      ))}
                      {!TIMEZONES.includes(form.timezone) ? (
                        <option value={form.timezone}>{form.timezone}</option>
                      ) : null}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="studio-venue">Venue</Label>
                    <input
                      id="studio-venue"
                      value={form.venueName}
                      onChange={(event) => update('venueName', event.target.value)}
                      className="input"
                      placeholder="The Rose Garden, Rambagh Palace"
                    />
                  </div>
                  <div>
                    <Label htmlFor="studio-city">City</Label>
                    <input
                      id="studio-city"
                      value={form.city}
                      onChange={(event) => update('city', event.target.value)}
                      className="input"
                      placeholder="Jaipur"
                    />
                  </div>
                  <div>
                    <Label htmlFor="studio-map" hint="Optional">
                      Map link
                    </Label>
                    <input
                      id="studio-map"
                      value={form.mapUrl}
                      onChange={(event) => update('mapUrl', event.target.value)}
                      className="input"
                      placeholder="https://maps.google.com/…"
                      inputMode="url"
                    />
                    <FieldError>{errors.mapUrl?.[0]}</FieldError>
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="studio-address">Address</Label>
                    <textarea
                      id="studio-address"
                      value={form.address}
                      onChange={(event) => update('address', event.target.value.slice(0, 300))}
                      className="input min-h-[76px] resize-y"
                      placeholder="Bhawani Singh Road, C-Scheme, Jaipur, Rajasthan 302001"
                    />
                  </div>
                </div>

                <Link
                  href={`/dashboard/events/${eventId}/settings`}
                  className="inline-flex items-center gap-1 border-b border-line pb-2 font-mono text-[8px] uppercase tracking-[0.11em] text-ink-faint transition-colors hover:text-vermilion"
                >
                  <CalendarDays className="h-3 w-3" /> More event settings <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            ) : null}

            {tab === 'schedule' ? (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-vermilion">04 · Schedule</p>
                    <h2 className="mt-1.5 font-display text-[clamp(1.8rem,4vw,2.5rem)] leading-[0.95] tracking-[-0.045em]">
                      The shape of the day
                    </h2>
                    <p className="mt-2 max-w-md text-[11.5px] leading-relaxed text-ink-faint">
                      Rituals, arrivals, dinner, dancing. A simple running order helps guests know when
                      to be where.
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={addAgenda} className="shrink-0">
                    <Plus className="h-3.5 w-3.5" /> Add
                  </Button>
                </div>

                {form.agenda.length ? (
                  <div className="space-y-3">
                    {form.agenda.map((item, index) => (
                      <div key={index} className="border border-line bg-paper-light p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">
                            Moment {String(index + 1).padStart(2, '0')}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveAgenda(index, -1)}
                              disabled={index === 0}
                              className="grid h-6 w-6 place-items-center text-ink-faint transition-colors hover:text-ink disabled:opacity-25"
                              aria-label="Move up"
                            >
                              <ChevronUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveAgenda(index, 1)}
                              disabled={index === form.agenda.length - 1}
                              className="grid h-6 w-6 place-items-center text-ink-faint transition-colors hover:text-ink disabled:opacity-25"
                              aria-label="Move down"
                            >
                              <ChevronDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeAgenda(index)}
                              className="grid h-6 w-6 place-items-center text-ink-faint transition-colors hover:text-vermilion"
                              aria-label="Remove moment"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="mt-2 grid gap-2 sm:grid-cols-[90px_minmax(0,1fr)]">
                          <input
                            value={item.time}
                            onChange={(event) => updateAgenda(index, { time: event.target.value.slice(0, 20) })}
                            className="input min-h-9 py-1.5 text-[12px]"
                            placeholder="4:00 PM"
                            aria-label={`Time for moment ${index + 1}`}
                          />
                          <input
                            value={item.title}
                            onChange={(event) => updateAgenda(index, { title: event.target.value.slice(0, 80) })}
                            className="input min-h-9 py-1.5 text-[12px]"
                            placeholder="Baraat & welcome"
                            aria-label={`Title for moment ${index + 1}`}
                          />
                        </div>
                        <input
                          value={item.note ?? ''}
                          onChange={(event) => updateAgenda(index, { note: event.target.value.slice(0, 140) })}
                          className="input mt-2 min-h-8 py-1.5 text-[11px]"
                          placeholder="A note for guests (optional)"
                          aria-label={`Note for moment ${index + 1}`}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="border border-dashed border-line bg-paper px-5 py-10 text-center">
                    <span className="mx-auto grid h-10 w-10 place-items-center border border-line text-ink-faint">
                      <ListMusic className="h-4 w-4" />
                    </span>
                    <h3 className="mt-3 font-display text-xl leading-tight">No moments yet</h3>
                    <p className="mx-auto mt-1.5 max-w-xs text-[10.5px] leading-relaxed text-ink-faint">
                      The invite will simply show the start time. Add the rituals or the running order
                      if guests should know more.
                    </p>
                    <Button variant="outline" size="sm" onClick={addAgenda} className="mt-4">
                      <Plus className="h-3.5 w-3.5" /> Add the first moment
                    </Button>
                  </div>
                )}

                {form.agenda.length ? (
                  <p className="font-mono text-[7.5px] uppercase leading-relaxed tracking-[0.1em] text-ink-faint">
                    Moments without a title are left off the public invitation.
                  </p>
                ) : null}
              </div>
            ) : null}

            {tab === 'guests' ? (
              <div className="space-y-5">
                <div>
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-vermilion">05 · Guests</p>
                  <h2 className="mt-1.5 font-display text-[clamp(1.8rem,4vw,2.5rem)] leading-[0.95] tracking-[-0.045em]">
                    How guests take part
                  </h2>
                  <p className="mt-2 max-w-md text-[11.5px] leading-relaxed text-ink-faint">
                    The invitation is only the beginning. Turn on the parts you want guests to use.
                  </p>
                </div>

                <div>
                  <Toggle
                    checked={form.allowRsvp}
                    onChange={(value) => update('allowRsvp', value)}
                    label="RSVP & meals"
                    description="Guests reply, say how many are coming and choose a meal. Replies land instantly in your guest list."
                  />
                  <Toggle
                    checked={form.allowWishes}
                    onChange={(value) => update('allowWishes', value)}
                    label="Wishes wall"
                    description="A moderated wall of notes and blessings. You approve every wish before it appears."
                  />
                  <Toggle
                    checked={form.allowGifts}
                    onChange={(value) => update('allowGifts', value)}
                    label="Gifting"
                    description="A simple way for guests to contribute. Powered by Razorpay when live keys are connected."
                  />
                </div>

                <div>
                  <Label htmlFor="studio-deadline" hint="Optional">
                    RSVP deadline
                  </Label>
                  <input
                    id="studio-deadline"
                    type="date"
                    value={form.rsvpDeadline}
                    onChange={(event) => update('rsvpDeadline', event.target.value)}
                    className="input max-w-[220px]"
                  />
                  <FieldHint>Guests see a gentle note after this date; replies stay open.</FieldHint>
                </div>

                <div className="border border-line bg-paper p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[7px] uppercase tracking-[0.13em] text-ink-faint">
                      Invitation link
                    </span>
                    <StatusBadge status={published ? 'PUBLISHED' : 'DRAFT'} />
                  </div>
                  <div className="mt-2.5 flex overflow-hidden border border-line bg-paper-light">
                    <code className="min-w-0 flex-1 truncate px-2.5 py-2 font-mono text-[9px] text-ink-faint">
                      {shareUrl || 'No link yet'}
                    </code>
                    {shareUrl ? (
                      <CopyButton
                        value={shareUrl}
                        label="Copy"
                        copiedLabel="Copied"
                        variant="ghost"
                        size="sm"
                        className="min-h-0 border-l border-line"
                      />
                    ) : null}
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <ButtonLink href={previewHref} target="_blank" variant="outline" size="sm" className="h-9 min-h-0">
                      <ExternalLink className="h-3.5 w-3.5" /> {published ? 'View live' : 'Preview'}
                    </ButtonLink>
                    {published ? (
                      <Button variant="outline" size="sm" className="h-9 min-h-0" onClick={unpublish} loading={publishing}>
                        Take offline
                      </Button>
                    ) : (
                      <Button variant="vermilion" size="sm" className="h-9 min-h-0" onClick={publish} loading={publishing}>
                        <Send className="h-3.5 w-3.5" /> Publish
                      </Button>
                    )}
                  </div>
                  {shareUrl ? (
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(`${form.title} — you are invited.\n${shareUrl}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 flex h-9 items-center justify-center gap-1.5 border border-sage/40 bg-sage/10 font-mono text-[8px] uppercase tracking-[0.12em] text-[#53604A] transition-colors hover:bg-sage/20"
                    >
                      Share on WhatsApp
                    </a>
                  ) : null}
                  <p className="mt-2.5 text-[10px] leading-relaxed text-ink-faint">
                    {published
                      ? 'The link is live. Personal guest links in the guest list add a name to the welcome.'
                      : 'Draft. Only you can see it until you publish.'}
                  </p>
                </div>

                <div className="border border-line bg-paper p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-mono text-[7px] uppercase tracking-[0.13em] text-ink-faint">Guest allowance</p>
                      <p className="mt-1 font-display text-2xl tabular-nums leading-none">
                        {guestCount}<span className="text-base text-ink-faint">/{guestLimit}</span>
                      </p>
                    </div>
                    <ButtonLink href={`/dashboard/events/${eventId}/guests`} variant="outline" size="sm">
                      <Users className="h-3.5 w-3.5" /> Guest list
                    </ButtonLink>
                  </div>
                  <div className="mt-3 h-1.5 w-full overflow-hidden bg-paper-deep">
                    <div
                      className="h-full bg-vermilion"
                      style={{ width: `${Math.min(100, Math.round((guestCount / Math.max(guestLimit, 1)) * 100))}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[10px] leading-relaxed text-ink-faint">
                    {planName} plan · {Math.max(guestLimit - guestCount, 0)} more guests fit.
                  </p>
                </div>

                {status === 'ARCHIVED' ? (
                  <p className="border border-marigold/40 bg-marigold/10 px-3 py-2.5 text-[10.5px] leading-relaxed text-[#6b4e1e]">
                    This event is archived. Publishing will bring it back as a live invitation.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="border-t border-line px-4 py-4 sm:px-6">
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[7.5px] uppercase tracking-[0.1em] text-ink-faint">
                {saving ? 'Saving to Katha…' : saveError ? saveError : dirty ? 'Changes save automatically' : 'All changes saved'}
              </p>
              <button
                type="button"
                onClick={() => void persist()}
                className="font-mono text-[8px] uppercase tracking-[0.1em] text-ink-faint underline underline-offset-2 transition-colors hover:text-vermilion"
              >
                Save now
              </button>
            </div>
          </div>
        </section>

        <aside className="relative hidden min-w-0 xl:block">
          <div className="sticky top-[119px] px-8 py-7">
            <div className="mx-auto mb-4 flex max-w-[400px] items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-ink-faint">Live preview</p>
                <p className="mt-0.5 font-display text-xl leading-none tracking-[-0.03em]">
                  {published ? 'The live invitation' : 'A private draft'}
                </p>
              </div>
              <Link
                href={previewHref}
                target="_blank"
                className="inline-flex items-center gap-1 font-mono text-[7.5px] uppercase tracking-[0.1em] text-ink-faint transition-colors hover:text-vermilion"
              >
                Full page <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
            <StudioPreview form={form} watermark={watermark} />
            <p className="mx-auto mt-4 max-w-[400px] text-center font-mono text-[7px] uppercase leading-relaxed tracking-[0.1em] text-ink-faint">
              {watermark
                ? 'Katha watermark shows on the free plan · upgrade to remove'
                : 'Preview only · the live page has RSVP, wishes and directions built in'}
            </p>
          </div>
        </aside>
      </div>

      <section className="border-t border-line bg-paper-deep/60 px-4 py-6 xl:hidden">
        <div className="mx-auto max-w-[420px]">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-ink-faint">Live preview</p>
              <p className="mt-0.5 font-display text-xl leading-none tracking-[-0.03em]">On a phone</p>
            </div>
            <Link
              href={previewHref}
              target="_blank"
              className="font-mono text-[7.5px] uppercase tracking-[0.1em] text-vermilion underline underline-offset-2"
            >
              Open full page
            </Link>
          </div>
          <StudioPreview form={form} watermark={watermark} />
        </div>
      </section>

      <AiScanDialog
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        timezone={form.timezone}
        onApply={applyScan}
      />
    </div>
  );
}
