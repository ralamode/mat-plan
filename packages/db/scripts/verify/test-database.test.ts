import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import { membershipHousehold } from '../../src/queries/household-membership';

import {
  asNodePg,
  createPglite,
  migratePglite,
  seedTestHousehold,
  type TestHousehold,
} from './test-database';

/**
 * The web runner's database (Beta 1 chunk 0, PR 6, rows 1 and 4): the shared bootstrap builds an
 * empty database that only `migratePglite` migrates (the harness's own test relies on that), and
 * `seedTestHousehold` binds exactly the logins it is given, over the test seed.
 */

const OWNER = 'user_testDatabaseOwner';
const NOBODY = 'user_testDatabaseNobody';

const db = createPglite();
let household: TestHousehold;

const tables = async () => {
  const res = await db.execute<{ n: number }>(
    sql`select count(*)::int as n from information_schema.tables where table_schema = 'public'`,
  );
  return res.rows[0]!.n;
};

beforeAll(async () => {
  // Built, not yet migrated: the bootstrap leaves migrating to its caller.
  expect(await tables()).toBe(0);
  await migratePglite(db);
  household = await seedTestHousehold(db, [OWNER]);
}, 60_000);

afterAll(async () => {
  await db.$client.close();
});

describe('seedTestHousehold', () => {
  it('migrated the database it was handed', async () => {
    expect(await tables()).toBeGreaterThan(20);
  });

  it('binds the given login to one household, and no other login to any', async () => {
    expect(await membershipHousehold(asNodePg(db), OWNER)).toHaveLength(1);
    expect(await membershipHousehold(asNodePg(db), NOBODY)).toEqual([]);
    // Exactly the logins it was given: the seed itself binds nobody.
    const members = await db
      .select({ login: schema.householdMembers.clerkUserId })
      .from(schema.householdMembers);
    expect(members.map((m) => m.login)).toEqual([OWNER]);
  });

  it('refuses a handle that is not a PGlite, before writing anything', async () => {
    const notPglite = { $client: {} } as unknown as Parameters<typeof seedTestHousehold>[0];
    await expect(seedTestHousehold(notPglite, [OWNER])).rejects.toThrow(
      'refused: not an in-process PGlite database',
    );
  });

  it("returns the fixture world's programs, and the write case's has nobody on it", async () => {
    expect(Object.keys(household.programs).sort()).toEqual(['p1', 'p2', 'p3']);
    const onProgram = async (fixtureId: string) => {
      const [row] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(schema.programAssignments)
        .innerJoin(
          schema.programBlocks,
          eq(schema.programBlocks.id, schema.programAssignments.blockId),
        )
        .where(eq(schema.programBlocks.publicId, household.programs[fixtureId]!));
      return row!.n;
    };
    // Adult One has no seed profile, so their program is seeded with nobody on it.
    expect(await onProgram('p3')).toBe(0);
    // The control: the seed does put its athletes on the others.
    expect(await onProgram('p1')).toBeGreaterThan(0);
  });
});
