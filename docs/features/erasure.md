---
feature: Erasure (the household graph)
owns:
  - packages/db/src/erasure/
  - packages/db/scripts/verify/erasure.ts
  - packages/db/scripts/corrections/erasure-gates.ts
  - packages/db/scripts/corrections/movement-gates.ts
---

# Erasure: the household graph

**Read this before adding a table, a foreign key, or a delete that removes a household's rows.**
The plan is [priv-3-guarded-deletion.md](../plans/priv-3-guarded-deletion.md) (`PRIV-3`); the
procedure people run is [runbooks.md](../runbooks.md) → "Delete a household and everyone in it"
(the script, since `PRIV-3` 2b-ii) and "Erase one athlete" (by hand until its script, `PRIV-3` 3-ii;
since 3-i none is run, because the core replaced the proof the hand SQL relied on).

## What this is

One committed list of the tables that hold a household's data, in the order a delete must walk them,
each with the predicate that selects one household's rows. Both erasures, and `OPS-3`'s restore,
read it. **PR 1 shipped the list and its proofs; PR 2a the delete core at household grain**
(`eraseHousehold`), with its pre-flights and proofs. Two entries call it: `CAT-3` R0's one-shot
and, since `PRIV-3` 2b-i, the standing `erase-household`, over one shared skeleton. Since 2b-ii the
household runbook runs that entry, and `erasure-account-recheck` decides each sign-in account before
step 6 (for the last household, its own refusal does). **Since `PRIV-3` 3-i the core also erases one
athlete** (a required `grain`); its entry, `erase-athlete`, is 3-ii. The flow is [architecture.md](../architecture.md) → "The
erasure graph".

## The map

| File                                                | What it holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/erasure/graph.ts`                  | `HOUSEHOLD_GRAPH` (21 tables, child before parent, `householdRows(scope)`; `CAT-3` A1 added `movement_equipment` and `movement_muscles`, scoped through `movementsOf`), `ATHLETE_GRAPH` (step 5's per-profile list), `REFERENCE_TABLES`, `NON_ABORTING_EDGES`, `isAthleteGrain`, `graphTableName`. Not in the barrel.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `packages/db/src/erasure/erase.ts`                  | The core, `eraseHousehold(exec, scope: OwnerScope, { apply, grain })`, `grain` required: `HOUSEHOLD_GRAIN`, or one athlete by `public_id` (`PRIV-3` 3-i). Dry run (counts, pre-flights, memberships or the athlete's programs, no lock) or one transaction (timeouts, restore point, locks, the athlete resolved again, pre-flights, counts, `DELETE … RETURNING` checked against each count and its owner). `rowsFor` is the one row predicate (household rows, AND the athlete scope at athlete grain). `PARENT_TABLES` (derived from drizzle's FK config), `LOCK_ORDER`, `ATHLETE_LOCK_ORDER`, and the five typed errors. The household report's members carry `hidden` and `liveElsewhere`; the athlete report's `blocks` are program `public_id`s only. Not in the barrel.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `packages/db/src/erasure/preflight.ts`              | Pre-flights (a)–(h): one join per shape, read as an unscoped census (re-exported by `verify/schema.ts` under the old names), as `householdPreflights(exec, scope)`, and, for (a), (b), (c), (h) (`ATHLETE_PREFLIGHT_CHECKS`), as `athletePreflightRows(exec, athlete)`, the core's athlete check. `blocksOnlyThisAthleteWasOn`: the athlete report, through `templateBlockIn(scope)`. (d) is `queries/movement-ownership.ts`'s `movementRefsIntoHousehold`, from the census's own join.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `packages/db/scripts/verify/erasure.ts`             | P1, P2, P7 and P8 (below), run by `verify.ts` after the lanes' modules and before `CAT-3`'s `verifyCatalogTables`, whose rolled-back rows they never see. P7's fixture plants a row in each join table on B's movement. Mutations `260`–`270` prove each can fail. Since PR 2a also the lock pins, P3 (erase H, K unchanged, a caller's throw rolls it back), P4 (each pre-flight refuses naming itself) and P5 (a hidden household, committed); mutations `279`–`286`. Since `PRIV-3` 3-i, P6 ("Erase one athlete" through the core, step 5's proof moved here) and the athlete lock pins; mutations `813`, `814`, `816`–`818`. Since `CAT-3` R0 and R1, the one-shot erasure's and step 5's proofs, and R4's counts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `packages/db/scripts/corrections/erasure-gates.ts`  | Both household erasures' pure gates and output (`CAT-3` R0, `PRIV-3` 2b): `erasureTargetIssue(url, observed, { apply, productionOnly })`, which refuses every target it can recognise as not production (unset, local, no database name, a host override, the preview, then a `current_database()` that is the preview or not the URL's; only `erase-household`'s dry run may read the preview); the target parse, the seed refusal, the migration and catalog compares, `EXPECT_ERASED_ROWS`, the `PERSONAL` block and `erasureRefusal`; the runbook's step labels the output cites (`HOUSEHOLD_RUNBOOK_CITES`, held to `runbooks.md` by its unit test); and the account re-check's position-only lines and refusals (`recheckLines`, `recheckRefusal`, and `recheckLastHousehold`, the last-household words the runbook's step 6 acts on, held to it by the unit test). `erasure-account-recheck` in `registry.ts` (`PRIV-3` 2b-ii) reuses the gate production-only with the `current_database()` it reads, the migration check, and a refusal when no live household outside the seed remains, so it never answers `no` from the wrong or an empty database. Their callers in `corrections/registry.ts` share `runHouseholdErasure`: a read-only dry run in one snapshot, and an apply that checks the journal, compares the global catalog around the core inside its own transaction, and throws on a total that differs from the dry run's, which rolls everything back. Proofs at the end of `verify/erasure.ts`; mutations `336`–`339`, `540`–`544`, `755`–`759`, `800`–`807`. |
| `packages/db/scripts/corrections/movement-gates.ts` | The fresh start's step 5 (`CAT-3` R1): `legacyMovementDeletionIssue`, the pure gate of `delete-legacy-movements-2026-11-20`, which refuses a foreign key into `movements` it cannot count (not one column onto `id`) or that does not abort a delete, any reference to a legacy row (hidden rows included), and under `--apply` a count that differs from `EXPECT_LEGACY_*`. The keys come from `pg_constraint` through `queries/movement-ownership.ts` (`foreignKeysIntoMovements`, `movementReferenceCounts`). Proofs at the end of `verify/erasure.ts`, with R4's counts on the movements-ownership report; mutations `545`–`561`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `packages/db/src/writers/ownership.ts`              | The leaves the predicates are built from, including `householdRowIs` and `householdMemberInHousehold`. Owned by [write-path.md](./write-path.md): it is the one module allowed to unwrap a scope.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

## Invariants that live between the files

1. **The order follows the catalog, not the prose.** P2 requires every foreign key into a graph table
   to come from a graph table at a lower index. A new table, or a new FK, goes into the graph in the
   same PR, or `db:verify` goes red (P1 for the table, P2 for the edge).
2. **A foreign key that does not abort is named.** A `CASCADE` or `SET NULL` key into the graph
   must be in `NON_ABORTING_EDGES` with its guard: `cascade`, or the runbook pre-flight letter that
   refuses the cross-household row first. P2 compares the list with `pg_constraint`.
3. **The two-reference rows use `AND`.** `prescription_targets` and `program_assignments` are a
   household's only when the athlete **and** the program are. A straddling row is matched by
   neither household, so its parent's delete aborts `23503`: fail closed. P7 plants both straddles.
   ⚠️ `OR` deletes another family's row instead.
4. **Never a `deleted_at` conjunct.** A hidden row is still erased. P7 plants a hidden row in every
   graph table that has a `deleted_at` column and requires B's predicate to match it; P8 plants a
   hidden athlete with a hidden row and requires the household form to select it. ⚠️ P8's "same
   rows" holds only on data with no straddling row: a per-profile scope takes an athlete's target or
   assignment on another household's program, and the `AND` leaves it. The core's athlete
   pre-flights (a) and (h) refuse that row before any delete.
5. **Athlete grain is derived, never stored.** `isAthleteGrain` is membership in `ATHLETE_GRAPH`,
   and P2 requires the graph's athlete-grain tables to be that list in graph order. P8 requires the
   two forms to select the same **rows** for household B. `verify/schema.ts` holds the same list
   against every table reachable from `profiles`, and the runbook's step-4 table and count block
   against it. **Step 5's erasure proof is P6** (`verify/erasure.ts`, `PRIV-3` 3-i): the core at
   athlete grain erases exactly the athlete's planted rows, known counts per table, and leaves the
   sibling, the household's other rows and household B as they were. At athlete grain `rowsFor` ANDs
   the household form with the athlete scope, and every deleted row's owner must be the athlete.
6. **A predicate is built from a leaf, never from `scope.householdId`.** The leaves live in
   `ownership.ts`; `src/scope.test.ts` fails the build on any other module unwrapping a scope.

7. **The lock order starts with the program writers' order.** `LOCK_ORDER` (`erase.ts`, whose
   docblock has the reasoning): `program_blocks`, `profiles`, the household row, the two again, then
   the other parents parent-first, all `FOR UPDATE`, each table in id order. It cannot deadlock with
   the program writers on a program that existed when it started (one created mid-run is locked in
   the second pass, after the athletes); it **can** with a log write (the row writer takes the session before the
   profile), and Postgres then aborts one side: if that is the erasure, re-run from the dry run.
   Pinned from the source (mutations `285`, `286`, `331`), since PGlite cannot show a wait.
   **At athlete grain** the list is `ATHLETE_LOCK_ORDER`: `LOCK_ORDER`'s athlete-grain tables once
   each, the athlete's `profiles` row first, no block and no household row. The lock goes through
   `rowsFor`, and the athlete is resolved again after it (mutations `816`, `818`).
8. **Locks before the pre-flights, inside the transaction.** At READ COMMITTED a straddling row
   committed after the check would otherwise be deleted, nulled or aborted on. (e), (f) and (g)
   guard `SET NULL` keys: they are the only thing between H's erasure and H's typed text left on
   another family's row, so each has its own mutation. **At athlete grain** the letters are (a), (b),
   (c) and (h) (`ATHLETE_PREFLIGHT_CHECKS`), the rows one athlete's walk leaves behind; (d)–(g) guard
   household-grain deletes the athlete grain never makes.
9. **The core never commits a caller's transaction.** It works inside `exec.transaction(…)`: given a
   transaction, that is a savepoint, so a caller (R0) can compare the returned `total` and throw to
   roll everything back. P3 proves it. Its `SET LOCAL` timeouts (`setLocalTimeouts`,
   `writers/executor.ts`) last until the caller's transaction ends when the core succeeds; a
   refusal rolls them back with its savepoint.
10. **The global catalog survives every erasure; only step 5 removes reference data.** No household's
    `householdRows` match a global movement, so the core leaves them (P3). `CAT-3` R1's step 5 is the
    one exception: it deletes the OLD global movements (not `movementIsCatalog()` rows, or a legacy
    seed `public_id`) and their join rows, and only while nothing references them, by keys read from
    `pg_constraint`. `db:verify` holds that set equal to `CENSUS_REFERENCE_TABLES` plus
    `MOVEMENT_JOIN_TABLES` (mutation `555`), so a new FK into `movements` reddens both. ⚠️ **Never
    restore an extract taken before the fresh start** into a database after it: the global movements
    it names are gone.

## Traps

- **`db:verify`'s shared database holds no old built-in since CAT-3 F1-i.** The fresh start's step-5
  and R4 proofs (`verify/erasure.ts`) plant the legacy rows they delete or count with
  `plantLegacyGlobals` (`verify/harness.ts`), inside their own rolled-back transaction.

- **A proof of a session setting must reset it first.** The last migration and the seed leave the
  session at `lock_timeout` 5s and `statement_timeout` 60s, the values `setLocalTimeouts` sets, and
  PGlite has one session, so a check that reads them back passes whether or not the code set them.
  `verifyTimeoutsHold` resets both, asserts each one was reset, and restores them afterwards;
  mutation 335 is the case it would otherwise miss.
- `movementIsAvailableTo` and `templateBlockIn` / `liveTemplateBlockIn` look like the right leaves
  and are not: the first adds `household_id IS NULL` (the global catalog, which must survive), the
  others miss legacy blocks (`liveTemplateBlockIn` hidden ones too). The athlete report
  (`blocksOnlyThisAthleteWasOn`) uses `templateBlockIn` on purpose: a hidden program only the athlete
  was on is still offered, and a legacy block has no assignment.
- drizzle's `and()` does not parenthesize its operands, so a two-part predicate carries its own
  parentheses; P7's `both()` wraps each side for the same reason.
- **A database error from inside the core is a `DrizzleQueryError` whose message holds the household's
  id** and, at athlete grain, the athlete's `public_id` and internal id (drizzle puts the bound
  parameters in it). Every caller catches it, redacts
  (`scripts/corrections/redact.ts`) and prints only `cause.code` and `cause.constraint`; only the
  core's own typed errors are safe to print as they are.
- The report's `members` are Clerk user ids: personal identifiers. A caller prints them only under a
  privileged heading (PR 2b) or not at all (R0 prints counts). `liveElsewhere` is the resolver's own
  rule (`isLiveMembership`: member row and household live), read as of the transaction; 2b re-reads
  it immediately before any Clerk deletion.
- Runbook pre-flight (i) (an entry in another profile's session, any household) is not in the core:
  it is not about one household, and the day resolver already refuses it on read.
- `OPS-3` restores in reverse graph order into a database that already holds `REFERENCE_TABLES` and
  every global movement the household references, **with those movements' equipment and muscle
  rows** (`CAT-3` A1): no household's `householdRows` match them, so an extract never carries them.
- A library movement's join rows are matched by no household (`CAT-3` A1's S2 proof in
  `verify/catalog.ts`, mutations `318` and `319`). P7 cannot see that case: none of its fixture rows is
  on a global movement.
