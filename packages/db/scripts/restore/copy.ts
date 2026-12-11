import { uuidSchema } from '@mat-plan/shared';
import { type SQL, sql } from 'drizzle-orm';

import { graphTableName, HOUSEHOLD_GRAPH, type HouseholdGraphTable } from '../../src/erasure/graph';
import { schema } from '../../src/client';
import { type HouseholdScope } from '../../src/scope';
import { type Reads, rowsOf, setLocalTimeouts } from '../../src/writers/executor';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import { seedTargetIssue } from '../corrections/erasure-gates';
import { CorrectionRefusal, redactedFailure } from '../corrections/redact';
import {
  assertCleared,
  isEndpointLabel,
  LEDGER_GRAINS,
  type LedgerClearance,
  type LedgerGrain,
} from './ledger';
import {
  CATALOG_DEPENDENTS,
  CATALOG_GLOBAL_ONLY,
  CATALOG_KEYS,
  COPIED_TABLES,
  LEDGER_GRAIN_TABLES,
  RESTORE_COLUMN_TYPES,
  RESTORE_NAME,
  RESTORE_PLAN,
} from './plan';

/**
 * The copy core of `OPS-3`'s restore (`docs/plans/ops-3-restore-drill.md` §3, PR 3): one household,
 * extracted from the branch held across its deletion and copied back, ids kept, in the caller's
 * transaction.
 *
 * - {@link extractHousehold} reads the source: every `copy` table's rows of the household as
 *   `json_agg` text, the rows outside the household they reference, and the facts the refusals need.
 * - {@link copyHousehold} writes the target: it refuses a household already there, a bad extract, a
 *   catalog row that names something else, and an id above a sequence; then inserts, graph reversed;
 *   then re-extracts from the target and compares every `copy` table with the source.
 *
 * **What this module does not do**: read the environment, open a connection, read the ledger or the
 * migration journal, gate the target, or decide `COMMIT` (the runner, `scripts/restore/run.ts`). But
 * {@link copyHousehold} copies nothing without a `LedgerClearance`, which only the ledger check
 * (`ledger.ts`'s `clearRestore`) constructs, for exactly this extract's ids and source. A dry run and
 * `--apply` are the same calls; the caller rolls back or commits. Each function needs a transaction:
 * both set `SET LOCAL` timeouts and `TimeZone = 'UTC'` first, and `setLocalTimeouts` throws outside
 * one.
 *
 * **Byte-faithful by construction.** Rows travel as Postgres's own JSON text and are never parsed in
 * JS: a JS `Date` cuts `timestamptz` to milliseconds (and `updated_at` is the token LWW and the
 * correction guards compare), a JS number cuts `numeric`. The one collapse JSON makes, jsonb `'null'`
 * against SQL `NULL`, is refused, since a text compare cannot see it.
 *
 * **No value in any message.** A refusal names tables, columns and counts only, so it passes through
 * `redactedFailure` unchanged (`RestoreRefusal` is a `CorrectionRefusal`). Anything else either
 * exported function throws goes through `redactedFailure` here, because the inserts bind a whole
 * table's rows and drizzle puts bound parameters in its error message, `params` and `cause`.
 *
 * **The source is read in one snapshot, read-only.** The extract is about 30 statements; on a source
 * with writers, READ COMMITTED could see a child row its parent read missed. The held branch has no
 * writers, and the extract refuses unless its transaction is `REPEATABLE READ` (or `SERIALIZABLE`)
 * and read-only, so a caller cannot forget either.
 *
 * ⚠️ **Restored rows keep their old `updated_at`.** A v1.5 sync keyed on it would not see them as
 * changed; that is a constraint on sync's design, not something this module fixes.
 */

/** A restore that refuses, on purpose. Its message names no value; see the module docblock. */
export class RestoreRefusal extends CorrectionRefusal {
  constructor(message: string) {
    super(`${message}; nothing restored`);
    this.name = 'RestoreRefusal';
  }
}

/** One `copy` table's rows of the household, as the source's `json_agg` text. */
export type ExtractedTable = {
  readonly table: string;
  readonly rows: number;
  /** The largest id, as text (a `bigint`); `null` when the household has no row here. */
  readonly maxId: string | null;
  readonly json: string;
};

/** Rows outside the household that extracted rows reference, by one foreign key. */
export type OutsideRows = {
  readonly table: string;
  readonly foreignKey: string;
  readonly refColumns: readonly string[];
  readonly rows: number;
  /** `[[...refColumns, ...catalogKeyTexts]]`, each value as text. */
  readonly json: string;
};

/**
 * 🔴 What `extractHousehold` read from the source. Holds a household's data: never print it. The
 * value `extractHousehold` returns prints counts only through `JSON.stringify` and `console.log`
 * (`countsOnly`); a spread copy does not keep that.
 */
export type HouseholdExtract = {
  readonly householdPublicId: string;
  readonly householdId: number;
  /** The source's endpoint label, as the caller derived it from the URL it reads (ledger `source:`). */
  readonly sourceLabel: string;
  /**
   * Every public id the copy would bring back, by ledger grain (`LEDGER_GRAIN_TABLES`), canonical,
   * read in SQL: what the ledger check is run against, and what the copy compares the clearance with.
   */
  readonly ids: Readonly<Record<LedgerGrain, readonly string[]>>;
  /** The `copy` tables, in `HOUSEHOLD_GRAPH` order. */
  readonly tables: readonly ExtractedTable[];
  readonly outside: readonly OutsideRows[];
  /**
   * Foreign keys that reach a row outside the household that is not catalog: a table with no
   * `CATALOG_KEYS` entry, or another household's row of a `CATALOG_GLOBAL_ONLY` table.
   */
  readonly unkeyed: readonly { readonly table: string; readonly foreignKey: string }[];
  readonly untypedColumns: readonly { readonly table: string; readonly column: string }[];
  readonly jsonbNulls: readonly { readonly table: string; readonly column: string }[];
  /** Whether the household or one of its profiles is a seed row. */
  readonly holdsSeedId: boolean;
  /** The source's memberships of the household, which the restore skips: counts only. */
  readonly members: readonly {
    readonly role: string;
    readonly hidden: boolean;
    readonly n: number;
  }[];
};

/** One `copy` table after the copy: its rows and whether the target now matches the source. */
export type CopyReport = {
  readonly tables: readonly {
    readonly table: string;
    readonly rows: number;
    readonly match: boolean;
  }[];
};

const graphByName = new Map<string, HouseholdGraphTable>(
  HOUSEHOLD_GRAPH.map((g) => [graphTableName(g.table), g]),
);

/** The graph's `copy` tables, in graph order (child before parent). */
const COPY_GRAPH = HOUSEHOLD_GRAPH.filter((g) => COPIED_TABLES.has(graphTableName(g.table)));

const inList = (xs: readonly string[]) =>
  sql.join(
    xs.map((x) => sql`${x}`),
    sql`, `,
  );
const columnList = (alias: string, cols: readonly string[]) =>
  sql.join(
    cols.map((c) => sql`${sql.identifier(alias)}.${sql.identifier(c)}`),
    sql`, `,
  );

/**
 * The text expressions that identify catalog row `alias` of `table`, the same on either side: its
 * `CATALOG_KEYS` columns, then each `CATALOG_DEPENDENTS` table's rows of it, as a sorted jsonb array.
 */
function catalogKeyTexts(table: string, alias: string): SQL[] {
  const a = sql.identifier(alias);
  const x = sql.identifier('x');
  const columns: readonly string[] = (CATALOG_KEYS as Record<string, readonly string[]>)[table];
  return [
    ...columns.map((c) => sql`${a}.${sql.identifier(c)}::text`),
    ...(CATALOG_DEPENDENTS[table] ?? []).map((dep) => {
      // A jsonb array per row, not a joined string: codes are free text, so 'a' + 'b' must not read
      // as the single code 'a,b'.
      const row = sql`jsonb_build_array(${sql.join(
        dep.columns.map((c) => sql`${x}.${sql.identifier(c)}::text`),
        sql`, `,
      )})`;
      return sql`(SELECT coalesce(jsonb_agg(${row} ORDER BY ${row})::text, '[]')
                    FROM ${sql.identifier(dep.table)} ${x} WHERE ${x}.${sql.identifier(dep.via)} = ${a}.id)`;
    }),
  ];
}

/** `fn`, with anything but a `RestoreRefusal` replaced by a value-free error (module docblock). */
async function redacted<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw redactedFailure(RESTORE_NAME, err);
  }
}

/** Every column of every `copy` table, with its `pg_type.typname`, from the catalog. */
export async function copiedColumns(
  exec: Reads,
): Promise<{ table: string; column: string; type: string }[]> {
  return rowsOf<{ table: string; column: string; type: string }>(
    await exec.execute(sql`
      SELECT c.relname AS "table", a.attname AS "column", t.typname AS "type"
        FROM pg_attribute a
        JOIN pg_class c ON c.oid = a.attrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_type t ON t.oid = a.atttypid
       WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
         AND c.relname IN (${inList([...COPIED_TABLES])})
       ORDER BY 1, a.attnum`),
  );
}

/** A foreign key from a `copy` table, from the catalog, with its columns in key order. */
export type OutwardForeignKey = {
  readonly name: string;
  readonly from: string;
  readonly to: string;
  readonly columns: readonly string[];
  readonly refColumns: readonly string[];
};

/** Every foreign key whose referencing table is a `copy` table. */
export async function outwardForeignKeys(exec: Reads): Promise<OutwardForeignKey[]> {
  const rows = rowsOf<{ name: string; from: string; to: string; cols: string; refcols: string }>(
    await exec.execute(sql`
      SELECT c.conname AS name, src.relname AS "from", dst.relname AS "to",
             (SELECT string_agg(a.attname, ',' ORDER BY k.ord)
                FROM unnest(c.conkey) WITH ORDINALITY k(n, ord)
                JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.n) AS cols,
             (SELECT string_agg(a.attname, ',' ORDER BY k.ord)
                FROM unnest(c.confkey) WITH ORDINALITY k(n, ord)
                JOIN pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = k.n) AS refcols
        FROM pg_constraint c
        JOIN pg_class src ON src.oid = c.conrelid
        JOIN pg_class dst ON dst.oid = c.confrelid
        JOIN pg_namespace n ON n.oid = src.relnamespace
       WHERE c.contype = 'f' AND n.nspname = 'public'
         AND src.relname IN (${inList([...COPIED_TABLES])})
       ORDER BY 1`),
  );
  return rows.map((r) => ({
    name: r.name,
    from: r.from,
    to: r.to,
    columns: r.cols.split(','),
    refColumns: r.refcols.split(','),
  }));
}

/** Timeouts and UTC for the caller's transaction (`SET LOCAL`, so a pooled client never keeps them). */
async function prepare(exec: Reads): Promise<void> {
  await setLocalTimeouts(exec, '60s');
  await exec.execute(sql`SELECT set_config('TimeZone', 'UTC', true)`);
}

/** The isolation levels that read every statement of a transaction from one snapshot. */
const SNAPSHOT_ISOLATION: readonly string[] = ['repeatable read', 'serializable'];

/**
 * {@link prepare}, for the source: refuses unless the caller's transaction reads one snapshot and
 * cannot write (Tech-Debt (Beta 1) "The restore's copy runs with no ledger evidence…", item 3).
 */
async function prepareSource(exec: Reads): Promise<void> {
  const [s] = rowsOf<{ ro: string; iso: string }>(
    await exec.execute(sql`
      SELECT current_setting('transaction_read_only') AS ro,
             current_setting('transaction_isolation') AS iso`),
  );
  if (s.ro !== 'on') throw new RestoreRefusal("the source's transaction is not read-only");
  if (!SNAPSHOT_ISOLATION.includes(s.iso)) {
    throw new RestoreRefusal("the source's transaction is not REPEATABLE READ");
  }
  await prepare(exec);
}

/**
 * `extract`, made to print counts only: `toJSON` and Node's inspect hook, not enumerable, so the
 * object's own fields are unchanged (item 4).
 */
function countsOnly(extract: HouseholdExtract): HouseholdExtract {
  const view = () => ({
    tables: Object.fromEntries(extract.tables.map((t) => [t.table, t.rows])),
    outside: extract.outside.length,
  });
  Object.defineProperties(extract, {
    toJSON: { value: view },
    [Symbol.for('nodejs.util.inspect.custom')]: {
      value: () => `HouseholdExtract ${JSON.stringify(view())}`,
    },
  });
  return Object.freeze(extract);
}

/** One table's rows of the household, as text: the extract and the compare read through this. */
async function rowsAsText(
  exec: Reads,
  g: HouseholdGraphTable,
  scope: HouseholdScope,
): Promise<ExtractedTable> {
  // The table is its own row variable: the graph's predicates are table-qualified, so an alias
  // would fail with 42P01.
  const [r] = rowsOf<{ json: string; n: number; max_id: string | null }>(
    await exec.execute(sql`
      SELECT coalesce(json_agg(${g.table} ORDER BY ${g.table.id}), '[]')::text AS json,
             count(*)::int AS n, max(${g.table.id})::text AS max_id
        FROM ${g.table} WHERE ${g.householdRows(scope)}`),
  );
  return { table: graphTableName(g.table), rows: r.n, maxId: r.max_id, json: r.json };
}

/** The household's internal id on `exec`, by public id, hidden or live; `null` when absent. */
async function householdIdOf(exec: Reads, publicId: string): Promise<number | null> {
  const rows = rowsOf<{ id: string }>(
    await exec.execute(
      sql`SELECT ${schema.households.id}::text AS id FROM ${schema.households} WHERE ${schema.households.publicId} = ${publicId}`,
    ),
  );
  if (rows.length !== 1) return null;
  const id = Number(rows[0].id);
  // The scope carries a JS number, which rounds above 2^53 (and the constructor would print it).
  if (!Number.isSafeInteger(id)) throw new RestoreRefusal("the household's id is beyond 2^53");
  return id;
}

/**
 * Read one household from the source: every `copy` table's rows, the rows outside the household they
 * reference, the memberships the restore skips (as counts), and the facts the refusals need. Reads
 * only; refuses only a household the source does not hold.
 */
export function extractHousehold(
  source: Reads,
  householdPublicId: string,
  sourceLabel: string,
): Promise<HouseholdExtract> {
  return redacted(async () => countsOnly(await extract(source, householdPublicId, sourceLabel)));
}

async function extract(
  source: Reads,
  householdPublicId: string,
  sourceLabel: string,
): Promise<HouseholdExtract> {
  if (!uuidSchema.safeParse(householdPublicId).success) {
    throw new RestoreRefusal('the household id is not a UUID');
  }
  if (!isEndpointLabel(sourceLabel)) {
    throw new RestoreRefusal("the source's label is not an endpoint label");
  }
  await prepareSource(source);
  const householdId = await householdIdOf(source, householdPublicId);
  if (householdId === null) throw new RestoreRefusal('the source does not hold the household');
  const scope = householdScopeForScript(householdId);

  const tables: ExtractedTable[] = [];
  for (const g of COPY_GRAPH) tables.push(await rowsAsText(source, g, scope));

  const outside: OutsideRows[] = [];
  const unkeyed: { table: string; foreignKey: string }[] = [];
  for (const fk of await outwardForeignKeys(source)) {
    const from = graphByName.get(fk.from)!;
    const to = graphByName.get(fk.to);
    const keyed = fk.to in CATALOG_KEYS;
    const d = sql.identifier('d');
    // The referenced rows that are not the household's own: every one, for a reference table.
    // NOT EXISTS, not NOT IN, so a NULL in a referenced column cannot hide every row.
    const notOurs = to
      ? sql`AND NOT EXISTS (SELECT 1 FROM ${to.table} WHERE ${to.householdRows(scope)}
              AND (${sql.join(
                fk.refColumns.map((c) => sql`${to.table}.${sql.identifier(c)}`),
                sql`, `,
              )}) = (${columnList('d', fk.refColumns)}))`
      : sql``;
    const referenced = sql`FROM ${sql.identifier(fk.to)} ${d}
         WHERE (${columnList('d', fk.refColumns)}) IN (
                 SELECT ${sql.join(
                   fk.columns.map((c) => sql`${from.table}.${sql.identifier(c)}`),
                   sql`, `,
                 )} FROM ${from.table} WHERE ${from.householdRows(scope)})
           ${notOurs}`;
    const globalColumn = CATALOG_GLOBAL_ONLY[fk.to];
    if (keyed && globalColumn) {
      const [others] = rowsOf<{ n: number }>(
        await source.execute(
          sql`SELECT count(*)::int AS n ${referenced} AND ${d}.${sql.identifier(globalColumn)} IS NOT NULL`,
        ),
      );
      if (others.n > 0) unkeyed.push({ table: fk.to, foreignKey: fk.name });
    }
    const onlyGlobal =
      keyed && globalColumn ? sql`AND ${d}.${sql.identifier(globalColumn)} IS NULL` : sql``;
    const texts = sql.join(
      [
        ...fk.refColumns.map((c) => sql`${d}.${sql.identifier(c)}::text`),
        ...(keyed ? catalogKeyTexts(fk.to, 'd') : []),
      ],
      sql`, `,
    );
    const [r] = rowsOf<{ n: number; json: string }>(
      await source.execute(sql`
        SELECT count(*)::int AS n, coalesce(json_agg(json_build_array(${texts})), '[]')::text AS json
          ${referenced} ${onlyGlobal}`),
    );
    if (r.n === 0) continue;
    if (!keyed) {
      unkeyed.push({ table: fk.to, foreignKey: fk.name });
      continue;
    }
    outside.push({
      table: fk.to,
      foreignKey: fk.name,
      refColumns: fk.refColumns,
      rows: r.n,
      json: r.json,
    });
  }

  const columns = await copiedColumns(source);
  const allowed: readonly string[] = RESTORE_COLUMN_TYPES;
  const untypedColumns = columns
    .filter((c) => !allowed.includes(c.type))
    .map(({ table, column }) => ({ table, column }));
  const jsonbNulls = await jsonbNullColumns(source, scope);

  const ids = rowsOf<{ id: string }>(
    await source.execute(sql`
      SELECT ${schema.households.publicId}::text AS id FROM ${schema.households}
       WHERE ${graphByName.get('households')!.householdRows(scope)}
      UNION ALL
      SELECT ${schema.profiles.publicId}::text FROM ${schema.profiles}
       WHERE ${graphByName.get('profiles')!.householdRows(scope)}`),
  );
  const grainIds = await grainIdsOf(source, scope);
  const members = rowsOf<{ role: string; hidden: boolean; n: number }>(
    await source.execute(sql`
      SELECT ${schema.householdMembers.role} AS role,
             (${schema.householdMembers.deletedAt} IS NOT NULL) AS hidden, count(*)::int AS n
        FROM ${schema.householdMembers}
       WHERE ${graphByName.get('household_members')!.householdRows(scope)}
       GROUP BY 1, 2 ORDER BY 1, 2`),
  );

  return {
    householdPublicId,
    householdId,
    sourceLabel,
    ids: grainIds,
    tables,
    outside,
    unkeyed,
    untypedColumns,
    jsonbNulls,
    // The erasure's own seed test; its message ("nothing erased") is not this module's.
    holdsSeedId: seedTargetIssue(ids.map((r) => r.id)) !== null,
    members,
  };
}

/**
 * `scope`'s public ids on `exec`, by ledger grain (`LEDGER_GRAIN_TABLES`), canonical text, sorted:
 * the extract's `ids` on the source, and what the copy wrote on the target.
 */
async function grainIdsOf(
  exec: Reads,
  scope: HouseholdScope,
): Promise<Readonly<Record<LedgerGrain, readonly string[]>>> {
  const grainIds = {} as Record<LedgerGrain, readonly string[]>;
  for (const grain of LEDGER_GRAINS) {
    const g = graphByName.get(LEDGER_GRAIN_TABLES[grain])!;
    grainIds[grain] = Object.freeze(
      rowsOf<{ id: string }>(
        await exec.execute(sql`
          SELECT ${g.table}.public_id::text AS id FROM ${g.table}
           WHERE ${g.householdRows(scope)} ORDER BY 1`),
      ).map((r) => r.id),
    );
  }
  return Object.freeze(grainIds);
}

/** The first grain at which two id lists differ as sets, or `null`. */
function grainWithOtherIds(
  a: Readonly<Record<LedgerGrain, readonly string[]>>,
  b: Readonly<Record<LedgerGrain, readonly string[]>>,
): LedgerGrain | null {
  for (const grain of LEDGER_GRAINS) {
    const inA = new Set(a[grain]);
    const inB = new Set(b[grain]);
    if (inA.size !== inB.size || [...inB].some((id) => !inA.has(id))) return grain;
  }
  return null;
}

/**
 * Why `extract` must not be copied, or `null`: not exactly one `households` row, a seed household,
 * a column type nobody reviewed, a jsonb `'null'`, or a reference to a row outside the household
 * that `CATALOG_KEYS` cannot recognise. Pure: reads only the extract.
 */
export function extractIssue(extract: HouseholdExtract): string | null {
  const households = extract.tables.find((t) => t.table === 'households');
  if (households?.rows !== 1) {
    return `the extract holds ${households?.rows ?? 0} households rows, not exactly one`;
  }
  if (extract.holdsSeedId) return 'the household or one of its profiles is a seed row';
  if (extract.untypedColumns.length > 0) {
    return `copied columns of a type not on RESTORE_COLUMN_TYPES: ${extract.untypedColumns.map((c) => `${c.table}.${c.column}`).join(', ')}`;
  }
  if (extract.jsonbNulls.length > 0) {
    return `a jsonb 'null' would come back as SQL NULL in: ${extract.jsonbNulls.map((c) => `${c.table}.${c.column}`).join(', ')}; normalise it on a child branch`;
  }
  if (extract.unkeyed.length > 0) {
    return `the household's rows reference another household's rows, or rows with no CATALOG_KEYS entry: ${extract.unkeyed.map((u) => `${u.table} (${u.foreignKey})`).join(', ')}`;
  }
  return null;
}

/**
 * Copy `extract` into the target, inside the caller's transaction, after every check this module
 * owns, in this order: `clearance` is the ledger check's own; the household is absent (live or
 * hidden); `extractIssue`; the clearance was issued for this extract (`clearanceIssue`); every row
 * outside the household reads the same `CATALOG_KEYS` key on the target; every copied id is at or
 * below its table's sequence. Then the inserts, graph reversed, ids kept, and the compare. Any
 * failure throws, and the caller rolls back.
 */
export function copyHousehold(
  target: Reads,
  extract: HouseholdExtract,
  clearance: LedgerClearance,
): Promise<CopyReport> {
  return redacted(() => copy(target, extract, clearance));
}

/**
 * Why `clearance` does not cover `extract`, or `null`: the ledger was checked for another household,
 * another source, or other ids at some grain (item 6: an empty or short id list must not clear a
 * longer one). Compared as sets of canonical ids, grain by grain. Pure.
 */
export function clearanceIssue(
  clearance: LedgerClearance,
  extract: HouseholdExtract,
): string | null {
  if (clearance.household !== extract.householdPublicId) {
    return 'the ledger was checked for another household';
  }
  if (clearance.source !== extract.sourceLabel) {
    return 'the ledger was checked for another source';
  }
  const grain = grainWithOtherIds(clearance.extract, extract.ids);
  return grain && `the ledger was checked against other ${grain} ids than the extract holds`;
}

async function copy(
  target: Reads,
  extract: HouseholdExtract,
  clearance: LedgerClearance,
): Promise<CopyReport> {
  assertCleared(clearance);
  await prepare(target);

  if ((await householdIdOf(target, extract.householdPublicId)) !== null) {
    throw new RestoreRefusal('the target already holds the household (live or hidden)');
  }
  const issue = extractIssue(extract) ?? clearanceIssue(clearance, extract);
  if (issue) throw new RestoreRefusal(issue);

  for (const o of extract.outside) {
    const d = sql.identifier('d');
    const ref = sql.join(
      o.refColumns.map((c, i) => sql`${d}.${sql.identifier(c)}::text = (e ->> ${i}::int)`),
      sql` AND `,
    );
    const key = sql.join(
      catalogKeyTexts(o.table, 'd').map(
        (text, i) => sql`${text} IS NOT DISTINCT FROM (e ->> ${o.refColumns.length + i}::int)`,
      ),
      sql` AND `,
    );
    // One statement checks and locks: a row counts only if it matches its key AND is locked (held
    // until COMMIT), so a row that appears or changes between a lock and a separate check cannot
    // pass. Each element names one distinct row, so a full count means every reference matched.
    const [r] = rowsOf<{ n: number }>(
      await target.execute(sql`
        SELECT count(*)::int AS n FROM (
          SELECT 1 FROM ${sql.identifier(o.table)} ${d}
            JOIN jsonb_array_elements(${o.json}::jsonb) e ON ${ref} AND ${key}
             FOR SHARE OF ${d}) locked`),
    );
    if (r.n !== o.rows) {
      throw new RestoreRefusal(
        `${o.rows - r.n} of the ${o.rows} ${o.table} rows the household references (${o.foreignKey}) are missing on the target or name a different row`,
      );
    }
  }

  for (const t of extract.tables) {
    if (t.maxId === null) continue;
    const [r] = rowsOf<{ last: string | null }>(
      await target.execute(
        sql`SELECT pg_sequence_last_value(pg_get_serial_sequence(${t.table}, 'id')::regclass)::text AS last`,
      ),
    );
    if (r.last === null) {
      throw new RestoreRefusal(`the target's ${t.table} id sequence has never been used`);
    }
    if (BigInt(t.maxId) > BigInt(r.last)) {
      throw new RestoreRefusal(`copied ${t.table} ids are above the target's id sequence`);
    }
  }

  // Parent before child. `OVERRIDING SYSTEM VALUE` keeps every id; the sequence is never touched.
  const byTable = new Map(extract.tables.map((t) => [t.table, t]));
  const insertOrder = [...COPY_GRAPH].reverse();
  for (const g of insertOrder) {
    const t = byTable.get(graphTableName(g.table));
    if (!t || t.rows === 0) continue;
    await target.execute(sql`
      INSERT INTO ${g.table} OVERRIDING SYSTEM VALUE
      SELECT * FROM jsonb_populate_recordset(NULL::${g.table}, ${t.json}::jsonb)`);
  }

  return compareWithSource(target, extract, clearance);
}

/**
 * Re-extract from the target and compare each `copy` table with the source: row count and text, byte
 * for byte; and the public ids written, by grain, with the ledger's clearance. 🔴 Walks `RESTORE_PLAN` on its own, never the insert loop's list, so a loop that skips a
 * table cannot agree with itself. Throws on any difference.
 */
async function compareWithSource(
  target: Reads,
  extract: HouseholdExtract,
  clearance: LedgerClearance,
): Promise<CopyReport> {
  const householdId = await householdIdOf(target, extract.householdPublicId);
  if (householdId !== extract.householdId) {
    throw new RestoreRefusal('the copied household row is not on the target under its id');
  }
  const scope = householdScopeForScript(householdId);
  // What the ledger cleared is checked against what was WRITTEN, read back in SQL, not only against
  // the extract's own `ids` (Codex P1-2, #1008): an extract whose `ids` leave out a row its tables
  // hold would otherwise clear a ledger that never saw that row.
  const written = grainWithOtherIds(clearance.extract, await grainIdsOf(target, scope));
  if (written) {
    throw new RestoreRefusal(`the rows written hold other ${written} ids than the ledger cleared`);
  }
  const tables: { table: string; rows: number; match: boolean }[] = [];
  for (const [name, decision] of Object.entries(RESTORE_PLAN)) {
    if (decision !== 'copy') continue;
    const source = extract.tables.find((t) => t.table === name);
    const copied = await rowsAsText(target, graphByName.get(name)!, scope);
    tables.push({
      table: name,
      rows: copied.rows,
      match: source !== undefined && source.rows === copied.rows && source.json === copied.json,
    });
  }
  const mismatched = tables.filter((t) => !t.match).map((t) => t.table);
  if (mismatched.length > 0) {
    throw new RestoreRefusal(`the copy does not match the source in: ${mismatched.join(', ')}`);
  }
  // The text compare cannot tell jsonb 'null' from SQL NULL (both print `null`). The source held no
  // jsonb 'null' (extractIssue), so one on the target is an insert that turned NULL into it.
  const appeared = await jsonbNullColumns(target, scope);
  if (appeared.length > 0) {
    throw new RestoreRefusal(
      `a jsonb 'null' appeared on the target in: ${appeared.map((c) => `${c.table}.${c.column}`).join(', ')}`,
    );
  }
  return { tables };
}

/** The copied jsonb columns in which `scope`'s rows hold a jsonb `'null'`. */
async function jsonbNullColumns(
  exec: Reads,
  scope: HouseholdScope,
): Promise<{ table: string; column: string }[]> {
  const found: { table: string; column: string }[] = [];
  for (const c of (await copiedColumns(exec)).filter((x) => x.type === 'jsonb')) {
    const g = graphByName.get(c.table)!;
    const [r] = rowsOf<{ n: number }>(
      await exec.execute(sql`
        SELECT count(*)::int AS n FROM ${g.table}
         WHERE ${g.householdRows(scope)} AND jsonb_typeof(${g.table}.${sql.identifier(c.column)}) = 'null'`),
    );
    if (r.n > 0) found.push({ table: c.table, column: c.column });
  }
  return found;
}
