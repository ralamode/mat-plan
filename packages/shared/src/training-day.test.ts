import { describe, expect, it } from 'vitest';

import { addDays } from './day';
import { localDayIso } from './local-day';
import { dayOccurs, trainingDay, type ZoneHistory } from './training-day';

const NEW_YORK = 'America/New_York';
const LONDON = 'Europe/London';
const TOKYO = 'Asia/Tokyo'; // +9
const HONOLULU = 'Pacific/Honolulu'; // −10
const WEST = 'Pacific/Pago_Pago'; // −11
const EAST = 'Pacific/Kiritimati'; // +14
const LONG_AGO = '2026-01-01T00:00Z';

const HOUR_MS = 3_600_000;

const zones = (...rows: [from: string, zone: string][]) =>
  rows.map(([from, zone]) => ({ from: new Date(from), zone })) as unknown as ZoneHistory;

/**
 * Each date and the instant it begins, from `from` to `to`. Every date here begins on the hour, so hourly
 * steps meet each one; a date that came back would be listed twice.
 */
function datesBetween(history: ZoneHistory, from: string, to: string): [string, string][] {
  const found: [string, string][] = [];
  for (let at = Date.parse(from); at <= Date.parse(to); at += HOUR_MS) {
    const day = trainingDay(history, new Date(at));
    if (found.at(-1)?.[0] !== day) found.push([day, new Date(at).toISOString().slice(0, 16) + 'Z']);
  }
  return found;
}

describe('trainingDay (TD1)', () => {
  it('is the local date with one zone, before it was confirmed too', () => {
    const history = zones(['2027-01-05T12:00Z', NEW_YORK]);
    for (const at of ['2027-01-04T04:59Z', '2027-01-04T05:00Z', '2027-01-06T04:59Z'])
      expect(trainingDay(history, new Date(at)), at).toBe(localDayIso(NEW_YORK, new Date(at)));
  });

  // Each row: the changes, the window read, and every date in it with the instant it begins.
  it.each<[string, [string, string][], [string, string], [string, string][]]>([
    [
      'the clocks going forward: the day is 23 hours',
      [[LONG_AGO, NEW_YORK]],
      ['2027-03-14T00:00Z', '2027-03-15T12:00Z'],
      [
        ['2027-03-13', '2027-03-14T00:00Z'],
        ['2027-03-14', '2027-03-14T05:00Z'],
        ['2027-03-15', '2027-03-15T04:00Z'],
      ],
    ],
    [
      'the clocks going back: the day is 25 hours',
      [[LONG_AGO, NEW_YORK]],
      ['2027-11-07T00:00Z', '2027-11-08T12:00Z'],
      [
        ['2027-11-06', '2027-11-07T00:00Z'],
        ['2027-11-07', '2027-11-07T04:00Z'],
        ['2027-11-08', '2027-11-08T05:00Z'],
      ],
    ],
    [
      'going west, on the day the clocks go forward: the day lasts to the new midnight',
      [
        [LONG_AGO, NEW_YORK],
        ['2027-03-14T16:00Z', HONOLULU],
      ],
      ['2027-03-14T06:00Z', '2027-03-16T12:00Z'],
      [
        ['2027-03-14', '2027-03-14T06:00Z'],
        ['2027-03-15', '2027-03-15T10:00Z'],
        ['2027-03-16', '2027-03-16T10:00Z'],
      ],
    ],
    [
      'going east, on the day the clocks go back: the day ends at the old midnight, the next is shorter',
      [
        [LONG_AGO, NEW_YORK],
        ['2027-11-07T16:00Z', LONDON],
      ],
      ['2027-11-07T06:00Z', '2027-11-09T12:00Z'],
      [
        ['2027-11-07', '2027-11-07T06:00Z'],
        ['2027-11-08', '2027-11-08T05:00Z'],
        ['2027-11-09', '2027-11-09T00:00Z'],
      ],
    ],
    [
      'going east an hour before the clocks go forward: the day still ends at the old midnight',
      [
        [LONG_AGO, NEW_YORK],
        ['2027-03-14T06:00Z', LONDON],
      ],
      ['2027-03-14T05:00Z', '2027-03-16T12:00Z'],
      [
        ['2027-03-14', '2027-03-14T05:00Z'],
        ['2027-03-15', '2027-03-15T04:00Z'],
        ['2027-03-16', '2027-03-16T00:00Z'],
      ],
    ],
    [
      '−11 to +14, late in the evening: the next date never comes',
      [
        [LONG_AGO, WEST],
        ['2027-01-02T09:00Z', EAST],
      ],
      ['2027-01-02T00:00Z', '2027-01-04T00:00Z'],
      [
        ['2027-01-01', '2027-01-02T00:00Z'],
        ['2027-01-03', '2027-01-02T11:00Z'],
        ['2027-01-04', '2027-01-03T10:00Z'],
      ],
    ],
    [
      '+14 to −11, just after midnight: the day lasts 49 hours',
      [
        [LONG_AGO, EAST],
        ['2027-01-01T11:00Z', WEST],
      ],
      ['2027-01-01T10:00Z', '2027-01-04T12:00Z'],
      [
        ['2027-01-02', '2027-01-01T10:00Z'],
        ['2027-01-03', '2027-01-03T11:00Z'],
        ['2027-01-04', '2027-01-04T11:00Z'],
      ],
    ],
    [
      'two changes an hour apart: the first is still pending, so the day ends when the old zone’s does',
      [
        [LONG_AGO, NEW_YORK],
        ['2027-01-05T20:00Z', TOKYO],
        ['2027-01-05T21:00Z', LONDON],
      ],
      ['2027-01-05T12:00Z', '2027-01-07T12:00Z'],
      [
        ['2027-01-05', '2027-01-05T12:00Z'],
        ['2027-01-06', '2027-01-06T05:00Z'],
        ['2027-01-07', '2027-01-07T00:00Z'],
      ],
    ],
    [
      'a long way west and back within the hour: the held day still lasts until the west has left it',
      [
        [LONG_AGO, EAST],
        ['2027-01-01T11:00Z', WEST],
        ['2027-01-01T12:00Z', EAST],
      ],
      ['2027-01-01T10:00Z', '2027-01-05T00:00Z'],
      [
        ['2027-01-02', '2027-01-01T10:00Z'],
        ['2027-01-04', '2027-01-03T11:00Z'],
        ['2027-01-05', '2027-01-04T10:00Z'],
      ],
    ],
    [
      'there and back within the hour: as if nothing had changed',
      [
        [LONG_AGO, NEW_YORK],
        ['2027-01-05T20:00Z', TOKYO],
        ['2027-01-05T21:00Z', NEW_YORK],
      ],
      ['2027-01-05T12:00Z', '2027-01-07T12:00Z'],
      [
        ['2027-01-05', '2027-01-05T12:00Z'],
        ['2027-01-06', '2027-01-06T05:00Z'],
        ['2027-01-07', '2027-01-07T05:00Z'],
      ],
    ],
    [
      'a wrong zone to the west, put right early the next morning: two odd days, a long and a short',
      [
        [LONG_AGO, NEW_YORK],
        ['2027-01-06T02:00Z', HONOLULU],
        ['2027-01-06T09:30Z', NEW_YORK],
      ],
      ['2027-01-05T12:00Z', '2027-01-08T12:00Z'],
      [
        ['2027-01-05', '2027-01-05T12:00Z'],
        ['2027-01-06', '2027-01-06T10:00Z'],
        ['2027-01-07', '2027-01-07T05:00Z'],
        ['2027-01-08', '2027-01-08T05:00Z'],
      ],
    ],
    [
      'a wrong zone to the east, put right after its midnight: that date stays until New York has passed it',
      [
        [LONG_AGO, NEW_YORK],
        ['2027-01-05T14:00Z', TOKYO],
        ['2027-01-06T16:00Z', NEW_YORK],
      ],
      ['2027-01-05T12:00Z', '2027-01-09T00:00Z'],
      [
        ['2027-01-05', '2027-01-05T12:00Z'],
        ['2027-01-06', '2027-01-06T05:00Z'],
        ['2027-01-07', '2027-01-06T15:00Z'],
        ['2027-01-08', '2027-01-08T05:00Z'],
      ],
    ],
  ])('%s', (_, rows, [from, to], dates) => {
    expect(datesBetween(zones(...rows), from, to)).toEqual(dates);
  });

  it('holds the date from just before a change made at the stroke of midnight', () => {
    // Midnight on 6 January in New York is still the 5th in Honolulu, so the 5th goes on there.
    const history = zones([LONG_AGO, NEW_YORK], ['2027-01-06T05:00Z', HONOLULU]);
    expect(trainingDay(history, new Date('2027-01-06T04:59Z'))).toBe('2027-01-05');
    expect(trainingDay(history, new Date('2027-01-06T05:00Z'))).toBe('2027-01-05');
    expect(trainingDay(history, new Date('2027-01-06T10:00Z'))).toBe('2027-01-06');
  });

  it('reads the changes in time order however they are given, and two at one instant as given', () => {
    const at = new Date('2027-01-08T00:00Z');
    const change = '2027-01-05T20:00Z';
    expect(trainingDay(zones([change, TOKYO], [LONG_AGO, NEW_YORK]), at)).toBe('2027-01-08');
    expect(trainingDay(zones([change, NEW_YORK], [change, TOKYO]), at)).toBe('2027-01-08');
    expect(trainingDay(zones([change, TOKYO], [change, NEW_YORK]), at)).toBe('2027-01-07');
  });

  // Until 2011 the clocks in St John's went back at 00:01, so the old date came again for 59 minutes.
  it.each([
    ['its first midnight ends the held day', '2010-11-06T12:00Z', 'UTC', '02:30'],
    [
      'a zone that is behind keeps the day to its own midnight',
      '2010-11-06T12:00Z',
      NEW_YORK,
      '04:00',
    ],
    [
      'a change in the hour that came again waits for the second midnight',
      '2010-11-07T03:00Z',
      'UTC',
      '03:30',
    ],
  ])('leaves a zone whose clocks go back past midnight once: %s', (_, change, zone, begins) => {
    const history = zones(['2010-01-01T00:00Z', 'America/St_Johns'], [change, zone]);
    const start = Math.max(Date.parse(change), Date.parse('2010-11-07T02:00Z'));
    for (let at = start; at < Date.parse('2010-11-07T05:00Z'); at += 60_000) {
      const expected = at < Date.parse(`2010-11-07T${begins}Z`) ? '2010-11-06' : '2010-11-07';
      expect(trainingDay(history, new Date(at)), new Date(at).toISOString()).toBe(expected);
    }
  });

  it('counts the clocks going back to the day before as leaving the held day', () => {
    // Changed in the one minute St John's first read 7 November: from 02:31Z it follows London.
    const history = zones(
      ['2010-01-01T00:00Z', 'America/St_Johns'],
      ['2010-11-07T02:30:30Z', LONDON],
    );
    expect(trainingDay(history, new Date('2010-11-07T02:31Z'))).toBe('2010-11-07');
    expect(trainingDay(history, new Date('2010-11-07T23:59Z'))).toBe('2010-11-07');
    expect(trainingDay(history, new Date('2010-11-08T00:00Z'))).toBe('2010-11-08');
  });

  it('holds the day when the old zone’s clocks go back at midnight itself, before the date changes', () => {
    // Santiago reads 23:59 then 23:00 again on 3 April 2027, so its 4 April begins at 04:00Z.
    const history = zones([LONG_AGO, 'America/Santiago'], ['2027-04-03T20:00Z', LONDON]);
    expect(trainingDay(history, new Date('2027-04-04T03:59Z'))).toBe('2027-04-03');
    expect(trainingDay(history, new Date('2027-04-04T04:00Z'))).toBe('2027-04-04');
  });

  it('ignores a change that has not happened yet', () => {
    const history = zones([LONG_AGO, NEW_YORK], ['2027-01-05T20:00Z', EAST]);
    expect(trainingDay(history, new Date('2027-01-04T19:59Z'))).toBe('2027-01-04');
  });
});

describe('dayOccurs (TD2)', () => {
  it('is false for the date a move east skipped, and true on both sides', () => {
    const history = zones([LONG_AGO, WEST], ['2027-01-02T09:00Z', EAST]);
    const days = ['2027-01-01', '2027-01-02', '2027-01-03'];
    expect(days.map((day) => dayOccurs(history, day))).toEqual([true, false, true]);
  });

  it('is false for a date the zone itself skipped', () => {
    const samoa = zones(['2011-01-01T00:00Z', 'Pacific/Apia']);
    const days = ['2011-12-29', '2011-12-30', '2011-12-31'];
    expect(days.map((day) => dayOccurs(samoa, day))).toEqual([true, false, true]);
  });

  it('finds a day that lasted a quarter of an hour, away from noon', () => {
    // −11 leaves the 5th at 11:00Z on the 6th, and Chatham (+12:45) leaves the 6th at 11:15Z.
    const history = zones([LONG_AGO, WEST], ['2027-07-06T09:30Z', 'Pacific/Chatham']);
    const at = (time: string) => trainingDay(history, new Date(`2027-07-06T${time}Z`));
    expect([at('10:59'), at('11:00'), at('11:14'), at('11:15')]).toEqual([
      '2027-07-05',
      '2027-07-06',
      '2027-07-06',
      '2027-07-07',
    ]);
    expect(dayOccurs(history, '2027-07-06')).toBe(true);
  });
});

describe('every pair of changes between three zones, across both clock changes', () => {
  const ZONES = [NEW_YORK, WEST, EAST];

  it.each([
    ['2027-03-13T22:00Z', 1],
    ['2027-03-13T22:00Z', 14],
    ['2027-11-06T15:00Z', 1],
    ['2027-11-06T15:00Z', 14],
  ])(
    'from %s, %i hours apart: never back, no date twice, and only dates that never occur are skipped',
    (start, gap) => {
      const second = new Date(Date.parse(start) + gap * HOUR_MS).toISOString();
      const end = new Date(Date.parse(start) + 72 * HOUR_MS);
      const triples = ZONES.flatMap((a) => ZONES.flatMap((b) => ZONES.map((c) => [a, b, c])));
      for (const [a, b, c] of triples as [string, string, string][]) {
        const label = `${a}, ${b}, ${c}`;
        const history = zones([LONG_AGO, a], [start, b], [second, c]);
        const days = datesBetween(history, start, end.toISOString()).map(([day]) => day);
        expect(days, label).toEqual([...new Set(days)].sort());
        for (let day = days[0]!; day <= days.at(-1)!; day = addDays(day, 1))
          expect(dayOccurs(history, day), `${label} ${day}`).toBe(days.includes(day));
        // Long after the last change, it is that zone's own date again.
        expect(days.at(-1), label).toBe(localDayIso(c, end));
      }
    },
  );
});
