import { uuidSchema } from '@mat-plan/shared';
import { and, inArray, not, type SQL, sql } from 'drizzle-orm';
import { getTableConfig, type PgColumn, type PgTable } from 'drizzle-orm/pg-core';

import { isLiveMembership } from '../queries/household-membership';
import * as schema from '../schema';
import type { OwnerScope } from '../scope';
import { type Executor, rowsOf, setLocalTimeouts } from '../writers/executor';
import { athleteInHousehold, templateBlockIn } from '../writers/ownership';
import {
  ATHLETE_GRAPH,
  blockList,
  type IdIn,
  graphTableName,
  HOUSEHOLD_GRAPH,
  householdIdsOf,
  householdRowsOf,
  isAthleteGrain,
  isProgramGrain,
  ITEM_GRAPH,
  PROGRAM_GRAPH,
  WORKOUT_GRAPH,
} from './graph';
import {
  ATHLETE_PREFLIGHT_CHECKS,
  type AthletePreflightCheck,
  athletePreflightRows,
  blocksOnlyThisAthleteWasOn,
  countOf,
  type Halves,
  householdPreflights,
  ITEM_PREFLIGHT_CHECKS,
  type ItemPreflightCheck,
  itemRefsRows,
  PREFLIGHT_CHECKS,
  PREFLIGHT_HALVES,
  type PreflightCheck,
  type PreflightHalf,
  PROGRAM_PREFLIGHT_CHECKS,
  type ProgramPreflightCheck,
  programRefsRows,
  openAssignmentsOn,
  removableAfter,
  WORKOUT_PREFLIGHT_CHECKS,
  type WorkoutPreflightCheck,
  type WorkoutRef,
  workoutRefsRows,
} from './preflight';

/**
 * 🔴 **The household erasure core** (`PRIV-3` PR 2a; `docs/plans/priv-3-guarded-deletion.md` D3;
 * the guide is `docs/features/erasure.md`). Removes every row of one household, hidden rows
 * included, in `HOUSEHOLD_GRAPH` order, or refuses and changes nothing. **At athlete grain**
 * (`PRIV-3` PR 3-i, the plan's R3-1) it removes one athlete's rows of that household instead, in
 * `ATHLETE_GRAPH` order, and leaves the household, its programs and every other athlete as they were.
 * **At program grain** (`PRIV-3` PR 3b, R3b-2) it removes a list of the household's template
 * programs, in `PROGRAM_GRAPH` order, once nothing of anyone's refers to them; it runs as its own
 * step after an athlete erasure commits (the household's "remove" answers), never inside it. **At the
 * workout and item grains** (`PRIV-3` PR 3c, R3c-1, R3c-2) it removes one workout of one of the
 * household's template programs (`WORKOUT_GRAPH`), or one of the household's own typed items
 * (`ITEM_GRAPH`), once no athlete's data refers to it; each check counts the household's own rows and
 * any other household's apart, and a foreign row refuses first (R3c-0).
 *
 * ```text
 * eraseHousehold(exec, scope, { apply, grain })
 *   grain: HOUSEHOLD_GRAIN, { kind: 'athlete', profilePublicId },
 *          { kind: 'programs', blockPublicIds }, { kind: 'workout', workoutPublicId } or
 *          { kind: 'item', movementPublicId } (required: no default)
 *   dry run (apply: false): resolve the target (athlete or programs), count every table of the walk,
 *                           run the grain's checks, read the memberships (household grain), the
 *                           programs only the athlete was on and which of them are removable
 *                           (athlete grain), or the copies the removal keeps (program grain).
 *                           Writes nothing, takes no lock, opens no transaction.
 *   apply:  exec.transaction(tx =>
 *             setLocalTimeouts(tx, '60s')                       (lock 5s, statement 60s)
 *             now(), pg_current_wal_lsn()                       (the restore point, reported)
 *             resolve the target: P, or ErasureAthleteNotInHousehold; every listed program, or
 *               ErasureProgramNotInHousehold (by position); W, or ErasureWorkoutNotInHousehold;
 *               M, or ErasureItemNotInHousehold
 *             SELECT … FOR UPDATE on the grain's rows of every parent table, in the grain's lock
 *               order, id order (household: LOCK_ORDER; athlete: ATHLETE_LOCK_ORDER, P's row first;
 *               programs: PROGRAM_LOCK_ORDER, the listed blocks first; workout and item:
 *               LOCK_SCOPES, the block(s) first, through a lock-only scope)
 *             the household row exists, or ErasureTargetNotFound
 *             the target resolves again, to the same rows, or the grain's not-found error
 *             the grain's checks, each zero, or ErasurePreflightRefused { check, half }
 *             count every table of the walk (count()::int)
 *             DELETE … RETURNING in walk order: each length = its count (ErasureCountMismatch),
 *             every returned household_id is H's and, at the narrower grains, every returned
 *             row's owner is P, a listed block, W or M (ErasureForeignRow))
 * ```
 *
 * **One row predicate for every grain** (`rowsFor`): the household's rows of a table AND, at athlete
 * grain, that table's `ATHLETE_GRAPH` scope for P, or at program grain its `PROGRAM_GRAPH` scope for
 * the listed blocks. The lock, the counts and the deletes all call it. The household conjunct keeps a
 * broken narrower scope inside H; the narrower scope keeps the walk off H's other athletes or
 * programs; the owner check catches a scope widened inside H. The resolved target is a tagged union
 * every grain-dependent site switches on with an `assertNever` default, so a site that forgets a
 * grain does not compile.
 *
 * **It runs inside a caller's transaction, and never commits one.** It opens its work with
 * `exec.transaction(…)`. Given a database handle that is a transaction of its own, committed when the
 * core returns. Given an open transaction (`CAT-3` R0 passes its `tx`), drizzle makes it a
 * **SAVEPOINT**: the core's work is released into the caller's transaction and commits only when the
 * caller's does, so a caller that compares the returned `total` with an expected one and throws
 * rolls the whole erasure back. A refusal inside the core rolls back to the savepoint and rethrows;
 * the caller's transaction is left usable. ⚠️ The timeouts are `SET LOCAL`: when the core succeeds
 * they outlive the savepoint and last until the CALLER's transaction ends; a refusal rolls them back
 * with the savepoint.
 *
 * **What it returns:** the per-table counts in graph order (rows that would be erased on a dry run,
 * rows erased under `apply`), their total, the pre-flight counts, and the household's Clerk user ids,
 * each marked `hidden` when its membership here is soft-deleted as of this run (someone removed from
 * the household, not part of the family's request) and `liveElsewhere` when that account holds a live membership in
 * another household. At Clerk: a `hidden` account is never deleted by the household erasure
 * _(maintainer, 2026-12-04)_; a `liveElsewhere` one is kept; any other only after `PRIV-3` 2b-ii's
 * `erasure-account-recheck` re-reads the memberships immediately before the deletion.
 * 🔴 The report holds Clerk ids; a caller that prints it decides what is safe to print (R0 prints
 * counts only; `erase-household` prints them under its `PERSONAL` heading, never against the
 * preview). The athlete report's `blocks` and `removable`, the program and workout reports'
 * `copiesKept`, the workout report's `assignments` and the item report's `prescriptions` are
 * `public_id`s only, never a name; `assignments` and `prescriptions` are digest input only, never
 * printed and never ledgered as a list (their counts are what is shown).
 *
 * 🔴 **Errors: only the core's own are safe to print.** Its eight typed errors carry fixed text, a
 * check's name and half, a table name, positions in a list and counts, never an id; its one internal error
 * (an unhandled grain, unreachable under the types) names the grain's kind only. Anything else is a
 * database error, a `DrizzleQueryError` whose MESSAGE holds the bound parameters: the household's id
 * and, at athlete grain, the athlete's `public_id` and internal id, or at program grain the
 * programs' `public_id`s and internal ids, or at the workout and item grains the target's. So every
 * caller catches and redacts
 * (`scripts/corrections/redact.ts`) and prints only `cause.code` and `cause.constraint`.
 *
 * 🔴 **The lock order: never against the program writers.** `LOCK_ORDER` takes H's `program_blocks`
 * rows FIRST, then H's `profiles`, the order of the assignment writers (`writers/program/assign.ts`
 * `lockProgram` then `lockAthletes`, lane guide invariant 12), so the core cannot deadlock with
 * `putOn`, `takeOff` or `reorderPrograms` on a program that existed when it started (a program
 * created while it runs is locked only in the second pass, after the athletes, so `putOn` on it can). Then the household row; then `program_blocks` and
 * `profiles` ONCE MORE, to hold any inserted before the household row was locked (no new one can be
 * inserted after it); then the other parents, parent before child. Every table in id order.
 * **The day's row writers lock the profile first** (✓, un-tick, re-tick and Change, Beta 1 chunk 2w
 * 2w4): `FOR SHARE` on the athlete's profile row, before any session or entry (`writers/day/row-steps.ts`
 * `openProfile`), under `lock_timeout`. So a row write either holds the profile before the core
 * reaches it (the core waits, then sees its rows) or waits at its first lock behind the core's
 * `FOR UPDATE`, holding nothing, and answers `not_found` once the core commits, or 55P03 past
 * `LOCK_TIMEOUT`. ⚠️ No log writer is known to cross the core's order today; one that
 * locked a session or an entry before the profile would, and Postgres then aborts one side (`40P01`); if that is the erasure, re-run from the dry run. So can a
 * `lock_timeout`. `db:verify` pins the order and the mode from this file's source: PGlite has one
 * connection, so no proof can show a wait.
 *
 * **Why `FOR UPDATE`, not `FOR NO KEY UPDATE`.** An insert of a child row takes `FOR KEY SHARE` on the
 * parent it references; only `FOR UPDATE` conflicts with it. So once a parent row is locked, no new
 * row can reference it until the transaction ends. After the second pass over blocks and profiles,
 * the set of H's parent rows is closed, so a straddling row cannot be written between the pre-flights
 * and the deletes.
 *
 * **At athlete grain** the lock list is `LOCK_ORDER` filtered to athlete-grain tables, once each:
 * P's `profiles` row first, then P's other parent rows, parent before child. It takes no block lock
 * and no household-grain row. ⚠️ It can deadlock with a program writer or a log write as the
 * household grain can; Postgres aborts one side (`40P01`) and the whole transaction rolls back.
 * P's locks close P's own rows, not another athlete's on the same program, which matters only to a
 * removal of that program: the program grain locks the programs itself, in its own transaction.
 *
 * **At program grain** (R3b-4) the lock list is `PROGRAM_LOCK_ORDER`: the listed `program_blocks`
 * rows, then their `workouts`, then their `prescriptions`, each `FOR UPDATE` in id order; then the
 * re-resolve; then the checks, the counts, the walk. No profile and no household row. It is the
 * order every program writer takes (block before workout before prescription), so it cannot
 * deadlock with them; the workout and prescription locks stop a session, entry or copy being
 * written against them, since the insert's FK check takes `KEY SHARE`. ⚠️ **The one write outside
 * the list:** deleting a listed workout `SET NULL`s each copy of it kept in the household, a row
 * lock on a workout of an unlisted program, taken last. It can wait behind `saveWorkout` on that
 * program (`55P03`), and two removals of programs copied from each other can deadlock (`40P01`);
 * both roll back whole, so one removal per household, every id in one list.
 *
 * **At the workout and item grains** (R3c-1, R3c-2, C1/D5) the lock list is `LOCK_SCOPES`' entry for
 * the grain, which starts with a table the grain never walks: `program_blocks`, through a lock-only
 * scope `rowsFor` reads (the workout's block; the household's blocks holding the item's
 * prescriptions, id order); then `workouts` (W) and `prescriptions` (W's), or `movements` (M) and
 * `prescriptions` (M's). Block first is the program writers' order, so it is cycle-free against them
 * as the program grain's is, but for the one item-grain case below: `saveWorkout` takes the block,
 * then every workout of it, and waits at the block; a write that would insert a row naming W or M
 * waits at the insert's `KEY SHARE` and fails `23503` once the removal commits.
 * ⚠️ **One narrow `40P01` at the item grain:** a save commits a block's FIRST prescription of M
 * after the core read the block set (so that block is not locked), and a second save holding that
 * prescription waits on M's `KEY SHARE` while the core waits on the prescription. Postgres aborts
 * one side whole, with no wrong row; if it is the erasure, re-run from the dry run. The workout
 * grain's kept copies' `SET NULL` is its one write outside the list, last, with the program grain's
 * `55P03`/`40P01` caveat and answer.
 *
 * **Never a `deleted_at` filter**, here or in the graph: a hidden household, profile or row is erased
 * like a live one (`scripts/corrections/README.md`, the deletion rules).
 *
 * Not re-exported from `src/index.ts`: nothing in the app erases a household or an athlete.
 */

/** The household grain: every row of the household. */
export const HOUSEHOLD_GRAIN = { kind: 'household' } as const;
export type HouseholdGrain = typeof HOUSEHOLD_GRAIN;
/** The athlete grain: one profile of the household, named by its `public_id`, live or hidden. */
export type AthleteGrain = { readonly kind: 'athlete'; readonly profilePublicId: string };
/**
 * The program grain (`PRIV-3` PR 3b): the household's template programs named by `public_id`, live
 * or hidden, all of which must resolve. The list is the household's "remove" answers.
 */
export type ProgramsGrain = {
  readonly kind: 'programs';
  readonly blockPublicIds: readonly string[];
};
/**
 * The workout grain (`PRIV-3` PR 3c, R3c-1): one workout of one of the household's TEMPLATE programs,
 * named by `public_id`, live or hidden. One per run: each removal is one ledger entry.
 */
export type WorkoutGrain = { readonly kind: 'workout'; readonly workoutPublicId: string };
/**
 * The item grain (`PRIV-3` PR 3c, R3c-2): one of the household's OWN typed items (a `movements` row
 * with its `household_id`), named by `public_id`, live or hidden. Never a shared-catalog row.
 */
export type ItemGrain = { readonly kind: 'item'; readonly movementPublicId: string };
export type ErasureGrain = HouseholdGrain | AthleteGrain | ProgramsGrain | WorkoutGrain | ItemGrain;

/**
 * A grain the code forgot: a compile error at the call, and a throw if one reaches it anyway. The
 * message names the kind only: the value holds the target's ids.
 */
function assertNever(x: never): never {
  throw new Error(`PRIV-3: unhandled erasure grain ${String((x as { kind?: unknown }).kind)}`);
}

/**
 * A pre-flight read non-zero inside the transaction: nothing was erased. Fixed text, no id. At the
 * workout and item grains it names the half that refused (R3c-0): `foreign` when any other
 * household's row is there, whatever the household's own rows, and `count` is that half's; never
 * whose row. At the other grains `half` is `null` and the text is as before.
 */
export class ErasurePreflightRefused extends Error {
  constructor(
    readonly check: PreflightCheck | ProgramPreflightCheck | ItemPreflightCheck,
    readonly count: number,
    readonly half: PreflightHalf | null = null,
  ) {
    super(
      half === null
        ? `erasure refused: pre-flight (${check}) found ${count} row(s); nothing was erased`
        : `erasure refused: pre-flight (${check}, ${half}) found ${count} row(s); nothing was erased`,
    );
    this.name = 'ErasurePreflightRefused';
  }
}

/** No household row matches the scope (already erased, or never there). Fixed text, no id. */
export class ErasureTargetNotFound extends Error {
  constructor() {
    super('erasure target not found: no household row matches; nothing was erased');
    this.name = 'ErasureTargetNotFound';
  }
}

/**
 * At athlete grain, no profile of the scope's household has the `public_id` (already erased, moved,
 * mistyped, or another household's athlete). Fixed text, no id.
 */
export class ErasureAthleteNotInHousehold extends Error {
  constructor() {
    super('erasure target not found: the athlete is not in this household; nothing was erased');
    this.name = 'ErasureAthleteNotInHousehold';
  }
}

/**
 * At program grain, the list does not name only this household's template programs, each once
 * (R3b-2): an empty list, a repeated id (case folded), or ids that do not resolve (another
 * household's program, a `legacy` block, already removed, or mistyped). Positions only, 1-based,
 * never an id; the text says "2 of 3".
 */
export class ErasureProgramNotInHousehold extends Error {
  constructor(
    /** How many ids the list held. */
    readonly listed: number,
    /** The positions that did not resolve. */
    readonly unresolved: readonly number[],
    /** The positions that repeat an id listed earlier. */
    readonly duplicates: readonly number[] = [],
  ) {
    super(
      listed === 0
        ? 'erasure target not found: no program was listed; nothing was erased'
        : duplicates.length > 0
          ? `erasure refused: the program list repeats position(s) ${duplicates.join(', ')}; nothing was erased`
          : `erasure target not found: ${unresolved.length} of ${listed} program(s) (position(s) ${unresolved.join(', ')}) are not this household's; nothing was erased`,
    );
    this.name = 'ErasureProgramNotInHousehold';
  }
}

/**
 * At workout grain (R3c-1), no workout of this household's TEMPLATE programs has the `public_id`: a
 * legacy program's workout, another household's, already removed, or mistyped. Fixed text, no id.
 */
export class ErasureWorkoutNotInHousehold extends Error {
  constructor() {
    super(
      "erasure target not found: the workout is not in this household's programs; nothing was erased",
    );
    this.name = 'ErasureWorkoutNotInHousehold';
  }
}

/**
 * At item grain (R3c-2), no movement OF this household has the `public_id`: a shared-catalog item
 * (`household_id IS NULL`), another household's, already removed, or mistyped. Fixed text, no id.
 */
export class ErasureItemNotInHousehold extends Error {
  constructor() {
    super("erasure target not found: the item is not this household's own; nothing was erased");
    this.name = 'ErasureItemNotInHousehold';
  }
}

/** A `DELETE`'s `RETURNING` length differed from its pre-delete count. */
export class ErasureCountMismatch extends Error {
  constructor(
    readonly table: string,
    readonly expected: number,
    readonly actual: number,
  ) {
    super(
      `erasure aborted: ${table} expected ${expected} row(s), got ${actual}; nothing was erased`,
    );
    this.name = 'ErasureCountMismatch';
  }
}

/**
 * A `DELETE` returned a row that is not the grain's: its `household_id` is not the erased
 * household's, or, at athlete grain, its owner (its `profile_id`, or its parent's) is not the
 * athlete, or, at program grain, its block is not a listed program, or, at workout or item grain, its
 * workout or movement is not the target. `owner` names which, in the text.
 */
export class ErasureForeignRow extends Error {
  constructor(
    readonly table: string,
    readonly owner: 'household' | 'athlete' | 'program' | 'workout' | 'item' = 'household',
  ) {
    super(`erasure aborted: a deleted ${table} row was not the ${owner}'s; nothing was erased`);
    this.name = 'ErasureForeignRow';
  }
}

type ReportBase = {
  readonly applied: boolean;
  /** Walk order. Rows that would be erased (dry run) or that were (apply). */
  readonly counts: readonly { readonly table: string; readonly rows: number }[];
  readonly total: number;
  /**
   * Under `apply`: `now()`, which is the start of the ENCLOSING transaction (the caller's, inside
   * one), and the WAL position read at the core's first statement. Either is a valid restore point:
   * nothing of the erasure is written before them.
   */
  readonly restorePoint: { readonly at: string; readonly walLsn: string } | null;
};

export type HouseholdErasureReport = ReportBase & {
  readonly grain: HouseholdGrain['kind'];
  readonly preflights: Readonly<Record<PreflightCheck, number>>;
  /**
   * 🔴 Personal identifiers (Clerk user ids): for `erase-household`'s `PERSONAL` heading only. One
   * entry per membership row, so an id hidden here and live here appears twice. `liveElsewhere` is
   * as of the transaction, not a lock; 2b-ii's `erasure-account-recheck` re-reads it immediately
   * before any Clerk deletion.
   */
  readonly members: readonly {
    readonly clerkUserId: string;
    /** The membership here is soft-deleted as of this run (its `deleted_at`, which is not reported). */
    readonly hidden: boolean;
    readonly liveElsewhere: boolean;
  }[];
};

export type AthleteErasureReport = ReportBase & {
  readonly grain: AthleteGrain['kind'];
  readonly preflights: Readonly<Record<AthletePreflightCheck, number>>;
  /** Always empty: the athlete grain reads and deletes no membership. */
  readonly members: readonly [];
  /**
   * The household's programs only this athlete was ever on, by `public_id`, sorted
   * (`blocksOnlyThisAthleteWasOn`): ids only, never a name. Read under P's locks and before the
   * walk, which deletes the assignments the read depends on.
   */
  readonly blocks: readonly string[];
  /**
   * The `public_id`s among `blocks` the program grain could remove (`removableAfter`, R3b-2): no row
   * of anyone but this athlete, and no copy in another household, refers to them. Read in the same
   * place as `blocks`, before the walk, **on the dry run only**: `null` under `apply`, so the
   * erasure's transaction makes no read it has no use for. For the operator (`PRIV-3` 3b-ii); never
   * ledgered, and never the removal's list (the household's "remove" answers are).
   */
  readonly removable: readonly string[] | null;
};

export type ProgramErasureReport = ReportBase & {
  readonly grain: ProgramsGrain['kind'];
  readonly preflights: Readonly<Record<ProgramPreflightCheck, number>>;
  /** Always empty: the program grain reads and deletes no membership. */
  readonly members: readonly [];
  /**
   * The `public_id`s of the household's workouts OUTSIDE the list that were copied from a listed
   * program's workout, sorted (R3b-2): kept, their link cleared by the `SET NULL` key. Read before
   * the walk, which clears the link the read depends on.
   */
  readonly copiesKept: readonly string[];
};

export type WorkoutErasureReport = ReportBase & {
  readonly grain: WorkoutGrain['kind'];
  /** Each check's rows, both halves together: zero is the only state the core removes from. */
  readonly preflights: Readonly<Record<WorkoutPreflightCheck, number>>;
  /** Each check's rows by half (R3c-0): the household's own, and any other household's. */
  readonly halves: Readonly<Record<WorkoutPreflightCheck, Halves<number>>>;
  /** Always empty: the workout grain reads and deletes no membership. */
  readonly members: readonly [];
  /**
   * The `public_id`s of the household's workouts copied from W, in any of its programs (W's own
   * included), sorted: kept, their link cleared by the `SET NULL` key, their program name left
   * (R3c-1). Read before the walk, which clears the link the read depends on.
   */
  readonly copiesKept: readonly string[];
  /**
   * Who loses a slot from their week (V3): the athletes with an OPEN assignment to W's program (live,
   * no last day), by `profiles.kind`, counted as output, never as a permission. For the dry run's
   * `on the program: n (adult a, child c)`.
   */
  readonly onProgram: { readonly athletes: number; readonly adult: number; readonly child: number };
  /**
   * Those open assignments' `public_id`s, sorted, read after the block lock (under `apply`), which
   * `putOn` and `takeOff` wait at: `remove-workout`'s digest covers them (R3c-3), so an athlete put on
   * between the dry run and the apply refuses as a change. No check refuses on them. The household's
   * own athletes only: another household's athlete assigned to the program refuses as
   * `assignments`' foreign half instead (`workoutRefsRows`). Digest input only: never printed and
   * never ledgered as a list; the count (`onProgram`) is what is shown.
   */
  readonly assignments: readonly string[];
};

export type ItemErasureReport = ReportBase & {
  readonly grain: ItemGrain['kind'];
  /** Each check's rows, both halves together: zero is the only state the core removes from. */
  readonly preflights: Readonly<Record<ItemPreflightCheck, number>>;
  /** Each check's rows by half (R3c-0): the household's own, and any other household's. */
  readonly halves: Readonly<Record<ItemPreflightCheck, Halves<number>>>;
  /** Always empty: the item grain reads and deletes no membership. */
  readonly members: readonly [];
  /**
   * The `public_id`s of the workout items the walk deletes with M, sorted: M's prescriptions on the
   * household's programs, by the walk's own `rowsFor` (every one hidden, since a live one refuses).
   * Read after the locks (under `apply`): `remove-item`'s digest covers them (R3c-3), so a card
   * naming M added or removed since the dry run refuses as a change. Digest input only: never printed
   * and never ledgered as a list; its count is what is shown.
   */
  readonly prescriptions: readonly string[];
};

export type ErasureReport =
  | HouseholdErasureReport
  | AthleteErasureReport
  | ProgramErasureReport
  | WorkoutErasureReport
  | ItemErasureReport;

type GraphTable = PgTable & { id: PgColumn };

/**
 * Every graph table that is the parent of a foreign key, from drizzle's own FK config (so it is
 * derived, never a hand list). `db:verify` holds it against `pg_constraint`.
 */
export const PARENT_TABLES: readonly GraphTable[] = HOUSEHOLD_GRAPH.map((g) => g.table).filter(
  (t) =>
    HOUSEHOLD_GRAPH.some((child) =>
      getTableConfig(child.table).foreignKeys.some((fk) => fk.reference().foreignTable === t),
    ),
);

const FIRST: readonly GraphTable[] = [schema.programBlocks, schema.profiles];

/**
 * 🔴 The order the core locks in (see the module doc): `program_blocks`, `profiles`, the household
 * row, `program_blocks` and `profiles` again, then every other parent, parent before child.
 */
export const LOCK_ORDER: readonly GraphTable[] = [
  ...FIRST,
  schema.households,
  ...FIRST,
  ...[...PARENT_TABLES].reverse().filter((t) => !FIRST.includes(t) && t !== schema.households),
];

/**
 * 🔴 The order the core locks in at athlete grain: `LOCK_ORDER`'s athlete-grain tables, once each,
 * so P's `profiles` row first and no household-grain row (no block, no household row).
 */
export const ATHLETE_LOCK_ORDER: readonly GraphTable[] = LOCK_ORDER.filter(
  (t, i) => isAthleteGrain(graphTableName(t)) && LOCK_ORDER.indexOf(t) === i,
);

/**
 * 🔴 The order the core locks in at program grain (R3b-4): `LOCK_ORDER`'s program-grain tables, once
 * each, so the listed `program_blocks` rows, then their `workouts`, then their `prescriptions`. No
 * profile and no household row. `db:verify` holds it to the parents R3b-8 derives from the catalog.
 */
export const PROGRAM_LOCK_ORDER: readonly GraphTable[] = LOCK_ORDER.filter(
  (t, i) => isProgramGrain(graphTableName(t)) && LOCK_ORDER.indexOf(t) === i,
);

async function countRows(exec: Executor, t: GraphTable, where: SQL): Promise<number> {
  return countOf(exec, sql`SELECT 1 FROM ${t} WHERE ${where}`);
}

/** Whether the household row is there. Hidden or live: a hidden household is still erased. */
async function householdExists(exec: Executor, scope: OwnerScope): Promise<boolean> {
  return (await countRows(exec, schema.households, householdRowsOf(schema.households, scope))) > 0;
}

/**
 * The household's memberships, hidden ones too, and whether each account holds a LIVE membership
 * (`isLiveMembership`: member row and household both live, the resolver's own rule) elsewhere.
 */
async function members(exec: Executor, scope: OwnerScope): Promise<ErasureReport['members']> {
  const hm = schema.householdMembers;
  const theirs = householdIdsOf(hm, scope)(sql`${hm.id}`);
  const rows = await exec
    .select({ clerkUserId: hm.clerkUserId, deletedAt: hm.deletedAt })
    .from(hm)
    .where(theirs)
    .orderBy(hm.id);
  if (rows.length === 0) return [];
  const elsewhere = new Set(
    (
      await exec
        .select({ clerkUserId: hm.clerkUserId })
        .from(hm)
        .innerJoin(schema.households, sql`${schema.households.id} = ${hm.householdId}`)
        .where(
          and(
            inArray(
              hm.clerkUserId,
              rows.map((r) => r.clerkUserId),
            ),
            isLiveMembership(),
            not(theirs),
          ),
        )
    ).map((r) => r.clerkUserId),
  );
  return rows.map((r) => ({
    clerkUserId: r.clerkUserId,
    hidden: r.deletedAt !== null,
    liveElsewhere: elsewhere.has(r.clerkUserId),
  }));
}

/**
 * The resolved target, tagged by grain (R3b-2): household; the athlete P by internal id, read inside
 * the scope; the listed programs' internal block ids, ascending; the workout W and its block B; or
 * the household's movement M (R3c-1, R3c-2). Every site that differs by grain
 * switches on `kind` with an `assertNever` default, so a grain a site forgets does not compile.
 */
type Target =
  | { readonly kind: 'household' }
  | { readonly kind: 'athlete'; readonly id: number }
  | { readonly kind: 'programs'; readonly blockIds: readonly number[] }
  | ({ readonly kind: 'workout' } & WorkoutRef)
  | { readonly kind: 'item'; readonly id: number };

/**
 * One table a grain locks (R3c-1, C1/D5): the rows `rowsFor` gives the grain's walk, or, with
 * `lockOnly`, rows of a table the grain never walks (`walkOf` cannot reach it), read by `rowsFor`'s
 * lock statement through the same function. The argument is the grain's target.
 */
type LockScope = { readonly table: GraphTable; readonly lockOnly?: (target: never) => SQL };

/**
 * 🔴 **What each grain locks, in order** (R3c-1, R3c-2): the household, athlete and program grains'
 * lock orders as they were, and for the two narrower grains the block first through a lock-only scope,
 * then the target's parent rows:
 *
 * - workout: `program_blocks` (`id = B`), `workouts` (W), `prescriptions` (W's);
 * - item: `program_blocks` (the household's blocks holding M's prescriptions), `movements` (M),
 *   `prescriptions` (M's, on the household's programs).
 *
 * Each `FOR UPDATE`, in id order, ANDed with the table's household form as every `rowsFor` scope is.
 * `db:verify` holds each new grain's list to `['program_blocks', …the grain's parent tables]` (R3c-8).
 */
export const LOCK_SCOPES = {
  household: LOCK_ORDER.map((table) => ({ table })),
  athlete: ATHLETE_LOCK_ORDER.map((table) => ({ table })),
  programs: PROGRAM_LOCK_ORDER.map((table) => ({ table })),
  workout: [
    {
      table: schema.programBlocks,
      lockOnly: (w: WorkoutRef) => sql`${schema.programBlocks.id} = ${w.blockId}`,
    },
    { table: schema.workouts },
    { table: schema.prescriptions },
  ],
  item: [
    {
      table: schema.programBlocks,
      lockOnly: (m: number) =>
        sql`${schema.programBlocks.id} IN (SELECT block_id FROM prescriptions WHERE movement_id = ${m})`,
    },
    { table: schema.movements },
    { table: schema.prescriptions },
  ],
} as const satisfies Record<ErasureGrain['kind'], readonly LockScope[]>;

/** The workout grain's lock order: `LOCK_SCOPES.workout`'s tables. */
export const WORKOUT_LOCK_ORDER: readonly GraphTable[] = LOCK_SCOPES.workout.map((l) => l.table);
/** The item grain's lock order: `LOCK_SCOPES.item`'s tables. */
export const ITEM_LOCK_ORDER: readonly GraphTable[] = LOCK_SCOPES.item.map((l) => l.table);

/** The graph's entry for a table, found by name (the walk at the narrower grains is by name). */
function graphEntryNamed(name: string): (typeof HOUSEHOLD_GRAPH)[number] {
  const g = HOUSEHOLD_GRAPH.find((x) => graphTableName(x.table) === name);
  if (!g) throw new Error(`PRIV-3: ${name} is not in HOUSEHOLD_GRAPH`);
  return g;
}

/** `ATHLETE_GRAPH`'s scope for a table. Throws for a table that is not athlete grain. */
function athleteScopeOf(t: GraphTable): (p: number) => SQL {
  const a = ATHLETE_GRAPH.find((x) => x.table === graphTableName(t));
  if (!a) throw new Error(`PRIV-3: ${graphTableName(t)} is not athlete grain`);
  return a.scope;
}

/** `PROGRAM_GRAPH`'s scope for a table. Throws for a table that is not program grain. */
function programScopeOf(t: GraphTable): (blocks: readonly number[]) => SQL {
  const a = PROGRAM_GRAPH.find((x) => x.table === graphTableName(t));
  if (!a) throw new Error(`PRIV-3: ${graphTableName(t)} is not program grain`);
  return a.scope;
}

/**
 * `WORKOUT_GRAPH`'s scope for a table, or the workout grain's lock-only scope for it (the block).
 * Throws for any other table.
 */
function workoutScopeOf(t: GraphTable): (w: WorkoutRef) => SQL {
  const a = WORKOUT_GRAPH.find((x) => x.table === graphTableName(t));
  if (a) return a.scope;
  const l = LOCK_SCOPES.workout.find((x) => x.table === t);
  if (l && 'lockOnly' in l) return l.lockOnly;
  throw new Error(`PRIV-3: ${graphTableName(t)} is not workout grain`);
}

/**
 * `ITEM_GRAPH`'s scope for a table, or the item grain's lock-only scope for it (the blocks). Throws
 * for any other table.
 */
function itemScopeOf(t: GraphTable): (m: number, s: OwnerScope) => SQL {
  const a = ITEM_GRAPH.find((x) => x.table === graphTableName(t));
  if (a) return a.scope;
  const l = LOCK_SCOPES.item.find((x) => x.table === t);
  if (l && 'lockOnly' in l) return l.lockOnly;
  throw new Error(`PRIV-3: ${graphTableName(t)} is not item grain`);
}

/**
 * The rows of one graph table the core locks, counts AND deletes: one function for all three, so the
 * delete can never take rows the count did not (and mutation 288 can widen both at once, leaving only
 * the owner checks to refuse). At the narrower grains: the household's rows AND the table's athlete,
 * program, workout or item scope (at the last two, a lock-only scope for the block, R3c-1).
 */
function rowsFor(t: GraphTable, scope: OwnerScope, target: Target): SQL {
  const household = householdRowsOf(t, scope);
  switch (target.kind) {
    case 'workout':
      return sql`(${household}) AND (${workoutScopeOf(t)(target)})`;
    case 'item':
      return sql`(${household}) AND (${itemScopeOf(t)(target.id, scope)})`;
    case 'household':
      return household;
    case 'athlete':
      return sql`(${household}) AND (${athleteScopeOf(t)(target.id)})`;
    case 'programs':
      return sql`(${household}) AND (${programScopeOf(t)(target.blockIds)})`;
    default:
      return assertNever(target);
  }
}

/** The tables the grain walks, child before parent. */
function walkOf(target: Target): readonly (typeof HOUSEHOLD_GRAPH)[number][] {
  switch (target.kind) {
    case 'household':
      return HOUSEHOLD_GRAPH;
    case 'athlete':
      return ATHLETE_GRAPH.map((a) => graphEntryNamed(a.table));
    case 'programs':
      return PROGRAM_GRAPH.map((a) => graphEntryNamed(a.table));
    case 'workout':
      return WORKOUT_GRAPH.map((a) => graphEntryNamed(a.table));
    case 'item':
      return ITEM_GRAPH.map((a) => graphEntryNamed(a.table));
    default:
      return assertNever(target);
  }
}

/** The grain's lock order. */
function lockOrderOf(target: Target): readonly GraphTable[] {
  switch (target.kind) {
    case 'household':
      return LOCK_ORDER;
    case 'athlete':
      return ATHLETE_LOCK_ORDER;
    case 'programs':
      return PROGRAM_LOCK_ORDER;
    case 'workout':
      return WORKOUT_LOCK_ORDER;
    case 'item':
      return ITEM_LOCK_ORDER;
    default:
      return assertNever(target);
  }
}

/** The grain's checks, in the order they refuse: the refusal loop iterates this list. */
function checksOf(
  target: Target,
): readonly (PreflightCheck | ProgramPreflightCheck | ItemPreflightCheck)[] {
  switch (target.kind) {
    case 'workout':
      return WORKOUT_PREFLIGHT_CHECKS;
    case 'item':
      return ITEM_PREFLIGHT_CHECKS;
    case 'household':
      return PREFLIGHT_CHECKS;
    case 'athlete':
      return ATHLETE_PREFLIGHT_CHECKS;
    case 'programs':
      return PROGRAM_PREFLIGHT_CHECKS;
    default:
      return assertNever(target);
  }
}

/** The condition "this block id is one of the listed programs". Never built from an empty list. */
const blocksIn =
  (blockIds: readonly number[]): IdIn =>
  (id) =>
    sql`${id} IN ${blockList(blockIds)}`;

/**
 * The listed programs, inside the scope (`templateBlockIn`: this household's, `kind = template`,
 * live or hidden), all or nothing (R3b-2). An empty list, a repeated id (case folded: `public_id` is
 * a `uuid`), or any id that does not resolve refuses with `ErasureProgramNotInHousehold`, by
 * position. A malformed id never reaches the query: it is simply one that does not resolve.
 */
async function programsOf(
  exec: Executor,
  scope: OwnerScope,
  listed: readonly string[],
): Promise<Target> {
  if (listed.length === 0) throw new ErasureProgramNotInHousehold(0, []);
  const folded = listed.map((id) => id.trim().toLowerCase());
  const duplicates = folded.flatMap((id, i) => (folded.indexOf(id) < i ? [i + 1] : []));
  if (duplicates.length > 0) {
    throw new ErasureProgramNotInHousehold(listed.length, [], duplicates);
  }
  const wellFormed = folded.filter((id) => uuidSchema.safeParse(id).success);
  const b = schema.programBlocks;
  const rows =
    wellFormed.length === 0
      ? []
      : await exec
          .select({ id: b.id, publicId: b.publicId })
          .from(b)
          .where(and(templateBlockIn(scope), inArray(b.publicId, wellFormed)));
  const found = new Map(rows.map((r) => [String(r.publicId).toLowerCase(), Number(r.id)]));
  const unresolved = folded.flatMap((id, i) => (found.has(id) ? [] : [i + 1]));
  if (unresolved.length > 0) {
    throw new ErasureProgramNotInHousehold(listed.length, unresolved);
  }
  return { kind: 'programs', blockIds: [...found.values()].sort((x, y) => x - y) };
}

/**
 * The one workout, inside the scope (R3c-1): `workouts` joined to its block, the block this
 * household's TEMPLATE program (`templateBlockIn`, live or hidden), the workout live or hidden. No row
 * is `ErasureWorkoutNotInHousehold`: a legacy program's workout, another household's, or a mistyped
 * id. A malformed id never reaches the query (its text would be in the database error).
 */
async function workoutOf(exec: Executor, scope: OwnerScope, publicId: string): Promise<Target> {
  const id = publicId.trim().toLowerCase();
  if (!uuidSchema.safeParse(id).success) throw new ErasureWorkoutNotInHousehold();
  const w = schema.workouts;
  const [row] = await exec
    .select({ id: w.id, blockId: w.blockId })
    .from(w)
    .innerJoin(schema.programBlocks, sql`${schema.programBlocks.id} = ${w.blockId}`)
    .where(and(sql`${w.publicId} = ${id}`, templateBlockIn(scope)));
  if (!row) throw new ErasureWorkoutNotInHousehold();
  return { kind: 'workout', id: Number(row.id), blockId: Number(row.blockId) };
}

/**
 * The one typed item, inside the scope (R3c-2): a `movements` row with this `public_id` AND this
 * household's `household_id` (the graph's own predicate, `movementInHousehold`), so a shared-catalog row (`household_id IS
 * NULL`) is never the target. Live or hidden. No row is `ErasureItemNotInHousehold`; a malformed id
 * never reaches the query.
 */
async function itemOf(exec: Executor, scope: OwnerScope, publicId: string): Promise<Target> {
  const id = publicId.trim().toLowerCase();
  if (!uuidSchema.safeParse(id).success) throw new ErasureItemNotInHousehold();
  const m = schema.movements;
  const [row] = await exec
    .select({ id: m.id })
    .from(m)
    .where(and(sql`${m.publicId} = ${id}`, householdRowsOf(m, scope)));
  if (!row) throw new ErasureItemNotInHousehold();
  return { kind: 'item', id: Number(row.id) };
}

/**
 * The target the grain names, resolved inside the scope: at athlete grain the profile
 * (`athleteInHousehold`: live or hidden, never another household's), or
 * `ErasureAthleteNotInHousehold`; at program grain `programsOf`; at workout and item grain
 * `workoutOf` and `itemOf`.
 */
async function targetOf(exec: Executor, scope: OwnerScope, grain: ErasureGrain): Promise<Target> {
  switch (grain.kind) {
    case 'household':
      return { kind: 'household' };
    case 'athlete': {
      const [row] = await exec
        .select({ id: schema.profiles.id })
        .from(schema.profiles)
        .where(athleteInHousehold(grain.profilePublicId, scope));
      if (!row) throw new ErasureAthleteNotInHousehold();
      return { kind: 'athlete', id: Number(row.id) };
    }
    case 'programs':
      return programsOf(exec, scope, grain.blockPublicIds);
    case 'workout':
      return workoutOf(exec, scope, grain.workoutPublicId);
    case 'item':
      return itemOf(exec, scope, grain.movementPublicId);
    default:
      return assertNever(grain);
  }
}

/** Whether a resolve after the lock found the same rows as the one before it. */
function sameTarget(x: Target, y: Target): boolean {
  switch (x.kind) {
    case 'household':
      return y.kind === 'household';
    case 'athlete':
      return y.kind === 'athlete' && y.id === x.id;
    case 'programs':
      return y.kind === 'programs' && y.blockIds.join(',') === x.blockIds.join(',');
    case 'workout':
      return y.kind === 'workout' && y.id === x.id && y.blockId === x.blockId;
    case 'item':
      return y.kind === 'item' && y.id === x.id;
    default:
      return assertNever(x);
  }
}

/** The refusal for a target that resolved to other rows after the lock than before it. */
function targetMoved(grain: ErasureGrain): Error {
  switch (grain.kind) {
    case 'household':
      // The household target is fixed: `sameTarget` never fails for it.
      return new ErasureTargetNotFound();
    case 'athlete':
      return new ErasureAthleteNotInHousehold();
    case 'programs':
      return new ErasureProgramNotInHousehold(
        grain.blockPublicIds.length,
        grain.blockPublicIds.map((_, i) => i + 1),
      );
    case 'workout':
      return new ErasureWorkoutNotInHousehold();
    case 'item':
      return new ErasureItemNotInHousehold();
    default:
      return assertNever(grain);
  }
}

/**
 * The household's workouts OUTSIDE the listed programs that were copied from a listed program's
 * workout, by `public_id`, sorted: the copies the removal keeps, their link cleared (R3b-3).
 */
async function copiesKeptOf(
  exec: Executor,
  scope: OwnerScope,
  blockIds: readonly number[],
): Promise<string[]> {
  const listed = blocksIn(blockIds);
  const households = householdIdsOf(schema.programBlocks, scope);
  return rowsOf<{ id: string }>(
    await exec.execute(sql`
      SELECT c.public_id AS id FROM workouts c
        JOIN workouts src ON src.id = c.copied_from_workout_id
       WHERE ${listed(sql`src.block_id`)} AND NOT ${listed(sql`c.block_id`)}
         AND ${households(sql`c.block_id`)}`),
  )
    .map((r) => String(r.id))
    .sort();
}

/**
 * The household's workouts copied from W, by `public_id`, sorted (R3c-1): the copies the removal
 * keeps, their link cleared. In any of the household's programs, W's own included (a copy inside the
 * same program is a copy too); a copy in another household is the `copies` check's, a refusal.
 */
async function workoutCopiesKeptOf(
  exec: Executor,
  scope: OwnerScope,
  workout: WorkoutRef,
): Promise<string[]> {
  const households = householdIdsOf(schema.programBlocks, scope);
  return rowsOf<{ id: string }>(
    await exec.execute(sql`
      SELECT c.public_id AS id FROM workouts c
       WHERE c.copied_from_workout_id = ${workout.id} AND ${households(sql`c.block_id`)}`),
  )
    .map((r) => String(r.id))
    .sort();
}

/**
 * The `public_id`s of the prescriptions the grain's walk takes, sorted: `rowsFor`, the one predicate
 * the lock, the count and the delete read, so the digest covers exactly the rows deleted.
 */
async function prescriptionIdsOf(
  exec: Executor,
  scope: OwnerScope,
  target: Target,
): Promise<string[]> {
  const t = schema.prescriptions;
  return rowsOf<{ id: string }>(
    await exec.execute(
      sql`SELECT ${t.publicId}::text AS id FROM ${t} WHERE ${rowsFor(t, scope, target)}`,
    ),
  )
    .map((r) => String(r.id))
    .sort();
}

/** A check's rows by half, counted; and both halves together, the report's `preflights`. */
function countHalves<C extends string>(
  checks: readonly C[],
  rows: Readonly<Record<C, Halves<readonly number[]>>>,
): { halves: Record<C, Halves<number>>; preflights: Record<C, number> } {
  const halves = Object.fromEntries(
    checks.map((c) => [c, { own: rows[c].own.length, foreign: rows[c].foreign.length }]),
  ) as Record<C, Halves<number>>;
  const preflights = Object.fromEntries(
    checks.map((c) => [c, halves[c].own + halves[c].foreign]),
  ) as Record<C, number>;
  return { halves, preflights };
}

/** What a grain's report holds besides the counts (`ReportBase`). */
type GrainPart =
  | Omit<HouseholdErasureReport, keyof ReportBase>
  | Omit<AthleteErasureReport, keyof ReportBase>
  | Omit<ProgramErasureReport, keyof ReportBase>
  | Omit<WorkoutErasureReport, keyof ReportBase>
  | Omit<ItemErasureReport, keyof ReportBase>;

/**
 * At the grains that count halves (workout, item; R3c-0), the refusal a non-zero check gets: the
 * first check with a FOREIGN row, across every check of the grain, else the first with an own row,
 * each naming its half and that half's count. So a household is never told who while another
 * family's row is there. `null` at the other grains, or when no half is non-zero (the caller then
 * refuses without a half: a report whose halves disagree with its totals still refuses).
 */
function halfRefused(
  part: GrainPart,
  checks: readonly (PreflightCheck | ProgramPreflightCheck | ItemPreflightCheck)[],
): ErasurePreflightRefused | null {
  if (!('halves' in part)) return null;
  const halves: Readonly<Partial<Record<string, Halves<number>>>> = part.halves;
  for (const half of PREFLIGHT_HALVES) {
    for (const check of checks) {
      const n = halves[check]?.[half] ?? 0;
      if (n !== 0) return new ErasurePreflightRefused(check, n, half);
    }
  }
  return null;
}

/** The counts of the grain's walk, then its checks and the reads its report carries. */
async function measure(exec: Executor, scope: OwnerScope, target: Target, apply: boolean) {
  const counts: { table: string; rows: number }[] = [];
  for (const g of walkOf(target)) {
    counts.push({
      table: graphTableName(g.table),
      rows: await countRows(exec, g.table, rowsFor(g.table, scope, target)),
    });
  }
  return { counts, part: await grainPartOf(exec, scope, target, apply) };
}

async function grainPartOf(
  exec: Executor,
  scope: OwnerScope,
  target: Target,
  apply: boolean,
): Promise<GrainPart> {
  switch (target.kind) {
    case 'household':
      return {
        grain: 'household',
        preflights: await householdPreflights(exec, scope),
        members: await members(exec, scope),
      };
    case 'athlete': {
      const athlete: IdIn = (id) => sql`${id} = ${target.id}`;
      const rows = await athletePreflightRows(exec, athlete);
      const blocks = await blocksOnlyThisAthleteWasOn(exec, scope, athlete);
      return {
        grain: 'athlete',
        preflights: Object.fromEntries(
          ATHLETE_PREFLIGHT_CHECKS.map((c) => [c, rows[c].length]),
        ) as Record<AthletePreflightCheck, number>,
        members: [],
        blocks,
        removable: apply ? null : await removableAfter(exec, scope, blocks, athlete),
      };
    }
    case 'programs': {
      const rows = await programRefsRows(exec, { blocks: blocksIn(target.blockIds) }, null);
      return {
        grain: 'programs',
        preflights: Object.fromEntries(
          PROGRAM_PREFLIGHT_CHECKS.map((c) => [c, rows[c].length]),
        ) as Record<ProgramPreflightCheck, number>,
        members: [],
        copiesKept: await copiesKeptOf(exec, scope, target.blockIds),
      };
    }
    case 'workout': {
      const { halves, preflights } = countHalves(
        WORKOUT_PREFLIGHT_CHECKS,
        await workoutRefsRows(exec, scope, target),
      );
      return {
        grain: 'workout',
        preflights,
        halves,
        members: [],
        copiesKept: await workoutCopiesKeptOf(exec, scope, target),
        ...(await openAssignmentsOn(exec, scope, target.blockId)),
      };
    }
    case 'item': {
      const { halves, preflights } = countHalves(
        ITEM_PREFLIGHT_CHECKS,
        await itemRefsRows(exec, scope, target.id),
      );
      return {
        grain: 'item',
        preflights,
        halves,
        members: [],
        prescriptions: await prescriptionIdsOf(exec, scope, target),
      };
    }
    default:
      return assertNever(target);
  }
}

const totalOf = (counts: readonly { rows: number }[]) => counts.reduce((n, c) => n + c.rows, 0);

/**
 * The column that names a row's household, where the table has one: `households` (its id),
 * `household_members`, `profiles`, `program_blocks` and `movements`. Every other graph table reaches
 * the household only through one of those parents, so it has no column to check: a widened predicate
 * there is caught by the parents' foreign keys or by `db:verify`'s end-state proofs, not here.
 */
function householdColumn(t: GraphTable): PgColumn | null {
  if (t === schema.households) return schema.households.id;
  return 'householdId' in t ? (t.householdId as PgColumn) : null;
}

/**
 * At athlete grain, the profile a deleted row belongs to, read in its `RETURNING`: its own
 * `profile_id`; for `profiles`, its `id`; for the four tables with no `profile_id`, the owner of
 * its parent, which still exists because the walk deletes child before parent. Every row a walk
 * deletes must return P, so a scope widened to a sibling's rows inside H refuses here.
 */
const ATHLETE_OWNER = {
  entry_set_quantities: sql`(SELECT e.profile_id FROM entry_sets es JOIN entries e ON e.id = es.entry_id WHERE es.id = ${schema.entrySetQuantities.entrySetId})`,
  entry_sets: sql`(SELECT e.profile_id FROM entries e WHERE e.id = ${schema.entrySets.entryId})`,
  entries: sql`${schema.entries.profileId}`,
  supersets: sql`(SELECT s.profile_id FROM sessions s WHERE s.id = ${schema.supersets.sessionId})`,
  sessions: sql`${schema.sessions.profileId}`,
  day_readiness: sql`${schema.dayReadiness.profileId}`,
  ramp_targets: sql`${schema.rampTargets.profileId}`,
  workout_moves: sql`${schema.workoutMoves.profileId}`,
  prescription_targets: sql`${schema.prescriptionTargets.profileId}`,
  program_assignment_weekdays: sql`(SELECT a.profile_id FROM program_assignments a WHERE a.id = ${schema.programAssignmentWeekdays.assignmentId})`,
  program_assignments: sql`${schema.programAssignments.profileId}`,
  profiles: sql`${schema.profiles.id}`,
} as const satisfies Record<(typeof ATHLETE_GRAPH)[number]['table'], SQL>;

/**
 * At workout grain (R3c-1), the workout a deleted row belongs to, read in its `RETURNING`: its own
 * `workout_id`; for `workouts`, its `id`; for `prescription_quantities`, its prescription's workout,
 * which still exists because the walk deletes child before parent. Every row must return W, so a
 * scope widened to a sibling workout of the program refuses here.
 */
const WORKOUT_OWNER = {
  prescription_quantities: sql`(SELECT x.workout_id FROM prescriptions x WHERE x.id = ${schema.prescriptionQuantities.prescriptionId})`,
  prescriptions: sql`${schema.prescriptions.workoutId}`,
  block_day_workouts: sql`${schema.blockDayWorkouts.workoutId}`,
  workouts: sql`${schema.workouts.id}`,
} as const satisfies Record<(typeof WORKOUT_GRAPH)[number]['table'], SQL>;

/**
 * At item grain (R3c-2, D4), the movement a deleted row belongs to, read in its `RETURNING`: its own
 * `movement_id`; for `movements`, its `id`; for `prescription_quantities`, its prescription's
 * movement. Every row must return M, so a scope widened to a sibling item of the household refuses
 * here.
 */
const ITEM_OWNER = {
  prescription_quantities: sql`(SELECT x.movement_id FROM prescriptions x WHERE x.id = ${schema.prescriptionQuantities.prescriptionId})`,
  prescriptions: sql`${schema.prescriptions.movementId}`,
  movement_equipment: sql`${schema.movementEquipment.movementId}`,
  movement_muscles: sql`${schema.movementMuscles.movementId}`,
  movements: sql`${schema.movements.id}`,
} as const satisfies Record<(typeof ITEM_GRAPH)[number]['table'], SQL>;

/**
 * At program grain, the program a deleted row belongs to, read in its `RETURNING`: its own
 * `block_id`; for `program_blocks`, its `id`; for `prescription_quantities`, its prescription's
 * block, which still exists because the walk deletes child before parent. Every row the walk deletes
 * must return a listed block, so a scope widened to another program of H refuses here.
 */
const PROGRAM_OWNER = {
  prescription_quantities: sql`(SELECT x.block_id FROM prescriptions x WHERE x.id = ${schema.prescriptionQuantities.prescriptionId})`,
  prescriptions: sql`${schema.prescriptions.blockId}`,
  block_day_workouts: sql`${schema.blockDayWorkouts.blockId}`,
  workouts: sql`${schema.workouts.blockId}`,
  program_blocks: sql`${schema.programBlocks.id}`,
} as const satisfies Record<(typeof PROGRAM_GRAPH)[number]['table'], SQL>;

/** The `RETURNING` expression naming a deleted row's owner at the grain (`NULL` for the household). */
function ownerOf(target: Target, t: GraphTable): SQL {
  switch (target.kind) {
    case 'household':
      return sql`NULL`;
    case 'athlete':
      return ATHLETE_OWNER[graphTableName(t) as keyof typeof ATHLETE_OWNER];
    case 'programs':
      return PROGRAM_OWNER[graphTableName(t) as keyof typeof PROGRAM_OWNER];
    case 'workout':
      return WORKOUT_OWNER[graphTableName(t) as keyof typeof WORKOUT_OWNER];
    case 'item':
      return ITEM_OWNER[graphTableName(t) as keyof typeof ITEM_OWNER];
    default:
      return assertNever(target);
  }
}

/**
 * The owner check: which deleted rows are not the grain's, by the owner `ownerOf` returned. Every row
 * at household grain (its `household_id` is checked separately); P at athlete grain; a listed block
 * at program grain; W at workout grain; M at item grain. A `NULL` owner is never the grain's.
 */
function foreignOwner(
  target: Target,
  gone: readonly { p: number | string | null }[],
): 'athlete' | 'program' | 'workout' | 'item' | null {
  switch (target.kind) {
    case 'household':
      return null;
    case 'athlete':
      return gone.some((r) => r.p === null || Number(r.p) !== target.id) ? 'athlete' : null;
    case 'programs':
      return gone.some((r) => r.p === null || !target.blockIds.includes(Number(r.p)))
        ? 'program'
        : null;
    case 'workout':
      return gone.some((r) => r.p === null || Number(r.p) !== target.id) ? 'workout' : null;
    case 'item':
      return gone.some((r) => r.p === null || Number(r.p) !== target.id) ? 'item' : null;
    default:
      return assertNever(target);
  }
}

/**
 * The exact row count a grain's named target table must return: one profile at athlete grain, every
 * listed block at program grain, one workout at workout grain, one movement at item grain; `null`
 * where the count check alone holds.
 */
function exactlyOf(target: Target, t: GraphTable): number | null {
  switch (target.kind) {
    case 'household':
      return null;
    case 'athlete':
      return t === schema.profiles ? 1 : null;
    case 'programs':
      return t === schema.programBlocks ? target.blockIds.length : null;
    case 'workout':
      return t === schema.workouts ? 1 : null;
    case 'item':
      return t === schema.movements ? 1 : null;
    default:
      return assertNever(target);
  }
}

/**
 * Erase one household, one athlete of it, a list of its programs, one workout or one typed item (or,
 * with `apply: false`, report what would be erased). See the module doc.
 */
export function eraseHousehold(
  exec: Executor,
  scope: OwnerScope,
  options: { apply: boolean; grain: HouseholdGrain },
): Promise<HouseholdErasureReport>;
export function eraseHousehold(
  exec: Executor,
  scope: OwnerScope,
  options: { apply: boolean; grain: AthleteGrain },
): Promise<AthleteErasureReport>;
export function eraseHousehold(
  exec: Executor,
  scope: OwnerScope,
  options: { apply: boolean; grain: ProgramsGrain },
): Promise<ProgramErasureReport>;
export function eraseHousehold(
  exec: Executor,
  scope: OwnerScope,
  options: { apply: boolean; grain: WorkoutGrain },
): Promise<WorkoutErasureReport>;
export function eraseHousehold(
  exec: Executor,
  scope: OwnerScope,
  options: { apply: boolean; grain: ItemGrain },
): Promise<ItemErasureReport>;
export function eraseHousehold(
  exec: Executor,
  scope: OwnerScope,
  options: { apply: boolean; grain: ErasureGrain },
): Promise<ErasureReport>;
export async function eraseHousehold(
  exec: Executor,
  scope: OwnerScope,
  { apply, grain }: { apply: boolean; grain: ErasureGrain },
): Promise<ErasureReport> {
  if (!apply) {
    if (!(await householdExists(exec, scope))) throw new ErasureTargetNotFound();
    const target = await targetOf(exec, scope, grain);
    const m = await measure(exec, scope, target, false);
    return reportOf(false, m, m.counts, null);
  }

  return exec.transaction(async (tx) => {
    await setLocalTimeouts(tx, '60s');
    const [point] = rowsOf<{ at: string; lsn: string }>(
      await tx.execute(sql`SELECT now()::text AS at, pg_current_wal_lsn()::text AS lsn`),
    );

    // 1 · Lock the grain's parent rows, in the grain's lock order, each table in id order; then
    // check the household, and resolve the target again: an athlete may have been erased or moved,
    // or a program removed, between the first resolve and its lock. A household that is gone refuses
    // as the household, in both modes, before an athlete or a program is looked for.
    if (grain.kind !== 'household' && !(await householdExists(tx, scope))) {
      throw new ErasureTargetNotFound();
    }
    const target = await targetOf(tx, scope, grain);
    for (const t of lockOrderOf(target)) {
      await tx.execute(
        sql`SELECT ${t.id} FROM ${t} WHERE ${rowsFor(t, scope, target)} ORDER BY ${t.id} FOR UPDATE`,
      );
    }
    if (!(await householdExists(tx, scope))) throw new ErasureTargetNotFound();
    if (!sameTarget(await targetOf(tx, scope, grain), target)) {
      throw targetMoved(grain);
    }
    const [{ id: householdId }] = rowsOf<{ id: number }>(
      await tx.execute(
        sql`SELECT ${schema.households.id} AS id FROM ${schema.households} WHERE ${householdRowsOf(schema.households, scope)}`,
      ),
    );

    // 2 · The pre-flights, under the locks, and the counts the deletes must match. The loop walks
    // the grain's list, so a check the report lacks refuses (-1) instead of passing.
    const m = await measure(tx, scope, target, true);
    const preflights: Readonly<Partial<Record<string, number>>> = m.part.preflights;
    for (const check of checksOf(target)) {
      if (preflights[check] !== 0)
        throw (
          halfRefused(m.part, checksOf(target)) ??
          new ErasurePreflightRefused(check, preflights[check] ?? -1)
        );
    }

    // 3 · Delete in walk order. Each RETURNING length must equal its count; every returned row that
    // names a household must name H, and at the narrower grains every returned row's owner must be
    // the grain's (a widened predicate would otherwise erase another family's row, a global movement,
    // a sibling's row or another program's, and report it as the grain's).
    const deleted: { table: string; rows: number }[] = [];
    for (const [i, g] of walkOf(target).entries()) {
      const owner = householdColumn(g.table);
      const gone = rowsOf<{ id: number; hh: number | string | null; p: number | string | null }>(
        await tx.execute(
          sql`DELETE FROM ${g.table} WHERE ${rowsFor(g.table, scope, target)} RETURNING ${g.table.id} AS id, ${owner ?? sql`NULL`} AS hh, ${ownerOf(target, g.table)} AS p`,
        ),
      );
      if (owner && gone.some((r) => r.hh === null || Number(r.hh) !== Number(householdId))) {
        throw new ErasureForeignRow(m.counts[i].table);
      }
      const foreign = foreignOwner(target, gone);
      if (foreign) throw new ErasureForeignRow(m.counts[i].table, foreign);
      if (gone.length !== m.counts[i].rows) {
        throw new ErasureCountMismatch(m.counts[i].table, m.counts[i].rows, gone.length);
      }
      const exactly = exactlyOf(target, g.table);
      if (exactly !== null && gone.length !== exactly) {
        throw new ErasureCountMismatch(m.counts[i].table, exactly, gone.length);
      }
      deleted.push({ table: m.counts[i].table, rows: gone.length });
    }

    return reportOf(true, m, deleted, { at: point.at, walLsn: point.lsn });
  });
}

/**
 * The report, typed by grain: the household's carries `members`, the athlete's `blocks`, the
 * programs' `copiesKept`, the workout's `copiesKept`, `onProgram` and `assignments`, the item's
 * `prescriptions`, and the workout's and item's `halves`.
 */
function reportOf(
  applied: boolean,
  m: Awaited<ReturnType<typeof measure>>,
  counts: readonly { table: string; rows: number }[],
  restorePoint: ErasureReport['restorePoint'],
): ErasureReport {
  return { applied, counts, total: totalOf(counts), restorePoint, ...m.part };
}
