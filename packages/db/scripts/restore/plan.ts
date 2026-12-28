import { type LedgerGrain } from './ledger';

/**
 * What `OPS-3`'s restore copies, table by table, and how it recognises a row outside the household
 * (`docs/plans/ops-3-restore-drill.md` §1, §3).
 *
 * **One declaration per graph table, and completeness is `db:verify`'s** (`scripts/verify/restore.ts`),
 * not the compiler's: its keys must be exactly `HOUSEHOLD_GRAPH`'s tables, every column of a `copy`
 * table must have a type on {@link RESTORE_COLUMN_TYPES}, and every foreign key from a `copy` table to
 * a reference table, or to a global movement, must have a {@link CATALOG_KEYS} entry. So a Beta 1
 * table, a new column type or a new reference is a red proof and a decision, never a silent copy.
 *
 * Nothing here reads the environment or a database; `copy.ts` does the work.
 */

/** A graph table's restore decision: copied as it was, or skipped with the reason. */
export type RestoreDecision = 'copy' | { readonly skip: string };

/**
 * 🔴 **Every `HOUSEHOLD_GRAPH` table, by SQL name.** `copy` rows go back with their original ids;
 * a `skip` row is never restored, and its reason is what a reviewer reads.
 */
export const RESTORE_PLAN = {
  entry_set_quantities: 'copy',
  entry_sets: 'copy',
  entries: 'copy',
  supersets: 'copy',
  sessions: 'copy',
  day_readiness: 'copy',
  ramp_targets: 'copy',
  prescription_targets: 'copy',
  workout_moves: {
    skip: 'Not restored yet: the copy for this table is its own PR (it must store moved_by as NULL, since members are never restored, should a writer ever fill it). So a restored household loses its moves: a workout is due on its own day again, and sets logged on a day it was moved to stay but cannot be changed. The copy that keeps moves, with moved_by NULL, is owed (chunk 2w 2w6).',
  },
  prescription_quantities: 'copy',
  prescriptions: 'copy',
  block_day_workouts: 'copy',
  workouts: 'copy',
  program_assignment_weekdays: 'copy',
  program_assignments: 'copy',
  program_blocks: 'copy',
  movement_equipment: 'copy',
  movement_muscles: 'copy',
  movements: 'copy',
  profiles: 'copy',
  household_members: {
    skip: 'Access is never restored by copy; the owner who asked for the deletion is bound after verification (runbooks.md → The bind).',
  },
  admissions: {
    skip: 'Access is never restored by copy: a join admission would re-open a way in, and a used one is setup replay evidence a restored household never needs.',
  },
  households: 'copy',
} as const satisfies Record<string, RestoreDecision>;

export type RestorePlanTable = keyof typeof RESTORE_PLAN;

/** The tables the restore copies, in no particular order (callers walk `HOUSEHOLD_GRAPH`). */
export const COPIED_TABLES: ReadonlySet<string> = new Set(
  Object.entries(RESTORE_PLAN)
    .filter(([, d]) => d === 'copy')
    .map(([t]) => t),
);

/**
 * 🔴 **The column types a copied table may hold, by `pg_type.typname`**, each one proven to survive
 * `json_agg` → `jsonb_populate_recordset` byte for byte (`db:verify`'s round trip holds a non-`NULL`
 * value of every one). A type not on the list refuses at run time and turns the proof red: `json`
 * loses key order and duplicates through `jsonb`, `float8` can lose digits, `bytea` and arrays were
 * never probed.
 */
export const RESTORE_COLUMN_TYPES = [
  'bool',
  'date',
  'int4',
  'int8',
  'jsonb',
  'numeric',
  'text',
  'timestamptz',
  'uuid',
] as const;

/**
 * 🔴 **How a row OUTSIDE the household is recognised on both sides**, by the referenced table's SQL
 * name: the columns that must read the same on the source and the target for every such row an
 * extracted row references. Ids are kept, so nothing is remapped, and a whole-database reset inside
 * the hold could let an id name a different row that a `NO ACTION` foreign key would not notice.
 *
 * A reviewed map, not read from unique constraints: `movements.slug` is unique only through a partial
 * index, and `activity_types` has two unique keys (plan §3, Codex 6). Where a foreign key already
 * names a natural key (`units.code`), the key is that column, so the check is "present on the target".
 *
 * A graph table other than `movements` has no entry on purpose: an extracted row that references
 * another household's workout, prescription, session or profile straddles two households, and the
 * restore refuses it rather than re-create the link. `movements` is catalog only where
 * {@link CATALOG_GLOBAL_ONLY} says: another household's movement refuses the same way.
 */
export const CATALOG_KEYS = {
  activity_types: ['key'],
  equipment: ['code'],
  metric_definitions: ['key'],
  muscles: ['code'],
  quantity_slots: ['code', 'dimension'],
  units: ['code', 'dimension'],
  // A global movement, by its slug; `household_id` too (NULL on both sides), so a movement that
  // changed owner inside the hold reads as different.
  movements: ['household_id', 'slug'],
} as const satisfies Record<string, readonly string[]>;

/**
 * A graph table whose rows outside the household are catalog rows only when this column is `NULL`.
 * H's entry or prescription on household K's movement is a cross-household link (TEN-2c removed the
 * writer that made one; `src/erasure/preflight.ts` (d) lets H be erased with it), and re-creating it
 * would block K's own erasure, so the restore refuses it.
 */
export const CATALOG_GLOBAL_ONLY: Readonly<Record<string, string>> = { movements: 'household_id' };

/**
 * Rows that belong to a catalog row and must read the same on both sides, by the catalog table: a
 * global movement's equipment and muscles (`CAT-3` A1), which no household's `householdRows` match,
 * so an extract never carries them and the target must already hold them (docs/features/erasure.md).
 * Each `via` column references the catalog row's `id`.
 */
export const CATALOG_DEPENDENTS: Readonly<
  Record<string, readonly { table: string; via: string; columns: readonly string[] }[]>
> = {
  movements: [
    { table: 'movement_equipment', via: 'movement_id', columns: ['equipment_code'] },
    { table: 'movement_muscles', via: 'movement_id', columns: ['muscle_code', 'role'] },
  ],
};

/** The name a failure of the restore carries through `redactedFailure` (the 4b runner's command). */
export const RESTORE_NAME = 'restore-household';

/**
 * The copied table each ledger grain's `target:` line names (runbooks.md → "How an entry is written":
 * a program is a `program_blocks` row, an item a household-typed movement). The extract reads every
 * public id of these tables, in SQL, so the ledger check sees each id a restore would bring back
 * (Tech-Debt (Beta 1) "The restore's copy runs with no ledger evidence…", item 2). `db:verify`
 * asserts each is a `copy` table with a `public_id` column.
 */
export const LEDGER_GRAIN_TABLES = {
  household: 'households',
  athlete: 'profiles',
  program: 'program_blocks',
  workout: 'workouts',
  item: 'movements',
} as const satisfies Record<LedgerGrain, RestorePlanTable>;
