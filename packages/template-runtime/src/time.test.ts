import { describe, expect, it } from 'vitest';
import {
  isValidTimeZone as contractsIsValidTimeZone,
  localDateTimeToUtc as contractsLocalDateTimeToUtc,
  type LocalDateTime,
} from '@inv/contracts';
import { isValidTimeZone, localDateTimeToUtc } from './time.ts';

/**
 * The browser entry uses the zod-free `src/time.ts` instead of the `@inv/contracts` barrel
 * (TPL1-01: the barrel runs `extendZodWithOpenApi(z)` and pulled zod into the guest bundle).
 * This test proves the local helper returns the same instant (or null) as the canonical
 * contracts implementation for every class of input the contracts tests cover.
 */

describe('zod-free localDateTimeToUtc parity with @inv/contracts (TPL1-01)', () => {
  const cases: LocalDateTime[] = [
    { local: '2026-12-12T19:30', timeZone: 'Asia/Kolkata' },
    { local: '2026-12-12T19:30:45', timeZone: 'Asia/Kolkata' },
    { local: '2026-12-18T19:30', timeZone: 'Asia/Kolkata' },
    { local: '2026-03-08T01:30', timeZone: 'America/New_York' },
    { local: '2026-03-08T02:30', timeZone: 'America/New_York' },
    { local: '2026-11-01T01:30', timeZone: 'America/New_York' },
    { local: '2026-06-15T12:00', timeZone: 'Europe/London' },
    { local: '2026-12-12T19:30', timeZone: 'UTC' },
    { local: '2026-12-12T19:30', timeZone: 'Asia/Kathmandu' },
    { local: '2026-02-30T10:00', timeZone: 'Asia/Kolkata' },
    { local: '2026-12-12T25:00', timeZone: 'Asia/Kolkata' },
    { local: '2026-12-12T19:60', timeZone: 'Asia/Kolkata' },
    { local: '12/12/2026 19:30', timeZone: 'Asia/Kolkata' },
    { local: '2026-12-12T19:30', timeZone: 'Mars/Olympus' },
    { local: '2026-12-12T19:30', timeZone: '' },
  ];

  it('returns the same instant (or null) as the contracts implementation', () => {
    for (const input of cases) {
      const ours = localDateTimeToUtc(input);
      const theirs = contractsLocalDateTimeToUtc(input);
      expect(ours?.toISOString() ?? null, `${input.local} ${input.timeZone}`).toBe(
        theirs?.toISOString() ?? null,
      );
    }
  });

  it('agrees with the contracts time-zone check and pins the Kolkata instant', () => {
    for (const zone of ['Asia/Kolkata', 'America/New_York', 'UTC', 'Mars/Olympus', '']) {
      expect(isValidTimeZone(zone), zone).toBe(contractsIsValidTimeZone(zone));
    }
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(
      localDateTimeToUtc({ local: '2026-12-18T19:30', timeZone: 'Asia/Kolkata' })?.toISOString(),
    ).toBe('2026-12-18T14:00:00.000Z');
  });
});
