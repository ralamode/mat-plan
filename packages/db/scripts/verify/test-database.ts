import {
  HOUSEHOLD_ROLE,
  newId,
  PROFILE_KIND,
  SEED_HOUSEHOLD_PUBLIC_ID,
  WEEKDAYS,
} from '@mat-plan/shared';
import { DAY_PLAN_FIXTURE_SOURCES } from '@mat-plan/shared/program/fixtures';
import { eq, isNotNull, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import { seed } from '../../src/seed';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import type { Executor } from '../../src/writers/executor';
import { insertHouseholdMember } from '../../src/writers/ownership';
import {
  SEED_FIXTURE_ATHLETES,
  seedFixtureProgramClientId,
} from '../../src/writers/program/seed-fixtures';

import { asNodePg, assertPglite, type PgliteDb } from './pglite';

/**
 * **The web runner's database** (Beta 1 chunk 0, PR 6, P14): the test seed, plus one membership for
 * each login a case signs in as, an admission a setup case starts from, and direct reads of what
 * a write stored.
 *
 * - **One seed.** `seed(db, { fixtures: true })` writes the household, its athletes and the fixture
 *   world's programs through the real program writers, as `db:verify` and every e2e database do.
 *   It writes no membership, on purpose; this adds one per login, here in `packages/db`, because a
 *   membership needs a scope and a scope may only be minted here (`src/scope.test.ts`).
 * - **Takes a handle, never a URL, and refuses any handle but a PGlite's** (`assertPglite`, checked
 *   at run time), so it cannot be pointed at a real database to bind a real login.
 * - **The reads share no code with the writers or the day's resolver:** plain SQL on the handle it
 *   is given, so a case can tell a writer that stored the wrong value from a read that echoed the
 *   right one. The hide check casts the answer's token in Postgres and compares it with the stored
 *   stamp; it does not print the stamp with the writer's `hiddenAtText`.
 *
 * Its one `apps/web` importer is the case table's real runner (`apps/web/test/case-table/`), pinned
 * in `apps/web/test/program-imports.test.ts` as the one test-file edge into `packages/db`.
 */

export { asNodePg, createPglite, migratePglite, type PgliteDb } from './pglite';

/** The fixture source whose world the seed writes (`seed-fixtures.ts`): the only one a case can run on. */
export const SEEDED_SOURCE = 'today-two-programs' as const;

/** What the seed made, by the fixture world's ids: public ids only. */
export type TestHousehold = {
  /** Each fixture program's public id, by its fixture id (`p1`, `p2`, `p3`). */
  readonly programs: Readonly<Record<string, string>>;
  /** Each seeded athlete's public id, by its fixture id (`a1`, `a2`). */
  readonly athletes: Readonly<Record<string, string>>;
};

/**
 * Seed `db` (migrated, empty) and make each of `logins` an owner of the seed household. A login
 * left out has no household: that is how a case signs in as nobody's member. Once per database: a
 * second call fails on the login's unique membership.
 */
export async function seedTestHousehold(
  db: PgliteDb,
  logins: readonly string[],
): Promise<TestHousehold> {
  assertPglite(db);
  const pg = asNodePg(db);
  await seed(pg, { fixtures: true });

  const [household] = await db
    .select({ id: schema.households.id })
    .from(schema.households)
    .where(eq(schema.households.publicId, SEED_HOUSEHOLD_PUBLIC_ID));
  if (!household) throw new Error('seedTestHousehold: the seed wrote no household');
  const SEED_HOUSEHOLD_SCOPE = householdScopeForScript(household.id);
  for (const clerkUserId of logins) {
    await insertHouseholdMember(
      pg,
      SEED_HOUSEHOLD_SCOPE,
      {
        publicId: newId(),
        clerkUserId,
        role: HOUSEHOLD_ROLE.owner,
      },
      { kind: 'byHand' },
    );
  }

  const world = DAY_PLAN_FIXTURE_SOURCES[SEEDED_SOURCE].world;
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

/**
 * How an entry is hidden: whether its stamp is exactly `token` (an un-tick's `hiddenAt`, cast by
 * Postgres and compared to the microsecond) and its `hide_reason`. `atToken` is `false` while the
 * entry is live.
 */
export async function storedHide(
  db: PgliteDb,
  entryPublicId: string,
  token: string,
): Promise<{ atToken: boolean; reason: string | null }> {
  const result = await db.execute<{ atToken: boolean | null; reason: string | null }>(sql`
    select e.deleted_at = ${token}::timestamptz as "atToken", e.hide_reason as reason
    from entries e where e.public_id = ${entryPublicId}`);
  const [row] = result.rows;
  if (!row) throw new Error(`storedHide: no entry ${entryPublicId}`);
  return { atToken: row.atToken === true, reason: row.reason };
}

/**
 * One stored set row of an entry: its set number, reps and quantities, as the database holds them,
 * with each number's origin columns (Beta 1 G1 spec K4; chunk 2a), NULL as NULL.
 */
export type StoredSet = {
  /** The prescription's set this row logs (`entries.prescription_set`), as the day reads it. */
  set: number | null;
  /** `false` for a row a later write soft-deleted (a ✓ after an un-tick writes a new row). */
  live: boolean;
  reps: number | null;
  /** `entry_sets.reps_origin` and `reps_origin_set`. */
  repsOrigin: string | null;
  repsOriginSet: number | null;
  /**
   * Each quantity row, a soft-deleted one included (`live: false`: an edit replaced it), with its
   * `value_origin`, `origin_set` and `no_copy`.
   */
  quantities: {
    slot: string;
    unit: string;
    value: number;
    live: boolean;
    origin: string | null;
    originSet: number | null;
    noCopy: boolean | null;
  }[];
};

/**
 * Every set row an entry holds, dead ones included and each its own row, in write order, each with
 * its quantities in slot order. The entry may be hidden. Plain SQL: no resolver, no value helper.
 */
export async function storedSetsOf(db: PgliteDb, entryPublicId: string): Promise<StoredSet[]> {
  const result = await db.execute<StoredSet>(sql`
    select e.prescription_set as set, s.deleted_at is null as live, s.reps,
      s.reps_origin as "repsOrigin", s.reps_origin_set as "repsOriginSet",
      coalesce(json_agg(json_build_object('slot', q.slot, 'unit', q.unit, 'value', q.value_num::float8,
        'live', q.deleted_at is null, 'origin', q.value_origin, 'originSet', q.origin_set,
        'noCopy', q.no_copy) order by q.slot, q.id) filter (where q.id is not null), '[]') as quantities
    from entries e
    join entry_sets s on s.entry_id = e.id
    left join entry_set_quantities q on q.entry_set_id = s.id
    where e.public_id = ${entryPublicId}
    group by e.prescription_set, s.id
    order by s.id`);
  return result.rows;
}

/**
 * Two tables counted, every row live or hidden: \`entries\` and \`program_assignments\`, which is
 * what PR 6's cases write. It cannot see an update in place, and a refusal case on any other
 * table needs that table counted here first.
 */
export async function storedCounts(
  db: PgliteDb,
): Promise<{ entries: number; assignments: number }> {
  const result = await db.execute<{ entries: number; assignments: number }>(sql`
    select (select count(*) from entries)::int as entries,
           (select count(*) from program_assignments)::int as assignments`);
  return result.rows[0]!;
}

/** One stored row of `workout_moves` (chunk 2w 2w6), as a move case reads it. */
export type StoredMove = {
  /** The `clientId` of the move that wrote it (`change_id`). */
  changeId: string;
  firstDueDay: string;
  fromDay: string;
  toDay: string;
  reason: string | null;
  superseded: boolean;
  /** The `clientId` of the move home that cleared it. */
  clearedBy: string | null;
};

/** Every move row of one athlete, dead ones included, in write order. Plain SQL. */
export async function storedMovesOf(db: PgliteDb, profilePublicId: string): Promise<StoredMove[]> {
  const result = await db.execute<StoredMove>(sql`
    select m.change_id as "changeId", m.first_due_day::text as "firstDueDay",
      m.from_day::text as "fromDay", m.to_day::text as "toDay", m.reason,
      m.superseded_at is not null as superseded, m.cleared_by_client_id as "clearedBy"
    from workout_moves m join profiles p on p.id = m.profile_id
    where p.public_id = ${profilePublicId}
    order by m.id`);
  return result.rows;
}

/**
 * **A new athlete of the seed household, on one program every weekday since `from`, with nothing
 * logged** (chunk 2w 2w6): a move case's own, so the days it fills and the workouts it starts are no
 * other case's. Written directly, as Put on leaves it: Put on itself takes no past day.
 */
export async function addCaseAthlete(
  db: PgliteDb,
  programPublicId: string,
  from: string,
): Promise<string> {
  assertPglite(db);
  const [block] = await db
    .select({ id: schema.programBlocks.id, householdId: schema.programBlocks.householdId })
    .from(schema.programBlocks)
    .where(eq(schema.programBlocks.publicId, programPublicId));
  if (!block?.householdId) throw new Error('addCaseAthlete: no such household program');
  const publicId = newId();
  const [profile] = await db
    .insert(schema.profiles)
    .values({
      publicId,
      name: 'Case Athlete',
      kind: PROFILE_KIND.kid,
      householdId: block.householdId,
    })
    .returning({ id: schema.profiles.id });
  const [assignment] = await db
    .insert(schema.programAssignments)
    .values({
      publicId: newId(),
      profileId: profile!.id,
      blockId: block.id,
      idx: 0,
      activeFrom: from,
      activeTo: null,
    })
    .returning({ id: schema.programAssignments.id });
  await db
    .insert(schema.programAssignmentWeekdays)
    .values(
      WEEKDAYS.map((weekday) => ({ assignmentId: assignment!.id, weekday, effectiveFrom: from })),
    );
  return publicId;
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

/** Which household an admission records, seen from the login a case signs in as. */
export type AdmissionHousehold = 'none' | 'the seed' | 'the caller’s' | 'another';

/** One admission as the database holds it (chunk 2w 2w1, the setup cases): plain SQL, no writer. */
export type StoredAdmission = {
  used: boolean;
  usedClientId: string | null;
  /** `true` once the email is NULL: K13 clears it on use. */
  emailCleared: boolean;
  household: AdmissionHousehold;
};

/**
 * Admit `email` directly, as the admit correction (2w2) will: a live `create` admission (no
 * household), or a `join` one whose household is the seed's (RG48: "seeded directly"), sent by a member
 * it adds to that household. Returns its id, the handle `storedAdmission` reads it by once its email is cleared.
 */
export async function admitForCase(
  db: PgliteDb,
  email: string,
  kind: 'create' | 'join',
): Promise<number> {
  assertPglite(db);
  const [seedHousehold] = await db
    .select({ id: schema.households.id })
    .from(schema.households)
    .where(eq(schema.households.publicId, SEED_HOUSEHOLD_PUBLIC_ID));
  const [row] = await db
    .insert(schema.admissions)
    .values({
      email,
      expiresAt: sql`now() + interval '7 days'`,
      ...(kind === 'join' ? await joinAdmissionValues(asNodePg(db), seedHousehold!.id) : {}),
    })
    .returning({ id: schema.admissions.id });
  return row!.id;
}

/** Admission `id` as stored, its household named from `clerkUserId`'s live memberships. */
export async function storedAdmission(
  db: PgliteDb,
  id: number,
  clerkUserId: string,
): Promise<StoredAdmission> {
  const result = await db.execute<StoredAdmission>(sql`
    select a.used_at is not null as "used",
           a.used_client_id::text as "usedClientId",
           a.email is null as "emailCleared",
           case
             when a.household_id is null then 'none'
             when h.public_id = ${SEED_HOUSEHOLD_PUBLIC_ID} then 'the seed'
             when exists (select 1 from household_members m
                          where m.household_id = a.household_id
                            and m.clerk_user_id = ${clerkUserId}
                            and m.deleted_at is null) then 'the caller’s'
             else 'another'
           end as "household"
    from admissions a
    left join households h on h.id = a.household_id
    where a.id = ${id}`);
  const row = result.rows[0];
  if (!row) throw new Error(`storedAdmission: no admission ${id}`);
  return row;
}

/** Every household, live or not: a setup case's "one household" is this count plus one. */
export async function storedHouseholds(db: PgliteDb): Promise<number> {
  const result = await db.execute<{ n: number }>(sql`select count(*)::int as n from households`);
  return result.rows[0]!.n;
}

/** The seed household's stored name (the rename cases): plain SQL, no writer and no read helper. */
export async function storedGroupName(db: PgliteDb): Promise<string> {
  const result = await db.execute<{ name: string }>(
    sql`select name from households where public_id = ${SEED_HOUSEHOLD_PUBLIC_ID}`,
  );
  const [row] = result.rows;
  if (!row) throw new Error('storedGroupName: no seed household');
  return row.name;
}

/**
 * What an unused join admission of household `householdId` must hold beside its email and end date
 * (`docs/plans/beta1-join.md` J1; a CHECK from its PR 1b): the household, its own public id, and its sender, a new member of
 * that household. Spread into an `admissions` insert. No writer makes one yet (that plan's PR 3), so every fixture and proof that needs an invite starts from this.
 */
export async function joinAdmissionValues(
  exec: Executor,
  householdId: number,
): Promise<{ householdId: number; publicId: string; invitedByMemberId: number }> {
  const publicId = newId();
  const [sender] = await exec
    .insert(schema.householdMembers)
    .values({
      publicId: newId(),
      householdId,
      clerkUserId: `user_invitesender${publicId}`,
      role: HOUSEHOLD_ROLE.owner,
    })
    .returning({ id: schema.householdMembers.id });
  return { householdId, publicId, invitedByMemberId: sender!.id };
}
