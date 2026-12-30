import { getTableConfig, type PgColumn, type PgTable } from 'drizzle-orm/pg-core';

import * as schema from './schema';

/**
 * **What removing an adult from a group does about each row that names their membership**
 * (`MEMBER-1`; plan `docs/plans/member-1-remove-an-adult.md`, D7).
 *
 * A removal hides the membership and deletes nothing, so a foreign key to it is never broken. What
 * each one is owed is a decision, and this list is where it is written:
 *
 * - `left`: the row keeps naming the hidden membership, on purpose.
 * - `ended`: the removal ends it (an invite they could still be let in by).
 * - `cancelled`: the removal deletes it (a request only they may keep open).
 * - `pending`: something is owed and the PR named in `owedBy` has not built it. The removal still hides
 *   the membership, counts these rows and reports them as left, so an adult is never kept in because a
 *   clean-up is unbuilt.
 *
 * `member-edges.test.ts` holds the list equal to the schema: a new foreign key to `household_members`
 * fails it, in the PR that adds the key, until its entry is here. A column that stores a membership's
 * id with NO foreign key is invisible to that test.
 */
export type MemberEdge = {
  readonly table: PgTable;
  readonly column: PgColumn;
} & (
  | { readonly does: 'left' | 'ended' | 'cancelled' }
  | { readonly does: 'pending'; readonly owedBy: string }
);

export const MEMBER_EDGES: readonly MemberEdge[] = [
  // Who moved a workout is a fact about the move. No writer stores one yet, and no read returns it.
  { table: schema.workoutMoves, column: schema.workoutMoves.movedBy, does: 'left' },
];

/** `workout_moves.moved_by`: how an edge is named in output and in a failure. */
export function memberEdgeName(edge: Pick<MemberEdge, 'table' | 'column'>): string {
  return `${getTableConfig(edge.table).name}.${edge.column.name}`;
}

/** Every foreign key to `household_members` in `tables`, by name. */
export function foreignKeysToMembers(tables: readonly PgTable[]): string[] {
  return tables
    .flatMap((table) =>
      getTableConfig(table)
        .foreignKeys.map((fk) => fk.reference())
        .filter((ref) => ref.foreignTable === schema.householdMembers)
        .flatMap((ref) => ref.columns.map((column) => memberEdgeName({ table, column }))),
    )
    .sort();
}

/** How `edges` and the foreign keys of `tables` disagree; empty when they are the same set. */
export function memberEdgeIssues(
  edges: readonly MemberEdge[],
  tables: readonly PgTable[],
): string[] {
  const listed = edges.map(memberEdgeName);
  const keys = foreignKeysToMembers(tables);
  return [
    ...keys
      .filter((key) => !listed.includes(key))
      .map(
        (key) => `${key} points at a membership and MEMBER_EDGES does not say what removal does`,
      ),
    ...listed
      .filter((name) => !keys.includes(name))
      .map((name) => `${name} is in MEMBER_EDGES and is not a foreign key to household_members`),
    ...listed
      .filter((name, i) => listed.indexOf(name) !== i)
      .map((name) => `${name} is in MEMBER_EDGES twice`),
  ];
}
