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

// Chunk 0 PR 3 (chunk 0 plan § Amendment, 2026-12-03): what the schema chain owes the setup and
// starter constants. `households.name` has no CHECK today; the other typed texts are pinned to theirs.
describe('Setup and the starter: owed by the schema chain', () => {
  it.todo('1e: the starter_slug member CHECK is pinned to STARTER_SLUGS (assertCheckCoversConst)');
  it.todo(
    'migration queue (chunk 1, letter not yet named): a households.name length CHECK pinned to HOUSEHOLD_NAME_MAX, or a recorded reason for none',
  );
});

// Chunk 0 PR 3 (K13's outcome table): the setup writer's ten lines are tests since chunk 2w's 2w1.
// `db:verify` (`packages/db/scripts/verify/setup.ts`): the replay before the member branch ("2w1
// RG10: a retry with the same clientId…"); another household's clientId from a member ("…from a
// member, is no replay"), from an adult with no admission or an expired one, and from one with a
// valid create admission (`not_found`, the admission still unused); a member calling again with
// another clientId and name ("2w1 K13: a member calling again…", "…renames it"); the 23505s answered,
// never thrown; a join admission (RG48). The real Postgres three: `packages/db/scripts/concurrency/
// setup.ts`, both orders each. RG48's `not_linked` and RG10: the case table (`cases/rg10.ts`,
// `cases/rg48.ts`). Every `SETUP_REFUSALS` word as its public one, and no `joined` on a success:
// `apps/web/app/setup-actions.test.ts`, "the client hears only public words". PR 8's setup fake
// follows the same table: the fake runner runs RG10 and RG48 on it.

// Chunk 0 PR 5, the move and Change days shapes (`docs/plans/beta1-g1-chunk-0-refresh-pr-5.md`):
// what a schema cannot hold, owed by PR 8 (`decideMove` and the fakes) and chunk 2w (the writers
// and the resolver).
describe('Moves, Change days and Put on’s weekdays: owed by PR 8 and chunk 2w', () => {
  it.todo(
    '2w: the dated Put on deletes putOnAction’s all-seven guard, its test, and every pointer to it (assignDraftSchema, program-contract 39, program-writers 23 and 26) (plan P27)',
  );
  it.todo(
    '2w: one `already_on_day` refuses the whole Change days, and no weekday row is written (P24; spec § Delta 6, decision 7, bound (d))',
  );
  it.todo(
    '2w: a Change days replay looks up both stamps on soft-deleted weekday rows too, so a replay of an add dropped the same day never re-adds it (bound (a))',
  );
  it.todo(
    '2w: a workout or athlete not the caller’s answers `not_found` before the replay lookup (the order’s step 3, the caller’s: `decideMove` is steps 4 to 8; the fakes’ is in `fakes.test.ts`)',
  );
  it.todo(
    '2w: the resolver fills `moved` (its toDay the day), `movedAway` (its firstDueDay the day), both `canMoveBack`s and `days`, live workouts of live programs only',
  );
  it.todo(
    '2w: the resolver fills `occurrences` on the day reads P43 names (yesterday, today, the days to MOVE_AHEAD_DAYS; absent on the others) and on the program view, by P42’s range and order, from `dueness.ts`, held to it by the case table (0b-iii)',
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
describe('The pending fixtures and the named results: owed by the contract owner, 2w and each Gate B', () => {
  // The contract owner's line (the day fake answers `ROW_RESULTS.replayed`) is a test since chunk 0
  // PR 13 (P81): `apps/web/app/design/program/fakes.test.ts`, "P81 `ROW_RESULTS.replayed`".
  it.todo(
    '2w: the day writer answers a replay of a ✓ as the fake does (PR 13, P79): `own_hidden` while the entry is hidden, `{ applied: false }` with the stored values while `entries.amended` is TRUE, else the identical first answer; the amend sets `amended` TRUE, the revive clears it to NULL in its own `.set` in `log-row.ts`, never in the shared `UNHIDE` (`hide.ts`) a re-tick also uses, so ✓ → amend → un-tick → re-tick → replay still answers `applied: false` (board#21); every accepted amend sets it, an unchanged value included; RG37’s `requires` names it as `amended-replay` in `register.ts` (chunk 2a), which this PR flips (spec § Delta 7, decision 1)',
  );
  // The shared half (`rowCopy`, the `copied` source with its own case and the equal case, and the
  // fake) is a test since chunk 3a's R1: `value-origins.test.ts`, "rowCopy and the copied fill",
  // and `apps/web/app/design/program/fakes.test.ts`. What is left is the live writer's: chunk 2a
  // calls both helpers (no copy yet); chunk 2c passes `rowCopy` and closes the line.
  it.todo(
    '2: the day writers derive origins with `fillRowWithOrigins` (✓, over the row’s `unticked`, with `rowCopy` over the item’s logged rows) and `rowOrigins` (amend, over the row as logged), never a copy of the rule; the live ✓ stores `copied` as the fake does, the equal case included (target 8, set 1 logged 8: set 2 is `prescribed`) (PR 13, P80; spec § Delta 7, decision 3)',
  );
  it.todo(
    '2w: `copyStarter` names the cap behind its `limit_reached` in `copyStarterResultSchema`’s docblock; the preview’s starter fake answers it from an `atCap` seed with no cap named (PR 13, K3)',
  );
  // P78, the day read's `unticked` by the fake's rule: a proof since chunk 2b, `db:verify`'s
  // `verifyUntickedRead` (`scripts/verify/day.ts`) and the pending `unticked-*` fixtures.
  it.todo(
    '2w: the resolver’s three `canMoveBack`s and `days`, and the schedule writers’ answers and writes, agree with `schedule-rules.ts` on the case table',
  );
  it.todo(
    '2w: the move writer’s facts hold the athlete’s move rows whatever their assignment, a removed start’s included, so a retry after Take off removed the start answers its receipt (schedule-rules.ts’ replay; #941 review)',
  );
  // Setup's half is done (2w1: RG10 and RG48 landed with the `setup` flip, and `Case.action` takes
  // `SetupActions`' member); the moves' half is left.
  it.todo(
    '2w: each move case is added with the writer PR that flips `moves` in `register.ts`, and widens `Case.from` with a pending source with its first case that needs one (P64; PR 10’s P71)',
  );
  it.todo(
    '2w: the resolver agrees with `dueness.ts` on the case table, and each pending DayPlan and ProgramView is its read of the fixture’s world, G1 keys included',
  );
  it.todo(
    'Gate B: each pending fixture moves to its main map, with its source and under its name, in the PR that passes its Gate B; `db:verify` then compares it',
  );
});

// Chunk 0 PR 10 (`docs/plans/beta1-g1-chunk-0-refresh-pr-10.md`, P72): what the register names but
// no runner executes yet. A line titled with a G1a id must be gone before the G1a release PR turns
// on the register's release assertion (`apps/web/test/case-table/register.test.ts`).
describe('The register’s concurrency and page halves: owed by 2w, the admit correction and lane O', () => {
  it.todo(
    'RG02: the second half, two moves of one occurrence as two requests at once, on a real Postgres (2w)',
  );
  it.todo('RG50: (f) two admit runs at once, on a real Postgres (the admit correction’s plan)');
  it.todo('2w: P3’s cap holds under two requests at once, on a real Postgres');
  it.todo(
    '2w: a ✓ racing a move home, in both orders, on a real Postgres (spec § Workout occurrences, Locks)',
  );
  it.todo('RG48: the page half, the not-linked landing and its Sentry tag (lane O’s sign-in test)');
  it.todo(
    'G1a release PR: `register.test.ts` asserts `releaseFaults` is empty, replacing the test that asserts it is not met (P70; #952 round 1)',
  );
  it.todo(
    'P19: the isolation strategy, chosen by the first writer PR that adds a case changing shared household, assignment or history state',
  );
});

// Chunk 0's own later PRs (the plan's PR numbers), deferred from PR 1's review.
describe('The day shape and the tolerant read: owed by the contract owner', () => {
  it.todo('valueOriginsSchema refuses a slot repeated in `quantities`, as the writers refuse one');
  it.todo(
    'addExtra’s writer: dayExtraSchema’s table per type, `duration` and `count` as one value with sets 1 (sequencing thread, 2026-12-01; the fake’s is in `fakes.test.ts`)',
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
