'use client';

import { CalendarDays, MapPin, Sparkles } from 'lucide-react';
import { TemplateArt } from '@/components/art/template-art';
import { eventTypeLabel, getTemplate } from '@/lib/templates';
import type { StudioForm } from './types';

function splitHosts(value: string) {
  return value
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean);
}

function friendlyDate(value: string) {
  if (!value) return 'Date to be announced';
  const [date] = value.split('T');
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return 'Date to be announced';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(parsed);
}

function friendlyTime(value: string) {
  if (!value) return '';
  const [, time] = value.split('T');
  if (!time) return '';
  const [hourRaw, minute = '00'] = time.split(':');
  const hour = Number(hourRaw);
  if (Number.isNaN(hour)) return '';
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const display = hour % 12 || 12;
  return `${display}:${minute} ${suffix}`;
}

export function StudioPreview({ form, watermark }: { form: StudioForm; watermark: boolean }) {
  const template = getTemplate(form.templateSlug);
  const p = template.palette;
  const hosts = splitHosts(form.hosts);
  const date = friendlyDate(form.startsAt);
  const time = friendlyTime(form.startsAt);
  const venue = [form.venueName, form.city].filter(Boolean).join(', ');
  const hasArt = template.motif;

  return (
    <div className="mx-auto h-[calc(100vh-150px)] min-h-[560px] max-h-[780px] w-full max-w-[400px]">
      <div
        className="flex h-full flex-col overflow-hidden rounded-[26px] border-[6px] border-ink shadow-lift"
        style={{ background: p.surface, color: p.ink }}
      >
        <div className="relative h-[53%] shrink-0 overflow-hidden" style={{ background: p.bg }}>
          {hasArt ? <TemplateArt template={template} className="absolute inset-0 h-full w-full" /> : null}
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(to bottom, ${p.bg}55 0%, transparent 28%, ${p.bg}10 52%, ${p.bg} 100%)`
            }}
          />
          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
            <span className="font-mono text-[7px] uppercase tracking-[0.2em]" style={{ color: p.muted }}>
              Katha · {template.name}
            </span>
            <span
              className="border px-1.5 py-0.5 font-mono text-[6px] uppercase tracking-[0.14em]"
              style={{ borderColor: `${p.ink}30`, color: p.accent }}
            >
              Preview
            </span>
          </div>

          <div className="absolute inset-x-0 bottom-0 px-5 pb-6 text-center">
            <p className="font-mono text-[7px] uppercase tracking-[0.22em]" style={{ color: p.accent }}>
              {form.eyebrow || eventTypeLabel(form.type)}
            </p>
            {hosts.length ? (
              <p className="mt-3 font-mono text-[7px] uppercase tracking-[0.18em]" style={{ color: p.muted }}>
                {hosts.join('  ·  ')}
              </p>
            ) : null}
            <h2 className="mt-2 font-display text-[clamp(2rem,7vw,2.9rem)] leading-[0.9] tracking-[-0.05em]" style={{ color: p.ink }}>
              {form.title || 'Your celebration'}
            </h2>
            <div className="mx-auto mt-3 h-px w-10" style={{ background: p.accent }} />
            <p className="mt-3 font-mono text-[7px] uppercase tracking-[0.14em]" style={{ color: p.muted }}>
              {date}
              {form.city ? ` · ${form.city}` : ''}
            </p>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
          <div className="text-center">
            <p className="font-mono text-[6.5px] uppercase tracking-[0.2em]" style={{ color: p.accent }}>
              {eventTypeLabel(form.type)}
            </p>
            <p className="mt-2 font-display text-[15px] leading-relaxed" style={{ color: p.ink }}>
              {form.message || form.tagline || 'A celebration is better with you in it.'}
            </p>
          </div>

          {form.quote ? (
            <blockquote
              className="mt-4 border-y px-3 py-3 text-center font-display text-[13px] italic leading-relaxed"
              style={{ borderColor: `${p.ink}20`, color: p.muted }}
            >
              “{form.quote}”
            </blockquote>
          ) : null}

          <div className="mt-5 grid grid-cols-2 gap-3 border-t pt-4" style={{ borderColor: `${p.ink}20` }}>
            <div>
              <p className="flex items-center gap-1 font-mono text-[6px] uppercase tracking-[0.15em]" style={{ color: p.muted }}>
                <CalendarDays className="h-2.5 w-2.5" /> When
              </p>
              <p className="mt-1.5 text-[10px] leading-relaxed" style={{ color: p.ink }}>
                {date}
                {time ? ` · ${time}` : ''}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 font-mono text-[6px] uppercase tracking-[0.15em]" style={{ color: p.muted }}>
                <MapPin className="h-2.5 w-2.5" /> Where
              </p>
              <p className="mt-1.5 text-[10px] leading-relaxed" style={{ color: p.ink }}>
                {venue || 'Venue to be announced'}
              </p>
            </div>
          </div>

          {form.agenda.length ? (
            <div className="mt-4 border-t pt-4" style={{ borderColor: `${p.ink}20` }}>
              <p className="font-mono text-[6px] uppercase tracking-[0.16em]" style={{ color: p.muted }}>
                The order of the day
              </p>
              <ul className="mt-2 space-y-2">
                {form.agenda.slice(0, 4).map((item, index) => (
                  <li key={index} className="flex gap-2.5">
                    <span className="w-11 shrink-0 font-mono text-[6.5px] uppercase tracking-[0.06em]" style={{ color: p.accent }}>
                      {item.time || '—'}
                    </span>
                    <span className="text-[9.5px] leading-snug" style={{ color: p.ink }}>
                      {item.title || 'A moment'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {form.dressCode || form.hashtag ? (
            <div className="mt-4 flex flex-wrap justify-center gap-1.5 border-t pt-4" style={{ borderColor: `${p.ink}20` }}>
              {form.dressCode ? (
                <span
                  className="border px-2 py-1 font-mono text-[6px] uppercase tracking-[0.1em]"
                  style={{ borderColor: `${p.ink}25`, color: p.muted }}
                >
                  Dress · {form.dressCode}
                </span>
              ) : null}
              {form.hashtag ? (
                <span
                  className="border px-2 py-1 font-mono text-[6px] uppercase tracking-[0.1em]"
                  style={{ borderColor: `${p.ink}25`, color: p.muted }}
                >
                  {form.hashtag.startsWith('#') ? form.hashtag : `#${form.hashtag}`}
                </span>
              ) : null}
            </div>
          ) : null}

          {form.allowRsvp ? (
            <div className="mt-5">
              <div
                className="flex h-9 items-center justify-center font-mono text-[7px] uppercase tracking-[0.16em]"
                style={{ background: p.ink, color: p.bg }}
              >
                RSVP on the live invitation
              </div>
            </div>
          ) : null}

          {watermark ? (
            <p className="mt-4 flex items-center justify-center gap-1 font-mono text-[6px] uppercase tracking-[0.14em]" style={{ color: p.muted }}>
              <Sparkles className="h-2 w-2" /> Made with Katha
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
