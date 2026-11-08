'use client';

import { useId, useState } from 'react';
import { CalendarPlus, Check, Loader2, Minus, Users } from 'lucide-react';
import type { InviteViewModel } from '@/lib/invite';
import { googleCalendarUrl } from '@/lib/calendar';
import { toast } from 'sonner';

type Response = 'ATTENDING' | 'DECLINED' | 'MAYBE';

const OPTIONS: Array<{ value: Response; label: string; sub: string }> = [
  { value: 'ATTENDING', label: 'Joyfully accept', sub: 'I’ll be there' },
  { value: 'MAYBE', label: 'Still deciding', sub: 'Save my place' },
  { value: 'DECLINED', label: 'Regretfully decline', sub: 'Sending love anyway' }
];

export function RsvpForm({ data }: { data: InviteViewModel }) {
  const p = data.template.palette;
  const formId = useId();
  const guest = data.guest;
  const maxParty = Math.max(1, 1 + (guest?.plusOnesAllowed ?? 4));
  const initial = guest?.rsvp;

  const [response, setResponse] = useState<Response | ''>((initial?.response as Response) ?? '');
  const [name, setName] = useState(guest?.name ?? '');
  const [phone, setPhone] = useState('');
  const [attendees, setAttendees] = useState(initial?.attendees ?? 1);
  const [meal, setMeal] = useState(initial?.mealPreference ?? '');
  const [message, setMessage] = useState(initial?.message ?? '');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState<Response | null>(null);
  const [error, setError] = useState('');

  const deadlinePassed = data.invitation.rsvpDeadline
    ? new Date(data.invitation.rsvpDeadline).getTime() < Date.now()
    : false;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!response) {
      setError('Please choose a response.');
      return;
    }
    if (!guest && !name.trim()) {
      setError('Please tell us your name.');
      return;
    }
    if (!guest && phone.replace(/\D/g, '').length < 8) {
      setError('Please add a phone number so the hosts can reach you.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/rsvp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shareSlug: data.invitation.shareSlug,
          guestToken: guest?.token,
          name: guest?.name ?? name,
          phone: phone || undefined,
          response,
          attendees: response === 'DECLINED' ? 1 : attendees,
          mealPreference: response === 'ATTENDING' ? meal : '',
          message
        })
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Could not send your RSVP.');
      setSubmitted(response);
      toast.success('Your RSVP is with the hosts');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send your RSVP.');
    } finally {
      setLoading(false);
    }
  }

  if (deadlinePassed) {
    return (
      <div className="invite-card p-7 md:p-9">
        <p className="invite-mono" style={{ color: p.muted }}>RSVP closed</p>
        <p className="invite-display mt-3 text-3xl leading-tight">
          The guest list is with the hosts now.
        </p>
        <p className="invite-body mt-3 text-sm leading-relaxed" style={{ color: p.muted }}>
          Please message {data.event.hosts[0] ?? 'the host'} directly if your plans change. We would
          still love to see you.
        </p>
      </div>
    );
  }

  if (submitted) {
    const first = (guest?.name ?? name).split(' ')[0] || 'friend';
    return (
      <div className="invite-card relative overflow-hidden p-7 md:p-9">
        <div
          aria-hidden
          className="absolute -right-12 -top-12 h-36 w-36 rounded-full"
          style={{ background: p.glow, opacity: 0.7 }}
        />
        <span
          className="grid h-11 w-11 place-items-center rounded-full"
          style={{ background: p.accent, color: p.bg }}
        >
          <Check className="h-5 w-5" aria-hidden />
        </span>
        <p className="invite-mono mt-6" style={{ color: p.accent }}>
          {submitted === 'ATTENDING' ? 'Response received' : submitted === 'DECLINED' ? 'With regret' : 'Noted'}
        </p>
        <h3 className="invite-display mt-2 text-[clamp(1.8rem,4vw,2.7rem)] leading-[1.02]">
          {submitted === 'ATTENDING'
            ? `We can’t wait to see you, ${first}.`
            : submitted === 'DECLINED'
              ? `You’ll be missed, ${first}.`
              : `We’ve saved your place, ${first}.`}
        </h3>
        <p className="invite-body mt-3 max-w-md text-sm leading-relaxed" style={{ color: p.muted }}>
          {submitted === 'ATTENDING'
            ? `The hosts have your reply${attendees > 1 ? ` for ${attendees} guests` : ''}. Bring your appetite and your favourite stories.`
            : 'Thank you for letting the hosts know. A little note goes a long way — leave a wish below if you’d like.'}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href={googleCalendarUrl(data)}
            target="_blank"
            rel="noreferrer"
            className="invite-button"
            style={{ background: p.ink, color: p.bg, borderColor: p.ink }}
          >
            <CalendarPlus aria-hidden className="h-3.5 w-3.5" />
            Add to calendar
          </a>
          <button
            type="button"
            onClick={() => setSubmitted(null)}
            className="invite-button invite-button-outline"
          >
            Update response
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="invite-card relative overflow-hidden p-6 md:p-8" noValidate>
      {guest ? (
        <div className="mb-6 flex items-center gap-3 border-b pb-5" style={{ borderColor: `${p.ink}22` }}>
          <span
            className="grid h-9 w-9 place-items-center rounded-full font-mono text-[11px]"
            style={{ background: p.glow, color: p.ink }}
          >
            {guest.name
              .split(' ')
              .slice(0, 2)
              .map((part) => part[0])
              .join('')}
          </span>
          <div>
            <p className="invite-body text-sm font-medium">{guest.name}</p>
            <p className="invite-mono mt-0.5" style={{ color: p.muted }}>
              A seat is saved in your name
            </p>
          </div>
        </div>
      ) : (
        <div className="mb-6 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${formId}-name`} className="invite-mono mb-2 block" style={{ color: p.muted }}>
              Your name
            </label>
            <input
              id={`${formId}-name`}
              className="invite-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Full name"
              autoComplete="name"
              required
            />
          </div>
          <div>
            <label htmlFor={`${formId}-phone`} className="invite-mono mb-2 block" style={{ color: p.muted }}>
              Phone / WhatsApp
            </label>
            <input
              id={`${formId}-phone`}
              className="invite-input"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+91"
              inputMode="tel"
              autoComplete="tel"
              required
            />
          </div>
        </div>
      )}

      <fieldset>
        <legend className="invite-mono mb-3" style={{ color: p.muted }}>
          Your response
        </legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {OPTIONS.map((option) => {
            const active = response === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setResponse(option.value)}
                aria-pressed={active}
                className="border px-4 py-3 text-left transition-all duration-200"
                style={{
                  borderColor: active ? p.ink : `${p.ink}2e`,
                  background: active ? p.ink : 'transparent',
                  color: active ? p.bg : p.ink
                }}
              >
                <span className="block font-display text-[15px] leading-tight">{option.label}</span>
                <span
                  className="mt-1 block font-mono text-[8px] uppercase tracking-[0.12em]"
                  style={{ color: active ? `${p.bg}BB` : p.muted }}
                >
                  {option.sub}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {response === 'ATTENDING' ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor={`${formId}-party`} className="invite-mono mb-2 block" style={{ color: p.muted }}>
              <Users aria-hidden className="mr-1 inline h-3 w-3" />
              How many of you?
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="One fewer guest"
                onClick={() => setAttendees((value) => Math.max(1, value - 1))}
                className="grid h-9 w-9 place-items-center border"
                style={{ borderColor: `${p.ink}33` }}
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <select
                id={`${formId}-party`}
                value={attendees}
                onChange={(event) => setAttendees(Number(event.target.value))}
                className="invite-input w-20 text-center"
              >
                {Array.from({ length: maxParty }, (_, index) => index + 1).map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="One more guest"
                onClick={() => setAttendees((value) => Math.min(maxParty, value + 1))}
                className="grid h-9 w-9 place-items-center border"
                style={{ borderColor: `${p.ink}33` }}
              >
                <span aria-hidden className="text-lg leading-none">+</span>
              </button>
            </div>
            {guest && guest.plusOnesAllowed > 0 ? (
              <p className="mt-1.5 text-[10px]" style={{ color: p.muted }}>
                Up to {guest.plusOnesAllowed} plus-one{guest.plusOnesAllowed > 1 ? 's' : ''} included.
              </p>
            ) : null}
          </div>
          <div>
            <label htmlFor={`${formId}-meal`} className="invite-mono mb-2 block" style={{ color: p.muted }}>
              Meal preference
            </label>
            <select
              id={`${formId}-meal`}
              value={meal}
              onChange={(event) => setMeal(event.target.value)}
              className="invite-input"
            >
              <option value="">No preference</option>
              <option value="Vegetarian">Vegetarian</option>
              <option value="Jain">Jain</option>
              <option value="Vegan">Vegan</option>
              <option value="Non-vegetarian">Non-vegetarian</option>
              <option value="Eggetarian">Eggetarian</option>
            </select>
          </div>
        </div>
      ) : null}

      <div className="mt-6">
        <label htmlFor={`${formId}-note`} className="invite-mono mb-2 block" style={{ color: p.muted }}>
          A note for the hosts <span className="normal-case tracking-normal">(optional)</span>
        </label>
        <textarea
          id={`${formId}-note`}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          className="invite-input"
          placeholder="Anything we should know — allergies, a song request, a memory…"
          rows={3}
          maxLength={600}
        />
      </div>

      {error ? (
        <p role="alert" className="mt-4 text-[12px]" style={{ color: p.accent }}>
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={loading}
        className="invite-button mt-6 w-full disabled:opacity-60"
        style={{ background: p.accent, borderColor: p.accent, color: '#FFF9F0' }}
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        {loading ? 'Sending your reply…' : 'Send my response'}
      </button>
      <p className="mt-3 text-center text-[10px] leading-relaxed" style={{ color: p.muted }}>
        Your details stay with the hosts. No spam, no group chats.
      </p>
    </form>
  );
}
