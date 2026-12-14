import { z } from '../openapi.ts';

/**
 * Local event times (API_CONVENTIONS §4).
 *
 * "Timestamps are ISO 8601 UTC (`2026-11-08T10:15:00Z`). Local event times are sent as
 * `{ local: \"2026-12-12T19:30\", timeZone: \"Asia/Kolkata\" }`."
 *
 * The wall-clock time the host typed and the IANA zone it belongs to travel together; the
 * server converts the pair to one UTC instant (`localDateTimeToUtc`) and stores that instant
 * (`timestamptz`). The conversion is a pure function of the pair — no ambient zone, no
 * `Date.now()` — so a replay or a test produces the same instant on every machine.
 *
 * Rejected at the edge:
 *  - a `local` that is not `YYYY-MM-DDTHH:mm(:ss)`;
 *  - an impossible calendar date or clock time (`2026-02-30T10:00`, `25:00`);
 *  - a `timeZone` that `Intl` does not recognise as an IANA zone;
 *  - a wall-clock time that does not exist in that zone (the spring-forward DST gap).
 */

const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

export interface LocalDateTime {
  readonly local: string;
  readonly timeZone: string;
}

/** `Intl` knows the zone name (IANA database shipped with Node). */
export function isValidTimeZone(timeZone: string): boolean {
  if (timeZone.length === 0 || timeZone.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

interface WallClock {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/** The wall clock shown in `timeZone` at the UTC instant `utcMs`. */
function wallClockAt(utcMs: number, timeZone: string): WallClock | null {
  const parts = formatterFor(timeZone).formatToParts(new Date(utcMs));
  const values: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
  for (const part of parts) {
    if (part.type === 'literal') continue;
    const value = Number(part.value);
    if (!Number.isFinite(value)) return null;
    values[part.type] = value;
  }
  const { year, month, day, hour, minute, second } = values;
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    hour === undefined ||
    minute === undefined ||
    second === undefined
  ) {
    return null;
  }
  return { year, month, day, hour, minute, second };
}

/** Zone offset in milliseconds at a UTC instant: wall clock minus UTC (`Asia/Kolkata` = +5.5 h). */
function offsetMsAt(utcMs: number, timeZone: string): number | null {
  const wall = wallClockAt(utcMs, timeZone);
  if (wall === null) return null;
  const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second);
  return asUtc - utcMs;
}

/**
 * Convert `{ local, timeZone }` to the UTC instant it denotes, or `null` when the pair does
 * not denote one real instant. Two passes handle DST: the offset is measured at the naive
 * instant, then re-measured at the corrected instant; a round trip rejects a wall time that
 * falls in a spring-forward gap.
 */
export function localDateTimeToUtc(input: LocalDateTime): Date | null {
  const match = LOCAL_PATTERN.exec(input.local);
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] === undefined ? 0 : Number(match[6]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  const naive = Date.UTC(year, month - 1, day, hour, minute, second);
  const naiveDate = new Date(naive);
  if (
    naiveDate.getUTCFullYear() !== year ||
    naiveDate.getUTCMonth() !== month - 1 ||
    naiveDate.getUTCDate() !== day ||
    naiveDate.getUTCHours() !== hour ||
    naiveDate.getUTCMinutes() !== minute ||
    naiveDate.getUTCSeconds() !== second
  ) {
    // Date.UTC normalises impossible dates (2026-02-30 → 2026-03-02); the input said another day.
    return null;
  }

  if (!isValidTimeZone(input.timeZone)) return null;

  const firstOffset = offsetMsAt(naive, input.timeZone);
  if (firstOffset === null) return null;
  const guess = naive - firstOffset;
  const secondOffset = offsetMsAt(guess, input.timeZone);
  if (secondOffset === null) return null;
  const utc = naive - secondOffset;

  const roundTrip = wallClockAt(utc, input.timeZone);
  if (
    roundTrip === null ||
    roundTrip.year !== year ||
    roundTrip.month !== month ||
    roundTrip.day !== day ||
    roundTrip.hour !== hour ||
    roundTrip.minute !== minute ||
    roundTrip.second !== second
  ) {
    // The wall time does not exist in the zone (DST gap) — reject rather than shift silently.
    return null;
  }
  return new Date(utc);
}

export const localDateTimeSchema = z
  .strictObject({
    /** `YYYY-MM-DDTHH:mm` or `YYYY-MM-DDTHH:mm:ss` — the host's wall-clock time. */
    local: z
      .string()
      .regex(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/,
        'local must be YYYY-MM-DDTHH:mm or YYYY-MM-DDTHH:mm:ss',
      ),
    /** IANA time zone name, e.g. `Asia/Kolkata`. */
    timeZone: z
      .string()
      .min(1)
      .max(64)
      .refine(isValidTimeZone, { message: 'timeZone must be an IANA time zone name' }),
  })
  .refine((value) => localDateTimeToUtc(value) !== null, {
    message: 'local is not a valid local date-time in timeZone',
    path: ['local'],
  })
  .openapi('LocalDateTime');
