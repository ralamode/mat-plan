import { describe, it } from 'vitest';

/**
 * The tests the program contract is still owed by **lane A (the schema chain) and the contract
 * owner** (FAM-1 plan §4: "`it.todo` lists of the tests each consumer still owes"), tagged by step.
 *
 * 🔴 **Each lane with a guide keeps its own list in a file it owns**, so deleting a line never owes
 * this directory's guide or another lane's:
 *
 * - the day writers: `packages/db/src/writers/day/owed.test.ts`
 * - the program builder: `apps/web/components/program-builder/owed.test.ts` (FAM-1's lane B,
 *   Beta 1's lane P)
 * - the day page: `apps/web/components/day/owed.test.ts` (FAM-1's lane C, Beta 1's lane L)
 *
 * **Beta 1's contract-read lines for those two screens (tagged `lane L` and `chunk 4a (lane P)`)
 * are written here by the contract PR that creates them** and move to the screen's file above in
 * the lane's first PR that reads the field; deleting one here owes this directory's guide, under
 * the seam rule below. (Lane letters are by milestone; the paths are what persist.)
 *
 * **Lanes A and S have no guide of their own, so their lines live here, under the seam rule**
 * (plan §6): this file is the contract's, a PR that deletes a line owes
 * [program-contract.md](../../../../docs/features/program-contract.md), and such PRs merge one at
 * a time. Lane S has no line here today; one it comes to owe is added here.
 *
 * A line is turned into a real test in the step's own files and deleted here in the same PR, so
 * what is left is what has not been proved yet. These are a to-do list, not skipped tests: nothing
 * here was ever a passing test.
 */

describe('DayPlan: owed by its consumers', () => {
  it.todo('0c: the normalizer round-trips a fixture');
});

// Beta 1 G1, chunk 0 PR 1 (docs/plans/beta1-g1-chunk-0-contract.md): owed by chunk 1's migration
// (a), the step tagged here. The writers' and the resolver's lines are in their own owed file.
describe('Value origins: owed by the schema chain', () => {
  it.todo('1a: the origin member CHECK is pinned to VALUE_ORIGINS, both ways');
});

// Chunk 0 PR 3 (chunk 0 plan § Amendment, 2026-12-03): what the schema chain owes the setup and
// starter constants. `households.name` has no CHECK today; the other typed texts are pinned to theirs.
describe('Setup and the starter: owed by the schema chain', () => {
  it.todo('1e: the starter_slug member CHECK is pinned to STARTER_SLUGS (assertCheckCoversConst)');
  it.todo(
    'migration queue (chunk 1, letter not yet named): a households.name length CHECK pinned to HOUSEHOLD_NAME_MAX, or a recorded reason for none',
  );
});

// Chunk 0 PR 3 (K13's outcome table): what a schema cannot hold, owed by chunk 2w's setup PR and
// PR 8's setup fake, which follows the same table, the same id first.
describe('Household setup: owed by the setup writer (chunk 2w)', () => {
  it.todo(
    '2w: the replay lookup (used_client_id on a consumed admission whose household is among the caller’s memberships, ADR 0010 §5) runs before the member-calling-again branch, so a retry never answers existed: true',
  );
  it.todo(
    '2w: a clientId that another household’s setup used is not a replay: a member gets existed: true',
  );
  it.todo(
    '2w: a clientId that another household’s setup used, from an adult with no usable admission: not_linked, nothing written',
  );
  it.todo(
    '2w: a clientId that another household’s setup used, from an adult with a valid create admission: not_found, nothing written, the admission still unused; the unique violation is caught and answered, never thrown',
  );
  it.todo(
    '2w, real Postgres: two adults, each with a valid create admission, racing with one clientId: one existed: false, the other not_found, never a throw (uq_admissions_used_client_id)',
  );
  it.todo(
    '2w: a member calling again with another clientId and a different name gets existed: true, and the household keeps its name',
  );
  it.todo(
    '2w, real Postgres: two submits with one clientId answer the identical result (existed: false) both times, one household',
  );
  it.todo(
    '2w, real Postgres: two submits with different clientIds answer existed: false and existed: true, one household',
  );
  it.todo(
    '2w: no G1 writer sets `joined`; a join admission answers not_linked and writes nothing (RG48)',
  );
  it.todo('2w: every SETUP_REFUSALS word reaches the client as publicSetupRefusal’s, never itself');
});

// Chunk 0 PR 5, the move and Change days shapes (`docs/plans/beta1-g1-chunk-0-refresh-pr-5.md`):
// what a schema cannot hold, owed by PR 8 (`decideMove` and the fakes) and chunk 2w (the writers
// and the resolver).
describe('Moves, Change days and Put on’s weekdays: owed by PR 8 and chunk 2w', () => {
  it.todo(
    '2w: the dated Put on deletes putOnAction’s all-seven guard, its test, and every pointer to it (assignDraftSchema, program-contract 39, program-builder, program-writers 23) (plan P27)',
  );
  it.todo(
    '2w: one `already_on_day` refuses the whole Change days, and no weekday row is written (P24, bound (d); its wording goes to PR 11’s Delta with the replay bounds)',
  );
  it.todo(
    '2w: a Change days replay looks up both stamps on soft-deleted weekday rows too, so a replay of an add dropped the same day never re-adds it (bound (a))',
  );
  it.todo(
    'PR 8: decideMove answers a firstDueDay past today + MOVE_AHEAD_DAYS `invalid`, and a firstDueDay with no occurrence of W `not_found`, in P23’s order',
  );
  it.todo(
    'PR 8: a move home to a day W is no longer regularly due on, with an active move row, answers `not_scheduled`, never `not_found` (RG45, P23)',
  );
  it.todo(
    'PR 8: a move to the firstDueDay of a W not due there, with no move row, answers `not_found`, never the no-op success; a workout or athlete not the caller’s answers `not_found` before the replay lookup (the order’s steps 3, 6, 7)',
  );
  it.todo(
    'PR 8: a move retried after its athlete was archived or its workout hidden still answers its receipt (step 3 checks ownership, not liveness); a new move of it answers `not_found` (step 6)',
  );
  it.todo(
    'PR 8: a move home’s replay after a week edit removed home answers its success (RG43); an older move’s replay answers `moved_home` (RG40)',
  );
  it.todo(
    'PR 8: a move to the last day inside MOVE_AHEAD_DAYS, retried with today one day earlier (a time-zone change), answers its receipt, never `invalid`; a new move to that day from the earlier today answers `invalid`, and so does the retry of a move to the day it was already on, which stored nothing (the order’s step 5)',
  );
  it.todo(
    'PR 8: a move home’s replay rebuilds fromDay from its cleared chain’s row with no superseded_at (P24)',
  );
  it.todo(
    'PR 8: W regularly due on D and a moved occurrence landing on D lists W once, as the moved occurrence (P28)',
  );
  it.todo('PR 8: the fake keeps Put on’s weekdays and returns them as ProgramView’s `days`');
  it.todo(
    '2w: the resolver fills `moved` (its toDay the day), `movedAway` (its firstDueDay the day), both `canMoveBack`s and `days`, live workouts of live programs only',
  );
  it.todo(
    'lane L: the toast offers a move home’s Move back only from the re-read’s canMoveBack, a plain one from the receipt’s fromDay; a move retried after a lost response and a week edit shows no Move back; a re-read whose active move is a later one (D → T1 replayed after T1 → T2), or another occurrence’s with the same two days, shows no move home either; a receipt whose fromDay equals its toDay offers no Move back at all (P28, R21, RG45)',
  );
  it.todo(
    '2w: the resolver fills `occurrences` on the day reads P43 names (yesterday, today, the days to MOVE_AHEAD_DAYS; absent on the others) and on the program view, by P42’s range and order, from `dueness.ts`, held to it by the case table (0b-iii)',
  );
  it.todo(
    'PR 8: the fakes return `occurrences` on a re-read after a move, the moved occurrence listed once on its new day (0b-iii)',
  );
  it.todo(
    '2w: db:verify holds that no two active moves of one workout land on one day for one athlete (`dueness.ts` keeps the earliest firstDueDay and the other would be due nowhere; PR 7a)',
  );
  it.todo(
    '2w: the resolver lists `fromDay`, `reason` and `canMoveBack` on a moved occurrence only (onDay ≠ firstDueDay), `fromDay` always on one (the active move’s); the case table proves the pairing the schema does not refuse (0b-iii)',
  );
  it.todo(
    'chunk 4a (lane P): the program page’s toast offers a move home’s Move back only from `canMoveBack` on the re-read entry with the request’s workoutPublicId and firstDueDay whose fromDay and onDay are the receipt’s fromDay and toDay, and a plain one from the receipt’s fromDay (the day toast’s rule); a chained return (D → T1 → T2 → T1) offers no move home to D; any refusal is handled (0b-iii; contract-shapes-2)',
  );
  it.todo(
    'chunk 4a (lane P): the missed-workout sheet reads `occurrences` with onDay before today, most recent first; Move day reads its program’s entries and counts destination rows from all of them, reading `logged` from today’s own rows when opened from the day (no refusal catches it, P43); opened from the program page, whose read holds no rows, the gap stands unless 4a reads today’s DayPlan too; the sheet says why a past workout with an un-ticked set is not listed (it counts as started, RG38)',
  );
  it.todo(
    'second transport: the tolerant read decides every enum on a day’s read together (the move reason with the rest), not one at a time (R6)',
  );
});

// Chunk 0 PR 7b (`docs/plans/beta1-g1-chunk-0-refresh-pr-7.md`, P47–P52): the pending fixtures
// and the named results are written; what reads them is owed here.
describe('The pending fixtures and the named results: owed by PR 8, PR 10, 2w and each Gate B', () => {
  it.todo(
    'PR 8: each fake answers the named value in `fixtures/results.ts` (deep-equal) at a listed step, so a fixture and its fake cannot drift (P49)',
  );
  it.todo(
    'PR 10: the preview lists the pending fixtures through READ_FIXTURE_MAPS (the registry, the harness’s lookups, the route parser and the a11y walk together), with the pending-screen pins (P47)',
  );
  it.todo(
    'PR 10: lanes.ts gives the contract owner the athletes a1001–a1022 of the worst-case household (`worst-case-program`, 7b), outside every lane’s block',
  );
  it.todo(
    '2w: the resolver agrees with `dueness.ts` on the case table, and each pending DayPlan and ProgramView is its read of the fixture’s world, G1 keys included',
  );
  it.todo(
    'Gate B: each pending fixture moves to its main map, with its source and under its name, in the PR that passes its Gate B; `db:verify` then compares it',
  );
});

// Chunk 0's own later PRs (the plan's PR numbers), deferred from PR 1's review.
describe('The day shape and the tolerant read: owed by the contract owner', () => {
  it.todo('valueOriginsSchema refuses a slot repeated in `quantities`, as the writers refuse one');
  it.todo(
    'addExtra’s writer and PR 8’s fake: dayExtraSchema’s table per type, `duration` and `count` as one value with sets 1 (sequencing thread, 2026-12-01)',
  );
  it.todo(
    'PR 8: decideMove refuses a move past MOVE_AHEAD_DAYS `invalid` before `started`; RG47 gains that pair',
  );
  it.todo(
    'tolerantDayPlanSchema answers a payload nested deeper than a DayPlan without a RangeError',
  );
});

// The constants' columns are all bounded and proved now: 4a-i's (workouts' and week slots' text
// CHECKs) and 4b's (the prescription columns, a template row's reps and sets, the superset place),
// each pinned to its const in `packages/db/scripts/verify/schema.ts`. `program_blocks.name` is
// bounded by PROGRAM_NAME_MAX since lane A's tech-debt migration (NOT VALID, then validated). A
// LEGACY prescription's `target_reps` and `sets` stay unbounded on purpose (production's archived
// block holds 32-character reps; 0025's header says why).
