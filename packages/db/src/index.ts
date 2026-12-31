// @mat-plan/db — Drizzle schema, migrations, and seed (catalogs).
// The app imports the client factory + schema/types from here; migrations and
// seeds are run via the scripts in ./scripts (GH Actions is the single migrator).
export * from './client';
export type * from './types';
// TEN-1: the household scope. Named re-exports, NOT `export *` — `makeHouseholdScope` (the shared
// brand application) must not reach `apps/web` on a bare specifier, and neither must
// `householdScopeForScript`, which is why that one lives in a module this barrel never names at all
// (writers/household-scope-script.ts → reachable only by relative path, from packages/db/scripts/**
// and src/seed.ts; see that file's "Who may call it").
// PROF-1 b-s adds `OwnerScope` and `ownerScope` to the same NAMED list, for the same reason:
// `makeHouseholdScope` must not reach `apps/web` on a bare specifier. ⚠️ `ownerScope` is a pure
// NARROWING, not a constructor — it cannot mint authority, only recognise it, so exporting it does
// not widen what the app can forge.
export {
  householdScopeForRequest,
  ownerScope,
  type HouseholdScope,
  type OwnerScope,
} from './scope';
// The single-sourced programmed-day query (V1-10 slice 2), run by both the app DAL and db:verify.
export * from './queries/program-day';
export * from './queries/export-month';
export * from './queries/export-prescribed';
// The single-sourced profile-picker query (TEN-1 1b). Under ADR 0006's session-only addressing `/p`
// is byte-identical for every household, so this query is the app front door's whole isolation
// boundary — db:verify must run the DAL's own function, not a lookalike.
export * from './queries/has-live-entries';
export * from './queries/household-profiles';
// AUTH-1 1c-4: the resolver's identity lookup. ⚠️ It returns INTERNAL household ids, and its own
// docblock refused this export for exactly that reason — but `packages/db`'s `exports` map publishes
// only `"."`, so `apps/web`'s DAL cannot reach it any other way, and the alternative (a lookalike in
// the app) is the thing TEN-1 extracted these modules to prevent. The containment is a GUARD instead:
// `src/scope.test.ts` pins that exactly one file under `apps/web` names it, and that file is the DAL
// resolver. A module-resolution boundary became an enforced one rather than an honour one.
export * from './queries/household-membership';
// The single-sourced pre-AUTH-1 scope resolution (TEN-1 1b) — db:verify proves the soft-deleted
// household case against a real database, which prose cannot.
export * from './queries/household-scope';
export * from './writers/bodyweight';
export * from './writers/checkin';
// V1-9b B1-1b: the ONLY module that HIDES an entry (the row writer's revive, private to
// `writers/day/log-row.ts`, only clears `deleted_at`, through `UNHIDE`), and the only read that returns
// a tombstone's values (ADR 0008 decisions 2 and 3.3).
export * from './writers/hide';
export * from './queries/hidden-entries';
// V1-9b B1-2: a day's clear events for the banner. Only the read: its conjuncts stay in the package.
export { clearEventsForDay } from './queries/clear-events';
// V1-24 3b-bw: Clear on the day page, through `hideEntries`. Its pre-read sees a hidden row too, but
// returns only its day (delete-and-restore.md's reader audit).
export * from './writers/single-value';
// V1-24 3b-life: the practice amend's guarded UPDATE and its re-read (the clear is in single-value).
export * from './writers/practice';
export * from './queries/last-bodyweight';
// The single-sourced find-or-create for `movements` (TEN-1 1d). Extracted so db:verify proves the
// catalog's CROSS-HOUSEHOLD behaviour against the same function the app runs — `movements` has no
// `household_id`, so that behaviour is TEN-2's verdict, not something this seam can close.
export * from './writers/movement-catalog';
// MOV-1 (Beta 1 G1b PR 8.5): the list of a group's own items, and the one rule for which name a logged
// item shows (8.6's day read is its third caller). The rename itself is with `newItem`, in
// `./writers/program`.
export { householdMovementRows, type HouseholdMovementRow } from './queries/household-movements';
export { shownItemName } from './queries/shown-item-name';
// PROF-1 a-r: the profile-identity write core (rename today; archive/restore at PROF-1 b). Extracted
// so `db:verify` runs the real UPDATE against two households — criterion 4 ("write nothing") is a
// row count, which only a real database can report.
export * from './writers/profile';
export * from './writers/ownership';
// GROUP-1 PR 1: an admin renames their own group, and the read of its name. By name, for
// `apps/web/lib/dal/household-settings.ts`, the one importer `apps/web/test/program-imports.test.ts`
// allows.
export { renameHousehold } from './writers/household';
export { householdName } from './queries/household-name';
// FAM-1 11b: the row writer, its un-tick and its re-tick, for step 12b's Server Actions.
export * from './writers/day';
// FAM-1 12a: the day resolver, and 12b's scope-miss read (`prescriptionLiveIn`), for step 12b's
// DAL. By NAME, never `export *` from `queries/day`
// (E7): its other modules take internal ids the caller must already have proved owned.
export { prescriptionLiveIn, resolveDayPlan, type ResolvedDayPlan } from './queries/day';
// Tech debt "Two reads of a logged row's live sets": the two-query read of live sets and their
// quantities, shared by the day page's DAL read and `readRowValues`. It takes internal ids already
// proved owned, so `lib/dal/entries.test.ts` pins its one app importer (`lib/dal/entries.ts`).
export { type LiveSet, type LiveSetQuantity, readLiveSets } from './queries/live-sets';
// FAM-1 lane P (6a-ii; the board's seam turn): the program writers behind ProgramActions and the
// builder's reads, each through the lane's own barrel, so the lane's helpers stay in the package.
export * from './writers/program';
export * from './queries/program';
// Beta 1 gate 2, S4: Progress's reads.
export * from './queries/progress';
// Beta 1 G1 chunk 2w (2w1): setting up a household, and D8's point read for the screen resolver.
// By NAME: the predicate fragment and the setup scope stay in the package.
export * from './writers/setup';
export { holdsEligibleCreateAdmission, normalizeAdmissionEmail } from './queries/setup/admission';
// The operator Admit screen, PR 1: the admit core, for the screen's DAL (PR 3). The plain admit only:
// the decision that takes a mode (`--recover`, `--fresh`) stays in the package, for the correction.
// `program-imports.test.ts` pins each of these to no importer until PR 3.
export { admitAddress, ADMIT_DAYS, type AdmitAnswer, type AdmitLock } from './admit/core';
export { ADMIT_DEADLINE_MS, withAdmitLockTx } from './admit/lock';
export {
  clerkInvitationsPortOver,
  type ClerkBackendClient,
  type ClerkInvitationsPort,
} from './admit/clerk-port';
// PURGE-1 PR 1's scheduled check counts with the purge's own predicate (numbers only, no Clerk).
export { ADMISSION_PURGE_AFTER_DAYS, countDue, countOverdue } from './queries/setup/purge';
// The fixed-identity seed public_ids (household + kid profiles) — re-exported so
// tooling (e.g. the ephemeral screenshot fixture) can target the seeded profile by
// its stable id instead of re-typing the UUID (constants convention, single source).
export {
  SEED_HOUSEHOLD_PUBLIC_ID,
  SEED_PROFILE_PUBLIC_ID,
  SEED_PROFILE_2_PUBLIC_ID,
  SEED_PROFILE_3_PUBLIC_ID,
  SEED_PROFILE_4_PUBLIC_ID,
  SEED_PROFILE_NAME,
  SEED_PROFILE_2_NAME,
  SEED_PROFILE_4_NAME,
  SEED_FULL_ROUTINE,
  SEED_ATHLETE_TWO_ROUTINE,
  // FAM-1 step 1: the program-fixtures flag, so the local harness and its containment test name it
  // by import rather than re-typing it.
  SEED_FIXTURES_ENV,
} from './seed';

export type { CheckinMonthRow, StrengthMonthRow } from './queries/export-month';
// The bound a request write puts on its advisory-lock wait, named so the app's order tests assert
// the value the writers set rather than re-typing it.
export { LOCK_TIMEOUT } from './writers/executor';
