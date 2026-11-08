import type { InviteViewModel } from './invite';

function icsDate(value: string) {
  return new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function googleCalendarUrl(data: InviteViewModel) {
  const start = new Date(data.event.startsAt);
  const end = data.event.endsAt
    ? new Date(data.event.endsAt)
    : new Date(start.getTime() + 3 * 60 * 60 * 1000);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: data.event.title,
    dates: `${icsDate(start.toISOString())}/${icsDate(end.toISOString())}`,
    details: [data.event.tagline, data.event.story].filter(Boolean).join('\n\n').slice(0, 800),
    location: [data.event.venueName, data.event.address, data.event.city].filter(Boolean).join(', ')
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function downloadIcsHref(data: InviteViewModel) {
  const start = new Date(data.event.startsAt);
  const end = data.event.endsAt
    ? new Date(data.event.endsAt)
    : new Date(start.getTime() + 3 * 60 * 60 * 1000);
  const body = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Katha//Living Invitation//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${data.event.id}@katha.events`,
    `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(start.toISOString())}`,
    `DTEND:${icsDate(end.toISOString())}`,
    `SUMMARY:${escapeIcs(data.event.title)}`,
    `LOCATION:${escapeIcs([data.event.venueName, data.event.address, data.event.city].filter(Boolean).join(', '))}`,
    `DESCRIPTION:${escapeIcs(data.event.tagline ?? '')}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(body)}`;
}

function escapeIcs(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}
