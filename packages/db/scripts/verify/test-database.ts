import { HOUSEHOLD_ROLE, newId, SEED_HOUSEHOLD_PUBLIC_ID } from '@mat-plan/shared';
import { DAY_PLAN_FIXTURE_SOURCES } from '@mat-plan/shared/program/fixtures';
import { eq, isNotNull, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import { hiddenAtText } from '../../src/queries/clear-events';
import { seed } from '../../src/seed';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import { insertHouseholdMember } from '../../src/writers/ownership';
import {
  SEED_FIXTURE_ATHLETES,
  seedFixtureProgramClientId,
} from '../../src/writers/program/seed-fixtures';

import { asNodePg, type PgliteDb } from './pglite';

/**
 * **The web runner's database** (Beta 1 chunk 0, PR 6, P14): the test seed, plus one membership for
 * each login a case signs in as, and two direct reads of what a write stored.
 *
 * - **One seed.** `seed(db, { fixtures: true })` writes the household, its athletes and the fixture
 *   world's programs through the real program writers, as `db:verify` and every e2e database do.
 *   It writes no membership, on purpose; this adds one per login, here in `packages/db`, because a
 *   membership needs a scope and a scope may only be minted here (`src/scope.test.ts`).
 * - **Takes a handle, never a URL.** It writes only to the PGlite it is given, so it cannot be
 *   pointed at a real database to bind a real login.
 * - **The reads share no code with the writers or the day's resolver:** plain SQL on the handle it
 *   is given, so a case can tell a writer that stored the wrong value from a read that echoed the
 *   right one. The hide token is printed by `hiddenAtText`, the token's one definition.
 *
 * `apps/web` reaches this module from one file only, `apps/web/test/case-table/real-runner.test.ts`
 * (pinned in `apps/web/test/program-imports.test.ts`).
 */

export { asNodePg, createPglite, migratePglite, type PgliteDb } from './pglite';

/** What the seed made, by the fixture world's ids: public ids only. */
export type TestHousehold = {
  /** Each fixture program's public id, by its fixture id (`p1`, `p2`, `p3`). */
  readonly programs: Readonly<Record<string, string>>;
  /** Each seeded athlete's public id, by its fixture id (`a1`, `a2`). */
  readonly athletes: Readonly<Record<string, string>>;
};

/**
 * Seed `db` (migrated, empty) and make each of `logins` an owner of the seed household. A login
 * left out has no household: that is how a case signs in as nobody's member.
 */
export async function seedTestHousehold(
  db: PgliteDb,
  logins: readonly string[],
): Promise<TestHousehold> {
  const pg = asNodePg(db);
  await seed(pg, { fixtures: true });

  const [household] = await db
    .select({ id: schema.households.id })
    .from(schema.households)
    .where(eq(schema.households.publicId, SEED_HOUSEHOLD_PUBLIC_ID));
  if (!household) throw new Error('seedTestHousehold: the seed wrote no household');
  const SEED_HOUSEHOLD_SCOPE = householdScopeForScript(household.id);
  for (const clerkUserId of logins) {
    await insertHouseholdMember(pg, SEED_HOUSEHOLD_SCOPE, {
      publicId: newId(),
      clerkUserId,
      role: HOUSEHOLD_ROLE.owner,
    });
  }

  // The seed's world is `today-two-programs`' (`seed-fixtures.ts`), so its programs are these.
  const world = DAY_PLAN_FIXTURE_SOURCES['today-two-programs'].world;
  const rows = await db
    .select({ clientId: schema.programBlocks.clientId, publicId: schema.programBlocks.publicId })
    .from(schema.programBlocks)
    .where(isNotNull(schema.programBlocks.clientId));
  const programs = Object.fromEntries(
    world.programs.map(({ id }) => {
      const row = rows.find((r) => r.clientId === seedFixtureProgramClientId(id));
      if (!row) throw new Error(`seedTestHousehold: fixture program ${id} was not seeded`);
      return [id, row.publicId];
    }),
  );
  return { programs, athletes: SEED_FIXTURE_ATHLETES };
}

/** An entry's hide token, as the un-tick answers it, or `null` while the entry is live. */
export async function hiddenAtOf(db: PgliteDb, entryPublicId: string): Promise<string | null> {
  const [row] = await db
    .select({ hiddenAt: sql<string | null>`${hiddenAtText}` })
    .from(schema.entries)
    .where(eq(schema.entries.publicId, entryPublicId));
  if (!row) throw new Error(`hiddenAtOf: no entry ${entryPublicId}`);
  return row.hiddenAt;
}

/** One stored set of an entry, and its quantities, as the database holds them. */
export type StoredSet = {
  set: number;
  quantities: { slot: string; unit: string; value: number }[];
};

/**
 * Every set an entry holds, hidden entries included, in set order, each with its quantities in
 * slot order. Plain SQL: no resolver, no value helper.
 */
export async function storedSetsOf(db: PgliteDb, entryPublicId: string): Promise<StoredSet[]> {
  const result = await db.execute<StoredSet>(sql`
    select s.idx as set,
      coalesce(json_agg(json_build_object('slot', q.slot, 'unit', q.unit, 'value', q.value_num::float8)
        order by q.slot) filter (where q.id is not null), '[]') as quantities
    from entries e
    join entry_sets s on s.entry_id = e.id
    left join entry_set_quantities q on q.entry_set_id = s.id
    where e.public_id = ${entryPublicId}
    group by s.idx
    order by s.idx`);
  return result.rows;
}

/** Every entry (live or hidden) and every program assignment, counted: what a case could write. */
export async function storedCounts(
  db: PgliteDb,
): Promise<{ entries: number; assignments: number }> {
  const result = await db.execute<{ entries: number; assignments: number }>(sql`
    select (select count(*) from entries)::int as entries,
           (select count(*) from program_assignments)::int as assignments`);
  return result.rows[0]!;
}

/** How many live households `clerkUserId` is a live member of. */
export async function membershipsOf(db: PgliteDb, clerkUserId: string): Promise<number> {
  const result = await db.execute<{ n: number }>(sql`
    select count(*)::int as n
    from household_members m
    join households h on h.id = m.household_id
    where m.clerk_user_id = ${clerkUserId} and m.deleted_at is null and h.deleted_at is null`);
  return result.rows[0]!.n;
}
