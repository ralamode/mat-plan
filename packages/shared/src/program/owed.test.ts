import { describe, it } from 'vitest';

/**
 * The tests the program contract is still owed by **lane A (the schema chain) and the contract
 * owner** (FAM-1 plan §4: "`it.todo` lists of the tests each consumer still owes"), tagged by step.
 *
 * 🔴 **Each lane with a guide keeps its own list in a file it owns**, so deleting a line never owes
 * this directory's guide or another lane's:
 *
 * - lane P: none left (its last line was proved and the file deleted with 6d-ii, #633)
 * - lane E: `packages/db/src/writers/day/owed.test.ts`
 * - lane B: `apps/web/components/program-builder/owed.test.ts`
 * - lane C: `apps/web/components/day/owed.test.ts`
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
