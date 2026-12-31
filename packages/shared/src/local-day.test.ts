import { describe, expect, it } from 'vitest';

import { isIanaTimeZone, localDayIso } from './local-day';

// V1-6c. Offsets: PDT=UTC-7, PST=UTC-8, EDT=UTC-4, MST(Arizona)=UTC-7 year-round,
// HST(Hawaii)=UTC-10 year-round. Pacific local midnight 2026-07-24 00:00 PDT = 2026-07-24T07:00Z.
const LA = 'America/Los_Angeles';

describe('localDayIso', () => {
  it('keeps Monday all day in Pacific — no 4–5pm flip to Tuesday (the headline bug)', () => {
    // Mon 2026-07-20 17:30 PDT. Old todayIso() (UTC) would return the 21st (Tue).
    const at = new Date('2026-07-21T00:30:00Z');
    expect(localDayIso(LA, at)).toBe('2026-07-20');
    expect(at.toISOString().slice(0, 10)).toBe('2026-07-21'); // the UTC bug, pinned
  });

  it('rolls exactly at LOCAL midnight, not UTC midnight', () => {
    // Pacific local midnight = 07:00Z (PDT). Just before/after.
    expect(localDayIso(LA, new Date('2026-07-24T06:59:00Z'))).toBe('2026-07-23');
    expect(localDayIso(LA, new Date('2026-07-24T07:01:00Z'))).toBe('2026-07-24');
  });

  it('handles UTC-already-tomorrow-but-local-not', () => {
    const at = new Date('2026-07-24T06:59:00Z');
    expect(at.toISOString().slice(0, 10)).toBe('2026-07-24'); // UTC says the 24th
    expect(localDayIso(LA, at)).toBe('2026-07-23'); // Pacific is still the 23rd
  });

  it('computes Eastern independently of Pacific', () => {
    // 2026-07-21T00:30Z = 20:30 EDT on the 20th.
    expect(localDayIso('America/New_York', new Date('2026-07-21T00:30:00Z'))).toBe('2026-07-20');
  });

  it('respects Arizona (no DST) — distinct from Pacific in winter', () => {
    const at = new Date('2026-01-15T07:30:00Z'); // 00:30 MST (AZ, UTC-7) vs 23:30 PST (prev day)
    expect(localDayIso('America/Phoenix', at)).toBe('2026-01-15');
    expect(localDayIso(LA, at)).toBe('2026-01-14');
  });

  it('respects Hawaii (no DST, UTC-10)', () => {
    const at = new Date('2026-07-24T07:30:00Z'); // 21:30 HST on the 23rd
    expect(localDayIso('Pacific/Honolulu', at)).toBe('2026-07-23');
    expect(localDayIso(LA, at)).toBe('2026-07-24');
  });

  it('handles DST spring-forward (2026-03-08, local midnight = 08:00Z as PST→PDT)', () => {
    expect(localDayIso(LA, new Date('2026-03-08T07:59:00Z'))).toBe('2026-03-07');
    expect(localDayIso(LA, new Date('2026-03-08T08:01:00Z'))).toBe('2026-03-08');
  });

  it('handles DST fall-back (2026-11-01, local midnight = 07:00Z as PDT→PST)', () => {
    expect(localDayIso(LA, new Date('2026-11-01T06:59:00Z'))).toBe('2026-10-31');
    expect(localDayIso(LA, new Date('2026-11-01T07:01:00Z'))).toBe('2026-11-01');
  });
});

describe('isIanaTimeZone', () => {
  it.each(['America/Los_Angeles', 'UTC', 'America/New_York', 'Pacific/Honolulu'])(
    'accepts a real IANA zone (%s)',
    (tz) => expect(isIanaTimeZone(tz)).toBe(true),
  );

  it.each(['Not/AZone', 'foo', '', null, undefined])('rejects a bad value (%s)', (tz) =>
    expect(isIanaTimeZone(tz)).toBe(false),
  );

  // Postgres reads a bare offset with the sign reversed, so Intl's acceptance is not enough.
  // `+00:30`, `+0030` and `-00:01` pin the zero-offset regex's end anchor: Intl accepts all three.
  it.each(['+05:00', '-0500', '+05', 'GMT', 'EST', '+00:30', '+0030', '-00:01'])(
    'rejects an offset or abbreviation Intl accepts (%s)',
    (tz) => {
      expect(() => new Intl.DateTimeFormat('en-US', { timeZone: tz })).not.toThrow();
      expect(isIanaTimeZone(tz)).toBe(false);
    },
  );

  it.each(['Etc/UTC', 'Etc/GMT+5'])('accepts an Etc/ name (%s)', (tz) =>
    expect(isIanaTimeZone(tz)).toBe(true),
  );

  // A device set to GMT reports `+00:00` from `resolvedOptions()`, and zero has no sign to reverse.
  it.each(['+00:00', '-00:00', '+00', '+0000'])('accepts a zero offset (%s)', (tz) =>
    expect(isIanaTimeZone(tz)).toBe(true),
  );
});
