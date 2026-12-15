/**
 * Zod-free local-date-time conversion for the browser entry (`@inv/template-runtime/client`).
 *
 * The canonical implementation is `packages/contracts/src/schemas/local-time.ts`, but that
 * module imports the `@inv/contracts` barrel which runs `extendZodWithOpenApi(z)` and pulls
 * zod into any bundle that touches it (measured 84.5 % of the guest bundle before TPL1-01).
 * The guest renderer only needs the pure conversion, so this module mirrors it without zod
 * and `src/time.test.ts` proves parity against the contracts export on a table of inputs.
 *
 * `localDateTimeToUtc` is a pure function of `{ local, timeZone }` — no ambient zone, no
 * `Date.now()` — so a replay or a test produces the same instant on every machine.
 */

const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

export interface LocalDateTime {
  readonly local: string;
  readonly timeZone: string;
}

/** `Intl` knows the zone name (IANA database shipped with the runtime). */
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
 * not denote one real instant (same two-pass DST rule as the contracts implementation; a DST
 * gap round trip returns `null`).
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
    return null;
  }
  return new Date(utc);
}
