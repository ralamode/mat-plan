/**
 * **The one table of cases for "30 days".** Two readers: `records-kept.test.ts` runs it through the pure
 * rule, and `db:verify` through the SQL that production runs, with the session's time zone at UTC, −11
 * and +14. A case whose two ends sit at a midnight is what goes red when either side stops counting UTC
 * days, or counts to the instant.
 *
 * Test data: nothing the app ships imports it.
 */
export type RecordsKeptCase = {
  readonly name: string;
  /** The hide token. */
  readonly hiddenAt: string;
  /** The clock it is judged by, in the token's own format. */
  readonly now: string;
  readonly over: boolean;
};

export const RECORDS_KEPT_CASES: readonly RecordsKeptCase[] = [
  {
    name: 'deleted a moment ago',
    hiddenAt: '2026-03-10T12:00:00.000000Z',
    now: '2026-03-10T12:00:00.000001Z',
    over: false,
  },
  {
    name: 'day 30, the same time of day',
    hiddenAt: '2026-03-10T12:00:00.000000Z',
    now: '2026-04-09T12:00:00.000000Z',
    over: false,
  },
  {
    name: 'day 30, later in the day than the delete: whole days, not 30 times 24 hours',
    hiddenAt: '2026-03-10T12:00:00.000000Z',
    now: '2026-04-09T18:00:00.000000Z',
    over: false,
  },
  {
    name: 'deleted at the first instant of its day, judged at the last of day 30',
    hiddenAt: '2026-03-10T00:00:00.000000Z',
    now: '2026-04-09T23:59:59.999999Z',
    over: false,
  },
  {
    name: 'deleted at the last instant of its day, judged at the first of day 31',
    hiddenAt: '2026-03-10T23:59:59.999999Z',
    now: '2026-04-10T00:00:00.000000Z',
    over: true,
  },
  {
    name: 'day 31, earlier in the day than the delete',
    hiddenAt: '2026-03-10T12:00:00.000000Z',
    now: '2026-04-10T06:00:00.000000Z',
    over: true,
  },
  {
    name: 'day 30 across a leap day',
    hiddenAt: '2028-02-10T08:00:00.000000Z',
    now: '2028-03-11T08:00:00.000000Z',
    over: false,
  },
  {
    name: 'day 31 across a leap day',
    hiddenAt: '2028-02-10T08:00:00.000000Z',
    now: '2028-03-12T08:00:00.000000Z',
    over: true,
  },
  {
    name: 'day 30 across a new year',
    hiddenAt: '2026-12-15T22:30:00.000000Z',
    now: '2027-01-14T22:30:00.000000Z',
    over: false,
  },
  {
    name: 'years later',
    hiddenAt: '2026-03-10T12:00:00.000000Z',
    now: '2029-03-10T12:00:00.000000Z',
    over: true,
  },
  {
    name: 'a token from the future is not over',
    hiddenAt: '2026-05-01T00:00:00.000000Z',
    now: '2026-03-10T12:00:00.000000Z',
    over: false,
  },
];
