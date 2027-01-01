import { is } from 'drizzle-orm';
import { bigint, PgTable, pgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { foreignKeysToMembers, MEMBER_EDGES, memberEdgeIssues } from './member-edges';
import * as schema from './schema';

const TABLES = (Object.values(schema) as unknown[]).filter((value): value is PgTable =>
  is(value, PgTable),
);

describe('MEMBER_EDGES', () => {
  it('says what a removal does about every foreign key to a membership', () => {
    expect(memberEdgeIssues(MEMBER_EDGES, TABLES)).toEqual([]);
  });

  it('is read against real keys, so an empty scan cannot pass', () => {
    expect(foreignKeysToMembers(TABLES)).toContain('workout_moves.moved_by');
  });

  it('fails on a new key with no entry', () => {
    const invites = pgTable('invites', {
      sentBy: bigint('sent_by', { mode: 'number' }).references(() => schema.householdMembers.id),
    });
    expect(memberEdgeIssues(MEMBER_EDGES, [...TABLES, invites])).toEqual([
      'invites.sent_by points at a membership and MEMBER_EDGES does not say what removal does',
    ]);
  });

  it('fails on an entry whose key is gone, and on one listed twice', () => {
    expect(memberEdgeIssues(MEMBER_EDGES, [])).toEqual([
      'workout_moves.moved_by is in MEMBER_EDGES and is not a foreign key to household_members',
    ]);
    expect(memberEdgeIssues([...MEMBER_EDGES, ...MEMBER_EDGES], TABLES)).toEqual([
      'workout_moves.moved_by is in MEMBER_EDGES twice',
    ]);
  });
});
