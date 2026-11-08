'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  PartyPopper,
  Sparkles,
  Users
} from 'lucide-react';
import { toast } from 'sonner';
import { EVENT_TYPES, OCCASIONS, TEMPLATES, getTemplate } from '@/lib/templates';
import { formatEventDate, zonedDateTimeToIso } from '@/lib/format';
import { cn } from '@/lib/utils';
import { OccasionGlyph } from '@/components/marketing/occasion-glyph';
import { TemplateCover } from '@/components/templates/template-card';
import { Label, FieldError } from '@/components/ui/field';
import { Button } from '@/components/ui/button';

const STEPS = [
  { number: '01', label: 'The occasion', hint: 'What are we celebrating?' },
  { number: '02', label: 'The details', hint: 'When, where and who' },
  { number: '03', label: 'The design', hint: 'Find its face' },
  { number: '04', label: 'The first draft', hint: 'Review and begin' }
];

function defaultDate() {
  const date = new Date();
  date.setDate(date.getDate() + 60);
  return date.toISOString().slice(0, 10);
}

function prettyDate(date: string, time: string) {
  if (!date) return 'Date to be decided';
  const iso = zonedDateTimeToIso(`${date}T${time || '18:00'}`, 'Asia/Kolkata');
  if (!iso) return 'Date to be decided';
  return formatEventDate(iso, 'Asia/Kolkata');
}

function prettyTime(time: string) {
  if (!time) return 'Time to be decided';
  const [hour, minute] = time.split(':').map(Number);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const value = hour % 12 || 12;
  return `${value}:${String(minute).padStart(2, '0')} ${suffix}`;
}

export function EventWizard({
  initialType,
  initialTemplate,
  initialPlan
}: {
  initialType?: string;
  initialTemplate?: string;
  initialPlan?: string;
}) {
  const router = useRouter();
  const startTemplate = initialTemplate && TEMPLATES.some((template) => template.slug === initialTemplate)
    ? initialTemplate
    : undefined;
  const startType = EVENT_TYPES.some((type) => type.value === initialType)
    ? initialType!
    : 'WEDDING';
  const startTypeTemplate = EVENT_TYPES.find((type) => type.value === startType)?.templateSlug ?? 'gulmohar';

  const [step, setStep] = useState(0);
  const [type, setType] = useState(startType);
  const [templateSlug, setTemplateSlug] = useState(startTemplate ?? startTypeTemplate);
  const [title, setTitle] = useState('');
  const [hosts, setHosts] = useState('');
  const [date, setDate] = useState(defaultDate());
  const [time, setTime] = useState('18:30');
  const [venueName, setVenueName] = useState('');
  const [city, setCity] = useState('');
  const [tagline, setTagline] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const template = getTemplate(templateSlug);
  const occasion = OCCASIONS.find(
    (item) => item.slug.toUpperCase().replace('-', '_') === type
  );
  const hostList = hosts
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean)
    .slice(0, 6);

  const planLabel = initialPlan === 'ATELIER' ? 'Atelier' : initialPlan === 'UTSAV' ? 'Utsav' : 'Free';

  const titleSuggestions = useMemo(() => {
    switch (type) {
      case 'BIRTHDAY':
        return ['Maya turns seven', 'A very good birthday'];
      case 'ANNIVERSARY':
        return ['Twenty-five years of us', 'Still choosing each other'];
      case 'BABY_SHOWER':
        return ['A little one on the way', 'Godh Bharai'];
      case 'HOUSEWARMING':
        return ['Our new home', 'Griha Pravesh'];
      case 'CORPORATE':
        return ['The Long Table', 'An evening for people who build'];
      default:
        return ['Aarav & Meher', 'The beginning of always'];
    }
  }, [type]);

  function validateStep(index: number) {
    if (index === 0) {
      if (title.trim().length < 2) {
        setError('Give the celebration a name — you can change it later.');
        return false;
      }
      if (!type) {
        setError('Choose an occasion to begin.');
        return false;
      }
    }
    if (index === 1) {
      if (!date) {
        setError('Choose a date for the celebration.');
        return false;
      }
      const startsAt = zonedDateTimeToIso(`${date}T${time || '18:00'}`, 'Asia/Kolkata');
      if (!startsAt || new Date(startsAt).getTime() < new Date('2000-01-01').getTime()) {
        setError('That date looks a little off. Pick a valid date and time.');
        return false;
      }
    }
    setError(null);
    return true;
  }

  function goNext() {
    if (!validateStep(step)) return;
    setStep((current) => Math.min(3, current + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function goBack() {
    setError(null);
    setStep((current) => Math.max(0, current - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function chooseOccasion(value: string) {
    setType(value);
    const matched = EVENT_TYPES.find((item) => item.value === value);
    if (matched) setTemplateSlug(matched.templateSlug);
    setError(null);
  }

  async function createEvent() {
    if (!validateStep(0) || !validateStep(1)) return;
    setCreating(true);
    setError(null);
    setFieldErrors({});
    try {
      // The date and time fields are wall-clock values in India, not the
      // host's browser timezone. Convert explicitly so a host travelling
      // abroad still creates the celebration at the intended IST moment.
      const startsAt = zonedDateTimeToIso(`${date}T${time || '18:00'}`, 'Asia/Kolkata');
      if (!startsAt) throw new Error('The date or time is not valid.');
      const response = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          type,
          startsAt,
          timezone: 'Asia/Kolkata',
          tagline: tagline.trim(),
          hosts: hostList,
          venueName: venueName.trim(),
          city: city.trim(),
          templateSlug
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (payload?.details) setFieldErrors(payload.details);
        throw new Error(payload?.error || 'Could not create the event.');
      }
      const eventId = payload?.event?.id;
      toast.success('Your first draft is ready. Make it yours.');
      router.push(`/studio/${eventId}?welcome=1${initialPlan ? `&plan=${initialPlan}` : ''}`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create the event. Please try again.');
      setCreating(false);
    }
  }

  return (
    <div className="grid gap-5 px-4 py-5 md:px-7 md:py-7 xl:grid-cols-[1fr_390px]">
      <div className="min-w-0">
        <div className="border border-line bg-paper-light">
          <div className="no-scrollbar flex overflow-x-auto border-b border-line">
            {STEPS.map((item, index) => {
              const active = index === step;
              const complete = index < step;
              return (
                <button
                  key={item.number}
                  type="button"
                  onClick={() => {
                    if (index < step) setStep(index);
                  }}
                  disabled={index > step}
                  className={cn(
                    'group flex min-w-[160px] flex-1 items-center gap-3 border-r border-line px-4 py-3.5 text-left transition-colors last:border-r-0',
                    active ? 'bg-ink text-paper-light' : complete ? 'bg-paper hover:bg-paper-deep/40' : 'opacity-55'
                  )}
                >
                  <span
                    className={cn(
                      'grid h-7 w-7 shrink-0 place-items-center rounded-full border font-mono text-[8px]',
                      active
                        ? 'border-paper/30 bg-paper/10 text-paper'
                        : complete
                          ? 'border-sage/50 bg-sage/10 text-[#53604a]'
                          : 'border-line text-ink-faint'
                    )}
                  >
                    {complete ? <Check className="h-3 w-3" /> : item.number}
                  </span>
                  <span>
                    <span className="block font-mono text-[8px] uppercase tracking-[0.11em]">{item.label}</span>
                    <span className={cn('mt-0.5 block text-[9.5px]', active ? 'text-paper/55' : 'text-ink-faint')}>
                      {item.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="p-5 md:p-7">
            {step === 0 ? (
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-vermilion">First, the feeling</p>
                <h1 className="mt-2 font-display text-[clamp(2rem,4vw,3.2rem)] leading-[0.95] tracking-[-0.045em]">
                  What are we celebrating?
                </h1>
                <p className="mt-2 max-w-lg text-[12px] leading-relaxed text-ink-soft">
                  The occasion shapes the first design suggestion, the language and the little details
                  we’ll ask for later. You can change it whenever you like.
                </p>

                <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {EVENT_TYPES.map((item) => {
                    const selected = item.value === type;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => chooseOccasion(item.value)}
                        className={cn(
                          'group relative flex flex-col items-start border p-3 text-left transition-all',
                          selected
                            ? 'border-ink bg-ink text-paper-light shadow-sm'
                            : 'border-line bg-paper hover:-translate-y-0.5 hover:border-ink/30'
                        )}
                      >
                        <OccasionGlyph
                          occasion={item.templateSlug === 'mango-season'
                            ? 'birthday'
                            : item.templateSlug === 'house-of-new'
                              ? 'housewarming'
                              : item.templateSlug === 'the-first-year'
                                ? 'baby-shower'
                                : item.templateSlug === 'studio-27'
                                  ? 'corporate'
                                  : item.templateSlug === 'paper-moon'
                                    ? 'anniversary'
                                    : item.templateSlug === 'saanjh'
                                      ? 'engagement'
                                      : item.templateSlug === 'noor'
                                        ? 'nikah'
                                        : 'wedding'}
                          className={cn('h-8 w-8', selected ? 'text-marigold' : 'text-vermilion')}
                        />
                        <span className="mt-5 text-[11px] font-medium leading-tight">{item.label}</span>
                        <span className={cn('mt-1 font-mono text-[7px] uppercase tracking-[0.1em]', selected ? 'text-paper/50' : 'text-ink-faint')}>
                          {getTemplate(item.templateSlug).name}
                        </span>
                        {selected ? (
                          <span className="absolute right-2.5 top-2.5 grid h-4 w-4 place-items-center rounded-full bg-marigold text-ink">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-7">
                  <Label htmlFor="event-title" hint="You can refine this in the studio">
                    Name the celebration
                  </Label>
                  <input
                    id="event-title"
                    value={title}
                    onChange={(event) => {
                      setTitle(event.target.value);
                      setError(null);
                    }}
                    placeholder={titleSuggestions[0]}
                    maxLength={100}
                    className="input font-display text-[22px] tracking-[-0.03em]"
                    autoComplete="off"
                  />
                  <FieldError>{fieldErrors.title?.[0] ?? (error && step === 0 ? error : undefined)}</FieldError>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {titleSuggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => {
                          setTitle(suggestion);
                          setError(null);
                        }}
                        className="rounded-full border border-line bg-paper px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.08em] text-ink-faint transition-colors hover:border-ink/30 hover:text-ink"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {step === 1 ? (
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-vermilion">The practical magic</p>
                <h1 className="mt-2 font-display text-[clamp(2rem,4vw,3.2rem)] leading-[0.95] tracking-[-0.045em]">
                  When and where?
                </h1>
                <p className="mt-2 max-w-lg text-[12px] leading-relaxed text-ink-soft">
                  Enough detail to save the date. The venue can be a garden, a boardroom, a grandmother’s
                  house — or a question mark for now.
                </p>

                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="event-date">Date</Label>
                    <input
                      id="event-date"
                      type="date"
                      value={date}
                      onChange={(event) => {
                        setDate(event.target.value);
                        setError(null);
                      }}
                      className="input"
                    />
                  </div>
                  <div>
                    <Label htmlFor="event-time">Start time</Label>
                    <input
                      id="event-time"
                      type="time"
                      value={time}
                      onChange={(event) => {
                        setTime(event.target.value);
                        setError(null);
                      }}
                      className="input"
                    />
                  </div>
                  <div>
                    <Label htmlFor="event-venue" hint="Optional">
                      Venue
                    </Label>
                    <input
                      id="event-venue"
                      value={venueName}
                      onChange={(event) => setVenueName(event.target.value)}
                      placeholder="The Courtyard, Rambagh Palace"
                      className="input"
                      maxLength={120}
                    />
                  </div>
                  <div>
                    <Label htmlFor="event-city" hint="Optional">
                      City
                    </Label>
                    <input
                      id="event-city"
                      value={city}
                      onChange={(event) => setCity(event.target.value)}
                      placeholder="Jaipur"
                      className="input"
                      maxLength={80}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="event-hosts" hint="Separate names with commas">
                      Hosted by
                    </Label>
                    <input
                      id="event-hosts"
                      value={hosts}
                      onChange={(event) => setHosts(event.target.value)}
                      placeholder="Aarav Khanna, Meher Kapoor"
                      className="input"
                    />
                    {hostList.length ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {hostList.map((host) => (
                          <span key={host} className="inline-flex items-center gap-1 border border-line bg-paper px-2 py-1 font-mono text-[8px] uppercase tracking-[0.08em] text-ink-soft">
                            <Users className="h-2.5 w-2.5" /> {host}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="event-tagline" hint="Optional">
                      A line under the names
                    </Label>
                    <input
                      id="event-tagline"
                      value={tagline}
                      onChange={(event) => setTagline(event.target.value)}
                      placeholder="Are getting married — and saving you a seat."
                      className="input"
                      maxLength={140}
                    />
                  </div>
                </div>
                <FieldError>{error && step === 1 ? error : undefined}</FieldError>
              </div>
            ) : null}

            {step === 2 ? (
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-vermilion">The face of the story</p>
                <h1 className="mt-2 font-display text-[clamp(2rem,4vw,3.2rem)] leading-[0.95] tracking-[-0.045em]">
                  Choose its first face.
                </h1>
                <p className="mt-2 max-w-lg text-[12px] leading-relaxed text-ink-soft">
                  Eight original directions, drawn in-house. Pick one now; you can swap it, rewrite it
                  and repaint it later without losing a single word.
                </p>

                <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {TEMPLATES.map((item) => {
                    const selected = item.slug === templateSlug;
                    return (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => setTemplateSlug(item.slug)}
                        className={cn(
                          'group relative overflow-hidden border p-1.5 text-left transition-all',
                          selected
                            ? 'border-ink bg-ink'
                            : 'border-line bg-paper hover:-translate-y-0.5 hover:border-ink/30'
                        )}
                        aria-pressed={selected}
                      >
                        <TemplateCover
                          template={item}
                          className="aspect-[4/5] w-full"
                          showText={false}
                          showStamp={false}
                        />
                        <div className="flex items-center justify-between gap-1 px-1 pb-0.5 pt-1.5">
                          <span className={cn('truncate font-display text-[14px] leading-none', selected ? 'text-paper-light' : 'text-ink')}>
                            {item.name}
                          </span>
                          {selected ? (
                            <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-marigold text-ink">
                              <Check className="h-2.5 w-2.5" />
                            </span>
                          ) : (
                            <span className="font-mono text-[6px] uppercase tracking-[0.1em] text-ink-faint">
                              {item.occasionLabel}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 border border-line bg-paper p-4">
                  <div className="flex items-start gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center border border-line" style={{ background: template.palette.bg, color: template.palette.accent }}>
                      <Sparkles className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-display text-lg leading-tight">
                        {template.name} <span className="font-devanagari text-xs text-ink-faint">{template.nativeName}</span>
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-ink-faint">{template.mood}</p>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-vermilion">Everything begins as a draft</p>
                <h1 className="mt-2 font-display text-[clamp(2rem,4vw,3.2rem)] leading-[0.95] tracking-[-0.045em]">
                  Ready when you are.
                </h1>
                <p className="mt-2 max-w-lg text-[12px] leading-relaxed text-ink-soft">
                  We’ll create a private invitation workspace. Nothing is public until you publish,
                  and you can keep editing until the last guest arrives.
                </p>

                <div className="mt-6 divide-y divide-line border-y border-line">
                  {[
                    ['Celebration', title || 'Untitled celebration'],
                    ['Occasion', occasion?.name ?? type],
                    ['Date', `${prettyDate(date, time)} · ${prettyTime(time)}`],
                    ['Venue', [venueName, city].filter(Boolean).join(', ') || 'Still being decided'],
                    ['Hosts', hostList.length ? hostList.join(' & ') : 'You'],
                    ['Design', `${template.name} · ${template.occasionLabel}`],
                    ['Plan', `${planLabel} · change any time`]
                  ].map(([label, value]) => (
                    <div key={label} className="grid grid-cols-[110px_1fr] gap-4 py-3">
                      <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">{label}</span>
                      <span className="text-[12px] leading-snug">{value}</span>
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex items-start gap-3 border border-[#d8c9a7] bg-[#f6ecd2] p-4">
                  <PartyPopper className="mt-0.5 h-4 w-4 shrink-0 text-[#8a5b16]" />
                  <div>
                    <p className="text-[11.5px] font-medium text-[#453113]">What happens next?</p>
                    <p className="mt-1 text-[10.5px] leading-relaxed text-[#6b5733]">
                      You’ll land in the studio with a live preview. Add the story, schedule and guest
                      list, then publish whenever it feels ready. The Free plan holds 25 guests and a
                      quiet Katha watermark.
                    </p>
                  </div>
                </div>

                {error ? (
                  <p role="alert" className="mt-4 border border-vermilion/30 bg-vermilion/5 px-3 py-2 text-[11px] text-vermilion">
                    {error}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-line bg-paper px-5 py-4 md:px-7">
            {step > 0 ? (
              <Button type="button" variant="ghost" size="sm" onClick={goBack} disabled={creating}>
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </Button>
            ) : (
              <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">
                Step 01 of 04
              </span>
            )}
            {step < 3 ? (
              <Button type="button" variant="vermilion" size="sm" onClick={goNext}>
                Continue <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button type="button" variant="vermilion" size="sm" onClick={createEvent} loading={creating}>
                {creating ? null : <Sparkles className="h-3.5 w-3.5" />}
                Create the invitation
              </Button>
            )}
          </div>
        </div>

        <p className="mt-4 flex items-center justify-center gap-2 text-center font-mono text-[7px] uppercase tracking-[0.11em] text-ink-faint">
          <CheckCircle2 className="h-3 w-3" /> No card required · Free plan · Publish when ready
        </p>
      </div>

      <aside className="hidden xl:block">
        <div className="sticky top-[84px] border border-line bg-paper-light p-4">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[8px] uppercase tracking-[0.15em] text-ink-faint">A first glimpse</p>
            <span className="font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">Live preview</span>
          </div>
          <div className="mt-3 border p-1.5" style={{ borderColor: template.palette.line, background: template.palette.surface }}>
            <TemplateCover template={template} className="aspect-[4/5] w-full" showText={false} showStamp={false} />
            <div className="px-3 pb-4 pt-3 text-center" style={{ color: template.palette.ink }}>
              <p className="font-mono text-[6px] uppercase tracking-[0.2em]" style={{ color: template.palette.accent }}>
                {template.preview.eyebrow}
              </p>
              <p className={cn('mt-2 leading-[0.95] tracking-[-0.04em]', template.displayStyle === 'serif' ? 'font-display text-[27px]' : 'font-sans text-[25px] font-semibold')}>
                {title || 'Your celebration'}
              </p>
              <p className="mt-2 font-mono text-[6.5px] uppercase tracking-[0.12em]" style={{ color: template.palette.muted }}>
                {prettyDate(date, time)}
              </p>
              <p className="mt-1 text-[9px]" style={{ color: template.palette.muted }}>
                {[venueName, city].filter(Boolean).join(', ') || 'Somewhere worth gathering'}
              </p>
              {hostList.length ? (
                <p className="mt-3 border-t pt-2 font-mono text-[6.5px] uppercase tracking-[0.12em]" style={{ borderColor: `${template.palette.ink}18`, color: template.palette.muted }}>
                  {hostList.join(' · ')}
                </p>
              ) : null}
            </div>
          </div>
          <div className="mt-3 space-y-2 font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">
            <p className="flex items-center gap-2"><Check className="h-3 w-3 text-[#68785A]" /> RSVP, wishes &amp; guest links</p>
            <p className="flex items-center gap-2"><Check className="h-3 w-3 text-[#68785A]" /> Check-in desk with QR passes</p>
            <p className="flex items-center gap-2"><Check className="h-3 w-3 text-[#68785A]" /> Maps, calendar &amp; WhatsApp</p>
          </div>
          <div className="mt-4 border-t border-line pt-3">
            <p className="font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">Selected occasion</p>
            <p className="mt-1 font-display text-xl">{occasion?.name ?? 'Celebration'}</p>
            <p className="mt-1 text-[10px] leading-relaxed text-ink-faint">{occasion?.line}</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
