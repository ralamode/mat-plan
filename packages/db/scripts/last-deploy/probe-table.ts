import { getTableConfig } from 'drizzle-orm/pg-core';

import { graphTableName, HOUSEHOLD_GRAPH, REFERENCE_TABLES } from '../../src/erasure/graph';

/**
 * Prints the SQL of a table this code does not know, with a key into EVERY table it does.
 * `.github/scripts/last-deploy-run.sh` plants it under the proofs: green means that each proof that
 * lists tables or keys leaves out an unknown table's, so the next migration that adds one needs no exception.
 *
 * `household_id` and `profile_id` have their real names, since one proof looks for them. The key into
 * `profiles` is SET NULL, for the proof that lists the keys that do not abort a delete.
 */
const COLUMN: Record<string, string> = { households: 'household_id', profiles: 'profile_id' };

const lines: string[] = [];
for (const table of [...HOUSEHOLD_GRAPH.map((g) => g.table), ...REFERENCE_TABLES]) {
  const name = graphTableName(table);
  const config = getTableConfig(table);
  const composite = config.primaryKeys[0]?.columns.map((c) => c.name);
  const primary = config.columns.filter((c) => composite?.includes(c.name) ?? c.primary);
  if (primary.length === 0) throw new Error(`probe-table: ${name} has no primary key`);
  const own = primary.map((_, i) => COLUMN[name] ?? `${name}_ref_${i}`);
  primary.forEach((c, i) => lines.push(`"${own[i]}" ${c.getSQLType()}`));
  const theirs = primary.map((c) => `"${c.name}"`).join(', ');
  const cols = own.map((c) => `"${c}"`).join(', ');
  lines.push(
    `FOREIGN KEY (${cols}) REFERENCES "${name}" (${theirs})${name === 'profiles' ? ' ON DELETE SET NULL' : ''}`,
  );
}
console.log(`CREATE TABLE "last_deploy_probe" (\n  ${lines.join(',\n  ')}\n);`);
