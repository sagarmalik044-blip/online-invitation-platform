/**
 * The event calendar (ICS, RFC 5545) — `GET /v1/events/{eventId}/calendar.ics`
 * (ENDPOINT_CATALOGUE_R1 §5 line 101; FR-EVT-06).
 *
 * One `VEVENT` per function (ceremony) the host has added, or one `VEVENT` for the event
 * itself when it has no functions yet. Pure and deterministic: every instant comes in as a
 * `Date` (the stored UTC instant) and `now` for `DTSTAMP`, so the golden test pins exact
 * bytes and a replay produces the same file.
 *
 * **Timezone correctness (FR-EVT-06).** All `DTSTART` / `DTEND` values are written in the
 * RFC 5545 UTC form (`YYYYMMDDTHHMMSSZ`): the instant the host entered with `{local,
 * timeZone}` and the server converted to UTC is exact, and every calendar app renders it in
 * the viewer's own zone (19:30 Asia/Kolkata is 14:00Z → shown as 19:30 in IST). The event's
 * zone is also written as the advisory `X-WR-TIMEZONE`. A `VTIMEZONE` block is not emitted:
 * it would have to encode the IANA zone's DST rules by hand for every zone, which is the
 * bug-prone half and buys nothing once the instants are UTC.
 *
 * TEXT values are escaped per RFC 5545 §3.3.11 (`\` `;` `,` and newlines) and content lines
 * are folded at 75 octets with CRLF + single space (§3.1), never splitting a UTF-8
 * sequence. Every line ends CRLF.
 */

export interface IcsEventInput {
  /** Globally unique, stable id: `<rowId>@invitationhub.store`. */
  readonly uid: string;
  readonly summary: string;
  readonly startsAt: Date;
  readonly endsAt: Date | null;
  readonly location: string | null;
}

export interface EventCalendarInput {
  readonly calendarName: string;
  /** The event's IANA zone (advisory `X-WR-TIMEZONE`; instants travel as UTC). */
  readonly timeZone: string;
  readonly now: Date;
  readonly events: readonly IcsEventInput[];
}

const CRLF = '\r\n';

/** RFC 5545 §3.3.11 TEXT escaping. */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** `YYYYMMDDTHHMMSSZ` — the RFC 5545 UTC DATE-TIME form. */
export function formatIcsUtc(instant: Date): string {
  const iso = instant.toISOString();
  // 2026-12-12T14:00:00.000Z → 20261212T140000Z
  return `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}Z`;
}

/**
 * Fold one content line at 75 octets (RFC 5545 §3.1): continuation lines start with a
 * single space, which counts toward the 75. Iterates by code point so a multi-byte
 * character (an emoji or a Devanagari name) is never split.
 */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  const output: string[] = [];
  let current = '';
  let currentBytes = 0;
  let limit = 75;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (currentBytes + bytes > limit && current.length > 0) {
      output.push(current);
      current = '';
      currentBytes = 0;
      limit = 74; // the leading space of a continuation line takes one octet
    }
    current += char;
    currentBytes += bytes;
  }
  output.push(current);
  return output.join(`${CRLF} `);
}

function line(name: string, value: string): string {
  return foldIcsLine(`${name}:${value}`);
}

export function buildEventCalendarIcs(input: EventCalendarInput): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//InvitationHub//Event Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    line('X-WR-CALNAME', escapeIcsText(input.calendarName)),
    line('X-WR-TIMEZONE', input.timeZone.replace(/[\r\n]/g, '')),
  ];

  const stamp = formatIcsUtc(input.now);
  for (const event of input.events) {
    lines.push('BEGIN:VEVENT');
    lines.push(line('UID', event.uid.replace(/[\r\n]/g, '')));
    lines.push(line('DTSTAMP', stamp));
    lines.push(line('DTSTART', formatIcsUtc(event.startsAt)));
    if (event.endsAt !== null) lines.push(line('DTEND', formatIcsUtc(event.endsAt)));
    lines.push(line('SUMMARY', escapeIcsText(event.summary)));
    if (event.location !== null && event.location.length > 0) {
      lines.push(line('LOCATION', escapeIcsText(event.location)));
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join(CRLF)}${CRLF}`;
}
