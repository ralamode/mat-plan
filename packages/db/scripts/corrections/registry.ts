import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  E2E_SESSION_BYPASS_USER,
  ENTRY_STATUS,
  HOUSEHOLD_DEFAULT_NAME,
  HOUSEHOLD_ROLE,
  MOVEMENT_SEED_PUBLIC_IDS,
  newId,
  SEED_METRIC_KEYS,
  SEED_PUBLIC_IDS,
  type Unit,
} from '@mat-plan/shared';
import { CATALOG_SLUGS } from '@mat-plan/shared/catalog/data';
import { and, eq, inArray, isNull, notInArray, or, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';

import { SEED_FULL_ROUTINE, SEED_HOUSEHOLD_PUBLIC_ID } from '../../src/seed';
import type { Database } from '../../src/client';
// TEN-2c: the one definition of "a movement is REFERENCED", shared with `db:verify`,
// `runbooks.md` pre-flight (d) and (by requirement) TEN-2b-2's correction + TEN-2c-1's split.
import {
  crossHouseholdMovementRefs,
  foreignKeysIntoMovements,
  movementReferenceCounts,
  sharedMovementRows,
} from '../../src/queries/movement-ownership';
import type { IdIn } from '../../src/erasure/graph';
import type { HouseholdScope } from '../../src/scope';
import * as schema from '../../src/schema';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import {
  accountIssue,
  CREATE_HOUSEHOLD_ACCOUNTS_ENV,
  liveMembershipsOf,
  parseAccountList,
} from './accounts';
import { REMOVE_MEMBER_FLAGS, REMOVE_MEMBER_NAME, runRemoveMember } from './remove-member';
import { CorrectionRefusal, FAILED_AT, redactedFailure } from './redact';
import {
  ADMIT_EMAIL_ENV,
  ADMIT_FLAGS,
  ADMIT_NAME,
  admitLockOn,
  CLERK_SECRET_KEY_ENV,
  PURGE_AS_OF_ENV,
  runAdmit,
} from './admit';
import { clerkInvitationsPort } from './clerk-invitations';
import { note, summaryLine, type CorrectionLine } from './summary';
import {
  correctionTargetDatabaseIsUnnamed,
  correctionTargetIsPreview,
  correctionTargetUrl,
  seedHouseholdClaimIsAllowed,
} from './target-url';
import {
  eraseHousehold,
  ErasureItemNotInHousehold,
  ErasureProgramNotInHousehold,
  ErasureWorkoutNotInHousehold,
  type ErasureGrain,
  type ErasureReport,
  HOUSEHOLD_GRAIN,
} from '../../src/erasure/erase';
import { ownerScope, type OwnerScope } from '../../src/scope';
import { rowsOf, setLocalTimeouts, type Executor, type Reads } from '../../src/writers/executor';
import {
  ATHLETE_RUNBOOK_AFTER,
  ATHLETE_RUNBOOK_BEFORE,
  athleteApplyHint,
  athleteBlocksIssue,
  athleteLines,
  athleteTailIssue,
  catalogLossIssue,
  elsewhereLine,
  ERASE_REQUESTER_ENV,
  erasureAthleteTargetOf,
  erasureLines,
  erasureProgramsTargetOf,
  EXPECT_REMOVE_PROGRAMS,
  GRAIN_NOT_FOUND,
  missingRemovalDigestIssue,
  programsNotFound,
  removalApplyHint,
  removalDigestIssue,
  removalLines,
  REMOVAL_RUNBOOK_AFTER,
  REMOVAL_RUNBOOK_BEFORE,
  erasureRefusal,
  erasureTargetIssue,
  productionPinLine,
  erasureTargetOf,
  EXPECT_ATHLETE_BLOCKS,
  EXPECT_ATHLETE_ID_TAIL,
  EXPECT_ERASED_ROWS,
  ERASE_RECHECK_ACCOUNTS_ENV,
  grainIssue,
  HOUSEHOLD_RUNBOOK_AFTER,
  HOUSEHOLD_RUNBOOK_BEFORE,
  idsPrintable,
  migrationIssue,
  missingRestatementIssue,
  NOT_FOUND,
  parseExpectedRows,
  personalLines,
  preflightNotes,
  recheckLines,
  recheckLastHousehold,
  recheckRefusal,
  requesterIssue,
  restorePointLine,
  seedTargetIssue,
  tablesWithRows,
  type CatalogIds,
  type MigrationState,
  type ResolvedAthlete,
  anyCheckRefuses,
  BLOCKED_SUMMARY,
  erasureOneTargetOf,
  EXPECT_REMOVE_ITEM,
  EXPECT_REMOVE_WORKOUT,
  itemRemovalDigest,
  itemRemovalLines,
  ONE_REMOVAL_RUNBOOK,
  oneRemovalApplyHint,
  oneRemovalDigestIssue,
  workoutRemovalDigest,
  workoutRemovalLines,
} from './erasure-gates';
import {
  athleteInHousehold,
  householdMemberInHousehold,
  householdRowIs,
  inHousehold,
  insertHouseholdMember,
  isLiveProfile,
  movementIsCatalog,
  movementIsGlobal,
} from '../../src/writers/ownership';
import {
  deletedCountIssue,
  LEGACY_COUNT_ENV,
  legacyMovementDeletionIssue,
  legacyMovementTargetIssue,
  parseExpectedLegacyCounts,
  type LegacyMovementCounts,
} from './movement-gates';

/**
 * One guarded, idempotent correction to live data.
 *
 * `run` MUST be safe to call twice: every `WHERE` includes the value being corrected *from*, so a
 * second run matches nothing and reports 0. That is what makes `--apply` re-runnable after a partial
 * failure, and what stops a correction becoming a second, wrong write.
 */
export type Correction = {
  name: string;
  /** One line, in the past tense — what was wrong. */
  what: string;
  /**
   * The backlog row that fixes the CAUSE, or the row that owns a standing operation
   * (`erase-household`). A correction treats data; the bug still needs a PR.
   */
  issue: string;
  /**
   * `'report'` — this entry **only reads**, with or without `--apply`, and its output is a census
   * rather than a list of pending writes. Absent means the ordinary thing: it writes under `--apply`.
   *
   * ⚠️ **It exists because `correct.ts` otherwise LIES about a reporter.** The runner prints
   * *"No matching rows — already corrected, or the guard did not match"* on an empty result, which for
   * a reporter is the **good** outcome reported as the wrong thing, and *"Re-run with --apply to write
   * them"* on a non-empty one, which a reporter can never do. One discriminator, three strings
   * branched — see `scripts/correct.ts`. (Added at TEN-2c, which brought the first reporter.)
   *
   * ⚠️ **Rules 2, 4, 5 and 7 below are VACUOUS for a reporter**, not merely satisfied: there is no
   * value being corrected *from*, no `updated_at` to touch, no resurrection to avoid and no write to
   * wrap in a transaction. Rules 1, 3, 6, 8, 9 and 10 all still bind, and rule 9 binds harder — a
   * census is output-only, so what it prints is the whole surface.
   */
  kind?: 'report';
  /**
   * Returns a human-readable line per row it would change (dry run) or did change (`--apply`). A line
   * that describes no write ("nothing to do", "already claimed") is a `note(…)`, which the runner
   * prints and never counts (`./summary.ts`).
   */
  run: (db: Database, apply: boolean, flags?: ReadonlySet<string>) => Promise<CorrectionLine[]>;
  /**
   * The flags this correction takes besides `--apply` (the admit correction's modes, chunk 2w D7).
   * `correct.ts` refuses any flag not listed here, so a correction with none takes `--apply` only.
   */
  flags?: readonly string[];
};

/**
 * The scope of a LIVE household named by its stable `public_id` — README rule 3 (never an internal
 * id from outside this database). `null` when this database has no such household, so each caller
 * decides what that means: a correction that cannot find its target must refuse, never guess.
 *
 * Extracted at its SECOND consumer, not speculatively (the `ownership.ts` rule): TEN-1 1b's scoped
 * `isLiveProfile` needs a NAMED household for a correction, which has no request to derive one
 * from, and `nullRoutineToFull` already resolved one this way. The lookup also carries
 * `deleted_at IS NULL`, which only makes it stricter — a soft-deleted household reports "not in
 * this database" instead of matching.
 *
 * ⚠️ **It returns the SCOPE, not the id** (TEN-1 1d, all three remaining predicates converted). A
 * correction now never holds a raw `household_id`, so ADR 0006's forward requirement 1 — the scope
 * stays a *capability* and is unwrapped in exactly one place (`ownership.ts` → `inHousehold`) —
 * holds in this script too, not only in the app. `householdScopeForScript` is the constructor
 * `packages/db/src/index.ts` deliberately does not re-export, so the app can never reach the one
 * that takes an id as an argument.
 */
async function liveHouseholdScope(db: Database, publicId: string): Promise<HouseholdScope | null> {
  const [row] = await db
    .select({ id: schema.households.id })
    .from(schema.households)
    .where(and(eq(schema.households.publicId, publicId), isNull(schema.households.deletedAt)))
    .limit(1);
  return row ? householdScopeForScript(row.id) : null;
}

/**
 * `liveHouseholdScope`, for a correction whose target household MUST be here: it throws rather than
 * returning `null`, so a correction that cannot find its household refuses instead of guessing.
 * Extracted at its second consumer (`kbSwingsLoadRepsSwap`, `bodyweightDuplicates`), which carried
 * the same refusal block word for word. `nullRoutineToFull` keeps the nullable form on purpose — a
 * database without the seeded household is "nothing to do" for it, not an error.
 */
async function requireLiveHouseholdScope(db: Database, publicId: string): Promise<HouseholdScope> {
  const scope = await liveHouseholdScope(db, publicId);
  if (scope === null) {
    throw new Error(`household ${publicId} is missing or soft-deleted here — wrong target?`);
  }
  return scope;
}

/**
 * 2026-09-28 — an athlete's KB swings were logged `20 × BW` when the session was **10 reps × 20 lb**,
 * five sets.
 *
 * Two app bugs produced it, both V1-24: the strength form offered a BW toggle on a movement the
 * catalog declares as loaded (`kb_swings` is seeded `isBodyweight: false, unitDefault: 'lb'`), and
 * `isEditableSet` (the form's, retired at FAM-1 12f) refused to edit a bodyweight set — which, with
 * no delete action anywhere in the app, made it **unrecoverable through the UI**. Hence a correction.
 *
 * The fix, per set: `reps 20 → 10`, clear `is_bodyweight`, and add the `primary` mass quantity of
 * 20 lb that should have been there. Note the quantity is an INSERT, not an update — a bodyweight set
 * has no quantity row at all, which is exactly why the read line said `20 × BW`.
 */
const kbSwingsLoadRepsSwap: Correction = {
  name: 'kb-swings-2026-09-28',
  what: '5 KB-swing sets logged `20 × BW`; they were `10 reps × 20 lb`',
  issue: 'V1-24',
  async run(db, apply) {
    const TARGET_PROFILE_PUBLIC_ID = '019826b4-0000-7000-8000-000000000001';
    const DAY = '2026-09-28';

    // TEN-1 1d: the owner half of this WHERE used to be a hand-typed
    // `eq(profiles.public_id, …) ∧ profiles.deleted_at IS NULL` — the last copy of the predicate in
    // this file. It is `isLiveProfile` now, which adds the household conjunct. That is STRICTLY
    // NARROWER than what shipped, and the narrowing is the point: a correction aimed at a profile
    // in some other household would be the worst version of this tool — an irreversible write to a
    // family that never reported a problem. The row set is unchanged, because this profile is in
    // the seeded household (and this correction was applied on 2026-09-30, so the `is_bodyweight`
    // guard already makes a re-run a no-op either way).
    const scope = await requireLiveHouseholdScope(db, SEED_HOUSEHOLD_PUBLIC_ID);

    // Target by (profile public_id, day, movement slug) — never an internal id, which differs
    // between environments. The `is_bodyweight` predicate is the GUARD: once corrected, it matches
    // nothing.
    const sets = await db
      .select({
        id: schema.entrySets.id,
        publicId: schema.entrySets.publicId,
        idx: schema.entrySets.idx,
        reps: schema.entrySets.reps,
      })
      .from(schema.entrySets)
      .innerJoin(schema.entries, eq(schema.entries.id, schema.entrySets.entryId))
      .innerJoin(schema.profiles, eq(schema.profiles.id, schema.entries.profileId))
      .innerJoin(schema.movements, eq(schema.movements.id, schema.entries.movementId))
      .where(
        and(
          isLiveProfile(TARGET_PROFILE_PUBLIC_ID, scope),
          eq(schema.entries.activityDate, DAY),
          eq(schema.movements.slug, 'kb_swings'),
          eq(schema.entrySets.isBodyweight, true), // ← the guard: already-fixed rows don't match
          isNull(schema.entrySets.deletedAt),
          isNull(schema.entries.deletedAt),
        ),
      )
      .orderBy(schema.entrySets.idx);

    const changes = sets.map(
      (s) => `set ${s.idx} (${s.publicId}): reps ${s.reps} → 10, BW → 20 lb primary`,
    );
    if (!apply || sets.length === 0) return changes;

    // One transaction: a set left half-corrected (reps fixed, still bodyweight, no quantity) is a
    // worse state than the bug — it would read `10 × BW` and look deliberate.
    await db.transaction(async (tx) => {
      for (const s of sets) {
        await tx
          .update(schema.entrySets)
          .set({ reps: 10, isBodyweight: false, updatedAt: sql`now()` })
          .where(eq(schema.entrySets.id, s.id));

        // INSERT, not update — a bodyweight set carries no quantity row at all.
        await tx.insert(schema.entrySetQuantities).values({
          clientId: crypto.randomUUID(),
          entrySetId: s.id,
          slot: 'primary',
          dimension: 'mass',
          unit: 'lb',
          valueNum: '20',
        });
      }
    });
    return changes;
  },
};

/**
 * 2026-09-30 — an athlete's weigh-in was logged **three times** on one day, and nothing in the app can
 * remove the two extra rows.
 *
 * The bug is V1-24 S1: `bodyweight-form.tsx` resets *and rotates the `client_id`* on success, while
 * `logBodyweight` dedupes on `client_id` alone — so a corrected typo writes a second row instead of
 * replacing the first. PR 1a closed that path through the UI; two concurrent mounts can still do it
 * until **1d**'s scoped unique index. Hence a correction: there is no delete action anywhere in the
 * app, so the extra rows are unreachable.
 *
 * **Which row survives is Ray's call, not this script's** (asked with all three values on screen,
 * 2026-09-30): the **12:17 morning weigh-in**. Two of the three rows hold the same value and the
 * 19:46 pair was six seconds apart, so the only thing that distinguishes them is time of day — which
 * for a bodyweight reading is the whole point.
 *
 * ## Why there is no value in the guard
 *
 * `.github/SECURITY.md` → Sensitive data classifies bodyweight as privileged (never logged, never
 * returned outside the household), and this repo is **public**, so the from-value a guard would
 * normally carry (README rule 2) cannot be committed. The `updated_at` token does rule 2's job
 * instead: it is per-row, any write bumps it, and a mismatch means the row changed since the read.
 * `deleted_at IS NULL` is what makes a second run a no-op. See the plan's Decision 20.
 *
 * ⚠️ **The token is NOT the mechanism 1b's amend uses.** Decision 11 deleted that token — 1b guards
 * on the value, because a token crossing a DTO, a form field and drizzle's `Date` mapping loses the
 * microseconds Postgres stores. Here it is a literal cast in SQL (`::timestamptz`), so it never
 * round-trips through a `Date` and the precision survives.
 *
 * ⚠️ **Soft-deleting these rows frees their `client_id` slots.** `uq_entries_client_id` is partial
 * (`WHERE deleted_at IS NULL`), so a retried POST from a tab left open since 19:46 would no longer
 * conflict and would insert a *new* row — re-creating the duplicate 1d aborts on. That is why 1d is
 * gated on re-running the duplicate query just before it merges, not on this correction having run.
 *
 * (1d's index is slot-ready since the plan's 2026-09-30 amendment — `(profile_id, activity_date,
 * coalesce(context, 'morning'))` for V1-32, so a NULL context IS the default slot — which changes
 * nothing here: every row in prod today is slot-less.)
 */
// The profile id is a **literal and not `SEED_PROFILE_PUBLIC_ID`** on purpose: that const means "the
// profile the seed creates", while this is "the profile that owned these rows in prod on 2026-09-30".
// A correction is a frozen record and must not follow a symbol that could be re-pointed (Decision 21).
const DUP_TARGET_PROFILE_PUBLIC_ID = '019826b4-0000-7000-8000-000000000001';
const DUP_DAY = '2026-09-30';
const DUP_UNIT: Unit = 'lb';

/** One row as the read captured it: which row, and the token proving it has not moved since. */
type CapturedRow = { readonly publicId: string; readonly token: string };

// Deliberately NOT `as const`: literal types would make the assert below a tautology the compiler
// rejects (TS2367) — and an assertion that cannot fail is this repo's recurring failure mode.
const KEEPER: CapturedRow = {
  publicId: '01a0f23f-428e-720a-b704-41468c2ad38c',
  token: '2026-09-30 12:17:07.217351+00',
};

const LOSERS: readonly CapturedRow[] = [
  { publicId: '01a0f3db-08b6-75a6-b0c7-5195e090d5fe', token: '2026-09-30 19:46:53.241117+00' },
  { publicId: '01a0f3db-1f7a-75fd-9d67-a1c79cfac928', token: '2026-09-30 19:46:59.068208+00' },
];

// Free, and worth having: after Decision 20 dropped the value, a loser differs from the keeper by
// `public_id` and token alone, so a copy-paste slip would otherwise be invisible. Nothing
// typechecks `packages/db/scripts/**` (DX-7), so this is a runtime check on purpose.
assert(
  !LOSERS.some((l) => l.publicId === KEEPER.publicId),
  'a loser must never be the keeper — check the ids against the plan',
);

/** The shape pins every read and the UPDATE share, so they cannot drift into matching other rows. */
const bodyweightShapeOn = (day: string) =>
  and(
    eq(schema.entries.metricKey, SEED_METRIC_KEYS.bodyweight), // constant, never an argument
    eq(schema.entries.activityDate, day),
    eq(schema.entries.unit, DUP_UNIT),
    eq(schema.entries.status, ENTRY_STATUS.done),
    isNull(schema.entries.deletedAt),
  );

/** One loser's full guard: the shape pins + its own id + the token that says it has not moved. */
const loserGuard = (loser: { publicId: string; token: string }) =>
  and(
    eq(schema.entries.publicId, loser.publicId),
    sql`${schema.entries.updatedAt} = ${loser.token}::timestamptz`,
    bodyweightShapeOn(DUP_DAY),
  );

/**
 * Every live bodyweight row for one profile-day, whatever its unit, status or slot. Deliberately NOT
 * `bodyweightShapeOn`: the post-write invariant must count what 1d's index will govern, not what this
 * correction happens to target.
 *
 * ⚠️ **It is NOT 1d's predicate verbatim any more.** The plan's 2026-09-30 amendment made 1d
 * slot-ready for V1-32: the index keys on `(profile_id, activity_date, coalesce(context, 'morning'))`
 * — a NULL context and 'morning' are the SAME slot — so the general rule becomes one weigh-in per SLOT. That does not weaken this check — every row in prod today is
 * slot-less, this correction's day must end with exactly one weight either way, and counting without
 * `context` is the stricter of the two.
 */
const liveBodyweightOn = (profileId: number, day: string) =>
  and(
    eq(schema.entries.profileId, profileId),
    eq(schema.entries.activityDate, day),
    eq(schema.entries.metricKey, SEED_METRIC_KEYS.bodyweight),
    isNull(schema.entries.deletedAt),
  );

/** Rendered in UTC explicitly — `::text` renders in the SESSION zone, which differs on a laptop. */
const utc = (col: PgColumn, format: string) =>
  sql<string>`to_char(${col} at time zone 'UTC', ${format})`;

const bodyweightDuplicates: Correction = {
  name: 'bodyweight-duplicates-2026-09-30',
  what: '3 weigh-ins logged on one day; the 12:17 morning row is the one to keep',
  issue: 'V1-24',
  async run(db, apply) {
    // ── 1. the owner ────────────────────────────────────────────────────────────────────────────
    // `isLiveProfile` is THE live-profile predicate (V1-24 PR 1b, writers/ownership.ts), so this is
    // not a 12th hand-typed copy. The reuse lens asked for it when #192 was still open and the answer
    // was "not until it is on main"; #192 merged while this PR was in flight, so it is imported.
    //
    // TEN-1 1b: that predicate now REQUIRES a household scope, and a correction has no request to
    // derive one from — so it NAMES the household, resolved by `public_id` beside the profile. A
    // correction that matched a profile in some other household would be the worst possible version
    // of this tool: an irreversible write to a family that never reported a problem. The scope is
    // `householdScopeForScript`, which `packages/db/src/index.ts` deliberately does not re-export,
    // so the app can never reach the constructor that takes an id as an argument.
    const scope = await requireLiveHouseholdScope(db, SEED_HOUSEHOLD_PUBLIC_ID);
    const [profile] = await db
      .select({ id: schema.profiles.id })
      .from(schema.profiles)
      .where(isLiveProfile(DUP_TARGET_PROFILE_PUBLIC_ID, scope));

    if (!profile) {
      throw new Error(
        `profile ${DUP_TARGET_PROFILE_PUBLIC_ID} is missing or soft-deleted in this database — wrong target?`,
      );
    }

    // ── 2. the keeper, read LIVE, in both modes ─────────────────────────────────────────────────
    // The dry run is the only gate a human reads before an irreversible write, so it must report the
    // row as it is now rather than a constant from this file.
    const [keeper] = await db
      .select({
        value: schema.entries.valueNum,
        unit: schema.entries.unit,
        loggedAt: utc(schema.entries.createdAt, 'HH24:MI:SS'),
        amended: sql<boolean>`${schema.entries.updatedAt} <> ${KEEPER.token}::timestamptz`,
      })
      .from(schema.entries)
      .where(
        and(
          eq(schema.entries.publicId, KEEPER.publicId),
          eq(schema.entries.profileId, profile.id),
          eq(schema.entries.activityDate, DUP_DAY),
          eq(schema.entries.metricKey, SEED_METRIC_KEYS.bodyweight),
          isNull(schema.entries.deletedAt),
        ),
      );

    if (!keeper) {
      throw new Error(
        `the keeper ${KEEPER.publicId} is gone (soft-deleted, or never in this database). ` +
          `Deleting the other rows would leave ${DUP_DAY} with no weight at all, which is worse ` +
          `than the duplicate. Re-read the day before running this again.`,
      );
    }

    // The value is privileged (SECURITY.md) and this repo is public, so it is printed ONCE, on its own
    // marked line, and never inside the per-change lines — a pasted diff then carries no value.
    const keeping =
      `keeping ${KEEPER.publicId} (logged ${keeper.loggedAt} UTC` +
      `${keeper.amended ? ', amended since the read' : ''})`;

    // ── 3. classify every named loser ───────────────────────────────────────────────────────────
    const doomed: { publicId: string; token: string; loggedAt: string }[] = [];

    for (const loser of LOSERS) {
      const [matched] = await db
        .select({ loggedAt: utc(schema.entries.createdAt, 'HH24:MI:SS') })
        .from(schema.entries)
        .where(loserGuard(loser));

      if (matched) {
        doomed.push({ ...loser, loggedAt: matched.loggedAt });
        continue;
      }

      // No match: either it is already done, or something moved. Those are opposite situations and
      // `correct.ts` prints the same line for both, so the difference has to be made here.
      const [raw] = await db
        .select({ deleted: sql<boolean>`${schema.entries.deletedAt} is not null` })
        .from(schema.entries)
        .where(eq(schema.entries.publicId, loser.publicId));

      if (!raw) {
        throw new Error(
          `${loser.publicId} does not exist in this database — wrong target, or the wrong ids.`,
        );
      }
      if (raw.deleted) continue; // already corrected; a resumed run proceeds with the rest

      throw new Error(
        `${loser.publicId} is still live but no longer matches its guard — its updated_at or its ` +
          `shape has changed since the read. Nothing was written. Re-run the duplicate query and ` +
          `re-derive the ids before trying again.`,
      );
    }

    // ── 3b. the day's live count, in BOTH modes ────────────────────────────────────────────────
    // The dry run must check everything the apply checks, and the 0-change re-run is the proof the
    // runbook relies on: the day must hold exactly the keeper plus what is still to delete. A FOURTH
    // live row (logged after the read) is refused here instead of only at the apply's invariant.
    const [{ live: liveNow }] = await db
      .select({ live: sql<number>`count(*)::int` })
      .from(schema.entries)
      .where(liveBodyweightOn(profile.id, DUP_DAY));

    if (liveNow !== doomed.length + 1) {
      throw new Error(
        `${liveNow} live bodyweight rows on ${DUP_DAY}, expected ${doomed.length + 1} (the keeper + ` +
          `${doomed.length} still to delete). Another row was logged since the read. Nothing was ` +
          `written; re-run the duplicate query.`,
      );
    }

    if (doomed.length === 0) return [];

    console.log(`  keeper value (privileged, do not paste): ${keeper.value} ${keeper.unit}\n`);

    const changes = doomed.map(
      (l) => `soft-delete ${l.publicId} (logged ${l.loggedAt} UTC) — ${keeping}`,
    );
    if (!apply) return changes;

    // ── 4. one transaction ──────────────────────────────────────────────────────────────────────
    await db.transaction(async (tx) => {
      // `createDbPool` sets only connectionTimeoutMillis, so without these a blocked row lock waits
      // forever. A correction is DDL-adjacent ops work; AGENTS.md takes the same posture for DDL.
      await setLocalTimeouts(tx, '30s');

      // Re-check the keeper under a row lock. A plain SELECT takes no lock under READ COMMITTED, so
      // doing this inside the transaction narrows the window but does not close it — the lock does.
      const [locked] = await tx
        .select({ id: schema.entries.id })
        .from(schema.entries)
        .where(
          and(
            eq(schema.entries.publicId, KEEPER.publicId),
            eq(schema.entries.profileId, profile.id),
            eq(schema.entries.activityDate, DUP_DAY),
            eq(schema.entries.metricKey, SEED_METRIC_KEYS.bodyweight),
            isNull(schema.entries.deletedAt),
          ),
        )
        .for('update');

      if (!locked) {
        throw new Error(
          `the keeper ${KEEPER.publicId} was deleted while this ran — rolled back, nothing written.`,
        );
      }

      for (const loser of doomed) {
        const deleted = await tx
          .update(schema.entries)
          .set({ deletedAt: sql`now()`, updatedAt: sql`now()` }) // README rule 4
          .where(loserGuard(loser)) // the SAME guard the read used
          .returning({ publicId: schema.entries.publicId });

        if (deleted.length !== 1) {
          throw new Error(
            `expected to soft-delete exactly 1 row for ${loser.publicId}, matched ` +
              `${deleted.length} — rolled back, nothing written.`,
          );
        }
      }

      // The invariant 1d will enforce, asserted here while it can still be rolled back. This is the
      // only check that sees a FOURTH row logged after the read.
      const [{ live }] = await tx
        .select({ live: sql<number>`count(*)::int` })
        .from(schema.entries)
        .where(liveBodyweightOn(profile.id, DUP_DAY));

      if (live !== 1) {
        throw new Error(
          `${live} live bodyweight rows remain on ${DUP_DAY} after the deletes — expected exactly ` +
            `1. Another row was logged since the read. Rolled back; re-run the duplicate query.`,
        );
      }
    });

    return changes;
  },
};

/**
 * 2026-10-07 (ONB-0) — every live profile whose `routine_config` is **NULL** was riding the old
 * read-time default, which was the ENTIRE `ROUTINE_CATALOG`.
 *
 * ONB-0 narrowed that fallback to `['strength']`, so that a brand-new household stops inheriting this
 * household's ~17 controls (3 habits, 7 `brush_teeth` drill metrics, 4 calisthenics counters, 2 life
 * controls) as its first screen. For a NEW profile that is the fix. For a profile that already exists on
 * NULL it would be a silent regression: its Today would quietly lose the habits and every brush-teeth
 * control, with no data changed and nothing to point at. The app has no way to repair that — the routine
 * editor can re-author it, but nobody would know they had to.
 *
 * So this writes the pre-ONB-0 default EXPLICITLY onto those rows: same rendering as today, now stated in
 * the row instead of inherited from a default that is changing underneath it.
 *
 * **Run it BEFORE the deploy.** It writes the routine the current code already renders, so on today's
 * build it is a no-op from the household's point of view, and after the deploy nothing has moved. Run it
 * after and the household sees a narrowed Today in between.
 *
 * Idempotent by the guard rather than by a flag: `routine_config IS NULL` is the value being corrected
 * FROM (README rule 2), so a second run matches nothing and reports 0. `updated_at = now()` (rule 4),
 * `deleted_at IS NULL` (rule 5), one transaction (rule 7). Nothing it prints is privileged — a routine is
 * a list of activity keys, not a measurement (rule 8).
 *
 * ⚠️ **SCOPED TO THE SEEDED HOUSEHOLD, and that scope is the whole safety argument.** `IS NULL` alone is
 * idempotent per ROW but not per ERA. After ONB-0, leaving `routine_config` NULL is the *correct* thing
 * for a profile creator to do — it is how a profile asks for the neutral default. So once PROF-1 ships
 * athlete creation, an unscoped `IS NULL` would make any later `--apply` stamp this household's full
 * routine, `brush_teeth` and all, onto somebody else's brand-new athlete: a write with no delete action
 * and a URL-only editor behind it, i.e. exactly the unrecoverable class this system exists to repair
 * rather than cause. The household predicate makes the correction expire on its own.
 */
/** Exported for `verify.ts`, which runs this entry's dry run as its cross-household proof. */
export const NULL_ROUTINE_TO_FULL_NAME = 'null-routine-to-full-2026-10-07';

const nullRoutineToFull: Correction = {
  name: NULL_ROUTINE_TO_FULL_NAME,
  what: "the seeded household's NULL `routine_config` rode the whole-catalog default ONB-0 narrowed",
  issue: 'ONB-0 (which narrows what NULL MEANS; the NULL itself came from `seed.ts`)',
  async run(db, apply) {
    const changes: string[] = [];

    // The seeded household, resolved by its stable public_id — never an internal id (README rule 3).
    const scope = await liveHouseholdScope(db, SEED_HOUSEHOLD_PUBLIC_ID);

    if (scope === null) {
      return [note('the seeded household is not in this database — nothing to do')];
    }

    // `IS NULL` is the per-row guard (once corrected, a row stops matching); the household predicate is
    // the per-era guard (see the ⚠️ above — this must never reach a PROF-1-created athlete elsewhere).
    //
    // TEN-1 1d: this read has **no `public_id` half** — it is the one bulk shape in this file, a
    // whole household's profiles — so it takes `inHousehold(scope)` rather than `isLiveProfile`,
    // which is the same split `seed.ts`'s `seedProgram` made in 1c (`inArray` where `isLiveProfile`
    // has `eq`). Identical SQL to the hand-written conjunct it replaces; the difference is that the
    // household half now comes from the one function allowed to unwrap the scope.
    const targets = await db
      .select({ publicId: schema.profiles.publicId, name: schema.profiles.name })
      .from(schema.profiles)
      .where(
        and(
          inHousehold(scope),
          isNull(schema.profiles.routineConfig),
          isNull(schema.profiles.deletedAt),
        ),
      );

    if (targets.length === 0) {
      return [
        note('no live profile in the seeded household has routine_config = NULL — nothing to do'),
      ];
    }

    for (const t of targets) {
      // ⚠️ LOAD-BEARING: parsed by verify.ts — keep the `profile <uuid>` shape. Its cross-household
      // proof reads the public ids out of these dry-run lines with a regex.
      changes.push(
        `profile ${t.publicId} (${t.name}): routine_config NULL → the explicit pre-ONB-0 default ` +
          `(${SEED_FULL_ROUTINE.order.length} items)`,
      );
    }

    if (!apply) return changes;

    await db.transaction(async (tx) => {
      await setLocalTimeouts(tx, '30s');

      for (const t of targets) {
        const updated = await tx
          .update(schema.profiles)
          .set({ routineConfig: SEED_FULL_ROUTINE, updatedAt: sql`now()` }) // README rule 4
          .where(
            // The SAME guards the read used, now through the shared predicate (TEN-1 1d):
            // `isLiveProfile` IS `public_id ∧ deleted_at IS NULL ∧ household_id = scope`, so this
            // emits exactly the four conjuncts the hand-written version did.
            and(isLiveProfile(t.publicId, scope), isNull(schema.profiles.routineConfig)),
          )
          .returning({ publicId: schema.profiles.publicId });

        if (updated.length !== 1) {
          throw new Error(
            `expected to update exactly 1 row for ${t.publicId}, matched ${updated.length} — ` +
              `it was authored while this ran. Rolled back, nothing written; re-run the dry run.`,
          );
        }
      }
    });

    return changes;
  },
};

/**
 * CAT-3 R1 (plan D3, the spec's R4): the fresh start's four counts, each of which must read 0 after
 * step 7. Hidden rows included, counts only.
 *
 * 1. households and profiles whose `public_id` is in `SEED_PUBLIC_IDS`;
 * 2. movements whose `public_id` is in `MOVEMENT_SEED_PUBLIC_IDS`, every row, so an old row
 *    hand-`UPDATE`d to carry a `modality` still shows;
 * 3. global movements that are not catalog rows (`movementIsCatalog()` under a defensive `IS NOT TRUE`);
 * 4. `CATALOG_MOVEMENTS` slugs with no LIVE global catalog row, read from the TABLE: the seed's insert
 *    is `ON CONFLICT DO NOTHING`, which reports success while inserting nothing, so a seed log's skip
 *    count cannot see a missing row (`docs/lessons.md` → Database). ⚠️ A HIDDEN catalog row counts as
 *    missing: it holds the slug, so the seed skips it, while the app hides it, so nobody can pick it.
 *
 * Every count but (4) is non-zero before the fresh start; they read 0 only after step 7. So R4 prints
 * after the report's TEN-2c "EXPECTED" line, under its own expectation.
 *
 * Separate lines from A2-ii's (`#770`), which re-predicates the curated/legacy line above.
 */
async function freshStartCounts(db: Database) {
  const seedIds = [...SEED_PUBLIC_IDS];
  const [households] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.households)
    .where(inArray(schema.households.publicId, seedIds));
  const [profiles] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.profiles)
    .where(inArray(schema.profiles.publicId, seedIds));
  const [seedMovements] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.movements)
    .where(inArray(schema.movements.publicId, [...MOVEMENT_SEED_PUBLIC_IDS]));
  const [notCatalog] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.movements)
    .where(and(movementIsGlobal(), sql`(${movementIsCatalog()}) IS NOT TRUE`));
  const present = new Set(
    (
      await db
        .select({ slug: schema.movements.slug })
        .from(schema.movements)
        .where(and(movementIsCatalog(), isNull(schema.movements.deletedAt)))
    ).map((r) => r.slug),
  );
  return {
    households: households?.n ?? 0,
    profiles: profiles?.n ?? 0,
    seedMovements: seedMovements?.n ?? 0,
    notCatalog: notCatalog?.n ?? 0,
    missingCatalog: [...CATALOG_SLUGS].filter((slug) => !present.has(slug)).length,
  };
}

function freshStartLines(c: Awaited<ReturnType<typeof freshStartCounts>>): string[] {
  return [
    "R4, the fresh start's counts (CAT-3 R1): each reads 0 only after the fresh start's step 7; before it, they size steps 3 and 5.",
    `R4 (1) households and profiles with a SEED_PUBLIC_IDS public_id, hidden included: ${c.households} households, ${c.profiles} profiles`,
    `R4 (2) movements with a MOVEMENT_SEED_PUBLIC_IDS public_id, every row: ${c.seedMovements}`,
    `R4 (3) global movements that are not catalog rows (movementIsCatalog() IS NOT TRUE): ${c.notCatalog}`,
    `R4 (4) CATALOG_MOVEMENTS slugs with no live global catalog row (read from the table): ${c.missingCatalog}`,
  ];
}

/**
 * 2026-10-11 (TEN-2c) — **a REPORT, not a correction: it never writes, with or without `--apply`.**
 *
 * TEN-2c drops the non-partial `movements_slug_unique`, which closes the 2b→2c cross-household
 * **denial** primitive completely and closes **nothing** of the pre-existing **read** leak: a row
 * already sitting at `household_id IS NULL` that is not a curated catalog row is still resolved by
 * global-first for every household. `TEN-2c-1` (the split backfill) is what closes that, and
 * `TEN-2d` runs the `VALIDATE` on `movements_global_row_has_pattern`.
 *
 * ⚠️ **Why it ships in TEN-2c rather than in the PR that consumes it.** The whole isolation argument
 * rests on a **dated** zero — `ten-2a`'s plan measured zero app-authored `movements` rows in
 * production on 2026-10-09 and wrote the expiry itself: *"the count is re-measured immediately before
 * the invite, because 'zero' is a dated fact, not an invariant."* A measurement taken **after** the
 * verdict flips is not evidence for it. So this runs against production **before TEN-2c merges**, its
 * counts go in the PR body, and a non-zero count is a merge blocker on TEN-2c.
 *
 * ⚠️ **DELIBERATELY UNSCOPED, and stated so the next reader does not "fix" it.** Every other entry in
 * this file is household-scoped, and the scope is the safety argument. This one must not be: the
 * question is precisely *"does any row cross a household boundary, and is the global namespace
 * exactly the curated catalog"*, and a `HouseholdScope` can only ever answer it for one side.
 * Scoping this would not make it safer; it would **blind** it. Everything it reads comes from
 * `src/queries/movement-ownership.ts`, the one definition of *referenced* that `TEN-2b-2` and
 * `TEN-2c-1` must also use.
 *
 * 🔴 **AGGREGATE COUNTS ONLY — no `slug`, no `name`, no `public_id`.** `registry.ts`'s own
 * `nullRoutineToFull` prints `profile <uuid> (<name>)`, and that is the precedent **not** to follow
 * here: `movements.name` is the one free-text box the privacy notice warns people may put a person's
 * name into, a `slug` is derived from it character for character, and these counts are pasted into a
 * PR body on a **public** repo (README rule 9). A count is enough to decide whether TEN-2c-1 has work
 * to do; naming the rows is the operator's job, at the console, when it does.
 */
export const MOVEMENTS_OWNERSHIP_REPORT_NAME = 'movements-ownership-2026-10-11';

const movementsOwnershipReport: Correction = {
  name: MOVEMENTS_OWNERSHIP_REPORT_NAME,
  kind: 'report',
  what: 'census of the movements rows TEN-2c does NOT fix — aggregate counts only, never a name or slug',
  issue: 'TEN-2c-1 (the split backfill) · TEN-2b-2 (the orphan removal) · TEN-2d (the VALIDATE)',
  async run(db) {
    // (1) The namespaces, by exact set membership in the curated catalog — never a slug test and
    // never a `public_id` PREFIX test. Both were tried in this arc and both were wrong: the seed list
    // has grown three times, and `SEED_PUBLIC_ID_PREFIX` is the GLOBAL seed namespace shared by every
    // seeded table, so a `movements` row carrying the household's own seed id would pass it.
    const rows = await db
      .select({
        id: schema.movements.id,
        publicId: schema.movements.publicId,
        householdId: schema.movements.householdId,
        slug: schema.movements.slug,
        modality: schema.movements.modality,
        pattern: schema.movements.pattern,
      })
      .from(schema.movements);
    const global = rows.filter((r) => r.householdId === null);
    // CAT-3 A2-ii (plan D4): a library row is curated too, by an EXACT test as well: a modality AND a
    // slug of the approved library. `movementIsCatalog()` alone (a modality) would let any global row
    // with one leave the orphan input below, the census the next correction reads. Production's
    // library is `CATALOG_MOVEMENTS`; on a fixtures database the test library's own slugs are counted
    // in the line after next, so the report names the library it checked against.
    const legacy = global.filter((r) => MOVEMENT_SEED_PUBLIC_IDS.has(r.publicId));
    const library = global.filter(
      (r) =>
        !MOVEMENT_SEED_PUBLIC_IDS.has(r.publicId) &&
        r.modality !== null &&
        CATALOG_SLUGS.has(r.slug),
    );
    const isCurated = (r: (typeof global)[number]) =>
      MOVEMENT_SEED_PUBLIC_IDS.has(r.publicId) ||
      (r.modality !== null && CATALOG_SLUGS.has(r.slug));
    const curated = global.filter(isCurated);
    const residual = global.filter((r) => !isCurated(r));
    const modalityNotLibrary = residual.filter((r) => r.modality !== null);

    // (2) Who references the global rows — the shared definition, covering `entries` AND
    // `prescriptions`. `>= 1` household is TEN-2c-1's clone/split work; `0` is TEN-2b-2's orphan.
    const refsByMovementId = new Map(
      (await sharedMovementRows(db)).map((r) => [r.movementId, r.householdRefs]),
    );
    const residualShared = residual.filter((r) => (refsByMovementId.get(r.id) ?? 0) > 1);
    const residualSingle = residual.filter((r) => (refsByMovementId.get(r.id) ?? 0) === 1);
    const residualOrphan = residual.filter((r) => (refsByMovementId.get(r.id) ?? 0) === 0);

    // (3) `runbooks.md` pre-flight (d) — the count that must be zero before a household deletion.
    const crossRefs = await crossHouseholdMovementRefs(db);

    // (4) What `TEN-2d`'s `VALIDATE` will hit. `NOT VALID` scanned nothing, so TEN-2c cannot fail on
    // a pre-existing violation — it would wedge 2d with a `23514`, and `db:verify` cannot see it
    // because it never runs against production.
    // CAT-3 A2-i: counted by the CHECK's OWN predicate (the schema's exported fragment), not by
    // `pattern IS NULL`: since A1 a non-strength catalog row with no pattern is legal, and a copy of the
    // rule here had already drifted from the constraint once.
    const [blockers] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.movements)
      .where(
        and(
          isNull(schema.movements.householdId),
          sql`NOT (${schema.movementGlobalRowHasPattern(schema.movements)})`,
        ),
      );
    const checkViolations = blockers?.n ?? 0;

    const r4 = await freshStartCounts(db);

    return [
      `movements rows: ${rows.length} total — ${global.length} global (household_id IS NULL), ${rows.length - global.length} household-owned`,
      `global rows: ${curated.length} curated (${legacy.length} exact members of MOVEMENT_SEED_PUBLIC_IDS, ${library.length} library rows: a modality and a CATALOG_MOVEMENTS slug), ${residual.length} NOT curated`,
      `global rows with a modality but no CATALOG_MOVEMENTS slug (checked against CATALOG_MOVEMENTS): ${modalityNotLibrary.length}`,
      `TEN-2c-1 input (the read leak's residual): ${residual.length} — of which ${residualShared.length} referenced by MORE THAN ONE household (clone + split), ${residualSingle.length} by exactly one (repoint), ${residualOrphan.length} referenced by NO household`,
      `TEN-2b-2 input (global, non-curated, unreferenced): ${residualOrphan.length}`,
      `runbooks.md pre-flight (d) — references crossing a household boundary: ${crossRefs.total} (${crossRefs.entries} entries, ${crossRefs.prescriptions} prescriptions)`,
      `TEN-2d blocker — global rows movements_global_row_has_pattern rejects (no pattern, and not a non-strength catalog row): ${checkViolations}`,
      'EXPECTED, every line: zero in every residual/blocker count. A non-zero count blocks TEN-2c’s merge (ten-2a measured zero on 2026-10-09, and a dated zero is not an invariant).',
      ...freshStartLines(r4),
    ];
  },
};

/**
 * AUTH-1 1b — bind the maintainer's Clerk account to their household, so 1c's resolver has something
 * to resolve. **One of the two writers of `household_members`**; the other is `createHousehold`
 * below (`PRIV-3` RC), and both are operator-run corrections.
 *
 * ```
 * HOUSEHOLD_PUBLIC_ID=<uuid> CLERK_USER_ID=user_… \
 *   pnpm --filter @mat-plan/db db:correct household-claim-2026-10-25          # dry run
 * … --apply
 * ```
 *
 * **Both targets come from the ENVIRONMENT** — a committed REAL Clerk id would publish a named
 * adult's account id in a public repo (README rule 9), and rule 3 separately forbids targeting by an
 * internal id. ⚠️ **"not from a committed constant" was too broad and is false since `1c-4a`:** the
 * e2e and screenshot harnesses pass committed FIXTURE values (`embedded-pg.ts` →
 * `linkFixtureMember`), which the guard in `run()` is what makes safe. The rule is about REAL
 * values, not about literals.
 *
 * ⚠️ **Why env and not `--household` / `--user` flags** _(maintainer, 2026-10-25)_. README **rule 8**
 * already assigns the flag to `PRIV-3` — _"a runner change, with its own plan"_ — and this is a
 * MIGRATION PR: a reviewer checking `0019`'s DDL should not also be reviewing argv parsing. There is
 * a second reason that runs the other way from the obvious one: a process's **command line is broadly
 * visible via `ps`, while its environment is readable only by its owner**, and the value here is a
 * stable third-party account id for a named adult (`data-inventory.md` §1a). So env is the quieter
 * channel, not merely the cheaper one.
 * ✅ **Amended 2026-11-17 (`PRIV-3` RC):** this used to promise that `PRIV-3` would convert this entry
 * to flags. `PRIV-3` Q1 settled the environment as the channel for every operator-input correction
 * _(maintainer, 2026-11-17)_, so there is nothing to convert, and the repo keeps one channel.
 *
 * ⚠️ **A SEED household is refused outside a local or preview database** (`PRIV-3` RC, D6;
 * `seedHouseholdClaimIsAllowed`), so after the fresh start no account can be bound to a
 * seed-namespace household in production again.
 *
 * **The guard is a READ-THEN-BRANCH, not `INSERT … WHERE NOT EXISTS`.** The single statement cannot
 * tell the two cases apart: "already claimed by me" (the idempotent re-run rule 2 wants) and "already
 * claimed by SOMEONE ELSE" (an operator error) would both be a silent 0-row no-op. And the uniqueness
 * is on `clerk_user_id`, not `household_id`, so the realistic second-run typo — same Clerk id, a
 * different household `public_id` — would sail past a `household_id` guard and die on a bare `23505`
 * mid-transaction instead of refusing cleanly.
 */
const householdClaim: Correction = {
  name: 'household-claim-2026-10-25',
  what: "no Clerk account was bound to the household, so 1c's resolver had nothing to resolve",
  issue: 'AUTH-1 1b',
  async run(db, apply) {
    const householdPublicId = process.env.HOUSEHOLD_PUBLIC_ID;
    const clerkUserId = process.env.CLERK_USER_ID;

    if (!householdPublicId || !clerkUserId) {
      throw new Error(
        'set HOUSEHOLD_PUBLIC_ID and CLERK_USER_ID in the environment — both are targets, and a ' +
          'REAL Clerk id may never be committed to this repo, which is public (README rule 9). ' +
          'The e2e harness passes committed FIXTURE values and is guarded separately below.',
      );
    }
    // 🔴 **THE FIXTURE PRINCIPAL MAY ONLY EVER BE BOUND TO A LOCAL DATABASE (AUTH-1 1c-4a).**
    //
    // From 1c-4a the e2e and screenshot harnesses call this correction to give their bypass
    // principal a membership row, because the seed deliberately writes none and `db:verify` asserts
    // that it writes none — `migrate.yml` seeds PRODUCTION, and this is the one row that must never
    // exist there. The harnesses pass committed FIXTURE values, which is the narrow case this guard
    // covers; the maintainer's real claim passes a real id and is unaffected.
    //
    // ⚠️ It resolves the target through `correctionTargetUrl()` — the same expression the runner
    // connects with — because `DATABASE_URL=localhost` beside a production `DATABASE_URL_UNPOOLED`
    // is a real environment, not a hypothetical one: the runbook's own procedure creates it.
    // A guard reading the other variable would pass and then watch the write land on Neon.
    //
    // `accountIssue` (`accounts.ts`) is the shape check and this one, shared with `createHousehold`.
    // The fixture principal always fits the shape, so for it the fixture refusal is the one it gets.
    const issue = accountIssue(clerkUserId);
    if (issue === 'fixture-remote') {
      throw new Error(
        `refusing to bind the committed e2e fixture principal to a non-local database. ` +
          `CLERK_USER_ID is '${E2E_SESSION_BYPASS_USER}', which exists only to let a throwaway ` +
          `harness database resolve a scope. If you meant to claim a real household, use the Clerk ` +
          `id from the dashboard of the instance that will be live (runbooks.md -> AUTH-1).`,
      );
    }

    // ⚠️ Clerk instances are SEPARATE user pools: a development `user_…` is NOT the production id for
    // the same Google account. Claiming production with a dev id lands the maintainer in state C at
    // 1c — locked out of their own household by the chunk meant to bind them to it.
    // The value is NOT echoed (`PRIV-3` RC): a value that fails the shape is most likely a pasted
    // email address, and the runner prints this message.
    if (issue === 'shape') {
      throw new Error(
        "CLERK_USER_ID should look like 'user_' followed by 1 to 64 letters or digits. Read it " +
          'from the dashboard of the instance that will be LIVE when the resolver reads it.',
      );
    }

    // 🔴 **A SEED household only where the seed's fixtures may live (`PRIV-3` RC, D6).** Before the
    // household lookup and the membership read, beside the fixture check. The message names no id.
    if (!seedHouseholdClaimIsAllowed(householdPublicId)) {
      throw new Error(
        'refusing to bind an account to a household whose public_id is one the seed writes ' +
          '(SEED_PUBLIC_IDS) on a database that is neither local nor the preview. Production ' +
          'households are created by create-household-…, never claimed from the seed namespace.',
      );
    }

    const scope = await requireLiveHouseholdScope(db, householdPublicId);

    // ── the read, before any branch ──────────────────────────────────────────────────────────────
    const [existing] = await liveMembershipsOf(db, [clerkUserId]);

    if (existing) {
      // Already bound HERE → idempotent no-op (rule 2). Already bound ELSEWHERE → refuse; this is an
      // operator error and the two must not read alike.
      const sameHousehold = await db
        .select({ id: schema.households.id })
        .from(schema.households)
        .where(
          and(
            eq(schema.households.publicId, householdPublicId),
            eq(schema.households.id, existing.householdId),
          ),
        );

      if (sameHousehold.length > 0) {
        return [
          note(
            `already claimed by this Clerk account (membership ${existing.publicId}) — no change`,
          ),
        ];
      }
      throw new Error(
        `that Clerk account is already bound to a DIFFERENT household (membership ` +
          `${existing.publicId}). Refusing rather than moving it: see docs/runbooks.md → the AUTH-1 ` +
          'checklist. Soft-delete the existing membership first if the move is intended.',
      );
    }

    // The FULL id is printed: the dry run is the one gate a human reads before an irreversible
    // write, and a truncated id cannot be checked against the Clerk dashboard. ⚠️ **"and only
    // locally" was true until `1c-4a`** — CI's smoke step now runs this, so the line reaches a
    // PUBLIC Actions log. Harmless because the only non-local caller passes the committed fixture
    // id, and the guard above is what keeps that true. It must still NOT reach the Applied table
    // (rule 6 / rule 8's reasoning) — that is a public file a real id would persist in.
    const line = `claim household ${householdPublicId} for ${clerkUserId} as ${HOUSEHOLD_ROLE.owner}`;
    if (!apply) return [line];

    await insertHouseholdMember(
      db,
      scope,
      {
        publicId: newId(),
        clerkUserId,
        role: HOUSEHOLD_ROLE.owner,
      },
      { kind: 'byHand' },
    );
    return [line];
  },
};

/** The household-creating correction's selector (`PRIV-3` RC). `db:verify` finds it by this. */
export const CREATE_HOUSEHOLD_NAME = 'create-household-2026-11-17';

/**
 * `PRIV-3` RC — create ONE new household and bind one or more sign-in accounts to it, as `owner`, in
 * one run and one transaction. The fresh start's step 7: after the seeded household is erased, this
 * is how the household's adult accounts get a household to sign in to. The app cannot create one.
 *
 * ```
 * read -rs ids        (no comment on this line: paste EVERY id on ONE line, spaces between)
 * CREATE_HOUSEHOLD_CLERK_USER_IDS="$ids" pnpm --filter @mat-plan/db db:correct create-household-2026-11-17
 * CREATE_HOUSEHOLD_CLERK_USER_IDS="$ids" pnpm --filter @mat-plan/db db:correct create-household-2026-11-17 --apply
 * unset ids
 * ```
 *
 * ⚠️ **One line.** `read` takes a single line: ids pasted on separate lines leave all but the first
 * in the terminal's input, where the shell runs each as a command and saves it to its history. The
 * ids come from the PRODUCTION instance's Clerk dashboard (a development id is another user pool).
 *
 * 🔴 **Not in production before `OPS-2` PR 1 is deployed** (D10). Until then `seed.ts` throws
 * _"refusing to seed into a household this seed does not own"_ whenever a live household exists, so
 * after this runs every `migrate.yml` seed would fail before the movement catalog is written.
 *
 * - **Input: the environment only** (D1), from `CREATE_HOUSEHOLD_ACCOUNTS_ENV`, passed inline on the
 *   one command and never exported. ⚠️ Never `VAR=user_… cmd` with the value typed in: that lands in
 *   the shell's history. There is **no household input at all**, so it cannot be pointed at the wrong
 *   household: the household and every membership get freshly minted `public_id`s.
 * - **Refuses, writing nothing** (D4, D5): an empty list; a repeated account; a malformed account;
 *   the e2e fixture principal on a non-local target; the preview database as the target; and ANY
 *   account that already has a live membership. That last is also what makes a second run safe (README
 *   rule 2): there is nothing this corrects FROM, so the accounts are the guard, and a finished run
 *   looks exactly like that refusal.
 * - **Output: counts and positions only, on every path** (D2, D3). The whole body sits in one `try`
 *   whose `catch` is `redactedFailure`, so a database error reaches the runner as a SQLSTATE and a
 *   constraint name, never with its parameters, `detail` or `cause`.
 * - **One transaction** (README rule 7, D3): the membership read, the household insert and every
 *   member insert. Two overlapping runs on one account both pass the read; the second then fails on
 *   `uq_household_members_clerk_user` and rolls back whole, household row included.
 *
 * ⚠️ `synthetic` is NOT named: the column defaults to `false`, and
 * `apps/web/lib/household-synthetic-is-dark.test.ts` fails any script that names it.
 */
const createHousehold: Correction = {
  name: CREATE_HOUSEHOLD_NAME,
  what: 'the fresh start erases the seeded household, and the app cannot create one for the household’s accounts',
  issue: 'PRIV-3',
  async run(db, apply) {
    try {
      if (correctionTargetIsPreview()) {
        throw new CorrectionRefusal(
          'the target is the preview database, which is seed-only and must never hold a production ' +
            'account; nothing written',
        );
      }
      // A URL with no database name connects wherever `$PGDATABASE` points, which may BE the preview:
      // the refusal above cannot see it, so this one refuses it (CAT-3 R0, D1).
      if (correctionTargetDatabaseIsUnnamed()) {
        throw new CorrectionRefusal(
          'the target URL names no database, so which one would be written is unknown; nothing written',
        );
      }
      const ids = parseAccountList(
        process.env[CREATE_HOUSEHOLD_ACCOUNTS_ENV],
        CREATE_HOUSEHOLD_ACCOUNTS_ENV,
      );
      const n = ids.length;
      ids.forEach((id, i) => {
        const issue = accountIssue(id);
        if (issue === 'shape') {
          throw new CorrectionRefusal(
            `account ${i + 1} of ${n} is not shaped like a Clerk user id ('user_' followed by 1 to ` +
              '64 letters or digits); nothing written',
          );
        }
        if (issue === 'fixture-remote') {
          throw new CorrectionRefusal(
            `account ${i + 1} of ${n} is the committed e2e fixture principal, which may only be ` +
              'bound on a local database; nothing written',
          );
        }
      });

      return await db.transaction(async (tx) => {
        const live = await liveMembershipsOf(tx, ids);
        const bound = new Set(live.map((m) => m.clerkUserId));
        if (bound.size > 0) {
          // "This step is done" only when it plausibly IS: every account bound, all in ONE household.
          // A partial overlap, or accounts spread over households, is an operator error, and the
          // hint would tell them to stop when they should look.
          const households = new Set(live.map((m) => m.householdId)).size;
          throw new CorrectionRefusal(
            bound.size === n && households === 1
              ? `${n} of ${n} accounts already have a live membership; nothing written. If an ` +
                  'earlier --apply of this correction succeeded, this step is done.'
              : `${bound.size} of ${n} accounts already have a live membership (in ${households} ` +
                  'household(s)); nothing written',
          );
        }
        const line = (verb: string) =>
          `${verb} 1 household with ${n} account(s), each as ${HOUSEHOLD_ROLE.owner}`;
        if (!apply) return [line('would create')];

        const [household] = await tx
          .insert(schema.households)
          .values({ publicId: newId(), name: HOUSEHOLD_DEFAULT_NAME })
          .returning({ id: schema.households.id });
        const scope = householdScopeForScript(household!.id);
        for (const clerkUserId of ids) {
          await insertHouseholdMember(
            tx,
            scope,
            {
              publicId: newId(),
              clerkUserId,
              role: HOUSEHOLD_ROLE.owner,
            },
            { kind: 'byHand' },
          );
        }
        return [line('created')];
      });
    } catch (err) {
      throw redactedFailure(CREATE_HOUSEHOLD_NAME, err);
    }
  },
};

/**
 * A household's scope by `public_id`, **live or hidden**: the one-shot erasure erases a soft-deleted
 * household too (CAT-3 R0, D1). PRIV-3 2b reuses it. It returns the scope, never the id (TEN-1 1d).
 */
async function householdScopeByPublicId(
  db: Database,
  publicId: string,
): Promise<HouseholdScope | null> {
  const [row] = await db
    .select({ id: schema.households.id })
    .from(schema.households)
    .where(eq(schema.households.publicId, publicId))
    .limit(1);
  return row ? householdScopeForScript(row.id) : null;
}

/** Households whose `public_id` is not a seed constant, live and hidden: counts, never ids. */
async function otherHouseholds(db: Database): Promise<{ live: number; hidden: number }> {
  const rows = await db
    .select({ deletedAt: schema.households.deletedAt })
    .from(schema.households)
    .where(notInArray(schema.households.publicId, [...SEED_PUBLIC_IDS]));
  const live = rows.filter((r) => r.deletedAt === null).length;
  return { live, hidden: rows.length - live };
}

/** `otherHouseholds` as the note the erasures and the re-check print (R0; R2b-6 compares it). */
function otherHouseholdsNote({ live, hidden }: { live: number; hidden: number }): CorrectionLine {
  return note(`households not in SEED_PUBLIC_IDS: live ${live}, hidden ${hidden}`);
}

function asOwnerScope(scope: HouseholdScope): OwnerScope {
  const owner = ownerScope(scope);
  if (!owner) throw new CorrectionRefusal('the script scope is not an owner scope; nothing erased');
  return owner;
}

/**
 * The seeded household's memberships, live and hidden: counts only. A hidden membership is the only
 * database record of an account that was removed from the household; the erasure deletes it, and
 * step 7 binds only the accounts it is given, so the operator must see that such an account exists
 * (privacy lens, #708).
 */
async function seedMembersNote(db: Database, scope: HouseholdScope): Promise<CorrectionLine> {
  const rows = await db
    .select({ deletedAt: schema.householdMembers.deletedAt })
    .from(schema.householdMembers)
    .where(householdMemberInHousehold(scope));
  const live = rows.filter((r) => r.deletedAt === null).length;
  return note(`household_members: live ${live}, hidden ${rows.length - live}`);
}

/** The one-shot erasure's selector (CAT-3 R0). `db:verify` finds it by this. */
export const ERASE_SEEDED_HOUSEHOLD_NAME = 'erase-seeded-household-2026-11-19';

/**
 * CAT-3 R0 — the fresh start's step 3: erase the SEEDED household, and everything in it, once
 * (spec K7; plan `docs/plans/priv-3-fresh-start-prep.md`, D1).
 *
 * ```
 * DATABASE_URL_UNPOOLED=… pnpm --filter @mat-plan/db db:correct erase-seeded-household-2026-11-19
 * EXPECT_ERASED_ROWS=NNN DATABASE_URL_UNPOOLED=… … --apply   (NNN: the dry run's total)
 * ```
 *
 * - **No target input.** It resolves `SEED_HOUSEHOLD_PUBLIC_ID` itself, live or hidden, and erases
 *   through 2a's core (`src/erasure/erase.ts`): the same pre-flights (a)–(h) and (j), locks and order as every
 *   household deletion. Not a second walk.
 * - **Production by elimination** (`erasure-gates.ts`): refused when the direct string is unset, local,
 *   the preview's, names no database or carries a host override; then, on the connection that writes,
 *   unless `current_database()` is the database the URL names and not the preview.
 * - **`--apply` restates the dry run's total:** it needs `EXPECT_ERASED_ROWS`, the current total. The
 *   core runs inside this entry's transaction (a savepoint), and a different total throws, which rolls
 *   back everything. A stale number that still equals the count passes: it is a confirmation of the
 *   size, not a binding to one dry run.
 * - **Once the target is gone:** a dry run notes it and exits 0; `--apply` refuses.
 * - **Counts only:** no Clerk id and no `public_id` in any line, though the core's report carries
 *   Clerk ids (for 2b). The core's typed errors become refusals from their fixed fields; anything else
 *   goes through `redactedFailure`.
 * - **Accounts are kept (K15):** the core deletes the `household_members` rows and never calls Clerk;
 *   step 7 (`create-household-…`) binds the same accounts to the new household.
 * - It does NOT call `erase-household`'s seed-id refusal (2b's, unchanged) and adds no `kind`.
 */
const eraseSeededHousehold: Correction = {
  name: ERASE_SEEDED_HOUSEHOLD_NAME,
  what: 'the fresh start deletes the seeded household and everything in it (K7), which the app cannot',
  issue: 'PRIV-3 · CAT-3 R0',
  run: (db, apply) =>
    runHouseholdErasure(db, apply, {
      name: ERASE_SEEDED_HOUSEHOLD_NAME,
      subject: 'the seeded household',
      productionOnly: true,
      grain: HOUSEHOLD_GRAIN,
      resolve: async (txDb) =>
        householdTarget(await householdScopeByPublicId(txDb, SEED_HOUSEHOLD_PUBLIC_ID)),
      notFound: { household: 'the seeded household is not here; nothing to erase' },
      accounts: async (txDb, scope, _report, { apply: applying }) =>
        applying ? [] : [await seedMembersNote(txDb, scope)],
      appliedNote: note(
        'erased. Do NOT delete the Clerk users step 7 binds: those accounts are kept (K15). An ' +
          'account whose only membership was hidden is decided at the go and recorded in the ledger.',
      ),
    }),
};

/** The standing household erasure's selector (`PRIV-3` 2b). `db:verify` finds it by this. */
export const ERASE_HOUSEHOLD_NAME = 'erase-household';

/**
 * `PRIV-3` 2b-i — erase one household and everyone in it, on request (`docs/runbooks.md` → "Delete a
 * household and everyone in it"; plan `docs/plans/priv-3-guarded-deletion.md` → "Refresh · PR 2b").
 *
 * ```
 * read -rs ERASE_HOUSEHOLD_PUBLIC_ID; read -rs DB
 * ERASE_HOUSEHOLD_PUBLIC_ID="$ERASE_HOUSEHOLD_PUBLIC_ID" DATABASE_URL_UNPOOLED="$DB" \
 *   pnpm --filter @mat-plan/db db:correct erase-household
 * EXPECT_ERASED_ROWS=NNN ERASE_HOUSEHOLD_PUBLIC_ID=… DATABASE_URL_UNPOOLED=… … --apply
 * ```
 *
 * - **The target comes from the environment** (D1), read by a hidden prompt and passed inline, never a
 *   flag: a command line is visible to `ps`. `ERASE_ATHLETE_PUBLIC_ID` set beside it refuses (R2b-4).
 * - **The gate** is R0's (`erasureTargetIssue`), with one difference: the DRY RUN may read the
 *   preview, and prints its accounts as counts there; `--apply` refuses it (R2b-1).
 * - **The shared skeleton** (`runHouseholdErasure`): a read-only dry run in one snapshot, the migration
 *   check, the global catalog compared around the core, the type-back total and the restore point
 *   (R2b-2). Every refusal rolls everything back.
 * - **A seed household, or one holding a LIVE seed profile, refuses** (precondition 2, R2b-4), read
 *   from the stored ids.
 * - **Accounts** print once, under the `PERSONAL` heading, with `here: live | hidden` and
 *   `elsewhere: yes | no` (R2b-5). No other line prints an id; failures go through `erasureRefusal`.
 *   ⚠️ The marks are as of the transaction: 2b-ii's re-check runs before any Clerk deletion.
 * - **Not found:** a dry run notes it and exits 0; `--apply` refuses. Standing: never dated in the
 *   Applied table, and the table never names a household (README rules 6 and 8).
 */
const eraseHouseholdEntry: Correction = {
  name: ERASE_HOUSEHOLD_NAME,
  what: 'a household asked to be deleted, with everyone in it, and the app cannot delete one',
  issue: 'PRIV-3 (standing)',
  async run(db, apply) {
    const target = erasureTargetOf(process.env);
    return runHouseholdErasure(db, apply, {
      name: ERASE_HOUSEHOLD_NAME,
      subject: 'the household',
      productionOnly: false,
      grain: HOUSEHOLD_GRAIN,
      // A refusal here goes through the skeleton's catch, after the target gate.
      targetIssue: target.ok ? null : target.refusal,
      resolve: async (txDb) =>
        householdTarget(target.ok ? await householdScopeByPublicId(txDb, target.publicId) : null),
      refusal: async (txDb, scope) => seedTargetIssue(await storedIdsOf(txDb, scope)),
      notFound: { household: NOT_FOUND.household },
      accounts: async (_txDb, _scope, report, { url }) =>
        personalLines(report.members, { countsOnly: !idsPrintable(url) }),
      pointer: { dry: note(HOUSEHOLD_RUNBOOK_BEFORE), apply: note(HOUSEHOLD_RUNBOOK_AFTER) },
    });
  },
};

/** The household's stored `public_id` and its LIVE profiles' (R2b-4's seed refusal reads these). */
async function storedIdsOf(db: Database, scope: HouseholdScope): Promise<string[]> {
  const [household] = await db
    .select({ publicId: schema.households.publicId })
    .from(schema.households)
    .where(householdRowIs(scope));
  const profiles = await db
    .select({ publicId: schema.profiles.publicId })
    .from(schema.profiles)
    .where(and(inHousehold(scope), isNull(schema.profiles.deletedAt)));
  return [household?.publicId ?? '', ...profiles.map((p) => p.publicId)];
}

/** The standing athlete erasure's selector (`PRIV-3` 3-ii). `db:verify` finds it by this. */
export const ERASE_ATHLETE_NAME = 'erase-athlete';

/**
 * `PRIV-3` 3-ii — erase one athlete of a household, on request (`docs/runbooks.md` → "Erase one
 * athlete"; plan `docs/plans/priv-3-guarded-deletion.md` → "Refresh · PR 3", R3-3 to R3-7).
 *
 * ```
 * read -rs ERASE_HOUSEHOLD_PUBLIC_ID; read -rs ERASE_ATHLETE_PUBLIC_ID; read -rs DB
 * ERASE_HOUSEHOLD_PUBLIC_ID="$ERASE_HOUSEHOLD_PUBLIC_ID" ERASE_ATHLETE_PUBLIC_ID="$ERASE_ATHLETE_PUBLIC_ID" \
 *   ERASE_REQUESTER=owner DATABASE_URL_UNPOOLED="$DB" pnpm --filter @mat-plan/db db:correct erase-athlete
 * … EXPECT_ERASED_ROWS=NNN EXPECT_ATHLETE_ID_TAIL=… EXPECT_ATHLETE_BLOCKS=… … --apply
 * ```
 *
 * - **Two ids from the environment** (R3-4): the requesting household's, from the verified request,
 *   and the athlete's. The household resolves live or hidden; the athlete by `athleteInHousehold`,
 *   live or hidden (CX7), never another household's: that is NOT FOUND, never erased elsewhere.
 * - **The requester** (R3-5): `ERASE_REQUESTER` is `owner` or `adult`; under `adult` the profile's
 *   stored `kind` must be adult, read in this entry's transaction, in both modes.
 * - **The seed gate over the target profile's id only** (R3-6): a hidden seed profile refuses here.
 * - **The shared skeleton** at athlete grain, with the household entry's gate (the dry run may read
 *   the preview, `--apply` needs production's pin), migration check, catalog compare and total.
 * - **`--apply` restates the id tail and the programs digest** (CX1, CX3): both must be given before
 *   it connects; the tail is compared before the core runs, the digest against the report before the
 *   commit.
 * - **Output:** the kind and the requester, in both modes; on a dry run whose target passes
 *   production's pin (never the preview, never a copy), the name and id tail under `COMPARE_HEADING`
 *   (recorded nowhere) and the programs' `public_id`s under `BLOCKS_HEADING`. An athlete NOT FOUND is
 *   followed by `elsewhere: yes|no`. No account block: the athlete grain reads and deletes no
 *   membership. Standing: never dated.
 */
const eraseAthleteEntry: Correction = {
  name: ERASE_ATHLETE_NAME,
  what: 'one athlete asked to be erased (or their household asked for them), and the app cannot erase one',
  issue: 'PRIV-3 (standing)',
  async run(db, apply) {
    const target = erasureAthleteTargetOf(process.env);
    const requester = process.env[ERASE_REQUESTER_ENV];
    // Set by `resolve`, inside the entry's transaction; read only after it returned a scope.
    let athlete: ResolvedAthlete | null = null;
    const resolved = (): ResolvedAthlete => {
      if (!athlete) throw new Error('PRIV-3: erase-athlete read its athlete before resolving it');
      return athlete;
    };
    return runHouseholdErasure(db, apply, {
      name: ERASE_ATHLETE_NAME,
      subject: 'the athlete',
      productionOnly: false,
      // A failed parse refuses as `targetIssue`, before the grain is read.
      grain: { kind: 'athlete', profilePublicId: target.ok ? target.athletePublicId : '' },
      // Before connecting: the requester's value, and under --apply the two restatements' presence.
      targetIssue: target.ok
        ? (requesterIssue(requester) ?? (apply ? missingRestatementIssue(process.env) : null))
        : target.refusal,
      async resolve(txDb) {
        if (!target.ok) return { ok: false, missing: 'household' };
        const scope = await householdScopeByPublicId(txDb, target.householdPublicId);
        if (!scope) return { ok: false, missing: 'household' };
        const [row] = await txDb
          .select({
            publicId: schema.profiles.publicId,
            name: schema.profiles.name,
            kind: schema.profiles.kind,
          })
          .from(schema.profiles)
          .where(athleteInHousehold(target.athletePublicId, scope))
          .limit(1);
        if (!row) {
          // Codex 3: whether the id is in ANY household, so a dry run after an apply can tell an
          // erasure that committed from an athlete that moved. Yes or no; the household is not read.
          const [anywhere] = await txDb
            .select({ id: schema.profiles.id })
            .from(schema.profiles)
            .where(eq(schema.profiles.publicId, target.athletePublicId))
            .limit(1);
          return { ok: false, missing: 'athlete', elsewhere: anywhere !== undefined };
        }
        athlete = row;
        return { ok: true, scope };
      },
      async refusal(_txDb, _scope, { apply: applying }) {
        const a = resolved();
        return (
          requesterIssue(requester, a.kind) ??
          seedTargetIssue([a.publicId]) ??
          (applying ? athleteTailIssue(process.env[EXPECT_ATHLETE_ID_TAIL], a.publicId) : null)
        );
      },
      reportIssue: (report, { apply: applying }) =>
        applying && report.grain === 'athlete'
          ? athleteBlocksIssue(process.env[EXPECT_ATHLETE_BLOCKS], report.blocks)
          : null,
      notFound: NOT_FOUND,
      accounts: async (_txDb, _scope, report, at) =>
        athleteLines(resolved(), report.grain === 'athlete' ? report.blocks : [], {
          apply: at.apply,
          // R3-3, Codex 1: the name, tail and programs print only where the pin passes.
          countsOnly: !idsPrintable(at.url),
          requester: requester ?? '',
          removable: report.grain === 'athlete' ? report.removable : null,
        }),
      applyHint: (report, at) =>
        athleteApplyHint(report.total, report.grain === 'athlete' ? report.blocks : [], {
          printIds: idsPrintable(at.url),
        }),
      pointer: { dry: note(ATHLETE_RUNBOOK_BEFORE), apply: note(ATHLETE_RUNBOOK_AFTER) },
    });
  },
};

/** The standing program removal's selector (`PRIV-3` 3b-ii). `db:verify` finds it by this. */
export const REMOVE_PROGRAMS_NAME = 'remove-programs';

/**
 * `PRIV-3` 3b-ii — remove a list of a household's programs that no one's data refers to, on request
 * (`docs/runbooks.md` → "Erase one athlete", step 5a; plan `docs/plans/priv-3-guarded-deletion.md` →
 * "Refresh · PR 3b", R3b-5).
 *
 * ```
 * read -rs ERASE_HOUSEHOLD_PUBLIC_ID; read -rs ERASE_REMOVE_PROGRAMS; read -rs DB
 * ERASE_HOUSEHOLD_PUBLIC_ID="$…" ERASE_REMOVE_PROGRAMS="$…" DATABASE_URL_UNPOOLED="$DB" \
 *   pnpm --filter @mat-plan/db db:correct remove-programs
 * … EXPECT_ERASED_ROWS=NNN EXPECT_REMOVE_PROGRAMS=<digest> … --apply
 * ```
 *
 * - **Two variables** (R3b-5): the requesting household's id and the "remove" answers, program
 *   `public_id`s on one line (`erasureProgramsTargetOf`, parsed before connecting). The core resolves
 *   every id inside the household, `kind = template`, live or hidden, or refuses: a dry run prints
 *   NOT FOUND with the positions that missed, never an id.
 * - **One target per sitting:** another erasure or removal entry's variable beside the list refuses,
 *   and every other erasure and removal entry refuses while the list is set (`ERASURE_TARGET_ENV`).
 * - **No requester and no seed gate** (R3b-5): a program is the household's, and the `template`
 *   resolve keeps the seed's `legacy` block out.
 * - **The shared skeleton** at program grain: the dry run may read the preview, `--apply` needs
 *   production's pin; the migration check, the catalog compare and the total.
 * - **`--apply` restates the dry run's digest** over the programs and the copies the removal keeps
 *   (`removalDigest`), required before connecting and compared with what the core read under its
 *   lock, before the commit: a copy made since the dry run refuses.
 * - **Output:** counts in both modes; the ids, under `REMOVAL_HEADING`, and the digest only on a
 *   dry run `idsPrintable` passes (round 1: a run that prints no id gives nothing `--apply` can
 *   restate), and the digest under `--apply`. Standing: never dated.
 */
const removeProgramsEntry: Correction = {
  name: REMOVE_PROGRAMS_NAME,
  what: "a household asked for programs no one's data refers to to be removed, and the app cannot remove a program",
  issue: 'PRIV-3 (standing)',
  async run(db, apply) {
    const target = erasureProgramsTargetOf(process.env);
    const programs = target.ok ? target.programPublicIds : [];
    const copiesOf = (report: ErasureReport) =>
      report.grain === 'programs' ? report.copiesKept : [];
    return runHouseholdErasure(db, apply, {
      name: REMOVE_PROGRAMS_NAME,
      subject: 'the program list',
      productionOnly: false,
      grain: { kind: 'programs', blockPublicIds: programs },
      targetIssue: target.ok
        ? apply
          ? missingRemovalDigestIssue(process.env)
          : null
        : target.refusal,
      resolve: async (txDb) =>
        householdTarget(
          target.ok ? await householdScopeByPublicId(txDb, target.householdPublicId) : null,
        ),
      reportIssue: (report, { apply: applying }) =>
        !applying
          ? null
          : report.grain !== 'programs'
            ? `aborted: the removal reported ${report.grain} grain; rolled back, nothing erased`
            : removalDigestIssue(process.env[EXPECT_REMOVE_PROGRAMS], programs, report.copiesKept),
      notFound: { household: NOT_FOUND.household },
      accounts: async (_txDb, _scope, report, at) =>
        removalLines(programs, copiesOf(report), {
          apply: at.apply,
          printIds: idsPrintable(at.url),
        }),
      applyHint: (report, at) =>
        removalApplyHint(report.total, programs, copiesOf(report), {
          printIds: idsPrintable(at.url),
        }),
      pointer: { dry: note(REMOVAL_RUNBOOK_BEFORE), apply: note(REMOVAL_RUNBOOK_AFTER) },
    });
  },
};

/** The standing workout removal's selector (`PRIV-3` 3c-ii). `db:verify` finds it by this. */
export const REMOVE_WORKOUT_NAME = 'remove-workout';

/** The standing typed-item removal's selector (`PRIV-3` 3c-ii). `db:verify` finds it by this. */
export const REMOVE_ITEM_NAME = 'remove-item';

/**
 * `PRIV-3` 3c-ii — remove ONE workout of a household's programs, or ONE of its own typed items, that
 * no one's data refers to, on request (`docs/runbooks.md` → "Remove one program, workout or typed
 * item on request"; plan `docs/plans/priv-3-guarded-deletion.md` → "Refresh · PR 3c", R3c-3).
 *
 * ```
 * read -rs ERASE_HOUSEHOLD_PUBLIC_ID; read -rs ERASE_REMOVE_WORKOUT; read -rs DB
 * ERASE_HOUSEHOLD_PUBLIC_ID="$…" ERASE_REMOVE_WORKOUT="$…" DATABASE_URL_UNPOOLED="$DB" \
 *   pnpm --filter @mat-plan/db db:correct remove-workout
 * … EXPECT_ERASED_ROWS=NNN EXPECT_REMOVE_WORKOUT=<digest> … --apply
 * ```
 *
 * `remove-item` is the same with `ERASE_REMOVE_ITEM` and `EXPECT_REMOVE_ITEM`.
 *
 * - **Two variables:** the requesting household's id and ONE target id (`erasureOneTargetOf`, parsed
 *   before connecting; a list refuses: one removal, one ledger entry). The core resolves the workout
 *   in the household's template programs, or the item among its own (never a shared-catalog row),
 *   live or hidden; anything else is NOT FOUND, with no id.
 * - **One target per sitting:** any other target variable beside them refuses, and every other entry
 *   refuses while either is set (`otherTargetIssue`, derived from `ERASURE_TARGET_ENV`).
 * - **No requester and no seed gate**, as `remove-programs` (R3b-5's reasons hold).
 * - **The shared skeleton** at the workout or item grain: the dry run may read the preview, `--apply`
 *   needs production's pin; the migration check, the catalog compare and the total.
 * - **`--apply` restates the dry run's digest** (`workoutRemovalDigest`, `itemRemovalDigest`): over
 *   the household, the target and, for a workout, the copies it keeps and the open assignments to its
 *   program, for an item the hidden workout items naming it; required before connecting, compared
 *   with what the core read under its lock before the commit. An athlete put on the program since
 *   the dry run refuses.
 * - **A check non-zero, either half,** refuses `--apply` as the core's typed refusal, naming the check
 *   and its half (R3c-0: a foreign row is held for the maintainer). Its dry run prints the halves and
 *   no digest and no apply values; so does a dry run that prints no id.
 * - **Output:** the counts, each check's halves, the kept copies and the athletes on the program as
 *   counts, in both modes; the id, under its heading, and the digest only on a production dry run
 *   whose checks all read 0; the digest under `--apply`. Never a name. Standing: never dated.
 */
function removeOne(grain: 'workout' | 'item'): Correction {
  const name = grain === 'workout' ? REMOVE_WORKOUT_NAME : REMOVE_ITEM_NAME;
  const variable = grain === 'workout' ? EXPECT_REMOVE_WORKOUT : EXPECT_REMOVE_ITEM;
  return {
    name,
    what:
      grain === 'workout'
        ? "a household asked for one workout no one's data refers to to be removed, and the app cannot remove a workout"
        : "a household asked for one of its typed items no one's data refers to to be removed, and the app cannot remove an item",
    issue: 'PRIV-3 (standing)',
    async run(db, apply) {
      const target = erasureOneTargetOf(process.env, grain);
      const household = target.ok ? target.householdPublicId : '';
      const id = target.ok ? target.targetPublicId : '';
      /** The digest of this report, or `null` for a report of another grain. */
      const digestOf = (report: ErasureReport): string | null =>
        report.grain === 'workout' && grain === 'workout'
          ? workoutRemovalDigest(household, id, report)
          : report.grain === 'item' && grain === 'item'
            ? itemRemovalDigest(household, id, report)
            : null;
      return runHouseholdErasure(db, apply, {
        name,
        subject: grain === 'workout' ? 'the workout' : 'the item',
        productionOnly: false,
        grain:
          grain === 'workout'
            ? { kind: 'workout', workoutPublicId: id }
            : { kind: 'item', movementPublicId: id },
        targetIssue: target.ok
          ? apply
            ? missingRemovalDigestIssue(process.env, variable)
            : null
          : target.refusal,
        resolve: async (txDb) =>
          householdTarget(target.ok ? await householdScopeByPublicId(txDb, household) : null),
        reportIssue: (report, { apply: applying }) => {
          if (!applying) return null;
          const digest = digestOf(report);
          return digest === null
            ? `aborted: the removal reported ${report.grain} grain; rolled back, nothing erased`
            : oneRemovalDigestIssue(variable, process.env[variable], digest);
        },
        notFound: { household: NOT_FOUND.household },
        accounts: async (_txDb, _scope, report, at) => {
          const print = {
            apply: at.apply,
            printIds: idsPrintable(at.url),
            blocked: anyCheckRefuses(report),
          };
          if (report.grain === 'workout') return workoutRemovalLines(household, id, report, print);
          if (report.grain === 'item') return itemRemovalLines(household, id, report, print);
          return [];
        },
        applyHint: (report, at) =>
          oneRemovalApplyHint(variable, report.total, digestOf(report) ?? '', {
            printIds: idsPrintable(at.url),
          }),
        applyBlocked: (report) => (anyCheckRefuses(report) ? BLOCKED_SUMMARY : null),
        pointer: {
          dry: note(ONE_REMOVAL_RUNBOOK[grain].before),
          apply: note(ONE_REMOVAL_RUNBOOK[grain].apply),
        },
      });
    },
  };
}

const removeWorkoutEntry = removeOne('workout');
const removeItemEntry = removeOne('item');

/** The account re-check's selector (`PRIV-3` 2b-ii, R2b-6). `db:verify` finds it by this. */
export const ERASURE_ACCOUNT_RECHECK_NAME = 'erasure-account-recheck';

/**
 * `PRIV-3` 2b-ii, R2b-6 — before a household erasure deletes any sign-in account: does each account
 * still have a live membership anywhere? Run twice, at step 5b and again immediately before the
 * Clerk dashboard (`docs/runbooks.md` → "Delete a household and everyone in it", step 6).
 *
 * ```
 * read -rs ERASE_RECHECK_CLERK_USER_IDS   (no comment on this line: the ids, from the ledger)
 * ERASE_RECHECK_CLERK_USER_IDS="$…" DATABASE_URL_UNPOOLED="$…" pnpm --filter @mat-plan/db db:correct erasure-account-recheck
 * ```
 *
 * A `no` permits a deletion outside the database, and an empty database answers `no` for every
 * account. So it **fails closed**: it refuses what it can recognise as not production, and an empty
 * or seed-only database. The positive evidence is the operator's: the runbook compares its `target:`
 * host and households note with the erasure's. In one
 * `REPEATABLE READ READ ONLY` transaction:
 * 1. the erasure gate, production only, on the URL and then on the `current_database()` this
 *    connection reads (`observed`): a local, preview or unnamed target, or a connection to another
 *    database, refuses;
 * 2. the migration check (R2b-2): an unmigrated or empty database refuses;
 * 3. each id's shape (before any read), then the memberships, on that same connection;
 * 4. no live household outside `SEED_PUBLIC_IDS` refuses: in the ordinary words when any listed
 *    account still has a live membership row (in a seed or hidden household), and otherwise in
 *    `recheckLastHousehold`'s, which the runbook's last-household rule acts on; with a live
 *    household, the households note prints, which the runbook compares with the erasure's own.
 *
 * It prints positions only (`recheckLines`), and its failures go through `redactedFailure`: the
 * membership read binds the Clerk ids, and the runner prints a thrown error's message, cause and
 * stack. A refusal says it gave no answer (`recheckRefusal`). The residual is R2b-1's: a Neon branch
 * of production passes every check, and the procedure cuts none with compute.
 */
const erasureAccountRecheck: Correction = {
  name: ERASURE_ACCOUNT_RECHECK_NAME,
  what: "a household erasure's account deletions wait on whether each account still has a live membership",
  issue: 'PRIV-3 (standing)',
  kind: 'report',
  async run(db) {
    try {
      const url = correctionTargetUrl({ kind: 'erasure' });
      const gate = { apply: false, productionOnly: true };
      const before = erasureTargetIssue(url, null, gate);
      if (before || url === undefined) throw recheckRefusal(before ?? 'no target');
      // The list's own refusals end "nothing written"; here, as every re-check refusal, no answer.
      const ids = (() => {
        try {
          return parseAccountList(
            process.env[ERASE_RECHECK_ACCOUNTS_ENV],
            ERASE_RECHECK_ACCOUNTS_ENV,
          );
        } catch (err) {
          if (!(err instanceof CorrectionRefusal)) throw err;
          throw recheckRefusal(err.message.replace(/[;.] [Nn]othing written\.?$/, ''));
        }
      })();
      ids.forEach((id, i) => {
        if (accountIssue(id) === 'shape') {
          throw recheckRefusal(`account ${i + 1} of ${ids.length} is not a Clerk user id`);
        }
      });
      return await db.transaction(async (tx) => {
        await setLocalTimeouts(tx, '60s');
        const txDb = tx as unknown as Database;
        const [{ name } = { name: '' }] = rowsOf<{ name: string }>(
          await tx.execute(sql`SELECT current_database() AS name`),
        );
        const during = erasureTargetIssue(url, name, gate);
        if (during) throw recheckRefusal(during);
        const migration = migrationIssue(await appliedMigrations(tx), checkoutMigrations());
        if (migration) throw recheckRefusal(migration);
        const households = await otherHouseholds(txDb);
        const live = await liveMembershipsOf(tx as unknown as Executor, ids);
        if (households.live === 0) {
          // The count leaves out seed households, and a hidden household's membership row can still
          // be live: either is a membership the normal path answers `yes` for, so no rule acts on it.
          if (live.length > 0) {
            throw recheckRefusal(
              'no live household outside SEED_PUBLIC_IDS, but an account still has a live membership row',
            );
          }
          throw recheckLastHousehold(households.hidden, ids.length);
        }
        return [
          otherHouseholdsNote(households),
          ...recheckLines(ids, new Set(live.map((m) => m.clerkUserId))),
        ];
      }, DRY_RUN_TRANSACTION);
    } catch (err) {
      // Redacted (the read binds the Clerk ids), and worded as a read: a failure gave no answer.
      const failed = redactedFailure(ERASURE_ACCOUNT_RECHECK_NAME, err);
      if (failed instanceof CorrectionRefusal) throw failed;
      throw recheckRefusal(failed.message.replace(` ${FAILED_AT}`, ''));
    }
  },
};

/**
 * What an entry's `resolve` found: the household's scope, or which of its ids missed (R3-3), and for
 * a missed athlete whether its id is in any household (Codex 3).
 */
type ErasureTarget =
  | { ok: true; scope: HouseholdScope }
  | { ok: false; missing: 'household' }
  | { ok: false; missing: 'athlete'; elsewhere: boolean };

/** A household entry's target: the household only ever misses. */
function householdTarget(scope: HouseholdScope | null): ErasureTarget {
  return scope === null ? { ok: false, missing: 'household' } : { ok: true, scope };
}

/**
 * What differs between the four erasures; everything else is `runHouseholdErasure`. The name stays
 * (`PRIV-3` R3-3): a rename would regenerate every registry patch.
 */
type HouseholdErasure = {
  name: string;
  /** `'the seeded household'`, `'the household'`, `'the athlete'` or `'the program list'`, in refusals. */
  subject: string;
  productionOnly: boolean;
  /** Passed to the core (R3-3): `HOUSEHOLD_GRAIN`, the athlete, or the program list it was given. */
  grain: ErasureGrain;
  /** A refusal of the entry's own input, raised after the target gate (2b: the id's parse). */
  targetIssue?: string | null;
  resolve: (db: Database) => Promise<ErasureTarget>;
  /** The entry's own refusal once the target is resolved (2b: the seed gate; 3-ii: also the tail). */
  refusal?: (db: Database, scope: HouseholdScope, at: { apply: boolean }) => Promise<string | null>;
  /** The entry's refusal of the core's report, before the commit (3-ii: the programs digest). */
  reportIssue?: (report: ErasureReport, at: { apply: boolean }) => string | null;
  /**
   * The dry run's summary after "To apply, re-run with": what `--apply` must restate (correctness 4).
   * Absent: `EXPECT_ERASED_ROWS=<total> and --apply`.
   */
  applyHint?: (report: ErasureReport, at: { url: string }) => string;
  /**
   * The dry run's summary in place of "To apply, re-run with …" when `--apply` would refuse on the
   * report (R3c-3, X8: a check non-zero prints no apply values), or `null`. Absent: never.
   */
  applyBlocked?: (report: ErasureReport) => string | null;
  /** The dry run's note for whichever id missed (R3-3: two texts, no id). */
  notFound: { household: string; athlete?: string };
  /** The account lines (R0: a count; 2b: the `PERSONAL` block). */
  accounts: (
    db: Database,
    scope: HouseholdScope,
    report: ErasureReport,
    at: { apply: boolean; url: string },
  ) => Promise<CorrectionLine[]>;
  appliedNote?: CorrectionLine;
  /** The runbook pointers (R2b-8): what comes before `--apply`, and what comes after it. */
  pointer?: { dry: CorrectionLine; apply: CorrectionLine };
};

/**
 * The dry run's transaction: one snapshot, so its counts and its total agree, and read only, so it
 * cannot write. PGlite ignores the config on a savepoint, so `db:verify` checks what is passed (R0's
 * proxy, against the literal), not what PGlite does with it.
 */
const DRY_RUN_TRANSACTION = {
  isolationLevel: 'repeatable read',
  accessMode: 'read only',
} as const;

/**
 * 🔴 **The one apply skeleton every household erasure runs** (`PRIV-3` 2b, R2b-2; R0's body moved
 * here). Any refusal rolls everything back.
 *
 * ```text
 * gate (URL) → the entry's input
 * dry run:  BEGIN REPEATABLE READ READ ONLY → timeouts → migration note → resolve (not found: a note)
 *           → the entry's refusal → the core, counting → lines
 * --apply:  EXPECT_ERASED_ROWS parsed (before BEGIN) → BEGIN → timeouts → current_database() + gate
 *           → migration check → resolve (not found: refused) → the entry's refusal → catalog before
 *           → the core, inside this transaction (a savepoint) → catalog after → the total → lines
 * ```
 *
 * The dry run never reads `current_database()` (R2b-1): it writes nothing, and the check guards the
 * one connection that writes. It reads in one snapshot, so its counts and its total agree, and its
 * timeouts keep it from waiting unbounded behind `migrate.yml`'s DDL.
 */
async function runHouseholdErasure(
  db: Database,
  apply: boolean,
  entry: HouseholdErasure,
): Promise<CorrectionLine[]> {
  try {
    const url = correctionTargetUrl({ kind: 'erasure' });
    const before = erasureTargetIssue(url, null, { apply, productionOnly: entry.productionOnly });
    if (before || url === undefined)
      throw new CorrectionRefusal(before ?? 'no target; nothing erased');
    if (entry.targetIssue) throw new CorrectionRefusal(entry.targetIssue);

    if (!apply) {
      return await db.transaction(async (tx) => {
        await setLocalTimeouts(tx, '60s');
        const txDb = tx as unknown as Database;
        const migration = migrationIssue(await appliedMigrations(tx), checkoutMigrations());
        const migrationNotes = migration ? [note(`migration check: ${migration}`)] : [];
        const others = otherHouseholdsNote(await otherHouseholds(txDb));
        const target = await entry.resolve(txDb);
        // CX2: yes or no, never the host, so the operator sees the pin match before any --apply.
        const pin = note(productionPinLine(url));
        if (!target.ok) {
          const text = entry.notFound[target.missing] ?? entry.notFound.household;
          const elsewhere = target.missing === 'athlete' ? [elsewhereLine(target.elsewhere)] : [];
          return [note(text), ...elsewhere, pin, others, ...migrationNotes];
        }
        const { scope } = target;
        const refused = await entry.refusal?.(txDb, scope, { apply: false });
        if (refused) throw new CorrectionRefusal(refused);
        // A checkout ahead of the database fails its count on a table the database does not have
        // yet; with a mismatch on record, that failure is the migration note, not a bare SQLSTATE.
        const counted = await eraseHousehold(tx as unknown as Executor, asOwnerScope(scope), {
          apply: false,
          grain: entry.grain,
        }).catch((err: unknown) => {
          // R3b-5: a list that does not resolve is the program grain's NOT FOUND, a note, as an
          // athlete's is. An empty or repeating list is a refusal (the entry's parse prevents both).
          if (err instanceof ErasureProgramNotInHousehold && err.unresolved.length > 0) return err;
          // R3c-1, R3c-2: a workout or an item the core does not find is a NOT FOUND too.
          if (err instanceof ErasureWorkoutNotInHousehold) return err;
          if (err instanceof ErasureItemNotInHousehold) return err;
          if (!migration) throw err;
          // Redacted like every other failure: the SQLSTATE and constraint, nothing bound.
          throw new CorrectionRefusal(
            `migration check: ${migration}; ${redactedFailure(entry.name, err).message}`,
          );
        });
        if (counted instanceof ErasureWorkoutNotInHousehold) {
          return [note(GRAIN_NOT_FOUND.workout), pin, others, ...migrationNotes];
        }
        if (counted instanceof ErasureItemNotInHousehold) {
          return [note(GRAIN_NOT_FOUND.item), pin, others, ...migrationNotes];
        }
        if (counted instanceof ErasureProgramNotInHousehold) {
          return [
            note(programsNotFound(counted.listed, counted.unresolved)),
            pin,
            others,
            ...migrationNotes,
          ];
        }
        const report = counted;
        const wrongGrain = grainIssue(entry.grain.kind, report);
        if (wrongGrain) throw new CorrectionRefusal(wrongGrain);
        return [
          ...erasureLines(report, 'would erase'),
          ...preflightNotes(report),
          ...(await entry.accounts(txDb, scope, report, { apply: false, url })),
          summaryLine(
            `${tablesWithRows(report)} table(s), ${report.total} row(s) would be erased. ` +
              (entry.applyBlocked?.(report) ??
                `To apply, re-run with ${entry.applyHint?.(report, { url }) ?? `${EXPECT_ERASED_ROWS}=${report.total} and --apply`}.`),
          ),
          ...(entry.pointer ? [entry.pointer.dry] : []),
          pin,
          others,
          ...migrationNotes,
        ];
      }, DRY_RUN_TRANSACTION);
    }

    const expected = parseExpectedRows(process.env[EXPECT_ERASED_ROWS]);
    if (expected === null) {
      throw new CorrectionRefusal(
        `--apply needs ${EXPECT_ERASED_ROWS}, the total this sitting's dry run printed; nothing erased`,
      );
    }
    return await db.transaction(async (tx) => {
      // First, before the entry's own reads: a concurrent ACCESS EXCLUSIVE on `households` must
      // not leave them waiting unbounded (README rule 7; the core sets the same values again).
      await setLocalTimeouts(tx, '60s');
      const txDb = tx as unknown as Database;
      const [{ name } = { name: '' }] = rowsOf<{ name: string }>(
        await tx.execute(sql`SELECT current_database() AS name`),
      );
      const during = erasureTargetIssue(url, name, {
        apply: true,
        productionOnly: entry.productionOnly,
      });
      if (during) throw new CorrectionRefusal(during);
      const ledger = await appliedMigrations(tx);
      const migration = migrationIssue(ledger, checkoutMigrations());
      if (migration) throw new CorrectionRefusal(`${migration}; nothing erased`);
      const target = await entry.resolve(txDb);
      if (!target.ok) {
        throw new CorrectionRefusal(
          target.missing === 'athlete'
            ? 'athlete not in this household: already erased, moved, or never here; nothing erased'
            : `${entry.grain.kind === 'household' ? entry.subject : 'the household'} is not here: ` +
                'already erased, or never here; nothing erased',
        );
      }
      const { scope } = target;
      const refused = await entry.refusal?.(txDb, scope, { apply: true });
      if (refused) throw new CorrectionRefusal(refused);
      const catalogBefore = await globalCatalogIds(txDb);
      const report = await eraseHousehold(tx as unknown as Executor, asOwnerScope(scope), {
        apply: true,
        grain: entry.grain,
      });
      const wrongGrain = grainIssue(entry.grain.kind, report);
      if (wrongGrain) throw new CorrectionRefusal(wrongGrain);
      const reportRefused = entry.reportIssue?.(report, { apply: true });
      if (reportRefused) throw new CorrectionRefusal(reportRefused);
      const lost = catalogLossIssue(catalogBefore, await globalCatalogIds(txDb));
      if (lost) throw new CorrectionRefusal(lost);
      // Read again once the deletes hold their locks: a migration that committed between the first
      // read and the core's walk is the one the check exists for (db-safety, #911).
      if (migrationIssue(await appliedMigrations(tx), ledger)) {
        throw new CorrectionRefusal(
          'a migration was applied during the erasure: rolled back, nothing erased; re-run the dry run',
        );
      }
      if (report.total !== expected) {
        throw new CorrectionRefusal(
          `the erasure removed ${report.total} row(s) but ${EXPECT_ERASED_ROWS} is ${expected}: ` +
            'rolled back, nothing erased; re-run the dry run',
        );
      }
      return [
        ...erasureLines(report, 'erased'),
        ...(await entry.accounts(txDb, scope, report, { apply: true, url })),
        ...restorePointLine(report),
        ...(entry.appliedNote ? [entry.appliedNote] : []),
        ...(entry.pointer ? [entry.pointer.apply] : []),
        otherHouseholdsNote(await otherHouseholds(txDb)),
        note(productionPinLine(url)),
        summaryLine(`✓ erased ${tablesWithRows(report)} table(s), ${report.total} row(s).`),
      ];
    });
  } catch (err) {
    throw erasureRefusal(err, {
      name: entry.name,
      subject: entry.subject,
      grain: entry.grain.kind,
    });
  }
}

/** `drizzle.__drizzle_migrations`, read on the erasure's own connection (R2b-2). */
export async function appliedMigrations(tx: Reads): Promise<MigrationState> {
  const [row] = rowsOf<{ n: string | number; last: string | number | null }>(
    await tx.execute(
      sql`SELECT count(*) AS n, max(created_at) AS last FROM drizzle.__drizzle_migrations`,
    ),
  );
  return { count: Number(row?.n ?? 0), last: Number(row?.last ?? 0) };
}

/** The journal bundled with this checkout: what `migrate.yml` would have applied from it. */
export function checkoutMigrations(): MigrationState {
  const journal = JSON.parse(
    readFileSync(new URL('../../migrations/meta/_journal.json', import.meta.url), 'utf8'),
  ) as { entries: { when: number }[] };
  return {
    count: journal.entries.length,
    last: journal.entries.reduce((max, e) => Math.max(max, e.when), 0),
  };
}

/** The global catalog's ids (R2b-2): read before and after the core, inside its transaction. */
async function globalCatalogIds(db: Database): Promise<CatalogIds> {
  const ids = (rows: { id: number }[]) => rows.map((r) => Number(r.id));
  const global = movementIsGlobal();
  return {
    movements: ids(
      await db.select({ id: schema.movements.id }).from(schema.movements).where(global),
    ),
    movementEquipment: ids(
      await db
        .select({ id: schema.movementEquipment.id })
        .from(schema.movementEquipment)
        .innerJoin(schema.movements, eq(schema.movements.id, schema.movementEquipment.movementId))
        .where(global),
    ),
    movementMuscles: ids(
      await db
        .select({ id: schema.movementMuscles.id })
        .from(schema.movementMuscles)
        .innerJoin(schema.movements, eq(schema.movements.id, schema.movementMuscles.movementId))
        .where(global),
    ),
  };
}

/** Step 5's selector (CAT-3 R1). `db:verify` finds it by this. */
export const DELETE_LEGACY_MOVEMENTS_NAME = 'delete-legacy-movements-2026-11-20';

/**
 * The rows step 5 deletes: a GLOBAL movement that is not a catalog row (`movementIsCatalog()`, the
 * spec's one predicate, under `IS NOT TRUE`), or one whose `public_id` is in the legacy
 * seed namespace, so an old row hand-`UPDATE`d to carry a `modality` goes too. Never a slug test.
 * Restricted to the global namespace in both arms: a household's own row is never step 5's.
 *
 * `IS NOT TRUE` is **defensive**, not load-bearing today: `movementIsCatalog()` is built from `IS NULL`
 * and `IS NOT NULL`, which are never NULL, so `NOT` would select the same rows. It keeps a future
 * rewrite of the predicate that can be NULL from selecting nothing and reporting "nothing to do".
 */
const legacyMovement = () =>
  and(
    movementIsGlobal(),
    or(
      sql`(${movementIsCatalog()}) IS NOT TRUE`,
      inArray(schema.movements.publicId, [...MOVEMENT_SEED_PUBLIC_IDS]),
    ),
  );

/** The legacy movements and their join rows, for the movements `ids` selects. */
async function legacyCounts(exec: Executor, ids: IdIn): Promise<LegacyMovementCounts> {
  const count = async (
    where: ReturnType<IdIn>,
    table:
      typeof schema.movements | typeof schema.movementEquipment | typeof schema.movementMuscles,
  ) => {
    const [row] = await exec
      .select({ n: sql<number>`count(*)::int` })
      .from(table)
      .where(where);
    return row?.n ?? 0;
  };
  return {
    movements: await count(ids(sql`${schema.movements.id}`), schema.movements),
    equipment: await count(
      ids(sql`${schema.movementEquipment.movementId}`),
      schema.movementEquipment,
    ),
    muscles: await count(ids(sql`${schema.movementMuscles.movementId}`), schema.movementMuscles),
  };
}

/** Every count, as lines: the deletions as changes when there is one, the references as notes. */
function legacyLines(
  found: LegacyMovementCounts,
  references: readonly { table: string; column: string; rows: number }[],
  verb: 'would delete' | 'deleted',
): CorrectionLine[] {
  const counted = (n: number, what: string) =>
    n > 0 ? `${verb} ${n} ${what}` : note(`${verb} 0 ${what}`);
  return [
    counted(found.movements, 'legacy movements row(s)'),
    counted(found.equipment, 'movement_equipment row(s)'),
    counted(found.muscles, 'movement_muscles row(s)'),
    ...references.map((r) =>
      note(`references from ${r.table}.${r.column}, hidden rows included: ${r.rows}`),
    ),
  ];
}

const expectLine = (found: LegacyMovementCounts) =>
  (Object.keys(LEGACY_COUNT_ENV) as (keyof LegacyMovementCounts)[])
    .map((k) => `${LEGACY_COUNT_ENV[k]}=${found[k]}`)
    .join(' ');

/**
 * CAT-3 R1 — the fresh start's step 5: delete the OLD global movements, with their equipment and
 * muscle rows, so step 6's seed can insert the catalog on their slugs (plan
 * `docs/plans/priv-3-fresh-start-prep.md`, D2).
 *
 * ```
 * DATABASE_URL_UNPOOLED=… pnpm --filter @mat-plan/db db:correct delete-legacy-movements-2026-11-20
 * EXPECT_LEGACY_MOVEMENTS=M EXPECT_LEGACY_EQUIPMENT=E EXPECT_LEGACY_MUSCLES=U … --apply
 * ```
 *
 * - **What:** `legacyMovement()`. Catalog rows are never touched, so a second run deletes nothing,
 *   before step 6 or after it, and a run between steps 6 and 7 cannot delete the fresh catalog. It
 *   stays usable after step 7 as R4's remedy if old seed code writes the old rows back.
 * - **The guard is the references, read from the catalog** (`foreignKeysIntoMovements`), counted with
 *   no `deleted_at` filter: any refuses, as does a key it cannot count or one that does not abort a
 *   delete (`movement-gates.ts`; its `KEPT_DAY_KEY` is the one exception, and its rows are counted). There is no household refusal (R4 keeps step 5 as the remedy after
 *   the household is back) and, on purpose, no database gate: against a local or preview database it
 *   deletes unreferenced legacy rows, which the seed puts back.
 * - **The dry run always prints every count**, and any "would refuse" reason, and exits 0.
 * - **`--apply` reads `DATABASE_URL_UNPOOLED` only** (`correctionTargetUrl({ kind: 'erasure' })`),
 *   never the `DATABASE_URL` fallback, and refuses when it is unset.
 * - **`--apply`, one transaction:** timeouts; the legacy rows locked `FOR UPDATE`; the keys and the
 *   references re-read under the lock; the three counts compared with `EXPECT_LEGACY_*`, a
 *   restatement of the current counts (not a binding to one dry run, as R0's total); the join rows, then the movements, deleted by the LOCKED ids only, so a row committed after
 *   the lock is never swept up; each deleted count checked against the locked count. PGlite has one
 *   connection, so the lock and the locked-ids delete are held by `db:verify`'s source pin.
 * - **Counts only:** table and column names and numbers, never a slug, a name or a `public_id`.
 *   Anything not a `CorrectionRefusal` goes through `redactedFailure`.
 */
const deleteLegacyMovements: Correction = {
  name: DELETE_LEGACY_MOVEMENTS_NAME,
  what: 'the fresh start replaces the old global movements with the catalog, and the app cannot delete them',
  issue: 'PRIV-3 · CAT-3 R1',
  async run(db, apply) {
    try {
      if (!apply) {
        const selected: IdIn = (id) =>
          sql`${id} IN (SELECT ${schema.movements.id} FROM ${schema.movements} WHERE ${legacyMovement()})`;
        const foreignKeys = await foreignKeysIntoMovements(db);
        const references = await movementReferenceCounts(db, foreignKeys, selected);
        const found = await legacyCounts(db, selected);
        const lines = legacyLines(found, references, 'would delete');
        if (found.movements === 0) {
          return [...lines, summaryLine('No legacy movements here; nothing to do.')];
        }
        const issue = legacyMovementDeletionIssue({
          foreignKeys,
          references,
          expected: 'dry-run',
          found,
        });
        // A refusing dry run gives no counts to copy (summary.ts: a line that describes no write
        // must not tell the operator to write).
        if (issue) {
          return [
            ...lines,
            note(`would refuse --apply: ${issue}`),
            summaryLine(
              '--apply would refuse (see the note above); nothing would be deleted until it is resolved.',
            ),
          ];
        }
        return [
          ...lines,
          summaryLine(
            `${found.movements} legacy movement(s) would be deleted. To apply, re-run with ` +
              `${expectLine(found)} and --apply.`,
          ),
        ];
      }

      const target = legacyMovementTargetIssue(correctionTargetUrl({ kind: 'erasure' }));
      if (target) throw new CorrectionRefusal(target);
      const expected = parseExpectedLegacyCounts((name) => process.env[name]);
      return await db.transaction(async (tx) => {
        await setLocalTimeouts(tx, '30s');
        const locked = (
          await tx
            .select({ id: schema.movements.id })
            .from(schema.movements)
            .where(legacyMovement())
            .orderBy(schema.movements.id)
            .for('update')
        ).map((r) => r.id);
        if (locked.length === 0) {
          return [summaryLine('No legacy movements here; nothing to do.')];
        }
        const lockedIds: IdIn = (id) => inArray(id, locked);
        const foreignKeys = await foreignKeysIntoMovements(tx);
        const references = await movementReferenceCounts(tx, foreignKeys, lockedIds);
        const found = await legacyCounts(tx, lockedIds);
        const issue = legacyMovementDeletionIssue({ foreignKeys, references, expected, found });
        if (issue) throw new CorrectionRefusal(issue);

        const deleted: LegacyMovementCounts = {
          equipment: (
            await tx
              .delete(schema.movementEquipment)
              .where(inArray(schema.movementEquipment.movementId, locked))
              .returning({ id: schema.movementEquipment.id })
          ).length,
          muscles: (
            await tx
              .delete(schema.movementMuscles)
              .where(inArray(schema.movementMuscles.movementId, locked))
              .returning({ id: schema.movementMuscles.id })
          ).length,
          movements: (
            await tx
              .delete(schema.movements)
              .where(inArray(schema.movements.id, locked))
              .returning({ id: schema.movements.id })
          ).length,
        };
        const short = deletedCountIssue(found, deleted);
        if (short) throw new CorrectionRefusal(short);
        return [
          ...legacyLines(deleted, references, 'deleted'),
          summaryLine(`✓ deleted ${deleted.movements} legacy movement(s) and their join rows.`),
        ];
      });
    } catch (err) {
      throw redactedFailure(DELETE_LEGACY_MOVEMENTS_NAME, err);
    }
  },
};

/**
 * Beta 1 G1 chunk 2w (2w2): the admit correction, its `--remove` and K13's weekly `--purge`. The body
 * and its rules are `./admit.ts`; this entry only wires the real dependencies.
 */
const admitEntry: Correction = {
  name: ADMIT_NAME,
  what: 'an invited adult cannot set up a household until their email is admitted, and the app cannot admit one',
  issue: 'BETA1-G1',
  flags: ADMIT_FLAGS,
  run: (db, apply, flags = new Set()) =>
    runAdmit({
      apply,
      flags,
      env: {
        email: process.env[ADMIT_EMAIL_ENV],
        clerkKey: process.env[CLERK_SECRET_KEY_ENV],
        // V1: the direct string only, as an erasure reads it; unset refuses every run (TARGET_UNSET).
        targetUrl: correctionTargetUrl({ kind: 'erasure' }),
        ci: process.env.CI,
        purgeAsOf: process.env[PURGE_AS_OF_ENV],
      },
      reads: db,
      withLock: admitLockOn(db),
      port: clerkInvitationsPort,
      isTTY: process.stdout.isTTY === true,
      print: (line) => console.log(line),
      now: () => new Date(),
    }),
};

/**
 * `MEMBER-1`: removes an adult from a group by hiding their membership, takes that back (`--undo`), and
 * repeats it on a restored database (`--replay`). The body and its rules are `./remove-member.ts`; this
 * entry only wires the environment.
 */
const removeMemberEntry: Correction = {
  name: REMOVE_MEMBER_NAME,
  what: 'an adult asked to leave a group, or its admin asked for them to be removed; the app cannot do it',
  issue: 'MEMBER-1',
  flags: REMOVE_MEMBER_FLAGS,
  run: (db, apply, flags = new Set()) =>
    runRemoveMember(db, {
      apply,
      flags,
      env: process.env,
      targetUrl: correctionTargetUrl({ kind: 'erasure' }),
      migrations: { applied: appliedMigrations, checkout: checkoutMigrations },
      print: (line) => console.log(line),
    }),
};

export const CORRECTIONS: readonly Correction[] = [
  kbSwingsLoadRepsSwap,
  bodyweightDuplicates,
  nullRoutineToFull,
  movementsOwnershipReport,
  householdClaim,
  createHousehold,
  eraseSeededHousehold,
  deleteLegacyMovements,
  eraseHouseholdEntry,
  erasureAccountRecheck,
  eraseAthleteEntry,
  removeProgramsEntry,
  removeWorkoutEntry,
  removeItemEntry,
  admitEntry,
  removeMemberEntry,
];
