import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { graphTableName, HOUSEHOLD_GRAPH } from './erasure/graph';

/**
 * BETA1-G1 O4: _"Every column of a table in `HOUSEHOLD_GRAPH` shall appear in
 * `docs/privacy/data-inventory.md` §1a, or in the test's named list of non-personal columns, each
 * with its reason."_ The inventory is the evidence the published notice derives from (AGENTS.md →
 * privacy), so a column the inventory does not know about is a notice that may be false.
 *
 * **Coverage is read from the "Personal columns" cell only** (cell 2 of each §1a row): the Notes
 * cell never covers a column, because a sentence like "No `public_id`." names a column in order to
 * say it is absent.
 *
 * **The non-personal list is derived from the schema, as a closed set of kinds** (plan § O-2), so it
 * cannot be argued into hiding a personal column, and a new table joins the check the moment it joins
 * the graph:
 *
 * - `surrogate-key`: the column is the table's identity primary key;
 * - `structural-fk`: some foreign key on the column targets a graph table's `id`.
 *
 * A column §1a's cell names is never non-personal: there the inventory has decided it carries meaning
 * (eleven foreign keys are named, `profile_id` among them). Everything else, every timestamp, public
 * id, client id and reference-table key included, must be in §1a.
 *
 * Plan: `docs/plans/beta1-g1-5a-onboarding-and-ops.md` → § O-2.
 */

const INVENTORY = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../docs/privacy/data-inventory.md',
);

const KIND_REASONS = {
  'surrogate-key': 'an internal identity key: a sequence number with no content and no clock',
  'structural-fk': "a key to another household table's row: it says which row, not what happened",
} as const;
type Kind = keyof typeof KIND_REASONS;

const backticked = (cell: string) => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);

/**
 * §1a, parsed: table → the tokens of its "Personal columns" cell. Sliced from `### 1a.` to the next
 * heading of level 1–3, outside fenced code. Throws when the section or its header row is missing,
 * so a renamed heading is a loud failure rather than an empty map that makes every column "uncovered".
 */
function inventoryColumns(markdown: string): Map<string, Set<string>> {
  const lines = markdown.split('\n');
  const start = lines.findIndex((l) => l.startsWith('### 1a.'));
  if (start === -1) throw new Error('data-inventory.md has no "### 1a." section');
  let fenced = false;
  const section: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('```')) fenced = !fenced;
    if (!fenced && /^#{1,3} /.test(line)) break;
    if (!fenced) section.push(line);
  }
  const header = section.find((l) => /^\|\s*Table\s*\|/.test(l));
  if (!header) throw new Error('§1a has no "| Table | Personal columns |" header row');
  const columnCell = header.split('|').findIndex((c) => /Personal columns/.test(c));
  if (columnCell === -1) throw new Error('§1a header has no "Personal columns" cell');

  const tables = new Map<string, Set<string>>();
  for (const line of section) {
    if (!line.startsWith('|') || line === header || /^\|\s*-/.test(line)) continue;
    const cells = line.split('|');
    const table = backticked(cells[1] ?? '')[0];
    if (!table) continue;
    tables.set(table, new Set(backticked(cells[columnCell] ?? '')));
  }
  return tables;
}

const graphNames = new Set(HOUSEHOLD_GRAPH.map((g) => graphTableName(g.table)));

/** A column's derived non-personal kind, or null when it must be in §1a. */
function kindOf(table: PgTable, column: string): Kind | null {
  const config = getTableConfig(table);
  const col = config.columns.find((c) => c.name === column);
  if (col?.primary && col.generatedIdentity) return 'surrogate-key';
  const toGraphId = config.foreignKeys.some((fk) => {
    const ref = fk.reference();
    return (
      ref.columns.length === 1 &&
      ref.columns[0]!.name === column &&
      ref.foreignColumns[0]!.name === 'id' &&
      graphNames.has(getTableConfig(ref.foreignTable).name)
    );
  });
  return toGraphId ? 'structural-fk' : null;
}

/** Every graph column that neither §1a's cell nor a derived kind covers, as `table.column`. */
function uncovered(inventory: Map<string, Set<string>>): string[] {
  return HOUSEHOLD_GRAPH.flatMap(({ table }) => {
    const name = graphTableName(table);
    const listed = inventory.get(name) ?? new Set<string>();
    return getTableConfig(table)
      .columns.map((c) => c.name)
      .filter((c) => !listed.has(c) && kindOf(table, c) === null)
      .map((c) => `${name}.${c}`);
  });
}

const real = readFileSync(INVENTORY, 'utf8');

describe('O4: every household column is in the data inventory (BETA1-G1)', () => {
  it('every graph table has a §1a row', () => {
    const inventory = inventoryColumns(real);
    expect([...graphNames].filter((t) => !inventory.has(t))).toEqual([]);
  });

  it('every graph column is in §1a or is a surrogate key or a key to another household row', () => {
    expect(uncovered(inventoryColumns(real))).toEqual([]);
  });

  it('has no §1a row for a table outside the graph (a row that protects nothing)', () => {
    expect([...inventoryColumns(real).keys()].filter((t) => !graphNames.has(t))).toEqual([]);
  });

  it('every derived kind carries its reason', () => {
    for (const reason of Object.values(KIND_REASONS)) expect(reason.length).toBeGreaterThan(20);
  });

  describe('its controls', () => {
    const profilesRow = real.split('\n').find((l) => /^\|\s*`profiles`\s*\|/.test(l));

    it('a personal column removed from its row is reported', () => {
      expect(profilesRow).toBeDefined();
      const cells = profilesRow!.split('|');
      cells[2] = cells[2]!.replace(/`name`/g, 'NAME');
      const doctored = real.replace(profilesRow!, cells.join('|'));
      expect(uncovered(inventoryColumns(doctored))).toContain('profiles.name');
    });

    it('a column named only in the Notes cell is not covered', () => {
      const cells = profilesRow!.split('|');
      cells[2] = cells[2]!.replace(/`name`/g, 'NAME');
      cells[3] = `${cells[3]} No \`name\` here.`;
      const doctored = real.replace(profilesRow!, cells.join('|'));
      expect(uncovered(inventoryColumns(doctored))).toContain('profiles.name');
    });

    it('a timestamp is never a derived kind', () => {
      const profiles = HOUSEHOLD_GRAPH.find((g) => graphTableName(g.table) === 'profiles')!.table;
      expect(kindOf(profiles, 'created_at')).toBeNull();
      expect(kindOf(profiles, 'id')).toBe('surrogate-key');
    });

    it('a missing §1a heading throws instead of reporting every column', () => {
      expect(() => inventoryColumns(real.replace('### 1a.', '### 1z.'))).toThrow(/1a/);
    });
  });
});
