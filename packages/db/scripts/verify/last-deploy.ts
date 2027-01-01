import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { is, sql } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';

import { schema } from '../../src/client';
import { graphTableName, HOUSEHOLD_GRAPH, REFERENCE_TABLES } from '../../src/erasure/graph';
import { rowsOf } from '../../src/writers/executor';

/**
 * **`db:verify --last-deploy [file]`: these proofs, run on a schema newer than this code** (CD5,
 * `docs/plans/beta1-g2-cd5-last-deploy-run.md`). CI checks out the code a migration's PR is based on,
 * swaps in the PR's migrations, and runs this. Without the flag nothing here changes a proof.
 *
 * With it, two things do:
 * - a proof that lists every table or key leaves out a table this code cannot know ({@link knownRows});
 * - the file names what else the migration changes on purpose: a new `key` between two known tables, or
 *   a `proof` that already {@link accepts} the state after it. **An entry that is never met is red.**
 *
 * It ends by printing each such key with its parent and delete rule ({@link finishLastDeploy}).
 *
 * How to write an entry: `../last-deploy/README.md`.
 */

/** Every proof that can accept a migration's changed state. An id leaves with the proof it belongs to. */
export const ACCEPTING_PROOFS = [
  // Beta 1 G1 chunk 1 (g): `0039`'s CHECK is validated.
  'weekday-check-not-validated',
  // Beta 1 G1 chunk 1 (h): the old weekday key is replaced by one that holds `effective_from`.
  'weekday-old-key-name',
  'move-facts-drops-old-weekday-key',
  'day-plan-drops-old-weekday-key',
  // JOIN-1 PR 1b: `admissions_join_shape_check` refuses an unused row with a household alone.
  'admission-household-only',
] as const;
export type AcceptingProof = (typeof ACCEPTING_PROOFS)[number];

type Entry = { readonly kind: 'key' | 'proof'; readonly name: string; readonly why: string };

/** The file's entries, or a throw that names the bad one. */
export function parseEntries(text: string, declaredKeys: ReadonlySet<string>): Entry[] {
  const raw: unknown = JSON.parse(text);
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('last-deploy: the file is a list of at least one entry');
  }
  const seen = new Set<string>();
  return raw.map((item: unknown, i) => {
    const e = (item ?? {}) as Record<string, unknown>;
    const at = `last-deploy: entry ${i + 1}`;
    const fields = Object.keys(e).sort().join();
    if (fields !== 'key,why' && fields !== 'proof,why') {
      throw new Error(`${at} holds a "why" and one of "key" or "proof", nothing else`);
    }
    const kind = 'key' in e ? 'key' : 'proof';
    const { why } = e;
    const name = e[kind];
    if (typeof name !== 'string' || typeof why !== 'string' || why.trim() === '') {
      throw new Error(`${at}: "${kind}" and "why" are text, and "why" is not empty`);
    }
    if (kind === 'proof' && !(ACCEPTING_PROOFS as readonly string[]).includes(name)) {
      throw new Error(`${at}: no proof in this code accepts "${name}"; it has to be on main first`);
    }
    // An existing key is one this code relies on: leaving it out would hide a changed delete rule.
    if (kind === 'key' && declaredKeys.has(name)) {
      throw new Error(`${at}: "${name}" is not new; this code's schema declares it`);
    }
    if (seen.has(name)) throw new Error(`${at}: "${name}" is named twice`);
    seen.add(name);
    return { kind, name, why };
  });
}

/** A foreign key as `pg_constraint` holds it; `rule` is its `confdeltype`. */
export type CatalogKey = { fk: string; child: string; parent: string; rule: string };
const RULES: Record<string, string> = {
  a: 'NO ACTION',
  r: 'RESTRICT',
  c: 'CASCADE',
  n: 'SET NULL',
  d: 'SET DEFAULT',
};

/** One run's rules. `null` entries: an ordinary run, where nothing is left out or accepted. */
export function lastDeployRules(
  entries: readonly Entry[] | null,
  knownTables: ReadonlySet<string>,
  declaredKeys: ReadonlySet<string>,
  log: (line: string) => void = console.log,
) {
  const met = new Set<string>();
  const leftOut = new Set<string>();
  const once = (seen: Set<string>, name: string, line: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    log(`last-deploy: ${line}`);
  };
  const declared = (kind: Entry['kind'], name: string) =>
    entries?.find((e) => e.kind === kind && e.name === name);

  return {
    /** `rows` without those of a table this code cannot know, or whose key the file names. */
    knownRows<T>(rows: readonly T[], of: (row: T) => { table: string; key?: string }): T[] {
      if (entries === null) return [...rows];
      return rows.filter((row) => {
        const { table, key } = of(row);
        if (!knownTables.has(table)) {
          once(leftOut, table, `table ${table} is new to this code, so the lists leave it out`);
          return false;
        }
        const entry = key === undefined ? undefined : declared('key', key);
        if (!entry) return true;
        met.add(entry.name);
        return false;
      });
    },
    /** Whether the file names this proof AND the database is in the state it accepts. */
    accepts(proof: AcceptingProof, changed: boolean): boolean {
      const entry = declared('proof', proof);
      if (!entry || !changed) return false;
      once(met, entry.name, `proof ${proof} accepts the new state: ${entry.why}`);
      return true;
    },
    /**
     * After the last proof, on every foreign key there is: a reviewer reads what each new key does beside
     * its `why`, every key this code declares is still there, and every entry was met.
     */
    finish(keys: readonly CatalogKey[]): void {
      if (entries === null) return;
      for (const { fk, child, parent, rule } of keys) {
        const what = `key ${fk} (${child} → ${parent}, on delete ${RULES[rule] ?? rule})`;
        const entry = declared('key', fk);
        if (!knownTables.has(child)) {
          if (rule !== 'a' && rule !== 'r') log(`last-deploy: new ${what} does not stop a delete`);
        } else if (entry) log(`last-deploy: ${what} is left out: ${entry.why}`);
      }
      const names = new Set(keys.map((k) => k.fk));
      // Postgres keeps a key's name unique per table only, and an entry or a declared key is known by name.
      const relied = keys.map((k) => k.fk).filter((n) => declaredKeys.has(n) || declared('key', n));
      assert.deepEqual(
        relied.filter((name, i) => relied.indexOf(name) !== i),
        [],
        'last-deploy: no two foreign keys share a name that this code declares or the file names',
      );
      assert.deepEqual(
        [...declaredKeys].filter((name) => !names.has(name)),
        [],
        'last-deploy: every foreign key this code declares is still there, under its name',
      );
      assert.deepEqual(
        entries.filter((e) => !met.has(e.name)).map((e) => `${e.kind} ${e.name}`),
        [],
        'last-deploy: every entry in the file matches something this migration changes',
      );
    },
  };
}

const FLAG = '--last-deploy';

/** The names Postgres gives this code's own foreign keys (it cuts a name at 63 bytes). */
export function declaredKeys(): Set<string> {
  return new Set(
    Object.values<unknown>(schema)
      .filter((t): t is PgTable => is(t, PgTable))
      .flatMap((t) => getTableConfig(t).foreignKeys.map((fk) => fk.getName().slice(0, 63))),
  );
}

function entriesFromArgs(argv: readonly string[]): Entry[] | null {
  const at = argv.indexOf(FLAG);
  if (at === -1) return null;
  const file = argv[at + 1];
  return file === undefined ? [] : parseEntries(readFileSync(file, 'utf8'), declaredKeys());
}

const rules = lastDeployRules(
  entriesFromArgs(process.argv),
  new Set([...HOUSEHOLD_GRAPH.map((g) => g.table), ...REFERENCE_TABLES].map(graphTableName)),
  declaredKeys(),
);
export const { knownRows, accepts } = rules;

type Exec = { execute(query: ReturnType<typeof sql>): PromiseLike<unknown> };

/** The last line of `db:verify`: see `finish`. Nothing without the flag. */
export async function finishLastDeploy(exec: Exec): Promise<void> {
  const keys = await exec.execute(sql`
    SELECT conname AS fk, conrelid::regclass::text AS child, confrelid::regclass::text AS parent,
           confdeltype AS rule
      FROM pg_constraint
     WHERE contype = 'f' AND connamespace = 'public'::regnamespace
     ORDER BY conname`);
  rules.finish(rowsOf<CatalogKey>(keys as never));
}

/** Whether no index of this name exists in `public`. */
export async function indexIsGone(exec: Exec, name: string): Promise<boolean> {
  const [row] = rowsOf<{ gone: boolean }>(
    (await exec.execute(sql`SELECT to_regclass(${`public.${name}`}) IS NULL AS gone`)) as never,
  );
  return row!.gone;
}
