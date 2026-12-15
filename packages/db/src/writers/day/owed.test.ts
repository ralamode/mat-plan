import { describe, it } from 'vitest';

/**
 * The tests lane E (day data) still owes the program contract, tagged by step: FAM-1's 14, and
 * Beta 1 G1's chunk 2 (FAM-1 plan §4: "`it.todo` lists of the tests each consumer still owes").
 *
 * Each line comes from its step's Tests column in plan §5 or from §8's behaviour table. **The lane
 * turns a line into a real test in its own files and deletes the line here, in the same PR**, so
 * what is left is what the lane has not proved yet.
 *
 * This file is the lane's own ([guide](../../../../../docs/features/day-writers.md)):
 * deleting a line owes no other lane's guide and is not a contract change. Lane A's and the
 * contract owner's lines are in `packages/shared/src/program/owed.test.ts`.
 *
 * These are a to-do list, not skipped tests: nothing here was ever a passing test.
 */

describe('prescribedText: owed by its consumers', () => {
  it.todo('14: the export writes template rows of each type through the renderer');
  it.todo('14: a comma in a workout name round-trips through the export');
});

// Beta 1 G1, chunk 0 PR 1 (docs/plans/beta1-g1-chunk-0-contract.md): owed by chunk 2, the step
// tagged here, whose row writer and resolver produce what spec K4 and K5 describe.
describe('Value origins and the day shape: owed by the writers and the resolver', () => {
  // The row writer stores an origin it recomputed: a proof since chunk 2a, `db:verify`'s
  // `verifyStoredOrigins` (`scripts/verify/day.ts`), with mutation 706 storing `typed` everywhere.
  // An un-ticked set's values and origins survive a reload: a proof since chunk 2b, `db:verify`'s
  // `verifyUntickedRead` (mutations 710, 712, 713) and the case table's `untick-reload-retick`.
  it.todo(
    'G1b: a ✓ that keeps an un-ticked quantity unchanged keeps its `no_copy` mark: the revive re-inserts the set, and `insertEntrySetRows` writes no `no_copy` today (#1047 round 1)',
  );
  it.todo(
    '2: the resolver emits `noCopy` only as `true`, mapping a stored `false` or NULL to absent',
  );
  it.todo('2: each pending fixture’s producer proof deep-equals it under the strict schema');
});
