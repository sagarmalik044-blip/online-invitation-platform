export function formatCurrency(cents: number, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0
  }).format(cents / 100);
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat('en-IN').format(value);
}

export function safeTimezone(timezone?: string | null) {
  if (!timezone) return 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date());
    return timezone;
  } catch {
    return 'Asia/Kolkata';
  }
}

export function formatEventDate(
  date: Date | string,
  timezone?: string | null,
  options: Intl.DateTimeFormatOptions = {}
) {
  const value = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: safeTimezone(timezone),
    ...options
  }).format(value);
}

export function formatEventTime(date: Date | string, timezone?: string | null) {
  const value = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: safeTimezone(timezone)
  })
    .format(value)
    .toUpperCase()
    .replace(' ', '');
}

export function formatDateRange(start: Date | string, end?: Date | string | null, timezone?: string | null) {
  const startDate = typeof start === 'string' ? new Date(start) : start;
  if (!end) return formatEventDate(startDate, timezone);
  const endDate = typeof end === 'string' ? new Date(end) : end;
  const tz = safeTimezone(timezone);
  const startDay = new Intl.DateTimeFormat('en-IN', { day: 'numeric', timeZone: tz }).format(startDate);
  const endDay = new Intl.DateTimeFormat('en-IN', { day: 'numeric', timeZone: tz }).format(endDate);
  const startMonth = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: tz }).format(startDate);
  const endMonth = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: tz }).format(endDate);
  const startYear = new Intl.DateTimeFormat('en-IN', { year: 'numeric', timeZone: tz }).format(startDate);
  const endYear = new Intl.DateTimeFormat('en-IN', { year: 'numeric', timeZone: tz }).format(endDate);
  if (startYear !== endYear) return `${startDay} ${startMonth} ${startYear} — ${endDay} ${endMonth} ${endYear}`;
  if (startMonth !== endMonth) return `${startDay} ${startMonth} — ${endDay} ${endMonth} ${endYear}`;
  return `${startDay}–${endDay} ${startMonth} ${endYear}`;
}

export function formatDateTime(date: Date | string, timezone?: string | null) {
  return `${formatEventDate(date, timezone)} · ${formatEventTime(date, timezone)}`;
}

/**
 * Convert a `datetime-local` value (wall-clock time in the event's timezone)
 * to a UTC ISO string. This keeps the date correct even when the host is
 * travelling and their browser sits in another timezone.
 */
export function zonedDateTimeToIso(local: string, timezone?: string | null) {
  const match = local.trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  const guess = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute)
  );
  if (Number.isNaN(guess)) return null;

  const tz = safeTimezone(timezone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(new Date(guess));
  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const represented = Date.UTC(
    Number(lookup.year),
    Number(lookup.month) - 1,
    Number(lookup.day),
    Number(lookup.hour),
    Number(lookup.minute)
  );
  if (Number.isNaN(represented)) return null;
  const offset = represented - guess;
  return new Date(guess - offset).toISOString();
}

export function toDateTimeLocal(date: Date | string, timezone?: string | null) {
  const value = typeof date === 'string' ? new Date(date) : date;
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: safeTimezone(timezone)
  }).formatToParts(value);
  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${lookup.year}-${lookup.month}-${lookup.day}T${lookup.hour}:${lookup.minute}`;
}

export function plural(count: number, singular: string, pluralWord?: string) {
  return `${formatNumber(count)} ${count === 1 ? singular : pluralWord ?? `${singular}s`}`;
}

export function percent(part: number, whole: number) {
  if (!whole) return 0;
  return Math.round((part / whole) * 100);
}

export function countdownParts(target: Date | string, now = new Date()) {
  const end = typeof target === 'string' ? new Date(target) : target;
  const diff = Math.max(0, end.getTime() - now.getTime());
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  const seconds = Math.floor((diff % 60_000) / 1000);
  return { days, hours, minutes, seconds, ended: diff === 0 };
}

export function maskPhone(phone?: string | null) {
  if (!phone) return '—';
  const digits = phone.replace(/[^\d+]/g, '');
  if (digits.length < 5) return digits;
  return `${digits.slice(0, 3)}·····${digits.slice(-3)}`;
}
