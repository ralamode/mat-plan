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
 * **The non-personal columns are two kinds, the two §1a's own rule names** (the paragraph under its
 * table), each checked against the schema so neither can be argued into hiding a personal column:
 *
 * - `surrogate-key`: the table's identity primary key, derived from the schema;
 * - `structural-fk`: a key in {@link STRUCTURAL_KEYS}, the named list of foreign keys that "only say
 *   which listed row this one belongs to". Each must really be a foreign key to a graph table's `id`,
 *   and none may also be named in §1a.
 *
 * The list is named, not derived, because §1a decides per column: `program_assignments.block_id` is
 * personal while `prescriptions.block_id` is not, and every `profile_id` is. So a new foreign key is
 * uncovered until someone decides which it is, and a key removed from §1a's cell is reported rather
 * than quietly re-derived. Everything else, every timestamp, public id, client id and reference-table
 * key included, must be in §1a.
 *
 * Plan: `docs/plans/beta1-g1-5a-onboarding-and-ops.md` → § O-2.
 */

const INVENTORY = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../docs/privacy/data-inventory.md',
);

type Kind = 'surrogate-key' | 'structural-fk';

/**
 * Foreign keys that only say which listed row this one belongs to, and carry no content of their own
 * (data-inventory.md §1a, the paragraph under the table). Adding one is a privacy decision: a key
 * that says which athlete, movement, workout or prescribed item belongs in §1a instead.
 */
const STRUCTURAL_KEYS: readonly string[] = [
  'entry_set_quantities.entry_set_id', // a quantity's own set row
  'entry_sets.entry_id', // a set's own entry row
  'entries.session_id', // the session the entry was logged in; the session row is inventoried
  'entries.superset_id', // the superset grouping the entry, inventoried itself
  'supersets.session_id', // a superset's own session row
  'prescription_targets.prescription_id', // a target's prescribed item; profile_id is the personal key
  'prescription_quantities.prescription_id', // a quantity's own prescribed item
  'prescriptions.block_id', // the program it sits in; also in the composite key with workouts
  'block_day_workouts.block_id', // the program a week slot belongs to; same composite key
  'workouts.block_id', // a workout's own program
  'program_blocks.household_id', // ownership: which household's program
  'movements.household_id', // ownership: which household's own movement
  'profiles.household_id', // ownership: which household an athlete is in
  'household_members.household_id', // ownership: which household a login belongs to
];

/**
 * The foreign keys §1a names as personal: they say which athlete, or which movement, workout or
 * prescribed item a person did. Pinned so none can move into {@link STRUCTURAL_KEYS} quietly: that is
 * a privacy decision, made by changing §1a and this list together, with a privacy review.
 */
const PERSONAL_KEYS: readonly string[] = [
  'entries.profile_id',
  'entries.movement_id',
  'entries.prescription_id',
  'sessions.profile_id',
  'sessions.workout_id',
  'day_readiness.profile_id',
  'ramp_targets.profile_id',
  'prescription_targets.profile_id',
  'prescriptions.movement_id',
  'block_day_workouts.workout_id',
  'workouts.copied_from_workout_id',
  'program_assignments.profile_id',
  'program_assignments.block_id',
  'workout_moves.profile_id',
  'workout_moves.assignment_id',
  'workout_moves.workout_id',
  'workout_moves.moved_by',
  'admissions.household_id',
  'admissions.invited_by_member_id',
];

const backticked = (cell: string) => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);

/** A cell with its parenthetical asides removed: a column named only inside one is not listed. */
function withoutAsides(cell: string): string {
  let out = cell;
  for (let prev = ''; prev !== out;) [prev, out] = [out, out.replace(/\([^()]*\)/g, '')];
  return out;
}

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

  // Only the contiguous table under the header: a later table in the section supplies nothing. One
  // blank line is allowed, because `household_members`' row was once detached by one.
  const tables = new Map<string, Set<string>>();
  const body = section.slice(section.indexOf(header) + 1);
  for (let i = 0; i < body.length; i++) {
    const line = body[i]!;
    if (!line.startsWith('|')) {
      if (
        line.trim() === '' &&
        body[i + 1]?.startsWith('|') &&
        !/^\|\s*Table\s*\|/.test(body[i + 1]!)
      )
        continue;
      break;
    }
    if (/^\|\s*-/.test(line)) continue;
    const cells = line.split('|');
    const table = backticked(cells[1] ?? '')[0];
    if (!table) continue;
    if (tables.has(table)) throw new Error(`§1a has two rows for \`${table}\``);
    tables.set(table, new Set(backticked(withoutAsides(cells[columnCell] ?? ''))));
  }
  return tables;
}

const graphNames = new Set(HOUSEHOLD_GRAPH.map((g) => graphTableName(g.table)));

/** Whether some single-column foreign key on `table.column` targets a graph table's `id`. */
function keysAGraphRow(table: PgTable, column: string): boolean {
  return getTableConfig(table).foreignKeys.some((fk) => {
    const ref = fk.reference();
    return (
      ref.columns.length === 1 &&
      ref.columns[0]!.name === column &&
      ref.foreignColumns[0]!.name === 'id' &&
      graphNames.has(getTableConfig(ref.foreignTable).name)
    );
  });
}

/** Structural keys that are not a key to a graph row, or that §1a or the personal list also names. */
function invalidStructuralKeys(
  keys: readonly string[],
  inventory: Map<string, Set<string>>,
): string[] {
  const tables = new Map(HOUSEHOLD_GRAPH.map((g) => [graphTableName(g.table), g.table]));
  return keys.filter((key) => {
    const [name, column] = key.split('.') as [string, string];
    const table = tables.get(name);
    return (
      !table ||
      !keysAGraphRow(table, column) ||
      inventory.get(name)?.has(column) ||
      PERSONAL_KEYS.includes(key)
    );
  });
}

/** A column's non-personal kind, or null when it must be in §1a. */
function kindOf(table: PgTable, column: string): Kind | null {
  const col = getTableConfig(table).columns.find((c) => c.name === column);
  if (col?.primary && col.generatedIdentity) return 'surrogate-key';
  return STRUCTURAL_KEYS.includes(`${graphTableName(table)}.${column}`) ? 'structural-fk' : null;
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

  it('every structural key is a foreign key to a graph row, named nowhere as personal', () => {
    expect(invalidStructuralKeys(STRUCTURAL_KEYS, inventoryColumns(real))).toEqual([]);
  });

  it('every personal key is named in its §1a cell', () => {
    const inventory = inventoryColumns(real);
    expect(
      PERSONAL_KEYS.filter((k) => {
        const [t, c] = k.split('.') as [string, string];
        return !inventory.get(t)?.has(c);
      }),
    ).toEqual([]);
  });

  it('each kind covers at least one real column (a kind that matches nothing guards nothing)', () => {
    const entrySets = HOUSEHOLD_GRAPH.find((g) => graphTableName(g.table) === 'entry_sets')!.table;
    expect(kindOf(entrySets, 'id')).toBe('surrogate-key');
    expect(kindOf(entrySets, 'entry_id')).toBe('structural-fk');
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

    it('a timestamp, and a key that says which athlete, are never a non-personal kind', () => {
      const table = (n: string) =>
        HOUSEHOLD_GRAPH.find((g) => graphTableName(g.table) === n)!.table;
      expect(kindOf(table('profiles'), 'created_at')).toBeNull();
      expect(kindOf(table('entries'), 'profile_id')).toBeNull();
      expect(kindOf(table('program_assignments'), 'block_id')).toBeNull();
    });

    it('a personal key removed from its row is reported, not re-derived', () => {
      const row = real.split('\n').find((l) => /^\|\s*`entries`\s*\|/.test(l))!;
      const cells = row.split('|');
      cells[2] = cells[2]!.replace(/`profile_id`/g, 'PROFILE');
      expect(uncovered(inventoryColumns(real.replace(row, cells.join('|'))))).toContain(
        'entries.profile_id',
      );
    });

    it('a structural key that is no foreign key, or is a personal key, is rejected', () => {
      const inventory = inventoryColumns(real);
      expect(invalidStructuralKeys(['profiles.created_at'], inventory)).toEqual([
        'profiles.created_at',
      ]);
      expect(invalidStructuralKeys(['entries.prescription_id'], inventory)).toEqual([
        'entries.prescription_id',
      ]);
      expect(invalidStructuralKeys(['nope.id'], inventory)).toEqual(['nope.id']);
    });

    it('two rows for one table throw, and a second table cannot supply coverage', () => {
      const row = real.split('\n').find((l) => /^\|\s*`profiles`\s*\|/.test(l))!;
      expect(() => inventoryColumns(real.replace(row, `${row}\n${row}`))).toThrow(/two rows/);
      const stripped = row.replace(/`name`/g, 'NAME');
      const doctored = real
        .replace(row, stripped)
        .replace('### 1b.', `Prose.\n\n| Table | Personal columns |\n| - | - |\n${row}\n\n### 1b.`);
      expect(uncovered(inventoryColumns(doctored))).toContain('profiles.name');
    });

    it('a column named only inside a parenthetical aside is not listed', () => {
      expect(withoutAsides('`a` (the create returns the `b`) · `c`')).toBe('`a`  · `c`');
    });

    it('a missing §1a heading throws instead of reporting every column', () => {
      expect(() => inventoryColumns(real.replace('### 1a.', '### 1z.'))).toThrow(/1a/);
    });
  });
});
