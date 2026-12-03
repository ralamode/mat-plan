import { HOUSEHOLD_ROLE, newId, SEED_HOUSEHOLD_PUBLIC_ID } from '@mat-plan/shared';
import { DAY_PLAN_FIXTURE_SOURCES } from '@mat-plan/shared/program/fixtures';
import { eq, isNotNull } from 'drizzle-orm';

import { schema } from '../../src/client';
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
 * each login a case signs in as.
 *
 * - **One seed.** `seed(db, { fixtures: true })` writes the household, its athletes and the fixture
 *   world's programs through the real program writers, as `db:verify` and every e2e database do.
 *   It writes no membership, on purpose; this adds one per login, here in `packages/db`, because a
 *   membership needs a scope and a scope may only be minted here (`src/scope.test.ts`).
 * - **Takes a handle, never a URL.** It writes only to the PGlite it is given, so it cannot be
 *   pointed at a real database to bind a real login.
 *
 * Its reader is the case table's real runner (`apps/web/test/case-table/`, the second half of PR 6),
 * which imports this module and nothing else under `scripts/`.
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
