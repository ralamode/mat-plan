import { and, inArray, not, type SQL, sql } from 'drizzle-orm';
import { getTableConfig, type PgColumn, type PgTable } from 'drizzle-orm/pg-core';

import { isLiveMembership } from '../queries/household-membership';
import * as schema from '../schema';
import type { OwnerScope } from '../scope';
import { type Executor, rowsOf, setLocalTimeouts } from '../writers/executor';
import { athleteInHousehold } from '../writers/ownership';
import {
  ATHLETE_GRAPH,
  type IdIn,
  graphTableName,
  HOUSEHOLD_GRAPH,
  householdIdsOf,
  householdRowsOf,
  isAthleteGrain,
} from './graph';
import {
  ATHLETE_PREFLIGHT_CHECKS,
  type AthletePreflightCheck,
  athletePreflightRows,
  blocksOnlyThisAthleteWasOn,
  countOf,
  householdPreflights,
  PREFLIGHT_CHECKS,
  type PreflightCheck,
} from './preflight';

/**
 * 🔴 **The household erasure core** (`PRIV-3` PR 2a; `docs/plans/priv-3-guarded-deletion.md` D3;
 * the guide is `docs/features/erasure.md`). Removes every row of one household, hidden rows
 * included, in `HOUSEHOLD_GRAPH` order, or refuses and changes nothing. **At athlete grain**
 * (`PRIV-3` PR 3-i, the plan's R3-1) it removes one athlete's rows of that household instead, in
 * `ATHLETE_GRAPH` order, and leaves the household, its programs and every other athlete as they were.
 *
 * ```text
 * eraseHousehold(exec, scope, { apply, grain })
 *   grain: HOUSEHOLD_GRAIN, or { kind: 'athlete', profilePublicId } (required: no default)
 *   dry run (apply: false): resolve the athlete (athlete grain), count every table of the walk, run
 *                           the grain's pre-flights, read the memberships (household grain) or the
 *                           programs only the athlete was on (athlete grain).
 *                           Writes nothing, takes no lock, opens no transaction.
 *   apply:  exec.transaction(tx =>
 *             setLocalTimeouts(tx, '60s')                       (lock 5s, statement 60s)
 *             now(), pg_current_wal_lsn()                       (the restore point, reported)
 *             resolve the athlete P (athlete grain), or ErasureAthleteNotInHousehold
 *             SELECT … FOR UPDATE on the grain's rows of every parent table, in the grain's lock
 *               order, id order (household: LOCK_ORDER; athlete: ATHLETE_LOCK_ORDER, P's row first)
 *             the household row exists, or ErasureTargetNotFound
 *             P resolves again, to the same row, or ErasureAthleteNotInHousehold
 *             the grain's pre-flights, each zero, or ErasurePreflightRefused { check }
 *             count every table of the walk (count()::int)
 *             DELETE … RETURNING in walk order: each length = its count (ErasureCountMismatch),
 *             every returned household_id is H's and, at athlete grain, every returned row's
 *             owner is P (ErasureForeignRow))
 * ```
 *
 * **One row predicate for both grains** (`rowsFor`): the household's rows of a table AND, at athlete
 * grain, that table's `ATHLETE_GRAPH` scope for P. The lock, the counts and the deletes all call it.
 * The household conjunct keeps a broken athlete scope inside H; the athlete scope keeps the walk off
 * H's other athletes; the owner check catches a scope widened inside H.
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
 * preview).
 *
 * 🔴 **Errors: only the core's own are safe to print.** Its five typed errors carry fixed text, a
 * check letter, a table name and counts. Anything else is a database error, a `DrizzleQueryError`
 * whose MESSAGE holds the bound parameters: the household's id and, at athlete grain, the athlete's
 * `public_id` and internal id. So every caller catches
 * and redacts (`scripts/corrections/redact.ts`) and prints only `cause.code` and `cause.constraint`.
 *
 * 🔴 **The lock order: never against the program writers.** `LOCK_ORDER` takes H's `program_blocks`
 * rows FIRST, then H's `profiles`, the order of the assignment writers (`writers/program/assign.ts`
 * `lockProgram` then `lockAthletes`, lane guide invariant 12), so the core cannot deadlock with
 * `putOn`, `takeOff` or `reorderPrograms` on a program that existed when it started (a program
 * created while it runs is locked only in the second pass, after the athletes, so `putOn` on it can). Then the household row; then `program_blocks` and
 * `profiles` ONCE MORE, to hold any inserted before the household row was locked (no new one can be
 * inserted after it); then the other parents, parent before child. Every table in id order.
 * ⚠️ **It CAN deadlock with a log write.** The row writer takes `KEY SHARE` on a session (inserting a
 * superset) before a profile (inserting the entry); the core locks the profile before the session.
 * Postgres aborts one side (`40P01`); if that is the erasure, re-run from the dry run. So can a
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
 * removal of that program (`PRIV-3` PR 3b locks the programs itself).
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
export type ErasureGrain = HouseholdGrain | AthleteGrain;

/** A pre-flight read non-zero inside the transaction: nothing was erased. Fixed text, no id. */
export class ErasurePreflightRefused extends Error {
  constructor(
    readonly check: PreflightCheck,
    readonly count: number,
  ) {
    super(`erasure refused: pre-flight (${check}) found ${count} row(s); nothing was erased`);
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
 * athlete. `owner` names which, in the text.
 */
export class ErasureForeignRow extends Error {
  constructor(
    readonly table: string,
    readonly owner: 'household' | 'athlete' = 'household',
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
};

export type ErasureReport = HouseholdErasureReport | AthleteErasureReport;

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

/** The athlete grain's resolved target: P's internal id, read inside the scope. */
type Athlete = { readonly id: number } | null;

/** The graph's entry for a table, found by name (the walk at athlete grain is `ATHLETE_GRAPH`'s). */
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

/**
 * The rows of one graph table the core locks, counts AND deletes: one function for all three, so the
 * delete can never take rows the count did not (and mutation 288 can widen both at once, leaving only
 * the owner checks to refuse). At athlete grain: the household's rows AND the table's athlete scope.
 */
function rowsFor(t: GraphTable, scope: OwnerScope, athlete: Athlete): SQL {
  const household = householdRowsOf(t, scope);
  if (athlete === null) return household;
  return sql`(${household}) AND (${athleteScopeOf(t)(athlete.id)})`;
}

/** The tables the grain walks, child before parent: `HOUSEHOLD_GRAPH`, or `ATHLETE_GRAPH`'s. */
function walkOf(athlete: Athlete): readonly (typeof HOUSEHOLD_GRAPH)[number][] {
  return athlete === null ? HOUSEHOLD_GRAPH : ATHLETE_GRAPH.map((a) => graphEntryNamed(a.table));
}

/** The grain's lock order: `LOCK_ORDER`, or `ATHLETE_LOCK_ORDER`. */
function lockOrderOf(athlete: Athlete): readonly GraphTable[] {
  return athlete === null ? LOCK_ORDER : ATHLETE_LOCK_ORDER;
}

/**
 * At athlete grain, the profile the grain names, inside the scope (`athleteInHousehold`: live or
 * hidden, never another household's), or `ErasureAthleteNotInHousehold`. `null` at household grain.
 */
async function athleteOf(exec: Executor, scope: OwnerScope, grain: ErasureGrain): Promise<Athlete> {
  if (grain.kind === 'household') return null;
  const [row] = await exec
    .select({ id: schema.profiles.id })
    .from(schema.profiles)
    .where(athleteInHousehold(grain.profilePublicId, scope));
  if (!row) throw new ErasureAthleteNotInHousehold();
  return { id: Number(row.id) };
}

const sameAthlete = (x: Athlete, y: Athlete) => x?.id === y?.id;

/** The grain's pre-flights, as counts, in the grain's letter list. */
async function preflightsOf(exec: Executor, scope: OwnerScope, athlete: Athlete) {
  if (athlete === null) return householdPreflights(exec, scope);
  const rows = await athletePreflightRows(exec, (id) => sql`${id} = ${athlete.id}`);
  return Object.fromEntries(ATHLETE_PREFLIGHT_CHECKS.map((c) => [c, rows[c].length])) as Record<
    AthletePreflightCheck,
    number
  >;
}

async function measure(exec: Executor, scope: OwnerScope, athlete: Athlete) {
  const counts: { table: string; rows: number }[] = [];
  for (const g of walkOf(athlete)) {
    counts.push({
      table: graphTableName(g.table),
      rows: await countRows(exec, g.table, rowsFor(g.table, scope, athlete)),
    });
  }
  return {
    counts,
    preflights: await preflightsOf(exec, scope, athlete),
    members: athlete === null ? await members(exec, scope) : ([] as const),
    blocks:
      athlete === null
        ? null
        : await blocksOnlyThisAthleteWasOn(exec, scope, (id) => sql`${id} = ${athlete.id}`),
  };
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
  prescription_targets: sql`${schema.prescriptionTargets.profileId}`,
  program_assignment_weekdays: sql`(SELECT a.profile_id FROM program_assignments a WHERE a.id = ${schema.programAssignmentWeekdays.assignmentId})`,
  program_assignments: sql`${schema.programAssignments.profileId}`,
  profiles: sql`${schema.profiles.id}`,
} as const satisfies Record<(typeof ATHLETE_GRAPH)[number]['table'], SQL>;

function athleteOwner(t: GraphTable): SQL {
  return ATHLETE_OWNER[graphTableName(t) as keyof typeof ATHLETE_OWNER];
}

/**
 * Erase one household, or one athlete of it (or, with `apply: false`, report what would be erased).
 * See the module doc.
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
  options: { apply: boolean; grain: ErasureGrain },
): Promise<ErasureReport>;
export async function eraseHousehold(
  exec: Executor,
  scope: OwnerScope,
  { apply, grain }: { apply: boolean; grain: ErasureGrain },
): Promise<ErasureReport> {
  if (!apply) {
    if (!(await householdExists(exec, scope))) throw new ErasureTargetNotFound();
    const athlete = await athleteOf(exec, scope, grain);
    const m = await measure(exec, scope, athlete);
    return reportOf(false, m, m.counts, null);
  }

  return exec.transaction(async (tx) => {
    await setLocalTimeouts(tx, '60s');
    const [point] = rowsOf<{ at: string; lsn: string }>(
      await tx.execute(sql`SELECT now()::text AS at, pg_current_wal_lsn()::text AS lsn`),
    );

    // 1 · Lock the grain's parent rows, in the grain's lock order, each table in id order; then
    // check the household, and resolve the athlete again: it may have been erased or moved between
    // the first resolve and its lock. A household that is gone refuses as the household, in both
    // modes, before an athlete is looked for.
    if (grain.kind === 'athlete' && !(await householdExists(tx, scope))) {
      throw new ErasureTargetNotFound();
    }
    const athlete = await athleteOf(tx, scope, grain);
    for (const t of lockOrderOf(athlete)) {
      await tx.execute(
        sql`SELECT ${t.id} FROM ${t} WHERE ${rowsFor(t, scope, athlete)} ORDER BY ${t.id} FOR UPDATE`,
      );
    }
    if (!(await householdExists(tx, scope))) throw new ErasureTargetNotFound();
    if (!sameAthlete(await athleteOf(tx, scope, grain), athlete)) {
      throw new ErasureAthleteNotInHousehold();
    }
    const [{ id: householdId }] = rowsOf<{ id: number }>(
      await tx.execute(
        sql`SELECT ${schema.households.id} AS id FROM ${schema.households} WHERE ${householdRowsOf(schema.households, scope)}`,
      ),
    );

    // 2 · The pre-flights, under the locks, and the counts the deletes must match.
    const m = await measure(tx, scope, athlete);
    const checks: readonly PreflightCheck[] =
      athlete === null ? PREFLIGHT_CHECKS : ATHLETE_PREFLIGHT_CHECKS;
    const preflights: Partial<Record<PreflightCheck, number>> = m.preflights;
    for (const check of checks) {
      if (preflights[check] !== 0)
        throw new ErasurePreflightRefused(check, preflights[check] ?? -1);
    }

    // 3 · Delete in walk order. Each RETURNING length must equal its count; every returned row that
    // names a household must name H, and at athlete grain every returned row's owner must be P (a
    // widened predicate would otherwise erase another family's row, a global movement or a
    // sibling's row, and report it as the grain's).
    const deleted: { table: string; rows: number }[] = [];
    for (const [i, g] of walkOf(athlete).entries()) {
      const owner = householdColumn(g.table);
      const gone = rowsOf<{ id: number; hh: number | string | null; p: number | string | null }>(
        await tx.execute(
          sql`DELETE FROM ${g.table} WHERE ${rowsFor(g.table, scope, athlete)} RETURNING ${g.table.id} AS id, ${owner ?? sql`NULL`} AS hh, ${athlete === null ? sql`NULL` : athleteOwner(g.table)} AS p`,
        ),
      );
      if (owner && gone.some((r) => r.hh === null || Number(r.hh) !== Number(householdId))) {
        throw new ErasureForeignRow(m.counts[i].table);
      }
      if (athlete && gone.some((r) => r.p === null || Number(r.p) !== athlete.id)) {
        throw new ErasureForeignRow(m.counts[i].table, 'athlete');
      }
      if (gone.length !== m.counts[i].rows) {
        throw new ErasureCountMismatch(m.counts[i].table, m.counts[i].rows, gone.length);
      }
      if (athlete && g.table === schema.profiles && gone.length !== 1) {
        throw new ErasureCountMismatch(m.counts[i].table, 1, gone.length);
      }
      deleted.push({ table: m.counts[i].table, rows: gone.length });
    }

    return reportOf(true, m, deleted, { at: point.at, walLsn: point.lsn });
  });
}

/** The report, typed by grain: the household's carries `members`, the athlete's `blocks`. */
function reportOf(
  applied: boolean,
  m: Awaited<ReturnType<typeof measure>>,
  counts: readonly { table: string; rows: number }[],
  restorePoint: ErasureReport['restorePoint'],
): ErasureReport {
  const base = { applied, counts, total: totalOf(counts), restorePoint };
  if (m.blocks === null) {
    return {
      ...base,
      grain: HOUSEHOLD_GRAIN.kind,
      preflights: m.preflights as Record<PreflightCheck, number>,
      members: m.members,
    };
  }
  return {
    ...base,
    grain: 'athlete',
    preflights: m.preflights as Record<AthletePreflightCheck, number>,
    members: [],
    blocks: m.blocks,
  };
}
