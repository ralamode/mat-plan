import { movementHistoryRead } from './movement-history';
import { movementsLoggedRead } from './movements-logged';
import { previousRowsRead } from './previous-rows';
import type { TimedRead } from './read';
import { weightSeriesRead } from './weight-series';

/** Every read `db:timing` times, by name. Imports only: a read lives in its own file. */
export const TIMED_READS: readonly TimedRead[] = [
  // One a line, so two lanes adding a read rarely touch the same one.
  previousRowsRead,
  movementsLoggedRead,
  movementHistoryRead,
  weightSeriesRead,
];
