import type { Database } from '../../../src/client';
import type { OwnerScope } from '../../../src/scope';
import type { HistoryCase } from '../load';

/** What a page's read over a long history may take, at the 95th percentile with 5 ms a statement
 * (HP7; `docs/performance-ledger.md` → Budgets). */
export const HISTORY_READ_BUDGET_MS = 300;

/** What a read is given: the database and the athlete whose history it reads. */
export type ReadContext = {
  db: Database;
  scope: OwnerScope;
  profileId: number;
  profilePublicId: string;
  /** The history's last day. */
  day: string;
  /** The movement to read, for a read about one. */
  movement: HistoryCase;
};

/** A read to time. One file each in this folder, and a line in `index.ts`. */
export type TimedRead = {
  name: string;
  budgetMs: number;
  /**
   * Look up whatever the page already has by then (not timed), and return the read itself: ONE
   * `packages/db` function that sends every query of that read. It answers how many rows it found, so
   * a read that finds nothing is seen.
   */
  prepare(context: ReadContext): Promise<() => Promise<number>>;
};
